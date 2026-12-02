import { describe, expect, it } from "vitest";
import { buffChip, eatCopy, gotLine, resultCopy, sellCopy } from "./copy";

// 12/1 결과·먹기·팔기 글은 한 줄씩 짧게 (폰 360폭 — 따옴표 없이 「이름 ×수 획득」)
const base = { recipe: "r_mackgrill", isNew: false, gainedXp: 1 } as const;
/** 한 줄에 들어가는지 (따옴표·두 문장 없이, 짧게) */
const oneLine = (t: string) => {
  expect(t).not.toMatch(/[「」『』]/);
  expect(t).not.toMatch(/요\. /);
  expect([...t].length).toBeLessThanOrEqual(26);
};
/** 결과 카드 작은 글 (12px, 확인창 폰 폭 ~280px): 한글 1칸·숫자·기호·띄어쓰기 0.55칸으로 22칸 안 */
const oneMeta = (t: string) => {
  expect(t).not.toMatch(/[「」『』]/);
  expect([...t].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 1 : 0.55), 0)).toBeLessThanOrEqual(22);
};

describe("요리 결과 글", () => {
  it("성공: 「성공!」 + 획득 한 줄 + 버프 칩", () => {
    const c = resultCopy({ ...base, outcome: "ok", food: "r_mackgrill", got: 1 });
    expect(c).toMatchObject({ tone: "ok", title: "성공!", lines: ["고등어 숯불구이 ×1 획득"], chip: "김 모락 · 30분", desc: "몸에서 김이 모락모락 나요", count: 1 });
    expect(c.meta).toEqual(["경험치 +1"]);
    [...c.lines, c.chip].forEach(oneLine);
    c.meta.forEach(oneMeta);
  });
  it("대성공: 2인분, 실패: 탄 요리 + 그을음 칩 (판매가 글 없음), 정체불명 죽", () => {
    expect(resultCopy({ ...base, outcome: "great", food: "r_mackgrill", got: 2 })).toMatchObject({ title: "대성공!", lines: ["고등어 숯불구이 ×2 획득"], count: 2 });
    const b = resultCopy({ ...base, outcome: "burnt", food: "x_mackgrill", got: 1 });
    expect(b).toMatchObject({ title: "실패…", lines: ["탄 고등어 숯불구이 ×1 획득"], chip: "그을음 · 10분", desc: "얼굴에 까만 그을음이 묻어요" });
    expect([...b.lines, ...b.meta].join(" ")).not.toContain("1P");
    const m = resultCopy({ outcome: "mystery", recipe: null, food: "x_mystery", got: 1, isNew: false, gainedXp: 1 });
    expect(m).toMatchObject({ title: "레시피 없음", lines: ["정체불명 죽 ×1 획득"], chip: "체해서 초록 · 30분", desc: "체해서 캐릭터가 초록색으로 변해요", meta: ["경험치 +1"] });
  });
  it("여러 번: 성공·대성공·실패 수 + 획득 줄", () => {
    const c = resultCopy({ ...base, outcome: "great", food: "r_mackgrill", got: 6, gainedXp: 5, isNew: true, batch: { n: 5, ok: 4, great: 1, burnt: 0, got: 6, gotBurnt: 0 } });
    expect(c).toMatchObject({ title: "5번 요리", lines: ["성공 4 · 대성공 1 · 실패 0", "고등어 숯불구이 ×6 획득"], count: 6 });
    expect(c.meta).toEqual(["경험치 +5", "새 레시피 발견!"]);
    const mixed = resultCopy({ ...base, outcome: "ok", food: "r_mackgrill", got: 2, batch: { n: 3, ok: 2, great: 0, burnt: 1, got: 2, gotBurnt: 1, kept: { f_mackerel: 1 } } });
    expect(mixed.lines).toEqual(["성공 2 · 대성공 0 · 실패 1", "고등어 숯불구이 ×2 획득", "탄 고등어 숯불구이 ×1 획득"]);
    expect(mixed.meta).toContain("고등어 ×1 남음");
    [...c.lines, ...mixed.lines].forEach(oneLine);
    [...c.meta, ...mixed.meta].forEach(oneMeta);
  });
  it("12/2 숙련도 없음: 경험치만 한 줄, 오늘 다 받았으면 「경험치 오늘 다 받음」", () => {
    const c = resultCopy({ ...base, outcome: "ok", food: "r_mackgrill", got: 1, gainedXp: 0, xpLeft: 0 });
    expect(c.meta).toEqual(["경험치 오늘 다 받음"]);
    const b = resultCopy({ ...base, outcome: "burnt", food: "x_mackgrill", got: 5, gainedXp: 0, xpLeft: 0, batch: { n: 5, ok: 0, great: 0, burnt: 5, got: 0, gotBurnt: 5 } });
    expect(b.meta).toEqual(["경험치 오늘 다 받음"]);
    // 이번에 일부라도 받았으면 받은 만큼
    expect(resultCopy({ ...base, outcome: "ok", food: "r_mackgrill", got: 1, gainedXp: 1, xpLeft: 0 }).meta).toEqual(["경험치 +1"]);
    const adv = { ...base, recipe: "r_bollakgrill", outcome: "burnt", food: "x_bollakgrill", got: 1, gainedXp: 2 } as const;
    expect(resultCopy(adv).meta).toEqual(["경험치 +2"]);
    expect(resultCopy({ outcome: "mystery", recipe: null, food: "x_mystery", got: 1, isNew: false, gainedXp: 0, xpLeft: 0 }).meta).toEqual(["경험치 오늘 다 받음"]);
    [...c.meta, ...b.meta].forEach(oneMeta);
    expect(JSON.stringify([c, b, resultCopy(adv)])).not.toContain("숙련");
  });
  it("먹기·팔기 알림도 한 줄", () => {
    expect(eatCopy("r_mackgrill", ["aura.steam"], 30 * 60_000)).toBe("고등어 숯불구이 먹음 · 김 모락 30분");
    expect(sellCopy(3, 36, false)).toBe("×3 판매 · +36P");
    expect(sellCopy(0, 0, true)).toBe("지갑이 가득 차서 팔 수 없어요");
    expect(gotLine("r_lunchbibim", 1)).toBe("점심시간 떡붕어 비빔밥 ×1 획득");
    // 기능 버프 칩은 수치를 떼고 (수치는 아래 설명 한 줄에)
    expect(buffChip("r_chubfry")).toBe("이동 속도 · 30분");
    expect(resultCopy({ ...base, recipe: "r_chubfry", outcome: "ok", food: "r_chubfry", got: 1 }).desc).toBe("이동 속도가 10% 빨라져요");
  });
});
