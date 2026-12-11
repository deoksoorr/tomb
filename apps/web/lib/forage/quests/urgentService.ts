import { itemById } from "@tomb/protocol";
import { env } from "../../env";
import { addDays, gameDay } from "../../gameDay";
import { HttpError } from "../../http";
import { fetchLobbyServer } from "../../joinToken";
import { isSuperHunter, testServerEnv } from "../../rpg/superHunter";
import { getAccounts, NO_NAME } from "../../store";
import type { MemoryAccounts } from "../../store/accounts-memory";
import { loadMe } from "../../store/accounts";
import { getTitleStats, type MemoryTitleStats } from "../../store/titleStats";
import { forgetTitles } from "../../titlesServer";
import { pushVillageNotice } from "../../weeklyChamp";
import { bagMaxOf, dexCatOf, dexRewardOf, speciesById } from "../catalog";
import type { NodeUrgent } from "../rules";
import { getForageStore, type MemoryForageStore } from "../store";
import { STAMP_CAP } from "./catalog";
import { cosmeticsOfTier } from "../../rpg/setGearRoll";
import { kstDay } from "../../store/accounts";
import { questStore } from "./service";
import type { MemoryQuestStore } from "./store";
import {
  DYE_PICK,
  DYE_SPECIAL,
  FEST_MS,
  hasReward,
  openBox,
  URGENT_POCKET,
  rankScore,
  URGENT_CLAIM_MS,
  URGENT_DEF,
  URGENT_KINDS,
  URGENT_LAST_MS,
  URGENT_MS,
  URGENT_PICK_MAX,
  URGENT_REF_ONLINE,
  URGENT_SHOW_MS,
  URGENT_TITLE_MS,
  urgentAnnounce,
  urgentCap,
  urgentCapError,
  urgentEndAt,
  urgentEndNotice,
  urgentGoal,
  urgentLastAcct,
  urgentMax,
  urgentPct,
  urgentCosRoll,
  urgentLucky,
  urgentKingShare,
  urgentMinGive,
  urgentReward,
  URGENT_RULE,
  urgentSchedule,
  urgentStage,
  type UrgentKind,
  type UrgentSlot,
} from "./urgent";
import { getUrgentStore, URGENT_RESULTS_KEEP, type ClaimPlan, type PocketDex, type UrgentMemDeps, type UrgentState, type UrgentStore, type UrgentTest, type UrgentTop } from "./urgentStore";
import type {
  AdminUrgentResult,
  AdminUrgentResultsResponse,
  UrgentClaimed,
  UrgentClaimResponse,
  UrgentDeliverResponse,
  UrgentMeResponse,
  UrgentMineRow,
  UrgentOpenResponse,
  UrgentPublic,
  UrgentResult,
  UrgentResultRow,
} from "./urgentTypes";

// 11/15: 긴급 의뢰 서버 로직 (라우트는 세션 확인·입력 검증만).
//  - 상태 보기(/api/forage/urgent): 의뢰가 없을 때는 저장소를 읽지 않는다 (시각은 시드). 있을 때 명령 2~3개, 누구에게나 같아 CDN이 몇 초 캐시한다
//  - 납품: Lua 1번 (가방 빼기 + 막대 + 순위). 목표·이름은 이 인스턴스가 기억해 다시 읽지 않는다
//  - 받기: 읽기(상태·1등·내 수) + Lua 1번 (받은 표시 HSETNX가 먼저 — 두 번 받을 수 없다)
//  - 낚시·채집 축제 확인: 축제가 있을 수 있는 때(의뢰 시작 ~ 끝 + 1시간)에만, 인스턴스마다 30초에 한 번 읽는다

/** 상자 물고기 칸이 가득이면 대신 주는 도장 */
const FISH_FALLBACK_STAMPS = 3;

function memDeps(): UrgentMemDeps {
  const forage = () => getForageStore() as MemoryForageStore;
  const accts = () => getAccounts() as MemoryAccounts;
  return {
    takeBag: (a, items) => forage().takeSpeciesNow(a, items),
    bagHas: (a, id) => forage().bagNow(a, id),
    bagTotal: (a) => forage().bagTotalNow(a),
    giveBag: (a, id, n) => forage().giveNow(a, id, n),
    hasAccount: (a) => accts().questHas(a),
    giveInv: (a, id) => accts().questGive(a, id, false),
    takeInv: (a, id) => accts().styleTake(a, id),
    addStamps: (a, n, cap) => (questStore() as MemoryQuestStore).addStampsNow(a, n, cap),
    grantTimed: (a, id, slot, until) => void accts().staffGrant(a, [{ itemId: id, slot }], until),
    setTitleUntil: (a, f, until) => (getTitleStats() as MemoryTitleStats).setUntil(a, f, until),
    dexAdd: (a, d, onlyNew) => forage().dexNow(a, d.id, d.day, d.size, onlyNew),
  };
}

export const urgentStore = (): UrgentStore => getUrgentStore(memDeps);

const g = globalThis as typeof globalThis & {
  __tombUrgentMemo?: {
    sched: Map<string, UrgentSlot[]>;
    /** 11/16 목표 + 한 사람 상한 (예전 goal 지도와 모양이 달라 이름을 바꿨다 — 개발 서버 HMR에 남은 옛 기억과 섞이지 않게) */
    goals?: Map<string, Goal>;
    names: Map<string, { name: string; at: number }>;
    fest: Map<string, { at: number; fest: number }>;
    test: { at: number; t: UrgentTest | null } | null;
  };
};
const memo = () => (g.__tombUrgentMemo ??= { sched: new Map(), goals: new Map(), names: new Map(), fest: new Map(), test: null });
/** 11/16 목표와 한 사람 상한 (cap 0 = 상한 없음 — 그 전 의뢰). 12/9 rv = 보상 규칙 버전 (1 = 순위 · 2 = 낸 비율 — 그 전 의뢰는 1) */
type Goal = { goal: number; cap: number; rv: number };

/** 그날 일정 (인스턴스 기억) */
/**
 * 11/15 긴급 의뢰를 여는 서버인가: 테스트 서버는 늘, 운영은 URGENT_ENABLED=1일 때만 (운영 배포를 긴급 의뢰 없이 먼저 올리려고).
 * 11/29 Vercel 미리보기는 TEST_SERVER=1이 없으면 운영처럼 URGENT_ENABLED를 따른다 (rpg/superHunter testServerEnv).
 * 꺼져 있으면 일정이 비어 의뢰·축제·납품·보상이 모두 없고, 화면의 [긴급] 칸·위쪽 막대도 뜨지 않는다
 */
export function urgentEnabled(): boolean {
  return testServerEnv() || process.env.URGENT_ENABLED?.trim() === "1";
}

function scheduleOf(day: string): UrgentSlot[] {
  if (!urgentEnabled()) return [];
  const m = memo().sched;
  let s = m.get(day);
  if (!s) {
    s = urgentSchedule(day, env.sessionSecret());
    if (m.size > 20) m.delete(m.keys().next().value!);
    m.set(day, s);
  }
  return s;
}

/** 시험 의뢰 (테스트 서버에서만 읽는다 — 운영 서버는 저장소를 보지 않는다). 인스턴스마다 3초 기억 */
async function testEvent(now: number): Promise<UrgentTest | null> {
  if (!testServerEnv()) return null;
  const c = memo().test;
  if (c && now - c.at < 3_000) return c.t;
  const t = await urgentStore().testGet();
  memo().test = { at: now, t };
  return t;
}

/** now 무렵의 의뢰 (back일 전 ~ 오늘 + 시험, 기본 그저께부터), 시작 순 */
async function eventsAround(now: number, back = 2): Promise<UrgentSlot[]> {
  const day = gameDay(now);
  const list: UrgentSlot[] = [];
  for (let k = back; k >= 0; k--) list.push(...scheduleOf(addDays(day, -k)));
  const t = await testEvent(now);
  if (t) list.push(t);
  return list.sort((a, b) => a.start - b.start);
}

async function eventById(id: string, now: number): Promise<UrgentSlot | null> {
  const m = /^(\d{8})-(\d)$/.exec(id);
  if (m) return scheduleOf(m[1]).find((e) => e.id === id) ?? null;
  const t = await testEvent(now);
  return t && t.id === id ? t : null;
}

/** 다음 시작까지 (초, 오늘·내일 일정에서) */
function secondsToNext(now: number): number {
  const day = gameDay(now);
  const next = [...scheduleOf(day), ...scheduleOf(addDays(day, 1))].find((e) => e.start > now);
  return next ? Math.ceil((next.start - now) / 1000) : 3600;
}

/**
 * 목표·한 사람 상한 (처음 정한 값 — 그때 접속자 수로). 인스턴스 기억 → 저장소 → 없으면 지금 접속자 수로 정해 남긴다 (로비를 못 물으면 20명으로).
 * 11/16 목표만 있고 상한이 없는 저장 값은 그 전 코드가 정한 의뢰 → 상한 0 (예전 규칙 그대로: 상한 없음 · 1등만 배달왕 · 목표 그대로)
 */
async function goalOf(ev: UrgentSlot, stored?: { goal: number; cap: number; rv: number }): Promise<Goal> {
  const m = (memo().goals ??= new Map());
  // 12/9 rv가 없는 인스턴스 기억(개발 서버 HMR에 남은 옛 값)은 저장소를 다시 본다
  const mem = m.get(ev.id);
  const hit = (mem && mem.rv ? mem : undefined) ?? (stored && stored.goal > 0 ? { goal: stored.goal, cap: stored.cap, rv: stored.rv } : undefined);
  if (hit) {
    m.set(ev.id, hit);
    return hit;
  }
  const online = (await fetchLobbyServer(1500).catch(() => null))?.total ?? URGENT_REF_ONLINE;
  const goal = urgentGoal(ev.kind, online);
  // 12/9 새로 여는 의뢰는 지금 보상 규칙 (이미 목표가 있으면 저장된 규칙 버전 그대로 돌아온다)
  const got = await urgentStore().setGoal(ev.id, goal, urgentCap(goal, online), URGENT_RULE);
  if (m.size > 50) m.delete(m.keys().next().value!);
  m.set(ev.id, got);
  return got;
}

/** 이름 (순위 표시용, 인스턴스마다 10분 기억) */
async function nameOf(acct: string, now: number): Promise<string> {
  const m = memo().names;
  const hit = m.get(acct);
  if (hit && now - hit.at < 600_000) return hit.name;
  const name = (await getAccounts().appearance(acct, now)).name ?? NO_NAME;
  if (m.size > 2000) m.clear();
  m.set(acct, { name, at: now });
  return name;
}

/** 확성기 공지 id (의뢰·공지마다 정해 둔다 — 끝 공지가 시작 공지를 바꿔 끼울 수 있게) */
export const urgentNoticeId = (evId: string, field: "a0" | "a1" | "a2") => `urg-${evId}-${field}`;

/** 마을 확성기 줄 (모든 채널, 접속 중인 화면에는 바로). 끝 공지(a1)는 시작 공지(a0)를 바꿔 끼운다 — 끝난 뒤 "(20분)"이 남지 않게. 실패해도 의뢰는 그대로 */
async function notice(ev: UrgentSlot, field: "a0" | "a1" | "a2", text: string, now: number): Promise<void> {
  try {
    if (await urgentStore().mark(ev.id, field))
      await pushVillageNotice(text, now, { id: urgentNoticeId(ev.id, field), ...(field === "a1" ? { replaces: urgentNoticeId(ev.id, "a0") } : {}) });
  } catch (e) {
    console.warn("[urgent] 확성기 실패", e);
  }
}

export type UrgentPublicResult = { body: UrgentPublic; cacheSec: number };

/**
 * 「아슬아슬 마감」 계정 (게시판 표시용). 12/9 새 규칙(rv 2)은 목표의 5% 이상 낸 사람만 — 막타를 친 사람이 그보다 적게 냈으면 없음
 * (그 사람 수는 앞 3명에 있으면 거기서, 아니면 명령 2개)
 */
async function lastOf(id: string, st: UrgentState, goal: number, rv: number, top: readonly UrgentTop[]): Promise<string | null> {
  const acct = urgentLastAcct(st);
  if (!acct || rv < 2) return acct;
  const n = top.find((t) => t.acct === acct)?.n ?? (await urgentStore().mine([id], acct))[0]?.n ?? 0;
  return n >= urgentMinGive(goal) ? acct : null;
}

/**
 * 서버 전체 상태 (위쪽 막대·게시판). 진행 중이거나 끝난 지 URGENT_SHOW_MS 안의 의뢰만 저장소를 읽는다.
 * 처음 본 요청이 시작·축제·끝 확성기를 한 번씩 남긴다. cacheSec = CDN 캐시 (진행 중 5초, 없으면 다음 시작까지 최대 10초)
 */
export async function urgentPublic(now = Date.now()): Promise<UrgentPublicResult> {
  const evs = await eventsAround(now);
  const ev = [...evs].reverse().find((e) => e.start <= now && now < e.end + URGENT_SHOW_MS) ?? null;
  // 없을 때도 CDN 캐시는 짧게 (10초): 시험 의뢰·막 시작한 의뢰를 다른 창이 빨리 보게 (저장소는 읽지 않는다 — 비용은 CDN 물음뿐)
  if (!ev) return { body: { at: now, ev: null }, cacheSec: Math.max(1, Math.min(10, secondsToNext(now) - 1)) };
  const store = urgentStore();
  const [st, top] = await Promise.all([store.state(ev.id), store.top(ev.id, 3)]);
  const { goal, cap, rv } = await goalOf(ev, st);
  // 11/16 상한까지 다 낸 사람 수 (공동 배달왕) — 1등이 상한에 닿았을 때만 센다 (명령 1개, 아니면 0명이 확실하다)
  const kings = cap > 0 && (top[0]?.n ?? 0) >= cap ? await store.capped(ev.id, cap) : 0;
  // 11/15 150%에 닿았으면 그 시각에 끝난 것으로 (배포 전에 닿은 진행 중 의뢰도 저장된 fest로 바로 끝난다)
  const end = urgentEndAt(ev.end, st.fest);
  const early = end < ev.end;
  const live = now < end;
  const festUntil = st.fest > 0 && now < st.fest + FEST_MS ? st.fest + FEST_MS : 0;
  const lastAcct = await lastOf(ev.id, st, goal, rv, top);
  const lastName = lastAcct ? (top.find((t) => t.acct === lastAcct)?.name ?? (await nameOf(lastAcct, now).catch(() => null))) : null;
  const body: UrgentPublic = {
    at: now,
    ev: { id: ev.id, kind: ev.kind, goal, n: st.n, start: ev.start, end, festUntil, goalAt: st.at100, top: top.map((t) => ({ name: t.name || NO_NAME, n: t.n })), lastName, ...(rv >= 2 ? { rv } : {}), ...(early ? { early } : {}), ...(lastAcct && !st.last ? { lastFest: true } : {}), ...(cap > 0 ? { cap, kings } : {}) },
  };
  // 확성기: 시작 · 150%(축제) · 끝 — 각각 한 번
  if (live && !st.a0) await notice(ev, "a0", `📢 ${urgentAnnounce(ev.kind, goal)} (${Math.ceil((end - now) / 60_000)}분)`, now);
  if (st.fest > 0 && !st.a2) await notice(ev, "a2", `🎆 긴급 의뢰 150% 달성! 불꽃축제가 열렸어요`, now);
  if (!live && !st.a1) await notice(ev, "a1", urgentEndNotice(ev.kind, goal, st.n, early, rv), now);
  // 11/22 끝나면 관리자 결과 기록을 한 번 남긴다 (처음 본 요청 — 저장소가 rs 표시로 한 번만 받는다)
  if (!live && !st.rs) await recordUrgentResult(ev, st, goal, cap, rv, now);
  return { body, cacheSec: live ? 5 : 15 };
}

/** 고른 것이 그 의뢰에 맞는지 (맞으면 null) */
function pickError(kind: UrgentKind, items: Record<string, number>): string | null {
  const rows = Object.entries(items).filter(([, n]) => n > 0);
  if (!rows.length) return "낼 것을 골라 주세요.";
  const cat = URGENT_DEF[kind].cat;
  if (rows.some(([id]) => {
    const s = speciesById(id);
    return !s || s.junk || s.cat !== cat;
  }))
    return "이번 긴급 의뢰에 맞지 않는 것이 섞여 있어요.";
  if (rows.reduce((a, [, n]) => a + n, 0) > URGENT_PICK_MAX) return `한 번에 ${URGENT_PICK_MAX}개까지 낼 수 있어요.`;
  return null;
}

/** 납품: 제한 시간 안(서버 시각)에만. 가방에서 빼고 막대·순위 (Lua 1번) */
export async function deliverUrgent(acct: string, id: string, pick: Record<string, number>, now = Date.now()): Promise<UrgentDeliverResponse> {
  const ev = await eventById(id, now);
  if (!ev) throw new HttpError(404, "NOT_FOUND", "그런 긴급 의뢰는 없어요.");
  if (now < ev.start) throw new HttpError(409, "URGENT_NOT_YET", "아직 시작하지 않은 의뢰예요.");
  if (now >= ev.end) throw new HttpError(409, "URGENT_OVER", "제한 시간이 끝났어요. 이제는 낼 수 없어요.");
  const items = Object.fromEntries(Object.entries(pick).filter(([, n]) => n > 0));
  const bad = pickError(ev.kind, items);
  if (bad) throw new HttpError(400, "URGENT_PICK", bad);
  const [{ goal, cap }, name] = await Promise.all([goalOf(ev), nameOf(acct, now)]);
  const r = await urgentStore().deliver(ev.id, acct, name, items, { goal, cap, end: ev.end, now, frac: rankScore(0, now, ev.end), lastFrom: ev.end - URGENT_LAST_MS });
  // 11/15 이미 150%를 채워 끝난 의뢰 (Lua가 원자적으로 막는다 — 가방은 그대로)
  if (r.status === "done") throw new HttpError(409, "URGENT_DONE", "이미 목표를 다 채웠어요. 게시판에서 보상을 받아 가세요.");
  // 11/16 한 사람 상한을 넘는다 (Lua가 원자적으로 막는다 — 가방은 그대로)
  if (r.status === "cap") throw new HttpError(409, "URGENT_CAP", urgentCapError(ev.kind, cap, r.left));
  if (r.status !== "ok") throw new HttpError(409, "BAG_CHANGED", "가방에 그만큼 없어요. 다시 골라 주세요.");
  // 이 인스턴스의 축제 기억을 바로 고친다 (150%에 닿았으면)
  if (r.fest > 0) memo().fest.set(ev.id, { at: now, fest: r.fest });
  // 12/6 150%까지 남은 만큼만 받았으면 넘친 수 (화면이 「남은 만큼만 받았어요」)
  const asked = Object.values(items).reduce((a, n) => a + n, 0);
  const took = Object.values(r.used).reduce((a, n) => a + n, 0);
  return { n: r.n, goal, mine: r.mine, ...(cap > 0 ? { cap } : {}), max: urgentMax(goal), ...(asked > took ? { cut: asked - took } : {}), festUntil: r.fest > 0 ? r.fest + FEST_MS : 0, used: r.used };
}

const parseClaimed = (raw: string | null): UrgentClaimed | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UrgentClaimed;
  } catch {
    return null;
  }
};

/** 11/19 행운의 배달부 (끝난 의뢰는 낸 사람이 바뀌지 않으니 인스턴스 메모리에 기억) */
const LUCKY_LOOK = 2000;
const gl = globalThis as typeof globalThis & { __tombUrgLucky?: Map<string, string | null> };
/**
 * 낸 사람 전체(많이 낸 순)로 행운의 배달부 — 배달왕은 꾸미기가 겹치는 150% 판에서만 뺀다 (11/22 100%~149% 배달왕은 칭호만이라 그대로 후보).
 * 12/9 새 규칙(rv 2): 목표의 5% 이상 낸 사람만 후보, 빼는 배달왕도 전체의 30% 이상 낸 1등일 때만 (아니면 배달왕이 없다)
 */
function luckyFrom(id: string, all: readonly UrgentTop[], n: number, goal: number, rv: number): string | null {
  const stage = urgentStage(n, goal);
  if (stage < 100) return null;
  const given = all.filter((r) => r.n > 0);
  if (rv < 2) return urgentLucky(id, given.map((r) => r.acct), stage >= 150 ? (all[0]?.acct ?? null) : null);
  const top = given[0];
  const king = stage >= 150 && top && urgentKingShare(top.n, n) ? top.acct : null;
  const min = urgentMinGive(goal);
  return urgentLucky(id, given.filter((r) => r.n >= min).map((r) => r.acct), king);
}
async function luckyOf(id: string, store: UrgentStore, n: number, goal: number, rv: number): Promise<string | null> {
  if (urgentStage(n, goal) < 100) return null;
  const memo = (gl.__tombUrgLucky ??= new Map());
  if (memo.has(id)) return memo.get(id) ?? null;
  const lucky = luckyFrom(id, await store.top(id, LUCKY_LOOK), n, goal, rv);
  if (memo.size > 200) memo.clear();
  memo.set(id, lucky);
  return lucky;
}

/** 11/22 순위 보상을 보는 앞 사람 수 (1·2·3등) */
const RANK_LOOK = 3;

/** 11/19 무작위 꾸미기 등급별 후보 (상점 캐릭터 꾸미기 — 야근 빌딩 상자와 같은 목록) */
const COS_TIERS = [0, 1, 2, 3].map((t) => cosmeticsOfTier(t as 0 | 1 | 2 | 3).map((i) => i.id));
/** 영구로 이미 가진 꾸미기 (입었거나 벗어 둔 것 중 1년 넘게 남은 것) — 무작위 꾸미기에서 뺀다 */
async function permOwned(acct: string, now: number): Promise<Set<string>> {
  const a = await getAccounts().get(acct, kstDay(now), now);
  const far = now + 365 * 86_400_000;
  return new Set([...a.equipped, ...a.stash].filter((e) => e.until > far).map((e) => e.itemId));
}

/** 나와 관련된 긴급 의뢰: 지금 것 + 끝난 지 URGENT_CLAIM_MS 안의 것 중 내가 낸 것 */
export async function urgentMine(acct: string, now = Date.now()): Promise<UrgentMeResponse> {
  // 11/26 받기 기한(끝나고 3일)이 3일 뒤 새벽 5시(게임 날짜)를 넘기므로 그끄저께 일정까지 본다 — 기한이 지나는 순간에 빠진다
  const evs = (await eventsAround(now, 3)).filter((e) => e.start <= now && now < e.end + URGENT_CLAIM_MS);
  const store = urgentStore();
  const [mine, sup] = await Promise.all([store.mine(evs.map((e) => e.id), acct), isSuperHunter(acct).catch(() => false)]);
  const rows: UrgentMineRow[] = [];
  for (const [i, ev] of evs.entries()) {
    const m = mine[i];
    // 끝난 것이 확실하고 내가 안 냈으면 저장소를 읽지 않는다 (진행 중으로 보이는 것은 150% 일찍 끝남을 확인해야 해서 읽는다)
    if (now >= ev.end && m.n <= 0) continue;
    const st = await store.state(ev.id);
    const end = urgentEndAt(ev.end, st.fest);
    const done = now >= end;
    // 지금 진행 중인 것은 늘, 끝난 것은 내가 낸 것만
    if (done && m.n <= 0) continue;
    const top = done && !m.got ? await store.top(ev.id, RANK_LOOK) : [];
    const { goal, cap, rv } = await goalOf(ev, st);
    const claimed = parseClaimed(m.got);
    const lucky = done && !claimed ? await luckyOf(ev.id, store, st.n, goal, rv) : null;
    const r = done && !claimed ? urgentReward({ id: ev.id, acct, n: st.n, goal, cap, mine: m.n, top: top[0]?.acct ?? null, ranks: top.map((t) => t.acct), last: urgentLastAcct(st), lucky, rv }) : null;
    rows.push({
      id: ev.id,
      kind: ev.kind,
      start: ev.start,
      end,
      goal,
      n: st.n,
      mine: m.n,
      ...(cap > 0 ? { cap, left: Math.max(0, cap - m.n) } : {}),
      done,
      reward: hasReward(r) ? { ...r, box: !!r.box } : null,
      claimed,
    });
  }
  return { rows: rows.reverse(), sup };
}

/** 보상 받기 (끝난 뒤, 의뢰·계정마다 한 번) */
export async function claimUrgent(acct: string, id: string, now = Date.now()): Promise<UrgentClaimResponse> {
  const ev = await eventById(id, now);
  if (!ev) throw new HttpError(404, "NOT_FOUND", "그런 긴급 의뢰는 없어요.");
  if (now >= ev.end + URGENT_CLAIM_MS) throw new HttpError(409, "URGENT_EXPIRED", "보상을 받을 수 있는 기간이 지났어요.");
  const store = urgentStore();
  // 11/22 1·2·3등 순위 보상 (끝난 뒤라 순위가 바뀌지 않는다)
  const [st, top, [m]] = await Promise.all([store.state(ev.id), store.top(ev.id, RANK_LOOK), store.mine([ev.id], acct)]);
  // 11/15 150%를 채웠으면 그 순간 끝난 것 → 남은 시간과 상관없이 바로 받는다
  if (now < urgentEndAt(ev.end, st.fest)) throw new HttpError(409, "URGENT_LIVE", "아직 진행 중이에요. 끝나면 받을 수 있어요.");
  if (m.got) throw new HttpError(409, "URGENT_CLAIMED", "이미 받았어요.");
  const { goal, cap, rv } = await goalOf(ev, st);
  const lucky = await luckyOf(ev.id, store, st.n, goal, rv);
  const r = urgentReward({ id: ev.id, acct, n: st.n, goal, cap, mine: m.n, top: top[0]?.acct ?? null, ranks: top.map((t) => t.acct), last: urgentLastAcct(st), lucky, rv });
  if (!hasReward(r)) throw new HttpError(409, "NO_REWARD", m.n > 0 ? "목표의 절반을 못 채워서 이번엔 받을 보상이 없어요." : "이번 의뢰에 낸 것이 없어요.");
  // 「수집가의 뒷주머니」는 바로 열지 않고 가방에 넣는다 (가방에서 [열기] — openUrgentPocket). 내용물은 (의뢰, 계정) 시드로 이미 정해져 있다
  // 11/19 배달왕·행운의 배달부: 상점 꾸미기 하나를 무작위 기간제로 (영구로 가진 것은 빼고, (의뢰, 계정) 시드라 다시 받아도 같다)
  // 11/22 배달왕 꾸미기는 150% 판에서만 (kingCos — 100%~149% 배달왕은 칭호만)
  const cos = r.kingCos || r.lucky ? urgentCosRoll(`${ev.id}|${acct}`, COS_TIERS, await permOwned(acct, now)) : null;
  const claimed: UrgentClaimed = {
    stage: r.stage,
    stamps: r.stamps,
    box: null,
    pocket: !!r.box,
    king: r.king,
    ...(r.kingCos ? { kingCos: true } : {}),
    ...(r.rank > 0 ? { rank: r.rank, rankStamps: r.rankStamps } : {}),
    // 12/9 새 규칙은 규칙 버전·내 몫·비율 보너스를 남긴다 (화면이 순위 대신 비율 줄을 쓴다)
    ...(r.rv >= 2 ? { rv: r.rv, share: r.share, shareStamps: r.shareStamps } : {}),
    lucky: r.lucky,
    cos,
    last: r.last,
    at: now,
  };
  // 단계 도장 + 순위(또는 12/9 비율) 보너스 도장을 받은 표시와 같은 Lua 한 번에 (표시 HSETNX가 먼저 — 두 번 받을 수 없다)
  const plan: ClaimPlan = {
    record: JSON.stringify(claimed),
    stamps: r.stamps + r.rankStamps + r.shareStamps,
    stampCap: STAMP_CAP,
    pocket: r.box ? URGENT_POCKET : "",
    hat: cos ? { id: cos.id, slot: itemById(cos.id)?.slot ?? "head", until: now + cos.days * 86_400_000 } : null,
    now,
    kingUntil: r.king ? now + URGENT_TITLE_MS : 0,
    lastUntil: r.last ? now + URGENT_TITLE_MS : 0,
  };
  const res = await store.claim(ev.id, acct, plan);
  if (res.status !== "ok") {
    if (res.status === "noacct") throw new HttpError(404, "NOT_FOUND", "계정을 찾지 못했어요. 새로고침해 주세요.");
    throw new HttpError(409, "URGENT_CLAIMED", "이미 받았어요.");
  }
  if (r.king || r.last) forgetTitles(acct);
  return { claimed, stamps: res.stamps };
}

/**
 * 가방의 「수집가의 뒷주머니」 하나 열기 (오래된 의뢰 것부터). 내용물은 (의뢰, 계정) 시드라 언제 열어도 같다.
 * Lua 1번: 상자 표시·가방 상자 1개를 빼고 내용물 지급 (두 번 열 수 없다)
 */
export async function openUrgentPocket(acct: string): Promise<UrgentOpenResponse> {
  const store = urgentStore();
  const ids = await store.pockets(acct);
  if (!ids.length) throw new HttpError(409, "NO_POCKET", "열 수 있는 수집가의 뒷주머니가 없어요.");
  const id = ids[0];
  const prize = openBox(`${id}|${acct}`);
  const res = await store.openPocket(acct, {
    id,
    pocket: URGENT_POCKET,
    stamps: prize.kind === "stamps" ? prize.n : 0,
    stampCap: STAMP_CAP,
    dye: prize.kind === "dye_pick" ? DYE_PICK : prize.kind === "dye_special" ? DYE_SPECIAL : "",
    fish: prize.kind === "fish" ? prize.id : "",
    fishFallback: FISH_FALLBACK_STAMPS,
    bagMax: bagMaxOf(await getForageStore().bagLevel(acct)),
  });
  if (res.status !== "ok") throw new HttpError(409, "NO_POCKET", "이미 연 주머니예요. 가방을 다시 열어 주세요.");
  // 11/16 주머니 물고기도 도감에 (가방이 가득해 도장으로 바뀌었어도 얻은 건 맞다)
  if (prize.kind === "fish") {
    const d = pocketDexOf(prize.id, Date.now());
    if (d) await store.pocketDex(acct, d, false);
  }
  return { prize, fishKept: prize.kind === "fish" ? res.fish : undefined, stamps: res.stamps, left: ids.length - 1, me: await loadMe(getAccounts(), acct) };
}

/** 주머니 물고기의 도감 기록 (크기는 그 물고기 크기 범위의 가운데, cm×10) */
function pocketDexOf(id: string, now: number): PocketDex | null {
  const sp = speciesById(id);
  const cat = dexCatOf(id);
  if (!sp || !cat) return null;
  const size = sp.size ? Math.round(((sp.size[0] + sp.size[1]) / 2) * 10) : 0;
  return { id, day: gameDay(now), size, cat, pts: dexRewardOf(id) };
}

/**
 * 11/16 지난 주머니 물고기 도감 채우기 (관리자 한 번). 최근 days일 의뢰마다 보상 받은 사람 중 주머니를 이미 연 사람 →
 * 내용물은 (의뢰, 계정) 시드라 다시 계산된다 → 물고기였으면 도감에 없을 때만 적는다 (여러 번 돌려도 그대로)
 */
export async function backfillPocketDex(now = Date.now(), days = 7): Promise<{ checked: number; added: { acct: string; fish: string }[] }> {
  const store = urgentStore();
  const added: { acct: string; fish: string }[] = [];
  let checked = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(gameDay(now), -i);
    for (const n of [0, 1]) {
      const id = `${day}-${n}`;
      const got = await store.claimedAll(id);
      for (const [acct, raw] of Object.entries(got)) {
        let pocket = false;
        try {
          pocket = !!(JSON.parse(raw) as { pocket?: boolean }).pocket;
        } catch {
          continue;
        }
        if (!pocket) continue;
        checked++;
        // 아직 안 연 주머니는 열 때 적힌다
        if ((await store.pockets(acct)).includes(id)) continue;
        const prize = openBox(`${id}|${acct}`);
        if (prize.kind !== "fish") continue;
        const d = pocketDexOf(prize.id, now);
        if (d && (await store.pocketDex(acct, d, true))) added.push({ acct, fish: prize.id });
      }
    }
  }
  return { checked, added };
}

// ── 11/22 관리자 「긴급 의뢰 결과」 ──

/** 기록에 남기는 낸 사람 수 (많이 낸 순 — 나머지는 count만) */
export const URGENT_RESULT_ROWS = 50;

/**
 * 끝난 의뢰의 결과 기록을 한 번 남긴다 (낸 사람·순위·받을 보상·행운의 배달부). 받는 사람마다 계산하는 urgentReward 그대로라
 * 실제로 받는 것과 같다 (무작위 꾸미기는 받을 때 정해져 관리자 화면이 받은 기록에서 덧붙인다). 실패해도 의뢰는 그대로
 */
async function recordUrgentResult(ev: UrgentSlot, st: UrgentState, goal: number, cap: number, rv: number, now: number): Promise<void> {
  try {
    const store = urgentStore();
    const all = st.n > 0 ? await store.top(ev.id, LUCKY_LOOK) : [];
    const given = all.filter((r) => r.n > 0);
    const stage = urgentStage(st.n, goal);
    const lucky = luckyFrom(ev.id, given, st.n, goal, rv);
    const last = urgentLastAcct(st);
    const end = urgentEndAt(ev.end, st.fest);
    const ranks = given.slice(0, RANK_LOOK).map((r) => r.acct);
    const rewardOf = (acct: string, mine: number) => urgentReward({ id: ev.id, acct, n: st.n, goal, cap, mine, top: given[0]?.acct ?? null, ranks, last, lucky, rv });
    // 12/9 새 규칙은 막타를 친 사람이 목표의 5% 미만이면 「아슬아슬 마감」이 없다 (받는 판정 그대로)
    const lastOk = rv < 2 ? stage >= 100 && !!last : !!last && !!rewardOf(last, given.find((g) => g.acct === last)?.n ?? 0)?.last;
    const rowOf = (t: UrgentTop, i: number): UrgentResultRow => {
      const r = rewardOf(t.acct, t.n);
      return {
        acct: t.acct,
        name: t.name || NO_NAME,
        n: t.n,
        rank: i + 1,
        ...(rv >= 2 ? { share: r?.share ?? 0 } : {}),
        stamps: r ? r.stamps + r.rankStamps + r.shareStamps : 0,
        box: !!r?.box,
        king: !!r?.king,
        kingCos: !!r?.kingCos,
        lucky: !!r?.lucky,
        last: !!r?.last,
      };
    };
    const who = async (acct: string | null) => (acct ? { acct, name: given.find((g) => g.acct === acct)?.name || (await nameOf(acct, now).catch(() => NO_NAME)) } : null);
    const rec: UrgentResult = {
      id: ev.id,
      kind: ev.kind,
      start: ev.start,
      end,
      goal,
      n: st.n,
      pct: urgentPct(st.n, goal),
      stage,
      early: end < ev.end,
      at: now,
      count: given.length,
      rows: given.slice(0, URGENT_RESULT_ROWS).map(rowOf),
      lucky: await who(lucky),
      last: lastOk ? await who(last) : null,
      ...(rv >= 2 ? { rv } : {}),
    };
    await store.saveResult(ev.id, JSON.stringify(rec), URGENT_RESULTS_KEEP);
  } catch (e) {
    console.warn("[urgent] 결과 기록 실패", e);
  }
}

/**
 * 관리자 결과 목록 (최신 순). 먼저 최근 끝난 의뢰(그저께~오늘 + 시험) 중 아직 기록이 없는 것을 남긴다 —
 * 끝난 뒤 아무도 상태를 묻지 않았어도 빠지지 않게. 받기 기록이 남아 있는 동안(약 4일)은 누가 받았는지·무슨 꾸미기를 받았는지 덧붙인다
 */
export async function adminUrgentResults(now = Date.now()): Promise<AdminUrgentResultsResponse> {
  const store = urgentStore();
  for (const ev of await eventsAround(now)) {
    if (now < ev.start) continue;
    const st = await store.state(ev.id);
    // 목표가 없으면 아무도 보지 않은 의뢰 (빈 키를 만들지 않는다)
    if (st.goal <= 0 || st.rs || now < urgentEndAt(ev.end, st.fest)) continue;
    await recordUrgentResult(ev, st, st.goal, st.cap, st.rv, now);
  }
  const results: AdminUrgentResult[] = [];
  for (const raw of await store.results(URGENT_RESULTS_KEEP)) {
    let rec: UrgentResult;
    try {
      rec = JSON.parse(raw) as UrgentResult;
    } catch {
      continue;
    }
    const want = new Set([...rec.rows.map((r) => r.acct), ...(rec.lucky ? [rec.lucky.acct] : [])]);
    const claimed: AdminUrgentResult["claimed"] = {};
    if (now < rec.end + URGENT_CLAIM_MS + 86_400_000)
      for (const [acct, json] of Object.entries(await store.claimedAll(rec.id))) {
        if (!want.has(acct)) continue;
        const c = parseClaimed(json);
        if (c) claimed[acct] = { at: c.at, cos: c.cos ?? null };
      }
    results.push({ ...rec, claimed });
  }
  return { results };
}

// ── 축제 (낚시·채집 희귀 확률) ──

/** 이 의뢰가 150%에 닿은 시각 (아직이면 0). 인스턴스마다 의뢰당 30초에 한 번만 저장소를 본다 (닿았으면 더 묻지 않는다) */
async function festOf(ev: UrgentSlot, now: number): Promise<number> {
  const m = memo().fest;
  let c = m.get(ev.id);
  if (!c || (c.fest === 0 && now - c.at >= 30_000)) {
    c = { at: now, fest: (await urgentStore().state(ev.id)).fest };
    m.set(ev.id, c);
  }
  return c.fest;
}

/** 지금 마을 축제인지. 축제가 있을 수 있는 때(의뢰 시작 ~ 끝 + 1시간)에만 저장소를 본다 (인스턴스마다 의뢰당 30초에 한 번) */
export async function festivalOn(now = Date.now()): Promise<boolean> {
  try {
    const evs = (await eventsAround(now)).filter((e) => e.start <= now && now < e.end + FEST_MS);
    for (const ev of evs) {
      const fest = await festOf(ev, now);
      if (fest > 0 && now < fest + FEST_MS) return true;
    }
  } catch (e) {
    console.warn("[urgent] 축제 확인 실패", e);
  }
  return false;
}

/**
 * 11/22 채집 지점 규칙이 볼 진행 중인 긴급 의뢰 (생선 의뢰는 지점과 상관없어 null — lib/forage/rules nodeBloomRule).
 * 화면을 믿지 않고 서버가 스스로 본다: 일정은 (비밀값, 날짜)로 정해져 기억에서 바로, 시험 의뢰는 테스트 서버에서만 3초 기억,
 * 150%로 일찍 끝났는지는 축제 기억(festOf — 의뢰 동안 30초에 한 번)으로. 의뢰가 없을 때는 저장소를 보지 않는다
 */
export async function urgentNodeEvent(now = Date.now()): Promise<NodeUrgent | null> {
  try {
    const ev = [...(await eventsAround(now))].reverse().find((e) => e.start <= now && now < e.end && e.kind !== "fish");
    if (!ev) return null;
    const end = urgentEndAt(ev.end, await festOf(ev, now));
    return now < end ? { kind: ev.kind, start: ev.start, end } : null;
  } catch (e) {
    console.warn("[urgent] 채집 지점용 의뢰 확인 실패", e);
    return null;
  }
}

// ── 테스트 서버 운영자 시험 ──

async function requireSuper(acct: string): Promise<void> {
  if (!testServerEnv() || !(await isSuperHunter(acct))) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
}

/** 지금 시험 의뢰 시작 (있던 시험 의뢰는 바꾼다). kind가 없으면 무작위 */
export async function testStartUrgent(acct: string, kind: UrgentKind | undefined, now = Date.now()): Promise<UrgentSlot> {
  await requireSuper(acct);
  const t: UrgentTest = { id: `t${now.toString(36)}`, kind: kind ?? URGENT_KINDS[Math.floor(Math.random() * URGENT_KINDS.length)], start: now, end: now + URGENT_MS };
  await urgentStore().testSet(t);
  memo().test = { at: now, t };
  await goalOf(t);
  return t;
}

/**
 * 시험 의뢰 막대에 목표의 pct%만큼 더하기. 누른 운영자가 낸 것으로 센다 (가방은 보지 않는다 — 순위·참여·보상 대상에 들어간다).
 * 진짜 납품과 같은 Lua라 150% 축제·100% 시각·마지막 1분 표시도 똑같이 붙는다
 */
export async function testAddUrgent(acct: string, pctAdd: number, now = Date.now()): Promise<number> {
  await requireSuper(acct);
  const t = await urgentStore().testGet();
  if (!t || now >= t.end) throw new HttpError(409, "NO_TEST", "진행 중인 시험 의뢰가 없어요.");
  const [{ goal, cap }, name] = await Promise.all([goalOf(t), nameOf(acct, now)]);
  const add = Math.max(1, Math.round((goal * pctAdd) / 100));
  // 11/16 시험 막대는 한 사람 상한을 보지 않는다 (free — 운영자 혼자 막대를 끝까지 밀어 봐야 해서)
  const r = await urgentStore().deliver(t.id, acct, name, { test: add }, { goal, cap, end: t.end, now, frac: rankScore(0, now, t.end), lastFrom: t.end - URGENT_LAST_MS, free: true });
  if (r.status === "done") throw new HttpError(409, "URGENT_DONE", "이미 목표를 다 채운 시험 의뢰예요.");
  if (r.status !== "ok") throw new HttpError(409, "NO_TEST", "시험 납품에 실패했어요.");
  if (r.fest > 0) memo().fest.set(t.id, { at: now, fest: r.fest });
  return r.n;
}

/** 시험 의뢰를 지금 끝내기 (막대가 멈추고 보상을 받을 수 있다) 또는 지우기 */
export async function testEndUrgent(acct: string, clear: boolean, now = Date.now()): Promise<void> {
  await requireSuper(acct);
  const store = urgentStore();
  const t = await store.testGet();
  if (!t) return;
  const next = clear ? null : { ...t, end: Math.min(t.end, now) };
  await store.testSet(next);
  memo().test = { at: now, t: next };
}
