import { describe, expect, it } from "vitest";
import { CORAL_BOSS_AT, CORAL_H, CORAL_PTS, CORAL_ROOMS, CORAL_SPAWN_TURN, CORAL_START, CORAL_W, CORAL_LANE_DIST, coralBfs, coralDirAt, coralEntries, CoralFlow, CoralMaze, coralSpawnPick, inRect, NX, NY, TILE } from "./coralMap";

// 12/6 산호 미로 「진짜 미로」: 판 시드로 판 미로가 막다른 길·갈림길이 있고, 시작에서 거점 셋·대왕문어 방까지 늘 이어지고,
// 무너지는 통로(돌아가는 길) 하나가 막혀도 길이 끊기지 않는다

const reach = (m: CoralMaze) => {
  const f = new CoralFlow(m);
  f.update(CORAL_START.x, CORAL_START.y, 1);
  return f;
};

describe("산호 미로 지도", () => {
  it("판보다 넓은 시야는 없다 (가장 넓은 화면도 판 안 — 검은 여백 없음)", () => {
    // 줌은 2~4 (HuntScene applyZoom) → 가장 넓은 시야 = 2560×1300 줌 4 → 640×325, 844×390 줌 2 → 422×195
    expect(CORAL_W).toBeGreaterThanOrEqual(2560 / 4);
    expect(CORAL_H).toBeGreaterThanOrEqual(1300 / 4);
    expect(CORAL_W).toBeGreaterThan(1080 / 2);
    expect(CORAL_H).toBeGreaterThan(1080 / 2);
  });

  for (const seed of [1, 42, 12345, 987654321, 2026_12_06]) {
    it(`시드 ${seed}: 거점·대왕문어 방이 다 이어지고, 막다른 길이 많고, 통로는 한 칸 폭`, () => {
      const m = new CoralMaze(seed);
      const f = reach(m);
      for (const p of [...CORAL_PTS, CORAL_BOSS_AT]) expect(f.distAt(p.x, p.y)).toBeGreaterThan(0);
      // 막다른 길: 방 밖에서 열린 이웃이 하나뿐인 칸
      let dead = 0;
      let open = 0;
      const inRoom = (x: number, y: number) => Object.values(CORAL_ROOMS).some((r) => x * TILE >= r.x0 && x * TILE < r.x1 && y * TILE >= r.y0 && y * TILE < r.y1);
      for (let y = 1; y < NY - 1; y++)
        for (let x = 1; x < NX - 1; x++) {
          if (!m.openAt(x, y) || inRoom(x, y)) continue;
          open++;
          const n = [m.openAt(x + 1, y), m.openAt(x - 1, y), m.openAt(x, y + 1), m.openAt(x, y - 1)].filter(Boolean).length;
          if (n === 1) dead++;
        }
      expect(dead).toBeGreaterThan(20);
      expect(open).toBeGreaterThan(500);
      // 가장자리는 벽 (판 밖으로 못 나간다)
      for (let x = 0; x < NX; x++) expect(m.openAt(x, 0) || m.openAt(x, NY - 1)).toBe(false);
      // 시작에서 거점 A까지 길이 직선거리보다 꽤 길다 (돌아가야 한다)
      const a = CORAL_PTS[0];
      expect(f.distAt(a.x, a.y) * TILE).toBeGreaterThan(Math.hypot(a.x - CORAL_START.x, a.y - CORAL_START.y) * 1.2);
      expect(m.whirls.length).toBeGreaterThanOrEqual(4);
      expect(m.loops.length).toBeGreaterThan(10);
    });
  }

  it("무너지는 통로는 어느 것이 막혀도 거점·대왕문어 방까지 길이 남는다", () => {
    const m = new CoralMaze(777);
    for (let i = 0; i < m.loops.length; i++) {
      m.setShut(i);
      const f = reach(m);
      for (const p of [...CORAL_PTS, CORAL_BOSS_AT]) expect(f.distAt(p.x, p.y)).toBeGreaterThan(0);
    }
    m.setShut(-1);
  });

  it("벽 충돌: 벽 칸 안으로 들어가지 못하고, 통로를 따라 미끄러진다", () => {
    const m = new CoralMaze(5);
    // 12/11 가끔 실패하던 것: 걸음 방향이 Math.random이라 벽 모서리에 대각선으로 붙는 판에서, 원(반지름 5)으로 밀어낸 자리를
    // 네모(±4) 걷기 검사로 봐서 모서리 칸에 걸렸다 (반지름 5 원 밖이면 그 안 네모는 ±3.5까지만 비어 있음 — 게임 충돌은 맞다).
    // 원 안에 들어가는 네모(±3)로 보고, 걸음은 정해진 난수로 (3,000가지 시드 모두 통과 확인)
    let r = 2026_12_11;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    // 걷는 것처럼: 통로 한 칸에서 한 걸음(최대 4px)씩 아무 쪽으로 2,000걸음
    const p = { ...CORAL_START };
    for (let k = 0; k < 2000; k++) {
      const a = rnd() * Math.PI * 2;
      p.x += Math.cos(a) * 4;
      p.y += Math.sin(a) * 4;
      m.collide(p, 5);
      expect(m.walkable(p.x, p.y, 3)).toBe(true);
    }
    // 멀리 벽 속 자리도 통로로 꺼낸다
    for (let k = 0; k < 200; k++) {
      const q = { x: TILE + rnd() * (CORAL_W - 2 * TILE), y: TILE + rnd() * (CORAL_H - 2 * TILE) };
      m.collide(q, 5);
      expect(m.walkable(q.x, q.y, 3)).toBe(true);
    }
  });
});

// 12/6 3차 운영자 「몬스터가 좀 더 사방에서」: 부를 때마다 방향을 돌려 내 둘레 여러 방향 · 화면 밖 · 걷는 칸에서 나온다
describe("산호 미로 몬스터 나오는 자리", () => {
  for (const seed of [7, 42, 2026_12_06]) {
    it(`시드 ${seed}: 거점·가운데에서 8번 부르면 5방향 넘게, 모두 걷는 칸, 화면(480×232) 밖`, () => {
      const m = new CoralMaze(seed);
      const f = new CoralFlow(m);
      let r = 1;
      const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (const at of [CORAL_PTS[0], CORAL_PTS[1], CORAL_PTS[2], CORAL_BOSS_AT]) {
        f.update(at.x, at.y, 1);
        const view = { x0: at.x - 240, y0: at.y - 116, x1: at.x + 240, y1: at.y + 116 };
        const oct = new Set<number>();
        let ang = 0.3;
        for (let k = 0; k < 8; k++) {
          ang = (ang + CORAL_SPAWN_TURN) % (Math.PI * 2);
          const q = coralSpawnPick(f, at.x, at.y, 7, 13, ang, view, rnd);
          expect(q).not.toBeNull();
          expect(m.walkable(q!.x, q!.y)).toBe(true);
          const d = f.distAt(q!.x, q!.y);
          expect(d).toBeGreaterThanOrEqual(7);
          expect(d).toBeLessThanOrEqual(13);
          expect(inRect(view, q!.x, q!.y)).toBe(false);
          oct.add(Math.floor(((Math.atan2(q!.y - at.y, q!.x - at.x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)));
        }
        expect(oct.size).toBeGreaterThanOrEqual(5);
      }
    });
  }
});

// 12/6 3차 운영자 「사방에서 나와도 다 모여 1자로 온다」: 내 둘레 입구가 여러 방향으로 나뉘고, 입구마다 따로 찾은 길은 내 자리를 지나지 않는다
describe("산호 미로 몬스터 길 나누기", () => {
  it("거점 원(넓은 방) 가운데: 입구가 6방향 넘게 · 입구는 내 자리에서 길로 3칸 · 입구 길은 내 칸을 막고도 이어진다", () => {
    for (const seed of [7, 42, 2026_12_06]) {
      const m = new CoralMaze(seed);
      const f = new CoralFlow(m);
      for (const at of CORAL_PTS) {
        f.update(at.x, at.y, 1);
        const e = coralEntries(f.dist, at.x, at.y);
        expect(e.filter((v) => v >= 0).length).toBeGreaterThanOrEqual(6);
        for (const v of e) if (v >= 0) expect(f.dist[v]).toBe(CORAL_LANE_DIST);
        const me = Math.floor(at.y / TILE) * NX + Math.floor(at.x / TILE);
        const far = e.find((v) => v >= 0)!;
        const g = coralBfs(m, far, new Set([me]), new Int16Array(NX * NY));
        expect(g[me]).toBe(-1);
        // 판 반대쪽 끝 시작 자리에서도 그 입구까지 길이 있다 (돌아서 온다)
        const q = { x: CORAL_START.x, y: CORAL_START.y };
        expect(coralDirAt(m, g, q.x, q.y)).not.toBeNull();
      }
    }
  });
});
