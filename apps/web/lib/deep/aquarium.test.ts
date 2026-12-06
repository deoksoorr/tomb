import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { FURNITURE, furnitureById, isExclusiveFurniture } from "../housing/catalog";
import { STATE_MAX } from "../housing/states";
import { buyFurniture, buyPlot, getHouseStore, housePair, saveLayout, sellFurniture, setHouseState } from "../housing/service";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { AQ_DEFS, AQ_IDS, AQ_MINIS, AQ_MOB_IDS, AQ_STATE_MAX, aqCheckPicks, aqDecode, aqEncode, aqFishOwned } from "./aquaCatalog";
import { aquaBuy, aquaFill, aquaShop, aquaTank } from "./aquarium";
import { deepGain, deepMet } from "./state";

// 12/5 달물결 심해 수족관 가구: 표·미니어처 고르기 규칙 + 메모리 저장소로 사기·넣기 (실제 Redis는 건드리지 않는다)
const conn = env.redis();

describe("수족관 표 (기획서 숫자)", () => {
  it("값·크기·미니어처 수: 어항 300 1×1 1마리 · 벽 수족관 800 2×1 3마리 · 대형 수조 2,000 3×2 5마리 (12/6 값 올림)", () => {
    expect(AQ_IDS.map((id) => [AQ_DEFS[id].pearls, AQ_DEFS[id].w, AQ_DEFS[id].h, AQ_DEFS[id].minis])).toEqual([
      [300, 1, 1, 1],
      [800, 2, 1, 3],
      [2000, 3, 2, 5],
    ]);
  });
  it("가구 정의: 포인트 값 0 · 진주 값 · 네 방향 · 가구점·아무 가구 고르기에서 빠진다 · 상태(미니어처 비트)가 남는다", () => {
    for (const id of AQ_IDS) {
      const f = furnitureById(id)!;
      expect(f).toMatchObject({ price: 0, pearl: AQ_DEFS[id].pearls, spin: true, w: AQ_DEFS[id].w, h: AQ_DEFS[id].h, use: "수조 들여다보기" });
      expect(isExclusiveFurniture(f)).toBe(true);
      expect(STATE_MAX[id]).toBe(AQ_STATE_MAX);
    }
    expect(FURNITURE.filter((f) => f.pearl).length).toBe(3);
  });
  it("미니어처 비트 번호는 고정 (다른 몬스터 표에 몬스터가 끼어도 이미 고른 미니어처가 바뀌지 않는다)", () => {
    expect(AQ_MINIS.slice(0, 13).map((m) => m.id)).toEqual([
      "ds_paper_ghost",
      "ds_jelly_intern",
      "ds_cooler_golem",
      "ds_vest_ghost",
      "ds_barnacle_lead",
      "ds_lifeguard",
      "ds_janitor",
      "ds_bujang",
      "mf:sardine",
      "mf:jelly",
      "mf:angler",
      "mf:seahorse",
      "mf:turtle",
    ]);
    expect(new Set(AQ_MINIS.map((m) => m.id)).size).toBe(AQ_MINIS.length);
    expect(AQ_MINIS.every((m) => !m.name.startsWith("ds_"))).toBe(true);
  });
  it("미니어처 비트: 넣고 빼도 같은 목록 (표 순서), 모르는 id는 빠진다", () => {
    const ids = [AQ_MINIS[3].id, AQ_MINIS[0].id, "mf:turtle", "ds_없음"];
    const v = aqEncode(ids);
    expect(aqDecode(v)).toEqual([AQ_MINIS[0].id, AQ_MINIS[3].id, "mf:turtle"]);
    expect(aqDecode(AQ_STATE_MAX).length).toBe(AQ_MINIS.length);
    expect(aqDecode(0)).toEqual([]);
    expect(Number.isSafeInteger(AQ_STATE_MAX)).toBe(true);
  });
  it("고르기 상한 1·3·5, 잡은 몬스터·가진 물고기만", () => {
    const caught = AQ_MOB_IDS.slice(0, 6);
    expect(aqCheckPicks("aq_bowl", caught.slice(0, 1), caught, [])).toMatchObject({ ok: true });
    expect(aqCheckPicks("aq_bowl", caught.slice(0, 2), caught, [])).toMatchObject({ ok: false });
    expect(aqCheckPicks("aq_wall", caught.slice(0, 3), caught, [])).toMatchObject({ ok: true });
    expect(aqCheckPicks("aq_wall", caught.slice(0, 4), caught, [])).toMatchObject({ ok: false });
    expect(aqCheckPicks("aq_big", caught.slice(0, 5), caught, [])).toMatchObject({ ok: true });
    expect(aqCheckPicks("aq_big", caught.slice(0, 6), caught, [])).toMatchObject({ ok: false });
    // 같은 것을 두 번 보내도 한 마리
    expect(aqCheckPicks("aq_bowl", [caught[0], caught[0]], caught, [])).toMatchObject({ ok: true });
    // 못 잡은 몬스터 · 없는 물고기
    expect(aqCheckPicks("aq_big", [AQ_MOB_IDS[7]], caught, [])).toMatchObject({ ok: false });
    expect(aqCheckPicks("aq_big", ["mf:jelly"], caught, [])).toMatchObject({ ok: false });
    expect(aqCheckPicks("aq_big", ["mf:jelly"], caught, ["jelly"])).toMatchObject({ ok: true });
    expect(aqCheckPicks("aq_big", [], caught, [])).toEqual({ ok: true, value: 0 });
  });
  it("가진 꾸미기 → 동료 물고기 종 (색 변형 mf_종_c1까지 같은 종)", () => {
    expect(aqFishOwned(["hat_santa", "mf_jelly", "mf_turtle_c2", "mf_sardinex"])).toEqual(["jelly", "turtle"]);
  });
});

describe.skipIf(!!conn)("수족관 사기·넣기 (메모리 저장소)", () => {
  const houses = getHouseStore();
  const rpg = getRpgStore();
  const accounts = getAccounts();

  async function newAcct(points = 50_000): Promise<string> {
    const id = nanoid();
    await accounts.earn(id, "flower", kstDay());
    const now = (await accounts.get(id, kstDay(), Date.now())).points;
    await accounts.adjustPoints(id, points - now);
    return id;
  }
  const pearls = async (a: string) => (await rpg.get(a)).dp?.pr ?? 0;
  const give = (a: string, n: number) => rpg.update(a, (s) => ({ state: { ...s, dp: deepGain(s.dp, n) }, result: null }));
  async function withHouse(): Promise<string> {
    const a = await newAcct();
    await buyPlot(houses, a, "수족관 집", "", "주인");
    return a;
  }

  it("집이 없으면 거절 (진주는 그대로)", async () => {
    const a = await newAcct();
    await give(a, 1000);
    expect((await aquaShop(a)).house).toBe(false);
    await expect(aquaBuy(a, "aq_bowl")).rejects.toMatchObject({ code: "NO_HOUSE" });
    expect(await pearls(a)).toBe(1000);
  });

  it("진주가 모자라면 거절, 있으면 값만큼 빼고 가구 가방 +1", async () => {
    const a = await withHouse();
    await give(a, 500);
    await expect(aquaBuy(a, "aq_wall")).rejects.toMatchObject({ code: "NO_PEARLS" });
    expect(await pearls(a)).toBe(500);
    const pts0 = (await accounts.get(a, kstDay(), Date.now())).points;
    const r = await aquaBuy(a, "aq_bowl");
    expect(r.pearls).toBe(200);
    expect(await pearls(a)).toBe(200);
    expect(r.furn.find((x) => x.id === "aq_bowl")?.have).toBe(1);
    const bag = await houses.inventory(housePair(a), "village");
    expect(bag.have.aq_bowl).toBe(1);
    // 포인트는 그대로 (진주로만)
    expect((await accounts.get(a, kstDay(), Date.now())).points).toBe(pts0);
  });

  it("가구 가방에 못 넣으면 진주를 돌려준다", async () => {
    const a = await withHouse();
    await give(a, 2100);
    const broken = Object.assign(Object.create(Object.getPrototypeOf(houses)), houses, { addItem: async () => "no_house" as const });
    await expect(aquaBuy(a, "aq_big", { houses: broken })).rejects.toMatchObject({ code: "NO_HOUSE" });
    expect(await pearls(a)).toBe(2100);
    const throwing = Object.assign(Object.create(Object.getPrototypeOf(houses)), houses, {
      addItem: async () => {
        throw new Error("redis down");
      },
    });
    await expect(aquaBuy(a, "aq_big", { houses: throwing })).rejects.toThrow("redis down");
    expect(await pearls(a)).toBe(2100);
  });

  it("포인트 가구점 길로는 못 사고, 되팔 수도 없다", async () => {
    const a = await withHouse();
    await expect(buyFurniture(houses, a, "aq_bowl")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await give(a, 300);
    await aquaBuy(a, "aq_bowl");
    await expect(sellFurniture(houses, a, "aq_bowl")).rejects.toMatchObject({ code: "PEARL_ITEM" });
  });

  it("놓은 수조에 미니어처 넣기: 집주인만 · 잡은 것만 · 칸 수까지, 손님도 같은 미니어처를 본다", async () => {
    const a = await withHouse();
    const guest = await newAcct();
    await give(a, 800);
    await aquaBuy(a, "aq_wall");
    const my = (await houses.get(housePair(a).village))!;
    const r = await saveLayout(houses, a, my.tier, { ...my.layout, items: [...my.layout.items, { u: "aq1", i: "aq_wall", x: 1, y: 1, r: 4 }] });
    const hid = r.house!.id;
    const mobs = AQ_MOB_IDS.slice(0, 4);
    await rpg.update(a, (s) => ({ state: { ...s, dp: deepMet(s.dp, mobs) }, result: null }));
    const own = async () => ["mf_jelly"];
    // 못 잡은 몬스터 · 칸 넘침 · 손님
    await expect(aquaFill(a, hid, "aq1", [AQ_MOB_IDS[6]], { ownedItems: own })).rejects.toMatchObject({ code: "BAD_PICK" });
    await expect(aquaFill(a, hid, "aq1", mobs, { ownedItems: own })).rejects.toMatchObject({ code: "BAD_PICK" });
    await expect(aquaFill(guest, hid, "aq1", [mobs[0]], { ownedItems: own })).rejects.toMatchObject({ code: "FORBIDDEN" });
    // 아무나 바꾸는 가구 상태 길로는 못 바꾼다
    await expect(setHouseState(houses, hid, "aq1", 1)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const v = await aquaFill(a, hid, "aq1", [mobs[1], "mf:jelly"], { ownedItems: own });
    expect(v.picks).toEqual([mobs[1], "mf:jelly"]);
    const seen = await aquaTank(guest, hid, "aq1");
    expect(seen).toMatchObject({ item: "aq_wall", picks: [mobs[1], "mf:jelly"], mine: false, fish: [] });
    expect(seen.caught).toEqual(mobs);
    // 모두 빼기
    expect((await aquaFill(a, hid, "aq1", [], { ownedItems: own })).picks).toEqual([]);
    expect((await aquaTank(a, hid, "aq1", { ownedItems: own })).picks).toEqual([]);
  });
});
