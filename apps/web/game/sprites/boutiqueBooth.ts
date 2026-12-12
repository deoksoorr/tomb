// 12/12 하이엔드 코디 부티크 부스 그림 (바닷가 「마리나 부티크」 · 캠핑장 「트레일 부티크」 — 시안 ~/Desktop/목요일작업/부티크상인_1212).
// 셀렉트숍 수레(selectCart.ts)와 같은 꼴: 한 장 그림 + 발바닥 줄 + 밤 빛 자리. 로고·글자 없음 (실제 브랜드 흉내 없음)
//  - 바닷가: 흰 리넨 판벽 + 남색 징두리 · 샴페인 금 기둥 · 남색·흰 줄무늬 차양(물결 밑단) · 남색 간판에 금 옷걸이와 물결
//            옷걸이 봉(리넨 셔츠·검정 래시가드·코랄 테리·남색 아노락) · 마네킹 둘(선셋 비치 클럽 · 딥블루 프리다이브) · 수건 쌓인 낮은 스툴
//  - 캠핑장: 숯빛 판벽에 등고선 무늬 + 올리브 띠 · 검정 기둥(주황 띠) · 외쪽 경사 검정 지붕(주황 처마) · 검정 간판에 호박색 산·해
//            검정 파이프 봉(주황 셸·올리브 조끼·크림 셰르파·검정 패딩) · 마네킹 둘(알파인 셸 · 오로라 트레커) · 나무 상자 위 랜턴
//  - 마네킹 = 아바타 그림(그 벌의 머리·옷·목만 입힌)에서 얼굴·눈·발을 지우고 받침대에 세운 것 (얼굴 없는 상아색 몸)
//  - 겨울·크리스마스판: 간판·지붕 위 눈 (크리스마스는 차양 끝 솔가지 줄 + 빨간 열매)
import "./avatar"; // 하이엔드 꾸미기 그림 등록 (마네킹이 입는 옷)
import { BOUTIQUE_SETS, itemById, type BoutiqueMap } from "@tomb/protocol";
import { avatarFrameGrid, AV_H, AV_W } from "./avatarCore";
import { Grid, lighten, mix, type Color } from "./pixel";

export const BOOTH_W = 70;
/** 그림 칸 (위 3줄 여백 — 간판 눈·테가 칸 끝에 닿지 않게 · 아래 3줄 그림자) */
export const BOOTH_H = 60;
export const BOOTH_FOOT = BOOTH_H - 3;
export const BOOTH_CX = BOOTH_W / 2;
const PAD = 3;

export type BoothVariant = "plain" | "snow" | "xmas";

type Pal = {
  deck: Color;
  deckLo: Color;
  deckEdge: Color;
  wall: Color;
  wallHi: Color;
  wallLo: Color;
  band: Color;
  bandLo: Color;
  bandLine: Color;
  post: Color;
  postHi: Color;
  postLo: Color;
  sign: Color;
  signHi: Color;
  signRim: Color;
  signRimLo: Color;
  icon: Color;
  iconLo: Color;
  rail: Color;
  railLo: Color;
  dummy: string;
  out: Color;
};

const SEA: Pal = {
  deck: 0xece4d4,
  deckLo: 0xcfc2a8,
  deckEdge: 0x2e3c64,
  wall: 0xf4eee2,
  wallHi: 0xfdfaf2,
  wallLo: 0xdcd0b8,
  band: 0x2e3c64,
  bandLo: 0x1e284a,
  bandLine: 0xd8b46a,
  post: 0xd8b46a,
  postHi: 0xfbe9b8,
  postLo: 0x9e7a38,
  sign: 0x24315a,
  signHi: 0x3a4a7c,
  signRim: 0xe2c07a,
  signRimLo: 0xa88440,
  icon: 0xfbe4a8,
  iconLo: 0xd2ae62,
  rail: 0xd8b46a,
  railLo: 0x9e7a38,
  dummy: "#ece6da",
  out: 0x1a1a26,
};
const CAMP: Pal = {
  deck: 0x6a5440,
  deckLo: 0x4a3a2c,
  deckEdge: 0x8e959c,
  wall: 0x30363a,
  wallHi: 0x40484e,
  wallLo: 0x24282c,
  band: 0x55663e,
  bandLo: 0x3c4a2c,
  bandLine: 0xe8862e,
  post: 0x2a2e32,
  postHi: 0x50585e,
  postLo: 0x16181a,
  sign: 0x1c2024,
  signHi: 0x30363c,
  signRim: 0xe8862e,
  signRimLo: 0xa85a1c,
  icon: 0xf4b04a,
  iconLo: 0xc8802a,
  rail: 0x2a2e32,
  railLo: 0x14161a,
  dummy: "#d8d4ca",
  out: 0x121416,
};

function rows(g: Grid, a: readonly string[], pal: Record<string, Color>, ox: number, oy: number): void {
  a.forEach((r, y) => [...r].forEach((ch, x) => ch !== "." && pal[ch] !== undefined && g.set(ox + x, oy + y, pal[ch])));
}

/** 옷걸이에 건 옷 넷 (5칸 폭 — 위 줄이 어깨) */
type Garment = [string[], Record<string, Color>];
const SEA_CLOTHES: readonly Garment[] = [
  // 리넨 셔츠 (모래색 · 단추 줄)
  [["ssWss", "sWsWs", "sWsWS", "ssWsS", "sWsWS", "ssWsS", "sWsWS", "ssssS", "ssssS"], { s: 0xe8dcc0, S: 0xc8b890, W: 0xfaf4e4 }],
  // 검정 래시가드 (하늘색 줄)
  [["kkkkk", "kKkKk", "ccccc", "kkkkK", "kkkkK", "ccccc", "kkkkK", "kkkkK", "kkkkK", "kkkkK"], { k: 0x22262e, K: 0x3a404c, c: 0x5ac8e0 }],
  // 코랄 테리 셔츠 (보송한 점)
  [["ooooo", "oOoOo", "ooOoo", "oOooO", "ooooO", "oOoOO", "ooooO", "ooooO"], { o: 0xf08a6a, O: 0xd0664c }],
  // 남색 아노락 (반 지퍼 · 주머니)
  [["nnnnn", "nnynN", "nnynN", "nnnnN", "nLLLN", "nLnLN", "nnnnN", "nnnnN", "nnnnN", "nnnnN", "NNNNN"], { n: 0x34487a, N: 0x223258, y: 0xf0d070, L: 0x46609a }],
];
const CAMP_CLOTHES: readonly Garment[] = [
  // 주황 고어 셸 (지퍼 · 어깨 덧댐)
  [["dOOOd", "OOzOo", "OOzOo", "OOzOo", "OOzOo", "OOzOo", "OOzOo", "OOzOo", "OOzoo", "ooooo"], { O: 0xf07a2a, o: 0xc85a1a, d: 0x2a2e32, z: 0x2a2e32 }],
  // 올리브 유틸리티 조끼 (주머니 넷)
  [["v...v", "vv.vv", "vpvpv", "vPvPv", "vvvvV", "vpvpV", "vPvPV", "vvvvV"], { v: 0x6a7a44, V: 0x4c5a30, p: 0x88985a, P: 0x3c4826 }],
  // 크림 셰르파 (뽀글이 점)
  [["cCcCc", "CcbcC", "cCbCc", "CcbcC", "cCbCc", "CcbcC", "cCcCc", "CcCcC", "cCcCc"], { c: 0xf2ead8, C: 0xd8ccb2, b: 0x8a6a48 }],
  // 검정 패딩 (가로 누빔)
  [["kkkkk", "KKKKK", "kkkkk", "kkkkk", "KKKKK", "kkkkk", "kkkkk", "KKKKK", "kkkkk", "kkkkk", "KKKKK"], { k: 0x56728e, K: 0x3c5470 }],
];

/** 마네킹이 입는 벌 (머리·옷·목만 — 손·등은 빼서 부스 밖으로 삐져나오지 않게) */
const DUMMY_SETS: Readonly<Record<BoutiqueMap, readonly [string, string]>> = {
  sea: ["sunset-club", "deep-free"],
  camp: ["alpine-shell", "aurora-trek"],
};
const DUMMY_BODY = "sheet";
function dummyLook(setId: string): string[] {
  const s = BOUTIQUE_SETS.find((x) => x.id === setId);
  return (s?.items ?? []).filter((id) => {
    const slot = itemById(id)?.slot;
    return slot === "head" || slot === "back" || slot === "neck";
  });
}

/** 마네킹 한 장 (아바타 앞모습에서 얼굴·눈·발을 지운다 → 상아색 몸) + 받침대 */
function dummyGrid(map: BoutiqueMap, setId: string, P: Pal): Grid {
  const g = avatarFrameGrid(DUMMY_BODY, "down", 0, P.dummy, dummyLook(setId));
  const body = parseInt(P.dummy.slice(1), 16);
  const FACE = 0x17161d;
  const EYE = 0xf6efd4;
  const FEET = 0x2a2520;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const v = g.get(x, y);
      if ((v & 255) === 0) continue;
      const c = v >>> 8;
      if (c === FACE || c === EYE) g.set(x, y, body);
      else if (c === FEET) g.px[y * g.w + x] = 0;
    }
  // 받침대: 금속 막대 + 둥근 판 (발 자리)
  const out = new Grid(AV_W, AV_H + 3);
  out.draw(g, 0, 0);
  const cx = AV_W / 2;
  const foot = AV_H + 1;
  const metal = map === "sea" ? P.post : 0x5a6268;
  const metalLo = map === "sea" ? P.postLo : 0x30363a;
  out.set(cx - 1, foot - 3, metal);
  out.set(cx - 1, foot - 2, metal);
  out.set(cx, foot - 3, metalLo);
  out.set(cx, foot - 2, metalLo);
  out.hline(cx - 4, cx + 3, foot - 1, metalLo);
  out.hline(cx - 3, cx + 2, foot - 1, metal);
  out.hline(cx - 3, cx + 2, foot, metalLo);
  return out;
}

/** 부스 그림 + 밤 빛 자리 [x, y, 반지름, 세기] (부스 그림 좌표) + 차양 밑 조명 자리 */
export function boothGrid(
  map: BoutiqueMap,
  variant: BoothVariant = "plain",
): {
  g: Grid;
  lights: [number, number, number, number][];
  lamps: [number, number][];
} {
  const P = map === "sea" ? SEA : CAMP;
  const W = BOOTH_W;
  const g = new Grid(W, BOOTH_H);
  const F = BOOTH_FOOT; // 발바닥 줄 (데크 앞 끝)
  const L = 4;
  const R = W - 5;
  const roofBot = 20; // 차양·처마 아래 끝 다음 줄
  const wallTop = 17;
  const deckTop = F - 4;

  // ── 판벽 ──
  for (let y = wallTop; y < deckTop; y++)
    for (let x = L + 1; x <= R - 1; x++) {
      let c = P.wall;
      if (map === "sea") {
        const k = (x - L) % 5;
        c = k === 0 ? P.wallLo : k === 1 ? P.wallHi : P.wall;
      } else {
        // 등고선 무늬 (물결진 가는 줄)
        const t = Math.sin((x - L) * 0.35) * 2.2 + Math.sin((x - L) * 0.11 + 1) * 3;
        const k = Math.round(y + t) % 6;
        c = k === 0 ? P.wallHi : (x + y) % 9 === 0 ? P.wallLo : P.wall;
      }
      g.set(x, y, c);
    }
  // 징두리 띠 (아래 9줄) + 위 금선/주황선
  const bandTop = deckTop - 9;
  for (let y = bandTop; y < deckTop; y++)
    for (let x = L + 1; x <= R - 1; x++) g.set(x, y, y === deckTop - 1 ? P.bandLo : (x - L) % 8 === 0 ? P.bandLo : P.band);
  g.hline(L + 1, R - 1, bandTop, P.bandLine);

  // ── 데크 (발판) ──
  for (let y = deckTop; y <= F; y++)
    for (let x = L - 2; x <= R + 2; x++) {
      let c = (x - L + y * 3) % 11 === 0 ? P.deckLo : P.deck;
      if (y === deckTop) c = lighten(P.deck, 0.18);
      if (y === F) c = P.deckEdge;
      if (y === F - 1) c = mix(P.deck, P.deckEdge, 0.35);
      g.set(x, y, c);
    }

  // ── 기둥 둘 ──
  for (const px of [L, R])
    for (let y = wallTop - 2; y < deckTop; y++) {
      g.set(px, y, P.post);
      g.set(px + (px < BOOTH_CX ? -1 : 1), y, P.postLo);
      if (map === "sea" && y % 7 === 2) g.set(px, y, P.postHi);
      if (map === "camp" && (y === bandTop - 2 || y === bandTop - 1)) {
        g.set(px, y, P.bandLine);
        g.set(px + (px < BOOTH_CX ? -1 : 1), y, P.signRimLo);
      }
    }

  // ── 옷걸이 봉 + 옷 넷 (왼쪽 반) ──
  const railY = wallTop + 4;
  const railX0 = L + 4;
  const railX1 = L + 32;
  for (let x = railX0; x <= railX1; x++) g.set(x, railY, P.rail);
  g.vline(railX0, railY, railY + 2, P.railLo);
  g.vline(railX1, railY, deckTop - 1, P.railLo);
  g.vline(railX1 - 1, railY + 1, deckTop - 1, P.rail);
  const hanger = (x: number) => {
    g.set(x + 2, railY + 1, P.icon);
    g.set(x + 1, railY + 2, P.iconLo);
    g.set(x + 3, railY + 2, P.iconLo);
  };
  (map === "sea" ? SEA_CLOTHES : CAMP_CLOTHES).forEach(([art, pal], i) => {
    const x = railX0 + 1 + i * 7;
    hanger(x + 1);
    // 5칸 그림을 6칸으로 (가운데 줄을 한 번 더 — 옷 폭을 마네킹 옷과 맞춘다) · 아래 두 줄 더 길게
    const wide = art.map((r) => r.slice(0, 3) + r.slice(2));
    rows(g, [...wide, ...wide.slice(-2)], pal, x, railY + 3);
  });
  // 아래 칸: 접어 둔 옷 (봉 밑 낮은 선반)
  const shelfY = deckTop - 3;
  g.hline(railX0, railX1 - 2, shelfY, P.railLo);
  const folds = map === "sea" ? [0xf4eee2, 0x5ac8e0, 0xe8dcc0, 0xf08a6a] : [0xf07a2a, 0x6a7a44, 0xf2ead8, 0x56728e];
  folds.forEach((c, i) => {
    const x = railX0 + 1 + i * 7;
    g.rect(x, shelfY - 2, 6, 2, c);
    g.hline(x, x + 5, shelfY - 2, lighten(c, 0.25));
  });

  // ── 마네킹 둘 (가운데 · 오른쪽 — 데크 위에 선다) ──
  const [s1, s2] = DUMMY_SETS[map];
  const d1 = dummyGrid(map, s1, P);
  const d2 = dummyGrid(map, s2, P);
  g.draw(d1, L + 30, deckTop + 1 - d1.h + 1);
  g.draw(d2, L + 45, deckTop + 1 - d2.h + 1);

  // ── 지붕 ──
  const lights: [number, number, number, number][] = [];
  const lamps: [number, number][] = [];
  const aTop = 13;
  if (map === "sea") {
    // 남색·흰 줄무늬 차양 (금 위 테 · 물결 밑단)
    for (let y = aTop; y < roofBot - 2; y++)
      for (let x = L - 3; x <= R + 3; x++) {
        const inset = y === aTop ? 1 : 0;
        if (x < L - 3 + inset || x > R + 3 - inset) continue;
        const k = (x - (L - 3)) % 8;
        let c = k < 4 ? 0x2e3c64 : 0xf6f2ea;
        if (y === aTop + 1) c = k < 4 ? 0x3e4e80 : 0xffffff;
        if (y === roofBot - 3) c = k < 4 ? 0x1e284a : 0xd8d2c4;
        if (y === aTop) c = P.post;
        g.set(x, y, c);
      }
    for (let x = L - 3; x <= R + 3; x++) {
      const k = (x - (L - 3)) % 8;
      const navy = k < 4;
      // 반원 물결 밑단 (줄 색 그대로)
      if (k === 1 || k === 2 || k === 5 || k === 6) g.set(x, roofBot - 2, navy ? 0x2e3c64 : 0xf6f2ea);
      if (k === 0 || k === 3 || k === 4 || k === 7) g.set(x, roofBot - 2, navy ? 0x1e284a : 0xd8d2c4);
      if (k === 1 || k === 2 || k === 5 || k === 6) g.set(x, roofBot - 1, navy ? 0x1e284a : 0xd8d2c4);
    }
    // 금 꼭지 (차양 양 끝)
    for (const fx of [L - 3, R + 3]) {
      g.set(fx, aTop - 1, P.postHi);
      g.set(fx, aTop, P.post);
    }
  } else {
    // 평지붕 (검정 강판 — 세로 이음매) + 주황 처마 띠
    for (let x = L - 4; x <= R + 4; x++) {
      for (let y = aTop; y < roofBot - 1; y++) {
        let c = (x - L) % 6 === 0 ? 0x2a3036 : 0x1e2226;
        if (y === aTop) c = 0x5a626a;
        if (y === aTop + 1) c = (x - L) % 6 === 0 ? 0x3e464e : 0x343a40;
        g.set(x, y, c);
      }
      g.set(x, roofBot - 2, P.bandLine);
      g.set(x, roofBot - 1, 0x14161a);
    }
  }
  // 차양 밑 조명 둘 (옷걸이·마네킹 쪽)
  for (const lx of [L + 16, L + 44]) {
    const ly = roofBot;
    g.set(lx, ly, map === "sea" ? P.postLo : 0x14161a);
    g.set(lx, ly + 1, 0xfff2c8);
    g.set(lx - 1, ly + 1, map === "sea" ? P.post : 0x3a4046);
    g.set(lx + 1, ly + 1, map === "sea" ? P.post : 0x3a4046);
    lamps.push([lx, ly + 2]);
    lights.push([lx, ly + 10, 18, 0.55]);
  }

  // ── 간판 (가운데 위, 28×10 — 지붕 위에 얹힌다) ──
  const sw = 28;
  const sh = 10;
  const sx = Math.round(BOOTH_CX - sw / 2);
  const sy = PAD;
  for (let y = sy; y < sy + sh; y++)
    for (let x = sx; x < sx + sw; x++) {
      const edge = x === sx || x === sx + sw - 1 || y === sy || y === sy + sh - 1;
      if ((x === sx || x === sx + sw - 1) && (y === sy || y === sy + sh - 1)) continue;
      g.set(x, y, edge ? (y === sy || x === sx ? P.signRim : P.signRimLo) : y < sy + 2 ? P.signHi : P.sign);
    }
  if (map === "sea") {
    // 금 옷걸이 + 물결 한 줄
    rows(g, ["...ii...", "...i....", "..iii...", ".i...i..", "iiiiiii."], { i: P.icon }, sx + 4, sy + 2);
    rows(g, [".ww..ww..", "w..ww..ww"], { w: P.iconLo }, sx + 15, sy + 4);
  } else {
    // 호박색 산 둘 + 해
    rows(g, ["........ss..", "...m....ss..", "..mmm.....m.", ".mmmmm...mmm", "mmmmmmm.mmmm", "mmmmmmmmmmmm"], { m: P.icon, s: P.signRim }, sx + 8, sy + 2);
  }
  lights.push([BOOTH_CX, sy + 5, 16, 0.45]);

  // ── 앞 소품 (왼쪽 앞 끝 — 옷걸이 봉 밑) ──
  const tx = L - 3;
  if (map === "sea") {
    // 수건 쌓인 낮은 스툴
    rows(
      g,
      [".nnnnn.", ".NNNNN.", ".wwwww.", ".WWWWW.", ".ccccc.", ".CCCCC.", "ggggggg", ".g...g.", ".g...g."],
      { n: 0x34487a, N: 0x223258, w: 0xfaf6ee, W: 0xd8d0c0, c: 0xf08a6a, C: 0xd0664c, g: P.post },
      tx,
      F - 9,
    );
  } else {
    // 나무 상자 위 랜턴
    rows(
      g,
      ["...k...", "..kyk..", "..yYy..", "..kyk..", "bbbbbbb", "bBbBbBb", "bbbbbbb", "bBbBbBb", "bbbbbbb"],
      { k: 0x2a2e32, y: 0xffd27a, Y: 0xfff4d0, b: 0x8a6a44, B: 0x6a4e30 },
      tx,
      F - 9,
    );
    lights.push([tx + 3, F - 7, 14, 0.6]);
  }

  // ── 눈·크리스마스 ──
  if (variant !== "plain") {
    const snow = (x0: number, x1: number, y: number) => {
      for (let x = x0; x <= x1; x++) {
        g.set(x, y, 0xf6f8fc);
        if ((x * 7) % 5 < 2) g.set(x, y - 1, 0xe2eaf4);
      }
    };
    snow(sx + 1, sx + sw - 2, sy - 1);
    snow(L - 2, sx - 1, 12);
    snow(sx + sw, R + 2, 12);
    if (variant === "xmas")
      for (let x = L - 2; x <= R + 2; x++) {
        const y = roofBot + (x % 6 === 0 ? 0 : -1);
        g.set(x, y, x % 2 ? 0x2e7a46 : 0x1e5a32);
        if (x % 6 === 3) g.set(x, y + 1, 0xd8343c);
      }
  }

  g.outline(P.out, false, 200);
  // 그림자 (데크 아래)
  for (let x = L - 2; x <= R + 2; x++) {
    const a = x === L - 2 || x === R + 2 ? 40 : 70;
    for (let y = F + 1; y <= F + 2; y++) if (!g.filled(x, y)) g.set(x, y, 0x000000, y === F + 1 ? a : a / 2);
  }
  return { g, lights, lamps };
}

/** 부스 발밑 충돌 상자 (부스 발바닥 가운데 기준 — 데크 앞 끝에서 위로 10줄. 앞은 비워서 상인 옆을 지나간다) */
export const BOOTH_BLOCK = { dx0: -(BOOTH_CX - 3), dx1: BOOTH_CX - 3, dy0: -12, dy1: 0 } as const;
