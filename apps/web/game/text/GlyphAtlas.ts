import * as Phaser from "phaser";

// 이름 라벨용 동적 비트맵 폰트.
// Galmuri에는 한글 글리프가 수천 개라 미리 아틀라스를 만들 수 없다. 그래서 지금 필요한 글자(채널 사람들 이름,
// 근처 묘비 툴팁)만 CSS 웹폰트(Galmuri11)로 캔버스에 그려 비트맵 폰트로 등록하고, 새 글자가 보이면 이어 붙인다.
// 각 글리프는 픽셀이 뭉개지지 않게 알파를 이진화하고, 어두운 외곽선을 1px 둘러 어떤 바닥 위에서도 읽히게 한다.
// 라벨은 월드에 1/zoom 배율로 놓아 화면에서 1:1 픽셀(12px)로 보인다.
// 새 글자를 그리면 표시만 해 두고, GPU 업로드(1024² 전체)는 렌더 직전에 프레임당 최대 1회만 한다.

export const FONT_KEY = "galmuri-dyn";
const TEX_KEY = "glyph-atlas";
const ATLAS_W = 1024;
const ATLAS_H = 1024;
/** Galmuri11의 기준 크기 (12px = 9pt) */
export const FONT_PX = 12;
const PAD = 1;
const OUTLINE: [number, number, number, number] = [10, 11, 16, 235];

type CharData = Phaser.Types.GameObjects.BitmapText.BitmapFontCharacterData & { xAdvance: number };

export class GlyphAtlas {
  private readonly tex: Phaser.Textures.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scratch: CanvasRenderingContext2D;
  private readonly chars: Record<number, CharData> = {};
  /** 12/5 글자마다 잉크(외곽선 포함) 위·아래 줄 (글자 칸 기준) */
  private readonly inkRows: Record<number, readonly [number, number]> = {};
  /** 12/5 글자마다 픽셀 무늬 (0 빈칸 · 1 외곽선 · 2 글자) — 칭호 판 v2가 판 텍스처에 글자를 같이 굽는다 (lib/titlePlate drawTextLayer) */
  private readonly masks: Record<number, { mask: Uint8Array; w: number; h: number; adv: number }> = {};
  private readonly font: string;
  private readonly ascent: number;
  private readonly cellH: number;
  /**
   * 글자 칸 위·아래의 빈 줄 수 (px, 배율 1): 한글 글자(외곽선 포함) 위·아래로 칸 안에 남는 여백.
   * 이름표 위에 칭호·배지를 쌓을 때 "보이는 글자" 사이 간격을 맞추는 데 쓴다
   */
  readonly inkPad: { top: number; bottom: number };
  /**
   * 12/5 이 줄 글자 잉크(외곽선 포함)의 위·아래 줄 (BitmapText 윗변 기준 px, 배율 1 — 화면에서 잰 값과 같다: 글자 칸 줄 그대로).
   * 칭호 판(TitleView v2)의 가운데를 시안처럼 (i0 + i1) // 2 줄에 맞춘다. 그릴 잉크가 없으면 inkPad로 어림
   */
  /**
   * 12/5 글자들의 픽셀 무늬 (칭호 판에 글자를 같이 굽는다). penX = 무늬 안에서 글자를 그리기 시작한 x (진행 폭은 adv).
   * 띄어쓰기처럼 그림이 없는 글자는 빈 무늬
   */
  glyphMasks(text: string): { mask: Uint8Array; w: number; h: number; adv: number; penX: number }[] {
    this.ensure(text);
    const out: { mask: Uint8Array; w: number; h: number; adv: number; penX: number }[] = [];
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const m = this.masks[code];
      if (m) out.push({ ...m, penX: PAD + 1 });
      else out.push({ mask: new Uint8Array(0), w: 0, h: 0, adv: this.chars[code]?.xAdvance ?? 0, penX: 0 });
    }
    return out;
  }

  inkSpan(text: string): readonly [number, number] {
    this.ensure(text);
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < text.length; i++) {
      const r = this.inkRows[text.charCodeAt(i)];
      if (!r) continue;
      if (r[0] < top) top = r[0];
      if (r[1] > bottom) bottom = r[1];
    }
    return top <= bottom ? [top, bottom] : [this.inkPad.top, this.cellH - 1 - this.inkPad.bottom];
  }
  private cx = 0;
  private cy = 0;
  private full = false;
  private dirty = false;

  constructor(scene: Phaser.Scene, family = "Galmuri11") {
    if (scene.textures.exists(TEX_KEY)) scene.textures.remove(TEX_KEY);
    const tex = scene.textures.createCanvas(TEX_KEY, ATLAS_W, ATLAS_H);
    if (!tex) throw new Error("glyph atlas texture");
    this.tex = tex;
    this.ctx = tex.getContext();
    this.font = `${FONT_PX}px "${family}", "Galmuri9", monospace`;

    const sc = document.createElement("canvas");
    sc.width = 64;
    sc.height = 64;
    const sctx = sc.getContext("2d", { willReadFrequently: true });
    if (!sctx) throw new Error("canvas 2d unavailable");
    this.scratch = sctx;
    sctx.font = this.font;
    sctx.textBaseline = "alphabetic";
    const m = sctx.measureText("가Ag");
    this.ascent = Math.round(m.fontBoundingBoxAscent || m.actualBoundingBoxAscent || FONT_PX * 0.85);
    const descent = Math.round(m.fontBoundingBoxDescent || m.actualBoundingBoxDescent || FONT_PX * 0.2);
    this.cellH = this.ascent + descent + PAD * 2;
    const ink = sctx.measureText("가힣");
    const inkA = Math.ceil(ink.actualBoundingBoxAscent || this.ascent);
    const inkD = Math.ceil(ink.actualBoundingBoxDescent || 0);
    // 글자는 기준선(PAD + ascent)에 그리고 외곽선 1px을 두른다
    this.inkPad = {
      top: Math.max(0, PAD + this.ascent - inkA - 1),
      bottom: Math.max(0, this.cellH - (PAD + this.ascent + inkD + 1)),
    };

    const data: Phaser.Types.GameObjects.BitmapText.BitmapFontData = {
      font: FONT_KEY,
      size: FONT_PX,
      lineHeight: this.ascent + descent + 1,
      retroFont: false,
      chars: this.chars,
    };
    scene.cache.bitmapFont.remove(FONT_KEY);
    scene.cache.bitmapFont.add(FONT_KEY, { data, texture: TEX_KEY, frame: null, fromAtlas: false });
    this.ensure(" ?…·");
    // 게임 전체 렌더 직전 (월드·상점 어느 씬이 그려지든 한 번)
    const game = scene.game;
    game.events.on(Phaser.Core.Events.PRE_RENDER, this.flush, this);
    scene.sys.events.once(Phaser.Scenes.Events.SHUTDOWN, () => game.events.off(Phaser.Core.Events.PRE_RENDER, this.flush, this));
  }

  /** 렌더 직전: 이번 프레임에 글자가 추가됐으면 텍스처를 한 번만 다시 올린다 */
  private flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.tex.refresh();
  }

  /** 배율 1에서 이 줄의 폭 (px, 글자 진행 폭의 합 — BitmapText와 같은 charCode 단위). 없는 글자는 먼저 준비한다 */
  measure(text: string): number {
    this.ensure(text);
    let w = 0;
    for (let i = 0; i < text.length; i++) w += this.chars[text.charCodeAt(i)]?.xAdvance ?? 0;
    return w;
  }

  /** text에 쓰인 글자를 아틀라스에 준비한다 (글자 정보는 즉시, 텍스처 업로드는 렌더 직전에) */
  ensure(text: string): void {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      // 서로게이트(이모지 등)와 제어문자는 건너뛴다. BitmapText도 charCodeAt 단위로 그린다
      if (code < 32 || (code >= 0xd800 && code <= 0xdfff) || this.chars[code]) continue;
      if (this.addGlyph(code)) this.dirty = true;
    }
  }

  private addGlyph(code: number): boolean {
    if (this.full) return false;
    const ch = String.fromCharCode(code);
    const s = this.scratch;
    s.font = this.font;
    const adv = Math.max(1, Math.round(s.measureText(ch).width));
    if (code === 32) {
      this.chars[code] = this.charData(0, 0, 0, 0, adv);
      return false;
    }
    const w = adv + PAD * 2 + 2;
    const h = this.cellH;
    if (this.cx + w > ATLAS_W) {
      this.cx = 0;
      this.cy += h + 1;
    }
    if (this.cy + h > ATLAS_H) {
      this.full = true;
      return false;
    }

    s.clearRect(0, 0, w + 2, h + 2);
    s.fillStyle = "#fff";
    s.fillText(ch, PAD + 1, PAD + this.ascent);
    const src = s.getImageData(0, 0, w, h).data;
    const out = this.ctx.createImageData(w, h);
    const d = out.data;
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] >= 128;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4;
        if (on(x, y)) {
          d[k] = d[k + 1] = d[k + 2] = d[k + 3] = 255;
        } else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || on(x - 1, y - 1) || on(x + 1, y + 1) || on(x - 1, y + 1) || on(x + 1, y - 1)) {
          [d[k], d[k + 1], d[k + 2], d[k + 3]] = OUTLINE;
        }
      }
    }
    this.ctx.putImageData(out, this.cx, this.cy);
    let i0 = -1;
    let i1 = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (d[(y * w + x) * 4 + 3] > 0) {
          if (i0 < 0) i0 = y;
          i1 = y;
          break;
        }
    if (i0 >= 0) this.inkRows[code] = [i0, i1];
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = d[i * 4 + 3] === 255 ? 2 : d[i * 4 + 3] > 0 ? 1 : 0;
    this.masks[code] = { mask, w, h, adv };
    this.chars[code] = this.charData(this.cx, this.cy, w, h, adv);
    this.cx += w + 1;
    return true;
  }

  private charData(x: number, y: number, w: number, h: number, adv: number): CharData {
    return {
      x,
      y,
      width: w,
      height: h,
      centerX: Math.floor(w / 2),
      centerY: Math.floor(h / 2),
      xOffset: -(PAD + 1),
      yOffset: -PAD,
      xAdvance: adv,
      data: {},
      kerning: {},
      u0: x / ATLAS_W,
      v0: y / ATLAS_H,
      u1: (x + w) / ATLAS_W,
      v1: (y + h) / ATLAS_H,
    };
  }
}
