import { Redis } from "@upstash/redis";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { RedisShareStore, sk, type ShareOffer } from "./share";

// 12/3 모닥불 나눠먹기 Redis 저장소: 받기 Lua(없음·중복·인원)·나눈 사람 간격·자리 돌려주기를 실제 Redis에서 (개발용 DB에서만)
const redisEnv = env.redis();
describe.skipIf(!redisEnv)("RedisShareStore (실제 Redis)", () => {
  const offer = (id: string): ShareOffer => ({ id, from: "giver", fromName: "이웃", food: "r_x", buffs: ["b"], spot: "s", map: "village", ch: 1, until: Date.now() + 90_000 });
  const clean = async (id: string, accts: string[]) => {
    const raw = new Redis({ ...redisEnv!, automaticDeserialization: false });
    await raw.del(sk.offer(id), sk.takers(id), ...accts.map(sk.giver));
  };

  it("받기: 없으면 gone, 처음 ok·두 번째 dup, max명이 차면 full, 돌려주면 다시 자리", async () => {
    const s = new RedisShareStore(redisEnv!);
    const id = `t${Date.now()}`;
    await clean(id, []);
    expect(await s.take(id, "a", 2, 60)).toBe("gone");
    await s.put(offer(id), 60);
    expect((await s.get(id))?.from).toBe("giver");
    expect(await s.take(id, "a", 2, 60)).toBe("ok");
    expect(await s.take(id, "a", 2, 60)).toBe("dup");
    expect(await s.take(id, "b", 2, 60)).toBe("ok");
    expect(await s.take(id, "c", 2, 60)).toBe("full");
    await s.release(id, "b");
    expect(await s.take(id, "c", 2, 60)).toBe("ok");
    await clean(id, []);
  });

  it("동시에 받아도 max명까지만", async () => {
    const s = new RedisShareStore(redisEnv!);
    const id = `p${Date.now()}`;
    await s.put(offer(id), 60);
    const rs = await Promise.all(Array.from({ length: 9 }, (_, i) => s.take(id, `u${i}`, 5, 60)));
    expect(rs.filter((r) => r === "ok")).toHaveLength(5);
    expect(rs.filter((r) => r === "full")).toHaveLength(4);
    await clean(id, []);
  });

  it("나눈 사람 간격: 그 안에는 한 번만", async () => {
    const s = new RedisShareStore(redisEnv!);
    const a = `g${Date.now()}`;
    await clean("none", [a]);
    expect(await s.claimGiver(a, 5_000)).toBe(true);
    expect(await s.claimGiver(a, 5_000)).toBe(false);
    await clean("none", [a]);
  });
});
