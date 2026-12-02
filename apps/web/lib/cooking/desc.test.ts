import { describe, expect, it } from "vitest";
import { BUFFS, FN_KINDS, FN_VALUE, MYSTERY_BUFF, SOOT_BUFF } from "./catalog";
import { BUFF_DESC_MAX, buffDesc } from "./desc";

// 12/1 버프마다 한 문장 설명 — 폰에서 한 줄 (BUFF_DESC_MAX 글자 안), 해요체, 기능 버프는 FN_VALUE 수치 그대로

describe("버프 한 문장 설명", () => {
  it("모든 버프(꾸미기·기능·그을음·체해서 초록)에 설명이 있고 한 줄 길이 안", () => {
    const long: string[] = [];
    for (const b of BUFFS) {
      const d = buffDesc(b.id);
      expect(d, b.id).not.toBe("");
      expect(d, b.id).toMatch(/요$/);
      if ([...d].length > BUFF_DESC_MAX) long.push(`${b.id} ${d}`);
    }
    expect(long).toEqual([]);
    expect(buffDesc(SOOT_BUFF)).toBe("얼굴에 까만 그을음이 묻어요");
    expect(buffDesc(MYSTERY_BUFF)).toBe("체해서 캐릭터가 초록색으로 변해요");
    expect(buffDesc("nope")).toBe("");
  });
  it("기능 버프는 실제 수치를 말한다", () => {
    for (const k of FN_KINDS) {
      const n = k === "crit" || k === "towerSec" ? FN_VALUE[k] : Math.round(FN_VALUE[k] * 100);
      expect(buffDesc(`fn.${k}`), k).toContain(String(n));
    }
    expect(buffDesc("fn.auto")).toBe("자동 낚시·채집 획득률이 10%p 올라요");
    expect(buffDesc("fn.huntAtk")).toBe("사냥 공격력이 10% 올라요");
  });
});
