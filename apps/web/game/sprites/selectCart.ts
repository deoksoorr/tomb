// 11/29 비밀 수레 「밤의 셀렉트숍」 맵 그림 (시안 ~/Desktop/목요일작업/셀렉트숍시안 10·11 — 검사스크립트/art_cart.ts를 옮겼다).
// 붕어빵 수레(bungeoCart.ts)와 같은 꼴: 한 장 그림 + 발바닥 줄 + 밤 빛 자리. 로고·글자 없음 (실제 브랜드 흉내 없음)
//  - 검은 옻칠 몸통 + 금 몰딩·금 테 판넬 두 칸, 가운데 초승달 메달
//  - 대리석 판 위에 모자 상자·쇼핑백 둘·향수병
//  - 자두색 벨벳 뒷막 + 금 옷걸이 봉에 옷 넷 (크림 트렌치 · 검정 원피스 · 와인 벨벳 재킷 · 아이보리 니트) + 오른쪽 드레스폼(에메랄드 드레스)
//  - 남색 벨벳 차양 (금 테 · 물결 밑단 · 금 술), 차양 밑 놋쇠 스포트 조명 둘, 위엔 초승달·별 간판 + 금 꼭지
//  - 마차 바퀴 둘 (금 테 · 바퀴살)
//  - 크리스마스판: 간판·차양 위 눈 + 솔가지 줄 + 빨간 열매
//  벨벳 줄(금 기둥 둘 + 빨간 줄)은 따로 한 장 (수레 앞 왼쪽 땅에 — 깊이를 따로 준다)
import "./avatar"; // 계절·셀렉트숍 꾸미기 그림 등록 (avatarCore registerSeasonArt) — 주인 NPC 외형 덧그림
import { avatarFrameGrid, AV_H, AV_W } from "./avatarCore";
import { withBoutiqueNpc } from "./boutiqueGear";
import { Grid, lighten, mix, type Color } from "./pixel";

export const CART_W = 68;
/** 그림 칸 (위 3줄 여백 — 간판 눈·테가 칸 끝에 닿지 않게) */
export const CART_H = 69;
export const CART_FOOT = CART_H - 3;
const PAD = 3;
const IH = CART_H - PAD;
export const CART_CX = 34;

const GOLD = 0xe0b85a;
const GOLD_HI = 0xfff0b4;
const GOLD_LO = 0xa47a2c;
const GOLD_DEEP = 0x6e4e1c;
const LAC = 0x2a2030;
const LAC_HI = 0x4a3c56;
const LAC_LO = 0x17111c;
const LAC_GLOSS = 0x5e4e6c;
const VEL = 0x4a2448; // 자두색 벨벳 뒷막
const VEL_HI = 0x6a3866;
const VEL_LO = 0x30162e;
const AWN = 0x2c3462; // 남색 벨벳 차양
const AWN_HI = 0x46508a;
const AWN_LO = 0x181c3a;
const MARBLE = 0xf0eade;
const MARBLE_LO = 0xcfc6b4;
const MARBLE_VEIN = 0xbab0a0;

function dot(g: Grid, x: number, y: number, c: Color, a = 255): void {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const d = g.px[y * g.w + x];
  const da = (d & 255) / 255;
  const sa = a / 255;
  const oa = sa + da * (1 - sa);
  const col = da <= 0 ? c : mix(d >>> 8, c, sa / oa);
  g.px[y * g.w + x] = Grid.rgba(col, Math.round(oa * 255));
}

function rows(g: Grid, a: readonly string[], pal: Record<string, Color>, ox: number, oy: number): void {
  a.forEach((r, y) => [...r].forEach((ch, x) => ch !== "." && pal[ch] !== undefined && g.set(ox + x, oy + y, pal[ch])));
}

export type CartOpts = { snow?: boolean; xmas?: boolean };

/** 수레 그림 + 밤 빛 자리 [x, y, 반지름, 세기] (수레 그림 좌표) + 스포트 빛 원뿔 자리 */
export function cartGrid(o: CartOpts = {}): {
  g: Grid;
  lights: [number, number, number, number][];
  lamps: [number, number][];
  bulbs: [number, number][];
} {
  const g = new Grid(CART_W, IH);
  const bulbs: [number, number][] = [];
  const F = IH - 3;
  const L = 6;
  const R = 61;
  // ── 뒷막 (자두색 벨벳 — 세로 주름) ──
  const bTop = 19;
  const bBot = 40;
  for (let y = bTop; y < bBot; y++)
    for (let x = L + 2; x <= R - 2; x++) {
      const k = (x - L) % 6;
      g.set(x, y, k === 0 ? VEL_LO : k === 1 || k === 2 ? VEL_HI : VEL);
    }
  // 뒷막 아래쪽은 그늘
  for (let x = L + 2; x <= R - 2; x++) g.set(x, bBot - 1, VEL_LO);

  // ── 금 기둥 둘 (차양을 받친다) ──
  for (const px of [L + 1, R - 1])
    for (let y = 14; y < 41; y++) {
      g.set(px, y, GOLD);
      g.set(px + (px < CART_CX ? -1 : 1), y, GOLD_LO);
      if (y % 7 === 3) g.set(px, y, GOLD_HI);
    }

  // ── 옷걸이 봉 + 옷 넷 ──
  const railY = 23;
  for (let x = L + 5; x <= 41; x++) g.set(x, railY, x === L + 5 || x === 41 ? GOLD_LO : GOLD);
  g.set(L + 5, railY - 1, GOLD);
  g.set(41, railY - 1, GOLD);
  const hanger = (x: number) => {
    g.set(x + 2, railY + 1, GOLD_HI);
    g.set(x + 1, railY + 2, GOLD);
    g.set(x + 3, railY + 2, GOLD);
    g.set(x, railY + 3, GOLD_LO);
    g.set(x + 4, railY + 3, GOLD_LO);
  };
  // 크림 트렌치 (허리띠 · 단추)
  const trench: [string[], Record<string, Color>] = [
    ["hhchh", "hcccc", "hcBcC", "hcccC", "bbbbb", "hcBcC", "hcccC", "hcccC", "hcccC", "hhccC", "hcccC"],
    { h: 0xf4e8cc, c: 0xe2cfa4, C: 0xbfa77a, B: 0x8a6a40, b: 0xa8865a },
  ];
  // 검정 원피스 (진주 목걸이 한 줄 · 퍼지는 치마)
  const dress: [string[], Record<string, Color>] = [[".kkk.", ".pPp.", ".kKk.", ".kKk.", ".kkk.", "kkKkk", "kkKkk", "kKkKk", "kKkKk", "KkKkK"], { k: 0x24202a, K: 0x3c3646, p: 0xf6f0e4, P: 0xd8d0c0 }];
  // 와인 벨벳 재킷 (금 단추 둘 · 깃)
  const jacket: [string[], Record<string, Color>] = [["wlwlw", "wwlww", "WwgwW", "wwwwW", "WwgwW", "wwwwW", "WwwwW", "wwwwW"], { w: 0x8a2a40, W: 0x641c2e, l: 0xb44a62, g: GOLD }];
  // 아이보리 꽈배기 니트 (짧은 기장)
  const knit: [string[], Record<string, Color>] = [["iiIii", "iIiIi", "iiIiI", "iIiIi", "iiIii", "iIiIi", "jjjjj"], { i: 0xf2ecde, I: 0xd8ceb8, j: 0xc8bea8 }];
  (
    [
      [L + 6, trench],
      [L + 13, dress],
      [L + 20, jacket],
      [L + 27, knit],
    ] as const
  ).forEach(([x, [art, pal]]) => {
    hanger(x);
    rows(g, art, pal, x, railY + 4);
  });

  // ── 드레스폼 (에메랄드 드레스 · 금 목 손잡이) ──
  const mx = 45;
  const form = ["....GG....", "....gg....", "..eEEEEe..", ".eEEhEEEe.", ".eEEhEEee.", "..eEEEee..", "..eEEEee..", "..ddddd...", ".eEEhEEee.", ".eEEhEEee.", "eEEEhEEEee", "eEEhEEEEee", "eEEhEEEeee"];
  rows(g, form, { G: GOLD_HI, g: GOLD_LO, E: 0x2e8a6a, e: 0x1e5e48, h: 0x6ad0a4, d: GOLD }, mx, 23);

  // ── 차양 (남색 벨벳 · 금 테 · 물결 밑단 · 금 술) ──
  const aTop = 12;
  for (let y = aTop; y < aTop + 6; y++)
    for (let x = L - 2; x <= R + 2; x++) {
      const inset = y === aTop ? 2 : y === aTop + 1 ? 1 : 0;
      if (x < L - 2 + inset || x > R + 2 - inset) continue;
      const k = (x - L + 40) % 8;
      let c = k < 4 ? AWN : AWN_HI;
      if (k === 0 || k === 4) c = AWN_LO;
      if (y === aTop) c = GOLD;
      if (y === aTop + 1) c = k < 4 ? AWN_HI : lighten(AWN_HI, 0.1);
      g.set(x, y, c);
    }
  // 금 띠 + 물결 밑단 (반원 8칸마다) + 술
  for (let x = L - 2; x <= R + 2; x++) g.set(x, aTop + 6, GOLD_LO);
  for (let x = L - 2; x <= R + 2; x++) {
    const k = (x - (L - 2)) % 8;
    // 반원 물결: 안은 남색, 둘레는 금 테
    if (k >= 1 && k <= 7) g.set(x, aTop + 7, k === 1 || k === 7 ? GOLD : k === 2 ? AWN_HI : AWN);
    if (k >= 2 && k <= 6) g.set(x, aTop + 8, k === 2 || k === 6 ? GOLD : AWN);
    if (k >= 3 && k <= 5) g.set(x, aTop + 9, k === 4 ? GOLD_HI : GOLD);
    if (k === 0) {
      g.set(x, aTop + 7, GOLD_LO);
      g.set(x, aTop + 8, GOLD_LO);
      // 술 끝 꼬마 전구 (밤에 반짝)
      g.set(x, aTop + 9, 0xffe6a0);
      g.set(x, aTop + 10, 0xfff6d8);
      bulbs.push([x, aTop + 10]);
    }
  }

  // ── 지붕 판 (옻칠 아치 + 금 테) + 초승달 간판 + 꼭지 ──
  for (let x = L - 1; x <= R + 1; x++) {
    g.set(x, aTop - 1, LAC);
    g.set(x, aTop - 2, LAC_HI);
  }
  for (let x = L + 1; x <= R - 1; x++) g.set(x, aTop - 3, GOLD_LO);
  // 간판 (가운데, 14×8)
  const sx = CART_CX - 8;
  const sy = 1;
  for (let y = sy; y < sy + 9; y++)
    for (let x = sx; x < sx + 16; x++) {
      const edge = x === sx || x === sx + 15 || y === sy || y === sy + 8;
      if ((x === sx || x === sx + 15) && (y === sy || y === sy + 8)) continue;
      g.set(x, y, edge ? (y === sy || x === sx ? GOLD : GOLD_LO) : y < sy + 2 ? LAC_HI : LAC);
    }
  // 초승달 + 별 둘 (금)
  rows(g, ["..GGG.", ".GG...", "GG....", "GG....", ".GG...", "..GGG."], { G: GOLD_HI }, sx + 3, sy + 1);
  g.set(sx + 4, sy + 2, GOLD);
  g.set(sx + 4, sy + 5, GOLD);
  g.set(sx + 10, sy + 3, GOLD_HI);
  g.set(sx + 9, sy + 3, GOLD);
  g.set(sx + 11, sy + 3, GOLD);
  g.set(sx + 10, sy + 2, GOLD);
  g.set(sx + 10, sy + 4, GOLD);
  g.set(sx + 12, sy + 6, GOLD);
  // 금 꼭지 (지붕 양 끝)
  for (const fx of [L - 1, R + 1]) {
    g.set(fx, aTop - 4, GOLD_HI);
    g.set(fx, aTop - 3, GOLD);
    g.set(fx - 1, aTop - 3, GOLD_LO);
    g.set(fx + 1, aTop - 3, GOLD_LO);
  }

  // ── 놋쇠 스포트 조명 둘 (차양 밑, 옷 쪽으로 기울었다) ──
  const lamps: [number, number][] = [
    [L + 12, aTop + 10],
    [R - 12, aTop + 10],
  ];
  for (const [lx, ly] of lamps) {
    g.set(lx, ly, GOLD_DEEP);
    g.set(lx - 1, ly + 1, GOLD_LO);
    g.set(lx, ly + 1, GOLD);
    g.set(lx + 1, ly + 1, GOLD_LO);
    g.set(lx, ly + 2, 0xfff4c8);
    g.set(lx - 1, ly + 2, 0xffe08a);
    g.set(lx + 1, ly + 2, 0xffe08a);
  }

  // ── 대리석 판 ──
  const cTop = 40;
  for (let x = L - 1; x <= R + 1; x++) {
    g.set(x, cTop, (x * 7) % 11 === 0 ? MARBLE_VEIN : MARBLE);
    g.set(x, cTop + 1, MARBLE_LO);
  }
  g.set(L + 8, cTop, MARBLE_VEIN);
  g.set(L + 9, cTop + 1, MARBLE_VEIN);
  // 판 위 소품: 모자 상자(크림 + 검정 리본) · 향수병 · 쇼핑백 둘
  rows(g, ["..kkk..", "hhhkhhh", "cccKccc", "cccKccc", "CCCKCCC"], { h: 0xfaf4e6, c: 0xeee2c8, C: 0xcfc0a0, k: 0x1e1a22, K: 0x2e2834 }, L + 3, cTop - 5);
  rows(g, [".g.", "pPp", "pPp"], { g: GOLD, p: 0xf0a8c0, P: 0xffe0ea }, L + 12, cTop - 3);
  // 쇼핑백 둘 (아이보리 + 검정 띠 · 검정 손잡이 / 연분홍 + 금 손잡이) — 니트와 드레스폼 사이
  rows(g, [".k.k.", ".k.k.", "iiiii", "kkkkk", "iiiiI", "iiiiI"], { k: 0x221c28, i: 0xf6f0e2, I: 0xd6ccb8 }, 37, cTop - 6);
  rows(g, [".G.G", "pppp", "pPpp", "pppP"], { G: GOLD, p: 0xf2b8c6, P: 0xffd8e2 }, 41, cTop - 4);

  // ── 옻칠 몸통 (판넬 두 칸 + 가운데 초승달 메달) ──
  const bT = cTop + 2;
  const bB = 56;
  for (let y = bT; y <= bB; y++)
    for (let x = L; x <= R; x++) {
      let c = LAC;
      if (x === L) c = LAC_HI;
      if (x >= R - 1) c = LAC_LO;
      if (y === bT) c = GOLD;
      if (y === bT + 1) c = GOLD_LO;
      if (y === bB) c = GOLD_LO;
      if (y === bB - 1) c = LAC_LO;
      g.set(x, y, c);
    }
  for (let x = L; x <= R; x += 4) g.set(x, bT, GOLD_HI);
  const panel = (x0: number, x1: number) => {
    const y0 = bT + 4;
    const y1 = bB - 4;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || y === y0 || y === y1;
        g.set(x, y, edge ? (y === y0 || x === x0 ? GOLD : GOLD_LO) : 0x30263a);
      }
    // 옻칠 광 (사선 줄 두 가닥)
    for (let k = 0; k < 6; k++) {
      const x = x0 + 3 + k;
      const y = y0 + 6 - k;
      if (y > y0 && y < y1 && x < x1) g.set(x, y, LAC_GLOSS);
      if (y + 1 > y0 && y + 1 < y1 && x + 1 < x1) g.set(x + 1, y + 1, 0x403450);
    }
  };
  panel(L + 3, CART_CX - 6);
  panel(CART_CX + 5, R - 3);
  // 가운데 메달 (금 원 + 초승달)
  const md = CART_CX - 0.5;
  const my = (bT + bB) / 2 + 0.5;
  g.ellipse(md, my, 4.2, 4.2, GOLD_LO);
  g.ellipse(md, my, 3.4, 3.4, GOLD);
  g.ellipse(md - 0.4, my - 0.4, 2.6, 2.6, LAC);
  g.ellipse(md + 0.6, my - 0.6, 2.2, 2.2, LAC_HI);
  rows(g, [".G.", "G..", "G..", ".G."], { G: GOLD_HI }, Math.floor(md) - 1, Math.floor(my) - 2);
  g.set(Math.floor(md) - 2, Math.floor(my) - 3, GOLD_HI);

  // ── 마차 바퀴 둘 (금 테 · 바퀴살 · 금 바퀴통) ──
  for (const wx of [L + 7, R - 7]) {
    const wy = F - 5;
    g.ellipse(wx + 0.5, wy + 0.5, 5.6, 5.6, GOLD_DEEP);
    g.ellipse(wx + 0.5, wy + 0.5, 4.8, 4.8, GOLD);
    g.ellipse(wx + 0.5, wy + 0.5, 3.8, 3.8, LAC_LO);
    for (const [dx, dy] of [
      [0, -3],
      [0, 3],
      [-3, 0],
      [3, 0],
      [-2, -2],
      [2, 2],
      [-2, 2],
      [2, -2],
    ] as const) {
      g.set(wx + dx, wy + dy, GOLD_LO);
      g.set(wx + Math.sign(dx), wy + Math.sign(dy), GOLD_LO);
    }
    g.set(wx, wy, GOLD_HI);
    g.set(wx - 4, wy - 2, GOLD_HI);
    g.set(wx - 3, wy - 4, GOLD_HI);
  }

  // ── 크리스마스: 솔가지 줄 + 빨간 열매 (차양 금 테 위) ──
  if (o.xmas) {
    for (let x = L - 1; x <= R + 1; x++) {
      const y = aTop - 1 + (Math.floor(x / 3) % 2);
      g.set(x, y, x % 3 === 0 ? 0x2e6a3a : 0x3e8a4a);
      if (x % 9 === 4) g.set(x, y - 1, 0xd8302e);
      if (x % 9 === 5) g.set(x, y, 0xb02024);
    }
    // 간판에 작은 리본
    g.set(sx + 15, sy + 1, 0xd8302e);
    g.set(sx + 16, sy + 2, 0xb02024);
    g.set(sx + 15, sy + 3, 0xd8302e);
  }
  // ── 눈: 간판 위 · 지붕 판 위 · 바퀴 위쪽 ──
  if (o.snow) {
    const SN = 0xf6f8fc;
    const SN_LO = 0xc6d0e4;
    for (let x = sx + 1; x < sx + 15; x++) {
      g.set(x, sy - 1, x % 5 === 2 ? SN_LO : SN);
      if (x % 4 !== 0) g.set(x, sy, SN);
    }
    for (let x = L - 1; x <= R + 1; x++) {
      if (x >= sx && x < sx + 16) continue;
      g.set(x, aTop - 3, SN);
      if (x % 7 !== 3) g.set(x, aTop - 4, x % 3 === 0 ? SN_LO : SN);
    }
    for (let x = L - 1; x <= R + 1; x++) if (x % 5 !== 0) g.set(x, aTop, x % 4 === 0 ? SN_LO : SN);
    for (const fx of [L - 1, R + 1]) g.set(fx, aTop - 5, SN);
    // 대리석 판 끝에 쌓인 눈 조금
    for (let x = L - 1; x <= L + 1; x++) g.set(x, cTop - 1, SN);
    for (let x = R - 1; x <= R + 1; x++) g.set(x, cTop - 1, SN);
  }
  g.outline(0x120e16, false, 210);
  // 그림자 (넓고 옅게)
  for (let x = L - 2; x <= R + 2; x++) {
    const e = (Math.abs(x - CART_CX) / (R - L + 4)) * 2;
    if (!g.filled(x, F)) dot(g, x, F, 0x000000, Math.round(70 * (1 - e * e * 0.6)));
    if (!g.filled(x, F + 1)) dot(g, x, F + 1, 0x000000, Math.round(40 * (1 - e * e * 0.8)));
  }

  const out = new Grid(CART_W, CART_H);
  out.draw(g, 0, PAD);
  const sh = <T extends number[]>(p: T) => p.map((v, i) => (i === 1 ? v + PAD : v)) as T;
  return {
    g: out,
    lights: (
      [
        [lamps[0][0], lamps[0][1] + 8, 30, 0.85],
        [lamps[1][0], lamps[1][1] + 8, 30, 0.85],
        [CART_CX, 34, 46, 0.6],
        [CART_CX, 5, 16, 0.5],
        [CART_CX, F + 6, 38, 0.5],
      ] as [number, number, number, number][]
    ).map(sh),
    lamps: lamps.map(([x, y]) => [x, y + 2] as [number, number]).map(sh),
    bulbs: bulbs.map(sh),
  };
}

/** 스포트 빛 원뿔 (더하기 겹 — 밤에 옷과 드레스폼을 비춘다). 수레 그림과 같은 크기 */
export function spotGrid(): Grid {
  const g = new Grid(CART_W, CART_H);
  const cones: [number, number, number][] = [
    [6 + 12, 23 + PAD, 1],
    [61 - 12, 23 + PAD, -1],
  ];
  const yEnd = 42 + PAD;
  for (const [lx, ly, d] of cones)
    for (let y = ly; y < yEnd; y++) {
      const t = (y - ly) / (yEnd - ly);
      const hw = 1 + t * 9;
      const cx = lx + d * t * 3;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const e = Math.abs(x - cx) / hw;
        if (e > 1) continue;
        const a = Math.round(60 * (1 - e) * (1 - t * 0.55));
        dot(g, x, y, 0xffd890, a);
      }
    }
  return g;
}

export const ROPE_W = 26;
export const ROPE_H = 16;
export const ROPE_FOOT = ROPE_H - 3;
/** 벨벳 줄: 금 기둥 둘 + 늘어진 빨간 줄 (발바닥 = ROPE_FOOT 줄, 가운데 = 13) */
export function ropeGrid(snow = false): Grid {
  const g = new Grid(ROPE_W, ROPE_H);
  const F = ROPE_FOOT;
  for (const px of [3, 22]) {
    g.set(px - 1, F, GOLD_LO);
    g.set(px, F, GOLD);
    g.set(px + 1, F, GOLD_LO);
    for (let y = F - 8; y < F; y++) {
      g.set(px, y, GOLD);
      g.set(px + 1, y, GOLD_LO);
    }
    g.set(px, F - 10, GOLD_HI);
    g.set(px + 1, F - 10, GOLD);
    g.set(px, F - 9, GOLD);
    g.set(px + 1, F - 9, GOLD_LO);
    if (snow) g.set(px, F - 11, 0xf6f8fc);
  }
  // 빨간 벨벳 줄 (두 줄 굵기, 가운데가 처진다)
  for (let x = 5; x <= 20; x++) {
    const t = (x - 4) / 17;
    const y = Math.round(F - 8 + Math.sin(t * Math.PI) * 4);
    g.set(x, y, 0xb8202e);
    g.set(x, y + 1, 0x7a1420);
    if (x % 5 === 0) g.set(x, y, 0xe04a52);
  }
  g.outline(0x120e16, false, 190);
  for (const px of [3, 22]) for (let x = px - 1; x <= px + 1; x++) if (!g.filled(x, F + 1)) dot(g, x, F + 1, 0x000000, 60);
  return g;
}

/** 셀렉트숍 주인 NPC (아바타 한 칸 — 외형 「셀렉트숍 주인 유령」 그대로) */
export const OWNER_W = AV_W;
export const OWNER_H = AV_H;
/** 주인 털 색 (크림) */
export const OWNER_COLOR = "#efe6d8";
/** 주인 네 장 (앞모습): 0 서기 · 1 숨 · 2 렌즈 반짝 · 3 선글라스를 코끝으로 내리고 흘끗. 가로로 이어 붙인 시트 */
export function ownerSheet(): Grid {
  const g = new Grid(OWNER_W * 4, OWNER_H);
  const frames: [number, { peek?: boolean; glint?: boolean }][] = [
    [0, {}],
    [1, {}],
    [0, { glint: true }],
    [1, { peek: true }],
  ];
  frames.forEach(([col, o], i) =>
    g.draw(
      withBoutiqueNpc(o, () => avatarFrameGrid("boutique", "down", col, OWNER_COLOR, [])),
      i * OWNER_W,
      0,
    ),
  );
  return g;
}
/** 주인 연출 차례 (650ms마다): 서기·숨 세 번 → 렌즈 반짝 → 서기·숨 → 흘끗 3박자 */
export const OWNER_SEQ: readonly number[] = [0, 1, 0, 1, 0, 1, 2, 1, 0, 1, 0, 1, 3, 3, 3, 1];
export const OWNER_STEP_MS = 650;
