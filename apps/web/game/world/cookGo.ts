import { COOK_SPOTS, type CookSpot, type CookSpotKind, type MapId } from "@tomb/protocol";
import type { CookWhere } from "@/lib/cooking/catalog";
import { josa } from "@/lib/josa";

// 12/11 운영자 「『요리 가능!』 카드를 누르면 그 요리 선택 창, [만들기]를 누르면 근처 모닥불·바베큐 자리로 가게」.
//  - 카드 → 요리 창(CookPanel)이 그 레시피를 고른 채로. 요리하는 곳 근처면 바로 그 자리 요리 창, 아니면 「미리 고르기」 창
//  - 미리 고르기 [만들기] → 같은 맵의 가장 가까운(걸어서 가는 길 기준) 모닥불·바베큐 그릴로 자동 걷기 (game/world/CookWalker)
//    → 도착하면 그 자리 요리 창이 같은 레시피로 다시 열린다. 방향키·조이스틱으로 움직이면 멈춘다
//  - 같은 맵에 요리하는 곳이 없으면(사냥터·집 …) 안내만 (다른 맵으로 버스 이동은 하지 않는다). 선상 요리는 「요트에서만」
// 장면(마을·바닷가·캠핑장)이 CookGoHost로 자기를 등록하고, 화면(카드·요리 창)은 cookHere·cookGo로 묻는다 (같은 틱에 답한다).
// 이 파일은 Phaser 없이 시험한다.

/** 걷기 상태 (bridge cook:walk) */
export type CookWalkStatus = "started" | "arrived" | "cancelled" | "unreachable";

export const COOK_NO_SPOT_MSG = "이 맵엔 요리할 곳이 없어요 · 마을 광장 모닥불, 바닷가·캠핑장 모닥불과 바베큐 그릴에서 만들 수 있어요.";
export const COOK_DECK_ONLY_MSG = "요트에서만 만들 수 있어요 · 요트 갑판의 선상 그릴에서 요리해요.";
export const COOK_NO_PATH_MSG = "요리하는 곳으로 가는 길을 찾지 못했어요. 조금 움직인 뒤 다시 눌러 주세요.";
/** 12/11 내 집인데 부엌 가구가 없다 (부엌은 카라반·펜션 기본 가구라 가구점에서 살 수 없다 — 마을·포구 집) */
export const COOK_NO_KITCHEN_MSG = "이 집에는 부엌이 없어요. 부엌은 캠핑장 카라반·펜션 집에 있어요.";
/** 12/11 촌캉스 집: 부엌 대신 마당 아궁이 (불을 붙이면 모닥불처럼 요리 — game/camp/campHousing) */
export const COOK_RURAL_MSG = "촌캉스 집은 마당 아궁이에서 요리해요. 아궁이에 불을 붙인 뒤 거기서 만들어 주세요.";
/** 12/11 남의 집 (부엌은 집주인만) */
export const COOK_NOT_MY_HOUSE_MSG = "남의 집 부엌에서는 요리할 수 없어요. 내 집 부엌이나 모닥불·바베큐 그릴에서 만들어요.";
export const COOK_ON_YACHT_MSG = "요트 위에서는 갑판의 선상 그릴에서 요리해요.";
/** 미리 고르기 창 첫 줄 */
export const COOK_PREVIEW_LEAD = "[만들기]를 누르면 가까운 모닥불·바베큐 그릴·부엌으로 걸어가요.";

/** 걸어갈 수 있는 요리 자리 (촌캉스 아궁이는 그 터 주인 집 안 일이라 뺀다) */
export function cookGoSpots(map: MapId, list: readonly CookSpot[] = COOK_SPOTS): CookSpot[] {
  return list.filter((s) => s.map === map && s.lot === undefined);
}

/** 지금 자리에서 E가 닿는 요리 자리 (반경 안, 가장 가까운 것) */
export function cookSpotHere(map: MapId, x: number, y: number, list: readonly CookSpot[] = COOK_SPOTS): CookSpot | null {
  let best: CookSpot | null = null;
  let bd = Infinity;
  for (const s of cookGoSpots(map, list)) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= s.r && d < bd) {
      best = s;
      bd = d;
    }
  }
  return best;
}

export const cookSpotLabel = (kind: CookSpotKind): string => (kind === "grill" ? "바베큐 그릴" : "모닥불");

/**
 * 걸어갈 요리 자리 (장면이 넘기는 공통 모양): 모닥불·그릴(protocol COOK_SPOTS)과 12/11 집 부엌 가구.
 * x·y = 걸어가 설 곳, face = 도착해 바라볼 곳, near = 여기서 요리 창을 열 수 있는지 (E가 닿는 곳)
 */
export type CookGoSpot = { id: string; where: CookWhere; x: number; y: number; face: { x: number; y: number }; label: string; name?: string; near(x: number, y: number): boolean };

/** 그 맵 모닥불·바베큐 그릴 → 걸어갈 자리 */
export function cookSpotsOf(map: MapId, list: readonly CookSpot[] = COOK_SPOTS): CookGoSpot[] {
  return cookGoSpots(map, list).map((s) => ({
    id: s.id,
    where: s.kind,
    x: s.x,
    y: s.y,
    face: { x: s.x, y: s.kind === "grill" ? s.y - 14 : s.y },
    label: cookSpotLabel(s.kind),
    near: (x, y) => Math.hypot(s.x - x, s.y - y) <= s.r,
  }));
}

/** 지금 자리에서 요리 창을 열 수 있는 자리 (여럿이면 가장 가까운 것) */
export function cookGoSpotHere(spots: readonly CookGoSpot[], x: number, y: number): CookGoSpot | null {
  let best: CookGoSpot | null = null;
  let bd = Infinity;
  for (const s of spots) {
    if (!s.near(x, y)) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) {
      best = s;
      bd = d;
    }
  }
  return best;
}

/** 「바베큐 그릴로 가는 중 · 움직이면 멈춰요」 */
export function cookWalkHint(label: string): string {
  // 받침이 ㄹ이면 「로」
  const last = label.charCodeAt(label.length - 1) - 0xac00;
  const rieul = last >= 0 && last < 11172 && last % 28 === 8;
  return `${rieul ? `${label}로` : josa(label, "으로", "로")} 가는 중 · 움직이면 멈춰요`;
}

/** 길 길이가 가장 짧은 자리 (길이 없으면 null) */
export function pickNearest<T>(cands: readonly { spot: T; len: number | null }[]): { spot: T; len: number } | null {
  let best: { spot: T; len: number } | null = null;
  for (const c of cands) if (c.len !== null && (!best || c.len < best.len)) best = { spot: c.spot, len: c.len };
  return best;
}

// ── 장면 등록 ──

/** 지금 장면의 요리 자리 상태 (그 장면이 화면에 없으면 null). near = 지금 요리 창을 열 수 있는 자리 */
export type CookHere = { near: { where: CookWhere; name?: string } | null; block?: string };
/** [만들기] 결과: open = 이미 그 자리라 요리 창을 열었다, walk = 걷기 시작, msg = 안내만 */
export type CookGoResult = { k: "open" } | { k: "walk"; label: string } | { k: "msg"; text: string };

export interface CookGoHost {
  here(): CookHere | null;
  go(recipe: string, times: number): CookGoResult | null;
}

const hosts = new Set<CookGoHost>();

export function addCookGoHost(h: CookGoHost): () => void {
  hosts.add(h);
  return () => {
    hosts.delete(h);
  };
}

/** 화면에 나와 있는 장면의 답 (없으면 null — 집·사냥터 등) */
export function cookHere(): CookHere | null {
  for (const h of hosts) {
    const r = h.here();
    if (r) return r;
  }
  return null;
}

/** 미리 고르기 [만들기]: 답하는 장면이 없으면 「이 맵엔 요리할 곳이 없어요」 */
export function cookGo(recipe: string, times = 1): CookGoResult {
  for (const h of hosts) {
    const r = h.go(recipe, times);
    if (r) return r;
  }
  return { k: "msg", text: COOK_NO_SPOT_MSG };
}
