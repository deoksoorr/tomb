import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { autoPickIndex, cleanFavCards, FAV_CARD_IDS, FAV_CARD_MAX } from "./cardAuto";
import { normalize } from "./character";
import { RETIRED_CARDS, type CardId } from "./cards";
import { CharacterActionSchema } from "./schemas";
import { characterAction } from "./service";
import { getRpgStore, MemoryRpgStore } from "./store";

// 12/2 야근 빌딩 즐겨찾기 카드: 자동으로 고를 때 등급보다 먼저 · 계정(캐릭터)에 저장

describe("즐겨찾기 카드 자동 고르기", () => {
  it("즐겨찾기가 있으면 더 높은 등급보다 먼저", () => {
    // raise 일반 · resubmit 매직 · oneshot 전설
    expect(autoPickIndex(["raise", "resubmit", "oneshot"], {}, () => 0, new Set<CardId>(["raise"]))).toBe(0);
    expect(autoPickIndex(["raise", "resubmit", "oneshot"], {}, () => 0, new Set<CardId>(["resubmit", "quick"]))).toBe(1);
  });

  it("즐겨찾기가 여럿이면 그 안에서 등급 → 겹침 → 무작위", () => {
    expect(autoPickIndex(["raise", "resubmit", "oneshot"], {}, () => 0, new Set<CardId>(["raise", "resubmit"]))).toBe(1);
    // 같은 매직 갈래 카드 셋 중 즐겨찾기 둘 — 서리를 이미 골랐으면 서리
    expect(autoPickIndex(["brEmber", "brFrost", "brSoul"], { chill: 2 }, () => 0, new Set<CardId>(["brEmber", "brFrost"]))).toBe(1);
    expect(autoPickIndex(["raise", "health", "coffee"], {}, () => 0.999, new Set<CardId>(["raise", "health"]))).toBe(1);
  });

  it("세 장 안에 즐겨찾기가 없거나 비었으면 예전 그대로", () => {
    expect(autoPickIndex(["raise", "resubmit", "oneshot"], {}, () => 0, new Set<CardId>(["quick"]))).toBe(2);
    expect(autoPickIndex(["raise", "resubmit", "oneshot"], {}, () => 0, new Set<CardId>())).toBe(2);
    expect(autoPickIndex(["brEmber", "brFrost", "brSoul"], { soulQuick: 1 }, () => 0)).toBe(2);
  });
});

describe("즐겨찾기 카드 형식", () => {
  const parse = (ids: unknown) => CharacterActionSchema.safeParse({ type: "favCards", ids });
  it("아는·물러나지 않은 카드만, 겹치면 한 번, 최대 30장", () => {
    const ok = parse(["raise", "oneshot", "raise"]);
    expect(ok.success && ok.data.type === "favCards" && ok.data.ids).toEqual(["raise", "oneshot"]);
    expect(parse(["circular"]).success).toBe(false); // 물러난 카드
    expect(parse(["nope"]).success).toBe(false);
    expect(parse(FAV_CARD_IDS.slice(0, FAV_CARD_MAX)).success).toBe(true);
    expect(parse(FAV_CARD_IDS.slice(0, FAV_CARD_MAX + 1)).success).toBe(false);
    expect(FAV_CARD_IDS.some((id) => RETIRED_CARDS.has(id))).toBe(false);
  });

  it("저장값 정리: 깨진 값·물러난 카드·겹침을 걸러 낸다", () => {
    expect(cleanFavCards(null)).toEqual([]);
    expect(cleanFavCards(["raise", "cc", 3, "raise", "brSoul"])).toEqual(["raise", "brSoul"]);
    expect(normalize({ level: 3 }).favCards).toBeUndefined();
    expect(normalize({ level: 3, favCards: ["oneshot", "side"] }).favCards).toEqual(["oneshot"]);
  });
});

describe("즐겨찾기 카드 저장 (계정)", () => {
  it("메모리 저장소: JSON으로 저장했다 읽어도 그대로", async () => {
    const store = new MemoryRpgStore();
    const a = `fav-${nanoid(8)}`;
    await store.update(a, (s) => ({ state: { ...s, favCards: ["raise", "brSoul"] }, result: null }));
    expect((await store.get(a)).favCards).toEqual(["raise", "brSoul"]);
  });

  it("characterAction favCards → 화면 응답·저장소에 같이", async () => {
    const a = `fav-${nanoid(8)}`;
    const view = await characterAction(a, { type: "favCards", ids: ["oneshot", "chill"] });
    expect(view.character.favCards).toEqual(["oneshot", "chill"]);
    expect((await getRpgStore().get(a)).favCards).toEqual(["oneshot", "chill"]);
    const cleared = await characterAction(a, { type: "favCards", ids: [] });
    expect(cleared.character.favCards).toEqual([]);
  });
});
