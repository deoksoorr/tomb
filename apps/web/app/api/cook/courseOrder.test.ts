import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { COURSE_BURNT, FOOD_STACK_MAX, foodBasePrice } from "@/lib/cooking/catalog";
import { cookStore, dice } from "@/lib/cooking/service";
import type { CookState, CourseResponse, EatResponse, FoodSellResponse, OrderResponse } from "@/lib/cooking/types";
import { getAccounts } from "@/lib/store";
import { kstDay } from "@/lib/store/accounts";
import * as session from "../session/route";
import * as courseRoute from "./course/route";
import * as eatRoute from "./eat/route";
import * as orderRoute from "./order/route";
import * as state from "./route";
import * as sell from "./sell/route";

// 12/3 요리 2차 (나): 코스 요리 (/api/cook/course) · 오늘의 주문 (/api/cook/order). 로컬 구성(메모리 저장소), 서버 굴림은 dice.roll을 정해 둔다.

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
  return { cookie, ip: `10.74.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
const body = async <T>(res: Response) => (await res.json()) as T;
const errCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;
const rolls = (...xs: number[]) => {
  const sp = vi.spyOn(dice, "roll");
  for (const x of xs) sp.mockReturnValueOnce(x);
  return sp;
};
const stock = (v: Visitor, items: Record<string, number>) => cookStore().restoreFood(v.id, items, FOOD_STACK_MAX);
const COUNTRY = ["r_ssukcake", "r_naengisoup", "r_mackgrill"];
const courseReq = (v: Visitor, parts: string[], where = "bonfire") => courseRoute.POST(call("/api/cook/course", v, { parts, where }));
const getState = async (v: Visitor) => body<CookState>(await state.GET(call("/api/cook", v)));
const points = async (v: Visitor) => (await getAccounts().get(v.id, kstDay(), Date.now())).points;

describe("코스 요리 (/api/cook/course)", () => {
  it("성공(70% 아래): 들어간 요리가 빠지고 코스 하나, 경험치 3, 처음 성공은 도감 기록(레시피 수에는 안 들어감)", async () => {
    const v = await newVisitor();
    await stock(v, { r_ssukcake: 1, r_naengisoup: 1, r_mackgrill: 2 });
    rolls(0.69);
    const res = await courseReq(v, ["r_mackgrill", "r_ssukcake", "r_naengisoup"]);
    expect(res.status).toBe(200);
    const r = await body<CourseResponse>(res);
    expect(r).toMatchObject({ outcome: "ok", recipe: null, course: "c_country", food: "c_country", got: 1, isNew: true, xp: 3, gainedXp: 3, xpLeft: 4, chance: 0.7 });
    expect(r.state.food).toEqual({ r_mackgrill: 1, c_country: 1 });
    expect(r.state.first).toEqual({ c_country: kstDay() });
  });

  it("실패: 요리는 빠지고 「탄 코스」, 경험치는 같다", async () => {
    const v = await newVisitor();
    await stock(v, { r_ssukcake: 1, r_naengisoup: 1, r_mackgrill: 1 });
    rolls(0.7);
    const r = await body<CourseResponse>(await courseReq(v, COUNTRY));
    expect(r).toMatchObject({ outcome: "burnt", food: COURSE_BURNT, got: 1, isNew: false, gainedXp: 3 });
    expect(r.state.food).toEqual({ [COURSE_BURNT]: 1 });
    expect(r.state.first).toEqual({});
  });

  it("용궁 잔치(전설 코스)는 성공 50%·경험치 8", async () => {
    const v = await newVisitor();
    const DRAGON = ["r_dragonnoodle", "r_mermaidjelly", "r_seacuccold"];
    await stock(v, { r_dragonnoodle: 2, r_mermaidjelly: 2, r_seacuccold: 2 });
    rolls(0.49, 0.5);
    const ok = await body<CourseResponse>(await courseReq(v, DRAGON));
    expect(ok).toMatchObject({ outcome: "ok", course: "c_dragon", food: "c_dragon", gainedXp: 8, xp: 8, chance: 0.5 });
    const burnt = await body<CourseResponse>(await courseReq(v, DRAGON));
    expect(burnt).toMatchObject({ outcome: "burnt", food: COURSE_BURNT, gainedXp: 8, xp: 16 });
  });

  it("맞지 않는 조합은 400 — 아무것도 쓰지 않는다. 요리가 모자라면 409, 입력이 이상하면 400", async () => {
    const v = await newVisitor();
    await stock(v, { r_ssukcake: 1, r_naengisoup: 1, r_chubfry: 1 });
    const bad = await courseReq(v, ["r_ssukcake", "r_naengisoup", "r_chubfry"]);
    expect(bad.status).toBe(400);
    expect(await errCode(bad)).toBe("NO_COURSE");
    const short = await courseReq(v, COUNTRY);
    expect(short.status).toBe(409);
    expect(await errCode(short)).toBe("NOT_ENOUGH_FOOD");
    expect((await getState(v)).food).toEqual({ r_ssukcake: 1, r_naengisoup: 1, r_chubfry: 1 });
    expect((await courseReq(v, ["r_ssukcake"])).status).toBe(400);
    expect((await courseReq(v, ["f_chub", "r_ssukcake"])).status).toBe(400);
    expect((await courseReq(v, COUNTRY, "moon")).status).toBe(400);
    expect((await courseRoute.POST(call("/api/cook/course", undefined, { parts: COUNTRY, where: "bonfire" }))).status).toBe(401);
  });

  it("코스 칸이 차 있으면 굴리기 전에 409 (요리 그대로)", async () => {
    const v = await newVisitor();
    await stock(v, { r_ssukcake: 1, r_naengisoup: 1, r_mackgrill: 1, c_country: FOOD_STACK_MAX });
    const sp = vi.spyOn(dice, "roll");
    const res = await courseReq(v, COUNTRY);
    expect(res.status).toBe(409);
    expect(await errCode(res)).toBe("FOOD_FULL");
    expect(sp).not.toHaveBeenCalled();
  });

  it("같은 코스 경험치는 하루 5번까지", async () => {
    const v = await newVisitor();
    await stock(v, { r_ssukcake: 6, r_naengisoup: 6, r_mackgrill: 6 });
    vi.spyOn(dice, "roll").mockReturnValue(0.1);
    const gained: number[] = [];
    for (let i = 0; i < 6; i++) gained.push((await body<CourseResponse>(await courseReq(v, COUNTRY))).gainedXp);
    expect(gained).toEqual([3, 3, 3, 3, 3, 0]);
  });

  it("먹기: 합친 버프가 걸리고 시간은 1.5배 (용궁 잔치 90분), 팔기는 들어간 요리 판매가 합 × 1.1", async () => {
    const v = await newVisitor();
    await stock(v, { c_dragon: 1, c_country: 2 });
    const t0 = Date.now();
    const e = await body<EatResponse>(await eatRoute.POST(call("/api/cook/eat", v, { food: "c_dragon" })));
    expect(e.added).toEqual(["color.sea", "aura.foam"]);
    expect(e.until - t0).toBeGreaterThanOrEqual(90 * 60_000 - 1000);
    expect(e.until - t0).toBeLessThanOrEqual(90 * 60_000 + 1000);
    expect(e.state.buffs.map((b) => b.id).sort()).toEqual(["aura.foam", "color.sea"]);
    const s = await body<FoodSellResponse>(await sell.POST(call("/api/cook/sell", v, { items: { c_country: 1 } })));
    const want = Math.round((foodBasePrice("r_ssukcake") + foodBasePrice("r_naengisoup") + foodBasePrice("r_mackgrill")) * 1.1);
    expect(s.earned).toBe(want);
    expect(s.state.food).toEqual({ c_country: 1 });
  });
});

describe("오늘의 주문 (/api/cook/order)", () => {
  it("상태에 오늘 주문 3개 · 주문한 요리를 내면 1.5배 포인트, 같은 주문은 하루 한 번", async () => {
    const v = await newVisitor();
    const st = await getState(v);
    expect(st.orders.day).toBe(kstDay());
    expect(st.orders.list).toHaveLength(3);
    const o = st.orders.list[1];
    expect(o.reward).toBe(Math.round(foodBasePrice(o.recipe) * 1.5));
    await stock(v, { [o.recipe]: 2 });
    const before = await points(v);
    const res = await orderRoute.POST(call("/api/cook/order", v, { idx: 1 }));
    expect(res.status).toBe(200);
    const r = await body<OrderResponse>(res);
    expect(r).toMatchObject({ idx: 1, food: o.recipe, earned: o.reward });
    expect(r.state.food).toEqual({ [o.recipe]: 1 });
    expect(r.state.orders.list.map((x) => x.done)).toEqual([false, true, false]);
    expect(r.me.points).toBe(before + o.reward);
    const again = await orderRoute.POST(call("/api/cook/order", v, { idx: 1 }));
    expect(again.status).toBe(409);
    expect(await errCode(again)).toBe("ORDER_DONE");
    expect(await points(v)).toBe(before + o.reward);
  });

  it("요리가 없으면 409 (그대로), 없는 주문 번호는 400, 세션 없으면 401", async () => {
    const v = await newVisitor();
    const st = await getState(v);
    // 탄 요리는 받지 않는다
    await stock(v, { [`x${st.orders.list[0].recipe.slice(1)}`]: 1 });
    const none = await orderRoute.POST(call("/api/cook/order", v, { idx: 0 }));
    expect(none.status).toBe(409);
    expect(await errCode(none)).toBe("NO_FOOD");
    expect((await getState(v)).orders.list[0].done).toBe(false);
    expect((await orderRoute.POST(call("/api/cook/order", v, { idx: 3 }))).status).toBe(400);
    expect((await orderRoute.POST(call("/api/cook/order", v, { idx: "0" }))).status).toBe(400);
    expect((await orderRoute.POST(call("/api/cook/order", undefined, { idx: 0 }))).status).toBe(401);
  });
});
