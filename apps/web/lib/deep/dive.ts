import { HttpError } from "../http";
import { earnPointsOnly } from "../store";
import { recordError } from "../errors";
import { kstDay, kstWeek } from "../store/accounts";
import { consumePotions, gainTranscend, RpgError } from "../rpg/character";
import { dropSeedOf } from "../rpg/service";
import { getRpgStore } from "../rpg/store";
import type { CharacterState } from "../rpg/types";
import { seeded } from "../rpg/formulas";
import { checkDiveFinish, DIVE_CHEST, DIVE_WARDEN, diveBag, diveGearRoll, diveTExp, type DiveResult, type DiveRewardInfo } from "./diveRules";
import { addDeepGear, deepSetFx, grantMateFish, rollMateFish } from "./rewards";
import { egPearls } from "./engrave";
import { egLifeOf } from "./engraveLife";
import { recordDeepFeats } from "./feats";
import { recordDeepDepth } from "./race";
import { deepGain, deepMet } from "./state";
import type { DeepFinishResponse } from "./service";
import { grantDeepCos } from "./cosDrop";
import { deepCosDrop } from "./cosRules";
import { deepRunDone } from "./rules";
import { deepCheckDm } from "./power";
import { blessTExp } from "../statue/service";
import { recordDeepRun } from "./huntKills";

export * from "./diveRules";

/** 판 시작 티켓 (lib/deep/service가 서명·확인한 것) */
type DeepTicket = { n: string; a: string; z: "ship" | "maze" | "dive" | "boss"; t: number; s: number; tl: number; dm: number; rw: 0 | 1; pt: Record<string, number>; sp?: 1; /** 12/6 몬스터 세기 배율 (lib/deep/power) */ mm?: number };

// 12/5 달물결 심해 「심해 잠수」(★62+) 판 끝 서버 (검증·보상·저장 — 규칙 표는 lib/deep/diveRules.ts, 화면은 그쪽만 가져간다).
// 기준: ~/Desktop/목요일작업/심해구현/기획서.md 「3. 심해 잠수」:
//  - 아래로 헤엄쳐 계속 내려간다 (초당 약 3m — 100m에 약 35초). 20m마다 몬스터 떼가 통로를 막고, 다 잡아야 열린다. 100m마다는 「심해 수문장」
//  - 산소 100 (최대 100) · 초당 −1 · 맞으면 −5 · 공기 주머니 +25 (판마다 무작위) · 산소 거품 기둥 (주기적으로 터져 그 안에서 찬다)
//    12/6 수문장 처치 +25 · 수문장 싸움 중 산소 감소 절반 (산소는 게임만 센다 — 서버는 통로 시각·깊이·수문장 처치 수로 본다)
//  - 수압: 250m부터 산소 감소 ×1.5, 500m부터 ×2
//  - 진주: 10m당 1 (500m부터 2) + 떼(통로) 하나 다 잡을 때마다 1 + 잠긴 보물 상자 10 — 모두 「잠수 가방」에 쌓이고 [올라가기](10초)로 수면에 닿아야 다 가져간다
//  - 산소 0·쓰러짐·그만두기 = 구조선: 가방 진주 절반, 가방 안 장비는 절반 확률로 잃음, 보상 판은 쓴 것. 12/6 운영자: 주간 레이스 「심해 깊이」에는 도달한 최고 깊이 그대로 올린다 (보상만 절반)
//  - 잠수 장비: 수문장 처치당 3% (판당 최대 2) · 잠긴 상자 2% (12/6 강점 정리 — 결재권자가 가장 높게)
//  - 몬스터 세기: 0m = 야근 빌딩 110층, 100m마다 +5층 (끝 없음)
// 서버는 판 시작(티켓)·끝(결과 검증)만 본다. 검증 = 통로 통과 시각(20m마다 헤엄 시간 + 수문장 체력 ÷ 최대 초당 피해)·깊이·처치 수·상자 수.

// ── 판 끝 (lib/deep/service finishDeep이 티켓 확인·한 번만 쓰기 뒤 여기로) ──


export type DiveFinishResponse = DeepFinishResponse & { dive: DiveRewardInfo };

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
function bumpRuns(hz: CharacterState["hz"], key: string, clear: number): NonNullable<CharacterState["hz"]> {
  const [n, c] = hz?.[key] ?? [0, 0];
  return { ...hz, [key]: [n + 1, c + clear] };
}

/** 개발 서버(next dev)에서만 깊이 건너뛰기 판을 받는다 */
const devSkipOk = () => process.env.NODE_ENV === "development";

export async function finishDive(acct: string, t: DeepTicket, raw: DiveResult, ageMs: number, now = Date.now(), ipHash = ""): Promise<{ res: DiveFinishResponse; state: CharacterState }> {
  const result: DiveResult = { ...raw, depth: raw.depth ?? 0, gateMs: raw.gateMs ?? [], kills: raw.kills ?? {}, surfaced: !!raw.surfaced };
  const skip = !!result.devSkip;
  if (skip && !devSkipOk()) throw new HttpError(422, "INVALID_RUN", "이번 판 기록은 인정할 수 없어요.");
  // 12/6 수문장 체력이 몬스터 세기 배율로 줄었으면(mm < 1) 통로 최소 시간도 그만큼 (lib/deep/power deepCheckDm)
  const v = checkDiveFinish(result, { ageMs, dm: deepCheckDm(t.dm, t.mm ?? 1), skipTiming: skip || !!t.sp });
  if (!v.ok) {
    console.warn("[deep] 잠수 결과 거절", JSON.stringify({ why: v.why, acct: acct.slice(0, 6), depth: result.depth, durationMs: result.durationMs, ageMs }));
    await recordError({ kind: "deep", source: "server", message: `달물결 심해 잠수 판 거절: ${v.why}`.slice(0, 500), stack: `${acct.slice(0, 6)} @${now}\n${JSON.stringify({ depth: result.depth, gateMs: result.gateMs, durationMs: result.durationMs, ageMs, dm: t.dm, mm: t.mm })}`.slice(0, 4000), url: "/api/deep/finish" }, now).catch(() => undefined);
    throw new HttpError(422, "INVALID_RUN", "이번 판 기록은 인정할 수 없어요.");
  }
  const reward = t.rw === 1;
  const depth = Math.floor(result.depth);
  // 산소 0·쓰러짐·그만두기 = 구조선 (수면에 닿은 판만 올라온 것)
  const surfaced = result.surfaced && !result.died && !result.quit;
  const bag = diveBag({ depth, gates: result.gateMs.length, kills: result.kills });
  const gates = result.gateMs.length;
  // 12/7 동상 1위 「별빛 축복」: 초월 경험치 +10% (판 시작~끝 사이에 걸려 있었으면 — lib/statue)
  const tExp = await blessTExp(acct, diveTExp(gates, reward), t.t, now);
  const dropSeed = reward ? await dropSeedOf(t.n) : 0;
  const egBonus = reward ? (await egLifeOf(acct, now)).pearl : 0;
  // 동료 물고기: 판마다 한 번 굴림 (초롱아귀 2% · 해마 1% — 12/6 깊이 조건 없앰, 한 판 최대 한 마리)
  const fish = reward ? rollMateFish("dive", seeded((dropSeed ^ 0x6d617465) >>> 0)) : null;
  // 12/6 잡화점 코디 (기간제) 8% — 판이 끝나면 (구조선·쓰러짐도, 시작 직후 그만두기만 빼고 — lib/deep/cosRules deepRunDone · 영구로 가졌으면 진주 10)
  const cos = reward && deepRunDone(result.durationMs, surfaced) ? await grantDeepCos(acct, dropSeed, now) : null;
  const cosPearls = cos?.pearls ?? 0;
  const used = capPotions(result.potionsUsed, t.pt);
  const met = Object.entries(result.kills).filter(([, n]) => (n ?? 0) > 0).map(([id]) => id);
  const day = kstDay(now);
  const week = kstWeek(now);
  const store = getRpgStore();
  const done = await http(
    store.update(acct, (s) => {
      // 구조선: 가방 진주·장비는 절반 (잠수 장비 5부위면 70% — 판을 끝낸 때 낀 장비 기준)
      const keep = deepSetFx(s.equip).keepBag;
      // 12/6 슬롯 각인 「심해 진주 획득」: 구조선 절반을 뺀 뒤 마지막에 곱한다 (lib/deep/engrave egPearls)
      const pearls = egPearls(reward ? (surfaced ? bag.total : Math.floor(bag.total * keep)) : 0, egBonus);
      // 12/6 포인트도 같은 가방 규칙 (수면 전부 · 구조선 절반 — 각인 배수 없음)
      const pointsRaw = reward ? (surfaced ? bag.points : Math.floor(bag.points * keep)) : 0;
      const gear = reward ? diveGearRoll(dropSeed, result.kills[DIVE_WARDEN] ?? 0, result.kills[DIVE_CHEST] ?? 0, surfaced, keep) : { got: [], kept: [] };
      const p = consumePotions(s, used).state;
      const g = gainTranscend(p, tExp);
      const ag = addDeepGear(g.state, gear.kept);
      const dp = deepMet(deepGain(ag.state.dp, pearls + cosPearls), met);
      return { state: { ...ag.state, dp, hz: bumpRuns(ag.state.hz, `deep:${t.z}`, surfaced ? 1 : 0) }, result: { levels: g.levelsGained, pearls, pointsRaw, gear, drops: ag.drops } };
    }),
  );
  const { pearls, pointsRaw, gear, drops } = done.result;
  // 포인트는 일반 사냥·유람선과 같은 적립 길 (earnPointsOnly "hunt" — 포인트 이벤트 같은 공통 배수·사냥 몫이 그대로)
  const earned = pointsRaw > 0 ? (await earnPointsOnly(acct, "hunt", pointsRaw, ipHash)).earned : 0;
  const mate = fish ? await grantMateFish(acct, fish, now).catch(() => undefined) : undefined;
  if (gates > 0 || earned > 0) await store.addDaily(acct, day, { points: earned, runs: 1 });
  // 12/7 잡은 몬스터는 「사냥 처치」(주간 레이스·랭킹·칭호)에도 — 구조선·쓰러짐도 그때까지 (잠긴 보물 상자는 빼고 — lib/deep/huntKills)
  const dexOut = await recordDeepRun(acct, result.kills, now, ipHash);
  // 주간 레이스 「심해 깊이」: 보상 판이면 도달한 최고 깊이 (12/6 운영자: 구조선·쓰러짐도 기록 — 보상만 절반). 판 끝 한 번 — 더 깊을 때만 바뀐다
  const raced = reward && depth > 0;
  const rk = raced ? await recordDeepDepth(acct, depth, week, now).catch((e) => (console.warn("[deep] 심해 깊이 기록 실패", e), null)) : null;
  // 평생 기록 칭호 (처음 100·250·450·700m — 수면까지 올라온 판만, 연습 판도)
  if (surfaced && depth > 0) await recordDeepFeats(acct, { depthM: depth }).catch((e) => console.warn("[deep] 깊이 칭호 기록 실패", e));
  const st = done.state;
  const res: DiveFinishResponse = {
    ok: true,
    reward: {
      floors: 0,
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
    dive: { depth, surfaced, bag, pearls, gearGot: gear.got, gearKept: gear.kept, wardens: result.kills[DIVE_WARDEN] ?? 0, raced: !!rk, weekBest: rk?.best ?? null, weekRank: rk?.rank ?? null, ...(mate ? { mate } : {}) },
  };
  return { res, state: st };
}
