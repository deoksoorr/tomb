import { nameKey } from "@tomb/protocol";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { gameWeek, prevWeek } from "@/lib/gameDay";
import { getDeepRace } from "@/lib/deep/race";
import { deepRaceRank, deepUnrank, resetDeepRankCache } from "@/lib/deep/raceRank";
import { getDeepSettle, MemoryDeepSettle, resetDeepSettleMemo, settleDeep } from "@/lib/deep/raceSettle";
import { handler, HttpError, json } from "@/lib/http";
import { getAccounts } from "@/lib/store";
import { forgetTitleHolders, forgetTitles, forgetTowerTitles } from "@/lib/titlesServer";
import { readBody } from "@/lib/validate";

const Body = z.object({
  /** 이 계정 (관리자 키로) — id 또는 닉네임(name). settle만 할 때는 없어도 된다 */
  acct: z.string().min(1).max(40).optional(),
  name: z.string().min(1).max(24).optional(),
  /** 가짜 기록 넣기: 심해 깊이(m) · 결재권자 피해량 (그 주 최고보다 크면 바뀐다 — 운영자 계정도 저장소에는 들어가고 순위판에서 빠진다) */
  depth: z.number().int().min(1).max(100_000).optional(),
  damage: z.number().int().min(1).max(10_000_000_000).optional(),
  /** 12/6 결재권자 처치 시간(ms) — damage와 같이 넣으면 처치한 판으로 (레이스 탭 「처치 1:12」 확인용) */
  killMs: z.number().int().min(0).max(600_000).optional(),
  /** 기록을 넣을 주: this = 이번 주(기본) · prev = 지난주 (정리 시험용 — 시계를 당기는 대신 지난주에 넣고 정리한다) */
  week: z.enum(["this", "prev"]).optional(),
  /** 지난주 정리를 (다시) 돌린다: 메모리 저장소면 지난 정리·지급 표시를 지우고 처음부터. 처음 주 제한(DEEP_FIRST_WEEK)은 건너뛴다 */
  settle: z.boolean().optional(),
  /** 이번 주 두 레이스에서 이 계정을 뺀다 (관리자 unrank와 같은 길) */
  unrank: z.boolean().optional(),
});

/**
 * 12/5 심해 레이스 로컬 테스트 도우미 — 개발 서버(next dev)에서만, 관리자 키로. 실서버·테스트 서버(운영 빌드)는 404.
 * curl -X POST localhost:3123/api/dev/deep/race -H 'x-admin-key: dev-admin' -H 'content-type: application/json' -d '{"name":"<닉네임>","depth":1240,"damage":18402115,"week":"prev"}'
 * curl … -d '{"settle":true}'  → 지난주 정리 (1위 머리·오라·칭호, 1~3위 포인트·진주·인장)
 */
export const POST = handler(async (req) => {
  if (process.env.NODE_ENV !== "development") throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  await requireAdmin(req);
  const b = await readBody(req, Body);
  const now = Date.now();
  const acct = b.acct ?? (b.name ? await getAccounts().nameOwner(nameKey(b.name), now) : null);
  if ((b.name || b.acct) && !acct) throw new HttpError(404, "NO_ACCOUNT", "그 계정을 못 찾았어요 (acct 또는 name).");
  const week = b.week === "prev" ? prevWeek(gameWeek(now)) : gameWeek(now);
  const race = getDeepRace();
  if (acct && b.depth) await race.put("dive", week, acct, b.depth, now);
  if (acct && b.damage) await race.put("trench", week, acct, b.damage, now, b.killMs);
  const removed = acct && b.unrank ? await deepUnrank(acct, now) : undefined;
  let settled: unknown;
  if (b.settle) {
    const pw = prevWeek(gameWeek(now));
    const store = getDeepSettle();
    if (store instanceof MemoryDeepSettle) store.devForget(pw);
    resetDeepSettleMemo();
    const r = await settleDeep(pw, now, { minWeek: "0" });
    settled = { week: pw, done: r.done, fresh: r.fresh, ranks: r.rec?.ranks, pay: r.rec?.pay };
  }
  resetDeepRankCache();
  resetDeepSettleMemo();
  forgetTowerTitles();
  forgetTitles();
  forgetTitleHolders();
  return json({ ok: true, week, ...(removed ? { removed } : {}), ...(settled ? { settled } : {}), rank: await deepRaceRank(acct, now) });
});
