import {
  AVATAR_COLORS,
  CAMP_ARRIVE,
  CAMP_FISHING_SPOTS,
  CAMP_PIER,
  CAMP_RAFTS,
  campRaftDeck,
  campRaftSpots,
  DIR,
  SNOWBALL_HIT_WINDOW_MS,
  SNOWBALL_INTERVAL_MS,
  SNOWBALL_KEEP,
  SNOWBALL_PER_MINUTE,
  SNOWBALL_SERVER_INTERVAL_MS,
  SPAWN,
  STATE,
  encodeEvent,
  encodeMove,
  type C2S,
  type Grant,
  type S2C,
  type StateId,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { ChannelCore, type ChannelHost, type JoinTicket, type PeerRecord } from "./channel";

// 11/18 마을·캠핑장 눈싸움: 던지기는 같은 맵 다른 사람에게 중계, 맞음은 맞은 사람이 신고하면 서버가 최근 던지기·위치만 보고 모두에게

type Conn = { id: string; out: (string | ArrayBuffer)[]; att?: PeerRecord | null };
type Where = { camp?: boolean; sea?: boolean; map?: "camp" | "sea"; known?: "camp"; spawn?: { x: number; y: number } };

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
    verifyGrant: async (token) => JSON.parse(token) as Grant,
    claimNonce: () => true,
  };
  const core = new ChannelCore<Conn>({ capacity: 40, graceMs: 20_000, ...(room ? { room: true } : {}) }, host);
  const join = (id: string, o: Where = {}) => {
    const c: Conn = { id, out: [] };
    const t: JoinTicket = {
      visitorId: id,
      name: id,
      color: AVATAR_COLORS[0],
      channel: room ? 0 : 1,
      spawn: o.spawn,
      look: [],
      body: "hood",
      ...(room ? { room: "village" } : {}),
      ...(o.camp ? { camp: true as const } : {}),
      ...(o.sea ? { sea: true as const } : {}),
      ...(o.map ? { map: o.map } : {}),
      ...(o.known ? { known: o.known } : {}),
    };
    core.join(c, t, 0);
    return c;
  };
  return { core, join };
}

const events = (c: Conn) => c.out.filter((d): d is string => typeof d === "string").map((d) => JSON.parse(d) as S2C);
const of = <T extends S2C["t"]>(c: Conn, t: T) => events(c).filter((e): e is Extract<S2C, { t: T }> => e.t === t);
const send = (m: C2S) => encodeEvent(m);
const move = (x: number, y: number, state: StateId = STATE.idle) => encodeMove({ x, y, state, dir: DIR.right, seq: 0 });
const A = { x: SPAWN.x - 60, y: SPAWN.y + 40 };
const B = { x: SPAWN.x + 20, y: SPAWN.y + 40 };
const throwAtB = (x = A.x, y = A.y) => send({ t: "snowball", x, y, tx: x + 140, ty: y });
/** 던지기 간격 한 칸 */
const T = SNOWBALL_INTERVAL_MS;

describe("snowfight", () => {
  it("던지기는 번호를 붙여 같은 맵 다른 사람에게, 던진 사람·다른 맵에는 안 간다", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    const c = join("c", { camp: true, map: "camp", spawn: CAMP_ARRIVE });
    core.message(a, throwAtB(), 1000);
    expect(of(b, "snowball")).toEqual([{ t: "snowball", sid: 1, n: 1, x: A.x, y: A.y, tx: A.x + 140, ty: A.y }]);
    expect(of(a, "snowball")).toEqual([]);
    expect(of(c, "snowball")).toEqual([]);
  });

  it("간격·출발점·거리·자세를 본다", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    core.message(a, throwAtB(), 1000);
    core.message(a, throwAtB(), 1000 + SNOWBALL_SERVER_INTERVAL_MS - 1);
    expect(of(b, "snowball")).toHaveLength(1);
    // 서버 위치에서 먼 출발점, 너무 먼 떨어질 곳
    core.message(a, send({ t: "snowball", x: A.x + 200, y: A.y, tx: A.x + 300, ty: A.y }), 1000 + T);
    core.message(a, send({ t: "snowball", x: A.x, y: A.y, tx: A.x + 400, ty: A.y }), 1000 + 2 * T);
    expect(of(b, "snowball")).toHaveLength(1);
    // 앉아 있으면 못 던진다
    core.message(a, move(A.x, A.y, STATE.sitGround), 1000 + 3 * T - 500);
    core.message(a, throwAtB(), 1000 + 3 * T);
    expect(of(b, "snowball")).toHaveLength(1);
    core.message(a, move(A.x, A.y, STATE.walk), 1000 + 4 * T - 500);
    core.message(a, throwAtB(), 1000 + 4 * T);
    expect(of(b, "snowball").map((e) => e.n)).toEqual([1, 2]);
  });

  it("바닷가·실내·방에서는 던지지 않는다", () => {
    const { core, join } = setup();
    const s1 = join("s1", { sea: true, map: "sea", spawn: { x: 600, y: 700 } });
    const s2 = join("s2", { sea: true, map: "sea", spawn: { x: 640, y: 700 } });
    core.message(s1, send({ t: "snowball", x: 600, y: 700, tx: 740, ty: 700 }), 1000);
    expect(of(s2, "snowball")).toEqual([]);
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    core.message(a, send({ t: "away", on: true }), 500);
    core.message(a, throwAtB(), 1000);
    expect(of(b, "snowball")).toEqual([]);
    const r = setup(true);
    const ra = r.join("ra", { spawn: A });
    const rb = r.join("rb", { spawn: B });
    r.core.message(ra, throwAtB(), 1000);
    expect(of(rb, "snowball")).toEqual([]);
  });

  it("맞음: 길 근처면 같은 맵 모두에게 한 번만, 늦거나 멀거나 모르는 번호는 버린다", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    const c = join("c", { spawn: { x: A.x, y: A.y + 200 } });
    core.message(a, throwAtB(), 1000);
    core.message(b, send({ t: "snowHit", by: 1, n: 9 }), 1300);
    expect(of(a, "snowHit")).toEqual([]);
    core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1500);
    const hit = { t: "snowHit", sid: 2, by: 1, n: 1 };
    expect(of(a, "snowHit")).toEqual([hit]);
    expect(of(b, "snowHit")).toEqual([hit]);
    expect(of(c, "snowHit")).toEqual([hit]);
    // 같은 눈은 한 사람만 (다시 신고해도, 다른 사람이 신고해도)
    core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 2000);
    core.message(c, send({ t: "snowHit", by: 1, n: 1 }), 2000);
    expect(of(a, "snowHit")).toHaveLength(1);
    // 길에서 먼 사람(c)의 신고, 너무 늦은 신고
    const t2 = 1000 + T;
    core.message(a, throwAtB(), t2);
    expect(of(b, "snowball").map((e) => e.n)).toEqual([1, 2]);
    core.message(c, send({ t: "snowHit", by: 1, n: 2 }), t2 + 300);
    core.message(b, send({ t: "snowHit", by: 1, n: 2 }), t2 + SNOWBALL_HIT_WINDOW_MS + 1);
    expect(of(a, "snowHit")).toHaveLength(1);
    // 나에게 던진 눈을 내가 신고할 수 없다
    const t3 = 1000 + 3 * T;
    core.message(a, throwAtB(), t3);
    core.message(a, send({ t: "snowHit", by: 1, n: 3 }), t3 + 200);
    expect(of(a, "snowHit")).toHaveLength(1);
  });

  it(`최근 ${SNOWBALL_KEEP}개까지만 기억한다, 다른 맵 사람은 신고할 수 없다`, () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    for (let i = 0; i <= SNOWBALL_KEEP; i++) core.message(a, throwAtB(), 1000 + i * T);
    expect(of(b, "snowball")).toHaveLength(SNOWBALL_KEEP + 1);
    core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1000 + SNOWBALL_KEEP * T + 100);
    expect(of(b, "snowHit")).toEqual([]);
    core.message(b, send({ t: "snowHit", by: 1, n: SNOWBALL_KEEP + 1 }), 1000 + SNOWBALL_KEEP * T + 300);
    expect(of(b, "snowHit")).toHaveLength(1);
    const { core: k, join: j } = setup();
    const ka = j("ka", { camp: true, spawn: A });
    const kb = j("kb", { camp: true, map: "camp", spawn: CAMP_ARRIVE });
    k.message(ka, throwAtB(), 1000);
    k.message(kb, send({ t: "snowHit", by: 1, n: 1 }), 1200);
    expect(of(ka, "snowHit")).toEqual([]);
  });

  it("앉은 사람도 맞는다 (실내에 들어간 사람만 아니다)", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    core.message(b, move(B.x, B.y, STATE.sitGround), 500);
    core.message(a, throwAtB(), 1000);
    core.message(b, send({ t: "snowHit", by: 1, n: 1, h: 8 }), 1400);
    expect(of(a, "snowHit")).toHaveLength(1);
    core.message(b, send({ t: "away", on: true }), 1500);
    core.message(a, throwAtB(), 1000 + T);
    core.message(b, send({ t: "snowHit", by: 1, n: 2 }), 1000 + T + 400);
    expect(of(a, "snowHit")).toHaveLength(1);
  });

  it("맞은 높이(h)를 그대로 모두에게", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    core.message(a, throwAtB(), 1000);
    core.message(b, send({ t: "snowHit", by: 1, n: 1, h: 14 }), 1400);
    expect(of(a, "snowHit")).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1, h: 14 }]);
  });

  it("3초 간격(서버 2초 — 12/3 요리 쿨타임 버프 2.1초까지 받는다), 1분에 SNOWBALL_PER_MINUTE개 넘게 보내면 버린다", () => {
    const { core, join } = setup();
    const a = join("a", { spawn: A });
    const b = join("b", { spawn: B });
    core.message(a, throwAtB(), 1000);
    core.message(a, throwAtB(), 1000 + 1500);
    core.message(a, throwAtB(), 1000 + SNOWBALL_SERVER_INTERVAL_MS);
    expect(of(b, "snowball").map((e) => e.n)).toEqual([1, 2]);
    // 1분 안에 메시지를 마구 보내면 (간격 때문에 버린 것도 센다) 상한을 넘은 뒤로는 간격이 지나도 버린다
    const { core: k, join: j } = setup();
    const ka = j("ka", { spawn: A });
    const kb = j("kb", { spawn: B });
    // 상한만큼을 서버 간격(2초) 안에 몰아 보낸다 (첫 것만 받는다)
    for (let i = 0; i < SNOWBALL_PER_MINUTE; i++) k.message(ka, throwAtB(), 1000 + i * 50);
    k.message(ka, throwAtB(), 1000 + SNOWBALL_INTERVAL_MS * 4);
    expect(of(kb, "snowball")).toHaveLength(1);
    k.message(ka, throwAtB(), 61_000 + SNOWBALL_PER_MINUTE * 50);
    expect(of(kb, "snowball")).toHaveLength(2);
  });

  // 12/5 화면 꺼진 사람(탭 숨김·폰 화면 끔 — 자동 낚시는 계속)은 던진 사람 화면이 대신 판정한다 (snowHitFor)
  describe("화면 꺼짐 대신 맞음", () => {
    it("dim은 같은 맵 다른 사람에게, 늦게 온 사람은 PeerInfo.dim, 방·같은 값·너무 잦은 것은 버린다", () => {
      const { core, join } = setup();
      const a = join("a", { spawn: A });
      const b = join("b", { spawn: B });
      core.message(b, send({ t: "dim", on: true }), 1000);
      expect(of(a, "dim")).toEqual([{ t: "dim", sid: 2, on: true }]);
      expect(of(b, "dim")).toEqual([]);
      core.message(b, send({ t: "dim", on: false }), 1200); // 0.5초 안
      core.message(b, send({ t: "dim", on: true }), 2000); // 같은 값
      expect(of(a, "dim")).toHaveLength(1);
      expect(core.peer(2)!.dim).toBe(true);
      const c = join("c", { spawn: A });
      const w = of(c, "welcome")[0];
      expect(w.peers.find((p) => p.sid === 2)?.dim).toBe(true);
      expect(w.peers.find((p) => p.sid === 1)?.dim).toBeUndefined();
      core.message(b, send({ t: "dim", on: false }), 3000);
      expect(of(a, "dim").at(-1)).toEqual({ t: "dim", sid: 2, on: false });
      expect(core.peer(2)!.dim).toBeUndefined();
      const r = setup(true);
      const ra = r.join("ra", { spawn: A });
      const rb = r.join("rb", { spawn: B });
      r.core.message(rb, send({ t: "dim", on: true }), 1000);
      expect(of(ra, "dim")).toEqual([]);
    });

    it("화면 꺼진 사람: 던진 사람의 대신 신고로 같은 맵 모두에게 snowHit (본인 신고와 똑같이), 한 공은 한 번만", () => {
      const { core, join } = setup();
      const a = join("a", { spawn: A });
      const b = join("b", { spawn: B });
      const c = join("c", { spawn: { x: A.x, y: A.y + 200 } });
      core.message(b, send({ t: "dim", on: true }), 500);
      core.message(a, throwAtB(), 1000);
      core.message(a, send({ t: "snowHitFor", sid: 2, h: 12 }), 1400);
      const hit = { t: "snowHit", sid: 2, by: 1, n: 1, h: 12 };
      expect(of(a, "snowHit")).toEqual([hit]);
      expect(of(b, "snowHit")).toEqual([hit]);
      expect(of(c, "snowHit")).toEqual([hit]);
      // 같은 공을 다시 (대신 신고·본인 신고 모두) — 버린다
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 1800);
      core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1800);
      expect(of(a, "snowHit")).toHaveLength(1);
      // 다음 공은 다시 맞는다
      core.message(a, throwAtB(), 1000 + T);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 1000 + T + 400);
      expect(of(c, "snowHit").at(-1)).toEqual({ t: "snowHit", sid: 2, by: 1, n: 2 });
    });

    it("화면 켜진 사람은 대신 신고를 받지 않는다 (본인 화면이 판정)", () => {
      const { core, join } = setup();
      const a = join("a", { spawn: A });
      const b = join("b", { spawn: B });
      core.message(a, throwAtB(), 1000);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 1400);
      expect(of(a, "snowHit")).toEqual([]);
      // 켰다 껐다 다시 켰다 → 켜짐
      core.message(b, send({ t: "dim", on: true }), 1500);
      core.message(b, send({ t: "dim", on: false }), 2100);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 2200);
      expect(of(a, "snowHit")).toEqual([]);
      // 본인 신고는 그대로
      core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 2300);
      expect(of(a, "snowHit")).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1 }]);
    });

    it("길에서 먼 사람·늦은 신고·실내·다른 맵·나 자신·던진 적 없음은 버린다", () => {
      const { core, join } = setup();
      const a = join("a", { spawn: A });
      const b = join("b", { spawn: B });
      const far = join("far", { spawn: { x: A.x, y: A.y + 200 } });
      const k = join("k", { camp: true, map: "camp", spawn: CAMP_ARRIVE });
      for (const x of [b, far, k]) core.message(x, send({ t: "dim", on: true }), 500);
      // 던진 적 없음
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 900);
      core.message(a, throwAtB(), 1000);
      core.message(a, send({ t: "snowHitFor", sid: 3 }), 1300); // 길에서 멀다
      core.message(a, send({ t: "snowHitFor", sid: 4 }), 1600); // 다른 맵
      core.message(a, send({ t: "snowHitFor", sid: 1 }), 1900); // 나
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 1000 + SNOWBALL_HIT_WINDOW_MS + 1); // 늦음
      expect(of(a, "snowHit")).toEqual([]);
      // 실내에 들어간 사람
      core.message(b, send({ t: "away", on: true }), 1000 + T - 100);
      core.message(a, throwAtB(), 1000 + T);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 1000 + T + 300);
      expect(of(a, "snowHit")).toEqual([]);
      // 맞은 사람이 신고해도 남의 공을 대신 신고할 수는 없다 (b가 a의 공으로 far를)
      core.message(b, send({ t: "away", on: false }), 1000 + 2 * T - 100);
      core.message(a, throwAtB(), 1000 + 2 * T);
      core.message(b, send({ t: "snowHitFor", sid: 3 }), 1000 + 2 * T + 300);
      expect(of(a, "snowHit")).toEqual([]);
    });

    it("앉아서 자동 낚시 중인 화면 꺼진 사람도 맞고 자리는 그대로, 너무 잦은 대신 신고는 버린다", () => {
      const { core, join } = setup();
      const a = join("a", { spawn: A });
      const b = join("b", { spawn: B });
      core.message(b, move(B.x, B.y, STATE.sitGround), 400);
      core.message(b, send({ t: "dim", on: true }), 500);
      core.message(a, throwAtB(), 1000);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 1300);
      expect(of(a, "snowHit")).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1 }]);
      expect(core.peer(2)!.state).toBe(STATE.sitGround);
      // 아직 안 맞은 공 두 개: 가장 오래된 것부터, 200ms 안 두 번째 신고는 버린다
      core.message(a, throwAtB(), 3000);
      core.message(a, throwAtB(), 5000);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 5100);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 5150);
      expect(of(a, "snowHit").map((e) => e.n)).toEqual([1, 2]);
      core.message(a, send({ t: "snowHitFor", sid: 2 }), 5400);
      expect(of(a, "snowHit").map((e) => e.n)).toEqual([1, 2, 3]);
    });

    it("재접속 유예 동안에도 화면 꺼짐을 기억한다 (저장 기록)", () => {
      const { core, join } = setup();
      join("a", { spawn: A });
      const b = join("b", { spawn: B });
      core.message(b, send({ t: "dim", on: true }), 500);
      expect(b.att?.dim).toBe(true);
    });
  });

  it("캠핑장끼리도 된다", () => {
    const { core, join } = setup();
    const p = { x: CAMP_ARRIVE.x + 40, y: CAMP_ARRIVE.y };
    const a = join("a", { camp: true, map: "camp", spawn: p });
    const b = join("b", { camp: true, map: "camp", spawn: { x: p.x + 60, y: p.y } });
    core.message(a, send({ t: "snowball", x: p.x, y: p.y, tx: p.x + 140, ty: p.y }), 1000);
    expect(of(b, "snowball")).toHaveLength(1);
    core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1400);
    expect(of(a, "snowHit")).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1 }]);
  });
  // 11/28 운영자 「좌대 안에서 던지면 밖에 사람 맞게」 · 11/29 「좌대에서 자동 낚시 중인 사람도 맞아야 함」 (좌대 위 안 맞기 snowSafeSpot은 뺐다)
  describe("좌대", () => {
    const R1 = CAMP_RAFTS[0]; // 잔교에 붙은 1번
    const deck = { x: R1.x, y: R1.y - 20 };
    const pier = { x: R1.x, y: CAMP_PIER.y + 4 };
    const camp = (spawn: { x: number; y: number }) => ({ camp: true as const, map: "camp" as const, known: "camp" as const, spawn });
    const ball = (f: { x: number; y: number }, to: { x: number; y: number }) => send({ t: "snowball", x: f.x, y: f.y, tx: to.x, ty: to.y });

    it("좌대 위에서 던진 눈은 잔교 사람에게 날아가 맞는다", () => {
      const { core, join } = setup();
      const a = join("a", camp(deck));
      const b = join("b", camp(pier));
      core.message(a, ball(deck, { x: deck.x, y: deck.y - 130 }), 1000);
      expect(of(b, "snowball")).toHaveLength(1);
      core.message(b, send({ t: "snowHit", by: 1, n: 1, h: 12 }), 1400);
      expect(of(a, "snowHit")).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1, h: 12 }]);
    });

    it("11/29 좌대 여섯 마루 어디에 서 있어도 맞는다 (밖 물·잔교 쪽에서 던진 눈) — 마루 바로 밖 물도 맞는다", () => {
      for (const r of CAMP_RAFTS) {
        const d = campRaftDeck(r);
        const cells: { x: number; y: number }[] = [];
        for (let y = d.y; y <= d.y + d.h; y += 4) for (let x = d.x; x <= d.x + d.w; x += 6) cells.push({ x, y });
        cells.push({ x: d.x + d.w, y: d.y + d.h }, { x: r.x, y: d.y + d.h + 6 }, { x: d.x - 3, y: d.y + 10 });
        for (const c of cells) {
          const { core, join } = setup();
          const from = { x: c.x, y: c.y + 90 };
          const a = join("a", camp(from));
          const b = join("b", camp(c));
          core.message(a, ball(from, { x: c.x, y: c.y - 40 }), 1000);
          core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1400);
          expect(of(a, "snowHit"), `${r.n}번 (${c.x},${c.y})`).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1 }]);
        }
      }
    });

    it("11/29 좌대 의자에 앉아(자동) 낚시 중이어도 다른 좌대·잔교에서 던진 눈에 맞고, 맞아도 자리에 그대로 앉아 있다", () => {
      for (const r of CAMP_RAFTS) {
        const { core, join } = setup();
        const s = CAMP_FISHING_SPOTS.find((f) => f.id === campRaftSpots(r.n)[0])!;
        const other = CAMP_RAFTS.find((q) => q.n === (r.n === 3 || r.n === 6 ? r.n - 1 : r.n + 1))!;
        const from = { x: other.x, y: other.y - 20 };
        const a = join("a", camp(from));
        const b = join("b", camp({ x: s.x, y: s.y }));
        const c = join("c", camp({ x: s.x, y: CAMP_PIER.y + (r.link ? 4 : -4) }));
        core.message(b, send({ t: "sit", seatId: s.id }), 900);
        expect(core.peer(2)!.seatId, `${r.n}번 앉음`).toBe(s.id);
        // 옆 좌대 마루에서 의자 쪽으로
        core.message(a, ball(from, { x: s.x + Math.sign(s.x - from.x) * 30, y: s.y }), 1000);
        core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1400);
        expect(of(a, "snowHit"), `${r.n}번 ← ${other.n}번`).toEqual([{ t: "snowHit", sid: 2, by: 1, n: 1 }]);
        // 잔교에서 (다음 던지기)
        core.message(c, ball({ x: s.x, y: CAMP_PIER.y + (r.link ? 4 : -4) }, { x: s.x, y: s.y + (r.link ? 30 : -30) }), 1000 + T);
        core.message(b, send({ t: "snowHit", by: 3, n: 1 }), 1000 + T + SNOWBALL_HIT_WINDOW_MS / 2);
        expect(of(c, "snowHit").filter((e) => e.by === 3), `${r.n}번 ← 잔교`).toEqual([{ t: "snowHit", sid: 2, by: 3, n: 1 }]);
        // 맞아도 자리를 놓지 않는다 (자동 낚시는 자리에 앉은 채로 이어진다)
        expect(core.peer(2)!.seatId).toBe(s.id);
      }
    });

    it("좌대로 걸어 올라가는 중·판자 다리 위도 맞는다", () => {
      const { core, join } = setup();
      const bridge = { x: R1.x - 18, y: CAMP_PIER.y + CAMP_PIER.w / 2 + 6 };
      const from = { x: bridge.x, y: CAMP_PIER.y - 6 };
      const a = join("a", camp(from));
      const b = join("b", camp(bridge));
      const down = { x: bridge.x, y: from.y + 130 };
      core.message(b, move(bridge.x, R1.y - 24, STATE.walk), 900);
      core.message(a, ball(from, down), 1000);
      core.message(b, send({ t: "snowHit", by: 1, n: 1 }), 1300);
      expect(of(a, "snowHit")).toHaveLength(1);
    });
  });
});
