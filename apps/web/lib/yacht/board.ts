import { GRANT_TTL_SEC, PATROL_BERTH_N, PATROL_SHIP_NAME, PATROL_TIER, YACHT_SHIP_NAME_MAX, patrolYachtId, signGrant } from "@tomb/protocol";
import { assertPatrolStaff } from "./patrol";
import { isMarinaChannel } from "./catalog";
import { env } from "../env";
import { HttpError } from "../http";
import { yachtDefaultName } from "./catalog";
import type { PublicYacht } from "./types";

// 12/9 요트 1차 「타기」: 주인이 자기 칸 앞 부잔교에서 E → 이 증서를 실시간 서버에 보내 갑판에 오른다 (grants "yacht").
// 증서에는 정박 채널·칸·단계·디자인·배 이름만 (실시간 서버가 갑판 자리표 protocol yachtDeck으로 걷는 곳·낚시 자리를 안다).
// 손님은 증서가 없다 — 주인의 초대(실시간 서버가 적어 둔다)로만 탄다.

export const YACHT_NOT_HERE_MSG = "내 요트는 다른 채널 마리나에 있어요.";
export const YACHT_NONE_MSG = "아직 요트가 없어요. 마리나 사무소에서 분양받을 수 있어요.";

/** 이름표·알림에 쓰는 배 이름 (안 지었으면 단계 이름) */
export const shipName = (y: Pick<PublicYacht, "name" | "design" | "tier">): string => [...(y.name || yachtDefaultName(y.design, y.tier))].slice(0, YACHT_SHIP_NAME_MAX).join("");

export const DINGHY_NOT_HERE_MSG = "내 쪽배는 다른 채널 마리나에 있어요.";
export const DINGHY_NONE_MSG = "아직 쪽배가 없어요. 마리나 사무소에서 분양받을 수 있어요.";

/** 지금 채널 ch에 정박한 내 요트의 타기 증서 (없거나 다른 채널이면 409). 12/16 dinghy = 내 쪽배 (칸 11~14 · 쪽배 디자인 — 실시간 서버가 1인·먼바다만으로 다룬다) */
export async function yachtBoardGrant(visitorId: string, y: PublicYacht | null, ch: number, now = Date.now(), dinghy = false): Promise<string> {
  if (!y) throw new HttpError(409, "NO_YACHT", dinghy ? DINGHY_NONE_MSG : YACHT_NONE_MSG);
  if (y.ch !== ch) throw new HttpError(409, "OTHER_CHANNEL", dinghy ? DINGHY_NOT_HERE_MSG : YACHT_NOT_HERE_MSG);
  return signGrant(env.joinSecret(), { kind: "yacht", visitorId, id: y.id, ch: y.ch, b: y.berth, tier: y.tier, d: y.design, nm: shipName(y), exp: Math.floor(now / 1000) + GRANT_TTL_SEC });
}

/** 12/13 운영자 어업지도단속선 타기 증서 (운영자 계정만 — 그 채널 10번 칸, 1단계 patrol) */
export async function patrolBoardGrant(visitorId: string, ch: number, now = Date.now()): Promise<string> {
  await assertPatrolStaff(visitorId);
  if (!isMarinaChannel(ch)) throw new HttpError(400, "INVALID_INPUT", "채널 번호가 올바르지 않아요.");
  return signGrant(env.joinSecret(), { kind: "yacht", visitorId, id: patrolYachtId(ch), ch, b: PATROL_BERTH_N, tier: PATROL_TIER, d: "patrol", nm: PATROL_SHIP_NAME, exp: Math.floor(now / 1000) + GRANT_TTL_SEC });
}
