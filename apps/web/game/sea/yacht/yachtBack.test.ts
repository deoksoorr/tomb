import {
  YACHT_AUTO_BACK,
  YACHT_BACK_SOON_CAPTAIN,
  YACHT_BACK_SOON_GUEST,
  YACHT_STAY_BTN,
  YACHT_STAY_DONE,
  parseC2S,
  parseConnWire,
  yachtBackSoon,
} from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { moveLine } from "@/lib/logText";
import { serverActOf } from "@/lib/opsLog";
import { resumeAfterAutoBack } from "./yachtBack";

// 12/10 요트 4시간 자동 귀항 (화면 쪽): 5분 전 안내 때 · 자동 낚시 이어 켜기 · 관리자 접속 기록 줄 · 문구

describe("12/10 귀항 5분 전 안내", () => {
  it("운전 단계이고 안내 시각(wa)이 지났을 때만 (귀항 중·정박·옛 서버(wa 없음)는 아님)", () => {
    expect(yachtBackSoon({ ph: "sail", wa: 1000 }, 999)).toBe(false);
    expect(yachtBackSoon({ ph: "sail", wa: 1000 }, 1000)).toBe(true);
    expect(yachtBackSoon({ ph: "return", wa: 1000 }, 2000)).toBe(false);
    expect(yachtBackSoon({ ph: "sail" }, 2000)).toBe(false);
    expect(yachtBackSoon(null, 2000)).toBe(false);
  });
  it("문구 (표준 게임 용어 · 짧게)", () => {
    expect([YACHT_BACK_SOON_CAPTAIN, YACHT_STAY_BTN, YACHT_BACK_SOON_GUEST, YACHT_STAY_DONE, YACHT_AUTO_BACK]).toEqual([
      "5분 뒤 마리나로 돌아가요",
      "좀 더 머물기",
      "5분 뒤 귀항해요",
      "4시간 더 머물러요.",
      "4시간이 지나 마리나로 돌아가요.",
    ]);
  });
  it("[좀 더 머물기]는 새 메시지 yStay (옛 서버는 모르는 t라 버린다)", () => {
    expect(parseC2S(JSON.stringify({ t: "yStay" }))).toEqual({ t: "yStay" });
  });
});

describe("12/10 자동 귀항 뒤 자동 낚시 이어 켜기", () => {
  it("저절로 귀항 + 그 요트 자리에서 자동 낚시를 켜 두었을 때만", () => {
    expect(resumeAfterAutoBack(true, "f_y4_1", "f_y4_1")).toBe("f_y4_1");
    // 손으로 던지던 중 (자동 낚시 꺼짐)
    expect(resumeAfterAutoBack(true, "f_y4_1", null)).toBeNull();
    // 선장이 [귀항]을 누른 것 (저절로가 아님)
    expect(resumeAfterAutoBack(undefined, "f_y4_1", "f_y4_1")).toBeNull();
    // 낚시 중이 아님 · 요트 자리가 아님
    expect(resumeAfterAutoBack(true, null, "f_y4_1")).toBeNull();
    expect(resumeAfterAutoBack(true, "f_sea_1", "f_sea_1")).toBeNull();
  });
});

describe("12/10 관리자 접속 기록 (실시간 서버 \"r\" 줄 g yacht)", () => {
  it("[좀 더 머물기] · 자동 귀항 → 요트 조작 줄 (대상 「N채널 마리나 칸」, 버튼 이름)", () => {
    const row = (w: "stay" | "auto") => parseConnWire(["acct1", "r", 1_000, 3, "phone", "", { g: "yacht", n: 4, w }])!;
    const stay = serverActOf(row("stay") as never, 5_000);
    expect(stay).toMatchObject({ a: "acct1", k: "mv", m: "yachtAct", via: "yachtStay", n: 4, tgt: "3채널 마리나 4번 칸", src: "s", ch: 3 });
    const auto = serverActOf(row("auto") as never, 5_000);
    expect(auto).toMatchObject({ m: "yachtAct", via: "yachtAutoBack" });
    expect(moveLine(stay).text).toBe("요트 조작 (3채널 마리나 4번 칸 · 요트 칩 [좀 더 머물기] (+4시간))");
    expect(moveLine(auto).text).toBe("요트 조작 (3채널 마리나 4번 칸 · 4시간이 지나 자동 귀항)");
  });
});
