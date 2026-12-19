import { isShopListed, isPermanentUntil, itemById, permanentPrice } from "@tomb/protocol";

// 11/22 꾸미기 되팔기 규칙 (서버 lib/resellService와 상점 화면이 같이 쓴다).
// 상점(잡화점)에서 파는 꾸미기를 영구로 가졌으면 (팔기는 상점 자세히 보기에서만 — components/shop/SellConfirm) 정가(지금 상점 영구 값)의 30%(내림)로 판다. 산 값·할인·염색 칸 값은 따지지 않는다.
// 기간 상점(계절 보따리상·유령선 장터·붕어빵 수레)·보상·선물·이벤트·상자·기간제는 팔 수 없다. 입고 있으면 먼저 벗어야 한다.
// 11/22 상점 꾸미기라도 포인트를 내고 영구로 산 것(산 기록 bought — 영구 구매 Lua만 남긴다)만 판다. 선물·보상으로 받은 건 못 판다.

export const RESELL_RATE = 0.3;

/** 되팔 때 받는 값 (그 꾸미기의 지금 영구 정가 × 30%, 내림). 영구 값이 없으면 0 */
export function resellPrice(itemId: string): number {
  const p = permanentPrice(itemId);
  return p ? Math.floor(p * RESELL_RATE) : 0;
}

/** 이 꾸미기 종류가 되팔 수 있는 것인지 (가진 상태와 상관없이). 아니면 짧은 까닭 */
export function resellKindBlock(itemId: string): string | null {
  const it = itemById(itemId);
  if (!it || it.kind !== "cosmetic") return "팔 수 없는 물건이에요.";
  // 11/29 셀렉트숍은 한정판이 아니라 늘 같은 목록 (수레가 드물 뿐) — 「한정」이라 하지 않는다
  if (it.select) return SELECT_RESELL_BLOCK;
  // 12/12 하이엔드 코디(부티크)도 수레처럼 되팔지 않는다 (늘 같은 목록 — 「한정」이라 하지 않는다)
  if (it.boutique) return boutiqueResellBlock(it.boutique);
  // 12/17 반짝 공방 말풍선 테마도 되팔지 않는다
  if (it.spark) return SPARK_RESELL_BLOCK;
  if (it.seasonSet || it.alley || it.ghost) return "기간 한정이라 팔 수 없어요.";
  if (it.event || it.quest || it.urgent || it.champ || it.chair || it.deepRace || it.invite || it.stargaze || it.story || it.raft || it.farm || it.staff) return "보상으로 받은 거라 팔 수 없어요.";
  if (it.slot === "pet") return "펫은 팔 수 없어요.";
  if (!isShopListed(it) || !permanentPrice(itemId)) return "상점에서 파는 꾸미기가 아니라 팔 수 없어요.";
  return null;
}

/** 11/22 산 기록이 없는(선물·보상으로 받은) 상점 꾸미기 */
export const RESELL_GIFT_BLOCK = "선물로 받은 거라 팔 수 없어요.";

/**
 * 지금 이 꾸미기를 팔 수 있는지: state = 입음·벗어 둠·가방 새것, until = 만료 시각 (영구면 PERMANENT_UNTIL),
 * bought = 내가 포인트로 영구로 산 꾸미기 id (Me.bought). 되면 null, 아니면 까닭
 */
export function resellBlock(itemId: string, state: "worn" | "stash" | "new", until: number | null, bought: readonly string[] | undefined): string | null {
  const kind = resellKindBlock(itemId);
  if (kind) return kind;
  if (state === "new" || until === null || !isPermanentUntil(until)) return "기간제라 팔 수 없어요.";
  if (!bought?.includes(itemId)) return RESELL_GIFT_BLOCK;
  if (state === "worn") return "입고 있어서 팔 수 없어요. 먼저 벗어 주세요.";
  return null;
}

/** 살 때 보여 줄 한 줄: 일반 상점 = 나중에 정가의 30%로 팔 수 있다, 한정 판매 = 팔 수 없다 */
export function resellBuyNote(itemId: string): string {
  if (itemById(itemId)?.select) return "셀렉트숍 물건이라 나중에 팔 수 없어요.";
  if (itemById(itemId)?.spark) return itemById(itemId)?.slot === "nameColor" ? "영구 소장이에요. 되팔 수 없어요. 옷장 [이름 글자] 칸에 끼워요." : "되팔 수 없어요. 옷장 [말풍선] 칸에 끼워요.";
  const bq = itemById(itemId)?.boutique;
  if (bq) return `${BOUTIQUE_SHOP_NAME[bq]} 물건이라 나중에 팔 수 없어요.`;
  return resellKindBlock(itemId) ? "한정 판매라 나중에 팔 수 없어요." : "영구로 사면 나중에 정가의 30%로 팔 수 있어요.";
}
/** 11/29 셀렉트숍 물건 되팔기 막음 문구 */
/** 12/17 반짝 공방 물건 되팔기 막음 문구 */
export const SPARK_RESELL_BLOCK = "반짝 공방 물건이라 팔 수 없어요.";
export const SELECT_RESELL_BLOCK = "셀렉트숍 물건이라 팔 수 없어요.";
/** 12/12 바닷가·캠핑장 상인 코디 되팔기 막음 문구 (12/12 운영자: 손님 문구에서 「부티크」 뺌 — 가게 이름으로) */
const BOUTIQUE_SHOP_NAME = { sea: "달물결 서프숍", camp: "산들 아웃도어" } as const;
export const boutiqueResellBlock = (m: "sea" | "camp") => `${BOUTIQUE_SHOP_NAME[m]} 물건이라 팔 수 없어요.`;
