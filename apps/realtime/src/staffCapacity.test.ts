import { AVATAR_COLORS, CLOSE, type Grant, type S2C } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type PeerRecord } from "./channel";
import { LOBBY_REFRESH_MS, applyReport, applyReportSave, computeLobby, emptyLobby, hasRecentChannels, liveChannels, refreshTargets, startupTargets, type LobbyState } from "./lobbyState";

// 11/20 운영자는 정원 밖: 꽉 찬 채널에도 들어가고, 인원(count·welcome n·로비 보고)에서 빠지고, 일반 유저 자리를 막지 않는다

type Conn = { id: string; out: (string | ArrayBuffer)[]; att?: PeerRecord | null; closed?: { code: number } };

function setup(capacity: number, room = false) {
  const reported: number[] = [];
  const host: ChannelHost<Conn> = {
    send: (c, d) => void c.out.push(d),
    close: (c, code) => void (c.closed = { code }),
    persist: (c, rec) => void (c.att = rec),
    saveReservation: () => {},
    dropReservation: () => {},
    requestTick: () => {},
    countChanged: (n) => void reported.push(n),
    lastPing: () => 0,
    visitorJoined: () => {},
    visitorLeft: () => {},
    verifyGrant: async (token) => JSON.parse(token) as Grant,
    claimNonce: () => true,
  };
  const core = new ChannelCore<Conn>({ capacity, graceMs: 20_000, room }, host);
  const join = (id: string, staff?: true) => {
    const c: Conn = { id, out: [] };
    core.join(c, { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: 1, look: [], body: "hood", ...(staff ? { staff } : {}) }, 0);
    return c;
  };
  return { core, join, reported };
}
const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const lastN = (c: Conn) =>
  events(c)
    .map((e) => (e.t === "count" ? e.n : e.t === "welcome" ? (e as { n?: number }).n : undefined))
    .filter((n) => n !== undefined)
    .at(-1);

describe("운영자 정원 밖", () => {
  it("꽉 찬 채널에도 운영자는 들어간다 (일반 유저는 4001)", () => {
    const { core, join } = setup(40);
    for (let i = 0; i < 40; i++) join(`u${i}`);
    expect(join("late").closed?.code).toBe(CLOSE.CHANNEL_FULL);
    expect(core.admits("op", true)).toBe(true);
    const op = join("op", true);
    expect(op.closed).toBeUndefined();
    expect(core.count).toBe(40);
    expect(core.size).toBe(41);
    expect(lastN(op)).toBe(40); // 운영자 welcome에도 40/40
  });

  it("12/1 화면 인원(count 이벤트)은 운영자도 센다 · 정원(count)·로비 보고는 운영자 밖", () => {
    const { core, join, reported } = setup(40);
    const u = join("u");
    join("op", true);
    expect(core.count).toBe(1);
    expect(core.staffCount).toBe(1);
    expect(lastN(u)).toBe(2);
    expect(reported.at(-1)).toBe(1);
  });

  it("운영자가 있어도 일반 유저가 40번째 자리를 잡는다 (40명 + 운영자 = 40/40)", () => {
    const { core, join } = setup(40);
    join("op", true);
    for (let i = 0; i < 39; i++) join(`u${i}`);
    expect(core.admits("u39")).toBe(true);
    const last = join("u39");
    expect(last.closed).toBeUndefined();
    expect(core.count).toBe(40);
    expect(lastN(last)).toBe(40);
    expect(join("u40").closed?.code).toBe(CLOSE.CHANNEL_FULL);
  });

  it("방(집·사냥터)은 그대로: 운영자도 정원에 든다", () => {
    const { core, join } = setup(2, true);
    join("a");
    join("b");
    expect(core.admits("op", true)).toBe(false);
    expect(join("op", true).closed?.code).toBe(CLOSE.CHANNEL_FULL);
  });
});

describe("로비: 운영자만 있는 채널", () => {
  const cfg = { capacity: 40, maxChannels: 5, threshold: 0.8, baseChannels: 2 };
  it("닫힌 채널을 열어 두지 않고(보이는 인원엔 12/1부터 센다), 공지 받을 채널(live)에는 든다", () => {
    const s = emptyLobby();
    applyReport(s, 4, 0, 1, 0, true, 1);
    const info = computeLobby(s, cfg, () => 0, 10 * 60_000);
    expect(info.channels.find((c) => c.id === 4)).toMatchObject({ count: 1, open: false });
    expect(info.total).toBe(1); // 12/1 보이는 인원엔 운영자도 센다 (열기는 그대로 운영자 밖)
    expect(liveChannels(s, cfg)).toEqual([4]);
  });

  it("staff 없는 보고(admit +1)는 운영자 수를 지우지 않는다", () => {
    const s = emptyLobby();
    expect(applyReport(s, 1, 0, 1, 0, true, 1)).toBe(true);
    applyReport(s, 1, 1, 2, 0, true);
    expect(s.channels[1].staff).toBe(1);
    expect(applyReport(s, 1, 1, 3, 0, true, 0)).toBe(true);
    expect(liveChannels(s, cfg)).toEqual([1]);
    applyReport(s, 1, 0, 4, 0, true, 0);
    expect(liveChannels(s, cfg)).toEqual([]);
  });

  it("12/1 운영자 혼자 접속(복원·재접속 보고) 직후 로비가 내려가도 다시 뜬 로비의 liveChannels에 남는다", () => {
    // 로비 메모리 = s, storage 스냅샷 = disk. 채널 1은 오래전에 비어 저장돼 있다
    const t0 = 1_000_000;
    const s = emptyLobby();
    applyReport(s, 1, 0, t0, t0, true);
    let disk: LobbyState = structuredClone(s);
    // 운영자만 있는 채널 1이 복원 뒤 보고한다 (인원 0, 운영자 1)
    const now = t0 + 60 * 60_000;
    const when = applyReportSave(s, 1, 0, now, now, true, 1);
    expect(when).toBe("now"); // 30초 묶음을 기다리지 않고 바로 저장
    if (when === "now") disk = structuredClone(s);
    // 로비 DO가 유휴로 내려갔다가 스냅샷으로 다시 뜬다
    const revived = structuredClone(disk);
    expect(liveChannels(revived, cfg)).toEqual([1]);
    expect(startupTargets(revived, cfg, now + 20_000)).toEqual([1]);
    // 5분 재확인도 운영자만 있는 채널을 다시 맞춘다 (보고를 잃었거나 운영자가 나갔을 때)
    expect(hasRecentChannels(revived, cfg, now + LOBBY_REFRESH_MS * 3)).toBe(true);
    expect(refreshTargets(revived, cfg, now + LOBBY_REFRESH_MS)).toEqual([1]);
    // 인원·운영자 그대로인 보고는 저장하지 않고, 운영자가 나가 비면 바로 저장
    expect(applyReportSave(s, 1, 0, now + 1, now + 1, true, 1)).toBe("none");
    expect(applyReportSave(s, 1, 0, now + 2, now + 2, true, 0)).toBe("now");
    expect(liveChannels(s, cfg)).toEqual([]);
  });
});
