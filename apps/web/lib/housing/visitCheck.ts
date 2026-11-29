import { whereOf } from "../ban";
import type { HouseRecord } from "./store";
import { visitVerdict, type VisitVerdict } from "./visitGate";

/**
 * 11/27 남의 집 들어가기 판단 (규칙은 visitGate). /visit 확인과 11/29 방 입장(join/room)이 같은 함수를 쓴다.
 * 내 집·운영자는 실시간 서버에 묻지 않는다. 남의 집이면 주인·나의 지금 자리를 새로(fresh) 묻는다
 */
export async function houseVisitVerdict(visitorId: string, house: Pick<HouseRecord, "owner" | "ch" | "zone">, staff: boolean): Promise<VisitVerdict> {
  const mine = house.owner === visitorId;
  const where = mine || staff ? {} : await whereOf([visitorId, house.owner], true).catch(() => null);
  return visitVerdict({
    mine,
    staff: mine ? false : staff,
    reached: where !== null,
    owner: where?.[house.owner],
    me: where?.[visitorId],
    house: { ch: house.ch, map: house.zone ?? "village" },
  });
}
