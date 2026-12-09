import { titleOfLook, verifyGrant } from "@tomb/protocol";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getForageStore } from "@/lib/forage/store";
import { getAccounts } from "@/lib/store";
import { kstDay, loadMe, lookOf } from "@/lib/store/accounts";
import { getTitleStats } from "@/lib/store/titleStats";
import { equippedPerk, mePerkTitle, titlePerk } from "@/lib/titles";
import { forgetTitles, wornPerk } from "@/lib/titlesServer";
import type { ApiError, TitlesResponse, WearResponse } from "@/lib/types";
import * as titles from "./me/titles/route";
import * as session from "./session/route";

// 12/9 칭호 두 칸: 능력 칭호(효과만 — 서버 판정·이동 속도) · 보이는 칭호(머리 위·이름 옆 — 착용 목록 "title" 칸 → 착용 증서).
// 얻은 칭호만, 같은 칭호를 두 칸에 같이 낄 수 있다. 칸이 없는 옛 계정은 지금 낀 칭호를 두 칸 모두에 넣은 상태로 시작 (처음 읽을 때)
const SECRET = "dev-join-secret-change-me";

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
  return { cookie, ip: `10.19.0.${++ipSeq}`, visitorId: ((await res.json()) as { visitorId: string }).visitorId };
}
const get = async (v: Visitor) => (await (await titles.GET(call("/api/me/titles", v))).json()) as TitlesResponse;
const post = async (v: Visitor, body: unknown) => titles.POST(call("/api/me/titles", v, body));
const wear = async (v: Visitor, body: unknown) => (await (await post(v, body)).json()) as WearResponse;

/** 낚시 도감 절반(동 · 낚시 갈래)·전부(금 · 낚시 갈래) 칭호를 얻은 계정 */
async function fisher(): Promise<Visitor> {
  const v = await newVisitor();
  await getForageStore().markDexTitles(v.visitorId, ["fish:50", "fish:100"], kstDay());
  forgetTitles(v.visitorId);
  return v;
}

describe("12/9 칭호 두 칸 (능력 칭호 · 보이는 칭호)", () => {
  it("능력 칸은 효과만 (머리 위·착용 증서에 안 실린다), 보이는 칸은 머리 위만 (효과는 능력 칸 그대로)", async () => {
    const v = await fisher();
    expect((await get(v)).earned).toEqual(expect.arrayContaining(["t_fish50", "t_fish100"]));

    // 능력으로 끼기: 효과 = t_fish100, 머리 위는 비어 있다
    const r1 = await wear(v, { id: "t_fish100", slot: "perk" });
    expect(r1.me.perkTitle).toBe("t_fish100");
    expect(titleOfLook(lookOf(r1.me))).toBeNull();
    const g1 = await verifyGrant(SECRET, r1.lookGrant);
    expect(g1?.kind === "look" && g1.look).toEqual([]);
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk("t_fish100"));
    expect(equippedPerk(r1.me)).toEqual(titlePerk("t_fish100"));

    // 머리 위에 달기: 착용 증서에 t_fish50, 효과는 여전히 t_fish100
    const r2 = await wear(v, { id: "t_fish50", slot: "look" });
    expect(lookOf(r2.me)).toEqual(["t_fish50"]);
    expect(r2.me.perkTitle).toBe("t_fish100");
    const g2 = await verifyGrant(SECRET, r2.lookGrant);
    expect(g2?.kind === "look" && g2.look).toEqual(["t_fish50"]);
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk("t_fish100"));
    expect(await get(v)).toMatchObject({ equipped: "t_fish50", perk: "t_fish100" });

    // 같은 칭호를 두 칸에 같이
    const r3 = await wear(v, { id: "t_fish50", slot: "perk" });
    expect(r3.me.perkTitle).toBe("t_fish50");
    expect(lookOf(r3.me)).toEqual(["t_fish50"]);
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk("t_fish50"));

    // 머리 위만 빼면 능력은 그대로, 능력만 빼면 효과 없음
    const r4 = await wear(v, { id: null, slot: "look" });
    expect(lookOf(r4.me)).toEqual([]);
    expect(r4.me.perkTitle).toBe("t_fish50");
    const r5 = await wear(v, { id: null, slot: "perk" });
    expect(r5.me.perkTitle).toBeNull();
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk(null));
    expect(await get(v)).toMatchObject({ equipped: null, perk: null });
  });

  it("얻지 않은 칭호는 어느 칸이든 403, 모르는 칸은 400", async () => {
    const v = await fisher();
    for (const slot of ["perk", "look", undefined]) {
      const r = await post(v, { id: "t_kill20k", ...(slot ? { slot } : {}) });
      expect(r.status).toBe(403);
      expect(((await r.json()) as ApiError).error.code).toBe("TITLE_LOCKED");
    }
    expect((await post(v, { id: "t_fish50", slot: "head" })).status).toBe(400);
    const me = await loadMe(getAccounts(), v.visitorId);
    expect(me.perkTitle).toBeNull();
    expect(lookOf(me)).toEqual([]);
  });

  it("칸 없이 보내면 (예전 화면) 두 칸 모두", async () => {
    const v = await fisher();
    const r = await wear(v, { id: "t_fish100" });
    expect(r.me.perkTitle).toBe("t_fish100");
    expect(lookOf(r.me)).toEqual(["t_fish100"]);
  });

  it("옛 계정 게으른 이관: 지금 낀 칭호를 두 칸 모두에 (처음 읽을 때 칸을 채운다) → 보이는 칭호만 바꿔도 능력은 예전 칭호", async () => {
    const v = await fisher();
    const accounts = getAccounts();
    // 칸을 나누기 전에 낀 칭호 (착용 목록 "title"만 있고 능력 칸은 없다)
    await accounts.setTitle(v.visitorId, "t_fish100");
    forgetTitles(v.visitorId);
    expect((await accounts.get(v.visitorId, kstDay(), Date.now())).perkTitle).toBeUndefined();
    expect((await accounts.perkTitle(v.visitorId, Date.now())).raw).toBeUndefined();
    // 칸이 없어도 능력은 지금 낀 칭호
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk("t_fish100"));
    // 칭호 창 열기(GET)가 칸을 채운다
    expect(await get(v)).toMatchObject({ equipped: "t_fish100", perk: "t_fish100" });
    expect((await accounts.get(v.visitorId, kstDay(), Date.now())).perkTitle).toBe("t_fish100");
    // 보이는 칭호만 바꾸면 능력은 그대로
    const r = await wear(v, { id: "t_fish50", slot: "look" });
    expect(lookOf(r.me)).toEqual(["t_fish50"]);
    expect(r.me.perkTitle).toBe("t_fish100");
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk("t_fish100"));
  });

  it("옛 계정 이관: 내 정보(loadMe)로 처음 읽어도 칸을 채우고, 바로 보이는 칭호를 빼도 능력은 남는다", async () => {
    const v = await fisher();
    const accounts = getAccounts();
    await accounts.setTitle(v.visitorId, "t_fish50");
    forgetTitles(v.visitorId);
    const me = await loadMe(accounts, v.visitorId);
    expect(me.perkTitle).toBe("t_fish50");
    expect((await accounts.perkTitle(v.visitorId, Date.now())).raw).toBe("t_fish50");
    const r = await wear(v, { id: null, slot: "look" });
    expect(lookOf(r.me)).toEqual([]);
    expect(r.me.perkTitle).toBe("t_fish50");
  });

  it("옛 계정 이관 전에 보이는 칭호만 빼도 (칭호 창을 안 열고 바로) 능력 칭호는 예전 칭호로 남는다", async () => {
    const v = await fisher();
    await getAccounts().setTitle(v.visitorId, "t_fish100");
    forgetTitles(v.visitorId);
    const r = await wear(v, { id: null, slot: "look" });
    expect(lookOf(r.me)).toEqual([]);
    expect(r.me.perkTitle).toBe("t_fish100");
  });

  it("예전 서버 응답(perkTitle 없음)이면 화면은 보이는 칭호를 능력으로", () => {
    const equipped = [{ itemId: "t_fish100", until: Number.MAX_SAFE_INTEGER }];
    expect(mePerkTitle({ equipped })).toBe("t_fish100");
    expect(mePerkTitle({ equipped, perkTitle: null })).toBeNull();
    expect(mePerkTitle({ equipped, perkTitle: "t_fish50" })).toBe("t_fish50");
  });

  it("순위로 붙었다 떨어지는 칭호(transient)는 두 칸 모두에서 빠진다", async () => {
    const v = await fisher();
    const stats = getTitleStats() as unknown as { setUntil(id: string, f: "urgKing" | "urgLast", until: number): void };
    stats.setUntil(v.visitorId, "urgKing", Date.now() + 3_600_000);
    forgetTitles(v.visitorId);
    expect((await get(v)).earned).toContain("t_urgKing");
    await wear(v, { id: "t_urgKing", slot: "perk" });
    await wear(v, { id: "t_urgKing", slot: "look" });
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk("t_urgKing"));
    // 하루가 지나 칭호가 떨어지면 (입장·칭호 창을 열 때 확인) 두 칸 모두 비운다
    stats.setUntil(v.visitorId, "urgKing", Date.now() - 1);
    forgetTitles(v.visitorId);
    expect(await get(v)).toMatchObject({ equipped: null, perk: null });
    const me = await loadMe(getAccounts(), v.visitorId);
    expect(me.perkTitle).toBeNull();
    expect(lookOf(me)).toEqual([]);
    expect(await wornPerk(v.visitorId)).toEqual(titlePerk(null));
    // 능력 칸에만 끼어 있어도 빠진다
    stats.setUntil(v.visitorId, "urgKing", Date.now() + 3_600_000);
    forgetTitles(v.visitorId);
    await wear(v, { id: "t_urgKing", slot: "perk" });
    await wear(v, { id: "t_fish50", slot: "look" });
    stats.setUntil(v.visitorId, "urgKing", Date.now() - 1);
    forgetTitles(v.visitorId);
    expect(await get(v)).toMatchObject({ equipped: "t_fish50", perk: null });
  });
});
