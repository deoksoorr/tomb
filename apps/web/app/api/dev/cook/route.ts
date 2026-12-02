import { z } from "zod";
import { FOOD_IDS, FOOD_STACK_MAX } from "@/lib/cooking/catalog";
import { cookState, cookStore } from "@/lib/cooking/service";
import { setCookForced } from "@/lib/cooking/devForce";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const DevSchema = z.object({
  food: z.partialRecord(z.enum(FOOD_IDS as [string, ...string[]]), z.number().int().min(1).max(FOOD_STACK_MAX)).optional(),
  /** 12/1 레시피 요리 결과를 정하기 (null = 다시 굴림) */
  force: z.enum(["ok", "great", "burnt"]).nullable().optional(),
});

/**
 * 개발 전용 (운영 404): 12/1 요리 QA. 내 요리 칸에 요리·탄 요리를 넣는다 (force = 레시피 요리 결과를 정해 둔다 — 결과 화면 확인용) (종류마다 20개까지 — 가방 [요리] 칸·먹기·팔기·버프 화면 확인용)
 */
export const POST = handler(async (req) => {
  if (env.isProd()) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  const visitorId = await requireVisitor(req);
  const body = await readBody(req, DevSchema);
  if (body.food) await cookStore().restoreFood(visitorId, body.food as Record<string, number>, FOOD_STACK_MAX);
  if (body.force !== undefined) setCookForced(visitorId, body.force);
  return json(await cookState(visitorId));
});
