import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../../env";
import { rankScore, URGENT_MS, URGENT_RULE, urgentReward } from "./urgent";
import { MemoryUrgentStore, RedisUrgentStore, type UrgentMemDeps, type UrgentStore } from "./urgentStore";

// 12/9 낸 비율 보상: 규칙 버전(rv) 저장 계약과 보상 판정이 메모리·실제 Redis(npm run test:redis)에서 같은지.
//  - rv는 목표를 처음 쓸 때만 (그 전 코드가 목표만 정해 둔 의뢰는 끝까지 1 — 예전 순위 규칙)
//  - 같은 납품이면 같은 순위·같은 보상 (urgentReward는 저장소 순위 그대로 쓴다)

const conn = env.redis();
const noDeps = (() => ({}) as UrgentMemDeps) as () => UrgentMemDeps;
const stores: [string, () => UrgentStore][] = [["메모리", () => new MemoryUrgentStore(noDeps)]];
if (conn) stores.push(["Redis", () => new RedisUrgentStore(conn)]);

describe.each(stores)("긴급 의뢰 규칙 버전 계약 (%s)", (_label, make) => {
  const store = make();

  it("rv는 목표를 처음 쓸 때만 쓰고, 없으면 1 (그 전 코드가 연 의뢰)", async () => {
    const id = `t-rv-${nanoid(8)}`;
    expect(await store.setGoal(id, 30, 0, URGENT_RULE)).toEqual({ goal: 30, cap: 0, rv: URGENT_RULE });
    expect(await store.setGoal(id, 99, 5)).toEqual({ goal: 30, cap: 0, rv: URGENT_RULE });
    expect((await store.state(id)).rv).toBe(URGENT_RULE);
    const old = `t-rv-${nanoid(8)}`;
    expect(await store.setGoal(old, 30, 0)).toEqual({ goal: 30, cap: 0, rv: 1 });
    // 새 코드가 다시 불러도 규칙을 끼워 넣지 않는다
    expect(await store.setGoal(old, 30, 0, URGENT_RULE)).toEqual({ goal: 30, cap: 0, rv: 1 });
    expect((await store.state(old)).rv).toBe(1);
    // 아무도 안 본 의뢰
    expect((await store.state(`t-rv-${nanoid(8)}`)).rv).toBe(1);
  });

  it("같은 납품이면 같은 순위·같은 비율 보상 (30·14·1, 150%로 끝남)", async () => {
    const id = `t-rv-${nanoid(8)}`;
    const end = 10_000_000;
    const { goal, rv } = await store.setGoal(id, 30, 0, URGENT_RULE);
    const give = async (acct: string, k: number, now: number) => {
      const r = await store.deliver(id, acct, acct, { test: k }, { goal, cap: 0, end, now, frac: rankScore(0, now, end), lastFrom: end - 60_000, free: true });
      expect(r.status).toBe("ok");
    };
    await give("a", 30, end - URGENT_MS + 1_000);
    await give("b", 14, end - URGENT_MS + 2_000);
    await give("c", 1, end - URGENT_MS + 3_000);
    const st = await store.state(id);
    expect(st).toMatchObject({ n: 45, festBy: "c", rv: URGENT_RULE });
    const top = await store.top(id, 2000);
    expect(top.map((t) => [t.acct, t.n])).toEqual([
      ["a", 30],
      ["b", 14],
      ["c", 1],
    ]);
    const rewards = top.map((t) => urgentReward({ id, acct: t.acct, n: st.n, goal, cap: 0, mine: t.n, top: top[0].acct, ranks: top.slice(0, 3).map((x) => x.acct), last: st.festBy, lucky: "b", rv }));
    expect(rewards.map((r) => [r!.share, r!.shareStamps, r!.king, r!.kingCos, r!.lucky, r!.last])).toEqual([
      [66, 5, true, true, false, false],
      [31, 3, false, false, true, false],
      [2, 0, false, false, false, false],
    ]);
  });
});
