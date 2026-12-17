import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { notifyMarina } from "@/lib/yacht/notify";
import { sweepYachtReclaimIfDue } from "@/lib/yacht/reclaim";
import { MarinaQuerySchema } from "@/lib/yacht/schemas";
import { getDinghyStore, getYachtStore, marina } from "@/lib/yacht/service";
import type { MarinaResponse } from "@/lib/yacht/types";

/** 서버 메모리 캐시 (채널별 1분). `t`(저장 직후)·`v`(마리나 바뀜 알림 뒤) 요청은 건너뛴다 — 집 분양 마을 조회와 같다 */
const MEMO_MS = 60_000;
const memo = new Map<number, { at: number; v: Promise<MarinaResponse> }>();

function cached(ch: number, fresh: boolean): Promise<MarinaResponse> {
  const now = Date.now();
  const hit = memo.get(ch);
  if (!fresh && hit && now - hit.at < MEMO_MS) return hit.v;
  const v = marina(getYachtStore(), ch, now, getDinghyStore());
  memo.set(ch, { at: now, v });
  v.catch(() => {
    if (memo.get(ch)?.v === v) memo.delete(ch);
  });
  return v;
}

/**
 * 12/9 한 채널 마리나 `?ch=N`: 찬 칸의 요트 (디자인·단계·색·이름·주인 닉네임·갑판 가구). 방문자와 무관해 CDN 15초 (집 분양 마을과 같다).
 * 오래 비운 요트 정리도 여기서 (인스턴스 메모리 + 잠금으로 3시간에 한 번 — 비운 칸 채널에 알림)
 */
export const GET = handler(async (req) => {
  await rateLimit("publicGet", req);
  const parsed = MarinaQuerySchema.safeParse(req.nextUrl.searchParams.get("ch") ?? 1);
  if (!parsed.success) throw new HttpError(400, "INVALID_INPUT", "채널 번호가 올바르지 않아요.");
  const swept = await sweepYachtReclaimIfDue(getYachtStore(), getDinghyStore()).catch((e: unknown) => {
    console.error("[yacht] 오래 비운 요트 정리 실패", e);
    return null;
  });
  for (const ch of new Set(swept?.reclaimed.map((r) => r.ch) ?? [])) notifyMarina(ch);
  const fresh = req.nextUrl.searchParams.has("t") || req.nextUrl.searchParams.has("v") || !!swept?.reclaimed.length;
  return json<MarinaResponse>(await cached(parsed.data, fresh), {
    headers: { "Vercel-CDN-Cache-Control": "max-age=15, stale-while-revalidate=45", "Cache-Control": "no-store" },
  });
});
