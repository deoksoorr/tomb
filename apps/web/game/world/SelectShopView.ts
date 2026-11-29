import * as Phaser from "phaser";
import type { MapId } from "@tomb/protocol";
import { SELECT_COPY, SELECT_ROPE_DX, SELECT_ROPE_DY, selectColliders, selectOwnerAt, selectTalks, type SelectTalk } from "@/lib/selectShop/cart";
import { cartWatch } from "@/lib/carts/watch";
import type { CartSpotView } from "@/lib/carts/view";
import type { MapConcept } from "@/lib/mapConcept";
import { addCanvasTexture } from "../assets/manifest";
import { CART_CX, CART_FOOT, CART_H, CART_W, cartGrid, OWNER_H, OWNER_SEQ, OWNER_STEP_MS, OWNER_W, ownerSheet, ROPE_FOOT, ROPE_H, ROPE_W, ropeGrid, spotGrid } from "../sprites/selectCart";
import { Grid, makeCanvas } from "../sprites/pixel";
import { addTwinkle } from "./conceptLights";
import type { Lighting } from "./Lighting";
import { SpeechBubble } from "../entities/SpeechBubble";
import type { GlyphAtlas } from "../text/GlyphAtlas";

// 11/29 비밀 수레 「밤의 셀렉트숍」 (붕어빵 수레 BungeoCartView와 같은 틀). 일정·자리는 서버에만 (lib/selectShop/schedule — 모든 채널이 같다).
//  화면은 서버가 알려 주는 지금 상태(lib/carts/watch — GET /api/selectshop?view=1: 열린 동안만 자리)대로 세운다.
//  - 열린 동안(하루 30%·밤 8시~새벽 1시 중 1시간 30분)이고 그 회차 자리가 이 맵이면 그 자리에 수레·주인·벨벳 줄·불빛·몸 충돌·말 걸기가 생긴다. 닫히면 아무것도 없다
//  - 지도·미니맵·길 안내 목록에는 넣지 않는다 (말 걸기는 setItems로 열린 동안만)
//  - 맵 컨셉: 겨울은 지붕·간판에 눈, 크리스마스는 눈 + 솔가지 줄·빨간 열매
//  - 개발 서버: POST /api/dev/selectshop { spot }으로 열면 서버 상태에 그 자리가 실려 그대로 선다 (11/29 localStorage 앞당김·강제 자리는 없앴다)

const TEX = {
  cart: "selectshop-cart",
  owner: "selectshop-owner",
  rope: "selectshop-rope",
  spot: "selectshop-spot",
  glow: "selectshop-glow",
} as const;
type Variant = "plain" | "snow" | "xmas";

export type SelectShopDeps = {
  scene: Phaser.Scene;
  /** 이 장면의 맵 (그 회차 자리가 이 맵일 때만 수레가 선다) */
  map: MapId;
  reduced: boolean;
  colliders: Phaser.Physics.Arcade.StaticGroup;
  /** 지금 맵 컨셉 (눈·크리스마스 장식) */
  concept: () => MapConcept;
  /** 열린 동안만 말 걸기 자리 (닫히면 빈 목록) */
  setItems: (items: SelectTalk[]) => void;
  /** 11/29 주인 말풍선 (가까이 오면 가끔 한마디 — SELECT_COPY.ownerLines) */
  talk: { atlas: GlyphAtlas; player: () => { x: number; y: number } | null; labelScale: () => number };
};

/** 주인 말풍선: 이 거리 안에 들어오면 · 다음 말까지 */
const SAY_NEAR = 64;
const SAY_EVERY_MS = 9000;

const spotKey = (s: CartSpotView | null) => (s ? `${s.map}:${s.x}:${s.y}` : "");

export class SelectShopView {
  private readonly cart: Phaser.GameObjects.Image;
  private readonly owner: Phaser.GameObjects.Image;
  private readonly rope: Phaser.GameObjects.Image;
  private readonly zones: Phaser.GameObjects.Zone[] = [];
  /** 스포트 빛 원뿔 · 차양 꼬마 전구 · 간판 · 주인 둘레 (더하기 겹 — 낮엔 은은히·밤엔 환히, conceptLights) */
  private readonly glows: {
    img: Phaser.GameObjects.Image;
    dx: number;
    dy: number;
  }[] = [];
  private readonly lights: [number, number, number, number][];
  private open: boolean | null = null;
  private spot: CartSpotView | null = null;
  private readonly unwatch: () => void;
  private variant: Variant | null = null;
  private checkAt = 0;
  private step = -1;
  private readonly bubble: SpeechBubble;
  private sayAt = 0;
  private lastLine = -1;

  constructor(private readonly d: SelectShopDeps) {
    const s = d.scene;
    const art = cartGrid();
    this.lights = art.lights;
    for (const v of ["plain", "snow", "xmas"] as const) {
      const key = `${TEX.cart}-${v}`;
      if (!s.textures.exists(key))
        addCanvasTexture(s, key, {
          canvas: cartGrid({
            snow: v !== "plain",
            xmas: v === "xmas",
          }).g.toCanvas(),
        });
      const rk = `${TEX.rope}-${v}`;
      if (!s.textures.exists(rk)) addCanvasTexture(s, rk, { canvas: ropeGrid(v !== "plain").toCanvas() });
    }
    if (!s.textures.exists(TEX.owner))
      addCanvasTexture(s, TEX.owner, {
        canvas: ownerSheet().toCanvas(),
        frameW: OWNER_W,
        frameH: OWNER_H,
      });
    if (!s.textures.exists(TEX.spot)) {
      const sheet = new Grid(CART_W * 2, CART_H);
      const sp = spotGrid();
      sheet.draw(sp, 0, 0);
      sheet.draw(sp, CART_W, 0);
      addCanvasTexture(s, TEX.spot, {
        canvas: sheet.toCanvas(),
        frameW: CART_W,
        frameH: CART_H,
      });
    }
    ensureGlow(s);
    this.cart = s.add
      .image(0, 0, `${TEX.cart}-plain`)
      .setOrigin(CART_CX / CART_W, CART_FOOT / CART_H)
      .setVisible(false);
    this.owner = s.add
      .image(0, 0, TEX.owner, 0)
      .setOrigin(0.5, (OWNER_H - 1) / OWNER_H)
      .setVisible(false);
    this.rope = s.add
      .image(0, 0, `${TEX.rope}-plain`)
      .setOrigin(13 / ROPE_W, ROPE_FOOT / ROPE_H)
      .setVisible(false);
    const glow = (
      key: string,
      dx: number,
      dy: number,
      o: {
        scale?: number;
        alpha: number;
        phase?: number;
        ox?: number;
        oy?: number;
      },
    ) => {
      const img = addTwinkle(s, key, 0, 0, o.ox ?? 0.5, o.oy ?? 0.5, {
        reduced: d.reduced,
        phase: o.phase ?? 0,
        alpha: o.alpha,
      })
        .setScale(o.scale ?? 1)
        .setVisible(false);
      this.glows.push({ img, dx, dy });
    };
    // 스포트 빛 원뿔 (수레 그림과 같은 크기 — 원점도 같다)
    glow(TEX.spot, 0, 0, {
      alpha: 0.9,
      ox: CART_CX / CART_W,
      oy: CART_FOOT / CART_H,
    });
    const left = -CART_CX;
    const top = -CART_FOOT;
    for (const [lx, ly] of art.lamps) glow(TEX.glow, left + lx, top + ly, { scale: 0.5, alpha: 0.85 });
    art.bulbs.forEach(([bx, by], i) =>
      glow(TEX.glow, left + bx, top + by, {
        scale: 0.16,
        alpha: 0.9,
        phase: i % 2,
      }),
    );
    glow(TEX.glow, 0, top + 6, { scale: 0.45, alpha: 0.5 });
    // 11/29 운영자: 밤에 주인 둘레를 더 밝게
    const o = selectOwnerAt({ x: 0, y: 0 });
    glow(TEX.glow, o.x, o.y - 12, { scale: 0.7, alpha: 0.42 });
    this.bubble = new SpeechBubble(s, d.talk.atlas);
    for (const c of selectColliders({ x: 0, y: 0 })) {
      const z = s.add.zone(c.x + c.w / 2, c.y + c.h / 2, c.w, c.h);
      s.physics.add.existing(z, true);
      (z.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      d.colliders.add(z);
      this.zones.push(z);
    }
    // 서버 상태를 받으면 바로 맞춘다 (맵을 옮겼으면 새로 묻는다)
    this.unwatch = cartWatch.selectshop.subscribe(() => this.sync());
    cartWatch.selectshop.refresh();
  }

  /** 이 맵에 수레가 열려 있는지 (마지막 확인 값) */
  get isOpen(): boolean {
    return this.open === true;
  }

  private place(spot: CartSpotView): void {
    const { x, y } = spot;
    this.cart.setPosition(x, y).setDepth(y);
    const o = selectOwnerAt(spot);
    this.owner.setPosition(o.x, o.y).setDepth(o.y);
    this.rope.setPosition(x + SELECT_ROPE_DX, y + SELECT_ROPE_DY).setDepth(y + SELECT_ROPE_DY);
    for (const g of this.glows) g.img.setPosition(x + g.dx, y + g.dy);
    selectColliders(spot).forEach((c, i) => {
      const z = this.zones[i];
      z.setPosition(c.x + c.w / 2, c.y + c.h / 2);
      (z.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
    });
  }

  private sync(): void {
    const live = cartWatch.selectshop.openSpot();
    const open = !!live && live.map === this.d.map;
    const spot = open ? live : null;
    const c = this.d.concept();
    const variant: Variant = c === "christmas" ? "xmas" : c === "winter" ? "snow" : "plain";
    if (variant !== this.variant) {
      this.variant = variant;
      this.cart.setTexture(`${TEX.cart}-${variant}`);
      this.rope.setTexture(`${TEX.rope}-${variant}`);
    }
    if (open === this.open && spotKey(spot) === spotKey(this.spot)) return;
    this.open = open;
    this.spot = spot;
    if (spot) this.place(spot);
    for (const o of [this.cart, this.owner, this.rope]) o.setVisible(open);
    for (const g of this.glows) g.img.setVisible(open);
    for (const z of this.zones) (z.body as Phaser.Physics.Arcade.StaticBody).enable = open;
    this.d.setItems(open && spot ? selectTalks(spot) : []);
  }

  /** 매 프레임: 1초마다 열림 확인, 주인 숨쉬기·반짝·흘끗 */
  update(now: number): void {
    if (now >= this.checkAt) {
      this.checkAt = now + 1000;
      this.sync();
    }
    if (!this.open || !this.spot) {
      this.bubble.hide();
      return;
    }
    const i = this.d.reduced ? 0 : Math.floor(now / OWNER_STEP_MS) % OWNER_SEQ.length;
    if (i !== this.step) {
      this.step = i;
      this.owner.setFrame(OWNER_SEQ[i]);
    }
    // 주인 말풍선: 가까이 오면 바로 한마디, 머무르면 가끔 (같은 말 두 번 연달아 안 한다)
    const o = selectOwnerAt(this.spot);
    const pl = this.d.talk.player();
    const near = !!pl && Math.hypot(pl.x - o.x, pl.y - o.y) <= SAY_NEAR;
    if (!near) this.sayAt = Math.max(this.sayAt, now + 1200);
    else if (now >= this.sayAt) {
      const lines = SELECT_COPY.ownerLines;
      let k = Math.floor(Math.random() * lines.length);
      if (k === this.lastLine) k = (k + 1) % lines.length;
      this.lastLine = k;
      this.bubble.show(lines[k], now);
      this.sayAt = now + SAY_EVERY_MS;
    }
    this.bubble.place(o.x, o.y - 24, this.d.talk.labelScale(), now, true);
  }

  /** 밤 어둠에 빛 구멍: 스포트 조명 둘 · 진열대 · 간판 · 수레 앞 바닥 · 주인 둘레 */
  addLights(lit: Lighting): void {
    const sp = this.spot;
    if (!this.open || !sp) return;
    const left = sp.x - CART_CX;
    const top = sp.y - CART_FOOT;
    for (const [x, y, r, a] of this.lights) lit.add(left + x, top + y, r, a);
    const o = selectOwnerAt(sp);
    lit.add(o.x, o.y - 10, 26, 0.65);
  }

  destroy(): void {
    this.unwatch();
    for (const o of [this.cart, this.owner, this.rope, ...this.glows.map((g) => g.img), ...this.zones]) o.destroy();
    this.bubble.destroy();
    this.d.setItems([]);
  }
}

/** 따뜻한 둥근 빛 두 장 (반짝임 — conceptLights addTwinkle이 번갈아 보인다) */
function ensureGlow(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX.glow)) return;
  const R = 24;
  const { canvas, ctx } = makeCanvas(R * 4, R * 2);
  for (let f = 0; f < 2; f++) {
    const cx = f * R * 2 + R;
    const g = ctx.createRadialGradient(cx, R, 0, cx, R, R);
    g.addColorStop(0, `rgba(255,214,140,${f ? 0.66 : 0.75})`);
    g.addColorStop(0.35, "rgba(255,184,100,0.3)");
    g.addColorStop(1, "rgba(255,160,80,0)");
    ctx.fillStyle = g;
    ctx.fillRect(f * R * 2, 0, R * 2, R * 2);
  }
  addCanvasTexture(scene, TEX.glow, { canvas, frameW: R * 2, frameH: R * 2 });
}
