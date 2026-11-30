import { describe, expect, it } from "vitest";
import { GearActionSchema } from "./schemas";
import { SG_OPT_IDS } from "./setGear";

// 11/30 「잘못된 옵션」: 옵션 고정 id 목록이 11/19에 더한 t(명중)·f(물공 피해)·g(마공 피해)를 몰라 고정 굴리기가 막혔다
describe("옵션 굴리기 고정", () => {
  it("세트 장비 옵션 표의 모든 옵션과 전설 옵션(L)을 고정할 수 있다", () => {
    for (const lock of [...SG_OPT_IDS, "L"]) expect(GearActionSchema.safeParse({ type: "reroll", uid: 1, lock, cost: 300 }).success).toBe(true);
    expect(SG_OPT_IDS).toEqual(expect.arrayContaining(["t", "f", "g"]));
  });
  it("없는 옵션 id는 막는다", () => {
    expect(GearActionSchema.safeParse({ type: "reroll", uid: 1, lock: "z", cost: 300 }).success).toBe(false);
  });
});
