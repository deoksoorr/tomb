import { describe, expect, it } from "vitest";
import { COURSE_BURNT, COURSES } from "@/lib/cooking/catalog";
import { courseMinutesText, courseRoomMsg, courseRows, missingText } from "./courseModel";

// 12/3 요리 창 [코스] 칸 계산

describe("코스 줄", () => {
  it("만들 수 있는 코스가 먼저, 들어갈 요리마다 가진 수·모자람", () => {
    const rows = courseRows({ r_bollakgrill: 1, r_ssukcake: 2, r_naengisoup: 1 });
    expect(rows).toHaveLength(COURSES.length);
    expect(rows[0].course.id).toBe("c_country");
    expect(rows[0].ready).toBe(false);
    expect(rows[0].parts.map((p) => [p.name, p.have, p.missing])).toEqual([
      ["쑥떡", 2, false],
      ["냉이 파래국", 1, false],
      ["고등어 숯불구이", 0, true],
    ]);
    expect(missingText(rows[0].parts)).toBe("고등어 숯불구이");
    const ready = courseRows({ r_mugramen: 1, r_minnowbraise: 1, r_catfishstew: 1 });
    expect(ready[0]).toMatchObject({ course: { id: "c_office" }, ready: true });
    expect(ready.slice(1).every((r) => !r.ready)).toBe(true);
    expect(courseRows(null).every((r) => !r.ready)).toBe(true);
  });

  it("자리 안내: 코스 칸 · 탄 코스 칸 · 전체", () => {
    const c = COURSES[0];
    const have = { r_ssukcake: 1, r_naengisoup: 1, r_mackgrill: 1 };
    expect(courseRoomMsg(have, c)).toBeNull();
    expect(courseRoomMsg({ ...have, [c.id]: 20 }, c)).toMatch(/시골 밥상/);
    expect(courseRoomMsg({ ...have, [COURSE_BURNT]: 20 }, c)).toMatch(/탄 코스/);
    // 요리 칸 100개가 꽉 차도 코스는 셋을 빼고 하나 넣으니 된다
    expect(courseRoomMsg({ ...have, r_chubfry: 97 }, c)).toBeNull();
  });

  it("지속 시간 글 (칭호 버프 시간 포함)", () => {
    expect(courseMinutesText(COURSES.find((c) => c.id === "c_dragon")!)).toBe("90분");
    expect(courseMinutesText(COURSES[0], 0.15)).toBe("52분");
  });
});
