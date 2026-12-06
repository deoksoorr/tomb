import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DEEP_RACE_REWARD } from "@tomb/protocol";
import { weekEndMs, weekStartMs } from "../gameDay";
import { getRpgStore } from "../rpg/store";
import { setStaff } from "../staff";
import { getAccounts, getMegaphone } from "../store";
import { kstDay } from "../store/accounts";
import { champUntil } from "../store/champ";
import { titleDef } from "../titles";
import { getDeepRace, recordDeepDepth, recordTrenchDamage } from "./race";
import { deepRaceRank, deepRaceHall, deepUnrank, myDeepRanks, resetDeepRankCache } from "./raceRank";
import { DEEP_RACE_PRIZES, DEEP_TITLE_IDS, deepDepthTitleName, deepPayouts, deepSets } from "./raceRewards";
import { deepHolders, resetDeepSettleMemo, settleDeep } from "./raceSettle";

// 12/5 심해 레이스 주간 정리 (메모리 저장소): 1~3위 포인트·진주·인장 · 1위 머리·오라·칭호 대여 · 2관왕 한 벌 · 운영자 제외 · 한 번만 · 순위 빼기

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});

const g = globalThis as Record<string, unknown>;
beforeEach(async () => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombMegaphone", "__tombStore", "__tombDeepRace", "__tombDeepSettle"]) delete g[k];
  resetDeepSettleMemo();
  resetDeepRankCache();
  await setStaff(null);
});

const W1 = "20261130";
const W2 = "20261207";
const at = (week: string, days: number, hours = 12) => weekStartMs(week) + days * 86_400_000 + hours * 3_600_000;

async function player(name: string): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  await getRpgStore().update(id, (s) => ({ state: { ...s, level: 50 }, result: null }));
  return id;
}
const wallet = async (id: string, now: number) => {
  const a = await getAccounts().get(id, kstDay(now), now);
  return { points: a.points, lifetime: a.lifetimePoints, look: [...a.equipped, ...a.stash], worn: a.equipped.map((e) => e.itemId) };
};
const deep = async (id: string) => (await getRpgStore().get(id)).dp ?? { pr: 0, sl: 0 };

describe("보상 표 (기획서 숫자)", () => {
  it("1~3위 1,000/600/300P · 진주 120/80/50 · 인장 2/1/1, 4위부터 없음, 두 레이스는 더한다", () => {
    expect(DEEP_RACE_PRIZES.map((p) => [p.points, p.pearls, p.seals])).toEqual([
      [1000, 120, 2],
      [600, 80, 1],
      [300, 50, 1],
    ]);
    const pay = deepPayouts({ dive: ["a", "b", "c", "d"], trench: ["b", "e", "a"] });
    const by = Object.fromEntries(pay.map((p) => [p.accountId, [p.points, p.pearls, p.seals]]));
    expect(by).toEqual({ a: [1300, 170, 3], b: [1600, 200, 3], c: [300, 50, 1], e: [600, 80, 1] });
    expect(by.d).toBeUndefined();
    // 한 주 최대 3,800P (두 레이스 1~3위 합)
    expect(pay.reduce((s, p) => s + p.points, 0)).toBe(3800);
  });

  it("2관왕이면 2관왕 한 벌만, 아니면 레이스마다 한 벌", () => {
    expect(deepSets({ dive: [{ accountId: "a" }], trench: [{ accountId: "a" }] }).map((s) => [s.key, s.ids.hat])).toEqual([["duo", "dp_duo_crown"]]);
    expect(deepSets({ dive: [{ accountId: "a" }], trench: [{ accountId: "b" }] }).map((s) => [s.key, s.accountId, s.ids.aura])).toEqual([
      ["dive", "a", "dp_aura_glow"],
      ["trench", "b", "dp_aura_ink"],
    ]);
    expect(deepSets({ dive: [], trench: [{ accountId: "b" }] }).map((s) => s.key)).toEqual(["trench"]);
  });

  it("칭호 이름: 깊이 1위는 그 주 기록 「지난주 심해 1,240m」, 결재권자 「결재 반려 담당」, 2관왕 「심해의 전결권자」 (모두 희귀 휘장)", () => {
    expect(deepDepthTitleName(1240)).toBe("지난주 심해 1,240m");
    expect(deepDepthTitleName(null)).toBe("지난주 심해 ○○m");
    expect(titleDef("t_deepBoss")).toMatchObject({ name: "결재 반려 담당", grade: "gold", timed: true, group: "champ" });
    expect(titleDef("t_deepDuo")).toMatchObject({ name: "심해의 전결권자", grade: "legend" });
    expect(DEEP_TITLE_IDS).toEqual(["t_deepDepth", "t_deepBoss", "t_deepDuo"]);
  });
});

describe("주간 정리", () => {
  it("1~3위 포인트(지갑 전용)·진주·인장 · 1위 머리·오라 한 주 대여 · 칭호 주인 · 운영자 제외 · 한 번만", async ({ onTestFinished }) => {
    const settleAt = weekEndMs(W1) + 3_600_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(settleAt);
    onTestFinished(() => clock.mockRestore());
    const [a, b, c, d, e, staff] = await Promise.all(["alice", "bob", "carol", "dave", "erin", "boss"].map(player));
    await setStaff(staff);
    // 깊이: a 1,240 > b 1,105 > c 980 > d 512 (운영자 2,000은 안 들어간다) · 피해량: b > e > a > d
    await recordDeepDepth(a, 1240, W1, at(W1, 1));
    await recordDeepDepth(a, 800, W1, at(W1, 2)); // 더 낮은 판은 그대로
    await recordDeepDepth(b, 1105, W1, at(W1, 1));
    await recordDeepDepth(c, 980, W1, at(W1, 2));
    await recordDeepDepth(d, 512, W1, at(W1, 3));
    expect((await recordDeepDepth(staff, 2000, W1, at(W1, 3)))?.rank).toBeNull();
    await recordTrenchDamage(b, 18_402_115, W1, at(W1, 1));
    await recordTrenchDamage(e, 15_880_240, W1, at(W1, 2));
    await recordTrenchDamage(a, 11_902_006, W1, at(W1, 2));
    await recordTrenchDamage(d, 3_120_400, W1, at(W1, 4));
    // 운영자가 저장소에 들어 있어도(옛 기록·로컬 도우미) 순위에서 빠진다
    await getDeepRace().put("trench", W1, staff, 99_999_999, at(W1, 4));

    // 이번 주 순위판 (레이스 창): 시상대 1~3위 · 내 줄 · 운영자 표시
    const view = await deepRaceRank(d, at(W1, 5));
    expect(view.boards.dive.rows.map((r) => r.name)).toEqual(["alice", "bob", "carol"]);
    expect(view.boards.dive.mine).toEqual({ rank: 4, score: 512 });
    expect(view.boards.trench.rows[0]).toMatchObject({ name: "bob", score: 18_402_115 });
    expect((await deepRaceRank(staff, at(W1, 5))).staff).toBe(true);
    expect((await myDeepRanks(a, at(W1, 5))).trench).toEqual({ rank: 3, score: 11_902_006 });

    const ids = [a, b, c, d, e];
    const before = await Promise.all(ids.map((id) => wallet(id, settleAt)));
    expect((await settleDeep(W1, weekEndMs(W1) - 1)).rec).toBeNull();
    const rec = (await settleDeep(W1, settleAt)).rec!;
    expect(rec.ranks.dive.map((w) => w.accountId)).toEqual([a, b, c]);
    expect(rec.ranks.trench.map((w) => w.accountId)).toEqual([b, e, a]);

    const after = await Promise.all(ids.map((id) => wallet(id, settleAt)));
    // a: 깊이 1위 1,000 + 피해 3위 300 · b: 깊이 2위 600 + 피해 1위 1,000 · c 300 · d 0 · e 600
    expect(after.map((w, i) => w.points - before[i].points)).toEqual([1300, 1600, 300, 0, 600]);
    expect(after.map((w) => w.lifetime)).toEqual(before.map((w) => w.lifetime));
    expect(await Promise.all(ids.map(async (id) => [(await deep(id)).pr, (await deep(id)).sl]))).toEqual([
      [170, 3],
      [200, 3],
      [50, 1],
      [0, 0],
      [80, 1],
    ]);
    // 1위 대여: 머리 + 레이스 오라 (다음 정리 + 여유까지), 오라 칸이 비어 있으면 바로 낀다
    const until = champUntil(W1);
    expect(after[0].look).toEqual(expect.arrayContaining([{ itemId: DEEP_RACE_REWARD.depth.hat, until }, { itemId: DEEP_RACE_REWARD.depth.aura, until }]));
    expect(after[0].worn).toContain(DEEP_RACE_REWARD.depth.aura);
    expect(after[1].look).toEqual(expect.arrayContaining([{ itemId: DEEP_RACE_REWARD.boss.hat, until }, { itemId: DEEP_RACE_REWARD.boss.aura, until }]));
    expect(after[2].look.some((x) => x.itemId.startsWith("dp_"))).toBe(false);
    // 칭호 주인 (이번 주 동안) + 깊이 칭호 이름에 그 주 기록
    const holders = await deepHolders(settleAt);
    expect(holders.get("t_deepDepth")).toBe(a);
    expect(holders.get("t_deepBoss")).toBe(b);
    expect(titleDef("t_deepDepth")?.name).toBe("지난주 심해 1,240m");
    // 마을 공지 (레이스마다 한 줄)
    const notes = (await getMegaphone().recent(20, settleAt)).filter((m) => m.text.includes("지난주") && (m.text.includes("심해 깊이") || m.text.includes("결재권자")));
    expect(notes).toHaveLength(2);
    expect(notes.some((m) => m.text.includes("「지난주 심해 1,240m」"))).toBe(true);
    // 명예의 전당
    const hall = await deepRaceHall(settleAt + 1);
    expect(hall.rows.map((r) => [r.key, r.name])).toEqual([
      ["dive", "alice"],
      ["trench", "bob"],
    ]);
    expect(hall.lastDepth).toBe(1240);

    // 한 번만: 다시 정리해도 그대로
    resetDeepSettleMemo();
    await settleDeep(W1, settleAt + 2000);
    expect(await Promise.all(ids.map(async (id) => (await wallet(id, settleAt)).points))).toEqual(after.map((w) => w.points));
    expect((await deep(a)).pr).toBe(170);
  });

  it("2관왕: 두 벌 대신 2관왕 머리·오라·칭호 하나, 포인트·진주·인장은 레이스마다 · 다음 주 1위가 바뀌면 같은 레이스 오라만 바뀐다", async ({ onTestFinished }) => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(weekEndMs(W1) + 1000);
    onTestFinished(() => clock.mockRestore());
    const [a, b] = await Promise.all(["duoA", "duoB"].map(player));
    await recordDeepDepth(a, 900, W1, at(W1, 1));
    await recordDeepDepth(b, 700, W1, at(W1, 1));
    await recordTrenchDamage(a, 5_000_000, W1, at(W1, 1));
    const before = await wallet(a, weekEndMs(W1));
    await settleDeep(W1, weekEndMs(W1) + 1000);
    const w = await wallet(a, weekEndMs(W1) + 1000);
    expect(w.points - before.points).toBe(2000);
    expect(await deep(a)).toMatchObject({ pr: 240, sl: 4 });
    expect(w.look.map((x) => x.itemId).filter((x) => x.startsWith("dp_")).sort()).toEqual(["dp_aura_duo", "dp_duo_crown"]);
    const holders = await deepHolders(weekEndMs(W1) + 1000);
    expect([...holders]).toEqual([["t_deepDuo", a]]);
    const duoNotes = (await getMegaphone().recent(20, weekEndMs(W1) + 1000)).filter((m) => m.text.includes("2관왕"));
    expect(duoNotes).toHaveLength(1);

    // 다음 주: a는 피해량만 1위 → 2관왕 머리는 거두고 도장 모자, 오라도 반려 도장 잉크 오라로 (같은 레이스 오라만 바뀐다)
    clock.mockReturnValue(weekEndMs(W2) + 1000);
    await getAccounts().wear(a, "dp_duo_crown", "head", weekEndMs(W1) + 2000);
    await recordDeepDepth(b, 1000, W2, at(W2, 1));
    await recordTrenchDamage(a, 4_000_000, W2, at(W2, 1));
    await settleDeep(W2, weekEndMs(W2) + 1000);
    const w2 = await wallet(a, weekEndMs(W2) + 1000);
    const dp = w2.look.map((x) => x.itemId).filter((x) => x.startsWith("dp_")).sort();
    expect(dp).toEqual(["dp_aura_ink", "dp_stamp_hat"]);
    // 입고 있던 2관왕 머리 칸은 새 머리로 갈아입힌다
    expect(w2.worn).toContain("dp_stamp_hat");
    expect(w2.look.find((x) => x.itemId === "dp_stamp_hat")?.until).toBe(champUntil(W2));
  });

  it("관리자 순위 빼기: 이번 주 두 레이스에서 지운다", async () => {
    const now = at(W1, 2);
    const a = await player("unrank");
    await recordDeepDepth(a, 300, W1, now);
    await recordTrenchDamage(a, 1000, W1, now);
    expect(await deepUnrank(a, now)).toEqual({ dive: true, trench: true });
    expect(await myDeepRanks(a, now)).toEqual({ dive: null, trench: null });
    expect(await deepUnrank(a, now)).toEqual({ dive: false, trench: false });
  });
});
