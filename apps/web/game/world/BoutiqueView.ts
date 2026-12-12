import * as Phaser from "phaser";
import { BOUTIQUE_BOOTHS, BOUTIQUE_MERCHANT_R, BOUTIQUE_SETS, type BoutiqueMap } from "@tomb/protocol";
import { BOUTIQUE_COPY, boutiqueTalkLabel } from "@/lib/boutique/catalog";
import type { MapConcept } from "@/lib/mapConcept";
import { addCanvasTexture, ensureAvatarTexture } from "../assets/manifest";
import { DEPTH } from "../config";
import { SpeechBubble } from "../entities/SpeechBubble";
import { AV_ANIM, AV_COLS } from "../sprites/avatarCore";
import { BOOTH_CX, BOOTH_FOOT, BOOTH_H, BOOTH_W, boothGrid, type BoothVariant } from "../sprites/boutiqueBooth";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { makeCanvas } from "../sprites/pixel";
import { markCharTint } from "./charTint";
import { addTwinkle } from "./conceptLights";
import type { Lighting } from "./Lighting";

// 12/12 하이엔드 코디 부티크 상인·부스 (Phaser — 바닷가 SeaScene · 캠핑장 CampScene이 같이 쓴다).
// 운영자 「부티크는 누구한테 사야 하나? NPC 있어야 하는 거 아냐」 → 맵마다 전용 상인 + 작은 부스 (자리 protocol boutiqueBooth · 그림 sprites/boutiqueBooth).
//  - 상인 = 아바타 그림에 그 부티크 대표 한 벌을 입힌 사람 (바닷가 디자이너 마레 = 샌드 리넨 · 캠핑장 산들 실장 = 블랙 테크 트레일).
//    네 방향 시트 그대로: 평소엔 앞을 보고 숨쉬기, 가끔 좌우를 둘러보고, 가까이 온 사람·말 건 사람 쪽으로 돌아본다
//  - 이름표 = 바닷가·캠핑장 상인 NPC와 같은 꼴 (이름 + 위에 가게 이름 — world/forage 해녀 할망·낚시터 사장님)
//  - 가까이 오면 가끔 한마디 (말풍선 — 셀렉트숍 주인과 같은 틀), 말 걸기(E·탭) = 장면이 kind "boutique"를 받아 bridge boutique:open
//  - 부스·상인 발밑 충돌은 protocol(바닷가 seaColliders · 캠핑장 campStaticColliders)이 막는다 (걷기 격자·설 자리 판정도 같이)
//  - 맵 컨셉: 겨울은 간판·지붕에 눈, 크리스마스는 눈 + 차양 끝 솔가지 줄

/** 상인 차림 (몸 · 털 색 · 입은 벌) */
const MERCHANT: Readonly<Record<BoutiqueMap, { body: string; color: string; set: string }>> = {
  sea: { body: "tall", color: "#f3efe6", set: "sand-linen" },
  camp: { body: "hood", color: "#cfd6c8", set: "black-trail" },
};
const ROW = { down: 0, left: 1, right: 2, up: 3 } as const;
type Row = (typeof ROW)[keyof typeof ROW];
const BREATH_MS = 1000 / AV_ANIM.idle.fps;
/** 말 건 사람 쪽을 보고 있는 시간 · 가까이 온 사람을 보는 거리 */
const TURN_MS = 6_000;
const LOOK_NEAR = 56;
/** 말풍선: 이 거리 안에 들어오면 · 다음 말까지 */
const SAY_NEAR = 64;
const SAY_EVERY_MS = 9000;
/** 혼자 있을 때 둘러보기 (가끔 옆을 1.6초) */
const GLANCE_EVERY_MS = 7_000;
const GLANCE_MS = 1_600;
/** 이름표: 머리 위 (가게 이름은 그 위 한 줄) */
const NAME_GAP = 27;
const TITLE_GAP = 35;

export type BoutiqueViewDeps = {
  scene: Phaser.Scene;
  map: BoutiqueMap;
  atlas: GlyphAtlas;
  reduced: boolean;
  /** 지금 맵 컨셉 (눈·크리스마스 장식) */
  concept: () => MapConcept;
  /** 말 걸기 자리 (장면 interactables — 바닷가 SeaMap · 캠핑장 CampMap setCartItems "boutique") */
  setItems: (items: { id: string; x: number; y: number; r: number; label: string }[]) => void;
  player: () => { x: number; y: number } | null;
};

const texKey = (map: BoutiqueMap, v: BoothVariant) => `boutique-booth-${map}-${v}`;

export class BoutiqueView {
  private readonly booth: Phaser.GameObjects.Image;
  private readonly merchant: Phaser.GameObjects.Image;
  private readonly name: Phaser.GameObjects.BitmapText;
  private readonly title: Phaser.GameObjects.BitmapText;
  private readonly bubble: SpeechBubble;
  private readonly lights: [number, number, number, number][];
  /** 차양 밑 조명 · 간판 · 상인 둘레 따뜻한 빛 (더하기 겹 — 낮엔 은은히·밤엔 환히, conceptLights) */
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly home: Row;
  private variant: BoothVariant | null = null;
  private row: Row;
  private turnUntil = 0;
  private glanceAt: number;
  private glanceRow: Row | null = null;
  private frame = -1;
  private sayAt = 0;
  private lastLine = -1;
  private checkAt = 0;

  constructor(private readonly d: BoutiqueViewDeps) {
    const s = d.scene;
    const B = BOUTIQUE_BOOTHS[d.map];
    const C = BOUTIQUE_COPY[d.map];
    let lights: [number, number, number, number][] = [];
    let lamps: [number, number][] = [];
    for (const v of ["plain", "snow", "xmas"] as const) {
      const key = texKey(d.map, v);
      const art = boothGrid(d.map, v);
      if (v === "plain") {
        lights = art.lights;
        lamps = art.lamps;
      }
      if (!s.textures.exists(key)) addCanvasTexture(s, key, { canvas: art.g.toCanvas() });
    }
    this.lights = lights;
    ensureGlow(s);
    const left = B.x - BOOTH_CX;
    const top = B.y - BOOTH_FOOT;
    lamps.forEach(([lx, ly], i) => this.glows.push(addTwinkle(s, GLOW, left + lx, top + ly + 4, 0.5, 0.5, { reduced: d.reduced, phase: i, alpha: 0.9 }).setScale(0.65)));
    this.glows.push(addTwinkle(s, GLOW, B.x, top + 8, 0.5, 0.5, { reduced: d.reduced, alpha: 0.55 }).setScale(0.55));
    this.glows.push(addTwinkle(s, GLOW, B.merchant.x, B.merchant.y - 12, 0.5, 0.5, { reduced: d.reduced, phase: 1, alpha: 0.32 }).setScale(0.6));
    this.booth = s.add
      .image(B.x, B.y, texKey(d.map, "plain"))
      .setOrigin(BOOTH_CX / BOOTH_W, BOOTH_FOOT / BOOTH_H)
      .setDepth(B.y);
    const M = MERCHANT[d.map];
    const look = BOUTIQUE_SETS.find((x) => x.id === M.set)?.items ?? [];
    const key = ensureAvatarTexture(s, M.color, look, M.body);
    const m = B.merchant;
    this.home = ROW[m.facing];
    this.row = this.home;
    this.merchant = markCharTint(s.add.image(m.x, m.y, key, 0).setOrigin(0.5, 27 / 28).setDepth(m.y));
    d.atlas.ensure(C.merchant + (C.tag ?? "") + C.title + C.lines.join("") + boutiqueTalkLabel(d.map));
    this.name = s.add.bitmapText(m.x, m.y - NAME_GAP, FONT_KEY, C.tag ?? C.merchant, FONT_PX).setOrigin(0.5, 1).setTint(0xffe8b0).setDepth(DEPTH.labels - 1);
    this.title = s.add.bitmapText(m.x, m.y - TITLE_GAP, FONT_KEY, C.title, FONT_PX).setOrigin(0.5, 1).setTint(0xc8d8b0).setAlpha(0.85).setDepth(DEPTH.labels - 1);
    this.bubble = new SpeechBubble(s, d.atlas);
    this.glanceAt = GLANCE_EVERY_MS * (0.5 + Math.random());
    d.setItems([{ id: `boutique:${d.map}`, x: m.x, y: m.y + 10, r: BOUTIQUE_MERCHANT_R, label: boutiqueTalkLabel(d.map) }]);
    this.syncVariant();
  }

  /** 겨울·크리스마스판 그림 (판이 바뀌면 1초 안에 맞춘다) */
  private syncVariant(): void {
    const c = this.d.concept();
    const v: BoothVariant = c === "christmas" ? "xmas" : c === "winter" ? "snow" : "plain";
    if (v === this.variant) return;
    this.variant = v;
    this.booth.setTexture(texKey(this.d.map, v));
  }

  /** 말 건 사람 쪽으로 돌아본다 (잠시 뒤 다시 원래 쪽) */
  faceTo(px: number, py: number, now: number): void {
    this.row = rowToward(this.merchantAt, px, py);
    this.turnUntil = now + TURN_MS;
    this.glanceRow = null;
  }

  private get merchantAt(): { x: number; y: number } {
    return BOUTIQUE_BOOTHS[this.d.map].merchant;
  }

  /** 매 프레임: 숨쉬기 · 둘러보기 · 가까이 온 사람 보기 · 말풍선 · 이름표 배율 */
  update(now: number, labelScale: number): void {
    if (now >= this.checkAt) {
      this.checkAt = now + 1000;
      this.syncVariant();
    }
    const m = this.merchantAt;
    const pl = this.d.player();
    const dist = pl ? Math.hypot(pl.x - m.x, pl.y - m.y) : Infinity;
    // 보는 쪽: 말 건 뒤 잠시 → 가까이 온 사람 → 가끔 둘러보기 → 원래 쪽
    if (now >= this.turnUntil) {
      if (pl && dist <= LOOK_NEAR) this.row = rowToward(m, pl.x, pl.y);
      else if (!this.d.reduced && now >= this.glanceAt) {
        if (this.glanceRow === null) {
          this.glanceRow = Math.random() < 0.5 ? ROW.left : ROW.right;
          this.glanceAt = now + GLANCE_MS;
        } else {
          this.glanceRow = null;
          this.glanceAt = now + GLANCE_EVERY_MS * (0.7 + Math.random() * 0.6);
        }
        this.row = this.glanceRow ?? this.home;
      } else if (this.glanceRow === null) this.row = this.home;
    }
    const f = this.row * AV_COLS + AV_ANIM.idle.col + (this.d.reduced ? 0 : Math.floor(now / BREATH_MS) % AV_ANIM.idle.frames);
    if (f !== this.frame) {
      this.frame = f;
      this.merchant.setFrame(f);
    }
    // 말풍선: 가까이 오면 바로 한마디, 머무르면 가끔 (같은 말 두 번 연달아 안 한다)
    if (dist > SAY_NEAR) this.sayAt = Math.max(this.sayAt, now + 1200);
    else if (now >= this.sayAt) {
      const lines = BOUTIQUE_COPY[this.d.map].lines;
      let k = Math.floor(Math.random() * lines.length);
      if (k === this.lastLine) k = (k + 1) % lines.length;
      this.lastLine = k;
      this.bubble.show(lines[k], now);
      this.sayAt = now + SAY_EVERY_MS;
    }
    this.bubble.place(m.x, this.title.y - this.title.displayHeight - 1, labelScale, now, true);
    if (this.name.scaleX !== labelScale) {
      this.name.setScale(labelScale);
      this.title.setScale(labelScale);
    }
    // 가게 이름은 이름표 바로 위 한 줄 (이름표 글씨 높이만큼 — 확대해도 붙어 있게)
    this.title.setY(m.y - NAME_GAP - this.name.displayHeight - 2 * labelScale);
  }

  /** 밤 어둠에 빛 구멍: 차양 밑 조명 둘 · 간판 · 앞 소품 · 상인 둘레 */
  addLights(lit: Lighting): void {
    const B = BOUTIQUE_BOOTHS[this.d.map];
    const left = B.x - BOOTH_CX;
    const top = B.y - BOOTH_FOOT;
    for (const [x, y, r, a] of this.lights) lit.add(left + x, top + y, r, a);
    lit.add(B.merchant.x, B.merchant.y - 8, 26, 0.5);
  }

  destroy(): void {
    this.booth.destroy();
    for (const g of this.glows) g.destroy();
    this.merchant.destroy();
    this.name.destroy();
    this.title.destroy();
    this.bubble.destroy();
    this.d.setItems([]);
  }
}

function rowToward(from: { x: number; y: number }, px: number, py: number): Row {
  const dx = px - from.x;
  const dy = py - from.y;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? ROW.left : ROW.right) : dy < 0 ? ROW.up : ROW.down;
}

const GLOW = "boutique-glow";
/** 따뜻한 둥근 빛 두 장 (반짝임 — conceptLights addTwinkle이 번갈아 보인다) */
function ensureGlow(scene: Phaser.Scene): void {
  if (scene.textures.exists(GLOW)) return;
  const R = 24;
  const { canvas, ctx } = makeCanvas(R * 4, R * 2);
  for (let f = 0; f < 2; f++) {
    const cx = f * R * 2 + R;
    const g = ctx.createRadialGradient(cx, R, 0, cx, R, R);
    g.addColorStop(0, `rgba(255,222,160,${f ? 0.62 : 0.72})`);
    g.addColorStop(0.35, "rgba(255,190,110,0.28)");
    g.addColorStop(1, "rgba(255,160,80,0)");
    ctx.fillStyle = g;
    ctx.fillRect(f * R * 2, 0, R * 2, R * 2);
  }
  addCanvasTexture(scene, GLOW, { canvas, frameW: R * 2, frameH: R * 2 });
}
