import { describe, expect, it } from "vitest";
import { DIR, MAX_VALID_SPEED, SEA_FARM_H, SEA_FARM_W, SEA_FARM_X0, SEA_FARM_Y0, SEA_JET_MIN_Y, SEA_JETSKI_SPEED, SEA_JETSKIS, SEA_KAYAK_SPEED, SEA_PIER, SEA_PIER_END, SEA_TUBE_SPEED, seaFarmSolid, seaJetWater, tideLineY } from "@tomb/protocol";
import { ROW_SPEED } from "../logic/boat";
import { kayakSeatOffset, rideFacing, seaRideKey, stepJet, stepKayak, stepTube, tubeReturnK, type RideMotion } from "./seaRideLogic";

const at = (x: number, y: number): RideMotion => ({ x, y, vx: 0, vy: 0, dir: DIR.down });

describe("seaRideLogic (11/16 r13)", () => {
  it("제트스키는 조각배의 두 배, 서버 속도 검증 안", () => {
    expect(SEA_JETSKI_SPEED).toBe(ROW_SPEED * 2);
    const m = at(480, 820); // 12/9 (400,820)은 마리나 광장
    let max = 0;
    for (let i = 0; i < 200; i++) {
      const x0 = m.x;
      stepJet(m, { ax: 1, ay: 0 }, 16);
      max = Math.max(max, ((m.x - x0) / 16) * 1000);
    }
    expect(max).toBeGreaterThan(SEA_JETSKI_SPEED * 0.9);
    expect(max).toBeLessThanOrEqual(SEA_JETSKI_SPEED + 0.01);
    expect(max).toBeLessThan(MAX_VALID_SPEED);
    expect(m.dir).toBe(DIR.right);
  });
  it("제트스키는 얕은 쪽으로 못 가요 (멈추고 shallow)", () => {
    const m = at(400, SEA_JET_MIN_Y + 6);
    let shallow = false;
    for (let i = 0; i < 120; i++) shallow = stepJet(m, { ax: 0, ay: -1 }, 16).shallow || shallow;
    expect(shallow).toBe(true);
    expect(m.y).toBeGreaterThanOrEqual(SEA_JET_MIN_Y);
    expect(seaJetWater(m.x, m.y)).toBe(true);
  });
  it("제트스키는 선착장 끝 데크에 막혀요 (매어 둔 자리에서 서쪽으로 못 들어가요)", () => {
    const j = SEA_JETSKIS[0];
    const m = at(j.x, j.y);
    for (let i = 0; i < 120; i++) stepJet(m, { ax: -1, ay: 0 }, 16);
    expect(seaJetWater(m.x, m.y)).toBe(true);
    expect(m.x).toBeGreaterThan(SEA_PIER_END.x + SEA_PIER_END.w);
  });
  it("튜브는 헤엄보다 느리고, 물가로 저어 가면 모래에 내려요", () => {
    const level = 1;
    // r19 카약 선착장(선착장 서쪽)을 비켜 더 서쪽에서
    const m = at(SEA_PIER.x - 340, tideLineY(level) + 60);
    let land: { x: number; y: number } | null = null;
    let max = 0;
    for (let i = 0; i < 1000 && !land; i++) {
      const y0 = m.y;
      land = stepTube(m, { ax: 0, ay: -1 }, 16, level, 0).land;
      max = Math.max(max, ((y0 - m.y) / 16) * 1000);
    }
    expect(land).not.toBeNull();
    expect(land!.y).toBeLessThan(tideLineY(level) + 4);
    expect(max).toBeLessThanOrEqual(SEA_TUBE_SPEED + 4);
  });
  it("튜브는 바위·선착장에서 멈추고 내리지 않아요", () => {
    // 선착장 기둥 왼쪽에서 오른쪽으로 (만조, 선착장 머리 아래)
    const m = at(SEA_PIER.x - 20, 600);
    let land = null;
    for (let i = 0; i < 400; i++) land = stepTube(m, { ax: 1, ay: 0 }, 16, 1, 0).land ?? land;
    expect(land).toBeNull();
    expect(m.x).toBeLessThan(SEA_PIER.x);
  });
  it("가만히 탄 튜브도 물결 따라 천천히 떠다니고, 물 밖으로는 안 나가요", () => {
    const m = at(SEA_PIER.x - 200, 760);
    const x0 = m.x;
    const y0 = m.y;
    let moved = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const px = m.x;
      const py = m.y;
      const r = stepTube(m, { ax: 0, ay: 0 }, 16, 0.5, i * 16, 1.7);
      expect(r.land).toBeNull();
      moved = Math.max(moved, Math.hypot(m.x - x0, m.y - y0));
      expect(Math.hypot(m.x - px, m.y - py) / 0.016).toBeLessThan(SEA_TUBE_SPEED);
    }
    expect(moved).toBeGreaterThan(8);
  });
  it("방향 · 돌아가기 비율", () => {
    expect(rideFacing(30, 2, DIR.down)).toBe(DIR.right);
    expect(rideFacing(-1, 1, DIR.up)).toBe(DIR.up);
    expect(tubeReturnK(100, 0)).toBe(0);
    expect(tubeReturnK(100, 60_000)).toBe(1);
    expect(tubeReturnK(100, 2_500)).toBeGreaterThan(0.2);
  });
  // 11/16 r18 카약
  it("카약: 얕은 물은 다니고, 마른 갯벌 쪽으로 저으면 모래에 대며 내려요, 선착장 몸통은 못 지나가요", () => {
    const level = 0.5;
    const line = tideLineY(level);
    const m = at(1300, line + 40);
    let land: { x: number; y: number } | null = null;
    for (let i = 0; i < 600 && !land; i++) land = stepKayak(m, { ax: 0, ay: -1 }, 16, level, 0).land;
    expect(land).not.toBeNull();
    expect(land!.y).toBeLessThan(line + 4);
    // 선착장 몸통 서쪽에서 동쪽으로 → 막혀요
    const k = at(SEA_PIER.x - 20, 700);
    for (let i = 0; i < 300; i++) stepKayak(k, { ax: 1, ay: 0 }, 16, 1, 0);
    expect(k.x).toBeLessThan(SEA_PIER.x);
    // 가만히 있어도 물결 따라 떠다녀요 (속도는 카약 속도보다 작아요)
    const d = at(500, 820);
    for (let i = 0; i < 2000; i++) stepKayak(d, { ax: 0, ay: 0 }, 16, 0.5, i * 16, 2.3);
    expect(Math.hypot(d.x - 500, d.y - 820)).toBeGreaterThan(6);
    expect(SEA_KAYAK_SPEED).toBe(36);
    // 먼저 탄 사람(자리 0)은 앞에서 조종, 같이 탄 사람(자리 1)은 뒤
    expect(kayakSeatOffset(DIR.right, 0).dx).toBeGreaterThan(0);
    expect(kayakSeatOffset(DIR.right, 1).dx).toBeLessThan(0);
  });
});

describe("12/10 E·[상호작용] 튜브·제트스키·카약 차례 (seaRideKey)", () => {
  it("안내(「E 튜브 타기」)가 떠 있으면 움직이는 중이어도 탄다 — 잠수로 넘어가지 않는다", () => {
    // 움직임 여부를 받지 않는다: 떠다니는 튜브를 쫓아가며 눌러도 같은 결과
    expect(seaRideKey({ near: true, onYacht: false })).toBe("ride");
  });
  it("요트 갑판 위면 못 탄다는 안내 (움직이는 중에도)", () => {
    expect(seaRideKey({ near: true, onYacht: true })).toBe("noRide");
  });
  it("가까운 놀거리가 없으면 다음 차례 (망원경·잠수 등)", () => {
    expect(seaRideKey({ near: false, onYacht: false })).toBe("next");
    expect(seaRideKey({ near: false, onYacht: true })).toBe("next");
  });
});

// 12/10 운영자 「보트 타고 양식장 뚫어 버리는데?」 → 튜브·제트스키·카약은 양식장(그림 사각형 + 여유)에 부딪혀 멈춘다 · 양식장 판 위에서는 못 탄다
describe("12/10 양식장은 놀거리로 못 들어간다", () => {
  const cy = SEA_FARM_Y0 + Math.round(SEA_FARM_H / 2);
  const cx = SEA_FARM_X0 + Math.round(SEA_FARM_W / 2);
  const run = (step: (m: RideMotion) => void, m: RideMotion) => {
    for (let i = 0; i < 400; i++) step(m);
    return m;
  };
  it("서쪽에서 동쪽으로 달려도 양식장 그림 앞에서 멈춘다 (튜브·제트스키·카약)", () => {
    const jet = run((m) => stepJet(m, { ax: 1, ay: 0 }, 50), at(SEA_FARM_X0 - 120, cy));
    expect(jet.x).toBeLessThan(SEA_FARM_X0);
    const tube = run((m) => stepTube(m, { ax: 1, ay: 0 }, 50, 1, 0), at(SEA_FARM_X0 - 60, cy));
    expect(tube.x).toBeLessThan(SEA_FARM_X0);
    const kayak = run((m) => stepKayak(m, { ax: 1, ay: 0 }, 50, 1, 0), at(SEA_FARM_X0 - 60, cy));
    expect(kayak.x).toBeLessThan(SEA_FARM_X0);
  });
  it("남쪽에서 북쪽으로 달려도 양식장 그림 아래에서 멈춘다", () => {
    const jet = run((m) => stepJet(m, { ax: 0, ay: -1 }, 50), at(cx, SEA_FARM_Y0 + SEA_FARM_H + 120));
    expect(jet.y).toBeGreaterThan(SEA_FARM_Y0 + SEA_FARM_H);
    const kayak = run((m) => stepKayak(m, { ax: 0, ay: -1 }, 50, 1, 0), at(cx, SEA_FARM_Y0 + SEA_FARM_H + 60));
    expect(kayak.y).toBeGreaterThan(SEA_FARM_Y0 + SEA_FARM_H);
  });
  // 12/12 둥근 양식장: 북쪽은 입구 마루(폭 146)만 — 막히면 옆으로 미끄러져 마루 옆을 지나갈 수 있다. 양식장 몸 안으로는 안 들어간다
  it("북쪽(사다리 쪽)에서 남쪽으로 달려도 양식장 몸 안으로 들어가지 않는다", () => {
    const jet = run((m) => stepJet(m, { ax: 0, ay: 1 }, 50), at(cx, SEA_FARM_Y0 - 50));
    expect(seaFarmSolid(jet.x, jet.y, 2)).toBe(false);
    const tube = run((m) => stepTube(m, { ax: 0, ay: 1 }, 50, 1, 0), at(cx, SEA_FARM_Y0 - 50));
    expect(seaFarmSolid(tube.x, tube.y, 2)).toBe(false);
  });
  // 12/12 운영자 「부딪히면 다 튕겨 나가야」: 둥근 둘레에 막히면 원 바깥 방향으로 튕긴다 (제트스키·카약 — Bounce.hit에 넘기는 면)
  it("둥근 둘레에 정면·비스듬히 들이받으면 막힌 면이 원 바깥 방향 (제트스키·카약)", () => {
    const C = { x: 1480, y: 1108 };
    for (const deg of [180, 225, 135, 90, 200]) {
      const a = (deg * Math.PI) / 180;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      for (const kind of ["jet", "kayak"] as const) {
        // 가운데 쪽(정면) · 30° 비껴서(비스듬히)
        for (const skew of [0, 0.5]) {
          const m = at(C.x + ux * 290, C.y + uy * 290);
          const dx = -ux - uy * skew;
          const dy = -uy + ux * skew;
          const L = Math.hypot(dx, dy);
          let hit: { nx: number; ny: number } | undefined;
          for (let i = 0; i < 400 && !hit; i++) hit = (kind === "jet" ? stepJet(m, { ax: dx / L, ay: dy / L }, 50) : stepKayak(m, { ax: dx / L, ay: dy / L }, 50, 1, 0)).hit;
          expect(hit, `${kind} ${deg}° ${skew}`).toBeDefined();
          const d = Math.hypot(m.x - C.x, m.y - C.y);
          expect(Math.abs(hit!.nx - (m.x - C.x) / d)).toBeLessThan(0.06);
          expect(Math.abs(hit!.ny - (m.y - C.y) / d)).toBeLessThan(0.06);
          expect(seaFarmSolid(m.x, m.y, 2)).toBe(false);
        }
      }
    }
  });
  it("양식장 판 위면 E로 놀거리를 못 탄다 (안내 FARM_NO_RIDE)", () => {
    expect(seaRideKey({ near: true, onYacht: false, onFarm: true })).toBe("noRide");
    expect(seaRideKey({ near: false, onYacht: false, onFarm: true })).toBe("next");
  });
});
