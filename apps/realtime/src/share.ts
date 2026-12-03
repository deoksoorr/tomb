import { COOK_SPOT_SLACK, cookSpotById, mapOf, nearCookSpot, type AwayMapId, type CookShareOffer, type Grant, type MapId } from "@tomb/protocol";

// 12/4 모닥불 나눠먹기 (protocol cookShare.ts): 검증된 나눔 증서 → 보낸 사람이 그 모닥불 옆인지 보고, 같은 맵 그 모닥불 둘레(반경 + 여유) 다른 사람만 고른다.
// 맵 전체에 뿌리지 않는다 (받을 수 있는 사람에게만 — 받기는 웹이 자리를 다시 본다)

type Who = { sid: number; x: number; y: number; away?: true; map?: AwayMapId };
type ShareGrant = Extract<Grant, { kind: "share" }>;

/** 보낸 사람이 지금 그 나눔 증서의 모닥불 옆이면 그 자리 (아니면 null). ch = 이 채널 번호 (방이면 undefined → 받지 않는다) */
export function shareSpotOf(g: ShareGrant, giver: Who, ch: number | undefined, now: number): ReturnType<typeof cookSpotById> {
  const spot = cookSpotById(g.spot);
  if (!spot || spot.kind !== "bonfire" || ch === undefined || ch !== g.ch || g.until <= now) return null;
  if (giver.away || mapOf(giver.map) !== spot.map || !nearCookSpot(spot, giver.x, giver.y, COOK_SPOT_SLACK)) return null;
  return spot;
}

/** 그 모닥불 둘레 다른 사람 (실내·다른 맵·보낸 사람 빼고) */
export function shareTargets<P extends Who>(peers: Iterable<P>, giver: Who, spot: { map: MapId; x: number; y: number; r: number }): P[] {
  const out: P[] = [];
  for (const q of peers) if (q.sid !== giver.sid && !q.away && mapOf(q.map) === spot.map && nearCookSpot(spot, q.x, q.y, COOK_SPOT_SLACK)) out.push(q);
  return out;
}

/** 받는 사람에게 보낼 본문 */
export const shareOfferOf = (g: ShareGrant, sid: number): CookShareOffer => ({ id: g.id, sid, name: g.name, food: g.food, until: g.until });
