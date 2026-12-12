import {
  AVATAR_COLORS,
  CAMP_RAFTS,
  DIR,
  RAFT_EJECT_GRACE_MS,
  RAFT_RENEW_WINDOW_MS,
  RAFT_TICKET_MS,
  SEA_FARM_SPOTS,
  STATE,
  campRaftSpots,
  encodeEvent,
  encodeMove,
  SEA_FARM_LANDING,
  SEA_FARM_PADS,
  seaFarmExit,
  seaFarmPenAt,
  seaFarmSpot,
  signGrant,
  verifyGrant,
  type C2S,
  type Grant,
  type S2C,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";
import { RaftBoard } from "./rafts";

// 12/9 바닷가 달물결 양식장 입장권: 캠핑장 좌대와 같은 규칙, 표는 따로 (입장권 없이 좌대 발판에 못 올라간다)

type Conn = { id: string; out: (string | ArrayBuffer)[] };
type Map_ = "sea" | "camp" | "village";

function setup(verify?: (token: string) => Promise<Grant | null>, claimNonce?: ChannelHost<Conn>["claimNonce"]) {
  const saved: { rafts?: unknown; farms?: unknown } = {};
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
    verifyGrant: verify ?? (async (token) => JSON.parse(token) as Grant),
    claimNonce: claimNonce ?? (() => true),
    channelNo: () => 1,
    raftsChanged: (snap) => void (saved.rafts = snap),
    farmsChanged: (snap) => void (saved.farms = snap),
  };
  const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000 }, host);
  type O = { ff?: boolean; rf?: boolean; map?: Map_; spawn?: { x: number; y: number }; farm?: { n: number; u: number }; raft?: { n: number; u: number }; now?: number };
  const join = (id: string, o: O = {}) => {
    const c: Conn = { id, out: [] };
    const map = o.map ?? "sea";
    const t: JoinTicket = {
      visitorId: id,
      name: `${id}님`,
      color: AVATAR_COLORS[0],
      channel: 1,
      spawn: o.spawn,
      look: [],
      body: "hood",
      camp: true,
      sea: true,
      ...(map !== "village" ? { map, known: map } : {}),
      ...(o.ff !== false ? { farms: true as const } : {}),
      ...(o.rf !== false ? { rafts: true as const } : {}),
      ...(o.farm ? { farm: o.farm } : {}),
      ...(o.raft ? { raft: o.raft } : {}),
    };
    core.join(c, t, o.now ?? 1000);
    return c;
  };
  return { core, join, saved };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const outs = (c: Conn) => events(c).filter((e): e is Extract<S2C, { t: "farmOut" }> => e.t === "farmOut");
const raftOuts = (c: Conn) => events(c).filter((e) => e.t === "raftOut");
const boards = (c: Conn) => events(c).filter((e): e is Extract<S2C, { t: "farms" }> => e.t === "farms");
const raftBoards = (c: Conn) => events(c).filter((e): e is Extract<S2C, { t: "rafts" }> => e.t === "rafts");
const send = (m: C2S) => encodeEvent(m);
const move = (x: number, y: number, state: StateId = STATE.walk) => encodeMove({ x, y, state, dir: DIR.down, seq: 0 });
const farmGrant = (v: string, n: number, until: number, nonce: string, ch = 1) => send({ t: "farm", grant: JSON.stringify({ kind: "farm", visitorId: v, ch, n, until, exp: 9e9, nonce }) });
const raftGrant = (v: string, n: number, until: number) => send({ t: "raft", grant: JSON.stringify({ kind: "raft", visitorId: v, ch: 1, n, until, exp: 9e9 }) });
/** n번 좌대 판 가운데 (12/12 둥근 양식장 — 안쪽 좌대 판) */
const deck = (n: number) => {
  const p = SEA_FARM_PADS.find((q) => q.n === n)!;
  return { x: Math.round(p.pc.x), y: Math.round(p.pc.y) };
};
/** n번 좌대 목 게이트 바깥 둘레 통로 (내릴 자리) */
const walk = (n: number) => ({ x: seaFarmExit(n).x, y: seaFarmExit(n).y });
const spotOf = (n: number) => SEA_FARM_SPOTS.find((s) => s.id === seaFarmSpot(n))!;

describe("12/9 양식장 입장권 (실시간 서버)", () => {
  it("좌표 확인: 발판 가운데는 그 번호, 내릴 자리는 발판 밖", () => {
    for (let n = 1; n <= 6; n++) {
      expect(seaFarmPenAt(deck(n).x, deck(n).y)).toBe(n);
      expect(seaFarmPenAt(walk(n).x, walk(n).y)).toBeNull();
    }
  });
  it("입장권 없이 발판으로 가면 북쪽 판으로 내려보낸다 (헤엄 없이 서 있기)", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: walk(2) });
    core.message(a, move(deck(2).x, deck(2).y), 2000);
    const o = outs(a);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ t: "farmOut", n: 2, why: "ticket", ...walk(2) });
    const p = core.peer(1)!;
    expect({ x: p.x, y: p.y }).toEqual(walk(2));
    expect(p.state).toBe(STATE.idle);
    expect(raftOuts(a)).toHaveLength(0);
  });
  it("막기가 꺼진 토큰(옛 웹)은 막지 않는다 · 부잔교는 늘 그대로", () => {
    const { core, join } = setup();
    const a = join("a", { ff: false, spawn: walk(2) });
    core.message(a, move(deck(2).x, deck(2).y), 2000);
    expect(outs(a)).toHaveLength(0);
    const b = join("b", { spawn: walk(3) });
    core.message(b, move(walk(3).x + 10, walk(3).y), 2000);
    expect(outs(b)).toHaveLength(0);
  });
  it("증서를 받으면 그 발판에 서고 앉는다 · 남의(안 산) 발판 자리는 못 앉는다 · 다른 채널 증서는 버린다", async () => {
    const { core, join, saved } = setup();
    const a = join("a", { spawn: walk(2) });
    const b = join("b", { spawn: walk(3) });
    const u = Date.now() + 7_200_000;
    core.message(a, farmGrant("a", 2, u, "n1"), 1500);
    await flush();
    expect(boards(b).at(-1)?.b).toEqual([{ n: 2, name: "a님", u }]);
    expect(saved.farms).toEqual([[2, { v: "a", name: "a님", u }]]);
    expect(saved.rafts).toBeUndefined();
    core.message(a, move(deck(2).x, deck(2).y), 2000);
    expect(outs(a)).toHaveLength(0);
    const s2 = spotOf(2);
    core.message(a, move(s2.x, s2.y), 2100);
    core.message(a, send({ t: "sit", seatId: s2.id }), 2200);
    expect(events(a).some((e) => e.t === "seat" && e.seatId === s2.id && e.sid === 1)).toBe(true);
    expect(core.peer(1)!.seatId).toBe(s2.id);
    // b는 둘레 통로(3번 목 게이트 앞)에서 3번 좌대 의자를 요청해도 seatDenied (12/12 둥근 양식장 — 통로에서는 의자가 멀다)
    const s3 = spotOf(3);
    b.out.length = 0;
    core.message(b, send({ t: "sit", seatId: s3.id }), 2300);
    expect(events(b).some((e) => e.t === "seatDenied" && e.seatId === s3.id)).toBe(true);
    expect(core.peer(2)!.seatId).toBeNull();
    core.message(b, farmGrant("b", 3, Date.now() + 9_000_000, "n2", 2), 3500);
    await flush();
    expect(boards(b).filter((e) => e.b.some((x) => x.n === 3))).toHaveLength(0);
  });
  it("막기가 꺼진 연결은 발판 자리에 앉는다 (옛 웹 — 좌대와 같다)", () => {
    const { core, join } = setup();
    const a = join("a", { ff: false, spawn: deck(4) });
    const s = spotOf(4);
    core.message(a, send({ t: "sit", seatId: s.id }), 2000);
    expect(core.peer(1)!.seatId).toBe(s.id);
  });
  it("팔리면 그 발판에 있던 다른 사람(막기 꺼진 옛 연결)은 내려간다", async () => {
    const { core, join } = setup();
    const old = join("old", { ff: false, spawn: deck(3) });
    const a = join("a", { spawn: walk(1) });
    core.message(a, farmGrant("a", 3, Date.now() + 9_000_000, "s1"), 2000);
    await flush();
    expect(outs(old)[0]).toMatchObject({ n: 3, why: "sold", ...walk(3) });
    expect(outs(a)).toHaveLength(0);
  });
  it("끝나면 주인을 자리에서 일으켜 내려보내고 표에서 지운다 (end)", () => {
    const { core, join, saved } = setup();
    const until = 1000 + 60_000;
    const a = join("a", { spawn: walk(5), farm: { n: 5, u: until } });
    const b = join("b", { spawn: walk(1) });
    expect(boards(a)[0].b).toEqual([{ n: 5, name: "a님", u: until }]);
    const s = spotOf(5);
    core.message(a, move(s.x, s.y), 2000);
    core.message(a, send({ t: "sit", seatId: s.id }), 2100);
    expect(core.peer(1)!.seatId).toBe(s.id);
    expect(core.farmDue()).toBe(until + RAFT_EJECT_GRACE_MS);
    expect(core.raftDue()).toBeNull();
    core.farmCheck(until + 1000); // 여유 안: 아직
    core.raftCheck(until + RAFT_EJECT_GRACE_MS); // 좌대 표는 상관없다
    expect(outs(a)).toHaveLength(0);
    core.farmCheck(until + RAFT_EJECT_GRACE_MS);
    expect(outs(a)[0]).toMatchObject({ n: 5, why: "end", ...walk(5) });
    expect(core.peer(1)!.seatId).toBeNull();
    expect(core.peer(1)!.state).toBe(STATE.idle);
    expect(boards(b).at(-1)?.b).toEqual([]);
    expect(saved.farms).toEqual([]);
    expect(core.farmDue()).toBeNull();
  });
  it("끝날 때 발판에 없으면 내려보내지 않고 표만 지운다", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: walk(1), farm: { n: 1, u: 61_000 } });
    core.farmCheck(61_000 + RAFT_EJECT_GRACE_MS);
    expect(outs(a)).toHaveLength(0);
    expect(boards(a).at(-1)?.b).toEqual([]);
  });
  it("양식장 표는 바닷가 사람에게만, 좌대 표는 캠핑장 사람에게만", async () => {
    const { core, join } = setup();
    const s = join("s", { spawn: walk(1) });
    const c = join("c", { map: "camp", spawn: { x: 1100, y: 284 } });
    const v = join("v", { map: "village", spawn: { x: 400, y: 400 } });
    // 들어올 때: 바닷가는 farms만, 캠핑장은 rafts만
    expect(boards(s)).toHaveLength(1);
    expect(raftBoards(s)).toHaveLength(0);
    expect(boards(c)).toHaveLength(0);
    expect(raftBoards(c)).toHaveLength(1);
    expect(boards(v)).toHaveLength(0);
    for (const x of [s, c, v]) x.out.length = 0;
    core.message(s, farmGrant("s", 6, Date.now() + 9_000_000, "b1"), 2000);
    await flush();
    expect(boards(s)).toHaveLength(1);
    expect(boards(c)).toHaveLength(0);
    expect(boards(v)).toHaveLength(0);
    core.message(c, raftGrant("c", 2, Date.now() + 9_000_000), 2000);
    await flush();
    expect(raftBoards(c)).toHaveLength(1);
    expect(raftBoards(s)).toHaveLength(0);
  });
  it("맵을 옮겨 바닷가에 오면 양식장 표를 받는다 · 도착 자리가 남의 발판이면 내려보낸다", () => {
    const { core, join } = setup();
    join("o", { spawn: walk(1), farm: { n: 2, u: 9_000_000 } });
    const c = join("c", { map: "camp", spawn: { x: 1100, y: 284 } });
    c.out.length = 0;
    core.message(c, send({ t: "map", m: "sea", x: deck(2).x, y: deck(2).y }), 5000);
    expect(events(c).some((e) => e.t === "mapped" && e.m === "sea")).toBe(true);
    expect(boards(c).at(-1)?.b).toEqual([{ n: 2, name: "o님", u: 9_000_000 }]);
    expect(outs(c)[0]).toMatchObject({ n: 2, why: "ticket" });
  });
  it("입장 토큰의 양식장 입장권으로 표를 채운다 · 입장 자리가 남의 발판이면 내려보낸다", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: walk(1), farm: { n: 1, u: 9_000_000 } });
    expect(boards(a)[0].b).toEqual([{ n: 1, name: "a님", u: 9_000_000 }]);
    const b = join("b", { spawn: deck(1) });
    expect(outs(b)[0]).toMatchObject({ n: 1, why: "ticket" });
    const c = join("a2", { spawn: deck(4), farm: { n: 4, u: 9_000_000 } });
    expect(outs(c)).toHaveLength(0);
    expect(core.peer(3)).toBeTruthy();
  });
  it("증서는 한 번만 (nonce · 좌대 증서와 키가 겹치지 않는다) · 진짜 서명 검증", async () => {
    const secret = "s".repeat(32);
    const used = new Set<string>();
    const { core, join } = setup(
      (token) => verifyGrant(secret, token),
      (k) => (used.has(k) ? false : (used.add(k), true)),
    );
    const a = join("a", { spawn: walk(2) });
    const now = Date.now();
    const exp = Math.floor(now / 1000) + 60;
    const settle = async (u: number) => {
      for (let i = 0; i < 30 && core.farmDue() !== u + RAFT_EJECT_GRACE_MS; i++) await flush();
    };
    const u1 = now + RAFT_RENEW_WINDOW_MS;
    const g1 = await signGrant(secret, { kind: "farm", visitorId: "a", ch: 1, n: 2, until: u1, exp, nonce: "same" });
    core.message(a, send({ t: "farm", grant: g1 }), 2000);
    await settle(u1);
    expect(core.farmDue()).toBe(u1 + RAFT_EJECT_GRACE_MS);
    expect(used.has("f:same")).toBe(true);
    // 같은 nonce의 좌대 증서는 r: 키라 따로 (양식장 표에는 안 들어간다)
    const r1 = await signGrant(secret, { kind: "raft", visitorId: "a", ch: 1, n: 2, until: u1, exp, nonce: "same" });
    core.message(a, send({ t: "raft", grant: r1 }), 3500);
    for (let i = 0; i < 30 && core.raftDue() === null; i++) await flush();
    expect(used.has("r:same")).toBe(true);
    expect(core.raftDue()).toBe(u1 + RAFT_EJECT_GRACE_MS);
    // 연장 (새 nonce) 뒤 옛 증서를 다시 보내도 되돌아가지 않는다
    const u2 = u1 + RAFT_TICKET_MS;
    const g2 = await signGrant(secret, { kind: "farm", visitorId: "a", ch: 1, n: 2, until: u2, exp, nonce: "renew" });
    core.message(a, send({ t: "farm", grant: g2 }), 5000);
    await settle(u2);
    expect(core.farmDue()).toBe(u2 + RAFT_EJECT_GRACE_MS);
    core.message(a, send({ t: "farm", grant: g1 }), 6500);
    for (let i = 0; i < 10; i++) await flush();
    expect(core.farmDue()).toBe(u2 + RAFT_EJECT_GRACE_MS);
    // 양식장 메시지로 좌대 증서를 보내면 버린다 (종류가 다르다)
    const r2 = await signGrant(secret, { kind: "raft", visitorId: "a", ch: 1, n: 5, until: u2, exp, nonce: "x" });
    core.message(a, send({ t: "farm", grant: r2 }), 8000);
    for (let i = 0; i < 10; i++) await flush();
    expect(used.has("r:x")).toBe(false);
    expect(core.farmDue()).toBe(u2 + RAFT_EJECT_GRACE_MS);
  });
  it("양식장 증서는 연결당 1초 간격 (좌대 증서 간격과 따로)", async () => {
    const { core, join } = setup();
    const a = join("a", { spawn: walk(2) });
    core.message(a, raftGrant("a", 1, Date.now() + 9_000_000), 2000);
    core.message(a, farmGrant("a", 2, Date.now() + 9_000_000, "g1"), 2100);
    core.message(a, farmGrant("a", 3, Date.now() + 9_000_000, "g2"), 2500);
    await flush();
    expect(boards(a).at(-1)?.b.map((e) => e.n)).toEqual([2]);
  });
  it("좌대 입장권으로 양식장 발판에 못 오르고, 양식장 입장권으로 좌대 마루에 못 오른다", () => {
    const { core, join } = setup();
    const R = (n: number) => CAMP_RAFTS.find((r) => r.n === n)!;
    // 바닷가: 좌대 2번 입장권만 → 양식장 2번 발판은 막힌다
    const a = join("a", { spawn: walk(2), raft: { n: 2, u: 9_000_000 } });
    core.message(a, move(deck(2).x, deck(2).y), 2000);
    expect(outs(a)[0]).toMatchObject({ n: 2, why: "ticket" });
    // 캠핑장: 양식장 2번 입장권만 → 좌대 2번 마루는 막힌다, 좌대 자리도 못 앉는다
    const c = join("c", { map: "camp", spawn: { x: R(2).x - 26, y: 284 }, farm: { n: 2, u: 9_000_000 } });
    core.message(c, move(R(2).x, R(2).y - 20), 2000);
    expect(raftOuts(c)[0]).toMatchObject({ n: 2, why: "ticket" });
    expect(outs(c)).toHaveLength(0);
    const [s] = campRaftSpots(2);
    core.message(c, send({ t: "sit", seatId: s }), 2200);
    expect(core.peer(2)!.seatId).toBeNull();
  });
  it("다시 붙으면 새 토큰 값으로 (양식장 막기·이름)", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: walk(1), farm: { n: 1, u: 9_000_000 } });
    core.disconnect(a, 1006, 1500);
    const a2: Conn = { id: "a2", out: [] };
    core.join(a2, { visitorId: "a", name: "새이름", color: AVATAR_COLORS[0], channel: 1, look: [], body: "hood", sea: true, map: "sea", known: "sea", farms: true }, 2000);
    expect(boards(a2).at(-1)?.b).toEqual([{ n: 1, name: "새이름", u: 9_000_000 }]);
    expect(core.peer(1)!.ff).toBe(true);
  });
  it("방(cfg.room)에서는 아무것도 하지 않는다", async () => {
    const saved: { farms?: unknown } = {};
    const out: (string | ArrayBuffer)[] = [];
    const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000, room: true }, {
      send: (_c, d) => void out.push(d),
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
      farmsChanged: (snap) => void (saved.farms = snap),
    });
    const c: Conn = { id: "a", out };
    core.join(c, { visitorId: "a", name: "a", color: AVATAR_COLORS[0], channel: 0, room: "house:x", look: [], body: "hood", farms: true, farm: { n: 1, u: 9_000_000 } }, 1000);
    expect(core.peer(1)).toBeTruthy();
    core.message(c, farmGrant("a", 2, Date.now() + 9_000_000, "r1", 0), 2000);
    await flush();
    expect(saved.farms).toBeUndefined();
    expect(core.farmDue()).toBeNull();
  });
});

describe("양식장 주인 표 저장·복원 (RaftBoard 따로)", () => {
  it("restoreFarms로 깨어나면 표와 다음 깰 시각이 돌아오고 좌대 표와 섞이지 않는다", () => {
    const b = new RaftBoard();
    b.set("v", "달", 3, 5_000_000);
    const { core, join } = setup();
    core.restoreFarms(b.snapshot());
    expect(core.farmDue()).toBe(5_000_000 + RAFT_EJECT_GRACE_MS);
    expect(core.raftDue()).toBeNull();
    const a = join("a", { spawn: walk(1) });
    expect(boards(a)[0].b).toEqual([{ n: 3, name: "달", u: 5_000_000 }]);
  });
});

// 12/9 양식장 이사 (남쪽으로 184 — 자리 id가 좌표 "f_x_y"에서 칸 번호 "f_farmN"으로): 배포 전 세션이 배포 뒤에도 이어진다
describe("양식장 이사 — 예전 자리 id 세션이 배포 뒤에도 이어짐", () => {
  const OLD = ["f_1453_749", "f_1541_749", "f_1629_749", "f_1453_803", "f_1541_803", "f_1629_803"];
  it("배포 전 스냅샷(옛 자리 id·옛 의자 좌표)으로 깨어나면 새 자리 id·새 의자에 앉은 채로, 다시 붙어도 입장권으로 그대로 (내려보내지 않음)", () => {
    const u = 9_000_000;
    const b = new RaftBoard();
    b.set("a", "a님", 2, u);
    // 배포 전 실서버가 저장한 사람: 2번 옛 좌대 낚시 자리(좌표 id)에 앉아 낚시 자세
    const { core: before, join: join0 } = setup();
    join0("a", { spawn: walk(2) });
    const rec = { ...(before.peer(1) as object), x: 1541, y: 749, state: STATE.sitGround, seatId: OLD[1], map: "sea", sea: true, ff: true } as unknown as Parameters<ChannelCore<Conn>["restore"]>[3] extends Iterable<infer R> ? R : never;
    const { core, join } = setup();
    core.restoreFarms(b.snapshot());
    expect(core.restore([], [], 1000, [rec], 60_000)).toBe(1);
    const s2 = spotOf(2);
    expect(s2.id).toBe("f_farm2");
    expect(core.peer(1)).toMatchObject({ seatId: s2.id, x: s2.x, y: s2.y });
    // 새 화면으로 다시 붙음 (입장 토큰에 2번 입장권) → 자리 그대로, 낚시 자리 자세(sitGround) MOVE도 그대로, farmOut 없음
    const a = join("a", { spawn: { x: s2.x, y: s2.y }, farm: { n: 2, u }, now: 2000 });
    expect(core.peer(1)!.seatId).toBe(s2.id);
    core.message(a, move(s2.x, s2.y, STATE.sitGround), 3000);
    expect(core.peer(1)!.seatId).toBe(s2.id);
    expect(outs(a)).toHaveLength(0);
    expect(boards(a).at(-1)?.b).toEqual([{ n: 2, name: "a님", u }]);
  });
  it("옛 양식장 판(12/10~12/12 사각 판) 가두리 물이 된 자리에 서 있던 사람은 입구 마루로 · 새 양식장 몸 안에서 헤엄치던 사람은 둘레 밖 물로 · 다른 물은 그대로", () => {
    const { core: before, join: join0 } = setup();
    join0("a", { spawn: walk(1) });
    join0("b", { spawn: walk(1) });
    join0("c", { spawn: walk(1) });
    // 옛 사각 판 가운데 판 (1356 + 150, 874 + 113) — 이제 둥근 가두리 물
    const onOld = { ...(before.peer(1) as object), x: 1506, y: 987, state: STATE.idle, seatId: null, map: "sea", sea: true };
    const swimIn = { ...(before.peer(2) as object), x: 1480, y: 1050, state: STATE.swim, seatId: null, map: "sea", sea: true };
    const swimOut = { ...(before.peer(3) as object), x: 1150, y: 1000, state: STATE.swim, seatId: null, map: "sea", sea: true };
    const { core } = setup();
    core.restore([], [], 1000, [onOld, swimIn, swimOut] as never, 60_000);
    expect(core.peer(1)).toMatchObject({ x: SEA_FARM_LANDING.x, y: SEA_FARM_LANDING.y });
    const p2 = core.peer(2)!;
    expect(Math.hypot(p2.x - 1480, p2.y - 1108)).toBeGreaterThan(222);
    expect(core.peer(3)).toMatchObject({ x: 1150, y: 1000 });
  });
});
