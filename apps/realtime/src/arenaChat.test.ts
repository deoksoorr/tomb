import { ARENA_BOARD, AVATAR_COLORS, encodeEvent, type C2S, type Grant, type S2C } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket, type PeerRecord } from "./channel";

// 12/3 눈싸움 배틀존 선수의 채팅도 마을 사람 채팅과 똑같이: 줄에 맵 표시가 없고(= 마을), 캠핑장 사람 화면에는 [마을]로 보인다

type Conn = { id: string; out: (string | ArrayBuffer)[]; att?: PeerRecord | null };

function setup() {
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
    verifyGrant: async (t) => JSON.parse(t) as Grant,
    claimNonce: () => true,
    random: () => 0.25,
    channelNo: () => 7,
  };
  const core = new ChannelCore<Conn>({ capacity: 40, graceMs: 20_000 }, host);
  const join = (id: string, spawn = { x: ARENA_BOARD.x, y: ARENA_BOARD.y - 10 }, camp = false) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: 7, spawn, look: [], body: "hood", ...(camp ? { camp: true as const } : {}) };
    core.join(c, t, 0);
    return c;
  };
  return { core, join };
}

const send = (m: C2S) => encodeEvent(m);
const evs = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const chats = (c: Conn) => evs(c).filter((e): e is Extract<S2C, { t: "chat" }> => e.t === "chat");

describe("arena fighter chat keeps the village map tag", () => {
  it("a fighter's chat goes to every map without m (village), and chatLog keeps it as a village line", async () => {
    const { core, join } = setup();
    const camper = join("c", { x: 100, y: 100 }, true);
    core.message(camper, send({ t: "map", m: "camp", x: 900, y: 600 }), 500);
    const villager = join("v", { x: 300, y: 300 });
    const a = join("a");
    const b = join("b");
    core.message(a, send({ t: "arJoin", mode: "1v1" }), 1_000);
    core.message(b, send({ t: "arJoin", mode: "1v1" }), 1_000);
    const chk = evs(a).find((e): e is Extract<S2C, { t: "arCheck" }> => e.t === "arCheck")!;
    core.message(a, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    core.message(b, send({ t: "arReady", id: chk.id, ok: true }), 1_400);
    await new Promise((r) => setTimeout(r, 0));
    for (let t = 1_450; t < 8_000; t += 50) core.tick(t);
    expect(core.arenaHall?.locked("a")).toBe(true);

    core.message(a, send({ t: "chat", text: "눈 받아라" }), 8_100);
    for (const c of [camper, villager, b]) {
      const line = chats(c).at(-1)!;
      expect(line).toMatchObject({ sid: core.peer(3)!.sid, text: "눈 받아라", name: "a" });
      expect(line.m).toBeUndefined();
    }
    // 캠핑장 사람이 쓴 줄은 선수에게 [캠핑장]으로 (m: camp)
    core.message(camper, send({ t: "chat", text: "캠핑장이에요" }), 8_200);
    expect(chats(a).at(-1)).toMatchObject({ text: "캠핑장이에요", m: "camp" });
    // 늦게 받는 기록에도 선수 줄은 마을 줄 그대로
    const snap = core.chatSnapshot("village", 8_300);
    expect(snap.find((l) => l.text === "눈 받아라")?.m).toBeUndefined();
    expect(snap.find((l) => l.text === "캠핑장이에요")?.m).toBe("camp");
  });
});
