import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isPermanentUntil, isShopListed, PERMANENT_UNTIL } from "@tomb/protocol";
import { maxDealPerSec } from "../rpg/dealCap";
import { getRpgStore } from "../rpg/store";
import { getStaffStore } from "../staff";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { deepCosRollOf, devForceDeepCos, grantDeepCos } from "./cosDrop";
import { DEEP_COS_CHANCE, DEEP_COS_DAYS, DEEP_COS_DUP_PEARLS, DEEP_COS_POOL, deepCosDays, deepCosDrop, deepCosText } from "./cosRules";
import { DEEP_ZONE_IDS, DEEP_ZONES, deepRunDone, shipFloorMinMs, shipPearls, type ShipResult } from "./rules";
import { finishDeep, startDeep } from "./service";

// 12/6 달물결 심해 「잡화점 코디 (기간제)」: 제대로 끝낸 판 8% · 기간 1일 50% · 3일 30% · 7일 15% · 30일 5% · 제외 목록 · 기간 연장 · 영구 보유면 진주 10 (메모리 저장소)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombDeepCosForce"]) delete g[k];
});
afterEach(() => {
  vi.unstubAllEnvs();
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});

const DAY_MS = 86_400_000;

async function player(name: string, star: number): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  await getRpgStore().update(id, (s) => ({ state: { ...s, level: 50, tLevel: star - 50 }, result: null }));
  return id;
}
/** 걸리는 판 드롭 시드 하나 (8% — 앞에서부터 찾는다) */
const hitSeed = (from = 1) => {
  for (let s = from; ; s++) if (deepCosRollOf(s)) return s;
};
const until = async (acct: string, itemId: string, now: number) => {
  const a = await getAccounts().get(acct, kstDay(now), now);
  return [...a.equipped, ...a.stash].find((e) => e.itemId === itemId)?.until ?? 0;
};

describe("규칙", () => {
  it("한 판 8% · 기간 1일 50% · 3일 30% · 7일 15% · 30일 5% (판 드롭 시드로 결정적)", () => {
    expect(DEEP_COS_CHANCE).toBe(0.08);
    expect(DEEP_COS_DAYS).toEqual([
      [1, 50],
      [3, 30],
      [7, 15],
      [30, 5],
    ]);
    const N = 40_000;
    let hit = 0;
    const days: Record<number, number> = {};
    for (let s = 1; s <= N; s++) {
      const r = deepCosRollOf(s);
      expect(deepCosRollOf(s)).toEqual(r);
      if (!r) continue;
      hit++;
      days[r.days] = (days[r.days] ?? 0) + 1;
    }
    expect(hit / N).toBeGreaterThan(0.07);
    expect(hit / N).toBeLessThan(0.09);
    expect(days[1] / hit).toBeCloseTo(0.5, 1);
    expect(days[3] / hit).toBeCloseTo(0.3, 1);
    expect(days[7] / hit).toBeCloseTo(0.15, 1);
    expect(days[30] / hit).toBeCloseTo(0.05, 1);
    expect([0, 0.499, 0.5, 0.799, 0.8, 0.949, 0.95, 0.9999].map(deepCosDays)).toEqual([1, 1, 3, 3, 7, 7, 30, 30]);
  });

  it("후보는 잡화점 캐릭터 꾸미기만: 셀렉트숍·레이스·좌대·계절·이벤트·붕어빵 수레·유령선·운영자·의뢰·펫·동료 물고기·닉네임 꾸미기 제외", () => {
    expect(DEEP_COS_POOL.length).toBeGreaterThan(50);
    for (const i of DEEP_COS_POOL) {
      expect(i.kind).toBe("cosmetic");
      expect(isShopListed(i)).toBe(true);
      expect(i.slot).toBeTruthy();
      expect(["pet", "mate", "nameColor", "namePlate", "raceAura"]).not.toContain(i.slot);
      for (const k of ["select", "selectSet", "champ", "chair", "deepRace", "raft", "farm", "seasonSet", "event", "alley", "ghost", "staff", "quest", "urgent", "invite", "stargaze", "story", "petShop"] as const) expect(i[k], `${i.id}.${k}`).toBeFalsy();
    }
    // 판에서 나오는 것도 늘 후보 안
    const ids = new Set(DEEP_COS_POOL.map((i) => i.id));
    for (let s = 1; s <= 5000; s++) {
      const r = deepCosRollOf(s);
      if (r) expect(ids.has(r.id)).toBe(true);
    }
  });

  it("결과 창 글 · 드롭 칸", () => {
    const id = DEEP_COS_POOL[0].id;
    const name = DEEP_COS_POOL[0].name;
    expect(deepCosText(deepCosDrop({ id, days: 3 }))).toBe(`꾸미기 획득 · ${name} (3일)`);
    expect(deepCosText(deepCosDrop({ id, days: 7, ext: true }))).toBe(`꾸미기 획득 · ${name} (7일, 남은 기간에 더함)`);
    expect(deepCosText(deepCosDrop({ id, days: 1, pearls: 10 }))).toBe(`꾸미기 획득 · ${name} · 이미 영구로 가지고 있어 심해 진주 10개`);
    expect(deepCosDrop({ id, days: 3 })).toEqual({ kind: "cosmetic", id, qty: 1, days: 3 });
  });

  it("행선지 카드 네 장 모두 넷째 줄 「가끔 잡화점 코디 (기간제)」 (카드 높이 같게)", () => {
    for (const z of DEEP_ZONE_IDS) {
      expect(DEEP_ZONES[z].rewards).toHaveLength(4);
      expect(DEEP_ZONES[z].rewards[3]).toEqual({ text: "가끔 잡화점 코디 (기간제)", kind: "cos" });
    }
  });
});

describe("지급 (낚시·상자 꾸미기와 같은 grantTerm)", () => {
  it("없던 것은 기간제로, 기간제로 가진 것은 그 기간만큼 늘린다, 영구로 가졌으면 진주 10", async () => {
    const id = await player("cosa", 60);
    const now = Date.parse("2026-12-07T03:00:00Z");
    const seed = hitSeed();
    const r = deepCosRollOf(seed)!;
    const a = await grantDeepCos(id, seed, now);
    expect(a).toEqual({ id: r.id, days: r.days });
    expect(await until(id, r.id, now)).toBe(now + r.days * DAY_MS);
    // 같은 코디 또 → 남은 기간에 더한다
    const b = await grantDeepCos(id, seed, now + 1000);
    expect(b).toEqual({ id: r.id, days: r.days, ext: true });
    expect(await until(id, r.id, now)).toBe(now + 2 * r.days * DAY_MS);
    // 영구로 가진 사람 → 꾸미기 대신 진주 10 (가진 영구는 그대로)
    const p = await player("cosp", 60);
    await getStaffStore().grant(getAccounts(), p, [{ itemId: r.id, slot: DEEP_COS_POOL.find((i) => i.id === r.id)!.slot! }], PERMANENT_UNTIL);
    const c = await grantDeepCos(p, seed, now);
    expect(c).toEqual({ id: r.id, days: r.days, pearls: DEEP_COS_DUP_PEARLS });
    expect(isPermanentUntil(await until(p, r.id, now))).toBe(true);
    // 안 걸린 시드는 null
    let miss = 1;
    while (deepCosRollOf(miss)) miss++;
    expect(await grantDeepCos(id, miss, now)).toBeNull();
  });

  it("개발 도우미 강제는 개발 서버에서만, 한 판에 한 번", async () => {
    const id = await player("cosf", 60);
    const now = Date.parse("2026-12-07T03:00:00Z");
    let miss = 1;
    while (deepCosRollOf(miss)) miss++;
    devForceDeepCos(id, { id: DEEP_COS_POOL[1].id, days: 7 });
    expect(await grantDeepCos(id, miss, now)).toBeNull(); // 테스트(운영 빌드와 같이)에서는 무시
    vi.stubEnv("NODE_ENV", "development");
    expect(await grantDeepCos(id, miss, now)).toEqual({ id: DEEP_COS_POOL[1].id, days: 7 });
    expect(await grantDeepCos(id, miss, now)).toBeNull();
  });
});

describe("판 끝 연결 (끝난 판 — 시작 직후 그만두기만 빼고, 12/6 허들 없애기)", () => {
  it("판 기준: 1분 이상이거나 다 깬 판", () => {
    expect([deepRunDone(59_999), deepRunDone(60_000), deepRunDone(10_000, true)]).toEqual([false, true, true]);
  });
  it("유람선: 다 깬 판에 결과 drops·reward.cos, 영구 보유면 진주 +10 · 2층에서 쓰러진 판도 굴린다 · 30초에 그만둔 판은 굴리지 않는다", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const id = await player("cosship", 63);
    const c = await getRpgStore().get(id);
    const dm = maxDealPerSec(c.level, c.stats, c.equip, c.skills, c.tSkills);
    const floorMs = [0, 1, 2].map((i) => (i + 1) * (shipFloorMinMs(i, dm) + 60_000));
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const item = DEEP_COS_POOL[2];
    // 30초에 그만둠: 강제해 둬도 굴리지 않는다 (강제는 남는다)
    devForceDeepCos(id, { id: item.id, days: 3 });
    const s0 = await startDeep(id, "ship", t0);
    const r0: ShipResult = { floors: 0, floorMs: [], durationMs: 30_000, kills: {}, died: false, quit: true };
    const { res: f0 } = await finishDeep(id, s0.ticket, r0, "ip", t0 + 35_000);
    expect(f0.reward.cos).toBeUndefined();
    expect(f0.reward.drops.some((d) => d.kind === "cosmetic")).toBe(false);
    // 2층에서 쓰러짐: 굴린다 (강제한 코디 7일)
    const other = DEEP_COS_POOL[3];
    devForceDeepCos(id, null);
    devForceDeepCos(id, { id: other.id, days: 7 });
    const s1 = await startDeep(id, "ship", t0 + 1_800_000);
    const r1: ShipResult = { floors: 2, floorMs: floorMs.slice(0, 2), durationMs: floorMs[1] + 5000, kills: { ds_paper_ghost: 10 }, died: true };
    const { res: f1 } = await finishDeep(id, s1.ticket, r1, "ip", t0 + 1_800_000 + floorMs[1] + 10_000);
    expect(f1.reward.cos).toEqual({ id: other.id, days: 7 });
    devForceDeepCos(id, { id: item.id, days: 3 });
    // 3층 다 깸 → 3일
    const at = t0 + 3_600_000;
    const s = await startDeep(id, "ship", at);
    const full: ShipResult = { floors: 3, floorMs, durationMs: floorMs[2] + 2000, kills: { ds_paper_ghost: 20, ds_bujang: 1 }, died: false };
    const { res: f } = await finishDeep(id, s.ticket, full, "ip", at + floorMs[2] + 10_000);
    expect(f.reward.cos).toEqual({ id: item.id, days: 3 });
    expect(f.reward.drops).toContainEqual({ kind: "cosmetic", id: item.id, qty: 1, days: 3 });
    expect(f.reward.pearls).toBe(shipPearls(s.seed, 3));
    expect(await until(id, item.id, at)).toBeGreaterThan(at + 3 * DAY_MS - 60_000);
    // 영구로 가진 코디가 나오면 진주 +10 (저장 칸에도)
    await getStaffStore().grant(getAccounts(), id, [{ itemId: item.id, slot: item.slot! }], PERMANENT_UNTIL);
    devForceDeepCos(id, { id: item.id, days: 1 });
    const before = (await getRpgStore().get(id)).dp?.pr ?? 0;
    const at2 = t0 + 7_200_000;
    const s2 = await startDeep(id, "ship", at2);
    const { res: f2 } = await finishDeep(id, s2.ticket, full, "ip", at2 + floorMs[2] + 10_000);
    expect(f2.reward.cos).toEqual({ id: item.id, days: 1, pearls: 10 });
    expect(f2.reward.pearls).toBe(shipPearls(s2.seed, 3) + 10);
    expect((await getRpgStore().get(id)).dp?.pr).toBe(before + f2.reward.pearls);
    expect(f2.reward.drops).toContainEqual({ kind: "cosmetic", id: item.id, qty: 0, alt: 10 });
  });
});
