import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { adminActor } from "@/lib/ban";
import { handler, json } from "@/lib/http";
import { SIGN_MAPS } from "@/lib/signboard/rules";
import { adminRefundSign, adminRemoveSign, adminSigns, type AdminSignResponse } from "@/lib/signboard/service";
import { readBody } from "@/lib/validate";

/** 12/17 관리자 전광판 탭: 맵마다 지금·예약 · 내린 예약(14일) · 처리 기록 */
export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json<AdminSignResponse>(await adminSigns());
});

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("remove"), map: z.enum(SIGN_MAPS), start: z.number().int().positive() }),
  z.object({ op: z.literal("refund"), id: z.string().min(1).max(40) }),
]);

/** 12/17 관리자: [내리기] (환불 없이 칸을 비운다) · [환불] (내린 예약의 낸 값 전부, 한 번만) → 새 목록 */
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const body = await readBody(req, Body);
  const by = await adminActor(req);
  if (body.op === "remove") await adminRemoveSign(body.map, body.start, by);
  else await adminRefundSign(body.id, by);
  return json<AdminSignResponse>(await adminSigns());
});
