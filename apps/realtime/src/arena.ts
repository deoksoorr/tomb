import {
  ARENA_AMMO_MAX,
  ARENA_AMMO_START,
  ARENA_BALL_MAX_MS,
  ARENA_BOARD,
  ARENA_BOARD_REACH,
  ARENA_BREAK_MS,
  ARENA_COUNTDOWN_MS,
  ARENA_DC_LOSE_MS,
  ARENA_EXIT,
  ARENA_FIELD,
  ARENA_HIT_DMG,
  ARENA_HIT_R,
  ARENA_HP,
  ARENA_MAX_ROUNDS,
  ARENA_PILES,
  ARENA_PILE_REACH,
  ARENA_QUEUE_MAX,
  ARENA_RAMPARTS,
  ARENA_READY_MS,
  ARENA_ROUNDS_TO_WIN,
  ARENA_ROUND_MS,
  ARENA_SCOOP_MS,
  ARENA_SPAWNS,
  ARENA_SPEED,
  ARENA_SPEED_TOLERANCE,
  ARENA_SUDDEN_MS,
  ARENA_TEAM_SIZE,
  ARENA_THROW_SERVER_CD_MS,
  ARENA_WALLS,
  ARENA_WALL_HITS,
  ARENA_WALL_RESPAWN_MS,
  arenaBallPos,
  arenaWallBallBox,
  inArenaFence,
  isArenaStake,
  type ArenaBox,
  type ArenaCancelWhy,
  type ArenaDenyWhy,
  type ArenaEndWhy,
  type ArenaMode,
  type ArenaPay,
  type ArenaPhase,
  type ArenaQEntry,
  type ArenaResultBody,
  type ArenaResultReply,
  type ArenaRoundLog,
  type ArenaRoundWhy,
  type ArenaStartBody,
  type ArenaStartResult,
  type ArenaStateView,
  type ArenaTeam,
  type S2C,
} from "@tomb/protocol";
import { MoveBudget } from "./logic";

// 12/3 눈싸움 배틀존 (protocol arena.ts): 채널 하나의 줄 서기·준비 확인·경기 한 판. 판정은 전부 여기서 (화면은 그리기만).
// 소켓·피어를 직접 만지지 않고 ArenaHallHost로만 (ChannelCore가 잇는다) — Node에서 그대로 단위 테스트한다 (arena.test.ts).
// 메모리에만 둔다: DO가 경기 중에 재시작하면 경기는 사라지고, ChannelDO가 저장해 둔 무효 결과를 웹에 보낸다 (건 포인트 돌려받기).

/** 끝난 경기를 보여 주는 시간 (그 뒤 arState null) */
export const ARENA_END_SHOW_MS = 5_000;
/** 줄 서기·빠지기·준비 답 연결당 최소 간격 */
export const ARENA_JOIN_GAP_MS = 300;
/** 퍼 담기 시작·멈춤 연결당 최소 간격 */
export const ARENA_SCOOP_GAP_MS = 150;
/** 울타리 안 구경꾼을 다시 내보내는(막혔다고 다시 알리는) 사람마다 최소 간격 */
export const ARENA_SWEEP_GAP_MS = 1_000;
/** 경기가 없을 때 울타리 안을 훑는 최소 간격 (틱마다 마을 사람 전체를 보지 않게) */
export const ARENA_IDLE_SCAN_MS = 500;
/** 다시 설 눈벽 자리에 선수 발이 있으면 이만큼 뒤에 다시 본다 */
export const ARENA_WALL_RETRY_MS = 1_000;
/** 눈덩이가 경기장(ARENA_FIELD) 밖으로 이만큼 나가면 떨어진다 */
const BALL_FIELD_SLACK = 8;
/** 내보내는 자리 사람 사이 간격 (px) */
const EXIT_GAP = 14;
/** 선수 걷기 예산 (초당 ARENA_SPEED × 여유, 모아 둘 수 있는 건 0.5초 분량) */
const FIGHTER_RATE = ARENA_SPEED * ARENA_SPEED_TOLERANCE;
const FIGHTER_BURST = FIGHTER_RATE * 0.5;

/** 채널이 알려 주는 사람 (here = 마을 맵·실내 아님, on = 소켓 있음) */
export type ArenaPeer = { sid: number; visitorId: string; name: string; x: number; y: number; on: boolean; here: boolean };

export interface ArenaHallHost {
  now(): number;
  /** 채널 번호 (판 번호·웹 본문) */
  ch(): number;
  peerOf(visitorId: string): ArenaPeer | null;
  /** 마을 맵 사람 모두 (울타리 안 구경꾼 내보내기) */
  villagers(): Iterable<ArenaPeer>;
  send(sid: number, msg: S2C): void;
  /** 마을 맵 모두에게 */
  broadcast(msg: S2C): void;
  /** 서버 위치를 (x,y)로 옮기고 그 사람에게 arPos (자리·탈것을 놓는다) */
  place(sid: number, x: number, y: number): void;
  requestTick(): void;
  random(): number;
  /** 웹에 경기 시작을 알린다 (없으면 바로 시작) */
  start?(b: ArenaStartBody): Promise<ArenaStartResult>;
  /** 웹에 결과를 보낸다 (다시 보내기는 host 안에서). 없으면 정산 없음 */
  result?(b: ArenaResultBody): Promise<ArenaResultReply | null>;
}

/** tm = 2대2에서 고른 팀 (없으면 아무 팀 — 남은 자리를 채운다) */
type QItem = { visitorId: string; sid: number; name: string; mode: ArenaMode; stake: number; tm?: ArenaTeam };
type CheckWho = { visitorId: string; sid: number; name: string; tm: ArenaTeam };
type Check = { id: string; mode: ArenaMode; stake: number; until: number; who: CheckWho[]; ok: Set<string>; starting: boolean };
type Fighter = {
  visitorId: string;
  sid: number;
  name: string;
  tm: ArenaTeam;
  /** 팀 안 번호 (시작 자리) */
  i: number;
  hp: number;
  am: number;
  out: boolean;
  /** 없어진 시각 (있으면 null) — 판이 바뀌어도 이어 간다 */
  gone: number | null;
  /** 퍼 담는 더미 번호 (-1 = 안 함) */
  pile: number;
  scoopAt: number;
  lastThrow: number;
  budget: MoveBudget;
};
type Ball = { n: number; vis: string; tm: ArenaTeam; x: number; y: number; a: number; at: number; t: number };
type Match = {
  id: string;
  mode: ArenaMode;
  stake: number;
  ch: number;
  at: number;
  ph: ArenaPhase;
  rd: number;
  sc: [number, number];
  end: number;
  liveAt: number;
  f: Fighter[];
  w: number[];
  wr: number[];
  balls: Ball[];
  n: number;
  rounds: ArenaRoundLog[];
  hits: [number, number];
  sent: boolean;
};

const B36 = "0123456789abcdefghijklmnopqrstuvwxyz";
/** 판정 중 단계가 바뀌었는지 다시 읽기 (TS 좁히기를 피한다) */
const phaseOf = (m: Match): ArenaPhase => m.ph;
const sameEntry = (a: { visitorId: string }, v: string) => a.visitorId === v;
/** 아무 팀 사람을 넣는 차례 (아무도 팀을 안 고르면 [q0,q3] 대 [q1,q2] — 같이 줄 선 두 사람이 늘 한 팀이 되지 않게) */
const ANY_ORDER: readonly ArenaTeam[] = [0, 1, 1, 0];

/**
 * 줄(같은 방식·건 포인트, 선 차례대로)에서 한 경기를 뽑는다. 팀을 고른 사람은 그 팀에 (join이 팀마다 size명까지만 받는다),
 * 아무 팀 사람이 남은 자리를 선 차례대로 채운다. 모자라면 null
 */
export function pickTeams<T extends { tm?: ArenaTeam }>(list: readonly T[], size: number): [T, ArenaTeam][] | null {
  const out: [T, ArenaTeam][] = [];
  const n: [number, number] = [0, 0];
  for (const e of list) {
    if (e.tm === undefined || n[e.tm] >= size) continue;
    n[e.tm]++;
    out.push([e, e.tm]);
  }
  let k = 0;
  for (const e of list) {
    if (n[0] + n[1] >= size * 2) break;
    if (e.tm !== undefined) continue;
    let t = ANY_ORDER[k++ % ANY_ORDER.length];
    if (n[t] >= size) t = t === 0 ? 1 : 0;
    n[t]++;
    out.push([e, t]);
  }
  if (n[0] + n[1] < size * 2) return null;
  // 선 차례대로 (준비 확인 창 순서)
  return out.sort((a, b) => list.indexOf(a[0]) - list.indexOf(b[0]));
}

export class ArenaHall {
  private q: QItem[] = [];
  private check: Check | null = null;
  private m: Match | null = null;
  private stateDirty = false;
  private lastBoard = "";
  private readonly swept = new Map<string, number>();
  private lastScan = -Infinity;

  constructor(private readonly host: ArenaHallHost) {}

  /** 준비 확인·경기가 돌고 있다 (틱을 계속 돌려야 한다) */
  get active(): boolean {
    return this.check !== null || this.m !== null;
  }

  /** 테스트·디버그용 */
  get queue(): readonly ArenaQEntry[] {
    return this.q.map((e) => ({ sid: e.sid, name: e.name, mode: e.mode, stake: e.stake, ...(e.tm !== undefined ? { tm: e.tm } : {}) }));
  }

  get state(): ArenaStateView | null {
    return this.m ? this.view(this.m) : null;
  }

  /** 경기 중(끝 화면 전) 선수인가 — 걷기 제한·자리·탈것·눈싸움 막기 */
  locked(visitorId: string): boolean {
    return !!this.m && this.m.ph !== "end" && this.m.f.some((f) => sameEntry(f, visitorId));
  }

  /**
   * 12/3 울타리 안(inArenaFence)에 있어도 되는가: 지금 경기(끝 화면 포함)의 선수만. 경기가 없으면 아무도 (준비 확인 중인 사람도 — 경기가 시작돼 자리에 놓일 때부터)
   */
  mayEnter(visitorId: string): boolean {
    return !!this.m && this.m.f.some((f) => sameEntry(f, visitorId));
  }

  /** 들어오면 안 되는 사람이 울타리 안에 있으면 바로 입구 밖으로 (입장·다시 붙기·순간이동·맵 옮기기 뒤). 옮겼으면 true */
  guard(visitorId: string, now: number): boolean {
    const p = this.host.peerOf(visitorId);
    if (!p || !p.here || !inArenaFence(p.x, p.y) || this.mayEnter(visitorId)) return false;
    const at = exitSpot(0, 1);
    this.swept.set(visitorId, now);
    this.host.place(p.sid, at.x, at.y);
    return true;
  }

  /** 막힌 걸음을 화면에 다시 알려도 되는가 (사람마다 ARENA_SWEEP_GAP_MS에 한 번) */
  bounce(visitorId: string, now: number): boolean {
    if (now - (this.swept.get(visitorId) ?? -Infinity) < ARENA_SWEEP_GAP_MS) return false;
    this.swept.set(visitorId, now);
    return true;
  }

  /** 경기 중 선수의 걷기 예산 (아니면 null) */
  budget(visitorId: string): MoveBudget | null {
    if (!this.m || this.m.ph === "end") return null;
    return this.m.f.find((f) => sameEntry(f, visitorId))?.budget ?? null;
  }

  /** 마을에 들어온 사람에게 지금 게시판·경기 */
  greet(sid: number): void {
    if (this.q.length || this.busy) this.host.send(sid, this.boardMsg());
    if (this.m) this.host.send(sid, { t: "arState", s: this.view(this.m) });
  }

  // ── 줄 서기 ──

  /** tm = 2대2에서 고른 팀 (0 빨강·1 파랑, 없으면 아무 팀). 1대1에서는 버린다 */
  join(visitorId: string, mode: ArenaMode, stake: number, now: number, tm?: ArenaTeam): void {
    const p = this.host.peerOf(visitorId);
    if (!p) return;
    const deny = (why: ArenaDenyWhy) => this.host.send(p.sid, { t: "arDeny", why });
    if (!p.here || !p.on) return deny("map");
    if (stake !== 0 && (mode !== "1v1" || !isArenaStake(stake))) return deny("stake");
    if (this.m?.f.some((f) => sameEntry(f, visitorId))) return deny("match");
    if (this.check?.who.some((w) => sameEntry(w, visitorId))) return deny("busy");
    if (this.q.some((e) => sameEntry(e, visitorId))) return deny("state");
    if (Math.hypot(p.x - ARENA_BOARD.x, p.y - ARENA_BOARD.y) > ARENA_BOARD_REACH) return deny("far");
    if (this.q.length >= ARENA_QUEUE_MAX) return deny("full");
    const team = mode === "2v2" && (tm === 0 || tm === 1) ? tm : undefined;
    // 2대2 팀 자리: 고른 팀마다 ARENA_TEAM_SIZE명까지 (준비 확인 중인 사람도 줄에 있으니 함께 센다)
    if (team !== undefined && this.q.filter((e) => e.mode === mode && e.tm === team).length >= ARENA_TEAM_SIZE[mode]) return deny("team");
    this.q.push({ visitorId, sid: p.sid, name: p.name, mode, stake, ...(team !== undefined ? { tm: team } : {}) });
    this.tryMatch(now);
    this.board();
  }

  /** 줄에서 빠지기 (arLeave) — 준비 확인 중이면 거절로 본다 */
  leave(visitorId: string, now: number): void {
    if (this.check && !this.check.starting && this.check.who.some((w) => sameEntry(w, visitorId))) return this.ready(visitorId, this.check.id, false, now);
    this.unqueue(visitorId);
  }

  /** 마을을 떠남·실내·끊김·퇴장: 줄에서 빼고, 준비 확인 중이면 취소 ("left") */
  drop(visitorId: string, now: number): void {
    const c = this.check;
    if (c && !c.starting && c.who.some((w) => sameEntry(w, visitorId))) {
      this.q = this.q.filter((e) => !sameEntry(e, visitorId));
      this.cancel(c, "left", this.whoSid(c, visitorId));
      this.tryMatch(now);
      this.board();
      return;
    }
    this.unqueue(visitorId);
  }

  private unqueue(visitorId: string): void {
    const n = this.q.length;
    this.q = this.q.filter((e) => !sameEntry(e, visitorId));
    if (this.q.length !== n) this.board();
  }

  ready(visitorId: string, id: string, ok: boolean, now: number): void {
    const c = this.check;
    if (!c || c.id !== id || c.starting) return;
    const w = c.who.find((x) => sameEntry(x, visitorId));
    if (!w) return;
    if (!ok) {
      this.q = this.q.filter((e) => !sameEntry(e, visitorId));
      this.cancel(c, "decline", w.sid);
      this.tryMatch(now);
      this.board();
      return;
    }
    if (c.ok.has(visitorId)) return;
    c.ok.add(visitorId);
    for (const x of c.who) this.host.send(x.sid, { t: "arCheckOk", id: c.id, sid: w.sid });
    if (c.ok.size === c.who.length) this.go(c);
  }

  private whoSid(c: Check, visitorId: string): number | undefined {
    return c.who.find((x) => sameEntry(x, visitorId))?.sid;
  }

  private cancel(c: Check, why: ArenaCancelWhy, sid?: number): void {
    if (this.check === c) this.check = null;
    for (const x of c.who) this.host.send(x.sid, { t: "arCancel", id: c.id, why, ...(sid !== undefined ? { sid } : {}) });
  }

  private get busy(): boolean {
    return this.check !== null || this.m !== null;
  }

  private boardMsg(): S2C {
    return { t: "arBoard", q: this.queue as ArenaQEntry[], busy: this.busy };
  }

  /** 게시판이 바뀌었으면 마을 모두에게 */
  private board(): void {
    const msg = this.boardMsg();
    const key = JSON.stringify(msg);
    if (key === this.lastBoard) return;
    this.lastBoard = key;
    this.host.broadcast(msg);
  }

  /** 경기·준비 확인이 없고 같은 (방식, 건 포인트) 줄이 찼으면 준비 확인을 연다 */
  private tryMatch(now: number): void {
    if (this.busy) return;
    const count = new Map<string, QItem[]>();
    for (const e of this.q) {
      const k = `${e.mode}:${e.stake}`;
      const list = count.get(k) ?? [];
      list.push(e);
      count.set(k, list);
      const picked = pickTeams(list, ARENA_TEAM_SIZE[e.mode]);
      if (!picked) continue;
      const c: Check = {
        id: this.newId(now),
        mode: e.mode,
        stake: e.stake,
        until: now + ARENA_READY_MS,
        who: picked.map(([x, tm]) => ({ visitorId: x.visitorId, sid: x.sid, name: x.name, tm })),
        ok: new Set(),
        starting: false,
      };
      this.check = c;
      const who = c.who.map((x) => ({ sid: x.sid, name: x.name, tm: x.tm }));
      for (const x of c.who) this.host.send(x.sid, { t: "arCheck", id: c.id, mode: c.mode, stake: c.stake, until: c.until, who });
      this.sweep(now, true);
      this.host.requestTick();
      return;
    }
  }

  private newId(now: number): string {
    let r = "";
    for (let i = 0; i < 4; i++) r += B36[Math.floor(this.host.random() * 36) % 36];
    return `${this.host.ch()}-${now.toString(36)}-${r}`;
  }

  private teamsOf(c: Check): { teams: [string[], string[]]; names: [string[], string[]] } {
    const teams: [string[], string[]] = [[], []];
    const names: [string[], string[]] = [[], []];
    for (const x of c.who) {
      teams[x.tm].push(x.visitorId);
      names[x.tm].push(x.name.slice(0, 40));
    }
    return { teams, names };
  }

  /** 모두 준비했다 → 웹에 시작을 알리고 (포인트 걸기면 맡기기) 답이 오면 시작 */
  private go(c: Check): void {
    c.starting = true;
    const body: ArenaStartBody = { id: c.id, mode: c.mode, ch: this.host.ch(), stake: c.stake, ...this.teamsOf(c) };
    const done = (r: ArenaStartResult) => {
      if (this.check !== c) return;
      this.check = null;
      if (r.ok) {
        this.q = this.q.filter((e) => !c.who.some((w) => sameEntry(w, e.visitorId)));
        this.begin(c, body, this.host.now());
      } else {
        const who = r.who !== undefined ? c.who.find((x) => sameEntry(x, r.who!)) : undefined;
        this.q = this.q.filter((e) => (who ? !sameEntry(e, who.visitorId) : !c.who.some((w) => sameEntry(w, e.visitorId))));
        this.cancel(c, r.why, who?.sid);
        this.tryMatch(this.host.now());
      }
      this.board();
    };
    const failed = (): ArenaStartResult => (c.stake > 0 ? { ok: false, why: "web" } : { ok: true });
    if (!this.host.start) return done({ ok: true });
    let pr: Promise<ArenaStartResult>;
    try {
      pr = this.host.start(body);
    } catch {
      return done(failed());
    }
    pr.then(
      (r) => done(r && typeof r === "object" && (r.ok === true || r.ok === false) ? r : failed()),
      () => done(failed()),
    );
  }

  // ── 경기 ──

  private begin(c: Check, b: ArenaStartBody, now: number): void {
    const idx: [number, number] = [0, 0];
    const f: Fighter[] = c.who.map((x) => ({
      visitorId: x.visitorId,
      sid: x.sid,
      name: x.name,
      tm: x.tm,
      i: idx[x.tm]++,
      hp: ARENA_HP,
      am: ARENA_AMMO_START,
      out: false,
      gone: null,
      pile: -1,
      scoopAt: 0,
      lastThrow: -Infinity,
      budget: new MoveBudget(now, FIGHTER_RATE, FIGHTER_BURST),
    }));
    const m: Match = {
      id: b.id,
      mode: b.mode,
      stake: b.stake,
      ch: b.ch,
      at: now,
      ph: "count",
      rd: 0,
      sc: [0, 0],
      end: now,
      liveAt: 0,
      f,
      w: [],
      wr: [],
      balls: [],
      n: 0,
      rounds: [],
      hits: [0, 0],
      sent: false,
    };
    this.m = m;
    this.presence(m, now);
    const here = (t: ArenaTeam) => m.f.some((x) => x.tm === t && x.gone === null);
    if (!here(0) && !here(1)) return this.finish(m, -1, "void", now);
    this.round(m, now);
    this.sweep(now, true);
    this.host.requestTick();
  }

  /** 새 판: HP·눈덩이·눈벽을 되돌리고 선수를 시작 자리로 */
  private round(m: Match, now: number): void {
    m.rd++;
    m.ph = "count";
    m.end = now + ARENA_COUNTDOWN_MS;
    m.liveAt = 0;
    m.hits = [0, 0];
    m.balls = [];
    m.w = ARENA_WALLS.map(() => ARENA_WALL_HITS);
    m.wr = ARENA_WALLS.map(() => 0);
    for (const f of m.f) {
      f.hp = ARENA_HP;
      f.am = ARENA_AMMO_START;
      f.out = false;
      f.pile = -1;
      f.lastThrow = -Infinity;
      if (f.gone === null) this.toSpawn(f, now);
    }
    this.dirty();
  }

  private toSpawn(f: Fighter, now: number): void {
    const p = this.host.peerOf(f.visitorId);
    if (!p) return;
    const s = ARENA_SPAWNS[f.tm][f.i];
    f.sid = p.sid;
    f.budget = new MoveBudget(now, FIGHTER_RATE, FIGHTER_BURST);
    this.host.place(p.sid, s.x, s.y);
  }

  /** 있음·없음 (끊김·실내·다른 맵·나감). 돌아오면 (끝 화면 전) 시작 자리로 */
  private presence(m: Match, now: number): void {
    for (const f of m.f) {
      const p = this.host.peerOf(f.visitorId);
      const here = !!p && p.on && p.here;
      if (p) f.sid = p.sid;
      if (here && f.gone !== null) {
        f.gone = null;
        this.dirty();
        if (m.ph !== "end") this.toSpawn(f, now);
      } else if (!here && f.gone === null) {
        f.gone = now;
        f.pile = -1;
        this.dirty();
      }
    }
  }

  throwBall(visitorId: string, a: number, now: number): void {
    const m = this.m;
    if (!m || (m.ph !== "live" && m.ph !== "sudden")) return;
    const f = m.f.find((x) => sameEntry(x, visitorId));
    if (!f || f.out || f.hp <= 0 || f.gone !== null) return;
    if (now - f.lastThrow < ARENA_THROW_SERVER_CD_MS || f.am <= 0) return;
    const p = this.host.peerOf(visitorId);
    if (!p || !p.on || !p.here) return;
    f.lastThrow = now;
    f.am--;
    f.pile = -1;
    const n = ++m.n;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const ang = ((Math.round(a) % 360) + 360) % 360;
    m.balls.push({ n, vis: visitorId, tm: f.tm, x, y, a: ang, at: now, t: 0 });
    this.host.broadcast({ t: "arBall", n, sid: p.sid, x, y, a: ang, at: now });
    this.dirty();
    this.host.requestTick();
  }

  scoop(visitorId: string, on: boolean, now: number): void {
    const m = this.m;
    if (!m || (m.ph !== "count" && m.ph !== "live" && m.ph !== "sudden")) return;
    const f = m.f.find((x) => sameEntry(x, visitorId));
    if (!f) return;
    if (!on) {
      if (f.pile >= 0) {
        f.pile = -1;
        this.dirty();
      }
      return;
    }
    if (f.pile >= 0 || f.out || f.hp <= 0 || f.gone !== null || f.am >= ARENA_AMMO_MAX) return;
    const p = this.host.peerOf(visitorId);
    if (!p || !p.on || !p.here) return;
    const pile = nearPile(p.x, p.y);
    if (pile < 0) return;
    f.pile = pile;
    f.scoopAt = now;
    this.dirty();
    this.host.requestTick();
  }

  /** 서버 문제로 경기를 이어 갈 수 없다 → 무효 (건 포인트 돌려받기) */
  voidMatch(now: number): void {
    if (this.m && this.m.ph !== "end") this.finish(this.m, -1, "void", now);
  }

  // ── 틱 ──

  /** 틱마다. 준비 확인·경기가 있으면 true (틱을 계속 돌린다) */
  tick(now: number): boolean {
    const c = this.check;
    if (c && !c.starting && now >= c.until) {
      const late = c.who.filter((x) => !c.ok.has(x.visitorId));
      this.q = this.q.filter((e) => !late.some((x) => sameEntry(x, e.visitorId)));
      this.cancel(c, "timeout", late[0]?.sid);
      this.tryMatch(now);
      this.board();
    }
    const m = this.m;
    if (m) this.step(m, now);
    else if (now - this.lastScan >= ARENA_IDLE_SCAN_MS) {
      // 12/3 경기가 없어도 울타리 안은 아무도 못 있는다 (걸음·순간이동은 채널이 먼저 막는다 — 놓친 사람을 줍는 그물)
      this.lastScan = now;
      this.sweep(now, false);
    }
    if (this.stateDirty && this.m) {
      this.stateDirty = false;
      this.host.broadcast({ t: "arState", s: this.view(this.m) });
    }
    return this.active;
  }

  private step(m: Match, now: number): void {
    this.presence(m, now);
    if (m.ph === "end") {
      if (now >= m.end) this.clear(m, now);
      else this.sweep(now, false);
      return;
    }
    if (m.ph === "count" || m.ph === "live" || m.ph === "sudden") {
      if (this.dcCheck(m, now)) return;
    }
    this.walls(m, now);
    this.scoops(m, now);
    if (m.ph === "live" || m.ph === "sudden") {
      this.flyBalls(m, now);
      if (this.m !== m || phaseOf(m) === "break" || phaseOf(m) === "end") return;
    }
    if (now >= m.end) {
      if (m.ph === "count") {
        m.ph = "live";
        m.liveAt = now;
        m.end = now + ARENA_ROUND_MS;
        this.dirty();
      } else if (m.ph === "live") {
        const hp: [number, number] = [0, 0];
        for (const f of m.f) hp[f.tm] += Math.max(0, f.hp);
        if (hp[0] !== hp[1]) this.endRound(m, hp[0] > hp[1] ? 0 : 1, "time", now);
        else {
          m.ph = "sudden";
          m.end = now + ARENA_SUDDEN_MS;
          this.dirty();
        }
      } else if (m.ph === "sudden") this.endRound(m, -1, "draw", now);
      else if (m.ph === "break") this.round(m, now);
    }
    if (this.m === m && phaseOf(m) !== "end") this.sweep(now, false);
  }

  /** 20초 넘게 없는 선수가 있으면 그 팀이 진다 (두 팀 다면 먼저 없어진 쪽). 첫 판 전에 모두 없으면 무효. 판이 끝났으면 true */
  private dcCheck(m: Match, now: number): boolean {
    const first: [number | null, number | null] = [null, null];
    for (const f of m.f) {
      if (f.gone === null || now - f.gone <= ARENA_DC_LOSE_MS) continue;
      const cur = first[f.tm];
      if (cur === null || f.gone < cur) first[f.tm] = f.gone;
    }
    const [r, b] = first;
    if (r === null && b === null) return false;
    if (r !== null && b !== null && m.rounds.length === 0 && m.f.every((f) => f.gone !== null)) {
      this.finish(m, -1, "void", now);
      return true;
    }
    const loser: ArenaTeam = r !== null && (b === null || r <= b) ? 0 : 1;
    this.endRound(m, loser === 0 ? 1 : 0, "dc", now);
    return true;
  }

  private walls(m: Match, now: number): void {
    for (let i = 0; i < m.wr.length; i++) {
      if (m.wr[i] === 0 || now < m.wr[i]) continue;
      const box = ARENA_WALLS[i];
      const blocked = m.f.some((f) => {
        const p = this.host.peerOf(f.visitorId);
        return !!p && inBox(p.x, p.y, box);
      });
      if (blocked) m.wr[i] = now + ARENA_WALL_RETRY_MS;
      else {
        m.w[i] = ARENA_WALL_HITS;
        m.wr[i] = 0;
      }
      this.dirty();
    }
  }

  private scoops(m: Match, now: number): void {
    const can = m.ph === "count" || m.ph === "live" || m.ph === "sudden";
    for (const f of m.f) {
      if (f.pile < 0) continue;
      const p = this.host.peerOf(f.visitorId);
      const pile = ARENA_PILES[f.pile];
      if (!can || !p || f.out || f.gone !== null || Math.hypot(p.x - pile.x, p.y - pile.y) > ARENA_PILE_REACH) {
        f.pile = -1;
        this.dirty();
        continue;
      }
      while (f.pile >= 0 && now - f.scoopAt >= ARENA_SCOOP_MS) {
        f.scoopAt += ARENA_SCOOP_MS;
        f.am = Math.min(ARENA_AMMO_MAX, f.am + 1);
        if (f.am >= ARENA_AMMO_MAX) f.pile = -1;
        this.dirty();
      }
    }
  }

  private flyBalls(m: Match, now: number): void {
    for (const ball of [...m.balls]) {
      if (this.m !== m || (m.ph !== "live" && m.ph !== "sudden")) return;
      const t1 = Math.min(ARENA_BALL_MAX_MS, now - ball.at);
      if (t1 < ball.t) continue;
      const p0 = arenaBallPos(ball.x, ball.y, ball.a, ball.t);
      const p1 = arenaBallPos(ball.x, ball.y, ball.a, t1);
      let best: { s: number; k: "p" | "w" | "r" | "x"; f?: Fighter; w?: number } | null = null;
      const take = (s: number | null, k: "p" | "w" | "r" | "x", extra: { f?: Fighter; w?: number } = {}) => {
        if (s !== null && (!best || s < best.s)) best = { s, k, ...extra };
      };
      for (let i = 0; i < ARENA_WALLS.length; i++) if (m.w[i] > 0) take(segBox(p0.x, p0.y, p1.x, p1.y, arenaWallBallBox(ARENA_WALLS[i])), "w", { w: i });
      for (const r of ARENA_RAMPARTS) take(segBox(p0.x, p0.y, p1.x, p1.y, arenaWallBallBox(r)), "r");
      for (const f of m.f) {
        if (f.tm === ball.tm || f.out || f.hp <= 0 || f.gone !== null) continue;
        const p = this.host.peerOf(f.visitorId);
        if (p) take(segCircle(p0.x, p0.y, p1.x, p1.y, p.x, p.y, ARENA_HIT_R), "p", { f });
      }
      take(segLeave(p0.x, p0.y, p1.x, p1.y), "x");
      ball.t = t1;
      const hit = best as { s: number; k: "p" | "w" | "r" | "x"; f?: Fighter; w?: number } | null;
      if (!hit && t1 < ARENA_BALL_MAX_MS) continue;
      m.balls = m.balls.filter((b) => b !== ball);
      const s = hit ? hit.s : 1;
      const x = Math.round(p0.x + (p1.x - p0.x) * s);
      const y = Math.round(p0.y + (p1.y - p0.y) * s);
      const k = hit ? hit.k : "x";
      if (k === "p" && hit?.f) {
        const f = hit.f;
        this.host.broadcast({ t: "arHit", n: ball.n, k, sid: f.sid, x, y });
        m.hits[ball.tm]++;
        if (m.ph === "sudden") {
          this.endRound(m, ball.tm, "sudden", now);
          return;
        }
        f.hp = Math.max(0, f.hp - ARENA_HIT_DMG);
        if (f.hp <= 0) {
          f.out = true;
          f.pile = -1;
        }
        this.dirty();
        if (m.f.filter((x) => x.tm === f.tm).every((x) => x.out)) {
          this.endRound(m, f.tm === 0 ? 1 : 0, "ko", now);
          return;
        }
      } else if (k === "w" && hit?.w !== undefined) {
        const i = hit.w;
        this.host.broadcast({ t: "arHit", n: ball.n, k, w: i, x, y });
        m.w[i] = Math.max(0, m.w[i] - 1);
        if (m.w[i] === 0) m.wr[i] = now + ARENA_WALL_RESPAWN_MS;
        this.dirty();
      } else this.host.broadcast({ t: "arHit", n: ball.n, k, x, y });
    }
  }

  private endRound(m: Match, win: ArenaTeam | -1, why: ArenaRoundWhy, now: number): void {
    m.rounds.push({ w: win, why, ms: m.liveAt ? Math.max(0, now - m.liveAt) : 0, hits: [m.hits[0], m.hits[1]] });
    if (win !== -1) m.sc[win]++;
    m.balls = [];
    for (const f of m.f) f.pile = -1;
    this.host.broadcast({ t: "arRound", rd: m.rd, win, why });
    if (win !== -1 && m.sc[win] >= ARENA_ROUNDS_TO_WIN) return this.finish(m, win, "win", now);
    if (m.rounds.length >= ARENA_MAX_ROUNDS) {
      const w: ArenaTeam | -1 = m.sc[0] > m.sc[1] ? 0 : m.sc[1] > m.sc[0] ? 1 : -1;
      return this.finish(m, w, w === -1 ? "draw" : "win", now);
    }
    m.ph = "break";
    m.end = now + ARENA_BREAK_MS;
    this.dirty();
  }

  /** 경기 끝: 모두에게 알리고 웹에 결과를 한 번만 보낸다 */
  private finish(m: Match, win: ArenaTeam | -1, why: ArenaEndWhy, now: number): void {
    m.ph = "end";
    m.end = now + ARENA_END_SHOW_MS;
    m.balls = [];
    for (const f of m.f) f.pile = -1;
    this.host.broadcast({ t: "arEnd", id: m.id, win, sc: [m.sc[0], m.sc[1]], why });
    this.dirty();
    this.host.requestTick();
    if (m.sent) return;
    m.sent = true;
    const teams: [string[], string[]] = [[], []];
    const names: [string[], string[]] = [[], []];
    for (const f of m.f) {
      teams[f.tm].push(f.visitorId);
      names[f.tm].push(f.name.slice(0, 40));
    }
    const body: ArenaResultBody = {
      id: m.id,
      mode: m.mode,
      ch: m.ch,
      stake: m.stake,
      teams,
      names,
      win,
      sc: [m.sc[0], m.sc[1]],
      why,
      rounds: m.rounds.map((r) => ({ ...r, hits: [r.hits[0], r.hits[1]] as [number, number] })),
      at: m.at,
      end: Math.max(m.at, now),
    };
    if (!this.host.result) return;
    const id = m.id;
    const who = m.f.map((f) => f.visitorId);
    let pr: Promise<ArenaResultReply | null>;
    try {
      pr = this.host.result(body);
    } catch {
      return;
    }
    pr.then(
      (r) => {
        if (!r || r.ok !== true || !r.pay || typeof r.pay !== "object") return;
        for (const v of who) {
          const pay = r.pay[v] as ArenaPay | undefined;
          const p = this.host.peerOf(v);
          if (!p || !p.on) continue;
          if (pay) this.host.send(p.sid, { t: "arPaid", id, pay });
          this.host.send(p.sid, { t: "me" });
        }
      },
      () => {},
    );
  }

  /** 끝 화면이 지났다: 경기를 지우고 울타리 안 선수를 밖으로, 다음 줄 */
  private clear(m: Match, now: number): void {
    this.m = null;
    this.stateDirty = false;
    this.host.broadcast({ t: "arState", s: null });
    const inside = m.f.map((f) => this.host.peerOf(f.visitorId)).filter((p): p is ArenaPeer => !!p && p.on && p.here && inArenaFence(p.x, p.y));
    inside.forEach((p, i) => {
      const at = exitSpot(i, inside.length);
      this.host.place(p.sid, at.x, at.y);
    });
    this.swept.clear();
    this.tryMatch(now);
    this.board();
  }

  /** 울타리 안 구경꾼(지금 경기 선수가 아닌 사람 — 경기가 없으면 모두)을 밖으로 (force가 아니면 사람마다 1초에 한 번) */
  private sweep(now: number, force: boolean): void {
    const fighters = new Set(this.m ? this.m.f.map((f) => f.visitorId) : []);
    const out: ArenaPeer[] = [];
    for (const p of this.host.villagers()) {
      if (fighters.has(p.visitorId) || !p.here || !inArenaFence(p.x, p.y)) continue;
      if (!force && now - (this.swept.get(p.visitorId) ?? -Infinity) < ARENA_SWEEP_GAP_MS) continue;
      out.push(p);
    }
    out.forEach((p, i) => {
      const at = exitSpot(i, out.length);
      this.swept.set(p.visitorId, now);
      this.host.place(p.sid, at.x, at.y);
    });
  }

  private dirty(): void {
    this.stateDirty = true;
    this.host.requestTick();
  }

  private view(m: Match): ArenaStateView {
    return {
      id: m.id,
      mode: m.mode,
      stake: m.stake,
      ph: m.ph,
      rd: m.rd,
      sc: [m.sc[0], m.sc[1]],
      end: m.end,
      p: m.f.map((f) => ({
        sid: f.sid,
        name: f.name,
        tm: f.tm,
        hp: f.hp,
        am: f.am,
        ...(f.out ? { out: 1 as const } : {}),
        ...(f.gone !== null ? { dc: f.gone } : {}),
        ...(f.pile >= 0 ? { sc: 1 as const } : {}),
      })),
      w: [...m.w],
      wr: [...m.wr],
    };
  }
}

// ── 기하 (순수) ──

/** 가장 가까운 더미 번호 (ARENA_PILE_REACH 안, 없으면 -1) */
export function nearPile(x: number, y: number): number {
  let best = -1;
  let bd = Infinity;
  ARENA_PILES.forEach((p, i) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d <= ARENA_PILE_REACH && d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

const inBox = (x: number, y: number, b: ArenaBox) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** 선분 (a→b)이 상자에 처음 닿는 비율 (0..1, 안 닿으면 null) — Liang-Barsky */
export function segBox(ax: number, ay: number, bx: number, by: number, box: ArenaBox): number | null {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (!clip(-dx, ax - box.x) || !clip(dx, box.x + box.w - ax) || !clip(-dy, ay - box.y) || !clip(dy, box.y + box.h - ay)) return null;
  return t0 <= t1 ? t0 : null;
}

/** 선분 (a→b)이 원 (c, r)에 처음 닿는 비율 (0..1, 안 닿으면 null) */
export function segCircle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number): number | null {
  const fx = ax - cx;
  const fy = ay - cy;
  const C = fx * fx + fy * fy - r * r;
  if (C <= 0) return 0;
  const dx = bx - ax;
  const dy = by - ay;
  const A = dx * dx + dy * dy;
  if (A === 0) return null;
  const B = 2 * (fx * dx + fy * dy);
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : null;
}

/** 선분 (a→b)이 경기장(+여유) 밖으로 나가는 비율 (안 나가면 null, 처음부터 밖이면 0) */
export function segLeave(ax: number, ay: number, bx: number, by: number): number | null {
  const x0 = ARENA_FIELD.x0 - BALL_FIELD_SLACK;
  const x1 = ARENA_FIELD.x1 + BALL_FIELD_SLACK;
  const y0 = ARENA_FIELD.y0 - BALL_FIELD_SLACK;
  const y1 = ARENA_FIELD.y1 + BALL_FIELD_SLACK;
  const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (!inside(ax, ay)) return 0;
  if (inside(bx, by)) return null;
  const dx = bx - ax;
  const dy = by - ay;
  let t = 1;
  if (dx > 0 && bx > x1) t = Math.min(t, (x1 - ax) / dx);
  if (dx < 0 && bx < x0) t = Math.min(t, (x0 - ax) / dx);
  if (dy > 0 && by > y1) t = Math.min(t, (y1 - ay) / dy);
  if (dy < 0 && by < y0) t = Math.min(t, (y0 - ay) / dy);
  return Math.max(0, t);
}

/** 내보내는 자리 (n명 중 i번째 — 아치 바깥에 옆으로 벌린다) */
export function exitSpot(i: number, n: number): { x: number; y: number } {
  return { x: Math.round(ARENA_EXIT.x + (i - (n - 1) / 2) * EXIT_GAP), y: ARENA_EXIT.y };
}
