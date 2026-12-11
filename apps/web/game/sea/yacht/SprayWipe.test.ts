import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({}));
import { DEPART_CUES } from "./departArt";
import { sprayWipePhase } from "./SprayWipe";

describe("12/10 물보라 전환 시간표", () => {
  const T = DEPART_CUES.spray;
  it("덮기 0..5 → 다 덮임(5) → 걷기 6..10 → 끝", () => {
    expect(sprayWipePhase(T[0] - 0.01, T)).toEqual({
      frame: -1,
      covered: false,
      done: false,
    });
    expect(sprayWipePhase(T[0], T).frame).toBe(0);
    expect(sprayWipePhase(T[1] - 0.001, T).frame).toBe(5);
    expect(sprayWipePhase(T[1], T)).toEqual({
      frame: 5,
      covered: true,
      done: false,
    });
    expect(sprayWipePhase(T[2], T).frame).toBe(6);
    expect(sprayWipePhase((T[2] + T[3]) / 2, T).frame).toBe(9);
    expect(sprayWipePhase(T[3] - 0.001, T).frame).toBe(-1);
    expect(sprayWipePhase(T[3], T).done).toBe(true);
  });
});
