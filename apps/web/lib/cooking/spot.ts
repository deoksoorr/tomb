import { campLotByNo, COOK_SPOT_SLACK, cookSpotNear, isCookKitchenItem, type CookSpot, type PeerWhere, type PeerYacht } from "@tomb/protocol";
import { whereOf } from "../ban";
import { HttpError } from "../http";
import { mapOfWhere } from "../housing/visitGate";
import { getHouseStore, houseIdFor } from "../housing/service";
import type { HouseStore } from "../housing/store";
import type { CookWhere } from "./catalog";
import { getYachtStore } from "../yacht/service";
import type { YachtStore } from "../yacht/store";

// 12/1 요리하는 곳 확인 (서버): 실시간 서버가 아는 내 자리로 본다 (lib/forage/service assertInMap·assertAtWorkSpot과 같은 방식).
//  - 모닥불·바베큐 그릴: 그 맵에 접속해 있고, 그 종류 요리 자리(protocol COOK_SPOTS) 반경 + 여유 안
//  - 집 부엌: 내 캠핑장 집 안에 들어가 있고(실내 표시 house = 내 집 id), 그 집에 부엌 가구(COOK_KITCHEN_ITEMS)가 놓여 있다
// 실시간 서버에 닿지 못하면 막지 않는다 (낚시·채집과 같다 — 계정마다 한 시간에 한 번 로그)

export const COOK_NOT_HERE_MSG: Record<CookWhere, string> = {
  bonfire: "모닥불 가까이에서만 요리할 수 있어요.",
  grill: "바베큐 그릴 앞에서만 요리할 수 있어요.",
  kitchen: "내 집 부엌에서만 요리할 수 있어요.",
  deck: "요트 갑판의 선상 그릴 앞에서만 요리할 수 있어요.",
};
/** 12/10 선상 그릴: 항해 중(닻을 내리지 않음) */
export const DECK_SAILING_MSG = "항해 중에는 선상 그릴을 쓸 수 없어요. 정박하거나 닻을 내린 뒤에 써 주세요.";
/** 12/10 선상 그릴: 그 요트 갑판에 선상 그릴 가구가 없다 */
export const DECK_NO_GRILL_MSG = "이 요트 갑판에는 선상 그릴이 없어요.";
/** 선박용품점 「선상 그릴」 가구 id (lib/yacht/shopCatalog) */
export const DECK_GRILL_ITEM = "yf_grill";
export const COOK_NOT_IN_GAME_MSG = "게임에 접속해 요리하는 곳에 있을 때만 요리할 수 있어요.";

export type SpotVerdict = "ok" | "notInGame" | "notHere" | "needHouse" | "needGrill" | "sailing";

/**
 * 12/10 선상 그릴 (순수): 요트 갑판 위(주인·손님 — 실시간 서버 위치의 yacht)면 그 배 가구를 볼 차례(needGrill).
 * 출항 중(yacht.sea)은 닻을 내렸을 때(yacht.anc — 2차 출항·먼바다 작업이 실시간 서버 위치에 실을 표시)만. 갑판 위 정확한 자리는 서버가 모른다 (yacht 위치는 칸 앞 부잔교)
 */
export function deckVerdict(w: PeerWhere | undefined): SpotVerdict {
  if (!w) return "notInGame";
  const y = w.yacht as (PeerYacht & { anc?: true }) | undefined;
  if (!y || w.away) return "notHere";
  if (y.sea && !y.anc) return "sailing";
  return "needGrill";
}

/** 그 채널 그 칸 요트 갑판에 선상 그릴이 놓여 있는지 */
export async function yachtHasGrill(ch: number, berth: number, store: Pick<YachtStore, "marina"> = getYachtStore()): Promise<boolean> {
  const list = await store.marina(ch);
  const y = list.find((r) => r.berth === berth);
  return !!y && y.deck.some((p) => p.i === DECK_GRILL_ITEM);
}

/**
 * 위치만 보는 판정 (순수 — 시험한다). kitchen은 「내 집 안」까지만 보고 needHouse를 돌려준다 (가구는 저장소에서 따로 본다).
 * myHouseIds = 내 집 id들 (마을·포구·캠핑장)
 */
export function cookSpotVerdict(where: CookWhere, w: PeerWhere | undefined, myHouseIds: readonly string[]): SpotVerdict {
  if (where === "deck") return deckVerdict(w);
  if (!w) return "notInGame";
  if (where === "kitchen") return w.away && w.place === "house" && !!w.house && myHouseIds.includes(w.house) ? "needHouse" : "notHere";
  if (w.away) return "notHere";
  return cookSpotNear(mapOfWhere(w), where === "grill" ? "grill" : "bonfire", w.x, w.y, COOK_SPOT_SLACK) ? "ok" : "notHere";
}

/**
 * 12/3 촌캉스 아궁이(spot.lot 있음)는 그 터가 분양돼 있고(집이 있어야 아궁이가 있다 — game/camp/campHousing) 내가 그 터 안에 있어야 쓴다.
 * 아궁이 불은 실시간 서버가 저장하지 않아 웹은 모른다 → 분양 + 터 안으로 본다. 다른 모닥불은 그대로 true (요리·나눔 같은 규칙)
 */
export async function agungiShareOk(spot: CookSpot, w: PeerWhere, houses: Pick<HouseStore, "village"> = getHouseStore()): Promise<boolean> {
  if (spot.lot === undefined) return true;
  const lot = campLotByNo(spot.lot);
  if (!lot || w.x < lot.x || w.x > lot.x + lot.w || w.y < lot.y || w.y > lot.y + lot.h) return false;
  const list = await houses.village(w.ch, "camp").catch(() => null);
  return !!list?.some((h) => h.lot === spot.lot && !h.hidden);
}
export const AGUNGI_NOT_OK_MSG = "분양된 촌캉스 터 안에서만 그 아궁이로 요리할 수 있어요.";

const failOpenLogged = new Map<string, number>();
function failOpen(acct: string, now: number): void {
  const hour = Math.floor(now / 3_600_000);
  if (failOpenLogged.get(acct) === hour) return;
  if (failOpenLogged.size > 5_000) failOpenLogged.clear();
  failOpenLogged.set(acct, hour);
  console.warn(`[cook] 실시간 서버 위치를 몰라 요리 자리 확인 없이 진행 (${acct.slice(0, 8)})`);
}

/** 그 집 배치에 부엌 가구가 있는지 */
async function houseHasKitchen(houseId: string): Promise<boolean> {
  const h = await getHouseStore().get(houseId);
  return !!h && !h.hidden && h.layout.items.some((p) => isCookKitchenItem(p.i));
}

export async function assertAtCookSpot(acct: string, where: CookWhere, now: number): Promise<void> {
  const mine = [houseIdFor(acct), houseIdFor(acct, "sea"), houseIdFor(acct, "camp")];
  // 10초 기억한 자리 먼저, 아니면 새로 한 번 (방금 걸어왔거나 집에 들어왔다)
  const cached = await whereOf([acct]).catch(() => null);
  if (cached === null) return failOpen(acct, now);
  let v = cookSpotVerdict(where, cached[acct], mine);
  let w = cached[acct];
  if (v !== "ok" && v !== "needHouse" && v !== "needGrill") {
    const fresh = await whereOf([acct], true).catch(() => null);
    if (fresh === null) return failOpen(acct, now);
    w = fresh[acct];
    v = cookSpotVerdict(where, w, mine);
  }
  if (v === "ok") {
    const spot = where === "bonfire" && w ? cookSpotNear(mapOfWhere(w), "bonfire", w.x, w.y, COOK_SPOT_SLACK) : null;
    if (spot && w && !(await agungiShareOk(spot, w))) throw new HttpError(409, "NOT_AT_COOK_SPOT", AGUNGI_NOT_OK_MSG);
    return;
  }
  if (v === "notInGame") throw new HttpError(409, "NOT_IN_GAME", COOK_NOT_IN_GAME_MSG);
  if (v === "notHere") throw new HttpError(409, "NOT_AT_COOK_SPOT", COOK_NOT_HERE_MSG[where]);
  if (v === "sailing") throw new HttpError(409, "NOT_AT_COOK_SPOT", DECK_SAILING_MSG);
  if (v === "needGrill") {
    if (!(await yachtHasGrill(w!.ch, w!.yacht!.b))) throw new HttpError(409, "NOT_AT_COOK_SPOT", DECK_NO_GRILL_MSG);
    return;
  }
  if (!(await houseHasKitchen(w!.house!))) throw new HttpError(409, "NOT_AT_COOK_SPOT", "부엌 가구가 있는 집에서만 요리할 수 있어요.");
}
