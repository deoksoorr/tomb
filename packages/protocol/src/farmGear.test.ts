import { describe, expect, it } from "vitest";
import { FARM_GEAR, FARM_GEAR_IDS, FARM_SET_IDS, FARM_SET_NAME, farmGearOfTier, farmSetWorn, isFarmGearId } from "./seaFarm";
import { RAFT_GEAR, RAFT_GEAR_IDS, isRaftGearId, raftSetWorn, RAFT_SET_IDS } from "./raft";
import { isDyeableCosmetic, isShopListed, itemById, TITLE_IDS } from "./items";

// 12/9 바닷가 양식장 전용 코디 (seaFarm.ts FARM_GEAR — 좌대 코디 RAFT_GEAR와 같은 틀, 서로 따로)
describe("12/9 양식장 전용 코디", () => {
  it("일곱 점 · 단계·칸이 좌대 코디와 같은 짜임 · id는 겹치지 않는다", () => {
    expect(FARM_GEAR_IDS).toHaveLength(7);
    expect(FARM_GEAR.map((g) => [g.slot, g.tier])).toEqual(RAFT_GEAR.map((g) => [g.slot, g.tier]));
    for (const id of FARM_GEAR_IDS) {
      expect(RAFT_GEAR_IDS as readonly string[]).not.toContain(id);
      expect(isRaftGearId(id)).toBe(false);
      expect(isFarmGearId(id)).toBe(true);
    }
    for (const id of RAFT_GEAR_IDS) expect(isFarmGearId(id)).toBe(false);
    expect(farmGearOfTier("d7")).toEqual(["fm_buoycap"]);
    expect(farmGearOfTier("d30")).toEqual(["fm_apron", "fm_creel"]);
    expect(FARM_SET_IDS).toEqual(["fm_sowester", "fm_pearl", "fm_oilskin", "fm_netcape"]);
    expect(FARM_SET_NAME).toBe("은빛 물결");
  });

  it("카탈로그: farm 표시 · 상점에 없다 · 등급·값은 좌대 코디와 같다 · 염색 된다", () => {
    FARM_GEAR.forEach((g, i) => {
      const it = itemById(g.id)!;
      const raft = itemById(RAFT_GEAR[i].id)!;
      expect(it, g.id).toBeTruthy();
      expect(it).toMatchObject({ kind: "cosmetic", slot: g.slot, name: g.name, farm: true, grade: raft.grade, price: raft.price, durationMs: raft.durationMs });
      expect(it.raft).toBeUndefined();
      expect(isShopListed(it)).toBe(false);
      expect(isDyeableCosmetic(g.id)).toBe(true);
    });
  });

  it("영구 넷을 다 입어야 한 벌 · 좌대 한 벌과 따로", () => {
    expect(farmSetWorn([...FARM_SET_IDS, "fm_buoycap"])).toBe(true);
    expect(farmSetWorn(FARM_SET_IDS.slice(0, 3))).toBe(false);
    expect(farmSetWorn(RAFT_SET_IDS)).toBe(false);
    expect(raftSetWorn(FARM_SET_IDS)).toBe(false);
  });

  it("칭호 셋이 칭호 목록에 있다", () => {
    for (const id of ["t_farmReg", "t_farmNight", "t_farmLegend"]) expect(TITLE_IDS as readonly string[]).toContain(id);
  });
});
