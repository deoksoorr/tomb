import {
  AVATAR_COLORS,
  DINGHY_SAIL_LIMIT_MS,
  DINGHY_STAY_ADD_MS,
  YACHT_BACK_WARN_MS,
  YACHT_DEPART_T,
  YACHT_SAIL_LIMIT_MS,
  encodeEvent,
  marinaBerth,
  openSeaStart,
  yachtBoardPoint,
  yachtDock,
  yachtHelmSpot,
  yachtRiders,
  type C2S,
  type Grant,
  type S2C,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";
import { YachtDecks } from "./yachts";

// 12/16 운영자 1인 쪽배 (protocol dinghy): 요트 표에 같이 있지만 1인·초대 없음·먼바다만·2시간 자동 귀항(+2시간 머물기)

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const D = 11; // 쪽배 1번 칸
const Y = 6; // 같은 채널 요트 칸 (옛 9번 자리 바로 위)
const front = (b: number) => ({ ...marinaBerth(b)!.front });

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
  const join = (id: string, spawn = front(D), now = 1000) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: `${id}님`, color: AVATAR_COLORS[0], channel: 1, spawn, look: [], body: "hood", sea: true, map: "sea", known: "sea" };
    core.join(c, t, now);
    return c;
  };
  return { core, join };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const last = <T extends S2C["t"]>(c: Conn, t: T) => events(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t).at(-1);
const send = (m: C2S) => encodeEvent(m);
const did = (v: string) => `d_${v}`.padEnd(12, "0").slice(0, 12);
const yid = (v: string) => `y_${v}`.padEnd(12, "0").slice(0, 12);
const boardDinghy = (v: string, b = D, d = "skiff") => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: did(v), ch: 1, b, tier: 1, d, nm: "작은배", exp: 9e9 }) });
const boardYacht = (v: string, b = Y) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: yid(v), ch: 1, b, tier: 1, d: "modern", nm: "달물결호", exp: 9e9 }) });

async function aboard() {
  const s = setup();
  const a = s.join("a");
  s.core.message(a, boardDinghy("a"), 1500);
  await flush();
  expect(last(a, "yIn")).toBeDefined();
  return { s, a };
}

describe("12/16 쪽배 (실시간 서버)", () => {
  it("1인 정원 · 초대는 「solo」로 거절 (친구를 찾기 전에)", async () => {
    const { s, a } = await aboard();
    expect(yachtRiders("skiff", 1)).toBe(1);
    s.core.message(a, send({ t: "yInv", k: "bbbbbbbbbbbbbbbb" }), 2000);
    await flush();
    expect(last(a, "yInvR")).toMatchObject({ ok: false, why: "solo" });
    // 표에 초대가 남지 않는다 · 누가 와도 못 탄다 (초대 없음 → noInvite, 있어도 full)
    expect(s.core.yachtDecks.byYacht(did("a"))!.inv.size).toBe(0);
    const d = new YachtDecks();
    d.board("o", "o님", { id: "d1", b: D, tier: 1, d: "lograft", nm: "" });
    d.byYacht("d1")!.inv.set("g", 9e12);
    expect(d.canJoin("g", "d1", 1000)).toBe("full");
    expect(d.canInvite("o", "g", 1000)).toBe("solo");
  });

  it("12/17 오르면 가운데 자리(키 = 낚시 자리)에 선다 · 정박 중 그 자리 낚시(키 자리)는 주인이 앉는다", async () => {
    const { s, a } = await aboard();
    const k = yachtDock(D, "skiff", 1)!;
    const at = yachtBoardPoint(k);
    const sp = yachtHelmSpot(k);
    const yin = last(a, "yIn")!;
    expect(Math.hypot(yin.x - sp.x, yin.y - sp.y)).toBeLessThanOrEqual(1.5);
    expect(Math.hypot(at.x - sp.x, at.y - sp.y)).toBeLessThanOrEqual(1);
    s.core.message(a, send({ t: "sit", seatId: sp.id }), 2000);
    await flush();
    expect(events(a)).toContainEqual(expect.objectContaining({ t: "seat", seatId: sp.id, sid: expect.any(Number) }));
  });

  it("12/17 연안 출항 허용 (칸에서 바로 운전) · [먼바다로]·[연안으로] · 먼바다 출항 → 먼바다 시작 자리", async () => {
    const { s, a } = await aboard();
    s.core.message(a, send({ t: "ySail", m: "coast" }), 3000);
    expect(last(a, "ySailNo")).toBeUndefined();
    expect(s.core.yachtDecks.byYacht(did("a"))!.sail).toMatchObject({ m: "coast", ph: "sail" });
    // 연안에서 [먼바다로]
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3500);
    expect(s.core.yachtDecks.byYacht(did("a"))!.sail).toMatchObject({ m: "open", ph: "depart" });
    s.core.tick(3500 + YACHT_DEPART_T.short.end * 1000 + 100);
    const s2 = s.core.yachtDecks.byYacht(did("a"))!.sail!;
    expect(s2.ph).toBe("sail");
    expect(s2.m).toBe("open");
    // 쪽배 칸 시작 자리는 요트 칸 자리와 따로 (13~16번 자리 줄)
    expect(s2.pose.y).toBe(openSeaStart(D).y);
    // 먼바다에서 [연안으로]
    s.core.message(a, send({ t: "ySail", m: "coast", s: 1 }), 9000);
    expect(last(a, "ySailNo")).toBeUndefined();
    expect(s.core.yachtDecks.byYacht(did("a"))!.sail).toMatchObject({ m: "coast", ph: "depart" });
  });

  it("자동 귀항 2시간 · 5분 전부터 [좀 더 머물기] +2시간 (요트는 4시간 그대로)", async () => {
    const { s, a } = await aboard();
    const t0 = 3000;
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), t0);
    const deck = s.core.yachtDecks.byYacht(did("a"))!;
    expect(DINGHY_SAIL_LIMIT_MS).toBe(2 * 3_600_000);
    expect(deck.sail!.dl).toBe(t0 + DINGHY_SAIL_LIMIT_MS);
    // 너무 이르면 안 늘어난다
    s.core.message(a, send({ t: "yStay" }), t0 + 60_000);
    expect(deck.sail!.dl).toBe(t0 + DINGHY_SAIL_LIMIT_MS);
    s.core.tick(t0 + YACHT_DEPART_T.short.end * 1000 + 100);
    const soon = t0 + DINGHY_SAIL_LIMIT_MS - YACHT_BACK_WARN_MS + 1000;
    s.core.message(a, send({ t: "yStay" }), soon);
    expect(deck.sail!.dl).toBe(t0 + DINGHY_SAIL_LIMIT_MS + DINGHY_STAY_ADD_MS);
    // 같은 채널 요트는 4시간
    const b = s.join("b", front(Y), 4000);
    s.core.message(b, boardYacht("b"), 4100);
    await flush();
    s.core.message(b, send({ t: "ySail", m: "open", s: 1 }), 5000);
    expect(s.core.yachtDecks.byYacht(yid("b"))!.sail!.dl).toBe(5000 + YACHT_SAIL_LIMIT_MS);
  });

  it("2시간이 지나면 저절로 귀항 시작 (au)", async () => {
    const { s, a } = await aboard();
    s.core.message(a, send({ t: "ySail", m: "open", s: 1 }), 3000);
    s.core.tick(3000 + YACHT_DEPART_T.short.end * 1000 + 100);
    s.core.tick(3000 + DINGHY_SAIL_LIMIT_MS + 50);
    const sl = s.core.yachtDecks.byYacht(did("a"))!.sail!;
    expect(sl.ph).toBe("return");
    expect(sl.au).toBe(true);
  });

  it("같은 채널 요트·쪽배는 배 id·칸이 따로 — 각 칸에서 제 배로 잡힌다 (요트 선장 판정·탑승 대상이 섞이지 않는다)", () => {
    const d = new YachtDecks();
    d.board("a", "a님", { id: yid("a"), b: Y, tier: 1, d: "modern", nm: "" });
    d.board("b", "b님", { id: did("b"), b: D, tier: 1, d: "sloop", nm: "" });
    expect(d.atBerth(Y)!.id).toBe(yid("a"));
    expect(d.atBerth(D)!.id).toBe(did("b"));
    expect(d.deckOf("a")!.d).toBe("modern");
    expect(d.deckOf("b")!.d).toBe("sloop");
    // 요트는 초대가 되고 쪽배는 안 된다
    expect(d.canInvite("a", "c", 1000)).toBeNull();
    expect(d.canInvite("b", "c", 1000)).toBe("solo");
    // 해변 계류장 칸(15)도 같은 규칙
    d.board("e", "e님", { id: did("e"), b: 15, tier: 1, d: "skiff", nm: "" });
    expect(d.canInvite("e", "c", 1000)).toBe("solo");
  });
});
