// 12/12 부티크 펫·탈것 그림 도구 (시안 ~/Desktop/목요일작업/펫탈것_1212/스크립트/kit.ts 그대로 — 게임 연결을 위해 시트 테 색 line만 더 돌려준다)
// 그림은 글자 지도(petBreeds·selectPets와 같은 방식)로 그린다. '.' = 투명, 글자 = 팔레트 색.
//
// ── 데리고 다니는 펫 (petSheet) — 멍냥 분양소 품종 펫·리본 말티즈와 같은 14장 시트 ──
//   0·1 옆 걷기(오른쪽을 본다 — 왼쪽은 게임이 뒤집는다) · 2 옆 멈춤 · 3 옆 멈춤 깜빡 · 4·5 가끔 하는 동작
//   6·7 앞 걷기 · 8 앞 멈춤 · 9 앞 멈춤 깜빡 · 10·11 뒤 걷기 · 12 뒤 멈춤 · 13 뒤 멈춤 (꼬리 살랑 등)
//   발바닥 = 맨 아랫줄. 칸 = 가장 큰 지도 + 좌우 PAD칸 + 위 PAD칸 (말티즈처럼 2칸 → 테까지 칸 끝 1px 여유). 지도는 가운데·아래 맞춤
//   테 = 진한 색 반투명 220 (petBreeds와 같다)
//   나는 펫(hover > 0)은 발이 땅에 안 닿는 그림 — 게임이 hover px 띄우고 위아래로 1.5px 둥실 (cosmeticFx pet)
//
// ── 타는 펫 (mountSheet) — mountArt 타는 펫과 같은 14장 시트, 높이 22, 너비 24 또는 28 ──
//   0·1 옆 걷기 · 2·3 앞 · 4·5 뒤 · 6·7 앞 덧그림 · 8·9 뒤 덧그림 · 10 옆 서기 · 11 깜빡 · 12·13 동작
//   앞·뒤 지도에서 대문자로 쓴 칸 = 덧그림 (탄 사람 앞에 그리는 머리·목·엉덩이). 몸 그림에는 대·소문자 다 들어간다
//   테 = 225. 발바닥 맨 아랫줄(21). 탄 사람 발바닥 줄 = seat (들어 올림 = 21 - seat)
//
// noLine 글자 = 테를 두른 뒤에 칠한다 (그림자·반짝 — 테가 안 생긴다)

import { Grid, type Color } from "../pixel";
export { Grid };
export type { Color };

export type Ink = Color | readonly [Color, number];
export type Pal = Record<string, Ink>;
export type Art = readonly string[];

export const EYE = 0x2a1e18;
export const BLUSH = 0xf6a0b0;
export const PET_LINE_A = 220;
export const MOUNT_LINE_A = 225;
export const PAD = 2;
export const MOUNT_H = 22;

function ink(pal: Pal, ch: string): Ink | undefined {
  return pal[ch] ?? pal[ch.toLowerCase()];
}
function setInk(g: Grid, x: number, y: number, c: Ink): void {
  if (typeof c === "number") g.set(x, y, c);
  else g.set(x, y, c[0], c[1]);
}

/** 지도 칠하기. which = all | upper(덧그림만) . skip = 이 글자는 건너뜀 . only = 이 글자만 */
export function paint(g: Grid, art: Art, pal: Pal, ox = 0, oy = 0, o: { upperOnly?: boolean; skip?: string; only?: string } = {}): void {
  art.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      if (o.upperOnly && !(ch >= "A" && ch <= "Z")) continue;
      const lo = ch.toLowerCase();
      if (o.skip && (o.skip.includes(ch) || o.skip.includes(lo))) continue;
      if (o.only && !(o.only.includes(ch) || o.only.includes(lo))) continue;
      const c = ink(pal, ch);
      if (c === undefined) throw new Error(`팔레트에 '${ch}' 없음`);
      setInk(g, x + ox, y + oy, c);
    }
  });
}

/** 지도 일부만 바꾼 복사본 ([x, y, 글자]) */
export function edit(art: Art, changes: readonly (readonly [number, number, string])[]): Art {
  const rows = art.map((r) => [...r]);
  for (const [x, y, ch] of changes) {
    if (!rows[y] || x < 0 || x >= rows[y].length) throw new Error(`edit 범위 밖 ${x},${y}`);
    rows[y][x] = ch;
  }
  return rows.map((r) => r.join(""));
}

/** 줄 바꾸기: {줄번호: 새 줄} */
export function rows(art: Art, change: Record<number, string>): Art {
  return art.map((r, y) => (change[y] !== undefined ? change[y] : r));
}

/** 지도를 dx, dy만큼 옮긴다 (빈 칸은 '.') */
export function move(art: Art, dx: number, dy: number): Art {
  const h = art.length;
  const w = art[0].length;
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    let s = "";
    for (let x = 0; x < w; x++) {
      const sy = y - dy;
      const sx = x - dx;
      s += sy >= 0 && sy < h && sx >= 0 && sx < w ? art[sy][sx] : ".";
    }
    out.push(s);
  }
  return out;
}

/** 좌우 대칭 지도: 왼쪽 반쪽 줄들 → 전체 (odd = 가운데 열을 한 번만 — 폭 홀수) */
export function sym(half: Art, odd = false): Art {
  return half.map((r) => r + [...(odd ? r.slice(0, -1) : r)].reverse().join(""));
}

/** 글자 바꾸기 (a→b 짝 목록) */
export function swap(art: Art, pairs: Record<string, string>): Art {
  return art.map((r) => [...r].map((ch) => pairs[ch] ?? ch).join(""));
}

function checkRect(name: string, a: Art): void {
  const w = a[0]?.length ?? 0;
  a.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${name}: ${i}줄 길이 ${r.length} ≠ ${w}\n${a.join("\n")}`);
  });
}

function oneFrame(W: number, H: number, art: Art, pal: Pal, line: Color, lineA: number, noLine: string, o: { upperOnly?: boolean; ox?: number; oy?: number; after?: (g: Grid) => void } = {}): Grid {
  const g = new Grid(W, H);
  const ox = o.ox ?? 0;
  const oy = o.oy ?? 0;
  paint(g, art, pal, ox, oy, { upperOnly: o.upperOnly, skip: noLine });
  g.outline(line, false, lineA);
  if (noLine && !o.upperOnly) paint(g, art, pal, ox, oy, { only: noLine });
  o.after?.(g);
  return g;
}

export type PetPose = { idle: readonly number[]; act: readonly number[]; actMs: number; every: number; lift?: readonly number[] };
export type PetDef = {
  id: string;
  map: "sea" | "camp";
  kind: "pet";
  name: string;
  desc: string;
  price: number;
  hover: number;
  fps: number;
  idleFps: number;
  far: number;
  pose: PetPose;
  w: number;
  h: number;
  frames: 14;
  build: () => Grid;
  /** 테 색 (게임 여백 닫기 artPad) */
  line: Color;
  /** 시안 설명용 한 줄 (그림 특징) */
  look: string;
};

export const PET_DIRS = { down: { walk: [6, 7], rest: [8, 8, 8, 9] }, up: { walk: [10, 11], rest: [12, 12, 12, 13] } } as const;

/** 펫 시트 (14장). side 6 · front 4 · back 4 */
export function petSheet(v: { side: readonly Art[]; front: readonly Art[]; back: readonly Art[] }, pal: Pal, line: Color, noLine = ""): { w: number; h: number; frames: 14; line: Color; build: () => Grid } {
  if (v.side.length !== 6 || v.front.length !== 4 || v.back.length !== 4) throw new Error("petSheet: 옆 6 · 앞 4 · 뒤 4장이어야 해요");
  const all = [...v.side, ...v.front, ...v.back];
  all.forEach((a, i) => checkRect(`펫 지도 ${i}`, a));
  const mw = Math.max(...all.map((a) => a[0].length));
  const mh = Math.max(...all.map((a) => a.length));
  const W = mw + PAD * 2;
  const H = mh + PAD;
  return {
    w: W,
    h: H,
    frames: 14,
    line,
    build: () => {
      const g = new Grid(W * 14, H);
      all.forEach((a, f) => {
        const ox = Math.floor((W - a[0].length) / 2);
        const oy = H - a.length;
        g.draw(oneFrame(W, H, a, pal, line, PET_LINE_A, noLine, { ox, oy }), f * W, 0);
      });
      return g;
    },
  };
}

export type MountDef = {
  id: string;
  map: "sea" | "camp";
  kind: "ride";
  name: string;
  desc: string;
  price: number;
  speed: number;
  /** 탄 사람 발바닥 줄 */
  seat: number;
  /** 옆모습에서 탈것을 앞으로 미는 칸 */
  shift: number;
  /** 발걸음 없이 미끄러지는 것 (탄 사람 출렁 없음 — 잉어처럼) */
  glide: boolean;
  fps: number;
  idleFps: number;
  far: number;
  pose: PetPose;
  w: number;
  h: number;
  frames: 14;
  build: () => Grid;
  /** 테 색 (게임 여백 닫기 artPad) */
  line: Color;
  look: string;
  flagship?: boolean;
  /** 옆모습 덧그림 프레임 번호 (있으면) */
  sideOver?: number;
};

/** 타는 펫 시트 (14장). 지도는 모두 w × 22 */
/** sideOver = 옆모습에서 탄 사람 앞에 덧그리는 한 장 (루돌프 썰매 옆판과 같은 기존 규칙 mountSideOver — 프레임 14, 걸음 두 장 공통) */
export function mountSheet(v: { side: readonly [Art, Art]; front: readonly [Art, Art]; back: readonly [Art, Art]; rest: readonly [Art, Art, Art, Art]; sideOver?: Art }, pal: Pal, line: Color, noLine = ""): { w: number; h: number; frames: 14; line: Color; build: () => Grid; sideOver?: number } {
  const all = [...v.side, ...v.front, ...v.back, ...v.rest, ...(v.sideOver ? [v.sideOver] : [])];
  all.forEach((a, i) => checkRect(`탈것 지도 ${i}`, a));
  const W = v.side[0][0].length;
  all.forEach((a, i) => {
    if (a.length !== MOUNT_H || a[0].length !== W) throw new Error(`탈것 지도 ${i}: ${a[0].length}×${a.length} (≠ ${W}×22)`);
  });
  const n = v.sideOver ? 15 : 14;
  return {
    w: W,
    h: MOUNT_H,
    frames: n as 14,
    line,
    ...(v.sideOver ? { sideOver: 14 } : {}),
    build: () => {
      const g = new Grid(W * n, MOUNT_H);
      const put = (i: number, a: Art, upper = false) => g.draw(oneFrame(W, MOUNT_H, a, pal, line, MOUNT_LINE_A, noLine, { upperOnly: upper }), i * W, 0);
      for (let f = 0; f < 2; f++) {
        put(f, v.side[f]);
        put(2 + f, v.front[f]);
        put(4 + f, v.back[f]);
        put(6 + f, v.front[f], true);
        put(8 + f, v.back[f], true);
      }
      v.rest.forEach((a, i) => put(10 + i, a));
      if (v.sideOver) put(14, v.sideOver);
      return g;
    },
  };
}
