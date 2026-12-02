import { cookStore, parseBuffs } from "../cooking/store";
import { liveBuffs } from "../cooking/rules";
import { addFoodWindow, parseAutoSession } from "./auto";
import { getForageStore, type ForageStore } from "./store";

// 12/1 요리 버프 「자동 확률 +10%p」 ↔ 자동 낚시·채집 세션. 버프가 걸린 시간을 세션(fa)에 적어 두면 정산이 시도마다 그 시각에 버프가 있었는지로 굴린다
// (버프가 끝나고 한참 뒤에 정산해도 같은 결과 — lib/forage/auto autoChanceAt). 적는 때는 둘: 자동을 켤 때(그때 걸려 있던 버프)와 켜 둔 동안 먹을 때.

const SWAP_TRIES = 5;

/** 지금 걸린 자동 확률 버프의 [지금, 끝] (없으면 null — 명령 1개, 읽기에 실패하면 없음) */
export async function autoFoodWindowAt(acct: string, now: number): Promise<[number, number] | null> {
  try {
    const b = liveBuffs(parseBuffs(await cookStore().buffs(acct)), now).find((x) => x.id === "fn.auto");
    return b ? [now, b.until] : null;
  } catch (e) {
    console.error("[forage] 요리 버프 읽기 실패", e);
    return null;
  }
}

/** 켜 둔 자동 세션이 있으면 [from, until] 구간을 더한다 (비교 후 교체 — 정산과 겹치면 다시) */
export async function noteAutoFoodWindow(acct: string, from: number, until: number, store: ForageStore = getForageStore()): Promise<void> {
  for (let i = 0; i < SWAP_TRIES; i++) {
    const raw = await store.autoGet(acct);
    const cur = parseAutoSession(raw);
    if (!raw || !cur) return;
    const next = addFoodWindow(cur, from, until);
    if (next === cur || (await store.autoSwap(acct, raw, JSON.stringify(next)))) return;
  }
}
