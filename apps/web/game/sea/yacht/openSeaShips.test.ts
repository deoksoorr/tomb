import { describe, expect, it } from "vitest";
import { openSeaShipDots, openSeaShipName } from "./openSeaShips";

const pose = (x: number, y: number) => ({ x, y, f: 1 as const });
const all = () => true;

describe("먼바다 지도 배 점 (쪽배 포함)", () => {
  it("쪽배도 점으로 나오고 dg 표시가 붙는다, 요트는 안 붙는다", () => {
    const dots = openSeaShipDots(
      [
        { id: "y", d: "modern", nm: "바다호", pose: pose(10, 10) },
        { id: "s", d: "skiff", nm: "", pose: pose(20, 20) },
        { id: "l", d: "lograft", nm: "뗏목이", pose: pose(30, 30) },
        { id: "p", d: "sloop", nm: "", pose: pose(40, 40) },
      ],
      null,
      all,
      all,
    );
    expect(dots.map((d) => d.dg === true)).toEqual([false, true, true, true]);
    expect(dots.map((d) => d.nm)).toEqual(["바다호", "쪽배", "뗏목이", "쪽배"]);
  });
  it("내 배·먼바다 밖은 빼고, 칸 밖은 out", () => {
    const dots = openSeaShipDots(
      [
        { id: "me", d: "skiff", nm: "", pose: pose(1, 1) },
        { id: "far", d: "skiff", nm: "", pose: pose(500, 1) },
        { id: "coast", d: "modern", nm: "", pose: pose(-5, 1) },
      ],
      "me",
      (x) => x >= 0,
      (x) => x < 100,
    );
    expect(dots).toEqual([{ x: 500, y: 1, f: 1, nm: "쪽배", dg: true, out: true }]);
  });
  it("이름 없는 요트는 「요트」", () => {
    expect(openSeaShipName("", "modern")).toBe("요트");
    expect(openSeaShipName(undefined, undefined)).toBe("요트");
  });
});
