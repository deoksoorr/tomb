import { bodyLabel, itemById, SELECT_BODIES, selectPrice } from "@tomb/protocol";

// 11/29 비밀 수레 「밤의 셀렉트숍」 (붕어빵 수레에 이은 두 번째 숨은 수레) — 화면·서버 공용 그림 자리 규칙 · 판매 목록 · 문구 (시험 cart.test).
// 일정(언제·어디 — 확률·시각·자리 목록·씨앗)은 서버 전용 lib/selectShop/schedule. 이 파일에는 일정 실마리를 두지 않는다 (화면 묶음에 실린다).
// 화면은 GET /api/selectshop?view=1이 주는 지금 자리(열린 동안만)로 수레를 세운다 (lib/carts/watch)

/** 수레 앞에서 말을 걸 수 있는 거리 (px) */
export const SELECT_TALK_RADIUS = 40;
/** 서버 구매: 수레 바닥 가운데에서 이만큼 안에 서 있어야 산다 (주인 앞 말 걸기 자리 + 걸음 여유) */
export const SELECT_BUY_RADIUS = 64;
/** 주인 자리 (수레 바닥 기준 — 수레 오른쪽 앞 모퉁이) · 벨벳 줄 (왼쪽 앞) */
export const SELECT_OWNER_DX = 42;
export const SELECT_OWNER_DY = 6;
export const SELECT_ROPE_DX = -25;
export const SELECT_ROPE_DY = 10;

/** 주인 발 자리 (월드 좌표) */
export function selectOwnerAt(spot: { x: number; y: number }): {
  x: number;
  y: number;
} {
  return { x: spot.x + SELECT_OWNER_DX, y: spot.y + SELECT_OWNER_DY };
}
/** 말 걸기 자리 (장면마다 제 상호작용 모양으로 바꿔 넣는다 — game/world/SelectShopView) */
export type SelectTalk = {
  id: string;
  x: number;
  y: number;
  r: number;
  label: string;
};
export function selectTalks(spot: { x: number; y: number }): SelectTalk[] {
  const label = "셀렉트숍 주인에게 말 걸기";
  const o = selectOwnerAt(spot);
  return [
    { id: "selectshop", x: o.x, y: o.y + 12, r: 18, label },
    {
      id: "selectshop2",
      x: spot.x - 4,
      y: spot.y + 12,
      r: SELECT_TALK_RADIUS / 2,
      label,
    },
  ];
}
/** 몸 충돌 상자 (수레 몸통 · 주인 발치 · 벨벳 줄) — 열린 동안만 켠다 */
export function selectColliders(spot: { x: number; y: number }): { x: number; y: number; w: number; h: number }[] {
  const { x, y } = spot;
  const o = selectOwnerAt(spot);
  return [
    { x: x - 30, y: y - 12, w: 60, h: 12 },
    { x: o.x - 6, y: o.y - 6, w: 12, h: 6 },
    { x: x + SELECT_ROPE_DX - 10, y: y + SELECT_ROPE_DY - 3, w: 21, h: 3 },
  ];
}

// ── 판매 목록 (값 고정 · 영구 소장만 · 할인 없음) ──

export type SelectKind = "cosmetic" | "body";
export type SelectGoods = {
  kind: SelectKind;
  id: string;
  price: number;
  group: string;
};

/**
 * 11/29 2차(protocol SELECT_WAVE2_IDS — 세트 ② 호텔 라운지 · ④ 요트 클럽 · 진주 목걸이 페르시안)를 수레에서 팔지.
 * 11/29 운영자 「리스트 다 보여주자. 한정판매 아니고 상시판매」: 처음부터 같이 판다 (수레가 드물게 나오는 것만 귀함 — 목록은 늘 같다).
 * 다음 묶음을 나눠 열 때를 위해 스위치는 남겨 둔다
 */
export const SELECT_WAVE2_OPEN = true;
const COSMETIC_GROUPS: readonly (readonly [string, readonly string[], boolean])[] = [
  ["겨울 런웨이", ["ns_cateye", "ns_fur", "ns_chain", "ns_quilt", "ns_heels"], true],
  ["스키 리조트", ["ns_goggle", "ns_ski", "ns_warmer", "ns_pole", "ns_powder"], true],
  ["호텔 라운지", ["ns_fedora", "ns_vsuit", "ns_silk", "ns_flute", "ns_chand"], SELECT_WAVE2_OPEN],
  ["요트 클럽", ["ns_ycap", "ns_blazer", "ns_knit", "ns_scope", "ns_spray"], SELECT_WAVE2_OPEN],
  // 11/29 등 칸 둘 (세트 밖) — 묶음 이름은 꾸미기 부위 이름과 같은 「등」 (예전 「낱개」는 픽셀 글꼴에서 「날개」로 읽혔다)
  ["등", ["ns_carrier", "ns_velvet"], true],
];
const PETS: readonly (readonly [string, boolean])[] = [
  ["ns_maltese", true],
  ["ns_horse", true],
  ["ns_persian", SELECT_WAVE2_OPEN],
];
/** 수레 판매 목록 (화면 순서) — 외형 · 펫 · 코디 한 벌씩 · 등. 꾸미기·펫 값 = selectPrice (영구 값 — 말티즈 25,000 · 백마 55,000), 외형 45,000P */
export const SELECT_GOODS: readonly SelectGoods[] = [
  { kind: "body", id: "boutique", price: 45000, group: "외형" },
  ...PETS.filter(([, on]) => on).map(([id]): SelectGoods => ({ kind: "cosmetic", id, price: selectPrice(id) ?? 0, group: "펫" })),
  ...COSMETIC_GROUPS.filter(([, , on]) => on).flatMap(([group, ids]) => ids.map((id): SelectGoods => ({ kind: "cosmetic", id, price: selectPrice(id) ?? 0, group }))),
];
export const selectGoods = (id: string) => SELECT_GOODS.find((g) => g.id === id);
export const selectGoodsName = (g: { kind: SelectKind; id: string }) => (g.kind === "body" ? bodyLabel(g.id) : (itemById(g.id)?.name ?? g.id));
export const selectGoodsDesc = (g: { kind: SelectKind; id: string }) => (g.kind === "body" ? (SELECT_BODIES.find((b) => b.id === g.id)?.desc ?? "") : (itemById(g.id)?.desc ?? ""));

// ── 문구 한곳 (11/29 운영자 검토 중 초안 — 문구를 바꿀 때는 여기 한 줄만. 짧은 해요체, 자리·일정·「마지막 한 벌」 같은 말은 쓰지 않는다) ──
export const SELECT_COPY = {
  /** 창 제목 · 부제 */
  title: "밤의 셀렉트숍",
  subtitle: "아주 가끔, 아주 잠깐 열어요.",
  /** 주인 말풍선 (가까이 오면 가끔 하나씩) */
  ownerLines: ["어서 오세요. 오늘 밤만 열어요.", "구경은 무료예요. 입어 보는 것도요.", "선글라스는 안 벗어요. 밤이어도요.", "안목 좋은 손님은 바로 알아봐요."],
  /** 채팅에 지나가는 손님 외침 (자리 꼬리표 없이 — 여는 시각 · 45분 뒤) */
  caller: "셀렉트숍 단골",
  calls: ["방금 선글라스 낀 고양이가 옷 파는 거 봤어요… 꿈인가?", "셀렉트숍 떴대요! 금방 사라진대요~"],
  /** 사기 결과 */
  bought: (name: string) => `탁월한 안목이세요. ${name} 획득`,
  notEnough: "포인트가 조금 모자라요. 다음에 또 들러 주세요.",
  far: "가게 가까이에서 살 수 있어요.",
  closed: "셀렉트숍이 문을 닫았어요. 다음엔 언제 올지 몰라요.",
  owned: "이미 가지고 계세요.",
  notSold: "셀렉트숍에서 팔지 않는 물건이에요.",
  /** 창 안: 불러오는 중 */
  loading: "진열대를 정리하는 중이에요…",
} as const;
export const SELECT_TITLE = SELECT_COPY.title;
export const SELECT_CLOSED_MSG = SELECT_COPY.closed;
export const SELECT_FAR_MSG = SELECT_COPY.far;
export const SELECT_CALLER = SELECT_COPY.caller;
export const SELECT_CALLS: readonly string[] = SELECT_COPY.calls;
