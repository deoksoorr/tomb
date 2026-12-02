import { Redis } from "@upstash/redis";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { MemoryForageStore, RedisForageStore } from "../forage/store";
import { cookContract } from "./store.contract";
import { ck, MemoryCookStore, parseBuffs, parseCooked, RedisCookStore, statFromHash } from "./store";

// 두 구현이 똑같이 지켜야 하는 동작. Redis 쪽은 실제 Redis(개발용 DB 환경변수가 있을 때만)에서 같은 시나리오를 돌린다.

describe("MemoryCookStore", () =>
  cookContract(() => {
    const forage = new MemoryForageStore();
    return { forage, cook: new MemoryCookStore(() => ({ takeBag: (a, items) => forage.takeSpeciesNow(a, items) })) };
  }));

const redisEnv = env.redis();
describe.skipIf(!redisEnv)("RedisCookStore (실제 Redis, 개발용 DB에서만 실행)", () =>
  cookContract(
    () => ({ forage: new RedisForageStore(redisEnv!), cook: new RedisCookStore(redisEnv!) }),
    async (ids) => {
      const raw = new Redis({ ...redisEnv!, automaticDeserialization: false });
      const keys = (await Promise.all(ids.flatMap((id) => [raw.keys(`cook:${id}:*`), raw.keys(`forage:${id}:*`)]))).flat() as string[];
      if (keys.length) await raw.del(...keys);
    },
  ),
);

describe("저장 형식 도우미", () => {
  it("stat 해시 → 기록 (0인 칸은 빼고)", () => {
    expect(statFromHash({ xp: "7", be: "2", "n:r_a": "3", "n:r_b": "0", "ok:r_a": "2", "first:r_a": "20261201", junk: "x" })).toEqual({
      xp: 7,
      crafts: { r_a: 3 },
      made: { r_a: 2 },
      first: { r_a: "20261201" },
      burntEaten: 2,
    });
  });
  it("COOK_LUA 결과 → 적용 결과", () => {
    expect(parseCooked(["full"])).toEqual({ status: "full" });
    expect(parseCooked(["bag"])).toEqual({ status: "bag" });
    expect(parseCooked(["ok", "2", "1", "1", "15", "4", "3"])).toEqual({ status: "ok", got: 2, gotBurnt: 1, isNew: true, xp: 15, gained: 4, today: 3 });
    expect(() => parseCooked("weird")).toThrow();
  });
  it("버프 원문이 깨졌으면 빈 목록", () => {
    expect(parseBuffs(null)).toEqual([]);
    expect(parseBuffs("{")).toEqual([]);
    expect(parseBuffs('[{"id":"fn.move","at":1,"until":2},{"id":3}]')).toEqual([{ id: "fn.move", at: 1, until: 2 }]);
  });
  it("키는 모두 cook:{계정}: 아래", () => {
    expect(Object.values(ck).map((f) => f("A"))).toSatisfy((ks: string[]) => ks.every((k) => k.startsWith("cook:A:")));
  });
});
