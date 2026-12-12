import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import { itemById, PERMANENT_UNTIL } from "@tomb/protocol";
import { WALLET_MAX } from "../economy";
import { FOOD_STACK_MAX, FOOD_TOTAL_MAX } from "../cooking/catalog";
import { ck } from "../cooking/store";
import { BAG_MAX, bagMaxOf, STACK_MAX } from "../forage/catalog";
import { lk as forageKeys } from "../forage/store";
import { giftBagNeeds, giftCountMax, giftKindOf, giftNeedsOf, giftPearls, giftRoomOk, GIFT_TICKET_HOLD_MAX, isTicketGiftKind, type TicketGiftKind } from "../giftKinds";
import { giftTermMs, type GiftEntry, type GiftItem, type GiftTerm } from "../types";
import { BAG_LEVEL_MAX } from "../forage/catalog";
import { STAMP_CAP } from "../forage/quests/catalog";
import { SNACK_HOLD_MAX } from "../sea/gull";
import { snackKey } from "../sea/gullStore";
import { questKey } from "../forage/quests/store";
import { raftKeys, farmKeys } from "../raft/store";
import { yachtBagKey } from "../yacht/bag";
import { yachtOwnerKey } from "../yacht/ownerKey";
import { styleKey } from "./style";
import { HOLDERS_KEY, titleAnnKey } from "./titleMarks";
import { memQueueAdd } from "./giftQueue";
import { econKeyFor, kstDay } from "./accounts";
import type { MemoryAccounts } from "./accounts-memory";
import { K } from "./keys";
import { ECON_TTL_SEC } from "./types";

// 11번 선물함. 관리자가 포인트·아이템을 쪽지와 함께 보내고, 유저는 선물함에서 읽기·받기·지우기.
//  - 전체 발송은 선물 하나(gifts:all)만 저장한다. 계정마다 복사하지 않고, 받거나 지울 때 그 계정의 상태(gifts:st:{id})만 생긴다
//    → 계정이 아무리 많아도 발송은 쓰기 1번.
//  - 전체 선물은 보낸 시각 이전에 처음 들어온 계정만 받을 수 있다 (새 계정을 만들어 같은 선물을 거듭 받지 못하게)
//  - 받기는 원자적으로 한 번만: 상태 필드가 이미 있으면(받음·지움) 거절한다. 포인트·가방 반영도 같은 연산에서
//  - 받지 않은 선물은 보낸 지 GIFT_KEEP_DAYS일이 지나면 사라진다
//  - 여러 계정에 보낸 선물(targets)은 같은 id로 계정마다 선물함에 넣고(target = 그 계정), 발송 기록·받은 수는 한 줄로 센다

export const GIFT_KEEP_DAYS = 30;
export const GIFT_KEEP_MS = GIFT_KEEP_DAYS * 86_400_000;
/** 계정별 상태 보관 (선물 보관 기간보다 하루 길게 → 지운·받은 전체 선물이 다시 살아나지 않는다) */
const STATE_TTL_SEC = (GIFT_KEEP_DAYS + 1) * 86_400;
/** 관리자 발송 기록 보관 개수 */
export const GIFT_LOG_KEEP = 200;

/**
 * 기간 선물(꾸미기)을 받은 뒤 만료 시각: 영구면 PERMANENT_UNTIL, 아니면 지금(또는 아직 남은 만료 시각)부터 그 기간만큼 늘린다.
 * had = 지금 가진 그 꾸미기의 만료 시각 (없으면 0). 이미 영구면 그대로
 */
export function giftTermUntil(term: GiftTerm, had: number, now: number): number {
  const ms = giftTermMs(term);
  if (ms === null) return PERMANENT_UNTIL;
  return Math.min(PERMANENT_UNTIL, Math.max(had, now) + ms);
}

/** 저장 형태. target = "all"(전체) 또는 받는 계정 id (여러 계정이면 첫 계정) */
export type GiftRecord = {
  id: string;
  from: string;
  note: string;
  points: number;
  items: GiftItem[];
  createdAt: number;
  expiresAt: number;
  target: string;
  /** 특정 계정에 보냈으면 그때의 닉네임 (관리자 기록 표시용, 여러 계정이면 첫 사람) */
  targetName: string | null;
  /** 여러 계정에 한 번에 보냈으면 받는 계정 id 전부 (발송 기록에만 남는다. 계정 선물함의 사본엔 없다) */
  targets?: string[];
  /** targets와 같은 순서의 그때 닉네임 (발송 기록에 받은 사람을 모두 보여 준다. 모르면 null) */
  targetNames?: (string | null)[];
};
/** 관리자 발송 기록 한 줄: 받은 계정 수 포함 */
export type GiftLogEntry = GiftRecord & { claims: number };

/**
 * bag·food = 12/2 채집 가방·요리 칸에 자리가 모자라 받지 않았다 (선물은 그대로 남는다).
 * 12/12 yacht = 요트 보관함 한 종류 상한 · baglv = 채집 가방이 이미 가장 넓다 · snack = 과자를 더 들 수 없다 · ticket = 무료 입장권을 더 들 수 없다
 */
export type GiftClaimFail = "gone" | "done" | "bag" | "food" | "yacht" | "baglv" | "snack" | "ticket";
export type GiftClaimResult = { ok: true; gift: GiftRecord; points: number } | { ok: false; reason: GiftClaimFail };

/** 12/2 메모리 구현이 재료·요리를 넣을 칸 (lib/store/index가 채집·요리 메모리 저장소로 잇는다 — 순환 import를 피하려고) */
export type GiftBagSide = {
  have(acct: string, id: string): number;
  total(acct: string): number;
  give(acct: string, id: string, n: number): void;
  /** 12/10 이 계정의 전체 한도 (채집 가방 — 상점 가방 확장. 없으면 기본 한도) */
  max?(acct: string): number;
};
/**
 * 12/12 메모리 구현이 「모든 아이템」 선물을 넣을 곳 (lib/store/index memGiftBags가 각 메모리 저장소로 잇는다 — Redis는 GIFT_CLAIM_LUA가 같은 키에).
 * 집 가구·사냥 물건은 대기 칸(lib/store/giftQueue)에 넣고 라우트가 곧바로 옮긴다
 */
export type GiftExtraDeps = {
  body(acct: string, body: string): void;
  title(acct: string, id: string): void;
  yacht: { have(acct: string, id: string): number; give(acct: string, id: string, n: number): void };
  stamp(acct: string, n: number, cap: number): void;
  bagLv: { get(acct: string): number; give(acct: string, n: number): void };
  snack: { have(acct: string, kind: string): number; give(acct: string, kind: string, n: number): void };
  ticket: { have(acct: string, kind: TicketGiftKind): number; give(acct: string, kind: TicketGiftKind, n: number): void };
};
/** pearl = 12/12 심해 진주 선물을 쌓아 둘 곳 (lib/rpg/store MemoryRpgStore.pendGiftPearlsNow — 받은 뒤 takeGiftPearls가 캐릭터로 옮긴다) */
export type GiftBagDeps = { bag: GiftBagSide; food: GiftBagSide; pearl?: (accountId: string, n: number) => void; extra?: GiftExtraDeps };

/** 12/12 무료 입장권 키 (좌대·양식장 — lib/raft/store가 살 때 먼저 쓴다) */
export const ticketFreeKey = (kind: TicketGiftKind, acct: string) => (kind === "farm" ? farmKeys : raftKeys).free(acct);

export interface GiftStore {
  /** 보내기 (전체·한 계정·여러 계정) + 발송 기록 */
  send(gift: GiftRecord): Promise<void>;
  /** 내 선물함: 보관 기간 안의 것 중 지우지 않은 것 (최신 먼저). acctCreatedAt = 계정이 처음 들어온 시각 (0 = 모름 → 전체 선물 없음) */
  inbox(accountId: string, acctCreatedAt: number, now: number): Promise<GiftEntry[]>;
  /** 받기 (한 번만, 포인트·아이템을 계정에 바로 넣는다). 없거나 만료·대상 아님이면 gone, 이미 받았거나 지웠으면 done */
  claim(accountId: string, giftId: string, acctCreatedAt: number, now: number): Promise<GiftClaimResult>;
  /** 12/12 받기 전에 그 선물 내용 보기 (내 것이고 보관 기간 안이면 — 받았는지는 보지 않는다. 받기 전 자리 확인용) */
  peek(accountId: string, giftId: string, acctCreatedAt: number, now: number): Promise<GiftRecord | null>;
  /** 지우기 (안 받은 선물이면 버려진다). 내 선물함에 없는 것이면 false */
  remove(accountId: string, giftId: string, acctCreatedAt: number, now: number): Promise<boolean>;
  /** 관리자 발송 기록 (최신 먼저) */
  log(limit: number): Promise<GiftLogEntry[]>;
  /**
   * 11/22 이 계정이 선물로 받은(받았을 수 있는) 영구 꾸미기 id — 산 기록 채우기(lib/resellBought)의 선물 근거.
   * 상태가 남은(31일) 선물 중 받음(c:) 또는 지움(d — 받고 지웠는지 모르면 받은 것으로 친다)이고, 내용(발송 기록·전체·계정 앞)에 영구 꾸미기가 있는 것
   */
  permGiftItems(accountId: string): Promise<Set<string>>;
  /** 랭킹 정리용: 선물 포인트가 모은 포인트·랭킹에도 들어가던 때(지갑 전용 표시 `w:` 없이) 받은 선물을 계정별로 (legacyGiftPoints) */
  legacyClaims(): Promise<LegacyGiftPoints>;
}

/** 지갑 전용으로 받은 표시 (상태 해시의 `w:{선물 id}` → 지갑에 들어간 포인트) */
export const walletField = (giftId: string) => `w:${giftId}`;

/** legacyGiftPoints 결과: 계정별 뺄 포인트 + 계산 내역 */
export type LegacyGiftPoints = {
  /** 계정 → 이전 방식으로 받은 선물 포인트 합 (선물에 적힌 포인트 기준 — 지갑 상한에서 잘렸는지는 기록이 없다) */
  perAccount: Map<string, number>;
  /** 받음 상태(c:)로 남은 이전 방식 받기 수 */
  claims: number;
  /** 받은 뒤 지운("d") 것으로 받은 수(gifts:claims)와 맞춰 확정한 받기 수 */
  deleted: number;
  /** 받은 뒤 지웠는지 확정하지 못한 받기 수 (전체 선물에서 지운 계정 중 일부만 받았던 경우 — 빼지 않는다) */
  ambiguous: number;
  /** 선물 내용(포인트)을 찾지 못한 받기 수 (빼지 않는다) */
  missing: number;
};

/**
 * 이전 방식(받을 때 모은 포인트·랭킹에도 더하던 때) 받은 선물 포인트를 계정별로 모은다. 메모리·Redis가 같은 계산을 쓴다.
 *  - 상태 "c:…"이고 지갑 전용 표시(w:)가 없으면 이전 방식 받기
 *  - 받은 뒤 지우면 상태가 "d"로 덮여 받았는지가 사라진다 → 선물마다 받은 수(claims)에서 c:·w: 로 확인된 수를 빼고 남은 수 k로 맞춘다:
 *    k = 0이면 지운 계정은 모두 안 받고 지운 것, k = (지갑 전용 표시 없이 지운 계정 수)면 모두 받고 지운 것, 그 밖이면 확정 못 함(ambiguous)
 * states = 계정 → 상태 해시, gifts = 선물 id → 내용, claimCounts = 선물 id → 받은 계정 수
 */
export function legacyGiftPoints(
  states: Map<string, Map<string, string>>,
  gifts: Map<string, GiftRecord>,
  claimCounts: Map<string, number>,
): LegacyGiftPoints {
  const out: LegacyGiftPoints = { perAccount: new Map(), claims: 0, deleted: 0, ambiguous: 0, missing: 0 };
  const add = (id: string, giftId: string) => {
    const g = gifts.get(giftId);
    if (!g) return void out.missing++;
    if (g.points > 0) out.perAccount.set(id, (out.perAccount.get(id) ?? 0) + g.points);
  };
  // 선물마다: 확인된 받기 수(c: 전부 + 지갑 전용 표시가 있는 d:), 지갑 전용 표시 없이 지운 계정
  const known = new Map<string, number>();
  const dropped = new Map<string, string[]>();
  for (const [id, st] of states) {
    for (const [field, v] of st) {
      if (field.startsWith("w:")) continue;
      const wallet = st.has(walletField(field));
      if (v.startsWith("c:") || (v === "d" && wallet)) known.set(field, (known.get(field) ?? 0) + 1);
      if (v.startsWith("c:") && !wallet) {
        out.claims++;
        add(id, field);
      } else if (v === "d" && !wallet) dropped.set(field, [...(dropped.get(field) ?? []), id]);
    }
  }
  for (const [giftId, ids] of dropped) {
    const k = Math.max(0, (claimCounts.get(giftId) ?? 0) - (known.get(giftId) ?? 0));
    if (k === 0) continue;
    if (k === ids.length) {
      out.deleted += ids.length;
      for (const id of ids) add(id, giftId);
    } else out.ambiguous += k;
  }
  return out;
}

/** 상태 해시(선물 id → c:시각 | d, w:…) + 선물 내용 → 받았을(수 있는) 선물의 영구 꾸미기 id (메모리·Redis 공용) */
export function permItemsOf(state: Map<string, string>, gifts: Map<string, GiftRecord>): Set<string> {
  const out = new Set<string>();
  for (const [field, v] of state) {
    if (field.startsWith("w:") || !(v.startsWith("c:") || v === "d")) continue;
    for (const it of gifts.get(field)?.items ?? []) if (it.term === "perm") out.add(it.itemId);
  }
  return out;
}

/** 계정마다 선물함에 넣을 사본: [받는 계정 id, 그 계정 앞 선물]. 여러 계정 선물은 target을 그 계정으로 바꾸고 목록은 뺀다 */
export function giftCopies(g: GiftRecord): [string, GiftRecord][] {
  if (!g.targets?.length) return [[g.target, g]];
  const { targets, ...one } = g;
  delete one.targetNames;
  return [...new Set(targets)].map((id) => [id, { ...one, target: id, targetName: null }]);
}

/** 이 계정이 받을 수 있는 선물인지 (보관 기간 안 + 대상) */
export function giftFor(g: GiftRecord, accountId: string, acctCreatedAt: number, now: number): boolean {
  if (g.expiresAt <= now) return false;
  if (g.target === "all") return acctCreatedAt > 0 && acctCreatedAt <= g.createdAt;
  return g.target === accountId;
}

const toEntry = (g: GiftRecord, state: string | undefined): GiftEntry => ({
  id: g.id,
  from: g.from,
  note: g.note,
  points: g.points,
  items: g.items,
  createdAt: g.createdAt,
  expiresAt: g.expiresAt,
  claimedAt: state?.startsWith("c:") ? Number(state.slice(2)) : null,
});
const newestFirst = (a: GiftEntry, b: GiftEntry) => b.createdAt - a.createdAt || a.id.localeCompare(b.id);

/** 12/12 「모든 아이템」 갈래별 묶음 (메모리 받기 · 라우트 자리 확인 공용) */
export function extraNeeds(items: readonly GiftItem[]) {
  const sum = (m: Map<string, number>) => [...m.values()].reduce((a, n) => a + n, 0);
  const ticket = new Map<TicketGiftKind, number>();
  for (const [k, n] of giftNeedsOf(items, "ticket")) if (isTicketGiftKind(k)) ticket.set(k, n);
  const out = {
    body: [...giftNeedsOf(items, "body").keys()],
    title: [...giftNeedsOf(items, "title").keys()],
    yacht: giftNeedsOf(items, "yacht"),
    stamp: sum(giftNeedsOf(items, "stamp")),
    baglv: sum(giftNeedsOf(items, "baglv")),
    snack: giftNeedsOf(items, "snack"),
    ticket,
    house: giftNeedsOf(items, "house"),
    rpg: giftNeedsOf(items, "rpg"),
  };
  return { ...out, any: !!(out.body.length || out.title.length || out.yacht.size || out.stamp || out.baglv || out.snack.size || ticket.size) };
}

// ── 메모리 (로컬) ──

export class MemoryGifts implements GiftStore {
  private all = new Map<string, GiftRecord>();
  private to = new Map<string, Map<string, GiftRecord>>();
  private state = new Map<string, Map<string, string>>();
  private sent: GiftRecord[] = [];
  private claims = new Map<string, number>();

  /** 받기는 계정 저장소(MemoryAccounts.deposit)에 포인트·아이템을 넣는다 (HMR로 바뀌어도 최신 것을 쓰게 함수로 받는다) */
  constructor(
    private accounts: () => MemoryAccounts,
    /** 12/2 재료·요리 선물을 넣을 곳 (없으면 재료·요리 선물은 받을 수 없다 — 시험에서 안 쓰는 경우) */
    private bags: (() => GiftBagDeps) | null = null,
  ) {}

  private find(accountId: string, giftId: string, created: number, now: number): GiftRecord | null {
    const g = this.all.get(giftId) ?? this.to.get(accountId)?.get(giftId);
    return g && giftFor(g, accountId, created, now) ? g : null;
  }

  async peek(accountId: string, giftId: string, created: number, now: number): Promise<GiftRecord | null> {
    return this.find(accountId, giftId, created, now);
  }

  async send(gift: GiftRecord): Promise<void> {
    if (gift.target === "all") this.all.set(gift.id, gift);
    else
      for (const [id, copy] of giftCopies(gift)) {
        let m = this.to.get(id);
        if (!m) this.to.set(id, (m = new Map()));
        m.set(gift.id, copy);
      }
    this.sent = [gift, ...this.sent].slice(0, GIFT_LOG_KEEP);
  }

  async inbox(accountId: string, created: number, now: number): Promise<GiftEntry[]> {
    const st = this.state.get(accountId);
    return [...this.all.values(), ...(this.to.get(accountId)?.values() ?? [])]
      .filter((g) => giftFor(g, accountId, created, now) && st?.get(g.id) !== "d")
      .map((g) => toEntry(g, st?.get(g.id)))
      .sort(newestFirst);
  }

  async claim(accountId: string, giftId: string, created: number, now: number): Promise<GiftClaimResult> {
    const g = this.find(accountId, giftId, created, now);
    if (!g) return { ok: false, reason: "gone" };
    let st = this.state.get(accountId);
    if (!st) this.state.set(accountId, (st = new Map()));
    if (st.has(giftId)) return { ok: false, reason: "done" };
    // 12/12 심해 진주: 받음 표시와 같은 차례에 쌓아 두고, 라우트가 바로 캐릭터로 옮긴다 (GIFT_CLAIM_LUA와 같은 규칙)
    const pearls = giftPearls(g.items);
    const pend = pearls > 0 ? this.bags?.().pearl : undefined;
    if (pearls > 0 && !pend) throw new Error("[gifts] 진주 선물을 넣을 곳이 없어요.");
    // 12/2 재료·요리: 자리가 모자라면 아무것도 바꾸지 않고 거절 (GIFT_CLAIM_LUA와 같은 차례 — 받음 판정 다음, 반영 전)
    const need = giftBagNeeds(g.items);
    const b = this.bags?.();
    if (need.mat.size || need.food.size) {
      if (!b) return { ok: false, reason: need.mat.size ? "bag" : "food" };
      if (!giftRoomOk(need.mat, (id) => b.bag.have(accountId, id), b.bag.total(accountId), STACK_MAX, b.bag.max?.(accountId) ?? BAG_MAX)) return { ok: false, reason: "bag" };
      if (!giftRoomOk(need.food, (id) => b.food.have(accountId, id), b.food.total(accountId), FOOD_STACK_MAX, FOOD_TOTAL_MAX)) return { ok: false, reason: "food" };
    }
    // 12/12 「모든 아이템」: 요트 보관함·가방 단계·과자·무료 입장권 자리도 같은 차례에 (GIFT_CLAIM_LUA와 같은 규칙)
    const more = extraNeeds(g.items);
    const x = b?.extra;
    if (more.any && !x) throw new Error("[gifts] 이 선물을 넣을 곳이 없어요.");
    if (x) {
      for (const [id, n] of more.yacht) if (x.yacht.have(accountId, id) + n > giftCountMax(`yacht:${id}`, 1)) return { ok: false, reason: "yacht" };
      if (more.baglv > 0 && x.bagLv.get(accountId) + more.baglv > BAG_LEVEL_MAX) return { ok: false, reason: "baglv" };
      for (const [k, n] of more.snack) if (x.snack.have(accountId, k) + n > SNACK_HOLD_MAX) return { ok: false, reason: "snack" };
      for (const [k, n] of more.ticket) if (x.ticket.have(accountId, k) + n > GIFT_TICKET_HOLD_MAX) return { ok: false, reason: "ticket" };
    }
    if (b) {
      for (const [id, n] of need.mat) b.bag.give(accountId, id, n);
      for (const [id, n] of need.food) b.food.give(accountId, id, n);
    }
    if (x) {
      for (const id of more.body) x.body(accountId, id);
      for (const id of more.title) x.title(accountId, id);
      for (const [id, n] of more.yacht) x.yacht.give(accountId, id, n);
      if (more.stamp > 0) x.stamp(accountId, more.stamp, STAMP_CAP);
      if (more.baglv > 0) x.bagLv.give(accountId, more.baglv);
      for (const [k, n] of more.snack) x.snack.give(accountId, k, n);
      for (const [k, n] of more.ticket) x.ticket.give(accountId, k, n);
    }
    for (const [id, n] of more.house) memQueueAdd(K.giftHouseQ(accountId), id, n);
    for (const [id, n] of more.rpg) memQueueAdd(K.giftRpgQ(accountId), id, n);
    st.set(giftId, `c:${now}`);
    this.claims.set(giftId, (this.claims.get(giftId) ?? 0) + 1);
    if (pend) pend(accountId, pearls);
    const points = this.accounts().deposit(accountId, g.points, g.items, now);
    st.set(walletField(giftId), String(points));
    return { ok: true, gift: g, points };
  }

  async remove(accountId: string, giftId: string, created: number, now: number): Promise<boolean> {
    if (!this.find(accountId, giftId, created, now)) return false;
    let st = this.state.get(accountId);
    if (!st) this.state.set(accountId, (st = new Map()));
    if (st.get(giftId) === "d") return false;
    st.set(giftId, "d");
    return true;
  }

  async log(limit: number): Promise<GiftLogEntry[]> {
    return this.sent.slice(0, limit).map((g) => ({ ...g, claims: this.claims.get(g.id) ?? 0 }));
  }

  async permGiftItems(accountId: string): Promise<Set<string>> {
    const gifts = new Map<string, GiftRecord>();
    for (const g of [...this.sent, ...this.all.values(), ...(this.to.get(accountId)?.values() ?? [])]) gifts.set(g.id, g);
    return permItemsOf(this.state.get(accountId) ?? new Map(), gifts);
  }

  async legacyClaims(): Promise<LegacyGiftPoints> {
    const gifts = new Map<string, GiftRecord>();
    for (const g of [...this.sent, ...this.all.values(), ...[...this.to.values()].flatMap((m) => [...m.values()])]) gifts.set(g.id, g);
    return legacyGiftPoints(this.state, gifts, this.claims);
  }
}

// ── Redis (운영) ──

/** 12/12 받기 Lua 넷째 칸에 넘기는 상한 (갈래 전체 — 요트는 물건마다 giftCountMax) */
const CLAIM_CAP: Partial<Record<string, number>> = { stamp: STAMP_CAP, baglv: BAG_LEVEL_MAX, snack: SNACK_HOLD_MAX };
/** 갈매기 과자 보관 (lib/sea/gullStore HOLD_TTL_SEC와 같다) */
const SNACK_TTL_SEC = 30 * 86_400;

// 받기: 상태 필드가 없을 때만 "받음"으로 바꾸고 포인트(지갑 상한, 지갑에만 — 모은 포인트·포인트 랭킹엔 넣지 않는다, 경제 통계 earn:gift)와 아이템을 넣는다.
// 지갑에 들어간 양은 상태 해시 w:{선물 id}에 남긴다 (지갑 전용으로 받은 표시 — 랭킹 정리 때 이전 받기와 구분).
// MemoryGifts.claim + MemoryAccounts.deposit과 같은 규칙. 이미 받았거나 지웠으면 -1, 아니면 실제로 들어간 포인트
// 아이템: 기간 없음(옛 선물·기본) → 가방에 이용권 count개. 기간 있음(꾸미기) → 입고 있으면 그 자리(look), 아니면 벗어 둔 꾸미기(stash)의
// 만료 시각을 giftTermUntil 규칙으로 늘린다 (MemoryAccounts.deposit과 같은 규칙)
// 12/2 재료(기간 칸 'mat' → 채집 가방 KEYS[8])·요리('food' → 요리 칸 KEYS[9]): 받음 판정 다음에 자리부터 본다.
// 한 칸 상한·전체 상한을 넘으면 아무것도 바꾸지 않고 -2(가방)·-3(요리). 넣은 수는 경제 통계 gift:mat·gift:food에 (관리자가 준 재료·요리 구분용)
// 12/12 심해 진주('pearl'): 쌓아 두는 칸 KEYS[10]에 더한다 (받은 뒤 lib/rpg/store takeGiftPearls가 캐릭터 dp.pr로 옮김 — 받기는 여기서 한 번만)
// 12/12 「모든 아이템」: 아래 갈래도 같은 Lua에서 (받음 판정 다음 자리부터 보고, 모자라면 아무것도 바꾸지 않고 음수):
//  'body'  → KEYS[11] style 해시 bodies(쉼표 목록)에 없으면 더한다 (입은 외형은 그대로)
//  'title' → KEYS[12] 칭호 알림 기록 SADD, 처음 들어갔으면 KEYS[13] 가진 사람 수 +1 (lib/store/titleMarks ANNOUNCE_LUA와 같은 규칙 — 처음 확인 표시 "_"는 건드리지 않는다)
//  'yacht' → KEYS[14] 요트 보관함 (부위 칸 = 한 종류 상한, 넘으면 -4)
//  'stamp' → KEYS[15] 의뢰 해시 st (부위 칸 = 상한, 넘는 만큼은 버린다 — 포인트 지갑 상한과 같다)
//  'baglv' → KEYS[16] 채집 가방 단계 (부위 칸 = 최고 단계, 넘으면 -5)
//  'snack' → KEYS[17] 갈매기 과자 해시 (부위 칸 = 들고 있는 상한, 넘으면 -6 · 보관 30일)
//  'raft'·'farm' → KEYS[18]·KEYS[19] 무료 입장권 수 (부위 칸 = 상한, 넘으면 -7)
//  'house' → KEYS[20] 집 가구 대기 칸 · 'rpg' → KEYS[21] 사냥 대기 칸 (라우트가 곧바로 각 저장소로 옮긴다 — lib/store/giftQueue)
// KEYS: state, acct, inv, econ, claims, look, stash, forageBag, cookFood, giftPearls, style, titleAnn, titleHolders, yachtBag, quest, bagLv, snack, raftFree, farmFree, houseQ, rpgQ
// ARGV: giftId, now, points, balanceCap, accountId, stateTtl, 아이템 수 n, 영구 만료 ms, (itemId, count, 기간 ms|'0' 기본|'perm'|'mat'|'food'|'pearl'|…, 부위·상한) × n,
//       가방 한 칸, 가방 전체, 요리 한 종류, 요리 전체
const GIFT_CLAIM_LUA = `
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then return -1 end
local n0 = tonumber(ARGV[7])
local lim = 9 + n0 * 4
local function room(key, kind, perKind, totalMax)
  local sum = 0
  for i = 0, n0 - 1 do
    if ARGV[11 + i * 4] == kind then
      local c = tonumber(ARGV[10 + i * 4])
      if tonumber(redis.call('HGET', key, ARGV[9 + i * 4]) or '0') + c > perKind then return false end
      sum = sum + c
    end
  end
  if sum == 0 then return true end
  local total = 0
  for _, v in ipairs(redis.call('HVALS', key)) do total = total + tonumber(v) end
  return total + sum <= totalMax
end
if not room(KEYS[8], 'mat', tonumber(ARGV[lim]), tonumber(ARGV[lim + 1])) then return -2 end
if not room(KEYS[9], 'food', tonumber(ARGV[lim + 2]), tonumber(ARGV[lim + 3])) then return -3 end
for i = 0, n0 - 1 do
  local id, c, t, cap = ARGV[9 + i * 4], tonumber(ARGV[10 + i * 4]), ARGV[11 + i * 4], tonumber(ARGV[12 + i * 4])
  if t == 'yacht' and tonumber(redis.call('HGET', KEYS[14], id) or '0') + c > cap then return -4 end
  if t == 'baglv' and tonumber(redis.call('GET', KEYS[16]) or '0') + c > cap then return -5 end
  if t == 'snack' and tonumber(redis.call('HGET', KEYS[17], id) or '0') + c > cap then return -6 end
  if t == 'raft' and tonumber(redis.call('GET', KEYS[18]) or '0') + c > cap then return -7 end
  if t == 'farm' and tonumber(redis.call('GET', KEYS[19]) or '0') + c > cap then return -7 end
end
redis.call('HSET', KEYS[1], ARGV[1], 'c:' .. ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[6])
local got = 0
local pts = tonumber(ARGV[3])
if pts > 0 then
  local before = tonumber(redis.call('HGET', KEYS[2], 'points') or '0')
  local bal = math.min(tonumber(ARGV[4]), before + pts)
  if bal > before then
    got = bal - before
    redis.call('HSET', KEYS[2], 'points', bal)
    -- 지갑에만: 모은 포인트는 그대로 (개편 전 계정은 받기 전 잔액에서 시작하도록 먼저 고정)
    redis.call('HSETNX', KEYS[2], 'lifetime', before)
    redis.call('HINCRBY', KEYS[4], 'earn:gift', got)
    redis.call('EXPIRE', KEYS[4], ${ECON_TTL_SEC})
  end
end
redis.call('HSET', KEYS[1], 'w:' .. ARGV[1], got)
local n = tonumber(ARGV[7])
local now, perm = tonumber(ARGV[2]), tonumber(ARGV[8])
local function stat(t, c)
  redis.call('HINCRBY', KEYS[4], 'gift:' .. t, c)
  redis.call('EXPIRE', KEYS[4], ${ECON_TTL_SEC})
end
local function has(list, id) return string.find(',' .. list .. ',', ',' .. id .. ',', 1, true) ~= nil end
for i = 0, n - 1 do
  local id, c, t, slot = ARGV[9 + i * 4], tonumber(ARGV[10 + i * 4]), ARGV[11 + i * 4], ARGV[12 + i * 4]
  if t == '0' then
    if c and c > 0 then redis.call('HINCRBY', KEYS[3], id, c) end
  elseif t == 'pearl' then
    if c and c > 0 then
      redis.call('INCRBY', KEYS[10], c)
      stat('pearl', c)
    end
  elseif t == 'mat' or t == 'food' then
    if c and c > 0 then
      redis.call('HINCRBY', t == 'mat' and KEYS[8] or KEYS[9], id, c)
      stat(t, c)
    end
  elseif t == 'body' then
    local owned = redis.call('HGET', KEYS[11], 'bodies') or ''
    if not has(owned, id) then redis.call('HSET', KEYS[11], 'bodies', owned == '' and id or (owned .. ',' .. id)) end
    stat('body', 1)
  elseif t == 'title' then
    if redis.call('SADD', KEYS[12], id) == 1 then redis.call('HINCRBY', KEYS[13], id, 1) end
    stat('title', 1)
  elseif t == 'yacht' then
    redis.call('HINCRBY', KEYS[14], id, c)
    stat('yacht', c)
  elseif t == 'stamp' then
    local st = math.min(tonumber(slot), tonumber(redis.call('HGET', KEYS[15], 'st') or '0') + c)
    redis.call('HSET', KEYS[15], 'st', st)
    stat('stamp', c)
  elseif t == 'baglv' then
    redis.call('INCRBY', KEYS[16], c)
    stat('baglv', c)
  elseif t == 'snack' then
    redis.call('HINCRBY', KEYS[17], id, c)
    redis.call('EXPIRE', KEYS[17], ${SNACK_TTL_SEC})
    stat('snack', c)
  elseif t == 'raft' or t == 'farm' then
    redis.call('INCRBY', t == 'raft' and KEYS[18] or KEYS[19], c)
    stat('ticket', c)
  elseif t == 'house' or t == 'rpg' then
    redis.call('HINCRBY', t == 'house' and KEYS[20] or KEYS[21], id, c)
    stat(t, c)
  else
    local cur = redis.call('HGET', KEYS[6], slot)
    local curItem, curUntil = nil, 0
    if cur then
      local ci, cu = string.match(cur, '^([^|]+)|(.+)$')
      curItem, curUntil = ci, tonumber(cu) or 0
    end
    local wearing = curItem == id and curUntil > now
    local had = curUntil
    if not wearing then had = tonumber(redis.call('HGET', KEYS[7], id) or '0') end
    local u = perm
    if t ~= 'perm' then u = math.min(perm, math.max(had, now) + tonumber(t)) end
    if u > had then
      if wearing then redis.call('HSET', KEYS[6], slot, id .. '|' .. u) else redis.call('HSET', KEYS[7], id, u) end
    end
  end
end
redis.call('HINCRBY', KEYS[5], ARGV[1], 1)
return got
`;

// 지우기: 이미 지웠으면 0. 계정 앞으로 온 선물이면 본문도 지운다
// KEYS: state, to  ARGV: giftId, stateTtl
const GIFT_REMOVE_LUA = `
if redis.call('HGET', KEYS[1], ARGV[1]) == 'd' then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], 'd')
redis.call('EXPIRE', KEYS[1], ARGV[2])
redis.call('HDEL', KEYS[2], ARGV[1])
return 1
`;

function pairs(flat: string[] | null): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; flat && i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}

export class RedisGifts implements GiftStore {
  private redis: Redis;

  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "gifts");
  }

  async send(gift: GiftRecord): Promise<void> {
    const json = JSON.stringify(gift);
    const p = this.redis.multi();
    if (gift.target === "all") p.hset(K.giftsAll, { [gift.id]: json });
    else for (const [id, copy] of giftCopies(gift)) p.hset(K.giftsTo(id), { [gift.id]: JSON.stringify(copy) }).expire(K.giftsTo(id), STATE_TTL_SEC);
    await p.lpush(K.giftLog, json).ltrim(K.giftLog, 0, GIFT_LOG_KEEP - 1).exec();
    await this.prune(gift.createdAt);
  }

  /** 보관 기간이 지난 전체 선물을 지운다 (발송·선물함 조회 때 조금씩) */
  private async prune(now: number, all?: [string, string][]): Promise<void> {
    const rows = all ?? pairs((await this.redis.hgetall(K.giftsAll)) as unknown as string[] | null);
    const old = rows.filter(([, v]) => (JSON.parse(v) as GiftRecord).expiresAt <= now).map(([id]) => id);
    if (old.length) await this.redis.hdel(K.giftsAll, ...old);
  }

  private async load(accountId: string): Promise<{ gifts: GiftRecord[]; state: Map<string, string>; all: [string, string][] }> {
    const [all, to, st] = await this.redis
      .pipeline()
      .hgetall(K.giftsAll)
      .hgetall(K.giftsTo(accountId))
      .hgetall(K.giftState(accountId))
      .exec<[string[] | null, string[] | null, string[] | null]>();
    const allRows = pairs(all);
    return {
      gifts: [...allRows, ...pairs(to)].map(([, v]) => JSON.parse(v) as GiftRecord),
      state: new Map(pairs(st)),
      all: allRows,
    };
  }

  async inbox(accountId: string, created: number, now: number): Promise<GiftEntry[]> {
    const { gifts, state, all } = await this.load(accountId);
    if (all.some(([, v]) => (JSON.parse(v) as GiftRecord).expiresAt <= now)) await this.prune(now, all);
    return gifts
      .filter((g) => giftFor(g, accountId, created, now) && state.get(g.id) !== "d")
      .map((g) => toEntry(g, state.get(g.id)))
      .sort(newestFirst);
  }

  private async find(accountId: string, giftId: string, created: number, now: number): Promise<GiftRecord | null> {
    const [all, to] = await this.redis
      .pipeline()
      .hget(K.giftsAll, giftId)
      .hget(K.giftsTo(accountId), giftId)
      .exec<[string | null, string | null]>();
    const raw = all ?? to;
    const g = raw ? (JSON.parse(raw) as GiftRecord) : null;
    return g && giftFor(g, accountId, created, now) ? g : null;
  }

  async peek(accountId: string, giftId: string, created: number, now: number): Promise<GiftRecord | null> {
    return this.find(accountId, giftId, created, now);
  }

  async claim(accountId: string, giftId: string, created: number, now: number): Promise<GiftClaimResult> {
    // 선물 내용은 보낸 뒤 바뀌지 않으므로 먼저 읽고, 한 번만 받는 판정과 반영은 Lua 한 번에 한다
    const g = await this.find(accountId, giftId, created, now);
    if (!g) return { ok: false, reason: "gone" };
    // 12/10 재료가 든 선물만 이 계정의 가방 한도(상점 가방 확장 단계)를 읽는다
    const bagMax = g.items.some((i) => giftKindOf(i.itemId).kind === "mat") ? bagMaxOf(await this.redis.get(forageKeys.bagLv(accountId))) : BAG_MAX;
    // 12/12 요트 보관함 키는 계정 id의 HMAC (lib/yacht/ownerKey). 요트 물건이 없으면 쓰지 않는 자리 키 (HMAC도 안 한다)
    const yachtBag = g.items.some((i) => giftKindOf(i.itemId).kind === "yacht") ? yachtBagKey(yachtOwnerKey(accountId)) : yachtBagKey(`none:${accountId}`);
    const r = Number(
      await this.redis.eval<string[], number>(
        GIFT_CLAIM_LUA,
        [
          K.giftState(accountId),
          K.acct(accountId),
          K.inv(accountId),
          await econKeyFor(accountId, kstDay(now)),
          K.giftClaims,
          K.look(accountId),
          K.stash(accountId),
          forageKeys.bag(accountId),
          ck.food(accountId),
          K.giftPearls(accountId),
          styleKey(accountId),
          titleAnnKey(accountId),
          HOLDERS_KEY,
          yachtBag,
          questKey(accountId),
          forageKeys.bagLv(accountId),
          snackKey(accountId),
          ticketFreeKey("raft", accountId),
          ticketFreeKey("farm", accountId),
          K.giftHouseQ(accountId),
          K.giftRpgQ(accountId),
        ],
        [
          g.id,
          String(now),
          String(g.points),
          String(WALLET_MAX),
          accountId,
          String(STATE_TTL_SEC),
          String(g.items.length),
          String(PERMANENT_UNTIL),
          ...g.items.flatMap((i) => {
            // 12/2 재료·요리는 앞머리를 뗀 id로 가방·요리 칸에 (12/12 진주는 'pearl' — 쌓아 두는 칸에)
            // 12/12 「모든 아이템」 갈래는 넷째 칸에 그 칸 상한 (요트 한 종류·도장·가방 단계·과자·입장권 — 위 Lua 주석)
            const k = giftKindOf(i.itemId);
            if (k.kind === "ticket") return [k.id, String(i.count), k.id, String(GIFT_TICKET_HOLD_MAX)];
            if (k.kind !== "item") return [k.id, String(i.count), k.kind, String(CLAIM_CAP[k.kind] ?? giftCountMax(i.itemId, 1))];
            const slot = i.term ? itemById(i.itemId)?.slot : undefined;
            // 기간이 있어도 부위가 없으면(카탈로그에서 바뀐 경우) 가방 이용권으로
            const t = !slot || !i.term ? "0" : i.term === "perm" ? "perm" : String(giftTermMs(i.term));
            return [i.itemId, String(i.count), t, slot ?? ""];
          }),
          String(STACK_MAX),
          String(bagMax),
          String(FOOD_STACK_MAX),
          String(FOOD_TOTAL_MAX),
        ],
      ),
    );
    if (r === -2) return { ok: false, reason: "bag" };
    if (r === -3) return { ok: false, reason: "food" };
    if (r === -4) return { ok: false, reason: "yacht" };
    if (r === -5) return { ok: false, reason: "baglv" };
    if (r === -6) return { ok: false, reason: "snack" };
    if (r === -7) return { ok: false, reason: "ticket" };
    return r < 0 ? { ok: false, reason: "done" } : { ok: true, gift: g, points: r };
  }

  async remove(accountId: string, giftId: string, created: number, now: number): Promise<boolean> {
    if (!(await this.find(accountId, giftId, created, now))) return false;
    const r = await this.redis.eval<string[], number>(GIFT_REMOVE_LUA, [K.giftState(accountId), K.giftsTo(accountId)], [giftId, String(STATE_TTL_SEC)]);
    return Number(r) === 1;
  }

  async log(limit: number): Promise<GiftLogEntry[]> {
    const rows = (await this.redis.lrange(K.giftLog, 0, limit - 1)).map((raw) => JSON.parse(raw) as GiftRecord);
    if (!rows.length) return [];
    const counts = (await this.redis.hmget(K.giftClaims, ...rows.map((g) => g.id))) as unknown as (string | null)[] | null;
    return rows.map((g, i) => ({ ...g, claims: Number(counts?.[i] ?? 0) }));
  }

  async permGiftItems(accountId: string): Promise<Set<string>> {
    const [st, log, all, to] = await this.redis
      .pipeline()
      .hgetall(K.giftState(accountId))
      .lrange(K.giftLog, 0, -1)
      .hgetall(K.giftsAll)
      .hgetall(K.giftsTo(accountId))
      .exec<[string[] | null, string[] | null, string[] | null, string[] | null]>();
    const state = new Map(pairs(st));
    if (!state.size) return new Set();
    const gifts = new Map<string, GiftRecord>();
    for (const raw of [...(log ?? []), ...pairs(all).map(([, v]) => v), ...pairs(to).map(([, v]) => v)]) {
      try {
        const g = (typeof raw === "string" ? JSON.parse(raw) : raw) as GiftRecord;
        if (g?.id) gifts.set(g.id, g);
      } catch {
        /* 깨진 기록은 건너뛴다 */
      }
    }
    return permItemsOf(state, gifts);
  }

  async legacyClaims(): Promise<LegacyGiftPoints> {
    // 계정별 상태 해시(gifts:st:*)를 모두 훑는다 (31일 TTL이라 그 안에 받은 것만 남는다). 선물 내용은 발송 기록·전체 선물·계정 앞 선물에서
    const states = new Map<string, Map<string, string>>();
    const prefix = K.giftState("");
    let cursor = "0";
    do {
      const [next, keys] = await this.redis.scan(cursor, { match: `${prefix}*`, count: 200, type: "hash" });
      cursor = String(next);
      if (!keys.length) continue;
      const p = this.redis.pipeline();
      for (const k of keys) p.hgetall(k);
      const rows = await p.exec<(string[] | null)[]>();
      keys.forEach((k, i) => states.set(k.slice(prefix.length), new Map(pairs(rows[i]))));
    } while (cursor !== "0");
    const [log, all, counts] = await this.redis
      .pipeline()
      .lrange(K.giftLog, 0, -1)
      .hgetall(K.giftsAll)
      .hgetall(K.giftClaims)
      .exec<[string[], string[] | null, string[] | null]>();
    const ids = [...states.keys()];
    const to = ids.length ? await ids.reduce((p, id) => p.hgetall(K.giftsTo(id)), this.redis.pipeline()).exec<(string[] | null)[]>() : [];
    const gifts = new Map<string, GiftRecord>();
    for (const raw of [...(log ?? []), ...pairs(all).map(([, v]) => v), ...to.flatMap((r) => pairs(r).map(([, v]) => v))]) {
      const g = JSON.parse(raw) as GiftRecord;
      gifts.set(g.id, g);
    }
    return legacyGiftPoints(states, gifts, new Map(pairs(counts).map(([k, v]) => [k, Number(v)])));
  }
}
