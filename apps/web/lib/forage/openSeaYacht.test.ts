import { nanoid } from "nanoid";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { marinaBerth, RAFT_AUTO_EVERY_MS, type PeerWhere, type PeerYacht } from "@tomb/protocol";
import { AUTO_NO_END } from "./auto";
import { autoLeftSpot } from "./autoSpot";
import { isOpenSeaFishId } from "./openSea";
import { getForageStore } from "./store";
import { yachtMoving, yachtOpenGround } from "./yachtFish";

// 12/10 요트 2차 먼바다 낚시: 어장 위에 닻 → 먼바다 표(좌대급 속도, 큰 어군 구간) · 어장 밖·연안 → 바닷가 일반 · 배가 움직이면 못 낚고 자동 낚시도 끝 · 시간 제한 없음.
// 실시간 서버 위치(whereOf)는 가짜로 준다

const where = vi.hoisted(() => ({ value: null as Record<string, PeerWhere> | null }));
vi.mock("../ban", async (orig) => ({ ...(await orig<typeof import("../ban")>()), whereOf: vi.fn(async () => where.value) }));

const { castLine, reelIn, startAutoFish, syncAutoFish } = await import("./service");

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
beforeEach(() => {
  where.value = null;
});
afterEach(() => vi.clearAllMocks());

const B = 4;
const SPOT = `f_y${B}_0`;
const front = marinaBerth(B)!.front;
const T0 = Date.UTC(2026, 11, 10, 3, 0);
const H = 3_600_000;
const acct = () => `t-os-${nanoid(8)}`;
const at = (yacht?: PeerYacht): PeerWhere => ({ ch: 1, sid: 3, x: front.x, y: front.y, map: "sea", ...(yacht ? { yacht } : {}) });
const Y = (extra: Partial<PeerYacht> = {}): PeerYacht => ({ b: B, nm: "달물결호", n: 2, ...extra });
const session = async (a: string) => JSON.parse((await getForageStore().autoGet(a)) ?? "null") as { every?: number; end: number; os?: { big?: [number, number][] } } | null;

describe("먼바다 낚시 자리 판정", () => {
  it("어장 위에 닻을 내렸을 때만 먼바다 표 (큰 어군·평범), 어장 밖·연안·정박은 바닷가 일반", () => {
    expect(yachtOpenGround(SPOT, at(Y({ sea: true, anc: true, os: 2 })))).toBe("big");
    expect(yachtOpenGround(SPOT, at(Y({ sea: true, anc: true, os: 1 })))).toBe("normal");
    expect(yachtOpenGround(SPOT, at(Y({ sea: true, anc: true, os: 0 })))).toBeNull();
    expect(yachtOpenGround(SPOT, at(Y({ sea: true, anc: true })))).toBeNull();
    expect(yachtOpenGround(SPOT, at(Y()))).toBeNull();
    // 다른 칸 배에 탄 사람
    expect(yachtOpenGround(SPOT, at({ ...Y({ sea: true, anc: true, os: 2 }), b: 5 }))).toBeNull();
  });
  it("배가 나가 움직이는 중(닻 안 내림)이면 못 낚는다 · 자동 낚시도 끝 (fishYacht)", () => {
    expect(yachtMoving(SPOT, at(Y({ sea: true })))).toBe(true);
    expect(yachtMoving(SPOT, at(Y({ sea: true, anc: true })))).toBe(false);
    expect(yachtMoving(SPOT, at(Y()))).toBe(false);
    expect(autoLeftSpot({ spot: SPOT, ch: 1 }, true, at(Y({ sea: true, anc: true, os: 0 })))).toBeNull();
    expect(autoLeftSpot({ spot: SPOT, ch: 1 }, true, at(Y({ sea: true, os: 0 })))).toBe("fishYacht");
    // 먼바다 어장에서 켠 자동 낚시는 어장 위가 아니면 끝
    expect(autoLeftSpot({ spot: SPOT, ch: 1, os: {} }, true, at(Y({ sea: true, anc: true, os: 1 })))).toBeNull();
    expect(autoLeftSpot({ spot: SPOT, ch: 1, os: {} }, true, at(Y({ sea: true, anc: true, os: 0 })))).toBe("fishYacht");
  });
});

describe("먼바다 자동 낚시", () => {
  it("큰 어군 위에 닻 → 좌대급(15초) · 큰 어군 구간 · 시간 제한 없음 · 먼바다 물고기만", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 2 })) };
    await startAutoFish(a, SPOT, 1, T0);
    const s = (await session(a))!;
    expect(s.every).toBe(RAFT_AUTO_EVERY_MS);
    expect(s.end).toBe(AUTO_NO_END);
    expect(s.os?.big?.[0]?.[0]).toBe(T0);
    // 6시간 넘게 켜 둬도 끝나지 않는다 (같은 자리 그대로 — 1분마다 정산)
    const got: string[] = [];
    let r = await syncAutoFish(a, T0 + 60_000);
    for (let t = T0 + 2 * 60_000; t <= T0 + 6.5 * H; t += 60_000) {
      r = await syncAutoFish(a, t);
      got.push(...r.items.map((i) => i.id));
    }
    expect(r.auto).not.toBeNull();
    // 좌대급: 한 시간 약 84마리 (함께 낚시 +10% 포함 — 넉넉히)
    expect(got.length).toBeGreaterThan(6.4 * 60);
    expect(got.every((id) => isOpenSeaFishId(id))).toBe(true);
  });
  it("어장 밖에 닻 → 바닷가 일반 자동 낚시 (먼바다 표시 없음)", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 0 })) };
    await startAutoFish(a, SPOT, 1, T0);
    const s = (await session(a))!;
    expect(s.os).toBeUndefined();
    expect(s.every).not.toBe(RAFT_AUTO_EVERY_MS);
  });
  it("닻을 올리면(배가 움직임) 다음 정산에서 끝난다", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 1 })) };
    await startAutoFish(a, SPOT, 1, T0);
    where.value = { [a]: at(Y({ sea: true, os: 0 })) };
    const r = await syncAutoFish(a, T0 + 10 * 60_000);
    expect(r.auto).toBeNull();
    expect(await session(a)).toBeNull();
  });
  it("닻을 올렸다가 다른 어장에 다시 내리고 켜면(앉아 있던 사람 자동 재개) 새 어장 표로 다시 시작", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 1 })) };
    await startAutoFish(a, SPOT, 1, T0);
    expect((await session(a))!.os?.big ?? []).toEqual([]);
    where.value = { [a]: at(Y({ sea: true, os: 0 })) };
    expect((await syncAutoFish(a, T0 + 5 * 60_000)).auto).toBeNull();
    // 큰 어군 위에 다시 닻 → 화면이 그 자리에 앉아 있던 사람의 자동 낚시를 다시 켠다
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 2 })) };
    await startAutoFish(a, SPOT, 1, T0 + 9 * 60_000);
    const s = (await session(a))!;
    expect(s.os?.big?.[0]?.[0]).toBe(T0 + 9 * 60_000);
    expect(s.end).toBe(AUTO_NO_END);
  });
  it("배가 움직이는 중엔 켜지 않는다 (409)", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, os: 0 })) };
    await expect(startAutoFish(a, SPOT, 1, T0)).rejects.toMatchObject({ status: 409, code: "YACHT_MOVING" });
  });
});

describe("먼바다 직접 낚시", () => {
  it("어장 위에 닻을 내렸으면 먼바다 물고기를 고른다 (대물·월척은 크기로 — 감을 때)", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 2 })) };
    for (let i = 0; i < 6; i++) {
      const t = T0 + i * 10 * 60_000;
      const r = await castLine(a, SPOT, t);
      const got = await reelIn(a, r.ticket, true, t + r.biteInMs + r.reelMs + 50);
      const id = got.result?.id ?? null;
      if (id) expect(isOpenSeaFishId(id.replace(/_(big|giant)$/, "")) || isOpenSeaFishId(id)).toBe(true);
    }
  });
  it("어장 밖에 닻이면 바닷가 물고기", async () => {
    const a = acct();
    where.value = { [a]: at(Y({ sea: true, anc: true, os: 0 })) };
    const r = await castLine(a, SPOT, T0);
    const got = await reelIn(a, r.ticket, true, T0 + r.biteInMs + r.reelMs + 50);
    if (got.result) expect(isOpenSeaFishId(got.result.id)).toBe(false);
  });
});
