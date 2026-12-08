import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import type { BlessRecord } from "./rules";
import { MemoryStatueStore, RedisStatueStore, STATUE_KEYS, type StatueStore } from "./store";

// 12/7 기부 동상 저장소 계약: 메모리 · Redis(가짜 연결 — 쓰는 명령만 흉내) · Redis(실제 일회용 DB가 있을 때만)

/** 기부 동상 저장소가 쓰는 Redis 명령만 흉내 낸 가짜 (자동 직렬화 끔과 같이 값은 문자열·숫자, HMGET은 배열) */
function fakeRedis() {
  const str = new Map<string, { v: string; exp: number }>();
  const z = new Map<string, Map<string, number>>();
  const h = new Map<string, Map<string, string>>();
  const sets = new Map<string, Set<string>>();
  let clock = 0;
  const live = (k: string) => {
    const e = str.get(k);
    if (e && e.exp && e.exp <= clock) str.delete(k);
    return str.get(k) ?? null;
  };
  const zs = (k: string) => z.get(k) ?? z.set(k, new Map()).get(k)!;
  const hs = (k: string) => h.get(k) ?? h.set(k, new Map()).get(k)!;
  const cmd = {
    zincrby: async (k: string, by: number, m: string) => {
      const n = (zs(k).get(m) ?? 0) + by;
      zs(k).set(m, n);
      return String(n);
    },
    zscore: async (k: string, m: string) => (z.get(k)?.has(m) ? String(z.get(k)!.get(m)) : null),
    zrange: async (k: string, a: number, b: number, o: { rev: boolean; withScores: boolean }) => {
      const rows = [...(z.get(k) ?? new Map<string, number>())].sort((x, y) => (o.rev ? y[1] - x[1] || (x[0] < y[0] ? 1 : -1) : x[1] - y[1]));
      return rows.slice(a, b + 1).flatMap(([m, s]) => [m, String(s)]);
    },
    zcount: async (k: string, min: string) => {
      const lo = Number(min.replace("(", ""));
      return [...(z.get(k)?.values() ?? [])].filter((s) => (min.startsWith("(") ? s > lo : s >= lo)).length;
    },
    hset: async (k: string, o: Record<string, string>) => {
      for (const [f, v] of Object.entries(o)) hs(k).set(f, String(v));
      return 1;
    },
    hincrby: async (k: string, f: string, by: number) => {
      const n = Number(hs(k).get(f) ?? 0) + by;
      hs(k).set(f, String(n));
      return n;
    },
    hget: async (k: string, f: string) => h.get(k)?.get(f) ?? null,
    hmget: async (k: string, ...fs: string[]) => fs.map((f) => h.get(k)?.get(f) ?? null),
    getset: async (k: string, v: string) => {
      const prev = live(k)?.v ?? null;
      str.set(k, { v, exp: 0 });
      return prev;
    },
    get: async (k: string) => live(k)?.v ?? null,
    set: async (k: string, v: string, o?: { nx?: boolean; px?: number }) => {
      if (o?.nx && live(k)) return null;
      str.set(k, { v, exp: o?.px ? clock + o.px : 0 });
      return "OK";
    },
    del: async (k: string) => (str.delete(k) ? 1 : 0),
    sadd: async (k: string, ...ms: string[]) => {
      const s = sets.get(k) ?? sets.set(k, new Set()).get(k)!;
      for (const m of ms) s.add(m);
      return ms.length;
    },
    sismember: async (k: string, m: string) => (sets.get(k)?.has(m) ? 1 : 0),
    expire: async () => 1,
  };
  const pipeline = () => {
    const q: (() => Promise<unknown>)[] = [];
    const p = new Proxy({} as Record<string, unknown>, {
      get: (_, name: string) => {
        if (name === "exec") return async () => Promise.all(q.map((f) => f()));
        return (...a: unknown[]) => {
          q.push(() => (cmd as unknown as Record<string, (...x: unknown[]) => Promise<unknown>>)[name](...a));
          return p;
        };
      },
    });
    return p;
  };
  return { client: { ...cmd, pipeline }, tick: (ms: number) => (clock = ms), z, sets };
}

const rec = (id: string, at: number, cool = 4 * 3600_000): BlessRecord => ({ id, buff: "walk", by: "왕", byId: "k", at, until: at + 30 * 60_000, coolUntil: at + cool });

function contract(make: () => { store: StatueStore; tick?: (ms: number) => void }) {
  it("기부: 점수는 더해지고, 도달 시각은 마지막 기부 · 높은 순 · 위 사람 수", async () => {
    const { store } = make();
    const [a, b, c] = ["a-" + nanoid(6), "b-" + nanoid(6), "c-" + nanoid(6)];
    expect(await store.donate(a, 500, 500, 10)).toEqual({ norm: 500, given: 500 });
    expect(await store.donate(a, 300, 300, 20)).toEqual({ norm: 800, given: 800 });
    expect(await store.lifetime(a)).toBe(800);
    expect(await store.lifetime("없음")).toBe(0);
    await store.donate(b, 1000, 1000, 15);
    await store.donate(c, 100, 100, 5);
    expect((await store.top(2)).map((r) => [r.accountId, r.norm, r.at])).toEqual([
      [b, 1000, 15],
      [a, 800, 20],
    ]);
    expect(await store.entry(a)).toEqual({ accountId: a, norm: 800, at: 20 });
    expect(await store.entry("없음")).toBeNull();
    expect(await store.countAbove(800)).toBe(1);
    expect(await store.countAbove(100)).toBe(2);
  });
  it("동시에 여러 번 기부해도 모두 더해진다", async () => {
    const { store } = make();
    const a = "a-" + nanoid(6);
    const outs = await Promise.all(Array.from({ length: 10 }, (_, i) => store.donate(a, 100, 100, i)));
    expect((await store.entry(a))!.norm).toBe(1000);
    // 12/7 평생 누적 소각량도 빠짐없이 (HINCRBY — 응답마다 다른 값, 마지막은 합계)
    expect(await store.lifetime(a)).toBe(1000);
    expect(new Set(outs.map((o) => o.given)).size).toBe(10);
  });
  it("1위 바꿔 적기: 그 전 1위를 돌려준다 (같으면 같은 값)", async () => {
    const { store } = make();
    expect(await store.swapKing("x")).toBeNull();
    expect(await store.swapKing("x")).toBe("x");
    expect(await store.swapKing("y")).toBe("x");
  });
  it("판 번호", async () => {
    const { store } = make();
    expect(await store.version()).toBe(0);
    await store.setVersion(1234);
    expect(await store.version()).toBe(1234);
  });
  it("축복: 쿨타임 동안 하나만 · 받은 사람 · 쿨타임이 지나면 다시", async () => {
    const { store, tick } = make();
    tick?.(1000);
    expect(await store.claimBless(rec("b1", 1000), 1000)).toBe(true);
    expect(await store.claimBless(rec("b2", 1500), 1500)).toBe(false);
    expect((await store.bless(1500))?.id).toBe("b1");
    await store.giveBless("b1", ["p", "q"], 3600);
    expect(await store.hasBless("b1", "p")).toBe(true);
    expect(await store.hasBless("b1", "z")).toBe(false);
    const after = 1000 + 4 * 3600_000 + 1;
    tick?.(after);
    expect(await store.bless(after)).toBeNull();
    expect(await store.claimBless(rec("b3", after), after)).toBe(true);
    await store.clearBless();
    expect(await store.bless(after)).toBeNull();
  });
}

describe("MemoryStatueStore", () => contract(() => ({ store: new MemoryStatueStore() })));

describe("RedisStatueStore (가짜 연결)", () => {
  contract(() => {
    const f = fakeRedis();
    const store = new RedisStatueStore({ url: "https://example.invalid", token: "x" });
    Object.assign(store, { redis: f.client });
    return { store, tick: f.tick };
  });
  it("키: 점수 ZSET · 축복 받은 사람 SET", async () => {
    const f = fakeRedis();
    const store = new RedisStatueStore({ url: "https://example.invalid", token: "x" });
    Object.assign(store, { redis: f.client });
    await store.donate("a", 100, 100, 1);
    await store.giveBless("b1", ["a"], 60);
    expect(f.z.get(STATUE_KEYS.score)?.get("a")).toBe(100);
    expect(f.sets.get(STATUE_KEYS.to("b1"))?.has("a")).toBe(true);
  });
});

// 실제 Redis(일회용 DB)가 연결된 시험에서만 — 운영 키를 건드리지 않게 로컬에서는 건너뛴다
const conn = env.redis();
describe.skipIf(!conn)("RedisStatueStore (실제 Redis)", () => {
  // 순위 키(statue:score)는 그 DB의 진짜 판이라 쓰지 않는다 — 1분 뒤 사라지는 축복 명단만
  it("축복 받은 사람 왕복", async () => {
    const store = new RedisStatueStore(conn!);
    const a = "t-" + nanoid(10);
    const id = "t" + nanoid(8);
    await store.giveBless(id, [a], 60);
    expect(await store.hasBless(id, a)).toBe(true);
  });
});
