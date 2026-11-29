import { nanoid } from "nanoid";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerWhere } from "@tomb/protocol";
import { activeNodes } from "./rules";

// 11/29 보안: 직접 낚시(던지기)·채집(시작)은 그 자리가 있는 맵에 접속해 있을 때만 (API만 부르는 스크립트 막기).
// 실시간 서버 위치(whereOf)는 가짜로 준다: cached = 10초 기억한 값, fresh = 새로 물은 값

const where = vi.hoisted(() => ({ cached: null as Record<string, PeerWhere> | null, fresh: null as Record<string, PeerWhere> | null, calls: [] as boolean[] }));
vi.mock("../ban", async (orig) => ({
  ...(await orig<typeof import("../ban")>()),
  whereOf: vi.fn(async (_ids: string[], fresh = false) => {
    where.calls.push(fresh);
    return fresh ? where.fresh : where.cached;
  }),
}));
vi.mock("./sunken", async (orig) => ({ ...(await orig<typeof import("./sunken")>()), SUNKEN_CHANCE: 0 }));

const { castLine, startGather, NOT_IN_GAME_MSG } = await import("./service");

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
beforeEach(() => {
  where.cached = null;
  where.fresh = null;
  where.calls = [];
});
afterEach(() => vi.restoreAllMocks());

const T0 = Date.UTC(2026, 10, 12, 3, 0); // KST 12:00
const PIER = "f_1172_932"; // 마을 호수 잔교 끝
const acct = () => `t-pres-${nanoid(8)}`;
const at = (map?: "camp" | "sea"): PeerWhere => ({ ch: 1, sid: 1, x: 1172, y: 940, ...(map ? { map } : {}) });
const both = (w: Record<string, PeerWhere> | null) => {
  where.cached = w;
  where.fresh = w;
};
const villageNode = (a: string) => activeNodes(a, T0, new Set()).find((n) => !n.map && n.kind !== "bug")!;

describe("직접 낚시·채집은 접속해 그 맵에 있을 때만", () => {
  it("접속하지 않은 계정(스크립트)은 던지기·채집 시작 모두 409 NOT_IN_GAME", async () => {
    const a = acct();
    both({});
    await expect(castLine(a, PIER, T0)).rejects.toMatchObject({ status: 409, code: "NOT_IN_GAME", message: NOT_IN_GAME_MSG });
    await expect(startGather(a, villageNode(a).id, T0)).rejects.toMatchObject({ status: 409, code: "NOT_IN_GAME" });
  });

  it("다른 맵에 있으면 409 (마을 자리를 바닷가에서)", async () => {
    const a = acct();
    both({ [a]: at("sea") });
    await expect(castLine(a, PIER, T0)).rejects.toMatchObject({ code: "NOT_IN_GAME" });
    await expect(startGather(a, villageNode(a).id, T0)).rejects.toMatchObject({ code: "NOT_IN_GAME" });
  });

  it("그 맵에 있으면 평소처럼 (기억한 위치로 바로 — 새로 묻지 않는다)", async () => {
    const a = acct();
    both({ [a]: at() });
    const c = await castLine(a, PIER, T0);
    expect(c.ticket).toBeTruthy();
    const g = await startGather(a, villageNode(a).id, T0 + 1000);
    expect(g.ticket).toBeTruthy();
    expect(where.calls).toEqual([false, false]);
  });

  it("기억한 위치가 늦으면(방금 버스로 옴) 새로 한 번 더 묻고 맞으면 통과", async () => {
    const a = acct();
    where.cached = { [a]: at("camp") };
    where.fresh = { [a]: at() };
    expect((await castLine(a, PIER, T0)).ticket).toBeTruthy();
    expect(where.calls).toEqual([false, true]);
  });

  it("실시간 서버에 닿지 못하면 막지 않는다 (계정마다 한 시간에 로그 한 번)", async () => {
    const a = acct();
    both(null);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await castLine(a, PIER, T0)).ticket).toBeTruthy();
    expect((await castLine(a, PIER, T0 + 60_000)).ticket).toBeTruthy();
    const mine = () => warn.mock.calls.filter((c) => String(c[0]).includes(a.slice(0, 8))).length;
    expect(mine()).toBe(1);
    expect((await castLine(a, PIER, T0 + 3_600_000)).ticket).toBeTruthy();
    expect(mine()).toBe(2);
  });
});
