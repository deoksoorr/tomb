import { AVATAR_COLORS, encodeEvent, type C2S, type Grant, type S2C } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";
import { GRANT_ONCE_MAX_MS, GRANT_ONCE_PREFIX, GrantOnce } from "./grantOnce";

// 11/29 보안: 폭죽·바베큐·좌대 증서는 채널을 건너 한 번만 (로비 DO의 GrantOnce). 예전엔 채널 DO마다 따로 적어
// 같은 증서를 60초 안에 다른 채널에서 또 쓸 수 있었고, 좌대 증서는 한 번만 기록이 아예 없었다.

function memKv() {
  const m = new Map<string, number>();
  return {
    m,
    kv: {
      get: (k: string) => m.get(k),
      put: (k: string, v: number) => void m.set(k, v),
      delete: (k: string) => void m.delete(k),
      list: (prefix: string) => [...m].filter(([k]) => k.startsWith(prefix)),
    },
  };
}

describe("GrantOnce (로비 기록)", () => {
  it("처음만 true, 기억 시각이 지나면 다시 받는다 · 지난 기록은 정리 · 기억은 길어도 10분", () => {
    const { m, kv } = memKv();
    const once = new GrantOnce(kv);
    expect(once.claim("b:abc", 60_000, 0)).toBe(true);
    expect(once.claim("b:abc", 60_000, 30_000)).toBe(false);
    expect(once.claim("f:abc", 60_000, 30_000)).toBe(true); // 다른 갈래는 따로
    expect(once.claim("b:abc", 120_000, 60_001)).toBe(true);
    expect(once.claim("r:far", 9e15, 70_000)).toBe(true);
    expect(m.get(`${GRANT_ONCE_PREFIX}r:far`)).toBe(70_000 + GRANT_ONCE_MAX_MS);
    once.claim("r:later", 200_000, 200_000);
    expect(m.has(`${GRANT_ONCE_PREFIX}f:abc`)).toBe(false);
    // 모양이 이상한 키는 막지 않는다 (채널 기록이 남는다)
    expect(once.claim("weird key", 1, 0)).toBe(true);
    expect(once.claim("weird key", 1, 0)).toBe(true);
  });
});

type Conn = { id: string; out: (string | ArrayBuffer)[] };

/** 채널 둘 (같은 로비 기록을 함께 쓴다). 채널 기록(claimNonce)은 채널마다 따로 */
function world() {
  const lobby = new GrantOnce(memKv().kv);
  const lobbyCalls: string[] = [];
  const channel = (ch: number) => {
    const nonces = new Set<string>();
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
      claimNonce: (nonce) => {
        if (nonces.has(nonce)) return false;
        nonces.add(nonce);
        return true;
      },
      claimGlobal: async (key, until) => {
        lobbyCalls.push(key);
        return lobby.claim(key, until);
      },
      channelNo: () => ch,
    };
    const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000 }, host);
    const join = (id: string, camp = false) => {
      const c: Conn = { id, out: [] };
      const t: JoinTicket = { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: ch, look: [], body: "hood", ...(camp ? { camp: true as const, map: "camp" as const, known: "camp" as const } : {}) };
      core.join(c, t, 1000);
      return c;
    };
    return { core, join };
  };
  return { channel, lobbyCalls };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const send = (m: C2S) => encodeEvent(m);
const fw = (nonce: string) => send({ t: "firework", grant: JSON.stringify({ kind: "firework", visitorId: "a", item: "fw_heart", nonce, exp: 9e9 }) });
const bbq = (nonce: string) => send({ t: "bbq", grant: JSON.stringify({ kind: "bbq", visitorId: "a", item: "pork", until: 9e12, nonce, exp: 9e9 }) });

describe("증서는 채널을 건너 한 번만", () => {
  it("폭죽: 1채널에서 쏜 증서를 2채널에서 또 보내도 안 터진다 (새 증서는 평소처럼)", async () => {
    const w = world();
    const one = w.channel(1);
    const two = w.channel(2);
    const a1 = one.join("a");
    const a2 = two.join("a");
    one.core.message(a1, fw("n1"), 2000);
    await flush();
    await flush();
    expect(events(a1).filter((e) => e.t === "firework")).toHaveLength(1);
    two.core.message(a2, fw("n1"), 3000);
    await flush();
    await flush();
    expect(events(a2).filter((e) => e.t === "firework")).toHaveLength(0);
    two.core.message(a2, fw("n2"), 7000);
    await flush();
    await flush();
    expect(events(a2).filter((e) => e.t === "firework")).toHaveLength(1);
    expect(w.lobbyCalls).toEqual(["f:n1", "f:n1", "f:n2"]);
  });

  it("바베큐: 다른 채널(캠핑장)에서 같은 증서로 또 먹지 못한다", async () => {
    const w = world();
    const one = w.channel(1);
    const two = w.channel(2);
    const a1 = one.join("a", true);
    const a2 = two.join("a", true);
    one.core.message(a1, bbq("b1"), 2000);
    await flush();
    await flush();
    expect(events(a1).filter((e) => e.t === "bbq")).toHaveLength(1);
    two.core.message(a2, bbq("b1"), 3000);
    await flush();
    await flush();
    expect(events(a2).filter((e) => e.t === "bbq")).toHaveLength(0);
  });

  it("좌대: nonce가 있는 증서는 한 번만 — 좌대가 다른 사람에게 넘어간 뒤 옛 증서를 다시 보내도 되찾지 못한다, 옛 증서(nonce 없음)는 예전처럼", async () => {
    const w = world();
    const one = w.channel(1);
    const a = one.join("a", true);
    const b = one.join("b", true);
    const owner = () => (events(b).filter((e): e is Extract<S2C, { t: "rafts" }> => e.t === "rafts").at(-1)?.b ?? []).find((r) => r.n === 3)?.name;
    // 연결마다 1초에 한 번만 받으므로 시각을 2초씩 민다
    let t = 0;
    const tell = (who: Conn, v: string, nonce?: string) => one.core.message(who, send({ t: "raft", grant: JSON.stringify({ kind: "raft", visitorId: v, ch: 1, n: 3, until: 9e12, exp: 9e9, ...(nonce ? { nonce } : {}) }) }), (t += 2000));
    tell(a, "a", "r1");
    await flush();
    await flush();
    expect(owner()).toBe("a");
    tell(b, "b", "r2");
    await flush();
    await flush();
    expect(owner()).toBe("b");
    // a가 처음 증서를 다시 보낸다 (60초 안) → 그대로 b
    tell(a, "a", "r1");
    await flush();
    await flush();
    expect(owner()).toBe("b");
    expect(w.lobbyCalls).toEqual(["r:r1", "r:r2"]); // 채널 기록이 먼저 막아 로비까지 가지 않는다
    // 옛 웹이 낸 증서(nonce 없음): 로비에 묻지 않고 예전처럼 덮어쓴다
    tell(a, "a");
    await flush();
    expect(owner()).toBe("a");
    expect(w.lobbyCalls).toEqual(["r:r1", "r:r2"]);
  });

  it("로비에 닿지 못하면(claimGlobal 실패) 막지 않는다 — 채널 기록만", async () => {
    const nonces = new Set<string>();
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
      claimNonce: (n) => (nonces.has(n) ? false : (nonces.add(n), true)),
      claimGlobal: () => Promise.reject(new Error("lobby down")),
    };
    const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000 }, host);
    const c: Conn = { id: "a", out: [] };
    core.join(c, { visitorId: "a", name: "a", color: AVATAR_COLORS[0], channel: 1, look: [], body: "hood" }, 1000);
    core.message(c, fw("x1"), 2000);
    await flush();
    await flush();
    expect(events(c).filter((e) => e.t === "firework")).toHaveLength(1);
    core.message(c, fw("x1"), 6000);
    await flush();
    await flush();
    expect(events(c).filter((e) => e.t === "firework")).toHaveLength(1);
  });
});
