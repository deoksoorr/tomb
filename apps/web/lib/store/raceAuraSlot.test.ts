import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { redisClient } from "../redisUsage";
import { getAccounts } from ".";
import { kstDay, loadMe } from "./accounts";
import { K } from "./keys";

// 12/5 레이스 오라 칸 (raceAura): 예전 오라(aura) 칸에 입혀 둔 회장님 독대 오라는 읽을 때 레이스 오라 칸으로 옮긴다.
// 레이스 오라 칸이 이미 차 있으면 벗어 둔 꾸미기로 (남은 시간 그대로). 일반 오라와 레이스 오라는 함께 낀다.
// 메모리 저장소와 실제 Redis(`npm run test:redis -w web`)가 같은 규칙

const DAY = 86_400_000;
const conn = env.redis();

/** 옛 저장 흉내: 그 칸 이름에 직접 써 넣는다 */
async function poke(id: string, field: string, itemId: string, until: number): Promise<void> {
  if (conn) {
    await redisClient(conn, "test").hset(K.look(id), { [field]: `${itemId}|${until}` });
    return;
  }
  const mem = getAccounts() as unknown as { accts: Map<string, { look: Map<string, { itemId: string; until: number }> }> };
  mem.accts.get(id)!.look.set(field, { itemId, until });
}

async function rawLook(id: string): Promise<Record<string, string>> {
  if (conn) {
    // redisClient는 HGETALL을 [필드, 값, …] 배열로 돌려준다 (lib/redisUsage)
    const r = (await redisClient(conn, "test").hgetall(K.look(id))) as unknown;
    if (!Array.isArray(r)) return (r ?? {}) as Record<string, string>;
    const out: Record<string, string> = {};
    for (let i = 0; i < r.length; i += 2) out[String(r[i])] = String(r[i + 1]);
    return out;
  }
  const mem = getAccounts() as unknown as { accts: Map<string, { look: Map<string, { itemId: string; until: number }> }> };
  return Object.fromEntries([...mem.accts.get(id)!.look].map(([k, v]) => [k, `${v.itemId}|${v.until}`]));
}

describe(`레이스 오라 칸 옮기기 (${conn ? "실제 Redis" : "메모리"})`, () => {
  const accounts = getAccounts();
  const make = async () => {
    const id = nanoid();
    await accounts.enter(id, { name: "오라", color: "#9fc5a8", body: "hood" }, Date.now() - 60_000);
    return id;
  };

  it("오라 칸의 독대 오라 → 레이스 오라 칸 (일반 오라는 그대로 오라 칸)", async () => {
    const now = Date.now();
    const a = await make();
    await poke(a, "aura", "chair_aura_stamp", now + DAY);
    const got = await accounts.get(a, kstDay(now), now);
    expect(got.equipped.map((e) => e.itemId)).toEqual(["chair_aura_stamp"]);
    const raw = await rawLook(a);
    expect(raw.raceAura).toBe(`chair_aura_stamp|${now + DAY}`);
    expect(raw.aura).toBeUndefined();
    // 이제 일반 오라를 함께 낄 수 있다
    await accounts.walletGrant(a, 0, "earn:test", now, [{ itemId: "aura_snow", slot: "aura", until: now + DAY }]);
    expect(await accounts.wear(a, "aura_snow", "aura", now)).toBe(true);
    const me = await loadMe(accounts, a, now);
    expect(me.equipped.map((e) => e.itemId).sort()).toEqual(["aura_snow", "chair_aura_stamp"]);
    // 레이스 오라 칸 벗기·다시 끼기
    expect(await accounts.unequip(a, "raceAura", now)).toBe(true);
    expect((await accounts.get(a, kstDay(now), now)).stash.map((e) => e.itemId)).toContain("chair_aura_stamp");
    expect(await accounts.wear(a, "chair_aura_stamp", "raceAura", now)).toBe(true);
    expect((await rawLook(a)).aura).toBe(`aura_snow|${now + DAY}`);
  });

  it("레이스 오라 칸이 이미 차 있으면 옮길 오라는 벗어 둔 꾸미기로 (남은 시간 그대로), 옮길 게 없으면 그대로", async () => {
    const now = Date.now();
    const a = await make();
    await poke(a, "raceAura", "race_points", now + DAY);
    await poke(a, "aura", "chair_aura_gold", now + 2 * DAY);
    const got = await accounts.get(a, kstDay(now), now);
    expect(got.equipped.map((e) => e.itemId)).toEqual(["race_points"]);
    expect(got.stash.find((e) => e.itemId === "chair_aura_gold")?.until).toBe(now + 2 * DAY);
    expect((await rawLook(a)).aura).toBeUndefined();

    const b = await make();
    await poke(b, "aura", "aura_firefly", now + DAY);
    await accounts.get(b, kstDay(now), now);
    expect(await rawLook(b)).toEqual({ aura: `aura_firefly|${now + DAY}` });
  });
});
