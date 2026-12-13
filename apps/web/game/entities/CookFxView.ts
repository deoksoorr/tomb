import * as Phaser from "phaser";
import { liveCookFx, sameCookFx, type CookFx } from "@tomb/protocol";
import { addCanvasTexture, avatarTexLedger, registerAvatarAnims, TEX } from "../assets/manifest";
import { AV_H, AV_W } from "../sprites/avatar";
import { CK_ART, ckArtGrid, headIconOf, type CkArtId } from "../sprites/cookFxArt";
import { ckGrowOf, ckSheetArtTop, ckSheetKey, ckSheetPad, ckSizeOf, cookColorSheet, walkPose, type WalkPose } from "../sprites/cookFxBody";
import { CK_RAIN_LIFT, CookFxSim, EMPTY_SLOTS, slotsOf, type CkCmd, type CkInput, type CookSlots } from "../sprites/cookFxSim";
import { glowTime } from "../sprites/dyeFxCore";
import { DEPTH } from "../config";
import { glowDepth, imgRect, occluders, type OccRect } from "../world/occluders";
import { markCharTint } from "../world/charTint";
import type { CfxDepth } from "./CosmeticFxView";

// 12/1 요리 꾸미기 버프를 아바타 한 명에 그린다 (AvatarView가 하나씩 가진다 — 내 캐릭터·다른 사람 모두).
//  - 몸 색: 천 픽셀만 다시 칠한 변형 시트 (키 = 원래 시트 + "^ck-버프", 애니메이션도 같은 배치) — AvatarView.retexture가 이 키를 쓴다
//  - 몸 크기: 그림 배율 (바베큐 커짐처럼 발바닥 기준) · 걸음걸이: 그림 자세 · 점프 높이: AvatarView가 곱한다
//  - 둘레 효과·발자국·몸 색 덧그림: CookFxSim 명령을 이미지 풀로 · 머리 위: 머리와 이름표 사이 아이콘 (벤치 상태 아이콘이 있으면 쉰다)
// 끝나는 시각이 지나면 refresh가 저절로 뺀다 (서버 소식 없이).

const texKey = (art: CkArtId) => `ckfx-${art}`;

/** 요리 꾸미기 그림 텍스처 (처음 쓸 때만 굽는다 — 12/3 CookFunView 앉으면 김도 같이 쓴다) */
export function ensureArt(scene: Phaser.Scene, art: CkArtId): string {
  const key = texKey(art);
  if (!scene.textures.exists(key)) {
    const a = CK_ART[art];
    addCanvasTexture(scene, key, { canvas: ckArtGrid(art).toCanvas(), frameW: a.w, frameH: a.h });
  }
  return key;
}

/** 몸 색 변형 시트 키 (원래 시트 키 뒤에) */
export const cookSheetKey = (base: string, color: string) => `${base}^ck-${color}`;

/** 몸 색 변형 시트를 준비한다 (없을 때만 굽는다 — 원래 시트와 같은 배치·애니메이션. 12/3 대두·금빛 테두리는 칸이 넓다 — ckSheetPad, AvatarView가 원점을 그만큼 옮긴다) */
export function ensureCookSheet(scene: Phaser.Scene, base: string, spec: string, look: readonly string[], body: string, color: string): string {
  const key = cookSheetKey(base, color);
  const pad = ckSheetPad(color);
  if (!scene.textures.exists(key)) addCanvasTexture(scene, key, { canvas: cookColorSheet(spec, look, body, color).toCanvas(), frameW: AV_W + pad.x * 2, frameH: AV_H + pad.top });
  registerAvatarAnims(scene, key);
  return key;
}

export { cookFxOfBuffs, slotsOf, type CookSlots } from "../sprites/cookFxSim";

/** 「뿅」 소리 (장면이 효과음을 걸어 둔다 — 없으면 조용히) */
let ppyong: ((gain: number) => void) | null = null;
export function setCookPpyong(fn: ((gain: number) => void) | null): void {
  ppyong = fn;
}

/** 머리 위 아이콘이 오르내리는 주기 */
const HEAD_BOB_MS = 900;
/** 「뿅」 걸음 간격 (px) */
const PPYONG_STEP = 18;

export class CookFxView {
  private list: CookFx[] = [];
  private slots: CookSlots = { ...EMPTY_SLOTS };
  /** 다음에 끝나는 시각 (그때 다시 본다) */
  private nextEnd = Infinity;
  private readonly sim = new CookFxSim();
  private pool: Phaser.GameObjects.Image[] = [];
  private readonly cmds: CkCmd[] = [];
  private readonly rect: OccRect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private readonly input: CkInput = { now: 0, x: 0, feet: 0, ground: 0, top: 0, depth: 0, dir: 0, moving: false, hidden: false, reduced: false, night: false, k: 1 };
  private head: Phaser.GameObjects.Image | null = null;
  private headGlow: Phaser.GameObjects.Image | null = null;
  private readonly depthCfg: CfxDepth | undefined;
  private readonly pose: WalkPose = { dx: 0, dy: 0, angle: 0, sx: 1, sy: 1 };
  private walked = 0;
  /** 머리 위 자리를 받았다 (syncHead on — 비구름이 쓴다) */
  private capOn = false;
  private lastX = NaN;
  private lastY = NaN;
  /** 잡고 있는 변형 시트 키 (원장) */
  private heldSheet: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
    private readonly isMe: boolean,
  ) {
    this.depthCfg = scene.data?.get("cfxDepth") as CfxDepth | undefined;
  }

  /** 목록 바꾸기. 달라졌으면 true (AvatarView가 시트·이름표·크기를 다시 맞춘다) */
  set(list: readonly CookFx[] | null | undefined, now = Date.now()): boolean {
    const next = liveCookFx(list ?? [], now);
    if (sameCookFx(next, this.list)) return false;
    this.list = next;
    return this.refresh(now, true);
  }

  /** 끝난 버프를 뺀다 (AvatarView가 프레임마다 부른다 — 다음 끝나는 시각 전엔 바로 돌아간다). now = epoch ms. 칸이 바뀌었으면 true */
  refresh(now: number, force = false): boolean {
    if (!force && now < this.nextEnd) return false;
    this.list = liveCookFx(this.list, now);
    this.nextEnd = this.list.reduce((m, b) => Math.min(m, b.u), Infinity);
    const s = slotsOf(this.list, now);
    const changed = (Object.keys(s) as (keyof CookSlots)[]).some((k) => s[k] !== this.slots[k]);
    this.slots = s;
    this.sim.set(s.aura, s.foot, s.color);
    if (changed && !s.head) this.dropHead();
    return changed;
  }

  get current(): CookSlots {
    return this.slots;
  }

  get active(): boolean {
    return this.list.length > 0;
  }

  /** 변형 시트 묶음 (다시 칠할 몸 색·금빛 테두리 · 대두 · 요리사 모자 — 없으면 null) */
  get colorKey(): string | null {
    const s = this.slots;
    return ckSheetKey(s.color, s.size, s.head);
  }

  /** 변형 시트 칸 여백 (대두·금빛 테두리 — AvatarView가 표시 원점을 그만큼 옮긴다) */
  get sheetPad(): { x: number; top: number } {
    return ckSheetPad(this.colorKey);
  }

  /** 변형 시트의 그림 맨 위 (대두·요리사 모자로 높아진 머리). 변형 시트가 없으면 base 그대로 */
  sheetArtTop(spec: string, look: readonly string[], body: string, base: number): number {
    const key = this.colorKey;
    return key ? ckSheetArtTop(spec, look, body, key, base) : base;
  }

  /** 그림 배율 (몸 크기) */
  get size(): { sx: number; sy: number } {
    return ckSizeOf(this.slots.size);
  }

  /** 12/3 「커짐」 배율 (바베큐 커짐과 같은 갈래 — AvatarView가 둘 중 큰 쪽을 쓴다) */
  get grow(): number {
    return ckGrowOf(this.slots.size);
  }

  /** 12/3 몸 그림 투명도 (유령: 반투명 — 천천히 흐려졌다 짙어졌다, 움직임 줄이기면 그대로) */
  bodyAlpha(now: number): number {
    if (this.slots.color !== "ghost") return 1;
    return this.reduced ? 0.5 : 0.5 + 0.08 * Math.sin(now / 900);
  }

  /** 점프 높이 배율 */
  get jumpMul(): number {
    return this.slots.fun === "jump" ? 1.5 : 1;
  }

  /** 걸음걸이 자세 (side = 오른쪽 1 · 왼쪽 −1 · 앞뒤 0) */
  walk(now: number, moving: boolean, run: boolean, side: number): WalkPose {
    return walkPose(this.slots.walk, now, moving, run, side, this.reduced, this.pose);
  }

  /** 머리 위 아이콘 높이 (이름표를 올릴 양 — 아이콘 + 1px 틈, 12/3 비구름이 있으면 그 높이도). 없으면 0 */
  get headLift(): number {
    const a = headIconOf(this.slots.head ? `head.${this.slots.head}` : null);
    return (a ? CK_ART[a].h + 1 : 0) + this.rainLift;
  }

  /** 비구름이 차지하는 머리 위 높이 (아이콘은 그 위에) */
  private get rainLift(): number {
    return this.slots.aura === "rain" ? CK_RAIN_LIFT : 0;
  }

  /** 변형 시트를 원장에 잡는다 (안 쓰게 된 키는 놓는다) */
  holdSheet(key: string | null): void {
    if (key === this.heldSheet) return;
    const ledger = avatarTexLedger(this.scene.game);
    if (key) ledger.hold(key);
    if (this.heldSheet) ledger.release(this.heldSheet);
    this.heldSheet = key;
  }

  /**
   * 프레임마다: 둘레 효과·발자국·덧그림. f = 그림 자리 (AvatarView가 채운다), vis = 보이는지, fade = 실내로 들어가며 흐려짐.
   * 「뿅」은 걸은 거리로 (내 캐릭터는 그대로, 다른 사람은 화면 안·작게)
   */
  sync(f: Omit<CkInput, "night" | "reduced">, vis: boolean, fade: number): void {
    const now = f.now;
    if (this.slots.fun === "ppyong" && ppyong && vis) {
      if (f.moving && Number.isFinite(this.lastX)) {
        this.walked += Math.hypot(f.x - this.lastX, f.ground - this.lastY);
        if (this.walked >= PPYONG_STEP) {
          this.walked = 0;
          ppyong(this.isMe ? 0.5 : 0.14);
        }
      } else if (!f.moving) this.walked = 0;
    }
    this.lastX = f.x;
    this.lastY = f.ground;
    if (this.sim.empty) {
      this.hideFrom(0);
      return;
    }
    const inp = Object.assign(this.input, f);
    inp.night = glowTime(now);
    inp.reduced = this.reduced;
    inp.cap = this.capOn;
    const view = this.scene.cameras.main?.worldView;
    inp.offscreen = !!view && view.width > 0 && !this.depthCfg?.noCull && (f.x < view.x - 48 || f.x > view.right + 48 || f.feet < view.y - 48 || f.top > view.bottom + 48);
    this.cmds.length = 0;
    this.sim.step(inp, this.cmds);
    let i = 0;
    for (; i < this.cmds.length; i++) this.draw(i, this.cmds[i], vis, fade);
    this.hideFrom(i);
  }

  private draw(i: number, c: CkCmd, vis: boolean, fade: number): void {
    const key = c.art === "glow" ? TEX.glow : ensureArt(this.scene, c.art);
    let img = this.pool[i];
    if (!img) {
      img = markCharTint(this.scene.add.image(0, 0, key, c.art === "glow" ? undefined : c.frame));
      this.pool.push(img);
    } else if (img.texture.key !== key || (c.art !== "glow" && String(img.frame.name) !== String(c.frame))) {
      if (c.art === "glow") img.setTexture(key);
      else img.setTexture(key, c.frame);
    }
    const cfg = this.depthCfg;
    const depth =
      c.layer === "ground"
        ? cfg?.ground === "body"
          ? this.input.depth - 0.45
          : (cfg?.ground ?? DEPTH.decal + 2)
        : c.layer === "light"
          ? cfg?.lightOnBody
            ? this.input.depth + 0.3
            : null
          : c.depth;
    if (c.tint !== undefined) img.setTint(c.tint);
    else if (img.isTinted) img.clearTint();
    img
      .setOrigin(c.ox, c.oy)
      .setPosition(c.x, c.y)
      .setScale(c.sx, c.sy)
      .setFlipX(c.flip)
      .setAlpha(c.alpha * fade)
      .setBlendMode(c.add || c.art === "glow" ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
      // 12/13 빛 층은 밤 어둠 위 — 그 사람 앞 건물·나무에 겹치면 몸 바로 앞으로 내려 가린다
      .setDepth(depth ?? glowDepth(occluders(this.scene), this.input.depth, imgRect(img, this.rect), DEPTH.lights + 3))
      .setVisible(vis);
  }

  private hideFrom(i: number): void {
    for (; i < this.pool.length; i++) if (this.pool[i].visible) this.pool[i].setVisible(false);
  }

  /**
   * 머리 위 아이콘: x = 머리 가운데, bottom = 아이콘 아래 (원래 이름표 자리), on = 보일 때 (벤치 상태 아이콘이 있으면 AvatarView가 false).
   * 이름표·말풍선 층 바로 아래 (밤 어둠 위 — 밤에도 읽힌다). 네온·전구는 밤이면 둘레에 빛
   */
  syncHead(now: number, x: number, bottom: number, on: boolean, fade: number): void {
    this.capOn = on;
    // 비구름이 있으면 아이콘은 구름 위에
    bottom -= this.rainLift;
    const art = headIconOf(this.slots.head ? `head.${this.slots.head}` : null);
    if (!art || !on) {
      this.head?.setVisible(false);
      this.headGlow?.setVisible(false);
      return;
    }
    const key = ensureArt(this.scene, art);
    const a = CK_ART[art];
    const t = this.reduced ? 0 : now;
    // Zzz는 하나씩 떠오르고, 네온은 가끔 깜빡, 전구는 천천히 밝아졌다 어두워졌다, 냠은 오물오물
    const frame = art === "ckZzz" ? Math.min(2, Math.floor(t / 450) % 4) : art === "ckOffwork" ? (Math.floor(t / 130) % 37 === 5 || Math.floor(t / 130) % 37 === 7 ? 1 : 0) : a.frames > 1 ? Math.floor(t / 500) % a.frames : 0;
    const bob = this.reduced ? 0 : Math.sin(now / HEAD_BOB_MS) > 0.4 ? 1 : 0;
    this.head ??= markCharTint(this.scene.add.image(0, 0, key, frame).setOrigin(0.5, 1));
    if (this.head.texture.key !== key || this.head.frame.name !== String(frame)) this.head.setTexture(key, frame);
    this.head
      .setPosition(Math.round(x + (art === "ckZzz" ? 2 : 0)), Math.round(bottom) - bob)
      .setDepth(DEPTH.labels - 0.5)
      .setAlpha(fade * (art === "ckZzz" && Math.floor(t / 450) % 4 === 3 ? 0.6 : 1))
      .setVisible(true);
    const glow = art === "ckOffwork" ? 0xff4fb0 : art === "ckBulb" ? 0xffe060 : art === "ckCrown" ? 0xffd860 : null;
    if (glow !== null) {
      this.headGlow ??= this.scene.add.image(0, 0, TEX.glow).setBlendMode(Phaser.BlendModes.ADD);
      const night = glowTime(now);
      this.headGlow
        .setTint(glow)
        .setPosition(Math.round(x), Math.round(bottom - a.h / 2))
        .setScale(art === "ckOffwork" ? 1 : 0.5, art === "ckOffwork" ? 0.55 : 0.5)
        .setAlpha((night ? 0.6 : 0.22) * fade * (frame === 1 && art === "ckOffwork" ? 0.4 : 1))
        .setDepth(DEPTH.lights + 3)
        .setVisible(true);
    } else this.headGlow?.setVisible(false);
  }

  setVisible(v: boolean): void {
    if (v) return;
    this.hideFrom(0);
    this.head?.setVisible(false);
    this.headGlow?.setVisible(false);
  }

  private dropHead(): void {
    this.head?.destroy();
    this.head = null;
    this.headGlow?.destroy();
    this.headGlow = null;
  }

  destroy(): void {
    for (const img of this.pool) img.destroy();
    this.pool = [];
    this.dropHead();
    this.holdSheet(null);
  }
}
