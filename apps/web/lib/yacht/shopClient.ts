import { request } from "../api";
import type { YachtGearSlot } from "./gear";
import type { YachtShopStatus } from "./shopService";
import type { DeckPlaced } from "./types";

// 12/9 브라우저 → /api/yacht/shop* (선박용품점 · 끼우기 · 갑판 배치). 요트 분양·이름·염색은 lib/yacht/client yachtApi

const send = (data: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });

export const yachtShopApi = {
  /** 12/10 ch = 지금 채널 (그 채널의 내 배 — 보관함은 계정 공용) */
  status: (ch: number, patrol = false) => request<YachtShopStatus>(`/api/yacht/shop?ch=${ch}${patrol ? "&patrol=1" : ""}`, { cache: "no-store" }),
  buy: (ch: number, itemId: string) => request<YachtShopStatus & { got: string }>("/api/yacht/shop", send({ ch, itemId })),
  equip: (ch: number, slot: YachtGearSlot, itemId: string | null) => request<YachtShopStatus>("/api/yacht/shop/equip", send({ ch, slot, itemId })),
  resetFurnDye: (ch: number, u: string) => request<YachtShopStatus>("/api/yacht/shop/furndye", send({ ch, u, reset: true })),
  /** 12/13 patrol = 운영자 어업지도단속선 갑판 */
  saveDeck: (ch: number, deck: DeckPlaced[], base?: number, patrol = false) => request<YachtShopStatus>("/api/yacht/shop/deck", send({ ch, deck, ...(base !== undefined ? { base } : {}), ...(patrol ? { patrol: true } : {}) })),
};
