import { describe, expect, it } from "vitest";
import { selectSetText, selectSetTitleText, selectVipText } from "./setText";

// 11/29 셀렉트숍 창 한 벌 덤 안내: 칭호 등급·능력이 lib/titles 그대로 보인다

describe("한 벌 덤 안내에 칭호 능력", () => {
  it("겨울 런웨이 → 런웨이 모델 (신화 · 이동 +6% · 상점 할인)", () => {
    expect(selectSetTitleText("winter-runway")?.text).toBe("칭호 「런웨이 모델」(신화 · 이동 +6% · 상점 12% 할인)");
    expect(selectSetText("winter-runway")).toMatch(/^한 벌을 다 입으면 칭호 「런웨이 모델」\(신화 · 이동 \+6% · 상점 12% 할인\)과 꾸미기 점수 \+200점을 받고, /);
  });
  it("스키 리조트 → 파우더 데이 (신화 · 이동 +6% · 접속 보너스 +22%)", () => {
    expect(selectSetTitleText("ski-resort")?.text).toBe("칭호 「파우더 데이」(신화 · 이동 +6% · 접속 보너스 +22%)");
  });
  it("2차 세트도 같은 코드 · 모르는 세트는 빈 문자열", () => {
    expect(selectSetText("hotel-lounge")).toContain("칭호 「VIP 라운지」(신화 · 이동 +6%");
    expect(selectSetText("nope")).toBe("");
  });
  it("11/29 「네 벌 모두」 → 셀렉트숍 VIP (신화 · 능력) + 금 이름표 · 「한정」 없음", () => {
    expect(selectVipText()).toMatch(/^네 벌 칭호를 모두 얻으면 칭호 「셀렉트숍 VIP」\(신화 · .+\)를 받고, 이름표가 금빛으로 바뀌어요\.$/);
    for (const id of ["winter-runway", "ski-resort", "hotel-lounge", "yacht-club"]) expect(selectSetText(id)).not.toContain("한정");
  });
});
