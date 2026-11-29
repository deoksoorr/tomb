import { whereOf } from "./ban";

// 11/29 머무르기 포인트(/api/me/presence)는 실시간 서버에 정말 연결돼 있는 계정만 센다 (API만 부르는 스크립트로 포인트·머문 시간을 쌓지 못하게).
// 어느 맵·채널이든 연결만 있으면 된다. 숨긴 탭도 소켓은 그대로라(game/net/RealtimeClient는 숨어도 끊지 않는다) 30분 몰아서 세기가 그대로 된다.
//  - 실시간 서버 위치(whereOf, 실시간 서버가 10초 기억한 값)에 없으면 새로 한 번 더 묻는다 (방금 들어온 사람)
//  - 계정마다 결과를 PRESENCE_ONLINE_CACHE_MS 기억한다 (탭 여러 개·연달은 요청이 실시간 서버를 또 부르지 않게)
//  - 실시간 서버에 닿지 못하면 막지 않고 센다 (fail open — 실시간 서버 장애로 모두의 포인트가 끊기지 않게). 로그는 한 시간에 한 번

export const PRESENCE_ONLINE_CACHE_MS = 60_000;
const CACHE_MAX = 20_000;

type Memo = { online: boolean; at: number };
const g = globalThis as typeof globalThis & { __tombPresenceOnline?: Map<string, Memo>; __tombPresenceOpenLogHour?: number };
const memo = (): Map<string, Memo> => (g.__tombPresenceOnline ??= new Map());

function failOpen(now: number): true {
  const hour = Math.floor(now / 3_600_000);
  if (g.__tombPresenceOpenLogHour !== hour) {
    g.__tombPresenceOpenLogHour = hour;
    console.warn("[presence] 실시간 서버에 닿지 못해 접속 확인 없이 머무르기를 셉니다 (한 시간에 한 번만 남김)");
  }
  return true;
}

/** 이 계정이 지금 실시간 서버에 연결돼 있는가 (머무르기 적립 조건). 실시간 서버를 모르면 true */
export async function presenceOnline(acct: string, now: number): Promise<boolean> {
  const m = memo();
  const hit = m.get(acct);
  if (hit && now - hit.at >= 0 && now - hit.at < PRESENCE_ONLINE_CACHE_MS) return hit.online;
  let online: boolean;
  const cached = await whereOf([acct]).catch(() => null);
  if (cached === null) online = failOpen(now);
  else if (cached[acct]) online = true;
  else {
    const fresh = await whereOf([acct], true).catch(() => null);
    online = fresh === null ? failOpen(now) : !!fresh[acct];
  }
  m.delete(acct); // 삽입 순서 = 오래된 순서
  m.set(acct, { online, at: now });
  if (m.size > CACHE_MAX) m.delete(m.keys().next().value!);
  return online;
}

/** 시험용: 기억한 결과·로그 시각 비우기 */
export function resetPresenceOnline(): void {
  g.__tombPresenceOnline?.clear();
  g.__tombPresenceOpenLogHour = undefined;
}
