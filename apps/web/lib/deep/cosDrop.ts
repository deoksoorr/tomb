import { itemById } from "@tomb/protocol";
import { ownedCosmetics } from "../forage/sunkenGrant";
import { seeded } from "../rpg/formulas";
import { getAccounts } from "../store";
import { DEEP_COS_DUP_PEARLS, DEEP_COS_POOL, rollDeepCos, type DeepCosGrant, type DeepCosRoll } from "./cosRules";

// 12/6 달물결 심해 「잡화점 코디 (기간제)」 서버 지급 (규칙은 lib/deep/cosRules). 네 행선지 판 끝(service·coral·dive·trench)이
// 판이 끝났을 때(deepRunDone — 시작 직후 그만두기만 뺀다) 부른다 — 캐릭터 저장 전에 불러, 영구 보유로 바뀐 진주를 같은 저장에 싣는다.
// 지급은 낚시 「물에 빠진 꾸미기」·야근 빌딩 상자 꾸미기와 같은 grantTerm (입고 있으면 그 자리, 아니면 벗어 둔 꾸미기 끝을 늘린다 — 만료되면 저장소가 정리).
// 저장소 왕복: 8%에 걸린 판만 계정 읽기 1(가진 꾸미기) + grantTerm 1.

/** 로컬 테스트 도우미(app/api/dev/deep cos)가 다음 판 하나에 강제로 넣는 코디 (개발 서버에서만 읽는다) */
type Force = { id?: string; days?: number };
const forceMap = (): Map<string, Force> => {
  const g = globalThis as { __tombDeepCosForce?: Map<string, Force> };
  return (g.__tombDeepCosForce ??= new Map());
};
export function devForceDeepCos(acct: string, f: Force | null): void {
  if (f) forceMap().set(acct, f);
  else forceMap().delete(acct);
}
function takeForce(acct: string): DeepCosRoll | null {
  if (process.env.NODE_ENV !== "development") return null;
  const f = forceMap().get(acct);
  if (!f) return null;
  forceMap().delete(acct);
  const id = f.id && itemById(f.id)?.slot ? f.id : DEEP_COS_POOL[Math.floor(Math.random() * DEEP_COS_POOL.length)].id;
  return { id, days: f.days && f.days > 0 ? Math.floor(f.days) : 3 };
}

/** 판 드롭 시드로 굴림 (판마다 한 번 — 다른 굴림과 섞이지 않게 따로 열쇠) */
export const deepCosRollOf = (dropSeed: number): DeepCosRoll | null => rollDeepCos(seeded((dropSeed ^ 0x636f7364) >>> 0));

/**
 * 끝난 판 하나: 굴려서 걸렸으면 지급. 영구로 가졌으면 진주(DEEP_COS_DUP_PEARLS)로 — 그 진주는 부른 쪽이 캐릭터 저장에 더한다.
 * 실패해도 판 보상은 그대로 (꾸미기만 빠진다)
 */
export async function grantDeepCos(acct: string, dropSeed: number, now: number): Promise<DeepCosGrant | null> {
  const roll = takeForce(acct) ?? deepCosRollOf(dropSeed);
  if (!roll) return null;
  try {
    const own = await ownedCosmetics(acct, now);
    if (own.perm.has(roll.id)) return { ...roll, pearls: DEEP_COS_DUP_PEARLS };
    const r = await getAccounts().grantTerm(acct, roll.id, roll.days * 86_400_000, now);
    if (r === "owned") return { ...roll, pearls: DEEP_COS_DUP_PEARLS };
    return { ...roll, ...(own.timed.has(roll.id) ? { ext: true as const } : {}) };
  } catch (e) {
    console.warn("[deep] 잡화점 코디 지급 실패", e);
    return null;
  }
}
