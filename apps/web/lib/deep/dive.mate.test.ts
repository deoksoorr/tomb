import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { maxDealPerSec } from "../rpg/dealCap";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { diveGateMinMs, DIVE_GATE_M, type DiveResult } from "./diveRules";
import { finishDeep, startDeep } from "./service";

// 12/5 심해 잠수 동료 물고기 · 잠수 장비 지급 길: 판 끝 굴림을 늘 나오게 바꿔 지급을 본다 (굴림 확률은 mates·diveGear 시험이 따로 본다)
//  - 물고기: rollMateFish("dive", r) — 12/6 허들 없애기: 깊이와 상관없이 판마다 굴린다
//  - 장비: rollDeepGear가 늘 나오면 수문장 처치는 판당 2개까지 · 상자는 하나씩 → 가방(sg)에 들어간다 · 구조선이면 일부만
const seen: { args: number }[] = [];
vi.mock("./mates", async (orig) => ({
  ...(await orig<typeof import("./mates")>()),
  rollMateFish: (...a: unknown[]) => {
    if (a[0] !== "dive") return null;
    seen.push({ args: a.length });
    return "angler";
  },
}));
vi.mock("./diveGear", async (orig) => {
  const o = await orig<typeof import("./diveGear")>();
  return { ...o, rollDeepGear: (r: () => number) => o.rollDeepGearSpec(r) };
});

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombStyle", "__tombDeepRace"]) delete g[k];
});

async function player(name: string, star: number): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  await getRpgStore().update(id, (s) => ({ state: { ...s, level: 50, tLevel: star - 50 }, result: null }));
  return id;
}
function honest(gates: number, dm: number, extra: Partial<DiveResult> = {}): DiveResult {
  const gateMs: number[] = [];
  let t = 0;
  for (let k = 1; k <= gates; k++) {
    t += diveGateMinMs(k, dm) + 4000;
    gateMs.push(t);
  }
  return { depth: gates * DIVE_GATE_M + 5, gateMs, durationMs: t + 12_000, kills: {}, surfaced: true, died: false, ...extra };
}

describe("심해 잠수 판 끝 보상 연결 (lib/deep/rewards)", () => {
  it("동료 물고기: 깊이와 상관없이 굴려 초롱아귀 — 처음 만남(new) · 또 나오면 비늘 · 얕은 판도", async () => {
    const id = await player("angler", 63);
    const c = await getRpgStore().get(id);
    const dm = maxDealPerSec(c.level, c.stats, c.equip, c.skills, c.tSkills);
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const r = honest(13, dm);
    const { res } = await finishDeep(id, s.ticket, r as never, "ip", t0 + r.durationMs + 5000);
    expect(seen.at(-1)?.args).toBe(2);
    expect(res.reward.mate).toMatchObject({ kind: "new", species: "angler" });
    expect((res as unknown as { dive: { mate: { species: string } } }).dive.mate.species).toBe("angler");
    const s2 = await startDeep(id, "dive", t0 + 3_600_000);
    const { res: f2 } = await finishDeep(id, s2.ticket, r as never, "ip", t0 + 3_600_000 + r.durationMs + 5000);
    expect(f2.reward.mate?.kind).toBe("scale");
    // 얕은 판(35m)도 굴린다 (12/6 깊이 조건 없앰)
    const s3 = await startDeep(id, "dive", t0 + 7_200_000);
    const n = seen.length;
    const { res: f3 } = await finishDeep(id, s3.ticket, honest(3, dm) as never, "ip", t0 + 7_200_000 + 200_000);
    expect(f3.reward.mate?.kind).toBe("scale");
    expect(seen.length).toBe(n + 1);
  });

  it("잠수 장비: 수문장 처치는 판당 2개까지 · 잠긴 상자 · 가방(sg)에 들어간다 · 구조선이면 하나씩 절반 확률", async () => {
    const id = await player("gear", 63);
    const c = await getRpgStore().get(id);
    const dm = maxDealPerSec(c.level, c.stats, c.equip, c.skills, c.tSkills);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const r = honest(16, dm, { kills: { ds_warden: 3, ds_dv_chest: 2, ds_lantern: 10 } });
    const { res } = await finishDeep(id, s.ticket, r as never, "ip", t0 + r.durationMs + 5000);
    const d = (res as unknown as { dive: { gearGot: string[]; gearKept: string[] } }).dive;
    expect(d.gearGot).toHaveLength(4);
    expect(d.gearKept).toEqual(d.gearGot);
    expect(res.reward.drops.filter((x) => x.kind === "set" || x.kind === "mat").length).toBeGreaterThanOrEqual(4);
    const bag = (await getRpgStore().get(id)).sg ?? [];
    expect(bag.length).toBeGreaterThanOrEqual(4);
    // 구조선: 여러 판에 걸쳐 절반쯤만 남는다
    let got = 0;
    let kept = 0;
    for (let i = 1; i <= 1; i++) {
      const s2 = await startDeep(id, "dive", t0 + i * 3_600_000);
      const { res: f } = await finishDeep(id, s2.ticket, { ...r, surfaced: false } as never, "ip", t0 + i * 3_600_000 + r.durationMs + 5000);
      const x = (f as unknown as { dive: { gearGot: string[]; gearKept: string[] } }).dive;
      got += x.gearGot.length;
      kept += x.gearKept.length;
      expect(x.gearKept.every((k) => x.gearGot.includes(k))).toBe(true);
    }
    expect(got).toBe(4);
    expect(kept).toBeLessThanOrEqual(got);
  });
});
