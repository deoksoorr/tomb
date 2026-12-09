import { describe, expect, it } from "vitest";
import { EMPTY_STORY, STORY_LAUNCH_AT, storyCampLocked, storyFreshAcct } from "./story";

// 12/9 캠핑장 잠금은 새 계정(프롤로그를 봤거나, 이야기 뒤에 가입해 프롤로그 전)이 2장을 안 끝냈을 때만
describe("캠핑장 잠금 대상", () => {
  const before = STORY_LAUNCH_AT - 86_400_000;
  const after = STORY_LAUNCH_AT + 86_400_000;
  it("옛 계정은 튜토리얼을 안 끝냈어도 막지 않는다", () => {
    expect(storyFreshAcct(false, false, before)).toBe(false);
    expect(storyFreshAcct(false, false, 0)).toBe(false);
    expect(storyFreshAcct(false, true, before)).toBe(false);
  });
  it("이야기 뒤 가입: 프롤로그 전이어도 새 계정, 프롤로그를 본 계정은 늘 새 계정", () => {
    expect(storyFreshAcct(false, false, after)).toBe(true);
    expect(storyFreshAcct(true, true, before)).toBe(true);
    expect(storyFreshAcct(false, true, after)).toBe(false);
  });
  it("2장을 끝내면 풀린다", () => {
    expect(storyCampLocked(true, { ...EMPTY_STORY })).toBe(true);
    expect(storyCampLocked(true, { ...EMPTY_STORY, s2d: 1 })).toBe(false);
    expect(storyCampLocked(false, { ...EMPTY_STORY })).toBe(false);
  });
});
