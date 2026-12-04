import { ROOM_ID_RE } from "@tomb/protocol";
import { z } from "zod";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { staffDexOf, type StaffDexView } from "@/lib/staffDex";
import { readBody } from "@/lib/validate";

const Schema = z.object({
  accountId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{6,40}$/)
    .optional(),
  ch: z.number().int().min(1).max(100).optional(),
  room: z.string().max(60).regex(ROOM_ID_RE).optional(),
  sid: z.number().int().min(0).max(1_000_000).optional(),
});

/**
 * 12/4 운영자가 남의 도감을 볼 때 더 받는 것 (도감 보상 진행·요리 도감·이야기 진행 — lib/staffDex). 읽기만.
 * 누구인지는 { accountId } (랭킹 등) 또는 { ch | room, sid } (게임 안에서 누른 사람 — 서버가 실시간 서버에 물어 푼다).
 * 운영자 계정이 아니면 403
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const b = await readBody(req, Schema);
  await rateLimit("rank", req, visitorId);
  const byPeer = b.sid !== undefined;
  if (
    byPeer
      ? b.accountId !== undefined || (b.ch === undefined) === (b.room === undefined)
      : b.accountId === undefined || b.ch !== undefined || b.room !== undefined
  )
    throw new HttpError(400, "INVALID_INPUT", "누구의 도감인지 알 수 없어요.");
  const target = !byPeer ? { accountId: b.accountId! } : b.ch !== undefined ? { ch: b.ch, sid: b.sid! } : { room: b.room!, sid: b.sid! };
  return json<StaffDexView>(await staffDexOf(visitorId, target));
});
