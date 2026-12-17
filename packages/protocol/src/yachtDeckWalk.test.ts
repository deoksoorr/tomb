import { describe, expect, it } from "vitest";
import { DINGHY_DESIGNS } from "./dinghy";
import { MARINA_BERTHS } from "./seaMarina";
import {
  YACHT_DECK_DESIGNS,
  YACHT_DECK_SNAP,
  YACHT_PATROL_DESIGN,
  clampYachtDeck,
  onYachtDeck,
  yachtArtWalkable,
  yachtBoardPoint,
  yachtDock,
  yachtGeom,
  yachtHelmR,
  yachtHelmStand,
  yachtToArt,
  yachtToWorld,
  yachtSeatSpots,
  type YachtDock,
  type YachtGeom,
} from "./yachtDeck";

// 12/11 운영자 「모바일에서 키는 통과할 수 있게 · 배 위에서 위치가 계속 튕겨져 나간다, 앞쪽으로 가려니까」 (1채널 6번 칸 파티보트 1단계)
// 15척 모두: 걷는 칸이 한 덩어리로 이어지고 · 키(1층)는 몸이 걸리지 않고 · 걸어도 순간 이동(튕김) 없이 · 화면이 보낸 자리를 서버가 그대로 받는다

// 12/13 + 운영자 어업지도단속선 (patrol 1단계 — 갑판 점검: 같은 검사를 다 돌린다) · 12/16 + 1인 쪽배 3안 (1단계)
const GEOMS = [...YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => ({ d: d as string, t: t as 1 | 2 | 3, g: yachtGeom(d, t)! }))), { d: YACHT_PATROL_DESIGN as string, t: 1 as const, g: yachtGeom(YACHT_PATROL_DESIGN, 1)! }, ...DINGHY_DESIGNS.map((d) => ({ d: d as string, t: 1 as const, g: yachtGeom(d, 1)! }))];
const E = MARINA_BERTHS.find((b) => b.side !== "W")!.n;
const W = MARINA_BERTHS.find((b) => b.side === "W")!.n;

/** 걷는 칸 전부 (그림 좌표 정수) */
function cells(g: YachtGeom): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  g.iv.forEach((p, i) => {
    for (let k = 0; k < p.length; k += 2) for (let y = p[k]; y <= p[k + 1]; y++) out.push({ x: g.x0 + i, y });
  });
  return out;
}

/** (sx, sy)에서 4방향으로 닿는 칸 */
function reach(g: YachtGeom, sx: number, sy: number): Set<string> {
  const seen = new Set<string>([`${sx},${sy}`]);
  const st = [[sx, sy]];
  while (st.length) {
    const [x, y] = st.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const k = `${x + dx},${y + dy}`;
      if (seen.has(k) || !yachtArtWalkable(g, x + dx, y + dy)) continue;
      seen.add(k);
      st.push([x + dx, y + dy]);
    }
  }
  return seen;
}

/** 폰 조이스틱처럼 한 방향으로 frames 프레임 걷기 (화면 SeaYachtDeck.update와 같은 되돌림) — 프레임마다 옮겨진 거리 */
function walk(dk: YachtDock, from: { x: number; y: number }, dir: [number, number], frames: number, step: number) {
  let p = { ...from };
  let maxJump = 0;
  let off = 0;
  for (let f = 0; f < frames; f++) {
    const want = { x: p.x + dir[0] * step, y: p.y + dir[1] * step };
    const c = onYachtDeck(dk, want.x, want.y) ? want : clampYachtDeck(dk, want.x, want.y, p.x, p.y);
    maxJump = Math.max(maxJump, Math.hypot(c.x - p.x, c.y - p.y));
    if (!onYachtDeck(dk, c.x, c.y)) off++;
    p = c;
  }
  return { p, maxJump, off };
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.71, 0.71],
  [0.71, -0.71],
  [-0.71, 0.71],
  [-0.71, -0.71],
  [0.95, -0.3],
  [0.95, 0.3],
];

describe("12/11 갑판 걷는 칸 (15척 + 어업지도단속선)", () => {
  it("걷는 칸이 오르는 곳에서 모두 이어지고, 오르는 곳·낚시 자리·뱃머리 끝 줄까지 닿는다", () => {
    for (const { d, t, g } of GEOMS) {
      const dk = yachtDock(E, d, t)!;
      const bp = yachtToArt(dk, ...(Object.values(yachtBoardPoint(dk)) as [number, number]));
      const start = { x: Math.round(bp.x), y: Math.round(bp.y) };
      expect(yachtArtWalkable(g, start.x, start.y), `${d}${t} board`).toBe(true);
      const r = reach(g, start.x, start.y);
      const all = cells(g);
      expect(r.size, `${d}${t} 이어짐`).toBe(all.length);
      for (const s of g.seats) expect(r.has(`${s.x},${s.y}`), `${d}${t} 낚시 ${s.x},${s.y}`).toBe(true);
      // 뱃머리 끝 줄 (가장 오른쪽 걷는 x)까지
      const bowX = Math.max(...all.map((c) => c.x));
      expect(bowX, `${d}${t} 뱃머리`).toBeGreaterThan(g.hb.x + g.hb.w - 16);
    }
  });

  it("키: 1층 키는 키 자리와 둘레(±3 × ±2)를 걸어서 지나가고, 2층 조타석은 아래 갑판에서 E가 닿는다", () => {
    for (const { d, t, g } of GEOMS) {
      const h = g.helm;
      if (!h.lift) {
        for (let dx = -3; dx <= 3; dx++) for (let dy = -2; dy <= 2; dy++) expect(yachtArtWalkable(g, h.x + dx, h.y + dy), `${d}${t} 키 ${dx},${dy}`).toBe(true);
        expect(yachtHelmStand(g), `${d}${t} 키 자리`).toEqual({ x: h.x, y: h.y });
      } else {
        const near = cells(g).some((c) => Math.hypot(c.x - h.x, c.y - h.y) <= yachtHelmR(g) - 1);
        expect(near, `${d}${t} 2층 키 E`).toBe(true);
      }
    }
  });

  it("1층 키를 가로질러 걸어도 막히거나 튀지 않는다 (키 서쪽 → 동쪽)", () => {
    for (const { d, t, g } of GEOMS) {
      if (g.helm.lift) continue;
      const dk = yachtDock(E, d, t)!;
      const from = yachtToWorld(dk, g.helm.x - 3, g.helm.y);
      const r = walk(dk, from, [1, 0], 4, 1.5);
      expect(r.maxJump, `${d}${t}`).toBeLessThanOrEqual(1.5 + 1e-6);
      expect(yachtToArt(dk, r.p.x, r.p.y).x, `${d}${t}`).toBeCloseTo(g.helm.x + 3, 5);
    }
  });

  it("어느 칸에서 어느 쪽으로 걸어도 갑판 밖으로 안 나가고, 한 프레임에 걸음 + 가장자리 맞춤보다 멀리 튀지 않는다 (동·서 칸)", () => {
    const step = 1.6;
    for (const { d, t, g } of GEOMS)
      for (const b of [E, W]) {
        const dk = yachtDock(b, d, t)!;
        const all = cells(g);
        for (let i = 0; i < all.length; i += 97) {
          const from = yachtToWorld(dk, all[i].x, all[i].y);
          for (const dir of DIRS) {
            const r = walk(dk, from, [dk.flip ? -dir[0] : dir[0], dk.flip ? -dir[1] : dir[1]], 90, step);
            expect(r.off, `${d}${t} 칸${b} 밖`).toBe(0);
            expect(r.maxJump, `${d}${t} 칸${b} 튐 ${all[i].x},${all[i].y} → ${dir}`).toBeLessThanOrEqual(step + YACHT_DECK_SNAP + 0.01);
          }
        }
      }
  });

  it("화면·서버 같은 판정: 화면이 되돌린 자리를 정수로 보내도 서버 되돌림이 1px 안 (보통은 그대로)", () => {
    for (const { d, t, g } of GEOMS)
      for (const b of [E, W]) {
        const dk = yachtDock(b, d, t)!;
        const all = cells(g);
        for (let i = 0; i < all.length; i += 131) {
          let p = yachtToWorld(dk, all[i].x, all[i].y);
          let serverLast = { x: Math.round(p.x), y: Math.round(p.y) };
          for (const dir of DIRS.slice(0, 4)) {
            for (let f = 0; f < 40; f++) {
              const want = { x: p.x + dir[0] * 1.6, y: p.y + dir[1] * 1.6 };
              p = onYachtDeck(dk, want.x, want.y) ? want : clampYachtDeck(dk, want.x, want.y, p.x, p.y);
              const sent = { x: Math.round(p.x), y: Math.round(p.y) };
              // 서버 yachtGuard: clampYachtDeck(d, tx, ty, p.x, p.y)
              const got = clampYachtDeck(dk, sent.x, sent.y, serverLast.x, serverLast.y);
              expect(Math.hypot(got.x - sent.x, got.y - sent.y), `${d}${t} 칸${b}`).toBeLessThanOrEqual(1);
              serverLast = got;
            }
          }
        }
      }
  });
});

/** 일어선 자리들 (그림 좌표): 낚시 자리 · 1층 키 · 트랩 앞(오르는 곳) */
function stands(dk: YachtDock): { what: string; x: number; y: number }[] {
  const g = dk.g;
  const out = yachtSeatSpots(dk).map((s, i) => ({ what: `낚시${i}`, ...yachtToArt(dk, s.x, s.y) }));
  if (!g.helm.lift) out.push({ what: "키", ...yachtHelmStand(g) });
  const bp = yachtBoardPoint(dk);
  out.push({ what: "트랩", ...yachtToArt(dk, bp.x, bp.y) });
  return out.map((q) => ({ ...q, x: Math.round(q.x), y: Math.round(q.y) }));
}

/** 걷는 칸 위 가장 짧은 길 (8방향, 대각 √2) */
function pathLen(g: YachtGeom, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const key = (x: number, y: number) => `${x},${y}`;
  const dist = new Map<string, number>([[key(a.x, a.y), 0]]);
  const open: [number, number, number][] = [[0, a.x, a.y]];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [d, x, y] = open.splice(bi, 1)[0];
    if (x === b.x && y === b.y) return d;
    if (d > (dist.get(key(x, y)) ?? Infinity)) continue;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!yachtArtWalkable(g, nx, ny)) continue;
        // 대각은 양옆 칸도 걷는 칸일 때만 (모서리를 뚫지 않게)
        if (dx && dy && (!yachtArtWalkable(g, x + dx, y) || !yachtArtWalkable(g, x, y + dy))) continue;
        const nd = d + (dx && dy ? Math.SQRT2 : 1);
        if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
          dist.set(key(nx, ny), nd);
          open.push([nd, nx, ny]);
        }
      }
  }
  return Infinity;
}

describe("12/11 일어선 자리에서 바로 걸어 나가기 (15척 + 어업지도단속선)", () => {
  // 운영자 「낚시하고 풀었는데 왼쪽으로 못 가고 낀다, 위로 돌아가야 함」 (폰툰 보트 뱃머리 낚시 자리 — 낮은 소파 등받이가 막았다)
  it("낚시 자리·키·트랩에서 4방향 직선(조이스틱)으로 걸을 때, 그쪽이 갑판 안쪽이면 막히지 않는다 (낀 자리 0)", () => {
    const stuck: string[] = [];
    for (const { d, t, g } of GEOMS)
      for (const b of [E, W]) {
        const dk = yachtDock(b, d, t)!;
        for (const st of stands(dk))
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            // 그쪽 8px 앞이 그 줄 갑판 범위(난간 안 — 가장 북쪽~가장 남쪽 걷는 칸) 안이면 「안쪽」
            const ax = st.x + dx * 8;
            const ay = st.y + dy * 8;
            const i = ax - g.x0;
            const inward = i >= 0 && i < g.n.length && g.n[i] >= 0 && ay >= g.n[i] && ay <= g.s[i];
            if (!inward) continue;
            const from = yachtToWorld(dk, st.x, st.y);
            // 12/12 서쪽은 실제로 돌린 배 — 그림의 오른쪽·아래는 화면의 왼쪽·위
            const wdx = dk.flip ? -dx : dx;
            const wdy = dk.flip ? -dy : dy;
            const r = walk(dk, from, [wdx, wdy], 6, 1.5);
            const a1 = yachtToArt(dk, r.p.x, r.p.y);
            const prog = (a1.x - st.x) * dx + (a1.y - st.y) * dy;
            if (prog < 7) stuck.push(`${d}${t} 칸${b} ${st.what}(${st.x},${st.y}) ${dx},${dy} → ${prog.toFixed(1)}`);
          }
      }
    expect(stuck).toEqual([]);
  });

  it("모든 낚시 자리 ↔ 트랩: 걷는 길이 곧은 거리의 1.5배 안", () => {
    const far: string[] = [];
    for (const { d, t, g } of GEOMS) {
      const dk = yachtDock(E, d, t)!;
      const all = stands(dk);
      const trap = all.find((q) => q.what === "트랩")!;
      for (const s of all.filter((q) => q.what.startsWith("낚시"))) {
        const straight = Math.hypot(s.x - trap.x, s.y - trap.y);
        const len = pathLen(g, s, trap);
        if (len > 1.5 * Math.max(straight, 10)) far.push(`${d}${t} ${s.what}(${s.x},${s.y}) 길 ${len.toFixed(0)} / 곧은 ${straight.toFixed(0)}`);
      }
    }
    expect(far).toEqual([]);
  });
});
