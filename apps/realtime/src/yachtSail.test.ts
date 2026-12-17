import {
  AVATAR_COLORS,
  DIR,
  STATE,
  YACHT_DEPART_T,
  YACHT_HOP_T,
  YACHT_IDLE_FREE_MS,
  YACHT_BACK_WARN_MS,
  YACHT_SAIL_LIMIT_MS,
  YACHT_STAY_ADD_MS,
  yachtBackSoon,
  parseConnWire,
  type ConnActExtra,
  decodeSnapshot,
  decodeYachtRel,
  encodeEvent,
  encodeMove,
  encodeYachtRel,
  marinaBerth,
  onYachtDeck,
  yachtCoastStart,
  yachtDock,
  yachtDockPose,
  yachtQuickStart,
  openSeaStart,
  yachtQuickDepartDur,
  yachtQuickRoute,
  YACHT_NAV_STUCK_MS,
  yachtBoatsTouch,
  yachtHomeEntry,
  yachtCoastOk,
  yachtDockAt,
  yachtGeom,
  yachtSeatSpots,
  yachtToArt,
  type C2S,
  type Grant,
  type S2C,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";
import { YachtDecks } from "./yachts";

// 12/10 요트 2차 운전 핵심: 출항(12/10 안내 없이 바로 → 연안 운전) · 배 기준 좌표 · 금지 구역 · 닻·낚시 · 귀항 · 내리기 막기 · 갇힘 방지 5분 · 주인 끊김 귀항

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const B = 4; // 손가락 B 동쪽 첫 칸 (탁 트인 앞바다 — 12/10 6칸 번호)
const KEY_B = "bbbbbbbbbbbbbbbb";
const front = (b: number) => ({ ...marinaBerth(b)!.front });
/** 12/10 연안 빠른 출항이 끝나는 자리 (칸 10은 바로 앞이 앞바다 — 뱃머리 쪽으로 미끄러져 나간다) */
const homeOf = (b: number) => yachtDockPose(yachtDock(b, "modern", 1)!);
const quickStart = (b: number) => yachtQuickStart(homeOf(b), b);

function setup() {
  const saved: { yachts?: unknown; acts: [string, ConnActExtra][] } = { acts: [] };
  let core: ChannelCore<Conn>;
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
    actLogged: (v, x) => void saved.acts.push([v, x]),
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
/** 12/10 귀항 자동 항해: 50ms 틱을 칸에 닿을 때까지 (닿은 시각 · 틱마다 배 자리 — 칸에 닿기 전까지) */
function sailHome(core: ChannelCore<Conn>, id: string, t0: number, maxMs = 180_000): { at: number; track: { t: number; x: number; y: number; o?: number; f: number }[] } {
  const track: { t: number; x: number; y: number; o?: number; f: number }[] = [];
  for (let t = t0 + 50; t <= t0 + maxMs; t += 50) {
    core.tick(t);
    const s = core.yachtDecks.byYacht(id)?.sail;
    if (!s) return { at: t, track };
    track.push({ t, x: s.pose.x, y: s.pose.y, f: s.pose.f, ...(s.pose.o ? { o: s.pose.o } : {}) });
  }
  return { at: -1, track };
}
const sl0 = (c: Conn) => last(c, "yachts")!.b.find((e) => e.id === yid("a"))!.sl!;
/** 시험용: 운전 중인 배를 그 자리로 옮겨 둔다 (주인이 몰고 온 셈) */
const placeBoat = (core: ChannelCore<Conn>, id: string, x: number, y: number, f: 1 | -1 = 1) => {
  const s = core.yachtDecks.byYacht(id)!.sail!;
  s.pose = { x, y, f };
};
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const last = <T extends S2C["t"]>(c: Conn, t: T) => events(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t).at(-1);
const send = (m: C2S) => encodeEvent(m);
const move = (x: number, y: number, state: StateId = STATE.walk) => encodeMove({ x, y, state, dir: DIR.down, seq: 0 });
const yid = (v: string) => `y_${v}`.padEnd(12, "0").slice(0, 12);
const board = (v: string, b = B, tier = 1) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: yid(v), ch: 1, b, tier, d: "modern", nm: "달물결호", exp: 9e9 }) });
const snaps = (c: Conn) => c.out.filter((d): d is ArrayBuffer => typeof d !== "string").map((d) => decodeSnapshot(d)!);

/** 주인 a + 손님 b가 칸 B 배에 탄다 (정박) */
async function crew() {
  const s = setup();
  const a = s.join("a", front(B));
  s.core.message(a, board("a"), 1500);
  await flush();
  const b = s.join("b", front(B));
  s.core.message(a, send({ t: "yInv", k: KEY_B }), 2000);
  await flush();
  await flush();
  s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2500);
  expect(last(b, "yIn")).toBeDefined();
  return { s, a, b };
}

/** 출항해서 연안 운전 단계까지 (12/10 연안은 칸 자리에서 바로 운전 — 시험은 선장이 칸에서 몰고 나간 셈으로 연안 시작 자리에 둔다) */
async function atSea(short = true) {
  const c = await crew();
  c.s.core.message(c.a, send({ t: "ySail", m: "coast", ...(short ? { s: 1 as const } : {}) }), 3000);
  // 칸 4는 칸 줄 그대로 동쪽으로 트였다 — 보통 속도(60px/s)로 동쪽으로 몰아 연안 시작 자리까지
  const st = quickStart(B);
  let x = homeOf(B).x;
  let t = 3000;
  while (x < st.x) {
    x = Math.min(st.x, x + 12);
    t += 200;
    c.s.core.message(c.a, send({ t: "yDrv", x, y: st.y, f: 1 }), t);
  }
  t += 10;
  c.s.core.tick(t);
  expect(c.s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose).toMatchObject({ x: st.x, y: st.y });
  return { ...c, t };
}

describe("12/10 요트 출항 상태 기계", () => {
  it("12/10 [연안 출항] → 칸 자리에서 바로 운전 (물길 자동 미끄러짐 없음) · 판·다른 칸은 막고 열린 쪽으로 몰고 나간다", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3000);
    const sl = last(b, "yachts")!.b[0].sl!;
    const home = homeOf(B);
    expect(sl).toMatchObject({ m: "coast", ph: "sail", t0: 3000, x: home.x, y: home.y, f: home.f });
    expect(sl.q).toBeUndefined();
    expect(sl.anc).toBeUndefined();
    // 출항 뒤 손님은 스스로 못 내린다 (칩 [내려 달라고 하기])
    expect(last(b, "yachts")!.b[0].sea).toBe(true);
    // 시간이 지나도 저절로 움직이지 않는다
    s.core.tick(6000);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose).toMatchObject({ x: home.x, y: home.y });
    // 북쪽(마리나 몸통 판)·서쪽(고물 쪽 손가락 판)은 막힌다 → yFix
    a.out.length = 0;
    s.core.message(a, send({ t: "yDrv", x: home.x, y: home.y - 100, f: 1 }), 6200);
    s.core.message(a, send({ t: "yDrv", x: home.x - 40, y: home.y, f: 1 }), 7400);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose).toMatchObject({ x: home.x, y: home.y });
    expect(last(a, "yFix")).toBeDefined();
    // 동쪽(열린 쪽)은 받는다
    s.core.message(a, send({ t: "yDrv", x: home.x + 12, y: home.y, f: 1 }), 7600);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose).toMatchObject({ x: home.x + 12, y: home.y });
    // 12/11 운영자 「금지 구역이 너무 많다」: 빈 옆 칸(5번) 물도 받는다 (서 있는 배는 화면이 선체로 막는다)
    s.core.message(a, send({ t: "yDrv", x: home.x + 12, y: home.y + 60, f: 1 }), 8800);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose).toMatchObject({ x: home.x + 12, y: home.y + 60 });
  });
  it("12/10 [연안 출항]만 누르고 안 움직였으면 [귀항]은 바로 정박 · 4시간 귀항도 바로 정박", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3000);
    s.core.message(a, send({ t: "yRet" }), 3500);
    // 12/10 선장 [귀항]으로 정박 → 모두 부잔교로 (배는 닫힌다)
    expect(s.core.yachtDecks.byYacht(yid("a"))).toBeUndefined();
    expect(last(b, "yOut")).toMatchObject({ why: "home", ...front(B) });
    expect(last(a, "yOut")).toMatchObject({ why: "home", ...front(B) });
    s.core.message(a, board("a"), 3800);
    await flush();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 4000);
    s.core.tick(4000 + YACHT_SAIL_LIMIT_MS + 10);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail).toBeNull();
  });
  it("12/10 [연안 출항] 뒤 칸 자리 그대로 [먼바다로]: 정박에서 [먼바다 출항]과 같은 출항 연출 (fr 아님)", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3000);
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3500);
    const sl = last(b, "yachts")!.b[0].sl!;
    expect(sl).toMatchObject({ m: "open", ph: "depart", t0: 3500 });
    expect(sl.fr).toBeUndefined();
    s.core.tick(3500 + YACHT_DEPART_T.short.end * 1000 + 1);
    expect(last(b, "yachts")!.b[0].sl).toMatchObject({ m: "open", ph: "sail", x: openSeaStart(B).x, y: openSeaStart(B).y });
  });
  it("[먼바다 출항] → 안내 없이 바로 출항 연출(depart) → 먼바다 운전 (연출 그대로)", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "open" }), 3000);
    let sl = last(b, "yachts")!.b[0].sl!;
    expect(sl).toMatchObject({ m: "open", ph: "depart", t0: 3000 });
    expect(sl.q).toBeUndefined();
    expect(last(b, "yachts")!.b[0].sea).toBe(true);
    s.core.tick(3000 + YACHT_DEPART_T.full.end * 1000 + 1);
    sl = last(b, "yachts")!.b[0].sl!;
    expect(sl.ph).toBe("sail");
    expect({ x: sl.x, y: sl.y }).toEqual({ x: openSeaStart(B).x, y: openSeaStart(B).y });
  });
  it("12/10 항해 중 [먼바다로]: 그 자리에서 바로 먼바다로 (fr — 물보라 연출 뒤 먼바다 시작 자리) · [연안으로]도 같다", async () => {
    const { s, a, b, t } = await atSea();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), t + 100);
    let sl = last(b, "yachts")!.b[0].sl!;
    expect(sl).toMatchObject({ m: "open", ph: "depart", fr: true, x: quickStart(B).x, y: quickStart(B).y });
    s.core.tick(t + 100 + YACHT_DEPART_T.short.end * 1000 + 1);
    sl = last(b, "yachts")!.b[0].sl!;
    expect(sl).toMatchObject({ m: "open", ph: "sail", x: openSeaStart(B).x, y: openSeaStart(B).y });
    expect(sl.fr).toBeUndefined();
    // 같은 바다는 다시 못 고른다 · 연안으로 돌아오기
    s.core.message(a, send({ t: "ySail", m: "open" }), t + 9000);
    expect(last(b, "yachts")!.b[0].sl!.ph).toBe("sail");
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), t + 12_000);
    expect(last(b, "yachts")!.b[0].sl).toMatchObject({ m: "coast", ph: "depart", fr: true });
    s.core.tick(t + 12_000 + YACHT_DEPART_T.short.end * 1000 + 1);
    expect(last(b, "yachts")!.b[0].sl).toMatchObject({ m: "coast", ph: "sail", x: yachtCoastStart(B).x, y: yachtCoastStart(B).y });
  });
  it("짧은 판(s)은 짧은 시간표로 넘어간다 · 첫 번(전체 판)은 6.4초 (먼바다 — 12/11 앞 대기 뺌)", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3000);
    const d0 = 3000;
    s.core.tick(d0 + YACHT_DEPART_T.short.end * 1000 - 50);
    expect(last(b, "yachts")!.b[0].sl!.ph).toBe("depart");
    s.core.tick(d0 + YACHT_DEPART_T.short.end * 1000 + 1);
    expect(last(b, "yachts")!.b[0].sl!.ph).toBe("sail");
    expect(YACHT_DEPART_T.full.end).toBe(6.4);
    // 12/11 바다에서 바로 다른 바다로(fr)는 짧은 표 (YACHT_HOP_T)
    const h0 = d0 + YACHT_DEPART_T.short.end * 1000 + 500;
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), h0);
    expect(last(b, "yachts")!.b[0].sl).toMatchObject({ ph: "depart", m: "coast", fr: true, t0: h0 });
    s.core.tick(h0 + YACHT_HOP_T.short.end * 1000 - 50);
    expect(last(b, "yachts")!.b[0].sl!.ph).toBe("depart");
    s.core.tick(h0 + YACHT_HOP_T.short.end * 1000 + 1);
    expect(last(b, "yachts")!.b[0].sl).toMatchObject({ ph: "sail", m: "coast" });
  });
  it("손님이 아닌 사람·이미 항해 중이면 출항하지 못한다", async () => {
    const { s, a, b } = await crew();
    s.core.message(b, send({ t: "ySail", m: "coast" }), 3000);
    expect(last(b, "yachts")!.b[0].sl).toBeUndefined();
    s.core.message(a, send({ t: "ySail", m: "open" }), 3500);
    s.core.message(a, send({ t: "ySail", m: "coast" }), 4000);
    expect(last(a, "yachts")!.b[0].sl).toMatchObject({ m: "open", t0: 3500 });
  });
  it("옛 저장의 안내(warn)는 바로 출항으로 넘어간다", async () => {
    const d = new YachtDecks();
    d.restore([{ id: "y1", b: B, tier: 1, d: "modern", nm: "", owner: "a", ownerName: "a", on: ["a"], inv: [], sail: { m: "coast", ph: "warn", t0: 1000, s: true, pose: homeOf(B), from: null, anc: false, ctl: 1000, q: true } }]);
    const steps = d.advance(1001);
    expect(steps[0]).toMatchObject({ from: "warn", to: "depart" });
    expect(d.byYacht("y1")!.sail!.ph).toBe("depart");
  });
  it("12/10 귀항: 연안에서 [귀항] → 자동 항해(nv — 순간이동 없이 보통 운전 속도로 칸까지, 거리만큼 시간) → 정박 (탄 사람은 칸 갑판 월드 좌표로)", async () => {
    const { s, a, b, t } = await atSea();
    // 양식장 아래 물길 (칸에서 먼 곳 — 12/12 둥근 양식장 남쪽)
    placeBoat(s.core, yid("a"), 1500, 1424);
    s.core.message(a, send({ t: "yRet", s: 1 }), t + 100);
    const sl0 = last(b, "yachts")!.b[0].sl!;
    expect(sl0).toMatchObject({ ph: "return", s: true, nv: true, x: 1500, y: 1424 });
    expect(sl0.q).toBeUndefined();
    // 예전 빠른 귀항(1.2초)이면 벌써 칸 — 지금은 아직 바다
    s.core.tick(t + 1300);
    expect(last(b, "yachts")!.b[0].sl!.ph).toBe("return");
    // 서버가 몬 자리를 바닷가 모두에게 yPos로
    expect(last(b, "yPos")!.p[0][0]).toBe(yid("a"));
    const { at, track } = sailHome(s.core, yid("a"), t + 1300);
    expect(at).toBeGreaterThan(0);
    // 거리만큼: 1,600 → 칸 4번(x 787)까지 15초 넘게 · 한 틱에 보통 운전 속도(60px/s) 넘게 가지 않는다
    expect(at - (t + 100)).toBeGreaterThan(15_000);
    for (let i = 1; i < track.length; i++) expect(Math.hypot(track[i].x - track[i - 1].x, track[i].y - track[i - 1].y), `틱 ${i}`).toBeLessThanOrEqual(60 * 0.05 + 0.01);
    // 12/10 운영자 「귀항을 누르면 자동으로 그냥 다 배에서 내리게」: 칸에 닿으면 선장·손님 모두 부잔교(칸 앞)로 — 배는 닫힌다
    expect(last(b, "yachts")!.b).toEqual([]);
    expect(last(b, "yOut")).toMatchObject({ why: "home", ...front(B) });
    expect(last(a, "yOut")).toMatchObject({ why: "home", ...front(B) });
    const p = s.core.peer(2)!;
    expect(onYachtDeck(yachtDock(B, "modern", 1)!, p.x, p.y)).toBe(false);
    expect({ x: p.x, y: p.y }).toEqual(front(B));
  });
  it("저장한 표로 항해 상태를 되살린다", async () => {
    const { s, t } = await atSea();
    s.core.tick(t + 50);
    const d = new YachtDecks();
    d.restore(s.saved.yachts);
    expect(d.byYacht(yid("a"))!.sail).toMatchObject({ ph: "sail", m: "coast" });
    expect(d.byYacht(yid("a"))!.atSea).toBe(true);
  });
});

describe("12/10 배 기준 좌표 (갑판 걷기)", () => {
  it("출항 안내부터 탄 사람 스냅샷은 배 기준 좌표 · 갑판 밖으로는 못 나간다", async () => {
    const { s, a, b, t } = await atSea();
    const g = yachtGeom("modern", 1)!;
    // 손님이 배 기준 좌표로 걷는다 (갑판 가운데 걷는 줄)
    const ax = 60;
    const i = ax - g.x0;
    const ay = Math.round((g.n[i] + g.s[i]) / 2);
    s.core.message(b, move(encodeYachtRel(ax), encodeYachtRel(ay)), t + 200);
    s.core.tick(t + 300);
    const e = snaps(a).flatMap((x) => x.entries).filter((x) => x.sid === 2).at(-1)!;
    expect(decodeYachtRel(e.x)).toBe(ax);
    expect(decodeYachtRel(e.y)).toBe(ay);
    // 난간 밖(선체 아래 물)으로 → 갑판 안으로 되돌림
    s.core.message(b, move(encodeYachtRel(ax), encodeYachtRel(g.h + 30)), t + 400);
    const p = s.core.peer(2)!;
    const d = yachtDockAt(yachtDock(B, "modern", 1)!, { ...quickStart(B) });
    expect(onYachtDeck(d, p.x, p.y)).toBe(true);
  });
  it("배가 움직이면 탄 사람의 서버 위치도 따라간다 (배 기준 좌표는 그대로)", async () => {
    const { s, a, t } = await atSea();
    const p = s.core.peer(2)!;
    const before = { x: p.x, y: p.y, yr: s.core.yachtRelOf(2) };
    expect(before.yr).toBeDefined();
    const st = quickStart(B);
    s.core.message(a, send({ t: "yDrv", x: st.x + 20, y: st.y, f: 1 }), t + 500);
    expect(s.core.peer(2)!.x - before.x).toBeCloseTo(20, 0);
    expect(s.core.yachtRelOf(2)).toEqual(before.yr);
    // 다음 틱에 같은 채널 바닷가 사람에게 yPos
    s.core.tick(t + 520);
    expect(last(a, "yPos")!.p[0]).toEqual([yid("a"), st.x + 20, st.y, 1]);
  });
  it("12/10 배에 안 탄 사람(멀리·출항 뒤 들어옴)도 항해 표(sl)와 배 자리(yPos)를 받는다 — 남의 요트가 연안을 달리는 게 보인다", async () => {
    const { s, a, t } = await atSea();
    // 처음부터 바닷가에 있던 구경꾼 (마리나에서 먼 해변 쪽)
    const c = s.join("c", { x: 300, y: 700 }, t);
    expect(last(c, "yachts")!.b[0].sl).toMatchObject({ m: "coast", ph: "sail" });
    const st = quickStart(B);
    s.core.message(a, send({ t: "yDrv", x: st.x + 20, y: st.y - 6, f: -1 }), t + 500);
    s.core.tick(t + 520);
    expect(last(c, "yPos")!.p[0]).toEqual([yid("a"), st.x + 20, st.y - 6, -1]);
    // 출항한 뒤에 들어온 사람: 입장 때 표에 지금 배 자리 (yPos를 기다리지 않아도 그 자리에 그린다)
    const d = s.join("d", { x: 1500, y: 1300 }, t + 600);
    expect(last(d, "yachts")!.b[0].sl).toMatchObject({ ph: "sail", x: st.x + 20, y: st.y - 6, f: -1 });
    s.core.message(a, send({ t: "yDrv", x: st.x + 40, y: st.y - 12, f: -1 }), t + 700);
    s.core.tick(t + 720);
    expect(last(d, "yPos")!.p[0]).toEqual([yid("a"), st.x + 40, st.y - 12, -1]);
    expect(last(c, "yPos")!.p[0]).toEqual([yid("a"), st.x + 40, st.y - 12, -1]);
  });
  it("뱃머리를 돌리면 갑판 위 사람도 좌우가 뒤집힌다 (그림 좌표 그대로)", async () => {
    const { s, a, t } = await atSea();
    const st = quickStart(B);
    const g = yachtGeom("modern", 1)!;
    s.core.message(a, send({ t: "yDrv", x: st.x, y: st.y, f: -1 }), t + 500);
    const p = s.core.peer(2)!;
    const d = yachtDockAt(yachtDock(B, "modern", 1)!, { x: st.x, y: st.y, f: -1 });
    const a2 = yachtToArt(d, p.x, p.y);
    expect(Math.round(a2.x)).toBe(s.core.yachtRelOf(2)!.x);
    expect(d.flip).toBe(true);
    expect(g).toBeTruthy();
  });
});

describe("12/10 금지 구역 · 속도", () => {
  it("수영 구역·마리나·지나가는 배 길로는 못 간다 → 주인에게 yFix", async () => {
    const { s, a, t } = await atSea();
    const st = quickStart(B);
    // 한 번에 멀리 → 줄여서 받는다 (속도)
    s.core.message(a, send({ t: "yDrv", x: st.x, y: st.y - 400, f: 1 }), t + 100);
    const got = s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose;
    expect(st.y - got.y).toBeLessThan(40);
    // 마리나 안 손가락 B 너머(칸들 사이 물) → 한 번에 뛰어넘지 못한다 (12/10 마리나 안 물은 다니지만 부잔교·다른 칸은 막힌다 — 지나온 길도 본다)
    let tt = t + 200;
    const marina = { x: 600, y: 1100 };
    for (let k = 0; k < 40; k++) s.core.message(a, send({ t: "yDrv", x: marina.x, y: marina.y, f: 1 }), (tt += 1000));
    expect(last(a, "yFix")).toBeDefined();
    const pose = s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose;
    expect(pose.x).toBeGreaterThan(900);
  });
  it("닻 내린 동안만 낚시 자리에 앉는다 · 12/10 닻 내린 채 몰면 닻이 저절로 올라간다", async () => {
    const { s, a, b, t } = await atSea();
    const deck = s.core.yachtDecks.byYacht(yid("a"))!;
    const d = YachtDecks.dockAt(deck, t)!;
    const spot = yachtSeatSpots(d)[0];
    s.core.message(b, send({ t: "sit", seatId: spot.id }), t + 100);
    expect(last(b, "seatDenied")).toEqual({ t: "seatDenied", seatId: spot.id });
    s.core.message(a, send({ t: "yAnc", on: true }), t + 600);
    expect(last(b, "yachts")!.b[0].sl!.anc).toBe(true);
    const st = quickStart(B);
    // 같은 자리 (멈춘 채)는 닻을 그대로
    s.core.message(a, send({ t: "yDrv", x: st.x, y: st.y, f: 1 }), t + 700);
    expect(deck.sail!.anc).toBe(true);
    s.core.message(b, send({ t: "sit", seatId: spot.id }), t + 800);
    expect(last(b, "seat")).toMatchObject({ seatId: spot.id, sid: 2 });
    // 앉은 자리는 배 기준 좌표로도 그 자리
    expect(s.core.yachtRelOf(2)).toEqual({ x: d.g.seats[0].x, y: d.g.seats[0].y });
    // 몰기 시작 → 닻이 저절로 올라가고 표가 다시 간다 (손님 화면이 낚시를 멈춘다)
    s.core.message(a, send({ t: "yDrv", x: st.x + 10, y: st.y, f: 1 }), t + 1000);
    expect(deck.sail!.anc).toBe(false);
    expect(deck.sail!.pose.x).toBe(st.x + 10);
    expect(last(b, "yachts")!.b[0].sl!.anc).toBeUndefined();
  });
});

describe("12/10 내리기 막기 · 갇힘 방지", () => {
  it("출항 뒤 손님은 스스로 내리기·순간이동·맵 옮기기가 막힌다", async () => {
    const { s, b, t } = await atSea();
    s.core.message(b, send({ t: "yOff" }), t + 100);
    expect(last(b, "yOut")).toBeUndefined();
    s.core.message(b, send({ t: "warp", x: 300, y: 500 }), t + 3000);
    expect(s.core.yachtDecks.deckOf("b")).toBeDefined();
    s.core.message(b, send({ t: "map", m: "village", x: 500, y: 500 }), t + 6000);
    expect(s.core.yachtDecks.deckOf("b")).toBeDefined();
  });
  it("주인은 항해 중 [내리기] 대신 [귀항] · 손님 [내려 주기]는 된다 (부잔교로)", async () => {
    const { s, a, b, t } = await atSea();
    s.core.message(a, send({ t: "yOff" }), t + 100);
    expect(last(a, "yOut")).toBeUndefined();
    s.core.message(a, send({ t: "yOff", sid: 2 }), t + 200);
    expect(last(b, "yOut")).toMatchObject({ why: "kick", ...front(B) });
    expect(s.core.yachtRelOf(2)).toBeUndefined();
  });
  it("[내려 달라고 하기]: 선장이 있으면 선장에게 알림, 5분 넘게 조작이 없으면 바로 부잔교로", async () => {
    const { s, a, b, t } = await atSea();
    s.core.message(b, send({ t: "yAsk" }), t + 1000);
    expect(last(a, "yAsk")).toEqual({ t: "yAsk", sid: 2, name: "b님" });
    expect(last(b, "yAskR")).toEqual({ t: "yAskR", ok: true });
    expect(last(b, "yOut")).toBeUndefined();
    // 선장이 걷기만 해도 조작으로 센다
    const g = yachtGeom("modern", 1)!;
    s.core.message(a, move(encodeYachtRel(40), encodeYachtRel(g.s[40 - g.x0] - 1)), t + 100_000);
    s.core.message(b, send({ t: "yAsk" }), t + 100_000 + YACHT_IDLE_FREE_MS - 1000);
    expect(last(b, "yOut")).toBeUndefined();
    s.core.message(b, send({ t: "yAsk" }), t + 100_000 + YACHT_IDLE_FREE_MS + 10);
    expect(last(b, "yOut")).toMatchObject({ why: "idle", ...front(B) });
    expect(s.core.yachtDecks.deckOf("b")).toBeUndefined();
  });
  it("손님이 항해 중에 끊기면 다음 접속은 그 칸 앞 부잔교에서", async () => {
    const { s, b, t } = await atSea();
    const p = s.core.peer(2)!;
    const at = { x: Math.round(p.x), y: Math.round(p.y) };
    s.core.disconnect(b, 1000, t + 100);
    const b2 = s.join("b", at, t + 5000);
    expect(last(b2, "yOut")).toMatchObject({ why: "rejoin", ...front(B) });
  });
  it("12/10 주인 접속이 끊기면 (유예 뒤) 연안이면 서버가 자동 항해로 칸까지 몰고(손님은 그대로 갑판), 닿으면 손님은 부잔교로 — 까닭 captain", async () => {
    const { s, a, b, t } = await atSea();
    placeBoat(s.core, yid("a"), 1400, 1300);
    s.core.disconnect(a, 1006, t + 100);
    expect(last(b, "yOut")).toBeUndefined();
    const T = t + 100 + 25_000;
    s.core.expire(T);
    expect(last(b, "yOut")).toBeUndefined();
    // 주인 sid 0 (아무도 아님) · 선장이 나간 배(cg) · 자동 항해(nv)
    const e = last(b, "yachts")!.b[0];
    expect(e).toMatchObject({ o: 0, on: [2], sl: { ph: "return", nv: true, cg: true } });
    expect(s.core.yachtRelOf(2)).toBeDefined();
    const { at } = sailHome(s.core, yid("a"), T);
    expect(at).toBeGreaterThan(T + 5_000);
    expect(last(b, "yOut")).toMatchObject({ why: "captain", ...front(B) });
    expect(last(b, "yachts")!.b).toEqual([]);
    expect(s.core.yachtRelOf(2)).toBeUndefined();
    expect(s.core.yachtDecks.size).toBe(0);
  });
  it("12/17 먼바다에서 손님이 끊긴 유예 중에 선장이 떠나 배가 닫혔다 → 먼바다 좌표로 다시 붙어도 그 칸 앞 부잔교로 (배 없이 물 위에 안 남는다)", async () => {
    const { s, a, b, t } = await atSea();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), t + 100);
    s.core.tick(t + 100 + YACHT_DEPART_T.short.end * 1000 + 1);
    const p = s.core.peer(2)!;
    const open = { x: Math.round(p.x), y: Math.round(p.y) };
    expect(open.x).toBeGreaterThanOrEqual(4096);
    s.core.disconnect(a, 1006, t + 9000);
    s.core.disconnect(b, 1006, t + 20_000);
    s.core.expire(t + 9000 + 21_000);
    expect(s.core.yachtDecks.size).toBe(0);
    const b2 = s.join("b", open, t + 31_000);
    expect(last(b2, "yOut")).toMatchObject({ why: "rejoin", ...front(B) });
    const q = s.core.peer(2)!;
    expect({ x: q.x, y: q.y }).toEqual(front(B));
  });
  it("12/17 배 표에서 빠졌는데 사람은 먼바다 좌표에 남았다 → 다시 붙으면 바닷가 안으로", async () => {
    const { s, a, b, t } = await atSea();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), t + 100);
    s.core.tick(t + 100 + YACHT_DEPART_T.short.end * 1000 + 1);
    const p = s.core.peer(2)!;
    const open = { x: Math.round(p.x), y: Math.round(p.y) };
    s.core.disconnect(b, 1006, t + 9000);
    s.core.yachtDecks.leave("b");
    const b2 = s.join("b", open, t + 12_000);
    const out = last(b2, "yOut")!;
    expect(out.why).toBe("rejoin");
    expect(out.x).toBeLessThan(4096);
    expect(s.core.peer(2)!.x).toBeLessThan(4096);
  });
  it("12/10 손님이 없거나 먼바다면 주인이 나가면 예전처럼 바로 닫는다", async () => {
    const { s, a, b, t } = await atSea();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), t + 100);
    s.core.tick(t + 100 + YACHT_DEPART_T.short.end * 1000 + 1);
    s.core.disconnect(a, 1006, t + 9000);
    s.core.expire(t + 9000 + 25_000);
    expect(last(b, "yOut")).toMatchObject({ why: "captain", ...front(B) });
    expect(s.core.yachtDecks.size).toBe(0);
  });
});

describe("12/10 내 칸 자리에 멈추면 그 자리에서 정박", () => {
  it("칸을 벗어났다 돌아와 1.5초 넘게 서 있으면 정박 (손님은 갑판에 그대로) · 칸 밖·막 멈춘 때는 거절", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3000);
    const home = homeOf(B);
    let t = 3000;
    // 동쪽으로 60px 나갔다가
    for (let x = home.x + 12; x <= home.x + 60; x += 12) s.core.message(a, send({ t: "yDrv", x, y: home.y, f: 1 }), (t += 200));
    // 칸 밖에서는 거절
    s.core.message(a, send({ t: "yRet", k: 1 }), (t += 2000));
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail).not.toBeNull();
    // 칸 자리로 돌아와 (정박 자리에서 4px)
    for (let x = home.x + 48; x >= home.x + 4; x -= 11) s.core.message(a, send({ t: "yDrv", x, y: home.y, f: 1 }), (t += 200));
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose.x).toBe(home.x + 4);
    // 막 멈춘 때는 거절
    s.core.message(a, send({ t: "yRet", k: 1 }), (t += 300));
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail).not.toBeNull();
    // 1.5초 넘게 서 있으면 정박 — 손님은 내리지 않고, 칸 갑판에 그대로
    s.core.message(a, send({ t: "yRet", k: 1 }), (t += 1500));
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail).toBeNull();
    expect(last(b, "yachts")!.b[0].sl).toBeUndefined();
    expect(last(b, "yachts")!.b[0].sea).toBeUndefined();
    expect(last(b, "yOut")).toBeUndefined();
    expect(onYachtDeck(yachtDock(B, "modern", 1)!, s.core.peer(2)!.x, s.core.peer(2)!.y)).toBe(true);
    // 정박했으니 손님이 트랩에서 스스로 내릴 수 있다
    s.core.message(b, send({ t: "yOff" }), t + 500);
    expect(last(b, "yOut")).toMatchObject({ why: "self" });
  });
});

describe("12/10 [귀항]으로 정박하면 모두 내린다", () => {
  it("선장 [귀항] → 칸에 닿으면 선장·손님 모두 부잔교(why home) · [귀항 그만두기] 뒤 4시간 자동 귀항은 갑판에 그대로", async () => {
    const { s, a, b, t } = await atSea();
    // [귀항] → 바로 [귀항 그만두기] → 운전 단계 (모두 내리기 표시는 지워진다)
    s.core.message(a, send({ t: "yRet", s: 1 }), t + 100);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.mh).toBe(true);
    s.core.message(a, send({ t: "yRet", c: 1 }), t + 600);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail).toMatchObject({ ph: "sail", mh: false });
    // 4시간 자동 귀항 → 칸에 닿아도 갑판에 그대로 (자동 낚시 이어짐 — 동접 우선)
    const dl = s.core.yachtDecks.byYacht(yid("a"))!.sail!.dl;
    s.core.tick(dl + 10);
    const { at } = sailHome(s.core, yid("a"), dl + 10);
    expect(at).toBeGreaterThan(0);
    expect(last(b, "yachts")!.b[0]).toBeDefined();
    expect(last(b, "yachts")!.b[0].sl).toBeUndefined();
    expect(last(b, "yOut")).toBeUndefined();
    expect(onYachtDeck(yachtDock(B, "modern", 1)!, s.core.peer(2)!.x, s.core.peer(2)!.y)).toBe(true);
  });
});

describe("12/10 4시간마다 자동 귀항 · 선장 [좀 더 머물기]", () => {
  /** 출항 [ySail]을 누른 시각 (atSea 기준) */
  const T0 = 3000;
  const DL = T0 + YACHT_SAIL_LIMIT_MS;
  const sl = (c: Conn) => last(c, "yachts")!.b[0].sl;

  it("출항하면 표에 자동 귀항 시각(dl = 출항 + 4시간)·안내 시각(wa = 5분 전)이 실린다 (연안·먼바다 모두)", async () => {
    const { s, a, b, t } = await atSea();
    expect(sl(b)).toMatchObject({ ph: "sail", dl: DL, wa: DL - YACHT_BACK_WARN_MS });
    expect(YACHT_SAIL_LIMIT_MS).toBe(4 * 3_600_000);
    expect(YACHT_BACK_WARN_MS).toBe(5 * 60_000);
    // 알람이 이때 깨운다
    expect(s.core.yachtDue()).toBe(DL);
    // 안내는 5분 전부터만
    expect(yachtBackSoon(sl(b), DL - YACHT_BACK_WARN_MS - 1)).toBe(false);
    expect(yachtBackSoon(sl(b), DL - YACHT_BACK_WARN_MS)).toBe(true);
    void a;
    void t;
    // 먼바다도 같은 규칙
    const c = await crew();
    c.s.core.message(c.a, send({ t: "ySail", m: "open", s: 1 }), 5000);
    expect(sl(c.b)).toMatchObject({ m: "open", dl: 5000 + YACHT_SAIL_LIMIT_MS });
  });

  it("4시간이 지나면 저절로 귀항 (귀항 연출 그대로 — 짧은 판은 출항 것, 닻은 올림) → 정박, 배는 칸으로", async () => {
    const { s, a, b } = await atSea();
    s.core.message(a, send({ t: "yAnc", on: true }), T0 + 60_000);
    s.core.tick(DL - 1);
    expect(sl(b)!.ph).toBe("sail");
    // 알람이 깨운다 (틱이 멈춰 있던 4시간)
    s.core.yachtCheck(DL + 5);
    // 12/10 연안은 [귀항]과 같은 자동 항해 (서버가 몬다)
    expect(sl(b)).toMatchObject({ ph: "return", t0: DL + 5, au: true, s: true, nv: true });
    expect(sl(b)!.anc).toBeUndefined();
    expect(sl(b)!.dl).toBeUndefined();
    expect(s.core.yachtDue()).toBeNull();
    expect(sailHome(s.core, yid("a"), DL + 5).at).toBeGreaterThan(0);
    expect(last(b, "yachts")!.b[0].sl).toBeUndefined();
    // 선장·손님 모두 갑판 위 그대로 (정박 — 수동 귀항과 같다), 배 기준 좌표는 풀린다
    expect(s.core.yachtDecks.deckOf("a")?.id).toBe(yid("a"));
    expect(s.core.yachtDecks.deckOf("b")?.id).toBe(yid("a"));
    expect(s.core.yachtRelOf(1)).toBeUndefined();
    expect(s.core.yachtRelOf(2)).toBeUndefined();
    expect(last(b, "yOut")).toBeUndefined();
  });

  it("관리자 접속 기록: [좀 더 머물기]는 선장 한 줄, 자동 귀항은 탄 사람 모두 한 줄씩 (웹이 읽는 줄 모양)", async () => {
    const { s, a } = await atSea();
    s.core.message(a, send({ t: "yStay" }), DL - 1000);
    expect(s.saved.acts).toEqual([["a", { g: "yacht", n: B, w: "stay" }]]);
    s.core.yachtCheck(DL + YACHT_STAY_ADD_MS + 1);
    expect(s.saved.acts.slice(1)).toEqual([
      ["a", { g: "yacht", n: B, w: "auto" }],
      ["b", { g: "yacht", n: B, w: "auto" }],
    ]);
    expect(parseConnWire(["a", "r", 1, 1, "pc", "", { g: "yacht", n: B, w: "auto" }])).toEqual(["a", "r", 1, 1, "pc", "", { g: "yacht", n: B, w: "auto" }]);
    expect(parseConnWire(["a", "r", 1, 1, "pc", "", { g: "yacht", n: B, w: "nope" }])).toBeNull();
  });

  it("[좀 더 머물기]: 5분 전 안내가 뜬 뒤에만, 누를 때마다 +4시간 (여러 번) · 손님 안내도 사라진다", async () => {
    const { s, a, b } = await atSea();
    // 안내 전엔 안 늘어난다
    s.core.message(a, send({ t: "yStay" }), DL - YACHT_BACK_WARN_MS - 1000);
    expect(sl(b)!.dl).toBe(DL);
    // 손님은 못 누른다
    s.core.message(b, send({ t: "yStay" }), DL - 60_000);
    expect(sl(b)!.dl).toBe(DL);
    expect(yachtBackSoon(sl(b), DL - 60_000)).toBe(true);
    s.core.message(a, send({ t: "yStay" }), DL - 60_000);
    expect(sl(b)).toMatchObject({ dl: DL + YACHT_STAY_ADD_MS, wa: DL + YACHT_STAY_ADD_MS - YACHT_BACK_WARN_MS });
    expect(yachtBackSoon(sl(b), DL - 60_000)).toBe(false);
    // 연타는 한 번만 (같은 안내 구간 밖이라 또 눌러도 그대로)
    s.core.message(a, send({ t: "yStay" }), DL - 59_000);
    expect(sl(b)!.dl).toBe(DL + YACHT_STAY_ADD_MS);
    // 원래 시각이 지나도 귀항하지 않는다
    s.core.yachtCheck(DL + 10);
    expect(sl(b)!.ph).toBe("sail");
    // 다음 안내 때 또 (몇 번이든)
    const DL2 = DL + YACHT_STAY_ADD_MS;
    s.core.message(a, send({ t: "yStay" }), DL2 - 30_000);
    s.core.message(a, send({ t: "yStay" }), DL2 + YACHT_STAY_ADD_MS - 30_000);
    expect(sl(b)!.dl).toBe(DL + 3 * YACHT_STAY_ADD_MS);
    expect(s.core.yachtDue()).toBe(DL + 3 * YACHT_STAY_ADD_MS);
    s.core.yachtCheck(DL + 3 * YACHT_STAY_ADD_MS);
    expect(sl(b)).toMatchObject({ ph: "return", au: true });
  });

  it("못 누르면 그대로 귀항 → 정박한 갑판 낚시 자리에 앉을 수 있다 (자동 낚시 이어 켜기 — 일반 속도), 다시 출항하면 새 4시간", async () => {
    const { s, a, b } = await atSea();
    s.core.yachtCheck(DL);
    const home = sailHome(s.core, yid("a"), DL).at;
    expect(home).toBeLessThan(DL + 10_000);
    expect(last(b, "yachts")!.b[0].sl).toBeUndefined();
    const deck = s.core.yachtDecks.byYacht(yid("a"))!;
    const spot = yachtSeatSpots(YachtDecks.baseDock(deck)!)[0];
    s.core.message(a, send({ t: "sit", seatId: spot.id }), DL + 10_000);
    expect(last(a, "seat")).toMatchObject({ seatId: spot.id, sid: 1 });
    const T1 = DL + 20_000;
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), T1);
    expect(sl(b)!.dl).toBe(T1 + YACHT_SAIL_LIMIT_MS);
  });

  it("선장이 끊긴 유예 중에 4시간이 되면 귀항하고, 그 뒤 유예가 끝나면 배를 닫는다 (손님 부잔교 · 까닭 owner — 이미 정박)", async () => {
    const { s, a, b } = await atSea();
    s.core.disconnect(a, 1006, DL - 1000);
    s.core.yachtCheck(DL);
    expect(sl(b)).toMatchObject({ ph: "return", au: true, nv: true });
    // 마리나 들어가는 자리(4번 — 연안 시작 자리)에서 칸까지는 유예(20초) 안에 닿는다
    expect(sailHome(s.core, yid("a"), DL).at).toBeLessThan(DL + 19_000);
    expect(last(b, "yachts")!.b[0].sl).toBeUndefined();
    s.core.expire(DL + 25_000);
    expect(last(b, "yOut")).toMatchObject({ why: "owner", ...front(B) });
    expect(s.core.yachtDecks.size).toBe(0);
    expect(s.core.yachtDue()).toBeNull();
  });

  it("12/10 자동 귀항 항해 중에 선장 유예가 끝나면 서버가 마저 몰고, 닿으면 손님 부잔교 (까닭 captain) — 겹쳐도 한 번만", async () => {
    const { s, a, b } = await atSea();
    s.core.disconnect(a, 1006, DL - 30_000);
    s.core.yachtCheck(DL);
    s.core.expire(DL + 1000);
    expect(last(b, "yOut")).toBeUndefined();
    expect(sl(b)).toMatchObject({ ph: "return", nv: true, cg: true });
    expect(sailHome(s.core, yid("a"), DL + 1000).at).toBeGreaterThan(0);
    expect(last(b, "yOut")).toMatchObject({ why: "captain", ...front(B) });
    expect(s.core.yachtDecks.size).toBe(0);
    const outs = events(b).filter((e) => e.t === "yOut").length;
    s.core.tick(DL + 60_000);
    s.core.yachtCheck(DL + 60_000);
    expect(events(b).filter((e) => e.t === "yOut").length).toBe(outs);
  });

  it("잠들었다 깨도 자동 귀항 시각이 남는다 (옛 저장에 dl이 없으면 단계 시작 + 4시간)", async () => {
    const { s } = await atSea();
    const snap = s.core.yachtDecks.snapshot(DL - 10) as { sail?: { dl?: number } }[];
    expect(snap[0].sail?.dl).toBe(DL);
    const r = new YachtDecks();
    r.restore(JSON.parse(JSON.stringify(snap)));
    expect(r.due()).toBe(DL);
    const old = JSON.parse(JSON.stringify(snap)) as { sail: { dl?: number; t0: number } }[];
    delete old[0].sail.dl;
    const r2 = new YachtDecks();
    r2.restore(old);
    expect(r2.due()).toBe(old[0].sail.t0 + YACHT_SAIL_LIMIT_MS);
  });

  it("개발용으로 줄인 시간 (채널 설정 yachtLimitMs·yachtWarnMs)", () => {
    const core = new ChannelCore<Conn>({ capacity: 5, graceMs: 1000, yachtLimitMs: 360_000, yachtWarnMs: 60_000 }, {
      send: () => {},
      close: () => {},
      persist: () => {},
      saveReservation: () => {},
      dropReservation: () => {},
      requestTick: () => {},
      countChanged: () => {},
      lastPing: () => 0,
      visitorJoined: () => {},
      visitorLeft: () => {},
      verifyGrant: async () => null,
      claimNonce: () => true,
    });
    expect([core.yachtDecks.limitMs, core.yachtDecks.warnMs]).toEqual([360_000, 60_000]);
  });
});

describe("12/10 연안 귀항 자동 항해 (그만두기 · 다른 배 · 막힘)", () => {
  it("[귀항 그만두기](yRet c) → 그 자리에서 운전 단계 · 주인이 다시 몬다 (4시간 자동 귀항이었으면 그때부터 다시 4시간)", async () => {
    const { s, a, b, t } = await atSea();
    placeBoat(s.core, yid("a"), 1500, 1424);
    s.core.message(a, send({ t: "yRet" }), t + 100);
    sailHome(s.core, yid("a"), t + 100, 3_000);
    const mid = s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose;
    expect(mid.x).toBeLessThan(1500);
    // 손님은 못 그만둔다
    s.core.message(b, send({ t: "yRet", c: 1 }), t + 3_200);
    expect(sl0(b).ph).toBe("return");
    s.core.message(a, send({ t: "yRet", c: 1 }), t + 3_200);
    const sl = sl0(b);
    const now = s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose;
    // 멈춘 자리 = 그때 서버가 몰던 자리 (칸으로 미끄러지지 않는다)
    expect(sl.ph).toBe("sail");
    expect(Math.hypot(now.x - mid.x, now.y - mid.y)).toBeLessThan(60 * 0.2);
    expect(sl.x).toBeCloseTo(now.x, 0);
    expect(sl.y).toBeCloseTo(now.y, 0);
    s.core.tick(t + 3_300);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose).toEqual(now);
    expect(sl.nv).toBeUndefined();
    // 그 자리에서 몬다
    s.core.message(a, send({ t: "yDrv", x: now.x + 10, y: now.y, f: 1 }), t + 3_400);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose.x).toBeCloseTo(now.x + 10, 1);
    // 4시간 자동 귀항을 그만두면 새 4시간
    const DL = 3000 + YACHT_SAIL_LIMIT_MS;
    s.core.yachtCheck(DL + 5);
    expect(sl0(b)).toMatchObject({ ph: "return", au: true, nv: true });
    s.core.message(a, send({ t: "yRet", c: 1 }), DL + 1_000);
    expect(sl0(b)).toMatchObject({ ph: "sail", dl: DL + 1_000 + YACHT_SAIL_LIMIT_MS });
    expect(sl0(b).au).toBeUndefined();
  });

  it("양식장 너머·섬(바위) 뒤·먼 맵 끝 어디서 눌러도 금지 구역에 닿지 않고 칸까지 (칸마다 · 위아래로 갈 땐 앞·뒷모습)", async () => {
    for (const [x, y] of [
      // 12/12 둥근 양식장·바위 이사
      [1540, 1424], // 양식장 아래 물길 동쪽 끝 (바위 앞)
      [1660, 820], // 입구 마루 동쪽 (등대 데크와 사이 — 작은 배)
      [1250, 830], // 양식장 서쪽 위 (수영 구역 바로 아래)
      [1160, 1250], // 양식장 서쪽
    ] as const) {
      const { s, a, b, t } = await atSea();
      placeBoat(s.core, yid("a"), x, y, -1);
      expect(yachtCoastOk(yachtGeom("modern", 1)!, { x, y, f: -1 }), `${x},${y} 시작 자리`).toBe(true);
      s.core.message(a, send({ t: "yRet", s: 1 }), t + 100);
      const { at, track } = sailHome(s.core, yid("a"), t + 100);
      expect(at, `${x},${y}`).toBeGreaterThan(0);
      const g = yachtGeom("modern", 1)!;
      const entry = yachtHomeEntry(B);
      // 마리나 들어가는 자리까지는 운전 때와 같은 금지 검사를 통과한다
      const k = track.findIndex((p) => Math.hypot(p.x - entry.x, p.y - entry.y) < 1);
      expect(k, `${x},${y} 들어가는 자리`).toBeGreaterThan(0);
      for (const p of track.slice(0, k)) expect(yachtCoastOk(g, p.o ? { x: p.x, y: p.y, f: p.f as 1 | -1, o: p.o as 1 | -1 } : { x: p.x, y: p.y, f: p.f as 1 | -1 }), `${x},${y} → ${p.x},${p.y}`).toBe(true);
      expect(last(b, "yachts")!.b).toEqual([]);
      expect(last(b, "yOut")).toMatchObject({ why: "home" });
    }
  });

  it("길에 다른 배가 서 있으면 그 앞에서 기다리다 비켜 가고 (튕기지 않음), 30초 넘게 막히면 기존 빠른 물길로", async () => {
    const s = setup();
    const a = s.join("a", front(B));
    s.core.message(a, board("a"), 1500);
    await flush();
    const c = s.join("c", front(5));
    s.core.message(c, board("c", 5), 1600);
    await flush();
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), 2000);
    s.core.message(c, send({ t: "ySail", m: "coast", s: 1 }), 2000);
    s.core.tick(4000);
    // a는 동쪽 멀리, c는 a와 4번 칸 사이 길목(연안 시작 자리 동쪽)에 닻
    placeBoat(s.core, yid("a"), 1500, 1018);
    placeBoat(s.core, yid("c"), 1250, 1018);
    s.core.message(c, send({ t: "yAnc", on: true }), 4100);
    s.core.message(a, send({ t: "yRet", s: 1 }), 4200);
    const { at, track } = sailHome(s.core, yid("a"), 4200);
    expect(at).toBeGreaterThan(0);
    const ga = yachtGeom("modern", 1)!;
    const cp = s.core.yachtDecks.byYacht(yid("c"))!.sail!.pose;
    for (const p of track) expect(yachtBoatsTouch(ga, { x: p.x, y: p.y, f: p.f as 1 | -1, ...(p.o ? { o: p.o as 1 | -1 } : {}) }, ga, cp)).toBe(false);
    expect(events(a).some((e) => e.t === "yBump")).toBe(false);

    // 막힘: 마리나 물길(들어가는 자리 바로 앞)에 배가 꽉 서 있으면 30초 뒤 빠른 물길(q)로
    const s2 = setup();
    const a2 = s2.join("a", front(B));
    s2.core.message(a2, board("a"), 1500);
    await flush();
    const c2 = s2.join("c", front(5));
    s2.core.message(c2, board("c", 5), 1600);
    await flush();
    s2.core.message(a2, send({ t: "ySail", m: "coast", s: 1 }), 2000);
    s2.core.message(c2, send({ t: "ySail", m: "coast", s: 1 }), 2000);
    s2.core.tick(4000);
    placeBoat(s2.core, yid("a"), 1300, 1018);
    placeBoat(s2.core, yid("c"), 1000, 1018);
    s2.core.message(a2, send({ t: "yRet", s: 1 }), 4200);
    let q = -1;
    for (let tt = 4250; tt < 4200 + YACHT_NAV_STUCK_MS + 20_000; tt += 50) {
      s2.core.tick(tt);
      const sa = s2.core.yachtDecks.byYacht(yid("a"))!.sail;
      if (sa?.q) {
        q = tt;
        break;
      }
    }
    expect(q).toBeGreaterThan(4200 + YACHT_NAV_STUCK_MS);
    expect(last(a2, "yachts")!.b.find((e) => e.id === yid("a"))!.sl).toMatchObject({ ph: "return", q: true });
  });

  it("자동 항해 중인 배도 같은 바다 배 — 다른 선장이 몰아 들이받으면 튕기고, 귀항 배는 밀린 자리에서 길을 다시 찾아 칸까지", async () => {
    const s = setup();
    const a = s.join("a", front(B));
    s.core.message(a, board("a"), 1500);
    await flush();
    const c = s.join("c", front(5));
    s.core.message(c, board("c", 5), 1600);
    await flush();
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), 2000);
    s.core.message(c, send({ t: "ySail", m: "coast", s: 1 }), 2000);
    s.core.tick(4000);
    placeBoat(s.core, yid("a"), 1150, 1300);
    placeBoat(s.core, yid("c"), 1150, 1200);
    s.core.message(a, send({ t: "yRet", s: 1 }), 4100);
    s.core.tick(4150);
    const pa = s.core.yachtDecks.byYacht(yid("a"))!.sail!.pose;
    // c가 위에서 a 쪽으로 들이받는다
    let tt = 4200;
    let cp = { ...s.core.yachtDecks.byYacht(yid("c"))!.sail!.pose };
    for (let i = 0; i < 20 && !events(c).some((e) => e.t === "yBump"); i++) {
      cp = { x: pa.x, y: cp.y + 12, f: 1 };
      s.core.message(c, send({ t: "yDrv", x: cp.x, y: cp.y, f: 1 }), (tt += 100));
      s.core.tick(tt);
    }
    expect(events(c).some((e) => e.t === "yBump")).toBe(true);
    expect(sailHome(s.core, yid("a"), tt).at).toBeGreaterThan(0);
  });
});

describe("12/11 출항 실패 (「출항하지 못했어요」) — 명령 간격 따로 · 못 받으면 까닭", () => {
  it("연안에서 멈추며 저절로 보낸 닻(yAnc) 바로 뒤(0~0.3초) [먼바다로]도 받는다", async () => {
    for (const gap of [0, 100, 200, 300]) {
      const c = await atSea();
      const t = c.t + 1000;
      c.s.core.message(c.a, send({ t: "yAnc", on: true }), t);
      expect(c.s.core.yachtDecks.byYacht(yid("a"))!.sail!.anc).toBe(true);
      c.a.out.length = 0;
      c.s.core.message(c.a, send({ t: "ySail", m: "open", s: 1 }), t + gap);
      expect(c.s.core.yachtDecks.byYacht(yid("a"))!.sail).toMatchObject({ m: "open", ph: "depart", fr: true });
      expect(last(c.a, "ySailNo")).toBeUndefined();
    }
  });
  it("먼바다 도착 때 저절로 내린 닻 바로 뒤 [귀항]·[연안으로]도 받는다", async () => {
    for (const cmd of [send({ t: "yRet", s: 1 }), send({ t: "ySail", m: "coast", s: 1 })]) {
      const { s, a } = await crew();
      s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3000);
      const end = 3000 + YACHT_DEPART_T.short.end * 1000 + 1;
      s.core.tick(end);
      s.core.message(a, send({ t: "yAnc", on: true }), end + 5);
      s.core.message(a, cmd, end + 20);
      expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.ph).not.toBe("sail");
    }
  });
  it("자동 정박(yRet k:1) 바로 뒤 [먼바다 출항]도 받는다", async () => {
    const c = await atSea();
    const home = homeOf(B);
    placeBoat(c.s.core, yid("a"), home.x, home.y, home.f);
    const t = c.t + 5000;
    c.s.core.message(c.a, send({ t: "yRet", k: 1 }), t);
    expect(c.s.core.yachtDecks.byYacht(yid("a"))!.sail).toBeNull();
    c.s.core.message(c.a, send({ t: "ySail", m: "open", s: 1 }), t + 50);
    expect(c.s.core.yachtDecks.byYacht(yid("a"))!.sail).toMatchObject({ m: "open", ph: "depart" });
  });
  it("못 받으면 선장에게 까닭 (ySailNo): 너무 잦음 · 출항 중 · 귀항 중 · 같은 바다 · 배에 없음", async () => {
    const { s, a, b } = await crew();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3000);
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3100);
    expect(last(a, "ySailNo")).toEqual({ t: "ySailNo", why: "wait" });
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3400);
    expect(last(a, "ySailNo")).toEqual({ t: "ySailNo", why: "same" });
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3700);
    expect(s.core.yachtDecks.byYacht(yid("a"))!.sail!.ph).toBe("depart");
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), 4000);
    expect(last(a, "ySailNo")).toEqual({ t: "ySailNo", why: "depart" });
    const end = 3700 + YACHT_DEPART_T.short.end * 1000 + 1;
    s.core.tick(end);
    s.core.message(a, send({ t: "yRet", s: 1 }), end + 10);
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), end + 300);
    expect(last(a, "ySailNo")).toEqual({ t: "ySailNo", why: "return" });
    // 손님이 보내면 (선장 아님)
    s.core.message(b, send({ t: "ySail", m: "coast" }), end + 600);
    expect(last(b, "ySailNo")).toEqual({ t: "ySailNo", why: "notOwner" });
  });
});
