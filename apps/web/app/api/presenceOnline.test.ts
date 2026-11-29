import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerWhere } from "@tomb/protocol";
import type { PresenceResponse } from "@/lib/types";
import { PRESENCE_HIDDEN_INTERVAL_MS } from "@/lib/types";
import { PRESENCE_TICK_MS } from "@/lib/store/types";

// 11/29 머무르기 포인트는 실시간 서버에 연결된 계정만 (lib/presenceOnline). 실시간 서버 위치(whereOf)는 가짜로 준다:
// cached = 실시간 서버가 기억한 값, fresh = 새로 물은 값, null = 닿지 못함

const where = vi.hoisted(() => ({ cached: null as Record<string, PeerWhere> | null, fresh: null as Record<string, PeerWhere> | null, calls: 0 }));
vi.mock("@/lib/ban", async (orig) => ({
  ...(await orig<typeof import("@/lib/ban")>()),
  whereOf: vi.fn(async (_ids: string[], fresh = false) => {
    where.calls++;
    return fresh ? where.fresh : where.cached;
  }),
}));

const presence = await import("./me/presence/route");
const session = await import("./session/route");
const { resetPresenceOnline, PRESENCE_ONLINE_CACHE_MS } = await import("@/lib/presenceOnline");

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
beforeEach(() => {
  where.cached = null;
  where.fresh = null;
  where.calls = 0;
  resetPresenceOnline();
});
afterEach(() => vi.restoreAllMocks());

let ipSeq = 0;
async function visitor() {
  const ip = `10.93.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "x-forwarded-for": ip } }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const { visitorId } = (await res.json()) as { visitorId: string };
  const tick = async (t: number, sid = "sidONLINE01") => {
    vi.spyOn(Date, "now").mockReturnValue(t);
    const r = await presence.POST(new NextRequest(`http://localhost/api/me/presence?lite=1&sid=${sid}`, { method: "POST", headers: { cookie, "x-forwarded-for": ip } }));
    expect(r.status).toBe(200);
    return (await r.json()) as PresenceResponse;
  };
  return { visitorId, tick };
}
const at: PeerWhere = { ch: 1, sid: 1, x: 100, y: 100 };
const T0 = Date.UTC(2026, 10, 29, 3, 0); // KST 12:00

describe("머무르기: 실시간 서버 연결 확인", () => {
  it("연결돼 있으면 적립된다", async () => {
    const v = await visitor();
    where.cached = { [v.visitorId]: at };
    const r = await v.tick(T0);
    expect(r.earned).toBeGreaterThan(0);
    expect(r.tick?.stayMinutes).toBe(10);
  });

  it("연결이 없으면 earned 0이고 오늘 머문 시간도 늘지 않는다 (새로 한 번 더 묻는다)", async () => {
    const v = await visitor();
    where.cached = {};
    where.fresh = {};
    expect(await v.tick(T0)).toEqual({ earned: 0 });
    expect(where.calls).toBe(2);
    // 1분 안의 다음 요청은 기억한 값으로 (실시간 서버를 또 부르지 않는다)
    expect(await v.tick(T0 + PRESENCE_TICK_MS / 20)).toEqual({ earned: 0 });
    expect(where.calls).toBe(2);
    // 연결한 뒤 (기억이 지난 다음): 처음 받는 기록이라 10분만
    where.cached = { [v.visitorId]: at };
    const r = await v.tick(T0 + PRESENCE_TICK_MS);
    expect(r.earned).toBeGreaterThan(0);
    expect(r.tick?.stayMinutes).toBe(10);
  });

  it("방금 들어와 기억한 값에 없으면 새로 물어서 센다", async () => {
    const v = await visitor();
    where.cached = {};
    where.fresh = { [v.visitorId]: at };
    expect((await v.tick(T0)).earned).toBeGreaterThan(0);
  });

  it("실시간 서버에 닿지 못하면 막지 않고 세고, 로그는 한 시간에 한 번", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const a = await visitor();
    const b = await visitor();
    expect((await a.tick(T0)).earned).toBeGreaterThan(0);
    expect((await b.tick(T0 + 1000)).earned).toBeGreaterThan(0);
    expect((await a.tick(T0 + PRESENCE_ONLINE_CACHE_MS + PRESENCE_TICK_MS)).earned).toBeGreaterThan(0);
    expect(warn.mock.calls.filter(([m]) => String(m).startsWith("[presence]"))).toHaveLength(1);
  });

  it("숨긴 탭(30분에 한 번)도 연결돼 있으면 흐른 만큼 몰아서 센다", async () => {
    const v = await visitor();
    where.cached = { [v.visitorId]: at };
    expect((await v.tick(T0)).tick?.stayMinutes).toBe(10);
    const r = await v.tick(T0 + PRESENCE_HIDDEN_INTERVAL_MS);
    expect(r.tick?.stayMinutes).toBe(40);
  });

  it("숨긴 탭이라도 연결이 끊겼으면 세지 않는다", async () => {
    const v = await visitor();
    where.cached = { [v.visitorId]: at };
    expect((await v.tick(T0)).tick?.stayMinutes).toBe(10);
    where.cached = {};
    where.fresh = {};
    expect(await v.tick(T0 + PRESENCE_HIDDEN_INTERVAL_MS)).toEqual({ earned: 0 });
  });
});
