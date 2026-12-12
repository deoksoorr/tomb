import { FOOD_STACK_MAX, FOOD_TOTAL_MAX } from "@/lib/cooking/catalog";
import { bagMaxOf } from "@/lib/forage/catalog";
import { getForageStore } from "@/lib/forage/store";
import { BAG_LEVEL_MAX } from "@/lib/forage/catalog";
import { giftKindOf, giftPearls, GIFT_TICKET_HOLD_MAX } from "@/lib/giftKinds";
import { deliverGiftQueues, giftQueueKinds, giftRoomCheck } from "@/lib/giftDeliver";
import { SNACK_HOLD_MAX } from "@/lib/sea/gull";
import { forgetTitles } from "@/lib/titlesServer";
import { giftAccountCreatedAt } from "@/lib/gifts";
import { recordError } from "@/lib/errors";
import { getRpgStore } from "@/lib/rpg/store";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getAccounts, getGifts } from "@/lib/store";
import { loadMe } from "@/lib/store/accounts";
import type { GiftClaimResponse, GiftEntry } from "@/lib/types";

const gone = () => new HttpError(404, "NOT_FOUND", "선물을 찾을 수 없어요. 보관 기간(30일)이 지났을 수 있어요.");

/** 받기: 한 번만 (원자적). 포인트는 지갑 상한까지, 아이템은 가방으로 */
export const POST = handler<{ id: string }>(async (req, { id }) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("gift", req, visitorId);
  const now = Date.now();
  const created = await giftAccountCreatedAt(visitorId, now);
  // 12/12 집 가구·사냥 물건이 든 선물은 받기 전에 자리부터 (모자라면 409 — 선물은 그대로). 안 받은 선물이 내 것인지는 받기가 다시 본다
  const peek = await getGifts().peek(visitorId, id, created, now);
  const kinds = peek ? giftQueueKinds(peek.items) : { house: false, rpg: false };
  if (peek && (kinds.house || kinds.rpg)) await giftRoomCheck(visitorId, peek.items);
  const r = await getGifts().claim(visitorId, id, created, now);
  if (!r.ok && r.reason === "gone") throw gone();
  // 12/2 재료·요리 선물: 자리가 모자라면 받지 않는다 (선물함에 그대로 — 비우고 다시 받기)
  // 12/10 한 종 한도는 없앴다 — 가방 한도(상점 가방 확장)만
  if (!r.ok && r.reason === "bag") {
    const max = bagMaxOf(await getForageStore().bagLevel(visitorId));
    throw new HttpError(409, "BAG_FULL", `채집 가방에 자리가 모자라요. (모두 ${max.toLocaleString("ko-KR")}개까지) 가방을 조금 비우고 다시 받아 주세요. 상점에서 가방을 넓힐 수도 있어요.`);
  }
  if (!r.ok && r.reason === "food") throw new HttpError(409, "FOOD_FULL", `요리 칸에 자리가 모자라요. (한 종류 ${FOOD_STACK_MAX}개, 모두 ${FOOD_TOTAL_MAX}개까지) 요리를 조금 먹거나 팔고 다시 받아 주세요.`);
  // 12/12 「모든 아이템」 자리 (선물은 그대로 남는다)
  if (!r.ok && r.reason === "yacht") throw new HttpError(409, "MAX_OWNED", "요트 보관함에 그 물건을 더 둘 수 없어요. (가구는 한 종류 10개, 그 밖의 요트 꾸미기는 1개까지)");
  if (!r.ok && r.reason === "baglv") throw new HttpError(409, "MAX_OWNED", `채집 가방이 이미 가장 넓어요. (${BAG_LEVEL_MAX}단계까지) 이 선물은 지워도 돼요.`);
  if (!r.ok && r.reason === "snack") throw new HttpError(409, "SNACK_FULL", `갈매기 과자는 한 가지를 ${SNACK_HOLD_MAX}개까지 들고 있을 수 있어요. 조금 던지고 다시 받아 주세요.`);
  if (!r.ok && r.reason === "ticket") throw new HttpError(409, "MAX_OWNED", `무료 입장권은 ${GIFT_TICKET_HOLD_MAX}장까지 들고 있을 수 있어요. 조금 쓰고 다시 받아 주세요.`);
  if (!r.ok) throw new HttpError(409, "ALREADY", "이미 받았거나 지운 선물이에요.");
  const { gift } = r;
  // 12/12 심해 진주: 받기가 쌓아 둔 것을 바로 캐릭터로 (실패해도 쌓인 그대로 — 심해 창을 열 때 다시 옮긴다)
  if (giftPearls(gift.items) > 0) await getRpgStore().takeGiftPearls(visitorId).catch((e) =>
      recordError({ kind: "gift", source: "server", message: `선물 진주 옮기기 실패: ${e instanceof Error ? e.message : String(e)}`.slice(0, 500), stack: `${visitorId} ${gift.id}`, url: `/api/gifts/${gift.id}` }, now).catch(() => undefined),
    );
  // 12/12 집 가구·사냥 물건: 대기 칸에서 곧바로 각 저장소로 (못 넣은 건 대기 칸에 남아 선물함을 열 때 다시)
  if (kinds.house || kinds.rpg || gift.items.some((i) => ["house", "rpg"].includes(giftKindOf(i.itemId).kind))) await deliverGiftQueues(visitorId, giftQueueKinds(gift.items));
  // 칭호는 이 서버가 몇 분 기억한 칭호 상태를 비운다 (바로 칭호 창에 보이게)
  if (gift.items.some((i) => giftKindOf(i.itemId).kind === "title")) forgetTitles(visitorId);
  const entry: GiftEntry = {
    id: gift.id,
    from: gift.from,
    note: gift.note,
    points: gift.points,
    items: gift.items,
    createdAt: gift.createdAt,
    expiresAt: gift.expiresAt,
    claimedAt: now,
  };
  return json<GiftClaimResponse>({ gift: entry, me: await loadMe(getAccounts(), visitorId, now), points: r.points });
});

/** 지우기 (안 받은 선물을 지우면 버려진다) */
export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("gift", req, visitorId);
  const now = Date.now();
  if (!(await getGifts().remove(visitorId, id, await giftAccountCreatedAt(visitorId, now), now))) throw gone();
  return json({ ok: true });
});
