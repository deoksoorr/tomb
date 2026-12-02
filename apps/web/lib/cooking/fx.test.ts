import { describe, expect, it } from "vitest";
import { cookFxOf } from "./fx";

describe("요리 꾸미기 버프 → 실시간 서버 목록 (12/1)", () => {
  it("기능 버프·끝난 것은 빼고 꾸미기만 (칸마다 하나, 최대 4)", () => {
    const now = 1_000_000;
    const ck = cookFxOf(
      [
        { id: "fn.huntAtk", at: now, until: now + 60_000 },
        { id: "aura.firefly", at: now, until: now + 60_000 },
        { id: "head.zzz", at: now - 9, until: now - 1 },
        { id: "color.soot", at: now, until: now + 30_000 },
      ],
      now,
    );
    expect(ck).toEqual([
      { i: "aura.firefly", u: now + 60_000 },
      { i: "color.soot", u: now + 30_000 },
    ]);
  });
});
