import { INTERNAL_SIG_HEADER, INTERNAL_TTL_SEC, signInternal, type ArenaResultBody, type ArenaResultReply, type ArenaStartBody, type ArenaStartResult } from "@tomb/protocol";
import type { Env } from "./config";
import { logOrigin } from "./connLog";

// 12/3 눈싸움 배틀존: 실시간 서버(채널 DO) → 웹 /api/internal/arena (서명 JOIN_SECRET, internal.ts).
// 시작(arenaStart)은 한 번만 묻고 (8초), 결과(arenaResult)는 네트워크·5xx면 0초·5초·30초에 세 번까지 보낸다 (웹은 같은 id를 한 번만 정산).
// 웹 주소는 접속 기록과 같이 ALLOWED_ORIGINS의 첫 주소 (connLog.ts logOrigin).

export const ARENA_WEB_PATH = "/api/internal/arena";
export const ARENA_START_TIMEOUT_MS = 8_000;
export const ARENA_RESULT_TIMEOUT_MS = 10_000;
/** 결과 보내기 시도 사이 기다림 (첫 번째는 바로) */
export const ARENA_RESULT_RETRY_MS: readonly number[] = [0, 5_000, 30_000];

type WebEnv = Pick<Env, "ALLOWED_ORIGINS" | "JOIN_SECRET">;
type Reply = { status: number; json: unknown } | null;

const CANCEL_WHY = new Set(["stakeAge", "stakeCap", "stakePoints", "stakeOff", "web"]);

async function post(env: WebEnv, req: Parameters<typeof signInternal>[1], timeoutMs: number, fetcher: typeof fetch): Promise<Reply> {
  const origin = logOrigin(env.ALLOWED_ORIGINS);
  if (!origin || !env.JOIN_SECRET) return null;
  try {
    const { body, sig } = await signInternal(env.JOIN_SECRET, req);
    const res = await fetcher(origin + ARENA_WEB_PATH, {
      method: "POST",
      headers: { "content-type": "application/json", [INTERNAL_SIG_HEADER]: sig },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } catch (e) {
    console.error(`[arena] ${req.op} 보내기 실패`, e);
    return null;
  }
}

/** 웹 답 → ArenaStartResult (모양이 틀리면 null) */
export function parseStartReply(j: unknown): ArenaStartResult | null {
  const o = j as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  if (o.ok === true) return { ok: true };
  if (o.ok === false && typeof o.why === "string" && CANCEL_WHY.has(o.why)) {
    return { ok: false, why: o.why as Extract<ArenaStartResult, { ok: false }>["why"], ...(typeof o.who === "string" ? { who: o.who } : {}) };
  }
  return null;
}

/** 경기 시작 직전. 웹에 닿지 못하거나 답이 이상하면: 포인트 걸기면 취소(web), 아니면 그냥 시작 */
export async function arenaStartWeb(env: WebEnv, b: ArenaStartBody, fetcher: typeof fetch = fetch, nowMs = Date.now()): Promise<ArenaStartResult> {
  const r = await post(env, { op: "arenaStart", ...b, exp: Math.floor(nowMs / 1000) + INTERNAL_TTL_SEC }, ARENA_START_TIMEOUT_MS, fetcher);
  const fail: ArenaStartResult = b.stake > 0 ? { ok: false, why: "web" } : { ok: true };
  if (!r) return fail;
  if (r.status < 200 || r.status >= 300) {
    console.error("[arena] arenaStart 웹 응답", r.status);
    // 2xx가 아니어도 웹이 거절 까닭을 실어 보냈으면 그대로
    return parseStartReply(r.json) ?? fail;
  }
  return parseStartReply(r.json) ?? fail;
}

/** 웹 답 → ArenaResultReply (모양이 틀리면 null) */
export function parseResultReply(j: unknown): ArenaResultReply | null {
  const o = j as Record<string, unknown> | null;
  if (!o || o.ok !== true || !o.pay || typeof o.pay !== "object" || Array.isArray(o.pay)) return null;
  return { ok: true, pay: o.pay as ArenaResultReply["pay"] };
}

/**
 * 경기 결과. 네트워크·5xx면 ARENA_RESULT_RETRY_MS대로 다시 (4xx는 다시 보내도 같다 → 그만).
 * done = 웹이 받았거나(답) 더 보내도 소용없다(4xx·주소 없음) → 저장해 둔 결과를 지워도 된다
 */
export async function arenaResultWeb(
  env: WebEnv,
  b: ArenaResultBody,
  fetcher: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<{ reply: ArenaResultReply | null; done: boolean }> {
  if (!logOrigin(env.ALLOWED_ORIGINS) || !env.JOIN_SECRET) return { reply: null, done: true };
  for (const wait of ARENA_RESULT_RETRY_MS) {
    if (wait > 0) await sleep(wait);
    const r = await post(env, { op: "arenaResult", ...b, exp: Math.floor(Date.now() / 1000) + INTERNAL_TTL_SEC }, ARENA_RESULT_TIMEOUT_MS, fetcher);
    if (r && r.status >= 200 && r.status < 300) return { reply: parseResultReply(r.json), done: true };
    if (r && r.status >= 400 && r.status < 500) {
      console.error("[arena] arenaResult 웹 거절", r.status);
      return { reply: null, done: true };
    }
    if (r) console.error("[arena] arenaResult 웹 응답", r.status);
  }
  return { reply: null, done: false };
}
