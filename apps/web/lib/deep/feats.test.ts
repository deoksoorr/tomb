import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getTitleStats } from "../store/titleStats";
import { earnedTitleIds, progressText, titleDef, titleFrame, titleRare } from "../titles";
import { recordDeepFeats } from "./feats";

// 12/5 심해 평생 기록 칭호: 깊이 100·250·450·700m · 결재권자 첫 피해 · 한 판 피해 1,000만 · 처치 (더 클 때만 쓴다, 한 번 얻으면 남는 단계 칭호)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
beforeEach(() => {
  delete (globalThis as Record<string, unknown>).__tombTitleStats;
});

const DEPTH = ["t_dpM100", "t_dpM250", "t_dpM450", "t_dpM700"];
const BOSS = ["t_dpBoss1", "t_dpBoss60", "t_dpBossKill"];
const deepIds = (metrics: { deepM?: number; deepBoss?: number }) => earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics }).filter((id) => id.startsWith("t_dp"));

describe("심해 평생 기록", () => {
  it("판 끝 기록은 더 클 때만 올라간다 (깊이 m · 결재권자 한 판 피해 만 단위)", async () => {
    const a = "feat_acct_____________";
    expect(await recordDeepFeats(a, { depthM: 312 })).toBe(true);
    expect(await recordDeepFeats(a, { depthM: 120 })).toBe(false);
    expect(await recordDeepFeats(a, { bossDmg: 3_000 })).toBe(true); // 피해가 조금이라도 있으면 1
    expect(await recordDeepFeats(a, { bossDmg: 9_999_999 })).toBe(true);
    expect((await getTitleStats().get(a)).deepBoss).toBe(999);
    expect(deepIds({ deepBoss: 999 })).toEqual(["t_dpBoss1"]);
    expect(await recordDeepFeats(a, { bossDmg: 10_120_000 })).toBe(true);
    expect(await recordDeepFeats(a, { bossDmg: 3_000_000 })).toBe(false);
    const s = await getTitleStats().get(a);
    expect([s.deepM, s.deepBoss]).toEqual([312, 1012]);
    expect(deepIds({ deepM: s.deepM, deepBoss: s.deepBoss }).sort()).toEqual(["t_dpBoss1", "t_dpBoss60", "t_dpM100", "t_dpM250"]);
  });

  it("처치만 전결 처리 완료 (처치 못 한 판은 4,999만까지 · 처치 = 5,000)", async () => {
    const a = "feat_kill_____________";
    expect(await recordDeepFeats(a, { bossDmg: 49_999_999 })).toBe(true);
    expect((await getTitleStats().get(a)).deepBoss).toBe(4999);
    expect(deepIds({ deepBoss: 4999 }).sort()).toEqual(["t_dpBoss1", "t_dpBoss60"]);
    expect(await recordDeepFeats(a, { bossDmg: 50_000_000, bossKill: true })).toBe(true);
    expect((await getTitleStats().get(a)).deepBoss).toBe(5000);
    expect(deepIds({ deepBoss: 5000 }).sort()).toEqual(BOSS.slice().sort());
  });

  it("단계마다 얻는 칭호 · 등급 · 판 모양(사냥) · 희귀 휘장은 700m·처치만", () => {
    expect(deepIds({ deepM: 99 })).toEqual([]);
    expect(deepIds({ deepM: 700, deepBoss: 5000 }).sort()).toEqual([...DEPTH, ...BOSS].sort());
    expect([...DEPTH, ...BOSS].map((id) => titleDef(id)?.grade)).toEqual(["bronze", "silver", "gold", "legend", "bronze", "gold", "legend"]);
    for (const id of [...DEPTH, ...BOSS]) {
      const t = titleDef(id)!;
      expect(t.name).not.toContain("유령");
      expect(titleFrame(t)).toBe("hunt");
      expect(titleRare(t)).toBe(id === "t_dpM700" || id === "t_dpBossKill" ? "rare" : null);
    }
    expect(progressText(titleDef("t_dpM450")!, 312)).toBe("312m / 450m");
    expect(progressText(titleDef("t_dpBoss60")!, 289)).toBe("289만 / 1,000만");
    expect(progressText(titleDef("t_dpBossKill")!, 3569)).toBe("3,569만 / 5,000만");
    expect(progressText(titleDef("t_dpBoss1")!, 0)).toBe("아직");
  });
});
