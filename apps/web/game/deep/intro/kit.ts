// 12/6 달물결 심해 입장 연출 공용 도구 (픽셀 아트를 낮은 해상도 캔버스에 그린다 — 화면에는 image-rendering: pixelated로 크게).
//  - 장면마다 make(W, H)에서 배경·큰 소품을 한 번 굽고(bake), 매 프레임은 구운 그림을 옮겨 찍고 작은 것(거품·물줄기·글자)만 그린다.
//  - 그라데이션·빛은 4×4 바이어 점묘로 단계를 끊어 픽셀 느낌을 지킨다.

export type C2 = CanvasRenderingContext2D;
export type RGB = readonly [number, number, number];
export type Scene = {
  /** 장면 길이 (초) */
  dur: number;
  /** t초 장면 그리기 (ctx 크기 W×H, 매번 처음부터 다 칠한다) */
  draw(ctx: C2, t: number): void;
};

export function cvs(w: number, h: number): [HTMLCanvasElement, C2] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  return [c, x];
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** a~b 구간에서 0→1 */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const eIn = (k: number) => k * k;
export const eOut = (k: number) => 1 - (1 - k) * (1 - k);
export const eInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
export const eOutBack = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const mix = (a: RGB, b: RGB, k: number): RGB => [Math.round(lerp(a[0], b[0], k)), Math.round(lerp(a[1], b[1], k)), Math.round(lerp(a[2], b[2], k))];
export const css = (c: RGB, a = 1) => (a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
export const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** 고정 씨앗 난수 (장면이 늘 같은 그림) */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

/** 세로 그라데이션 (색 단계 사이를 점묘로) — stops: [위치 0..1, 색] */
export function vgrad(x: C2, x0: number, y0: number, w: number, h: number, stops: readonly (readonly [number, RGB])[]): void {
  w = Math.ceil(w);
  h = Math.ceil(h);
  if (w <= 0 || h <= 0) return;
  const img = x.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const p = h > 1 ? y / (h - 1) : 0;
    let i = 0;
    while (i < stops.length - 2 && p > stops[i + 1][0]) i++;
    const [p0, c0] = stops[i];
    const [p1, c1] = stops[Math.min(i + 1, stops.length - 1)];
    const k = p1 > p0 ? clamp01((p - p0) / (p1 - p0)) : 0;
    for (let xx = 0; xx < w; xx++) {
      const c = k > bayer(xx + x0, y + y0) ? c1 : c0;
      const o = (y * w + xx) * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = 255;
    }
  }
  x.putImageData(img, x0, y0);
}

/** 둥근 빛 (가운데 밝고 바깥으로 점묘 단계) — 'lighter'로 얹는다 */
export function glow(r: number, c: RGB, a0 = 1, steps = 4, squash = 1): HTMLCanvasElement {
  // 12/6 크기 0이면 createImageData가 터진다 — 늘 1칸 이상
  r = Math.max(0.5, r);
  const w = Math.max(1, Math.ceil(r * 2));
  const h = Math.max(1, Math.ceil(r * 2 * squash));
  const [cv, x] = cvs(w, h);
  const img = x.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++)
    for (let xx = 0; xx < w; xx++) {
      const dx = (xx + 0.5 - w / 2) / r;
      const dy = (y + 0.5 - h / 2) / (r * squash);
      const q = 1 - Math.sqrt(dx * dx + dy * dy);
      if (q <= 0) continue;
      const lv = Math.floor(q * steps + bayer(xx, y)) / steps;
      if (lv <= 0) continue;
      const o = (y * w + xx) * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = Math.round(255 * a0 * Math.min(1, lv));
    }
  x.putImageData(img, 0, 0);
  return cv;
}

/** 빛 원뿔 (꼭짓점 (0, h/2)에서 오른쪽으로 len만큼 퍼진다) */
export function cone(len: number, spread: number, c: RGB, a0 = 0.6, steps = 4): HTMLCanvasElement {
  len = Math.max(1, len);
  const h = Math.ceil(len * Math.tan(spread) * 2) + 2;
  const W = Math.ceil(len);
  const [cv, x] = cvs(W, h);
  const img = x.createImageData(W, h);
  const d = img.data;
  for (let y = 0; y < h; y++)
    for (let xx = 0; xx < W; xx++) {
      const a = Math.atan2(Math.abs(y + 0.5 - h / 2), xx + 0.5);
      const ang = 1 - a / spread;
      if (ang <= 0) continue;
      const far = 1 - (xx / len) ** 1.4;
      const q = Math.min(1, ang * 1.6) * far;
      const lv = Math.floor(q * steps + bayer(xx, y)) / steps;
      if (lv <= 0) continue;
      const o = (y * W + xx) * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = Math.round(255 * a0 * Math.min(1, lv));
    }
  x.putImageData(img, 0, 0);
  return cv;
}

/** 어둠 가리개: 화면 가득 검정에 (cx, cy) 둘레만 둥글게 뚫린 판 — 한 번 구워 옮겨 찍는다 */
export function darkMask(w: number, h: number, r: number, c: RGB, steps = 5, squash = 1): HTMLCanvasElement {
  w = Math.max(1, Math.ceil(w));
  h = Math.max(1, Math.ceil(h));
  r = Math.max(1, r);
  squash = squash > 0 ? squash : 1;
  const [cv, x] = cvs(w, h);
  const img = x.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++)
    for (let xx = 0; xx < w; xx++) {
      const dx = (xx + 0.5 - w / 2) / r;
      const dy = (y + 0.5 - h / 2) / (r * squash);
      const q = clamp01(Math.sqrt(dx * dx + dy * dy) - 0.25) / 0.75;
      const lv = Math.min(1, Math.floor(q * steps + bayer(xx, y)) / steps);
      const o = (y * w + xx) * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = Math.round(255 * lv);
    }
  x.putImageData(img, 0, 0);
  return cv;
}

export function rect(x: C2, x0: number, y0: number, w: number, h: number, c: RGB | string): void {
  x.fillStyle = typeof c === "string" ? c : css(c);
  x.fillRect(Math.round(x0), Math.round(y0), Math.round(w), Math.round(h));
}
export function dot(x: C2, x0: number, y0: number, c: RGB | string): void {
  rect(x, x0, y0, 1, 1, c);
}
/** 꽉 찬 원 (픽셀 경계 그대로) */
export function disc(x: C2, cx: number, cy: number, r: number, c: RGB | string): void {
  x.fillStyle = typeof c === "string" ? c : css(c);
  const R = Math.ceil(r);
  for (let y = -R; y <= R; y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - (y + 0.5) * (y + 0.5)) + 0.25));
    if (half <= 0 && Math.abs(y) > r - 0.5) continue;
    x.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}
/** 픽셀 선 (브레젠햄) */
export function line(x: C2, x0: number, y0: number, x1: number, y1: number, c: RGB | string, w = 1): void {
  x.fillStyle = typeof c === "string" ? c : css(c);
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (let n = 0; n < 4000; n++) {
    x.fillRect(x0, y0, w, w);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}

/** 구운 그림을 (cx, cy) 가운데로 돌려·키워 찍기 (픽셀 그대로) */
export function stamp(x: C2, img: CanvasImageSource & { width: number; height: number }, cx: number, cy: number, ang = 0, sx = 1, sy = sx, ox = 0.5, oy = 0.5): void {
  if (!ang && sx === 1 && sy === 1) {
    x.drawImage(img, Math.round(cx - img.width * ox), Math.round(cy - img.height * oy));
    return;
  }
  x.save();
  x.translate(Math.round(cx), Math.round(cy));
  if (ang) x.rotate(ang);
  x.scale(sx, sy);
  x.drawImage(img, -img.width * ox, -img.height * oy);
  x.restore();
}

// ── 거품 ──
const bubCache = new Map<number, HTMLCanvasElement>();
/** 거품 그림 (r 0 = 한 점) */
export function bubbleImg(r: number): HTMLCanvasElement {
  const hit = bubCache.get(r);
  if (hit) return hit;
  const s = r * 2 + 3;
  const [cv, x] = cvs(s, s);
  const m = s / 2;
  if (r <= 0) rect(x, 1, 1, 1, 1, "rgba(220,245,255,0.9)");
  else if (r === 1) {
    rect(x, 1, 2, 3, 1, "rgba(170,225,245,0.75)");
    rect(x, 2, 1, 1, 3, "rgba(170,225,245,0.75)");
    rect(x, 1, 1, 1, 1, "rgba(240,252,255,0.95)");
  } else {
    for (let y = 0; y < s; y++)
      for (let xx = 0; xx < s; xx++) {
        const d = Math.hypot(xx + 0.5 - m, y + 0.5 - m);
        if (d <= r + 0.5 && d > r - 0.6) rect(x, xx, y, 1, 1, "rgba(170,225,245,0.85)");
        else if (d <= r - 0.6) rect(x, xx, y, 1, 1, "rgba(120,190,225,0.16)");
      }
    rect(x, Math.round(m - r * 0.45), Math.round(m - r * 0.55), Math.max(1, Math.round(r / 2.5)), 1, "rgba(245,253,255,0.95)");
    if (r >= 3) rect(x, Math.round(m - r * 0.6), Math.round(m - r * 0.3), 1, Math.max(1, Math.round(r / 3)), "rgba(245,253,255,0.8)");
  }
  bubCache.set(r, cv);
  return cv;
}
export function bubble(x: C2, cx: number, cy: number, r: number): void {
  const b = bubbleImg(Math.max(0, Math.round(r)));
  x.drawImage(b, Math.round(cx - b.width / 2), Math.round(cy - b.height / 2));
}

/** 떠오르는 거품 떼 (t초 — seed마다 같은 길) */
export function bubbleField(x: C2, seed: number, n: number, t: number, area: { x: number; y: number; w: number; h: number }, o: { speed?: number; rMax?: number; wob?: number; t0?: number; life?: number } = {}): void {
  const r = rng(seed);
  const sp = o.speed ?? 30;
  const life = o.life ?? 0;
  for (let i = 0; i < n; i++) {
    const bx = area.x + r() * area.w;
    const by = area.y + r() * area.h;
    const rr = Math.floor(r() * ((o.rMax ?? 2) + 1));
    const ph = r() * 6.28;
    const v = sp * (0.6 + r() * 0.7) * (1 + rr * 0.15);
    const born = (o.t0 ?? 0) + (life ? r() * life : 0);
    const tt = t - born;
    if (tt < 0) continue;
    let y = by - v * tt;
    if (!life) y = area.y + ((((y - area.y) % area.h) + area.h) % area.h);
    else if (y < area.y - 10) continue;
    bubble(x, bx + Math.sin(tt * 3 + ph) * (o.wob ?? 1.5), y, rr);
  }
}

// ── 글자 ──
/** 3×5 숫자·글자 (층 표시·깊이) */
const GLYPH: Record<string, string> = {
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "111001111100111",
  "3": "111001111001111",
  "4": "101101111001001",
  "5": "111100111001111",
  "6": "111100111101111",
  "7": "111001010010010",
  "8": "111101111101111",
  "9": "111101111001111",
  B: "110101110101110",
  m: "000000000000111100101010101010",
  "-": "000000111000000",
  " ": "000000000000000",
};
/** 글자 너비 (m만 5칸 — 30자리 = 6×5) */
const gw = (ch: string) => ((GLYPH[ch]?.length ?? 15) === 30 ? 6 : 3);
export function pxText(x: C2, s: string, x0: number, y0: number, scale: number, c: RGB | string, gap = 1): number {
  x.fillStyle = typeof c === "string" ? c : css(c);
  let cx = Math.round(x0);
  for (const ch of s) {
    const g = GLYPH[ch];
    const w = gw(ch);
    if (g)
      for (let i = 0; i < g.length; i++)
        if (g[i] === "1") x.fillRect(cx + (i % w) * scale, Math.round(y0) + Math.floor(i / w) * scale, scale, scale);
    cx += (w + gap) * scale;
  }
  return cx - x0 - gap * scale;
}
export const pxTextW = (s: string, scale: number, gap = 1) => [...s].reduce((a, ch) => a + (gw(ch) + gap) * scale, 0) - gap * scale;

/** 한글 글자 (Galmuri — 반투명 가장자리를 잘라 픽셀 글꼴처럼) 를 구운 그림으로 */
export function hangul(s: string, c: RGB, px = 12, bold = false, outline?: RGB): HTMLCanvasElement {
  const font = `${bold ? "700 " : ""}${px}px Galmuri11, Galmuri9, monospace`;
  const [, m] = cvs(1, 1);
  m.font = font;
  const w = Math.ceil(m.measureText(s).width) + 4;
  const h = px + 6;
  const [cv, x] = cvs(w, h);
  x.font = font;
  x.textBaseline = "top";
  x.fillStyle = css(c);
  x.fillText(s, 2, 2);
  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] >= 110) {
      d[i - 3] = c[0];
      d[i - 2] = c[1];
      d[i - 1] = c[2];
      d[i] = 255;
    } else d[i] = 0;
  }
  if (outline) {
    const src = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++)
      for (let xx = 0; xx < w; xx++) {
        const o = (y * w + xx) * 4;
        if (src[o + 3]) continue;
        let near = false;
        for (const [ax, ay] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const X = xx + ax;
          const Y = y + ay;
          if (X >= 0 && Y >= 0 && X < w && Y < h && src[(Y * w + X) * 4 + 3]) near = true;
        }
        if (near) {
          d[o] = outline[0];
          d[o + 1] = outline[1];
          d[o + 2] = outline[2];
          d[o + 3] = 255;
        }
      }
  }
  x.putImageData(img, 0, 0);
  return cv;
}

/** 화면 흔들림 (t초에 쾅 → 줄어드는 흔들림) */
export function shake(t: number, at: number, amp: number, dur = 0.35): [number, number] {
  const k = (t - at) / dur;
  if (k < 0 || k > 1) return [0, 0];
  const a = amp * (1 - k) ** 2;
  return [Math.round(Math.sin(t * 90) * a), Math.round(Math.cos(t * 73) * a * 0.7)];
}

/** 화면 가득 칠하기 (알파) */
export function fill(x: C2, W: number, H: number, c: RGB, a = 1): void {
  if (a <= 0) return;
  x.fillStyle = css(c, Math.min(1, a));
  x.fillRect(0, 0, W, H);
}

/** 바닷속 눈 (떠도는 작은 알갱이) */
export function snow(x: C2, seed: number, n: number, t: number, W: number, H: number, drift: number, c: RGB, a = 0.7, vy = 4): void {
  const r = rng(seed);
  x.fillStyle = css(c, a);
  for (let i = 0; i < n; i++) {
    const bx = r() * W;
    const by = r() * H;
    const v = 0.4 + r();
    const ph = r() * 6.28;
    const px = (((bx + Math.sin(t * 0.8 + ph) * 3) % W) + W) % W;
    const py = (((by - drift * v + vy * t * v) % H) + H) % H;
    x.fillRect(Math.round(px), Math.round(py), 1, 1);
  }
}

/** 작은 물고기 (오른쪽을 본다) */
export function fishImg(body: RGB, belly: RGB, fin: RGB, len = 7): HTMLCanvasElement {
  const h = Math.max(3, Math.round(len * 0.5));
  const [cv, x] = cvs(len + 3, h + 2);
  const cy = Math.floor((h + 2) / 2);
  for (let i = 0; i < len; i++) {
    const k = i / (len - 1);
    const hh = Math.max(1, Math.round(Math.sin(Math.min(1, k * 1.15) * Math.PI) * (h / 2)));
    rect(x, i + 2, cy - hh, 1, hh, body);
    rect(x, i + 2, cy, 1, hh, belly);
  }
  rect(x, 0, cy - 2, 1, 1, fin);
  rect(x, 1, cy - 1, 1, 1, fin);
  rect(x, 0, cy + 1, 1, 1, fin);
  rect(x, 1, cy, 1, 1, fin);
  rect(x, len, cy - 1, 1, 1, [20, 24, 30]);
  return cv;
}
