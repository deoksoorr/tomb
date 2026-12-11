import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DECK_ONLY_MSG } from "@/lib/cooking/catalog";
import { dice } from "@/lib/cooking/service";
import type { CookResponse } from "@/lib/cooking/types";
import { getForageStore } from "@/lib/forage/store";
import { kstDay } from "@/lib/store/accounts";
import * as session from "../session/route";
import * as make from "./make/route";

// 12/10 선상 요리: 요트 「선상 그릴」(where deck)에서만 — 다른 곳이면 재료를 쓰지 않고 거절 (정체불명 죽으로 빼앗지 않는다).
// 로컬 구성이라 실시간 서버 위치를 모른다 → 자리 확인은 막지 않고 지나간다 (spot.ts failOpen — 자리 판정은 lib/cooking/openSeaCook.test)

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
  return { cookie, ip: `10.41.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
async function give(v: Visitor, items: Record<string, number>) {
  const list = Object.entries(items).flatMap(([id, n]) => Array.from({ length: n }, () => ({ id, size: 0 })));
  await getForageStore().grant(v.id, kstDay(), "gather", list, 99);
}
const bag = async (v: Visitor) => (await getForageStore().snapshot(v.id, kstDay(), 1)).bag;
const cookAt = (v: Visitor, where: string, items: string[], extra: object = {}) => make.POST(call("/api/cook/make", v, { items, where, ...extra }));

describe("선상 요리 (12/10)", () => {
  it("모닥불에서 선상 요리 재료를 넣으면 409 DECK_ONLY, 재료는 그대로", async () => {
    const v = await newVisitor();
    await give(v, { os_squid: 3, o_coal: 1 });
    const res = await cookAt(v, "bonfire", ["os_squid", "o_coal"]);
    expect(res.status).toBe(409);
    const e = (await res.json()) as { error: { code: string; message: string } };
    expect(e.error).toMatchObject({ code: "DECK_ONLY", message: DECK_ONLY_MSG });
    expect(await bag(v)).toMatchObject({ os_squid: 3, o_coal: 1 });
  });

  it("선상 그릴(deck)에서는 만들어진다 (기본 90%)", async () => {
    const v = await newVisitor();
    await give(v, { os_squid: 3, o_coal: 1 });
    vi.spyOn(dice, "roll").mockReturnValueOnce(0.5).mockReturnValueOnce(0.5);
    const res = await cookAt(v, "deck", ["os_squid", "o_coal"]);
    expect(res.status).toBe(200);
    const r = (await res.json()) as CookResponse;
    expect(r.recipe).toBe("r_squidbutter");
    expect(r.state.food.r_squidbutter).toBe(1);
  });

  it("선상 요리가 아닌 먼바다 요리는 어디서나 (모닥불에서 꽁치 소금구이)", async () => {
    const v = await newVisitor();
    await give(v, { os_saury: 3, o_seasalt: 1 });
    vi.spyOn(dice, "roll").mockReturnValueOnce(0.5).mockReturnValueOnce(0.5);
    const res = await cookAt(v, "bonfire", ["os_saury", "o_seasalt"]);
    expect(res.status).toBe(200);
    expect(((await res.json()) as CookResponse).recipe).toBe("r_saurysalt");
  });
});
