import { assertPointAmount } from "./pointAmount";
import { giftKindOf } from "../giftKinds";
import { CHAMP_ITEM_IDS, itemById, nameKey, PERMANENT_UNTIL, type CosmeticSlot } from "@tomb/protocol";
import { tierUntil } from "../attendTiers";
import { legacyAttendDays, type AttendClaim, type CalendarMonthRecord } from "../calendar";
import { earnRule, hasDailyMax, WALLET_MAX, type EarnSource } from "../economy";
import { askOf, earnTerms, NO_BOOST } from "../pointEvent";
import { questFromEarn, TODO_BONUS_BIT, TODO_CLAIM_FIELD } from "../retain";
import { STORY1_BIT, type Story1Beat } from "../story1";
import { applyStory, canClaimStory, EMPTY_STORY, storyBit, storyCampLocked, storyFreshAcct, type StoryBeat, type StoryCh, type StoryOp, type StoryReadCh, type StoryRec } from "../story";
import { staffAccountIdNow } from "../staff";
import { stayBonusAmounts, stayBonusAt, stayBonusTiers } from "../stayBonus";
import { STAY_TICK_MINUTES, stayFillDays } from "../stayTime";
import type { ActivityItem, GiftItem, Grave, GraveDecor } from "../types";
import { kstDay, weekOfDay } from "./accounts";
import { giftTermUntil } from "./gifts";
import { DEFAULT_HUNT_ZONE, huntDiffOf, legacyHuntBoard } from "./huntBoards";
import type { MemoryStore } from "./memory";
import { earnBoost } from "./pointEvent";
import {

  ACTIVITY_KEEP,
  DORMANT_MS,
  NAME_HIST_KEEP,
  presenceCatchup,
  spendCategory,
  type NameChangeBy,
  type NameChangeResult,
  type NameClaimResult,
  type NameHistEntry,
  type VisitResult,
  type AccountReadOpts,
  type AccountAppearance,
  type AccountRecord,
  type AccountStore,
  type AccountSummary,
  type EarnOptions,
  type EquippedItem,
  type PathClaim,
  type PathGrant,
  type PresenceTick,
  type Profile,
  type RankEntry,
  type WalletRent,
} from "./types";

/** 칭호를 두는 착용 칸 (꾸미기 부위가 아니다 — 착용 목록에 실려 머리 위에 보일 뿐) */
const TITLE_FIELD = "title" as CosmeticSlot;

type Acct = {
  points: number;
  /** 모은 포인트. 개편 전 계정은 없음(null) → 처음 적립할 때 지금 잔액에서 시작한다 */
  lifetime: number | null;
  name: string | null;
  color: string | null;
  body: string | null;
  presenceAt: number;
  /** 직전 머무르기 기록을 보낸 화면 (몰아서 정산 판정) */
  presenceSid?: string;
  /** 총 접속 시간 (분). 예전(HMR 전) 계정에는 없을 수 있다 */
  stayMin?: number;
  ledger: { at: number; amount: number; reason: string }[];
  activity: ActivityItem[];
  activitySeen: number;
  nameChangedAt: number;
  nameChanges: number;
  /** 12/12 닉네임 변경 이력 (최신 먼저, NAME_HIST_KEEP개 — Redis K.nameHist와 같다). 예전(HMR 전) 계정에는 없을 수 있다 */
  nameHist?: NameHistEntry[];
  tutorialDone: boolean;
  prologueSeen?: boolean;
  story1?: number;
  story?: StoryRec;
  storySeen?: [number, number, number];
  storyReadAt?: Partial<Record<number, number>>;
  storyClaimed?: number;
  /** 12/9 능력 칭호 (null = 비움, 없음 = 아직 나누기 전 — Redis 계정 해시 "ptitle"과 같다) */
  ptitle?: string | null;
  streak: number;
  lastAttend: string | null;
  codeHash: string | null;
  inv: Map<string, number>;
  look: Map<CosmeticSlot, EquippedItem>;
  /** 벗어 둔 꾸미기: itemId → 만료 ms. 예전(HMR 전) 계정에는 없을 수 있다 */
  stash?: Map<string, number>;
  /** 11/22 포인트를 내고 영구로 산 꾸미기 id (되팔기 조건 — accounts-redis.ts K.bought와 같다), 채우기를 끝냈는지 (boughtFill) */
  bought?: Set<string>;
  boughtFill?: boolean;
  graves: Set<string>;
  /** 오늘 적립 기록 (source → 점수, `_total`). 날짜가 바뀌면 버린다 */
  earnDay: string | null;
  earned: Map<string, number>;
  /** 주(월요일 YYYYMMDD) → 그 주에 모은 포인트. 예전(HMR 전) 계정에는 없을 수 있다 */
  weeks?: Map<string, number>;
  /** 주간 랭킹 동점 정리: 주 → 마지막으로 값이 오른 순번 (먼저 달성한 사람이 위 — accounts-redis.ts WEEK_FN과 같은 규칙) */
  weeksAt?: Map<string, number>;
  /** 10번 출석 달력: 달(YYYYMM) → (DD → 그날 받은 포인트, `_month` → 한 달 개근 보상). 예전 계정에는 없을 수 있다 */
  calendar?: Map<string, Map<string, number>>;
  /** 달력 개편 전 출석을 도장으로 옮겼는지 */
  calInit?: boolean;
  /** 출석 구간 코디 보상: 달(YYYYMM) → (구간 일수 → 받은 꾸미기 id). 예전 계정에는 없을 수 있다 */
  attendTiers?: Map<string, Record<string, string>>;
  /** 처음 입장한 시각 (없으면 모름) */
  createdAt?: number;
  /** 닉네임 중복 금지: 마지막 입장 시각, 이 계정이 차지한 이름 비교 키, 기존 중복(색인에 못 올림) 표시, 휴면 재설정 중 */
  seenAt?: number;
  nameKey?: string;
  nameDup?: boolean;
  renameRequired?: boolean;
  /** 사냥 기록: 처치 수 합계(전체·주별), 사냥터별 최단 클리어 ms(전체·`${zone}|${week}`) */
  hunt?: { kills: number; killsWeek: Map<string, number>; best: Map<string, number>; bestWeek: Map<string, number>; killsWeekAt?: Map<string, number> };
  /** 11/18 리텐션 (lib/retain.ts — accounts-redis.ts 계정 해시의 gp·gpDay·gpPot·fs·fsDone·todoStamps). 예전 계정에는 없을 수 있다 */
  gp?: number;
  gpDay?: string | null;
  gpPot?: string | null;
  gpSeen?: string | null;
  fs?: number;
  fsDone?: boolean;
  todoStamps?: number;
};

/**
 * 로컬 개발용 계정 저장소. 모든 연산이 await 없이 동기적으로 끝나므로 이벤트 루프 안에서 원자적이다.
 * 묘비 꾸미기는 묘비 저장소(MemoryStore)의 상태를 같이 바꾸므로 그 저장소를 함수로 받는다 (HMR로 바뀌어도 최신 것을 쓰게).
 */
export class MemoryAccounts implements AccountStore {
  private accts = new Map<string, Acct>();
  private codes = new Map<string, string>();
  /** 주간 랭킹 동점 정리용 순번 (값이 오를 때마다 1씩) */
  private tieSeq = 0;
  /** 경제 통계: 날짜 → 필드(`earn:{source}`, `spend:{분류}`, `refund`) → 합계 */
  private econ = new Map<string, Map<string, number>>();
  /** 닉네임 중복 금지: 이름 비교 키(nameKey) → 계정 id (Redis `names` 해시와 같다) */
  private names = new Map<string, string>();

  private stat(a: Acct, day: string, field: string, amount: number): void {
    // 운영자 계정의 적립·사용은 경제 통계에 넣지 않는다 (지갑·기능은 그대로. accounts.ts econKeyFor와 같은 규칙)
    const staff = staffAccountIdNow();
    if (staff && this.accts.get(staff) === a) return;
    let m = this.econ.get(day);
    if (!m) this.econ.set(day, (m = new Map()));
    m.set(field, (m.get(field) ?? 0) + amount);
  }

  constructor(private graves: () => MemoryStore) {}

  private blank(): Acct {
    return {
      points: 0,
      lifetime: null,
      name: null,
      color: null,
      body: null,
      presenceAt: 0,
      ledger: [],
      activity: [],
      activitySeen: 0,
      nameChangedAt: 0,
      nameChanges: 0,
      tutorialDone: false,
      streak: 0,
      lastAttend: null,
      codeHash: null,
      inv: new Map(),
      look: new Map(),
      stash: new Map(),
      graves: new Set(),
      earnDay: null,
      earned: new Map(),
    };
  }

  /** 친구 창의 마지막 접속: 마지막 머무르기 기록 시각 (없으면 0). 계정을 만들지 않는다 */
  lastPresence(id: string): number {
    return this.accts.get(id)?.presenceAt ?? 0;
  }

  /** 쓰기에서만 만든다 (조회만 한 계정은 "없는 계정"으로 남는다 → 관리자 지급에서 오타를 잡는다) */
  private acct(id: string): Acct {
    let a = this.accts.get(id);
    if (!a) this.accts.set(id, (a = this.blank()));
    return a;
  }

  /** 모은 포인트에 더한다 (개편 전 계정은 지금 잔액에서 시작) */
  private addLifetime(a: Acct, amount: number): void {
    a.lifetime = (a.lifetime ?? a.points - amount) + amount;
  }

  /**
   * 지갑 상한(사실상 없음)과, 횟수 규칙이 남은 항목(헌화 등)이면 그 하루 최대 안에서 적립 (11/18 같은 IP 합계 한도는 없앴다 — ipHash는 받아도 쓰지 않는다).
   * lib/store/accounts-redis.ts의 Lua credit과 같은 규칙: 한도 없는 항목은 오늘 적립 기록에 항목 칸을 두지 않고 `_total`만 센다.
   * ask = 배수까지 이미 곱한 값 (머무르기 몰아서 정산·접속 시간 보너스 — Lua와 같은 순서로 계산한 값). outsideTotal = `_total`에 더하지 않는다
   */
  private credit(a: Acct, source: EarnSource, day: string, opts: EarnOptions & { ask?: number } = {}, outsideTotal = false): number {
    this.today(a, day);
    const capped = hasDailyMax(source);
    const got = a.earned.get(source) ?? 0;
    // 포인트 배수 이벤트: 고른 항목이면 적립이 배수, 횟수 규칙이 남은 항목은 하루 최대도 배수 (lib/pointEvent)
    const t = earnTerms(opts.boost ?? NO_BOOST, source);
    const ask = opts.ask ?? askOf(opts.amount ?? earnRule(source).points, t.m100);
    const amount = Math.min(ask, capped ? t.dailyMax - got : Infinity, WALLET_MAX - a.points);
    if (!(amount > 0)) return 0;
    if (capped) a.earned.set(source, got + amount);
    // 접속 보너스는 오늘 모은 포인트에 더하지 않는다 (accounts-redis.ts credit의 outsideTotal)
    if (!outsideTotal) a.earned.set("_total", (a.earned.get("_total") ?? 0) + amount);
    a.points += amount;
    this.addLifetime(a, amount);
    const weeks = (a.weeks ??= new Map());
    weeks.set(weekOfDay(day), (weeks.get(weekOfDay(day)) ?? 0) + amount);
    (a.weeksAt ??= new Map()).set(weekOfDay(day), ++this.tieSeq);
    this.stat(a, day, `earn:${source}`, amount);
    return amount;
  }

  /** 오늘 적립 기록을 day로 맞춘다 (날짜가 바뀌었으면 비운다) */
  private today(a: Acct, day: string): void {
    if (a.earnDay !== day) {
      a.earnDay = day;
      a.earned = new Map();
    }
  }

  private take(a: Acct, itemId: string): boolean {
    const n = a.inv.get(itemId) ?? 0;
    if (n < 1) return false;
    if (n === 1) a.inv.delete(itemId);
    else a.inv.set(itemId, n - 1);
    return true;
  }

  private stashOf(a: Acct): Map<string, number> {
    return (a.stash ??= new Map());
  }

  /**
   * 11/22 옷(back)·등(pack) 칸 나눔: 예전 back 칸에 입혀 둔 등 꾸미기(배낭·날개, 같은 날 옮긴 망토·걸친 재킷·숄)는 pack 칸으로 옮긴다.
   * pack 칸이 이미 차 있으면 벗어 둔 꾸미기(stash)로 — 남은 시간은 그대로, 등 칸에 입은 것은 건드리지 않는다
   */
  private fixSlots(a: Acct): void {
    // 12/5 예전 aura 칸에 입혀 둔 회장님 독대 오라 → 레이스 오라(raceAura) 칸 (accounts-redis.ts MOVED_SLOTS와 같은 규칙)
    for (const [from, to] of [["back", "pack"], ["aura", "raceAura"]] as const) {
      const old = a.look.get(from);
      if (!old || itemById(old.itemId)?.slot !== to) continue;
      a.look.delete(from);
      if (!a.look.has(to)) a.look.set(to, old);
      else this.stashOf(a).set(old.itemId, Math.max(old.until, this.stashOf(a).get(old.itemId) ?? 0));
    }
  }

  /** 만료된 착용품·벗어 둔 꾸미기를 지운다 (옷·등 칸 옮기기도) */
  private prune(a: Acct, now: number): void {
    for (const [slot, e] of a.look) if (e.until <= now) a.look.delete(slot);
    this.fixSlots(a);
    const stash = this.stashOf(a);
    for (const [itemId, until] of stash) if (until <= now) stash.delete(itemId);
  }

  /**
   * 그 부위에 입힌다. 입던 것은 stash로 (같은 아이템이면 새 것이 대신하므로 버린다),
   * 입는 아이템은 stash에서 지운다 → 한 아이템은 입은 곳과 stash 중 한 곳에만 있다.
   * lib/store/accounts-redis.ts의 Lua puton과 같은 규칙
   */
  private putOn(a: Acct, slot: CosmeticSlot, item: EquippedItem): void {
    const stash = this.stashOf(a);
    const old = a.look.get(slot);
    if (old && old.itemId !== item.itemId) stash.set(old.itemId, old.until);
    stash.delete(item.itemId);
    a.look.set(slot, item);
  }

  async get(id: string, day: string, now: number, opts: AccountReadOpts = {}): Promise<AccountRecord> {
    const a = this.accts.get(id) ?? this.blank();
    this.fixSlots(a);
    return {
      points: a.points,
      lifetimePoints: a.lifetime ?? a.points,
      name: a.name,
      color: a.color ?? null,
      body: a.body ?? null,
      streak: a.streak,
      lastAttend: a.lastAttend,
      stayTicks: a.earnDay === day ? (a.earned.get("_stay") ?? 0) : 0,
      bonusClaimed: a.earnDay === day ? (a.earned.get("_bonus") ?? 0) : 0,
      createdAt: a.createdAt ?? 0,
      hasCode: !!a.codeHash,
      inventory: Object.fromEntries(a.inv),
      equipped: [...a.look.values()].filter((e) => e.until > now),
      stash: [...(a.stash ?? [])]
        .filter(([, until]) => until > now)
        .map(([itemId, until]) => ({ itemId, until }))
        .sort((x, y) => x.until - y.until || x.itemId.localeCompare(y.itemId)),
      ...(opts.bought ? { bought: [...(a.bought ?? [])] } : {}),
      boughtFilled: !!a.boughtFill,
      ...(a.ptitle !== undefined ? { perkTitle: a.ptitle } : {}),
      graves: [...a.graves],
      todayEarned: a.earnDay === day ? (a.earned.get("_total") ?? 0) : 0,
      activityUnread: (a.activity ?? []).filter((x) => x.kind !== "revive" && x.at > (a.activitySeen ?? 0)).length,
      nameChangedAt: a.nameChangedAt ?? 0,
      nameChanges: a.nameChanges ?? 0,
      tutorialDone: a.tutorialDone ?? false,
      prologueSeen: a.prologueSeen ?? false,
      story1: a.story1 ?? 0,
      story: { ...EMPTY_STORY, ...a.story },
      storySeen: [...(a.storySeen ?? [0, 0, 0])] as [number, number, number],
      storyClaimed: a.storyClaimed ?? 0,
      renameRequired: a.renameRequired ?? false,
      retain: {
        gp: a.gp ?? 0,
        gpDay: a.gpDay ?? null,
        gpPot: a.gpPot ?? null,
        gpSeen: a.gpSeen ?? null,
        fs: a.fs ?? 0,
        fsDone: a.fsDone ?? false,
        stamps: a.todoStamps ?? 0,
        ...(a.earnDay === day ? questFromEarn(a.earned) : { quest: {}, qc: 0 }),
      },
    };
  }

  async appearance(id: string, now: number): Promise<AccountAppearance> {
    const a = this.accts.get(id) ?? this.blank();
    return { name: a.name, color: a.color ?? null, body: a.body ?? null, equipped: [...a.look.values()].filter((e) => e.until > now), stayMin: a.stayMin ?? 0, createdAt: a.createdAt ?? 0 };
  }

  async earn(id: string, source: EarnSource, day: string, opts: EarnOptions = {}): Promise<number> {
    const boost = opts.boost ?? (await earnBoost());
    // 11/18 할 일 진행 칸 (accounts-redis.ts EARN_LUA와 같이 적립 전에)
    if (opts.quest) opts.quest.have = this.bumpQuest(id, day, opts.quest.field, 1);
    return this.credit(this.acct(id), source, day, { ...opts, boost });
  }

  /** 11/18 오늘 적립 칸 하나를 n 올린다 (오늘의 할 일 진행 — 다른 메모리 저장소가 lib/retainQuest questHook으로 부른다) */
  bumpQuest(id: string, day: string, field: string, n: number): number {
    const a = this.acct(id);
    this.today(a, day);
    const v = (a.earned.get(field) ?? 0) + n;
    a.earned.set(field, v);
    return v;
  }

  async spend(id: string, amount: number, reason: string, now: number): Promise<number | null> {
    assertPointAmount(amount);
    const a = this.acct(id);
    if (a.points < amount) return null;
    a.points -= amount;
    a.ledger = [{ at: now, amount: -amount, reason }, ...(a.ledger ?? [])].slice(0, 100);
    this.stat(a, kstDay(now), `spend:${spendCategory(reason)}`, amount);
    return a.points;
  }

  async refund(id: string, amount: number, reason: string, now: number): Promise<number> {
    assertPointAmount(amount);
    const a = this.acct(id);
    a.lifetime ??= a.points; // 모은 포인트는 그대로 (개편 전 계정은 지금 잔액에서 시작)
    const before = a.points;
    a.points = Math.min(WALLET_MAX, a.points + amount);
    this.stat(a, kstDay(now), "refund", a.points - before);
    a.ledger = [{ at: now, amount, reason }, ...(a.ledger ?? [])].slice(0, 100);
    return a.points;
  }

  async sellPermanent(id: string, itemId: string, amount: number, reason: string, now: number): Promise<number | "worn" | "none" | "gift"> {
    assertPointAmount(amount);
    const a = this.acct(id);
    if ([...a.look.values()].some((e) => e.itemId === itemId)) return "worn";
    const stash = this.stashOf(a);
    if ((stash.get(itemId) ?? 0) < PERMANENT_UNTIL) return "none";
    if (!a.bought?.has(itemId)) return "gift";
    stash.delete(itemId);
    a.bought.delete(itemId);
    a.lifetime ??= a.points;
    const before = a.points;
    a.points = Math.min(WALLET_MAX, a.points + amount);
    this.stat(a, kstDay(now), "resell", a.points - before);
    a.ledger = [{ at: now, amount, reason }, ...(a.ledger ?? [])].slice(0, 100);
    return a.points;
  }

  async fillBought(id: string, items: readonly string[]): Promise<boolean> {
    const a = this.accts.get(id);
    if (!a || a.boughtFill) return false;
    a.bought ??= new Set();
    for (const it of items) a.bought.add(it);
    a.boughtFill = true;
    return true;
  }

  async ledger(id: string): Promise<{ at: number; amount: number; reason: string }[]> {
    return [...(this.accts.get(id)?.ledger ?? [])];
  }

  async presence(id: string, day: string, now: number): Promise<number | null> {
    return (await this.presenceTick(id, day, now))?.earned ?? null;
  }

  async presenceTick(id: string, day: string, now: number, sid = ""): Promise<PresenceTick | null> {
    const boost = await earnBoost(now);
    const a = this.acct(id);
    // 몰아서 정산 규칙은 accounts-redis.ts PRESENCE_LUA와 같다 (presenceCatchup)
    const c = presenceCatchup(a.presenceAt ?? 0, now, !!sid && a.presenceSid === sid);
    if (!c) return null;
    a.presenceAt = c.nextAt;
    a.presenceSid = sid || undefined;
    // 10번: 머문 기록은 포인트 한도와 상관없이 센다 (출석 도장 조건)
    this.today(a, day);
    a.earned.set("_stay", (a.earned.get("_stay") ?? 0) + c.ticks);
    // 총 접속 시간 (accounts-redis.ts PRESENCE_LUA의 stayMin과 같다)
    a.stayMin = (a.stayMin ?? 0) + c.ticks * STAY_TICK_MINUTES;
    // 기록 1번 값 × 이벤트 배수 × 센 기록 수 (accounts-redis.ts PRESENCE_LUA와 같은 순서)
    const earned = this.credit(a, "presence", day, { boost, ask: askOf(earnRule("presence").points, earnTerms(boost, "presence").m100) * c.ticks });
    return {
      earned,
      ticks: c.ticks,
      points: a.points,
      lifetimePoints: a.lifetime ?? a.points,
      todayEarned: a.earned.get("_total") ?? 0,
      stayTicks: a.earned.get("_stay") ?? 0,
    };
  }

  async claimStayBonus(id: string, day: string, bonus = 0): Promise<{ earned: number; count: number } | null> {
    const boost = await earnBoost();
    const a = this.acct(id);
    this.today(a, day);
    const tiers = stayBonusTiers(a.earned.get("_stay") ?? 0);
    const claimed = a.earned.get("_bonus") ?? 0;
    if (tiers <= claimed) return null;
    a.earned.set("_bonus", tiers);
    // 구간 값 × 이벤트 배수를 구간마다 반올림해 더한다. 11/19 구간 상한 없음 — 끝을 넘으면 마지막 값 (accounts-redis.ts STAY_BONUS_LUA와 같은 규칙)
    const m100 = earnTerms(boost, "stayBonus").m100;
    const pay = stayBonusAmounts(bonus).map((n) => askOf(n, m100));
    let sum = 0;
    for (let i = claimed + 1; i <= tiers; i++) sum += stayBonusAt(pay, i);
    return { earned: this.credit(a, "stayBonus", day, { boost, ask: sum }, true), count: tiers - claimed };
  }

  /** value가 null인 계정은 순위에서 뺀다. asc면 작을수록 위. tie = 같은 값일 때 먼저 달성한 순번 (작을수록 위, 주간 랭킹) */
  private board(limit: number, me: string | null, value: (a: Acct) => number | null, asc = false, tie?: (a: Acct) => number) {
    const all = [...this.accts]
      .flatMap(([accountId, a]) => {
        const points = value(a);
        return points === null ? [] : [{ accountId, name: a.name, points, at: tie?.(a) ?? 0 }];
      })
      .sort((x, y) => (asc ? x.points - y.points : y.points - x.points) || x.at - y.at || x.accountId.localeCompare(y.accountId))
      .map((r, i) => ({ accountId: r.accountId, name: r.name, points: r.points, rank: i + 1 }));
    return { rows: all.slice(0, limit), mine: all.find((r) => r.accountId === me) ?? null };
  }

  async pointRank(limit: number, me: string | null, week?: string): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    return this.board(
      limit,
      me,
      (a) => {
        const v = week ? (a.weeks?.get(week) ?? 0) : (a.lifetime ?? a.points);
        return v > 0 ? v : null;
      },
      false,
      week ? (a) => a.weeksAt?.get(week) ?? 0 : undefined,
    );
  }

  async stayRank(limit: number, me: string | null): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    return this.board(limit, me, (a) => (a.stayMin ? a.stayMin : null));
  }

  async stayTicksOn(ids: readonly string[], days: readonly string[]): Promise<number[][]> {
    return ids.map((id) => {
      const a = this.accts.get(id);
      return days.map((d) => (a && a.earnDay === d ? (a.earned.get("_stay") ?? 0) : 0));
    });
  }

  /** accounts-redis.ts STAY_FILL_LUA와 같은 규칙 (메모리는 오늘 적립 기록 하루치만 들고 있다) */
  async backfillStay(cursor: string, count: number, now: number): Promise<{ next: string; raised: number; minutes: number }> {
    const all = [...this.accts];
    const start = Number(cursor) || 0;
    const end = start + Math.max(1, count);
    const days = stayFillDays(now);
    let raised = 0;
    let minutes = 0;
    for (const [, a] of all.slice(start, end)) {
      const want = (a.earnDay && days.includes(a.earnDay) ? (a.earned.get("_stay") ?? 0) : 0) * STAY_TICK_MINUTES;
      const cur = a.stayMin ?? 0;
      if (want <= cur) continue;
      a.stayMin = want;
      raised++;
      minutes += want - cur;
    }
    return { next: end >= all.length ? "0" : String(end), raised, minutes };
  }

  async recordHunt(id: string, zone: string, run: { kills: number; clearMs: number | null }, week: string, weekly = true): Promise<void> {
    const a = this.acct(id);
    const h: NonNullable<Acct["hunt"]> = (a.hunt ??= { kills: 0, killsWeek: new Map(), best: new Map(), bestWeek: new Map() });
    const kills = Math.max(0, Math.floor(run.kills));
    if (kills > 0) {
      h.kills += kills;
      if (weekly) {
        h.killsWeek.set(week, (h.killsWeek.get(week) ?? 0) + kills);
        (h.killsWeekAt ??= new Map()).set(week, ++this.tieSeq);
      }
    }
    if (run.clearMs === null) return;
    const ms = Math.round(run.clearMs);
    const wk = `${zone}|${week}`;
    if (ms < (h.best.get(zone) ?? Infinity)) h.best.set(zone, ms);
    if (weekly && ms < (h.bestWeek.get(wk) ?? Infinity)) h.bestWeek.set(wk, ms);
    // 11/16 칭호용 난이도 판 (그 난이도 어느 사냥터든 — Redis rank:hunt:clear:{난이도})
    const diff = huntDiffOf(zone);
    const ck = `clear:${diff}`;
    if (diff && ms < (h.best.get(ck) ?? Infinity)) h.best.set(ck, ms);
  }

  async huntRank(
    board: "kills" | "best",
    limit: number,
    me: string | null,
    opts: { zone?: string; week?: string },
  ): Promise<{ rows: RankEntry[]; mine: RankEntry | null }> {
    const { week } = opts;
    if (board === "kills")
      return this.board(
        limit,
        me,
        (a) => {
          const v = week ? (a.hunt?.killsWeek.get(week) ?? 0) : (a.hunt?.kills ?? 0);
          return v > 0 ? v : null;
        },
        false,
        week ? (a) => a.hunt?.killsWeekAt?.get(week) ?? 0 : undefined,
      );
    const zone = opts.zone ?? DEFAULT_HUNT_ZONE;
    // 11/16 난이도 첫 사냥터면 옛 난이도 판 기록도 합친다 (더 짧은 쪽 — Redis는 옛 판을 그 사냥터 판에 합쳐 둔다)
    const legacy = legacyHuntBoard(zone);
    const of = (a: Acct, z: string) => (week ? a.hunt?.bestWeek.get(`${z}|${week}`) : a.hunt?.best.get(z)) ?? Infinity;
    return this.board(
      limit,
      me,
      (a) => {
        const v = Math.min(of(a, zone), legacy ? of(a, legacy) : Infinity);
        return v === Infinity ? null : v;
      },
      true,
    );
  }

  async huntCleared(id: string, difficulty: string): Promise<boolean> {
    const best = this.accts.get(id)?.hunt?.best;
    return !!best && (best.has(difficulty) || best.has(`clear:${difficulty}`));
  }

  async enter(id: string, profile: Profile, now: number): Promise<boolean> {
    // 이름은 이름 색인과 함께 등록한다 (다른 계정이 쓰는 이름이면 저장하지 않는다). 휴면 재설정은 여기서 하지 않는다
    if (profile.name) this.claimNow(id, profile.name, now, true);
    const a = this.acct(id);
    a.color ??= profile.color || null;
    a.body ??= profile.body || null;
    // 11/26 처음 입장한 시각을 이번에 처음 남겼으면 새 계정 (Redis HSETNX와 같다)
    const created = a.createdAt == null;
    a.createdAt ??= now;
    return created;
  }

  /** 달(YYYYMM) 기록. 없으면 만든다 */
  private month(a: Acct, month: string): Map<string, number> {
    const cal = (a.calendar ??= new Map());
    let m = cal.get(month);
    if (!m) cal.set(month, (m = new Map()));
    return m;
  }

  /** 달력 개편 전 출석(마지막 출석일·연속 일수)을 도장으로 옮긴다 (한 번만) */
  private initCalendar(a: Acct): void {
    if (a.calInit) return;
    a.calInit = true;
    for (const d of legacyAttendDays(a.lastAttend, a.streak)) {
      const m = this.month(a, d.slice(0, 6));
      if (!m.has(d.slice(6))) m.set(d.slice(6), 0);
    }
  }

  async attendCalendar(id: string, month: string): Promise<CalendarMonthRecord> {
    const a = this.accts.get(id);
    if (!a) return { days: {}, monthBonus: null, tiers: {} };
    this.initCalendar(a);
    const m = a.calendar?.get(month) ?? new Map<string, number>();
    return {
      days: Object.fromEntries([...m].filter(([k]) => !k.startsWith("_"))),
      monthBonus: m.has("_month") ? m.get("_month")! : null,
      tiers: { ...(a.attendTiers?.get(month) ?? {}) },
    };
  }

  async grantAttendTier(id: string, month: string, tierDays: number, itemId: string, slot: CosmeticSlot, termMs: number | null, now: number): Promise<boolean> {
    // await 없이 확인·기록·지급을 한 번에 (accounts-redis.ts TIER_LUA와 같은 규칙)
    const a = this.accts.get(id);
    if (!a) return false;
    this.initCalendar(a);
    const stamped = [...(a.calendar?.get(month)?.keys() ?? [])].filter((k) => !k.startsWith("_")).length;
    if (stamped < tierDays) return false;
    const tiers = (a.attendTiers ??= new Map());
    const got = tiers.get(month) ?? {};
    if (got[String(tierDays)]) return false;
    tiers.set(month, { ...got, [String(tierDays)]: itemId });
    this.prune(a, now);
    const cur = a.look.get(slot);
    const wearing = cur?.itemId === itemId && cur.until > now;
    const had = wearing ? cur.until : (this.stashOf(a).get(itemId) ?? 0);
    const until = tierUntil(termMs, had, now);
    if (until > had) {
      if (wearing) a.look.set(slot, { itemId, until });
      else this.stashOf(a).set(itemId, until);
    }
    return true;
  }

  /** 주간 1위 보상 지급 표시 (mark → 계정). accounts-redis.ts CHAMP_LUA의 champ:paid와 같다 */
  private champMarks = new Map<string, string>();
  /** 지갑 전용으로 준 1위 보상: mark → 지갑에 들어간 포인트 (Redis champ:wallet) */
  private champWallet = new Map<string, number>();
  /** 한 번짜리 정리 표시 (Redis fix:{tag}) — until = "running" 저절로 풀리는 시각 (null = 영구) */
  private onceFlags = new Map<string, { value: string; until: number | null }>();
  /** 한 번짜리 정리로 처리한 계정 (Redis fix:{tag}:acct) */
  private onceAccts = new Map<string, Map<string, number>>();

  async grantChamp(id: string, mark: string, itemId: string, slot: CosmeticSlot, until: number, points: number, now: number): Promise<boolean> {
    // await 없이 확인·표시·지급을 한 번에 (accounts-redis.ts CHAMP_LUA와 같은 규칙)
    if (this.champMarks.has(mark)) return false;
    this.champMarks.set(mark, id);
    const a = this.acct(id);
    this.prune(a, now);
    // 전용 모자는 늘 하나만: 다른 전용 꾸미기는 가방·벗어 둔 꾸미기에서 거두고, 입고 있었으면 새 모자로 갈아입힌다
    const others = CHAMP_ITEM_IDS.filter((x) => x !== itemId);
    for (const o of others) {
      a.inv.delete(o);
      this.stashOf(a).delete(o);
    }
    const cur = a.look.get(slot);
    const swapIn = !!cur && others.includes(cur.itemId);
    const wearing = cur?.itemId === itemId && cur.until > now;
    const had = wearing ? cur.until : (this.stashOf(a).get(itemId) ?? 0);
    if (swapIn) {
      a.look.set(slot, { itemId, until: Math.max(until, had) });
      this.stashOf(a).delete(itemId);
    } else if (until > had) {
      if (wearing) a.look.set(slot, { itemId, until });
      else this.stashOf(a).set(itemId, until);
    }
    // 포인트는 지갑에만 (모은 포인트·포인트 랭킹엔 넣지 않는다). 들어간 양은 지갑 전용 표시로 남긴다 (accounts-redis.ts CHAMP_LUA와 같은 규칙)
    let got = 0;
    if (points > 0) {
      const before = a.points;
      a.points = Math.min(WALLET_MAX, before + points);
      got = a.points - before;
      if (got > 0) {
        a.lifetime ??= before;
        this.stat(a, kstDay(now), "earn:champ", got);
      }
    }
    this.champWallet.set(mark, got);
    return true;
  }

  async walletGrant(id: string, points: number, stat: string, now: number, rent: readonly WalletRent[] = []): Promise<number> {
    // await 없이 한 번에 (accounts-redis.ts WALLET_GRANT_LUA와 같은 규칙)
    const a = this.acct(id);
    this.prune(a, now);
    for (const r of rent) {
      const cur = a.look.get(r.slot);
      const wearing = cur?.itemId === r.itemId && cur.until > now;
      const had = wearing ? cur.until : (this.stashOf(a).get(r.itemId) ?? 0);
      if (r.until <= had) continue;
      if (wearing) a.look.set(r.slot, { itemId: r.itemId, until: r.until });
      else this.stashOf(a).set(r.itemId, r.until);
    }
    if (points <= 0) return 0;
    const before = a.points;
    a.points = Math.min(WALLET_MAX, before + points);
    const got = a.points - before;
    if (got > 0) {
      // 지갑에만 (모은 포인트·포인트 랭킹엔 넣지 않는다)
      a.lifetime ??= before;
      this.stat(a, kstDay(now), stat, got);
    }
    return got;
  }

  async revokeChamp(id: string, itemIds: readonly string[]): Promise<void> {
    const a = this.accts.get(id);
    if (!a) return;
    for (const x of itemIds) {
      a.inv.delete(x);
      this.stashOf(a).delete(x);
    }
    for (const [slot, e] of a.look) if (itemIds.includes(e.itemId)) a.look.delete(slot);
  }

  async champPaid(marks: readonly string[]): Promise<(string | null)[]> {
    return marks.map((m) => this.champMarks.get(m) ?? null);
  }

  async legacyChampMarks(): Promise<{ mark: string; accountId: string }[]> {
    return [...this.champMarks].filter(([mark]) => !this.champWallet.has(mark)).map(([mark, accountId]) => ({ mark, accountId }));
  }

  async unrankOnce(tag: string, id: string, amount: number): Promise<{ before: number; after: number } | null> {
    // await 없이 확인·차감·표시를 한 번에 (accounts-redis.ts UNRANK_LUA와 같은 규칙)
    let done = this.onceAccts.get(tag);
    if (!done) this.onceAccts.set(tag, (done = new Map()));
    if (done.has(id)) return null;
    const a = this.accts.get(id);
    if (!a) {
      done.set(id, 0);
      return { before: 0, after: 0 };
    }
    const before = a.lifetime ?? a.points;
    const after = Math.max(0, before - Math.max(0, Math.floor(amount)));
    a.lifetime = after;
    done.set(id, before - after);
    return { before, after };
  }

  private onceNow(tag: string): string | null {
    const v = this.onceFlags.get(tag);
    if (v && v.until !== null && v.until <= Date.now()) this.onceFlags.delete(tag);
    return this.onceFlags.get(tag)?.value ?? null;
  }

  async onceGet(tag: string): Promise<string | null> {
    return this.onceNow(tag);
  }

  async onceBegin(tag: string, ttlSec: number): Promise<string | null> {
    // await 없이 확인·표시를 한 번에 (Redis SET NX와 같은 규칙)
    const cur = this.onceNow(tag);
    if (cur !== null) return cur;
    this.onceFlags.set(tag, { value: "running", until: Date.now() + ttlSec * 1000 });
    return null;
  }

  async onceEnd(tag: string, value: string | null): Promise<void> {
    if (value === null) this.onceFlags.delete(tag);
    else this.onceFlags.set(tag, { value, until: null });
  }

  async claimAttend(id: string, ipHash: string, day: string, yesterday: string, monthDays: number, needTicks: number): Promise<AttendClaim> {
    const a = this.acct(id);
    this.initCalendar(a);
    const m = this.month(a, day.slice(0, 6));
    const dd = day.slice(6);
    if (a.lastAttend === day) {
      if (!m.has(dd)) m.set(dd, 0);
      return { ok: false, reason: "already" };
    }
    const stayTicks = a.earnDay === day ? (a.earned.get("_stay") ?? 0) : 0;
    if (stayTicks < needTicks) return { ok: false, reason: "stay", stayTicks };
    a.streak = a.lastAttend === yesterday ? a.streak + 1 : 1;
    a.lastAttend = day;

    // 11/18 같은 IP에서 포인트 받는 계정 수 한도는 없앴다 (accounts-redis.ts CLAIM_LUA와 같다)
    const paid = true;
    const earned = { daily: 0, streak: 0, monthly: 0 };
    if (paid) {
      earned.daily = this.credit(a, "attend", day);
      if (a.streak % 7 === 0) earned.streak = this.credit(a, "streak", day);
    }
    m.set(dd, earned.daily + earned.streak);
    const stamped = [...m.keys()].filter((k) => !k.startsWith("_")).length;
    if (paid && !m.has("_month") && stamped >= monthDays) {
      earned.monthly = this.credit(a, "monthly", day);
      m.set("_month", earned.monthly);
    }
    return { ok: true, earned, streak: a.streak };
  }

  /**
   * 11번 선물 받기 (MemoryGifts가 부른다): 포인트(지갑 상한에서 잘림, 지갑에만 — 모은 포인트·포인트 랭킹엔 넣지 않는다)와 아이템을 가방에 넣는다.
   * accounts-redis.ts가 아니라 gifts.ts의 Lua(GIFT_CLAIM_LUA)와 같은 규칙. 실제로 들어간 포인트를 돌려준다
   */
  deposit(id: string, points: number, items: readonly GiftItem[], now: number): number {
    const a = this.acct(id);
    const before = a.points;
    a.points = Math.min(WALLET_MAX, a.points + Math.max(0, points));
    const got = a.points - before;
    if (got > 0) {
      a.lifetime ??= before; // 개편 전 계정은 받기 전 잔액에서 시작 (선물 몫은 빼고)
      this.stat(a, kstDay(now), "earn:gift", got);
    }
    this.prune(a, now);
    for (const { itemId, count, term } of items) {
      // 12/2 재료·요리 선물은 MemoryGifts.claim이 가방·요리 칸에 넣는다 — 여기선 경제 통계(gift:mat·gift:food)만
      const k = giftKindOf(itemId);
      if (k.kind !== "item") {
        if (count > 0) this.stat(a, kstDay(now), `gift:${k.kind}`, count);
        continue;
      }
      const slot = term ? itemById(itemId)?.slot : undefined;
      if (!term || !slot) {
        if (count > 0) a.inv.set(itemId, (a.inv.get(itemId) ?? 0) + count);
        continue;
      }
      // 기간 선물(꾸미기): 입고 있으면 그 자리, 아니면 벗어 둔 꾸미기의 만료 시각을 늘린다 (lib/store/gifts.ts GIFT_CLAIM_LUA와 같은 규칙)
      const cur = a.look.get(slot);
      const had = cur?.itemId === itemId ? cur.until : (this.stashOf(a).get(itemId) ?? 0);
      const until = giftTermUntil(term, had, now);
      if (until <= had) continue;
      if (cur?.itemId === itemId) a.look.set(slot, { itemId, until });
      else this.stashOf(a).set(itemId, until);
    }
    return got;
  }

  async setCode(id: string, codeHash: string): Promise<void> {
    const a = this.acct(id);
    if (a.codeHash) this.codes.delete(a.codeHash);
    a.codeHash = codeHash;
    this.codes.set(codeHash, id);
  }

  async findByCode(codeHash: string): Promise<string | null> {
    return this.codes.get(codeHash) ?? null;
  }

  async buy(
    id: string,
    itemId: string,
    price: number,
    opts: { unique?: boolean; now?: number } = {},
  ): Promise<"ok" | "insufficient" | "owned"> {
    const a = this.acct(id);
    const now = opts.now ?? Date.now();
    const wearing = [...a.look.values()].some((e) => e.itemId === itemId && e.until > now);
    const stashed = (this.stashOf(a).get(itemId) ?? 0) > now;
    if (opts.unique && ((a.inv.get(itemId) ?? 0) > 0 || wearing || stashed)) return "owned";
    if (a.points < price) return "insufficient";
    a.points -= price;
    this.stat(a, kstDay(now), "spend:shop", price);
    a.inv.set(itemId, (a.inv.get(itemId) ?? 0) + 1);
    return "ok";
  }

  async grantTerm(id: string, itemId: string, ms: number, now: number): Promise<"ok" | "owned"> {
    const a = this.acct(id);
    const slot = itemById(itemId)?.slot;
    if (!slot) return "owned";
    this.prune(a, now);
    const cur = a.look.get(slot);
    const wearing = cur?.itemId === itemId && cur.until > now;
    const had = wearing ? cur!.until : (this.stashOf(a).get(itemId) ?? 0);
    if (had >= PERMANENT_UNTIL) return "owned";
    const until = Math.min(PERMANENT_UNTIL, Math.max(had, now) + ms);
    if (wearing) a.look.set(slot, { itemId, until });
    else this.stashOf(a).set(itemId, until);
    return "ok";
  }

  async consume(id: string, itemId: string): Promise<boolean> {
    return this.take(this.acct(id), itemId);
  }

  async equip(id: string, itemId: string, slot: CosmeticSlot, until: number, now: number): Promise<boolean> {
    const a = this.acct(id);
    this.prune(a, now);
    // 11/22 이미 영구로 가진 꾸미기면 이용권을 쓰지 않고 영구 그대로 입힌다 (accounts-redis.ts EQUIP_LUA와 같다)
    const cur = a.look.get(slot);
    if (cur?.itemId === itemId && cur.until >= PERMANENT_UNTIL) return true;
    const had = this.stashOf(a).get(itemId) ?? 0;
    if (had >= PERMANENT_UNTIL) {
      this.putOn(a, slot, { itemId, until: had });
      return true;
    }
    if (!this.take(a, itemId)) return false;
    // 11/22 기간제로 가진 것(입었든 벗어 뒀든)이면 남은 기간에 이용 기간을 더한다 (accounts-redis.ts EQUIP_LUA와 같다 — 줄지 않는다)
    const left = Math.max(had, cur?.itemId === itemId ? cur.until : 0);
    this.putOn(a, slot, { itemId, until: left > now ? Math.min(PERMANENT_UNTIL, left + (until - now)) : until });
    return true;
  }

  async wear(id: string, itemId: string, slot: CosmeticSlot, now: number): Promise<boolean> {
    const a = this.accts.get(id);
    if (!a) return false;
    this.prune(a, now);
    const until = this.stashOf(a).get(itemId);
    if (until === undefined) return false;
    this.putOn(a, slot, { itemId, until });
    return true;
  }

  async setTitle(id: string, titleId: string | null): Promise<void> {
    const a = this.acct(id);
    // 칭호는 꾸미기 부위가 아니지만 같은 착용 칸 지도에 "title"로 둔다 (Redis의 착용 해시 필드와 같다)
    if (titleId) a.look.set(TITLE_FIELD, { itemId: titleId, until: PERMANENT_UNTIL });
    else a.look.delete(TITLE_FIELD);
  }

  async wornTitle(id: string, now: number): Promise<string | null> {
    const t = this.accts.get(id)?.look.get(TITLE_FIELD);
    return t && t.until > now ? t.itemId : null;
  }

  async setPerkTitle(id: string, titleId: string | null): Promise<void> {
    this.acct(id).ptitle = titleId;
  }

  async perkTitle(id: string, now: number): Promise<{ id: string | null; raw: string | null | undefined }> {
    const raw = this.accts.get(id)?.ptitle;
    return raw !== undefined ? { id: raw, raw } : { id: await this.wornTitle(id, now), raw: undefined };
  }

  async unequip(id: string, slot: CosmeticSlot, now: number): Promise<boolean> {
    const a = this.accts.get(id);
    if (!a) return false;
    this.prune(a, now);
    const cur = a.look.get(slot);
    if (!cur) return false;
    a.look.delete(slot);
    this.stashOf(a).set(cur.itemId, cur.until);
    return true;
  }

  async placeDecor(
    id: string,
    graveId: string,
    _channel: number,
    itemId: string,
    until: number,
    now: number,
  ): Promise<GraveDecor[] | "no_item" | null> {
    const graves = this.graves();
    if (!graves.hasGrave(graveId)) return null;
    if (!this.take(this.acct(id), itemId)) return "no_item";
    return graves.applyDecor(graveId, itemId, until, now);
  }

  async putGraveUsing(id: string, itemId: string, grave: Grave, mustExist = false): Promise<boolean | "gone"> {
    if (mustExist && !this.graves().hasSync(grave.id)) return "gone";
    if (!this.take(this.acct(id), itemId)) return false;
    this.graves().putSync(grave);
    return true;
  }

  async adjustPoints(id: string, delta: number): Promise<number | null> {
    const a = this.accts.get(id);
    if (!a) return null;
    const before = a.points;
    a.points = Math.min(WALLET_MAX, Math.max(0, a.points + delta));
    // 지갑만 (모은 포인트·포인트 랭킹엔 넣지 않는다, accounts-redis.ts ADJUST_LUA와 같은 규칙)
    if (a.points > before) a.lifetime ??= before;
    if (a.points > before) this.stat(a, kstDay(), "earn:admin", a.points - before);
    if (a.points < before) this.stat(a, kstDay(), "spend:admin", before - a.points);
    return a.points;
  }

  async addGrave(id: string, graveId: string): Promise<void> {
    this.acct(id).graves.add(graveId);
  }

  async removeGrave(id: string, graveId: string): Promise<void> {
    this.acct(id).graves.delete(graveId);
  }

  async pushActivity(id: string, item: ActivityItem): Promise<void> {
    const a = this.acct(id);
    a.activity = [item, ...(a.activity ?? [])].slice(0, ACTIVITY_KEEP);
  }

  async activity(id: string): Promise<{ items: ActivityItem[]; lastSeenAt: number }> {
    const a = this.accts.get(id);
    return { items: [...(a?.activity ?? [])], lastSeenAt: a?.activitySeen ?? 0 };
  }

  async seeActivity(id: string, at: number): Promise<number> {
    const a = this.acct(id);
    a.activitySeen = Math.max(a.activitySeen ?? 0, at);
    return a.activitySeen;
  }

  /** 12/12 이름이 실제로 바뀌었을 때만 이력 한 줄 (accounts-redis.ts histPush Lua와 같다) */
  private pushNameHist(a: Acct, at: number, from: string | null, to: string, by: NameHistEntry["by"], adminName?: string): void {
    if (from === to) return;
    const e: NameHistEntry = { at, from, to, by, ...(by === "admin" && adminName ? { adminName } : {}) };
    a.nameHist = [e, ...(a.nameHist ?? [])].slice(0, NAME_HIST_KEEP);
  }

  async nameHistory(id: string): Promise<NameHistEntry[]> {
    return (this.accts.get(id)?.nameHist ?? []).map((e) => ({ ...e }));
  }

  async changeName(id: string, name: string, now: number, price: number, cooldownMs: number, by?: NameChangeBy): Promise<NameChangeResult> {
    const a = this.acct(id);
    if (a.nameChangedAt && now < a.nameChangedAt + cooldownMs) return { ok: false, reason: "cooldown", nextAllowedAt: a.nameChangedAt + cooldownMs };
    const key = nameKey(name);
    if (!this.canTake(key, id, now)) return { ok: false, reason: "taken" };
    const cost = a.nameChanges ? price : 0;
    if (a.points < cost) return { ok: false, reason: "points" };
    a.points -= cost;
    if (cost) {
      a.ledger = [{ at: now, amount: -cost, reason: "name" }, ...(a.ledger ?? [])].slice(0, 100);
      this.stat(a, kstDay(now), "spend:name", cost);
    }
    this.takeName(a, key, id);
    this.pushNameHist(a, now, a.name, name, by ? "admin" : "self", by?.admin);
    a.name = name;
    a.nameChangedAt = now;
    a.nameChanges = (a.nameChanges ?? 0) + 1;
    return { ok: true, cost };
  }

  // ── 닉네임 중복 금지 (이름 색인). accounts-redis.ts의 NAME_FNS·CLAIM_NAME_LUA·VISIT_LUA·INDEX_NAME_LUA와 같은 규칙 ──

  /** 마지막 접속(입장·머무르기·처음 입장 중 가장 늦은 것)이 DORMANT_MS보다 오래면 휴면. 기록이 없으면 휴면이 아니다 */
  private dormant(a: Acct | undefined, now: number): boolean {
    const last = a ? Math.max(a.seenAt ?? 0, a.presenceAt ?? 0, a.createdAt ?? 0) : 0;
    return last > 0 && now - last > DORMANT_MS;
  }

  /** 비었거나 내 것이거나 점유자가 휴면이면 가질 수 있다 */
  private canTake(key: string, id: string, now: number): boolean {
    const owner = this.names.get(key);
    return !owner || owner === id || this.dormant(this.accts.get(owner), now);
  }

  /** 그 키를 차지한다: 내 옛 키는 풀고, 휴면 점유자에게서 가져오면 그 계정의 nameKey를 지운다 */
  private takeName(a: Acct, key: string, id: string): void {
    if (a.nameKey && a.nameKey !== key && this.names.get(a.nameKey) === id) this.names.delete(a.nameKey);
    const owner = this.names.get(key);
    const prev = owner && owner !== id ? this.accts.get(owner) : undefined;
    if (prev?.nameKey === key) prev.nameKey = undefined;
    this.names.set(key, id);
    a.nameKey = key;
    a.nameDup = false;
    a.renameRequired = false;
  }

  private claimNow(id: string, name: string, now: number, onlyEmpty: boolean): NameClaimResult {
    const key = nameKey(name);
    const cur = this.accts.get(id);
    if (cur?.name && (onlyEmpty || !cur.renameRequired)) return cur.nameKey === key ? "ok" : "has";
    if (!this.canTake(key, id, now)) return "taken";
    const a = this.acct(id);
    this.takeName(a, key, id);
    // 12/12 이름이 없던 계정 = 처음 정함, 휴면 뒤 다시 정함 = 본인
    this.pushNameHist(a, now, a.name, name, a.name ? "self" : "init");
    a.name = name;
    a.seenAt = now;
    return "ok";
  }

  /** 옛 계정 이름을 색인에 채운다 (이미 다른 계정이 차지했으면 이름은 그대로 두고 nameDup 표시만) */
  private indexName(a: Acct, id: string, now: number): "indexed" | "dup" | "none" {
    if (!a.name || a.nameKey || a.renameRequired) return "none";
    const key = nameKey(a.name);
    if (!this.canTake(key, id, now)) {
      a.nameDup = true;
      return "dup";
    }
    this.takeName(a, key, id);
    return "indexed";
  }

  async nameOwner(key: string, now: number): Promise<string | null> {
    const owner = this.names.get(key);
    return owner && !this.dormant(this.accts.get(owner), now) ? owner : null;
  }

  async claimName(id: string, name: string, now: number): Promise<NameClaimResult> {
    return this.claimNow(id, name, now, false);
  }

  async visit(id: string, now: number, touch: boolean): Promise<VisitResult> {
    const a = touch ? this.acct(id) : this.accts.get(id);
    if (!a) return { renameRequired: false };
    if (a.name && !a.renameRequired && this.dormant(a, now)) {
      if (a.nameKey && this.names.get(a.nameKey) === id) this.names.delete(a.nameKey);
      a.nameKey = undefined;
      a.nameDup = false;
      a.renameRequired = true;
    }
    if (!a.renameRequired) {
      if (touch) a.seenAt = now;
      this.indexName(a, id, now);
    }
    return { renameRequired: a.renameRequired ?? false };
  }

  async reindexNames(cursor: string, count: number, now: number): Promise<{ next: string; indexed: number; dup: number }> {
    const all = [...this.accts];
    const start = Number(cursor) || 0;
    const end = start + count;
    let indexed = 0;
    let dup = 0;
    for (const [id, a] of all.slice(start, end)) {
      const r = this.indexName(a, id, now);
      if (r === "indexed") indexed++;
      else if (r === "dup") dup++;
    }
    return { next: end >= all.length ? "0" : String(end), indexed, dup };
  }

  async setTutorialDone(id: string): Promise<void> {
    this.acct(id).tutorialDone = true;
  }

  async setPrologueSeen(id: string): Promise<void> {
    const a = this.acct(id);
    // 12/3 보안: 옛 계정(첫 방문 안내 끝·도감 읽고 받기 함)은 새 계정으로 바뀌지 않는다 (accounts-redis PROLOGUE_SEEN_LUA와 같은 규칙)
    if (a.tutorialDone || (a.storyClaimed ?? 0) !== 0) return;
    a.prologueSeen = true;
  }

  async setStory1Beat(id: string, beat: Story1Beat): Promise<void> {
    const a = this.acct(id);
    a.story1 = (a.story1 ?? 0) | STORY1_BIT[beat];
  }

  async setStoryBeat(id: string, ch: StoryCh, beat: StoryBeat): Promise<void> {
    const a = this.acct(id);
    const seen: [number, number, number] = [...(a.storySeen ?? [0, 0, 0])] as [number, number, number];
    seen[ch - 2] |= storyBit(ch, beat);
    a.storySeen = seen;
  }

  async storyOp(id: string, op: StoryOp, n = 1): Promise<{ changed: boolean; done: 0 | StoryCh }> {
    const a = this.acct(id);
    const r = applyStory(!!a.prologueSeen, { ...EMPTY_STORY, ...a.story }, op, n);
    if (r.changed) a.story = r.rec;
    return { changed: r.changed, done: r.done };
  }

  async storyRead(id: string, ch: StoryReadCh, now: number): Promise<void> {
    const a = this.acct(id);
    a.storyReadAt = { ...a.storyReadAt, [ch]: now };
  }

  async storyClaim(id: string, ch: StoryReadCh, now: number): Promise<boolean> {
    const a = this.acct(id);
    const bit = 1 << ch;
    if (!canClaimStory(!!a.prologueSeen, a.storyReadAt?.[ch], ((a.storyClaimed ?? 0) & bit) !== 0, now)) return false;
    a.storyClaimed = (a.storyClaimed ?? 0) | bit;
    return true;
  }

  async storyCampLocked(id: string): Promise<boolean> {
    const a = this.accts.get(id);
    // 막 가입해 프롤로그 전인 계정(안내 전)도 새 계정 — 입장 토큰은 프롤로그보다 먼저 받는다
    return !!a && storyCampLocked(storyFreshAcct(!!a.prologueSeen, !!a.tutorialDone, a.createdAt ?? 0), { ...EMPTY_STORY, ...a.story });
  }

  // ── 11/18 리텐션 받기 (accounts-redis.ts PATH_LUA·FIRST_STEP_LUA·FIRST_CLAIM_LUA·TODO_LUA와 같은 규칙) ──

  async claimGiftPath(id: string, day: string, expect: number, grant: PathGrant, now: number): Promise<PathClaim> {
    const a = this.acct(id);
    if ((a.gp ?? 0) !== expect) return { ok: false, reason: "stale" };
    a.gp = expect + grant.count;
    a.gpDay = day;
    if (grant.pend.length) a.gpPot = grant.pend.join(",");
    for (const [itemId, slot] of grant.wear) {
      const cur = a.look.get(slot);
      if (cur?.itemId === itemId) {
        if (cur.until < grant.until) a.look.set(slot, { itemId, until: grant.until });
      } else {
        const st = this.stashOf(a);
        if ((st.get(itemId) ?? 0) < grant.until) st.set(itemId, grant.until);
      }
    }
    for (const it of grant.items) a.inv.set(it.itemId, (a.inv.get(it.itemId) ?? 0) + it.count);
    void now;
    return { ok: true };
  }

  async clearPathPotions(id: string): Promise<void> {
    this.acct(id).gpPot = null;
  }

  async markPathSeen(id: string, day: string): Promise<void> {
    this.acct(id).gpSeen = day;
  }

  async markFirstStep(id: string, bit: number): Promise<{ mask: number; fresh: boolean } | null> {
    const a = this.acct(id);
    if (a.fsDone) return null;
    const fresh = ((a.fs ?? 0) & bit) === 0;
    a.fs = (a.fs ?? 0) | bit;
    return { mask: a.fs, fresh };
  }

  async claimFirstSteps(id: string, day: string, all: number, item: { itemId: string; count: number }, now: number): Promise<number> {
    const a = this.acct(id);
    if (a.fsDone) return -1;
    // 11/29 지금 칸이 모두 켜졌는지만 (뺀 칸 비트가 켜진 옛 계정도 받게)
    if (((a.fs ?? 0) & all) !== all) return -2;
    a.fsDone = true;
    a.inv.set(item.itemId, (a.inv.get(item.itemId) ?? 0) + item.count);
    void day;
    void now;
    return 1;
  }

  async claimTodo(id: string, day: string, which: number, field: string, need: number, now: number): Promise<number> {
    const a = this.acct(id);
    this.today(a, day);
    const bit = which === 3 ? TODO_BONUS_BIT : 1 << which;
    const mask = a.earned.get(TODO_CLAIM_FIELD) ?? 0;
    if (mask & bit) return -1;
    if (which === 3 ? (mask & 7) !== 7 : (a.earned.get(field) ?? 0) < need) return -2;
    a.earned.set(TODO_CLAIM_FIELD, mask | bit);
    void now;
    if (which === 3) return (a.todoStamps = (a.todoStamps ?? 0) + 1);
    return 1;
  }

  async economy(days: string[]): Promise<{ date: string; fields: Record<string, number> }[]> {
    return days.map((date) => ({ date, fields: Object.fromEntries(this.econ.get(date) ?? []) }));
  }

  async walletTotals(exclude: string | null = null): Promise<{ wallets: number; accounts: number }> {
    const all = [...this.accts].filter(([id, a]) => id !== exclude && (a.points > 0 || (a.lifetime ?? 0) > 0)).map(([, a]) => a);
    return { wallets: all.reduce((n, a) => n + a.points, 0), accounts: all.length };
  }

  async summaries(ids: readonly string[]): Promise<(AccountSummary | null)[]> {
    return ids.map((id) => {
      const a = this.accts.get(id);
      return a ? summaryOf(id, a) : null;
    });
  }

  /** Redis SCAN과 같은 약속: cursor = 다음에 볼 순번, 끝이면 "0" */
  async scanAccounts(cursor: string, count: number): Promise<{ next: string; accounts: AccountSummary[] }> {
    const all = [...this.accts];
    const start = Number(cursor) || 0;
    const end = start + Math.max(1, count);
    return { next: end >= all.length ? "0" : String(end), accounts: all.slice(start, end).map(([id, a]) => summaryOf(id, a)) };
  }

  async scanIds(cursor: string, count: number): Promise<{ next: string; ids: string[] }> {
    const all = [...this.accts.keys()];
    const start = Number(cursor) || 0;
    const end = start + Math.max(1, count);
    return { next: end >= all.length ? "0" : String(end), ids: all.slice(start, end) };
  }

  /** 31번 운영자 계정: 잔액을 to까지 채운다 (적립이 아니라 모은 포인트·랭킹·경제 통계와 무관). 없는 계정이면 false */
  staffFill(id: string, to: number): boolean {
    const a = this.accts.get(id);
    if (!a) return false;
    if (a.points < to) a.points = to;
    return true;
  }

  /** 31번 운영자 전용 꾸미기를 영구로 채운다 (lib/store/staff.ts GRANT_LUA와 같은 규칙). 새로 채운 수, 없는 계정이면 -1 */
  staffGrant(id: string, items: readonly { itemId: string; slot: string }[], permUntil: number): number {
    const a = this.accts.get(id);
    if (!a) return -1;
    const stash = this.stashOf(a);
    let added = 0;
    for (const { itemId, slot } of items) {
      const cur = a.look.get(slot as CosmeticSlot);
      if (cur?.itemId === itemId) {
        if (cur.until < permUntil) {
          a.look.set(slot as CosmeticSlot, { itemId, until: permUntil });
          added++;
        }
      } else if ((stash.get(itemId) ?? 0) < permUntil) {
        stash.set(itemId, permUntil);
        added++;
      }
    }
    return added;
  }

  // ── 11/15 수집 의뢰 도장 교환소 (lib/forage/quests/store MemoryQuestStore가 부른다, 동기) ──

  questHas(id: string): boolean {
    return this.accts.has(id);
  }
  /** 가방에 1개 더하기 (flag면 1개로 둔다 — 가졌는지만 보는 표시) */
  questGive(id: string, itemId: string, flag: boolean): void {
    const a = this.accts.get(id);
    if (a) a.inv.set(itemId, flag ? 1 : (a.inv.get(itemId) ?? 0) + 1);
  }
  /** 이미 영구로 가진 꾸미기인지 (입었거나 벗어 둔 것) */
  questOwnsPermanent(id: string, itemId: string, slot: string, permUntil: number): boolean {
    const a = this.accts.get(id);
    if (!a) return false;
    const cur = a.look.get(slot as CosmeticSlot);
    return (cur?.itemId === itemId && cur.until >= permUntil) || (this.stashOf(a).get(itemId) ?? 0) >= permUntil;
  }

  // ── 46·25·30번 꾸미기 (MemoryStyle이 부른다, lib/store/style.ts). 모두 동기 → 한 번에 일어난다 ──

  /** 가방에서 1개 꺼내기 (없으면 false) */
  styleTake(id: string, itemId: string): boolean {
    return this.take(this.acct(id), itemId);
  }

  /** 포인트 내기 (모자라면 false). 사용 기록·경제 통계(spend:{분류})도 남긴다 */
  styleCharge(id: string, amount: number, reason: string, now: number): boolean {
    const a = this.acct(id);
    if (a.points < amount) return false;
    a.points -= amount;
    a.ledger = [{ at: now, amount: -amount, reason }, ...(a.ledger ?? [])].slice(0, 100);
    this.stat(a, kstDay(now), `spend:${spendCategory(reason)}`, amount);
    return true;
  }

  styleBody(id: string): string | null {
    return this.accts.get(id)?.body ?? null;
  }

  styleSetBody(id: string, body: string): void {
    this.acct(id).body = body;
  }

  // ── 12/3 눈싸움 배틀존 (lib/arena/store MemoryArena가 await 없이 부른다 — RedisArena Lua와 같은 규칙) ──
  /** 계정 있음(가입 시각이나 이름이 있다)·가입 시각(0 = 기록 전 옛 계정)·잔액. 없는 계정은 만들지 않는다 */
  arenaPeek(id: string): { exists: boolean; createdAt: number; points: number } {
    const a = this.accts.get(id);
    return { exists: !!a && (a.createdAt != null || a.name != null), createdAt: a?.createdAt ?? 0, points: a?.points ?? 0 };
  }
  /**
   * 포인트 움직임: amount > 0 넣기(지갑에만 — 상한에서 잘림, 모은 포인트·포인트 랭킹엔 넣지 않는다), < 0 빼기(모자라면 안 뺀다 → 0).
   * 사용 기록(넣은·뺀 양)·경제 통계(field)도. 실제로 움직인 양 (부호 없이)
   */
  arenaMove(id: string, amount: number, field: string, reason: string, now: number): number {
    const a = this.acct(id);
    const before = a.points;
    if (amount < 0) {
      if (before < -amount) return 0;
      a.points = before + amount;
    } else {
      a.points = Math.min(WALLET_MAX, before + amount);
      if (a.points > before) a.lifetime ??= before;
    }
    const got = Math.abs(a.points - before);
    if (got <= 0) return 0;
    a.ledger = [{ at: now, amount: a.points - before, reason }, ...(a.ledger ?? [])].slice(0, 100);
    this.stat(a, kstDay(now), field, got);
    return got;
  }
  /** 경제 통계 칸만 (포인트 걸기 소각 burn:arenaStake — 운영자 제외 규칙 그대로) */
  arenaStat(id: string, field: string, amount: number, now: number): void {
    if (amount > 0) this.stat(this.acct(id), kstDay(now), field, amount);
  }
  /** 개발 전용: 가입 시각을 바꾼다 (포인트 걸기 3일 조건 시험) */
  arenaDevAge(id: string, createdAt: number): void {
    this.acct(id).createdAt = createdAt;
  }

  /**
   * 30번 영구 꾸미기 받기 상태: 이미 영구면 "owned", 가방에 같은 이용권이 있으면 "ticket", 아니면 "ok".
   * apply면 영구로 바꾼다 — 입고 있으면 그대로 영구로, 아니면 벗어 둔 꾸미기에 영구로 넣는다 (lib/store/style.ts의 Lua와 같은 규칙)
   */
  stylePermanent(id: string, itemId: string, slot: CosmeticSlot, permUntil: number, now: number, apply: boolean): "ok" | "owned" | "ticket" {
    const a = this.acct(id);
    const stash = this.stashOf(a);
    const cur = a.look.get(slot);
    if ((cur?.itemId === itemId && cur.until >= permUntil) || (stash.get(itemId) ?? 0) >= permUntil) return "owned";
    if ((a.inv.get(itemId) ?? 0) > 0) return "ticket";
    if (!apply) return "ok";
    if (cur?.itemId === itemId && cur.until > now) a.look.set(slot, { itemId, until: permUntil });
    else stash.set(itemId, permUntil);
    // 11/22 산 기록 (되팔기 조건 — style.ts PERMANENT_LUA와 같다)
    (a.bought ??= new Set()).add(itemId);
    return "ok";
  }

  /** 12/17 기간제 사기 (style.ts TERM_LUA와 같은 규칙) */
  styleTerm(id: string, itemId: string, slot: CosmeticSlot, termMs: number, now: number, apply: boolean): "ok" | "owned" {
    const a = this.acct(id);
    const stash = this.stashOf(a);
    const cur = a.look.get(slot);
    const had = stash.get(itemId) ?? 0;
    if ((cur?.itemId === itemId && cur.until >= PERMANENT_UNTIL) || had >= PERMANENT_UNTIL) return "owned";
    if (!apply) return "ok";
    if (cur?.itemId === itemId && cur.until > now) a.look.set(slot, { itemId, until: Math.min(PERMANENT_UNTIL, cur.until + termMs) });
    else stash.set(itemId, Math.min(PERMANENT_UNTIL, Math.max(had, now) + termMs));
    return "ok";
  }
}

/** accounts-redis.ts summaryOf와 같은 규칙 */
function summaryOf(accountId: string, a: Acct): AccountSummary {
  const createdAt = a.createdAt ?? 0;
  return {
    accountId,
    name: a.name,
    createdAt,
    lastSeenAt: Math.max(a.seenAt ?? 0, a.presenceAt ?? 0, createdAt),
    points: a.points,
    renameRequired: !!a.renameRequired,
    hasCode: !!a.codeHash,
    stayMinutes: a.stayMin ?? 0,
    lifetimePoints: a.lifetime ?? a.points,
  };
}
