// 12/9 맵 이름 카드 (운영자 「맵 이동했으면 그 맵 표시도, 이름표 같은 거」). 12/10 공용 자리(game/fx)로 옮김 — 장면 쪽은 game/fx/MapCard.ts.
// 맵을 옮겨 화면이 걷힐 때(물보라 전환·버스 도착 등) 화면 위 가운데에 1.8초쯤 떴다 사라지는 판. 글자는 장면이 판 위에 써요(갈무리 글꼴).
// 공용 모양이라 요트(먼바다·마리나)뿐 아니라 마을·바닷가·캠핑장 도착에도 같은 카드를 써요.
// 1배 도트 · 순수 함수(Grid). 판 = 가운데 판(테·안쪽 줄·모서리 못) + 양옆 리본 끝 + 위 가운데 맵 표식. 판(concept)마다 장식: 겨울 눈·고드름, 크리스마스 눈·꽃줄 전구·리본.

import type { MapConcept } from "@/lib/mapConcept";
import { Grid, mix, type Color } from "../sprites/pixel";

export type MapCardTheme = "village" | "harbor" | "camp" | "openSea";

/** 맵별 색 — base 판 [밝음, 바탕, 그늘] · trim 테 [밝음, 바탕, 그늘] · title·sub 글자 색 */
export const MAP_CARD_THEMES: Record<
  MapCardTheme,
  {
    base: [Color, Color, Color];
    trim: [Color, Color, Color];
    title: Color;
    sub: Color;
  }
> = {
  village: {
    base: [0x5a8c5c, 0x467550, 0x335a3c],
    trim: [0xf1d3a6, 0xd6ad7c, 0x9a7048],
    title: 0xfff8e6,
    sub: 0xd6ecc6,
  },
  harbor: {
    base: [0x3a94a0, 0x2a7884, 0x1d5862],
    trim: [0xf6ecd0, 0xd8c294, 0xa88a5a],
    title: 0xffffff,
    sub: 0xcdf0f0,
  },
  camp: {
    base: [0x9a6644, 0x7c4e34, 0x5a3624],
    trim: [0xffc88a, 0xe8894a, 0x9e4a24],
    title: 0xfff2dc,
    sub: 0xf4dcc0,
  },
  openSea: {
    base: [0x34508a, 0x243c6e, 0x182a52],
    trim: [0xffe9a0, 0xf2c45a, 0xb8843a],
    title: 0xfff4d6,
    sub: 0xbcd0f0,
  },
};

/** 12/10 맵에 들어설 때 띄우는 이름 (제목 · 부제 · 색) — 시안 문구. 먼바다·마리나는 요트 연출(SeaYachtSail)이 띄워요 */
export type MapCardPlace = "village" | "harbor" | "camp";
export const MAP_CARD_PLACES: Record<
  MapCardPlace,
  { title: string; sub: string; theme: MapCardTheme }
> = {
  village: { title: "기억숲 마을", sub: "기억이 머무는 숲속 마을", theme: "village" },
  harbor: { title: "달물결 포구", sub: "달빛 물결이 닿는 바닷가", theme: "harbor" },
  camp: { title: "언젠가 캠핑장", sub: "언젠가 꼭 가 보고 싶던 숲", theme: "camp" },
};

/** 글자 칸 (장면이 쓰는 글꼴 기준, 1배): 제목 갈무리11 Bold 12px + 1px 어두운 테 · 부제 갈무리9 10px */
export const MAP_CARD_TEXT = {
  titleFont: "Galmuri11 Bold",
  titleSize: 12,
  subFont: "Galmuri9",
  subSize: 10,
  gap: 3,
} as const;
/** 나타나기·머물기·사라지기 (초) — 걷히기 시작할 때 띄워요 */
export const MAP_CARD_TIMING = {
  fadeIn: 0.25,
  hold: 1.3,
  fadeOut: 0.3,
  drop: 4,
} as const;
/** 짧은 출항·귀항(그날 두 번째부터)에선 짧게 */
export const MAP_CARD_TIMING_SHORT = {
  fadeIn: 0.2,
  hold: 0.9,
  fadeOut: 0.25,
  drop: 3,
} as const;

export type MapCardArt = {
  g: Grid;
  title: { cx: number; y: number };
  sub: { cx: number; y: number };
  theme: (typeof MAP_CARD_THEMES)[MapCardTheme];
};

const SNOW = [0xffffff, 0xe6f0fa, 0xbcd2ea] as const;
const ICE = [0xe8f6ff, 0xa8d4ee] as const;
const BULB = [0xff5a4a, 0xffd04a, 0x5ab4ff, 0x5ad86a] as const;

/**
 * 맵 이름 카드 판. textW = 제목·부제 중 넓은 쪽 글자 폭(px). 돌려줌: 판 Grid와 제목·부제 글자 자리(가운데 x, 윗줄 y).
 */
export function mapCardArt(
  textW: number,
  themeId: MapCardTheme,
  concept: MapConcept = "default",
): MapCardArt {
  const T = MAP_CARD_THEMES[themeId];
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const innerW = Math.max(60, Math.ceil(textW)) + 24;
  const RIB = 9; // 리본 끝 폭
  const TOP = 7; // 위 장식 여백 (표식·눈·꽃줄)
  const BOT = 6; // 아래 여백 (고드름)
  const PH =
    MAP_CARD_TEXT.titleSize +
    2 +
    MAP_CARD_TEXT.gap +
    MAP_CARD_TEXT.subSize +
    15;
  const W = innerW + RIB * 2;
  const H = PH + TOP + BOT;
  const g = new Grid(W, H);
  const px0 = RIB;
  const px1 = RIB + innerW - 1;
  const py0 = TOP;
  const py1 = TOP + PH - 1;
  const dark = mix(T.base[2], 0x0c0a16, 0.45);

  // ── 리본 끝 (양옆, 판 뒤 — 아래로 조금 처지고 바깥 끝은 V자로 파임) ──
  for (const side of [-1, 1]) {
    const y0 = py0 + 7;
    const y1 = py1 - 3;
    for (let k = 0; k < RIB + 3; k++) {
      const x = side < 0 ? px0 + 2 - k : px1 - 2 + k;
      const notch =
        k >= RIB ? Math.round(((y1 - y0) / 2) * ((k - RIB + 1) / 3)) : 0;
      const mid = (y0 + y1) / 2 + 2;
      for (let y = y0 + 2; y <= y1 + 2; y++) {
        if (k >= RIB - 1 && Math.abs(y - mid) < notch) continue;
        const c =
          y === y0 + 2
            ? T.trim[1]
            : y === y1 + 2
              ? T.trim[2]
              : k < 3
                ? mix(T.base[2], 0x000000, 0.25)
                : T.base[2];
        g.set(x, y, c);
      }
    }
  }
  // ── 가운데 판 (둥근 모서리 · 테 2px · 안쪽 줄) ──
  const inPanel = (x: number, y: number) => {
    if (x < px0 || x > px1 || y < py0 || y > py1) return false;
    const cx = x < px0 + 3 ? px0 + 3 : x > px1 - 3 ? px1 - 3 : x;
    const cy = y < py0 + 3 ? py0 + 3 : y > py1 - 3 ? py1 - 3 : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= 10;
  };
  for (let y = py0; y <= py1; y++)
    for (let x = px0; x <= px1; x++) {
      if (!inPanel(x, y)) continue;
      const edge =
        !inPanel(x - 1, y) ||
        !inPanel(x + 1, y) ||
        !inPanel(x, y - 1) ||
        !inPanel(x, y + 1);
      const edge2 =
        !inPanel(x - 2, y) ||
        !inPanel(x + 2, y) ||
        !inPanel(x, y - 2) ||
        !inPanel(x, y + 2);
      let c: Color;
      if (edge) c = y > py1 - 3 ? T.trim[2] : T.trim[1];
      else if (edge2)
        c = y < py0 + 3 ? T.trim[0] : y > py1 - 3 ? T.trim[2] : T.trim[1];
      else {
        // 판 바탕: 위 두 줄 밝게 · 아래 두 줄 그늘 · 가운데는 바탕 (아주 옅은 가로 결)
        c = y < py0 + 4 ? T.base[0] : y > py1 - 4 ? T.base[2] : T.base[1];
        if (c === T.base[1] && (y - py0) % 5 === 0 && (x * 7 + y) % 9 < 5)
          c = mix(T.base[1], T.base[0], 0.35);
      }
      g.set(x, y, c);
    }
  // 안쪽 가는 줄 (테에서 2px 안 — 점선)
  for (let x = px0 + 4; x <= px1 - 4; x++) {
    if ((x - px0) % 2 === 0) {
      g.set(x, py0 + 4, mix(T.trim[1], T.base[1], 0.45));
      g.set(x, py1 - 4, mix(T.trim[2], T.base[1], 0.35));
    }
  }
  // 모서리 못 (2×2 금속)
  for (const [x, y] of [
    [px0 + 4, py0 + 6],
    [px1 - 5, py0 + 6],
    [px0 + 4, py1 - 6],
    [px1 - 5, py1 - 6],
  ] as const) {
    g.set(x, y, T.trim[0]);
    g.set(x + 1, y, T.trim[1]);
    g.set(x, y + 1, T.trim[1]);
    g.set(x + 1, y + 1, T.trim[2]);
  }
  // 바깥 테두리 (판·리본 모두 — 어두운 테)
  g.outline(dark);
  // 판 아래 그림자 한 줄
  for (let x = px0 + 3; x <= px1 - 3; x++) {
    const v = g.get(x, py1 + 2);
    if (!(v & 255)) g.set(x, py1 + 2, 0x0c0a16, 70);
  }

  // ── 위 가운데 맵 표식 (7×7) — 크리스마스는 리본으로 ──
  const ex = Math.round((px0 + px1) / 2);
  const ey = py0;
  if (!xmas) emblem(g, ex, ey, themeId, T, dark);

  // ── 겨울·크리스마스: 위 테에 눈 · 아래 고드름 ──
  if (snowy) {
    // 위 테에 쌓인 눈 (2~4px 둥근 덩이 · 아래 한 줄은 그늘) — 리본 끝 위에도 조금
    for (let x = px0 - 1; x <= px1 + 1; x++) {
      const inner = x >= px0 + 3 && x <= px1 - 3;
      const bump = Math.max(
        0,
        Math.round(Math.sin(x * 0.45) * 1.1 + Math.sin(x * 1.3 + 1) * 0.6),
      );
      const th = (inner ? 2 : 1) + bump;
      const base = py0 + (inner ? 1 : 3);
      for (let k = 0; k < th; k++)
        g.set(
          x,
          base - k,
          k === th - 1 ? SNOW[0] : k === 0 ? SNOW[2] : SNOW[1],
        );
      if (th >= 3 && (x & 3) === 1) g.set(x, base - th + 1, 0xffffff);
    }
    for (const side of [-1, 1])
      for (let k = 2; k < RIB + 1; k++) {
        const x = side < 0 ? px0 + 2 - k : px1 - 2 + k;
        g.set(x, py0 + 8, SNOW[1]);
        if (k % 3 !== 0) g.set(x, py0 + 7, SNOW[0]);
      }
    // 고드름 (드문드문 · 길이 들쭉날쭉 · 끝은 옅게)
    const r = (x: number) => (((x * 2654435761) >>> 0) % 1000) / 1000;
    for (let x = px0 + 6; x <= px1 - 6; x += 7 + Math.floor(r(x) * 7)) {
      const len = 1 + Math.floor(r(x + 3) * 4);
      for (let k = 1; k <= len; k++)
        g.set(x, py1 + k, k === len ? ICE[1] : ICE[0], k === len ? 200 : 255);
      if (len >= 3) g.set(x + 1, py1 + 1, ICE[0]);
    }
    if (!xmas) emblem(g, ex, ey, themeId, T, dark);
  }
  if (xmas) {
    // 꽃줄 (초록 물결 + 전구 넷씩) · 가운데 빨간 리본 · 모서리 호랑가시
    for (let x = px0 + 2; x <= px1 - 2; x++) {
      const y =
        py0 +
        1 +
        Math.round((1.6 * (1 - Math.cos(((x - px0) / 14) * Math.PI * 2))) / 2);
      g.set(x, y, (x & 1) === 0 ? 0x2a7a46 : 0x3a9a5a);
      g.set(x, y + 1, 0x1f5a34, 200);
      if ((x - px0) % 7 === 3) g.set(x, y + 2, BULB[((x - px0) / 7) & 3]);
    }
    bow(g, ex, ey);
    for (const x of [px0 + 2, px1 - 2]) holly(g, x, py1 - 1);
  }
  const titleY = py0 + 6;
  return {
    g,
    title: { cx: (px0 + px1 + 1) / 2, y: titleY },
    sub: {
      cx: (px0 + px1 + 1) / 2,
      y: titleY + MAP_CARD_TEXT.titleSize + 2 + MAP_CARD_TEXT.gap,
    },
    theme: T,
  };
}

/** 맵 표식 (위 가운데 동그란 메달 + 그림) — 마을 잎 · 포구 닻 · 캠핑장 불꽃 · 먼바다 나침반 별 */
function emblem(
  g: Grid,
  cx: number,
  cy: number,
  id: MapCardTheme,
  T: (typeof MAP_CARD_THEMES)[MapCardTheme],
  dark: Color,
): void {
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++) {
      const r = Math.hypot(x, y);
      if (r <= 4.4)
        g.set(
          cx + x,
          cy + y,
          r > 3.4 ? dark : r > 2.6 ? T.trim[y < 0 ? 0 : 2] : T.base[1],
        );
    }
  const P = (pts: readonly (readonly [number, number])[], c: Color) =>
    pts.forEach(([x, y]) => g.set(cx + x, cy + y, c));
  if (id === "village") {
    P(
      [
        [0, -2],
        [-1, -1],
        [0, -1],
        [1, -1],
        [-1, 0],
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      0x9ad46e,
    );
    P(
      [
        [0, 2],
        [1, 1],
      ],
      0x6a4a2a,
    );
    P([[-1, -1]], 0xd8f0a8);
  } else if (id === "harbor") {
    P(
      [
        [0, -2],
        [0, -1],
        [0, 0],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-2, 1],
        [2, 1],
        [-1, 2],
        [1, 2],
      ],
      0xf6ecd0,
    );
    P([[0, -2]], 0xffffff);
  } else if (id === "camp") {
    P(
      [
        [0, -2],
        [0, -1],
        [-1, 0],
        [0, 0],
        [1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ],
      0xffa040,
    );
    P(
      [
        [0, 0],
        [0, 1],
      ],
      0xffe080,
    );
    P(
      [
        [-2, 2],
        [-1, 2],
        [1, 2],
        [2, 2],
      ],
      0x8a5a3a,
    );
  } else {
    P(
      [
        [0, -2],
        [0, 2],
        [-2, 0],
        [2, 0],
      ],
      T.trim[0],
    );
    P(
      [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
      ],
      T.trim[1],
    );
    P([[0, 0]], 0xffffff);
  }
}

/** 크리스마스 리본 (위 가운데) */
function bow(g: Grid, cx: number, cy: number): void {
  const R = 0xd83a3a;
  const L = 0xff6a5a;
  const D = 0x9a2428;
  for (const s of [-1, 1]) {
    for (const [x, y] of [
      [1, -2],
      [2, -2],
      [1, -1],
      [2, -1],
      [3, -1],
      [1, 0],
      [2, 0],
      [3, 0],
      [2, 1],
    ] as const)
      g.set(cx + s * x, cy + y, y === -2 ? L : R);
    g.set(cx + s * 1, cy + 2, D);
    g.set(cx + s * 2, cy + 3, D);
    g.set(cx + s * 3, cy + 1, D);
  }
  g.set(cx, cy - 1, L);
  g.set(cx, cy, R);
  g.set(cx, cy + 1, D);
}

/** 호랑가시 잎 둘 + 열매 (판 아래 모서리) */
function holly(g: Grid, cx: number, cy: number): void {
  for (const [x, y] of [
    [-2, 0],
    [-1, -1],
    [-1, 0],
    [1, 0],
    [1, -1],
    [2, 0],
  ] as const)
    g.set(cx + x, cy + y, 0x2a7a46);
  g.set(cx, cy - 1, 0xff4a3a);
  g.set(cx, cy, 0xd82a2a);
}

// ── 12/10 장면용 순수 계산 (game/fx/MapCard.ts가 써요) ──

export type MapCardTiming = {
  readonly fadeIn: number;
  readonly hold: number;
  readonly fadeOut: number;
  readonly drop: number;
};

/** 카드가 뜬 지 t초 뒤: alpha 0..1 · dy = 위로 올라가 있는 px(1배, 들어올 때만 drop → 0) · done = 다 사라짐 */
export function mapCardFade(
  t: number,
  T: MapCardTiming,
): { alpha: number; dy: number; done: boolean } {
  if (t < 0) return { alpha: 0, dy: T.drop, done: false };
  const end = T.fadeIn + T.hold + T.fadeOut;
  if (t >= end) return { alpha: 0, dy: 0, done: true };
  if (t < T.fadeIn) {
    const k = T.fadeIn > 0 ? t / T.fadeIn : 1;
    // 내려오기는 끝에서 살짝 느려지게
    return { alpha: k, dy: Math.round(T.drop * (1 - k) ** 2), done: false };
  }
  if (t < T.fadeIn + T.hold) return { alpha: 1, dy: 0, done: false };
  return {
    alpha: T.fadeOut > 0 ? 1 - (t - T.fadeIn - T.hold) / T.fadeOut : 0,
    dy: 0,
    done: false,
  };
}

/**
 * 화면에 그릴 배율 (화면 px / 카드 1배 px). 카메라 줌을 반올림한 정수 배로 또렷하게,
 * 화면(양옆 여백 margin)보다 넓으면 정수 배로 줄이고, 1배도 넘치면 그때만 소수 배.
 */
export function mapCardScale(
  zoom: number,
  cardW: number,
  screenW: number,
  margin = 12,
): number {
  const room = Math.max(1, screenW - margin * 2);
  let s = Math.max(1, Math.round(zoom));
  if (cardW * s > room) s = Math.max(1, Math.floor(room / cardW));
  if (cardW * s > room) s = room / cardW;
  return s;
}
