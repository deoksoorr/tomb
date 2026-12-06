import { beforeAll, describe, expect, it, vi } from "vitest";
import { earnedTitleIds } from "../titles";
import { fillHuntLevel, huntLevelRank, MemoryHuntLevel, transcendOf } from "../huntLevelRank";
import { MemoryAccounts } from "../store/accounts-memory";
import { migrateTCurve, newCharacter, normalize, statPointsEarned } from "./character";
import { T_CURVE, tCurveV1toV2, tExpTotalV1, tExpToNext } from "./endgame";
import { skillPointsEarned } from "./skillRules";
import { characterAction } from "./service";
import { getRpgStore, MemoryRpgStore } from "./store";
import { tPointsEarned } from "./transcendTree";
import type { CharacterState } from "./types";

// 12/6 초월 곡선 절반(T_BASE 1만 → 5천) 소급: 옛 곡선으로 모은 초월 EXP 총량을 새 곡선으로 다시 세어 ★를 올린다 (한 번만, ★100까지)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});

/** 옛 곡선 캐릭터 (판 번호 없음, 능력치 포인트는 그 레벨의 몫 전부 남김) */
function oldChar(t: number, tExp = 0, patch: Partial<CharacterState> = {}): CharacterState {
  const s = normalize({ ...newCharacter(), level: 50, exp: 0, runs: 3, tLevel: t, tExp, tc: undefined, ...patch });
  return { ...s, statPoints: statPointsEarned(50, t) };
}

describe("초월 곡선 소급 (12/6)", () => {
  it("옛 곡선 총량 = Σ round(1만 × 1.12^t) + tExp", () => {
    expect(tExpTotalV1(0, 0)).toBe(0);
    expect(tExpTotalV1(1, 0)).toBe(10_000);
    expect(tExpTotalV1(2, 300)).toBe(10_000 + 11_200 + 300);
    expect(tExpTotalV1(13, 0)).toBe(280_290);
  });

  it("예상 표: 옛 ★55·60·63·70·73·80·90 → 새 ★59·68·73·85·90·91·95, 옛 ★98부터 ★100", () => {
    const star = (old: number, e = 0) => 50 + tCurveV1toV2(old - 50, e).tLevel;
    expect([55, 60, 63, 70, 73, 80, 90].map((s) => star(s))).toEqual([59, 68, 73, 85, 90, 91, 95]);
    expect(star(97)).toBe(99);
    expect(star(98)).toBe(100);
    expect(tCurveV1toV2(48, 0)).toEqual({ tLevel: 50, tExp: 0 });
    // 새 레벨은 옛 레벨보다 낮아지지 않는다
    for (let t = 0; t <= 50; t++) expect(tCurveV1toV2(t, 0).tLevel).toBeGreaterThanOrEqual(t);
  });

  it("옛 ★63 + 초월 EXP 2만 → ★74 · 남은 EXP 9,405, 포인트는 늘어난 11레벨만큼", () => {
    const s = oldChar(13, 20_000, { stats: { ...newCharacter().stats, str: 11 }, skills: {} });
    const before = { stat: s.statPoints, skill: s.skillPoints };
    const m = migrateTCurve(s);
    expect(m).toMatchObject({ tLevel: 24, tExp: 9_405, tc: T_CURVE, tcNotice: [63, 74] });
    expect(m.tExp).toBeLessThan(tExpToNext(24));
    expect(m.statPoints - before.stat).toBe(11);
    expect(m.skillPoints - before.skill).toBe(11);
    expect(m.skillPoints).toBe(skillPointsEarned(50, 24));
    expect(tPointsEarned(m.tLevel) - tPointsEarned(s.tLevel)).toBe(11);
    // 쓴 포인트(능력치 배분)는 그대로
    expect(m.stats).toEqual(s.stats);
  });

  it("두 번 옮겨도 한 번만 (판 번호 2면 그대로 — 같은 객체)", () => {
    const m = migrateTCurve(oldChar(13, 20_000));
    expect(migrateTCurve(m)).toBe(m);
    // 판 번호 1도 옛 곡선으로 본다
    expect(migrateTCurve({ ...oldChar(13, 20_000), tc: 1 }).tLevel).toBe(24);
  });

  it("★100 상한: 옛 ★98 → ★100 (EXP 0), 옛 ★95 + 100만 → ★98, 옛 ★100은 그대로·안내 없음", () => {
    expect(migrateTCurve(oldChar(48, 500_000))).toMatchObject({ tLevel: 50, tExp: 0, tcNotice: [98, 100] });
    expect(migrateTCurve(oldChar(45, 1_000_000))).toMatchObject({ tLevel: 48, tExp: 2_139_137, tcNotice: [95, 98] });
    const top = migrateTCurve(oldChar(50, 0));
    expect(top).toMatchObject({ tLevel: 50, tExp: 0, tc: T_CURVE });
    expect(top.tcNotice).toBeUndefined();
    expect(top.statPoints).toBe(statPointsEarned(50, 50));
  });

  it("초월 전(★50)도 모은 초월 EXP가 있으면 옮긴다 · 새 캐릭터는 그대로", () => {
    expect(migrateTCurve(oldChar(0, 7_000))).toMatchObject({ tLevel: 1, tExp: 2_000, tcNotice: [50, 51] });
    expect(migrateTCurve(oldChar(0, 0))).toMatchObject({ tLevel: 0, tExp: 0, tc: T_CURVE });
    const fresh = newCharacter();
    expect(fresh.tc).toBe(T_CURVE);
    expect(migrateTCurve(fresh)).toBe(fresh);
  });

  it("normalize는 판 번호를 지어내지 않는다 (옛 저장값 = 없음, 있으면 그대로) · 안내 칸 모양 검사", () => {
    expect(normalize({ level: 50, tLevel: 13 }).tc).toBeUndefined();
    expect(normalize({ level: 50, tLevel: 13, tc: 2 }).tc).toBe(2);
    expect(normalize(null).tc).toBe(T_CURVE);
    expect(normalize({ level: 50, tcNotice: [63, 68] }).tcNotice).toEqual([63, 68]);
    expect(normalize({ level: 50, tcNotice: ["x", 3] }).tcNotice).toBeUndefined();
  });

  it("저장소: 읽을 때마다 같은 결과(두 번 읽어도 한 번만), 다음 갱신에 판 번호 2로 저장 → 그 뒤엔 더 안 오른다", async () => {
    const store = new MemoryRpgStore();
    await store.update("a", () => ({ state: oldChar(13, 20_000), result: null }));
    const r1 = await store.get("a");
    const r2 = await store.get("a");
    expect([r1.tLevel, r2.tLevel]).toEqual([24, 24]);
    expect(r1.statPoints).toBe(r2.statPoints);
    await store.update("a", (s) => ({ state: { ...s, runs: s.runs + 1 }, result: null }));
    const r3 = await store.get("a");
    expect(r3).toMatchObject({ tLevel: 24, tExp: 9_405, tc: T_CURVE, statPoints: r1.statPoints, tcNotice: [63, 74] });
  });

  it("랭킹: 다시 채우기(훑기)가 옮긴 ★로 적고, 내 줄도 옮긴 ★", async () => {
    const rpg = new MemoryRpgStore();
    await rpg.update("old63", () => ({ state: oldChar(13, 20_000), result: null }));
    await rpg.update("old70", () => ({ state: oldChar(20, 0), result: null }));
    await rpg.update("new66", () => ({ state: { ...newCharacter(), level: 50, runs: 1, tLevel: 16, tExp: 0 }, result: null }));
    const accounts = new MemoryAccounts(() => null as never);
    const store = new MemoryHuntLevel(() => accounts);
    await fillHuntLevel("0", 50, { store, staffId: null, rpg });
    const [s63, s70] = await store.scoresOf(["old63", "old70"]);
    expect(transcendOf(s63!)).toEqual({ tLevel: 24, tExp: 9_405 });
    expect(transcendOf(s70!).tLevel).toBe(35);
    const r = await huntLevelRank("old63", 10, { store, staffId: null, rpg, isBanned: async () => false });
    expect(r.rows.map((x) => [x.accountId, x.star])).toEqual([
      ["old70", 85],
      ["old63", 74],
      ["new66", 66],
    ]);
  });

  it("로비 안내 확인(ackTCurve): 안내를 지우고 판 번호 2로 저장, 화면 초월 EXP 막대는 새 곡선 기준", async () => {
    const store = getRpgStore();
    await store.update("ack1", () => ({ state: oldChar(13, 20_000), result: null }));
    const v = await characterAction("ack1", { type: "ackTCurve" });
    expect(v.character).toMatchObject({ tLevel: 24, tExp: 9_405, tc: T_CURVE });
    expect(v.character.tcNotice).toBeUndefined();
    expect(v.endgame?.tExpToNext).toBe(tExpToNext(24));
    expect(await store.get("ack1")).toMatchObject({ tLevel: 24, tc: T_CURVE });
  });

  it("12/6 칭호 기준을 ★65·★82·★95로 올려도 옛 곡선에서 받은 사람은 소급으로 그대로 가진다 (옛 ★60·★75·★90)", () => {
    const tlv = (t: number) => earnedTitleIds({ dexTitleNames: [], champBoards: [], metrics: { tlv: t } }).filter((id) => id.startsWith("t_tlv"));
    expect(tlv(tCurveV1toV2(10, 0).tLevel)).toEqual(["t_tlv60"]);
    expect(tlv(tCurveV1toV2(25, 0).tLevel)).toEqual(["t_tlv60", "t_tlv75"]);
    expect(tlv(tCurveV1toV2(40, 0).tLevel)).toEqual(["t_tlv60", "t_tlv75", "t_tlv90"]);
  });
});
