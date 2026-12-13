import { createHash } from "node:crypto";
import { awaySince, RECLAIM_MS, RECLAIM_SWEEP_MS } from "../housing/reclaim";
import { RECLAIM_DAYS, RECLAIM_SINCE } from "../housing/catalog";
import { staffAccountId } from "../staff";
import { getAccounts, getGifts } from "../store";
import { GIFT_KEEP_MS, type GiftRecord } from "../store/gifts";
import { berthLabel } from "./catalog";
import { YACHT_GIFT_FROM, yachtOwnerKey } from "./service";
import type { YachtStore } from "./store";
import { PATROL_OWNER } from "./patrol";

// 12/9 오래 비운 요트 정리 — 집 휴면 정리(lib/housing/reclaim.ts)와 같은 규칙:
//  - 주인이 RECLAIM_DAYS(7)일 넘게 들어오지 않으면 칸에서 뺀다 (마지막 접속 = seenAt·presenceAt·createdAt 중 가장 늦은 것, 운영자 계정은 빼지 않는다)
//  - 12/10 채널마다 한 척: 배마다 따로 본다 (주인 접속 기준이라 여러 척이면 같이 빠진다 — 배마다 선물 하나씩)
//  - 그 배에 낸 값(분양 + 단계 — 두 번째 배면 10배 분양가 그대로) 100%를 계정 단위 정리 기록(yachtOwnerKey)에 남겨 두었다가 주인이 선물함을 열 때 선물로 (deliverYachtReclaim — 몇 달 뒤 돌아와도 받는다)
//  - 갑판 가구 보관함은 계정에 그대로 (요트 기록과 따로)
//  - 정리는 마리나 칸 조회(/api/yacht/berths)에서 잠금으로 RECLAIM_SWEEP_MS에 한 번

export const yachtReclaimNote = (points: number, label: string): string =>
  `${RECLAIM_DAYS}일 동안 접속하지 않아서 ${label} 요트를 칸에서 뺐어요. 요트 값 ${points.toLocaleString("ko-KR")}P를 100% 돌려드려요. 갑판 가구는 보관함에 그대로 있어요.`;
export const yachtReclaimToast = (points: number, n = 1): string =>
  `${RECLAIM_DAYS}일 동안 접속하지 않아서 요트${n > 1 ? ` ${n}척을` : "를"} 칸에서 뺐어요. 요트 값 ${points.toLocaleString("ko-KR")}P는 100% 선물함에 넣어 뒀고, 갑판 가구는 그대로 있어요.`;
export const yachtReclaimGiftId = (yachtId: string, at: number): string => `yr${createHash("sha256").update(`yacht-reclaim:${yachtId}:${at}`).digest("base64url").slice(0, 10)}`;

export type YachtReclaimReport = { checked: number; reclaimed: { id: string; label: string; points: number; ch: number }[]; kept: number };

/** 오래 비운 요트를 모두 정리한다 (force가 아니면 잠금으로 RECLAIM_SWEEP_MS에 한 번). 몇 번을 돌려도 같다 (저장소 reclaim이 그대로일 때만 비운다) */
export async function sweepYachtReclaim(store: YachtStore, now = Date.now(), opts: { force?: boolean; since?: number } = {}): Promise<YachtReclaimReport> {
  const since = opts.since ?? RECLAIM_SINCE;
  const report: YachtReclaimReport = { checked: 0, reclaimed: [], kept: 0 };
  if (!opts.force && !(await store.lockReclaim(RECLAIM_SWEEP_MS))) return report;
  const accounts = getAccounts();
  const [all, staff] = await Promise.all([store.listAll(), staffAccountId(now)]);
  const seen = await accounts.summaries(all.map((y) => y.owner));
  const cutoff = now - RECLAIM_MS;
  report.checked = all.length;
  for (const [i, y] of all.entries()) {
    // 12/13 운영자 어업지도단속선(주인 PATROL_OWNER)은 휴면 정리하지 않는다
    if (y.owner === staff || y.owner === PATROL_OWNER || !awaySince(seen[i]?.lastSeenAt ?? 0, cutoff, since)) continue;
    const [s] = await accounts.summaries([y.owner]);
    const label = berthLabel(y.ch, y.berth);
    const r = await store.reclaim(y.id, { owner: y.owner, tier: y.tier, ch: y.ch, points: y.paid, cutoff, since, lastSeenAt: s?.lastSeenAt ?? 0, label, now, pendingKey: yachtOwnerKey(y.owner) });
    if (typeof r === "object") report.reclaimed.push({ id: y.id, label, points: r.points, ch: y.ch });
    else report.kept++;
  }
  if (report.reclaimed.length) console.info("[yacht] 오래 비운 요트 정리", report.reclaimed.length, report.reclaimed.map((d) => d.label).join(", "));
  return report;
}

let nextSweepTry = 0;
/** 마리나 조회용: 이 인스턴스에서 RECLAIM_SWEEP_MS에 한 번만 잠금을 시도한다 */
export async function sweepYachtReclaimIfDue(store: YachtStore, now = Date.now()): Promise<YachtReclaimReport | null> {
  if (now < nextSweepTry) return null;
  nextSweepTry = now + RECLAIM_SWEEP_MS;
  return sweepYachtReclaim(store, now);
}
export function resetYachtReclaimGate() {
  nextSweepTry = 0;
}

/** 돌아온 주인에게 정리 기록을 선물로 (선물함을 열 때). 보낸 게 있으면 한 번 띄울 알림, 없으면 null */
export async function deliverYachtReclaim(store: YachtStore, accountId: string, now = Date.now()): Promise<string | null> {
  const id = yachtOwnerKey(accountId);
  const rows = await store.pendingReclaims(id);
  if (!rows.length) return null;
  const [s] = await getAccounts().summaries([accountId]);
  let total = 0;
  for (const p of rows) {
    const gift: GiftRecord = {
      id: yachtReclaimGiftId(id, p.at),
      from: YACHT_GIFT_FROM,
      note: yachtReclaimNote(p.points, p.label),
      points: p.points,
      items: [],
      createdAt: now,
      expiresAt: now + GIFT_KEEP_MS,
      target: accountId,
      targetName: s?.name ?? null,
    };
    await getGifts().send(gift);
    await store.settleReclaim(id, p.at);
    total += p.points;
  }
  return yachtReclaimToast(total, rows.length);
}
