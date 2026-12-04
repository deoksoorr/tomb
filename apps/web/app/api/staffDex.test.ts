import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { verifyInternal } from "@tomb/protocol";
import { cookStore, type CookStat } from "@/lib/cooking/store";
import { speciesOf } from "@/lib/forage/catalog";
import { getForageStore } from "@/lib/forage/store";
import { setStaff } from "@/lib/staff";
import type { StaffDexView } from "@/lib/staffDex";
import { getAccounts } from "@/lib/store";
import { kstDay } from "@/lib/store/accounts";
import * as session from "./session/route";
import * as staffDex from "./staff/dex/route";

// 12/4 운영자가 남의 도감을 볼 때 더 받는 것 (POST /api/staff/dex): 운영자만, 그 사람 요리·이야기·도감 보상 진행

const SECRET = "dev-join-secret-change-me";

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(async () => {
  vi.restoreAllMocks();
  await setStaff(null);
});

type Visitor = { cookie: string; ip: string; id: string };
let seq = 0;

function call(v: Visitor | undefined, body: unknown) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (v) Object.assign(headers, { cookie: v.cookie, "x-forwarded-for": v.ip });
  return new NextRequest("http://localhost/api/staff/dex", { method: "POST", headers, body: JSON.stringify(body) });
}

async function newVisitor(name?: string): Promise<Visitor> {
  const res = await session.POST(
    new NextRequest("http://localhost/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
  );
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const v = { cookie, ip: `10.12.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
  if (name) await getAccounts().claimName(v.id, `${name}${seq}`, Date.now());
  return v;
}

/** 실시간 서버 흉내: 서명된 /internal/peer만 (채널 1의 sid → 방문자) */
function fakeRealtime(peers: Record<number, { visitorId: string; name: string }>) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (!url.includes("/internal/")) return new Response("no", { status: 503 });
    const raw = String(init?.body ?? "");
    const r = await verifyInternal(SECRET, raw, new Headers(init?.headers).get("X-Tomb-Internal"));
    if (!r || r.op !== "peer") return new Response("not found", { status: 404 });
    return Response.json({ peer: r.ch === 1 ? (peers[r.sid] ?? null) : null });
  });
}

describe("운영자가 보는 남의 도감 나머지", () => {
  it("운영자가 아니면 403 (계정 id·게임 안 사람 모두), 세션 없으면 401", async () => {
    const [me, other] = [await newVisitor(), await newVisitor("구경꾼")];
    fakeRealtime({ 3: { visitorId: other.id, name: "구경꾼" } });
    expect((await staffDex.POST(call(me, { accountId: other.id }))).status).toBe(403);
    expect((await staffDex.POST(call(me, { ch: 1, sid: 3 }))).status).toBe(403);
    expect((await staffDex.POST(call(undefined, { accountId: other.id }))).status).toBe(401);
    // 다른 사람이 운영자여도 나는 못 본다
    await setStaff(other.id);
    expect((await staffDex.POST(call(me, { accountId: other.id }))).status).toBe(403);
  });

  it("운영자면 그 사람 요리 기록·이야기 진행·도감 보상 진행을 준다 (계정 id)", async () => {
    const [staff, other] = [await newVisitor(), await newVisitor("요리사")];
    await setStaff(staff.id);
    const fish = speciesOf("fish")[0];
    await getForageStore().grant(other.id, kstDay(Date.now()), "fish", [{ id: fish.id, size: 100 }], 99);
    await getAccounts().setPrologueSeen(other.id);
    await getAccounts().setStory1Beat(other.id, "grave");
    vi.spyOn(cookStore(), "stat").mockImplementation(async (a): Promise<CookStat> =>
      a === other.id
        ? { xp: 77, crafts: { r_x: 3 }, made: { r_x: 2 }, first: { r_x: "20261203" }, burntEaten: 0 }
        : { xp: 0, crafts: {}, made: {}, first: {}, burntEaten: 0 },
    );
    const res = await staffDex.POST(call(staff, { accountId: other.id }));
    expect(res.status).toBe(200);
    const v = (await res.json()) as StaffDexView;
    expect(v.cook).toEqual({ xp: 77, crafts: { r_x: 3 }, made: { r_x: 2 }, first: { r_x: "20261203" }, worn: null });
    expect(v.story.prologueSeen).toBe(true);
    expect(v.story.story1.seen).toBe(2);
    expect(v.story.view.p.s2o).toBe(0);
    expect(v.reward.got).toBeTypeOf("object");
    expect(v.claims).toBeTypeOf("object");
    // 요리 칸·버프·주문 같은 바꿀 수 있는 것은 주지 않는다
    expect(JSON.stringify(v)).not.toContain("buffs");
  });

  it("게임 안에서 누른 사람(채널·sid)도 서버가 풀어서 준다. 없는 sid·모르는 계정은 404, 잘못된 몸은 400", async () => {
    const [staff, other] = [await newVisitor(), await newVisitor("옆사람")];
    await setStaff(staff.id);
    await getAccounts().setPrologueSeen(other.id);
    fakeRealtime({ 5: { visitorId: other.id, name: "옆사람" } });
    const res = await staffDex.POST(call(staff, { ch: 1, sid: 5 }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as StaffDexView).story.prologueSeen).toBe(true);
    expect((await staffDex.POST(call(staff, { ch: 1, sid: 99 }))).status).toBe(404);
    expect((await staffDex.POST(call(staff, { accountId: "nobody_here_123" }))).status).toBe(404);
    expect((await staffDex.POST(call(staff, { sid: 5 }))).status).toBe(400);
    expect((await staffDex.POST(call(staff, { ch: 1, room: "village", sid: 5 }))).status).toBe(400);
    expect((await staffDex.POST(call(staff, { accountId: other.id, sid: 5 }))).status).toBe(400);
    expect((await staffDex.POST(call(staff, {}))).status).toBe(400);
  });
});
