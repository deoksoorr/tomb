import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { APT_FLOOR_SKINS, APT_SKINS, APT_WALL_SKINS, shopGroups } from "./aptSkins";
import { CAMP_PRICE_UP_1212_IDS, DEFAULT_FLOOR, DEFAULT_WALL, FURNITURE, furnitureById, isFloorSkin, isWallSkin, PRICE_UP_1212_IDS, sellPrice } from "./catalog";
import { placedScore } from "./layout";
import { buyFurniture, buyPlot, saveLayout, sellFurniture } from "./service";
import { MemoryHouseStore } from "./store";

// 12/12 「요즘 아파트 인테리어」 바닥 15 · 벽지 15

/** 운영자 확정 값 (시안 표 그대로) */
const PRICE: Record<string, number> = {
  floor_apt_herring_oak: 2_600, floor_apt_whitewash: 1_800, floor_apt_walnut: 2_400, floor_apt_terrazzo: 2_200, floor_apt_concrete: 1_600,
  floor_apt_porcelain: 2_000, floor_apt_calacatta: 3_800, floor_apt_hex: 1_700, floor_apt_herring_marble: 4_000, floor_apt_vinyl: 1_500,
  floor_apt_slate: 2_400, floor_apt_carpet: 1_600, floor_apt_chevron: 2_800, floor_apt_checker: 3_400, floor_apt_cork: 1_500,
  wall_apt_white: 1_500, wall_apt_greige: 1_500, wall_apt_sage: 1_700, wall_apt_terracotta: 2_200, wall_apt_slat: 2_600,
  wall_apt_tambour: 2_400, wall_apt_marble: 3_800, wall_apt_concrete: 2_000, wall_apt_subway: 1_800, wall_apt_navy: 2_800,
  wall_apt_pinkbeige: 2_200, wall_apt_black: 3_400, wall_apt_linen: 2_000, wall_apt_greentile: 2_600, wall_apt_cove: 4_000,
};
const PREMIUM = ["floor_apt_calacatta", "floor_apt_herring_marble", "floor_apt_checker", "wall_apt_marble", "wall_apt_black", "wall_apt_cove"];

describe("아파트 바닥·벽지 (카탈로그)", () => {
  it("바닥 15 · 벽지 15, 가구점 바닥·벽지 갈래에 있고 id가 안 겹친다", () => {
    expect(APT_FLOOR_SKINS).toHaveLength(15);
    expect(APT_WALL_SKINS).toHaveLength(15);
    expect(new Set(FURNITURE.map((f) => f.id)).size).toBe(FURNITURE.length);
    for (const s of APT_SKINS) {
      const f = furnitureById(s.id)!;
      expect(f).toBeDefined();
      expect([f.category, f.line, f.w, f.h]).toEqual(["skin", "apt", 1, 1]);
      expect(f.skin === "floor" ? isFloorSkin(f.id) : isWallSkin(f.id)).toBe(true);
      expect(f.ghost || f.petShop || f.boriOnly || f.officeShop || f.campOnly || f.pearl).toBeFalsy();
    }
  });
  it("값은 표 그대로(12/12 값 올리기 목록에 없다), 일반 1,500~2,800 · 고급 3,400~4,000, 점수 = 값 ÷ 80", () => {
    for (const s of APT_SKINS) {
      const f = furnitureById(s.id)!;
      expect(PRICE_UP_1212_IDS.has(f.id) || CAMP_PRICE_UP_1212_IDS.has(f.id)).toBe(false);
      expect(f.price).toBe(PRICE[f.id]);
      expect(f.score).toBe(Math.round(f.price / 80));
      expect(!!f.premium).toBe(PREMIUM.includes(f.id));
      if (f.premium) expect(f.price).toBeGreaterThanOrEqual(3_400);
      else expect(f.price >= 1_500 && f.price <= 2_800).toBe(true);
      expect(f.price).toBeLessThanOrEqual(4_000);
    }
    expect(Math.min(...APT_SKINS.map((s) => s.score))).toBe(19);
    expect(Math.max(...APT_SKINS.map((s) => s.score))).toBe(50);
  });
  it("펜션 「헤링본 마루」와 이름이 다르다", () => {
    expect(furnitureById("floor_apt_herring_oak")!.name).toBe("헤링본 오크 마루");
    const names = FURNITURE.map((f) => f.name);
    expect(new Set(names.filter((n) => APT_SKINS.some((s) => s.name === n))).size).toBe(30);
    expect(names.filter((n) => n === "헤링본 오크 마루")).toHaveLength(1);
  });
  it("가구점 묶음: [바닥]·[벽지] 탭은 「새로 나온 …」 먼저, 그다음 「기존 …」 · 다른 갈래는 묶음 없이", () => {
    const skin = FURNITURE.filter((f) => f.category === "skin" && !f.campOnly);
    // 바닥·벽지 갈래는 모두 바닥이나 벽지 (가구점 두 탭에 빠짐없이 나뉜다)
    expect(skin.every((f) => f.skin === "floor" || f.skin === "wall")).toBe(true);
    for (const [kind, noun] of [["floor", "바닥"], ["wall", "벽지"]] as const) {
      const list = skin.filter((f) => f.skin === kind);
      const g = shopGroups(list);
      expect(g.map((x) => [x.title, x.items.length])).toEqual([
        [`새로 나온 ${noun}`, 15],
        [`기존 ${noun}`, list.length - 15],
      ]);
      expect(g[1].items.every((f) => f.line !== "apt")).toBe(true);
    }
    const furn = FURNITURE.filter((f) => f.category === "furniture");
    expect(shopGroups(furn)).toEqual([{ key: "all", title: "", items: furn }]);
  });
  it("바닥·벽지를 입히면 꾸밈 점수에 더해진다", () => {
    const f = furnitureById("floor_apt_herring_marble")!;
    const w = furnitureById("wall_apt_cove")!;
    expect(placedScore({ items: [], floor: f.id, wall: w.id })).toBe(f.score + w.score);
    expect(placedScore({ items: [], floor: DEFAULT_FLOOR, wall: DEFAULT_WALL })).toBe(0);
  });
});

describe.skipIf(!!env.redis())("아파트 바닥·벽지 (서비스·메모리 저장소)", () => {
  const accounts = getAccounts();
  async function account(points: number): Promise<string> {
    const id = nanoid();
    await accounts.earn(id, "flower", kstDay());
    const now = (await accounts.get(id, kstDay(), Date.now())).points;
    await accounts.adjustPoints(id, points - now);
    await accounts.visit(id, Date.now(), true);
    return id;
  }
  const pts = async (id: string) => (await accounts.get(id, kstDay(), Date.now())).points;

  it("사기 → 입히기(점수) → 치우고 되팔기 (정가 절반)", async () => {
    const store = new MemoryHouseStore();
    const F = "floor_apt_herring_oak";
    const W = "wall_apt_cove";
    const a = await account(60_000);
    await buyPlot(store, a, "아파트", "", "주인", null, 1);
    const before = await pts(a);
    await buyFurniture(store, a, F);
    await buyFurniture(store, a, W);
    expect(await pts(a)).toBe(before - 2_600 - 4_000);
    const saved = await saveLayout(store, a, "small", { items: [], floor: F, wall: W }, 1);
    expect([saved.house!.layout.floor, saved.house!.layout.wall]).toEqual([F, W]);
    expect(saved.house!.placedScore).toBe(33 + 50);
    await expect(sellFurniture(store, a, F)).rejects.toMatchObject({ code: "PLACED" });
    await saveLayout(store, a, "small", { items: [], floor: DEFAULT_FLOOR, wall: W }, 1);
    const sold = await sellFurniture(store, a, F);
    expect(sold.refunded).toBe(sellPrice(furnitureById(F)!));
    expect(sold.refunded).toBe(1_300);
  });
});
