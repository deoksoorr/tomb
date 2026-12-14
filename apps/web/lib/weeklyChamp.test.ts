import { CHAMP_AURA_OFF, CHAMP_HAT, isRaceAura, PERMANENT_UNTIL } from "@tomb/protocol";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getFishRank } from "./forage/fishRank";
import { setStaff } from "./staff";
import { getStyleStore } from "./store/style";
import { getAccounts, getMegaphone } from "./store";
import { kstDay, kstWeek, loadMe, lookGrant, lookOf, rankValue, weekOfDay, weekTieFrac } from "./store/accounts";
import { champBitsFor, champUntil, getChamp, kstWeekOf, prevWeek, weekEndMs, weekStartMs } from "./store/champ";
import { CHAMP_FIRST_WEEK, CHAMP_POINTS, champLookOf, ensureChampSettled, noteLeaders, raceLookOf, resetChampMemo, resetLeaderMemo, settleChamps } from "./weeklyChamp";
import { verifyGrant } from "@tomb/protocol";

// 주간 랭킹 1위 보상: 한 번만 지급 · 동점은 먼저 달성 · 운영자 제외 · 주 경계(월요일 새벽 5시, 한국 시간) · 연속 1위면 대여가 이어짐 · 다관왕

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});

const g = globalThis as Record<string, unknown>;
beforeEach(async () => {
  // 메모리 저장소를 매번 새로
  for (const k of ["__tombAccounts", "__tombChamp", "__tombFishRank", "__tombMegaphone", "__tombStore"]) delete g[k];
  resetChampMemo();
  resetLeaderMemo();
  await setStaff(null);
});

const WEEK = "20261116"; // 월요일
const NEXT = "20261123";
const at = (week: string, days: number, hours = 12) => weekStartMs(week) + days * 86_400_000 + hours * 3_600_000;
const dayOf = (week: string, days: number) => new Date(weekStartMs(week) + days * 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10).replaceAll("-", "");

async function user(name: string): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  return id;
}
const earn = (id: string, week: string, days: number, amount: number) => getAccounts().earn(id, "hunt", dayOf(week, days), { amount });

describe("주 경계 (월요일 새벽 5시, 한국 시간)", () => {
  it("월요일 새벽 4:59는 그 주, 새벽 5시는 다음 주", () => {
    const mon = weekStartMs(NEXT);
    expect(kstWeekOf(mon - 1)).toBe(WEEK);
    expect(kstWeekOf(mon)).toBe(NEXT);
    expect(kstWeek(mon - 1)).toBe(WEEK);
    expect(kstWeek(mon)).toBe(NEXT);
    expect(prevWeek(NEXT)).toBe(WEEK);
    expect(weekEndMs(WEEK)).toBe(mon);
    expect(weekOfDay(dayOf(WEEK, 6))).toBe(WEEK);
    // 대여: 다음 주 마감(다다음 월요일 새벽 5시) + 여유
    expect(champUntil(WEEK)).toBeGreaterThan(weekEndMs(NEXT));
    expect(champUntil(WEEK) - weekEndMs(NEXT)).toBeLessThanOrEqual(12 * 3_600_000);
  });

  it("마감 전에는 정리하지 않고, 기능을 연 주보다 이른 주도 정리하지 않는다", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 100);
    expect((await settleChamps(WEEK, weekEndMs(WEEK) - 1)).rec).toBeNull();
    expect((await settleChamps("20261026", at(WEEK, 1))).rec).toBeNull();
    expect((await settleChamps(WEEK, weekEndMs(WEEK))).rec?.winners).toHaveLength(1);
  });
});

describe("새벽 5시 경계로 옮긴 뒤 (첫 주 20261109 · 정리 시각 · 한 번만)", () => {
  /** 한국 시각 → ms */
  const kst = (m: number, d: number, h: number, min = 0, sec = 0) => Date.UTC(2026, m - 1, d, h, min, sec) - 9 * 3_600_000;

  it("첫 주(CHAMP_FIRST_WEEK)는 그대로 20261109, 마감은 11/16(월) 새벽 5시", () => {
    expect(CHAMP_FIRST_WEEK).toBe("20261109");
    expect(weekStartMs(CHAMP_FIRST_WEEK)).toBe(kst(11, 9, 5));
    expect(weekEndMs(CHAMP_FIRST_WEEK)).toBe(kst(11, 16, 5));
    // 오늘(11/14 토) 어느 시각이든 이번 주 키는 바뀌지 않는다 → 이미 쌓인 주간 기록이 이어진다
    for (const h of [0, 4, 5, 12, 23]) expect(kstWeek(kst(11, 14, h))).toBe("20261109");
    // 월요일 0~5시는 아직 지난주
    expect(kstWeek(kst(11, 16, 0))).toBe("20261109");
    expect(kstWeek(kst(11, 16, 4, 59, 59))).toBe("20261109");
    expect(kstWeek(kst(11, 16, 5))).toBe("20261116");
    expect(prevWeek(kstWeek(kst(11, 16, 5)))).toBe("20261109");
    // 대여 끝: 다다음 월요일 새벽 5시 + 여유 6시간 = 11/23(월) 11시
    expect(champUntil(CHAMP_FIRST_WEEK)).toBe(kst(11, 23, 11));
  });

  it("월요일 새벽 4:59까지 번 포인트는 지난주 몫, 5시부터는 새 주 몫", async () => {
    const a = await user("alpha");
    const b = await user("bravo");
    await getAccounts().earn(a, "hunt", kstDay(kst(11, 15, 23)), { amount: 100 }); // 일요일 밤
    await getAccounts().earn(b, "hunt", kstDay(kst(11, 16, 4, 59, 59)), { amount: 150 }); // 월요일 새벽 4:59:59 (밤샘)
    await getAccounts().earn(a, "hunt", kstDay(kst(11, 16, 5)), { amount: 500 }); // 월요일 5시 = 새 주
    expect((await getAccounts().pointRank(10, null, "20261109")).rows.map((r) => [r.accountId, r.points])).toEqual([
      [b, 150],
      [a, 100],
    ]);
    expect((await getAccounts().pointRank(10, null, "20261116")).rows.map((r) => [r.accountId, r.points])).toEqual([[a, 500]]);
  });

  it("정리는 월요일 새벽 5시 정각부터 딱 한 번 (4:59에는 하지 않고, 5시 뒤 여러 요청에도 한 번), 그 전 주는 건너뛴다", async () => {
    const a = await user("zulu"); // 1위 기록 캐시(프로세스 안 30초)가 다른 시험의 alpha와 섞이지 않게
    await getAccounts().earn(a, "hunt", "20261110", { amount: 300 });
    await getAccounts().earn(a, "hunt", "20261103", { amount: 300 }); // 기능을 열기 전 주 (정리 안 함)
    const before = (await getAccounts().get(a, "20261116", kst(11, 16, 5))).points;
    // 4:59:59: 지난주(= 20261102, 첫 주 전)만 보고 아무것도 안 한다
    await ensureChampSettled(kst(11, 16, 4, 59, 59));
    expect(await getChamp().get("20261109")).toBeNull();
    expect(await getChamp().get("20261102")).toBeNull();
    expect(await champBitsFor(a, kst(11, 16, 4, 59, 59))).toBe(0);
    expect((await settleChamps("20261109", kst(11, 16, 4, 59, 59))).rec).toBeNull();
    // 5:00: 이번에 처음 정리·지급
    await ensureChampSettled(kst(11, 16, 5));
    expect((await getChamp().get("20261109"))?.winners).toEqual([expect.objectContaining({ board: "points", accountId: a, value: 300 })]);
    expect(await champBitsFor(a, kst(11, 16, 5))).toBe(1);
    // 같은 프로세스 기억을 지우고 다시 불러도(다른 서버·재시작) 두 번 주지 않는다
    resetChampMemo();
    await ensureChampSettled(kst(11, 16, 5, 0, 10));
    const again = await settleChamps("20261109", kst(11, 16, 6));
    expect(again.paidNow).toEqual([]);
    expect(again.paid).toEqual(["points"]);
    const acc = await getAccounts().get(a, "20261116", kst(11, 16, 6));
    expect(acc.points - before).toBe(CHAMP_POINTS);
    expect(acc.stash).toEqual([{ itemId: CHAMP_HAT.points, until: kst(11, 23, 11) }]);
    // 자격은 다음 월요일 새벽 5시까지 (4:59:59까지는 그대로, 5시에 다음 주 1위로 넘어간다)
    expect(await champBitsFor(a, kst(11, 23, 4, 59, 59))).toBe(1);
    expect(await champBitsFor(a, kst(11, 23, 5))).toBe(0);
    // 첫 주 전 주는 끝까지 정리하지 않는다
    expect((await settleChamps("20261102", kst(11, 16, 6))).rec).toBeNull();
  });
});

describe("1위 정리·지급", () => {
  it("한 번만 지급한다 (여러 번·동시에 불러도) — 꾸미기 대여 + 1,000P, 주간 랭킹엔 안 들어간다", async () => {
    const a = await user("alpha");
    const b = await user("bravo");
    await earn(a, WEEK, 0, 300);
    await earn(b, WEEK, 1, 200);
    const now = at(NEXT, 0, 1);
    const before = await getAccounts().get(a, dayOf(NEXT, 0), now);
    const [r1, r2] = await Promise.all([settleChamps(WEEK, now), settleChamps(WEEK, now)]);
    const r3 = await settleChamps(WEEK, now + 1000);
    expect([...r1.paidNow, ...r2.paidNow, ...r3.paidNow]).toEqual(["points"]);
    expect(r3.paid).toEqual(["points"]);
    const after = await getAccounts().get(a, dayOf(NEXT, 0), now);
    expect(after.points - before.points).toBe(CHAMP_POINTS);
    expect(after.stash).toContainEqual({ itemId: CHAMP_HAT.points, until: champUntil(WEEK) });
    // 보상 포인트는 다음 주 주간 랭킹에 넣지 않는다 (1위가 굴러가며 쌓이지 않게)
    expect((await getAccounts().pointRank(10, null, NEXT)).rows).toEqual([]);
    // 지갑에만: 모은 포인트·전체 포인트 랭킹에도 넣지 않는다 (순수하게 모은 포인트로만)
    expect(after.lifetimePoints).toBe(before.lifetimePoints);
    expect((await getAccounts().pointRank(10, a)).mine?.points).toBe(300);
    // 본인 소식 한 줄 + 마을 확성기 줄 한 줄
    const act = await getAccounts().activity(a);
    expect(act.items.filter((i) => i.kind === "champ")).toHaveLength(1);
    const mega = await getMegaphone().recent(20, now);
    expect(mega.filter((m) => m.accountId === "system:champ")).toHaveLength(1);
    expect(mega[0].text).toContain("alpha");
  });

  it("동점이면 먼저 달성한 사람 (포인트·사냥 처치·낚시)", async () => {
    const a = await user("alpha");
    const b = await user("bravo");
    // bravo가 먼저 300에 닿고, alpha는 나중에 300
    await earn(b, WEEK, 0, 300);
    await earn(a, WEEK, 1, 300);
    await getAccounts().recordHunt(a, "easy", { kills: 40, clearMs: null }, WEEK);
    await getAccounts().recordHunt(b, "easy", { kills: 40, clearMs: null }, WEEK);
    await getFishRank().record(a, "f_carp", 610, WEEK);
    await getFishRank().record(b, "f_carp", 610, WEEK);
    const { rec } = await settleChamps(WEEK, at(NEXT, 0));
    expect(Object.fromEntries(rec!.winners.map((w) => [w.board, w.accountId]))).toEqual({ points: b, huntKills: a, fish: a });
  });

  it("Redis 점수의 동점 소수부: 이른 시각이 크고, 화면 값은 정수", () => {
    const t = Date.UTC(2026, 10, 16);
    expect(weekTieFrac(t)).toBeGreaterThan(weekTieFrac(t + 1));
    expect(weekTieFrac(t)).toBeGreaterThan(0);
    expect(weekTieFrac(t)).toBeLessThan(1);
    expect(300 + weekTieFrac(t) - (300 + weekTieFrac(t + 1))).toBeGreaterThan(0); // 1ms 차이도 구분
    expect(rankValue(String(300 + weekTieFrac(t)))).toBe(300);
  });

  it("운영자는 1위가 되지 않는다 (그다음 사람이 1위)", async () => {
    const op = await user("staffer");
    const a = await user("alpha");
    await setStaff(op);
    await earn(op, WEEK, 0, 600);
    await earn(a, WEEK, 0, 100);
    const { rec } = await settleChamps(WEEK, at(NEXT, 0));
    expect(rec!.winners.map((w) => [w.board, w.accountId])).toEqual([["points", a]]);
  });

  it("처음 정한 1위는 바뀌지 않는다 (마감 뒤 기록이 바뀌어도)", async () => {
    const a = await user("alpha");
    const b = await user("bravo");
    await earn(a, WEEK, 0, 300);
    await settleChamps(WEEK, at(NEXT, 0));
    await earn(b, WEEK, 6, 600);
    const r = await settleChamps(WEEK, at(NEXT, 1));
    expect(r.rec!.winners[0].accountId).toBe(a);
  });

  it("다관왕: 포인트는 랭킹 수만큼, 모자는 다관왕 전용 하나, 배지·오라 값은 비트 묶음 하나", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    await getAccounts().recordHunt(a, "easy", { kills: 9, clearMs: null }, WEEK);
    await getFishRank().record(a, "f_carp", 500, WEEK);
    const now = at(NEXT, 0);
    const before = (await getAccounts().get(a, dayOf(NEXT, 0), now)).points;
    const r = await settleChamps(WEEK, now);
    expect(r.paidNow).toEqual(["points", "huntKills", "fish"]);
    const acc = await getAccounts().get(a, dayOf(NEXT, 0), now);
    expect(acc.points - before).toBe(CHAMP_POINTS * 3);
    // 랭킹 모자 셋이 아니라 삼관왕 대관 하나
    expect(acc.stash.map((s) => s.itemId)).toEqual(["champ_triple"]);
    expect(await champBitsFor(a, now)).toBe(7);
    // 알림은 사람마다 한 줄로 합친다
    expect((await getAccounts().activity(a)).items.filter((i) => i.kind === "champ")).toEqual([expect.objectContaining({ targetName: "3관왕(포인트왕·사냥왕·낚시왕)" })]);
  });

  it("연속 1위면 대여가 이어지고, 입고 있으면 입은 채로 늘어난다", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    const now1 = at(NEXT, 0);
    await settleChamps(WEEK, now1);
    // 받은 왕관을 입는다
    expect(await getAccounts().wear(a, CHAMP_HAT.points, "head", now1)).toBe(true);
    await earn(a, NEXT, 2, 300);
    const AFTER = "20261130";
    const now2 = at(AFTER, 0, 0) + 60_000;
    await settleChamps(NEXT, now2);
    const acc = await getAccounts().get(a, dayOf(AFTER, 0), now2);
    expect(acc.equipped).toContainEqual({ itemId: CHAMP_HAT.points, until: champUntil(NEXT) });
    expect(acc.stash.find((s) => s.itemId === CHAMP_HAT.points)).toBeUndefined();
  });

  it("이번 주 단일 1위 → 다음 주 2관왕: 전용 모자는 하나만 — 이전 모자는 거두고 쌍둥이 왕관을 준다 (입고 있었으면 그 자리에 갈아입힌다)", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    const now1 = at(NEXT, 0);
    await settleChamps(WEEK, now1);
    // 받은 금화 왕관을 입고 있다
    expect(await getAccounts().wear(a, CHAMP_HAT.points, "head", now1)).toBe(true);
    await earn(a, NEXT, 1, 300);
    await getFishRank().record(a, "f_carp", 610, NEXT);
    const AFTER = "20261130";
    const now = at(AFTER, 0, 1);
    const r = await settleChamps(NEXT, now);
    expect(r.paidNow).toEqual(["points", "fish"]);
    const acc = await getAccounts().get(a, dayOf(AFTER, 0), now);
    expect(acc.equipped).toContainEqual({ itemId: "champ_duo_pf", until: champUntil(NEXT) });
    const all = [...acc.equipped, ...acc.stash].map((x) => x.itemId).filter((x) => x.startsWith("champ_"));
    expect(all).toEqual(["champ_duo_pf"]);
  });

  it("입지 않은 이전 전용 모자도 가방·벗어 둔 꾸미기에서 거둔다", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    await settleChamps(WEEK, at(NEXT, 0));
    await getAccounts().recordHunt(a, "easy", { kills: 5, clearMs: null }, NEXT);
    const now = at("20261130", 0, 1);
    await settleChamps(NEXT, now);
    const acc = await getAccounts().get(a, dayOf("20261130", 0), now);
    expect(acc.stash.map((x) => x.itemId)).toEqual([CHAMP_HAT.huntKills]);
    // 12/5 레이스 오라는 같은 레이스 오라끼리 갈아 끼운다 (지난주 포인트왕 오라 → 사냥왕 오라)
    expect(acc.equipped.map((x) => x.itemId)).toEqual(["race_kills"]);
  });

  it("자격은 지난주 1위에만: 다음 주가 되면 저절로 끝난다. 12/5 오라 끔은 1위 값에 더 붙지 않는다 (레이스 오라는 아이템)", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    await settleChamps(WEEK, at(NEXT, 0));
    expect(await champBitsFor(a, at(NEXT, 3))).toBe(1);
    await getChamp().setAuraOff(a, true);
    expect(await champBitsFor(a, at(NEXT, 3) + 60_000)).toBe(1);
    // 그다음 주(NEXT 마감 뒤)는 NEXT의 1위 기록을 본다 → 1위 아님
    expect(await champBitsFor(a, at("20261130", 1))).toBe(0);
    const me = await loadMe(getAccounts(), a, at("20261130", 1));
    expect(me.champ).toBeUndefined();
  });

  it("내 정보·착용 증서에 1위 값이 실린다 (0 = 아님)", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    const now = at(NEXT, 0);
    await settleChamps(WEEK, now);
    const me = await loadMe(getAccounts(), a, now + 31_000);
    expect(me.champ).toBe(1);
    const grant = await verifyGrant("s", await lookGrant("s", a, [], now, me), Math.floor(now / 1000));
    expect(grant).toMatchObject({ kind: "look", champ: 1 });
    const none = await verifyGrant("s", await lookGrant("s", a, [], now, {}), Math.floor(now / 1000));
    expect(none).toMatchObject({ champ: 0 });
  });

  it("ensureChampSettled는 지난주를 한 번 정리하고 기억한다", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    const spy = vi.spyOn(getChamp(), "get");
    await ensureChampSettled(at(NEXT, 0));
    const n = spy.mock.calls.length;
    await ensureChampSettled(at(NEXT, 1));
    expect(spy.mock.calls.length).toBe(n);
    expect((await getChamp().get(WEEK))?.winners[0].accountId).toBe(a);
  });
});

describe("12/5 레이스 1위 오라 (레이스 오라 칸 아이템 대여)", () => {
  const auras = async (id: string, t: number) => {
    const x = await getAccounts().get(id, kstDay(t), t);
    return {
      worn: x.equipped.filter((e) => isRaceAura(e.itemId)).map((e) => e.itemId),
      kept: x.stash.filter((e) => isRaceAura(e.itemId)).map((e) => e.itemId),
      until: (item: string) => [...x.equipped, ...x.stash].find((e) => e.itemId === item)?.until,
    };
  };

  it("1위면 그 랭킹 오라를 모자와 같은 기간 빌려 주고, 레이스 오라 칸이 비어 있으면 바로 낀다", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    const now = at(NEXT, 0);
    await settleChamps(WEEK, now);
    const r = await auras(a, now);
    expect(r.worn).toEqual(["race_points"]);
    expect(r.until("race_points")).toBe(champUntil(WEEK));
    // 착용 증서에 실려 다른 사람 화면에도 (일반 오라 칸과 따로)
    const me = await loadMe(getAccounts(), a, now);
    const grant = await verifyGrant("s", await lookGrant("s", a, me.equipped.map((e) => e.itemId), now, me), Math.floor(now / 1000));
    expect(grant).toMatchObject({ kind: "look", look: expect.arrayContaining(["race_points"]) });
  });

  it("다관왕은 랭킹 오라 대신 다관왕 오라 하나 (2관왕·3관왕)", async () => {
    const a = await user("alpha");
    const b = await user("bravo");
    await earn(a, WEEK, 0, 300);
    await getFishRank().record(a, "f_carp", 500, WEEK);
    await getAccounts().recordHunt(b, "easy", { kills: 9, clearMs: null }, WEEK);
    const now = at(NEXT, 0);
    await settleChamps(WEEK, now);
    expect(await auras(a, now)).toMatchObject({ worn: ["race_duo"], kept: [] });
    expect(await auras(b, now)).toMatchObject({ worn: ["race_kills"], kept: [] });
  });

  it("다른 레이스 오라를 끼고 있으면 새 오라는 벗어 둔 채로 (골라 낀다), 벗어 둔 뒤 정리를 다시 해도 다시 끼우지 않는다", async () => {
    const a = await user("alpha");
    await earn(a, WEEK, 0, 300);
    const now = at(NEXT, 0);
    // 회장님 독대 오라를 이미 끼고 있다
    await getAccounts().walletGrant(a, 0, "earn:chair", now - 1000, [{ itemId: "chair_aura_gold", slot: "raceAura", until: now + 86_400_000 }]);
    expect(await getAccounts().wear(a, "chair_aura_gold", "raceAura", now - 500)).toBe(true);
    await settleChamps(WEEK, now);
    expect(await auras(a, now)).toMatchObject({ worn: ["chair_aura_gold"], kept: ["race_points"] });
    // 바꿔 끼기
    expect(await getAccounts().wear(a, "race_points", "raceAura", now + 1)).toBe(true);
    expect(await auras(a, now + 2)).toMatchObject({ worn: ["race_points"], kept: ["chair_aura_gold"] });
    // 벗고 나서 백필·정리를 다시 불러도 다시 끼우지 않는다
    await getAccounts().unequip(a, "raceAura", now + 3);
    const { backfillChampAuras } = await import("./weeklyChamp");
    await backfillChampAuras(now + 4);
    expect((await auras(a, now + 5)).worn).toEqual([]);
    // 대여가 끝나면 칸이 빈다
    expect(await auras(a, champUntil(WEEK) + 1)).toMatchObject({ worn: [], kept: [] });
  });

  it("백필: 지금 지난주 1위에게 남은 기간만큼 (예전엔 자격으로만 그렸다) — 칸이 비어 있으면 낀다, 여러 번 불러도 하나", async () => {
    const { backfillChampAuras } = await import("./weeklyChamp");
    const a = await user("alpha");
    const b = await user("bravo");
    await earn(a, WEEK, 0, 300);
    await getAccounts().recordHunt(a, "easy", { kills: 9, clearMs: null }, WEEK);
    await getFishRank().record(b, "f_carp", 500, WEEK);
    const now = at(NEXT, 2);
    await settleChamps(WEEK, at(NEXT, 0));
    // 배포 전에 정리된 주라 오라 아이템이 없던 상태를 흉내 낸다
    await getAccounts().revokeChamp(a, ["race_duo"]);
    await getAccounts().revokeChamp(b, ["race_fish"]);
    const r = await backfillChampAuras(now);
    expect(r.week).toBe(WEEK);
    expect(r.granted.map((x) => x.aura).sort()).toEqual(["race_duo", "race_fish"]);
    await backfillChampAuras(now + 1000);
    expect(await auras(a, now + 2000)).toMatchObject({ worn: ["race_duo"], kept: [] });
    expect((await auras(b, now + 2000)).until("race_fish")).toBe(champUntil(WEEK));
  });
});

describe("레이스 1위 바뀜 공지", () => {
  it("처음 본 1위는 알리지 않고, 바뀌면 알리되 같은 랭킹은 간격 안에 한 번까지", async () => {
    const lead = (accountId: string, name: string) => [{ board: "fish" as const, accountId, name }];
    const notices = async () => (await getMegaphone().recent(50)).filter((m) => m.accountId === "system:champ").map((m) => m.text);
    await noteLeaders(WEEK, lead("a", "alpha"));
    expect(await notices()).toEqual([]);
    await noteLeaders(WEEK, lead("b", "bravo"));
    expect(await notices()).toEqual(["bravo님이 이번 주 낚시 1위로 올라섰어요!"]);
    await noteLeaders(WEEK, lead("a", "alpha"));
    expect(await notices()).toHaveLength(1);
    // 다른 랭킹은 따로 센다
    await noteLeaders(WEEK, [{ board: "points", accountId: "a", name: "alpha" }]);
    await noteLeaders(WEEK, [{ board: "points", accountId: "c", name: "charlie" }]);
    expect(await notices()).toHaveLength(2);
  });
});

describe("테스트 서버 운영자 시험 1위", () => {
  it("실제 지급과 같은 경로로 주되, 주간 1위 기록·랭킹·명예의 전당은 건드리지 않고 몇 시간 뒤 저절로 끝난다", async () => {
    const { grantChampTest, champMine, CHAMP_TEST_MS, CHAMP_TEST_HAT_MS } = await import("./weeklyChamp");
    const op = await user("staffer");
    await setStaff(op);
    const now = at(NEXT, 1);
    const before = (await getAccounts().get(op, dayOf(NEXT, 1), now)).stash.length;
    await grantChampTest(op, ["points", "fish"], now);
    // 자격·배지·전용 오라 (2관왕) + 알림
    expect(await champBitsFor(op, now + 1000)).toBe(5);
    const mine = await champMine(op, now + 1000);
    expect(mine.unseen).toMatchObject({ boards: ["points", "fish"], test: true });
    expect(mine.unseen?.week).toMatch(/^test:\d+$/);
    // 여러 개면 다관왕 모자 하나, 실제 지급과 같은 한 주(+ 여유) 대여로
    const acc = await getAccounts().get(op, dayOf(NEXT, 1), now);
    expect(acc.stash.length - before).toBe(1);
    expect(acc.stash).toContainEqual({ itemId: "champ_duo_pf", until: now + CHAMP_TEST_HAT_MS });
    // 진짜 주간 기록·명예의 전당은 그대로 (11/16 실제 정리를 막지 않는다)
    expect(await getChamp().get(WEEK)).toBeNull();
    expect(await getChamp().get(NEXT)).toBeNull();
    expect(await getChamp().hall(10)).toEqual([]);
    // 봤으면 다시 안 뜬다
    await getChamp().setSeen(op, mine.unseen!.week);
    expect((await champMine(op, now + 2000)).unseen).toBeNull();
    // 몇 시간 뒤 저절로 끝
    expect(await champBitsFor(op, now + CHAMP_TEST_MS + 1)).toBe(0);
    // 해제
    await grantChampTest(op, ["huntKills"], now + 5000);
    expect(await champBitsFor(op, now + 6000)).toBe(2);
    // 단일 → 다관왕을 다시 주면 이전 시험 모자는 거두고 하나만 남는다
    const hats = async (t: number) => {
      const x = await getAccounts().get(op, dayOf(NEXT, 1), t);
      return [...x.equipped, ...x.stash].map((e) => e.itemId).filter((e) => e.startsWith("champ_"));
    };
    expect(await hats(now + 5500)).toEqual([CHAMP_HAT.huntKills]);
    await grantChampTest(op, ["points", "huntKills", "fish"], now + 6000);
    expect(await hats(now + 6500)).toEqual(["champ_triple"]);
    // 해제하면 시험 모자도 거둔다
    await grantChampTest(op, [], now + 7000);
    expect(await champBitsFor(op, now + 8000)).toBe(0);
    expect(await hats(now + 8000)).toEqual([]);
  });

  it("운영 서버(VERCEL_ENV=production)에서는 시험 지급도, 시험 자격 읽기도 막힌다", async () => {
    const { grantChampTest } = await import("./weeklyChamp");
    const op = await user("staffer");
    await setStaff(op);
    const now = at(NEXT, 1);
    await grantChampTest(op, ["points"], now);
    vi.stubEnv("VERCEL_ENV", "production");
    try {
      await expect(grantChampTest(op, ["fish"], now)).rejects.toThrow();
      expect(await champBitsFor(op, now + 1000)).toBe(0);
    } finally {
      vi.stubEnv("VERCEL_ENV", "");
    }
  });
});

describe("31번 운영자 오라 끔 값", () => {
  it("1위가 아닌 운영자가 운영자 오라를 끄면 CHAMP_AURA_OFF만, 일반 계정은 0", async () => {
    const { champWireFor } = await import("./store/champ");
    const op = await user("staffer");
    const a = await user("alpha");
    await setStaff(op);
    const now = at(NEXT, 1);
    expect(await champWireFor(op, true, now)).toBe(0);
    await getChamp().setAuraOff(op, true);
    expect(await champWireFor(op, true, now)).toBe(CHAMP_AURA_OFF);
    await getChamp().setAuraOff(a, true);
    expect(await champWireFor(a, false, now)).toBe(0);
    // 내 정보에도 같은 값
    expect((await loadMe(getAccounts(), op, now)).champ).toBe(CHAMP_AURA_OFF);
  });
});

describe("12/14 레이스 사진엔 펫을 빼고 사람만", () => {
  it("데리고 다니는 펫·타는 펫은 빼고 나머지 꾸미기는 그대로", () => {
    expect(raceLookOf(["hat_straw", "pet_cat", "aura_fog"])).toEqual(["hat_straw", "aura_fog"]);
    expect(raceLookOf(["pet_hound", "neck_scarf"])).toEqual(["neck_scarf"]);
    expect(raceLookOf([])).toEqual([]);
  });

  it("타는 펫을 입은 계정도 시상대 모습엔 펫이 없다", async () => {
    const a = await user("petrider");
    const now = Date.now();
    expect(await getStyleStore(getAccounts()).buyPermanent(a, "pet_hound", "pet", 0, PERMANENT_UNTIL, "test", now)).toBe("ok");
    expect(await getAccounts().wear(a, "pet_hound", "pet", now)).toBe(true);
    expect(lookOf(await getAccounts().get(a, kstDay(now), now))).toContain("pet_hound");
    expect((await champLookOf(a, now)).look).not.toContain("pet_hound");
  });
});
