import { handler, json } from "@/lib/http";
import { makeCourse } from "@/lib/cooking/courseService";
import { CourseSchema } from "@/lib/cooking/schemas";
import type { CourseResponse } from "@/lib/cooking/types";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

/** 12/3 코스 요리 `{ parts: 요리 칸 id[2~3], where }` → 서버가 굴린 결과 (코스·탄 코스). 들어간 요리는 요리 칸에서 한 번에 빠진다 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  // 요리하기와 같은 1분 횟수 (화면은 한 번에 3초 연출)
  await rateLimit("cookMake", req, visitorId);
  const { parts, where } = await readBody(req, CourseSchema);
  return json<CourseResponse>(await makeCourse(visitorId, parts, where));
});
