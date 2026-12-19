import type * as Phaser from "phaser";
import { addCanvasTexture, TEX } from "../assets/manifest";
import { DEPTH } from "../config";
import { BUBBLE_DECO_INNER, BUBBLE_DECO_PAD, BUBBLE_DECO_PX, BUBBLE_DECOS, BUBBLE_PIECES, bubbleFrame, bubblePieceGrid, bubblePieces, newBubblePieces, type BubbleDeco } from "../sprites/cookFun";
import { bubbleThemeOf, type BubbleThemeId } from "@tomb/protocol";
import { BUBBLE_THEME_MARGIN, bakeBubbleTheme, bubbleThemeInnerDy, bubbleThemeFrameMs, bubbleThemeFrames, bubbleThemeInk, bubbleThemeLayout, type BubbleThemeLayout } from "../sprites/bubbleThemeArt";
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

/**
 * 12/17 말풍선 테마 텍스처 캐시: 테마 × 몸 크기마다 한 장만 굽는다 (말풍선마다 새로 굽지 않는다 — 같은 길이 말은 같은 텍스처).
 * 많이 쌓이면(THEME_TEX_MAX) 한동안(THEME_TEX_IDLE_MS — 말풍선 뜨는 시간보다 길게) 안 쓴 것부터 지운다
 */
const THEME_TEX_MAX = 48;
const THEME_TEX_IDLE_MS = 20_000;
const themeTexUsed = new WeakMap<object, Map<string, number>>();
/** 12/18 텍스처 키 → 보이는 안쪽 가운데 (몸 가운데에서 아래로 px) */
const themeInnerDy = new Map<string, number>();
export const bubbleThemeTexKey = (id: BubbleThemeId, L: BubbleThemeLayout) => `bbt-${id}-${L.w}x${L.h}`;
function ensureThemeTex(scene: Phaser.Scene, id: BubbleThemeId, L: BubbleThemeLayout, now: number): string {
  const key = bubbleThemeTexKey(id, L);
  let used = themeTexUsed.get(scene);
  if (!used) themeTexUsed.set(scene, (used = new Map()));
  if (!scene.textures.exists(key)) {
    if (used.size >= THEME_TEX_MAX) {
      for (const [k, at] of used) {
        if (now - at < THEME_TEX_IDLE_MS) continue;
        if (scene.textures.exists(k)) scene.textures.remove(k);
        themeInnerDy.delete(k);
        used.delete(k);
      }
    }
    const cv = bakeBubbleTheme(id, L);
    themeInnerDy.set(key, bubbleThemeInnerDy(cv, id, L));
    addCanvasTexture(scene, key, { canvas: cv, frameW: L.frameW, frameH: L.frameH });
  }
  used.set(key, now);
  return key;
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
  /** 머리 위 글의 잉크(실제 글자 획) 가운데가 글자 칸 가운데보다 아래로 몇 px인지 (배율 1) — 테마 말풍선 위아래 여백을 같게 */
  private chatInkDy = 0;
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
  /** 12/17 반짝 공방 말풍선 테마 (자유 채팅 머리 위 말풍선만 — 옆으로 비킨 말풍선·정해진 문장·이모티콘은 원래 말풍선) */
  private theme: BubbleThemeId | null = null;
  /** 움직임 멈춤 (움직임 줄이기 · 절전 모드) */
  private themeStill = false;
  private themeImg: Phaser.GameObjects.Image | null = null;
  private themeL: BubbleThemeLayout | null = null;
  /** 이번 place에서 테마로 그리는지 */
  private themeOn = false;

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
      setChatText(t, this.chatSide);
      d[2] = t.width;
      d[3] = t.height;
    }
    setChatText(t, this.chatUp);
    d[0] = t.width;
    d[1] = t.height;
    this.chatInkDy = inkCenterDy(t);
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

  /** 12/17 말풍선 테마 (아이템 id — 아니면 원래 말풍선). still = 움직임 멈춤 (움직임 줄이기 · 폰 절전 모드) */
  setTheme(itemId: string | null, still: boolean): void {
    const id = bubbleThemeOf(itemId)?.theme ?? null;
    this.themeStill = still;
    if (id === this.theme) return;
    this.theme = id;
    this.themeL = null;
    this.scale = 0;
    if (!id) this.themeImg?.setVisible(false);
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
    // 12/17 말풍선 테마: 자유 채팅이면 테마 몸 크기 (글자 칸 크기 그대로 — 화면 px)
    const L = this.theme && chat ? (this.themeL = bubbleThemeLayout(this.theme, d[0], d[1])) : null;
    const upW = L ? (L.w + pad * 2) * s : cw + bw;
    const upH = L ? (L.h + L.tailH + pad) * s : ch + bh + TAIL * s;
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
    this.themeOn = !!L && this.side === 0;
    if (chat) chat.setColor(this.themeOn && this.theme ? bubbleThemeInk(this.theme) : "#f8f0d8");
    if (this.themeOn && this.theme && L) {
      const key = ensureThemeTex(this.scene, this.theme, L, now);
      const img = (this.themeImg ??= this.scene.add.image(0, 0, key, 0).setOrigin(0, 0).setDepth(this.base + 2));
      const f = this.themeStill ? 0 : Math.floor(now / bubbleThemeFrameMs(this.theme)) % bubbleThemeFrames(this.theme);
      if (img.texture.key !== key || img.frame.name !== String(f)) img.setTexture(key, f);
      img.setScale(s);
    }
    if (chat && this.chatSide !== this.chatUp && this.chatIsSide !== (this.side !== 0)) {
      this.chatIsSide = this.side !== 0;
      setChatText(chat, this.chatIsSide ? this.chatSide : this.chatUp);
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
    if (this.themeOn && this.themeImg) {
      for (const o of [this.border, this.bg, this.tail, this.tailIn]) o.setVisible(false);
      for (const o of [this.themeImg, content]) (o as Phaser.GameObjects.Image).setAlpha(a).setVisible(true);
    } else {
      this.themeImg?.setVisible(false);
      for (const o of [this.border, this.bg, this.tail, this.tailIn, content]) (o as Phaser.GameObjects.Image).setAlpha(a).setVisible(true);
    }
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
    const L = this.themeL;
    if (this.themeOn && L && this.themeImg) {
      // 12/17 테마 말풍선: 몸 = 테마 그림 (꼬리는 그림 안), 요리 테 장식은 그 위 귀퉁이에
      const tw = L.w * s;
      const th = L.h * s;
      const tb = bottom - L.tailH * s;
      const tx = this.box.x;
      // 12/18 Phaser는 roundPixels일 때 그림(Image)·글자(Text)의 월드 x·y를 정수로 내림한 뒤 그린다 (MultiPipeline batchSprite·batchTexture Math.floor).
      // 소수 자리를 그대로 두면 확대 배율(줌 3이면 1월드px = 화면 3px)에 따라 그림·글자가 따로 1~3px씩 밀려 글자가 위·아래로 쏠려 보였다 (실제 캡처로 확인).
      // → 자리는 정수로 두고 남는 소수는 표시 원점(display origin, 내림 안 함)으로 옮긴다. 글자 자리는 화면 픽셀 단위로 그림에 맞춘다
      const cam = this.scene.cameras?.main;
      const z = cam?.zoom || 1;
      const sy = cam?.scrollY ?? 0;
      const wx = tx - tw / 2 - BUBBLE_THEME_MARGIN * s;
      const wy = tb - th - BUBBLE_THEME_MARGIN * s;
      // 그림 왼쪽 위를 화면 픽셀에 맞춘 월드 값
      const gx = Math.round(wx * z) / z;
      const gy = (Math.round((wy - sy) * z) / z) + sy;
      placeAt(this.themeImg, gx, gy, 0, 0, s);
      if (this.deco) this.placeDeco(gx + BUBBLE_THEME_MARGIN * s, gy + BUBBLE_THEME_MARGIN * s, tw, th);
      const t = this.chatText;
      if (t) {
        const ch = this.chatDims[1];
        // 글자 잉크 가운데를 보이는 안쪽 가운데에 (글꼴 상자는 위·아래 빈 칸이 달라 그대로 두면 쏠린다 · 테마마다 위·아래 테 두께·제목 줄이 다르다)
        const dy = this.chatIsSide ? 0 : this.chatInkDy;
        const inner = themeInnerDy.get(this.themeImg.texture.key) ?? L.textDy;
        // 그림 왼쪽 위에서 글자 왼쪽 위까지 (말풍선 px) → 화면 픽셀로 반올림
        const offY = Math.round((BUBBLE_THEME_MARGIN + L.h / 2 + inner - dy - ch / 2) * s * z) / z;
        const offX = Math.round((BUBBLE_THEME_MARGIN + L.w / 2 - Math.round(t.width / 2)) * s * z) / z;
        placeAt(t, gx + offX, gy + offY, 0, 0, s);
      }
      return;
    }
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
    if (this.mode === "chat" && this.chatText) {
      this.centerChat();
      this.chatText.setPosition(x, cy);
    }
    else if (this.mode === "text") this.text.setPosition(x, cy);
    else this.icon.setPosition(x, cy + (this.icon.displayHeight - this.icon.height * s * ICON_PX) / 2);
  }

  hide(): void {
    this.side = 0;
    if (!this.border.visible && !this.themeImg?.visible) return;
    for (const o of [this.border, this.bg, this.tail, this.tailIn, this.text, this.icon]) o.setVisible(false);
    this.chatText?.setVisible(false);
    for (const d of this.decoImgs) d.setVisible(false);
    this.themeImg?.setVisible(false);
  }

  destroy(): void {
    for (const o of [this.border, this.bg, this.tail, this.tailIn, this.text, this.icon]) o.destroy();
    this.chatText?.destroy();
    this.chatText = null;
    for (const d of this.decoImgs) d.destroy();
    this.decoImgs = [];
    this.themeImg?.destroy();
    this.themeImg = null;
  }
}

/** 카메라에 보이는 월드 범위 */
function viewRect(cam: Phaser.Cameras.Scene2D.Camera): Rect {
  const v = cam.worldView;
  return { x0: v.x, y0: v.y, x1: v.right, y1: v.bottom };
}

/** 글자 캔버스의 잉크(불투명 픽셀) 세로 가운데 - 글자 칸 세로 가운데 (글자 px, 배율 1). 못 읽으면 0 */
function inkCenterDy(t: Phaser.GameObjects.Text): number {
  const cv = t.canvas as HTMLCanvasElement | undefined;
  const h = t.height;
  if (!cv || !cv.width || !cv.height || !h) return 0;
  let data: Uint8ClampedArray;
  try {
    const c = cv.getContext("2d", { willReadFrequently: true });
    if (!c) return 0;
    data = c.getImageData(0, 0, cv.width, cv.height).data;
  } catch {
    return 0;
  }
  const W = cv.width;
  let top = -1;
  let bot = -1;
  for (let y = 0; y < cv.height; y++) {
    const row = y * W * 4;
    for (let x = 0; x < W; x++)
      if (data[row + x * 4 + 3] > 128) {
        if (top < 0) top = y;
        bot = y;
        break;
      }
  }
  if (top < 0) return 0;
  const r = cv.height / h;
  return (top + bot + 1) / 2 / r - h / 2;
}

/**
 * 12/18 채팅 글 넣기: 글꼴 줄 높이가 소수(예 17.74)면 캔버스는 17줄인데 그림 칸은 17.74라 글자가 늘어나며 위로 2px쯤 밀려 그려진다
 * (실제 게임 캡처로 확인). 높이를 올림한 정수로 고정해 캔버스 = 그림 칸으로 맞춘다
 */
function setChatText(t: Phaser.GameObjects.Text, text: string): void {
  t.setFixedSize(0, 0);
  t.setText(text);
  const h = t.height;
  if (h % 1) t.setFixedSize(0, Math.ceil(h));
}

/**
 * 12/18 왼쪽 위가 월드 (x, y)에 오게 놓는다 (ox·oy = 원래 원점 칸 비율이 아니라 0,0 기준). Phaser가 x·y를 정수로 내림하므로
 * 정수 부분만 자리로 주고 소수 부분은 표시 원점(배율 s로 나눈 값)으로 옮긴다
 */
function placeAt(o: Phaser.GameObjects.Image | Phaser.GameObjects.Text, x: number, y: number, ox: number, oy: number, s: number): void {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  o.setPosition(fx, fy);
  o.setDisplayOrigin(ox - (x - fx) / s, oy - (y - fy) / s);
}
