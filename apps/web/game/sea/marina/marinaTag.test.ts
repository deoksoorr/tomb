import { describe, expect, it } from "vitest";
import { marinaTagText } from "./marinaTag";

// 12/10 마리나 칸 이름표 (운영자 「몇 번 칸 ○○의 ○○○ 이런 식으로 부동산처럼」)
const measure = (s: string) => [...s].length * 12;

describe("마리나 칸 이름표", () => {
  it("빈 칸 「N번 칸 분양 중」 · 배 「N번 칸 · 주인의 배 이름」", () => {
    expect(marinaTagText({ n: 3 }, 999, measure)).toBe("3번 칸 분양 중");
    expect(marinaTagText({ n: 4, owner: "동상이", ship: "달빛호" }, 999, measure)).toBe("4번 칸 · 동상이의 달빛호");
  });

  it("내 배 「(내 요트)」 · 나가 있으면 「(항해 중)」 · 이름이 비면 「요트」", () => {
    expect(marinaTagText({ n: 1, owner: "a", ship: "b", mine: true }, 999, measure)).toBe("1번 칸 · a의 b (내 요트)");
    expect(marinaTagText({ n: 1, owner: "a", ship: "b", away: true }, 999, measure)).toBe("1번 칸 · a의 b (항해 중)");
    expect(marinaTagText({ n: 1, owner: "a", ship: "b", mine: true, away: true }, 999, measure)).toBe("1번 칸 · a의 b (내 요트) (항해 중)");
    expect(marinaTagText({ n: 2, owner: "a", ship: "" }, 999, measure)).toBe("2번 칸 · a의 요트");
  });

  it("칸 폭을 넘으면 배 이름부터 줄이고, 칸 번호·(내 요트)·(항해 중)은 남긴다", () => {
    const long = { n: 12, owner: "눈꽃왕자열두글자닉네임", ship: "열글자배이름입니다", mine: true, away: true };
    // 칸 폭 176px × 줌 1.8~2.3 (화면 px — 이 어림은 빈칸도 한 글자 폭이라 실제보다 넓게 잰다)
    for (const max of [320, 400]) {
      const t = marinaTagText(long, max, measure);
      expect(measure(t), t).toBeLessThanOrEqual(max);
      expect(t.startsWith("12번 칸 · "), t).toBe(true);
      expect(t.endsWith(" (내 요트) (항해 중)"), t).toBe(true);
      expect(t).toContain("…");
    }
  });
});
