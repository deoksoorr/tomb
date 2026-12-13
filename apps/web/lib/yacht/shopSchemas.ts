import { z } from "zod";
import { YACHT_GEAR_SLOTS } from "./gear";
import { yachtChannel as ch } from "./schemas";

// 12/9 선박용품점 요청 본문 (zod). 12/10 ch = 지금 채널 (그 채널의 내 배에 끼우기·갑판 저장 — 보관함은 계정 공용). 갑판 배치의 칸·겹침·보관함 검사는 lib/yacht/gear checkDeck (서버 shopService)

z.config(z.locales.ko());

export const YachtShopBuySchema = z.object({ ch, itemId: z.string("물건을 골라 주세요.").min(1).max(40) });
export const YachtGearSchema = z.object({
  ch,
  slot: z.enum(YACHT_GEAR_SLOTS as unknown as [string, ...string[]], "끼울 곳을 다시 골라 주세요."),
  itemId: z.string().min(1).max(40).nullable(),
});
const placed = z.object({
  u: z.string().regex(/^[a-z0-9]{1,8}$/, "배치가 올바르지 않아요."),
  i: z.string().min(1).max(40),
  x: z.number().int().min(0).max(80),
  y: z.number().int().min(0).max(40),
  r: z.number().int().min(0).max(3),
  /** 천 염색 색 (서버는 무시 — 저장된 색을 그대로 이어 붙인다) */
  c: z.string().max(12).optional(),
});
export const YachtFurnDyeResetSchema = z.object({ ch, u: z.string().regex(/^[a-z0-9]{1,8}$/, "가구를 다시 골라 주세요."), reset: z.literal(true) });
export const YachtDeckSchema = z.object({ ch, deck: z.array(placed).max(40, "가구가 너무 많아요."), base: z.number().int().optional(), /** 12/13 운영자 어업지도단속선 갑판 */ patrol: z.literal(true).optional() });
