import { AVATAR_COLORS, DIR, STATE, encodeEvent, encodeMove, marinaBerth, yachtDock, yachtFurnSeatId, yachtToWorld, type C2S, type Grant, type S2C, type StateId } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";

// 12/9 요트 갑판 가구 자리 (선박용품점 가구에 앉기·눕기): 탄 사람만 · 그 배 그림 상자 안만 · 한 자리 한 명 · 자세가 남에게도 보인다

type Conn = { id: string; out: (string | ArrayBuffer)[] };
const B = 4;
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
    yachtFriend: async () => ({ why: "nf" as const }),
    yachtDeliver: async () => false,
  };
  core = new ChannelCore<Conn>({ capacity: 20, graceMs: 20_000 }, host);
  const join = (id: string, spawn = front(B), now = 1000) => {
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
const move = (x: number, y: number, state: StateId = STATE.walk) => encodeMove({ x, y, state, dir: DIR.down, seq: 0 });
const board = (v: string) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: `y_${v}`.padEnd(12, "0").slice(0, 12), ch: 1, b: B, tier: 2, d: "catamaran", nm: "달물결호", exp: 9e9 }) });

describe("12/9 요트 갑판 가구 자리", () => {
  it("탄 사람만 앉고, 한 자리 한 명, 배 상자 밖·다른 칸 id는 거절", async () => {
    const s = setup();
    const a = s.join("a");
    s.core.message(a, board("a"), 1500);
    await flush();
    const d = yachtDock(B, "catamaran", 2)!;
    const w = yachtToWorld(d, d.g.hb.x + 30, d.g.hb.y + 12);
    const sofa = yachtFurnSeatId(B, w.x, w.y, "c", DIR.down);
    const bed = yachtFurnSeatId(B, w.x + 14, w.y, "l", DIR.down);
    // 안 탄 사람은 거절
    const c = s.join("c");
    s.core.message(c, move(w.x, w.y), 1900);
    s.core.message(c, send({ t: "sit", seatId: sofa }), 2000);
    expect(last(c, "seatDenied")).toEqual({ t: "seatDenied", seatId: sofa });
    // 주인은 앉는다 → sitChair로 보인다
    s.core.message(a, move(w.x, w.y), 2100);
    s.core.message(a, send({ t: "sit", seatId: sofa }), 2200);
    expect(last(a, "seat")).toMatchObject({ seatId: sofa, sid: 1 });
    // 눕기(해먹 자세)로 옮기기
    s.core.message(a, move(w.x + 14, w.y), 2300);
    s.core.message(a, send({ t: "sit", seatId: bed }), 2400);
    expect(last(a, "seat")).toMatchObject({ seatId: bed, sid: 1 });
    // 배 상자 밖 · 다른 칸 id
    const far = yachtFurnSeatId(B, w.x + 400, w.y, "c", DIR.down);
    s.core.message(a, send({ t: "sit", seatId: far }), 2500);
    expect(last(a, "seatDenied")).toEqual({ t: "seatDenied", seatId: far });
    const other = yachtFurnSeatId(B + 1, w.x, w.y, "c", DIR.down);
    s.core.message(a, send({ t: "sit", seatId: other }), 2600);
    expect(last(a, "seatDenied")).toEqual({ t: "seatDenied", seatId: other });
  });
});
