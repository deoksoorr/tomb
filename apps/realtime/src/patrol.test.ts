import {
  AVATAR_COLORS,
  PATROL_BERTH_N,
  PATROL_JET_COOL_MS,
  encodeEvent,
  marinaBerth,
  patrolJetShot,
  patrolYachtId,
  yachtDock,
  yachtDockPose,
  type C2S,
  type Grant,
  type Sid,
  type S2C,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";

// 12/13 운영자 어업지도단속선: 운영자만 타고, 선장만 물대포(6초)·조명탄(30초)을 쏘며, 맞은 사람·배는 서버 위치로 정해 바닷가에 방송한다

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const front = (b: number) => ({ ...marinaBerth(b)!.front });

function setup() {
  const host: ChannelHost<Conn> = {
    send: (c, d) => void c.out.push(d),
    close: () => {},
    persist: () => {},
    saveReservation: () => {},
    dropReservation: () => {},
    requestTick: () => {},
    countChanged: () => {},
    lastPing: () => 0,
    visitorJoined: () => {},
    visitorLeft: () => {},
    verifyGrant: async (token) => JSON.parse(token) as Grant,
    claimNonce: () => true,
    channelNo: () => 1,
  };
  const core = new ChannelCore<Conn>({ capacity: 20, graceMs: 20_000 }, host);
  const join = (id: string, spawn: { x: number; y: number }, staff = false, now = 1000) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: `${id}님`, color: AVATAR_COLORS[0], channel: 1, spawn, look: [], body: "hood", sea: true, map: "sea", known: "sea", ...(staff ? { staff: true as const } : {}) };
    core.join(c, t, now);
    return c;
  };
  return { core, join };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const send = (m: C2S) => encodeEvent(m);
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const all = <T extends S2C["t"]>(c: Conn, t: T) => events(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t);
const boardPatrol = (v: string) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: patrolYachtId(1), ch: 1, b: PATROL_BERTH_N, tier: 1, d: "patrol", nm: "어업지도단속선", exp: 9e9 }) });
const base = yachtDock(PATROL_BERTH_N, "patrol", 1)!;
const home = yachtDockPose(base);
const shot = patrolJetShot(base, home);

describe("12/13 운영자 어업지도단속선", () => {
  it("운영자가 아니면 증서가 있어도 못 탄다", async () => {
    const { core, join } = setup();
    const a = join("a", front(PATROL_BERTH_N));
    core.message(a, boardPatrol("a"), 1500);
    await flush();
    expect(all(a, "yIn")).toHaveLength(0);
    expect(all(a, "yDeny").at(-1)?.why).toBe("none");
  });

  it("정박한 채로 물대포: 뱃머리(서쪽) 앞 사람만 젖고, 바닷가 모두에게 방송 · 6초 쿨타임 · 조명탄", async () => {
    const { core, join } = setup();
    const op = join("op", front(PATROL_BERTH_N), true);
    core.message(op, boardPatrol("op"), 1500);
    await flush();
    expect(all(op, "yIn").at(-1)?.own).toBe(true);
    // 뱃머리 앞 물 (헤엄) · 고물 뒤 부잔교 (안 맞음)
    const wet = join("wet", { x: Math.round(shot.from.x - 50), y: Math.round(home.y - 20) });
    const dry = join("dry", { x: 1350, y: 690 });
    core.message(op, send({ t: "yJet" }), 3000);
    const j = all(dry, "yJet").at(-1)!;
    expect(j).toBeTruthy();
    const sidOf = (c: Conn) => (events(c).find((e) => e.t === "welcome") as Extract<S2C, { t: "welcome" }> | undefined)?.sid;
    expect(j.hit).toContain(sidOf(wet));
    expect(j.hit).not.toContain(sidOf(dry));
    expect(j.hit).not.toContain(sidOf(op));
    // 뱃머리 서쪽으로 쏜다 · 맞은 사람 쪽에 떨어진다
    expect(j.tx).toBeLessThan(j.x);
    expect(Math.abs(j.tx - (shot.from.x - 50))).toBeLessThan(2);
    // 6초 안에 또 쏘면 거절 (남은 시간)
    core.message(op, send({ t: "yJet" }), 5000);
    expect(all(dry, "yJet")).toHaveLength(1);
    expect(all(op, "yFxNo").at(-1)).toMatchObject({ k: "jet" });
    expect(all(op, "yFxNo").at(-1)!.left).toBeGreaterThan(3000);
    core.message(op, send({ t: "yJet" }), 3000 + PATROL_JET_COOL_MS);
    expect(all(dry, "yJet")).toHaveLength(2);
    // 조명탄
    core.message(op, send({ t: "yFlare" }), 9500);
    const f = all(wet, "yFlare").at(-1)!;
    expect(f).toMatchObject({ id: patrolYachtId(1) });
    expect(Math.abs(f.x - home.x)).toBeLessThan(1);
    core.message(op, send({ t: "yFlare" }), 12_000);
    expect(all(wet, "yFlare")).toHaveLength(1);
  });

  it("운영자가 아니거나 선장이 아니면 쏘지 못한다 (일반 요트 선장 · 다른 사람)", async () => {
    const { core, join } = setup();
    const a = join("a", front(4));
    core.message(a, send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: "a", id: "y_a000000000", ch: 1, b: 4, tier: 1, d: "modern", nm: "달물결호", exp: 9e9 }) }), 1500);
    await flush();
    core.message(a, send({ t: "yJet" }), 3000);
    core.message(a, send({ t: "yFlare" }), 3000);
    const c = join("c", { x: 1200, y: 760 });
    core.message(c, send({ t: "yJet" }), 3500);
    expect(all(c, "yJet")).toHaveLength(0);
    expect(all(c, "yFlare")).toHaveLength(0);
    expect(all(a, "yJet")).toHaveLength(0);
  });

  it("다른 배에 맞으면 그 배와 탄 사람이 모두 젖는다", async () => {
    const { core, join } = setup();
    const op = join("op", front(PATROL_BERTH_N), true);
    core.message(op, boardPatrol("op"), 1500);
    await flush();
    const a = join("a", front(4));
    core.message(a, send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: "a", id: "y_a000000000", ch: 1, b: 4, tier: 1, d: "modern", nm: "달물결호", exp: 9e9 }) }), 1600);
    await flush();
    // 요트 a를 연안 운전으로 어업지도단속선 뱃머리 앞에 둔다
    core.message(a, send({ t: "ySail", m: "coast" }), 2000);
    const s = core.yachtDecks.byYacht("y_a000000000")!.sail!;
    s.pose = { x: Math.round(shot.from.x - 110), y: home.y, f: 1 };
    core.message(op, send({ t: "yJet" }), 4000);
    const j = all(a, "yJet").at(-1)!;
    expect(j.boats.map((b) => b[0])).toEqual(["y_a000000000"]);
    const sidA = (events(a).find((e) => e.t === "welcome") as Extract<S2C, { t: "welcome" }>).sid;
    expect(j.hit).toContain(sidA);
  });
});

// 12/13 운영자 확정: 운영자 계정은 친구 기능이 꺼져 있다 → 어업지도단속선 [초대] 목록은 지금 같은 채널 접속자 (나는 빼고), 서버도 같은 채널 접속자만 받는다.
//  정원·이미 탐·잦음·초대 만료·수락은 친구 초대와 같다
describe("12/13 어업지도단속선 같은 채널 손님 초대", () => {
  const sidOf = (c: Conn) => (events(c).find((e) => e.t === "welcome") as Extract<S2C, { t: "welcome" }> | undefined)!.sid;

  it("목록: 같은 채널 접속자 (나는 빠지고, 선장이 아니면 빈 목록)", async () => {
    const { core, join } = setup();
    const op = join("op", front(PATROL_BERTH_N), true);
    const g1 = join("g1", { x: 1350, y: 690 });
    const g2 = join("g2", { x: 1300, y: 690 });
    // 아직 배에 안 탔으면 빈 목록
    core.message(op, send({ t: "yPpl" }), 1200);
    expect(all(op, "yPpl").at(-1)?.l).toEqual([]);
    core.message(op, boardPatrol("op"), 1500);
    await flush();
    core.message(op, send({ t: "yPpl" }), 2500);
    const l = all(op, "yPpl").at(-1)!.l;
    expect(l.map((q) => q.s).sort()).toEqual([sidOf(g1), sidOf(g2)].sort());
    expect(l.map((q) => q.n)).not.toContain("op님");
    // 선장이 아닌 사람은 빈 목록
    core.message(g1, send({ t: "yPpl" }), 2500);
    expect(all(g1, "yPpl").at(-1)?.l).toEqual([]);
  });

  it("초대 → 받은 사람에게 yInvite → 부잔교에서 타기 · 이미 탐 · 없는 sid·나는 거절 · 꽉 차면 거절", async () => {
    const { core, join } = setup();
    const op = join("op", front(PATROL_BERTH_N), true);
    core.message(op, boardPatrol("op"), 1500);
    await flush();
    const g1 = join("g1", front(PATROL_BERTH_N));
    core.message(op, send({ t: "yInvP", s: sidOf(g1) }), 2000);
    expect(all(op, "yInvR").at(-1)).toMatchObject({ ok: true, name: "g1님" });
    const inv = all(g1, "yInvite").at(-1)!;
    expect(inv).toMatchObject({ y: patrolYachtId(1), ch: 1, b: PATROL_BERTH_N, from: "op님" });
    // 그 칸 앞 부잔교에서 탄다
    core.message(g1, send({ t: "yJoin", y: inv.y }), 2600);
    expect(all(g1, "yDeny")).toHaveLength(0);
    expect(all(g1, "yIn").at(-1)?.id).toBe(patrolYachtId(1));
    // 이미 탔다
    core.message(op, send({ t: "yInvP", s: sidOf(g1) }), 4000);
    expect(all(op, "yInvR").at(-1)).toMatchObject({ ok: false, why: "here" });
    // 이 채널에 없는 sid · 나
    core.message(op, send({ t: "yInvP", s: 9999 as Sid }), 6000);
    expect(all(op, "yInvR").at(-1)).toMatchObject({ ok: false, why: "off" });
    core.message(op, send({ t: "yInvP", s: sidOf(op) }), 8000);
    expect(all(op, "yInvR").at(-1)).toMatchObject({ ok: false, why: "off" });
    // 1단계 정원 3명 (선장 포함): 한 명 더 태우면 꽉 참
    const g2 = join("g2", front(PATROL_BERTH_N));
    core.message(op, send({ t: "yInvP", s: sidOf(g2) }), 10_000);
    core.message(g2, send({ t: "yJoin", y: patrolYachtId(1) }), 10_500);
    expect(all(g2, "yIn").at(-1)?.id).toBe(patrolYachtId(1));
    const g3 = join("g3", front(PATROL_BERTH_N));
    core.message(op, send({ t: "yInvP", s: sidOf(g3) }), 12_000);
    expect(all(op, "yInvR").at(-1)).toMatchObject({ ok: false, why: "full" });
    expect(all(g3, "yInvite")).toHaveLength(0);
  });

  it("일반 요트 선장·운영자 아닌 사람은 yInvP로 초대하지 못한다 (일반 요트는 친구 초대 yInv 그대로)", async () => {
    const { core, join } = setup();
    const a = join("a", front(4));
    core.message(a, send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: "a", id: "y_a000000000", ch: 1, b: 4, tier: 1, d: "modern", nm: "달물결호", exp: 9e9 }) }), 1500);
    await flush();
    const g = join("g", { x: 1350, y: 690 });
    core.message(a, send({ t: "yInvP", s: sidOf(g) }), 2000);
    expect(all(a, "yInvR").at(-1)).toMatchObject({ ok: false, why: "nf" });
    expect(all(g, "yInvite")).toHaveLength(0);
    core.message(a, send({ t: "yPpl" }), 2000);
    expect(all(a, "yPpl").at(-1)?.l).toEqual([]);
  });

  it("초대 만료 뒤엔 못 탄다 (친구 초대와 같은 YACHT_INVITE_MS)", async () => {
    const { core, join } = setup();
    const op = join("op", front(PATROL_BERTH_N), true);
    core.message(op, boardPatrol("op"), 1500);
    await flush();
    const g = join("g", front(PATROL_BERTH_N));
    core.message(op, send({ t: "yInvP", s: sidOf(g) }), 2000);
    const inv = all(g, "yInvite").at(-1)!;
    core.message(g, send({ t: "yJoin", y: inv.y }), inv.exp + 1);
    expect(all(g, "yDeny").at(-1)?.why).toBe("noInvite");
  });
});
