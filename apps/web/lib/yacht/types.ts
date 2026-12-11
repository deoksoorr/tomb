import type { YachtDesignId, YachtTierId } from "./catalog";
import type { YachtGear } from "./gear";

// 12/9 요트 API 계약 (서버·화면 공용). 계정 id는 내보내지 않는다: 요트 id는 계정 id의 HMAC (집 id와 다른 HMAC).

/** 갑판에 놓은 가구 하나 (집 Placed와 같은 모양). u = 배치 고유 id, i = 선박용품점 가구 id(lib/yacht/shopCatalog), x·y = 갑판 격자 칸(yachtArt deckGrid), r = 0..3 */
export type DeckPlaced = {
  u: string;
  i: string;
  x: number;
  y: number;
  r: number;
  /** 12/9 천 염색 색 ("#rrggbb", 특수색이면 "#rrggbb~g") — 없으면 가구 기본색. 염색권으로만 바뀐다 (갑판 저장 요청의 c는 서버가 무시하고 저장된 색을 이어 붙인다) */
  c?: string;
};

/**
 * 공개 요트 (내 요트 창·마리나 그림·둘러보기). hull·accent = 염색 색("#rrggbb", 특수색이면 "#rrggbb~g" — @tomb/protocol dyeHex·dyeSpecialOf), null = 디자인 기본색.
 * name = 지은 배 이름 (안 지었으면 "" — 화면은 yachtDefaultName으로 단계 이름을 쓴다)
 */
export type PublicYacht = {
  id: string;
  ch: number;
  berth: number;
  tier: YachtTierId;
  design: YachtDesignId;
  hull: string | null;
  accent: string | null;
  name: string;
  ownerName: string;
  deck: DeckPlaced[];
  /** 12/9 선박용품점 장착 (깃발·선체 무늬·이름판·조명·뱃고동·물살 — 없는 칸 = 기본, lib/yacht/gear) */
  gear?: YachtGear;
  createdAt: number;
  updatedAt: number;
};

/** 마리나 한 칸의 배 (정박 그림 · 이름표) */
export type MarinaYacht = Omit<PublicYacht, "createdAt" | "updatedAt">;

/** GET /api/yacht/berths?ch= — 그 채널 마리나 6칸 (빈 칸은 빠진다). generatedAt = 만든 시각 (집 바뀜 알림 v와 견준다) */
export type MarinaResponse = { ch: number; berths: number; yachts: MarinaYacht[]; generatedAt: number };

/**
 * 이 사람 기준 값표 (화면은 이 값을 그대로 보여 준다).
 * upgrade = 다음 단계 값 (3단계면 null), design = 디자인 바꾸기 값, move = 칸 옮기기 (fee = 이전비, readyAt = 다시 옮길 수 있는 때 — 0 = 지금),
 * dyeReset = 기본색 되돌리기 값 (스스로 철거는 없다 — 12/10)
 */
export type YachtPrices = {
  /** 분양가 (12/10 다른 채널에 내 요트가 있으면 10배 — buyExtra) */
  buy: number;
  /** 12/10 다른 채널에 내 요트가 있어서 두 번째 배 값(분양가 ×10)인지 */
  buyExtra: boolean;
  upgrade: { to: YachtTierId; price: number } | null;
  design: number;
  move: { fee: number; readyAt: number } | null;
  dyeReset: number;
};

/** 12/10 내 요트 목록 한 줄 (채널마다 한 척 — 둘러보기·칸 옮기기·분양 창 값 줄) */
export type FleetYacht = Pick<PublicYacht, "id" | "ch" | "berth" | "tier" | "design" | "hull" | "accent" | "name">;

/**
 * GET·POST /api/yacht/* 응답 — 12/10 「지금 채널의 내 배」 기준. ch = 그 채널, yacht = 그 채널의 내 요트 (없으면 null),
 * fleet = 내 요트 전부 (채널 순), paid = 그 배에 낸 값 합 (분양 + 단계 — 칸 옮기기 이전비는 빼고)
 */
export type MyYachtResponse = { ch: number; yacht: PublicYacht | null; fleet: FleetYacht[]; paid: number; points: number; prices: YachtPrices };
