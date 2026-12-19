import { checkNewName, NAME_TAKEN_MESSAGE } from "@tomb/protocol";
import { runAfter } from "@/lib/analyticsService";
import { handler, HttpError, json } from "@/lib/http";
import { notifyOwnerRenamed } from "@/lib/housing/homesNotify";
import { forgetOwnerName } from "@/lib/ownerNames";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { statueLookChanged } from "@/lib/statue/service";
import { getAccounts } from "@/lib/store";
import { loadMe, NAME_CHANGE_COOLDOWN_MS } from "@/lib/store/accounts";
import { NAME_CHANGE_PRICE, type NameChangeResponse } from "@/lib/types";
import { NameChangeSchema, readBody } from "@/lib/validate";

/**
 * 닉네임 변경 `{ name }`: 첫 변경은 무료, 그다음부터 NAME_CHANGE_PRICE 포인트, NAME_CHANGE_COOLDOWN_DAYS일에 한 번.
 * 이미 세운 묘비의 상주 이름은 그때 기록 그대로 두고, 계정 이름(랭킹·소식 표시명)만 바뀐다.
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { name } = await readBody(req, NameChangeSchema);
  await rateLimit("shop", req, visitorId);
  const accounts = getAccounts();
  const now = Date.now();
  // 11/16 바꾸는 이름은 8자까지 (포인트·대기 기간을 쓰기 전에 거른다)
  const fresh = checkNewName(name, (await accounts.appearance(visitorId, now)).name);
  if (!fresh.ok) throw new HttpError(400, "INVALID_INPUT", fresh.reason);
  const r = await accounts.changeName(visitorId, name, now, NAME_CHANGE_PRICE, NAME_CHANGE_COOLDOWN_MS);
  if (!r.ok && r.reason === "cooldown") {
    const retry = String(Math.ceil((r.nextAllowedAt - now) / 1000));
    throw new HttpError(429, "NAME_COOLDOWN", "닉네임은 7일에 한 번만 바꿀 수 있어요.", { "Retry-After": retry, "X-Next-Allowed-At": String(r.nextAllowedAt) });
  }
  // 닉네임 중복 금지: 다른 계정이 쓰는 이름(비교 키가 같은 이름 포함)이면 포인트·대기 기간을 쓰지 않고 거절
  if (!r.ok && r.reason === "taken") throw new HttpError(409, "NAME_TAKEN", NAME_TAKEN_MESSAGE);
  if (!r.ok) throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
  // 12/19 집·요트 주인 이름표도 바로 새 이름으로 (lib/ownerNames — 다른 인스턴스는 길어야 30초 뒤)
  forgetOwnerName(visitorId);
  runAfter(() => notifyOwnerRenamed(visitorId, now).catch(() => undefined));
  // 12/9 동상(1·2·3위)이면 바뀐 이름을 모든 채널 동상·1위 왕관(머리 위 — 판의 1위 이름으로 찾는다)에 바로 (lib/statue)
  runAfter(() => statueLookChanged(visitorId, now).catch(() => undefined));
  return json<NameChangeResponse>({ me: await loadMe(accounts, visitorId, now), cost: r.cost, nextAllowedAt: now + NAME_CHANGE_COOLDOWN_MS });
});
