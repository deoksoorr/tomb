import { describe, expect, it } from "vitest";
import { coolLabel, coolSec, coolText } from "./snowCool";

// 12/4 운영자 「쿨타임이면 쿨타임이라고」: 쿨타임 문구 (0.1초 단위 올림)
describe("쿨타임 문구", () => {
  it("남은 시간을 0.1초 단위로 올려 보여 준다", () => {
    expect(coolSec(800)).toBe("0.8");
    expect(coolSec(1_234)).toBe("1.3");
    expect(coolSec(1)).toBe("0.1");
    expect(coolSec(-5)).toBe("0.0");
    expect(coolSec(3_000)).toBe("3.0");
  });
  it("안내·라벨", () => {
    expect(coolText(1_150)).toBe("쿨타임이에요 (1.2초)");
    expect(coolLabel(600)).toBe("쿨타임 0.6초");
  });
});
