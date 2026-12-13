import { describe, expect, it } from "vitest";
import { seatSlotIn } from "./camp";
import { SEA_BREAKWATER_TIP, SEA_DIVE_STOP, SEA_FISHING_SPOTS, SEA_HEIGHT, SEA_ROCKS, SEA_WIDTH, seaFishBobber, seaFishingSpotById, seaWet } from "./sea";
import {
  SEA_FARM_BOAT,
  SEA_FARM_BRIDGE,
  SEA_FARM_C,
  SEA_FARM_COUNTER,
  SEA_FARM_H,
  SEA_FARM_LADDERS,
  SEA_FARM_LAND,
  SEA_FARM_LANDING,
  SEA_FARM_LEGACY_SPOTS,
  SEA_FARM_OLD_Y0,
  SEA_FARM_PADS,
  SEA_FARM_RI,
  SEA_FARM_RIM_SPOTS,
  SEA_FARM_RO,
  SEA_FARM_RP,
  SEA_FARM_SPOTS,
  SEA_FARM_W,
  SEA_FARM_X0,
  SEA_FARM_Y0,
  inSeaFarmPool,
  onSeaFarmDeck,
  seaFarmCanonSpot,
  seaFarmExit,
  seaFarmMovedPos,
  seaFarmOfSpot,
  seaFarmPenAt,
  seaFarmPushOut,
  seaFarmRectHit,
  seaFarmSolid,
  seaFarmSpotId,
  seaFarmSwimBlocked,
  seaFarmDeckClamp,
  seaFarmWalkFix,
  SEA_FARM_WALK_JUMP,
  seaFarmWalkOk,
} from "./seaFarm";

const C = SEA_FARM_C;
const LANE_Y = SEA_HEIGHT - 104;

// 12/12 둥근 양식장 (시안 4차 확정): 둘레 통로(누구나) + 안쪽 좌대 6자리(입장권) + 북쪽 입구 마루
describe("달물결 양식장 (둥근 판)", () => {
  it("크기: 가두리 지름 388 · 통로 폭 28 · 좌대 판 지름 66 · 가운데 (1480,1108)", () => {
    expect(SEA_FARM_RI * 2).toBe(388);
    expect(SEA_FARM_RO - SEA_FARM_RI).toBe(28);
    expect(SEA_FARM_RP * 2).toBe(66);
    expect(C).toEqual({ x: 1480, y: 1108 });
    expect(SEA_FARM_PADS.map((p) => p.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("맵 안 · 등대 끝 데크·잠수 정류장·바위·배 길과 안 겹침", () => {
    expect(SEA_FARM_X0 + SEA_FARM_W).toBeLessThanOrEqual(SEA_WIDTH - 40);
    expect(SEA_FARM_Y0 + SEA_FARM_H).toBeLessThan(LANE_Y - 90);
    // 등대 끝 데크 아래 물을 두고 입구 마루 (사다리 밑까지 헤엄칠 물)
    const T = SEA_BREAKWATER_TIP;
    expect(SEA_FARM_LAND.y0 - (T.y + T.h)).toBeGreaterThanOrEqual(70);
    for (const l of SEA_FARM_LADDERS) expect(l.foot.y).toBeGreaterThan(T.y + T.h + 60);
    const D = SEA_DIVE_STOP;
    expect(seaFarmRectHit(D, 60)).toBe(false);
    // 막는 바위(발밑 타원)와 양식장 몸이 30px 넘게 떨어진다
    for (const r of SEA_ROCKS) {
      if (r.small) continue;
      for (let a = 0; a < 64; a++) {
        const t = (a / 64) * Math.PI * 2;
        expect(seaFarmSolid(r.x + Math.cos(t) * r.rx, r.y + Math.sin(t) * r.ry, 30), `바위 ${r.x},${r.y}`).toBe(false);
      }
    }
  });

  it("좌대 판: 안쪽으로 튀어나옴 · 판끼리 물 100px 넘게 · 의자는 판 안 · 판은 통로와 이어짐", () => {
    for (const p of SEA_FARM_PADS) {
      const d = Math.hypot(p.pc.x - C.x, p.pc.y - C.y);
      expect(d).toBeLessThan(SEA_FARM_RI);
      expect(d + SEA_FARM_RP).toBeGreaterThan(SEA_FARM_RI);
      expect(seaFarmPenAt(p.seat.x, p.seat.y)).toBe(p.n);
      expect(onSeaFarmDeck(p.seat.x, p.seat.y)).toBe(true);
      // 판 가운데와 통로 사이 (목) 걸어서 이어진다
      for (let k = 0; k <= 10; k++) {
        const r = d + ((SEA_FARM_RI + 10 - d) * k) / 10;
        expect(onSeaFarmDeck(C.x + p.ux * r, C.y + p.uy * r)).toBe(true);
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = SEA_FARM_PADS[i].pc;
      const b = SEA_FARM_PADS[(i + 1) % 6].pc;
      expect(Math.hypot(a.x - b.x, a.y - b.y) - SEA_FARM_RP * 2).toBeGreaterThan(100);
    }
  });

  it("보는 쪽: 가두리 가운데 · 찌는 가두리 물 (판·통로 아님) · 위를 보는 자리는 5번 하나", () => {
    expect(SEA_FARM_PADS.filter((p) => p.face === "up").map((p) => p.n)).toEqual([5]);
    for (const s of SEA_FARM_SPOTS) {
      const b = seaFishBobber(s);
      const p = SEA_FARM_PADS.find((q) => q.n === seaFarmOfSpot(s.id))!;
      // 찌 방향이 가운데 쪽
      expect(Math.hypot(b.x - C.x, b.y - C.y)).toBeLessThan(Math.hypot(s.x - C.x, s.y - C.y));
      // 받침 너머 부채꼴 찌(받침에서 28~35, 옆 ±22)가 모두 가두리 물
      const vert = p.face === "down" || p.face === "up";
      const f = { left: [-1, 0], right: [1, 0], down: [0, 1], up: [0, -1] }[p.face];
      for (const [o, dp] of [[-22, 28], [-8, 35], [8, 35], [22, 28]]) {
        const ex = p.rack.x + f[0] * dp + (vert ? o : 0);
        const ey = p.rack.y + f[1] * dp + (vert ? 0 : o);
        expect(inSeaFarmPool(ex, ey), `${p.n}번 찌 ${ex},${ey}`).toBe(true);
      }
    }
  });

  it("낚시 자리 여섯: 좌대 판 위 · 번호 맞음 · 다른 낚시 자리와 id 안 겹침 · 바닷가 좌석", () => {
    expect(SEA_FARM_SPOTS.map((s) => s.id)).toEqual(["f_farm1", "f_farm2", "f_farm3", "f_farm4", "f_farm5", "f_farm6"]);
    const ids = new Set(SEA_FISHING_SPOTS.map((s) => s.id));
    SEA_FARM_SPOTS.forEach((s, i) => {
      expect(ids.has(s.id)).toBe(false);
      expect(seaFarmOfSpot(s.id)).toBe(i + 1);
      expect(seaFarmPenAt(s.x, s.y)).toBe(i + 1);
      expect(seaFishingSpotById(s.id)).toBe(s);
      expect(s.water).toBe("sea");
      expect(seatSlotIn("sea", s.id)?.kind).toBe("fish");
    });
  });

  it("둘레 일반 낚시 9곳: 누구나(좌대 아님) · 판 위 · 찌는 바깥 바다(물때 상관없이) · 바닷가 낚시 자리", () => {
    expect(SEA_FARM_RIM_SPOTS).toHaveLength(9);
    for (const s of SEA_FARM_RIM_SPOTS) {
      expect(onSeaFarmDeck(s.x, s.y)).toBe(true);
      expect(seaFarmPenAt(s.x, s.y)).toBeNull();
      expect(seaFarmOfSpot(s.id)).toBeNull();
      expect(SEA_FISHING_SPOTS.some((q) => q.id === s.id)).toBe(true);
      const b = seaFishBobber(s);
      expect(seaFarmSolid(b.x, b.y)).toBe(false);
      expect(seaWet(b.x, b.y, 0)).toBe(true);
      // 찌가 바위에 떨어지지 않는다
      for (const r of SEA_ROCKS) expect(((b.x - r.x) / (r.rx + 6)) ** 2 + ((b.y - r.y) / (r.ry + 6)) ** 2).toBeGreaterThan(1);
      expect(b.x).toBeLessThan(SEA_WIDTH - 20);
    }
  });

  it("가두리 물은 판이 아니다 · 둘레 통로는 좌대 판이 아니다 (누구나)", () => {
    expect(onSeaFarmDeck(C.x, C.y)).toBe(false);
    expect(inSeaFarmPool(C.x, C.y)).toBe(true);
    for (let a = 0; a < 360; a += 7) {
      const t = (a * Math.PI) / 180;
      const x = C.x + Math.cos(t) * (SEA_FARM_RI + 14);
      const y = C.y + Math.sin(t) * (SEA_FARM_RI + 14);
      expect(onSeaFarmDeck(x, y)).toBe(true);
      expect(seaFarmPenAt(x, y)).toBeNull();
    }
    expect(onSeaFarmDeck(SEA_FARM_X0 - 20, C.y)).toBe(false);
  });

  it("내려보낼 자리는 좌대 게이트 바로 바깥 둘레 통로", () => {
    for (const p of SEA_FARM_PADS) {
      const e = seaFarmExit(p.n);
      expect(onSeaFarmDeck(e.x, e.y)).toBe(true);
      expect(seaFarmPenAt(e.x, e.y)).toBeNull();
      expect(Math.hypot(e.x - p.gm.x, e.y - p.gm.y)).toBeLessThan(16);
    }
  });

  it("사다리 하나: 밑은 물(막이 밖) · 위는 입구 마루 · 창구는 입구 마루 위", () => {
    expect(SEA_FARM_LADDERS).toHaveLength(1);
    const l = SEA_FARM_LADDERS[0];
    expect(onSeaFarmDeck(l.foot.x, l.foot.y)).toBe(false);
    expect(seaFarmSwimBlocked(l.foot.x, l.foot.y)).toBe(false);
    expect(onSeaFarmDeck(l.top.x, l.top.y)).toBe(true);
    // 밑 → 위 길은 헤엄 막이에 걸리지 않는다
    for (let y = l.foot.y; y <= l.top.y; y++) expect(seaFarmSwimBlocked(l.x, y), `${y}`).toBe(false);
    expect(onSeaFarmDeck(SEA_FARM_COUNTER.x, SEA_FARM_COUNTER.y)).toBe(true);
    expect(onSeaFarmDeck(SEA_FARM_LANDING.x, SEA_FARM_LANDING.y)).toBe(true);
  });

  it("헤엄 막이: 둘레 바깥·입구 마루·다리·관리선 둘레로 못 들어간다 (사다리 칸만)", () => {
    for (let a = 0; a < 360; a += 5) {
      const t = (a * Math.PI) / 180;
      if (a < 260 || a > 280) expect(seaFarmSwimBlocked(C.x + Math.cos(t) * (SEA_FARM_RO + 2), C.y + Math.sin(t) * (SEA_FARM_RO + 2)), `${a}`).toBe(true);
      // 북쪽(다리·입구 마루 자리)은 빼고 둘레 8px 밖은 헤엄친다
      if (a < 245 || a > 295) expect(seaFarmSwimBlocked(C.x + Math.cos(t) * (SEA_FARM_RO + 8), C.y + Math.sin(t) * (SEA_FARM_RO + 8)), `${a}`).toBe(false);
    }
    expect(seaFarmSwimBlocked(C.x, C.y)).toBe(true);
    expect(seaFarmSwimBlocked(SEA_FARM_BOAT.x0 + 20, SEA_FARM_BOAT.y0 + 8)).toBe(true);
    expect(seaFarmSwimBlocked(SEA_FARM_LAND.x0 - 2, SEA_FARM_LAND.y0 + 20)).toBe(true);
    expect(seaFarmSwimBlocked(SEA_FARM_BRIDGE.x0 - 2, SEA_FARM_BRIDGE.y0 + 8)).toBe(true);
    // 밀어낸 자리는 막이 밖
    for (const [x, y] of [[C.x, C.y], [C.x + 200, C.y + 40], [SEA_FARM_LAND.x0 + 10, SEA_FARM_LAND.y0 + 10], [SEA_FARM_BOAT.x0 + 30, SEA_FARM_BOAT.y0 + 10]]) {
      const o = seaFarmPushOut(x, y, 12);
      expect(seaFarmSolid(o.x, o.y, 10), `${x},${y}`).toBe(false);
    }
  });

  // 12/9 이사 (남쪽으로 184) · 12/12 둥근 양식장: 자리 id는 칸 번호, 옛 좌표 id는 새 id로 이어진다 (실서버 세션·입장권 끊기지 않게)
  it("옛 자리 id: 이사 전(y 690) 좌표 id는 같은 번호 새 id로", () => {
    const old = ["f_1453_749", "f_1541_749", "f_1629_749", "f_1453_803", "f_1541_803", "f_1629_803"];
    expect([...SEA_FARM_LEGACY_SPOTS.keys()]).toEqual(old);
    old.forEach((id, i) => {
      expect(seaFarmOfSpot(id)).toBe(i + 1);
      expect(seaFarmCanonSpot(id)).toBe(seaFarmSpotId(i + 1));
      expect(seaFishingSpotById(id)?.id).toBe(seaFarmSpotId(i + 1));
    });
    expect(seaFarmCanonSpot("f_782_660")).toBe("f_782_660");
    expect(seaFarmCanonSpot(seaFarmSpotId(3))).toBe(seaFarmSpotId(3));
  });

  it("옛 판(12/9 판 · 12/10~12/12 사각 판) 위에 서 있던 자리 → 새 판이 아니면 입구 마루로", () => {
    // 12/10~12/12 사각 판 북쪽 부잔교 (x 1356 + 120, y 874 + 40) · 관리 마루 창구 앞 (1712, 947) · 좌대 발판 의자 (1423, 933)
    for (const [x, y] of [[1476, 914], [1712, 947], [1423, 933], [1623, 1005]]) {
      const m = seaFarmMovedPos(x, y);
      if (onSeaFarmDeck(x, y)) expect(m).toBeNull();
      else {
        expect(m).toEqual(SEA_FARM_LANDING);
        expect(onSeaFarmDeck(m!.x, m!.y)).toBe(true);
      }
    }
    // 12/9 판 (위 끝 690) 위 · 그 밖 바다 · 새 판 위는 안 옮긴다 (or 입구 마루)
    const old = seaFarmMovedPos(1392 + 120, SEA_FARM_OLD_Y0 + 39);
    expect(old === null || onSeaFarmDeck(old.x, old.y)).toBe(true);
    expect(seaFarmMovedPos(800, 700)).toBeNull();
    expect(seaFarmMovedPos(SEA_FARM_LANDING.x, SEA_FARM_LANDING.y)).toBeNull();
  });

  it("12/13 가장자리 훑기: 판 위 걷는 사람은 원 둘레 안팎·좌대 판·입구 마루·다리 어느 가장자리를 어떤 각도·걸음으로 비벼도 판 밖으로 안 나가고 미끄러진다", () => {
    // 가장자리 자리 (판 위 바로 안쪽) + 바깥 방향
    const edges: { x: number; y: number; nx: number; ny: number }[] = [];
    const add = (x: number, y: number, nx: number, ny: number) => {
      if (!onSeaFarmDeck(x - nx * 3, y - ny * 3) || onSeaFarmDeck(x + nx * 4, y + ny * 4)) return;
      // 몸 상자가 판 위에 다 들어가는 가장 바깥 자리에서 시작
      for (let k = 0; k <= 12; k++) if (seaFarmWalkOk(x - nx * k, y - ny * k)) return void edges.push({ x: x - nx * k, y: y - ny * k, nx, ny });
    };
    for (let a = 0; a < 360; a += 3) {
      const ux = Math.cos((a * Math.PI) / 180);
      const uy = Math.sin((a * Math.PI) / 180);
      add(C.x + ux * SEA_FARM_RO, C.y + uy * SEA_FARM_RO, ux, uy);
      add(C.x + ux * SEA_FARM_RI, C.y + uy * SEA_FARM_RI, -ux, -uy);
      for (const p of SEA_FARM_PADS) add(p.pc.x + ux * SEA_FARM_RP, p.pc.y + uy * SEA_FARM_RP, ux, uy);
    }
    const L = SEA_FARM_LAND;
    const B = SEA_FARM_BRIDGE;
    for (let x = L.x0 + 1; x < L.x1; x += 3) {
      add(x, L.y0, 0, -1);
      add(x, L.y1, 0, 1);
    }
    for (let y = L.y0 + 1; y < L.y1; y += 3) {
      add(L.x0, y, -1, 0);
      add(L.x1, y, 1, 0);
    }
    for (let y = B.y0; y <= B.y1; y += 2) {
      add(B.x0, y, -1, 0);
      add(B.x1, y, 1, 0);
    }
    expect(edges.length).toBeGreaterThan(400);
    let slid = 0;
    let tries = 0;
    for (const e of edges)
      for (const step of [1.2, 2.5, 7, 15])
        for (const ang of [0, 30, -30, 60, -60, 85, -85]) {
          const r = (ang * Math.PI) / 180;
          const dx = (e.nx * Math.cos(r) - e.ny * Math.sin(r)) * step;
          const dy = (e.nx * Math.sin(r) + e.ny * Math.cos(r)) * step;
          let at = { x: e.x, y: e.y };
          for (let k = 0; k < 12; k++) {
            const next = { x: at.x + dx, y: at.y + dy };
            at = seaFarmWalkFix(at, next, false) ?? next;
            expect(onSeaFarmDeck(at.x, at.y)).toBe(true);
            expect(seaFarmWalkOk(at.x, at.y)).toBe(true);
          }
          if (Math.abs(ang) >= 60) {
            tries++;
            if (Math.abs((at.x - e.x) * -e.ny + (at.y - e.y) * e.nx) > step) slid++;
          }
        }
    // 비스듬히 비비면 대부분 가장자리를 따라 미끄러진다 (모서리·좌대 목 게이트 자리는 직전 자리에 선다)
    expect(slid / tries).toBeGreaterThan(0.9);
  });

  it("12/13 걷는 사람 붙잡기: 판 밖·순간이동·사다리는 그대로, 좌대 판 안팎이 바뀌는 자리로는 붙이지 않는다", () => {
    // 판 밖에서 시작(헤엄)하면 보지 않는다
    expect(seaFarmWalkFix({ x: C.x, y: C.y + SEA_FARM_RO + 20 }, { x: C.x, y: C.y + SEA_FARM_RO + 22 }, true)).toBeNull();
    // 순간이동
    expect(seaFarmWalkFix({ x: C.x, y: C.y + SEA_FARM_RO - 5 }, { x: C.x, y: C.y + SEA_FARM_RO + SEA_FARM_WALK_JUMP + 1 }, false)).toBeNull();
    // 바깥으로 한 걸음 → 둘레 바깥 가장자리
    const q = seaFarmWalkFix({ x: C.x, y: C.y + SEA_FARM_RO - 2 }, { x: C.x + 3, y: C.y + SEA_FARM_RO + 6 }, false)!;
    expect(seaFarmWalkOk(q.x, q.y)).toBe(true);
    expect(Math.hypot(q.x - C.x, q.y - C.y)).toBeGreaterThan(SEA_FARM_RO - 1);
    // 북쪽 가장자리(입구 마루 북변)는 몸 상자 높이만큼 안쪽에서 선다 (예전 막이와 같게 — 몸이 물 위로 안 나온다)
    const n = seaFarmWalkFix({ x: SEA_FARM_LAND.x0 + 20, y: SEA_FARM_LAND.y0 + 8 }, { x: SEA_FARM_LAND.x0 + 22, y: SEA_FARM_LAND.y0 - 2 }, false)!;
    expect(n.y).toBeGreaterThanOrEqual(SEA_FARM_LAND.y0 + 5);
    // 사다리: 서버(사다리 칸)·화면(타는 중)만 물로 내려간다
    const l = SEA_FARM_LADDERS[0];
    expect(seaFarmWalkFix(l.top, { x: l.x, y: SEA_FARM_LAND.y0 - 4 }, true)).toBeNull();
    expect(seaFarmWalkFix(l.top, { x: l.x, y: SEA_FARM_LAND.y0 - 4 }, false)).not.toBeNull();
    // 가두리 쪽 가장자리 (좌대 목 게이트 둘레): 물 쪽으로 붙잡을 때 좌대 판 안팎이 바뀌지 않는다 (게이트는 입장권 막이가 따로 본다)
    let near = 0;
    for (const p of SEA_FARM_PADS)
      for (let t = -40; t <= 40; t += 2)
        for (let a = 0; a < 360; a += 15) {
          const from = { x: p.gm.x + p.ux * 1 - p.uy * t, y: p.gm.y + p.uy * 1 + p.ux * t };
          if (!onSeaFarmDeck(from.x, from.y)) continue;
          const next = { x: from.x + Math.cos((a * Math.PI) / 180) * 9, y: from.y + Math.sin((a * Math.PI) / 180) * 9 };
          const to = seaFarmWalkFix(from, next, false);
          if (!to) continue;
          near++;
          expect(seaFarmPenAt(to.x, to.y)).toBe(seaFarmPenAt(from.x, from.y));
          expect(onSeaFarmDeck(to.x, to.y)).toBe(true);
        }
    expect(near).toBeGreaterThan(100);
    expect(seaFarmDeckClamp(C.x, C.y - SEA_FARM_RO + 10)).toEqual({ x: C.x, y: C.y - SEA_FARM_RO + 10 });
  });
});
