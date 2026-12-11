import { describe, expect, it } from "vitest";
import { inLandPoly, OPEN_SEA, OPEN_SEA_LANDS } from "@tomb/protocol";
import { landFx } from "@/game/sea/yacht/openSeaLandArt";
import { landLabelSpot, OPEN_SEA_BIG_LIGHT as BIG_LIGHT } from "./openSeaMapDraw";

// 12/10 먼바다 큰 지도 (OpenSeaBig): 큰 땅 이름표 자리 · 등대곶 큰 등대 표시 자리

describe("먼바다 큰 지도", () => {
  it("큰 땅 이름표는 먼바다 안, 그 땅 윗면 위에 놓인다", () => {
    for (const l of OPEN_SEA_LANDS) {
      const p = landLabelSpot(l);
      expect(p.x).toBeGreaterThan(OPEN_SEA.x0);
      expect(p.x).toBeLessThan(OPEN_SEA.x0 + OPEN_SEA.w);
      expect(p.y).toBeGreaterThan(OPEN_SEA.y0);
      expect(p.y).toBeLessThan(OPEN_SEA.y0 + OPEN_SEA.h);
      // 윗면 = 해안선을 lift×0.8만큼 올린 모양 → 이름표 자리를 그만큼 내려 해안선 안인지
      expect(inLandPoly(l.pts, p.x, p.y + l.lift * 0.8), l.id).toBe(true);
    }
  });

  it("큰 등대 표시는 등대곶 그림의 등대 등불 아래에 있다", () => {
    const lamp = landFx("isle").lamp;
    expect(lamp).not.toBeNull();
    expect(Math.abs(lamp!.x - BIG_LIGHT.x)).toBeLessThan(40);
    expect(lamp!.y).toBeLessThan(BIG_LIGHT.y);
    expect(BIG_LIGHT.y - lamp!.y).toBeLessThan(200);
  });
});
