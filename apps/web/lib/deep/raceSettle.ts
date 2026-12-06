import type { Redis } from "@upstash/redis";
import { DEEP_RACE_ITEM_IDS, isRaceAura, itemById } from "@tomb/protocol";
import { findBan, notifyMe } from "../ban";
import { env } from "../env";
import { gameWeek, prevWeek, weekEndMs } from "../gameDay";
import { lendRaceAura } from "../raceAura";
import { redisClient } from "../redisUsage";
import { getRpgStore } from "../rpg/store";
import { staffAccountId } from "../staff";
import { getAccounts, NO_NAME } from "../store";
import { kstDay } from "../store/accounts";
import { champUntil } from "../store/champ";
import type { WalletRent } from "../store/types";
import { setLiveTitleName } from "../titles";
import { pushVillageNotice } from "../weeklyChamp";
import { DEEP_RACE_IDS, DEEP_RACE_NAME, getDeepRace, type DeepRaceEntry, type DeepRaceId, type DeepRaceStore } from "./race";
import { DEEP_RACE_PAID_RANKS, DEEP_RACE_SETS, deepDepthTitleName, deepPayouts, deepSets, type DeepPay, type DeepRewardIds, type DeepRewardKey } from "./raceRewards";
import { deepGain } from "./state";

// 12/5 달물결 심해 주간 레이스 정리 (회장님 독대 lib/chairman/settle과 같은 게으른 방식 — 크론 없이 월요일 새벽 5시 뒤 처음 읽는 요청이 한다).
//  1) 그 주 레이스마다 1·2·3위를 한 번 정해 저장한다 (운영자·정지 계정 제외, 처음 정한 것만 — 다시 계산해도 바뀌지 않는다)
//  2) 지급 (표시 deep:rs:paid로 한 번만): 1~3위 포인트(지갑 전용 earn:deep)·심해 진주·인장은 바로, 1위 머리·레이스 오라 대여도 바로 (기획서 「자동 지급」 — 관리자 확인 없음)
//  3) 새 1위는 마을 확성기 줄에 한 번 알린다
//  2관왕(두 레이스 1위가 같은 사람)은 두 벌 대신 2관왕 한 벌만 · 칭호도 하나 · 알림도 한 줄 (lib/deep/raceRewards)
// 기록(순위표)은 lib/deep/race (deep:race:{dive|trench}:{주}). 이 파일은 정리 기록·지급 표시만 쓴다.
//
// Redis 키
//  - deep:rs:settle:{주}   STRING 그 주 정리 기록 JSON (SET NX — 처음 정한 것만)
//  - deep:rs:weeks         ZSET 정리한 주 → 점수 = 주 숫자 (명예의 전당 색인)
//  - deep:rs:lock:{주}     STRING 정리 잠금 (60초)
//  - deep:rs:paid          HASH 지급 표시 → 계정 (HSETNX — 같은 지급은 한 번만)

/** 처음 정리하는 주 (그 앞 주는 심해가 없었다) */
export const DEEP_FIRST_WEEK = "20261130";
/** 운영자·정지 계정을 빼고도 3명이 남게 조금 더 읽는다 */
const EXTRA = 10;
const LOCK_SEC = 60;
export const DEEP_NOTICE_ICON = "🌊";

/** 정리 때 정한 순위 줄 */
export type DeepWinner = DeepRaceEntry & { name: string; rank: number };
/** 한 주 정리 기록 (처음 정한 것만 남는다) */
export type DeepSettle = { week: string; settledAt: number; ranks: Record<DeepRaceId, DeepWinner[]>; pay: DeepPay[] };

export interface DeepSettleStore {
  getSettle(week: string): Promise<DeepSettle | null>;
  /** 처음이면 저장하고 true */
  createSettle(rec: DeepSettle): Promise<boolean>;
  /** 명예의 전당: 정리 기록을 최근 주부터 limit개 */
  hall(limit: number): Promise<DeepSettle[]>;
  lock(week: string): Promise<boolean>;
  unlock(week: string): Promise<void>;
  /** 지급 표시: 처음이면 true (원자적) */
  claim(mark: string, acct: string): Promise<boolean>;
  paid(marks: readonly string[]): Promise<(string | null)[]>;
}

export class MemoryDeepSettle implements DeepSettleStore {
  private settles = new Map<string, DeepSettle>();
  private locks = new Map<string, number>();
  private marks = new Map<string, string>();
  async getSettle(week: string) {
    const r = this.settles.get(week);
    return r ? structuredClone(r) : null;
  }
  async createSettle(rec: DeepSettle) {
    if (this.settles.has(rec.week)) return false;
    this.settles.set(rec.week, structuredClone(rec));
    return true;
  }
  async hall(limit: number) {
    return [...this.settles.values()]
      .sort((a, b) => b.week.localeCompare(a.week))
      .slice(0, Math.max(0, limit))
      .map((r) => structuredClone(r));
  }
  async lock(week: string) {
    const now = Date.now();
    if ((this.locks.get(week) ?? 0) > now) return false;
    this.locks.set(week, now + LOCK_SEC * 1000);
    return true;
  }
  async unlock(week: string) {
    this.locks.delete(week);
  }
  async claim(mark: string, acct: string) {
    if (this.marks.has(mark)) return false;
    this.marks.set(mark, acct);
    return true;
  }
  async paid(marks: readonly string[]) {
    return marks.map((m) => this.marks.get(m) ?? null);
  }
  /** 로컬 도우미: 그 주 정리·지급 표시를 지운다 (다시 정리해 보기 — app/api/dev/deep) */
  devForget(week: string): void {
    this.settles.delete(week);
    for (const k of [...this.marks.keys()]) if (k.startsWith(`${week}:`)) this.marks.delete(k);
  }
}

const rk = {
  settle: (w: string) => `deep:rs:settle:${w}`,
  weeks: "deep:rs:weeks",
  lock: (w: string) => `deep:rs:lock:${w}`,
  paid: "deep:rs:paid",
};

/** HMGET 결과를 필드 순서대로 (배열로 오든 이름 붙은 객체로 오든) */
const hmgetList = (got: unknown, fields: readonly string[]): (string | null)[] =>
  Array.isArray(got) ? fields.map((_, i) => (got[i] == null ? null : String(got[i]))) : fields.map((f) => ((got as Record<string, unknown>)?.[f] == null ? null : String((got as Record<string, unknown>)[f])));

export function settleOf(raw: unknown): DeepSettle | null {
  if (raw === null || raw === undefined || raw === "") return null;
  let v: unknown = raw;
  if (typeof raw === "string") {
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const r = v as Partial<DeepSettle> | null;
  return r && typeof r === "object" && typeof r.week === "string" && r.ranks && Array.isArray(r.ranks.dive) && Array.isArray(r.ranks.trench) ? (r as DeepSettle) : null;
}

export class RedisDeepSettle implements DeepSettleStore {
  private redis: Redis;
  private token = new Map<string, string>();
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "deepSettle");
  }
  async getSettle(week: string) {
    return settleOf(await this.redis.get<unknown>(rk.settle(week)));
  }
  async createSettle(rec: DeepSettle) {
    const ok = (await this.redis.set(rk.settle(rec.week), JSON.stringify(rec), { nx: true })) !== null;
    await this.redis.zadd(rk.weeks, { score: Number(rec.week) || 0, member: rec.week });
    return ok;
  }
  async hall(limit: number) {
    if (limit <= 0) return [];
    const weeks = ((await this.redis.zrange<unknown[]>(rk.weeks, 0, limit - 1, { rev: true })) ?? []).map(String);
    if (!weeks.length) return [];
    const raws = await this.redis.mget<unknown[]>(...weeks.map(rk.settle));
    const list = Array.isArray(raws) ? raws : [];
    return weeks.flatMap((_, i) => {
      const r = settleOf(list[i]);
      return r ? [r] : [];
    });
  }
  async lock(week: string) {
    const t = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const ok = (await this.redis.set(rk.lock(week), t, { nx: true, ex: LOCK_SEC })) !== null;
    if (ok) this.token.set(week, t);
    return ok;
  }
  async unlock(week: string) {
    const t = this.token.get(week);
    this.token.delete(week);
    if (t) await this.redis.eval<string[], number>("if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", [rk.lock(week)], [t]);
  }
  async claim(mark: string, acct: string) {
    return Number(await this.redis.hsetnx(rk.paid, mark, acct)) === 1;
  }
  async paid(marks: readonly string[]) {
    if (!marks.length) return [];
    return hmgetList(await this.redis.hmget(rk.paid, ...marks), marks);
  }
}

const gs = globalThis as typeof globalThis & { __tombDeepSettle?: DeepSettleStore };
export function getDeepSettle(): DeepSettleStore {
  const cur = gs.__tombDeepSettle;
  const conn = env.redis();
  if (conn) return cur instanceof RedisDeepSettle ? cur : (gs.__tombDeepSettle = new RedisDeepSettle(conn));
  if (env.isProd()) throw new Error("[deepSettle] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryDeepSettle) return cur;
  return (gs.__tombDeepSettle = cur && "settles" in cur ? Object.assign(new MemoryDeepSettle(), cur) : new MemoryDeepSettle());
}

/** 지급 표시 */
export const deepMark = {
  pay: (week: string, acct: string) => `${week}:${acct}:pay`,
  rent: (week: string, key: DeepRewardKey) => `${week}:${key}:rent`,
};

const fmt = (n: number) => Math.floor(n).toLocaleString("ko-KR");
/** 레이스 기록 글 (깊이 1,240m · 피해 18,402,115 · 12/6 결재권자 처치 판은 처치 1:12 — 처치한 사람이 늘 위라 이것이 순위 기준) */
export const deepScoreText = (race: DeepRaceId, v: number, killMs?: number) => {
  if (race === "dive") return `깊이 ${fmt(v)}m`;
  if (killMs === undefined) return `피해 ${fmt(v)}`;
  const sec = Math.round(killMs / 1000);
  return `처치 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/** 그 주 레이스별 상위 3명 (운영자·정지 제외, 기록 > 0) */
async function computeRanks(race: DeepRaceStore, week: string): Promise<Record<DeepRaceId, DeepWinner[]>> {
  const staffId = await staffAccountId();
  const out = {} as Record<DeepRaceId, DeepWinner[]>;
  for (const r of DEEP_RACE_IDS) {
    const top = (await race.top(r, week, DEEP_RACE_PAID_RANKS + EXTRA)).filter((e) => e.score > 0 && e.accountId !== staffId);
    const banned = await Promise.all(top.map(async (e) => !!(await findBan(e.accountId, null).catch(() => null))));
    const list = top.filter((_, i) => !banned[i]).slice(0, DEEP_RACE_PAID_RANKS);
    const sums = list.length ? await getAccounts().summaries(list.map((e) => e.accountId)) : [];
    out[r] = list.map((e, i) => ({ ...e, name: sums[i]?.name ?? NO_NAME, rank: i + 1 }));
  }
  return out;
}

/** 그 기록의 지급 표시 전부 (다 찍혔으면 정리 끝) */
function marksOf(rec: DeepSettle): string[] {
  return [...rec.pay.map((p) => deepMark.pay(rec.week, p.accountId)), ...deepSets(rec.ranks).map((s) => deepMark.rent(rec.week, s.key))];
}

export type DeepSettleResult = { rec: DeepSettle | null; done: boolean; busy?: true; fresh: DeepRewardKey[] };

/** 그 주 정리·지급 (여러 번 불러도 한 번만 준다). 마감 전·DEEP_FIRST_WEEK 전이면 아무것도 안 한다. fresh = 이번 호출에서 처음 1위 한 벌을 준 것 */
export async function settleDeep(week: string, now = Date.now(), opts: { minWeek?: string; store?: DeepSettleStore; race?: DeepRaceStore } = {}): Promise<DeepSettleResult> {
  if (week < (opts.minWeek ?? DEEP_FIRST_WEEK) || now < weekEndMs(week)) return { rec: null, done: true, fresh: [] };
  const store = opts.store ?? getDeepSettle();
  const existing = await store.getSettle(week);
  if (existing && (await store.paid(marksOf(existing))).every(Boolean)) return { rec: existing, done: true, fresh: [] };
  if (!(await store.lock(week))) return { rec: existing, done: false, busy: true, fresh: [] };
  try {
    let rec = existing;
    if (!rec) {
      const ranks = await computeRanks(opts.race ?? getDeepRace(), week);
      const pay = deepPayouts({ dive: ranks.dive.map((w) => w.accountId), trench: ranks.trench.map((w) => w.accountId) });
      const fresh: DeepSettle = { week, settledAt: now, ranks, pay };
      rec = (await store.createSettle(fresh)) ? fresh : await store.getSettle(week);
    }
    if (!rec) return { rec: null, done: false, fresh: [] };
    primeHolders(rec, now);
    const fresh = await payout(store, rec, now);
    return { rec, done: true, fresh };
  } finally {
    await store.unlock(week);
  }
}

/** 지급 (표시마다 한 번). 처음 한 벌을 준 것 */
async function payout(store: DeepSettleStore, rec: DeepSettle, now: number): Promise<DeepRewardKey[]> {
  const accounts = getAccounts();
  const week = rec.week;
  for (const p of rec.pay) {
    if (!(await store.claim(deepMark.pay(week, p.accountId), p.accountId))) continue;
    if (p.points > 0) await accounts.walletGrant(p.accountId, p.points, "earn:deep", now).catch((e) => console.warn("[deepRace] 포인트 지급 실패", p.accountId.slice(0, 6), e));
    if (p.pearls > 0 || p.seals > 0)
      await getRpgStore()
        .update(p.accountId, (s) => ({ state: { ...s, dp: deepGain(s.dp, p.pearls, p.seals) }, result: null }))
        .catch((e) => console.warn("[deepRace] 진주·인장 지급 실패", p.accountId.slice(0, 6), e));
  }
  const fresh: DeepRewardKey[] = [];
  for (const set of deepSets(rec.ranks)) {
    if (!(await store.claim(deepMark.rent(week, set.key), set.accountId))) continue;
    await lendSet(set.accountId, set.ids, champUntil(week), now);
    fresh.push(set.key);
    const d = rec.ranks.dive[0];
    const t = rec.ranks.trench[0];
    const text =
      set.key === "duo"
        ? `${DEEP_NOTICE_ICON} 지난주 심해 레이스 2관왕은 ${d!.name}님! 「${DEEP_RACE_SETS.duo.titleName}」 (${deepScoreText("dive", d!.score)}, ${deepScoreText("trench", t!.score, t!.killMs)})`
        : `${DEEP_NOTICE_ICON} 지난주 ${DEEP_RACE_NAME[set.key]} 1위는 ${rec.ranks[set.key][0]!.name}님! 「${titleNameOf(set.key, rec)}」 (${deepScoreText(set.key, rec.ranks[set.key][0]!.score, rec.ranks[set.key][0]!.killMs)})`;
    await pushVillageNotice(text, now).catch((e) => console.warn("[deepRace] 1위 알림 실패", e));
  }
  if (fresh.length) await notifyMe([...new Set(deepSets(rec.ranks).filter((s) => fresh.includes(s.key)).map((s) => s.accountId))]).catch(() => null);
  return fresh;
}

/** 그 주 그 한 벌의 칭호 이름 (깊이 1위는 그 주 기록이 들어간다) */
export function titleNameOf(key: DeepRewardKey, rec: Pick<DeepSettle, "ranks">): string {
  return key === "dive" ? deepDepthTitleName(rec.ranks.dive[0]?.score) : DEEP_RACE_SETS[key].titleName;
}

/**
 * 1위 한 벌 빌려 주기 (until까지). 회장님 독대 lendSet과 같다: 한 사람은 한 벌만 — 그 계정의 다른 심해 레이스 머리는 거두고,
 * 그걸 입고 있던 칸은 새 머리로 갈아입힌다. 오라는 레이스 오라 칸 (lib/raceAura — 같은 레이스 오라만 거두고, 칸이 비어 있으면 처음 받을 때 바로 낀다)
 */
async function lendSet(acct: string, ids: DeepRewardIds, until: number, now: number): Promise<void> {
  const accounts = getAccounts();
  const others = DEEP_RACE_ITEM_IDS.filter((x) => x !== ids.hat && !isRaceAura(x));
  const worn = new Set(
    (await accounts.get(acct, kstDay(now), now).catch(() => null))?.equipped.filter((e) => others.includes(e.itemId)).map((e) => itemById(e.itemId)?.slot) ?? [],
  );
  await accounts.revokeChamp(acct, others);
  const rent: WalletRent[] = [{ itemId: ids.hat, slot: itemById(ids.hat)?.slot ?? "head", until }];
  await accounts.walletGrant(acct, 0, "earn:deep", now, rent);
  for (const r of rent) if (worn.has(r.slot)) await accounts.wear(acct, r.itemId, r.slot, now).catch(() => false);
  await lendRaceAura(acct, "deep", ids.aura, until, now);
}

// ── 게으른 정리 · 지난주 1위 칭호 ──

const memo = globalThis as typeof globalThis & { __tombDeepSettled?: string; __tombDeepHolders?: { week: string; at: number; rec: DeepSettle | null } };

/** 지난주 정리가 아직이면 한다 (랭킹·칭호 요청 앞에서). 끝난 주는 프로세스 안에서 기억한다. 오류는 삼킨다 */
export async function ensureDeepSettled(now = Date.now()): Promise<void> {
  const week = prevWeek(gameWeek(now));
  if (memo.__tombDeepSettled === week) return;
  try {
    const r = await settleDeep(week, now);
    if (r.done && !r.busy) memo.__tombDeepSettled = week;
  } catch (e) {
    console.warn("[deepRace] 지난주 정리 실패", e);
  }
}

/** 시험·로컬 도우미: 프로세스 기억을 지운다 */
export function resetDeepSettleMemo(): void {
  delete memo.__tombDeepSettled;
  delete memo.__tombDeepHolders;
}

const HOLDERS_MS = 2 * 60_000;
const HOLDERS_EMPTY_MS = 30_000;

/** 깊이 1위 칭호 이름에 그 주 기록을 넣는다 (칭호 정의는 모든 화면이 같이 쓴다 — lib/titles setLiveTitleName) */
function nameDepthTitle(rec: DeepSettle | null): void {
  setLiveTitleName(DEEP_RACE_SETS.dive.title, rec?.ranks.dive[0] ? deepDepthTitleName(rec.ranks.dive[0].score) : null);
}

function primeHolders(rec: DeepSettle, now: number): void {
  if (rec.week === prevWeek(gameWeek(now))) {
    memo.__tombDeepHolders = { week: rec.week, at: now, rec };
    nameDepthTitle(rec);
  }
}

/** 지난주 정리 기록 (잠깐 캐시 — 칭호 주인·깊이 칭호 이름) */
export async function lastDeepSettle(now = Date.now()): Promise<DeepSettle | null> {
  const week = prevWeek(gameWeek(now));
  let c = memo.__tombDeepHolders;
  if (!c || c.week !== week || now - c.at >= (c.rec ? HOLDERS_MS : HOLDERS_EMPTY_MS)) {
    await ensureDeepSettled(now);
    c = memo.__tombDeepHolders = { week, at: now, rec: await getDeepSettle().getSettle(week) };
    nameDepthTitle(c.rec);
  }
  return c.rec;
}

/** 지금 1위 칭호 주인 (칭호 id → 계정): 지난주 정리 기록의 레이스별 1위 (2관왕이면 2관왕 칭호 하나). 다음 정리 때 다음 1위로 넘어간다 */
export async function deepHolders(now = Date.now()): Promise<Map<string, string>> {
  const rec = await lastDeepSettle(now);
  const out = new Map<string, string>();
  if (rec) for (const set of deepSets(rec.ranks)) out.set(set.ids.title, set.accountId);
  return out;
}

/** 지난주 깊이 1위 기록 (칭호 「지난주 심해 ○○m」 — 화면이 이름을 채운다). 없으면 null */
export async function lastDepthRecord(now = Date.now()): Promise<number | null> {
  return (await lastDeepSettle(now))?.ranks.dive[0]?.score ?? null;
}
