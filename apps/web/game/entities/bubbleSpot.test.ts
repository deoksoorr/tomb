import { describe, expect, it } from "vitest";
import { coverOf, pickBubbleSpot, type SpotIn } from "./bubbleSpot";

// 12/6 사냥 판 말풍선: 머리 위가 위 HUD에 걸리면 캐릭터 옆 빈 쪽으로

const view = { x0: 0, y0: 0, x1: 200, y1: 400 };
const base = (o: Partial<SpotIn> = {}): SpotIn => ({
  anchorX: 100,
  labelTop: 150,
  half: 20,
  up: { x: 100, w: 80, h: 40 },
  side: { w: 50, h: 60 },
  view,
  blocks: [],
  gap: 2,
  ...o,
});

describe("말풍선 자리", () => {
  it("걸리는 칸이 없으면 머리 위 그대로", () => {
    expect(pickBubbleSpot(base())).toEqual({ side: 0, x: 100, bottom: 150 });
  });

  it("머리 위가 위 HUD에 걸리면 옆으로 — 이름표 반 너비 + 간격만큼 비켜서, 어느 칸에도 안 걸린다", () => {
    const hud = { x0: 0, y0: 0, x1: 200, y1: 120 };
    const s = pickBubbleSpot(base({ blocks: [hud] }));
    expect(s.side).not.toBe(0);
    expect(Math.abs(s.x - 100)).toBe(20 + 2 + 25);
    expect(coverOf({ x0: s.x - 25, y0: s.bottom - 60, x1: s.x + 25, y1: s.bottom }, [hud], view)).toBe(0);
  });

  it("화면 오른쪽에 붙어 있으면 왼쪽으로 (넓은 쪽 먼저)", () => {
    const s = pickBubbleSpot(base({ anchorX: 170, up: { x: 160, w: 80, h: 40 }, blocks: [{ x0: 0, y0: 0, x1: 200, y1: 120 }] }));
    expect(s.side).toBe(-1);
  });

  it("옆자리 위쪽이 HUD에 걸리면 그 아래로 내린다", () => {
    const hud = { x0: 0, y0: 0, x1: 200, y1: 140 };
    const s = pickBubbleSpot(base({ blocks: [hud] }));
    expect(s.side).not.toBe(0);
    expect(s.bottom - 60).toBeGreaterThanOrEqual(140);
  });

  it("어디에 두어도 걸리면 가장 덜 가려지는 자리", () => {
    const small = { x0: 90, y0: 100, x1: 110, y1: 112 };
    const wall = [{ x0: 0, y0: 100, x1: 70, y1: 400 }, { x0: 130, y0: 100, x1: 200, y1: 400 }];
    expect(pickBubbleSpot(base({ blocks: [small, ...wall] })).side).toBe(0);
  });

  it("화면 밖으로 나간 넓이도 가려진 것으로 센다", () => {
    expect(coverOf({ x0: -10, y0: 0, x1: 10, y1: 10 }, [], view)).toBe(100);
  });
});
