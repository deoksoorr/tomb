import { YACHT_HELM_SEAT, type Sid } from "@tomb/protocol";

// 12/17 운영자 「요트에서 낚시 포인트를 사람들이 잘 못 찾는 듯」: 칩·PC 버튼 줄 [낚시하기] → 가장 가까운 빈 낚시 매트 (키 자리는 빼고)

/** 처음 탄 요트에서 한 번 (계정별 · 배별) */
export const YACHT_FISH_TIP = "낚시 자리는 갑판 가장자리 매트예요 · [낚시하기]를 누르면 바로 앉아요";
export const YACHT_NO_FREE_SEAT = "빈 낚시 자리가 없어요";

/** 키 자리(f_y{b}_7)인지 */
export const isHelmSeatId = (id: string): boolean => id.endsWith(`_${YACHT_HELM_SEAT}`);

/** 내 자리(me)는 빈자리로 친다. 없으면 null */
export function nearestFreeSeat<T extends { id: string; x: number; y: number }>(spots: readonly T[], occupied: ReadonlyMap<string, Sid>, me: Sid | null, x: number, y: number): T | null {
  let best: T | null = null;
  let bd = Infinity;
  for (const s of spots) {
    if (isHelmSeatId(s.id)) continue;
    const o = occupied.get(s.id);
    if (o !== undefined && o !== me) continue;
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/** 처음 탄 요트 안내를 띄울지 (한 번 보면 적어 둔다 — 저장이 막히면 띄우지 않는다) */
export function yachtFishTipOnce(acct: string, yachtId: string, store: Pick<Storage, "getItem" | "setItem"> | null): boolean {
  const k = `tomb.yacht.fishTip.${acct}.${yachtId}`;
  try {
    if (!store || store.getItem(k) === "1") return false;
    store.setItem(k, "1");
    return true;
  } catch {
    return false;
  }
}
