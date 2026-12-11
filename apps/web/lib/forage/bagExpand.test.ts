import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { spendCategory } from "../store/types";
import { bagShopStatus, buyBagExpand } from "./bagShop";
import { BAG_EXPAND_PRICES, BAG_MAX, BAG_MAX_TOP, bagCount, bagMaxOf, nextBagExpand, STACK_MAX } from "./catalog";
import { forageState } from "./service";
import { getForageStore, MemoryForageStore, RedisForageStore } from "./store";

// 12/10 상점 가방 확장 (500 → 650 → 800 → 950, 20,000 · 50,000 · 90,000P) + 한 종 99개 제한 없앰.
// 평소엔 메모리 저장소로, `npm run test:redis`(env.redis() 있음)에선 같은 시험을 실제 Redis Lua로 돈다 (여러 계정)

const conn = env.redis();
const now = Date.now();
const day = kstDay(now);

async function account(points: number): Promise<string> {
  const id = `t-bag-${nanoid(8)}`;
  await getAccounts().enter(id, { name: `가방${id.slice(-4)}`, color: "#9fc5a8", body: "hood" }, now);
  if (points) await getAccounts().adjustPoints(id, points);
  return id;
}
const points = async (id: string) => (await getAccounts().get(id, day, now)).points;
const err = (p: Promise<unknown>) => p.then(() => null, (e: { code?: string; message?: string }) => e);
const carp = (n: number) => Array.from({ length: n }, () => ({ id: "f_carp", size: 100 }));
const bag = async (a: string) => (await getForageStore().snapshot(a, day, 1)).bag;
const stats = async () => (await getForageStore().bagStats([kstDay(Date.now())]))[0];

describe("가방 확장 규칙", () => {
  it("단계: 500 → 650 → 800 → 950, 값 20,000 · 50,000 · 90,000P, 한 종 한도는 가장 큰 가방과 같다", () => {
    expect([0, 1, 2, 3].map(bagMaxOf)).toEqual([500, 650, 800, 950]);
    expect(BAG_EXPAND_PRICES).toEqual([20_000, 50_000, 90_000]);
    expect(nextBagExpand(0)).toEqual({ level: 1, price: 20_000, from: 500, to: 650 });
    expect(nextBagExpand(2)).toEqual({ level: 3, price: 90_000, from: 800, to: 950 });
    expect(nextBagExpand(3)).toBeNull();
    expect(bagMaxOf(7)).toBe(950);
    expect(bagMaxOf("x")).toBe(BAG_MAX);
    expect(STACK_MAX).toBe(BAG_MAX_TOP);
    expect(spendCategory("bag:가방 확장 1단계 (500 → 650)")).toBe("bag");
  });
});

describe(`가방 확장 사기·한도 (${conn ? "실제 Redis" : "메모리"})`, () => {
  it("저장소 종류", () => {
    expect(getForageStore()).toBeInstanceOf(conn ? RedisForageStore : MemoryForageStore);
  });

  it("차례대로만 산다: 값·포인트 기록·경제 통계 spend:bag · 다 사면 「가방이 가장 커요 (950)」", async () => {
    const a = await account(200_000);
    expect(await bagShopStatus(a)).toEqual({ level: 0, max: 500, maxLevel: 3, next: { level: 1, price: 20_000, from: 500, to: 650 } });
    // 단계를 건너뛰어 살 수 없다 (화면이 본 단계와 다르면 409)
    expect((await err(buyBagExpand(a, 1, now)))?.code).toBe("BAG_LEVEL_CHANGED");
    const econ0 = (await getAccounts().economy([day]))[0].fields["spend:bag"] ?? 0;
    const r1 = await buyBagExpand(a, 0, now);
    expect(r1.status).toMatchObject({ level: 1, max: 650, next: { level: 2, price: 50_000, from: 650, to: 800 } });
    expect(r1.me.points).toBe(180_000);
    const r2 = await buyBagExpand(a, 1, now);
    expect(r2.me.points).toBe(130_000);
    const r3 = await buyBagExpand(a, 2, now);
    expect(r3.status).toEqual({ level: 3, max: 950, maxLevel: 3, next: null });
    expect(r3.me.points).toBe(40_000);
    expect(await points(a)).toBe(40_000);
    const e = await err(buyBagExpand(a, 3, now));
    expect(e).toMatchObject({ code: "BAG_MAX_LEVEL", message: "가방이 가장 커요 (950)." });
    expect(await points(a)).toBe(40_000);
    expect((await getAccounts().economy([day]))[0].fields["spend:bag"]).toBe(econ0 + 160_000);
    const ledger = (await getAccounts().ledger(a)).filter((x) => x.reason.startsWith("bag:"));
    expect(ledger.map((x) => x.amount).sort((p, q) => p - q)).toEqual([-90_000, -50_000, -20_000]);
  });

  it("포인트가 모자라면 안 사지고 단계·포인트 그대로", async () => {
    const a = await account(19_999);
    expect((await err(buyBagExpand(a, 0, now)))?.code).toBe("NOT_ENOUGH_POINTS");
    expect(await points(a)).toBe(19_999);
    expect((await bagShopStatus(a)).level).toBe(0);
    // 1단계 뒤 2단계 값(50,000)이 모자라도 같다
    const b = await account(60_000);
    await buyBagExpand(b, 0, now);
    expect((await err(buyBagExpand(b, 1, now)))?.code).toBe("NOT_ENOUGH_POINTS");
    expect(await points(b)).toBe(40_000);
    expect((await bagShopStatus(b)).level).toBe(1);
  });

  it("동시에 두 번 눌러도 한 번만 산다 (두 번째는 BAG_LEVEL_CHANGED)", async () => {
    const a = await account(100_000);
    const rs = await Promise.allSettled([buyBagExpand(a, 0, now), buyBagExpand(a, 0, now), buyBagExpand(a, 0, now)]);
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(rs.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason.code)).toEqual(["BAG_LEVEL_CHANGED", "BAG_LEVEL_CHANGED"]);
    expect(await points(a)).toBe(80_000);
    expect((await bagShopStatus(a)).level).toBe(1);
  });

  it("여러 계정: 단계·한도는 계정마다 따로", async () => {
    const a = await account(100_000);
    const b = await account(100_000);
    await buyBagExpand(a, 0, now);
    await buyBagExpand(a, 1, now);
    expect((await bagShopStatus(a)).max).toBe(800);
    expect((await bagShopStatus(b)).max).toBe(500);
    expect((await forageState(a, now)).bagMax).toBe(800);
    expect((await forageState(b, now)).bagMax).toBe(500);
    await getForageStore().grant(a, day, "fish", carp(810), STACK_MAX);
    await getForageStore().grant(b, day, "fish", carp(510), STACK_MAX);
    expect(bagCount(await bag(a))).toBe(800);
    expect(bagCount(await bag(b))).toBe(500);
  });

  it("직접 낚시·채집: 한 종도 가방 한도까지 담기고(99개 넘게) 그 뒤엔 놓아준다 · 관리자 기록 hand", async () => {
    const a = await account(20_000);
    const h0 = (await stats()).hand ?? 0;
    const g = (await getForageStore().grant(a, day, "fish", carp(502), STACK_MAX))!;
    expect(g.filter((x) => x.kept)).toHaveLength(500);
    expect((await bag(a)).f_carp).toBe(500);
    expect((await stats()).hand).toBe(h0 + 2);
    await buyBagExpand(a, 0, now);
    const g2 = (await getForageStore().grant(a, day, "gather", [{ id: "h_mugwort", size: 0 }, ...carp(150)], STACK_MAX))!;
    expect(g2.filter((x) => x.kept)).toHaveLength(150);
    expect(await bag(a)).toEqual({ f_carp: 649, h_mugwort: 1 });
    expect((await stats()).hand).toBe(h0 + 3);
  });

  it("자동 낚시: 계정 한도까지 넣고 그 뒤엔 쉰다 · 관리자 기록 autoFish (쉰 마리)", async () => {
    const a = await account(20_000);
    const f0 = (await stats()).autoFish ?? 0;
    let r = await getForageStore().grantAuto(a, day, carp(503), STACK_MAX);
    expect(r.filter((x) => x.kept)).toHaveLength(500);
    expect(r.filter((x) => x.rest)).toHaveLength(3);
    expect((await stats()).autoFish).toBe(f0 + 3);
    await buyBagExpand(a, 0, now);
    r = await getForageStore().grantAuto(a, day, carp(200), STACK_MAX);
    expect(r.filter((x) => x.kept)).toHaveLength(150);
    expect(r.filter((x) => x.rest)).toHaveLength(50);
    expect((await bag(a)).f_carp).toBe(650);
    expect((await stats()).autoFish).toBe(f0 + 53);
  });

  it("자동 채집 지급: 계정 한도를 따르고 못 넣은 수는 autoGather", async () => {
    const a = await account(0);
    const g0 = (await stats()).autoGather ?? 0;
    const r = await getForageStore().grantAuto(a, day, Array.from({ length: 505 }, () => ({ id: "o_mongdol", size: 0 })), STACK_MAX, "gather");
    expect(r.filter((x) => x.kept)).toHaveLength(500);
    expect((await stats()).autoGather).toBe(g0 + 5);
  });

  it("관리자 기록은 하루 키 하나 · 없는 날은 빈 칸", async () => {
    const s = await getForageStore().bagStats(["20000101", kstDay(Date.now())]);
    expect(s[0]).toEqual({});
    expect(Object.keys(s[1]).every((k) => ["autoFish", "autoGather", "hand", "gatherEnd"].includes(k))).toBe(true);
  });
});
