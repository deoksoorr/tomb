// 12/1 요리 꾸미기 버프 (몸 색·몸 크기·둘레·발자국·머리 위·이름 글자·걸음걸이·재미): 다른 사람 화면에도 보이게.
// 웹(/api/cook/eat)이 먹은 뒤 걸린 꾸미기 버프 목록 전체를 증서(grants "cook")로 서명 → 실시간 서버가 검증해 같은 맵에 알린다 (PeerInfo.ck).
// 입장 토큰(JoinClaims.ck)에도 실어 채널·방을 옮기거나 늦게 들어온 사람도 그대로 본다. 끝나는 시각(u)이 지나면 화면이 알아서 지운다.
// 버프 id는 모양만 본다 (칸.이름) — 웹이 새 버프를 더해도 실시간 서버를 다시 배포하지 않아도 되게. 모르는 id는 화면이 그리지 않는다.

/** 걸린 꾸미기 버프 하나: i = 버프 id ("aura.firefly"), u = 끝나는 시각 (epoch ms) */
export type CookFx = { i: string; u: number };

/** 동시에 최대 (웹 lib/cooking COSMETIC_MAX와 같다) */
export const COOK_FX_MAX = 4;
/** 증서·토큰의 끝나는 시각 상한 (12/3 가장 긴 전설 코스 「용궁 잔치」 90분 × 칭호 +30% 여유 ≈ 117분 → 120분. 웹보다 실시간 서버를 먼저 배포) */
export const COOK_FX_MAX_MS = 120 * 60_000;

const ID_RE = /^(color|size|aura|foot|head|name|walk|fun)\.[A-Za-z]{1,16}$/;
export const isCookFxId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
/** 버프 id의 칸 ("aura.firefly" → "aura") */
export const cookFxSlot = (id: string): string => id.slice(0, id.indexOf("."));

/**
 * 모양 검사 + 정리: 모르는 모양·지난 것(now가 있으면)·너무 먼 끝 시각은 빼고, 같은 칸은 하나만(늦게 끝나는 것), 최대 COOK_FX_MAX.
 * 없으면 빈 배열
 */
export function sanitizeCookFx(v: unknown, now?: number): CookFx[] {
  if (!Array.isArray(v)) return [];
  const bySlot = new Map<string, CookFx>();
  for (const x of v.slice(0, 16)) {
    if (!x || typeof x !== "object") continue;
    const { i, u } = x as Record<string, unknown>;
    if (!isCookFxId(i) || typeof u !== "number" || !Number.isFinite(u)) continue;
    if (now !== undefined && (u <= now || u > now + COOK_FX_MAX_MS)) continue;
    const slot = cookFxSlot(i);
    const prev = bySlot.get(slot);
    if (!prev || prev.u < u) bySlot.set(slot, { i, u: Math.round(u) });
  }
  return [...bySlot.values()].slice(0, COOK_FX_MAX);
}

/** 지금 보이는 것만 (끝나지 않은 것) */
export const liveCookFx = (list: readonly CookFx[] | null | undefined, now: number): CookFx[] => (list ? list.filter((b) => b.u > now) : []);

/** 두 목록이 같은지 (다시 그리지 않게) */
export function sameCookFx(a: readonly CookFx[] | null | undefined, b: readonly CookFx[] | null | undefined): boolean {
  const x = a ?? [];
  const y = b ?? [];
  if (x.length !== y.length) return false;
  for (let k = 0; k < x.length; k++) if (x[k].i !== y[k].i || x[k].u !== y[k].u) return false;
  return true;
}

/** 실시간 서버가 요리 증서를 받는 최소 간격 (ms) */
export const COOK_FX_INTERVAL_MS = 1_000;
