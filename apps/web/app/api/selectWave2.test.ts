import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isPermanentUntil, SELECT_WAVE2_IDS } from "@tomb/protocol";
import { kstDay } from "@/lib/store/accounts";
import { getAccounts } from "@/lib/store";
import { addDays } from "@/lib/gameDay";
import { SELECT_FIRST_DAY, SELECT_GOODS, SELECT_WAVE2_OPEN, selectGoods, selectSlotOf, type SelectSlot } from "@/lib/selectShop/schedule";
import { setDevForcedSpot } from "@/lib/selectShop/service";
import type { SelectStatus } from "@/lib/selectShop/service";
import * as select from "./selectshop/route";
import * as devGear from "./dev/select-gear/route";
import * as session from "./session/route";

// 11/29 셀렉트숍 2차 출시 스위치 (lib/selectShop/cart SELECT_WAVE2_OPEN). 11/29 운영자 「리스트 다 보여주자 — 상시판매」로 켰다:
// 2차 열한 점(호텔 라운지 · 요트 클럽 · 진주 목걸이 페르시안)도 1차와 똑같이 수레 목록에 있고 산다.
// 개발 전용 /api/dev/select-gear?wave=2 는 닫혀 있어도 로컬 계정에 넣어 입어 볼 수 있다.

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
    headers: { cookie: v.cookie, "x-forwarded-for": v.ip, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function newVisitor(points = 300_000): Promise<Visitor> {
  const res = await session.POST(new NextRequest("http://localhost/api/session", { method: "POST" }));
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = { cookie, ip: `10.94.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
  await getAccounts().earn(v.id, "flower", kstDay());
  await getAccounts().adjustPoints(v.id, points);
  return v;
}
const pts = async (id: string) => (await getAccounts().get(id, kstDay(), Date.now())).points;
function slot(n = 0): SelectSlot {
  let k = 0;
  for (let d = SELECT_FIRST_DAY; ; d = addDays(d, 1)) {
    const s = selectSlotOf(d);
    if (s && k++ === n) return s;
  }
}

describe("11/29 셀렉트숍 2차 출시 스위치", () => {
  it("켜져 있다(SELECT_WAVE2_OPEN = true) — 2차 열한 점도 판매 목록에 있고 값은 selectPrice", () => {
    expect(SELECT_WAVE2_OPEN).toBe(true);
    for (const id of SELECT_WAVE2_IDS) expect(selectGoods(id)?.price, id).toBeGreaterThan(0);
    expect(SELECT_GOODS.filter((g) => SELECT_WAVE2_IDS.includes(g.id))).toHaveLength(SELECT_WAVE2_IDS.length);
  });

  it("수레가 열려 있으면 2차도 목록에 보이고 1차처럼 산다 (코디 · 펫)", async () => {
    const s = slot(3);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(s.opensAt + 5 * 60_000);
    const v = await newVisitor();
    const st = (await (await select.GET(req("/api/selectshop", v))).json()) as SelectStatus;
    expect(st.open).toBe(true);
    for (const id of SELECT_WAVE2_IDS) expect(st.items.some((r) => r.id === id), id).toBe(true);
    const before = await pts(v.id);
    const body = (id: string) => ({ id, map: s.spot.map, x: s.spot.x + 42, y: s.spot.y + 18 });
    for (const id of ["ns_fedora", "ns_persian"]) expect((await select.POST(req("/api/selectshop", v, body(id)))).status, id).toBe(200);
    expect(before - (await pts(v.id))).toBe(selectGoods("ns_fedora")!.price + selectGoods("ns_persian")!.price);
  });

  it("개발 전용 /api/dev/select-gear?wave=2 는 닫혀 있어도 2차만 영구로 넣는다", async () => {
    const v = await newVisitor();
    const r = await devGear.GET(req("/api/dev/select-gear?wave=2", v));
    expect(r.status).toBe(200);
    const got = ((await r.json()) as { granted: string[] }).granted;
    expect(got.sort()).toEqual([...SELECT_WAVE2_IDS].sort());
    const me = await getAccounts().get(v.id, kstDay(), Date.now());
    for (const id of SELECT_WAVE2_IDS) expect([...me.equipped, ...me.stash].some((e) => e.itemId === id && isPermanentUntil(e.until)), id).toBe(true);
  });
});
