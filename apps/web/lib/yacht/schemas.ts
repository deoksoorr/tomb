import { z } from "zod";
import { DINGHY_BERTH_NS, DINGHY_DESIGNS, MARINA_BERTH_COUNT, MARINA_CHANNELS, YACHT_DESIGN_IDS, YACHT_DYE_PARTS } from "./catalog";
import { checkYachtName } from "./text";

// 12/9 요트 요청 본문 검증 (zod)

z.config(z.locales.ko());

/** 12/10 채널마다 한 척 — 요청마다 「지금 채널의 내 배」 채널 */
export const yachtChannel = z
  .number("채널 번호가 올바르지 않아요.")
  .int("채널 번호가 올바르지 않아요.")
  .min(1, `채널은 1~${MARINA_CHANNELS} 중 하나예요.`)
  .max(MARINA_CHANNELS, `채널은 1~${MARINA_CHANNELS} 중 하나예요.`);
/** 요트 칸 1~8 · 12/16 쪽배 칸 11~14 (어느 쪽인지는 서비스가 kind로 다시 본다) */
const berth = z
  .number("정박 칸을 골라 주세요.")
  .int("정박 칸을 골라 주세요.")
  .min(1, `정박 칸은 1~${MARINA_BERTH_COUNT}번 중에서 골라 주세요.`)
  .max(DINGHY_BERTH_NS[DINGHY_BERTH_NS.length - 1], `정박 칸은 1~${MARINA_BERTH_COUNT}번 중에서 골라 주세요.`)
  .refine((n) => n <= MARINA_BERTH_COUNT || DINGHY_BERTH_NS.includes(n), `정박 칸은 1~${MARINA_BERTH_COUNT}번 중에서 골라 주세요.`);
const design = z.enum([...YACHT_DESIGN_IDS, ...DINGHY_DESIGNS] as unknown as ["modern", "runabout", "catamaran", "trawler", "party", "skiff", "lograft", "sloop"], "알 수 없는 요트 디자인이에요.");
/** 12/16 쪽배 요청 (없으면 요트) */
const kind = z.literal("dinghy").optional();
const yachtName = z.unknown().transform((v, ctx) => {
  const r = checkYachtName(v);
  if (r.ok) return r.text;
  ctx.addIssue({ code: "custom", message: r.reason });
  return z.NEVER;
});

export const MarinaQuerySchema = z.coerce.number("채널 번호가 올바르지 않아요.").pipe(yachtChannel);
/** 12/10 GET ?ch= (없으면 null — 가장 먼저 분양받은 배) */
export function yachtChQuery(v: string | null): number | null {
  if (v === null || v === "") return null;
  const r = MarinaQuerySchema.safeParse(v);
  return r.success ? r.data : null;
}
export const YachtBuySchema = z.object({ ch: yachtChannel, berth, design, name: yachtName.optional(), kind });
export const YachtUpgradeSchema = z.object({ ch: yachtChannel, to: z.union([z.literal(2), z.literal(3)], "올릴 단계를 다시 골라 주세요.") });
export const YachtDesignSchema = z.object({ ch: yachtChannel, design, kind });
export const YachtNameSchema = z.object({ ch: yachtChannel, name: yachtName, kind });
/** from = 옮길 배가 있는 채널 (지금 채널), ch·berth = 옮겨 갈 칸 */
export const YachtMoveSchema = z.object({ from: yachtChannel, ch: yachtChannel, berth, kind });
export const YachtDyeResetSchema = z.object({ ch: yachtChannel, kind, part: z.enum(YACHT_DYE_PARTS as unknown as ["hull", "accent"], "염색할 곳을 다시 골라 주세요."), reset: z.literal(true) });
