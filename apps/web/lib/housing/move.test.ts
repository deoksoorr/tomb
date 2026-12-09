import { CAMP_LOTS, caravanDesignOf } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { forgetFriendCard, friendCard } from "../friendCard";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { campBuyCost, campYardCost, houseLabel, houseValue, HOUSING_CHANNELS, MOVE_COOLDOWN_MS, moveQuote, sameMoveKind, seaPlotCost, villagePlotCost, type CampHomeKind } from "./catalog";
import { buyCampHome, buyCottage, buyPlot, getHouseStore, houseIdFor, houseRank, moveHouse, myHouse, postGuest, saveLayout, upgradePlot, upgradeYard, village } from "./service";
import { MemoryHouseStore } from "./store";
import type { HouseLayout } from "./types";

// 12/9 이사: 같은 종류 집 안에서 빈 자리로 (집 안팎 그대로, 자리만). 값 = 이전비(집값 50%) + 더 비싼 자리면 차액. 7일에 한 번.
// 메모리 저장소 — 실제 Redis Lua는 housing-redis.test (이사 계약)

const conn = env.redis();
const lotOf = (kind: CampHomeKind, grade?: string, nth = 0) => CAMP_LOTS.filter((l) => l.kind === kind && (!grade || l.grade === grade))[nth]!.lot;
const FALLS = lotOf("caravan", "falls");
const FOREST = lotOf("caravan", "forest");
const FOREST2 = lotOf("caravan", "forest", 1);
const RIVER = lotOf("caravan", "river");
const PENSION = lotOf("pension");
const PENSION2 = lotOf("pension", undefined, 1);

describe("이사 값 (카탈로그)", () => {
  it("집값 = 그 자리에서 지금 단계까지 사는 값, 이전비 = 50% (10P 올림), 더 비싼 자리면 차액 (싼 자리는 돌려주지 않는다)", () => {
    expect(houseValue({ lot: 3, tier: "wide" }, false)).toBe(villagePlotCost("wide", false));
    expect(houseValue({ zone: "sea", lot: 3, tier: "manor" }, true)).toBe(seaPlotCost("manor", true));
    // 카라반 숲 쪽 앞마당 2단계 = 9,000 + 13,500, 폭포 앞 = 13,500 + 20,250
    expect(houseValue({ zone: "camp", lot: FOREST, tier: "small", camp: { yard: 2 } }, false)).toBe(22_500);
    expect(houseValue({ zone: "camp", lot: FALLS, tier: "small", camp: { yard: 2 } }, false)).toBe(campBuyCost(FALLS, false) + campYardCost(FALLS, 2));
    expect(moveQuote({ zone: "camp", lot: FOREST, tier: "small", camp: { yard: 2 } }, FALLS, false)).toEqual({ fee: 11_250, diff: 11_250, total: 22_500 });
    expect(moveQuote({ zone: "camp", lot: FALLS, tier: "small", camp: { yard: 2 } }, FOREST, false)).toEqual({ fee: 16_880, diff: 0, total: 16_880 });
    // 마을·포구는 자리와 상관없이 같은 값 → 차액 0
    expect(moveQuote({ lot: 3, tier: "manor" }, 9, false).diff).toBe(0);
    expect(moveQuote({ lot: 3, tier: "small" }, 9, false).fee).toBe(Math.ceil(villagePlotCost("small", false) / 20) * 10);
  });

  it("같은 종류만: 카라반↔카라반, 펜션↔펜션 (마을·포구는 늘 같은 종류)", () => {
    expect(sameMoveKind("camp", FOREST, FALLS)).toBe(true);
    expect(sameMoveKind("camp", PENSION, PENSION2)).toBe(true);
    expect(sameMoveKind("camp", FOREST, PENSION)).toBe(false);
    expect(sameMoveKind("camp", PENSION, lotOf("rural"))).toBe(false);
    expect(sameMoveKind("village", 1, 9)).toBe(true);
  });
});

describe.skipIf(!!conn)("이사 (서비스)", () => {
  const accounts = getAccounts();
  async function account(pts: number): Promise<string> {
    const id = nanoid();
    await accounts.earn(id, "flower", kstDay());
    const now = (await accounts.get(id, kstDay(), Date.now())).points;
    await accounts.adjustPoints(id, pts - now);
    await accounts.visit(id, Date.now(), true);
    return id;
  }
  const points = async (id: string) => (await accounts.get(id, kstDay(), Date.now())).points;
  let chSeq = 0;
  const nextCh = () => (chSeq++ % HOUSING_CHANNELS) + 1;

  it("마을 집: 터 크기·배치·바닥·벽지·외관·이름·좋아요·방명록 그대로, 번지만 바뀐다. 이전비 = 집값 50%, 옛 번지는 비고 새 번지에 선다", async () => {
    const store = new MemoryHouseStore();
    const a = await account(400_000);
    const ch = nextCh();
    await buyPlot(store, a, "달빛 서재", "어서 와요", "주인", 2, ch);
    await upgradePlot(store, a, "wide", ch);
    const id = houseIdFor(a);
    const layout: HouseLayout = { items: [{ u: "a1", i: "floor_lamp", x: 2, y: 3, r: 0 }], floor: "floor_wood", wall: "wall_paper" };
    for (const it of ["floor_wood", "wall_paper", "floor_lamp"]) await store.addItem({ village: id, sea: houseIdFor(a, "sea"), camp: houseIdFor(a, "camp") }, "village", it, 9);
    await saveLayout(store, a, "wide", layout, ch);
    const guest = await account(0);
    await store.like(id, guest, kstDay());
    await postGuest(store, id, guest, "손님", "놀러 왔어요");
    const before = (await store.get(id))!;
    expect(before.layout.items.map((p) => p.i)).toEqual(["floor_lamp"]);
    expect(before.likes).toBe(1);
    const p0 = await points(a);
    const r = await moveHouse(store, a, "village", ch, 7);
    const fee = Math.ceil(villagePlotCost("wide", false) / 20) * 10;
    expect(r.paid).toBe(fee);
    expect(p0 - (await points(a))).toBe(fee);
    expect(r.from).toEqual({ ch, lot: 2 });
    const after = (await store.get(id))!;
    expect(after.lot).toBe(7);
    expect(after.ch).toBe(ch);
    // 자리·이사 시각 말고는 그대로
    expect({ ...after, lot: before.lot, movedAt: undefined }).toEqual({ ...before, movedAt: undefined });
    const movedAt = after.movedAt;
    expect(movedAt).toBeGreaterThan(0);
    expect((await store.guestbook(id, false)).map((g) => g.text)).toEqual(["놀러 왔어요"]);
    const v = await village(store, ch);
    expect(v.houses.map((h) => h.lot)).toEqual([7]);
    // 옛 번지에 다른 사람이 바로 분양받을 수 있다
    const b = await account(400_000);
    expect((await buyPlot(store, b, "새 집", "", "이웃", 2, ch)).house?.lot).toBe(2);
    // 값표: 이사 7일 제한 · 지금 집값
    expect(r.house.prices?.move).toMatchObject({ value: villagePlotCost("wide", false), fee, readyAt: movedAt! + MOVE_COOLDOWN_MS });
  });

  it("카라반 숲 쪽(앞마당 2) → 폭포 앞: 이전비 + 차액, 낸 값 기록(paid)에 차액만 더한다. 디자인·앞마당·기본 가구 그대로", async () => {
    const store = new MemoryHouseStore();
    const a = await account(200_000);
    const ch = nextCh();
    await buyCampHome(store, a, "", "", "주인", FOREST, ch);
    await upgradeYard(store, a, ch);
    const id = houseIdFor(a, "camp");
    const before = (await store.get(id))!;
    const look = caravanDesignOf(FOREST, before.camp?.design);
    const p0 = await points(a);
    const r = await moveHouse(store, a, "camp", ch, FALLS, "caravan");
    expect(r.paid).toBe(22_500);
    expect(p0 - (await points(a))).toBe(22_500);
    const after = (await store.get(id))!;
    expect(after.paid).toBe(before.paid! + 11_250);
    expect(after.camp).toMatchObject({ kind: "caravan", yard: 2 });
    expect(caravanDesignOf(FALLS, after.camp?.design)).toEqual(look);
    expect(after.layout).toEqual(before.layout);
    expect(after.score).toBe(before.score);
    // 다시 싼 자리로 (7일 뒤): 이전비만, 차액은 돌려주지 않는다
    const p1 = await points(a);
    const later = Date.now() + MOVE_COOLDOWN_MS + 1_000;
    const r2 = await moveHouse(store, a, "camp", ch, RIVER, "caravan", later);
    expect(r2.paid).toBe(moveQuote({ zone: "camp", lot: FALLS, tier: "small", camp: { yard: 2 } }, RIVER, false).fee);
    expect(p1 - (await points(a))).toBe(r2.paid);
    expect((await store.get(id))!.paid).toBe(before.paid! + 11_250);
  });

  it("같은 종류만: 카라반 → 펜션 터·다른 NPC 창은 막고 포인트는 그대로", async () => {
    const store = new MemoryHouseStore();
    const a = await account(200_000);
    const ch = nextCh();
    await buyCampHome(store, a, "", "", "주인", FOREST, ch);
    const p0 = await points(a);
    await expect(moveHouse(store, a, "camp", ch, PENSION, "caravan")).rejects.toMatchObject({ code: "WRONG_KIND" });
    await expect(moveHouse(store, a, "camp", ch, FOREST2, "pension")).rejects.toMatchObject({ code: "WRONG_KIND", message: expect.stringContaining("언젠가 씨") });
    // 마을 집이 없으면 마을 이사는 없다
    await expect(moveHouse(store, a, "village", ch, 5)).rejects.toMatchObject({ code: "NO_HOUSE" });
    await expect(moveHouse(store, a, "camp", ch, FOREST, "caravan")).rejects.toMatchObject({ code: "SAME_LOT" });
    expect(await points(a)).toBe(p0);
  });

  it("펜션 → 다른 채널 펜션 (채널을 넘어도 된다). 옛 채널 캠핑장엔 안 보이고 새 채널에 선다", async () => {
    const store = new MemoryHouseStore();
    const a = await account(200_000);
    const ch = nextCh();
    const ch2 = (ch % HOUSING_CHANNELS) + 1;
    await buyCampHome(store, a, "솔바람", "", "주인", PENSION, ch);
    await moveHouse(store, a, "camp", ch2, PENSION2, "pension");
    expect((await village(store, ch, Date.now(), "camp")).houses).toEqual([]);
    expect((await village(store, ch2, Date.now(), "camp")).houses.map((h) => [h.lot, h.name])).toEqual([[PENSION2, "솔바람"]]);
  });

  it("포구 오두막: 터만 바뀌고 겉모습·시작 가구 그대로", async () => {
    const store = new MemoryHouseStore();
    const a = await account(200_000);
    const ch = nextCh();
    await buyCottage(store, a, "파도집", "", "주인", 1, ch, "small", "blue");
    const before = (await store.get(houseIdFor(a, "sea")))!;
    const p0 = await points(a);
    const r = await moveHouse(store, a, "sea", ch, 4);
    expect(p0 - (await points(a))).toBe(Math.ceil(seaPlotCost("small", false) / 20) * 10);
    expect(r.house.house).toMatchObject({ zone: "sea", lot: 4, style: "blue", layout: before.layout });
  });

  it("동시 경쟁: 두 사람이 같은 빈 자리로 동시에 이사 — 한 사람만, 다른 사람은 LOT_TAKEN에 낸 포인트 그대로 돌려받는다", async () => {
    const store = new MemoryHouseStore();
    const ch = nextCh();
    const [a, b] = [await account(200_000), await account(200_000)];
    await buyPlot(store, a, "가", "", "가", 1, ch);
    await buyPlot(store, b, "나", "", "나", 3, ch);
    const [pa, pb] = [await points(a), await points(b)];
    const got = await Promise.allSettled([moveHouse(store, a, "village", ch, 5), moveHouse(store, b, "village", ch, 5)]);
    expect(got.filter((g) => g.status === "fulfilled")).toHaveLength(1);
    const lost = got.find((g) => g.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ code: "LOT_TAKEN" });
    const fee = Math.ceil(villagePlotCost("small", false) / 20) * 10;
    expect((pa - (await points(a))) + (pb - (await points(b)))).toBe(fee);
    const v = await village(store, ch);
    expect(v.houses.map((h) => h.lot).sort()).toEqual(got[0].status === "fulfilled" ? [3, 5] : [1, 5]);
    // 이사와 분양이 겹쳐도 한 채만
    const c = await account(200_000);
    const got2 = await Promise.allSettled([moveHouse(store, got[0].status === "fulfilled" ? b : a, "village", ch, 6), buyPlot(store, c, "다", "", "다", 6, ch)]);
    expect(got2.filter((g) => g.status === "fulfilled")).toHaveLength(1);
    expect((await village(store, ch)).houses.filter((h) => h.lot === 6)).toHaveLength(1);
  });

  it("7일 제한: 이사한 지 7일 안에는 막고(포인트 그대로), 7일이 지나면 된다", async () => {
    const store = new MemoryHouseStore();
    const a = await account(400_000);
    const ch = nextCh();
    await buyPlot(store, a, "집", "", "주인", 1, ch);
    const t0 = Date.now();
    await moveHouse(store, a, "village", ch, 2, undefined, t0);
    const p = await points(a);
    await expect(moveHouse(store, a, "village", ch, 3, undefined, t0 + MOVE_COOLDOWN_MS - 3_600_000)).rejects.toMatchObject({ code: "MOVE_COOLDOWN", message: expect.stringContaining("1시간 뒤") });
    await expect(moveHouse(store, a, "village", ch, 3, undefined, t0 + 86_400_000)).rejects.toMatchObject({ message: expect.stringContaining("6일 뒤") });
    expect(await points(a)).toBe(p);
    expect((await moveHouse(store, a, "village", ch, 3, undefined, t0 + MOVE_COOLDOWN_MS)).house.house?.lot).toBe(3);
  });

  it("포인트 부족: NOT_ENOUGH_POINTS, 집은 그대로", async () => {
    const store = new MemoryHouseStore();
    const a = await account(200_000);
    const ch = nextCh();
    await buyCampHome(store, a, "", "", "주인", FOREST, ch);
    await accounts.adjustPoints(a, -(await points(a)) + 100);
    await expect(moveHouse(store, a, "camp", ch, FALLS, "caravan")).rejects.toMatchObject({ code: "NOT_ENOUGH_POINTS" });
    expect((await store.get(houseIdFor(a, "camp")))!.lot).toBe(FOREST);
    expect(await points(a)).toBe(100);
  });

  it("참조 이전: 집 id 그대로라 친구 창 자리 이름·랭킹 자리 이름이 새 자리로", async () => {
    const store = getHouseStore();
    const a = await account(400_000);
    const ch = HOUSING_CHANNELS;
    const free = [...Array(12)].map((_, i) => i + 1);
    const taken = new Set((await village(store, ch)).houses.map((h) => h.lot));
    const [l1, l2] = free.filter((l) => !taken.has(l));
    await buyPlot(store, a, "참조 집", "", "주인", l1, ch);
    await friendCard(a);
    await moveHouse(store, a, "village", ch, l2);
    forgetFriendCard(a);
    const card = await friendCard(a);
    expect(card?.house).toMatchObject({ id: houseIdFor(a), label: houseLabel({ ch, lot: l2 }) });
    const rank = await houseRank(store, "all", a, 300);
    expect([...rank.rows, rank.mine].find((r) => r?.me)?.sub).toContain(houseLabel({ ch, lot: l2 }));
    expect((await myHouse(store, a)).house?.id).toBe(houseIdFor(a));
    await store.remove(houseIdFor(a));
  });
});
