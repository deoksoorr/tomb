import { staffAccountId } from "../staff";
import { kstDay, kstWeek } from "../store/accounts";
import { recordError } from "../errors";
import { HttpError } from "../http";
import { addDrops, consumePotions, gainTranscend, RpgError } from "../rpg/character";
import { dropSeedOf } from "../rpg/service";
import { getRpgStore } from "../rpg/store";
import type { CharacterState, Drop } from "../rpg/types";
import { recordDeepFeats } from "./feats";
import { getDeepRace, recordTrenchDamage } from "./race";
import { earnPointsOnly, getAccounts } from "../store";
import { deepGain, deepMet, deepRunDone } from "./rules";
import type { DeepFinishResponse, DeepReward } from "./service";
import { checkTrenchFinish, TRENCH_RUN_SEC, trenchBossHp, trenchLoot, trenchPct, trenchPoints, trenchSurvived,
  trenchHoldSeals, trenchTExp, type TrenchResult } from "./trenchRules";
import { seeded } from "../rpg/formulas";
import { addDeepGear, egLifeOf, egPearls, grantMateFish, rollDeepGearMany, rollMateFish, type MateGrant } from "./rewards";
import { grantDeepCos } from "./cosDrop";
import { deepCosDrop } from "./cosRules";
import { blessTExp } from "../statue/service";
import { recordDeepRun } from "./huntKills";

// 12/5 달물결 심해 「해구의 결재권자」 서버 (lib/deep/service가 판 시작·끝에서 이쪽으로 넘긴다 — 길은 다른 심해 판과 같다).
//  시작: 보스 체력(5,000만 고정 — 티켓에 싣는다) + 판 안 오른쪽 위 주간 순위 칸 (위 5줄 · 내 기록)
//  끝:   피해 상한(dealCap) 검사 → 피해 구간 상자(진주·포인트) · 버틴 구간 인장 · 잠수 장비 · 초월 경험치 · 캐릭터 저장 1 → 주간 레이스 「결재권자 피해량」 기록 1 (보상 판만)
//  판 하나 저장소 왕복은 다른 심해 판 + 레이스 순위 읽기(시작)·쓰기(끝) 한 번씩

/** 판 안 순위 칸에 보이는 줄 수 */
export const TRENCH_TOP_N = 5;

export type TrenchStartInfo = {
  /** 보스 체력 (12/6 5,000만 고정 — 티켓에도 싣는다) */
  hp: number;
  /** 이번 주 위 몇 줄 (이름·피해 — me = 내 줄) */
  top: TrenchRow[];
  /** 이번 주 내 기록 (없으면 null) */
  mine: { score: number; rank: number; killMs?: number } | null;
  /** 내 캐릭터 그림 (순위 칸 내 줄) */
  meLook?: { color?: string; body?: string };
};

/** 판 안 순위 칸 한 줄 */
export type TrenchRow = { rank: number; name: string; score: number; me: boolean; /** 이름 옆 작은 캐릭터 그림 (몸·색) */ color?: string; body?: string; /** 처치한 판이면 처치 시간 ms (처치한 사람은 늘 위 · 처치끼리는 짧은 순 — trenchRankCmp) */ killMs?: number };

export type TrenchOut = {
  /** 이번 판 피해 (체력에서 자른 값 — 레이스·상자 기준) */
  damage: number;
  hp: number;
  /** 깎은 체력 % */
  pct: number;
  killed: boolean;
  /** 연 상자 구간 (피해량 200만·500만·1,000만·2,000만·3,500만 — 처치하면 다 · 진주·포인트만) */
  boxes: number[];
  /** 받은 인장 (12/6 허들 없애기 — 2분 30초 버틸 때마다 1 · 최대 2 · 처치하면 2. 피해 상자에는 인장 없음) */
  seals: number;
  /** 잠수 장비 받은 개수 (끝난 판 15% + 처치 15%, 판당 최대 2개 — 가방에 들고 drops에도 실려 결과 창 「주운 것」에 「잠수 장비 획득」 줄) */
  gear: number;
  /** 동료 물고기 「정년퇴임 바다거북」 0.5% (보상 판 — 처음이면 새로, 있으면 비늘 +1) */
  mate?: MateGrant;
  /** 12/6 판 포인트 나눔 (적용 전 — 상자 · 5:00 버팀 · 처치). 합은 reward.pointsRaw, 실제 받은 값은 reward.points */
  pts: { boxes: number; survive: number; kill: number };
  /** 주간 레이스 (보상 판만 — 연습·거절 판은 null). rank null = 운영자 */
  race: { best: number; rank: number | null; improved: boolean; killMs?: number } | null;
};
export type TrenchFinishResponse = DeepFinishResponse & { trench: TrenchOut };

/** 판 시작: 보스 체력 + 순위 칸 */
export async function trenchStart(acct: string, c: CharacterState, dm: number, sup: boolean, now = Date.now()): Promise<TrenchStartInfo> {
  const store = getDeepRace();
  const week = kstWeek(now);
  // 12/6 레이스 창처럼 운영자 줄은 판 안 순위 칸에서도 뺀다 (한 줄 더 읽어 채운다)
  const [raw, staffId] = await Promise.all([store.board("trench", week, TRENCH_TOP_N + 1, acct, now), staffAccountId().catch(() => null)]);
  const view = { ...raw, rows: raw.rows.filter((r) => r.accountId !== staffId).slice(0, TRENCH_TOP_N).map((r, i) => ({ ...r, rank: i + 1 })) };
  void c;
  void dm;
  void sup;
  // 이름 옆 작은 캐릭터 그림 (판 시작 때 한 번 — 위 몇 줄만)
  const day = kstDay(now);
  const looks = await Promise.all([...view.rows.map((r) => r.accountId), acct].map((id) => getAccounts().get(id, day, now).then((a) => ({ color: a.color ?? undefined, body: a.body ?? undefined })).catch(() => ({ color: undefined, body: undefined }))));
  const top = view.rows.map((r, i) => ({ rank: r.rank, name: r.name ?? "이름 없음", score: r.value, me: r.accountId === acct, ...(r.killMs !== undefined ? { killMs: r.killMs } : {}), ...(looks[i].color ? { color: looks[i].color } : {}), ...(looks[i].body ? { body: looks[i].body } : {}) }));
  const meLook = looks[looks.length - 1];
  return { hp: trenchBossHp(), top, mine: view.mine ? { score: view.mine.value, rank: view.mine.rank, ...(view.mine.killMs !== undefined ? { killMs: view.mine.killMs } : {}) } : null, meLook };
}

/** 판 시작 응답에 싣는 것 */
export const trenchTimeLimitSec = TRENCH_RUN_SEC;

type Ticket = { n: string; a: string; z: string; t: number; s: number; tl: number; dm: number; rw: 0 | 1; pt: Record<string, number>; sp?: 1; hp?: number };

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

/**
 * 판 끝 (티켓 검사·한 번만 쓰기는 finishDeep이 이미 했다): 피해 상한 검사 → 상자·초월 경험치 → 캐릭터 저장 한 번 → 주간 레이스 기록 한 번.
 * 쓰러져도·그만둬도 그때까지 피해량을 기록한다 (기획서 「판 규칙」)
 */
export async function finishTrench(acct: string, t: Ticket, result: TrenchResult, ageMs: number, now = Date.now(), ipHash = ""): Promise<{ res: TrenchFinishResponse; state: CharacterState }> {
  const hp = Math.max(1, Math.floor(t.hp ?? 0));
  if (!t.hp) throw new HttpError(400, "BAD_TICKET", "판 기록이 올바르지 않아요. 다시 시작해 주세요.");
  // 테스트 서버 슈퍼 계정(운영 서버에서는 없음)은 피해 상한 검사를 뺀다
  const v = checkTrenchFinish(result, { ageMs, dm: t.sp ? 1e12 : t.dm, hp });
  if (!v.ok) {
    console.warn("[deep] 결재권자 결과 거절", JSON.stringify({ why: v.why, acct: acct.slice(0, 6), damage: result.damage, durationMs: result.durationMs, ageMs }));
    await recordError({ kind: "deep", source: "server", message: `달물결 심해 판 거절: ${v.why}`.slice(0, 500), stack: `${acct.slice(0, 6)} @${now}\n${JSON.stringify({ zone: "boss", damage: result.damage, durationMs: result.durationMs, ageMs, dm: t.dm, hp })}`.slice(0, 4000), url: "/api/deep/finish" }, now).catch(() => undefined);
    throw new HttpError(422, "INVALID_RUN", "이번 판 기록은 인정할 수 없어요.");
  }
  const reward = t.rw === 1;
  const damage = Math.min(hp, Math.floor(result.damage));
  const killed = !!result.killed;
  const survived = trenchSurvived(result);
  // 12/6 운영자 「허들 없애기」: 인장은 2분 30초 버틸 때마다 1 (최대 2 · 처치하면 2) · 잠수 장비는 끝난 판 15% + 처치 15% (보상 판만 — trenchLoot)
  const dropSeed = reward ? await dropSeedOf(t.n) : 0;
  const loot = reward ? trenchLoot(damage, result) : { boxes: [], pearls: 0, seals: 0, gearChances: [] };
  // 12/6 슬롯 각인 「심해 진주 획득」 (lib/deep/engrave egPearls — 다른 행선지와 같은 함수)
  const pearls = egPearls(loot.pearls, (await egLifeOf(acct, now)).pearl);
  // 12/7 동상 1위 「별빛 축복」: 초월 경험치 +10% (판 시작~끝 사이에 걸려 있었으면 — lib/statue)
  const tExp = await blessTExp(acct, trenchTExp(result.durationMs, reward), t.t, now);
  // 잠수 장비 (lib/deep/rewards rollDeepGearMany, 판 드롭 시드로 판당 최대 2개) · 동료 물고기 바다거북 0.5% (보상 판)
  const gr = seeded((dropSeed ^ 0x6b79756c) >>> 0);
  const specs = loot.gearChances.length ? rollDeepGearMany(gr, loot.gearChances) : [];
  const fish = reward ? rollMateFish("boss", seeded((dropSeed ^ 0x74757274) >>> 0)) : null;
  // 12/6 잡화점 코디 (기간제) 8% — 판이 끝나면 (쓰러져도, 시작 직후 그만두기만 빼고 — lib/deep/rules deepRunDone · 영구로 가졌으면 진주 10)
  const cos = reward && deepRunDone(result.durationMs, killed) ? await grantDeepCos(acct, dropSeed, now) : null;
  const cosPearls = cos?.pearls ?? 0;
  let drops: Drop[] = [];
  const used = capPotions(result.potionsUsed, t.pt);
  const met = [...Object.entries(result.kills).filter(([, n]) => (n ?? 0) > 0).map(([id]) => id), ...(killed ? ["ds_kyul"] : [])];
  const day = kstDay(now);
  const week = kstWeek(now);
  const store = getRpgStore();
  const done = await http(
    store.update(acct, (s) => {
      const p = consumePotions(s, used).state;
      const g = gainTranscend(p, tExp);
      const dr = addDrops(g.state, []);
      const gd = addDeepGear(dr.state, specs);
      drops = gd.drops;
      const dp = deepMet(deepGain(gd.state.dp, pearls + cosPearls, loot.seals), met);
      const [n, c] = dr.state.hz?.["deep:boss"] ?? [0, 0];
      return { state: { ...gd.state, dp, hz: { ...gd.state.hz, "deep:boss": [n + 1, c + (killed ? 1 : 0)] } }, result: { levels: g.levelsGained } };
    }),
  );
  // 주간 레이스 「결재권자 피해량」: 보상 판만 (연습 판은 기록 없음 — 기획서 「보상 판을 다 쓰면」)
  // 처치한 판은 처치 시간도 (처치한 사람은 처치 못 한 사람보다 늘 위 · 처치끼리는 처치 시간 짧은 순)
  const race = reward ? await recordTrenchDamage(acct, damage, week, now, undefined, killed ? Math.round(result.durationMs) : undefined) : null;
  const mate = fish ? await grantMateFish(acct, fish, now).catch(() => undefined) : undefined;
  // 평생 기록 칭호 (첫 피해 · 한 판 피해 1,000만 · 처치)
  if (damage > 0) await recordDeepFeats(acct, { bossDmg: damage, bossKill: killed }).catch((e) => console.warn("[deep] 결재권자 칭호 기록 실패", e));
  // 12/6 운영자 확정: 상자마다 20P + 2:30 버틸 때마다 40P + 처치 150P (보상 판만) — 일반 사냥·다른 행선지와 같은 적립 길 (earnPointsOnly "hunt" — 별밤·포인트 이벤트 공통 배수·사냥 몫 그대로)
  const pts = reward ? trenchPoints(damage, killed, trenchHoldSeals({ durationMs: result.durationMs, died: !!result.died, quit: !!result.quit, killed })) : { boxes: 0, survive: 0, kill: 0, total: 0 };
  const earned = pts.total > 0 ? (await earnPointsOnly(acct, "hunt", pts.total, ipHash)).earned : 0;
  if (damage > 0 || earned > 0) await store.addDaily(acct, day, { points: earned, runs: 1 });
  // 12/7 부하 유령 처치 + 결재권자 처치 1은 「사냥 처치」(주간 레이스·랭킹·칭호)에도 (야근 연장 결재서는 물건이라 빼고 — lib/deep/huntKills)
  const dexOut = await recordDeepRun(acct, result.kills, now, ipHash, killed ? "ds_kyul" : undefined);
  const st = done.state;
  const rw: DeepReward = {
    floors: 0,
    pearls: pearls + cosPearls,
    points: earned,
    pointsRaw: pts.total,
    tExp,
    tLevels: done.result.levels,
    tLevel: st.tLevel,
    drops: cos ? [...drops, deepCosDrop(cos)] : drops,
    practice: !reward,
    ...(cos ? { cos } : {}),
    ...dexOut,
  };
  return {
    res: {
      ok: true,
      reward: rw,
      pearls: st.dp?.pr ?? 0,
      seals: st.dp?.sl ?? 0,
      trench: { damage, hp, pct: trenchPct(damage, hp), killed, boxes: loot.boxes, seals: loot.seals, gear: specs.length, race, pts: { boxes: pts.boxes, survive: pts.survive, kill: pts.kill }, ...(mate ? { mate } : {}) },
    },
    state: st,
  };
}
