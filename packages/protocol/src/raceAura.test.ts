import { describe, expect, it } from "vitest";
import { CHAMP_ITEM_IDS, CHAIR_REWARD, DEEP_RACE_REWARD, isChampItem, isRaceAura, isShopListed, itemById, LOOK_MAX_PARTS, RACE_AURA, RACE_AURA_IDS, raceAuraIds, raceAuraOf, sanitizeLook } from "./items";
import { CHAMP_BOARDS } from "./constants";

// 12/5 레이스 오라 칸 (raceAura): 레이스 1위 오라는 모두 아이템 대여, 일반 오라와 따로 낀다

describe("레이스 오라 칸", () => {
  it("일반 오라와 레이스 오라를 함께 낀다 (부위마다 하나 — 레이스 오라 둘이면 앞의 것)", () => {
    expect(sanitizeLook(["aura_firefly", "race_points"])).toEqual(["aura_firefly", "race_points"]);
    expect(sanitizeLook(["race_duo", "chair_aura_gold", "aura_snow"])).toEqual(["race_duo", "aura_snow"]);
    const full = ["hat_cat", "neck_scarf", "kd_coat", "back_wings", "hand_lantern", "aura_firefly", "chair_aura_stamp", "feet_flowers", "pet_ghost", "nc_sky", "np_wood"];
    expect(new Set(full.map((id) => itemById(id)?.slot)).size).toBe(11);
    expect(sanitizeLook(full)).toEqual(full);
    // 12/5 동료 물고기 칸(mate)까지 12, 12/17 말풍선 칸(bubble)까지 13
    expect(LOOK_MAX_PARTS).toBe(13);
  });

  it("레이스 오라는 전부 1위 보상: 상점에 없고 값 0, 전용 모자 목록(CHAMP_ITEM_IDS)과 따로", () => {
    expect([...RACE_AURA_IDS].sort()).toEqual(["chair_aura_ember", "chair_aura_gold", "chair_aura_stamp", "dp_aura_duo", "dp_aura_glow", "dp_aura_ink", "race_duo", "race_fish", "race_kills", "race_points", "race_trio"]);
    for (const id of RACE_AURA_IDS) {
      const it = itemById(id)!;
      expect(it).toMatchObject({ kind: "cosmetic", slot: "raceAura", price: 0 });
      expect(isShopListed(it)).toBe(false);
      expect(isRaceAura(id)).toBe(true);
      expect(isChampItem(id)).toBe(false);
      expect(CHAMP_ITEM_IDS).not.toContain(id);
      // 착용 증서 길이: 레이스 오라 id는 독대 오라보다 길지 않게
      expect(id.length).toBeLessThanOrEqual(16);
    }
    expect(isRaceAura("aura_firefly")).toBe(false);
    expect(CHAMP_ITEM_IDS).toContain("champ_crown");
  });

  it("레이스마다 랭킹 오라 + 다관왕 오라 한 벌 (각각 대신 그 하나만)", () => {
    expect(raceAuraOf("weekly", ["points"])).toBe("race_points");
    expect(raceAuraOf("weekly", ["huntKills"])).toBe("race_kills");
    expect(raceAuraOf("weekly", ["fish"])).toBe("race_fish");
    expect(raceAuraOf("weekly", ["points", "fish"])).toBe("race_duo");
    expect(raceAuraOf("weekly", ["huntKills", "fish", "huntKills"])).toBe("race_duo");
    expect(raceAuraOf("weekly", [...CHAMP_BOARDS])).toBe("race_trio");
    expect(raceAuraOf("weekly", [])).toBeNull();
    expect(raceAuraOf("weekly", ["normal"])).toBeNull();
    expect(raceAuraOf("chair", ["normal"])).toBe(CHAIR_REWARD.normal.aura);
    expect(raceAuraOf("chair", ["hell"])).toBe(CHAIR_REWARD.hell.aura);
    expect(raceAuraOf("chair", ["normal", "hell"])).toBe(CHAIR_REWARD.duo.aura);
    expect(raceAuraIds("weekly")).toEqual(["race_points", "race_kills", "race_fish", "race_duo", "race_trio"]);
    expect(raceAuraIds("chair").sort()).toEqual(["chair_aura_ember", "chair_aura_gold", "chair_aura_stamp"]);
    // 12/5 심해 레이스: 깊이 · 결재권자 피해량 · 2관왕
    expect(raceAuraOf("deep", ["depth"])).toBe(DEEP_RACE_REWARD.depth.aura);
    expect(raceAuraOf("deep", ["boss"])).toBe(DEEP_RACE_REWARD.boss.aura);
    expect(raceAuraOf("deep", ["depth", "boss"])).toBe(DEEP_RACE_REWARD.duo.aura);
    expect(raceAuraIds("deep").sort()).toEqual(["dp_aura_duo", "dp_aura_glow", "dp_aura_ink"]);
    // 모든 레이스 오라 id는 실제 레이스 오라 칸 아이템
    for (const race of Object.keys(RACE_AURA) as (keyof typeof RACE_AURA)[]) for (const id of raceAuraIds(race)) expect(isRaceAura(id)).toBe(true);
  });
});
