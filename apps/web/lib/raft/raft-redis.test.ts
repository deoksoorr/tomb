import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { RAFT_DAILY_MIN, RAFT_REBUY_WAIT_MS, RAFT_TICKET_MS } from "@tomb/protocol";
import { env } from "../env";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { getTitleStats } from "../store/titleStats";
import { getRaftStore, RedisRaft } from "./store";

// 11/27 좌대 입장권 Lua 계약: 실제 Redis(일회용 DB)에서만 (메모리 쪽은 raft.test.ts)
const conn = env.redis();

describe.skipIf(!conn)("좌대 입장권 저장소 (실제 Redis)", () => {
  const store = getRaftStore();
  const accounts = getAccounts();
  const now = Date.now();
  async function account(points: number): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: "검수", color: "#9fc5a8", body: "hood" }, now);
    await accounts.adjustPoints(id, points);
    return id;
  }
  const ch = 40 + Math.floor(Math.random() * 50);

  it("사기: 포인트·기록·경제 통계가 한 번에, 남은 못 사고 한 사람 한 장", async () => {
    expect(store).toBeInstanceOf(RedisRaft);
    const a = await account(1000);
    const b = await account(100);
    const r = await store.buy(a, "검수|이름", ch, 2, now);
    expect(r).toEqual({ ok: true, until: now + RAFT_TICKET_MS, min: 120, price: 270, points: 730, renews: 0 });
    expect((await accounts.get(a, kstDay(now), now)).points).toBe(730);
    const board = await store.board(ch);
    expect(board).toEqual([{ n: 2, acct: a, until: now + RAFT_TICKET_MS, renews: 0, start: now, name: "검수|이름" }]);
    expect(await store.buy(a, "x", ch, 3, now + 1)).toEqual({ ok: false, why: "HAVE", n: 2, ch, until: now + RAFT_TICKET_MS });
    expect(await store.buy(b, "x", ch, 2, now + 1)).toEqual({ ok: false, why: "SOLD", until: now + RAFT_TICKET_MS });
    expect(await store.buy(b, "x", ch, 4, now + 1)).toEqual({ ok: false, why: "POINTS" });
    expect(await store.board(ch)).toHaveLength(1);
    const m = await store.mine(a, ch, kstDay(now));
    expect(m).toEqual({ own: { ch, n: 2, until: now + RAFT_TICKET_MS, renews: 0 }, coolUntil: now + RAFT_TICKET_MS, used: 120, free: 0 });
    const st = await getTitleStats().get(a);
    expect([st.rafts, st.raftMin]).toEqual([1, 120]);
    // 사용 기록 (최근 포인트 사용)
    const raw = (await accounts.get(a, kstDay(now), now)) as unknown as { ledger?: { amount: number; reason: string }[] };
    if (raw.ledger) expect(raw.ledger[0]).toMatchObject({ amount: -270 });
  });

  it("연장: 10분 전부터 · 한 번만 (하루 한도는 아래 시험)", async () => {
    const a = await account(5000);
    const c = ch + 1;
    await store.buy(a, "검수", c, 5, now);
    expect(await store.renew(a, now + 1000)).toEqual({ ok: false, why: "EARLY", until: now + RAFT_TICKET_MS });
    // 11/29 창 경계 (Lua): 11분 남음 → 아직, 10분 남음 → 된다
    expect(await store.renew(a, now + RAFT_TICKET_MS - 11 * 60_000)).toEqual({ ok: false, why: "EARLY", until: now + RAFT_TICKET_MS });
    const r1 = await store.renew(a, now + RAFT_TICKET_MS - 10 * 60_000);
    expect(r1).toEqual({ ok: true, until: now + 2 * RAFT_TICKET_MS, min: 120, price: 270, points: 4460, renews: 1 });
    // 연장은 한 번만 (11/27 하루 8시간으로 늘린 뒤로는 하루 한도보다 연장 횟수가 먼저 걸린다)
    expect(await store.renew(a, now + 2 * RAFT_TICKET_MS - 20_000)).toEqual({ ok: false, why: "MAX" });
    expect((await store.board(c))[0]).toMatchObject({ until: now + 2 * RAFT_TICKET_MS, renews: 1, name: "검수" });
  });

  it("끝난 뒤 10분은 같은 채널 다시 못 삼 · 하루 남은 시간이 짧으면 분 비례", async () => {
    const a = await account(5000);
    const c = ch + 2;
    const day = kstDay(now);
    const r = new (await import("@upstash/redis")).Redis({ url: conn!.url, token: conn!.token });
    await r.set(`raft:day:${day}:${a}`, RAFT_DAILY_MIN - 60);
    const b1 = await store.buy(a, "검수", c, 1, now);
    expect(b1).toMatchObject({ ok: true, min: 60, price: 140 });
    const own = await store.devLeft(a, 0, now + 1000);
    expect(own).toEqual({ ch: c, n: 1, until: now + 1000, renews: 0 });
    expect(await store.buy(a, "검수", c, 2, now + 2000)).toEqual({ ok: false, why: "WAIT", until: now + 1000 + RAFT_REBUY_WAIT_MS });
    expect(await store.buy(a, "검수", c + 1, 2, now + 2000)).toEqual({ ok: false, why: "DAY" });
    await r.set(`raft:day:${day}:${a}`, RAFT_DAILY_MIN - 10);
    expect(await store.buy(a, "검수", c + 1, 2, now + 2000)).toMatchObject({ ok: true, min: 10, price: 30 });
    // 끝난 것은 다음 사기 때 표에서 지운다
    const b = await account(1000);
    expect(await store.buy(b, "둘", c, 3, now + 3000)).toMatchObject({ ok: true });
    expect((await store.board(c)).map((h) => h.n)).toEqual([3]);
  });

  it("12/3 관리자 오늘 사용 분: 계정 차례대로 MGET (없는 계정은 0)", async () => {
    const a = await account(1000);
    const b = await account(1000);
    const day = kstDay(now);
    await store.buy(a, "검수", ch + 5, 1, now);
    const r = new (await import("@upstash/redis")).Redis({ url: conn!.url, token: conn!.token });
    await r.set(`raft:day:${day}:${b}`, 300);
    expect(await store.usedToday([b, "없는계정", a], day)).toEqual([300, 0, 120]);
    expect(await store.usedToday([], day)).toEqual([]);
  });
});

// 12/9 바닷가 양식장 입장권 (kind farm): 같은 Lua, 키 앞머리 farm: · 하루 한도 따로 · 경제 통계 spend:farm · 칭호 기록 없음
describe.skipIf(!conn)("양식장 입장권 저장소 (실제 Redis)", () => {
  const farm = getRaftStore("farm");
  const raft = getRaftStore("raft");
  const accounts = getAccounts();
  const now = Date.now();
  async function account(points: number): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: "어부", color: "#9fc5a8", body: "hood" }, now);
    await accounts.adjustPoints(id, points);
    return id;
  }
  // 위 시험(40~94채널)과 겹치지 않게
  const ch = 96;

  it("farm: 키에 사고, 좌대 표·칭호 기록과 따로, 하루 한도도 따로", async () => {
    expect(farm).toBeInstanceOf(RedisRaft);
    expect(farm).not.toBe(raft);
    const a = await account(10_000);
    const day = kstDay(now);
    const r = new (await import("@upstash/redis")).Redis({ url: conn!.url, token: conn!.token });
    await r.set(`raft:day:${day}:${a}`, RAFT_DAILY_MIN);
    expect(await raft.buy(a, "어부", ch, 1, now)).toEqual({ ok: false, why: "DAY" });
    expect(await farm.buy(a, "어부", ch, 1, now)).toEqual({ ok: true, until: now + RAFT_TICKET_MS, min: 120, price: 270, points: 9730, renews: 0 });
    expect(await r.get(`farm:own:${a}`)).toBe(`${ch}|1|${now + RAFT_TICKET_MS}|0`);
    expect(Number(await r.get(`farm:day:${day}:${a}`))).toBe(120);
    expect((await farm.board(ch)).map((h) => h.n)).toEqual([1]);
    expect(await raft.board(ch)).toEqual([]);
    const st = await getTitleStats().get(a);
    expect(st.rafts ?? 0).toBe(0);
    expect([st.farms, st.farmMin]).toEqual([1, 120]);
    // 좌대 입장권과 같이 가질 수 있다
    await r.set(`raft:day:${day}:${a}`, 0);
    expect(await raft.buy(a, "어부", ch, 1, now)).toMatchObject({ ok: true });
    // 연장 (10분 전부터 한 번)
    expect(await farm.renew(a, now + RAFT_TICKET_MS - 10 * 60_000)).toMatchObject({ ok: true, renews: 1 });
    expect(await farm.renew(a, now + 2 * RAFT_TICKET_MS - 1000)).toEqual({ ok: false, why: "MAX" });
  });

  it("farm 동시 구매: 같은 칸을 여럿이 한꺼번에 → 한 사람만", async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, () => account(1000)));
    const res = await Promise.all(ids.map((id) => farm.buy(id, "어부", ch + 1, 4, now)));
    expect(res.filter((x) => x.ok)).toHaveLength(1);
    expect(res.filter((x) => !x.ok && x.why === "SOLD")).toHaveLength(5);
    const pts = await Promise.all(ids.map(async (id) => (await accounts.get(id, kstDay(now), now)).points));
    expect(pts.sort()).toEqual([1000, 1000, 1000, 1000, 1000, 730].sort());
  });

  it("12/12 선물 무료 입장권(양식장): 살 때 먼저 하나 쓰고 포인트는 그대로, 다 쓰면 다시 포인트로", async () => {
    const a = await account(50);
    const free = `farm:free:${a}`;
    const { Redis } = await import("@upstash/redis");
    const raw = new Redis({ ...conn!, automaticDeserialization: false });
    await raw.set(free, "1");
    expect((await farm.mine(a, ch + 2, kstDay(now))).free).toBe(1);
    const r = await farm.buy(a, "무료", ch + 2, 5, now);
    expect(r).toMatchObject({ ok: true, price: 0, points: 50, min: 120 });
    expect((await accounts.get(a, kstDay(now), now)).points).toBe(50);
    expect(Number((await raw.get(free)) ?? 0)).toBe(0);
    await raw.del(free);
  });
});
