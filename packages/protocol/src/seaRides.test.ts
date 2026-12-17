import { describe, expect, it } from "vitest";
import { seatSlotIn } from "./camp";
import { MAX_VALID_SPEED, WALK_SPEED } from "./constants";
import {
  SEA_HEIGHT,
  SEA_JET_MIN_Y,
  SEA_LIGHTHOUSE,
  SEA_JETSKI_SPEED,
  SEA_JETSKIS,
  SEA_PIER_END,
  SEA_PONTOON,
  SEA_PONTOON_RAMP,
  SEA_PIER,
  SEA_PIER_ARM,
  SEA_DECKS,
  SEA_SEATS,
  SEA_FISHING_SPOTS,
  seaFishBobber,
  seaFishMinLevel,
  onSeaDeck,
  SEA_RIDES,
  SEA_TUBE_SPEED,
  SEA_TUBES,
  SEA_WIDTH,
  TIDE_LOW_Y,
  seaJetWater,
  seaRideBlocked,
  seaRideById,
  seaTubeDriftAt,
  seaTubeWater,
  seaWet,
  SEA_FARM_RIDE_MARGIN,
  seaFarmRideBlocked,
  seaFarmRideExit,
} from "./sea";
import { SEA_FARM_C, SEA_FARM_H, SEA_FARM_W, SEA_FARM_X0, SEA_FARM_Y0, seaFarmSolid } from "./seaFarm";
import { STATE } from "./types";

// 11/16 r13 바다 놀거리 (튜브·제트스키)
describe("sea rides", () => {
  it("빈 튜브는 하루 내내 어느 물때에도 물 위·맵 안에서 떠다니고 아무것에도 닿지 않아요", () => {
    const day = 24 * 3600_000;
    for (let i = 0; i < SEA_TUBES.length; i++)
      for (let t = 0; t < day; t += 37_000)
        for (const level of [0, 0.3, 0.7, 1]) {
          const p = seaTubeDriftAt(i, t, level);
          expect(seaTubeWater(p.x, p.y, level), `tube ${i} t ${t} level ${level} (${p.x},${p.y})`).toBe(true);
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(SEA_WIDTH);
          expect(p.y).toBeLessThan(SEA_HEIGHT);
        }
  });
  it("튜브끼리 떨어져 있어요 (같은 시각)", () => {
    for (let t = 0; t < 600_000; t += 10_000)
      for (let a = 0; a < SEA_TUBES.length; a++)
        for (let b = a + 1; b < SEA_TUBES.length; b++) {
          const p = seaTubeDriftAt(a, t, 0.5);
          const q = seaTubeDriftAt(b, t, 0.5);
          expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(30);
        }
  });
  it("제트스키는 깊은 물만: 간조 물가보다 바깥, 매어 둔 자리는 다닐 수 있는 물이고 선착장 끝 데크 바로 아래", () => {
    expect(SEA_JET_MIN_Y).toBeGreaterThan(TIDE_LOW_Y);
    for (const j of SEA_JETSKIS) {
      expect(seaJetWater(j.x, j.y), `${j.x},${j.y}`).toBe(true);
      // r14 부잔교 동쪽 가장자리 바로 옆 (부잔교에서 타고 내려요) — 선착장 끝 데크(낚시 자리·걸터앉기)와는 물길로 떨어져요
      expect(j.x - (SEA_PONTOON.x + SEA_PONTOON.w)).toBeLessThan(30);
      expect(j.y).toBeGreaterThan(SEA_PONTOON.y);
      expect(j.y).toBeLessThan(SEA_PONTOON.y + SEA_PONTOON.h);
      expect(SEA_PONTOON.x).toBeGreaterThan(SEA_PIER_END.x + SEA_PIER_END.w + 4);
      // 부잔교 위는 마른 발판, 다리로 선착장 몸통과 이어져요
      expect(onSeaDeck(SEA_PONTOON.x + 10, j.y)).toBe(true);
      expect(onSeaDeck(SEA_PONTOON_RAMP.x + 18, SEA_PONTOON_RAMP.y + 6)).toBe(true);
    }
    expect(seaJetWater(400, SEA_JET_MIN_Y - 1)).toBe(false);
    expect(seaJetWater(480, 820)).toBe(true); // 12/9 (400,820)은 마리나 광장이 돼 동쪽 물로
    // 선착장 끝·방파제·바위에는 못 들어가요
    expect(seaJetWater(SEA_PIER_END.x + 20, SEA_PIER_END.y + 20)).toBe(false);
    expect(seaRideBlocked(SEA_LIGHTHOUSE.x, 690)).toBe(true);
    expect(seaRideBlocked(1580, 660)).toBe(true);
  });
  // 11/16 r15 사용자: 선착장 끝 데크는 걸터앉기만 — 낚시 자리는 몸통 양옆 발판으로, 걸터앉기·부잔교 다리와 40px 넘게 (방파제도 같은 규칙)
  it("낚시 자리는 걸터앉기·부잔교 다리와 40px 넘게 떨어지고, 선착장 낚시 자리는 늘 물속", () => {
    const edge = SEA_SEATS.filter((q) => q.furnitureId === "pE1" || q.furnitureId === "pE2");
    expect(edge.length).toBe(6);
    const R = SEA_PONTOON_RAMP;
    for (const f of SEA_FISHING_SPOTS) {
      for (const q of edge) expect(Math.hypot(f.x - q.x, f.y - q.y), `${f.id} ↔ ${q.id}`).toBeGreaterThanOrEqual(40);
      const dx = Math.max(R.x - f.x, 0, f.x - (R.x + R.w));
      const dy = Math.max(R.y - f.y, 0, f.y - (R.y + R.h));
      expect(Math.hypot(dx, dy), `${f.id} ↔ ramp`).toBeGreaterThanOrEqual(40);
    }
    // r15 선착장 서쪽 낚시 가지에 나란히 둘
    const pier = SEA_FISHING_SPOTS.filter((f) => f.x >= SEA_PIER_ARM.x && f.x <= SEA_PIER_ARM.x + SEA_PIER_ARM.w && f.y >= SEA_PIER_ARM.y && f.y <= SEA_PIER_ARM.y + SEA_PIER_ARM.h);
    expect(pier.map((f) => f.id).sort()).toEqual(["f_782_660", "f_814_660"]);
    expect(SEA_PIER.y + SEA_PIER.h).toBeGreaterThan(SEA_PIER_ARM.y + SEA_PIER_ARM.h);
    for (const f of pier) {
      expect(seaFishMinLevel(f)).toBeLessThanOrEqual(0);
      expect(onSeaDeck(seaFishBobber(f).x, seaFishBobber(f).y)).toBe(false);
    }
  });
  it("속도: 튜브는 걷기보다 느리고, 제트스키는 조각배(46)의 두 배 — 둘 다 서버 속도 검증 안", () => {
    expect(SEA_TUBE_SPEED).toBeLessThan(WALK_SPEED);
    expect(SEA_JETSKI_SPEED).toBe(46 * 2);
    expect(SEA_JETSKI_SPEED).toBeLessThan(MAX_VALID_SPEED);
  });
  it("서버 좌석: 조각배처럼 움직이는 자리(상태 boat), 튜브는 떠다니는 자리(탄 곳 그대로)", () => {
    expect(SEA_RIDES.map((r) => r.id)).toEqual(["pU1", "pU2", "pU3", "pU4", "pU5", "pJ1", "pJ2"]);
    for (const r of SEA_RIDES) {
      const s = seatSlotIn("sea", r.id)!;
      expect(s).toMatchObject({ kind: "boat", state: STATE.boat, mobile: true, furnitureId: r.id });
      expect(!!s.drift).toBe(r.kind === "tube");
      expect(seaRideById(r.id)).toBe(r);
      expect(seatSlotIn("village", r.id)).toBeUndefined();
    }
  });
  // 12/16 운영자 「카약도 없애 버려」: 카약 자리(pK)·카약 선착장 데크가 없다 — 옛 화면이 앉으려 해도 모르는 자리, 그 자리는 바다
  it("카약 자리는 없다 (옛 자리 id는 모르는 자리) · 12/16 옛 카약 선착장 자리는 해변 쪽배 계류장 (다리·판 — 걷는 데크)", () => {
    for (const id of ["pK1-0", "pK1-1", "pK2-0", "pK2-1", "pK3-0", "pK3-1"]) expect(seatSlotIn("sea", id)).toBeUndefined();
    // 옛 다리(648,480 44×120)·뜬 데크(600,596 110×32) 자리 → 12/16 쪽배 계류장 (seaMarina DINGHY_PIER — 판 578~743)
    for (const [x, y] of [
      [670, 560],
      [620, 610],
      [700, 620],
    ] as const)
      expect(onSeaDeck(x, y), `${x},${y}`).toBe(true);
    expect(SEA_DECKS.some((d) => d.x === 600 && d.y === 596)).toBe(false);
    expect(SEA_DECKS.some((d) => d.x === 578 && d.y === 596)).toBe(true);
  });
});

// 12/10 운영자 「보트 타고 양식장 뚫어 버리는데?」 → 양식장 그림 사각형(+ 여유)에는 튜브·제트스키가 못 들어간다 (양식장 크기는 seaFarm 상수를 따라간다)
describe("12/10 양식장은 놀거리가 못 들어간다", () => {
  const F = { x0: SEA_FARM_X0, y0: SEA_FARM_Y0, x1: SEA_FARM_X0 + SEA_FARM_W, y1: SEA_FARM_Y0 + SEA_FARM_H };
  // 12/12 둥근 양식장: 그림 모양(바깥 원 · 입구 마루·다리 · 관리선) 안 어디든
  it("양식장 모양 안 어디든 튜브·제트스키가 뜰 수 없는 물 (물때 상관없이)", () => {
    for (let x = F.x0 - 8; x <= F.x1 + 8; x += 4)
      for (let y = F.y0 - 8; y <= F.y1 + 8; y += 4)
        for (const level of [0, 0.5, 1]) {
          if (!seaFarmSolid(x, y, 8)) continue;
          expect(seaRideBlocked(x, y, 7), `${x},${y}`).toBe(true);
          expect(seaTubeWater(x, y, level)).toBe(false);
          expect(seaJetWater(x, y)).toBe(false);
        }
  });
  it("여유는 작다: 둘레에서 조금만 떨어지면 다시 다닌다", () => {
    const y = SEA_FARM_C.y;
    const out = F.x0 - 10 - SEA_FARM_RIDE_MARGIN - 4;
    expect(seaJetWater(out, y)).toBe(true);
    expect(seaTubeWater(out, y, 1)).toBe(true);
    expect(seaFarmRideBlocked(out, y, 10)).toBe(false);
  });
  it("양식장 안에서 내릴 자리(seaFarmRideExit)는 둘레 밖 물 — 어느 놀거리로도 다시 막히지 않는다", () => {
    for (let x = F.x0; x <= F.x1; x += 12)
      for (let y = F.y0; y <= F.y1; y += 12) {
        const e = seaFarmRideExit(x, y);
        expect(seaFarmRideBlocked(e.x, e.y, 10), `${x},${y} → ${e.x},${e.y}`).toBe(false);
        expect(seaWet(e.x, e.y, 0), `간조 ${x},${y} → ${e.x},${e.y}`).toBe(true);
        expect(e.x).toBeLessThanOrEqual(SEA_WIDTH - 16);
      }
  });
});
