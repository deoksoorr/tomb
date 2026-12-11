import { describe, expect, it } from "vitest";
import type { PeerWhere, PeerYacht } from "@tomb/protocol";
import { MemoryYachtStore } from "../yacht/store";
import { isOpenSeaSpecies, speciesById } from "../forage/catalog";
import {
  buffById,
  COOK_WHERE_LABEL,
  COOK_WHERES,
  foodBasePrice,
  GRADE_QTY,
  ING_TAGS,
  isFnBuff,
  NOT_FOOD_IDS,
  OPEN_SEA_RECIPE_IDS,
  recipeById,
  RECIPES,
  tagsOf,
  type CosBuff,
} from "./catalog";
import { descOf } from "./copy";
import { buffDesc } from "./desc";
import { deckVerdict, yachtHasGrill } from "./spot";
import { hintLines, ingredientSource } from "./view";

// 12/10 요트 2차 먼바다 레시피 20개 (기본 5 · 고급 7 · 희귀 5 · 전설 3) + 선상 요리 7개 + 요리하는 곳 「선상 그릴」

const OPEN = OPEN_SEA_RECIPE_IDS.map((id) => recipeById(id)!);
const DECK = ["r_squidbutter", "r_skipjacktataki", "r_mahisteak", "r_marlinsteak", "r_snowcrabsteam", "r_swordskewer", "r_goldmarlinset"];

describe("먼바다 레시피 20", () => {
  it("등급 수 · 카탈로그 맨 뒤 · 기본만 처음부터 공개 · 선상 요리 7개", () => {
    expect(OPEN).toHaveLength(20);
    expect(RECIPES.slice(-20).map((r) => r.id)).toEqual(OPEN_SEA_RECIPE_IDS);
    const n = (g: string) => OPEN.filter((r) => r.grade === g).length;
    expect([n("basic"), n("adv"), n("rare"), n("legend")]).toEqual([5, 7, 5, 3]);
    for (const r of OPEN) expect(!!r.open, r.id).toBe(r.grade === "basic");
    expect(OPEN.filter((r) => r.deck).map((r) => r.id)).toEqual(DECK);
    // 선상 표시는 먼바다 레시피에만
    expect(RECIPES.filter((r) => r.deck).every((r) => OPEN_SEA_RECIPE_IDS.includes(r.id))).toBe(true);
  });

  it("재료: 먼바다 물고기 하나 이상 · 진짜 종 · 등급별 재료 수, 드문 재료(★3 이상)는 ×1", () => {
    for (const r of OPEN) {
      expect(r.ing.length, r.id).toBe(r.grade === "basic" ? 2 : 3);
      expect(r.ing.some((i) => typeof i === "string" && isOpenSeaSpecies(speciesById(i)!)), r.id).toBe(true);
      for (const [k, i] of r.ing.entries()) {
        const s = speciesById(i as string)!;
        expect(s, `${r.id} ${i}`).toBeTruthy();
        if (s.rarity >= 3) expect(r.qty[k], `${r.id} ${i}`).toBe(1);
      }
      expect(r.qty.length).toBe(r.ing.length);
      if (r.grade !== "legend" && !["r_hanchimulhoe", "r_bluefinsushi"].includes(r.id)) expect(r.qty, r.id).toEqual(GRADE_QTY[r.grade].slice(0, r.ing.length));
    }
  });

  it("고래상어·개복치는 요리 재료가 아니다 (레시피·재료 묶음 어디에도)", () => {
    expect(NOT_FOOD_IDS).toEqual(["os_whaleshark", "os_mola"]);
    for (const id of NOT_FOOD_IDS) {
      expect(RECIPES.some((r) => r.ing.includes(id)), id).toBe(false);
      expect(tagsOf(id), id).toEqual([]);
    }
  });

  it("재료 묶음: 먼바다 생선은 바다고기, 오징어·한치·대왕오징어·대게는 연체·갑각, 산갈치는 긴 물고기 (민물고기엔 없다)", () => {
    expect(ING_TAGS.seaFish).toEqual(expect.arrayContaining(["os_skipjack", "os_bluefin", "os_goldmarlin"]));
    expect(ING_TAGS.mollusk).toEqual(expect.arrayContaining(["os_squid", "os_hanchi", "os_giantsquid", "os_snowcrab"]));
    expect(ING_TAGS.eel).toContain("os_oarfish");
    expect(ING_TAGS.freshFish.some((id) => id.startsWith("os_"))).toBe(false);
    expect(ING_TAGS.seaFish.includes("os_squid")).toBe(false);
  });

  it("버프: 모두 사전에 있고, 한 요리 안에서 꾸미기 칸이 겹치지 않고 기능은 2개까지, 새 버프 둘(갈매기 맴돌기·게걸음)과 설명", () => {
    for (const r of OPEN) {
      const bs = r.buffs.map((b) => buffById(b));
      for (const [k, b] of bs.entries()) expect(b, `${r.id} ${r.buffs[k]}`).toBeTruthy();
      const slots = bs.filter((b) => !isFnBuff(b!)).map((b) => (b as CosBuff).slot);
      expect(new Set(slots).size, r.id).toBe(slots.length);
      expect(bs.filter((b) => isFnBuff(b!)).length, r.id).toBeLessThanOrEqual(2);
      expect(descOf(r.id).length, r.id).toBeGreaterThan(0);
    }
    expect(buffById("aura.gull")).toEqual({ id: "aura.gull", name: "갈매기 맴돌기", slot: "aura" });
    expect(buffById("walk.crab")).toEqual({ id: "walk.crab", name: "게걸음", slot: "walk" });
    expect(buffDesc("aura.gull")).toBe("머리 위를 갈매기가 맴돌아요");
    expect(buffDesc("walk.crab")).toBe("옆으로 종종 게걸음으로 걸어요");
    expect(recipeById("r_goldmarlinset")!.buffs).toContain("aura.gull");
    expect(recipeById("r_snowcrabsteam")!.buffs).toContain("walk.crab");
  });

  it("판매가 = 재료 파는 값 × 넣는 수 × 1.1 ÷ 성공 확률 (시안 카드 값 — 버프만 바꾼 넷도 값은 그대로)", () => {
    const price = Object.fromEntries(OPEN.map((r) => [r.id, foodBasePrice(r.id)]));
    expect(price).toMatchObject({ r_saurysalt: 24, r_flyingroe: 62, r_pollockstew: 110, r_bluefinsushi: 246, r_goldmarlinset: 1129, r_giantsquidink: 777, r_oarfishset: 1577 });
  });

  it("레시피 북 힌트: 먼바다 재료는 「먼바다 낚시」, 예전 레시피 힌트에는 먼바다가 끼지 않는다", () => {
    expect(ingredientSource("os_saury")).toBe("먼바다 낚시");
    for (const r of OPEN) for (const [k, l] of hintLines(r).entries()) if (isOpenSeaSpecies(speciesById(r.ing[k] as string)!)) expect(l.src, `${r.id} ${k}`).toBe("먼바다 낚시");
    for (const r of RECIPES.filter((x) => !OPEN_SEA_RECIPE_IDS.includes(x.id))) for (const l of hintLines(r)) expect(l.src, r.id).not.toContain("먼바다");
  });
});

describe("요리하는 곳 「선상 그릴」", () => {
  const w = (yacht?: PeerYacht & { anc?: true }, extra: Partial<PeerWhere> = {}): PeerWhere => ({ ch: 2, sid: 1, x: 0, y: 0, map: "sea", ...(yacht ? { yacht } : {}), ...extra });

  it("요트 갑판 위(주인·손님)면 그릴 확인으로, 배 밖·실내·접속 안 함은 안 된다", () => {
    expect(COOK_WHERES).toContain("deck");
    expect(COOK_WHERE_LABEL.deck).toBe("선상 그릴");
    expect(deckVerdict(w({ b: 4, nm: "배", n: 1, own: true }))).toBe("needGrill");
    expect(deckVerdict(w({ b: 4, nm: "배", n: 2 }))).toBe("needGrill");
    expect(deckVerdict(w())).toBe("notHere");
    expect(deckVerdict(w({ b: 4, nm: "배", n: 1 }, { away: true }))).toBe("notHere");
    expect(deckVerdict(undefined)).toBe("notInGame");
  });

  it("출항 중엔 닻을 내렸을 때(anc)만", () => {
    expect(deckVerdict(w({ b: 4, nm: "배", n: 1, sea: true }))).toBe("sailing");
    expect(deckVerdict(w({ b: 4, nm: "배", n: 1, sea: true, anc: true }))).toBe("needGrill");
  });

  it("그 칸 요트 갑판에 선상 그릴(yf_grill)이 놓여 있어야 한다", async () => {
    const store = new MemoryYachtStore();
    const base = { owner: "o1", ch: 2, berth: 4, design: "modern" as const, name: "", ownerName: "주인", paid: 0, others: 0, now: 1 };
    expect(await store.create({ id: "YachtAAAAAA1", ...base })).toBe("ok");
    expect(await yachtHasGrill(2, 4, store)).toBe(false);
    expect(await store.saveDeck("YachtAAAAAA1", [{ u: "a", i: "yf_grill", x: 3, y: 2, r: 0 }], 2)).toBe("ok");
    expect(await yachtHasGrill(2, 4, store)).toBe(true);
    expect(await yachtHasGrill(2, 5, store)).toBe(false);
    expect(await yachtHasGrill(3, 4, store)).toBe(false);
  });
});
