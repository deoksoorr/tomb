import type { ArenaCancelWhy, ArenaDenyWhy, ArenaPay, ArenaQEntry, ArenaRoundWhy, ArenaStateView, ArenaTeam, S2C, Sid } from "@tomb/protocol";
import { bridge } from "../bridge";
import { arenaStale, checkOk, fighterOf, teamOf, type ArenaCheckView, type ArenaResultView } from "./ArenaClientModel";

// 12/3 눈싸움 배틀존 소식 보관소 (채널 하나에 하나 — 장면이 바뀌어도 그대로).
// RealtimeClient가 받은 ar* 소식을 그대로 넘기면 여기서 마지막 줄 서기·준비 확인·경기 상태·결과를 들고,
//  - UI(components/arena)에는 bridge arena:* (sticky)로 알리고
//  - 마을 장면(ArenaMatch)에는 on()으로 눈덩이·맞음·라운드·위치 옮김을 그대로 흘린다.
// 판정은 하지 않는다 (서버가 주인). 시각은 서버 시각이라 화면 시계와의 차이(skew)를 같이 넘긴다.

export type ArenaS2C = Extract<S2C, { t: `ar${string}` }>;
/** 소식을 받을 때 연결이 알려 주는 것 */
export type ArenaNetInfo = { serverNow(): number; readonly mySid: Sid | null };

const MSG = new Set(["arBoard", "arCheck", "arCheckOk", "arCancel", "arState", "arBall", "arHit", "arRound", "arEnd", "arPaid", "arPos", "arDeny"]);

/** 이 t가 배틀존 소식인가 (RealtimeClient가 묻는다) */
export function isArenaMsg(m: { t: string }): m is ArenaS2C {
  return MSG.has(m.t);
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

class ArenaClient {
  board: { q: ArenaQEntry[]; busy: boolean } = { q: [], busy: false };
  check: ArenaCheckView | null = null;
  state: ArenaStateView | null = null;
  result: ArenaResultView | null = null;
  /** 서버 시각 − 화면 시각 (ms) */
  skew = 0;
  mySid: Sid | null = null;
  /** 내가 선수였던 마지막 경기 (결과 창용) */
  private mine: { id: string; mode: ArenaStateView["mode"]; stake: number; tm: ArenaTeam } | null = null;
  /** arEnd보다 먼저 온 정산 */
  private earlyPay = new Map<string, ArenaPay>();
  private readonly fns = new Set<(m: ArenaS2C) => void>();

  /** 장면이 눈덩이·맞음·라운드·위치 소식을 듣는다 */
  on(fn: (m: ArenaS2C) => void): () => void {
    this.fns.add(fn);
    return () => {
      this.fns.delete(fn);
    };
  }

  /** 서버 시각 (마지막으로 받은 연결 기준) */
  serverNow(): number {
    return Date.now() + this.skew;
  }

  receive(m: ArenaS2C, net: ArenaNetInfo): void {
    this.skew = net.serverNow() - Date.now();
    this.mySid = net.mySid;
    switch (m.t) {
      case "arBoard":
        this.board = { q: Array.isArray(m.q) ? m.q.filter((e) => e && typeof e.name === "string") : [], busy: m.busy === true };
        bridge.emit("arena:board", { ...this.board, me: net.mySid });
        return;
      case "arCheck":
        if (typeof m.id !== "string" || !Array.isArray(m.who)) return;
        this.check = { id: m.id, mode: m.mode, stake: num(m.stake) ? m.stake : 0, until: num(m.until) ? m.until - this.skew : Date.now(), who: m.who, ok: [], me: net.mySid, answered: false };
        this.emitCheck();
        return;
      case "arCheckOk":
        this.check = checkOk(this.check, m.id, m.sid);
        this.emitCheck();
        return;
      case "arCancel": {
        const name = m.sid !== undefined ? this.check?.who.find((w) => w.sid === m.sid)?.name : undefined;
        const mine = m.sid !== undefined && m.sid === net.mySid;
        if (!this.check || this.check.id === m.id) {
          this.check = null;
          this.emitCheck();
        }
        bridge.emit("arena:cancel", { why: m.why as ArenaCancelWhy, ...(name ? { name } : {}), ...(mine ? { mine: true } : {}) });
        return;
      }
      case "arState": {
        const s = m.s && typeof m.s === "object" && Array.isArray(m.s.p) ? m.s : null;
        this.state = s;
        const tm = teamOf(s, net.mySid);
        if (s && tm !== null) {
          this.mine = { id: s.id, mode: s.mode, stake: s.stake, tm };
          // 경기가 시작됐다 → 준비 확인 창은 닫는다
          if (this.check?.id === s.id) {
            this.check = null;
            this.emitCheck();
          }
        }
        this.emitState();
        break;
      }
      case "arRound":
        bridge.emit("arena:round", { rd: m.rd, win: m.win, why: m.why as ArenaRoundWhy });
        break;
      case "arEnd": {
        bridge.emit("arena:end", { id: m.id, win: m.win, sc: m.sc, why: m.why, ...(this.mine?.id === m.id ? { tm: this.mine.tm } : {}) });
        if (this.mine?.id === m.id) {
          const pay = this.earlyPay.get(m.id) ?? null;
          this.earlyPay.delete(m.id);
          this.result = { id: m.id, mode: this.mine.mode, stake: this.mine.stake, win: m.win, sc: m.sc, why: m.why, tm: this.mine.tm, pay };
          bridge.emit("arena:result", this.result);
        }
        break;
      }
      case "arPaid":
        if (this.result?.id === m.id) {
          this.result = { ...this.result, pay: m.pay };
          bridge.emit("arena:result", this.result);
        } else {
          this.earlyPay.set(m.id, m.pay);
          if (this.earlyPay.size > 4) this.earlyPay.delete(this.earlyPay.keys().next().value as string);
        }
        return;
      case "arDeny":
        bridge.emit("arena:deny", { why: m.why as ArenaDenyWhy });
        return;
      default:
        break;
    }
    for (const fn of this.fns) fn(m);
  }

  /** 내가 준비 확인에 답했다 (거절이면 창을 닫는다) */
  answered(id: string, ok: boolean): void {
    if (this.check?.id !== id) return;
    this.check = ok ? { ...this.check, answered: true } : null;
    this.emitCheck();
  }

  /**
   * 12/4 새로 접속했다 (다시 붙기·채널 옮기기): 지난 연결의 경기·준비 확인을 지운다. 지금 경기가 있으면 서버가 마을 입장 때 arState를 다시 보낸다.
   * (예전엔 다른 채널·끝난 경기의 상태가 남아 화면이 자기를 선수로 알고 울타리 안으로 당기고, 서버는 입구 밖으로 내보내 입구에 갇혔다)
   */
  reset(): void {
    if (this.check) {
      this.check = null;
      this.emitCheck();
    }
    if (this.state) {
      this.state = null;
      this.emitState();
      for (const fn of this.fns) fn({ t: "arState", s: null });
    }
  }

  /**
   * 12/4 운영자 「경기 중엔 순간이동·이동 막기」: 준비 확인에 「준비」를 누른 때부터 경기 끝 화면까지 (선수일 때).
   * 내 집 가기·친구에게 가기·버스·채널 옮기기·집 들르기·사냥터 들어가기를 막는다 (운영자 순간이동 tp는 뺀다)
   */
  travelLocked(): boolean {
    const me = this.mySid;
    if (me === null) return false;
    const c = this.check;
    if (c && c.answered && c.who.some((w) => w.sid === me)) return true;
    const s = this.state;
    return !!s && !!fighterOf(s, me) && !arenaStale(s, this.serverNow());
  }

  /** 결과 창을 닫았다 */
  closeResult(): void {
    if (!this.result) return;
    this.result = null;
    bridge.emit("arena:result", null);
  }

  private emitCheck(): void {
    bridge.emit("arena:check", this.check);
  }

  private emitState(): void {
    bridge.emit("arena:state", { s: this.state, me: this.mySid, skew: this.skew });
  }
}

export const arenaClient = new ArenaClient();

export const ARENA_TRAVEL_MSG = "눈싸움 중에는 이동할 수 없어요.";

/** 경기 중 이동을 막는다: 막았으면 안내를 띄우고 true */
export function arenaTravelBlocked(): boolean {
  if (!arenaClient.travelLocked()) return false;
  bridge.emit("toast", { message: ARENA_TRAVEL_MSG });
  return true;
}
