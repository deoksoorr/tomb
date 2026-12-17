// 12/9 달물결 마리나 그림 (1배 도트 — 양식장 seaFarmArt와 같은 그림체·나무색). 배치 숫자는 protocol seaMarina.
//  - floor: 백사장 입구 판 · 갯벌 위 다리(말뚝 위) · 가로 몸통 · 세로 손가락 둘 (물에 뜬 부잔교 — 아래 하얀 뜸, 계선주)
//  - post: 칸 번호 말뚝 (나무 말뚝 + 흰 번호판 + 정박등) · lampPost: 다리 가로등
//  - office: 마리나 사무소 (흰 판자 벽 · 남색 지붕 · 둥근 창 · 창구 차양 · 깃발 · 구명환)
//  - prop: 광장·쉼터 벤치 · 화분 · 큰 화분(겨울 눈사람 · 크리스마스 트리) · 안내판
// 요트 그림은 game/sea/yacht/yachtArt (따로).
// 판(concept): default / winter(눈·고드름) / christmas(눈 + 돛대 전구 줄·리스·트리).

import type { MapConcept } from "@/lib/mapConcept";
import { G } from "../farm/seaFarmArt";
import { DINGHY_BERTHS, DINGHY_BOARDS, DINGHY_PIER, DINGHY_PIER_HEAD, DINGHY_PIER_WALK, MARINA_BENCH_HALF, MARINA_BERTHS, MARINA_FINGERS, MARINA_HEAD, MARINA_PLAZA, MARINA_RESTS, MARINA_SPINE, MARINA_WALK, PATROL_BRIDGE, PATROL_PONTOON, type MarinaBox as Box } from "@tomb/protocol";

/** 바닥 판 그림 원점·크기 (월드 — 입구 판 위 ~ 손가락 끝 쉼터 아래, 서쪽 칸 ~ 동쪽 칸) */
export const MARINA_X0 = 20;
export const MARINA_Y0 = 440;
export const MARINA_W = 920;
// 12/13 손가락 B를 한 줄(130) 더 내려 쉼터 아래 끝이 1460 → 920 → 1050
export const MARINA_H = 1050;

type Rgb = number;
const rgb = (c: Rgb) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const A = rgb(a);
  const B = rgb(b);
  return (Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t);
};
const lighten = (c: Rgb, t: number) => mix(c, 0xffffff, t);
const hash = (x: number, y: number, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ── 색 (양식장과 같은 나무·눈) ──
const WOOD = [0xf1d3a6, 0xe5c191, 0xd6ad7c, 0xc39869, 0xae845b];
const LIP = [0x9a7048, 0x7c5636];
const NAIL = 0x8a6a4a;
const SNOW = 0xf6fbff;
const SNOW_S = 0xdbe7f4;
const ICE = 0xe8f6ff;
const ICE_D = 0xc8e4f4;
const ROPE = 0xe6d8b4;
const ROPE_D = 0xb8a47c;
const IRON = [0xb4bcc4, 0x8a929a, 0x5a626a, 0x3a3a44];
const FOAM = 0xd8f0f4;
const BULBS = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff];
const NAVY = [0x4a6ab0, 0x34508c, 0x26386a, 0x6a8ad0];

const snowy = (c: MapConcept) => c !== "default";

/** 3×5 숫자 (0~9) */
const DIG: Record<number, string[]> = {
  0: ["###", "#.#", "#.#", "#.#", "###"],
  1: [".#.", "##.", ".#.", ".#.", "###"],
  2: ["##.", "..#", ".#.", "#..", "###"],
  3: ["##.", "..#", ".#.", "..#", "##."],
  4: ["#.#", "#.#", "###", "..#", "..#"],
  5: ["###", "#..", "##.", "..#", "##."],
  6: [".##", "#..", "###", "#.#", "###"],
  7: ["###", "..#", ".#.", ".#.", ".#."],
  8: ["###", "#.#", "###", "#.#", "###"],
  9: ["###", "#.#", "###", "..#", "##."],
};
function digit(g: G, x: number, y: number, n: number, c: Rgb): void {
  const rows = DIG[n];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rows[j][i] === "#") g.set(x + i, y + j, c);
}
/** 1~2자리 번호 (가운데 x) — 두 자리는 1px 띄움 */
function number(g: G, cx: number, y: number, n: number, c: Rgb): void {
  if (n < 10) return digit(g, cx - 1, y, n, c);
  digit(g, cx - 4, y, Math.floor(n / 10), c);
  digit(g, cx, y, n % 10, c);
}

/** 눈 얼룩 (단단한 칸 위만) */
function snowPatches(g: G, n: number, seed: number, area: (x: number, y: number) => boolean, rw = 4, rh = 1): void {
  for (let i = 0; i < n; i++) {
    const sx = Math.floor(hash(i, seed, 1) * g.w);
    const sy = Math.floor(hash(i, seed, 2) * g.h);
    if (!area(sx, sy)) continue;
    const w = rw + Math.floor(hash(i, seed, 3) * rw);
    const h = rh + Math.floor(hash(i, seed, 4) * (rh + 1));
    for (let y = -h; y <= h; y++)
      for (let x = -w; x <= w; x++)
        if ((x / (w + 0.5)) ** 2 + (y / (h + 0.5)) ** 2 <= 1 - hash(sx + x, sy + y, seed) * 0.3 && area(sx + x, sy + y) && g.solid(sx + x, sy + y)) g.set(sx + x, sy + y, y > 0 && y === h ? SNOW_S : SNOW);
  }
}

// ── 바닥 판 ──

/** 가로로 긴 판 (판자가 세로로 놓임 — 4px 판) · 앞(남쪽) 두 줄은 턱 */
function hPlanks(g: G, b: Box, seed: number, lip = true): void {
  const face1 = lip ? b.y1 - 2 : b.y1;
  for (let x = b.x0; x <= b.x1; x++) {
    const k = Math.floor((x - b.x0) / 4);
    const tone = hash(k, seed, 7);
    const base = tone < 0.25 ? WOOD[2] : tone < 0.7 ? WOOD[1] : WOOD[0];
    const seam = (x - b.x0) % 4 === 3;
    const grain = (x - b.x0) % 4 === 1 && hash(k, seed, 9) < 0.55;
    for (let y = b.y0; y <= face1; y++) {
      let c = seam ? WOOD[3] : base;
      if (!seam && y === b.y0) c = lighten(base, 0.25);
      else if (grain && hash(x, y >> 1, seed + 3) < 0.5) c = mix(base, WOOD[3], 0.4);
      else if (!seam && hash(x, y, seed) < 0.02) c = WOOD[3];
      g.set(x, y, c);
    }
    if (!seam && (x - b.x0) % 8 === 1) {
      g.set(x, b.y0 + 1, NAIL);
      g.set(x, face1 - 1, NAIL);
    }
    if (lip) {
      g.set(x, face1 + 1, LIP[0]);
      g.set(x, face1 + 2, LIP[1]);
    }
  }
}
/** 세로로 긴 판 (판자가 가로로 — 4줄마다 이음, 왼쪽 밝은 모서리 · 오른쪽 그늘 턱) */
function vPlanks(g: G, b: Box, seed: number): void {
  for (let y = b.y0; y <= b.y1; y++) {
    const k = Math.floor((y - b.y0) / 4);
    const tone = hash(k, seed, 3);
    const base = tone < 0.3 ? WOOD[2] : tone < 0.75 ? WOOD[1] : WOOD[0];
    const seam = (y - b.y0) % 4 === 3;
    const joint = hash(k, seed, 5) < 0.3 ? b.x0 + 2 + Math.floor(hash(k, seed, 6) * (b.x1 - b.x0 - 4)) : -1;
    for (let x = b.x0; x <= b.x1; x++) {
      let c = seam ? WOOD[3] : base;
      if (x === b.x1) c = LIP[0];
      else if (x === b.x1 - 1 && !seam) c = mix(base, WOOD[3], 0.35);
      else if (x === b.x0 && !seam) c = lighten(base, 0.2);
      else if (x === joint && !seam) c = WOOD[3];
      else if (!seam && (y - b.y0) % 4 === 1 && hash(x >> 1, k, seed) < 0.3) c = mix(base, WOOD[3], 0.35);
      g.set(x, y, c);
    }
    if (!seam && (y - b.y0) % 8 === 1) {
      g.set(b.x0 + 1, y, NAIL);
      g.set(b.x1 - 2, y, NAIL);
    }
  }
}
/** 판 모서리 쇠 계선주 */
function cleat(g: G, x: number, y: number): void {
  g.rect(x, y, 4, 2, 0x4a4a54);
  g.hl(x, x + 3, y, 0x7a7a88);
  g.set(x + 1, y + 1, 0x2a2a34);
  g.set(x + 2, y + 1, 0x2a2a34);
}
/** 부잔교 아래 흰 뜸 (물 위로 반쯤 — 앞 가장자리에 보인다) */
function floats(g: G, x0: number, x1: number, y: number, step: number, seed: number): void {
  for (let x = x0; x + 5 <= x1; x += step) {
    const xx = x + Math.floor(hash(x, seed, 2) * 2);
    g.rect(xx, y, 6, 2, 0xe8ecee);
    g.hl(xx + 1, xx + 4, y, 0xf8fafa);
    g.hl(xx, xx + 5, y + 1, 0xb8c4ca);
    g.hl(xx - 1, xx + 6, y + 2, FOAM, 120);
  }
}
/** 말뚝 (갯벌·물에 박힌 둥근 나무 기둥 — 다리 아래) */
function pile(g: G, x: number, y0: number, y1: number): void {
  for (let y = y0; y <= y1; y++) {
    g.set(x, y, 0x8a6a4a);
    g.set(x + 1, y, 0x6a4a30);
    g.set(x + 2, y, 0x4e3624);
  }
  g.hl(x - 1, x + 3, y1 + 1, FOAM, 90);
}

/** 부잔교 바닥 (그림 원점 = 월드 MARINA_X0·Y0) — 넓은 판: 판자 4px · 이음·못·나뭇결 · 앞 턱 · 물때 얼룩 · 흰 펜더 띠 · 뜸 · 계선주와 밧줄 */
/**
 * 12/13 운영자 어업지도단속선 계류 부잔교 + 등대 데크로 가는 짧은 다리 (protocol PATROL_PONTOON·PATROL_BRIDGE).
 * 마리나 부잔교와 같은 판자·뜸·펜더 · 고물 쪽(서쪽) 계선주 둘과 밧줄 · 남쪽 끝 주황 고깔 · 「어업지도단속선」 남색 작은 팻말. 왼쪽 위 = (x0 − 4, y0 − 4)
 */
export function patrolDockArt(concept: MapConcept): { g: G; x: number; y: number } {
  void concept;
  const P = PATROL_PONTOON;
  const B = PATROL_BRIDGE;
  const x = P.x0 - 4;
  const y = P.y0 - 4;
  const w = B.x1 - x + 4;
  const h = P.y1 - y + 8;
  const g = new G(w, h);
  const L = (b: Box): Box => ({ x0: b.x0 - x, x1: b.x1 - x, y0: b.y0 - y, y1: b.y1 - y });
  const pon = L(P);
  const br = L(B);
  for (const [b, dx, dy] of [[pon, 3, 3], [br, 2, 3]] as const) for (let yy = b.y0 + dy; yy <= b.y1 + dy; yy++) for (let xx = b.x0 + dx; xx <= b.x1 + dx; xx++) g.blend(xx, yy, 0x0a2a38, 90);
  vPlanks(g, pon, 41);
  hPlanks(g, br, 42, false);
  // 이음 쇠판 (부잔교 ↔ 다리)
  g.rect(pon.x1 - 1, br.y0 + 2, 2, br.y1 - br.y0 - 3, IRON[2]);
  // 펜더 (배가 닿는 서쪽 가장자리 — 흰 고무 · 남색 이음)
  for (let yy = pon.y0 + 2; yy <= pon.y1 - 2; yy++) g.set(pon.x0 - 1, yy, (yy - pon.y0) % 9 === 0 ? NAVY[1] : 0xf2f4f6);
  floats(g, pon.x0 + 2, pon.x1 - 1, pon.y1 + 1, 9, 7);
  // 계선주 둘 + 배 쪽(서쪽)으로 늘어진 밧줄
  for (const c of [{ x: P.x0 + 3, y: 662 }, { x: P.x0 + 3, y: 710 }]) {
    const cx = c.x - x;
    const cy = c.y - y;
    cleat(g, cx, cy);
    for (let k = 0; k < 6; k++) g.set(cx - 1 - k, cy + 1 + (k > 2 ? 1 : 0), k < 4 ? ROPE : ROPE_D);
  }
  // 남쪽 끝 주황 고깔 (흰 띠)
  const kx = pon.x1 - 4;
  const ky = pon.y1 - 3;
  for (let r = 0; r < 6; r++) for (let d = -Math.floor(r / 2); d <= Math.floor(r / 2); d++) g.set(kx + d, ky - 5 + r, r === 2 ? 0xffffff : d < 0 ? 0xffa05a : 0xf47a22);
  g.hl(kx - 3, kx + 3, ky + 1, 0x3a3e48);
  // 남색 팻말 (다리 입구 북쪽 — 흰 닻 표시)
  const sx = br.x0 + 2;
  const sy = br.y0 - 9;
  g.rect(sx, sy, 9, 7, NAVY[1]);
  g.hl(sx, sx + 8, sy, NAVY[0]);
  g.vl(sx + 4, sy + 1, sy + 5, 0xffffff);
  g.hl(sx + 2, sx + 6, sy + 2, 0xffffff);
  g.set(sx + 2, sy + 4, 0xffffff);
  g.set(sx + 6, sy + 4, 0xffffff);
  g.hl(sx + 3, sx + 5, sy + 5, 0xffffff);
  g.vl(sx + 4, sy + 7, sy + 9, IRON[1]);
  return { g, x, y };
}

export function floorArt(concept: MapConcept): G {
  const g = new G(MARINA_W, MARINA_H);
  const L = (b: Box): Box => ({ x0: b.x0 - MARINA_X0, x1: b.x1 - MARINA_X0, y0: b.y0 - MARINA_Y0, y1: b.y1 - MARINA_Y0 });
  const head = L(MARINA_HEAD);
  const walk = L(MARINA_WALK);
  const plaza = L(MARINA_PLAZA);
  const spine = L(MARINA_SPINE);
  const fingers = MARINA_FINGERS.map(L);
  const rests = MARINA_RESTS.map(L);
  const shade = (b: Box, dx: number, dy: number, a: number) => {
    for (let y = b.y0 + dy; y <= b.y1 + dy; y++) for (let x = b.x0 + dx; x <= b.x1 + dx; x++) g.blend(x, y, 0x0a2a38, a);
  };
  // 물 위 그림자
  shade(walk, 3, 3, 70);
  shade(plaza, 3, 4, 90);
  shade(spine, 2, 4, 90);
  for (const f of fingers) shade(f, 3, 2, 90);
  for (const r of rests) shade(r, 2, 4, 90);
  // 다리 말뚝 (갯벌·물에 박힌 둥근 기둥 — 양쪽 가장자리, 22px마다 · 물때 얼룩 띠)
  for (let y = walk.y0 + 12; y < walk.y1 - 8; y += 22) {
    pile(g, walk.x0 - 1, y, y + 9);
    pile(g, walk.x1 - 1, y, y + 9);
    g.set(walk.x0, y + 6, 0x4a6a58);
    g.set(walk.x1, y + 6, 0x4a6a58);
  }
  // 판자
  hPlanks(g, head, 11);
  vPlanks(g, { ...walk, y0: head.y1 + 1, y1: plaza.y0 - 1 }, 12);
  hPlanks(g, plaza, 14);
  hPlanks(g, spine, 13);
  for (const [i, f] of fingers.entries()) vPlanks(g, { ...f, y0: spine.y1 + 1 }, 20 + i);
  for (const [i, r] of rests.entries()) hPlanks(g, r, 30 + i);
  // 광장 둘레 테 (짙은 보 — 위·옆 1px, 안쪽 1px 밝게) · 가운데 길 (다리 → 몸통: 판자 결을 따라 밝은 두 줄)
  for (let x = plaza.x0; x <= plaza.x1; x++) {
    g.set(x, plaza.y0, WOOD[3]);
    g.set(x, plaza.y0 + 1, lighten(WOOD[1], 0.2));
  }
  for (let y = plaza.y0; y <= plaza.y1 - 2; y++) {
    g.set(plaza.x0, y, WOOD[3]);
    g.set(plaza.x1, y, WOOD[4]);
  }
  for (let y = plaza.y0 + 3; y < plaza.y1 - 3; y++)
    for (const x of [walk.x0 + 3, walk.x1 - 3]) if ((y >> 1) % 3 !== 0) g.set(x, y, mix(g.get(x, y) >>> 8, 0xffffff, 0.18));
  // 다리 → 광장 이음 쇠판 · 몸통·손가락 이음 쇠판
  g.rect(walk.x0 + 2, plaza.y0 - 1, walk.x1 - walk.x0 - 3, 2, IRON[2]);
  g.hl(walk.x0 + 2, walk.x1 - 2, plaza.y0 - 1, IRON[1]);
  for (const f of fingers) {
    g.rect(f.x0 + 3, spine.y1 - 1, f.x1 - f.x0 - 5, 2, IRON[2]);
    g.hl(f.x0 + 3, f.x1 - 3, spine.y1 - 1, IRON[1]);
    for (let x = f.x0 + 5; x < f.x1 - 3; x += 6) g.set(x, spine.y1 - 1, IRON[0]);
  }
  // 손가락 양옆 흰 펜더 띠 (배가 닿는 곳 — 흰 고무 · 4px마다 남색 이음)
  for (const f of fingers)
    for (let y = spine.y1 + 2; y <= f.y1 - 1; y++)
      for (const x of [f.x0 - 1, f.x1 + 1]) g.set(x, y, (y - spine.y1) % 9 === 0 ? NAVY[1] : x < f.x0 ? 0xf2f4f6 : 0xc8d0d8);
  // 뜸 (판 앞 가장자리 아래 반쯤 보이는 흰 통) · 물결
  floats(g, plaza.x0 + 3, plaza.x1 - 2, plaza.y1 + 1, 10, 2);
  floats(g, spine.x0 + 2, fingers[0].x0 - 3, spine.y1 + 1, 10, 3);
  floats(g, fingers[0].x1 + 3, fingers[1].x0 - 3, spine.y1 + 1, 10, 4);
  floats(g, fingers[1].x1 + 3, spine.x1 - 1, spine.y1 + 1, 10, 5);
  for (const r of rests) floats(g, r.x0 + 2, r.x1 - 1, r.y1 + 1, 9, 6);
  // 물때 얼룩 (앞 턱 · 물 닿는 곳 — 짙은 청록·이끼빛 점)
  const stain = (x0: number, x1: number, y: number, seed: number) => {
    for (let x = x0; x <= x1; x++) {
      if (hash(x, seed, 61) < 0.45) g.blend(x, y, 0x3a5a4a, 140);
      if (hash(x, seed, 62) < 0.18) g.blend(x, y - 1, 0x4a6a50, 100);
    }
  };
  stain(plaza.x0, plaza.x1, plaza.y1, 1);
  stain(spine.x0, spine.x1, spine.y1, 2);
  for (const r of rests) stain(r.x0, r.x1, r.y1, 3);
  // 계선주 (칸마다 손가락 가장자리 둘) + 배 쪽으로 늘어진 밧줄 (물에 반쯤)
  for (const b of MARINA_BERTHS)
    for (const c of b.cleats) {
      const cx = c.x - MARINA_X0;
      const cy = c.y - MARINA_Y0;
      cleat(g, cx, cy);
      const dir = b.side === "W" ? -1 : 1;
      const sx = dir < 0 ? cx - 1 : cx + 4;
      for (let k = 0; k < 6; k++) g.set(sx + dir * k, cy + 1 + (k > 2 ? 1 : 0), k < 4 ? ROPE : ROPE_D);
    }
  // 12/16 쪽배 칸 (손가락 B 동쪽 넷째 줄 — 시안 05): 짧은 손가락 판 넷 (가로 판자 · 앞 턱 · 아래 뜸) + 끝 계선주와 쪽배 쪽으로 늘어진 밧줄
  DINGHY_BOARDS.forEach((b0, i) => {
    const b = L(b0);
    shade(b, 2, 3, 90);
    hPlanks(g, b, 70 + i);
    floats(g, b.x0 + 2, b.x1 - 1, b.y1 + 1, 9, 70 + i);
    const c = DINGHY_BERTHS[i].cleats[0];
    const cx = c.x - MARINA_X0 - 2;
    const cy = c.y - MARINA_Y0 - 3;
    cleat(g, cx, cy);
    for (let k = 0; k < 5; k++) g.set(cx + 1 - k, cy + 2 + Math.min(k, 3), k < 3 ? ROPE : ROPE_D);
  });
  // 12/16 해변 쪽배 계류장 (옛 카약 선착장 자리 — 시안 06): 백사장 다리(세로 판자 · 양옆 말뚝) → 물에 뜬 판(가로 판자 · 앞 턱 · 아래 뜸) · 칸마다 계선주 둘 + 밧줄
  {
    const wk = L(DINGHY_PIER_WALK);
    const hd = L(DINGHY_PIER_HEAD);
    const pr = L(DINGHY_PIER);
    shade(wk, 3, 3, 60);
    shade(pr, 2, 4, 90);
    for (let y = wk.y0 + 40; y < wk.y1 - 8; y += 22) {
      pile(g, wk.x0 - 1, y, y + 9);
      pile(g, wk.x1 - 1, y, y + 9);
    }
    vPlanks(g, { ...wk, y0: hd.y1 + 1, y1: pr.y0 - 1 }, 81);
    hPlanks(g, hd, 82);
    hPlanks(g, pr, 83);
    floats(g, pr.x0 + 2, pr.x1 - 1, pr.y1 + 1, 10, 84);
    stain(pr.x0, pr.x1, pr.y1, 85);
    for (const b of DINGHY_BERTHS.filter((q) => q.finger === 3))
      for (const c of b.cleats) {
        const cx = c.x - MARINA_X0 - 2;
        const cy = c.y - MARINA_Y0 - 2;
        cleat(g, cx, cy);
        for (let k = 0; k < 4; k++) g.set(cx + 1 + (k > 1 ? 1 : 0), cy + 2 + k, k < 2 ? ROPE : ROPE_D);
      }
  }
  // 몸통 남쪽 · 광장 모서리 계선주
  cleat(g, spine.x0 + 2, spine.y0 + 3);
  cleat(g, spine.x1 - 5, spine.y0 + 3);
  cleat(g, plaza.x1 - 6, plaza.y1 - 5);
  // 밧줄 사리 (광장 동쪽 끝 · 몸통 서쪽 끝 — 둥글게 감긴 밧줄)
  const coil = (cx: number, cy: number) => {
    for (let y = -2; y <= 2; y++)
      for (let x = -3; x <= 3; x++) {
        const r = Math.hypot(x, y * 1.4);
        if (r <= 3.3) g.set(cx + x, cy + y, r < 1.2 ? WOOD[3] : (Math.round(r * 2) & 1) === 0 ? ROPE : ROPE_D);
      }
  };
  coil(plaza.x1 - 12, plaza.y0 + 8);
  coil(spine.x0 + 14, spine.y0 + 9);
  // 다리 양옆 밧줄 난간 (기둥 + 처진 줄)
  for (const rx of [walk.x0, walk.x1]) {
    for (let y = head.y1 + 4; y < plaza.y0 - 2; y++) {
      const k = (y - head.y1 - 4) % 16;
      if (k === 0) {
        g.vl(rx, y - 5, y, 0x8a6a4a);
        g.set(rx, y - 6, 0xb08a60);
      }
      g.set(rx, y - 5 + (Math.abs(k - 8) > 5 ? 0 : 1), ROPE, 230);
    }
  }
  if (snowy(concept)) {
    snowPatches(g, 900, 9, (x, y) => g.solid(x, y) && (g.get(x, y) >>> 8) !== FOAM && (g.get(x, y) >>> 8) !== ROPE, 4, 1);
    // 판 북쪽 가장자리 눈 줄 · 고드름 (앞 턱)
    for (const b of [spine, plaza, ...rests]) {
      for (let x = b.x0; x <= b.x1; x++) if (hash(x, b.y0, 41) < 0.7 && g.solid(x, b.y0)) g.set(x, b.y0, SNOW);
      for (let x = b.x0 + 1; x < b.x1; x += 3 + Math.floor(hash(x, 5, 41) * 4)) {
        const len = 1 + Math.floor(hash(x, 6, 41) * 3);
        for (let k = 0; k < len; k++) g.set(x, b.y1 + 3 + k, k === len - 1 ? ICE_D : ICE, 230);
      }
    }
    for (let x = head.x0; x <= head.x1; x++) if (hash(x, 2, 41) < 0.7) g.set(x, head.y0, SNOW);
    // 손가락 가장자리 눈 쌓인 줄 (펜더 안쪽)
    for (const f of fingers) for (let y = spine.y1 + 2; y < f.y1; y++) if (hash(f.x0, y, 43) < 0.5) g.set(f.x0 + 1, y, SNOW);
  }
  if (concept === "christmas") {
    // 몸통 남쪽 가장자리 꽃줄 (초록 잎 줄 + 빨간 리본 — 32px마다)
    for (let x = spine.x0 + 2; x < spine.x1 - 2; x++) {
      const t = ((x - spine.x0) % 32) / 32;
      const y = spine.y1 - 2 + Math.round(3 * 4 * t * (1 - t));
      g.set(x, y + 2, (x & 1) ? 0x2a8a48 : 0x3a9a5a);
      if ((x - spine.x0) % 32 === 0) {
        g.set(x, y + 1, 0xe83a3a);
        g.set(x - 1, y + 2, 0xc82a2a);
        g.set(x + 1, y + 2, 0xc82a2a);
      }
    }
  }
  g.outline(0.42, (x, y) => !(y > walk.y0 + 4 && y < plaza.y0 && x > walk.x0 - 6 && x < walk.x1 + 6 && !g.solid(x, y) && (g.get(x, y + 1) >>> 8) === ROPE));
  return g;
}

/** 광장·쉼터 소품: 벤치 (바다 보는 — 나무 등받이·쇠 다리) · 화분 (나무 상자 + 둥근 관목·꽃) · 큰 화분(일반: 야자 · 겨울: 눈사람 · 크리스마스: 트리) · 안내판. 받침 = 아래 가운데 */
export function propArt(kind: "bench" | "planter" | "tree" | "board", concept: MapConcept): { g: G; ax: number; ay: number; bulbs: [number, number, number][] } {
  const snow = snowy(concept);
  const xmas = concept === "christmas";
  const bulbs: [number, number, number][] = [];
  let g: G;
  if (kind === "bench") {
    // 12/10 둘이 앉는 벤치 (36px — 바닷가 좌석 pR 두 자리 ±9, protocol MARINA_BENCH_HALF)
    const W = MARINA_BENCH_HALF * 2;
    const R = W - 3;
    g = new G(W, 14);
    // 등받이 (뒤 — 가로 널 둘) · 앉는 판 · 쇠 다리·팔걸이 (양끝 · 가운데)
    g.rect(2, 1, W - 4, 2, WOOD[1]);
    g.hl(2, R, 1, WOOD[0]);
    g.rect(2, 4, W - 4, 2, WOOD[2]);
    g.hl(2, R, 4, WOOD[1]);
    g.rect(2, 7, W - 4, 3, WOOD[1]);
    g.hl(2, R, 7, WOOD[0]);
    g.hl(2, R, 9, WOOD[3]);
    for (const x of [2, R]) {
      g.vl(x, 0, 12, 0x3a4458);
      g.set(x, 6, 0x5a6478);
    }
    g.vl(W / 2 - 1, 10, 12, 0x3a4458);
    g.vl(W / 2, 10, 12, 0x3a4458);
    if (snow) {
      g.hl(3, R - 1, 0, SNOW);
      g.hl(3, R - 1, 6, SNOW);
    }
    g.outline(0.42);
    return { g, ax: MARINA_BENCH_HALF, ay: 13, bulbs };
  }
  if (kind === "board") {
    g = new G(20, 26);
    // 마리나 안내판 (나무 다리 둘 · 남색 판 · 흰 칸 그림 — 손가락 둘·칸 열둘)
    g.vl(4, 14, 25, 0x8a6a4a);
    g.vl(15, 14, 25, 0x8a6a4a);
    g.rect(1, 2, 18, 14, NAVY[1]);
    g.hl(1, 18, 2, NAVY[3]);
    g.hl(1, 18, 15, NAVY[2]);
    g.hl(3, 16, 5, 0xe8ecf0);
    for (const fx of [6, 13]) {
      g.vl(fx, 5, 13, 0xe8ecf0);
      for (let y = 7; y <= 12; y += 2) {
        g.set(fx - 2, y, 0xf0c040);
        g.set(fx - 1, y, 0xf0c040);
        g.set(fx + 1, y, 0xf0c040);
        g.set(fx + 2, y, 0xf0c040);
      }
    }
    if (snow) g.hl(1, 18, 1, SNOW);
    g.outline(0.42);
    return { g, ax: 10, ay: 25, bulbs };
  }
  if (kind === "planter") {
    g = new G(16, 18);
    // 나무 상자 · 둥근 관목 (꽃 점)
    g.rect(2, 10, 12, 7, WOOD[2]);
    g.hl(2, 13, 10, WOOD[0]);
    g.hl(2, 13, 16, LIP[1]);
    g.vl(13, 11, 15, WOOD[3]);
    for (let x = 3; x < 13; x += 4) g.vl(x + 1, 11, 15, WOOD[3]);
    for (let y = 1; y <= 10; y++)
      for (let x = 1; x <= 14; x++) {
        const r = Math.hypot((x - 7.5) / 6.5, (y - 6) / 5);
        if (r <= 1) g.set(x, y, r > 0.8 ? 0x2a7a46 : (x + y) % 5 === 0 ? 0x5ab060 : x < 7 && y < 6 ? 0x4aa05a : 0x3a8a4c);
      }
    if (!snow) for (const [x, y] of [[4, 4], [9, 3], [11, 7], [6, 8], [8, 6]] as [number, number][]) g.set(x, y, (x + y) % 2 ? 0xf8a8c8 : 0xffffff);
    else {
      for (let x = 2; x <= 13; x++) for (let y = 1; y <= 4; y++) if (g.solid(x, y)) { g.set(x, y, y < 3 ? SNOW : SNOW_S); break; }
      g.hl(2, 13, 9, SNOW);
    }
    if (xmas) for (const [x, y] of [[4, 5], [10, 4], [7, 8], [12, 7]] as [number, number][]) bulbs.push([x, y, BULBS[(x + y) % 4]]);
    g.outline(0.42);
    for (const [x, y, c] of bulbs) g.set(x, y, c);
    return { g, ax: 8, ay: 17, bulbs };
  }
  // tree: 일반 — 큰 화분 야자 · 겨울 — 눈사람 · 크리스마스 — 큰 트리 (별·전구·선물)
  g = new G(30, 44);
  if (xmas) {
    const tx = 15;
    const tb = 41;
    const TH = 36;
    for (let y = 0; y < TH - 4; y++) {
      const tier = y < 10 ? y : y < 20 ? y - 6 : y - 12;
      const half = Math.floor(1 + tier * 0.62);
      for (let x = -half; x <= half; x++) g.set(tx + x, tb - TH + y, x < -half / 3 ? 0x3a9a5a : x < half / 2 ? 0x2a7a46 : 0x1f6038);
    }
    for (const yy of [0, 10, 20]) for (let x = -2; x <= 2; x++) g.set(tx + x, tb - TH + yy + 1, SNOW);
    g.rect(tx - 2, tb - 4, 5, 4, 0x7a5236);
    g.rect(tx - 10, tb - 4, 6, 4, 0xc83a3a);
    g.vl(tx - 7, tb - 4, tb - 1, 0xffd04a);
    g.rect(tx + 5, tb - 3, 5, 3, 0x3a78c8);
    g.vl(tx + 7, tb - 3, tb - 1, 0xf6f2ea);
    g.set(tx, tb - TH - 3, 0xfff0a0);
    g.hl(tx - 1, tx + 1, tb - TH - 2, 0xffe060);
    g.set(tx, tb - TH - 1, 0xffd040);
    for (let y = 2; y < TH - 6; y += 3) {
      const tier = y < 10 ? y : y < 20 ? y - 6 : y - 12;
      const half = Math.floor(1 + tier * 0.62);
      for (let x = -half + 1; x < half; x += 3) bulbs.push([tx + x + ((y >> 1) % 2), tb - TH + y, BULBS[(x + y + 8) % 4]]);
    }
  } else if (concept === "winter") {
    const sx = 15;
    const sb = 41;
    g.circ(sx, sb - 6, 6.6, SNOW);
    g.circ(sx, sb - 16, 4.8, SNOW);
    for (let y = sb - 12; y <= sb; y++) g.set(sx + 6, y, SNOW_S);
    g.set(sx - 2, sb - 18, 0x1a1a22);
    g.set(sx + 1, sb - 18, 0x1a1a22);
    g.hl(sx, sx + 2, sb - 16, 0xf08a3a);
    g.hl(sx - 5, sx + 4, sb - 12, NAVY[0]);
    g.set(sx + 4, sb - 11, NAVY[0]);
    g.set(sx + 4, sb - 10, NAVY[1]);
    // 선장 모자 (남색 · 흰 테 · 금 닻)
    g.hl(sx - 4, sx + 4, sb - 21, 0xf6f4ee);
    g.rect(sx - 3, sb - 24, 7, 3, NAVY[1]);
    g.set(sx, sb - 23, 0xf0c040);
    g.set(sx, sb - 7, 0x1a1a22);
    g.set(sx, sb - 4, 0x1a1a22);
  } else {
    // 큰 나무 화분 + 야자
    g.rect(8, 30, 14, 11, WOOD[2]);
    g.hl(8, 21, 30, WOOD[0]);
    g.hl(8, 21, 40, LIP[1]);
    for (let x = 9; x < 22; x += 4) g.vl(x + 1, 31, 39, WOOD[3]);
    g.vl(14, 12, 29, 0x8a6a4a);
    g.vl(15, 12, 29, 0x6a4a30);
    for (let y = 14; y < 29; y += 3) g.hl(14, 15, y, 0xa08060);
    for (const [dx, dy] of [[-12, 4], [12, 4], [-10, -3], [10, -3], [-4, -8], [5, -8], [0, 6]] as [number, number][])
      for (let k = 0; k <= 10; k++) {
        const x = 15 + Math.round((dx * k) / 10);
        const y = 12 + Math.round((dy * k) / 10) + Math.round(((k * k) / 100) * 4);
        g.set(x, y, k > 6 ? 0x3a8a48 : 0x5ab05a);
        if (k > 2) g.set(x, y + 1, 0x2a6a3a);
      }
  }
  g.outline(0.42);
  for (const [x, y, c] of bulbs) g.set(x, y, c);
  return { g, ax: 15, ay: 41, bulbs };
}

// ── 칸 번호 말뚝 · 다리 가로등 ──

export const POST_W = 12;
export const POST_H = 24;
/** 번호 말뚝 (그림 원점 = 왼쪽 위, 받침 = 아래 가운데 (6, 23)). 흰 칠 나무 말뚝 + 밧줄 감김 + 번호판 + 위에 작은 정박등(흰 갓·노란 유리). lamp = 정박등 자리 */
export function postArt(n: number, concept: MapConcept, free = false): { g: G; lamp: [number, number]; ax: number; ay: number } {
  const g = new G(POST_W + 10, POST_H);
  const cx = 6;
  const base = POST_H - 1;
  // 흰 칠 말뚝 (3px — 왼쪽 밝게, 아래는 칠 벗겨진 나무)
  for (let y = base - 13; y <= base; y++) {
    const low = y > base - 3;
    g.set(cx - 1, y, low ? 0xb08a60 : 0xfafaf6);
    g.set(cx, y, low ? 0x8a6a4a : 0xe4e2da);
    g.set(cx + 1, y, low ? 0x6a4a30 : 0xc4c2ba);
  }
  // 밧줄 감김 (두 줄)
  g.hl(cx - 1, cx + 1, base - 5, ROPE);
  g.hl(cx - 1, cx + 1, base - 4, ROPE_D);
  // 남색 번호판 (말뚝 앞 — 흰 숫자)
  const py = base - 12;
  g.rect(cx - 4, py, 9, 7, NAVY[1]);
  g.hl(cx - 4, cx + 4, py, NAVY[3]);
  g.hl(cx - 4, cx + 4, py + 6, NAVY[2]);
  number(g, cx, py + 1, n, 0xf6f4ee);
  // 정박등 (작은 흰 갓 + 노란 유리 — 말뚝 머리)
  const ly = base - 17;
  g.hl(cx - 1, cx + 1, ly - 1, 0xf4f4f0);
  g.rect(cx - 1, ly, 3, 2, 0xf6d88a);
  g.set(cx - 1, ly, 0xfff4c8);
  g.hl(cx - 1, cx + 1, ly + 2, 0xc8c4ba);
  g.hl(cx - 1, cx + 1, ly + 3, 0xe4e2da);
  g.hl(cx - 1, cx + 1, ly + 4, 0xfafaf6);
  if (snowy(concept)) {
    g.hl(cx - 1, cx + 1, ly - 2, SNOW);
    g.hl(cx - 4, cx + 4, py - 1, SNOW);
  }
  if (concept === "christmas") {
    // 빨간 리본 (번호판 위 양쪽)
    g.set(cx - 3, py - 1, 0xe83a3a);
    g.set(cx + 3, py - 1, 0xe83a3a);
    g.set(cx - 3, py - 2, 0xc82a2a);
    g.set(cx + 3, py - 2, 0xc82a2a);
  }
  // 빈 칸: 말뚝에 건 작은 「분양」 팻말 (민트 판 · 흰 + 표시 — 가까이 가면 글자 이름표)
  if (free) {
    const bx = cx + 3;
    const by = base - 9;
    g.set(cx + 2, by - 1, ROPE_D);
    g.rect(bx, by, 8, 6, 0x7fc9b8);
    g.hl(bx, bx + 7, by, 0xb8eadc);
    g.hl(bx, bx + 7, by + 5, 0x4f9686);
    g.hl(bx + 2, bx + 5, by + 2, 0xffffff);
    g.vl(bx + 3, by + 1, by + 4, 0xffffff);
    g.vl(bx + 4, by + 1, by + 4, 0xffffff);
    if (snowy(concept)) g.hl(bx, bx + 7, by - 1, SNOW);
  }
  g.outline(0.3);
  return { g, lamp: [cx, ly + 1], ax: cx, ay: base };
}

/** 다리 가로등 (가는 흰 쇠 기둥 + 둥근 갓 등) · 받침 = 아래 가운데 (4, 31) */
export function lampPostArt(concept: MapConcept): { g: G; lamp: [number, number] } {
  const g = new G(9, 32);
  const cx = 4;
  const base = 31;
  g.vl(cx, base - 21, base, 0xf2f2ee);
  g.vl(cx + 1, base - 21, base, 0xbcbcb6);
  g.rect(cx - 1, base - 2, 4, 2, 0x8a929a);
  g.hl(cx - 1, cx + 2, base - 2, 0xb0b8c0);
  // 갓 (남색) + 노란 유리 + 아래 받침
  g.hl(cx - 1, cx + 2, base - 27, NAVY[2]);
  g.hl(cx - 2, cx + 3, base - 26, NAVY[0]);
  g.rect(cx - 1, base - 25, 4, 3, 0xf6d88a);
  g.hl(cx, cx + 1, base - 25, 0xfff4c8);
  g.hl(cx - 1, cx + 2, base - 22, NAVY[2]);
  if (snowy(concept)) {
    g.hl(cx - 1, cx + 2, base - 28, SNOW);
    g.hl(cx - 2, cx + 3, base - 27, SNOW);
  }
  if (concept === "christmas") {
    // 기둥에 감긴 빨강·흰 리본 (지팡이 사탕)
    for (let y = base - 20; y < base - 2; y++) if ((y + base) % 4 < 2) g.set(cx, y, 0xe83a3a);
    // 갓 위 작은 호랑가시 잎
    g.set(cx - 2, base - 28, 0x2a8a48);
    g.set(cx + 3, base - 28, 0x2a8a48);
    g.set(cx + 1, base - 29, 0xe83a3a);
  }
  g.outline(0.3);
  return { g, lamp: [cx + 0.5, base - 24] };
}

// ── 마리나 사무소 ──

export const OFFICE_W = 76;
export const OFFICE_H = 70;
/** 사무소 그림 안 벽 왼쪽 x (월드 MARINA_OFFICE.x0 = 그림 x OFFICE_PAD) */
export const OFFICE_PAD = 8;
export type OfficeArt = { g: G; lit: G; lamps: [number, number][]; windows: [number, number][]; bulbs: [number, number, number][]; base: number };

export function officeArt(concept: MapConcept): OfficeArt {
  const g = new G(OFFICE_W, OFFICE_H);
  const snow = snowy(concept);
  const xmas = concept === "christmas";
  const X0 = OFFICE_PAD;
  const X1 = OFFICE_PAD + 55;
  const HB = OFFICE_H - 3;
  const HT = HB - 26; // 벽 위
  const RT = HT - 20; // 지붕 위
  const RB = HT + 1;
  const WALL = [0xf6f4ee, 0xe6e4dc, 0xcfccc2, 0xaeb2b4];
  // 벽 (흰 판자 — 4줄마다 그늘 줄)
  for (let y = HT; y <= HB; y++)
    for (let x = X0; x <= X1; x++) {
      const k = (y - HT) % 4;
      let c = k === 3 ? WALL[2] : k === 0 ? WALL[0] : WALL[1];
      if (x >= X1 - 1) c = WALL[3];
      if (y >= HB - 2) c = y === HB ? 0x34508c : 0x4a6ab0; // 남색 굽도리
      g.set(x, y, c);
    }
  g.hl(X0, X1, HT + 2, 0x9aa4b0);
  g.hl(X0, X1, HT + 3, 0xd4d8dc);
  // 문 (왼쪽 — 남색 판자 문 · 둥근 창 · 놋쇠 손잡이)
  const DX = X0 + 5;
  const DY = HT + 6;
  g.rect(DX - 1, DY - 1, 12, HB - DY - 1, 0xf8f8f4);
  g.rect(DX, DY, 10, HB - DY - 3, NAVY[1]);
  g.rect(DX + 1, DY + 1, 8, HB - DY - 5, NAVY[0]);
  g.vl(DX + 5, DY + 1, HB - 5, NAVY[1]);
  const PH = { x: DX + 5, y: DY + 5 };
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) {
      const r = Math.hypot(x, y);
      if (r <= 2.6) g.set(PH.x + x, PH.y + y, r > 1.7 ? 0xd8c070 : x < 0 && y < 0 ? 0x9ac8e8 : 0x6aa0c8);
    }
  g.set(DX + 8, DY + 11, 0xf0c060);
  g.hl(DX - 1, DX + 10, HB - 2, 0x8a6a4a);
  // 창구 (분양 창 — 미닫이 유리 · 차양 · 판매대)
  const Wn = { x: X0 + 20, y: HT + 7, w: 16, h: 10 };
  g.rect(Wn.x, Wn.y, Wn.w, Wn.h, 0xf8f8f4);
  g.rect(Wn.x + 1, Wn.y + 1, Wn.w - 2, Wn.h - 2, 0x2a4a68);
  g.rect(Wn.x + 2, Wn.y + 2, 4, 3, 0x6aa0c8);
  g.vl(Wn.x + Wn.w / 2, Wn.y + 1, Wn.y + Wn.h - 2, 0xd8d0bc);
  for (let x = Wn.x - 2; x <= Wn.x + Wn.w + 1; x++) {
    const blue = Math.floor((x - Wn.x + 2) / 2) % 2 === 0;
    for (let y = Wn.y - 4; y <= Wn.y - 2; y++) g.set(x, y, y === Wn.y - 4 ? (blue ? NAVY[3] : 0xffffff) : blue ? NAVY[0] : 0xf0f0ea);
    if ((x - Wn.x) % 2 === 0) g.set(x, Wn.y - 1, blue ? NAVY[1] : 0xd8d8d0);
  }
  g.hl(Wn.x - 2, Wn.x + Wn.w + 1, Wn.y + Wn.h, WOOD[1]);
  g.hl(Wn.x - 2, Wn.x + Wn.w + 1, Wn.y + Wn.h + 1, LIP[0]);
  // 판매대 위 작은 요트 모형 · 종
  g.hl(Wn.x + 2, Wn.x + 6, Wn.y + Wn.h - 1, 0xf6f2ea);
  g.vl(Wn.x + 4, Wn.y + Wn.h - 5, Wn.y + Wn.h - 2, 0x8a929a);
  g.set(Wn.x + 5, Wn.y + Wn.h - 4, 0xffffff);
  g.set(Wn.x + 5, Wn.y + Wn.h - 3, 0xffffff);
  g.set(Wn.x + Wn.w - 3, Wn.y + Wn.h - 1, 0xf0c060);
  // 오른쪽 둥근 창 둘 (현창)
  const port = (px: number, py: number) => {
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        const r = Math.hypot(x, y);
        if (r <= 3.4) g.set(px + x, py + y, r > 2.4 ? 0xc8a050 : r > 1.5 && x < 0 && y < 0 ? 0xb8dcf0 : 0x4a7aa8);
      }
    g.set(px - 1, py - 1, 0xe0f0fa);
  };
  port(X0 + 43, HT + 11);
  port(X0 + 51, HT + 11);
  // 벽에 건 구명환
  {
    const rx = X0 + 47;
    const ry = HT + 20;
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        const r = Math.hypot(x, y);
        if (r <= 3.3 && r >= 1.6) g.set(rx + x, ry + y, Math.floor(((Math.atan2(y, x) + Math.PI) * 4) / Math.PI) % 2 ? 0xf6f2ea : 0xe8503a);
      }
  }
  // 지붕 (남색 함석 — 골 무늬 · 흰 용마루 · 앞 처마)
  const ROOF = [NAVY[0], NAVY[1], NAVY[2], NAVY[3]];
  for (let y = RT; y <= RB; y++)
    for (let x = X0 - 3; x <= X1 + 3; x++) {
      const m = (x - X0 + 3) % 4;
      let c = m === 0 ? ROOF[2] : m === 1 ? ROOF[3] : ROOF[0];
      if (y - RT > 11 && m !== 0) c = mix(c, ROOF[1], 0.3);
      if (y === RB || y === RB - 1) c = ROOF[1];
      if (y === RT) c = 0xf4f4f0;
      if (y === RT + 1) c = 0xd8dce4;
      if (x === X0 - 3 || x === X1 + 3) c = ROOF[2];
      g.set(x, y, c);
    }
  // 간판 (지붕 앞 흰 판 — 닻 + 물결 + 달, 글씨는 장면 이름표)
  const SX = X0 + 12;
  const SY = RB - 13;
  g.rect(SX, SY, 31, 10, 0xf6f0e0);
  g.hl(SX, SX + 30, SY, 0xffffff);
  g.hl(SX, SX + 30, SY + 9, 0xc8bca0);
  g.vl(SX + 30, SY + 1, SY + 8, 0xd8ccb0);
  // 닻
  const ax = SX + 7;
  g.vl(ax, SY + 2, SY + 7, NAVY[2]);
  g.hl(ax - 2, ax + 2, SY + 3, NAVY[2]);
  g.set(ax, SY + 1, NAVY[2]);
  g.set(ax - 2, SY + 6, NAVY[2]);
  g.set(ax + 2, SY + 6, NAVY[2]);
  g.hl(ax - 1, ax + 1, SY + 7, NAVY[2]);
  // 달 (노란 초승달) + 물결 두 줄
  g.set(SX + 15, SY + 2, 0xf0c040);
  g.set(SX + 14, SY + 3, 0xf0c040);
  g.set(SX + 14, SY + 4, 0xf0c040);
  g.set(SX + 15, SY + 5, 0xf0c040);
  for (const [wy, c] of [
    [SY + 4, 0x3a6ab8],
    [SY + 7, 0x5a9ad8],
  ] as [number, number][])
    for (let x = SX + 18; x <= SX + 27; x++) g.set(x, wy + ((x & 1) === 0 ? 0 : 1), c);
  // 깃대 (사무소 왼쪽 — 남색 바탕 달 물결 깃발. 오른쪽은 부잔교 입구라 비운다)
  const FX = X0 - 6;
  g.vl(FX, RT - 12, HB, 0xd8dce4);
  g.vl(FX + 1, RT - 12, HB, 0x9aa4b0);
  g.set(FX, RT - 13, 0xf0c060);
  g.set(FX + 1, RT - 13, 0xc89a40);
  g.rect(FX + 2, RT - 11, 8, 5, NAVY[1]);
  g.hl(FX + 2, FX + 9, RT - 11, NAVY[3]);
  g.set(FX + 4, RT - 10, 0xf0c040);
  g.set(FX + 4, RT - 9, 0xf0c040);
  g.set(FX + 5, RT - 8, 0xf0c040);
  g.hl(FX + 6, FX + 9, RT - 7, 0xffffff);
  g.set(FX + 10, RT - 10, NAVY[1]);
  g.set(FX + 10, RT - 8, NAVY[1]);
  g.rect(FX - 1, HB - 1, 4, 2, 0x8a929a);
  if (snow) {
    for (let y = RT - 1; y <= RB - 3; y++)
      for (let x = X0 - 4; x <= X1 + 4; x++) {
        if (!g.solid(x, y) && y !== RT - 1) continue;
        if (y === RT - 1 && (x < X0 - 2 || x > X1 + 2)) continue;
        if (x >= SX && x <= SX + 30 && y >= SY && y <= SY + 9) continue;
        if (x >= FX && x <= FX + 10) continue;
        if (y > RB - 7 && hash(x, y, 51) < (y - (RB - 7)) * 0.3) continue;
        const ridge = (x - X0 + 3) % 4 === 0 && y > RT + 1;
        g.set(x, y, y >= RB - 6 ? SNOW_S : y <= RT ? 0xffffff : ridge ? 0xe4eef8 : SNOW);
      }
    g.hl(SX, SX + 30, SY, SNOW);
    for (let x = X0 - 2; x <= X1 + 2; x += 2 + Math.floor(hash(x, 9, 52) * 3)) {
      const len = 1 + Math.floor(hash(x, 8, 52) * 4);
      for (let k = 0; k < len; k++) g.set(x, RB + 1 + k, k === len - 1 ? 0xbcdcf0 : ICE);
    }
    g.hl(Wn.x - 2, Wn.x + Wn.w + 1, Wn.y - 4, SNOW);
  }
  const bulbs: [number, number, number][] = [];
  if (xmas) {
    // 문 리스
    const cx = PH.x;
    const cy = PH.y;
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const r = Math.hypot(x, y);
        if (r <= 4.2 && r >= 2.4) g.set(cx + x, cy + y, hash(x, y, 61) < 0.3 ? 0x5ac070 : 0x2a8a48);
      }
    g.set(cx - 1, cy + 4, 0xe83a3a);
    g.set(cx + 1, cy + 4, 0xe83a3a);
    g.set(cx, cy + 4, 0xff6a5a);
    // 처마 전구 줄
    for (let x = X0 - 2; x <= X1 + 2; x++) {
      const t = ((x - X0 + 2) % 15) / 15;
      const yy = RB + 1 + Math.round(2 * 4 * t * (1 - t));
      g.set(x, yy, 0x2a3a2a);
      if ((x - X0) % 4 === 1) bulbs.push([x, yy + 1, BULBS[((x - X0) >> 2) % 4]]);
    }
    // 깃대에 감은 초록 줄 + 별
    for (let y = RT - 4; y < HB - 2; y += 3) g.set(FX + (y % 2), y, 0x2a8a48);
    g.set(FX, RT - 15, 0xfff0a0);
    g.hl(FX - 1, FX + 1, RT - 14, 0xffe060);
  }
  g.outline(0.45);
  for (const [bx, by, c] of bulbs) g.set(bx, by, c);
  // 밤 창 불빛
  const lit = new G(OFFICE_W, OFFICE_H);
  for (let y = Wn.y + 1; y < Wn.y + Wn.h - 1; y++) for (let x = Wn.x + 1; x < Wn.x + Wn.w - 1; x++) if (x !== Wn.x + Wn.w / 2) lit.set(x, y, y < Wn.y + 3 ? 0xfff0b0 : 0xffd070);
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) lit.set(PH.x + x, PH.y + y, 0xffe090);
  for (const px of [X0 + 43, X0 + 51]) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.hypot(x, y) <= 2.2) lit.set(px + x, HT + 11 + y, 0xffd890);
  return {
    g,
    lit,
    lamps: [],
    windows: [
      [Wn.x + Wn.w / 2, Wn.y + Wn.h / 2],
      [X0 + 47, HT + 11],
    ],
    bulbs,
    base: HB,
  };
}

// ── 선박용품점 (사무소와 다른 모양: 박공 지붕 보트하우스 · 청록 판자 벽 · 큰 진열창 · 빨강·흰 줄 차양 · 키 모양 걸이 간판 · 옆 깃발 진열대) ──
export const SHOP_W = 84;
export const SHOP_H = 76;
/** 그림 안 벽 왼쪽 x (월드 MARINA_SHOP.x0 = 그림 x SHOP_PAD) */
export const SHOP_PAD = 6;
export function shopArt(concept: MapConcept): OfficeArt {
  const g = new G(SHOP_W, SHOP_H);
  const snow = snowy(concept);
  const xmas = concept === "christmas";
  const X0 = SHOP_PAD;
  const X1 = SHOP_PAD + 59;
  const HB = SHOP_H - 3;
  const HT = HB - 27; // 벽 위
  const CX = (X0 + X1) / 2;
  const PEAK = HT - 24; // 박공 꼭대기
  const TEAL = [0x7fc4bc, 0x62aaa4, 0x4a8e8a, 0x357072];
  // 벽 (청록 세로 판자 — 3px마다 이음, 오른쪽 그늘)
  for (let y = HT; y <= HB; y++)
    for (let x = X0; x <= X1; x++) {
      const k = (x - X0) % 3;
      let c = k === 2 ? TEAL[2] : k === 0 ? TEAL[0] : TEAL[1];
      if (x >= X1 - 1) c = TEAL[3];
      if (y >= HB - 2) c = y === HB ? 0x5a4030 : 0x7a5638; // 나무 굽도리
      g.set(x, y, c);
    }
  // 박공 (세모 — 흰 테 · 안쪽 청록 판자 · 둥근 창)
  for (let y = PEAK; y < HT; y++) {
    const half = Math.round(((y - PEAK) / (HT - PEAK)) * (X1 - X0 + 6) / 2);
    for (let x = Math.round(CX - half); x <= Math.round(CX + half); x++) {
      const edge = x <= Math.round(CX - half) + 1 || x >= Math.round(CX + half) - 1;
      g.set(x, y, edge ? 0xf6f4ee : (x - X0) % 3 === 2 ? TEAL[2] : TEAL[1]);
    }
  }
  // 지붕 (박공 양쪽 비탈 — 짙은 빨강 함석, 앞 처마 두께)
  const ROOF = [0xd8574a, 0xb8443a, 0x93332c, 0xf07a68];
  for (let y = PEAK - 3; y < HT + 2; y++) {
    const t = (y - PEAK + 3) / (HT + 2 - PEAK + 3);
    const half = Math.round(t * (X1 - X0 + 14) / 2);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const x = Math.round(CX + side * (half - k + 2));
        g.set(x, y, k === 0 ? ROOF[2] : k === 3 ? ROOF[3] : ROOF[(y + k) % 2]);
      }
    }
  }
  g.vl(Math.round(CX), PEAK - 4, PEAK - 2, 0xf4f4f0);
  // 박공 둥근 창 (현창)
  for (let y = -3; y <= 3; y++)
    for (let x = -3; x <= 3; x++) {
      const r = Math.hypot(x, y);
      if (r <= 3.4) g.set(Math.round(CX) + x, PEAK + 12 + y, r > 2.4 ? 0xc8a050 : x < 0 && y < 0 ? 0xb8dcf0 : 0x4a7aa8);
    }
  // 큰 진열창 (왼쪽 — 나무 창틀 · 안에 구명환 · 깃발 · 랜턴 · 밧줄)
  const Wn = { x: X0 + 4, y: HT + 6, w: 30, h: 14 };
  g.rect(Wn.x - 1, Wn.y - 1, Wn.w + 2, Wn.h + 2, 0xf6f4ee);
  g.rect(Wn.x, Wn.y, Wn.w, Wn.h, 0x2a4a68);
  g.rect(Wn.x + 1, Wn.y + 1, 6, 3, 0x6aa0c8);
  g.vl(Wn.x + 15, Wn.y, Wn.y + Wn.h - 1, 0xf6f4ee);
  g.hl(Wn.x, Wn.x + Wn.w - 1, Wn.y + Wn.h - 4, 0x8a6a4a); // 진열 선반
  // 구명환
  for (let y = -3; y <= 3; y++)
    for (let x = -3; x <= 3; x++) {
      const r = Math.hypot(x, y);
      if (r <= 3.2 && r >= 1.6) g.set(Wn.x + 6 + x, Wn.y + 6 + y, Math.floor(((Math.atan2(y, x) + Math.PI) * 4) / Math.PI) % 2 ? 0xf6f2ea : 0xe8503a);
    }
  // 작은 깃발 셋 (진열 — 빨강·노랑·남색)
  for (const [i, c] of [0xd8483c, 0xf0c040, 0x34508c].entries()) {
    const fx = Wn.x + 18 + i * 4;
    g.vl(fx, Wn.y + 3, Wn.y + Wn.h - 5, 0xc8c0a8);
    g.rect(fx + 1, Wn.y + 3, 2, 2, c);
    g.set(fx + 1, Wn.y + 5, c);
  }
  // 랜턴 · 밧줄 사리 (선반 위)
  g.rect(Wn.x + 10, Wn.y + Wn.h - 7, 2, 3, 0xf6d88a);
  g.set(Wn.x + 10, Wn.y + Wn.h - 8, 0x3a3a44);
  g.hl(Wn.x + 26, Wn.x + 28, Wn.y + Wn.h - 5, ROPE);
  // 빨강·흰 줄 차양 (진열창 위 — 아래 물결 끝)
  for (let x = Wn.x - 3; x <= Wn.x + Wn.w + 2; x++) {
    const red = Math.floor((x - Wn.x + 3) / 3) % 2 === 0;
    for (let y = Wn.y - 5; y <= Wn.y - 2; y++) g.set(x, y, y === Wn.y - 5 ? (red ? 0xf07a68 : 0xffffff) : red ? 0xd8483c : 0xf6f2ea);
    if ((x - Wn.x) % 3 === 0) g.set(x, Wn.y - 1, red ? 0xa8302a : 0xd8d8d0);
  }
  // 문 (오른쪽 — 남색 판자 문 · 둥근 손잡이 · 위 작은 창)
  const DX = X1 - 16;
  const DY = HT + 5;
  g.rect(DX - 1, DY - 1, 12, HB - DY - 1, 0xf6f4ee);
  g.rect(DX, DY, 10, HB - DY - 3, NAVY[1]);
  g.rect(DX + 2, DY + 2, 6, 4, 0x8ac0e0);
  g.vl(DX + 5, DY + 2, DY + 5, NAVY[1]);
  g.set(DX + 8, DY + 12, 0xf0c060);
  g.hl(DX - 1, DX + 10, HB - 2, 0x8a6a4a);
  // 키(타륜) 모양 걸이 간판 (문 위 처마에서 내민 쇠 걸이)
  const sx = X1 + 3;
  const sy = HT + 3;
  g.hl(X1 - 1, sx + 3, HT + 1, IRON[2]);
  g.vl(sx, HT + 2, sy - 3, IRON[2]);
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++) {
      const r = Math.hypot(x, y);
      if ((r <= 4.3 && r >= 3) || r <= 1.3) g.set(sx + x, sy + 2 + y, 0xb08a50);
      if (r < 3 && (x === 0 || y === 0)) g.set(sx + x, sy + 2 + y, 0x8a6a3a);
    }
  // 옆 깃발 진열대 (동쪽 벽 바깥 — 깃대 셋)
  for (const [i, c] of [0x4a9ad8, 0xf0c040, 0xd8483c].entries()) {
    const fx = X1 + 5 + i * 4;
    g.vl(fx, HB - 18 + i * 2, HB, 0xd8dce4);
    g.rect(fx + 1, HB - 18 + i * 2, 3, 3, c);
    g.set(fx + 1, HB - 15 + i * 2, c);
  }
  g.rect(X1 + 3, HB - 2, 14, 3, WOOD[2]);
  g.hl(X1 + 3, X1 + 16, HB - 2, WOOD[0]);
  if (snow) {
    for (let y = PEAK - 4; y < HT + 2; y++) {
      const t = (y - PEAK + 3) / (HT + 2 - PEAK + 3);
      const half = Math.round(t * (X1 - X0 + 14) / 2);
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) if (hash(y, k, side + 5) < 0.85) g.set(Math.round(CX + side * (half - k + 2)), y - 1, k === 0 ? SNOW_S : SNOW);
    }
    for (let x = X0 - 4; x <= X1 + 4; x += 2 + Math.floor(hash(x, 9, 53) * 3)) {
      const len = 1 + Math.floor(hash(x, 8, 53) * 3);
      for (let k = 0; k < len; k++) g.set(x, HT + 2 + k, k === len - 1 ? 0xbcdcf0 : ICE);
    }
    g.hl(Wn.x - 3, Wn.x + Wn.w + 2, Wn.y - 6, SNOW);
  }
  const bulbs: [number, number, number][] = [];
  if (xmas) {
    // 박공 테 따라 전구 · 문에 리스
    for (let y = PEAK; y < HT; y += 3) {
      const half = Math.round(((y - PEAK) / (HT - PEAK)) * (X1 - X0 + 6) / 2);
      bulbs.push([Math.round(CX - half), y, BULBS[(y >> 1) % 4]]);
      bulbs.push([Math.round(CX + half), y, BULBS[((y >> 1) + 2) % 4]]);
    }
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        const r = Math.hypot(x, y);
        if (r <= 3.3 && r >= 1.8) g.set(DX + 5 + x, DY + 11 + y, hash(x, y, 63) < 0.3 ? 0x5ac070 : 0x2a8a48);
      }
    g.set(DX + 5, DY + 14, 0xe83a3a);
  }
  g.outline(0.45);
  for (const [bx, by, c] of bulbs) g.set(bx, by, c);
  const lit = new G(SHOP_W, SHOP_H);
  for (let y = Wn.y + 1; y < Wn.y + Wn.h - 1; y++) for (let x = Wn.x; x < Wn.x + Wn.w; x++) if ((g.get(x, y) >>> 8) === 0x2a4a68) lit.set(x, y, y < Wn.y + 4 ? 0xfff0b0 : 0xffd070);
  for (let y = DY + 2; y < DY + 6; y++) for (let x = DX + 2; x < DX + 8; x++) lit.set(x, y, 0xffe090);
  return {
    g,
    lit,
    lamps: [],
    windows: [
      [Wn.x + Wn.w / 2, Wn.y + Wn.h / 2],
      [DX + 5, DY + 4],
    ],
    bulbs,
    base: HB,
  };
}
