import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiRequestError } from "./api";

const rep = vi.hoisted(() => ({ leaving: false, quietSince: false, reports: [] as string[] }));
vi.mock("./hooks/errorReporting", () => ({
  netQuiet: () => rep.leaving,
  netQuietSince: () => rep.leaving || rep.quietSince,
  reportClientError: (_kind: string, e: Error) => void rep.reports.push(e.message),
}));

type Reply = { status: number; body: unknown };
function stubFetch(replies: Record<string, Reply>) {
  const calls: { key: string; headers: Record<string, string>; body?: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const key = `${init?.method ?? "GET"} ${url}`;
      calls.push({
        key,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      });
      const reply = replies[key];
      if (!reply) throw new Error(`예상하지 못한 요청: ${key}`);
      return new Response(JSON.stringify(reply.body), { status: reply.status });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("서버의 한국어 에러 메시지를 그대로 던진다", async () => {
    stubFetch({
      "POST /api/shop/buy": { status: 409, body: { error: { code: "NOT_ENOUGH", message: "포인트가 모자라요." } } },
    });
    const err = await api.buy("fw_small").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect((err as InstanceType<typeof ApiRequestError>).message).toBe("포인트가 모자라요.");
  });

  it("관리 토큰이 있을 때만 x-owner-token을 보낸다 (계정 묘비는 토큰 없이)", async () => {
    const calls = stubFetch({ "DELETE /api/graves/g1": { status: 200, body: { ok: true } } });
    await api.deleteGrave("g1", null);
    await api.deleteGrave("g1", "tok");
    expect(calls[0].headers["x-owner-token"]).toBeUndefined();
    expect(calls[1].headers["x-owner-token"]).toBe("tok");
  });

  it("아이템 사용은 묘비 꾸미기일 때만 graveId를 붙인다", async () => {
    const me = { points: 0 };
    const calls = stubFetch({ "POST /api/shop/use": { status: 200, body: { me } } });
    await api.spendItem("fw_small");
    await api.spendItem("decor_candles", "g1");
    expect(calls.map((c) => c.body)).toEqual([{ itemId: "fw_small" }, { itemId: "decor_candles", graveId: "g1" }]);
  });
});

describe("연결 실패 기록 (11/27)", () => {
  const failFetch = () => vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Load failed"))));
  afterEach(() => {
    rep.leaving = false;
    rep.quietSince = false;
    rep.reports.length = 0;
  });
  it("평소에는 남긴다", async () => {
    failFetch();
    await expect(api.listGraves(1)).rejects.toBeInstanceOf(ApiRequestError);
    expect(rep.reports).toEqual(["GET /api/graves → 연결 실패"]);
  });
  it("새로고침·닫는 중, 탭이 뒤에 있거나 막 깬 직후에 끊긴 요청은 남기지 않는다", async () => {
    failFetch();
    rep.leaving = true;
    await expect(api.listGraves(1)).rejects.toBeInstanceOf(ApiRequestError);
    expect(rep.reports).toEqual([]);
  });
  it("기기가 오프라인이면 남기지 않는다", async () => {
    failFetch();
    vi.stubGlobal("navigator", { onLine: false });
    await expect(api.listGraves(1)).rejects.toBeInstanceOf(ApiRequestError);
    expect(rep.reports).toEqual([]);
  });
});

describe("연결 실패 다시 시도 (12/17)", () => {
  afterEach(() => {
    rep.leaving = false;
    rep.quietSince = false;
    rep.reports.length = 0;
    vi.useRealTimers();
  });
  const flaky = (failures: number) => {
    let n = 0;
    const fn = vi.fn(async () => {
      if (n++ < failures) throw new TypeError("Failed to fetch");
      return new Response(JSON.stringify({ ok: 1 }), { status: 200 });
    });
    vi.stubGlobal("fetch", fn);
    return fn;
  };

  it("GET은 잠깐 끊겨도 다시 시도해 성공하고 아무것도 남기지 않는다", async () => {
    vi.useFakeTimers();
    const fn = flaky(2);
    const p = api.me();
    await vi.runAllTimersAsync();
    await expect(p).resolves.toEqual({ ok: 1 });
    expect(fn).toHaveBeenCalledTimes(3);
    expect(rep.reports).toEqual([]);
  });

  it("다시 시도는 2번까지 — 끝내 실패하면 한 번만 남긴다", async () => {
    vi.useFakeTimers();
    const fn = flaky(99);
    const p = api.me().catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await p).toBeInstanceOf(ApiRequestError);
    expect(fn).toHaveBeenCalledTimes(3);
    expect(rep.reports).toEqual(["GET /api/me → 연결 실패"]);
  });

  it("POST 등 쓰기는 다시 시도하지 않는다", async () => {
    const fn = flaky(1);
    await expect(api.buy("fw_small")).rejects.toBeInstanceOf(ApiRequestError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("요청 뒤에 탭이 뒤로 갔다 왔으면(숨김·오프라인이 끼었으면) 남기지 않는다", async () => {
    vi.useFakeTimers();
    flaky(99);
    rep.quietSince = true;
    const p = api.me().catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await p).toBeInstanceOf(ApiRequestError);
    expect(rep.reports).toEqual([]);
  });

  it("숨김·떠나는 중이면 다시 시도하지 않는다", async () => {
    const fn = flaky(99);
    rep.leaving = true;
    await expect(api.me()).rejects.toBeInstanceOf(ApiRequestError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("끊어 달라고 한 요청(AbortError)은 그대로 던지고 남기지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new DOMException("aborted", "AbortError"))));
    await expect(api.listGraves(1, new AbortController().signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(rep.reports).toEqual([]);
  });

  it("서버 5xx는 다시 시도 없이 지금처럼 남긴다", async () => {
    const fn = vi.fn(async () => new Response(JSON.stringify({ error: { code: "BOOM", message: "x" } }), { status: 500 }));
    vi.stubGlobal("fetch", fn);
    await expect(api.me()).rejects.toBeInstanceOf(ApiRequestError);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(rep.reports).toEqual(["GET /api/me → 500 BOOM"]);
  });
});
