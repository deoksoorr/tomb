import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getForageStore } from "@/lib/forage/store";
import { isShellSpecies, speciesOf } from "@/lib/forage/catalog";
import { firstTitleNotice } from "@/lib/rpg/service";
import { kstDay } from "@/lib/store/accounts";
import { getTitleMarks } from "@/lib/store/titleMarks";
import { forgetTitleHolders, forgetTitles, titleHolderCounts, titleStatus } from "@/lib/titlesServer";
import type { TitlesResponse } from "@/lib/types";
import * as marks from "./me/titles/marks/route";
import * as titles from "./me/titles/route";
import * as session from "./session/route";
import * as staffRoute from "./admin/staff/route";
import { getAccounts } from "@/lib/store";

// 12/5 칭호 개편 v2 서버: 칭호별 가진 사람 수(알림 기록에 처음 들어갈 때 +1 · 칭호 창 API · 관리자 채우기),
// 채집 종류별 누적(도감 마릿수에서 — 예전 기록도 들어간다), 서버 최초 확성기 한 줄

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
  return { cookie, ip: `10.12.0.${++ipSeq}`, visitorId: ((await res.json()) as { visitorId: string }).visitorId };
}

describe("칭호별 가진 사람 수", () => {
  it("알림 기록에 처음 들어갈 때만 +1 (같은 계정이 다시 알려도 그대로), 칭호 창 API에 희귀 칭호 수가 실린다", async () => {
    const store = getTitleMarks();
    const before = (await store.holders()).t_bug100 ?? 0;
    const a = await newVisitor();
    const b = await newVisitor();
    for (const v of [a, b]) {
      await getForageStore().markDexTitles(v.visitorId, ["bug:100"], kstDay());
      forgetTitles(v.visitorId);
      expect((await marks.POST(call("/api/me/titles/marks", v, { announced: ["t_bug100"] }))).status).toBe(200);
    }
    // 다시 알려도 (다른 탭 등) 세지 않는다
    await marks.POST(call("/api/me/titles/marks", a, { announced: ["t_bug100"] }));
    expect((await store.holders()).t_bug100).toBe(before + 2);
    // 칭호 창 API: 희귀 휘장 칭호만 (곤충 박사는 희귀), 서버에 한 사람 칭호는 주인이 없으면 0
    forgetTitleHolders();
    const r = (await (await titles.GET(call("/api/me/titles", a))).json()) as TitlesResponse;
    expect(r.holders?.t_bug100).toBe(before + 2);
    expect(r.holders?.t_first100).toBe(0);
    expect(r.holders?.t_bug50).toBeUndefined();
    // 45초 기억: 그 사이 새로 센 값은 기억이 지난 뒤에 보인다
    const now = Date.now();
    const c1 = await titleHolderCounts(now);
    const c = await newVisitor();
    await getForageStore().markDexTitles(c.visitorId, ["bug:100"], kstDay());
    forgetTitles(c.visitorId);
    await marks.POST(call("/api/me/titles/marks", c, { announced: ["t_bug100"] }));
    expect((await titleHolderCounts(now + 1000)).t_bug100).toBe(c1.t_bug100);
    expect((await titleHolderCounts(now + 46_000)).t_bug100).toBe(c1.t_bug100 + 1);
  });

  it("관리자 채우기: 알림 기록을 훑어 다시 센다 (세기만 / 적기) — 기능 전에 알린 칭호도 들어간다", async () => {
    const store = getTitleMarks();
    const v = await newVisitor();
    await store.add(v.visitorId, "announced", ["t_champ_fish"]);
    const dry = await store.fillHolders(false);
    expect(dry.accounts).toBeGreaterThan(0);
    expect(dry.counts.t_champ_fish).toBeGreaterThanOrEqual(1);
    const wrote = await store.fillHolders(true);
    expect((await store.holders()).t_champ_fish).toBe(wrote.counts.t_champ_fish);
  });
});

describe("채집 종류별 누적 칭호", () => {
  it("도감 마릿수에서 센다 (광석·곤충·약초·발굴(갯벌 빼고)·갯벌) — 예전 기록도 그대로", async () => {
    const v = await newVisitor();
    const day = kstDay();
    const ore = speciesOf("ore")[0];
    const shell = speciesOf("dig").find(isShellSpecies)!;
    const dig = speciesOf("dig").find((s) => !isShellSpecies(s))!;
    const store = getForageStore();
    for (let i = 0; i < 100; i++) await store.grant(v.visitorId, day, "gather", [{ id: ore.id, size: 0 }], 9999);
    for (let i = 0; i < 50; i++) await store.grant(v.visitorId, day, "gather", [{ id: shell.id, size: 0 }], 9999);
    for (let i = 0; i < 3; i++) await store.grant(v.visitorId, day, "gather", [{ id: dig.id, size: 0 }], 9999);
    forgetTitles(v.visitorId);
    const st = await titleStatus(v.visitorId);
    expect(st.progress).toMatchObject({ gOre: 100, gShell: 50, gDig: 3, gBug: 0, gHerb: 0, gath: 153 });
    expect(st.earned).toEqual(expect.arrayContaining(["t_gOre1", "t_gShell1", "t_gath100"]));
    expect(st.earned).not.toContain("t_gDig1");
  });
});

describe("12/10 가장 큰 물고기에 먼바다 포함", () => {
  it("도감 최대 기록에서 먼바다 물고기도 센다 — 고래상어 11m면 5m·10m 칭호까지", async () => {
    const v = await newVisitor();
    const store = getForageStore();
    await store.grant(v.visitorId, kstDay(), "fish", [{ id: "os_whaleshark", size: 11_000 }], 9999);
    forgetTitles(v.visitorId);
    const st = await titleStatus(v.visitorId);
    expect(st.progress.big).toBe(11_000);
    expect(st.earned).toEqual(expect.arrayContaining(["t_big50", "t_big100", "t_big150", "t_big250", "t_big500", "t_big1000"]));
  });
});

describe("12/5 운영자 전용 칭호 착용", () => {
  it("일반 계정은 얻을 수도 낄 수도 없고(403), 운영자 계정은 골라 끼고 다른 칭호로 바꿀 수 있다", async () => {
    const v = await newVisitor();
    const wear = (id: string | null) => titles.POST(call("/api/me/titles", v, { id }));
    expect((await wear("t_svr")).status).toBe(403);
    forgetTitles(v.visitorId);
    expect(((await (await titles.GET(call("/api/me/titles", v))).json()) as TitlesResponse).earned).not.toContain("t_svr");
    // 운영자로 지정
    await getAccounts().enter(v.visitorId, { name: "운영칭호" + ipSeq }, Date.now());
    const staff = (accountId: string | null) =>
      staffRoute.POST(new NextRequest("http://localhost/api/admin/staff", { method: "POST", headers: { "x-admin-key": "dev-admin", "content-type": "application/json" }, body: JSON.stringify({ accountId }) }));
    expect((await staff(v.visitorId)).status).toBe(200);
    forgetTitles(v.visitorId);
    expect(((await (await titles.GET(call("/api/me/titles", v))).json()) as TitlesResponse).earned).toContain("t_svr");
    expect((await wear("t_svr")).status).toBe(200);
    expect((await titleStatus(v.visitorId)).equipped).toBe("t_svr");
    expect((await wear("t_lv50")).status).toBe(200);
    expect((await wear("t_svr")).status).toBe(200);
    // 운영자 지정을 풀면 낀 운영자 칭호도 빠진다 (얻은 칭호가 아니게 된다)
    await staff(null);
    forgetTitles(v.visitorId);
    const st = await titleStatus(v.visitorId);
    expect(st.earned).not.toContain("t_svr");
    expect(st.equipped).toBeNull();
    expect((await wear("t_svr")).status).toBe(403);
  });
});

describe("서버 최초 칭호 확성기 한 줄", () => {
  it("예전 문구에 칭호 이름을 붙인다 (새 연출 없음)", () => {
    expect(firstTitleNotice("김대리", "서버 최초로 100층에 올랐어요!", "t_first100")).toBe("🏆 김대리님이 서버 최초로 100층에 올랐어요! 칭호 「빌딩의 전설」 획득");
    expect(firstTitleNotice("김대리", "서버 최초로 ★100에 올랐어요!", "nope")).toBe("🏆 김대리님이 서버 최초로 ★100에 올랐어요!");
  });
});

