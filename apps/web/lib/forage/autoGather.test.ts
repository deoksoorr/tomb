import { nanoid } from "nanoid";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DIG_ZONE, GARDEN_ZONE, QUARRY_ZONE, tideOpen, WORK_BAG_FULL_MSG, WORK_ZONES, workColliders, type PeerWhere, type WorkSpot } from "@tomb/protocol";
import { AUTO_FISH_EVERY_MS, AUTO_NO_END, autoCatchTimes, autoGatherExtra, autoTriesTotal, autoGatherCandidates, autoGatherEndText, autoGatherLine, autoHit, autoEndText, autoSessionGot, beatAuto, DIG_SITE_FLAT_ONLY_AT_LOW_TIDE, rollAutoGather, workPoolWheres, workWheres, type AutoSession } from "./auto";
import { autoLeftSpot, autoSpotMap } from "./autoSpot";
import { BAG_MAX, bagCount, GATHER_NODES, speciesById, STACK_MAX } from "./catalog";
import { conditionsAt } from "./rules";
import { AutoFishSchema } from "./schemas";
import { getForageStore } from "./store";
import { kstDay } from "../store/accounts";
import { getAccounts } from "../store";
import { forgetTitles } from "../titlesServer";

// 11/30 자동 채집 일터 (바닷가 발굴 현장·채석장, 캠핑장 텃밭). 자동 낚시와 같은 세션 기계 — 실시간 서버 위치(whereOf)는 가짜로 준다

const where = vi.hoisted(() => ({ value: null as Record<string, PeerWhere> | null }));
vi.mock("../ban", async (orig) => ({ ...(await orig<typeof import("../ban")>()), whereOf: vi.fn(async () => where.value) }));
const quest = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock("../retainQuest", async (orig) => {
  const m = await orig<typeof import("../retainQuest")>();
  return {
    ...m,
    questHook: (...a: Parameters<typeof m.questHook>) => {
      quest.calls.push(a);
      return m.questHook(...a);
    },
  };
});

const { castLine, endAutoFishOnLeave, markAutoClosing, startAutoFish, stopAutoFish, syncAutoFish } = await import("./service");
const { getOpsLog } = await import("../store/opsLog");

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});
beforeEach(() => {
  where.value = null;
  quest.calls = [];
});
afterEach(() => {
  vi.clearAllMocks();
});

const MIN = 60_000;
const PIER = "f_1172_932"; // 마을 호수 잔교 끝
const T0 = Date.UTC(2026, 10, 12, 3, 0); // KST 12:00
const acct = () => `t-gath-${nanoid(8)}`;
const DIG1 = DIG_ZONE.spots[0];
const ORE1 = QUARRY_ZONE.spots[0];
const HERB1 = GARDEN_ZONE.spots[0];
const at = (s: WorkSpot, map: "sea" | "camp", dx = 0, ch = 1): PeerWhere => ({ ch, sid: 1, x: s.x + dx, y: s.y, map });
const session = async (a: string) => JSON.parse((await getForageStore().autoGet(a)) ?? "null") as AutoSession | null;
const tries = (ms: number) => Math.floor(ms / AUTO_FISH_EVERY_MS);
const hitsIn = (seed: number, from: number, to: number) => {
  let n = 0;
  for (let k = from; k <= to; k++) if (autoHit(seed, k)) n++;
  return n;
};
/** 물이 빠진(true)·찬(false) 때를 T0 뒤에서 찾는다 */
function tideAt(open: boolean): number {
  for (let t = T0; t < T0 + 6 * 60 * MIN; t += MIN) if (tideOpen(t) === open) return t;
  throw new Error("no tide");
}
/** 가방을 n칸 채운다 (12/10 한 종 한도가 없어져 대개 붕어 한 종으로 — STACK_MAX씩 종을 바꾼다) */
async function fillBag(a: string, n: number) {
  const ids = ["f_carp", "f_crucian", "f_catfish", "f_bass", "f_bluegill", "f_minnow", "f_chub", "f_loach", "f_smelt", "f_sweetfish", "f_bullhead"];
  let left = n;
  for (const id of ids) {
    if (left <= 0) break;
    expect(speciesById(id)).toBeTruthy();
    const k = Math.min(STACK_MAX, left);
    await getForageStore().grantAuto(a, kstDay(T0), Array.from({ length: k }, () => ({ id, size: 0 })), STACK_MAX);
    left -= k;
  }
  expect(left).toBe(0);
  expect(bagCount((await getForageStore().snapshot(a, kstDay(T0), 1)).bag)).toBe(n);
}

/** 가방 합을 n으로 (모자란 만큼 붕어를 더 넣는다) */
async function fillBag2(a: string, n: number) {
  const have = bagCount((await getForageStore().snapshot(a, kstDay(T0), 1)).bag);
  if (n > have) await getForageStore().grantAuto(a, kstDay(T0), Array.from({ length: n - have }, () => ({ id: "f_crucian", size: 0 })), STACK_MAX);
  expect(bagCount((await getForageStore().snapshot(a, kstDay(T0), 1)).bag)).toBe(n);
}

describe("일터가 뽑는 것", () => {
  it("발굴 현장 = 바닷가 모래 파기(백사장·빌린 호숫가) · 채석장 = 바닷가 광석 지점 · 텃밭 = 캠핑장 약초 지점 (곤충·갯벌 구멍·갈매기 깃털·바다 없음)", () => {
    expect(new Set(workWheres("dig"))).toEqual(new Set(["lakeside", "beach"]));
    expect(workWheres("quarry")).toEqual(expect.arrayContaining(["searock", "tidepool", "beach", "hill"]));
    expect(workWheres("garden")).toEqual(expect.arrayContaining(["forest", "campwood", "campbank"]));
    for (const z of WORK_ZONES) expect(workWheres(z.id)).not.toContain("sea");
    for (const z of ["quarry", "garden"] as const) expect(workPoolWheres(z, T0)).not.toContain("flat");
  });

  it("갈래마다 그 갈래만 (발굴품·광석·약초) · 곤충·물고기는 없다", () => {
    for (const ph of [T0, T0 + 9 * 60 * MIN]) {
      const cond = conditionsAt(ph);
      for (const [z, cat] of [
        ["dig", "dig"],
        ["quarry", "ore"],
        ["garden", "herb"],
      ] as const) {
        const list = autoGatherCandidates(z, ph, cond);
        expect(list.length, `${z}`).toBeGreaterThan(0);
        for (const s of list) expect(s.cat).toBe(cat);
      }
    }
    expect(autoGatherCandidates("dig", T0, conditionsAt(T0)).map((s) => s.id)).not.toContain("d_gullfeather");
  });

  it("발굴 현장 갯벌 규칙: 모래 발굴품은 늘, 갯벌 조개·게는 물이 빠진 동안만 (DIG_SITE_FLAT_ONLY_AT_LOW_TIDE)", () => {
    expect(DIG_SITE_FLAT_ONLY_AT_LOW_TIDE).toBe(true);
    const low = tideAt(true);
    const high = tideAt(false);
    expect(workPoolWheres("dig", low)).toContain("flat");
    expect(workPoolWheres("dig", high)).not.toContain("flat");
    const ids = (t: number) => autoGatherCandidates("dig", t, conditionsAt(t)).map((s) => s.id);
    expect(ids(low)).toContain("d_clam");
    expect(ids(high)).not.toContain("d_clam");
    // 모래 것은 물때와 상관없이
    for (const id of ids(high)) expect(speciesById(id)!.where.includes("flat") && !speciesById(id)!.where.some((w) => w === "beach" || w === "lakeside")).toBe(false);
  });

  it("굴림은 시드 + 번호로 결정적, 크기 없음, 물고기 굴림과 다른 키", () => {
    const a = rollAutoGather(77, 3, "quarry", T0);
    expect(a).toEqual(rollAutoGather(77, 3, "quarry", T0));
    expect(a!.size).toBe(0);
    expect(autoGatherCandidates("quarry", T0, conditionsAt(T0)).map((s) => s.id)).toContain(a!.id);
  });

  it("글귀", () => {
    expect(autoGatherEndText(0)).toBe("자동 채집 끝");
    expect(autoGatherEndText(4)).toBe("자동 채집 끝. 4개 캤어요.");
    expect(autoGatherLine([{ id: "o_mongdol", isNew: false }], (id) => speciesById(id)!.name)).toBe("몽돌");
    expect(autoGatherLine([{ id: "o_mongdol", isNew: false }, { id: "o_basalt", isNew: true }], (id) => speciesById(id)!.name, { earned: 3, pending: 0 })).toBe("2개 · 현무암 조각 외 1 · 새 도감 +3P");
  });

  it("손 채집 지점은 일터 안(+8px)·막는 상자 위에 없다", () => {
    const inR = (r: { x: number; y: number; w: number; h: number }, x: number, y: number, m: number) => x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m;
    for (const n of GATHER_NODES) {
      const map = n.map ?? "village";
      for (const z of WORK_ZONES) if (z.map === map) expect(inR(z.area, n.x, n.y, 8), `${n.id} ~ ${z.id}`).toBe(false);
      for (const r of workColliders(map)) expect(inR(r, n.x, n.y, 0), `${n.id} 막는 상자`).toBe(false);
    }
  });
});

describe("자동 채집 켜기 (일터 자리만 · 그 자리에 서 있을 때만)", () => {
  it("입력 검증: 자동 켜기는 일터 자리를 받고, 손 낚시(던지기)는 일터 자리에서 안 된다 (자동만)", async () => {
    expect(AutoFishSchema.safeParse({ action: "start", spot: DIG1.id }).success).toBe(true);
    expect(AutoFishSchema.safeParse({ action: "start", spot: "g_1_1" }).success).toBe(false);
    const a = acct();
    where.value = { [a]: at(DIG1, "sea") };
    await expect(castLine(a, DIG1.id, T0)).rejects.toMatchObject({ status: 400 });
  });

  it("자리에서 멀면 409 NOT_AT_SPOT, 접속해 있지 않으면 NOT_IN_GAME, 실시간 서버를 모르면 막지 않는다", async () => {
    const a = acct();
    where.value = { [a]: at(DIG1, "sea", 30) };
    await expect(startAutoFish(a, DIG1.id, 1, T0)).rejects.toMatchObject({ status: 409, code: "NOT_AT_SPOT" });
    where.value = { [a]: at(DIG1, "camp") };
    await expect(startAutoFish(a, DIG1.id, 1, T0)).rejects.toMatchObject({ status: 409, code: "NOT_IN_GAME" });
    where.value = null;
    const r = await startAutoFish(a, DIG1.id, 1, T0);
    expect(r.auto).toMatchObject({ spot: DIG1.id, work: "dig", today: 0 });
  });

  it("그 맵이 닫힌 서버면 409 MAP_CLOSED", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("CAMP_ENABLED", "");
    try {
      const a = acct();
      where.value = { [a]: at(HERB1, "camp") };
      await expect(startAutoFish(a, HERB1.id, 1, T0)).rejects.toMatchObject({ status: 409, code: "MAP_CLOSED" });
    } finally {
      vi.stubEnv("VERCEL_ENV", "");
    }
  });

  it("가방이 이미 가득이면 켜지 않는다 (409 BAG_FULL)", async () => {
    const a = acct();
    await fillBag(a, BAG_MAX);
    where.value = { [a]: at(ORE1, "sea") };
    await expect(startAutoFish(a, ORE1.id, 1, T0)).rejects.toMatchObject({ status: 409, code: "BAG_FULL", message: WORK_BAG_FULL_MSG });
  });
});

describe("자동 채집 정산 (자동 낚시와 같은 30초 · 25%)", () => {
  it("30분 보이는 채 정산: 30초마다 한 번, 걸린 번호만 그 시각 조건으로 · 그날 autoG만 (채집 수·미션 안 셈) · 도감은 채운다", async () => {
    const a = acct();
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    const s0 = (await session(a))!;
    expect(s0.g).toBe("ore");
    quest.calls = [];
    const r = await syncAutoFish(a, T0 + 30 * MIN);
    const s = beatAuto(s0, T0 + 30 * MIN);
    const want = autoCatchTimes(s, 1, tries(30 * MIN))
      .map((t, i) => ({ t, k: i + 1 }))
      .filter(({ k }) => autoHit(s0.seed, k))
      .map(({ t, k }) => rollAutoGather(s0.seed, k, "quarry", t)!.id);
    expect(want.length).toBe(hitsIn(s0.seed, 1, tries(30 * MIN)));
    expect(r.items.map((x) => x.id)).toEqual(want);
    expect(r.missed).toBe(tries(30 * MIN) - want.length);
    expect(r.auto).toMatchObject({ work: "quarry", today: want.length });
    expect(r.state.today).toEqual({ fish: 0, gather: 0, auto: 0, autoG: want.length });
    for (const id of new Set(want)) expect(r.state.dex[id]?.n).toBeGreaterThan(0);
    expect(quest.calls).toEqual([]);
    // 다시 정산해도 더 안 나온다
    expect((await syncAutoFish(a, T0 + 30 * MIN)).items).toHaveLength(0);
  });

  it("12/8 채집 추가 획득 +%(태양 칭호 20%)는 자동 채집에도: 캔 것마다 그 확률로 같은 것 1개 더 (간격은 그대로)", async () => {
    const a = acct();
    await getAccounts().enter(a, { name: "태양", color: "#e8d9b0", body: "hood" }, T0);
    await getAccounts().setTitle(a, "t_burn1m");
    // 12/9 능력은 능력 칭호 칸 기준
    await getAccounts().setPerkTitle(a, "t_burn1m");
    forgetTitles(a);
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    const s0 = (await session(a))!;
    expect(s0.fx?.r).toEqual([[AUTO_NO_END, 0.2]]);
    const r = await syncAutoFish(a, T0 + 30 * MIN);
    const s = beatAuto(s0, T0 + 30 * MIN);
    expect(autoTriesTotal(s)).toBe(tries(30 * MIN));
    const want: string[] = [];
    let extra = 0;
    autoCatchTimes(s, 1, tries(30 * MIN)).forEach((t, i) => {
      const k = i + 1;
      if (!autoHit(s0.seed, k)) return;
      const id = rollAutoGather(s0.seed, k, "quarry", t)!.id;
      want.push(id);
      if (autoGatherExtra(s0, k, "ore", t)) {
        want.push(id);
        extra++;
      }
    });
    expect(extra).toBeGreaterThan(0);
    expect(r.items.map((x) => x.id)).toEqual(want);
  });

  it("끊겼던 동안(신호 사이 40분 넘게)은 세지 않는다", async () => {
    const a = acct();
    where.value = { [a]: at(HERB1, "camp") };
    await startAutoFish(a, HERB1.id, 1, T0);
    await syncAutoFish(a, T0 + 10 * MIN);
    await syncAutoFish(a, T0 + 70 * MIN);
    const s = (await session(a))!;
    expect(s.segs.reduce((n, [x, y]) => n + (y - x), 0)).toBe(10 * MIN);
  });

  it("한 번에 하나: 자동 낚시 중에 자동 채집을 켜면 낚시를 정산하고 끝낸다 (반대도)", async () => {
    const a = acct();
    where.value = null;
    await startAutoFish(a, PIER, 1, T0);
    where.value = { [a]: at(DIG1, "sea") };
    const r = await startAutoFish(a, DIG1.id, 1, T0 + 20 * MIN);
    expect(r.auto?.work).toBe("dig");
    // 20분어치 물고기는 정산되어 들어왔다
    expect(r.state.today.auto).toBeGreaterThan(0);
    expect((await session(a))!.g).toBe("dig");
    where.value = null;
    const r2 = await startAutoFish(a, PIER, 1, T0 + 40 * MIN);
    expect(r2.auto?.work).toBeUndefined();
    expect((await session(a))!.g).toBeUndefined();
    expect(r2.state.today.autoG).toBeGreaterThan(0);
  });

  it("가방이 가득 차면 끝나고(ended full) 더 넣지 않는다 · 기록 「가방 가득」", async () => {
    const a = acct();
    await fillBag(a, BAG_MAX - 1);
    where.value = { [a]: at(DIG1, "sea") };
    await startAutoFish(a, DIG1.id, 1, T0);
    const seed = (await session(a))!.seed;
    // 한 번이라도 걸릴 만큼 기다린다
    let k = 1;
    while (!autoHit(seed, k)) k++;
    const r = await syncAutoFish(a, T0 + (k + 4) * AUTO_FISH_EVERY_MS + 1);
    expect(r.ended).toBe("full");
    expect(r.full).toBe(true);
    expect(r.auto).toBeNull();
    expect(await getForageStore().autoGet(a)).toBeNull();
    expect(r.items.length).toBe(1);
    const after = await syncAutoFish(a, T0 + 60 * MIN);
    expect(after.items).toHaveLength(0);
    const log = (await getOpsLog().ofAccount("conn", a)).filter((e) => e.k === "mv");
    expect(log.map((e) => [e.m, (e as { via?: string }).via ?? null])).toEqual(
      expect.arrayContaining([
        ["fishStart", null],
        ["fishStop", "workFull"],
      ]),
    );
  });

  it("12/10 한 종 99개 제한 없음: 그 종이 99개를 넘어도 가방 한도 전이면 계속 넣는다", async () => {
    const a = acct();
    where.value = { [a]: at(HERB1, "camp") };
    await startAutoFish(a, HERB1.id, 1, T0);
    const seed = (await session(a))!.seed;
    let k = 1;
    while (!autoHit(seed, k)) k++;
    const t = autoCatchTimes({ ...(await session(a))!, segs: [[T0, T0 + (k + 1) * AUTO_FISH_EVERY_MS]] }, k, k)[0];
    const c = rollAutoGather(seed, k, "garden", t)!;
    // 그 종을 예전 한 칸 한도(99)보다 많이 미리 채운다 (가방 합 150 — 가득 아님)
    await getForageStore().grantAuto(a, kstDay(T0), Array.from({ length: 150 }, () => ({ id: c.id, size: 0 })), STACK_MAX, "gather");
    const r = await syncAutoFish(a, T0 + k * AUTO_FISH_EVERY_MS + 1);
    expect(r.ended).toBeUndefined();
    expect(r.auto).not.toBeNull();
    expect(r.items.every((x) => x.kept)).toBe(true);
    expect(r.state.bag[c.id]).toBeGreaterThan(150);
  });

  it("12/10 가방을 넓히면(650) 가득이던 가방으로 다시 켤 수 있고, 새 한도에서 끝난다 · 관리자 기록 「자동 채집 해제」", async () => {
    const a = acct();
    await fillBag(a, BAG_MAX);
    where.value = { [a]: at(ORE1, "sea") };
    await expect(startAutoFish(a, ORE1.id, 1, T0)).rejects.toMatchObject({ code: "BAG_FULL" });
    await getAccounts().enter(a, { name: `채집${a.slice(-4)}`, color: "#9fc5a8", body: "hood" }, T0);
    await getAccounts().adjustPoints(a, 20_000);
    expect(await getForageStore().buyBag(a, 0, 20_000, "bag:시험", T0)).toMatchObject({ ok: true, level: 1 });
    const on = await startAutoFish(a, ORE1.id, 1, T0);
    expect(on.state.bagMax).toBe(650);
    expect(on.auto?.work).toBe("quarry");
    await fillBag2(a, 649);
    const seed = (await session(a))!.seed;
    let k = 1;
    while (!autoHit(seed, k)) k++;
    // 해제 기록은 그 정산 시각(now)의 날짜 키에
    const before = (await getForageStore().bagStats([kstDay(T0)]))[0].gatherEnd ?? 0;
    const r = await syncAutoFish(a, T0 + (k + 4) * AUTO_FISH_EVERY_MS + 1);
    expect(r.ended).toBe("full");
    expect(bagCount(r.state.bag)).toBe(650);
    await new Promise((res) => setTimeout(res, 0));
    expect((await getForageStore().bagStats([kstDay(T0)]))[0].gatherEnd).toBe(before + 1);
  });

  it("끄기: 정산하고 끝 (ended stop)", async () => {
    const a = acct();
    where.value = { [a]: at(HERB1, "camp") };
    await startAutoFish(a, HERB1.id, 1, T0);
    const r = await stopAutoFish(a, T0 + 5 * MIN);
    expect(r.ended).toBe("stop");
    expect(r.auto).toBeNull();
  });
});

describe("떠남 규칙 (자동 낚시와 같다)", () => {
  it("일터 자리의 맵: 바닷가·캠핑장", () => {
    expect(autoSpotMap(DIG1.id)).toBe("sea");
    expect(autoSpotMap(ORE1.id)).toBe("sea");
    expect(autoSpotMap(HERB1.id)).toBe("camp");
    const s = { spot: HERB1.id, ch: 1 };
    expect(autoLeftSpot(s, true, at(HERB1, "camp"))).toBeNull();
    expect(autoLeftSpot(s, true, at(HERB1, "sea"))).toBe("fishMap");
    expect(autoLeftSpot(s, true, at(HERB1, "camp", 0, 2))).toBe("fishChannel");
  });

  it("버스로 다른 맵에 간 뒤 정산: 마지막 신호까지만 치고 끝", async () => {
    const a = acct();
    where.value = { [a]: at(DIG1, "sea") };
    await startAutoFish(a, DIG1.id, 1, T0);
    await syncAutoFish(a, T0 + 3 * MIN);
    where.value = { [a]: { ch: 1, sid: 1, x: 100, y: 100 } };
    const r = await syncAutoFish(a, T0 + 30 * MIN);
    expect(r.ended).toBe("stop");
    expect(await getForageStore().autoGet(a)).toBeNull();
  });

  it("집 들어감: 그 순간 끝", async () => {
    const a = acct();
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    const r = await endAutoFishOnLeave(a, T0 + 6 * MIN, "fishHouse");
    expect(r?.ended).toBe("stop");
    expect(await getForageStore().autoGet(a)).toBeNull();
  });
});

describe("창의 「자동 … 중 N」은 세션마다 0부터 (11/30 운영자: 텃밭 → 채석장에서 앞 숫자가 이어졌다)", () => {
  /** 창이 하는 대로: 켜는 응답은 0부터, 정산마다 더한다 */
  type Resp = { items: readonly unknown[]; gear?: readonly unknown[] };
  const panel = () => {
    let got = 0;
    return { start: (r: Resp) => (got = autoSessionGot(got, r, true)), sync: (r: Resp) => (got = autoSessionGot(got, r)), get: () => got };
  };

  it("캠핑장 텃밭 → 버스 → 바닷가 채석장: 채석장 창은 0부터, 텃밭 끝 알림은 텃밭에서 캔 수만", async () => {
    const a = acct();
    where.value = { [a]: at(HERB1, "camp") };
    const garden = panel();
    garden.start(await startAutoFish(a, HERB1.id, 1, T0));
    let r = await syncAutoFish(a, T0 + 30 * MIN);
    garden.sync(r);
    const herbGot = r.items.length;
    expect(herbGot).toBeGreaterThan(0);
    expect(garden.get()).toBe(herbGot);
    // 버스로 바닷가에 내렸다 (텃밭 창이 닫히며 끈다 — 서버가 먼저 끝냈으면 빈 응답)
    where.value = { [a]: at(ORE1, "sea") };
    const stop = await stopAutoFish(a, T0 + 31 * MIN);
    garden.sync(stop);
    expect(autoGatherEndText(garden.get())).toBe(`자동 채집 끝. ${herbGot + stop.items.length}개 캤어요.`);
    // 채석장: 새 세션 — 하루 합계(today)는 이어지지만 창의 숫자는 0
    const quarry = panel();
    const q0 = await startAutoFish(a, ORE1.id, 1, T0 + 35 * MIN);
    expect(q0.auto?.today).toBe(herbGot + stop.items.length);
    expect(quarry.start(q0)).toBe(0);
    r = await syncAutoFish(a, T0 + 65 * MIN);
    expect(quarry.sync(r)).toBe(r.items.length);
  });

  it("앞 세션을 끄지 않고 다른 자리에서 켜도: 켜는 응답에 딸려 온 앞 세션 정산분은 새 창 숫자에 안 넣는다", async () => {
    const a = acct();
    where.value = { [a]: at(HERB1, "camp") };
    await startAutoFish(a, HERB1.id, 1, T0);
    where.value = { [a]: at(ORE1, "sea") };
    const q0 = await startAutoFish(a, ORE1.id, 1, T0 + 40 * MIN);
    expect(q0.items.length).toBeGreaterThan(0);
    expect(autoSessionGot(7, q0, true)).toBe(0);
  });

  it("자동 낚시도 같다: 마을 호수 잔교 → 다른 맵 자리(발굴 현장에서 자동 채집) → 다시 잔교: 숫자는 세션마다 0부터", async () => {
    const a = acct();
    where.value = null;
    const pier = panel();
    pier.start(await startAutoFish(a, PIER, 1, T0));
    const r1 = await syncAutoFish(a, T0 + 40 * MIN);
    pier.sync(r1);
    const s1 = r1.items.length + r1.gear.length;
    expect(s1).toBeGreaterThan(0);
    pier.sync(await stopAutoFish(a, T0 + 40 * MIN));
    expect(autoEndText(pier.get())).toBe(`자동 낚시 끝. ${s1}마리 낚았어요.`);
    const again = panel();
    const p2 = await startAutoFish(a, PIER, 1, T0 + 45 * MIN);
    expect(p2.auto?.today).toBe(s1);
    expect(again.start(p2)).toBe(0);
  });
});

describe("12/17 자동 채집도 자동 낚시와 같은 끊김·창 닫기 규칙", () => {
  const alive = (s: AutoSession) => s.segs.reduce((n, [x, y]) => n + (y - x), 0);
  const stopsOf = async (a: string) => (await getOpsLog().ofAccount("conn", a)).filter((e) => e.k === "mv" && e.m === "fishStop");

  it("연결 끊김(drop) 뒤 다시 들어옴: 이어 가고 끊긴 동안은 최대 10분만", async () => {
    const a = acct();
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    await syncAutoFish(a, T0 + 4 * MIN);
    where.value = {};
    expect(await endAutoFishOnLeave(a, T0 + 34 * MIN, null, undefined, { channel: 1 })).toBeNull();
    const s = (await session(a))!;
    expect(s.g).toBe("ore");
    expect(s.beat).toBe(T0 + 34 * MIN);
    expect(alive(s)).toBe(14 * MIN);
    expect(await stopsOf(a)).toEqual([]);
  });

  it("창 닫힘 후보: 20초 안에 다시 붙으면(새로고침) 이어 감", async () => {
    const a = acct();
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    await markAutoClosing(a, T0 + 2 * MIN);
    expect(await endAutoFishOnLeave(a, T0 + 2 * MIN + 5_000, null, undefined, { channel: 1 })).toBeNull();
    const s = await session(a);
    expect(s).not.toBeNull();
    expect(s).not.toHaveProperty("cl");
  });

  it("창 닫힘 후보에서 안 돌아오면: 마지막 신호까지만 치고 끈다 (10분 보상 없음)", async () => {
    const a = acct();
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    await markAutoClosing(a, T0 + 5 * MIN);
    where.value = {};
    const r = await endAutoFishOnLeave(a, T0 + 35 * MIN, null, undefined, { channel: 1 });
    expect(r?.ended).toBe("stop");
    expect(await getForageStore().autoGet(a)).toBeNull();
    expect(r!.items.length + r!.missed + r!.gear.length).toBeLessThanOrEqual(tries(5 * MIN) + 1);
  });

  it("나가기 버튼(끄기)은 바로 끝, 다시 들어와도 되살아나지 않는다", async () => {
    const a = acct();
    where.value = { [a]: at(ORE1, "sea") };
    await startAutoFish(a, ORE1.id, 1, T0);
    await stopAutoFish(a, T0 + 5 * MIN);
    expect(await getForageStore().autoGet(a)).toBeNull();
    where.value = {};
    expect(await endAutoFishOnLeave(a, T0 + 8 * MIN, null, undefined, { channel: 1 })).toBeNull();
    expect(await getForageStore().autoGet(a)).toBeNull();
  });
});
