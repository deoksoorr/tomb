import { yachtCoastStart,
  yachtArtWalkable,
  AVATAR_COLORS,
  DIR,
  OPEN_SEA_SCHOOL_BOAT_CLEAR,
  STATE,
  YACHT_DEPART_T,
  YACHT_IDLE_FREE_MS,
  YACHT_RETURN_T,
  decodeSchools,
  decodeSnapshot,
  decodeYachtRel,
  encodeEvent,
  encodeMove,
  encodeYachtRel,
  inOpenSea,
  marinaBerth,
  openSeaOk,
  openSeaStart,
  yachtBoatsTouch,
  yachtBumpRect,
  yachtCoastOk,
  yachtGeom,
  type C2S,
  type Grant,
  type S2C,
  type YachtPose,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";

// 12/10 운영자 확정 A안 「같은 바다」: 같은 채널 먼바다에 나온 배끼리 서로 보이고(탄 사람 움직임 포함) 부딪히면 튕긴다.
// 어군은 배마다 따로 (그 배 사람에게만 · 다른 배 밑은 피함) · 시작 자리는 안 겹치게 · 한쪽이 귀항해도 다른 쪽은 그대로.

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const A = 2;
const C = 3;
const front = (b: number) => ({ ...marinaBerth(b)!.front });
const g = yachtGeom("modern", 1)!;

function setup() {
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
    yachtsChanged: () => {},
    yachtFriend: async () => ({ to: "b", name: "b님", ch: 1 }),
    yachtDeliver: async (_ch, to, msg) => core.yachtInviteDeliver(to, msg),
  };
  core = new ChannelCore<Conn>({ capacity: 20, graceMs: 20_000 }, host);
  const join = (id: string, spawn: { x: number; y: number }, now = 1000) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: `${id}님`, color: AVATAR_COLORS[0], channel: 1, spawn, look: [], body: "hood", sea: true, map: "sea", known: "sea" };
    core.join(c, t, now);
    return c;
  };
  return { core, join };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const all = <T extends S2C["t"]>(c: Conn, t: T) => events(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t);
const last = <T extends S2C["t"]>(c: Conn, t: T) => all(c, t).at(-1);
const send = (m: C2S) => encodeEvent(m);
const yid = (v: string) => `y_${v}`.padEnd(12, "0").slice(0, 12);
const board = (v: string, b: number) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: yid(v), ch: 1, b, tier: 1, d: "modern", nm: `${v}호`, exp: 9e9 }) });
/** 받은 것 차례대로: 그 사람 SNAPSHOT 자리(월드 좌표만) 또는 배 표에서 그 사람이 빠진 때 */
const outOrder = (c: Conn, who: number) =>
  c.out.flatMap((d): ("snap" | "roster")[] => {
    if (typeof d !== "string") return decodeSnapshot(d)!.entries.some((e) => e.sid === who && decodeYachtRel(e.x) === null) ? ["snap"] : [];
    const e = JSON.parse(d) as S2C;
    return e.t === "yachts" && !e.b.some((y) => y.on.includes(who)) ? ["roster"] : [];
  });
const snapSids = (c: Conn) => c.out.filter((d): d is ArrayBuffer => typeof d !== "string").flatMap((d) => decodeSnapshot(d)!.entries.map((e) => e.sid));

/** 선장 a(칸 A) + 손님 b, 선장 c(칸 C), 바닷가 구경꾼 d — 두 배 모두 m 바다로 출항해 운전 단계까지 */
async function twoBoats(m: "open" | "coast" = "open", sailA = true) {
  const s = setup();
  const a = s.join("a", front(A));
  s.core.message(a, board("a", A), 1500);
  await flush();
  const b = s.join("b", front(A));
  s.core.message(a, send({ t: "yInv", k: "bbbbbbbbbbbbbbbb" }), 2000);
  await flush();
  await flush();
  s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2500);
  const c = s.join("c", front(C), 2550);
  s.core.message(c, board("c", C), 2560);
  await flush();
  const d = s.join("d", { x: 900, y: 600 }, 2600);
  if (sailA) s.core.message(a, send({ t: "ySail", m, s: 1 }), 3000);
  s.core.message(c, send({ t: "ySail", m, s: 1 }), 3000);
  const t = 3000 + YACHT_DEPART_T.short.end * 1000 + 3000;
  s.core.tick(t);
  const deck = (v: string) => s.core.yachtDecks.byYacht(yid(v))!;
  // 12/10 연안 출항은 칸 자리에서 바로 운전 — 시험은 두 선장이 칸에서 몰고 나간 셈으로 연안 시작 자리에 둔다
  if (m === "coast") for (const [v, n] of [["a", A], ["c", C]] as const) if (deck(v).sail) deck(v).sail!.pose = { ...yachtCoastStart(n) };
  const sid = (v: string) => s.core.roster().find((r) => r.visitorId === v)!.sid;
  return { s, a, b, c, d, t, deck, sid };
}

/** c 배를 a 배 오른쪽에 gap만큼 띄워 세운다 (시험: 자리를 바로) */
function parkRight(a: YachtPose, gap: number): YachtPose {
  const ra = yachtBumpRect(g, a);
  const r0 = yachtBumpRect(g, { x: 0, y: a.y, f: 1 });
  return { x: ra.x + ra.w + gap - r0.x, y: a.y, f: 1 };
}

describe("12/10 같은 바다 (A안)", () => {
  it("같은 채널 먼바다 배끼리 서로 보인다: 다른 배 탄 사람 움직임도 받는다 (바닷가 구경꾼에겐 안 간다)", async () => {
    const { s, a, b, c, d, t, deck, sid } = await twoBoats();
    expect(inOpenSea(deck("a").sail!.pose.x, deck("a").sail!.pose.y)).toBe(true);
    expect(inOpenSea(deck("c").sail!.pose.x, deck("c").sail!.pose.y)).toBe(true);
    for (const x of [a, b, c, d]) x.out.length = 0;
    // a 배 손님 b가 갑판을 걷는다 → 다른 배 선장 c도 받는다
    s.core.message(b, encodeMove({ x: encodeYachtRel(g.board.x + 6), y: encodeYachtRel(g.board.y), state: STATE.walk, dir: DIR.down, seq: 0 }), t + 100);
    s.core.tick(t + 200);
    expect(snapSids(a)).toContain(sid("b"));
    expect(snapSids(c)).toContain(sid("b"));
    expect(snapSids(d)).not.toContain(sid("b"));
    // 두 배 자리는 바닷가 모두에게 (yPos — 다른 배 그림)
    s.core.message(c, send({ t: "yDrv", x: deck("c").sail!.pose.x + 8, y: deck("c").sail!.pose.y, f: 1 }), t + 300);
    s.core.tick(t + 400);
    expect(last(a, "yPos")!.p.some((q) => q[0] === yid("c"))).toBe(true);
  });

  it("시작 자리는 배마다 따로 (안 겹친다) · 칸 자리에 다른 배가 떠 있으면 다른 자리로", async () => {
    const { s, a, c, t, deck } = await twoBoats();
    expect(yachtBoatsTouch(g, deck("a").sail!.pose, g, deck("c").sail!.pose, 20)).toBe(false);
    // c가 a 칸 시작 자리에 와 서 있다 → a가 귀항했다 다시 나가면 다른 자리
    s.core.message(a, send({ t: "yRet", s: 1 }), t + 100);
    const home = t + 100 + YACHT_RETURN_T.short.end * 1000 + 50;
    s.core.tick(home);
    deck("c").sail!.pose = { ...openSeaStart(A) };
    // 12/10 [귀항]으로 정박하면 모두 내리니 다시 탄다
    s.core.message(a, board("a", A), home + 50);
    await flush();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), home + 100);
    // 출항 중 표에 그 자리 (st) — 화면이 물보라 뒤 같은 자리에 둔다
    const sl = last(c, "yachts")!.b.find((e) => e.id === yid("a"))!.sl!;
    expect(sl.ph).toBe("depart");
    expect(sl.st).toBeDefined();
    s.core.tick(home + 100 + YACHT_DEPART_T.short.end * 1000 + 50);
    const pa = deck("a").sail!.pose;
    expect(deck("a").sail!.ph).toBe("sail");
    expect({ x: pa.x, y: pa.y }).toEqual({ x: sl.st![0], y: sl.st![1] });
    expect(openSeaOk(g, pa)).toBe(true);
    expect(yachtBoatsTouch(g, pa, g, deck("c").sail!.pose, 20)).toBe(false);
  });

  it("어군은 배마다 따로: 내 배 사람에게만 · 다른 배 바로 밑엔 생기지 않는다", async () => {
    const { a, b, c, d, deck } = await twoBoats();
    const ga = decodeSchools(last(a, "yGr")!.g)!;
    const gc = decodeSchools(last(c, "yGr")!.g)!;
    expect(all(a, "yGr").every((e) => e.id === yid("a"))).toBe(true);
    expect(all(b, "yGr").every((e) => e.id === yid("a"))).toBe(true);
    expect(all(c, "yGr").every((e) => e.id === yid("c"))).toBe(true);
    expect(last(d, "yGr")).toBeUndefined();
    expect(ga.map((x) => x.k)).toHaveLength(6);
    expect(gc.map((x) => x.k)).toHaveLength(6);
    // a 어군이 생길 때 c 배가 이미 떠 있었다면 그 밑은 비운다 (둘 다 같은 시각에 나왔으면 먼저 넘어간 쪽만 — 나중 배 것을 본다)
    const pa = deck("a").sail!.pose;
    const pc = deck("c").sail!.pose;
    const later = deck("c").sail!.os!.g;
    for (const s0 of later) expect(Math.hypot(s0.x - pa.x, (s0.y - pa.y) * 1.6)).toBeGreaterThanOrEqual(OPEN_SEA_SCHOOL_BOAT_CLEAR);
    void pc;
  });

  it("부딪히면 튕긴다: 두 배 끝자리를 바닷가 모두에게 (yBump) · 닻 배는 덜 밀림 · 미끄러지는 동안 주인 자리는 받지 않는다", async () => {
    const { s, a, c, d, t, deck } = await twoBoats();
    const pa = deck("a").sail!.pose;
    // c는 a 오른쪽 6px에 닻을 내리고 서 있다
    deck("c").sail!.pose = parkRight(pa, 6);
    s.core.message(c, send({ t: "yAnc", on: true }), t + 50);
    expect(deck("c").sail!.anc).toBe(true);
    const c0 = { ...deck("c").sail!.pose };
    for (const x of [a, c, d]) x.out.length = 0;
    // a가 오른쪽으로 들이받는다 (125ms에 12px)
    deck("a").sail!.at = t + 400;
    s.core.message(a, send({ t: "yDrv", x: pa.x + 12, y: pa.y, f: 1 }), t + 525);
    const ev = last(d, "yBump")!;
    expect(ev).toBeDefined();
    expect(last(a, "yBump")).toEqual(ev);
    expect(last(c, "yBump")).toEqual(ev);
    const ea = ev.p.find((q) => q[0] === yid("a"))!;
    const ec = ev.p.find((q) => q[0] === yid("c"))!;
    expect(ea[1]).toBeLessThan(pa.x + 12);
    expect(ec[1]).toBeGreaterThan(c0.x);
    expect(ec[1] - c0.x).toBeLessThan(pa.x + 12 - ea[1]);
    expect(deck("a").sail!.pose.x).toBe(ea[1]);
    expect(deck("c").sail!.pose.x).toBe(ec[1]);
    expect(deck("c").sail!.anc).toBe(true);
    expect(yachtBoatsTouch(g, deck("a").sail!.pose, g, deck("c").sail!.pose)).toBe(false);
    expect(ev.ms).toBeGreaterThanOrEqual(500);
    expect(ev.ms).toBeLessThanOrEqual(800);
    // 미끄러지는 동안 온 운전은 받지 않고 고치지도 않는다 (yFix 없음)
    const before = { ...deck("a").sail!.pose };
    s.core.message(a, send({ t: "yDrv", x: before.x + 5, y: before.y, f: 1 }), t + 600);
    expect(deck("a").sail!.pose).toEqual(before);
    expect(last(a, "yFix")).toBeUndefined();
    // 끝나면 다시 받는다
    s.core.message(a, send({ t: "yDrv", x: before.x - 5, y: before.y, f: 1 }), t + 525 + ev.ms + 50);
    expect(deck("a").sail!.pose.x).toBeCloseTo(before.x - 5, 1);
  });

  it("한쪽이 귀항해도 다른 쪽은 먼바다 그대로", async () => {
    const { s, a, c, t, deck, sid } = await twoBoats();
    s.core.message(a, send({ t: "yRet", s: 1 }), t + 100);
    s.core.tick(t + 100 + YACHT_RETURN_T.short.end * 1000 + 50);
    // 12/10 [귀항]으로 정박 → 모두 부잔교로 (배는 닫힌다)
    expect(s.core.yachtDecks.byYacht(yid("a"))).toBeUndefined();
    expect(deck("c").sail!.ph).toBe("sail");
    expect(inOpenSea(deck("c").sail!.pose.x, deck("c").sail!.pose.y)).toBe(true);
    expect(s.core.roster().find((r) => r.visitorId === "c")!.yacht).toBeDefined();
    void sid;
    void c;
  });

  it("연안에서도 같은 규칙으로 튕긴다", async () => {
    const { s, a, c, d, t, deck } = await twoBoats("coast");
    const pa = deck("a").sail!.pose;
    const pc = parkRight(pa, 5);
    expect(yachtCoastOk(g, pc)).toBe(true);
    deck("c").sail!.pose = pc;
    for (const x of [a, c, d]) x.out.length = 0;
    deck("a").sail!.at = t;
    s.core.message(a, send({ t: "yDrv", x: pa.x + 12, y: pa.y, f: 1 }), t + 125);
    const ev = last(d, "yBump");
    expect(ev).toBeDefined();
    expect(yachtCoastOk(g, deck("a").sail!.pose) && yachtCoastOk(g, deck("c").sail!.pose)).toBe(true);
    expect(yachtBoatsTouch(g, deck("a").sail!.pose, g, deck("c").sail!.pose)).toBe(false);
  });
  it("12/14 뱃머리 끝에 선 손님: 배끼리 부딪히고 돌아도 걷는 칸 안 · 배에서 안 내려지고 펫도 안 탄다 (운영자 신고)", async () => {
    const { s, a, b, c, t, deck, sid } = await twoBoats();
    // 손님 b가 고물에서 뱃머리 끝까지 걸어간 뒤, 끝에서 앞·위·아래로 계속 비빈다 (배 기준 좌표)
    let tip = { x: g.board.x + 6, y: g.board.y };
    let now = t + 50;
    let seq = 0;
    const walk = (x: number, y: number) => {
      s.core.message(b, encodeMove({ x: encodeYachtRel(x), y: encodeYachtRel(y), state: STATE.walk, dir: DIR.right, seq: seq++ }), now);
      now += 40;
    };
    for (let i = 0; i < g.iv.length; i++) {
      const sp = g.iv[i];
      if (!sp.length) continue;
      const x = g.x0 + i;
      if (x <= tip.x) continue;
      tip = { x, y: Math.round((sp[0] + sp[sp.length - 1]) / 2) };
      walk(tip.x, tip.y);
    }
    for (let k = 0; k < 8; k++) walk(tip.x + 4, tip.y + (k % 2 ? 5 : -5));
    const onWalk = () => {
      const r = s.core.yachtRelOf(sid("b"))!;
      return yachtArtWalkable(g, r.x, r.y);
    };
    expect(s.core.yachtRelOf(sid("b"))!.x).toBeGreaterThan(g.x0 + g.iv.length - 8);
    expect(onWalk()).toBe(true);
    // 선장 a가 오른쪽(뱃머리 쪽)에 닻 내린 c를 들이받는다
    const pa = deck("a").sail!.pose;
    deck("c").sail!.pose = parkRight(pa, 6);
    s.core.message(c, send({ t: "yAnc", on: true }), now);
    for (const x of [a, b, c]) x.out.length = 0;
    deck("a").sail!.at = now;
    now += 125;
    s.core.message(a, send({ t: "yDrv", x: pa.x + 12, y: pa.y, f: 1 }), now);
    expect(last(b, "yBump")).toBeDefined();
    for (let k = 0; k < 4; k++) walk(tip.x + 4, tip.y + (k % 2 ? 5 : -5));
    expect(onWalk()).toBe(true);
    // 튕김이 끝난 뒤 뱃머리를 돌린다 (서쪽)
    now += 1_000;
    const p2 = deck("a").sail!.pose;
    s.core.message(a, send({ t: "yDrv", x: p2.x - 3, y: p2.y, f: -1 }), now);
    s.core.tick(now + 100);
    for (let k = 0; k < 4; k++) walk(tip.x + 4, tip.y + (k % 2 ? 5 : -5));
    s.core.tick(now + 400);
    expect(deck("a").sail!.pose.f).toBe(-1);
    expect(onWalk()).toBe(true);
    // 배에서 안 내려졌다 (표·yOut) · 타는 펫도 안 탔다
    expect(deck("a").on).toContain("b");
    expect(last(b, "yOut")).toBeUndefined();
    expect(all(b, "ride").some((e) => e.on)).toBe(false);
  });

  it("12/14 먼바다 손님이 [내려 달라고 하기] (선장 5분 비움) → 부잔교: 다른 배 사람에게 새 자리를 배 표보다 먼저 (물 위 갑판 자리에 맨몸·탈것으로 안 남게)", async () => {
    const { s, a, b, c, d, t, deck, sid } = await twoBoats();
    deck("a").sail!.ctl = t - YACHT_IDLE_FREE_MS - 10;
    for (const x of [a, b, c, d]) x.out.length = 0;
    s.core.message(b, send({ t: "yAsk" }), t + 100);
    expect(last(b, "yOut")).toMatchObject({ why: "idle", ...front(A) });
    // 다른 배 선장 c (먼바다): 틱을 기다리지 않고 바로 부잔교 자리 SNAPSHOT → 그다음 배 표
    expect(outOrder(c, sid("b")).slice(0, 2)).toEqual(["snap", "roster"]);
    const e = c.out.filter((x): x is ArrayBuffer => typeof x !== "string").flatMap((x) => decodeSnapshot(x)!.entries).find((q) => q.sid === sid("b"))!;
    expect({ x: e.x, y: e.y }).toEqual(front(A));
    expect(inOpenSea(e.x, e.y)).toBe(false);
    // 같은 배에 남은 선장 a도 (먼바다 방)
    expect(outOrder(a, sid("b"))[0]).toBe("snap");
    // 바닷가 구경꾼 d는 예전처럼 다음 틱에
    expect(snapSids(d)).not.toContain(sid("b"));
    s.core.tick(t + 200);
    expect(snapSids(d)).toContain(sid("b"));
  });

  it("12/14 선장 [내려 주기]로 먼바다 손님을 부잔교로 보내도 같다", async () => {
    const { s, a, b, c, t, sid } = await twoBoats();
    for (const x of [a, b, c]) x.out.length = 0;
    s.core.message(a, send({ t: "yOff", sid: sid("b") }), t + 100);
    expect(last(b, "yOut")).toMatchObject({ why: "kick", ...front(A) });
    expect(outOrder(c, sid("b")).slice(0, 2)).toEqual(["snap", "roster"]);
  });

  it("12/14 정박 중 [내리기]는 예전 그대로: 먼바다 사람에게 따로 보내지 않고, 바닷가 사람은 다음 틱에 부잔교 자리", async () => {
    const { s, a, b, c, d, t, deck, sid } = await twoBoats("open", false);
    expect(deck("a").sail).toBeFalsy();
    expect(inOpenSea(deck("c").sail!.pose.x, deck("c").sail!.pose.y)).toBe(true);
    for (const x of [a, b, c, d]) x.out.length = 0;
    s.core.message(b, send({ t: "yOff" }), t + 100);
    expect(last(b, "yOut")).toMatchObject({ why: "self", ...front(A) });
    expect(snapSids(c)).not.toContain(sid("b"));
    expect(snapSids(d)).not.toContain(sid("b"));
    s.core.tick(t + 200);
    expect(snapSids(d)).toContain(sid("b"));
    expect(snapSids(c)).not.toContain(sid("b"));
  });
});
