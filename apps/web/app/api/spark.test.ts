import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { BUBBLE_THEMES, BUBBLE_THEME_TERM_MS, bubbleThemeOfLook, isPermanentUntil, isShopListed, itemById, PERMANENT_UNTIL, sanitizeLook } from "@tomb/protocol";
import { SPARK_SHOP } from "@/game/world/sparkLayout";
import { sparkGoods, sparkNear } from "@/lib/sparkShop/catalog";
import type { SparkStatus } from "@/lib/sparkShop/service";
import { getStyleStore } from "@/lib/store/style";
import * as spark from "./spark/route";
import { kstDay } from "@/lib/store/accounts";
import { getAccounts } from "@/lib/store";
import { resellKindBlock } from "@/lib/resell";
import { ShopBuySchema } from "@/lib/validate";
import * as session from "./session/route";


beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});

type Visitor = { cookie: string; ip: string; id: string };
let seq = 0;
const req = (path: string, v: Visitor, body?: unknown) =>
  new NextRequest(`http://localhost${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie: v.cookie, "x-forwarded-for": v.ip, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function newVisitor(points = 300_000): Promise<Visitor> {
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = { cookie, ip: `10.96.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
  await getAccounts().earn(v.id, "flower", kstDay());
  await getAccounts().adjustPoints(v.id, points);
  return v;
}
const pts = async (id: string) => (await getAccounts().get(id, kstDay(), Date.now())).points;
const near = (dx = 0) => ({ at: "village", x: SPARK_SHOP.x + dx, y: SPARK_SHOP.y + 6 });
const untilOf = async (v: Visitor, id: string) => {
  const s = (await (await spark.GET(req("/api/spark", v))).json()) as SparkStatus;
  return s.items.find((r) => r.id === id)!.until;
};

// 12/17 반짝 공방 말풍선 테마 (lib/sparkShop): 7일 기간제 · 다시 사면 연장 · 반짝 씨 가까이에서만 · 잡화점으로는 못 산다 · 되팔기 없음
describe("12/17 반짝 공방", () => {
  it("말풍선 테마 18종, 기획서 값 그대로 (일반 8,000 · 고급 12,000 · 희귀 18,000 · 전설 30,000)", () => {
    expect(BUBBLE_THEMES).toHaveLength(18);
    const want = { common: 8000, fine: 12000, rare: 18000, legend: 30000 };
    for (const r of BUBBLE_THEMES) {
      expect(r.price).toBe(want[r.grade]);
      const it = itemById(r.id)!;
      expect([it.kind, it.slot, it.price, it.spark]).toEqual(["cosmetic", "bubble", r.price, true]);
    }
    expect(BUBBLE_THEMES.filter((r) => r.grade === "common").map((r) => r.theme)).toEqual(["cloud", "letter", "sticky", "messenger"]);
    expect(sparkGoods().filter((g) => g.id.startsWith("bt_"))).toHaveLength(18);
  });

  it("자리 판정: 마을 반짝 씨 가까이만", () => {
    expect(sparkNear({ map: "village", x: SPARK_SHOP.x, y: SPARK_SHOP.y })).toBe(true);
    expect(sparkNear({ map: "village", x: SPARK_SHOP.x + 200, y: SPARK_SHOP.y })).toBe(false);
    expect(sparkNear({ map: "sea", x: SPARK_SHOP.x, y: SPARK_SHOP.y })).toBe(false);
    expect(sparkNear(null)).toBe(false);
  });

  it("사면 10일 · 다시 사면 10일 연장 · 포인트 차감 · 영구 아님", async () => {
    const v = await newVisitor();
    const p0 = await pts(v.id);
    const t0 = Date.now();
    const res = await spark.POST(req("/api/spark", v, { id: "bt_neon", ...near() }));
    expect(res.status).toBe(200);
    expect(await pts(v.id)).toBe(p0 - 30_000);
    const u1 = (await untilOf(v, "bt_neon"))!;
    expect(u1).toBeGreaterThanOrEqual(t0 + BUBBLE_THEME_TERM_MS);
    expect(u1).toBeLessThan(t0 + BUBBLE_THEME_TERM_MS + 60_000);
    expect(isPermanentUntil(u1)).toBe(false);
    expect((await spark.POST(req("/api/spark", v, { id: "bt_neon", ...near() }))).status).toBe(200);
    expect(await untilOf(v, "bt_neon")).toBe(u1 + BUBBLE_THEME_TERM_MS);
    expect(await pts(v.id)).toBe(p0 - 60_000);
  });

  it("멀면 403 · 없는 물건 400 · 모자라면 409 · 이미 영구면 409", async () => {
    const v = await newVisitor(10_000);
    expect((await spark.POST(req("/api/spark", v, { id: "bt_cloud", ...near(300) }))).status).toBe(403);
    expect((await spark.POST(req("/api/spark", v, { id: "bt_cloud" }))).status).toBe(403);
    expect((await spark.POST(req("/api/spark", v, { id: "hat_crown", ...near() }))).status).toBe(400);
    expect((await spark.POST(req("/api/spark", v, { id: "bt_gold", ...near() }))).status).toBe(409);
    expect(await getStyleStore(getAccounts()).buyPermanent(v.id, "bt_cloud", "bubble", 0, PERMANENT_UNTIL, "gift:t", Date.now())).toBe("ok");
    expect((await spark.POST(req("/api/spark", v, { id: "bt_cloud", ...near() }))).status).toBe(409);
  });

  it("잡화점으로는 못 사고 · 되팔 수 없다 · 상점 목록에 없다", () => {
    for (const r of BUBBLE_THEMES) {
      expect(ShopBuySchema.safeParse({ itemId: r.id }).success).toBe(false);
      expect(resellKindBlock(r.id)).not.toBeNull();
      expect(isShopListed(itemById(r.id)!)).toBe(false);
    }
  });

  it("착용 목록에 실려 다른 사람에게 간다 (sanitizeLook이 남긴다 · 칸 하나에 하나)", () => {
    expect(sanitizeLook(["hat_crown", "bt_neon", "bt_gold", "np_star"])).toEqual(["hat_crown", "bt_neon", "np_star"]);
    expect(bubbleThemeOfLook(sanitizeLook(["bt_retro", "nc_sky"]))).toBe("bt_retro");
    expect(bubbleThemeOfLook(["hat_crown"])).toBeNull();
  });
});
