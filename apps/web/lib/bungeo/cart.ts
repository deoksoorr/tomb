// 11/22 「골목 붕어빵 수레」 (이스터에그 한정 상점) — 화면·서버 공용 그림 자리 규칙 · 판매 목록 · 문구 (시험 cart.test).
// 11/29 일정(언제·어디 — 날짜·시각·자리 목록·씨앗)은 서버 전용 lib/bungeo/schedule로 옮겼다. 이 파일에는 일정 실마리를 두지 않는다
//  (화면 묶음에 실린다). 화면은 GET /api/bungeo?view=1이 주는 지금 자리(열린 동안만)로 수레를 세운다 (lib/carts/watch)

/** 수레 앞에서 말을 걸 수 있는 거리 (px) */
export const BUNGEO_TALK_RADIUS = 40;
/** 서버 구매: 수레 바닥 가운데에서 이만큼 안에 서 있어야 산다 (말 걸기 자리 + 걸음 여유) */
export const BUNGEO_BUY_RADIUS = 64;
export const BUNGEO_FAR_MSG = "수레 가까이에서 살 수 있어요.";

/** 붕어빵 장수 자리 (수레 바닥 기준 — 수레 오른쪽 앞, 시안 그대로) */
export const BUNGEO_VENDOR_DX = 10;
export const BUNGEO_VENDOR_DY = 28;

/** 붕어빵 장수 발 자리 (월드 좌표) */
export function bungeoVendorAt(spot: { x: number; y: number; vendor?: { dx: number; dy: number } }): { x: number; y: number } {
  const v = spot.vendor ?? { dx: BUNGEO_VENDOR_DX, dy: BUNGEO_VENDOR_DY };
  return { x: spot.x + v.dx, y: spot.y + v.dy };
}

/** 말 걸기 자리 (장면마다 제 상호작용 모양으로 바꿔 넣는다 — game/world/BungeoCartView) */
export type BungeoTalk = { id: string; x: number; y: number; r: number; label: string };
/** 수레 말 걸기 자리 (붕어빵 장수 앞 · 수레 앞판 앞) */
export function bungeoTalks(spot: { x: number; y: number; vendor?: { dx: number; dy: number } }): BungeoTalk[] {
  const label = "붕어빵 장수에게 말 걸기";
  const v = bungeoVendorAt(spot);
  return [
    { id: "bungeo", x: v.x, y: v.y + 12, r: 18, label },
    { id: "bungeo2", x: spot.x - 6, y: spot.y + 12, r: BUNGEO_TALK_RADIUS / 2, label },
  ];
}
/** 몸 충돌 상자 (수레 몸통 · 붕어빵 장수 발치) — 열린 동안만 켠다 */
export function bungeoColliders(spot: { x: number; y: number; vendor?: { dx: number; dy: number } }): { x: number; y: number; w: number; h: number }[] {
  const { x, y } = spot;
  const v = bungeoVendorAt(spot);
  return [
    { x: x - 23, y: y - 12, w: 46, h: 12 },
    { x: v.x - 6, y: v.y - 6, w: 12, h: 6 },
  ];
}

/** 11/22 수레가 열린 밤, 채팅에 지나가는 사람처럼 외치는 이름 (진짜 계정이 아니다 — 11/29 서버 상태가 알려 준 때에 화면이 띄운다).
 *  11/23 마을·바닷가·캠핑장 어느 맵에 있어도 들린다 (말에 자리를 담지 않는다) */
export const BUNGEO_CALLER = "붕세권주민";
/** 외치는 말 (차례로) */
export const BUNGEO_CALLS: readonly string[] = ["붕어빵 사세요~ 팥붕 슈붕 다 있어요~", "오늘 밤만 장사해요~ 붕어빵 식기 전에 오세요~~"];

// ── 판매 목록 (값 고정 · 영구 소장만 · 할인 없음) ──

export type BungeoKind = "cosmetic" | "body";
export type BungeoGoods = { kind: BungeoKind; id: string; price: number; group: string };

/** 수레 판매 목록 (화면 순서) — 꾸미기는 protocol items alley (영구 값 = price × 4), 외형은 constants ALLEY_BODIES */
export const BUNGEO_GOODS: readonly BungeoGoods[] = [
  { kind: "body", id: "vendor", price: 15000, group: "외형" },
  { kind: "cosmetic", id: "kc_cap", price: 6000, group: "캠퍼스 후드핏" },
  { kind: "cosmetic", id: "kc_hoodie", price: 10000, group: "캠퍼스 후드핏" },
  { kind: "cosmetic", id: "kc_phones", price: 5000, group: "캠퍼스 후드핏" },
  { kind: "cosmetic", id: "kc_icecoffee", price: 8000, group: "캠퍼스 후드핏" },
  { kind: "cosmetic", id: "kc_sneaker", price: 5000, group: "캠퍼스 후드핏" },
  { kind: "cosmetic", id: "kd_beanie", price: 6000, group: "겨울 데이트룩" },
  { kind: "cosmetic", id: "kd_coat", price: 10000, group: "겨울 데이트룩" },
  { kind: "cosmetic", id: "kd_muffler", price: 5000, group: "겨울 데이트룩" },
  { kind: "cosmetic", id: "kd_bungeo", price: 8000, group: "겨울 데이트룩" },
  { kind: "cosmetic", id: "kd_lights", price: 8000, group: "겨울 데이트룩" },
  { kind: "cosmetic", id: "kn_cable", price: 10000, group: "낱개 겉옷" },
  { kind: "cosmetic", id: "kn_fleece", price: 10000, group: "낱개 겉옷" },
];
export const bungeoGoods = (id: string) => BUNGEO_GOODS.find((g) => g.id === id);

// ── 문구 (짧은 해요체 — 자리·일정은 쓰지 않는다) ──
export const BUNGEO_TITLE = "골목 붕어빵 수레";
export const BUNGEO_CLOSED_MSG = "붕어빵 수레가 떠났어요. 언젠가 밤에 또 올지도 몰라요.";
