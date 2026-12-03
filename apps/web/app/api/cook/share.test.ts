import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { campLotByNo, COOK_SHARE_MAX, COOK_SHARE_MS, COOK_SPOTS, verifyGrant, type PeerWhere } from "@tomb/protocol";
import { getHouseStore } from "@/lib/housing/service";
import type { HouseRecord } from "@/lib/housing/store";
import { buffById, burntIdOf, COOK_MINUTES, FOOD_STACK_MAX, isFnBuff, RECIPES } from "@/lib/cooking/catalog";
import { cookStore } from "@/lib/cooking/service";
import { agungiShareOk, MemoryShareStore, shareBuffsOf, shareDeps, shareStore, type ShareTakeResponse } from "@/lib/cooking/share";
import type { EatResponse } from "@/lib/cooking/types";
import { env } from "@/lib/env";
import * as session from "../session/route";
import * as eatRoute from "./eat/route";
import * as shareRoute from "./share/route";

// 12/4 모닥불 나눠먹기 (로컬 구성: MemoryCookStore·MemoryShareStore). 실시간 서버 위치는 shareDeps.where를 정해 둔다.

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
  return { cookie, ip: `10.33.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
const body = async <T>(res: Response) => (await res.json()) as T;
const errOf = async (res: Response) => ((await res.json()) as { error: { code: string; message: string } }).error;

const fire = COOK_SPOTS.find((s) => s.map === "village" && s.kind === "bonfire")!;
const camp = COOK_SPOTS.find((s) => s.map === "camp" && s.kind === "bonfire")!;
/** 꾸미기 버프가 있는 기본 요리 · 기능 버프만 있는 요리 */
const cosmeticFood = RECIPES.find((r) => r.grade === "basic" && shareBuffsOf(r.id).length > 0)!;
const fnOnlyFood = RECIPES.find((r) => r.buffs.length > 0 && shareBuffsOf(r.id).length === 0)!;

const at = (x: number, y: number, o: Partial<PeerWhere> = {}): PeerWhere => ({ ch: 1, sid: 1, x, y, ...o });
/** 계정 → 자리 (없으면 접속 안 함) */
function place(map: Record<string, PeerWhere | undefined>) {
  return vi.spyOn(shareDeps, "where").mockImplementation(async (ids) => Object.fromEntries(ids.filter((id) => map[id]).map((id) => [id, map[id]!])));
}
async function eat(v: Visitor, food: string) {
  await cookStore().restoreFood(v.id, { [food]: 1 }, FOOD_STACK_MAX);
  const res = await eatRoute.POST(call("/api/cook/eat", v, { food }));
  expect(res.status).toBe(200);
  return body<EatResponse>(res);
}
const take = (v: Visitor, id: string) => shareRoute.POST(call("/api/cook/share", v, { id }));
const offerId = async (share: string) => {
  const g = await verifyGrant(env.joinSecret(), share);
  if (g?.kind !== "share") throw new Error("나눔 증서가 아니에요");
  return g;
};

describe("모닥불 나눠먹기 (12/4)", () => {
  it("모닥불 옆에서 먹으면 나눔 증서, 같은 모닥불 이웃은 꾸미기 버프만 받는다 (요리 칸·기능 버프 그대로, 기본 시간)", async () => {
    const [a, b] = [await newVisitor(), await newVisitor()];
    place({ [a.id]: at(fire.x, fire.y), [b.id]: at(fire.x + 10, fire.y + 5) });
    const r = await eat(a, cosmeticFood.id);
    expect(r.share).toBeTruthy();
    const g = await offerId(r.share!);
    expect(g).toMatchObject({ visitorId: a.id, spot: fire.id, food: cosmeticFood.id, ch: 1 });
    expect(g.until - Date.now()).toBeLessThanOrEqual(COOK_SHARE_MS);

    const before = await cookStore().snapshot(b.id);
    const res = await take(b, g.id);
    expect(res.status).toBe(200);
    const t = await body<ShareTakeResponse>(res);
    const want = shareBuffsOf(cosmeticFood.id);
    expect(t.added).toEqual(want);
    expect(t.state.buffs.map((x) => x.id).sort()).toEqual([...want].sort());
    expect(t.state.buffs.every((x) => !isFnBuff(buffById(x.id)!))).toBe(true);
    expect(t.until - Date.now()).toBeLessThanOrEqual(COOK_MINUTES[cosmeticFood.grade] * 60_000);
    expect(t.until - Date.now()).toBeGreaterThan(COOK_MINUTES[cosmeticFood.grade] * 60_000 - 5_000);
    expect(t.state.food).toEqual(before.food);
    expect(t.state.xp).toBe(before.stat.xp);
    // 받은 뒤 꾸미기 증서도 (먹기와 같다)
    const cg = await verifyGrant(env.joinSecret(), t.grant!);
    expect(cg?.kind === "cook" && cg.ck.map((x) => x.i).sort()).toEqual([...want].sort());

    // 두 번째는 이미 받았어요, 나눈 사람 자신은 못 받는다
    expect(await errOf(await take(b, g.id))).toMatchObject({ code: "SHARE_DUP", message: "이미 받았어요." });
    expect((await errOf(await take(a, g.id))).code).toBe("SHARE_SELF");
  });

  it("다섯 명까지만, 멀거나 다른 채널·실내·위치 모름이면 못 받는다", async () => {
    const giver = await newVisitor();
    const near = await Promise.all(Array.from({ length: COOK_SHARE_MAX + 1 }, () => newVisitor()));
    const [far, other, inside, ghost] = [await newVisitor(), await newVisitor(), await newVisitor(), await newVisitor()];
    const map: Record<string, PeerWhere | undefined> = {
      [giver.id]: at(fire.x, fire.y),
      [far.id]: at(fire.x + fire.r + 200, fire.y),
      [other.id]: at(fire.x, fire.y, { ch: 2 }),
      [inside.id]: at(fire.x, fire.y, { away: true, place: "house" }),
    };
    for (const v of near) map[v.id] = at(fire.x - 5, fire.y);
    place(map);
    const g = await offerId((await eat(giver, cosmeticFood.id)).share!);
    for (const v of [far, other, inside, ghost]) expect(await errOf(await take(v, g.id))).toMatchObject({ code: "SHARE_FAR", message: "모닥불 가까이에서만 받을 수 있어요." });
    for (const v of near.slice(0, COOK_SHARE_MAX)) expect((await take(v, g.id)).status).toBe(200);
    expect(await errOf(await take(near[COOK_SHARE_MAX], g.id))).toMatchObject({ code: "SHARE_FULL", message: "이미 다 나눠 먹었어요." });
  });

  it("시간이 지나면 못 받는다", async () => {
    const [a, b] = [await newVisitor(), await newVisitor()];
    place({ [a.id]: at(fire.x, fire.y), [b.id]: at(fire.x, fire.y) });
    const g = await offerId((await eat(a, cosmeticFood.id)).share!);
    const t0 = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(t0 + COOK_SHARE_MS + 1);
    expect(await errOf(await take(b, g.id))).toMatchObject({ code: "SHARE_GONE", message: "시간이 지났어요." });
  });

  it("나눔이 없는 경우: 모닥불에서 멂·그릴·탄 요리·꾸미기 없는 요리·위치 모름·30초 안 두 번째", async () => {
    const a = await newVisitor();
    const spy = place({ [a.id]: at(fire.x + fire.r + 300, fire.y) });
    expect((await eat(a, cosmeticFood.id)).share).toBeUndefined();
    const grill = COOK_SPOTS.find((s) => s.kind === "grill")!;
    spy.mockResolvedValue({ [a.id]: at(grill.x, grill.y, { map: "camp" }) });
    expect((await eat(a, cosmeticFood.id)).share).toBeUndefined();
    spy.mockResolvedValue({ [a.id]: at(fire.x, fire.y) });
    expect((await eat(a, burntIdOf(cosmeticFood.id))).share).toBeUndefined();
    if (fnOnlyFood) expect((await eat(a, fnOnlyFood.id)).share).toBeUndefined();
    spy.mockResolvedValue(null);
    expect((await eat(a, cosmeticFood.id)).share).toBeUndefined();
    spy.mockResolvedValue({ [a.id]: at(camp.x, camp.y, { map: "camp" }) });
    expect((await eat(a, cosmeticFood.id)).share).toBeTruthy();
    expect((await eat(a, cosmeticFood.id)).share).toBeUndefined(); // 30초 안
  });

  it("12/3 촌캉스 아궁이: 분양 안 된 터·터 밖에서는 나눔 없음, 분양된 터 안 아궁이에서만 나눈다", async () => {
    const ag = COOK_SPOTS.find((s) => s.lot === 15)!;
    const lot = campLotByNo(15)!;
    const [a, b, owner] = [await newVisitor(), await newVisitor(), await newVisitor()];
    // 분양 안 됨 (아궁이 그림·불이 없는 빈 터) → 나눔 없음
    place({ [a.id]: at(ag.x, ag.y, { map: "camp" }) });
    expect((await eat(a, cosmeticFood.id)).share).toBeUndefined();
    // 분양됨 (주인은 누구든) → 터 안 아궁이 앞에서는 나눈다
    const real = getHouseStore().village.bind(getHouseStore());
    vi.spyOn(getHouseStore(), "village").mockImplementation(async (ch, zone) => (ch === 1 && zone === "camp" ? [{ id: `c${owner.id}`, lot: 15, hidden: false, zone: "camp" } as HouseRecord] : real(ch, zone)));
    expect((await eat(a, cosmeticFood.id)).share).toBeTruthy();
    // 아궁이 반경 여유 안이지만 터 밖(울타리 아래 길) → 나눔 없음
    const outside = at(ag.x, lot.y + lot.h + 6, { map: "camp" });
    expect(Math.hypot(outside.x - ag.x, outside.y - ag.y)).toBeLessThanOrEqual(ag.r + 28 + 40);
    expect(await agungiShareOk(ag, outside)).toBe(false);
    // 다른 채널(그 채널에선 빈 터) → 나눔 없음
    place({ [b.id]: at(ag.x, ag.y, { map: "camp", ch: 2 }) });
    expect((await eat(b, cosmeticFood.id)).share).toBeUndefined();
    // 일반 모닥불은 분양과 상관없다
    expect(await agungiShareOk(camp, at(camp.x, camp.y, { map: "camp" }))).toBe(true);
  });

  it("나눔 저장소가 터져도 먹기는 된다", async () => {
    const a = await newVisitor();
    place({ [a.id]: at(fire.x, fire.y) });
    vi.spyOn(MemoryShareStore.prototype, "claimGiver").mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(shareStore()).toBeInstanceOf(MemoryShareStore);
    const r = await eat(a, cosmeticFood.id);
    expect(r.share).toBeUndefined();
    expect(r.added.length).toBeGreaterThan(0);
  });
});
