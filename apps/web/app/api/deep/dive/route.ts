import { gameWeek } from "@/lib/gameDay";
import { getDeepRace } from "@/lib/deep/race";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";

export type DiveRankResponse = { week: string; top: number[]; mine: number | null };

/** 12/5 심해 잠수 판 안 「이대로면 이번 주 n위」: 이번 주 심해 깊이 위 100개 값 + 내 기록 (판 시작 때 한 번 — 이름 읽기 없이 Redis 왕복 한 번) */
export const GET = handler(async (req) => {
  const me = await requireVisitor(req);
  const week = gameWeek(Date.now());
  const r = await getDeepRace().scores("dive", week, 100, me);
  return json<DiveRankResponse>({ week, ...r });
});
