import type * as Phaser from "phaser";
import { addCanvasTexture, TEX } from "../assets/manifest";
import { DEPTH } from "../config";
import { BUBBLE_DECO_INNER, BUBBLE_DECO_PAD, BUBBLE_DECO_PX, BUBBLE_DECOS, BUBBLE_PIECES, bubbleFrame, bubblePieceGrid, bubblePieces, newBubblePieces, type BubbleDeco } from "../sprites/cookFun";
import { EMOTE_ICONS, emoteGrid, emoteTexKey, type EmoteIcon } from "../sprites/emotes";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { wrapChat } from "../logic/chatWrap";
import { coverOf, pickBubbleSpot, type Rect } from "./bubbleSpot";

export { phraseOf } from "../logic/phrases";

// 말풍선(say)과 이모티콘(손 흔들기·환호·헌화·살려주세요): 아바타 이름표 바로 위에 뜬다 (머리 꾸미기 → 이름표 → 말풍선 순).
// 글꼴에 외곽선이 구워져 있어 어두운 바탕 + 밝은 글자로 그린다. 이름표처럼 화면 픽셀 크기(labelScale)로 그리되
// 이름표보다 크게 (글자 TEXT_SCALE배, 이모티콘은 화면 픽셀 ICON_PX배). 원점은 가운데 아래 (LabelBox와 같은 규약 → 겹침 풀기에 그대로 넣는다).

export const SAY_MS = 4000;
/** 이모티콘이 떠 있는 시간 */
export const EMOTE_MS = 1800;
const FADE_MS = 220;
const POP_MS = 160;
/** 말풍선 글자 배율 (이름표 대비) */
const TEXT_SCALE = 1.5;
/** 이모티콘 그림 1px = 화면 ICON_PX px */
const ICON_PX = 3;
const PAD_X = 5;
const PAD_Y = 3;
const TAIL = 3;
/** 자유 채팅 말풍선 글꼴 (app/globals.css --font-chat와 같은 Pretendard Medium). 화면 CHAT_PX px로 1:1 그린다 */
export const CHAT_FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const CHAT_PX = 16;
const CHAT_WEIGHT = "500";
const CHAT_LINE_GAP = 3;
/** 기본 테·꼬리 색 */
const BORDER = 0xcfc4a4;
/** 12/6 옆으로 비킨 자유 채팅 말풍선 한 줄 글자 수 (폰 화면 반쪽에 들어가게 짧게) */
const SIDE_LINE = 8;

/**
 * 12/6 씬마다 말풍선 규칙 (사냥 판만 건다 — 없으면 원래대로):
 *  - blocks: 말풍선이 덮이면 안 되는 화면 칸 (캔버스 왼쪽 위 기준 게임 px — 위 HUD·안내 띠·버튼 같은 DOM). 머리 위 자리가 걸리면 캐릭터 옆으로 비킨다
 *  - depth: 말풍선 깊이 (캔버스 안 피해 숫자·머리 위 막대보다 위로)
 */
export interface BubbleGuard {
  blocks(): readonly Rect[];
  depth: number;
}
const guards = new WeakMap<object, BubbleGuard>();
/** 이번 프레임에 옆으로 비킨 말풍선 자리 (월드) — 뒤에 놓는 말풍선이 그 자리를 피한다 (옆 말풍선은 겹침 풀기에서 빠지므로) */
const sidePlaced = new WeakMap<object, { frame: number; rects: Rect[] }>();
function sideRectsNow(scene: Phaser.Scene): Rect[] {
  const frame = scene.game?.loop?.frame ?? 0;
  let p = sidePlaced.get(scene);
  if (!p || p.frame !== frame) sidePlaced.set(scene, (p = { frame, rects: [] }));
  return p.rects;
}
export function setBubbleGuard(scene: Phaser.Scene, g: BubbleGuard | null): void {
  if (g) guards.set(scene, g);
  else guards.delete(scene);
}
/** 12/3 요리 말풍선 테 장식 텍스처 (종류 × 큰 귀퉁이·작은 장식) */
const decoTex = (kind: BubbleDeco, piece: "corner" | "small") => `ckbub-${kind}-${piece}`;
function ensureDecoTex(scene: Phaser.Scene, kind: BubbleDeco): void {
  for (const piece of ["corner", "small"] as const) {
    const key = decoTex(kind, piece);
    if (scene.textures.exists(key)) continue;
    const a = BUBBLE_DECOS[kind][piece];
    addCanvasTexture(scene, key, { canvas: bubblePieceGrid(kind, piece).toCanvas(), frameW: a.w, frameH: a.h });
  }
}

/** 이모티콘 텍스처 (게임 전체에 한 번) */
export function ensureEmoteTextures(scene: Phaser.Scene): void {
  for (const k of EMOTE_ICONS) {
    const key = emoteTexKey(k);
    if (!scene.textures.exists(key)) addCanvasTexture(scene, key, { canvas: emoteGrid(k).toCanvas() });
  }
}

export class SpeechBubble {
  private readonly text: Phaser.GameObjects.BitmapText;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly bg: Phaser.GameObjects.Image;
  private readonly border: Phaser.GameObjects.Image;
  private readonly tail: Phaser.GameObjects.Image;
  private readonly tailIn: Phaser.GameObjects.Image;
  /** 자유 채팅 글자: 비트맵 대신 Pretendard를 안티앨리어싱 그대로(이진화 없이) 그린다. 채팅할 때 처음 만든다 */
  private chatText: Phaser.GameObjects.Text | null = null;
  private mode: "text" | "icon" | "chat" = "text";
  private until = 0;
  private born = 0;
  private scale = 0;
  private pop = 1;
  /** 겹침 풀기용 상자 (가운데 아래 원점, 월드 단위) */
  readonly box = { x: 0, y: 0, w: 0, h: 0 };
  /** 11/19 말하는 사람 머리 위 x (상자는 화면 안으로 밀려도 꼬리는 여기를 가리킨다) */
  private tailX = 0;
  /** 12/6 깊이 (씬 규칙이 있으면 그 깊이) */
  private readonly base: number;
  /** 12/6 0 = 머리 위, 1·-1 = 캐릭터 오른쪽·왼쪽 (위 HUD를 피해서) */
  private side: -1 | 0 | 1 = 0;
  /** 머리 위 말풍선 아래 끝 (이름표 묶음 윗선) · 옆으로 비킬 반 너비 */
  private upBottom = 0;
  private half = 0;
  /** 자유 채팅 글: 머리 위 줄 나눔 · 옆 줄 나눔(짧게) · 각 글자 크기(배율 1) · 지금 옆 글인지 */
  private chatUp = "";
  private chatSide = "";
  private readonly chatDims = [0, 0, 0, 0];
  private chatIsSide = false;
  /**
   * 12/3 요리 「말풍선 테」 버프 (하트·얼음·불꽃): 테·꼬리 색 + 귀퉁이 장식 5장 (cookFun bubblePieces).
   * 장식 자리만큼 상자를 양옆·위로 넓혀 둔다 → 겹침 풀기(이름표·다른 말풍선)와 화면 안으로 밀기가 장식까지 본다. 꼬리 쪽(아래)은 그대로
   */
  private deco: BubbleDeco | null = null;
  private decoReduced = false;
  private decoImgs: Phaser.GameObjects.Image[] = [];
  private readonly decoAt = newBubblePieces();
  private decoNow = 0;
  private decoAlpha = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly atlas: GlyphAtlas,
  ) {
    const base = (this.base = guards.get(scene)?.depth ?? DEPTH.bubble);
    this.border = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 1).setTint(BORDER).setDepth(base + 2).setVisible(false);
    this.bg = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 1).setTint(0x24211d).setDepth(base + 3).setVisible(false);
    this.tail = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 0).setTint(BORDER).setDepth(base + 2).setVisible(false);
    this.tailIn = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 0).setTint(BORDER).setDepth(base + 3).setVisible(false);
    this.text = scene.add.bitmapText(0, 0, FONT_KEY, "", FONT_PX).setOrigin(0.5, 1).setCenterAlign().setTint(0xf8f0d8).setDepth(base + 4).setVisible(false);
    ensureEmoteTextures(scene);
    this.icon = scene.add.image(0, 0, emoteTexKey("wave")).setOrigin(0.5, 1).setDepth(base + 4).setVisible(false);
  }

  /** 글 말풍선 (ms 동안. 정해진 문장은 SAY_MS, 자유 채팅은 CHAT_SHOW_MS). 떠 있던 말풍선·이모티콘은 바로 바뀐다 */
  show(text: string, now: number, ms = SAY_MS): void {
    this.atlas.ensure(text);
    this.text.setText(text);
    this.icon.setVisible(false);
    this.chatText?.setVisible(false);
    this.mode = "text";
    this.born = now;
    this.until = now + ms;
    this.scale = 0;
  }

  /** 자유 채팅 말풍선 (Pretendard). 주민 대사·정해진 문장은 show()로 Galmuri 그대로. raw = 줄 나누기 전 글 (옆으로 비킬 때 짧게 다시 나눈다) */
  showChat(text: string, now: number, ms: number, raw?: string): void {
    const t = (this.chatText ??= this.scene.add
      .text(0, 0, "", { fontFamily: CHAT_FONT, fontSize: `${CHAT_PX}px`, fontStyle: CHAT_WEIGHT, color: "#f8f0d8", align: "center", lineSpacing: CHAT_LINE_GAP })
      .setDepth(this.base + 4)
      .setVisible(false));
    this.chatUp = text;
    this.chatSide = raw !== undefined && guards.has(this.scene) ? wrapChat(raw, SIDE_LINE) : text;
    this.measureChat();
    // 글꼴(필요한 글자 묶음)이 아직 안 왔으면 받은 뒤 다시 그린다 (그 전엔 대체 글꼴로 보인다)
    const font = `${CHAT_WEIGHT} ${CHAT_PX}px ${CHAT_FONT}`;
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (fonts && !fonts.check(font, text)) {
      void fonts.load(font, text).then(() => {
        if (this.chatText !== t || !t.active || this.chatUp !== text) return;
        t.style.update(true);
        this.measureChat();
        this.scale = 0; // 크기가 바뀌었으니 다음 place에서 상자를 다시 잰다
      }, () => {});
    }
    this.text.setVisible(false);
    this.icon.setVisible(false);
    this.mode = "chat";
    this.born = now;
    this.until = now + ms;
    this.scale = 0;
  }

  /** 머리 위·옆 줄 나눔 글자 크기를 재 두고 머리 위 글로 둔다 (place가 자리에 맞춰 바꾼다) */
  private measureChat(): void {
    const t = this.chatText;
    if (!t) return;
    const d = this.chatDims;
    if (this.chatSide !== this.chatUp) {
      t.setText(this.chatSide);
      d[2] = t.width;
      d[3] = t.height;
    }
    t.setText(this.chatUp);
    d[0] = t.width;
    d[1] = t.height;
    if (this.chatSide === this.chatUp) {
      d[2] = d[0];
      d[3] = d[1];
    }
    this.chatIsSide = false;
    this.centerChat();
  }

  /** 가운데 원점을 정수 픽셀에 맞춘다 (반 픽셀에 걸리면 글자가 번진다) */
  private centerChat(): void {
    const t = this.chatText;
    if (t && t.width > 0) t.setOrigin(Math.round(t.width / 2) / t.width, 1);
  }

  /** 이모티콘 (같은 자리, 말풍선을 대신한다) */
  showIcon(kind: EmoteIcon, now: number, ms = EMOTE_MS): void {
    ensureEmoteTextures(this.scene);
    this.icon.setTexture(emoteTexKey(kind));
    this.text.setVisible(false);
    this.chatText?.setVisible(false);
    this.mode = "icon";
    this.born = now;
    this.until = now + ms;
    this.scale = 0;
  }

  /** 12/3 요리 말풍선 테 (없으면 null — 원래 말풍선). 같은 것이면 아무것도 안 한다 */
  setDeco(kind: BubbleDeco | null, reduced: boolean): void {
    if (kind === this.deco) return;
    this.deco = kind;
    this.decoReduced = reduced;
    const c = kind ? BUBBLE_DECOS[kind].border : BORDER;
    this.border.setTint(c);
    this.tail.setTint(c);
    this.tailIn.setTint(c);
    if (kind) {
      ensureDecoTex(this.scene, kind);
      while (this.decoImgs.length < BUBBLE_PIECES) this.decoImgs.push(this.scene.add.image(0, 0, decoTex(kind, "small"), 0).setOrigin(0, 0).setDepth(this.base + 3.5).setVisible(false));
    } else for (const d of this.decoImgs) d.setVisible(false);
    this.scale = 0; // 상자 크기가 바뀌었으니 다음 place에서 다시 잰다
  }

  active(now: number): boolean {
    return now < this.until;
  }

  /** 프레임마다: (x, bottom)에 놓는다. 끝났으면 숨긴다. half = 이름표·칭호 묶음 반 너비 (12/6 위 HUD를 피해 옆으로 비킬 때) */
  place(x: number, bottom: number, labelScale: number, now: number, visible: boolean, half = 0): void {
    if (now >= this.until || !visible) {
      this.hide();
      if (now >= this.until) this.until = 0;
      return;
    }
    // 이모티콘은 톡 튀어나온다 (처음 POP_MS 동안 조금 크게 → 제 크기)
    const t = (now - this.born) / POP_MS;
    const pop = this.mode === "icon" && t < 1 ? 1 + 0.25 * Math.sin(t * Math.PI) : 1;
    if (this.scale !== labelScale || this.pop !== pop) {
      this.scale = labelScale;
      this.pop = pop;
      this.text.setScale(labelScale * TEXT_SCALE);
      this.icon.setScale(labelScale * ICON_PX * pop);
      // 채팅 글자는 화면 픽셀 1:1 (글자 텍스처 1px = 화면 1px)
      this.chatText?.setScale(labelScale);
    }
    const s = labelScale;
    const chat = this.mode === "chat" ? this.chatText : null;
    const content = chat ?? (this.mode === "text" ? this.text : this.icon);
    const d = this.chatDims;
    const cw = chat ? d[0] * s : this.mode === "text" ? this.text.width : this.icon.width * s * ICON_PX;
    const ch = chat ? d[1] * s : this.mode === "text" ? this.text.height : this.icon.height * s * ICON_PX;
    this.tailX = Math.round(x);
    this.upBottom = bottom;
    this.half = half;
    // 12/3 테 장식: 상자 = 양옆·위 장식 여백 + 글자 둘레 여백 조금 더
    const pad = this.deco ? BUBBLE_DECO_PAD : 0;
    const inner = this.deco ? BUBBLE_DECO_INNER * 2 : 0;
    const bw = (PAD_X * 2 + 2 + inner + pad * 2) * s;
    const bh = (PAD_Y * 2 + 2 + inner + pad) * s;
    const upW = cw + bw;
    const upH = ch + bh + TAIL * s;
    const upX = this.inView(this.tailX, upW, s);
    // 12/6 사냥 판: 머리 위 자리가 위 HUD(DOM)에 걸리면 캐릭터 옆 빈 쪽으로 (옆 꼬리, 자유 채팅은 줄을 짧게 다시 나눈다)
    const g = guards.get(this.scene);
    const placed = g ? sideRectsNow(this.scene) : null;
    const dom = g ? this.worldBlocks(g) : null;
    const blocks = placed?.length ? [...(dom ?? []), ...placed] : dom;
    const cam = this.scene.cameras?.main;
    const sideW = (chat ? d[2] * s : cw) + bw + TAIL * s;
    const sideH = (chat ? d[3] * s : ch) + bh;
    const spot =
      blocks?.length && cam
        ? pickBubbleSpot({ anchorX: this.tailX, labelTop: bottom, half, up: { x: upX, w: upW, h: upH }, side: { w: sideW, h: sideH }, view: viewRect(cam), blocks, gap: 4 * s })
        : null;
    this.side = spot?.side ?? 0;
    if (chat && this.chatSide !== this.chatUp && this.chatIsSide !== (this.side !== 0)) {
      this.chatIsSide = this.side !== 0;
      chat.setText(this.chatIsSide ? this.chatSide : this.chatUp);
      this.centerChat();
    }
    this.box.w = this.side ? sideW : upW;
    this.box.h = this.side ? sideH : upH;
    this.box.x = spot?.x ?? upX;
    if (this.side && placed && spot) placed.push({ x0: spot.x - this.box.w / 2, y0: spot.bottom - this.box.h, x1: spot.x + this.box.w / 2, y1: spot.bottom });
    const a = Math.min(1, (now - this.born) / FADE_MS, (this.until - now) / FADE_MS);
    this.decoNow = now;
    this.decoAlpha = a;
    this.draw(spot?.bottom ?? bottom);
    for (const o of [this.border, this.bg, this.tail, this.tailIn, content]) (o as Phaser.GameObjects.Image).setAlpha(a).setVisible(true);
  }

  /** 12/6 씬 규칙의 가리는 칸 (화면 게임 px) → 월드 */
  private worldBlocks(g: BubbleGuard): Rect[] | null {
    const cam = this.scene.cameras?.main;
    const rs = g.blocks();
    if (!cam || !rs.length) return null;
    const z = cam.zoom || 1;
    const v = cam.worldView;
    return rs.map((r) => ({ x0: v.x + (r.x0 - cam.x) / z, y0: v.y + (r.y0 - cam.y) / z, x1: v.x + (r.x1 - cam.x) / z, y1: v.y + (r.y1 - cam.y) / z }));
  }

  /** 테 장식 5장 (left·top = 테 왼쪽 위, w·h = 테 크기, 월드 단위): 말풍선 1px = s · 지금 프레임 · 투명도 (겹침 풀기가 옮겨도 setBottom이 다시 부른다) */
  private placeDeco(left: number, top: number, w: number, h: number): void {
    const kind = this.deco!;
    const s = this.scale || 1;
    const now = this.decoNow;
    const alpha = this.decoAlpha;
    bubblePieces(kind, Math.round(w / s), Math.round(h / s), this.decoAt);
    for (let i = 0; i < BUBBLE_PIECES; i++) {
      const p = this.decoAt[i];
      const img = this.decoImgs[i];
      if (!p.on) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const key = decoTex(kind, p.piece);
      const f = bubbleFrame(kind, p.piece, now, this.decoReduced);
      if (img.texture.key !== key || img.frame.name !== String(f)) img.setTexture(key, f);
      img
        .setPosition(left + p.x * s, top + p.y * s)
        .setScale(s * BUBBLE_DECO_PX)
        .setFlipX(p.flip)
        .setAlpha(alpha)
        .setVisible(true);
    }
  }

  /** 11/19 화면 가장자리에서 말풍선이 잘리지 않게 상자 가운데를 카메라 안쪽으로 민다 (꼬리는 말하는 사람 쪽에 남는다) */
  private inView(x: number, w: number, s: number): number {
    const v = this.scene.cameras?.main?.worldView;
    if (!v || v.width <= 0 || w + 4 * s >= v.width) return x;
    const lo = v.x + w / 2 + 2 * s;
    const hi = v.right - w / 2 - 2 * s;
    return Math.round(Math.max(lo, Math.min(hi, x)));
  }

  /** 겹침 풀기로 정해진 아래쪽 y (꼬리 끝). 12/6 옆으로 비킨 말풍선과, 옮기면 위 HUD에 걸리는 말풍선은 그대로 둔다 */
  setBottom(bottom: number): void {
    if (this.side) return;
    const g = guards.get(this.scene);
    const cam = this.scene.cameras?.main;
    if (g && cam) {
      const blocks = this.worldBlocks(g);
      const { x, w, h } = this.box;
      if (blocks && coverOf({ x0: x - w / 2, y0: bottom - h, x1: x + w / 2, y1: bottom }, blocks, viewRect(cam)) > 0) return;
    }
    this.draw(bottom);
  }

  /** 상자(this.box — x 가운데, 꼬리까지 포함) 아래 끝을 bottom에 두고 그린다. 머리 위면 꼬리가 아래로, 옆이면 말하는 사람 쪽으로 */
  private draw(bottom: number): void {
    const s = this.scale || 1;
    const side = this.side;
    this.box.y = bottom;
    // 12/3 테 장식이 있으면 상자 양옆·위 여백을 뺀 안쪽이 말풍선 몸
    const pad = this.deco ? BUBBLE_DECO_PAD * s : 0;
    const w = this.box.w - pad * 2 - (side ? TAIL * s : 0);
    const h = this.box.h - (side ? 0 : TAIL * s) - pad;
    // 옆 말풍선은 꼬리 몫(TAIL)만큼 말하는 사람 반대쪽으로 몸이 밀린다
    const x = this.box.x + (side * TAIL * s) / 2;
    const b = side ? bottom : bottom - TAIL * s;
    this.border.setPosition(x, b).setDisplaySize(w, h);
    this.bg.setPosition(x, b - s).setDisplaySize(w - 2 * s, h - 2 * s);
    // 꼬리: 테두리색 계단 삼각형 (3칸 → 1칸)
    if (!side) {
      // 꼬리는 말하는 사람 머리 위 (상자 안쪽 범위에서)
      const tx = Math.max(x - w / 2 + 3 * s, Math.min(x + w / 2 - 3 * s, this.tailX || x));
      this.tail.setOrigin(0.5, 0).setPosition(tx, b).setDisplaySize(3 * s, s);
      this.tailIn.setOrigin(0.5, 0).setPosition(tx, b + s).setDisplaySize(s, (TAIL - 1) * s);
    } else {
      // 옆 꼬리: 말하는 사람 쪽 테 바깥, 이름표 윗선 높이 (몸 안쪽 범위에서)
      const edge = side > 0 ? x - w / 2 : x + w / 2;
      const ty = Math.max(b - h + 4 * s, Math.min(b - 4 * s, this.upBottom + 4 * s));
      const ox = side > 0 ? 1 : 0;
      this.tail.setOrigin(ox, 0.5).setPosition(edge, ty).setDisplaySize(s, 3 * s);
      this.tailIn.setOrigin(ox, 0.5).setPosition(edge - side * s, ty).setDisplaySize((TAIL - 1) * s, s);
    }
    if (this.deco) this.placeDeco(x - w / 2, b - h, w, h);
    const cy = b - s - (PAD_Y + (this.deco ? BUBBLE_DECO_INNER : 0)) * s;
    if (this.mode === "chat") this.chatText?.setPosition(x, cy);
    else if (this.mode === "text") this.text.setPosition(x, cy);
    else this.icon.setPosition(x, cy + (this.icon.displayHeight - this.icon.height * s * ICON_PX) / 2);
  }

  hide(): void {
    this.side = 0;
    if (!this.border.visible) return;
    for (const o of [this.border, this.bg, this.tail, this.tailIn, this.text, this.icon]) o.setVisible(false);
    this.chatText?.setVisible(false);
    for (const d of this.decoImgs) d.setVisible(false);
  }

  destroy(): void {
    for (const o of [this.border, this.bg, this.tail, this.tailIn, this.text, this.icon]) o.destroy();
    this.chatText?.destroy();
    this.chatText = null;
    for (const d of this.decoImgs) d.destroy();
    this.decoImgs = [];
  }
}

/** 카메라에 보이는 월드 범위 */
function viewRect(cam: Phaser.Cameras.Scene2D.Camera): Rect {
  const v = cam.worldView;
  return { x0: v.x, y0: v.y, x1: v.right, y1: v.bottom };
}
