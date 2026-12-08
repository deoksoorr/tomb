import { itemById, PERMANENT_UNTIL } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { z } from "zod";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { STATUE_DONATE_MAX, STATUE_UNIT } from "@/lib/statue/rules";
import { donate, forgetBlessMemo, statueBoard, statueStore } from "@/lib/statue/service";
import { getStatueStore } from "@/lib/statue/store";
import { BURN_TITLES } from "@/lib/titles";
import { forgetTitles } from "@/lib/titlesServer";
import { getAccounts } from "@/lib/store";
import { readBody } from "@/lib/validate";

const Amount = z.number().int().min(STATUE_UNIT).max(STATUE_DONATE_MAX).multipleOf(STATUE_UNIT);
const DevSchema = z.discriminatedUnion("action", [
  // 이름·모습이 있는 시험 계정을 만들고 그 계정으로 기부 (포인트를 먼저 넣어 주고 실제 기부 길로)
  z.object({ action: z.literal("bot"), name: z.string().min(1).max(12), color: z.string().default("#e8d9b0"), body: z.string().default("hood"), look: z.array(z.string()).max(7).default([]), amount: Amount }),
  // 이미 있는 계정(시험 계정·두 번째 계정)으로 기부 (포인트를 넣어 주고 실제 기부 길로)
  z.object({ action: z.literal("give"), accountId: z.string().min(1), amount: Amount }),
  // 축복 쿨타임 지우기 (걸린 축복도 끝난다 — 다시 내려 보려고)
  z.object({ action: z.literal("cool") }),
  // 12/7 내 평생 소각량만 더하기 (순위 점수는 그대로: 레이스 판·동상·즉위를 흔들지 않고 평생 소각 칭호 단계를 시험)
  z.object({ action: z.literal("lifetime"), amount: Amount }),
]);

/**
 * 12/7 개발 전용 (운영 404): 기부 동상 QA — 시험 계정을 만들어 기부시키기 · 다른 계정으로 기부 · 축복 쿨타임 지우기.
 * 운영자 계정은 순위에서 빠지니, 1위 축복을 시험하려면 두 번째(일반) 계정으로 들어가거나 bot으로 판을 채운다
 */
export const POST = handler(async (req) => {
  if (env.isProd()) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  const me = await requireVisitor(req);
  const body = await readBody(req, DevSchema);
  if (body.action === "lifetime") {
    // 평생 소각량만 (HINCRBY) — 넘은 단계는 소각(donate)과 같은 셈, 칭호 기억을 지워 다음 확인이 새 값을 읽게
    const burn = await getStatueStore(env.redis()).addLifetime(me, body.amount);
    forgetTitles(me);
    return json({ burn, burnTitles: BURN_TITLES.filter((b) => burn - body.amount < b.need && burn >= b.need).map((b) => b.id) });
  }
  const accounts = getAccounts();
  const now = Date.now();
  if (body.action === "cool") {
    await statueStore().clearBless();
    forgetBlessMemo(null, now);
    return json(await statueBoard(now));
  }
  let id: string;
  if (body.action === "bot") {
    id = nanoid(21);
    await accounts.enter(id, { name: body.name, color: body.color, body: body.body }, now);
    for (const itemId of body.look) {
      const slot = itemById(itemId)?.slot;
      if (!slot) continue;
      await accounts.grantChamp(id, `dev:${id}:${itemId}`, itemId, slot, PERMANENT_UNTIL, 0, now);
      await accounts.wear(id, itemId, slot, now);
    }
  } else id = body.accountId;
  await accounts.refund(id, body.amount, "admin:개발 기부 동상 시험", now);
  const r = await donate(id, body.amount, now);
  return json({ accountId: id, crowned: r.crowned, board: await statueBoard(now) });
});
