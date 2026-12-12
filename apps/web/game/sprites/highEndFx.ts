import type { FxArtId, FxCmd, FxInput } from "./cosmeticFx";
import { auraFloorY } from "./auraFit";
import { Grid, type Color } from "./pixel";

// 12/12 하이엔드 오라 10 · 발자국 4 (마리나·트레일 부티크 — protocol items.ts hs_aura_*·hs_feet_*·hc_aura_*·hc_feet_*).
// 시안 ~/Desktop/목요일작업/하이엔드코디_1212/오라·효과/v3/스크립트/fx3.ts를 그대로 옮겼다 (운영자 12/12 「몸에 맞게 컴팩트하게」 · 「발자국이 방향을 따라가게」).
//  ① 크기: 가로 = 몸 반너비(HE_HALF_W — 몸 23종마다) + 4px 안 · 발밑 고리는 발 아래 3px 안 · 솟는 입자는 머리 위 6~8px에서 사라진다.
//     머리 위 오라(오로라·별자리)는 띠 7~8줄 → 이름표를 8px 올린다 (HE_LABEL_UP).
//  ② 앞뒤: 고리는 뒤쪽 반 = 몸 뒤 · 앞쪽 반 = 몸 앞. 도는 알갱이는 궤도상 뒤(z<0)면 몸 뒤 층(어둡게), 앞이면 몸 앞 — 몸을 뚫고 지나가지 않는다 (highEndFx.test 깊이 검사).
//  ③ 발자국: 8방향 (걷는 쪽으로 발 모양이 돌고, 왼발·오른발이 진행 방향 양옆으로 번갈아) · 물결·가루·흙은 뒤로 흩어진다 · 달리면 간격을 속도만큼 넓힌다.
//  성능: 이미지 명령만, 한 사람 한 프레임 24개 이하.
// 그림 id는 cosmeticFx FX_ART에 「he」를 붙여 들어간다 (HE_FX_ART). 움직임은 CosmeticFxSim이 하나씩 가진 HighEndFxSim이 그린다 (발자국은 지나온 자리를 기억한다).

type Cmd = {
  art: string; frame: number; x: number; y: number; ox?: number; oy?: number; alpha?: number; sx?: number; sy?: number;
  layer: "ground" | "body" | "light"; depth?: number; add?: boolean; tint?: number; dim?: number;
  /** 검사용: 같은 입자를 프레임끼리 잇는 이름 · 궤도상 앞뒤 (-1 뒤 … 1 앞) · 종류 */
  pid?: string; z?: number; kind?: "ringB" | "ringF" | "halo" | "orbit" | "head";
};
type Art = { w: number; h: number; frames: number; build: () => Grid };
const TAU = Math.PI * 2;
function frames(w: number, h: number, n: number, draw: (g: Grid, f: number) => void): () => Grid {
  return () => {
    const g = new Grid(w * n, h);
    for (let f = 0; f < n; f++) {
      const one = new Grid(w, h);
      draw(one, f);
      g.draw(one, f * w, 0);
    }
    return g;
  };
}
const h01 = (k: number, s: number) => {
  const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const lerpC = (a: Color, b: Color, t: number): Color => {
  t = Math.max(0, Math.min(1, t));
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
/** 색 고리 (0..1 → 색, 끝이 처음으로 이어진다) */
const cyc = (cols: readonly Color[], p: number): Color => {
  p = ((p % 1) + 1) % 1;
  const k = p * cols.length;
  const i = Math.floor(k);
  return lerpC(cols[i % cols.length], cols[(i + 1) % cols.length], k - i);
};
function setMax(g: Grid, x: number, y: number, c: Color, a: number): void {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const v = g.get(x, y);
  if ((v & 255) > a) return;
  g.set(x, y, c, Math.max(0, Math.min(255, Math.round(a))));
}
/**
 * 12/12 도트 깨짐: 가운데 c(정수 = 한 칸의 가운데 · .5 = 두 칸 사이)에서 d만큼 떨어진 칸. 양쪽이 칸 단위로 똑같이 떨어진다.
 * (옛 Math.round(c + d)는 .5를 늘 오른쪽·아래로 올려 고리 왼끝·오른끝 모양이 달랐고, 바깥 그림자 선이 오른쪽에서만 고리 선에 덮였다)
 * 두 칸 사이 가운데면 반지름 r인 고리가 딱 2r칸 (끝 칸 = 가운데에서 r - 0.5)
 */
const snap = (c: number, d: number): number => {
  const a = Math.abs(d);
  const k = c % 1 !== 0 ? Math.max(0.5, Math.round(a) - 0.5) : Math.round(a);
  return d < 0 ? c - k : c + k;
};
/** 타원 둘레 점 찍기: fn(p = 0..1 둘레 위치, s = sin 각, c = cos 각) — 사분원 하나를 재서 네 쪽으로 뒤집어 찍는다 (좌우·위아래 칸이 늘 대칭) */
function plotEll(g: Grid, cx: number, cy: number, rx: number, ry: number, fn: (p: number, s: number, c: number) => readonly [Color, number] | null): void {
  const q = Math.ceil((rx + ry) * 1.5);
  for (let i = 0; i <= q; i++) {
    const a0 = (i / q) * (Math.PI / 2);
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    for (const [mx, my] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      const c = c0 * mx, s = s0 * my;
      const a = Math.atan2(s, c);
      const r = fn((a < 0 ? a + TAU : a) / TAU, s, c);
      if (r) g.set(snap(cx, c * rx), snap(cy, s * ry), r[0], r[1]);
    }
  }
}
function fillEll(g: Grid, cx: number, cy: number, rx: number, ry: number, fn: (d: number, x: number, y: number) => readonly [Color, number] | null): void {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d > 1) continue;
      const r = fn(d, x, y);
      if (r) setMax(g, x, y, r[0], r[1]);
    }
}

// ═════════ 그림 ═════════
const ART: Record<string, Art> = {};
/** 고리 그림을 가운데 줄(cy)에서 잘라 뒤쪽 반(id+B: 0..cy-1행)·앞쪽 반(id+F: cy..h-1행)으로 등록한다 */
function halves(id: string, w: number, h: number, n: number, cy: number, draw: (g: Grid, f: number) => void): void {
  const full = frames(w, h, n, draw);
  let cache: Grid | null = null;
  const get = () => (cache ??= full());
  const crop = (y0: number, y1: number) => () => {
    const src = get();
    const g = new Grid(w * n, y1 - y0);
    for (let y = y0; y < y1; y++) for (let x = 0; x < w * n; x++) {
      const v = src.get(x, y);
      if (v & 255) g.set(x, y - y0, v >>> 8, v & 255);
    }
    return g;
  };
  ART[id + "B"] = { w, h: cy, frames: n, build: crop(0, cy) };
  ART[id + "F"] = { w, h: h - cy, frames: n, build: crop(cy, h) };
}
/** 작은 반짝 5×5 (3장) pal = [심, 안, 밖] · 색 여러 벌이면 벌마다 3장 */
function spark5(id: string, pals: readonly (readonly [Color, Color, Color])[]): void {
  ART[id] = { w: 5, h: 5, frames: 3 * pals.length, build: frames(5, 5, 3 * pals.length, (g, fr) => {
    const pal = pals[Math.floor(fr / 3)], f = fr % 3;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(2 + dx, 2 + dy, pal[1], f === 0 ? 170 : 240);
    if (f === 2) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) g.set(2 + dx, 2 + dy, pal[2], 200);
    if (f >= 1) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) g.set(2 + dx, 2 + dy, pal[2], f === 2 ? 110 : 80);
    g.set(2, 2, pal[0], 255);
  }) };
}
/** 빛 알갱이 3×3 (흰 심 + 색 팔) 색마다 한 장 */
function dot3(id: string, cols: readonly Color[], core: Color = 0xffffff): void {
  ART[id] = { w: 3, h: 3, frames: cols.length, build: frames(3, 3, cols.length, (g, f) => {
    for (const [x, y] of [[1, 0], [0, 1], [2, 1], [1, 2]] as const) g.set(x, y, cols[f], 235);
    g.set(1, 1, core, 255);
  }) };
}

// ═════════ 공용 ═════════
/** 발밑 고리 크기 (가로 반지름) — 몸 반너비 + 3 → 9~14 중 하나로 굽는다. 세로 반지름은 3 (고리 앞 끝 = 발 아래 2~3px) */
const RXS = [9, 10, 11, 12, 13, 14] as const;
const RY = 3;
const ringRx = (hw: number) => Math.max(9, Math.min(14, Math.round(hw + 3)));
/** 크기별 고리 한 벌: id+rx+B / id+rx+F (가운데 줄 = 5) */
function ringFam(id: string, n: number, draw: (g: Grid, f: number, cx: number, cy: number, rx: number) => void): void {
  for (const rx of RXS) halves(`${id}${rx}`, 2 * rx + 6, 11, n, 5, (g, f) => draw(g, f, rx + 2.5, 5, rx));
}
/** 고리 공통 그림: 바깥 그림자 선 + 두 줄 (색 함수) */
function ring2(g: Grid, cx: number, cy: number, rx: number, shadow: Color, col: (p: number, k: number) => readonly [Color, number] | null): void {
  plotEll(g, cx, cy, rx + 0.9, RY + 0.8, () => [shadow, 200]);
  plotEll(g, cx, cy, rx, RY, (p) => col(p, 0));
  plotEll(g, cx, cy, rx - 1, RY - 0.6, (p) => col(p, 1));
}
ART.glow = { w: 7, h: 7, frames: 1, build: frames(7, 7, 1, (g) => fillEll(g, 3, 3, 3.6, 3.6, (d) => [0xffffff, 200 * (1 - d) ** 1.4])) };
/**
 * 12/12 도트 깨짐: 몸 크기에 맞춰 늘이던 그림(낮 빛 · 밤 후광 · 노을 부채·원판 · 프리즘)을 몸 크기(반너비 hw · 키 H)마다 따로 굽는다.
 * 늘이면 칸이 1.1~1.3배로 들쭉날쭉 겹쳐 얇은 테·빛살 가장자리가 계단처럼 깨졌다. 가로는 짝수 칸 → 발 x(몸 그림 가운데)에 딱 맞는다.
 * 그림은 처음 쓸 때 한 번만 굽는다 (몸 23종이 쓰는 것만 실제로 생긴다)
 */
const SZ_HW = [5, 11] as const;
const SZ_H = [8, 40] as const;
function sizedFam(id: string, n: number, size: (hw: number, H: number) => readonly [number, number], draw: (g: Grid, f: number, w: number, h: number, hw: number, H: number) => void): void {
  for (let hw = SZ_HW[0]; hw <= SZ_HW[1]; hw++)
    for (let H = SZ_H[0]; H <= SZ_H[1]; H++) {
      const [w, h] = size(hw, H);
      ART[`${id}${hw}_${H}`] = { w, h, frames: n, build: frames(w, h, n, (g, f) => draw(g, f, w, h, hw, H)) };
    }
}
/** 몸 크기별 그림 이름 */
const sized = (id: string, hw: number, H: number) => `${id}${Math.max(SZ_HW[0], Math.min(SZ_HW[1], Math.round(hw)))}_${Math.max(SZ_H[0], Math.min(SZ_H[1], Math.round(H)))}`;
/** 몸 뒤 낮 오라 빛: 가로 = 몸 반너비 + 3 양쪽 · 세로 = 키 + 8 */
sizedFam("softS", 1, (hw, H) => [2 * (hw + 3), H + 8], (g, _f, w, h) => fillEll(g, w / 2 - 0.5, h / 2 - 0.5, w / 2, h / 2, (d) => [0xffffff, 170 * (1 - d) ** 1.1]));
/** 밤 후광: 구멍(반너비 hw+1 · 반높이 키/2+2, 작아도 10.5) 둘레만 빛나는 얇은 테 */
sizedFam("haloS", 1, (hw, H) => {
  const ky = Math.max(0.62, (H / 2 + 2) / 17);
  return [2 * Math.round((15 * (hw + 1)) / 9), 2 * Math.round(23 * ky)];
}, (g, _f, w, h, hw, H) => {
  const HX = hw + 1, HY = 17 * Math.max(0.62, (H / 2 + 2) / 17);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
    const q = (Math.abs(dx) / HX) ** 4 + (Math.abs(dy) / HY) ** 4;
    if (q < 1.1) continue;
    const ramp = Math.min(1, ((q - 1.1) / 4) ** 0.6);
    const o = (dx / (w / 2)) ** 2 + (dy / (h / 2)) ** 2;
    if (o >= 1) continue;
    g.set(x, y, 0xffffff, Math.round(150 * ramp * (1 - o) ** 1.2));
  }
});
/** 부채꼴 빛살 (노을 부채 · 프리즘): 가로 = 반너비 + 4 양쪽 · 세로 = 키/2 + 8, 아래 가운데에서 위로 퍼진다 */
const fanSize = (hw: number, H: number) => [2 * hw + 8, Math.round(H / 2 + 8)] as const;
function fanPx(w: number, h: number, x: number, y: number): readonly [number, number, number] | null {
  const dx = (x + 0.5 - w / 2) / (w / 2), dy = (h - 1 - y) / (h - 1);
  const r = Math.hypot(dx, dy);
  if (r < 0.25 || r > 1 || dy < 0) return null;
  return [dx, dy, r];
}
sizedFam("fanS", 6, fanSize, (g, f, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fanPx(w, h, x, y);
    if (!v) continue;
    const [dx, dy, r] = v;
    const th = Math.atan2(dx, dy) / Math.PI + f / 54;
    const k = ((th * 9) % 1 + 1) % 1;
    if (k > 0.42) continue;
    g.set(x, y, 0xffffff, 230 * Math.min(1, (0.42 - k) / 0.1) * Math.min(1, (r - 0.25) / 0.15) * (1 - r) ** 0.6);
  }
});
/** 번쩍 고리 (흰, tint로 물들임) — 터질 때 발에서 머리로 훑고 올라가거나 제자리에서 번쩍 */
ringFam("flash", 1, (g, _f, cx, cy, rx) => { plotEll(g, cx, cy, rx, RY, () => [0xffffff, 255]); plotEll(g, cx, cy, rx - 1, RY - 0.6, () => [0xffffff, 140]); });
/** 빛기둥 2×20 (아래 진하고 위로 사라진다) */
ART.beam = { w: 2, h: 20, frames: 1, build: frames(2, 20, 1, (g) => { for (let y = 0; y < 20; y++) { const a = (y / 19) ** 1.3; g.set(0, y, 0xffffff, 250 * a); g.set(1, y, 0xffffff, 150 * a); } }) };
dot3("pW", [0xffffff, 0xfff4c0, 0xd8f8ff]);
ART.px1 = { w: 1, h: 2, frames: 1, build: frames(1, 2, 1, (g) => { g.set(0, 0, 0xffffff, 255); g.set(0, 1, 0xffffff, 150); }) };

// ═════════ 아이템별 그림 ═════════
const SS = [0xffe14a, 0xffa03a, 0xff5a5a, 0xe8448a, 0xa04ad8] as const;
ringFam("ssRing", 8, (g, f, cx, cy, rx) => ring2(g, cx, cy, rx, 0x8a2a5a, (p, k) => { const q = (p + f / 8) % 1; return q > 0.9 && k === 0 ? [0xffffff, 255] : [cyc(SS, q * 2 + k * 0.15), 255]; }));
dot3("ssDot", [0xffe14a, 0xffa03a, 0xff5a5a, 0xe8448a], 0xffffff);
spark5("ssSpk", [[0xffffff, 0xffe680, 0xff9a3a], [0xffffff, 0xffa0c0, 0xe8448a]]);

/** 노을 원판: 가로 = 반너비 + 4 양쪽 · 세로 = 키 + 4 */
sizedFam("ssDiscS", 2, (hw, H) => [2 * hw + 8, H + 4], (g, f, w, h) => fillEll(g, w / 2 - 0.5, h / 2 - 0.5, w / 2, h / 2, (d, _x, y) => {
  if (d < 0.5) return null;
  const t = y / (h - 1);
  const c = t < 0.45 ? lerpC(SS[0], SS[1], t / 0.45) : lerpC(SS[1], SS[3], (t - 0.45) / 0.55);
  if (d < 0.6) return [f ? 0xffffff : 0xfff6c8, 245];
  return [c, 235 * Math.min(1, (1 - d) * 2.4)];
}));

const BL = [0x2ae8ff, 0x3affa8, 0x4a8aff, 0xc0a0ff] as const;
for (const rx of RXS) ART[`blPool${rx}`] = { w: 2 * rx + 4, h: 9, frames: 4, build: frames(2 * rx + 4, 9, 4, (g, f) => fillEll(g, rx + 1.5, 4, rx + 0.5, RY + 0.5, (d) => {
  const band = (Math.sqrt(d) * 3 - f / 4 + 4) % 1;
  return band < 0.25 ? [0xb0fcff, 190] : [0x2ab8d8, 120 + 50 * (1 - d)];
})) };
ringFam("blRim", 4, (g, f, cx, cy, rx) => ring2(g, cx, cy, rx, 0x1a4aa8, (p, k) => {
  const i = Math.floor(p * 26);
  if (k === 1) return (i + f * 2) % 5 === 0 ? [BL[(i >> 1) % 3], 255] : null;
  return [(i + f) % 4 === 0 ? 0xffffff : 0x4af0ff, 255];
}));
dot3("plank", BL, 0xffffff);

const GL = [[0x5ae0c0, 0xa8fff0, 0x1a8a70], [0x6ab8ff, 0xc8e4ff, 0x2a5ab0], [0xffb84a, 0xffe2a0, 0xb06a10], [0xe8f6ff, 0xffffff, 0x8aa8c0], [0xff8ab8, 0xffd0e4, 0xb03a70]] as const;
/** 시글라스 조각 3×3 (5색 × 2장: 구르며 빛이 스친다) */
ART.shard = { w: 3, h: 3, frames: 10, build: frames(3, 3, 10, (g, fr) => {
  const [base, hi, lo] = GL[fr >> 1], lit = fr & 1;
  const sh = lit ? [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]] : [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2]];
  for (const [x, y] of sh) g.set(x, y, (x + y) % 3 === 0 ? lo : base, 240);
  g.set(1, 1, lit ? 0xffffff : hi, 255);
}) };
ringFam("sgRing", 4, (g, f, cx, cy, rx) => ring2(g, cx, cy, rx, 0x1a7a98, (p, k) => {
  const w = Math.sin(p * TAU * 6 + f * 1.57 + k);
  return k === 1 ? (w > 0.3 ? [0xa8f8ff, 230] : null) : [w > 0.55 ? 0xffffff : w > -0.2 ? 0x7af0ff : 0x3ac0e0, 255];
}));
const RAIN = [0xff5a5a, 0xffa03a, 0xffe14a, 0x6aef6a, 0x4ac8ff, 0x6a7aff, 0xc06aff] as const;
sizedFam("prismS", 2, fanSize, (g, f, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fanPx(w, h, x, y);
    if (!v) continue;
    const [dx, dy, r] = v;
    const th = (Math.atan2(dx, dy) / Math.PI + 1) / 2 + f / 28;
    const k = th * 14, i = Math.floor(k);
    if (k - i > 0.45) continue;
    g.set(x, y, RAIN[i % 7], 235 * Math.min(1, (r - 0.25) / 0.12) * (1 - r) ** 0.5);
  }
});
spark5("sgSpk", [[0xffffff, 0xe0fff8, 0x4ab8ff]]);

const IR = [0xff6ab0, 0x9a6aff, 0x3ac0e8, 0x5ae0a0, 0xffb040] as const;
/** 비눗방울 3크기(지름 3·5·7) × 2장 + 터짐 */
ART.bub = { w: 7, h: 7, frames: 7, build: frames(7, 7, 7, (g, fr) => {
  if (fr === 6) { for (const [x, y, i] of [[0, 3, 0], [6, 3, 1], [3, 0, 2], [3, 6, 3], [1, 1, 4], [5, 5, 0], [5, 1, 1], [1, 5, 2]] as const) g.set(x, y, IR[i], 230); g.set(3, 3, 0xffffff, 220); return; }
  const r = [1.2, 2.1, 3.0][fr >> 1] + (fr & 1 ? 0.25 : 0);
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const d = Math.hypot(x - 3, y - 3);
    if (d > r + 0.5) continue;
    if (d > r - 0.7) g.set(x, y, cyc(IR, Math.atan2(y - 3, x - 3) / TAU + 0.5 + (fr & 1) * 0.1), 250);
    else if ((x + y) % 2 === 0 && r > 2) g.set(x, y, 0xf4fbff, 22);
  }
  g.set(r > 2 ? 2 : 3, r > 2 ? 2 : 3, 0xffffff, 255);
}) };
ART.pearl = { w: 3, h: 3, frames: 2, build: frames(3, 3, 2, (g, f) => {
  for (const [x, y] of [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] as const) g.set(x, y, x + y < 2 ? 0xffffff : f ? 0xffc8e4 : 0xd8e4ff, 250);
  g.set(2, 2, 0xa08098, 200); g.set(1, 1, 0xffffff, 255);
}) };
ringFam("prRing", 4, (g, f, cx, cy, rx) => {
  plotEll(g, cx, cy, rx + 0.9, RY + 0.8, () => [0x9a6a3a, 170]);
  plotEll(g, cx, cy, rx, RY, () => [0xd8a050, 240]);
  const n = Math.round(rx * 1.4);
  for (let i = 0; i < n; i++) {
    const a = (i / n + f / (4 * n)) * TAU;
    const x = snap(cx, Math.cos(a) * (rx - 0.6)), y = snap(cy, Math.sin(a) * RY);
    g.set(x, y, i % 3 === 0 ? 0xffc8e4 : 0xffffff, 255); setMax(g, x + (Math.cos(a) > 0 ? -1 : 1), y, 0xa07890, 230); setMax(g, x, y - 1, 0xffffff, 230);
  }
});
/** 큰 방울을 크기(지름 6~11칸)마다 따로 굽는다 (늘이고 줄이면 무지개 테가 끊겼다) — 장 = (지름 - 6) × 3 + 일렁임 */
ART.giantS = { w: 11, h: 11, frames: 18, build: frames(11, 11, 18, (g, fr) => {
  const D = 6 + Math.floor(fr / 3), f = fr % 3, k = D / 11;
  const c = 5;
  const r = (4.4 + f * 0.4) * k;
  for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
    const d = Math.hypot(x - c, y - c);
    if (d > r + 0.5) continue;
    if (d > r - 1) g.set(x, y, cyc(IR, Math.atan2(y - c, x - c) / TAU + f * 0.12), 250);
    else if ((x + y) % 2 === 0) g.set(x, y, cyc(IR, (x + y) / 22 + f * 0.2), 30);
  }
  const hx = c - Math.max(1, Math.round(2 * k));
  for (const [x, y] of [[hx, hx], [hx + 1, hx], [hx, hx + 1]] as const) g.set(x, y, 0xffffff, 255);
}) };
dot3("drop", [0xffc8e4, 0xc8b0ff, 0xa8f0ff, 0xffffff]);

const NE = [0x30f0ff, 0x9a4aff, 0xff3ad8, 0x9a4aff] as const;
ringFam("neMain", 8, (g, f, cx, cy, rx) => ring2(g, cx, cy, rx, 0x3a0a7a, (p, k) => {
  const q = (p + f / 8) % 1;
  if (q > 0.88 && k === 0) return [lerpC(cyc(NE, q), 0xffffff, (q - 0.88) / 0.12), 255];
  return [cyc(NE, q * 2 + k * 0.25), 255];
}));
ringFam("neIn", 8, (g, f, cx, cy, rx) => plotEll(g, cx, cy, rx - 2.5, RY - 1.2, (p) => { const q = (p - f / 16 + 1) % 1; return Math.floor(q * 12) % 2 ? [0xff4ad8, 250] : [0x30f0ff, 170]; }));
dot3("neDot", [0x30f0ff, 0xff3ad8, 0xb07aff, 0x9affff]);

const AU = [0x2af08a, 0x2ad8c8, 0x8a7aff, 0xff6ad0] as const;
/** 오로라 띠 (가로 = 몸 폭 + 8, 세로 8줄) 몸 반너비 6~11별 */
const BW = (hw: number) => Math.max(6, Math.min(11, Math.round(hw)));
for (let hw = 6; hw <= 11; hw++) {
  const w = 2 * hw + 8;
  ART[`auBand${hw}`] = { w, h: 8, frames: 6, build: frames(w, 8, 6, (g, f) => {
    for (let x = 0; x < w; x++) {
      const top = Math.round(1 + Math.sin(x / 3.2 + f * 1.05) * 1.1 + Math.sin(x / 1.7 - f * 1.05) * 0.4);
      const len = 5 + Math.round(Math.sin(x / 2.4 + f * 1.05) * 1.2);
      const edgeF = Math.min(1, Math.min(x + 1, w - x) / 3);
      for (let k = 0; k < len; k++) {
        const y = top + k;
        if (y < 0 || y >= 8) continue;
        const c = cyc([AU[3], AU[2], AU[1], AU[0]], (k / Math.max(1, len - 1)) * 0.75);
        g.set(x, y, k === len - 1 ? 0xc8ffe0 : c, 250 * edgeF * ((x + f) % 3 === 0 ? 1 : 0.75) * (k === 0 ? 0.55 : 1));
      }
    }
  }) };
}
ringFam("auRing", 8, (g, f, cx, cy, rx) => ring2(g, cx, cy, rx, 0x0a5a5a, (p, k) => [cyc(AU, p * 2 + f / 8 + k * 0.2), 250]));
dot3("auDot", [0x2af08a, 0x8a7aff, 0xff6ad0, 0x2ad8c8]);
spark5("auStar", [[0xffffff, 0xc8ffe8, 0x5af0a0], [0xffffff, 0xe0d0ff, 0xa87aff]]);
ART.comet = { w: 9, h: 4, frames: 1, build: frames(9, 4, 1, (g) => { for (let i = 0; i < 9; i++) g.set(8 - i, Math.round(i * 0.38), i < 2 ? 0xffffff : lerpC(0xd8fff0, 0x5af0a0, i / 9), 255 * (1 - i / 10)); }) };

const FI = { deep: 0x8a2a10, red: 0xe83a1a, org: 0xff7a2a, amb: 0xffb03a, yel: 0xffe06a, hot: 0xfff8d0 };
ringFam("fiRing", 4, (g, f, cx, cy, rx) => ring2(g, cx, cy, rx, FI.deep, (p, k) => {
  const i = Math.floor(p * 26);
  return k === 0 ? [(i + f) % 3 === 0 ? FI.yel : FI.org, 255] : [(i + f * 2) % 4 === 0 ? FI.hot : FI.amb, 220];
}));
/** 작은 불 혀 3×6 (4장 일렁) */
ART.flame = { w: 3, h: 6, frames: 4, build: frames(3, 6, 4, (g, f) => {
  const S = [["..Y", ".YO", "YHO", "OHO", "ROR", ".R."], [".Y.", ".Y.", "OHO", "OHO", "ROR", ".R."], ["Y..", "OY.", "OHY", "OHO", "ROR", ".R."], [".Y.", "OYO", "OHO", "OHO", "RHR", ".R."]][f];
  S.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") g.set(x, y, ch === "Y" ? FI.yel : ch === "O" ? FI.org : ch === "H" ? FI.hot : FI.red, 250); }));
}) };
ART.ember = { w: 3, h: 3, frames: 3, build: frames(3, 3, 3, (g, f) => {
  g.set(1, 1, [0xffffff, FI.yel, FI.org][f], 255);
  for (const [x, y] of [[1, 0], [1, 2], [0, 1], [2, 1]] as const) g.set(x, y, f === 2 ? FI.red : FI.amb, f === 2 ? 170 : 230);
}) };
spark5("fiSpk", [[0xffffff, FI.yel, FI.org]]);

for (let hw = 6; hw <= 11; hw++) {
  const w = 2 * hw + 8;
  const P = [[1, 5], [Math.round(w * 0.24), 2], [Math.round(w * 0.45), 4], [Math.round(w * 0.66), 1], [w - 3, 4]] as const;
  ART[`cst${hw}`] = { w, h: 8, frames: 6, build: frames(w, 8, 6, (g, f) => {
    const done = f === 5;
    const line = (a: readonly number[], b: readonly number[]) => {
      const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      for (let i = 1; i < n; i++) g.set(Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), done ? 0xffe890 : 0x9ab8ff, done ? 245 : 210);
    };
    for (let k = 0; k < Math.min(f, 4); k++) line(P[k], P[k + 1]);
    P.forEach(([x, y], i) => {
      const on = i <= f;
      g.set(x, y, on ? 0xffffff : 0x8aa0e8, on ? 255 : 180);
      if (on) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(x + dx, y + dy, done ? 0xffd860 : 0xc8d8ff, 230);
    });
  }) };
}
ringFam("stRing", 8, (g, f, cx, cy, rx) => {
  plotEll(g, cx, cy, rx + 0.9, RY + 0.8, () => [0x1a2068, 210]);
  plotEll(g, cx, cy, rx, RY, () => [0x5a6ad8, 250]);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10 + f / 80) * TAU;
    g.set(snap(cx, Math.cos(a) * rx), snap(cy, Math.sin(a) * RY), i % 3 === 0 ? 0xffe070 : 0xffffff, 255);
  }
  plotEll(g, cx, cy, rx - 1.2, RY - 0.7, (p) => (Math.floor(p * 30) % 2 ? [0xd8e0ff, 190] : null));
});
dot3("stDot", [0xffffff, 0xfff0a0, 0xb8c8ff]);
spark5("stTw", [[0xffffff, 0xc8d8ff, 0x6a8aff], [0xffffff, 0xfff0a0, 0xffb040]]);

const LAN = [[0xffd890, 0xd88a30], [0xff8a6a, 0xc04a2a], [0xa8d0ff, 0x4a7ac8], [0xffa8d0, 0xc8508a]] as const;
/** 꼬마 종이 랜턴 3×4 (4색 × 2장: 불꽃 깜빡) */
ART.lantern = { w: 3, h: 4, frames: 8, build: frames(3, 4, 8, (g, fr) => {
  const [base, lo] = LAN[fr >> 1], fl = fr & 1;
  g.set(1, 0, 0xb07a28, 250);
  for (const [x, y] of [[0, 1], [2, 1], [0, 2], [2, 2]] as const) g.set(x, y, x === 2 ? lo : base, 250);
  g.set(1, 1, fl ? 0xffffff : 0xfff0c0, 255); g.set(1, 2, fl ? 0xfff0a0 : base, 255);
  g.set(1, 3, 0xffb040, fl ? 240 : 170);
}) };
ringFam("lnRing", 4, (g, f, cx, cy, rx) => {
  plotEll(g, cx, cy, rx, RY, () => [0x4a3a2a, 190]);
  const n = Math.round(rx * 1.3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const x = snap(cx, Math.cos(a) * rx), y = snap(cy, Math.sin(a) * RY);
    const c = [0xffd060, 0xff7a5a, 0x8ad0ff, 0xff9ad0][i % 4];
    const lit = (i + f) % 4 !== 0;
    g.set(x, y, lit ? 0xffffff : c, 255); setMax(g, x, y + 1, c, lit ? 250 : 150);
  }
});
dot3("lnSpk", [0xffe090, 0xffb060, 0xfff6d0]);

/**
 * 12/12 바늘 8방향 (운영자 「컴퍼스 링 도트가 살짝 깨진다」): 각도로 돌려 반올림하던 점 열 개 → 방향마다 칸 단위 선으로 미리 그린다.
 * 가운데(두 칸 사이)에서 양쪽이 대칭 · 칸을 한 칸씩 이어 끊기거나 겹치지 않는다 · 남북(세로)은 두 칸 굵기 (가운데가 두 칸 사이라서)
 */
function needle(g: Grid, f: number, cx: number, cy: number, rx: number): void {
  const na = (f / 8) * TAU - Math.PI / 2;
  const ex = Math.cos(na) * rx * 0.5, ey = Math.sin(na) * 1.6;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(ex), Math.abs(ey))));
  const tail = Math.round(n * 0.8);
  const cols = Math.abs(ex) < 0.3 ? [cx - 0.5, cx + 0.5] : null;
  for (let i = -tail; i <= n; i++) {
    if (!i) continue;
    const u = i / n;
    const y = snap(cy, ey * u);
    for (const x of cols ?? [snap(cx, ex * u)]) g.set(x, y, i > 0 ? 0xff6a3a : 0xf0fffa, 255);
  }
  g.set(cx - 0.5, cy, 0xffffff, 255);
  g.set(cx + 0.5, cy, 0xffffff, 255);
}
ringFam("cpRing", 8, (g, f, cx, cy, rx) => {
  ring2(g, cx, cy, rx, 0x0a4a4a, () => [0x3af0c8, 255]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2;
    const c = i === 0 ? 0xff7a3a : i % 3 === 0 ? 0xffffff : 0xb8fff0;
    const y = snap(cy, Math.sin(a) * RY);
    // 북·남 눈금은 가운데(두 칸 사이)에 걸쳐 두 칸 (한 칸이면 반 칸 오른쪽으로 쏠린다)
    if (i % 6 === 0) { g.set(cx - 0.5, y, c, 255); g.set(cx + 0.5, y, c, 255); } else g.set(snap(cx, Math.cos(a) * rx), y, c, 255);
  }
  needle(g, f, cx, cy, rx);
});
// 베젤 눈금 (세 칸 무늬가 1/8바퀴마다 되풀이) — 8장에 딱 1/8바퀴 돌아 처음 장으로 이어진다 (옛 f/48은 8장 = 1/6바퀴라 넘어갈 때 무늬가 튀었다)
ringFam("cpBez", 8, (g, f, cx, cy, rx) => plotEll(g, cx, cy, rx - 2.5, RY - 1.1, (p) => { const k = Math.floor(((p + f / 64) % 1) * 24); return k % 3 === 0 ? [0xffffff, 255] : k % 3 === 1 ? [0x4ad8ff, 220] : null; }));
/** 웨이포인트 마름모 3×5 (3색 × 2장 회전) */
ART.wp = { w: 3, h: 5, frames: 6, build: frames(3, 5, 6, (g, fr) => {
  const c = [0x3af0c8, 0x4ad8ff, 0xff7a3a][fr >> 1], thin = fr & 1;
  const rows = thin ? [".X.", ".X.", ".W.", ".X.", ".X."] : [".X.", "XWX", "WWW", "XWX", ".X."];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "X") g.set(x, y, c, 245); else if (ch === "W") g.set(x, y, 0xffffff, 255); }));
}) };
spark5("cpTw", [[0xffffff, 0xb8fff0, 0x3af0c8], [0xffffff, 0xffd0a0, 0xff7a3a]]);

// ═════════ 움직임 ═════════
/**
 * 12/12 도트 깨짐: 그림 왼쪽 위 모서리를 기준점(bx, by — 오라는 발 자리 = 몸 그림과 같은 소수점)에서 정수 칸만큼 떨어진 자리로.
 * 옛것은 가운데(x)를 반올림해 홀수 폭 그림(알갱이 3·5칸 …)이 반 칸 어긋났고, 걷는 중(발 x가 소수)엔 몸과 반 칸씩 따로 흔들렸다.
 * 늘린 그림(빛기둥 높이 …)도 그린 크기를 정수 칸으로 맞춘다
 */
function pin(c: Cmd, bx: number, by: number): Cmd {
  const a = ART[c.art];
  if (!a) return c;
  let w = a.w, h = a.h;
  if (c.sx !== undefined && c.sx !== 1) { w = Math.max(1, Math.round(a.w * Math.abs(c.sx))); c.sx = (Math.sign(c.sx) * w) / a.w; }
  if (c.sy !== undefined && c.sy !== 1) { h = Math.max(1, Math.round(a.h * Math.abs(c.sy))); c.sy = (Math.sign(c.sy) * h) / a.h; }
  const ox = c.ox ?? 0.5, oy = c.oy ?? 0.5;
  c.x = bx + Math.round(c.x - ox * w - bx) + ox * w;
  c.y = by + Math.round(c.y - oy * h - by) + oy * h;
  return c;
}
type In = { t: number; x: number; y: number; headY: number; artTop: number; halfW: number; night: boolean; moving: boolean; seated?: boolean };
/** 머리 위 오라는 그만큼 이름표·칭호를 올린다 (v2 14·13 → 8·8) */
export const HE_LABEL_UP: Readonly<Record<string, number>> = { hc_aura_aurora: 8, hc_aura_stars: 8 };
const burst = (t: number, c: number, len: number, off = 0) => {
  const u = (t + off) % c;
  return u < len ? u / len : -1;
};
function aura(id: string, f: In): Cmd[] {
  const out: Cmd[] = [];
  const t = f.t, N = f.night;
  const fy = f.y - 1;
  const H = f.artTop, hw = f.halfW;
  const top = f.headY - H;
  const mid = f.headY - H * 0.5;
  const rx = ringRx(hw);
  /** 몸 가운데 (몸 그림 20칸의 한가운데 = 발 x - 0.5) */
  const X = f.x - 0.5;
  /** 3px 알갱이 궤도: 옆 끝이 몸 가장자리 바로 밖 */
  const R = hw + 2.5;
  /** 솟는 입자 꼭대기 (머리 위 6px) */
  const peak = top - 6;
  const P = (art: string, frame: number, x: number, y: number, o: Partial<Cmd>) =>
    out.push(pin({ art, frame, x, y, ox: 0.5, oy: 0.5, alpha: 1, layer: "body", depth: 0.3, ...o }, f.x, f.y));
  const orbit = (pid: string, art: string, frame: number, x: number, y: number, z: number, glow: boolean, o: Partial<Cmd> = {}) => {
    const back = z < 0;
    if (back) P(art, frame, x, y, { pid, z, kind: "orbit", layer: "body", depth: -0.3 + z * 0.01, add: (N && glow) || undefined, dim: 0.78 + 0.22 * (1 + z), ...o });
    else P(art, frame, x, y, { pid, z, kind: "orbit", layer: N && glow ? "light" : "body", depth: 0.3 + z * 0.01, add: (N && glow) || undefined, ...o });
  };
  const ring = (pid: string, art: string, frame: number, y: number, o: Partial<Cmd> = {}, glow = true) => {
    P(`${art}${rx}B`, frame, f.x, y, { pid: pid + "B", z: -1, kind: "ringB", oy: 1, layer: "body", depth: -0.45, add: (N && glow) || undefined, ...o });
    P(`${art}${rx}F`, frame, f.x, y, { pid: pid + "F", z: 1, kind: "ringF", oy: 0, layer: N && glow ? "light" : "body", depth: 0.45, add: (N && glow) || undefined, ...o });
  };
  /** 터짐 ①: 빛 고리가 발에서 머리 위까지 훑고 올라간다 (뒤쪽 반은 몸 뒤, 앞쪽 반은 몸 앞 — 몸을 감싼 고리) */
  const scan = (k: number, tint: number) => {
    const y = fy - k * (H + 1);
    const a = Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.95 + 0.05;
    P(`flash${rx}B`, 0, f.x, y, { pid: "scanB", z: -1, kind: "orbit", oy: 1, tint, alpha: a, layer: "body", depth: -0.46, add: N || undefined });
    P(`flash${rx}F`, 0, f.x, y, { pid: "scanF", z: 1, kind: "orbit", oy: 0, tint, alpha: a, layer: N ? "light" : "body", depth: 0.46, add: N || undefined });
  };
  /** 터짐 ②: 발밑 고리가 하얗게 번쩍 */
  const flashRing = (k: number, tint: number) => ring("fl", "flash", 0, fy, { tint, alpha: (1 - k) * 0.95 });
  /** 터짐 ③: 몸 양옆 분수 — 알갱이가 발에서 머리 위로 솟는다 (x는 몸 폭 안팎, 앞뒤는 정해 두고 안 바뀐다) */
  const fountain = (k: number, n: number, art: string, frames: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const kk = Math.min(1, Math.max(0, k * 1.5 - i * 0.08));
      if (kk <= 0 || kk >= 1) continue;
      const side = i % 2 ? 1 : -1;
      const half = ART[art].w / 2;
      const x = X + side * (hw + 3.2 - half - h01(seed, i) * 2) + side * Math.sin(kk * Math.PI) * 0.8;
      const y = fy - 2 - kk * (fy - 2 - peak);
      orbit(`fo${i}`, art, Math.floor(i + kk * 3) % frames, x, y, i % 4 < 2 ? 0.6 : -0.6, true, { alpha: kk > 0.8 ? (1 - kk) * 5 : 1 });
    }
  };
  /** 솟는 알갱이 (몸 양옆 가까이, 머리 위 6px에서 사라진다) */
  const rise = (n: number, art: string, frames: number, per0: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const per = per0 + i * 170;
      const u = ((t + i * 397) % per) / per;
      const k = Math.floor((t + i * 397) / per);
      const side = (i + k) % 2 ? 1 : -1;
      const half = ART[art].w / 2;
      const x = X + side * (hw + 3.2 - half - h01(k, i + seed) * 3) + Math.sin(u * 7 + i) * 0.7;
      const y = fy - 1 - u * (fy - 1 - peak);
      orbit(`r${i}_${k}`, art, (i + k) % frames, x, y, h01(k, i + seed + 5) < 0.5 ? -0.5 : 0.5, true, { alpha: u > 0.75 ? (1 - u) * 4 : Math.min(1, u * 8) });
    }
  };
  const aur = (tint: number) => {
    if (N) {
      P(sized("haloS", hw, H), 0, f.x, mid, { pid: "halo", kind: "halo", tint, alpha: 0.9, layer: "light", add: true });
      P(sized("softS", hw, H), 0, f.x, mid + 1, { pid: "softN", z: -1, tint, alpha: 0.9, layer: "body", depth: -0.7, add: true });
    } else P(sized("softS", hw, H), 0, f.x, mid + 1, { pid: "soft", z: -1, tint, alpha: 0.6, layer: "body", depth: -0.7 });
  };
  /** 몸 둘레 두 높이 궤도 n개 */
  const orbits = (n: number, art: string, frameOf: (i: number) => number, glow: boolean, per = 1800, ys = [mid + 1, fy - 5]) => {
    for (let i = 0; i < n; i++) {
      const lv = i % 2;
      const a = (lv ? -t / (per * 1.3) : t / per) + (Math.floor(i / 2) * TAU) / Math.ceil(n / 2) + lv * 0.7;
      const z = Math.sin(a);
      orbit(`o${i}`, art, frameOf(i), X + Math.cos(a) * R, ys[lv] + z * 2.2 + Math.sin(t / 500 + i) * 0.8, z, glow);
    }
  };

  if (id === "hs_aura_sunset") {
    // 몸 뒤 노을 부채(빛살이 돈다) + 노을 테 · 발밑 노을 고리 · 몸 둘레 노을 알갱이 여섯(두 높이) · 양옆으로 솟는 금빛 반짝 다섯
    // 2.8초마다 「해넘이」: 빛 고리가 발에서 머리 위로 훑고 올라가며 금빛 분수
    P(sized("fanS", hw, H), Math.floor(t / 120) % 6, f.x, mid + 2, { pid: "fan", z: -1, oy: 1, tint: 0xffc060, alpha: 0.9, layer: "body", depth: -0.62, add: N || undefined });
    const br = 0.5 + 0.5 * Math.sin((t / 3200) * TAU);
    P(sized("ssDiscS", hw, H), br > 0.5 ? 1 : 0, f.x, mid, { pid: "disc", z: -1, alpha: 0.85 + br * 0.15, layer: "body", depth: -0.6, add: N || undefined });
    ring("ring", "ssRing", Math.floor(t / 110) % 8, fy);
    orbits(6, "ssDot", (i) => (i + Math.floor(t / 300)) % 4, true, 1700);
    rise(5, "ssSpk", 6, 1500, 3);
    const k = burst(t, 2800, 900);
    if (k >= 0) { scan(k, 0xffd060); fountain(k, 4, "ssSpk", 6, Math.floor(t / 2800)); }
    aur(0xffa060);
    return out;
  }
  if (id === "hs_aura_biolum") {
    // 발밑 빛나는 물웅덩이(물결이 번진다) + 물빛 테 · 플랑크톤 여덟이 두 높이로 엇갈려 돌며 색이 바뀐다 · 여섯이 촘촘히 솟는다
    // 2.4초마다 「물빛 피어남」: 웅덩이가 하얗게 번쩍 + 빛 고리가 몸을 훑고 올라간다
    P(`blPool${rx}`, Math.floor(t / 200) % 4, f.x, fy, { pid: "pool", z: -1, alpha: N ? 1 : 0.9, layer: "ground", add: N || undefined });
    ring("rim", "blRim", Math.floor(t / 160) % 4, fy);
    orbits(8, "plank", (i) => (i + Math.floor(t / 320)) % 4, true, 1600);
    rise(6, "plank", 4, 1400, 7);
    const k = burst(t, 2400, 850);
    if (k >= 0) { scan(k, 0x6af8ff); flashRing(k, 0xc0ffff); }
    aur(0x4ae0ff);
    return out;
  }
  if (id === "hs_aura_seaglass") {
    // 시글라스 조각 여덟이 두 높이로 구르며 돈다(지날 때마다 빛이 스친다) · 발밑 물무늬 고리 · 유리 가루가 솟는다
    // 2.6초마다 「프리즘」: 몸 뒤 무지개 부채 + 조각 넷에 큰 반짝
    ring("ring", "sgRing", Math.floor(t / 200) % 4, fy);
    orbits(8, "shard", (i) => (i % 5) * 2 + ((Math.floor(t / 160) + i) % 5 === 0 ? 1 : 0), true, 2200, [mid - 1, fy - 6]);
    rise(5, "px1", 1, 1300, 11);
    const k = burst(t, 2600, 800);
    if (k >= 0) {
      P(sized("prismS", hw, H), Math.floor(t / 120) % 2, f.x, mid + 2, { pid: "prism", z: -1, oy: 1, alpha: Math.sin(k * Math.PI), layer: "body", depth: -0.6, add: N || undefined });
      for (let i = 0; i < 4; i++) {
        const a = t / 2200 + (i * TAU) / 4;
        const z = Math.sin(a);
        orbit(`b${i}`, "sgSpk", Math.min(2, Math.floor(k * 3 + i * 0.3)), X + Math.cos(a) * (R - 1), mid - 1 + z * 2.2 - 1, z, true, { alpha: 1 - k * 0.5 });
      }
    }
    aur(0x6ae8e0);
    return out;
  }
  if (id === "hs_aura_pearl") {
    // 발밑 진주 목걸이 고리 · 허리 둘레 진주 다섯 · 무지갯빛 방울 여덟(세 크기)이 몸 양옆으로 흔들흔들 솟아 머리 위에서 톡
    // 3초마다 「큰 방울」: 몸 뒤에서 큰 무지개 방울이 머리 위로 떠올라 펑 → 물방울 넷
    ring("ring", "prRing", Math.floor(t / 260) % 4, fy);
    orbits(5, "pearl", (i) => Math.floor(t / 400 + i) % 2, false, 2000, [mid + 2, fy - 4]);
    for (let i = 0; i < 8; i++) {
      const per = 2000 + i * 190;
      const u = ((t + i * 431) % per) / per;
      const k = Math.floor((t + i * 431) / per);
      const side = (i + k) % 2 ? 1 : -1;
      const size = i % 3;
      const half = [1.5, 2.5, 3.5][size];
      const x = X + side * (hw + 2.2 - half - h01(k, i) * 2) + Math.sin(u * 8 + i) * 0.6;
      const pop = u > 0.9;
      orbit(`u${i}_${k}`, "bub", pop ? 6 : size * 2 + (Math.floor(t / 260 + i) % 2), x, fy - 2 - u * (fy - 2 - peak - 1), h01(k, i + 3) < 0.5 ? -0.5 : 0.5, true, { alpha: pop ? (1 - u) * 10 : Math.min(1, u * 6) });
    }
    const c = 3000, u = (t % c) / c;
    const gs = 0.5 + Math.min(u, 0.75) * 0.55;
    const gy = Math.max(peak - 1 + 5.5 * gs, mid - u * (mid - peak));
    if (u < 0.75) P("giantS", (Math.max(6, Math.min(11, Math.round(11 * gs))) - 6) * 3 + (Math.floor(t / 240) % 3), X, gy, { pid: "giant", z: -1, alpha: 0.95, layer: "body", depth: -0.55, add: N || undefined });
    else {
      const k = (u - 0.75) / 0.25;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.785;
        orbit(`d${i}`, "drop", i % 4, X + Math.cos(a) * (2 + k * (hw - 0.5)), gy + Math.sin(a) * (2 + k * 3) + k * k * 4, -0.5, true, { alpha: 1 - k });
      }
      P("bub", 6, X, gy, { pid: "gpop", z: -1, alpha: 1 - k, layer: "body", depth: -0.55, add: N || undefined });
    }
    aur(0xe0c0ff);
    return out;
  }
  if (id === "hs_aura_neon") {
    // 발밑 두 겹 네온 고리(시안 → 보라 → 자홍, 흰 빛머리) + 안쪽 점선(거꾸로) · 고리를 달리는 빛 셋 · 고리 옆 끝에서 솟는 네온 기둥 넷(돈다)
    // 2.5초마다 「서프 웨이브」: 네온 고리가 몸을 훑고 올라가며 네온 물방울 분수
    ring("main", "neMain", Math.floor(t / 90) % 8, fy);
    ring("in", "neIn", Math.floor(t / 110) % 8, fy);
    for (let i = 0; i < 4; i++) {
      const a = t / 2600 + (i * TAU) / 4 + 0.4;
      const c = Math.cos(a), z = Math.sin(a);
      const x = X + c * (rx - 0.5);
      // 앞쪽에선 몸 밖에 있을 때만 (기둥 안쪽 끝이 몸 가장자리 밖)
      const vis = z < 0 ? 1 : Math.abs(x - f.x) - 1 >= hw ? 1 : 0;
      if (!vis) continue;
      const hgt = Math.min((0.6 + 0.3 * Math.sin(t / 280 + i * 1.7)) * (H + 4), fy + z * RY - peak);
      P("beam", 0, x, fy + z * RY + 1, { pid: `p${i}`, z, kind: "orbit", oy: 1, sy: hgt / 20, tint: i % 2 ? 0xff5ae0 : 0x40f0ff, alpha: 0.95, layer: z < 0 ? "body" : N ? "light" : "body", depth: z < 0 ? -0.5 : 0.4, add: N || undefined });
    }
    for (let i = 0; i < 3; i++) {
      const a = t / 650 + (i * TAU) / 3;
      const z = Math.sin(a);
      orbit(`c${i}`, "neDot", i === 0 ? 3 : i, X + Math.cos(a) * R, fy + z * RY, z, true);
    }
    const k = burst(t, 2500, 800);
    if (k >= 0) { scan(k, 0xff6ae8); fountain(k, 6, "neDot", 3, Math.floor(t / 2500)); }
    aur(0xb070ff);
    return out;
  }
  if (id === "hc_aura_aurora") {
    // 머리 위 낮은 오로라 띠 두 겹(몸 폭 + 8px) · 양옆 빛 커튼 · 발밑 오로라 고리 · 별 넷 · 커튼을 타고 내려오는 빛 알갱이 다섯
    // 3초마다 「오로라 폭발」: 띠가 환해지고 작은 별똥별 + 빛 고리가 발에서 띠까지 훑고 올라간다
    const k = burst(t, 3000, 900);
    const flare = k >= 0 ? Math.sin(k * Math.PI) : 0;
    const bw = BW(hw), bt = top - 9;
    P(`auBand${bw}`, 5 - (Math.floor(t / 230) % 6), f.x, bt - 1, { pid: "band2", z: -1, kind: "head", oy: 0, alpha: 0.55, layer: "body", depth: -0.5, add: N || undefined });
    P(`auBand${bw}`, Math.floor(t / 200) % 6, f.x, bt, { pid: "band", z: -1, kind: "head", oy: 0, alpha: 0.9, layer: "body", depth: -0.45, add: N || undefined });
    if (flare > 0) P(`auBand${bw}`, (Math.floor(t / 200) + 3) % 6, f.x, bt, { pid: "bandF", z: -1, kind: "head", oy: 0, alpha: flare * (N ? 0.8 : 0.5), layer: "body", depth: -0.44, add: N || undefined });
    for (const s of [-1, 1]) P("beam", 0, X + s * (hw + 2.5), fy + 1, { pid: `cur${s}`, z: -1, oy: 1, sy: (fy + 1 - bt - 4) / 20, tint: s < 0 ? 0x5af0a0 : 0xa87aff, alpha: 0.6 + 0.3 * Math.sin(t / 700 + s) + flare * 0.1, layer: "body", depth: -0.5, add: N || undefined });
    ring("ring", "auRing", Math.floor(t / 150) % 8, fy);
    const bw2 = bw + 1.5;
    for (let i = 0; i < 4; i++) {
      const on = (t + i * 530) % 1600 < 700;
      P("auStar", (i % 2) * 3 + (on ? 2 : 0), X + [-bw2, -3, 4, bw2][i], bt + [3, 1, 2, 4][i], { pid: `s${i}`, z: -1, kind: "head", alpha: on ? 1 : 0.65, layer: N ? "light" : "body", depth: -0.4, add: N || undefined });
    }
    for (let i = 0; i < 5; i++) {
      const per = 2000 + i * 260;
      const u = ((t + i * 520) % per) / per;
      const kk = Math.floor((t + i * 520) / per);
      const side = (i + kk) % 2 ? 1 : -1;
      orbit(`m${i}_${kk}`, "auDot", (i + kk) % 4, X + side * (hw + 1.5 - h01(kk, i) * 2), bt + 8 + u * (fy - bt - 9), h01(kk, i + 2) < 0.5 ? -0.5 : 0.5, true, { alpha: Math.sin(u * Math.PI) });
    }
    if (k >= 0) {
      P("comet", 0, X - (bw - 0.5) + k * (bw - 0.5) * 2, bt + 1 + k * 2, { pid: "comet", z: -1, kind: "head", ox: 0.5, oy: 0.5, alpha: Math.sin(k * Math.PI), layer: N ? "light" : "body", depth: -0.4, add: N || undefined });
      scan(Math.min(1, k * 1.1), 0x6af0c0);
    }
    aur(0x5af0b0);
    return out;
  }
  if (id === "hc_aura_ember") {
    // 발밑 불 고리 + 고리 위에서 일렁이는 작은 불 혀 다섯(천천히 돈다) · 불씨 아홉이 몸에 붙은 나선으로 촘촘히 솟으며 식어 간다
    // 2.6초마다 「장작 탁!」: 고리가 하얗게 번쩍 + 큰 불꽃 넷이 머리 위로 튄다
    ring("ring", "fiRing", Math.floor(t / 130) % 4, fy);
    for (let i = 0; i < 5; i++) {
      const a = t / 4200 + (i * TAU) / 5 + 0.3;
      const z = Math.sin(a);
      orbit(`f${i}`, "flame", (Math.floor(t / 110) + i) % 4, X + Math.cos(a) * (rx - 0.5), fy + z * RY + 1, z, true, { oy: 1 });
    }
    for (let i = 0; i < 9; i++) {
      const per = 1500 + i * 110;
      const u = ((t + i * 211) % per) / per;
      const kk = Math.floor((t + i * 211) / per);
      const a = h01(kk, i) * TAU + u * 2.4;
      const z = Math.sin(a);
      orbit(`e${i}_${kk}`, "ember", u < 0.3 ? 0 : u < 0.65 ? 1 : 2, X + Math.cos(a) * R, fy - 2 - u * (fy - 2 - peak) + z * 1.5, z, true, { alpha: u > 0.8 ? (1 - u) * 5 : 1 });
    }
    const k = burst(t, 2600, 800);
    if (k >= 0) { flashRing(k, 0xffd070); fountain(k, 4, "fiSpk", 3, Math.floor(t / 2600)); }
    aur(0xff8a3a);
    return out;
  }
  if (id === "hc_aura_stars") {
    // 머리 위 낮은 별자리 (별 다섯이 차례로 이어져 다 이어지면 금빛) · 몸 둘레 별 알갱이 여섯(두 높이) · 몸 양옆 반짝 넷 · 발밑 별지도 고리
    // 2.4초마다 별똥별이 별자리에서 발밑 고리로 · 별자리가 이어지는 순간 빛 고리가 몸을 훑고 올라간다
    const cyc5 = 4800, u = (t % cyc5) / cyc5;
    const fr = u < 0.1 ? 0 : u < 0.6 ? 1 + Math.min(3, Math.floor((u - 0.1) / 0.125)) : 5;
    const bw = BW(hw), ct = top - 9;
    P(`cst${bw}`, fr, f.x, ct, { pid: "cst", z: -1, kind: "head", oy: 0, alpha: u > 0.92 ? 0.55 + (1 - u) * 5 : 1, layer: N ? "light" : "body", depth: -0.4, add: N || undefined });
    ring("ring", "stRing", Math.floor(t / 300) % 8, fy);
    orbits(6, "stDot", (i) => (i + Math.floor(t / 250)) % 3, true, 2000);
    for (let i = 0; i < 4; i++) {
      const on = (t + i * 410) % 1300 < 500;
      P("stTw", (i % 2) * 3 + (on ? 2 : 0), X + (i % 2 ? 1 : -1) * (hw + 1.5), mid - 4 + i * 4, { pid: `tw${i}`, z: i < 2 ? -0.5 : 0.5, alpha: on ? 1 : 0.6, layer: N ? (i < 2 ? "body" : "light") : "body", depth: i < 2 ? -0.4 : 0.4, add: N || undefined });
    }
    const sk = burst(t, 2400, 600, 1100);
    if (sk >= 0) {
      const side = Math.floor((t + 1100) / 2400) % 2 ? 1 : -1;
      const x = X + side * (hw + 1.5), y = ct + 4 + sk * (fy - ct - 4);
      orbit("shoot", "stTw", 2, x, y, 0.5, true, { alpha: 1 });
      orbit("shootT", "px1", 0, x, y - 3, 0.5, true, { sy: 2, alpha: 0.8 });
    }
    if (fr === 5 && u < 0.78) scan((u - 0.6) / 0.18, 0xffe890);
    aur(0x8aa8ff);
    return out;
  }
  if (id === "hc_aura_lantern") {
    // 꼬마 종이 랜턴 여섯이 두 높이로 둥실 돈다(따뜻한 빛 · 붉은 빛 · 푸른 빛 · 분홍 빛, 불꽃 깜빡) · 발밑 꼬마전구 고리 · 불티가 솟는다
    // 3초마다 「랜턴 띄우기」: 발치에서 랜턴 하나가 머리 위로 떠오르며 꼬마전구가 번쩍
    ring("ring", "lnRing", Math.floor(t / 300) % 4, fy);
    for (let i = 0; i < 6; i++) {
      const lv = i % 2;
      const a = (lv ? -t / 4200 : t / 3400) + (Math.floor(i / 2) * TAU) / 3 + lv * 1.0;
      const z = Math.sin(a);
      const x = X + Math.cos(a) * R, y = (lv ? fy - 6 : mid - 1) + z * 2.2 + Math.sin(t / 800 + i * 2) * 1;
      orbit(`l${i}`, "lantern", (i % 4) * 2 + (Math.floor(t / 150 + i) % 2), x, y, z, true);
      if (N) orbit(`h${i}`, "glow", 0, x, y, -1, true, { tint: [0xffd080, 0xff8a5a, 0x8ac8ff, 0xff9ad0][i % 4], alpha: 0.95 });
    }
    rise(4, "lnSpk", 3, 1500, 5);
    const k = burst(t, 3000, 1400);
    if (k >= 0) {
      const y = fy - 3 - k * (fy - 3 - peak - 2);
      orbit("up", "lantern", (Math.floor(t / 3000) % 4) * 2 + (Math.floor(t / 150) % 2), X, y, -0.5, false, { alpha: k > 0.8 ? (1 - k) * 5 : 1 });
      if (N) orbit("uph", "glow", 0, X, y, -0.5, true, { tint: 0xffd080, alpha: 0.9 });
      if (k < 0.5) flashRing(k / 0.5, 0xffd080);
    }
    aur(0xffc070);
    return out;
  }
  if (id === "hc_aura_compass") {
    // 발밑 홀로그램 나침반(눈금 열둘 · 북쪽 주황 · 바늘이 돈다) + 안쪽 베젤(거꾸로) · 웨이포인트 넷이 두 높이로 돈다 · 고리 옆 끝에서 솟는 홀로 기둥 넷
    // 2.6초마다 「방향 핑」: 홀로 고리가 몸을 훑고 올라가고 웨이포인트가 주황으로 번쩍
    ring("ring", "cpRing", Math.floor(t / 800) % 8, fy);
    ring("bez", "cpBez", 7 - (Math.floor(t / 120) % 8), fy);
    const k = burst(t, 2600, 800);
    const ping = k >= 0 && k < 0.7;
    orbits(4, "wp", (i) => (ping ? 2 : i % 2) * 2 + (Math.floor(t / 250 + i) % 2), true, 2000);
    for (let i = 0; i < 4; i++) {
      const a = -t / 3200 + (i * TAU) / 4 + Math.PI / 4;
      const c = Math.cos(a), z = Math.sin(a);
      const x = X + c * (rx - 0.5);
      if (z >= 0 && Math.abs(x - f.x) - 1 < hw) continue;
      const hgt = Math.min((0.45 + 0.25 * Math.sin(t / 400 + i)) * (H + 4), fy + z * RY - peak);
      P("beam", 0, x, fy + z * RY + 1, { pid: `p${i}`, z, kind: "orbit", oy: 1, sy: hgt / 20, tint: 0x5af0d0, alpha: 0.9, layer: z < 0 ? "body" : N ? "light" : "body", depth: z < 0 ? -0.5 : 0.4, add: N || undefined });
    }
    if (k >= 0) { scan(k, 0x5af0c8); fountain(k, 4, "cpTw", 3, Math.floor(t / 2600)); }
    aur(0x5af0d0);
    return out;
  }
  return out;
}

// ═════════ 발자국 (8방향) ═════════
/** 방향 0 오른쪽 · 1 오른아래 · 2 아래 · 3 왼아래 · 4 왼쪽 · 5 왼위 · 6 위 · 7 오른위 (화면 좌표) */
export const DIR8 = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]] as const;
export const dir8Of = (dx: number, dy: number) => ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
/** 발자국 모양 (발끝이 위 · 왼발) 을 8방향으로 돌리고 오른발은 진행 축 기준 거울 → 16장 (방향 × 2 + 오른발) */
function feet8(id: string, rows: readonly string[], col: (ch: string) => readonly [Color, number] | null, extra?: (g: Grid, d: number, foot: number) => void): void {
  const S = 11, C = 5;
  const h = rows.length, w = rows[0].length;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  ART[id] = { w: S, h: S, frames: 16, build: frames(S, S, 16, (g, fr) => {
    const d = fr >> 1, foot = fr & 1;
    const th = ((d * 45 + 90) * Math.PI) / 180; // 위(발끝) → 방향 d
    const c = Math.cos(th), s = Math.sin(th);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const tx = x - C, ty = y - C;
      // 거꾸로 돌려 원래 모양 좌표로
      const sy = -tx * s + ty * c;
      const sx = foot ? -(tx * c + ty * s) : tx * c + ty * s;
      const ix = Math.round(sx + cx), iy = Math.round(sy + cy);
      if (ix < 0 || iy < 0 || ix >= w || iy >= h) continue;
      const r = col(rows[iy][ix]);
      if (r) g.set(x, y, r[0], r[1]);
    }
    extra?.(g, d, foot);
  }) };
}
/** 방향마다 뒤로 흩어지는 알갱이 (8방향 × n장) — draw(g, f, bx, by): (bx, by) = 뒤쪽 단위 벡터 (바닥 원근으로 세로 0.6) */
function back8(id: string, w: number, h: number, n: number, draw: (g: Grid, f: number, bx: number, by: number) => void): void {
  ART[id] = { w, h, frames: 8 * n, build: frames(w, h, 8 * n, (g, fr) => { const [hx, hy] = DIR8[Math.floor(fr / n)]; draw(g, fr % n, -hx, -hy * 0.6); }) };
}
const FOOT_ROWS = [".MM..", "MDDM.", "MDDDM", ".MDD.", ".MM..", ".MDM.", "..M.."];
feet8("wetPrint", FOOT_ROWS, (ch) => (ch === "D" ? [0x6a9ac0, 235] : ch === "M" ? [0x8a7a68, 230] : null));
feet8("sandPrint", FOOT_ROWS, (ch) => (ch === "D" ? [0x8a5a2a, 250] : ch === "M" ? [0xb07a40, 250] : null));
feet8("lugPrint", ["..MM..", ".MLLM.", "MDLDLM", "MLDLDM", "MDLDLM", ".MLLM.", ".MDDM.", ".MLLM.", "..MM.."], (ch) => (ch === "D" ? [0x4a3a28, 250] : ch === "L" ? [0x8a7458, 245] : ch === "M" ? [0x6a5440, 225] : null));
// 12/12 밤 러그 솔 자국: 캠핑장 밤엔 바닥 층이 어둠에 덮여 갈색 자국이 안 보였다 → 밝은 흙빛 + 밑창 반사 점(R)으로, 몸 층에 더해 그린다
feet8("lugPrintN", ["..MM..", ".MRRM.", "MDLDLM", "MLDLDM", "MDRDRM", ".MLLM.", ".MDDM.", ".MRRM.", "..MM.."], (ch) => (ch === "R" ? [0xf4fbff, 255] : ch === "D" ? [0x9a8664, 235] : ch === "L" ? [0xd2b88c, 240] : ch === "M" ? [0x7a6648, 215] : null));
feet8("grassPrint", FOOT_ROWS, (ch) => (ch === "D" ? [0x2a4a1a, 235] : ch === "M" ? [0x4a6a2a, 230] : null));
halves("rip", 25, 11, 6, 5, (g, f) => {
  const R = [[4, 1.6], [7, 2.8], [9.5, 3.8], [11, 4.4], [12, 5], [12, 5]][f];
  const R2 = [[0, 0], [2.5, 1], [4.5, 1.8], [6.5, 2.6], [8, 3.2], [9, 3.6]][f];
  const a = [255, 255, 245, 220, 170, 110][f];
  plotEll(g, 12, 5, R[0] + 0.8, R[1] + 0.6, () => [0x1a6ab0, a * 0.8]);
  plotEll(g, 12, 5, R[0], R[1], (p) => [Math.floor(p * 12) % 3 === 0 ? 0x4ab0ff : 0xffffff, a]);
  if (R2[0]) plotEll(g, 12, 5, R2[0], R2[1], () => [0x7ad0ff, a * 0.9]);
});
/** 물방울 왕관: 뒤쪽으로 기울어 튄다 */
back8("crown", 11, 9, 3, (g, f, bx, by) => {
  const pts = [[[0, 2], [-1, 3], [1, 3], [0, 1]], [[0, -2], [-2, -1], [2, -1], [-3, 1], [3, 1], [-1, 0], [1, 0]], [[0, -3], [-3, -2], [3, -2], [-4, 0], [4, 0], [-2, 2], [2, 2]]][f];
  for (const [x, y] of pts) {
    const X = Math.round(5 + x + bx * (f + 1) * 1.2), Y = Math.round(5 + y + by * (f + 1) * 1.2 - f);
    g.set(X, Y, 0xffffff, 255); setMax(g, X, Y + 1, 0x3a9ae8, f === 2 ? 170 : 230);
  }
});
const GT = [[0xfff2a0, 0xffc020, 0xd86a10], [0xffd0e8, 0xff5ab0, 0xb02070], [0xd0f4ff, 0x3ab8ff, 0x1a5ab0]] as const;
ART.gtStar = { w: 9, h: 9, frames: 12, build: frames(9, 9, 12, (g, fr) => {
  const [hi, mid, deep] = GT[Math.floor(fr / 4)], f = fr % 4;
  const len = [2, 4, 4, 3][f];
  for (let k = 1; k <= len; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(4 + dx * k, 4 + dy * k, k === len ? deep : k === 1 ? hi : mid, f === 3 ? 170 : 255);
  if (f === 1 || f === 2) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) { g.set(4 + dx, 4 + dy, mid, 240); if (f === 2) g.set(4 + dx * 2, 4 + dy * 2, deep, 200); }
  g.set(4, 4, 0xffffff, 255);
}) };
/** 무지개 유리가루: 뒤쪽으로 흩어진다 */
back8("gtDust", 21, 15, 4, (g, f, bx, by) => {
  const cols = [[0xffd040, 0xc07010], [0xff5ab0, 0xa01a60], [0x3ac0ff, 0x1a5aa8], [0xffffff, 0x8a8aa0]];
  for (let i = 0; i < 14; i++) {
    const u = (f + 1) / 4;
    const sp = (h01(i, 1) - 0.5) * 7, ln = 3 + h01(i, 2) * 6;
    const x = Math.round(10 + (bx * ln - by * sp) * u * 1.3), y = Math.round(10 + (by * ln + bx * sp * 0.6) * u * 1.3 - Math.sin(u * Math.PI * 0.8) * (2 + h01(i, 3) * 4));
    const [c, d] = cols[i % 4];
    g.set(x, y, c, f === 3 ? 180 : 255);
    if (f < 3) setMax(g, x, y + 1, d, 200);
  }
});
/** 흙·눈 덩이: 뒤로 튄다 */
back8("clods", 21, 15, 4, (g, f, bx, by) => {
  for (let i = 0; i < 8; i++) {
    const u = (f + 1) / 4;
    const sp = (h01(i, 4) - 0.5) * 6, ln = 4 + h01(i, 5) * 6;
    const x = Math.round(10 + (bx * ln - by * sp) * u * 1.2), y = Math.round(12 + (by * ln + bx * sp * 0.6) * u * 1.2 - Math.sin(u * Math.PI) * (3 + h01(i, 6) * 4));
    const snow = i % 2 === 0;
    g.set(x, y, snow ? 0xffffff : 0x6a5038, 255);
    if (i < 4) setMax(g, x + 1, y, snow ? 0xd8e8f8 : 0x8a6a48, 240);
    if (snow) setMax(g, x, y + 1, 0x9ab8d8, 200);
  }
});
ART.puff = { w: 11, h: 6, frames: 3, build: frames(11, 6, 3, (g, f) => {
  const r = 2.2 + f * 1.4;
  fillEll(g, 5, 3.5, r * 1.2, r * 0.6 + 0.6, (d) => [d < 0.4 ? 0xf0ece4 : 0xc8bca8, (f === 2 ? 140 : 210) * (1 - d * 0.6)]);
}) };
/** 풀잎이 튀어 오른다 — 뒤쪽으로 눕는다 (8방향 × 3장) */
back8("tuft", 13, 10, 3, (g, f, bx) => {
  const blades = [-4, -2, 0, 2, 4];
  const hgt = [3, 6, 5][f];
  const lean = bx * (f === 2 ? 0.7 : 0.45);
  blades.forEach((x0, i) => {
    const h = hgt - (i % 2);
    for (let k = 0; k < h; k++) g.set(Math.round(6 + x0 + lean * k), 9 - k, k === h - 1 ? 0xe8ff70 : k > h / 2 ? 0x9ad83a : 0x4a8a2a, 250);
  });
  if (f >= 1) for (const [x, y] of (f === 1 ? [[3, 2], [9, 3], [6, 1]] : [[1, 1], [11, 2], [5, 0], [8, 0]]) as readonly (readonly [number, number])[]) { const X = Math.round(x + bx * 2); g.set(X, y, 0xfff060, 255); setMax(g, X, y + 1, 0xc08a10, 200); }
});
ART.fly = { w: 5, h: 8, frames: 4, build: frames(5, 8, 4, (g, f) => {
  const bright = f % 2 === 0;
  for (const [x, y] of [[0, 1], [4, 1], [0, 3], [4, 3], [1, 4], [3, 4], [1, 0], [3, 0]] as const) g.set(x, y, 0x2a3a10, 150);
  g.set(2, 1, 0x2a3a1a, 255);
  g.set(2, 2, bright ? 0xffffff : 0xf0ff80, 255);
  g.set(1, 2, bright ? 0xe0ff40 : 0xb8e040, 240); g.set(3, 2, bright ? 0xe0ff40 : 0xb8e040, 240);
  g.set(2, 3, bright ? 0xe0ff40 : 0xb8e040, 240);
  if (f < 2) { g.set(1, 1, 0xd8f0ff, 200); g.set(3, 1, 0xd8f0ff, 200); } else { g.set(0, 2, 0xd8f0ff, 180); g.set(4, 2, 0xd8f0ff, 180); }
  g.set(2, 5, 0xd8ff60, 200); g.set(2, 7, 0xd8ff60, 120);
}) };
ART.fglow = { w: 15, h: 15, frames: 1, build: frames(15, 15, 1, (g) => fillEll(g, 7, 7, 7.5, 7.5, (d) => [0xffffff, 170 * (1 - d) ** 1.6])) };

export const HE_TRAIL: Readonly<Record<string, { step: number; life: number }>> = {
  hs_feet_ripple: { step: 10, life: 1400 },
  hc_feet_lug: { step: 9, life: 1500 },
  hs_feet_glitter: { step: 9, life: 1500 },
  hc_feet_firefly: { step: 11, life: 1500 },
};
/** 달리면 발자국 간격을 속도만큼 늘린다 (걷기 56px/s 기준) */
export const trailStep = (id: string, speed: number) => HE_TRAIL[id].step * Math.max(1, speed / 56);
/** d = 8방향 (걸을 때 방향) */
type Print = { x: number; y: number; t0: number; n: number; d: number };
/** bodyY = 지금 걷는 사람의 발 y — 그보다 위(뒤)에 찍힌 자국의 입자는 몸 뒤, 아래(앞)는 몸 앞 (게임은 depth = y로 저절로) */
function trailCmds(id: string, prints: readonly Print[], t: number, night: boolean): Cmd[] {
  const out: Cmd[] = [];
  const s = HE_TRAIL[id];
  const P = (art: string, frame: number, x: number, y: number, o: Partial<Cmd>) =>
    out.push(pin({ art, frame, x, y, ox: 0.5, oy: 0.5, alpha: 1, layer: "body", depth: 0.3, ...o }, 0, 0));
  for (const p of prints) {
    const age = t - p.t0;
    const u = age / s.life;
    if (u < 0 || u >= 1) continue;
    const [hx, hy] = DIR8[p.d];
    // 왼발·오른발: 진행 방향의 왼쪽(-) · 오른쪽(+) 으로 2px (세로 방향 비켜남은 바닥 원근으로 0.6)
    const side = p.n % 2 ? 1 : -1;
    const x = p.x + -hy * side * 2, y = p.y + hx * side * 1.2;
    const fade = u > 0.6 ? (1 - u) / 0.4 : 1;
    // 앞뒤는 자국이 생길 때 정해 둔다 (뒤로 남는 자국 = 아래로 걸으면 몸 뒤 · 위로 걸으면 몸 앞 · 옆으로 걸으면 아래쪽 발이 앞)
        const front = hy > 0.3 ? false : hy < -0.3 ? true : hx * side > 0;
    const z = front ? 1 : -1;
    const lay = (glow: boolean): Partial<Cmd> => (front ? { layer: night && glow ? "light" : "body", depth: 0.5, add: (night && glow) || undefined } : { layer: "body", depth: -0.5, add: (night && glow) || undefined });
    const fr = p.d * 2 + (p.n % 2);
    if (id === "hs_feet_ripple") {
      P("wetPrint", fr, x, y, { pid: `p${p.n}`, z: -1, alpha: fade, layer: "ground" });
      const ru = age / 1000;
      if (ru < 1) {
        // 물결은 뒤쪽으로 조금씩 밀리며 퍼진다
        const wx = x - hx * ru * 3, wy = y - hy * ru * 1.8;
        const rf = Math.min(5, Math.floor(ru * 6));
        P("ripB", rf, wx, wy, { pid: `rb${p.n}`, z: -1, kind: "ringB", oy: 1, layer: "ground", add: night || undefined });
        P("ripF", rf, wx, wy, { pid: `rf${p.n}`, z, kind: front ? "ringF" : "ringB", oy: 0, ...lay(true) });
      }
      const cu = age / 360;
      if (cu < 1) P("crown", p.d * 3 + Math.min(2, Math.floor(cu * 3)), x, y - 3, { pid: `c${p.n}`, z, ...lay(true) });
    } else if (id === "hs_feet_glitter") {
      P("sandPrint", fr, x, y, { pid: `p${p.n}`, z: -1, alpha: fade, layer: "ground" });
      const gu = age / 560;
      if (gu < 1) P("gtStar", (p.n % 3) * 4 + Math.min(3, Math.floor(gu * 4)), x, y - 3, { pid: `s${p.n}`, z, ...lay(true) });
      const du = (age - 60) / 640;
      if (du >= 0 && du < 1) P("gtDust", p.d * 4 + Math.min(3, Math.floor(du * 4)), x, y - 3, { pid: `d${p.n}`, z, ...lay(true) });
    } else if (id === "hc_feet_firefly") {
      const tu = age / 420;
      if (tu < 1) P("tuft", p.d * 3 + Math.min(2, Math.floor(tu * 3)), x, y - 4, { pid: `t${p.n}`, z, ...lay(false) });
      else P("grassPrint", fr, x, y, { pid: `p${p.n}`, z: -1, alpha: fade, layer: "ground" });
      // 반딧불: 뒤쪽으로 흘러가며 날아오른다 (앞뒤는 태어난 자국 자리로 정해져 안 바뀐다)
      const fx = x - hx * u * 7 + Math.sin(u * 7 + p.n) * 3, fyy = y - 3 - u * 18 - hy * u * 4;
      const a = Math.sin(Math.min(1, u * 1.4) * Math.PI);
      P("fly", Math.floor((t + p.n * 130) / 130) % 4, fx, fyy, { pid: `f${p.n}`, z, alpha: Math.max(0.15, a), ...lay(true) });
      if (night) P("fglow", 0, fx, fyy, { pid: `g${p.n}`, z, tint: 0xd8ff60, alpha: a * 0.85, ...(front ? { layer: "light" as const, add: true } : { layer: "body" as const, depth: -0.5, add: true }) });
    } else {
      // 밤: 어둠 위(몸 층, 몸 뒤)에 더해 그린다 — cosmeticFx nsTap 밤 자국과 같은 방식
      if (night) P("lugPrintN", fr, x, y, { pid: `p${p.n}`, z: -1, alpha: fade, layer: "body", depth: -0.5, add: true });
      else P("lugPrint", fr, x, y, { pid: `p${p.n}`, z: -1, alpha: fade, layer: "ground" });
      const ku = age / 520;
      if (ku < 1) P("clods", p.d * 4 + Math.min(3, Math.floor(ku * 4)), x, y - 4, { pid: `k${p.n}`, z, ...lay(false) });
      const pu = age / 600;
      if (pu < 1) P("puff", Math.min(2, Math.floor(pu * 3)), x - hx * pu * 4, y - 1 - hy * pu * 2, { pid: `u${p.n}`, z, oy: 1, alpha: 1 - pu * 0.5, ...lay(false) });
      if (night && u < 0.8) P("fglow", 0, x, y, { pid: `g${p.n}`, z: -1, tint: 0xd8ecff, sx: 0.5, sy: 0.35, alpha: 0.9 * (1 - u), layer: "body", depth: -0.5, add: true });
    }
  }
  return out;
}

// ═════════ 게임에 잇기 (cosmeticFx) ═════════
/** 그림 id → FX_ART id (「he」 + 첫 글자 대문자) */
const heId = (art: string): FxArtId => `he${art[0].toUpperCase()}${art.slice(1)}` as FxArtId;
/** FX_ART에 섞어 넣는 그림 전부 (build는 처음 쓸 때 한 번 — 텍스처 원장이 굽는다) */
export const HE_FX_ART: Readonly<Record<`he${string}`, Art>> = Object.fromEntries(Object.entries(ART).map(([k, v]) => [heId(k), v]));
/** 몸 반너비 (px): 모든 방향·서기·걷기·앉기 중 가장 넓은 것 (가운데 x=10 기준) — 시안 fxrender3 halfW와 같다 (highEndFx.test가 시트 그림과 맞는지 본다) */
export const HE_HALF_W: Readonly<Record<string, number>> = {
  hood: 8, cat: 8, bun: 8, sheet: 9, tall: 9, round: 7, suit: 8, box: 9, umbrella: 10, catmask: 10, cup: 10, tube: 10, king: 10, reaper: 9, collector: 10, vendor: 10, boutique: 9,
  otter: 10, penguin: 10, octo: 10, bear: 10, raccoon: 10, deer: 9,
};
export const heHalfW = (body: string | null | undefined): number => (body && HE_HALF_W[body]) || 8;
/** 오라 10 · 발자국 4 (protocol items.ts boutique) */
export const HE_AURA_IDS = ["hs_aura_sunset", "hs_aura_biolum", "hs_aura_seaglass", "hs_aura_pearl", "hs_aura_neon", "hc_aura_aurora", "hc_aura_ember", "hc_aura_stars", "hc_aura_lantern", "hc_aura_compass"] as const;
export const HE_FEET_IDS = ["hs_feet_ripple", "hs_feet_glitter", "hc_feet_lug", "hc_feet_firefly"] as const;

/** 시안 명령 → 게임 명령 (몸 층 깊이는 아바타 깊이에 더한다 · 어둡게 + 물들이기를 한 색으로) */
function toFx(c: Cmd, depth: number): FxCmd {
  const dim = c.dim ?? 1;
  let tint = c.tint;
  if (tint !== undefined && dim < 1) {
    const ch = (s: number) => Math.round(((tint! >> s) & 255) * dim);
    tint = (ch(16) << 16) | (ch(8) << 8) | ch(0);
  }
  return {
    art: heId(c.art),
    frame: c.frame,
    x: c.x,
    y: c.y,
    ox: c.ox ?? 0.5,
    oy: c.oy ?? 0.5,
    alpha: Math.max(0, Math.min(1, c.alpha ?? 1)),
    sx: c.sx ?? 1,
    sy: c.sy ?? 1,
    rot: 0,
    flip: false,
    layer: c.layer,
    depth: depth + (c.depth ?? 0),
    ...(c.add ? { add: true } : {}),
    ...(tint !== undefined ? { tint } : dim < 1 ? { dim } : {}),
  };
}
/** 4방향 → 8방향 (멈춘 미리보기) */
const DIR4_TO_8 = [2, 4, 0, 6] as const;
/** 발자국 한 사람이 기억하는 자국 수 (수명 1.5초 · 빠르게 달려도 이 안) */
const PRINT_MAX = 12;

/** 검사용: 시안 그대로의 명령 (pid·z·kind 포함 — highEndFx.test 깊이 검사) */
export const heAuraRaw = (id: string, f: In): Cmd[] => aura(id, f);
export const heTrailRaw = (id: string, prints: readonly Print[], t: number, night: boolean): Cmd[] => trailCmds(id, prints, t, night);
export type { Cmd as HeCmd, In as HeIn, Print as HePrint };

/** 한 사람의 하이엔드 오라·발자국 상태 (CosmeticFxSim이 하나씩 가진다) */
export class HighEndFxSim {
  private prints: Print[] = [];
  private lastX = NaN;
  private lastY = NaN;
  private walked = 0;
  private n = 0;
  private feetId = "";

  /** 오라: 시각 t(움직임 줄이기면 0) · 밤 · 아바타 깊이 */
  aura(id: string, f: FxInput, t: number, night: boolean, depth: number, halfW: number, out: FxCmd[]): void {
    // 12/12 타는 펫이면 발밑 고리·분수 시작은 탈것 발(땅), 몸 둘레(headY·artTop)는 탄 사람 그대로 (auraFloorY)
    const y = f.aura ? auraFloorY(f) : f.y + (f.seated ? 3 : 0);
    const cmds = aura(id, { t, x: f.x, y, headY: f.headY, artTop: f.artTop, halfW, night, moving: f.moving, seated: f.seated });
    for (const c of cmds) out.push(toFx(c, depth));
  }

  /** 발자국: 지나온 자리를 기억한다 (8방향은 실제 움직인 쪽, 간격은 속도만큼) */
  feet(id: string, f: FxInput, night: boolean, depth: number, out: FxCmd[]): void {
    if (id !== this.feetId) {
      this.feetId = id;
      this.prints = [];
      this.walked = 0;
    }
    const now = f.now;
    const life = HE_TRAIL[id]?.life ?? 1500;
    if (f.still) {
      // 멈춘 미리보기: 걷는 중이면 지나온 쪽으로 자국 넷을 미리 깔아 둔다 (늘 같은 모습)
      this.prints = [];
      if (f.moving) {
        const d = DIR4_TO_8[f.dir] ?? 2;
        const [hx, hy] = DIR8[d];
        const step = HE_TRAIL[id].step;
        for (let k = 0; k < 4; k++) this.prints.push({ x: Math.round(f.x - hx * step * (k + 0.5)), y: Math.round(f.y - hy * step * (k + 0.5)), t0: now - life * (0.1 + k * 0.18), n: k, d });
      }
    } else {
      const moved = Number.isFinite(this.lastX) ? Math.hypot(f.x - this.lastX, f.y - this.lastY) : 0;
      // 순간 이동(문·버스·되살리기)은 걸음이 아니다
      if (moved > 40) this.walked = 0;
      // 걷는 중이면 (물에서 헤엄칠 땐 찍지 않는다 — 다른 발자국 꾸미기와 같은 규칙에 물만 뺀다)
      else if (f.moving && !f.water && moved > 0) {
        this.walked += moved;
        const speed = f.dt > 0 ? (moved / f.dt) * 1000 : 56;
        if (this.walked >= trailStep(id, speed)) {
          this.walked = 0;
          this.prints.push({ x: Math.round(f.x), y: Math.round(f.y), t0: now, n: this.n++, d: dir8Of(f.x - this.lastX, f.y - this.lastY) });
          if (this.prints.length > PRINT_MAX) this.prints.shift();
        }
      }
      this.lastX = f.x;
      this.lastY = f.y;
      while (this.prints.length && now - this.prints[0].t0 >= life) this.prints.shift();
    }
    if (!this.prints.length) return;
    for (const c of trailCmds(id, this.prints, now, night)) out.push(toFx(c, depth));
  }

  /** 좌표계를 옮긴다 (입어 보기 무대) */
  shift(dx: number, dy: number): void {
    this.lastX += dx;
    this.lastY += dy;
    for (const p of this.prints) {
      p.x += dx;
      p.y += dy;
    }
  }
}

// ── 상점·가방 아이콘 (16×16): 작은 유령 둘레에 그 오라·발자국을 32칸에 그려 반으로 줄인다 ──
const ICON_T: Readonly<Record<string, number>> = { hs_aura_sunset: 900, hs_aura_biolum: 700, hs_aura_seaglass: 900, hs_aura_pearl: 1200, hs_aura_neon: 600, hc_aura_aurora: 1100, hc_aura_ember: 800, hc_aura_stars: 3000, hc_aura_lantern: 900, hc_aura_compass: 700 };
function blend(g: Grid, x: number, y: number, c: Color, a: number, add: boolean): void {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h || a <= 0.02) return;
  const v = g.get(x, y);
  const da = (v & 255) / 255;
  const dc = v >>> 8;
  const mixC = (s: number) => {
    const d = (dc >> s) & 255;
    const sC = (c >> s) & 255;
    return Math.min(255, Math.round(add ? d + sC * a : d * (1 - a) + sC * a));
  };
  g.set(x, y, (mixC(16) << 16) | (mixC(8) << 8) | mixC(0), Math.round(255 * Math.min(1, da + a * (1 - da) + (add ? a * 0.3 : 0))));
}
function paintCmd(g: Grid, c: Cmd): void {
  const def = ART[c.art];
  if (!def) return;
  const src = def.build();
  const sx = Math.abs(c.sx ?? 1);
  const sy = Math.abs(c.sy ?? 1);
  const w = Math.max(1, Math.round(def.w * sx));
  const h = Math.max(1, Math.round(def.h * sy));
  const x0 = Math.round(c.x - (c.ox ?? 0.5) * w);
  const y0 = Math.round(c.y - (c.oy ?? 0.5) * h);
  const fr = Math.max(0, Math.min(def.frames - 1, c.frame | 0));
  const tint = c.tint;
  for (let yy = 0; yy < h; yy++)
    for (let xx = 0; xx < w; xx++) {
      const v = src.get(fr * def.w + Math.min(def.w - 1, Math.floor(xx / sx)), Math.min(def.h - 1, Math.floor(yy / sy)));
      if (!(v & 255)) continue;
      let col = v >>> 8;
      if (tint !== undefined) col = (((((col >> 16) & 255) * ((tint >> 16) & 255)) / 255) << 16) | (((((col >> 8) & 255) * ((tint >> 8) & 255)) / 255) << 8) | (((col & 255) * (tint & 255)) / 255);
      blend(g, x0 + xx, y0 + yy, col, ((v & 255) / 255) * (c.alpha ?? 1), !!c.add || c.layer === "light");
    }
}
/** 아이콘: 낮 장면 · 작은 유령(반너비 5) · 발자국은 오른쪽으로 걸어온 자국 셋 */
export function heFxIcon(id: string): Grid | null {
  const isFeet = (HE_FEET_IDS as readonly string[]).includes(id);
  if (!isFeet && !(HE_AURA_IDS as readonly string[]).includes(id)) return null;
  const big = new Grid(32, 32);
  const X = 16;
  const Y = 28;
  let cmds: Cmd[];
  if (isFeet) {
    const t = 600;
    const prints: Print[] = [0, 1, 2].map((k) => ({ x: 7 + k * 9, y: 22 - k * 2, t0: t - 120 - (2 - k) * 200, n: k, d: 7 }));
    cmds = trailCmds(id, prints, t, true);
  } else cmds = aura(id, { t: ICON_T[id] ?? 800, x: X, y: Y, headY: Y, artTop: 12, halfW: 5, night: true, moving: false });
  const under = cmds.filter((c) => c.layer === "ground" || (c.layer === "body" && (c.depth ?? 0) < 0));
  const over = cmds.filter((c) => !under.includes(c));
  for (const c of under) paintCmd(big, c);
  if (!isFeet) {
    // 작은 유령 (두건 · 검은 얼굴 구멍)
    for (let y = Y - 12; y <= Y - 1; y++)
      for (let x = X - 5; x <= X + 4; x++) {
        const head = ((x + 0.5 - X) / 5) ** 2 + ((y + 0.5 - (Y - 7)) / 5.5) ** 2 <= 1;
        const skirt = y >= Y - 5 && Math.abs(x + 0.5 - X) <= 4.5;
        if (head || skirt) big.set(x, y, x < X - 2 ? 0xd8e2f0 : x > X + 2 ? 0x8a9ab8 : 0xb4c4dc);
      }
    for (const [x, y] of [[X - 2, Y - 8], [X + 1, Y - 8], [X - 2, Y - 7], [X + 1, Y - 7]] as const) big.set(x, y, 0x1e2230);
  }
  for (const c of over) paintCmd(big, c);
  // 반으로 줄이기: 2×2 칸 중 가장 진한 점
  const g = new Grid(16, 16);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      let best = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const v = big.get(x * 2 + dx, y * 2 + dy);
        if ((v & 255) > (best & 255)) best = v;
      }
      if (best & 255) g.set(x, y, best >>> 8, best & 255);
    }
  return g;
}
