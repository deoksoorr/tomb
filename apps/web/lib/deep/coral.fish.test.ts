import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { coralFish } from "./coral";
import { coralBossMinMs, type CoralResult } from "./coralRules";
import { MATE_FISH } from "./mates";
import { devDeep, finishDeep, startDeep } from "./service";

// 12/5 산호 미로 동료 물고기: 보상 판마다 한 번 굴림 (정어리 3% · 해파리 2%), 처음이면 만남 · 또 나오면 비늘 +1, 연습 판은 없음
// 판 끝 굴림을 늘 정어리로 바꿔 지급 길을 본다 (굴림 확률은 아래 coralFish 분포로 따로)
vi.mock("./mates", async (orig) => ({ ...(await orig<typeof import("./mates")>()), rollMateFish: (zone: string) => (zone === "maze" ? "sardine" : null) }));

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombStyle"]) delete g[k];
});

async function player(name: string, star: number): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  await getRpgStore().update(id, (s) => ({ state: { ...s, level: 50, tLevel: star - 50 }, result: null }));
  return id;
}

describe("산호 미로 동료 물고기", () => {
  it("보상 판: 처음엔 만남(new), 또 나오면 비늘 +1 · 12/6 판 수 제한 없이 넷째 판도 굴린다", async () => {
    const id = await player("fishy", 63);
    await devDeep(id, { kit: true });
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const r: CoralResult = { floors: 1, floorMs: [80_000], durationMs: 90_000, kills: { ds_coral_sprite: 10 }, died: false };
    const kinds: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      const s = await startDeep(id, "maze", t0 + i * 3_600_000);
      const { res } = await finishDeep(id, s.ticket, r, "ip", t0 + i * 3_600_000 + 100_000);
      kinds.push(res.reward.mate?.kind);
      if (res.reward.mate) expect(res.reward.mate.species).toBe("sardine");
    }
    expect(kinds).toEqual(["new", "scale", "scale", "scale"]);
    expect((await getRpgStore().get(id)).dp?.fs).toBe(3);
    expect(coralBossMinMs(1)).toBeGreaterThan(0);
  });
});

describe("굴림 분포 (기획서: 정어리 3% · 해파리 2%)", async () => {
  const real = await vi.importActual<typeof import("./mates")>("./mates");
  it("판 드롭 시드 2만 개로 굴리면 정어리 약 3% · 해파리 약 2%, 한 판에 한 마리", () => {
    let sar = 0;
    let jel = 0;
    const N = 20_000;
    for (let i = 1; i <= N; i++) {
      const r = (() => {
        let a = (i * 0x9e3779b1) >>> 0;
        return () => {
          a = (a + 0x6d2b79f5) >>> 0;
          let t = a;
          t = Math.imul(t ^ (t >>> 15), t | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      })();
      const f = real.rollMateFish("maze", r);
      if (f === "sardine") sar++;
      if (f === "jelly") jel++;
    }
    expect(sar / N).toBeGreaterThan(0.025);
    expect(sar / N).toBeLessThan(0.035);
    expect(jel / N).toBeGreaterThan(0.015);
    expect(jel / N).toBeLessThan(0.025);
    expect([MATE_FISH.sardine.zone, MATE_FISH.jelly.zone]).toEqual(["maze", "maze"]);
    expect(typeof coralFish).toBe("function");
  });
});
