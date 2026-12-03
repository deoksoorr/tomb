import type { Me } from "../types";
import type { ActiveBuff, CookOutcome } from "./rules";
import type { OrderBoard } from "./orders";

// 요리 API 계약 (서버 ↔ UI)

/** 요리 칸·걸린 버프·레시피 도감·만든 수 */
export type CookState = {
  /** 요리 칸 id(요리 r_… · 탄 요리 x_…) → 개수 */
  food: Record<string, number>;
  /** 끝나지 않은 버프 */
  buffs: ActiveBuff[];
  /** 요리 경험치 (요리 칭호) */
  xp: number;
  /** 레시피 → 만든 수 (실패 포함 — 기록용, 12/2부터 확률에는 안 쓴다) */
  crafts: Record<string, number>;
  /** 레시피 → 성공한 수 */
  made: Record<string, number>;
  /** 레시피 → 처음 성공한 날 (레시피 도감) */
  first: Record<string, string>;
  /** 12/2 오늘(게임 날짜 — KST 새벽 5시 기준) 경험치 횟수: 레시피 id(정체불명 죽은 mystery) → 만든 수 (하루 COOK_XP_DAILY_PER_RECIPE번까지 경험치) */
  xpToday: Record<string, number>;
  /** 12/3 오늘의 주문 3개와 이 계정이 낸 것 (의뢰 게시판 [오늘의 주문] · 가방 [요리] 칸 표시) */
  orders: OrderBoard;
};

/**
 * 요리하기 결과. food = 요리 칸에 들어간 것 (실패면 탄 요리), got = 들어간 수, lost = 대성공인데 칸이 모자라 못 넣은 수,
 * kept = 칭호로 남은 재료 (종 id), isNew = 처음 성공 (도감), xp = 바뀐 뒤 경험치, chance = 이번 성공 확률
 */
export type CookResponse = {
  outcome: CookOutcome;
  /** 만든 레시피 (정체불명 죽이면 null) */
  recipe: string | null;
  food: string;
  got: number;
  lost?: number;
  kept?: string;
  /** 12/1 여러 번 만들기 (n이 2 이상일 때만): 실제로 만든 수 · 결과마다 수 · 요리 칸에 들어간 요리·탄 요리 수 · 남은 재료(칭호) */
  batch?: { n: number; ok: number; great: number; burnt: number; got: number; gotBurnt: number; kept?: Record<string, number> };
  isNew: boolean;
  /** 12/3 비밀 레시피를 서버에서 처음 찾았다 (마을 소식으로 알렸다) */
  secretFirst?: true;
  xp: number;
  gainedXp: number;
  /** 12/2 오늘 이 요리(정체불명 죽은 그 종류)로 경험치를 더 받을 수 있는 횟수 */
  xpLeft: number;
  chance: number;
  state: CookState;
};

/** 먹기 결과. added = 붙은 버프, removed = 이번에 빠진 버프 (같은 칸·넘친 것), until = 이번 버프가 끝나는 시각 */
export type EatResponse = { food: string; added: string[]; removed: string[]; until: number; state: CookState; /** 12/1 걸린 꾸미기 버프 증서 (grants "cook" — 화면이 실시간 서버로 보낸다) */ grant?: string; /** 12/4 모닥불 나눠먹기 증서 (grants "share" — 화면이 실시간 서버로 cookShare) */ share?: string };

/** 요리 팔기 결과 (채집물 팔기 SellResponse와 같은 모양) */
export type FoodSellResponse = { sold: Record<string, number>; earned: number; capped: boolean; state: CookState; me: Me };

/**
 * 12/3 코스 요리 결과 (요리하기 결과와 같은 꼴 — 요리 창 결과 카드를 같이 쓴다). outcome은 ok(코스 하나)·burnt(탄 코스 하나),
 * recipe는 늘 null, course = 만든 코스 id
 */
export type CourseResponse = CookResponse & { course: string };

/** 12/3 오늘의 주문 내기 결과: earned = 받은 포인트 (포인트 이벤트 배수 포함) */
export type OrderResponse = { idx: number; food: string; earned: number; state: CookState; me: Me };
