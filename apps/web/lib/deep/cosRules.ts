import { itemById } from "@tomb/protocol";
import { CHEST_COSMETICS } from "../rpg/setGearRoll";
import type { Drop } from "../rpg/types";

// 12/6 달물결 심해 「잡화점 코디 (기간제)」 드롭 규칙 (Phaser·저장소 없음 — 서버 지급은 lib/deep/cosDrop, 결과 창은 game/deep/DeepResultFrame).
// 운영자 확정: 판이 끝나면 한 판에 한 번 8%로 잡화점에서 파는 코디 하나를 무작위로 (기간 1일 50% · 3일 30% · 7일 15% · 30일 5%).
//  - 12/6 운영자 「심해에서는 그런 허들을 없애라」: 예전 「제대로 끝낸 판」(유람선 3층 · 문어 처치 · 잠수 200m 수면 · 결재권자 5:00) 조건을 뺐다.
//    쓰러져도·시간이 끝나도 판이 끝나면 굴린다. 시작 직후 그만두는 판만 빼려고 판 시간 1분 이상 (lib/deep/rules deepRunDone — 다 깬 판은 시간과 상관없이)
//  - 후보: 잡화점 캐릭터 꾸미기 (야근 빌딩 상자 꾸미기와 같은 목록 CHEST_COSMETICS — isShopListed라 셀렉트숍·레이스·좌대·계절·이벤트·붕어빵 수레·
//    유령선·운영자·의뢰·펫·동료 물고기·닉네임 꾸미기는 빠진다). 값과 상관없이 고르게
//  - 기간제로 가지고 있으면 그 기간만큼 늘린다 (grantTerm — 낚시·상자 꾸미기와 같은 길, 만료 자동 정리·염색 기본 가능 그대로)
//  - 영구로 가지고 있으면 대신 심해 진주 10개

export const DEEP_COS_CHANCE = 0.08;
/** [일수, 확률%] */
export const DEEP_COS_DAYS: readonly (readonly [number, number])[] = [
  [1, 50],
  [3, 30],
  [7, 15],
  [30, 5],
];
/** 이미 영구로 가진 코디가 나오면 대신 주는 심해 진주 */
export const DEEP_COS_DUP_PEARLS = 10;
/** 후보 (잡화점 캐릭터 꾸미기) */
export const DEEP_COS_POOL = CHEST_COSMETICS;

export type DeepCosRoll = { id: string; days: number };
/** 판 끝 지급 결과: 기간제로 넣었으면 days(ext = 가진 기간에 더함), 영구로 가져서 진주로 바꿨으면 pearls */
export type DeepCosGrant = { id: string; days: number; ext?: true; pearls?: number };
/** 결과 창 「주운 것」 칸에 싣는 꾸미기 드롭 (영구 보유로 진주가 된 것은 alt = 진주 수, 칩 없이 글 한 줄만) */
export type DeepCosDrop = Drop & { ext?: true; alt?: number };

/** 기간 굴림 (r = 0~1) */
export function deepCosDays(r: number): number {
  let x = r * DEEP_COS_DAYS.reduce((a, [, w]) => a + w, 0);
  for (const [d, w] of DEEP_COS_DAYS) if ((x -= w) < 0) return d;
  return DEEP_COS_DAYS[DEEP_COS_DAYS.length - 1][0];
}

/** 한 판 굴림: 8%면 코디 하나 + 기간, 아니면 null. r = 판 드롭 시드로 만든 난수 */
export function rollDeepCos(r: () => number): DeepCosRoll | null {
  if (r() >= DEEP_COS_CHANCE || !DEEP_COS_POOL.length) return null;
  const it = DEEP_COS_POOL[Math.min(DEEP_COS_POOL.length - 1, Math.floor(r() * DEEP_COS_POOL.length))];
  return { id: it.id, days: deepCosDays(r()) };
}

/** 결과 창 드롭 칸 (기간제 = 꾸미기 칩, 영구 보유 = 진주 글) */
export const deepCosDrop = (g: DeepCosGrant): DeepCosDrop =>
  g.pearls ? { kind: "cosmetic", id: g.id, qty: 0, alt: g.pearls } : { kind: "cosmetic", id: g.id, qty: 1, days: g.days, ...(g.ext ? { ext: true as const } : {}) };

/** 결과 창 글: 「꾸미기 획득 · 산타 모자 (3일)」 · 「… (3일, 남은 기간에 더함)」 · 「꾸미기 획득 · 산타 모자 · 이미 영구로 가지고 있어 심해 진주 10개」 */
export function deepCosText(d: DeepCosDrop): string {
  const name = itemById(d.id)?.name ?? d.id;
  if (d.alt) return `꾸미기 획득 · ${name} · 이미 영구로 가지고 있어 심해 진주 ${d.alt}개`;
  return `꾸미기 획득 · ${name} (${d.days ?? 1}일${d.ext ? ", 남은 기간에 더함" : ""})`;
}
