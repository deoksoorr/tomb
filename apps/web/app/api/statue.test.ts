import { verifyInternal } from "@tomb/protocol";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { castLine } from "@/lib/forage/service";
import { BLESS_COOL_MS, BLESS_MS, blessLine, compareStatue, crownLine } from "@/lib/statue/rules";
import { blessFx, blessNow, blessTExp, donate, forgetBlessMemo, rankedTop, statueBoard, statueMe } from "@/lib/statue/service";
import { MemoryStatueStore } from "@/lib/statue/store";
import { dayStartMs } from "@/lib/gameDay";
import { getAccounts, getMegaphone } from "@/lib/store";
import { PRESENCE_MIN_GAP_MS } from "@/lib/store/types";
import type { PresenceResponse } from "@/lib/types";
import * as presence from "./me/presence/route";
import * as session from "./session/route";
import * as donateRoute from "./statue/donate/route";
import * as meRoute from "./statue/me/route";

// 12/7 기부 동상: 누적 점수(12/16 — 줄지 않음)·동점 순서·동시 기부·포인트 부족·운영자·1위 교체(즉위 확성기)·축복 쿨타임·축복 효과(서버 적용)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => vi.restoreAllMocks());

const DAY = 86_400_000;
const T0 = dayStartMs("20261207") + 3_600_000; // 12/7 새벽 6시
const realNow = Date.now.bind(Date);

let seq = 0;
async function acct(name: string, points: number): Promise<string> {
  const id = `st-${name}-${++seq}`;
  const a = getAccounts();
  await a.enter(id, { name: `${name}${seq}`, color: "#e8d9b0", body: "hood" }, realNow());
  if (points > 0) await a.refund(id, points, "admin:시험", realNow());
  return id;
}
const pointsOf = async (id: string) => (await getAccounts().get(id, "20261207", realNow())).points;
const fresh = () => ({ store: new MemoryStatueStore(), staffId: null as string | null, isBanned: async () => false });

/** 실시간 서버 /internal/statue 알림을 받아 둔다 */
function catchRelay(): { op: string; v?: number; bless?: boolean }[] {
  const calls: { op: string; v?: number; bless?: boolean }[] = [];
  const real = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (!url.includes("/internal/")) return real(input, init);
    const r = await verifyInternal("dev-join-secret-change-me", String(init?.body ?? ""), new Headers(init?.headers).get("X-Tomb-Internal"));
    if (r?.op === "statue") calls.push({ op: r.op, v: r.v, bless: r.bless });
    // 알림(say·statue)만 받고, 위치·접속 명단 묻기는 닿지 못한 것처럼 (기능은 막지 않고 넘어간다)
    return r?.op === "say" || r?.op === "statue" ? Response.json({ sent: 1 }) : new Response("not found", { status: 404 });
  });
  return calls;
}

describe("점수: 누적 기부 금액 (12/16 — 날이 지나도 줄지 않는다)", () => {
  it("며칠이 지나도 점수는 그대로, 더 기부하면 더해진다", async () => {
    const o = fresh();
    const a = await acct("가", 5000);
    await donate(a, 1000, T0, o);
    expect((await statueMe(a, T0 + DAY, o)).score).toBe(1000);
    expect((await statueMe(a, T0 + 30 * DAY, o)).score).toBe(1000);
    await donate(a, 500, T0 + 30 * DAY, o);
    const me = await statueMe(a, T0 + 60 * DAY, o);
    expect(me).toMatchObject({ score: 1500, burn: 1500 }); // 순위 점수 = 평생 소각량
    expect((await statueBoard(T0 + 60 * DAY, o)).top[0]).toMatchObject({ rank: 1, score: 1500 });
  });
  it("옛날에 많이 낸 사람이 최근에 적게 낸 사람보다 위 (누적 순)", async () => {
    const o = fresh();
    const [a, b] = [await acct("옛", 5000), await acct("새", 5000)];
    await donate(a, 2000, T0, o);
    await donate(b, 1500, T0 + 20 * DAY, o);
    expect((await rankedTop(o)).map((r) => [r.accountId, r.score])).toEqual([
      [a, 2000],
      [b, 1500],
    ]);
  });
  it("동점이면 먼저 그 점수에 도달한 사람이 위 · 그다음 계정 id", () => {
    const a = { accountId: "z", score: 1000, at: T0 };
    const b = { accountId: "a", score: 1000, at: T0 + DAY };
    expect([b, a].sort(compareStatue).map((r) => r.accountId)).toEqual(["z", "a"]);
    const c = { accountId: "c", score: 1001, at: T0 + 2 * DAY };
    expect([a, c].sort(compareStatue)[0].accountId).toBe("c");
    const d = { accountId: "b", score: 1000, at: T0 };
    expect([a, d].sort(compareStatue).map((r) => r.accountId)).toEqual(["b", "z"]);
  });
  it("서버 순위도 같은 순서 (동점 → 먼저 도달)", async () => {
    const o = fresh();
    const [a, b] = [await acct("가", 5000), await acct("나", 5000)];
    await donate(b, 400, T0, o);
    await donate(a, 1000, T0 + 1000, o);
    await donate(b, 600, T0 + DAY, o); // 1,000에 나중에 도달
    expect((await rankedTop(o)).map((r) => r.accountId)).toEqual([a, b]);
    const board = await statueBoard(T0 + DAY, o);
    expect(board.top.map((s) => [s.rank, s.score])).toEqual([
      [1, 1000],
      [2, 1000],
    ]);
  });
  it("옛 기부(평생 소각량만 있던 기록)도 처음 읽을 때 순위 점수로 맞춰진다", async () => {
    const o = fresh();
    const [a, b] = [await acct("옛1", 5000), await acct("옛2", 5000)];
    await o.store.addLifetime(a, 3000); // 12/16 전 기부 = statue:given만
    await o.store.addLifetime(b, 700);
    expect((await rankedTop(o)).map((r) => [r.accountId, r.score])).toEqual([
      [a, 3000],
      [b, 700],
    ]);
    await donate(b, 1000, T0, o);
    expect((await statueMe(b, T0, o)).score).toBe(1700);
  });
});

describe("기부", () => {
  it("1P부터 아무 금액 · 0·소수는 거절 · 포인트 부족 · 차감 후 남은 포인트 · 내 순위", async () => {
    const o = fresh();
    const a = await acct("다", 1000);
    await expect(donate(a, 1.5, T0, o)).rejects.toMatchObject({ status: 400 });
    await expect(donate(a, 0, T0, o)).rejects.toMatchObject({ status: 400 });
    await expect(donate(a, 1100, T0, o)).rejects.toMatchObject({ status: 409, code: "NOT_ENOUGH_POINTS" });
    expect(await pointsOf(a)).toBe(1000);
    const r = await donate(a, 699, T0, o);
    expect(r.points).toBe(301);
    expect(await pointsOf(a)).toBe(301);
    expect(r.me).toMatchObject({ rank: 1, score: 699, king: true });
  });
  it("동시에 여러 번 눌러도 잔액보다 많이 빠지지 않는다 (차감은 원자적)", async () => {
    const o = fresh();
    const a = await acct("라", 1000);
    const rs = await Promise.allSettled(Array.from({ length: 6 }, () => donate(a, 300, T0, o)));
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(rs.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason.code === "NOT_ENOUGH_POINTS")).toBe(true);
    expect(await pointsOf(a)).toBe(100);
    expect((await statueMe(a, T0, o)).score).toBe(900);
  });
  it("운영자 계정은 기부할 수 없고 순위에도 없다 · 정지 계정은 읽을 때 빠진다", async () => {
    const o = fresh();
    const [s, b, c] = [await acct("운", 5000), await acct("마", 5000), await acct("바", 5000)];
    await expect(donate(s, 100, T0, { ...o, staffId: s })).rejects.toMatchObject({ status: 403 });
    await o.store.donate(s, 9999, T0); // 운영자로 지정되기 전 기록
    await donate(b, 200, T0, o);
    await donate(c, 100, T0, o);
    expect((await rankedTop({ ...o, staffId: s })).map((r) => r.accountId)).toEqual([b, c]);
    expect((await rankedTop({ ...o, staffId: s, isBanned: async (id) => id === b })).map((r) => r.accountId)).toEqual([c]);
    expect(await statueMe(s, T0, { ...o, staffId: s })).toMatchObject({ rank: null, staff: true, king: false });
  });
  it("라우트: 로그인 · 100P 단위 검사 · 내 순위", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ sent: 0 }));
    const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
    const cookie = res.headers.get("set-cookie")!.split(";")[0];
    const id = ((await res.json()) as { visitorId: string }).visitorId;
    await getAccounts().refund(id, 1000, "admin:시험", realNow());
    const post = (amount: number) =>
      donateRoute.POST(new NextRequest("http://localhost/api/statue/donate", { method: "POST", headers: { cookie, "x-forwarded-for": "10.77.0.1", "content-type": "application/json" }, body: JSON.stringify({ amount }) }));
    expect((await post(0)).status).toBe(400);
    expect((await post(5000)).status).toBe(409);
    expect((await post(500)).status).toBe(200);
    const me = await meRoute.GET(new NextRequest("http://localhost/api/statue/me", { headers: { cookie, "x-forwarded-for": "10.77.0.1" } }));
    expect(((await me.json()) as { score: number }).score).toBeGreaterThanOrEqual(500);
  });
});

describe("1위 교체", () => {
  it("1위가 바뀌는 순간에만 즉위 확성기 · 위 3자리가 바뀔 때만 모든 채널 알림(v)", async () => {
    const relay = catchRelay();
    const o = fresh();
    const [a, b, c] = [await acct("왕", 100_000), await acct("도전", 100_000), await acct("구경", 100_000)];
    const r1 = await donate(a, 1000, T0, o);
    expect(r1.crowned).toBe(true);
    expect(r1.v).not.toBeNull();
    const r2 = await donate(a, 100, T0, o);
    expect(r2.crowned).toBe(false);
    const r3 = await donate(b, 1000, T0, o);
    expect(r3.crowned).toBe(false); // 1,100 vs 1,000 — 아직 2위
    const r4 = await donate(b, 200, T0, o);
    expect(r4.crowned).toBe(true);
    const nameB = (await getAccounts().get(b, "20261207", realNow())).name!;
    const lines = (await getMegaphone().recent(100, T0 + 1000)).map((l) => l.text);
    expect(lines).toContain(crownLine(nameB));
    // 3위 밖으로 기부한 4번째 사람은 판을 바꾸지 않는다
    await donate(c, 100, T0, o);
    const d = await acct("넷째", 1000);
    const r5 = await donate(d, 100, T0, o);
    expect(r5.v).toBeNull();
    // 알림은 응답 뒤에 (runAfter) — 서명·검증이 끝날 때까지 기다린다
    await vi.waitFor(() => expect(relay.length).toBeGreaterThanOrEqual(3));
  });
});

describe("1위 축복", () => {
  beforeEach(() => forgetBlessMemo());
  it("1위만 · 접속한 사람만 받는다 · 쿨타임 4시간은 1위가 바뀌어도 이어진다", async () => {
    catchRelay();
    const o = fresh();
    const [k, on, off, k2] = [await acct("수령", 100_000), await acct("접속", 0), await acct("미접속", 0), await acct("새왕", 100_000)];
    await donate(k, 1000, T0, o);
    await expect(blessNow(on, "walk", T0, { ...o, online: async () => [on] })).rejects.toMatchObject({ status: 403 });
    const r = await blessNow(k, "harvest", T0, { ...o, online: async () => [on] });
    expect(r.bless).toMatchObject({ buff: "harvest", until: T0 + BLESS_MS, coolUntil: T0 + BLESS_COOL_MS });
    expect(r.given).toBe(2); // 접속한 사람 + 1위 자신
    const nameK = (await getAccounts().get(k, "20261207", realNow())).name!;
    expect((await getMegaphone().recent(100, T0 + 1000)).map((l) => l.text)).toContain(blessLine(nameK, "harvest"));
    // 받은 사람·안 받은 사람 (효과는 서버가 판정)
    expect((await statueMe(on, T0 + 60_000, o)).bless).toMatchObject({ buff: "harvest" });
    expect((await statueMe(off, T0 + 60_000, o)).bless).toBeNull();
    expect((await statueMe(on, T0 + BLESS_MS + 1, o)).bless).toBeNull();
    // 1위가 바뀌어도 쿨타임은 하나
    await donate(k2, 5000, T0 + 60_000, o);
    await expect(blessNow(k2, "walk", T0 + 3_600_000, { ...o, online: async () => [] })).rejects.toMatchObject({ status: 409, code: "BLESS_COOL" });
    expect((await statueMe(k2, T0 + 3_600_000, o)).coolUntil).toBe(T0 + BLESS_COOL_MS);
    const again = await blessNow(k2, "walk", T0 + BLESS_COOL_MS + 1, { ...o, online: async () => [] });
    expect(again.bless.buff).toBe("walk");
  });
  it("실시간 서버에 닿지 못하면 그 30분 동안 모두에게", async () => {
    const o = fresh();
    const k = await acct("수령2", 100_000);
    const x = await acct("아무나", 0);
    await donate(k, 1000, T0, o);
    const r = await blessNow(k, "feast", T0, { ...o, online: async () => null });
    expect(r.given).toBe(-1);
    expect((await statueMe(x, T0 + 1000, o)).bless).toMatchObject({ buff: "feast" });
  });
});

describe("축복 효과 (서버 적용 — 로컬 기본 저장소로)", () => {
  /** 기본 저장소(로컬 메모리)에 1위를 세우고 축복을 내린다. 받는 사람 = to */
  let kings = 0;
  async function blessReal(buff: "bite" | "harvest" | "star" | "feast", to: string[]) {
    catchRelay();
    const { statueStore } = await import("@/lib/statue/service");
    await statueStore().clearBless();
    forgetBlessMemo();
    // 앞 시험의 1위보다 많이 (같은 점수면 먼저 도달한 사람이 위라)
    const amount = 100_000 * ++kings;
    const k = await acct("진왕", amount);
    await donate(k, amount, realNow(), { staffId: null });
    await blessNow(k, buff, realNow(), { staffId: null, online: async () => to });
  }
  afterEach(async () => {
    const { statueStore } = await import("@/lib/statue/service");
    await statueStore().clearBless();
    forgetBlessMemo();
  });

  it("별빛: 초월 경험치 +10% (판 시작 때 걸려 있었으면 끝날 때 끝났어도) · 안 받은 사람은 그대로", async () => {
    const [on, off] = [await acct("사냥꾼", 0), await acct("딴사람", 0)];
    await blessReal("star", [on]);
    const now = realNow();
    expect(await blessTExp(on, 1000, now, now)).toBe(1100);
    expect(await blessTExp(off, 1000, now, now)).toBe(1000);
    expect(await blessTExp(on, 1000, now, now + BLESS_MS + 60_000)).toBe(1100); // 판 도중 끝남
    expect(await blessTExp(on, 1000, now + BLESS_MS + 1, now + BLESS_MS + 60_000)).toBe(1000); // 끝난 뒤 시작한 판
    expect(await blessFx(on, "gatherExtra", now)).toBe(0); // 다른 종류는 0
  });

  it("풍년: 손 채집 1개 더 +10%p", async () => {
    const on = await acct("채집", 0);
    await blessReal("harvest", [on]);
    expect(await blessFx(on, "gatherExtra", realNow())).toBe(0.1);
  });

  it("손맛: 입질 대기 −15% (같은 굴림이면 정확히 0.85배)", async () => {
    const SPOT = "f_1172_932";
    vi.spyOn(crypto, "getRandomValues").mockImplementation(((a: Uint32Array) => {
      a[0] = 2 ** 31;
      return a;
    }) as never);
    const [on, off] = [await acct("낚시꾼", 0), await acct("옆사람", 0)];
    await blessReal("bite", [on]);
    const t = realNow();
    const a = await castLine(on, SPOT, t);
    const b = await castLine(off, SPOT, t);
    expect(a.biteInMs).toBe(Math.round(b.biteInMs * 0.85));
  });

  it("잔치: 머무르기 포인트 +20% (10분 5P에 1P)", async () => {
    const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
    const cookie = res.headers.get("set-cookie")!.split(";")[0];
    const id = ((await res.json()) as { visitorId: string }).visitorId;
    await blessReal("feast", [id]);
    const tick = async () =>
      ((await (await presence.POST(new NextRequest("http://localhost/api/me/presence", { method: "POST", headers: { cookie, "x-forwarded-for": "10.78.0.1", "content-type": "application/json" }, body: "{}" }))).json()) as PresenceResponse).earned;
    expect(await tick()).toBe(6);
    vi.spyOn(Date, "now").mockReturnValue(realNow() + PRESENCE_MIN_GAP_MS + 1_000);
    expect(await tick()).toBe(6);
  });
});
