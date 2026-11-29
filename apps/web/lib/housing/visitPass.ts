import type { Redis } from "@upstash/redis";
import { env } from "../env";
import { redisClient } from "../redisUsage";

// 11/29 보안: 남의 집 방 입장(POST /api/join/room {room:"house:…"})은 놀러 가기 확인(/visit)을 지났거나 지금 규칙을 통과해야 한다.
// 확인을 지나면 그 사람·그 집 표를 잠깐 남긴다 → 안에 있다가 끊겨 다시 들어올 때(주인이 잠깐 끊긴 사이·월드 채널보다 방이 먼저 다시 붙는 때)
// 실시간 서버 위치를 다시 묻지 않고 들어간다. 방에 다시 들어갈 때마다 늘어난다.

/** 표 유효 시간 (마지막으로 들어간 때부터) */
export const VISIT_PASS_TTL_SEC = 30 * 60;

const mem = new Map<string, number>();
let client: Redis | null | undefined;
const redis = (): Redis | null => {
  if (client === undefined) {
    const conn = env.redis();
    client = conn ? redisClient(conn, "visitPass") : null;
  }
  return client;
};
const keyOf = (visitorId: string, houseId: string) => `hpass:${visitorId}:${houseId}`;

/** 들어가도 된다고 확인했다 → 표를 남기거나 늘린다 */
export async function grantVisitPass(visitorId: string, houseId: string, now = Date.now()): Promise<void> {
  const r = redis();
  if (r) {
    await r.set(keyOf(visitorId, houseId), "1", { ex: VISIT_PASS_TTL_SEC });
    return;
  }
  if (mem.size > 5_000) for (const [k, until] of mem) if (until <= now) mem.delete(k);
  mem.set(keyOf(visitorId, houseId), now + VISIT_PASS_TTL_SEC * 1000);
}

/** 최근에 확인을 지난 표가 있는지 */
export async function hasVisitPass(visitorId: string, houseId: string, now = Date.now()): Promise<boolean> {
  const r = redis();
  if (r) return (await r.exists(keyOf(visitorId, houseId))) > 0;
  const until = mem.get(keyOf(visitorId, houseId));
  return until !== undefined && until > now;
}
