import type * as Phaser from "phaser";

// 12/5 해구의 결재권자 그림 (코드로 그린 픽셀아트 — 판을 시작할 때 한 번 굽는다). 기준: 시안 영상 deepsea-v3/boss.mp4 · boss_phone.mp4
//  - 바닥: 해구 바닥 팔각 돌판(짙은 보라) · 청록 빛 균열 · 가장자리 산호(분홍·보라·청록) · 생물발광 구슬 · 떠다니는 서류 조각
//  - 보스: 위 가운데 붉은 벽판(격자 무늬) 앞 결재 책상에 앉은 거대 아귀 임원 — 보라 머리·금테 둥근 안경·이빨 가득한 입·이마 초롱,
//          남색 양복·흰 셔츠·빨간 넥타이. 책상: 서류 더미·모니터·금빛 도장·「결재권자」 명패
//  - 기술 그림: 결재 도장(작은·큰) · 반려 서류 · 면담 의자 · 「전결」 큰 도장 · 초록 서류함 · 회의 테이블·의자 · 잉크 자국 · 커피
// 월드 px = 그림 px. 판 너비 TRENCH_W, 걷는 곳은 FLOOR_Y0 아래 (아래 끝은 화면 높이에 맞춘다 — TrenchArena)

export const TRENCH_W = 448;
/** 바닥이 가장 길 때 아래 끝 (월드) */
export const TRENCH_H = 360;
/** 보스 가운데 x · 책상 앞(보스 그림 아래 끝) y */
export const KYUL_X = TRENCH_W / 2;
export const KYUL_FOOT = 94;
/** 걷는 곳 위 끝 (책상 바로 아래) */
export const FLOOR_Y0 = 100;
/** 화면이 낮아도 바닥은 이만큼은 (그때는 카메라가 아래로 굴러간다) */
export const FLOOR_MIN_H = 110;
/** 바닥 그림 범위 (판 밖 — 넓은 화면·폰 위아래까지 이어 그린다) */
export const ART_X0 = -144;
export const ART_Y0 = -112;
export const ART_W = TRENCH_W + 288;
export const ART_H = TRENCH_H + 112 + 120;
/** 보스 머리 가운데 · 입 · 이마 초롱 (월드) */
export const KYUL_HEAD = { x: KYUL_X, y: 34 } as const;
export const KYUL_MOUTH = { x: KYUL_X, y: 46 } as const;
export const KYUL_LAMP = { x: KYUL_X, y: 3 } as const;
/** 보스 몸 그림 크기 (아래 가운데가 (KYUL_X, BODY_FOOT)) */
export const BODY_W = 120;
export const BODY_H = 84;
export const BODY_FOOT = 84;
export const DESK_W = 140;
export const DESK_H = 34;

export const TTX = {
  floor: "kyul-floor",
  body: (v: "idle" | "open" | "ot" | "otOpen" | "rage" | "rageOpen") => `kyul-body-${v}`,
  desk: "kyul-desk",
  lamp: "kyul-lamp",
  glow: "kyul-glow",
  orb: "kyul-orb",
  paperBit: "kyul-paperbit",
  stamp: "kyul-stamp",
  stampBig: "kyul-stamp-big",
  seal: "kyul-seal",
  paper: "kyul-paper",
  chair: "kyul-chair",
  final: "kyul-final",
  cab: "kyul-cab",
  table: "kyul-table",
  mchair: "kyul-mchair",
  ink: "kyul-ink",
  cup: "kyul-cup",
  zzz: "kyul-zzz",
  spark: "kyul-spark",
} as const;

type Ctx = CanvasRenderingContext2D;
const hex = (c: number, a = 1) => (a >= 1 ? `#${c.toString(16).padStart(6, "0")}` : `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`);
const R = (c: Ctx, x: number, y: number, w: number, h: number, col: number, a = 1) => {
  c.fillStyle = hex(col, a);
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
const P = (c: Ctx, x: number, y: number, col: number, a = 1) => R(c, x, y, 1, 1, col, a);
/** 결정적 해시 0..1 */
const H = (x: number, y: number, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const mixc = (a: number, b: number, t: number) => {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t) << sh;
  return ch(16) | ch(8) | ch(0);
};
function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  return [cv, c];
}
/** 채운 타원 (가로 줄마다 — 도트 경계) */
function disc(c: Ctx, cx: number, cy: number, rx: number, ry: number, col: number | ((x: number, y: number) => number), a = 1) {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
    if (typeof col === "number") R(c, cx - w, cy + y, w * 2 + 1, 1, col, a);
    else for (let x = -w; x <= w; x++) P(c, cx + x, cy + y, col(x, y), a);
  }
}
function ringPx(c: Ctx, cx: number, cy: number, r0: number, r1: number, col: number, a = 1) {
  for (let y = -r1; y <= r1; y++)
    for (let x = -r1; x <= r1; x++) {
      const d = Math.hypot(x, y);
      if (d <= r1 && d >= r0) P(c, cx + x, cy + y, col, a);
    }
}
const FONT = '"Galmuri11", "Galmuri9", monospace';
function text(c: Ctx, s: string, x: number, y: number, px: number, col: string, o: { stroke?: string; sw?: number; align?: CanvasTextAlign; bold?: boolean } = {}) {
  c.font = `${o.bold ? "bold " : ""}${px}px ${FONT}`;
  c.textAlign = o.align ?? "center";
  c.textBaseline = "middle";
  if (o.stroke) {
    c.strokeStyle = o.stroke;
    c.lineWidth = o.sw ?? 2;
    c.lineJoin = "round";
    c.strokeText(s, x, y);
  }
  c.fillStyle = col;
  c.fillText(s, x, y);
}

// ───────── 바닥 ─────────

const STONE = 0x2a2638;
const STONE_HI = 0x3a3450;
const STONE_LO = 0x1a1826;
const GAP = 0x100e18;

/** 팔각 돌판 하나 (가운데 cx, cy · 반지름 r) */
function stone(c: Ctx, cx: number, cy: number, r: number, k: number) {
  const base = mixc(STONE, k > 0.5 ? 0x34304a : 0x221f30, Math.abs(k - 0.5));
  const cut = Math.round(r * 0.42);
  for (let y = -r; y <= r; y++) {
    const inset = Math.max(0, cut - (r - Math.abs(y)));
    const x0 = -r + inset;
    const x1 = r - inset;
    for (let x = x0; x <= x1; x++) {
      let col = base;
      // 위·왼쪽 밝게, 아래·오른쪽 어둡게 (돌판 두께)
      if (y <= -r + 1 || x <= x0) col = mixc(base, STONE_HI, 0.55);
      else if (y >= r - 1 || x >= x1) col = mixc(base, STONE_LO, 0.6);
      else if (H(cx + x, cy + y, 3) > 0.93) col = mixc(base, 0x4a4466, 0.5);
      P(c, cx + x, cy + y, col);
    }
  }
}

/** 청록 빛 균열 (꺾인 선 + 은은한 빛) */
function crack(c: Ctx, x: number, y: number, seed: number) {
  let px = x;
  let py = y;
  let a = H(seed, 1) * Math.PI * 2;
  const n = 4 + Math.floor(H(seed, 2) * 4);
  for (let i = 0; i < n; i++) {
    a += (H(seed, i + 3) - 0.5) * 1.6;
    const len = 4 + H(seed, i + 9) * 7;
    const nx = px + Math.cos(a) * len;
    const ny = py + Math.sin(a) * len * 0.7;
    const steps = Math.ceil(len);
    for (let k = 0; k <= steps; k++) {
      const qx = px + ((nx - px) * k) / steps;
      const qy = py + ((ny - py) * k) / steps;
      R(c, qx - 1, qy - 1, 3, 3, 0x1ad0e0, 0.12);
      P(c, qx, qy, k % 3 ? 0x2ae0f0 : 0x8af8ff);
    }
    // 곁가지
    if (H(seed, i + 20) > 0.6) {
      const ba = a + (H(seed, i + 30) > 0.5 ? 1 : -1) * 1.1;
      for (let k = 1; k <= 4; k++) P(c, nx + Math.cos(ba) * k, ny + Math.sin(ba) * k * 0.7, 0x1ab8c8);
    }
    px = nx;
    py = ny;
  }
}

/** 산호 한 포기 (부채꼴로 뻗은 가지) */
function coral(c: Ctx, x: number, y: number, col: number, seed: number, size = 1) {
  const n = 5 + Math.floor(H(seed, 1) * 4);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 1.9;
    const len = (6 + H(seed, i + 2) * 5) * size;
    for (let k = 0; k < len; k++) {
      const sway = Math.sin(k * 0.5 + i) * 0.6;
      const qx = x + Math.cos(a) * k + sway;
      const qy = y + Math.sin(a) * k;
      P(c, qx, qy, k > len - 2 ? mixc(col, 0xffffff, 0.45) : k < 2 ? mixc(col, 0x000000, 0.35) : col);
    }
  }
  R(c, x - 2, y, 5, 1, mixc(col, 0x000000, 0.5));
}

function floorArt(): HTMLCanvasElement {
  const [cv, c] = canvas(ART_W, ART_H);
  const ox = -ART_X0;
  const oy = -ART_Y0;
  R(c, 0, 0, ART_W, ART_H, GAP);
  // 팔각 돌판 (엇갈린 줄)
  const T = 22;
  for (let row = -1; row * (T - 2) < ART_H + T; row++)
    for (let col = -1; col * T < ART_W + T; col++) {
      const cx = col * T + (row % 2 ? T / 2 : 0);
      const cy = row * (T - 2);
      stone(c, cx, cy, Math.floor(T / 2) - 1, H(col, row, 7));
    }
  // 위 해구 벽 (보스 뒤 · 걷는 곳 위): 짙은 바위 + 아래로 갈수록 바닥으로 녹아든다
  for (let y = 0; y < oy + FLOOR_Y0 - 4; y++) {
    const k = Math.max(0, Math.min(1, (y - (oy + FLOOR_Y0 - 40)) / 36));
    R(c, 0, y, ART_W, 1, 0x0a0912, 0.92 * (1 - k));
  }
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(H(i, 1, 9) * ART_W);
    const y = Math.floor(H(i, 2, 9) * (oy + FLOOR_Y0 - 30));
    R(c, x, y, 2 + Math.floor(H(i, 3) * 4), 1, 0x1c1a2a, 0.9);
  }
  // 붉은 벽판 (격자 무늬 — 결재실) + 회색 테
  const bx0 = ox + KYUL_X - 64;
  const bw = 128;
  const by0 = oy - 6;
  const bh = 100;
  R(c, bx0 - 4, by0, bw + 8, bh, 0x2a2a36);
  R(c, bx0, by0 + 4, bw, bh - 4, 0x4e1220);
  for (let y = by0 + 4; y < by0 + bh; y++)
    for (let x = bx0; x < bx0 + bw; x++) {
      const gx = (x - bx0) % 8 === 0;
      const gy = (y - by0 - 4) % 8 === 0;
      if (gx || gy) P(c, x, y, 0x641a2c);
      else if (H(x, y, 5) > 0.97) P(c, x, y, 0x5a1626);
    }
  // 벽판 그림자 (가장자리 어둡게)
  for (let i = 0; i < 10; i++) {
    R(c, bx0 + i, by0 + 4, 1, bh - 4, 0x000000, 0.06 * (10 - i));
    R(c, bx0 + bw - 1 - i, by0 + 4, 1, bh - 4, 0x000000, 0.06 * (10 - i));
  }
  R(c, bx0 - 4, by0, bw + 8, 3, 0x4a4a58);
  R(c, bx0 - 4, by0 + 3, bw + 8, 1, 0x1a1a22);
  // 벽판 아래 받침 (책상 뒤 단)
  R(c, bx0 - 10, oy + KYUL_FOOT - 2, bw + 20, 8, 0x22202c);
  R(c, bx0 - 10, oy + KYUL_FOOT - 2, bw + 20, 1, 0x3a3848);
  R(c, bx0 - 10, oy + KYUL_FOOT + 5, bw + 20, 2, 0x0c0a12);
  // 빛 균열
  for (let i = 0; i < 30; i++) {
    const x = H(i, 11) * ART_W;
    const y = oy + FLOOR_Y0 + 6 + H(i, 12) * (ART_H - oy - FLOOR_Y0 - 10);
    if (Math.abs(x - ox - KYUL_X) < 40 && y < oy + FLOOR_Y0 + 60) continue;
    crack(c, x, y, i * 17 + 3);
  }
  // 산호 (가장자리에 더 많이)
  const corals = [0xe0609a, 0xa868e0, 0x40c8b8, 0xf08ac0, 0x7a60d8];
  for (let i = 0; i < 70; i++) {
    const edge = H(i, 40) < 0.5;
    const x = edge ? (H(i, 41) < 0.5 ? H(i, 42) * (ox + 40) : ox + TRENCH_W - 40 + H(i, 42) * (ART_W - ox - TRENCH_W + 40)) : H(i, 43) * ART_W;
    const y = oy + FLOOR_Y0 + 20 + H(i, 44) * (ART_H - oy - FLOOR_Y0 - 24);
    if (!edge && H(i, 45) > 0.35) continue;
    coral(c, Math.round(x), Math.round(y), corals[Math.floor(H(i, 46) * corals.length)], i, 0.8 + H(i, 47) * 0.6);
  }
  // 벽 아래 산호 줄 (보스 단 양옆)
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const x = ox + KYUL_X + side * (96 + H(i, 60) * 120);
    coral(c, Math.round(x), oy + FLOOR_Y0 - 6 + Math.round(H(i, 61) * 8), corals[i % corals.length], i + 90, 1.1);
  }
  // 가장자리 어둠 (해구 바닥이 판 밖으로 꺼진다)
  const g = c.createRadialGradient(ox + KYUL_X, oy + 200, 120, ox + KYUL_X, oy + 220, ART_W * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(4,2,10,0.7)");
  c.fillStyle = g;
  c.fillRect(0, 0, ART_W, ART_H);
  return cv;
}

// ───────── 보스 ─────────

const HEAD = 0x6a5aa6;
const HEAD_HI = 0x8c7cc8;
const HEAD_LO = 0x463a78;
const HEAD_DK = 0x2e2652;
const GOLD = 0xe8c060;
const GOLD_DK = 0xa07a28;
const SUIT = 0x22264a;
const SUIT_DK = 0x141834;
const TIE = 0xd83a3a;

/** 보스 몸 (머리·안경·입·양복). open = 입을 크게 · ot = 야근 모드(다크서클·처진 눈꺼풀) · rage = 분노(붉은 눈·찡그린 눈썹) */
function bodyArt(open: boolean, ot: boolean, rage: boolean): HTMLCanvasElement {
  const [cv, c] = canvas(BODY_W, BODY_H);
  const cx = BODY_W / 2;
  const hy = KYUL_HEAD.y - (BODY_FOOT - BODY_H);
  // 어깨·양복 (머리 아래로 넓게)
  const sy = 52;
  for (let y = sy; y < BODY_H; y++) {
    const w = Math.min(50, 30 + (y - sy) * 1.5);
    R(c, cx - w, y, w * 2, 1, y < sy + 3 ? mixc(SUIT, 0x3a4070, 0.4) : SUIT);
    P(c, cx - w, y, SUIT_DK);
    P(c, cx + w - 1, y, SUIT_DK);
  }
  // 깃 (어두운 V) · 흰 셔츠 · 빨간 넥타이
  for (let y = sy + 2; y < BODY_H; y++) {
    const k = y - sy - 2;
    const sw = Math.max(0, 8 - Math.floor(k * 0.32));
    R(c, cx - sw - 5, y, 5, 1, SUIT_DK);
    R(c, cx + sw, y, 5, 1, SUIT_DK);
    if (sw > 0) R(c, cx - sw, y, sw * 2, 1, 0xeceaf2);
    if (sw > 0) P(c, cx - sw, y, 0xb8b6c8);
  }
  R(c, cx - 3, sy + 3, 6, 3, 0xa82a2a);
  for (let y = sy + 6; y < BODY_H - 1; y++) {
    const w = y < sy + 9 ? 2 : 3;
    R(c, cx - w, y, w * 2, 1, TIE);
    P(c, cx - w, y, 0xf06060);
  }
  // 양복 단추·주머니 행커치프
  P(c, cx - 12, 76, 0x8a8ab0);
  P(c, cx + 12, 76, 0x8a8ab0);
  R(c, cx + 20, 64, 5, 2, 0xf0f0f8);
  P(c, cx + 21, 63, 0xf0f0f8);
  // 지느러미 팔 (양옆 — 책상 위에 얹는다)
  for (const s2 of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = cx + s2 * (40 + i * 0.8);
      R(c, x - (s2 < 0 ? 4 : 0), 46 + i * 1.3, 5, 3, i % 3 === 0 ? HEAD_HI : HEAD_LO);
    }
  }
  // 머리 (큰 보라 덩어리 — 위는 밝게, 아래는 어둡게, 반점)
  const rx = 44;
  const ry = 24;
  disc(c, cx, hy, rx, ry, (x, y) => {
    const t = (y + ry) / (ry * 2);
    let col = t < 0.22 ? HEAD_HI : t > 0.8 ? HEAD_LO : HEAD;
    if (t > 0.93) col = HEAD_DK;
    const rr = (x / rx) ** 2 + (y / ry) ** 2;
    if (rr > 0.84) col = mixc(col, HEAD_DK, 0.55);
    if (H(x, y, 21) > 0.95) col = mixc(col, 0xb8a8e8, 0.5);
    if (H(x, y, 22) > 0.965) col = mixc(col, HEAD_DK, 0.6);
    return col;
  });
  // 머리 위 지느러미 가시
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const x = cx + i * 8;
    const top = hy - ry + Math.abs(i) * 1.1 - 3;
    for (let k = 0; k < 4; k++) P(c, x + (k % 2), top + k, k < 2 ? HEAD_HI : HEAD_LO);
  }
  // 초롱 줄기 (이마에서 위로 휘어 오른다 — 끝의 불빛은 따로 붙인다)
  for (let k = 0; k < hy - ry - 1; k++) {
    const x = cx + Math.round(Math.sin(k * 0.3) * 1.5);
    P(c, x, hy - ry - k + 1, k > 4 ? 0x8a7ab8 : HEAD_LO);
    P(c, x + 1, hy - ry - k + 1, HEAD_DK);
  }
  // 안경 (금테 둥근 안경 둘 + 가운데 다리)
  const ey = hy - 6;
  for (const s2 of [-1, 1]) {
    const ex = cx + s2 * 15;
    disc(c, ex, ey, 8, 8, rage ? 0x3a0a10 : 0xf4f4d0);
    disc(c, ex, ey, 6, 6, rage ? 0xff3020 : 0xd8e860);
    disc(c, ex, ey, 2, 2, rage ? 0xffd060 : 0x1a1420);
    P(c, ex - 3, ey - 4, 0xffffff);
    P(c, ex - 2, ey - 4, 0xffffff);
    ringPx(c, ex, ey, 7.6, 9.4, GOLD);
    for (let a = 0; a < 5; a++) P(c, ex + Math.round(Math.cos(a * 0.35 + 0.4) * 9), ey + Math.round(Math.sin(a * 0.35 + 0.4) * 9), GOLD_DK);
    // 야근 모드: 눈 밑 다크서클 · 처진 눈꺼풀
    if (ot) {
      for (let k = 0; k < 3; k++) R(c, ex - 7 + k, ey + 9 + k, 14 - k * 2, 1, 0x24143a, 0.95);
      R(c, ex - 6, ey - 6, 12, 4, HEAD_LO);
      R(c, ex - 6, ey - 2, 12, 1, HEAD_DK);
    }
    // 분노: 찡그린 눈썹
    if (rage) for (let k = 0; k < 9; k++) R(c, ex - s2 * 8 + s2 * k, ey - 11 + Math.floor(k * 0.45), 2, 2, HEAD_DK);
  }
  R(c, cx - 6, ey - 1, 12, 2, GOLD);
  R(c, cx - 6, ey + 1, 12, 1, GOLD_DK);
  // 입 (넓은 아귀 입 — 위아래 이빨)
  const my = hy + 6;
  const mw = 34;
  const mh = open ? 13 : 7;
  for (let y = 0; y < mh; y++) {
    const w = Math.round(mw * Math.sqrt(Math.max(0, 1 - ((y - mh / 2) / (mh / 2 + 1)) ** 2)));
    R(c, cx - w, my + y, w * 2, 1, y < 1 ? 0x1a0408 : mixc(0x2a0810, 0x7a1424, y / mh));
  }
  if (open) disc(c, cx, my + mh - 3, 10, 3, 0xc84a6a);
  // 이빨
  for (let x = -mw + 3; x <= mw - 3; x += 3) {
    const w = Math.round(mw * Math.sqrt(Math.max(0, 1 - (x / mw) ** 2)));
    if (w < 3) continue;
    for (let k = 0; k < 3; k++) R(c, cx + x, my + k, k === 2 ? 1 : 2, 1, k ? 0xe8e4dc : 0xffffff);
    const by = my + mh - 1;
    for (let k = 0; k < (open ? 3 : 2); k++) R(c, cx + x + 1, by - k, k === 2 ? 1 : 2, 1, k ? 0xe8e4dc : 0xffffff);
  }
  // 입술 선
  for (let x = -mw; x <= mw; x++) if (Math.abs(x) > mw - 3) P(c, cx + x, my, HEAD_DK);
  // 분노: 얼굴에 붉은 빛
  if (rage) {
    c.globalCompositeOperation = "source-atop";
    R(c, 0, 0, BODY_W, 56, 0xff2020, 0.14);
    c.globalCompositeOperation = "source-over";
  }
  return cv;
}

/** 책상 (모니터·서류 더미·금빛 도장·명패) — 보스 몸 앞에 */
function deskArt(): HTMLCanvasElement {
  const [cv, c] = canvas(DESK_W, DESK_H);
  const top = 13;
  // 왼쪽 모니터 (얼굴 같은 화면 — 빨간 점 둘)
  R(c, 14, 0, 18, 12, 0x8a8a98);
  R(c, 15, 1, 16, 9, 0x24242e);
  R(c, 18, 4, 3, 2, 0xff3a3a);
  R(c, 25, 4, 3, 2, 0xff3a3a);
  R(c, 19, 8, 8, 1, 0x5a5a6a);
  R(c, 21, 12, 4, 1, 0x5a5a68);
  // 서류 더미 (양 끝 · 가운데 조금)
  for (const [x, n] of [[2, 6], [DESK_W - 14, 7], [36, 2]] as const)
    for (let i = 0; i < n; i++) {
      R(c, x + (i % 2), top - 2 - i * 2, 11, 2, i % 3 === 0 ? 0xe6e2d6 : 0xf6f4ec);
      R(c, x + (i % 2), top - 1 - i * 2, 11, 1, 0xb8b4a8);
    }
  // 금빛 도장 + 인주
  R(c, DESK_W - 40, top - 2, 13, 2, 0x2a0a0a);
  R(c, DESK_W - 39, top - 2, 11, 1, 0xa01a1a);
  R(c, DESK_W - 37, top - 8, 7, 6, 0xb81e1e);
  R(c, DESK_W - 36, top - 12, 5, 4, GOLD);
  R(c, DESK_W - 35, top - 13, 3, 1, 0xffe8a0);
  // 책상 (윗면 밝게 · 앞판 · 이음선)
  R(c, 0, top, DESK_W, 3, 0x5a5868);
  R(c, 0, top, DESK_W, 1, 0x7a7888);
  R(c, 2, top + 3, DESK_W - 4, DESK_H - top - 4, 0x2e2c3c);
  for (let x = 26; x < DESK_W - 10; x += 30) R(c, x, top + 5, 1, DESK_H - top - 8, 0x22202e);
  R(c, 2, DESK_H - 2, DESK_W - 4, 2, 0x16141e);
  // 명패 (금빛 판)
  const nx = DESK_W / 2 - 20;
  R(c, nx, top + 5, 40, 10, GOLD_DK);
  R(c, nx + 1, top + 6, 38, 8, GOLD);
  R(c, nx + 1, top + 6, 38, 1, 0xfff0b0);
  text(c, "결재권자", DESK_W / 2, top + 10.5, 8, "#3a2408");
  return cv;
}

// ───────── 기술 그림 ─────────

/** 떨어지는 결재 도장 (옆모습 — 금빛 손잡이·빨간 몸통·도장 면) */
function stampArt(big: boolean): HTMLCanvasElement {
  const k = big ? 2 : 1;
  const w = 16 * k;
  const h = 26 * k;
  const [cv, c] = canvas(w, h);
  const cx = w / 2;
  disc(c, cx, 4 * k, 4 * k, 4 * k, GOLD);
  P(c, cx - 2 * k, 2 * k, 0xfff0b0);
  R(c, cx - 2 * k, 7 * k, 4 * k, 6 * k, GOLD_DK);
  R(c, cx - 6 * k, 13 * k, 12 * k, 9 * k, 0xb81e1e);
  R(c, cx - 6 * k, 13 * k, 2 * k, 9 * k, 0xe04040);
  R(c, cx - 7 * k, 22 * k, 14 * k, 4 * k, 0x5a0a0a);
  R(c, cx - 7 * k, 25 * k, 14 * k, 1 * k, 0xff4a3a);
  return cv;
}

/** 결재 도장 자국 (빨간 원 + 「결재」) */
function sealArt(): HTMLCanvasElement {
  const [cv, c] = canvas(40, 40);
  ringPx(c, 20, 20, 16, 19, 0xe8282a);
  ringPx(c, 20, 20, 13, 14, 0xe8282a, 0.6);
  text(c, "결재", 20, 21, 11, "#e8282a", { bold: true });
  return cv;
}

/** 반려 서류 (흰 종이 + 빨간 「반려」 도장) */
function paperArt(): HTMLCanvasElement {
  const [cv, c] = canvas(12, 14);
  R(c, 0, 0, 12, 14, 0x3a1a1a);
  R(c, 1, 1, 10, 12, 0xfaf6ec);
  R(c, 2, 3, 6, 1, 0xa8a49a);
  R(c, 2, 5, 7, 1, 0xa8a49a);
  ringPx(c, 7, 9, 2, 3.4, 0xe02020);
  P(c, 7, 9, 0xe02020);
  return cv;
}

/** 면담 의자 (사무 의자 — 등받이·바퀴) */
function chairArt(): HTMLCanvasElement {
  const [cv, c] = canvas(18, 22);
  R(c, 3, 0, 12, 10, 0x1e1e2a);
  R(c, 4, 1, 10, 8, 0x3a3a52);
  R(c, 4, 1, 10, 1, 0x5a5a78);
  R(c, 2, 10, 14, 4, 0x2a2a3a);
  R(c, 2, 10, 14, 1, 0x4a4a62);
  R(c, 8, 14, 2, 4, 0x6a6a7a);
  R(c, 3, 18, 12, 1, 0x6a6a7a);
  for (const x of [2, 8, 14]) R(c, x, 19, 2, 2, 0x16161e);
  return cv;
}

/** 「전결」 큰 도장 자국 (둥근 겹테 + 큰 글자 — 바닥 전체에 찍힌다) */
function finalArt(): HTMLCanvasElement {
  const [cv, c] = canvas(128, 128);
  c.strokeStyle = "rgba(236,28,32,1)";
  c.lineWidth = 7;
  c.beginPath();
  c.arc(64, 64, 59, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 2;
  c.beginPath();
  c.arc(64, 64, 50, 0, Math.PI * 2);
  c.stroke();
  // 겹테 사이 작은 결재 칸 점
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    R(c, 64 + Math.cos(a) * 54.5 - 1, 64 + Math.sin(a) * 54.5 - 1, 2, 2, 0xec1c20);
  }
  text(c, "전결", 64, 66, 40, "#ec1c20", { bold: true });
  // 도장 결 (잉크가 덜 묻은 자리)
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 120; i++) R(c, H(i, 1, 33) * 128, H(i, 2, 33) * 128, 1 + H(i, 3) * 3, 1, 0x000000, 0.8);
  c.globalCompositeOperation = "source-over";
  return cv;
}

/** 초록 서류함 (안전 자리) */
function cabArt(): HTMLCanvasElement {
  const [cv, c] = canvas(18, 24);
  R(c, 0, 0, 18, 24, 0x0e2a16);
  R(c, 1, 1, 16, 22, 0x2e9a4a);
  R(c, 1, 1, 16, 2, 0x6ae08a);
  for (const y of [5, 12, 19]) {
    R(c, 2, y - 1, 14, 1, 0x1a6a32);
    R(c, 6, y + 1, 6, 2, 0xd8f0d8);
    R(c, 7, y + 1, 4, 1, 0x8ab89a);
  }
  return cv;
}

/** 둥근 회의 테이블 (위에서 비스듬히 — 나뭇결 · 서류 · 커피) */
function tableArt(): HTMLCanvasElement {
  const [cv, c] = canvas(70, 40);
  disc(c, 35, 22, 33, 16, 0x3a2414);
  disc(c, 35, 20, 32, 15, (x, y) => (H(x, y, 50) > 0.9 ? 0x9a6234 : y < -9 ? 0xb07a44 : (x + 40) % 9 === 0 ? 0x7a4a24 : 0x8a5a2e));
  ringPx(c, 35, 20, 30, 31, 0xc8945a, 0.5);
  for (const [x, y] of [[20, 16], [44, 22], [32, 12]] as const) {
    R(c, x, y, 7, 5, 0xf4f0e4);
    R(c, x + 1, y + 1, 4, 1, 0xa8a49a);
  }
  R(c, 50, 13, 3, 3, 0xf0f0f0);
  P(c, 51, 14, 0x5a3010);
  return cv;
}
function mchairArt(): HTMLCanvasElement {
  const [cv, c] = canvas(10, 11);
  R(c, 1, 0, 8, 6, 0x24243a);
  R(c, 2, 1, 6, 4, 0x4a4a6a);
  R(c, 0, 6, 10, 3, 0x343450);
  R(c, 4, 9, 2, 2, 0x5a5a6a);
  return cv;
}
/** 빨간 잉크 자국 (도장이 찍힌 자리) */
function inkArt(): HTMLCanvasElement {
  const [cv, c] = canvas(40, 26);
  disc(c, 20, 13, 15, 9, 0xb01020, 0.85);
  for (let i = 0; i < 14; i++) {
    const a = H(i, 1, 70) * Math.PI * 2;
    const d = 14 + H(i, 2, 70) * 6;
    disc(c, 20 + Math.cos(a) * d, 13 + Math.sin(a) * d * 0.6, 1 + Math.round(H(i, 3, 70) * 2), 1, 0xc81828, 0.9);
  }
  return cv;
}
function cupArt(): HTMLCanvasElement {
  const [cv, c] = canvas(9, 10);
  R(c, 1, 2, 6, 8, 0xf4f0e8);
  R(c, 1, 2, 6, 1, 0x5a3010);
  R(c, 7, 4, 2, 3, 0xf4f0e8);
  R(c, 2, 5, 4, 2, 0x8a5a2e);
  P(c, 3, 0, 0xc8c8d0, 0.7);
  P(c, 5, 1, 0xc8c8d0, 0.6);
  return cv;
}
function orbArt(): HTMLCanvasElement {
  const [cv, c] = canvas(22, 22);
  disc(c, 11, 11, 10, 10, 0x0a3a44, 0.9);
  disc(c, 11, 11, 8, 8, 0x1a8a9a);
  disc(c, 11, 11, 5, 5, 0x5af0ff);
  R(c, 9, 9, 4, 4, 0xe8ffff);
  ringPx(c, 11, 11, 9, 10.5, 0x0e5a66);
  return cv;
}
function glowArt(): HTMLCanvasElement {
  const [cv, c] = canvas(64, 64);
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return cv;
}
function lampArt(): HTMLCanvasElement {
  const [cv, c] = canvas(14, 14);
  disc(c, 7, 7, 6, 6, 0xffb830);
  disc(c, 7, 7, 4, 4, 0xffe080);
  disc(c, 6, 6, 2, 2, 0xffffff);
  return cv;
}

export function ensureTrenchTextures(scene: Phaser.Scene): void {
  const add = (key: string, make: () => HTMLCanvasElement) => {
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make());
  };
  add(TTX.floor, floorArt);
  add(TTX.body("idle"), () => bodyArt(false, false, false));
  add(TTX.body("open"), () => bodyArt(true, false, false));
  add(TTX.body("ot"), () => bodyArt(false, true, false));
  add(TTX.body("otOpen"), () => bodyArt(true, true, false));
  add(TTX.body("rage"), () => bodyArt(false, false, true));
  add(TTX.body("rageOpen"), () => bodyArt(true, false, true));
  add(TTX.desk, deskArt);
  add(TTX.lamp, lampArt);
  add(TTX.glow, glowArt);
  add(TTX.orb, orbArt);
  add(TTX.paperBit, () => {
    const [cv, c] = canvas(4, 4);
    R(c, 0, 0, 4, 4, 0x8a8698);
    R(c, 0, 0, 4, 1, 0xb0acbe);
    return cv;
  });
  add(TTX.stamp, () => stampArt(false));
  add(TTX.stampBig, () => stampArt(true));
  add(TTX.seal, sealArt);
  add(TTX.paper, paperArt);
  add(TTX.chair, chairArt);
  add(TTX.final, finalArt);
  add(TTX.cab, cabArt);
  add(TTX.table, tableArt);
  add(TTX.mchair, mchairArt);
  add(TTX.ink, inkArt);
  add(TTX.cup, cupArt);
  add(TTX.spark, () => {
    const [cv, c] = canvas(5, 5);
    R(c, 2, 0, 1, 5, 0xffffff);
    R(c, 0, 2, 5, 1, 0xffffff);
    return cv;
  });
}
