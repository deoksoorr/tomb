import type * as Phaser from "phaser";
import { hash01 as H, makeCanvas, paintDigits, paintDisc as disc, paintRect as R, paintRing as ring, SHIP_GIMMICKS, SHIP_H, SHIP_TABLES, SHIP_TOP, SHIP_VALVES, SHIP_W, type ShipCtx as Ctx } from "./shipArt";

// 12/6 운영자 「판이 커졌는데 텅 비어 보인다」: 층마다 판 전체에 배 안 장식을 촘촘히.
//  - 줄(가로 벽): 1층 난간 · 2층 복도 벽(방문 2xx·둥근 창·액자) · 3층 기계 줄 — 군데군데 트인 길. 발밑 띠만 막는다 (ShipArena 충돌·길찾기)
//  - 소품: 층마다 10여 가지 (구명보트·상자·환기통 / 소파·이층 침대·옷장 / 보일러·발전기·계기판·드럼통…) — 깊이는 발 y (캐릭터와 앞뒤가 맞게)
//  - 바닥 무늬(decals): 해치·밧줄·그물·서류·물웅덩이·러그·기름 얼룩 (바닥 그림에 굽는다)
// 자리는 결정적(해시)이고, 문·밸브·정수기·보관실·출발점·술상 둘레는 비운다.

export type PropKind =
  | "lifeboat" | "crates" | "barrels" | "vent" | "bench" | "ringStand" | "lamppost" | "kelp" | "exitSign" | "deckchair"
  | "sofa" | "armchair" | "trunk" | "bunk" | "cart" | "plant" | "wardrobe" | "floorLamp" | "chair"
  | "netPile" | "dining" | "turbine" | "pillar"
  | "boiler" | "generator" | "panel" | "pipes" | "drums" | "bench2" | "sojuCrate" | "standBanner";
export type ShipSolid = { x: number; y: number; w: number; h: number };
export type ShipProp = { key: string; kind: PropKind; v: number; x: number; y: number; w: number; h: number; solid: ShipSolid | null };
export type ShipRow = { y: number; x0: number; x1: number; key: string; h: number };
export type ShipLayout = { rows: ShipRow[]; props: ShipProp[]; solids: ShipSolid[] };

const TINT = [0x0c1e30, 0x0c1438, 0x081428] as const;
/** 물속 빛깔: 그린 것만 남색으로 덮는다 (바닥과 같은 어둑함) */
function sink(c: Ctx, w: number, h: number, f: number, a = 0.32) {
  c.globalCompositeOperation = "source-atop";
  const t = TINT[f];
  c.fillStyle = `rgba(${(t >> 16) & 255},${(t >> 8) & 255},${t & 255},${a})`;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "source-over";
}
const shade = (c: Ctx, x: number, y: number, w: number, h: number, a = 0.35) => R(c, x, y, w, h, 0x000000, a);

// ── 1층 갑판 ──

function railSeg(c: Ctx, w: number, v: number) {
  // 흰 난간 두 줄 · 기둥 12px마다 · 녹 · 군데군데 구명튜브·해초
  for (let x = 0; x < w; x++) {
    R(c, x, 2, 1, 2, H(x, v, 1) < 0.08 ? 0x8a5a3a : 0xc4ced2);
    R(c, x, 9, 1, 1, 0x8a9aa0);
    if (x % 12 === 2) R(c, x, 2, 2, 14, 0xa8b4b8);
  }
  shade(c, 0, 15, w, 2, 0.4);
  for (let x = 20; x < w - 16; x += 46 + Math.floor(H(v, x, 2) * 30)) {
    const k = H(x, v, 3);
    if (k < 0.45) ring(c, x, 9, 3, 6, (t) => (((t * 2) / Math.PI + 4) % 2 < 1 ? 0xc83a2a : 0xe0dcd0));
    else if (k < 0.75) for (let t = 0; t < 14; t++) R(c, x + Math.round(Math.sin(t * 0.6 + x) * 1.5), 2 + t, 2, 1, t % 4 < 2 ? 0x2a7a4a : 0x3a9a5a);
  }
}
function lifeboat(c: Ctx) {
  // 받침대 두 개 위 주황 구명보트 (덮개 찢김)
  R(c, 6, 10, 3, 22, 0x8a9498);
  R(c, 63, 10, 3, 22, 0x8a9498);
  R(c, 6, 8, 10, 3, 0x8a9498);
  R(c, 56, 8, 10, 3, 0x8a9498);
  for (let y = 0; y < 14; y++) {
    const inset = Math.round(Math.abs(y - 4) * 0.9);
    R(c, 2 + inset + (y > 8 ? y - 8 : 0), 12 + y, 68 - inset * 2 - (y > 8 ? (y - 8) * 2 : 0), 1, y < 3 ? 0xe8804a : y < 9 ? 0xd8602a : 0xa8481e);
  }
  R(c, 6, 13, 60, 4, 0x3a6a8a);
  R(c, 6, 13, 60, 1, 0x5a8aaa);
  R(c, 30, 13, 9, 4, 0x1a2a3a);
  R(c, 10, 19, 52, 1, 0xf0e0c0);
  shade(c, 6, 30, 60, 3, 0.4);
}
function crates(c: Ctx, v: number) {
  const box = (x: number, y: number, s: number) => {
    R(c, x, y, s, s - 2, 0x8a5a2a);
    R(c, x, y, s, 2, 0xa8743a);
    R(c, x + 1, y + 3, s - 2, 1, 0x5a3818);
    R(c, x + 1, y + Math.floor(s / 2), s - 2, 1, 0x5a3818);
    for (let k = 0; k < s - 2; k++) R(c, x + 1 + k, y + 2 + Math.floor((k * (s - 4)) / s), 1, 1, 0x6a4420);
  };
  box(2, 12, 16);
  box(18, 14, 14);
  if (v !== 1) box(8, 0, 13);
  if (v === 2) {
    R(c, 3, 26, 30, 2, 0x000000);
  }
  shade(c, 2, 26, 30, 2, 0.45);
}
function barrels(c: Ctx, v: number) {
  const drum = (x: number, y: number, col: number) => {
    R(c, x, y, 12, 16, col);
    R(c, x, y, 12, 2, 0xd0d4d0);
    R(c, x, y + 5, 12, 1, 0x000000);
    R(c, x, y + 10, 12, 1, 0x000000);
    R(c, x + 2, y + 2, 2, 12, 0xffffff, 0.25);
    if (H(x, y, v) < 0.6) R(c, x + 7, y + 7, 3, 4, 0x8a4a1e);
  };
  drum(1, 6, v ? 0x2a5a8a : 0x8a3a2a);
  drum(13, 8, 0x5a6a2a);
  shade(c, 1, 22, 26, 2, 0.45);
}
function vent(c: Ctx) {
  // 배 환기통 (나팔 모양 · 흰 페인트 벗겨짐)
  R(c, 6, 14, 6, 16, 0xc8d0d0);
  R(c, 6, 14, 2, 16, 0xe8ecec);
  disc(c, 9, 9, 8, 7, 0xd8dcdc);
  disc(c, 10, 9, 5, 5, 0x1a2228);
  R(c, 4, 22, 3, 2, 0x8a5a3a);
  R(c, 10, 18, 2, 3, 0x8a5a3a);
  shade(c, 4, 29, 10, 2, 0.45);
}
function bench(c: Ctx) {
  for (let i = 0; i < 3; i++) R(c, 0, 4 + i * 4, 34, 3, i % 2 ? 0x6a4a2a : 0x7a5a34);
  R(c, 2, 16, 2, 5, 0x3a3a3a);
  R(c, 30, 16, 2, 5, 0x3a3a3a);
  R(c, 0, 0, 34, 3, 0x5a3a20);
  shade(c, 1, 20, 33, 2, 0.4);
}
function ringStand(c: Ctx) {
  R(c, 6, 4, 2, 22, 0x8a9498);
  ring(c, 7, 10, 3, 7, (t) => (((t * 2) / Math.PI + 4) % 2 < 1 ? 0xc83a2a : 0xe8e4d8));
  shade(c, 3, 25, 9, 2, 0.4);
}
function lamppost(c: Ctx) {
  R(c, 5, 8, 3, 36, 0x3a4248);
  R(c, 2, 4, 9, 6, 0x2a3036);
  R(c, 3, 5, 7, 3, 0xe8d890);
  R(c, 2, 43, 9, 3, 0x2a3036);
  for (let t = 0; t < 18; t++) R(c, 4 + Math.round(Math.sin(t * 0.7) * 2), 20 + t, 2, 1, 0x2a7a4a);
}
function kelp(c: Ctx, v: number) {
  for (let s = 0; s < 3; s++)
    for (let t = 0; t < 26 - s * 5; t++) R(c, 3 + s * 4 + Math.round(Math.sin(t * 0.35 + s + v) * 2), 30 - t, 2, 1, (t + s) % 5 < 3 ? 0x24704a : 0x3a9a5a);
}
function exitSign(c: Ctx) {
  R(c, 9, 12, 2, 14, 0x5a5a5a);
  R(c, 0, 0, 22, 12, 0x1a7a3a);
  R(c, 1, 1, 20, 10, 0x2aa04a);
  // 달리는 사람 · 화살표
  R(c, 4, 3, 2, 2, 0xffffff);
  R(c, 4, 5, 2, 3, 0xffffff);
  R(c, 3, 8, 1, 2, 0xffffff);
  R(c, 6, 8, 1, 2, 0xffffff);
  R(c, 11, 5, 7, 2, 0xffffff);
  R(c, 15, 3, 2, 6, 0xffffff);
}
function netPile(c: Ctx, v: number) {
  // 엉킨 그물 더미 · 부표 · 밧줄
  for (let y = 0; y < 18; y++) {
    const half = Math.round(22 * Math.sqrt(1 - ((y - 12) / 13) ** 2));
    for (let x = 22 - half; x < 22 + half; x++) if ((x + y) % 3 === 0 || (x - y) % 3 === 0) R(c, x, y + 4, 1, 1, y < 6 ? 0x7a8a6a : 0x5a6a4a);
  }
  disc(c, 10, 14, 4, 3, v ? 0xe8802a : 0xd84a3a);
  disc(c, 32, 16, 3, 3, 0xe8e4d8);
  for (let t = 0; t < 30; t++) R(c, 4 + t, 20 + Math.round(Math.sin(t * 0.5) * 1.5), 1, 1, 0x9a8a5a);
}
function deckchair(c: Ctx) {
  for (let i = 0; i < 8; i++) R(c, i * 2, 4 + i, 3, 2, i % 2 ? 0x2a6aa0 : 0xe8e4d8);
  R(c, 0, 12, 18, 1, 0x6a4a2a);
}

/** 1층 가운데 줄: 흰 갑판실 벽 (둥근 창 · 녹물 자국 · 「비상구」 · 위 난간) */
function deckHouse(c: Ctx, w: number, h: number, v: number) {
  R(c, 0, 6, w, h - 6, 0xb8c0bc);
  R(c, 0, 6, w, 2, 0xd8e0dc);
  R(c, 0, h - 6, w, 5, 0x5a6a6a);
  for (let x = 0; x < w; x += 2) if (H(x, v, 41) < 0.5) R(c, x, 8 + Math.floor(H(x, v, 42) * 6), 1, 4 + Math.floor(H(x, v, 43) * 14), 0x8a5a3a, 0.55);
  for (let x = 0; x < w; x++) {
    R(c, x, 0, 1, 1, 0xc4ced2);
    if (x % 12 === 2) R(c, x, 0, 2, 7, 0xa8b4b8);
  }
  for (let x = 22; x + 10 < w; x += 40) {
    ring(c, x, 22, 6, 8, () => 0x8a9498);
    disc(c, x, 22, 5, 5, 0x0c2030);
    R(c, x - 3, 19, 2, 1, 0x6ab0d0);
  }
  for (let x = 0; x < w; x++) if (H(x, v, 44) < 0.12) for (let t = 0; t < 8; t++) R(c, x + Math.round(Math.sin(t) * 1), h - 7 - t, 1, 1, 0x2a7a4a);
}

// ── 2층 객실 ──

function wallSeg(c: Ctx, w: number, h: number, start: number, v: number) {
  // 청록 복도 벽 (위 몰딩 · 벽판 · 걸레받이) + 방문 64px마다 · 사이에 둥근 창·액자·벽등
  R(c, 0, 0, w, h, 0x1e3a44);
  R(c, 0, 0, w, 3, 0x2e5a64);
  R(c, 0, 3, w, 1, 0x0e2028);
  for (let x = 0; x < w; x += 16) R(c, x, 8, 1, h - 16, 0x16303a);
  R(c, 0, h - 8, w, 6, 0x3a2a22);
  R(c, 0, h - 8, w, 1, 0x5a4232);
  for (let x = 0; x < w; x++) if (H(x, v, 4) < 0.25) R(c, x, h - 22 + Math.floor(H(x, v, 5) * 12), 1, 2, 0x0e2a30, 0.8);
  let n = start;
  for (let x = 20; x + 28 < w; x += 64) {
    // 방문 + 번호판 (가끔 열려 어둡다)
    const open = H(x, v, 6) < 0.25;
    R(c, x, 10, 26, h - 18, 0x2a1a18);
    R(c, x + 2, 12, 22, h - 20, open ? 0x0a0608 : 0x4a2e26);
    if (!open) {
      R(c, x + 2, 12, 22, 1, 0x6a4434);
      R(c, x + 18, 24, 2, 3, 0xb89a40);
    }
    R(c, x + 5, 3, 16, 7, 0xb8a078);
    paintDigits(c, x + 7, 4, String(n++), 0x2a1a10);
    const mx = x + 45;
    if (mx + 10 < w) {
      const k = H(mx, v, 7);
      if (k < 0.5) {
        ring(c, mx, 20, 5, 7, () => 0x8aa0a8);
        disc(c, mx, 20, 4, 4, 0x0c2030);
        R(c, mx - 2, 17, 2, 1, 0x6ab0d0);
      } else if (k < 0.8) {
        // 비뚤어진 액자 (바다 풍경)
        const t = k < 0.65 ? 1 : 0;
        R(c, mx - 7, 14 + t, 14, 10, 0x8a6a3a);
        R(c, mx - 6, 15 + t, 12, 8, 0x3a6a8a);
        R(c, mx - 6, 20 + t, 12, 3, 0x2a4a5a);
      } else {
        R(c, mx - 2, 14, 4, 5, 0x4a3a22);
        R(c, mx - 1, 15, 2, 3, 0xe8d890);
      }
    }
  }
}
function sofa(c: Ctx, v: number) {
  const col = v ? 0x7a2a3a : 0x24507a;
  R(c, 0, 4, 38, 8, col);
  R(c, 0, 4, 38, 2, v ? 0x9a3a4a : 0x3a6a9a);
  R(c, 0, 11, 38, 8, v ? 0x6a2030 : 0x1e4468);
  R(c, 0, 6, 4, 13, v ? 0x5a1828 : 0x1a3a5a);
  R(c, 34, 6, 4, 13, v ? 0x5a1828 : 0x1a3a5a);
  R(c, 12, 12, 1, 6, 0x000000, 0.3);
  R(c, 25, 12, 1, 6, 0x000000, 0.3);
  shade(c, 1, 19, 37, 2, 0.45);
}
function armchair(c: Ctx, v: number) {
  R(c, 2, 2, 16, 8, v ? 0x5a6a3a : 0x24507a);
  R(c, 0, 8, 20, 9, v ? 0x4a5a2a : 0x1e4468);
  R(c, 3, 17, 2, 3, 0x2a1a10);
  R(c, 15, 17, 2, 3, 0x2a1a10);
  shade(c, 1, 19, 19, 2, 0.4);
}
function trunk(c: Ctx) {
  R(c, 0, 2, 22, 12, 0x6a3a1e);
  R(c, 0, 2, 22, 3, 0x8a4e2a);
  R(c, 5, 2, 2, 12, 0xb89a40);
  R(c, 15, 2, 2, 12, 0xb89a40);
  R(c, 9, 6, 4, 3, 0xd8c060);
  // 흘러나온 서류
  R(c, 21, 10, 6, 4, 0xd8dcd0);
  shade(c, 0, 14, 22, 2, 0.45);
}
function bunk(c: Ctx) {
  R(c, 0, 0, 3, 36, 0x6a5a4a);
  R(c, 29, 0, 3, 36, 0x6a5a4a);
  for (const y of [6, 22]) {
    R(c, 2, y, 28, 6, 0xd8d4c8);
    R(c, 2, y, 28, 2, 0xe8e4d8);
    R(c, 3, y + 1, 7, 3, 0xf0f0f0);
    R(c, 10, y + 2, 20, 4, 0x3a5a8a);
  }
  shade(c, 0, 35, 32, 2, 0.45);
}
function cart(c: Ctx) {
  R(c, 0, 8, 24, 3, 0xc8ccd0);
  R(c, 0, 16, 24, 2, 0xa8acb0);
  R(c, 1, 8, 1, 12, 0x8a8e92);
  R(c, 22, 8, 1, 12, 0x8a8e92);
  disc(c, 9, 6, 6, 4, 0xd8dcdc);
  R(c, 8, 1, 2, 2, 0xe8ecec);
  R(c, 16, 4, 3, 4, 0x2a8a4a);
  disc(c, 3, 21, 1, 1, 0x1a1a1a);
  disc(c, 21, 21, 1, 1, 0x1a1a1a);
}
function plant(c: Ctx) {
  R(c, 3, 14, 8, 8, 0x8a4a2a);
  R(c, 2, 14, 10, 2, 0xa85a32);
  for (let t = 0; t < 12; t++) R(c, 6 + Math.round(Math.sin(t * 0.8) * 3), 14 - t, 1, 1, 0x5a5a2a);
  R(c, 3, 4, 2, 2, 0x6a6a30);
  R(c, 9, 6, 2, 2, 0x6a6a30);
}
function wardrobe(c: Ctx) {
  R(c, 0, 0, 26, 38, 0x5a3a22);
  R(c, 0, 0, 26, 2, 0x7a5232);
  R(c, 2, 4, 11, 32, 0x4a2e1a);
  R(c, 13, 4, 11, 32, 0x0a0608);
  R(c, 15, 6, 3, 10, 0x3a5a8a);
  R(c, 19, 6, 3, 12, 0x8a3a3a);
  R(c, 11, 18, 1, 3, 0xb89a40);
  shade(c, 0, 37, 26, 2, 0.45);
}
function floorLamp(c: Ctx) {
  R(c, 4, 8, 2, 24, 0x8a7a5a);
  R(c, 0, 0, 10, 8, 0xd8c8a0);
  R(c, 1, 6, 8, 2, 0xb8a880);
  R(c, 1, 31, 8, 2, 0x5a4a3a);
}
function dining(c: Ctx, v: number) {
  // 식탁 + 쓰러진 의자 둘 · 접시 · 와인잔
  R(c, 6, 8, 34, 12, 0xe8e4d8);
  R(c, 6, 8, 34, 2, 0xffffff);
  R(c, 6, 18, 34, 3, 0xb8b4a8);
  R(c, 9, 21, 2, 7, 0x4a3018);
  R(c, 35, 21, 2, 7, 0x4a3018);
  disc(c, 16, 13, 4, 2, 0xc8ccc8);
  disc(c, 30, 13, 4, 2, 0xc8ccc8);
  R(c, 23, 6, 2, 6, 0xb8d8e8, 0.8);
  R(c, 0, 20, 5, 8, v ? 0x5a3a22 : 0x6a4a2a);
  R(c, 41, 22, 6, 4, 0x6a4a2a);
  shade(c, 4, 27, 40, 2, 0.45);
}
function chair(c: Ctx) {
  // 쓰러진 의자
  R(c, 0, 6, 14, 3, 0x6a4a2a);
  R(c, 12, 0, 3, 9, 0x6a4a2a);
  R(c, 2, 9, 1, 3, 0x4a3018);
  R(c, 10, 9, 1, 3, 0x4a3018);
}

// ── 3층 기관실 ──

function boiler(c: Ctx, v: number) {
  // 녹슨 보일러 (리벳 · 노란 계기 · 위로 관)
  R(c, 2, 10, 52, 40, 0x2a2e38);
  R(c, 2, 10, 52, 2, 0x4a4e5a);
  R(c, 4, 14, 48, 34, 0x22262e);
  for (let y = 16; y < 46; y += 6) for (let x = 6; x < 50; x += 8) R(c, x, y, 1, 1, 0x5a5e68);
  disc(c, 18, 26, 6, 6, 0x1a1c22);
  disc(c, 18, 26, 5, 5, 0xc8a040);
  R(c, 18, 22, 1, 4, 0x1a1a1a);
  R(c, 30, 20, 16, 10, 0x1a1c22);
  R(c, 31, 21, 14, 8, v ? 0x3a8a4a : 0xa83a2a, 0.7);
  for (let x = 4; x < 52; x++) if (H(x, v, 9) < 0.3) R(c, x, 36 + Math.floor(H(x, v, 8) * 10), 1, 3, 0x6a3a1a, 0.8);
  R(c, 10, 0, 6, 12, 0x9a6a3a);
  R(c, 10, 0, 2, 12, 0xba8a4a);
  R(c, 38, 2, 6, 10, 0x9a6a3a);
  shade(c, 2, 49, 52, 2, 0.5);
}
function generator(c: Ctx) {
  R(c, 0, 8, 62, 32, 0x30343e);
  R(c, 0, 8, 62, 2, 0x50545e);
  disc(c, 18, 24, 11, 11, 0x1a1c22);
  for (let a = 0; a < 6; a++) R(c, 18 + Math.round(Math.cos(a) * 6) - 1, 24 + Math.round(Math.sin(a) * 6) - 1, 3, 3, 0x6a6e78);
  disc(c, 18, 24, 3, 3, 0x8a8e98);
  for (let x = 36; x < 58; x += 4) R(c, x, 14, 2, 22, 0x1a1c22);
  R(c, 2, 4, 58, 4, 0xc89a28);
  for (let x = 2; x < 60; x += 8) R(c, x, 4, 4, 4, 0x141418);
  shade(c, 0, 39, 62, 2, 0.5);
}
function panel(c: Ctx, v: number) {
  R(c, 0, 4, 40, 32, 0x2a3036);
  R(c, 0, 4, 40, 2, 0x4a5058);
  R(c, 3, 8, 34, 12, 0x101418);
  for (let i = 0; i < 6; i++) R(c, 5 + i * 5, 10 + (i % 2) * 4, 3, 2, [0xe84a3a, 0x4ae86a, 0xe8c84a][(i + v) % 3]);
  disc(c, 10, 27, 4, 4, 0xc8a040);
  disc(c, 28, 27, 4, 4, 0xc8a040);
  R(c, 10, 24, 1, 3, 0x1a1a1a);
  R(c, 28, 25, 2, 1, 0x1a1a1a);
  shade(c, 0, 35, 40, 2, 0.5);
}
function pipes(c: Ctx, v: number) {
  for (let i = 0; i < 3; i++) {
    const x = 2 + i * 8;
    R(c, x, 0, 6, 58, i === 1 ? 0x9a6a3a : 0x6a7078);
    R(c, x, 0, 2, 58, i === 1 ? 0xba8a4a : 0x8a9098);
    for (let y = 8; y < 56; y += 14) R(c, x - 1, y, 8, 2, 0x3a3e46);
  }
  ring(c, 13, 30, 3, 6, () => (v ? 0xc83a2a : 0xc8a040));
  R(c, 4, 44, 3, 4, 0x6a3a1a, 0.8);
  shade(c, 0, 57, 26, 2, 0.5);
}
function drums(c: Ctx, v: number) {
  const drum = (x: number, y: number) => {
    R(c, x, y, 13, 17, 0xc8a028);
    R(c, x, y, 13, 2, 0xe8c848);
    for (let k = 0; k < 13; k += 4) R(c, x + k, y + 7, 2, 4, 0x141418);
    R(c, x, y + 5, 13, 1, 0x6a5010);
    R(c, x, y + 12, 13, 1, 0x6a5010);
  };
  drum(0, 6);
  drum(13, 8);
  if (v) drum(6, 0);
  // 새어 나온 기름
  disc(c, 14, 26, 10, 2, 0x10101a, 0.7);
}
function turbine(c: Ctx, v: number) {
  // 큰 터빈 통 (옆으로 누운 원통 · 띠 · 계기)
  for (let y = 0; y < 30; y++) {
    const k = Math.abs(y - 15) / 15;
    R(c, 4, 10 + y, 66, 1, k > 0.8 ? 0x1a1c22 : k > 0.4 ? 0x3a3e48 : 0x50545e);
  }
  for (const x of [14, 36, 58]) R(c, x, 10, 3, 30, 0x9a6a3a);
  disc(c, 70, 25, 5, 14, 0x2a2e38);
  disc(c, 70, 25, 3, 9, 0x5a5e68);
  R(c, 24, 2, 6, 9, 0x6a7078);
  disc(c, 46, 6, 5, 5, v ? 0xc8a040 : 0x8a8e98);
  R(c, 46, 3, 1, 3, 0x1a1a1a);
  shade(c, 4, 40, 70, 3, 0.5);
}
/** 기둥 (2층 나무판 기둥 · 3층 리벳 철 기둥) */
function pillar(c: Ctx, v: number, steel: boolean) {
  const h = steel ? 60 : 50;
  R(c, 2, 0, 14, h - 2, steel ? 0x2a2e38 : 0x4a3020);
  R(c, 2, 0, 3, h - 2, steel ? 0x4a4e5a : 0x6a4a30);
  R(c, 0, 0, 18, 4, steel ? 0x3a3e4a : 0x5a3a24);
  R(c, 0, h - 6, 18, 4, steel ? 0x3a3e4a : 0x5a3a24);
  if (steel) for (let y = 8; y < h - 8; y += 7) R(c, 12, y, 1, 1, 0x6a6e78);
  else {
    R(c, 6, 16, 6, 8, 0xd8c8a0);
    R(c, 7, 17, 4, 6, 0xe8d890);
  }
  for (let y = 10; y < h - 6; y++) if (H(y, v, 61) < 0.18) R(c, 3 + Math.floor(H(y, v, 62) * 10), y, 2, 3, steel ? 0x6a3a1a : 0x1a3a2a, 0.8);
  for (let t = 0; t < 14; t++) R(c, 1 + Math.round(Math.sin(t * 0.6 + v) * 1.5), h - 4 - t, 2, 1, t % 3 ? 0x2a7a4a : 0x3a9a5a);
  shade(c, 0, h - 2, 18, 2, 0.5);
}
function workbench(c: Ctx) {
  R(c, 0, 6, 36, 4, 0x6a4a2a);
  R(c, 2, 10, 2, 10, 0x4a3018);
  R(c, 32, 10, 2, 10, 0x4a3018);
  R(c, 4, 2, 10, 4, 0xa83a2a);
  R(c, 6, 1, 6, 1, 0xc84a3a);
  R(c, 18, 3, 8, 3, 0x8a8e98);
  R(c, 28, 2, 2, 4, 0xc8a040);
  shade(c, 0, 19, 36, 2, 0.45);
}
function sojuCrate(c: Ctx) {
  R(c, 0, 8, 24, 10, 0x2a6a3a);
  R(c, 0, 8, 24, 2, 0x3a8a4a);
  for (let i = 0; i < 4; i++) {
    R(c, 2 + i * 6, 0, 4, 9, 0x2a8a4a);
    R(c, 3 + i * 6, 1, 1, 6, 0x6ad08a);
  }
  shade(c, 0, 17, 24, 2, 0.45);
}
function standBanner(c: Ctx) {
  // 쓰러질 듯 기운 「회식」 입간판
  R(c, 3, 22, 2, 14, 0x5a5a5a);
  R(c, 33, 22, 2, 14, 0x5a5a5a);
  R(c, 0, 0, 38, 24, 0xa82424);
  R(c, 1, 1, 36, 22, 0xc83232);
  c.font = '10px "Galmuri11", "Galmuri9", monospace';
  c.textBaseline = "top";
  c.fillStyle = "#ffe8c0";
  c.textAlign = "center";
  c.fillText("회식", 19, 3);
  c.font = '8px "Galmuri9", monospace';
  c.fillText("2차 노래방", 19, 13);
  c.textAlign = "left";
}

/** 기계 줄 한 칸 (3층 가로 줄 — 보일러·발전기·계기판·관 다발을 번갈아) */
function machineSeg(c: Ctx, w: number, h: number, v: number) {
  // 뒤 철판 벽 + 노랑·검정 띠 받침
  R(c, 0, 6, w, h - 6, 0x1c2028);
  R(c, 0, 6, w, 1, 0x3a3e4a);
  for (let x = 0; x < w; x += 8) R(c, x, h - 6, 8, 5, Math.floor(x / 8) % 2 ? 0xc89a28 : 0x141418);
  let x = 4;
  let i = 0;
  while (x < w - 30) {
    const k = Math.floor(H(x, v, 11) * 4 + i) % 4;
    const [cw, ch] = k === 0 ? [56, 52] : k === 1 ? [62, 42] : k === 2 ? [40, 38] : [26, 60];
    if (x + cw > w - 2) break;
    const [cv, cc] = makeCanvas(cw, ch);
    if (k === 0) boiler(cc, i % 2);
    else if (k === 1) generator(cc);
    else if (k === 2) panel(cc, i);
    else pipes(cc, i % 2);
    c.drawImage(cv, x, h - 6 - ch);
    x += cw + 4 + Math.floor(H(i, v, 12) * 8);
    i++;
  }
}

// ── 자리 ──

type Spec = { kind: PropKind; w: number; h: number; solid?: [number, number]; draw: (c: Ctx, v: number) => void; weight: number };
const P = (kind: PropKind, w: number, h: number, draw: (c: Ctx, v: number) => void, weight: number, solid?: [number, number]): Spec => ({ kind, w, h, draw, weight, solid });
const KINDS: readonly (readonly Spec[])[] = [
  [
    P("lifeboat", 72, 34, lifeboat, 1.2, [66, 8]),
    P("crates", 34, 28, crates, 2.2, [30, 7]),
    P("barrels", 28, 24, barrels, 1.6),
    P("vent", 18, 31, vent, 1.4),
    P("bench", 34, 22, bench, 1.2, [32, 5]),
    P("ringStand", 15, 27, ringStand, 1),
    P("lamppost", 12, 46, lamppost, 0.8),
    P("kelp", 16, 31, kelp, 2.2),
    P("exitSign", 22, 26, exitSign, 0.6),
    P("deckchair", 18, 14, deckchair, 1.2),
    P("netPile", 44, 26, netPile, 1.4),
  ],
  [
    P("sofa", 38, 21, sofa, 2, [36, 6]),
    P("armchair", 20, 21, armchair, 1.6),
    P("trunk", 28, 16, trunk, 1.4),
    P("bunk", 32, 37, bunk, 1.2, [30, 5]),
    P("cart", 24, 23, cart, 1),
    P("plant", 14, 22, plant, 1.2),
    P("wardrobe", 26, 39, wardrobe, 1, [26, 6]),
    P("floorLamp", 10, 33, floorLamp, 1),
    P("chair", 16, 12, chair, 1.6),
    P("dining", 48, 30, dining, 1.6, [36, 6]),
    P("pillar", 18, 50, (c, v) => pillar(c, v, false), 1.4, [14, 5]),
    P("kelp", 16, 31, kelp, 1.2),
  ],
  [
    P("boiler", 56, 52, boiler, 1.2, [52, 8]),
    P("generator", 62, 42, generator, 1, [60, 8]),
    P("panel", 40, 37, panel, 1.2, [38, 6]),
    P("pipes", 26, 60, pipes, 1.2, [24, 6]),
    P("drums", 27, 29, drums, 1.2),
    P("bench2", 36, 21, workbench, 1.2, [34, 5]),
    P("sojuCrate", 24, 19, sojuCrate, 1.6),
    P("standBanner", 38, 36, standBanner, 0.25),
    P("turbine", 76, 44, turbine, 1.2, [70, 8]),
    P("pillar", 18, 60, (c, v) => pillar(c, v, true), 0.9, [14, 5]),
    P("kelp", 16, 31, kelp, 1),
  ],
];

/** 가로 줄 (발 y) 과 일부러 낸 길 (x 구간) */
const ROWS: readonly { y: number; gaps: readonly [number, number][]; h: number; house?: true }[][] = [
  [
    { y: 232, gaps: [[300, 384], [600, 684]], h: 17 },
    { y: 398, gaps: [[120, 200], [420, 540], [760, 840]], h: 44, house: true },
    { y: 562, gaps: [[230, 300], [640, 720]], h: 17 },
  ],
  [
    { y: 232, gaps: [[220, 306], [430, 530], [800, 880]], h: 46 },
    { y: 398, gaps: [[0, 64], [400, 560], [700, 790]], h: 46 },
    { y: 562, gaps: [[230, 310], [640, 720]], h: 46 },
  ],
  [
    { y: 238, gaps: [[250, 330], [560, 700]], h: 58 },
    { y: 404, gaps: [[0, 70], [400, 560], [760, 840]], h: 58 },
    { y: 566, gaps: [[250, 330], [640, 720]], h: 58 },
  ],
];

/** 비워 둘 곳 (문·밸브·정수기·보관실·출발점·술상·새는 관 물줄기) */
function reserved(f: number): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = [
    { x: SHIP_W / 2, y: SHIP_TOP + 26, r: 50 },
    { x: SHIP_VALVES[f].x, y: SHIP_VALVES[f].y, r: 40 },
    { x: SHIP_W / 2, y: SHIP_H - 40, r: 40 },
    { x: SHIP_GIMMICKS[f].vault, y: SHIP_TOP + 20, r: 36 },
  ];
  for (const c of SHIP_GIMMICKS[f].coolers) out.push({ x: c.x, y: c.y, r: 36 });
  for (const x of SHIP_GIMMICKS[f].pipes) for (let y = SHIP_TOP + 20; y <= SHIP_TOP + 120; y += 25) out.push({ x, y, r: 22 });
  if (f === 2) for (const t of SHIP_TABLES) out.push({ x: t.x, y: t.y - 6, r: 30 });
  return out;
}

const cache = new Map<number, ShipLayout>();
/** 층 장식 자리 (결정적 — 서버와는 상관없는 그림·충돌) */
export function shipLayout(f: number): ShipLayout {
  const hit = cache.get(f);
  if (hit) return hit;
  const res = reserved(f);
  const rows: ShipRow[] = [];
  const solids: ShipSolid[] = [];
  ROWS[f].forEach((row, ri) => {
    // 줄을 길과 비울 곳으로 자른다
    let segs: [number, number][] = [[8, SHIP_W - 8]];
    const cuts: [number, number][] = [...row.gaps];
    // 발밑 띠(막는 곳)가 비울 곳에 닿을 때만 자른다 (새는 관 물줄기는 벽 앞으로 떨어져도 된다)
    for (const r of res) if (Math.abs(r.y - row.y) < r.r + 6) cuts.push([r.x - r.r, r.x + r.r]);
    for (const [a, b] of cuts) segs = segs.flatMap(([x0, x1]) => (b <= x0 || a >= x1 ? [[x0, x1]] : ([[x0, a], [b, x1]] as [number, number][]).filter(([p, q]) => q - p > 0)));
    segs = segs.filter(([x0, x1]) => x1 - x0 >= 40);
    segs.forEach(([x0, x1], si) => {
      rows.push({ y: row.y, x0, x1, h: row.h, key: `deep-ship-row-${f}-${ri}-${si}` });
      solids.push({ x: x0, y: row.y - (f === 0 ? 4 : 9), w: x1 - x0, h: f === 0 ? 5 : 10 });
    });
  });
  const props: ShipProp[] = [];
  const specs = KINDS[f];
  const total = specs.reduce((s, k) => s + k.weight, 0);
  const near = (x: number, y: number, pad: number) => props.some((p) => Math.abs(p.x - x) < (p.w + pad) / 2 + 3 && Math.abs(p.y - y) < 16 + pad / 5);
  // 줄 앞(아래쪽)에 기대 놓인 것 먼저 (소파·벤치·드럼통 — 벽에 붙어 있다)
  for (const r of rows)
    for (let x = r.x0 + 22; x < r.x1 - 22; x += 30) {
      if (H(x, r.y, 50 + f) > 0.8) continue;
      const spec = specs[Math.floor(H(x, r.y, 51 + f) * specs.length)];
      const px = Math.round(x + spec.w / 2 - 10);
      const py = r.y + 8 + spec.h * 0.15 + Math.floor(H(x, r.y, 52 + f) * 6);
      if (px + spec.w / 2 > r.x1 + 4 || px - spec.w / 2 < r.x0 - 4) continue;
      if (res.some((q) => Math.hypot(q.x - px, q.y - py) < q.r + spec.w / 3)) continue;
      if (ROWS[f].some((q) => q.y !== r.y && py > q.y - q.h - 14 && py < q.y + spec.h * 0.5 + 12)) continue;
      if (near(px, py, spec.w)) continue;
      const v = Math.floor(H(x, r.y, 53 + f) * 3);
      const solid = spec.solid ? { x: px - spec.solid[0] / 2, y: py - spec.solid[1], w: spec.solid[0], h: spec.solid[1] } : null;
      props.push({ key: `deep-ship-prop-${f}-${spec.kind}-${v}`, kind: spec.kind, v, x: px, y: py, w: spec.w, h: spec.h, solid });
      if (solid) solids.push(solid);
      x += spec.w;
    }
  const CELL_X = 42;
  const CELL_Y = 32;
  for (let gy = 0; SHIP_TOP + 34 + gy * CELL_Y < SHIP_H - 8; gy++)
    for (let gx = 0; 20 + gx * CELL_X < SHIP_W - 20; gx++) {
      if (H(gx, gy, 20 + f) > (f === 0 ? 0.92 : 0.98)) continue;
      const x = Math.round(24 + gx * CELL_X + H(gx, gy, 21 + f) * (CELL_X - 20));
      const y = Math.round(SHIP_TOP + 34 + gy * CELL_Y + H(gx, gy, 22 + f) * (CELL_Y - 14));
      let pick = H(gx, gy, 23 + f) * total;
      let spec = specs[0];
      for (const s of specs) {
        pick -= s.weight;
        if (pick <= 0) {
          spec = s;
          break;
        }
      }
      if (x - spec.w / 2 < 6 || x + spec.w / 2 > SHIP_W - 6) continue;
      if (res.some((r) => Math.hypot(r.x - x, r.y - y) < r.r + spec.w / 3)) continue;
      // 줄 바로 뒤(가려진다)·발밑 띠만 피한다 — 줄 앞에 기대 선 것은 괜찮다
      if (ROWS[f].some((r) => y > r.y - 16 && y < r.y + 12)) continue;
      if (near(x, y, spec.w)) continue;
      const v = Math.floor(H(gx, gy, 24 + f) * 3);
      const solid = spec.solid ? { x: x - spec.solid[0] / 2, y: y - spec.solid[1], w: spec.solid[0], h: spec.solid[1] } : null;
      props.push({ key: `deep-ship-prop-${f}-${spec.kind}-${v}`, kind: spec.kind, v, x, y, w: spec.w, h: spec.h, solid });
      if (solid) solids.push(solid);
    }
  const out = { rows, props, solids };
  cache.set(f, out);
  return out;
}

/** 장식 그림 굽기 (판 시작 때 한 번) */
export function ensureShipPropTextures(scene: Phaser.Scene, f: number): void {
  const lay = shipLayout(f);
  const add = (key: string, w: number, h: number, draw: (c: Ctx) => void) => {
    if (scene.textures.exists(key)) return;
    const [cv, c] = makeCanvas(w, h);
    draw(c);
    sink(c, w, h, f, f === 0 ? 0.38 : f === 1 ? 0.42 : 0.48);
    scene.textures.addCanvas(key, cv);
  };
  lay.rows.forEach((r, i) => {
    const w = r.x1 - r.x0;
    add(r.key, w, r.h, (c) => (f === 0 ? (r.h > 20 ? deckHouse(c, w, r.h, i) : railSeg(c, w, i)) : f === 1 ? wallSeg(c, w, r.h, 201 + i * 6, i) : machineSeg(c, w, r.h, i)));
  });
  for (const p of lay.props) {
    const spec = KINDS[f].find((s) => s.kind === p.kind)!;
    add(p.key, spec.w, spec.h, (c) => spec.draw(c, p.v));
  }
}

// ── 바닥 무늬 (바닥 그림에 굽는다 — 물속 빛깔을 덮기 전에) ──

/** 바닥 무늬 자리 (k: 0..1 종류) — 그리기와 넓이 검사가 같이 쓴다 */
function shipDecals(f: number): { i: number; x: number; y: number; k: number; box: ShipSolid | null }[] {
  const res = reserved(f);
  const out: { i: number; x: number; y: number; k: number; box: ShipSolid | null }[] = [];
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(H(i, f, 31) * (SHIP_W - 60)) + 30;
    const y = SHIP_TOP + 24 + Math.floor(H(i, f, 32) * (SHIP_H - SHIP_TOP - 40));
    if (res.some((r) => Math.hypot(r.x - x, r.y - y) < r.r * 0.6)) continue;
    const k = H(i, f, 33);
    const rx = 14 + Math.floor(H(i, f, 34) * 18);
    const box = k < 0.16 ? { x: x - rx, y: y - rx * 0.35, w: rx * 2, h: rx * 0.7 } : k < 0.34 ? { x: x - 16, y: y - 6, w: 36, h: 16 } : k < 0.48 ? { x, y: y - 16, w: 12, h: 16 } : k < 0.6 ? { x: x - 16, y: y - 6, w: 32, h: 12 } : k < 0.72 ? { x: x - 22, y: y - 12, w: 44, h: 24 } : k < 0.82 ? { x: x - 10, y: y - 8, w: 20, h: 16 } : null;
    out.push({ i, x, y, k, box });
  }
  return out;
}

export function paintShipDecals(c: Ctx, f: number): void {
  for (const { i, x, y, k } of shipDecals(f)) {
    if (k < 0.16) {
      // 큰 물웅덩이 (위 빛이 비친다)
      const rx = 14 + Math.floor(H(i, f, 34) * 18);
      disc(c, x, y, rx, Math.round(rx * 0.35), 0x06141c, 0.55);
      R(c, x - rx / 2, y - 1, rx * 0.6, 1, 0x6ab0d0, 0.5);
      R(c, x + 2, y + 1, rx * 0.3, 1, 0x4a90b0, 0.4);
    } else if (k < 0.34) {
      // 흩어진 서류 (몇 장 · 비스듬)
      for (let j = 0; j < 4; j++) {
        const px = x + Math.round((H(i, j, 35) - 0.5) * 26);
        const py = y + Math.round((H(i, j, 36) - 0.5) * 12);
        R(c, px, py, 7, 5, 0xc8ccc0);
        R(c, px + 1, py + 1, 5, 1, 0x6a7a90);
        R(c, px + 1, py + 3, 4, 1, 0x6a7a90);
      }
    } else if (k < 0.48) {
      // 해초 무더기
      for (let s = 0; s < 4; s++) for (let t = 0; t < 9 + s * 3; t++) R(c, x + s * 3 + Math.round(Math.sin(t * 0.7 + s) * 1.5), y - t, 1, 1, t % 3 ? 0x2a7a4a : 0x3a9a5a);
    } else if (k < 0.6) {
      // 기름·녹 얼룩
      disc(c, x, y, 16, 6, f === 1 ? 0x1a0a14 : 0x2a1a0a, 0.4);
      disc(c, x + 6, y + 2, 8, 3, 0x000000, 0.25);
    } else if (k < 0.72) {
      // 층마다 다른 큰 무늬
      if (f === 0) {
        // 해치 뚜껑 (격자)
        R(c, x - 18, y - 12, 36, 24, 0x3a2e22);
        for (let a = 0; a < 36; a += 6) R(c, x - 18 + a, y - 12, 1, 24, 0x1a140c);
        for (let b = 0; b < 24; b += 6) R(c, x - 18, y - 12 + b, 36, 1, 0x1a140c);
        R(c, x - 18, y - 12, 36, 1, 0x6a5a40);
      } else if (f === 1) {
        // 젖은 러그 (무늬 테두리)
        R(c, x - 22, y - 12, 44, 24, 0x4a1e2a);
        R(c, x - 20, y - 10, 40, 20, 0x6a2a3a);
        R(c, x - 16, y - 6, 32, 12, 0x8a6a3a);
        R(c, x - 14, y - 4, 28, 8, 0x5a2232);
      } else {
        // 바닥 철망 (아래가 어둡다)
        R(c, x - 20, y - 12, 40, 24, 0x0a0c10);
        for (let a = 0; a < 40; a += 4) R(c, x - 20 + a, y - 12, 1, 24, 0x3a3e46);
        for (let b = 0; b < 24; b += 4) R(c, x - 20, y - 12 + b, 40, 1, 0x3a3e46);
      }
    } else if (k < 0.82) {
      // 밧줄 고리 (1층) · 떨어진 액자 (2층) · 공구 (3층)
      if (f === 0) for (let r = 4; r <= 10; r += 3) ring(c, x, y, r, r + 1, () => 0x9a8a5a);
      else if (f === 1) {
        R(c, x - 8, y - 6, 16, 12, 0x8a6a3a);
        R(c, x - 6, y - 4, 12, 8, 0x3a6a8a);
        R(c, x - 2, y - 4, 1, 8, 0xd8e0e8, 0.6);
      } else {
        R(c, x - 6, y, 12, 2, 0x8a8e98);
        R(c, x + 4, y - 2, 3, 6, 0x8a8e98);
        R(c, x - 10, y + 4, 8, 2, 0xa83a2a);
      }
    } else if (k < 0.9) {
      // 갈라진 금
      let px = x;
      let py = y;
      for (let t = 0; t < 18; t++) {
        R(c, px, py, 1, 1, 0x0a0a0a, 0.7);
        px += H(i, t, 37) < 0.5 ? 1 : 2;
        py += H(i, t, 38) < 0.4 ? -1 : 1;
      }
    } else {
      // 동전·명함·볼펜
      R(c, x, y, 2, 2, 0xd8b848);
      R(c, x + 6, y + 2, 5, 3, 0xe8e4d8);
      R(c, x + 3, y + 6, 7, 1, 0x2a4a9a);
    }
  }
}

/** 장식이 가리는 넓이 검사용: 화면(월드 사각형) 중 줄·소품·위 벽·큰 바닥 무늬가 덮는 비율 (6px 격자) */
export function shipDecorCover(f: number, vx: number, vy: number, vw: number, vh: number): number {
  const lay = shipLayout(f);
  const boxes = [
    { x: 0, y: 0, w: SHIP_W, h: SHIP_TOP },
    ...lay.rows.map((r) => ({ x: r.x0, y: r.y - r.h, w: r.x1 - r.x0, h: r.h })),
    ...lay.props.map((p) => ({ x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h })),
    ...shipDecals(f).flatMap((d) => (d.box ? [d.box] : [])),
  ];
  let n = 0;
  let k = 0;
  for (let y = vy + 2; y < vy + vh; y += 6)
    for (let x = vx + 2; x < vx + vw; x += 6) {
      n++;
      if (boxes.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) k++;
    }
  return n ? k / n : 0;
}
