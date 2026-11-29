import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as carts from "@/app/api/admin/carts/route";
import { bungeoUpcoming } from "./bungeo/schedule";
import { addDays } from "./gameDay";
import { loadAdminCarts } from "./adminCarts";
import { SELECT_FIRST_DAY, selectSlotOf, type SelectSlot } from "./selectShop/schedule";
import { setDevForcedSpot } from "./selectShop/service";

// 11/29 관리자 대시보드 비밀 수레 카드 (GET /api/admin/carts — 관리자만)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS", "ADMIN_KEY"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => setDevForcedSpot(null));

function firstSelect(): SelectSlot {
  for (let d = SELECT_FIRST_DAY; ; d = addDays(d, 1)) {
    const s = selectSlotOf(d);
    if (s) return s;
  }
}

describe("11/29 관리자 비밀 수레 카드", () => {
  it("관리자 키 없으면 401, 있으면 셀렉트숍·붕어빵 수레 둘 다", async () => {
    const no = await carts.GET(new NextRequest("http://localhost/api/admin/carts", { headers: { "x-forwarded-for": "10.77.0.1" } }));
    expect(no.status).toBe(401);
    expect(await no.text()).not.toMatch(/opensAt|spot/);
    const ok = await carts.GET(new NextRequest("http://localhost/api/admin/carts", { headers: { "x-admin-key": "dev-admin", "x-forwarded-for": "127.0.0.1" } }));
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as ReturnType<typeof loadAdminCarts>;
    expect(body.select).toHaveProperty("next");
    expect(body.bungeo).toHaveProperty("next");
  });

  it("셀렉트숍: 열기 전엔 next = 그 회차, 열린 동안엔 open = 그 회차 · next = 다음 회차", () => {
    const s = firstSelect();
    const before = loadAdminCarts(s.opensAt - 60_000);
    expect(before.select.open).toBeNull();
    expect(before.select.next).toEqual({ day: s.day, opensAt: s.opensAt, closesAt: s.closesAt, map: s.spot.map, spot: s.spot.name });
    const during = loadAdminCarts(s.opensAt + 60_000);
    expect(during.select.open).toMatchObject({ day: s.day, map: s.spot.map, spot: s.spot.name, closesAt: s.closesAt });
    expect(during.select.next!.opensAt).toBeGreaterThan(s.closesAt);
  });

  it("붕어빵 수레: 열린 밤엔 open, next는 그다음 회차", () => {
    const b = bungeoUpcoming(Date.UTC(2026, 11, 1), 2);
    const during = loadAdminCarts(b[0].opensAt + 60_000);
    expect(during.bungeo.open).toMatchObject({ day: b[0].day, spot: b[0].spot, map: b[0].map });
    expect(during.bungeo.next).toMatchObject({ day: b[1].day });
    expect(loadAdminCarts(b[0].opensAt - 60_000).bungeo).toMatchObject({ open: null, next: { day: b[0].day } });
  });

  it("셀렉트숍 개발 강제 열기도 지금 회차로 보인다", () => {
    const s = firstSelect();
    setDevForcedSpot("cForest");
    expect(loadAdminCarts(s.opensAt - 5 * 3_600_000).select.open).toMatchObject({ map: "camp", spot: "좌대 매표소 뒤 숲속 공터" });
  });
});
