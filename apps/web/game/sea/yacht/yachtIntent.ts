// 12/9 요트 1차: 초대 [타기]를 누른 뒤 「선착장을 거쳐 갑판에」 가는 중인 것 (장면이 바뀌어도 남게 모듈에 둔다).
// components/yacht/YachtInvite가 적고(채널·맵을 옮겨 그 칸 앞 부잔교로 데려간 뒤), game/sea/yacht/SeaYachtDeck이 부잔교에 닿으면 서버에 yJoin을 보낸다.

export type YachtJoinIntent = { y: string; ch: number; b: number; from: string; nm: string; until: number };

/** 이만큼 안에 부잔교에 닿지 못하면 그만둔다 (버스·채널 옮기기 시간 포함) */
export const YACHT_JOIN_TRAVEL_MS = 90_000;

let intent: YachtJoinIntent | null = null;

export function setYachtJoin(i: Omit<YachtJoinIntent, "until"> | null, now = Date.now()): void {
  intent = i ? { ...i, until: now + YACHT_JOIN_TRAVEL_MS } : null;
}

/** 지금 가는 중인 초대 (지났으면 지우고 null) */
export function yachtJoin(now = Date.now()): YachtJoinIntent | null {
  if (intent && intent.until <= now) intent = null;
  return intent;
}
