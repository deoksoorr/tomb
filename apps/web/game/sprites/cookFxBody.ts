import { AV_COLS, AV_H, AV_W, BODY_BASE, BODY_METRICS, bodyOf, buildAvatarSheetGrid, faceAnchor, withDyePart } from "./avatar";
import { Grid } from "./pixel";

// 12/1 요리 「몸 색」 버프: 아바타 시트에서 염색되는 천 픽셀(머리·몸 부위)만 다시 칠한 변형 시트 (시안 buff.js의 rainbow·spicy·soot 방식).
// 천 = 머리·몸 부위를 아주 밝게/아주 어둡게 칠한 두 시트를 비교해 달라지는 픽셀 (외곽선·눈·발·모자 같은 꾸미기는 그대로).
// 프레임마다 천의 밝기 범위를 0..1로 펴서 칠한다 → 검정·흰색으로 염색한 몸도 명암 단계(3~4단)가 그대로 남는다.
// 흑백 사진·세피아는 사진처럼 그림 전체(테·꾸미기 포함)를 바꾼다. 그을음(탄 요리)은 얼굴 둘레 천만 군데군데 검게.
// 픽셀을 옮기지 않으므로 프레임 칸(20×28)·모양(알파)은 원본과 같다 — 잘림 시험이 확인한다.

/** 다시 칠하는 몸 색 버프 (칸 color) — 모르는 것은 원래 시트 */
export const CK_COLOR_KEYS = ["rainbow", "silver", "spicy", "mono", "neon", "sepia", "sick", "cherry", "sea", "soot", "cold", "ghost", "sunset", "goldEdge", "glow"] as const;
export type CkColorKey = (typeof CK_COLOR_KEYS)[number];
/** 1차에 실제로 칠하는 것 (나머지는 2차 — 원래 시트 그대로) */
const PAINTED = new Set<string>(["rainbow", "silver", "spicy", "mono", "neon", "sepia", "sick", "cherry", "sea", "soot"]);
export const ckColorPainted = (key: string): boolean => PAINTED.has(key);

const PROBE_HI = "#fcfcfc";
const PROBE_LO = "#040404";

const maskCache = new Map<string, Uint8Array>();
/** 천 가면 (시트와 같은 배치, 1 = 천). 꾸미기·몸마다 기억 (최근 16개) */
export function clothMask(spec: string, look: readonly string[], body: string): Uint8Array {
  const key = `${look.join(",")}|${bodyOf(body)}|${spec.split("|")[3] ?? ""}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const probe = (c: string) => withDyePart(withDyePart(spec, "head", c), "body", c);
  const a = buildAvatarSheetGrid(probe(PROBE_HI), look, body).px;
  const b = buildAvatarSheetGrid(probe(PROBE_LO), look, body).px;
  const m = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) if ((a[i] & 255) > 0 && a[i] !== b[i]) m[i] = 1;
  if (maskCache.size >= 16) maskCache.delete(maskCache.keys().next().value!);
  maskCache.set(key, m);
  return m;
}

// ── 색 도구 ──
function hsl(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 1) + 1) % 1;
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    t = ((t % 1) + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
const lumOf = (v: number) => (0.299 * (v >>> 24) + 0.587 * ((v >>> 16) & 255) + 0.114 * ((v >>> 8) & 255)) / 255;
const pack = (r: number, g: number, b: number, a: number) => ((Math.round(clamp(r)) << 24) | (Math.round(clamp(g)) << 16) | (Math.round(clamp(b)) << 8) | a) >>> 0;
const clamp = (x: number) => Math.max(0, Math.min(255, x));
const mixTo = (v: number, c: [number, number, number], t: number) => pack((v >>> 24) * (1 - t) + c[0] * t, ((v >>> 16) & 255) * (1 - t) + c[1] * t, ((v >>> 8) & 255) * (1 - t) + c[2] * t, v & 255);

/** 시트 행(방향) → 얼굴 보기 */
const ROW_DIR = ["down", "left", "right", "up"] as const;

/** 몸마다 목 줄 (서 있는 프레임 원본 y — 이 위가 머리). 시안 tr.mjs NECK 그대로 */
function neckOf(body: string): number {
  const b = bodyOf(body);
  const base = BODY_BASE[b];
  if (base === "round") return b === "cup" || b === "tube" ? 23 : 24;
  if (base === "tall") return 16;
  return 27 - BODY_METRICS[b].shoulder - 1;
}

type Frame = { ox: number; oy: number; lo: number; hi: number; neck: number; fx: number; fy: number; view: "down" | "side" | "up" };

/** 프레임 칸의 맨 윗줄 (불투명 픽셀) */
function topOf(px: Uint32Array, w: number, ox: number, oy: number): number {
  for (let y = 0; y < AV_H; y++) for (let x = 0; x < AV_W; x++) if ((px[(oy + y) * w + ox + x] & 255) >= 40) return y;
  return AV_H - 1;
}

/** 다시 칠한 변형 시트 (그리드). key = 몸 색 버프 이름 (CK_COLOR_KEYS) */
export function cookColorSheet(spec: string, look: readonly string[], body: string, key: string): Grid {
  const g = buildAvatarSheetGrid(spec, look, body);
  if (!PAINTED.has(key)) return g;
  const mask = clothMask(spec, look, body);
  recolorSheet(g, mask, body, key);
  return g;
}

/** 시트 그리드를 그 자리에서 다시 칠한다 (시험이 같은 함수를 쓴다) */
export function recolorSheet(g: Grid, mask: Uint8Array, body: string, key: string): void {
  const w = g.w;
  const px = g.px;
  const neck0 = neckOf(body);
  for (let row = 0; row < 4; row++) {
    const stand = topOf(px, w, 0, row * AV_H);
    const dirName = ROW_DIR[row];
    const face = faceAnchor(body, dirName);
    for (let col = 0; col < AV_COLS; col++) {
      const ox = col * AV_W;
      const oy = row * AV_H;
      const dy = topOf(px, w, ox, oy) - stand;
      let lo = 1;
      let hi = 0;
      for (let y = 0; y < AV_H; y++)
        for (let x = 0; x < AV_W; x++) {
          const i = (oy + y) * w + ox + x;
          if (!mask[i] || (px[i] & 255) < 100) continue;
          const l = lumOf(px[i]);
          if (l < lo) lo = l;
          if (l > hi) hi = l;
        }
      if (hi < lo) {
        lo = 0;
        hi = 1;
      }
      hi = Math.max(hi, lo + 0.05);
      const fr: Frame = { ox, oy, lo, hi, neck: neck0 + dy, fx: Math.round(10 + face.dx), fy: AV_H - 1 - face.up + dy, view: row === 0 ? "down" : row === 3 ? "up" : "side" };
      paintFrame(px, w, mask, fr, key);
    }
  }
}

function paintFrame(px: Uint32Array, w: number, mask: Uint8Array, f: Frame, key: string): void {
  const whole = key === "mono" || key === "sepia";
  // 그을음 진한 점 (시안 buff.js B.soot — 얼굴 가운데 기준)
  const fx = f.fx + (f.view === "side" ? -1 : 0);
  const fy = f.fy - 1;
  const solid =
    key === "soot"
      ? new Set(
          (f.view === "up" ? [[-3, -3], [2, -2], [-1, 1]] : f.view === "side" ? [[-3, -4], [1, 1], [-4, 1]] : [[-6, 0], [4, 1], [-1, -5]]).flatMap(([a, b]) => [0, 1, AV_W, AV_W + 1].map((o) => (fy + b) * AV_W + fx + a + o)),
        )
      : null;
  for (let y = 0; y < AV_H; y++)
    for (let x = 0; x < AV_W; x++) {
      const i = (f.oy + y) * w + f.ox + x;
      const v = px[i];
      const a = v & 255;
      if (!a) continue;
      const cloth = mask[i] === 1;
      if (!cloth && !whole) continue;
      const k = cloth ? Math.max(0, Math.min(1, (lumOf(v) - f.lo) / (f.hi - f.lo))) : lumOf(v);
      // 시안 좌표(32×40 칸, 원본 + (6, 12))에 맞춘 띠 위치
      const X = x + 6;
      const Y = y + 12;
      let c: [number, number, number] | null = null;
      switch (key) {
        case "rainbow":
          c = hsl((X * 0.5 + Y) / 22 + 0.15, 0.8, 0.44 + k * 0.38);
          break;
        case "spicy":
          if (y < f.neck) c = hsl(0.985 + k * 0.03, 0.9, 0.4 + k * 0.32);
          else px[i] = mixTo(v, hsl(0, 0.7, 0.34 + k * 0.3), 0.55);
          break;
        case "sick":
          if (y < f.neck) c = hsl(0.27 + k * 0.03, 0.5, 0.36 + k * 0.32);
          else px[i] = mixTo(v, hsl(0.28, 0.42, 0.34 + k * 0.3), 0.5);
          break;
        case "silver":
          c = hsl(0.6, 0.12, 0.5 + k * 0.4);
          // 위쪽 가장자리 한 줄은 더 밝게 (금속 광택)
          if (y > 0 && !mask[i - w]) c = hsl(0.6, 0.1, 0.94);
          break;
        case "neon":
          c = hsl(0.24, 1, 0.42 + k * 0.36);
          break;
        case "cherry":
          c = hsl(0.94, 0.72, 0.6 + k * 0.3);
          break;
        case "sea": {
          const wave = Math.sin((X * 0.8 - Y) / 2.4) > 0.55 ? 0.08 : 0;
          c = hsl(0.52 + 0.03 * Math.sin((X + Y * 0.6) / 3), 0.65, Math.min(0.9, 0.36 + k * 0.36 + wave));
          break;
        }
        case "mono": {
          const l = cloth ? 0.22 + k * 0.7 : k;
          c = [l * 255, l * 255, l * 255];
          break;
        }
        case "sepia": {
          const l = cloth ? 0.24 + k * 0.62 : k;
          c = hsl(0.09, cloth ? 0.42 : 0.3, l);
          break;
        }
        case "soot": {
          // 그을음 얼룩 (뺨·이마에 2×2 덩이) + 얼굴 둘레 듬성듬성 옅은 그을음. 아주 어두운 천에는 잿빛으로 (검은 몸에서도 보이게)
          const e = ((x - fx) / 6) ** 2 + ((y - fy) / 4.6) ** 2;
          const s = solid!.has(y * AV_W + x) ? 0.26 : e < 1.1 && (x * 3 + y * 5) % 7 === 0 ? 0.62 : 1;
          if (s >= 1) break;
          const ash = lumOf(v) < 0.3;
          const to = ash ? [150, 144, 140] : [20, 16, 18];
          const t = ash ? (1 - s) * 0.85 : 1 - s;
          px[i] = pack((v >>> 24) * (1 - t) + to[0] * t, ((v >>> 16) & 255) * (1 - t) + to[1] * t, ((v >>> 8) & 255) * (1 - t) + to[2] * t, a);
          break;
        }
      }
      if (c) px[i] = pack(c[0], c[1], c[2], a);
    }
}

// ── 몸 크기 (그림 배율 — 바베큐 커짐처럼 발바닥 원점 기준, 발은 그대로 땅에) ──
export const CK_SIZE: Readonly<Record<string, { sx: number; sy: number }>> = {
  chubby: { sx: 1.06, sy: 0.76 },
  flat: { sx: 1.18, sy: 0.62 },
  tall: { sx: 0.86, sy: 1.22 },
  tiny: { sx: 0.7, sy: 0.7 },
};
export const ckSizeOf = (key: string | null | undefined): { sx: number; sy: number } => (key && CK_SIZE[key]) || { sx: 1, sy: 1 };

// ── 걸음걸이 (그림만 — 발 위치·이동은 그대로) ──
export type WalkPose = { dx: number; dy: number; angle: number; sx: number; sy: number };
const STILL: WalkPose = { dx: 0, dy: 0, angle: 0, sx: 1, sy: 1 };
/**
 * 걸음걸이 버프의 그림 자세. moving = 걷거나 달리는 중, side = 옆을 본다 (sign = 오른쪽 1).
 * 둥실은 서 있을 때도 떠 있다. 움직임 줄이기면 아주 작게
 */
export function walkPose(key: string | null | undefined, t: number, moving: boolean, run: boolean, side: number, reduced: boolean, out: WalkPose = { ...STILL }): WalkPose {
  out.dx = 0;
  out.dy = 0;
  out.angle = 0;
  out.sx = 1;
  out.sy = 1;
  if (!key) return out;
  const r = reduced ? 0.3 : 1;
  const step = run ? 90 : 140;
  switch (key) {
    case "bouncy":
      if (moving) {
        const ph = (t / (step * 2)) % 1;
        out.dy = Math.round(Math.abs(Math.sin(ph * Math.PI)) * 3 * r);
        out.sy = out.dy === 0 ? 1 - 0.08 * r : 1;
        out.sx = out.dy === 0 ? 1 + 0.06 * r : 1;
      }
      break;
    case "skate":
      // 한쪽으로 몸을 기울이고 미끄러지듯 (발걸음 들썩임 없이 천천히 좌우로)
      if (moving) {
        out.angle = (side ? side * 7 : Math.sin(t / 420) * 6) * r;
        out.dx = Math.round(Math.sin(t / 420) * 1.5 * r);
      }
      break;
    case "sneak":
      // 살금살금: 몸을 낮추고 천천히 좌우로
      if (moving) {
        out.sy = 1 - 0.1 * r;
        out.angle = Math.sin(t / 380) * 4 * r;
      }
      break;
    case "waddle":
      // 뒤뚱: 발걸음마다 좌우로 크게 기운다
      if (moving) out.angle = (Math.floor(t / step) % 2 ? 9 : -9) * r;
      break;
    case "float":
      // 둥실: 늘 떠 있고 천천히 오르내린다
      out.dy = Math.round((3 + Math.sin(t / 420) * 1.5) * (reduced ? 0.7 : 1));
      break;
    case "hop":
      if (moving) out.dy = Math.round(Math.max(0, Math.sin(((t / (step * 3)) % 1) * Math.PI)) * 5 * r);
      break;
  }
  return out;
}
