// 12/6 산호 미로 지도 (월드 px — 그림·충돌·몬스터 길찾기·작은 지도가 같은 표를 쓴다. Phaser 없음).
// 운영자 「진짜 미로처럼」: 32px 칸 위에 판 시드로 미로를 판다 (막다른 길·갈림길·좁은 통로 한 칸).
//  - 미로: 홀수 칸이 방, 그 사이 벽을 깊이 우선으로 허문다(완전 미로) → 남은 벽의 일부를 더 허물어 돌아가는 길을 만든다.
//    더 허문 벽 칸이 「무너지는 산호 통로」 자리 (막혀도 다른 길이 남는다).
//  - 넓은 방: 시작 · 거점 A·B·C · 대왕문어 방은 늘 같은 자리 (미로만 판마다 다르다).
//  - 판 크기 1632×1248 (어떤 화면 크기에서도 카메라가 판 밖을 보지 않는다 — 가장 넓은 시야가 640×325)

export const TILE = 32;
export const NX = 51;
export const NY = 39;
export const CORAL_W = NX * TILE;
export const CORAL_H = NY * TILE;

export type Rect = { x0: number; y0: number; x1: number; y1: number };
/** 칸 범위 [tx0..tx1]×[ty0..ty1] (양 끝 포함) → 월드 사각형 */
const room = (tx0: number, ty0: number, tx1: number, ty1: number): Rect => ({ x0: tx0 * TILE, y0: ty0 * TILE, x1: (tx1 + 1) * TILE, y1: (ty1 + 1) * TILE });
export const inRect = (r: Rect, x: number, y: number, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;

/** 넓은 방 (칸 좌표는 홀수에서 홀수까지 — 미로 칸과 맞물린다) */
export const CORAL_ROOMS = {
  start: room(1, 31, 7, 37),
  A: room(11, 23, 19, 31),
  B: room(37, 3, 45, 11),
  C: room(39, 25, 47, 33),
  boss: room(19, 9, 31, 19),
} as const;
const center = (r: Rect) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });
/** 거점 A·B·C (원 가운데 = 소라 등대 발밑). 원은 납작한 타원 */
export const CORAL_PTS: readonly { x: number; y: number }[] = [center(CORAL_ROOMS.A), center(CORAL_ROOMS.B), center(CORAL_ROOMS.C)];
export const CORAL_PT_RX = 46;
export const CORAL_PT_RY = 30;
export const inPoint = (i: number, x: number, y: number, pad = 0) => {
  const p = CORAL_PTS[i];
  return ((x - p.x) / (CORAL_PT_RX + pad)) ** 2 + ((y - p.y) / (CORAL_PT_RY + pad * 0.65)) ** 2 <= 1;
};
export const CORAL_START = { x: CORAL_ROOMS.start.x0 + 56, y: CORAL_ROOMS.start.y1 - 48 };
/** 대왕문어 방 · 대왕문어 자리 (방 위쪽 가운데 — 발밑) */
export const CORAL_BOSS_ROOM = CORAL_ROOMS.boss;
export const CORAL_BOSS_AT = { x: (CORAL_BOSS_ROOM.x0 + CORAL_BOSS_ROOM.x1) / 2, y: CORAL_BOSS_ROOM.y0 + 150 };

export const CORAL_WHIRL_R = 12;
export const CORAL_WHIRL_PULL_R = 36;

/** 시드 난수 (mulberry32) */
export function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt = { x: number; y: number };
const inRoom = (tx: number, ty: number) => Object.values(CORAL_ROOMS).some((r) => tx * TILE >= r.x0 && tx * TILE < r.x1 && ty * TILE >= r.y0 && ty * TILE < r.y1);

/** 판 하나의 미로 (판 시드로 만든다 — 그림·충돌·길찾기·작은 지도) */
export class CoralMaze {
  /** 칸이 열려 있나 (1 = 걷는 곳) */
  readonly open = new Uint8Array(NX * NY);
  /** 더 허문 벽 칸 (무너질 수 있는 통로 — 막혀도 다른 길이 있다) */
  readonly loops: { tx: number; ty: number }[] = [];
  /** 소용돌이 · 튕겨 떨어지는 곳 · 빛나는 산호 */
  readonly whirls: Pt[] = [];
  readonly lands: Pt[] = [];
  readonly glows: { x: number; y: number; c: number }[] = [];
  /** 지금 막힌 칸 (무너진 통로) */
  private shut = -1;

  constructor(readonly seed: number) {
    const r = rngOf(seed ^ 0x6d617a65);
    const at = (x: number, y: number) => y * NX + x;
    // 1) 완전 미로: 홀수 칸에서 깊이 우선으로 벽 허물기
    const seen = new Uint8Array(NX * NY);
    const stack: [number, number][] = [[1, NY - 2]];
    seen[at(1, NY - 2)] = 1;
    this.open[at(1, NY - 2)] = 1;
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const nb = (
        [
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ] as const
      ).filter(([dx, dy]) => {
        const nx = cx + dx;
        const ny = cy + dy;
        return nx > 0 && ny > 0 && nx < NX - 1 && ny < NY - 1 && !seen[at(nx, ny)];
      });
      if (!nb.length) {
        stack.pop();
        continue;
      }
      const [dx, dy] = nb[Math.floor(r() * nb.length)];
      const nx = cx + dx;
      const ny = cy + dy;
      this.open[at(cx + dx / 2, cy + dy / 2)] = 1;
      this.open[at(nx, ny)] = 1;
      seen[at(nx, ny)] = 1;
      stack.push([nx, ny]);
    }
    // 2) 돌아가는 길: 방 사이 벽 칸 일부를 더 허문다 (무너지는 통로 후보)
    for (let y = 1; y < NY - 1; y++)
      for (let x = 1; x < NX - 1; x++) {
        if (this.open[at(x, y)]) continue;
        const horiz = x % 2 === 0 && y % 2 === 1;
        const vert = x % 2 === 1 && y % 2 === 0;
        if (!horiz && !vert) continue;
        if (r() > 0.1) continue;
        this.open[at(x, y)] = 1;
        if (!inRoom(x, y)) this.loops.push({ tx: x, ty: y });
      }
    // 3) 넓은 방 파기
    for (const rm of Object.values(CORAL_ROOMS)) for (let y = rm.y0 / TILE; y < rm.y1 / TILE; y++) for (let x = rm.x0 / TILE; x < rm.x1 / TILE; x++) this.open[at(x, y)] = 1;
    // 4) 소용돌이 (방 밖 통로, 서로 멀리) · 튕겨 떨어질 곳 (통로 아무 데나)
    const corridor: Pt[] = [];
    for (let y = 1; y < NY - 1; y++) for (let x = 1; x < NX - 1; x++) if (this.open[at(x, y)] && !inRoom(x, y)) corridor.push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });
    for (let k = 0; k < 400 && this.whirls.length < 7; k++) {
      const c = corridor[Math.floor(r() * corridor.length)];
      if (this.whirls.every((w) => Math.hypot(w.x - c.x, w.y - c.y) > 300) && Math.hypot(c.x - CORAL_START.x, c.y - CORAL_START.y) > 200) this.whirls.push(c);
    }
    for (let k = 0; k < 30; k++) this.lands.push(corridor[Math.floor(r() * corridor.length)]);
    // 5) 빛나는 산호 (어둠 속에서 길잡이처럼 은은하게 — 걷는 곳에 붙은 벽 칸)
    const COLS = [0xff7aa8, 0x6ad8f0, 0xffd84a, 0xa46ae8, 0x86e070];
    for (let y = 1; y < NY - 1; y++)
      for (let x = 1; x < NX - 1; x++) {
        if (this.open[at(x, y)] || r() > 0.07) continue;
        if (!(this.open[at(x + 1, y)] || this.open[at(x - 1, y)] || this.open[at(x, y + 1)] || this.open[at(x, y - 1)])) continue;
        this.glows.push({ x: x * TILE + 8 + r() * 16, y: y * TILE + 8 + r() * 16, c: COLS[Math.floor(r() * COLS.length)] });
      }
  }

  /** 칸이 걷는 곳인가 (무너진 칸 빼고) */
  openAt(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= NX || ty >= NY) return false;
    const k = ty * NX + tx;
    return this.open[k] === 1 && k !== this.shut;
  }
  /** 무너진 통로 (loops 번호, -1 = 없음) */
  setShut(i: number): void {
    const l = this.loops[i];
    this.shut = l ? l.ty * NX + l.tx : -1;
  }
  loopRect(i: number): Rect {
    const l = this.loops[i];
    return { x0: l.tx * TILE, y0: l.ty * TILE, x1: (l.tx + 1) * TILE, y1: (l.ty + 1) * TILE };
  }

  /** 이 자리(반지름 r)가 걸을 수 있는 곳인가 */
  walkable(x: number, y: number, r = 0): boolean {
    const t0x = Math.floor((x - r) / TILE);
    const t1x = Math.floor((x + r) / TILE);
    const t0y = Math.floor((y - r) / TILE);
    const t1y = Math.floor((y + r) / TILE);
    for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) if (!this.openAt(tx, ty)) return false;
    return true;
  }

  /** 벽 칸 밖으로 밀어낸다 (원 반지름 r — 모서리는 둥글게 미끄러진다) */
  collide(p: Pt, r: number): void {
    for (let it = 0; it < 3; it++) {
      let moved = false;
      const t0x = Math.floor((p.x - r) / TILE);
      const t1x = Math.floor((p.x + r) / TILE);
      const t0y = Math.floor((p.y - r) / TILE);
      const t1y = Math.floor((p.y + r) / TILE);
      for (let ty = t0y; ty <= t1y; ty++)
        for (let tx = t0x; tx <= t1x; tx++) {
          if (this.openAt(tx, ty)) continue;
          const qx = Math.max(tx * TILE, Math.min((tx + 1) * TILE, p.x));
          const qy = Math.max(ty * TILE, Math.min((ty + 1) * TILE, p.y));
          const dx = p.x - qx;
          const dy = p.y - qy;
          const d = Math.hypot(dx, dy);
          if (d >= r) continue;
          if (d > 0.001) {
            p.x = qx + (dx / d) * r;
            p.y = qy + (dy / d) * r;
          } else {
            // 가운데가 벽 안: 가장 가까운 열린 이웃 칸 쪽으로
            const c = this.nearestOpen(p.x, p.y);
            p.x = c.x;
            p.y = c.y;
          }
          moved = true;
        }
      if (!moved) return;
    }
    // 그래도 벽 속이면 (멀리서 떨어진 자리) 가장 가까운 통로 가운데로
    if (!this.walkable(p.x, p.y, r - 1)) {
      const c = this.nearestOpen(p.x, p.y);
      p.x = c.x;
      p.y = c.y;
    }
  }

  /** 가장 가까운 걷는 칸 가운데 */
  nearestOpen(x: number, y: number): Pt {
    const cx = Math.floor(x / TILE);
    const cy = Math.floor(y / TILE);
    for (let rad = 0; rad < 8; rad++)
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (this.openAt(cx + dx, cy + dy)) return { x: (cx + dx) * TILE + TILE / 2, y: (cy + dy) * TILE + TILE / 2 };
        }
    return { ...CORAL_START };
  }

  /** 두 점 사이가 막힘 없이 이어지나 (8px마다) */
  clearLine(x0: number, y0: number, x1: number, y1: number): boolean {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!this.walkable(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 2)) return false;
    }
    return true;
  }
}

// ── 길찾기 (32px 칸 — 목표 자리에서 거꾸로 넓혀 간 거리) ──

export class CoralFlow {
  readonly dist = new Int16Array(NX * NY);
  private at = -1;
  private ver = -1;

  constructor(private readonly maze: CoralMaze) {}

  /** 목표 칸 기준 거리 다시 재기 (칸이 바뀌거나 막힌 곳이 바뀔 때만) */
  update(px: number, py: number, ver = 0): void {
    const c0 = Math.max(0, Math.min(NX - 1, Math.floor(px / TILE)));
    const r0 = Math.max(0, Math.min(NY - 1, Math.floor(py / TILE)));
    const k0 = r0 * NX + c0;
    if (k0 === this.at && ver === this.ver) return;
    this.at = k0;
    this.ver = ver;
    this.dist.fill(-1);
    const q = new Int32Array(NX * NY);
    let h = 0;
    let t = 0;
    this.dist[k0] = 0;
    q[t++] = k0;
    while (h < t) {
      const k = q[h++];
      const c = k % NX;
      const r = (k / NX) | 0;
      const d = this.dist[k] + 1;
      for (const [nc, nr] of [
        [c - 1, r],
        [c + 1, r],
        [c, r - 1],
        [c, r + 1],
      ] as const) {
        if (!this.maze.openAt(nc, nr)) continue;
        const n = nr * NX + nc;
        if (this.dist[n] >= 0) continue;
        this.dist[n] = d;
        q[t++] = n;
      }
    }
  }

  distAt(x: number, y: number): number {
    const c = Math.floor(x / TILE);
    const r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= NX || r >= NY) return -1;
    return this.dist[r * NX + c];
  }

  /** 이 자리에서 목표로 가는 다음 칸 방향 (없으면 null) */
  dirAt(x: number, y: number): Pt | null {
    const c = Math.max(0, Math.min(NX - 1, Math.floor(x / TILE)));
    const r = Math.max(0, Math.min(NY - 1, Math.floor(y / TILE)));
    const here = this.dist[r * NX + c];
    let best = here >= 0 ? here : 1e9;
    let bx = 0;
    let by = 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const cc = c + dc;
      const rr = r + dr;
      if (!this.maze.openAt(cc, rr)) continue;
      const d = this.dist[rr * NX + cc];
      if (d < 0 || d >= best) continue;
      best = d;
      bx = cc * TILE + TILE / 2 - x;
      by = rr * TILE + TILE / 2 - y;
    }
    const L = Math.hypot(bx, by);
    return L > 0 ? { x: bx / L, y: by / L } : null;
  }

  /** 목표에서 길로 dMin~dMax 칸 떨어진 걷는 칸 하나 (없으면 null) */
  pick(dMin: number, dMax: number, rnd: () => number, prefer?: (x: number, y: number) => number): Pt | null {
    let best: Pt | null = null;
    let bestS = -Infinity;
    for (let k = 0; k < 80; k++) {
      const i = Math.floor(rnd() * NX * NY);
      const d = this.dist[i];
      if (d < dMin || d > dMax) continue;
      const x = (i % NX) * TILE + TILE / 2;
      const y = ((i / NX) | 0) * TILE + TILE / 2;
      const s = prefer ? prefer(x, y) : rnd();
      if (s > bestS) {
        bestS = s;
        best = { x, y };
      }
    }
    return best;
  }
}

/** 몬스터가 나올 방향을 부를 때마다 이만큼 돌린다 (황금각 약 137.5° — 몇 번만 불러도 사방에 고르게) */
export const CORAL_SPAWN_TURN = 2.39996;

/**
 * 12/6 3차 운영자 「몬스터가 좀 더 사방에서」: 목표(flow — 내 자리)에서 길로 dMin~dMax칸 떨어진 걷는 칸 중
 * 방향 ang에 가장 가깝고 화면(view) 밖인 칸 (미로 벽 안 칸만 — 길 거리표가 있는 칸). 없으면 null
 */
export function coralSpawnPick(flow: CoralFlow, px: number, py: number, dMin: number, dMax: number, ang: number, view: Rect | null, rnd: () => number): Pt | null {
  const dist = flow.dist;
  let best: Pt | null = null;
  let bestS = -Infinity;
  for (let i = 0; i < dist.length; i++) {
    const d = dist[i];
    if (d < dMin || d > dMax) continue;
    const x = (i % NX) * TILE + TILE / 2;
    const y = ((i / NX) | 0) * TILE + TILE / 2;
    let da = Math.abs(Math.atan2(y - py, x - px) - ang) % (Math.PI * 2);
    if (da > Math.PI) da = Math.PI * 2 - da;
    const off = !view || !inRect(view, x, y, 6);
    const sc = -da + (off ? 1.5 : 0) + rnd() * 0.35;
    if (sc > bestS) {
      bestS = sc;
      best = { x, y };
    }
  }
  return best;
}

/** 칸 거리표 하나 (start 칸에서 4방향으로 넓혀 간 거리, blocked 칸은 못 지나감). out을 채워 돌려준다 */
export function coralBfs(maze: CoralMaze, start: number, blocked: ReadonlySet<number> | null, out: Int16Array): Int16Array {
  out.fill(-1);
  if (start < 0 || !maze.openAt(start % NX, (start / NX) | 0)) return out;
  const q = new Int32Array(NX * NY);
  let h = 0;
  let t = 0;
  out[start] = 0;
  q[t++] = start;
  while (h < t) {
    const k = q[h++];
    const c = k % NX;
    const r = (k / NX) | 0;
    const d = out[k] + 1;
    for (const [nc, nr] of [
      [c - 1, r],
      [c + 1, r],
      [c, r - 1],
      [c, r + 1],
    ] as const) {
      if (!maze.openAt(nc, nr)) continue;
      const n = nr * NX + nc;
      if (out[n] >= 0 || blocked?.has(n)) continue;
      out[n] = d;
      q[t++] = n;
    }
  }
  return out;
}

/** 거리표 dist를 따라 목표 쪽 다음 칸 방향 (없으면 null) */
export function coralDirAt(maze: CoralMaze, dist: Int16Array, x: number, y: number): Pt | null {
  const c = Math.max(0, Math.min(NX - 1, Math.floor(x / TILE)));
  const r = Math.max(0, Math.min(NY - 1, Math.floor(y / TILE)));
  const here = dist[r * NX + c];
  let best = here >= 0 ? here : 1e9;
  let bx = 0;
  let by = 0;
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const cc = c + dc;
    const rr = r + dr;
    if (!maze.openAt(cc, rr)) continue;
    const d = dist[rr * NX + cc];
    if (d < 0 || d >= best) continue;
    best = d;
    bx = cc * TILE + TILE / 2 - x;
    by = rr * TILE + TILE / 2 - y;
  }
  const L = Math.hypot(bx, by);
  return L > 0 ? { x: bx / L, y: by / L } : null;
}

/** 내 둘레 입구를 나누는 방향 수 · 입구까지 길 거리(칸) */
export const CORAL_LANES = 8;
export const CORAL_LANE_DIST = 3;

/**
 * 12/6 운영자 「사방에서 나와도 다 모여 1자로 온다」: 내 둘레 입구 (방향 8칸마다 하나 — 내 자리에서 길로 CORAL_LANE_DIST칸 떨어진 칸 중 그 방향에 가장 가까운 칸).
 * flowDist = 내 자리 기준 거리표. 그 방향에 입구가 없으면 -1
 */
export function coralEntries(flowDist: Int16Array, px: number, py: number): number[] {
  const out = new Array<number>(CORAL_LANES).fill(-1);
  const best = new Array<number>(CORAL_LANES).fill(Infinity);
  const sec = (Math.PI * 2) / CORAL_LANES;
  for (let dd = CORAL_LANE_DIST; dd >= 2 && out.every((v) => v < 0); dd--)
    for (let i = 0; i < flowDist.length; i++) {
      if (flowDist[i] !== dd) continue;
      const x = (i % NX) * TILE + TILE / 2;
      const y = ((i / NX) | 0) * TILE + TILE / 2;
      const a = (Math.atan2(y - py, x - px) + Math.PI * 2) % (Math.PI * 2);
      const s = Math.round(a / sec) % CORAL_LANES;
      let off = Math.abs(a - s * sec);
      if (off > Math.PI) off = Math.PI * 2 - off;
      if (off < best[s]) {
        best[s] = off;
        out[s] = i;
      }
    }
  return out;
}
