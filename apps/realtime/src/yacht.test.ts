import {
  AVATAR_COLORS,
  CLOSE,
  DIR,
  STATE,
  YACHT_INVITE_MS,
  encodeEvent,
  clampYachtDeck,
  encodeMove,
  marinaBerth,
  onYachtDeck,
  yachtArtWalkable,
  yachtToArt,
  yachtToWorld,
  yachtDock,
  yachtSeatId,
  yachtSeatSpots,
  type C2S,
  type Grant,
  type S2C,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";
import { personOf } from "./people";
import { YachtDecks } from "./yachts";

// 12/9 달물결 마리나 요트 1차: 주인 타기 · 친구 초대 · 인원 · 내리기 · 주인 끊김 귀환 · 친구 위치는 부잔교 · 갑판 낚시 자리

type Conn = { id: string; out: (string | ArrayBuffer)[] };

const B = 4; // 손가락 A 동쪽 첫 칸 (E — 뒤집지 않음)
const W = 2; // 손가락 A 서쪽 둘째 칸 (W — 뒤집음)
const front = (b: number) => ({ ...marinaBerth(b)!.front });

function setup(o: { friends?: Record<string, { to: string; name: string } | "off" | "nf">; ch?: number } = {}) {
  const saved: { yachts?: unknown } = {};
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
    channelNo: () => o.ch ?? 1,
    yachtsChanged: (snap) => void (saved.yachts = snap),
    yachtFriend: async (_from, key) => {
      const f = o.friends?.[key];
      if (!f || f === "nf") return { why: "nf" as const };
      if (f === "off") return { why: "off" as const };
      return { ...f, ch: 1 };
    },
    yachtDeliver: async (_ch, to, msg) => core.yachtInviteDeliver(to, msg),
  };
  core = new ChannelCore<Conn>({ capacity: 20, graceMs: 20_000 }, host);
  const join = (id: string, spawn = front(B), now = 1000, look: string[] = []) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: `${id}님`, color: AVATAR_COLORS[0], channel: o.ch ?? 1, spawn, look, body: "hood", sea: true, map: "sea", known: "sea" };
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
const board = (v: string, b = B, tier = 1, d = "modern", ch = 1) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id: yid(v), ch, b, tier, d, nm: "달물결호", exp: 9e9 }) });

/** 주인 a가 칸 b 앞에 들어와 배에 오른다 */
async function ownerAboard(s: ReturnType<typeof setup>, b = B, tier = 1) {
  const a = s.join("a", front(b));
  s.core.message(a, board("a", b, tier), 1500);
  await flush();
  return a;
}

/** a가 key로 초대 → 받는 사람 conn에 yInvite */
async function invite(s: ReturnType<typeof setup>, a: Conn, key: string, now = 2000) {
  s.core.message(a, send({ t: "yInv", k: key }), now);
  await flush();
  await flush();
}

describe("12/9 요트 타기 (주인)", () => {
  it("칸 앞 부잔교에서 증서로 오르면 갑판 오르는 곳으로 · 바닷가 사람에게 배 표", async () => {
    const s = setup();
    const watcher = s.join("w", { x: 236, y: 880 });
    const a = await ownerAboard(s);
    const yin = last(a, "yIn")!;
    expect(yin).toMatchObject({ id: yid("a"), own: true });
    const d = yachtDock(B, "modern", 1)!;
    expect(onYachtDeck(d, yin.x, yin.y)).toBe(true);
    const p = s.core.peer(2)!;
    expect({ x: p.x, y: p.y }).toEqual({ x: yin.x, y: yin.y });
    expect(last(watcher, "yachts")!.b).toEqual([{ id: yid("a"), b: B, tier: 1, d: "modern", nm: "달물결호", ow: "a님", o: 2, on: [2] }]);
    expect(s.saved.yachts).toHaveLength(1);
  });
  it("칸 앞이 아니면 못 오른다 (far) · 다른 채널 증서는 none", async () => {
    const s = setup();
    const a = s.join("a", { x: 236, y: 880 });
    s.core.message(a, board("a"), 1500);
    await flush();
    expect(last(a, "yDeny")).toEqual({ t: "yDeny", why: "far" });
    const c = s.join("c", front(B));
    s.core.message(c, board("c", B, 1, "modern", 2), 1500);
    await flush();
    expect(last(c, "yDeny")).toEqual({ t: "yDeny", why: "none" });
  });
  it("서쪽 칸은 뒤집어 놓아도 갑판 위에 선다", async () => {
    const s = setup();
    const a = await ownerAboard(s, W, 3);
    const yin = last(a, "yIn")!;
    expect(onYachtDeck(yachtDock(W, "modern", 3)!, yin.x, yin.y)).toBe(true);
  });
  it("갑판 밖으로 걸으면 갑판 안으로 되돌린다", async () => {
    const s = setup();
    const a = await ownerAboard(s);
    const yin = last(a, "yIn")!;
    s.core.message(a, move(yin.x + 4, yin.y - 200), 2000);
    const p = s.core.peer(1)!;
    expect(onYachtDeck(yachtDock(B, "modern", 1)!, p.x, p.y)).toBe(true);
  });
  it("12/11 파티보트 1단계 6번 칸: 키를 지나 뱃머리 끝까지 걸어도 서버가 보낸 자리를 그대로 받는다 (튕김 없음)", async () => {
    const s = setup();
    const a = s.join("a", front(6));
    s.core.message(a, send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: "a", id: yid("a"), ch: 1, b: 6, tier: 1, d: "party", nm: "달빛", exp: 9e9 }) }), 1500);
    await flush();
    const d = yachtDock(6, "party", 1)!;
    const g = d.g;
    const yin = last(a, "yIn")!;
    // 화면처럼 한 프레임 1.6px씩 뱃머리 쪽(그림 +x)으로, 키 줄(y = 키)을 따라 — 막히면 화면 되돌림(clampYachtDeck)
    let p = { x: yin.x, y: yin.y };
    const path: { x: number; y: number }[] = [];
    const toward = (ax: number, ay: number, frames: number) => {
      for (let f = 0; f < frames; f++) {
        const a0 = yachtToArt(d, p.x, p.y);
        const dx = ax - a0.x;
        const dy = ay - a0.y;
        const n = Math.hypot(dx, dy);
        if (n < 1) break;
        const w = yachtToWorld(d, a0.x + (dx / n) * 1.6, a0.y + (dy / n) * 1.6);
        p = onYachtDeck(d, w.x, w.y) ? w : clampYachtDeck(d, w.x, w.y, p.x, p.y);
        path.push({ x: Math.round(p.x), y: Math.round(p.y) });
      }
    };
    toward(g.helm.x - 20, g.helm.y, 200);
    toward(g.helm.x + 12, g.helm.y, 40);
    // 뱃머리 끝 줄까지: 걷는 칸 위 가장 짧은 길 (소파 등받이는 둘러 간다) — 한 칸씩
    const bowX = g.x0 + g.iv.length - 1;
    const walkable = (x: number, y: number) => yachtArtWalkable(g, x, y);
    const a0 = yachtToArt(d, p.x, p.y);
    const start = `${Math.round(a0.x)},${Math.round(a0.y)}`;
    const prev = new Map<string, string | null>([[start, null]]);
    const queue = [start];
    let goal: string | null = null;
    while (queue.length && !goal) {
      const k = queue.shift()!;
      const [x, y] = k.split(",").map(Number);
      if (x === bowX) goal = k;
      for (const [dx, dy] of [[1, 0], [0, -1], [0, 1], [-1, 0]]) {
        const nk = `${x + dx},${y + dy}`;
        if (prev.has(nk) || !walkable(x + dx, y + dy)) continue;
        prev.set(nk, k);
        queue.push(nk);
      }
    }
    expect(goal).not.toBeNull();
    const route: string[] = [];
    for (let k: string | null = goal; k && k !== start; k = prev.get(k) ?? null) route.unshift(k);
    for (const k of route) {
      const [x, y] = k.split(",").map(Number);
      p = yachtToWorld(d, x, y);
      path.push({ x: Math.round(p.x), y: Math.round(p.y) });
    }
    let t = 2000;
    for (const q of path) {
      s.core.message(a, move(q.x, q.y), (t += 100));
      const sp = s.core.peer(1)!;
      expect({ x: sp.x, y: sp.y }).toEqual(q);
    }
  });
  it("안 탄 사람이 배가 있는 칸 안으로 오면 부잔교로 (guard)", async () => {
    const s = setup();
    const a = await ownerAboard(s);
    const b = s.join("b", front(B));
    const yin = last(a, "yIn")!;
    s.core.message(b, move(yin.x, yin.y), 2000);
    expect(last(b, "yOut")).toMatchObject({ id: yid("a"), why: "guard", ...front(B) });
  });
});

describe("12/9 요트 초대", () => {
  const KEY_B = "bbbbbbbbbbbbbbbb";
  it("주인이 배 위에서 친구를 초대하면 친구에게 알림 · 주인에게 결과", async () => {
    const s = setup({ friends: { [KEY_B]: { to: "b", name: "b님" } } });
    const a = await ownerAboard(s);
    const b = s.join("b", { x: 236, y: 880 });
    await invite(s, a, KEY_B);
    expect(last(b, "yInvite")).toMatchObject({ y: yid("a"), ch: 1, b: B, from: "a님", nm: "달물결호" });
    expect(last(b, "yInvite")!.exp).toBe(2000 + YACHT_INVITE_MS);
    expect(last(a, "yInvR")).toEqual({ t: "yInvR", ok: true, name: "b님" });
    // 초대도 저장된다 (DO가 잠들었다 깨도 받는 사람이 탈 수 있게)
    const t2 = new YachtDecks();
    t2.restore(JSON.parse(JSON.stringify(s.saved.yachts)));
    expect(t2.canJoin("b", yid("a"), 2500)).toBeNull();
  });
  it("배에 없으면 초대 못 함 · 친구가 아니거나 접속 안 했으면 까닭", async () => {
    const s = setup({ friends: { cccccccccccccccc: "off" } });
    const a = s.join("a", front(B));
    await invite(s, a, "bbbbbbbbbbbbbbbb");
    expect(last(a, "yInvR")).toEqual({ t: "yInvR", ok: false, why: "notAboard" });
    s.core.message(a, board("a"), 1500);
    await flush();
    await invite(s, a, "bbbbbbbbbbbbbbbb", 3000);
    expect(last(a, "yInvR")).toEqual({ t: "yInvR", ok: false, why: "nf" });
    await invite(s, a, "cccccccccccccccc", 5000);
    expect(last(a, "yInvR")).toEqual({ t: "yInvR", ok: false, why: "off" });
  });
  it("초대 없이는 못 탄다 · 초대받으면 칸 앞에서 탄다 · 칸 앞이 아니면 far", async () => {
    const s = setup({ friends: { [KEY_B]: { to: "b", name: "b님" } } });
    const a = await ownerAboard(s);
    const b = s.join("b", { x: 236, y: 880 });
    s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2000);
    expect(last(b, "yDeny")).toEqual({ t: "yDeny", why: "noInvite" });
    await invite(s, a, KEY_B, 2100);
    s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2700);
    expect(last(b, "yDeny")).toEqual({ t: "yDeny", why: "far" });
    s.core.message(b, send({ t: "warp", ...front(B) }), 3000);
    s.core.message(b, send({ t: "yJoin", y: yid("a") }), 3500);
    const yin = last(b, "yIn")!;
    expect(yin.own).toBeUndefined();
    expect(onYachtDeck(yachtDock(B, "modern", 1)!, yin.x, yin.y)).toBe(true);
    expect(last(a, "yachts")!.b[0].on).toEqual([1, 2]);
  });
  it("인원 3명(1단계)이 차면 초대 잠금 (full)", async () => {
    const keys = { k1: "1111111111111111", k2: "2222222222222222", k3: "3333333333333333" };
    const s = setup({ friends: { [keys.k1]: { to: "b", name: "b님" }, [keys.k2]: { to: "c", name: "c님" }, [keys.k3]: { to: "d", name: "d님" } } });
    const a = await ownerAboard(s);
    let t = 2000;
    for (const [v, k] of [["b", keys.k1], ["c", keys.k2]] as const) {
      const g = s.join(v, front(B));
      await invite(s, a, k, (t += 1500));
      s.core.message(g, send({ t: "yJoin", y: yid("a") }), (t += 100));
      expect(last(g, "yIn")).toBeDefined();
    }
    s.join("d", front(B));
    await invite(s, a, keys.k3, (t += 1500));
    expect(last(a, "yInvR")).toEqual({ t: "yInvR", ok: false, why: "full" });
  });
});

describe("12/9 요트 내리기", () => {
  const KEY_B = "bbbbbbbbbbbbbbbb";
  async function two() {
    const s = setup({ friends: { [KEY_B]: { to: "b", name: "b님" } } });
    const a = await ownerAboard(s);
    const b = s.join("b", front(B));
    await invite(s, a, KEY_B, 2000);
    s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2500);
    return { s, a, b };
  }
  it("손님은 정박 중에 스스로 내린다 (부잔교로)", async () => {
    const { s, b } = await two();
    s.core.message(b, send({ t: "yOff" }), 3000);
    expect(last(b, "yOut")).toMatchObject({ why: "self", ...front(B) });
    expect(s.core.yachtDecks.deckOf("b")).toBeUndefined();
  });
  it("주인은 손님을 [내려 주기]로 부잔교에 · 손님은 남을 못 내린다", async () => {
    const { s, a, b } = await two();
    s.core.message(b, send({ t: "yOff", sid: 1 }), 3000);
    expect(last(a, "yOut")).toBeUndefined();
    s.core.message(a, send({ t: "yOff", sid: 2 }), 3100);
    expect(last(b, "yOut")).toMatchObject({ why: "kick", ...front(B) });
  });
  it("주인이 내리면 손님 모두 부잔교로 · 배 표가 빈다", async () => {
    const { s, a, b } = await two();
    s.core.message(a, send({ t: "yOff" }), 3000);
    expect(last(a, "yOut")).toMatchObject({ why: "self" });
    expect(last(b, "yOut")).toMatchObject({ why: "owner", ...front(B) });
    expect(last(b, "yachts")!.b).toEqual([]);
    expect(s.saved.yachts).toEqual([]);
  });
  it("주인 접속이 끊기면 유예 동안은 그대로, 유예가 끝나면 손님 모두 부잔교로", async () => {
    const { s, a, b } = await two();
    s.core.disconnect(a, 1006, 3000);
    expect(last(b, "yOut")).toBeUndefined();
    // 끊긴 주인 배에는 새로 못 탄다
    s.core.expire(3000 + 25_000);
    expect(last(b, "yOut")).toMatchObject({ why: "owner", ...front(B) });
  });
  it("12/17 주인이 채널을 옮기면(4014 CLOSE.SWITCH) 유예를 기다리지 않고 바로 손님 모두 부잔교로 · 배가 닫힌다", async () => {
    const { s, a, b } = await two();
    s.core.disconnect(a, CLOSE.SWITCH, 3000);
    expect(last(b, "yOut")).toMatchObject({ why: "owner", ...front(B) });
    expect(s.core.yachtDecks.deckOf("b")).toBeUndefined();
    expect(s.core.yachtDecks.deckOf("a")).toBeUndefined();
    // 옛 채널 자리는 유예로 남는다 (꽉 차 돌아오면 그 자리)
    expect(s.core.peer(1)).toBeDefined();
  });
  it("주인이 창을 닫으면(1000) 바로 손님 모두 부잔교로", async () => {
    const { s, a, b } = await two();
    s.core.disconnect(a, 1000, 3000);
    expect(last(b, "yOut")).toMatchObject({ why: "owner" });
  });
  it("손님이 다시 접속하면 부잔교에서 (갑판 자리로 들어와도)", async () => {
    const { s, b } = await two();
    const at = last(b, "yIn")!;
    s.core.disconnect(b, 1000, 3000);
    const b2 = s.join("b", { x: at.x, y: at.y }, 4000);
    expect(last(b2, "yOut")).toMatchObject({ why: "rejoin", ...front(B) });
  });
  it("순간이동: 탄 배 칸 안이면 갑판 안으로(그대로 탐), 칸 밖이면 내린 것으로", async () => {
    const { s, b } = await two();
    const box = marinaBerth(B)!.box;
    s.core.message(b, send({ t: "warp", x: box.x1 - 4, y: box.y0 + 2 }), 4000);
    expect(s.core.yachtDecks.deckOf("b")).toBeDefined();
    const p = s.core.peer(2)!;
    expect(onYachtDeck(yachtDock(B, "modern", 1)!, p.x, p.y)).toBe(true);
    s.core.message(b, send({ t: "warp", x: 236, y: 880 }), 9000);
    expect(s.core.yachtDecks.deckOf("b")).toBeUndefined();
  });
  it("손님이 다른 맵으로 가면 배에서 내린 것으로", async () => {
    const { s, b } = await two();
    s.core.message(b, send({ t: "map", m: "village", x: 500, y: 500 }), 3000);
    expect(s.core.yachtDecks.deckOf("b")).toBeUndefined();
  });
});

describe("12/12 요트에 탄 사람한테 운영자 순간이동 막기", () => {
  it("정박 중 갑판이어도 tpNo yacht · 운영자 자리 그대로 · 명단 줄에 yacht", async () => {
    const s = setup();
    await ownerAboard(s);
    const opAt = { x: front(B).x - 120, y: front(B).y };
    const op: Conn = { id: "op", out: [] };
    s.core.join(op, { visitorId: "op", name: "운영자", color: AVATAR_COLORS[0], channel: 1, spawn: opAt, look: [], body: "hood", sea: true, map: "sea", known: "sea", staff: true }, 1600);
    const a = s.core.roster().find((r) => r.visitorId === "a")!;
    const was = s.core.roster().find((r) => r.visitorId === "op")!;
    expect(personOf("a", { ch: 1, ...a })).toMatchObject({ yacht: true });
    s.core.message(op, send({ t: "tp", sid: a.sid, m: "sea", x: front(B).x + 16, y: front(B).y }), 3000);
    expect(events(op).filter((e) => e.t === "tpNo")).toEqual([{ t: "tpNo", why: "yacht" }]);
    expect(s.core.roster().find((r) => r.visitorId === "op")).toMatchObject({ x: was.x, y: was.y });
  });
});

describe("12/9 친구 위치 · 갑판 낚시 자리", () => {
  const KEY_B = "bbbbbbbbbbbbbbbb";
  it("탄 사람의 위치는 그 칸 앞 부잔교 + 배 (친구 창 [이동하기]가 배에 태우지 않게)", async () => {
    const s = setup();
    await ownerAboard(s);
    const r = s.core.roster().find((x) => x.visitorId === "a")!;
    expect({ x: r.x, y: r.y }).toEqual(front(B));
    expect(r.yacht).toEqual({ b: B, nm: "달물결호", n: 1, own: true });
  });
  it("탄 사람만 그 배 낚시 자리에 앉는다 · 내리면 자리를 놓는다", async () => {
    const s = setup({ friends: { [KEY_B]: { to: "b", name: "b님" } } });
    const a = await ownerAboard(s);
    const spots = yachtSeatSpots(yachtDock(B, "modern", 1)!);
    expect(spots).toHaveLength(3);
    // 안 탄 사람은 거절
    const c = s.join("c", front(B));
    s.core.message(c, send({ t: "sit", seatId: spots[0].id }), 2000);
    expect(last(c, "seatDenied")).toEqual({ t: "seatDenied", seatId: spots[0].id });
    // 주인은 앉는다
    s.core.message(a, move(spots[0].x, spots[0].y), 2100);
    s.core.message(a, send({ t: "sit", seatId: spots[0].id }), 2200);
    expect(last(a, "seat")).toMatchObject({ seatId: spots[0].id, sid: 1 });
    // 없는 자리 번호(1단계는 3자리)는 거절
    s.core.message(a, send({ t: "sit", seatId: yachtSeatId(B, 5) }), 2300);
    expect(last(a, "seatDenied")).toEqual({ t: "seatDenied", seatId: yachtSeatId(B, 5) });
    s.core.message(a, send({ t: "yOff" }), 3000);
    expect(last(a, "seat")).toMatchObject({ seatId: spots[0].id, sid: null });
  });
});

describe("12/10 요트 위에서는 타는 펫을 못 탄다", () => {
  const KEY_B = "bbbbbbbbbbbbbbbb";
  const rides = (c: Conn) => events(c).filter((e): e is Extract<S2C, { t: "ride" }> => e.t === "ride");
  it("펫을 탄 채로 E 탑승하면 내리고 모두에게 알린다 · 갑판에서 타기는 거절(보낸 사람 화면만 되돌림)", async () => {
    const s = setup();
    const w = s.join("w", { x: 236, y: 880 });
    const a = s.join("a", front(B), 1000, ["pet_deer"]);
    s.core.message(a, send({ t: "ride", on: true }), 1200);
    expect(s.core.peer(2)!.ride).toBe(true);
    s.core.message(a, board("a"), 1500);
    await flush();
    expect(last(a, "yIn")).toBeDefined();
    expect(s.core.peer(2)!.ride).toBeUndefined();
    expect(rides(w).at(-1)).toEqual({ t: "ride", sid: 2, on: false });
    const before = rides(w).length;
    s.core.message(a, send({ t: "ride", on: true }), 2000);
    expect(s.core.peer(2)!.ride).toBeUndefined();
    expect(rides(a).at(-1)).toEqual({ t: "ride", sid: 2, on: false });
    expect(rides(w)).toHaveLength(before);
  });
  it("초대받은 손님도 펫을 탄 채로 오르면 내린다", async () => {
    const s = setup({ friends: { [KEY_B]: { to: "b", name: "b님" } } });
    const a = await ownerAboard(s);
    const b = s.join("b", front(B), 1000, ["pet_goose"]);
    s.core.message(b, send({ t: "ride", on: true }), 1800);
    expect(s.core.peer(2)!.ride).toBe(true);
    await invite(s, a, KEY_B, 2100);
    s.core.message(b, send({ t: "yJoin", y: yid("a") }), 2700);
    expect(last(b, "yIn")).toBeDefined();
    expect(s.core.peer(2)!.ride).toBeUndefined();
    expect(rides(a).at(-1)).toEqual({ t: "ride", sid: 2, on: false });
  });
  it("갑판 위에 탄 채로 남은 기록(옛 화면·다시 접속)은 걷거나 다시 붙을 때 내린다", async () => {
    const s = setup();
    const a = s.join("a", front(B), 1000, ["pet_deer"]);
    s.core.message(a, board("a"), 1500);
    await flush();
    const yin = last(a, "yIn")!;
    // peer()는 사본이라 안쪽 기록을 직접 (옛 화면이 갑판에서 보낸 ride가 남은 상황)
    const live = () => (s.core as unknown as { peers: Map<number, { ride?: boolean }> }).peers.get(1)!;
    live().ride = true;
    s.core.message(a, move(yin.x + 2, yin.y), 2000);
    expect(s.core.peer(1)!.ride).toBeUndefined();
    // 끊겼다가(유예 안) 다시 붙으면 yIn과 함께 내린다
    live().ride = true;
    s.core.disconnect(a, 1006, 3000);
    const a2 = s.join("a", { x: yin.x, y: yin.y }, 4000, ["pet_deer"]);
    expect(last(a2, "yIn")).toBeDefined();
    expect(s.core.peer(1)!.ride).toBeUndefined();
  });
});

describe("12/10 채널마다 한 척 (주인 판정은 채널 안에서)", () => {
  const grant = (v: string, id: string, ch: number, b = B) => send({ t: "yBoard", grant: JSON.stringify({ kind: "yacht", visitorId: v, id, ch, b, tier: 1, d: "modern", nm: "배", exp: 9e9 }) });
  it("한 주인이 1채널·2채널에 배가 따로 있으면 각 채널에서 그 배에 오른다 · 다른 채널 배 증서는 none", async () => {
    const s1 = setup({ ch: 1 });
    const s2 = setup({ ch: 2 });
    const a1 = s1.join("a", front(B));
    const a2 = s2.join("a", front(W));
    s1.core.message(a1, grant("a", "Y1aaaaaaaaaa", 1, B), 1500);
    s2.core.message(a2, grant("a", "Y2aaaaaaaaaa", 2, W), 1500);
    await flush();
    expect(last(a1, "yIn")).toMatchObject({ id: "Y1aaaaaaaaaa", own: true });
    expect(last(a2, "yIn")).toMatchObject({ id: "Y2aaaaaaaaaa", own: true });
    // 2채널 배 증서를 1채널에서 내밀면 거절 (그 채널의 내 배만)
    const b1 = s1.join("b", front(W));
    s1.core.message(b1, grant("b", "Y2bbbbbbbbbb", 2, W), 1500);
    await flush();
    expect(last(b1, "yDeny")).toEqual({ t: "yDeny", why: "none" });
    expect((s1.saved.yachts as { id: string; owner: string }[]).map((y) => [y.id, y.owner])).toEqual([["Y1aaaaaaaaaa", "a"]]);
    expect((s2.saved.yachts as { id: string; owner: string }[]).map((y) => [y.id, y.owner])).toEqual([["Y2aaaaaaaaaa", "a"]]);
  });
  it("배를 다른 채널로 옮긴 뒤 같은 칸에 새 배(새 id)를 사서 오르면 옛 배는 닫고 새 배로", () => {
    const t = new YachtDecks();
    t.board("a", "a님", { id: "OLDaaaaaaaaa", b: 3, tier: 1, d: "modern", nm: "옛배" });
    t.invite("a", "g", 0);
    t.join("g", "OLDaaaaaaaaa");
    const r = t.board("a", "a님", { id: "NEWaaaaaaaaa", b: 3, tier: 1, d: "party", nm: "새배" });
    expect(r.evicted.map((e) => e.v)).toEqual(["g"]);
    expect(t.deckOf("a")?.id).toBe("NEWaaaaaaaaa");
    expect(t.snapshot(0).map((d) => d.id)).toEqual(["NEWaaaaaaaaa"]);
  });
});

describe("12/9 YachtDecks (표)", () => {
  const y = (id: string, b = 1, tier: 1 | 2 | 3 = 1) => ({ id, b, tier, d: "modern" as const, nm: "배" });
  it("같은 칸에 다른 배가 오르면 옛 배 사람은 내린다 · 단계를 올리면 새로 연다", () => {
    const t = new YachtDecks();
    t.board("a", "a님", y("A".repeat(12)));
    t.invite("a", "g", 0);
    t.join("g", "A".repeat(12));
    const r = t.board("b", "b님", y("B".repeat(12)));
    expect(r.evicted.map((e) => e.v).sort()).toEqual(["a", "g"]);
    expect(t.deckOf("a")).toBeUndefined();
    const r2 = t.board("b", "b님", y("B".repeat(12), 1, 2));
    expect(r2.deck.tier).toBe(2);
  });
  it("인원: 단계 탑승 인원까지만 (3·5·7)", () => {
    const t = new YachtDecks();
    t.board("o", "o님", y("C".repeat(12), 1, 2));
    for (const v of ["a", "b", "c", "d"]) {
      t.invite("o", v, 0);
      expect(t.canJoin(v, "C".repeat(12), 1)).toBeNull();
      t.join(v, "C".repeat(12));
    }
    expect(t.canInvite("o", null, 100_000)).toBe("full");
    t.invite("o", "e", 0); // 표에 적어도
    expect(t.canJoin("e", "C".repeat(12), 1)).toBe("full");
  });
  it("초대는 YACHT_INVITE_MS 지나면 못 쓴다 · 같은 사람 다시 초대는 잠깐 쉰다", () => {
    const t = new YachtDecks();
    t.board("o", "o님", y("D".repeat(12)));
    t.invite("o", "a", 1000);
    expect(t.canInvite("o", "a", 2000)).toBe("busy");
    expect(t.canJoin("a", "D".repeat(12), 1000 + YACHT_INVITE_MS + 1)).toBe("noInvite");
  });
  it("저장한 표로 되살린다", () => {
    const t = new YachtDecks();
    t.board("o", "o님", y("E".repeat(12), 3, 3));
    t.invite("o", "a", 0);
    t.join("a", "E".repeat(12));
    const t2 = new YachtDecks();
    t2.restore(JSON.parse(JSON.stringify(t.snapshot(0))));
    expect(t2.deckOf("a")?.b).toBe(3);
    expect(t2.atBerth(3)?.owner).toBe("o");
  });
});
