import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeEvent, type PeerInfo } from "@tomb/protocol";
import { RealtimeClient, type NetCallbacks } from "./RealtimeClient";

// 12/5 화면 꺼짐(탭 숨김·휴식): 바뀔 때 서버에 dim (1초에 한 번까지 — 마지막 상태를 모아), 다시 붙으면 지금 상태를.
// 같은 맵에서 화면 꺼진 사람(PeerInfo.dim·dim 소식)을 기억한다 → 눈싸움에서 내 공은 내 화면이 대신 판정 (snowHitFor)

class FakeWs {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static last: FakeWs | null = null;
  readyState = FakeWs.CONNECTING;
  binaryType = "blob";
  sent: string[] = [];
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeWs.last = this;
  }
  send(d: string): void {
    this.sent.push(d);
  }
  close(): void {
    this.readyState = FakeWs.CLOSED;
  }
  recv(msg: object): void {
    this.onmessage?.({ data: encodeEvent(msg as never) });
  }
}

const peer = (sid: number, dim?: true): PeerInfo => ({ sid, name: `p${sid}`, color: "#e8d9b0", body: "hood", look: [], x: 100, y: 100, state: 0, dir: 0, ...(dim ? { dim } : {}) });

const noop = () => undefined;
const callbacks: NetCallbacks = {
  getPose: (out) => Object.assign(out, { x: 156, y: 758, state: 0, dir: 0 }),
  getFps: () => 60,
  onWelcome: noop,
  onJoin: noop,
  onLeave: noop,
  onSnapshot: noop,
  onSeat: noop,
  onSeatDenied: noop,
  onEmote: noop,
  onGraveEvent: noop,
  onReset: noop,
  onPeers: noop,
  onLook: noop,
  onFirework: noop,
  onAct: noop,
  onSay: noop,
};

const joinRes = { mode: "channel", channel: 3, token: "t", wsUrl: "ws://rt/ch/3?t=t", campOpen: true };

async function online(c: RealtimeClient, peers: PeerInfo[] = [], resumed = false): Promise<FakeWs> {
  c.start();
  await vi.waitFor(() => expect(FakeWs.last).not.toBeNull());
  const ws = FakeWs.last!;
  ws.readyState = FakeWs.OPEN;
  ws.recv({ t: "welcome", sid: 1, channel: 3, cap: 40, peers, seats: {}, resumed, spots: true });
  return ws;
}

const dims = (ws: FakeWs) => ws.sent.map((d) => JSON.parse(d) as { t: string; on?: boolean }).filter((m) => m.t === "dim");

describe("RealtimeClient 화면 꺼짐 (12/5 눈싸움 대신 맞음)", () => {
  beforeEach(() => {
    FakeWs.last = null;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "Date"] });
    vi.stubGlobal("WebSocket", FakeWs);
    vi.stubGlobal("document", { hidden: false, addEventListener: () => undefined, removeEventListener: () => undefined });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => joinRes })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("화면이 꺼지면·켜지면 dim을 보내고, 1초 안에 또 바뀌면 간격이 지난 뒤 마지막 상태만", async () => {
    const c = new RealtimeClient({ name: "가람", color: "#e8d9b0", channel: 3 }, callbacks);
    const ws = await online(c);
    expect(dims(ws)).toEqual([]);
    expect(c.screenHidden).toBe(false);
    c.setResting(true);
    expect(c.screenHidden).toBe(true);
    expect(dims(ws)).toEqual([{ t: "dim", on: true }]);
    // 곧바로 켰다 껐다 켰다 → 아직 안 보낸다
    c.setResting(false);
    c.setResting(true);
    c.setResting(false);
    expect(dims(ws)).toHaveLength(1);
    vi.advanceTimersByTime(1_100);
    expect(dims(ws)).toEqual([{ t: "dim", on: true }, { t: "dim", on: false }]);
    // 간격 안에 껐다 켜서 결국 서버가 아는 상태(켜짐)로 돌아왔으면 보내지 않는다
    c.setResting(true);
    c.setResting(false);
    vi.advanceTimersByTime(2_000);
    expect(dims(ws).map((m) => m.on)).toEqual([true, false]);
    c.stop();
  });

  it("화면이 꺼진 채 새로 붙으면 다시 알리고, 유예 안에 되찾았으면(resumed) 켜져 있어도 알린다", async () => {
    vi.stubGlobal("document", { hidden: true, addEventListener: () => undefined, removeEventListener: () => undefined });
    const c = new RealtimeClient({ name: "가람", color: "#e8d9b0", channel: 3 }, callbacks);
    const ws = await online(c);
    expect(dims(ws)).toEqual([{ t: "dim", on: true }]);
    c.stop();
    FakeWs.last = null;
    vi.stubGlobal("document", { hidden: false, addEventListener: () => undefined, removeEventListener: () => undefined });
    const c2 = new RealtimeClient({ name: "가람", color: "#e8d9b0", channel: 3 }, callbacks);
    const ws2 = await online(c2, [], true);
    expect(dims(ws2)).toEqual([{ t: "dim", on: false }]);
    c2.stop();
  });

  it("같은 맵 화면 꺼진 사람: welcome·join·dim·leave·peers·mapped로 맞춘다", async () => {
    const c = new RealtimeClient({ name: "가람", color: "#e8d9b0", channel: 3 }, callbacks);
    const ws = await online(c, [peer(1, true), peer(2, true), peer(3)]);
    expect(c.screenOff(1)).toBe(false); // 나
    expect(c.screenOff(2)).toBe(true);
    expect(c.screenOff(3)).toBe(false);
    expect(c.anyScreenOff).toBe(true);
    ws.recv({ t: "dim", sid: 3, on: true });
    ws.recv({ t: "dim", sid: 2, on: false });
    expect([c.screenOff(2), c.screenOff(3)]).toEqual([false, true]);
    ws.recv({ t: "join", ...peer(4, true) });
    expect(c.screenOff(4)).toBe(true);
    ws.recv({ t: "leave", sid: 4 });
    expect(c.screenOff(4)).toBe(false);
    ws.recv({ t: "peers", peers: [peer(2, true), peer(3)], seats: {} });
    expect([c.screenOff(2), c.screenOff(3)]).toEqual([true, false]);
    c.switchMap("camp", 156, 758);
    ws.recv({ t: "mapped", m: "camp", peers: [peer(7)], seats: {} });
    expect([c.screenOff(2), c.screenOff(7), c.anyScreenOff]).toEqual([false, false, false]);
    c.stop();
  });

  it("snowHitFor: 접속 중일 때만 보낸다", async () => {
    const c = new RealtimeClient({ name: "가람", color: "#e8d9b0", channel: 3 }, callbacks);
    expect(c.snowHitFor(2, 10)).toBe(false);
    const ws = await online(c);
    expect(c.snowHitFor(2, 10)).toBe(true);
    expect(JSON.parse(ws.sent.at(-1)!)).toEqual({ t: "snowHitFor", sid: 2, h: 10 });
    c.stop();
  });
});
