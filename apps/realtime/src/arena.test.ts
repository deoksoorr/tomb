import {
  ARENA_BALL_MAX_MS,
  ARENA_BLOCK_BOXES,
  ARENA_FOOT_BOX,
  ARENA_RAMPARTS,
  ARENA_WALLS,
  ARENA_BOARD,
  ARENA_BREAK_MS,
  ARENA_COUNTDOWN_MS,
  ARENA_DC_LOSE_MS,
  ARENA_EXIT,
  ARENA_FIELD,
  ARENA_MATCH_ID_RE,
  ARENA_PILES,
  ARENA_QUEUE_MAX,
  ARENA_READY_MS,
  ARENA_ROUND_MS,
  ARENA_SPAWNS,
  ARENA_SPEED,
  ARENA_SPEED_TOLERANCE,
  ARENA_SUDDEN_MS,
  ARENA_THROW_SERVER_CD_MS,
  ARENA_WALL_RESPAWN_MS,
  AVATAR_COLORS,
  DIR,
  RUN_SPEED,
  STATE,
  encodeEvent,
  encodeMove,
  inArenaFence,
  parseArenaResultBody,
  seatById,
  type ArenaResultBody,
  type ArenaResultReply,
  type ArenaStartBody,
  type ArenaStartResult,
  type C2S,
  type Grant,
  type S2C,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ARENA_END_SHOW_MS, ArenaHall, exitSpot, pickTeams, segBox, segCircle, type ArenaHallHost, type ArenaPeer } from "./arena";
import { ChannelCore, type ChannelHost, type JoinTicket, type PeerRecord } from "./channel";

// 12/3 눈싸움 배틀존: 줄 서기·준비 확인·경기 판정 (ArenaHall 단위) + 채널에 이은 것 (ChannelCore)

type Sent = { sid: number; msg: S2C };

function hallSetup(o: { start?: (b: ArenaStartBody) => Promise<ArenaStartResult>; result?: (b: ArenaResultBody) => Promise<ArenaResultReply | null>; noWeb?: boolean } = {}) {
  let now = 1_000_000;
  const peers = new Map<string, ArenaPeer>();
  const sent: Sent[] = [];
  const bc: S2C[] = [];
  const starts: ArenaStartBody[] = [];
  const results: ArenaResultBody[] = [];
  const host: ArenaHallHost = {
    now: () => now,
    ch: () => 3,
    peerOf: (v) => peers.get(v) ?? null,
    villagers: () => [...peers.values()],
    send: (sid, msg) => void sent.push({ sid, msg }),
    broadcast: (msg) => void bc.push(msg),
    place: (sid, x, y) => {
      for (const p of peers.values()) if (p.sid === sid) Object.assign(p, { x, y });
      sent.push({ sid, msg: { t: "arPos", x, y } });
    },
    requestTick: () => {},
    random: () => 0.5,
    ...(o.noWeb
      ? {}
      : {
          start: (b: ArenaStartBody) => {
            starts.push(b);
            return o.start ? o.start(b) : Promise.resolve({ ok: true } as ArenaStartResult);
          },
          result: (b: ArenaResultBody) => {
            results.push(b);
            return o.result ? o.result(b) : Promise.resolve({ ok: true, pay: Object.fromEntries([...b.teams[0], ...b.teams[1]].map((v) => [v, { p: 10, s: 0 }])) } as ArenaResultReply);
          },
        }),
  };
  const hall = new ArenaHall(host);
  let nextSid = 1;
  const add = (v: string, x = ARENA_BOARD.x, y = ARENA_BOARD.y - 10) => {
    const p: ArenaPeer = { sid: nextSid++, visitorId: v, name: v.toUpperCase(), x, y, on: true, here: true };
    peers.set(v, p);
    return p;
  };
  const P = (v: string) => peers.get(v)!;
  const at = (x: number, y: number, ...vs: string[]) => vs.forEach((v) => Object.assign(P(v), { x, y }));
  /** ms만큼 step 간격으로 틱 */
  const run = (ms: number, step = 50) => {
    const end = now + ms;
    while (now < end) {
      now = Math.min(end, now + step);
      hall.tick(now);
    }
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const to = (sid: number) => sent.filter((s) => s.sid === sid).map((s) => s.msg);
  const of = <T extends S2C["t"]>(list: S2C[], t: T) => list.filter((e): e is Extract<S2C, { t: T }> => e.t === t);
  const lastState = () => of(bc, "arState").at(-1)?.s;
  const join = (v: string, mode: "1v1" | "2v2" = "1v1", stake = 0, tm?: 0 | 1) => hall.join(v, mode, stake, now, tm);
  const checkId = (v: string) => of(to(P(v).sid), "arCheck").at(-1)!.id;
  const throwBall = (v: string, a: number) => hall.throwBall(v, a, now);
  /** v들을 줄 세우고 모두 준비 → 시작 (count) */
  const startMatch = async (vs: string[], mode: "1v1" | "2v2" = "1v1", stake = 0) => {
    for (const v of vs) if (!peers.has(v)) add(v);
    for (const v of vs) join(v, mode, stake);
    const id = checkId(vs[0]);
    for (const v of vs) hall.ready(v, id, true, now);
    await flush();
    hall.tick(now);
    return id;
  };
  return {
    hall,
    peers,
    sent,
    bc,
    starts,
    results,
    add,
    P,
    at,
    run,
    flush,
    to,
    of,
    lastState,
    join,
    checkId,
    throwBall,
    startMatch,
    get now() {
      return now;
    },
    set now(v: number) {
      now = v;
    },
  };
}

type H = ReturnType<typeof hallSetup>;
const PILE0 = ARENA_PILES[0];

/** a가 피트 0에서 오른쪽(0도)으로 던져 b를 KO (5번 맞힘 — 눈덩이는 무제한) */
function koRight(h: H, a: string, b: string) {
  h.at(PILE0.x, PILE0.y, a);
  h.at(PILE0.x + 80, PILE0.y, b);
  let hits = 0;
  for (let guard = 0; guard < 40 && hits < 5; guard++) {
    const before = h.of(h.bc, "arHit").length;
    h.throwBall(a, 0);
    h.run(ARENA_THROW_SERVER_CD_MS + 50);
    if (h.of(h.bc, "arHit").length > before && h.of(h.bc, "arHit").at(-1)!.k === "p") hits++;
    if (h.of(h.bc, "arRound").length && h.lastState()?.ph !== "live") break;
  }
  return hits;
}

describe("arena geometry", () => {
  it("segment vs box / circle", () => {
    expect(segBox(0, 5, 20, 5, { x: 10, y: 0, w: 4, h: 10 })).toBeCloseTo(0.5);
    expect(segBox(0, 50, 20, 50, { x: 10, y: 0, w: 4, h: 10 })).toBeNull();
    expect(segBox(11, 5, 20, 5, { x: 10, y: 0, w: 4, h: 10 })).toBe(0);
    expect(segCircle(0, 0, 100, 0, 50, 0, 10)).toBeCloseTo(0.4);
    expect(segCircle(0, 0, 100, 0, 50, 20, 10)).toBeNull();
    expect(segCircle(0, 0, 100, 0, 3, 0, 10)).toBe(0);
  });
});

describe("arena queue + ready check", () => {
  it("denies far, stake on 2v2, double join, full queue, away", () => {
    const h = hallSetup();
    h.add("a", ARENA_BOARD.x + 200, ARENA_BOARD.y);
    h.join("a");
    expect(h.to(1)).toContainEqual({ t: "arDeny", why: "far" });
    h.at(ARENA_BOARD.x, ARENA_BOARD.y, "a");
    h.join("a", "2v2", 100);
    expect(h.to(1)).toContainEqual({ t: "arDeny", why: "stake" });
    h.join("a", "2v2");
    h.join("a", "2v2");
    expect(h.to(1)).toContainEqual({ t: "arDeny", why: "state" });
    h.add("z").here = false;
    h.join("z");
    expect(h.to(h.P("z").sid)).toContainEqual({ t: "arDeny", why: "map" });
    // 서로 다른 건 포인트로 줄 (짝이 안 맞아 모두 기다린다)
    for (let i = 1; i < ARENA_QUEUE_MAX; i++) {
      h.add(`q${i}`);
      h.join(`q${i}`, "1v1", i * 100 <= 2000 ? i * 100 : 0);
    }
    expect(h.hall.queue).toHaveLength(ARENA_QUEUE_MAX);
    h.add("late");
    h.join("late", "1v1", 0);
    expect(h.to(h.P("late").sid)).toContainEqual({ t: "arDeny", why: "full" });
  });

  it("matches FIFO by (mode, stake), sends arCheck only to the picked, board busy", async () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.add("c");
    h.join("a", "1v1", 100);
    h.join("b", "1v1", 0);
    expect(h.of(h.bc, "arBoard").at(-1)).toEqual({ t: "arBoard", q: [{ sid: 1, name: "A", mode: "1v1", stake: 100 }, { sid: 2, name: "B", mode: "1v1", stake: 0 }], busy: false });
    h.join("c", "1v1", 100);
    const chk = h.of(h.to(1), "arCheck")[0];
    expect(chk).toMatchObject({ mode: "1v1", stake: 100, who: [{ sid: 1, name: "A", tm: 0 }, { sid: 3, name: "C", tm: 1 }] });
    expect(chk.id).toMatch(ARENA_MATCH_ID_RE);
    expect(chk.id.startsWith("3-")).toBe(true);
    expect(chk.until).toBe(h.now + ARENA_READY_MS);
    expect(h.of(h.to(2), "arCheck")).toHaveLength(0);
    expect(h.of(h.bc, "arBoard").at(-1)!.busy).toBe(true);
    h.hall.ready("a", chk.id, true, h.now);
    expect(h.to(3)).toContainEqual({ t: "arCheckOk", id: chk.id, sid: 1 });
    h.hall.ready("c", chk.id, true, h.now);
    await h.flush();
    expect(h.starts).toEqual([{ id: chk.id, mode: "1v1", ch: 3, stake: 100, teams: [["a"], ["c"]], names: [["A"], ["C"]] }]);
    expect(h.hall.queue.map((e) => e.name)).toEqual(["B"]);
    expect(h.hall.state?.ph).toBe("count");
  });

  it("decline cancels: decliner removed, others keep their place", () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.join("a");
    h.join("b");
    const id = h.checkId("a");
    h.hall.ready("b", id, false, h.now);
    expect(h.to(1)).toContainEqual({ t: "arCancel", id, why: "decline", sid: 2 });
    expect(h.hall.queue.map((e) => e.name)).toEqual(["A"]);
    expect(h.hall.active).toBe(false);
  });

  it("timeout removes those who didn't answer", () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.join("a");
    h.join("b");
    const id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.run(ARENA_READY_MS + 100);
    expect(h.to(1)).toContainEqual({ t: "arCancel", id, why: "timeout", sid: 2 });
    expect(h.hall.queue.map((e) => e.name)).toEqual(["A"]);
  });

  it("leaving (map/away/disconnect) removes from queue and cancels a pending check", () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.add("c");
    h.join("a", "2v2");
    h.hall.drop("a", h.now);
    expect(h.hall.queue).toHaveLength(0);
    h.join("b");
    h.join("c");
    const id = h.checkId("b");
    h.hall.drop("c", h.now);
    expect(h.to(2)).toContainEqual({ t: "arCancel", id, why: "left", sid: 3 });
    expect(h.hall.queue.map((e) => e.name)).toEqual(["B"]);
    h.hall.leave("b", h.now);
    expect(h.hall.queue).toHaveLength(0);
  });

  it("failed arenaStart cancels and removes `who` (or everyone)", async () => {
    let reply: ArenaStartResult = { ok: false, why: "stakePoints", who: "b" };
    const h = hallSetup({ start: async () => reply });
    h.add("a");
    h.add("b");
    h.join("a", "1v1", 500);
    h.join("b", "1v1", 500);
    let id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    await h.flush();
    expect(h.to(1)).toContainEqual({ t: "arCancel", id, why: "stakePoints", sid: 2 });
    expect(h.hall.queue.map((e) => e.name)).toEqual(["A"]);
    expect(h.hall.state).toBeNull();
    reply = { ok: false, why: "web" };
    h.join("b", "1v1", 500);
    id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    await h.flush();
    expect(h.to(1)).toContainEqual({ t: "arCancel", id, why: "web" });
    expect(h.hall.queue).toHaveLength(0);
  });

  it("rejected start promise: stake → cancel web, no stake → start anyway", async () => {
    const h = hallSetup({ start: () => Promise.reject(new Error("down")) });
    h.add("a");
    h.add("b");
    h.join("a", "1v1", 100);
    h.join("b", "1v1", 100);
    let id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    await h.flush();
    expect(h.to(1)).toContainEqual({ t: "arCancel", id, why: "web" });
    h.join("a");
    h.join("b");
    id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    await h.flush();
    expect(h.hall.state?.id).toBe(id);
  });
});

describe("arena 2v2 team picks", () => {
  const teamsOf = (who: { name: string; tm: number }[]) => [who.filter((w) => w.tm === 0).map((w) => w.name), who.filter((w) => w.tm === 1).map((w) => w.name)];

  it("two red-pickers + two blue-pickers → a match with exactly those teams (any order of joining)", async () => {
    const h = hallSetup();
    for (const v of ["r1", "b1", "b2", "r2"]) h.add(v);
    h.join("b1", "2v2", 0, 1);
    h.join("r1", "2v2", 0, 0);
    h.join("b2", "2v2", 0, 1);
    expect(h.of(h.bc, "arBoard").at(-1)!.q).toEqual([
      { sid: 2, name: "B1", mode: "2v2", stake: 0, tm: 1 },
      { sid: 1, name: "R1", mode: "2v2", stake: 0, tm: 0 },
      { sid: 3, name: "B2", mode: "2v2", stake: 0, tm: 1 },
    ]);
    expect(h.hall.active).toBe(false);
    h.join("r2", "2v2", 0, 0);
    const chk = h.of(h.to(1), "arCheck")[0];
    expect(teamsOf(chk.who)).toEqual([["R1", "R2"], ["B1", "B2"]]);
    for (const v of ["r1", "b1", "b2", "r2"]) h.hall.ready(v, chk.id, true, h.now);
    await h.flush();
    expect(h.starts[0].teams).toEqual([["r1", "r2"], ["b1", "b2"]]);
    expect(h.hall.state?.p.map((p) => [p.name, p.tm])).toEqual([
      ["B1", 1],
      ["R1", 0],
      ["B2", 1],
      ["R2", 0],
    ]);
  });

  it("a third red-picker is denied (team), can still join as any or blue", () => {
    const h = hallSetup();
    for (const v of ["r1", "r2", "r3"]) h.add(v);
    h.join("r1", "2v2", 0, 0);
    h.join("r2", "2v2", 0, 0);
    h.join("r3", "2v2", 0, 0);
    expect(h.to(h.P("r3").sid)).toContainEqual({ t: "arDeny", why: "team" });
    expect(h.hall.queue.map((e) => e.name)).toEqual(["R1", "R2"]);
    h.join("r3", "2v2", 0, 1);
    expect(h.hall.queue.at(-1)).toMatchObject({ name: "R3", tm: 1 });
    // 1대1 줄의 tm은 버린다 (팀 자리를 세지 않는다)
    h.add("s");
    h.join("s", "1v1", 0, 0);
    expect(h.hall.queue.at(-1)).toEqual({ sid: h.P("s").sid, name: "S", mode: "1v1", stake: 0 });
  });

  it("any-pickers fill the open slots (and red stays red even if an any-picker queued first)", () => {
    const h = hallSetup();
    for (const v of ["x", "r1", "r2", "b1"]) h.add(v);
    h.join("x", "2v2");
    h.join("r1", "2v2", 0, 0);
    h.join("r2", "2v2", 0, 0);
    expect(h.hall.active).toBe(false);
    h.join("b1", "2v2", 0, 1);
    const chk = h.of(h.to(1), "arCheck")[0];
    expect(teamsOf(chk.who)).toEqual([["R1", "R2"], ["X", "B1"]]);
    // 아무도 팀을 안 고르면 예전처럼 [q0,q3] 대 [q1,q2]
    const h2 = hallSetup();
    for (const v of ["a", "b", "c", "d"]) {
      h2.add(v);
      h2.join(v, "2v2");
    }
    expect(teamsOf(h2.of(h2.to(1), "arCheck")[0].who)).toEqual([["A", "D"], ["B", "C"]]);
  });

  it("decline/timeout in a picked check keeps the others' picks; a new picker can take the freed slot", () => {
    const h = hallSetup();
    for (const v of ["r1", "r2", "b1", "b2", "r3"]) h.add(v);
    h.join("r1", "2v2", 0, 0);
    h.join("r2", "2v2", 0, 0);
    h.join("b1", "2v2", 0, 1);
    h.join("b2", "2v2", 0, 1);
    let id = h.checkId("r1");
    // 준비 확인 중엔 빨강 자리가 차 있다
    h.join("r3", "2v2", 0, 0);
    expect(h.to(h.P("r3").sid)).toContainEqual({ t: "arDeny", why: "team" });
    h.hall.ready("r2", id, false, h.now);
    expect(h.hall.queue.map((e) => [e.name, e.tm])).toEqual([
      ["R1", 0],
      ["B1", 1],
      ["B2", 1],
    ]);
    expect(h.hall.active).toBe(false);
    h.join("r3", "2v2", 0, 0);
    id = h.checkId("r1");
    const chk = h.of(h.to(1), "arCheck").at(-1)!;
    expect(teamsOf(chk.who)).toEqual([["R1", "R3"], ["B1", "B2"]]);
    h.hall.ready("r1", id, true, h.now);
    h.run(ARENA_READY_MS + 100);
    expect(h.hall.queue.map((e) => [e.name, e.tm])).toEqual([["R1", 0]]);
  });

  it("pickTeams: 1v1 = [0,1], not enough people → null, over-picked team is capped", () => {
    expect(pickTeams([{}, {}], 1)?.map((x) => x[1])).toEqual([0, 1]);
    expect(pickTeams([{ tm: 0 as const }, { tm: 0 as const }, {}], 2)).toBeNull();
    const r = pickTeams([{ tm: 0 as const }, { tm: 0 as const }, { tm: 0 as const }, {}, {}], 2);
    expect(r?.map((x) => x[1])).toEqual([0, 0, 1, 1]);
  });

  it("arJoin with tm goes through ChannelCore", () => {
    const s = coreSetup();
    const a = s.join("a");
    const b = s.join("b");
    s.core.message(a, send({ t: "arJoin", mode: "2v2", tm: 1 }), 1_000);
    expect(evOf(b, "arBoard").at(-1)).toMatchObject({ q: [{ name: "a", mode: "2v2", tm: 1 }] });
  });
});

describe("arena match", () => {
  it("1v1 won 2-0 by KO: balls, hits, rounds, end, result once, paid", async () => {
    const h = hallSetup();
    const id = await h.startMatch(["a", "b"]);
    // 시작 자리로
    expect(h.to(1)).toContainEqual({ t: "arPos", ...ARENA_SPAWNS[0][0] });
    expect(h.to(2)).toContainEqual({ t: "arPos", ...ARENA_SPAWNS[1][0] });
    const s0 = h.lastState()!;
    expect(s0).toMatchObject({ id, mode: "1v1", stake: 0, ph: "count", rd: 1, sc: [0, 0], w: [3, 3, 3, 3, 3, 3], wr: [0, 0, 0, 0, 0, 0] });
    expect(s0.p).toEqual([
      { sid: 1, name: "A", tm: 0, hp: 100 },
      { sid: 2, name: "B", tm: 1, hp: 100 },
    ]);
    // 카운트다운 중에는 못 던진다
    h.throwBall("a", 0);
    expect(h.of(h.bc, "arBall")).toHaveLength(0);
    h.run(ARENA_COUNTDOWN_MS);
    expect(h.lastState()!.ph).toBe("live");
    expect(koRight(h, "a", "b")).toBe(5);
    const balls = h.of(h.bc, "arBall");
    expect(balls[0]).toMatchObject({ n: 1, sid: 1, x: PILE0.x, y: PILE0.y, a: 0 });
    expect(h.of(h.bc, "arHit")[0]).toMatchObject({ n: 1, k: "p", sid: 2 });
    expect(h.of(h.bc, "arRound")).toEqual([{ t: "arRound", rd: 1, win: 0, why: "ko" }]);
    expect(h.lastState()).toMatchObject({ ph: "break", sc: [1, 0] });
    expect(h.lastState()!.p[1]).toMatchObject({ hp: 0, out: 1 });
    h.run(ARENA_BREAK_MS);
    expect(h.lastState()).toMatchObject({ ph: "count", rd: 2 });
    expect(h.lastState()!.p[1]).toEqual({ sid: 2, name: "B", tm: 1, hp: 100 });
    h.run(ARENA_COUNTDOWN_MS);
    expect(koRight(h, "a", "b")).toBe(5);
    expect(h.of(h.bc, "arEnd")).toEqual([{ t: "arEnd", id, win: 0, sc: [2, 0], why: "win" }]);
    expect(h.lastState()!.ph).toBe("end");
    expect(h.results).toHaveLength(1);
    const r = h.results[0];
    expect(r).toMatchObject({ id, mode: "1v1", ch: 3, stake: 0, teams: [["a"], ["b"]], names: [["A"], ["B"]], win: 0, sc: [2, 0], why: "win" });
    expect(r.rounds.map((x) => [x.w, x.why, x.hits])).toEqual([
      [0, "ko", [5, 0]],
      [0, "ko", [5, 0]],
    ]);
    expect(r.rounds[0].ms).toBeGreaterThan(0);
    expect(parseArenaResultBody(r as unknown as Record<string, unknown>)).not.toBeNull();
    await h.flush();
    expect(h.to(1)).toContainEqual({ t: "arPaid", id, pay: { p: 10, s: 0 } });
    expect(h.to(2)).toContainEqual({ t: "me" });
    // 끝 화면 뒤 사라지고, 울타리 안 선수는 밖으로
    h.run(ARENA_END_SHOW_MS + 100);
    expect(h.of(h.bc, "arState").at(-1)!.s).toBeNull();
    expect(h.to(1).at(-1)).toEqual({ t: "arPos", ...exitSpot(0, 2) });
    expect(inArenaFence(h.P("a").x, h.P("a").y)).toBe(false);
    expect(h.hall.active).toBe(false);
    h.run(10_000);
    expect(h.results).toHaveLength(1);
  });

  it("2v2: teams [q0,q3] vs [q1,q2], no friendly fire, out fighter can't throw", async () => {
    const h = hallSetup();
    await h.startMatch(["a", "b", "c", "d"], "2v2");
    const s = h.lastState()!;
    expect(s.p.map((f) => [f.name, f.tm])).toEqual([
      ["A", 0],
      ["B", 1],
      ["C", 1],
      ["D", 0],
    ]);
    expect(h.to(h.P("d").sid)).toContainEqual({ t: "arPos", ...ARENA_SPAWNS[0][1] });
    expect(h.to(h.P("c").sid)).toContainEqual({ t: "arPos", ...ARENA_SPAWNS[1][1] });
    h.run(ARENA_COUNTDOWN_MS);
    // a → (팀원 d를 지나) → b
    h.at(PILE0.x, PILE0.y, "a");
    h.at(PILE0.x + 40, PILE0.y, "d");
    h.at(PILE0.x + 80, PILE0.y, "b");
    h.at(600, 960, "c");
    h.throwBall("a", 0);
    h.run(600);
    expect(h.of(h.bc, "arHit").at(-1)).toMatchObject({ k: "p", sid: h.P("b").sid });
    expect(h.lastState()!.p.find((f) => f.name === "D")!.hp).toBe(100);
    // b를 KO해도 c가 남아 판은 이어진다
    h.at(PILE0.x + 120, PILE0.y, "d");
    koRight(h, "a", "b");
    expect(h.lastState()!.p.find((f) => f.name === "B")).toMatchObject({ hp: 0, out: 1 });
    expect(h.lastState()!.ph).toBe("live");
    const n = h.of(h.bc, "arBall").length;
    h.throwBall("b", 180);
    // 선수가 아닌 사람도 못 던진다
    h.add("e");
    h.throwBall("e", 0);
    expect(h.of(h.bc, "arBall")).toHaveLength(n);
  });

  it("unlimited snowballs: only the throw cooldown limits (no ammo, no scoop)", async () => {
    const h = hallSetup();
    await h.startMatch(["a", "b"]);
    h.run(ARENA_COUNTDOWN_MS);
    h.at(PILE0.x, PILE0.y, "a");
    h.at(600, 960, "b");
    h.throwBall("a", 270);
    h.run(300);
    h.throwBall("a", 270); // 간격 안
    expect(h.of(h.bc, "arBall")).toHaveLength(1);
    // 예전 상한(5개)을 넘어 열 번 더 — 간격만 지키면 모두 나간다
    for (let i = 0; i < 10; i++) {
      h.run(ARENA_THROW_SERVER_CD_MS);
      h.throwBall("a", 270);
    }
    expect(h.of(h.bc, "arBall")).toHaveLength(11);
    // 상태에 든 눈덩이 수·퍼 담기 표시가 없다
    expect(h.lastState()!.p[0]).toEqual({ sid: 1, name: "A", tm: 0, hp: 100 });
  });

  it("walls break after 3 hits and respawn after 30s (not on a fighter), ramparts never break", async () => {
    const h = hallSetup();
    await h.startMatch(["a", "b"]);
    h.run(ARENA_COUNTDOWN_MS);
    h.at(600, 960, "b");
    h.at(452, 900, "a"); // 눈벽 0 (438,864) 아래
    for (let i = 0; i < 3; i++) {
      h.throwBall("a", 270);
      h.run(ARENA_THROW_SERVER_CD_MS + 50);
      expect(h.of(h.bc, "arHit").at(-1)).toMatchObject({ k: "w", w: 0 });
    }
    expect(h.lastState()!.w[0]).toBe(0);
    const wr = h.lastState()!.wr[0];
    expect(wr).toBeGreaterThan(h.now);
    // 무너진 자리는 지나간다
    h.run(ARENA_THROW_SERVER_CD_MS + 50);
    h.throwBall("a", 270);
    h.run(ARENA_BALL_MAX_MS + 100);
    expect(h.of(h.bc, "arHit").at(-1)).toMatchObject({ k: "x" });
    expect(h.of(h.bc, "arHit").at(-1)!.y).toBeLessThan(ARENA_FIELD.y0);
    // 다시 설 때 선수 발이 그 자리면 1초 뒤로
    h.at(450, 866, "a");
    h.run(wr - h.now + 50, 500);
    expect(h.lastState()!.w[0]).toBe(0);
    expect(h.lastState()!.wr[0]).toBeGreaterThan(wr);
    h.at(452, 900, "a");
    h.run(1_100);
    expect(h.lastState()!.w[0]).toBe(3);
    expect(h.lastState()!.wr[0]).toBe(0);
    // (상대 팀) 둔덕은 몇 번을 맞아도 막는다
    h.at(620, 913, "a");
    for (let i = 0; i < 4; i++) {
      h.throwBall("a", 0);
      h.run(ARENA_THROW_SERVER_CD_MS + 50);
      expect(h.of(h.bc, "arHit").at(-1)).toMatchObject({ k: "r" });
    }
    expect(ARENA_WALL_RESPAWN_MS).toBe(30_000);
  });

  it("12/4 own base rampart lets your own team's balls through (start spot right behind it); it still blocks the enemy", async () => {
    const h = hallSetup();
    await h.startMatch(["a", "b"]);
    h.run(ARENA_COUNTDOWN_MS);
    const st = h.lastState()!;
    const red = st.p.find((p) => p.tm === 0)!.name.toLowerCase();
    const blue = st.p.find((p) => p.tm === 1)!.name.toLowerCase();
    // 시작 자리(진지 둔덕 바로 뒤)에서 상대 쪽으로 던지면 제 둔덕을 지나간다 (상대는 멀리 남쪽)
    h.at(ARENA_SPAWNS[0][0].x, ARENA_SPAWNS[0][0].y, red);
    h.at(600, 990, blue);
    const before = h.of(h.bc, "arHit").length;
    h.throwBall(red, 0);
    h.run(ARENA_BALL_MAX_MS + 100);
    const hits = h.of(h.bc, "arHit").slice(before);
    expect(hits).toHaveLength(1);
    expect(hits[0].k).not.toBe("r");
    expect(hits[0].x).toBeGreaterThan(ARENA_RAMPARTS[0].x + ARENA_RAMPARTS[0].w + 20);
    // 파랑이 빨강 진지 쪽으로 던지면 빨강 둔덕이 막는다
    h.at(ARENA_SPAWNS[1][0].x, ARENA_SPAWNS[1][0].y, blue);
    h.at(ARENA_SPAWNS[0][0].x, 990, red);
    h.at(430, 913, blue);
    h.run(ARENA_THROW_SERVER_CD_MS + 50);
    h.throwBall(blue, 180);
    h.run(ARENA_BALL_MAX_MS + 100);
    expect(h.of(h.bc, "arHit").at(-1)).toMatchObject({ k: "r" });
    // 파랑도 제 둔덕은 지나간다
    h.at(ARENA_SPAWNS[1][0].x, ARENA_SPAWNS[1][0].y, blue);
    h.run(ARENA_THROW_SERVER_CD_MS + 50);
    const b2 = h.of(h.bc, "arHit").length;
    h.throwBall(blue, 180);
    h.run(ARENA_BALL_MAX_MS + 100);
    expect(h.of(h.bc, "arHit").slice(b2).map((e) => e.k)).not.toContain("r");
  });

  it("12/4 travel lock: from ready-check accept through the end screen, fighters only", async () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.add("c");
    h.join("a");
    h.join("b");
    const id = h.checkId("a");
    expect(h.hall.travelLocked("a")).toBe(false);
    h.hall.ready("a", id, true, h.now);
    expect(h.hall.travelLocked("a")).toBe(true);
    expect(h.hall.travelLocked("b")).toBe(false);
    h.hall.ready("b", id, true, h.now);
    await h.flush();
    h.hall.tick(h.now);
    expect(h.hall.travelLocked("a") && h.hall.travelLocked("b")).toBe(true);
    expect(h.hall.travelLocked("c")).toBe(false);
  });

  it("time up: higher team HP wins; tie → sudden death, first hit wins", async () => {
    // 12/4 한 판 1분 · 서든데스 30초
    expect(ARENA_ROUND_MS).toBe(60_000);
    expect(ARENA_SUDDEN_MS).toBe(30_000);
    const h = hallSetup();
    await h.startMatch(["a", "b"]);
    h.run(ARENA_COUNTDOWN_MS);
    h.at(PILE0.x, PILE0.y, "a");
    h.at(PILE0.x + 80, PILE0.y, "b");
    h.throwBall("a", 0);
    h.run(ARENA_ROUND_MS, 500);
    expect(h.of(h.bc, "arRound")).toEqual([{ t: "arRound", rd: 1, win: 0, why: "time" }]);
    h.run(ARENA_BREAK_MS + ARENA_COUNTDOWN_MS, 100);
    expect(h.lastState()).toMatchObject({ ph: "live", rd: 2 });
    h.run(ARENA_ROUND_MS, 500);
    expect(h.lastState()!.ph).toBe("sudden");
    // 서든데스: b가 먼저 맞힌다
    h.at(PILE0.x, PILE0.y, "b");
    h.at(PILE0.x + 80, PILE0.y, "a");
    h.throwBall("b", 0);
    h.run(500);
    expect(h.of(h.bc, "arRound").at(-1)).toEqual({ t: "arRound", rd: 2, win: 1, why: "sudden" });
    expect(h.lastState()!.sc).toEqual([1, 1]);
  });

  it("sudden death with no hit → draw round; 5 rounds of draws → match draw", async () => {
    const h = hallSetup();
    const id = await h.startMatch(["a", "b"]);
    for (let i = 0; i < 5; i++) h.run(ARENA_COUNTDOWN_MS + ARENA_ROUND_MS + ARENA_SUDDEN_MS + ARENA_BREAK_MS, 1_000);
    expect(h.of(h.bc, "arRound").map((r) => [r.rd, r.win, r.why])).toEqual([
      [1, -1, "draw"],
      [2, -1, "draw"],
      [3, -1, "draw"],
      [4, -1, "draw"],
      [5, -1, "draw"],
    ]);
    expect(h.of(h.bc, "arEnd")).toEqual([{ t: "arEnd", id, win: -1, sc: [0, 0], why: "draw" }]);
    expect(h.results).toHaveLength(1);
    expect(h.results[0]).toMatchObject({ win: -1, why: "draw", sc: [0, 0] });
    expect(h.results[0].rounds).toHaveLength(5);
    expect(parseArenaResultBody(h.results[0] as unknown as Record<string, unknown>)).not.toBeNull();
  });

  it("disconnect > 20s loses the round; back within 20s is fine (and goes back to spawn)", async () => {
    const h = hallSetup();
    await h.startMatch(["a", "b"]);
    h.run(ARENA_COUNTDOWN_MS);
    h.P("b").on = false;
    h.run(10_000, 500);
    const dc = h.lastState()!.p[1].dc;
    expect(dc).toBeGreaterThan(0);
    h.at(200, 200, "b");
    h.P("b").on = true;
    h.run(100);
    expect(h.lastState()!.p[1].dc).toBeUndefined();
    expect(h.to(2).at(-1)).toEqual({ t: "arPos", ...ARENA_SPAWNS[1][0] });
    h.run(15_000, 500);
    expect(h.of(h.bc, "arRound")).toHaveLength(0);
    // 이번엔 실내(away)로 20초 넘게
    h.P("b").here = false;
    h.run(ARENA_DC_LOSE_MS + 500, 250);
    expect(h.of(h.bc, "arRound")).toEqual([{ t: "arRound", rd: 1, win: 0, why: "dc" }]);
    // 계속 없으면 다음 판도 진다 → 2-0
    h.run(ARENA_BREAK_MS + 500, 250);
    expect(h.of(h.bc, "arEnd").at(-1)).toMatchObject({ win: 0, sc: [2, 0], why: "win" });
    expect(h.results[0].rounds.map((r) => r.why)).toEqual(["dc", "dc"]);
  });

  it("both teams gone at start → void", async () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.join("a");
    h.join("b");
    const id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    h.P("a").on = false;
    h.P("b").here = false;
    await h.flush();
    expect(h.of(h.bc, "arEnd")).toEqual([{ t: "arEnd", id, win: -1, sc: [0, 0], why: "void" }]);
    expect(h.results[0]).toMatchObject({ why: "void", win: -1, rounds: [] });
  });

  it("spectators inside the fence are moved out (at most once a second)", async () => {
    const h = hallSetup();
    h.add("e", 520, 900);
    await h.startMatch(["a", "b"]);
    expect(h.to(h.P("e").sid)).toContainEqual({ t: "arPos", ...exitSpot(0, 1) });
    expect(h.P("e")).toMatchObject({ x: ARENA_EXIT.x, y: ARENA_EXIT.y });
    h.at(520, 900, "e");
    h.run(300);
    expect(h.of(h.to(h.P("e").sid), "arPos")).toHaveLength(1);
    h.run(800);
    expect(h.of(h.to(h.P("e").sid), "arPos")).toHaveLength(2);
    // 그 사이 화면이 늦게 들어온 사람에게: 게시판·경기
    h.hall.greet(99);
    expect(h.to(99).map((m) => m.t)).toEqual(["arBoard", "arState"]);
  });

  it("no match: the fence is off-limits to everyone — idle sweep, guard, nobody may enter", () => {
    const h = hallSetup();
    h.add("e", 520, 900);
    expect(h.hall.mayEnter("e")).toBe(false);
    h.run(600);
    expect(h.to(h.P("e").sid)).toEqual([{ t: "arPos", ...exitSpot(0, 1) }]);
    expect(inArenaFence(h.P("e").x, h.P("e").y)).toBe(false);
    // 순간이동·입장 뒤 바로 (간격 없이)
    h.at(600, 950, "e");
    expect(h.hall.guard("e", h.now)).toBe(true);
    expect(h.P("e")).toMatchObject({ x: ARENA_EXIT.x, y: ARENA_EXIT.y });
    expect(h.hall.guard("e", h.now)).toBe(false);
    // 실내(here 아님)는 건드리지 않는다
    h.at(600, 950, "e");
    h.P("e").here = false;
    h.run(1_200);
    expect(h.P("e")).toMatchObject({ x: 600, y: 950 });
  });

  it("ready check start sweeps everyone out (those in the check too — fighters only once placed)", async () => {
    const h = hallSetup();
    h.add("a");
    h.add("b");
    h.add("c", 520, 900);
    h.join("a");
    // a가 줄 선 뒤 몰래 울타리 안으로 (틱 없이)
    h.at(600, 900, "a");
    h.join("b");
    const id = h.checkId("a");
    expect(inArenaFence(h.P("a").x, h.P("a").y)).toBe(false);
    expect(inArenaFence(h.P("c").x, h.P("c").y)).toBe(false);
    expect(h.hall.mayEnter("a")).toBe(false);
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    await h.flush();
    // 경기 시작: 선수는 시작 자리(울타리 안)로, 들어가도 된다
    expect(h.P("a")).toMatchObject(ARENA_SPAWNS[0][0]);
    expect(h.P("b")).toMatchObject(ARENA_SPAWNS[1][0]);
    expect(h.hall.mayEnter("a") && h.hall.mayEnter("b")).toBe(true);
    expect(h.hall.mayEnter("c")).toBe(false);
    h.at(524, 910, "a");
    h.run(3_000);
    expect(h.P("a")).toMatchObject({ x: 524, y: 910 });
    expect(h.hall.guard("a", h.now)).toBe(false);
  });

  it("without web hooks: starts right away, no result", () => {
    const h = hallSetup({ noWeb: true });
    h.add("a");
    h.add("b");
    h.join("a");
    h.join("b");
    const id = h.checkId("a");
    h.hall.ready("a", id, true, h.now);
    h.hall.ready("b", id, true, h.now);
    expect(h.hall.state?.ph).toBe("count");
    h.hall.voidMatch(h.now);
    expect(h.of(h.bc, "arEnd").at(-1)).toMatchObject({ why: "void" });
  });
});

// ── ChannelCore에 이은 것 ──

type Conn = { id: string; out: (string | ArrayBuffer)[]; att?: PeerRecord | null };

function coreSetup(room = false, hooks: Partial<ChannelHost<Conn>> = {}) {
  const host: ChannelHost<Conn> = {
    send: (c, d) => void c.out.push(d),
    close: () => {},
    persist: (c, rec) => void (c.att = rec),
    saveReservation: () => {},
    dropReservation: () => {},
    requestTick: () => {},
    countChanged: () => {},
    lastPing: () => 0,
    visitorJoined: () => {},
    visitorLeft: () => {},
    verifyGrant: async (token) => JSON.parse(token) as Grant,
    claimNonce: () => true,
    random: () => 0.25,
    channelNo: () => 7,
    ...hooks,
  };
  const core = new ChannelCore<Conn>({ capacity: 40, graceMs: 20_000, ...(room ? { room: true } : {}) }, host);
  const join = (id: string, spawn = { x: ARENA_BOARD.x, y: ARENA_BOARD.y - 10 }, o: { camp?: true } = {}) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: room ? 0 : 7, spawn, look: [], body: "hood", ...(room ? { room: "village" } : {}), ...(o.camp ? { camp: true as const } : {}) };
    core.join(c, t, 0);
    return c;
  };
  return { core, join };
}

const evs = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const evOf = <T extends S2C["t"]>(c: Conn, t: T) => evs(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t);
const send = (m: C2S) => encodeEvent(m);
const mv = (x: number, y: number, state: StateId = STATE.walk) => encodeMove({ x, y, state, dir: DIR.right, seq: 0 });
const flush = () => new Promise((r) => setTimeout(r, 0));

async function coreMatch(o: { room?: boolean } = {}) {
  const s = coreSetup(o.room);
  const a = s.join("a");
  const b = s.join("b");
  s.core.message(a, send({ t: "arJoin", mode: "1v1" }), 1_000);
  s.core.message(b, send({ t: "arJoin", mode: "1v1" }), 1_000);
  const chk = evOf(a, "arCheck")[0];
  if (chk) {
    s.core.message(a, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    s.core.message(b, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    await flush();
    s.core.tick(1_450);
  }
  return { ...s, a, b, chk };
}

describe("arena in ChannelCore", () => {
  it("rooms ignore ar*", async () => {
    const { a, chk } = await coreMatch({ room: true });
    expect(chk).toBeUndefined();
    expect(evs(a).some((e) => e.t.startsWith("ar"))).toBe(false);
  });

  it("queue via channel: board to village only, channel number in id, fighters placed at spawn", async () => {
    const s = coreSetup();
    const camper = s.join("c", { x: 100, y: 100 }, { camp: true });
    s.core.message(camper, send({ t: "map", m: "camp", x: 900, y: 600 }), 500);
    camper.out.length = 0;
    const a = s.join("a");
    const b = s.join("b");
    s.core.message(a, send({ t: "arJoin", mode: "1v1" }), 1_000);
    expect(evOf(b, "arBoard").at(-1)).toMatchObject({ q: [{ name: "a" }], busy: false });
    expect(evOf(camper, "arBoard")).toHaveLength(0);
    s.core.message(b, send({ t: "arJoin", mode: "1v1" }), 1_000);
    const chk = evOf(a, "arCheck")[0];
    expect(chk.id.startsWith("7-")).toBe(true);
    s.core.message(a, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    s.core.message(b, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    await flush();
    expect(evOf(a, "arPos").at(-1)).toEqual({ t: "arPos", ...ARENA_SPAWNS[0][0] });
    expect(s.core.peer(2)).toMatchObject(ARENA_SPAWNS[0][0]);
    expect(s.core.peer(3)).toMatchObject(ARENA_SPAWNS[1][0]);
    expect(s.core.tick(1_450)).toBe(true);
    expect(evOf(a, "arState").at(-1)!.s?.ph).toBe("count");
    // 늦게 들어온 사람은 welcome 뒤에 경기를 받는다
    const late = s.join("late", { x: 200, y: 200 });
    expect(evOf(late, "arState").at(-1)!.s?.id).toBe(chk.id);
  });

  it("fighter MOVE is clamped to the field and speed-limited; sit/ride/warp/snowball ignored", async () => {
    const { core, a } = await coreMatch();
    const t0 = 1_450;
    core.message(a, mv(1_200, 300), t0 + 10);
    for (let t = t0 + 50; t <= t0 + 1_010; t += 50) core.tick(t);
    const p = core.peer(1)!;
    const moved = Math.hypot(p.x - ARENA_SPAWNS[0][0].x, p.y - ARENA_SPAWNS[0][0].y);
    const rate = ARENA_SPEED * ARENA_SPEED_TOLERANCE;
    // 12/4 선수 걸음 = 마을 기본 달리기 (RUN_SPEED × 여유). 틱마다 정수로 반올림되니 몇 px 여유
    expect(ARENA_SPEED).toBe(RUN_SPEED);
    expect(moved).toBeLessThanOrEqual(rate * 0.5 + rate * 1.02 + 5);
    expect(moved).toBeGreaterThan(rate * 0.9);
    for (let t = t0 + 1_050; t <= t0 + 8_000; t += 50) core.tick(t);
    expect(core.peer(1)).toMatchObject({ x: ARENA_FIELD.x1, y: ARENA_FIELD.y0 });
    a.out.length = 0;
    core.message(a, send({ t: "sit", seatId: "bA-0" }), t0 + 8_100);
    expect(evOf(a, "seatDenied")).toHaveLength(1);
    core.message(a, send({ t: "warp", x: 100, y: 100 }), t0 + 8_200);
    expect(core.peer(1)).toMatchObject({ x: ARENA_FIELD.x1, y: ARENA_FIELD.y0 });
    core.message(a, send({ t: "snowball", x: ARENA_FIELD.x1, y: ARENA_FIELD.y0, tx: ARENA_FIELD.x1 - 60, ty: ARENA_FIELD.y0 + 10 }), t0 + 8_300);
    expect(evs(a).filter((e) => e.t === "snowball")).toHaveLength(0);
  });

  it("fighter MOVE never passes through snow walls (broken too) or ramparts — server slides/stops at the edge", async () => {
    const { core, a } = await coreMatch();
    const { w, h } = ARENA_FOOT_BOX;
    const inside = (x: number, y: number) => ARENA_BLOCK_BOXES.some((b) => x - w / 2 < b.x + b.w && x + w / 2 > b.x && y - h < b.y + b.h && y > b.y);
    const pos = () => core.peer(1)!;
    let t = 1_450 + ARENA_COUNTDOWN_MS + 100;
    for (let k = 1_500; k <= t; k += 50) core.tick(k);
    const walk = (x: number, y: number, ms = 2_000) => {
      core.message(a, mv(x, y), t);
      for (const end = t + ms; t <= end; t += 50) {
        core.tick(t);
        expect(inside(pos().x, pos().y)).toBe(false);
      }
      return pos();
    };
    // 빨강 둔덕(x 394~402) 바로 동쪽으로 → 둔덕 앞에서 멈춘다
    const r = ARENA_RAMPARTS[0];
    expect(walk(r.x + r.w + 20, pos().y).x).toBe(r.x - w / 2);
    // 둔덕 위로 돌아 나와 북서쪽 눈벽 아래에 선다 → 벽 바로 위 목표로 곧장 걸어도 벽 아래 가장자리에 멈춘다
    const wl = ARENA_WALLS[0];
    expect(walk(wl.x + wl.w / 2, wl.y + wl.h + 20)).toMatchObject({ x: wl.x + wl.w / 2, y: wl.y + wl.h + 20 });
    expect(walk(wl.x + wl.w / 2, wl.y - 12).y).toBe(wl.y + wl.h + h);
    // 무너뜨려도 (서버 벽 상태와 상관없이) 그대로 막힌다
    const m = (core.arenaHall as unknown as { m: { w: number[]; wr: number[] } }).m;
    m.w.fill(0);
    m.wr.fill(t + 600_000);
    expect(walk(wl.x + wl.w / 2, wl.y - 12).y).toBe(wl.y + wl.h + h);
  });

  it("throws through the channel use the server position; non-fighters are ignored", async () => {
    const { core, a, b, join } = await coreMatch();
    const c = join("c", { x: 200, y: 200 });
    for (let t = 1_500; t <= 1_450 + ARENA_COUNTDOWN_MS + 100; t += 50) core.tick(t);
    const t1 = 1_450 + ARENA_COUNTDOWN_MS + 200;
    core.message(c, send({ t: "arThrow", a: 0 }), t1);
    core.message(a, send({ t: "arThrow", a: 0 }), t1);
    const balls = evOf(b, "arBall");
    expect(balls).toEqual([{ t: "arBall", n: 1, sid: 1, x: ARENA_SPAWNS[0][0].x, y: ARENA_SPAWNS[0][0].y, a: 0, at: t1 }]);
    // 빨강 진지 앞 둔덕(오른쪽은 열려 있다) → 멀리 가서 떨어진다
    for (let t = t1 + 50; t <= t1 + ARENA_BALL_MAX_MS + 100; t += 50) core.tick(t);
    expect(evOf(b, "arHit").at(-1)).toMatchObject({ n: 1 });
  });

  it("spectator walking into the fence during a match gets warped out", async () => {
    const { core, join } = await coreMatch();
    const e = join("e", { x: 520, y: 815 });
    core.message(e, mv(520, 860), 1_500);
    for (let t = 1_550; t <= 2_500; t += 50) core.tick(t);
    expect(evOf(e, "arPos").length).toBeGreaterThanOrEqual(1);
    expect(inArenaFence(core.peer(3)!.x, core.peer(3)!.y)).toBe(false);
  });

  it("no match: walking into the gate is stopped at the edge (arPos), never inside", () => {
    const { core, join } = coreSetup();
    const e = join("e", { x: 524, y: 815 });
    // 화면이 막다가 몇 px 넘친 걸음: 서버는 밖에 멈춰 두기만 (arPos 없음 — 탈것에서 내리지 않게)
    core.message(e, mv(524, 825), 500);
    for (let t = 550; t <= 900; t += 50) core.tick(t);
    expect(inArenaFence(core.peer(1)!.x, core.peer(1)!.y)).toBe(false);
    expect(evOf(e, "arPos")).toHaveLength(0);
    core.message(e, mv(524, 840), 1_000);
    for (let t = 1_050; t <= 2_000; t += 50) core.tick(t);
    const p = core.peer(1)!;
    expect(inArenaFence(p.x, p.y)).toBe(false);
    expect(evOf(e, "arPos")).toHaveLength(1);
    expect(inArenaFence(evOf(e, "arPos")[0].x, evOf(e, "arPos")[0].y)).toBe(false);
  });

  it("spawning / warping inside the fence (old saved spot) lands at the exit", () => {
    const { core, join } = coreSetup();
    const e = join("e", { x: 600, y: 950 });
    expect(core.peer(1)).toMatchObject({ x: ARENA_EXIT.x, y: ARENA_EXIT.y });
    expect(evOf(e, "arPos")).toEqual([{ t: "arPos", ...exitSpot(0, 1) }]);
    core.message(e, send({ t: "warp", x: 450, y: 900 }), 5_000);
    expect(inArenaFence(core.peer(1)!.x, core.peer(1)!.y)).toBe(false);
    expect(evOf(e, "arPos")).toHaveLength(2);
  });

  it("going away / to another map / disconnecting drops you from the queue", () => {
    const s = coreSetup();
    const a = s.join("a");
    const b = s.join("b");
    (s.core as unknown as { peers: Map<number, { camp?: true }> }).peers.get(1)!.camp = true;
    s.core.message(a, send({ t: "arJoin", mode: "2v2" }), 1_000);
    expect(s.core.arenaHall!.queue).toHaveLength(1);
    s.core.message(a, send({ t: "away", on: true }), 1_100);
    expect(s.core.arenaHall!.queue).toHaveLength(0);
    s.core.message(a, send({ t: "away", on: false }), 1_400);
    s.core.message(a, send({ t: "arJoin", mode: "2v2" }), 1_500);
    expect(s.core.arenaHall!.queue).toHaveLength(1);
    s.core.message(a, send({ t: "map", m: "camp", x: 900, y: 600 }), 2_000);
    expect(s.core.arenaHall!.queue).toHaveLength(0);
    s.core.message(b, send({ t: "arJoin", mode: "2v2" }), 2_000);
    expect(s.core.arenaHall!.queue).toHaveLength(1);
    s.core.disconnect(b, 1006, 2_100);
    expect(s.core.arenaHall!.queue).toHaveLength(0);
  });

  it("12/4 a fighter can't take the bus / warp to another map during the match (mapped back to the village)", async () => {
    const { core, a } = await coreMatch();
    (core as unknown as { peers: Map<number, { camp?: true }> }).peers.get(1)!.camp = true;
    a.out.length = 0;
    core.message(a, send({ t: "map", m: "camp", x: 900, y: 600 }), 3_000);
    expect(evOf(a, "mapped").at(-1)!.m).toBe("village");
    expect(core.peer(1)).toMatchObject(ARENA_SPAWNS[0][0]);
  });

  it("rate limits arJoin/arLeave", () => {
    const s = coreSetup();
    const a = s.join("a");
    s.core.message(a, send({ t: "arJoin", mode: "2v2" }), 1_000);
    s.core.message(a, send({ t: "arLeave" }), 1_100);
    expect(s.core.arenaHall!.queue).toHaveLength(1);
    s.core.message(a, send({ t: "arLeave" }), 1_400);
    expect(s.core.arenaHall!.queue).toHaveLength(0);
  });

  it("host arenaStart/arenaResult hooks are used (result once)", async () => {
    const starts: ArenaStartBody[] = [];
    const results: ArenaResultBody[] = [];
    const s = coreSetup(false, {
      arenaStart: async (b) => {
        starts.push(b);
        return { ok: true };
      },
      arenaResult: async (b) => {
        results.push(b);
        return { ok: true, pay: { a: { p: 30, s: 0 }, b: { p: 10, s: 0 } } };
      },
    });
    const a = s.join("a");
    const b = s.join("b");
    s.core.message(a, send({ t: "arJoin", mode: "1v1" }), 1_000);
    s.core.message(b, send({ t: "arJoin", mode: "1v1" }), 1_000);
    const chk = evOf(a, "arCheck")[0];
    s.core.message(a, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    s.core.message(b, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    await flush();
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ ch: 7, teams: [["a"], ["b"]] });
    s.core.arenaHall!.voidMatch(2_000);
    await flush();
    expect(results).toHaveLength(1);
    expect(evOf(a, "arPaid")).toEqual([{ t: "arPaid", id: chk.id, pay: { p: 30, s: 0 } }]);
    expect(evOf(b, "me")).toHaveLength(1);
    for (let t = 2_050; t <= 2_000 + ARENA_END_SHOW_MS + 200; t += 50) s.core.tick(t);
    expect(evOf(a, "arState").at(-1)!.s).toBeNull();
    expect(s.core.tick(9_000)).toBe(false);
    expect(results).toHaveLength(1);
  });
  // 12/4 실서버 신고: 게시판 왼쪽 구경 벤치 bX에 앉자마자 일어선다 · [대결 신청]이 아무 반응 없다.
  // (원인은 배포 사이: v94 화면이 옛 실시간 서버 — bX가 예전 자리 354,990이고 arJoin을 모름 — 에 붙어 있던 몇 분. 코드는 같은 조건을 지키는지 고정한다)
  it("spectator benches bX/bP/bS: sitting is accepted and never swept/clamped (idle and during a match)", async () => {
    const seats = ["bX-0", "bX-1", "bP-0", "bP-1", "bS-0", "bS-1"].map((id) => seatById(id)!);
    for (const st of seats) expect(inArenaFence(st.x, st.y)).toBe(false);
    for (const during of [false, true]) {
      const m = during ? await coreMatch() : { ...coreSetup() };
      const watchers = seats.map((st, i) => {
        const c = m.join(`w${i}`, { x: st.x, y: st.y + 4 });
        c.out.length = 0;
        m.core.message(c, send({ t: "sit", seatId: st.id }), 2_000);
        return c;
      });
      for (let t = 2_050; t <= 6_000; t += 50) m.core.tick(t);
      watchers.forEach((c, i) => {
        expect(evOf(c, "seat")).toContainEqual({ t: "seat", seatId: seats[i].id, sid: expect.any(Number) });
        expect(evOf(c, "seatDenied")).toHaveLength(0);
        expect(evOf(c, "arPos")).toHaveLength(0);
      });
    }
  });

  it("idle: arJoin right in front of the board (where E opens it) queues you, from a fresh connection too", () => {
    const s = coreSetup();
    for (const [i, at] of [{ x: ARENA_BOARD.x, y: ARENA_BOARD.y + 4 }, { x: ARENA_BOARD.x - 40, y: ARENA_BOARD.y - 6 }, { x: ARENA_BOARD.x + 30, y: ARENA_BOARD.y + 6 }].entries()) {
      const c = s.join(`j${i}`, at);
      s.core.message(c, send({ t: "arJoin", mode: "1v1" }), 1_000 + i);
      expect(evOf(c, "arDeny")).toHaveLength(0);
      expect(evOf(c, "arPos")).toHaveLength(0);
      if (i === 0) expect(evOf(c, "arBoard").at(-1)).toMatchObject({ q: [{ name: "j0", mode: "1v1" }] });
    }
  });
});
