import { ARENA_STAKE_PRESETS } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import type { ArenaMeResponse } from "@/lib/arena/types";
import { cancelText, denyText, endText, outcome, payLines, queueLabel, roundText, RULES, stakeBlock, stakeWinText, teamSlots } from "./arenaText";

// 12/3 눈싸움 배틀존 문구

const ME: ArenaMeResponse = {
  wins: 3,
  losses: 1,
  draws: 0,
  today: { played: 2, rewarded: 2, left: 3 },
  stake: { ok: true, usedToday: 9_500, cap: 10_000 },
  points: 2_000,
  week: { wins: 3, rank: 4 },
  nextTitle: null,
};

describe("규칙 (12/4)", () => {
  it("한 판 60초 · 서든데스 30초 · 눈덩이 무제한 · F 던지기 · 달리기", () => {
    expect(RULES[1]).toBe("3판 2선승 · 한 판 60초 · 시간이 끝나면 HP가 많은 팀이, 같으면 30초 서든데스");
    expect(RULES[2]).toContain("무제한");
    expect(RULES[2]).toContain("F");
    expect(RULES.join(" ")).not.toContain("퍼 담");
  });
});

describe("2대2 팀 고르기", () => {
  const q = [
    { sid: 1, name: "가", mode: "1v1" as const, stake: 300 },
    { sid: 2, name: "나", mode: "2v2" as const, stake: 0, tm: 1 as const },
    { sid: 3, name: "다", mode: "2v2" as const, stake: 0 },
    { sid: 4, name: "라", mode: "2v2" as const, stake: 0, tm: 0 as const },
  ];
  it("팀 자리와 아무 팀을 나눈다", () => {
    const t = teamSlots(q);
    expect(t.size).toBe(2);
    expect(t.teams.map((x) => x.map((e) => e.name))).toEqual([["라"], ["나"]]);
    expect(t.any.map((e) => e.name)).toEqual(["다"]);
  });
  it("줄 글과 거절 글", () => {
    expect(q.map(queueLabel)).toEqual(["1대1 · 300P", "2대2 · 파랑 팀", "2대2 · 아무 팀", "2대2 · 빨강 팀"]);
    expect(denyText("team")).toContain("자리가 꽉 찼어요");
  });
});

describe("결과", () => {
  it("내 쪽에서 승·패·무·무효", () => {
    expect(outcome(0, "win", 0)).toBe("win");
    expect(outcome(1, "win", 0)).toBe("lose");
    expect(outcome(-1, "draw", 1)).toBe("draw");
    expect(outcome(-1, "void", 1)).toBe("void");
  });
  it("보상 줄: 참가 보상·포인트 걸기·까닭·칭호", () => {
    expect(payLines(null, 0, "win")).toEqual(["보상을 정산하는 중이에요…"]);
    expect(payLines({ p: 30, s: 0, wins: 1 }, 0, "win")).toEqual(["참가 보상 +30P 획득", "누적 1승"]);
    expect(payLines({ p: 0, s: 540, why: "day", title: "눈밭 망나니" }, 300, "win")).toEqual(["포인트 걸기 +540P 획득", "오늘 보상 5판을 다 받았어요", "새 칭호 「눈밭 망나니」 획득"]);
    expect(payLines({ p: 10, s: 0 }, 300, "lose")).toEqual(["참가 보상 +10P 획득", "건 300P를 잃었어요"]);
    expect(payLines({ p: 0, s: 0, why: "opp" }, 0, "lose")).toEqual(["같은 상대와는 하루 5판까지만 보상이 있어요"]);
    expect(payLines({ p: 0, s: 0, back: 500, why: "void" }, 500, "void")).toEqual(["건 500P를 돌려받았어요", "무효 경기라 참가 보상이 없어요"]);
    expect(payLines({ p: 0, s: 0 }, 0, "draw")).toEqual(["이번 경기 보상은 없어요"]);
  });
  it("띠", () => {
    expect(roundText(0, "ko").big).toBe("빨강 승리");
    expect(roundText(1, "time").small).toContain("시간 종료");
    expect(roundText(-1, "draw").big).toBe("무승부");
    expect(endText(1, "win", [1, 2])).toEqual({ big: "파랑 승리!", small: "빨강 1 : 2 파랑" });
    expect(endText(-1, "void", [0, 0]).big).toBe("무효 경기");
  });
});

describe("거절·취소 안내", () => {
  it("모든 까닭에 문장이 있다", () => {
    for (const w of ["far", "busy", "full", "stake", "state", "map", "match"] as const) expect(denyText(w).length).toBeGreaterThan(5);
    for (const w of ["decline", "timeout", "left", "stakeAge", "stakeCap", "stakePoints", "stakeOff", "web"] as const) {
      expect(cancelText(w, "가나").length).toBeGreaterThan(5);
      expect(cancelText(w, undefined, true).length).toBeGreaterThan(5);
    }
  });
  it("이름이 있으면 「○○님이」, 없으면 「상대가」", () => {
    expect(cancelText("decline", "토끼")).toMatch(/^토끼님이 /);
    expect(cancelText("timeout")).toMatch(/^상대가 /);
    expect(cancelText("decline", undefined, true)).toContain("거절");
  });
});

describe("포인트 걸기 고르기", () => {
  it("불러오는 중·가입 3일 전·포인트 모자람·하루 상한", () => {
    expect(stakeBlock(null, 100)).toContain("불러오는");
    expect(stakeBlock({ ...ME, stake: { ...ME.stake, ok: false, why: "age" } }, 100)).toContain("3일");
    expect(stakeBlock({ ...ME, points: 50 }, 100)).toBe("포인트가 모자라요");
    expect(stakeBlock(ME, 1_000)).toBe("오늘은 500P까지 더 걸 수 있어요");
    expect(stakeBlock(ME, 500)).toBeNull();
  });
  it("이기면 받는 것 (두 사람 합의 90%)", () => {
    expect(stakeWinText(ARENA_STAKE_PRESETS[0])).toBe("이기면 +180P");
  });
});
