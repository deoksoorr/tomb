import { requireAdmin } from "@/lib/admin";
import { finishDive } from "@/lib/deep/dive";
import { DIVE_GATE_M, DIVE_WARDEN, DIVE_WARDEN_M } from "@/lib/deep/diveRules";
import { deepUnrank } from "@/lib/deep/raceRank";
import { getRpgStore } from "@/lib/rpg/store";
import { nanoid } from "nanoid";
import { apiError, handler, json } from "@/lib/http";

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * 12/5 관리자 심해 레이스: { op: "unrank", accountId } → 이번 주 「심해 깊이」·「결재권자 피해량」 순위에서 뺀다 (점검 계정 — 운영에서도 된다, 눈싸움 unrank와 같다).
 * 응답 removed = 레이스마다 지웠는지
 */
/**
 * 12/7 { op: "grantDive", accountId, depth } → 심해 잠수 도중 창이 닫혀 기록이 사라진 판을 운영자가 대신 끝낸다 (그 깊이까지 내려가 구조선으로 끝난 판 —
 * 진주·포인트 절반, 깊이는 주간 레이스에 기록). 실제 판 끝과 같은 finishDive를 쓰고, 운영자가 만든 판이라 통로 시간 검사만 건너뛴다(sp)
 */
async function grantDive(acct: string, depth: number) {
  const ch = await getRpgStore().get(acct);
  if (!ch) return apiError(404, "NOT_FOUND", "그 계정의 사냥 캐릭터가 없어요.");
  const now = Date.now();
  const gates = Math.floor(depth / DIVE_GATE_M);
  const durationMs = Math.max(60_000, gates * 30_000);
  const t = { n: nanoid(16), a: acct, z: "dive" as const, t: now - durationMs - 1000, s: (Math.random() * 2 ** 31) | 0, tl: ch.tLevel, dm: 1, rw: 1 as const, pt: {}, sp: 1 as const, mm: 1 };
  const result = { depth, gateMs: Array.from({ length: gates }, (_, i) => (i + 1) * 30_000 - 1000), durationMs, kills: { [DIVE_WARDEN]: Math.floor(depth / DIVE_WARDEN_M) }, surfaced: false, died: false, quit: true };
  const { res } = await finishDive(acct, t, result, durationMs + 1000, now);
  return json({ ok: true, accountId: acct, depth, reward: res.reward });
}

export const POST = handler(async (req) => {
  await requireAdmin(req);
  const b = (await req.json().catch(() => null)) as { op?: unknown; accountId?: unknown; depth?: unknown } | null;
  if (typeof b?.accountId !== "string" || !ID_RE.test(b.accountId)) return apiError(400, "BAD_REQUEST", "accountId가 필요해요.");
  if (b.op === "grantDive") {
    if (typeof b.depth !== "number" || !Number.isInteger(b.depth) || b.depth < 1 || b.depth > 2000) return apiError(400, "BAD_REQUEST", "depth(1~2000m)가 필요해요.");
    return grantDive(b.accountId, b.depth);
  }
  if (b.op !== "unrank") return apiError(400, "BAD_REQUEST", "op: unrank 또는 grantDive가 필요해요.");
  return json({ ok: true, accountId: b.accountId, removed: await deepUnrank(b.accountId) });
});
