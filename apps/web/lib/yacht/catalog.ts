import { HOUSING_CHANNELS, isHousingChannel } from "../housing/catalog";
import { MARINA_BERTH_OPEN } from "@tomb/protocol";

// 12/9 달물결 마리나 요트 1차 (정박) 값·규칙표. 서버·화면이 같이 쓴다 — 그림(game/sea/yacht/yachtArt.ts)은 여기서 부르지 않는다 (서버 번들 가볍게).
// 디자인 이름·가구 상한은 yachtArt와 같아야 한다 (catalog.test.ts가 그림 쪽 YACHT_DESIGNS·deckGrid.cap·seats와 맞춰 본다).
//
// 규칙 (기획서 「달물결 요트 선착장 기획안」 — 운영자 확정):
//  - 12/10 운영자 「집처럼 채널마다 한 척씩인데, 두 번째 배부터 값은 10배로」: 한 계정이 채널마다 한 척씩 (같은 채널엔 한 척).
//    다른 채널에 내 요트가 있으면 분양가만 ×10 (YACHT_EXTRA_BUY_MULT — 500,000P). 단계 올리기·디자인 바꾸기·칸 옮기기 값은 배마다 보통 규칙 그대로.
//    채널마다 마리나 정박 칸 6개(12/10 12 → 6 — 채널당 6척 한정), 채널별로 따로 분양 (집 분양과 같은 방식).
//  - 단계: 1 분양 50,000P → 2 +100,000P → 3 +200,000P (합계 350,000P). 탑승(주인 포함) 3·5·7, 갑판 낚시 자리 3·5·7.
//  - 디자인 5종은 분양 때 고르고(무료) 단계를 올려도 줄기가 이어진다. 나중에 디자인만 바꾸면 값을 낸다 (집 외관 바꾸기처럼 — YACHT_DESIGN_FEE_RATE).
//  - 가구 상한은 디자인·단계마다 다르다 (YACHT_FURNITURE_CAP — 카타마란 3단계 28 · 런어바웃 3단계 7).
//  - 칸 옮기기 = 집 이사와 같다: 같은 채널 안 빈 칸으로만 (12/10 운영자 — 다른 채널로는 서버가 거절). 이전비 = 요트 값(보통 분양가 기준)의 50%, 7일에 한 번, 단계·디자인·염색·이름·갑판 가구 그대로.
//  - 7일 접속 없으면 칸에서 빠진다 (배마다 — 주인 접속 기준이라 여러 척이면 같이 빠진다. 집 휴면 정리와 같다 — 그 배에 낸 값 100%를 선물함으로, 갑판 가구 보관함은 그대로).
//  - 스스로 철거(팔기)는 없다 (12/10 운영자: 「셀프 철거는 없애 줘, 차라리 이사 비용으로」) — 칸 옮기기(이전비)만, 7일 휴면이면 자동 회수.

export type YachtTierId = 1 | 2 | 3;
export const YACHT_TIER_IDS: readonly YachtTierId[] = [1, 2, 3];
export const isYachtTier = (n: unknown): n is YachtTierId => n === 1 || n === 2 || n === 3;

/** 판매 디자인 5종 (옛 범선 「클래식 세일」은 팔지 않는다). 그림 쪽 이름 YachtDesign과 같은 id */
export const YACHT_DESIGN_IDS = ["modern", "runabout", "catamaran", "trawler", "party"] as const;
/** 판매 디자인 (분양·디자인 바꾸기) */
export type YachtSellDesignId = (typeof YACHT_DESIGN_IDS)[number];
/** 12/13 patrol = 운영자 어업지도단속선 (채널마다 운영자에게 한 척 — 판매 목록·분양 창엔 없다: lib/yacht/patrol) */
export type YachtDesignId = YachtSellDesignId | "patrol";
export const isYachtDesign = (s: unknown): s is YachtSellDesignId => typeof s === "string" && (YACHT_DESIGN_IDS as readonly string[]).includes(s);
/** 저장소에서 읽을 때 (판매 디자인 + 어업지도단속선) */
export const isAnyYachtDesign = (s: unknown): s is YachtDesignId => isYachtDesign(s) || s === "patrol";
export const YACHT_DEFAULT_DESIGN_ID: YachtDesignId = "modern";

/** 디자인 이름·단계별 이름·한 줄 설명 (yachtArt YACHT_DESIGNS와 같게) */
export const YACHT_DESIGN_INFO: Record<YachtDesignId, { name: string; desc: string; tierNames: readonly [string, string, string] }> = {
  modern: { name: "모던 슈퍼요트", desc: "각진 흰 선체 · 짙은 남색 통유리 띠 · 날카로운 뱃머리", tierNames: ["스포츠 보트", "플라이브리지 요트", "모던 슈퍼요트"] },
  runabout: { name: "클래식 런어바웃", desc: "반짝이는 마호가니 선체 · 크롬 · 낮고 길쭉", tierNames: ["2인 런어바웃", "그란 투리스모", "리바 크루저"] },
  catamaran: { name: "카타마란", desc: "선체 둘 + 가운데 그물 트램펄린 · 넓적한 갑판", tierNames: ["작은 쌍동선", "크루징 카타마란", "파워 카타마란"] },
  trawler: { name: "익스페디션 트롤러", desc: "무광 회색 · 주황 포인트 · 우뚝한 조타실 · 크레인", tierNames: ["포켓 트롤러", "익스페디션 트롤러", "탐사 요트"] },
  party: { name: "네온 파티 보트", desc: "폰툰 선체 · 캐노피 · 2층 파티 데크 · 밤엔 네온", tierNames: ["폰툰 보트", "더블데커", "네온 파티 요트"] },
  patrol: { name: "어업지도단속선", desc: "운영자 전용 단속정 · 경광등 · 물대포 · 조명탄", tierNames: ["어업지도단속선", "어업지도단속선", "어업지도단속선"] },
};

/** 디자인 기본 색 (#rrggbb — yachtArt YACHT_DESIGN_DYE와 같게). 염색하지 않은 칸은 이 색으로 그린다 */
export const YACHT_DESIGN_COLORS: Record<YachtDesignId, { hull: string; accent: string }> = {
  modern: { hull: "#f6f7f8", accent: "#2c3442" },
  runabout: { hull: "#8e3e1e", accent: "#f4eee2" },
  catamaran: { hull: "#f4f6f8", accent: "#1fa8b8" },
  trawler: { hull: "#4e5862", accent: "#f07a28" },
  party: { hull: "#f6f7f9", accent: "#ff3ad8" },
  patrol: { hull: "#f4f6f8", accent: "#22397a" },
};

/** 단계: 올리는 값(1단계 = 분양가) · 탑승 인원(주인 포함) · 갑판 낚시 자리 · 속도 배수(2차 출항) */
export const YACHT_TIERS: Record<YachtTierId, { price: number; riders: number; seats: number; speed: number }> = {
  1: { price: 50_000, riders: 3, seats: 3, speed: 1 },
  2: { price: 100_000, riders: 5, seats: 5, speed: 1.15 },
  3: { price: 200_000, riders: 7, seats: 7, speed: 1.3 },
};
export const YACHT_BUY_PRICE = YACHT_TIERS[1].price;
/** 12/10 두 번째 배부터 분양가 배수 (다른 채널에 내 요트가 있으면 — 단계·디자인·칸 옮기기 값엔 안 붙는다) */
export const YACHT_EXTRA_BUY_MULT = 10;
/** 분양가: 다른 채널에 내 요트가 있으면(others > 0) ×10 — 50,000 · 500,000 */
export const yachtBuyPrice = (others: number): number => (others > 0 ? YACHT_BUY_PRICE * YACHT_EXTRA_BUY_MULT : YACHT_BUY_PRICE);
/** 그 단계까지 낸 값 합 (분양가 + 단계 올리기) — 50,000 · 150,000 · 350,000 */
export const yachtValue = (tier: YachtTierId): number => YACHT_TIER_IDS.filter((t) => t <= tier).reduce((s, t) => s + YACHT_TIERS[t].price, 0);
export const nextYachtTier = (tier: YachtTierId): YachtTierId | null => (tier < 3 ? ((tier + 1) as YachtTierId) : null);

/** 갑판 가구 상한 (디자인 × 단계 — yachtArt deckGrid.cap과 같게) */
export const YACHT_FURNITURE_CAP: Record<YachtDesignId, Record<YachtTierId, number>> = {
  modern: { 1: 5, 2: 11, 3: 12 },
  runabout: { 1: 2, 2: 6, 3: 7 },
  catamaran: { 1: 6, 2: 16, 3: 28 },
  trawler: { 1: 4, 2: 10, 3: 15 },
  party: { 1: 8, 2: 13, 3: 20 },
  // 12/13 어업지도단속선 (1단계 한 장 — 조타실·키·깃대가 갑판 대부분이라 앞 갑판 둘)
  patrol: { 1: 2, 2: 2, 3: 2 },
};
export const yachtFurnitureCap = (design: YachtDesignId, tier: YachtTierId): number => YACHT_FURNITURE_CAP[design][tier];

/** 채널마다 분양하는 정박 칸 수 (12/10 운영자 「6대까지만」 12 → 6, 12/13 8 — 칸 자리는 protocol seaMarina, 자리만 있는 9번은 protocol MARINA_BERTH_OPEN으로 연다) */
export const MARINA_BERTH_COUNT = MARINA_BERTH_OPEN;
export const isBerth = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MARINA_BERTH_COUNT;
/** 마리나가 있는 채널 (집 채널과 같다) */
export const MARINA_CHANNELS = HOUSING_CHANNELS;
export const isMarinaChannel = isHousingChannel;
export const berthLabel = (ch: number, berth: number) => `${ch}채널 마리나 ${berth}번 칸`;

/** 디자인 바꾸기 값 = 지금 요트 값 × 이 비율 (10P 올림) — 1단계 5,000 · 2단계 15,000 · 3단계 35,000P. 분양 때 고르는 건 무료 */
export const YACHT_DESIGN_FEE_RATE = 0.1;
export const yachtDesignFee = (tier: YachtTierId): number => Math.ceil((yachtValue(tier) * YACHT_DESIGN_FEE_RATE) / 10) * 10;

/**
 * 칸 옮기기: 이전비 = 낸 값 × 50% (10P 올림), 7일에 한 번 (집 이사 MOVE_FEE_RATE·MOVE_COOLDOWN_MS와 같은 값).
 * 12/10 두 번째 배(분양가 10배)도 이전비는 보통 규칙 — 서비스가 min(낸 값, 그 단계 요트 값)을 넣는다 (yachtMoveBase)
 */
export const YACHT_MOVE_FEE_RATE = 0.5;
export const YACHT_MOVE_COOLDOWN_MS = 7 * 86_400_000;
export const yachtMoveFee = (paid: number): number => Math.ceil((Math.max(0, paid) * YACHT_MOVE_FEE_RATE) / 10) * 10;
/** 이전비 바탕: 낸 값이되, 두 번째 배의 분양가 10배 몫은 빼고 (그 단계 보통 요트 값까지) */
export const yachtMoveBase = (paid: number, tier: YachtTierId): number => Math.min(Math.max(0, paid), yachtValue(tier));

/** 기본색 되돌리기 값 (염색 되돌리기 DYE_RESET_PRICE와 같은 150P) */
export const YACHT_DYE_RESET_PRICE = 150;

/** 배 이름 글자 수 (이름표 한 줄) */
export const YACHT_NAME_MAX = 10;
/** 이름을 안 지었을 때 (이름표엔 주인 닉네임 + 이 이름) */
export const yachtDefaultName = (design: YachtDesignId, tier: YachtTierId) => YACHT_DESIGN_INFO[design].tierNames[tier - 1];

/** 염색 칸: hull 선체 · accent 포인트 띠 */
export const YACHT_DYE_PARTS = ["hull", "accent"] as const;
export type YachtDyePart = (typeof YACHT_DYE_PARTS)[number];
export const YACHT_DYE_PART_NAME: Record<YachtDyePart, string> = { hull: "선체", accent: "포인트 띠" };
/**
 * 기존 염색권 체계(lib/dye)에 쓰는 염색 대상 이름. 캐릭터 부위·꾸미기 id와 겹치지 않는다.
 * 무작위·색 확정·고정 색·특수색 염색권 모두 이 대상으로 칠하면 요트 기록(hull·accent)에 같이 남는다 (lib/dye/service changed → syncYachtDye)
 */
export const YACHT_DYE_TARGETS: Record<YachtDyePart, string> = { hull: "yacht:hull", accent: "yacht:accent" };
/** 12/10 채널마다 한 척: 칠할 배 = 그 채널의 내 요트 ("yacht:hull:3" — 채널 없는 옛 대상 "yacht:hull"은 가장 먼저 분양받은 배) */
export const yachtDyeTarget = (part: YachtDyePart, ch: number): string => `${YACHT_DYE_TARGETS[part]}:${ch}`;
const YACHT_DYE_RE = /^yacht:(hull|accent)(?::([1-9][0-9]?))?$/;
export const yachtDyePartOf = (target: unknown): YachtDyePart | null => {
  const m = typeof target === "string" ? YACHT_DYE_RE.exec(target) : null;
  return m ? (m[1] as YachtDyePart) : null;
};
/** 요트 염색 대상의 채널 (선체·띠 "yacht:hull:3" · 가구 "yachtf:u:3"), 없으면 null */
export const yachtDyeChOf = (target: unknown): number | null => {
  if (typeof target !== "string") return null;
  const m = YACHT_DYE_RE.exec(target) ?? YACHT_FURN_DYE_RE.exec(target);
  return m?.[2] ? Number(m[2]) : null;
};
/**
 * 12/9 갑판 가구 천 염색 대상 "yachtf:{배치 u}" — 선체처럼 기존 염색권(무작위·색 확정·특수색·고정 색)으로 칠하고, 칠한 색은 그 배치(DeckPlaced.c)에 남는다.
 * 천이 있는 가구(shopCatalog dye)만. 기본색 되돌리기는 선체와 같은 150P (YACHT_DYE_RESET_PRICE)
 */
export const YACHT_FURN_DYE_PREFIX = "yachtf:";
/** ch = 12/10 그 가구가 놓인 배의 채널 ("yachtf:u:3" — 없으면 내 배 중 그 배치가 있는 배) */
export const yachtFurnDyeTarget = (u: string, ch?: number) => `${YACHT_FURN_DYE_PREFIX}${u}${ch ? `:${ch}` : ""}`;
const YACHT_FURN_DYE_RE = /^yachtf:([a-z0-9]{1,8})(?::([1-9][0-9]?))?$/;
export const yachtFurnDyeU = (target: unknown): string | null => {
  const m = typeof target === "string" ? YACHT_FURN_DYE_RE.exec(target) : null;
  return m ? m[1] : null;
};
/** 요트 염색 대상 (선체·띠·갑판 가구) — 염색 창이 캐릭터 대신 요트 그림을 쓴다 */
export const isYachtDyeTarget = (target: unknown): boolean => yachtDyePartOf(target) !== null || yachtFurnDyeU(target) !== null;
