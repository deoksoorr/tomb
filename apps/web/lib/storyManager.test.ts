import { describe, expect, it } from "vitest";
import { EMPTY_STORY } from "./story";
import { MANAGER_LINES, managerStage, managerTalk, type ManagerStage } from "./storyManager";

// 12/3 광장 마을 관리인 한마디: 진행 갈래 고르기 · 연달아 같은 말 안 하기 · 쪽 모양 (대화 창 규칙)

describe("마을 관리인 한마디", () => {
  it("옛 계정은 늘 인사 갈래, 새 계정은 끝낸 장 중 가장 뒤 장", () => {
    const done = (k: "s2d" | "s3d" | "s4d") => ({ ...EMPTY_STORY, [k]: 1 });
    expect(managerStage(false, true, done("s4d"))).toBe("old");
    expect(managerStage(false, false, null)).toBe("old");
    expect(managerStage(true, false, EMPTY_STORY)).toBe("pro");
    expect(managerStage(true, false, undefined)).toBe("pro");
    expect(managerStage(true, true, EMPTY_STORY)).toBe("s1");
    expect(managerStage(true, true, done("s2d"))).toBe("s2");
    // 2장은 1장 없이도 시작한다 (바닷가에 먼저 간 새 계정)
    expect(managerStage(true, false, done("s2d"))).toBe("s2");
    expect(managerStage(true, true, { ...done("s2d"), s3d: 1 })).toBe("s3");
    expect(managerStage(true, true, { ...done("s2d"), s3d: 1, s4d: 1 })).toBe("s4");
  });

  it("같은 갈래에 둘 이상이면 바로 앞과 다른 말", () => {
    for (const st of Object.keys(MANAGER_LINES) as ManagerStage[]) {
      const n = MANAGER_LINES[st].length;
      expect(n, st).toBeGreaterThanOrEqual(2);
      let last = -1;
      for (const r of [0, 0, 0.5, 0.5, 0.99, 0.99, 0.2]) {
        const t = managerTalk(st, r, last);
        expect(t.index).not.toBe(last);
        expect(t.index).toBeGreaterThanOrEqual(0);
        expect(t.index).toBeLessThan(n);
        last = t.index;
      }
    }
  });

  it("쪽마다 관리인 말, 두 줄까지, 줄마다 한글 17자 너비 안 · 한 번에 두 쪽까지", () => {
    const em = (l: string) => [...l].reduce((w, c) => w + (/[가-힣]/.test(c) ? 1 : 0.55), 0);
    for (const list of Object.values(MANAGER_LINES))
      for (const pages of list) {
        expect(pages.length).toBeGreaterThanOrEqual(1);
        expect(pages.length).toBeLessThanOrEqual(2);
        for (const p of pages) {
          expect(p.who).toBe("manager");
          expect(p.lines.length).toBeLessThanOrEqual(2);
          for (const l of p.lines) expect(em(l), l).toBeLessThanOrEqual(17);
        }
      }
  });
});
