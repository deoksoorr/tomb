import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { campLotByNo, CAMPFIRES, COOK_SPOTS, type PeerWhere } from "@tomb/protocol";
import type { HouseRecord } from "../housing/store";

// 12/3 보안: 촌캉스 아궁이 요리도 나눔과 같은 규칙 — 그 터가 분양돼 있고 내가 그 터 안에 있어야 한다 (API만 부르는 요리 막기).
// 실시간 서버 위치(whereOf)는 가짜로 준다.

const where = vi.hoisted(() => ({ cur: null as Record<string, PeerWhere> | null }));
vi.mock("../ban", async (orig) => ({
  ...(await orig<typeof import("../ban")>()),
  whereOf: vi.fn(async () => where.cur),
}));

const { assertAtCookSpot, AGUNGI_NOT_OK_MSG } = await import("./spot");
const { getHouseStore } = await import("../housing/service");

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
beforeEach(() => {
  where.cur = null;
});
afterEach(() => vi.restoreAllMocks());

const acct = "agungi-cook-tester";
const put = (x: number, y: number, extra: Partial<PeerWhere> = {}) => {
  where.cur = { [acct]: { ch: 1, sid: 1, x, y, map: "camp", ...extra } as PeerWhere };
};

describe("촌캉스 아궁이 요리 (12/3)", () => {
  const ag = COOK_SPOTS.find((s) => s.lot === 15)!;
  const lot = campLotByNo(15)!;

  it("분양 안 된 터의 아궁이 자리에서는 요리를 막는다", async () => {
    vi.spyOn(getHouseStore(), "village").mockResolvedValue([]);
    put(ag.x, ag.y);
    await expect(assertAtCookSpot(acct, "bonfire", Date.now())).rejects.toMatchObject({ status: 409, code: "NOT_AT_COOK_SPOT", message: AGUNGI_NOT_OK_MSG });
  });

  it("분양된 터 안이면 요리할 수 있고, 아궁이 반경 안이라도 터 밖·다른 채널이면 막는다", async () => {
    vi.spyOn(getHouseStore(), "village").mockImplementation(async (ch, zone) => (ch === 1 && zone === "camp" ? [{ id: "cowner", lot: 15, hidden: false, zone: "camp" } as HouseRecord] : []));
    put(ag.x, ag.y);
    await expect(assertAtCookSpot(acct, "bonfire", Date.now())).resolves.toBeUndefined();
    put(ag.x, lot.y + lot.h + 6);
    await expect(assertAtCookSpot(acct, "bonfire", Date.now())).rejects.toMatchObject({ code: "NOT_AT_COOK_SPOT" });
    put(ag.x, ag.y, { ch: 2 });
    await expect(assertAtCookSpot(acct, "bonfire", Date.now())).rejects.toMatchObject({ message: AGUNGI_NOT_OK_MSG });
  });

  it("일반 모닥불은 분양과 상관없다", async () => {
    const spy = vi.spyOn(getHouseStore(), "village").mockResolvedValue([]);
    const f = CAMPFIRES[0];
    where.cur = { [acct]: { ch: 1, sid: 1, x: f.x + 20, y: f.y } as PeerWhere };
    await expect(assertAtCookSpot(acct, "bonfire", Date.now())).resolves.toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });
});
