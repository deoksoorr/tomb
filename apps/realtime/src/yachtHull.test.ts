import {
  AVATAR_COLORS,
  DIR,
  MARINA_SPINE,
  STATE,
  YACHT_WET_SERVER_SLACK,
  encodeEvent,
  encodeMove,
  inYachtWet,
  marinaBerth,
  seaBuoyInside,
  SEA_BUOYS,
  seaMarinaRideBlocked,
  yachtDock,
  yachtDockPose,
  yachtGeom,
  yachtQuickDepartDur,
  yachtQuickStart,
  yachtWetRect,
  type C2S,
  type Grant,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";

// 12/10 운영자 「튜브·제트스키·카약이 새로 생길 요트랑 그쪽 선착장(마리나)에도 겹치면 안 된다」 — 실시간 서버 쪽 MOVE 판정:
// 헤엄·놀거리는 나가 있는 요트 선체(물에 닿는 선체 상자) 안쪽으로 새로 들어가는 자리를 받지 않고(요트는 막지 않는다 — 배가 다가와 덮으면 밀려나는 움직임은 받는다),
// 놀거리는 마리나 판·정박 칸 물로 들어가는 자리를 받지 않는다.

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const B = 4;
const front = (b: number) => ({ ...marinaBerth(b)!.front });
const homeOf = (b: number) => yachtDockPose(yachtDock(b, "modern", 1)!);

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
    yachtsChanged: () => {},
  };
  const core = new ChannelCore<Conn>({ capacity: 20, graceMs: 20_000 }, host);
  const join = (id: string, spawn: { x: number; y: number }, now = 1000) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: `${id}님`, color: AVATAR_COLORS[0], channel: 1, spawn, look: [], body: "hood", sea: true, map: "sea", known: "sea" };
    core.join(c, t, now);
    return c;
  };
  return { core, join };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const send = (m: C2S) => encodeEvent(m);
const move = (x: number, y: number, state: StateId) => encodeMove({ x, y, state, dir: DIR.down, seq: 0 });
const board = (v: string) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: `y_${v}`.padEnd(12, "0").slice(0, 12), ch: 1, b: B, tier: 1, d: "modern", nm: "달물결호", exp: 9e9 }) });

/** 선장 a가 칸 4 배로 연안에 나가 운전 단계 (배 자리 = 빠른 출항 끝 자리) */
async function sailing() {
  const s = setup();
  const a = s.join("a", front(B));
  s.core.message(a, board("a"), 1500);
  await flush();
  s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), 3000);
  const t = 3000 + yachtQuickDepartDur(homeOf(B), B) * 1000 + 10;
  s.core.tick(t);
  const pose = yachtQuickStart(homeOf(B), B);
  // 12/10 연안 출항은 칸 자리에서 바로 운전 — 시험은 선장이 칸에서 몰고 나간 셈으로 연안 시작 자리에 둔다
  s.core.yachtDecks.byYacht(`y_a`.padEnd(12, "0").slice(0, 12))!.sail!.pose = { ...pose };
  const r = yachtWetRect(yachtGeom("modern", 1)!, pose);
  return { ...s, a, t, pose, r };
}

/** 사람을 (x,y)까지 걸음 예산 안에서 옮긴다 */
function walk(core: ChannelCore<Conn>, c: Conn, sid: number, to: { x: number; y: number }, state: StateId, t0: number): number {
  let t = t0;
  for (let i = 0; i < 80; i++) {
    t += 100;
    core.message(c, move(to.x, to.y, state), t);
    core.tick(t);
    const p = core.peer(sid)!;
    if (Math.hypot(p.x - to.x, p.y - to.y) < 0.5) break;
  }
  return t;
}

describe("12/10 요트 선체·마리나 — 헤엄·놀거리 MOVE 판정 (실시간 서버)", () => {
  it("헤엄치는 사람은 달리는 요트 선체 안쪽으로 들어가지 못한다 (가장자리 여유 밖은 그대로)", async () => {
    const { core, join, t, r } = await sailing();
    const out = { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h + 20) };
    const b = join("b", out, t);
    let now = walk(core, b, 2, out, STATE.swim, t);
    expect(core.peer(2)).toMatchObject({ x: out.x, y: out.y });
    // 선체 가운데로 가려 해도 선체 안쪽(여유 안)에는 서지 않는다
    now = walk(core, b, 2, { x: out.x, y: Math.round(r.y + r.h / 2) }, STATE.swim, now);
    const p = core.peer(2)!;
    expect(inYachtWet(r, p.x, p.y, YACHT_WET_SERVER_SLACK)).toBe(false);
    void now;
  });

  it("배가 다가와 덮은 사람(이미 선체 안)은 밖으로 밀려나는 움직임을 그대로 받는다 (갇히지 않음)", async () => {
    const { core, join, t, r } = await sailing();
    const inside = { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) };
    const b = join("b", inside, t);
    const p0 = core.peer(2)!;
    expect(inYachtWet(r, p0.x, p0.y, YACHT_WET_SERVER_SLACK)).toBe(true);
    const out = { x: inside.x, y: Math.round(r.y + r.h + 4) };
    walk(core, b, 2, out, STATE.swim, t);
    expect(core.peer(2)).toMatchObject({ x: out.x, y: out.y });
  });

  it("튜브를 탄 채 마리나 몸통·정박 칸 물로 가는 MOVE는 받지 않는다 (밖은 그대로)", async () => {
    const { core, join } = setup();
    const water = { x: MARINA_SPINE.x1 + 60, y: Math.round((MARINA_SPINE.y0 + MARINA_SPINE.y1) / 2) };
    const a = join("a", water);
    core.message(a, send({ t: "sit", seatId: "pU4" }), 100);
    expect(core.peer(1)).toMatchObject({ seatId: "pU4", state: STATE.boat });
    let t = walk(core, a, 1, { x: water.x - 20, y: water.y }, STATE.boat, 200);
    expect(core.peer(1)).toMatchObject({ x: water.x - 20 });
    t = walk(core, a, 1, { x: MARINA_SPINE.x1 - 40, y: water.y }, STATE.boat, t);
    const p = core.peer(1)!;
    expect(p.seatId).toBe("pU4");
    expect(seaMarinaRideBlocked(p.x, p.y)).toBe(false);
    void t;
  });
});

describe("12/11 부표·서 있는 요트·빈 칸 물 — 헤엄·놀거리 MOVE 판정 (실시간 서버)", () => {
  it("헤엄치는 사람은 부표 몸 안으로 가는 자리를 받지 않는다 (옆 물은 그대로)", () => {
    const { core, join } = setup();
    const bu = SEA_BUOYS[1];
    const start = { x: bu.x + 30, y: bu.y - 6 };
    const a = join("a", start);
    let t = walk(core, a, 1, start, STATE.swim, 200);
    t = walk(core, a, 1, { x: bu.x, y: bu.y - 6 }, STATE.swim, t);
    const p = core.peer(1)!;
    expect(seaBuoyInside(p.x, p.y, 1)).toBe(false);
    t = walk(core, a, 1, { x: bu.x + 12, y: bu.y - 6 }, STATE.swim, t);
    expect(core.peer(1)).toMatchObject({ x: bu.x + 12, y: bu.y - 6 });
  });

  it("칸에 서 있는(주인이 오른) 요트 선체 안으로는 못 들어가고, 빈 칸 물·배 앞 칸 물은 부잔교로 옮겨지지 않고 그대로 헤엄친다", async () => {
    const { core, join } = setup();
    const a = join("a", front(B));
    core.message(a, board("a"), 1500);
    await flush();
    const r = yachtWetRect(yachtGeom("modern", 1)!, homeOf(B));
    const box5 = marinaBerth(5)!.box;
    // 빈 5번 칸 물 가운데
    const empty = { x: Math.round((box5.x0 + box5.x1) / 2), y: Math.round((box5.y0 + box5.y1) / 2) };
    const b = join("b", empty, 2000);
    let t = walk(core, b, 2, empty, STATE.swim, 2000);
    expect(core.peer(2)).toMatchObject({ x: empty.x, y: empty.y });
    // 4번 칸 배 아래(칸 물 안, 선체 밖)
    const below = { x: Math.round(r.x + r.w / 2), y: Math.min(marinaBerth(B)!.box.y1 - 2, Math.round(r.y + r.h + 10)) };
    t = walk(core, b, 2, below, STATE.swim, t);
    expect(core.peer(2)).toMatchObject({ x: below.x, y: below.y });
    // 선체 가운데로는 못 간다
    t = walk(core, b, 2, { x: below.x, y: Math.round(r.y + r.h / 2) }, STATE.swim, t);
    const p = core.peer(2)!;
    expect(inYachtWet(r, p.x, p.y, YACHT_WET_SERVER_SLACK)).toBe(false);
    void t;
  });
});

