import { BODY_PRICE_UP, BODY_TIER_INFO, bodyLabel, bodyTier, bodyUnlockPrice, DYE_PARTS, dyeSpecialOf, isDyeableCosmetic, isRideablePet, itemById, PERMANENT_MULTIPLIER, PET_PRICE_UP, PET_RIDE_PRICE_UP, petPrice, seasonSetsOfLook, tierPriceOf, type AvatarDye, type SeasonSetDef, type CosmeticSlot } from "@tomb/protocol";

// 외형 꾸미기 점수 (서버 랭킹·내 정보·가방이 함께 쓰는 순수 계산. 서버 전용 모듈을 들이지 않는다).
// 지금 "착용 중이고 만료 전"인 꾸미기만 센다 → 기간제가 끝나면 그 파츠 점수도 바로 사라진다.
// 점수 = 영구 소장 기준 가치 ÷ LOOK_SCORE_DIVISOR (반올림, 1점 단위 — 값이 조금만 달라도 점수가 달라진다).
// 입은 게 이용권이든 영구든 같은 점수다 (영구/이용권 차이는 두지 않는다).
//  - 캐릭터 꾸미기: 이용권 값 × PERMANENT_MULTIPLIER (영구 소장가와 같은 기준 — 배수가 바뀌면 점수도 따라간다).
//    닉네임 꾸미기(이름 글자·이름표 바탕판)도 같은 공식이다 (부위가 따로라 몸 꾸미기와 함께 더해진다)
//  - 펫: 동물원 가격
//  - 프리미엄 외형(선택권으로 해금한 몸): 선택권 값. 처음 6종·운영자 몸은 0
//  - 염색 특수 색(금빛·반짝이·무지개·야광): 부위마다 +DYE_SPECIAL_BONUS
//  - 운영자 전용 꾸미기는 0
//  - 주간 랭킹 1위 전용 꾸미기(금화 왕관 등)도 0: 상점 값이 없는 상징이라 1위 보상이 꾸미기 점수를 부풀리지 않게.
//    11/20 「회장님 독대」 주간 1위 보상(chair)도 같다.
//    1위 오라는 아이템이 아니라 1위 자격에 붙은 연출이라 점수에 들어가지 않는다
//  - 11/19 계절 한정 세트: 한 점은 다른 꾸미기와 같은 공식 (펫은 영구 값 ÷ PET_PRICE_UP — 동물원 펫과 같다),
//    한 벌 다섯 점을 다 입은 동안 세트 덤 점수(SEASON_SETS look)를 더한다

/** 가치 몇 P당 1점인지 */
export const LOOK_SCORE_DIVISOR = 5;
/** 염색 특수 색 한 부위 보너스 */
export const DYE_SPECIAL_BONUS = 10;

/** 영구 소장 기준 가치(P) → 점수 (0 이하면 0) */
export function valueScore(value: number): number {
  return value > 0 ? Math.round(value / LOOK_SCORE_DIVISOR) : 0;
}

/** 꾸미기 한 점의 영구 소장 기준 가치 (꾸미기가 아니거나 운영자 전용·주간 1위 전용이면 0) */
export function itemLookValue(itemId: string): number {
  const it = itemById(itemId);
  if (!it || it.kind !== "cosmetic" || it.staff || it.champ || it.chair || it.deepRace || it.urgent) return 0;
  const pet = petPrice(itemId);
  // 11/19 펫 값을 올렸지만(작은 펫 2배·타는 펫 3배) 꾸미기 점수·랭킹은 예전 값 그대로 (이미 산 사람 점수가 갑자기 뛰지 않게)
  if (pet != null) return Math.round(pet / (isRideablePet(itemId) ? PET_RIDE_PRICE_UP : PET_PRICE_UP));
  // 11/19 계절 한정 펫: price가 곧 영구 값 (12/18 보따리상 ×1.5 — 점수는 올리기 전 값 tierPriceOf) → 동물원 펫처럼 값 올림 배수로 나눈다 (꼬마 눈오리 5,000P → 500점)
  if (it.seasonSet && it.slot === "pet") return Math.round(tierPriceOf(it) / PET_PRICE_UP);
  // 11/19 멍냥 분양소 품종 펫: price가 곧 영구 값 → 동물원 펫과 같은 규칙 (1,700P → 850점)
  if (it.petShop && it.slot === "pet") return Math.round(it.price / PET_PRICE_UP);
  // 11/29 셀렉트숍 펫: 영구 값(price × 영구 배율)을 동물원 펫과 같은 값 올림 배수로 (말티즈 25,000P → 12,500 · 백마 55,000P → 18,333)
  // 12/12 부티크 펫·탈것도 같은 셈 (price = 영구 값 ÷ 4)
  if ((it.select || it.boutique) && it.slot === "pet") return Math.round((it.price * PERMANENT_MULTIPLIER) / (isRideablePet(itemId) ? PET_RIDE_PRICE_UP : PET_PRICE_UP));
  // 12/17 반짝 공방 말풍선 테마: price가 곧 영구 값. 12/18 이름 글자 테마는 등급별 올리기 전 값(tierPrice — 고급 20,000·희귀 35,000·전설 60,000)
  if (it.spark) return tierPriceOf(it);
  // 12/18 잡화점 꾸미기 값 올리기: 점수·랭킹은 올리기 전 값 그대로 (tierPriceOf — 펫 값 올림과 같은 규칙)
  return tierPriceOf(it) * PERMANENT_MULTIPLIER;
}

/** 꾸미기 한 점의 점수 (꾸미기가 아니거나 운영자 전용이면 0) */
export function itemLookScore(itemId: string): number {
  return valueScore(itemLookValue(itemId));
}

/** 프리미엄 외형 점수 (선택권 값 기준. 처음 6종·운영자 몸은 0) */
export function bodyLookScore(body: string | null | undefined): number {
  // 11/15 수집 의뢰 외형은 선택권 값이 없어 같은 등급 선택권 값으로 본다
  const tier = bodyTier(body);
  return valueScore((bodyUnlockPrice(body) ?? (tier ? BODY_TIER_INFO[tier].price : 0)) / BODY_PRICE_UP);
}

/** 점수를 매길 외형: 입은 꾸미기(만료 시각 포함) · 몸 모양 · 염색 */
export type LookScoreInput = {
  equipped: readonly { itemId: string; until: number }[];
  body?: string | null;
  dye?: AvatarDye | null;
};

/** 파츠별 점수 (만료 전 착용품만, 부위마다 하나, 점수 높은 순) */
export function scoredParts(input: Pick<LookScoreInput, "equipped">, now: number): { itemId: string; score: number }[] {
  const seen = new Set<string>();
  const out: { itemId: string; score: number }[] = [];
  for (const e of input.equipped) {
    const slot = itemById(e.itemId)?.slot;
    if (!(e.until > now) || !slot || seen.has(slot)) continue;
    seen.add(slot);
    out.push({ itemId: e.itemId, score: itemLookScore(e.itemId) });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** 11/19 만료 전 착용품으로 한 벌을 다 입은 계절 한정 세트들 */
export function wornSeasonSets(input: Pick<LookScoreInput, "equipped">, now: number): SeasonSetDef[] {
  return seasonSetsOfLook(scoredParts(input, now).map((p) => p.itemId));
}

/** 11/19 계절 한정 세트 덤 점수: 한 벌을 다 입은 세트마다 + (SEASON_SETS look) */
export function seasonSetBonus(input: Pick<LookScoreInput, "equipped">, now: number): number {
  return wornSeasonSets(input, now).reduce((n, s) => n + s.look, 0);
}

/** 지금 꾸미기 점수 = 만료 전 착용 파츠 점수 + 프리미엄 외형 + 염색 특수 색 보너스 + 계절 한정 세트 덤 */
export function lookScore(input: LookScoreInput, now: number): number {
  const parts = scoredParts(input, now).reduce((n, p) => n + p.score, 0);
  const body = bodyLookScore(input.body);
  // 11/22 아이템 특수 색은 지금 입고 있어 보이는(염색이 그려지는) 아이템만 친다
  const worn = scoredParts(input, now).map((p) => p.itemId);
  const items = Object.entries(input.dye?.items ?? {}).filter(([id, c]) => worn.includes(id) && isDyeableCosmetic(id) && dyeSpecialOf(c)).length;
  const dye = input.dye ? (DYE_PARTS.filter((p) => input.dye?.[p] && dyeSpecialOf(input.dye[p])).length + items) * DYE_SPECIAL_BONUS : 0;
  return parts + body + dye + seasonSetBonus(input, now);
}

/** 랭킹 줄에 착용 파츠를 늘어놓는 부위 순서 (머리 → 목 → 옷(back) → 등(pack) → 손 → 오라 → 레이스 오라 → 발 → 펫 → 이름 글자 → 이름표, 그 뒤에 프리미엄 외형) */
export const LOOK_SLOT_ORDER: Readonly<Record<CosmeticSlot, number>> = { head: 0, neck: 1, back: 2, pack: 3, hand: 4, aura: 5, raceAura: 5.5, feet: 6, pet: 7, nameColor: 8, namePlate: 9, mate: 7.5, bubble: 10 };
/** 파츠 목록에서 프리미엄 외형을 나타내는 id 접두사 ("body:king") — 아이콘은 game/sprites/itemIcons가 몸 그림으로 그린다 */
export const BODY_PART_PREFIX = "body:";

/**
 * 랭킹에 보여 줄 지금 착용 파츠 전부: 만료 전 착용품(부위마다 하나, 점수와 상관없이)을 부위 순으로,
 * 프리미엄 외형이면 맨 끝에 "body:{id}"
 */
export function wornParts(input: Pick<LookScoreInput, "equipped" | "body">, now: number): string[] {
  const bySlot = new Map<CosmeticSlot, string>();
  for (const e of input.equipped) {
    const slot = itemById(e.itemId)?.slot;
    if (e.until > now && slot && !bySlot.has(slot)) bySlot.set(slot, e.itemId);
  }
  const parts = [...bySlot].sort(([a], [b]) => LOOK_SLOT_ORDER[a] - LOOK_SLOT_ORDER[b]).map(([, id]) => id);
  return bodyTier(input.body) ? [...parts, `${BODY_PART_PREFIX}${input.body}`] : parts;
}

/** 파츠 이름 (마우스를 올리면 보이는 이름. 프리미엄 외형은 몸 이름) */
export function lookPartName(partId: string): string {
  if (partId.startsWith(BODY_PART_PREFIX)) return bodyLabel(partId.slice(BODY_PART_PREFIX.length));
  return itemById(partId)?.name ?? partId;
}
