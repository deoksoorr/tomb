import { describe, expect, it } from "vitest";
import { seatSlotIn } from "./camp";
import { SEA_BREAKWATER_TIP, SEA_FISHING_SPOTS, SEA_HEIGHT, SEA_ROCKS, SEA_WIDTH, seaFishingSpotById } from "./sea";
import {
  SEA_FARM_FLOORS,
  SEA_FARM_H,
  SEA_FARM_LADDERS,
  SEA_FARM_PENS,
  SEA_FARM_SPOTS,
  SEA_FARM_W,
  SEA_FARM_WALK,
  SEA_FARM_X0,
  SEA_FARM_Y0,
  onSeaFarmDeck,
  seaFarmDeckRect,
  seaFarmExit,
  seaFarmOfSpot,
  seaFarmPenAt,
} from "./seaFarm";

// 12/9 바닷가 양식장 자리 규칙 (실시간 서버 막기·화면 막이·웹 자동 낚시가 같이 쓴다)
describe("달물결 양식장 자리", () => {
  it("맵 안 (등대 동쪽 앞바다) · 등대 끝 데크·바위·배 길과 안 겹침", () => {
    expect(SEA_FARM_X0 + SEA_FARM_W).toBeLessThanOrEqual(SEA_WIDTH);
    // 남쪽 배 길 (먼바다 띠 SHIP_LANE_Y0 − 20 = 844) 위에서 끝난다
    expect(SEA_FARM_Y0 + SEA_FARM_H).toBeLessThanOrEqual(SEA_HEIGHT - 96 - 20 + 2);
    // 등대 끝 데크 밑으로 들어간 서쪽 부잔교는 데크 아래 물을 두고 (사다리는 데크 동쪽)
    const T = SEA_BREAKWATER_TIP;
    expect(SEA_FARM_Y0 + SEA_FARM_WALK.y0).toBeGreaterThanOrEqual(T.y + T.h + 12);
    for (const l of SEA_FARM_LADDERS) expect(l.gap.x).toBeGreaterThan(T.x + T.w + 24);
    // 막는 바위와 판 칸이 안 겹친다
    for (const r of SEA_ROCKS)
      for (const b of SEA_FARM_FLOORS) {
        const nx = Math.max(SEA_FARM_X0 + b.x0, Math.min(r.x, SEA_FARM_X0 + b.x1));
        const ny = Math.max(SEA_FARM_Y0 + b.y0, Math.min(r.y, SEA_FARM_Y0 + b.y1));
        expect(((nx - r.x) / (r.rx + 4)) ** 2 + ((ny - r.y) / (r.ry + 4)) ** 2).toBeGreaterThan(1);
      }
  });

  it("키운 판: 가두리 78×42 · 발판 28×16 · 부잔교 16", () => {
    for (const p of SEA_FARM_PENS) {
      expect(p.x1 - p.x0 + 1).toBe(78);
      expect(p.y1 - p.y0 + 1).toBe(42);
    }
    expect(SEA_FARM_WALK.y1 - SEA_FARM_WALK.y0 + 1).toBe(16);
  });

  it("낚시 자리 여섯: 발판 위 · 번호 맞음 · 다른 낚시 자리와 id 안 겹침 · 바닷가 좌석", () => {
    expect(SEA_FARM_SPOTS).toHaveLength(6);
    const ids = new Set(SEA_FISHING_SPOTS.map((s) => s.id));
    SEA_FARM_SPOTS.forEach((s, i) => {
      expect(ids.has(s.id)).toBe(false);
      expect(seaFarmOfSpot(s.id)).toBe(SEA_FARM_PENS[i].n);
      expect(seaFarmPenAt(s.x, s.y)).toBe(SEA_FARM_PENS[i].n);
      expect(onSeaFarmDeck(s.x, s.y)).toBe(true);
      expect(seaFishingSpotById(s.id)).toBe(s);
      expect(s.water).toBe("sea");
      expect(seatSlotIn("sea", s.id)?.kind).toBe("fish");
    });
  });

  it("가두리 물칸 가운데는 판이 아니다 · 둘레 바다도 아니다", () => {
    for (const p of SEA_FARM_PENS) {
      const x = SEA_FARM_X0 + (p.x0 + p.x1) / 2;
      const y = SEA_FARM_Y0 + p.y1 - 6;
      expect(onSeaFarmDeck(x, y)).toBe(false);
      expect(seaFarmPenAt(x, y)).toBeNull();
    }
    expect(onSeaFarmDeck(SEA_FARM_X0 - 20, SEA_FARM_Y0 + 40)).toBe(false);
  });

  it("내려보낼 자리는 판 위 · 발판 밖", () => {
    for (const p of SEA_FARM_PENS) {
      const e = seaFarmExit(p.n);
      expect(onSeaFarmDeck(e.x, e.y)).toBe(true);
      expect(seaFarmPenAt(e.x, e.y)).toBeNull();
      expect(seaFarmDeckRect(p.n)!.w).toBe(28);
    }
  });

  it("사다리 둘: 밑은 물(판 밖) · 위는 부잔교", () => {
    expect(SEA_FARM_LADDERS).toHaveLength(2);
    for (const l of SEA_FARM_LADDERS) {
      expect(onSeaFarmDeck(l.foot.x, l.foot.y)).toBe(false);
      expect(onSeaFarmDeck(l.top.x, l.top.y)).toBe(true);
      expect(seaFarmPenAt(l.top.x, l.top.y)).toBeNull();
    }
  });
});
