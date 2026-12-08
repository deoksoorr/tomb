import { recordError } from "../errors";
import { HttpError } from "../http";
import { earnPointsOnly } from "../store";
import { kstDay } from "../store/accounts";
import { addDrops, consumePotions, gainTranscend, RpgError } from "../rpg/character";
import { DEAL_MAX } from "../rpg/dealCap";
import { dropSeedOf } from "../rpg/service";
import { getRpgStore } from "../rpg/store";
import { towerChestDrops } from "../rpg/tower";
import type { CharacterState, Drop } from "../rpg/types";
import { checkCoralFinish, CORAL_EQ_FLOOR, CORAL_POINTS, coralPearls, coralPoints, coralTExp, type CoralResult } from "./coralRules";
import { deepGain, deepMet } from "./state";
import { grantMateFish, rollMateFish, type MateSpecies } from "./rewards";
import { seeded } from "../rpg/formulas";
import type { DeepFinishResponse, verifyDeep } from "./service";
import { addDeepGear, coralGearChances, rollDeepGearMany } from "./diveGear";
import { egPearls } from "./engrave";
import { egLifeOf } from "./engraveLife";
import { grantDeepCos } from "./cosDrop";
import { deepCosDrop } from "./cosRules";
import { deepRunDone } from "./rules";
import { deepCheckDm } from "./power";
import { blessTExp } from "../statue/service";
import { recordDeepRun } from "./huntKills";

// 12/5 달물결 심해 「산호 미로」 판 끝 (lib/deep/service finishDeep이 행선지가 산호 미로면 여기로 넘긴다 — 티켓 검사·한 번만 쓰기는 거기서 끝났다).
// 검증(lib/deep/coralRules checkCoralFinish) → 캐릭터 저장 한 번(물약·초월 경험치·진주·드롭·잡은 몬스터·판 수) → 포인트 적립.
// 저장소 왕복은 유람선 판 끝과 같다 (새로 늘어나는 명령 없음).

type Ticket = NonNullable<Awaited<ReturnType<typeof verifyDeep>>>;

const http = async <T>(p: Promise<T>): Promise<T> => {
  try {
    return await p;
  } catch (e) {
    if (e instanceof RpgError) throw new HttpError(e.status, e.code, e.message);
    throw e;
  }
};

function capPotions(used: Record<string, number> | undefined, held: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(used ?? {})) {
    const k = Math.min(Math.max(0, Math.floor(n)), held[id] ?? 0);
    if (k > 0) out[id] = k;
  }
  return out;
}

/** 판 수 누적 칸 +1 (관리자 유저 상세 — 사냥 판과 같은 CharacterState.hz) */
function bumpRuns(hz: CharacterState["hz"], key: string, clear: number): NonNullable<CharacterState["hz"]> {
  const [n, c] = hz?.[key] ?? [0, 0];
  return { ...hz, [key]: [n + 1, c + clear] };
}

/** 드롭: 지킨 거점마다 그 세기(야근 빌딩 100·110·120층) 상자의 물약·강화 재료, 대왕문어를 잡으면 130층 상자 하나 더 (잠수 장비는 「없음」 — 기획서 표) */
export function coralDrops(dropSeed: number, held: number, boss: boolean): Drop[] {
  const drops: Drop[] = [];
  const stages = Math.min(CORAL_POINTS, held) + (boss && held >= CORAL_POINTS ? 1 : 0);
  for (let i = 0; i < stages; i++) for (const d of towerChestDrops(dropSeed ^ ((i + 11) * 0x2f), CORAL_EQ_FLOOR[i], CORAL_EQ_FLOOR[i])) if (d.kind === "potion" || d.kind === "mat") drops.push(d);
  return drops;
}

/** 동료 물고기 (판당 한 번 굴림 — 정어리 3% · 해파리 2%, lib/deep/mates rollMateFish). 판 드롭 시드로 굴린다 */
export const coralFish = (dropSeed: number): MateSpecies | null => rollMateFish("maze", seeded((dropSeed ^ 0x6d617465) >>> 0));

export async function finishCoral(acct: string, t: Ticket, result: CoralResult, ipHash: string, now: number, ageMs: number): Promise<{ res: DeepFinishResponse; state: CharacterState }> {
  const store = getRpgStore();
  // 테스트 서버 슈퍼 계정(운영 서버에서는 없음)은 보스 최소 시간 검사를 뺀다 (테스트용 무적·공격력) — 거점 60초는 그대로
  // 12/6 대왕문어 체력이 몬스터 세기 배율로 줄었으면(mm < 1) 최소 시간도 그만큼 (lib/deep/power deepCheckDm)
  const v = checkCoralFinish(result, { ageMs, dm: t.sp ? DEAL_MAX : deepCheckDm(t.dm, t.mm ?? 1), loose: !!t.sp });
  if (!v.ok) {
    console.warn("[deep] 산호 미로 결과 거절", JSON.stringify({ why: v.why, acct: acct.slice(0, 6), floors: result.floors, durationMs: result.durationMs, ageMs }));
    await recordError(
      {
        kind: "deep",
        source: "server",
        message: `달물결 심해 판 거절: ${v.why}`.slice(0, 500),
        stack: `${acct.slice(0, 6)} @${now}\n${JSON.stringify({ zone: t.z, floors: result.floors, floorMs: result.floorMs, boss: result.boss, bossMs: result.bossMs, durationMs: result.durationMs, ageMs, dm: t.dm })}`.slice(0, 4000),
        url: "/api/deep/finish",
      },
      now,
    ).catch(() => undefined);
    throw new HttpError(422, "INVALID_RUN", "이번 판 기록은 인정할 수 없어요.");
  }
  const reward = t.rw === 1;
  const held = result.floors;
  const boss = !!result.boss && held >= CORAL_POINTS;
  // 12/6 슬롯 각인 「심해 진주 획득」 (lib/deep/engrave egPearls)
  const pearls = egPearls(reward ? coralPearls(t.s, held) : 0, (await egLifeOf(acct, now)).pearl);
  const pointsRaw = reward ? coralPoints(held, boss) : 0;
  // 12/7 동상 1위 「별빛 축복」: 초월 경험치 +10% (판 시작~끝 사이에 걸려 있었으면 — lib/statue)
  const tExp = await blessTExp(acct, coralTExp(held, boss, reward), t.t, now);
  const dropSeed = reward ? await dropSeedOf(t.n) : 0;
  const drops = reward && held > 0 ? coralDrops(dropSeed, held, boss) : [];
  // 동료 물고기: 보상 판마다 한 번 굴림 (한 판 최대 한 마리 — 처음이면 기본색, 있으면 비늘 +1)
  const fish = reward ? coralFish(dropSeed) : null;
  // 12/6 잠수 장비 「심해 출장 패키지」: 지킨 거점 상자마다 2% · 대왕문어 3% (12/6 강점 정리 — 결재권자가 가장 높게) (판당 최대 2개 — lib/deep/diveGear)
  const gearSpecs = reward ? rollDeepGearMany(seeded((dropSeed ^ 0x67656172) >>> 0), coralGearChances(held, boss)) : [];
  // 12/6 잡화점 코디 (기간제) 8% — 판이 끝나면 (쓰러져도, 시작 직후 그만두기만 빼고 — lib/deep/cosRules deepRunDone · 영구로 가졌으면 진주 10)
  const cos = reward && deepRunDone(result.durationMs, boss) ? await grantDeepCos(acct, dropSeed, now) : null;
  const cosPearls = cos?.pearls ?? 0;
  const used = capPotions(result.potionsUsed, t.pt);
  const met = Object.entries(result.kills).filter(([, n]) => (n ?? 0) > 0).map(([id]) => id);
  const day = kstDay(now);
  const done = await http(
    store.update(acct, (s) => {
      const p = consumePotions(s, used).state;
      const g = gainTranscend(p, tExp);
      const dr = addDrops(g.state, drops);
      const gear = addDeepGear(dr.state, gearSpecs);
      drops.push(...gear.drops);
      const dp = deepMet(deepGain(gear.state.dp, pearls + cosPearls), met);
      return { state: { ...gear.state, dp, hz: bumpRuns(gear.state.hz, `deep:${t.z}`, held + (boss ? 1 : 0)) }, result: { levels: g.levelsGained } };
    }),
  );
  const mate = fish ? await grantMateFish(acct, fish, now).catch(() => undefined) : undefined;
  const earned = pointsRaw > 0 ? (await earnPointsOnly(acct, "hunt", pointsRaw, ipHash)).earned : 0;
  if (earned > 0 || held > 0) await store.addDaily(acct, day, { points: earned, runs: 1 });
  // 12/7 잡은 몬스터는 「사냥 처치」(주간 레이스·랭킹·칭호)에도 — 야근 빌딩과 같은 길 (lib/deep/huntKills)
  const dexOut = await recordDeepRun(acct, result.kills, now, ipHash);
  const st = done.state;
  const res: DeepFinishResponse = {
    ok: true,
    reward: {
      floors: held,
      pearls: pearls + cosPearls,
      points: earned,
      pointsRaw,
      tExp,
      tLevels: done.result.levels,
      tLevel: st.tLevel,
      drops: cos ? [...drops, deepCosDrop(cos)] : drops,
      practice: !reward,
      ...(mate ? { mate } : {}),
      ...(cos ? { cos } : {}),
      ...dexOut,
    },
    pearls: st.dp?.pr ?? 0,
    seals: st.dp?.sl ?? 0,
  };
  return { res, state: st };
}
