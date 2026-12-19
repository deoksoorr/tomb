import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ITEMS, isShopListed, permanentPrice, SELECT_WAVE2_IDS, type ItemDef } from "@tomb/protocol";
import { kstDay } from "@/lib/store/accounts";
import { getAccounts } from "@/lib/store";
import { ShopBuySchema } from "@/lib/validate";
import { PermanentBuySchema } from "@/lib/dye/schemas";
import { SUNKEN_POOL } from "@/lib/forage/sunken";
import { CHEST_COSMETICS } from "@/lib/rpg/setGearRoll";
import { COSMETIC_DROPS } from "@/lib/rpg/catalog";
import * as buy from "./shop/buy/route";
import * as permanent from "./shop/permanent/route";
import * as session from "./session/route";

// 11/29 한정 물건 새는 길 막기 (붕어빵 수레 한정 코디를 잡화점 하루권으로 살 수 있던 사건).
// 카탈로그의 모든 한정 표시(staff·champ·chair·quest·urgent·ghost·event·invite·stargaze·raft·farm(12/9)·alley·select·seasonSet·petShop)와
// 상점에서 내린 종류(펫·폭죽·확성기·해금·상자)는 잡화점 하루권(/api/shop/buy)·영구(/api/shop/permanent) 어디로도 살 수 없어야 한다.
// 새 표시를 ItemDef에 붙이면 아래 KNOWN_KEYS에 분류해야 이 테스트가 통과한다 (분류를 빠뜨려 또 새는 일이 없게).

/** 사는 길을 막아야 하는 한정 표시 */
const RESTRICTED_KEYS = ["staff", "champ", "chair", "quest", "urgent", "ghost", "event", "invite", "stargaze", "raft", "farm", "alley", "select", "seasonSet", "petShop", "story", "deepRace", "boutique", "spark"] as const;
/** 한정과 상관없는 표시 (모양·값·설명) */
const PLAIN_KEYS = ["id", "kind", "name", "desc", "price", "slot", "durationMs", "power", "dye", "grade", "unlock", "body", "noDye", "alleySet", "selectSet", "boutiqueSet", "tierPrice"] as const;
const KNOWN_KEYS = new Set<string>([...RESTRICTED_KEYS, ...PLAIN_KEYS]);

const restrictedBy = (it: ItemDef): string | null => {
  for (const k of RESTRICTED_KEYS) if (it[k] !== undefined) return k;
  if (it.slot === "pet") return "pet";
  if (it.kind === "firework" || it.kind === "megaphone" || it.kind === "unlock" || it.kind === "box") return it.kind;
  return null;
};

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});

type Visitor = { cookie: string; ip: string; id: string };
let seq = 0;
async function newVisitor(points = 1_000_000): Promise<Visitor> {
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = { cookie, ip: `10.93.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
  await getAccounts().earn(v.id, "flower", kstDay());
  await getAccounts().adjustPoints(v.id, points);
  return v;
}
const post = (path: string, v: Visitor, body: unknown) =>
  new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { cookie: v.cookie, "x-forwarded-for": v.ip, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const pts = async (id: string) => (await getAccounts().get(id, kstDay(), Date.now())).points;

describe("11/29 한정 물건은 잡화점으로 못 산다", () => {
  it("카탈로그의 모든 표시가 분류돼 있다 (새 표시를 붙이면 RESTRICTED_KEYS나 PLAIN_KEYS에 넣는다)", () => {
    const unknown = new Set<string>();
    for (const it of ITEMS) for (const k of Object.keys(it)) if (!KNOWN_KEYS.has(k)) unknown.add(k);
    expect([...unknown]).toEqual([]);
  });

  it("한정 표시가 붙은 물건은 상점 목록에 없고, 하루권·영구 어느 쪽 검사도 통과하지 못한다", () => {
    const leaks: string[] = [];
    for (const it of ITEMS) {
      const why = restrictedBy(it);
      if (!why) continue;
      if (isShopListed(it)) leaks.push(`${it.id}(${why}): 상점 목록`);
      if (ShopBuySchema.safeParse({ itemId: it.id }).success) leaks.push(`${it.id}(${why}): /api/shop/buy`);
      // 운영자 전용은 영구 값 0으로 검사를 지나지만 라우트가 운영자인지 본다 (아래 라우트 테스트)
      if (!it.staff && PermanentBuySchema.safeParse({ itemId: it.id }).success) leaks.push(`${it.id}(${why}): /api/shop/permanent`);
      if (!it.staff && permanentPrice(it.id) !== null) leaks.push(`${it.id}(${why}): permanentPrice`);
    }
    expect(leaks).toEqual([]);
  });

  it("잡화점 하루권은 상점 목록의 물건과 묘비 꾸미기만 (그 밖의 것은 모두 거절)", () => {
    const sold = ITEMS.filter((it) => ShopBuySchema.safeParse({ itemId: it.id }).success);
    expect(sold.length).toBeGreaterThan(0);
    for (const it of sold) expect(isShopListed(it) || it.kind === "decor").toBe(true);
  });

  it("물에 빠진 꾸미기·사냥 상자·사냥 드롭 꾸미기 목록에도 한정 물건이 없다", () => {
    const pools: Record<string, readonly string[]> = {
      sunken: SUNKEN_POOL.map((i) => i.id),
      chest: CHEST_COSMETICS.map((i) => i.id),
      drops: COSMETIC_DROPS,
    };
    const leaks: string[] = [];
    for (const [name, ids] of Object.entries(pools))
      for (const id of ids) {
        const it = ITEMS.find((i) => i.id === id)!;
        const why = restrictedBy(it);
        if (why) leaks.push(`${name}: ${id}(${why})`);
      }
    expect(leaks).toEqual([]);
  });

  it("셀렉트숍 2차 물건은 모두 select 표시가 있다 (열리기 전에도 잡화점으로 새지 않게)", () => {
    for (const id of SELECT_WAVE2_IDS) expect(ITEMS.find((i) => i.id === id)?.select).toBe(true);
  });

  it("한정 표시마다 대표 하나씩: 라우트가 거절하고 포인트는 그대로", async () => {
    const reps = new Map<string, ItemDef>();
    for (const it of ITEMS) {
      const why = restrictedBy(it);
      if (why && !reps.has(why)) reps.set(why, it);
    }
    for (const k of RESTRICTED_KEYS) expect(reps.has(k), `카탈로그에 ${k} 물건이 없어요`).toBe(true);
    const v = await newVisitor();
    const before = await pts(v.id);
    for (const [why, it] of reps) {
      const b = await buy.POST(post("/api/shop/buy", v, { itemId: it.id }));
      expect(b.status, `buy ${it.id}(${why})`).toBe(400);
      if (it.kind === "cosmetic") {
        const p = await permanent.POST(post("/api/shop/permanent", v, { itemId: it.id }));
        // 운영자 전용은 403 (운영자가 아니면), 나머지는 400
        expect(p.status, `permanent ${it.id}(${why})`).toBe(it.staff ? 403 : 400);
      }
    }
    expect(await pts(v.id)).toBe(before);
  });

  it("붕어빵 수레 한정 전부: 하루권·영구 모두 거절 (11/29 사건 그대로)", async () => {
    const v = await newVisitor();
    const before = await pts(v.id);
    for (const it of ITEMS.filter((i) => i.alley || i.select)) {
      expect((await buy.POST(post("/api/shop/buy", v, { itemId: it.id }))).status, it.id).toBe(400);
      expect((await permanent.POST(post("/api/shop/permanent", v, { itemId: it.id }))).status, it.id).toBe(400);
    }
    expect(await pts(v.id)).toBe(before);
    const inv = (await getAccounts().get(v.id, kstDay(), Date.now())).inventory;
    expect(Object.keys(inv ?? {})).toEqual([]);
  });
});
