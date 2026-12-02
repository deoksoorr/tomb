import { HttpError, handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getAccounts } from "@/lib/store";
import { loadMe } from "@/lib/store/accounts";
import { STORY1_BEATS, type Story1Beat } from "@/lib/story1";
import { isStoryBeat, storyActive, type StoryCh } from "@/lib/story";
import { storyClaimRead, storyTick } from "@/lib/storyServer";
import type { Me } from "@/lib/types";
import { readBody } from "@/lib/validate";
import { z } from "zod";

const StorySchema = z.union([
  // 12/3 2·3·4장 장면
  z.object({ ch: z.union([z.literal(2), z.literal(3), z.literal(4)]), beat: z.string().max(16) }),
  // 12/2 1장 장면 (ch가 없을 때 — 위 칸이 먼저: 「start」는 두 쪽에 다 있다)
  z.object({ beat: z.enum(STORY1_BEATS as unknown as [string, ...string[]]) }),
  // 12/3 3장 순이 할머니 도시락 (모닥불 요리·바베큐·별자리를 다 했으면 3장 끝) · 2장 「한 시간 뒤…」 장면 끝 (바지락 3개 — 낚시 뒤에만)
  z.object({ do: z.enum(["lunch", "clams"]) }),
  // 12/3 옛 계정 도감 읽기: 시작(read) · 끝까지 넘김(claim — 그 장 보상 한 번)
  z.object({ read: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) }),
  z.object({ claim: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) }),
  // 12/3 2장·3장 시작 (달물결 포구·언젠가 캠핑장에 들어왔다 — 화면이 맵에 들어올 때 보낸다. 이미 시작했으면 그대로)
  z.object({ open: z.union([z.literal(2), z.literal(3)]) }),
]);

/** 12/3 이야기 진행 다시 읽기 (행동 뒤 화면이 부른다 — 내 정보 전체) */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  return json<{ me: Me }>({ me: await loadMe(getAccounts(), visitorId) });
});

/** 12/2 이야기 장면 하나를 봤다고 계정에 표시 (한 번만 — 기기를 바꿔도 다시 안 뜬다. 도감 [이야기]에서 다시 읽는다). 12/3 2·3·4장·도시락 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("story", req, visitorId);
  const body = await readBody(req, StorySchema);
  const accounts = getAccounts();
  const now = Date.now();
  if ("open" in body) await storyTick(visitorId, "open", body.open, now);
  else if ("read" in body) await accounts.storyRead(visitorId, body.read, now);
  else if ("claim" in body) {
    if (!(await storyClaimRead(visitorId, body.claim, now))) throw new HttpError(409, "STORY_NOT_NOW", "끝까지 읽으면 받을 수 있어요.");
  } else if ("do" in body) {
    const me = await loadMe(accounts, visitorId);
    const ch = body.do === "lunch" ? 3 : 2;
    if (!me.story || !storyActive(me.story.p, ch)) throw new HttpError(409, "STORY_NOT_NOW", "지금은 할 수 없어요.");
    if ((await storyTick(visitorId, body.do, 1, now)) !== ch) throw new HttpError(409, "STORY_NOT_NOW", "아직 할 일이 남았어요.");
  } else if ("ch" in body) {
    const ch = body.ch as StoryCh;
    if (!isStoryBeat(ch, body.beat)) throw new HttpError(400, "INVALID_INPUT", "모르는 장면이에요.");
    await accounts.setStoryBeat(visitorId, ch, body.beat);
  } else await accounts.setStory1Beat(visitorId, body.beat as Story1Beat);
  return json<{ me: Me }>({ me: await loadMe(accounts, visitorId) });
});
