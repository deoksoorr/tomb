import { Redis } from "@upstash/redis";
import { afterAll, describe, expect, it } from "vitest";
import { env } from "../env";
import { K } from "../store/keys";
import { MemoryYachtBagStore, RedisYachtBagStore, yachtBagKey, type YachtBagStore } from "./bag";
import { MemoryYachtStore } from "./store";
import { RedisYachtStore, YK } from "./store-redis";
import { yachtStoreContract } from "./store.contract";

// 12/9 요트 저장소 계약: 메모리에서 늘, 실제 Redis는 개발용 DB 환경변수가 있을 때만 (npm run test:redis — 도커 Redis)
const conn = env.redis();

describe("요트 저장소 (MemoryYachtStore)", () => yachtStoreContract({ make: () => new MemoryYachtStore() }));

describe.skipIf(!conn)("요트 저장소 (RedisYachtStore, 실제 Redis)", () => {
  const raw = () => new Redis({ ...conn!, automaticDeserialization: false });
  let store: RedisYachtStore;
  yachtStoreContract({
    make: () => (store = new RedisYachtStore(conn!)),
    seen: async (owner, at) => void (await raw().hset(K.acct(owner), { seenAt: String(at), presenceAt: "0", createdAt: "0" })),
    cleanup: async (ids) => {
      for (const id of ids) await store.remove(id);
      if (ids.length) await raw().del(...ids.flatMap((id) => [YK.reclaimed(id), K.acct(`o_${id}`)]));
    },
  });
});

// 12/9 요트 보관함 (선박용품점): 메모리·Redis가 같은 결과 — 넣기는 max 미만일 때만 +1, 읽기는 개수 표
function bagContract(make: () => YachtBagStore, cleanup?: (ids: string[]) => Promise<void>) {
  const ids: string[] = [];
  afterAll(async () => cleanup?.(ids));
  it("넣기: max까지만, 읽으면 id → 개수", async () => {
    const bags = make();
    const id = `bag${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`.slice(0, 12);
    ids.push(id);
    expect(await bags.get(id)).toEqual({});
    expect(await bags.add(id, "yf_palm", 2)).toBe("ok");
    expect(await bags.add(id, "yf_palm", 2)).toBe("ok");
    expect(await bags.add(id, "yf_palm", 2)).toBe("max");
    expect(await bags.add(id, "yg_pirate", 1)).toBe("ok");
    expect(await bags.add(id, "yg_pirate", 1)).toBe("max");
    expect(await bags.get(id)).toEqual({ yf_palm: 2, yg_pirate: 1 });
  });
}
describe("요트 보관함 (메모리)", () => bagContract(() => new MemoryYachtBagStore()));
describe.skipIf(!conn)("요트 보관함 (실제 Redis)", () =>
  bagContract(
    () => new RedisYachtBagStore(conn!),
    async (ids) => {
      if (ids.length) await new Redis({ ...conn!, automaticDeserialization: false }).del(...ids.map(yachtBagKey));
    },
  ),
);
