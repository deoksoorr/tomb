import { ARENA_FENCE, ARENA_FIELD, ARENA_GATE, ARENA_PILES, ARENA_THROW_CD_MS, type ArenaStateView } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { aliveEnemies, arenaActive, arenaThrowing, canThrow, checkOk, clampFighter, clockText, fighterOf, keepOut, keepOutHint, mayEnterArena, nearArena, phaseLeft, pileNear, teamOf, type ArenaCheckView } from "./ArenaClientModel";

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
    { sid: 1, name: "가", tm: 0, hp: 100, am: 3 },
    { sid: 2, name: "나", tm: 1, hp: 60, am: 0 },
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
        { sid: 1, name: "a", tm: 0, hp: 100, am: 3 },
        { sid: 2, name: "b", tm: 1, hp: 0, am: 3, out: 1 },
        { sid: 3, name: "c", tm: 1, hp: 40, am: 3 },
      ],
    });
    expect(aliveEnemies(s, 0).map((p) => p.sid)).toEqual([3]);
  });
});

describe("던지기 가능", () => {
  const me = { sid: 1, name: "가", tm: 0 as const, hp: 100, am: 3 };
  it("경기 중·쿨타임 끝·눈덩이 있음이면 ok", () => {
    expect(canThrow(S(), me, -Infinity, 1000)).toBe("ok");
  });
  it("쿨타임 · 눈덩이 없음 · 경기 아님 · 나가 있음", () => {
    expect(canThrow(S(), me, 1000, 1000 + ARENA_THROW_CD_MS - 1)).toBe("cool");
    expect(canThrow(S(), me, 1000, 1000 + ARENA_THROW_CD_MS)).toBe("ok");
    expect(canThrow(S(), { ...me, am: 0 }, -Infinity, 0)).toBe("empty");
    expect(canThrow(S({ ph: "count" }), me, -Infinity, 0)).toBe("wait");
    expect(canThrow(S(), { ...me, hp: 0, out: 1 }, -Infinity, 0)).toBe("wait");
    expect(canThrow(S(), null, -Infinity, 0)).toBe("wait");
  });
});

describe("자리", () => {
  it("눈 더미 가까이 (퍼 담기 거리)", () => {
    const p = ARENA_PILES[4];
    expect(pileNear(p.x + 10, p.y)).toBe(4);
    expect(pileNear(p.x + 40, p.y)).toBe(-1);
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
