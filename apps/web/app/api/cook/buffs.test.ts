import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FN_VALUE, FOOD_STACK_MAX } from "@/lib/cooking/catalog";
import { foodMoveMul, presenceBonusOf, type ActiveBuff } from "@/lib/cooking/rules";
import { cookStore } from "@/lib/cooking/service";
import { addFoodWindow, AUTO_CATCH_CHANCE, AUTO_FISH_EVERY_MS, autoChanceAt, autoHitInMs, newAutoSession, parseAutoSession, type AutoSession } from "@/lib/forage/auto";
import { settleAuto } from "@/lib/forage/autoSettle";
import { hash01 } from "@/lib/forage/rules";
import { getForageStore } from "@/lib/forage/store";
import { foodCdMul, foodDealMul, foodPotionMul, okRunFood, runFoodOf, withFood } from "@/lib/rpg/foodRun";
import { derive, baseStats } from "@/lib/rpg/formulas";
import { huntPlan } from "@/lib/rpg/plan";
import type { RunFinishResponse, RunStartResponse } from "@/lib/rpg/types";
import { PRESENCE_MIN_GAP_MS } from "@/lib/store/types";
import type { PresenceResponse } from "@/lib/types";
import * as auto from "../forage/auto/route";
import * as presence from "../me/presence/route";
import * as finish from "../rpg/run/finish/route";
import * as start from "../rpg/run/start/route";
import * as session from "../session/route";
import * as eatRoute from "./eat/route";

// 12/1 요리 기능 버프가 닿는 곳 (1차 55개 요리에 쓰이는 것): 걸려 있을 때와 끝났을 때를 같이 본다.

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => vi.restoreAllMocks());

type Visitor = { cookie: string; ip: string; id: string };
let seq = 0;
function call(path: string, v?: Visitor, body?: unknown) {
  const headers: Record<string, string> = {};
  if (v) Object.assign(headers, { cookie: v.cookie, "x-forwarded-for": v.ip });
  if (body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`http://localhost${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
}
async function newVisitor(): Promise<Visitor> {
  const res = await session.POST(call("/api/session", undefined, {}));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  return { cookie, ip: `10.32.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
const body = async <T>(res: Response) => (await res.json()) as T;
const realNow = Date.now.bind(Date);

/** 버프를 바로 걸어 둔다 (끝나는 시각 until — 지난 시각이면 끝난 버프) */
async function setBuffs(v: Visitor, ids: string[], until: number) {
  const now = realNow();
  await cookStore().restoreFood(v.id, { r_chubfry: 1 }, FOOD_STACK_MAX);
  const list: ActiveBuff[] = ids.map((id) => ({ id, at: now, until }));
  expect(await cookStore().eat(v.id, "r_chubfry", await cookStore().buffs(v.id), JSON.stringify(list), 3600, false)).toBe("ok");
}

describe("자동 확률 +10%p (자동 낚시·채집·좌대 — 시도 시각에 버프가 있었는지로)", () => {
  const every = AUTO_FISH_EVERY_MS;
  const sessionOf = (seed: number, t0: number, n: number, fa?: [number, number][]): AutoSession => ({
    ...newAutoSession(seed, "f_1172_932", "lake", null, t0),
    segs: [[t0, t0 + n * every]],
    beat: t0 + n * every,
    ...(fa ? { fa } : {}),
  });
  const hits = (seed: number, ks: number[], chance: number) => ks.filter((k) => hash01(`auto|${seed}|${k}|hit`) < chance).length;

  it("버프 구간 안 시도는 0.45, 밖은 0.35 — 정산 결과(놓친 수)가 정확히 그만큼", async () => {
    const store = getForageStore();
    const seed = 424242;
    const n = 60;
    const t0 = realNow() - 2 * n * every;
    const ks = Array.from({ length: n }, (_, i) => i + 1);
    const half = t0 + 30 * every + 1;
    const settle = async (fa?: [number, number][]) => {
      const acct = `t-autofood-${seed}-${fa ? "on" : "off"}-${realNow()}`;
      expect(await store.autoSwap(acct, null, JSON.stringify(sessionOf(seed, t0, n, fa)))).toBe(true);
      return settleAuto(store, acct, t0 + n * every, true);
    };
    const off = await settle();
    expect(off.missed).toBe(n - hits(seed, ks, AUTO_CATCH_CHANCE));
    const on = await settle([[t0, half]]);
    const expectHits = hits(seed, ks.slice(0, 30), AUTO_CATCH_CHANCE + FN_VALUE.auto) + hits(seed, ks.slice(30), AUTO_CATCH_CHANCE);
    expect(on.missed).toBe(n - expectHits);
    expect(on.missed).toBeLessThan(off.missed);
  });

  it("구간 합치기 · 시각별 확률 · 다음 걸리는 찌 예측도 같은 확률로", () => {
    const s = newAutoSession(1, "x", "lake", null, 0);
    const a = addFoodWindow(s, 100, 200);
    expect(addFoodWindow(a, 150, 300).fa).toEqual([[100, 300]]);
    expect(addFoodWindow(a, 400, 500).fa).toEqual([[100, 200], [400, 500]]);
    expect(addFoodWindow(a, 120, 180)).toBe(a);
    expect(autoChanceAt(a, 150)).toBeCloseTo(0.45);
    expect(autoChanceAt(a, 200)).toBeCloseTo(0.35);
    // 예측: 끝없는 버프 구간이면 0.45로 찾는다 → 보통보다 늦지 않다
    const plain = { ...s, segs: [[0, 10] as [number, number]], beat: 10 };
    const fed = addFoodWindow(plain, 0, 1e15);
    expect(autoHitInMs(fed)!).toBeLessThanOrEqual(autoHitInMs(plain)!);
  });

  it("켤 때 걸려 있던 버프는 세션에 적히고, 켜 둔 동안 먹은 버프도 더해진다 · 끝난 버프는 적히지 않는다", async () => {
    const v = await newVisitor();
    await setBuffs(v, ["fn.auto"], realNow() + 30 * 60_000);
    expect((await auto.POST(call("/api/forage/auto", v, { action: "start", spot: "f_1172_932" }))).status).toBe(200);
    const s1 = parseAutoSession(await getForageStore().autoGet(v.id))!;
    expect(s1.fa).toHaveLength(1);
    expect(s1.fa![0][1]).toBeGreaterThan(realNow() + 29 * 60_000);

    const w = await newVisitor();
    await setBuffs(w, ["fn.auto"], realNow() - 1);
    expect((await auto.POST(call("/api/forage/auto", w, { action: "start", spot: "f_1172_932" }))).status).toBe(200);
    expect(parseAutoSession(await getForageStore().autoGet(w.id))!.fa).toBeUndefined();
    // 켜 둔 동안 함초 주먹밥을 먹으면 세션에 구간이 생긴다
    await cookStore().restoreFood(w.id, { r_hamchoball: 1 }, FOOD_STACK_MAX);
    expect((await eatRoute.POST(call("/api/cook/eat", w, { food: "r_hamchoball" }))).status).toBe(200);
    const s2 = parseAutoSession(await getForageStore().autoGet(w.id))!;
    expect(s2.fa).toHaveLength(1);
    expect(s2.fa![0][1] - s2.fa![0][0]).toBeGreaterThanOrEqual(30 * 60_000 - 5);
  });
});

describe("사냥: 공격력·HP·경험치·치명·물약·스킬 쿨타임 (판 시작 때 티켓에)", () => {
  it("판 버프 표: 사냥에 닿는 것만, 야근 빌딩 층 시간은 야근 빌딩 판만, 티켓 값은 버프 값과 같아야", () => {
    const fn = { huntAtk: 0.1, huntHp: 0.1, huntExp: 0.1, crit: 5, potion: 0.15, skillCd: 0.1, towerSec: 10, move: 0.1 };
    expect(runFoodOf(fn, false)).toEqual({ atk: 0.1, hp: 0.1, exp: 0.1, crit: 5, pot: 0.15, cd: 0.1 });
    expect(runFoodOf(fn, true)).toMatchObject({ tower: 10 });
    expect(runFoodOf({ move: 0.1 }, false)).toBeNull();
    expect(okRunFood({ atk: 0.1, crit: 5 })).toBe(true);
    expect(okRunFood({ atk: 0.5 })).toBe(false);
    expect(okRunFood({ fly: 1 })).toBe(false);
  });

  it("화면 능력치: 공격력 ×1.1 (물공·마공 모두 공격력 기반) · 최대 HP ×1.1 · 치명 +5 · 물약 ×1.15 · 쿨타임 ×0.9 / 최대 피해 검사는 ×1.1 ÷ 0.9", () => {
    const d = derive(20, { ...baseStats(), str: 40, vit: 30 }, {});
    const f = withFood(d, { atk: 0.1, hp: 0.1, crit: 5 });
    expect(f.atk).toBe(Math.round(d.atk * 1.1));
    expect(f.maxHp).toBe(Math.round(d.maxHp * 1.1));
    expect(f.crit).toBe(d.crit + 5);
    expect(withFood(d, null)).toBe(d);
    expect(foodPotionMul({ pot: 0.15 })).toBeCloseTo(1.15);
    expect(foodCdMul({ cd: 0.1 })).toBeCloseTo(0.9);
    expect(foodDealMul({ atk: 0.1, cd: 0.1 })).toBeCloseTo(1.1 / 0.9);
    expect(foodDealMul(null)).toBe(1);
  });

  const clearAll = (seed: number) => {
    const kills: Record<string, number> = {};
    const plan = huntPlan(seed, "easy");
    for (const w of plan) for (const m of w.monsters) kills[m] = (kills[m] ?? 0) + 1;
    return { game: "hunt", durationMs: 100_000, kills, wavesCleared: plan.length, died: false, potionsUsed: {} };
  };
  const claimsOf = (ticket: string) => JSON.parse(Buffer.from(ticket.split(".")[0], "base64url").toString()) as { fb?: object; dm?: number; gp?: number };
  const run = async (ids: string[] | null, until = realNow() + 30 * 60_000) => {
    const v = await newVisitor();
    if (ids) await setBuffs(v, ids, until);
    const s = await body<RunStartResponse>(await start.POST(call("/api/rpg/run/start", v, { game: "hunt", difficulty: "easy" })));
    // 판이 끝날 때(101초 뒤)는 버프가 끝났어도 판 시작 때 실린 값으로
    const clock = vi.spyOn(Date, "now").mockReturnValue(realNow() + 101_000);
    try {
      const res = await finish.POST(call("/api/rpg/run/finish", v, { ticket: s.ticket, result: clearAll(s.seed) }));
      expect(res.status).toBe(200);
      return { s, claims: claimsOf(s.ticket), reward: (await body<RunFinishResponse>(res)).reward };
    } finally {
      clock.mockRestore();
    }
  };

  it("버프가 걸린 판: 응답·티켓에 같은 값, 최대 피해·처치 상한도 그만큼 넉넉하게, 경험치 +10% (판 도중 끝나도)", async () => {
    const plain = await run(null);
    expect(plain.s.food).toBeUndefined();
    expect(plain.claims.fb).toBeUndefined();
    expect(plain.reward.foodExp).toBeUndefined();
    const fed = await run(["fn.huntAtk", "fn.huntExp"], realNow() + 60_000);
    expect(fed.s.food).toEqual({ atk: 0.1, exp: 0.1 });
    expect(fed.claims.fb).toEqual({ atk: 0.1, exp: 0.1 });
    expect(fed.claims.dm).toBe(Math.ceil(plain.claims.dm! * 1.1));
    expect(fed.claims.gp).toBeCloseTo((plain.claims.gp ?? 1) * 1.1, 3);
    expect(fed.reward.foodExp).toBeGreaterThan(0);
    expect(fed.reward.exp).toBe(Math.round((fed.reward.exp - fed.reward.foodExp!) * 1.1));
  });

  it("끝난 버프는 판에 실리지 않는다", async () => {
    const r = await run(["fn.huntAtk", "fn.huntExp"], realNow() - 1);
    expect(r.s.food).toBeUndefined();
    expect(r.claims.fb).toBeUndefined();
    expect(r.reward.foodExp).toBeUndefined();
  });
});

describe("머무르기 포인트 +10% (10분 5P에 0.5P — 두 번에 1P)", () => {
  it("나눠 주기: 오늘 기록 수로 (몰아 센 기록도 같은 몫)", () => {
    expect(presenceBonusOf(0, 1, 5, 0.1)).toBe(0);
    expect(presenceBonusOf(1, 2, 5, 0.1)).toBe(1);
    expect(presenceBonusOf(2, 3, 5, 0.1)).toBe(0);
    expect(presenceBonusOf(0, 6, 5, 0.1)).toBe(3);
    expect(presenceBonusOf(3, 7, 5, 0.1)).toBe(2);
    expect(presenceBonusOf(1, 2, 5, 0)).toBe(0);
  });

  const twoTicks = async (until: number | null) => {
    vi.restoreAllMocks();
    const v = await newVisitor();
    if (until !== null) await setBuffs(v, ["fn.presence"], until);
    const first = await body<PresenceResponse>(await presence.POST(call("/api/me/presence", v, {})));
    vi.spyOn(Date, "now").mockReturnValue(realNow() + PRESENCE_MIN_GAP_MS + 1_000);
    const second = await body<PresenceResponse>(await presence.POST(call("/api/me/presence", v, {})));
    return [first.earned, second.earned];
  };
  it("버프가 걸려 있으면 두 번째 기록에 +1P, 끝났으면 그대로", async () => {
    expect(await twoTicks(null)).toEqual([5, 5]);
    expect(await twoTicks(realNow() + 3_600_000)).toEqual([5, 6]);
    expect(await twoTicks(realNow() - 1)).toEqual([5, 5]);
  });
});

describe("이동 속도 +10% (화면 Player — 마을·캠핑장 땅 위 배율)", () => {
  it("걸려 있으면 1.1, 끝났거나 없으면 1", () => {
    const now = realNow();
    expect(foodMoveMul([{ id: "fn.move", at: now, until: now + 1000 }], now)).toBeCloseTo(1.1);
    expect(foodMoveMul([{ id: "fn.move", at: now - 2000, until: now - 1 }], now)).toBe(1);
    expect(foodMoveMul(undefined, now)).toBe(1);
  });
});
