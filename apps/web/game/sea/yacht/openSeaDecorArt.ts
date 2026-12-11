// 12/10 먼바다 꾸미기 그림 (운영자 「먼바다도 너무 망망대해다, 맵도 좀 꾸며 줘야 함」 — 시안 ~/Desktop/목요일작업/먼바다꾸미기_1210).
// 넓은 먼바다를 몰고 다니며 띄엄띄엄 만나는 볼거리. 모두 1배 도트로 새로 그려요 (정수 배 확대 없음). 순수 함수(Grid)라 Phaser 없이 돌아요.
//  - 섬 갈래 v 3~6 (배가 못 들어가는 큰 것 — 자리·막는 상자는 protocol openSea OPEN_SEA_ISLANDS):
//      3 야자 무인도 · 4 바위섬(갈매기) · 5 등대섬(밤엔 불빛이 돈다) · 6 난파선(부러진 돛대)
//  - 안 막는 것: 산호 여울(얕은 물) · 깊은 물(짙은 얼룩) · 떠다니는 것(해초·나무 상자·통나무·유리병·야자열매) · 크리스마스 장식 부표
//  - 지나가는 생물(충돌 없음): 돌고래 · 날치 · 고래(물 뿜기) · 고래상어 대표님(넥타이) · (밤) 야광 플랑크톤 · (비) 빗방울 고리
// 빛은 왼쪽 위, 테두리는 제 색에서 나온 짙은 색(seaArt toneOutline). 겨울·크리스마스는 눈을 얹어요.

import { OPEN_SEA_ISLAND_SIZE } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { Grid, hash2, mix, rng, vnoise, type Color } from "../../sprites/pixel";
import { ICE, SNOW } from "../../sprites/winterArt";
import { palmArt, pick, RAMP, toneOutline } from "../seaArt";
import { BULB_COLORS } from "../seaWinterArt";
import { openSeaIslandArt, openSeaRamp, type OpenSeaHour } from "./openSeaArt";

const hexes = (a: readonly string[]): readonly Color[] => a.map((h) => parseInt(h.slice(1), 16));
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
const snowyOf = (c: MapConcept) => c !== "default";

/** 갈래별 그림 크기 = protocol OPEN_SEA_ISLAND_SIZE (막는 상자도 거기서 — 테스트가 그림 크기와 맞춰 봐요) */
const OPEN_SEA_DECOR_SIZE = OPEN_SEA_ISLAND_SIZE;

/** 섬 그림 (v 0~2는 원래 섬, 3~6은 꾸미기 섬). 원점 = 가운데 아래 (0.5, 1) */
export function openSeaLandArt(v: number, concept: MapConcept = "default"): Grid {
  if (v === 3) return palmIslandArt(concept);
  if (v === 4) return seaStackArt(concept);
  if (v === 5) return lighthouseIslandArt(concept);
  if (v === 6) return wreckArt(concept);
  return openSeaIslandArt(v, concept);
}

// ── 공통 ──

/** 반투명까지 섞어 겹쳐 그리기 */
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
      g.px[ty * g.w + tx] = ((mix(d >>> 8, v >>> 8, a / 255) << 8) | Math.max(d & 255, a)) >>> 0;
    }
}

/** 따로 그린 물체 층에 제 색 테두리를 둘러 바탕 위에 얹기 (테두리가 섬 바탕을 따라 번지지 않게) */
function stamp(g: Grid, part: Grid, k = 0.42): void {
  toneOutline(part, k);
  over(g, part, 0, 0);
}

const SHALLOW = [0xbdeee8, 0x96dcdc, 0x74c4d4] as const;
const SHALLOW_ICE = [0xc6dce8, 0xa4c4d8, 0x86acc8] as const;
const FOAM = 0xf4fcfc;

/**
 * 섬 바탕 (발자국 타원 — 잡음으로 일그러짐): 옥빛 얕은 물 → 물거품 띠 → 모래 띠 → 남쪽 절벽 면 → 윗면.
 * top: 윗면 재질 (풀 · 모래 · 바위). 돌려주는 값: 윗면 가운데 y
 */
function landBase(g: Grid, o: { cx: number; cy: number; rx: number; ry: number; cliff: number; top: "grass" | "sand" | "rock"; snowy: boolean; salt: number; halo?: number }): number {
  const { cx, cy, rx, ry, cliff, snowy, salt } = o;
  const W = g.w;
  const H = g.h;
  const shape = (x: number, y: number, grow = 0) => {
    const dx = (x - cx) / (rx + grow);
    const dy = (y - cy) / (ry + grow * 0.5);
    const a = Math.atan2(dy, dx);
    const wob = (vnoise(Math.cos(a) * 26 + 40, Math.sin(a) * 26 + 40, 9, salt) - 0.5) * 0.45;
    return Math.sqrt(dx * dx + dy * dy) - wob;
  };
  const sh = snowy ? SHALLOW_ICE : SHALLOW;
  const halo = o.halo ?? 15;
  const m = Math.min(rx, ry * 2);
  // 1) 옥빛 얕은 물
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = shape(x, y);
      if (s < 1) continue;
      const d = (s - 1) * m;
      if (d > halo || x < 1 || x >= W - 1 || y < 1) continue;
      const k = d / halo;
      if (k > 0.5 && (k - 0.5) / 0.5 > bayer(x, y)) continue;
      g.set(x, y, sh[Math.min(2, Math.floor(k * 3))], Math.round(215 - k * 90));
    }
  // 2) 물거품 띠
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = shape(x, y);
      if (s >= 1 && s < 1 + 2.2 / m && hash2(x, y, salt + 1) < 0.82) g.set(x, y, snowy ? ICE.hi : FOAM, 240);
    }
  // 3) 모래 띠 (발자국 안쪽 가장자리)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = shape(x, y);
      if (s < 1 && s > 0.78) g.set(x, y, snowy ? (s > 0.93 ? ICE.mid : SNOW.lo) : pick(o.top === "rock" ? RAMP.wet : RAMP.sand, 0.25 + (s - 0.78) * 2.6, x, y));
    }
  // 4) 절벽 면 + 윗면 (윗면 = 발자국을 줄여 cliff만큼 올림)
  const shrink = o.top === "sand" ? 0.9 : 0.84;
  const inTop = (x: number, y: number) => shape(x, y + cliff, -m * 0.1) < shrink;
  const rock = o.top === "rock" ? CLIFF_WARM : RAMP.rock;
  for (let x = 0; x < W; x++) {
    let bottom = -1;
    for (let y = H - 1; y >= 0; y--)
      if (inTop(x, y)) {
        bottom = y;
        break;
      }
    if (bottom < 0) continue;
    for (let k = 1; k <= cliff; k++) {
      const y = bottom + k;
      const t = k / Math.max(1, cliff);
      const strata = (Math.floor((y + Math.floor(hash2(x >> 2, 0, salt) * 3)) / 3) & 1) * 0.08;
      const side = (x - cx) / rx;
      const c = o.top === "sand" ? pick(RAMP.wet, clamp01(0.2 + t * 0.7 + side * 0.15), x, y) : pick(rock, clamp01(0.22 + t * 0.55 + strata + side * 0.18 + (hash2(x, y, salt + 2) - 0.5) * 0.12), x, y);
      g.set(x, y, c);
    }
    const fy = bottom + cliff + 1;
    const d = g.get(x, fy);
    if (d & 255) g.set(x, fy, mix(d >>> 8, 0x2a3a4a, 0.3));
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inTop(x, y)) continue;
      const s = shape(x, y + cliff, -m * 0.1) / shrink;
      const n = vnoise(x, y, 7, salt + 3);
      const light = clamp01(0.18 + s * 0.45 + ((x - cx) / rx) * 0.15 + (n - 0.5) * 0.4);
      let c: Color;
      if (snowy) c = light < 0.45 ? SNOW.hi : light < 0.65 ? SNOW.mid : light < 0.85 ? SNOW.lo : SNOW.shade;
      else if (o.top === "grass") c = pick(RAMP.grass, light, x, y);
      else if (o.top === "sand") c = pick(RAMP.sand, clamp01(light * 0.9), x, y);
      else c = pick(CLIFF_WARM, clamp01(light * 0.7), x, y);
      g.set(x, y, c);
      if (!inTop(x, y + 1)) g.set(x, y, snowy ? SNOW.shade : o.top === "grass" ? RAMP.grass[4] : o.top === "sand" ? RAMP.sand[4] : CLIFF_WARM[3]);
    }
  return cy - cliff;
}

/** 따뜻한 회갈색 바위 (바위섬·등대섬 절벽) */
const CLIFF_WARM = hexes(["#e4ddd0", "#cfc6b6", "#b5ab9a", "#9a907f", "#7e7567", "#635c52"]);
const MOSS = hexes(["#c6dc98", "#a6c67e", "#86ad6a", "#6c9259"]);

/** 둥근 바위 하나 (빛 왼쪽 위 · 물 닿는 곳 흰 줄) */
function boulder(g: Grid, cx: number, cy: number, R: number, ramp: readonly Color[], snowy: boolean, salt: number): void {
  const part = new Grid(g.w, g.h);
  const ry = R * 0.78;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry * 0.55); y++)
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const l = clamp01(0.35 + dx * 0.32 + dy * 0.42 + (hash2(x >> 1, y >> 1, salt) - 0.5) * 0.25);
      const top = dy < -0.35 + (hash2(x, 0, salt) - 0.5) * 0.3;
      part.set(x, y, snowy && top ? (dx < 0.2 ? SNOW.hi : SNOW.mid) : pick(ramp, l, x, y));
    }
  stamp(g, part, 0.3);
  const wy = Math.round(cy + ry * 0.55) + 1;
  for (let x = Math.round(cx - R * 0.9); x <= Math.round(cx + R * 0.9); x++) if (hash2(x, wy, salt) < 0.8) g.set(x, wy, snowy ? ICE.hi : FOAM, 220);
}

/** 서 있는 작은 갈매기 (발 x·y, 왼쪽/오른쪽 보기) — 머리·부리·잿빛 날개·검은 꽁지 */
function perchedGull(g: Grid, x: number, y: number, left: boolean): void {
  const s = left ? -1 : 1;
  const W = 0xf8f6f0;
  const S = 0xdfe3e8;
  const G = 0xa8b0ba;
  const px: [number, number, Color][] = [
    [0, -6, W],
    [1, -6, W],
    [2, -5, 0xf0b840],
    [1, -5, 0x2e3238],
    [0, -5, W],
    [-1, -4, G],
    [0, -4, W],
    [1, -4, W],
    [-2, -3, 0x3a3e46],
    [-1, -3, G],
    [0, -3, S],
    [1, -3, W],
    [-1, -2, G],
    [0, -2, S],
    [0, -1, 0xe0a040],
  ];
  for (const [dx, dy, c] of px) g.set(x + dx * s, y + dy, c);
}

/** 눈 얹기: 위가 빈 칸(위쪽 가장자리)을 눈으로 — 나뭇잎·바위 꼭대기 */
function snowCap(g: Grid, test: (c: Color) => boolean, depth = 1): void {
  const src = g.px.slice();
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const v = src[y * g.w + x];
      if ((v & 255) < 200 || !test(v >>> 8)) continue;
      let edge = false;
      for (let k = 1; k <= depth; k++) if (y - k < 0 || (src[(y - k) * g.w + x] & 255) < 200) edge = true;
      if (edge) g.set(x, y, hash2(x, y, 77) < 0.5 ? SNOW.hi : SNOW.mid);
    }
}

// ── 3 야자 무인도 ──

/** 야자 무인도: 낮은 모래섬 + 야자수 셋 + 야자열매 · 불가사리 · 반쯤 묻힌 보물 상자(눈 밝은 사람만) */
export function palmIslandArt(concept: MapConcept = "default"): Grid {
  const { w: W, h: H } = OPEN_SEA_DECOR_SIZE[3];
  const snowy = snowyOf(concept);
  const g = new Grid(W, H);
  const cx = W / 2;
  const cy = H - 20 - 17;
  const topCy = landBase(g, { cx, cy, rx: 48, ry: 17, cliff: 3, top: "sand", snowy, salt: 811, halo: 15 });
  // 가운데 풀숲 (작게)
  for (let y = -6; y <= 4; y++)
    for (let x = -22; x <= 18; x++) {
      const d = (x / 22) ** 2 + (y / 6) ** 2 + (vnoise(x + 50, y + 50, 4, 812) - 0.5) * 0.7;
      if (d > 1) continue;
      g.set(cx - 6 + x, topCy - 1 + y, snowy ? (d < 0.6 ? SNOW.hi : SNOW.mid) : pick(RAMP.grass, clamp01(0.15 + d * 0.5 + x / 60), x, y));
    }
  // 작은 바위 · 불가사리 · 야자열매
  boulder(g, cx + 40, cy + 6, 5, RAMP.rock, snowy, 813);
  boulder(g, cx - 45, cy + 3, 3.5, RAMP.rock, snowy, 814);
  if (!snowy) {
    for (const [x, y] of [
      [cx + 22, cy + 9],
      [cx - 30, cy + 10],
    ] as const) {
      g.set(x, y, 0xf07a5a);
      g.set(x - 1, y, 0xe86a4a);
      g.set(x + 1, y, 0xe86a4a);
      g.set(x, y - 1, 0xf08a6a);
      g.set(x, y + 1, 0xd85a3a);
    }
  }
  // 반쯤 묻힌 보물 상자 (모래 위 — 뚜껑 모서리만)
  const bx = Math.round(cx + 18);
  const by = Math.round(topCy + 5);
  g.rect(bx, by, 7, 3, 0x9a6a3a);
  g.hline(bx, bx + 6, by, 0xc08a4a);
  g.set(bx + 3, by + 1, 0xf2c64a);
  g.hline(bx - 1, bx + 7, by + 3, snowy ? SNOW.lo : RAMP.sand[2]);
  // 야자수 셋 (뒤에서 앞으로)
  const palm = palmArt();
  const trees: [number, number, boolean][] = [
    [-26, -5, false],
    [16, -8, true],
    [-6, 3, false],
  ];
  for (const [dx, dy, flip] of trees) {
    const t = flip ? palm.mirrored() : palm;
    if (snowy) snowCap(t, (c) => ((c >> 8) & 255) > ((c >> 16) & 255) && ((c >> 8) & 255) > (c & 255), 1);
    over(g, t, Math.round(cx + dx - t.w / 2), Math.round(topCy + dy - t.h + 6));
  }
  // 야자열매 (나무 발치)
  if (!snowy)
    for (const [x, y] of [
      [cx - 9, topCy + 5],
      [cx - 7, topCy + 6],
      [cx + 13, topCy - 1],
    ] as const) {
      g.set(x, y, 0x8a5a32);
      g.set(x + 1, y, 0x6e4426);
    }
  return g;
}

// ── 4 바위섬 (갈매기 쉼터) ──

/** 기둥 바위 하나 (3/4 시점: 울퉁불퉁한 윗면 + 층층이 턱진 절벽). 윗면은 이끼, 아래는 물에 젖은 짙은 띠 */
function pillar(part: Grid, cx: number, baseY: number, rx: number, ry: number, hgt: number, snowy: boolean, salt: number): void {
  const topY = baseY - hgt;
  const halfAt = (y: number) => {
    const t = (y - topY) / hgt;
    // 아래로 갈수록 조금 넓어지고, 턱(층) 마다 들쭉날쭉
    const ledge = Math.floor((y - topY) / 9);
    return rx * (0.92 + t * 0.22) + (hash2(ledge, 0, salt) - 0.5) * 4 + (vnoise(0, y, 5, salt) - 0.5) * 2.5;
  };
  const leftAt = (y: number) => cx - halfAt(y) + (hash2(Math.floor((y - topY) / 9), 1, salt) - 0.5) * 2;
  for (let y = topY; y <= baseY; y++) {
    const t = (y - topY) / hgt;
    const L = leftAt(y);
    const R = cx + halfAt(y);
    const yIn = (y - topY) % 9;
    for (let x = Math.floor(L); x <= Math.ceil(R); x++) {
      const u = ((x + 0.5 - L) / (R - L)) * 2 - 1; // -1..1
      if (Math.abs(u) > 1) continue;
      const ellY = Math.sqrt(Math.max(0, 1 - u * u)) * ry;
      if (y < topY + ry - ellY) continue;
      const crack = vnoise(x * 1.7, y * 0.25, 3, salt + 4) > 0.72 ? 0.18 : 0;
      let l = 0.2 + (u + 1) * 0.24 + crack + (hash2(x, y, salt + 1) - 0.5) * 0.1;
      if (yIn === 0) l -= 0.12; // 턱 윗줄 (빛 받음)
      if (yIn === 1) l += 0.16; // 턱 아래 그늘
      if (t > 0.82) l += 0.22 + (t - 0.82) * 0.8; // 물에 젖은 아랫단
      part.set(x, y, pick(CLIFF_WARM, clamp01(l), x, y));
      if (t > 0.86 && t < 0.92 && !snowy && hash2(x, y, salt + 5) < 0.6) part.set(x, y, ALGAE_DARK);
    }
  }
  // 윗면 (울퉁불퉁한 타원)
  for (let y = Math.floor(topY - ry - 2); y <= Math.ceil(topY + ry); y++)
    for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - topY) / ry;
      const d = dx * dx + dy * dy + (vnoise(x, y, 3, salt + 6) - 0.5) * 0.5;
      if (d > 1) continue;
      const n = vnoise(x, y, 3, salt + 2);
      const l = clamp01(0.15 + d * 0.4 + dx * 0.25 + (n - 0.5) * 0.5);
      part.set(x, y, snowy ? (l < 0.5 ? SNOW.hi : SNOW.mid) : n > 0.62 ? pick(CLIFF_WARM, l * 0.6, x, y) : pick(MOSS, l, x, y));
    }
  // 이끼·눈이 옆면 위쪽으로 조금 흘러내림
  for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    let y0 = -1;
    for (let y = Math.floor(topY - ry - 2); y <= topY + ry + 2; y++) if ((part.get(x, y) & 255) > 0) y0 = y;
    if (y0 < 0) continue;
    const len = snowy ? 1 : Math.floor(hash2(x, 1, salt) * 5);
    for (let k = 1; k <= len; k++) if ((part.get(x, y0 + k) & 255) > 0) part.set(x, y0 + k, snowy ? SNOW.lo : MOSS[Math.min(3, 1 + k)]);
  }
}
const ALGAE_DARK = 0x5e7048;

/** 바위섬: 큰 기둥 바위 + 작은 기둥 + 갯바위, 꼭대기에 갈매기 셋 */
export function seaStackArt(concept: MapConcept = "default"): Grid {
  const { w: W, h: H } = OPEN_SEA_DECOR_SIZE[4];
  const snowy = snowyOf(concept);
  const g = new Grid(W, H);
  const cx = W / 2;
  const base = H - 16;
  // 바닥 물 (옥빛 얕은 물 + 거품)
  const sh = snowy ? SHALLOW_ICE : SHALLOW;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - cx + 2) / 44;
      const dy = (y - base + 2) / 13;
      const d = Math.sqrt(dx * dx + dy * dy) + (vnoise(x, y, 6, 841) - 0.5) * 0.25;
      if (d > 1) continue;
      if (d > 0.6 && (d - 0.6) / 0.4 > bayer(x, y)) continue;
      g.set(x, y, sh[Math.min(2, Math.floor(d * 3))], Math.round(210 - d * 90));
    }
  const part = new Grid(W, H);
  pillar(part, cx + 16, base - 2, 9, 4, 36, snowy, 842); // 뒤 작은 기둥
  pillar(part, cx - 6, base, 15, 6, 62, snowy, 843); // 큰 기둥
  stamp(g, part, 0.4);
  boulder(g, cx + 27, base + 3, 6, CLIFF_WARM, snowy, 844);
  boulder(g, cx - 26, base + 2, 5, CLIFF_WARM, snowy, 845);
  boulder(g, cx + 8, base + 6, 3.5, CLIFF_WARM, snowy, 846);
  // 바위 발치 물거품 (끊어진 줄 두 겹)
  for (let x = Math.round(cx - 34); x <= Math.round(cx + 36); x++) {
    const y1 = base + 4 + Math.round(Math.sin(x * 0.4) * 0.6);
    if (hash2(x, 3, 847) < 0.7 && (g.get(x, y1) & 255) < 250) g.set(x, y1, snowy ? ICE.hi : FOAM, 230);
    if (hash2(x, 4, 848) < 0.35) g.set(x, y1 + 3, snowy ? ICE.hi : FOAM, 150);
  }
  // 갈매기 셋 (큰 기둥 꼭대기 둘 · 작은 기둥 하나)
  const top1 = base - 62;
  perchedGull(g, Math.round(cx - 12), top1 + 1, false);
  perchedGull(g, Math.round(cx - 1), top1 - 1, true);
  perchedGull(g, Math.round(cx + 17), base - 2 - 36 + 1, true);
  // 새똥 자국 대신 하얀 물보라 자국 몇 점 (기둥 아래쪽)
  for (let i = 0; i < 10; i++) {
    const x = Math.round(cx - 18 + hash2(i, 5, 849) * 30);
    const y = Math.round(base - 6 - hash2(i, 6, 849) * 8);
    if ((g.get(x, y) & 255) > 200) g.set(x, y, mix(g.get(x, y) >>> 8, 0xffffff, 0.45));
  }
  return g;
}

// ── 5 등대섬 ──

/** 등대섬: 바위 언덕 + 빨강·하양 줄 등대(전망대·등불 방) + 등대지기 집 */
export function lighthouseIslandArt(concept: MapConcept = "default"): Grid {
  const { w: W, h: H } = OPEN_SEA_DECOR_SIZE[5];
  const snowy = snowyOf(concept);
  const g = new Grid(W, H);
  const cx = W / 2;
  const cy = H - 19 - 16;
  const topCy = landBase(g, { cx, cy, rx: 47, ry: 16, cliff: 13, top: "grass", snowy, salt: 851, halo: 14 });
  boulder(g, cx - 44, cy + 7, 6, CLIFF_WARM, snowy, 852);
  boulder(g, cx + 47, cy + 4, 5, CLIFF_WARM, snowy, 853);
  boulder(g, cx + 30, cy + 13, 3.5, CLIFF_WARM, snowy, 854);
  // 등대지기 집 (왼쪽)
  const part = new Grid(W, H);
  const hx = Math.round(cx - 34);
  const hy = Math.round(topCy + 4);
  for (let y = hy - 10; y <= hy; y++)
    for (let x = hx; x <= hx + 20; x++) part.set(x, y, x < hx + 3 ? 0xfffaf2 : y > hy - 2 ? 0xdccfb8 : 0xf4ecde);
  // 지붕 (청록 — 앞 비탈)
  for (let k = 0; k < 7; k++) for (let x = hx - 2 + k; x <= hx + 22 - k; x++) part.set(x, hy - 11 - k, snowy ? (k < 2 ? SNOW.lo : SNOW.hi) : k === 0 ? 0x4f8e8a : k < 3 ? 0x68aaa2 : 0x86c4b8);
  part.rect(hx + 4, hy - 7, 4, 4, 0x8ec8e0);
  part.set(hx + 4, hy - 7, 0xd8f0f8);
  part.rect(hx + 12, hy - 6, 4, 6, 0x8a6a4a);
  part.set(hx + 15, hy - 3, 0xf2c64a);
  part.rect(hx + 16, hy - 20, 2, 4, 0xb8735a); // 굴뚝
  stamp(g, part, 0.42);
  // 등대 (오른쪽)
  const tx = Math.round(cx + 14);
  const foot = Math.round(topCy + 6);
  const TH = 78;
  const tower = new Grid(W, H);
  for (let k = 0; k <= TH; k++) {
    const y = foot - k;
    const half = 8 - (k / TH) * 3;
    const band = Math.floor(k / 13) % 2 === 1;
    for (let x = Math.floor(tx - half); x <= Math.ceil(tx + half); x++) {
      const u = (x + 0.5 - tx) / half;
      if (Math.abs(u) > 1) continue;
      const base = band ? 0xe0685a : 0xfaf6ee;
      const c = u < -0.55 ? mix(base, 0xffffff, 0.3) : u > 0.45 ? mix(base, 0x4a3a4a, 0.22 + (u - 0.45) * 0.3) : base;
      tower.set(x, y, c);
    }
  }
  // 작은 창 둘 · 문
  tower.rect(tx - 1, foot - 30, 2, 3, 0x5a7a98);
  tower.rect(tx - 1, foot - 55, 2, 3, 0x5a7a98);
  tower.rect(tx - 2, foot - 5, 4, 5, 0x6a5040);
  tower.set(tx + 1, foot - 3, 0xf2c64a);
  // 전망대 (난간) · 등불 방 · 돔
  const gy = foot - TH;
  tower.hline(tx - 8, tx + 8, gy, 0x3a4652);
  tower.hline(tx - 8, tx + 8, gy - 1, 0x56626e);
  for (let x = tx - 8; x <= tx + 8; x += 2) tower.set(x, gy - 2, 0x3a4652);
  tower.hline(tx - 8, tx + 8, gy - 3, 0x3a4652);
  tower.rect(tx - 4, gy - 10, 9, 7, 0xfff1b8);
  tower.rect(tx - 2, gy - 9, 4, 5, 0xffffff);
  tower.vline(tx - 4, gy - 10, gy - 4, 0x3a4652);
  tower.vline(tx + 4, gy - 10, gy - 4, 0x3a4652);
  tower.vline(tx, gy - 10, gy - 4, 0xe8c870);
  for (let k = 0; k < 4; k++) tower.hline(tx - 5 + k, tx + 5 - k, gy - 11 - k, snowy && k > 1 ? SNOW.hi : k === 0 ? 0xa84a40 : 0xc85a4e);
  tower.set(tx, gy - 15, 0x3a4652);
  tower.set(tx, gy - 16, 0x3a4652);
  stamp(g, tower, 0.45);
  // 계단길 (집 → 등대, 풀 위 흰 돌 점)
  for (let i = 0; i < 9; i++) {
    const x = Math.round(hx + 22 + i * 2.6);
    const y = Math.round(hy + 2 - Math.sin(i / 3) * 1.5);
    if ((g.get(x, y) & 255) > 0) g.set(x, y, snowy ? SNOW.shade : 0xe8e2d0);
  }
  return g;
}

/** 등대섬 등불 자리 (그림 원점 = 가운데 아래 기준) */
export function lighthouseLampAt(): { dx: number; up: number } {
  const { h: H } = OPEN_SEA_DECOR_SIZE[5];
  // cy = H-35, topCy = cy-13, foot = topCy+6 → 등불 방 가운데 = foot - 78 - 7
  const foot = H - 35 - 13 + 6;
  return { dx: 14, up: H - (foot - 78 - 7) };
}

// ── 6 난파선 ──

const WRECK = hexes(["#c8b08a", "#ab936e", "#8f7856", "#735f44", "#594a36", "#41362a"]);
const ALGAE = hexes(["#9ab070", "#7a9858", "#5e7e48"]);

/** 난파선: 비스듬히 가라앉은 낡은 배 (뱃머리는 물 위로 들림 · 고물은 잠김), 부러진 돛대와 찢어진 돛, 갈비뼈 같은 늑골 */
export function wreckArt(concept: MapConcept = "default"): Grid {
  const { w: W, h: H } = OPEN_SEA_DECOR_SIZE[6];
  const snowy = snowyOf(concept);
  const g = new Grid(W, H);
  const wl = H - 22; // 물 닿는 줄
  // 배 아래 짙은 그늘 (물속에 잠긴 선체)
  for (let y = wl - 6; y < H - 4; y++)
    for (let x = 8; x < W - 8; x++) {
      const dx = (x - W * 0.47) / (W * 0.42);
      const dy = (y - wl - 2) / 11;
      const d = dx * dx + dy * dy + (vnoise(x, y, 7, 861) - 0.5) * 0.4;
      if (d > 1) continue;
      if (d > 0.55 && (d - 0.55) / 0.45 > bayer(x, y)) continue;
      g.set(x, y, 0x1c3a5a, Math.round(120 - d * 50));
    }
  const hull = new Grid(W, H);
  // 선체: 왼쪽(고물)은 물에 잠겨 낮고, 오른쪽(뱃머리)은 위로 들려요. 갑판 선 y = deckY(x)
  const x0 = 22;
  const x1 = W - 16;
  const deckY = (x: number) => wl - 4 - Math.max(0, (x - x0) / (x1 - x0)) ** 1.6 * 26;
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / (x1 - x0);
    const top = Math.round(deckY(x));
    // 뱃머리 끝은 둥글게 좁아짐
    const bowCut = t > 0.9 ? (t - 0.9) * 10 : 0;
    const side = Math.round(13 - t * 2 - bowCut * 7);
    for (let y = top; y <= Math.min(wl + 1, top + side + 8); y++) {
      if (y > wl + 1) break;
      const k = (y - top) / Math.max(1, side + 8);
      const plank = (y - top) % 3 === 0 ? 0.12 : 0;
      hull.set(x, y, pick(WRECK, clamp01(0.25 + k * 0.6 + plank + (hash2(x >> 1, y, 862) - 0.5) * 0.15), x, y));
    }
    // 갑판 윗면 (3px — 깨진 곳은 구멍)
    const broken = t < 0.5 && vnoise(x, 0, 5, 863) > 0.45;
    for (let k = 1; k <= 3; k++) {
      const y = top - k;
      if (broken) hull.set(x, y, k === 1 ? 0x2a2420 : 0x3a3028);
      else hull.set(x, y, (x + k) % 5 === 0 ? WRECK[3] : WRECK[k === 3 ? 0 : 1]);
    }
  }
  // 늑골 (고물 쪽 — 갑판이 깨져 갈비뼈가 드러남)
  for (const rx of [30, 38, 46, 54]) {
    const top = Math.round(deckY(rx)) - 8;
    for (let y = top; y < Math.round(deckY(rx)); y++) {
      hull.set(rx, y, WRECK[1]);
      hull.set(rx + 1, y, WRECK[3]);
    }
    hull.set(rx, top - 1, WRECK[0]);
  }
  // 물이끼 띠 (물 닿는 곳 위)
  for (let x = x0; x <= x1; x++)
    for (let k = 0; k < 3; k++) {
      const y = wl - k;
      if ((hull.get(x, y) & 255) > 0 && hash2(x, k, 864) < 0.8 - k * 0.25) hull.set(x, y, ALGAE[Math.min(2, k)]);
    }
  // 따개비 (흰 점)
  for (let i = 0; i < 16; i++) {
    const x = Math.round(x0 + 6 + hash2(i, 1, 865) * (x1 - x0 - 12));
    const y = Math.round(deckY(x) + 3 + hash2(i, 2, 865) * 7);
    if ((hull.get(x, y) & 255) > 0 && y < wl - 2) hull.set(x, y, 0xe8e4d8);
  }
  // 뱃머리 둥근 창 둘
  for (const px of [x1 - 22, x1 - 12]) {
    const py = Math.round(deckY(px) + 5);
    hull.set(px, py, 0x2a2420);
    hull.set(px + 1, py, 0x2a2420);
    hull.set(px, py - 1, 0x6a5a48);
  }
  if (snowy) snowCap(hull, () => true, 1);
  stamp(g, hull, 0.42);
  // 부러진 돛대 (갑판 가운데에서 왼쪽 위로 비스듬히) + 활대 + 찢어진 돛
  const rig = new Grid(W, H);
  const mx = 70;
  const my = Math.round(deckY(mx)) - 2;
  const ang = -1.25; // 위·약간 왼쪽
  const len = 62;
  for (let s = 0; s <= len; s++) {
    const x = Math.round(mx + Math.cos(ang) * s * -0.35 - s * 0.12);
    const y = Math.round(my - s);
    rig.set(x, y, WRECK[2]);
    rig.set(x + 1, y, WRECK[4]);
    if (s === len) rig.set(x, y - 1, WRECK[1]);
  }
  void ang;
  const at = (s: number) => ({ x: Math.round(mx - s * 0.47), y: Math.round(my - s) });
  // 부러진 끝 (들쭉날쭉)
  const tip = at(len);
  rig.set(tip.x - 1, tip.y, WRECK[3]);
  rig.set(tip.x + 1, tip.y - 1, WRECK[2]);
  // 활대 (기울어진)
  const yard = at(44);
  for (let k = -18; k <= 16; k++) {
    const x = yard.x + k;
    const y = yard.y + Math.round(k * 0.28);
    rig.set(x, y, WRECK[1]);
    rig.set(x, y + 1, WRECK[4]);
  }
  // 찢어진 돛 (바랜 천 — 활대에 매달려 아래로, 끝이 들쭉날쭉)
  const cloth = hexes(["#f2ead6", "#e2d6bc", "#c8b896", "#a8987a"]);
  for (let k = -15; k <= 12; k++) {
    const x = yard.x + k;
    const y0 = yard.y + Math.round(k * 0.28) + 2;
    const torn = k < -9 ? 6 : k > 6 ? 9 : 15 + Math.round(Math.sin(k * 0.9) * 3);
    const len2 = Math.max(2, torn - Math.floor(hash2(k, 0, 866) * 4));
    for (let j = 0; j < len2; j++) {
      const sway = Math.round(Math.sin((j / 5) + k * 0.2) * 1);
      if (hash2(k, j, 867) < 0.06) continue; // 작은 구멍
      rig.set(x + sway, y0 + j, pick(cloth, clamp01(0.15 + j / 22 + (k > 0 ? 0.25 : 0)), x, y0 + j));
    }
  }
  // 늘어진 밧줄 (돛대 → 뱃머리)
  const rp = at(30);
  for (let s = 0; s <= 40; s++) {
    const t = s / 40;
    const x = Math.round(rp.x + (x1 - 4 - rp.x) * t);
    const y = Math.round(rp.y + (deckY(x1 - 4) - 3 - rp.y) * t + Math.sin(t * Math.PI) * 6);
    rig.set(x, y, 0x5a4a38);
  }
  // 망대 (부러진 돛대 위 작은 통)
  const nest = at(54);
  rig.rect(nest.x - 3, nest.y, 7, 3, WRECK[2]);
  rig.hline(nest.x - 3, nest.x + 3, nest.y, WRECK[0]);
  if (snowy) snowCap(rig, () => true, 1);
  stamp(g, rig, 0.42);
  // 돛대 위 갈매기 하나 · 물 닿는 곳 물거품
  perchedGull(g, tip.x, tip.y - 1, true);
  for (let x = 10; x < W - 10; x++) {
    const y = wl + 2 + Math.round(Math.sin(x * 0.3) * 0.7);
    const inHull = (hull.get(x, wl) & 255) > 0;
    if ((inHull ? hash2(x, 7, 868) < 0.85 : hash2(x, 8, 868) < 0.25) && y < H) g.set(x, y, snowy ? ICE.hi : FOAM, inHull ? 230 : 140);
  }
  // 떠다니는 판자 조각 둘
  for (const [x, y, l] of [
    [14, wl + 8, 7],
    [W - 30, wl + 12, 5],
  ] as const) {
    g.hline(x, x + l, y, WRECK[1]);
    g.hline(x, x + l, y + 1, WRECK[4]);
  }
  return g;
}

// ── 안 막는 것: 산호 여울 · 깊은 물 ──

/** 때(노을·밤)에 맞춰 물속 색을 물빛 쪽으로 (밤엔 거의 물빛) */
function underTint(c: Color, hour: OpenSeaHour, concept: MapConcept, night = 0.62): Color {
  const ramp = openSeaRamp(hour, concept);
  const k = hour === "night" ? night : hour === "dusk" ? 0.4 : snowyOf(concept) ? 0.18 : 0;
  return k ? mix(c, ramp[3], k) : c;
}

/** 산호 여울 크기 */
export const REEF_SIZE = { w: 200, h: 104 } as const;

/**
 * 산호 여울 (얕은 물 — 배는 지나갈 수 있어요). 옥빛으로 밝아진 물 + 물결 무늬 모래 + 산호 덩이(분홍·주황·보라·노랑) + 바위.
 * 물속이라 반투명. v 0/1. 원점 가운데
 */
export function reefArt(v: number, hour: OpenSeaHour = "day", concept: MapConcept = "default"): Grid {
  const { w: W, h: H } = REEF_SIZE;
  const g = new Grid(W, H);
  const salt = 870 + v * 7;
  const cx = W / 2;
  const cy = H / 2;
  const T = (c: Color) => underTint(c, hour, concept);
  const lagoon = [T(0xb8f0e4), T(0x8edcd6), T(0x6cc6cc)];
  const field = (x: number, y: number) => {
    const dx = (x - cx) / (W * 0.48);
    const dy = (y - cy) / (H * 0.46);
    return Math.sqrt(dx * dx + dy * dy) + (vnoise(x, y, 18, salt) - 0.5) * 0.55 + (vnoise(x, y, 6, salt + 1) - 0.5) * 0.12;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = field(x, y);
      if (d > 1) continue;
      const k = clamp01(d);
      if (k > 0.55 && (k - 0.55) / 0.45 > bayer(x, y)) continue;
      // 모래 물결 줄 (밝은 줄)
      const ripple = Math.sin(x * 0.45 + Math.sin(y * 0.2) * 2 + y * 0.12) > 0.9 && k < 0.5;
      const c = ripple ? mix(lagoon[0], 0xffffff, 0.12) : lagoon[Math.min(2, Math.floor(k * 3))];
      g.set(x, y, c, Math.round((hour === "night" ? 110 : 160) - k * 70));
    }
  // 산호 덩이: 몇 무리로 모여 자라요 (물속이라 테 대신 아래쪽 한 단계 짙게, 색은 물빛 쪽으로 조금 바램)
  const corals = [hexes(["#f6b4bc", "#e48c9c", "#c06c80"]), hexes(["#f8cca2", "#e8a676", "#c88458"]), hexes(["#d4c2ec", "#b49ad8", "#8e76b6"]), hexes(["#f4e6a4", "#e0c872", "#b89e52"]), hexes(["#b6e4c2", "#88c8a0", "#62a47e"])];
  const r = rng(salt);
  const groups = 4 + Math.floor(r() * 2);
  for (let gi = 0; gi < groups; gi++) {
    const ga = r() * Math.PI * 2;
    const gr = Math.sqrt(r()) * 0.55;
    const gx = cx + Math.cos(ga) * gr * W * 0.46;
    const gy = cy + Math.sin(ga) * gr * H * 0.42;
    const pal = [Math.floor(r() * corals.length), Math.floor(r() * corals.length)];
    const n = 3 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const px = gx + (r() - 0.5) * 22;
      const py = gy + (r() - 0.5) * 10;
      if (field(px, py) > 0.78) continue;
      const ramp = corals[pal[i % 2]].map((c) => T(mix(c, lagoon[1], 0.22)));
      const R = 2 + r() * 3.6;
      const branchy = r() < 0.45;
      for (let y = Math.floor(py - R); y <= Math.ceil(py + R * 0.7); y++)
        for (let x = Math.floor(px - R); x <= Math.ceil(px + R); x++) {
          const dx = (x + 0.5 - px) / R;
          const dy = (y + 0.5 - py) / (R * 0.7);
          let d = dx * dx + dy * dy;
          if (branchy) d += (hash2(x, y, salt + i + gi * 9) - 0.5) * 0.9;
          if (d > 1) continue;
          const shade = dy > 0.35 ? 2 : dx < -0.2 && dy < 0 ? 0 : 1;
          g.set(x, y, ramp[shade], hour === "night" ? 140 : 200);
        }
    }
  }
  // 바위 몇 개 (물속 회청색)
  for (let i = 0; i < 5; i++) {
    const px = cx + (r() - 0.5) * W * 0.6;
    const py = cy + (r() - 0.5) * H * 0.5;
    if (field(px, py) > 0.7) continue;
    const R = 3 + r() * 3;
    for (let y = Math.floor(py - R * 0.7); y <= Math.ceil(py + R * 0.5); y++)
      for (let x = Math.floor(px - R); x <= Math.ceil(px + R); x++) {
        const dx = (x + 0.5 - px) / R;
        const dy = (y + 0.5 - py) / (R * 0.7);
        if (dx * dx + dy * dy > 1) continue;
        g.set(x, y, T(dy < -0.2 ? 0x9ab8c0 : 0x6e8e9c), 200);
      }
  }
  // 작은 열대어 몇 마리 (노랑·파랑 점 둘)
  for (let i = 0; i < 6; i++) {
    const px = Math.round(cx + (r() - 0.5) * W * 0.5);
    const py = Math.round(cy + (r() - 0.5) * H * 0.4);
    const c = T(i % 2 ? 0xffe060 : 0x60c8ff);
    g.set(px, py, c, 230);
    g.set(px + 1, py, c, 230);
    g.set(px - 1, py, T(0x2a4a6a), 160);
  }
  return g;
}

/** 깊은 물 크기 */
export const DEEP_SIZE = { w: 560, h: 340 } as const;

/** 깊은 물 (아주 큰 짙은 얼룩 — 물빛이 한 단계 짙어지는 곳). 가장자리는 순서 디더로 성기게. 원점 가운데 */
export function deepWaterArt(v: number, hour: OpenSeaHour = "day"): Grid {
  const { w: W, h: H } = DEEP_SIZE;
  const g = new Grid(W, H);
  const c = hour === "dusk" ? 0x241c4c : hour === "night" ? 0x050a18 : 0x0a2450;
  const salt = 880 + v * 5;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = Math.sqrt(dx * dx + dy * dy) + (vnoise(x, y, 60, salt) - 0.5) * 0.7 + (vnoise(x, y, 18, salt + 1) - 0.5) * 0.18;
      if (d >= 1) continue;
      const a = clamp01((1 - d) / 0.55); // 0 가장자리 → 1 안쪽
      const lv = a * 3;
      const level = Math.floor(lv) + (lv - Math.floor(lv) > bayer(x, y) ? 1 : 0);
      if (level <= 0) continue;
      g.set(x, y, c, Math.min(3, level) * (hour === "night" ? 14 : 16));
    }
  return g;
}

// ── 떠다니는 것 ──

/** 떠다니는 것 갈래: 0 해초 덩어리 · 1 나무 상자 · 2 통나무 · 3 유리병(편지) · 4 야자열매 둘 */
export const FLOTSAM_KINDS = 5;
/** 떠다니는 것 (물에 반쯤 잠김 — 물 닿는 줄 아래는 물빛으로 흐리게). 원점 가운데 아래 */
export function flotsamArt(k: number, concept: MapConcept = "default"): Grid {
  const snowy = snowyOf(concept);
  const kind = k % FLOTSAM_KINDS;
  const sizes = [
    [30, 12],
    [16, 16],
    [30, 10],
    [12, 8],
    [12, 8],
  ];
  const [W, H] = sizes[kind];
  const g = new Grid(W, H);
  const part = new Grid(W, H);
  const wl = H - 3;
  if (kind === 0) {
    // 해초 덩어리: 갈색·올리브 가닥이 엉킨 둥근 뗏목 + 공기주머니
    const r = rng(901);
    for (let i = 0; i < 14; i++) {
      const x0 = 3 + r() * (W - 8);
      const y0 = 3 + r() * (H - 7);
      const len = 5 + r() * 9;
      const a = (r() - 0.5) * 0.8 + (r() < 0.5 ? 0 : Math.PI);
      for (let s = 0; s < len; s++) {
        const x = Math.round(x0 + Math.cos(a) * s);
        const y = Math.round(y0 + Math.sin(a) * s * 0.5 + Math.sin(s * 0.8) * 0.8);
        if (x < 1 || x >= W - 1 || y < 1 || y >= wl) continue;
        part.set(x, y, [0x8a9a48, 0x6e7e3a, 0x9a8648, 0x5e6a30][i % 4]);
      }
    }
    for (let i = 0; i < 6; i++) part.set(Math.round(4 + r() * (W - 8)), Math.round(3 + r() * (wl - 4)), 0xc8b860);
    toneOutline(part, 0.3);
  } else if (kind === 1) {
    // 나무 상자 (3/4 위에서: 윗면 + 앞면 반쯤)
    for (let y = 2; y < 7; y++) for (let x = 2; x < 14; x++) part.set(x, y, (y === 4 ? RAMP.wood[3] : RAMP.wood[x < 4 ? 0 : 1]) as Color);
    for (let y = 7; y < wl + 1; y++) for (let x = 2; x < 14; x++) part.set(x, y, x === 2 || x === 13 || y === 9 ? RAMP.wood[4] : RAMP.wood[2]);
    part.hline(2, 13, 7, RAMP.wood[3]);
    part.set(4, 3, 0x6a5040);
    part.set(11, 5, 0x6a5040);
    if (snowy) for (let x = 3; x < 13; x++) part.set(x, 2 + (x % 3 === 0 ? 1 : 0), SNOW.hi);
    toneOutline(part, 0.42);
  } else if (kind === 2) {
    // 통나무 (나무껍질 + 둥근 단면)
    for (let x = 3; x < W - 4; x++)
      for (let y = 3; y <= 7; y++) part.set(x, y, y === 3 ? RAMP.trunk[0] : y === 7 ? RAMP.trunk[2] : (x + y) % 4 === 0 ? RAMP.trunk[2] : RAMP.trunk[1]);
    part.ellipse(W - 4.5, 5.5, 2, 2.6, 0xe8c898);
    part.set(W - 5, 5, 0xc89a68);
    part.set(8, 3, 0x6a8a3a); // 잔가지 잎
    part.set(9, 2, 0x88a848);
    if (snowy) part.hline(4, W - 6, 3, SNOW.hi);
    toneOutline(part, 0.42);
  } else if (kind === 3) {
    // 유리병 (코르크 · 안에 돌돌 만 편지)
    part.ellipse(5.5, 4.5, 4, 2.2, 0x9ad8c8, 230);
    part.rect(9, 3, 2, 2, 0x9ad8c8, 230);
    part.set(11, 3, 0xb08050);
    part.set(11, 4, 0xb08050);
    part.hline(3, 7, 4, 0xf4ead0);
    part.set(3, 3, 0xe0ffff);
    part.set(4, 3, 0xe0ffff);
    toneOutline(part, 0.3);
  } else {
    // 야자열매 둘
    part.ellipse(4, 4.5, 3, 2.6, 0x8a5a32);
    part.ellipse(8.5, 5, 2.6, 2.2, 0x7a4e2a);
    part.set(3, 3, 0xb08050);
    part.set(8, 4, 0xa07048);
    if (snowy) part.hline(3, 5, 2, SNOW.hi);
    toneOutline(part, 0.42);
  }
  over(g, part, 0, 0);
  // 물에 잠긴 아랫부분은 물빛으로 흐리게 + 물 닿는 줄 흰 거품
  for (let y = wl; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = g.get(x, y);
      if (v & 255) g.set(x, y, mix(v >>> 8, 0x3f7fb0, 0.55), 160);
    }
  for (let x = 0; x < W; x++) {
    let hit = false;
    for (let y = 0; y < H; y++) if ((part.get(x, y) & 255) > 0) hit = true;
    if (hit && hash2(x, 1, 902 + kind) < 0.7) g.set(x, wl, snowy ? ICE.hi : FOAM, 210);
  }
  return g;
}

// ── 크리스마스 장식 부표 ──

/** 크리스마스 장식 부표 (빨강·하양 부표 위 작은 트리 + 별 + 전구). 원점 가운데 아래. bulbs = 밤에 장면이 얹는 불빛 자리 */
export function xmasBuoyArt(): { grid: Grid; bulbs: { x: number; y: number; c: Color }[]; star: { x: number; y: number } } {
  const W = 28;
  const H = 46;
  const g = new Grid(W, H);
  const part = new Grid(W, H);
  const cx = 14;
  const wl = H - 6;
  // 부표 몸통 (둥근 통, 빨강 · 하양 띠)
  for (let y = wl - 12; y <= wl + 1; y++) {
    const k = (y - (wl - 12)) / 13;
    const half = 6 + Math.round(Math.sin(k * Math.PI) * 2);
    for (let x = cx - half; x <= cx + half; x++) {
      const u = (x - cx) / half;
      const band = y >= wl - 7 && y <= wl - 5;
      const base = band ? 0xf6f2ea : 0xd84a42;
      part.set(x, y, u < -0.5 ? mix(base, 0xffffff, 0.25) : u > 0.5 ? mix(base, 0x3a1a1a, 0.25) : base);
    }
  }
  // 트리 (원뿔 세 층)
  const greens = [0x6ab87a, 0x4e9a64, 0x3a7a50];
  for (let layer = 0; layer < 3; layer++) {
    const top = wl - 31 + layer * 6;
    const hgt = 9;
    for (let k = 0; k < hgt; k++) {
      const half = Math.round(1 + k * (0.7 + layer * 0.12));
      for (let x = cx - half; x <= cx + half; x++) part.set(x, top + k, greens[x < cx - half / 3 ? 0 : x > cx + half / 3 ? 2 : 1]);
    }
    // 가지 끝 눈
    part.hline(cx - Math.round(1 + 8 * (0.7 + layer * 0.12)), cx - 2, top + 8, SNOW.hi);
  }
  part.rect(cx - 1, wl - 13, 3, 2, 0x8a5a3a);
  // 별
  const star = { x: cx, y: wl - 33 };
  part.set(star.x, star.y, 0xffe36a);
  part.set(star.x - 1, star.y + 1, 0xffe36a);
  part.set(star.x + 1, star.y + 1, 0xffe36a);
  part.set(star.x, star.y + 1, 0xfff6c0);
  part.set(star.x, star.y - 1, 0xffd040);
  toneOutline(part, 0.42);
  over(g, part, 0, 0);
  // 전구 (트리 둘레)
  const bulbs: { x: number; y: number; c: Color }[] = [];
  const spots = [
    [-3, -27],
    [2, -24],
    [-5, -20],
    [4, -18],
    [-1, -15],
    [-7, -14],
    [6, -13],
    [-3, -9],
  ];
  for (const [i, [dx, dy]] of spots.entries()) {
    const c = BULB_COLORS[i % BULB_COLORS.length];
    const x = cx + dx;
    const y = wl + dy - 4;
    g.set(x, y, c);
    bulbs.push({ x, y, c });
  }
  // 물 닿는 곳 거품 · 물에 잠긴 아래
  for (let x = cx - 9; x <= cx + 9; x++) if (hash2(x, 2, 911) < 0.8) g.set(x, wl + 2, ICE.hi, 220);
  for (let y = wl + 3; y < H; y++) for (let x = cx - 7; x <= cx + 7; x++) if ((x + y) % 2 === 0) g.set(x, y, 0xa84a4a, 70);
  return { grid: g, bulbs, star };
}

// ── 지나가는 생물 ──

/** 회전된 꼴을 그리기 (각 픽셀을 거꾸로 돌려 모양 함수에 묻는다 — 1배 그대로, 확대·회전 뭉개짐 없이) */
function drawRot(g: Grid, ox: number, oy: number, ang: number, w: number, h: number, fn: (lx: number, ly: number) => Color | null, clip?: (x: number, y: number) => boolean): void {
  const c = Math.cos(-ang);
  const s = Math.sin(-ang);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (clip && !clip(x, y)) continue;
      const dx = x + 0.5 - ox;
      const dy = y + 0.5 - oy;
      const col = fn(dx * c - dy * s, dx * s + dy * c);
      if (col !== null) g.set(x, y, col);
    }
}

/** 물보라 고리 (cx, cy 가운데 납작한 타원) */
function ringInto(g: Grid, cx: number, cy: number, R: number, c: Color, a: number): void {
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(t) * R);
    const y = Math.round(cy + Math.sin(t) * R * 0.32);
    if (hash2(i, Math.round(R), 31) < 0.78) g.set(x, y, c, a);
  }
}

export const DOLPHIN_W = 40;
export const DOLPHIN_H = 34;
export const DOLPHIN_FRAMES = 6;
/**
 * 돌고래 한 번 뛰기 6장 (오른쪽으로 감 — 왼쪽은 장면이 뒤집어요). 물 닿는 줄 = 아래에서 6px.
 * 0 등지느러미가 물을 가름 · 1 솟아오름 · 2 꼭대기 · 3 내려옴 · 4 물에 들어감(물보라) · 5 물보라 고리만
 */
export function dolphinArt(hour: OpenSeaHour = "day"): Grid {
  const W = DOLPHIN_W;
  const H = DOLPHIN_H;
  const g = new Grid(W * DOLPHIN_FRAMES, H);
  const wl = H - 6;
  const dim = (c: Color) => (hour === "night" ? mix(c, 0x24345a, 0.35) : hour === "dusk" ? mix(c, 0x8a5a8a, 0.18) : c);
  const back = dim(0x55728e);
  const mid = dim(0x7896b0);
  const belly = dim(0xe4ecf0);
  const eye = 0x1a2430;
  const foam = hour === "dusk" ? 0xfff0e6 : hour === "night" ? 0xd8e6f6 : 0xf6fcff;
  const L = 13; // 몸 반 길이
  const shape = (lx: number, ly: number): Color | null => {
    const u = (lx + L) / (2 * L); // 0 꼬리 → 1 주둥이
    if (u < -0.08 || u > 1.08) return null;
    // 꼬리지느러미
    if (u < 0.08) {
      const spread = (0.08 - u) * 40;
      return Math.abs(ly) <= spread * 0.55 && Math.abs(ly) >= spread * 0.1 - 0.5 ? back : Math.abs(ly) < 0.9 && u > 0 ? back : null;
    }
    const thick = u > 0.9 ? 1.1 : 3.6 * Math.sin(Math.PI * Math.pow((u - 0.08) / 0.84, 0.75));
    // 등지느러미 (등 위, 뒤로 젖힘)
    if (u > 0.4 && u < 0.58 && ly < -thick && ly > -thick - (0.58 - u) * 30 + (u - 0.4) * 6) return back;
    if (Math.abs(ly + 0.2) > thick) return null;
    if (u > 0.74 && u < 0.79 && ly < -0.2 && ly > -1.6) return eye;
    if (ly < -thick * 0.35) return back;
    if (ly < thick * 0.25) return u > 0.85 ? mid : mid;
    return belly;
  };
  const frame = (f: number, ang: number, cx: number, cy: number, under: boolean) => {
    const sub = new Grid(W, H);
    drawRot(sub, cx, cy, ang, W, H, shape, under ? (_x, y) => y < wl : undefined);
    toneOutline(sub, 0.42);
    over(g, sub, f * W, 0);
  };
  // 0: 등과 지느러미만 물 위
  frame(0, 0, 20, wl + 2.6, true);
  for (let x = 8; x <= 32; x++) if (hash2(x, 0, 921) < 0.6) g.set(x, wl, foam, 220);
  // 1: 솟아오름 (뒤쪽은 아직 물속)
  frame(1, -0.55, 21, wl - 4, true);
  ringInto(g, W + 15, wl + 0.5, 6, foam, 200);
  // 2: 꼭대기
  frame(2, -0.12, 20, wl - 15, false);
  for (const [dx, dy] of [[9, -4], [11, -2], [7, -1]] as const) g.set(W * 2 + dx, wl + dy, foam, 200);
  // 3: 내려옴
  frame(3, 0.42, 20, wl - 12, false);
  // 4: 물에 들어감 (앞쪽은 물속)
  frame(4, 0.75, 20, wl - 1, true);
  for (const [dx, dy] of [[0, -6], [-2, -4], [2, -5], [-4, -2], [4, -2], [1, -2], [-1, -1]] as const) g.set(W * 4 + 26 + dx, wl + dy, foam, 235);
  ringInto(g, W * 4 + 26, wl + 0.5, 6, foam, 210);
  // 5: 물보라 고리만
  ringInto(g, W * 5 + 26, wl + 0.5, 9, foam, 170);
  for (const [dx, dy] of [[0, -2], [-3, -1], [3, -1]] as const) g.set(W * 5 + 26 + dx, wl + dy, foam, 160);
  return g;
}

export const FLYFISH_W = 16;
export const FLYFISH_H = 10;
/** 날치 3장 (0·1 날개 펼침·접힘으로 미끄러짐 · 2 물 닿는 작은 물보라). 오른쪽으로 감 */
export function flyingFishArt(hour: OpenSeaHour = "day"): Grid {
  const W = FLYFISH_W;
  const H = FLYFISH_H;
  const g = new Grid(W * 3, H);
  const dim = (c: Color) => (hour === "night" ? mix(c, 0x24345a, 0.35) : c);
  const body = dim(0x6a8cc0);
  const belly = dim(0xe8f0f8);
  const fin = dim(0xb8d8f4);
  for (let f = 0; f < 2; f++) {
    const sub = new Grid(W, H);
    const cy = 5;
    for (let x = 3; x <= 12; x++) {
      const t = (x - 3) / 9;
      const th = t > 0.85 ? 0 : 1;
      sub.set(x, cy, body);
      if (th) sub.set(x, cy + 1, belly);
    }
    sub.set(13, cy, body);
    sub.set(12, cy - 1, 0x1a2430);
    // 꼬리 (갈라짐)
    sub.set(2, cy - 1, body);
    sub.set(1, cy - 2, body);
    sub.set(2, cy + 1, body);
    sub.set(1, cy + 2, body);
    // 가슴지느러미 (날개)
    if (f === 0) {
      for (let k = 0; k < 5; k++) {
        sub.set(8 - k, cy - 1 - Math.floor(k / 2), fin);
        sub.set(8 - k, cy + 2 + Math.floor(k / 2), fin);
      }
    } else {
      for (let k = 0; k < 4; k++) sub.set(8 - k, cy - 1, fin);
    }
    toneOutline(sub, 0.35);
    over(g, sub, f * W, 0);
  }
  const foam = hour === "dusk" ? 0xfff0e6 : hour === "night" ? 0xd8e6f6 : 0xf6fcff;
  ringInto(g, W * 2 + 8, 7.5, 4, foam, 210);
  g.set(W * 2 + 8, 5, foam, 220);
  g.set(W * 2 + 7, 6, foam, 200);
  g.set(W * 2 + 9, 6, foam, 200);
  return g;
}

export const WHALE_W = 96;
export const WHALE_H = 64;
export const WHALE_FRAMES = 8;
/**
 * 고래 8장 (오른쪽으로 감): 0 등이 물을 가름 · 1 긴 등 + 숨구멍 김 · 2 물 뿜기(높이) · 3 물 뿜기 흩어짐 ·
 * 4 등이 둥글게 굽음 · 5 꼬리 듦 · 6 꼬리 높이(물방울) · 7 꼬리 잠김(물보라). 물 닿는 줄 = 아래에서 10px
 */
export function whaleArt(hour: OpenSeaHour = "day"): Grid {
  const W = WHALE_W;
  const H = WHALE_H;
  const g = new Grid(W * WHALE_FRAMES, H);
  const wl = H - 10;
  const dim = (c: Color) => (hour === "night" ? mix(c, 0x24345a, 0.35) : hour === "dusk" ? mix(c, 0x7a4e7a, 0.2) : c);
  const ramp = [dim(0x7e94ac), dim(0x5e7690), dim(0x465c76), dim(0x34465e)];
  const foam = hour === "dusk" ? 0xfff0e6 : hour === "night" ? 0xd8e6f6 : 0xf6fcff;
  const mist = hour === "dusk" ? 0xffe8e0 : hour === "night" ? 0xc8d8f0 : 0xffffff;
  /** 물 위로 나온 등 (가운데 cx, 길이 len, 높이 hgt) */
  const backHump = (f: number, cx: number, len: number, hgt: number, bowed = 0) => {
    const sub = new Grid(W, H);
    for (let x = Math.floor(cx - len / 2); x <= Math.ceil(cx + len / 2); x++) {
      const u = (x - (cx - len / 2)) / len;
      const top = Math.round(wl - Math.sin(Math.PI * Math.pow(u, 0.9)) * hgt - Math.sin(Math.PI * u) * bowed);
      for (let y = top; y <= wl; y++) {
        const k = (y - top) / Math.max(1, wl - top);
        sub.set(x, y, ramp[Math.min(3, Math.floor(k * 2.5 + (u > 0.7 ? 1 : 0)))]);
      }
      if (u > 0.2 && u < 0.8 && hash2(x, 1, 931 + f) < 0.25) sub.set(x, top + 1, dim(0xa8b8c8)); // 따개비·흠
    }
    // 작은 등지느러미 (뒤쪽)
    const fx = Math.round(cx - len * 0.28);
    const ftop = Math.round(wl - Math.sin(Math.PI * Math.pow(0.22, 0.9)) * hgt - Math.sin(Math.PI * 0.22) * bowed);
    sub.set(fx, ftop - 1, ramp[1]);
    sub.set(fx + 1, ftop - 1, ramp[1]);
    sub.set(fx + 1, ftop - 2, ramp[1]);
    toneOutline(sub, 0.42);
    over(g, sub, f * W, 0);
    // 등 둘레 물거품
    for (let x = Math.floor(cx - len / 2 - 4); x <= Math.ceil(cx + len / 2 + 4); x++) if (hash2(x, f, 932) < 0.75) g.set(f * W + x, wl + 1, foam, 220);
    for (let x = Math.floor(cx - len / 2 - 8); x <= Math.ceil(cx + len / 2 + 2); x++) if (hash2(x, f, 933) < 0.25) g.set(f * W + x, wl + 3, foam, 140);
  };
  /** 물 뿜기 (숨구멍 x, 높이 hgt, 퍼짐) — 위로 V자로 퍼지는 물안개 */
  const spout = (f: number, x0: number, top: number, hgt: number, spread: number, a: number) => {
    const r = rng(940 + f);
    for (let i = 0; i < 160; i++) {
      const t = r();
      const side = r() < 0.5 ? -1 : 1;
      const y = Math.round(top - t * hgt);
      const x = Math.round(x0 + side * (t * t * spread + r() * 1.5));
      g.set(f * W + x, y, mist, Math.round(a * (1 - t * 0.5)));
    }
    // 꼭대기 물방울 송이
    for (let i = 0; i < 22; i++) {
      const ang = r() * Math.PI;
      const R = spread * (0.6 + r() * 0.6);
      g.set(f * W + Math.round(x0 + Math.cos(ang) * R), Math.round(top - hgt - Math.sin(ang) * R * 0.5 + r() * 3), mist, Math.round(a * 0.8));
    }
  };
  const cx = 48;
  backHump(0, cx, 30, 3);
  backHump(1, cx, 52, 6);
  for (const [dx, dy] of [[0, -1], [1, -2], [-1, -2]] as const) g.set(W + cx + 14 + dx, wl - 7 + dy, mist, 200);
  backHump(2, cx, 56, 7);
  spout(2, cx + 14, wl - 7, 30, 8, 230);
  backHump(3, cx, 54, 6);
  spout(3, cx + 14, wl - 9, 32, 12, 120);
  backHump(4, cx - 4, 40, 6, 6);
  // 5~7: 꼬리 (물 위로 솟은 꼬리지느러미 — 가운데 대, 양쪽 날개)
  const tail = (f: number, rise: number, drip: boolean) => {
    const sub = new Grid(W, H);
    const tx = cx - 6;
    const top = wl - rise;
    for (let y = top + 8; y <= wl; y++) {
      const half = 2 + Math.round((wl - y) * 0.05);
      for (let x = tx - half; x <= tx + half; x++) sub.set(x, y, ramp[x < tx ? 1 : 2]);
    }
    for (let k = 0; k <= 16; k++) {
      // 양쪽 날개 (끝이 위로 휨)
      const y = Math.round(top + 8 - k * 0.35 - (k > 11 ? (k - 11) * 0.5 : 0));
      for (let j = 0; j < Math.max(1, 5 - Math.floor(k / 4)); j++) {
        sub.set(tx - 1 - k, y + j, ramp[j === 0 ? 0 : 1]);
        sub.set(tx + 1 + k, y + j, ramp[j === 0 ? 1 : 2]);
      }
    }
    sub.set(tx, top + 8, ramp[3]);
    sub.set(tx, top + 9, ramp[3]);
    toneOutline(sub, 0.42);
    over(g, sub, f * W, 0);
    for (let x = tx - 10; x <= tx + 10; x++) if (hash2(x, f, 934) < 0.8) g.set(f * W + x, wl + 1, foam, 230);
    if (drip) {
      const r = rng(950 + f);
      for (let i = 0; i < 14; i++) g.set(f * W + Math.round(tx - 16 + r() * 32), Math.round(top + 10 + r() * (rise - 8)), foam, 200);
    }
  };
  tail(5, 16, false);
  tail(6, 26, true);
  tail(7, 9, true);
  ringInto(g, 7 * W + cx - 6, wl + 1.5, 16, foam, 200);
  return g;
}

export const WHALESHARK_W = 132;
export const WHALESHARK_H = 52;
/**
 * 고래상어 대표님 (물속 — 위에서 비쳐 보이는 커다란 그림자): 넓적한 머리 · 하얀 점무늬 · 줄무늬 · 그리고 빨간 넥타이.
 * 2장 (꼬리 흔들기). 오른쪽으로 감. 물속이라 반투명 + 물빛 섞기
 */
export function whaleSharkArt(hour: OpenSeaHour = "day", concept: MapConcept = "default"): Grid {
  const W = WHALESHARK_W;
  const H = WHALESHARK_H;
  const g = new Grid(W * 2, H);
  // 밤엔 달빛에 비친 실루엣이 보이게 물빛을 덜 섞어요 (둘레엔 장면이 야광 플랑크톤을 뿌려요)
  const T = (c: Color) => underTint(c, hour, concept, 0.25);
  const body = T(0x2c4a6e);
  const dark = T(0x203a5a);
  const spot = T(0xc8e0f0);
  const tie = T(0xe04848);
  const tieDark = T(0xa83434);
  const A = hour === "night" ? 170 : 150;
  for (let f = 0; f < 2; f++) {
    const sway = f === 0 ? 1 : -1;
    const cy = H / 2;
    // 몸 (머리 x=110 → 꼬리 x=14): 위에서 본 몸통 폭
    const halfAt = (x: number) => {
      const u = (x - 14) / 100; // 0 꼬리 → 1 머리
      if (u < 0 || u > 1.02) return 0;
      if (u > 0.92) return 11 * Math.sqrt(Math.max(0, 1 - ((u - 0.92) / 0.1) ** 2)) + 2; // 넓적한 머리 끝
      return 2 + 11 * Math.pow(u / 0.92, 0.7);
    };
    const mid = (x: number) => cy + Math.sin(((x - 14) / 100) * Math.PI * 1.2 + f * 1.4) * (1 - (x - 14) / 100) * 3 * sway;
    for (let x = 10; x < W - 4; x++) {
      const half = halfAt(x);
      if (half <= 0) continue;
      const m = mid(x);
      for (let y = Math.floor(m - half); y <= Math.ceil(m + half); y++) {
        const v = (y + 0.5 - m) / half;
        if (Math.abs(v) > 1) continue;
        g.set(f * W + x, y, Math.abs(v) > 0.78 ? dark : body, A);
      }
    }
    // 가슴지느러미 (양옆 — 뒤로 젖힘)
    for (const side of [-1, 1]) {
      for (let k = 0; k < 16; k++) {
        const x = 82 - k;
        const m = mid(x);
        const reach = halfAt(x) + Math.min(k, 16 - k) * 0.9;
        for (let j = Math.round(halfAt(x)); j <= reach; j++) g.set(f * W + x, Math.round(m + side * j), dark, A);
      }
    }
    // 꼬리지느러미 (세로로 선 꼬리 — 위에서 보면 가는 초승달)
    for (let k = -9; k <= 9; k++) {
      const x = 12 - Math.round(Math.abs(k) * 0.5) + sway;
      g.set(f * W + x, Math.round(mid(14) + k), dark, A);
      g.set(f * W + x + 1, Math.round(mid(14) + k), dark, A);
    }
    // 점무늬 (머리 쪽은 촘촘, 몸은 격자) + 등 줄무늬
    for (let x = 22; x < 112; x += 4)
      for (let k = -2; k <= 2; k++) {
        const half = halfAt(x);
        const y = Math.round(mid(x) + k * half * 0.32 + ((x / 4) % 2 ? 1 : -1));
        if (Math.abs(k) * 0.32 > 0.85 || hash2(x, k, 961) < 0.25) continue;
        g.set(f * W + x, y, spot, A + 40);
      }
    for (const k of [-0.5, 0.5]) for (let x = 30; x < 96; x++) if (x % 3 !== 0) g.set(f * W + x, Math.round(mid(x) + k * halfAt(x)), T(0x3e5e84), A);
    // 넥타이 (머리 뒤 목에 매듭 → 등을 따라 뒤로, 넓어지다 끝은 뾰족 · 금색 사선 줄)
    const kx = 101;
    const ky = Math.round(mid(kx));
    g.rect(f * W + kx - 1, ky - 1, 3, 3, tie, 240);
    g.set(f * W + kx + 1, ky - 1, tieDark, 240);
    g.set(f * W + kx + 1, ky + 1, tieDark, 240);
    for (let k = 1; k <= 22; k++) {
      const x = kx - 1 - k;
      const y = Math.round(mid(x));
      const half = k <= 2 ? 0 : k <= 19 ? Math.min(3, 1 + Math.floor((k - 3) / 5)) : 22 - k;
      for (let j = -half; j <= half; j++) g.set(f * W + x, y + j, j === half && half > 0 ? tieDark : (x + j + 40) % 5 === 0 && k > 3 && k < 20 ? T(0xf2c64a) : tie, 240);
    }
    // 입 (넓적한 머리 끝 — 짙은 줄)
    for (let y = -6; y <= 6; y++) g.set(f * W + 112 - Math.round(Math.abs(y) * 0.2), Math.round(mid(112)) + y, T(0x14263e), A + 20);
  }
  return g;
}

/** 야광 플랑크톤 점 (밤 — ADD로 얹어요). 0 점 · 1 작은 빛 · 2 십자 빛 */
export function planktonArt(v: number): Grid {
  const g = new Grid(5, 5);
  const core = 0xb8fbff;
  const glow = 0x3ad6f0;
  if (v % 3 === 0) {
    g.set(2, 2, core, 230);
  } else if (v % 3 === 1) {
    g.set(2, 2, core);
    for (const [x, y] of [[1, 2], [3, 2], [2, 1], [2, 3]] as const) g.set(x, y, glow, 150);
  } else {
    g.set(2, 2, 0xffffff);
    for (const [x, y] of [[1, 2], [3, 2], [2, 1], [2, 3]] as const) g.set(x, y, core, 200);
    for (const [x, y] of [[0, 2], [4, 2], [2, 0], [2, 4]] as const) g.set(x, y, glow, 110);
  }
  return g;
}

/** 빗방울 고리 3장 (작음 → 큼, 옅어짐). 한 장 15×7, 원점 가운데 */
export const RAIN_RING_W = 15;
export function rainRingArt(hour: OpenSeaHour = "day"): Grid {
  const W = RAIN_RING_W;
  const g = new Grid(W * 3, 7);
  const c = hour === "night" ? 0xa8c0e0 : hour === "dusk" ? 0xf0d0d8 : 0xd8eef8;
  for (let f = 0; f < 3; f++) {
    const rx = 2.5 + f * 2.2;
    const ry = rx * 0.42;
    // 테두리만 (안은 비움): 타원 안쪽 경계 칸
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < W; x++) {
        const d = ((x + 0.5 - 7.5) / rx) ** 2 + ((y + 0.5 - 3.5) / ry) ** 2;
        const din = ((x + 0.5 - 7.5) / (rx - 1)) ** 2 + ((y + 0.5 - 3.5) / Math.max(0.6, ry - 0.8)) ** 2;
        if (d <= 1 && din > 1) g.set(f * W + x, y, c, 200 - f * 55);
      }
    if (f === 0) g.set(f * W + 7, 1, c, 220); // 튀는 물방울
  }
  return g;
}

/** 등대 빛줄기 (밤 — 등불에서 뻗는 쐐기, 끝으로 갈수록 옅게, 순서 디더). 원점 = 왼쪽 가운데(등불) */
export function beamArt(len = 220, spread = 26): Grid {
  const H = spread * 2 + 1;
  const g = new Grid(len, H);
  for (let x = 0; x < len; x++) {
    const t = x / len;
    const half = 1.5 + t * spread;
    for (let y = 0; y < H; y++) {
      const v = Math.abs(y - spread) / half;
      if (v > 1) continue;
      const a = (1 - t) * (1 - v * v);
      const lv = a * 4;
      const level = Math.floor(lv) + (lv - Math.floor(lv) > bayer(x, y) ? 1 : 0);
      if (level <= 0) continue;
      g.set(x, y, 0xfff2c0, Math.min(4, level) * 22);
    }
  }
  return g;
}
