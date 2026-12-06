import { isRaceAura, itemById, raceAuraIds, type RaceKind } from "@tomb/protocol";
import { getAccounts } from "./store";
import { kstDay } from "./store/accounts";

// 12/5 레이스 1위 오라 빌려 주기 (raceAura 칸 — protocol RACE_AURA). 이번 주 레이스(lib/weeklyChamp)·회장님 독대(lib/chairman/settle)가 함께 쓴다.
//  - 같은 레이스의 다른 오라는 거둔다 (한 레이스는 한 벌만 — 지난주 포인트왕 오라가 이번 주 2관왕 오라로 바뀐다). 다른 레이스 오라는 그대로 (칸에서 골라 낀다)
//  - 기간: until까지 (이미 더 길면 그대로 — 연속 1위면 이어진다)
//  - 입히기: 같은 레이스의 다른 오라를 끼고 있었으면 새 오라로 갈아 끼우고, 처음 받는데 레이스 오라 칸이 비어 있으면 바로 낀다
//    (예전 1위 오라는 자격만으로 저절로 보였다). 이미 가진 오라를 다시 받으면(정리 다시 시도·백필) 입은 칸은 건드리지 않는다

export async function lendRaceAura(accountId: string, race: RaceKind, itemId: string, until: number, now = Date.now()): Promise<void> {
  if (!isRaceAura(itemId)) throw new Error(`[raceAura] 레이스 오라가 아니에요: ${itemId}`);
  const accounts = getAccounts();
  const others = raceAuraIds(race).filter((x) => x !== itemId);
  const a = await accounts.get(accountId, kstDay(now), now).catch(() => null);
  const worn = a?.equipped.find((e) => itemById(e.itemId)?.slot === "raceAura") ?? null;
  const had = !!a && [...a.equipped, ...a.stash].some((e) => e.itemId === itemId && e.until > now);
  const swap = !!worn && others.includes(worn.itemId);
  if (others.length && a && [...a.equipped, ...a.stash].some((e) => others.includes(e.itemId))) await accounts.revokeChamp(accountId, others);
  await accounts.walletGrant(accountId, 0, `earn:${race}`, now, [{ itemId, slot: "raceAura", until }]);
  if (swap || (!worn && !had)) await accounts.wear(accountId, itemId, "raceAura", now).catch(() => false);
}
