import type { TitleFrame, TitleRare } from "./titles";

// 12/5 칭호 개편 v2: 칭호 판 그리기 (순수 — 화면 px 단위 RGBA 버퍼). 시안 그림 스크립트 ~/Desktop/목요일작업/칭호시안/스크립트/titlesv2.py를 그대로 옮겼다
// (반올림은 파이썬 round(짝수 쪽), 나머지는 파이썬 %(늘 0 이상)와 같게 — 시안과 픽셀이 같도록).
//  - 판은 역할 글자(L 테 · H 밝은 테 · D 어두운 테 · F 판 · 소문자 = 재질 강조색 · W 흰 · K 먹)로 모양만 정하고, 색은 등급이 칠한다
//  - 갈래 = 판 테두리 전체 모양 (TitleFrame 19가지), 등급 = 색·꾸밈 양, 희귀 휘장 = 판 맨 위 날개 별 (서버에 한 사람은 다이아)
//  - 원점 (0, 0) = 글자 잉크 가운데. ink = 글자 진행 폭의 합 (GlyphAtlas.measure와 같은 값)
// 머리 위(game/entities/TitleView)는 이 판을 텍스처로 한 번 굽고 글자는 BitmapText로 위에 얹는다. 칭호 창(components/account/TitlePlate)은 글자까지 같이 그린다.

export type PlateGrade = "bronze" | "silver" | "gold" | "legend" | "mythic";

export const PLATE_INK = 0x0a0b10;
export const RAINBOW = [0xff8a8a, 0xffc86a, 0xfff08a, 0x9af08a, 0x7ad8ff, 0x9a9aff, 0xe08aff] as const;

type Pal = { L: number; H: number; D: number; F: readonly [number, number]; FA: number; text: readonly [number, number] };
export const PLATE_PAL: Readonly<Record<PlateGrade, Pal>> = {
  bronze: { L: 0xc8864a, H: 0xf0c08a, D: 0x6a3a1a, F: [0x3a2414, 0x1c1008], FA: 215, text: [0xf0c493, 0xc8864a] },
  silver: { L: 0xb8c4d6, H: 0xffffff, D: 0x5a6478, F: [0x2c3442, 0x121820], FA: 225, text: [0xffffff, 0xc4cede] },
  gold: { L: 0xf0b232, H: 0xfff0a0, D: 0x8a5a12, F: [0x3a2a0a, 0x181004], FA: 230, text: [0xfff0b0, 0xf0b232] },
  legend: { L: 0xd890ff, H: 0xffe0fa, D: 0x5a2a8a, F: [0x3a1852, 0x140824], FA: 232, text: [0xffe8f6, 0xc890ff] },
  mythic: { L: 0xffffff, H: 0xffffff, D: 0x404070, F: [0x181c3a, 0x06070f], FA: 235, text: [0xffffff, 0xffffff] },
};
/**
 * 12/6 칭호 색 복원 (2안, lib/titleLook): 판 색 톤 = 등급 다섯 + 옛 글자 색을 살리는 톤.
 *  rainbow 옛 전설 무지개 테 · gilt 옛 신화 흰금 테 · race 주간 1위 금빛 테 + 윗변 무지개 윤슬
 */
export type PlateTone = PlateGrade | "rainbow" | "gilt" | "race";
/** 글자 색 톤 = 등급 다섯 + 옛 전설 무지개 · 옛 신화 흰금빛 빛줄기 · 옛 운영자 금속빛 · 주간 1위 진한 무지개 */
export type TextTone = PlateGrade | "rainbow" | "goldflow" | "staff" | "race";
const TONE_PAL: Readonly<Record<Exclude<PlateTone, PlateGrade>, Pal>> = {
  rainbow: { L: 0xffd0f0, H: 0xffffff, D: 0x3a2a5a, F: [0x241c3a, 0x0c0818], FA: 232, text: [0xffffff, 0xffffff] },
  gilt: { L: 0xf2c45a, H: 0xfff6d0, D: 0x8a5a14, F: [0x30240c, 0x120c04], FA: 232, text: [0xfff4c8, 0xe8a838] },
  race: { L: 0xffc23a, H: 0xfffbe0, D: 0x9a5a0a, F: [0x1a1c46, 0x06071a], FA: 240, text: [0xffffff, 0xffffff] },
};
const isGradeTone = (g: PlateTone | TextTone): g is PlateGrade => g in PLATE_PAL;
const palOf = (g: PlateTone): Pal => (isGradeTone(g) ? PLATE_PAL[g] : TONE_PAL[g]);
/** 옛 전설 무지개 (실서버 머리 위 LEGEND_BAND · 칭호 창 그라데이션과 같은 다섯 색) */
export const LEGACY_BAND = [0xff9a9a, 0xffd27a, 0xb8f58a, 0x8ad8ff, 0xc2a2ff] as const;
/** 톤별 한 바퀴 (ms): 옛 전설 무지개 2.6초(실서버 RAINBOW_MS) · 옛 신화 빛줄기 3.4초(실서버 MYTHIC_FLOW_MS) · 운영자 2.4초 · 주간 1위 2.4초 */
export const TONE_MS = { rainbow: 2600, goldflow: 3400, gilt: 3400, staff: 2400, race: 2400 } as const;
/** 띠 색 (u = 0~1 한 바퀴, 끝과 처음이 이어진다) */
export function bandAt(band: readonly number[], u: number): number {
  const v = pm(u, 1) * band.length;
  const k = Math.floor(v);
  return mixc(band[k % band.length], band[(k + 1) % band.length], v - k);
}

/** 재질 강조색 (은 이상 제 색, 동은 구릿빛으로 눌러 칠함) */
const ACC: Readonly<Record<string, number>> = {
  a: 0x8a5a2a,
  b: 0x5a3a1a,
  r: 0xe8443a,
  y: 0xffe070,
  g: 0x5ac85a,
  e: 0x8a6a3a,
  c: 0x7ae0ff,
  p: 0xff7ab0,
  i: 0xbfe8ff,
  n: 0xd85a3a,
  m: 0xb8b8c8,
  o: 0xf0e6c8,
  v: 0xb88aff,
};

/** 전설 테 빛줄기 한 바퀴 · 신화 무지개 한 바퀴 (ms) — 시안 값 */
export const LEGEND_SWEEP_MS = 2800;
export const MYTHIC_FLOW_MS = 2400;
/** 전설 글자 빛줄기 · 신화 글자 무지개 한 바퀴 (ms) */
export const LEGEND_TEXT_MS = 2800;
export const MYTHIC_TEXT_MS = 3000;

// ── 파이썬과 같은 셈 ──
/** 파이썬 round (0.5는 짝수 쪽) */
export function pyRound(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
/** 파이썬 % (늘 0 이상) */
const pm = (a: number, n: number) => ((a % n) + n) % n;
const fd = (a: number, b: number) => Math.floor(a / b);
const rgbOf = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export function mixc(a: number, b: number, t: number): number {
  const A = rgbOf(a);
  const B = rgbOf(b);
  return (pyRound(A[0] + (B[0] - A[0]) * t) << 16) | (pyRound(A[1] + (B[1] - A[1]) * t) << 8) | pyRound(A[2] + (B[2] - A[2]) * t);
}
const range = (a: number, b: number, step = 1): number[] => {
  const out: number[] = [];
  if (step > 0) for (let i = a; i < b; i += step) out.push(i);
  return out;
};

// ── 모양 (좌표 → 역할 글자, 넣은 차례 유지 — 파이썬 dict와 같게) ──
type Shape = Map<number, string>;
const OFF = 4096;
const key = (x: number, y: number) => (x + OFF) * 8192 + (y + OFF);
const kx = (k: number) => Math.floor(k / 8192) - OFF;
const ky = (k: number) => (k % 8192) - OFF;
const put = (S: Shape, x: number, y: number, r: string) => S.set(key(x, y), r);
const pop = (S: Shape, x: number, y: number) => S.delete(key(x, y));

function body(S: Shape, x0: number, x1: number, y0: number, y1: number, o: { top?: boolean; bot?: boolean; left?: boolean; right?: boolean; cut?: boolean } = {}): void {
  const { top = true, bot = true, left = true, right = true, cut = true } = o;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(S, x, y, "F");
  for (let x = x0; x <= x1; x++) {
    if (top) put(S, x, y0, "H");
    if (bot) put(S, x, y1, "D");
  }
  for (let y = y0; y <= y1; y++) {
    if (left) put(S, x0, y, "L");
    if (right) put(S, x1, y, "L");
  }
  if (cut)
    for (const [x, y] of [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ])
      if ((left || x !== x0) && (right || x !== x1)) pop(S, x, y);
}

function line(S: Shape, ax: number, ay: number, bx: number, by: number, r: string): void {
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
  for (let k = 0; k <= n; k++) put(S, pyRound(ax + ((bx - ax) * k) / n), pyRound(ay + ((by - ay) * k) / n), r);
}

function disc(S: Shape, cx: number, cy: number, rx: number, ry: number, r: string, edge?: string): void {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) {
      const d = (x / (rx + 0.5)) ** 2 + (y / (ry + 0.5)) ** 2;
      if (d <= 1) put(S, cx + x, cy + y, edge && d > 0.55 ? edge : r);
    }
}

function sprite(S: Shape, x0: number, y0: number, rows: readonly string[], flip = false): void {
  const w = rows[0].length;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== ".") put(S, x0 + (flip ? w - 1 - x : x), y0 + y, ch);
    }
  });
}

/** gap = 12/5 글자 둘레 빈 줄 규칙 (테 안쪽 장식을 글자에서 1px 넘게 떼어 놓는다 — 시안 그대로는 false) */
type FrameFn = (S: Shape, x0: number, x1: number, y0: number, y1: number, gap: boolean) => void;

/** 사냥: 칼 — 판이 칼날(오른쪽 끝 뾰족), 왼쪽에 코등이·손잡이·자루끝 */
const fHunt: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { right: false, cut: false });
  for (let k = 1; k < 99; k++) {
    const h = y1 - k;
    if (h < 0) break;
    for (let y = -h; y <= h; y++) put(S, x1 + k, y, "F");
    put(S, x1 + k, -h, "H");
    put(S, x1 + k, h, "D");
  }
  for (const y of range(y0 + 2, y1 - 1)) put(S, x0 + 2, y, "D");
  for (const x of [x0 - 2, x0 - 1]) for (const y of range(y0 - 3, y1 + 4)) put(S, x, y, x === x0 - 2 ? "H" : "L");
  for (const x of range(x0 - 8, x0 - 2)) for (const y of [-1, 0, 1]) put(S, x, y, pm(x + y, 2) ? "a" : "b");
  sprite(S, x0 - 12, -2, [".L.", "LHL", "LHL", "LHL", ".L."]);
};

/** 야근 빌딩: 윗변이 빌딩 스카이라인 + 불 켜진 창문 격자 */
const fTower: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { cut: false });
  const hs = [5, 9, 3, 7, 4, 10, 5, 8, 3, 9, 6];
  let x = x0;
  let i = 0;
  while (x <= x1) {
    const w = 4 + (i % 3);
    const h = hs[i % hs.length];
    if (i % 3 !== 1)
      for (const xx of range(x, Math.min(x + w, x1 + 1)))
        for (const yy of range(y0 - h, y0)) {
          const edge = xx === x || yy === y0 - h;
          put(S, xx, yy, edge ? "L" : pm(xx - x, 2) === 1 && pm(yy - y0, 2) === 0 && pm(xx * 7 + yy * 3, 5) ? "y" : "F");
        }
    x += w + 1;
    i++;
  }
  for (const xx of range(x0 + 2, x1 - 1, 3)) put(S, xx, y1 - 1, pm(fd(xx, 3), 3) ? "y" : "F");
};

/** 낚시: 꼬인 밧줄이 물결치는 테 + 왼쪽 찌 + 오른쪽 낚싯바늘 */
const fFish: FrameFn = (S, x0, x1, y0, y1, gap) => {
  body(S, x0, x1, y0 + 1, y1 - 1, { top: false, bot: false, left: false, right: false, cut: false });
  for (const x of range(x0 - 1, x1 + 2)) {
    // 12/5 gap: 물결을 낮게(±1) 하고 밧줄을 판 바깥쪽으로 — 밧줄이 글자 쪽으로 들어오지 않게 (밧줄과 판 사이는 판으로 메운다)
    const o = gap ? pyRound(Math.sin(x / 2.4)) : pyRound(Math.sin(x / 2.4) * 1.8);
    const top = gap ? y0 - 2 + o : y0 + o;
    const bot = gap ? y1 + 2 + o : y1 + o;
    if (gap) {
      for (let y = top + 2; y <= y0; y++) put(S, x, y, "F");
      for (let y = y1; y <= bot - 2; y++) put(S, x, y, "F");
    }
    for (const [yb, s] of [
      [top, 1],
      [bot, -1],
    ]) {
      put(S, x, yb, pm(x, 3) === 0 ? "H" : "L");
      put(S, x, yb + s, pm(x, 3) === 1 ? "D" : "L");
    }
  }
  for (let y = y0; y <= y1; y++) {
    put(S, x0 - 1, y, "L");
    put(S, x1 + 1, y, "L");
  }
  line(S, x0 - 1, y0, x0 - 4, y0 - 3, "L");
  sprite(S, x0 - 7, y0 - 3, ["..K..", ".rrr.", "rrrrr", "rrrrr", "WWWWW", "WWWWW", ".WWW.", "..W..", "..L.."]);
  sprite(S, x1 + 2, -2, ["LLL...", "..LL..", "..LL..", "..LL..", "..LL..", "..LL.L", "..LL.L", "..LLLL", "...LL."]);
};

/** 약초·버섯: 덩굴 줄기에 잎이 돋은 테 + 왼쪽 덩굴손 + 오른쪽 버섯 */
const fHerb: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  range(x0 + 1, x1 - 3, 5).forEach((x, i) => {
    if (i % 2 === 0) sprite(S, x, y0 - 4, ["..ggg", ".gggg", "ggg..", "L...."]);
    else sprite(S, x, y1 + 1, ["L....", "ggg..", ".gggg", "..ggg"]);
  });
  sprite(S, x0 - 7, -5, ["..LLLL.", ".L....L", "L..LL.L", "L.L..LL", "L..LL..", ".L.....", "..LLLLL", ".ggg...", "gggg...", "gg....."]);
  sprite(S, x1 - 1, -9, ["...rrrr...", ".rrWrrWrr.", "rrrrrrrrrr", "rWrrrrrWrr", ".KKKKKKKK.", "...oooo...", "...oooo...", "...oooo...", "..oooooo.."]);
};

/** 광석: 각진 원석 덩어리 테 (모서리 깎이고 윗변 울퉁불퉁) + 양끝 큰 결정 */
const fOre: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { cut: false });
  for (let k = 0; k < 3; k++) {
    for (const y of range(y0, y0 + 3 - k)) {
      pop(S, x0 + k, y);
      pop(S, x1 - k, y);
    }
    for (const y of range(y1 - 2 + k, y1 + 1)) {
      pop(S, x0 + k, y);
      pop(S, x1 - k, y);
    }
  }
  for (let k = 0; k < 3; k++) {
    put(S, x0 + k, y0 + 2 - k, "H");
    put(S, x1 - k, y0 + 2 - k, "L");
    put(S, x0 + k, y1 - 2 + k, "L");
    put(S, x1 - k, y1 - 2 + k, "D");
  }
  const seg = [0, -2, -3, -1, 0, -2, 0, -3, -1, 0];
  for (const x of range(x0 + 3, x1 - 2)) {
    const h = seg[pm(fd(x, 3), seg.length)];
    for (const yy of range(y0 + h, y0)) put(S, x, yy, "L");
    put(S, x, y0 + h, "H");
  }
  sprite(S, x0 - 8, -8, ["....c...", "...cWc..", "...cWc..", "..ccWcc.", "..ccccc.", ".c.cccc.", "cc.ccc..", "cWc.cc..", "cccc....", ".ccc....", "..cc....", "...L...."]);
  sprite(S, x1 + 1, -7, ["..v....", ".vWv...", ".vWv...", "vvWvv..", "vvvvv..", ".vvvv..", ".vvv.v.", "..v.vWv", "....vvv", ".....L."]);
};

/** 곤충: 양 끝 나비 날개 (위 큰 날개 · 아래 작은 날개) + 더듬이 */
const fBug: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  const W1 = ["....ppppp.", "..ppppppp.", ".ppWWppppL", "pppWpppppL", "ppppppppL.", ".ppppppL..", "...ppppL..", "..pppppL..", ".ppWppL...", ".ppppL....", "..ppp.....", "...p......"].map((r) =>
    r.replace(/p/g, "w"),
  );
  for (const [flip, xs] of [
    [false, x0 - 8],
    [true, x1],
  ] as const)
    sprite(S, xs - (flip ? 0 : 1), -9, W1, flip);
  line(S, x0 + 3, y0, x0 + 1, y0 - 4, "L");
  put(S, x0, y0 - 5, "L");
  line(S, x1 - 3, y0, x1 - 1, y0 - 4, "L");
  put(S, x1, y0 - 5, "L");
};

/** 발굴: 아래가 흙더미 + 왼쪽 비스듬히 박힌 뼈 + 오른쪽 삽 */
const fDig: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  const rng = [3, 4, 2, 4, 3, 5, 3, 2, 4, 3, 5, 2];
  for (const x of range(x0 - 3, x1 + 4)) {
    const h = x0 <= x && x <= x1 ? rng[pm(fd(x, 2), rng.length)] : 2;
    for (const yy of range(y1 - 1, y1 + 1 + h)) put(S, x, yy, pm(x * 3 + yy, 4) ? "e" : "b");
  }
  sprite(S, x0 - 10, -8, [".oo.......", "oooo......", ".oooo.....", "..ooo.....", "...ooo....", "....ooo...", ".....ooo..", "......oooo", "......oooo", ".......oo."]);
  sprite(S, x1 - 1, -11, ["...LL....", "...LH....", "...LH....", "...LH....", "...LH....", "..LLLL...", ".mmmmmm..", ".mWmmmmm.", ".mmmmmmm.", ".mmmmmm..", "..mmmm...", "...mm...."]);
};

/** 별자리: 점선 테 + 네 모서리 별 + 위로 이어진 별자리 선 */
const fStar: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { top: false, bot: false, left: false, right: false, cut: false });
  for (let x = x0; x <= x1; x++)
    if (pm(x, 3) === 0) {
      put(S, x, y0, "L");
      put(S, x, y1, "L");
    }
  for (let y = y0; y <= y1; y++)
    if (pm(y, 3) === 0) {
      put(S, x0, y, "L");
      put(S, x1, y, "L");
    }
  const STAR = ["...y...", "...y...", "..yWy..", "yyWWWyy", "..yWy..", "...y...", "...y..."];
  for (const [x, y] of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ])
    sprite(S, x - 3, y - 3, STAR);
  const q = fd(x1 - x0, 4);
  const pts: [number, number][] = [
    [x0, y0],
    [x0 + q, y0 - 5],
    [x0 + fd(x1 - x0, 2), y0 - 3],
    [x1 - q, y0 - 6],
    [x1, y0],
  ];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const n = Math.max(Math.abs(b[0] - a[0]), 1);
    for (let k = 0; k <= n; k += 2) put(S, pyRound(a[0] + ((b[0] - a[0]) * k) / n), pyRound(a[1] + ((b[1] - a[1]) * k) / n), "D");
  }
  for (const p of pts.slice(1, -1)) sprite(S, p[0] - 1, p[1] - 1, [".y.", "yWy", ".y."]);
};

/** 도감(몬스터): 책 표지 — 두꺼운 왼쪽 등 + 등 띠 + 오른쪽 모서리 쇠장식 + 아래로 늘어진 책갈피 */
const fBook: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { cut: false });
  for (const x of range(x0 - 6, x0 + 1)) for (const y of range(y0 - 2, y1 + 3)) put(S, x, y, x > x0 - 6 ? "D" : "L");
  for (const y of [y0 + 1, y0 + 2, y1 - 2, y1 - 1]) for (const x of range(x0 - 6, x0 + 1)) put(S, x, y, "H");
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < 4 - k; j++) {
      put(S, x1 - k, y0 + j, "m");
      put(S, x1 - k, y1 - j, "m");
    }
  for (const y of range(y1 + 1, y1 + 8)) for (const x of [x1 - 9, x1 - 8, x1 - 7]) put(S, x, y, "r");
  pop(S, x1 - 8, y1 + 7);
  put(S, x1 - 9, y1 + 8, "r");
  put(S, x1 - 7, y1 + 8, "r");
};

/** 채집(모두): 엮은 바구니 테 + 위로 둥근 손잡이 */
const fGath: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  for (const x of range(x0 + 1, x1)) {
    const odd = pm(x, 2) === 1;
    put(S, x, y0, odd ? "H" : "a");
    put(S, x, y0 + 1, odd ? "a" : "b");
    put(S, x, y1, odd ? "b" : "a");
    put(S, x, y1 - 1, odd ? "a" : "b");
  }
  const hx0 = x0 + 3;
  const hx1 = x1 - 3;
  const hw = (hx1 - hx0) / 2;
  const hc = (hx0 + hx1) / 2;
  for (let x = hx0; x <= hx1; x++) {
    const u = (x - hc) / hw;
    const y = y0 - pyRound(8 * Math.sqrt(Math.max(0, 1 - u * u)));
    for (let k = 0; k < 3; k++) put(S, x, y + k, k === 1 ? "a" : k === 0 ? "H" : "b");
  }
};

/** 수집 의뢰: 우표처럼 톱니(구멍)진 테 + 오른쪽 끝 빨간 의뢰 도장 */
const fQuest: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { cut: false });
  for (let x = x0; x <= x1; x++)
    if (pm(x, 2) === 0) {
      pop(S, x, y0);
      pop(S, x, y1);
    } else {
      put(S, x, y0 - 1, "L");
      put(S, x, y1 + 1, "L");
    }
  for (let y = y0; y <= y1; y++)
    if (pm(y, 2) === 0) {
      pop(S, x0, y);
      pop(S, x1, y);
    } else {
      put(S, x0 - 1, y, "L");
      put(S, x1 + 1, y, "L");
    }
  disc(S, x1 + 2, y1 - 2, 5, 5, "F", "r");
  for (const [dx, dy] of [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ])
    put(S, x1 + 2 + dx, y1 - 2 + dy, "r");
};

/** 요리: 나무 도마(왼쪽 구멍 손잡이) + 오른쪽 냄비 손잡이 + 위로 김 */
const fCook: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  for (let y = -4; y < 5; y++) for (const x of range(x0 - 8, x0)) put(S, x, y, y !== -4 && y !== 4 ? "a" : "b");
  pop(S, x0 - 8, -4);
  pop(S, x0 - 8, 4);
  for (const [x, y] of [
    [x0 - 6, -1],
    [x0 - 6, 0],
    [x0 - 6, 1],
    [x0 - 5, 0],
    [x0 - 5, -1],
    [x0 - 5, 1],
  ])
    pop(S, x, y);
  for (const x of range(x1 + 1, x1 + 6)) for (const yy of [-4, -3, 3, 4]) put(S, x, yy, "L");
  for (let y = -4; y < 5; y++) {
    put(S, x1 + 6, y, "L");
    put(S, x1 + 5, y, "L");
  }
  [x0 + fd(x1 - x0, 4), x0 + fd(x1 - x0, 2), x1 - fd(x1 - x0, 4)].forEach((xs, k) => {
    for (let j = 0; j < 8; j++) {
      const m = pm(j + k, 4);
      const o = m === 1 || m === 2 ? 1 : 0;
      put(S, xs + o, y0 - 1 - j, "W");
      put(S, xs + o + 1, y0 - 1 - j, "W");
    }
  });
};

/** 출석·접속: 달력 — 윗변 빨간 머리띠 + 위로 솟은 스프링 고리 줄 */
const fCal: FrameFn = (S, x0, x1, y0, y1, gap) => {
  body(S, x0, x1, y0, y1);
  // 12/5 gap: 빨간 머리띠를 두 줄에서 한 줄로 (판 안쪽으로 덜 들어오게)
  for (const y of range(y0, y0 + (gap ? 2 : 3))) for (const x of range(x0 + 1, x1)) put(S, x, y, y > y0 ? "r" : "H");
  for (const x of range(x0 + 2, x1 - 3, 5)) sprite(S, x, y0 - 6, [".LL.", "L..L", "L..L", "L..L", "L..L", "H..H", "K..K"]);
};

/** 꾸미기: 레이스 테(위·아래 반원 구멍 무늬) + 왼쪽 리본 매듭 + 꼬리 */
const fLook: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  for (const x of range(x0 + 1, x1, 4)) {
    sprite(S, x, y0 - 2, [".WW.", "W..W"]);
    sprite(S, x, y1 + 1, ["W..W", ".WW."]);
  }
  sprite(S, x0 - 9, -6, ["pp.......", "ppp....pp", "pWpp..ppp", "ppppp.pWp", ".pppppppp", "...ppP...", ".pppppppp", "ppppp.ppp", "pWpp...pp", "ppp......", "pp......."]);
  for (let k = 0; k < 4; k++) {
    put(S, x1 + 1 + k, 2 + k, "p");
    put(S, x1 + 1 + k, 3 + k, "p");
  }
};

/** 주간 1위: 양 끝을 감싸는 월계수 가지 (잎이 아래에서 위로 둥글게) + 아래 리본 */
const fChamp: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  for (const side of [-1, 1]) {
    const ex = side < 0 ? x0 : x1;
    for (let k = 0; k < 13; k++) {
      const a = Math.PI * (0.12 + (0.8 * k) / 12);
      const x = ex + side * pyRound(6 * Math.sin(a));
      const y = pyRound(-9 * Math.cos(a));
      put(S, x, y, "L");
      const ox = side * (Math.sin(a) > 0.3 ? 1 : 0);
      if (k % 2 === 0) {
        put(S, x + ox + side, y, "g");
        put(S, x + ox + side, y - 1, "g");
        put(S, x + 2 * side, y - 1, "g");
      } else {
        put(S, x - side, y - 1, "g");
        put(S, x - 2 * side, y - 2, "g");
      }
    }
    put(S, ex + side, y1 + 3, "r");
    put(S, ex + 2 * side, y1 + 4, "r");
    put(S, ex, y1 + 3, "r");
  }
};

/** 눈싸움: 윗변에 소복이 쌓여 넘치는 눈 + 아랫변 고드름 */
const fArena: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  const bumps = [2, 3, 2, 4, 3, 2, 3, 4, 2, 3];
  for (const x of range(x0 - 2, x1 + 3)) {
    const h = x0 <= x && x <= x1 ? bumps[pm(fd(x, 3), bumps.length)] : 1;
    for (const yy of range(y0 - h, y0 + 1)) put(S, x, yy, "W");
  }
  for (const x of [x0 - 2, x1 + 2]) put(S, x, y0 + 1, "W");
  const ic = [3, 1, 5, 2, 4, 1, 3, 6, 2, 4];
  range(x0 + 2, x1 - 1, 3).forEach((x, i) => {
    const h = ic[i % ic.length];
    for (let k = 0; k < h; k++) put(S, x, y1 + 1 + k, "i");
    if (h > 2) put(S, x + 1, y1 + 1, "i");
  });
};

/** 내 집: 처마가 넘치는 박공지붕 + 굴뚝 + 아래 벽돌 줄 */
const fHouse: FrameFn = (S, x0, x1, y0, y1, gap) => {
  body(S, x0, x1, y0, y1, { cut: false });
  const cx = (x0 + x1) / 2;
  const hw = (x1 - x0) / 2 + 5;
  for (const x of range(x0 - 5, x1 + 6)) {
    const top = y0 - 1 - pyRound(9 * Math.max(0, 1 - Math.abs(x - cx) / hw) ** 1.4);
    for (const yy of range(top, y0)) put(S, x, yy, yy === top ? "H" : pm(yy + fd(x, 3), 3) ? "n" : "D");
  }
  for (const yy of range(y0 - 10, y0 - 3)) for (const xx of [x0 + 5, x0 + 6, x0 + 7]) put(S, xx, yy, "b");
  put(S, x0 + 6, y0 - 12, "W");
  put(S, x0 + 8, y0 - 14, "W");
  put(S, x0 + 7, y0 - 13, "W");
  for (const x of range(x0 + 1, x1)) {
    put(S, x, y1 - 1, pm(x, 4) ? "n" : "D");
    // 12/5 gap: 벽돌은 한 줄만 (글자 아래로 들어오지 않게)
    if (!gap) put(S, x, y1 - 2, pm(x + 2, 4) ? "n" : "D");
  }
};

/** 이웃: 양 끝 하트 + 윗변 가운데 작은 하트 */
const fTown: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1);
  const H = [".ppp.ppp.", "pWppppppp", "ppppppppp", "ppppppppp", ".ppppppp.", "..ppppp..", "...ppp...", "....p...."];
  sprite(S, x0 - 7, -4, H);
  sprite(S, x1 - 1, -4, H);
  const cx = fd(x0 + x1, 2);
  sprite(S, cx - 2, y0 - 4, [".p.p.", "ppppp", ".ppp.", "..p.."]);
};

/** 이야기: 서류 — 오른쪽 위 접힌 귀퉁이 + 왼쪽 위 클립 + 오른쪽 아래 빨간 결재 도장 */
const fStory: FrameFn = (S, x0, x1, y0, y1) => {
  body(S, x0, x1, y0, y1, { cut: false });
  for (let k = 0; k < 7; k++) for (let j = 0; j < 7 - k; j++) pop(S, x1 - k, y0 + j);
  for (let k = 0; k < 7; k++) {
    put(S, x1 - 6 + k, y0 + k, "L");
    for (let j = 0; j < k; j++) put(S, x1 - 6 + j, y0 + k, "H");
  }
  sprite(S, x0 + 2, y0 - 6, [".mmmm.", "m....m", "m.mm.m", "m.mm.m", "m.mm.m", "m.mm.m", "m.mm.m", "mmm..m", "....mm"]);
  disc(S, x1 - 4, y1 - 1, 3, 2, "r", "r");
};

const FRAMES: Readonly<Record<TitleFrame, FrameFn>> = {
  hunt: fHunt,
  tower: fTower,
  fish: fFish,
  herb: fHerb,
  ore: fOre,
  bug: fBug,
  dig: fDig,
  star: fStar,
  book: fBook,
  gath: fGath,
  quest: fQuest,
  cook: fCook,
  cal: fCal,
  look: fLook,
  champ: fChamp,
  arena: fArena,
  house: fHouse,
  town: fTown,
  story: fStory,
};

/** 판 모양 하나 (hh = 몸통 반 높이 — 시안은 7, ew = 몸통 양옆을 더 넓히는 칸). dex = 아래로 늘어진 빨간 책갈피 */
function buildShape(frame: TitleFrame, ink: number, dex: boolean, hh: number, ew: number, gap: boolean): Shape {
  const hw = fd(ink + 1, 2) + 6 + ew;
  const S: Shape = new Map();
  FRAMES[frame](S, -hw, hw, -hh, hh, gap);
  if (dex) {
    const h2 = fd(ink + 1, 2) + 5 + ew;
    for (let y = hh + 1; y < hh + 5; y++) {
      put(S, h2 - 8, y, "r");
      put(S, h2 - 7, y, "r");
    }
    put(S, h2 - 8, hh + 5, "r");
  }
  return S;
}

/** 글자 잉크(외곽선 포함 위·아래 ±6줄)에 빈 줄 1px을 더한 자리 — 이 안에는 판 바탕(F) 말고 아무것도 없어야 한다 */
export const TEXT_INK_HALF = 6;
export function textClearRect(ink: number): { x0: number; x1: number; y0: number; y1: number } {
  const bx = -fd(ink + 6, 2);
  return { x0: bx + 1, x1: bx + ink + 5, y0: -TEXT_INK_HALF - 1, y1: TEXT_INK_HALF + 1 };
}
/** 판 모양이 글자 자리를 비워 두는지 (글자 자리 안이 모두 판 바탕) */
function clearOfText(S: Shape, ink: number): boolean {
  const r = textClearRect(ink);
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (S.get(key(x, y)) !== "F") return false;
  return true;
}

/**
 * 판 모양 (ink = 글자 진행 폭의 합). 12/5 운영자 「글자가 판 아랫테에 닿아 삐져나와 보인다」 → 글자 잉크와 테(밧줄·덩굴·고드름·창문 등
 * 안쪽으로 들어온 장식 포함) 사이에 위아래 1px 넘게 빈 줄: 몸통 반 높이를 8부터 키우고(필요하면 양옆도 넓혀) 글자 자리가 빌 때까지.
 * legacy = 시안 그대로 (몸통 반 높이 7 — 시안 스크립트와 픽셀 비교용)
 */
function shapeOf(frame: TitleFrame, ink: number, dex: boolean, legacy = false): Shape {
  if (legacy) return buildShape(frame, ink, dex, 7, 0, false);
  for (let hh = 8; hh <= 11; hh++)
    for (let ew = 0; ew <= 4; ew++) {
      const S = buildShape(frame, ink, dex, hh, ew, true);
      if (clearOfText(S, ink)) return S;
    }
  return buildShape(frame, ink, dex, 11, 4, true);
}

/** 판 둘레 (외곽선 1px 포함, 양끝 포함 좌표) */
function bboxOf(S: Shape): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const k of S.keys()) {
    const x = kx(k);
    const y = ky(k);
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1 };
}

export type PlateBox = { x0: number; y0: number; x1: number; y1: number };
/** 판 둘레만 (그리지 않고 — 자리 잡기용). top = 희귀 휘장까지 포함한 맨 위 */
export function plateBox(frame: TitleFrame, ink: number, dex: boolean, rare: TitleRare | null): PlateBox & { top: number } {
  const b = bboxOf(shapeOf(frame, ink, dex));
  return { ...b, top: rare ? b.y0 - 5 : b.y0 };
}

// ── 그리기 판 (float RGBA, 원점은 ox·oy만큼 안쪽) ──
export class PlateCanvas {
  readonly a: Float32Array;
  constructor(
    readonly w: number,
    readonly h: number,
    readonly ox: number,
    readonly oy: number,
  ) {
    this.a = new Float32Array(w * h * 4);
  }
  put(x: number, y: number, c: number, alpha = 255, add = false): void {
    const X = Math.round(x) + this.ox;
    const Y = Math.round(y) + this.oy;
    if (X < 0 || Y < 0 || X >= this.w || Y >= this.h || alpha <= 0) return;
    const i = (Y * this.w + X) * 4;
    const p = this.a;
    const [r, g, b] = rgbOf(c);
    const k = alpha / 255;
    if (add) {
      // 시안은 배경 위에 더했다 — 텍스처에서는 빈 칸이면 그 색을 그 세기로, 칠한 칸이면 더한다 (머리 위에서 배경과 섞이면 비슷하게 보인다)
      if (p[i + 3] <= 0) {
        p[i] = r;
        p[i + 1] = g;
        p[i + 2] = b;
        p[i + 3] = 255 * k;
      } else {
        p[i] = Math.min(255, p[i] + r * k);
        p[i + 1] = Math.min(255, p[i + 1] + g * k);
        p[i + 2] = Math.min(255, p[i + 2] + b * k);
        p[i + 3] = Math.max(p[i + 3], 255 * k);
      }
      return;
    }
    const da = p[i + 3] / 255;
    const oa = k + da * (1 - k);
    const div = Math.max(oa, 1e-6);
    p[i] = (r * k + p[i] * da * (1 - k)) / div;
    p[i + 1] = (g * k + p[i + 1] * da * (1 - k)) / div;
    p[i + 2] = (b * k + p[i + 2] * da * (1 - k)) / div;
    p[i + 3] = oa * 255;
  }
  spark(x: number, y: number, c: number, a = 1): void {
    this.put(x, y, 0xffffff, 255 * a, true);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      this.put(x + dx, y + dy, c, 255 * a, true);
    for (const [dx, dy] of [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ])
      this.put(x + dx, y + dy, c, 110 * a, true);
  }
  /** 0~255 바이트 (넘치는 값은 자르고 소수는 버린다 — 시안 np.clip · astype(uint8)) */
  bytes(): Uint8ClampedArray {
    const out = new Uint8ClampedArray(this.a.length);
    for (let i = 0; i < this.a.length; i++) out[i] = Math.floor(Math.max(0, Math.min(255, this.a[i])));
    return out;
  }
}

function mono(c: number, g: PlateGrade): number {
  const [r, gg, b] = rgbOf(c);
  const l = (r * 0.3 + gg * 0.59 + b * 0.11) / 255;
  return mixc(PLATE_PAL[g].D, PLATE_PAL[g].H, Math.min(1, l * 1.2));
}

const WING: Readonly<Record<PlateTone, number>> = { bronze: 0, silver: 0x9ad0ff, gold: 0xffb84a, legend: 0xff9ad8, mythic: 0xffffff, rainbow: 0xffd0f0, gilt: 0xffd870, race: 0xffd040 };

function roleColor(ch: string, x: number, y: number, g: PlateTone, t: number, xr: readonly [number, number], still: boolean): number {
  const gr = palOf(g);
  if ((ch === "L" || ch === "H" || ch === "D") && !isGradeTone(g)) {
    // 12/6 색 복원 톤 (still = 멈춘 그림 · 흐르지 않는 안)
    if (g === "rainbow") {
      const c = bandAt(LEGACY_BAND, (x - xr[0]) / 46 - (still ? 0 : t / TONE_MS.rainbow));
      return ch === "L" ? c : ch === "H" ? mixc(c, 0xffffff, 0.55) : mixc(c, 0x281a40, 0.35);
    }
    if (g === "gilt" || g === "race") {
      let base = gr[ch];
      // 주간 1위: 윗변(밝은 테)에 무지개 윤슬
      if (g === "race" && ch === "H") base = mixc(bandAt(RAINBOW, (x - xr[0]) / 40 - (still ? 0 : t / TONE_MS.race)), 0xffffff, 0.35);
      if (!still && ch !== "D") {
        const ms = g === "race" ? TONE_MS.race : TONE_MS.gilt;
        const w = g === "race" ? 4 : 3;
        const sw = xr[0] - 20 + (pm(t, ms) / ms) * (xr[1] - xr[0] + 40);
        if (Math.abs(x - sw) < w) base = mixc(base, 0xffffff, 1 - Math.abs(x - sw) / w);
      }
      return base;
    }
    return gr[ch];
  }
  if (ch === "L" || ch === "H" || ch === "D") {
    if (g === "legend") {
      const u = (x - xr[0]) / Math.max(1, xr[1] - xr[0]);
      let base = ch === "L" ? mixc(0xff9ad8, 0xa98bff, u) : ch === "H" ? mixc(0xffe0fa, 0xe0d0ff, u) : mixc(0x7a2a6a, 0x3a2a8a, u);
      if (!still) {
        const sw = xr[0] - 20 + (pm(t, LEGEND_SWEEP_MS) / LEGEND_SWEEP_MS) * (xr[1] - xr[0] + 40);
        if (Math.abs(x - sw) < 3 && ch !== "D") base = mixc(base, 0xffffff, 1 - Math.abs(x - sw) / 3);
      }
      return base;
    }
    if (g === "mythic") {
      const u = pm((x + y * 0.5) / 34 - (still ? 0 : t / MYTHIC_FLOW_MS), 1) * RAINBOW.length;
      const k = Math.floor(u);
      const c = mixc(RAINBOW[k % 7], RAINBOW[(k + 1) % 7], u - k);
      return ch === "L" ? c : ch === "H" ? mixc(c, 0xffffff, 0.55) : mixc(c, 0x202040, 0.5);
    }
    return gr[ch];
  }
  if (ch === "W") return g !== "bronze" ? 0xffffff : gr.H;
  if (ch === "K") return PLATE_INK;
  let c = ACC[ch] ?? 0xff00ff;
  if (ch === "w") c = g === "rainbow" ? bandAt(LEGACY_BAND, (x - xr[0]) / 46) : WING[g] || c;
  return g === "bronze" ? mono(c, g) : c;
}

/** 희귀 휘장: 판 윗변 가운데 작은 별 + 양옆 작은 날개 (흰금). only(서버 한 명)는 다이아 */
function crest(cv: PlateCanvas, cx: number, y: number, kind: TitleRare, tint: PlateTone | null = null): void {
  const pts: [number, number, number][] =
    kind === "only"
      ? [
          [0, -3, 0xffffff],
          [-1, -2, 0xdff6ff],
          [0, -2, 0xffffff],
          [1, -2, 0x9ad8ff],
          [-2, -1, 0xdff6ff],
          [-1, -1, 0xbfe8ff],
          [0, -1, 0x9ad8ff],
          [1, -1, 0x6ab8f0],
          [2, -1, 0x4a98d8],
          [-1, 0, 0x9ad8ff],
          [0, 0, 0x6ab8f0],
          [1, 0, 0x4a98d8],
          [0, 1, 0x3a78c0],
        ]
      : [
          [0, -3, 0xffffff],
          [-1, -1, 0xfff6c0],
          [0, -2, 0xfff6c0],
          [0, -1, 0xffffff],
          [1, -1, 0xfff6c0],
          [-3, -1, 0xffe080],
          [-2, -1, 0xffe080],
          [2, -1, 0xffe080],
          [3, -1, 0xffe080],
          [-1, 0, 0xffd040],
          [0, 0, 0xffe080],
          [1, 0, 0xffd040],
          [-2, 1, 0xe0a020],
          [2, 1, 0xe0a020],
        ];
  const wing: [number, number][] = [
    [-5, -1],
    [-6, -2],
    [-5, 0],
    [-6, 0],
    [-7, -1],
    [5, -1],
    [6, -2],
    [5, 0],
    [6, 0],
    [7, -1],
  ];
  const occ = new Set<string>([...pts.map(([x, yy]) => `${x},${yy}`), ...wing.map(([x, yy]) => `${x},${yy}`)]);
  for (const s of occ) {
    const [x, yy] = s.split(",").map(Number);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      if (!occ.has(`${x + dx},${yy + dy}`)) cv.put(cx + x + dx, y + yy + dy, PLATE_INK, 230);
  }
  // 12/6 휘장도 판 색으로 (무지개 테 = 무지개 날개·별, 주간 1위 = 진한 금 별에 흰 날개). 다이아(서버에 한 사람)는 그대로
  const rb = tint === "rainbow" && kind === "rare";
  const race = tint === "race" && kind === "rare";
  for (const [x, yy] of wing) cv.put(cx + x, y + yy, rb ? mixc(bandAt(LEGACY_BAND, (x + 7) / 15), 0xffffff, 0.25) : race ? 0xffffff : kind === "rare" ? 0xfff0c0 : 0xdff0ff);
  for (const [x, yy, c] of pts) cv.put(cx + x, y + yy, rb ? mixc(bandAt(LEGACY_BAND, (x + 3) / 7), c, 0.45) : race ? mixc(c, 0xffb000, 0.35) : c);
}

export type PlateOpts = {
  frame: TitleFrame;
  /** 판 색 (등급, 12/6 색 복원은 톤 — PlateTone) */
  grade: PlateTone;
  /** 12/6 색 복원 톤이 흐르는지 (주간 1위). 등급 톤(전설·신화)은 still만 본다 */
  flow?: boolean;
  /** 12/6 희귀 휘장을 판 색으로 물들임 */
  crestTint?: boolean;
  /** 12/6 판 양옆 날개 (옛 전설 칭호 — lib/titleLook) */
  wings?: boolean;
  /** 글자 진행 폭의 합 (화면 px) */
  ink: number;
  dex?: boolean;
  rare?: TitleRare | null;
  /** 움직이는 등급(전설·신화)의 시각 ms (still이면 무시) */
  t?: number;
  /** 멈춘 그림 (칭호 창·움직임 줄이기) */
  still?: boolean;
  /** 둘레 여백 (글자·반짝이가 판 밖으로 조금 나가도 들어가게) */
  pad?: number;
};

export type PlateImage = {
  canvas: PlateCanvas;
  /** 판 둘레 (원점 기준, 외곽선 포함) */
  box: PlateBox;
  /** 희귀 휘장까지 포함한 맨 위 */
  top: number;
};

/** 12/6 주간 1위 날개: 판 옆으로 나가는 폭 (px) */
export const RACE_WING_W = 10;
/** 날개 깃 길이 (판 가운데 줄 기준 y −4~+4) — 위로 갈수록 길게 뻗은 날개 */
const RACE_WING: readonly [number, number][] = [
  [-4, 6],
  [-3, 9],
  [-2, 10],
  [-1, 9],
  [0, 8],
  [1, 6],
  [2, 5],
  [3, 3],
];
/** 주간 1위 날개 (양옆, 흰 끝 · 금 몸 · 깃 사이 짙은 금 · 먹 외곽선). 흐르면 깃 끝을 흰 빛이 안에서 밖으로 훑는다 */
function raceWings(cv: PlateCanvas, box: { x0: number; x1: number }, t: number): void {
  const u = t ? pm(t, TONE_MS.race) / TONE_MS.race : -1;
  for (const s of [-1, 1]) {
    const ax = s < 0 ? box.x0 - 2 : box.x1 + 2;
    const occ = new Set<string>();
    for (const [y, len] of RACE_WING) for (let k = 0; k < len; k++) occ.add(`${ax + s * k},${y}`);
    for (const c of occ) {
      const [x, y] = c.split(",").map(Number);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (!occ.has(`${x + dx},${y + dy}`)) cv.put(x + dx, y + dy, PLATE_INK, 220);
    }
    for (const [y, len] of RACE_WING)
      for (let k = 0; k < len; k++) {
        const f = k / Math.max(1, len - 1);
        let c = y % 2 === 0 && k > 1 && k < len - 1 ? 0xd08a18 : mixc(0xffc23a, 0xfff8d8, f);
        if (u >= 0 && Math.abs(f - u) < 0.18) c = mixc(c, 0xffffff, 0.8);
        cv.put(ax + s * k, y, c);
      }
  }
}

/** 12/6 옛 전설 날개: 판 옆으로 나가는 폭 (px) */
export const LEGEND_WING_W = 11;
/**
 * 옛 전설 날개 (실서버 머리 위 날개를 판에 맞게 다시 그림 — 2px 굵기 깃 셋이 바깥 위로 비스듬히, 위 깃부터 흰 → 연분홍 → 연하늘).
 * 판 위아래 줄(box.y0~y1) 밖으로는 한 칸도 그리지 않는다 (외곽선 포함 — 칭호 자리가 그대로라 이름표·1위 배지와 겹치지 않게)
 */
function legendWings(cv: PlateCanvas, box: { x0: number; x1: number; y0: number; y1: number }): void {
  const feathers: [number, number, number, number][] = [
    [0, -2, 10, 0xffffff],
    [1, 1, 8, mixc(0xff9ad8, 0xffffff, 0.45)],
    [2, 4, 5, mixc(0x8ad8ff, 0xffffff, 0.35)],
  ];
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? box.x0 - 2 : box.x1 + 2;
    const occ = new Map<string, number>();
    for (const [k, dy, len, col] of feathers)
      for (let i = 0; i < len; i++) {
        const x = x0 + s * (k + i);
        const y = dy - Math.round(i * 0.45);
        for (const yy of [y, y + 1]) occ.set(`${x},${yy}`, i === len - 1 ? mixc(col, 0xffffff, 0.5) : col);
      }
    const inside = (y: number) => y >= box.y0 && y <= box.y1;
    for (const c of occ.keys()) {
      const [x, y] = c.split(",").map(Number);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (!occ.has(`${x + dx},${y + dy}`) && inside(y + dy)) cv.put(x + dx, y + dy, PLATE_INK, 215);
    }
    for (const [c, col] of occ) {
      const [x, y] = c.split(",").map(Number);
      if (inside(y)) cv.put(x, y, col);
    }
  }
}

const shapeCache = new Map<string, Shape>();
function cachedShape(frame: TitleFrame, ink: number, dex: boolean): Shape {
  const k = `${frame}|${ink}|${dex ? 1 : 0}`;
  let s = shapeCache.get(k);
  if (!s) {
    s = shapeOf(frame, ink, dex);
    if (shapeCache.size > 400) shapeCache.clear();
    shapeCache.set(k, s);
  }
  return s;
}

/** 판 하나를 그린다 (글자 없이). 시안 draw_v2의 판 부분과 같은 차례: 외곽선 → 판·테 → 금 반짝 둘 · 은 반짝 점 → 희귀 휘장 */
export function drawPlate(o: PlateOpts): PlateImage {
  const dex = !!o.dex;
  const S = cachedShape(o.frame, o.ink, dex);
  const box = bboxOf(S);
  const top = o.rare ? box.y0 - 5 : box.y0;
  const pad = o.pad ?? 1;
  const g = o.grade;
  // 12/6 주간 1위 금빛 날개 · 옛 전설 날개: 판 양옆 (판 위아래 줄 안 — 이름표·1위 배지와 겹치지 않게 옆으로만 넓힌다)
  const side = g === "race" ? RACE_WING_W + 1 : o.wings ? LEGEND_WING_W + 1 : 0;
  const cv = new PlateCanvas(box.x1 - box.x0 + 1 + 2 * (pad + side), box.y1 - top + 1 + 2 * pad, -box.x0 + pad + side, -top + pad);
  const gr = palOf(g);
  // 등급 톤은 still만, 색 복원 톤은 flow일 때만 움직인다
  const still = !!o.still || (!isGradeTone(g) && !o.flow);
  const t = o.t ?? 0;
  const xr = [box.x0, box.x1] as const;
  // 외곽선 (판 둘레 바깥 한 칸 — 여러 칸이 같은 자리를 짚으면 그만큼 짙어진다)
  for (const k of S.keys()) {
    const x = kx(k);
    const y = ky(k);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      if (!S.has(key(x + dx, y + dy))) cv.put(x + dx, y + dy, PLATE_INK, 215);
  }
  for (const [k, ch] of S) {
    const x = kx(k);
    const y = ky(k);
    if (ch === "F") cv.put(x, y, mixc(gr.F[0], gr.F[1], Math.max(0, Math.min(1, (y + 7) / 14))), gr.FA);
    else cv.put(x, y, roleColor(ch, x, y, g, t, xr, still));
  }
  if (g === "gold") {
    // 멈춘 반짝 둘
    cv.spark(box.x1 - 2, box.y0 + 2, 0xfff6d0, 0.75);
    cv.spark(box.x0 + 3, box.y1 - 2, 0xfff6d0, 0.75);
  }
  if (g === "silver") cv.put(box.x1 - 3, -6, 0xffffff);
  if (o.wings && g !== "race") legendWings(cv, box);
  if (g === "race") {
    raceWings(cv, box, still ? 0 : t);
    // 주간 1위: 네 모서리 금빛 반짝 (흐르면 대각선끼리 번갈아 세진다)
    const k = still ? 0.5 : 0.5 + 0.5 * Math.sin((pm(t, TONE_MS.race) / TONE_MS.race) * Math.PI * 2);
    cv.spark(box.x1 - 2, box.y0 + 2, 0xfff6d0, 0.55 + 0.35 * k);
    cv.spark(box.x0 + 3, box.y1 - 2, 0xfff6d0, 0.55 + 0.35 * k);
    cv.spark(box.x0 + 3, box.y0 + 2, 0xffe080, 0.9 - 0.35 * k);
    cv.spark(box.x1 - 2, box.y1 - 2, 0xffe080, 0.9 - 0.35 * k);
  }
  if (o.rare) crest(cv, 0, box.y0 - 1, o.rare, o.crestTint ? g : null);
  return { canvas: cv, box, top };
}

// ── 글자 색 (네 귀퉁이 tl·tr·bl·br) — 머리 위 BitmapText와 칭호 창이 같이 쓴다 ──
export type Tint4 = readonly [number, number, number, number];

/** 전설: 위 연분홍 · 아래 보라에 흰 빛줄기가 지나간다 (시안 sweep_tints) */
export function legendTints(n: number, t: number, still: boolean): Tint4[] {
  const top = 0xffe8f6;
  const bot = 0xc890ff;
  if (still) return Array.from({ length: n }, () => [top, top, bot, bot] as const);
  const hiTop = 0xffffff;
  const hiBot = 0xfff0ff;
  const width = 1.0;
  const gpos = (pm(t, LEGEND_TEXT_MS) / LEGEND_TEXT_MS) * (n + 8) - 4;
  const out: Tint4[] = [];
  for (let i = 0; i < n; i++) {
    const d = Math.abs(i - gpos);
    const tp = d < width ? hiTop : d < width + 1.2 ? mixc(hiTop, top, Math.min(1, (d - width) / 1.2)) : top;
    const bt = d < width ? hiBot : d < width + 1.2 ? mixc(hiBot, bot, Math.min(1, (d - width) / 1.2)) : bot;
    out.push([tp, tp, bt, bt]);
  }
  return out;
}

/** 신화: 무지개가 글자를 따라 흐른다 (시안 flow_tints) */
export function mythicTints(n: number, t: number, still: boolean): Tint4[] {
  const band = RAINBOW;
  const spread = 0.55;
  const tt = still ? 0 : t;
  const e: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = pm((i * spread) / band.length + tt / MYTHIC_TEXT_MS, 1) * band.length;
    const k = Math.floor(u);
    e.push(mixc(band[k % band.length], band[(k + 1) % band.length], u - k));
  }
  return Array.from({ length: n }, (_, i) => [e[i], e[i + 1], e[i], e[i + 1]] as const);
}

/**
 * 12/6 색 복원 글자 톤 (lib/titleLook). 실서버 머리 위 계산을 그대로 옮겼다 (「」 없이 글자만):
 *  rainbow = 옛 전설: 다섯 색 무지개가 글자를 따라 흐른다 (이름 전체가 한 바퀴의 0.7) · goldflow = 옛 신화: 흰금빛 글자에 넓은 빛줄기 ·
 *  staff = 옛 운영자: 금속빛 글자에 흰 반짝임 · race = 주간 1위: 진한 무지개(위는 밝게)가 흐르고 흰 반짝임이 지나간다
 */
export function toneTints(tone: TextTone, n: number, t: number, still: boolean): Tint4[] {
  if (isGradeTone(tone)) return plateTints(tone, n, t, still);
  const out: Tint4[] = [];
  if (tone === "rainbow") {
    const ph = still ? 0 : t / TONE_MS.rainbow;
    const m = Math.max(1, n);
    const e = Array.from({ length: m + 1 }, (_, i) => bandAt(LEGACY_BAND, ph + (i / m) * 0.7));
    for (let i = 0; i < n; i++) out.push([e[i], e[i + 1], e[i], e[i + 1]]);
    return out;
  }
  if (tone === "race") {
    const ph = still ? 0 : t / TONE_MS.race;
    const m = Math.max(1, n);
    const e = Array.from({ length: m + 1 }, (_, i) => bandAt(RAINBOW, ph + (i / m) * 0.9));
    const g = still ? -99 : (pm(t, TONE_MS.race) / TONE_MS.race) * (n + 6) - 3;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - g);
      const hi = d < 0.8 ? 1 : d < 1.6 ? 0.5 : 0;
      const tl = mixc(mixc(e[i], 0xffffff, 0.2), 0xffffff, hi);
      const tr = mixc(mixc(e[i + 1], 0xffffff, 0.2), 0xffffff, hi);
      out.push([tl, tr, mixc(e[i], 0xffffff, hi * 0.6), mixc(e[i + 1], 0xffffff, hi * 0.6)]);
    }
    return out;
  }
  if (tone === "goldflow") {
    const band = still ? -99 : (pm(t, TONE_MS.goldflow) / TONE_MS.goldflow) * (n + 8) - 4;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - band);
      const top = d < 1.2 ? 0xffffff : d < 2.4 ? 0xfffae6 : 0xfff4c8;
      const bot = d < 1.2 ? 0xfff2c0 : d < 2.4 ? 0xf6cc6a : 0xe8a838;
      out.push([top, top, bot, bot]);
    }
    return out;
  }
  // staff
  const gl = still ? -99 : (pm(t, TONE_MS.staff) / TONE_MS.staff) * (n + 6) - 3;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(i - gl);
    const top = d < 0.8 ? 0xffffff : 0xffeaa0;
    const bot = d < 0.8 ? 0xfff0b8 : d < 1.6 ? 0xffd27a : 0xffa22e;
    out.push([top, top, bot, bot]);
  }
  return out;
}

/** 12/6 글자 톤이 움직이는 차례 (장 수 · 한 바퀴 ms). 등급 색 글자(v2)는 예전 값 그대로 */
export function toneMotion(text: TextTone): { phases: number; ms: number } {
  if (isGradeTone(text)) return { phases: PLATE_PHASES[text], ms: plateCycleMs(text) };
  const ms = TONE_MS[text];
  // 한 장 약 180ms (전설 v2 14장/2.8초와 비슷) — 판과 글자가 같은 한 바퀴라 끊김 없이 돈다
  return { phases: Math.max(2, Math.round(ms / 180)), ms };
}

/** 등급 글자 색 (동·은·금은 한 색, 전설·신화는 시각에 따라) */
export function plateTints(g: PlateGrade, n: number, t: number, still: boolean): Tint4[] {
  if (g === "legend") return legendTints(n, t, still);
  if (g === "mythic") return mythicTints(n, t, still);
  const [top, bot] = PLATE_PAL[g].text;
  return Array.from({ length: n }, () => [top, top, bot, bot] as const);
}

/** 글자 한 자의 픽셀 무늬 (0 빈칸 · 1 외곽선 · 2 글자). penX = 무늬 안에서 펜이 시작한 x, adv = 진행 폭 */
export type GlyphMask = { mask: Uint8Array; w: number; h: number; adv: number; penX: number };
const TEXT_OUTLINE = [10, 11, 16, 235] as const;

/**
 * 12/5 판 위에 글자를 굽는다 (시안 text_layer → blit과 같은 자리: 글자 층 폭 W = 진행 폭 합 + 6, 펜은 3에서 시작,
 * 층을 (−W//2, −(i0 + i1)//2)에 — 글자 잉크 위·아래 줄의 가운데가 판 가운데 줄). 색은 글자마다 네 귀퉁이 (글자 칸 안에서 섞는다).
 * 머리 위 칭호가 글자를 판과 한 텍스처로 구워 화면 반올림이 달라도 글자가 판에서 어긋나지 않게 (예전엔 BitmapText와 판 Image가 따로 반올림돼 1px씩 어긋났다)
 */
export function drawTextLayer(cv: PlateCanvas, glyphs: readonly GlyphMask[], tints: readonly Tint4[]): void {
  const ink = glyphs.reduce((n, g) => n + g.adv, 0);
  const W = ink + 6;
  const H = Math.max(1, ...glyphs.map((g) => g.h));
  const a = new Float32Array(W * H * 4);
  let pen = 3;
  glyphs.forEach((g, i) => {
    const t = tints[i] ?? tints[tints.length - 1];
    if (g.w && t) {
      const [TL, TR, BL, BR] = t.map(rgbOf);
      const x0 = pen - g.penX;
      for (let y = 0; y < g.h; y++)
        for (let x = 0; x < g.w; x++) {
          const X = x0 + x;
          if (X < 0 || X >= W) continue;
          const m = g.mask[y * g.w + x];
          if (!m) continue;
          const o = (y * W + X) * 4;
          if (m === 1) {
            if (a[o + 3] < 1) {
              a[o] = TEXT_OUTLINE[0];
              a[o + 1] = TEXT_OUTLINE[1];
              a[o + 2] = TEXT_OUTLINE[2];
              a[o + 3] = TEXT_OUTLINE[3];
            }
            continue;
          }
          const u = g.w > 1 ? x / (g.w - 1) : 0;
          const v = g.h > 1 ? y / (g.h - 1) : 0;
          for (let c = 0; c < 3; c++) a[o + c] = (TL[c] * (1 - u) + TR[c] * u) * (1 - v) + (BL[c] * (1 - u) + BR[c] * u) * v;
          a[o + 3] = 255;
        }
    }
    pen += g.adv;
  });
  let i0 = H;
  let i1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (a[(y * W + x) * 4 + 3] > 0) {
        if (y < i0) i0 = y;
        if (y > i1) i1 = y;
      }
  if (i1 < 0) return;
  const bx = -Math.floor(W / 2);
  const by = -Math.floor((i0 + i1) / 2);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      if (a[o + 3] > 0) cv.put(bx + x, by + y, (Math.round(a[o]) << 16) | (Math.round(a[o + 1]) << 8) | Math.round(a[o + 2]), a[o + 3]);
    }
}

/** 판 텍스처 한 장의 이름 (같은 칭호 모양·등급·폭이면 아바타끼리 같이 쓴다) */
export const plateKey = (o: { frame: TitleFrame; grade: PlateTone; ink: number; dex?: boolean; rare?: TitleRare | null }, phase = 0): string =>
  `tp2|${o.frame}|${o.grade}|${o.ink}|${o.dex ? 1 : 0}|${o.rare ?? "-"}|${phase}`;

/** 움직이는 등급의 차례 장 수 (전설 테 빛줄기 · 신화 무지개 흐름 — 그 밖은 한 장) */
export const PLATE_PHASES: Readonly<Record<PlateGrade, number>> = { bronze: 1, silver: 1, gold: 1, legend: 14, mythic: 12 };
/** 차례 한 장의 시각 (ms) */
export const plateCycleMs = (g: PlateGrade): number => (g === "legend" ? LEGEND_SWEEP_MS : g === "mythic" ? MYTHIC_FLOW_MS : 1);
export const platePhaseT = (g: PlateGrade, p: number): number => (plateCycleMs(g) * p) / PLATE_PHASES[g];

/** 시험용: 판 모양 [x, y, 역할] (넣은 차례) · 둘레 · 역할 색 (시안 스크립트와 픽셀 비교 — titlePlate.test) */
export function plateShapeRows(frame: TitleFrame, ink: number, dex: boolean, legacy = false): { rows: [number, number, string][]; box: PlateBox } {
  const S = shapeOf(frame, ink, dex, legacy);
  return { rows: [...S].map(([k, ch]) => [kx(k), ky(k), ch]), box: bboxOf(S) };
}
export const plateRoleColor = (ch: string, x: number, y: number, g: PlateTone, t: number, xr: readonly [number, number], still: boolean): number => roleColor(ch, x, y, g, t, xr, still);
