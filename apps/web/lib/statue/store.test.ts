import { nanoid } from "nanoid";
import { describe, expect, it, vi } from "vitest";
import { env } from "../env";
import type { BlessRecord } from "./rules";
import { MemoryStatueStore, RedisStatueStore, STATUE_KEYS, STATUE_SYNC_MS, type StatueStore } from "./store";

// 12/7 기부 동상 저장소 계약 (12/16 순위 = 누적 기부 금액 · 10분마다 평생 소각량 전체로 맞추기): 메모리 · Redis(가짜 연결 — 쓰는 명령만 흉내) · Redis(실제 일회용 DB가 있을 때만)

/** 기부 동상 저장소가 쓰는 Redis 명령만 흉내 낸 가짜 (자동 직렬화 끔과 같이 값은 문자열·숫자, HMGET은 배열) */
function fakeRedis() {
  const str = new Map<string, { v: string; exp: number }>();
  const z = new Map<string, Map<string, number>>();
  const h = new Map<string, Map<string, string>>();
  const sets = new Map<string, Set<string>>();
  let clock = 0;
  const calls = { zadd: 0, hgetall: 0 };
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
    zcard: async (k: string) => z.get(k)?.size ?? 0,
    zadd: async (k: string, o: { gt?: boolean }, ...ms: { score: number; member: string }[]) => {
      calls.zadd++;
      for (const { score, member } of ms) {
        const cur = zs(k).get(member);
        if (!o.gt || cur === undefined || score > cur) zs(k).set(member, score);
      }
      return ms.length;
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
    hgetall: async (k: string) => {
      calls.hgetall++;
      // 자동 직렬화를 끄면 평평한 배열 (빈 해시는 null)
      const m = h.get(k);
      return m?.size ? [...m].flat() : null;
    },
    hmget: async (k: string, ...fs: string[]) => fs.map((f) => h.get(k)?.get(f) ?? null),
    getset: async (k: string, v: string) => {
      const prev = live(k)?.v ?? null;
      str.set(k, { v, exp: 0 });
      return prev;
    },
    get: async (k: string) => live(k)?.v ?? null,
    set: async (k: string, v: string, o?: { nx?: boolean; px?: number; ex?: number }) => {
      if (o?.nx && live(k)) return null;
      str.set(k, { v, exp: o?.px ? clock + o.px : o?.ex ? clock + o.ex * 1000 : 0 });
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
  return { client: { ...cmd, pipeline }, tick: (ms: number) => (clock = ms), z, h, str, sets, calls };
}

const rec = (id: string, at: number, cool = 4 * 3600_000): BlessRecord => ({ id, buff: "walk", by: "왕", byId: "k", at, until: at + 30 * 60_000, coolUntil: at + cool });

function contract(make: () => { store: StatueStore; tick?: (ms: number) => void }) {
  it("기부: 누적 금액이 더해지고(줄지 않는다), 도달 시각은 마지막 기부 · 높은 순 · 위 사람 수", async () => {
    const { store } = make();
    const [a, b, c] = ["a-" + nanoid(6), "b-" + nanoid(6), "c-" + nanoid(6)];
    expect(await store.donate(a, 500, 10)).toEqual({ score: 500, given: 500 });
    expect(await store.donate(a, 300, 20 + 30 * 86_400_000)).toEqual({ score: 800, given: 800 });
    expect(await store.lifetime(a)).toBe(800);
    expect(await store.lifetime("없음")).toBe(0);
    await store.donate(b, 1000, 15);
    await store.donate(c, 100, 5);
    expect((await store.top(2)).map((r) => [r.accountId, r.score, r.at])).toEqual([
      [b, 1000, 15],
      [a, 800, 20 + 30 * 86_400_000],
    ]);
    expect(await store.entry(a)).toEqual({ accountId: a, score: 800, at: 20 + 30 * 86_400_000 });
    expect(await store.entry("없음")).toBeNull();
    expect(await store.countAbove(800)).toBe(1);
    expect(await store.countAbove(100)).toBe(2);
  });
  it("동시에 여러 번 기부해도 모두 더해진다", async () => {
    const { store } = make();
    const a = "a-" + nanoid(6);
    const outs = await Promise.all(Array.from({ length: 10 }, (_, i) => store.donate(a, 100, i)));
    expect((await store.entry(a))!.score).toBe(1000);
    // 12/7 평생 누적 소각량도 빠짐없이 (HINCRBY — 응답마다 다른 값, 마지막은 합계)
    expect(await store.lifetime(a)).toBe(1000);
    expect(new Set(outs.map((o) => o.given)).size).toBe(10);
  });
  it("맞추기: 평생 소각량만 있던 옛 기록도 처음 읽을 때 순위에 들어간다", async () => {
    const { store } = make();
    const [a, b] = ["a-" + nanoid(6), "b-" + nanoid(6)];
    await store.addLifetime(a, 3000);
    await store.addLifetime(b, 500);
    expect((await store.top(5)).map((r) => [r.accountId, r.score])).toEqual([
      [a, 3000],
      [b, 500],
    ]);
    expect(await store.countAbove(500)).toBe(1);
  });
  it("맞추기: 첫 기부도 옛 기록을 먼저 맞춘 뒤 더한다", async () => {
    const { store } = make();
    const a = "a-" + nanoid(6);
    await store.addLifetime(a, 2000);
    expect(await store.donate(a, 100, 1)).toEqual({ score: 2100, given: 2100 });
    expect((await store.entry(a))!.score).toBe(2100);
  });
  it("맞추기: 평생 소각량에만 들어간 값(옛 버전 서버 기부·개발용 더하기)은 10분 안에 순위에 따라잡는다", async () => {
    const { store, tick } = make();
    let t = 1_000_000;
    const at = (ms: number) => {
      t = ms;
      tick?.(ms);
    };
    Object.assign(store, { clock: () => t });
    at(t);
    const b = "b-" + nanoid(6);
    await store.donate(b, 500, 1);
    await store.addLifetime(b, 9000);
    at(t + STATUE_SYNC_MS - 1);
    expect((await store.entry(b))!.score).toBe(500); // 아직 10분 전
    at(t + 1);
    // Redis는 처음 맞춘 뒤로 뒤에서 맞춘다 (요청을 기다리게 하지 않는다)
    await vi.waitFor(async () => expect((await store.entry(b))!.score).toBe(9500));
    expect(await store.donate(b, 100, 2)).toEqual({ score: 9600, given: 9600 });
    // 맞추기는 줄이지 않는다 (큰 쪽)
    at(t + STATUE_SYNC_MS);
    expect((await store.entry(b))!.score).toBe(9600);
  });
  it("맞추기: 옛 기록이 없으면 빈 순위 그대로", async () => {
    const { store } = make();
    expect(await store.top(3)).toEqual([]);
    expect(await store.entry("없음")).toBeNull();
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
  const redisStore = (f: ReturnType<typeof fakeRedis>) => {
    const store = new RedisStatueStore({ url: "https://example.invalid", token: "x" });
    Object.assign(store, { redis: f.client });
    return store;
  };
  it("키: 순위 statue:total ZSET · 옛 감소 점수 statue:score는 읽지도 쓰지도 않는다 · 축복 받은 사람 SET", async () => {
    const f = fakeRedis();
    f.z.set(STATUE_KEYS.score, new Map([["old", 99_999]])); // 12/16 전 감소 점수 (남겨 둔다)
    const store = redisStore(f);
    await store.donate("a", 100, 1);
    await store.giveBless("b1", ["a"], 60);
    expect(STATUE_KEYS.total).toBe("statue:total");
    expect(f.z.get(STATUE_KEYS.total)?.get("a")).toBe(100);
    expect(f.z.get(STATUE_KEYS.score)).toEqual(new Map([["old", 99_999]]));
    expect((await store.top(5)).map((r) => r.accountId)).toEqual(["a"]);
    expect(f.sets.get(STATUE_KEYS.to("b1"))?.has("a")).toBe(true);
  });
  it("맞추기: 여러 인스턴스가 동시에 읽고 기부해도 10분에 한 번만 (잠금 NX EX), 맞추는 중 기부도 빠지지 않는다", async () => {
    const f = fakeRedis();
    // 12/16 전 실서버 모양: 평생 소각량 HASH만 (값은 문자열)
    f.h.set(STATUE_KEYS.given, new Map([["p", "5000"], ["q", "1200"], ["r", "0"]]));
    const stores = Array.from({ length: 4 }, () => redisStore(f));
    const reads = await Promise.all([
      ...stores.map((s) => s.top(3)),
      ...stores.map((s) => s.entry("q")),
      stores[1].donate("q", 300, 7),
      stores[2].donate("s", 50, 8),
      stores[3].countAbove(0),
    ]);
    expect(f.calls.hgetall).toBe(1);
    expect(f.calls.zadd).toBe(1);
    expect(f.str.get(STATUE_KEYS.totalInit)?.v).toBe("done");
    expect(f.str.get(STATUE_KEYS.totalSync)?.exp).toBe(STATUE_SYNC_MS); // 잠금은 10분 동안 남는다 (그동안 아무도 다시 맞추지 않는다)
    expect(Object.fromEntries(f.z.get(STATUE_KEYS.total)!)).toEqual({ p: 5000, q: 1500, s: 50 });
    expect(reads.length).toBe(11);
    // 같은 인스턴스는 다시 묻지 않고, 새 인스턴스는 표시 키만 보고 넘어간다
    await stores[0].top(3);
    await redisStore(f).top(3);
    expect(f.calls.hgetall).toBe(1);
    expect((await redisStore(f).top(3)).map((r) => [r.accountId, r.score])).toEqual([
      ["p", 5000],
      ["q", 1500],
      ["s", 50],
    ]);
  });
  it("맞추기: 10분이 지나면 잠금을 잡은 한 곳만 다시 (그 사이 평생 소각량만 늘어난 것을 따라잡는다)", async () => {
    const f = fakeRedis();
    f.h.set(STATUE_KEYS.given, new Map([["p", "100"]]));
    let t = 0;
    const stores = Array.from({ length: 3 }, () => {
      const st = redisStore(f);
      Object.assign(st, { clock: () => t });
      return st;
    });
    await Promise.all(stores.map((s) => s.top(1)));
    expect(f.calls.hgetall).toBe(1);
    f.h.get(STATUE_KEYS.given)!.set("p", "900"); // 배포 순간 옛 버전 서버가 받은 기부
    t = STATUE_SYNC_MS;
    f.tick(STATUE_SYNC_MS);
    await Promise.all(stores.map((s) => s.top(1))); // 처음 맞춘 뒤로는 기다리지 않는다 (뒤에서 맞춘다)
    await vi.waitFor(async () => expect((await stores[0].entry("p"))!.score).toBe(900));
    expect(f.calls.hgetall).toBe(2);
  });
  it("맞추기: 처음 맞추기를 다른 곳이 하는 중이면 그 판(init)이 생길 때까지 기다린다", async () => {
    const f = fakeRedis();
    f.h.set(STATUE_KEYS.given, new Map([["p", "10"]]));
    await f.client.set(STATUE_KEYS.totalSync, "1", { nx: true });
    const store = redisStore(f);
    const p = store.top(1);
    // 잠금 쥔 곳이 옮기기를 끝낸 것처럼
    setTimeout(() => {
      f.z.set(STATUE_KEYS.total, new Map([["p", 10]]));
      void f.client.set(STATUE_KEYS.totalInit, "done");
    }, 150);
    expect((await p).map((r) => [r.accountId, r.score])).toEqual([["p", 10]]);
    expect(f.calls.hgetall).toBe(0);
  });
  it("맞추기: 첫 맞추기가 실패하면 잠금을 풀고 다음 요청에서 다시", async () => {
    const f = fakeRedis();
    f.h.set(STATUE_KEYS.given, new Map([["p", "10"]]));
    const store = redisStore(f);
    const real = f.client.hgetall;
    Object.assign(f.client, { hgetall: async () => Promise.reject(new Error("끊김")) });
    await expect(store.top(1)).rejects.toThrow("끊김");
    expect(f.str.has(STATUE_KEYS.totalSync)).toBe(false);
    Object.assign(f.client, { hgetall: real });
    expect((await store.top(1)).map((r) => r.score)).toEqual([10]);
  });
});

// 실제 Redis(일회용 DB)가 연결된 시험에서만 — 운영 키를 건드리지 않게 로컬에서는 건너뛴다
const conn = env.redis();
describe.skipIf(!conn)("RedisStatueStore (실제 Redis)", () => {
  // 순위 키(statue:total·statue:score)는 그 DB의 진짜 판이라 쓰지 않는다 — 1분 뒤 사라지는 축복 명단만
  it("축복 받은 사람 왕복", async () => {
    const store = new RedisStatueStore(conn!);
    const a = "t-" + nanoid(10);
    const id = "t" + nanoid(8);
    await store.giveBless(id, [a], 60);
    expect(await store.hasBless(id, a)).toBe(true);
  });
});
