import { describe, expect, it } from "vitest";
import { SEA_DIVE_STOP } from "@tomb/protocol";
import { inReach, reachDist } from "../logic/reach";
import { SEA_INTERACTABLES, seaStandable } from "../sea/seaLayout";
import { DIVE_STOP_SPOT, DIVE_STOP_ZONE } from "./station";

// 12/6 개발자 노트 캡처에서 「정류장 발판 위에서 E를 눌렀는데 행선지 창이 안 열렸다」:
// 닿는 곳이 발 디딤 표시 둘레 20px뿐이라 발판 위쪽·오른쪽(잠수종 밑)에서는 아무 일이 없었다 → 발판 전체가 닿는 곳 (SeaScene.nearestObject와 같은 판정)
function nearest(x: number, y: number) {
  let best: (typeof SEA_INTERACTABLES)[number] | null = null;
  let bd = Infinity;
  for (const o of SEA_INTERACTABLES) {
    if (!inReach(o, x, y)) continue;
    const d = reachDist(o, x, y);
    if (d < bd) {
      best = o;
      bd = d;
    }
  }
  return best;
}

describe("잠수 정류장 E 닿는 곳", () => {
  it("발판 위 서 있을 수 있는 모든 자리 (가장자리 포함)에서 E = 달물결 심해 입장", () => {
    let n = 0;
    for (let y = SEA_DIVE_STOP.y; y <= SEA_DIVE_STOP.y + SEA_DIVE_STOP.h; y += 2)
      for (let x = SEA_DIVE_STOP.x; x <= SEA_DIVE_STOP.x + SEA_DIVE_STOP.w; x += 2) {
        if (!seaStandable(x, y)) continue;
        n++;
        expect(nearest(x, y)?.id, `${x},${y}`).toBe("deepStop");
      }
    expect(n).toBeGreaterThan(300);
  });

  it("다리에서 막 올라선 자리도 닿고, 부두 끝 데크(다리 건너기 전)는 안 닿는다", () => {
    expect(nearest(SEA_DIVE_STOP.x - 4, 746)?.id).toBe("deepStop");
    expect(nearest(880, 746)?.id ?? null).not.toBe("deepStop");
  });

  it("발판 위에선 거리 0 — 의자·쉴 자리·낚시 자리가 E를 가로채지 않는다 (SeaScene: 가까운 쪽 먼저)", () => {
    const o = SEA_INTERACTABLES.find((i) => i.id === "deepStop")!;
    for (const [x, y] of [
      [DIVE_STOP_SPOT.x, DIVE_STOP_SPOT.y],
      [DIVE_STOP_ZONE.x + 2, DIVE_STOP_ZONE.y + 4],
      [DIVE_STOP_ZONE.x + DIVE_STOP_ZONE.w - 2, DIVE_STOP_ZONE.y + 4],
      [DIVE_STOP_ZONE.x + DIVE_STOP_ZONE.w - 2, DIVE_STOP_ZONE.y + DIVE_STOP_ZONE.h - 2],
    ] as const)
      expect(reachDist(o, x, y), `${x},${y}`).toBe(0);
  });
});
