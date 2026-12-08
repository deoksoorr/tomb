import {
  mixc,
  PLATE_INK,
  PlateCanvas,
  textClearRect,
  type PlateBox,
  type Tint4,
} from "./titlePlate";
import type { BurnTier } from "./titles";

// 12/7 「포인트 소각 레이스」 평생 소각 칭호 5단계 — 불타는 판 시안 (시안 ~/Desktop/목요일작업/기부동상/소각칭호시안).
// 평생 누적 소각량으로 얻는다 (lib/titles BURN_TITLES · 서버 lib/titlesServer). 머리 위·칭호 창·얻음 알림·소각 레이스 창 안내가 같은 판을 쓴다.
// 기존 칭호 판(갈래 테·등급 색·주간 1위 금 테)을 따르지 않는 새 판: 판이 실제로 타들어 간다.
//  1 성냥팔이 (1만P)   성냥갑 판 + 오른쪽에 성냥 한 개비, 작은 성냥불만 흔들린다 (수수하게)
//  2 방화범 (5만P)     숯이 된 널빤지: 가장자리가 빨갛게 달아오르고 균열이 이글거림, 주황 불길이 아래·양옆에서 혀처럼 솟고 불똥이 날린다
//  3 산불 경보 (10만P)  진홍 불길이 더 크게, 양끝에 불타는 소나무, 판 테가 경보처럼 붉게 깜빡, 재가 날린다
//  4 인간 소각로 (50만P) 강철 소각로 판(리벳·안에서 하얗게 타는 화구 창) + 청백 고온 불길이 높게 + 청백 불똥
//  5 태양 (100만P)      판 자체가 태양: 백열 테·끓는 플라스마 판 + 금빛 코로나 빛살이 둘레로 넘실 + 홍염(플레어) 고리 + 열로 일렁이는 빛
// 판·불·불똥·글자는 한 텍스처로 굽고(머리 위 TitleView), 움직임은 미리 구운 차례 장을 바꿔 보이기만 한다 (같은 칭호·글자면 아바타끼리 같이 쓴다).
// 원점 (0, 0) = 글자 잉크 가운데 (lib/titlePlate와 같다). 글자 자리(textClearRect)에는 판 바탕 말고 아무것도 그리지 않는다 — 글자가 늘 또렷하게.

// 칭호 정의(단계·id·필요량·이름·능력)는 lib/titles BURN_TITLES 한 곳 — 여기는 그리기만
export { BURN_TITLES, burnDef, burnOf, type BurnTier, type BurnTitleDef } from "./titles";

type Spec = {
  /** 차례 장 수 · 한 바퀴 ms */
  phases: number;
  ms: number;
  /** 판 몸통 반 높이 · 글자 자리 밖 양옆 여백 */
  hh: number;
  padX: number;
  /** 판 위 불길 높이 · 왼쪽·오른쪽으로 나가는 폭 · 아래 */
  up: number;
  sideL: number;
  sideR: number;
  down: number;
  /** 불 색 (식은 → 뜨거운 6단계) */
  flame: readonly number[];
  /** 빛무리 색 (머리 위 ADD) */
  halo: number;
};

const SPECS: Readonly<Record<BurnTier, Spec>> = {
  1: {
    phases: 6,
    ms: 720,
    hh: 9,
    padX: 5,
    up: 6,
    sideL: 1,
    sideR: 9,
    down: 1,
    flame: [0x7a1a08, 0xd8401a, 0xff8a2a, 0xffc04a, 0xffe890, 0xfffbe8],
    halo: 0,
  },
  2: {
    phases: 10,
    ms: 1000,
    hh: 10,
    padX: 7,
    up: 11,
    sideL: 7,
    sideR: 7,
    down: 2,
    flame: [0x6a0c04, 0xc0200a, 0xf05a10, 0xffa02a, 0xffe070, 0xfffbe0],
    halo: 0xff6a1a,
  },
  3: {
    phases: 10,
    ms: 1000,
    hh: 10,
    padX: 8,
    up: 16,
    sideL: 12,
    sideR: 12,
    down: 2,
    flame: [0x4a0210, 0x9a0618, 0xe0141e, 0xff4a24, 0xff9a3a, 0xffe6b0],
    halo: 0xff2a2a,
  },
  4: {
    phases: 12,
    ms: 1080,
    hh: 10,
    padX: 11,
    up: 22,
    sideL: 15,
    sideR: 15,
    down: 2,
    flame: [0x10106a, 0x1a2ad8, 0x2a7aff, 0x5ad0ff, 0xc0f6ff, 0xffffff],
    halo: 0x3a8aff,
  },
  5: {
    phases: 12,
    ms: 1440,
    hh: 12,
    padX: 18,
    up: 30,
    sideL: 26,
    sideR: 26,
    down: 5,
    flame: [0x8a2000, 0xe05a08, 0xff9a1a, 0xffcc3a, 0xfff08a, 0xffffff],
    halo: 0xffb030,
  },
};
export const burnSpec = (tier: BurnTier): Spec => SPECS[tier];
export const burnMotion = (tier: BurnTier): { phases: number; ms: number } => ({
  phases: SPECS[tier].phases,
  ms: SPECS[tier].ms,
});

/** 판 몸통·전체 둘레 (원점 기준, 양끝 포함). up = 판 위 불길 높이 (칭호 창 카드는 줄인다) */
function geom(tier: BurnTier, ink: number, up: number) {
  const s = SPECS[tier];
  const c = textClearRect(ink);
  const bx0 = c.x0 - s.padX;
  const bx1 = c.x1 + s.padX;
  const by0 = -s.hh;
  const by1 = s.hh;
  return {
    c,
    bx0,
    bx1,
    by0,
    by1,
    x0: bx0 - s.sideL,
    x1: bx1 + s.sideR,
    top: by0 - up,
    y1: by1 + s.down,
  };
}

/** 판 둘레 (그리지 않고 — 자리 잡기용). 그린 것은 모두 이 안에 있다. x0~x1 = 불길 포함 폭, y0 = 판 몸통 윗변, top = 불꼭대기, y1 = 맨 아래 */
export function burnBox(
  tier: BurnTier,
  ink: number,
  maxH = 0,
): PlateBox & { top: number } {
  const g = geom(tier, ink, upOf(tier, maxH));
  return { x0: g.x0, y0: g.by0, x1: g.x1, y1: g.y1, top: g.top };
}
/** 전체 높이를 maxH 안으로 (칭호 창 카드 줄 36px) — 0이면 그대로 */
function upOf(tier: BurnTier, maxH: number): number {
  const s = SPECS[tier];
  if (!maxH) return s.up;
  return Math.max(2, Math.min(s.up, maxH - (2 * s.hh + 1 + s.down)));
}

// ── 셈 ──
const TAU = Math.PI * 2;
const fr = (v: number) => v - Math.floor(v);
const pm2 = (a: number, n: number) => ((a % n) + n) % n;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
function hash(x: number, y: number, s = 0): number {
  let h =
    (Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 668265263) +
      Math.imul(s | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** 값 잡음 (격자 g px, y 방향은 period칸마다 되풀이 — 한 바퀴에 그만큼 올라가면 끊김 없이 이어진다) */
function vnoise(
  x: number,
  y: number,
  g: number,
  period: number,
  seed: number,
): number {
  const gx = x / g;
  const gy = y / g;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const tx = gx - ix;
  const ty = gy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const m = (v: number) => ((v % period) + period) % period;
  const a = hash(ix, m(iy), seed);
  const b = hash(ix + 1, m(iy), seed);
  const c = hash(ix, m(iy + 1), seed);
  const d = hash(ix + 1, m(iy + 1), seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

/** 불 혀 하나: 바닥 (x, y)에서 h만큼 솟는다. w = 바닥 반폭, amp = 끝이 흔들리는 폭, k·k2 = 한 바퀴에 흔들림·높이 차례 (정수 — 끊김 없이) */
type Tongue = {
  x: number;
  y: number;
  w: number;
  h: number;
  ph: number;
  amp: number;
  k: number;
  k2: number;
  flick: number;
  cap?: number;
};

/** 불 세기 판 (캔버스 크기, 0~1) */
class Field {
  readonly v: Float32Array;
  constructor(readonly cv: PlateCanvas) {
    this.v = new Float32Array(cv.w * cv.h);
  }
  add(x: number, y: number, i: number): void {
    const X = x + this.cv.ox;
    const Y = y + this.cv.oy;
    if (X < 0 || Y < 0 || X >= this.cv.w || Y >= this.cv.h || i <= 0) return;
    const o = Y * this.cv.w + X;
    const p = this.v[o];
    this.v[o] = Math.max(p, i) + 0.1 * Math.min(p, i);
  }
  get(x: number, y: number): number {
    const X = x + this.cv.ox;
    const Y = y + this.cv.oy;
    if (X < 0 || Y < 0 || X >= this.cv.w || Y >= this.cv.h) return 0;
    return this.v[Y * this.cv.w + X];
  }
}

function tongue(F: Field, t: Tongue, u: number, hk: number): void {
  const H =
    t.h *
    hk *
    (1 - t.flick * 0.5 + t.flick * 0.5 * Math.sin(TAU * (u * t.k2 + t.ph)));
  if (H < 1) return;
  const n = Math.ceil(H);
  for (let r = 0; r <= n; r++) {
    const f = r / H;
    if (f > 1) break;
    const hw = t.w * Math.pow(1 - f, 0.9) * (1 + 0.35 * Math.sin(f * Math.PI));
    const cx =
      t.x +
      t.amp * Math.pow(f, 1.3) * Math.sin(TAU * (u * t.k + t.ph) - f * 2.4);
    const y = t.y - r;
    const xa = Math.floor(cx - hw - 1);
    const xb = Math.ceil(cx + hw + 1);
    for (let x = xa; x <= xb; x++) {
      const d = Math.abs(x - cx) / Math.max(0.6, hw + 0.5);
      if (d >= 1) continue;
      F.add(x, y, Math.min(t.cap ?? 1, Math.pow(1 - f, 0.38) * (1 - d * d)));
    }
  }
}

/** 세기 → 불 색 (픽셀 단계로 끊는다). alpha = 전체 세기 */
function paint(
  cv: PlateCanvas,
  F: Field,
  pal: readonly number[],
  u: number,
  opt: {
    seed: number;
    mask?: (x: number, y: number) => boolean;
    wobble?: (y: number) => number;
    noise?: number;
    alpha?: number;
  },
): void {
  const { seed, mask, wobble, noise = 0.28, alpha = 1 } = opt;
  const L = 12; // 한 바퀴에 잡음이 12px 올라간다 (격자 3px × 4칸 되풀이)
  for (let Y = 0; Y < cv.h; Y++) {
    const y = Y - cv.oy;
    const dx = wobble ? wobble(y) : 0;
    for (let X = 0; X < cv.w; X++) {
      const x = X - cv.ox;
      let i = F.get(x - dx, y);
      if (i <= 0.06) continue;
      if (mask && !mask(x, y)) continue;
      i *= 1 - noise / 2 + noise * vnoise(x, y + u * L, 4, 3, seed);
      const q =
        i < 0.16
          ? -1
          : i < 0.28
            ? 0
            : i < 0.44
              ? 1
              : i < 0.6
                ? 2
                : i < 0.76
                  ? 3
                  : i < 0.9
                    ? 4
                    : 5;
      if (q < 0) continue;
      cv.put(x, y, pal[q], (q === 0 ? 150 : q === 1 ? 220 : 255) * alpha);
    }
  }
}

/** 날리는 불똥 (한 바퀴에 k번 오른다) */
function embers(
  cv: PlateCanvas,
  u: number,
  n: number,
  seed: number,
  area: { x0: number; x1: number; y: number; rise: number },
  pal: readonly number[],
  big = false,
): void {
  for (let j = 0; j < n; j++) {
    const k = 1 + (hash(j, 7, seed) < 0.35 ? 1 : 0);
    const s = fr(u * k + hash(j, 3, seed));
    const x0 = area.x0 + hash(j, 1, seed) * (area.x1 - area.x0);
    const sway = 1.5 + hash(j, 5, seed) * 2;
    const x = Math.round(
      x0 + sway * Math.sin(TAU * (s * 1.3 + hash(j, 9, seed))),
    );
    const y = Math.round(area.y + hash(j, 11, seed) * 3 - s * area.rise);
    const life = 1 - s;
    if (life < 0.08) continue;
    const c =
      life > 0.7
        ? pal[5]
        : life > 0.45
          ? pal[4]
          : life > 0.25
            ? pal[3]
            : pal[2];
    cv.put(x, y, c, 255 * Math.min(1, life * 1.6));
    if (life > 0.5) cv.put(x, y + 1, pal[2], 120 * life);
    if (big && life > 0.6 && j % 3 === 0) {
      cv.put(x + 1, y, c, 200 * life);
      cv.put(x, y - 1, pal[3], 140 * life);
    }
  }
}

/** 몸통 둘레 거리 (1 = 가장자리 칸, 0 = 바깥) — 체비셰프 4칸까지 */
function edgeDist(mask: Uint8Array, w: number, h: number): Uint8Array {
  const d = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? 255 : 0;
  for (let step = 1; step <= 4; step++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (d[i] !== 255) continue;
        let edge = false;
        for (let dy = -1; dy <= 1 && !edge; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const X = x + dx;
            const Y = y + dy;
            const v = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : d[Y * w + X];
            if (v !== 255 && v < step) {
              edge = true;
              break;
            }
          }
        if (edge) d[i] = step;
      }
  return d;
}

export type BurnOpts = {
  tier: BurnTier;
  /** 글자 진행 폭의 합 (화면 px) */
  ink: number;
  /** 한 바퀴 안 차례 (0~1) */
  u: number;
  /** 멈춘 그림 (움직임 줄이기 — 첫 장) */
  still?: boolean;
  /** 전체 높이 상한 (칭호 창 카드 36px — 불길만 낮춘다). 0 = 그대로 */
  maxH?: number;
};

/** 불타는 판 한 장 (글자 없이 — 글자는 drawTextLayer로 위에). 그린 것은 모두 burnBox 안 */
export function drawBurnPlate(o: BurnOpts): {
  canvas: PlateCanvas;
  box: PlateBox & { top: number };
} {
  const tier = o.tier;
  const s = SPECS[tier];
  const up = upOf(tier, o.maxH ?? 0);
  const hk = up / s.up;
  const g = geom(tier, o.ink, up);
  const u = o.still ? 0 : fr(o.u);
  const cv = new PlateCanvas(g.x1 - g.x0 + 1, g.y1 - g.top + 1, -g.x0, -g.top);
  const box = { x0: g.x0, y0: g.by0, x1: g.x1, y1: g.y1, top: g.top };
  const c = g.c;
  /** 글자 자리 + 둘레 1px (불·균열이 들어오면 안 되는 곳) */
  const inText = (x: number, y: number) =>
    x >= c.x0 - 1 && x <= c.x1 + 1 && y >= c.y0 && y <= c.y1;

  // 몸통 모양
  const W = cv.w;
  const H = cv.h;
  const body = new Uint8Array(W * H);
  const inBody = bodyShape(tier, g);
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++)
      if (inBody(X - cv.ox, Y - cv.oy)) body[Y * W + X] = 1;
  const dist = edgeDist(body, W, H);
  const at = (x: number, y: number) => {
    const X = x + cv.ox;
    const Y = y + cv.oy;
    return X < 0 || Y < 0 || X >= W || Y >= H ? 0 : dist[Y * W + X];
  };

  if (tier === 5) drawSun(cv, g, u, at);
  else {
    // 1) 뒤 빛 (판 뒤로 은은한 불빛 — 낮에도 불이 뜨겁게 보이게)
    if (tier >= 2) backGlow(cv, g, s.flame[2], tier >= 4 ? 60 : 40);
    // 2) 뒤 불길 (판 뒤에서 위로)
    const back = new Field(cv);
    for (const t of backTongues(tier, g, up)) tongue(back, t, u, 1);
    if (tier === 3) for (const t of treeTongues(g, hk)) tongue(back, t, u, 1);
    paint(cv, back, s.flame, u, { seed: 11 * tier });
    // 3) 산불 경보: 양끝 불타는 소나무
    if (tier === 3) pines(cv, g, u);
    // 4) 몸통
    drawBody(cv, tier, g, u, at, inText);
    // 5) 앞 불길 (판 아래 테·양옆 띠 위로 — 글자 자리는 비운다)
    if (tier >= 2) {
      const front = new Field(cv);
      for (const t of frontTongues(tier, g)) tongue(front, t, u, 1);
      paint(cv, front, s.flame, u, {
        seed: 5 * tier + 1,
        mask: (x, y) =>
          !inText(x, y) && !(y < g.by0 + 1 && x > c.x0 && x < c.x1),
        noise: 0.5,
      });
    }
    // 6) 불똥·재
    if (tier === 1) matchFlame(cv, g, u);
    else {
      const n = tier === 2 ? 9 : tier === 3 ? 12 : 16;
      embers(
        cv,
        u,
        n,
        30 + tier,
        { x0: g.x0 + 2, x1: g.x1 - 2, y: g.by0 - 1, rise: up - 1 },
        s.flame,
        tier >= 4,
      );
      if (tier === 3) ash(cv, u, g, up);
    }
  }
  return { canvas: cv, box };
}

/** 몸통 모양 (원점 기준 좌표 → 안인지) */
function bodyShape(
  tier: BurnTier,
  g: ReturnType<typeof geom>,
): (x: number, y: number) => boolean {
  const { bx0, bx1, by0, by1 } = g;
  if (tier === 1)
    return (x, y) => {
      if (x < bx0 || x > bx1 || y < by0 || y > by1) return false;
      // 모서리 한 칸만 둥글게
      return !((x === bx0 || x === bx1) && (y === by0 || y === by1));
    };
  if (tier === 4)
    return (x, y) => {
      if (x < bx0 || x > bx1 || y < by0 || y > by1) return false;
      const ex = Math.min(x - bx0, bx1 - x);
      const ey = Math.min(y - by0, by1 - y);
      return ex + ey >= 2;
    };
  if (tier === 5) {
    const R = g.by1;
    const cx0 = g.c.x0 + 3;
    const cx1 = g.c.x1 - 3;
    return (x, y) => {
      const qx = x < cx0 ? cx0 : x > cx1 ? cx1 : x;
      const dx = x - qx;
      return dx * dx + y * y <= (R + 0.35) * (R + 0.35);
    };
  }
  // 숯 널빤지: 가장자리가 타서 들쭉날쭉 (윗변·아랫변 한 칸, 양옆 두 칸까지, 모서리는 더 깎인다)
  return (x, y) => {
    if (x < bx0 || x > bx1 || y < by0 || y > by1) return false;
    if (y === by0 && hash(x, 1, tier) < 0.38) return false;
    if (y === by1 && hash(x, 2, tier) < 0.3) return false;
    const sideCut =
      hash(y, 3, tier) < 0.35 ? 1 : hash(y, 4, tier) < 0.2 ? 2 : 0;
    if (x - bx0 < sideCut || bx1 - x < sideCut) return false;
    const ex = Math.min(x - bx0, bx1 - x);
    const ey = Math.min(y - by0, by1 - y);
    return (
      ex + ey >= 2 + (hash(x < 0 ? 1 : 2, y < 0 ? 1 : 2, tier) < 0.5 ? 1 : 0)
    );
  };
}

/** 판 뒤 은은한 불빛 (몸통 둘레 바깥 몇 칸, 낮은 알파) */
function backGlow(
  cv: PlateCanvas,
  g: ReturnType<typeof geom>,
  col: number,
  a: number,
): void {
  const cx = (g.bx0 + g.bx1) / 2;
  const rx = (g.bx1 - g.bx0) / 2 + 6;
  const ry = (g.by1 - g.by0) / 2 + 7;
  for (let y = g.top; y <= g.y1; y++)
    for (let x = g.x0; x <= g.x1; x++) {
      const yy = y < 0 ? y / (ry + 4) : y / ry;
      const d = ((x - cx) / rx) ** 2 + yy * yy;
      if (d >= 1) continue;
      const k = 1 - d;
      if ((x + y) % 2 && k < 0.25) continue; // 가장자리는 성기게 (픽셀 맛)
      cv.put(x, y, col, a * k);
    }
}

function backTongues(
  tier: BurnTier,
  g: ReturnType<typeof geom>,
  up: number,
): Tongue[] {
  const out: Tongue[] = [];
  const seed = tier * 17;
  if (tier === 1) return out;
  const { bx0, bx1, by0, by1 } = g;
  // 윗변을 따라 판 뒤에서 솟는 혀 (가운데는 조금 낮게 — 위 1위 배지 자리를 차지하지 않게 높이는 up 안)
  const sp = tier === 2 ? 6 : tier === 3 ? 5.5 : 5;
  let i = 0;
  for (let x = bx0 + 3; x <= bx1 - 3; x += sp, i++) {
    const mid = 1 - Math.abs((x - (bx0 + bx1) / 2) / ((bx1 - bx0) / 2));
    const tall = i % 3 === 1 ? 1.08 : i % 3 === 0 ? 0.8 : 0.62;
    const h =
      (up + 1) * (0.85 + 0.2 * hash(i, 1, seed) + 0.1 * (1 - mid)) * tall;
    out.push({
      x: Math.round(x + hash(i, 2, seed) * 2 - 1),
      y: by0 + 1,
      w: tier >= 4 ? 3.6 : 3.3,
      h,
      ph: hash(i, 3, seed),
      amp: 1.2 + hash(i, 4, seed) * 1.2,
      k: 1 + (i % 2),
      k2: 1 + ((i + 1) % 2),
      flick: 0.26,
    });
  }
  // 양끝: 판 아래에서 판을 감싸며 크게 솟는 혀
  const tall = by1 - by0 + up + 1;
  for (const side of [-1, 1]) {
    const ex = side < 0 ? bx0 : bx1;
    const n = tier === 2 ? 2 : 3;
    for (let j = 0; j < n; j++) {
      const off = j * (tier >= 4 ? 4 : 3.5);
      out.push({
        x: ex - side * (1 + off) + side * (j === 0 ? 2 : 0),
        y: by1 + 1,
        w: (tier >= 4 ? 4.2 : 3.6) - j * 0.6,
        h: tall * (1 - j * 0.16) * (0.92 + 0.08 * hash(j, side + 5, seed)),
        ph: hash(j, side + 9, seed),
        amp: 2 + j * 0.5,
        k: 1 + (j % 2),
        k2: 1,
        flick: 0.3,
        cap: 0.88,
      });
    }
  }
  return out;
}

/** 앞 불길: 아랫변을 따라 낮게 · 아래 모서리에서 판 옆 띠를 타고 오르는 혀 */
function frontTongues(tier: BurnTier, g: ReturnType<typeof geom>): Tongue[] {
  const out: Tongue[] = [];
  const seed = tier * 29;
  const { bx0, bx1, by0, by1, c } = g;
  let i = 0;
  for (let x = bx0 + 3; x <= bx1 - 3; x += 6, i++)
    out.push({
      x: x + (i % 2),
      y: by1 + 2,
      w: 1.7,
      h: 3 + hash(i, 1, seed) * 3,
      ph: hash(i, 2, seed),
      amp: 0.8,
      k: 1 + (i % 2),
      k2: 2,
      flick: 0.6,
      cap: 0.82,
    });
  // 옆 띠 (글자 자리 바깥) 아래에서 위로 (소각로는 화구 창이 보이게 없다)
  const hSide = by1 - by0 - 2;
  if (tier !== 4)
    for (const side of [-1, 1]) {
      const band0 = side < 0 ? bx0 + 1 : c.x1 + 2;
      const band1 = side < 0 ? c.x0 - 2 : bx1 - 1;
      const mid = (band0 + band1) / 2;
      out.push({
        x: mid - side,
        y: by1 + 2,
        w: Math.max(1.6, (band1 - band0) / 2.6),
        h: hSide * (tier >= 4 ? 0.95 : 0.8),
        ph: hash(side + 3, 4, seed),
        amp: 1,
        k: 1,
        k2: 1,
        flick: 0.35,
        cap: 0.88,
      });
    }
  return out;
}

/** 몸통 그리기 (단계마다 다른 재질) */
function drawBody(
  cv: PlateCanvas,
  tier: BurnTier,
  g: ReturnType<typeof geom>,
  u: number,
  at: (x: number, y: number) => number,
  inText: (x: number, y: number) => boolean,
): void {
  const { bx0, bx1, by0, by1 } = g;
  // 외곽선 (몸통 바깥 한 칸, 낮 배경에서도 판 모양이 보이게)
  for (let y = by0 - 1; y <= by1 + 1; y++)
    for (let x = bx0 - 1; x <= bx1 + 1; x++) {
      if (at(x, y)) continue;
      if (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1))
        cv.put(x, y, PLATE_INK, tier === 1 ? 215 : 190);
    }
  const pulse = (k: number, ph: number) =>
    0.5 + 0.5 * Math.sin(TAU * (u * k + ph));
  for (let y = by0; y <= by1; y++)
    for (let x = bx0; x <= bx1; x++) {
      const d = at(x, y);
      if (!d) continue;
      const v = clamp01((y - by0) / (by1 - by0));
      let col: number;
      if (tier === 1) {
        // 성냥갑: 붉은 갑 + 금빛 안쪽 줄 + 양끝 마찰면(갈색 점무늬)
        const base = mixc(0x7a2416, 0x3e0e08, v);
        col =
          d === 1
            ? y === by0
              ? 0xb8503a
              : y === by1
                ? 0x2a0804
                : 0x5a1a10
            : base;
        const strip = x - bx0 <= 3 || bx1 - x <= 3;
        if (strip && d > 1) col = (x + y) % 2 ? 0x4a2a1a : 0x2e1a10;
        if (!strip && d === 2 && !inText(x, y)) col = 0xc89a48;
        // 오른쪽 아래가 살짝 그을렸다
        if (bx1 - x <= 6 && by1 - y <= 3 && hash(x, y, 3) < 0.45)
          col = mixc(col, 0x120806, 0.7);
        cv.put(x, y, col);
        continue;
      }
      if (tier === 4) {
        // 강철 소각로: 위 밝고 아래 짙은 강철 + 가장자리는 하얗게 달아오름(청백) + 리벳 + 창살(안에서 하얗게 타는 불)
        col = mixc(0x262a36, 0x0c0d14, v);
        // 테: 위는 밝은 강철, 아래는 짙은 강철 — 윗변은 불에 달아 청백으로 달아오른다
        if (d === 1)
          col =
            y === by0 || (y < by0 + 3 && (x - bx0 < 2 || bx1 - x < 2))
              ? mixc(0x8ae0ff, 0xf0fcff, pulse(2, hash(x >> 2, 1, 4)))
              : mixc(0x9aa2b4, 0x3a4050, v);
        else if (d === 2) col = y < 0 ? 0x5a6276 : 0x2a3040;
        cv.put(x, y, col);
        continue;
      }
      // 숯 널빤지 (2 방화범 · 3 산불 경보)
      const hotA = tier === 2 ? 0xff7a1a : 0xff3a1a;
      const hotB = tier === 2 ? 0xffd060 : 0xffa040;
      const dull = tier === 2 ? 0x6a1a08 : 0x6a0810;
      if (d === 1) {
        // 가장자리: 숯(검게) 칸과 달아오른 칸이 섞여 깜빡인다. 산불 경보는 테 전체가 경보처럼 붉게 숨 쉰다
        // 세 칸 마디로 숯·불씨를 나눈다 (한 칸씩이면 지글거려 보였다)
        const seg =
          y === by0 || y === by1
            ? Math.floor((x - bx0) / 3) * 2 + (y === by0 ? 0 : 1)
            : 500 + Math.floor((y - by0) / 3) * 2 + (x < 0 ? 0 : 1);
        const charred = hash(seg, 8, tier) < 0.3;
        const alarm = tier === 3 ? pulse(2, 0) : 1;
        col = charred
          ? 0x1a0c08
          : mixc(
              hotA,
              hotB,
              pulse(hash(seg, 9, tier) < 0.5 ? 1 : 2, hash(seg, 7, tier)) *
                (0.4 + 0.6 * alarm),
            );
        if (tier === 3 && !charred)
          col = mixc(mixc(0x7a0a10, col, 0.3 + 0.7 * alarm), col, 0.2);
      } else if (d === 2)
        col = mixc(dull, 0x1a0c08, 0.25 + hash(x >> 1, y >> 1, 6) * 0.4);
      else {
        col = mixc(tier === 2 ? 0x22140e : 0x1e0e0e, 0x0c0606, v);
        // 나뭇결 (글자 자리 밖만)
        if (
          !inText(x, y) &&
          (y === by0 + 4 || y === by1 - 4) &&
          hash(x >> 2, y, 5) < 0.5
        )
          col = mixc(col, 0x3a2418, 0.6);
      }
      cv.put(x, y, col);
    }
  if (tier === 4) furnace(cv, g, u, inText);
  if (tier === 2 || tier === 3) cracks(cv, tier, g, u, inText);
}

/** 이글거리는 균열 (옆 띠·윗변·아랫변 띠에서 안쪽으로 몇 칸) */
function cracks(
  cv: PlateCanvas,
  tier: BurnTier,
  g: ReturnType<typeof geom>,
  u: number,
  inText: (x: number, y: number) => boolean,
): void {
  const { bx0, bx1, by0, by1, c } = g;
  const hot =
    tier === 2
      ? [0xff5a10, 0xffb030, 0xfff0a0]
      : [0xe0141e, 0xff6a2a, 0xffd090];
  const starts: [number, number, number, number][] = [
    [bx0 + 1, -3, 1, 0],
    [bx0 + 1, 4, 1, 0],
    [bx1 - 1, -1, -1, 0],
    [bx1 - 1, 5, -1, 0],
    [c.x0 + 6, by0 + 1, 0, 1],
    [c.x1 - 9, by1 - 1, 0, -1],
  ];
  starts.forEach(([sx, sy, dx, dy], j) => {
    let x = sx;
    let y = sy;
    const n = 4 + Math.floor(hash(j, 1, tier) * 3);
    const glow = 0.5 + 0.5 * Math.sin(TAU * (u + j * 0.17));
    for (let k = 0; k < n; k++) {
      if (inText(x, y)) break;
      const lv = k < 2 ? 2 : k < n - 1 ? 1 : 0;
      cv.put(x, y, mixc(hot[Math.max(0, lv - 1)], hot[lv], glow));
      // 다음 칸: 주 방향 + 가끔 옆으로
      const r = hash(j, k + 3, tier);
      if (dx) {
        x += dx;
        if (r < 0.3) y -= 1;
        else if (r > 0.7) y += 1;
      } else {
        y += dy;
        if (r < 0.35) x -= 1;
        else if (r > 0.65) x += 1;
      }
      if (y <= by0 || y >= by1) break;
    }
  });
}

/** 소각로: 양옆 띠에 리벳 둘씩 + 작은 화구 창 (안에서 하얗게 타는 불이 쇠창살 사이로 비친다) */
function furnace(
  cv: PlateCanvas,
  g: ReturnType<typeof geom>,
  u: number,
  inText: (x: number, y: number) => boolean,
): void {
  const { bx0, bx1, by0, by1, c } = g;
  for (const side of [-1, 1]) {
    const b0 = side < 0 ? bx0 + 2 : c.x1 + 2;
    const b1 = side < 0 ? c.x0 - 2 : bx1 - 2;
    // 리벳 (네 모서리 쪽)
    for (const ry of [by0 + 2, by1 - 2]) {
      const rx = side < 0 ? b0 : b1;
      cv.put(rx, ry, 0xc0c8d8);
      cv.put(rx + 1, ry, 0x6a7282);
      cv.put(rx, ry + 1, 0x3a404c);
    }
    // 화구 창: 띠 가운데 세로로 긴 둥근 창, 테 짙은 쇠 + 안은 흰 → 노랑 → 주황 불, 쇠창살 둘
    const cx = Math.round((b0 + b1) / 2);
    const hw = Math.max(1, Math.floor((b1 - b0 - 2) / 2));
    for (let y = -5; y <= 5; y++)
      for (let x = cx - hw - 1; x <= cx + hw + 1; x++) {
        if (inText(x, y)) continue;
        const ex = Math.abs(x - cx) / (hw + 1);
        const ey = Math.abs(y) / 6;
        const r = ex * ex + ey * ey;
        if (r > 1.05) continue;
        if (r > 0.62) {
          cv.put(x, y, 0x0a0b10, 235);
          continue;
        }
        const f = 0.5 + 0.5 * Math.sin(TAU * (u * 2 + y / 6 + x * 0.2));
        const heat = clamp01(1 - r * 1.3 + 0.25 * f);
        cv.put(
          x,
          y,
          heat > 0.7
            ? 0xffffff
            : heat > 0.45
              ? 0xfff0a0
              : heat > 0.25
                ? 0xffb040
                : 0xe0601a,
        );
      }
    for (const bx of [cx - 1, cx + 1])
      for (let y = -4; y <= 4; y++)
        if (!inText(bx, y) && Math.abs(bx - cx) <= hw)
          cv.put(bx, y, 0x2a2e3a, 230);
  }
}

/** 성냥: 판 오른쪽에 기대 선 성냥 한 개비 + 작은 성냥불 (+ 가는 연기 한 줄) */
function matchFlame(
  cv: PlateCanvas,
  g: ReturnType<typeof geom>,
  u: number,
): void {
  const bx = g.bx1 + 2;
  const by = g.by1;
  // 성냥개비: 아래 (bx, by) → 위 (bx + 4, g.by0 + 1)
  const tx = bx + 4;
  const ty = g.by0 + 1;
  const n = by - ty;
  for (let k = 0; k <= n; k++) {
    const x = Math.round(bx + ((tx - bx) * k) / n);
    const y = by - k;
    cv.put(x - 1, y, PLATE_INK, 200);
    cv.put(x + 1, y, PLATE_INK, 200);
    cv.put(x, y, k % 3 === 0 ? 0xc89a5a : 0xf0d49a);
  }
  // 성냥 머리 (빨간 알, 반쯤 타서 검게)
  for (const [dx, dy, col] of [
    [0, -1, 0x2a0c08],
    [1, -1, 0x6a1a10],
    [-1, 0, 0x8a2216],
    [0, 0, 0xc8342a],
    [1, 0, 0x8a2216],
  ] as const)
    cv.put(tx + dx, ty + dy, col);
  for (const [dx, dy] of [
    [0, -2],
    [1, -2],
    [-1, -1],
    [2, -1],
    [-2, 0],
    [2, 0],
  ])
    cv.put(tx + dx, ty + dy, PLATE_INK, 150);
  // 작은 성냥불
  const F = new Field(cv);
  tongue(
    F,
    {
      x: tx,
      y: ty - 1,
      w: 2.6,
      h: 7,
      ph: 0.1,
      amp: 0.9,
      k: 1,
      k2: 2,
      flick: 0.35,
    },
    u,
    1,
  );
  paint(cv, F, SPECS[1].flame, u, { seed: 3, noise: 0.25 });
}

/** 산불 경보: 양끝 판 옆에 서서 타는 소나무 (검은 실루엣 + 빨갛게 탄 가장자리) */
function pines(cv: PlateCanvas, g: ReturnType<typeof geom>, u: number): void {
  for (const side of [-1, 1]) {
    const cx = side < 0 ? g.bx0 - 6 : g.bx1 + 6;
    const base = g.by1;
    // 줄기
    for (let y = base; y >= base - 3; y--) cv.put(cx, y, 0x0e0806);
    // 세 겹 잎 (위로 좁아짐)
    const tiers: [number, number, number][] = [
      [base - 3, 4, 4],
      [base - 7, 3, 4],
      [base - 11, 2, 4],
    ];
    for (const [yb, hw, hgt] of tiers)
      for (let r = 0; r < hgt; r++) {
        const w = Math.round(hw * (1 - r / hgt));
        for (let x = -w; x <= w; x++) {
          const edge = Math.abs(x) === w || r === 0;
          const glow =
            0.5 +
            0.5 * Math.sin(TAU * (u * 2 + x * 0.3 + r * 0.2 + side * 0.25));
          cv.put(
            cx + x,
            yb - r,
            edge ? mixc(0x8a0a10, 0xff5a20, glow) : 0x120806,
          );
        }
      }
    cv.put(
      cx,
      base - 15,
      mixc(0xff5a20, 0xffd080, 0.5 + 0.5 * Math.sin(TAU * u * 2)),
    );
  }
}

/** 소나무를 감싸는 불 (판 뒤 불 판에 같이) */
function treeTongues(g: ReturnType<typeof geom>, hk: number): Tongue[] {
  const out: Tongue[] = [];
  for (const side of [-1, 1]) {
    const cx = side < 0 ? g.bx0 - 6 : g.bx1 + 6;
    out.push({
      x: cx - 2,
      y: g.by1 + 1,
      w: 3.2,
      h: 20 * hk,
      ph: side < 0 ? 0.2 : 0.7,
      amp: 2,
      k: 1,
      k2: 1,
      flick: 0.35,
      cap: 0.8,
    });
    out.push({
      x: cx + 2,
      y: g.by1 + 1,
      w: 3,
      h: 17 * hk,
      ph: side < 0 ? 0.55 : 0.05,
      amp: 2,
      k: 2,
      k2: 1,
      flick: 0.4,
      cap: 0.8,
    });
  }
  return out;
}

/** 재 (회색 조각이 천천히 오른다) */
function ash(
  cv: PlateCanvas,
  u: number,
  g: ReturnType<typeof geom>,
  up: number,
): void {
  for (let j = 0; j < 5; j++) {
    const s = fr(u + hash(j, 2, 77));
    const x = Math.round(
      g.x0 +
        3 +
        hash(j, 1, 77) * (g.x1 - g.x0 - 6) +
        2 * Math.sin(TAU * (s + hash(j, 3, 77))),
    );
    const y = Math.round(g.by0 - 2 - s * (up - 2));
    const a = Math.sin(s * Math.PI);
    cv.put(x, y, 0x8a8480, 200 * a);
    if (j % 2) cv.put(x + 1, y, 0x5a5450, 160 * a);
  }
}

/** 태양: 끓는 플라스마 판 + 백열 테 + 금빛 코로나 + 홍염 고리 + 열 아지랑이 */
function drawSun(
  cv: PlateCanvas,
  g: ReturnType<typeof geom>,
  u: number,
  at: (x: number, y: number) => number,
): void {
  const pal = SPECS[5].flame;
  const R = g.by1;
  const cx0 = g.c.x0 + 3;
  const cx1 = g.c.x1 - 3;
  const up = g.by0 - g.top;
  const sideL = cx0 - R - g.x0;
  // 1) 뒤 빛 (따뜻한 금빛 — 세기가 넘실대며 둘레가 열로 일렁인다)
  backGlow(cv, g, 0xffa020, 70 + 30 * Math.sin(TAU * u * 2));
  // 2) 코로나: 몸통 둘레에서 바깥으로 곧게 뻗는 빛살 (긴 것·짧은 것 번갈아, 길이가 넘실) + 둘레를 감싸는 빛 띠
  const Ltop = cx1 - cx0;
  const P = 2 * Ltop + 2 * Math.PI * R;
  const N = Math.max(8, Math.round(P / 5.5) & ~1);
  const lam = P / N;
  const F = new Field(cv);
  for (let y = g.top; y <= g.y1; y++)
    for (let x = g.x0; x <= g.x1; x++) {
      const qx = x < cx0 ? cx0 : x > cx1 ? cx1 : x;
      const dx = x - qx;
      const dy = y;
      const r = Math.hypot(dx, dy);
      const d = r - R;
      if (d <= 0) continue;
      const ny = r > 0 ? dy / r : 0;
      // 둘레 위치 (윗변 왼→오, 오른쪽 반원, 아랫변 오→왼, 왼쪽 반원)
      let sp: number;
      if (dx === 0) sp = dy < 0 ? x - cx0 : Ltop + Math.PI * R + (cx1 - x);
      else if (dx > 0) sp = Ltop + (Math.atan2(dy, dx) + Math.PI / 2) * R;
      else
        sp =
          2 * Ltop +
          Math.PI * R +
          pm2(Math.atan2(dy, dx) - Math.PI / 2, TAU) * R;
      // 그 방향 빛살 길이 바탕 (위 = up, 옆 = sideL, 아래 = down)
      const base =
        ny < 0 ? sideL + (up - sideL) * -ny : sideL + (g.y1 - R - sideL) * ny;
      const k = Math.round(sp / lam);
      const off = Math.abs(sp - k * lam);
      const long = k % 2 === 0;
      const L =
        base *
        (long ? 1 : 0.62) *
        (0.78 +
          0.22 * Math.sin(TAU * (u * (1 + (k % 3 === 0 ? 1 : 0)) + k * 0.37)));
      const hw = (long ? 2.8 : 2) * (1 - Math.min(1, d / Math.max(1, L)));
      let i = 0;
      if (d < L && off <= hw + 0.3)
        i = Math.pow(1 - d / L, 0.55) * (1 - (0.5 * off) / (hw + 0.5));
      // 빛살 사이를 메우는 넘실대는 불꽃 코로나 (빛살 길이의 절반쯤)
      const soft = base * (0.42 + 0.1 * Math.sin(TAU * (u * 2 + sp / 13)));
      if (d < soft) i = Math.max(i, 0.62 * Math.pow(1 - d / soft, 0.7));
      // 둘레 빛 띠 (2~3px, 숨 쉰다)
      const ring = 2.2 + 0.8 * Math.sin(TAU * u * 2);
      if (d < ring + 1) i = Math.max(i, 0.95 - (d / (ring + 1)) * 0.55);
      if (i > 0) F.add(x, y, i);
    }
  paint(cv, F, pal, u, { seed: 55, noise: 0.18 });
  // 3) 홍염 고리 (윗변에서 솟아 휘는 플라스마 — 셋, 높이가 숨 쉰다)
  const proms: [number, number, number, number][] = [
    [cx0 - 4, 6, 0.0, 1],
    [cx1 + 4, 6, 0.5, 1],
  ];
  for (const [px, pr, ph, k] of proms) {
    const hp = Math.min(
      up - 4,
      (up - 6) * (0.6 + 0.4 * Math.sin(TAU * (u * k + ph))),
    );
    const lean = Math.sin(TAU * (u + ph)) * 1.2;
    const footY =
      px < cx0 || px > cx1
        ? Math.round(
            -Math.sqrt(Math.max(0, R * R - (px - (px < cx0 ? cx0 : cx1)) ** 2)),
          )
        : -R;
    // 바깥 주황 → 안 노랑 → 가운데 흰 (두께 3px 고리)
    for (const [off, col, al] of [
      [1.2, pal[1], 230],
      [0.6, pal[2], 255],
      [0, pal[3], 255],
    ] as const)
      for (let a = 0; a <= 48; a++) {
        const t = (a / 48) * Math.PI;
        const x = px + (pr + off) * Math.cos(t) + lean * Math.sin(t);
        const y = footY - (hp + off) * Math.sin(t);
        cv.put(x, y, off === 0 && Math.sin(t) > 0.85 ? pal[5] : col, al);
      }
  }
  // 4) 몸통: 백열 테 → 금 → 주황 → 끓는 짙은 플라스마 (글자 둘레는 짙게 — 글자가 또렷하게)
  for (let y = g.by0 - 1; y <= g.by1 + 1; y++)
    for (let x = g.bx0 - 1; x <= g.bx1 + 1; x++) {
      const d = at(x, y);
      if (!d) {
        if (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1))
          cv.put(x, y, 0xffd060, 200);
        continue;
      }
      let col: number;
      if (d === 1) col = 0xffffff;
      else if (d === 2)
        col = mixc(
          0xfff0a0,
          0xffffff,
          0.5 + 0.5 * Math.sin(TAU * (u * 2 + x / 11)),
        );
      else if (d === 3) col = 0xffc030;
      else if (d === 4) col = 0xe86a10;
      else {
        // 쌀알무늬 (끓는 플라스마 — 두 장마다 바뀐다)
        const v = clamp01((y + R) / (2 * R));
        col = mixc(0x5a1606, 0x2a0602, v);
        const gr = hash(x >> 1, y >> 1, Math.floor(u * 6));
        if (gr < 0.22) col = mixc(col, 0x8a2a0a, 0.6);
        else if (gr > 0.9) col = mixc(col, 0x1a0400, 0.6);
      }
      cv.put(x, y, col);
    }
  // 5) 테에서 튀어나가는 플라스마 불똥 (빛살 방향으로)
  for (let j = 0; j < 14; j++) {
    const s = fr(u * (1 + (j % 2)) + hash(j, 1, 91));
    const ang =
      -Math.PI * (0.05 + 0.9 * hash(j, 2, 91)) +
      (j % 4 === 0 ? Math.PI * 0.9 * (hash(j, 5, 91) - 0.5) : 0);
    const qx = Math.cos(ang) < 0 ? cx0 : cx1;
    const span = j % 3 === 0 ? 0 : (hash(j, 3, 91) - 0.5) * (cx1 - cx0);
    const ox = Math.abs(Math.cos(ang)) > 0.5 ? qx : (cx0 + cx1) / 2 + span;
    const dist = R + 1 + s * (up - 2) * (Math.sin(-ang) > 0.3 ? 1 : 0.7);
    const x = Math.round(ox + Math.cos(ang) * dist);
    const y = Math.round(Math.sin(ang) * dist);
    const life = 1 - s;
    if (life < 0.1 || y > g.y1) continue;
    cv.put(
      x,
      y,
      life > 0.6 ? 0xffffff : life > 0.3 ? pal[4] : pal[3],
      255 * Math.min(1, life * 1.7),
    );
  }
}

/** 이글거리는 쇳물 글자 색 (글자마다 네 귀퉁이). u = 한 바퀴 안 차례 */
export function burnTints(
  tier: BurnTier,
  n: number,
  u: number,
  still: boolean,
): Tint4[] {
  const P: Readonly<
    Record<
      BurnTier,
      { top: number; botA: number; botB: number; hi: number; sweep: boolean }
    >
  > = {
    1: {
      top: 0xfff4dc,
      botA: 0xf2b26a,
      botB: 0xf2b26a,
      hi: 0xfff4dc,
      sweep: false,
    },
    2: {
      top: 0xfff2a0,
      botA: 0xff6a10,
      botB: 0xff3a08,
      hi: 0xffffff,
      sweep: false,
    },
    3: {
      top: 0xfff8c8,
      botA: 0xff5a1a,
      botB: 0xff2a10,
      hi: 0xffffff,
      sweep: false,
    },
    4: {
      top: 0xffffff,
      botA: 0x6ad8ff,
      botB: 0x3a9aff,
      hi: 0xffffff,
      sweep: true,
    },
    5: {
      top: 0xffffff,
      botA: 0xffc830,
      botB: 0xff9a18,
      hi: 0xffffff,
      sweep: true,
    },
  };
  const p = P[tier];
  const uu = still ? 0 : u;
  const sw = still || !p.sweep ? -99 : uu * (n + 6) - 3;
  const out: Tint4[] = [];
  const edge = (i: number) => {
    const w =
      0.5 + 0.5 * Math.sin(TAU * (uu * (tier === 1 ? 0 : 1) - i * 0.18));
    return mixc(p.botA, p.botB, w);
  };
  for (let i = 0; i < n; i++) {
    const d = Math.abs(i - sw);
    const hi = d < 0.8 ? 1 : d < 1.6 ? 0.45 : 0;
    const top = mixc(p.top, p.hi, hi);
    out.push([
      top,
      top,
      mixc(edge(i), 0xffffff, hi * 0.5),
      mixc(edge(i + 1), 0xffffff, hi * 0.5),
    ]);
  }
  return out;
}

/** 판 텍스처 이름 (같은 단계·글자면 아바타끼리 같이 쓴다) */
export const burnKey = (
  tier: BurnTier,
  ink: number,
  phase: number,
  maxH = 0,
): string => `tb1|${tier}|${ink}|${maxH}|${phase}`;
