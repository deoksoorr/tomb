import { afterEach, describe, expect, it, vi } from "vitest";
import { cookForced, setCookForced } from "./devForce";

// 12/1 요리 결과 정하기 (개발 전용): 켠 계정만, 끄면 다시 굴림, 운영이면 늘 꺼짐
afterEach(() => vi.unstubAllEnvs());

describe("cookForced", () => {
  it("켠 계정만 그 결과, null이면 끈다", () => {
    setCookForced("a1", "great");
    expect(cookForced("a1")).toBe("great");
    expect(cookForced("a2")).toBeNull();
    setCookForced("a1", null);
    expect(cookForced("a1")).toBeNull();
  });
});
