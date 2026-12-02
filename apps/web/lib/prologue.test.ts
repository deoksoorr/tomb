import { describe, expect, it } from "vitest";
import { ambientCount, PRO_SUBS, PRO_T, prologueTheme, shouldPlayPrologue, skipTo, subAt, tapAdvance, typed, typedDoneAt } from "./prologue";

describe("12/2 프롤로그 규칙", () => {
  it("한 번만: 새 계정(안내 전·안 봄)만, 봤거나 안내를 끝낸 옛 계정은 안 뜬다", () => {
    expect(shouldPlayPrologue({ tutorialDone: false })).toBe(true);
    expect(shouldPlayPrologue({ tutorialDone: false, prologueSeen: true })).toBe(false);
    expect(shouldPlayPrologue({ tutorialDone: true })).toBe(false);
    expect(shouldPlayPrologue(null)).toBe(false);
  });

  it("테마는 맵 컨셉을 따른다 (겨울·크리스마스 = 눈, 기본 = 맑은 밤)", () => {
    expect(prologueTheme("christmas")).toBe("snow");
    expect(prologueTheme("winter")).toBe("snow");
    expect(prologueTheme("default")).toBe("clear");
    expect(prologueTheme(undefined)).toBe("clear");
  });

  it("건너뛰기는 진짜 게임 화면(끝)으로", () => {
    expect(skipTo()).toBe(PRO_T.end);
  });

  it("누르기: 글자가 찍히는 중이면 다 채우고, 다 찍혔으면 다음 자막·장면으로, 끝에서는 그대로", () => {
    const first = PRO_SUBS[0];
    const mid = first.t0 + 0.3;
    const filled = tapAdvance(mid, false);
    expect(filled).toBeCloseTo(typedDoneAt(first, false));
    expect(subAt(filled)).toBe(first);
    // 다 찍힌 뒤 → 다음 자막 시작
    expect(tapAdvance(filled + 0.1, false)).toBe(PRO_SUBS[1].t0);
    // 자막 없는 사이(흰 빛 뒤) → 떠오르기
    expect(tapAdvance(14.5, false)).toBe(PRO_T.rise);
    // 마지막 자막 다 찍힌 뒤 → 끝
    const lastSub = PRO_SUBS[PRO_SUBS.length - 1];
    expect(tapAdvance(typedDoneAt(lastSub, true) + 0.1, true)).toBe(PRO_T.end);
    expect(tapAdvance(PRO_T.end + 1, true)).toBe(PRO_T.end + 1);
    // 처음(0초) → 첫 자막
    expect(tapAdvance(0, true)).toBe(first.t0);
  });

  it("타자기는 줄바꿈을 지키며 글자 수만큼", () => {
    expect(typed(["가나다", "라마"], 4)).toBe("가나다\n라");
    expect(typed(["가나다", "라마"], 0)).toBe("");
    expect(typed(["가나다", "라마"], 99)).toBe("가나다\n라마");
  });

  it("폰은 떠다니는 입자를 줄이고, 움직임 줄이기면 없다", () => {
    expect(ambientCount("snow", false, false)).toBe(70);
    expect(ambientCount("snow", true, false)).toBeLessThan(40);
    expect(ambientCount("snow", true, true)).toBe(0);
  });
});
