import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getAccounts } from "@/lib/store";
import type { ApiError } from "@/lib/types";
import { getRpgStore } from "@/lib/rpg/store";
import * as adminGifts from "./admin/gifts/route";
import * as giftById from "./gifts/[id]/route";
import * as gifts from "./gifts/route";
import * as housingMe from "./housing/me/route";
import * as attend from "./me/attend/route";
import * as session from "./session/route";

// 12/12 관리자 선물 「모든 아이템」 라우트: 집 가구·사냥 물건은 받기 전에 자리부터 (집이 없거나 가방이 차면 409 — 선물은 그대로),
// 받으면 대기 칸을 거쳐 곧바로 집 가방·사냥 가방으로, 두 번은 못 받는다. 로컬 구성(Memory*)으로 라우트를 직접 부른다

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "3");
});

type Visitor = { cookie: string; ip: string; id: string };
let ipSeq = 0;
function call(path: string, opts: { method?: string; visitor?: Visitor; body?: unknown; admin?: boolean } = {}) {
  const headers: Record<string, string> = {};
  if (opts.visitor) Object.assign(headers, { cookie: opts.visitor.cookie, "x-forwarded-for": opts.visitor.ip });
  if (opts.admin) headers["x-admin-key"] = "dev-admin";
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
  return new NextRequest(`http://localhost${path}`, { method: opts.method ?? (body ? "POST" : "GET"), headers, body });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const bodyOf = async <T,>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const errOf = async (res: Response | Promise<Response>) => ((await (await res).json()) as ApiError).error.code;
async function newVisitor(): Promise<Visitor> {
  const res = await session.POST(call("/api/session", { method: "POST" }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = { cookie, ip: `10.8.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`, id: (await bodyOf<{ visitorId: string }>(res)).visitorId };
  await attend.POST(call("/api/me/attend", { visitor: v, body: {} }));
  return v;
}
const send = async (v: Visitor, items: unknown[]) => {
  const r = await adminGifts.POST(call("/api/admin/gifts", { admin: true, body: { target: v.id, note: "시험", items } }));
  expect(r.status).toBe(201);
  return (await bodyOf<{ gift: { id: string } }>(r)).gift.id;
};
const claim = (v: Visitor, id: string) => giftById.POST(call(`/api/gifts/${id}`, { method: "POST", visitor: v }), ctx(id));

describe("12/12 관리자 선물 모든 아이템 (라우트)", () => {
  it("집 가구: 집이 없으면 409 NO_HOUSE (선물은 그대로), 집을 분양받으면 받고 집 가방에 들어간다 · 두 번은 409", async () => {
    const v = await newVisitor();
    const id = await send(v, [{ itemId: "house:desk", count: 2 }, { itemId: "rpg:g:w_ruler", count: 1 }]);
    expect(await errOf(claim(v, id))).toBe("NO_HOUSE");
    const box = await bodyOf<{ gifts: { id: string; claimedAt: number | null }[] }>(gifts.GET(call("/api/gifts", { visitor: v })));
    expect(box.gifts.find((g) => g.id === id)?.claimedAt).toBeNull();
    await getAccounts().adjustPoints(v.id, 50_000);
    const made = await housingMe.POST(call("/api/housing/me", { visitor: v, body: { name: "시험집", intro: "", ch: 3 } }));
    expect(made.status).toBeLessThan(300);
    const ruler0 = (await getRpgStore().get(v.id)).inv.w_ruler ?? 0;
    const ok = await claim(v, id);
    expect(ok.status).toBe(200);
    const house = await bodyOf<{ inventory: Record<string, number> }>(housingMe.GET(call("/api/housing/me", { visitor: v })));
    expect(house.inventory.desk).toBe(2);
    expect((await getRpgStore().get(v.id)).inv.w_ruler).toBe(ruler0 + 1);
    expect(await errOf(claim(v, id))).toBe("ALREADY");
    expect((await getRpgStore().get(v.id)).inv.w_ruler).toBe(ruler0 + 1);
  });

  it("사냥 장비 가방이 차면 409 INVENTORY_FULL (선물은 그대로)", async () => {
    const v = await newVisitor();
    await getRpgStore().update(v.id, (s) => ({ state: { ...s, inv: { ...s.inv, w_ruler: 40 } }, result: null }));
    const id = await send(v, [{ itemId: "rpg:g:w_ruler", count: 1 }]);
    expect(await errOf(claim(v, id))).toBe("INVENTORY_FULL");
    const box = await bodyOf<{ gifts: { id: string; claimedAt: number | null }[] }>(gifts.GET(call("/api/gifts", { visitor: v })));
    expect(box.gifts.find((g) => g.id === id)?.claimedAt).toBeNull();
  });

  it("외형 선물을 받으면 내 정보의 소장 외형에 바로 들어간다", async () => {
    const v = await newVisitor();
    const id = await send(v, [{ itemId: "body:king", count: 1 }]);
    const r = await bodyOf<{ me: { bodies?: string[] } }>(claim(v, id));
    expect(r.me.bodies).toContain("king");
  });
});
