import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { maxDealPerSec } from "../rpg/dealCap";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { gameWeek } from "../gameDay";
import { DIVE_GATE_M, diveBag, diveGateMinMs, type DiveResult } from "./diveRules";
import { getDeepRace } from "./race";
import { finishDeep, startDeep } from "./service";

// 12/7 판 도중 창이 닫혀(새로고침·뒤로 가기·다른 사이트) 보내는 「그만둔 판」 (game/runLeave): 판 안 [그만두기]와 같은 결과라
// 서버 검증이 갑자기 끝난 판(짧은 판 · 나중에 다음 로드에서 늦게 온 판)을 거절하지 않는지, 같은 판을 두 번 받지 않는지, 정상 판보다 이득이 없는지

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombDeepRace"]) delete g[k];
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
function dive(gates: number, dm: number, extra: Partial<DiveResult> = {}): DiveResult {
  const gateMs: number[] = [];
  let t = 0;
  for (let k = 1; k <= gates; k++) {
    t += diveGateMinMs(k, dm) + 4000;
    gateMs.push(t);
  }
  return { depth: gates * DIVE_GATE_M + 5, gateMs, durationMs: t + 12_000, kills: { ds_lantern: gates * 3 }, surfaced: true, died: false, ...extra };
}

describe("창이 닫혀 끝난 판 (그만둔 판)", () => {
  it("심해 잠수: 구조선(진주·포인트 절반) · 깊이는 레이스 기록 · 다음 로드에서 10분 늦게 와도 받음 · 같은 판 두 번은 409 · 수면 판보다 많지 않다", async () => {
    const id = await player("leftdive", 63);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    // 화면이 보내는 그만둔 판: surfaced false · quit (game/rpg/HuntScene divePayload)
    const r = { ...dive(8, dm), surfaced: false, quit: true, floors: 0, floorMs: [] };
    const late = t0 + r.durationMs + 10 * 60_000;
    const { res } = await finishDeep(id, s.ticket, r as never, "ip", late);
    const bag = diveBag({ depth: Math.floor(r.depth), gates: r.gateMs.length, kills: r.kills });
    expect(res.reward.pearls).toBe(Math.floor(bag.total / 2));
    expect(res.reward.pointsRaw).toBe(Math.floor(bag.points / 2));
    expect(await getDeepRace().mine("dive", gameWeek(t0), id)).toEqual({ rank: 1, score: 165 });
    // keepalive와 다음 로드 다시 보내기가 둘 다 닿아도 한 번만
    await expect(finishDeep(id, s.ticket, r as never, "ip", late + 2000)).rejects.toMatchObject({ status: 409, code: "TICKET_USED" });
    // 같은 깊이를 수면까지 올라온 판보다 적다 (그만둔 판이 이득 보지 않게)
    const s2 = await startDeep(id, "dive", t0 + 3_600_000);
    const { res: up } = await finishDeep(id, s2.ticket, dive(8, dm) as never, "ip", t0 + 3_600_000 + r.durationMs + 5000);
    expect(up.reward.pearls).toBeGreaterThan(res.reward.pearls);
  });

  it("시작 3초 만에 창이 닫힌 판도 거절하지 않는다 (유람선 0층 · 결재권자 피해까지)", async () => {
    const id = await player("leftship", 63);
    const t0 = Date.parse("2026-12-07T05:00:00Z");
    const s = await startDeep(id, "ship", t0);
    const { res } = await finishDeep(id, s.ticket, { floors: 0, floorMs: [], durationMs: 3000, kills: {}, died: false, quit: true }, "ip", t0 + 4000);
    expect(res.reward.floors).toBe(0);
    expect(res.reward.pearls).toBe(0);
    const b = await startDeep(id, "boss", t0 + 3_600_000);
    const { res: rb } = await finishDeep(id, b.ticket, { floors: 0, floorMs: [], durationMs: 3000, kills: {}, died: false, quit: true, damage: Math.min(1000, b.dm), killed: false } as never, "ip", t0 + 3_600_000 + 4000);
    expect(rb.ok).toBe(true);
  });
});
