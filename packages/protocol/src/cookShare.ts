import { COOK_SPOTS, type CookSpot } from "./cookSpots";
import { NAME_MAX } from "./names";
import type { Sid } from "./types";

// 12/4 요리 2차 「모닥불 나눠먹기」: 모닥불(촌캉스 아궁이 포함) 앞에서 요리를 먹으면 같은 채널·같은 모닥불 옆 이웃에게 「○○님이 ○○를 나눠 줬어요 [먹기]」.
// 받은 사람은 그 요리의 꾸미기 버프만 (기능 버프·경험치 없음, 받은 사람 요리 칸은 그대로). 한 번 나눔에 COOK_SHARE_MAX명, COOK_SHARE_MS 동안.
// 흐름: 웹(먹기)이 나눔을 만들고 증서(grants "share")를 서명 → 화면이 실시간 서버로 cookShare → 실시간 서버가 보낸 사람 자리를 보고
//       그 모닥불 반경(+여유) 안 같은 맵 다른 사람에게만 cookShare를 보낸다 → 받은 사람이 웹 /api/cook/share { id }로 받는다 (웹이 자리·인원을 다시 본다)

/** 나눔이 떠 있는 시간 */
export const COOK_SHARE_MS = 90_000;
/** 한 번 나눔을 받을 수 있는 사람 수 */
export const COOK_SHARE_MAX = 5;
/** 같은 사람이 나눔을 만드는 간격 (웹) */
export const COOK_SHARE_GIVE_MS = 30_000;
/** 실시간 서버가 한 연결에서 나눔 증서를 받는 간격 */
export const COOK_SHARE_SEND_INTERVAL_MS = 10_000;
/** 나눔 id (웹 nanoid) */
export const COOK_SHARE_ID_RE = /^[A-Za-z0-9_-]{8,24}$/;
/** 요리 칸 id 모양 (레시피 r_… · 탄 요리 x_… — 실시간 서버는 카탈로그를 모르니 모양만 본다) */
export const COOK_FOOD_ID_RE = /^[a-z][a-z0-9_]{1,39}$/;

/** 요리 자리 id → 자리 (없으면 null) */
export const cookSpotById = (id: unknown): CookSpot | null => (typeof id === "string" && COOK_SPOTS.find((s) => s.id === id)) || null;

/** (x, y)가 그 요리 자리 반경 + 여유 안인지 */
export const nearCookSpot = (s: Pick<CookSpot, "x" | "y" | "r">, x: number, y: number, slack = 0): boolean => Math.hypot(s.x - x, s.y - y) <= s.r + slack;

/** 받는 사람 화면에 뜨는 나눔 하나. sid = 나눈 사람, name = 나눈 사람 이름, food = 요리 칸 id, until = 끝나는 시각 (epoch ms) */
export type CookShareOffer = { id: string; sid: Sid; name: string; food: string; until: number };

/** S2C cookShare 본문 검증 (화면 공용). 모양이 틀리면 null */
export function parseCookShareOffer(m: Record<string, unknown>): CookShareOffer | null {
  const { id, sid, name, food, until } = m;
  if (typeof id !== "string" || !COOK_SHARE_ID_RE.test(id)) return null;
  if (typeof sid !== "number" || !Number.isInteger(sid) || sid < 0) return null;
  if (typeof name !== "string" || !name || [...name].length > NAME_MAX * 2) return null;
  if (typeof food !== "string" || !COOK_FOOD_ID_RE.test(food)) return null;
  if (typeof until !== "number" || !Number.isFinite(until)) return null;
  return { id, sid, name, food, until };
}
