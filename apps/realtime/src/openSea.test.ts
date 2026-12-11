import {
  AVATAR_COLORS,
  DIR,
  OPEN_SEA_SCHOOL_N,
  STATE,
  YACHT_DEPART_T,
  YACHT_RETURN_T,
  decodeSchools,
  decodeSnapshot,
  encodeEvent,
  encodeMove,
  encodeYachtRel,
  inOpenSea,
  marinaBerth,
  openSeaStart,
  schoolAt,
  yachtGeom,
  type C2S,
  type Grant,
  type S2C,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";

// 12/10 요트 2차 먼바다: 먼바다 방(12/10 A안 — 채널마다 한 방, 바닷가와는 따로) · 어군(yGr — 배마다 따로) · 닻 내린 어장 유지 · 친구 위치 os · 주인 끊김 귀항
// 같은 바다(두 배가 만나기·부딪힘·어군 분리·시작 자리)는 sameSea.test.ts

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const B = 2;
const KEY_B = "bbbbbbbbbbbbbbbb";
const front = (b: number) => ({ ...marinaBerth(b)!.front });

function setup() {
  let core: ChannelCore<Conn>;
  const saved: { yachts?: unknown } = {};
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
    yachtsChanged: (snap) => void (saved.yachts = snap),
    yachtFriend: async () => ({ to: "b", name: "b님", ch: 1 }),
    yachtDeliver: async (_ch, to, msg) => core.yachtInviteDeliver(to, msg),
  };
  core = new ChannelCore<Conn>({ capacity: 20, graceMs: 20_000 }, host);
  const join = (id: string, spawn = front(B), now = 1000) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: `${id}님`, color: AVATAR_COLORS[0], channel: 1, spawn, look: [], body: "hood", sea: true, map: "sea", known: "sea" };
    core.join(c, t, now);
    return c;
  };
  return { core, join, saved };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const last = <T extends S2C["t"]>(c: Conn, t: T) => events(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t).at(-1);
const send = (m: C2S) => encodeEvent(m);
const move = (x: number, y: number, state: StateId = STATE.walk) => encodeMove({ x, y, state, dir: DIR.down, seq: 0 });
const yid = (v: string) => `y_${v}`.padEnd(12, "0").slice(0, 12);
const board = (v: string, b = B) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: yid(v), ch: 1, b, tier: 1, d: "modern", nm: "달물결호", exp: 9e9 }) });
const snapSids = (c: Conn) => c.out.filter((d): d is ArrayBuffer => typeof d !== "string").flatMap((d) => decodeSnapshot(d)!.entries.map((e) => e.sid));

/** 주인 a + 손님 b가 칸 B 배에, 구경꾼 c는 바닷가에 — [먼바다로] 출항해 운전 단계까지 */
async function openSea() {
  const s = setup();
  const a = s.join("a", front(B));
  s.core.message(a, board("a"), 1500);
  await flush();
  const b = s.join("b", front(B));
  s.core.message(a, send({ t: "yInv", k: KEY_B }), 2000);
  await flush();
  await flush();
  s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2500);
  const c = s.join("c", { x: 900, y: 600 }, 2600);
  s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3000);
  const t = 3000 + YACHT_DEPART_T.short.end * 1000 + 10;
  s.core.tick(t);
  return { s, a, b, c, t };
}

const deckOf = (s: ReturnType<typeof setup>) => s.core.yachtDecks.byYacht(yid("a"))!;

describe("12/10 먼바다 방", () => {
  it("[먼바다로] 출항이 끝나면 배는 먼바다 시작 자리 · 탄 사람에게만 어군(yGr) 6개", async () => {
    const { s, a, b, c } = await openSea();
    const sl = last(b, "yachts")!.b[0].sl!;
    expect(sl).toMatchObject({ m: "open", ph: "sail" });
    expect({ x: sl.x, y: sl.y }).toEqual({ x: openSeaStart(B).x, y: openSeaStart(B).y });
    expect(inOpenSea(sl.x, sl.y)).toBe(true);
    for (const who of [a, b]) {
      const g = decodeSchools(last(who, "yGr")!.g)!;
      expect(g).toHaveLength(OPEN_SEA_SCHOOL_N);
      expect(g.every((x) => inOpenSea(x.x, x.y))).toBe(true);
    }
    // 바닷가 구경꾼은 어군을 받지 않는다
    expect(last(c, "yGr")).toBeUndefined();
    expect(deckOf(s).sail!.os!.g).toHaveLength(OPEN_SEA_SCHOOL_N);
  });

  it("탄 사람끼리만 움직임을 받는다 (바닷가 사람에게는 가지 않고, 바닷가 움직임도 먼바다에 오지 않는다)", async () => {
    const { s, a, b, c, t } = await openSea();
    for (const x of [a, b, c]) x.out.length = 0;
    // 손님이 갑판을 걷는다 (배 기준 좌표)
    const g = yachtGeom("modern", 1)!;
    s.core.message(b, move(encodeYachtRel(g.board.x + 6), encodeYachtRel(g.board.y)), t + 100);
    s.core.tick(t + 200);
    const bSid = s.core.roster().find((r) => r.visitorId === "b")!.sid;
    expect(snapSids(a)).toContain(bSid);
    expect(snapSids(c)).not.toContain(bSid);
    // 바닷가 사람이 걷는다 → 먼바다 배에는 안 간다
    for (const x of [a, b, c]) x.out.length = 0;
    s.core.message(c, move(910, 600), t + 300);
    s.core.tick(t + 400);
    const cSid = s.core.roster().find((r) => r.visitorId === "c")!.sid;
    expect(snapSids(a)).not.toContain(cSid);
    expect(snapSids(b)).not.toContain(cSid);
  });

  it("닻을 내린 어장은 닻을 올릴 때까지 그 자리 · 닻 안 내린 어장만 흘러간다 · 친구 위치 os", async () => {
    const { s, a, t } = await openSea();
    const deck = deckOf(s);
    const sail = deck.sail!;
    const target = sail.os!.g[0];
    const at = schoolAt(target, t);
    // 배를 그 어장 한가운데로 (시험: 자리를 바로 놓는다)
    sail.pose = { x: at.x, y: at.y + 8, f: 1 };
    s.core.message(a, send({ t: "yAnc", on: true }), t + 50);
    s.core.tick(t + 60);
    const held = decodeSchools(last(a, "yGr")!.g)!.find((x) => x.k === target.k)!;
    expect(held.held).toBe(true);
    const w = s.core.roster().find((r) => r.visitorId === "a")!.yacht!;
    expect(w).toMatchObject({ anc: true, os: target.big ? 2 : 1 });
    // 몇 시간이 지나도 그 자리 (자동 낚시를 켜 두고 자리를 비워도)
    const later = t + 3 * 3_600_000;
    expect(schoolAt(sail.os!.g.find((x) => x.k === target.k)!, later)).toEqual({ x: held.x, y: held.y });
    // 다른 어장은 흘러간다
    const other = sail.os!.g.find((x) => x.k !== target.k)!;
    const o0 = schoolAt(other, t);
    const o1 = schoolAt(other, t + 60_000);
    expect(Math.hypot(o1.x - o0.x, o1.y - o0.y)).toBeGreaterThan(60);
    // 닻을 올리면 다시 흘러간다 · os 0
    s.core.message(a, send({ t: "yAnc", on: false }), later);
    s.core.tick(later + 10);
    expect(decodeSchools(last(a, "yGr")!.g)!.find((x) => x.k === target.k)!.held).toBe(false);
    expect(s.core.roster().find((r) => r.visitorId === "a")!.yacht).toMatchObject({ os: 0 });
    expect(s.core.roster().find((r) => r.visitorId === "a")!.yacht!.anc).toBeUndefined();
  });

  it("어장 밖에서 닻을 내리면 os 0 (바닷가 일반 낚시) · 연안 항해는 os 없음", async () => {
    const { s, a, t } = await openSea();
    const sail = deckOf(s).sail!;
    // 어군에서 먼 빈 바다로
    sail.pose = { x: openSeaStart(B).x, y: openSeaStart(B).y, f: 1 };
    for (const x of sail.os!.g) x.x = sail.pose.x + 900;
    s.core.message(a, send({ t: "yAnc", on: true }), t + 50);
    expect(s.core.roster().find((r) => r.visitorId === "a")!.yacht).toMatchObject({ anc: true, os: 0 });
  });

  it("먼바다에서는 먼바다 안에서만 몬다 (바닷가 금지 구역 대신 먼바다 끝·섬) · 멀어진 어군은 새로", async () => {
    const { s, a, t } = await openSea();
    const p0 = openSeaStart(B);
    s.core.message(a, send({ t: "yDrv", x: p0.x + 40, y: p0.y, f: 1 }), t + 500);
    expect(last(a, "yFix")).toBeUndefined();
    expect(deckOf(s).sail!.pose.x).toBeCloseTo(p0.x + 40, 0);
    // 어군이 모두 멀어지게 배를 멀리 (시험: 자리를 바로) → 다음 운전에서 새 어군
    const sail = deckOf(s).sail!;
    const before = sail.os!.g.map((x) => x.k);
    // (12/10 꾸미기 섬이 늘어 옛 자리 p0 + (2900, −1500)은 섬에 걸린다 — 빈 바다로)
    sail.pose = { x: p0.x + 2900, y: p0.y + 1400, f: 1 };
    s.core.message(a, send({ t: "yDrv", x: p0.x + 2930, y: p0.y + 1400, f: 1 }), t + 2000);
    const after = sail.os!.g.map((x) => x.k);
    expect(after.some((k) => !before.includes(k))).toBe(true);
    expect(after).toHaveLength(OPEN_SEA_SCHOOL_N);
  });

  it("귀항: 물보라가 덮이면 배는 바닷가로 (그 뒤 탄 사람 움직임은 다시 바닷가 모두에게)", async () => {
    const { s, a, b, c, t } = await openSea();
    s.core.message(a, send({ t: "yRet", s: 1 }), t + 100);
    const done = t + 100 + YACHT_RETURN_T.short.end * 1000 + 10;
    s.core.tick(done);
    // 12/10 선장 [귀항]으로 정박 → 모두 부잔교로 (배는 닫힌다)
    expect(last(b, "yachts")!.b).toEqual([]);
    expect(last(b, "yOut")).toMatchObject({ why: "home", ...front(B) });
    c.out.length = 0;
    const bSid = s.core.roster().find((r) => r.visitorId === "b")!.sid;
    const d = s.core.roster().find((r) => r.visitorId === "b")!;
    s.core.message(b, move(d.x + 2, d.y), done + 100);
    s.core.tick(done + 200);
    expect(snapSids(c)).toContain(bSid);
  });

  it("주인이 먼바다에서 끊기면 (유예 뒤) 배는 칸으로, 손님은 부잔교로 — 까닭 captain", async () => {
    const { s, a, b, t } = await openSea();
    s.core.disconnect(a, 1006, t + 100);
    s.core.expire(t + 100 + 25_000);
    expect(last(b, "yOut")).toMatchObject({ why: "captain", ...front(B) });
    expect(last(b, "yachts")!.b).toEqual([]);
  });

  it("DO가 잠들었다 깨도 먼바다 어군·닻 내린 어장을 되살린다", async () => {
    const { s, a, t } = await openSea();
    const sail = deckOf(s).sail!;
    const target = sail.os!.g[1];
    const at = schoolAt(target, t);
    sail.pose = { x: at.x, y: at.y + 8, f: 1 };
    s.core.message(a, send({ t: "yAnc", on: true }), t + 50);
    s.core.tick(t + 60);
    const s2 = setup();
    s2.core.restoreYachts(s.saved.yachts);
    const r = s2.core.yachtDecks.byYacht(yid("a"))!.sail!;
    expect(r.os!.g.find((x) => x.k === target.k)!.held).toBe(true);
    expect(r.os!.g).toHaveLength(OPEN_SEA_SCHOOL_N);
  });
});
