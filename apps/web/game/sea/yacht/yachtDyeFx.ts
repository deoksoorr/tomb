import { dyeHex, dyeSpecialOf } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { dyeFxAt, type DyeFxPart } from "../../sprites/dyeFxCore";
import { fromHsl } from "../../sprites/gearDye";
import { Grid, type Color } from "../../sprites/pixel";
import { yachtArt, type YachtArt, type YachtDesign, type YachtTier } from "./yachtArt";
import type { TurnData, TurnView } from "./yachtTurnArt";

// 12/14 요트 선체·포인트 띠 특수 색 (금빛 광택·반짝이·무지개·야광 — @tomb/protocol DYE_SPECIALS 전부).
// 사람 특수 색(game/sprites/dyeFx — 부위 가면 × 시간 색)과 같은 연출을 배에도: 그 부위 픽셀만 남긴 「흰 명암 가면」을 한 번 굽고,
// 매 프레임은 가면 위에 dyeFxAt 색(곱하기 색·불투명도·더하기 빛)과 반짝 별 하나만 바꾼다 (텍스처를 다시 만들지 않는다).
//  - 옆모습(yachtArt): 진짜 색 그림 A와 살짝 비튼 색 그림 B를 비교해 달라진 칸 = 그 부위 (꾸밈 배치는 진짜 색 그대로),
//    명암은 거의 흰색으로 칠한 그림 W의 같은 칸에서 가져온다 (무지개가 바탕 색에 묻히지 않게 — 사람 가면과 같다).
//  - 돌기 그림(yachtTurnArt 조리법): 조리법 무게 절반 이상이 그 부위 명암인 색만 남긴 색표 (turnFxPalette).
// 이 파일은 Phaser 없이 (게임 장면·미리보기 캔버스·시험이 같이 쓴다).

export type YachtDyePart = "hull" | "accent";

/** 가면 명암을 뜰 거의 흰색 (cloth 명암 4단계가 밝은 쪽으로 나온다) */
export const YACHT_FX_SHADE: Color = 0xf2f2f2;

/** 염색 색 문자열 두 개(선체·포인트) → 특수 색 부위들 (색 = 바탕 hex). 특수 색이 아니면 빈 목록 */
export function yachtFxParts(hull: string | null | undefined, accent: string | null | undefined): DyeFxPart[] {
  const out: DyeFxPart[] = [];
  for (const [part, c] of [
    ["hull", hull],
    ["accent", accent],
  ] as const) {
    const kind = dyeSpecialOf(c);
    if (c && kind) out.push({ part, kind, color: parseInt(dyeHex(c).slice(1), 16) });
  }
  return out;
}

/** 색을 살짝 비튼다 (채널마다 가운데 쪽으로 6) — 같은 밝기 무리라 꾸밈 배치가 바뀌지 않는다 */
export function nudgeColor(c: Color): Color {
  let out = 0;
  for (const s of [16, 8, 0]) {
    const v = (c >> s) & 255;
    out |= (v >= 128 ? v - 6 : v + 6) << s;
  }
  return out >>> 0;
}

/**
 * 부위 가면 한 층: a(진짜 색)와 b(비튼 색)가 다른 불투명 칸만, 색은 shade(거의 흰색 그림)의 그 칸 (비었으면 a 칸), 불투명도는 a 칸.
 * 아무 칸도 없으면 null
 */
export function diffShade(a: Grid, b: Grid, shade: Grid): Grid | null {
  const out = new Grid(a.w, a.h);
  let any = false;
  for (let i = 0; i < a.px.length; i++) {
    const va = a.px[i];
    if ((va & 255) < 96 || va === b.px[i]) continue;
    const vs = shade.px[i];
    out.px[i] = (vs & 255 ? (vs & 0xffffff00) | (va & 255) : va) >>> 0;
    any = true;
  }
  return any ? out : null;
}

/** 옆모습 층 (마리나 그림 층과 같은 이름) */
export type YachtFxLayer = "hull" | "rig" | "front" | "occl";
export const YACHT_FX_LAYERS: readonly YachtFxLayer[] = ["hull", "rig", "front", "occl"];
type LayerSet = Partial<Record<YachtFxLayer, Grid>>;
const layersOf = (a: YachtArt): LayerSet => ({ hull: a.hull, rig: a.rig, front: a.front, ...(a.occl ? { occl: a.occl.g } : {}) });

/** 세 그림(진짜·비튼·흰색)에서 층마다 부위 가면 (없는 층은 빠진다) */
export function layerMasks(a: LayerSet, b: LayerSet, w: LayerSet): Partial<Record<YachtFxLayer, Grid>> {
  const out: Partial<Record<YachtFxLayer, Grid>> = {};
  for (const k of YACHT_FX_LAYERS) {
    const ga = a[k];
    const gb = b[k];
    const gw = w[k];
    if (!ga || !gb || !gw || gb.w !== ga.w || gb.h !== ga.h || gw.w !== ga.w || gw.h !== ga.h) continue;
    const m = diffShade(ga, gb, gw);
    if (m) out[k] = m;
  }
  return out;
}

export type YachtFxArtOpts = { tier: YachtTier; design: YachtDesign; concept?: MapConcept; west?: boolean; hull?: Color; accent?: Color };

const maskMemo = new Map<string, Partial<Record<YachtFxLayer, Grid>>>();

/**
 * 정박 그림(yachtArt 접은 돛)의 부위 가면 — 층마다. o.hull·accent = 진짜 바탕 색 (없으면 디자인 기본).
 * 같은 배·색·판·방향은 한 번만 만든다
 */
export function yachtFxMasks(o: YachtFxArtOpts, part: YachtDyePart): Partial<Record<YachtFxLayer, Grid>> {
  const key = `${o.design}|${o.tier}|${o.concept ?? "default"}|${o.west ? 1 : 0}|${o.hull ?? -1}|${o.accent ?? -1}|${part}`;
  const hit = maskMemo.get(key);
  if (hit) return hit;
  const base = { design: o.design, concept: o.concept ?? "default", sails: "furled" as const, ...(o.west ? { west: true } : {}) };
  const art = (hull: Color | undefined, accent: Color | undefined) => yachtArt(o.tier, { ...base, ...(hull !== undefined ? { hull } : {}), ...(accent !== undefined ? { accent } : {}) });
  const cur = part === "hull" ? o.hull : o.accent;
  // 진짜 색이 없으면(디자인 기본) 가면도 만들 일이 없다 — 특수 색은 늘 색이 있다
  if (cur === undefined) return {};
  const A = art(o.hull, o.accent);
  const B = part === "hull" ? art(nudgeColor(cur), o.accent) : art(o.hull, nudgeColor(cur));
  const W = part === "hull" ? art(YACHT_FX_SHADE, o.accent) : art(o.hull, YACHT_FX_SHADE);
  const out = layerMasks(layersOf(A), layersOf(B), layersOf(W));
  if (maskMemo.size > 48) maskMemo.delete(maskMemo.keys().next().value!);
  maskMemo.set(key, out);
  return out;
}

/**
 * 미리보기 한 장 그림(composed — 층을 다 겹친 그림)에서 실제로 보이는 부위 칸만 (가구·무늬·앞 난간이 덮은 칸은 뺀다).
 * layers = 그 층 그림과 가면 짝 (같은 크기). 보이는 칸 = 겹친 그림 칸이 그 층 칸과 같은 곳
 */
export function visibleMask(composed: Grid, pairs: readonly { layer: Grid; mask: Grid }[]): Grid | null {
  const out = new Grid(composed.w, composed.h);
  let any = false;
  for (const { layer, mask } of pairs) {
    if (layer.w !== composed.w || layer.h !== composed.h || mask.w !== composed.w) continue;
    for (let i = 0; i < mask.px.length; i++) {
      const m = mask.px[i];
      if (!(m & 255) || composed.px[i] !== layer.px[i]) continue;
      out.px[i] = m;
      any = true;
    }
  }
  return any ? out : null;
}

/** 가면에서 불투명 칸 번호들 (y * w + x — 반짝 별 자리) */
export function maskPixels(g: Grid): number[] {
  const out: number[] = [];
  for (let i = 0; i < g.px.length; i++) if (g.px[i] & 255) out.push(i);
  return out;
}

/** 반짝 별 자리: 칸 번호 목록 중 pick으로 고른 하나 (w = 가면 폭) */
export function fxSpot(pixels: readonly number[], w: number, pick: number): { x: number; y: number } | null {
  if (!pixels.length || w <= 0) return null;
  const i = pixels[(Math.imul(pick + 1, 2654435761) >>> 0) % pixels.length];
  return { x: i % w, y: Math.floor(i / w) };
}

/** 야광이 켜지는 어둠 (마리나 dark 0~1) */
export const YACHT_FX_NIGHT = 0.3;

/** 야광 부위 밤 빛 자리 (가면 칸 중 가로로 고르게 n곳 — 어둠 구멍) */
export function glowSpots(pixels: readonly number[], w: number, n = 4): { x: number; y: number }[] {
  if (!pixels.length || w <= 0) return [];
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const i of pixels) {
    const x = i % w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
  }
  const out: { x: number; y: number }[] = [];
  for (let k = 0; k < n; k++) {
    const want = x0 + ((x1 - x0) * (k + 0.5)) / n;
    let best = -1;
    let bd = Infinity;
    for (const i of pixels) {
      const d = Math.abs((i % w) - want);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0 && !out.some((p) => p.x === best % w && p.y === Math.floor(best / w))) out.push({ x: best % w, y: Math.floor(best / w) });
  }
  return out;
}

// ── 돌기 그림 (조리법 색표) ──

/**
 * 돌기 그림 가면 색표: 조리법 무게 절반 이상이 그 부위 명암(선체 0~3 · 포인트 4~7)인 색만 shade 색표 값으로 (나머지 0).
 * shade = 그 부위만 거의 흰색(YACHT_FX_SHADE)으로 둔 turnPalette
 */
export function turnFxPalette(d: TurnData, part: YachtDyePart, shade: Uint32Array): Uint32Array {
  const out = new Uint32Array(d.pal.length + 1);
  const lo = part === "hull" ? 0 : 4;
  for (let i = 0; i < d.pal.length; i++) {
    const row = d.pal[i];
    let w = 0;
    for (let j = 4; j + 1 < row.length; j += 2) if (row[j] >= lo && row[j] < lo + 4) w += row[j + 1];
    if (w >= 0.5) out[i + 1] = shade[i + 1];
  }
  return out;
}

/** 돌기 그림 한 장의 가면 그림 (배 칸만 — 크리스마스 전구는 넣지 않는다). pal = turnFxPalette */
export function turnFxBody(v: TurnView, pal: Uint32Array, concept: MapConcept): Grid {
  const B = concept !== "default" ? v.b1 : v.b0;
  const g = new Grid(v.w, v.h);
  for (let i = 0; i < B.length; i++) if (B[i] && v.sl[i]) g.px[i] = pal[B[i]] ?? 0;
  return g;
}

// ── 시간 색 (게임·미리보기 공용) ──

/** 이 프레임 연출 (dyeFxAt 그대로 — 사람 특수 색과 같은 박자·색). reduced = 움직임 줄이기 (4초마다 한 번만 바뀌고 별 없음) */
export function yachtFxAt(fx: DyeFxPart, now: number, salt: number, night: boolean, reduced = false): ReturnType<typeof dyeFxAt> {
  const t = reduced ? Math.floor(now / 4000) * 4000 : now;
  const r = dyeFxAt(fx, t, salt, night);
  return reduced ? { layer: r.layer, glint: { k: 0, pick: 0 } } : r;
}

// ── 미리 구운 장면 (옆모습·미리보기) ──
// 사람 특수 색은 부위 하나를 한 색으로 칠하지만, 배는 길어서 「흐르는」 모습이 보이게 몇 장을 미리 굽는다 (가면 상자만큼만 — 작다).
//  r 무지개: 선체를 따라 무지개 띠가 뱃머리 쪽으로 흐른다 (16장 · 160ms마다 4px)
//  g 금빛 광택: 은은한 금빛 + 2.8초마다 금빛 광택 띠가 비스듬히 한 번 지나간다 (쉬는 장 1 + 띠 8장) — 지나갈 때 반짝 별
//  s 반짝이: 은은한 흰 빛 + 3.6초마다 반짝이 알갱이 띠가 지나간다 (쉬는 장 1 + 띠 8장) + 0.9초마다 여기저기 반짝 별 (사람과 같다)
//  n 야광: 밤에만 바탕 색으로 숨 쉬듯 빛난다 (가면 1장 × 곱하기 색 — 사람과 같다)

/** 종류마다 구운 장 수 */
export const YACHT_FX_FRAMES: Record<DyeFxPart["kind"], number> = { r: 16, g: 9, s: 9, n: 1 };
const R_STEP_MS = 160;
const R_WAVE = 64;
const SWEEP: Record<"g" | "s", { P: number; u0: number; u1: number; tint: Color; idle: number; peak: number }> = {
  g: { P: 2800, u0: 0.3, u1: 0.7, tint: 0xffe49a, idle: 0.12, peak: 0.85 },
  s: { P: 3600, u0: 0.05, u1: 0.4, tint: 0xffffff, idle: 0.08, peak: 1 },
};
/** 띠가 지나가는 비스듬한 좌표 (x − 0.6y) */
const SLANT = 0.6;
const BAND_W = 7;

/** 광택 띠가 지나갈 비스듬한 좌표 범위 (그림 w×h 전체를 끝에서 끝까지 — 여러 층·조각이 같은 범위를 쓰면 띠가 한 번에 지나간다) */
export const yachtFxSpan = (w: number, h: number): [number, number] => [-SLANT * h - BAND_W, w + BAND_W];

/** 이 프레임 모습: frame = 구운 장 번호, tint = 곱할 색 (구운 장이 색을 가진 종류는 흰색), alpha, add = 더하기 빛 */
export type YachtFxLook = { frame: number; tint: Color; alpha: number; add: boolean };

/**
 * 시간 now(ms)의 모습 (없으면 look null — 야광 낮) + 반짝 별 (dyeFxAt 그대로 — 사람과 같은 박자).
 * salt = 배마다 박자 어긋남, night = 야광이 켜질 때, reduced = 움직임 줄이기 (4초마다 한 번만 바뀌고 띠·별 없음)
 */
export function yachtFxLook(fx: DyeFxPart, now: number, salt: number, night: boolean, reduced = false): { look: YachtFxLook | null; glint: { k: number; pick: number } } {
  const t0 = reduced ? Math.floor(now / 4000) * 4000 : now;
  const t = t0 + salt * 977;
  const base = dyeFxAt(fx, t0, salt, night);
  const glint = reduced ? { k: 0, pick: 0 } : base.glint;
  switch (fx.kind) {
    case "r":
      return { look: { frame: Math.floor(t / (reduced ? 4000 : R_STEP_MS)) % YACHT_FX_FRAMES.r, tint: 0xffffff, alpha: 0.9, add: false }, glint };
    case "g":
    case "s": {
      const w = SWEEP[fx.kind];
      const u = (((t % w.P) + w.P) % w.P) / w.P;
      const n = YACHT_FX_FRAMES[fx.kind] - 1;
      const frame = !reduced && u >= w.u0 && u < w.u1 ? 1 + Math.min(n - 1, Math.floor(((u - w.u0) / (w.u1 - w.u0)) * n)) : 0;
      return { look: { frame, tint: 0xffffff, alpha: 1, add: true }, glint };
    }
    case "n":
      return { look: base.layer ? { frame: 0, tint: base.layer.tint, alpha: base.layer.alpha, add: true } : null, glint };
  }
}

function hueOf(c: Color): number {
  const r = (c >> 16) & 255;
  const g = (c >> 8) & 255;
  const b = c & 255;
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
}

const hash2 = (x: number, y: number) => ((Math.imul(x * 374761393 + y * 668265263, 1274126177) >>> 0) % 1000) / 1000;

/** 곱하기: 명암(가면 칸 rgba) × 색 × k (0~1) → rgba (불투명도는 가면 칸) */
function mul(px: number, c: Color, k = 1): number {
  const ch = (s: number, cs: number) => Math.min(255, Math.round((((px >>> s) & 255) * ((c >> cs) & 255) * k) / 255));
  return ((ch(24, 16) << 24) | (ch(16, 8) << 16) | (ch(8, 0) << 8) | (px & 255)) >>> 0;
}

export type YachtFxBake = { box: { x: number; y: number; w: number; h: number }; frames: Grid[] };

/**
 * 부위 가면 하나를 그 종류의 장면들로 굽는다 (가면 상자만큼 — whole이면 가면 그림 전체 크기 그대로).
 * coord = 가면 칸 → 배 그림 좌표 (여러 층·조각이 같은 무늬 자리를 쓰게 — 없으면 그대로), span = 띠가 지나갈 비스듬한 좌표 범위 (없으면 가면 그림 크기로)
 */
export function bakeYachtFx(mask: Grid, fx: DyeFxPart, o: { coord?: (x: number, y: number) => [number, number]; span?: [number, number]; whole?: boolean } = {}): YachtFxBake | null {
  let x0 = mask.w;
  let y0 = mask.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < mask.h; y++)
    for (let x = 0; x < mask.w; x++)
      if (mask.px[y * mask.w + x] & 255) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const box = o.whole ? { x: 0, y: 0, w: mask.w, h: mask.h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  const coord = o.coord ?? ((x: number, y: number): [number, number] => [x, y]);
  const span = o.span ?? yachtFxSpan(mask.w, mask.h);
  const n = YACHT_FX_FRAMES[fx.kind];
  const frames: Grid[] = [];
  const h0 = hueOf(fx.color);
  for (let f = 0; f < n; f++) {
    const g = new Grid(box.w, box.h);
    for (let y = 0; y < box.h; y++)
      for (let x = 0; x < box.w; x++) {
        const m = mask.px[(y + box.y) * mask.w + (x + box.x)];
        if (!(m & 255)) continue;
        const [ax, ay] = coord(x + box.x, y + box.y);
        let v: number;
        if (fx.kind === "r") v = mul(m, fromHsl({ h: h0 + 360 * (f / n - (ax + 0.5 * ay) / R_WAVE), s: 1, l: 0.62 }));
        else if (fx.kind === "n") v = m;
        else {
          const w = SWEEP[fx.kind];
          let k = w.idle;
          if (f > 0) {
            // 띠 가운데: 장마다 span 처음 → 끝
            const c = span[0] + ((span[1] - span[0]) * (f - 0.5)) / (n - 1);
            const d = Math.abs(ax - SLANT * ay - c);
            let b = Math.max(0, 1 - d / BAND_W);
            // 반짝이는 띠 안에서도 알갱이만 세게 (빛이 튀는 모양)
            if (fx.kind === "s") b *= hash2(ax, ay) < 0.3 ? 1 : 0.25;
            k = Math.min(1, w.idle + w.peak * b);
          }
          v = mul(m, w.tint, k);
        }
        g.px[y * box.w + x] = v;
      }
    frames.push(g);
  }
  return { box, frames };
}

/** 장면들을 한 장(텍스처)에 모은다 — 가로로 놓다 넓이 2048을 넘으면 다음 줄. 돌려줌: 판 · 장마다 판 안 왼쪽 위 */
export function packFrames(frames: readonly Grid[]): { sheet: Grid; at: { x: number; y: number }[] } {
  if (!frames.length) return { sheet: new Grid(1, 1), at: [] };
  const w = frames[0].w;
  const h = frames[0].h;
  const cols = Math.max(1, Math.min(frames.length, Math.floor(2048 / (w + 1))));
  const rows = Math.ceil(frames.length / cols);
  const sheet = new Grid(cols * (w + 1), rows * (h + 1));
  const at = frames.map((g, i) => {
    const x = (i % cols) * (w + 1);
    const y = Math.floor(i / cols) * (h + 1);
    sheet.draw(g, x, y);
    return { x, y };
  });
  return { sheet, at };
}

// ── 캔버스 2D (상점·내 요트 창 미리보기) ──

let scratch: HTMLCanvasElement | null = null;
const css = (c: Color) => `#${c.toString(16).padStart(6, "0")}`;

/** 미리보기용 구운 장면 (캔버스) · 가면 칸 (반짝 별 자리) — yachtPic·YachtStage가 만든다 */
export type YachtFxCanvas = { fx: DyeFxPart; box: YachtFxBake["box"]; frames: HTMLCanvasElement[]; pixels: number[]; w: number };

/** 보이는 칸 가면 → 미리보기용 구운 장면 (없으면 null) */
export function fxCanvas(fx: DyeFxPart, mask: Grid): YachtFxCanvas | null {
  const b = bakeYachtFx(mask, fx);
  return b ? { fx, box: b.box, frames: b.frames.map((g) => g.toCanvas()), pixels: maskPixels(mask), w: mask.w } : null;
}

/** 미리보기 캔버스에 특수 색 한 부위를 그린다: 가면 그림 왼쪽 위를 (dx, dy)에 s배로. 미리보기는 야광을 늘 켠다 */
export function drawYachtFx(ctx: CanvasRenderingContext2D, f: YachtFxCanvas, dx: number, dy: number, s: number, now: number, reduced = false): void {
  const { look, glint } = yachtFxLook(f.fx, now, 0, true, reduced);
  const src = look ? f.frames[look.frame] : undefined;
  if (look && src && look.alpha > 0.01) {
    let img: HTMLCanvasElement = src;
    if (look.tint !== 0xffffff) {
      // 곱하기 색 (야광) — 가면 모양으로 오려 낸다
      scratch ??= document.createElement("canvas");
      if (scratch.width !== src.width || scratch.height !== src.height) {
        scratch.width = src.width;
        scratch.height = src.height;
      }
      const c = scratch.getContext("2d")!;
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, src.width, src.height);
      c.drawImage(src, 0, 0);
      c.globalCompositeOperation = "multiply";
      c.fillStyle = css(look.tint);
      c.fillRect(0, 0, src.width, src.height);
      c.globalCompositeOperation = "destination-in";
      c.drawImage(src, 0, 0);
      c.globalCompositeOperation = "source-over";
      img = scratch;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = look.alpha;
    ctx.globalCompositeOperation = look.add ? "lighter" : "source-over";
    ctx.drawImage(img, dx + f.box.x * s, dy + f.box.y * s, src.width * s, src.height * s);
    ctx.restore();
  }
  if (glint.k > 0.05) {
    const p = fxSpot(f.pixels, f.w, glint.pick);
    if (p) {
      ctx.save();
      ctx.fillStyle = "#fffbe8";
      ctx.globalAlpha = Math.min(1, glint.k);
      const x = dx + p.x * s;
      const y = dy + p.y * s;
      ctx.fillRect(x, y, s, s);
      if (glint.k > 0.4) {
        ctx.globalAlpha = glint.k * 0.7;
        ctx.fillRect(x - s, y, s, s);
        ctx.fillRect(x + s, y, s, s);
        ctx.fillRect(x, y - s, s, s);
        ctx.fillRect(x, y + s, s, s);
      }
      ctx.restore();
    }
  }
}
