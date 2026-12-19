import { BUBBLE_THEMES, BUBBLE_THEME_TERM_MS, itemById, NAME_THEMES, nameThemeOf } from "@tomb/protocol";
import { SPARK_SHOP } from "@/game/world/sparkLayout";

// 12/17 마을 「반짝 공방」 꾸밈샵 (화면·서버 공용 — 판매 목록 · 자리 · 문구). 기획 ~/Desktop/목요일작업/꾸밈샵전광판_1217 (D4·D5·D13).
//  - 반짝 씨(모닥불 왼쪽 해먹 위 — game/world/sparkLayout)에게 말을 걸면 창. 창은 수레·부티크 상점 창 틀 그대로 (components/bungeo/CartShopDialog)
//  - 말풍선 테마 18종: 12/18 운영자 결정 10일 기간제 (다시 사면 10일 연장 · 되팔기 불가 · 상시 판매)
//  - 12/17 이름표 테마 18종 (이름 글자 칸 · protocol nameThemes): 영구 소장 · 되팔기 불가 · 테마별 고급 40,000~60,000 · 희귀 80,000~110,000 · 전설 150,000~200,000P

/** 서버 구매: 말을 건 자리가 반짝 씨에게서 이만큼 안이어야 산다 */
export const SPARK_BUY_RADIUS = 96;
export function sparkNear(at: { map?: string; x?: number; y?: number } | null | undefined): boolean {
  if (!at || at.map !== "village" || typeof at.x !== "number" || typeof at.y !== "number") return false;
  return Math.hypot(at.x - SPARK_SHOP.x, at.y - SPARK_SHOP.y) <= SPARK_BUY_RADIUS;
}

export const SPARK_GRADE_LABEL = { common: "일반", fine: "고급", rare: "희귀", legend: "전설" } as const;
export type SparkGoods = { id: string; price: number; group: string };
/** 판매 목록 (시안 01 순서 · 등급 묶음) */
export function sparkGoods(): SparkGoods[] {
  return [
    ...BUBBLE_THEMES.map((r) => ({ id: r.id, price: r.price, group: `말풍선 · ${SPARK_GRADE_LABEL[r.grade]}` })),
    ...NAME_THEMES.map((r) => ({ id: r.id, price: r.price, group: `이름 글자 · ${SPARK_GRADE_LABEL[r.grade]}` })),
  ];
}
export const sparkGoodsOf = (id: string) => sparkGoods().find((g) => g.id === id);
export const sparkGoodsName = (id: string) => itemById(id)?.name ?? id;
/** 12/17 이름표 테마는 영구로만 판다 (말풍선은 10일 기간제) */
export const sparkIsPermanent = (id: string): boolean => !!nameThemeOf(id);
export const SPARK_TERM_DAYS = Math.round(BUBBLE_THEME_TERM_MS / 86_400_000);

export const SPARK_COPY = {
  title: "반짝 공방",
  hello: `말풍선과 이름 글자를 꾸며요. 말풍선은 한 번 사면 ${SPARK_TERM_DAYS}일(다시 사면 ${SPARK_TERM_DAYS}일 연장), 이름 글자는 영구예요. 되팔 수 없어요.`,
  listLabel: "반짝 공방 물건",
  loading: "반짝이를 고르는 중이에요…",
  /** 탭: 말풍선 = 10일 기간제(창 config.term), 이름표 = 영구 (term null) */
  tabs: [
    { label: "말풍선", ready: true, group: "말풍선" },
    { label: "이름 글자", ready: true, group: "이름 글자", term: null },
  ],
} as const;
export const SPARK_MSG = {
  far: "반짝 씨 가까이에서 살 수 있어요.",
  notSold: "이 가게에서 팔지 않는 물건이에요.",
  owned: "이미 영구로 가지고 계세요.",
  notEnough: "포인트가 모자라요.",
} as const;
