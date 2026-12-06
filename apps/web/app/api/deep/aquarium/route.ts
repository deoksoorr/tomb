import { z } from "zod";
import { aquaBuy, aquaFill, aquaShop, aquaTank, type AquaBuyResult, type AquaShopStatus, type AquaTankView } from "@/lib/deep/aquarium";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const HOUSE = z.string().regex(/^[a-z0-9_:-]{1,40}$/i, "집 id가 올바르지 않아요.");
const U = z.string().regex(/^[a-z0-9]{1,8}$/, "가구 id가 올바르지 않아요.");
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("buy"), id: z.string().regex(/^[a-z0-9_]{1,40}$/, "물건 id가 올바르지 않아요.") }),
  z.object({ action: z.literal("fill"), house: HOUSE, u: U, picks: z.array(z.string().regex(/^[a-z0-9_:]{1,40}$/)).max(8) }),
]);

/**
 * 12/5 심해 수족관 (lib/deep/aquarium).
 *  GET                      → 해변 수족관 문어 판매 창: 파는 수족관 · 내 진주 · 집이 있는지
 *  GET ?house=…&u=…         → 집 안 수조 들여다보기: 든 미니어처 · 집주인이 잡은 심해 몬스터 · (집주인이면) 가진 동료 물고기
 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const q = new URL(req.url).searchParams;
  if (q.has("house")) {
    const house = HOUSE.safeParse(q.get("house"));
    const u = U.safeParse(q.get("u"));
    if (!house.success || !u.success) throw new HttpError(400, "BAD_REQUEST", "수조를 찾을 수 없어요.");
    return json<AquaTankView>(await aquaTank(visitorId, house.data, u.data));
  }
  await rateLimit("shop", req, visitorId);
  return json<AquaShopStatus>(await aquaShop(visitorId));
});

/**
 *  { action: "buy", id }                 → 진주로 사기 (가구 가방 +1). 집이 없으면 409 NO_HOUSE, 진주가 모자라면 409 NO_PEARLS
 *  { action: "fill", house, u, picks }   → 수조 미니어처 고르기 (집주인만 · 잡은 것만 · 칸 수까지)
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const b = await readBody(req, Body);
  await rateLimit("shop", req, visitorId);
  if (b.action === "buy") return json<AquaBuyResult>(await aquaBuy(visitorId, b.id));
  return json<AquaTankView>(await aquaFill(visitorId, b.house, b.u, b.picks));
});
