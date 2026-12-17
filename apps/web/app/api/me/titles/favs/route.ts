import { isTitleId } from "@tomb/protocol";
import { z } from "zod";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getTitleMarks, TITLE_FAV_MAX } from "@/lib/store/titleMarks";
import { forgetTitles, titleStatus } from "@/lib/titlesServer";
import { readBody } from "@/lib/validate";

const FavSchema = z.object({
  id: z.string().refine((s) => isTitleId(s), "모르는 칭호예요."),
  on: z.boolean(),
});

/**
 * 12/17 칭호 즐겨찾기 켜기·끄기 `{ id, on }` → `{ favs }` (누른 순서, 최대 TITLE_FAV_MAX개).
 * 가진 칭호만 켠다. 잃은 칭호는 저장할 때 같이 정리한다 (읽을 때는 titleStatus가 걸러 낸다)
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { id, on } = await readBody(req, FavSchema);
  await rateLimit("shop", req, visitorId);
  const { earned, favs } = await titleStatus(visitorId);
  let next = favs.filter((x) => x !== id);
  if (on) {
    if (!earned.includes(id)) throw new HttpError(403, "TITLE_LOCKED", "아직 얻지 못한 칭호예요.");
    if (!favs.includes(id)) {
      if (favs.length >= TITLE_FAV_MAX) throw new HttpError(409, "FAV_FULL", `즐겨찾기는 ${TITLE_FAV_MAX}개까지예요`);
      next = [...favs, id];
    } else next = favs;
  }
  await getTitleMarks().setFavs(visitorId, next);
  forgetTitles(visitorId);
  return json<{ favs: string[] }>({ favs: next });
});
