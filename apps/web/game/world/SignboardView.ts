import * as Phaser from "phaser";
import { hourStart, nowShowing, SIGN_SLOT_MS, type SignMap, type SignSlot } from "@/lib/signboard/rules";
import { bridge } from "../bridge";
import { DEPTH } from "../config";
import { glowDepth, occluders, type OccRect } from "./occluders";
import { drawSignBulbs, drawSignRimGlow, drawSignBy, drawSignFrame, drawSignText, SIGN_ART_FOOT, SIGN_BAND, SIGN_FONT, SIGN_LED_FONT, SIGN_RES, SIGN_SPEED, SIGN_TEXT_WIN } from "./signboardArt";
import { SIGN_EAVE, SIGN_H, SIGN_LEG, SIGN_ROOF, SIGN_W, SIGN_TALK_LABEL, SIGN_TALK_R, SIGNBOARD_SPOTS, signboardTalkAt } from "./signboardSpots";
import type { Lighting } from "./Lighting";

// 12/17 맵 전광판 (Phaser — 마을 WorldScene · 바닷가 SeaScene · 캠핑장 CampScene이 같이 쓴다). 자리·충돌은 signboardSpots, 그림은 signboardArt.
//  - 판 한 장 + 글씨 띠(잘라 보는 창만 민다 — 등대 전광판과 같은 방식) + 산 사람 띠
//  - 판 데이터: 들어올 때·1분마다·정시 직후 bridge signboard:want → UI(components/signboard)가 /api/signboard(전 채널 공통, CDN 15초)로 받아 signboard:board.
//    지금 문구는 받아 둔 24칸에서 시계로 고른다 (정시가 되면 다시 묻지 않아도 바로 바뀐다)
//  - 움직임 줄이기면 흐르지 않는다 (긴 문구는 앞부분만)
//  - 12/18 밤: 판 전체와 발밑에 빛 구멍(addLights — 다른 등불과 같은 어둠 층 규칙)이라 판·LED 글씨(점마다 번짐을 구워 둠)가 낮처럼 밝게 빛난다.
//    + 등대 전광판처럼 어둠 위 빛 층(가산, DEPTH.lights)에 글씨 번짐·전구·금빛 테 빛을 밤 정도만큼 얹는다.
//    판 앞(깊이 큰) 건물·나무가 판과 겹치면 그 빛은 판 바로 앞 깊이로 내린다 (오라와 같은 가림 규칙 — world/occluders glowDepth)
//    차양 전구는 두 장을 번갈아 반짝 (움직임 줄이기면 멈춤)
//  - 글씨는 점(월드 1px) 단위로 민다 (반 점씩 밀면 픽셀 맞춤에서 점이 뭉개진다)
//  - 말 걸기(E·탭): 마을은 layout 고정 목록(portal signboard), 바닷가·캠핑장은 setItems로 장면 목록에 끼운다

const WANT_MS = 60_000;
/** 아직 판을 못 받았으면 (화면 쪽이 늦게 붙었을 때) 이 간격으로 다시 묻는다 */
const WANT_FIRST_MS = 5_000;
const CHECK_MS = 1_000;

export type SignboardViewDeps = {
  scene: Phaser.Scene;
  map: SignMap;
  reduced: boolean;
  /** 말 걸기 자리 (바닷가 SeaMap · 캠핑장 CampMap setCartItems "signboard" — 마을은 layout이 따로) */
  setItems?: (items: { id: string; x: number; y: number; r: number; label: string }[]) => void;
};

let texSeq = 0;
const FRAME_KEY = "signboard-frame";
const BULB_KEYS = ["signboard-bulbs-0", "signboard-bulbs-1"] as const;
const BLINK_MS = 450;
const RIM_KEY = "signboard-rim";
/** 빛 층 세기를 내리는 때: 이만큼 addLights가 안 불리면 낮 */
const LIT_STALE_MS = 600;

export class SignboardView {
  private readonly frame: Phaser.GameObjects.Image;
  private readonly text: Phaser.GameObjects.Image;
  private readonly by: Phaser.GameObjects.Image;
  private readonly bulbs: Phaser.GameObjects.Image;
  private readonly glows: { text: Phaser.GameObjects.Image; bulbs: Phaser.GameObjects.Image; rim: Phaser.GameObjects.Image };
  private glowKey: string | null = null;
  private night = 0;
  private litAt = 0;
  private readonly box: OccRect;
  private blink = 0;
  private readonly offs: (() => void)[] = [];
  private readonly winX: number;
  private slots: SignSlot[] = [];
  private shown = { text: "", name: "" };
  private textKey: string | null = null;
  private byKey: string | null = null;
  private loop = 0;
  private off = -1;
  private t0 = 0;
  private startOff = 0;
  private checkAt = 0;
  private wantAt = 0;
  private dead = false;
  private got = false;

  constructor(private readonly d: SignboardViewDeps) {
    const s = d.scene;
    const P = SIGNBOARD_SPOTS[d.map];
    if (!s.textures.exists(FRAME_KEY)) s.textures.addCanvas(FRAME_KEY, drawSignFrame());
    BULB_KEYS.forEach((k, i) => {
      if (!s.textures.exists(k)) s.textures.addCanvas(k, drawSignBulbs(i as 0 | 1));
    });
    const left = P.x - SIGN_ART_FOOT.x;
    const top = P.y - SIGN_ART_FOOT.y;
    const k = 1 / SIGN_RES;
    this.frame = s.add.image(left, top, FRAME_KEY).setOrigin(0, 0).setScale(k).setDepth(P.y);
    this.winX = left + SIGN_EAVE + SIGN_TEXT_WIN.x;
    this.text = s.add
      .image(this.winX, top + SIGN_ROOF + SIGN_TEXT_WIN.y, FRAME_KEY)
      .setOrigin(0, 0)
      .setScale(k)
      .setDepth(P.y + 0.1)
      .setVisible(false);
    this.by = s.add
      .image(left + SIGN_EAVE + SIGN_BAND.x, top + SIGN_ROOF + SIGN_BAND.y, FRAME_KEY)
      .setOrigin(0, 0)
      .setScale(k)
      .setDepth(P.y + 0.1)
      .setVisible(false);
    this.bulbs = s.add.image(left, top, BULB_KEYS[0]).setOrigin(0, 0).setScale(k).setDepth(P.y + 0.2);
    if (!s.textures.exists(RIM_KEY)) s.textures.addCanvas(RIM_KEY, drawSignRimGlow());
    const glow = (img: Phaser.GameObjects.Image) => img.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setVisible(false);
    this.glows = {
      rim: glow(s.add.image(left, top, RIM_KEY).setOrigin(0, 0).setScale(k)),
      text: glow(s.add.image(this.winX, top + SIGN_ROOF + SIGN_TEXT_WIN.y, FRAME_KEY).setOrigin(0, 0).setScale(k)),
      bulbs: glow(s.add.image(left, top, BULB_KEYS[0]).setOrigin(0, 0).setScale(k)),
    };
    // 가림 검사 상자는 판 얼굴만 (다리 옆 울타리·덤불까지 치면 판 빛이 늘 어둠 아래로 내려간다)
    this.box = { x0: left + SIGN_EAVE, y0: top, x1: left + SIGN_EAVE + SIGN_W, y1: top + SIGN_ROOF + SIGN_H };
    if (d.setItems) {
      const t = signboardTalkAt(d.map);
      d.setItems([{ id: `signboard:${d.map}`, x: t.x, y: t.y, r: SIGN_TALK_R, label: SIGN_TALK_LABEL }]);
    }
    this.offs.push(
      bridge.on("signboard:board", (b) => {
        if (b.map !== d.map) return;
        this.got = true;
        this.slots = b.slots;
        this.sync();
      }),
    );
    const last = bridge.last("signboard:board");
    if (last?.map === d.map) this.slots = last.slots;
    this.sync(true);
    // 글꼴이 아직 안 받아졌으면 받아진 뒤 다시 굽는다
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (fonts && !(fonts.check(`12px ${SIGN_FONT}`) && fonts.check(`10px ${SIGN_LED_FONT}`)))
      void Promise.all([fonts.load(`12px ${SIGN_FONT}`), fonts.load(`10px ${SIGN_LED_FONT}`)])
        .then(() => {
          if (!this.dead) this.sync(true);
        })
        .catch(() => {});
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  /** 지금 문구가 바뀌었으면 다시 굽는다 (force = 같아도) */
  private sync(force = false): void {
    const cur = nowShowing({ slots: this.slots }, Date.now());
    if (!force && cur.text === this.shown.text && cur.name === this.shown.name) return;
    this.shown = { text: cur.text, name: cur.name };
    const s = this.d.scene;
    const id = ++texSeq;
    const t = drawSignText(cur.text);
    const tk = `signboard-text-${this.d.map}-${id}`;
    s.textures.addCanvas(tk, t.canvas);
    const gk = `signboard-glow-${this.d.map}-${id}`;
    s.textures.addCanvas(gk, t.glow);
    this.glows.text.setTexture(gk);
    const bk = `signboard-by-${this.d.map}-${id}`;
    s.textures.addCanvas(bk, drawSignBy(cur.name));
    this.text.setTexture(tk).setVisible(true);
    this.by.setTexture(bk).setVisible(true);
    for (const old of [this.textKey, this.byKey, this.glowKey]) if (old && s.textures.exists(old)) s.textures.remove(old);
    this.textKey = tk;
    this.glowKey = gk;
    this.byKey = bk;
    this.loop = t.loop;
    this.off = -1;
    // 처음엔 오른쪽 여백 끝에서 들어온다 (움직임 줄이기면 앞부분을 보인 채 멈춤)
    this.startOff = t.loop ? (this.d.reduced ? 0 : t.loop - t.win) : 0;
    this.t0 = Date.now();
    if (!t.loop) for (const img of [this.text, this.glows.text]) img.setCrop().setX(this.winX);
    this.scroll(Date.now());
  }

  private scroll(now: number): void {
    if (!this.loop) return;
    const run = this.d.reduced ? 0 : Math.floor(((now - this.t0) * SIGN_SPEED) / 1000) * SIGN_RES;
    const off = (this.startOff + run) % this.loop;
    if (off === this.off) return;
    this.off = off;
    for (const img of [this.text, this.glows.text]) img.setCrop(off, 0, SIGN_TEXT_WIN.w * SIGN_RES, SIGN_TEXT_WIN.h * SIGN_RES).setX(this.winX - off / SIGN_RES);
  }

  /** 매 프레임: 글씨 밀기 · 1초마다 지금 문구 확인 · 1분마다·정시 직후 판 다시 묻기 */
  update(): void {
    const now = Date.now();
    this.scroll(now);
    if (!this.d.reduced) {
      const b = Math.floor(now / BLINK_MS) % 2;
      if (b !== this.blink) {
        this.blink = b;
        this.bulbs.setTexture(BULB_KEYS[b]);
        this.glows.bulbs.setTexture(BULB_KEYS[b]);
      }
    }
    this.glowTick(now);
    if (now >= this.checkAt) {
      this.checkAt = now + CHECK_MS;
      this.sync();
    }
    if (now >= this.wantAt) {
      // 정시 2초 뒤에 한 번 더 (방금 끝난 칸·막 잡힌 칸을 맞춘다)
      const nextHour = hourStart(now) + SIGN_SLOT_MS + 2_000;
      this.wantAt = Math.min(now + (this.got ? WANT_MS : WANT_FIRST_MS), nextHour);
      bridge.emit("signboard:want", { map: this.d.map });
    }
  }

  /** 밤 빛 층: 세기는 밤 정도(어둠 세기 × 2.2, 등대 전광판과 같다) · 깊이는 가림 규칙 */
  private glowTick(now: number): void {
    const n = now - this.litAt < LIT_STALE_MS ? this.night : 0;
    const on = n > 0.01;
    const depth = on ? glowDepth(occluders(this.d.scene), SIGNBOARD_SPOTS[this.d.map].y + 0.2, this.box, DEPTH.lights + 0.1) : 0;
    const a = { rim: 0.75 * n, text: 0.9 * n, bulbs: 0.8 * n };
    for (const key of ["rim", "text", "bulbs"] as const) {
      const img = this.glows[key];
      img.setVisible(on && (key !== "text" || this.text.visible));
      if (on) img.setAlpha(a[key]).setDepth(depth + (key === "bulbs" ? 0.02 : key === "text" ? 0.01 : 0));
    }
  }

  /** 밤 어둠에 빛 구멍: 판 전체(좌·우 둘 + 가운데) + 발밑에 번진 빛 */
  addLights(lit: Lighting): void {
    this.night = Math.min(1, Math.max(0, lit.level) * 2.2);
    this.litAt = Date.now();
    const P = SIGNBOARD_SPOTS[this.d.map];
    const cy = P.y - SIGN_LEG - SIGN_H / 2 - 1;
    lit.add(P.x, cy, 46, 1);
    lit.add(P.x - 20, cy, 30, 1);
    lit.add(P.x + 20, cy, 30, 1);
    lit.add(P.x, P.y - 4, 44, 0.45);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    for (const off of this.offs) off();
    const s = this.d.scene;
    this.frame.destroy();
    this.text.destroy();
    this.by.destroy();
    this.bulbs.destroy();
    for (const img of Object.values(this.glows)) img.destroy();
    for (const k of [this.textKey, this.byKey, this.glowKey]) if (k && s.textures?.exists(k)) s.textures.remove(k);
    this.d.setItems?.([]);
  }
}
