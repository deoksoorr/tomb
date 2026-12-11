import { nanoid } from "nanoid";
import { afterAll, expect, it } from "vitest";
import { MARINA_BERTH_COUNT, YACHT_MOVE_COOLDOWN_MS } from "./catalog";
import type { NewYacht, YachtStore } from "./store";

// 12/9 요트 저장소 계약: MemoryYachtStore·RedisYachtStore가 똑같이 지켜야 하는 동작 (yacht-store.test.ts가 두 구현에 돌린다).
// seen = 휴면 정리가 읽는 주인 접속 기록 심기 (Redis는 Lua 안에서 계정 해시를 본다 — 메모리는 lastSeenAt 인자)

export type YachtKit = { make: () => YachtStore; seen?: (owner: string, at: number) => Promise<void>; cleanup?: (ids: string[]) => Promise<void> };

export function yachtStoreContract(kit: YachtKit) {
  const store = kit.make();
  const made: string[] = [];
  afterAll(async () => kit.cleanup?.(made));
  // 시험마다 다른 채널 (다른 시험 파일·앞 시험과 칸이 겹치지 않게 — 채널 1..10 중 뒤쪽부터 돈다)
  let chSeq = 0;
  const nextCh = () => 10 - (chSeq++ % 10);
  const base = (ch: number, berth: number, over: Partial<NewYacht> = {}): NewYacht => {
    const id = nanoid(12);
    made.push(id);
    return { id, owner: `o_${id}`, ownerName: "주인", name: "", ch, berth, design: "modern", paid: 50_000, others: 0, now: 1_000, ...over };
  };
  /** 그 채널의 빈 칸을 모두 비워 둔다 (앞 시험이 남긴 배) */
  const clear = async (ch: number) => {
    for (const y of await store.marina(ch)) await store.remove(y.id);
  };

  it("분양: 칸 배정과 만들기를 한 번에 — 같은 칸 동시 분양은 하나만, 같은 계정(id) 두 번은 exists", async () => {
    const ch = nextCh();
    await clear(ch);
    const a = base(ch, 3);
    const b = base(ch, 3);
    const r = await Promise.all([store.create(a), store.create(b)]);
    expect(r.filter((x) => x === "ok")).toHaveLength(1);
    expect(r.filter((x) => x === "berth_taken")).toHaveLength(1);
    const winner = r[0] === "ok" ? a : b;
    expect(await store.create({ ...winner, berth: 4 })).toBe("exists");
    const m = await store.marina(ch);
    expect(m.map((y) => [y.berth, y.id])).toEqual([[3, winner.id]]);
    const y = (await store.get(winner.id))!;
    expect(y).toMatchObject({ tier: 1, design: "modern", hull: null, accent: null, deck: [], paid: 50_000, ch, berth: 3, owner: winner.owner });
    // 다른 채널의 같은 칸은 따로
    const other = base(nextCh(), 3);
    await clear(other.ch);
    expect(await store.create(other)).toBe("ok");
  });

  it("단계: from이 맞을 때만, 낸 값에 더한다. 디자인·염색·이름·갑판", async () => {
    const ch = nextCh();
    await clear(ch);
    const n = base(ch, 1);
    await store.create(n);
    expect(await store.upgrade(n.id, 2, 3, 2_000, 200_000)).toBe(false);
    expect(await store.upgrade(n.id, 1, 2, 2_000, 100_000)).toBe(true);
    expect(await store.upgrade(n.id, 1, 2, 2_001, 100_000)).toBe(false);
    expect(await store.setDesign(n.id, "party", "trawler", 2_100)).toBe(false);
    expect(await store.setDesign(n.id, "modern", "catamaran", 2_100)).toBe(true);
    expect(await store.setDye(n.id, "hull", "#123456~g", 2_200)).toBe(true);
    expect(await store.setDye(n.id, "accent", "#abcdef", 2_200)).toBe(true);
    expect(await store.setName(n.id, "달빛호", 2_300)).toBe("");
    expect(await store.setName(n.id, "새벽호", 2_300)).toBe("달빛호");
    const y = (await store.get(n.id))!;
    expect(y).toMatchObject({ tier: 2, paid: 150_000, design: "catamaran", hull: "#123456~g", accent: "#abcdef", name: "새벽호" });
    expect(await store.setDye(n.id, "hull", null, 2_400)).toBe(true);
    expect((await store.get(n.id))!.hull).toBeNull();
    // 12/9 c = 가구 천 염색 색 (특수색 꼬리 포함) — 두 저장소가 그대로 돌려준다
    const deck = [{ u: "a", i: "yf_sunbed", x: 2, y: 1, r: 1, c: "#336699~g" }, { u: "b", i: "yf_palm", x: 5, y: 1, r: 0 }];
    const before = (await store.get(n.id))!.updatedAt;
    expect(await store.saveDeck(n.id, deck, 2_500, before - 1)).toBe("conflict");
    expect(await store.saveDeck(n.id, deck, 2_500, before)).toBe("ok");
    expect((await store.get(n.id))!.deck).toEqual(deck);
    expect(await store.saveDeck("nope_nope_xx", deck, 1)).toBe("no_yacht");
    // 12/9 선박용품점 장착 (gear): 없으면 필드 없음, 저장하면 같은 값으로 읽힌다, 빈 장착이면 다시 없음. updatedAt은 커진다
    expect((await store.get(n.id))!.gear).toBeUndefined();
    const u0 = (await store.get(n.id))!.updatedAt;
    expect(await store.setGear(n.id, { flag: "yg_pirate", decal: "yd_flame" }, 2_600)).toBe(true);
    const g1 = (await store.get(n.id))!;
    expect(g1.gear).toEqual({ flag: "yg_pirate", decal: "yd_flame" });
    expect(g1.updatedAt).toBeGreaterThanOrEqual(u0);
    expect((await store.marina(n.ch)).find((x) => x.id === n.id)?.gear).toEqual({ flag: "yg_pirate", decal: "yd_flame" });
    expect(await store.setGear(n.id, {}, 2_700)).toBe(true);
    expect((await store.get(n.id))!.gear).toBeUndefined();
    expect(await store.setGear("nope_nope_xx", { flag: "yg_pirate" }, 1)).toBe(false);
    expect(await store.setName("nope_nope_xx", "a", 1)).toBeNull();
  });

  it("칸 옮기기: 같은·다른 채널 빈 칸으로, 옛 칸은 빈다. 새 칸에 배가 있으면 taken, 자리가 바뀌었으면 changed, 7일 안 다시는 cooldown", async () => {
    const ch = nextCh();
    const ch2 = nextCh();
    await clear(ch);
    await clear(ch2);
    const a = base(ch, 5);
    const b = base(ch, 6);
    await store.create(a);
    await store.create(b);
    await store.setName(a.id, "그대로호", 1_500);
    const T = 10_000_000;
    const mv = (over: Partial<Parameters<YachtStore["move"]>[1]> = {}) => store.move(a.id, { fromCh: ch, fromBerth: 5, ch, berth: 3, now: T, cooldownMs: YACHT_MOVE_COOLDOWN_MS, ...over });
    expect(await mv({ berth: 6 })).toBe("taken");
    expect(await mv({ fromBerth: 4 })).toBe("changed");
    expect(await mv()).toBe("ok");
    expect((await store.marina(ch)).map((y) => y.berth)).toEqual([3, 6]);
    expect(await store.move(a.id, { fromCh: ch, fromBerth: 3, ch: ch2, berth: 1, now: T + 1000, cooldownMs: YACHT_MOVE_COOLDOWN_MS })).toBe("cooldown");
    expect(await store.move(a.id, { fromCh: ch, fromBerth: 3, ch: ch2, berth: 1, now: T + YACHT_MOVE_COOLDOWN_MS, cooldownMs: YACHT_MOVE_COOLDOWN_MS })).toBe("ok");
    expect((await store.marina(ch)).map((y) => y.berth)).toEqual([6]);
    const y = (await store.get(a.id))!;
    expect(y).toMatchObject({ ch: ch2, berth: 1, name: "그대로호", paid: 50_000, movedAt: T + YACHT_MOVE_COOLDOWN_MS });
    // 빈 옛 칸에는 바로 새 배가 들어올 수 있다
    expect(await store.create(base(ch, 5))).toBe("ok");
    expect(await store.move("nope_nope_xx", { fromCh: 1, fromBerth: 1, ch: 1, berth: 2, now: T, cooldownMs: 1 })).toBe("no_yacht");
  });

  it("두 배가 같은 빈 칸으로 동시에 옮기면 하나만", async () => {
    const ch = nextCh();
    await clear(ch);
    const a = base(ch, 1);
    const b = base(ch, 2);
    await store.create(a);
    await store.create(b);
    const r = await Promise.all([
      store.move(a.id, { fromCh: ch, fromBerth: 1, ch, berth: MARINA_BERTH_COUNT, now: 5, cooldownMs: 1 }),
      store.move(b.id, { fromCh: ch, fromBerth: 2, ch, berth: MARINA_BERTH_COUNT, now: 5, cooldownMs: 1 }),
    ]);
    expect(r.sort()).toEqual(["ok", "taken"]);
    expect((await store.marina(ch)).filter((y) => y.berth === MARINA_BERTH_COUNT)).toHaveLength(1);
  });

  it("휴면 정리: 주인·단계가 그대로이고 cutoff 전 접속일 때만, 한 번만. 돌려줄 기록이 남는다", async () => {
    const ch = nextCh();
    await clear(ch);
    const a = base(ch, 11);
    await store.create(a);
    const now = 50 * 86_400_000;
    const cutoff = now - 7 * 86_400_000;
    const seenOld = cutoff - 1000;
    await kit.seen?.(a.owner, seenOld);
    const input = { owner: a.owner, tier: 1 as const, ch, points: 50_000, cutoff, since: 0, lastSeenAt: seenOld, label: "칸", now, pendingKey: a.id };
    expect(await store.reclaim(a.id, { ...input, owner: "x" })).toBe("gone");
    expect(await store.reclaim(a.id, { ...input, tier: 2 })).toBe("changed");
    // 주인이 돌아왔으면 남긴다
    await kit.seen?.(a.owner, cutoff + 1000);
    expect(await store.reclaim(a.id, { ...input, lastSeenAt: cutoff + 1000 })).toBe("active");
    await kit.seen?.(a.owner, seenOld);
    expect(await store.reclaim(a.id, input)).toEqual({ points: 50_000 });
    expect(await store.reclaim(a.id, input)).toBe("gone");
    expect(await store.get(a.id)).toBeNull();
    expect(await store.marina(ch)).toEqual([]);
    expect(await store.pendingReclaims(a.id)).toEqual([{ at: now, points: 50_000, label: "칸" }]);
    await store.settleReclaim(a.id, now);
    expect(await store.pendingReclaims(a.id)).toEqual([]);
  });

  // ── 12/10 채널마다 한 척 (집처럼) ──

  it("12/10 채널마다 한 척: 같은 채널 둘째는 channel_owned, 본 척수(others)가 다르면 price_changed, 주인 색인(mine)은 채널 순", async () => {
    const ch = nextCh();
    const ch2 = nextCh();
    await clear(ch);
    await clear(ch2);
    const a = base(ch, 2);
    const owner = a.owner;
    expect(await store.create(a)).toBe("ok");
    // 같은 채널 다른 칸 (다른 id) → 거절
    expect(await store.create(base(ch, 3, { owner, others: 1 }))).toBe("channel_owned");
    // 다른 채널인데 척수를 0으로 봤으면 (그 사이 첫 배가 생김) → 값이 달라졌다
    expect(await store.create(base(ch2, 2, { owner, others: 0 }))).toBe("price_changed");
    const b = base(ch2, 2, { owner, others: 1, paid: 500_000 });
    expect(await store.create(b)).toBe("ok");
    expect((await store.mine(owner)).map((y) => [y.ch, y.id, y.paid])).toEqual(
      [
        [ch, a.id, 50_000],
        [ch2, b.id, 500_000],
      ].sort((x, y) => (x[0] as number) - (y[0] as number)),
    );
    // 다른 계정은 그 채널에 따로 산다
    expect(await store.create(base(ch, 4))).toBe("ok");
    expect((await store.mine(owner)).length).toBe(2);
    expect(await store.mine("o_nobody_here")).toEqual([]);
    // 지우면 색인에서도 빠져서 그 채널에 다시 살 수 있다 (척수 1로)
    await store.remove(a.id);
    expect((await store.mine(owner)).map((y) => y.id)).toEqual([b.id]);
    expect(await store.create(base(ch, 5, { owner, others: 1 }))).toBe("ok");
  });

  it("12/10 칸 옮기기: 같은 채널 안은 되고, 내 배가 있는 채널로는 channel_owned, 내 배 없는 채널로는 되고 색인도 옮긴다", async () => {
    const ch = nextCh();
    const ch2 = nextCh();
    const ch3 = nextCh();
    for (const c of [ch, ch2, ch3]) await clear(c);
    const a = base(ch, 1);
    const owner = a.owner;
    const b = base(ch2, 1, { owner, others: 1 });
    await store.create(a);
    await store.create(b);
    const T = 20_000_000;
    // 내 배가 있는 ch2로는 못 간다
    expect(await store.move(a.id, { fromCh: ch, fromBerth: 1, ch: ch2, berth: 3, now: T, cooldownMs: 1 })).toBe("channel_owned");
    expect((await store.get(a.id))!.ch).toBe(ch);
    // 같은 채널 안은 된다
    expect(await store.move(a.id, { fromCh: ch, fromBerth: 1, ch, berth: 2, now: T, cooldownMs: 1 })).toBe("ok");
    // 내 배가 없는 ch3으로는 된다 → 색인: ch3·ch2, ch는 비어서 새로 살 수 있다
    expect(await store.move(a.id, { fromCh: ch, fromBerth: 2, ch: ch3, berth: 2, now: T + 10, cooldownMs: 1 })).toBe("ok");
    expect((await store.mine(owner)).map((y) => y.ch).sort((x, y) => x - y)).toEqual([ch2, ch3].sort((x, y) => x - y));
    expect(await store.create(base(ch, 6, { owner, others: 1 }))).toBe("price_changed");
    expect(await store.create(base(ch, 6, { owner, others: 2 }))).toBe("ok");
    expect((await store.mine(owner)).length).toBe(3);
  });

  it("12/10 휴면 정리: 한 주인의 배 둘이 같은 시각에 빠져도 돌려줄 기록은 따로 (pendingKey 하나에 두 줄), 색인도 빈다", async () => {
    const ch = nextCh();
    const ch2 = nextCh();
    await clear(ch);
    await clear(ch2);
    const a = base(ch, 2);
    const owner = a.owner;
    const b = base(ch2, 2, { owner, others: 1, paid: 500_000 });
    await store.create(a);
    await store.create(b);
    const now = 60 * 86_400_000;
    const cutoff = now - 7 * 86_400_000;
    await kit.seen?.(owner, cutoff - 1000);
    const input = { owner, tier: 1 as const, cutoff, since: 0, lastSeenAt: cutoff - 1000, label: "칸", now, pendingKey: a.id };
    expect(await store.reclaim(a.id, { ...input, ch, points: 50_000 })).toEqual({ points: 50_000 });
    expect(await store.reclaim(b.id, { ...input, ch: ch2, points: 500_000 })).toEqual({ points: 500_000 });
    expect(await store.mine(owner)).toEqual([]);
    const rows = await store.pendingReclaims(a.id);
    expect(rows.map((r) => r.points).sort((x, y) => x - y)).toEqual([50_000, 500_000]);
    expect(new Set(rows.map((r) => r.at)).size).toBe(2);
    for (const r of rows) await store.settleReclaim(a.id, r.at);
    expect(await store.pendingReclaims(a.id)).toEqual([]);
  });
}
