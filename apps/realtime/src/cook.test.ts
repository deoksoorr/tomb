import { AVATAR_COLORS, encodeEvent, type C2S, type Grant, type S2C } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket, type PeerRecord } from "./channel";

// 12/1 요리 꾸미기 버프: 웹이 서명한 걸린 버프 목록 → 같은 맵(방 포함)에 알리고 늦게 온 사람·다시 붙은 사람도 PeerInfo로 본다

type Conn = { id: string; out: (string | ArrayBuffer)[]; att?: PeerRecord | null };

function setup(room = false) {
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
    verifyGrant: async (token) => (token === "bad" ? null : (JSON.parse(token) as Grant)),
    claimNonce: () => true,
  };
  const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000, ...(room ? { room: true } : {}) }, host);
  const join = (id: string, o: { ck?: JoinTicket["ck"]; now?: number; c?: Conn } = {}) => {
    const c = o.c ?? { id, out: [] };
    core.join(c, { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: room ? 0 : 1, look: [], body: "hood", spawn: { x: 300, y: 300 }, ...(o.ck ? { ck: o.ck } : {}) }, o.now ?? 0);
    return c;
  };
  return { core, join };
}
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const welcome = (c: Conn) => events(c).find((e) => e.t === "welcome") as Extract<S2C, { t: "welcome" }>;
const send = (m: C2S) => encodeEvent(m);
const flush = () => new Promise((r) => setTimeout(r, 0));
const cook = (visitorId: string, ck: unknown, nonce = "n1") => send({ t: "cook", grant: JSON.stringify({ kind: "cook", visitorId, ck, nonce, exp: 999 }) });
const cooks = (c: Conn) => events(c).filter((e): e is Extract<S2C, { t: "cook" }> => e.t === "cook");

describe("cook fx (12/1 요리 꾸미기 버프)", () => {
  it("검증된 자기 증서만 같은 맵(보낸 사람 포함)에 알리고, 늦게 온 사람은 PeerInfo.ck로 본다", async () => {
    const { core, join } = setup();
    const a = join("a");
    const b = join("b");
    a.out.length = 0;
    b.out.length = 0;
    const ck = [{ i: "aura.firefly", u: 90_000 }, { i: "color.rainbow", u: 90_000 }];
    core.message(a, cook("a", ck), 1_000);
    await flush();
    expect(cooks(a)).toEqual([{ t: "cook", sid: 1, ck }]);
    expect(cooks(b)).toHaveLength(1);
    // 남의 증서·잘못된 증서는 버린다
    core.message(b, cook("a", [], "n2"), 5_000);
    core.message(b, send({ t: "cook", grant: "bad" }), 7_000);
    await flush();
    expect(cooks(a)).toHaveLength(1);
    const c = join("c");
    expect(welcome(c).peers.find((p) => p.sid === 1)?.ck).toEqual(ck);
  });

  it("빈 목록이면 다 풀렸다 (PeerInfo에서 빠진다). 너무 잦으면 버린다", async () => {
    const { core, join } = setup();
    const a = join("a");
    core.message(a, cook("a", [{ i: "head.zzz", u: 90_000 }]), 1_000);
    core.message(a, cook("a", [{ i: "head.yum", u: 90_000 }], "n2"), 1_200); // 1초 안 — 버림
    await flush();
    expect(cooks(a).map((e) => e.ck)).toEqual([[{ i: "head.zzz", u: 90_000 }]]);
    core.message(a, cook("a", [], "n3"), 3_000);
    await flush();
    expect(cooks(a).at(-1)?.ck).toEqual([]);
    const c = join("c");
    expect(welcome(c).peers.find((p) => p.sid === 1)?.ck).toBeUndefined();
  });

  it("입장 토큰의 ck가 PeerInfo에 실리고, 유예 안에 다시 붙으면 새 토큰 값으로 바뀌어 다시 알린다", async () => {
    const { core, join } = setup();
    const a = join("a", { ck: [{ i: "foot.ink", u: 90_000 }] });
    const b = join("b");
    expect(welcome(b).peers.find((p) => p.sid === 1)?.ck).toEqual([{ i: "foot.ink", u: 90_000 }]);
    b.out.length = 0;
    core.disconnect(a, 1006, 1_000);
    join("a", { ck: [{ i: "foot.fire", u: 95_000 }], now: 2_000 });
    const re = events(b).filter((e): e is Extract<S2C, { t: "join" }> => e.t === "join");
    expect(re.at(-1)?.ck).toEqual([{ i: "foot.fire", u: 95_000 }]);
  });

  it("방(집·사냥터)에서도 받는다 (바베큐와 다르게)", async () => {
    const { core, join } = setup(true);
    const a = join("a");
    a.out.length = 0;
    core.message(a, cook("a", [{ i: "size.chubby", u: 90_000 }]), 1_000);
    await flush();
    expect(cooks(a)).toHaveLength(1);
  });
});
