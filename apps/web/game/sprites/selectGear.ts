import type { GearM, GearView } from "./avatarGear";
import { Grid, type Color } from "./pixel";
import { bodyTier } from "@tomb/protocol";
import { bigBody, eyes, FIT_X0, FIT_X1, FIT_Y1, halfAt, iconOf, NB_NUDGES, nbArgs, nudgeM, objectBody, safe, SAFE_TOP, type SsItem } from "./seasonSetKit";

// 11/28 비밀 수레 「밤의 셀렉트숍」 1차 코디 (protocol items.ts select — 판매처는 아직 없음). 시안(~/Desktop/목요일작업/셀렉트숍시안 01~03,
// 검사스크립트/코디/art/gear.ts)을 그대로 옮겼다 — 운영자 11/28 승인 (퍼 코트는 은회색으로 한 톤 낮춤).
//  세트 ① 「겨울 런웨이」 ns_cateye 캣아이 선글라스(머리) · ns_fur 실버 퍼 코트(옷) · ns_chain 골드 체인 목걸이(목) · ns_quilt 미니 퀼팅 백(손) · ns_heels 하이힐(발 — selectFx)
//  세트 ③ 「스키 리조트」 ns_goggle 미러 스키 고글(머리) · ns_ski 화이트 스키 수트(옷) · ns_warmer 캐시미어 넥워머(목) · ns_pole 금장 스키 폴(손) · ns_powder 파우더 스노우 자국(발 — selectFx)
//  낱개 ns_carrier 금장 하드 캐리어(등 — 등에 멘 미니 트렁크) · ns_velvet 벨벳 케이프(등)
// 규칙은 raftGear와 같다: 시트 칸(20×28) 밖·가장자리 1px에 닿으면 adapt가 한 단계씩 줄여 다시 그리고, 줄임 단계는 꾸미기·자리·몸·방향·동작 묶음마다
// 그 묶음의 모든 프레임 중 가장 큰 값으로 맞춘다 (처음 그 몸으로 그릴 때 warm이 미리 정한다). 잘림 검사: selectGear.test.ts.
// 염색: 천 4톤만 (gearDye GEAR_DYE_REGIONS — SELECT_DYE와 같아야 한다). 금·렌즈·버클·바퀴·체인은 다른 색 계열이라 그대로.

type V = GearView;
type FB = string;
type T = { hi: Color; c: Color; lo: Color; deep: Color };

/** 잘림 검사용: 칸 밖이라 버려진 칠 */
export const CLIP = { drops: [] as [number, number][], viol: 0, soft: 0 };
/** 지금 그리는 프레임의 동작 묶음 (서기·걷기·뛰기 stand / 앉기 sit / 점프 jump / 매달리기 hang / 물 water / 그네 swing / 손 흔들기·환호 act / 해먹 lie) — selectGearBeginFrame이 정한다 */
export const CTX = { group: "" };
export const colGroup = (col: number): string => (col < 12 ? "stand" : col < 14 ? "sit" : col < 15 ? "jump" : col < 17 ? "hang" : col < 21 ? "water" : col < 23 ? "swing" : col < 27 ? "act" : "lie");
let BIG = false;
let KING = false;
let TIER = 0;
const shearAt = (y: number) => (BIG && CTX.group === "act" ? Math.round(Math.max(0, 26 - y) / 8) : 0) + (KING && y >= 18 ? 4 : 0) + TIER;
const ring = (x: number, y: number) => x <= FIT_X0 + 1 + shearAt(y) || x >= FIT_X1 - 1 - shearAt(y) || y >= FIT_Y1 - 1;
/** 지금 그리는 꾸미기의 줄임 단계 (0 = 원래 크기) */
let SH = 0;
const sh = () => SH;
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
function adapt<A extends unknown[]>(fn: (...a: A) => void, key = "", opt: { layer?: boolean } = {}): (...a: A) => void {
  return (...a: A) => {
    const body = (a.slice(4).filter((x) => typeof x === "string").pop() as string) ?? "";
    const sk = `${key}|${body}|${a[1]}|${a[4] === "back" || a[4] === "front" ? a[4] : ""}|${CTX.group}`;
    const g = a[0] as Grid;
    const snap = g.px.slice();
    const d0 = CLIP.drops.length;
    BIG = bigBody(a[3] as string);
    // 손 칸 그림은 빈 레이어에 맨 나중에 그려 얹는다 → 왕관 외형 담비털 망토(나중에 퍼지는 몸통 덧그림)와 상관없다
    KING = !opt.layer && a.includes("king");
    TIER = a.some((v) => typeof v === "string" && bodyTier(v) !== null) ? 1 : 0;
    const s0 = CLIP.soft;
    let ok = false;
    for (let s = STICKY.get(sk) ?? 0; s <= 10; s++) {
      g.px.set(snap);
      CLIP.drops.length = d0;
      CLIP.soft = s0;
      const v0 = CLIP.viol;
      SH = s;
      fn(...a);
      if (CLIP.viol === v0) {
        ok = true;
        break;
      }
    }
    if (SH > (STICKY.get(sk) ?? 0)) STICKY.set(sk, SH);
    // 12/12 하이엔드 외형: 줄여도 걸리거나 작은 장식 한 점이 칸 끝 빈칸이라 빠지면 그 프레임만 1px 옮겨 다시 (seasonSetKit NB_NUDGES).
    //  옮겨도 안 되면 줄인 그림 그대로
    if ((!ok || CLIP.soft > s0) && nbArgs(a)) {
      const keep = { px: g.px.slice(), drops: CLIP.drops.slice(d0), soft: CLIP.soft, sh: SH, viol: CLIP.viol };
      let hit = false;
      for (const [dx, dy] of NB_NUDGES) {
        if (hit) break;
        const b = [...a] as unknown as A;
        (b as unknown[])[2] = nudgeM(a[2] as GearM, dx, dy);
        for (let s = 0; s <= 10 && !hit; s++) {
          g.px.set(snap);
          CLIP.drops.length = d0;
          CLIP.soft = s0;
          const v0 = CLIP.viol;
          SH = s;
          fn(...b);
          hit = CLIP.viol === v0 && CLIP.soft === s0;
        }
      }
      if (hit) CLIP.viol = keep.viol;
      else if (ok) {
        g.px.set(keep.px);
        CLIP.drops.length = d0;
        CLIP.drops.push(...keep.drops);
        CLIP.soft = keep.soft;
        SH = keep.sh;
        CLIP.viol = keep.viol;
      }
    }
    SH = 0;
    BIG = false;
    KING = false;
    TIER = 0;
  };
}
/** 몸 뒤 빈칸에만 (칸 밖 칠은 CLIP에 남긴다) */
function behindRec(g: Grid, draw: (t: Grid) => void): void {
  const t = new Grid(g.w, g.h);
  draw(fit(t, false));
  for (let y = SAFE_TOP; y <= FIT_Y1; y++)
    for (let x = FIT_X0; x <= FIT_X1; x++) {
      const v = t.get(x, y);
      if (!(v & 255) || g.filled(x, y)) continue;
      if (ring(x, y)) {
        CLIP.drops.push([x, y]);
        CLIP.viol++;
        continue;
      }
      g.set(x, y, v >>> 8, v & 255);
    }
}
const brush = (g: Grid) => fit(safe(g));
/** 작은 장식용 붓: 칸 끝·가장자리 빈 칸이면 그 한 점만 조용히 뺀다 */
function soft(g: Grid): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => {
      x |= 0;
      y |= 0;
      if (x < FIT_X0 || x > FIT_X1 || y > FIT_Y1 || y < SAFE_TOP || (ring(x, y) && !g.filled(x, y))) {
        CLIP.soft++;
        return;
      }
      set(x, y, c, a);
    },
  });
}
/** 이미 칠한 칸만 (몸·옷 위에만 칠한다 — 몸 밖으로 안 나간다) */
function onBody(g: Grid): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => (g.filled(x | 0, y | 0) ? set(x, y, c, a) : undefined),
  });
}
const put = (g: Grid, pts: readonly (readonly [number, number])[], c: Color, ox = 0, oy = 0) => {
  for (const [x, y] of pts) g.set(ox + x, oy + y, c);
};
/** 천을 몸에 맞게 펴는 줄: 칸 가장자리 빈 칸은 조용히 건너뛴다 */
function row(g: Grid, y: number, x0: number, x1: number, col: (x: number, a: number, b: number) => Color | null): void {
  for (let x = Math.max(1, x0); x <= Math.min(18, x1); x++) {
    if (ring(x, y) && !g.filled(x, y)) continue;
    const c = col(x, x0, x1);
    if (c !== null) g.set(x, y, c);
  }
}
/** 문자 그림 찍기 ('.' 투명) */
function stamp(g: Grid, art: readonly string[], pal: Readonly<Record<string, Color>>, ox: number, oy: number, flip = false): void {
  const w = Math.max(...art.map((r) => r.length));
  art.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const c = pal[ch];
      if (ch === "." || c === undefined) return;
      g.set(ox + (flip ? w - 1 - x : x), oy + y, c);
    }),
  );
}

// ── 몸통 자리 (raftGear·bungeoGear와 같은 사다리꼴) ──
type W = { v: V; m: GearM; fb: FB; body: string; sit: number };
function torsoTB(w: W, long = 0): { top: number; bot: number } {
  const tall = w.fb === "tall";
  const sitDrop = w.sit === 1 ? 3 : w.sit === 2 ? 2 : 0;
  const top = w.body === "suit" ? w.m.neck : (tall ? 13 : 18) + sitDrop;
  const bot = Math.min(26, (w.sit === 1 ? 26 : 24 + (w.sit === 2 ? 1 : 0)) + (w.sit ? 0 : long));
  return { top, bot };
}
function span(w: W, y: number): [number, number] {
  const { cx } = w.m;
  if (w.body === "suit") {
    const half = w.v === "side" ? 4 : 5;
    return [cx - half, cx + half];
  }
  const tall = w.fb === "tall";
  const sitDrop = w.sit === 1 ? 3 : w.sit === 2 ? 2 : 0;
  const top = (tall ? 13 : 18) + sitDrop;
  const spread = w.sit === 1 ? (tall ? 0.55 : 0.75) : tall ? 0.3 : 0.5;
  const hw = (tall ? 2.5 : 3) + (Math.max(y, top) - top) * spread;
  return [Math.floor(cx - hw), Math.ceil(cx + hw)];
}
function inBall(w: W, x: number, y: number): boolean {
  const ry = w.sit ? 5.5 : 6;
  return ((x + 0.5 - w.m.cx) / 6.5) ** 2 + ((y + 0.5 - w.m.hy) / ry) ** 2 <= 1;
}
const bigTop = (w: W) => Math.round(w.m.hy) + (w.fb === "round" ? 2 : 4);
const neckY = (m: GearM, fb: FB) => (fb === "round" ? Math.round(m.hy) + 2 : fb === "sheet" ? Math.round(m.hy) + 4 : m.neck);
/** 큰 몸(동글이·이불)의 줄마다 [왼, 오른] (이미 칠한 칸 기준) */
function bigRows(g: Grid, w: W, top: number): Map<number, [number, number]> {
  const L = new Map<number, [number, number]>();
  for (let y = top; y < 27; y++) {
    let l = 99;
    let r = -1;
    for (let x = 1; x <= 18; x++)
      if (g.filled(x, y) && (w.fb === "sheet" || inBall(w, x, y))) {
        l = Math.min(l, x);
        r = Math.max(r, x);
      }
    if (r >= 0) L.set(y, [l, r]);
  }
  return L;
}

// ── 공용 장식 색 (염색 안 됨) ──
const GOLD = 0xf6c83c;
const GOLD_HI = 0xfff2a8;
const GOLD_LO = 0xb88418;
const GOLD_DEEP = 0x7a5410;
const SHINE = 0xffffff;
const HEADED = new Set(["hood", "cat", "bun", "tall"]);

// ═════════════ ① 캣아이 선글라스 (머리) ═════════════
// 시안 B안 (아이보리 테는 두건 얼굴 구멍 위에서 가면처럼 보였다): 검정 광택 테 4톤(염색) + 장밋빛 렌즈(그대로)
export const CAT: T = { hi: 0x6a4a5e, c: 0x2e1e2a, lo: 0x1e121c, deep: 0x120a10 };
const LENS_T = 0x7a3a70;
const LENS_B = 0xf0a0c4;
const LENS_M = 0xc46a9e;
function lensSpans(fb: FB, v: V, m: GearM): { y: number; spans: [number, number][] } {
  const e = eyes(fb, v, m);
  if (v === "side") return { y: e.y, spans: [[e.xs[0] - 1, e.xs[0] + 1]] };
  const [a, b] = e.xs;
  const c = Math.floor((a + b + 1) / 2);
  // 렌즈 2칸 (눈 위) — 몸이 넓으면 가운데로 한 칸 (코다리 2칸)
  return { y: e.y, spans: [[Math.max(a - 1, c - 4), Math.max(a, c - 3)], [Math.min(b, c + 2), Math.min(b + 1, c + 3)]] };
}
/**
 * 11/28 운영자 「귀가 있는 부분이 좀 그런데, 귀 안 나오게 다 가려 줘」: 셀렉트숍 머리 꾸미기는 정수리를 천으로 감싼다 (고양이·토끼 귀는 avatarCore가
 * 그리지 않는다 — hidesEars, 두건 꼭지·새싹은 covers). top = 머리 윗줄, y1 = 천 아랫줄. 정수리 위로 한 줄(크라운) 더 봉긋하게.
 * cell(x, y, l, r) = 그 칸 색 (l·r = 그 줄 양끝)
 */
function headCover(g0: Grid, m: GearM, top: number, y1: number, crown: number, cell: (x: number, y: number, l: number, r: number) => Color): void {
  const g = brush(g0);
  const S = sh();
  const y0 = Math.max(SAFE_TOP, top - Math.max(0, crown - S));
  for (let y = y0; y <= y1; y++) {
    // 줄임 단계마다 양옆 한 칸씩 안으로 (이불·동글이 손 흔들기처럼 머리가 칸 끝 가까이 기우는 자세)
    const h = Math.max(1, (y < top ? Math.round(halfAt(m, top)) - (top - y) : Math.round(halfAt(m, y) + 0.3)) - S);
    const l = m.cx - h;
    const r = m.cx + h - 1;
    for (let x = l; x <= r; x++) g.set(x, y, cell(x, y, l, r));
  }
}
/** 캣아이: 샴페인 실크 헤드스카프 4톤 (염색 묶음 — 검정 테·렌즈·금은 그대로) · 비스듬한 윤기 줄 · 아랫단 금 테 · 앞 금 핀 · 뒤 매듭과 꼬리 */
export const SILK: T = { hi: 0xfff8ec, c: 0xeedcc0, lo: 0xc8b090, deep: 0x9a8262 };
function silkScarf(g0: Grid, v: V, m: GearM, top: number, y: number): void {
  const y1 = v === "up" ? y + 1 : y - 2;
  headCover(g0, m, top, y1, 1, (x, yy, l, r) => {
    if (yy === y1) return x >= r - 1 ? GOLD_LO : GOLD;
    if (x === l) return SILK.hi;
    if (x >= r) return SILK.deep;
    if (x === r - 1) return SILK.lo;
    return (x - yy + 40) % 5 === 0 ? SILK.hi : SILK.c;
  });
  const s = soft(g0);
  const { cx } = m;
  const rx = Math.round(m.rx);
  if (v === "down") {
    s.set(cx + 2, y1 - 1, GOLD_HI);
    s.set(cx + 2, y1, GOLD);
  } else if (v === "side") {
    // 뒤통수 매듭 + 짧은 꼬리 둘
    const bx = cx - rx;
    s.set(bx - 1, y1 - 1, SILK.c);
    s.set(bx - 1, y1, SILK.lo);
    s.set(bx - 2, y1 + 1, SILK.c);
    s.set(bx - 1, y1 + 2, SILK.lo);
    s.set(bx, y1 - 1, GOLD);
  } else if (v === "up") {
    s.set(cx - 1, y1, SILK.hi);
    s.set(cx, y1, SILK.c);
    s.set(cx - 2, y1 + 1, SILK.c);
    s.set(cx + 1, y1 + 1, SILK.lo);
    s.set(cx - 1, y1 + 1, GOLD);
  }
}
/** 미러 고글: 끈 아래 니트 비니 (밝은 흰 4톤 — 세로 골지 · 접은 단 · 정수리 방울) */
function knitBeanie(g0: Grid, v: V, m: GearM, top: number, y: number): void {
  const y1 = y - 2;
  headCover(g0, m, top, y1, 1, (x, yy, l, r) => {
    if (x >= r) return GOG.lo;
    if (yy === y1) return x === l ? GOG.hi : (x + 40) % 2 ? GOG.c : GOG.hi;
    if (x === l) return GOG.hi;
    return (x - m.cx + 40) % 2 === 0 ? GOG.hi : GOG.c;
  });
  // 정수리 방울 (칸 위가 모자라면 접는다)
  if (sh() === 0 && top - 3 >= SAFE_TOP) {
    const g = brush(g0);
    const bx = v === "side" ? m.cx - 2 : m.cx - 1;
    g.set(bx, top - 3, GOG.hi);
    g.set(bx + 1, top - 3, GOG.c);
    g.set(bx, top - 2, GOG.c);
    g.set(bx + 1, top - 2, GOG.lo);
  }
}
function catEyeHead(g0: Grid, v: V, m: GearM, fb: FB, top: number): void {
  const { y, spans } = lensSpans(fb, v, m);
  silkScarf(g0, v, m, top, y);
  if (fb === "sheet" && v === "up") return;
  const g = onBody(brush(g0));
  const F = CAT;
  const LT = LENS_T;
  const LB = LENS_B;
  const LM = LENS_M;
  if (v === "up") {
    const rx = Math.round(m.rx);
    g.set(m.cx - rx, y - 1, F.c);
    g.set(m.cx + rx - 1, y - 1, F.lo);
    g.set(m.cx - rx + 1, y - 1, GOLD);
    g.set(m.cx + rx - 2, y - 1, GOLD);
    return;
  }
  const lens = (a: number, b: number, wing: number) => {
    const L = a - 1;
    const R = b + 1;
    for (let x = L; x <= R; x++) g.set(x, y - 1, x === L ? F.hi : x === R ? F.lo : F.c);
    g.set(L, y, F.c);
    g.set(R, y, F.lo);
    for (let x = a; x <= b; x++) {
      g.set(x, y, x === a ? SHINE : LT);
      g.set(x, y + 1, x === b ? LM : LB);
      g.set(x, y + 2, x === a ? F.lo : F.deep);
    }
    g.set(wing < 0 ? R : L, y + 1, wing < 0 ? F.lo : F.c);
    const ox = wing < 0 ? L : R;
    g.set(ox, y - 2, wing < 0 ? F.hi : F.c);
    g.set(ox + wing, y - 2, GOLD);
    g.set(ox + wing, y - 1, wing < 0 ? F.c : F.lo);
  };
  if (v === "side") {
    const ex = spans[0][0] + 1;
    const a = ex - 1;
    const b = ex;
    for (let x = m.cx - 3; x < a - 1; x++) g.set(x, y - 1, x === a - 2 ? GOLD : F.c);
    lens(a, b, -1);
    return;
  }
  const [[l0, l1], [r0, r1]] = spans;
  lens(l0, l1, -1);
  lens(r0, r1, 1);
  for (let x = l1 + 2; x < r0 - 1; x++) g.set(x, y - 1, F.lo);
}

// ═════════════ ③ 미러 스키 고글 (머리) ═════════════
// 머리를 감는 넓은 끈 + 한 장으로 이어진 큰 렌즈 (금 → 주황 → 자홍 → 파랑으로 비치는 미러) + 대각 흰 반사줄. 테·끈은 4톤(염색), 렌즈는 그대로
export const GOG: T = { hi: 0xfbfbfe, c: 0xd8dbe6, lo: 0x4c5064, deep: 0x2a2c3a };
const MIR = [0xffe9a0, 0xffc040, 0xf07a3a, 0xc8408a, 0x5a5ad0] as const;
function goggleHead(g0: Grid, v: V, m: GearM, fb: FB, top: number): void {
  const e = eyes(fb, v, m);
  const y = e.y;
  knitBeanie(g0, v, m, top, y);
  const g = onBody(brush(g0));
  const { cx } = m;
  const rx = Math.round(m.rx);
  // 끈: 렌즈 줄 가운데 높이로 머리를 한 바퀴 (그늘 아랫줄)
  const strap = (x0: number, x1: number) => {
    for (let x = x0; x <= x1; x++) {
      g.set(x, y - 1, GOG.lo);
      g.set(x, y, GOG.deep);
    }
  };
  if (v === "up") {
    strap(cx - rx, cx + rx - 1);
    // 뒤 가운데: 금 조임쇠 (글자 없는 사각)
    g.set(cx - 1, y - 1, GOLD_HI);
    g.set(cx, y - 1, GOLD);
    g.set(cx - 1, y, GOLD);
    g.set(cx, y, GOLD_LO);
    return;
  }
  if (v === "side") {
    const ex = e.xs[0];
    const l = ex - 2;
    const r = ex + 1;
    strap(cx - rx, l - 1);
    // 렌즈 2줄 + 위·아래 테 (앞쪽이 둥글게)
    for (let x = l; x <= r; x++) {
      g.set(x, y - 2, x === r ? GOG.lo : GOG.c);
      g.set(x, y + 1, x === l ? GOG.lo : GOG.deep);
    }
    for (let dy = -1; dy <= 0; dy++) for (let x = l; x <= r; x++) g.set(x, y + dy, MIR[Math.min(4, Math.max(0, x - l + dy + 1))]);
    g.set(l, y - 1, GOG.c);
    g.set(l, y, GOG.lo);
    g.set(l + 1, y - 1, SHINE);
    return;
  }
  const [a, b] = e.xs;
  const l = a - 2;
  const r = b + 2;
  // 끈 (렌즈 바깥 머리 양옆)
  strap(cx - rx, l - 1);
  strap(r + 1, cx + rx - 1);
  // 테: 위·아래 한 줄 (아래 가운데는 코 자리로 살짝 파임)
  const mid = (l + r) / 2;
  for (let x = l; x <= r; x++) {
    g.set(x, y - 2, x === l ? GOG.hi : x >= r - 1 ? GOG.lo : GOG.c);
    if (Math.abs(x + 0.5 - mid - 0.5) >= 1) g.set(x, y + 1, x >= r - 1 ? GOG.deep : GOG.lo);
  }
  // 렌즈 2줄: 대각으로 금 → 주황 → 자홍 → 파랑
  for (let dy = -1; dy <= 0; dy++)
    for (let x = l; x <= r; x++) {
      if (x === l || x === r) {
        g.set(x, y + dy, x === l ? GOG.c : GOG.lo);
        continue;
      }
      const k = Math.floor(((x - l) / (r - l)) * 4 + dy * 0.8 + 0.6);
      g.set(x, y + dy, MIR[Math.max(0, Math.min(4, k))]);
    }
  // 반사줄 (왼쪽 위 흰 한 칸 + 옆 연노랑)
  g.set(l + 1, y - 1, SHINE);
  g.set(l + 2, y - 1, MIR[0]);
}

// ═════════════ ① 실버 퍼 코트 (옷) ═════════════
// 무릎 아래까지 오는 은빛 털 코트: 털 뭉치 결(밝은 털끝·그늘 털)이 몽글몽글 + 옆선·밑단이 털로 한 칸씩 부풀어 보슬보슬한 실루엣 + 큰 털 숄 깃 + 금 여밈 고리
export const FUR: T = { hi: 0xe2e6ee, c: 0xa6adbc, lo: 0x7a8296, deep: 0x535a6e };
/** 털 결: 세로로 이어 붙인 밍크 결 (세 칸마다 그늘 줄) + 대각 은빛 윤기 띠 + 왼쪽 빛 · 오른쪽 그늘 */
function furCell(x: number, y: number, a: number, b: number): Color {
  if (x === a) return FUR.hi;
  if (x === b) return FUR.deep;
  if (x === b - 1) return FUR.lo;
  if (x - a - (Math.floor((y + 40) / 2) % 5) === 1) return FUR.hi;
  return (x - a + 40) % 3 === 0 ? FUR.lo : FUR.c;
}
/** 두건·키다리의 기본 천 목도리 늘어진 끝(포인트 색 두 점)을 옷 색으로 덮는다 (bungeoGear hideScarfTail과 같다) */
function hideScarfTail(g: Grid, v: V, m: GearM, body: string, c: (x: number, y: number) => Color): void {
  if (body !== "hood" && body !== "tall") return;
  const { cx, neck } = m;
  const pts: [number, number][] = v === "down" ? [[cx + 2, neck + 1], [cx + 2, neck + 2]] : v === "up" ? [[cx - 2, neck + 1], [cx - 2, neck + 2]] : [[cx - (body === "tall" ? 3 : 4), neck + 1], [cx - (body === "tall" ? 3 : 4), neck]];
  for (const [x, y] of pts) if (g.filled(x, y)) g.set(x, y, c(x, y));
}
function furBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  const s = soft(g0);
  if (bigBody(fb)) {
    const top = bigTop(w);
    const L = bigRows(g, w, top);
    for (const [y, [l, r]] of L)
      for (let x = l; x <= r; x++) {
        if (!g.filled(x, y)) continue;
        if (v === "down" && x === cx - 1 && y > top + 1) {
          g.set(x, y, FUR.lo);
          continue;
        }
        g.set(x, y, y === top ? ((x + 40) % 2 ? FUR.hi : FUR.c) : furCell(x, y, l, r));
      }
    if (v === "down") {
      s.set(cx - 2, top + 1, GOLD_HI);
      s.set(cx, top + 1, GOLD);
    }
    return;
  }
  const { top, bot } = torsoTB(w, 1);
  const n = neckY(m, fb);
  const y0 = Math.min(top, n + 1);
  for (let y = y0; y <= bot; y++) {
    const [l, r0] = span(w, y);
    const r = r0 - 1;
    // 코쿤 실루엣: 가슴 아래부터 양옆 한 칸 더 부푼다 (털 부피)
    const pad = y >= n + 2 ? 1 : 0;
    row(g, y, l - pad, r + pad, (x, a, b) => {
      // 밑단 털: 한 칸 걸러 밝은 털끝
      if (y === bot) return x === a ? FUR.hi : x >= b - 1 ? FUR.lo : (x + 40) % 3 === 0 ? FUR.c : FUR.hi;
      if (v === "down" && x === cx - 1 && y > n + 2) return FUR.lo;
      if (v === "up" && x === cx - 1 && y > n + 2) return FUR.lo;
      return furCell(x, y, a, b);
    });
  }
  // 금 여밈 고리 (앞: 가슴 가운데, 옆: 앞섶)
  if (v === "down") {
    s.set(cx - 2, n + 2, GOLD);
    s.set(cx - 1, n + 2, GOLD_HI);
    s.set(cx, n + 2, GOLD_LO);
  } else if (v === "side") {
    const [, r0] = span(w, n + 2);
    s.set(r0 - 1, n + 2, GOLD);
  }
}
/** 여우털 숄 깃: 목 줄 + 어깨 줄을 두툼한 밝은 털로 감싸고 어깨 밖으로 한 칸씩 부푼다 (앞은 가운데 V로 겹쳐 여민다) */
function furNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  const ok = (x: number, y: number) => !(ring(x, y) && !g0.filled(x, y));
  const tuft = (x: number, y: number, k: number) => ((x + y + k + 40) % 3 === 0 ? FUR.c : FUR.hi);
  if (bigBody(fb) && !objectBody(body)) {
    const L = bigRows(g0, { v, m, fb, body, sit: 0 }, n);
    for (const y of [n, n + 1]) {
      const q = L.get(y);
      if (!q) continue;
      for (let x = q[0] - (y === n + 1 ? 1 : 0); x <= q[1] + (y === n + 1 ? 1 : 0); x++) {
        if (!ok(x, y)) continue;
        if (v === "down" && y === n + 1 && (x === cx - 1 || x === cx)) continue;
        g.set(x, y, x <= q[0] ? FUR.hi : x >= q[1] ? FUR.lo : tuft(x, y, 0));
      }
    }
    return;
  }
  const half = (fb === "tall" ? 3 : 4) + 1;
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  hideScarfTail(g, v, m, body, (x, y) => (y > n ? FUR.c : FUR.hi));
  for (let x = x0; x <= x1; x++) if (ok(x, n)) g.set(x, n, x === x0 ? FUR.hi : x === x1 ? FUR.lo : tuft(x, n, 1));
  if (objectBody(body)) return;
  // 어깨 줄: 한 칸씩 더 넓게 (부푼 털 숄) — 앞은 가운데 V
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    if (!ok(x, n + 1)) continue;
    if (v === "down" && (x === cx - 1 || x === cx)) {
      g.set(x, n + 1, FUR.lo);
      continue;
    }
    g.set(x, n + 1, x === x0 - 1 ? FUR.c : x >= x1 ? FUR.lo : tuft(x, n + 1, 2));
  }
  // 숄 아랫자락 (뭉치 셋, 그늘)
  for (const x of v === "down" ? [x0, x1] : v === "up" ? [x0, cx - 1, x1] : [x1 - 1])
    if (ok(x, n + 2) && g0.filled(x, n + 2)) g.set(x, n + 2, FUR.lo);
}

// ═════════════ ① 골드 체인 목걸이 (목) ═════════════
// 두 줄 겹쳐 건 굵은 금 체인 (짧은 초커 + 가슴까지 내려오는 U 체인) + U 끝에 매단 에나멜 보석 펜던트 (보석만 염색 — 체인 금은 그대로)
export const GEM: T = { hi: 0xff8aa0, c: 0xd8264a, lo: 0xa01838, deep: 0x6a0c24 };
const link = (i: number) => (i % 2 ? GOLD_LO : GOLD);
const chainDepth = (fb: FB, body: string) => (bigBody(fb) && !objectBody(body) ? 3 : fb === "tall" ? 3 : 2);
function chainNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  // 목걸이는 몸 위에만 놓인다 (머그잔·튜브처럼 몸이 가린 곳은 그 안으로 들어간다)
  const g = onBody(brush(g0));
  const { cx } = m;
  const n = neckY(m, fb);
  const big = bigBody(fb) && !objectBody(body);
  if (v === "up") {
    // 뒤: 목 뒤로 넘어간 체인 한 줄 + 가운데 금 고리
    const half = big ? 5 : fb === "tall" ? 3 : 4;
    for (let x = cx - half + 1; x < cx + half - 1; x++) g.set(x, n, link(x));
    g.set(cx - 1, n + 1, GOLD_LO);
    return;
  }
  if (v === "side") {
    // 옆: 목 줄 위 초커 + 앞가슴으로 내려온 체인 + 펜던트
    for (let x = cx - 2; x <= cx + 2; x++) g.set(x, n, link(x));
    put(g, [[cx + 2, n + 1], [cx + 3, n + 2]], GOLD);
    g.set(cx + 2, n + 2, GOLD_LO);
    g.set(cx + 3, n + 3, GEM.c);
    g.set(cx + 2, n + 3, GEM.lo);
    return;
  }
  // 앞: 초커 (목 줄, 가운데는 밝은 고리)
  const ch = big ? 3 : fb === "tall" ? 2 : 3;
  for (let x = cx - ch; x < cx + ch; x++) g.set(x, n, x === cx - 1 ? GOLD_HI : link(x));
  // U 체인: 목 줄 양끝 → 가슴 가운데로
  const depth = chainDepth(fb, body);
  const u: [number, number][] = [];
  const wide = ch + 1;
  for (let k = 0; k <= depth; k++) {
    const dx = Math.round(wide - (wide - 1) * (k / depth));
    u.push([cx - dx, n + k], [cx + dx - 1, n + k]);
  }
  u.forEach(([x, y], i) => g.set(x, y, link(i >> 1)));
  for (let x = cx - 1; x <= cx; x++) g.set(x, n + depth + 1, GOLD);
  // 펜던트 (보석 2×2)
  const py = n + depth + 2;
  const s = onBody(soft(g0));
  s.set(cx - 1, py, GEM.hi);
  s.set(cx, py, GEM.c);
  s.set(cx - 1, py + 1, GEM.lo);
  s.set(cx, py + 1, GEM.deep);
}
function chainGlow(g: Grid, v: V, m: GearM, fb: FB, _top: number, body: string): void {
  if (v !== "down") return;
  const n = neckY(m, fb);
  const py = n + chainDepth(fb, body) + 2;
  if (g.filled(m.cx - 1, py)) soft(g).set(m.cx - 1, py, SHINE);
}

// ═════════════ ③ 화이트 스키 수트 (옷) ═════════════
// 몸에 붙는 흰 원피스 스키복: 가로 누빔 선 · 금 지퍼 · 허리 검정 벨트 + 금 버클 · 다리 갈라진 밑단 · 옆선 금 파이핑. 천 4톤만 염색
export const SKI: T = { hi: 0xfdfeff, c: 0xe4eaf2, lo: 0xbcc6d4, deep: 0x8e9aae };
const BELT = 0x26262e;
const BELT_HI = 0x4a4a58;
function skiBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  const cell = (x: number, y: number, a: number, b: number, quilt: number): Color => {
    if (x === a) return SKI.hi;
    if (x === b) return SKI.deep;
    if (x === b - 1) return SKI.lo;
    return (y - quilt + 40) % 3 === 2 ? SKI.lo : x === a + 1 ? SKI.hi : SKI.c;
  };
  if (bigBody(fb)) {
    const top = bigTop(w);
    const L = bigRows(g, w, top);
    const beltY = top + 3;
    for (const [y, [l, r]] of L)
      for (let x = l; x <= r; x++) {
        if (!g.filled(x, y)) continue;
        if (y === beltY) g.set(x, y, x === cx - 1 || x === cx ? GOLD : x === l ? BELT_HI : BELT);
        else if (v === "down" && x === cx - 1 && y < beltY) g.set(x, y, GOLD_LO);
        else g.set(x, y, cell(x, y, l, r, top));
      }
    return;
  }
  const { top, bot } = torsoTB(w);
  const n = neckY(m, fb);
  const y0 = Math.min(top, n + 1);
  const beltY = Math.min(bot - 2, Math.max(n + 2, Math.round((n + bot) / 2)));
  for (let y = y0; y <= bot; y++) {
    const [l, r0] = span(w, y);
    row(g, y, l, r0 - 1, (x, a, b) => {
      if (y === beltY) return x === a ? BELT_HI : BELT;
      if (y === bot) {
        // 다리 갈라진 밑단 (가운데 그늘) + 검정 스키 부츠 단
        if (v !== "side" && (x === cx - 1 || x === cx)) return SKI.deep;
        return x === a ? BELT_HI : BELT;
      }
      if (v === "down" && x === cx - 1 && y < beltY) return GOLD_LO;
      if (v === "up" && x === cx - 1 && y > beltY) return SKI.lo;
      return cell(x, y, a, b, n);
    });
  }
  const s = soft(g0);
  if (v === "down") {
    // 금 버클 + 지퍼 손잡이
    s.set(cx - 1, beltY, GOLD_HI);
    s.set(cx, beltY, GOLD);
    s.set(cx - 1, n + 1, GOLD_HI);
  } else if (v === "side") {
    const [, r0] = span(w, beltY);
    s.set(r0 - 2, beltY, GOLD);
    for (let y = n + 1; y < beltY; y++) s.set(cx - 1, y, GOLD_LO);
  } else {
    s.set(cx - 1, beltY, GOLD_LO);
  }
}
/** 높은 스탠드 칼라 (목 줄) */
function skiNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  if (bigBody(fb) && !objectBody(body)) {
    if (v === "down") for (let x = cx - 2; x <= cx + 1; x++) g.set(x, n, x === cx - 1 ? GOLD_LO : x === cx - 2 ? SKI.hi : SKI.lo);
    return;
  }
  const half = fb === "tall" ? 3 : 4;
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  for (let x = x0; x <= x1; x++) g.set(x, n, x === x0 ? SKI.hi : x >= x1 - 1 ? SKI.lo : SKI.c);
  hideScarfTail(g, v, m, body, () => SKI.c);
  if (v === "down") g.set(cx - 1, n, GOLD);
}

// ═════════════ ③ 캐시미어 넥워머 (목) ═════════════
// 목을 두 겹으로 감싼 두툼한 통 (위는 접어 올린 단, 아래는 부드러운 결) — 꼬리·술 없음. 옆에 금 태그 한 칸. 천 4톤 염색
export const CASH: T = { hi: 0xf0d6ac, c: 0xd2ab78, lo: 0xa8804e, deep: 0x7c5a34 };
function warmerNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  const big = bigBody(fb) && !objectBody(body);
  const half = big ? 6 : fb === "tall" ? 4 : 5;
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  const ok = (x: number, y: number) => !(ring(x, y) && !g0.filled(x, y));
  // 위 줄: 접어 올린 단 (밝게, 고운 결) · 가운데 줄: 통 몸 · 아래 줄: 그늘
  for (let x = x0 + 1; x <= x1 - 1; x++) if (ok(x, n - 1)) g.set(x, n - 1, x === x0 + 1 ? CASH.hi : x >= x1 - 2 ? CASH.lo : (x + 40) % 2 ? CASH.hi : CASH.c);
  for (let x = x0; x <= x1; x++) if (ok(x, n)) g.set(x, n, x === x0 ? CASH.hi : x >= x1 - 1 ? CASH.lo : CASH.c);
  for (let x = x0 + 1; x <= x1 - 1; x++) if (ok(x, n + 1)) g.set(x, n + 1, x >= x1 - 2 ? CASH.deep : x === x0 + 1 ? CASH.c : CASH.lo);
  // 금 태그
  const s = soft(g0);
  if (v === "down") s.set(x1 - 2, n, GOLD);
  else if (v === "side") s.set(x0 + 1, n, GOLD);
}

// ═════════════ 낱개: 벨벳 케이프 (등) ═════════════
// 허리까지 오는 짧은 에메랄드 벨벳 케이프: 세로 주름마다 벨벳 윤기(밝은 줄) + 금 술 장식 밑단 + 금 테 스탠드 깃 + 앞가슴을 잇는 금 체인 걸쇠
export const VEL: T = { hi: 0x4cc090, c: 0x1e8460, lo: 0x125e44, deep: 0x0a3a2a };
function velCell(x: number, y: number, x0: number, x1: number): Color {
  if (x === x0) return VEL.lo;
  if (x === x1) return VEL.deep;
  // 세로 주름: 네 칸마다 밝은 윤기 · 그 옆 그늘
  const k = (x - x0 + 40) % 4;
  if (k === 1) return (y + x) % 5 === 0 ? VEL.c : VEL.hi;
  if (k === 3) return VEL.lo;
  return VEL.c;
}
function velvetBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  const g = brush(g0);
  const { cx, shY, shL, shR } = m;
  const S = sh();
  const bottom = Math.min(23, (bigBody(fb) ? Math.round(m.hy) + 4 : fb === "tall" ? shY + 6 : shY + 2) + (sit ? 1 : 0));
  const fringe = (x: number, y: number) => g.set(x, y, (x + 40) % 2 ? GOLD : GOLD_LO);
  // 왕관 외형은 몸 뒤에 담비털 망토가 넓게 덮는다 → 몸 뒤 자락(앞·옆 뒤 칸)은 그 망토에 가려 그리지 않는다
  if (body === "king" && layer === "back") return;
  const clampL = (x: number) => Math.max(x, cx - 7 + S);
  const clampR = (x: number) => Math.min(x, cx + 6 - S);
  if (v === "up" && layer === "front") {
    for (let y = shY - 1; y <= bottom; y++) {
      const spread = Math.max(0, 1 + Math.round((y - shY) * 0.5) - S);
      const x0 = clampL(shL - spread);
      const x1 = clampR(shR + spread);
      for (let x = x0; x <= x1; x++) {
        if (y === bottom) fringe(x, y);
        else if (y === bottom - 1) g.set(x, y, x === x0 || x === x1 ? GOLD_LO : (x + 40) % 2 ? VEL.deep : VEL.lo);
        else g.set(x, y, velCell(x, y, x0, x1));
      }
    }
    // 술 끝 (한 칸 걸러 아래로)
    const s = soft(g0);
    const sp = Math.max(0, 1 + Math.round((bottom - shY) * 0.5) - S);
    for (let x = clampL(shL - sp); x <= clampR(shR + sp); x += 2) s.set(x, bottom + 1, GOLD_LO);
    return;
  }
  if (v === "side" && layer === "front" && !objectBody(body)) {
    // 옆에서 보면 케이프가 몸 뒤쪽 절반을 덮는다 (어깨에서 술 밑단까지)
    for (let y = shY - 1; y <= bottom; y++)
      for (let x = 1; x < cx - 1; x++) {
        if (!g0.filled(x, y)) continue;
        g.set(x, y, y === bottom ? ((x + 40) % 2 ? GOLD : GOLD_LO) : y === bottom - 1 ? VEL.lo : velCell(x, y, 0, cx - 1));
      }
    return;
  }
  if (v === "side" && layer === "back") {
    for (let y = shY - 1; y <= bottom; y++) {
      const t = (y - shY + 1) / Math.max(1, bottom - shY + 1);
      const back = Math.max(0, Math.round(1 + t * 2) - S);
      const x0 = cx - back - 3;
      for (let x = x0; x <= cx; x++) {
        if (y === bottom) fringe(x, y);
        else g.set(x, y, x === x0 ? VEL.hi : velCell(x, y, x0 - 1, cx + 2));
      }
    }
    const s = soft(g0);
    const back = Math.max(0, 3 - S);
    for (let x = cx - back - 3; x <= cx - 2; x += 2) s.set(x, bottom + 1, GOLD_LO);
    return;
  }
  if (v === "down" && layer === "back") {
    for (let y = shY - 1; y <= bottom; y++) {
      const spread = Math.max(0, 1 + Math.round((y - shY) * 0.6) - S);
      const x0 = clampL(shL - spread);
      const x1 = clampR(shR + spread);
      for (let x = x0; x <= x1; x++) g.set(x, y, y === bottom ? ((x + 40) % 2 ? GOLD : GOLD_LO) : x === x0 ? VEL.hi : x === x1 ? VEL.deep : x < cx ? VEL.c : VEL.lo);
    }
    return;
  }
  if (v === "down" && layer === "front" && !objectBody(body)) {
    // 앞: 어깨를 감싼 케이프 자락이 양옆으로 내려온다 (몸 바깥 두 칸) + 목 가운데 금 브로치
    const n = neckY(m, fb);
    const top = bigBody(fb) ? Math.round(m.hy) + 2 : n + 1;
    for (let y = top; y <= bottom; y++) {
      let l = 99;
      let r = -1;
      for (let x = 1; x <= 18; x++)
        if (g0.filled(x, y)) {
          l = Math.min(l, x);
          r = Math.max(r, x);
        }
      if (r < 0) continue;
      const k = y - top;
      const wd = Math.min(2, 1 + (k >> 1));
      for (let d = 0; d < wd; d++) {
        g.set(l + d, y, y === bottom ? (d ? GOLD_LO : GOLD) : d ? VEL.c : VEL.hi);
        g.set(r - d, y, y === bottom ? (d ? GOLD : GOLD_LO) : d ? VEL.lo : VEL.deep);
      }
    }
    const s = soft(g0);
    s.set(cx - 1, n + 1, GOLD_HI);
    s.set(cx, n + 1, GOLD);
    s.set(cx - 1, n + 2, GOLD_LO);
  }
}
/** 머리를 다 그린 뒤: 금 테 스탠드 깃 (앞·옆은 머리 옆 빈칸에, 뒤는 몸판을 한 번 더 + 뒷덜미 깃) */
function velvetOver(g0: Grid, v: V, m: GearM, fb: FB, _top: number, body: string): void {
  if (!HEADED.has(fb)) return;
  // 왕관 외형은 담비털 깃이 이미 목을 감싼다 → 앞·옆 깃은 생략 (뒷모습 몸판은 그린다)
  if (body === "king" && v !== "up") return;
  const { neck, shL, shR, cx } = m;
  const rx = Math.round(m.rx);
  const collar = (t: Grid, x: number, y: number, d: number) => {
    t.set(x, y, VEL.c);
    t.set(x, y - 1, VEL.hi);
    t.set(x + d, y - 1, VEL.lo);
    t.set(x, y - 2, GOLD);
  };
  if (v === "down") {
    behindRec(g0, (t) => {
      collar(t, cx - rx - 1, neck - 1, 1);
      collar(t, cx + rx, neck - 1, -1);
    });
    return;
  }
  if (v === "side") {
    behindRec(g0, (t) => collar(t, cx - rx - 1, neck - 1, 1));
    return;
  }
  velvetBack(g0, v, m, fb, "front", 0, 0, body);
  const g = brush(g0);
  const c0 = Math.floor((shL + shR + 1) / 2);
  const shHalf = Math.max(3, Math.floor((shR - shL + 1) / 2));
  for (const k of [0, 1, 2] as const) {
    const y = neck - 2 + k;
    const h = (k === 0 ? shHalf - 1 : shHalf) - Math.min(sh(), 2);
    const l = c0 - h;
    const r = c0 + h - 1;
    for (let x = l; x <= r; x++) g.set(x, y, k === 0 ? (x >= r - 1 ? GOLD_LO : GOLD) : k === 1 ? (x <= l ? VEL.hi : x >= r - 1 ? VEL.lo : VEL.c) : x >= r - 1 ? VEL.deep : VEL.lo);
  }
}

// ═════════════ 낱개: 금장 하드 캐리어 (등) ═════════════
// 등에 멘 미니 하드 캐리어(트렁크): 미드나잇 네이비 단단한 껍데기(세로 홈 결) + 금 테·금 모서리 보호대·금 잠금쇠 둘 + 바닥 바퀴 둘 +
// 위로 뽑아 올린 금 손잡이 기둥 (뒤·옆에서 머리 뒤로 솟는다). 앞에서는 금 체인 어깨끈. 껍데기 4톤만 염색
export const CAR: T = { hi: 0x5a6aa8, c: 0x2e3a72, lo: 0x1e2852, deep: 0x121838 };
const WHEEL = 0x1a1a20;
type Box = { x0: number; x1: number; y0: number; y1: number };
function carrierBox(v: V, m: GearM, fb: FB): Box {
  const { cx, shY } = m;
  const big = bigBody(fb);
  const S = sh();
  if (v === "side") {
    const y0 = (big ? Math.round(m.hy) - 3 : shY - 2) + (S >= 2 ? 1 : 0);
    // 11/29 물속에선 물결이 트렁크 폭만큼 번지고 외형 등급 테(붕어빵 장수·셀렉트숍 주인)가 그 물결을 감싸 칸 왼쪽 끝에 닿았다 → 물속은 5칸 안쪽부터
    return { x0: Math.max(CTX.group === "water" ? 5 : 2, cx - 7 + Math.min(S, 2)), x1: cx - 4, y0, y1: Math.min(23, y0 + 6) };
  }
  const w = (fb === "tall" ? 6 : big ? 8 : 7) - Math.min(S, 2);
  const x0 = Math.round(cx - w / 2);
  if (v === "up") {
    // 11/29 운영자 「뒷모습이 뭔가 잘리는 것 같다」: 트렁크 윗부분이 머리에 가려 아랫단만 남았다 → 뒷모습은 머리를 다 그린 뒤 통째로 (carrierOver).
    //  높이 일곱 줄은 늘 그대로 (앉으면 몸이 내려가도 위로 올려 바닥 24줄 안 — 바퀴 한 줄 여유)
    const y1 = Math.min(23, (big ? Math.round(m.hy) + 3 : shY + 4) - (S >= 3 ? 1 : 0));
    return { x0, x1: x0 + w - 1, y0: y1 - 6, y1 };
  }
  const y0 = (big ? Math.round(m.hy) - 3 : shY - 2) + (S >= 3 ? 1 : 0);
  return { x0, x1: x0 + w - 1, y0, y1: Math.min(23, y0 + 6) };
}
function paintCase(g: Grid, b: Box): void {
  const { x0, x1, y0, y1 } = b;
  const mid = Math.round((y0 + y1) / 2);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let c: Color;
      if (y === y0) c = x === x0 ? GOLD_HI : x === x1 ? GOLD_LO : GOLD;
      else if (y === y1) c = x === x0 ? GOLD : x >= x1 - 1 ? GOLD_DEEP : GOLD_LO;
      else if ((y === y0 + 1 || y === y1 - 1) && (x === x0 || x === x1)) c = x === x0 ? GOLD : GOLD_LO;
      else if (x === x0) c = CAR.hi;
      else if (x === x1) c = CAR.deep;
      else c = (x - x0) % 2 === 0 ? CAR.lo : CAR.c;
      g.set(x, y, c);
    }
  // 금 잠금쇠 둘 (가운데 줄)
  if (x1 - x0 >= 4) {
    g.set(x0 + 1, mid, GOLD_HI);
    g.set(x1 - 1, mid, GOLD);
  }
}
function carrierBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, _sit: number, body: string): void {
  // 왕관 외형: 몸 뒤 칸은 담비털 망토가 덮는다 (앞·옆에선 안 보인다)
  if (body === "king" && layer === "back") return;
  const g = brush(g0);
  const s = soft(g0);
  const b = carrierBox(v, m, fb);
  // 뒷모습 트렁크는 머리를 다 그린 뒤 carrierOver가 통째로 그린다 (몸판 자리에서 그리면 머리에 윗부분이 가린다)
  if (v === "up") return;
  if (v === "side" && layer === "back") {
    paintCase(g, b);
    s.set(b.x0, b.y1 + 1, WHEEL);
    s.set(b.x1 - 1, b.y1 + 1, WHEEL);
    // 뽑아 올린 손잡이 기둥 (머리 뒤로)
    for (let y = b.y0 - 3; y < b.y0; y++) g.set(b.x0 + 1, y, y === b.y0 - 3 ? GOLD_HI : GOLD_LO);
    g.set(b.x0 + 2, b.y0 - 3, GOLD);
    return;
  }
  if (v === "down" && layer === "back") {
    // 몸 뒤 (어깨 양옆으로 금 모서리가 살짝)
    paintCase(g, { ...b, x0: b.x0 - 1, x1: b.x1 + 1 });
    return;
  }
  if (v === "down" && layer === "front" && !objectBody(body)) {
    // 금 체인 어깨끈 (한 칸 걸러 밝은 고리)
    const n = neckY(m, fb);
    const ys = bigBody(fb) ? [n, n + 1, n + 2] : [n + 1, n + 2, n + 3];
    const l = bigBody(fb) ? m.cx - 4 : m.shL + 1;
    const r = bigBody(fb) ? m.cx + 3 : m.shR - 1;
    ys.forEach((y, i) => {
      if (!g0.filled(l, y) || !g0.filled(r, y)) return;
      s.set(l, y, i % 2 ? GOLD_LO : GOLD);
      s.set(r, y, i % 2 ? GOLD : GOLD_LO);
    });
  }
}
/** 뒷모습: 머리를 다 그린 뒤 머리 뒤로 솟은 손잡이 기둥 둘 + 금 손잡이 (캐리어가 머리보다 앞 — 보는 사람 쪽) */
function carrierOver(g0: Grid, v: V, m: GearM, fb: FB): void {
  if (v !== "up") return;
  const g = brush(g0);
  const b = carrierBox(v, m, fb);
  // 트렁크 통째로 (뒷덜미 위로 — 등에 멘 것이 보는 사람 쪽) + 바퀴 둘
  paintCase(g, b);
  const s = soft(g0);
  s.set(b.x0 + 1, b.y1 + 1, WHEEL);
  s.set(b.x1 - 1, b.y1 + 1, WHEEL);
  const l = b.x0 + 2;
  const r = b.x1 - 2;
  const top = Math.max(SAFE_TOP, b.y0 - 3);
  for (let y = top + 1; y < b.y0; y++) {
    g.set(l, y, GOLD_LO);
    g.set(r, y, GOLD_LO);
  }
  for (let x = l; x <= r; x++) g.set(x, top, x === l ? GOLD_HI : x === r ? GOLD_LO : GOLD);
  // 손잡이 가죽 (가운데)
  for (let x = l + 1; x < r; x++) g.set(x, top, CAR.deep);
}

// ── 손 칸: 미니 퀼팅 백 · 금장 스키 폴 (빈 레이어에 그린다 → avatarCore drawHeld가 몸 위에 얹고 외곽선을 두른다. 뒤는 뒤집어 몸 뒤로) ──
/** 눈과 그 둘레 (가리면 안 되는 칸) */
function eyeGuard(fb: FB, v: V, m: GearM): (x: number, y: number) => boolean {
  const e = eyes(fb, v, m);
  return (x, y) => e.xs.some((ex) => Math.abs(x - ex) <= 1 && y >= e.y - 1 && y <= e.y + 2);
}
function hit(art: readonly string[], ox: number, oy: number, bad: (x: number, y: number) => boolean): boolean {
  return art.some((r, j) => [...r].some((ch, i) => ch !== "." && bad(ox + i, oy + j)));
}
// 미니 퀼팅 백: 와인빛 퀼팅(마름모 누빔) + 금 체인 손잡이 + 금 돌림 잠금쇠 (글자·무늬 없음)
export const QB: T = { hi: 0xd85a78, c: 0xa8284a, lo: 0x7c1634, deep: 0x520c22 };
const QB_ART = [".ggg.", "g...g", "hcccd", "hqGqd", "qcqcq", "lqcqd"];
const QB_PAL: Record<string, Color> = { g: GOLD, G: GOLD_HI, d: QB.deep, l: QB.lo, h: QB.hi, q: QB.lo, c: QB.c };
function quiltHand(g0: Grid, v: V, m: GearM, fb: FB): void {
  const g = brush(g0);
  const art = sh() >= 1 ? QB_ART.slice(1) : QB_ART;
  const h = art.length;
  const bad = eyeGuard(fb, v, m);
  let x = Math.min(16 - 4 - sh(), m.hx - 2);
  let y = Math.min(24 - h + 1, m.hY - 2);
  for (let k = 0; k < 6 && hit(art, x, y, bad); k++) y = Math.min(24 - h + 1, y + 1);
  if (hit(art, x, y, bad)) x = Math.min(12 - sh(), x + 2);
  stamp(g, art, QB_PAL, x, y);
}
// 금장 스키 폴 두 자루: 검정 가죽 손잡이 + 가는 금 막대 둘(사이로 외곽선이 지나 두 자루로 보인다) + 끝 가까이 눈 바퀴(짙은 원반) + 금 촉
export const POLE: T = { hi: 0x6a6a7c, c: 0x34343e, lo: 0x22222a, deep: 0x121218 };
const poleTop = (m: GearM, fb: FB) => Math.max(SAFE_TOP + 1, Math.min(m.hY - 9, fb === "tall" ? m.hY - 9 : m.top + 1));
function poleXs(v: V, m: GearM, fb: FB, top: number): number[] {
  const bad = eyeGuard(fb, v, m);
  const clash = (x: number) => {
    for (let y = top; y <= 24; y++) if (bad(x, y)) return true;
    return false;
  };
  const r = Math.min(16 - sh(), m.hx + 1);
  // 눈에 걸리면 두 자루를 붙여 세우고, 그래도 걸리면 한 자루만
  return clash(r - 2) ? (clash(r - 1) ? [r] : [r - 1, r]) : [r - 2, r];
}
function poleHand(g0: Grid, v: V, m: GearM, fb: FB): void {
  const g = brush(g0);
  const tip = 24;
  const top = poleTop(m, fb);
  const GR = POLE;
  const xs = poleXs(v, m, fb, top);
  xs.forEach((x, i) => {
    const t0 = top + i; // 두 자루 손잡이 높이를 한 칸 엇갈리게
    for (let y = t0; y <= tip; y++) {
      const k = y - t0;
      let c: Color;
      if (k === 0) c = GR.hi;
      else if (k === 1) c = GR.c;
      else if (y === tip) c = GOLD_DEEP;
      else c = (k + i) % 5 === 2 ? GOLD_HI : GOLD;
      g.set(x, y, c);
    }
    // 손잡이 위 금 캡
    g.set(x, t0 - 1, GOLD_HI);
    // 손목 끈 (손잡이 아래 바깥으로 작은 고리 — 첫 자루만)
    if (i === 0) {
      g.set(x - 1, t0 + 2, GR.c);
      g.set(x - 1, t0 + 3, GR.hi);
    }
    // 눈 바퀴 (끝에서 두 줄 위: 짙은 원반 + 금 테)
    for (let x2 = x - 1; x2 <= Math.min(16 - sh(), x + 1); x2++) g.set(x2, tip - 2, x2 < x ? GOLD_HI : x2 > x ? GOLD_LO : GR.c);
  });
}
function poleGlow(g: Grid, v: V, m: GearM, fb: FB): void {
  if (v === "up") return;
  const top = poleTop(m, fb);
  const xs = poleXs(v, m, fb, top);
  if (g.filled(xs[0], top + 4)) soft(g).set(xs[0], top + 4, SHINE);
}

// ════════════════════ 11/29 2차 (protocol SELECT_WAVE2_IDS — 수레 판매는 운영자가 열 때까지 닫힘: lib/selectShop/cart SELECT_WAVE2_OPEN) ════════════════════
// 시안 ~/Desktop/목요일작업/셀렉트숍시안/2차 01·02 (검사스크립트/art/gear2.ts)를 옮겼다 — 운영자 11/29 위임으로 시안 추천안 그대로 (실크 스카프 사파이어).
//  세트 ② 「호텔 라운지」 ns_fedora 벨벳 페도라(머리 — 귀까지 덮음) · ns_vsuit 와인 벨벳 수트(옷) · ns_silk 실크 스카프(목) · ns_flute 샴페인 잔(손) · ns_chand 샹들리에 오라(오라 — selectFx)
//  세트 ④ 「요트 클럽」 ns_ycap 화이트 요트 캡(머리 — 귀까지 덮음) · ns_blazer 네이비 블레이저(옷) · ns_knit 스트라이프 니트 숄(목) · ns_scope 황동 망원경(손) · ns_spray 물보라 오라(오라 — selectFx)
// 염색: 천 4톤만 (블레이저 흰 바지·수트 공단 깃·셔츠·금·황동·유리·진주는 그대로). 손 칸은 1차처럼 염색 없음.

// ═════════════ ② 벨벳 페도라 (머리) ═════════════
// 가운데가 눌린(핀치) 크라운 + 앞이 살짝 내려간 챙 + 샴페인 금 리본 띠 + 띠 옆 와인 보석 핀. 블랙 플럼 벨벳 4톤(염색), 금 띠·보석은 그대로
export const FED: T = { hi: 0x7c6688, c: 0x3e2e4a, lo: 0x2a1e34, deep: 0x160e1e };
const PIN = 0xc8304e;
function fedoraHead(g0: Grid, v: V, m: GearM, fb: FB, top: number): void {
  const g = brush(g0);
  const { cx } = m;
  const H = Math.max(3, Math.round(m.rx));
  const S = sh();
  const side = v === "side";
  const brimY = top + 1;
  // 크라운 (위에서): 핀치 윗줄 → 몸통 두 줄 → 금 띠. 반폭은 머리보다 한 칸 좁게 (윗줄은 두 칸) — 줄임 단계 1부터 윗줄을 내린다
  // 줄임 단계: 1 챙 한 칸 · 2 챙 두 칸 + 크라운 윗줄 내림 · 3~ 크라운도 한 칸씩 좁게
  const crownTop = top - 3 + (S >= 2 ? 1 : 0);
  const narrow = Math.max(0, S - 2);
  const half = (y: number) => Math.max(2, (y === crownTop ? H - 2 : H - 1) - narrow);
  const lean = side ? 1 : 0;
  for (let y = crownTop; y <= top; y++) {
    const h = half(y);
    const x0 = cx - h + (y < top ? lean : 0);
    const x1 = cx + h - 1 + (y < top ? lean : 0);
    const mid = side ? x0 + Math.floor((x1 - x0) / 2) : -1;
    for (let x = x0; x <= x1; x++) {
      let c: Color;
      if (y === top) c = x === x0 ? GOLD_HI : x >= x1 - 1 ? GOLD_LO : GOLD; // 샴페인 금 띠
      else if (y === crownTop && (side ? x === mid : x === cx - 1 || x === cx)) c = FED.deep; // 핀치: 정수리 가운데가 눌려 두 봉우리
      else if (x === x0) c = FED.hi;
      else if (x === x1) c = FED.deep;
      else if (x === x1 - 1) c = FED.lo;
      else if (y === crownTop || (x === x0 + 1 && y === crownTop + 1)) c = FED.hi; // 벨벳 윤기 (윗면 · 왼쪽 위)
      else c = FED.c;
      g.set(x, y, c);
    }
  }
  // 띠 옆 와인 보석 핀 한 점 (앞: 보는 사람 왼쪽 / 옆: 뒤쪽 / 뒤: 오른쪽)
  const ph = half(top);
  g.set(v === "up" ? cx + ph - 3 : cx - ph + 1, top, PIN);
  // 챙: 머리보다 양옆 한 칸 넓게 (줄임 단계 2부터 머리 폭) — 끝이 위로 말린다
  const B = Math.max(2, H + 1 - S);
  if (side) {
    const x0 = cx - B + 1;
    const x1 = cx + B + 1 - Math.min(S, 2);
    for (let x = x0; x <= x1; x++) g.set(x, brimY, x === x0 ? FED.lo : x === x1 ? FED.lo : x <= x0 + 1 ? FED.hi : FED.c);
    // 앞챙은 내려가고 뒤챙은 말려 올라간다
    g.set(x1, brimY + 1, FED.deep);
    if (S < 2) g.set(x0, brimY - 1, FED.hi);
    return;
  }
  const x0 = cx - B;
  const x1 = cx + B - 1;
  for (let x = x0; x <= x1; x++) g.set(x, brimY, x === x0 ? FED.hi : x === x1 ? FED.deep : x === x1 - 1 ? FED.lo : FED.c);
  if (S < 2) {
    g.set(x0, brimY - 1, FED.hi);
    g.set(x1, brimY - 1, FED.lo);
  }
  if (v === "down" && S < 3) {
    // 앞챙이 가운데만 한 줄 내려온다 (스냅 브림 — 그늘)
    for (let x = cx - 2; x <= cx + 1; x++) g.set(x, brimY + 1, x === cx + 1 ? FED.deep : FED.lo);
  }
}

// ═════════════ ④ 화이트 요트 캡 (머리) ═════════════
// 위가 넓게 퍼진 흰 크라운(납작한 윗면) + 남색 띠 + 그 위 금 꼰줄 + 가운데 금 월계 배지 + 검정 광택 챙. 흰 크라운 4톤(염색), 띠·챙·금은 그대로
export const YC: T = { hi: 0xfcfcf6, c: 0xe8ebe6, lo: 0xc6ccc8, deep: 0x96a0a4 };
const BAND = 0x1e2848;
const BAND_HI = 0x34406a;
const VISOR = 0x14161e;
const VISOR_HI = 0x5a6278;
function yachtHead(g0: Grid, v: V, m: GearM, fb: FB, top: number): void {
  const g = brush(g0);
  const { cx } = m;
  const H = Math.max(3, Math.round(m.rx));
  const S = sh();
  const side = v === "side";
  // 크라운 납작한 윗면(top-2) → 퍼진 흰 테(top-1, 머리보다 한 칸씩 넓게) → 남색 띠(top) → 검정 광택 챙(top+1, 앞)
  // 줄임 단계: 1 퍼진 테를 머리 폭으로 · 2~ 크라운·띠를 한 칸씩 좁게
  const over = S >= 1 ? 0 : 1;
  const nr = Math.min(Math.max(0, S - 1), Math.max(0, H - 3));
  const lean = side ? 1 : 0;
  const rowsDef: [number, number, number][] = [
    [top - 2, cx - H + 1 + nr + lean, cx + H - 2 - nr + lean],
    [top - 1, cx - H - over + 1 + nr + lean, cx + H + over - 2 - nr + lean],
    [top, cx - H + 1 + nr, cx + H - 2 - nr],
  ];
  for (const [y, x0, x1] of rowsDef) {
    if (S >= 4 && y === top - 2) continue;
    for (let x = x0; x <= x1; x++) {
      let c: Color;
      if (y === top) c = x === x0 ? BAND_HI : BAND;
      else if (y === top - 2) c = x === x1 ? YC.lo : x === x0 ? YC.c : YC.hi;
      else c = x === x0 ? YC.c : x === x1 ? YC.deep : x === x1 - 1 ? YC.lo : YC.c;
      g.set(x, y, c);
    }
  }
  if (v === "up") {
    // 뒤: 띠 양끝 금 단추
    g.set(cx - H + 2 + nr, top, GOLD_LO);
    g.set(cx + H - 3 - nr, top, GOLD_LO);
    return;
  }
  if (side) {
    // 옆: 띠 앞쪽 금 단추 + 앞으로 뻗은 검정 챙 (끝이 살짝 내려간다)
    const fx = cx + H - 2 - nr;
    g.set(fx - 1, top, GOLD);
    const tip = fx + 2 - Math.min(S, 2);
    for (let x = fx - 1; x <= tip; x++) g.set(x, top + 1, x === fx - 1 ? VISOR_HI : VISOR);
    g.set(tip, top + 2, VISOR);
    return;
  }
  // 앞: 금 배지 (띠 가운데 둘 + 흰 크라운에 걸친 꼭지 하나 — 월계 잎 모양, 글자·무늬 없음)
  g.set(cx - 1, top, GOLD_HI);
  g.set(cx, top, GOLD);
  g.set(cx - 1, top - 1, GOLD);
  g.set(cx, top - 1, GOLD_LO);
  // 검정 광택 챙 (머리 폭보다 좁게, 왼쪽 윗면 반짝) + 챙 양끝 금 단추
  const v0 = cx - H + 2 + nr;
  const v1 = cx + H - 3 - nr;
  for (let x = v0; x <= v1; x++) g.set(x, top + 1, x === v0 + 1 || x === v0 + 2 ? VISOR_HI : VISOR);
  g.set(v0 - 1, top + 1, GOLD);
  g.set(v1 + 1, top + 1, GOLD_LO);
}

// ── 몸통 옷 공용 ──
const SHIRT = 0xfaf8f2;
const SHIRT_LO = 0xd8d4cc;
const SATIN = 0x1c1620;
const SATIN_HI = 0x584a5a;
const SHOE = 0x1a1418;
const SHOE_HI = 0x4a3e46;

// ═════════════ ② 와인 벨벳 수트 (옷) ═════════════
// 와인 벨벳 재킷 + 같은 천 바지 (크러시드 벨벳 윤기 점) · 검정 공단 숄 깃이 V로 여며지고 그 안 흰 셔츠 · 금 단추 두 줄(더블) · 가슴 샴페인 행커치프 ·
// 검정 광택 구두 단. 벨벳 4톤(염색), 공단 깃·셔츠·금 단추·행커치프·구두는 그대로
export const VS: T = { hi: 0xc4566e, c: 0x7c1e38, lo: 0x5a1228, deep: 0x380a18 };
const HANKY = 0xf6e2a8;
function suitCell(x: number, y: number, a: number, b: number): Color {
  // 매끈한 벨벳: 왼쪽 빛 두 칸 · 오른쪽 그늘 두 칸 + 몸판 가운데 비스듬한 윤기 한 줄
  if (x === a) return VS.hi;
  if (x === b) return VS.deep;
  if (x === b - 1) return VS.lo;
  if (x === a + 1 && (y + 40) % 2 === 0) return VS.hi;
  return VS.c;
}
type Wear = {
  T: T;
  cell: (x: number, y: number, a: number, b: number) => Color;
  /** 재킷 아래 바지 (없으면 같은 천) */
  pants?: T;
  lapel: "shawl" | "notch";
  hanky: Color;
};
const SUIT_WEAR: Wear = { T: VS, cell: suitCell, lapel: "shawl", hanky: HANKY };

// ═════════════ ④ 네이비 블레이저 (옷) ═════════════
// 남색 더블 블레이저 (엉덩이까지) + 흰 바지 (가운데 주름) · 노치 깃(남색 그늘 + 흰 셔츠) · 금 단추 두 줄 넷 · 가슴 빨간 행커치프 · 갈색 보트 슈즈 단.
// 남색 4톤(염색), 흰 바지·셔츠·금 단추·행커치프·구두는 그대로
export const NB: T = { hi: 0x5a72b4, c: 0x24346c, lo: 0x18244e, deep: 0x0c1432 };
const PANTS: T = { hi: 0xfffef8, c: 0xf0eee4, lo: 0xd2cec2, deep: 0xa8a498 };
const DECK = 0x7a4a2a;
const DECK_HI = 0xa8724a;
const RED_HANKY = 0xd8343a;
function navyCell(x: number, y: number, a: number, b: number): Color {
  if (x === a) return NB.hi;
  if (x === b) return NB.deep;
  if (x === b - 1) return NB.lo;
  void y;
  return NB.c;
}
const BLAZER_WEAR: Wear = { T: NB, cell: navyCell, pants: PANTS, lapel: "notch", hanky: RED_HANKY };

function wearBack(wear: Wear, g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  const T0 = wear.T;
  const s = soft(g0);
  const P = wear.pants ?? T0;
  const pants = (x: number, a: number, b: number): Color => (wear.pants ? (x === a ? P.hi : x === b ? P.deep : x === b - 1 ? P.lo : P.c) : wear.cell(x, 0, a, b));
  const lapL = wear.lapel === "shawl" ? SATIN_HI : T0.hi;
  const lapR = wear.lapel === "shawl" ? SATIN : T0.deep;
  if (bigBody(fb)) {
    // 동글이·이불: 몸 위쪽 V 깃 + 단추, 아래 두 줄은 바지 색 + 구두
    const top = bigTop(w);
    const L = bigRows(g, w, top);
    const ys = [...L.keys()];
    const last = ys.length ? Math.max(...ys) : top;
    const hemY = top + Math.max(2, Math.round((last - top) * 0.55));
    for (const [y, [l, r]] of L)
      for (let x = l; x <= r; x++) {
        if (!g.filled(x, y)) continue;
        if (y > hemY) g.set(x, y, v !== "side" && x === cx - 1 && y === last ? P.deep : pants(x, l, r));
        else g.set(x, y, wear.cell(x, y, l, r));
      }
    if (v === "down") {
      // V 깃 + 셔츠 (두 줄)
      for (const [y, xs] of [[top, [cx - 1, cx]], [top + 1, []]] as const) {
        for (const x of xs) if (g.filled(x, y)) g.set(x, y, x === cx ? SHIRT_LO : SHIRT);
      }
      if (g.filled(cx - 2, top)) g.set(cx - 2, top, lapL);
      if (g.filled(cx + 1, top)) g.set(cx + 1, top, lapR);
      if (g.filled(cx - 1, top + 1)) g.set(cx - 1, top + 1, lapL);
      if (g.filled(cx, top + 1)) g.set(cx, top + 1, lapR);
      s.set(cx - 2, top + 2, GOLD_HI);
      s.set(cx + 1, top + 2, GOLD);
      s.set(cx + 3, top + 1, wear.hanky);
    } else if (v === "side") {
      const q = L.get(top + 2);
      if (q) s.set(q[1] - 1, top + 2, GOLD);
    }
    return;
  }
  const { top, bot } = torsoTB(w);
  const n = neckY(m, fb);
  const y0 = Math.min(top, n + 1);
  // 재킷 밑단: 몸통이 짧으면 깃 V 바로 아래 단추 줄까지 — 그 아래 한 줄 이상은 바지, 맨 아래 줄은 구두
  const tall = bot - n >= 8;
  const vDepth = tall ? 2 : 1;
  const hemY = Math.min(bot - 2, Math.max(n + vDepth + 1, Math.round(n + (bot - n) * 0.55)));
  for (let y = y0; y <= bot; y++) {
    const [l, r0] = span(w, y);
    row(g, y, l, r0 - 1, (x, a, b) => {
      if (y === bot) {
        // 구두 단 (앞·뒤는 가운데가 갈라진다)
        if (v !== "side" && (x === cx - 1 || x === cx)) return P.deep;
        if (wear.pants) return x === a ? DECK_HI : DECK;
        return x === a ? SHOE_HI : SHOE;
      }
      if (y > hemY) {
        if (v !== "side" && x === cx - 1) return P.lo; // 가운데 갈라짐 그늘
        return pants(x, a, b);
      }
      if (v === "up" && x === cx - 1 && y === hemY) return T0.deep; // 뒤트임
      return wear.cell(x, y, a, b);
    });
  }
  if (v === "down") {
    // 깃 V (목 줄은 wearNeck): 깊이 1~2줄 + 셔츠
    for (let k = 1; k <= vDepth; k++) {
      const y = n + k;
      if (k < vDepth) {
        g.set(cx - 2, y, lapL);
        g.set(cx - 1, y, SHIRT);
        g.set(cx, y, SHIRT_LO);
        g.set(cx + 1, y, lapR);
      } else {
        g.set(cx - 1, y, lapL);
        g.set(cx, y, lapR);
      }
    }
    // 금 단추 두 줄 (더블) — 둘째 줄은 자리가 있을 때만
    const b1 = n + vDepth + 1;
    if (b1 <= hemY) {
      s.set(cx - 2, b1, GOLD_HI);
      s.set(cx + 1, b1, GOLD);
    }
    if (b1 + 2 <= hemY) {
      s.set(cx - 2, b1 + 2, GOLD);
      s.set(cx + 1, b1 + 2, GOLD_LO);
    }
    // 가슴 행커치프 (입은 사람 왼쪽 = 보는 사람 오른쪽)
    const [, r0] = span(w, n + 1);
    if (r0 - 2 > cx + 2) s.set(r0 - 2, n + 1, wear.hanky);
  } else if (v === "side") {
    // 앞섶: 깃 한 줄 + 단추
    const [, rr] = span(w, n + 1);
    if (g0.filled(rr - 1, n + 1)) g.set(rr - 1, n + 1, lapR);
    if (g0.filled(rr - 2, n + 1)) g.set(rr - 2, n + 1, lapL);
    const by = Math.min(hemY, n + vDepth + 1);
    const [, rb] = span(w, by);
    s.set(rb - 2, by, GOLD);
  }
}
/** 깃 (목 줄): 앞은 셔츠 두 칸 + 깃(공단 숄 / 노치), 뒤·옆은 재킷 깃. 두건·키다리 기본 목도리 끝도 덮는다 */
function wearNeck(wear: Wear, g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  // 동글이·이불은 몸판(wearBack)에 깃이 있다. 박스·커피잔·튜브(몸판 없음)는 목 줄 깃만
  if (bigBody(fb) && !objectBody(body)) return;
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  const half = fb === "tall" ? 3 : 4;
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  const T0 = wear.T;
  const lapL = wear.lapel === "shawl" ? SATIN_HI : T0.hi;
  const lapR = wear.lapel === "shawl" ? SATIN : T0.deep;
  for (let x = x0; x <= x1; x++) {
    let c: Color = x === x0 ? T0.hi : x >= x1 - 1 ? T0.lo : T0.c;
    if (v === "down") {
      if (x === cx - 1) c = SHIRT;
      else if (x === cx) c = SHIRT_LO;
      else if (x === cx - 2) c = lapL;
      else if (x === cx + 1) c = lapR;
      else if (wear.lapel === "notch" && (x === cx - 3 || x === cx + 2)) c = T0.lo; // 노치 깃 끝
    } else if (v === "side" && x === x1) c = SHIRT;
    g.set(x, n, c);
  }
  hideScarfTail(g, v, m, body, (x, y) => (v === "down" ? (y === n + 1 && x > cx ? lapR : SHIRT) : wear.cell(x, y, 0, 99)));
}

// ═════════════ ② 실크 스카프 (목) ═════════════
// 목에 감아 매듭을 짓고 앞으로 부풀려 늘어뜨린 아이보리 실크 아스콧 (주름 결 + 잔 무늬 점) · 끝자락 금 실 테 · 매듭 위 진주 핀.
// 실크 4톤(염색), 금 테·진주 핀은 그대로. (주인 유령의 장밋빛 아스콧 · 캣아이의 샴페인 실크 헤드스카프와 갈리게 사파이어 — 운영자 11/29)
export const SAPH: T = { hi: 0x8ab8f4, c: 0x3a6ccc, lo: 0x24489a, deep: 0x142c66 };
const PEARL = 0xfffaf4;
function silkNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  const big = bigBody(fb) && !objectBody(body);
  const half = big ? 5 : fb === "tall" ? 3 : 4;
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  const ok = (x: number, y: number) => !(ring(x, y) && !g0.filled(x, y));
  // 목 띠 (감은 실크)
  for (let x = x0; x <= x1; x++) if (ok(x, n)) g.set(x, n, x === x0 ? SAPH.hi : x >= x1 - 1 ? SAPH.lo : (x + 40) % 3 === 0 ? SAPH.hi : SAPH.c);
  if (v === "up") return;
  hideScarfTail(g, v, m, body, (_x, y) => (y > n ? SAPH.lo : SAPH.c));
  const S = sh();
  if (v === "side") {
    // 앞가슴으로 부푼 자락 (두 줄 + 끝 금 테)
    const fx = x1 - 1;
    const pts: [number, number, Color][] = [
      [fx, n + 1, SAPH.hi],
      [fx + 1, n + 1, SAPH.c],
      [fx, n + 2, SAPH.c],
      [fx + 1, n + 2, SAPH.lo],
      [fx, n + 3 - Math.min(S, 1), GOLD],
    ];
    for (const [x, y, c] of pts) if (ok(x, y)) g.set(x, y, c);
    return;
  }
  // 앞: 매듭(목 줄 가운데 두 칸) + 아래로 부풀린 아스콧 자락 (넓어졌다 끝이 뾰족) — 왼쪽 윤기 · 오른쪽·끝 그늘 · 가운데 접힌 주름 한 줄
  g.set(cx - 1, n, SAPH.hi);
  g.set(cx, n, SAPH.lo);
  const len = Math.max(2, 4 - S);
  const widths = [2, 3, 2, 1].slice(0, len);
  widths.forEach((hw, k) => {
    const y = n + 1 + k;
    const a = cx - hw;
    const b = cx + hw - 1;
    const last = k === len - 1;
    for (let x = a; x <= b; x++) {
      if (!ok(x, y)) continue;
      let c: Color = x === a ? SAPH.hi : x === b ? SAPH.deep : x === b - 1 && hw > 1 ? SAPH.lo : SAPH.c;
      if (k === 1 && x === cx - 1) c = SAPH.lo; // 접힌 주름
      if (last && hw === 1) c = SAPH.lo;
      g.set(x, y, c);
    }
  });
  // 뾰족한 끝 금 실 + 매듭 진주 핀
  const ty = n + len;
  if (g0.filled(cx - 1, ty + 1)) g.set(cx - 1, ty + 1, GOLD);
  soft(g0).set(cx - 1, n + 1, PEARL);
}

// ═════════════ ④ 스트라이프 니트 숄 (목) ═════════════
// 어깨에 걸치고 소매를 가슴 앞에서 묶은 크림·빨강 줄무늬 니트 (요트 클럽 차림). 앞: 어깨 띠 + 가슴으로 내려와 묶은 소매 매듭,
// 뒤: 등에 늘어진 니트 몸판 (가로 줄무늬 + 골지 밑단), 옆: 등 쪽 몸판 + 앞으로 넘어온 소매. 빨강 줄 4톤(염색), 크림 줄은 그대로
export const KN: T = { hi: 0xf26a5c, c: 0xd03832, lo: 0xa02422, deep: 0x6e1418 };
const CREAM = 0xfbf5e6;
const CREAM_LO = 0xe0d4bc;
function knitNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  const big = bigBody(fb) && !objectBody(body);
  const half = (big ? 6 : fb === "tall" ? 3 : 4) + (big ? 0 : 1);
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  const ok = (x: number, y: number) => !(ring(x, y) && !g0.filled(x, y));
  const S = sh();
  // 줄무늬: 빨강 · 크림이 번갈아 (k = 줄 번호)
  const stripe = (k: number, edge: number) => (k % 2 === 0 ? (edge < 0 ? KN.hi : edge > 0 ? KN.lo : KN.c) : edge > 0 ? CREAM_LO : CREAM);
  if (v === "up") {
    // 등에 늘어진 몸판: 어깨 폭 그대로 n..n+4, 가로 줄무늬 + 골지 밑단 (빨강 그늘)
    const depth = Math.max(2, 4 - S);
    for (let k = 0; k <= depth; k++) {
      const y = n + k;
      for (let x = x0 - (k > 0 ? 1 : 0); x <= x1 + (k > 0 ? 1 : 0); x++) {
        if (!ok(x, y) || (k > 0 && !g0.filled(x, y))) continue;
        const e = x === x0 - (k > 0 ? 1 : 0) ? -1 : x >= x1 + (k > 0 ? 1 : 0) - 1 ? 1 : 0;
        g.set(x, y, k === depth ? ((x + 40) % 2 ? KN.lo : KN.deep) : stripe(k, e));
      }
    }
    return;
  }
  // 어깨 띠 (목 줄: 크림 / 어깨 줄: 빨강 — 둘이 겹친 니트 두께)
  for (let x = x0; x <= x1; x++) if (ok(x, n)) g.set(x, n, x === x0 ? KN.hi : x >= x1 - 1 ? KN.lo : (x + 40) % 2 ? KN.c : KN.hi);
  hideScarfTail(g, v, m, body, () => CREAM);
  if (v === "side") {
    // 등 쪽 몸판 (뒤로 두 칸) + 앞으로 넘어온 소매 한 가닥과 매듭
    for (let k = 1; k <= Math.max(1, 3 - S); k++) {
      const y = n + k;
      for (let x = x0 - 1; x <= x0 + 1; x++) if (ok(x, y) && g0.filled(x, y)) g.set(x, y, stripe(k, x === x0 - 1 ? -1 : 0));
    }
    const fx = x1 - 1;
    if (ok(fx, n + 1)) g.set(fx, n + 1, CREAM);
    if (ok(fx, n + 2)) g.set(fx, n + 2, KN.c);
    if (ok(fx + 1, n + 2)) g.set(fx + 1, n + 2, KN.lo);
    if (ok(fx, n + 3) && S < 2) g.set(fx, n + 3, KN.deep);
    return;
  }
  // 앞: 양 어깨에서 가슴 가운데로 비스듬히 내려오는 소매 둘 (줄무늬가 한 칸씩 번갈아) → 가운데 매듭 + 늘어진 소매 끝 둘
  const sl = (x: number, y: number, k: number, right: boolean) => ok(x, y) && g.set(x, y, k % 2 === 0 ? (right ? KN.lo : KN.hi) : right ? CREAM_LO : CREAM);
  const kd = S >= 3 ? 1 : 2;
  for (let k = 0; k < kd; k++) {
    const y = n + 1 + k;
    sl(x0 + 1 + k * 1, y, k, false);
    sl(x0 + 2 + k * 1, y, k + 1, false);
    sl(x1 - 1 - k * 1, y, k, true);
    sl(x1 - 2 - k * 1, y, k + 1, true);
  }
  // 매듭 (2×2 빨강 — 묶여 도톰). 줄임 단계 3부터 한 줄
  const ky = n + 1 + kd - (S >= 3 ? 1 : 0);
  const kk = (x: number, y: number, c: Color) => ok(x, y) && g.set(x, y, c);
  kk(cx - 1, ky, KN.hi);
  kk(cx, ky, KN.c);
  if (S < 3) {
    kk(cx - 1, ky - 1, KN.c);
    kk(cx, ky - 1, KN.lo);
  }
  // 소매 끝 (골지 크림 단) 둘이 늘어진다
  if (S < 2) {
    const sp = soft(g0);
    sp.set(cx - 2, ky + 1, CREAM);
    sp.set(cx + 1, ky + 1, CREAM_LO);
    if (S < 1) {
      sp.set(cx - 2, ky + 2, KN.lo);
      sp.set(cx + 1, ky + 2, KN.deep);
    }
  }
}

// ── 손 칸 (빈 레이어에 그린다 → avatarCore drawHeld가 몸 위에 얹고 외곽선을 두른다. 뒤는 몸 뒤로) ──

// ═════════════ ② 샴페인 잔 (손) ═════════════
// 가는 플루트 잔: 투명한 유리 테(밝은 하늘빛) · 금빛 샴페인과 오르는 기포 · 가는 다리 · 둥근 받침. 샴페인 4톤(미리보기 염색 — 로제·블루 칵테일), 유리는 그대로
export const CH: T = { hi: 0xfff4b8, c: 0xf2cc5a, lo: 0xd2a43a, deep: 0xa07a22 };
const GLASS = 0xcfe6f2;
const GLASS_HI = 0xf6fcff;
const GLASS_LO = 0x8eb2c8;
const FLUTE = [
  "w.W", // 테 (안이 비어 보이게 가운데 투명 — 외곽선이 잔 테를 그린다)
  "whW",
  "hbc",
  "cbc",
  "clc",
  ".d.",
  ".s.",
  ".s.",
  "sSs",
];
function flutePal(): Record<string, Color> {
  const t = CH;
  return { w: GLASS_HI, W: GLASS, h: t.hi, c: t.c, l: t.lo, d: t.deep, b: SHINE, s: GLASS, S: GLASS_LO };
}
function fluteHand(g0: Grid, v: V, m: GearM, fb: FB): void {
  const g = brush(g0);
  const art = sh() >= 1 ? FLUTE.filter((_, i) => i !== 6) : FLUTE;
  const h = art.length;
  const bad = eyeGuard(fb, v, m);
  // 다리(아래에서 셋째 줄)를 손에 쥔다
  let x = Math.min(16 - 2 - sh(), m.hx - 1);
  let y = Math.min(24 - h + 1, m.hY - h + 3);
  for (let k = 0; k < 6 && hit(art, x, y, bad); k++) y = Math.min(24 - h + 1, y + 1);
  if (hit(art, x, y, bad)) x = Math.min(14 - sh(), x + 2);
  stamp(g, art, flutePal(), x, y);
}
function fluteGlow(g: Grid, v: V, m: GearM, fb: FB): void {
  if (v === "up") return;
  void fb;
  // 기포 하나가 반짝 (유리 테 옆)
  const x = Math.min(16 - 2, m.hx - 1);
  const y = Math.min(24 - FLUTE.length + 1, m.hY - FLUTE.length + 3);
  if (g.filled(x + 1, y + 1)) soft(g).set(x + 1, y + 1, SHINE);
}

// ═════════════ ④ 황동 망원경 (손) ═════════════
// 손에서 앞·위로 비스듬히 든 황동 접이식 망원경: 접안부(가는 황동) → 가죽 감은 몸통 → 굵은 대물 통 + 끝 황동 테와 푸른 렌즈 반짝.
// 가죽 4톤(미리보기 염색), 황동·렌즈는 그대로
export const LTH: T = { hi: 0x9a6a42, c: 0x6a4428, lo: 0x4a2e1a, deep: 0x2e1c0e };
const BRASS = 0xdcaa4a;
const BRASS_HI = 0xfde8a4;
const BRASS_LO = 0xa47426;
const BRASS_DEEP = 0x6a4816;
const LENS = 0x8ad4ff;
const SCOPE = [
  "....gBL",
  "...gBLL",
  "...nBD.",
  "..kkD..",
  ".gkd...",
  ".bD....",
  "bD.....",
];
function scopePal(): Record<string, Color> {
  const t = LTH;
  return { g: BRASS_HI, L: LENS, B: BRASS, n: BRASS_LO, D: BRASS_DEEP, k: t.c, d: t.deep, b: BRASS };
}
function scopeHand(g0: Grid, v: V, m: GearM, fb: FB): void {
  const g = brush(g0);
  const art = sh() >= 1 ? SCOPE.slice(0, 6) : SCOPE;
  const h = art.length;
  const bad = eyeGuard(fb, v, m);
  let x = Math.min(16 - 6 - sh(), m.hx - 1);
  let y = Math.min(24 - h + 1, m.hY - h + 2);
  for (let k = 0; k < 6 && hit(art, x, y, bad); k++) y = Math.min(24 - h + 1, y + 1);
  if (hit(art, x, y, bad)) x = Math.min(10 - sh(), x + 2);
  stamp(g, art, scopePal(), x, y);
  // 가죽 띠 위 밝은 결 (한 칸)
  const t = LTH;
  g.set(x + 2, y + 4, t.hi);
}

// ── 등록 ──
/** 그리는 차례 = 키 순서 (옷 → 목 → 등 → 손 → 눈) */
const RAW: Record<string, SsItem> = {
  ns_fur: { back: furBack, neck: furNeck },
  ns_ski: { back: skiBack, neck: skiNeck },
  ns_chain: { neck: chainNeck, glow: chainGlow },
  ns_warmer: { neck: warmerNeck },
  ns_velvet: { headWorn: false, back: velvetBack, head: velvetOver },
  ns_carrier: { headWorn: false, back: carrierBack, head: carrierOver },
  ns_quilt: { hand: quiltHand },
  ns_pole: { hand: poleHand, glow: poleGlow },
  // 11/28 머리를 천으로 감싸 귀까지 가린다 (실크 스카프 · 니트 비니) — 모자처럼 머리에 쓴 것으로 본다
  ns_cateye: { covers: true, hidesEars: true, head: catEyeHead },
  ns_goggle: { covers: true, hidesEars: true, head: goggleHead },
  // 11/29 2차: 옷 → 목 → 손 → 머리 (두 모자는 귀까지 덮는다 — 운영자 11/29 「셀렉트숍 머리 꾸미기는 귀가 안 나오게」)
  ns_vsuit: { back: (g, v, m, fb, l, h, si, b) => wearBack(SUIT_WEAR, g, v, m, fb, l, h, si, b), neck: (g, v, m, fb, b) => wearNeck(SUIT_WEAR, g, v, m, fb, b) },
  ns_blazer: { back: (g, v, m, fb, l, h, si, b) => wearBack(BLAZER_WEAR, g, v, m, fb, l, h, si, b), neck: (g, v, m, fb, b) => wearNeck(BLAZER_WEAR, g, v, m, fb, b) },
  ns_silk: { neck: silkNeck },
  ns_knit: { neck: knitNeck },
  ns_flute: { hand: fluteHand, glow: fluteGlow },
  ns_scope: { hand: scopeHand },
  ns_fedora: { covers: true, hidesEars: true, head: fedoraHead },
  ns_ycap: { covers: true, hidesEars: true, head: yachtHead },
};
/** 모든 자리 그리기를 adapt로 감싼다 (칸 밖·가장자리에 닿으면 저절로 한 단계씩 줄여 다시). 손 칸은 빈 레이어에 그려 얹는다 */
export const SELECT_ITEMS: Readonly<Record<string, SsItem>> = Object.fromEntries(
  Object.entries(RAW).map(([id, it]) => [
    id,
    {
      ...it,
      ...(it.head ? { head: adapt(it.head, `${id}.head`) } : {}),
      ...(it.neck ? { neck: adapt(it.neck, `${id}.neck`) } : {}),
      ...(it.back ? { back: adapt(it.back, `${id}.back`) } : {}),
      ...(it.hand ? { hand: adapt(it.hand, `${id}.hand`, { layer: true }) } : {}),
      ...(it.glow ? { glow: adapt(it.glow, `${id}.glow`) } : {}),
    },
  ]),
);
/** 염색 묶음 (gearDye GEAR_DYE_REGIONS 모양): 천 4톤. 손 칸(백·폴)은 게임 염색 칸이 아니라 없다 */
export const SELECT_DYE: Readonly<Record<string, { colors: readonly Color[]; main: Color }>> = {
  ns_cateye: { colors: [SILK.hi, SILK.c, SILK.lo, SILK.deep], main: SILK.c },
  ns_goggle: { colors: [GOG.hi, GOG.c, GOG.lo, GOG.deep], main: GOG.c },
  ns_fur: { colors: [FUR.hi, FUR.c, FUR.lo, FUR.deep], main: FUR.c },
  ns_ski: { colors: [SKI.hi, SKI.c, SKI.lo, SKI.deep], main: SKI.c },
  ns_chain: { colors: [GEM.hi, GEM.c, GEM.lo, GEM.deep], main: GEM.c },
  ns_warmer: { colors: [CASH.hi, CASH.c, CASH.lo, CASH.deep], main: CASH.c },
  ns_velvet: { colors: [VEL.hi, VEL.c, VEL.lo, VEL.deep], main: VEL.c },
  ns_carrier: { colors: [CAR.hi, CAR.c, CAR.lo, CAR.deep], main: CAR.c },
  // 11/29 2차
  ns_fedora: { colors: [FED.hi, FED.c, FED.lo, FED.deep], main: FED.c },
  ns_ycap: { colors: [YC.hi, YC.c, YC.lo, YC.deep], main: YC.c },
  ns_vsuit: { colors: [VS.hi, VS.c, VS.lo, VS.deep], main: VS.c },
  ns_blazer: { colors: [NB.hi, NB.c, NB.lo, NB.deep], main: NB.c },
  ns_silk: { colors: [SAPH.hi, SAPH.c, SAPH.lo, SAPH.deep], main: SAPH.c },
  ns_knit: { colors: [KN.hi, KN.c, KN.lo, KN.deep], main: KN.c },
};
/** 셀렉트숍 시트 그림 id인지 */
export const isSelectGearArt = (id: string): boolean => id in RAW;

// ── 프레임마다: 동작 묶음 + 처음 그 몸으로 그릴 때 줄임 단계 미리 정하기 (raftGear와 같다) ──
let warmDraw: ((body: string, id: string) => void) | null = null;
export function setSelectGearWarm(fn: ((body: string, id: string) => void) | null): void {
  warmDraw = fn;
}
const warmed = new Set<string>();
let warming = false;
export function selectGearBeginFrame(body: string, group: string, ids: readonly string[]): void {
  CTX.group = group;
  if (warming || !warmDraw) return;
  for (const id of ids) {
    if (!(id in RAW)) continue;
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

// ── 아이콘 16×16 (가방·꾸미기 목록) ──
const IP = { G: GOLD, Y: GOLD_HI, L: GOLD_LO, W: SHINE } as const;
export const ICONS7: Readonly<Record<string, () => Grid>> = {
  ns_cateye: () =>
    iconOf(
      ["....sSsssS....", "..sssssssssss.", ".sSsssssSssssd", ".GGGGGGGGGGGg.", "kh..........hk", "khkkkk..kkkkhk", "kwlLLk..kwlLLk", "kpppMk..kpppMk", ".kppk....kppk.", "..kk......kk.."],
      { ...IP, k: CAT.c, h: CAT.hi, w: SHINE, l: LENS_T, L: LENS_T, p: LENS_B, M: LENS_M, s: SILK.c, S: SILK.hi, d: SILK.lo, g: GOLD_LO },
    ),
  ns_fur: () =>
    iconOf(
      ["...HHHHHH...", "..HHcHHcHH..", ".HHccdlccHH.", ".hccc.dcccl.", ".hcGY.dccll.", "hcccc.dccclD", "hcccc.dccclD", "hcccc.dccclD", "hcccc.dcccll", "hcccc.dcccll", "HcHcH.cHcHcl"],
      { ...IP, H: FUR.hi, h: FUR.hi, c: FUR.c, l: FUR.lo, d: FUR.lo, D: FUR.deep },
    ),
  ns_chain: () =>
    iconOf(
      ["GL........LG", "L..........L", "G..........G", ".L........L.", ".G........G.", "..LG....GL..", "....GLLG....", ".....YG.....", ".....rR.....", ".....Rd....."],
      { ...IP, r: GEM.hi, R: GEM.c, d: GEM.deep },
    ),
  ns_quilt: () =>
    iconOf(
      ["...GLLG...", "..L....L..", "..G....G..", "hcccccccld", "hqcqYqcqld", "cqcqGqcqcd", "qcqcqcqcqd", "cqcqcqcqcd", "lllllllldd"],
      { ...IP, h: QB.hi, c: QB.c, q: QB.lo, l: QB.lo, d: QB.deep },
    ),
  ns_heels: () =>
    iconOf(
      ["............W.", "kk.........WYW", "khk.........W.", "khhk..........", "khhhkk........", ".khhhhkk......", ".khhhhhhkkkkk.", ".G.kccccccccck", ".G..kkkkkkkkk.", ".L............"],
      { ...IP, k: 0x2a1e26, h: 0x6a4a5e, c: 0x3e2a36 },
    ),
  ns_goggle: () =>
    iconOf(
      ["dd.wwwwwwwww.dd", "ddwaabbccddewdd", "ddwabbccddeewdd", ".dwwwww.wwwwwd."],
      { ...IP, d: GOG.deep, w: GOG.hi, a: MIR[0], b: MIR[1], c: MIR[2], e: MIR[4], D: MIR[3] },
      (g, ox, oy) => {
        for (let x = 0; x < 15; x++) if (g.get(ox + x, oy + 1) >>> 8 === MIR[3] || x === 9 || x === 10) g.set(ox + x, oy + 1, MIR[3]);
        g.set(ox + 3, oy + 1, SHINE);
      },
    ),
  ns_ski: () =>
    iconOf(
      ["..hhhGhh..", ".hhcGccll.", "hcccLcccll", "hccc.cccll", "llll.llll.", "kkkYGkkkkk", "hccc.cccll", "hccc.cccll", "llll.llll.", "hcc..ccll.", "kkk..kkkk."],
      { ...IP, h: SKI.hi, c: SKI.c, l: SKI.lo, k: BELT },
    ),
  ns_warmer: () =>
    iconOf(
      ["..hhhhhhh...", ".hHhHhHhHl..", "hccccccccll.", "hcccccccGll.", "hccccccccll.", ".lllllllld..", "..dddddddd.."],
      { ...IP, h: CASH.hi, H: CASH.c, c: CASH.c, l: CASH.lo, d: CASH.deep },
    ),
  ns_pole: () =>
    iconOf(
      ["kk...kk", "kc...kc", ".G...G.", ".Y...G.", ".G...Y.", ".G...G.", ".G...G.", ".G...G.", ".G...G.", "YGL.YGL", ".G...G.", ".D...D."],
      { ...IP, k: POLE.hi, c: POLE.c, D: GOLD_DEEP },
    ),
  ns_powder: () =>
    iconOf(
      ["...W......W..", "..WsW..W.....", "...W..WsW....", "......sWs....", ".ssssssss....", "sbbbbbbbbs...", "sbddddddbs...", ".sbbbbbbs....", "..ssssss....."],
      { ...IP, s: 0xffffff, b: 0xcfe0f4, d: 0x8aa0c4 },
    ),
  ns_carrier: () =>
    iconOf(
      ["...YGGL...", "...L..L...", "...L..L...", "YGGGGGGGGL", "GhcLcLcLcL", "hcLcLcLcLd", "YcLcLcLcGd", "hcLcLcLcLd", "GhcLcLcLcL", "LGGGGGGGGD", ".k......k."],
      { ...IP, h: CAR.hi, c: CAR.c, L: GOLD_LO, d: CAR.deep, D: GOLD_DEEP, k: WHEEL },
    ),
  ns_velvet: () =>
    iconOf(
      ["...GYYG...", "..hcYGcl..", ".hcHcHcHl.", ".cHcHcHcl.", "hcHcHcHcld", "cHcHcHcHld", "lclclclcld", "GLGLGLGLGL", "L.L.L.L.L."],
      { ...IP, h: VEL.hi, H: VEL.hi, c: VEL.c, l: VEL.lo, d: VEL.deep },
    ),
  // ── 11/29 2차 ──
  ns_fedora: () =>
    iconOf(
      [".....hcdcl....", "....hccdccl...", "....hcccccl...", "....hcccccl...", "....YGGPGGL...", ".hhccccccccll.", "hcccccccccccld", ".llllllllllld."],
      { ...IP, h: FED.hi, c: FED.c, l: FED.lo, d: FED.deep, P: PIN },
    ),
  ns_ycap: () =>
    iconOf(
      ["...hhhhhhhh...", ".hhhhhhhhhhhl.", "hwwwwwwwwwwwll", ".bBbbbYGbbbbb.", "..GkKKkkkkkG..", "...kkkkkkkk..."],
      { ...IP, h: YC.hi, w: YC.c, l: YC.lo, b: BAND, B: BAND_HI, k: VISOR, K: VISOR_HI },
    ),
  ns_vsuit: () =>
    iconOf(
      ["..hhcssccl..", ".hccSWWscll.", "hcccSWWscqll", "hcccYssGccll", "hccccsscccll", "hcccGccLccll", "hccccccccccl", "hcccc..ccccl", "hcccc..ccccl", "kkkkk..kkkkk"],
      { ...IP, h: VS.hi, c: VS.c, l: VS.lo, s: SATIN, S: SATIN_HI, W: SHIRT, q: HANKY, k: SHOE },
    ),
  ns_blazer: () =>
    iconOf(
      ["..hhcnnccl..", ".hccNWWncll.", "hcccNWWncrll", "hcccYnnGccll", "hccccnnccccl", "hcccGccLccll", "pppppppppppq", "pppp..ppppq.", "pppp..ppppq.", "kkkk..kkkkk."],
      { ...IP, h: NB.hi, c: NB.c, l: NB.lo, n: NB.deep, N: NB.hi, W: SHIRT, r: RED_HANKY, p: PANTS.c, q: PANTS.lo, k: DECK },
    ),
  ns_silk: () =>
    iconOf(
      ["...hhccccll...", "..hc......cl..", "..hc......cl..", "...hcPccccl...", "....hcccld....", ".....hccd.....", "......cd......", "......G......."],
      { ...IP, h: SAPH.hi, c: SAPH.c, l: SAPH.lo, d: SAPH.deep, P: PEARL },
    ),
  ns_knit: () =>
    iconOf(
      ["rcrcrcrcrcrc", "c..........r", "rr........cc", ".cc......rr.", "..rr....cc..", "...ccRRrr...", "....RRRR....", "...cc..rr...", "...rr..cc..."],
      { ...IP, r: KN.c, R: KN.hi, c: CREAM },
    ),
  ns_flute: () =>
    iconOf(
      [".w.W.", "wbhcW", "whcbW", "wccdW", "whccW", ".wcW.", "..s..", "..s..", "..s..", ".sSs.", "sSSSs"],
      { ...IP, w: GLASS_HI, W: GLASS, h: CH.hi, c: CH.c, d: CH.deep, b: SHINE, s: GLASS, S: GLASS_LO },
    ),
  ns_scope: () =>
    iconOf(
      ["........gL", ".......gBL", "......gBBD", ".....BBBD.", "....kkkD..", "...kkdD...", "..gkdD....", ".bbD......", "bbD.......", "bD........"],
      { ...IP, g: BRASS_HI, L: LENS, B: BRASS, D: BRASS_DEEP, k: LTH.c, d: LTH.deep, b: BRASS },
    ),
  ns_chand: () =>
    iconOf(
      ["......o......", "......G......", "F.....g.....F", "w..F.oGo.F..w", "w..w..G..w..w", "G..G.gYg.G..G", "GGGGGGYGGGGGG", ".c.c.oGo.c.c.", ".C...oGo...C.", "......c......", ".....cWc.....", "......C......"],
      { ...IP, o: GOLD_LO, F: 0xffd86a, w: 0xfff8ee, c: 0xdff4ff, C: 0x9ccce8, W: SHINE },
    ),
  ns_spray: () =>
    iconOf(
      ["..W...W...W..", ".a..W.a.W..a.", "...a.WaW.a...", "W...aaWaa...W", "..a.aWWWa.a..", ".....aaa.....", "ffffaFFFaffff", "fAAAAAAAAAAAf", ".ffffffffffff"],
      { ...IP, W: SHINE, a: 0x7ad0f0, A: 0x3a90c0, f: 0xf6fbff, F: 0xc8e2f2 },
      undefined,
      0x1e3a5a,
    ),
};
export const GEAR7: Readonly<Record<string, SsItem>> = SELECT_ITEMS;
