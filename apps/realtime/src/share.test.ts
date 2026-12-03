import { AVATAR_COLORS, COOK_SHARE_MS, COOK_SPOTS, encodeEvent, type C2S, type Grant, type S2C } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type PeerRecord } from "./channel";

// 12/4 모닥불 나눠먹기: 웹이 서명한 나눔 증서 → 보낸 사람이 그 모닥불 옆이면 둘레 다른 사람에게만 cookShare (맵 전체·실내·다른 맵은 아님)

type Conn = { id: string; out: (string | ArrayBuffer)[]; att?: PeerRecord | null };

const fire = COOK_SPOTS.find((s) => s.map === "village" && s.kind === "bonfire")!;
const camp = COOK_SPOTS.find((s) => s.map === "camp" && s.kind === "bonfire" && s.lot === undefined)!;

function setup(o: { room?: boolean; ch?: number } = {}) {
  const nonces = new Set<string>();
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
    claimNonce: (nonce) => {
      if (nonces.has(nonce)) return false;
      nonces.add(nonce);
      return true;
    },
    channelNo: () => o.ch ?? 1,
  };
  const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000, ...(o.room ? { room: true } : {}) }, host);
  const join = (id: string, x: number, y: number) => {
    const c = { id, out: [] };
    core.join(c, { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: o.room ? 0 : 1, look: [], body: "hood", spawn: { x, y } }, 0);
    c.out.length = 0;
    return c;
  };
  return { core, join };
}
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const offers = (c: Conn) => events(c).filter((e): e is Extract<S2C, { t: "cookShare" }> => e.t === "cookShare");
const send = (m: C2S) => encodeEvent(m);
const flush = () => new Promise((r) => setTimeout(r, 0));
const NOW = Date.now();
const grant = (visitorId: string, patch: Record<string, unknown> = {}) =>
  send({ t: "cookShare", grant: JSON.stringify({ kind: "share", visitorId, id: "share0000001", spot: fire.id, food: "r_chubfry", name: "가나", ch: 1, until: NOW + COOK_SHARE_MS, nonce: "n1", exp: 9e9, ...patch }) });

describe("cookShare (12/4 모닥불 나눠먹기)", () => {
  it("보낸 사람이 모닥불 옆이면 둘레 다른 사람에게만 (보낸 사람·먼 사람은 안 받는다)", async () => {
    const { core, join } = setup();
    const a = join("a", fire.x + 10, fire.y + 5);
    const b = join("b", fire.x - fire.r, fire.y); // 반경 끝
    const far = join("c", fire.x + fire.r + 200, fire.y);
    core.message(a, grant("a"), 1_000);
    await flush();
    expect(offers(b)).toEqual([{ t: "cookShare", id: "share0000001", sid: 1, name: "가나", food: "r_chubfry", until: NOW + COOK_SHARE_MS }]);
    expect(offers(a)).toEqual([]);
    expect(offers(far)).toEqual([]);
    // 나눈 사람에게는 몇 명에게 알렸는지만
    expect(events(a).filter((e) => e.t === "cookShared")).toEqual([{ t: "cookShared", n: 1 }]);
  });

  it("남의 증서·잘못된 증서·모닥불에서 먼 보낸 사람·다른 채널 증서·지난 나눔은 버린다", async () => {
    const { core, join } = setup();
    const a = join("a", fire.x, fire.y);
    const b = join("b", fire.x + 5, fire.y);
    const c = join("c", fire.x + fire.r + 300, fire.y);
    core.message(b, grant("a"), 1_000); // b가 a 증서를 보냄
    core.message(c, grant("c", { id: "share0000002" }), 1_000); // c는 모닥불에서 멀다
    core.message(a, send({ t: "cookShare", grant: "bad" }), 1_000);
    await flush();
    core.message(a, grant("a", { id: "share0000003", ch: 2 }), 20_000);
    await flush();
    core.message(a, grant("a", { id: "share0000004", until: NOW - 1 }), 40_000);
    await flush();
    expect(offers(a)).toEqual([]);
    expect(offers(b)).toEqual([]);
    expect(offers(c)).toEqual([]);
    expect([a, b, c].flatMap(events).some((e) => e.t === "cookShared")).toBe(false);
  });

  it("같은 연결은 10초에 한 번, 같은 나눔은 한 번만", async () => {
    const { core, join } = setup();
    const a = join("a", fire.x, fire.y);
    const b = join("b", fire.x + 5, fire.y);
    core.message(a, grant("a"), 1_000);
    core.message(a, grant("a", { id: "share0000002" }), 5_000); // 10초 안 — 버림
    await flush();
    core.message(a, grant("a"), 12_000); // 같은 나눔 다시 — 버림
    await flush();
    core.message(a, grant("a", { id: "share0000003" }), 24_000);
    await flush();
    expect(offers(b).map((e) => e.id)).toEqual(["share0000001", "share0000003"]);
  });

  it("다른 맵 모닥불 증서는 버리고, 그 맵 사람에게만 (캠핑장)", async () => {
    const { core, join } = setup();
    const a = join("a", fire.x, fire.y);
    const b = join("b", fire.x + 5, fire.y);
    core.message(a, grant("a", { spot: camp.id }), 1_000); // a는 마을에 있다
    await flush();
    expect(offers(b)).toEqual([]);
  });

  it("방(집·사냥터)에서는 받지 않는다", async () => {
    const { core, join } = setup({ room: true });
    const a = join("a", fire.x, fire.y);
    const b = join("b", fire.x + 5, fire.y);
    core.message(a, grant("a"), 1_000);
    await flush();
    expect(offers(b)).toEqual([]);
  });
});
