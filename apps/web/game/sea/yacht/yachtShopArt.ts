// 12/9 달물결 마리나 「선박용품점」 물건 그림 (시안 단계 — 장면·상점에는 아직 연결하지 않았다). 이름·값은 lib/yacht/shopCatalog.ts (id가 같다).
// 요트 그림(yachtArt.ts)은 읽기만 한다: 선체 염색 자리(마스크)·불빛 자리는 yachtArt를 다시 그려 비교해서 찾는다.
//
// 모두 맵 1배 도트 (정수 배 확대 없음). 테는 가장 어두운 이웃 색을 더 어둡게 (yachtArt toneOutline과 같은 테).
// 가구 (yachtShopFurniture):
//  - 원점(ax, ay) = 차지 칸 가운데 아랫줄 (발 자리). 1칸 = 갑판 가구 칸 12×6, 2칸 = 붙은 두 칸 (foot로 가로 24×6 · 세로 12×14).
//  - dir 0 앞 · 1 왼쪽 · 2 뒤 · 3 오른쪽 (오른쪽 = 왼쪽 그림 좌우 뒤집기). 1방향 가구는 dir을 무시한다.
//  - 그림 칸 왼쪽·오른쪽 끝 열과 맨 윗줄은 테 자리로 비운다 (잘림 없음 — 시안 스크립트가 모든 가구×방향×판을 검사).
//  - 판(concept): winter = 윗면에 눈 · christmas = 눈 + 가구마다 작은 장식(리본·전구). 밤 불빛은 lights (가구 그림 좌표).
//  - 천 부분(dye)은 바탕 색 하나 → 명암 4단계(cloth). 나무·쇠·장식은 고정 (장식은 천과 다른 계열).
//  - 낚시 자리(단풍나무 발판·남색 테·밧줄 원·빨강 끝 낚싯대)와 헷갈리지 않게 가구엔 그 조합을 쓰지 않는다.
// 깃발 (yachtFlagArt): 3장면 펄럭임, 원점 = 깃대 아래 끝 (마스트 꼭대기에 꽂는다). 글자 없음 (서쪽 칸은 배를 뒤집어 그린다).
// 선체 무늬 (yachtDecal): yachtHullMask(선체 염색 픽셀 + 명암 단계)에 무늬를 칠한 덮개 층 두 장 (hull 위 · front 위). 무늬 색은 선체와 자동 대비.
// 이름판 (yachtPlateArt): 판 그림만 — 배 이름 글자는 게임 글자로 얹는다 (뒤집히지 않게).
// 조명 (yachtLightTheme): yachtArt의 lights·lit를 항해등·갑판 조명·수중등 색으로 바꾼 사본.
// 엔진 물살 (yachtWakeArt): 고물 뒤 물자국 2장면, 원점 = 오른쪽 끝 가운데 (고물 물높이).

import type { MapConcept } from "@/lib/mapConcept";
import { Grid, mix, type Color } from "../../sprites/pixel";
import { cloth, yachtArt, type YachtArt, type YachtDesign, type YachtLight, type YachtTier } from "./yachtArt";

type Tone = readonly [Color, Color, Color, Color];

// ── 색 도구 ──
function lum(c: Color): number {
  return (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15) / 255;
}
function near(a: Color, b: Color, d0 = 72): boolean {
  const d = (s: number) => ((a >> s) & 255) - ((b >> s) & 255);
  return Math.hypot(d(16) * 0.9, d(8) * 1.1, d(0) * 0.7) < d0;
}
const hash = (x: number, y: number, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function blend(g: Grid, x: number, y: number, c: Color, a: number): void {
  x |= 0;
  y |= 0;
  const v = g.get(x, y);
  const va = v & 255;
  if (!va) return g.set(x, y, c, a);
  const na = Math.min(255, Math.round(va + a * (1 - va / 255)));
  g.set(x, y, mix(v >>> 8, c, a / 255), na);
}
/** 여백을 두른 그림 칸: 그리는 좌표는 그대로, 실제 칸은 사방 m px 더 크다 (테·눈·연기가 칸 끝에 잘리지 않게) */
class PadGrid extends Grid {
  constructor(
    w: number,
    h: number,
    readonly m: number,
  ) {
    super(w + m * 2, h + m * 2);
  }
  set(x: number, y: number, c: Color, a = 255): void {
    super.set(x + this.m, y + this.m, c, a);
  }
  get(x: number, y: number): number {
    return super.get(x + this.m, y + this.m);
  }
}
/** 여백 칸을 평범한 칸으로 (좌표 = 실제 칸 좌표) */
function plain(g: Grid): Grid {
  const o = new Grid(g.w, g.h);
  o.px.set(g.px);
  return o;
}
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color, a = 255): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    if (a >= 255) g.set(x, y, c);
    else blend(g, x, y, c, a);
  }
}
/** 바깥 테 — 가장 어두운 이웃 색을 더 어둡게 (yachtArt와 같은 테) */
function toneOutline(g: Grid, k = 0.45): void {
  const src = g.px.slice();
  const W = g.w;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < W; x++) {
      if ((src[y * W + x] & 255) !== 0) continue;
      let best = -1;
      let bl = 9;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= g.h) continue;
        const v = src[ny * W + nx];
        if ((v & 255) < 200) continue;
        const l = lum(v >>> 8);
        if (l < bl) {
          bl = l;
          best = v >>> 8;
        }
      }
      if (best >= 0) g.px[y * W + x] = ((mix(mix(best, 0, k), 0x16121a, 0.3) << 8) | 254) >>> 0;
    }
}
/** 빈 칸에만 옅은 그림자 줄 (발밑) */
function shadow(g: Grid, x0: number, x1: number, y: number, a = 60): void {
  for (let x = x0; x <= x1; x++) if (!g.filled(x, y)) g.set(x, y, 0x10141e, a);
}
/** 밝은 쪽 → 어두운 쪽 4단계 */
const T = (a: Color, b: Color, c: Color, d: Color): Tone => [a, b, c, d];

// ── 고정 색 (천은 dye로 바뀌고, 이 색들은 그대로) ──
const TEAK = T(0xf2cc94, 0xdaad74, 0xb98a56, 0x8a5e36);
const MAHOG = T(0xe4a46a, 0xc47e48, 0x9e5e34, 0x6e3c22);
const STEEL = T(0xf6f8fa, 0xcbd3dc, 0x9aa4b0, 0x66707e);
const BRASS = T(0xfff0a8, 0xf2c45a, 0xc8913a, 0x8a5e26);
const PORC = T(0xffffff, 0xeef1f5, 0xd2d8e2, 0xa8b0c2);
const CREAM = T(0xfffaf0, 0xf4ecda, 0xdcd0b6, 0xb6a88c);
const TERRA = T(0xf6ac7c, 0xdc7c4c, 0xac5630, 0x7a3a22);
const LEAF = T(0xa6e27e, 0x62b04e, 0x35843c, 0x205c2c);
const RED = T(0xff8c78, 0xe8503a, 0xb8362a, 0x84221e);
const IRON = T(0x8c94a0, 0x5c626e, 0x40454e, 0x2a2d34);
const ICEBOX = T(0xbfe8fb, 0x6cb6e2, 0x3f86ba, 0x2a5e8a);
const GLASS = T(0xf2fbff, 0xc4e6f4, 0x92c2da, 0x6a9ab6);
const ROPE = T(0xf4e8c8, 0xd6c296, 0xac946a, 0x7e6a48);
const BAMBOO = T(0xf0dc8a, 0xd4b45a, 0xa8863a, 0x7a5e26);
const PINK = T(0xffc8dc, 0xff96bc, 0xe0688e, 0xb04a6a);
const SNOW = 0xf6fbff;
const SNOW_S = 0xd6e4f2;
const BULB_W = 0xffe28a;
const BULBS = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff] as const;
const FLAME = [0xfffbe0, 0xffe27a, 0xffa23a, 0xe8502a] as const;

// ═══════════════════════ 갑판 가구 ═══════════════════════

export type YachtShopFurnId =
  | "yf_sunbed"
  | "yf_parasol"
  | "yf_bar"
  | "yf_grill"
  | "yf_hammock"
  | "yf_jacuzzi"
  | "yf_sofa"
  | "yf_palm"
  | "yf_hydrangea"
  | "yf_lightpole"
  | "yf_cooler"
  | "yf_rodcase"
  | "yf_lifering"
  | "yf_anchor"
  | "yf_surfrack"
  | "yf_trophy"
  | "yf_trophy_gold"
  | "yf_telescope"
  | "yf_bench"
  | "yf_beanbag"
  | "yf_flamingo"
  | "yf_bell"
  | "yf_globe"
  | "yf_tiki"
  | "yf_mat"
  | "yf_crabpot"
  | "yf_bollard"
  | "yf_phono"
  | "yf_xmastree"
  | "yf_snowman";

export type YfDir = 0 | 1 | 2 | 3;
export type YfOpts = { concept?: MapConcept; dye?: Color; v?: string };
export type YfArt = { g: Grid; ax: number; ay: number; lights: YachtLight[]; foot: { w: number; h: number } };

type Ctx = { F: Tone; v: string; xmas: boolean; snowy: boolean; lights: YachtLight[] };
type View = {
  w: number;
  h: number;
  ax: number;
  ay: number;
  foot: [number, number];
  draw: (g: Grid, c: Ctx) => void;
  /** 테를 두른 뒤 얹는 것 (가는 줄·불꽃·연기 — 테에 묻혀 굵어지지 않게) */
  after?: (g: Grid, c: Ctx) => void;
  /** 크리스마스 장식 (눈 위에 얹는다, 테 전) */
  xmas?: (g: Grid, c: Ctx) => void;
  /** 눈 안 쌓기 */
  noSnow?: boolean;
};
type Def = { dye?: Color; front: View; side?: View; back?: View };

const has = (v: string, k: string) => v.split("-").includes(k);
const pick = (t: Tone, i: number) => t[Math.max(0, Math.min(3, i))];

/** 윗면 눈: 열마다 가장 위 칠한 픽셀을 눈으로, 평평한 곳엔 가끔 한 줄 더 소복이 */
function snowTop(g: Grid, salt: number): void {
  const tops: number[] = [];
  for (let x = 0; x < g.w; x++) {
    let t = -1;
    for (let y = 0; y < g.h; y++)
      if ((g.get(x, y) & 255) >= 200) {
        t = y;
        break;
      }
    tops.push(t);
  }
  for (let x = 0; x < g.w; x++) {
    const t = tops[x];
    if (t < 0) continue;
    const flatL = x > 0 && Math.abs(tops[x - 1] - t) <= 1 && tops[x - 1] >= 0;
    const flatR = x < g.w - 1 && Math.abs(tops[x + 1] - t) <= 1 && tops[x + 1] >= 0;
    if (!flatL && !flatR) continue; // 가는 기둥 끝은 그대로
    g.set(x, t, SNOW);
    if ((g.get(x, t + 1) & 255) >= 200 && hash(x, t, salt) < 0.35) g.set(x, t + 1, SNOW_S);
    if (flatL && flatR && t > 1 && hash(x, t, salt + 9) < 0.3 && !g.filled(x, t - 1)) g.set(x, t - 1, SNOW);
  }
}
/** 작은 빨간 리본 (5×4) */
function bow(g: Grid, x: number, y: number): void {
  g.set(x - 2, y, RED[1]);
  g.set(x - 1, y, RED[0]);
  g.set(x + 1, y, RED[0]);
  g.set(x + 2, y, RED[1]);
  g.set(x - 2, y + 1, RED[2]);
  g.set(x + 2, y + 1, RED[2]);
  g.set(x, y, 0xffd04a);
  g.set(x - 1, y + 2, RED[2]);
  g.set(x + 1, y + 2, RED[2]);
}
/** 전구 줄 (테 뒤에 얹음) — 처진 줄 + 전구 */
function bulbString(g: Grid, c: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number, every: number, multi: boolean, wire = 0x4a3a2a): void {
  const n = Math.max(1, Math.abs(x1 - x0));
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag);
    g.set(x, y, wire);
    if (i > 0 && i < n && i % every === 0) {
      const col = multi ? BULBS[k % 4] : BULB_W;
      g.set(x, y + 1, col);
      c.lights.push({ x, y: y + 1, c: col, r: 4 });
      k++;
    }
  }
}

// ──────────── 1. 선베드 (2칸, 4방향) ────────────
// 앞(0) = 등받이가 북쪽·발이 남쪽 (세로 두 칸 12×14) · 왼쪽(1) = 발이 왼쪽·등받이 오른쪽 (가로 두 칸 24×6) · 뒤(2) = 등받이가 남쪽
const sunStripe = (F: Tone, k: number, tone: number) => (k % 2 ? pick(F, tone) : pick(CREAM, tone));
const SUNBED: Def = {
  dye: 0x2f74b8,
  front: {
    w: 16,
    h: 26,
    ax: 8,
    ay: 23,
    foot: [12, 14],
    draw(g, { F }) {
      // 등받이 (앞면 — 비스듬히 뒤로 누움)
      for (let y = 3; y <= 9; y++)
        for (let x = 3; x <= 12; x++) g.set(x, y, sunStripe(F, Math.floor((y - 3) / 2), x === 12 ? 2 : y === 3 ? 0 : 1));
      g.hline(3, 12, 2, TEAK[1]);
      g.vline(2, 2, 22, TEAK[2]);
      g.vline(13, 2, 22, TEAK[3]);
      // 베개
      g.rect(5, 7, 6, 3, CREAM[0]);
      g.hline(5, 10, 9, CREAM[2]);
      g.set(5, 7, CREAM[1]);
      g.set(10, 7, CREAM[1]);
      // 앉는 쿠션 윗면 (가로 줄무늬) · 앞면 · 틀 — 등받이 밑 그늘 한 줄
      for (let y = 10; y <= 20; y++)
        for (let x = 3; x <= 12; x++) g.set(x, y, sunStripe(F, Math.floor((y - 10) / 2) + 1, x === 12 ? 1 : 0));
      g.hline(3, 12, 10, F[3]);
      g.set(2, 9, TEAK[1]);
      g.set(13, 9, TEAK[2]);
      g.hline(3, 12, 21, F[2]);
      g.hline(2, 13, 22, TEAK[2]);
      g.set(3, 23, TEAK[3]);
      g.set(12, 23, TEAK[3]);
    },
    after(g) {
      shadow(g, 3, 12, 24);
    },
    xmas(g) {
      bow(g, 8, 1);
    },
  },
  side: {
    w: 28,
    h: 14,
    ax: 14,
    ay: 11,
    foot: [24, 6],
    draw(g, { F }) {
      // 쿠션 윗면 (세로 줄무늬) · 앞면
      for (let x = 2; x <= 20; x++) {
        const k = Math.floor((x - 2) / 2);
        for (let y = 6; y <= 7; y++) g.set(x, y, sunStripe(F, k, 0));
        g.set(x, 8, sunStripe(F, k, 1));
        g.set(x, 9, sunStripe(F, k, 2));
      }
      // 등받이 (오른쪽, 뒤로 기움)
      for (let y = 1; y <= 8; y++) {
        const xs = 19 + Math.floor((8 - y) / 2);
        for (let x = xs; x <= xs + 3; x++) g.set(x, y, sunStripe(F, Math.floor((y - 1) / 2), x === xs + 3 ? 2 : 1));
        g.set(xs + 4, y, TEAK[2]);
      }
      g.hline(22, 26, 1, TEAK[1]);
      // 베개
      g.rect(16, 4, 3, 3, CREAM[0]);
      g.hline(16, 18, 6, CREAM[2]);
      // 틀 · 다리
      g.hline(2, 25, 10, TEAK[2]);
      g.set(2, 10, TEAK[1]);
      g.set(3, 11, TEAK[3]);
      g.set(24, 11, TEAK[3]);
    },
    after(g) {
      shadow(g, 3, 24, 12);
    },
    xmas(g) {
      bow(g, 24, 2);
    },
  },
  back: {
    w: 16,
    h: 26,
    ax: 8,
    ay: 23,
    foot: [12, 14],
    draw(g, { F }) {
      // 멀리(북쪽) 쿠션 윗면
      for (let y = 4; y <= 13; y++)
        for (let x = 3; x <= 12; x++) g.set(x, y, sunStripe(F, Math.floor((y - 4) / 2), x === 12 ? 1 : 0));
      g.vline(2, 4, 22, TEAK[2]);
      g.vline(13, 4, 22, TEAK[3]);
      g.hline(3, 12, 3, F[2]);
      // 등받이 뒷면 (티크 살)
      for (let y = 12; y <= 20; y++) for (let x = 3; x <= 12; x++) g.set(x, y, x % 3 === 0 ? TEAK[3] : y === 12 ? TEAK[0] : x % 3 === 1 ? TEAK[1] : TEAK[2]);
      g.hline(2, 13, 21, TEAK[2]);
      g.hline(2, 13, 22, TEAK[3]);
      g.set(3, 23, TEAK[3]);
      g.set(12, 23, TEAK[3]);
    },
    after(g) {
      shadow(g, 3, 12, 24);
    },
    xmas(g) {
      bow(g, 8, 11);
    },
  },
};

// ──────────── 2. 비치 파라솔 (1칸) ────────────
const PARASOL: Def = {
  dye: 0xe8503a,
  front: {
    w: 26,
    h: 32,
    ax: 13,
    ay: 29,
    foot: [12, 6],
    draw(g, { F }) {
      // 받침 (흰 둥근 추)
      g.ellipse(13, 28, 4, 1.6, PORC[1]);
      g.hline(10, 16, 27, PORC[0]);
      g.hline(10, 16, 29, PORC[3]);
      // 기둥
      g.vline(13, 9, 27, TEAK[2]);
      g.vline(12, 12, 26, TEAK[1]);
      g.set(12, 18, BRASS[1]);
      g.set(13, 18, BRASS[2]);
      // 천 (반구 — 쐐기 줄무늬, 왼쪽이 밝다)
      const hw = [1, 4, 6, 8, 9, 10, 11, 11, 11];
      for (let i = 0; i < hw.length; i++) {
        const y = 1 + i;
        for (let x = 13 - hw[i]; x <= 13 + hw[i]; x++) {
          const t = (x - 13) / (i + 2.2);
          const seg = Math.floor(t * 1.6 + 20) % 2;
          const tone = x < 10 ? 0 : x < 17 ? 1 : 2;
          g.set(x, y, seg ? pick(F, tone + (i === 8 ? 1 : 0)) : pick(CREAM, tone + (i === 8 ? 1 : 0)));
        }
      }
      // 물결 끝단 + 술
      for (let x = 2; x <= 24; x++) {
        if (x % 3 === 1) continue;
        const seg = Math.floor(((x - 13) / 10.2) * 1.6 + 20) % 2;
        g.set(x, 10, seg ? F[2] : CREAM[2]);
      }
      for (let x = 3; x <= 24; x += 3) g.set(x, 11, BRASS[1]);
      g.set(13, 0, BRASS[1]);
    },
    after(g) {
      shadow(g, 9, 17, 30, 50);
    },
    xmas(g) {
      for (let x = 4; x <= 22; x += 3) g.set(x, 10, BULBS[(x / 3) % 4 | 0]);
    },
  },
};

// ──────────── 3. 바 테이블 (1칸, 4방향) ────────────
function barTop(g: Grid, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x++) {
    g.set(x, 6, MAHOG[0]);
    g.set(x, 7, hash(x, 7, 3) < 0.25 ? MAHOG[1] : MAHOG[0]);
    g.set(x, 8, MAHOG[1]);
    g.set(x, 9, MAHOG[1]);
    g.set(x, 10, MAHOG[3]);
  }
  g.hline(x0, x1, 6, MAHOG[0]);
}
function cocktail(g: Grid, x: number, y: number): void {
  // 마티니 잔 (레몬 조각)
  g.hline(x - 2, x + 2, y, GLASS[0]);
  g.hline(x - 1, x + 1, y + 1, 0xffe27a);
  g.set(x, y + 2, GLASS[2]);
  g.set(x, y + 3, GLASS[2]);
  g.hline(x - 1, x + 1, y + 4, GLASS[1]);
  g.set(x + 2, y - 1, 0xfff26a);
}
function highball(g: Grid, x: number, y: number): void {
  // 긴 잔 (주황 음료 · 빨대)
  g.rect(x, y, 3, 5, 0xffa23a);
  g.hline(x, x + 2, y, 0xffd48a);
  g.vline(x, y, y + 4, 0xffc070);
  g.hline(x, x + 2, y + 4, 0xd8742a);
  g.set(x + 2, y - 2, 0xe8503a);
  g.set(x + 2, y - 1, 0xe8503a);
}
const BAR: Def = {
  front: {
    w: 16,
    h: 22,
    ax: 8,
    ay: 20,
    foot: [12, 6],
    draw(g) {
      barTop(g, 2, 13);
      // 앞판 (세로 살) · 놋쇠 발걸이
      for (let y = 11; y <= 19; y++) for (let x = 2; x <= 13; x++) g.set(x, y, x % 3 === 2 ? MAHOG[3] : x % 3 === 0 ? MAHOG[1] : MAHOG[2]);
      g.hline(2, 13, 17, BRASS[1]);
      g.hline(2, 13, 18, BRASS[3]);
      g.hline(2, 13, 20, MAHOG[3]);
      cocktail(g, 5, 2);
      highball(g, 9, 2);
    },
    after(g) {
      shadow(g, 2, 13, 21);
    },
    xmas(g) {
      for (let x = 3; x <= 13; x += 3) g.set(x, 11, BULBS[(x / 3) % 4 | 0]);
    },
  },
  side: {
    w: 16,
    h: 22,
    ax: 8,
    ay: 20,
    foot: [12, 6],
    draw(g) {
      barTop(g, 5, 10);
      for (let y = 11; y <= 19; y++) for (let x = 5; x <= 10; x++) g.set(x, y, x === 10 ? MAHOG[3] : x === 5 ? MAHOG[1] : MAHOG[2]);
      g.hline(5, 10, 20, MAHOG[3]);
      // 손님 쪽(왼쪽) 발걸이 끝
      g.vline(4, 16, 19, BRASS[1]);
      g.set(4, 17, BRASS[0]);
      cocktail(g, 7, 2);
      highball(g, 9, 3);
    },
    after(g) {
      shadow(g, 4, 11, 21);
    },
    xmas(g) {
      bow(g, 7, 11);
    },
  },
  back: {
    w: 16,
    h: 22,
    ax: 8,
    ay: 20,
    foot: [12, 6],
    draw(g) {
      barTop(g, 2, 13);
      // 뒷면: 선반 두 단 (병 · 잔)
      g.rect(2, 11, 12, 9, MAHOG[3]);
      g.vline(2, 11, 19, MAHOG[2]);
      g.vline(13, 11, 19, MAHOG[2]);
      g.hline(3, 12, 15, MAHOG[1]);
      g.hline(2, 13, 20, MAHOG[3]);
      const bottles = [0x3a9a5a, 0xc8782a, 0x4a7ad8, 0xd84a5a];
      for (let i = 0; i < 4; i++) {
        const x = 3 + i * 3;
        g.vline(x, 12, 14, bottles[i]);
        g.vline(x + 1, 13, 14, mix(bottles[i], 0x000000, 0.25));
        g.set(x, 11, mix(bottles[i], 0xffffff, 0.4));
      }
      for (let x = 4; x <= 12; x += 3) {
        g.set(x, 17, GLASS[1]);
        g.set(x, 18, GLASS[2]);
      }
      cocktail(g, 10, 2);
      highball(g, 4, 2);
    },
    after(g) {
      shadow(g, 2, 13, 21);
    },
    xmas(g) {
      bow(g, 8, 11);
    },
  },
};

// ──────────── 4. 선상 그릴 (1칸, 4방향) — 빨간 둥근 케틀 그릴 · v "on" = 뚜껑 열고 굽는 중 ────────────
const ENAMEL = T(0xff8a7a, 0xe0483a, 0xb0302a, 0x7a1e1e);
function grillView(kind: "front" | "side" | "back"): View {
  return {
    w: 16,
    h: 22,
    ax: 8,
    ay: 20,
    foot: [12, 6],
    draw(g, c) {
      const on = has(c.v, "on");
      // 다리 셋 · 바퀴 · 재받이
      g.vline(4, 13, 19, IRON[1]);
      g.vline(11, 13, 19, IRON[2]);
      line(g, 8, 13, 8, 18, IRON[2]);
      g.hline(5, 10, 17, IRON[2]);
      g.rect(6, 15, 4, 2, STEEL[2]);
      g.set(4, 20, IRON[3]);
      g.set(11, 20, IRON[3]);
      // 아랫 그릇 (반구)
      for (let y = 8; y <= 13; y++) {
        const half = Math.round(Math.sqrt(Math.max(0, 1 - ((y - 8) / 6) ** 2)) * 6);
        for (let x = 8 - half; x < 8 + half; x++) g.set(x, y, x < 6 ? ENAMEL[1] : x > 10 ? ENAMEL[3] : y === 8 ? ENAMEL[1] : ENAMEL[2]);
      }
      g.hline(2, 13, 8, STEEL[2]);
      if (kind === "side") g.hline(0 + 1, 2, 10, TEAK[1]); // 옆 손잡이 (나무)
      else {
        g.set(2, 10, TEAK[1]);
        g.set(13, 10, TEAK[2]);
      }
      if (kind === "front") g.set(8, 11, STEEL[1]); // 바람 구멍
      if (on) {
        // 뚜껑은 그릇 옆에 걸고 숯불 · 소시지
        for (let y = 2; y <= 6; y++) {
          const half = Math.round(Math.sqrt(Math.max(0, 1 - ((6 - y) / 5) ** 2)) * 5);
          for (let x = 8 - half; x < 8 + half; x++) g.set(x, y, y === 6 ? ENAMEL[3] : ENAMEL[2]);
        }
        g.hline(4, 11, 7, IRON[3]);
        for (let x = 3; x <= 12; x++) g.set(x, 7, hash(x, 7, 5) < 0.5 ? 0xff7a3a : 0xffb04a);
        g.hline(4, 6, 7, 0xc8562e);
        g.set(4, 7, 0xe8784a);
        g.set(9, 7, 0xd85a3a);
        g.set(10, 7, 0x7ab84a);
        g.set(11, 7, 0xd85a3a);
        c.lights.push({ x: 8, y: 7, c: 0xff9a4a, r: 7 });
      } else {
        // 둥근 뚜껑 (반짝이는 윗면) · 손잡이
        for (let y = 3; y <= 7; y++) {
          const half = Math.round(Math.sqrt(Math.max(0, 1 - ((7 - y) / 5) ** 2)) * 6);
          for (let x = 8 - half; x < 8 + half; x++) g.set(x, y, y <= 4 ? ENAMEL[0] : x > 10 ? ENAMEL[2] : ENAMEL[1]);
        }
        g.set(5, 4, 0xffffff);
        g.set(6, 4, 0xffd0c8);
        g.hline(7, 8, 2, TEAK[2]);
        if (kind === "back") g.set(8, 5, STEEL[2]);
      }
    },
    after(g, c) {
      if (has(c.v, "on")) {
        blend(g, 8, 1, 0xe8e8ee, 150);
        blend(g, 9, 0, 0xe8e8ee, 110);
        blend(g, 8, -1, 0xe8e8ee, 70);
      }
      shadow(g, 3, 12, 21);
    },
    xmas(g) {
      bow(g, 8, 9);
    },
  };
}
const GRILL: Def = { front: grillView("front"), side: grillView("side"), back: grillView("back") };

// ──────────── 5. 해먹 스탠드 (2칸, 4방향) — 앞·뒤 = 가로(긴 옆면) · 옆 = 세로(끝에서 봄) ────────────
function hammockLong(back: boolean): View {
  return {
    w: 30,
    h: 18,
    ax: 15,
    ay: 15,
    foot: [24, 6],
    draw(g, { F }) {
      // 받침: 가운데 낮은 들보 + 양끝 발판에서 바깥으로 휘어 오르는 활 (두께 2)
      g.hline(7, 22, 14, TEAK[2]);
      g.hline(7, 22, 15, TEAK[3]);
      for (const [x0, x1] of [
        [2, 8],
        [21, 27],
      ] as const) {
        g.hline(x0, x1, 15, TEAK[3]);
        g.hline(x0 + 1, x1 - 1, 14, TEAK[1]);
      }
      for (let y = 2; y <= 13; y++) {
        const dx = Math.round(Math.pow((13 - y) / 11, 1.5) * 3);
        g.set(5 - dx, y, TEAK[1]);
        g.set(6 - dx, y, TEAK[2]);
        g.set(23 + dx, y, TEAK[1]);
        g.set(24 + dx, y, TEAK[3]);
      }
      // 천 (줄무늬, 가운데가 처짐)
      for (let x = 6; x <= 23; x++) {
        const t = (x - 6) / 17;
        const sag = Math.round(Math.sin(t * Math.PI) * 3);
        const k = Math.floor((x - 6) / 2) % 2;
        for (let j = 0; j < 4; j++) {
          const tone = back ? Math.min(3, j + 1) : j;
          g.set(x, 4 + sag + j, k ? pick(F, tone) : pick(CREAM, tone));
        }
      }
      // 펼침 막대
      g.vline(6, 3, 7, MAHOG[1]);
      g.vline(23, 3, 7, MAHOG[2]);
      if (!back) {
        g.rect(7, 5, 3, 2, CREAM[0]);
        g.set(9, 6, CREAM[2]);
      }
    },
    after(g) {
      // 밧줄 (활 끝 → 펼침 막대)
      line(g, 2, 2, 5, 3, ROPE[1]);
      line(g, 27, 2, 24, 3, ROPE[1]);
      shadow(g, 4, 25, 16);
    },
    xmas(g) {
      bow(g, 15, 2);
    },
  };
}
const HAMMOCK: Def = {
  dye: 0xd84a5a,
  front: hammockLong(false),
  back: hammockLong(true),
  side: {
    w: 16,
    h: 26,
    ax: 8,
    ay: 22,
    foot: [12, 14],
    draw(g, { F }) {
      // 멀리 활 (북쪽 — 작게) · 바닥 들보 (깊이 방향)
      g.vline(8, 2, 9, TEAK[2]);
      g.rect(7, 10, 3, 12, TEAK[2]);
      g.vline(7, 10, 21, TEAK[1]);
      // 천 (끝에서 봄: 양끝이 모이고 가운데가 넓은 잎 모양 · 세로 줄무늬)
      for (let y = 5; y <= 17; y++) {
        const half = Math.round(Math.sin(((y - 5) / 12) * Math.PI) * 4);
        for (let x = 8 - half; x <= 8 + half; x++) {
          const k = Math.floor((x + 8) / 2) % 2;
          const tone = x === 8 - half ? 0 : x === 8 + half ? 2 : y > 13 ? 2 : 1;
          g.set(x, y, k ? pick(F, tone) : pick(CREAM, tone));
        }
      }
      g.rect(7, 7, 3, 2, CREAM[0]);
      g.hline(6, 10, 4, MAHOG[1]);
      g.hline(6, 10, 17, MAHOG[2]);
      // 가까운 활 (남쪽)
      g.vline(8, 16, 21, TEAK[1]);
      g.vline(9, 17, 21, TEAK[3]);
      g.hline(5, 11, 22, TEAK[3]);
    },
    after(g) {
      g.set(8, 1, ROPE[1]);
      shadow(g, 5, 11, 23);
    },
    xmas(g) {
      bow(g, 8, 4);
    },
  },
};

// ──────────── 6. 미니 자쿠지 (2칸) — 기본 = 덮개 덮음 · v "open" = 거품 ────────────
const JACUZZI: Def = {
  front: {
    w: 28,
    h: 16,
    ax: 14,
    ay: 13,
    foot: [24, 6],
    draw(g, c) {
      const open = !has(c.v, "closed");
      // 티크 옷 (옆면)
      for (let y = 9; y <= 12; y++) for (let x = 2; x <= 25; x++) g.set(x, y, x % 4 === 1 ? TEAK[3] : y === 9 ? TEAK[1] : TEAK[2]);
      g.hline(2, 25, 13, TEAK[3]);
      // 윗 테 (흰 둥근 테)
      for (let y = 2; y <= 8; y++) {
        const inset = y === 2 ? 2 : y === 3 ? 1 : 0;
        for (let x = 2 + inset; x <= 25 - inset; x++) g.set(x, y, y >= 7 ? PORC[2] : PORC[1]);
      }
      g.hline(4, 23, 2, PORC[0]);
      if (open) {
        // 물 (청록) · 거품
        for (let y = 4; y <= 7; y++)
          for (let x = 4 + (y === 4 ? 1 : 0); x <= 23 - (y === 4 ? 1 : 0); x++) g.set(x, y, y === 4 ? 0x2ab0d0 : y === 7 ? 0x7ae4f6 : 0x4ccce8);
        for (let i = 0; i < 9; i++) g.set(5 + Math.floor(hash(i, 2, 7) * 18), 5 + Math.floor(hash(i, 3, 7) * 2), 0xf2feff);
        g.set(6, 6, 0xffffff);
        g.set(20, 5, 0xffffff);
        c.lights.push({ x: 14, y: 6, c: 0x5ae6ff, r: 10 });
      } else {
        // 덮개 (회녹색 방수천 · 가운데 접는 선 · 손잡이)
        const COV = T(0x9ab2ae, 0x6e8884, 0x52686a, 0x3a4c4e);
        for (let y = 3; y <= 7; y++) for (let x = 3 + (y === 3 ? 1 : 0); x <= 24 - (y === 3 ? 1 : 0); x++) g.set(x, y, y === 3 ? COV[0] : y === 7 ? COV[2] : COV[1]);
        g.vline(13, 3, 7, COV[3]);
        g.vline(14, 3, 7, COV[0]);
        for (const x of [7, 20]) {
          g.set(x, 5, COV[3]);
          g.set(x + 1, 5, COV[3]);
        }
      }
      // 계단 (오른쪽)
      g.rect(23, 10, 3, 2, TEAK[1]);
    },
    after(g, c) {
      if (!has(c.v, "closed") && c.snowy)
        for (const x of [8, 15, 21]) {
          blend(g, x, 1, 0xf0f6ff, 120);
          blend(g, x + 1, 0, 0xf0f6ff, 70);
        }
      shadow(g, 3, 24, 14);
    },
    xmas(g) {
      bow(g, 14, 1);
    },
  },
};

// ──────────── 7. 쿠션 소파 (2칸, 4방향) ────────────
const SOFA_PILLOW = 0xf2c45a;
const SOFA: Def = {
  dye: 0x2a9090,
  front: {
    w: 28,
    h: 20,
    ax: 14,
    ay: 17,
    foot: [24, 6],
    draw(g, { F }) {
      const P = near(F[1], SOFA_PILLOW, 90) ? cloth(0xf4f0e6) : cloth(SOFA_PILLOW);
      // 등 쿠션
      for (let y = 4; y <= 10; y++) for (let x = 4; x <= 23; x++) g.set(x, y, y === 4 ? F[0] : x === 13 || x === 14 ? F[2] : F[1]);
      // 팔걸이
      for (const ax of [2, 24]) {
        for (let y = 7; y <= 15; y++) for (let x = ax; x <= ax + 1; x++) g.set(x, y, y === 7 ? F[0] : x === ax + 1 && ax === 24 ? F[2] : F[1]);
      }
      // 앉는 쿠션 (두 장)
      for (let y = 11; y <= 13; y++) for (let x = 4; x <= 23; x++) g.set(x, y, x === 13 ? F[2] : y === 11 ? F[0] : F[1]);
      g.hline(4, 23, 14, F[2]);
      // 쿠션 (크림 하나 · 겨자 하나)
      g.rect(5, 8, 4, 4, CREAM[0]);
      g.hline(5, 8, 11, CREAM[2]);
      g.rect(19, 8, 4, 4, P[1]);
      g.hline(19, 22, 8, P[0]);
      g.hline(19, 22, 11, P[2]);
      // 티크 받침
      g.hline(2, 25, 15, TEAK[1]);
      g.hline(2, 25, 16, TEAK[2]);
      g.set(3, 17, TEAK[3]);
      g.set(24, 17, TEAK[3]);
    },
    after(g) {
      shadow(g, 3, 24, 18);
    },
    xmas(g) {
      bow(g, 14, 3);
    },
  },
  back: {
    w: 28,
    h: 20,
    ax: 14,
    ay: 17,
    foot: [24, 6],
    draw(g, { F }) {
      // 등판 뒷면 (티크 가로 살) · 쿠션 위 끝이 살짝
      g.hline(4, 23, 3, F[0]);
      for (let y = 4; y <= 15; y++) for (let x = 2; x <= 25; x++) g.set(x, y, y % 3 === 0 ? TEAK[3] : y === 4 ? TEAK[0] : TEAK[2]);
      g.vline(2, 7, 15, TEAK[1]);
      g.vline(25, 7, 15, TEAK[3]);
      for (let y = 4; y <= 6; y++) {
        g.set(2, y, 0, 0);
        g.set(3, y, 0, 0);
        g.set(24, y, 0, 0);
        g.set(25, y, 0, 0);
      }
      g.rect(2, 6, 2, 1, F[0]);
      g.rect(24, 6, 2, 1, F[1]);
      g.hline(2, 25, 16, TEAK[3]);
      g.set(3, 17, TEAK[3]);
      g.set(24, 17, TEAK[3]);
    },
    after(g) {
      shadow(g, 3, 24, 18);
    },
    xmas(g) {
      bow(g, 14, 2);
    },
  },
  side: {
    w: 16,
    h: 26,
    ax: 8,
    ay: 22,
    foot: [12, 14],
    draw(g, { F }) {
      // 왼쪽을 봄: 등 쿠션이 오른쪽(깊이로 길게), 앉는 쿠션이 왼쪽
      for (let y = 3; y <= 18; y++) for (let x = 10; x <= 13; x++) g.set(x, y, y === 3 ? F[0] : x === 13 ? F[3] : x === 10 ? F[1] : F[2]);
      // 먼 팔걸이 (북쪽)
      for (let y = 5; y <= 8; y++) for (let x = 2; x <= 10; x++) g.set(x, y, y === 5 ? F[0] : F[1]);
      // 앉는 쿠션 윗면 (깊이로 두 장)
      for (let y = 9; y <= 17; y++) for (let x = 3; x <= 9; x++) g.set(x, y, y === 13 ? F[2] : F[0]);
      g.rect(6, 10, 3, 2, CREAM[0]);
      // 가까운 팔걸이 (남쪽 — 앞면이 보임)
      for (let y = 16; y <= 20; y++) for (let x = 2; x <= 13; x++) g.set(x, y, y === 16 ? F[0] : x === 13 ? F[3] : F[1]);
      g.hline(2, 13, 21, TEAK[2]);
      g.set(3, 22, TEAK[3]);
      g.set(12, 22, TEAK[3]);
    },
    after(g) {
      shadow(g, 3, 12, 23);
    },
    xmas(g) {
      bow(g, 11, 2);
    },
  },
};

// ──────────── 8. 야자 화분 ────────────
function pot(g: Grid, x0: number, x1: number, y0: number, y1: number, P: Tone): void {
  for (let y = y0; y <= y1; y++) {
    const inset = y === y1 ? 1 : 0;
    for (let x = x0 + inset; x <= x1 - inset; x++) g.set(x, y, x <= x0 + 1 ? P[0] : x >= x1 - 1 ? P[2] : P[1]);
  }
  g.hline(x0 - 1, x1 + 1, y0, P[0]);
  g.hline(x0 - 1, x1 + 1, y0 + 1, P[2]);
}
function frond(g: Grid, x0: number, y0: number, dx: number, dy: number, len: number, droop: number): void {
  for (let i = 0; i <= len; i++) {
    const t = i / len;
    const x = Math.round(x0 + dx * t);
    const y = Math.round(y0 + dy * t + droop * t * t);
    g.set(x, y, LEAF[t < 0.4 ? 1 : 2]);
    // 잎 날개 (위 밝게 · 아래 어둡게)
    if (i > 1 && i < len) {
      g.set(x, y - 1, LEAF[0]);
      if (i % 2) g.set(x, y + 1, LEAF[3]);
    }
  }
}
const PALM: Def = {
  front: {
    w: 22,
    h: 28,
    ax: 11,
    ay: 25,
    foot: [12, 6],
    draw(g) {
      pot(g, 7, 14, 19, 25, TERRA);
      g.hline(7, 14, 22, TERRA[3]);
      // 줄기 (마디)
      for (let y = 9; y <= 18; y++) {
        const x = 11 + (y < 13 ? -1 : 0);
        g.set(x, y, y % 2 ? 0xa8763e : 0x8a5c2e);
        g.set(x + 1, y, y % 2 ? 0x8a5c2e : 0x6e4622);
      }
      // 잎
      frond(g, 10, 8, -9, 0, 9, 5);
      frond(g, 12, 8, 9, 0, 9, 5);
      frond(g, 10, 7, -6, -5, 7, 3);
      frond(g, 12, 7, 6, -5, 7, 3);
      frond(g, 11, 7, 0, -6, 6, 0);
      // 야자 열매
      g.set(10, 9, 0x7a4a22);
      g.set(12, 9, 0x6a3e1c);
    },
    after(g) {
      shadow(g, 7, 14, 26);
    },
    xmas(g) {
      for (const [x, y, i] of [
        [4, 10, 0],
        [7, 9, 1],
        [15, 9, 2],
        [18, 11, 3],
        [8, 4, 2],
        [14, 4, 0],
      ] as const)
        g.set(x, y, BULBS[i]);
    },
  },
};

// ──────────── 9. 수국 화분 ────────────
const HYDRANGEA: Def = {
  front: {
    w: 18,
    h: 20,
    ax: 9,
    ay: 17,
    foot: [12, 6],
    draw(g) {
      pot(g, 4, 13, 11, 17, PORC);
      g.hline(4, 13, 14, 0x6a9ad8);
      g.hline(4, 13, 15, 0x4a7abc);
      // 잎
      for (const [x, y] of [
        [3, 10],
        [14, 10],
        [5, 11],
        [12, 11],
      ] as const) {
        g.set(x, y, LEAF[2]);
        g.set(x + (x < 9 ? 1 : -1), y, LEAF[1]);
      }
      // 꽃송이 셋 (작은 꽃잎 점묘)
      const balls: [number, number, number, Color[]][] = [
        [6, 7, 3.4, [0xd8e8ff, 0xa8c4f4, 0x7a9ae0, 0x5a74c0]],
        [12, 7, 3.4, [0xeed8ff, 0xc8a8f0, 0x9a7ad8, 0x7458b0]],
        [9, 4, 3.2, [0xe0f0ff, 0xb4d2f8, 0x88aee8, 0x6884c8]],
      ];
      for (const [cx, cy, r, C] of balls)
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
            const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.1);
            if (d > r) continue;
            const lit = (x - cx) * -0.5 + (y - cy) * -0.7;
            const tone = lit > 1.2 ? 0 : lit > -0.6 ? 1 : d > r - 1 ? 3 : 2;
            g.set(x, y, (x + y) % 2 === 0 && tone < 3 ? C[tone] : C[Math.min(3, tone + 1)]);
          }
    },
    after(g) {
      shadow(g, 4, 13, 18);
    },
    xmas(g) {
      bow(g, 9, 13);
    },
  },
};

// ──────────── 10. 전구 줄 기둥 (2칸) ────────────
const LIGHTPOLE: Def = {
  front: {
    w: 30,
    h: 24,
    ax: 15,
    ay: 21,
    foot: [24, 6],
    draw(g) {
      for (const x of [3, 26]) {
        g.vline(x, 3, 20, TEAK[1]);
        g.vline(x + 1, 3, 20, TEAK[3]);
        g.hline(x - 1, x + 2, 21, IRON[2]);
        g.hline(x - 1, x + 2, 2, BRASS[2]);
        g.set(x, 2, BRASS[1]);
      }
    },
    after(g, c) {
      const on = !has(c.v, "off");
      bulbString(g, on ? c : { ...c, lights: [] }, 4, 3, 26, 3, 6, 3, c.xmas);
      if (!on) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.get(x, y) >>> 8 === BULB_W) g.set(x, y, 0xd8d2b8);
      shadow(g, 2, 28, 22);
    },
    xmas(g) {
      bow(g, 4, 1);
      bow(g, 27, 1);
    },
  },
};

// ──────────── 11. 아이스박스 (1칸, 4방향) — v "open" ────────────
function coolerView(kind: "front" | "side" | "back"): View {
  const x0 = kind === "side" ? 4 : 2;
  const x1 = kind === "side" ? 11 : 13;
  return {
    w: 16,
    h: 14,
    ax: 8,
    ay: 12,
    foot: [12, 6],
    draw(g, c) {
      const open = has(c.v, "open");
      for (let y = 6; y <= 11; y++) for (let x = x0; x <= x1; x++) g.set(x, y, y === 6 ? ICEBOX[0] : x === x1 ? ICEBOX[3] : y === 11 ? ICEBOX[3] : ICEBOX[1]);
      g.hline(x0, x1, 9, ICEBOX[2]);
      if (open) {
        // 뚜껑 뒤로 열림 · 얼음과 병
        for (let y = 1; y <= 4; y++) g.hline(x0, x1, y, y === 1 ? PORC[1] : PORC[2]);
        g.hline(x0 + 1, x1 - 1, 5, 0xe8f8ff);
        g.hline(x0 + 1, x1 - 1, 6, 0xc8ecfa);
        g.vline(x0 + 2, 3, 5, 0x3a9a5a);
        g.set(x0 + 2, 2, 0xc8c8c8);
        g.vline(x1 - 3, 4, 5, 0xc8782a);
      } else {
        for (let y = 3; y <= 5; y++) g.hline(x0, x1, y, y === 3 ? PORC[0] : PORC[1]);
        g.hline(x0, x1, 5, PORC[2]);
        if (kind !== "back") g.hline(x0 + 3, x1 - 3, 2, PORC[2]);
      }
      if (kind === "front") {
        g.rect(7, 7, 2, 2, PORC[1]);
        g.set(7, 8, PORC[3]);
      }
      if (kind === "side") {
        g.vline(x0 - 1, 7, 9, IRON[1]);
        g.set(x0, 7, IRON[1]);
        g.set(x0, 9, IRON[1]);
      }
      if (kind === "back") g.set(11, 10, IRON[2]);
    },
    after(g) {
      shadow(g, x0, x1, 12);
    },
    xmas(g) {
      bow(g, 8, 2);
    },
  };
}
const COOLER: Def = { front: coolerView("front"), side: coolerView("side"), back: coolerView("back") };

// ──────────── 12. 낚싯대 진열장 (1칸, 4방향) — 유리장 안에 눕힌 낚싯대 (낚시 자리와 다르게) ────────────
const RODS = [
  [0xe05a4a, 0xf2c45a],
  [0x3a78c8, 0xcbd3dc],
  [0x3aa86a, 0xf2c45a],
  [0xf2a23a, 0x9aa4b0],
] as const;
function rodcaseView(kind: "front" | "side" | "back"): View {
  const x0 = kind === "side" ? 5 : 2;
  const x1 = kind === "side" ? 10 : 13;
  return {
    w: 16,
    h: 22,
    ax: 8,
    ay: 20,
    foot: [12, 6],
    draw(g) {
      // 마호가니 장 (윗판 · 옆 기둥 · 받침)
      g.hline(x0, x1, 2, MAHOG[0]);
      g.hline(x0, x1, 3, MAHOG[2]);
      for (let y = 4; y <= 17; y++) {
        g.set(x0, y, MAHOG[1]);
        g.set(x1, y, MAHOG[3]);
      }
      g.hline(x0, x1, 18, MAHOG[2]);
      g.hline(x0, x1, 19, MAHOG[3]);
      g.set(x0, 20, MAHOG[3]);
      g.set(x1, 20, MAHOG[3]);
      if (kind === "back") {
        for (let y = 4; y <= 17; y++) for (let x = x0 + 1; x <= x1 - 1; x++) g.set(x, y, y % 4 === 0 ? MAHOG[3] : MAHOG[2]);
        return;
      }
      // 유리 안
      for (let y = 4; y <= 17; y++) for (let x = x0 + 1; x <= x1 - 1; x++) g.set(x, y, 0x2a3a44);
      if (kind === "front") {
        // 눕힌 낚싯대 넷 (손잡이 코르크 · 릴 · 대 끝)
        for (let i = 0; i < 4; i++) {
          const y = 5 + i * 3;
          g.hline(x0 + 1, x1 - 1, y, 0x8a6a4a);
          g.hline(x0 + 1, x0 + 3, y, 0xd8b480);
          g.set(x0 + 4, y, RODS[i][0]);
          g.set(x0 + 4, y + 1, RODS[i][1]);
          g.set(x1 - 1, y, RODS[i][0]);
        }
      } else {
        // 옆에서: 대 끝과 릴이 점으로
        for (let i = 0; i < 4; i++) {
          const y = 5 + i * 3;
          g.set(7, y, RODS[i][0]);
          g.set(8, y, 0xd8b480);
          g.set(8, y + 1, RODS[i][1]);
        }
      }
      // 유리 반사 (사선 두 줄)
      for (let k = 0; k < 6; k++) {
        blend(g, x0 + 2 + k, 15 - k * 2, 0xffffff, 90);
        if (x0 + 3 + k < x1) blend(g, x0 + 3 + k, 15 - k * 2, 0xffffff, 50);
      }
      // 놋쇠 모서리
      g.set(x0, 2, BRASS[1]);
      g.set(x1, 2, BRASS[2]);
      g.set(x0, 18, BRASS[2]);
      g.set(x1, 18, BRASS[2]);
    },
    after(g) {
      shadow(g, x0, x1, 21);
    },
    xmas(g) {
      bow(g, 8, 1);
    },
  };
}
const RODCASE: Def = { front: rodcaseView("front"), side: rodcaseView("side"), back: rodcaseView("back") };

// ──────────── 13. 구명환 장식 ────────────
function ringAt(g: Grid, cx: number, cy: number, R: number, r: number): void {
  for (let y = -R - 1; y <= R; y++)
    for (let x = -R - 1; x <= R; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d > R + 0.3 || d < r) continue;
      const seg = Math.floor(((Math.atan2(y + 0.5, x + 0.5) + Math.PI) * 4) / Math.PI) % 2;
      const tone = y + 0.5 < -R / 2 ? 0 : y + 0.5 > R / 2 ? 2 : 1;
      const edge = d > R - 0.8 && y > 0 ? 1 : 0;
      g.set(cx + x, cy + y, seg ? pick(PORC, tone + edge) : pick(RED, tone + edge));
    }
}
const LIFERING: Def = {
  front: {
    w: 16,
    h: 20,
    ax: 8,
    ay: 18,
    foot: [12, 6],
    draw(g) {
      // 받침대 (T자 나무)
      g.vline(7, 4, 17, TEAK[1]);
      g.vline(8, 4, 17, TEAK[3]);
      g.hline(4, 11, 18, TEAK[2]);
      g.hline(5, 10, 17, TEAK[1]);
      ringAt(g, 8, 9, 5.4, 2.6);
      // 밧줄 (고리 바깥 넷 · 감은 줄)
      for (const [x, y] of [
        [2, 9],
        [13, 9],
        [8, 3],
        [8, 14],
      ] as const)
        g.set(x, y, ROPE[0]);
      g.set(7, 3, ROPE[1]);
      g.set(9, 3, ROPE[1]);
    },
    after(g) {
      shadow(g, 4, 11, 19);
    },
    xmas(g) {
      bow(g, 8, 2);
    },
  },
};

// ──────────── 14. 닻 장식 ────────────
const ANCHOR: Def = {
  front: {
    w: 16,
    h: 26,
    ax: 8,
    ay: 23,
    foot: [12, 6],
    draw(g) {
      // 받침
      g.rect(3, 20, 10, 3, TEAK[2]);
      g.hline(3, 12, 20, TEAK[0]);
      g.hline(3, 12, 22, TEAK[3]);
      g.vline(3, 20, 22, TEAK[1]);
      // 고리
      for (const [x, y] of [
        [7, 1],
        [8, 1],
        [6, 2],
        [9, 2],
        [6, 3],
        [9, 3],
        [7, 4],
        [8, 4],
      ] as const)
        g.set(x, y, IRON[1]);
      // 가로대 · 자루
      g.hline(4, 11, 6, IRON[1]);
      g.hline(4, 11, 7, IRON[3]);
      g.set(4, 6, IRON[0]);
      g.vline(7, 5, 17, IRON[0]);
      g.vline(8, 5, 18, IRON[2]);
      // 팔 (아래로 휜 두 갈래 + 끝 갈고리)
      for (let i = 0; i <= 5; i++) {
        const y = 18 - Math.round(Math.sqrt(i) * 1.6);
        g.set(7 - i, y, IRON[1]);
        g.set(8 + i, y, IRON[2]);
        g.set(7 - i, y + 1, IRON[3]);
        g.set(8 + i, y + 1, IRON[3]);
      }
      g.set(2, 13, IRON[0]);
      g.set(2, 14, IRON[1]);
      g.set(13, 13, IRON[1]);
      g.set(13, 14, IRON[2]);
      // 감은 밧줄
      for (const y of [9, 13]) {
        g.set(6, y, ROPE[1]);
        g.set(7, y, ROPE[0]);
        g.set(8, y + 1, ROPE[0]);
        g.set(9, y + 1, ROPE[2]);
      }
      g.set(9, 11, ROPE[1]);
      g.set(10, 12, ROPE[2]);
    },
    after(g) {
      shadow(g, 3, 12, 24);
    },
    xmas(g) {
      bow(g, 8, 8);
    },
  },
};

// ──────────── 15. 서핑보드 거치대 (1칸, 4방향) ────────────
function board(g: Grid, x: number, y0: number, y1: number, B: Tone, stripe: Color | null): void {
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0) / (y1 - y0);
    const half = t < 0.15 ? 1 : 2;
    for (let dx = -half; dx < half; dx++) g.set(x + dx, y, dx < -1 ? B[0] : dx === half - 1 ? B[2] : B[1]);
  }
  g.vline(x - 1, y0 + 2, y1 - 1, B[0]);
  if (stripe !== null) g.hline(x - 2, x + 1, Math.round((y0 + y1) / 2), stripe);
  g.set(x, y0, B[1]);
}
const SURF_AQUA = cloth(0x5ac8d8);
const SURF_CREAM = cloth(0xf8f0e0);
function surfView(kind: "front" | "side" | "back"): View {
  return {
    w: 16,
    h: 26,
    ax: 8,
    ay: 23,
    foot: [12, 6],
    draw(g, { F }) {
      if (kind === "side") {
        // 옆: 보드 셋이 겹쳐 얇은 판으로
        const cols: Tone[] = [F, SURF_AQUA, SURF_CREAM];
        for (let i = 0; i < 3; i++) {
          const x = 5 + i * 2;
          for (let y = 2 + i; y <= 20; y++) {
            g.set(x, y, cols[i][y < 5 + i ? 0 : 1]);
            g.set(x + 1, y, cols[i][2]);
          }
        }
        g.set(10, 21, IRON[1]);
      } else {
        const order: [Tone, Color | null][] = kind === "front" ? [[F, null], [SURF_AQUA, 0xffffff], [SURF_CREAM, 0xe8503a]] : [[SURF_CREAM, 0xe8503a], [SURF_AQUA, 0xffffff], [F, null]];
        board(g, 4, 3, 20, order[0][0], order[0][1]);
        board(g, 8, 2, 20, order[1][0], order[1][1]);
        board(g, 12, 4, 20, order[2][0], order[2][1]);
        if (kind === "back") for (const x of [4, 8, 12]) g.set(x - 1, 18, IRON[2]); // 핀
      }
      // 거치대 (티크 A자 받침)
      g.hline(2, 13, 19, TEAK[1]);
      g.hline(2, 13, 20, TEAK[2]);
      g.rect(2, 21, 12, 2, TEAK[2]);
      g.hline(2, 13, 22, TEAK[3]);
    },
    after(g) {
      shadow(g, 2, 13, 23);
    },
    xmas(g) {
      bow(g, 8, 19);
    },
  };
}
const SURFRACK: Def = { dye: 0xff7a5a, front: surfView("front"), side: surfView("side"), back: surfView("back") };

// ──────────── 16·17. 청새치 박제 / 황금 청새치 (1칸, 4방향) ────────────
const MARLIN = { back: T(0x4a78c0, 0x2e548e, 0x22406c, 0x182e50), belly: T(0xf2f8ff, 0xc8dcf0, 0x9ab8d8, 0x7896b8), fin: T(0x6a9ae0, 0x3a6ab0, 0x2a508a, 0x1c3a66) };
const GOLDFISH = { back: T(0xfff0a0, 0xf2c45a, 0xc8913a, 0x8a5e26), belly: T(0xfffbe0, 0xffe9a0, 0xf2c45a, 0xc8913a), fin: T(0xffe27a, 0xe8a83a, 0xb8782a, 0x7a4e1c) };
function plinth(g: Grid, x0: number, x1: number, plate: boolean): void {
  g.hline(x0 + 1, x1 - 1, 17, MAHOG[0]);
  for (let y = 18; y <= 21; y++) for (let x = x0; x <= x1; x++) g.set(x, y, x === x1 ? MAHOG[3] : x === x0 ? MAHOG[1] : MAHOG[2]);
  g.hline(x0, x1, 18, MAHOG[1]);
  if (plate) {
    g.hline(x0 + 3, x1 - 3, 19, BRASS[1]);
    g.hline(x0 + 3, x1 - 3, 20, BRASS[2]);
  }
}
function marlinSide(g: Grid, M: typeof MARLIN, flip: boolean): void {
  // 꼬리 왼쪽 아래 → 머리·주둥이 오른쪽 위로 튀어 오르는 모습 (flip = 좌우)
  const P = (x: number, y: number, c: Color) => g.set(flip ? 17 - x : x, y, c);
  const spine = (x: number) => 11 - Math.round((x - 3) * 0.45) + Math.round(Math.sin(((x - 3) / 11) * Math.PI) * -1.5);
  for (let x = 3; x <= 14; x++) {
    const t = (x - 3) / 11;
    const th = Math.max(1, Math.round(Math.sin(Math.min(1, t * 1.25) * Math.PI) * 2.2 + 0.6));
    const sy = spine(x);
    for (let j = -th; j <= th; j++) P(x, sy + j, j < 0 ? (j === -th ? M.back[0] : M.back[1]) : j === th ? M.belly[2] : M.belly[1]);
    if (x % 3 === 0 && th > 1) P(x, sy - 1, M.back[0]);
  }
  // 등지느러미 (돛)
  for (let x = 6; x <= 11; x++) {
    const top = spine(x) - 3 - Math.round(Math.sin(((x - 6) / 5) * Math.PI) * 3);
    for (let y = top; y < spine(x) - 2; y++) P(x, y, y === top ? M.fin[0] : M.fin[2]);
  }
  // 꼬리 (반달)
  P(2, 9, M.fin[1]);
  P(1, 8, M.fin[0]);
  P(2, 13, M.fin[1]);
  P(1, 14, M.fin[2]);
  P(2, 10, M.fin[1]);
  P(2, 12, M.fin[2]);
  P(3, 11, M.back[2]);
  // 주둥이 · 눈
  P(15, spine(14) - 1, M.back[2]);
  P(16, spine(14) - 2, M.back[3]);
  P(13, spine(13) - 1, 0x10141e);
  // 가슴지느러미
  P(11, spine(11) + 2, M.fin[1]);
  P(10, spine(11) + 3, M.fin[2]);
  // 받침 놋쇠 막대
  for (let y = spine(9) + 2; y <= 16; y++) P(9, y, BRASS[2]);
}
function marlinEnd(g: Grid, M: typeof MARLIN): void {
  // 끝에서 본 모습 (주둥이가 이쪽): 둥근 몸통 · 위로 솟은 돛 지느러미 · 양옆 가슴지느러미
  for (let y = 5; y <= 13; y++)
    for (let x = 6; x <= 11; x++) {
      const d = Math.hypot((x + 0.5 - 9) / 3, (y + 0.5 - 9.5) / 4.6);
      if (d > 1) continue;
      g.set(x, y, y < 8 ? M.back[1] : y > 11 ? M.belly[2] : x < 9 ? M.belly[1] : M.belly[2]);
    }
  g.vline(9, 1, 4, M.fin[1]);
  g.vline(8, 2, 4, M.fin[0]);
  g.set(4, 11, M.fin[1]);
  g.set(5, 10, M.fin[1]);
  g.set(12, 10, M.fin[2]);
  g.set(13, 11, M.fin[2]);
  g.set(9, 9, M.back[3]);
  g.set(9, 10, M.back[3]);
  g.set(7, 8, 0x10141e);
  g.set(11, 8, 0x10141e);
  g.vline(9, 14, 16, BRASS[2]);
}
function trophyView(kind: "front" | "side" | "back", gold: boolean): View {
  const M = gold ? GOLDFISH : MARLIN;
  return {
    w: 18,
    h: 24,
    ax: 9,
    ay: 21,
    foot: [12, 6],
    draw(g, c) {
      if (kind === "side") {
        plinth(g, 6, 11, false);
        marlinEnd(g, M);
      } else {
        plinth(g, 3, 14, kind === "front");
        marlinSide(g, M, kind === "back");
      }
      if (gold) c.lights.push({ x: 9, y: 9, c: 0xffe08a, r: 8 });
    },
    after(g, c) {
      if (gold)
        for (const [x, y] of [
          [4, 4],
          [14, 3],
          [12, 13],
        ] as const) {
          g.set(x, y, 0xffffff);
          blend(g, x + 1, y, 0xfff2b8, 160);
          blend(g, x, y + 1, 0xfff2b8, 160);
        }
      shadow(g, 4, 13, 22);
      void c;
    },
    xmas(g) {
      bow(g, 9, 17);
    },
  };
}
const TROPHY: Def = { front: trophyView("front", false), side: trophyView("side", false), back: trophyView("back", false) };
const TROPHY_GOLD: Def = { front: trophyView("front", true), side: trophyView("side", true), back: trophyView("back", true) };

// ──────────── 18. 망원경 (1칸, 4방향 — 통이 가리키는 쪽) ────────────
function tripod(g: Grid, cx: number, top: number): void {
  line(g, cx, top, cx - 4, 20, TEAK[2]);
  line(g, cx, top, cx + 4, 20, TEAK[3]);
  line(g, cx, top, cx, 19, TEAK[1]);
  g.set(cx - 4, 21, IRON[2]);
  g.set(cx + 4, 21, IRON[2]);
  g.set(cx, 20, IRON[2]);
  g.rect(cx - 1, top - 1, 3, 2, BRASS[2]);
}
const TELESCOPE: Def = {
  front: {
    // 통이 이쪽(남쪽·위)을 가리킴: 큰 렌즈가 앞, 접안부는 뒤로 작게
    w: 16,
    h: 24,
    ax: 8,
    ay: 21,
    foot: [12, 6],
    draw(g) {
      tripod(g, 8, 11);
      g.rect(7, 4, 3, 4, BRASS[2]);
      g.set(8, 3, BRASS[3]);
      for (let y = 6; y <= 11; y++)
        for (let x = 4; x <= 12; x++) {
          const d = Math.hypot(x + 0.5 - 8.5, y + 0.5 - 8.8);
          if (d > 3.4) continue;
          g.set(x, y, d > 2.5 ? BRASS[d > 3 && y > 8 ? 2 : 1] : d > 1.6 ? 0x2a4a6a : 0x6ab0e0);
        }
      g.set(7, 8, 0xe8f8ff);
    },
    after(g) {
      shadow(g, 3, 13, 22);
    },
    xmas(g) {
      bow(g, 8, 2);
    },
  },
  side: {
    w: 20,
    h: 24,
    ax: 10,
    ay: 21,
    foot: [12, 6],
    draw(g) {
      tripod(g, 11, 12);
      // 통 (오른쪽 아래 접안 → 왼쪽 위 렌즈, 두 마디)
      for (let i = 0; i <= 12; i++) {
        const x = 16 - i;
        const y = 12 - Math.round(i * 0.6);
        const th = i < 5 ? 1 : 2;
        for (let j = 0; j < th; j++) g.set(x, y + j, j === 0 ? BRASS[i < 5 ? 1 : 0] : BRASS[2]);
        if (i >= 5) g.set(x, y + 2, BRASS[3]);
      }
      g.vline(3, 3, 6, BRASS[2]);
      g.vline(2, 3, 6, 0x6ab0e0);
      g.set(9, 8, MAHOG[2]);
      g.set(10, 8, MAHOG[2]);
      g.set(17, 12, IRON[2]);
    },
    after(g) {
      shadow(g, 6, 16, 22);
    },
    xmas(g) {
      bow(g, 9, 6);
    },
  },
  back: {
    w: 16,
    h: 24,
    ax: 8,
    ay: 21,
    foot: [12, 6],
    draw(g) {
      // 통이 멀리(북쪽) — 큰 렌즈 끝이 위로 작게, 접안부가 앞
      g.rect(6, 2, 5, 3, BRASS[1]);
      g.hline(6, 10, 2, BRASS[0]);
      g.rect(7, 5, 3, 5, BRASS[2]);
      g.vline(7, 5, 9, BRASS[1]);
      tripod(g, 8, 12);
      g.rect(7, 10, 3, 2, BRASS[1]);
      g.set(8, 11, IRON[3]);
    },
    after(g) {
      shadow(g, 3, 13, 22);
    },
    xmas(g) {
      bow(g, 8, 1);
    },
  },
};

// ──────────── 19. 티크 벤치 (2칸, 4방향 — 등받이 없음: 앞·뒤 같은 그림) ────────────
const BENCH_LONG: View = {
  w: 28,
  h: 12,
  ax: 14,
  ay: 10,
  foot: [24, 6],
  draw(g) {
    for (let y = 4; y <= 6; y++) for (let x = 2; x <= 25; x++) g.set(x, y, y === 5 ? TEAK[1] : y === 4 ? TEAK[0] : TEAK[1]);
    g.hline(2, 25, 5, TEAK[2]);
    g.hline(2, 25, 7, TEAK[2]);
    g.hline(2, 25, 8, TEAK[3]);
    for (const x of [3, 4, 23, 24]) g.set(x, 9, TEAK[3]);
    g.set(3, 10, TEAK[3]);
    g.set(24, 10, TEAK[3]);
  },
  after(g) {
    shadow(g, 3, 24, 11);
  },
  xmas(g) {
    bow(g, 14, 3);
  },
};
const BENCH: Def = {
  front: BENCH_LONG,
  back: BENCH_LONG,
  side: {
    w: 16,
    h: 22,
    ax: 8,
    ay: 19,
    foot: [12, 14],
    draw(g) {
      for (let y = 4; y <= 15; y++) for (let x = 4; x <= 11; x++) g.set(x, y, x === 6 || x === 9 ? TEAK[2] : x === 11 ? TEAK[2] : TEAK[0]);
      g.hline(4, 11, 16, TEAK[2]);
      g.hline(4, 11, 17, TEAK[3]);
      g.set(5, 18, TEAK[3]);
      g.set(10, 18, TEAK[3]);
      g.set(5, 19, TEAK[3]);
      g.set(10, 19, TEAK[3]);
    },
    after(g) {
      shadow(g, 4, 11, 20);
    },
    xmas(g) {
      bow(g, 8, 3);
    },
  },
};

// ──────────── 20. 빈백 ────────────
const BEANBAG: Def = {
  dye: 0xe8a838,
  front: {
    w: 16,
    h: 16,
    ax: 8,
    ay: 13,
    foot: [12, 6],
    draw(g, { F }) {
      for (let y = 3; y <= 13; y++)
        for (let x = 1; x <= 14; x++) {
          const d = Math.hypot((x + 0.5 - 8) / 6.6, (y + 0.5 - 9) / (y < 9 ? 6 : 4.8));
          if (d > 1) continue;
          const lit = (x - 8) * -0.12 + (y - 9) * -0.18;
          const tone = d > 0.86 && y > 9 ? 3 : lit > 0.35 ? 0 : lit > -0.3 ? 1 : 2;
          g.set(x, y, F[tone]);
        }
      // 앉는 자리 움푹
      for (let x = 5; x <= 10; x++) g.set(x, 6, F[2]);
      for (let x = 6; x <= 9; x++) g.set(x, 7, F[1]);
      // 손잡이 고리
      g.set(8, 2, F[3]);
      g.set(7, 3, F[2]);
    },
    after(g) {
      shadow(g, 3, 12, 14);
    },
    xmas(g) {
      bow(g, 8, 2);
    },
  },
};

// ──────────── 21. 플라밍고 튜브 ────────────
const FLAMINGO: Def = {
  front: {
    w: 18,
    h: 20,
    ax: 9,
    ay: 17,
    foot: [12, 6],
    draw(g) {
      // 고리 (도넛)
      for (let y = 10; y <= 17; y++)
        for (let x = 1; x <= 16; x++) {
          const d = Math.hypot((x + 0.5 - 8.5) / 7.6, (y + 0.5 - 13.6) / 3.8);
          if (d > 1 || d < 0.48) continue;
          const tone = y < 12 ? 0 : d > 0.85 && y > 13 ? 3 : y > 15 ? 2 : 1;
          g.set(x, y, PINK[tone]);
        }
      // 목 (S자) · 머리 · 부리
      const neck: [number, number][] = [
        [13, 11],
        [14, 10],
        [14, 9],
        [13, 8],
        [12, 7],
        [12, 6],
        [12, 5],
        [13, 4],
        [14, 3],
      ];
      for (const [x, y] of neck) {
        g.set(x, y, PINK[1]);
        g.set(x + 1, y, PINK[2]);
      }
      g.rect(13, 2, 3, 2, PINK[0]);
      g.set(15, 3, 0x10141e);
      g.set(16, 3, 0xf6f2ea);
      g.set(16, 4, 0x2a2a2e);
      g.set(13, 2, PINK[0]);
      // 반짝 (비닐)
      g.set(4, 11, 0xffffff);
      g.set(3, 12, 0xffe8f0);
    },
    after(g) {
      shadow(g, 3, 14, 18);
    },
    xmas(g) {
      bow(g, 13, 9);
    },
  },
};

// ──────────── 22. 선박 종 ────────────
const BELL: Def = {
  front: {
    w: 18,
    h: 22,
    ax: 9,
    ay: 19,
    foot: [12, 6],
    draw(g, c) {
      const ring = has(c.v, "ring");
      // 받침 (ㄱ자 티크 기둥)
      g.vline(3, 3, 18, TEAK[1]);
      g.vline(4, 3, 18, TEAK[3]);
      g.hline(3, 14, 3, TEAK[1]);
      g.hline(4, 14, 4, TEAK[3]);
      g.rect(2, 18, 6, 2, TEAK[2]);
      g.hline(2, 7, 19, TEAK[3]);
      line(g, 5, 8, 9, 4, TEAK[2]);
      // 종 (놋쇠, 아래로 벌어짐) — 칠 때 살짝 기움
      const sx = ring ? 1 : 0;
      g.vline(11, 5, 5, IRON[2]);
      for (let y = 6; y <= 13; y++) {
        const half = y < 8 ? 2 : y < 11 ? 3 : y < 13 ? 4 : 5;
        const off = ring ? Math.round(((y - 6) / 7) * sx) : 0;
        for (let x = 11 - half; x <= 11 + half - 1; x++) g.set(x + off, y, x <= 11 - half + 1 ? BRASS[0] : x >= 11 + half - 2 ? BRASS[3] : BRASS[1]);
      }
      g.hline(6 + (ring ? 1 : 0), 15 + (ring ? 1 : 0), 13, BRASS[3]);
      g.set(11, 14, IRON[2]);
      // 종 줄 (매듭)
      g.vline(11 - (ring ? 1 : 0), 15, 17, ROPE[1]);
      g.set(11 - (ring ? 1 : 0), 17, ROPE[2]);
    },
    after(g, c) {
      if (has(c.v, "ring")) {
        g.set(16, 7, 0xfff2b8);
        g.set(17, 6, 0xfff2b8);
        g.set(16, 11, 0xfff2b8);
      }
      shadow(g, 3, 14, 20);
    },
    xmas(g) {
      bow(g, 9, 2);
    },
  },
};

// ──────────── 23. 항해 지구본 ────────────
const GLOBE: Def = {
  front: {
    w: 16,
    h: 22,
    ax: 8,
    ay: 19,
    foot: [12, 6],
    draw(g, c) {
      const spin = has(c.v, "f1") ? 3 : 0;
      // 받침 (티크 세 다리)
      line(g, 8, 14, 4, 19, TEAK[2]);
      line(g, 8, 14, 12, 19, TEAK[3]);
      g.vline(8, 14, 18, TEAK[1]);
      g.hline(6, 10, 14, TEAK[1]);
      // 지구 (바다 · 대륙)
      for (let y = 2; y <= 13; y++)
        for (let x = 2; x <= 13; x++) {
          const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 7.8);
          if (d > 5.6) continue;
          const land = Math.sin((x + spin) * 0.9) + Math.cos(y * 1.1 + (x + spin) * 0.3) > 0.9;
          const lit = (x - 8) * -0.15 + (y - 7.8) * -0.15;
          const tone = d > 4.8 ? 2 : lit > 0.4 ? 0 : 1;
          g.set(x, y, land ? [0xc8e08a, 0x8ab85a, 0x5a8a3a][tone] : [0x9ad4f4, 0x5aa8dc, 0x3a7ab4][tone]);
        }
      // 놋쇠 자오선 링 (오른쪽 반원) · 축
      for (let a = -90; a <= 90; a += 8) {
        const r = (a * Math.PI) / 180;
        g.set(Math.round(8 + Math.cos(r) * 6.6), Math.round(7.8 + Math.sin(r) * 6.6), BRASS[1]);
      }
      g.set(8, 1, BRASS[2]);
      g.set(8, 14, BRASS[2]);
    },
    after(g) {
      shadow(g, 4, 12, 20);
    },
    xmas(g) {
      bow(g, 8, 13);
    },
  },
};

// ──────────── 24. 티키 횃불 ────────────
const TIKI: Def = {
  front: {
    w: 14,
    h: 28,
    ax: 7,
    ay: 25,
    foot: [12, 6],
    noSnow: false,
    draw(g) {
      // 대나무 기둥 (마디)
      for (let y = 9; y <= 24; y++) {
        g.set(6, y, (y - 9) % 5 === 0 ? BAMBOO[3] : BAMBOO[1]);
        g.set(7, y, (y - 9) % 5 === 0 ? BAMBOO[3] : BAMBOO[2]);
      }
      g.set(5, 25, IRON[2]);
      g.set(8, 25, IRON[2]);
      // 횃불 통 (짠 바구니)
      for (let y = 5; y <= 8; y++) {
        const half = y < 7 ? 3 : 2;
        for (let x = 7 - half; x <= 6 + half; x++) g.set(x, y, (x + y) % 2 ? BAMBOO[1] : BAMBOO[3]);
      }
      g.hline(4, 9, 5, BAMBOO[0]);
    },
    after(g, c) {
      if (has(c.v, "off")) {
        g.set(6, 4, 0x3a3a3a);
        g.set(7, 4, 0x3a3a3a);
      } else {
        const f = has(c.v, "f1") ? 1 : 0;
        g.set(6, 4, FLAME[2]);
        g.set(7, 4, FLAME[2]);
        g.set(5, 4, FLAME[3]);
        g.set(8, 4, FLAME[3]);
        g.set(6, 3, FLAME[1]);
        g.set(7, 3, FLAME[1]);
        g.set(6 + f, 2, FLAME[1]);
        g.set(6 + f, 1, FLAME[0]);
        g.set(7 - f, 2, FLAME[2]);
        c.lights.push({ x: 7, y: 3, c: 0xffa848, r: 11 });
      }
      shadow(g, 4, 9, 26);
    },
    xmas(g) {
      bow(g, 7, 10);
    },
  },
};

// ──────────── 25. 피크닉 매트 (2칸, 바닥) ────────────
const MAT: Def = {
  dye: 0xd84a4a,
  front: {
    w: 30,
    h: 12,
    ax: 15,
    ay: 9,
    foot: [24, 6],
    draw(g, { F }) {
      // 깅엄 체크 (천 색 · 크림 · 섞인 칸)
      for (let y = 4; y <= 9; y++)
        for (let x = 3; x <= 26; x++) {
          const a = Math.floor((x - 3) / 2) % 2;
          const b = Math.floor((y - 4) / 2) % 2;
          const tone = y === 9 ? 2 : 0;
          g.set(x, y, a && b ? pick(F, tone + 1) : a || b ? mix(pick(F, tone), CREAM[tone], 0.5) : pick(CREAM, tone));
        }
      // 술 (양끝)
      for (let y = 4; y <= 9; y += 2) {
        g.set(2, y, CREAM[2]);
        g.set(27, y, CREAM[2]);
      }
      // 과일 바구니 (오른쪽)
      for (let y = 4; y <= 7; y++) for (let x = 18; x <= 23; x++) g.set(x, y, (x + y) % 2 ? BAMBOO[1] : BAMBOO[2]);
      g.hline(18, 23, 4, BAMBOO[0]);
      g.set(19, 3, 0xe8503a);
      g.set(20, 3, 0xd8402a);
      g.set(21, 2, 0xffe04a);
      g.set(22, 3, 0xffd03a);
      g.set(20, 2, 0x9a5ac8);
      g.set(19, 2, 0x7a3ab0);
      line(g, 18, 4, 21, 1, BAMBOO[3]);
      line(g, 21, 1, 23, 4, BAMBOO[3]);
      // 컵 둘
      g.rect(7, 4, 2, 2, PORC[1]);
      g.set(7, 4, 0xff9a3a);
      g.rect(11, 5, 2, 2, PORC[1]);
      g.set(11, 5, 0xe8503a);
    },
    after(g) {
      shadow(g, 3, 26, 10, 40);
    },
    xmas(g) {
      bow(g, 21, 1);
    },
  },
};

// ──────────── 26. 통발 더미 ────────────
function trap(g: Grid, x0: number, y0: number, w: number, h: number): void {
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const edge = x === x0 || x === x0 + w - 1 || y === y0 || y === y0 + h - 1;
      if (edge) g.set(x, y, y === y0 ? 0x5a9a7a : 0x2e5a48);
      else if ((x + y) % 2 === 0) g.set(x, y, 0x3a7a5e);
    }
  g.hline(x0, x0 + w - 1, y0, 0x7ab89a);
}
const CRABPOT: Def = {
  front: {
    w: 18,
    h: 18,
    ax: 9,
    ay: 15,
    foot: [12, 6],
    draw(g) {
      trap(g, 2, 9, 9, 6);
      trap(g, 4, 4, 8, 5);
      // 부표 (주황 · 흰 띠)
      for (let y = 9; y <= 14; y++)
        for (let x = 11; x <= 15; x++) {
          const d = Math.hypot((x + 0.5 - 13.5) / 2.5, (y + 0.5 - 12) / 3);
          if (d > 1) continue;
          g.set(x, y, y === 11 ? 0xffffff : x < 13 ? 0xffa25a : x > 14 ? 0xc8562a : 0xff7a3a);
        }
      g.vline(13, 7, 8, ROPE[2]);
      // 꽃게
      g.rect(1, 14, 3, 1, 0xe8503a);
      g.set(1, 13, 0xff7a5a);
      g.set(3, 13, 0xff7a5a);
      g.set(1, 15, 0xb8362a);
      g.set(3, 15, 0xb8362a);
    },
    after(g) {
      shadow(g, 2, 15, 16);
    },
    xmas(g) {
      bow(g, 8, 3);
    },
  },
};

// ──────────── 27. 갈매기 계선주 ────────────
const BOLLARD: Def = {
  front: {
    w: 16,
    h: 22,
    ax: 8,
    ay: 19,
    foot: [12, 6],
    draw(g, c) {
      const turn = has(c.v, "turn");
      // 받침판 · 쇠 기둥 · 모자
      g.rect(3, 17, 10, 2, IRON[2]);
      g.hline(3, 12, 17, IRON[1]);
      g.set(4, 18, IRON[0]);
      g.set(11, 18, IRON[0]);
      for (let y = 10; y <= 16; y++) for (let x = 5; x <= 10; x++) g.set(x, y, x === 5 ? IRON[0] : x >= 9 ? IRON[3] : IRON[1]);
      g.rect(4, 8, 8, 2, IRON[1]);
      g.hline(4, 11, 8, IRON[0]);
      // 감은 밧줄 (한 번 감고 끝이 늘어짐)
      g.hline(5, 10, 12, ROPE[0]);
      g.hline(5, 10, 13, ROPE[2]);
      g.set(11, 13, ROPE[1]);
      g.set(12, 14, ROPE[1]);
      g.set(12, 15, ROPE[2]);
      // 갈매기 (왼쪽을 보고 앉음 · v "turn" = 고개를 오른쪽으로)
      g.rect(5, 4, 7, 4, 0xfafafa);
      g.hline(6, 11, 3, 0xffffff);
      g.hline(6, 11, 7, 0xd8dee8);
      g.rect(8, 4, 4, 2, 0x9aa4b2);
      g.hline(8, 11, 4, 0xb8c0cc);
      g.set(12, 5, 0x3a3e48);
      g.set(12, 6, 0x3a3e48);
      g.set(7, 8, 0xffa63a);
      g.set(10, 8, 0xffa63a);
      const hx = turn ? 9 : 4;
      g.rect(hx, 1, 3, 3, 0xffffff);
      g.set(hx + 1, 1, 0xffffff);
      g.set(turn ? hx + 3 : hx - 1, 2, 0xffc23a);
      g.set(turn ? hx + 2 : hx, 2, 0x1a1d24);
    },
    after(g) {
      shadow(g, 3, 12, 20);
    },
    xmas(g) {
      // 갈매기에게 산타 모자
      g.set(4, 0, 0xe8503a);
      g.set(5, 0, 0xe8503a);
      g.set(6, 0, 0xe8503a);
      g.set(7, -1, 0xffffff);
    },
  },
};

// ──────────── 28. 축음기 ────────────
const PHONO: Def = {
  front: {
    w: 20,
    h: 22,
    ax: 9,
    ay: 19,
    foot: [12, 6],
    draw(g) {
      // 상자
      for (let y = 13; y <= 18; y++) for (let x = 3; x <= 13; x++) g.set(x, y, x === 13 ? MAHOG[3] : y === 13 ? MAHOG[0] : MAHOG[1]);
      g.hline(3, 13, 18, MAHOG[3]);
      g.set(3, 13, BRASS[1]);
      g.set(13, 13, BRASS[2]);
      g.set(5, 16, BRASS[1]);
      // 레코드 · 바늘 팔
      g.hline(5, 10, 12, 0x2a2a30);
      g.hline(6, 9, 11, 0x3a3a44);
      g.set(7, 11, 0xe8503a);
      line(g, 12, 12, 9, 10, STEEL[2]);
      // 나팔 (놋쇠 꽃 모양 — 오른쪽 위로 벌어짐)
      line(g, 11, 11, 12, 8, BRASS[2]);
      for (let i = 0; i <= 5; i++) {
        const cx = 13 + Math.round(i * 0.5);
        const cy = 7 - i;
        const half = 1 + Math.floor(i * 0.7);
        for (let x = cx - half; x <= cx + half; x++) g.set(x, cy, x === cx - half ? BRASS[0] : x === cx + half ? BRASS[3] : i === 5 ? 0x8a5e26 : BRASS[1]);
      }
      g.hline(12, 19 - 1, 1 + 1, BRASS[0]);
    },
    after(g, c) {
      if (has(c.v, "on")) {
        const f = has(c.v, "f1") ? 1 : 0;
        g.set(17, 1 + f, 0xffffff);
        g.set(16, 1 + f, 0xffffff);
        g.set(17, 0 + f, 0xffffff);
        g.set(3, 4 - f, 0xfff2b8);
        g.set(3, 3 - f, 0xfff2b8);
        g.set(4, 3 - f, 0xfff2b8);
      }
      shadow(g, 3, 13, 20);
    },
    xmas(g) {
      bow(g, 8, 16);
    },
  },
};

// ──────────── 29. 갑판 크리스마스 트리 (계절) ────────────
const XMASTREE: Def = {
  front: {
    w: 18,
    h: 26,
    ax: 9,
    ay: 23,
    foot: [12, 6],
    noSnow: true,
    draw(g, c) {
      // 통 (빨강 · 금 띠)
      for (let y = 18; y <= 23; y++) for (let x = 5; x <= 12; x++) g.set(x, y, x === 12 ? RED[3] : x <= 6 ? RED[0] : RED[1]);
      g.hline(5, 12, 20, BRASS[1]);
      // 나무 (세 층)
      const tiers: [number, number, number][] = [
        [4, 9, 4],
        [8, 13, 6],
        [12, 17, 7],
      ];
      for (const [y0, y1, maxHalf] of tiers)
        for (let y = y0; y <= y1; y++) {
          const half = Math.round(((y - y0 + 1) / (y1 - y0 + 1)) * maxHalf);
          for (let x = 9 - half; x <= 8 + half; x++) g.set(x, y, x < 7 ? LEAF[1] : x > 10 ? LEAF[3] : LEAF[2]);
        }
      // 눈 얹힘
      if (c.snowy) for (const [y0, , mh] of tiers) g.hline(9 - Math.round(mh * 0.3), 8 + Math.round(mh * 0.3), y0 + 1, SNOW);
      // 별
      g.set(9, 1, 0xfff6a0);
      g.set(8, 2, 0xffd04a);
      g.set(9, 2, 0xffffff);
      g.set(10, 2, 0xffd04a);
      g.set(9, 3, 0xffd04a);
      // 장식 방울
      for (const [x, y, i] of [
        [7, 7, 0],
        [10, 10, 2],
        [6, 12, 3],
        [11, 15, 0],
        [5, 16, 2],
        [9, 13, 1],
      ] as const) {
        g.set(x, y, BULBS[i]);
        c.lights.push({ x, y, c: BULBS[i], r: 3 });
      }
      c.lights.push({ x: 9, y: 2, c: 0xffe27a, r: 7 });
    },
    after(g) {
      shadow(g, 5, 12, 24);
    },
  },
};

// ──────────── 30. 갑판 눈사람 (계절) ────────────
const SNOWMAN: Def = {
  front: {
    w: 16,
    h: 24,
    ax: 8,
    ay: 21,
    foot: [12, 6],
    noSnow: true,
    draw(g) {
      const ball = (cx: number, cy: number, r: number) => {
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
            const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            if (d > r) continue;
            const lit = (x - cx) * -0.3 + (y - cy) * -0.4;
            g.set(x, y, d > r - 1 && y > cy ? 0xb8c8dc : lit > 0.8 ? 0xffffff : lit > -0.6 ? 0xeef4fc : 0xd2deec);
          }
      };
      ball(8, 16.5, 5);
      ball(8, 9, 3.6);
      // 선장 모자 (검은 챙 · 흰 윗면 · 금 닻 배지)
      g.hline(4, 11, 6, 0x22252a);
      g.rect(5, 3, 6, 3, 0xf6f6f8);
      g.hline(5, 10, 3, 0xffffff);
      g.hline(5, 10, 5, 0x2a2d34);
      g.set(8, 4, BRASS[1]);
      // 얼굴 · 당근 코 · 목도리
      g.set(6, 8, 0x22252a);
      g.set(9, 8, 0x22252a);
      g.set(8, 9, 0xff8a3a);
      g.set(9, 9, 0xe8702a);
      g.hline(5, 11, 12, 0xe8503a);
      g.vline(10, 13, 15, 0xb8362a);
      g.set(8, 15, 0x22252a);
      g.set(8, 17, 0x22252a);
      // 나뭇가지 팔
      line(g, 4, 13, 1, 11, 0x7a5232);
      line(g, 12, 13, 14, 10, 0x7a5232);
    },
    after(g) {
      shadow(g, 3, 12, 22);
    },
  },
};

const DEFS: Record<YachtShopFurnId, Def> = {
  yf_sunbed: SUNBED,
  yf_parasol: PARASOL,
  yf_bar: BAR,
  yf_grill: GRILL,
  yf_hammock: HAMMOCK,
  yf_jacuzzi: JACUZZI,
  yf_sofa: SOFA,
  yf_palm: PALM,
  yf_hydrangea: HYDRANGEA,
  yf_lightpole: LIGHTPOLE,
  yf_cooler: COOLER,
  yf_rodcase: RODCASE,
  yf_lifering: LIFERING,
  yf_anchor: ANCHOR,
  yf_surfrack: SURFRACK,
  yf_trophy: TROPHY,
  yf_trophy_gold: TROPHY_GOLD,
  yf_telescope: TELESCOPE,
  yf_bench: BENCH,
  yf_beanbag: BEANBAG,
  yf_flamingo: FLAMINGO,
  yf_bell: BELL,
  yf_globe: GLOBE,
  yf_tiki: TIKI,
  yf_mat: MAT,
  yf_crabpot: CRABPOT,
  yf_bollard: BOLLARD,
  yf_phono: PHONO,
  yf_xmastree: XMASTREE,
  yf_snowman: SNOWMAN,
};
export const YACHT_SHOP_FURN_IDS = Object.keys(DEFS) as YachtShopFurnId[];
/** 4방향 가구인가 (옆·뒤 그림이 있음) */
export const yachtShopFurnSpins = (id: YachtShopFurnId) => !!DEFS[id].side;
/** 천 기본 색 (염색 안 했을 때 — 없으면 염색 안 되는 가구) */
export const yachtShopFurnDye = (id: YachtShopFurnId): Color | null => DEFS[id].dye ?? null;

/** 갑판 가구 그림 (원점 = 차지 칸 가운데 아랫줄) */
export function yachtShopFurniture(id: YachtShopFurnId, dir: YfDir = 0, opts: YfOpts = {}): YfArt {
  const def = DEFS[id];
  const concept = opts.concept ?? "default";
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const mirror = dir === 3;
  const view = (dir === 1 || dir === 3 ? def.side : dir === 2 ? def.back : def.front) ?? def.front;
  const c: Ctx = { F: cloth(opts.dye ?? def.dye ?? 0x808080), v: opts.v ?? "", xmas, snowy, lights: [] };
  // 12/10 여백 3 (2였을 때 축음기 나팔 끝·크리스마스 계선주 갈매기 장식이 칸 끝에 닿아 잘렸다 — yachtShopClip.test)
  const M = 3;
  const pg = new PadGrid(view.w, view.h, M);
  view.draw(pg, c);
  if (snowy && !view.noSnow) {
    const flat = plain(pg);
    snowTop(flat, id.length * 7 + dir);
    pg.px.set(flat.px);
  }
  if (xmas && view.xmas) view.xmas(pg, c);
  toneOutline(pg);
  view.after?.(pg, c);
  let g: Grid = plain(pg);
  const W = pg.w;
  let lights = c.lights.map((l) => ({ ...l, x: l.x + M, y: l.y + M }));
  let ax = view.ax + M;
  if (mirror) {
    g = g.mirrored();
    ax = W - 1 - ax;
    lights = lights.map((l) => ({ ...l, x: W - 1 - l.x }));
  }
  return { g, ax, ay: view.ay + M, lights, foot: { w: view.foot[0], h: view.foot[1] } };
}

// ═══════════════════════ 깃발 ═══════════════════════

export type YachtFlagId = "yg_moon" | "yg_pirate" | "yg_rainbow" | "yg_signal" | "yg_fish" | "yg_check" | "yg_heart" | "yg_star" | "yg_sakura" | "yg_anchor" | "yg_trophy" | "yg_xmas";
export const YACHT_FLAG_IDS: readonly YachtFlagId[] = ["yg_moon", "yg_pirate", "yg_rainbow", "yg_signal", "yg_fish", "yg_check", "yg_heart", "yg_star", "yg_sakura", "yg_anchor", "yg_trophy", "yg_xmas"];

const FW = 12;
const FH = 8;
/** 깃발 무늬 (펴진 상태 FW×FH 좌표 → 색, null = 바탕) */
function flagPaint(id: YachtFlagId, x: number, y: number): Color {
  const inRect = (x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  switch (id) {
    case "yg_moon": {
      const d = Math.hypot(x + 0.5 - 5, y + 0.5 - 3.2);
      const d2 = Math.hypot(x + 0.5 - 6.2, y + 0.5 - 2.6);
      if (d < 2.4 && d2 > 2) return 0xf6d070;
      if (y === 6 && (x + 1) % 4 < 2) return 0xa8d8f0;
      if (y === 5 && (x + 1) % 4 === 2) return 0xa8d8f0;
      return 0x24407a;
    }
    case "yg_pirate": {
      // 고양이 해골 (귀 둘) + X 뼈
      if ((x === 4 || x === 7) && y === 1) return 0xf6f2ea;
      if (inRect(4, 2, 7, 4)) return (x === 5 || x === 6) && y === 3 ? 0x1a1a20 : 0xf6f2ea;
      if (y === 5 && (x === 5 || x === 6)) return 0xf6f2ea;
      if ((x - 2 === y - 4 || 9 - x === y - 4) && y >= 5 && y <= 7 && (x <= 3 || x >= 8)) return 0xe8e2d4;
      return 0x1e1e26;
    }
    case "yg_rainbow":
      return [0xe8503a, 0xff9a3a, 0xffd84a, 0x5ac85a, 0x4aa8f0, 0x5a6ae8, 0x9a5ae0, 0x9a5ae0][y];
    case "yg_signal":
      return [0xe8503a, 0xffd84a, 0x3a78c8, 0xffffff][Math.floor(x / 3) % 4];
    case "yg_fish": {
      const d = Math.hypot((x + 0.5 - 6) / 3.2, (y + 0.5 - 4) / 1.7);
      if (d < 1) return x === 8 && y === 3 ? 0x1a1a20 : y < 4 ? 0xffa23a : 0xff7a2a;
      if (x >= 2 && x <= 3 && Math.abs(y + 0.5 - 4) <= 3.5 - x + 1.5) return 0xff8a3a;
      return 0x8ad0f0;
    }
    case "yg_check":
      return (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? 0x1a1a20 : 0xffffff;
    case "yg_heart": {
      const hx = (x + 0.5 - 6) / 3;
      const hy = (y + 0.5 - 3.6) / 3;
      const v = Math.pow(hx * hx + hy * hy - 0.36, 3) - hx * hx * Math.pow(-hy, 3) * 1.2;
      return v < 0 ? (y < 3 && x < 6 ? 0xff7a8a : 0xe8384a) : 0xffc8dc;
    }
    case "yg_star": {
      for (const [sx, sy] of [
        [3, 2],
        [8, 3],
        [5, 6],
      ] as const)
        if ((x === sx && Math.abs(y - sy) <= 1) || (y === sy && Math.abs(x - sx) <= 1)) return x === sx && y === sy ? 0xffffff : 0xffe27a;
      return 0x3a2a6a;
    }
    case "yg_sakura": {
      for (const [cx, cy] of [
        [4, 3],
        [8, 5],
      ] as const) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < 0.8) return 0xffd04a;
        if (d < 2.1 && (Math.round(Math.atan2(y + 0.5 - cy, x + 0.5 - cx) * 2.5) + 10) % 2 === 0) return 0xffffff;
        if (d < 2.1) return 0xfff0f6;
      }
      return 0xffb8d0;
    }
    case "yg_anchor": {
      if (x === 6 && y >= 1 && y <= 6) return 0xd8384a;
      if (y === 2 && x >= 4 && x <= 8) return 0xd8384a;
      if (y === 6 && x >= 4 && x <= 8) return 0xd8384a;
      if (y === 5 && (x === 3 || x === 9)) return 0xd8384a;
      if (y === 0 && x === 6) return 0xd8384a;
      return 0xf8f6f0;
    }
    case "yg_trophy": {
      // 금실 트로피 + 월계수 (남색 바탕은 피하고 짙은 자주)
      if (inRect(5, 1, 7, 3)) return y === 1 ? 0xfff0a8 : 0xf2c45a;
      if ((x === 4 || x === 8) && y === 2) return 0xf2c45a;
      if (x === 6 && y === 4) return 0xc8913a;
      if (inRect(5, 5, 7, 5)) return 0xf2c45a;
      if ((x === 2 || x === 10) && y >= 2 && y <= 5) return 0x8ad86a;
      if ((x === 3 || x === 9) && (y === 1 || y === 6)) return 0x8ad86a;
      return 0x6a1e3a;
    }
    case "yg_xmas": {
      if (y === 3 || y === 4) return x === 5 || x === 6 ? 0xffd04a : 0xe8384a;
      if (x === 5 || x === 6) return 0xe8384a;
      if ((x === 3 && y === 6) || (x === 8 && y === 1)) return 0xffd04a;
      return 0x2a7a46;
    }
  }
}
export type FlagArt = { g: Grid; ax: number; ay: number; lights: YachtLight[] };
/** 깃발 (frame 0~2 펄럭임). 원점 = 깃대 아래 끝 — 깃대는 위로 7px, 깃발은 깃대 오른쪽(뱃머리 쪽 바람을 받아 고물로 날리게 뒤집어 쓴다) */
export function yachtFlagArt(id: YachtFlagId, frame = 0): FlagArt {
  const g = new PadGrid(FW + 4, FH + 10, 3);
  const lights: YachtLight[] = [];
  // 깃대 (은색) · 꼭지 금 방울
  g.vline(1, 2, FH + 8, STEEL[2]);
  g.set(1, 1, BRASS[1]);
  if (id === "yg_signal") {
    // 만선기 줄은 마스트에 매는 작은 삼각기 하나만 (줄은 yachtSignalLine)
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5 - y; x++) g.set(2 + x, 2 + y, [0xe8503a, 0xffd84a, 0x3a78c8][y % 3]);
  } else {
    for (let x = 0; x < FW; x++) {
      const amp = (x / FW) * 1.6;
      const ph = x * 0.62 - frame * 2.1;
      const off = Math.round(Math.sin(ph) * amp);
      const slope = Math.cos(ph);
      for (let y = 0; y < FH; y++) {
        // 끝이 살짝 좁아지는 깃발 (오른쪽 끝 두 열은 위아래 한 줄씩 짧다)
        if (x >= FW - 2 && (y === 0 || y === FH - 1) && (x + frame) % 2 === 0) continue;
        const c = flagPaint(id, x, y);
        const shade = slope > 0.55 ? mix(c, 0xffffff, 0.14) : slope < -0.55 ? mix(c, 0x1a1d2e, 0.22) : c;
        g.set(2 + x, 2 + y + off, shade);
      }
    }
  }
  toneOutline(g, 0.35);
  // 깃대는 테 위로 다시 (가늘게)
  g.vline(1, 2, FH + 8, STEEL[2]);
  g.set(1, FH + 9, 0);
  g.set(0, FH + 8, 0);
  g.set(2, FH + 8, 0);
  if (id === "yg_star" || id === "yg_trophy") lights.push({ x: 7 + 3, y: 5 + 3, c: id === "yg_star" ? 0xfff2b8 : 0xffe08a, r: 5 });
  return { g: plain(g), ax: 1 + 3, ay: FH + 8 + 3, lights };
}
/** 만선기 줄: (x0,y0) 마스트 꼭대기 → (x1,y1) 뱃머리 끝, 처진 줄에 삼각기를 촘촘히 (배 그림 층에 직접) */
export function yachtSignalLine(g: Grid, x0: number, y0: number, x1: number, y1: number, frame = 0): void {
  const n = Math.max(2, Math.abs(x1 - x0));
  const cols = [0xe8503a, 0xffd84a, 0x3a78c8, 0xffffff, 0x3aa86a];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 3);
    blend(g, x, y, 0x4a4a52, 220);
    if (i % 4 === 2 && i < n - 1) {
      const c = cols[k++ % cols.length];
      const sw = (i + frame) % 2;
      g.set(x, y + 1, c);
      g.set(x + 1, y + 1, c);
      g.set(x, y + 2, mix(c, 0x1a1d2e, 0.2));
      if (sw) g.set(x + 1, y + 2, mix(c, 0x1a1d2e, 0.3));
    }
  }
}

// ═══════════════════════ 선체 염색 · 무늬 ═══════════════════════

/** 포인트 띠 색이 선체 색과 너무 비슷하면 밝게/어둡게 밀어 구분한다 (염색 결과는 그대로 저장, 그릴 때만) */
export function contrastAccent(hull: Color, accent: Color): Color {
  if (!near(hull, accent, 64)) return accent;
  return lum(hull) > 0.55 ? mix(accent, 0x1a1d2e, 0.55) : mix(accent, 0xfff8ea, 0.6);
}
/** 무늬 색: 선체와 비슷하면 반대쪽 밝기로 */
function ink(hull: Color, want: Color): Color {
  if (!near(hull, want, 80)) return want;
  return lum(hull) > 0.5 ? mix(want, 0x1a1d2e, 0.6) : mix(want, 0xffffff, 0.65);
}

/** 선체 염색 자리: layer 0 = hull 층 · 1 = front 층, tone 0~3 (cloth 명암 단계) — 무늬는 이 자리에만, 이 명암을 따라 칠한다 */
export type HullMask = { w: number; h: number; tone: Int8Array; layer: Int8Array; band: { x0: number; x1: number; top: Int16Array; bot: Int16Array } };
const KEY_A = 0xe02060;
const KEY_B = 0x20a0e0;
export function yachtHullMask(tier: YachtTier, design: YachtDesign): HullMask {
  const a = yachtArt(tier, { design, hull: KEY_A, concept: "default" });
  const b = yachtArt(tier, { design, hull: KEY_B, concept: "default" });
  const { w, h } = a;
  const tone = new Int8Array(w * h).fill(-1);
  const layer = new Int8Array(w * h).fill(-1);
  const CA = cloth(KEY_A);
  const scan = (ga: Grid, gb: Grid, li: number) => {
    for (let i = 0; i < w * h; i++) {
      const va = ga.px[i];
      const vb = gb.px[i];
      if ((va & 255) < 200 || va === vb) continue;
      const c = va >>> 8;
      let best = 0;
      let bd = 1e9;
      for (let k = 0; k < 4; k++) {
        const d = Math.abs(((c >> 16) & 255) - ((CA[k] >> 16) & 255)) + Math.abs(((c >> 8) & 255) - ((CA[k] >> 8) & 255)) + Math.abs((c & 255) - (CA[k] & 255));
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      tone[i] = best;
      layer[i] = li;
    }
  };
  scan(a.hull, b.hull, 0);
  scan(a.front, b.front, 1);
  // 옆구리 띠: 열마다 갑판 남쪽 줄 아래의 선체 픽셀 (상부 구조물 제외)
  const top = new Int16Array(w).fill(-1);
  const bot = new Int16Array(w).fill(-1);
  let x0 = w;
  let x1 = -1;
  const deckS = (x: number) => a.deckSpan(x)?.[1] ?? a.hullBox.y + Math.round(a.hullBox.h * 0.55);
  for (let x = 0; x < w; x++) {
    const ds = deckS(x);
    for (let y = 0; y < h; y++) {
      if (tone[y * w + x] < 0 || y <= ds) continue;
      if (top[x] < 0) top[x] = y;
      bot[x] = y;
    }
    if (top[x] >= 0) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
    }
  }
  return { w, h, tone, layer, band: { x0, x1, top, bot } };
}

export type YachtDecalId = "yd_wave" | "yd_flame" | "yd_stars" | "yd_shark" | "yd_rainbow" | "yd_scale" | "yd_hibiscus" | "yd_check" | "yd_bolt" | "yd_dots" | "yd_ribbon" | "yd_goldvine";
export const YACHT_DECAL_IDS: readonly YachtDecalId[] = ["yd_wave", "yd_flame", "yd_stars", "yd_shark", "yd_rainbow", "yd_scale", "yd_hibiscus", "yd_check", "yd_bolt", "yd_dots", "yd_ribbon", "yd_goldvine"];

/** 무늬 한 픽셀: 옆구리 띠 안 좌표 (x 그림 좌표, u 고물 0 → 뱃머리 1, v 위 0 → 아래 1, j 띠 위에서 몇 번째 줄, H 띠 높이) → 색 또는 null */
function decalPx(id: YachtDecalId, hull: Color, x: number, y: number, u: number, v: number, j: number, H: number, L: number): Color | null {
  switch (id) {
    case "yd_wave": {
      const w1 = Math.round(H * 0.42 + Math.sin(x * 0.42) * 1.4);
      const w2 = Math.round(H * 0.72 + Math.sin(x * 0.42 + 1.3) * 1.4);
      if (j === w1) return ink(hull, 0x3ab0c8);
      if (j === w2) return ink(hull, 0x2a7ab8);
      return null;
    }
    case "yd_flame": {
      // 뱃머리(오른쪽)에서 고물 쪽으로 혀를 내민 불꽃
      const reach = L * (0.34 + 0.16 * Math.sin(j * 1.25 + 0.7) + 0.06 * Math.sin(j * 2.9));
      const into = (u - (1 - reach / L)) * L;
      if (into < 0) return null;
      if (into < 3) return ink(hull, 0xe8402a);
      if (into < 7) return 0xff8a2a;
      return 0xffd23a;
    }
    case "yd_stars": {
      const cell = 7;
      const cx = Math.floor(x / cell);
      const cy = Math.floor(j / 4);
      if (hash(cx, cy, 31) > 0.25 + u * 0.55) return null;
      const sx = cx * cell + 2 + Math.floor(hash(cx, cy, 32) * 3);
      const sy = cy * 4 + 1;
      const big = hash(cx, cy, 33) < 0.4;
      if (x === sx && j === sy) return lum(hull) > 0.7 ? 0xf2b83a : 0xffffff;
      if (big && ((x === sx && Math.abs(j - sy) === 1) || (j === sy && Math.abs(x - sx) === 1))) return ink(hull, 0xffe27a);
      return null;
    }
    case "yd_shark": {
      // 뱃머리 끝 L*0.18 구간: 입 (빨강 속 · 흰 이빨 톱니) + 그 뒤 위쪽 눈
      const fromBow = (1 - u) * L;
      const mouthLen = Math.max(16, L * 0.2);
      const mid = H * 0.55;
      const open = Math.pow(Math.max(0, 1 - fromBow / mouthLen), 0.7) * H * 0.4 + 0.6;
      if (fromBow < mouthLen && Math.abs(j - mid) <= open) {
        // 위·아래 이빨 (톱니 세모) · 안쪽 짙은 빨강
        const e = open - Math.abs(j - mid);
        const k = Math.floor(fromBow) % 3;
        if (e < 1 && k !== 2) return 0xffffff;
        if (e < 2 && k === 1) return 0xffffff;
        return e > 2.5 ? 0x5a1420 : 0x9a2232;
      }
      if (fromBow < mouthLen + 2 && Math.abs(j - mid) < 0.6) return 0x5a1420;
      const ex = mouthLen + 4;
      const ey = H * 0.28;
      const d = Math.hypot(fromBow - ex, (j - ey) * 1.1);
      if (d < 1) return 0x10141e;
      if (d < 2.2) return 0xffffff;
      return null;
    }
    case "yd_rainbow": {
      if (v < 0.42) return null;
      const k = Math.min(4, Math.floor(((v - 0.42) / 0.58) * 5));
      return [0xe8503a, 0xff9a3a, 0xffd84a, 0x5ac85a, 0x4a8af0][k];
    }
    case "yd_scale": {
      const row = Math.floor(j / 3);
      const col = Math.floor((x + (row % 2) * 2) / 4);
      const lx = (x + (row % 2) * 2) - col * 4;
      const ly = j - row * 3;
      if (ly === 2 && lx >= 1 && lx <= 2) return ink(hull, 0x4a9ab8);
      if (ly === 1 && (lx === 0 || lx === 3)) return ink(hull, 0x4a9ab8);
      if (ly === 0 && lx === 1 && hash(col, row, 7) < 0.3) return 0xe8faff;
      return null;
    }
    case "yd_hibiscus": {
      for (const fu of [0.28, 0.52, 0.76]) {
        const cx = Math.round(fu * L);
        const cy = Math.round(H * 0.4);
        const dx = x - cx;
        const dy = (j - cy) * 1.15;
        const d = Math.hypot(dx, dy);
        const lx = (Math.floor(u * L) - cx) + 0;
        void lx;
        if (d < 1.1) return 0xffe04a;
        if (d < 2) return 0xa8183a;
        if (d < 5.6) {
          const a = Math.atan2(dy, dx);
          const petal = Math.cos(a * 5) * 1.1 + 4.5;
          if (d < petal) return d < 3.4 ? ink(hull, 0xe8385a) : ink(hull, 0xff7a96);
        }
        // 잎 (꽃 양옆 아래)
        if (Math.abs(dx) >= 5 && Math.abs(dx) <= 8 && j - cy >= 1 && j - cy <= 3 && Math.abs(dx) - 5 <= j - cy) return 0x3a9a4a;
      }
      return null;
    }
    case "yd_check": {
      if (u < 0.62) return null;
      const fade = (u - 0.62) / 0.38;
      const cx = Math.floor(x / 2);
      const cy = Math.floor(j / 2);
      if (fade < 0.35 && hash(cx, cy, 51) > fade / 0.35) return null;
      return (cx + cy) % 2 ? 0x1a1a20 : 0xffffff;
    }
    case "yd_bolt": {
      // 고물 → 뱃머리 지그재그 (두께 2, 흰 테)
      const seg = L / 5;
      const k = Math.floor(((u * L) % (seg * 2)) / seg);
      const f = ((u * L) % seg) / seg;
      const yc = H * (k === 0 ? 0.25 + f * 0.5 : 0.75 - f * 0.5);
      const d = Math.abs(j - yc);
      if (u < 0.08 || u > 0.94) return null;
      if (d < 1.1) return ink(hull, 0xffd23a);
      if (d < 1.9) return 0xffffff;
      return null;
    }
    case "yd_dots": {
      const cell = 6;
      const row = Math.floor(j / cell);
      const sx = x + (row % 2) * 3;
      const cx = Math.floor(sx / cell) * cell + 3;
      const cy = row * cell + 2;
      const r = hash(Math.floor(sx / cell), row, 61) < 0.5 ? 1.6 : 1.0;
      const d = Math.hypot(sx + 0.5 - cx, j + 0.5 - cy);
      if (d < r) return d < 0.6 && r > 1.2 ? 0xffffff : ink(hull, 0xff8ab0);
      return null;
    }
    case "yd_ribbon": {
      const rx = Math.round(L * 0.56);
      const dx = x - rx;
      const mid = Math.round(H * 0.45);
      if (Math.abs(dx) <= 2) return Math.abs(dx) === 2 ? 0xffd04a : ink(hull, 0xd8283a);
      if (Math.abs(j - mid) <= 1) return Math.abs(j - mid) === 1 && (x + j) % 5 === 0 ? 0xffd04a : ink(hull, 0xd8283a);
      return null;
    }
    case "yd_goldvine": {
      const vy = H * 0.5 + Math.sin(x * 0.26) * H * 0.26;
      if (Math.abs(j - vy) < 0.7) return 0xf2c45a;
      // 덩굴손 · 잎
      const ph = x * 0.26;
      if (Math.cos(ph) > 0.92 && Math.abs(j - (vy - 2)) < 0.8) return 0xffe08a;
      if (Math.cos(ph) < -0.92 && Math.abs(j - (vy + 2)) < 0.8) return 0xc8913a;
      return null;
    }
  }
}

/** 무늬 덮개 층 두 장 (hull 층 바로 위 · front 층 바로 위) — 선체 명암을 따라 칠한다. lights는 금박 덩굴처럼 밤에 빛나는 무늬만 */
export function yachtDecal(id: YachtDecalId, mask: HullMask, hull: Color): { hull: Grid; front: Grid; lights: YachtLight[] } {
  const { w, h, tone, layer, band } = mask;
  const out = [new Grid(w, h), new Grid(w, h)];
  const L = Math.max(1, band.x1 - band.x0);
  const lights: YachtLight[] = [];
  for (let x = band.x0; x <= band.x1; x++) {
    const top = band.top[x];
    const bot = band.bot[x];
    if (top < 0) continue;
    const H = Math.max(1, bot - top);
    for (let y = top; y <= bot; y++) {
      const i = y * w + x;
      if (tone[i] < 0) continue;
      const c = decalPx(id, hull, x, y, (x - band.x0) / L, (y - top) / H, y - top, H, L);
      if (c === null) continue;
      const t = tone[i];
      const shaded = t === 0 ? mix(c, 0xfff8ea, 0.22) : t === 1 ? c : t === 2 ? mix(c, 0x262a4a, 0.2) : mix(c, 0x262a4a, 0.42);
      out[layer[i]].set(x, y, shaded);
    }
  }
  if (id === "yd_goldvine") for (let x = band.x0 + 8; x < band.x1 - 4; x += 16) lights.push({ x, y: Math.round((band.top[x] + band.bot[x]) / 2), c: 0xffd890, r: 4 });
  return { hull: out[0], front: out[1], lights };
}

// ═══════════════════════ 이름판 ═══════════════════════

export type YachtPlateId = "yn_white" | "yn_chrome" | "yn_wood" | "yn_rope" | "yn_neon" | "yn_pearl";
export const YACHT_PLATE_IDS: readonly YachtPlateId[] = ["yn_white", "yn_chrome", "yn_wood", "yn_rope", "yn_neon", "yn_pearl"];
/** 이름판 글자 색 (게임 글자로 얹을 때) · 밤에 빛나는가 */
export const YACHT_PLATE_TEXT: Record<YachtPlateId, { c: Color; glow?: Color }> = {
  yn_white: { c: 0x24407a },
  yn_chrome: { c: 0x1a1d24 },
  yn_wood: { c: 0xffe08a },
  yn_rope: { c: 0x5a3a22 },
  yn_neon: { c: 0xffb8e0, glow: 0xff5ab0 },
  yn_pearl: { c: 0x6a5a8a, glow: 0xd8f0ff },
};
/** 이름판 그림 (가운데 글자 칸 textW px · 높이 9). 원점 = 가운데 위 */
export function yachtPlateArt(id: YachtPlateId, textW: number, frame = 0): { g: Grid; ax: number; ay: number; text: { x: number; y: number; w: number; h: number } } {
  const W = textW + 8;
  const H = 9;
  // 12/10 둘레 여백 2 (테두리 선이 그림 칸 끝에 붙지 않게 — yachtShopClip.test)
  const g = new Grid(W + 4, H + 4);
  const X0 = 2;
  const Y0 = 2;
  const body = (fill: (x: number, y: number) => Color) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if ((x === 0 || x === W - 1) && (y === 0 || y === H - 1)) continue;
        g.set(X0 + x, Y0 + y, fill(x, y));
      }
  };
  if (id === "yn_white") {
    body((x, y) => (y === 0 ? 0xffffff : y === H - 1 ? 0xc8ccd8 : 0xf4f4f0));
  } else if (id === "yn_chrome") {
    body((x, y) => (y <= 1 ? STEEL[0] : y >= H - 2 ? STEEL[3] : y === 4 ? STEEL[1] : STEEL[2 - ((x + y) % 7 === 0 ? 1 : 0)]));
    for (const [x, y] of [
      [2, 2],
      [W - 3, 2],
      [2, H - 3],
      [W - 3, H - 3],
    ] as const)
      g.set(X0 + x, Y0 + y, STEEL[3]);
  } else if (id === "yn_wood") {
    body((x, y) => (y === 0 ? MAHOG[0] : y === H - 1 ? MAHOG[3] : x === 1 || x === W - 2 ? BRASS[1] : hash(x >> 2, y, 3) < 0.3 ? MAHOG[2] : MAHOG[1]));
  } else if (id === "yn_rope") {
    body((x, y) => {
      const e = x === 0 || x === W - 1 || y === 0 || y === H - 1;
      if (e) return (x + y) % 2 ? ROPE[1] : ROPE[0];
      return y === 1 ? 0xfffaf0 : 0xf2e8d2;
    });
  } else if (id === "yn_neon") {
    body((x, y) => (x === 0 || x === W - 1 || y === 0 || y === H - 1 ? 0x3a3448 : 0x1e1a2a));
    for (let x = 2; x < W - 2; x++) {
      g.set(X0 + x, Y0 + 1, x % 2 ? 0x7ae8ff : 0x5ac8f0);
      g.set(X0 + x, Y0 + H - 2, x % 2 ? 0x7ae8ff : 0x5ac8f0);
    }
  } else {
    // 진주 조개: 자개 무지갯빛 (frame에 따라 흐름)
    body((x, y) => {
      const t = (x * 0.18 + y * 0.3 + frame * 0.7) % 3;
      const c = t < 1 ? 0xf4e8ff : t < 2 ? 0xe0f8f4 : 0xfff0e4;
      return y === H - 1 ? 0xb8b0c8 : y === 0 ? 0xffffff : c;
    });
    g.set(X0, Y0 + 4, 0xf6f0ff);
    g.set(X0 + W - 1, Y0 + 4, 0xf6f0ff);
  }
  toneOutline(g, 0.4);
  return { g, ax: Math.floor((W + 4) / 2), ay: 0, text: { x: X0 + 4, y: Y0 + 1, w: textW, h: H - 2 } };
}

// ═══════════════════════ 조명 ═══════════════════════

export type NavLightId = "yl_nav_classic" | "yl_nav_ice" | "yl_nav_gold" | "yl_nav_sakura" | "yl_nav_rainbow";
export type DeckLightId = "yl_deck_warm" | "yl_deck_moon" | "yl_deck_lavender" | "yl_deck_mint" | "yl_deck_candle";
export type UnderLightId = "yl_under_aqua" | "yl_under_deep" | "yl_under_violet" | "yl_under_coral" | "yl_under_gold" | "yl_under_aurora";
/** 항해등: 마스트(흰) · 뱃머리 왼쪽(빨강) · 오른쪽(초록) */
export const NAV_LIGHTS: Record<NavLightId, { mast: Color; port: Color; star: Color }> = {
  yl_nav_classic: { mast: 0xfff6e0, port: 0xff6a5a, star: 0x7aff9a },
  yl_nav_ice: { mast: 0xc8ecff, port: 0x6ab4ff, star: 0x9ae4ff },
  yl_nav_gold: { mast: 0xfff0b0, port: 0xffb040, star: 0xffe07a },
  yl_nav_sakura: { mast: 0xffe4ee, port: 0xff7aa8, star: 0xffb8d4 },
  yl_nav_rainbow: { mast: 0xffffff, port: 0xff6a5a, star: 0x7aff9a },
};
export const DECK_LIGHTS: Record<DeckLightId, Color> = {
  yl_deck_warm: 0xffd890,
  yl_deck_moon: 0xe4eeff,
  yl_deck_lavender: 0xd4b4ff,
  yl_deck_mint: 0xa0ffd8,
  yl_deck_candle: 0xffa84e,
};
export const UNDER_LIGHTS: Record<UnderLightId, Color> = {
  yl_under_aqua: 0x5ae6ff,
  yl_under_deep: 0x3a78ff,
  yl_under_violet: 0xb06aff,
  yl_under_coral: 0xff7aa8,
  yl_under_gold: 0xffc85a,
  yl_under_aurora: 0x5affb0,
};
const LAMP_WARM = 0xffd890;
const UNDERWATER = 0x5ae6ff;
const RAINBOW = [0xff5a5a, 0xffa23a, 0xffe04a, 0x5ae87a, 0x5ab4ff, 0xb06aff] as const;
function auroraAt(x: number, frame: number): Color {
  const t = (x * 0.03 + frame * 0.15) % 3;
  const a = [0x5affb0, 0x5ae6ff, 0xb06aff];
  const i = Math.floor(t);
  return mix(a[i], a[(i + 1) % 3], t - i);
}
/** 요트 밤 불빛을 고른 조명으로 바꾼 사본 (lights · lit). frame = 무지개·오로라·촛불 흐름 */
export function yachtLightTheme(art: YachtArt, nav: NavLightId, deck: DeckLightId, under: UnderLightId, frame = 0): { lights: YachtLight[]; lit: Grid } {
  const N = NAV_LIGHTS[nav];
  const rb = nav === "yl_nav_rainbow" ? RAINBOW[frame % RAINBOW.length] : null;
  const mast = rb ?? N.mast;
  const port = rb ?? N.port;
  const star = rb ? RAINBOW[(frame + 3) % RAINBOW.length] : N.star;
  const dk = DECK_LIGHTS[deck];
  const uw = UNDER_LIGHTS[under];
  const candle = (x: number) => (deck === "yl_deck_candle" ? (hash(x, frame, 77) < 0.5 ? 0.85 : 1) : 1);
  const lights = art.lights.map((l) => {
    if (l.c === 0xfff6e0) return { ...l, c: mast };
    if (l.c === 0x9affb0) return { ...l, c: star };
    // 갑판 발밑등은 고른 색이 갑판에 보이게 빛 반경을 조금 키운다 (기본 3 → 6)
    if (l.c === LAMP_WARM) return { ...l, c: mix(0x000000, dk, candle(l.x)), r: Math.max(l.r, deck === "yl_deck_warm" ? l.r : 6) };
    if (l.c === UNDERWATER) return { ...l, c: under === "yl_under_aurora" ? auroraAt(l.x, frame) : uw };
    return l;
  });
  const lit = new Grid(art.lit.w, art.lit.h);
  for (let y = 0; y < lit.h; y++)
    for (let x = 0; x < lit.w; x++) {
      const v = art.lit.px[y * lit.w + x];
      const a = v & 255;
      if (!a) continue;
      const c = v >>> 8;
      let n = c;
      if (c === UNDERWATER) n = under === "yl_under_aurora" ? auroraAt(x, frame) : uw;
      else if (c === LAMP_WARM) n = dk;
      else if (c === 0x7aff9a) n = star;
      else if (c === 0xff6a5a) n = port;
      lit.set(x, y, n, a);
    }
  // 마스트 꼭대기 흰 점
  const m = art.lights.find((l) => l.c === 0xfff6e0);
  if (m) lit.set(m.x, m.y, mix(mast, 0xffffff, 0.5));
  return { lights, lit };
}

// ═══════════════════════ 엔진 물살 ═══════════════════════

export type YachtWakeId = "yw_basic" | "yw_star" | "yw_petal" | "yw_rainbow";
export const YACHT_WAKE_IDS: readonly YachtWakeId[] = ["yw_basic", "yw_star", "yw_petal", "yw_rainbow"];
/** 고물 뒤 물자국 (길이 len · 폭 wid = 고물 폭). 원점 = 오른쪽 끝 가운데 (고물 물높이). frame 0·1 */
export function yachtWakeArt(id: YachtWakeId, len: number, wid: number, frame = 0): { g: Grid; ax: number; ay: number } {
  // 12/10 위아래 여백을 늘렸다 (무지개 띠 4줄·별가루가 위아래 끝에서 잘렸다 — yachtShopClip.test), 좌우도 1칸씩
  const H = wid + 30;
  const g = new Grid(len + 4, H);
  const cy = Math.floor(H / 2);
  for (let i = 0; i < len; i++) {
    const x = len - i + 1;
    const t = i / len;
    const spread = wid / 2 + t * 8;
    const fade = Math.pow(1 - t, 0.8);
    // 두 갈래 V 물결 (바깥 줄, 두께 2) + 가운데 프로펠러 거품
    for (const s of [-1, 1]) {
      const y = Math.round(cy + s * spread + Math.sin(i * 0.45 + frame * 1.6 + s) * 0.7);
      if (id === "yw_rainbow") {
        for (let k = 0; k < 4; k++) blend(g, x, y + s * k, RAINBOW[(k + (s > 0 ? 2 : 0)) % 6], Math.round(235 * fade));
      } else {
        blend(g, x, y, 0xffffff, Math.round(240 * fade));
        blend(g, x, y + s, 0xd8f0fa, Math.round(190 * fade));
        if (hash(i, s, frame + 1) < 0.4) blend(g, x, y - s, 0xe8f8ff, Math.round(140 * fade));
      }
    }
    // 고물 바로 뒤 하얗게 이는 물 (앞 6칸은 진하게)
    const foamW = Math.max(1, Math.round((wid / 2.4) * (1 - t * 0.55)));
    for (let dy = -foamW; dy <= foamW; dy++) {
      const n = hash(i + frame * 3, dy, 9);
      if (n < 0.62 * fade + 0.18 || i < 6) {
        const y = cy + dy;
        if (id === "yw_rainbow") blend(g, x, y, RAINBOW[Math.floor(((dy + foamW) / (2 * foamW + 1)) * 6) % 6], Math.round(215 * fade));
        else blend(g, x, y, n < 0.3 ? 0xffffff : 0xe4f6fc, Math.round((170 + n * 85) * fade));
      }
    }
    if (id === "yw_star" && i % 3 === frame % 3 && i > 3) {
      const y = cy + Math.round((hash(i, 3, 1) - 0.5) * spread * 1.8);
      const a = Math.round(255 * Math.max(0.45, fade));
      g.set(x, y, 0xffffff, a);
      if (hash(i, 4, 1) < 0.55) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) blend(g, x + dx, y + dy, 0xffe27a, Math.round(a * 0.8));
    }
    if (id === "yw_petal" && i % 3 === frame % 3 && i > 2) {
      const y = cy + Math.round((hash(i, 5, 2) - 0.5) * spread * 2);
      const a = Math.round(255 * Math.max(0.5, fade));
      g.set(x, y, 0xff9abc, a);
      g.set(x + 1, y, 0xffc4d8, a);
      g.set(x, y + 1, 0xe8789c, a);
    }
  }
  return { g, ax: len + 2, ay: cy };
}
