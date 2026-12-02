import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getAccounts } from "@/lib/store";
import { loadMe } from "@/lib/store/accounts";
import type { Me } from "@/lib/types";

/** 12/2 프롤로그를 봤다고 계정에 표시 (건너뛰어도 — 기기를 바꿔도 다시 안 뜬다. 도감 [이야기]에서 다시 볼 수 있다) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("story", req, visitorId);
  const accounts = getAccounts();
  await accounts.setPrologueSeen(visitorId);
  return json<{ me: Me }>({ me: await loadMe(accounts, visitorId) });
});
