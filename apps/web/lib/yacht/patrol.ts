import { PATROL_BERTH_N, PATROL_OWNER_LABEL, PATROL_SHIP_NAME, PATROL_TIER, patrolYachtId, isPatrolYachtId } from "@tomb/protocol";
import { HttpError } from "../http";
import { isStaff } from "../staff";
import { isMarinaChannel } from "./catalog";
import type { YachtRecord, YachtStore } from "./store";
import type { MarinaYacht } from "./types";

// 12/13 운영자 어업지도단속선 (채널마다 운영자 계정에 한 척 — 등대 데크 서쪽 계류 부잔교 10번 칸, protocol seaMarina PATROL_BERTH_N).
// 운영자 확정: 분양 창·칸 수 한도·휴면 회수·칸 옮기기 없음, 염색 없음. 운전·먼바다·초대·낚시·가구는 요트와 같다 (+ 물대포·조명탄 — protocol patrol).
//  - 마리나 목록(/api/yacht/berths)에 늘 나온다 (이름표는 주인 이름 없이 「어업지도단속선」).
//  - 갑판 가구를 놓으면 그때 요트 저장소에 기록을 만든다 (주인 = PATROL_OWNER — 운영자 계정의 내 요트 목록·채널마다 한 척 규칙과 따로).
//  - 타기 증서는 운영자 계정만 (/api/yacht/board patrol).

/** 저장소 주인 자리 (계정 id가 아니다 — 휴면 정리·내 요트 목록에서 빠진다) */
export const PATROL_OWNER = "patrol";
export { isPatrolYachtId };

export const PATROL_ONLY_MSG = "운영자만 탈 수 있어요.";

/** 기록이 없을 때 보이는 기본 어업지도단속선 */
function patrolBase(ch: number, now: number): YachtRecord {
  return {
    id: patrolYachtId(ch),
    owner: PATROL_OWNER,
    ownerName: PATROL_OWNER_LABEL,
    name: PATROL_SHIP_NAME,
    ch,
    berth: PATROL_BERTH_N,
    tier: PATROL_TIER,
    design: "patrol",
    hull: null,
    accent: null,
    deck: [],
    paid: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** 마리나 그림·이름표용 (이름·주인 이름·색은 늘 고정 — 기록에서는 갑판 가구만) */
export function patrolMarinaYacht(ch: number, rec: YachtRecord | null, now = Date.now()): MarinaYacht {
  const b = patrolBase(ch, now);
  return { id: b.id, ch, berth: b.berth, tier: b.tier, design: b.design, hull: null, accent: null, name: b.name, ownerName: b.ownerName, deck: rec?.deck ?? [] };
}

/** 그 채널 어업지도단속선 기록 (없으면 null) */
export async function patrolRecord(store: Pick<YachtStore, "get">, ch: number): Promise<YachtRecord | null> {
  const r = await store.get(patrolYachtId(ch));
  return r && r.owner === PATROL_OWNER ? r : null;
}

/** 그 채널 어업지도단속선 기록 (없으면 만든다 — 갑판 가구 저장 전에) */
export async function ensurePatrol(store: YachtStore, ch: number, now = Date.now()): Promise<YachtRecord> {
  if (!isMarinaChannel(ch)) throw new HttpError(400, "INVALID_INPUT", "채널 번호가 올바르지 않아요.");
  const had = await patrolRecord(store, ch);
  if (had) return had;
  const others = (await store.mine(PATROL_OWNER)).length;
  const b = patrolBase(ch, now);
  await store.create({ id: b.id, owner: PATROL_OWNER, ownerName: b.ownerName, name: b.name, ch, berth: b.berth, design: "patrol", paid: 0, others, now });
  const r = await patrolRecord(store, ch);
  if (!r) throw new HttpError(409, "CONFLICT", "어업지도단속선을 준비하지 못했어요. 잠시 뒤 다시 해 주세요.");
  return r;
}

/** 운영자만 (아니면 403) */
export async function assertPatrolStaff(accountId: string): Promise<void> {
  if (!(await isStaff(accountId))) throw new HttpError(403, "FORBIDDEN", PATROL_ONLY_MSG);
}
