import type * as Phaser from "phaser";
import { addCanvasTexture, TEX } from "../assets/manifest";
import { DEPTH } from "../config";
import { BUBBLE_DECO_INNER, BUBBLE_DECO_PAD, BUBBLE_DECO_PX, BUBBLE_DECOS, BUBBLE_PIECES, bubbleFrame, bubblePieceGrid, bubblePieces, newBubblePieces, type BubbleDeco } from "../sprites/cookFun";
import { EMOTE_ICONS, emoteGrid, emoteTexKey, type EmoteIcon } from "../sprites/emotes";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";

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
    this.border = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 1).setTint(BORDER).setDepth(DEPTH.bubble + 2).setVisible(false);
    this.bg = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 1).setTint(0x24211d).setDepth(DEPTH.bubble + 3).setVisible(false);
    this.tail = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 0).setTint(BORDER).setDepth(DEPTH.bubble + 2).setVisible(false);
    this.tailIn = scene.add.image(0, 0, TEX.pixel).setOrigin(0.5, 0).setTint(BORDER).setDepth(DEPTH.bubble + 3).setVisible(false);
    this.text = scene.add.bitmapText(0, 0, FONT_KEY, "", FONT_PX).setOrigin(0.5, 1).setCenterAlign().setTint(0xf8f0d8).setDepth(DEPTH.bubble + 4).setVisible(false);
    ensureEmoteTextures(scene);
    this.icon = scene.add.image(0, 0, emoteTexKey("wave")).setOrigin(0.5, 1).setDepth(DEPTH.bubble + 4).setVisible(false);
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

  /** 자유 채팅 말풍선 (Pretendard). 주민 대사·정해진 문장은 show()로 Galmuri 그대로 */
  showChat(text: string, now: number, ms: number): void {
    const t = (this.chatText ??= this.scene.add
      .text(0, 0, "", { fontFamily: CHAT_FONT, fontSize: `${CHAT_PX}px`, fontStyle: CHAT_WEIGHT, color: "#f8f0d8", align: "center", lineSpacing: CHAT_LINE_GAP })
      .setDepth(DEPTH.bubble + 4)
      .setVisible(false));
    t.setText(text);
    this.centerChat();
    // 글꼴(필요한 글자 묶음)이 아직 안 왔으면 받은 뒤 다시 그린다 (그 전엔 대체 글꼴로 보인다)
    const font = `${CHAT_WEIGHT} ${CHAT_PX}px ${CHAT_FONT}`;
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (fonts && !fonts.check(font, text)) {
      void fonts.load(font, text).then(() => {
        if (this.chatText !== t || !t.active || t.text !== text) return;
        t.style.update(true);
        this.centerChat();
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
      while (this.decoImgs.length < BUBBLE_PIECES) this.decoImgs.push(this.scene.add.image(0, 0, decoTex(kind, "small"), 0).setOrigin(0, 0).setDepth(DEPTH.bubble + 3.5).setVisible(false));
    } else for (const d of this.decoImgs) d.setVisible(false);
    this.scale = 0; // 상자 크기가 바뀌었으니 다음 place에서 다시 잰다
  }

  active(now: number): boolean {
    return now < this.until;
  }

  /** 프레임마다: (x, bottom)에 놓는다. 끝났으면 숨긴다 */
  place(x: number, bottom: number, labelScale: number, now: number, visible: boolean): void {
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
    const cw = chat ? chat.displayWidth : this.mode === "text" ? this.text.width : this.icon.width * s * ICON_PX;
    const ch = chat ? chat.displayHeight : this.mode === "text" ? this.text.height : this.icon.height * s * ICON_PX;
    this.tailX = Math.round(x);
    // 12/3 테 장식: 상자 = 양옆·위 장식 여백 + 글자 둘레 여백 조금 더
    const pad = this.deco ? BUBBLE_DECO_PAD : 0;
    const inner = this.deco ? BUBBLE_DECO_INNER * 2 : 0;
    this.box.w = cw + (PAD_X * 2 + 2 + inner + pad * 2) * s;
    this.box.h = ch + (PAD_Y * 2 + 2 + inner + TAIL + pad) * s;
    this.box.x = this.inView(this.tailX, this.box.w, s);
    const a = Math.min(1, (now - this.born) / FADE_MS, (this.until - now) / FADE_MS);
    this.decoNow = now;
    this.decoAlpha = a;
    this.setBottom(bottom);
    for (const o of [this.border, this.bg, this.tail, this.tailIn, content]) (o as Phaser.GameObjects.Image).setAlpha(a).setVisible(true);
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

  /** 겹침 풀기로 정해진 아래쪽 y (꼬리 끝) */
  setBottom(bottom: number): void {
    const s = this.scale || 1;
    const x = this.box.x;
    this.box.y = bottom;
    // 12/3 테 장식이 있으면 상자 양옆·위 여백을 뺀 안쪽이 말풍선 몸
    const pad = this.deco ? BUBBLE_DECO_PAD * s : 0;
    const w = this.box.w - pad * 2;
    const h = this.box.h - TAIL * s - pad;
    const b = bottom - TAIL * s;
    this.border.setPosition(x, b).setDisplaySize(w, h);
    this.bg.setPosition(x, b - s).setDisplaySize(w - 2 * s, h - 2 * s);
    // 꼬리: 테두리색 계단 삼각형 (3칸 → 1칸)
    // 꼬리는 말하는 사람 머리 위 (상자 안쪽 범위에서)
    const tx = Math.max(x - w / 2 + 3 * s, Math.min(x + w / 2 - 3 * s, this.tailX || x));
    this.tail.setPosition(tx, b).setDisplaySize(3 * s, s);
    this.tailIn.setPosition(tx, b + s).setDisplaySize(s, (TAIL - 1) * s);
    if (this.deco) this.placeDeco(x - w / 2, b - h, w, h);
    const cy = b - s - (PAD_Y + (this.deco ? BUBBLE_DECO_INNER : 0)) * s;
    if (this.mode === "chat") this.chatText?.setPosition(x, cy);
    else if (this.mode === "text") this.text.setPosition(x, cy);
    else this.icon.setPosition(x, cy + (this.icon.displayHeight - this.icon.height * s * ICON_PX) / 2);
  }

  hide(): void {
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
