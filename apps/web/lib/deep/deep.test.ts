import { MONSTERS } from "../rpg/catalog";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { normalize } from "../rpg/character";
import { maxDealPerSec } from "../rpg/dealCap";
import { chestDocs } from "../rpg/setGearRoll";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import {
  checkShipFinish,
  DEEP_ZONES,
  deepLockText,
  deepStar,
  normDeep,
  SHIP_EQ_FLOOR,
  SHIP_FLOORS,
  shipFloorMinMs,
  shipKillCap,
  SHIP_KILL_CAP,
  SHIP_RUN_SEC,
  shipBossHp,
  SHIP_BOSS_HP,
  SHIP_MIN_FLOOR_MS,
  shipPearls,
  shipPoints,
  shipTExp,
  shipWaves,
  shipVaults,
  SHIP_MAT_MUL,
  SHIP_VAULT_PEARLS,
  type ShipResult,
} from "./rules";
import { deepStatus, devDeep, finishDeep, startDeep } from "./service";

// 12/5 달물결 심해: 진주 저장(캐릭터 칸) · 판 제한 · ★ 조건 · 판 끝 서버 검증 (메모리 저장소)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage"]) delete g[k];
});

const DAY = "20261207";
const WEEK = "20261207";

describe("규칙 · 저장 칸", () => {
  it("★ = 50 + 초월 레벨, 12/6 입장은 네 곳 모두 초월(★51)부터", () => {
    expect(deepStar(1)).toBe(51);
    expect(deepStar(13)).toBe(63);
    expect([DEEP_ZONES.ship.star, DEEP_ZONES.maze.star, DEEP_ZONES.dive.star, DEEP_ZONES.boss.star]).toEqual([51, 51, 51, 51]);
    expect(deepLockText()).toBe("초월(★51)부터 들어가요");
  });

  it("진주·인장은 캐릭터 저장 칸(dp)에 — normalize가 지키고 이상한 값·옛 판 수 칸(d·r·w·wr)은 버린다", () => {
    const c = normalize({ level: 50, dp: { pr: 120.7, sl: -3, d: DAY, r: { ship: 2, nope: 9 }, w: WEEK, wr: { boss: 1 }, mb: ["ds_bujang", "x", "ds_bujang"] } });
    expect(c.dp).toEqual({ pr: 120, sl: 0, mb: ["ds_bujang"] });
    expect(normalize({ level: 50 }).dp).toBeUndefined();
    expect(normDeep({ pr: 1e12 })!.pr).toBe(999_999);
  });

  it("유람선 보상: 진주 판당 3~9 (12/6 강점 정리 — 층마다 1~3, 깬 층까지) · 포인트 층마다 30P · 연습 판은 초월 경험치 절반", () => {
    const seen = new Set<number>();
    for (let s = 1; s < 400; s++) {
      const p = shipPearls(s * 7919, 3);
      seen.add(p);
      expect(p).toBeGreaterThanOrEqual(3);
      expect(p).toBeLessThanOrEqual(9);
      expect(shipPearls(s * 7919, 1)).toBeGreaterThanOrEqual(1);
      expect(shipPearls(s * 7919, 1)).toBeLessThanOrEqual(3);
      expect(shipPearls(s * 7919, 0)).toBe(0);
    }
    expect(seen.has(3) && seen.has(9)).toBe(true);
    // 12/6 강점 정리: 층마다 30P (다 깨면 90P) — 보관실 상자는 판 끝에서 +5P씩 (아래 판 끝 테스트)
    expect(shipPoints(3)).toBe(90);
    expect(shipPoints(1)).toBe(30);
    expect(SHIP_MAT_MUL).toBe(2);
    expect(shipTExp(3, false)).toBe(Math.round(shipTExp(3, true) / 2));
    expect(SHIP_EQ_FLOOR).toEqual([80, 90, 100]);
  });

  it("층 웨이브는 한 화면 15~30마리, 판 시드로 같은 계획", () => {
    for (let f = 0; f < SHIP_FLOORS; f++) {
      const w = shipWaves(42, f);
      expect(w).toEqual(shipWaves(42, f));
      for (const x of w) expect(x.ids.length).toBeGreaterThanOrEqual(15);
      for (const x of w) expect(x.ids.length).toBeLessThanOrEqual(30);
    }
  });
});

describe("판 끝 서버 검증", () => {
  const dm = 50_000;
  const ok = (floors: number, step = 200_000): ShipResult => ({ floors, floorMs: Array.from({ length: floors }, (_, i) => (i + 1) * step), durationMs: floors * step + 1000, kills: { ds_paper_ghost: 30 }, died: false });
  it("정직한 판은 통과", () => {
    expect(checkShipFinish(ok(3), { ageMs: 700_000, dm })).toEqual({ ok: true });
  });
  it("층을 보스 체력 ÷ 최대 초당 피해보다 빨리 깨면 거절", () => {
    const min = shipFloorMinMs(0, dm);
    const r = checkShipFinish({ ...ok(1), floorMs: [min - 1000] }, { ageMs: 700_000, dm });
    expect(r.ok).toBe(false);
  });
  it("12/6 보스 체력은 고정 (내 최대 초당 피해와 무관) — ★51 현실 캐릭터 실측 초당 약 1.05만이면 중간 보스 30~45초 · 부장 60~90초", () => {
    expect([0, 1, 2].map((f) => shipBossHp(f))).toEqual([...SHIP_BOSS_HP]);
    const realDps = 10_500;
    for (const f of [0, 1]) {
      expect(shipBossHp(f) / realDps).toBeGreaterThanOrEqual(30);
      expect(shipBossHp(f) / realDps).toBeLessThanOrEqual(45);
    }
    expect(shipBossHp(2) / realDps).toBeGreaterThanOrEqual(60);
    expect(shipBossHp(2) / realDps).toBeLessThanOrEqual(90);
    // 아주 센 캐릭터(최대 초당 피해 큼)는 층 최소 시간 20초가 바닥
    expect(shipFloorMinMs(2, 5_000_000)).toBe(SHIP_MIN_FLOOR_MS);
  });
  it("판 시간이 서버 시계보다 길면 · 15분을 넘으면 · 층 수가 맞지 않으면 · 처치 수가 너무 많으면 거절", () => {
    expect(checkShipFinish(ok(3), { ageMs: 300_000, dm }).ok).toBe(false);
    expect(checkShipFinish({ ...ok(3), durationMs: 16 * 60_000 }, { ageMs: 40 * 60_000, dm }).ok).toBe(false);
    expect(checkShipFinish({ ...ok(2), floors: 3 }, { ageMs: 700_000, dm }).ok).toBe(false);
    expect(checkShipFinish({ ...ok(3), kills: { ds_paper_ghost: shipKillCap(ok(3).durationMs) + 1 } }, { ageMs: 700_000, dm }).ok).toBe(false);
    expect(checkShipFinish({ ...ok(3), kills: { prod_dragon: 1 } }, { ageMs: 700_000, dm }).ok).toBe(false);
  });
  it("12/6 처치 수 상한은 판 시간 비례 (60 + 초당 3, 15분 상한 — 산호 미로와 같은 방식, 예전 400 고정)", () => {
    expect(shipKillCap(0)).toBe(60);
    expect(shipKillCap(60_000)).toBe(240);
    expect(shipKillCap(SHIP_RUN_SEC * 1000)).toBe(SHIP_KILL_CAP);
    expect(shipKillCap(SHIP_RUN_SEC * 1000 + 5000)).toBe(SHIP_KILL_CAP);
    expect(SHIP_KILL_CAP).toBe(2760);
    // 12/6 2차 검증 정직한 판 (3분 26초 · 182마리)은 받고, 부장 판이 길어진 판(10분 · 해파리 포함 450마리)도 받는다
    const real: ShipResult = { floors: 3, floorMs: [41_990, 104_916, 203_305], durationMs: 205_799, kills: { ds_paper_ghost: 60, ds_jelly_intern: 70, ds_cooler_golem: 30, ds_vest_ghost: 15, ds_barnacle_lead: 5, ds_lifeguard: 1, ds_janitor: 1 }, died: false };
    expect(checkShipFinish(real, { ageMs: 215_000, dm })).toEqual({ ok: true });
    expect(checkShipFinish({ ...real, durationMs: 600_000, kills: { ds_paper_ghost: 150, ds_jelly_intern: 300 } }, { ageMs: 610_000, dm })).toEqual({ ok: true });
    // 짧은 판에 그 몇 배는 거절 (1분 판 300마리)
    expect(checkShipFinish({ floors: 0, floorMs: [], durationMs: 60_000, kills: { ds_paper_ghost: 300 }, died: true }, { ageMs: 70_000, dm }).ok).toBe(false);
    expect(checkShipFinish({ floors: 0, floorMs: [], durationMs: 60_000, kills: { ds_paper_ghost: 240 }, died: true }, { ageMs: 70_000, dm }).ok).toBe(true);
  });
});

/** ★star 캐릭터 · 이름 있는 계정 */
async function player(name: string, star: number): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  await getRpgStore().update(id, (s) => ({ state: { ...s, level: 50, tLevel: star - 50 }, result: null }));
  return id;
}
const dmOf = async (id: string) => {
  const c = await getRpgStore().get(id);
  return maxDealPerSec(c.level, c.stats, c.equip, c.skills, c.tSkills);
};

describe("서비스: 초월 입장 · 판 제한 없음 · 진주 저장", () => {
  it("★50(초월 전)은 403, 12/6 초월(★51)이면 네 곳 모두 들어간다", async () => {
    const low = await player("low", 50);
    await expect(startDeep(low, "ship")).rejects.toMatchObject({ status: 403 });
    const st0 = await deepStatus(low);
    expect(st0.zones.every((z) => !z.unlocked)).toBe(true);
    const one = await player("one", 51);
    const st = await deepStatus(one);
    expect(st.star).toBe(51);
    expect(st.zones.every((z) => z.unlocked)).toBe(true);
    const t0 = Date.parse("2026-12-07T05:00:00Z");
    for (const [i, z] of (["ship", "maze", "dive", "boss"] as const).entries()) expect((await startDeep(one, z, t0 + i * 60_000)).reward).toBe(true);
  });

  it("다 깬 판: 진주가 캐릭터 저장 칸에 쌓이고 포인트 90P · 초월 경험치 · 12/6 하루 판 수 제한 없이 다섯째 판도 정상 보상", async () => {
    const id = await player("diver", 63);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const floorMs = [0, 1, 2].map((i) => (i + 1) * (shipFloorMinMs(i, dm) + 60_000));
    const res = (): ShipResult => ({ floors: 3, floorMs, durationMs: floorMs[2] + 2000, kills: { ds_paper_ghost: 20, ds_bujang: 1 }, died: false });
    let pearls = 0;
    const exps: number[] = [];
    for (let i = 0; i < 5; i++) {
      const at = t0 + i * 3_600_000;
      const s = await startDeep(id, "ship", at);
      expect(s.reward).toBe(true);
      const { res: f } = await finishDeep(id, s.ticket, res(), "ip", at + floorMs[2] + 10_000);
      exps.push(f.reward.tExp);
      expect(f.reward.practice).toBe(false);
      expect(f.reward.pearls).toBeGreaterThanOrEqual(3);
      expect(f.reward.pearls).toBeLessThanOrEqual(9);
      expect(f.reward.pointsRaw).toBe(90);
      expect(f.reward.points).toBeGreaterThan(0);
      // 12/6 강점 정리 「유람선 = 포인트·재료」: 층 상자(80·90·100층) 결재 서류 2배 — (10 + 11 + 12) × 2
      expect(f.reward.drops.filter((d) => d.kind === "mat" && d.id === "m_doc").reduce((a, d) => a + d.qty, 0)).toBe((chestDocs(80) + chestDocs(90) + chestDocs(100)) * SHIP_MAT_MUL);
      pearls += f.reward.pearls;
      expect(f.pearls).toBe(pearls);
    }
    expect(exps[4]).toBe(exps[0]);
    const c = await getRpgStore().get(id);
    expect(c.dp?.pr).toBe(pearls);
    expect(c.dp?.mb).toEqual(expect.arrayContaining(["ds_paper_ghost", "ds_bujang"]));
    expect(c.hz?.["deep:ship"]).toEqual([5, 15]);
  });

  it("쓰러지면 깬 층까지 · 같은 티켓 두 번은 409 · 거짓 결과는 422 (진주 없음)", async () => {
    const id = await player("sink", 55);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "ship", t0);
    const m = shipFloorMinMs(0, dm) + 30_000;
    const r: ShipResult = { floors: 1, floorMs: [m], durationMs: m + 50_000, kills: { ds_jelly_intern: 12 }, died: true };
    const { res } = await finishDeep(id, s.ticket, r, "ip", t0 + m + 60_000);
    expect(res.reward.floors).toBe(1);
    expect(res.reward.pearls).toBeLessThanOrEqual(3);
    expect(res.reward.pointsRaw).toBe(30);
    await expect(finishDeep(id, s.ticket, r, "ip", t0 + m + 61_000)).rejects.toMatchObject({ status: 409 });
    const s2 = await startDeep(id, "ship", t0 + 3_600_000);
    await expect(finishDeep(id, s2.ticket, { ...r, floors: 3, floorMs: [1000, 2000, 3000], durationMs: 4000 }, "ip", t0 + 3_600_000 + 5000)).rejects.toMatchObject({ status: 422 });
    expect((await getRpgStore().get(id)).dp?.pr).toBe(res.reward.pearls);
  });

  it("12/6 ★가 아무리 높아도 진주는 그대로 (예전 「입장 ★보다 15 넘게 높으면 절반」 없음)", async () => {
    const id = await player("high", 70);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-09T03:00:00Z");
    const s = await startDeep(id, "ship", t0);
    const floorMs = [0, 1, 2].map((i) => (i + 1) * (shipFloorMinMs(i, dm) + 60_000));
    const { res } = await finishDeep(id, s.ticket, { floors: 3, floorMs, durationMs: floorMs[2] + 1000, kills: {}, died: false }, "ip", t0 + floorMs[2] + 5000);
    expect(res.reward.pearls).toBe(shipPearls(s.seed, 3));
  });

  it("테스트 도우미: ★ 맞추기 · 진주·인장 넣기", async () => {
    const id = await player("dev", 50);
    const t0 = Date.now();
    await devDeep(id, { star: 67, pearls: 500, seals: 2 });
    const st = await deepStatus(id, t0);
    expect([st.star, st.pearls, st.seals]).toEqual([67, 500, 2]);
    expect(st.zones.every((z) => z.unlocked)).toBe(true);
  });
});

describe("성과급 보관실 진주 +2 (12/6 강점 정리 3 → 2 · 층마다 하나 · 서버가 그 층 사원증 유령 처치와 맞춰 본다)", () => {
  const ok = { floors: 3, kills: { ds_idcard_ghost: 3, ds_paper_ghost: 40 }, idFloors: [0, 1, 2] };
  it("사원증 유령은 따로 된 몬스터 (서류 유령과 같은 세기·경험치)", () => {
    expect(MONSTERS.ds_idcard_ghost.name).toBe("사원증 유령");
    for (const k of ["hp", "atk", "def", "speed", "exp", "size"] as const) expect(MONSTERS.ds_idcard_ghost[k]).toBe(MONSTERS.ds_paper_ghost[k]);
  });
  it("그 층에서 사원증 유령을 쓰러뜨린 층만, 처치 수와 층 수가 같아야, 하나라도 틀리면 0", () => {
    expect(SHIP_VAULT_PEARLS).toBe(2);
    expect(shipVaults({ ...ok, vaults: [0, 1, 2] })).toBe(3);
    expect(shipVaults({ ...ok, kills: { ds_idcard_ghost: 1 }, idFloors: [1], vaults: [1] })).toBe(1);
    // 사원증 유령을 안 잡은 층의 보관실
    expect(shipVaults({ ...ok, kills: { ds_idcard_ghost: 1 }, idFloors: [0], vaults: [1] })).toBe(0);
    // 처치 수와 층 수가 다름 · 서류 유령 처치로는 안 된다
    expect(shipVaults({ ...ok, kills: { ds_idcard_ghost: 1 }, vaults: [0] })).toBe(0);
    expect(shipVaults({ floors: 3, kills: { ds_paper_ghost: 9 }, vaults: [0] })).toBe(0);
    // 깬 층 밖 · 겹침 · 들어가지도 않은 층의 사원증 유령
    expect(shipVaults({ ...ok, floors: 1, vaults: [0, 1] })).toBe(0);
    expect(shipVaults({ ...ok, vaults: [1, 1] })).toBe(0);
    expect(shipVaults({ floors: 0, kills: { ds_idcard_ghost: 2 }, idFloors: [0, 1], vaults: [] })).toBe(0);
    expect(shipVaults({ ...ok })).toBe(0);
  });
  it("보상 판이면 진주 +6까지 더하고, 거짓 보고는 0 (12/6 판 수 제한·★ 절반 없음)", async () => {
    const id = await player("vault", 63);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-10T03:00:00Z");
    const floorMs = [0, 1, 2].map((i) => (i + 1) * (shipFloorMinMs(i, dm) + 60_000));
    const res = (vaults: number[]): ShipResult => ({ floors: 3, floorMs, durationMs: floorMs[2] + 1000, kills: { ds_idcard_ghost: 3 }, idFloors: [0, 1, 2], died: false, vaults });
    const s1 = await startDeep(id, "ship", t0);
    const { res: r1 } = await finishDeep(id, s1.ticket, res([0, 1, 2]), "ip", t0 + floorMs[2] + 5000);
    expect(r1.reward.vaultPearls).toBe(6);
    expect(r1.reward.pearls).toBe(shipPearls(s1.seed, 3) + 6);
    // 12/6 포인트: 층 3 × 30P + 보관실 3 × 5P = 105P
    expect(r1.reward.pointsRaw).toBe(105);
    const s2 = await startDeep(id, "ship", t0 + 3_600_000);
    const { res: r2 } = await finishDeep(id, s2.ticket, { ...res([0]), floors: 0, floorMs: [], durationMs: 60_000 }, "ip", t0 + 3_600_000 + 70_000);
    expect(r2.reward.vaultPearls).toBeUndefined();
    expect(r2.reward.pearls).toBe(0);
    expect(r2.reward.pointsRaw).toBe(0);
    // 12/6 판 수 제한 없음: 넷째 판도 보관실 진주까지 그대로
    await startDeep(id, "ship", t0 + 7_200_000);
    const s4 = await startDeep(id, "ship", t0 + 7_300_000);
    expect(s4.reward).toBe(true);
    const { res: r4 } = await finishDeep(id, s4.ticket, res([0, 1, 2]), "ip", t0 + 7_300_000 + floorMs[2] + 5000);
    expect(r4.reward.pearls).toBe(shipPearls(s4.seed, 3) + 6);
    const hi = await player("vaulthi", 70);
    const dmh = await dmOf(hi);
    const fm = [0, 1, 2].map((i) => (i + 1) * (shipFloorMinMs(i, dmh) + 60_000));
    const s5 = await startDeep(hi, "ship", t0);
    const { res: r5 } = await finishDeep(hi, s5.ticket, { ...res([0, 1, 2]), floorMs: fm, durationMs: fm[2] + 1000 }, "ip", t0 + fm[2] + 5000);
    // 12/6 ★가 높아도 절반이 아니다
    expect(r5.reward.pearls).toBe(shipPearls(s5.seed, 3) + 6);
  });
});
