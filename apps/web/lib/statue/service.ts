import { AVATAR_COLORS, itemById } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { runAfter } from "../analyticsService";
import { findBan, onlineVisitorIds, statueNotify } from "../ban";
import { env } from "../env";
import { HttpError } from "../http";
import { staffAccountId } from "../staff";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { getStyleStore } from "../store/style";
import { BURN_TITLES } from "../titles";
import { forgetTitles, wornPerk } from "../titlesServer";
import { pushVillageNotice } from "../weeklyChamp";
import {
  BLESS_COOL_MS,
  BLESS_MS,
  blessById,
  blessLine,
  blessLive,
  compareStatue,
  crownLine,
  donateError,
  normOf,
  scoreOf,
  STATUE_TOP,
  type BlessFx,
  type BlessId,
  type BlessRecord,
  type StatueBoard,
  type StatueLook,
  type StatueMe,
  type StatueRankEntry,
  type StatueSlot,
} from "./rules";

export type { StatueBoard, StatueLook, StatueMe, StatueSlot } from "./rules";
import { getStatueStore, type StatueStore } from "./store";

// 12/7 기부 동상 (서버 전용): 기부 · 순위(1·2·3위 동상) · 1위 축복 · 축복 효과를 서버가 적용할 때 묻는 blessFx.
// 포인트 차감은 계정 저장소 spend(원자적 — 동시에 눌러도 잔액보다 많이 빠지지 않는다), 점수 더하기는 ZINCRBY(원자적).
// 순위·축복이 바뀌면 판 번호(v)를 올리고 실시간 서버에 알려 모든 채널 화면이 /api/statue?v=로 다시 받는다 (lib/ban statueNotify).
// 1위가 바뀌면 마을 소식 「○○○ 님, 명예회장 취임!」 (statue:king GETSET으로 한 번만), 축복을 내리면 「○○○ 명예회장님 특별 지시: 모두에게 축복!」.

export const statueStore = (): StatueStore => getStatueStore(env.redis());

/** 순위 판을 만들 때 위에서 읽는 수 (운영자·정지 계정·동점 순서를 고르려고 넉넉히) */
const READ_EXTRA = 10;

export type RankOpts = { store?: StatueStore; staffId?: string | null; isBanned?: (id: string) => Promise<boolean> };

/** 운영자·정지 계정을 뺀 위쪽 순위 (동점은 먼저 도달한 사람 위) */
export async function rankedTop(opts: RankOpts = {}): Promise<StatueRankEntry[]> {
  const store = opts.store ?? statueStore();
  const staff = opts.staffId === undefined ? await staffAccountId() : opts.staffId;
  const isBanned = opts.isBanned ?? (async (id: string) => !!(await findBan(id, null)));
  const rows = (await store.top(STATUE_TOP + READ_EXTRA)).filter((r) => r.norm > 0 && r.accountId !== staff);
  const banned = await Promise.all(rows.map((r) => isBanned(r.accountId).catch(() => false)));
  return rows.filter((_, i) => !banned[i]).sort(compareStatue);
}

const statueItem = (id: string) => {
  const slot = itemById(id)?.slot;
  return slot === "back" || slot === "hand";
};

async function lookFor(acct: string, now: number): Promise<{ name: string; look: StatueLook }> {
  const accounts = getAccounts();
  const [a, st] = await Promise.all([accounts.get(acct, kstDay(now), now), getStyleStore(accounts).get(acct).catch(() => null)]);
  const look = a.equipped.filter((e) => e.until > now && statueItem(e.itemId)).map((e) => e.itemId);
  return { name: a.name ?? "이름 없음", look: { color: a.color ?? AVATAR_COLORS[0], body: a.body ?? "hood", look, ...(st?.dye ? { dye: st.dye } : {}) } };
}

const publicBless = (b: BlessRecord | null): StatueBoard["bless"] => (b ? { buff: b.buff, by: b.by, at: b.at, until: b.until, coolUntil: b.coolUntil } : null);

/** 광장 동상 판 (모두에게 같은 것) */
export async function statueBoard(now = Date.now(), opts: RankOpts = {}): Promise<StatueBoard> {
  const store = opts.store ?? statueStore();
  const [top, v, bless] = await Promise.all([rankedTop({ ...opts, store }), store.version(), store.bless(now)]);
  const slots = await Promise.all(
    top.slice(0, STATUE_TOP).map(async (r, i): Promise<StatueSlot> => {
      const l = await lookFor(r.accountId, now);
      return { rank: (i + 1) as 1 | 2 | 3, name: l.name, score: scoreOf(r.norm, now), look: l.look };
    }),
  );
  return { v, top: slots, bless: publicBless(bless), now };
}

/** 내 순위·점수·1위 여부·내게 걸린 축복 */
export async function statueMe(acct: string, now = Date.now(), opts: RankOpts = {}): Promise<StatueMe> {
  const store = opts.store ?? statueStore();
  const staff = opts.staffId === undefined ? await staffAccountId() : opts.staffId;
  const [top, mine, last, burn] = await Promise.all([rankedTop({ ...opts, store, staffId: staff }), store.entry(acct), store.bless(now), acct === staff ? 0 : store.lifetime(acct).catch(() => 0)]);
  const myBless = await blessOf(acct, now, now, { store, rec: last });
  const base = { bless: myBless ? { buff: myBless.buff, by: myBless.by, at: myBless.at, until: myBless.until } : null, coolUntil: last?.coolUntil ?? 0 };
  if (acct === staff) return { rank: null, score: 0, king: false, staff: true, burn: 0, ...base };
  if (!mine || !(mine.norm > 0)) return { rank: null, score: 0, king: false, burn, ...base };
  const i = top.findIndex((r) => r.accountId === acct);
  const rank = i >= 0 ? i + 1 : Math.max(top.length + 1, (await store.countAbove(mine.norm)) + 1);
  return { rank, score: scoreOf(mine.norm, now), king: i === 0, burn, ...base };
}

/** 순위·축복이 바뀌었다: 판 번호를 올리고 모든 채널에 알린다 (응답 뒤) */
async function bumpBoard(store: StatueStore, now: number, bless = false): Promise<number> {
  const v = Math.max(now, (await store.version()) + 1);
  await store.setVersion(v);
  runAfter(() => statueNotify(v, bless));
  return v;
}

/** 12/7 운영자 「옷을 바꿔 입으면 동상에 바로 적용」: 1·2·3위가 옷·손에 든 것을 바꾸면 판 번호를 올려 모든 채널 동상을 다시 굽게 한다 (응답 뒤, 실패해도 무시) */
export async function statueLookChanged(acct: string, now = Date.now()): Promise<void> {
  const store = statueStore();
  const top = (await rankedTop({ store })).slice(0, STATUE_TOP);
  if (top.some((r) => r.accountId === acct)) await bumpBoard(store, now);
}

/** 위쪽 3자리 모양 (누가·몇 점) — 기부 앞뒤로 비교해 바뀌었을 때만 알린다 */
const topSig = (rows: readonly StatueRankEntry[], now: number) =>
  rows
    .slice(0, STATUE_TOP)
    .map((r) => `${r.accountId}:${scoreOf(r.norm, now)}`)
    .join(",");

/** 12/7 평생 소각량이 given이 된 이번 amount로 넘은 소각 칭호 id (낮은 것부터) */
export const burnCrossed = (given: number, amount: number): string[] => BURN_TITLES.filter((b) => given - amount < b.need && given >= b.need).map((b) => b.id);

export type DonateResult = {
  points: number;
  amount: number;
  me: StatueMe;
  v: number | null;
  crowned: boolean;
  /** 12/7 이번 소각으로 새로 닿은 평생 소각 칭호 id (낮은 것부터 — 화면이 칭호 알림을 바로 확인한다) */
  burnTitles: string[];
};

/**
 * 기부: 100P 단위, 돌려받을 수 없다. 운영자 계정은 막는다 (순위에서 빠지니 포인트만 사라진다).
 * 차감(원자적) → 점수 더하기 (실패하면 돌려준다) → 위쪽 3자리가 바뀌었으면 판 번호·알림 → 1위가 바뀌었으면 즉위 확성기
 */
export async function donate(acct: string, amount: number, now = Date.now(), opts: RankOpts = {}): Promise<DonateResult> {
  const err = donateError(amount);
  if (err) throw new HttpError(400, "BAD_AMOUNT", err);
  const store = opts.store ?? statueStore();
  const staff = opts.staffId === undefined ? await staffAccountId() : opts.staffId;
  if (acct === staff) throw new HttpError(403, "STAFF", "운영자 계정은 포인트 소각 레이스에 참여할 수 없어요.");
  const ro = { ...opts, store, staffId: staff };
  const before = topSig(await rankedTop(ro), now);
  const accounts = getAccounts();
  const left = await accounts.spend(acct, amount, `statue:포인트 소각 ${amount}P`, now);
  if (left === null) throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
  let given = 0;
  try {
    ({ given } = await store.donate(acct, normOf(amount, now), amount, now));
  } catch (e) {
    console.error("[statue] 기부 기록 실패 — 돌려줌", e);
    await accounts.refund(acct, amount, "statue:소각 실패 환불", now).catch((x) => console.error("[statue] 환불 실패", x));
    throw new HttpError(503, "STATUE_FAILED", "소각을 기록하지 못했어요. 포인트는 돌려 드렸어요.");
  }
  const after = await rankedTop(ro);
  let v: number | null = null;
  let crowned = false;
  if (topSig(after, now) !== before) v = await bumpBoard(store, now);
  const king = after[0];
  if (king) {
    const prev = await store.swapKing(king.accountId);
    if (prev !== king.accountId) {
      crowned = true;
      const name = (await accounts.get(king.accountId, kstDay(now), now)).name ?? "이름 없음";
      await pushVillageNotice(crownLine(name), now).catch((e) => console.error("[statue] 즉위 확성기 실패", e));
    }
  }
  // 12/7 평생 소각 칭호: 이번 소각으로 넘은 단계 (평생 합계는 HINCRBY 응답 — 동시에 태워도 단계마다 한 응답만 「넘었다」를 본다).
  // 칭호 사실 기억을 지워 다음 칭호 확인이 새 합계를 읽게 한다 (얻었는지·알림은 lib/titlesServer — 여기서는 알리지 않는다)
  const burnTitles = burnCrossed(given, amount);
  forgetTitles(acct);
  return { points: left, amount, me: await statueMe(acct, now, ro), v, crowned, burnTitles };
}

// ── 1위 축복 ──

/** 이 인스턴스가 잠깐 기억하는 마지막 축복 (기능마다 저장소를 읽지 않게 — 축복이 없을 때는 10초에 한 번) */
const BLESS_MEMO_MS = 10_000;
const g = globalThis as typeof globalThis & { __tombBlessMemo?: { at: number; rec: BlessRecord | null } };

async function lastBless(store: StatueStore, now: number): Promise<BlessRecord | null> {
  const m = g.__tombBlessMemo;
  if (m && now - m.at >= 0 && now - m.at < BLESS_MEMO_MS) return m.rec && m.rec.coolUntil > now ? m.rec : null;
  const rec = await store.bless(now);
  g.__tombBlessMemo = { at: now, rec };
  return rec;
}
/** 테스트·쓰기 직후: 기억 지우기 */
export const forgetBlessMemo = (rec?: BlessRecord | null, now = Date.now()): void => {
  g.__tombBlessMemo = rec === undefined ? undefined : { at: now, rec };
};

/**
 * 그 계정에 걸린 축복 (지금, 또는 since~now 사이에 걸려 있던 것 — 판 시작 때 걸려 있었으면 끝날 때 끝났어도 준다).
 * 축복을 내린 순간 접속 중이던 사람만 (접속 명단을 못 받았으면 모두). 읽기에 실패하면 없음 — 기능을 막지 않는다
 */
export async function blessOf(acct: string, now = Date.now(), since = now, opts: { store?: StatueStore; rec?: BlessRecord | null } = {}): Promise<BlessRecord | null> {
  try {
    const store = opts.store ?? statueStore();
    const rec = opts.rec !== undefined ? opts.rec : await lastBless(store, now);
    if (!blessLive(rec, now, since)) return null;
    if (rec.all) return rec;
    return (await store.hasBless(rec.id, acct)) ? rec : null;
  } catch (e) {
    console.error("[statue] 축복 읽기 실패", e);
    return null;
  }
}

/** 기능 하나에 걸린 축복 값 (없으면 0). 서버가 판정하는 기능(채집·입질·머무르기·초월 경험치)이 부른다 */
export async function blessFx(acct: string, kind: BlessFx, now = Date.now(), since = now): Promise<number> {
  const rec = await blessOf(acct, now, since);
  const b = rec ? blessById(rec.buff) : undefined;
  return b && b.kind === kind ? b.value : 0;
}

/**
 * 초월 경험치 + 비율: 별빛 축복(판 시작 since부터 끝 now 사이에 걸려 있었으면) + 12/7 단 칭호의 초월 경험치(소각 칭호 — lib/titles titlePerk tExp).
 * 둘은 더한다. 단 칭호는 기억에서 (lib/titlesServer wornPerk — 읽기에 실패하면 0)
 */
export async function tExpRate(acct: string, since: number, now = Date.now()): Promise<number> {
  const [bless, title] = await Promise.all([blessFx(acct, "tExp", now, since), wornPerk(acct, now).then((p) => p.tExp).catch(() => 0)]);
  return bless + title;
}

/** 초월 경험치에 별빛 축복 · 소각 칭호 얹기 (사냥·심해 — tExpRate) */
export async function blessTExp(acct: string, tExp: number, since: number, now = Date.now()): Promise<number> {
  if (!(tExp > 0)) return tExp;
  const r = await tExpRate(acct, since, now);
  return r > 0 ? Math.round(tExp * (1 + r)) : tExp;
}

export type BlessResult = { bless: NonNullable<StatueBoard["bless"]>; given: number; v: number };

/**
 * 1위가 축복을 내린다: 지금 1위인지(운영자·정지 계정 빼고) → 쿨타임(서버 전체 하나 4시간, SET NX) → 지금 접속한 사람 모두에게 2시간.
 * 접속 명단은 실시간 서버에 묻는다 (닿지 못하면 그 2시간 동안 모두에게). 마을 소식 확성기 + 모든 채널에 알림
 */
export async function blessNow(acct: string, buff: BlessId, now = Date.now(), opts: RankOpts & { online?: () => Promise<string[] | null> } = {}): Promise<BlessResult> {
  if (!blessById(buff)) throw new HttpError(400, "BAD_BLESS", "없는 축복이에요.");
  const store = opts.store ?? statueStore();
  const top = await rankedTop({ ...opts, store });
  if (top[0]?.accountId !== acct) throw new HttpError(403, "NOT_KING", "지금 1위만 축복을 내릴 수 있어요.");
  const cur = await store.bless(now);
  if (cur) throw new HttpError(409, "BLESS_COOL", "아직 축복을 내릴 수 없어요. 쿨타임이 남았어요.");
  const ids = await (opts.online ?? onlineVisitorIds)().catch(() => null);
  const name = (await getAccounts().get(acct, kstDay(now), now)).name ?? "이름 없음";
  const rec: BlessRecord = { id: nanoid(10), buff, by: name, byId: acct, at: now, until: now + BLESS_MS, coolUntil: now + BLESS_COOL_MS, ...(ids ? {} : { all: true as const }) };
  if (!(await store.claimBless(rec, now))) throw new HttpError(409, "BLESS_COOL", "방금 다른 축복이 내려졌어요.");
  const to = ids ? [...new Set([...ids, acct])] : [];
  if (to.length)
    try {
      await store.giveBless(rec.id, to, Math.ceil((BLESS_MS + 10 * 60_000) / 1000));
    } catch (e) {
      // 받을 사람을 못 적었으면 쿨타임도 풀어 다시 내릴 수 있게
      console.error("[statue] 축복 명단 기록 실패", e);
      await store.clearBless().catch(() => {});
      throw new HttpError(503, "BLESS_FAILED", "축복을 내리지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  forgetBlessMemo(rec, now);
  const v = await bumpBoard(store, now, true);
  await pushVillageNotice(blessLine(name, buff), now).catch((e) => console.error("[statue] 축복 확성기 실패", e));
  return { bless: publicBless(rec)!, given: ids ? to.length : -1, v };
}
