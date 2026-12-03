import { describe, expect, it } from "vitest";
import { arenaExitSpot, ARENA_ARCH, ARENA_BLOCK_BOXES, ARENA_BOARD, BUMPER_RINK, arenaWalk, sweepArenaBox, ARENA_EXIT, ARENA_FENCE, ARENA_GATE, ARENA_PILES, ARENA_PROPS_SOLID, ARENA_RAMPARTS, ARENA_SPAWNS, ARENA_WALL_HITS, ARENA_WALLS, ARENA_YARD, FURNITURE, SEATS } from "@tomb/protocol";
import { standPoint } from "../logic/sit";
import { allFurnitureColliders, allProps, groundKind, inWater, interactables, isLiveTree, nearWater, propCollider, standable, staticColliders, walkableGrid, WALK, type Rect } from "../world/layout";
import { critterGrid, restSpots, CRITTERS } from "../world/life/critterSim";
import { RESIDENTS } from "../world/life/residentData";
import { nearVillageSeller, ResidentSim, residentSpots, wanderPoints } from "../world/life/residentSim";
import { GATHER_NODES, npcsOn } from "@/lib/forage/catalog";
import { arenaArtFor, wallStage } from "./arenaArt";
import { ARENA_ART_SNOW } from "./arenaArtSnow";
import { ARENA_FENCE_COLLIDERS, ARENA_INNER_COLLIDERS, ARENA_LAMP_POSTS, arenaColliders, inArenaFrontYard, inArenaPen, inArenaYard, pileFoot } from "./arenaLayout";

// 12/3 눈싸움장 자리 검사 (시안 check.py와 같은 뜻을 실제 충돌 데이터로): 겹침·좁은 틈·입구에서 안쪽 전부 걸어서 닿는지, 오리 연못 흔적이 없는지

const gap = (a: Rect, b: Rect) => {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0);
  return dx === 0 || dy === 0 ? Math.max(dx, dy) : Math.hypot(dx, dy);
};
const touches = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const F = ARENA_FENCE;

describe("눈싸움장 충돌", () => {
  it("모든 경기장 충돌이 layout.staticColliders에 들어 있다 (걷기 격자·길찾기·복원이 같은 상자를 본다)", () => {
    const all = staticColliders().map((r) => JSON.stringify(r));
    for (const r of arenaColliders()) expect(all, JSON.stringify(r)).toContain(JSON.stringify(r));
  });

  it("울타리 안 장애물끼리 겹치지 않고, 서로 14px 넘게 떨어져 있다 (사이로 지나갈 수 있게)", () => {
    const inner = ARENA_INNER_COLLIDERS;
    expect(inner).toHaveLength(ARENA_WALLS.length + ARENA_RAMPARTS.length + ARENA_PROPS_SOLID.length + ARENA_PILES.length);
    // 탄약 상자·깃발 받침은 둔덕 뒤 진지 소품이라 틈 검사는 겹침만 본다 (상자는 둔덕 발치에 붙여 놓았다 — 진지 뒤는 서쪽·동쪽 울타리 쪽으로 열려 있다)
    const flags = new Set(ARENA_PROPS_SOLID.map((r) => JSON.stringify(r)));
    for (let i = 0; i < inner.length; i++)
      for (let j = i + 1; j < inner.length; j++) {
        const a = inner[i];
        const b = inner[j];
        const g = gap(a, b);
        const tag = `${JSON.stringify(a)} ~ ${JSON.stringify(b)}`;
        expect(g, tag).toBeGreaterThan(0);
        if (!flags.has(JSON.stringify(a)) && !flags.has(JSON.stringify(b))) expect(g, tag).toBeGreaterThanOrEqual(14);
      }
    // 울타리와도 겹치지 않는다
    for (const a of inner) for (const f of ARENA_FENCE_COLLIDERS) expect(touches(a, f), `${JSON.stringify(a)} ~ 울타리`).toBe(false);
  });

  it("울타리 밖 북쪽 마당: 게시판·아치 기둥·구경 벤치가 다른 충돌과 겹치지 않는다", () => {
    const others = staticColliders().filter((r) => !arenaColliders().some((a) => JSON.stringify(a) === JSON.stringify(r)));
    const outer = [
      { x: ARENA_BOARD.x - 18, y: ARENA_BOARD.y - 5, w: 36, h: 5 },
      { x: ARENA_ARCH.x - 30, y: ARENA_ARCH.y - 7, w: 6, h: 5 },
      { x: ARENA_ARCH.x + 25, y: ARENA_ARCH.y - 7, w: 6, h: 5 },
    ];
    const benches = allFurnitureColliders().filter((r) => r.y > 780 && r.y < 822 && r.x > F.x0 && r.x < F.x1);
    expect(benches).toHaveLength(3); // bX · bS · bP
    for (const a of [...outer, ...benches]) for (const o of others) expect(touches(a, o), `${JSON.stringify(a)} ~ ${JSON.stringify(o)}`).toBe(false);
    for (const b of benches) for (const a of [...outer, ...ARENA_FENCE_COLLIDERS]) expect(touches(a, b), `${JSON.stringify(a)} ~ 벤치 ${JSON.stringify(b)}`).toBe(false);
  });

  it("입구에서 울타리 안 빈 땅 전부에 걸어서 닿고, 진지 뒤·가운데 더미 옆·남쪽 끝·시작 자리도 닿는다", () => {
    const g = walkableGrid(4);
    const at = (x: number, y: number) => Math.floor(y / g.cell) * g.cols + Math.floor(x / g.cell);
    const open = (i: number) => g.cells[i] === WALK.open;
    // 아치 바깥(오솔길 쪽)에서 시작 — 입구 틈으로 들어간다
    const start = at(ARENA_EXIT.x, ARENA_EXIT.y);
    expect(open(start)).toBe(true);
    const seen = new Uint8Array(g.cells.length);
    const q = [start];
    seen[start] = 1;
    while (q.length) {
      const c = q.pop()!;
      const cx = c % g.cols;
      const cy = Math.floor(c / g.cols);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
        const n = ny * g.cols + nx;
        if (!seen[n] && open(n)) {
          seen[n] = 1;
          q.push(n);
        }
      }
    }
    let free = 0;
    let got = 0;
    for (let y = F.y0 + 2; y < F.y1 - 2; y += g.cell)
      for (let x = F.x0 + 2; x < F.x1 - 2; x += g.cell) {
        const i = at(x, y);
        if (!open(i)) continue;
        free++;
        if (seen[i]) got++;
      }
    expect(free).toBeGreaterThan(2000);
    expect(got).toBe(free);
    const spots = { 빨강진지뒤: [366, 900], 파랑진지뒤: [682, 900], 가운데더미옆: [524, 925], 남쪽끝: [524, 990], 입구안: [524, 830] } as const;
    for (const [k, [x, y]] of Object.entries(spots)) {
      expect(standable(x, y), k).toBe(true);
      expect(seen[at(x, y)], k).toBe(1);
    }
    for (const team of ARENA_SPAWNS) for (const p of team) expect(seen[at(p.x, p.y)] && standable(p.x, p.y), `시작 ${p.x},${p.y}`).toBeTruthy();
    // 12/4 서버가 내보내는 자리(끝난 선수·울타리 안 구경꾼 — 몇 명이든)는 모두 설 수 있고 울타리 밖이며 길로 이어진다 (입구에 갇히던 것)
    for (let n = 1; n <= 30; n++)
      for (let i = 0; i < n; i++) {
        const p = arenaExitSpot(i, n);
        const k = `내보내는 자리 ${i}/${n} ${p.x},${p.y}`;
        expect(standable(p.x, p.y), k).toBe(true);
        expect(p.y < F.y0 - 6, k).toBe(true);
        expect(seen[at(p.x, p.y)], k).toBe(1);
      }
    // 울타리 밖 바로 둘레(서쪽 오솔길·남쪽 담 앞이 아닌 북쪽 마당)는 입구 아닌 곳으로는 못 들어간다
    expect(open(at(F.x0, 900))).toBe(false);
    expect(open(at(600, F.y0))).toBe(false);
  });

  it("울타리 안은 물·소품이 없고 (오리 연못을 메웠다), 오리배 선착장 상호작용도 없다", () => {
    for (let y = ARENA_YARD.y; y < ARENA_YARD.y + ARENA_YARD.h; y += 6) for (let x = ARENA_YARD.x; x < ARENA_YARD.x + ARENA_YARD.w; x += 6) expect(inWater(x, y), `${x},${y}`).toBe(false);
    for (const p of allProps()) {
      expect(inArenaPen(p.x, p.y, 6), `${p.kind}@${p.x},${p.y}`).toBe(false);
      if (propCollider(p)) expect(inArenaPen(p.x, p.y, 12), `${p.kind}@${p.x},${p.y}`).toBe(false);
    }
    expect(interactables().some((i) => i.id === "dock:duck")).toBe(false);
    for (const n of GATHER_NODES.filter((q) => !q.map)) expect(inArenaPen(n.x, n.y, 12), n.id).toBe(false);
  });

  // 12/3 운영자 화면: 수집가 유령이 눈싸움장 북서쪽 등불 기둥·울타리에 끼어 이름표가 겹쳐 쌓였다 → 오솔길 건너 강가로 옮겼다.
  // 마을 상인(어부 영감·수집가 유령)과 좌판이 울타리·등불·나무·벤치·채집 지점·길·물과 떨어져 있고, 손님이 설 자리가 있는지 본다
  it("마을 상인과 좌판은 눈싸움장 울타리·등불·다른 충돌·나무·채집 지점과 떨어져 있고 손님이 설 자리가 있다", () => {
    const MAT: Record<string, { dx: number; dy: number }> = { fishmonger: { dx: -22, dy: 2 }, collector: { dx: -20, dy: 2 } }; // game/world/forage/Foraging STALL_AT
    const solid = staticColliders();
    // 울타리 북쪽 구경 마당에는 흩뿌린 나무·덤불이 없다 (북서쪽 등불 기둥에 은행나무 가지가 걸쳤던 것)
    for (const p of allProps()) expect(inArenaFrontYard(p.x, p.y), `${p.kind}@${p.x},${p.y}`).toBe(false);
    // 범퍼카 링크 둘레 20px 안에 나무가 없다 (동쪽 난간에 단풍나무 가지가 걸치고 곤충 자리를 덮던 것)
    const R = BUMPER_RINK;
    for (const p of allProps()) if (/tree|pine|maple|ginkgo|autumn|willow/i.test(p.kind)) expect(p.x > R.x - 20 && p.x < R.x + R.w + 20 && p.y > R.y && p.y < R.y + R.h + 10, `${p.kind}@${p.x},${p.y}`).toBe(false);
    for (const n of npcsOn("village")) {
      const m = MAT[n.id];
      expect(m, n.id).toBeTruthy();
      const foot: Rect = { x: n.x - 6, y: n.y - 5, w: 12, h: 5 };
      const sprite: Rect = { x: n.x - 12, y: n.y - 26, w: 24, h: 26 };
      if (n.id === "collector") {
        const mat: Rect = { x: n.x + m.dx - 13, y: n.y + m.dy - 12, w: 26, h: 12 };
        const matFoot: Rect = { x: n.x + m.dx - 12, y: n.y + m.dy - 6, w: 24, h: 6 };
        // 눈싸움장 그림·울타리·등불과 멀리
        expect(inArenaYard(n.x, n.y, 24), n.id).toBe(false);
        for (const l of ARENA_LAMP_POSTS) expect(Math.hypot(l.x - n.x, l.y - n.y), `등불 ${l.x},${l.y}`).toBeGreaterThan(48);
        // 발·좌판이 다른 충돌과 4px 넘게 떨어져 있다
        for (const r of solid) for (const a of [foot, matFoot]) expect(gap(a, r), `${JSON.stringify(a)} ~ ${JSON.stringify(r)}`).toBeGreaterThanOrEqual(4);
        // 나무 줄기·소품이 그림에 걸치지 않는다 (나무는 가지가 넓어 줄기에서 20px)
        for (const p of allProps()) {
          const d = Math.min(Math.hypot(p.x - n.x, p.y - n.y), Math.hypot(p.x - (n.x + m.dx), p.y - (n.y + m.dy)));
          expect(d, `${p.kind}@${p.x},${p.y}`).toBeGreaterThan(isLiveTree(p.kind) || p.kind === "deadTree" ? 26 : 16);
          for (const a of [sprite, mat]) expect(touches(a, { x: p.x - 3, y: p.y - 6, w: 6, h: 6 }), `${p.kind}@${p.x},${p.y}`).toBe(false);
        }
        // 땅은 풀밭 (오솔길·물 위가 아니다)
        for (const a of [foot, matFoot]) for (const [x, y] of [[a.x, a.y], [a.x + a.w, a.y + a.h - 1]]) expect(groundKind(Math.floor(x / 16), Math.floor(y / 16)), `${x},${y}`).toBe("grass");
        expect(nearWater(n.x, n.y - 26, 2)).toBe(false);
        // 채집 지점(눌러서 캐는 자리)과 판매 자리가 겹치지 않는다 (어부 영감 노점 옆 발굴 자리는 호숫가 그대로)
        for (const g of GATHER_NODES.filter((q) => !q.map)) expect(Math.hypot(g.x - n.x, g.y + 6 - (n.y + 10)), `${n.id} ~ ${g.id}`).toBeGreaterThan(34);
      }
      // 손님이 판매 자리(발 아래 10px)에 설 수 있다
      expect(standable(n.x, n.y + 10), n.id).toBe(true);
      for (const o of npcsOn("village")) if (o !== n) expect(Math.hypot(o.x - n.x, o.y - n.y)).toBeGreaterThan(80);
    }
  });

  it("주민은 마을 상인·좌판 그림 위에 서거나 지나가지 않는다 (쉼 자리·들르는 점·한 시간 걸음)", { timeout: 60_000 }, () => {
    for (const n of npcsOn("village")) {
      expect(nearVillageSeller(n.x, n.y - 10), n.id).toBe(true);
      expect(nearVillageSeller(n.x - 20, n.y - 4), `${n.id} 좌판`).toBe(true);
      expect(standable(n.x, n.y + 10) && !nearVillageSeller(n.x, n.y + 10), `${n.id} 손님 자리`).toBe(true);
    }
    for (const def of RESIDENTS) {
      for (const p of residentSpots(def)) expect(nearVillageSeller(p.x, p.y), `${def.name} ${p.x},${p.y}`).toBe(false);
      for (const p of wanderPoints(def)) expect(nearVillageSeller(p.x, p.y), `${def.name} ${p.x},${p.y}`).toBe(false);
    }
    const T0 = Date.UTC(2026, 11, 3, 3);
    RESIDENTS.forEach((def, i) => {
      const sim = new ResidentSim(def, i, 1);
      for (let t = T0; t < T0 + 3_600_000; t += 1_000) {
        const p = sim.at(t);
        expect(nearVillageSeller(p.x, p.y), `${def.name} ${Math.round(p.x)},${Math.round(p.y)}`).toBe(false);
      }
    });
  });

  it("구경 벤치에 앉고 일어설 자리는 울타리 밖 북쪽 마당 (경기장 안으로 내려서지 않는다)", () => {
    for (const id of ["bX", "bS", "bP"]) {
      expect(FURNITURE.some((f) => f.id === id)).toBe(true);
      for (const s of SEATS.filter((q) => q.furnitureId === id)) {
        const p = standPoint(s);
        expect(inArenaPen(p.x, p.y), s.id).toBe(false);
        expect(standable(p.x, p.y), s.id).toBe(true);
      }
    }
  });

  it("주민·고양이·유령은 울타리 안에서 쉬지 않고, 다니는 격자에서 울타리 안은 막혀 있다", () => {
    const g = critterGrid();
    expect(g.blocked(Math.floor(524 / g.cell), Math.floor(910 / g.cell))).toBe(true);
    for (const d of CRITTERS) for (const s of restSpots(d, g)) expect(inArenaPen(s.x, s.y, 4), `${d.id} ${s.x},${s.y}`).toBe(false);
    for (const r of RESIDENTS) expect(Math.hypot(r.home.x - 524, r.home.y - 911) > r.home.r * 0.5, r.id).toBe(true);
  });
});

describe("눈싸움장 그림 데이터 (snow)", () => {
  it("판은 지금 눈싸움장 하나, 그림 자리가 protocol 자리와 같다 (눈벽·더미 발 상자)", () => {
    expect(arenaArtFor("christmas")).toBe(ARENA_ART_SNOW);
    expect(arenaArtFor("default")).toBe(ARENA_ART_SNOW);
    const a = ARENA_ART_SNOW;
    expect(a.ground).toMatchObject({ x: ARENA_YARD.x, y: ARENA_YARD.y, w: ARENA_YARD.w, h: ARENA_YARD.h });
    expect(a.walls).toHaveLength(ARENA_WALLS.length);
    a.walls.forEach((w, i) => {
      expect(w.foot, `wall${i}`).toEqual([ARENA_WALLS[i].x, ARENA_WALLS[i].y, ARENA_WALLS[i].w, ARENA_WALLS[i].h]);
      expect(w.states).toHaveLength(4);
    });
    expect(a.piles).toHaveLength(ARENA_PILES.length);
    a.piles.forEach((p, i) => {
      const f = pileFoot(ARENA_PILES[i]);
      expect(p.foot, `pile${i}`).toEqual([f.x, f.y, f.w, f.h]);
    });
    // 입구 틈에는 울타리 그림이 없다
    for (const f of a.fence) if (f.f.startsWith("fN")) expect(f.x < ARENA_GATE.x0 || f.x >= ARENA_GATE.x1 - 2, f.f).toBe(true);
    expect(a.arch).toMatchObject({ x: ARENA_ARCH.x });
    expect(a.board).toMatchObject({ x: ARENA_BOARD.x, y: ARENA_BOARD.y });
    expect(a.holes.length).toBeGreaterThan(10);
  });

  it("눈벽 남은 횟수 → 그림 단계 (멀쩡·금·금 많이·무너짐)", () => {
    expect(ARENA_WALL_HITS).toBe(3);
    expect([3, 2, 1, 0, -1, NaN].map(wallStage)).toEqual([0, 1, 2, 3, 3, 3]);
  });
});

// 12/3 QA: 경기 중 눈벽·무너진 눈벽·진지 둔덕을 걸어서 지나가던 것 — fps가 낮으면 한 프레임 걸음(84px/s × 100ms = 8.4px)이 6px 벽을 건너뛴다.
// WorldScene은 물리 한 번(WORLD_STEP) 뒤 이번 걸음을 sweepArenaBox로 2px씩 다시 민다 → 같은 계산을 낮은 fps로 흉내 낸다.
describe("arena walls stop walking even at low fps (sweep)", () => {
  const BODY = { w: 8, h: 5 }; // Player 몸 (발 위치 = 아래 가운데)
  const boxes = arenaColliders();
  const overlapsAny = (x: number, y: number) => boxes.some((b) => x < b.x + b.w && x + BODY.w > b.x && y < b.y + b.h && y + BODY.h > b.y);
  /** 상자(b) 한쪽 12px 떨어진 곳에서 반대편 12px 너머를 향해 최고 속도로 dt마다 걷는다 */
  const run = (b: Rect, side: "n" | "s" | "w" | "e", dtMs: number, speed: number, sweep: boolean) => {
    const cx = b.x + b.w / 2 - BODY.w / 2;
    const cy = b.h > 20 ? b.y + 4 : b.y + b.h / 2 - BODY.h / 2; // 둔덕은 윗부분으로 (진지 쪽 깃발 받침을 피해)
    const start = side === "n" ? { x: cx, y: b.y - BODY.h - 12 } : side === "s" ? { x: cx, y: b.y + b.h + 12 } : side === "w" ? { x: b.x - BODY.w - 12, y: cy } : { x: b.x + b.w + 12, y: cy };
    const dir = side === "n" ? { x: 0, y: 1 } : side === "s" ? { x: 0, y: -1 } : side === "w" ? { x: 1, y: 0 } : { x: -1, y: 0 };
    expect(overlapsAny(start.x, start.y)).toBe(false);
    let p = { ...start };
    for (let i = 0; i < 20; i++) {
      const step = (speed * dtMs) / 1000;
      const to = { x: p.x + dir.x * step, y: p.y + dir.y * step };
      p = sweep ? sweepArenaBox(p.x, p.y, to.x, to.y, BODY.w, BODY.h, boxes) : to;
      if (sweep) expect(overlapsAny(p.x, p.y)).toBe(false);
    }
    // 시작한 쪽에 그대로 있나
    const stayed = side === "n" ? p.y + BODY.h <= b.y : side === "s" ? p.y >= b.y + b.h : side === "w" ? p.x + BODY.w <= b.x : p.x >= b.x + b.w;
    return { p, stayed };
  };
  const targets: [string, Rect, ("n" | "s" | "w" | "e")[]][] = [
    ...ARENA_WALLS.map((w, i): [string, Rect, ("n" | "s" | "w" | "e")[]] => [`wall ${i}`, w, ["n", "s", "w", "e"]]),
    ...ARENA_RAMPARTS.map((r, i): [string, Rect, ("n" | "s" | "w" | "e")[]] => [`rampart ${i}`, r, ["w", "e", "n", "s"]]),
  ];

  it("without the sweep a 100ms frame at full speed jumps a 6px wall (the bug)", () => {
    const fast = 84 * 1.48 * 1.35; // 평소 가장 빠른 걸음 (선수 고정 84보다 빠르다 — 구경꾼·경기 밖)
    expect(run(ARENA_WALLS[0], "n", 100, fast, false).stayed).toBe(false);
  });

  for (const dt of [16, 100, 250, 500]) {
    for (const speed of [84, 84 * 1.48 * 1.35]) {
      it(`dt=${dt}ms speed=${Math.round(speed)}px/s: never passes any wall/rampart from any side`, () => {
        for (const [name, b, sides] of targets) {
          for (const side of sides) {
            const r = run(b, side, dt, speed, true);
            expect(r.stayed, `${name} from ${side} at ${JSON.stringify(r.p)}`).toBe(true);
          }
        }
      });
    }
  }

  it("slides along a wall instead of sticking (x and y handled separately)", () => {
    const w = ARENA_WALLS[0];
    const p = sweepArenaBox(w.x + 4, w.y + w.h + 1, w.x + 14, w.y - 20, BODY.w, BODY.h, boxes);
    expect(p).toEqual({ x: w.x + 14, y: w.y + w.h });
  });

  it("starting inside a box lets you walk out", () => {
    const w = ARENA_WALLS[0];
    const p = sweepArenaBox(w.x + 4, w.y + 1, w.x + 4, w.y + 30, BODY.w, BODY.h, boxes);
    expect(p).toEqual({ x: w.x + 4, y: w.y + 30 });
  });

  it("server arenaWalk (foot point) uses the same boxes and never crosses a broken-or-not wall", () => {
    const w = ARENA_WALLS[4];
    const foot = arenaWalk(w.x + 14, w.y + w.h + 20, w.x + 14, w.y - 30);
    expect(foot).toEqual({ x: w.x + 14, y: w.y + w.h + 5 });
    expect(ARENA_INNER_COLLIDERS).toBe(ARENA_BLOCK_BOXES);
  });
});
