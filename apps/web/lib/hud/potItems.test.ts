import { describe, expect, it } from "vitest";
import { potItems, setPotItems } from "./potItems";

describe("potItems ([냄비] 칩에 넣는 줄)", () => {
  it("출처별로 넣고 빈 배열이면 뺀다", () => {
    let calls = 0;
    const off = potItems.subscribe(() => calls++);
    setPotItems("a", [{ id: "x", name: "참돔 구이", until: 10 }]);
    setPotItems("b", [{ id: "y", name: "쑥떡", until: 20 }]);
    expect(potItems.getSnapshot().map((i) => i.name)).toEqual(["참돔 구이", "쑥떡"]);
    setPotItems("a", []);
    expect(potItems.getSnapshot().map((i) => i.name)).toEqual(["쑥떡"]);
    expect(calls).toBe(3);
    off();
    setPotItems("b", []);
  });
});
