import {
  ARENA_REWARD_DAILY,
  ARENA_STAKE_DAILY_CAP,
  type ArenaResultBody,
  type ArenaResultReply,
  type ArenaStartBody,
  type ArenaStartResult,
} from "@tomb/protocol";
import { findBan, notifyMe } from "../ban";
import { prevWeek, weekEndMs } from "../gameDay";
import { staffAccountId } from "../staff";
import { getAccounts, NO_NAME } from "../store";
import { kstDay, kstWeek } from "../store/accounts";
import { forgetTitles } from "../titlesServer";
import { pushVillageNotice } from "../weeklyChamp";
import {
  ARENA_ESCROW_REFUND_MS,
  ARENA_FIRST_WEEK,
  ARENA_PAIR_MIN,
  ARENA_PAIR_WINDOW_MS,
  ARENA_WEEK_PRIZES,
  nextWinTitle,
  pairKey,
  stakeAgeOk,
  weekLabel,
} from "./rules";
import { getArenaStore, type ArenaWeekSettle } from "./store";
import type { ArenaAdminPair, ArenaAdminResponse, ArenaMeResponse, ArenaRankResponse, ArenaRankRow } from "./types";

// 12/3 눈싸움 배틀존 웹 쪽 흐름 (경기 판정은 실시간 서버 — 여기는 포인트·기록·랭킹·칭호).
//  - arenaStart / arenaResult: 실시간 서버가 서명해 보낸 것만 (app/api/internal/arena)
//  - 결과가 안 온 포인트 걸기는 30분 뒤 돌려준다 (내 기록 읽기·내부 요청 때 게으르게, 한 번만)
//  - 주간 정리: 월요일 새벽 5시 뒤 처음 읽는 요청이 한다 (회장님 독대·주간 레이스와 같은 게으른 방식)

/** 포인트 걸기 끄기 (운영 스위치 — Vercel 환경 변수 ARENA_STAKE_OFF=1). 켜져 있으면 걸기 판은 시작 전에 막는다 */
export const arenaStakesOff = () => process.env.ARENA_STAKE_OFF === "1";

const fmt = (n: number) => Math.floor(n).toLocaleString("ko-KR");
export const ARENA_NOTICE_ICON = "⛄";

// ── 실시간 서버 → 웹 ──

export async function arenaStart(b: ArenaStartBody, now = Date.now()): Promise<ArenaStartResult> {
  await sweepArenaEscrows(now).catch((e) => console.warn("[arena] 걸기 돌려주기 실패", e));
  if (b.stake <= 0) return { ok: true };
  if (b.mode !== "1v1") return { ok: false, why: "web" };
  if (arenaStakesOff()) return { ok: false, why: "stakeOff" };
  const a = b.teams[0][0];
  const c = b.teams[1][0];
  // 운영자 계정은 지갑이 저절로 차서 걸 수 없다 (잃어도 줄지 않는 포인트로 따 가지 못하게)
  const staff = await staffAccountId(now);
  if (staff && (a === staff || c === staff)) return { ok: false, why: "stakeOff", who: staff };
  const r = await getArenaStore().start({ id: b.id, a, b: c, stake: b.stake, now, day: kstDay(now) });
  return r.ok ? { ok: true } : r.who ? { ok: false, why: r.why, who: r.who } : { ok: false, why: r.why };
}

export async function arenaResult(b: ArenaResultBody, now = Date.now()): Promise<ArenaResultReply> {
  const staff = await staffAccountId(now);
  const ids = [...b.teams[0], ...b.teams[1]];
  const r = await getArenaStore().settle(b, now, kstDay(now), kstWeek(now), staff && ids.includes(staff) ? [staff] : []);
  if (r.fresh) {
    if (r.rec.esc === 1) console.warn("[arena] 걸기 판인데 맡긴 기록이 없어 포인트를 옮기지 않음", b.id, b.stake);
    if (r.rec.esc === 2) console.warn("[arena] 맡긴 기록이 이 판과 달라 손대지 않음 (30분 뒤 돌려준다)", b.id);
    // 새 칭호는 칭호 기억(몇 분)을 지워 바로 보이게
    for (const [id, p] of Object.entries(r.rec.pay)) if (p.title) forgetTitles(id);
  }
  await sweepArenaEscrows(now).catch(() => undefined);
  return { ok: true, pay: r.rec.pay };
}

const memo = globalThis as typeof globalThis & {
  __tombArenaSweep?: number;
  __tombArenaSettled?: string;
  __tombArenaHolders?: { week: string; at: number; rec: ArenaWeekSettle | null };
};
const SWEEP_EVERY_MS = 30_000;

/** 결과가 안 온 걸기(맡긴 지 30분 넘음)를 돌려준다 (이 인스턴스에서 30초에 한 번까지). 돌려준 판 수 */
export async function sweepArenaEscrows(now = Date.now(), force = false): Promise<number> {
  if (!force && now - (memo.__tombArenaSweep ?? 0) < SWEEP_EVERY_MS) return 0;
  memo.__tombArenaSweep = now;
  const store = getArenaStore();
  const before = now - ARENA_ESCROW_REFUND_MS;
  let n = 0;
  for (const e of await store.dueEscrows(before, 20)) {
    if (await store.refundEscrow(e, before, now)) {
      n++;
      console.warn("[arena] 결과가 안 온 걸기를 돌려줌", e.id, e.a, e.b, e.stake);
      notifyMe([e.a, e.b]).catch(() => null);
    }
  }
  return n;
}

// ── 화면 ──

export async function arenaMe(acct: string, now = Date.now()): Promise<ArenaMeResponse> {
  await sweepArenaEscrows(now).catch(() => undefined);
  void ensureArenaSettled(now);
  const [raw, [sum]] = await Promise.all([getArenaStore().me(acct, kstDay(now), kstWeek(now)), getAccounts().summaries([acct])]);
  const age = sum ? stakeAgeOk(sum.createdAt, now) : { ok: false };
  return {
    wins: raw.w,
    losses: raw.l,
    draws: raw.d,
    today: { played: raw.played, rewarded: raw.rewarded, left: Math.max(0, ARENA_REWARD_DAILY - raw.rewarded) },
    stake: { ok: age.ok, ...(age.ok ? {} : { why: "age" as const }), ...(age.okAt ? { okAt: age.okAt } : {}), usedToday: raw.staked, cap: ARENA_STAKE_DAILY_CAP },
    points: sum?.points ?? 0,
    week: { wins: raw.weekWins, rank: raw.weekRank === null ? null : raw.weekRank + 1 },
    nextTitle: nextWinTitle(raw.titleWins),
    titleWins: raw.titleWins,
  };
}

const RANK_TOP = 20;
export const ARENA_PRIZES = ARENA_WEEK_PRIZES.map((p) => ({ rank: p.rank, title: p.title, points: p.points }));

export async function arenaRank(acct: string | null, now = Date.now()): Promise<ArenaRankResponse> {
  await ensureArenaSettled(now);
  const store = getArenaStore();
  const week = kstWeek(now);
  const staff = await staffAccountId(now);
  const [rows, mine, last] = await Promise.all([
    store.weekTop(week, RANK_TOP + 1),
    acct ? store.me(acct, kstDay(now), week) : Promise.resolve(null),
    store.getWeekSettle(prevWeek(week)),
  ]);
  const shown = rows.filter((r) => r.accountId !== staff).slice(0, RANK_TOP);
  const sums = shown.length ? await getAccounts().summaries(shown.map((r) => r.accountId)) : [];
  const top: ArenaRankRow[] = shown.map((r, i) => ({ rank: i + 1, name: sums[i]?.name ?? NO_NAME, wins: r.wins, losses: r.losses }));
  const myIdx = acct ? shown.findIndex((r) => r.accountId === acct) : -1;
  return {
    week: weekLabel(week),
    top,
    me: mine ? { rank: myIdx >= 0 ? myIdx + 1 : mine.weekRank === null ? null : mine.weekRank + 1, wins: mine.weekWins } : null,
    last: (last?.ranks ?? []).map((w) => ({ rank: w.rank, name: w.name, wins: w.wins, losses: w.losses })),
    prizes: ARENA_PRIZES,
  };
}

// ── 주간 정리 ──

/** 운영자·정지 계정을 빼고도 3명이 남게 조금 더 읽는다 */
const EXTRA = 10;

/** 그 주 1~3위를 정하고(처음 정한 것만) 보상을 준다 (표시마다 한 번). 마감 전·첫 주 전이면 null */
export async function settleArenaWeek(week: string, now = Date.now()): Promise<ArenaWeekSettle | null> {
  if (week < ARENA_FIRST_WEEK || now < weekEndMs(week)) return null;
  const store = getArenaStore();
  let rec = await store.getWeekSettle(week);
  if (!rec) {
    if (!(await store.lock(week))) return null;
    try {
      rec = await store.getWeekSettle(week);
      if (!rec) {
        const staff = await staffAccountId(now);
        const top = (await store.weekTop(week, ARENA_WEEK_PRIZES.length + EXTRA)).filter((r) => r.wins > 0 && r.accountId !== staff);
        const banned = await Promise.all(top.map((r) => findBan(r.accountId, null).then((b) => !!b, () => false)));
        const list = top.filter((_, i) => !banned[i]).slice(0, ARENA_WEEK_PRIZES.length);
        const sums = list.length ? await getAccounts().summaries(list.map((r) => r.accountId)) : [];
        const fresh: ArenaWeekSettle = {
          week,
          at: now,
          ranks: list.map((r, i) => ({ rank: i + 1, accountId: r.accountId, name: sums[i]?.name ?? NO_NAME, wins: r.wins, losses: r.losses, points: ARENA_WEEK_PRIZES[i].points, title: ARENA_WEEK_PRIZES[i].id })),
        };
        rec = (await store.createWeekSettle(fresh)) ? fresh : await store.getWeekSettle(week);
      }
    } finally {
      await store.unlock(week);
    }
  }
  if (!rec) return null;
  const paid: string[] = [];
  for (const w of rec.ranks) {
    const got = await store.payWeek(week, w.accountId, w.points, now);
    if (got === null) continue;
    paid.push(w.accountId);
    forgetTitles(w.accountId);
    if (w.rank === 1)
      await pushVillageNotice(`${ARENA_NOTICE_ICON} 지난주 눈싸움 1위는 ${w.name}님! 「${ARENA_WEEK_PRIZES[0].title}」 (${fmt(w.wins)}승)`, now).catch((e) =>
        console.warn("[arena] 1위 알림 실패", e),
      );
  }
  if (paid.length) notifyMe(paid).catch(() => null);
  return rec;
}

/** 지난주 정리가 아직이면 한다 (끝난 주는 프로세스 안에서 기억). 오류는 삼킨다 */
export async function ensureArenaSettled(now = Date.now()): Promise<void> {
  const week = prevWeek(kstWeek(now));
  if (memo.__tombArenaSettled === week) return;
  try {
    const r = await settleArenaWeek(week, now);
    if (r || week < ARENA_FIRST_WEEK || now < weekEndMs(week)) memo.__tombArenaSettled = week;
  } catch (e) {
    console.warn("[arena] 지난주 정리 실패", e);
  }
}

/** 시험용: 프로세스 기억을 지운다 */
export function resetArenaMemo(): void {
  delete memo.__tombArenaSweep;
  delete memo.__tombArenaSettled;
  delete memo.__tombArenaHolders;
}

const HOLDERS_MS = 2 * 60_000;
const HOLDERS_EMPTY_MS = 30_000;

/** 지금 주간 칭호 주인 (칭호 id → 계정): 지난주 정리 기록 1~3위. 이번 주가 끝나면 다음 순위로 넘어간다 (잠깐 캐시) */
export async function arenaHolders(now = Date.now()): Promise<Map<string, string>> {
  const week = prevWeek(kstWeek(now));
  let c = memo.__tombArenaHolders;
  if (!c || c.week !== week || now - c.at >= (c.rec ? HOLDERS_MS : HOLDERS_EMPTY_MS)) {
    await ensureArenaSettled(now);
    c = memo.__tombArenaHolders = { week, at: now, rec: await getArenaStore().getWeekSettle(week) };
  }
  return new Map((c.rec?.ranks ?? []).map((w) => [w.title, w.accountId]));
}

// ── 관리자 ──

export async function arenaAdmin(now = Date.now()): Promise<ArenaAdminResponse> {
  const store = getArenaStore();
  const [log, recent] = await Promise.all([store.stakeLog(now - ARENA_PAIR_WINDOW_MS), store.recent(50)]);
  const by = new Map<string, { a: string; b: string; matches: number; staked: number; aWins: number; last: number }>();
  for (const s of log) {
    const k = pairKey(s.a, s.b);
    const [a, b] = k.split("|");
    const e = by.get(k) ?? { a, b, matches: 0, staked: 0, aWins: 0, last: 0 };
    e.matches++;
    e.staked += s.stake;
    const winner = s.w === 0 ? s.a : s.w === 1 ? s.b : null;
    if (winner === a) e.aWins++;
    e.last = Math.max(e.last, s.at);
    by.set(k, e);
  }
  const rows = [...by.values()].filter((e) => e.matches >= ARENA_PAIR_MIN).sort((x, y) => y.matches - x.matches || y.last - x.last).slice(0, 100);
  const ids = [...new Set(rows.flatMap((r) => [r.a, r.b]))];
  const sums = ids.length ? await getAccounts().summaries(ids) : [];
  const name = new Map(ids.map((id, i) => [id, sums[i]?.name ?? NO_NAME]));
  const pairs: ArenaAdminPair[] = rows.map((r) => ({ a: { id: r.a, name: name.get(r.a)! }, b: { id: r.b, name: name.get(r.b)! }, matches: r.matches, staked: r.staked, aWins: r.aWins, last: r.last }));
  return {
    pairs,
    recent: recent.map((m) => ({ id: m.id, mode: m.mode, stake: m.stake, at: m.at, red: m.names[0], blue: m.names[1], win: m.win, why: m.why })),
  };
}

/** 12/4 관리자: 이번 주 눈싸움 랭킹에서 뺀다 (점검 계정 — 승·패 기록·받은 포인트는 그대로) */
export async function arenaUnrank(acct: string, now = Date.now()): Promise<boolean> {
  return getArenaStore().unrank(kstWeek(now), acct);
}

/** 개발 전용: 그 계정을 가입한 지 days일 된 것으로 (포인트 걸기 3일 조건 시험) */
export async function arenaDevAge(acct: string, days: number, now = Date.now()): Promise<number> {
  const at = now - Math.max(0, days) * 86_400_000;
  await getArenaStore().devAge(acct, at);
  return at;
}
