import { describe, expect, it } from "vitest";
import { moodPickable, moodShownIn, type MoodPose } from "./seatMood";

const pose = (o: Partial<MoodPose>): MoodPose => ({ state: "idle", seat: false, anchored: false, inBoat: false, fishing: false, ...o });

describe("벤치 상태 고르기 (moodPickable)", () => {
  it("의자·매달리는 자리·물속은 그대로", () => {
    expect(moodPickable(pose({ state: "sitChair", seat: true }))).toBe(true);
    expect(moodPickable(pose({ state: "swing", anchored: true }))).toBe(true);
    expect(moodPickable(pose({ state: "swim" }))).toBe(true);
    expect(moodPickable(pose({ state: "dive" }))).toBe(true);
  });

  it("11/29 물가 낚시 자리 (바닥 앉기, 자동 낚시·좌대 포함)", () => {
    expect(moodPickable(pose({ state: "sitGround", fishing: true }))).toBe(true);
  });

  it("11/29 조각배 (배 위 낚시)", () => {
    expect(moodPickable(pose({ state: "boat", inBoat: true }))).toBe(true);
  });

  it("맨바닥 앉기·서 있기·걷기는 못 고른다 (서버가 받지 않는다)", () => {
    expect(moodPickable(pose({ state: "sitGround" }))).toBe(false);
    expect(moodPickable(pose({ state: "idle" }))).toBe(false);
    expect(moodPickable(pose({ state: "walk" }))).toBe(false);
    // 낚시를 그만두고 일어난 순간 (Foraging이 아직 낚시 중으로 알아도 서 있으면 아니다)
    expect(moodPickable(pose({ state: "idle", fishing: true }))).toBe(false);
  });
});

describe("벤치 상태 그리기 (moodShownIn)", () => {
  it("의자: 아이콘 + 손 소품", () => {
    expect(moodShownIn("sitChair")).toEqual({ icon: true, prop: true });
  });
  it("낚시 (물가 자리·배 위): 아이콘만 — 손에는 낚싯대", () => {
    expect(moodShownIn("sitGround")).toEqual({ icon: true, prop: false });
    expect(moodShownIn("boat")).toEqual({ icon: true, prop: false });
  });
  it("일어나면 감춘다", () => {
    expect(moodShownIn("idle")).toEqual({ icon: false, prop: false });
    expect(moodShownIn("walk")).toEqual({ icon: false, prop: false });
  });
});
