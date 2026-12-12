import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { BOUTIQUE_BODIES, BOUTIQUE_PET_ROWS, boutiqueIds, boutiquePrice, isPermanentUntil, isRideablePet, itemById, petPrice, rideSpeed } from "@tomb/protocol";
import { kstDay } from "@/lib/store/accounts";
import { getAccounts } from "@/lib/store";
import { BOUTIQUE_SPOTS, boutiqueGoods, boutiqueNear } from "@/lib/boutique/catalog";
import type { BoutiqueStatus } from "@/lib/boutique/service";
import { resellKindBlock } from "@/lib/resell";
import { ShopBuySchema } from "@/lib/validate";
import * as boutique from "./boutique/route";
import * as session from "./session/route";

// 12/12 하이엔드 코디 부티크 (바닷가 「마리나 부티크」 · 캠핑장 「트레일 부티크」 — lib/boutique). 영구 구매 경로 그대로:
// 그 맵 상인 가까이에서만 · 그 부티크 물건만 · 포인트 차감 · 이미 가지면 다시 못 산다 · 모자라면 못 산다 · 잡화점으로는 못 산다 · 되팔기 없음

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
  const v = { cookie, ip: `10.95.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
  await getAccounts().earn(v.id, "flower", kstDay());
  await getAccounts().adjustPoints(v.id, points);
  return v;
}
const pts = async (id: string) => (await getAccounts().get(id, kstDay(), Date.now())).points;
const near = (map: "sea" | "camp", dx = 0) => ({ at: BOUTIQUE_SPOTS[map].map, x: BOUTIQUE_SPOTS[map].x + dx, y: BOUTIQUE_SPOTS[map].y + 6 });

describe("12/12 하이엔드 코디 부티크", () => {
  it("판매 목록: 그 맵 외형 셋 · 펫·탈것 15 · 오라·발자국 일곱 · 코디 35점 (한 벌 여섯 묶음 + 낱개), 값 = 영구 값 · 외형 50,000P (문어 60,000P)", () => {
    for (const map of ["sea", "camp"] as const) {
      const g = boutiqueGoods(map);
      expect(g.filter((r) => r.kind === "cosmetic").map((r) => r.id).sort()).toEqual(boutiqueIds(map).sort());
      expect(boutiqueIds(map).length).toBe(57);
      // 12/12 펫·탈것 15 (펫 9 · 탈것 6) — 외형 바로 뒤 묶음, 표 순서 그대로
      expect(g.slice(3, 18).map((r) => [r.group, r.id])).toEqual(BOUTIQUE_PET_ROWS.filter((p) => p.map === map).map((p) => ["펫·탈것", p.id]));
      expect(g.filter((r) => r.group === "오라·발자국").length).toBe(7);
      expect(g.filter((r) => r.kind === "body").map((r) => [r.id, r.price])).toEqual(BOUTIQUE_BODIES.filter((b) => b.map === map).map((b) => [b.id, b.price]));
      expect(g.slice(0, 3).every((r) => r.group === "외형")).toBe(true);
      expect(new Set(g.map((r) => r.group)).size).toBe(10);
      for (const r of g) if (r.kind === "cosmetic") expect(r.price, r.id).toBe(boutiquePrice(r.id));
    }
    expect(boutiqueNear("sea", { map: "sea", x: BOUTIQUE_SPOTS.sea.x, y: BOUTIQUE_SPOTS.sea.y })).toBe(true);
    expect(boutiqueNear("sea", { map: "camp", x: BOUTIQUE_SPOTS.sea.x, y: BOUTIQUE_SPOTS.sea.y })).toBe(false);
    expect(boutiqueNear("camp", { map: "camp", x: BOUTIQUE_SPOTS.camp.x + 400, y: BOUTIQUE_SPOTS.camp.y })).toBe(false);
  });

  it("상인 가까이에서 영구로 사고 포인트가 빠진다 · 이미 가지면 409 · 다른 맵·먼 자리·다른 부티크 물건은 못 산다", async () => {
    const v = await newVisitor();
    const st = (await (await boutique.GET(req("/api/boutique?map=sea", v))).json()) as BoutiqueStatus;
    expect(st.items.length).toBe(60);
    expect(st.items.every((r) => !r.owned)).toBe(true);
    const before = await pts(v.id);
    const r = await boutique.POST(req("/api/boutique", v, { map: "sea", id: "hs_linen", ...near("sea") }));
    expect(r.status).toBe(200);
    expect(before - (await pts(v.id))).toBe(30_000);
    const me = await getAccounts().get(v.id, kstDay(), Date.now());
    expect([...me.equipped, ...me.stash].some((e) => e.itemId === "hs_linen" && isPermanentUntil(e.until))).toBe(true);
    const st2 = (await (await boutique.GET(req("/api/boutique?map=sea", v))).json()) as BoutiqueStatus;
    expect(st2.items.find((x) => x.id === "hs_linen")?.owned).toBe(true);
    // 두 번째는 막는다 (포인트 그대로)
    const again = await boutique.POST(req("/api/boutique", v, { map: "sea", id: "hs_linen", ...near("sea") }));
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: { code: string } }).error.code).toBe("ALREADY_OWNED");
    expect(before - (await pts(v.id))).toBe(30_000);
    // 캠핑장 상인 자리에서 바닷가 물건 · 바닷가에서 캠핑장 물건 · 먼 자리 · 자리 없음
    for (const body of [
      { map: "sea", id: "hs_rash", ...near("camp") },
      { map: "sea", id: "hc_shell", ...near("sea") },
      { map: "camp", id: "hs_rash", ...near("camp") },
      { map: "sea", id: "hs_rash", ...near("sea", 300) },
      { map: "sea", id: "hs_rash" },
      { map: "sea", id: "hat_beanie", ...near("sea") },
    ]) {
      const res = await boutique.POST(req("/api/boutique", v, body));
      expect(res.status, JSON.stringify(body)).toBeGreaterThanOrEqual(400);
    }
    expect(before - (await pts(v.id))).toBe(30_000);
    // 캠핑장은 캠핑장 상인에게서
    expect((await boutique.POST(req("/api/boutique", v, { map: "camp", id: "hc_tmug", ...near("camp") }))).status).toBe(200);
    expect(before - (await pts(v.id))).toBe(45_000);
  });

  it("외형: 상인 가까이에서 사면 값이 빠지고 그 모습으로 바뀌며 소장 · 다시 못 산다 · 다른 맵 외형은 못 산다", async () => {
    const v = await newVisitor();
    const before = await pts(v.id);
    expect((await boutique.POST(req("/api/boutique", v, { map: "camp", id: "otter", ...near("camp") }))).status).toBe(400);
    const r = await boutique.POST(req("/api/boutique", v, { map: "sea", id: "octo", ...near("sea") }));
    expect(r.status).toBe(200);
    expect(before - (await pts(v.id))).toBe(60_000);
    const me = await getAccounts().get(v.id, kstDay(), Date.now());
    expect(me.body).toBe("octo");
    const st = (await (await boutique.GET(req("/api/boutique?map=sea", v))).json()) as BoutiqueStatus;
    expect(st.items.find((x) => x.id === "octo")?.owned).toBe(true);
    expect((await boutique.POST(req("/api/boutique", v, { map: "sea", id: "octo", ...near("sea") }))).status).toBe(409);
    // 오라도 같은 길 (영구)
    expect((await boutique.POST(req("/api/boutique", v, { map: "sea", id: "hs_aura_sunset", ...near("sea") }))).status).toBe(200);
    expect(before - (await pts(v.id))).toBe(100_000);
  });

  it("12/12 펫·탈것 30종: 값 = 표 값 (펫 10,000~20,000P · 탈것 25,000~45,000P · 맵 대표 60,000P) · 영구 · 타는 펫 속도 1.35 이하 · 사육사에게서 안 판다", () => {
    expect(BOUTIQUE_PET_ROWS.length).toBe(30);
    for (const map of ["sea", "camp"] as const) {
      const rows = BOUTIQUE_PET_ROWS.filter((r) => r.map === map);
      expect(rows.filter((r) => !r.ride).length).toBe(9);
      expect(rows.filter((r) => r.ride).length).toBe(6);
      expect(rows.filter((r) => r.value === 60_000).length).toBe(1);
    }
    for (const r of BOUTIQUE_PET_ROWS) {
      const it = itemById(r.id)!;
      expect([it.slot, it.boutique, it.kind], r.id).toEqual(["pet", r.map, "cosmetic"]);
      expect(boutiquePrice(r.id), r.id).toBe(r.value);
      if (r.ride) {
        expect(r.value === 60_000 || (r.value >= 25_000 && r.value <= 45_000), r.id).toBe(true);
        expect(isRideablePet(r.id), r.id).toBe(true);
        expect(rideSpeed(r.id), r.id).toBeLessThanOrEqual(1.35);
      } else {
        expect(r.value >= 10_000 && r.value <= 20_000, r.id).toBe(true);
        expect(isRideablePet(r.id), r.id).toBe(false);
      }
      expect(petPrice(r.id), r.id).toBeNull();
    }
  });

  it("12/12 펫·탈것: 상인 가까이에서 영구로 사고 · 다시 못 사고 · 다른 맵 상인에게선 못 산다", async () => {
    const v = await newVisitor();
    const before = await pts(v.id);
    expect((await boutique.POST(req("/api/boutique", v, { map: "camp", id: "mr_turtle", ...near("camp") }))).status).toBe(400);
    expect((await boutique.POST(req("/api/boutique", v, { map: "sea", id: "mr_turtle", ...near("sea", 300) }))).status).toBe(403);
    expect(await pts(v.id)).toBe(before);
    expect((await boutique.POST(req("/api/boutique", v, { map: "sea", id: "mr_turtle", ...near("sea") }))).status).toBe(200);
    expect(before - (await pts(v.id))).toBe(60_000);
    const me = await getAccounts().get(v.id, kstDay(), Date.now());
    expect([...me.equipped, ...me.stash].some((e) => e.itemId === "mr_turtle" && isPermanentUntil(e.until))).toBe(true);
    const again = await boutique.POST(req("/api/boutique", v, { map: "sea", id: "mr_turtle", ...near("sea") }));
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: { code: string } }).error.code).toBe("ALREADY_OWNED");
    expect((await boutique.POST(req("/api/boutique", v, { map: "camp", id: "tp_tit", ...near("camp") }))).status).toBe(200);
    expect(before - (await pts(v.id))).toBe(80_000);
    const st = (await (await boutique.GET(req("/api/boutique?map=camp", v))).json()) as BoutiqueStatus;
    expect(st.items.find((x) => x.id === "tp_tit")?.owned).toBe(true);
  });

  it("포인트가 모자라면 409 NOT_ENOUGH_POINTS · 포인트 그대로", async () => {
    const v = await newVisitor(0);
    const before = await pts(v.id);
    const r = await boutique.POST(req("/api/boutique", v, { map: "camp", id: "hc_shell", ...near("camp") }));
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe("NOT_ENOUGH_POINTS");
    expect(await pts(v.id)).toBe(before);
  });

  it("잡화점으로는 못 사고(하루짜리 포함) 되팔지도 않는다", () => {
    for (const id of [...boutiqueIds("sea"), ...boutiqueIds("camp")]) {
      expect(ShopBuySchema.safeParse({ itemId: id }).success, id).toBe(false);
      expect(resellKindBlock(id), id).toBeTruthy();
      expect(itemById(id)?.boutique).toBeTruthy();
    }
  });
});
