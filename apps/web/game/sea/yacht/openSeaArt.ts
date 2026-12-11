// 12/9 요트 2차 「먼바다」 풍경 그림 (시안 단계 — 장면·자리·동기화 코드는 아직 없어요. 시안: ~/Desktop/목요일작업/요트시안/먼바다).
// 먼바다 = 배마다 따로 여는 넓은 바다 맵. 주인이 요트를 몰다 어장(물새 떼·물 끓음·튀는 물고기) 위에서 닻을 내리고 갑판에서 낚시해요.
// 그림체는 바닷가 바다(seaArt 물 단계·순서 디더·짧은 물결 줄·십자 반짝임)를 따르되 물빛을 한두 단계 깊게 — 연안보다 짙은 코발트·청록.
// 모든 그림은 1배 도트 밀도로 새로 그려요 (정수 배 확대 없음). 순수 함수(Grid)라 Phaser 없이 돌아요.
// 판(concept): default / winter(차가운 물빛·유빙·눈 얹은 섬) / christmas(겨울 + 불 켜진 크리스마스 배).
// 때(hour): day / dusk(노을 — 분홍·주황 물빛, 해 반짝 길) / night(달빛 길·별 반짝임 — 장면이 어둠 겹을 얹어요).
// 배 그림(요트 본체)은 yachtArt.ts(다른 작업)에서 — 여기는 바다·물살·섬·어장·유빙·크리스마스 배·반짝 길만.

import type { MapConcept } from "@/lib/mapConcept";
import { Grid, mix, rng, type Color } from "../../sprites/pixel";
import { ICE, SNOW, snowyRoundTree } from "../../sprites/winterArt";
import { pick, pineArt, RAMP, toneOutline } from "../seaArt";
import { BULB_COLORS } from "../seaWinterArt";

export type OpenSeaHour = "day" | "dusk" | "night";

const hexes = (a: readonly string[]): readonly Color[] => a.map((h) => parseInt(h.slice(1), 16));

/** 먼바다 물 단계 (밝은 쪽 → 짙은 쪽). 연안 RAMP.water의 끝(#3f74a5)보다 한두 단계 깊게 시작해요 */
export const OPEN_SEA_RAMP: Readonly<Record<OpenSeaHour, readonly Color[]>> = {
  day: hexes(["#a6dfe8", "#7fc8df", "#62b2d6", "#4f9ccb", "#428abf", "#3878b1", "#2f68a2", "#275893", "#204a82"]),
  // 노을: 물마루는 복숭아·분홍, 몸통은 보랏빛 남색
  dusk: hexes(["#ffd2a4", "#f9ae9c", "#e590a6", "#c47ca8", "#9e6ca6", "#7c5f9e", "#625493", "#4d4a86", "#3c3f76"]),
  // 밤: 달빛 도는 남색 (장면 어둠 겹 없이도 밤으로 읽히게)
  night: hexes(["#8fb0d6", "#6890c0", "#4f76a8", "#3e6292", "#33527e", "#2a456c", "#21395a", "#1a2e4a", "#13233a"]),
};

/** 겨울 물빛: 회청색 쪽으로 (얼음 바다 느낌, 단계 순서는 그대로) */
function winterize(c: Color, hour: OpenSeaHour): Color {
  return mix(c, hour === "night" ? 0x2c3c52 : hour === "dusk" ? 0x6a6c8c : 0x6c8aa0, 0.28);
}
export function openSeaRamp(hour: OpenSeaHour, concept: MapConcept = "default"): readonly Color[] {
  const r = OPEN_SEA_RAMP[hour];
  return concept === "default" ? r : r.map((c) => winterize(c, hour));
}

// ── 이어지는 잡음 (가로·세로 모두 주기 — 물 타일이 네 방향으로 이어져요) ──
function h2(x: number, y: number, s: number): number {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const smt = (t: number) => t * t * (3 - 2 * t);
/** 주기 period(px) 값 잡음, 칸 크기 cell */
function pn(x: number, y: number, cell: number, salt: number, period = OPEN_SEA_TILE): number {
  const n = Math.max(1, Math.round(period / cell));
  const gx = (x / period) * n;
  const gy = (y / period) * n;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = smt(gx - x0);
  const fy = smt(gy - y0);
  const w = (v: number) => ((v % n) + n) % n;
  const a = h2(w(x0), w(y0), salt);
  const b = h2(w(x0 + 1), w(y0), salt);
  const c = h2(w(x0), w(y0 + 1), salt);
  const d = h2(w(x0 + 1), w(y0 + 1), salt);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ── 물 몸통 ──

/** 물 타일 한 변 (가로·세로 모두 이어져요 — 배가 어느 쪽으로 가도 이음새가 없게) */
export const OPEN_SEA_TILE = 256;
/** 너울 한 줄 간격 (px) — 타일 안에 8줄 */
const SWELL = 32;

function swellAt(x: number, y: number): number {
  const warp = (pn(x, y, 64, 11) - 0.5) * 22 + Math.sin(((x / OPEN_SEA_TILE) * Math.PI * 2) * 2) * 5;
  return Math.sin(((y + warp) / SWELL) * Math.PI * 2);
}
function bodyValue(x: number, y: number, amp = 0.11): number {
  const big = pn(x, y, 128, 2) - 0.5;
  const mid = pn(x, y, 32, 3) - 0.5;
  // 너울 마루(swell=1)는 밝게, 골은 짙게 · 큰 얼룩(먼바다 깊이 차이) · 작은 얼룩
  return 0.55 - swellAt(x, y) * amp + big * 0.34 + mid * 0.12;
}

/**
 * 먼바다 물 타일 256×256 (네 방향 이음). 너울 8줄이 서쪽 바람 방향으로 굽이치고, 마루마다 짧게 끊긴 밝은 물결 줄 + 바로 아래 짙은 그늘 줄
 * (작은 물결 하나 = 밝은 줄 위 · 짙은 줄 아래, 바닷가 물결 줄과 같은 결). 단계 사이는 4×4 순서 디더.
 */
export function openSeaWaterArt(hour: OpenSeaHour = "day", concept: MapConcept = "default"): Grid {
  const T = OPEN_SEA_TILE;
  const ramp = openSeaRamp(hour, concept);
  const n = ramp.length - 1;
  const g = new Grid(T, T);
  const val = new Float32Array(T * T);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      // 노을은 물빛 대비가 세서 너울을 낮게 (줄무늬처럼 보이지 않게)
      const v = clamp01(bodyValue(x, y, hour === "dusk" ? 0.065 : 0.11));
      val[y * T + x] = v;
      g.set(x, y, pick(ramp, v, x, y));
    }
  const step = (v: number, d: number) => ramp[Math.max(0, Math.min(n, Math.round(v * n) + d))];
  const wrap = (v: number) => ((v % T) + T) % T;
  const r = rng(hour === "dusk" ? 7301 : hour === "night" ? 7302 : 7300);
  // 물결 줄: 마루 근처에 많이, 골에는 드물게
  for (let i = 0; i < 700; i++) {
    const x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    const s = swellAt(x, y);
    if (r() > (0.18 + Math.max(0, s) * 0.75) * (hour === "dusk" ? 0.7 : 1)) continue;
    const len = 3 + Math.floor(r() * (s > 0.6 ? 11 : 6));
    const v = val[y * T + x];
    const hi = step(v, s > 0.7 && hour !== "dusk" ? -3 : -2);
    const lo = step(v, 1);
    for (let k = 0; k < len; k++) {
      const xx = wrap(x + k);
      g.set(xx, y, hi);
      // 그늘 줄은 한 칸 아래, 양 끝을 한 칸씩 짧게
      if (k > 0 && k < len - 1) g.set(xx, wrap(y + 1), lo);
    }
  }
  // 잔물결 점 (밝은 점 하나 — 너무 매끈하지 않게)
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    g.set(x, y, step(val[y * T + x], -2));
  }
  return g;
}

/**
 * 넓은 얼룩 겹 1024×1024 (물 타일 256 위에 한 번 더 — 축소(줌 1.5)에서 256 타일 반복이 줄무늬처럼 보이지 않게).
 * 아주 큰 밝은 곳·짙은 곳을 세 단계 투명도 + 순서 디더로 (물 몸통 색은 그대로, 위에 반투명으로만). 네 방향 이음.
 */
export const OPEN_SEA_PATCH = 1024;
export function openSeaPatchArt(hour: OpenSeaHour = "day"): Grid {
  const T = OPEN_SEA_PATCH;
  const g = new Grid(T, T);
  const hi = hour === "dusk" ? 0xffd0c0 : hour === "night" ? 0x8aa8d8 : 0xbfeaf4;
  const lo = hour === "dusk" ? 0x2a2456 : hour === "night" ? 0x060c1c : 0x0c2a58;
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const v = pn(x, y, 256, 31, T) * 0.65 + pn(x, y, 128, 32, T) * 0.35 - 0.5; // -0.5..0.5
      const a = Math.abs(v);
      if (a < 0.08) continue;
      const level = Math.min(3, Math.floor((a - 0.08) / 0.07) + 1); // 1..3
      const b = (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
      const frac = ((a - 0.08) / 0.07) % 1;
      const lv = level - (level < 3 && frac < b ? 1 : 0);
      if (lv <= 0) continue;
      g.set(x, y, v > 0 ? hi : lo, v > 0 ? lv * 9 : lv * 12);
    }
  return g;
}

/** 흰 물마루 (바람에 부서지는 작은 거품, 3가지). 원점 가운데. 장면이 몇 개만 뿌려 천천히 나타났다 사라지게 해요 */
export function whitecapArt(v: number, hour: OpenSeaHour = "day"): Grid {
  const foam = hour === "dusk" ? 0xfff0e6 : hour === "night" ? 0xd8e6f6 : 0xf6fcff;
  const lace = hour === "dusk" ? 0xf6c6c0 : hour === "night" ? 0x8eaad0 : 0xbfe6f0;
  const W = [11, 15, 8][v % 3];
  const g = new Grid(W, 5);
  const r = rng(91 + v);
  // 머리 (살짝 굽은 줄)
  for (let x = 1; x < W - 1; x++) {
    const t = x / (W - 1);
    const y = Math.round(1 + Math.sin(t * Math.PI) * -0.9 + 1);
    g.set(x, y, foam, 235);
    if (r() < 0.55) g.set(x, y + 1, lace, 200);
    if (r() < 0.3 && x > 1 && x < W - 2) g.set(x, y + 2, lace, 120);
  }
  g.set(0, 2, lace, 160);
  g.set(W - 1, 2, lace, 160);
  if (W > 9) g.set(Math.floor(W / 2) + 2, 0, foam, 200);
  return g;
}

/** 구름 그림자 (넓은 바다가 밋밋하지 않게 천천히 흘러가는 그늘, 낮에만). 가장자리는 순서 디더로 성기게 */
export function cloudShadowArt(v: number): Grid {
  const W = [150, 110, 190][v % 3];
  const H = Math.round(W * 0.46);
  const g = new Grid(W, H);
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = Math.sqrt(dx * dx + dy * dy) + (pn(x * 2, y * 2, 24, 40 + v, 512) - 0.5) * 0.55;
      if (d >= 1) continue;
      const edge = clamp01((1 - d) / 0.25);
      if (edge < 1 && edge <= (B[((y & 3) << 2) | (x & 3)] + 0.5) / 16) continue;
      g.set(x, y, 0x13335e, 44);
    }
  return g;
}

// ── 물살 자국 ──

/**
 * 달리는 요트 뒤 물살 (뱃머리 오른쪽 기준 — 왼쪽으로 뻗어요. 다른 방향은 장면이 돌려 그려요).
 * 고물 바로 뒤 하얗게 부서지는 물(프로펠러 물) → 넓어지며 옅어지고, 양쪽으로 V자 팔(짧은 물마루 줄이 비스듬히 이어짐).
 * 원점 = 오른쪽 끝 가운데 (고물 물 닿는 곳). len = 길이(px)
 */
export function wakeTrailArt(len = 150, hour: OpenSeaHour = "day", seed = 1, motor = false): Grid {
  const H = Math.round(len * 0.62) | 1;
  const g = new Grid(len, H);
  const cy = (H - 1) / 2;
  const foam = hour === "dusk" ? 0xfff2ea : hour === "night" ? 0xdce8f8 : 0xffffff;
  const lace = hour === "dusk" ? 0xffd8d0 : hour === "night" ? 0xa8c0e4 : 0xd8f4fa;
  const pale = hour === "dusk" ? 0xf6c8cc : hour === "night" ? 0x6c90c4 : 0x8fd6e6;
  const r = rng(300 + seed);
  const blend = (x: number, y: number, c: Color, a: number) => {
    x = Math.round(x);
    y = Math.round(y);
    const v = g.get(x, y);
    const va = v & 255;
    if (va >= a) return;
    g.set(x, y, c, Math.min(255, Math.round(a)));
  };
  // 1) 휘저은 물 (옅은 옥빛 띠 — 고물에서 넓어지며 옅어져요)
  for (let x = 0; x < len; x++) {
    const d = len - 1 - x;
    const t = d / len;
    const half = 2.5 + t * 9 + Math.sin(d * 0.19 + seed) * 1.1;
    for (let y = Math.floor(cy - half); y <= Math.ceil(cy + half); y++) {
      const k = Math.abs(y - cy) / half;
      if (k > 1) continue;
      const a = (1 - t) ** 1.3 * (1 - k * k) * 120;
      if (a > 10) blend(x, y, pale, a);
    }
  }
  // 2) 거품 덩이 (고물 가까이 촘촘 — 작은 흰 덩이가 흩어져요)
  const puffs = Math.round(len * 1.1);
  for (let i = 0; i < puffs; i++) {
    const d = r() ** 1.7 * len;
    const t = d / len;
    if (r() < t * 0.85) continue;
    const x = len - 1 - d;
    const y = cy + (r() - 0.5) * 2 * (1.5 + t * 7);
    const R = 0.6 + r() * (1.9 * (1 - t) + 0.4);
    const a = 235 * (1 - t) ** 0.7;
    for (let yy = Math.floor(y - R); yy <= Math.ceil(y + R); yy++)
      for (let xx = Math.floor(x - R * 1.6); xx <= Math.ceil(x + R * 1.6); xx++) {
        const q = ((xx + 0.5 - x) / (R * 1.6)) ** 2 + ((yy + 0.5 - y) / R) ** 2;
        if (q <= 1) blend(xx, yy, q < 0.45 ? foam : lace, q < 0.45 ? a : a * 0.75);
      }
  }
  // 2-1) 모터 요트: 고물 바로 뒤 엔진 물 (쌍발 프로펠러 두 줄기가 하얗게 끓다 하나로 합쳐져요 — 돛배보다 길고 진하게)
  if (motor) {
    const run = Math.round(len * 0.55);
    for (let d = 0; d < run; d++) {
      const t = d / run;
      const x = len - 1 - d;
      const gap = Math.max(0, 3.2 * (1 - t * 2.2)); // 두 줄기 사이 (뒤로 갈수록 합쳐짐)
      const half = 1.6 + t * 4.5;
      for (const side of gap > 0.4 ? [-1, 1] : [0]) {
        const c = cy + side * gap;
        for (let y = Math.floor(c - half); y <= Math.ceil(c + half); y++) {
          const k = Math.abs(y - c) / half;
          if (k > 1) continue;
          const n = h2(x, y, 711 + seed);
          const dens = (1 - t) ** 0.9 * (1 - k * 0.6);
          if (n < dens * 0.95) blend(x, y, n < dens * 0.6 ? foam : lace, 245 * (1 - t * 0.55));
        }
      }
    }
    // 고물 끝 하얀 덩이 (물이 솟는 자리)
    for (let y = Math.floor(cy - 4); y <= Math.ceil(cy + 4); y++)
      for (let x = len - 7; x < len; x++) {
        const q = ((x - (len - 1)) / 7) ** 2 + ((y - cy) / 4.5) ** 2;
        if (q <= 1) blend(x, y, foam, 250);
      }
  }
  // 3) V자 팔 (양쪽 약 19°, 3/4 시점이라 세로를 눌러요) — 짧은 물마루 줄이 불규칙한 틈으로 이어져요
  for (const side of [-1, 1]) {
    let d = 4 + Math.floor(r() * 3);
    while (d < len - 2) {
      const t = d / len;
      const seg = 2 + Math.floor(r() * (t < 0.4 ? 4 : 3));
      if (r() < 1.05 - t) {
        for (let k = 0; k < seg; k++) {
          const dd = d + k;
          const x = len - 1 - dd;
          const y = cy + side * (3 + dd * 0.3);
          const a = 230 * (1 - t) ** (motor ? 0.6 : 0.9) + 12;
          blend(x, y, foam, a);
          blend(x, y + side, motor && t < 0.6 ? foam : lace, a * (motor ? 0.85 : 0.6));
          if (motor && t < 0.45) blend(x, y + side * 2, lace, a * 0.5);
          if (k === 0) blend(x + 1, y - side, lace, a * 0.4);
        }
      }
      d += seg + 1 + Math.floor(r() * (2 + t * 5));
    }
  }
  return g;
}
/** 뱃머리 물보라 (달릴 때 뱃머리 양옆으로 갈라지는 흰 물). 원점 = 왼쪽 가운데(뱃머리 끝 물 닿는 곳), 오른쪽을 보는 배 */
export function bowSprayArt(hour: OpenSeaHour = "day"): Grid {
  const foam = hour === "dusk" ? 0xfff2ea : hour === "night" ? 0xdce8f8 : 0xffffff;
  const lace = hour === "dusk" ? 0xffd8d0 : hour === "night" ? 0xa8c0e4 : 0xd8f4fa;
  const g = new Grid(22, 19);
  const r = rng(77);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 20; k++) {
      const y = 9 + s * Math.round(1 + k * 0.4);
      const x = 20 - k;
      const a = 240 - k * 9;
      if (k < 3 || r() < 0.85 - k * 0.025) g.set(x, y, foam, a);
      if (k > 1 && r() < 0.7) g.set(x, y + s, lace, a * 0.7);
      if (k > 3 && k < 12 && r() < 0.35) g.set(x - 1, y + s * 2, lace, a * 0.5);
    }
  }
  // 뱃머리 끝 흰 물 덩이
  g.ellipse(19.5, 9.5, 2.6, 1.6, foam, 235);
  for (const [x, y] of [[21, 6], [21, 12], [18, 5], [18, 13]] as const) g.set(x, y, foam, 200);
  return g;
}

// ── 섬 (먼 바다 풍경) ──

/**
 * 먼바다 섬. v 0 = 소나무 섬(언덕 + 작은 등대), 1 = 바위 섬(소나무 하나), 2 = 갯바위 무리.
 * 3/4 시점: 섬 윗면은 절벽 높이만큼 위로 올리고, 남쪽에 바위 절벽 면이 보여요. 둘레는 모래 → 흰 물거품 → 옥빛 얕은 물.
 * 원점 = 그림 가운데 아래 (0.5, 1). 겨울·크리스마스는 윗면에 눈, 물가에 살얼음.
 */
export function openSeaIslandArt(v: number, concept: MapConcept = "default"): Grid {
  const snowy = concept !== "default";
  const spec = [
    { w: 176, h: 132, rx: 64, ry: 26, cliff: 12, pines: 6 },
    { w: 104, h: 98, rx: 34, ry: 15, cliff: 10, pines: 1 },
    { w: 78, h: 56, rx: 24, ry: 9, cliff: 6, pines: 0 },
  ][v % 3];
  const { w: W, h: H, rx, ry, cliff } = spec;
  const g = new Grid(W, H);
  const cx = W / 2;
  const cy = H - 22 - ry; // 바닥 발자국(물 닿는 선) 가운데
  const salt = 600 + v * 13;
  /** 발자국 모양: 잡음으로 일그러진 타원 (1 = 경계) */
  const shape = (x: number, y: number, grow = 0) => {
    const dx = (x - cx) / (rx + grow);
    const dy = (y - cy) / (ry + grow * 0.5);
    const a = Math.atan2(dy, dx);
    const wob = (pn(Math.cos(a) * 40 + 64, Math.sin(a) * 40 + 64, 16, salt, 256) - 0.5) * 0.5;
    return Math.sqrt(dx * dx + dy * dy) - wob;
  };
  const water = snowy ? ICE : null;
  const shallow = snowy ? [0xc6dce8, 0xa4c4d8, 0x86acc8] : [0xbdeee8, 0x96dcdc, 0x74c4d4];
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // 1) 옥빛 얕은 물 (둘레 + 14px, 바깥으로 성기게)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = shape(x, y + 0, 0);
      if (s < 1) continue;
      const d = (s - 1) * Math.min(rx, ry * 2);
      if (d > 16) continue;
      const k = d / 16;
      const b = (B[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
      if (k > 0.55 && (k - 0.55) / 0.45 > b) continue;
      g.set(x, y, shallow[Math.min(2, Math.floor(k * 3))], Math.round(220 - k * 90));
    }
  // 2) 물거품 띠 (경계 바로 바깥 1~2px, 끊어지게)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = shape(x, y, 0);
      if (s >= 1 && s < 1 + 2.2 / Math.min(rx, ry * 2) && h2(x, y, salt + 1) < 0.8) g.set(x, y, water ? water.hi : 0xf4fcfc, 240);
    }
  // 3) 모래 (경계 안쪽 띠) · 절벽 · 윗면
  const topY = (y: number) => y + cliff; // 윗면 픽셀 y → 발자국 y
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s0 = shape(x, y, 0);
      if (s0 < 1) {
        // 모래 띠 (발자국 바깥쪽 18%)
        if (s0 > 0.8) g.set(x, y, snowy ? (s0 > 0.93 ? ICE.mid : SNOW.lo) : pick(RAMP.sand, 0.3 + (s0 - 0.8) * 2.5, x, y));
      }
    }
  // 절벽 면 (윗면 남쪽 가장자리에서 아래로 cliff px) — 윗면 모양은 발자국을 0.86배로 줄이고 위로 올린 것
  const inTop = (x: number, y: number) => shape(x, topY(y), -Math.min(rx, ry) * 0.12) < 0.86;
  for (let x = 0; x < W; x++) {
    // 이 열에서 윗면 맨 아래
    let bottom = -1;
    for (let y = H - 1; y >= 0; y--)
      if (inTop(x, y)) {
        bottom = y;
        break;
      }
    if (bottom < 0) continue;
    for (let k = 1; k <= cliff; k++) {
      const y = bottom + k;
      const t = k / cliff;
      const strata = (Math.floor((y + Math.floor(h2(x >> 2, 0, salt) * 3)) / 3) & 1) * 0.08;
      const side = (x - cx) / rx; // 왼쪽(빛)은 밝게
      g.set(x, y, pick(RAMP.rock, clamp01(0.25 + t * 0.55 + strata + side * 0.18 + (h2(x, y, salt + 2) - 0.5) * 0.12), x, y));
    }
    // 절벽 발치 그늘 (물·모래 위 1줄)
    g.set(x, bottom + cliff + 1, mix(g.get(x, bottom + cliff + 1) >>> 8 || 0x7a8a98, 0x2a3a4a, 0.35));
  }
  // 윗면 (풀 또는 눈) — 빛은 왼쪽 위
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inTop(x, y)) continue;
      const s = shape(x, topY(y), -Math.min(rx, ry) * 0.12) / 0.86;
      const n = pn(x * 2, y * 2, 20, salt + 3, 512);
      const light = clamp01(0.2 + s * 0.45 + (x - cx) / rx * 0.15 + (n - 0.5) * 0.4);
      if (snowy) g.set(x, y, light < 0.45 ? SNOW.hi : light < 0.65 ? SNOW.mid : light < 0.85 ? SNOW.lo : SNOW.shade);
      else g.set(x, y, pick(RAMP.grass, light, x, y));
      // 윗면 가장자리 한 줄 (풀이면 짙은 풀, 눈이면 그늘)
      if (!inTop(x, y + 1)) g.set(x, y, snowy ? SNOW.shade : RAMP.grass[4]);
    }
  // 4) 작은 바위 (물가)
  const rk = rng(salt);
  for (let i = 0; i < 2 + v; i++) {
    const a = rk() * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * rx * 0.98);
    const py = Math.round(cy + Math.abs(Math.sin(a)) * ry * 0.95);
    const R = 2 + Math.floor(rk() * 3);
    for (let y = -R; y <= 1; y++)
      for (let x = -R - 1; x <= R + 1; x++) {
        if ((x / (R + 1)) ** 2 + (y / R) ** 2 > 1) continue;
        g.set(px + x, py + y, snowy && y < -R / 2 ? SNOW.mid : pick(RAMP.rock, clamp01(0.3 + (y + R) / (R + 2) * 0.5 + x * 0.06), px + x, py + y));
      }
    for (let x = px - R; x <= px + R; x++) g.set(x, py + 2, water ? ICE.hi : 0xf4fcfc, 200);
  }
  // 5) 갯바위 무리 (v 2): 둥근 바위 몇 개를 겹쳐 쌓아요 (위 바위는 뒤에서 앞으로)
  if (v % 3 === 2) {
    for (const [dx, dy, R] of [
      [-9, -5, 7],
      [6, -7, 9],
      [16, -1, 5],
      [-2, 1, 6],
      [-17, 1, 4],
    ] as const)
      boulder(g, cx + dx, cy - cliff + 4 + dy, R, snowy, salt + R);
    // 바위에 앉은 갈매기 자리 같은 흰 점 (새똥 아님 — 물보라 자국)
  }
  // 6) 나무·등대 (윗면 위)
  const trees: [number, number][] =
    v % 3 === 0
      ? [
          [-34, -4],
          [-18, -12],
          [-46, 6],
          [6, -10],
          [-26, 8],
          [24, 2],
        ]
      : v % 3 === 1
        ? [[-6, -2]]
        : [];
  const topCy = cy - cliff;
  for (const [i, [dx, dy]] of trees.entries()) {
    const tree = snowy ? canvasGrid(snowyRoundTree(i % 2, { x: 2, top: 4 })) : pineArt(i % 2);
    over(g, tree, Math.round(cx + dx - tree.w / 2), Math.round(topCy + dy - tree.h + (snowy ? 2 : 4)));
  }
  if (v % 3 === 0) drawMiniLighthouse(g, Math.round(cx + 40), Math.round(topCy + 2), snowy);
  return g;
}

/** 반투명까지 섞어 겹쳐 그리기 (그림자가 아래 그림을 지우지 않게) */
function over(g: Grid, src: Grid, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const v = src.px[y * src.w + x];
      const a = v & 255;
      if (!a) continue;
      const tx = x + ox;
      const ty = y + oy;
      if (tx < 0 || ty < 0 || tx >= g.w || ty >= g.h) continue;
      const d = g.px[ty * g.w + tx];
      if (a >= 250 || (d & 255) === 0) {
        g.px[ty * g.w + tx] = v;
        continue;
      }
      g.px[ty * g.w + tx] = ((mix(d >>> 8, v >>> 8, a / 255) << 8) | (d & 255)) >>> 0;
    }
}
/** 캔버스 그림 → Grid (마을 눈 나무처럼 캔버스로 굽는 그림을 섞어 쓸 때) */
function canvasGrid(c: HTMLCanvasElement): Grid {
  const g = new Grid(c.width, c.height);
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < g.px.length; i++) g.px[i] = ((d[i * 4] << 24) | (d[i * 4 + 1] << 16) | (d[i * 4 + 2] << 8) | d[i * 4 + 3]) >>> 0;
  return g;
}
/** 둥근 바위 (빛은 왼쪽 위 · 아래는 물에 잠긴 흰 물거품 줄 · 눈 판이면 윗면에 눈) */
function boulder(g: Grid, cx: number, cy: number, R: number, snowy: boolean, salt: number): void {
  const ry = R * 0.8;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry * 0.55); y++)
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const l = clamp01(0.42 + dx * 0.32 + dy * 0.42 + (h2(x >> 1, y >> 1, salt) - 0.5) * 0.25);
      const top = dy < -0.35 + (h2(x, 0, salt) - 0.5) * 0.3;
      g.set(x, y, snowy && top ? (dx < 0.2 ? SNOW.hi : SNOW.mid) : pick(RAMP.rock, l, x, y));
    }
  const own = new Grid(g.w, g.h);
  for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry * 0.55) + 1; y++)
    for (let x = Math.floor(cx - R) - 1; x <= Math.ceil(cx + R) + 1; x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1 && y <= cy + ry * 0.55) own.set(x, y, g.get(x, y) >>> 8);
    }
  toneOutline(own, 0.3);
  for (let i = 0; i < own.px.length; i++) if ((own.px[i] & 255) === 254) g.px[i] = own.px[i];
  const wy = Math.round(cy + ry * 0.55) + 1;
  for (let x = Math.round(cx - R * 0.9); x <= Math.round(cx + R * 0.9); x++) if (h2(x, wy, salt) < 0.8) g.set(x, wy, snowy ? ICE.hi : 0xf4fcfc, 220);
}

/** 섬 위 작은 흰 등대 (높이 30) — 밤엔 장면이 꼭대기에 불빛을 얹어요 (OPEN_SEA_ISLAND_BEACON) */
function drawMiniLighthouse(g: Grid, x: number, foot: number, snowy: boolean): void {
  const H = 30;
  for (let k = 0; k < H - 8; k++) {
    const y = foot - k;
    const half = 4 - Math.floor(k / 9);
    for (let i = -half; i <= half; i++) {
      const band = Math.floor(k / 5) % 2 === 1;
      const base = band ? 0xe48a7c : 0xfaf6ee;
      g.set(x + i, y, i < -half + 2 ? mix(base, 0xffffff, 0.25) : i > half - 2 ? mix(base, 0x5a4a52, 0.22) : base);
    }
  }
  // 전망대 + 등불 방 + 지붕
  const ty = foot - (H - 8);
  g.hline(x - 4, x + 4, ty, 0x4a5a6a);
  g.rect(x - 2, ty - 4, 5, 4, 0xfff1b8);
  g.vline(x - 2, ty - 4, ty - 1, 0x4a5a6a);
  g.vline(x + 2, ty - 4, ty - 1, 0x4a5a6a);
  g.hline(x - 3, x + 3, ty - 5, snowy ? SNOW.hi : 0xd06a5e);
  g.hline(x - 2, x + 2, ty - 6, snowy ? SNOW.hi : 0xd06a5e);
  g.set(x, ty - 7, 0x4a5a6a);
  // 문
  g.rect(x - 1, foot - 3, 2, 3, 0x6a8aa8);
  toneOutlineAround(g, x - 6, ty - 8, 13, H + 2);
}
/** 일부 영역만 제 색 테두리 */
function toneOutlineAround(g: Grid, x0: number, y0: number, w: number, h: number): void {
  const sub = new Grid(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sub.px[y * w + x] = g.get(x0 + x, y0 + y);
  // 섬 바탕이 이미 칠해져 있어 그대로 두르면 안 돼요 — 등대 칸만 따로 떠서 테를 둘러요
  const own = new Grid(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = sub.px[y * w + x] >>> 8;
      const isTower = c === 0xfaf6ee || c === 0xe48a7c || c === 0x4a5a6a || c === 0xfff1b8 || c === 0xd06a5e || c === SNOW.hi || c === 0x6a8aa8 || mix(0xfaf6ee, 0xffffff, 0.25) === c || mix(0xe48a7c, 0xffffff, 0.25) === c || mix(0xfaf6ee, 0x5a4a52, 0.22) === c || mix(0xe48a7c, 0x5a4a52, 0.22) === c;
      if (isTower) own.px[y * w + x] = sub.px[y * w + x];
    }
  toneOutline(own);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = own.px[y * w + x];
      if ((v & 255) === 254) g.px[(y0 + y) * g.w + x0 + x] = v;
    }
}
/** 소나무 섬(v 0) 등대 불 자리 (원점 기준 dx, 위로 up) */
export const OPEN_SEA_ISLAND_BEACON = { dx: 40, up: 22 + 12 + 22 + 2 } as const;

// ── 어장 (물새 떼 · 물 끓음 · 물고기 떼 그림자 · 튀는 물고기) ──

/**
 * 물고기 떼 그림자 (물속 — 어장 한가운데). 짙은 남색 덩어리, 가장자리는 디더로 성기게, 안쪽에 작은 물고기 꼴이 소용돌이로 돌고
 * 몇 마리는 은빛으로 번쩍여요. 원점 가운데. 장면은 이 그림을 천천히 돌리듯 좌우로 흔들어요
 */
export function schoolShadowArt(v = 0, hour: OpenSeaHour = "day"): Grid {
  // v 0 보통 · 1 작은 떼 · 2 큰 어군 (더 넓고 촘촘)
  const W = [96, 72, 132][v % 3];
  const H = Math.round(W * 0.42);
  const g = new Grid(W, H);
  const dark = hour === "dusk" ? 0x2c2450 : hour === "night" ? 0x0c1830 : 0x0f2a52;
  const fishC = hour === "dusk" ? 0x201a3c : hour === "night" ? 0x081224 : 0x0a2042;
  const silver = hour === "dusk" ? 0xffd8c8 : hour === "night" ? 0xb8d0ee : 0xd8f2ff;
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const cx = W / 2;
  const cy = H / 2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / (W / 2);
      const dy = (y - cy) / (H / 2);
      const d = Math.sqrt(dx * dx + dy * dy) + (pn(x * 3, y * 3, 24, 70 + v, 768) - 0.5) * 0.5;
      if (d >= 1) continue;
      const k = 1 - d;
      const b = (B[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
      if (k < 0.35 && k / 0.35 < b) continue;
      g.set(x, y, dark, Math.round(60 + Math.min(1, k * 1.6) * 60));
    }
  // 물고기 꼴 (소용돌이 둘레를 따라 — 머리 방향은 접선)
  const r = rng(820 + v);
  const n = [34, 22, 58][v % 3];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const rr = 0.25 + r() * 0.62;
    const fx = cx + Math.cos(a) * rr * (W / 2) * 0.92;
    const fy = cy + Math.sin(a) * rr * (H / 2) * 0.85;
    const dir = Math.cos(a + Math.PI / 2) >= 0 ? 1 : -1; // 시계 반대 방향 헤엄
    const shine = r() < (v % 3 === 2 ? 0.24 : 0.16);
    const c = shine ? silver : fishC;
    const al = shine ? 230 : 170;
    // 몸 4칸 + 꼬리 갈래
    for (let k = 0; k < 4; k++) g.set(Math.round(fx + dir * (k - 1)), Math.round(fy), c, al);
    g.set(Math.round(fx + dir * 0), Math.round(fy - 1), c, al - 30);
    g.set(Math.round(fx - dir * 2), Math.round(fy - 1), c, al - 40);
    g.set(Math.round(fx - dir * 2), Math.round(fy + 1), c, al - 40);
  }
  return g;
}

/** 물 끓음 (물고기가 수면을 휘저어 생기는 작은 동그라미 물결 + 흰 물방울 점). 원점 가운데 */
export function surfaceBoilArt(hour: OpenSeaHour = "day", seed = 1): Grid {
  const W = 104;
  const H = 46;
  const g = new Grid(W, H);
  const ring = hour === "dusk" ? 0xffe0d0 : hour === "night" ? 0xb4cce8 : 0xe2f6fb;
  const foam = hour === "dusk" ? 0xfff6f0 : hour === "night" ? 0xe4eefa : 0xffffff;
  const r = rng(900 + seed);
  const rings: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r());
    rings.push([W / 2 + Math.cos(a) * rr * 44, H / 2 + Math.sin(a) * rr * 17, 2 + Math.floor(r() * 5)]);
  }
  for (const [x, y, R] of rings) ringInto(g, x, y, R, ring, R > 4 ? 120 : 190);
  for (let i = 0; i < 36; i++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r());
    const x = Math.round(W / 2 + Math.cos(a) * rr * 40);
    const y = Math.round(H / 2 + Math.sin(a) * rr * 15);
    g.set(x, y, foam, 230);
    if (r() < 0.35) g.set(x + 1, y, foam, 170);
  }
  return g;
}
/** 동그라미 물결 하나 (3/4 시점 — 가로로 납작) */
function ringInto(g: Grid, cx: number, cy: number, R: number, c: Color, a: number): void {
  const ry = Math.max(1, R * 0.45);
  const steps = Math.ceil(R * 7);
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    // 아래쪽 호는 살짝 옅게 (빛은 위)
    g.set(Math.round(cx + Math.cos(t) * R), Math.round(cy + Math.sin(t) * ry), c, Math.sin(t) > 0.3 ? Math.round(a * 0.65) : a);
  }
}
/** 퍼지는 물결 고리 (장면이 반지름을 키우며 옅게 — 찌·튄 물고기 자리). 원점 가운데 */
export function rippleRingArt(R: number, hour: OpenSeaHour = "day"): Grid {
  const S = R * 2 + 3;
  const g = new Grid(S, Math.ceil(R * 0.9) + 3);
  ringInto(g, S / 2 - 0.5, g.h / 2 - 0.5, R, hour === "dusk" ? 0xffe0d0 : hour === "night" ? 0xb4cce8 : 0xeefaff, 210);
  return g;
}

/**
 * 튀는 물고기 (4프레임 가로 시트, 프레임 18×16): 0 물 박차고 나옴 · 1 공중 활 · 2 내려옴 · 3 물보라.
 * 은빛 몸 + 푸른 등 + 노란 눈. 원점 = 프레임 가운데 아래 (물 닿는 점)
 */
export const JUMP_FISH_W = 24;
export const JUMP_FISH_H = 20;
export function jumpFishArt(hour: OpenSeaHour = "day"): Grid {
  const g = new Grid(JUMP_FISH_W * 4, JUMP_FISH_H);
  const back = hour === "night" ? 0x2e4c78 : 0x2f5f8e;
  const top = hour === "night" ? 0x4a6e9c : 0x4f86b4;
  const belly = hour === "dusk" ? 0xffeae2 : 0xf4fafc;
  const mid = hour === "dusk" ? 0xe0c4cc : 0xb8d2e2;
  const foam = hour === "dusk" ? 0xfff2ea : 0xffffff;
  const pale = hour === "dusk" ? 0xf4c8c8 : 0xbfe6f0;
  const fishAt = (ox: number, x: number, y: number, ang: number) => {
    const f = new Grid(JUMP_FISH_W, JUMP_FISH_H);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const P = (u: number, v: number) => [Math.round(x + u * ca - v * sa), Math.round(y - (u * sa + v * ca))] as const;
    // 몸 (u = 머리 쪽 +, v = 등 쪽 +): 길이 13, 가운데 두께 5
    for (let u = -6; u <= 6; u += 0.5) {
      const th = 2.4 * Math.sqrt(Math.max(0, 1 - (u / 6.6) ** 2)) * (u < -3 ? 0.75 : 1);
      for (let v = -th; v <= th; v += 0.5) {
        const [px, py] = P(u, v);
        const k = v / Math.max(0.6, th);
        f.set(px, py, k > 0.45 ? back : k > 0.05 ? top : k > -0.5 ? mid : belly);
      }
    }
    // 꼬리 갈래 · 등지느러미
    for (let k = 0; k <= 3; k++) {
      for (const s2 of [-1, 1]) {
        const [px, py] = P(-6.5 - k, s2 * (0.6 + k * 0.7));
        f.set(px, py, back);
      }
    }
    for (let k = 0; k < 3; k++) {
      const [px, py] = P(-1 + k, 2.6 + (k === 1 ? 0.8 : 0.3));
      f.set(px, py, back);
    }
    const [ex, ey] = P(4.2, 0.6);
    f.set(ex, ey, 0x142030);
    // 은빛 반짝 한 점
    const [sx, sy] = P(1, -0.6);
    f.set(sx, sy, 0xffffff);
    f.outline(0x1a2c44, false, 220);
    over(g, f, ox, 0);
  };
  const W = JUMP_FISH_W;
  const base = JUMP_FISH_H - 3;
  // 0: 머리부터 솟구침 + 물보라 왕관
  fishAt(0, 12, base - 6, 1.05);
  for (const [dx, dy] of [[-5, 0], [-4, -2], [5, 0], [4, -2], [-2, -1], [3, -1], [-6, 1], [6, 1]] as const) g.set(12 + dx, base + dy, foam, 235);
  for (let x = 6; x <= 18; x++) g.set(x, base + 1, pale, 170);
  // 1: 공중 활 (수평에 가깝게)
  fishAt(W, 12, base - 9, 0.12);
  g.set(W + 5, base - 2, foam, 170);
  g.set(W + 18, base - 1, foam, 150);
  // 2: 내려옴 (머리 아래로)
  fishAt(W * 2, 12, base - 7, -1.0);
  g.set(W * 2 + 14, base, foam, 200);
  // 3: 물보라 (물방울 위로 튐 + 고리)
  for (const [dx, dy] of [[0, -8], [-2, -6], [2, -6], [-5, -3], [5, -3], [-1, -3], [1, -4], [0, -1], [-3, -1], [3, -1]] as const) g.set(W * 3 + 12 + dx, base + dy, foam, 235);
  ringInto(g, W * 3 + 12, base + 0.5, 8, pale, 200);
  return g;
}

/** 물새 그림자 (물 위 — 새 아래쪽으로 떨어뜨려 높이감). 원점 가운데 */
export function birdShadowArt(): Grid {
  const g = new Grid(7, 3);
  for (let x = 1; x <= 5; x++) g.set(x, 1, 0x0c2440, 70);
  g.set(0, 0, 0x0c2440, 50);
  g.set(6, 0, 0x0c2440, 50);
  g.set(3, 2, 0x0c2440, 40);
  return g;
}

/**
 * 물새 떼가 어장 위를 도는 자리 (장면 애니메이션용 — 시각 t초, i번째 새). 타원 궤도 두 겹, 몇 마리는 반대로 돌고 가끔 물로 내리꽂혀요.
 * 돌려주는 값: 어장 가운데 기준 dx·dy(물 위 자리), 높이 h(위로 띄우는 px — 그림자는 h에 비례해 아래로), 날개 프레임(0~2), 왼쪽을 보는지
 */
export function flockAt(i: number, t: number): { dx: number; dy: number; h: number; frame: number; flip: boolean } {
  const r = rng(Math.imul(i + 1, 0x9e3779b1) ^ 0x5bd1e995);
  r();
  const R = 22 + r() * 40;
  const sp = (0.25 + r() * 0.2) * (r() < 0.25 ? -1 : 1);
  const ph = (i * 2.399 + r() * 0.8) % (Math.PI * 2); // 황금각으로 둘레에 고르게
  const a = ph + t * sp;
  const h = 14 + r() * 30 + Math.sin(t * 1.3 + i) * 3;
  const frame = Math.floor((t * (5 + r() * 2) + i) % 3);
  return { dx: Math.cos(a) * R, dy: Math.sin(a) * R * 0.5, h, frame, flip: -Math.sin(a) * sp < 0 };
}

// ── 어군 알아보기 (멀리 → 화면 안 → 어장 위) ──
// 12/9 운영자 「먼바다에서 어군 보는 걸 확실하게」: ① 화면 밖이면 화면 가장자리에 물새 표시(방향 화살 · 크기 = 거리)와 작은 지도 금빛 점,
// ② 화면 안이면 밝게 휘저어진 물빛 + 물 끓음 + 물새 떼 + 튀는 물고기, ③ 어장 위면 배 밑으로 모이는 물고기 떼 + 은은한 금빛 테두리 + 선장 칩 금색.
// 「큰 어군」은 같은 단계에 물새가 더 많고 물빛이 금빛이에요 (bigGroundGlintArt).

const GOLD = [0xfff3c4, 0xffdc7a, 0xf2b84a, 0xc98a2e] as const;
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * 어장 물빛 (물고기가 휘저어 둘레보다 밝은 옥빛 얼룩 — 멀리서도 바다에 밝은 자국으로 보여요). 가장자리는 순서 디더.
 * big = 큰 어군 (더 넓고 금빛이 섞여요). 원점 가운데. 물 위 무늬 층(톤 없음)에 깔아요
 */
export function groundChurnArt(big = false, hour: OpenSeaHour = "day"): Grid {
  const W = big ? 196 : 132;
  const H = Math.round(W * 0.46);
  const g = new Grid(W, H);
  const c0 = hour === "dusk" ? 0xffd0bc : hour === "night" ? 0x7aaadc : 0xa4eaf0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = Math.sqrt(dx * dx + dy * dy) + (pn(x * 3, y * 3, 24, big ? 91 : 90, 768) - 0.5) * 0.4;
      if (d >= 1) continue;
      const edge = clamp01((1 - d) / 0.35);
      if (edge < 1 && edge <= (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16) continue;
      const k = 1 - d;
      if (!big) {
        g.set(x, y, c0, Math.round(70 + k * 80));
        continue;
      }
      // 큰 어군: 반투명으로 섞으면 파랑과 만나 탁한 카키가 돼요 → 불투명한 크림·금빛 점을 디더 밀도로만 (사이로 물이 보여요)
      const dens = Math.min(0.7, 0.1 + k * 0.85);
      const bb = h2(x, y, 97); // 잡음 문턱 (순서 디더면 바둑판처럼 보여요)
      if (bb > dens) continue;
      const warm = h2(x >> 1, y, 93);
      const cream = hour === "night" ? 0xf6e6b8 : hour === "dusk" ? 0xffe8c8 : 0xfff3d2;
      g.set(x, y, k > 0.45 && warm < 0.35 ? (warm < 0.12 ? 0xffb84a : 0xffd66a) : cream);
    }
  return g;
}

/** 큰 어군 금빛 물결 (가운데 쪽 짧은 금빛 가로 줄 · 반짝 점 — ADD 아니고 그냥 겹쳐요). 원점 가운데 */
export function bigGroundGlintArt(hour: OpenSeaHour = "day", seed = 1): Grid {
  const W = 176;
  const H = 76;
  const g = new Grid(W, H);
  const r = rng(4100 + seed);
  const night = hour === "night";
  const cols = night ? [0xfff4c0, 0xffd870, 0xf0b048] : [0xfffbe0, 0xffd860, 0xffaa3c];
  const inEll = (x: number, y: number, k = 1) => ((x - W / 2) / (W / 2 - 4)) ** 2 + ((y - H / 2) / (H / 2 - 3)) ** 2 <= k;
  // 금빛 일렁임 띠 (물결 따라 굽은 가로 띠 네 줄 — 멀리서도 금빛 물로 읽혀요)
  for (let band = 0; band < 5; band++) {
    const by = H / 2 + (band - 2) * 11 + (r() - 0.5) * 3;
    const ph = r() * 6;
    for (let x = 0; x < W; x++) {
      const y = Math.round(by + Math.sin(x * 0.11 + ph) * 2.2);
      if (!inEll(x, y, 0.92)) continue;
      const edge = 1 - Math.abs(x - W / 2) / (W / 2);
      if (h2(x >> 1, band, seed) > 0.35 + edge * 0.6) continue; // 끝으로 갈수록 끊어지게
      g.set(x, y, cols[1]);
      if (h2(x, band + 9, seed) < 0.55) g.set(x, y + 1, cols[2]);
    }
  }
  // 짧은 금빛 가로 줄 (가운데 촘촘)
  for (let i = 0; i < 320; i++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r());
    const x = Math.round(W / 2 + Math.cos(a) * rr * (W / 2 - 6));
    const y = Math.round(H / 2 + Math.sin(a) * rr * (H / 2 - 4));
    const len = 1 + Math.floor(r() * (rr < 0.5 ? 7 : 4));
    const c = cols[Math.min(2, Math.floor(rr * 2 + r() * 0.5))];
    for (let k = 0; k < len; k++) g.set(x + k, y, c, 255);
  }
  // 십자 반짝 (크고 많이)
  for (let i = 0; i < 14; i++) {
    const x = Math.round(W / 2 + (r() - 0.5) * W * 0.72);
    const y = Math.round(H / 2 + (r() - 0.5) * H * 0.6);
    if (!inEll(x, y, 0.8)) continue;
    const big = i % 3 === 0;
    g.set(x, y, 0xffffff);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(x + dx, y + dy, 0xfff6c8);
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) g.set(x + dx, y + dy, 0xffd860);
    if (big) for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) g.set(x + dx, y + dy, 0xffaa3c);
  }
  return g;
}

/** 큰 어군 물새 떼 위 금빛 반짝 파티클 (3프레임 — 작은 점 → 십자 → 큰 십자). 원점 가운데 */
export function goldSparkleArt(frame = 0): Grid {
  const g = new Grid(9, 9);
  const k = frame % 3;
  g.set(4, 4, 0xffffff);
  if (k >= 1) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(4 + dx, 4 + dy, GOLD[0]);
  if (k >= 2) {
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) g.set(4 + dx, 4 + dy, GOLD[1], 230);
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) g.set(4 + dx, 4 + dy, GOLD[2], 150);
  }
  g.outline(0x6a4416, false, 120);
  return g;
}

/**
 * 어장 금빛 테두리 (배가 어장 위에 들어오면 은은하게 — 점선 타원 두 줄, 위쪽 호는 밝고 아래쪽 호는 옅게). 원점 가운데.
 * 장면은 천천히 숨 쉬듯 투명도를 올렸다 내려요
 */
export function groundRingArt(rx = 70, ry = 30, big = false): Grid {
  const W = Math.ceil(rx * 2) + 6;
  const H = Math.ceil(ry * 2) + 6;
  const g = new Grid(W, H);
  const cx = W / 2 - 0.5;
  const cy = H / 2 - 0.5;
  const steps = Math.ceil((rx + ry) * 4);
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(t) * rx);
    const y = Math.round(cy + Math.sin(t) * ry);
    const seg = i % 10; // 점선: 7칸 긋고 3칸 쉼
    if (seg > 6) continue;
    const back = Math.sin(t) < 0; // 위쪽 호(먼 쪽)
    const a = back ? 150 : 210;
    g.set(x, y, big ? GOLD[1] : GOLD[0], a);
    // 안쪽 한 줄 더 (흐리게)
    const xi = Math.round(cx + Math.cos(t) * (rx - 2));
    const yi = Math.round(cy + Math.sin(t) * (ry - 1));
    if ((g.get(xi, yi) & 255) === 0) g.set(xi, yi, GOLD[2], Math.round(a * 0.45));
  }
  // 네 귀퉁이 반짝
  for (const t of [0.15, 0.62, 1.1, 1.58].map((k) => k * Math.PI * 2)) {
    const x = Math.round(cx + Math.cos(t) * rx);
    const y = Math.round(cy + Math.sin(t) * ry);
    g.set(x, y, 0xffffff, 240);
    g.set(x - 1, y, GOLD[0], 200);
    g.set(x + 1, y, GOLD[0], 200);
    g.set(x, y - 1, GOLD[0], 200);
    g.set(x, y + 1, GOLD[0], 200);
  }
  return g;
}

/**
 * 화면 가장자리 어군 표시 (화면 밖 어장 쪽). 둥근 판 안에 물새 실루엣 + 판 바깥 방향 뾰족 끝(8방향 dir: 0 = 오른쪽, 시계 방향).
 * size 0 먼 곳(작게) · 1 · 2 가까움(크게) — 거리는 크기로만, 숫자 없음. big = 큰 어군(금빛 판).
 * 월드와 같은 1배 도트 — 장면이 카메라 줌 배율로 화면 가장자리에 그려요. 원점 = 판 가운데
 */
export function flockMarkerArt(size: 0 | 1 | 2, big: boolean, dir: number): Grid {
  const R = [6, 7, 8][size];
  const S = R * 2 + 11;
  const g = new Grid(S, S);
  const c = (S - 1) / 2;
  const face = big ? [0xfff0b8, 0xf6c850, 0xc08a2a] : [0xffffff, 0xdceaf2, 0x7a9ab2];
  const ink = big ? 0x5a3610 : 0x22384c;
  // 뾰족 끝 (판 밖으로 4칸 — 어군 쪽을 가리켜요)
  const a = (dir % 8) * (Math.PI / 4);
  for (let k = 0; k <= 4; k++) {
    const d = R - 1 + k;
    const w = (4 - k) * 0.9;
    for (let j = -w; j <= w; j += 0.5) {
      const x = Math.round(c + Math.cos(a) * d - Math.sin(a) * j);
      const y = Math.round(c + Math.sin(a) * d + Math.cos(a) * j);
      g.set(x, y, k === 4 ? face[2] : face[1]);
    }
  }
  // 판 (빛은 왼쪽 위)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x - c;
      const dy = y - c;
      if (Math.hypot(dx, dy) > R + 0.3) continue;
      const l = (-dx - dy) / (R * 1.4);
      g.set(x, y, l > 0.3 ? face[0] : l > -0.5 ? face[1] : mix(face[1], face[2], 0.55));
    }
  // 물새 (굵은 M자 날개 — 작은 판에서도 새로 읽히게)
  const wing = R - 2;
  const cx = Math.round(c);
  const cy = Math.round(c) + 1;
  for (let k = 0; k <= wing; k++) {
    const up = k === 0 ? 0 : k <= Math.ceil(wing / 2) ? k : wing - k + 1;
    const yy = cy - Math.round(up * 0.8);
    g.set(cx - k, yy, ink);
    g.set(cx + k, yy, ink);
    if (k > 0 && k < wing) {
      g.set(cx - k, yy + 1, ink);
      g.set(cx + k, yy + 1, ink);
    }
  }
  g.set(cx, cy + 1, ink);
  g.outline(big ? 0x4a2c10 : 0x1a2a3a, false, 240);
  if (big) {
    // 큰 어군: 바깥 금빛 테 한 줄 + 네 귀 반짝 (평범한 어장 표시와 한눈에 구분)
    const ring = new Grid(S + 6, S + 6);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) ring.px[(y + 3) * ring.w + x + 3] = g.px[y * S + x];
    const cc = c + 3;
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      const x = Math.round(cc + Math.cos(t) * (R + 2.6));
      const y = Math.round(cc + Math.sin(t) * (R + 2.6));
      if ((ring.get(x, y) & 255) === 0) ring.set(x, y, i % 6 < 4 ? 0xffd860 : 0xfff6c8);
    }
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const x = Math.round(cc + dx * (R + 4));
      const y = Math.round(cc + dy * (R + 4));
      ring.set(x, y, 0xffffff);
      ring.set(x + 1, y, 0xffe9a0, 200);
      ring.set(x - 1, y, 0xffe9a0, 200);
      ring.set(x, y + 1, 0xffe9a0, 200);
      ring.set(x, y - 1, 0xffe9a0, 200);
    }
    return ring;
  }
  return g;
}

/**
 * 모터 요트 고물 물보라 (달릴 때 고물 뒤로 튀는 물방울 — 엔진 물이 솟는 느낌). 원점 = 오른쪽 가운데 아래(고물 물 닿는 점), 배는 오른쪽을 봐요.
 * frame 0·1 번갈아 (장면이 빠르게 바꿔요)
 */
export function sternSprayArt(frame = 0, hour: OpenSeaHour = "day"): Grid {
  const foam = hour === "dusk" ? 0xfff2ea : hour === "night" ? 0xdce8f8 : 0xffffff;
  const lace = hour === "dusk" ? 0xffd8d0 : hour === "night" ? 0xa8c0e4 : 0xd8f4fa;
  const g = new Grid(20, 12);
  const r = rng(5100 + frame);
  for (let i = 0; i < 26; i++) {
    const d = r() * 16;
    const x = Math.round(18 - d);
    const y = Math.round(10 - Math.sin((d / 16) * Math.PI) * (3 + r() * 5) - r() * 1.5);
    g.set(x, y, r() < 0.6 ? foam : lace, 200 + Math.floor(r() * 55));
  }
  for (let x = 4; x < 20; x++) g.set(x, 11, foam, 230);
  return g;
}

/**
 * 키(조타석) 둘레 은은한 빛 — 주인이 아직 키를 안 잡았을 때만 (손님·키 잡은 뒤엔 없음). 금빛 점선 고리 + 위로 떠오르는 작은 반짝 둘.
 * frame 0~3 (장면이 천천히 돌려요). 원점 가운데 (키 발 자리)
 */
export function helmGlowArt(frame = 0): Grid {
  const g = new Grid(27, 22);
  const cx = 13;
  const cy = 15;
  const rx = 10;
  const ry = 4.5;
  const steps = 64;
  for (let i = 0; i < steps; i++) {
    if ((i + frame * 2) % 8 > 4) continue;
    const t = (i / steps) * Math.PI * 2;
    const back = Math.sin(t) < 0;
    const x = Math.round(cx + Math.cos(t) * rx);
    const y = Math.round(cy + Math.sin(t) * ry);
    // 나무 갑판 위에서도 보이게: 금빛 점 + 아래 짙은 그늘 한 칸
    g.set(x, y, back ? GOLD[1] : GOLD[0], back ? 190 : 250);
    if ((g.get(x, y + 1) & 255) === 0) g.set(x, y + 1, 0x5a3a14, back ? 90 : 140);
  }
  // 떠오르는 반짝 (프레임마다 높이가 바뀌어요)
  for (const [dx, base] of [
    [-5, 0],
    [6, 2],
  ] as const) {
    const y = cy - 5 - ((frame * 3 + base * 2) % 9);
    const x = cx + dx;
    g.set(x, y, 0xffffff, 230);
    g.set(x - 1, y, GOLD[0], 170);
    g.set(x + 1, y, GOLD[0], 170);
    g.set(x, y - 1, GOLD[0], 170);
    g.set(x, y + 1, GOLD[0], 170);
  }
  return g;
}

// ── 유빙 (겨울·크리스마스) ──

/**
 * 떠다니는 얼음 조각 (위에서 본 판 + 남쪽 옆면 2~3px + 물에 잠긴 연한 테). v 0 큰 판 · 1 중간 · 2 작은 조각 · 3 아주 큰 판(갈매기가 앉을 수 있게).
 * 윗면은 눈(왼쪽 위 밝게·오른쪽 아래 그늘), 금 간 줄 하나. 원점 = 가운데 아래 (0.5, 1)
 */
export function iceFloeArt(v: number, hour: OpenSeaHour = "day"): Grid {
  const [rx, ry] = [
    [20, 9],
    [13, 6],
    [7, 3.5],
    [30, 13],
  ][v % 4];
  const side = v % 4 === 2 ? 2 : 3;
  const W = Math.ceil(rx * 2) + 10;
  const H = Math.ceil(ry * 2) + side + 9;
  const g = new Grid(W, H);
  const cx = W / 2;
  const cy = ry + 4;
  const salt = 1500 + v * 31;
  const facets = 5 + (v % 2);
  const rot = h2(v, 1, salt) * Math.PI;
  /** 각진 판: 꼭짓점 facets개를 잇는 다각형 (꼭짓점마다 반지름을 조금씩 다르게) */
  const verts = Array.from({ length: facets }, (_, i) => {
    const a = rot + (i / facets) * Math.PI * 2 + (h2(i, 2, salt) - 0.5) * 0.5;
    const k = 0.82 + h2(i, 3, salt) * 0.22;
    return [Math.cos(a) * k, Math.sin(a) * k] as const;
  });
  const inside = (x: number, y: number) => {
    const px = (x + 0.5 - cx) / rx;
    const py = (y + 0.5 - cy) / ry;
    let c = false;
    for (let i = 0, j = facets - 1; i < facets; j = i++) {
      const [xi, yi] = verts[i];
      const [xj, yj] = verts[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const water = hour === "night" ? 0x2a3e5e : hour === "dusk" ? 0x8a80a8 : 0x6aa4c4;
  // 물속 잠긴 얼음 (옆면 아래로 연한 옥빛 2px — 떠 있는 느낌)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (inside(x, y) || inside(x, y - side)) continue;
      let near = false;
      for (let dy = side; dy <= side + 2 && !near; dy++) for (let dx = -2; dx <= 2 && !near; dx++) if (inside(x + dx, y - dy)) near = true;
      if (near) g.set(x, y, mix(ICE.mid, water, 0.45), 130);
    }
  // 옆면 (남쪽으로 side px — 위 줄 밝은 얼음, 아래로 짙은 청록)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (inside(x, y)) continue;
      for (let k = 1; k <= side; k++)
        if (inside(x, y - k)) {
          g.set(x, y, k === 1 ? ICE.lo : k === side ? mix(ICE.lo, 0x2e5a7a, 0.55) : mix(ICE.lo, 0x4a7c9a, 0.3));
          break;
        }
    }
  // 윗면: 눈 덮인 곳(흰) + 맨 얼음(옥빛) 얼룩, 빛은 왼쪽 위
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      const n = pn(x * 4 + v * 40, y * 4, 16, salt, 512);
      const l = ((x - cx) / rx) * 0.45 + ((y - cy) / ry) * 0.55 + (h2(x >> 1, y >> 1, salt) - 0.5) * 0.2;
      const edgeS = !inside(x, y + 1);
      const edgeN = !inside(x, y - 1);
      let c: Color = n > 0.6 ? (l < 0 ? ICE.hi : ICE.mid) : l < -0.3 ? SNOW.hi : l < 0.35 ? SNOW.mid : SNOW.lo;
      if (edgeS) c = mix(c, ICE.lo, 0.5);
      else if (edgeN) c = n > 0.6 ? ICE.hi : 0xffffff;
      g.set(x, y, c);
    }
  // 금 (윗면을 가로지르는 짧은 꺾은선)
  if (v % 4 !== 2) {
    let x = Math.round(cx - rx * 0.45);
    let y = Math.round(cy - ry * 0.2);
    const rr = rng(salt);
    for (let k = 0; k < rx * 0.9; k++) {
      if (inside(x, y) && inside(x, y + 1) && inside(x + 1, y)) g.set(x, y, mix(ICE.lo, 0x6a9ab8, 0.3));
      x += 1;
      if (rr() < 0.35) y += rr() < 0.5 ? 1 : -1;
    }
  }
  return g;
}

// ── 크리스마스 배 (멀리 지나가는 불 켜진 배) ──

export type OpenSeaBulb = { x: number; y: number; c: Color };
/**
 * 크리스마스 배 (오른쪽을 보는 작은 여객선 — 크기 112×80). 짙은 초록 선체 + 금빛 테 + 흰 선실(창문), 앞 갑판에 장식 트리,
 * 돛대 꼭대기 금별에서 뱃머리·고물로 전구 줄 두 가닥(배 전체가 트리 꼴), 뱃머리 리스, 지붕에 눈.
 * lit = 밤 그림 (창문 노란 불). bulbs = 빛 겹 자리 (장면이 반짝이게). 원점 = 가운데 아래 (0.5, 1)
 */
export function xmasShipArt(lit: boolean): { grid: Grid; bulbs: OpenSeaBulb[]; star: { x: number; y: number }; windows: { x: number; y: number }[] } {
  const W = 112;
  const H = 82;
  const g = new Grid(W, H);
  const wl = H - 6; // 물 닿는 줄
  const hullTop = wl - 12;
  const x0 = 10;
  const x1 = 100;
  const green = [0x3f8a5c, 0x2f7350, 0x245d42, 0x1b4834];
  const gold = 0xf0c45a;
  // 선체 (옆에서 본 몸 + 위에서 보이는 갑판 띠)
  for (let y = hullTop; y <= wl; y++) {
    const t = (y - hullTop) / (wl - hullTop);
    const l = x0 + Math.round(t * t * 6);
    const r = x1 - Math.round(t * 14) + (y < hullTop + 3 ? 4 : 0);
    for (let x = l; x <= r; x++) g.set(x, y, y === hullTop + 2 ? gold : pick(green, clamp01(0.15 + t * 0.7 + (x > r - 3 ? 0.2 : 0)), x, y));
  }
  // 갑판 (위에서 보이는 띠 — 나무색)
  for (let y = hullTop - 5; y < hullTop; y++) {
    const r = x1 + 4 - Math.round(((hullTop - y) / 5) * 8);
    for (let x = x0 + 1; x <= r; x++) g.set(x, y, pick(RAMP.wood, 0.3 + ((y - hullTop + 5) / 5) * 0.4, x, y));
  }
  g.hline(x0, x1 + 4, hullTop - 1, 0xf4ece0); // 갑판 끝 흰 테
  // 둥근 창 (선체)
  for (let i = 0; i < 6; i++) {
    const px = x0 + 12 + i * 12;
    g.rect(px, hullTop + 5, 3, 3, lit ? 0xffd77a : 0xb8d8e8);
    g.set(px + 1, hullTop + 4, gold);
  }
  // 선실 (흰 벽 + 빨간 지붕 + 창)
  const cx0 = x0 + 14;
  const cx1 = x0 + 56;
  const cTop = hullTop - 20;
  g.rect(cx0, cTop, cx1 - cx0, hullTop - 5 - cTop, 0xf8f2e8);
  g.hline(cx0, cx1 - 1, hullTop - 6, 0xd8cfc0);
  const windows: { x: number; y: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const wx = cx0 + 4 + i * 10;
    g.rect(wx, cTop + 5, 6, 5, lit ? 0xffd77a : 0x8ec4dc);
    g.hline(wx, wx + 5, cTop + 5, lit ? 0xfff0b8 : 0xc8e6f2);
    windows.push({ x: wx + 3, y: cTop + 7 });
  }
  // 지붕 (눈 덮인 빨강)
  for (let y = cTop - 4; y < cTop; y++) for (let x = cx0 - 2; x <= cx1 + 1; x++) g.set(x, y, y < cTop - 2 ? SNOW.hi : y === cTop - 1 ? 0xb83a40 : 0xd44a4e);
  for (let x = cx0 - 2; x <= cx1 + 1; x += 3) g.set(x, cTop, SNOW.mid); // 눈 처마
  // 굴뚝
  g.rect(cx0 + 6, cTop - 10, 5, 6, 0xd44a4e);
  g.hline(cx0 + 6, cx0 + 10, cTop - 10, SNOW.hi);
  g.hline(cx0 + 6, cx0 + 10, cTop - 7, 0xf4ece0);
  // 돛대 (선실 앞)
  const mx = cx1 + 8;
  const mTop = 8;
  g.vline(mx, mTop, hullTop - 4, 0x8a6a4a);
  g.vline(mx + 1, mTop + 2, hullTop - 4, 0x6a4e36);
  // 앞 갑판 트리
  const tx = x1 - 14;
  const tBase = hullTop - 3;
  for (let k = 0; k < 22; k++) {
    const half = Math.floor(k * 0.42) + (k % 6 < 2 ? 0 : 1) - (k > 18 ? 0 : 0);
    const y = tBase - 22 + k;
    for (let i = -half; i <= half; i++) g.set(tx + i, y, i < -half + 1 ? 0x4c9a62 : i > half - 1 ? 0x1e5236 : 0x2f7a4c);
    if (k % 6 === 1) for (let i = -half; i <= half; i += 2) g.set(tx + i, y, SNOW.mid);
  }
  g.rect(tx - 1, tBase, 3, 2, 0x7a5236);
  // 뱃머리 리스
  g.ellipse(x1 + 1.5, hullTop + 4.5, 3, 3, 0x2f7a4c);
  g.set(x1 + 1, hullTop + 4, 0);
  g.set(x1 + 1, hullTop + 7, 0xd44a4e);
  // 물 닿는 흰 줄
  for (let x = x0 + 3; x <= x1 - 10; x++) if (h2(x, 0, 77) < 0.75) g.set(x, wl + 1, 0xeaf6fa, 210);
  toneOutline(g);
  // 전구 줄 (테 뒤에 그려 선이 가늘게): 별 → 뱃머리, 별 → 고물
  const bulbs: OpenSeaBulb[] = [];
  const star = { x: mx, y: mTop - 2 };
  const string = (ax: number, ay: number, bx: number, by: number, sag: number) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay));
    let bi = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = Math.round(ax + (bx - ax) * t);
      const y = Math.round(ay + (by - ay) * t + Math.sin(t * Math.PI) * sag);
      g.set(x, y, 0x3a3a3a, 200);
      if (i % 5 === 3) {
        const c = BULB_COLORS[bi++ % BULB_COLORS.length];
        g.set(x, y, c);
        g.set(x, y + 1, mix(c, 0x000000, 0.25));
        bulbs.push({ x, y, c });
      }
    }
  };
  string(mx, mTop, x1 + 3, hullTop - 2, 3);
  string(mx, mTop, x0 + 2, hullTop - 2, 4);
  // 선실 처마 전구
  for (let x = cx0; x <= cx1; x += 4) {
    const c = BULB_COLORS[(x >> 2) % BULB_COLORS.length];
    g.set(x, cTop + 1, c);
    bulbs.push({ x, y: cTop + 1, c });
  }
  // 트리 전구
  for (let k = 3; k < 21; k += 4) {
    const half = Math.floor(k * 0.42);
    for (const s of [-1, 1]) {
      const c = BULB_COLORS[(k + (s > 0 ? 2 : 0)) % BULB_COLORS.length];
      const x = tx + s * Math.max(0, half - 1);
      g.set(x, tBase - 22 + k, c);
      bulbs.push({ x, y: tBase - 22 + k, c });
    }
  }
  // 금별 (돛대 꼭대기 + 트리 꼭대기)
  for (const [sx, sy] of [
    [mx, mTop - 2],
    [tx, tBase - 23],
  ] as const) {
    g.set(sx, sy, 0xfff2a8);
    g.set(sx - 1, sy, gold);
    g.set(sx + 1, sy, gold);
    g.set(sx, sy - 1, gold);
    g.set(sx, sy + 1, gold);
  }
  return { grid: g, bulbs, star, windows };
}

// ── 반짝 길 (해·달이 물에 비친 길) ──

/**
 * 해(노을)·달(밤) 반짝 길: 가운데 세로 띠에 짧은 가로 빛 줄이 촘촘하고 바깥으로 성기게. ADD로 겹쳐요.
 * 화면 크기에 붙여 쓰는 그림 (카메라를 따라가요 — 해·달은 멀리 있어 배가 움직여도 길은 화면 같은 자리).
 */
export function glitterPathArt(w: number, h: number, hour: "dusk" | "night", seed = 1): Grid {
  const g = new Grid(w, h);
  const r = rng(2100 + seed);
  const cols = hour === "dusk" ? [0xfff4c8, 0xffd480, 0xffa868] : [0xffffff, 0xdce8ff, 0xa8c0f0];
  const cx = w / 2;
  const n = Math.round((w * h) / 22);
  for (let i = 0; i < n; i++) {
    const y = Math.floor(r() * h);
    // 위(먼 쪽)는 좁고 아래(가까운 쪽)는 넓게
    const spread = (hour === "dusk" ? 16 : 10) + (y / h) * (hour === "dusk" ? 60 : 44);
    const off = (r() + r() + r() - 1.5) * spread;
    const x = Math.round(cx + off);
    const k = Math.abs(off) / spread;
    if (r() < k * 0.9) continue;
    const len = 1 + Math.floor(r() * (k < 0.3 ? 9 : 5));
    const c = cols[Math.min(2, Math.floor(k * 3 + r() * 0.6))];
    const a = Math.round((1 - k * 0.7) * (150 + r() * 100));
    for (let j = 0; j < len; j++) g.set(x + j, y, c, a);
  }
  return g;
}

/** 눈송이 (1px · 2px · 십자 3px). 장면이 화면 위에 뿌려 바람 따라 비스듬히 내려요 */
export function snowFlakeArt(v: number): Grid {
  const k = v % 3;
  const g = new Grid(3, 3);
  if (k === 0) g.set(1, 1, 0xffffff, 230);
  else if (k === 1) g.rect(1, 1, 2, 2, 0xffffff, 220);
  else {
    g.set(1, 1, 0xffffff);
    g.set(0, 1, 0xf0f6ff, 170);
    g.set(2, 1, 0xf0f6ff, 170);
    g.set(1, 0, 0xf0f6ff, 170);
    g.set(1, 2, 0xf0f6ff, 170);
  }
  return g;
}
