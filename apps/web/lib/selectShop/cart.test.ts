import { describe, expect, it } from "vitest";
import {
  SELECT_WAVE2_IDS,
  isAvatarBody,
  isRideablePet,
  isShopListed,
  itemById,
  ITEMS,
  MUNGNYANG_PETS,
  permanentPrice,
  petPrice,
  rideSpeed,
  sanitizeLook,
  SELECT_BODIES,
  selectBody,
  alleyBody,
  ZOO_SHOP_PETS,
  lookWithPetFallback,
} from "@tomb/protocol";
import { addDays, dayStartMs, gameDay, weekOfDay } from "../gameDay";
import { bungeoSpotOf, bungeoWindow, isBungeoDay } from "../bungeo/schedule";
import { BUNGEO_GOODS } from "../bungeo/schedule";
import { SUNKEN_POOL } from "../forage/sunken";
import { CHEST_COSMETICS } from "../rpg/setGearRoll";
import { COSMETIC_DROPS } from "../rpg/catalog";
import { SEASON_DROPS } from "../seasonShop/schedule";
import { XMAS_BOX_TABLE } from "../xmas/box";
import { isGiftItem } from "../gifts";
import { ghostStock } from "../sea/ghostShip";
import { resellKindBlock } from "../resell";
import { QUEST_REWARDS } from "../forage/quests/catalog";
import { itemLookValue } from "../lookScore";
import {
  isSelectDay,
  SELECT_CALLS,
  SELECT_CALLER,
  SELECT_CHANCE,
  SELECT_FIRST_DAY,
  SELECT_GOODS,
  SELECT_MAPS,
  SELECT_OPEN_MS,
  SELECT_SPOTS,
  SELECT_WAVE2_OPEN,
  selectCalls,
  selectCallsDue,
  selectNear,
  selectOpenSlot,
  selectOpenSpot,
  selectSlotOf,
  selectUpcoming,
} from "./schedule";

// 11/29 비밀 수레 「밤의 셀렉트숍」: 일정(하루 30% · 밤 8시~새벽 1시 중 1시간 30분 · 주 1회 보장 · 붕어빵 수레와 안 겹침) · 자리 · 판매 목록 · 다른 판매처 제외

const HOUR = 3_600_000;
/** 첫날부터 2년 */
const DAYS = Array.from({ length: 730 }, (_, i) => addDays(SELECT_FIRST_DAY, i));
const SLOTS = DAYS.map((d) => selectSlotOf(d)).filter((s) => !!s);

describe("일정 — 씨앗 = 게임 날짜 (서버·모든 채널·운영자 일정이 같은 값)", () => {
  it("같은 날짜는 언제 물어도 같은 회차 (결정적)", () => {
    for (const d of DAYS.slice(0, 60)) expect(JSON.stringify(selectSlotOf(d))).toBe(JSON.stringify(selectSlotOf(d)));
  });
  it("첫날 전에는 열지 않는다", () => {
    for (let i = 1; i <= 30; i++) expect(isSelectDay(addDays(SELECT_FIRST_DAY, -i))).toBe(false);
  });
  it("나오는 날은 대략 하루 30% (주 1회 보장 때문에 조금 더) — 2년에 28~40%", () => {
    const rate = SLOTS.length / DAYS.length;
    expect(rate).toBeGreaterThan(SELECT_CHANCE - 0.02);
    expect(rate).toBeLessThan(SELECT_CHANCE + 0.1);
  });
  it("모든 주(월요일 새벽 5시부터 7일)에 적어도 한 번", () => {
    // 첫 주(첫날이 든 주)부터 100주 — 주마다 7일을 다 본다
    for (let i = 0, w = weekOfDay(SELECT_FIRST_DAY); i < 100; i++, w = addDays(w, 7)) {
      const n = Array.from({ length: 7 }, (_, k) => addDays(w, k)).filter(isSelectDay).length;
      expect(n, w).toBeGreaterThan(0);
    }
  });
  it("여는 시간은 1시간 30분, 밤 8시(게임 날짜 +15시간) ~ 새벽 1시(+20시간) 안, 10분 단위", () => {
    for (const s of SLOTS) {
      const start = dayStartMs(s.day);
      expect(s.closesAt - s.opensAt).toBe(SELECT_OPEN_MS);
      expect(s.opensAt).toBeGreaterThanOrEqual(start + 15 * HOUR);
      expect(s.closesAt).toBeLessThanOrEqual(start + 20 * HOUR);
      expect((s.opensAt - start) % (10 * 60_000)).toBe(0);
      // 같은 게임 날짜 안
      expect(gameDay(s.closesAt - 1)).toBe(s.day);
    }
  });
  it("붕어빵 수레와 겹치지 않는다: 같은 날이면 붕어빵 수레가 여는 밤 10시 전에 닫고, 다른 맵", () => {
    const both = SLOTS.filter((s) => isBungeoDay(s.day));
    expect(both.length).toBeGreaterThan(0);
    for (const s of both) {
      expect(s.closesAt).toBeLessThanOrEqual(bungeoWindow(s.day).opensAt);
      expect(s.spot.map).not.toBe(bungeoSpotOf(s.day).map);
    }
    // 전날 붕어빵 수레(새벽 2시까지)와도 시간이 안 겹친다 (게임 날짜가 새벽 5시에 바뀐다)
    for (const s of SLOTS) {
      const prev = addDays(s.day, -1);
      if (isBungeoDay(prev)) expect(bungeoWindow(prev).closesAt).toBeLessThanOrEqual(s.opensAt);
    }
  });
  it("세 맵이 고루 나오고, 자리는 그 맵 후보 중 하나", () => {
    const per = new Map<string, number>();
    for (const s of SLOTS) per.set(s.spot.map, (per.get(s.spot.map) ?? 0) + 1);
    for (const m of SELECT_MAPS) expect(per.get(m) ?? 0, m).toBeGreaterThan(SLOTS.length * 0.2);
    const used = new Set(SLOTS.map((s) => s.spot.id));
    for (const sp of SELECT_SPOTS) expect(used.has(sp.id), sp.id).toBe(true);
  });
  it("맵마다 후보 자리 2~3곳, id는 겹치지 않는다", () => {
    for (const m of SELECT_MAPS) {
      const n = SELECT_SPOTS.filter((s) => s.map === m).length;
      expect(n, m).toBeGreaterThanOrEqual(2);
      expect(n, m).toBeLessThanOrEqual(3);
    }
    expect(new Set(SELECT_SPOTS.map((s) => s.id)).size).toBe(SELECT_SPOTS.length);
  });
  it("열린 시각에만 selectOpenSlot · 여는 시각 1분 전·닫는 시각엔 닫힘", () => {
    const s = SLOTS[0]!;
    expect(selectOpenSlot(s.opensAt - 60_000)).toBeNull();
    expect(selectOpenSlot(s.opensAt)?.spot.id).toBe(s.spot.id);
    expect(selectOpenSlot(s.closesAt - 1)?.day).toBe(s.day);
    expect(selectOpenSlot(s.closesAt)).toBeNull();
    expect(selectOpenSpot(s.opensAt + 60_000)?.id).toBe(s.spot.id);
  });
  it("개발 강제 자리는 시각과 상관없이 그 자리 (운영은 서버·화면이 늘 null을 넘긴다)", () => {
    expect(selectOpenSpot(0, "cStream")?.map).toBe("camp");
    expect(selectOpenSpot(0, "nope")).toBeNull();
  });
  it("구매 자리: 같은 맵 · 64px 안", () => {
    const sp = SELECT_SPOTS[0];
    expect(selectNear(sp, { map: sp.map, x: sp.x + 30, y: sp.y + 24 })).toBe(true);
    expect(selectNear(sp, { map: sp.map, x: sp.x + 80, y: sp.y })).toBe(false);
    expect(
      selectNear(sp, {
        map: sp.map === "camp" ? "sea" : "camp",
        x: sp.x,
        y: sp.y,
      }),
    ).toBe(false);
    expect(selectNear(null, { map: sp.map, x: sp.x, y: sp.y })).toBe(false);
    expect(selectNear(sp, null)).toBe(false);
  });
  it("운영자 일정: 다음 회차들 (지금 열린 것부터)", () => {
    const s = SLOTS[3]!;
    const up = selectUpcoming(s.opensAt + 1, 4);
    expect(up[0].day).toBe(s.day);
    expect(up).toHaveLength(4);
    for (let i = 1; i < up.length; i++) expect(up[i].opensAt).toBeGreaterThan(up[i - 1].opensAt);
  });
});

describe("지나가는 손님 외침 — 자리·시간 실마리 없음", () => {
  it("여는 시각 · 45분 뒤 두 번, 같은 key는 한 번", () => {
    const s = SLOTS[0]!;
    const c = selectCalls(s.day);
    expect(c.map((x) => x.at - s.opensAt)).toEqual([0, 45 * 60_000]);
    expect(selectCallsDue(s.opensAt + 1000).map((x) => x.key)).toEqual([c[0].key]);
    expect(selectCallsDue(s.opensAt + 10 * 60_000)).toEqual([]);
    expect(selectCalls(addDays(SELECT_FIRST_DAY, -3))).toEqual([]);
  });
  it("말에 맵·자리·시각 낱말이 없다", () => {
    expect(SELECT_CALLER).toBe("셀렉트숍 단골");
    for (const t of SELECT_CALLS) expect(t).not.toMatch(/마을|바닷가|포구|캠핑장|강변|호수|개울|산책로|모닥불|정류장|[0-9]시|밤 ?[0-9]|새벽/);
  });
});

describe("판매 목록 — 외형 45,000 · 말티즈 25,000 · 백마 55,000 · 코디 12점 (모두 영구)", () => {
  it("값", () => {
    expect(Object.fromEntries(SELECT_GOODS.map((g) => [g.id, g.price]))).toMatchObject({ boutique: 45000, ns_maltese: 25000, ns_horse: 55000 });
    // 11/29 상시판매: 1차 14점(코디 12 · 펫 2) + 2차 11점(코디 10 · 페르시안)
    expect(SELECT_GOODS.filter((g) => g.kind === "cosmetic")).toHaveLength(25);
    for (const g of SELECT_GOODS) expect(g.price, g.id).toBeGreaterThan(0);
    // 셀렉트숍 꾸미기·펫 전부가 목록에 (빠진 것 없이)
    // 2차(SELECT_WAVE2_IDS)는 운영자가 열 때까지 빠진다 (SELECT_WAVE2_OPEN)
    const SELECT_IDS = ITEMS.filter((i) => i.select && (SELECT_WAVE2_OPEN || !SELECT_WAVE2_IDS.includes(i.id)))
      .map((i) => i.id)
      .sort();
    expect(
      SELECT_GOODS.filter((g) => g.kind === "cosmetic")
        .map((g) => g.id)
        .sort(),
    ).toEqual(SELECT_IDS);
  });
  it("외형 「셀렉트숍 주인 유령」: 몸 목록에 있고 수레 한정 외형(alleyBody)으로 잠겨 있다", () => {
    expect(SELECT_BODIES.map((b) => b.id)).toEqual(["boutique"]);
    expect(isAvatarBody("boutique")).toBe(true);
    expect(selectBody("boutique")?.tier).toBe("legend");
    expect(alleyBody("boutique")?.id).toBe("boutique");
  });
  it("백마는 타는 펫 1.35배 (사슴과 같은 최고치), 말티즈는 데리고 다니는 펫", () => {
    expect(isRideablePet("ns_horse")).toBe(true);
    expect(rideSpeed("ns_horse")).toBe(1.35);
    expect(rideSpeed("ns_horse")).toBeLessThanOrEqual(rideSpeed("pet_deer"));
    expect(isRideablePet("ns_maltese")).toBe(false);
    expect(itemById("ns_maltese")?.slot).toBe("pet");
    // 착용 목록에 그대로 실리고, 옛 화면에는 비슷한 펫을 덧붙인다
    expect(sanitizeLook(["ns_horse"])).toEqual(["ns_horse"]);
    expect(lookWithPetFallback(["ns_horse"])).toEqual(["ns_horse", "pet_deer"]);
    expect(lookWithPetFallback(["ns_maltese"])).toEqual(["ns_maltese", "pet_dog"]);
  });
  it("꾸미기 점수: 펫은 동물원 펫처럼 값 올림 배수로 나눈다", () => {
    expect(itemLookValue("ns_maltese")).toBe(12500);
    expect(itemLookValue("ns_horse")).toBe(Math.round(55000 / 3));
  });
});

describe("셀렉트숍에서만 — 잡화점·동물원·분양소·되팔기·보물·상자·유령선·보따리상·선물·붕어빵 수레에 없다", () => {
  const ids = [...SELECT_GOODS.filter((g) => g.kind === "cosmetic").map((g) => g.id)];
  it("잡화점 목록·영구 값 표·동물원 사육사·멍냥 분양소에 없음", () => {
    for (const id of ids) {
      expect(isShopListed(itemById(id)!), id).toBe(false);
      expect(permanentPrice(id), id).toBeNull();
      expect(petPrice(id), id).toBeNull();
    }
    for (const id of ["ns_maltese", "ns_horse"]) {
      expect(
        ZOO_SHOP_PETS.some((p) => p.id === id),
        id,
      ).toBe(false);
      expect(
        MUNGNYANG_PETS.some((p) => p.id === id),
        id,
      ).toBe(false);
    }
  });
  it("되팔 수 없음", () => {
    for (const id of ids) expect(resellKindBlock(id), id).not.toBeNull();
  });
  it("낚시 보물·사냥 상자·드롭·유령선 장터·계절 보따리상·크리스마스 상자·의뢰 보상·관리자 선물·붕어빵 수레에 없음", () => {
    const pools = [
      SUNKEN_POOL.map((i) => i.id),
      CHEST_COSMETICS.map((i) => i.id),
      COSMETIC_DROPS,
      SEASON_DROPS.flatMap((d) => [...d.items]),
      XMAS_BOX_TABLE.map((r) => r.id),
      BUNGEO_GOODS.map((g) => g.id),
      QUEST_REWARDS.map((r) => JSON.stringify(r)),
    ];
    for (let w = 0; w < 30; w++) pools.push(ghostStock(addDays("20261116", w * 7)).map((s) => s.id));
    for (const id of [...ids, "boutique"]) {
      for (const p of pools)
        expect(
          p.some((x) => x === id || x.includes(`"${id}"`)),
          id,
        ).toBe(false);
      // 12/2 운영자 결정: 관리자 선물은 전용 물건까지 전부 보낼 수 있다 (손님 경로로는 여전히 없음). "boutique"는 상점 묶음 이름이라 아이템이 아니다
      if (id !== "boutique") expect(isGiftItem(id), id).toBe(true);
    }
  });
});
