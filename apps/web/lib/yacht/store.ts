import { reclaimLastSeen } from "../housing/catalog";
import type { PendingReclaim } from "../housing/store";
import type { YachtDesignId, YachtDyePart, YachtKind, YachtTierId } from "./catalog";
import type { YachtGear } from "./gear";
import type { DeckPlaced, PublicYacht } from "./types";

// 12/9 요트 저장소 (집 저장소 lib/housing/store.ts와 같은 짜임). 포인트는 여기서 다루지 않는다 (lib/housing/points spend·refund).
// 요트 쪽 상태 변화는 Redis에서는 Lua 하나, 메모리에서는 await 없는 동기 코드로 원자적이다 — 두 저장소는 같은 결과를 내야 한다 (yacht-redis.test.ts).

/** 저장소 원본. owner(계정 id)·paid·movedAt은 그대로 내보내지 않는다 (service toPublicYacht) */
export type YachtRecord = PublicYacht & {
  owner: string;
  /** 낸 값 합 (분양가 + 단계 올리기). 휴면 정리 때 돌려줄 값의 바탕, 칸 옮기기 이전비 = 이 값의 50% */
  paid: number;
  /** 마지막으로 칸을 옮긴 시각 (없으면 옮긴 적 없음) */
  movedAt?: number;
};

/**
 * 분양: 칸(ch·berth)이 비어 있고 이 계정 요트가 그 채널에 없을 때만 (같은 칸 동시 분양은 하나만 된다).
 * 12/10 채널마다 한 척: others = 값을 정할 때 본 내 요트 수 (그 사이 다른 채널 분양으로 달라졌으면 "price_changed" — 두 번째 배 10배 값이 어긋나지 않게)
 */
export type NewYacht = {
  id: string;
  owner: string;
  ownerName: string;
  name: string;
  ch: number;
  berth: number;
  design: YachtDesignId;
  paid: number;
  others: number;
  now: number;
};
export type YachtCreateResult = "ok" | "exists" | "berth_taken" | "channel_owned" | "price_changed";

/** 칸 옮기기 (집 이사 MoveInput과 같은 뜻): from = 읽은 자리 (그 사이 바뀌었으면 changed). 12/10 다른 채널로는 그 채널에 내 배가 없을 때만 (channel_owned) */
export type YachtMoveInput = { fromCh: number; fromBerth: number; ch: number; berth: number; now: number; cooldownMs: number };
export type YachtMoveResult = "ok" | "no_yacht" | "changed" | "taken" | "cooldown" | "channel_owned";

/** 갑판 저장. base = 읽은 updatedAt (주면 그대로일 때만 — 동시 저장이 덮지 않게) */
export type DeckSaveResult = "ok" | "no_yacht" | "conflict";

/**
 * 휴면 정리 (집 ReclaimInput과 같은 뜻). points = 돌려줄 포인트, label = 칸 표시 (선물 쪽지).
 * pendingKey = 돌려줄 기록을 남길 곳 (12/10 배가 여러 척이라 계정 단위 — service yachtOwnerKey, 비운 배 id가 아니다)
 */
export type YachtReclaimInput = { owner: string; tier: YachtTierId; ch: number; points: number; cutoff: number; since: number; lastSeenAt: number; label: string; now: number; pendingKey: string };
export type YachtReclaimResult = { points: number } | "gone" | "changed" | "active";

export interface YachtStore {
  /** 12/16 요트 · 쪽배 (저장소가 따로 — 같은 짜임, 다른 키) */
  readonly kind: YachtKind;
  get(id: string): Promise<YachtRecord | null>;
  /** 분양 (요트 만들기와 칸 배정을 한 번에) */
  create(n: NewYacht): Promise<YachtCreateResult>;
  /** 12/10 이 계정의 요트들 (채널마다 한 척 — 채널 순) */
  mine(owner: string): Promise<YachtRecord[]>;
  /** 한 채널 마리나의 요트들 (칸 순) */
  marina(ch: number): Promise<YachtRecord[]>;
  /** 모든 요트 (휴면 정리·관리자 — 최근 분양 순) */
  listAll(): Promise<YachtRecord[]>;
  /** 단계 올리기: 지금 단계가 from일 때만 to로, 낸 값에 price를 더한다 */
  upgrade(id: string, from: YachtTierId, to: YachtTierId, now: number, price: number): Promise<boolean>;
  /** 디자인 바꾸기: 지금 디자인이 from일 때만 (두 번 눌러 두 번 내지 않게) */
  setDesign(id: string, from: YachtDesignId, to: YachtDesignId, now: number): Promise<boolean>;
  /** 염색 (color null = 기본색). 요트가 없으면 false */
  setDye(id: string, part: YachtDyePart, color: string | null, now: number): Promise<boolean>;
  /** 배 이름. 바꾸기 전 이름, 요트가 없으면 null */
  setName(id: string, name: string, now: number): Promise<string | null>;
  /** 갑판 가구 배치 저장 (검증은 호출자) */
  saveDeck(id: string, deck: DeckPlaced[], now: number, base?: number): Promise<DeckSaveResult>;
  /** 12/9 선박용품점 장착 저장 (검증은 호출자 — lib/yacht/shopService). 요트가 없으면 false */
  setGear(id: string, gear: YachtGear, now: number): Promise<boolean>;
  /** 칸 옮기기: 새 칸이 비어 있고 요트가 from 자리 그대로이고 마지막 옮기기에서 cooldown이 지났고 (다른 채널이면) 그 채널에 내 배가 없을 때만, 옛 칸을 비우고 새 칸에 (Redis Lua 하나) */
  move(id: string, m: YachtMoveInput): Promise<YachtMoveResult>;
  /** 관리자 삭제·분양 결제 실패 보상 (칸도 비운다) */
  remove(id: string): Promise<void>;
  /** 휴면 정리: 주인·단계가 그대로이고 주인이 cutoff 뒤로 들어오지 않았을 때만, 요트·칸을 지우고 돌려줄 기록을 같은 단계에서 남긴다 */
  reclaim(id: string, r: YachtReclaimInput): Promise<YachtReclaimResult>;
  /** 돌려줄 기록 (key = 계정 단위 pendingKey) */
  pendingReclaims(key: string): Promise<PendingReclaim[]>;
  settleReclaim(key: string, at: number): Promise<void>;
  lockReclaim(ttlMs: number): Promise<boolean>;
}

// ── 메모리 (로컬 개발·테스트) ──

export class MemoryYachtStore implements YachtStore {
  constructor(readonly kind: YachtKind = "yacht") {}
  private yachts = new Map<string, YachtRecord>();
  private pending = new Map<string, PendingReclaim[]>();
  private reclaimLockUntil = 0;

  private copy(r: YachtRecord): YachtRecord {
    return { ...r, deck: r.deck.map((p) => ({ ...p })), ...(r.gear ? { gear: { ...r.gear } } : {}) };
  }

  private holder(ch: number, berth: number): YachtRecord | undefined {
    for (const y of this.yachts.values()) if (y.ch === ch && y.berth === berth) return y;
    return undefined;
  }

  async get(id: string) {
    const y = this.yachts.get(id);
    return y ? this.copy(y) : null;
  }

  private ownedBy(owner: string): YachtRecord[] {
    return [...this.yachts.values()].filter((y) => y.owner === owner);
  }

  async create(n: NewYacht): Promise<YachtCreateResult> {
    if (this.yachts.has(n.id)) return "exists";
    const mine = this.ownedBy(n.owner);
    if (mine.some((y) => y.ch === n.ch)) return "channel_owned";
    if (mine.length !== n.others) return "price_changed";
    if (this.holder(n.ch, n.berth)) return "berth_taken";
    this.yachts.set(n.id, {
      id: n.id,
      owner: n.owner,
      ownerName: n.ownerName,
      name: n.name,
      ch: n.ch,
      berth: n.berth,
      tier: 1,
      design: n.design,
      hull: null,
      accent: null,
      deck: [],
      paid: n.paid,
      createdAt: n.now,
      updatedAt: n.now,
    });
    return "ok";
  }

  async mine(owner: string) {
    return this.ownedBy(owner)
      .sort((a, b) => a.ch - b.ch || a.createdAt - b.createdAt)
      .map((y) => this.copy(y));
  }

  async marina(ch: number) {
    return [...this.yachts.values()].filter((y) => y.ch === ch).sort((a, b) => a.berth - b.berth).map((y) => this.copy(y));
  }

  async listAll() {
    return [...this.yachts.values()].sort((a, b) => b.createdAt - a.createdAt).map((y) => this.copy(y));
  }

  async upgrade(id: string, from: YachtTierId, to: YachtTierId, now: number, price: number) {
    const y = this.yachts.get(id);
    if (!y || y.tier !== from) return false;
    Object.assign(y, { tier: to, updatedAt: now, paid: y.paid + Math.max(0, price) });
    return true;
  }

  async setDesign(id: string, from: YachtDesignId, to: YachtDesignId, now: number) {
    const y = this.yachts.get(id);
    if (!y || y.design !== from) return false;
    Object.assign(y, { design: to, updatedAt: now });
    return true;
  }

  async setDye(id: string, part: YachtDyePart, color: string | null, now: number) {
    const y = this.yachts.get(id);
    if (!y) return false;
    y[part] = color;
    y.updatedAt = now;
    return true;
  }

  async setName(id: string, name: string, now: number) {
    const y = this.yachts.get(id);
    if (!y) return null;
    const prev = y.name;
    Object.assign(y, { name, updatedAt: now });
    return prev;
  }

  async setGear(id: string, gear: YachtGear, now: number) {
    const y = this.yachts.get(id);
    if (!y) return false;
    // 빈 장착은 필드 없이 (Redis 읽기와 같게 — 모두 기본)
    if (Object.keys(gear).length) y.gear = { ...gear };
    else delete y.gear;
    y.updatedAt = Math.max(now, y.updatedAt + 1);
    return true;
  }

  async saveDeck(id: string, deck: DeckPlaced[], now: number, base?: number): Promise<DeckSaveResult> {
    const y = this.yachts.get(id);
    if (!y) return "no_yacht";
    if (base !== undefined && y.updatedAt !== base) return "conflict";
    Object.assign(y, { deck: deck.map((p) => ({ ...p })), updatedAt: Math.max(now, y.updatedAt + 1) });
    return "ok";
  }

  async move(id: string, m: YachtMoveInput): Promise<YachtMoveResult> {
    const y = this.yachts.get(id);
    if (!y) return "no_yacht";
    if (y.ch !== m.fromCh || y.berth !== m.fromBerth) return "changed";
    if (y.movedAt && m.now - y.movedAt < m.cooldownMs) return "cooldown";
    if (m.ch !== y.ch && this.ownedBy(y.owner).some((o) => o.id !== id && o.ch === m.ch)) return "channel_owned";
    const h = this.holder(m.ch, m.berth);
    if (h && h.id !== id) return "taken";
    Object.assign(y, { ch: m.ch, berth: m.berth, movedAt: m.now, updatedAt: Math.max(m.now, y.updatedAt + 1) });
    return "ok";
  }

  async remove(id: string) {
    this.yachts.delete(id);
  }

  async reclaim(id: string, r: YachtReclaimInput): Promise<YachtReclaimResult> {
    const y = this.yachts.get(id);
    if (!y || y.owner !== r.owner) return "gone";
    if (y.tier !== r.tier) return "changed";
    const last = reclaimLastSeen(r.lastSeenAt, r.since);
    if (!(last > 0 && last <= r.cutoff)) return "active";
    this.yachts.delete(id);
    // 12/10 여러 척이 같은 시각에 빠지면 at이 겹친다 → 같은 계정 기록 안에서 1ms씩 미룬다 (Redis도 같다 — 필드 r:{at})
    const rows = this.pending.get(r.pendingKey) ?? [];
    let at = r.now;
    while (rows.some((p) => p.at === at)) at++;
    this.pending.set(r.pendingKey, [...rows, { at, points: r.points, label: r.label }]);
    return { points: r.points };
  }

  async pendingReclaims(key: string) {
    return [...(this.pending.get(key) ?? [])].sort((a, b) => a.at - b.at);
  }

  async settleReclaim(key: string, at: number) {
    const left = (this.pending.get(key) ?? []).filter((p) => p.at !== at);
    if (left.length) this.pending.set(key, left);
    else this.pending.delete(key);
  }

  async lockReclaim(ttlMs: number) {
    const now = Date.now();
    if (now < this.reclaimLockUntil) return false;
    this.reclaimLockUntil = now + ttlMs;
    return true;
  }
}
