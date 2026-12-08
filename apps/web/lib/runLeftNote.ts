import type { Redis } from "@upstash/redis";
import { env } from "./env";
import { redisClient } from "./redisUsage";

// 12/7 판 도중 창이 닫혀(새로고침·뒤로 가기·다른 사이트) 「그만둔 판」으로 받은 결과 알림 한 줄 (game/runLeave).
// 판 끝 API가 body.left 판을 받으면 남기고, 다음에 게임이 뜰 때 POST /api/me/left-run이 한 번 꺼내 간다 (꺼내면 지운다).
// 계정마다 마지막 한 줄 · 3일 뒤 저절로 사라진다. 판 끝마다 Redis 명령 1개(SET) — 창이 닫힌 판만.

const TTL_SEC = 3 * 86_400;
const keyOf = (acct: string) => `leftrun:${acct}`;

let client: Redis | null | undefined;
const redis = (): Redis | null => {
  if (client === undefined) {
    const conn = env.redis();
    client = conn ? redisClient(conn, "leftRun") : null;
  }
  return client;
};
// 개발 서버(메모리 저장소): 라우트마다 모듈이 따로 올라와도 같은 칸을 보게 globalThis에
const mem = (): Map<string, { text: string; until: number }> => {
  const g = globalThis as { __tombLeftRun?: Map<string, { text: string; until: number }> };
  return (g.__tombLeftRun ??= new Map());
};

export async function putLeftNote(acct: string, text: string, now = Date.now()): Promise<void> {
  const t = text.slice(0, 200);
  const r = redis();
  if (r) {
    await r.set(keyOf(acct), t, { ex: TTL_SEC });
    return;
  }
  const m = mem();
  if (m.size > 5_000) for (const [k, v] of m) if (v.until <= now) m.delete(k);
  m.set(keyOf(acct), { text: t, until: now + TTL_SEC * 1000 });
}

/** 남은 한 줄을 꺼내고 지운다 (없으면 null) */
export async function takeLeftNote(acct: string, now = Date.now()): Promise<string | null> {
  const r = redis();
  if (r) {
    const v = await r.getdel<string>(keyOf(acct));
    return typeof v === "string" && v ? v : null;
  }
  const m = mem();
  const v = m.get(keyOf(acct));
  m.delete(keyOf(acct));
  return v && v.until > now ? v.text : null;
}

/** 저장 실패가 판 결과를 깨지 않게 */
export async function putLeftNoteSafe(acct: string, text: string): Promise<void> {
  await putLeftNote(acct, text).catch((e) => console.warn("[leftRun] 알림 저장 실패", e));
}

const n = (v: number) => Math.round(v).toLocaleString("ko-KR");
/** 「지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요 · 진주 n · 포인트 n」 — 첫 마디 + 붙는 칸들 */
export function leftNoteText(head: string, parts: (string | null | false | undefined)[]): string {
  return [head, ...parts.filter((p): p is string => !!p)].join(" · ");
}
export const leftPart = {
  pearls: (v: number) => `진주 ${n(v)}`,
  points: (v: number) => `포인트 ${n(v)}`,
  exp: (v: number) => `EXP ${n(v)}`,
  tExp: (v: number) => `초월 EXP ${n(v)}`,
  damage: (v: number) => `피해 ${n(v)}`,
  depth: (v: number) => `깊이 ${Math.floor(v)}m`,
  floors: (v: number) => `${n(v)}층`,
  held: (v: number) => `거점 ${n(v)}곳`,
};
