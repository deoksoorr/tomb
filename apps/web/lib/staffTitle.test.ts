import { isTitleId, sanitizeLook, STAFF_TITLE_ID } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { earnedTitleIds, headTitle, STAFF_TITLE, titleDef, titleFrame, titlePerk, titleRare } from "./titles";

// 12/5 운영자 전용 칭호 「서버비 내는 사람」: 머리 위 강제 표시는 없앴고(운영자도 낀 칭호가 보인다), 운영자만 골라 끼는 일반 착용 칭호로 되살렸다.
// 운영자 계정만 얻은 것으로 본다 (lib/titlesServer — 서버 착용 검사·일반 계정 거절은 app/api/titlesV2.test)

describe("운영자 전용 칭호 「서버비 내는 사람」", () => {
  it("착용 목록 칭호 id (다른 사람 화면에도 실린다) · 신화 · 능력 없음 · 주간 1위 월계수 판 · 희귀 휘장 없음", () => {
    expect(isTitleId(STAFF_TITLE_ID)).toBe(true);
    const t = titleDef(STAFF_TITLE_ID)!;
    expect(t).toMatchObject({ name: STAFF_TITLE.name, grade: "mythic", staffOnly: true });
    expect(titlePerk(STAFF_TITLE_ID)).toMatchObject({ group: "none", speed: 1, discount: 0 });
    expect(titleFrame(t)).toBe("champ");
    expect(titleRare(t)).toBeNull();
    expect(sanitizeLook([STAFF_TITLE_ID])).toEqual([STAFF_TITLE_ID]);
  });

  it("기록으로는 아무도 얻지 못한다 (운영자 계정만 서버가 얻은 것으로 본다)", () => {
    expect(earnedTitleIds({ dexTitleNames: [], champBoards: ["points", "huntKills", "fish"], metrics: { lv: 50 }, mythic: [STAFF_TITLE_ID], timed: [STAFF_TITLE_ID], manager: true })).not.toContain(STAFF_TITLE_ID);
  });

  it("머리 위는 누구나 낀 칭호 그대로 (운영자 표시로 바꿔 끼우지 않는다)", () => {
    expect(headTitle("t_lv50")).toMatchObject({ id: "t_lv50" });
    expect(headTitle(STAFF_TITLE_ID)).toMatchObject({ id: STAFF_TITLE_ID });
    expect(headTitle(null)).toBeNull();
    for (const id of ["t_staff", "staff", "운영자"]) expect(headTitle(id)).toBeNull();
  });
});
