import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { burntIdOf, COOK_XP_DAILY_PER_RECIPE, FOOD_STACK_MAX, FOOD_TOTAL_MAX, foodBasePrice, RECIPES } from "@/lib/cooking/catalog";
import { activeFoodBuffs, cookStore, dice } from "@/lib/cooking/service";
import type { CookResponse, CookState, EatResponse, FoodSellResponse } from "@/lib/cooking/types";
import { BITE_MAX_MS, gatherCount } from "@/lib/forage/rules";
import { getForageStore } from "@/lib/forage/store";
import { gradedPrice, speciesById } from "@/lib/forage/catalog";
import type { CastResponse } from "@/lib/forage/types";
import { getAccounts } from "@/lib/store";
import { kstDay } from "@/lib/store/accounts";
import { forgetTitles, titleStatus } from "@/lib/titlesServer";
import type { WearResponse } from "@/lib/types";
import * as cast from "../forage/fish/cast/route";
import * as forageSell from "../forage/sell/route";
import * as titles from "../me/titles/route";
import * as session from "../session/route";
import * as eatRoute from "./eat/route";
import * as make from "./make/route";
import * as state from "./route";
import * as sell from "./sell/route";

// 12/1 요리 API (로컬 구성: MemoryStore·MemoryForageStore·MemoryCookStore). 서버 굴림은 dice.roll을 정해 둔다.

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
  return { cookie, ip: `10.31.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
const body = async <T>(res: Response) => (await res.json()) as T;
const errCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

/** 서버 굴림을 차례로 정한다 */
const rolls = (...xs: number[]) => {
  const sp = vi.spyOn(dice, "roll");
  for (const x of xs) sp.mockReturnValueOnce(x);
  return sp;
};
/** 채집 가방에 넣기 (종 id → 개수) */
async function give(v: Visitor, items: Record<string, number>) {
  const list = Object.entries(items).flatMap(([id, n]) => Array.from({ length: n }, () => ({ id, size: 0 })));
  await getForageStore().grant(v.id, kstDay(), "gather", list, 99);
}
const bag = async (v: Visitor) => (await getForageStore().snapshot(v.id, kstDay(), 1)).bag;
const getState = async (v: Visitor) => body<CookState>(await state.GET(call("/api/cook", v)));
const cookReq = (v: Visitor, items: string[], extra: object = {}) => make.POST(call("/api/cook/make", v, { items, where: "bonfire", ...extra }));
const points = async (v: Visitor) => (await getAccounts().get(v.id, kstDay(), Date.now())).points;

describe("요리하기 (/api/cook/make)", () => {
  it("세션이 없으면 401, 빈 계정 상태", async () => {
    expect((await state.GET(call("/api/cook"))).status).toBe(401);
    const v = await newVisitor();
    // 12/3 오늘의 주문 3개(아직 안 냄)도 같이
    const st = await getState(v);
    expect(st).toEqual({ food: {}, buffs: [], xp: 0, crafts: {}, made: {}, first: {}, xpToday: {}, orders: { day: kstDay(), resetAt: expect.any(Number), list: expect.any(Array) } });
    expect(st.orders.list.map((o) => o.done)).toEqual([false, false, false]);
  });

  it("기본 요리 성공: 재료가 가방에서 빠지고 요리 칸에 1개, 경험치 1, 도감에 처음 성공한 날", async () => {
    const v = await newVisitor();
    // 12/1 재료 수: 기본 요리는 주재료 ×3 + 양념 ×1
    await give(v, { f_chub: 3, o_seasalt: 1, h_mugwort: 1 });
    rolls(0.89, 0.5);
    const res = await cookReq(v, ["o_seasalt", "f_chub"]);
    expect(res.status).toBe(200);
    const r = await body<CookResponse>(res);
    expect(r).toMatchObject({ outcome: "ok", recipe: "r_chubfry", food: "r_chubfry", got: 1, isNew: true, xp: 1, gainedXp: 1, chance: 0.9 });
    expect(r.state).toMatchObject({ food: { r_chubfry: 1 }, crafts: { r_chubfry: 1 }, made: { r_chubfry: 1 }, first: { r_chubfry: kstDay() } });
    expect(await bag(v)).toEqual({ h_mugwort: 1 });
  });

  it("대성공은 2인분", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 3, o_seasalt: 1 });
    rolls(0.2, 0.05);
    const r = await body<CookResponse>(await cookReq(v, ["f_chub", "o_seasalt"]));
    expect(r).toMatchObject({ outcome: "great", got: 2 });
    expect(r.state.food).toEqual({ r_chubfry: 2 });
  });

  it("12/2 확률 고정 (숙련도 없음): 기본 90% · 고급 75%, 대성공 10% — 몇 번을 만들어도 그대로", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 9, o_seasalt: 5, f_bollak: 6, h_bellflower: 4 });
    // 기본: 0.89는 성공·0.9는 탄 요리, 대성공 굴림 0.105는 늘 보통 (굴림마다 오르지 않는다)
    rolls(0.89, 0.105, 0.89, 0.105, 0.9);
    const b = await body<CookResponse>(await cookReq(v, ["f_chub", "o_seasalt"], { n: 3 }));
    expect(b.batch).toMatchObject({ n: 3, ok: 2, great: 0, burnt: 1 });
    expect(b.chance).toBe(0.9);
    rolls(0.74, 0.105, 0.75);
    const a = await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"], { n: 2 }));
    expect(a.batch).toMatchObject({ n: 2, ok: 1, great: 0, burnt: 1 });
    expect(a.chance).toBe(0.75);
  });

  it("실패: 재료는 빠지고 「탄 ○○」, 경험치는 같고 도감은 그대로, 다음 판도 같은 확률", async () => {
    const v = await newVisitor();
    // 고급 요리는 ×3·×2·×1
    await give(v, { f_bollak: 6, h_bellflower: 4, o_seasalt: 2 });
    rolls(0.8);
    const r = await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"]));
    expect(r).toMatchObject({ outcome: "burnt", recipe: "r_bollakgrill", food: "x_bollakgrill", got: 1, isNew: false, xp: 2, chance: 0.75 });
    expect(r.state.first).toEqual({});
    expect(await bag(v)).toEqual({ f_bollak: 3, h_bellflower: 2, o_seasalt: 1 });
    rolls(0.74, 0.9);
    const r2 = await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"]));
    expect(r2).toMatchObject({ outcome: "ok", chance: 0.75, isNew: true, xp: 4 });
    expect(r2.state.food).toEqual({ x_bollakgrill: 1, r_bollakgrill: 1 });
  });

  it("12/1 맞는 레시피가 없는 재료는 재료를 쓰고 「정체불명 죽」 (경험치 +1, 도감·만든 수 그대로), 재료가 모자라면 거절", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 2, h_mugwort: 1 });
    const r = await body<CookResponse>(await cookReq(v, ["f_chub", "h_mugwort"]));
    expect(r).toMatchObject({ outcome: "mystery", recipe: null, food: "x_mystery", got: 1, xp: 1, gainedXp: 1, isNew: false });
    expect(r.state).toMatchObject({ food: { x_mystery: 1 }, crafts: {}, first: {} });
    expect(await bag(v)).toEqual({ f_chub: 1 });
    const short = await cookReq(v, ["f_chub", "o_seasalt"]);
    expect(short.status).toBe(409);
    expect(await errCode(short)).toBe("NOT_ENOUGH_INGREDIENTS");
    expect(await errCode(await cookReq(v, ["f_chub", "h_mugwort"]))).toBe("NOT_ENOUGH_INGREDIENTS");
    expect(await bag(v)).toEqual({ f_chub: 1 });
    // 정체불명 죽: 1P, 먹으면 「체해서 초록」
    const eaten = await body<EatResponse>(await eatRoute.POST(call("/api/cook/eat", v, { food: "x_mystery" })));
    expect(eaten.added).toEqual(["color.sick"]);
    // 모르는 재료·재료 수·곳은 400
    expect((await cookReq(v, ["f_chub"])).status).toBe(400);
    expect((await cookReq(v, ["f_chub", "nope"])).status).toBe(400);
    expect((await make.POST(call("/api/cook/make", v, { items: ["f_chub", "o_seasalt"], where: "moon" }))).status).toBe(400);
  });

  it("고른 레시피: 맞으면 그것, 재료와 안 맞으면 정체불명 죽 (고른 레시피로 공짜로 찔러 보지 못하게)", async () => {
    const v = await newVisitor();
    // 민들레 꿀차는 민들레 ×3 + 꿀벌 ×1, 정체불명 죽은 넣은 하나씩
    await give(v, { h_dandelion: 4, b_bee: 2 });
    rolls(0.5, 0.5);
    expect((await body<CookResponse>(await cookReq(v, ["b_bee", "h_dandelion"], { recipe: "r_dandeliontea" }))).recipe).toBe("r_dandeliontea");
    const wrong = await body<CookResponse>(await cookReq(v, ["b_bee", "h_dandelion"], { recipe: "r_chubfry" }));
    expect(wrong).toMatchObject({ outcome: "mystery", food: "x_mystery" });
    expect(await bag(v)).toEqual({});
  });

  it("재료 한 벌로 동시에 두 번 요리하면 하나만 된다 (가방에서 한 번에 뺀다)", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 3, o_seasalt: 1 });
    rolls(0.5, 0.5, 0.5, 0.5);
    const [a, b] = await Promise.all([cookReq(v, ["f_chub", "o_seasalt"]), cookReq(v, ["f_chub", "o_seasalt"])]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await getState(v)).food).toEqual({ r_chubfry: 1 });
    expect(await bag(v)).toEqual({});
  });

  it("요리 칸: 그 요리나 탄 요리가 20개면, 또는 전체 100개면 굴리기 전에 거절 (재료 그대로)", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 2, o_seasalt: 2 });
    await cookStore().restoreFood(v.id, { [burntIdOf("r_chubfry")]: FOOD_STACK_MAX }, FOOD_STACK_MAX);
    const full = await cookReq(v, ["f_chub", "o_seasalt"]);
    expect(full.status).toBe(409);
    expect(await errCode(full)).toBe("FOOD_FULL");
    expect(await bag(v)).toEqual({ f_chub: 2, o_seasalt: 2 });

    const w = await newVisitor();
    await give(w, { f_chub: 3, o_seasalt: 1 });
    const other = RECIPES.filter((r) => r.id !== "r_chubfry").slice(0, FOOD_TOTAL_MAX / FOOD_STACK_MAX);
    await cookStore().restoreFood(w.id, Object.fromEntries(other.map((r) => [r.id, FOOD_STACK_MAX])), FOOD_STACK_MAX);
    expect(await errCode(await cookReq(w, ["f_chub", "o_seasalt"]))).toBe("FOOD_FULL");
  });

  it("대성공인데 자리가 하나뿐이면 1개만 (lost 1)", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 3, o_seasalt: 1 });
    await cookStore().restoreFood(v.id, { r_chubfry: FOOD_STACK_MAX - 1 }, FOOD_STACK_MAX);
    rolls(0.1, 0.01);
    const r = await body<CookResponse>(await cookReq(v, ["f_chub", "o_seasalt"]));
    expect(r).toMatchObject({ outcome: "great", got: 1, lost: 1 });
    expect(r.state.food.r_chubfry).toBe(FOOD_STACK_MAX);
  });
});

describe("12/1 여러 번 만들기 (n)", () => {
  it("한 번에 재료를 모두 빼고, 굴림마다 따로 (성공·대성공·탄 요리), 경험치·만든 수는 굴림마다", async () => {
    const v = await newVisitor();
    await give(v, { f_bollak: 9, h_bellflower: 6, o_seasalt: 3 });
    // 고급 75%: 굴림 1 성공(0.5, 대성공 굴림 0.9 → 보통) · 굴림 2 성공(0.74, 대성공 0.05) · 굴림 3은 0.95 → 탄 요리
    rolls(0.5, 0.9, 0.74, 0.05, 0.95);
    const r = await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"], { n: 3 }));
    expect(r.batch).toEqual({ n: 3, ok: 1, great: 1, burnt: 1, got: 3, gotBurnt: 1 });
    expect(r).toMatchObject({ outcome: "great", recipe: "r_bollakgrill", xp: 6, gainedXp: 6, isNew: true });
    expect(r.state).toMatchObject({ food: { r_bollakgrill: 3, x_bollakgrill: 1 }, crafts: { r_bollakgrill: 3 }, made: { r_bollakgrill: 2 } });
    expect(await bag(v)).toEqual({});
  });

  it("재료가 n번에 모자라면 굴리지 않고 거절 (가방 그대로)", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 8, o_seasalt: 3 });
    const res = await cookReq(v, ["f_chub", "o_seasalt"], { n: 3 });
    expect(await errCode(res)).toBe("NOT_ENOUGH_INGREDIENTS");
    expect(await bag(v)).toEqual({ f_chub: 8, o_seasalt: 3 });
  });

  it("요리 칸이 최악(모두 대성공)을 못 담으면 굴리기 전에 n을 줄인다", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 30, o_seasalt: 10 });
    await cookStore().restoreFood(v.id, { r_chubfry: 14 }, FOOD_STACK_MAX);
    vi.spyOn(dice, "roll").mockReturnValue(0.01);
    const r = await body<CookResponse>(await cookReq(v, ["f_chub", "o_seasalt"], { n: 10 }));
    // 남은 자리 6 → 모두 대성공 2개씩이면 3번까지
    expect(r.batch).toMatchObject({ n: 3, great: 3, got: 6 });
    expect(r.state.food.r_chubfry).toBe(FOOD_STACK_MAX);
    expect(await bag(v)).toEqual({ f_chub: 21, o_seasalt: 7 });
  });

  it("n은 1~10 (넘으면 400), 정체불명 죽은 n과 상관없이 한 번", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 3, h_mugwort: 3 });
    expect((await cookReq(v, ["f_chub", "o_seasalt"], { n: 11 })).status).toBe(400);
    const m = await body<CookResponse>(await cookReq(v, ["f_chub", "h_mugwort"], { n: 5 }));
    expect(m).toMatchObject({ outcome: "mystery", got: 1 });
    expect(m.batch).toBeUndefined();
    expect(await bag(v)).toEqual({ f_chub: 2, h_mugwort: 2 });
  });
});

describe("12/2 같은 요리 경험치는 하루 5번까지", () => {
  afterEach(() => vi.useRealTimers());
  const cookN = async (v: Visitor, n: number) => {
    vi.spyOn(dice, "roll").mockReturnValue(0.5);
    const r = await body<CookResponse>(await cookReq(v, ["f_chub", "o_seasalt"], n > 1 ? { n } : {}));
    vi.restoreAllMocks();
    if (!r.state) throw new Error(JSON.stringify(r));
    await cookStore().takeFood(v.id, r.state.food);
    return r;
  };

  it("다섯 번째까지 경험치, 여섯 번째부터 0 (요리·만든 수는 그대로)", async () => {
    expect(COOK_XP_DAILY_PER_RECIPE).toBe(5);
    const v = await newVisitor();
    await give(v, { f_chub: 18, o_seasalt: 6 });
    for (let i = 1; i <= 5; i++) expect(await cookN(v, 1)).toMatchObject({ gainedXp: 1, xp: i, xpLeft: 5 - i });
    const r6 = await cookN(v, 1);
    expect(r6).toMatchObject({ outcome: "ok", got: 1, gainedXp: 0, xp: 5, xpLeft: 0 });
    expect(r6.state).toMatchObject({ crafts: { r_chubfry: 6 }, made: { r_chubfry: 6 }, xpToday: { r_chubfry: 6 } });
  });

  it("여러 번은 한 번씩 센다: 오늘 4번 + ×5 → 경험치 1번만, 실패도 한 번", async () => {
    const v = await newVisitor();
    await give(v, { f_bollak: 27, h_bellflower: 18, o_seasalt: 9 });
    // 고급(경험치 2): 실패 1번 + 성공 3번 = 4번
    rolls(0.99);
    expect(await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"]))).toMatchObject({ outcome: "burnt", gainedXp: 2, xpLeft: 4 });
    vi.spyOn(dice, "roll").mockReturnValue(0.5);
    expect(await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"], { n: 3 }))).toMatchObject({ gainedXp: 6, xp: 8, xpLeft: 1 });
    const r = await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"], { n: 5 }));
    expect(r).toMatchObject({ gainedXp: 2, xp: 10, xpLeft: 0 });
    expect(r.batch).toMatchObject({ n: 5, ok: 5 });
    expect(r.state.crafts.r_bollakgrill).toBe(9);
  });

  it("다른 요리는 따로 센다, 게임 날짜(KST 새벽 5시)가 바뀌면 다시 5번", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T19:50:00Z")); // KST 12/3 04:50 (게임 날짜 12/2)
    const v = await newVisitor();
    await give(v, { f_chub: 21, o_seasalt: 8, f_bollak: 3, h_bellflower: 2 });
    expect(await cookN(v, 5)).toMatchObject({ gainedXp: 5, xpLeft: 0 });
    expect(await cookN(v, 1)).toMatchObject({ gainedXp: 0, xpLeft: 0 });
    rolls(0.5, 0.9);
    expect(await body<CookResponse>(await cookReq(v, ["f_bollak", "h_bellflower", "o_seasalt"]))).toMatchObject({ gainedXp: 2, xpLeft: 4 });
    vi.setSystemTime(new Date("2026-12-02T20:00:00Z")); // KST 12/3 05:00 (게임 날짜 12/3)
    const next = await cookN(v, 1);
    expect(next).toMatchObject({ gainedXp: 1, xpLeft: 4 });
    expect(next.state.xpToday).toEqual({ r_chubfry: 1 });
  });

  it("정체불명 죽도 하루 5번까지 (재료가 달라도 한 종류로 센다)", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 6, h_mugwort: 6 });
    for (let i = 1; i <= 5; i++) {
      expect(await body<CookResponse>(await cookReq(v, ["f_chub", "h_mugwort"]))).toMatchObject({ outcome: "mystery", gainedXp: 1, xp: i, xpLeft: 5 - i });
      await cookStore().takeFood(v.id, { x_mystery: 1 });
    }
    const r = await body<CookResponse>(await cookReq(v, ["f_chub", "h_mugwort"]));
    expect(r).toMatchObject({ outcome: "mystery", got: 1, gainedXp: 0, xp: 5, xpLeft: 0 });
    expect(r.state.xpToday).toEqual({ mystery: 6 });
  });

  it("동시에 여러 번 보내도 경험치는 5번까지만", async () => {
    const v = await newVisitor();
    await give(v, { f_chub: 24, o_seasalt: 8 });
    vi.spyOn(dice, "roll").mockReturnValue(0.5);
    const rs = await Promise.all(Array.from({ length: 8 }, () => cookReq(v, ["f_chub", "o_seasalt"]).then((x) => body<CookResponse>(x))));
    expect(rs.reduce((n, r) => n + r.gainedXp, 0)).toBe(5);
    expect((await getState(v)).xp).toBe(5);
  });
});

describe("팔기 (/api/cook/sell)", () => {
  it("판매가 = 재료 판매가 합 × 1.1 ÷ 성공 확률, 탄 요리는 그 절반 — 포인트 항목 cook", async () => {
    const v = await newVisitor();
    await cookStore().restoreFood(v.id, { r_chubfry: 2, r_songigrill: 1, x_songigrill: 3 }, FOOD_STACK_MAX);
    const before = await points(v);
    const res = await sell.POST(call("/api/cook/sell", v, { items: { r_chubfry: 2, r_songigrill: 1, x_songigrill: 3 } }));
    expect(res.status).toBe(200);
    const r = await body<FoodSellResponse>(res);
    const expected = foodBasePrice("r_chubfry") * 2 + foodBasePrice("r_songigrill") + foodBasePrice("x_songigrill") * 3;
    expect(r).toMatchObject({ sold: { r_chubfry: 2, r_songigrill: 1, x_songigrill: 3 }, earned: expected, capped: false });
    expect(r.state.food).toEqual({});
    expect(r.me.points - before).toBe(expected);
    expect(await points(v)).toBe(before + expected);
  });

  it("없는 만큼은 팔리지 않고, 하나도 없으면 409", async () => {
    const v = await newVisitor();
    await cookStore().restoreFood(v.id, { r_chubfry: 1 }, FOOD_STACK_MAX);
    const r = await body<FoodSellResponse>(await sell.POST(call("/api/cook/sell", v, { items: { r_chubfry: 5 } })));
    expect(r.sold).toEqual({ r_chubfry: 1 });
    const none = await sell.POST(call("/api/cook/sell", v, { items: { r_chubfry: 1 } }));
    expect(none.status).toBe(409);
    expect(await errCode(none)).toBe("NOTHING_TO_SELL");
    expect((await sell.POST(call("/api/cook/sell", v, { items: { f_chub: 1 } }))).status).toBe(400);
  });
});

describe("먹기 (/api/cook/eat)", () => {
  const eat = (v: Visitor, food: string) => eatRoute.POST(call("/api/cook/eat", v, { food }));

  it("먹으면 하나 줄고 버프가 붙는다, 없는 요리는 409", async () => {
    const v = await newVisitor();
    await cookStore().restoreFood(v.id, { r_halfbeakparae: 1 }, FOOD_STACK_MAX);
    const now = Date.now();
    const r = await body<EatResponse>(await eat(v, "r_halfbeakparae"));
    expect(r).toMatchObject({ added: ["color.silver"], removed: [] });
    expect(r.until).toBeGreaterThanOrEqual(now + 30 * 60_000);
    expect(r.state.food).toEqual({});
    expect(r.state.buffs.map((b) => b.id)).toEqual(["color.silver"]);
    const again = await eat(v, "r_halfbeakparae");
    expect(again.status).toBe(409);
    expect(await errCode(again)).toBe("NO_FOOD");
  });

  it("꾸미기: 같은 칸은 바뀌고, 다섯째 칸은 가장 오래된 것을 민다 / 기능: 셋째 종류가 가장 오래된 것을 민다", async () => {
    const v = await newVisitor();
    const foods = ["r_halfbeakparae", "r_mangdungstew", "r_mackgrill", "r_oysterfire", "r_crucianstew", "r_plantainsalad", "r_chubfry", "r_hamchoball", "r_chadolgrill"];
    await cookStore().restoreFood(v.id, Object.fromEntries(foods.map((f) => [f, 1])), FOOD_STACK_MAX);
    let t = Date.now();
    const at = () => vi.spyOn(Date, "now").mockReturnValue((t += 1000));
    const ids = async (food: string) => {
      at();
      const r = await body<EatResponse>(await eat(v, food));
      vi.restoreAllMocks();
      return r;
    };
    await ids("r_halfbeakparae"); // color.silver
    expect((await ids("r_mangdungstew")).removed).toEqual(["color.silver"]); // color.spicy (같은 칸)
    await ids("r_mackgrill"); // aura.steam
    await ids("r_oysterfire"); // foot.fire
    await ids("r_crucianstew"); // head.zzz
    const fifth = await ids("r_plantainsalad"); // walk.waddle → 가장 오래된 color.spicy가 빠진다
    expect(fifth.removed).toEqual(["color.spicy"]);
    await ids("r_chubfry"); // fn.move
    await ids("r_hamchoball"); // fn.auto
    const third = await ids("r_chadolgrill"); // fn.huntAtk → fn.move가 빠진다
    expect(third.removed).toEqual(["fn.move"]);
    expect(third.state.buffs.map((b) => b.id).sort()).toEqual(["aura.steam", "fn.auto", "fn.huntAtk", "foot.fire", "head.zzz", "walk.waddle"].sort());
    const fb = await activeFoodBuffs(v.id, t);
    expect(fb.fn).toEqual({ auto: 0.1, huntAtk: 0.1 });
  });

  it("탄 요리는 얼굴 그을음 (몸 색 칸)", async () => {
    const v = await newVisitor();
    await cookStore().restoreFood(v.id, { x_chubfry: 1 }, FOOD_STACK_MAX);
    const r = await body<EatResponse>(await eat(v, "x_chubfry"));
    expect(r.added).toEqual(["color.soot"]);
    expect((await cookStore().stat(v.id)).burntEaten).toBe(1);
  });
});

describe("요리 칭호", () => {
  it("12/2 요리 경험치 120이면 「냄비 들고 온 유령」, 달면 대성공 +2%p (12%)", async () => {
    const v = await newVisitor();
    // 12/2 같은 요리는 하루 5번까지만 경험치라 경험치 120은 저장소에 바로 넣는다
    const room = { food: 0, burnt: 0, total: 0 };
    const op = { day: kstDay(), recipe: "", take: {}, food: "x_mystery", burnt: "x_mystery", addFood: 0, addBurnt: 0, crafts: 0, oks: 0, xp: 120, xpKey: "test", xpCap: 1, tries: 1, room, perKind: FOOD_STACK_MAX, total: FOOD_TOTAL_MAX };
    expect(await cookStore().cook(v.id, { ...op, xp: 119 })).toMatchObject({ status: "ok", xp: 119 });
    forgetTitles(v.id);
    expect((await titleStatus(v.id)).earned).not.toContain("t_cook30");
    expect(await cookStore().cook(v.id, { ...op, xp: 1, xpKey: "test2" })).toMatchObject({ status: "ok", xp: 120 });
    forgetTitles(v.id);
    const st = await titleStatus(v.id);
    expect(st.earned).toContain("t_cook30");
    expect(st.earned).not.toContain("t_cook150");
    expect(st.progress.cookXp).toBe(120);
    const wear = await body<WearResponse>(await titles.POST(call("/api/me/titles", v, { id: "t_cook30" })));
    expect(wear.me.equipped.some((e) => e.itemId === "t_cook30")).toBe(true);
    // 대성공 굴림 0.11 → 칭호 없으면 보통(10%), 달면 대성공(12%)
    await give(v, { f_chub: 3, o_seasalt: 1 });
    rolls(0.5, 0.11);
    expect((await body<CookResponse>(await cookReq(v, ["f_chub", "o_seasalt"]))).outcome).toBe("great");
  });
});

describe("기능 버프가 닿는 곳 (1차로 바로 이은 것)", () => {
  it("입질 대기 −15%: 전갱이 소금구이를 먹으면 찌를 던졌을 때 입질이 가장 늦어도 15초 × 0.85 안", async () => {
    const v = await newVisitor();
    await cookStore().restoreFood(v.id, { r_horsemacksalt: 1 }, FOOD_STACK_MAX);
    expect((await eatRoute.POST(call("/api/cook/eat", v, { food: "r_horsemacksalt" }))).status).toBe(200);
    expect((await activeFoodBuffs(v.id)).fn).toEqual({ biteWait: 0.15 });
    for (let i = 0; i < 5; i++) {
      const c = await body<CastResponse>(await cast.POST(call("/x", v, { spot: "f_1172_932" })));
      expect(c.biteInMs).toBeLessThanOrEqual(Math.round(BITE_MAX_MS * 0.85) + 1);
    }
  });
  it("상점 판매가 +10% (전설 요리 전용 — 1차엔 붙는 요리가 없다): 채집물·요리 팔 때 값 × 1.1", async () => {
    const v = await newVisitor();
    const now = Date.now();
    await cookStore().restoreFood(v.id, { r_songigrill: 1 }, FOOD_STACK_MAX);
    expect(await cookStore().eat(v.id, "r_songigrill", null, JSON.stringify([{ id: "fn.sellUp", at: now, until: now + 3_600_000 }]), 3600, false)).toBe("ok");
    await cookStore().restoreFood(v.id, { r_songigrill: 1 }, FOOD_STACK_MAX);
    const food = await body<FoodSellResponse>(await sell.POST(call("/api/cook/sell", v, { items: { r_songigrill: 1 } })));
    expect(food.earned).toBe(Math.round(foodBasePrice("r_songigrill") * 1.1));
    await give(v, { f_carp: 1 });
    const fish = await body<{ earned: number }>(await forageSell.POST(call("/api/forage/sell", v, { npc: "fishmonger", items: { f_carp: 1 } })));
    expect(fish.earned).toBe(Math.round(gradedPrice(speciesById("f_carp")!, 0) * 1.1));
  });
  it("손 채집 1개 더 +15%p (땅 파기는 그대로 1개)", () => {
    expect(gatherCount("herb", 0.3)).toBe(1);
    expect(gatherCount("herb", 0.3, 0.15)).toBe(2);
    expect(gatherCount("dig", 0.01, 0.15)).toBe(1);
  });
});
