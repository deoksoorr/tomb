import { NextRequest } from "next/server";
import { itemById } from "@tomb/protocol";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FOOD_STACK_MAX } from "@/lib/cooking/catalog";
import { activeFoodBuffs, cookStore, dice } from "@/lib/cooking/service";
import { resetSecretFirstMemory } from "@/lib/cooking/secretFirst";
import type { CookResponse } from "@/lib/cooking/types";
import { rareSpawnMul } from "@/lib/forage/rules";
import { getForageStore } from "@/lib/forage/store";
import { okRunFood, runFoodOf } from "@/lib/rpg/foodRun";
import { getAccounts, getMegaphone } from "@/lib/store";
import { kstDay } from "@/lib/store/accounts";
import type { Me } from "@/lib/types";
import * as session from "../session/route";
import * as buy from "../shop/buy/route";
import * as eatRoute from "./eat/route";
import * as make from "./make/route";

// 12/3 요리 2차 (가): 비밀 레시피(숯 장인 정식 조건·서버 최초 알림) · 희귀 사냥 사다리 · 희귀 출현 · 상점 구매가 버프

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
  return { cookie, ip: `10.73.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
const body = async <T>(res: Response) => (await res.json()) as T;
const rolls = (...xs: number[]) => {
  const sp = vi.spyOn(dice, "roll");
  for (const x of xs) sp.mockReturnValueOnce(x);
  return sp;
};
async function give(v: Visitor, items: Record<string, number>) {
  const list = Object.entries(items).flatMap(([id, n]) => Array.from({ length: n }, () => ({ id, size: 0 })));
  await getForageStore().grant(v.id, kstDay(), "gather", list, 99);
}
const cookReq = (v: Visitor, items: string[]) => make.POST(call("/api/cook/make", v, { items, where: "bonfire" }));
const eat = (v: Visitor, food: string) => eatRoute.POST(call("/api/cook/eat", v, { food }));

describe("비밀 레시피", () => {
  it("숯 장인 정식: 탄 요리를 3번 먹기 전엔 정체불명 죽, 3번 먹은 뒤엔 레시피", async () => {
    const v = await newVisitor();
    await give(v, { o_coal: 6, o_flint: 4, d_coppel: 2 });
    rolls(0.1, 0.9);
    expect((await body<CookResponse>(await cookReq(v, ["o_coal", "o_flint", "d_coppel"]))).outcome).toBe("mystery");
    await cookStore().restoreFood(v.id, { x_chubfry: 3 }, FOOD_STACK_MAX);
    for (let i = 0; i < 3; i++) expect((await eat(v, "x_chubfry")).status).toBe(200);
    rolls(0.1, 0.9);
    const r = await body<CookResponse>(await cookReq(v, ["o_coal", "o_flint", "d_coppel"]));
    expect(r).toMatchObject({ outcome: "ok", recipe: "r_charcoalset" });
  });

  it("서버에서 처음 만든 사람만 마을 소식 (두 번째 사람·두 번째 만들기는 조용히)", async () => {
    resetSecretFirstMemory();
    const a = await newVisitor();
    const b = await newVisitor();
    for (const v of [a, b]) await give(v, { f_badge: 2, d_cards: 2, d_mug: 2 });
    rolls(0.1, 0.9);
    const ra = await body<CookResponse>(await cookReq(a, ["f_badge", "d_cards", "d_mug"]));
    expect(ra).toMatchObject({ outcome: "ok", recipe: "r_overtime", isNew: true, secretFirst: true });
    const lines = await getMegaphone().recent(20);
    expect(lines.some((l) => l.text.includes("비밀 요리 「야근 특식」"))).toBe(true);
    rolls(0.1, 0.9);
    const rb = await body<CookResponse>(await cookReq(b, ["f_badge", "d_cards", "d_mug"]));
    expect(rb.isNew).toBe(true);
    expect(rb.secretFirst).toBeUndefined();
    rolls(0.1, 0.9);
    expect((await body<CookResponse>(await cookReq(a, ["f_badge", "d_cards", "d_mug"]))).secretFirst).toBeUndefined();
  });
});

describe("12/3 기능 버프 이은 곳", () => {
  it("희귀 사냥 사다리: 공룡 화석 수프 = 사냥 공격력 +15% (판 티켓 검사도 받는다)", async () => {
    const v = await newVisitor();
    await cookStore().restoreFood(v.id, { r_fossilsoup: 1, r_chadolgrill: 1 }, FOOD_STACK_MAX);
    expect((await eat(v, "r_chadolgrill")).status).toBe(200);
    expect((await activeFoodBuffs(v.id)).fn.huntAtk).toBe(0.1);
    expect((await eat(v, "r_fossilsoup")).status).toBe(200);
    const fn = (await activeFoodBuffs(v.id)).fn;
    expect(fn.huntAtk).toBe(0.15);
    const run = runFoodOf(fn, false)!;
    expect(run.atk).toBe(0.15);
    expect(okRunFood(run)).toBe(true);
    expect(okRunFood({ atk: 0.12 })).toBe(false);
  });

  it("희귀 획득 +10%: 희귀 이상 무게만 ×1.1", () => {
    expect(rareSpawnMul({ rarity: 3 }, 0.1)).toBeCloseTo(1.1);
    expect(rareSpawnMul({ rarity: 5 }, 0.1)).toBeCloseTo(1.1);
    expect(rareSpawnMul({ rarity: 2 }, 0.1)).toBe(1);
    expect(rareSpawnMul({ rarity: 4 }, 0)).toBe(1);
  });

  it("상점 구매가 −10% (불로초 백숙): 꾸미기 상점 값 × 0.9 (1P 내림)", async () => {
    const v = await newVisitor();
    (getAccounts() as unknown as { acct(id: string): { points: number } }).acct(v.id).points = 5000;
    await cookStore().restoreFood(v.id, { r_elixirstew: 1 }, FOOD_STACK_MAX);
    expect((await eat(v, "r_elixirstew")).status).toBe(200);
    expect((await activeFoodBuffs(v.id)).fn.buyDown).toBe(0.1);
    const price = itemById("hat_cat")!.price;
    const r = await body<{ me: Me }>(await buy.POST(call("/api/shop/buy", v, { itemId: "hat_cat" })));
    expect(r.me.points).toBe(5000 - Math.floor(price * 0.9));
  });
});
