import { CAMP_AGUNGI_SPOTS, CAMP_CAMPFIRES, CAMP_GRILLS, type MapId } from "./camp";
import { SEA_BONFIRE } from "./sea";
import { SEA_GRILL_COOK_DX, SEA_GRILL_FRONT_DY, SEA_GRILL_REACH, SEA_GRILLS } from "./seaGrills";
import { CAMPFIRES } from "./world";

// 12/1 요리하는 곳 (화면 E 자리와 서버 확인이 같은 표를 쓴다 — web lib/cooking assertAtCookSpot).
// 모닥불 = 마을 광장·호박밭 모닥불, 바닷가 모닥불, 캠핑장 모닥불 넷 + 촌캉스 아궁이 둘 / 바베큐 그릴 = 캠핑장 그릴 넷 + 12/10 바닷가 그릴 셋 / 집 부엌 = 내 집 부엌 가구 (COOK_KITCHEN_ITEMS).

export type CookSpotKind = "bonfire" | "grill";
export type CookSpot = {
  id: string;
  map: MapId;
  kind: CookSpotKind;
  x: number;
  y: number;
  /** E가 닿는 반경 (불 가운데에서) */
  r: number;
  /** 12/1 촌캉스 아궁이 (그 터 번호 — E는 집 화면 담당이 아궁이에 단다. 맵 「요리하기」 E 목록에는 안 넣는다) */
  lot?: number;
};

/** 큰 모닥불은 둘레 통나무가 멀어 반경을 넓게 */
const fireR = (big?: boolean) => (big ? 46 : 30);

export const COOK_SPOTS: readonly CookSpot[] = [
  ...CAMPFIRES.map((f): CookSpot => ({ id: `cook:${f.id}`, map: "village", kind: "bonfire", x: f.x, y: f.y, r: fireR(f.big) })),
  { id: `cook:${SEA_BONFIRE.id}`, map: "sea", kind: "bonfire", x: SEA_BONFIRE.x, y: SEA_BONFIRE.y, r: fireR() },
  ...CAMP_CAMPFIRES.map((f): CookSpot => ({ id: `cook:camp-${f.id}`, map: "camp", kind: "bonfire", x: f.x, y: f.y, r: fireR(f.big) })),
  // 12/1 촌캉스 아궁이: 불 켜진 아궁이 E 자리 (분양된 집만 그림이 있다 — game/camp/campHousing)
  ...CAMP_AGUNGI_SPOTS.map((a): CookSpot => ({ id: `cook:camp-agungi${a.lot}`, map: "camp", kind: "bonfire", x: a.x, y: a.y, r: 18, lot: a.lot })),
  // 그릴은 E가 그릴 앞(아래)에서 닿는다 — 사 먹기 자리와 같은 곳 (game/camp/campLayout bbq r 28). 12/1 그릴 넷 (첫째 id는 옛 그대로)
  ...CAMP_GRILLS.map((g, i): CookSpot => ({ id: i ? `cook:camp-${g.id}` : "cook:camp-grill", map: "camp", kind: "grill", x: g.x, y: g.y + 14, r: 28 })),
  // 12/10 달물결 포구 바베큐 그릴 셋 (E는 그릴 앞 — 화면 seaLayout SEA_INTERACTABLES가 이 표로 단다)
  ...SEA_GRILLS.map((g): CookSpot => ({ id: `cook:sea-${g.id}`, map: "sea", kind: "grill", x: g.x + SEA_GRILL_COOK_DX, y: g.y + SEA_GRILL_FRONT_DY, r: SEA_GRILL_REACH })),
];

/** 서버 확인 여유 (실시간 서버가 아는 자리는 조금 늦다 — 앉은 통나무 자리까지) */
export const COOK_SPOT_SLACK = 28;

/** (x, y)가 그 맵의 그 종류 요리 자리 근처인지 (서버는 여유를 더해 본다) */
export function cookSpotNear(map: MapId, kind: CookSpotKind, x: number, y: number, slack = 0): CookSpot | null {
  let best: CookSpot | null = null;
  let bd = Infinity;
  for (const s of COOK_SPOTS) {
    if (s.map !== map || s.kind !== kind) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= s.r + slack && d < bd) {
      best = s;
      bd = d;
    }
  }
  return best;
}

/** 요리할 수 있는 집 부엌 가구 (캠핑장 카라반 간이 부엌 · 펜션 주방) */
export const COOK_KITCHEN_ITEMS: readonly string[] = ["fx_cv_kitchen", "fx_pn_kitchen"];
export const isCookKitchenItem = (id: string): boolean => COOK_KITCHEN_ITEMS.includes(id);
