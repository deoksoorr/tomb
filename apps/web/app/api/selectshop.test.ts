import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isPermanentUntil } from "@tomb/protocol";
import { kstDay } from "@/lib/store/accounts";
import { getAccounts } from "@/lib/store";
import { setStaff } from "@/lib/staff";
import { addDays } from "@/lib/gameDay";
import { SELECT_FIRST_DAY, SELECT_SPOTS, selectSlotOf, type SelectSlot } from "@/lib/selectShop/schedule";
import { setDevForcedSpot } from "@/lib/selectShop/service";
import type { SelectBuyResult, SelectSchedule, SelectStatus } from "@/lib/selectShop/service";
import type { CartView } from "@/lib/carts/view";
import * as select from "./selectshop/route";
import * as schedule from "./selectshop/schedule/route";
import * as devForce from "./dev/selectshop/route";
import * as reshape from "./dye/body/route";
import * as session from "./session/route";

// 11/29 비밀 수레 「밤의 셀렉트숍」 서버 흐름: 닫힘 거절 · 멀면 거절 · 포인트 모자람 · 이미 가짐 · 꾸미기·펫·외형 사기 · 일정은 운영자만 · 개발 강제 열기

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => {
  vi.useRealTimers();
  setDevForcedSpot(null);
});

type Visitor = { cookie: string; ip: string; id: string };
let seq = 0;
const req = (path: string, v: Visitor, body?: unknown) =>
  new NextRequest(`http://localhost${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      cookie: v.cookie,
      "x-forwarded-for": v.ip,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function newVisitor(points = 200_000): Promise<Visitor> {
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = {
    cookie,
    ip: `10.93.${++seq}.1`,
    id: ((await res.json()) as { visitorId: string }).visitorId,
  };
  await getAccounts().earn(v.id, "flower", kstDay());
  await getAccounts().adjustPoints(v.id, points);
  return v;
}
const pts = async (id: string) => (await getAccounts().get(id, kstDay(), Date.now())).points;
const at = (t: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(t);
};
const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;
/** 첫날부터 n번째 회차 */
function slot(n = 0): SelectSlot {
  let k = 0;
  for (let d = SELECT_FIRST_DAY; ; d = addDays(d, 1)) {
    const s = selectSlotOf(d);
    if (s && k++ === n) return s;
  }
}
/** 그 회차 수레 주인 앞에 선 사기 본문 */
const buy = (s: SelectSlot, id: string) => ({
  id,
  map: s.spot.map,
  x: s.spot.x + 30,
  y: s.spot.y + 24,
});

describe("11/29 밤의 셀렉트숍 — 서버 흐름", () => {
  it("닫힌 동안엔 목록 없이 open:false, 사면 409 SELECT_CLOSED이고 포인트 그대로 (일정은 안 실린다)", async () => {
    const s = slot(0);
    at(s.opensAt - 60_000);
    const v = await newVisitor();
    const st = (await (await select.GET(req("/api/selectshop", v))).json()) as SelectStatus;
    expect(st).toMatchObject({ open: false, items: [] });
    expect(Object.keys(st).sort()).toEqual(["items", "open", "points"]);
    const before = await pts(v.id);
    const r = await select.POST(req("/api/selectshop", v, buy(s, "ns_fur")));
    expect(r.status).toBe(409);
    expect(await code(r)).toBe("SELECT_CLOSED");
    at(s.closesAt);
    expect(await code(await select.POST(req("/api/selectshop", v, buy(s, "ns_fur"))))).toBe("SELECT_CLOSED");
    expect(await pts(v.id)).toBe(before);
  });

  it("멀거나 다른 맵·자리 없음이면 403 SELECT_FAR, 포인트 그대로", async () => {
    const s = slot(1);
    at(s.opensAt + 60_000);
    const v = await newVisitor();
    const before = await pts(v.id);
    const other = s.spot.map === "camp" ? "sea" : "camp";
    for (const body of [{ id: "ns_fur" }, { id: "ns_fur", map: other, x: s.spot.x, y: s.spot.y }, { id: "ns_fur", map: s.spot.map, x: s.spot.x + 90, y: s.spot.y }]) {
      const r = await select.POST(req("/api/selectshop", v, body));
      expect(r.status, JSON.stringify(body)).toBe(403);
      expect(await code(r)).toBe("SELECT_FAR");
    }
    expect(await pts(v.id)).toBe(before);
  });

  it("열린 동안: 꾸미기 값 그대로 영구 · 같은 것은 다시 못 산다 · 팔지 않는 것은 400", async () => {
    const s = slot(2);
    at(s.opensAt + 10 * 60_000);
    const v = await newVisitor();
    const st = (await (await select.GET(req("/api/selectshop", v))).json()) as SelectStatus;
    expect(st.open).toBe(true);
    expect(st.items).toHaveLength(26);
    const before = await pts(v.id);
    const ok = await select.POST(req("/api/selectshop", v, buy(s, "ns_fur")));
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as SelectBuyResult;
    expect(before - (await pts(v.id))).toBe(32_000);
    expect([...body.me.equipped, ...body.me.stash].some((e) => e.itemId === "ns_fur" && isPermanentUntil(e.until))).toBe(true);
    expect(body.items.find((r) => r.id === "ns_fur")!.owned).toBe(true);
    expect(await code(await select.POST(req("/api/selectshop", v, buy(s, "ns_fur"))))).toBe("ALREADY_OWNED");
    expect(before - (await pts(v.id))).toBe(32_000);
    expect((await select.POST(req("/api/selectshop", v, buy(s, "hat_straw")))).status).toBe(400);
    expect((await select.POST(req("/api/selectshop", v, buy(s, "kc_cap")))).status).toBe(400);
  });

  it("펫 둘: 말티즈 25,000 · 백마 55,000 영구로 데려온다", async () => {
    const s = slot(3);
    at(s.opensAt + 60_000);
    const v = await newVisitor();
    const before = await pts(v.id);
    for (const id of ["ns_maltese", "ns_horse"]) {
      const r = await select.POST(req("/api/selectshop", v, buy(s, id)));
      expect(r.status, id).toBe(200);
      const b = (await r.json()) as SelectBuyResult;
      expect(
        [...b.me.equipped, ...b.me.stash].some((e) => e.itemId === id && isPermanentUntil(e.until)),
        id,
      ).toBe(true);
    }
    expect(before - (await pts(v.id))).toBe(80_000);
  });

  it("포인트가 모자라면 409 NOT_ENOUGH_POINTS (소장 안 됨)", async () => {
    const s = slot(4);
    at(s.opensAt + 60_000);
    const v = await newVisitor(0);
    const before = await pts(v.id);
    for (const id of ["ns_horse", "boutique"]) {
      const r = await select.POST(req("/api/selectshop", v, buy(s, id)));
      expect(await code(r), id).toBe("NOT_ENOUGH_POINTS");
    }
    expect(await pts(v.id)).toBe(before);
  });

  it("외형 「셀렉트숍 주인 유령」: 45,000P → 소장 + 그 모습으로, 다시 사면 거절, 사기 전엔 꾸미기 창에서 못 바꾼다", async () => {
    const s = slot(5);
    at(s.opensAt + 60_000);
    const v = await newVisitor();
    const other = await newVisitor();
    expect((await reshape.POST(req("/api/dye/body", other, { body: "boutique" }))).status).toBe(403);
    const before = await pts(v.id);
    const ok = await select.POST(req("/api/selectshop", v, buy(s, "boutique")));
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as SelectBuyResult;
    expect(before - (await pts(v.id))).toBe(45_000);
    expect(body.me.body).toBe("boutique");
    expect(body.me.bodies).toContain("boutique");
    expect(await code(await select.POST(req("/api/selectshop", v, buy(s, "boutique"))))).toBe("ALREADY_OWNED");
    expect((await reshape.POST(req("/api/dye/body", v, { body: "hood" }))).status).toBe(200);
    const mid = await pts(v.id);
    expect((await reshape.POST(req("/api/dye/body", v, { body: "boutique" }))).status).toBe(200);
    expect(await pts(v.id)).toBe(mid);
  });

  it("다음 출현 일정은 운영자 계정만 (일반 계정은 403)", async () => {
    const s = slot(0);
    at(s.opensAt - 3_600_000);
    const v = await newVisitor();
    expect((await schedule.GET(req("/api/selectshop/schedule", v))).status).toBe(403);
    const op = await newVisitor();
    await setStaff(op.id);
    try {
      const ok = await schedule.GET(req("/api/selectshop/schedule", op));
      expect(ok.status).toBe(200);
      const sc = (await ok.json()) as SelectSchedule;
      expect(sc.open).toBe(false);
      expect(sc.next[0].day).toBe(s.day);
      expect(sc.next.every((x) => x.spot.length > 0 && ["village", "sea", "camp"].includes(x.map))).toBe(true);
      // 11/29 운영자 알림·미니맵용: 자리 id·좌표 · 지금 회차(닫혀 있으면 null)
      expect(sc.current).toBeNull();
      expect(sc.next[0]).toMatchObject({ spotId: s.spot.id, x: s.spot.x, y: s.spot.y, opensAt: s.opensAt, closesAt: s.closesAt });
      // 열린 동안엔 current = 그 회차
      at(s.opensAt + 60_000);
      const open = (await (await schedule.GET(req("/api/selectshop/schedule", op))).json()) as SelectSchedule;
      expect(open.open).toBe(true);
      expect(open.current).toMatchObject({ day: s.day, spotId: s.spot.id, map: s.spot.map, x: s.spot.x, y: s.spot.y, closesAt: s.closesAt });
    } finally {
      await setStaff(null);
    }
  });

  it("11/29 일반 계정은 일정 API가 403이고 응답에 자리·시각이 하나도 없다 (열린 동안·강제 열기여도)", async () => {
    const s = slot(0);
    at(s.opensAt + 60_000);
    const v = await newVisitor();
    for (const force of [null, "vNook"]) {
      setDevForcedSpot(force);
      const r = await schedule.GET(req("/api/selectshop/schedule", v));
      expect(r.status).toBe(403);
      const text = await r.text();
      expect(text).not.toMatch(/opensAt|closesAt|spotId|"next"|"current"/);
      for (const sp of [s.spot, { id: "vNook", name: "유령 잡화점 뒤 담 밑" }]) {
        expect(text).not.toContain(sp.id);
        expect(text).not.toContain(sp.name);
      }
      // 상태 API(일반 계정)에도 자리·일정은 실리지 않는다
      const st = await (await select.GET(req("/api/selectshop", v))).text();
      expect(st).not.toMatch(/opensAt|closesAt|spotId|"map"|"x"/);
    }
  });

  it("11/29 개발 강제 열기면 운영자 일정의 current가 그 자리 (연 시각부터)", async () => {
    const s = slot(0);
    at(s.opensAt - 5 * 3_600_000);
    const op = await newVisitor();
    await setStaff(op.id);
    try {
      setDevForcedSpot("sPromenade");
      const sc = (await (await schedule.GET(req("/api/selectshop/schedule", op))).json()) as SelectSchedule;
      expect(sc.open).toBe(true);
      expect(sc.current).toMatchObject({ spotId: "sPromenade", map: "sea", x: 1405, y: 358, opensAt: Date.now() });
      expect(sc.current!.closesAt).toBeGreaterThan(Date.now());
    } finally {
      await setStaff(null);
    }
  });

  it("개발 전용 강제 열기: 그 자리에서 바로 산다 · 닫으면 다시 SELECT_CLOSED", async () => {
    const s = slot(0);
    at(s.opensAt - 5 * 3_600_000);
    const v = await newVisitor();
    const f = await devForce.POST(req("/api/dev/selectshop", v, { spot: "cStream" }));
    expect(f.status).toBe(200);
    const r = await select.POST(
      req("/api/selectshop", v, {
        id: "ns_velvet",
        map: "camp",
        x: 708 + 30,
        y: 548 + 24,
      }),
    );
    expect(r.status).toBe(200);
    expect((await devForce.POST(req("/api/dev/selectshop", v, { spot: "nope" }))).status).toBe(400);
    await devForce.POST(req("/api/dev/selectshop", v, { spot: null }));
    expect(
      await code(
        await select.POST(
          req("/api/selectshop", v, {
            id: "ns_carrier",
            map: "camp",
            x: 738,
            y: 572,
          }),
        ),
      ),
    ).toBe("SELECT_CLOSED");
  });
});

describe("11/29 화면용 지금 상태 GET /api/selectshop?view=1 (일정은 서버에만)", () => {
  const view = async (v: Visitor) => (await (await select.GET(req("/api/selectshop?view=1", v))).json()) as CartView;
  it("닫힌 동안(그날 여는 시각 10분 전): 자리·시각 없음, 다음에 물어볼 때는 1분 30초 뒤 (여는 시각을 알려 주지 않는다)", async () => {
    const s = slot(0);
    const t = s.opensAt - 10 * 60_000;
    at(t);
    const v = await newVisitor();
    const r = await view(v);
    expect(r).toEqual({ now: t, open: false, spot: null, closesAt: null, last: null, calls: [], nextCheck: t + 90_000 });
  });
  it("열린 동안: 그 회차 자리 좌표 · 닫는 시각 · 여는 때 외침, 다음 외침(45분 뒤)이 5분 안이면 그때 다시 묻는다 · 자리 이름·id 없음", async () => {
    const s = slot(0);
    const t = s.opensAt + 30_000;
    at(t);
    const v = await newVisitor();
    const r = await view(v);
    expect(r.open).toBe(true);
    expect(r.spot).toEqual({ map: s.spot.map, x: s.spot.x, y: s.spot.y });
    expect(r.closesAt).toBe(s.closesAt);
    expect(r.calls.map((c) => c.key)).toEqual([`selectshop:${s.day}:0`]);
    expect(r.nextCheck).toBe(t + 5 * 60_000);
    at(s.opensAt + 43 * 60_000);
    expect((await view(v)).nextCheck).toBe(s.opensAt + 45 * 60_000);
    const raw = JSON.stringify(r);
    for (const sp of SELECT_SPOTS) expect(raw.includes(sp.name) || raw.includes(`"${sp.id}"`)).toBe(false);
    expect(raw).not.toMatch(/opensAt|"day"|items|points/);
  });
  it("개발 강제 열기도 지금 자리로 실린다 (화면이 localStorage 없이 그 자리에 세운다)", async () => {
    at(slot(0).opensAt - 5 * 3_600_000);
    const v = await newVisitor();
    await devForce.POST(req("/api/dev/selectshop", v, { spot: "cStream" }));
    const r = await view(v);
    expect(r.open).toBe(true);
    expect(r.spot).toEqual({ map: "camp", x: 708, y: 548 });
    expect(r.closesAt).toBeGreaterThan(Date.now());
  });
});

