import { describe, expect, it } from "vitest";
import { nearestFreeSeat, yachtFishTipOnce } from "./yachtFishSeat";

const spots = [
  { id: "f_y3_0", x: 0, y: 0 },
  { id: "f_y3_1", x: 50, y: 0 },
  { id: "f_y3_2", x: 100, y: 0 },
  { id: "f_y3_7", x: 60, y: 0 },
];

describe("nearestFreeSeat", () => {
  it("가장 가까운 빈 매트 (키 자리는 뺀다)", () => {
    expect(nearestFreeSeat(spots, new Map<string, number>(), 1, 62, 0)?.id).toBe("f_y3_1");
  });
  it("남이 앉은 자리는 건너뛰고, 내 자리는 빈자리로 친다", () => {
    expect(nearestFreeSeat(spots, new Map([["f_y3_1", 2]]), 1, 62, 0)?.id).toBe("f_y3_2");
    expect(nearestFreeSeat(spots, new Map([["f_y3_1", 1]]), 1, 62, 0)?.id).toBe("f_y3_1");
  });
  it("빈자리가 없으면 null", () => {
    const occ = new Map(spots.map((s) => [s.id, 2] as const));
    expect(nearestFreeSeat(spots, occ, 1, 0, 0)).toBeNull();
    expect(nearestFreeSeat([], new Map<string, number>(), 1, 0, 0)).toBeNull();
  });
});

describe("yachtFishTipOnce", () => {
  it("계정·배마다 한 번, 저장이 막히면 안 띄운다", () => {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(yachtFishTipOnce("a", "y1", st)).toBe(true);
    expect(yachtFishTipOnce("a", "y1", st)).toBe(false);
    expect(yachtFishTipOnce("b", "y1", st)).toBe(true);
    expect(yachtFishTipOnce("a", "y2", st)).toBe(true);
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => {} };
    expect(yachtFishTipOnce("a", "y3", bad)).toBe(false);
  });
});
