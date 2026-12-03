import type { ArenaStateView } from "@tomb/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bridge } from "../bridge";
import { arenaClient, arenaTravelBlocked, ARENA_TRAVEL_MSG, isArenaMsg, type ArenaNetInfo } from "./ArenaClient";

// 12/3 눈싸움 배틀존 소식 보관소: 서버 시각을 화면 시각으로 옮기고, 준비 확인·경기·결과를 bridge로 알린다

const NET = (sid: number, skew = 5_000): ArenaNetInfo => ({ serverNow: () => Date.now() + skew, mySid: sid });
const S = (ph: ArenaStateView["ph"], id = "1-abc-def"): ArenaStateView => ({
  id,
  mode: "1v1",
  stake: 300,
  ph,
  rd: 1,
  sc: [0, 0],
  end: 0,
  p: [
    { sid: 1, name: "가", tm: 0, hp: 100 },
    { sid: 2, name: "나", tm: 1, hp: 100 },
  ],
  w: [3, 3, 3, 3, 3, 3],
  wr: [0, 0, 0, 0, 0, 0],
});

afterEach(() => {
  arenaClient.receive({ t: "arState", s: null }, NET(1));
  bridge.emit("arena:result", null);
});

describe("배틀존 소식 보관소", () => {
  it("ar로 시작하는 서버 소식만 받는다", () => {
    expect(isArenaMsg({ t: "arBall" })).toBe(true);
    expect(isArenaMsg({ t: "away" })).toBe(false);
    expect(isArenaMsg({ t: "arJoin" })).toBe(false);
  });

  it("준비 확인: 끝 시각을 화면 시계로, 준비한 사람을 모으고, 경기가 시작되면 닫는다", () => {
    const now = Date.now();
    arenaClient.receive({ t: "arCheck", id: "1-abc-def", mode: "1v1", stake: 300, until: now + 5_000 + 15_000, who: [{ sid: 1, name: "가", tm: 0 }, { sid: 2, name: "나", tm: 1 }] }, NET(1));
    const c = bridge.last("arena:check");
    expect(c?.id).toBe("1-abc-def");
    expect(Math.abs((c?.until ?? 0) - (now + 15_000))).toBeLessThan(50);
    arenaClient.receive({ t: "arCheckOk", id: "1-abc-def", sid: 2 }, NET(1));
    expect(bridge.last("arena:check")?.ok).toEqual([2]);
    arenaClient.receive({ t: "arState", s: S("count") }, NET(1));
    expect(bridge.last("arena:check")).toBeNull();
    expect(bridge.last("arena:state")?.s?.ph).toBe("count");
  });

  it("취소: 원인이 된 사람 이름·나 때문인지", () => {
    const seen = vi.fn();
    const off = bridge.on("arena:cancel", seen);
    arenaClient.receive({ t: "arCheck", id: "x-1-aaaa", mode: "1v1", stake: 0, until: Date.now(), who: [{ sid: 1, name: "가", tm: 0 }, { sid: 2, name: "나", tm: 1 }] }, NET(1));
    arenaClient.receive({ t: "arCancel", id: "x-1-aaaa", why: "decline", sid: 2 }, NET(1));
    expect(seen).toHaveBeenLastCalledWith({ why: "decline", name: "나" });
    expect(bridge.last("arena:check")).toBeNull();
    arenaClient.receive({ t: "arCancel", id: "x-1-aaaa", why: "timeout", sid: 1 }, NET(1));
    expect(seen).toHaveBeenLastCalledWith({ why: "timeout", mine: true });
    off();
  });

  it("결과 창은 선수에게만, 정산이 먼저 와도 합친다", () => {
    arenaClient.receive({ t: "arState", s: S("live", "m-111111") }, NET(1));
    arenaClient.receive({ t: "arPaid", id: "m-111111", pay: { p: 30, s: 540 } }, NET(1));
    arenaClient.receive({ t: "arEnd", id: "m-111111", win: 0, sc: [2, 0], why: "win" }, NET(1));
    expect(bridge.last("arena:result")).toMatchObject({ id: "m-111111", tm: 0, stake: 300, pay: { p: 30, s: 540 } });
    // 구경꾼(sid 9)에게는 결과 창이 없다
    bridge.emit("arena:result", null);
    arenaClient.receive({ t: "arState", s: S("live", "m-222222") }, NET(9));
    arenaClient.receive({ t: "arEnd", id: "m-222222", win: 1, sc: [0, 2], why: "win" }, NET(9));
    expect(bridge.last("arena:result")).toBeNull();
  });

  it("눈덩이·맞음·옮김은 장면에 그대로 흘린다", () => {
    const fn = vi.fn();
    const off = arenaClient.on(fn);
    arenaClient.receive({ t: "arBall", n: 1, sid: 2, x: 10, y: 20, a: 90, at: 1 }, NET(1));
    arenaClient.receive({ t: "arPos", x: 384, y: 900 }, NET(1));
    arenaClient.receive({ t: "arDeny", why: "far" }, NET(1));
    expect(fn.mock.calls.map((c) => c[0].t)).toEqual(["arBall", "arPos"]);
    off();
  });
  it("12/4 새로 접속하면 지난 경기·준비 확인을 지운다 (다른 채널·끝난 경기 상태로 선수 행세하지 않게)", () => {
    arenaClient.receive({ t: "arState", s: S("live") }, NET(1));
    const seen: unknown[] = [];
    const off = arenaClient.on((m) => seen.push(m));
    arenaClient.reset();
    off();
    expect(arenaClient.state).toBeNull();
    expect(bridge.last("arena:state")?.s).toBeNull();
    expect(seen).toEqual([{ t: "arState", s: null }]);
  });
  it("12/4 이동 막기: 준비 확인 「준비」부터 경기 끝 화면까지 선수만 (구경꾼·지난 상태는 아님)", () => {
    const toasts: string[] = [];
    const off = bridge.on("toast", ({ message }) => toasts.push(message));
    const now = Date.now();
    arenaClient.receive({ t: "arCheck", id: "1-abc-def", mode: "1v1", stake: 0, until: now + 20_000, who: [{ sid: 1, name: "가", tm: 0 }, { sid: 2, name: "나", tm: 1 }] }, NET(1));
    expect(arenaClient.travelLocked()).toBe(false);
    arenaClient.answered("1-abc-def", true);
    expect(arenaClient.travelLocked()).toBe(true);
    expect(arenaTravelBlocked()).toBe(true);
    expect(toasts).toEqual([ARENA_TRAVEL_MSG]);
    arenaClient.receive({ t: "arState", s: { ...S("live"), end: now + 5_000 + 60_000 } }, NET(1));
    expect(arenaClient.travelLocked()).toBe(true);
    arenaClient.receive({ t: "arState", s: { ...S("end"), end: now + 5_000 + 3_000 } }, NET(1));
    expect(arenaClient.travelLocked()).toBe(true);
    // 구경꾼
    arenaClient.receive({ t: "arState", s: { ...S("live"), end: now + 5_000 + 60_000 } }, NET(9));
    expect(arenaClient.travelLocked()).toBe(false);
    // 마감이 한참 지난 상태 (놓친 arState)
    arenaClient.receive({ t: "arState", s: { ...S("live"), end: now - 60_000 } }, NET(1));
    expect(arenaClient.travelLocked()).toBe(false);
    arenaClient.receive({ t: "arState", s: null }, NET(1));
    expect(arenaClient.travelLocked()).toBe(false);
    expect(arenaTravelBlocked()).toBe(false);
    off();
  });
});
