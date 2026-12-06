import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seeded } from "../rpg/formulas";
import { maxDealPerSec } from "../rpg/dealCap";
import { getRpgStore } from "../rpg/store";
import { floorTExp } from "../rpg/tower";
import { getAccounts } from "../store";
import { coralDrops } from "./coral";
import {
  checkCoralFinish,
  CORAL_EQ_FLOOR,
  CORAL_HOLD_SEC,
  CORAL_KILL_CAP,
  CORAL_POOLS,
  CORAL_STAGE_MIN,
  CORAL_BOSS_HP,
  coralBossHp,
  coralBossMinMs,
  coralCurrent,
  coralHoldStep,
  coralPearls,
  coralPoints,
  coralTExp,
  CORAL_TEXP_MUL,
  coralWaves,
  CORAL_C_WAVE_MUL,
  CORAL_MOB_MUL,
  CORAL_WAVE_N,
  coralKillCap,
  coralRoamN,
  type CoralResult,
} from "./coralRules";
import { DC_MONSTER_IDS } from "./coralMonsters";
import { DEEP_ZONES } from "./rules";
import { deepStatus, devDeep, finishDeep, startDeep } from "./service";

// 12/5 산호 미로: 거점 지키기 규칙(기획서 숫자 그대로) · 물살 · 파도 · 서버 판 끝 검증 · 보상 (메모리 저장소)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage"]) delete g[k];
});

/** 같은 상태로 ms만큼 (100ms 걸음) */
function run(prog: number, outMs: number, ms: number, inside: boolean, monInside: boolean) {
  let s = { prog, outMs };
  for (let t = 0; t < ms; t += 100) s = coralHoldStep(s.prog, s.outMs, 100, inside, monInside);
  return s;
}

describe("거점 지키기 (원 안 초당 +1초 · 60초 점령 · 원 밖 3초 멈춤 · 넘으면 초당 −2초 · 몬스터만 있으면 2배)", () => {
  it("원 안에 60초 있으면 점령 (초당 +1초, 60에서 멈춤)", () => {
    expect(run(0, 0, 30_000, true, false).prog).toBeCloseTo(30, 5);
    expect(run(0, 0, 61_000, true, true).prog).toBe(CORAL_HOLD_SEC);
  });
  it("원 밖 3초까지는 그대로, 그 뒤로 초당 −2초", () => {
    const a = run(40, 0, 3000, false, false);
    expect(a.prog).toBeCloseTo(40, 5);
    expect(a.outMs).toBe(3000);
    expect(run(40, 0, 5000, false, false).prog).toBeCloseTo(36, 5);
  });
  it("원 안에 몬스터만 있으면 2배 (초당 −4초), 0 아래로는 안 간다 · 바로 초기화는 없다", () => {
    expect(run(40, 0, 5000, false, true).prog).toBeCloseTo(32, 5);
    expect(run(5, 0, 20_000, false, true).prog).toBe(0);
    // 원 밖에 1초 있다 돌아오면 줄지 않고, 밖에 있은 시간도 0으로
    const back = coralHoldStep(run(20, 0, 1000, false, true).prog, 1000, 100, true, true);
    expect(back.prog).toBeCloseTo(20.1, 5);
    expect(back.outMs).toBe(0);
  });
});

describe("물살 · 파도", () => {
  it("20초마다 바뀌는 물살은 판 시드로 정해지고 같은 방향이 잇따르지 않는다", () => {
    for (const seed of [1, 77, 123456]) {
      let prev = coralCurrent(seed, 0);
      for (let n = 1; n < 45; n++) {
        const d = coralCurrent(seed, n);
        expect(d).not.toBe(prev);
        expect(coralCurrent(seed, n)).toBe(d);
        prev = d;
      }
    }
  });
  it("거점마다 길목 경비 8 + 파도 7개 (한 화면 15~30마리 안), 정예 가시복어 팀장, 뒤 거점일수록 곰치까지", () => {
    for (let i = 0; i < 3; i++) {
      const w = coralWaves(42, i);
      expect(w.guard).toHaveLength(8);
      expect(w.waves).toHaveLength(7);
      for (const v of w.waves) {
        // 12/6 몬스터 수 −20% (8~12 × 0.8, 거점 C는 한 번 더 × 0.8)
        expect(v.ids.length).toBeGreaterThanOrEqual(6);
        expect(v.ids.length).toBeLessThanOrEqual(12);
        for (const id of v.ids) expect(CORAL_POOLS[i]).toContain(id);
      }
      expect(w.waves.reduce((a, v) => a + v.elites, 0)).toBeGreaterThanOrEqual(2);
      expect(coralWaves(42, i)).toEqual(w);
    }
    // 12/6 거점 C만 파도 −20% (경비·정예 그대로) + 12/6 운영자 「산호 미로 몬스터 수 −20%」 모든 파도 × 0.8 (C는 0.64)
    expect(CORAL_C_WAVE_MUL).toBe(0.8);
    expect(CORAL_MOB_MUL).toBe(0.8);
    for (const seed of [1, 42, 777, 9001]) {
      const c = coralWaves(seed, 2);
      expect(c.guard).toHaveLength(8);
      for (const v of c.waves) {
        expect(v.ids.length).toBeGreaterThanOrEqual(Math.round(CORAL_WAVE_N[2][0] * 0.64));
        expect(v.ids.length).toBeLessThanOrEqual(Math.round(CORAL_WAVE_N[2][1] * 0.64) + 2); // 백상아리 떼는 2마리까지 넘친다
      }
      const ab = [coralWaves(seed, 0), coralWaves(seed, 1)];
      for (const [k, w] of ab.entries()) {
        expect(w.guard).toHaveLength(8);
        for (const v of w.waves) {
          expect(v.ids.length).toBeGreaterThanOrEqual(Math.round(CORAL_WAVE_N[k][0] * 0.8));
          expect(v.ids.length).toBeLessThanOrEqual(Math.round(CORAL_WAVE_N[k][1] * 0.8) + 2);
        }
      }
    }
    // 판 전체 파도 마릿수 합이 줄이기 전(같은 시드 · 같은 뽑기, 마릿수만 × 0.8 전)보다 약 20% 적다 — 백상아리 떼 넘침까지 센 실제 수
    const oldTotal = (seed: number, i: number) => {
      const r = seeded((seed ^ Math.imul(i + 7, 0x9e3779b1)) >>> 0);
      const pick = () => CORAL_POOLS[i][Math.floor(r() * CORAL_POOLS[i].length)];
      for (let k = 0; k < 8; k++) pick();
      let n = 0;
      for (let w = 0; w < 7; w++) {
        const n0 = CORAL_WAVE_N[i][0] + Math.floor(r() * (CORAL_WAVE_N[i][1] - CORAL_WAVE_N[i][0] + 1));
        const want = i === 2 ? Math.round(n0 * CORAL_C_WAVE_MUL) : n0;
        let got = 0;
        while (got < want) got += pick() === "ds_shark_intern" ? Math.min(4, want + 2 - got) : 1;
        n += got;
      }
      return n;
    };
    let now = 0;
    let before = 0;
    for (let seed = 1; seed <= 500; seed++)
      for (let i = 0; i < 3; i++) {
        now += coralWaves(seed, i).waves.reduce((a, v) => a + v.ids.length, 0);
        before += oldTotal(seed, i);
      }
    expect(now / before).toBeGreaterThan(0.77);
    expect(now / before).toBeLessThan(0.83);
    // 미로 무리: 2~4마리 × 0.8 (기대값 그대로 줄고 적어도 1마리)
    let roam = 0;
    let roam0 = 0;
    for (let k = 0; k < 3000; k++) {
      const n0 = 2 + (k % 3);
      const n = coralRoamN(n0, (k * 0.6180339887) % 1);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(n0);
      roam += n;
      roam0 += n0;
    }
    expect(roam / roam0).toBeCloseTo(0.8, 1);
    // 처치 수 검증 한도는 상한(초당 5 + 60)이라 그대로 — 나오는 수가 줄어 정직한 판은 더 여유 (15분 판 4,560)
    expect(coralKillCap(15 * 60_000)).toBe(CORAL_KILL_CAP);
    expect(CORAL_KILL_CAP).toBe(4560);
    expect(DC_MONSTER_IDS).toEqual(expect.arrayContaining(["ds_coral_sprite", "ds_puffer_lead", "ds_seahorse_audit", "ds_moray_hr", "ds_shark_intern", "ds_octo_king"]));
  });
});

describe("보상 (진주 판당 9~12 · 거점·대왕문어마다 40P · 지킨 거점까지 · 초월 경험치 분당)", () => {
  it("진주: 거점마다 3~4 (12/6 강점 정리 — 셋 다 9~12), 지킨 거점까지", () => {
    for (let seed = 1; seed < 200; seed++) {
      const all = coralPearls(seed, 3);
      expect(all).toBeGreaterThanOrEqual(9);
      expect(all).toBeLessThanOrEqual(12);
      expect(coralPearls(seed, 0)).toBe(0);
      expect(coralPearls(seed, 1)).toBeGreaterThanOrEqual(3);
      expect(coralPearls(seed, 1)).toBeLessThanOrEqual(4);
      expect(coralPearls(seed, 2)).toBeLessThan(all);
    }
  });
  it("12/6 포인트: 거점 하나마다 40P + 대왕문어 40P (다 깨면 160P), 대왕문어는 거점 셋을 다 지켜야", () => {
    expect(DEEP_ZONES.maze.points).toBe(160);
    expect(coralPoints(3, true)).toBe(DEEP_ZONES.maze.points);
    expect([0, 1, 2, 3].map((h) => coralPoints(h))).toEqual([0, 40, 80, 120]);
    expect(coralPoints(3, true)).toBe(160);
    expect(coralPoints(2, true)).toBe(80);
  });
  it("초월 경험치: 거점 A·B·C = 야근 빌딩 100·105·110층 3분씩, 대왕문어 112층 3분 × 0.645 (다 깨면 나머지 셋 평균의 1.4배), 연습 판은 절반", () => {
    const raw = [0, 1, 2].reduce((a, i) => a + floorTExp(CORAL_EQ_FLOOR[i]) * CORAL_STAGE_MIN, 0) + floorTExp(CORAL_EQ_FLOOR[3]) * CORAL_STAGE_MIN;
    const full = Math.round(raw * CORAL_TEXP_MUL);
    expect(coralTExp(3, true, true)).toBe(full);
    expect(full).toBeGreaterThan(3_300);
    expect(full).toBeLessThan(3_500);
    expect(coralTExp(3, true, false)).toBe(Math.round((raw * CORAL_TEXP_MUL) / 2));
    expect(coralTExp(1, false, true)).toBe(Math.round(floorTExp(100) * CORAL_STAGE_MIN * CORAL_TEXP_MUL));
    // 거점을 다 지키지 못했으면 보스 몫은 없다
    expect(coralTExp(2, true, true)).toBe(coralTExp(2, false, true));
  });
  it("드롭: 지킨 거점마다 물약·강화 재료 상자, 대왕문어를 잡으면 하나 더 (잠수 장비·세트 장비 없음)", () => {
    const a = coralDrops(99, 3, false);
    const b = coralDrops(99, 3, true);
    expect(b.length).toBeGreaterThan(a.length);
    for (const d of b) expect(["potion", "mat"]).toContain(d.kind);
    expect(coralDrops(99, 0, true)).toEqual([]);
  });
});

describe("판 끝 검증", () => {
  const dm = 50_000;
  const ok = (held: number, boss = false): CoralResult => {
    const floorMs = Array.from({ length: held }, (_, i) => (i + 1) * 100_000);
    const last = floorMs[held - 1] ?? 0;
    return { floors: held, floorMs, durationMs: last + (boss ? coralBossMinMs(dm) + 20_000 : 10_000), kills: { ds_coral_sprite: 80, ds_octo_king: boss ? 1 : 0 }, died: false, ...(boss ? { boss: true, bossMs: last + coralBossMinMs(dm) + 5000 } : {}) };
  };
  it("정상 판은 통과", () => {
    expect(checkCoralFinish(ok(0), { ageMs: 60_000, dm })).toEqual({ ok: true });
    expect(checkCoralFinish(ok(3), { ageMs: 900_000, dm })).toEqual({ ok: true });
    expect(checkCoralFinish(ok(3, true), { ageMs: 900_000, dm })).toEqual({ ok: true });
  });
  it("거점 사이가 30초보다 짧으면 거절 (원 안 초당 +1초가 가장 빠르다)", () => {
    expect(checkCoralFinish({ ...ok(2), floorMs: [29_000, 200_000] }, { ageMs: 900_000, dm }).ok).toBe(false);
    expect(checkCoralFinish({ ...ok(2), floorMs: [70_000, 95_000] }, { ageMs: 900_000, dm }).ok).toBe(false);
  });
  it("대왕문어를 체력 ÷ 최대 초당 피해보다 빨리 · 거점을 다 지키기 전에 잡으면 거절", () => {
    const r = ok(3, true);
    expect(checkCoralFinish({ ...r, bossMs: r.floorMs[2] + coralBossMinMs(dm) - 1000 }, { ageMs: 900_000, dm }).ok).toBe(false);
    expect(checkCoralFinish({ ...ok(2), boss: true, bossMs: 500_000, durationMs: 510_000 }, { ageMs: 900_000, dm }).ok).toBe(false);
    // 슈퍼 계정(테스트 서버)은 보스 최소 시간만 뺀다
    expect(checkCoralFinish({ ...r, bossMs: r.floorMs[2] + 1000 }, { ageMs: 900_000, dm, loose: true }).ok).toBe(true);
    expect(coralBossHp()).toBe(CORAL_BOSS_HP);
  });
  it("12/6 대왕문어 체력 85만 (100만에 ★58이 136초 → 목표 90~120초) · 서버 최소 시간도 85만 기준", () => {
    expect(CORAL_BOSS_HP).toBe(950_000);
    // 최소 시간 = 체력 ÷ 최대 초당 피해 × 0.9 (최소 15초)
    expect(coralBossMinMs(10_000)).toBe(Math.ceil((950_000 / 10_000) * 900));
    expect(coralBossMinMs(1e9)).toBe(15_000);
    const r = ok(3, true);
    const min = coralBossMinMs(dm);
    expect(checkCoralFinish({ ...r, bossMs: r.floorMs[2] + min }, { ageMs: 900_000, dm }).ok).toBe(true);
    expect(checkCoralFinish({ ...r, bossMs: r.floorMs[2] + min - 1 }, { ageMs: 900_000, dm }).ok).toBe(false);
  });
  it("판 시간이 서버 시계보다 길면 · 15분을 넘으면 · 처치 수가 너무 많거나 심해 몬스터가 아니면 거절", () => {
    expect(checkCoralFinish(ok(3), { ageMs: 200_000, dm }).ok).toBe(false);
    expect(checkCoralFinish({ ...ok(3), durationMs: 16 * 60_000 }, { ageMs: 40 * 60_000, dm }).ok).toBe(false);
    expect(checkCoralFinish({ ...ok(3), kills: { ds_shark_intern: CORAL_KILL_CAP + 1 } }, { ageMs: 900_000, dm }).ok).toBe(false);
    expect(checkCoralFinish({ ...ok(3), kills: { prod_dragon: 1 } }, { ageMs: 900_000, dm }).ok).toBe(false);
    // 12/6 2차 검증: 정직하게 다 깬 판 (7분 10초 · 871마리)은 받고, 같은 시간에 그 몇 배는 거절
    const real = { ...ok(3), durationMs: 430_000, kills: { ds_shark_intern: 347, ds_seahorse_audit: 150, ds_puffer_lead: 138, ds_coral_sprite: 137, ds_moray_hr: 98, ds_octo_king: 1 } };
    expect(checkCoralFinish({ ...real, floorMs: [86_732, 172_117, 303_830], bossMs: 428_000 }, { ageMs: 440_000, dm }).ok).toBe(true);
    expect(checkCoralFinish({ ...real, floorMs: [86_732, 172_117, 303_830], bossMs: 428_000, kills: { ds_shark_intern: 2300 } }, { ageMs: 440_000, dm }).ok).toBe(false);
    expect(checkCoralFinish({ ...ok(3), floors: 4, floorMs: [1, 2, 3, 4] }, { ageMs: 900_000, dm }).ok).toBe(false);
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

describe("서비스: 산호 미로 판 (초월이면 입장 · 판 수 제한 없음 · 진주 저장)", () => {
  it("★50(초월 전)은 403, 12/6 초월(★51)부터 들어간다 (행선지 창에서 열림)", async () => {
    const low = await player("c50", 50);
    await expect(startDeep(low, "maze")).rejects.toMatchObject({ status: 403 });
    const ok = await player("c51", 51);
    const st = await deepStatus(ok);
    const z = st.zones.find((v) => v.id === "maze")!;
    expect([z.open, z.unlocked]).toEqual([true, true]);
    expect((await startDeep(ok, "maze")).zone).toBe("maze");
  });

  it("거점 3곳 + 대왕문어: 진주 9~12 · 160P · 잡은 몬스터 기록 · 같은 티켓 두 번은 409", async () => {
    const id = await player("coral", 63);
    // 시험용 전투 준비 (회의 세트 +15 — 대왕문어를 15분 안에 잡을 수 있는 힘)
    await devDeep(id, { kit: true });
    const dm = await dmOf(id);
    expect(320_000 + coralBossMinMs(dm)).toBeLessThan(15 * 60_000);
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const s = await startDeep(id, "maze", t0);
    expect(s.reward).toBe(true);
    const floorMs = [90_000, 200_000, 320_000];
    const bossMs = 320_000 + coralBossMinMs(dm) + 10_000;
    const r: CoralResult = { floors: 3, floorMs, durationMs: bossMs + 2000, kills: { ds_coral_sprite: 60, ds_octo_king: 1 }, died: false, boss: true, bossMs };
    const { res } = await finishDeep(id, s.ticket, r, "ip", t0 + bossMs + 20_000);
    expect(res.reward.floors).toBe(3);
    expect(res.reward.pearls).toBe(coralPearls(s.seed, 3));
    expect(res.reward.pearls).toBeGreaterThanOrEqual(9);
    expect(res.reward.pearls).toBeLessThanOrEqual(12);
    expect(res.reward.pointsRaw).toBe(160);
    expect(res.reward.tExp).toBe(coralTExp(3, true, true));
    const c = await getRpgStore().get(id);
    expect(c.dp?.pr).toBe(res.pearls);
    expect(c.dp?.mb).toEqual(expect.arrayContaining(["ds_coral_sprite", "ds_octo_king"]));
    expect(c.hz?.["deep:maze"]).toEqual([1, 4]);
    await expect(finishDeep(id, s.ticket, r, "ip", t0 + bossMs + 21_000)).rejects.toMatchObject({ status: 409 });
  });

  it("쓰러지면 지킨 거점까지 · 거짓 결과(거점 30초 안 됨)는 422 · 12/6 넷째 판도 정상 보상", async () => {
    const id = await player("coral2", 60);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "maze", t0);
    const { res } = await finishDeep(id, s.ticket, { floors: 1, floorMs: [80_000], durationMs: 150_000, kills: { ds_shark_intern: 30 }, died: true }, "ip", t0 + 160_000);
    expect(res.reward.floors).toBe(1);
    expect(res.reward.pearls).toBe(coralPearls(s.seed, 1));
    expect(res.reward.pointsRaw).toBe(40);
    const s2 = await startDeep(id, "maze", t0 + 3_600_000);
    await expect(finishDeep(id, s2.ticket, { floors: 2, floorMs: [20_000, 61_000], durationMs: 70_000, kills: {}, died: false }, "ip", t0 + 3_600_000 + 80_000)).rejects.toMatchObject({ status: 422 });
    await startDeep(id, "maze", t0 + 7_200_000);
    const s4 = await startDeep(id, "maze", t0 + 10_800_000);
    expect(s4.reward).toBe(true);
    const { res: p } = await finishDeep(id, s4.ticket, { floors: 1, floorMs: [80_000], durationMs: 90_000, kills: {}, died: false }, "ip", t0 + 10_800_000 + 100_000);
    expect(p.reward.practice).toBe(false);
    expect(p.reward.pearls).toBe(coralPearls(s4.seed, 1));
    expect(p.reward.tExp).toBe(coralTExp(1, false, true));
  });
});
