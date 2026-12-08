import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { maxDealPerSec } from "../rpg/dealCap";
import { getRpgStore } from "../rpg/store";
import { setStaff } from "../staff";
import { getAccounts } from "../store";
import { kstWeek } from "../store/accounts";
import { coralBossMinMs, type CoralResult } from "./coralRules";
import { DIVE_GATE_M, diveGateMinMs, type DiveResult } from "./diveRules";
import { deepHuntKills } from "./huntKills";
import { shipFloorMinMs, type ShipResult } from "./rules";
import { devDeep, finishDeep, startDeep } from "./service";
import type { TrenchResult } from "./trenchRules";

// 12/7 달물결 심해에서 잡은 몬스터도 「사냥 처치」(주간 레이스·랭킹·칭호 통계) — 야근 빌딩과 같은 길, 운영자는 빼고 (메모리 저장소)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(async () => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombStaff", "__tombStaffCache", "__tombDeepRace"]) delete g[k];
  await setStaff(null);
});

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
/** 사냥 처치: [이번 주, 전체(칭호 「kills」 통계 — lib/titlesServer)] */
async function huntKills(id: string, at: number): Promise<[number, number]> {
  const a = getAccounts();
  const [w, all] = await Promise.all([a.huntRank("kills", 10, id, { week: kstWeek(at) }), a.huntRank("kills", 10, id, {})]);
  return [w.mine?.points ?? 0, all.mine?.points ?? 0];
}

describe("심해 처치 → 사냥 처치", () => {
  it("세는 법: 물건(잠긴 보물 상자·야근 연장 결재서)은 빼고, 결재권자 처치는 1", () => {
    expect(deepHuntKills({ ds_lantern: 30, ds_warden: 2, ds_dv_chest: 1 })).toBe(32);
    expect(deepHuntKills({ ds_wait_ghost: 24, ds_ot_paper: 3 }, 1)).toBe(25);
    expect(deepHuntKills(undefined)).toBe(0);
  });

  it("유람선: 쓰러진 판도 그때까지 처치가 주간·전체 사냥 처치에 · 거절 판은 안 센다", async () => {
    const id = await player("hkship", 55);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "ship", t0);
    const m = shipFloorMinMs(0, dm) + 30_000;
    const r: ShipResult = { floors: 1, floorMs: [m], durationMs: m + 50_000, kills: { ds_jelly_intern: 12, ds_lifeguard: 1 }, died: true };
    const end = t0 + m + 60_000;
    await finishDeep(id, s.ticket, r, "ip", end);
    expect(await huntKills(id, end)).toEqual([13, 13]);
    const s2 = await startDeep(id, "ship", t0 + 3_600_000);
    await expect(finishDeep(id, s2.ticket, { ...r, floors: 3, floorMs: [1000, 2000, 3000], durationMs: 4000 }, "ip", t0 + 3_600_000 + 5000)).rejects.toMatchObject({ status: 422 });
    expect(await huntKills(id, end)).toEqual([13, 13]);
  });

  it("산호 미로: 대왕문어까지", async () => {
    const id = await player("hkcoral", 60);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "maze", t0);
    const bossMs = 320_000 + coralBossMinMs(dm) + 10_000;
    const r: CoralResult = { floors: 3, floorMs: [90_000, 200_000, 320_000], durationMs: bossMs + 2000, kills: { ds_coral_sprite: 60, ds_octo_king: 1 }, died: false, boss: true, bossMs };
    const end = t0 + bossMs + 20_000;
    await finishDeep(id, s.ticket, r, "ip", end);
    expect(await huntKills(id, end)).toEqual([61, 61]);
  });

  it("심해 잠수: 구조선 판도 · 잠긴 보물 상자는 빼고", async () => {
    const id = await player("hkdive", 63);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const gateMs: number[] = [];
    let t = 0;
    for (let k = 1; k <= 13; k++) gateMs.push((t += diveGateMinMs(k, dm) + 4000));
    const r: DiveResult = { depth: 13 * DIVE_GATE_M + 5, gateMs, durationMs: t + 12_000, kills: { ds_lantern: 30, ds_warden: 2, ds_dv_chest: 1 }, surfaced: false, died: false };
    const end = t0 + r.durationMs + 5000;
    await finishDeep(id, s.ticket, r as never, "ip", end);
    expect(await huntKills(id, end)).toEqual([32, 32]);
  });

  it("결재권자: 부하 유령 + 처치 1 (결재서는 빼고) · 운영자 계정은 안 센다", async () => {
    const id = await player("hkboss", 68);
    const op = await player("hkop", 68);
    await devDeep(id, { kit: true });
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "boss", t0);
    const hp = s.trench!.hp;
    const run = (o: Partial<TrenchResult>) => ({ floors: 0, floorMs: [], durationMs: 300_000, kills: { ds_wait_ghost: 24, ds_ot_paper: 1 }, died: false, damage: 3_000_000, killed: false, ...o }) as unknown as ShipResult;
    const end = t0 + 305_000;
    await finishDeep(id, s.ticket, run({ damage: hp, killed: true }), "ip", end);
    expect(await huntKills(id, end)).toEqual([25, 25]);
    await setStaff(op);
    const so = await startDeep(op, "boss", t0);
    await finishDeep(op, so.ticket, run({}), "ip", end);
    expect(await huntKills(op, end)).toEqual([0, 0]);
  });
});
