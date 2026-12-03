import { DIR, FURNITURE, MAP_HEIGHT, MAP_WIDTH, SEATS, hashUnit, mulberry32, type Seat } from "@tomb/protocol";
import { findPath, type Pt, type WalkGrid } from "../../logic/pathfind";
import { nearWater, WALK, walkableGrid } from "../layout";
import { inArenaPen } from "../../arena/arenaLayout";

// 22번 돌아다니는 고양이·유령 — 결정적 시뮬레이션 (순수, Phaser 없음 → life.test.ts).
//
// 왜 이렇게 하나: 위치를 서버 틱에 실으면 고양이 8마리 × 10Hz가 모든 접속자에게 계속 나가고 DO가 잠들지 못한다(요금).
// 대신 채널 번호(서버가 welcome으로 알려 준 값) = 시드, 서버 시계(welcome.now로 맞춤) = 시각으로 두고
// 모든 클라이언트가 같은 함수로 "그 시각의 자리"를 계산한다 → 네트워크 0, 서버 비용 0, 늦게 들어온 사람도 같은 자리.
//
// 한 마리의 하루는 같은 길이의 "구간(leg)"이 이어진 것: 구간 k가 시작하면 자리 S(k)에서 S(k+1)로 걸어가고(길찾기, 물·충돌 피함)
// 도착하면 구간 끝까지 쉰다(앉기·식빵·그루밍·낮잠, 벤치면 벤치 위로 폴짝). S(k)는 (시드, 고양이, k) 해시로 고른 쉼 자리라
// 구간 하나만 계산하면 된다(과거를 다시 돌리지 않는다). 길도 걷기 격자(walkableGrid: 담·절벽·소품·가구·집·물)가 같으니 모두 같다.
// 다가가면 놀라 도망가거나 다가오는 반응은 화면 연출(내 화면에서만 잠깐 비켜 그리기)이라 공유 위치는 그대로다.

export type CritterKind = "cat" | "ghost";
export type CritterDef = {
  id: string;
  kind: CritterKind;
  /** 이름표 (가까이 가면) */
  name: string;
  /** 털 색 / 유령 색 */
  variant: number;
  /** 사는 동네 (쉼 자리는 이 원 안에서) */
  home: { x: number; y: number; r: number };
  /** 올라가 쉬는 벤치·의자 (FURNITURE id) */
  perches: readonly string[];
  /** 풀밭 쉼 자리 수 */
  grass: number;
  /** 구간 길이(ms)와 걷는 속도(px/s) */
  legMs: number;
  speed: number;
};

export const CRITTERS: readonly CritterDef[] = [
  { id: "cheese", kind: "cat", name: "치즈", variant: 0, home: { x: 720, y: 560, r: 150 }, perches: ["bB", "bC", "lA", "kPe2"], grass: 5, legMs: 38_000, speed: 22 },
  { id: "kkam", kind: "cat", name: "까망이", variant: 1, home: { x: 476, y: 470, r: 90 }, perches: ["bA"], grass: 4, legMs: 42_000, speed: 20 },
  { id: "godeung", kind: "cat", name: "고등어", variant: 2, home: { x: 420, y: 620, r: 150 }, perches: ["lC", "bK"], grass: 5, legMs: 40_000, speed: 22 },
  { id: "samsaek", kind: "cat", name: "삼색이", variant: 3, home: { x: 720, y: 128, r: 110 }, perches: ["bG", "bH", "bQ"], grass: 4, legMs: 36_000, speed: 24 },
  { id: "tux", kind: "cat", name: "턱시도", variant: 4, home: { x: 1000, y: 960, r: 110 }, perches: ["bO", "lE", "cE", "cF", "kSe"], grass: 4, legMs: 44_000, speed: 20 },
  { id: "boo", kind: "ghost", name: "꼬마 유령", variant: 0, home: { x: 128, y: 150, r: 90 }, perches: ["lB"], grass: 5, legMs: 30_000, speed: 14 }, // 11/19 언덕 위 옛 묘역
  { id: "starlet", kind: "ghost", name: "별 유령", variant: 1, home: { x: 200, y: 140, r: 120 }, perches: ["lB", "bL"], grass: 4, legMs: 34_000, speed: 12 },
  { id: "moss", kind: "ghost", name: "이끼 유령", variant: 2, home: { x: 600, y: 770, r: 110 }, perches: ["bS", "bV", "bW", "bP"], grass: 6, legMs: 32_000, speed: 13 }, // 12/3 연못 둑이 눈싸움장이 되어 구경 벤치·강 남쪽 둑으로
];

/** 쉬는 자세 (고양이: 앉기·식빵·그루밍·낮잠 / 유령: 둥실) */
export type RestPose = "sit" | "loaf" | "groom" | "sleep" | "float";
export type RestSpot = { x: number; y: number; /** 벤치·의자 좌석이면 그 좌석 (비어 있으면 위로 올라간다) */ perch: Seat | null };

export type CritterPose = {
  x: number;
  y: number;
  /** 걷는 중이면 true */
  walking: boolean;
  /** 바라보는 쪽 (-1 왼쪽, 1 오른쪽) */
  face: -1 | 1;
  pose: RestPose;
  /** 쉬는 자리가 좌석이면 그 좌석 (올라갈지는 그 좌석이 비었는지로 화면이 정한다) */
  perch: Seat | null;
  /** 쉬기 시작한 뒤 경과 ms (걷는 중이면 0) — 벤치로 폴짝 오르는 연출 */
  restMs: number;
  /** 구간 번호 (반응·소리 시드) */
  leg: number;
};

/** 좌석 위로 폴짝 오르는 시간 (쉼 자리 = 좌석 앞 seatFront까지 걷고, 쉬기 시작하면 좌석 위로) */
export const PERCH_HOP_MS = 380;

const CELL = 8;
let gridCache: WalkGrid | null = null;

/**
 * 고양이·유령이 다니는 격자: 막힌 칸(1)과 물(2)을 모두 피한다. 모든 클라이언트가 같은 격자를 얻는다 (집은 모든 필지를 막는다).
 * 12/3 눈싸움장 울타리 안도 막는다 — 주민·고양이·강아지가 경기장에 들어가 쉬거나 가로질러 다니지 않게
 */
export function critterGrid(): WalkGrid {
  if (gridCache) return gridCache;
  const w = walkableGrid(CELL);
  for (let cy = 0; cy < w.rows; cy++)
    for (let cx = 0; cx < w.cols; cx++) if (inArenaPen(cx * CELL + CELL / 2, cy * CELL + CELL / 2, 4)) w.cells[cy * w.cols + cx] = WALK.blocked;
  gridCache = {
    cols: w.cols,
    rows: w.rows,
    cell: w.cell,
    ox: 0,
    oy: 0,
    blocked: (cx, cy) => cx < 0 || cy < 0 || cx >= w.cols || cy >= w.rows || w.cells[cy * w.cols + cx] !== WALK.open,
  };
  return gridCache;
}

/** 길(점들을 잇는 선)이 1px 간격으로 봐도 막힌 칸을 스치지 않는지 (발 둘레 0.75px까지) */
function pathClear(g: WalkGrid, path: readonly Pt[]): boolean {
  const hit = (x: number, y: number) => g.blocked(Math.floor((x - g.ox) / g.cell), Math.floor((y - g.oy) / g.cell));
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let j = 0; j <= n; j++) {
      const x = a.x + ((b.x - a.x) * j) / n;
      const y = a.y + ((b.y - a.y) * j) / n;
      if (hit(x - 0.75, y - 0.75) || hit(x + 0.75, y - 0.75) || hit(x - 0.75, y + 0.75) || hit(x + 0.75, y + 0.75)) return false;
    }
  }
  return true;
}

/** 이 점 둘레 3×3칸이 모두 열려 있고 물가가 아닌지 (쉼 자리로 쓸 수 있는지) */
export function restable(g: WalkGrid, x: number, y: number): boolean {
  if (x < 40 || y < 48 || x > MAP_WIDTH - 40 || y > MAP_HEIGHT - 24) return false;
  const cx = Math.floor(x / g.cell);
  const cy = Math.floor(y / g.cell);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g.blocked(cx + dx, cy + dy)) return false;
  return !nearWater(x, y, 14);
}

/** 마을의 가장 큰 이어진 걷기 영역 (격자마다 한 번만) — 동물원 우리 안처럼 갇힌 칸은 빠진다 */
const mainCache = new WeakMap<WalkGrid, Uint8Array>();
function mainArea(g: WalkGrid): Uint8Array {
  const hit = mainCache.get(g);
  if (hit) return hit;
  const n = g.cols * g.rows;
  const label = new Int32Array(n).fill(-1);
  const q = new Int32Array(n);
  let best = -1;
  let bestSize = 0;
  for (let i = 0, id = 0; i < n; i++) {
    if (label[i] >= 0 || g.blocked(i % g.cols, Math.floor(i / g.cols))) continue;
    let head = 0;
    let tail = 0;
    q[tail++] = i;
    label[i] = id;
    while (head < tail) {
      const c = q[head++];
      const cx = c % g.cols;
      const cy = Math.floor(c / g.cols);
      for (const [dx, dy] of NEIGH) {
        const nx = cx + dx;
        const ny = cy + dy;
        const j = ny * g.cols + nx;
        if (g.blocked(nx, ny) || label[j] >= 0) continue;
        label[j] = id;
        q[tail++] = j;
      }
    }
    if (tail > bestSize) {
      bestSize = tail;
      best = id;
    }
    id++;
  }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (label[i] === best) out[i] = 1;
  mainCache.set(g, out);
  return out;
}
const NEIGH: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** 이 점에서 마을 큰 길로 걸어 나갈 수 있는지 (갇힌 칸이면 그 자리로 가는 길이 없어 순간이동처럼 보인다) */
export function reachable(g: WalkGrid, x: number, y: number): boolean {
  const cx = Math.floor(x / g.cell);
  const cy = Math.floor(y / g.cell);
  return cx >= 0 && cy >= 0 && cx < g.cols && cy < g.rows && mainArea(g)[cy * g.cols + cx] === 1;
}

const FURN = new Map(FURNITURE.map((f) => [f.id, f]));

/**
 * 좌석 앞 "내려선 자리": 좌석이 바라보는 쪽(없으면 아래쪽)으로 10~24px 안에서 처음 쉴 수 있는 점.
 * 좌석 바로 앞 9px은 벤치 몸체(가구 충돌) 칸이라 막힌 자리로 판정돼 고양이가 벤치에 못 올라갔다 → 주민처럼 조금 더 앞에서 찾는다.
 * 결정적이라 모든 클라이언트가 같은 점을 얻는다
 */
export function seatFront(g: WalkGrid, s: Seat): Pt | null {
  const fx = s.facing === DIR.left ? -1 : s.facing === DIR.right ? 1 : 0;
  const fy = s.facing === DIR.up ? -1 : s.facing === DIR.down ? 1 : 0;
  for (let d = 10; d <= 24; d += 2) if (restable(g, s.x + fx * d, s.y + fy * d)) return { x: s.x + fx * d, y: s.y + fy * d };
  if (fy !== 1) for (let d = 10; d <= 24; d += 2) if (restable(g, s.x, s.y + d)) return { x: s.x, y: s.y + d };
  // 12/3 앞이 울타리라 좁은 벤치 (눈싸움장 구경 벤치): 뒤쪽에서 올라간다
  if (fy === 1) for (let d = 12; d <= 24; d += 2) if (restable(g, s.x, s.y - d)) return { x: s.x, y: s.y - d };
  return null;
}

/** 한 마리의 쉼 자리 목록 (결정적: 같은 맵이면 모든 클라이언트가 같은 목록) */
export function restSpots(def: CritterDef, g: WalkGrid = critterGrid()): RestSpot[] {
  const out: RestSpot[] = [];
  for (const fid of def.perches) {
    if (!FURN.has(fid)) continue;
    for (const s of SEATS) {
      if (s.furnitureId !== fid) continue;
      const front = seatFront(g, s);
      if (front) out.push({ x: front.x, y: front.y, perch: s });
    }
  }
  const r = mulberry32(Math.floor(hashUnit(def.id.length, def.home.x, def.home.y) * 0x7fffffff));
  let added = 0;
  for (let i = 0; i < 400 && added < def.grass; i++) {
    const a = r() * Math.PI * 2;
    const d = def.home.r * Math.sqrt(r());
    const x = Math.round(def.home.x + Math.cos(a) * d);
    const y = Math.round(def.home.y + Math.sin(a) * d * 0.8);
    if (!restable(g, x, y) || !reachable(g, x, y)) continue; // 11/16 갇힌 칸(범퍼카 링크 안·우리 안)은 쉼 자리가 아니다
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 28)) continue;
    out.push({ x, y, perch: null });
    added++;
  }
  return out;
}

type Leg = { k: number; start: number; from: RestSpot; to: RestSpot; path: Pt[]; lens: number[]; total: number; walkMs: number; pose: RestPose; restFace: -1 | 1 };

/**
 * 한 마리의 시뮬레이터. at(t)는 t의 구간만 계산하고(길찾기 1번), 같은 구간이면 캐시를 쓴다.
 * seed = 채널 번호 (welcome.channel). 같은 seed·t면 어느 클라이언트든 같은 결과.
 */
export class CritterSim {
  readonly spots: RestSpot[];
  private readonly phase: number;
  private leg: Leg | null = null;

  constructor(
    readonly def: CritterDef,
    readonly index: number,
    readonly seed: number,
    private readonly grid: WalkGrid = critterGrid(),
    /** 쉼 자리를 따로 줄 때 (마을 주민: 좌석 앞을 더 넓게 찾는다) */
    spots?: RestSpot[],
  ) {
    this.spots = spots ?? restSpots(def, grid);
    this.phase = Math.floor(hashUnit(seed, index, 17) * def.legMs);
  }

  /** 구간 k의 출발(= 구간 k-1의 도착) 자리 */
  spotAt(k: number): RestSpot {
    const n = this.spots.length;
    return this.spots[Math.floor(hashUnit(this.seed, this.index, k) * n) % n];
  }

  /** 11/15 시각 t의 구간을 미리 계산해 둬요 (마을로 돌아오는 버스 동안 — residentSim.warmLeg와 같아요). 새로 계산했으면 true */
  warmLeg(t: number): boolean {
    const k = Math.floor((t + this.phase) / this.def.legMs);
    if (this.leg && this.leg.k === k) return false;
    this.legAt(k);
    return true;
  }

  private legAt(k: number): Leg {
    if (this.leg && this.leg.k === k) return this.leg;
    const def = this.def;
    const from = this.spotAt(k);
    const to = this.spotAt(k + 1);
    const path: Pt[] = [{ x: from.x, y: from.y }];
    if (from !== to) {
      let p = findPath(this.grid, from, to, { maxNodes: 30_000, snapRadius: 2 });
      // 11/16 줄 당기기(smoothPath)는 2px 간격 표본이라 물·막힌 칸 모서리를 살짝 스칠 수 있다 → 그러면 다듬지 않은 칸 길로 (residentSim과 같다)
      if (p && p.length && !pathClear(this.grid, [from, ...p])) p = findPath(this.grid, from, to, { maxNodes: 30_000, snapRadius: 2, smooth: false }) ?? p;
      if (p && p.length) path.push(...p);
    }
    const lens: number[] = [0];
    for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
    const total = lens[lens.length - 1];
    // 길이 너무 길면 조금 빨리 걷는다 (구간의 60% 안에 도착)
    const walkMs = total <= 0 ? 0 : Math.min((total / def.speed) * 1000, def.legMs * 0.6);
    const u = hashUnit(this.seed, this.index, k, 99);
    const pose: RestPose = def.kind === "ghost" ? "float" : u < 0.32 ? "sit" : u < 0.62 ? "loaf" : u < 0.82 ? "groom" : "sleep";
    // 길이 끊겼으면(도착 못 함) 도착 자리 = 마지막 길 점으로 둔다
    const end = path[path.length - 1];
    const reached = Math.hypot(end.x - to.x, end.y - to.y) < 2;
    // 쉬는 동안 바라보는 쪽: 마지막으로 걸어온 방향 (안 걸었으면 구간 해시) — 언제 들어온 사람이든 같은 쪽을 본다
    let restFace: -1 | 1 = hashUnit(this.seed, this.index, k, 5) < 0.5 ? -1 : 1;
    for (let i = path.length - 1; i > 0; i--) {
      const dx = path[i].x - path[i - 1].x;
      if (Math.abs(dx) > 0.5) {
        restFace = dx > 0 ? 1 : -1;
        break;
      }
    }
    const leg: Leg = { k, start: k * def.legMs - this.phase, from, to: reached ? to : { x: end.x, y: end.y, perch: null }, path, lens, total, walkMs, pose, restFace };
    this.leg = leg;
    return leg;
  }

  /** 시각 t가 든 구간의 시작 시각과 걷는 시간 (강아지가 걷다 멈춰 냄새 맡는 연출에 쓴다) */
  legTiming(t: number): { k: number; start: number; walkMs: number } {
    const k = Math.floor((t + this.phase) / this.def.legMs);
    const L = this.legAt(k);
    return { k, start: L.start, walkMs: L.total > 0 ? L.walkMs : 0 };
  }

  /** 시각 t(서버 ms)의 모습 */
  at(t: number, out: CritterPose = { x: 0, y: 0, walking: false, face: 1, pose: "sit", perch: null, restMs: 0, leg: 0 }): CritterPose {
    const k = Math.floor((t + this.phase) / this.def.legMs);
    const L = this.legAt(k);
    const u = t - L.start;
    out.leg = k;
    if (u < L.walkMs && L.total > 0) {
      const d = (u / L.walkMs) * L.total;
      let i = 1;
      while (i < L.lens.length - 1 && L.lens[i] < d) i++;
      const a = L.path[i - 1];
      const b = L.path[i];
      const seg = L.lens[i] - L.lens[i - 1];
      const f = seg > 0 ? Math.min(1, Math.max(0, (d - L.lens[i - 1]) / seg)) : 1;
      out.x = a.x + (b.x - a.x) * f;
      out.y = a.y + (b.y - a.y) * f;
      out.walking = true;
      out.face = L.restFace;
      for (let j = i; j > 0; j--) {
        const dx = L.path[j].x - L.path[j - 1].x;
        if (Math.abs(dx) > 0.5) {
          out.face = dx > 0 ? 1 : -1;
          break;
        }
      }
      out.pose = L.pose;
      out.perch = null;
      out.restMs = 0;
      return out;
    }
    out.x = L.to.x;
    out.y = L.to.y;
    out.walking = false;
    out.pose = L.pose;
    out.perch = L.to.perch;
    out.restMs = u - L.walkMs;
    out.face = L.restFace;
    return out;
  }
}
