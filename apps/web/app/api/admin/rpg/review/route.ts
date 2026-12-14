import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { handler, json } from "@/lib/http";
import { adminActor } from "@/lib/ban";
import { approveReview, listReviews, rejectReview, reviewMode, reviewModeLog, setReviewMode } from "@/lib/rpg/service";
import type { ReviewItem, ReviewMode } from "@/lib/rpg/reviewStore";
import { getAccounts } from "@/lib/store";
import { kstDay } from "@/lib/store/accounts";
import { readBody } from "@/lib/validate";

// 11/18 관리자 「확인 필요」 (보안 검토): 서버가 확신할 수 없는 야근 빌딩 판과, 조건을 채워 줄을 선 서버 최초 칭호.
// 인정하면 붙잡아 둔 것(상자·초월 EXP·최고 층·랭킹·칭호)이 들어가고, 거절하면 지운다
// 12/14 자동·수동 전환 `{ mode: "auto" | "manual" }`: 자동이면 새 기록은 대기열 없이 바로 인정, 전환하는 순간 쌓인 대기도 모두 인정

/** 항목 + 닉네임 */
export type AdminReviewRow = ReviewItem & { name: string | null };
export type AdminReviewResponse = {
  items: AdminReviewRow[];
  /** 12/14 지금 방식 */
  mode: ReviewMode;
  /** 12/14 최근 전환 기록 (최신 먼저) */
  modeLog: { at: number; by: string; detail?: string }[];
};
export type AdminReviewModeResult = { ok: true; mode: ReviewMode; approved: number; skipped: number; failed: number };

export const GET = handler(async (req) => {
  await requireAdmin(req);
  const now = Date.now();
  const day = kstDay(now);
  const accounts = getAccounts();
  const [items, mode, modeLog] = await Promise.all([listReviews(), reviewMode(), reviewModeLog()]);
  const names = new Map<string, string | null>();
  for (const a of new Set(items.map((i) => i.acct))) names.set(a, (await accounts.get(a, day, now).catch(() => null))?.name ?? null);
  return json<AdminReviewResponse>({ items: items.map((i) => ({ ...i, name: names.get(i.acct) ?? null })), mode, modeLog });
});

const Body = z.union([z.object({ id: z.string().min(1).max(200), action: z.enum(["approve", "reject"]) }), z.object({ mode: z.enum(["auto", "manual"]) })]);

export const POST = handler(async (req) => {
  await requireAdmin(req);
  const b = await readBody(req, Body);
  if ("mode" in b) return json<AdminReviewModeResult>({ ok: true, ...(await setReviewMode(b.mode, await adminActor(req))) });
  if (b.action === "reject") {
    await rejectReview(b.id);
    return json({ ok: true });
  }
  return json({ ok: true, result: await approveReview(b.id) });
});
