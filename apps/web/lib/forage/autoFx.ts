import { activeFoodBuffs } from "../cooking/service";
import { buffById, fnValueOf, isFnBuff } from "../cooking/catalog";
import { egLifeOf } from "../deep/engraveLife";
import { blessById } from "../statue/rules";
import { blessOf } from "../statue/service";
import { wornPerk } from "../titlesServer";
import { AUTO_NO_END, autoFxSchedule } from "./auto";

// 12/8 운영자 「자동 속도도 빠르게 해 줘, 그냥 다」: 직접 낚시 입질 대기·손 채집 1개 더에 붙던 효과를 자동 낚시·채집에도.
// 자동 낚시·채집을 켤 때와 정산할 때 지금 걸린 효과를 읽어 세션 일정(AutoSession.fx)으로 적는다 (lib/forage/auto withAutoFx).
// 효과 = 단 칭호(소각 칭호) + 슬롯 각인 생활 옵션 + 요리 기능 버프 + 동상 1위 축복 (직접 낚시 castLine·손 채집 startGather와 같은 것들).
// 읽기마다 실패하면 그 효과 없음으로 (각 읽기 함수가 이미 그렇게 한다 — 자동 낚시를 막지 않는다).

export type AutoFxNow = { bite: [number, number][]; pick: [number, number][] };

/** together = 12/9 요트 「함께 낚시」 입질 기다림 줄이는 비율 (요트 갑판 자리에서 2명 이상 — lib/forage/yachtFish, 정산 때마다 다시 본다) */
export async function autoFxNow(acct: string, now: number, together = 0): Promise<AutoFxNow> {
  const [perk, food, eg, bless] = await Promise.all([
    wornPerk(acct, now).catch(() => null),
    activeFoodBuffs(acct, now),
    egLifeOf(acct, now),
    blessOf(acct, now),
  ]);
  const bite: { v: number; until: number }[] = [];
  const pick: { v: number; until: number }[] = [];
  // 칭호·각인은 끝이 없다 (바꾸면 다음 정산부터)
  if (perk) {
    bite.push({ v: perk.biteWait, until: AUTO_NO_END });
    pick.push({ v: perk.gatherExtra, until: AUTO_NO_END });
  }
  bite.push({ v: eg.bite, until: AUTO_NO_END });
  if (together > 0) bite.push({ v: together, until: AUTO_NO_END });
  pick.push({ v: eg.pick, until: AUTO_NO_END });
  for (const b of food.list) {
    const d = buffById(b.id);
    if (!d || !isFnBuff(d)) continue;
    if (d.fn === "biteWait") bite.push({ v: fnValueOf(d), until: b.until });
    else if (d.fn === "gatherExtra") pick.push({ v: fnValueOf(d), until: b.until });
  }
  const bb = bless ? blessById(bless.buff) : undefined;
  if (bless && bb?.kind === "biteWait") bite.push({ v: bb.value, until: bless.until });
  else if (bless && bb?.kind === "gatherExtra") pick.push({ v: bb.value, until: bless.until });
  return { bite: autoFxSchedule(bite, now), pick: autoFxSchedule(pick, now) };
}
