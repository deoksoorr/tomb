import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getForageStore } from "@/lib/forage/store";
import { kstDay } from "@/lib/store/accounts";
import { getTitleStats } from "@/lib/store/titleStats";
import { forgetTitles } from "@/lib/titlesServer";
import type { ApiError, TitlesResponse } from "@/lib/types";
import * as favsRoute from "./me/titles/favs/route";
import * as titles from "./me/titles/route";
import * as session from "./session/route";

// 12/17 칭호 즐겨찾기: 가진 칭호만 · 최대 3개 · 누른 순서 · 잃은 칭호는 저절로 빠진다
beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET"]) vi.stubEnv(k, "");
});

let ipSeq = 0;
type Visitor = { cookie: string; ip: string; visitorId: string };
const call = (path: string, v: Visitor, body?: unknown) =>
  new NextRequest(`http://localhost${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie: v.cookie, "x-forwarded-for": v.ip, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function newVisitor(): Promise<Visitor> {
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  return { cookie, ip: `10.27.0.${++ipSeq}`, visitorId: ((await res.json()) as { visitorId: string }).visitorId };
}
const get = async (v: Visitor) => (await (await titles.GET(call("/api/me/titles", v))).json()) as TitlesResponse;
const fav = (v: Visitor, id: string, on = true) => favsRoute.POST(call("/api/me/titles/favs", v, { id, on }));

async function collector(): Promise<{ v: Visitor; earned: string[] }> {
  const v = await newVisitor();
  await getForageStore().markDexTitles(v.visitorId, ["fish:50", "fish:100", "bug:50", "bug:100", "ore:50", "ore:100"], kstDay());
  forgetTitles(v.visitorId);
  return { v, earned: (await get(v)).earned };
}

describe("12/17 칭호 즐겨찾기", () => {
  it("누른 순서로 3개까지, 4번째는 거절 · 끄면 빠진다", async () => {
    const { v, earned } = await collector();
    expect(earned.length).toBeGreaterThanOrEqual(4);
    const six = earned.slice(0, 4).reverse();
    for (const id of six.slice(0, 3)) expect((await fav(v, id)).status).toBe(200);
    const full = await fav(v, six[3]);
    expect(full.status).toBe(409);
    expect(((await full.json()) as ApiError).error.code).toBe("FAV_FULL");
    expect((await get(v)).favs).toEqual(six.slice(0, 3));
    // 같은 걸 또 켜도 그대로, 끄면 빠지고 자리가 난다
    expect((await fav(v, six[0])).status).toBe(200);
    expect((await (await fav(v, six[1], false)).json()) as { favs: string[] }).toEqual({ favs: [six[0], ...six.slice(2, 3)] });
    expect((await fav(v, six[3])).status).toBe(200);
    expect((await get(v)).favs).toEqual([six[0], ...six.slice(2, 4)]);
  });

  it("없는 칭호·못 얻은 칭호는 거절", async () => {
    const v = await newVisitor();
    expect((await fav(v, "t_nope")).status).toBe(400);
    expect((await fav(v, "t_fish100")).status).toBe(403);
    expect((await get(v)).favs).toEqual([]);
  });

  it("잃은 칭호(기간 끝·회수)는 즐겨찾기에서 저절로 빠진다", async () => {
    const { v } = await collector();
    const stats = getTitleStats() as unknown as { setUntil(id: string, f: "urgKing" | "urgLast", until: number): void };
    stats.setUntil(v.visitorId, "urgKing", Date.now() + 3_600_000);
    forgetTitles(v.visitorId);
    await fav(v, "t_urgKing");
    await fav(v, "t_fish50");
    expect((await get(v)).favs).toEqual(["t_urgKing", "t_fish50"]);
    stats.setUntil(v.visitorId, "urgKing", Date.now() - 1);
    forgetTitles(v.visitorId);
    expect((await get(v)).favs).toEqual(["t_fish50"]);
  });
});
