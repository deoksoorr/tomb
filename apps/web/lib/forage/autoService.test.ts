import { nanoid } from "nanoid";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as autoRoute from "@/app/api/forage/auto/route";
import * as session from "@/app/api/session/route";
import { kstDay, kstWeek } from "../store/accounts";
import { AUTO_FISH_EVERY_MS, autoCatchTimes, autoHit, beatAuto, newAutoSession, rollAutoCatch } from "./auto";
import { beatAutoFish } from "./autoSettle";
import { BAG_MAX } from "./catalog";
import { rollAutoSunken } from "./sunken";
import { getFishRank } from "./fishRank";
import { FISH_RANK_OPEN_AT, FISH_RANK_OPEN_WEEK } from "./fishRankRule";
import { castLine, startAutoFish, stopAutoFish, syncAutoFish } from "./service";
import { getForageStore } from "./store";
import type { AutoFishResponse } from "./types";

// 자동 낚시 서버 흐름 (로컬 메모리 저장소). 시각은 now 인자로 흐르게 한다.

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => vi.restoreAllMocks());

const MIN = 60_000;
const PIER = "f_1172_932"; // 호수 낚시 잔교 끝
const T0 = Date.UTC(2026, 10, 12, 3, 0); // KST 12:00
const acct = () => `t-auto-${nanoid(8)}`;

/** from부터 every마다 정산(보이는 탭)하며 until까지. 받은 것 모두 */
async function syncEvery(a: string, from: number, until: number, every: number) {
  const out: AutoFishResponse[] = [];
  for (let t = from + every; t <= until; t += every) out.push(await syncAutoFish(a, t));
  return out;
}
/** 받은 수 (물고기 + 아주 드물게 걸린 물에 빠진 꾸미기 — 둘 다 낚은 수 1) */
const caught = (r: AutoFishResponse) => r.items.length + r.gear.length;
const got = (rs: AutoFishResponse[]) => rs.reduce((n, r) => n + caught(r), 0);
/** 지금 켜져 있는 세션의 시드 */
const seedOf = async (a: string) => (JSON.parse((await getForageStore().autoGet(a))!) as { seed: number }).seed;
/** 11/19 from..to번 시도 중 걸린 수 (시드 + 번호로 결정적 — 서버와 같은 autoHit) */
const hitsIn = (seed: number, from: number, to: number) => {
  let n = 0;
  for (let k = from; k <= to; k++) if (autoHit(seed, k)) n++;
  return n;
};
const tries = (ms: number) => Math.floor(ms / AUTO_FISH_EVERY_MS);

describe("자동 낚시 정산", () => {
  it("켜고 30분 보이는 채 정산하면 30분어치, 다시 정산해도 더 안 나온다", async () => {
    const a = acct();
    const r0 = await startAutoFish(a, PIER, 3, T0);
    expect(r0.auto).toEqual(expect.objectContaining({ spot: PIER, water: "lake", today: 0 }));
    expect(r0.auto).not.toHaveProperty("cap");
    const seed = await seedOf(a);
    const rs = await syncEvery(a, T0, T0 + 30 * MIN, 1.5 * MIN);
    const n = hitsIn(seed, 1, tries(30 * MIN));
    // 11/19 시도마다 25% — 60번 올려 걸린 것만, 나머지는 놓침
    expect(got(rs)).toBe(n);
    expect(rs.reduce((x, r) => x + r.missed, 0)).toBe(tries(30 * MIN) - n);
    expect(n).toBeLessThan(tries(30 * MIN));
    expect(caught(await syncAutoFish(a, T0 + 30 * MIN))).toBe(0);
    const st = rs[rs.length - 1];
    expect(st.state.today).toEqual({ fish: n, gather: 0, auto: n, autoG: 0 });
    expect(st.auto?.today).toBe(n);
  });

  it("마리마다 그 시각 조건으로 시드 + 번호 굴림과 같은 결과 (결정적)", async () => {
    const a = acct();
    await startAutoFish(a, PIER, null, T0);
    const raw = await getForageStore().autoGet(a);
    const s0 = JSON.parse(raw!) as ReturnType<typeof newAutoSession>;
    const r = await syncAutoFish(a, T0 + 10 * MIN);
    const s = beatAuto(s0, T0 + 10 * MIN);
    // 걸린 번호만, 물에 빠진 꾸미기가 걸린 번호는 빼고 비교 (그 번호는 꾸미기로 나간다)
    const ks = autoCatchTimes(s, 1, tries(10 * MIN)).map((t, i) => ({ t, k: i + 1 }));
    const hit = ks.filter(({ k }) => autoHit(s0.seed, k));
    expect(caught(r)).toBe(hit.length);
    const fish = hit.filter(({ k }) => rollAutoSunken(s0.seed, k) === null).map(({ t, k }) => rollAutoCatch(s0.seed, k, "lake", t)!);
    expect(r.items.map((x) => [x.id, x.size])).toEqual(fish.map((x) => [x.id, x.size]));
  });

  it("숨은 탭: 머무르기 기록으로 접속을 이어 가고, 끊긴 시간은 빼고 돌아와서 받는다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    for (let t = T0 + 10 * MIN; t <= T0 + 20 * MIN; t += 10 * MIN) await beatAutoFish(a, t); // 20분 접속
    // 2시간 끊겼다가(머무르기 기록 없음) 돌아와 정산
    const back = T0 + 20 * MIN + 2 * 3_600_000;
    const r = await syncAutoFish(a, back);
    expect(caught(r)).toBe(hitsIn(seed, 1, tries(20 * MIN)));
    expect(r.auto).not.toBeNull();
  });

  it("11/19 하루 한도 없음: 5시간 켜 두면 예전 하루 75마리보다 많이 낚고, 다시 켤 수 있다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    for (let t = T0 + 10 * MIN; t <= T0 + 300 * MIN; t += 10 * MIN) await beatAutoFish(a, t);
    const r = await stopAutoFish(a, T0 + 300 * MIN);
    expect(caught(r)).toBe(hitsIn(seed, 1, tries(300 * MIN)));
    expect(caught(r)).toBeGreaterThan(75);
    expect(r.missed).toBe(tries(300 * MIN) - caught(r));
    expect(r.ended).toBe("stop");
    expect(r.auto).toBeNull();
    await expect(startAutoFish(a, PIER, 1, T0 + 301 * MIN)).resolves.toMatchObject({ auto: { spot: PIER } });
  });

  it("11/19 직접 낚은 게 150마리를 넘어도 자동 낚시는 그대로 (하루 낚시 수 한도 없음)", async () => {
    const a = acct();
    const day = kstDay(T0);
    await getForageStore().grant(a, day, "fish", Array.from({ length: 160 }, () => ({ id: "f_crucian", size: 100 })), 99);
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    const r = await syncAutoFish(a, T0 + 10 * MIN);
    const n = hitsIn(seed, 1, tries(10 * MIN));
    expect(caught(r)).toBe(n);
    expect(r.state.today).toMatchObject({ fish: 160 + n, auto: n });
  });

  it("한국 시간 새벽 5시가 지나면 그날 수로 새로 센다 (마리마다 낚인 날 기준)", async () => {
    const a = acct();
    const start = Date.UTC(2026, 10, 12, 19, 30); // KST 11/13 새벽 4:30 (게임 날짜는 아직 11/12)
    const midnight = Date.UTC(2026, 10, 12, 20, 0); // KST 새벽 5시 = 하루가 바뀌는 때
    await startAutoFish(a, PIER, 1, start);
    const seed = await seedOf(a);
    for (let t = start + 5 * MIN; t <= start + 70 * MIN; t += 5 * MIN) await beatAutoFish(a, t);
    const r = await syncAutoFish(a, start + 70 * MIN);
    const cut = Math.ceil((midnight - start) / AUTO_FISH_EVERY_MS) - 1; // 새벽 5시 정각에 올린 찌는 다음 날
    const before = hitsIn(seed, 1, cut);
    const after = hitsIn(seed, cut + 1, tries(70 * MIN));
    const store = getForageStore();
    expect((await store.snapshot(a, kstDay(start), 0)).day.auto).toBe(before);
    expect((await store.snapshot(a, kstDay(midnight), 0)).day.auto).toBe(after);
    expect(caught(r)).toBe(before + after);
    expect([kstDay(start), kstDay(midnight)]).toEqual(["20261112", "20261113"]);
  });

  it("동시에 여러 번 정산해도 한 번만 지급된다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    const rs = await Promise.all(Array.from({ length: 6 }, () => syncAutoFish(a, T0 + 10 * MIN)));
    expect(got(rs)).toBe(hitsIn(seed, 1, tries(10 * MIN)));
    expect((await getForageStore().snapshot(a, kstDay(T0), 0)).day.auto).toBe(got(rs));
    const stops = await Promise.all([stopAutoFish(a, T0 + 11 * MIN), stopAutoFish(a, T0 + 11 * MIN), syncAutoFish(a, T0 + 11 * MIN)]);
    expect(got(stops)).toBe(hitsIn(seed, 1, tries(11 * MIN)) - got(rs));
  });

  it("크기는 내 도감의 종류별 최대 기록에 반영한다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    for (let t = T0 + 10 * MIN; t < T0 + 30 * MIN; t += 10 * MIN) await beatAutoFish(a, t);
    const r = await stopAutoFish(a, T0 + 30 * MIN);
    const sized = r.items.filter((x) => x.size > 0);
    expect(sized.length).toBeGreaterThan(0);
    // 종류별로 이번에 낚은 것 중 가장 큰 크기 = 도감의 최대 기록 (처음 계정이라 그 전 기록이 없다)
    const best = new Map<string, number>();
    for (const x of sized) best.set(x.id, Math.max(best.get(x.id) ?? 0, x.size));
    for (const [id, size] of best) expect(r.state.dex[id].max).toBe(size);
    // 처음 기록은 record가 아니고, 그 뒤 더 큰 것이 나오면 record (직접 낚을 때와 같은 규칙)
    const seen = new Map<string, number>();
    for (const x of r.items) {
      const old = seen.get(x.id) ?? 0;
      expect(x.record).toBe(x.size > old && old > 0);
      seen.set(x.id, Math.max(old, x.size));
    }
  });

  it("직접 낚은 더 큰 기록은 자동으로 낚은 작은 것이 덮어쓰지 않는다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const r1 = await syncAutoFish(a, T0 + 10 * MIN);
    const first = r1.items.find((x) => x.size > 0)!;
    // 같은 종류를 아주 크게 직접 넣어 둔다 → 그 뒤 자동으로 낚인 것이 더 작으면 최대 기록은 그대로
    await getForageStore().grant(a, kstDay(T0), "fish", [{ id: first.id, size: 99_999 }], 99);
    for (let t = T0 + 20 * MIN; t < T0 + 40 * MIN; t += 10 * MIN) await beatAutoFish(a, t);
    const r2 = await stopAutoFish(a, T0 + 40 * MIN);
    expect(r2.items.length).toBeGreaterThan(0);
    expect(r2.state.dex[first.id].max).toBe(99_999);
    expect(r2.items.filter((x) => x.id === first.id).every((x) => !x.record)).toBe(true);
  });

  it("12/14 주 전에 걸린 것은 최대어 순위(물고기별·전체, 주간·전체)에 넣지 않는다 (도감에만)", async () => {
    const a = acct();
    const rank = vi.spyOn(getFishRank(), "record");
    await startAutoFish(a, PIER, 1, T0);
    for (let t = T0 + 10 * MIN; t < T0 + 30 * MIN; t += 10 * MIN) await beatAutoFish(a, t);
    const r = await stopAutoFish(a, T0 + 30 * MIN);
    expect(r.items.some((x) => x.size > 0)).toBe(true);
    expect(rank).not.toHaveBeenCalled();
    const week = kstWeek(T0);
    for (const w of [week, null]) {
      expect((await getFishRank().board(null, w, 50, a)).mine).toBeNull();
      for (const id of new Set(r.items.map((x) => x.id))) expect((await getFishRank().board(id, w, 50, a)).mine).toBeNull();
    }
  });

  it("12/10 낚시왕 자동 포함: 12/14 주부터 걸린 것은 직접 낚은 것과 같은 판에 (종마다 가장 큰 것, 주간 = 정산한 주)", async () => {
    const a = acct();
    const T1 = FISH_RANK_OPEN_AT + 3 * 60 * MIN;
    await startAutoFish(a, PIER, 1, T1);
    for (let t = T1 + 10 * MIN; t < T1 + 30 * MIN; t += 10 * MIN) await beatAutoFish(a, t);
    const r = await stopAutoFish(a, T1 + 30 * MIN);
    const best = new Map<string, number>();
    for (const x of r.items) if (x.size > 0) best.set(x.id, Math.max(best.get(x.id) ?? 0, x.size));
    expect(best.size).toBeGreaterThan(0);
    const week = kstWeek(T1);
    expect(week).toBe(FISH_RANK_OPEN_WEEK);
    for (const w of [week, null]) {
      for (const [id, size] of best) expect((await getFishRank().board(id, w, 50, a)).mine?.size).toBe(size);
      expect((await getFishRank().board(null, w, 50, a)).mine?.size).toBe(Math.max(...best.values()));
    }
  });

  it("12/14 05:00을 걸친 세션: 그 뒤에 걸린 것만 순위에 (앞은 도감에만)", async () => {
    const a = acct();
    const from = FISH_RANK_OPEN_AT - 20 * MIN;
    await startAutoFish(a, PIER, null, from);
    const s0 = JSON.parse((await getForageStore().autoGet(a))!) as ReturnType<typeof newAutoSession>;
    const rank = vi.spyOn(getFishRank(), "record");
    const end = FISH_RANK_OPEN_AT + 20 * MIN;
    await syncAutoFish(a, end);
    const s = beatAuto(s0, end);
    const want = new Map<string, number>();
    autoCatchTimes(s, 1, tries(40 * MIN)).forEach((t, i) => {
      const k = i + 1;
      if (t < FISH_RANK_OPEN_AT || !autoHit(s0.seed, k) || rollAutoSunken(s0.seed, k) !== null) return;
      const c = rollAutoCatch(s0.seed, k, "lake", t)!;
      if (c.size > 0) want.set(c.id, Math.max(want.get(c.id) ?? 0, c.size));
    });
    expect(want.size).toBeGreaterThan(0);
    expect(new Map(rank.mock.calls.map((c) => [c[1], c[2]]))).toEqual(want);
    expect(rank.mock.calls.every((c) => c[0] === a && c[3] === FISH_RANK_OPEN_WEEK && c[4] === undefined)).toBe(true);
  });

  it("11/22 시간 제한 없음: 7시간이 지나도 끝나지 않고 그동안 걸린 것을 다 넣는다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    for (let t = T0 + 10 * MIN; t <= T0 + 7 * 3_600_000; t += 10 * MIN) await beatAutoFish(a, t);
    const r = await syncAutoFish(a, T0 + 7 * 3_600_000);
    expect(r.ended).toBeUndefined();
    expect(r.auto).toMatchObject({ endsAt: null });
    expect(r.auto!.nextInMs).not.toBeNull();
    // 7시간 = 840번 올려 걸린 것 모두 (예전엔 6시간에서 끝났다). 가방(300) 안에서
    expect(caught(r)).toBe(Math.min(hitsIn(seed, 1, tries(7 * 3_600_000)), BAG_MAX));
  });

  it("직접 찌를 던지면 자동 낚시는 정산하고 끝난다", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    await syncAutoFish(a, T0 + 2 * MIN);
    await castLine(a, PIER, T0 + 3 * MIN);
    expect(await getForageStore().autoGet(a)).toBeNull();
    expect((await getForageStore().snapshot(a, kstDay(T0), 0)).day.auto).toBe(hitsIn(seed, 1, tries(3 * MIN)));
  });

  it("다시 켜면 이전 세션을 정산하고 새로 시작한다, 모르는 자리는 400", async () => {
    const a = acct();
    await startAutoFish(a, PIER, 1, T0);
    const seed = await seedOf(a);
    const r = await startAutoFish(a, "boat:river", 2, T0 + 5 * MIN);
    expect(caught(r)).toBe(hitsIn(seed, 1, tries(5 * MIN)));
    expect(r.auto).toMatchObject({ spot: "boat:river", water: "river", startedAt: T0 + 5 * MIN });
    await expect(startAutoFish(a, "f_1_1", 1, T0)).rejects.toMatchObject({ status: 400 });
  });
});

describe("자동 낚시 라우트", () => {
  const req = (cookie: string | null, body: unknown) =>
    new NextRequest("http://localhost/api/forage/auto", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });

  it("세션이 없으면 401, 잘못된 입력은 400, 켜기 → 정산 → 끄기", async () => {
    expect((await autoRoute.POST(req(null, { action: "sync" }))).status).toBe(401);
    const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
    const cookie = res.headers.get("set-cookie")!.split(";")[0];
    expect((await autoRoute.POST(req(cookie, { action: "start", spot: "nowhere" }))).status).toBe(400);
    expect((await autoRoute.POST(req(cookie, { action: "jump" }))).status).toBe(400);
    const on = (await (await autoRoute.POST(req(cookie, { action: "start", spot: PIER, ch: 2 }))).json()) as AutoFishResponse;
    expect(on.auto?.spot).toBe(PIER);
    const sync = (await (await autoRoute.POST(req(cookie, { action: "sync" }))).json()) as AutoFishResponse;
    expect(sync.auto).not.toBeNull();
    const off = (await (await autoRoute.POST(req(cookie, { action: "stop" }))).json()) as AutoFishResponse;
    expect(off).toMatchObject({ auto: null, ended: "stop" });
    const none = (await (await autoRoute.POST(req(cookie, { action: "stop" }))).json()) as AutoFishResponse;
    expect(none).toMatchObject({ auto: null, items: [] });
  });
});
