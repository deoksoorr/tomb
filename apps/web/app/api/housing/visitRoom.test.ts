import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerWhere } from "@tomb/protocol";
import type { RoomJoinResponse } from "@/lib/types";

// 11/29 보안: 남의 집 방 입장(POST /api/join/room)도 놀러 가기 확인(/visit)과 같은 규칙 — 주인 접속 중이거나 그 집 채널·맵에 서 있을 때만.
// /visit를 지났거나 방에 들어간 적이 있으면 잠깐 표(lib/housing/visitPass)가 남아, 끊겼다 다시 들어올 때(위치가 잠깐 빠진 사이)는 막지 않는다.
// 실시간 서버 위치(whereOf)는 가짜로 준다

const where = vi.hoisted(() => ({ value: null as Record<string, PeerWhere> | null, calls: 0 }));
vi.mock("@/lib/ban", async (orig) => ({
  ...(await orig<typeof import("@/lib/ban")>()),
  whereOf: vi.fn(async () => {
    where.calls++;
    return where.value;
  }),
}));

const { getHouseStore, houseIdFor } = await import("@/lib/housing/service");
const { getOpsLog } = await import("@/lib/store/opsLog");
const { describeLog } = await import("@/lib/logText");
const session = await import("../session/route");
const roomJoin = await import("../join/room/route");
const visit = await import("./houses/[id]/visit/route");

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
beforeEach(() => {
  where.value = {};
  where.calls = 0;
});

type Visitor = { cookie: string; ip: string; id: string };
let seq = 0;
function call(path: string, v?: Visitor, body?: unknown) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (v) Object.assign(headers, { cookie: v.cookie, "x-forwarded-for": v.ip });
  return new NextRequest(`http://localhost${path}`, { method: "POST", headers, body: JSON.stringify(body ?? {}) });
}
async function newVisitor(): Promise<Visitor> {
  const res = await session.POST(call("/api/session"));
  return { cookie: res.headers.get("set-cookie")!.split(";")[0], ip: `10.29.${++seq}.1`, id: ((await res.json()) as { visitorId: string }).visitorId };
}
const join = (v: Visitor, room: string) => roomJoin.POST(call("/api/join/room", v, { room }));
const knock = (v: Visitor, id: string) => visit.POST(call(`/api/housing/houses/${id}/visit`, v, { via: "friendWin" }), { params: Promise.resolve({ id }) });
const at = (ch: number, map?: "camp" | "sea"): PeerWhere => ({ ch, sid: 1, x: 100, y: 100, ...(map ? { map } : {}) });

async function houseOf(owner: Visitor) {
  const id = houseIdFor(owner.id);
  await getHouseStore().create({ id, owner: owner.id, name: "새벽의 집", intro: "", ownerName: "주인장", tier: "small", ch: 2, lot: null, now: Date.now() });
  return id;
}
const lines = async (a: string) => (await getOpsLog().ofAccount("conn", a)).map((e) => describeLog("conn", e).text);

describe("남의 집 방 입장 (join/room)", () => {
  it("주인이 접속 안 했고 그 집 채널·맵에도 없으면 403 OWNER_OFFLINE + 접속 기록 한 줄", async () => {
    const owner = await newVisitor();
    const v = await newVisitor();
    const id = await houseOf(owner);
    where.value = { [v.id]: at(1) };
    const res = await join(v, `house:${id}`);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("OWNER_OFFLINE");
    expect(await lines(v.id)).toContainEqual(expect.stringContaining("남의 집 입장 막힘 (주인 미접속, join/room)"));
  });

  it("주인이 접속 중이면 들어간다 (어느 채널·맵이든)", async () => {
    const owner = await newVisitor();
    const v = await newVisitor();
    const id = await houseOf(owner);
    where.value = { [owner.id]: at(5, "sea") };
    expect((await join(v, `house:${id}`)).status).toBe(200);
  });

  it("주인이 없어도 그 집 채널·맵에 서 있으면(문 앞) 들어간다", async () => {
    const owner = await newVisitor();
    const v = await newVisitor();
    const id = await houseOf(owner);
    where.value = { [v.id]: at(2) };
    expect((await join(v, `house:${id}`)).status).toBe(200);
  });

  it("내 집은 실시간 서버에 묻지 않고 언제나", async () => {
    const owner = await newVisitor();
    const id = await houseOf(owner);
    where.value = {};
    expect((await join(owner, `house:${id}`)).status).toBe(200);
    expect(where.calls).toBe(0);
  });

  it("실시간 서버에 닿지 못하면 /visit처럼 막지 않는다", async () => {
    const owner = await newVisitor();
    const v = await newVisitor();
    const id = await houseOf(owner);
    where.value = null;
    expect((await join(v, `house:${id}`)).status).toBe(200);
  });

  it("/visit를 지나 들어간 사람은 주인이 끊긴 사이 다시 접속해도(위치가 잠깐 빠짐) 막지 않는다", async () => {
    const owner = await newVisitor();
    const v = await newVisitor();
    const id = await houseOf(owner);
    where.value = { [owner.id]: at(1), [v.id]: at(1) };
    expect((await knock(v, id)).status).toBe(200);
    expect((await join(v, `house:${id}`)).status).toBe(200);
    // 주인이 끊기고 나도 월드 채널보다 방이 먼저 다시 붙는다 (위치에 둘 다 없다)
    where.value = {};
    where.calls = 0;
    const token = await join(v, `house:${id}`);
    expect(token.status).toBe(200);
    expect(((await token.json()) as RoomJoinResponse).room).toBe(`house:${id}`);
    expect(where.calls).toBe(0);
    // 표는 그 집 것만 — 다른 남의 집은 그대로 막힌다
    const other = await newVisitor();
    const otherId = await houseOf(other);
    expect((await join(v, `house:${otherId}`)).status).toBe(403);
  });

  it("/visit가 막은 사람은 방 입장도 막힌다 (표가 없다)", async () => {
    const owner = await newVisitor();
    const v = await newVisitor();
    const id = await houseOf(owner);
    where.value = { [v.id]: at(1, "camp") };
    expect((await knock(v, id)).status).toBe(403);
    expect((await join(v, `house:${id}`)).status).toBe(403);
  });
});
