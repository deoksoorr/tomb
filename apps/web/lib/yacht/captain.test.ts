import { describe, expect, it } from "vitest";
import { marinaBerth, YACHT_TOGETHER_BITE_CUT, type PeerWhere } from "@tomb/protocol";
import { SEASONS, type TimePhase, type Weather } from "../ambience";
import { autoCandidates, pickAuto } from "../forage/auto";
import { speciesOf } from "../forage/catalog";
import { openSeaPickTable } from "../forage/openSea";
import { conditionsAt, RARE_MIN, rareBoostMul, weightOf, type Cond } from "../forage/rules";
import { yachtCaptainOf, yachtFishCut } from "../forage/yachtFish";
import { captainBonus, YACHT_CAPTAIN, yachtBiteCutOf, yachtFishBonusText } from "./captain";
import { OPEN_SEA_AUTO_P, openSeaFishById, openSeaSell } from "./openSeaFish";
import { getYachtStore, yachtIdFor } from "./service";

// 12/10 요트 선장 보너스: 정박·연안 입질 +10% · 희귀 +5% / 먼바다 입질 +15% · 희귀 +10%. 함께 낚시와 곱해서 겹친다. 직접·자동 모두

const front = marinaBerth(4)!.front;
const at = (yacht?: PeerWhere["yacht"], ch = 1): PeerWhere => ({ ch, sid: 3, x: front.x, y: front.y, map: "sea", ...(yacht ? { yacht } : {}) });
const PHASES: TimePhase[] = ["dawn", "day", "dusk", "night"];
const WEATHERS: Weather[] = ["clear", "cloudy", "fog", "rain", "snow"];
const CONDS: Cond[] = PHASES.flatMap((phase) => WEATHERS.flatMap((weather) => SEASONS.map((season) => ({ phase, weather, season }))));
const speed = (cut: number) => 1 / (1 - cut);

describe("요트 선장 보너스", () => {
  it("숫자 (운영자 확정 추천)", () => {
    expect(YACHT_CAPTAIN).toEqual({ coast: { speed: 0.1, rare: 0.05 }, open: { speed: 0.15, rare: 0.1 } });
    expect(captainBonus(false, true)).toEqual({ speed: 0, rare: 0 });
    expect(captainBonus(true, false)).toEqual({ speed: 0.1, rare: 0.05 });
  });

  it("입질 속도: 함께 낚시와 곱해서 겹친다", () => {
    expect(yachtBiteCutOf(false, false, false)).toBe(0);
    expect(yachtBiteCutOf(true, false, false)).toBeCloseTo(YACHT_TOGETHER_BITE_CUT, 12);
    expect(speed(yachtBiteCutOf(false, true, false))).toBeCloseTo(1.1, 9);
    expect(speed(yachtBiteCutOf(false, true, true))).toBeCloseTo(1.15, 9);
    expect(speed(yachtBiteCutOf(true, true, false))).toBeCloseTo(1.1 * 1.1, 9);
    expect(speed(yachtBiteCutOf(true, true, true))).toBeCloseTo(1.1 * 1.15, 9);
  });

  it("서버 위치로 본 비율: 배 위·사람 수·먼바다 어장 위", () => {
    expect(yachtFishCut("f_y4_0", at({ b: 4, nm: "배", n: 1 }), false)).toBe(0);
    expect(yachtFishCut("f_y4_0", at({ b: 4, nm: "배", n: 2 }), false)).toBeCloseTo(YACHT_TOGETHER_BITE_CUT, 12);
    expect(speed(yachtFishCut("f_y4_7", at({ b: 4, nm: "배", n: 1, own: true }), true))).toBeCloseTo(1.1, 9);
    expect(speed(yachtFishCut("f_y4_7", at({ b: 4, nm: "배", n: 1, own: true, sea: true, anc: true, os: 2 }), true))).toBeCloseTo(1.15, 9);
    expect(speed(yachtFishCut("f_y4_0", at({ b: 4, nm: "배", n: 3, sea: true, anc: true, os: 1 }), true))).toBeCloseTo(1.1 * 1.15, 9);
    // 다른 배 위면 없음
    expect(yachtFishCut("f_y4_0", at({ b: 5, nm: "배", n: 3 }), true)).toBe(0);
  });

  it("선장 판정: 그 배 위 + 이 계정 요트가 그 채널 그 칸 (요트 저장소)", async () => {
    const store = getYachtStore();
    const owner = `cap-${Date.now()}`;
    await store.create({ id: yachtIdFor(owner, 1), owner, ownerName: "선장", name: "배", ch: 1, berth: 4, design: "modern", paid: 0, others: 0, now: Date.now() });
    const aboard = at({ b: 4, nm: "배", n: 2 });
    expect(await yachtCaptainOf(owner, "f_y4_7", aboard)).toBe(true);
    expect(await yachtCaptainOf(owner, "f_y4_2", aboard)).toBe(true);
    expect(await yachtCaptainOf(`guest-${owner}`, "f_y4_2", aboard)).toBe(false);
    // 다른 채널·다른 칸 배 위·배 밖·요트 자리 아님
    expect(await yachtCaptainOf(owner, "f_y4_2", at({ b: 4, nm: "배", n: 2 }, 2))).toBe(false);
    expect(await yachtCaptainOf(owner, "f_y5_2", at({ b: 5, nm: "배", n: 2 }))).toBe(false);
    expect(await yachtCaptainOf(owner, "f_y4_2", at())).toBe(false);
    expect(await yachtCaptainOf(owner, "f_10_20", aboard)).toBe(false);
  });

  it("낚시 창 한 줄: 선장은 선장 보너스(+함께 낚시), 손님은 함께 낚시만", () => {
    expect(yachtFishBonusText({ own: true, n: 1, open: true })).toBe("선장 보너스: 입질 +15% · 희귀 +10%");
    expect(yachtFishBonusText({ own: true, n: 2, open: false })).toBe("선장 보너스: 입질 +10% · 희귀 +5% · 함께 낚시 +10%");
    expect(yachtFishBonusText({ own: false, n: 2, open: true })).toBe("함께 낚시 +10%");
    expect(yachtFishBonusText({ own: false, n: 1, open: true })).toBe("");
  });

  it("희귀 +: 희귀 이상은 정확히 (1+값)배, 늘어난 몫은 흔함·보통에서 (합 그대로, 그 안 비율 그대로)", () => {
    const list = speciesOf("fish").filter((s) => s.where.includes("sea") && s.size);
    const m = rareBoostMul(list, weightOf, 0.1);
    const before = list.reduce((n, s) => n + weightOf(s), 0);
    const after = list.reduce((n, s) => n + weightOf(s) * m(s), 0);
    expect(after).toBeCloseTo(before, 9);
    for (const s of list) if (s.rarity >= RARE_MIN) expect(m(s)).toBe(1.1);
    const commons = new Set(list.filter((s) => s.rarity < RARE_MIN).map(m));
    expect(commons.size).toBe(1);
    expect([...commons][0]).toBeLessThan(1);
    expect(rareBoostMul(list, weightOf, 0)(list[0])).toBe(1);
  });

  it("연안 자동: 선장은 희귀 이상이 약 5% 더 (뽑기로)", () => {
    const c: Cond = { phase: "dusk", weather: "cloudy", season: "autumn" };
    const list = autoCandidates("sea", c);
    const rare = (cap: number) => {
      let n = 0;
      for (let i = 0; i < 200_000; i++) if ((pickAuto(list, (i + 0.5) / 200_000, cap)?.rarity ?? 0) >= RARE_MIN) n++;
      return n;
    };
    expect(rare(0.05) / rare(0)).toBeCloseTo(1.05, 2);
  });

  it("먼바다: 선장에게도 전설·만타 「직접 ≥ 자동 × 2」, 선장은 손님의 정확히 1.1배", () => {
    for (const c of CONDS)
      for (const big of [false, true]) {
        const r = YACHT_CAPTAIN.open.rare;
        const pOf = (t: { s: { id: string }; p: number }[], id: string) => t.find((x) => x.s.id === id)!.p;
        const dCap = openSeaPickTable(c, big, "direct", r);
        const aCap = openSeaPickTable(c, big, "auto", r);
        const aGuest = openSeaPickTable(c, big, "auto", 0);
        expect(dCap.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 12);
        for (const id of Object.keys(OPEN_SEA_AUTO_P)) {
          expect(pOf(dCap, id), `${id} ${JSON.stringify(c)} ${big}`).toBeGreaterThanOrEqual(pOf(aCap, id) * 2 * (1 - 1e-12));
          expect(pOf(aCap, id) / pOf(aGuest, id)).toBeCloseTo(1 + r, 9);
        }
      }
  });

  it("선장 한 마리 평균 값은 조금만 오른다 (먼바다 1년 평균 — 자동 큰 어군·평범 각 10% 안)", () => {
    const ev = (t: { s: { id: string }; p: number }[]) => t.reduce((n, x) => n + x.p * openSeaSell(openSeaFishById(x.s.id)!), 0);
    for (const big of [false, true]) {
      let a = 0;
      let b = 0;
      for (let t = Date.UTC(2025, 11, 31, 15); t < Date.UTC(2026, 11, 31, 15); t += 6 * 3_600_000) {
        const c = conditionsAt(t);
        a += ev(openSeaPickTable(c, big, "auto", YACHT_CAPTAIN.open.rare));
        b += ev(openSeaPickTable(c, big, "auto", 0));
      }
      expect(a / b).toBeGreaterThan(1);
      expect(a / b).toBeLessThan(1.1);
    }
  });
});
