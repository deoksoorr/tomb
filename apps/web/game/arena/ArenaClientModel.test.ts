import { ARENA_BOARD, ARENA_FENCE, ARENA_FIELD, ARENA_GATE, ARENA_THROW_CD_MS, seatById, type ArenaStateView } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { aliveEnemies, arenaActive, arenaStale, ARENA_STALE_MS, freeSpotNear, arenaThrowing, canThrow, checkOk, clampFighter, clockText, fighterOf, keepOut, keepOutHint, mayEnterArena, nearArena, phaseLeft, teamOf, type ArenaCheckView } from "./ArenaClientModel";

// 12/3 눈싸움 배틀존 화면 쪽 계산 (서버 arState를 읽기만)

const S = (over: Partial<ArenaStateView> = {}): ArenaStateView => ({
  id: "m-123456",
  mode: "1v1",
  stake: 0,
  ph: "live",
  rd: 1,
  sc: [0, 0],
  end: 10_000,
  p: [
    { sid: 1, name: "가", tm: 0, hp: 100 },
    { sid: 2, name: "나", tm: 1, hp: 60 },
  ],
  w: [3, 3, 3, 3, 3, 3],
  wr: [0, 0, 0, 0, 0, 0],
  ...over,
});

describe("단계", () => {
  it("열린 단계: 3·2·1·경기·서든데스·쉬는 시간 (끝·없음은 아님)", () => {
    for (const ph of ["count", "live", "sudden", "break"] as const) expect(arenaActive(S({ ph }))).toBe(true);
    expect(arenaActive(S({ ph: "end" }))).toBe(false);
    expect(arenaActive(null)).toBe(false);
  });
  it("던지기는 경기·서든데스만", () => {
    expect(arenaThrowing(S({ ph: "live" }))).toBe(true);
    expect(arenaThrowing(S({ ph: "sudden" }))).toBe(true);
    expect(arenaThrowing(S({ ph: "count" }))).toBe(false);
    expect(arenaThrowing(S({ ph: "break" }))).toBe(false);
  });
  it("남은 시간 (서버 시각 기준, 0 아래 없음)", () => {
    expect(phaseLeft(S({ end: 5000 }), 2000)).toBe(3000);
    expect(phaseLeft(S({ end: 5000 }), 9000)).toBe(0);
    expect(clockText(65_000)).toBe("1:05");
    expect(clockText(59_001)).toBe("1:00");
    expect(clockText(0)).toBe("0:00");
  });
});

describe("선수·팀", () => {
  it("선수·팀 찾기", () => {
    expect(fighterOf(S(), 2)?.name).toBe("나");
    expect(teamOf(S(), 2)).toBe(1);
    expect(teamOf(S(), 7)).toBeNull();
    expect(teamOf(null, 1)).toBeNull();
  });
  it("살아 있는 상대만", () => {
    const s = S({
      mode: "2v2",
      p: [
        { sid: 1, name: "a", tm: 0, hp: 100 },
        { sid: 2, name: "b", tm: 1, hp: 0, out: 1 },
        { sid: 3, name: "c", tm: 1, hp: 40 },
      ],
    });
    expect(aliveEnemies(s, 0).map((p) => p.sid)).toEqual([3]);
  });
});

describe("던지기 가능", () => {
  const me = { sid: 1, name: "가", tm: 0 as const, hp: 100 };
  it("경기 중·쿨타임 끝이면 ok (12/4 눈덩이 무제한 — 든 수 없음)", () => {
    expect(canThrow(S(), me, -Infinity, 1000)).toBe("ok");
  });
  it("쿨타임 · 경기 아님 · 나가 있음", () => {
    expect(canThrow(S(), me, 1000, 1000 + ARENA_THROW_CD_MS - 1)).toBe("cool");
    expect(canThrow(S(), me, 1000, 1000 + ARENA_THROW_CD_MS)).toBe("ok");
    expect(canThrow(S({ ph: "count" }), me, -Infinity, 0)).toBe("wait");
    expect(canThrow(S(), { ...me, hp: 0, out: 1 }, -Infinity, 0)).toBe("wait");
    expect(canThrow(S(), null, -Infinity, 0)).toBe("wait");
  });
});

describe("자리", () => {
  it("12/4 구경 벤치 bX·bP·bS 자리와 게시판 앞은 울타리 밖 — 앉아 있거나 서 있어도 밀어내지 않는다", () => {
    for (const id of ["bX-0", "bX-1", "bP-0", "bP-1", "bS-0", "bS-1"]) {
      const st = seatById(id)!;
      expect(keepOut(st.x, st.y, st.x, st.y)).toBeNull();
      // 벤치 앞에 섰다가 앉는 걸음 (아래 → 자리)
      expect(keepOut(st.x, st.y, st.x, st.y + 10)).toBeNull();
    }
    for (const [x, y] of [[ARENA_BOARD.x, ARENA_BOARD.y + 4], [ARENA_BOARD.x - 30, ARENA_FENCE.y0 - 3]]) expect(keepOut(x, y, x, y)).toBeNull();
  });
  it("경기장 둘레", () => {
    expect(nearArena(524, 900)).toBe(true);
    expect(nearArena(524, 760)).toBe(true);
    expect(nearArena(100, 100)).toBe(false);
  });
  it("선수는 경기장 안으로", () => {
    expect(clampFighter(500, 900)).toBeNull();
    expect(clampFighter(ARENA_FIELD.x0 - 5, ARENA_FIELD.y1 + 9)).toEqual({ x: ARENA_FIELD.x0, y: ARENA_FIELD.y1 });
  });
  it("경기 중 구경꾼은 울타리 안에 못 들어선다", () => {
    // 입구로 걸어 들어오던 사람 → 들어오기 전 자리
    expect(keepOut(524, ARENA_FENCE.y0 + 2, 524, ARENA_FENCE.y0 - 1)).toEqual({ x: 524, y: ARENA_FENCE.y0 - 1 });
    // 이미 안에 있던 사람(서버가 곧 옮긴다) → 입구 바로 바깥
    expect(keepOut(600, 950, 600, 948)).toEqual({ x: ARENA_GATE.x1, y: ARENA_FENCE.y0 - 4 });
    // 밖이면 그대로
    expect(keepOut(524, ARENA_FENCE.y0 - 2, 524, ARENA_FENCE.y0 - 3)).toBeNull();
  });
  it("경기가 없으면 아무도 울타리 안에 못 들어선다 (선수만 — 끝 화면까지)", () => {
    expect(mayEnterArena(null, 1)).toBe(false);
    expect(keepOutHint(null)).toBe("게시판에서 대결을 신청하세요.");
    // 경기 없을 때 입구로 걸어 들어와도 막힌다
    expect(keepOut(524, ARENA_FENCE.y0 + 3, 524, ARENA_FENCE.y0 - 1)).toEqual({ x: 524, y: ARENA_FENCE.y0 - 1 });
    const s = S({ ph: "live" });
    const f = s.p[0].sid;
    expect(mayEnterArena(s, f)).toBe(true);
    expect(mayEnterArena(s, 999)).toBe(false);
    expect(mayEnterArena(s, null)).toBe(false);
    expect(mayEnterArena({ ...s, ph: "end" }, f)).toBe(true);
    expect(keepOutHint(s)).toBe("경기 중인 선수만 들어갈 수 있어요.");
  });
});

describe("준비 확인", () => {
  const c: ArenaCheckView = { id: "m-1", mode: "1v1", stake: 0, until: 0, who: [], ok: [], me: 5, answered: false };
  it("같은 판의 준비만, 같은 사람은 한 번", () => {
    const a = checkOk(c, "m-1", 3);
    expect(a?.ok).toEqual([3]);
    expect(checkOk(a, "m-1", 3)).toBe(a);
    expect(checkOk(a, "other", 4)).toBe(a);
    expect(checkOk(a, "m-1", 5)?.answered).toBe(true);
    expect(checkOk(null, "m-1", 5)).toBeNull();
  });
});

describe("12/4 입구에 갇힘 막기", () => {
  it("단계 마감이 한참 지난 상태는 지난 것으로 본다 (놓친 arState)", () => {
    const s = S({ end: 10_000 });
    expect(arenaStale(s, 10_000 + ARENA_STALE_MS - 1)).toBe(false);
    expect(arenaStale(s, 10_000 + ARENA_STALE_MS + 1)).toBe(true);
    expect(arenaStale(null, 1e12)).toBe(false);
  });
  it("옮겨진 자리가 막혀 있으면 가까운 빈 곳으로, 울타리 안팎은 바꾸지 않는다", () => {
    const blocked = (x: number, y: number) => !(Math.abs(x - 524) < 6 && Math.abs(y - 806) < 6);
    expect(freeSpotNear(600, 700, blocked)).toEqual({ x: 600, y: 700 });
    const p = freeSpotNear(524, 806, blocked);
    expect(blocked(p.x, p.y)).toBe(true);
    expect(Math.hypot(p.x - 524, p.y - 806)).toBeLessThanOrEqual(12);
    expect(p.y < ARENA_FENCE.y0).toBe(true);
    // 입구 바로 밖에서 막혀도 울타리 안으로는 밀지 않는다
    const out = freeSpotNear(524, ARENA_FENCE.y0 - 1, (x, y) => y < ARENA_FENCE.y0 - 8 || y > ARENA_FENCE.y0);
    expect(out.y < ARENA_FENCE.y0).toBe(true);
  });
});
