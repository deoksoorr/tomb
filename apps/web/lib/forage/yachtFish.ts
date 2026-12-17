import { YACHT_TOGETHER_BITE_CUT, YACHT_TOGETHER_MIN, isDinghyBerth, isPatrolBerth, parseYachtSeatId, type PeerWhere } from "@tomb/protocol";
import { isStaff } from "../staff";
import { whereOf } from "../ban";
import { HttpError } from "../http";
import type { OpenSeaGround } from "../yacht/openSeaFish";
import { yachtBiteCutOf } from "../yacht/captain";
import { getYachtStore, yachtIn } from "../yacht/service";

// 12/9 요트 1차 갑판 낚시 (protocol yachtDeck — 자리 id f_y칸_자리). 정박 중엔 바닷가 일반 속도·바닷가 물고기 (입장권 없음 — 좌대·양식장과 다르다).
//  - 그 배에 타 있을 때만 (실시간 서버 위치의 yacht.b가 그 칸). 주인이 내리거나 나가면 손님도 내리니 자동 낚시도 다음 정산에 끝난다 (autoLeftSpot)
//  - 「함께 낚시」: 그 배에 2명 이상 타 있으면 모두 낚이는 속도 +10% (입질 기다림 × 1/1.1 — 직접 낚시·자동 낚시 모두)
// 실시간 서버에 닿지 못하면 막지 않고 보너스도 없다 (assertInMap과 같은 규칙).

export const YACHT_FISH_OFF_MSG = "요트 갑판에 타 있을 때만 그 자리에서 낚시할 수 있어요.";

/** 그 위치가 이 요트 낚시 자리의 배 위인지 (요트 자리가 아니면 null — 따지지 않는다) */
export function yachtSpotAboard(spot: string, w: PeerWhere | undefined): boolean | null {
  const ys = parseYachtSeatId(spot);
  if (!ys) return null;
  return !!w?.yacht && w.yacht.b === ys.berth && w.map === "sea";
}

/** 「함께 낚시」 입질 기다림 줄이는 비율 (요트 자리이고 2명 이상 타 있으면 YACHT_TOGETHER_BITE_CUT, 아니면 0) */
export function yachtTogetherCut(spot: string, w: PeerWhere | undefined): number {
  return yachtSpotAboard(spot, w) && (w?.yacht?.n ?? 0) >= YACHT_TOGETHER_MIN ? YACHT_TOGETHER_BITE_CUT : 0;
}

export const YACHT_FISH_MOVING_MSG = "배가 움직이는 동안은 낚시할 수 없어요. 배가 멈추면 닻이 저절로 내려가요 — 그때 다시 해 주세요.";

/** 12/10 배가 바다에 나가 움직이는 중인지 (출항·운전·귀항 중이고 닻을 안 내림 — 낚시 못 함) */
export function yachtMoving(spot: string, w: PeerWhere | undefined): boolean {
  return yachtSpotAboard(spot, w) === true && w?.yacht?.sea === true && w.yacht.anc !== true;
}

/** 12/10 먼바다 어장 위에 닻을 내린 배의 낚시 자리면 그 어장 (평범·큰 어군), 아니면 null (어장 밖·연안·정박 — 바닷가 일반 낚시) */
export function yachtOpenGround(spot: string, w: PeerWhere | undefined): OpenSeaGround | null {
  if (!yachtSpotAboard(spot, w) || w?.yacht?.anc !== true) return null;
  const os = w.yacht.os;
  return os === 2 ? "big" : os === 1 ? "normal" : null;
}

/**
 * 12/10 요트 갑판 낚시 입질 대기 줄이는 비율: 「함께 낚시」(2명 이상) × 선장 속도(lib/yacht/captain — 정박·연안 +10% · 먼바다 +15%)를 곱해서.
 * 그 배 위가 아니면 0. captain = 이 사람이 그 배 선장인지 (yachtCaptainOf — 자동 낚시는 세션 cap)
 */
export function yachtFishCut(spot: string, w: PeerWhere | undefined, captain: boolean): number {
  if (!yachtSpotAboard(spot, w)) return 0;
  return yachtBiteCutOf((w?.yacht?.n ?? 0) >= YACHT_TOGETHER_MIN, captain, yachtOpenGround(spot, w) !== null);
}

/** 12/10 선장인지: 그 배 위(서버 위치)이고 이 계정 요트(요트 저장소)가 그 채널 그 칸 — 채널마다 한 척이라 그 채널의 내 배로 (요트 자리가 아니거나 못 읽으면 false) */
export async function yachtCaptainOf(acct: string, spot: string, w: PeerWhere | undefined): Promise<boolean> {
  const ys = parseYachtSeatId(spot);
  if (!ys || !w || !yachtSpotAboard(spot, w)) return false;
  // 12/13 운영자 어업지도단속선 (10번 칸): 운영자 계정이 선장
  if (isPatrolBerth(ys.berth)) return isStaff(acct).catch(() => false);
  // 12/16 쪽배 칸(11~14)은 선장 보너스 없음 (운영자 확정 — 요트 갑판 규칙에서 선장 보너스만 뺀다). 요트 저장소에도 쪽배 칸 배는 없다
  if (isDinghyBerth(ys.berth)) return false;
  const list = await getYachtStore()
    .mine(acct)
    .catch(() => []);
  const y = yachtIn(list, w.ch);
  return !!y && y.owner === acct && y.ch === w.ch && y.berth === ys.berth;
}

/**
 * 요트 자리에서 던지기·켜기 전: 배 위가 아니면 409, 12/10 배가 움직이는 중이면 409.
 * cut = 입질 대기 줄이는 비율 (함께 낚시 × 12/10 선장) · ground = 먼바다 어장 · captain = 12/10 선장 (요트 자리가 아니면 0·null·false, 서버 위치를 묻지 않는다)
 */
export async function yachtFishGate(acct: string, spot: string): Promise<{ cut: number; ground: OpenSeaGround | null; captain: boolean }> {
  if (!parseYachtSeatId(spot)) return { cut: 0, ground: null, captain: false };
  const where = await whereOf([acct], true).catch(() => null);
  if (where === null) return { cut: 0, ground: null, captain: false };
  const w = where[acct];
  if (!yachtSpotAboard(spot, w)) throw new HttpError(409, "YACHT_OFF", YACHT_FISH_OFF_MSG);
  if (yachtMoving(spot, w)) throw new HttpError(409, "YACHT_MOVING", YACHT_FISH_MOVING_MSG);
  const captain = await yachtCaptainOf(acct, spot, w);
  return { cut: yachtFishCut(spot, w, captain), ground: yachtOpenGround(spot, w), captain };
}
