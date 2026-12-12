import type { GearM, GearView } from "./avatarGear";
import { Grid, mix, type Color } from "./pixel";
import { bodyTier } from "@tomb/protocol";
import {
  bigBody,
  eyes,
  FIT_X0,
  FIT_X1,
  FIT_Y1,
  objectBody,
  safe,
  SAFE_TOP,
  type SsItem,
} from "./seasonSetKit";

// 12/5 「달물결 심해」 심해 레이스 주간 1위 머리 3종 (protocol items.ts dp_* — 1위가 한 주 빌려 입는다, 다른 레이스 모자와 달리 기본 염색).
// 시안(~/Desktop/목요일작업/심해시안/레이스 — work/dvBase.ts·gear.ts, heads_lineup·head_*_sheet·head_dye·head_clipcheck)을 그대로 옮겼다.
//  dp_helmet_gold 금빛 놋쇠 잠수모 (심해 깊이 1위): 금 돔 투구 + 앞 둥근 창 + 이마 진주 + 정수리 초롱아귀 미끼등(청록 빛) + 진주 리벳 목 깃
//  dp_stamp_hat   초롱 결재 도장 모자 (결재권자 피해량 1위): 남색 원통 도장 모자 + 상아 손잡이 + 붉은 인주 밑단 + 앞 「반려」 붉은 인장 + 옆에 매단 청사초롱
//  dp_duo_crown   심해 전결 진주관 (2관왕): 심연 청록 벨벳 금관 — 이마 띠에 둥근 잠수 창 셋, 가운데 붉은 전결 인장 위 큰 진주, 양 끝 미끼등, 옆 지느러미 + 진주 줄 붉은 인장 목걸이
// 염색 = 천·금속 4톤만 (DEEP_RACE_TONES — gearDye GEAR_DYE_REGIONS와 같아야 한다: deepRaceGear.test). 진주·미끼등·인주·상아·청사초롱·금 띠는 다른 색 계열이라 그대로.
// 규칙은 officeWearGear와 같다 (도우미는 그 파일 것을 복사 — 시트 칸(20×28) 밖·가장자리 1px에 닿으면 adapt가 한 단계씩 줄여 다시 그린다).
// 잘림 검사: deepRaceGear.test.ts (칸 둘레 지킴 끔 · 17몸 × 4방향 × 28열).

type V = GearView;
type FB = string;
type T = { hi: Color; c: Color; lo: Color; deep: Color };

/** 잘림 검사용: 칸 밖이라 버려진 칠 */
export const CLIP = { drops: [] as [number, number][], viol: 0, soft: 0 };
/** 지금 그리는 프레임의 동작 묶음 (deepRaceGearBeginFrame이 프레임마다 정한다) */
export const CTX = { group: "" };
let BIG = false;
let KING = false;
let TIER = 0;
const shearAt = (y: number) =>
  (BIG && CTX.group === "act" ? Math.round(Math.max(0, 26 - y) / 8) : 0) +
  (KING && y >= 18 ? 4 : 0) +
  TIER;
const ring = (x: number, y: number) =>
  x <= FIT_X0 + 1 + shearAt(y) ||
  x >= FIT_X1 - 1 - shearAt(y) ||
  y >= FIT_Y1 - 1;
/** 지금 그리는 꾸미기의 줄임 단계 (0 = 원래 크기) */
let SH = 0;
function fit(g: Grid, edge = true): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => {
      x |= 0;
      y |= 0;
      if (x >= FIT_X0 && x <= FIT_X1 && y <= FIT_Y1 && y >= SAFE_TOP) {
        if (edge && ring(x, y) && !g.filled(x, y)) {
          CLIP.drops.push([x, y]);
          CLIP.viol++;
          return;
        }
        return set(x, y, c, a);
      }
      CLIP.drops.push([x, y]);
      CLIP.viol++;
    },
  });
}
export const STICKY = new Map<string, number>();
/** 칸 밖·가장자리에 닿으면 처음 상태로 되돌리고 한 단계 줄여 다시 (raftGear adapt와 같다) */
function adapt<A extends unknown[]>(
  fn: (...a: A) => void,
  key = "",
  opt: { layer?: boolean } = {},
): (...a: A) => void {
  return (...a: A) => {
    const body =
      (a
        .slice(4)
        .filter((x) => typeof x === "string")
        .pop() as string) ?? "";
    const sk = `${key}|${body}|${a[1]}|${a[4] === "back" || a[4] === "front" ? a[4] : ""}|${CTX.group}`;
    const g = a[0] as Grid;
    const snap = g.px.slice();
    const d0 = CLIP.drops.length;
    BIG = bigBody(a[3] as string);
    // 손 칸 그림은 빈 레이어에 맨 나중에 그려 얹는다 → 왕관 외형 담비털 망토(나중에 퍼지는 몸통 덧그림)와 상관없다
    KING = !opt.layer && a.includes("king");
    TIER = a.some((v) => typeof v === "string" && bodyTier(v) !== null) ? 1 : 0;
    for (let s = STICKY.get(sk) ?? 0; s <= 10; s++) {
      g.px.set(snap);
      CLIP.drops.length = d0;
      const v0 = CLIP.viol;
      SH = s;
      fn(...a);
      if (CLIP.viol === v0) break;
    }
    if (SH > (STICKY.get(sk) ?? 0)) STICKY.set(sk, SH);
    SH = 0;
    BIG = false;
    KING = false;
    TIER = 0;
  };
}
/** 몸 뒤 빈칸에만 (칸 밖 칠은 CLIP에 남긴다) */
const brush = (g: Grid) => fit(safe(g));
/** 작은 장식용 붓: 칸 끝·가장자리 빈 칸이면 그 한 점만 조용히 뺀다 */
function soft(g: Grid): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => {
      x |= 0;
      y |= 0;
      if (
        x < FIT_X0 ||
        x > FIT_X1 ||
        y > FIT_Y1 ||
        y < SAFE_TOP ||
        (ring(x, y) && !g.filled(x, y))
      ) {
        CLIP.soft++;
        return;
      }
      set(x, y, c, a);
    },
  });
}
const neckY = (m: GearM, fb: FB) =>
  fb === "round"
    ? Math.round(m.hy) + 2
    : fb === "sheet"
      ? Math.round(m.hy) + 4
      : m.neck;
const half = (fb: FB, body: string) =>
  (fb === "tall" ? 3 : 4) + (objectBody(body) ? 1 : 0);

// ── 머리 3종 ──
/** 염색되는 4톤 [빛 · 바탕 · 그늘 · 가장 짙은 선] — 잠수모 금속 · 도장 모자 원통 천 · 진주관 벨벳 */
export const DP: Readonly<Record<"helm" | "hat" | "duo", T>> = {
  helm: { hi: 0xfff2a8, c: 0xf4c63c, lo: 0xc98e1c, deep: 0x84540e },
  hat: { hi: 0x7e90e6, c: 0x4a5cb6, lo: 0x35438e, deep: 0x222b62 },
  duo: { hi: 0x6fd8cc, c: 0x2a9a9c, lo: 0x1d6e7a, deep: 0x134652 },
};
const PEARL = 0xfff8f4,
  PEARL_LO = 0xe8c8d8;
const LURE = 0xc8fff2,
  LURE_C = 0x52f0d8,
  LURE_D = 0x1fa8a0,
  STALK = 0x4a3a4c;
const GLASS2 = 0x7ee6f2;
const SILVER = 0xe8ecf2;
const INKR = 0xe8343c,
  INKR_LO = 0xa81c2a,
  INKR_HI = 0xff7a7a;
const IVORY = 0xf8f0dc,
  IVORY_LO = 0xd8c8a4,
  IVORY_D = 0xa8946c;
const LGOLD = 0xf6c83a,
  LGOLD_HI = 0xfff4b0,
  LGOLD_LO = 0xb8841a,
  LGOLD_M = 0xe0a828;
const LANT_R = 0xe0343c,
  LANT_B = 0x3a7ad8,
  LANT_Y = 0xfff0a0,
  LANT_O = 0xffc040;

/** 미끼등: (x,y) = 등 왼쪽 위, 2×2 (빛 · 빛 · 빛 · 그늘) */
function lure(s: Grid, x: number, y: number): void {
  s.set(x, y, LURE);
  s.set(x + 1, y, LURE_C);
  s.set(x, y + 1, LURE_C);
  s.set(x + 1, y + 1, LURE_D);
}

/** 이 칸에 칠해도 되나 (fit과 같은 규칙) */
const roomAt = (g: Grid, x: number, y: number) =>
  x >= FIT_X0 &&
  x <= FIT_X1 &&
  y <= FIT_Y1 &&
  y >= SAFE_TOP &&
  (!ring(x, y) || g.filled(x, y));
function dpHelmetHead(g0: Grid, v: V, m: GearM, fb: FB): void {
  const B = DP.helm;
  const before = g0.px.slice();
  const g = brush(g0);
  const s = soft(g0);
  const { cx, hy } = m;
  const big = bigBody(fb);
  const wet = CTX.group === "water";
  // 돔은 모든 몸·동작에서 머리보다 한 칸 크게 (물속만 머리 안). 기운 칸에 걸리는 줄 끝만 roomAt으로 한 칸 안으로
  const grow = wet ? 0 : 1;
  const rx = m.rx + grow,
    ry = m.ry + grow;
  const yTop = Math.ceil(hy - ry);
  const yBot = (big ? Math.round(hy) + 1 : m.neck - 1) - (wet ? 2 : 0);
  const rows = new Map<number, [number, number]>();
  for (let y = yTop; y <= yBot; y++) {
    const d = (y + 0.5 - hy) / ry,
      ad = Math.abs(d);
    const h =
      ad >= 1
        ? y > hy
          ? rx * 0.75
          : 0
        : rx * Math.pow(1 - Math.pow(ad, 2.6), 1 / 2.6);
    if (h < 0.6) continue;
    let a = Math.round(cx - h),
      b = Math.round(cx + h) - 1;
    // 동작마다 기운 칸(큰 몸 뛰기·옆 달리기·왕관 망토)에 끝 칸이 걸리면 그 줄만 한 칸 안으로 — 돔 크기는 그대로, 끝은 다시 짙은 테
    while (a < b && !roomAt(g0, a, y)) a++;
    while (b > a && !roomAt(g0, b, y)) b--;
    rows.set(y, [a, b]);
    for (let x = a; x <= b; x++) {
      const lx = (x + 0.5 - cx) / rx,
        ly = (y + 0.5 - hy) / ry;
      const l = -lx * 0.6 - ly * 0.8;
      let c = l > 0.5 ? B.hi : l > -0.15 ? B.c : l > -0.6 ? B.lo : B.deep;
      if (x === b || y === yBot) c = B.deep;
      if (wet && !g0.filled(x, y)) continue;
      // 12/12 기운 칸 안쪽에 걸린 한 칸도 건너뛴다 (서핑 해달 유령 환호 — 줄 끝만 당겨서는 남던 칸)
      if (!roomAt(g0, x, y)) continue;
      g.set(x, y, c);
    }
  }
  // 정수리 초롱아귀 미끼등: 위 여백만큼 줄기를 세우고 끝에 청록 등 (여백이 없으면 투구 앞 이마에 등만)
  const room = yTop - SAFE_TOP; // 투구 위 빈 줄 수
  const fwd = v === "side" ? 1 : v === "up" ? -1 : 1;
  if (!wet) {
    if (room >= 3) {
      const st = Math.min(2, room - 2) - Math.min(SH, 1);
      const sx = v === "side" ? cx : cx - 1;
      for (let k = 1; k <= st; k++) s.set(sx, yTop - k, STALK);
      const by = yTop - st - 2;
      // 줄기 끝이 앞으로 굽어 등이 매달린다
      s.set(sx + (fwd > 0 ? 0 : 0), by + 1, STALK);
      lure(s, fwd > 0 ? sx + 1 : sx - 2, by);
    } else if (room >= 2) {
      lure(s, v === "side" ? cx + 1 : cx, yTop - 2);
      s.set(v === "side" ? cx : cx - 1, yTop - 1, STALK);
    }
  }
  // 기운 칸에 걸리는 장식 칸은 건너뛴다 (돔 줄 끝을 한 칸 안으로 당긴 것과 같은 규칙)
  const gs = (x: number, y: number, c: Color) => {
    if (roomAt(g0, x, y)) g.set(x, y, c);
  };
  // 목 깃: 금 + 진주 리벳
  const cy = big ? yBot + 1 : m.neck;
  const ch = (big ? 3 : half(fb, "hood")) + 1;
  let ca = v === "side" ? cx - ch + 1 : cx - ch;
  let cb = cx + ch - 1;
  while (ca < cb && !roomAt(g0, ca, cy)) ca++;
  while (cb > ca && !roomAt(g0, cb, cy)) cb--;
  if (!wet)
    for (let x = ca; x <= cb; x++)
      gs(
        x,
        cy,
        x === ca
          ? B.hi
          : x >= cb - 1
            ? B.deep
            : (x - ca) % 2 === 1
              ? PEARL
              : B.lo,
      );
  const orig = (x: number, y: number) => {
    const p = before[y * g0.w + x];
    return p & 255 ? p >>> 8 : B.deep;
  };
  const glass = (x: number, y: number, k = 0.55) =>
    gs(x, y, mix(orig(x, y), GLASS2, k));
  if (v === "up") {
    for (let y = yTop + 1; y < yBot; y++) gs(cx - 1, y, B.lo);
    const hy2 = Math.round(hy);
    // 등 쪽 둥근 옆 창 둘
    s.set(cx - 3, hy2, GLASS2);
    s.set(cx + 2, hy2, GLASS2);
    s.set(cx - 3, hy2 + 1, B.deep);
    s.set(cx + 2, hy2 + 1, B.deep);
    return;
  }
  const e = eyes(fb, v, m);
  if (v === "side") {
    const ex = e.xs[0];
    const l = ex - 2,
      r = Math.min(ex + 1, (rows.get(e.y)?.[1] ?? ex + 1) - 1);
    for (let y = e.y - 2; y <= e.y + 2; y++)
      for (let x = l - 1; x <= r + 1; x++) {
        const inside = x >= l && x <= r && y >= e.y - 1 && y <= e.y + 1;
        const corner =
          (x === l - 1 || x === r + 1) && (y === e.y - 2 || y === e.y + 2);
        if (corner) continue;
        if (inside) glass(x, y);
        else gs(x, y, x === r + 1 || y === e.y + 2 ? B.deep : B.lo);
      }
    gs(l, e.y - 1, 0xffffff);
    // 옆 둥근 창 (귀 자리)
    const sx = cx - 2;
    if (g0.filled(sx, e.y)) {
      s.set(sx, e.y, GLASS2);
      s.set(sx, e.y - 1, SILVER);
    }
    // 이마 진주
    if (rows.has(e.y - 3)) s.set(Math.min(r, ex), e.y - 3, PEARL);
    return;
  }
  const [a0, b0] = [e.xs[0], e.xs[e.xs.length - 1]];
  const l = a0 - 1,
    r = b0 + 1;
  for (let y = e.y - 2; y <= e.y + 2; y++)
    for (let x = l - 1; x <= r + 1; x++) {
      const inside = x >= l && x <= r && y >= e.y - 1 && y <= e.y + 1;
      const corner =
        (x === l - 1 || x === r + 1) && (y === e.y - 2 || y === e.y + 2);
      if (corner) continue;
      if (inside) glass(x, y);
      else
        gs(
          x,
          y,
          y === e.y - 2 && x === l
            ? B.hi
            : x === r + 1 || y === e.y + 2
              ? B.deep
              : B.lo,
        );
    }
  gs(l, e.y - 1, 0xffffff);
  gs(l + 1, e.y - 1, mix(0xffffff, GLASS2, 0.5));
  // 창 위 이마 진주 (2칸) + 창 양옆 진주 리벳
  const py = e.y - 3;
  if (rows.has(py) && py > yTop) {
    s.set(cx - 1, py, PEARL);
    s.set(cx, py, PEARL_LO);
  }
  for (const bx of [l - 2, r + 2])
    if ((g0.get(bx, e.y) & 255) === 255) s.set(bx, e.y, PEARL);
}

/** 초롱 결재 도장 모자 */
function dpStampHead(g0: Grid, v: V, m: GearM, fb: FB, top: number): void {
  const T = DP.hat;
  const g = brush(g0);
  const s = soft(g0);
  const { cx } = m;
  const rx = Math.round(m.rx);
  const room = top - SAFE_TOP; // 머리 윗면 위 빈 줄
  // 원통 높이 (몸통 줄) · 손잡이
  const body = Math.max(1, Math.min(4, room - 2) - SH);
  const knob = Math.max(0, Math.min(2, room - body - 1));
  const hw = Math.min(rx, 5) - 1 - (SH >= 3 ? 1 : 0); // 원통 반폭 (도장처럼 머리보다 좁게)
  const a = cx - hw,
    b = cx + hw - 1;
  // 붉은 인주 밑단 (머리 윗면 줄, 원통보다 한 칸 넓게)
  const by = top;
  for (let x = a - 1; x <= b + 1; x++)
    g.set(x, by, x === a - 1 ? INKR_HI : x >= b ? INKR_LO : INKR);
  // 인주가 이마로 한 방울
  if (v === "down") s.set(cx + 1, by + 1, INKR);
  // 원통 몸통 (천 4톤: 왼 빛 · 바탕 · 오른 그늘 · 끝 가장 짙게) + 금 띠
  for (let j = 1; j <= body; j++) {
    const y = by - j;
    for (let x = a; x <= b; x++) {
      let c = x === a ? T.hi : x === b ? T.deep : x === b - 1 ? T.lo : T.c;
      if (j === 1) c = x === a ? LGOLD_HI : x >= b - 1 ? LGOLD_LO : LGOLD;
      g.set(x, y, c);
    }
  }
  // 윗면 테
  const ty = by - body - 1;
  if (ty >= SAFE_TOP)
    for (let x = a + 1; x <= b - 1; x++)
      g.set(x, ty, x === a + 1 ? T.hi : x >= b - 1 ? T.lo : T.c);
  // 상아 손잡이 (도장 머리)
  if (knob >= 1) {
    const ky = ty - 1;
    for (let x = cx - 2; x <= cx + 1; x++)
      g.set(x, ky, x === cx - 2 ? IVORY : x === cx + 1 ? IVORY_D : IVORY_LO);
    if (knob >= 2) {
      g.set(cx - 1, ky - 1, IVORY);
      g.set(cx, ky - 1, IVORY_LO);
    }
  }
  // 앞: 「반려」 붉은 인장 (원통 가운데 3×2 — 흰 획)
  if (v === "down" && body >= 2) {
    const sy = by - body;
    const sh = Math.min(2, body - 1);
    for (let j = 0; j < sh; j++)
      for (let x = cx - 2; x <= cx; x++)
        g.set(x, sy + j, (j + x) % 2 === 0 && j === 0 ? 0xfff4f0 : INKR);
    if (sh === 2) {
      g.set(cx - 1, sy + 1, 0xfff4f0);
    }
  } else if (v === "side" && body >= 2) {
    const sy = by - body;
    g.set(b - 2, sy, INKR);
    g.set(b - 1, sy, INKR_LO);
    if (body >= 3) {
      g.set(b - 2, sy + 1, INKR_LO);
      g.set(b - 1, sy + 1, 0xfff4f0);
    }
  } else if (v === "up" && body >= 2) {
    g.set(cx - 1, by - body, T.lo); // 등 쪽 이음매
  }
  // 청사초롱 3×4 + 술: 원통 옆 금 고리에 매달린다 (앞 = 보는 쪽 오른편, 옆 = 앞쪽, 뒤 = 왼편). 칸 둘레에 닿으면 원통 쪽으로 한 칸씩 붙인다
  const dir = v === "up" ? -1 : 1;
  const hookY = by - body;
  const ly = hookY + 1;
  const LW = 3;
  const free = (x: number, y: number) =>
    x >= FIT_X0 &&
    x <= FIT_X1 &&
    y <= FIT_Y1 &&
    y >= SAFE_TOP &&
    (!ring(x, y) || g0.filled(x, y));
  let lx = dir > 0 ? b + 1 : a - LW;
  for (let k = 0; k < 4; k++) {
    let ok = true;
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < LW; i++) if (!free(lx + i, ly + j)) ok = false;
    if (ok) break;
    lx -= dir;
  }
  const L = soft(g0);
  const hx = dir > 0 ? lx + 1 : lx + 1;
  L.set(hx, hookY, LGOLD_HI);
  L.set(dir > 0 ? lx : lx + LW - 1, hookY, LGOLD);
  // 빨간 머리 · 불빛 두 줄 (가운데 가장 밝게) · 파란 아래 · 빨간 술
  for (let i = 0; i < LW; i++)
    L.set(lx + i, ly, i === LW - 1 ? INKR_LO : LANT_R);
  L.set(lx, ly + 1, LANT_O);
  L.set(lx + 1, ly + 1, LANT_LIGHT);
  L.set(lx + 2, ly + 1, LANT_O);
  L.set(lx, ly + 2, LANT_O);
  L.set(lx + 1, ly + 2, LANT_Y);
  L.set(lx + 2, ly + 2, 0xe89a30);
  for (let i = 0; i < LW; i++)
    L.set(lx + i, ly + 3, i === LW - 1 ? 0x28569a : LANT_B);
  L.set(lx + 1, ly + 4, LANT_R);
  LANT_AT.x = lx + 1;
  LANT_AT.y = ly + 1;
}
const LANT_LIGHT = 0xfffbe0;
/** 마지막으로 그린 초롱 불빛 자리 (glow가 외곽선 위에 한 번 더 밝힌다) */
const LANT_AT = { x: -1, y: -1 };
function dpStampGlow(g0: Grid): void {
  if (LANT_AT.x < 0) return;
  g0.set(LANT_AT.x, LANT_AT.y, LANT_LIGHT);
  LANT_AT.x = -1;
}

/** 심해 전결 진주관 그림 (맨 아랫줄 = 머리 윗면, 12칸): G H M L 금 · V U u D 벨벳(염색) · O 잠수 창 · P p 진주 · R r 붉은 인장 · C c 미끼등 · W 흰 반짝 */
const DUO8 = [
  "..C..PP..C..",
  ".cCc.Pp.cCc.",
  "..G.VRrU.G..",
  "G.GVURrUuG.G",
  "GHGVUUUUuDML",
  "HHHHHHHHHMMM",
  "GOGOGWWGOGOL",
  "LLMLLLLLLMLL",
];
const DUO7 = [DUO8[0], DUO8[1], DUO8[3], DUO8[4], DUO8[5], DUO8[6], DUO8[7]];
const DUO6 = [
  ".cC..PP..Cc.",
  "GcGVURRuUDcL",
  DUO8[4],
  DUO8[5],
  DUO8[6],
  DUO8[7],
];
const DUO5 = [
  ".cC..PP..Cc.",
  "GcGVURRuUDcL",
  "HHHHHHHHHMMM",
  "GOGOGWWGOGOL",
  "LLMLLLLLLMLL",
];
const DUO4 = [".cC..PP..Cc.", "GHGVURRuUDML", "GOGOGWWGOGOL", "LLMLLLLLLMLL"];
/** 옆 지느러미 (맨 아랫줄에서 몇 줄 위 → [왼, 오른]) */
const FIN: Record<number, [string, string]> = {
  1: ["D", "D"],
  2: ["U", "u"],
  3: ["V", "D"],
  4: ["V", "D"],
};
function duoPal(): Record<string, Color> {
  const D = DP.duo;
  return {
    G: LGOLD,
    H: LGOLD_HI,
    M: LGOLD_M,
    L: LGOLD_LO,
    V: D.hi,
    U: D.c,
    u: D.lo,
    D: D.deep,
    O: GLASS2,
    P: PEARL,
    p: PEARL_LO,
    R: INKR,
    r: INKR_LO,
    C: LURE,
    c: LURE_C,
    W: 0xffffff,
  };
}
export const DUO_SKIP: string[] = [];
/**
 * 진주관 후보 (큰 것부터): [최대 줄 수, 넓이 0 = 12칸+지느러미 · 1 = 12칸 · 2 = 10칸+지느러미 · 3 = 10칸 · 4 = 8칸].
 * 8칸은 실제 코드로 옮기며 더했다 — 이불·컵·튜브 몸은 뛰는 동작에서 머리 위 줄이 좁아져 10칸도 양 끝 금 한 칸씩 빠졌다
 */
export const DUO_CAND: readonly (readonly [number, number])[] = [
  8, 7, 6, 5, 4,
].flatMap((h) => [0, 1, 2, 3, 4].map((w) => [h, w] as const));
/** 몸마다 고른 후보 (모든 동작에서 빠지는 칸이 없는 가장 큰 것 — 몸마다 미리 찾아 둔다) · 찾는 중엔 DUO_TRY.force */
export const DUO_PICK: Record<string, number> = {
  hood: 0,
  cat: 0,
  bun: 0,
  sheet: 4,
  tall: 0,
  round: 3,
  suit: 1,
  box: 1,
  umbrella: 1,
  catmask: 1,
  cup: 19,
  tube: 19,
  king: 1,
  reaper: 0,
  collector: 1,
  vendor: 1,
  boutique: 1,
  // 12/12 하이엔드 외형 6종 (같은 방법으로 찾은 값)
  otter: 19,
  penguin: 1,
  octo: 4,
  bear: 1,
  raccoon: 1,
  deer: 1,
}; // 시안 gear.ts 방식으로 실제 코드에서 다시 찾은 값 (12/5 — 이불 [8줄·8칸] · 컵·튜브 [7줄·8칸], 나머지는 시안 그대로). deepRaceGear.test가 확인한다
export const DUO_TRY = { force: -1 };
function dpDuoHead(
  g0: Grid,
  v: V,
  m: GearM,
  fb: FB,
  top: number,
  body = "",
): void {
  const g = brush(g0);
  const { cx } = m;
  const side = v === "side";
  const [hMax, wMode] =
    DUO_CAND[DUO_TRY.force >= 0 ? DUO_TRY.force : (DUO_PICK[body] ?? 0)];
  const base =
    [DUO8, DUO7, DUO6, DUO5, DUO4].find(
      (x) => x.length <= hMax && x.length <= Math.max(4, top - SAFE_TOP + 1),
    ) ?? DUO4;
  let art = [...base];
  if (side || m.rx < 4.5 || wMode >= 2)
    art = art.map((r) => r.slice(0, 1) + r.slice(2, 10) + r.slice(11));
  if (wMode === 4) art = art.map((r) => r.slice(1, -1));
  if (v === "up")
    art = art.map((r) => r.replace(/[OW]/g, "G").replace(/[Rr]/g, "M"));
  const fins = wMode === 0 || wMode === 2;
  const n = art.length;
  art = art.map((r, j) => {
    const f = fins ? FIN[n - 1 - j] : undefined;
    return (f && !side ? f[0] : ".") + r + (f ? f[1] : ".");
  });
  const pal = duoPal();
  const x0 = cx - art[0].length / 2;
  // 동작 때문에 머리가 한 줄 올라간 칸(키다리 손 흔들기 등)에선 크기는 그대로 두고 왕관을 칸 안으로 내린다
  const y0 = Math.max(SAFE_TOP, top - n + 1);
  art.forEach((r, j) =>
    [...r].forEach((ch, i) => {
      if (ch === ".") return;
      const X = x0 + i,
        Y = y0 + j;
      if (!roomAt(g0, X, Y)) {
        // 12/12 머리가 높은 큰 몸(문어 유령)은 손 흔들기·환호로 몸째 기울 때 왕관 양끝 한 줄만 칸 가장자리에 걸린다 — 그 끝 칸만 조용히 뺀다
        if (body === "octo" && (i <= 1 || i >= r.length - 2)) return;
        DUO_SKIP.push(`${X},${Y},${ch}`);
        return;
      }
      g.set(X, Y, pal[ch]);
    }),
  );
}
/** 진주 줄 + 붉은 전결 인장 목걸이 (2관왕 머리에 딸린 장식) */
function dpDuoNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  if (objectBody(body)) return;
  const s = soft(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  if (v === "up") {
    if (m.rx > 6) return;
    for (let x = cx - 2; x <= cx + 1; x++)
      s.set(x, n, x % 2 ? PEARL : PEARL_LO);
    return;
  }
  if (v === "side") {
    s.set(cx, n, PEARL);
    s.set(cx + 1, n + 1, PEARL_LO);
    s.set(cx + 1, n + 2, INKR);
    s.set(cx + 2, n + 2, INKR_LO);
    return;
  }
  s.set(cx - 3, n, PEARL);
  s.set(cx + 2, n, PEARL_LO);
  s.set(cx - 2, n + 1, PEARL_LO);
  s.set(cx + 1, n + 1, PEARL);
  s.set(cx - 1, n + 1, LGOLD);
  s.set(cx, n + 1, LGOLD_LO);
  s.set(cx - 1, n + 2, INKR_HI);
  s.set(cx, n + 2, INKR);
  s.set(cx - 1, n + 3, INKR);
  s.set(cx, n + 3, INKR_LO);
}

// ── 등록 (seasonSetGear ITEMS·ICONS에 합친다) ──
const DP_RAW: Record<string, SsItem> = {
  dp_helmet_gold: { covers: true, hidesEars: true, head: dpHelmetHead },
  dp_stamp_hat: {
    covers: true,
    hidesEars: true,
    head: dpStampHead,
    glow: (g) => dpStampGlow(g),
  },
  dp_duo_crown: { covers: true, head: dpDuoHead, neck: dpDuoNeck },
};
export const DP_ITEMS: Readonly<Record<string, SsItem>> = Object.fromEntries(
  Object.entries(DP_RAW).map(([id, it]) => [
    id,
    {
      ...it,
      ...(it.neck ? { neck: adapt(it.neck, `${id}.neck`) } : {}),
      ...(it.head ? { head: adapt(it.head, `${id}.head`) } : {}),
    },
  ]),
);
/** 염색 묶음: 4톤 [빛, 바탕, 그늘, 가장 짙은 선], 기준 = 바탕 (gearDye GEAR_DYE_REGIONS와 같아야 한다) */
export const DEEP_RACE_TONES: Readonly<
  Record<string, readonly [Color, Color, Color, Color]>
> = Object.fromEntries(
  (
    [
      ["dp_helmet_gold", DP.helm],
      ["dp_stamp_hat", DP.hat],
      ["dp_duo_crown", DP.duo],
    ] as const
  ).map(([id, t]) => [id, [t.hi, t.c, t.lo, t.deep] as const]),
);

// ── 프레임마다: 동작 묶음 + 처음 그 몸으로 그릴 때 줄임 단계 미리 정하기 (officeWearGear와 같다) ──
let warmDraw: ((body: string, id: string) => void) | null = null;
export function setDeepRaceGearWarm(
  fn: ((body: string, id: string) => void) | null,
): void {
  warmDraw = fn;
}
const warmed = new Set<string>();
let warming = false;
export function deepRaceGearBeginFrame(
  body: string,
  group: string,
  ids: readonly string[],
): void {
  CTX.group = group;
  if (warming || !warmDraw) return;
  for (const id of ids) {
    if (!(id in DP_RAW)) continue;
    const k = `${id}|${body}`;
    if (warmed.has(k)) continue;
    warmed.add(k);
    warming = true;
    try {
      warmDraw(body, id);
    } finally {
      warming = false;
      CTX.group = group;
    }
  }
}

// ── 상점·가방 아이콘 (16×16 — 시안 gear.ts itemOnly처럼 두건 앞모습에서 머리 꾸미기만 떼어 외곽선을 두른 그림을 그대로 옮겼다) ──
/** 문자 그림 → 16×16 (색 = 0xRRGGBBAA, '.' 투명) */
function iconArt(rows: readonly string[], pal: Record<string, number>): Grid {
  const g = new Grid(16, 16);
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const v = pal[ch];
      if (v !== undefined) g.set(x, y, v >>> 8, v & 255);
    }),
  );
  return g;
}
export const DP_ICONS: Readonly<Record<string, () => Grid>> = {
  dp_helmet_gold: () =>
    iconArt(
      [
        ".......abba.....",
        "......abcdba....",
        ".....abedfba....",
        ".....abebba.....",
        "...aabbebbbaa...",
        "..abbggggghbba..",
        ".abggggggiiihba.",
        ".abgggggiiiihaa.",
        "abggggiiiiiiihba",
        "abgggiijkiillhba",
        "abggiglllllllhba",
        "abiilmnoooohlhba",
        "abijlopoopohjhba",
        "abiiloooooohhhba",
        ".abiihhhhhhhhba.",
        ".abhhhhhhhhhhba.",
      ],
      {
        a: 0x1e1c1aaa,
        b: 0x21242cff,
        c: 0xc8fff2ff,
        d: 0x52f0d8ff,
        e: 0x4a3a4cff,
        f: 0x1fa8a0ff,
        g: 0xfff2a8ff,
        h: 0x84540eff,
        i: 0xf4c63cff,
        j: 0xfff8f4ff,
        k: 0xe8c8d8ff,
        l: 0xc98e1cff,
        m: 0xffffffff,
        n: 0xbff3f9ff,
        o: 0x508892ff,
        p: 0xb4eae5ff,
      },
    ),
  dp_stamp_hat: () =>
    iconArt(
      [
        "................",
        "......aa........",
        ".....abba.......",
        "....abcdba......",
        "...abcddebaaa...",
        "..abfgggghbbba..",
        ".abfgijighklmba.",
        ".abfgjijghknnoba",
        ".abfggggghkpqpba",
        ".abmlllllrrpstba",
        "abujjjjjjjovvwba",
        ".aaaaaaajaaanba.",
        "........a..aba..",
        "............a...",
        "................",
        "................",
      ],
      {
        a: 0x1e1c1aaa,
        b: 0x21242cff,
        c: 0xf8f0dcff,
        d: 0xd8c8a4ff,
        e: 0xa8946cff,
        f: 0x7e90e6ff,
        g: 0x4a5cb6ff,
        h: 0x35438eff,
        i: 0xfff4f0ff,
        j: 0xe8343cff,
        k: 0x222b62ff,
        l: 0xf6c83aff,
        m: 0xfff4b0ff,
        n: 0xe0343cff,
        o: 0xa81c2aff,
        p: 0xffc040ff,
        q: 0xfffbe0ff,
        r: 0xb8841aff,
        s: 0xfff0a0ff,
        t: 0xe89a30ff,
        u: 0xff7a7aff,
        v: 0x3a7ad8ff,
        w: 0x28569aff,
      },
    ),
  dp_duo_crown: () =>
    iconArt(
      [
        "................",
        "................",
        "....a..aa..a....",
        "...abaabbaaba...",
        "..abcbbddbbcba..",
        ".abecebdfbeceba.",
        "abbbgbhijkbgbbba",
        "bhgbghkijklgbgmb",
        "bhgnghkkkklmopmb",
        "bknnnnnnnnnooolb",
        "bmgqgqgrrgqgqpmb",
        "abppoppppppoppaa",
        ".abaaaaaaaaaaa..",
        "..a.............",
        "................",
        "................",
      ],
      {
        a: 0x1e1c1aaa,
        b: 0x21242cff,
        c: 0xc8fff2ff,
        d: 0xfff8f4ff,
        e: 0x52f0d8ff,
        f: 0xe8c8d8ff,
        g: 0xf6c83aff,
        h: 0x6fd8ccff,
        i: 0xe8343cff,
        j: 0xa81c2aff,
        k: 0x2a9a9cff,
        l: 0x1d6e7aff,
        m: 0x134652ff,
        n: 0xfff4b0ff,
        o: 0xe0a828ff,
        p: 0xb8841aff,
        q: 0x7ee6f2ff,
        r: 0xffffffff,
      },
    ),
};
