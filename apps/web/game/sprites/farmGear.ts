// 12/9 바닷가 「달물결 양식장」 전용 코디 (양식장 입장권 — protocol seaFarm.ts FARM_GEAR). 좌대 코디(raftGear.ts)와 같은 틀·같은 규칙, 그림만 바다 양식장.
//  7일  fm_buoycap  부표 비니 (머리)          — 주황 부표 같은 니트 비니 + 흰 띠 + 꼭대기 부표 방울
//  30일 fm_apron    방수 작업 앞치마 (옷)      — 검붉은 고무 앞치마(광택 줄) + 앞주머니에 꽂은 노란 고무장갑, 뒤는 허리끈 리본
//  30일 fm_creel    전복 망태 (등)             — 초록 그물 망태 + 망태 위로 보이는 전복 껍데기 둘
//  영구 fm_sowester 물결 방수모 (머리) · fm_pearl 진주 부표 목걸이 (목) · fm_oilskin 은물결 작업복 (옷) · fm_netcape 황금 넙치 그물 망토 (등) — 넷이 한 벌 「은빛 물결」
// 좌대 세트(물빛·금 삿갓·찌·노란 장화·금 잉어)와 겹치지 않게: 남색·강철 파랑 + 은빛 물결 지그재그 · 진주 · 흰 고무장화 · 그물 무늬 + 부표 밑단 · 금 넙치(두 눈이 한쪽).
// 시트 칸(20×28) 밖·가장자리 1px에 닿으면 저절로 한 단계씩 줄여 다시 그린다 (adapt — raftGear와 같다). 줄임 단계는 꾸미기·자리·몸·방향·동작 묶음마다 그 묶음의
// 모든 프레임 중 가장 큰 값 (처음 그 몸으로 그릴 때 warm이 모든 프레임을 한 번 그려 정한다).
// 잘림 검사: farmGear.test.ts (16몸 × 4방향 × 28열, 1px 여백). 염색 묶음: gearDye GEAR_DYE_REGIONS (천 4톤 — 은 띠·진주 버클·부표·장갑·전복·금 넙치·장화는 그대로).
import type { GearM, GearView } from "./avatarGear";
import { Grid, type Color } from "./pixel";
import { bodyTier } from "@tomb/protocol";
import { bigBody, FIT_X0, FIT_X1, FIT_Y1, iconOf, NB_NUDGES, bootX, nbArgs, nudgeM, objectBody, safe, SAFE_TOP, type SsItem } from "./seasonSetKit";

type V = GearView;
type FB = string;
type T = { hi: Color; c: Color; lo: Color; deep: Color };

/** 잘림 검사용: 칸 밖이라 버려진 칠 (붓이 막은 것 — 그림이 잘렸다는 뜻) */
export const CLIP = { drops: [] as [number, number][], viol: 0, soft: 0 };
/** 지금 그리는 프레임의 동작 묶음 (raftGear CTX와 같은 이름) */
export const CTX = { group: "" };
export const colGroup = (col: number): string => (col < 12 ? "stand" : col < 14 ? "sit" : col < 15 ? "jump" : col < 17 ? "hang" : col < 21 ? "water" : col < 23 ? "swing" : col < 27 ? "act" : "lie");
let BIG = false;
let KING = false;
let TIER = 0;
const shearAt = (y: number) => (BIG && CTX.group === "act" ? Math.round(Math.max(0, 26 - y) / 8) : 0) + (KING && y >= 18 ? 4 : 0) + TIER;
const ring = (x: number, y: number) => x <= FIT_X0 + 1 + shearAt(y) || x >= FIT_X1 - 1 - shearAt(y) || y >= FIT_Y1 - 1;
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
/** 꾸미기·자리·몸·방향·동작 묶음마다 정한 줄임 단계 (farmGearBeginFrame의 warm이 미리 채운다) */
export const STICKY = new Map<string, number>();
/** 칸 밖·가장자리에 닿으면 처음 상태로 되돌리고 한 단계 줄여 다시 (raftGear adapt와 같다) */
function adapt<A extends unknown[]>(fn: (...a: A) => void, key = ""): (...a: A) => void {
  return (...a: A) => {
    const body = (a.slice(4).filter((x) => typeof x === "string").pop() as string) ?? "";
    const sk = `${key}|${body}|${a[1]}|${a[4] === "back" || a[4] === "front" ? a[4] : ""}|${CTX.group}`;
    const g = a[0] as Grid;
    const snap = g.px.slice();
    const d0 = CLIP.drops.length;
    BIG = bigBody(a[3] as string);
    KING = a.includes("king");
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

// ── 몸통 자리 (raftGear와 같은 사다리꼴) ──
type W = { v: V; m: GearM; fb: FB; body: string; sit: number };
function torsoTB(w: W): { top: number; bot: number } {
  const tall = w.fb === "tall";
  const sitDrop = w.sit === 1 ? 3 : w.sit === 2 ? 2 : 0;
  const top = w.body === "suit" ? w.m.neck : (tall ? 13 : 18) + sitDrop;
  const bot = Math.min(26, w.sit === 1 ? 26 : 24 + (w.sit === 2 ? 1 : 0));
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
  const hw = (tall ? 2.5 : 3) + (y - top) * spread;
  return [Math.floor(cx - hw), Math.ceil(cx + hw)];
}
function inBall(w: W, x: number, y: number): boolean {
  const ry = w.sit ? 5.5 : 6;
  return ((x + 0.5 - w.m.cx) / 6.5) ** 2 + ((y + 0.5 - w.m.hy) / ry) ** 2 <= 1;
}
/** 보이는 몸통 가운데쯤 줄 (머리·목도리가 몸통 윗줄을 덮는 몸이 많아 윗줄 대신 — 주머니·허리끈·물결 띠 자리) */
const midY = (top: number, bot: number) => top + Math.round((bot - top) * 0.45);
const bigTop = (w: W) => Math.round(w.m.hy) + (w.fb === "round" ? 2 : 4);
const neckY = (m: GearM, fb: FB) => (fb === "round" ? Math.round(m.hy) + 2 : fb === "sheet" ? Math.round(m.hy) + 4 : m.neck);
/** 이불·동글이 몸판 (얼굴 밑부터 — 가슴장화 wadersBack과 같은 자리). 줄마다 [왼, 오른] */
function bigRows(g: Grid, w: W, hem: number): { top: number; rows: Map<number, [number, number]> } {
  const { fb, m, sit } = w;
  const { cx } = m;
  const sheet = fb === "sheet";
  const top = sheet ? Math.round(m.hy) + 4 : bigTop(w) - 1;
  const hemY = sit === 1 ? 26 : sit === 2 ? 24 : 25;
  const inSheet = (x: number, y: number) => {
    const flare = y >= hemY - 3 ? 1 + (sit === 1 ? 1 : 0) : 0;
    return x >= cx - 6 - flare && x < cx + 6 + flare;
  };
  void hem;
  const rows = new Map<number, [number, number]>();
  for (let y = top; y < 27; y++) {
    let l = 99;
    let r = -1;
    for (let x = 1; x <= 18; x++) if (g.filled(x, y) && (sheet ? inSheet(x, y) : inBall(w, x, y))) { l = Math.min(l, x); r = Math.max(r, x); }
    if (r >= 0) rows.set(y, [l, r]);
  }
  return { top, rows };
}

// 공통 장식 색 (염색 묶음 밖)
const SILVER = 0xeef4f8;
const SILVER_LO = 0xbfcdda;
const BUOY_R = 0xe8392c;
const BUOY_RH = 0xff8466;
const BUOY_W = 0xfbf8f0;
const BUOY_WL = 0xd2ccbe;
const GOLD = 0xf6c83c;
const GOLD_HI = 0xfff2a8;
const GOLD_LO = 0xb88418;

// ═════════════ 1. 부표 비니 (7일) ═════════════
// 주황 부표처럼 동글한 니트: 가운데 흰 띠 · 접어 올린 골지 단 · 꼭대기 작은 부표 방울(흰·주황)
export const BCAP: T = { hi: 0xffa868, c: 0xf2762e, lo: 0xc8541c, deep: 0x8e3812 };
const BAND = 0xfaf8f2;
const BAND_LO = 0xd8d2c6;
function buoyCap(g0: Grid, v: V, m: GearM, _fb: FB, top: number): void {
  const g = brush(g0);
  const { cx } = m;
  const rx = Math.round(m.rx) - (SH >= 3 ? 1 : 0) - (SH >= 5 ? 1 : 0) - (SH >= 7 ? 1 : 0) - (SH >= 9 ? 1 : 0);
  const shift = v === "side" ? -1 : 0; // 옆모습은 방울이 살짝 뒤로
  // 둥근 부표 머리: 정수리(둥글게) → 머리 폭. 왼쪽 빛 · 오른쪽 그늘 · 가운데 흰 띠 한 줄
  const rowsDef: [number, number][] = [
    [top - 3, Math.max(2, Math.round(rx * 0.6))],
    [top - 2, Math.round(rx * 0.88)],
    [top - 1, rx],
    [top, rx],
  ];
  for (const [y, h] of rowsDef) {
    if (y < SAFE_TOP) continue;
    for (let x = cx - h; x < cx + h; x++) {
      const band = y === top - 1;
      const c = band ? (x >= cx + h - 2 ? BAND_LO : BAND) : x === cx - h ? BCAP.hi : x === cx + h - 1 ? BCAP.deep : x === cx + h - 2 ? BCAP.lo : y === top - 3 || x === cx - h + 1 ? BCAP.hi : BCAP.c;
      g.set(x, y, c);
    }
  }
  // 접어 올린 골지 단 (두툼한 한 줄 — 짙은·바탕 번갈아)
  for (let x = cx - rx; x < cx + rx; x++) g.set(x, top + 1, x === cx - rx ? BCAP.c : x >= cx + rx - 1 ? BCAP.deep : (x + 40) % 2 ? BCAP.lo : BCAP.c);
  // 꼭대기 부표 방울 (흰 위 · 주황 아래, 2×2 — 칸이 좁으면 흰 한 줄만)
  const py = top - 5;
  if (SH < 3 && py >= SAFE_TOP) {
    g.set(cx - 1 + shift, py, BAND);
    g.set(cx + shift, py, BAND_LO);
    g.set(cx - 1 + shift, py + 1, BCAP.hi);
    g.set(cx + shift, py + 1, BCAP.lo);
  } else if (top - 4 >= SAFE_TOP) {
    g.set(cx - 1 + shift, top - 4, BAND);
    g.set(cx + shift, top - 4, BAND_LO);
  }
}

// ═════════════ 2. 방수 작업 앞치마 (30일) ═════════════
// 검붉은 고무 앞치마: 왼쪽 광택 줄 · 가슴판 + 목끈 · 앞주머니에 노란 고무장갑 손가락 둘 / 뒤 = 허리끈 리본 + X 어깨끈
export const APR: T = { hi: 0xe26a7c, c: 0xb03c52, lo: 0x862c3e, deep: 0x5c1c2a };
const GLOVE = 0xffd23a;
const GLOVE_LO = 0xe0a020;
const aprCell = (x: number, a: number, b: number): Color => (x === a ? APR.lo : x === a + 1 ? APR.hi : x === b ? APR.deep : x === b - 1 ? APR.lo : APR.c);
function gloves(g: Grid, x: number, y: number): void {
  g.set(x, y, GLOVE);
  g.set(x + 1, y, GLOVE_LO);
  g.set(x + 1, y - 1, GLOVE);
}
function apronBig(g0: Grid, w: W, hem: number): void {
  const g = brush(g0);
  const { v, m } = w;
  const { cx } = m;
  const { top, rows } = bigRows(g0, w, hem);
  if (v === "up") {
    // 뒤: 허리끈 한 줄 + 리본
    const y = Math.min(23, top + 3);
    const q = rows.get(y);
    if (q) for (let x = q[0] + 1; x <= q[1] - 1; x++) g.set(x, y, APR.deep);
    put(g, [[-2, -1], [1, -1]], APR.c, cx, y);
    put(g, [[-1, 0], [0, 0]], APR.lo, cx, y);
    put(soft(g0), [[-2, 1], [1, 1]], APR.deep, cx, y);
    return;
  }
  for (const [y, [l, r]] of rows) {
    const a = v === "side" ? Math.max(l + 1, cx) : l + 1;
    const b = r - 1;
    for (let x = a; x <= b; x++) if (g0.filled(x, y)) g.set(x, y, y === top ? APR.hi : aprCell(x, a, b));
  }
  // 어깨끈 (윗단 모서리 → 바깥 위로 두 칸) · 앞주머니 + 장갑
  if (v === "down") {
    for (const [x0, d] of [[cx - 3, -1], [cx + 2, 1]] as const) for (let k = 1; k <= 2; k++) soft(g0).set(x0 + d * k, top - k, APR.deep);
    const py = Math.min(23, top + 3);
    for (let x = cx - 2; x <= cx + 1; x++) if (rows.has(py)) g.set(x, py, APR.deep);
    gloves(soft(g0), cx, py - 1);
  } else {
    for (let k = 1; k <= 2; k++) soft(g0).set(cx - 1, top - k, APR.deep);
    const py = Math.min(23, top + 3);
    for (let x = cx + 1; x <= cx + 3; x++) if (rows.get(py) && x < rows.get(py)![1]) g.set(x, py, APR.deep);
    gloves(soft(g0), cx + 1, py - 1);
  }
}
function apronBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const w: W = { v, m, fb, body, sit };
  if (bigBody(fb)) return apronBig(g0, w, hem);
  const g = brush(g0);
  const { cx } = m;
  const { top, bot } = torsoTB(w);
  const n = neckY(m, fb);
  if (v === "up") {
    // 뒤: X 어깨끈 + 허리끈 + 리본
    for (let k = 0; k < 4; k++) {
      g.set(cx - 3 + k, n + k, APR.deep);
      g.set(cx + 2 - k, n + k, APR.deep);
    }
    const y = Math.min(bot - 1, midY(top, bot));
    const [l0, r0] = span(w, Math.max(y, top));
    for (let x = l0; x <= r0 - 1; x++) g.set(x, y, APR.deep);
    put(g, [[-2, -1], [1, -1]], APR.c, cx, y);
    put(g, [[-1, 0], [0, 0]], APR.lo, cx, y);
    put(soft(g0), [[-2, 1], [1, 1]], APR.deep, cx, y);
    return;
  }
  // 가슴판(좁게) → 허리부터 몸 폭보다 한 칸씩 안쪽 (옆은 앞쪽 반만)
  for (let y = n; y <= bot; y++) {
    const [l0, r0] = span(w, Math.max(y, top));
    const bib = y < top + 1;
    let a = bib ? cx - 2 : l0 + 1;
    let b = bib ? cx + 1 : r0 - 2;
    if (v === "side") {
      a = bib ? cx : cx;
      b = bib ? cx + 1 : r0 - 1;
    }
    row(g, y, a, b, (x, p, q) => (y === bot ? (x >= q - 1 ? APR.deep : APR.lo) : aprCell(x, p, q)));
  }
  const py = Math.min(bot - 1, midY(top, bot) + 1);
  if (v === "down") {
    // 목끈 (가슴판 위 모서리 → 목 뒤로) + 앞주머니 + 장갑
    for (const [x0, d] of [[cx - 3, -1], [cx + 2, 1]] as const) for (let k = 0; k < 3; k++) soft(g0).set(x0 + d * Math.min(k, 1), n - k + 1, APR.deep);
    for (let x = cx - 2; x <= cx + 1; x++) g.set(x, py, APR.deep);
    gloves(soft(g0), cx, py - 1);
  } else {
    for (let k = 0; k < 3; k++) g.set(cx - 1, n - 1 + k, APR.deep);
    const [, r0] = span(w, Math.max(py, top));
    for (let x = cx + 1; x <= r0 - 2; x++) g.set(x, py, APR.deep);
    gloves(soft(g0), cx + 1, py - 1);
    // 허리 뒤 리본 끝
    const [l0] = span(w, midY(top, bot));
    soft(g0).set(l0 - 1, midY(top, bot), APR.deep);
  }
}
/** 앞을 가리는 몸(상자·머그잔·튜브): 목 줄에 가슴판 윗단 + 목끈 + 장갑 (가슴장화 wadersNeck과 같은 규칙) */
function apronNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  if (!objectBody(body)) return;
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  if (v === "down") {
    row(g, n, cx - 2, cx + 1, (x, a, b) => (x === a ? APR.lo : x === a + 1 ? APR.hi : x === b ? APR.deep : APR.c));
    for (const [x0, d] of [[cx - 3, -1], [cx + 2, 1]] as const) for (let k = 0; k < 2; k++) soft(g0).set(x0 + d * k, n - k, APR.deep);
    gloves(soft(g0), cx, n - 1);
  } else if (v === "up") {
    for (let k = 0; k < 2; k++) {
      g.set(cx - 2 + k, n + k, APR.deep);
      g.set(cx + 1 - k, n + k, APR.deep);
    }
  } else {
    g.set(cx + 1, n, APR.c);
    g.set(cx, n, APR.hi);
    g.set(cx - 1, n, APR.deep);
  }
}

// ═════════════ 3. 전복 망태 (30일) ═════════════
// 초록 그물 망태 (마름모 그물코) + 테두리 밧줄 + 위로 삐죽 나온 전복 껍데기 둘 (갈색 겉 · 무지갯빛 속)
export const CREEL: T = { hi: 0x7cc88a, c: 0x3e9a5a, lo: 0x2a7444, deep: 0x1a4e2e };
const ROPE = 0xc8a46a;
const ROPE_LO = 0x8e6e3e;
const SHELL = 0x8a6a4a;
const SHELL_LO = 0x5e4632;
const NACRE = 0xd8f0ec;
const NACRE_P = 0xf0d4e6;
const NACRE_B = 0x9ac8dc;
/** 망태 (가운데 위 x0,y0 · 폭 wd · 높이 ht): 밧줄 테 + 그물코 + 둥근 밑 */
function creelBag(g: Grid, x0: number, y0: number, wd: number, ht: number): void {
  for (let dy = 0; dy < ht; dy++) {
    const y = y0 + dy;
    const inset = dy === ht - 1 ? 1 : 0;
    for (let x = x0 + inset; x < x0 + wd - inset; x++) {
      if (dy === 0) {
        g.set(x, y, (x + 40) % 2 ? ROPE : ROPE_LO);
        continue;
      }
      const edgeL = x === x0 + inset;
      const edgeR = x === x0 + wd - 1 - inset;
      const knot = (x + dy + 40) % 2 === 0;
      g.set(x, y, edgeL ? CREEL.hi : edgeR ? CREEL.deep : dy === ht - 1 ? CREEL.lo : knot ? CREEL.c : CREEL.lo);
    }
  }
  // 전복 둘 (테 위로 한 줄 — 겉은 갈색, 속은 진주빛)
  const sx = x0 + 1;
  g.set(sx, y0 - 1, SHELL);
  g.set(sx + 1, y0 - 1, NACRE);
  g.set(sx + 2, y0 - 1, NACRE_P);
  if (wd >= 7) {
    g.set(x0 + wd - 3, y0 - 1, NACRE_B);
    g.set(x0 + wd - 2, y0 - 1, SHELL_LO);
    if (y0 - 2 >= SAFE_TOP) g.set(x0 + wd - 3, y0 - 2, SHELL);
  }
  if (y0 - 2 >= SAFE_TOP) g.set(sx + 1, y0 - 2, SHELL);
}
function creelGear(g: Grid, v: V, m: GearM, fb: FB): void {
  const { cx, shY } = m;
  const big = bigBody(fb);
  if (v === "up") {
    // 뒤: 등 가운데 (어깨 아래부터)
    const wd = big ? 8 : 7;
    const ht = Math.max(4, 6 - Math.max(0, SH - 2));
    const y0 = Math.min(24 - ht + 1, shY + 1);
    creelBag(g, cx - Math.floor(wd / 2), y0, wd, ht);
    return;
  }
  if (v === "side") {
    // 옆: 등에 멘 망태가 몸 뒤쪽 가장자리에 걸친다 (몸 위에 그린다 — 배낭처럼)
    const wd = 5;
    const ht = Math.max(4, 6 - Math.max(0, SH - 3));
    const x0 = cx - (big ? 10 : 8) + SH;
    const y0 = Math.min(24 - ht + 1, shY);
    creelBag(g, x0, y0, wd, ht);
    return;
  }
  // 앞: 왼 어깨 너머로 망태 윗단·전복이 보인다 (몸 뒤 빈칸에만)
  const wd = 6;
  const x0 = cx - (big ? 10 : 9) + SH;
  const y0 = Math.max(SAFE_TOP + 2, shY - 3) + (SH >= 4 ? 1 : 0);
  creelBag(g, x0, y0, wd, Math.min(7, 25 - y0));
}
function creelBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, _sit: number, body: string): void {
  const g = brush(g0);
  if (v === "up") return;
  // 앞: 가슴을 가로지르는 멜빵 (왼 어깨 → 오른 허리)
  if (layer === "front" && v === "down" && !bigBody(fb) && !objectBody(body)) {
    const { shR, shY } = m;
    for (let k = 0; k < 5 && shY + k <= 24; k++) g.set(shR - 1 - k, shY + k, k % 2 ? ROPE_LO : ROPE);
  }
}
function creelBehind(g0: Grid, v: V, m: GearM, fb: FB): void {
  if (v === "up" || v === "side") return creelGear(brush(g0), v, m, fb);
  behindRec(g0, (t) => creelGear(t, v, m, fb));
}

// ═════════════ 4. 영구 세트: 물결 방수모 (머리) ═════════════
// 남색 방수모: 둥근 머리 + 은빛 물결 지그재그 띠 + 앞챙 짧게 · 뒤챙 길게(목덜미까지) · 옆 귀덮개 + 크라운 옆에 꽂은 작은 빨강·흰 부표
export const SOW: T = { hi: 0x7c96e0, c: 0x4e6ec0, lo: 0x3a5298, deep: 0x263870 };
function sowesterHead(g0: Grid, v: V, m: GearM, _fb: FB, top: number): void {
  const g = brush(g0);
  const { cx } = m;
  const rx = Math.round(m.rx);
  const side = v === "side";
  const brim = top + 1;
  // 줄임 단계 순서: 뒷챙 길이 → 챙 폭 → 옆모습 크라운 뒤로 밀기 → 크라운 폭 → 크라운 꼭대기 줄
  const sx = side && SH < 4 ? -1 : 0; // 옆모습은 크라운이 살짝 뒤로
  const C = Math.max(2, rx - Math.max(0, SH - 4));
  const crown: [number, number][] = [
    [top - 4, Math.max(2, Math.round(C * 0.4))],
    [top - 3, Math.round(C * 0.72)],
    [top - 2, Math.round(C * 0.92)],
    [top - 1, C],
    [top, C],
  ];
  const cut = Math.max(0, Math.min(2, SH - 6));
  for (const [y, h] of crown.slice(cut)) {
    if (y < SAFE_TOP) continue;
    const a = cx - h + sx;
    const b = cx + h - 1 + sx;
    for (let x = a; x <= b; x++) g.set(x, y, x === a ? SOW.hi : x === b ? SOW.deep : x === b - 1 ? SOW.lo : y <= top - 3 || x === a + 1 ? SOW.hi : SOW.c);
  }
  // 은빛 물결 띠: 한 줄 은실, 네 칸마다 한 칸씩 위로 솟는 물마루
  for (let x = cx - C + sx; x <= cx + C - 1 + sx; x++) {
    const crest = (x + 40) % 4 === 1;
    const right = x >= cx + C - 2 + sx;
    g.set(x, crest ? top - 2 : top - 1, right ? SILVER_LO : SILVER);
    if (crest) g.set(x, top - 1, SOW.c);
  }
  // 챙: 크라운보다 양옆 두 칸 넓게. 앞·뒤 = 양끝이 처지고(뒤는 목덜미를 덮는 뒷챙), 옆 = 앞챙 짧게 · 뒷챙 길게 아래로
  const B = C + (SH <= 2 ? 2 : SH === 3 ? 1 : 0);
  if (!side) {
    for (let x = cx - B; x < cx + B; x++) g.set(x, brim, x === cx - B ? SOW.hi : x >= cx + B - 1 ? SOW.deep : x >= cx + B - 2 ? SOW.lo : SOW.c);
    const droop = Math.max(0, (v === "up" ? 2 : 1) - Math.max(0, SH - 2));
    for (let k = 1; k <= droop; k++) {
      g.set(cx - B + (k - 1), brim + k, SOW.lo);
      g.set(cx + B - 1 - (k - 1), brim + k, SOW.deep);
    }
    if (v === "up") {
      // 뒷챙이 목덜미를 덮는다 (두 줄 — 아래로 갈수록 좁게)
      for (let k = 1; k <= 2 - Math.min(SH, 1); k++) for (let x = cx - B + k; x < cx + B - k; x++) g.set(x, brim + k, x >= cx + B - k - 2 ? SOW.deep : SOW.lo);
    }
    if (v === "down") {
      // 턱끈 (짙은 끈 두 가닥 — 얼굴 옆으로)
      soft(g0).set(cx - rx + 1, brim + 1, SOW.deep);
      soft(g0).set(cx + rx - 2, brim + 1, SOW.deep);
    }
  } else {
    const f = cx + C - 1 + sx;
    const bk = cx - C + sx;
    const back = Math.max(0, 2 - SH);
    for (let x = bk - back; x <= f + 1; x++) g.set(x, brim, x === bk - back ? SOW.hi : x >= f ? SOW.deep : SOW.c);
    // 뒷챙 (뒤로 비스듬히 두 줄 아래로)
    for (let k = 1; k <= Math.max(1, 3 - SH); k++) {
      g.set(bk - back + Math.floor(k / 2), brim + k, SOW.lo);
      g.set(bk - back + Math.floor(k / 2) + 1, brim + k, SOW.deep);
    }
  }
  // 작은 부표 장식 (빨강 머리 · 흰 배 — 크라운 옆에 꽂았다. 앞 = 오른쪽 · 옆 = 뒤쪽 · 뒤 = 왼쪽)
  if (SH < 5) {
    const bx = v === "down" ? cx + C - 3 : v === "up" ? cx - C + 1 : cx - C + sx + 1;
    const by = top - 4 + Math.min(cut, 1);
    if (by >= SAFE_TOP) {
      g.set(bx, by, BUOY_RH);
      g.set(bx + 1, by, BUOY_R);
      g.set(bx, by + 1, BUOY_W);
      g.set(bx + 1, by + 1, BUOY_WL);
    }
  }
}

// ═════════════ 5. 영구 세트: 진주 부표 목걸이 (목) ═════════════
// 진주 한 줄이 U자로 늘어지고 가운데에 작은 빨강·흰 부표 (뒤는 은 걸쇠)
export const PEARL: T = { hi: 0xfffdf6, c: 0xeee6d8, lo: 0xd2c6b4, deep: 0xa89a86 };
const CLASP = 0xc4ccd6;
function pearlNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  const half = (bigBody(fb) ? 6 : fb === "tall" ? 3 : 4) + (objectBody(body) ? 1 : 0) - Math.min(SH, 2);
  const x0 = v === "side" ? cx - half + 1 : cx - half;
  const x1 = cx + half - 1;
  const pearl = (x: number, y: number, k: number) => g.set(x, y, k % 3 === 0 ? PEARL.hi : k % 3 === 1 ? PEARL.c : PEARL.deep);
  if (v === "up") {
    for (let x = x0; x <= x1; x++) pearl(x, n, x);
    g.set(cx - 1, n, CLASP);
    return;
  }
  for (let x = x0; x <= x1; x++) pearl(x, n, x - x0);
  // 부표 (2칸 폭 · 3줄: 빨강 머리 · 흰 띠 · 빨강 끝)
  const buoy = (bx: number, by: number) => {
    const rows: [Color, Color][] = [
      [BUOY_RH, BUOY_R],
      [BUOY_W, BUOY_WL],
      [BUOY_R, 0xa82a20],
    ];
    rows.slice(0, Math.max(1, Math.min(3 - Math.max(0, SH - 2), 24 - by + 1))).forEach(([a, b], k) => {
      g.set(bx, by + k, a);
      g.set(bx + 1, by + k, b);
    });
  };
  if (v === "side") {
    // 옆: 앞(오른쪽)으로 늘어진 진주 둘 + 부표
    pearl(x1 - 2, n + 1, 1);
    buoy(x1 - 2, n + 2 - Math.min(SH, 1));
    return;
  }
  // 앞: U자 (양옆 한 줄 아래 진주) + 가운데 부표
  if (SH < 2) {
    pearl(cx - 3, n + 1, 0);
    pearl(cx + 2, n + 1, 2);
  }
  pearl(cx - 2, n + 1 + (SH < 2 ? 1 : 0), 1);
  pearl(cx + 1, n + 1 + (SH < 2 ? 1 : 0), 3);
  buoy(cx - 1, n + 1);
}

// ═════════════ 6. 영구 세트: 은물결 작업복 (옷) ═════════════
// 강철 파랑 방수 멜빵 작업복: 가슴판 + 어깨 멜빵 + 은 버클 + 가슴을 두른 은빛 물결 띠(두 줄 지그재그), 발엔 남색 목 띠를 두른 흰 고무장화
export const OIL: T = { hi: 0x8cb0d4, c: 0x5f86b2, lo: 0x46688e, deep: 0x2e4868 };
const BUCKLE = 0xdfe6ee;
const BOOT = 0xeef2f4;
const BOOT_HI = 0xffffff;
const BOOT_LO = 0xbcc6d0;
const BOOT_BAND = 0x34446a;
/** 물결 띠 두 줄 (yA 윗줄 · yA+1 아랫줄): 짝수 칸 아래 · 홀수 칸 위 — 이미 작업복을 칠한 칸만 */
function waveBand(g: Grid, yA: number, x0: number, x1: number, painted: (x: number, y: number) => boolean): void {
  // 아랫줄 은실 한 줄 + 네 칸마다 한 칸씩 위로 솟는 물마루 (물결 방수모 띠와 같은 무늬)
  for (let x = x0; x <= x1; x++) {
    const y = (x + 40) % 4 === 1 ? yA : yA + 1;
    if (!painted(x, y)) continue;
    g.set(x, y, x >= x1 - 1 ? SILVER_LO : SILVER);
  }
}
function oilskinBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", hem: number, sit: number, body: string): void {
  const g = brush(g0);
  if (layer !== "front" || objectBody(body)) return;
  const { cx } = m;
  const w: W = { v, m, fb, body, sit };
  const n = neckY(m, fb);
  const mine = new Set<number>();
  const mark = (x: number, y: number) => mine.add(y * 32 + x);
  if (bigBody(fb)) {
    // 이불·동글이: 얼굴 밑에서 평평하게 끊는다 (가슴장화와 같은 자리 — 얼굴에 천·버클을 올리지 않는다)
    const { top, rows } = bigRows(g0, w, hem);
    for (const [y, [l, r]] of rows)
      for (let x = l; x <= r; x++)
        if (g0.filled(x, y)) {
          g.set(x, y, x === l ? OIL.hi : x >= r - 1 ? (x === r ? OIL.deep : OIL.lo) : y === top ? OIL.hi : OIL.c);
          mark(x, y);
        }
    const yb = top + 2;
    const q = rows.get(yb);
    if (q && yb + 1 <= 24) waveBand(g, yb, q[0] + 1, q[1] - 1, (x, y) => mine.has(y * 32 + x));
    if (v === "side") {
      g.set(cx - 1, top, BUCKLE);
      for (let k = 1; k <= 2; k++) g.set(cx - 1, top - k, OIL.deep);
    } else {
      for (const [x0, d] of [[cx - 3, -1], [cx + 2, 1]] as const) {
        g.set(x0, top, v === "down" ? BUCKLE : OIL.deep);
        for (let k = 1; k <= 2; k++) g.set(x0 + d * k, top - k, OIL.deep);
      }
    }
    if (sit !== 0) return;
    const hemY = 25;
    if (fb === "sheet") {
      // 밑단 물결 이빨 둘을 흰 장화로 (가슴장화와 같은 자리 — 걸을 때 한 칸씩)
      const tooth = (x: number) => (x + hem + 9) % 3 === 0;
      const lx = bootX(g0, [cx - 3, cx - 4, cx - 2], tooth, hemY - 2, hemY);
      const rx = bootX(g0, [cx + 1, cx, cx + 2], tooth, hemY - 2, hemY);
      for (const x of [lx, rx])
        for (let y = hemY - 2; y <= hemY; y++) {
          const c = y === hemY - 2 ? BOOT_BAND : y === hemY ? BOOT_LO : null;
          g.set(x, y, c ?? BOOT_HI);
          g.set(x + 1, y, c ?? BOOT);
        }
    } else {
      const hy = Math.round(m.hy);
      for (let y = hy + 5; y <= FIT_Y1; y++)
        for (let x = cx - 7; x <= cx + 6; x++) {
          if (!g.filled(x, y) || inBall(w, x, y)) continue;
          const left = !(g.filled(x - 1, y) && !inBall(w, x - 1, y));
          const below = y < FIT_Y1 && g.filled(x, y + 1) && !inBall(w, x, y + 1);
          g.set(x, y, !below ? BOOT_LO : left ? BOOT_HI : BOOT);
        }
    }
    return;
  }
  const { top, bot } = torsoTB(w);
  for (let y = n; y <= bot; y++) {
    const [l0, r0] = span(w, Math.max(y, top));
    const bib = y < top + 1 && v !== "up";
    const l = bib ? cx - 2 : l0;
    const r = bib ? cx + 1 : r0 - 1;
    row(g, y, l, r, (x, a, b) => {
      mark(x, y);
      return y === bot ? (x >= b - 1 ? OIL.deep : OIL.lo) : x === a ? OIL.hi : x === b ? OIL.deep : x === b - 1 ? OIL.lo : OIL.c;
    });
  }
  // 가슴 물결 띠 (보이는 몸통 가운데 두 줄 — 몸통 폭 전부, 뒤로도 이어진다)
  const yb = midY(top, bot) - 1;
  if (yb + 1 <= bot - 1) {
    const [l0, r0] = span(w, yb + 1);
    waveBand(g, yb, l0 + 1, r0 - 2, (x, y) => mine.has(y * 32 + x));
  }
  if (v === "down") {
    for (const [x0, d] of [[cx - 3, -1], [cx + 2, 1]] as const) for (let k = 0; k < 3; k++) soft(g0).set(x0 + d * Math.min(k, 1), n - k + 1, OIL.deep);
    g.set(cx - 2, n, BUCKLE);
    g.set(cx + 1, n, BUCKLE);
  } else if (v === "up") {
    for (let k = 0; k < 4; k++) {
      g.set(cx - 3 + k, n + k, OIL.deep);
      g.set(cx + 2 - k, n + k, OIL.deep);
    }
  } else {
    for (let k = 0; k < 3; k++) g.set(cx + 1, n - 1 + k, OIL.deep);
    g.set(cx + 1, n, BUCKLE);
  }
}
/** 앞을 가리는 몸(상자·머그잔·튜브): 목 줄에 가슴판 윗단 + 멜빵 + 은 버클만 (장화 없음) */
function oilskinNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  if (!objectBody(body)) return;
  const g = brush(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  if (v === "down") {
    row(g, n, cx - 2, cx + 1, (x, a, b) => (x === a ? OIL.hi : x === b ? OIL.deep : OIL.c));
    g.set(cx - 2, n, BUCKLE);
    g.set(cx + 1, n, BUCKLE);
    for (const [x0, d] of [[cx - 3, -1], [cx + 2, 1]] as const) for (let k = 0; k < 2; k++) soft(g0).set(x0 + d * k, n - k, OIL.deep);
  } else if (v === "up") {
    for (let k = 0; k < 2; k++) {
      g.set(cx - 2 + k, n + k, OIL.deep);
      g.set(cx + 1 - k, n + k, OIL.deep);
    }
  } else {
    g.set(cx + 1, n, BUCKLE);
    g.set(cx + 1, n + 1, OIL.deep);
  }
}
/** 흰 고무장화: 그 프레임의 발 픽셀 위로 장화 목을 세운다 (raftGear wadersBoots와 같은 방법 — 맨 위 한 줄은 남색 띠) */
const FEET = new Set([0x2a2520, 0x221e1a]);
function oilskinBoots(g0: Grid): void {
  const g = brush(g0);
  const cols = new Map<number, number>();
  for (let y = 20; y <= FIT_Y1; y++)
    for (let x = FIT_X0; x <= FIT_X1; x++) {
      const v = g0.get(x, y);
      if (v & 255 && FEET.has(v >>> 8)) cols.set(x, Math.max(cols.get(x) ?? 0, y));
    }
  for (const [x, yb] of cols) {
    const left = !cols.has(x - 1);
    const right = !cols.has(x + 1);
    for (let y = yb - 3; y < yb; y++) {
      if (y < SAFE_TOP) continue;
      g.set(x, y, y === yb - 3 ? BOOT_BAND : left ? BOOT_HI : right ? BOOT_LO : BOOT);
    }
  }
}

// ═════════════ 7. 영구 세트: 황금 넙치 그물 망토 (등) ═════════════
// 바다색 그물 망토: 마름모 그물코 결 + 등판 금 넙치 문장(두 눈이 한쪽) + 밧줄 깃 + 밑단 부표 줄(흰 부표가 줄줄이)
export const NETC: T = { hi: 0x6c9cc8, c: 0x2e5a8c, lo: 0x22466e, deep: 0x15304e };
const FLOAT_W = 0xf8f4e8;
const FLOAT_LO = 0xd4ccb8;
const HEADED = new Set(["hood", "cat", "bun", "tall"]);
/** 금 넙치 문장 (7×4, 왼쪽을 보는 납작한 넙치 — 위아래 지느러미 테 · 두 눈이 비스듬히 한쪽에 · 오른쪽 부채 꼬리) */
const FLOUNDER = [".LLLL.T", "LeGgGGT", "LGeGGGT", ".LLLL.T"] as const;
function flounder(g: Grid, x0: number, y0: number): void {
  FLOUNDER.forEach((s, dy) => {
    for (let dx = 0; dx < s.length; dx++) {
      const ch = s[dx];
      if (ch === ".") continue;
      g.set(x0 + dx, y0 + dy, ch === "g" ? GOLD_HI : ch === "e" ? 0x3a2408 : ch === "T" || ch === "L" ? GOLD_LO : GOLD);
    }
  });
}
/** 망토 몸판 한 칸: 빛 왼쪽 · 그늘 오른쪽 · 그물코 (밝은 줄 마름모) */
function netCell(x: number, y: number, x0: number, x1: number): Color {
  if (x === x0) return NETC.hi;
  if (x === x1) return NETC.deep;
  if (x === x1 - 1) return NETC.lo;
  const a = (x + y + 400) % 4 === 0;
  const b = (x - y + 400) % 4 === 0;
  return a || b ? NETC.hi : NETC.c;
}
/** 밑단 부표 줄: 밧줄 위에 흰 부표 (세 칸마다 — 윗줄 빛·아랫줄 그늘) */
function floatHem(g: Grid, y: number, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x++) {
    const f = (x - x0) % 3 === 1;
    g.set(x, y, f ? FLOAT_LO : (x + 40) % 2 ? ROPE : ROPE_LO);
    if (f) g.set(x, y - 1, FLOAT_W);
  }
}
function netcapeBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", hem: number, sit: number, body: string): void {
  const g = brush(g0);
  const { cx, shY, shL, shR } = m;
  const bottom = 24;
  void sit;
  void hem;
  void body;
  const K = [0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0][Math.min(SH, 6)];
  const inset = Math.max(0, SH - 5);
  if (v === "up" && layer === "front") {
    let lo = 99;
    let hi = -1;
    for (let y = shY - 1; y <= bottom; y++) {
      const spread = Math.round((y - shY) * Math.max(0, 0.5 - 0.08 * SH)) + (SH < 2 && y >= bottom - 1 ? 1 : 0);
      const x0 = shL - spread + inset;
      const x1 = shR + spread - inset;
      if (y === bottom) [lo, hi] = [x0, x1];
      for (let x = x0; x <= x1; x++) g.set(x, y, y === shY - 1 ? ((x + 40) % 2 ? ROPE : ROPE_LO) : netCell(x, y, x0, x1));
    }
    floatHem(g, bottom, lo, hi);
    // 금 넙치: 머리를 따로 그리는 몸은 netcapeOver가 뒷덜미 깃까지 그린 뒤에 (깃이 문장 윗줄을 덮지 않게)
    if (!HEADED.has(fb)) flounder(soft(g0), cx - 4, Math.min(shY + 1, bottom - 5));
  } else if (v === "side" && layer === "back") {
    for (let y = shY; y <= bottom; y++) {
      const t = (y - shY) / Math.max(1, bottom - shY);
      const back = Math.max(0, Math.round(2 + t * (4 - Math.min(SH, 3))) - inset);
      const x0 = cx - back - 2;
      for (let x = x0; x <= cx; x++) g.set(x, y, x === x0 ? NETC.lo : netCell(x, y, x0 - 1, cx + 2));
      if (y === bottom) floatHem(g, y, x0, cx);
    }
    // 뒤로 끌리는 자락 끝에 매단 부표 하나 (밧줄 두 칸 + 흰 부표)
    const ex = cx - 7 + Math.min(SH, 3) + inset;
    if (SH < 4) {
      g.set(ex, bottom - 2, ROPE_LO);
      g.set(ex - 1, bottom - 1, FLOAT_W);
      g.set(ex - 1, bottom, FLOAT_LO);
    }
  } else if (v === "down" && layer === "back") {
    let lo = 99;
    let hi = -1;
    for (let y = shY; y <= bottom; y++) {
      const spread = (SH >= 5 ? 0 : 1) + Math.round((y - shY) * K) + (y >= bottom - 1 ? Math.max(0, 1 - SH) : 0);
      const x0 = shL - spread + inset;
      const x1 = shR + spread - inset;
      if (y === bottom) [lo, hi] = [x0, x1];
      for (let x = x0; x <= x1; x++) g.set(x, y, x === x0 ? NETC.hi : x < cx ? NETC.lo : NETC.c);
    }
    floatHem(g, bottom, lo, hi);
  } else if (v === "down" && layer === "front") {
    // 어깨 밧줄 매듭 + 흰 부표 구슬
    g.set(shL + 1, shY - 1, ROPE);
    g.set(shR - 1, shY - 1, ROPE_LO);
    g.set(shL + 1, shY, FLOAT_W);
    g.set(shR - 1, shY, FLOAT_LO);
  }
}
/** 그물 깃 (머리 옆 빈칸에 — 밧줄 깃이 목 뒤로 서고 끝에 흰 부표). dir = -1 왼쪽 · 1 오른쪽 */
function netCollar(t: Grid, x: number, y: number, dir: number): void {
  const pts: [number, number, Color][] = [
    [0, 0, NETC.lo],
    [0, -1, NETC.c],
    [1, -1, NETC.hi],
    [1, -2, NETC.c],
    [0, -2, NETC.hi],
    [1, -3, ROPE],
    [2, -3, FLOAT_W],
    [2, -2, FLOAT_LO],
  ];
  for (const [dx, dy, c] of pts) if (dx <= 2 - Math.max(0, SH - 1)) t.set(x + dir * dx, y + dy, c);
}
/** 머리를 다 그린 뒤: 앞·옆 = 머리 옆 그물 깃, 뒤 = 망토 몸판을 한 번 더 + 뒷덜미 밧줄 깃 */
function netcapeOver(g0: Grid, v: V, m: GearM, fb: FB, _top: number, body: string): void {
  if (!HEADED.has(fb)) return;
  const { neck, shL, shR, cx } = m;
  const rx = Math.round(m.rx);
  if (v === "down") {
    behindRec(g0, (t) => {
      netCollar(t, cx - rx - 1, neck - 1, -1);
      netCollar(t, cx + rx, neck - 1, 1);
    });
    return;
  }
  if (v === "side") {
    behindRec(g0, (t) => netCollar(t, cx - rx - 1, neck - 1, -1));
    return;
  }
  netcapeBack(g0, v, m, fb, "front", 0, 0, body);
  const g = brush(g0);
  const c0 = Math.floor((shL + shR + 1) / 2);
  const shHalf = Math.max(3, Math.floor((shR - shL + 1) / 2));
  for (const k of [0, 1, 2] as const) {
    const y = neck - 2 + k;
    const h = (k === 0 ? shHalf - 1 : shHalf) - Math.min(SH, 2);
    const l = c0 - h;
    const r = c0 + h - 1;
    for (let x = l; x <= r; x++) g.set(x, y, k === 0 ? ((x + 40) % 2 ? ROPE : ROPE_LO) : k === 1 ? (x <= l ? NETC.hi : x >= r - 1 ? NETC.lo : (x + 40) % 2 ? NETC.hi : NETC.c) : x >= r - 1 ? NETC.deep : NETC.lo);
  }
  netCollar(soft(g0), c0 - shHalf - 1, neck - 1, -1);
  netCollar(soft(g0), c0 + shHalf, neck - 1, 1);
  flounder(soft(g0), cx - 4, Math.max(neck + 1, Math.min(m.shY + 1, 24 - 5)));
}

// ── 등록 ──
// 머리 둘(비니·방수모)은 고양이·토끼 귀까지 덮는다 (hidesEars — 귀가 모자 천 위에 얼룩처럼 겹치지 않게, 셀렉트숍 머리 꾸미기와 같은 규칙)
const FM_RAW: Readonly<Record<string, SsItem>> = {
  fm_buoycap: { covers: true, hidesEars: true, head: (g, v, m, fb, top) => buoyCap(g, v, m, fb, top) },
  fm_apron: { back: apronBack, neck: apronNeck },
  fm_creel: { headWorn: false, back: creelBack, head: (g, v, m, fb) => creelBehind(g, v, m, fb) },
  fm_sowester: { covers: true, hidesEars: true, head: (g, v, m, fb, top) => sowesterHead(g, v, m, fb, top) },
  fm_pearl: { neck: pearlNeck },
  fm_oilskin: { headWorn: false, back: oilskinBack, neck: oilskinNeck, head: (g) => oilskinBoots(g) },
  fm_netcape: { headWorn: false, back: netcapeBack, head: netcapeOver },
};
/** 모든 자리 그리기를 adapt로 감싼다 (칸 밖·가장자리에 닿으면 저절로 한 단계씩 줄여 다시) */
export const FM_ITEMS: Readonly<Record<string, SsItem>> = Object.fromEntries(
  Object.entries(FM_RAW).map(([id, it]) => [
    id,
    {
      ...it,
      ...(it.head ? { head: adapt(it.head, `${id}.head`) } : {}),
      ...(it.neck ? { neck: adapt(it.neck, `${id}.neck`) } : {}),
      ...(it.back ? { back: adapt(it.back, `${id}.back`) } : {}),
      ...(it.glow ? { glow: adapt(it.glow, `${id}.glow`) } : {}),
    },
  ]),
);
/** 염색 묶음 (gearDye GEAR_DYE_REGIONS 모양): 천 4톤 */
export const FM_DYE: Readonly<Record<string, { colors: readonly Color[]; main: Color }>> = {
  fm_buoycap: { colors: [BCAP.hi, BCAP.c, BCAP.lo, BCAP.deep], main: BCAP.c },
  fm_apron: { colors: [APR.hi, APR.c, APR.lo, APR.deep], main: APR.c },
  fm_creel: { colors: [CREEL.hi, CREEL.c, CREEL.lo, CREEL.deep], main: CREEL.c },
  fm_sowester: { colors: [SOW.hi, SOW.c, SOW.lo, SOW.deep], main: SOW.c },
  fm_pearl: { colors: [PEARL.hi, PEARL.c, PEARL.lo, PEARL.deep], main: PEARL.c },
  fm_oilskin: { colors: [OIL.hi, OIL.c, OIL.lo, OIL.deep], main: OIL.c },
  fm_netcape: { colors: [NETC.hi, NETC.c, NETC.lo, NETC.deep], main: NETC.c },
};

/** 양식장 코디 id인지 (이 파일이 그리는 것) */
export const isFarmGearArt = (id: string): boolean => id in FM_RAW;

// ── 프레임마다: 동작 묶음 + 처음 그 몸으로 그릴 때 줄임 단계 미리 정하기 (raftGear와 같다) ──
let warmDraw: ((body: string, id: string) => void) | null = null;
export function setFarmGearWarm(fn: ((body: string, id: string) => void) | null): void {
  warmDraw = fn;
}
const warmed = new Set<string>();
let warming = false;
/** avatarCore drawFrame이 프레임을 그리기 전에 부른다 (seasonSetGear ssBeginFrame) */
export function farmGearBeginFrame(body: string, group: string, ids: readonly string[]): void {
  CTX.group = group;
  if (warming || !warmDraw) return;
  for (const id of ids) {
    if (!(id in FM_RAW)) continue;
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

// ── 아이콘 16×16 (가방·상점·매표소 목록) ──
const I_OUT = 0x1e1c1a;
export const ICONS10: Readonly<Record<string, () => Grid>> = {
  fm_buoycap: () =>
    iconOf(
      [
        "......wW......",
        "......hl......",
        "....hhccld....",
        "...hcclccld...",
        "..hcclcclcld..",
        "..wwwwwwwwwW..",
        ".hcclcclcclcd.",
        ".hcclcclcclcd.",
        ".cLcLcLcLcLcd.",
      ],
      { h: BCAP.hi, c: BCAP.c, l: BCAP.lo, d: BCAP.deep, L: BCAP.lo, w: BAND, W: BAND_LO },
    ),
  fm_apron: () =>
    iconOf(
      [
        "...d......d...",
        "....d....d....",
        ".....lhcd.....",
        ".....lhcd.....",
        ".....lhcd.....",
        "...lhccccld...",
        "...lhcYGcld...",
        "...lhddddld...",
        "...lhccccld...",
        "...lhccccld...",
        "...lhccccld...",
        "...llllllld...",
      ],
      { h: APR.hi, c: APR.c, l: APR.lo, d: APR.deep, Y: GLOVE, G: GLOVE_LO },
    ),
  fm_creel: () =>
    iconOf(
      [
        "...s.....s....",
        "..snp...bSs...",
        ".rRrRrRrRrRr..",
        ".hcLcLcLcLcd..",
        ".hLcLcLcLcLd..",
        ".hcLcLcLcLcd..",
        ".hLcLcLcLcLd..",
        "..hcLcLcLcd...",
        "...LLLLLLL....",
      ],
      { h: CREEL.hi, c: CREEL.c, L: CREEL.lo, d: CREEL.deep, r: ROPE, R: ROPE_LO, s: SHELL, S: SHELL_LO, n: NACRE, p: NACRE_P, b: NACRE_B },
    ),
  fm_sowester: () =>
    iconOf(
      [
        "....hccld.....",
        "...hcccRrd....",
        "..hcccccWwd...",
        "..sSsSsSsSs...",
        "..SsSsSsSsS...",
        ".hlllllllllld.",
        ".c..........d.",
        ".c..........d.",
      ],
      { h: SOW.hi, c: SOW.c, l: SOW.lo, d: SOW.deep, s: SILVER, S: SILVER_LO, R: BUOY_RH, r: BUOY_R, W: BUOY_W, w: BUOY_WL },
    ),
  fm_pearl: () =>
    iconOf(
      [
        "hlclhlclhlclhl",
        ".l..........c.",
        "..h........l..",
        "...c......h...",
        "....lc..cl....",
        "......Rr......",
        "......Ww......",
        "......rX......",
      ],
      { h: PEARL.hi, c: PEARL.c, l: PEARL.lo, R: BUOY_RH, r: BUOY_R, W: BUOY_W, w: BUOY_WL, X: 0xa82a20 },
    ),
  fm_oilskin: () =>
    iconOf(
      [
        "..d........d..",
        "...d......d...",
        "....dhccld....",
        "....BccccB....",
        "....hcccld....",
        "..hhcccccclld.",
        "..sSsSsSsSsS..",
        "..SsSsSsSsSs..",
        "..hccclhcccld.",
        "..hccl..hccld.",
        "..NNNn..NNNn..",
        "..wwWb..wwWb..",
        ".wwwWb..wwwWb.",
        ".kkkkk..kkkkk.",
      ],
      { h: OIL.hi, c: OIL.c, l: OIL.lo, d: OIL.deep, B: BUCKLE, s: SILVER, S: SILVER_LO, N: BOOT_BAND, n: 0x243050, w: BOOT_HI, W: BOOT, b: BOOT_LO, k: 0x2a2520 },
    ),
  fm_netcape: () =>
    iconOf(
      [
        "..rRrRrRrRrR..",
        ".fhchcccchcldf",
        "..hcchcchccld.",
        ".hchc.LGG.hld.",
        ".hcc.GeGeGTld.",
        "hcchLGgGGGTcld",
        "hchcc.GGGGLTld",
        "hcchcc.LGLchld",
        "hchccchccchcld",
        "rFrrFrrFrrFrrF",
        "f..f..f..f..f.",
      ],
      { h: NETC.hi, c: NETC.c, l: NETC.lo, d: NETC.deep, r: ROPE, R: ROPE_LO, f: FLOAT_W, F: FLOAT_LO, G: GOLD, g: GOLD_HI, L: GOLD_LO, T: GOLD_LO, e: 0x3a2408 },
      undefined,
      I_OUT,
    ),
};

/** seasonSetGear가 합친다 */
export const GEAR10: Readonly<Record<string, SsItem>> = FM_ITEMS;
