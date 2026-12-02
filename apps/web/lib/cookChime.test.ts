import { describe, expect, it } from "vitest";
import { cookSoundOf } from "./cookChime";

// 12/1 요리 결과 효과음: 결과마다 한 번, 여러 번 요리는 가장 좋은 결과 하나

const batch = (ok: number, great: number, burnt: number) => ({ n: ok + great + burnt, ok, great, burnt, got: ok + great * 2, gotBurnt: burnt });

describe("요리 결과 효과음 고르기", () => {
  it("한 번 요리: 결과 그대로 (성공·대성공·실패·레시피 없음)", () => {
    expect(cookSoundOf({ outcome: "ok" })).toBe("ok");
    expect(cookSoundOf({ outcome: "great" })).toBe("great");
    expect(cookSoundOf({ outcome: "burnt" })).toBe("burnt");
    expect(cookSoundOf({ outcome: "mystery" })).toBe("mystery");
  });
  it("여러 번: 대성공이 하나라도 → 대성공, 아니면 성공이 하나라도 → 성공, 모두 실패 → 실패", () => {
    expect(cookSoundOf({ outcome: "burnt", batch: batch(3, 1, 4) })).toBe("great");
    expect(cookSoundOf({ outcome: "burnt", batch: batch(1, 0, 4) })).toBe("ok");
    expect(cookSoundOf({ outcome: "burnt", batch: batch(0, 0, 5) })).toBe("burnt");
  });
});
