import { describe, expect, it } from "vitest";
import { BUBBLE_THEMES, type BubbleThemeId } from "@tomb/protocol";
import { BUBBLE_THEME_ART, BUBBLE_THEME_BOTTOM, BUBBLE_THEME_MARGIN, bubbleThemeFrames, bubbleThemeGrade, bubbleThemeLayout, drawBubbleTheme, type BubbleThemeLayout } from "./bubbleThemeArt";

// 12/17 반짝 공방 말풍선 테마 그림: 18종 모두 그림이 있고, 글자 칸은 모든 프레임에서 불투명 바탕 그대로(입자·장식 침범 없음)
// + 글자 대비 4.5:1 이상, 등급별로 프레임 사이 바뀌는 픽셀이 충분하다 (가짜 캔버스에 fillRect를 다시 칠해 센다)

const lum = (c: number) => {
  const f = (v: number) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c >> 16) + 0.7152 * f((c >> 8) & 255) + 0.0722 * f(c & 255);
};
const contrast = (a: number, b: number) => {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** fillRect만 받는 가짜 캔버스 (RGBA float, source-over) */
function raster(id: BubbleThemeId, L: BubbleThemeLayout, k: number): Float32Array {
  const W = L.frameW;
  const H = L.frameH;
  const buf = new Float32Array(W * H * 4);
  const ctx = {
    globalAlpha: 1,
    fillStyle: "#000000",
    fillRect(x: number, y: number, w: number, h: number) {
      const n = parseInt(String(this.fillStyle).slice(1), 16);
      const rgb = [n >> 16, (n >> 8) & 255, n & 255];
      const a = this.globalAlpha;
      for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++)
        for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) {
          const q = (yy * W + xx) * 4;
          const da = buf[q + 3];
          const oa = a + da * (1 - a);
          for (let ch = 0; ch < 3; ch++) buf[q + ch] = oa ? (rgb[ch] * a + buf[q + ch] * da * (1 - a)) / oa : 0;
          buf[q + 3] = oa;
        }
    },
  };
  drawBubbleTheme(ctx as unknown as CanvasRenderingContext2D, id, L, 0, k);
  return buf;
}

const MIN_DIFF = { common: 8, fine: 40, rare: 80, legend: 150 } as const;

describe("말풍선 테마 그림", () => {
  it("18종 모두 그림이 있다", () => {
    expect(Object.keys(BUBBLE_THEME_ART).sort()).toEqual(BUBBLE_THEMES.map((r) => r.theme).sort());
  });

  it("몸 크기: 한 줄이면 높이 34 · 너비는 글자 + 20을 2px로 올림 (두루마리 +8, 메신저 높이 +8) · 여러 줄이면 늘어난다", () => {
    const L = bubbleThemeLayout("cloud", 101, 20);
    expect([L.w, L.h, L.tailH]).toEqual([122, 34, 8]);
    expect(L.frameW).toBe(122 + BUBBLE_THEME_MARGIN * 2);
    expect(L.frameH).toBe(34 + BUBBLE_THEME_MARGIN + BUBBLE_THEME_BOTTOM);
    expect(bubbleThemeLayout("scroll", 101, 20).w).toBe(130);
    expect(bubbleThemeLayout("messenger", 101, 20).h).toBe(42);
    expect(bubbleThemeLayout("retro", 101, 20).tailH).toBe(0);
    expect(bubbleThemeLayout("wood", 101, 20).tailH).toBe(10);
    expect(bubbleThemeLayout("cloud", 101, 60).h).toBe(74);
  });

  it("모든 등급이 움직이고 등급이 높을수록 프레임이 많다", () => {
    const order = ["common", "fine", "rare", "legend"];
    for (const r of BUBBLE_THEMES) expect(bubbleThemeFrames(r.theme), r.theme).toBeGreaterThanOrEqual(4);
    const s = [...BUBBLE_THEMES].sort((a, b) => order.indexOf(a.grade) - order.indexOf(b.grade));
    for (let q = 1; q < s.length; q++) expect(bubbleThemeFrames(s[q].theme)).toBeGreaterThanOrEqual(bubbleThemeFrames(s[q - 1].theme));
  });

  for (const r of BUBBLE_THEMES) {
    it(`${r.theme}: 글자 칸 고정·대비 4.5 이상, 프레임 사이 변화 ${MIN_DIFF[r.grade]}px 이상`, () => {
      for (const [cw, ch] of [[101, 20], [60, 43]]) {
        const L = bubbleThemeLayout(r.theme, cw, ch);
        const n = bubbleThemeFrames(r.theme);
        const fr = Array.from({ length: n }, (_, k) => raster(r.theme, L, k));
        const ink = BUBBLE_THEME_ART[r.theme].ink;
        const W = L.frameW;
        for (let y = L.textY0; y < L.textY1; y++)
          for (let x = L.textX0; x < L.textX1; x++) {
            const q = (y * W + x) * 4;
            const b = fr[0];
            expect(b[q + 3], `${r.theme} 불투명 ${x},${y}`).toBeCloseTo(1, 3);
            const col = (Math.round(b[q]) << 16) | (Math.round(b[q + 1]) << 8) | Math.round(b[q + 2]);
            expect(contrast(ink, col), `${r.theme} 대비 ${x},${y}`).toBeGreaterThanOrEqual(4.5);
            for (let k = 1; k < n; k++) for (let ch2 = 0; ch2 < 4; ch2++) expect(fr[k][q + ch2], `${r.theme} 글자 칸 침범 f${k} ${x},${y}`).toBe(b[q + ch2]);
          }
        for (let k = 0; k < n; k++) {
          const a = fr[k];
          const b = fr[(k + 1) % n];
          let diff = 0;
          for (let q = 0; q < a.length; q += 4) if (Math.abs(a[q] - b[q]) + Math.abs(a[q + 1] - b[q + 1]) + Math.abs(a[q + 2] - b[q + 2]) + 255 * Math.abs(a[q + 3] - b[q + 3]) > 6) diff++;
          expect(diff, `${r.theme} f${k}→f${(k + 1) % n}`).toBeGreaterThanOrEqual(MIN_DIFF[bubbleThemeGrade(r.theme)]);
        }
      }
    });
  }
});
