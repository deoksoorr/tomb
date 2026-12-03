import { INTERNAL_SIG_HEADER, verifyInternal, type ArenaResultBody, type ArenaStartBody } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ARENA_RESULT_RETRY_MS, ARENA_WEB_PATH, arenaResultWeb, arenaStartWeb } from "./arenaWeb";

// 12/3 배틀존 → 웹 /api/internal/arena: 서명·시작 실패 처리·결과 다시 보내기

const env = { JOIN_SECRET: "s3cret", ALLOWED_ORIGINS: "http://localhost:3125,http://127.0.0.1:3125" };
const start: ArenaStartBody = { id: "1-abc-zzzz", mode: "1v1", ch: 1, stake: 0, teams: [["a"], ["b"]], names: [["A"], ["B"]] };
const result: ArenaResultBody = { ...start, win: 0, sc: [2, 0], why: "win", rounds: [], at: 1, end: 2 };

function fakeFetch(replies: (Response | Error)[]) {
  const calls: { url: string; body: string; sig: string }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body), sig: (init.headers as Record<string, string>)[INTERNAL_SIG_HEADER] });
    const r = replies.shift() ?? new Error("no more");
    if (r instanceof Error) throw r;
    return r;
  }) as unknown as typeof fetch;
  return { f, calls };
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

describe("arenaWeb", () => {
  it("signs arenaStart to the first allowed origin", async () => {
    const { f, calls } = fakeFetch([json({ ok: true })]);
    expect(await arenaStartWeb(env, start, f)).toEqual({ ok: true });
    expect(calls[0].url).toBe("http://localhost:3125" + ARENA_WEB_PATH);
    const v = await verifyInternal(env.JOIN_SECRET, calls[0].body, calls[0].sig);
    expect(v).toMatchObject({ op: "arenaStart", id: start.id, teams: [["a"], ["b"]] });
  });

  it("start: refusal passes through; failure cancels only with stake", async () => {
    expect(await arenaStartWeb(env, { ...start, stake: 100 }, fakeFetch([json({ ok: false, why: "stakePoints", who: "b" })]).f)).toEqual({ ok: false, why: "stakePoints", who: "b" });
    expect(await arenaStartWeb(env, { ...start, stake: 100 }, fakeFetch([json({}, 500)]).f)).toEqual({ ok: false, why: "web" });
    expect(await arenaStartWeb(env, { ...start, stake: 100 }, fakeFetch([new Error("net")]).f)).toEqual({ ok: false, why: "web" });
    expect(await arenaStartWeb(env, start, fakeFetch([new Error("net")]).f)).toEqual({ ok: true });
    expect(await arenaStartWeb({ JOIN_SECRET: "", ALLOWED_ORIGINS: "" }, { ...start, stake: 100 })).toEqual({ ok: false, why: "web" });
  });

  it("result: retries network/5xx at 0s/5s/30s, stops on 4xx", async () => {
    const waits: number[] = [];
    const sleep = async (ms: number) => void waits.push(ms);
    const ok = fakeFetch([new Error("net"), json({}, 502), json({ ok: true, pay: { a: { p: 30, s: 0 } } })]);
    expect(await arenaResultWeb(env, result, ok.f, sleep)).toEqual({ reply: { ok: true, pay: { a: { p: 30, s: 0 } } }, done: true });
    expect(waits).toEqual(ARENA_RESULT_RETRY_MS.filter((x) => x > 0));
    expect(ok.calls).toHaveLength(3);
    const bad = fakeFetch([json({}, 401)]);
    expect(await arenaResultWeb(env, result, bad.f, sleep)).toEqual({ reply: null, done: true });
    expect(bad.calls).toHaveLength(1);
    const down = fakeFetch([new Error("a"), new Error("b"), new Error("c")]);
    expect(await arenaResultWeb(env, result, down.f, sleep)).toEqual({ reply: null, done: false });
    expect(down.calls).toHaveLength(3);
  });
});
