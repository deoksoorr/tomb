import { AVATAR_COLORS, DIR, SEA_FARM_C, SEA_FARM_LADDERS, SEA_FARM_RO, SEA_FARM_H, SEA_FARM_W, SEA_FARM_X0, SEA_FARM_Y0, STATE, encodeEvent, encodeMove, onSeaFarmDeck, seaFarmExit, seaFarmRideBlocked, type C2S, type S2C, type StateId } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket } from "./channel";

// 12/10 운영자 「보트 타고 양식장 뚫어 버리는데? 탈것으로 양식장 못 들어오게」 — 실시간 서버 쪽:
// 양식장 판 위에서는 타는 펫·튜브·제트스키·카약을 못 타고, 놀거리를 탄 채 양식장 둘레(그림 사각형) 안으로 가는 MOVE는 받지 않는다.

type Conn = { id: string; out: (string | ArrayBuffer)[] };

function setup() {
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
    verifyGrant: async () => null,
    claimNonce: () => true,
  };
  const core = new ChannelCore<Conn>({ capacity: 10, graceMs: 20_000 }, host);
  const join = (id: string, spawn: { x: number; y: number }, look: string[] = []) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = { visitorId: id, name: id, color: AVATAR_COLORS[0], channel: 1, spawn, look, body: "hood", sea: true, map: "sea", known: "sea" };
    core.join(c, t, 0);
    return c;
  };
  return { core, join };
}

const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const send = (m: C2S) => encodeEvent(m);
const move = (x: number, y: number, state: StateId = STATE.walk) => encodeMove({ x, y, state, dir: DIR.down, seq: 0 });
/** 부잔교 위 (2번 칸 내릴 자리 — 판 위) */
const plank = () => ({ x: seaFarmExit(2).x, y: seaFarmExit(2).y });
/** 양식장 서쪽 바깥 물 (둘레 밖) */
const westWater = { x: SEA_FARM_X0 - 60, y: SEA_FARM_Y0 + Math.round(SEA_FARM_H / 2) };

describe("12/10 양식장에서는 탈것 금지 (실시간 서버)", () => {
  it("좌표 확인: 부잔교는 판 위, 서쪽 바깥 물은 둘레 밖", () => {
    expect(onSeaFarmDeck(plank().x, plank().y)).toBe(true);
    expect(seaFarmRideBlocked(westWater.x, westWater.y, 0)).toBe(false);
  });

  it("양식장 판 위에서는 타는 펫에 못 탄다 (보낸 사람 화면을 되돌린다)", () => {
    const { core, join } = setup();
    const a = join("a", plank(), ["pet_deer"]);
    core.message(a, send({ t: "ride", on: true }), 100);
    expect(core.peer(1)?.ride).toBeUndefined();
    expect(events(a)).toContainEqual({ t: "ride", sid: 1, on: false });
  });

  it("펫을 탄 채 양식장 판 위로 오면 내린다", () => {
    const { core, join } = setup();
    // 판 바로 서쪽 마른 곳이 없어 판 위에서 시작 → 판 밖(물 아닌 자세 그대로)으로 가서 타고 → 다시 판 위로
    const a = join("a", { x: 1300, y: 600 }, ["pet_deer"]);
    core.message(a, send({ t: "ride", on: true }), 100);
    expect(core.peer(1)?.ride).toBe(true);
    core.message(a, move(plank().x, plank().y), 200);
    expect(core.peer(1)?.ride).toBeUndefined();
  });

  it("양식장 판 위에서는 튜브에 못 탄다", () => {
    const { core, join } = setup();
    const a = join("a", plank());
    core.message(a, send({ t: "sit", seatId: "pU2" }), 100);
    expect(events(a)).toContainEqual({ t: "seatDenied", seatId: "pU2" });
    expect(core.peer(1)?.seatId ?? null).toBeNull();
  });

  it("튜브를 탄 채 양식장 둘레 안으로 가는 MOVE는 받지 않는다 (둘레 밖은 그대로)", () => {
    const { core, join } = setup();
    const a = join("a", westWater);
    core.message(a, send({ t: "sit", seatId: "pU2" }), 100);
    expect(core.peer(1)).toMatchObject({ seatId: "pU2", state: STATE.boat });
    // 둘레 밖 물로는 간다
    core.message(a, move(westWater.x - 10, westWater.y, STATE.boat), 1_000);
    expect(core.peer(1)).toMatchObject({ x: westWater.x - 10 });
    // 양식장 그림 안(가두리 위)으로는 못 간다
    const inX = SEA_FARM_X0 + Math.round(SEA_FARM_W / 4);
    for (let t = 1_100; t <= 9_000; t += 100) core.message(a, move(inX, westWater.y, STATE.boat), t);
    const p = core.peer(1)!;
    expect(p.seatId).toBe("pU2");
    expect(seaFarmRideBlocked(p.x, p.y, 0)).toBe(false);
  });
});

describe("12/13 양식장 판 위를 걷는 사람은 판 밖(물)으로 걸어 나가지 못한다 (실시간 서버 — 화면과 같은 seaFarmWalkFix)", () => {
  const C = SEA_FARM_C;
  it("둘레 바깥 가장자리 너머로 걷는 MOVE → 판 가장자리에 붙잡는다 (가장자리 따라 걸음은 그대로)", () => {
    const { core, join } = setup();
    const a = join("a", { x: C.x, y: C.y + SEA_FARM_RO - 4 });
    core.message(a, move(C.x + 6, C.y + SEA_FARM_RO + 8), 100);
    const p = core.peer(1)!;
    expect(onSeaFarmDeck(p.x, p.y)).toBe(true);
    expect(Math.hypot(p.x - C.x, p.y - C.y)).toBeGreaterThan(SEA_FARM_RO - 1);
    expect(p.x).toBeGreaterThan(C.x + 3);
  });
  it("헤엄 자세·사다리 칸·순간이동은 그대로", () => {
    const { core, join } = setup();
    const l = SEA_FARM_LADDERS[0];
    const a = join("a", l.top);
    core.message(a, move(l.x, l.foot.y, STATE.walk), 100);
    expect(core.peer(1)).toMatchObject({ x: l.x, y: l.foot.y });
    const b = join("b", { x: C.x, y: C.y + SEA_FARM_RO - 4 });
    core.message(b, move(C.x, C.y + SEA_FARM_RO + 6, STATE.swim), 100);
    expect(core.peer(2)).toMatchObject({ x: C.x, y: C.y + SEA_FARM_RO + 6 });
  });
});

