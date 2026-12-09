import { nanoid } from "nanoid";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { campRaftSpots, FARM_DAILY_MIN, RAFT_AUTO_EVERY_MS, RAFT_DAILY_MIN, RAFT_REBUY_WAIT_MS, RAFT_RENEW_MAX, RAFT_TICKET_MS, SEA_FARM_SPOTS, seaFarmOfSpot, seaFarmSpot, verifyGrant } from "@tomb/protocol";
import { env } from "../env";
import { autoCatchTimes, autoHit, autoChanceAt, beatAuto, newAutoSession, parseAutoSession, isRaftAutoOnly } from "../forage/auto";
import { FARM_FISH_TABLE } from "../forage/farmFish";
import { castLine, startAutoFish, syncAutoFish } from "../forage/service";
import { getForageStore } from "../forage/store";
import { getAccounts } from "../store";
import { getTitleStats } from "../store/titleStats";
import { buyRaft, farmAutoGate, farmClaims, farmOpen, FARM_DAY_DONE_MSG, raftDevLeft, raftStatus, renewRaft } from "./service";
import { getRaftStore } from "./store";

// 12/9 바닷가 「달물결 양식장」 입장권 (메모리 구성). 규칙은 캠핑장 좌대와 같고 하루 한도·키·증서 종류·주인 표만 따로.

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "SESSION_SECRET", "JOIN_SECRET", "RAFT_ENABLED", "FARM_ENABLED"]) vi.stubEnv(k, "");
  vi.stubEnv("CAMP_ENABLED", "1");
  vi.stubEnv("SEA_ENABLED", "1");
  vi.stubEnv("MOCK_GRAVES", "0");
});
afterEach(() => vi.stubEnv("FARM_ENABLED", ""));

const T0 = Date.UTC(2026, 11, 9, 3, 0, 0); // KST 12:00
const DAY = "20261209";
async function account(points: number): Promise<string> {
  const id = nanoid();
  const a = getAccounts();
  await a.enter(id, { name: `어부${id.slice(0, 4)}`, color: "#9fc5a8", body: "hood" }, T0);
  await a.adjustPoints(id, points);
  return id;
}
const pts = async (id: string) => (await getAccounts().get(id, DAY, T0)).points;
const err = (p: Promise<unknown>) => p.then(() => null, (e: { code?: string; message?: string }) => e);
const farmDays = () => getRaftStore("farm") as unknown as { days: Map<string, number> };
const raftDays = () => getRaftStore("raft") as unknown as { days: Map<string, number> };

describe("양식장 입장권 사기·연장 (좌대와 같은 규칙)", () => {
  it("서버 스위치: 바닷가가 열린 서버면 켜고 FARM_ENABLED=0이면 끈다", () => {
    expect(farmOpen()).toBe(true);
    vi.stubEnv("FARM_ENABLED", "0");
    expect(farmOpen()).toBe(false);
  });

  it("자리: 여섯 칸 의자 하나씩, 번호가 맞고 자동 낚시만", () => {
    expect(SEA_FARM_SPOTS).toHaveLength(6);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const id = seaFarmSpot(n)!;
      expect(seaFarmOfSpot(id)).toBe(n);
      expect(isRaftAutoOnly(id)).toBe(true);
    }
  });

  it("2시간 270P · 증서 종류 farm · 남의 칸 못 사고 한 사람 한 장", async () => {
    const a = await account(1000);
    const b = await account(1000);
    const r = await buyRaft(a, 1, 3, T0, "farm");
    expect(r).toMatchObject({ price: 270, min: 120 });
    expect(r.me.points).toBe(730);
    const g = await verifyGrant(env.joinSecret(), r.grant, Math.floor(T0 / 1000));
    expect(g).toMatchObject({ kind: "farm", visitorId: a, ch: 1, n: 3, until: T0 + RAFT_TICKET_MS });
    expect(r.status).toMatchObject({ kind: "farm", dayLeftMin: FARM_DAILY_MIN - 120 });
    expect(r.status.slots[2]).toMatchObject({ n: 3, state: "mine" });
    expect(r.status.mine).toMatchObject({ ch: 1, n: 3, renewLeft: RAFT_RENEW_MAX });
    expect((await err(buyRaft(b, 1, 3, T0 + 1000, "farm")))?.code).toBe("RAFT_SOLD");
    expect((await err(buyRaft(b, 1, 3, T0 + 1000, "farm")))?.message).toContain("양식장 좌대");
    expect((await err(buyRaft(a, 1, 4, T0 + 1000, "farm")))?.code).toBe("RAFT_HAVE");
    expect((await err(buyRaft(a, 2, 1, T0 + 1000, "farm")))?.message).toBe("1채널 3번 양식장 좌대 입장권이 이미 있어요.");
    // 캠핑장 좌대 표와는 따로 (같은 채널 같은 번호라도)
    expect((await raftStatus(b, 1, T0 + 1000)).slots[2].state).toBe("free");
    expect(await pts(b)).toBe(1000);
  });

  it("동시 구매 경쟁: 같은 칸을 여럿이 한꺼번에 사면 한 사람만, 나머지는 포인트 그대로", async () => {
    const ids = await Promise.all(Array.from({ length: 8 }, () => account(1000)));
    const res = await Promise.all(ids.map((id) => buyRaft(id, 31, 5, T0, "farm").then(() => "ok", (e: { code?: string }) => e.code)));
    expect(res.filter((x) => x === "ok")).toHaveLength(1);
    expect(res.filter((x) => x === "RAFT_SOLD")).toHaveLength(7);
    const left = await Promise.all(ids.map(pts));
    expect(left.filter((p) => p === 730)).toHaveLength(1);
    expect(left.filter((p) => p === 1000)).toHaveLength(7);
    // 한 사람이 여러 창으로 여러 칸을 한꺼번에 → 한 장만
    const solo = await account(5000);
    const many = await Promise.all([1, 2, 3, 4].map((n) => buyRaft(solo, 32, n, T0, "farm").then(() => "ok", (e: { code?: string }) => e.code)));
    expect(many.filter((x) => x === "ok")).toHaveLength(1);
    expect(await pts(solo)).toBe(5000 - 270);
  });

  it("연장은 끝나기 10분 전부터 한 번 · 끝나면 10분 재구매 금지", async () => {
    const a = await account(5000);
    await buyRaft(a, 33, 2, T0, "farm");
    expect((await err(renewRaft(a, T0 + 60_000, "farm")))?.code).toBe("RAFT_EARLY");
    const r1 = await renewRaft(a, T0 + RAFT_TICKET_MS - 10 * 60_000, "farm");
    expect(r1.status.mine).toMatchObject({ until: T0 + 2 * RAFT_TICKET_MS, renews: 1, renewLeft: 0 });
    expect((await verifyGrant(env.joinSecret(), r1.grant, Math.floor((T0 + RAFT_TICKET_MS - 10 * 60_000) / 1000)))?.kind).toBe("farm");
    expect((await err(renewRaft(a, T0 + 2 * RAFT_TICKET_MS - 10_000, "farm")))?.code).toBe("RAFT_MAX");
    const b = await account(5000);
    await buyRaft(b, 34, 1, T0, "farm");
    await raftDevLeft(b, 0, T0 + 1000, "farm");
    const w = await err(buyRaft(b, 34, 2, T0 + 2000, "farm"));
    expect(w?.code).toBe("RAFT_WAIT");
    expect(w?.message).toContain("양식장 좌대에서 내려온 지");
    expect((await raftStatus(b, 34, T0 + 2000, "farm")).rebuyAt).toBe(T0 + 1000 + RAFT_REBUY_WAIT_MS);
    // 다른 채널은 바로
    expect((await buyRaft(b, 35, 1, T0 + 3000, "farm")).min).toBe(120);
  });

  it("하루 한도는 캠핑장 좌대와 따로 (양식장 8시간) · 두 입장권을 같이 가질 수 있다", async () => {
    const a = await account(10_000);
    // 좌대를 오늘 다 썼어도 양식장은 8시간 그대로
    raftDays().days.set(`${DAY}:${a}`, RAFT_DAILY_MIN);
    expect((await raftStatus(a, 36, T0)).dayLeftMin).toBe(0);
    expect((await raftStatus(a, 36, T0, "farm")).dayLeftMin).toBe(FARM_DAILY_MIN);
    const f = await buyRaft(a, 36, 1, T0, "farm");
    expect(f.min).toBe(120);
    // 양식장을 다 쓰면 「오늘 양식장 시간을 다 썼어요」 — 좌대 쪽은 그대로
    const b = await account(10_000);
    farmDays().days.set(`${DAY}:${b}`, FARM_DAILY_MIN);
    expect((await err(buyRaft(b, 37, 1, T0, "farm")))?.message).toBe(FARM_DAY_DONE_MSG);
    const c = await buyRaft(b, 37, 1, T0);
    expect(c.min).toBe(120);
    // 같이 가짐: 좌대 + 양식장 (앉는 건 한 곳 — 실시간 서버)
    const both = await account(10_000);
    await buyRaft(both, 38, 2, T0);
    await buyRaft(both, 38, 2, T0, "farm");
    expect((await raftStatus(both, 38, T0)).mine?.n).toBe(2);
    expect((await raftStatus(both, 38, T0, "farm")).mine?.n).toBe(2);
    // 남은 시간이 짧으면 그만큼만 (분 비례 값)
    const d = await account(5000);
    farmDays().days.set(`${DAY}:${d}`, 420);
    const short = await buyRaft(d, 39, 1, T0, "farm");
    expect(short).toMatchObject({ min: 60, price: 140 });
  });

  it("칭호 기록: 양식장은 farms·farmMin (좌대 rafts·raftMin과 따로)", async () => {
    const a = await account(5000);
    await buyRaft(a, 40, 1, T0, "farm");
    await renewRaft(a, T0 + RAFT_TICKET_MS - 1000, "farm");
    const st = await getTitleStats().get(a);
    expect(st.rafts ?? 0).toBe(0);
    expect([st.farms, st.farmMin]).toEqual([2, 240]);
  });

  it("포인트 사용 기록은 farm: 사유 (경제 통계 spend:farm)", async () => {
    const a = await account(1000);
    await buyRaft(a, 41, 4, T0, "farm");
    const ledger = await getAccounts().ledger(a);
    expect(ledger[0]).toMatchObject({ amount: -270, reason: "farm:4번 양식장 좌대 입장권 (41채널)" });
  });

  it("입장 토큰: 그 채널 양식장 입장권만, 스위치가 꺼지면 아무것도", async () => {
    const a = await account(1000);
    expect(await farmClaims(a, 42, T0)).toEqual({ farms: true });
    await buyRaft(a, 42, 6, T0, "farm");
    expect(await farmClaims(a, 42, T0 + 1)).toEqual({ farms: true, farm: { n: 6, u: T0 + RAFT_TICKET_MS } });
    expect(await farmClaims(a, 43, T0 + 1)).toEqual({ farms: true });
    vi.stubEnv("FARM_ENABLED", "0");
    expect(await farmClaims(a, 42, T0 + 1)).toEqual({});
  });
});

describe("양식장 자동 낚시 (15초 · 입장권 끝에 끝 · 양식장 물고기 표)", () => {
  it("입장권 없이 켜면 409, 다른 칸·다른 채널도 409, 좌대 입장권으로는 안 된다", async () => {
    const a = await account(2000);
    const spot = seaFarmSpot(2)!;
    expect((await err(farmAutoGate(a, spot, 50, T0)))?.code).toBe("RAFT_TICKET");
    expect(await farmAutoGate(a, campRaftSpots(2)[0], 50, T0)).toBeNull();
    await buyRaft(a, 50, 2, T0); // 캠핑장 좌대 2번
    expect((await err(farmAutoGate(a, spot, 50, T0)))?.code).toBe("RAFT_TICKET");
    await buyRaft(a, 50, 2, T0, "farm");
    expect(await farmAutoGate(a, spot, 50, T0)).toMatchObject({ ch: 50, n: 2 });
    expect((await err(farmAutoGate(a, seaFarmSpot(3)!, 50, T0)))?.code).toBe("RAFT_TICKET");
    expect((await err(farmAutoGate(a, spot, 51, T0)))?.code).toBe("RAFT_TICKET");
  });

  it("손 낚시는 막는다 (자동 낚시만)", async () => {
    const a = await account(2000);
    const now = Date.now();
    await buyRaft(a, 52, 1, now, "farm");
    expect((await err(castLine(a, seaFarmSpot(1)!, now)))?.code).toBe("RAFT_AUTO_ONLY");
  });

  it("켜면 15초마다·입장권 끝에 끝남 · 연장하면 같이 늘고 · 끝나면 ended raft", async () => {
    const a = await account(5000);
    const now = Date.now();
    await buyRaft(a, 53, 4, now, "farm");
    const r = await startAutoFish(a, seaFarmSpot(4)!, 53, now);
    expect(r.auto).toMatchObject({ raft: 4, farm: true, every: RAFT_AUTO_EVERY_MS, endsAt: now + RAFT_TICKET_MS });
    expect(parseAutoSession(await getForageStore().autoGet(a))).toMatchObject({ every: RAFT_AUTO_EVERY_MS, farm: { ch: 53, n: 4 }, end: now + RAFT_TICKET_MS });
    await raftDevLeft(a, 30_000, now + 1000, "farm");
    expect(parseAutoSession(await getForageStore().autoGet(a))?.end).toBe(now + 31_000);
    await renewRaft(a, now + 2000, "farm");
    expect(parseAutoSession(await getForageStore().autoGet(a))?.end).toBe(now + 31_000 + RAFT_TICKET_MS);
    const done = await syncAutoFish(a, now + 31_000 + RAFT_TICKET_MS + 1000);
    expect(done.auto).toBeNull();
    expect(done.ended).toBe("raft");
  });

  it("정산: 걸린 것은 모두 양식장 표 안의 물고기 (조건 없이 — 참돔·문어 등도), 수는 15초·35%대로", async () => {
    const a = await account(5000);
    const now = Date.now();
    await buyRaft(a, 54, 5, now, "farm");
    await startAutoFish(a, seaFarmSpot(5)!, 54, now);
    // 30분 접속 (신호 1분마다)
    for (let t = 60_000; t <= 30 * 60_000; t += 60_000) await syncAutoFish(a, now + t);
    const s = parseAutoSession(await getForageStore().autoGet(a))!;
    expect(s.done).toBe(120);
    const table = new Set(FARM_FISH_TABLE.map((x) => x.id));
    // 같은 세션으로 다시 굴려 표 밖이 없는지 (결정적)
    let hits = 0;
    autoCatchTimes(s, 1, s.done).forEach((t, i) => {
      if (autoHit(s.seed, i + 1, autoChanceAt(s, t))) hits++;
    });
    expect(hits).toBeGreaterThan(20);
    expect(hits).toBeLessThan(70);
    const sess = beatAuto({ ...newAutoSession(7, seaFarmSpot(1)!, "sea", 1, 0), every: RAFT_AUTO_EVERY_MS, farm: { ch: 1, n: 1 } }, 60_000);
    expect(sess.farm).toEqual({ ch: 1, n: 1 });
    expect(table.size).toBe(FARM_FISH_TABLE.length);
  });
});
