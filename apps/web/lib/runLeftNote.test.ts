import { describe, expect, it } from "vitest";
import { leftNoteText, leftPart, putLeftNote, takeLeftNote } from "./runLeftNote";

// 12/7 창이 닫혀 끝난 판 알림 한 줄 (메모리 저장소 — 개발 서버·시험)

describe("runLeftNote", () => {
  it("남긴 한 줄은 한 번만 꺼낸다", async () => {
    await putLeftNote("acct-left-1", "지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요");
    expect(await takeLeftNote("acct-left-1")).toBe("지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요");
    expect(await takeLeftNote("acct-left-1")).toBeNull();
  });

  it("3일이 지나면 사라진다", async () => {
    await putLeftNote("acct-left-2", "x", 0);
    expect(await takeLeftNote("acct-left-2", 3 * 86_400_000 + 1)).toBeNull();
  });

  it("문장 모양", () => {
    expect(leftNoteText("지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요", [leftPart.depth(53.7), null, leftPart.pearls(3), leftPart.points(1234)])).toBe(
      "지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요 · 깊이 53m · 진주 3 · 포인트 1,234",
    );
  });
});
