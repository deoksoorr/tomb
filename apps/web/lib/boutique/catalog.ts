import { BOUTIQUE_BODIES, BOUTIQUE_BOOTHS, BOUTIQUE_SETS, bodyLabel, boutiqueIds, boutiquePrice, itemById, type BoutiqueMap } from "@tomb/protocol";

// 12/12 하이엔드 코디 부티크 (화면·서버 공용 — 판매 목록 · 자리 · 문구. 시험 catalog.test).
//  운영자 「부티크는 누구한테 사야 하나? NPC 있어야 하는 거 아냐」 → 맵마다 전용 상인 + 작은 부스 (자리 protocol boutiqueBooth · 그림 game/world/BoutiqueView).
//  바닷가 「마리나 부티크」 = 디자이너 마레 (마리나 입구 광장) · 캠핑장 「트레일 부티크」 = 산들 실장 (윤슬 낚시터 아래 바베큐 그릴 옆). 상인에게 말을 걸면 부티크 창.
//  그 맵에서만 판다 (서버가 말을 건 맵·자리가 그 상인 가까이인지 본다). 영구로만 · 값 고정 · 할인 없음 · 세트 효과 없음.
//  창은 수레 상점 창 틀 그대로 (components/bungeo/CartShopDialog — 묶음별 줄 · 입어 보기 · 영구로 사기).

export type { BoutiqueMap };
export const BOUTIQUE_MAPS: readonly BoutiqueMap[] = ["sea", "camp"];
export const isBoutiqueMap = (m: unknown): m is BoutiqueMap => m === "sea" || m === "camp";

/** 상인 자리 (월드 좌표 — protocol BOUTIQUE_BOOTHS merchant) */
export const BOUTIQUE_SPOTS: Readonly<Record<BoutiqueMap, { map: BoutiqueMap; x: number; y: number }>> = {
  sea: { map: "sea", x: BOUTIQUE_BOOTHS.sea.merchant.x, y: BOUTIQUE_BOOTHS.sea.merchant.y },
  camp: { map: "camp", x: BOUTIQUE_BOOTHS.camp.merchant.x, y: BOUTIQUE_BOOTHS.camp.merchant.y },
};
/** 서버 구매: 말을 건 자리가 상인에게서 이만큼 안이어야 산다 (말 걸기 반지름 + 걸음 여유) */
export const BOUTIQUE_BUY_RADIUS = 96;
export function boutiqueNear(map: BoutiqueMap, at: { map?: string; x?: number; y?: number } | null | undefined): boolean {
  const s = BOUTIQUE_SPOTS[map];
  if (!at || at.map !== s.map || typeof at.x !== "number" || typeof at.y !== "number") return false;
  return Math.hypot(at.x - s.x, at.y - s.y) <= BOUTIQUE_BUY_RADIUS;
}

export type BoutiqueKind = "cosmetic" | "body";
export type BoutiqueGoods = { kind: BoutiqueKind; id: string; price: number; group: string };
/** 오라·발자국 칸 (한 벌 밖 — 묶음 「오라·발자국」) */
const FX_SLOTS = new Set(["aura", "feet"]);
/**
 * 판매 목록 (화면 순서): 외형(12/12 그 맵 셋) · 펫·탈것(12/12 펫 9 · 탈것 6) · 오라·발자국 · 한 벌씩(머리·옷·목·손·등) · 낱개.
 * 꾸미기 값 = 영구 값 (boutiquePrice), 외형 = protocol BOUTIQUE_BODIES price (해달·펭귄·반달곰·너구리·사슴 50,000P · 문어 60,000P)
 */
export function boutiqueGoods(map: BoutiqueMap): BoutiqueGoods[] {
  const sets = BOUTIQUE_SETS.filter((s) => s.map === map);
  const inSets = new Set(sets.flatMap((s) => s.items));
  const row = (id: string, group: string): BoutiqueGoods => ({ kind: "cosmetic", id, price: boutiquePrice(id) ?? 0, group });
  const ids = boutiqueIds(map).filter((id) => !inSets.has(id));
  const fx = ids.filter((id) => FX_SLOTS.has(itemById(id)?.slot ?? ""));
  // 12/12 펫·탈것 (protocol boutiquePets — 펫 9 · 탈것 6, 표 순서 그대로)
  const pets = ids.filter((id) => itemById(id)?.slot === "pet");
  return [
    ...BOUTIQUE_BODIES.filter((b) => b.map === map).map((b): BoutiqueGoods => ({ kind: "body", id: b.id, price: b.price, group: "외형" })),
    ...pets.map((id) => row(id, "펫·탈것")),
    ...fx.map((id) => row(id, "오라·발자국")),
    ...sets.flatMap((s) => s.items.map((id) => row(id, s.name))),
    ...ids.filter((id) => !fx.includes(id) && !pets.includes(id)).map((id) => row(id, "낱개")),
  ];
}
export const boutiqueGoodsOf = (map: BoutiqueMap, id: string) => boutiqueGoods(map).find((g) => g.id === id);
/** 묶음 이름 → 한 벌 id (한 벌 입어 보기) */
export const boutiqueSetOf = (map: BoutiqueMap): Record<string, string> => Object.fromEntries(BOUTIQUE_SETS.filter((s) => s.map === map).map((s) => [s.name, s.id]));
export const boutiqueGoodsName = (g: { kind: BoutiqueKind; id: string }) => (g.kind === "body" ? bodyLabel(g.id) : (itemById(g.id)?.name ?? g.id));
export const boutiqueBodyDesc = (id: string) => BOUTIQUE_BODIES.find((b) => b.id === id)?.desc ?? "";

// ── 문구 한곳 (짧은 해요체 · 표준 게임 용어) ──
export type BoutiqueCopy = {
  title: string;
  hello: string;
  listLabel: string;
  loading: string;
  /** 상인 이름 (말 걸기 안내 · 이름표 — 이름표가 따로 있으면 tag) */
  merchant: string;
  /** 머리 위 이름표 아랫줄 (없으면 merchant). 윗줄은 title */
  tag?: string;
  /** 가까이 가면 상인이 가끔 하는 한마디 (말풍선) */
  lines: readonly string[];
};
export const BOUTIQUE_COPY: Readonly<Record<BoutiqueMap, BoutiqueCopy>> = {
  sea: {
    title: "달물결 서프숍",
    hello: "바닷가에서 입기 좋은 옷과 펫·탈것이에요. 모두 영구로 가져요.",
    listLabel: "달물결 서프숍 물건",
    loading: "진열대를 정리하는 중이에요…",
    merchant: "서프숍 마레",
    tag: "마레",
    lines: ["바닷바람엔 리넨 셔츠가 딱이에요.", "입어 보는 건 공짜예요.", "물놀이 갈 땐 래시가드 챙겨요.", "노을 질 때 입으면 더 예뻐요."],
  },
  camp: {
    title: "산들 아웃도어",
    hello: "캠핑장에서 입기 좋은 옷과 펫·탈것이에요. 모두 영구로 가져요.",
    listLabel: "산들 아웃도어 물건",
    loading: "진열대를 정리하는 중이에요…",
    merchant: "산들 실장",
    lines: ["캠핑장 밤은 쌀쌀해요. 한 겹 더 챙겨요.", "입어 보는 건 공짜예요.", "모닥불 옆엔 플리스가 최고예요.", "셸 하나면 비 와도 괜찮아요."],
  },
};
/** 상인 말 걸기 안내 (E·탭 칸) */
export const boutiqueTalkLabel = (map: BoutiqueMap) => `${BOUTIQUE_COPY[map].merchant}에게 말 걸기`;
export const BOUTIQUE_MSG = {
  far: "상인 가까이에서 살 수 있어요.",
  notSold: "이 가게에서 팔지 않는 물건이에요.",
  owned: "이미 가지고 계세요.",
  notEnough: "포인트가 모자라요.",
  ticket: "가방에 같은 꾸미기 이용권이 있어요. 먼저 입은 뒤에 사요.",
} as const;
