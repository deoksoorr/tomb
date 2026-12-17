import {
  DINGHY_SAIL_LIMIT_MS,
  isDinghyDesign,
  yachtRiders,
  YACHT_INVITE_MS,
  YACHT_REINVITE_MS,
  YACHT_BACK_WARN_MS,
  YACHT_SAIL_LIMIT_MS,
  isYachtDeckDesign,
  isYachtDeckTier,
  isYachtSailMode,
  yachtAcceptPose,
  yachtCoastStart,
  yachtDepartPose,
  yachtDock,
  yachtDockAt,
  yachtDockPose,
  yachtPhaseEnd,
  yachtReturnPose,
  yachtSailLocked,
  yachtHopPose,
  yachtQuickDepartPose,
  yachtQuickReturnPose,
  yachtQuickStart,
  yachtQuickDepartDur,
  yachtQuickReturnDur,
  type YachtPose,
  type YachtSailDeny,
  type YachtSailMode,
  type YachtSailPhase,
  type YachtSailView,
  type Sid,
  type YachtDeckDesign,
  type YachtDeckTier,
  type YachtDock,
  type YachtInvDeny,
  type YachtJoinDeny,
  type YachtRosterEntry,
  holdSchool,
  initSchools,
  openSeaOk,
  openSeaSeed,
  releaseSchools,
  restoreSchools,
  heldSchool,
  snapSchools,
  tendSchools,
  type OpenSeaSchools,
  openSeaStart,
  openSeaStartFree,
  yachtBump,
  yachtBoatsTouch,
  yachtCoastOkFor,
  yachtAtBerth,
  YACHT_BERTH_DOCK_MS,
  inOpenSea,
  type YachtGeom,
  YACHT_BUMP_GAP,
  YACHT_NAV_BOAT_PAD,
  YACHT_NAV_REPLAN_MS,
  YACHT_NAV_STUCK_MS,
  yachtBumpRect,
  yachtHomePlan,
  yachtNavAtSea,
  yachtNavStep,
  type YachtNavRun,
} from "@tomb/protocol";

// 12/9 달물결 마리나 요트 1차 — 채널 하나의 「갑판 위 배」 표 (순수 로직, 채널 DO가 위치·알림·저장을 잇는다). 테스트: yachts.test.ts
// 배는 주인이 갑판에 올라 있는 동안만 이 표에 있다 (주인이 내리거나 나가면 지우고 손님은 모두 부잔교로 — 남의 집 방문 규칙과 같다).
// 탄 사람은 방문자 id로 적는다 (다시 붙으면 sid가 같아도·달라도 이어지게, DO가 잠들었다 깨도 저장한 표로 되살린다).

export type YachtDeck = {
  id: string;
  /** 칸 번호 (1~12) · 단계 · 디자인 · 배 이름 */
  b: number;
  tier: YachtDeckTier;
  d: YachtDeckDesign;
  nm: string;
  /** 주인 방문자 id · 닉네임 */
  owner: string;
  ownerName: string;
  /** 타 있는 사람 (주인 포함, 탄 순서) */
  on: string[];
  /** 초대한 사람 → 초대가 끝나는 시각 */
  inv: Map<string, number>;
  /** 2차: 출항 중 — 손님이 스스로 못 내리는 때 (sail이 있고 warn이 아님 — syncSea가 맞춘다) */
  atSea: boolean;
  /** 12/10 항해 (출항부터 귀항이 끝날 때까지 — 없으면 정박. 12/10 출항 전 안내 warn은 없앴다 — 옛 저장만) */
  sail: Sail | null;
  /** 12/10 선장이 나갔다 (연안 항해 중 손님이 남아 있어 서버가 자동 항해로 칸까지 몬다 — 닿으면 배를 닫고 손님은 부잔교로) */
  gone?: boolean;
};

/** 12/10 연안 귀항 자동 항해 진행 (protocol yachtHome): run 길·진행 · at 마지막으로 몬 시각 · lp 마지막으로 놓은 자리 (튕겨 밀리면 다시 찾는다) · idle 못 움직인 시간 · re 다시 찾을 수 있는 때 */
type Nav = { run: YachtNavRun; at: number; lp: YachtPose; idle: number; re: number };

/**
 * 12/10 항해 상태: m 연안·먼바다 · ph 단계 · t0 단계 시작(ms) · s 주인의 짧은 판 · pose 지금 배 자리(sail 단계 — 주인이 보낸 것) ·
 * from 귀항을 누른 때 자리 · anc 닻 · at 마지막으로 자리를 받은 때 · ctl 선장이 마지막으로 조작한 때 (갇힘 방지 5분) · ask 손님별 마지막 [내려 달라고 하기]
 */
export type Sail = {
  m: YachtSailMode;
  ph: YachtSailPhase;
  t0: number;
  s: boolean;
  pose: YachtPose;
  from: YachtPose | null;
  anc: boolean;
  at: number;
  ctl: number;
  ask: Map<string, number>;
  /** 12/10 먼바다 어군 (먼바다 운전 단계에서만 — protocol openSea). osDirty = 탄 사람에게 다시 알릴 것 */
  os?: OpenSeaSchools | null;
  osDirty?: boolean;
  /** 12/10 4시간 귀항: dl = 자동 귀항 시각 (출항 + 4시간, 선장 [좀 더 머물기]마다 +4시간) · au = 시간이 다 돼 저절로 귀항하는 중 */
  dl: number;
  au?: boolean;
  /** 12/10 연출 없는 빠른 출항·귀항 (연안) · 바다에서 바로 다른 바다로 (연안 ↔ 먼바다 — 출항 단계를 지금 자리 from에서) */
  q?: boolean;
  fr?: boolean;
  /** 12/10 같은 바다: st = 먼바다 시작 자리 (출항 때 서버가 정한다 — 칸 자리에 다른 배가 떠 있으면 다른 자리) · v = 마지막 빠르기(px/s) · bump = 튕겨 미끄러지는 중 (이때까지 주인 자리를 받지 않는다) */
  st?: YachtPose | null;
  v?: { x: number; y: number };
  bump?: number;
  /** 12/10 연안 귀항 자동 항해 (nv — 서버가 칸까지 몬다, nav = 진행 · 되살린 뒤엔 없어서 처음 몰 때 다시 찾는다) */
  nv?: boolean;
  nav?: Nav | null;
  /** 12/10 선장이 [귀항]을 눌러 돌아가는 중 — 칸에 닿으면 선장·손님 모두 부잔교로 (4시간 자동 귀항·선장 끊김은 아님) */
  mh?: boolean;
};
/** 12/10 배끼리 부딪힘 (채널이 바닷가 모두에게 yBump로 알린다) — a·b = 배 id·끝자리, ms = 미끄러지는 시간, k = 세기, at = 부딪힌 곳 */
export type YachtBumpEvent = { a: { id: string; p: YachtPose }; b: { id: string; p: YachtPose }; ms: number; k: number; at: { x: number; y: number } };
/** 단계가 바뀐 배 (끝난 귀항 = docked — 탄 사람 자리를 월드 좌표로 되돌린다). auto = 12/10 4시간이 지나 저절로 귀항을 시작함 */
/** home = 12/10 선장 [귀항]으로 정박 (채널이 탄 사람 모두를 부잔교로 내린다) */
export type SailStep = { deck: YachtDeck; from: YachtSailPhase; to: YachtSailPhase | "docked"; auto?: true; home?: true };
/** 출항을 못 한 까닭 (12/11 자세히 — protocol YACHT_SAIL_DENY, 채널이 선장에게 ySailNo로 알린다) */
export type SailDeny = Exclude<YachtSailDeny, "wait">;

type SailSnap = { m: string; ph: string; t0: number; s: boolean; pose: YachtPose; from: YachtPose | null; anc: boolean; ctl: number; os?: unknown; dl?: number; au?: boolean; q?: boolean; fr?: boolean; st?: YachtPose | null; nv?: boolean; mh?: boolean };
export type YachtSnapshot = { id: string; b: number; tier: number; d: string; nm: string; owner: string; ownerName: string; on: string[]; inv: [string, number][]; sail?: SailSnap; gone?: boolean }[];

/** 주인이 오른 결과: 그 칸(또는 같은 배)에 있던 옛 배에서 내려야 할 사람 (v = 방문자, id·b = 옛 배·칸) */
export type BoardResult = { deck: YachtDeck; evicted: { v: string; id: string; b: number }[] };
/** 내린 결과: 그 배 · 주인이었으면 같이 내려야 할 손님들 */
export type LeaveResult = { deck: YachtDeck; owner: boolean; guests: string[] } | null;

export class YachtDecks {
  private readonly byId = new Map<string, YachtDeck>();
  private readonly byBerth = new Map<number, string>();
  /** 방문자 → 타 있는 배 id */
  private readonly aboard = new Map<string, string>();
  /** 초대 다시 보내기 간격 (주인 → 받는 사람 → 마지막으로 보낸 시각) */
  private readonly lastInv = new Map<string, number>();
  /** 12/10 몰기 시작해 닻이 저절로 올라갔다 (채널이 표를 다시 알린다 — 읽으면 지운다) */
  anchorDirty = false;
  /** 12/10 같은 바다: 배끼리 부딪힘 (채널이 꺼내 알린다) */
  readonly bumps: YachtBumpEvent[] = [];
  /** 12/10 귀항 자동 항해로 자리가 바뀐 배 (채널이 꺼내 yPos로 알리고 탄 사람 자리를 따라 옮긴다) */
  readonly navMoved = new Set<string>();
  /** 12/10 4시간 귀항 · 5분 전 안내 (개발용으로 줄일 수 있다 — 실시간 서버 DEV_HOOKS + YACHT_SAIL_LIMIT_SEC, 채널 설정 yachtLimitMs) */
  limitMs = YACHT_SAIL_LIMIT_MS;
  warnMs = YACHT_BACK_WARN_MS;

  get size(): number {
    return this.byId.size;
  }

  /** 12/16 그 배의 자동 귀항 시간·[좀 더 머물기] 한 번 (쪽배는 요트의 절반 — 기본 2시간, 개발용으로 limitMs를 줄이면 같이 절반) */
  limitFor(d: { d: string }): number {
    return isDinghyDesign(d.d) ? Math.round((this.limitMs * DINGHY_SAIL_LIMIT_MS) / YACHT_SAIL_LIMIT_MS) : this.limitMs;
  }

  /** 그 사람이 타 있는 배 (없으면 undefined) */
  deckOf(visitorId: string): YachtDeck | undefined {
    const id = this.aboard.get(visitorId);
    return id ? this.byId.get(id) : undefined;
  }

  /** 그 칸의 배 (주인이 올라 있는 배만) */
  atBerth(b: number): YachtDeck | undefined {
    const id = this.byBerth.get(b);
    return id ? this.byId.get(id) : undefined;
  }

  byYacht(id: string): YachtDeck | undefined {
    return this.byId.get(id);
  }

  all(): IterableIterator<YachtDeck> {
    return this.byId.values();
  }

  /** 그 배의 정박 자리 (칸·자리표 — 모르는 디자인이면 null) */
  static dock(d: Pick<YachtDeck, "b" | "d" | "tier">): YachtDock | null {
    return yachtDock(d.b, d.d, d.tier);
  }

  /**
   * 주인이 갑판에 오른다 (증서를 검증한 뒤). 같은 배면 그대로 (다시 오름 — 손님·초대 유지), 그 칸에 다른 배가 있었으면(분양이 바뀜·칸 옮김) 옛 배를 지우고
   * 그 배 사람은 모두 내리게 한다. 주인이 다른 배에 손님으로 타 있었으면 거기서 내린다
   */
  board(owner: string, ownerName: string, y: { id: string; b: number; tier: YachtDeckTier; d: YachtDeckDesign; nm: string }): BoardResult {
    const evicted: BoardResult["evicted"] = [];
    const out = (d: YachtDeck) => evicted.push(...this.drop(d).map((v) => ({ v, id: d.id, b: d.b })));
    const cur = this.byId.get(y.id);
    // 같은 배가 다른 칸(칸 옮기기)·다른 모양(단계 올림)이면 새로 연다
    // 12/10 선장이 나간 뒤 서버가 몰던 배(gone)에 주인이 다시 오르면 그 배는 닫고 새로 (손님은 부잔교로)
    if (cur && (cur.gone || cur.owner !== owner || cur.b !== y.b || cur.tier !== y.tier || cur.d !== y.d)) out(cur);
    const there = this.atBerth(y.b);
    if (there && there.id !== y.id) out(there);
    const was = this.deckOf(owner);
    if (was && was.id !== y.id) this.offOne(was, owner);
    let deck = this.byId.get(y.id);
    if (!deck) {
      deck = { id: y.id, b: y.b, tier: y.tier, d: y.d, nm: y.nm, owner, ownerName, on: [], inv: new Map(), atSea: false, sail: null };
      this.byId.set(y.id, deck);
      this.byBerth.set(y.b, y.id);
    }
    deck.nm = y.nm;
    deck.ownerName = ownerName;
    if (!deck.on.includes(owner)) deck.on.unshift(owner);
    this.aboard.set(owner, deck.id);
    return { deck, evicted: evicted.filter((e) => e.v !== owner) };
  }

  /** 주인이 친구를 초대할 수 있는지 (못 하면 까닭) */
  canInvite(owner: string, target: string | null, now: number): YachtInvDeny | null {
    const deck = this.deckOf(owner);
    if (!deck || deck.owner !== owner) return "notAboard";
    // 12/16 쪽배는 혼자 타는 배 (초대 없음)
    if (isDinghyDesign(deck.d)) return "solo";
    if (deck.on.length >= yachtRiders(deck.d, deck.tier)) return "full";
    if (target !== null && deck.on.includes(target)) return "here";
    if (target !== null && now - (this.lastInv.get(`${owner}>${target}`) ?? -Infinity) < YACHT_REINVITE_MS) return "busy";
    return null;
  }

  /** 초대를 적는다 (canInvite가 통과한 뒤 — 로비가 받는 사람을 찾았을 때). 그 배 (없으면 null) */
  invite(owner: string, target: string, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    if (!deck || deck.owner !== owner) return null;
    for (const [v, until] of deck.inv) if (until <= now) deck.inv.delete(v);
    deck.inv.set(target, now + YACHT_INVITE_MS);
    this.lastInv.set(`${owner}>${target}`, now);
    if (this.lastInv.size > 2_000) this.lastInv.delete(this.lastInv.keys().next().value!);
    return deck;
  }

  /** 초대받은 사람이 탈 수 있는지 (탈 수 없으면 까닭) */
  canJoin(visitorId: string, id: string, now: number): YachtJoinDeny | null {
    const deck = this.byId.get(id);
    if (!deck) return "gone";
    if (deck.sail) return "sea";
    if (deck.on.includes(visitorId)) return null; // 이미 탔다 (다시 누름)
    const until = deck.inv.get(visitorId);
    if (until === undefined || until <= now) return "noInvite";
    if (deck.on.length >= yachtRiders(deck.d, deck.tier)) return "full";
    return null;
  }

  /** 손님이 탄다 (canJoin이 통과한 뒤). 다른 배에 타 있었으면 거기서 내린다 (주인이었으면 그 배는 닫힌다 — 그 손님들 목록) */
  join(visitorId: string, id: string): { deck: YachtDeck; left: LeaveResult } | null {
    const deck = this.byId.get(id);
    if (!deck) return null;
    let left: LeaveResult = null;
    const was = this.deckOf(visitorId);
    if (was && was.id !== id) left = this.leave(visitorId);
    deck.inv.delete(visitorId);
    if (!deck.on.includes(visitorId)) deck.on.push(visitorId);
    this.aboard.set(visitorId, id);
    return { deck, left };
  }

  /** 내린다. 주인이면 배를 닫고 손님 모두 (guests — 그 사람들도 이미 표에서 뺐다) */
  leave(visitorId: string): LeaveResult {
    const deck = this.deckOf(visitorId);
    if (!deck) return null;
    if (deck.owner === visitorId) {
      const guests = this.drop(deck).filter((v) => v !== visitorId);
      return { deck, owner: true, guests };
    }
    this.offOne(deck, visitorId);
    // 12/10 선장이 나간 배에 아무도 안 남으면 닫는다
    if (deck.gone && deck.on.length === 0) this.drop(deck);
    return { deck, owner: false, guests: [] };
  }

  /** 다시 이름을 맞춘다 (주인 이름이 바뀜). 바뀌었으면 true */
  rename(visitorId: string, name: string): boolean {
    const deck = this.deckOf(visitorId);
    if (!deck || deck.owner !== visitorId || deck.ownerName === name) return false;
    deck.ownerName = name;
    return true;
  }

  /** 화면에 보낼 표 (sidOf = 방문자 → 지금 sid, 이 채널에 없으면 undefined — 빠진다) */
  roster(sidOf: (visitorId: string) => Sid | undefined): YachtRosterEntry[] {
    const out: YachtRosterEntry[] = [];
    for (const d of this.byId.values()) {
      // 12/10 선장이 나간 배(gone)는 주인 sid 0 (아무도 아님 — 서버가 칸까지 몬다)
      const o = d.gone ? (0 as Sid) : sidOf(d.owner);
      if (o === undefined) continue;
      const on = d.on.map(sidOf).filter((s): s is Sid => s !== undefined);
      out.push({ id: d.id, b: d.b, tier: d.tier, d: d.d, nm: d.nm, ow: d.ownerName, o, on, ...(d.atSea ? { sea: true as const } : {}), ...(d.sail ? { sl: this.view(d) } : {}) });
    }
    return out;
  }

  snapshot(now: number): YachtSnapshot {
    return [...this.byId.values()].map((d) => ({
      id: d.id,
      b: d.b,
      tier: d.tier,
      d: d.d,
      nm: d.nm,
      owner: d.owner,
      ownerName: d.ownerName,
      on: [...d.on],
      inv: [...d.inv].filter(([, u]) => u > now),
      ...(d.sail ? { sail: { m: d.sail.m, ph: d.sail.ph, t0: d.sail.t0, s: d.sail.s, pose: { ...d.sail.pose }, from: d.sail.from, anc: d.sail.anc, ctl: d.sail.ctl, dl: d.sail.dl, ...(d.sail.au ? { au: true } : {}), ...(d.sail.q ? { q: true } : {}), ...(d.sail.fr ? { fr: true } : {}), ...(d.sail.st ? { st: { ...d.sail.st } } : {}), ...(d.sail.nv ? { nv: true } : {}), ...(d.sail.mh ? { mh: true } : {}), ...(d.sail.os ? { os: snapSchools(d.sail.os) } : {}) } } : {}),
      ...(d.gone ? { gone: true } : {}),
    }));
  }

  restore(raw: unknown): void {
    if (!Array.isArray(raw)) return;
    for (const r of raw as YachtSnapshot) {
      if (!r || typeof r.id !== "string" || typeof r.owner !== "string" || !isYachtDeckTier(r.tier) || !isYachtDeckDesign(r.d) || !yachtDock(r.b, r.d, r.tier) || this.byBerth.has(r.b)) continue;
      const on = Array.isArray(r.on) ? r.on.filter((v): v is string => typeof v === "string" && !this.aboard.has(v)) : [];
      if (!on.includes(r.owner) && !(r.gone === true && on.length > 0 && r.sail)) continue;
      const deck: YachtDeck = {
        id: r.id,
        b: r.b,
        tier: r.tier,
        d: r.d,
        nm: typeof r.nm === "string" ? r.nm : "",
        owner: r.owner,
        ownerName: typeof r.ownerName === "string" ? r.ownerName : "",
        on,
        inv: new Map(Array.isArray(r.inv) ? r.inv.filter((e): e is [string, number] => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number") : []),
        atSea: false,
        sail: restoreSail(r.sail, this.limitFor(r)),
        ...(r.gone === true ? { gone: true } : {}),
      };
      syncSea(deck);
      this.byId.set(deck.id, deck);
      this.byBerth.set(deck.b, deck.id);
      for (const v of on) this.aboard.set(v, deck.id);
    }
  }

  // ── 12/10 항해 (protocol yachtSail — 출항·운전·닻·귀항) ──

  /** 12/10 연안 운전 단계인데 칸 자리 그대로인지 ([연안 출항]만 누르고 아직 안 움직임 — 귀항은 바로 정박) */
  static atHome(deck: YachtDeck): boolean {
    const s = deck.sail;
    const base = YachtDecks.baseDock(deck);
    if (!s || s.ph !== "sail" || s.m !== "coast" || !base || s.pose.o) return false;
    const h = yachtDockPose(base);
    return Math.abs(s.pose.x - h.x) < 0.5 && Math.abs(s.pose.y - h.y) < 0.5 && s.pose.f === h.f;
  }

  /** 정박 자리표 (칸·디자인·단계) */
  static baseDock(d: Pick<YachtDeck, "b" | "d" | "tier">): YachtDock | null {
    return yachtDock(d.b, d.d, d.tier);
  }

  /** 지금 배 자리 (정박이면 칸 자리, 출항·귀항은 같은 시계의 길, 운전 중엔 주인이 보낸 자리) */
  static poseAt(deck: YachtDeck, now: number): YachtPose | null {
    const base = YachtDecks.baseDock(deck);
    if (!base) return null;
    const home = yachtDockPose(base);
    const s = deck.sail;
    if (!s || s.ph === "warn") return home;
    const t = (now - s.t0) / 1000;
    if (s.ph === "depart") {
      if (s.q) return yachtQuickDepartPose(home, deck.b, t);
      if (s.fr) return yachtHopPose(s.from ?? s.pose, deck.b, s.s, t, s.m === "open", s.st, base.g);
      return yachtDepartPose(home, deck.b, s.s, t, s.m === "open", s.st);
    }
    // 12/10 연안 귀항 자동 항해는 서버가 몰고 있는 자리
    if (s.ph === "return") return s.nv ? s.pose : s.q ? yachtQuickReturnPose(s.from ?? s.pose, home, deck.b, t) : yachtReturnPose(s.from ?? s.pose, home, deck.b, s.s, t);
    return s.pose;
  }

  /** 지금 자리에 놓은 자리표 (갑판 걷기·낚시 자리·좌석 판정) */
  static dockAt(deck: YachtDeck, now: number): YachtDock | null {
    return YachtDecks.dockAtImpl(deck, now);
  }

  /** 12/10 빠른 출항·귀항(q)에 걸리는 시간 (초 — 물길 길이로) */
  static quickSec(deck: YachtDeck): number {
    const s = deck.sail;
    const base = YachtDecks.baseDock(deck);
    if (!s || !base) return 4;
    const home = yachtDockPose(base);
    return s.ph === "return" ? yachtQuickReturnDur(s.from ?? s.pose, home, deck.b) : yachtQuickDepartDur(home, deck.b);
  }

  private static dockAtImpl(deck: YachtDeck, now: number): YachtDock | null {
    const base = YachtDecks.baseDock(deck);
    const p = base && deck.sail ? YachtDecks.poseAt(deck, now) : null;
    return base && p ? yachtDockAt(base, p) : base;
  }

  /**
   * 12/10 먼바다 자리 표시 (친구 위치·웹 낚시): 먼바다 운전 단계가 아니면 undefined. 닻을 내렸고 배 아래 어장이 있으면 1(평범) · 2(큰 어군), 아니면 0
   */
  static openGround(deck: YachtDeck, now: number): 0 | 1 | 2 | undefined {
    const s = deck.sail;
    if (!s || s.m !== "open" || s.ph !== "sail") return undefined;
    if (!s.anc || !s.os) return 0;
    // 닻을 내린 어장 (닻 내릴 때 머물게 한 어군 — 닻을 올릴 때까지 그대로)
    const g = heldSchool(s.os);
    void now;
    return g ? (g.big ? 2 : 1) : 0;
  }

  /** 화면에 보낼 항해 상태 (귀항 중이면 x·y·f = 귀항을 누른 때 자리). 12/10 dl·wa = 자동 귀항·안내 시각 (운전 단계까지), au = 자동 귀항 중 */
  static view(deck: YachtDeck, warnMs = YACHT_BACK_WARN_MS): YachtSailView {
    const s = deck.sail!;
    // 12/10 연안 귀항 자동 항해(nv)는 지금 자리 (그 뒤는 yPos)
    const p = s.ph === "return" && !s.nv ? (s.from ?? s.pose) : s.pose;
    const back = s.ph === "return" ? {} : { dl: s.dl, wa: s.dl - warnMs };
    // 12/10 바다에서 바로 다른 바다로(fr) 가는 출항은 x·y·f = 출발한 자리
    const q = s.ph === "depart" && s.fr ? (s.from ?? s.pose) : p;
    // 12/10 같은 바다: 먼바다 출항 중 시작 자리가 칸 자리와 다르면 알린다 (화면이 물보라 뒤 같은 자리에 배를 둔다)
    const def = s.st ? openSeaStart(deck.b) : null;
    const st = s.ph === "depart" && s.m === "open" && s.st && def && (s.st.x !== def.x || s.st.y !== def.y) ? { st: [s.st.x, s.st.y] as [number, number] } : {};
    return { ...st, m: s.m, ph: s.ph, t0: s.t0, ...(s.s ? { s: true as const } : {}), x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10, f: q.f, ...((s.ph === "sail" || s.nv) && q.o ? { o: q.o } : {}), ...(s.anc ? { anc: true as const } : {}), ...back, ...(s.au ? { au: true as const } : {}), ...(s.q && s.ph !== "sail" ? { q: true as const } : {}), ...(s.fr && s.ph === "depart" ? { fr: true as const } : {}), ...(s.nv && s.ph === "return" ? { nv: true as const } : {}), ...(deck.gone ? { cg: true as const } : {}) };
  }

  /** 이 표의 안내 시간(warnMs)으로 본 항해 상태 */
  view(deck: YachtDeck): YachtSailView {
    return YachtDecks.view(deck, this.warnMs);
  }

  /**
   * 주인이 [출항]. 12/10 연안은 연출 없이 바로 (빠른 출항 q — 칸을 빠져나와 1초 안쪽에 운전), 먼바다는 바로 출항 연출.
   * 항해 중(운전 단계)에 다른 바다를 고르면 그 자리에서 바로 그 바다로 (fr — 연안 ↔ 먼바다, 물보라 연출). 못 하면 까닭
   */
  startSail(owner: string, mode: YachtSailMode, short: boolean, now: number): SailDeny | null {
    const deck = this.deckOf(owner);
    if (!deck || deck.owner !== owner) return "notOwner";
    const m: YachtSailMode = isYachtSailMode(mode) ? mode : "coast";
    const cur = deck.sail;
    if (cur) {
      if (cur.ph === "return") return "return";
      if (cur.ph !== "sail") return "depart";
      if (cur.m === m) return "same";
      // 바다를 바꾼다: 닻·어군은 놓고, 지금 자리에서 출항 단계 (먼바다 시작 자리로 넘어가면 advance가 어군을 연다)
      // 12/10 [연안 출항] 뒤 아직 칸 자리 그대로면 [먼바다로]는 정박에서 [먼바다 출항]과 같은 연출 (칸에서 빠져나가는 길)
      const parked = YachtDecks.atHome(deck);
      if (cur.os) releaseSchools(cur.os, now);
      cur.os = null;
      cur.from = parked ? null : { ...cur.pose };
      cur.m = m;
      cur.ph = "depart";
      cur.t0 = now;
      cur.s = short;
      cur.q = false;
      cur.fr = !parked;
      cur.anc = false;
      cur.ctl = now;
      cur.st = m === "open" ? this.openStartFor(deck) : null;
      delete cur.bump;
      syncSea(deck);
      return null;
    }
    const base = YachtDecks.baseDock(deck);
    if (!base) return "none";
    const home = yachtDockPose(base);
    // 12/10 운영자 「출항할 때 딜레이가 너무 심함, 바로 출발」: 안내(warn) 없이 누르는 즉시 출항 — 먼바다는 출항 연출을 바로 시작한다.
    // 12/10 운영자 「부둣가에서 연안 출항할 때도 그냥 이동 바로 시작하는 거지, 빨리감기해서 내보내지 마」: 연안은 칸 자리에서 바로 운전 단계
    // (물길 자동 미끄러짐 없음 — 선장이 방향키·조이스틱으로 칸에서 몰고 나간다. 마리나 안 판·다른 칸은 protocol yachtCoastOkFor가 막는다).
    // 손님은 출항 뒤에도 칩 [내려 달라고 하기]로 내릴 수 있다
    if (m === "coast") deck.sail = { m, ph: "sail", t0: now, s: short, pose: { ...home }, from: null, anc: false, at: now, ctl: now, ask: new Map(), dl: now + this.limitFor(deck), v: { x: 0, y: 0 } };
    else deck.sail = { m, ph: "depart", t0: now, s: short, pose: home, from: null, anc: false, at: now, ctl: now, ask: new Map(), dl: now + this.limitFor(deck), st: this.openStartFor(deck) };
    syncSea(deck);
    return null;
  }

  /** 시간이 된 단계를 넘긴다 (서버 틱·메시지마다). 바뀐 배들 */
  advance(now: number): SailStep[] {
    const out: SailStep[] = [];
    for (const deck of this.byId.values()) {
      const s = deck.sail;
      // 12/10 연안 출항 뒤 칸 자리 그대로 4시간 → 바로 정박 (움직일 길이 없다)
      if (s && s.ph === "sail" && s.dl <= now && !deck.gone && YachtDecks.atHome(deck)) {
        deck.sail = null;
        syncSea(deck);
        out.push({ deck, from: "sail", to: "docked", auto: true });
        continue;
      }
      // 12/10 4시간이 다 됐다 → 저절로 귀항 (귀항을 누른 것과 같은 연출 — 짧은 판은 출항 때 것 그대로, 닻은 올린다)
      if (s && s.ph === "sail" && s.dl <= now && !deck.gone) {
        this.beginReturn(deck, s.s, now);
        s.au = true;
        out.push({ deck, from: "sail", to: "return", auto: true });
      }
      // 12/10 연안 귀항 자동 항해: 서버가 몬다 (시간으로 넘어가지 않고 칸에 닿으면 정박)
      if (s && s.ph === "return" && s.nv) {
        this.steer(deck, now, out);
        continue;
      }
      for (let guard = 0; s && deck.sail === s && guard < 4; guard++) {
        const end = yachtPhaseEnd(s, s.q ? YachtDecks.quickSec(deck) : undefined);
        if (end === null || end > now) break;
        const from = s.ph;
        if (s.ph === "warn") {
          s.ph = "depart";
          s.t0 = end;
        } else if (s.ph === "depart") {
          s.ph = "sail";
          s.t0 = end;
          const base = YachtDecks.baseDock(deck);
          // 12/10 같은 바다: 먼바다는 출항 때 정한 시작 자리 (그사이 다른 배가 그 자리에 와 있으면 다시 고른다)
          s.pose = s.q && base ? yachtQuickStart(yachtDockPose(base), deck.b) : s.m === "open" ? this.openStartFor(deck, s.st) : yachtCoastStart(deck.b);
          s.st = null;
          s.at = end;
          s.q = false;
          s.fr = false;
          s.from = null;
          // 12/10 먼바다: 이 배 어군을 연다 (시드 = 배 id + 출항 시각 — 같은 출항이면 같은 어군)
          if (s.m === "open") {
            s.os = initSchools(openSeaSeed(`${deck.id}|${end}`), s.pose, end, this.othersAt(deck));
            s.osDirty = true;
          }
        } else if (s.ph === "return") {
          deck.sail = null;
          syncSea(deck);
          out.push({ deck, from, to: "docked", ...(s.mh ? { home: true as const } : {}) });
          break;
        }
        syncSea(deck);
        out.push({ deck, from, to: s.ph });
        // 12/10 선장이 나간 배가 연안 운전 단계가 됐다 (빠른 출항 중에 나감) → 바로 자동 귀항
        if (deck.gone && s.ph === "sail" && s.m === "coast") {
          this.beginReturn(deck, s.s, now);
          out.push({ deck, from: "sail", to: "return" });
          if (s.nv) this.steer(deck, now, out);
          break;
        }
      }
    }
    return out;
  }

  /**
   * 12/10 귀항을 시작한다 (운전 단계에서 — [귀항]·4시간·선장 나감). 연안은 자동 항해(nv — 물 위 길찾기 → 마리나 물길, 서버가 몬다),
   * 길을 못 찾으면 기존 빠른 물길(q). 먼바다는 귀항 연출 그대로
   */
  private beginReturn(deck: YachtDeck, short: boolean, now: number): void {
    const s = deck.sail!;
    s.from = { ...s.pose };
    s.ph = "return";
    s.t0 = now;
    s.s = short;
    s.anc = false;
    s.fr = false;
    s.q = false;
    s.nv = false;
    s.nav = null;
    s.mh = false;
    delete s.bump;
    if (s.m === "coast") {
      const nav = this.plan(deck, s.pose, now);
      if (nav) {
        s.nv = true;
        s.nav = nav;
      } else s.q = true;
    }
    syncSea(deck);
  }

  /** 지금 자리에서 칸까지 자동 항해 길 (avoid = 피할 다른 배 몸통) */
  private plan(deck: YachtDeck, from: YachtPose, now: number, avoid: { x: number; y: number; w: number; h: number }[] = []): Nav | null {
    const base = YachtDecks.baseDock(deck);
    if (!base) return null;
    const legs = yachtHomePlan(base.g, from, yachtDockPose(base), deck.b, deck.tier, avoid);
    if (!legs || !legs.length) return null;
    return { run: { legs, k: 0, s: 0, v: 0, wait: 0 }, at: now, lp: { ...from }, idle: 0, re: now + YACHT_NAV_REPLAN_MS };
  }

  /** 연안에서 같이 떠 있는 다른 배 몸통 (자동 항해가 피하거나 기다릴 것 — 정박한 배는 마리나 안이라 빼고) */
  private coastBoats(deck: YachtDeck, now: number): { x: number; y: number; w: number; h: number }[] {
    const out: { x: number; y: number; w: number; h: number }[] = [];
    for (const d of this.byId.values()) {
      const s = d.sail;
      if (d === deck || !s || s.m !== "coast") continue;
      const g = YachtDecks.baseDock(d)?.g;
      const p = g ? YachtDecks.poseAt(d, now) : null;
      if (!g || !p || inOpenSea(p.x, p.y)) continue;
      out.push(yachtBumpRect(g, p));
    }
    return out;
  }

  /**
   * 12/10 자동 항해 한 번 몰기 (지난번부터 지금까지 50ms씩): 길에 다른 배가 끼면 그 앞에서 기다리고(배끼리 튕기지 않게),
   * 기다린 지 YACHT_NAV_REPLAN_MS면 그 배를 피해 길을 다시 찾고, YACHT_NAV_STUCK_MS 넘게 못 가면 기존 빠른 물길(q)로. 칸에 닿으면 정박
   */
  private steer(deck: YachtDeck, now: number, out: SailStep[]): void {
    const s = deck.sail!;
    const base = YachtDecks.baseDock(deck);
    if (!base) return;
    const g = base.g;
    // 되살린 배(길 없음)·튕겨 밀린 배는 지금 자리에서 다시 찾는다
    if (!s.nav || Math.hypot(s.pose.x - s.nav.lp.x, s.pose.y - s.nav.lp.y) > 0.5) {
      if (YachtDecks.bumping(deck, now)) return;
      const idle = s.nav?.idle ?? 0;
      s.nav = this.plan(deck, s.pose, now);
      if (!s.nav) return this.quickHome(deck, now, out);
      s.nav.idle = idle;
    }
    const nav = s.nav;
    if (YachtDecks.bumping(deck, now)) {
      nav.at = now;
      return;
    }
    const others = this.coastBoats(deck, now);
    const gap = YACHT_BUMP_GAP;
    const touchG = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > -gap && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > -gap;
    const dist = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));
    // 다른 배에 닿게 되면 기다린다 (이미 닿아 있으면 멀어지는 걸음만)
    const blocked = (p: YachtPose) => {
      if (!others.length) return false;
      const r = yachtBumpRect(g, p);
      const r0 = yachtBumpRect(g, s.pose);
      return others.some((o) => touchG(r, o) && (!touchG(r0, o) || dist(r, o) < dist(r0, o)));
    };
    let t = Math.max(nav.at, now - 60_000);
    let moved = false;
    while (t < now) {
      const dt = Math.min(50, now - t);
      t += dt;
      const was = s.pose;
      const r = yachtNavStep(nav.run, dt, blocked);
      s.pose = r.pose;
      const step = Math.hypot(r.pose.x - was.x, r.pose.y - was.y);
      if (step > 0.01 || r.pose.f !== was.f || r.pose.o !== was.o) moved = true;
      nav.idle = step > 0.01 ? 0 : nav.idle + dt;
      if (r.done) {
        deck.sail = null;
        syncSea(deck);
        this.navMoved.delete(deck.id);
        out.push({ deck, from: "return", to: "docked", ...(s.mh ? { home: true as const } : {}) });
        return;
      }
    }
    // 빠르기 (다른 배가 들이받을 때 튕김 셈 — 지금 구간 방향 × 빠르기)
    const L = nav.run.legs[Math.min(nav.run.k, nav.run.legs.length - 1)];
    s.v = L ? { x: ((L.bx - L.ax) / L.len) * nav.run.v, y: ((L.by - L.ay) / L.len) * nav.run.v } : { x: 0, y: 0 };
    nav.at = now;
    nav.lp = { ...s.pose };
    s.at = now;
    if (moved) this.navMoved.add(deck.id);
    // 길에 낀 배: 기다리다 그 배를 피해 다시 찾고, 오래 막히면 빠른 물길로
    if (nav.idle >= YACHT_NAV_STUCK_MS) return this.quickHome(deck, now, out);
    if (nav.run.wait >= YACHT_NAV_REPLAN_MS && now >= nav.re && yachtNavAtSea(nav.run)) {
      nav.re = now + YACHT_NAV_REPLAN_MS;
      const pad = YACHT_NAV_BOAT_PAD;
      const again = this.plan(deck, s.pose, now, others.map((o) => ({ x: o.x - pad, y: o.y - pad, w: o.w + pad * 2, h: o.h + pad * 2 })));
      if (again) {
        again.idle = nav.idle;
        again.re = nav.re;
        s.nav = again;
      }
    }
  }

  /** 자동 항해가 막혔다 → 지금 자리에서 기존 빠른 물길로 (1.2초 안쪽) */
  private quickHome(deck: YachtDeck, now: number, out: SailStep[]): void {
    const s = deck.sail!;
    s.nv = false;
    s.nav = null;
    s.q = true;
    s.from = { ...s.pose };
    s.t0 = now;
    out.push({ deck, from: "return", to: "return" });
  }

  /** 12/10 다음 자동 귀항 시각 (운전 단계 배 중 가장 이른 것 — DO 알람). 없으면 null */
  due(): number | null {
    let at: number | null = null;
    for (const d of this.byId.values()) if (d.sail?.ph === "sail" && (at === null || d.sail.dl < at)) at = d.sail.dl;
    return at;
  }

  /** 12/10 선장 [좀 더 머물기]: 운전 단계이고 안내가 뜬 뒤(귀항 5분 전부터)면 자동 귀항을 4시간 뒤로. 늘렸으면 그 배 */
  stay(owner: string, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || !s || s.ph !== "sail" || now < s.dl - this.warnMs || now >= s.dl) return null;
    s.dl += this.limitFor(deck);
    s.ctl = now;
    return deck;
  }

  /** 시간으로 넘어갈 단계가 남은 배가 있는지 (틱을 계속 돌릴지) */
  get timed(): boolean {
    for (const d of this.byId.values()) if (d.sail && d.sail.ph !== "sail") return true;
    return false;
  }

  /** 주인이 몬 배 자리 (운전 단계 · 닻 안 내림). 받아 준 자리 (아니면 null — 화면에 지금 자리를 다시 알린다) */
  drive(owner: string, to: YachtPose, now: number): YachtPose | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || !s || s.ph !== "sail") return null;
    const base = YachtDecks.baseDock(deck);
    if (!base) return null;
    s.ctl = now;
    // 12/10 같은 바다: 튕겨 미끄러지는 중엔 주인 자리를 받지 않는다 (화면이 끝자리로 미끄러진 뒤 이어서 보낸다)
    if (YachtDecks.bumping(deck, now)) return null;
    // 12/10 연안은 내 칸 기준 판정 (칸에서 바로 몰고 나간다 — 마리나 안 물도 다니고, 판·말뚝·다른 칸은 막힌다)
    const p = yachtAcceptPose(base.g, s.pose, to, now - s.at, s.m === "open" ? openSeaOk : undefined, deck.b);
    if (!p) return null;
    if (s.anc && Math.hypot(p.x - s.pose.x, p.y - s.pose.y) < 0.5 && p.f === s.pose.f && p.o === s.pose.o) return null;
    // 12/10 같은 바다: 다른 배에 닿으면 튕긴다 (살살 대면 막기만)
    const hit = this.bumpCheck(deck, base.g, p, now);
    if (hit === "block") return null;
    // 12/10 닻 자동: 닻을 내린 채 몰기 시작하면 저절로 올린다 (어군도 놓는다 — 화면은 멈추는 그 프레임에 저절로 내린다 · yAnc)
    if (s.anc) {
      s.anc = false;
      if (s.os && releaseSchools(s.os, now)) s.osDirty = true;
      this.anchorDirty = true;
    }
    if (hit) {
      if (s.os && tendSchools(s.os, s.pose, now, undefined, this.othersAt(deck))) s.osDirty = true;
      return s.pose;
    }
    const vel = { x: p.x - s.pose.x, y: p.y - s.pose.y };
    const dt = Math.max(50, now - s.at) / 1000;
    s.v = { x: vel.x / dt, y: vel.y / dt };
    s.pose = p;
    s.at = now;
    // 12/10 먼바다: 멀어진 어군은 앞쪽에 새로 (다른 배 바로 밑은 피해서)
    if (s.os && tendSchools(s.os, p, now, vel, this.othersAt(deck))) s.osDirty = true;
    return p;
  }

  // ── 12/10 같은 바다 (protocol yachtMeet) ──

  /** 튕겨 미끄러지는 중인지 */
  static bumping(deck: YachtDeck, now: number): boolean {
    return !!deck.sail?.bump && now < deck.sail.bump;
  }

  /** 같은 바다(연안·먼바다)에서 운전 단계인 다른 배들 (자리표가 있는 것만) */
  private seaMates(deck: YachtDeck): { d: YachtDeck; s: Sail; g: YachtGeom }[] {
    const m = deck.sail?.m;
    const out: { d: YachtDeck; s: Sail; g: YachtGeom }[] = [];
    for (const d of this.byId.values()) {
      const s = d.sail;
      // 12/10 연안 귀항 자동 항해 중인 배도 같은 바다 배 (부딪히면 튕긴다 — 자동 항해는 밀린 자리에서 길을 다시 찾는다)
      if (d === deck || !s || !(s.ph === "sail" || (s.ph === "return" && s.nv)) || s.m !== m || inOpenSea(s.pose.x, s.pose.y) !== (m === "open")) continue;
      const g = YachtDecks.baseDock(d)?.g;
      if (g) out.push({ d, s, g });
    }
    return out;
  }

  /** 먼바다에 떠 있는 다른 배 자리 (어군이 그 밑에 생기지 않게) */
  othersAt(deck: YachtDeck): { x: number; y: number }[] {
    if (deck.sail?.m !== "open") return [];
    return this.seaMates(deck).map((o) => ({ x: o.s.pose.x, y: o.s.pose.y }));
  }

  /**
   * 먼바다 시작 자리: 칸 자리 (또는 prefer — 출항 때 정한 자리)가 비어 있으면 그 자리, 다른 배가 떠 있거나(운전 단계) 먼저 나가는 배가 잡아 둔 자리면 비어 있는 다른 자리
   */
  private openStartFor(deck: YachtDeck, prefer?: YachtPose | null): YachtPose {
    const g = YachtDecks.baseDock(deck)?.g;
    if (!g) return prefer ?? openSeaStart(deck.b);
    const taken: { g: YachtGeom; pose: YachtPose }[] = [];
    for (const d of this.byId.values()) {
      const s = d.sail;
      if (d === deck || !s || s.m !== "open") continue;
      const og = YachtDecks.baseDock(d)?.g;
      if (!og) continue;
      if (s.ph === "sail") taken.push({ g: og, pose: s.pose });
      else if (s.ph === "depart" && s.st) taken.push({ g: og, pose: s.st });
    }
    if (prefer && openSeaOk(g, prefer) && !taken.some((o) => yachtBoatsTouch(g, prefer, o.g, o.pose, 40))) return prefer;
    return openSeaStartFree(deck.b, g, taken);
  }

  /** 주인이 보낸 자리 p가 같은 바다 다른 배에 닿는지: null = 괜찮음 · "block" = 받지 않음 · true = 튕겼다 (두 배 자리를 고치고 bumps에 적었다) */
  private bumpCheck(deck: YachtDeck, g: YachtGeom, p: YachtPose, now: number): null | "block" | true {
    const s = deck.sail!;
    const mates = this.seaMates(deck);
    if (!mates.length) return null;
    // 12/10 연안은 배마다 내 칸 기준 판정 (튕긴 자리가 마리나 판·다른 칸에 걸리지 않게)
    const okOf = (b: number) => (s.m === "open" ? openSeaOk : yachtCoastOkFor(b));
    const ok = okOf(deck.b);
    for (const o of mates) {
      // 상대가 아직 미끄러지는 중이면 막기만 (튕김이 겹치지 않게)
      if (YachtDecks.bumping(o.d, now)) {
        if (yachtBoatsTouch(g, p, o.g, o.s.pose) && !yachtBoatsTouch(g, s.pose, o.g, o.s.pose)) return "block";
        continue;
      }
      const v = now - o.s.at < 300 ? o.s.v : undefined;
      // 바로 전 빠르기 (300ms 안에 받은 것만 — 멈췄다 살살 대면 세게 튕기지 않게)
      const va = now - s.at < 300 ? s.v : undefined;
      const r = yachtBump({ g, from: s.pose, to: p, dtMs: now - s.at, ...(va ? { v: va } : {}) }, { g: o.g, pose: o.s.pose, ...(v ? { v } : {}), anc: o.s.anc }, ok, mates.filter((q) => q !== o).map((q) => ({ g: q.g, pose: q.s.pose })), okOf(o.d.b));
      if (r.kind === "free") continue;
      if (r.kind === "block") return "block";
      s.pose = r.a;
      s.at = now;
      s.v = { x: 0, y: 0 };
      s.bump = now + r.ms;
      o.s.pose = r.b;
      o.s.at = now;
      o.s.v = { x: 0, y: 0 };
      o.s.bump = now + r.ms;
      this.bumps.push({ a: { id: deck.id, p: r.a }, b: { id: o.d.id, p: r.b }, ms: r.ms, k: r.k, at: r.at });
      return true;
    }
    return null;
  }

  /** 닻 내리기·올리기 (운전 단계). 바뀌었으면 그 배 */
  anchor(owner: string, on: boolean, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || !s || s.ph !== "sail") return null;
    s.ctl = now;
    if (s.anc === on) return null;
    s.anc = on;
    // 12/10 먼바다: 닻을 내린 어장은 닻을 올릴 때까지 그 자리에 (닻 안 내린 어장만 흘러간다)
    if (s.os) {
      if (on ? holdSchool(s.os, s.pose, now) : releaseSchools(s.os, now)) s.osDirty = true;
    }
    return deck;
  }

  /** [귀항] (운전 단계 — 옛 저장의 안내(warn) 중이면 출항을 그만두고 바로 정박). 바뀌었으면 그 배 */
  returnHome(owner: string, short: boolean, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || !s) return null;
    s.ctl = now;
    if (s.ph === "warn") {
      deck.sail = null;
      syncSea(deck);
      return deck;
    }
    if (s.ph !== "sail") return null;
    // 12/10 연안 출항 뒤 아직 칸 자리 그대로면 바로 정박 (칸에서 바로 몰고 나가는 출항 — 움직이지 않았으면 돌아갈 길이 없다)
    if (YachtDecks.atHome(deck)) {
      deck.sail = null;
      syncSea(deck);
      return deck;
    }
    // 12/10 운영자 「연안에서 귀항하기를 누르면 부둣가로 천천히, 순간이동하지 말고」: 연안은 자동 항해 (보통 운전 속도로 칸까지)
    this.beginReturn(deck, short, now);
    // 12/10 운영자 「귀항을 누르면 자동으로 그냥 다 배에서 내리게」: 칸에 닿으면 모두 부잔교로 (advance·steer의 docked 단계에 home)
    s.mh = true;
    return deck;
  }

  /**
   * 12/10 연안 운전 중 내 칸 정박 자리에 멈춤 → 그 자리에서 정박 (화면이 보낸다 — 칸을 한 번 벗어났거나 선장이 키를 놓았을 때).
   * 서버는 자리(yachtAtBerth)·멈춘 시간(마지막으로 자리를 받은 뒤 YACHT_BERTH_DOCK_MS)만 다시 본다. 손님은 그대로 (내리고 싶은 사람만 트랩에서). 정박했으면 그 배
   */
  dockHere(owner: string, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || deck.gone || !s || s.m !== "coast" || s.ph !== "sail" || YachtDecks.bumping(deck, now)) return null;
    const base = YachtDecks.baseDock(deck);
    if (!base || !yachtAtBerth(yachtDockPose(base), s.pose) || now - s.at < YACHT_BERTH_DOCK_MS - 500) return null;
    deck.sail = null;
    syncSea(deck);
    return deck;
  }

  /**
   * 12/10 선장 [귀항 그만두기]·방향키: 연안 귀항 자동 항해를 멈추고 그 자리에서 운전 단계로 (선장이 나간 배는 안 된다).
   * 4시간 자동 귀항이었으면 그만둔 때부터 다시 4시간. 바뀌었으면 그 배
   */
  stopReturn(owner: string, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || deck.gone || !s || s.ph !== "return" || !s.nv) return null;
    s.ph = "sail";
    s.t0 = now;
    s.nv = false;
    s.nav = null;
    s.q = false;
    s.from = null;
    s.anc = false;
    s.at = now;
    s.ctl = now;
    s.v = { x: 0, y: 0 };
    if (s.au || s.dl <= now + this.warnMs) s.dl = now + this.limitFor(deck);
    s.au = false;
    s.mh = false;
    this.navMoved.delete(deck.id);
    syncSea(deck);
    return deck;
  }

  /**
   * 12/10 연안 항해 중 선장이 나갔다 (유예가 끝남): 손님이 남아 있으면 배를 닫지 않고 서버가 자동 항해로 칸까지 몬다 (gone — 닿으면 닫고 손님은 부잔교로).
   * 손님이 없거나 먼바다면 null (예전처럼 바로 닫는다). 그 배
   */
  captainLeft(owner: string, online: (v: string) => boolean, now: number): YachtDeck | null {
    const deck = this.deckOf(owner);
    const s = deck?.sail;
    if (!deck || deck.owner !== owner || !s || s.m !== "coast" || s.ph === "warn") return null;
    if (s.ph === "depart" && !s.q) return null;
    // 12/10 연안 출항 뒤 아직 칸 자리 그대로면 예전처럼 바로 닫는다 (손님은 부잔교로)
    if (YachtDecks.atHome(deck)) return null;
    if (!deck.on.some((v) => v !== owner && online(v))) return null;
    deck.gone = true;
    deck.on = deck.on.filter((v) => v !== owner);
    this.aboard.delete(owner);
    s.ask.clear();
    if (s.ph === "sail") {
      this.beginReturn(deck, true, now);
      s.au = false;
    }
    return deck;
  }

  /** 선장 조작 (걷기·초대 등 — 갇힘 방지 시계) */
  touch(owner: string, now: number): void {
    const deck = this.deckOf(owner);
    if (deck?.sail && deck.owner === owner) deck.sail.ctl = now;
  }

  /** 선장이 YACHT_IDLE_FREE_MS 넘게 조작이 없는지 */
  static idle(deck: YachtDeck, now: number, ms: number): boolean {
    return !!deck.sail && now - deck.sail.ctl >= ms;
  }

  /** 배를 닫는다 → 타 있던 사람 전부 (표에서 뺐다) */
  private drop(deck: YachtDeck): string[] {
    this.byId.delete(deck.id);
    if (this.byBerth.get(deck.b) === deck.id) this.byBerth.delete(deck.b);
    for (const v of deck.on) if (this.aboard.get(v) === deck.id) this.aboard.delete(v);
    return [...deck.on];
  }

  private offOne(deck: YachtDeck, visitorId: string): void {
    deck.sail?.ask.delete(visitorId);
    deck.on = deck.on.filter((v) => v !== visitorId);
    if (this.aboard.get(visitorId) === deck.id) this.aboard.delete(visitorId);
  }
}

/** atSea(손님이 못 내리는 때)를 항해 단계에 맞춘다 */
function syncSea(deck: YachtDeck): void {
  deck.atSea = yachtSailLocked(deck.sail);
}

const isPose = (p: unknown): p is YachtPose => !!p && typeof (p as YachtPose).x === "number" && typeof (p as YachtPose).y === "number" && Number.isFinite((p as YachtPose).x) && Number.isFinite((p as YachtPose).y);
const PHASES: readonly YachtSailPhase[] = ["warn", "depart", "sail", "return"];
function restoreSail(raw: unknown, limitMs = YACHT_SAIL_LIMIT_MS): Sail | null {
  const r = raw as SailSnap | undefined;
  if (!r || !isYachtSailMode(r.m) || !PHASES.includes(r.ph as YachtSailPhase) || typeof r.t0 !== "number" || !isPose(r.pose)) return null;
  const f = (p: YachtPose): YachtPose => ({ x: p.x, y: p.y, f: p.f < 0 ? -1 : 1, ...(p.o === 1 || p.o === -1 ? { o: p.o } : {}) });
  // 12/10 dl이 없는 옛 저장(4시간 귀항 전)은 지금 단계 시작 + 4시간
  const dl = typeof r.dl === "number" && Number.isFinite(r.dl) ? r.dl : r.t0 + limitMs;
  return { m: r.m, ph: r.ph as YachtSailPhase, t0: r.t0, s: r.s === true, pose: f(r.pose), from: isPose(r.from) ? f(r.from) : null, anc: r.anc === true, at: r.t0, ctl: typeof r.ctl === "number" ? r.ctl : r.t0, ask: new Map(), dl, ...(r.au === true ? { au: true } : {}), ...(r.q === true ? { q: true } : {}), ...(r.fr === true ? { fr: true } : {}), ...(isPose(r.st) ? { st: f(r.st) } : {}), ...(r.nv === true && r.ph === "return" ? { nv: true, nav: null } : {}), ...(r.mh === true && r.ph === "return" ? { mh: true } : {}), ...(r.m === "open" && r.ph === "sail" ? { os: restoreSchools(r.os), osDirty: true } : {}) };
}
