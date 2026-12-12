import { b64urlDecode, b64urlEncode, hmacSign, hmacVerify } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { env } from "../env";
import { recordError } from "../errors";
import { HttpError } from "../http";
import { earnPointsOnly } from "../store";
import { kstDay } from "../store/accounts";
import { activeFoodBuffs } from "../cooking/service";
import { addDrops, consumePotions, gainTranscend, RpgError, spentStats, statPointsEarned } from "../rpg/character";
import { DEAL_MAX, maxDealPerSec } from "../rpg/dealCap";
import { MAX_LEVEL } from "../rpg/formulas";
import { foodDealMul, runFoodOf } from "../rpg/foodRun";
import { dropSeedOf } from "../rpg/service";
import { getRpgStore } from "../rpg/store";
import { isSuperHunter } from "../rpg/superHunter";
import { wornPerk } from "../titlesServer";
import { towerChestDrops } from "../rpg/tower";
import { addDeepGear, devDeepGearSpecs, rollDeepGearMany, shipGearChances } from "./diveGear";
import { seeded } from "../rpg/formulas";
import { EG_CODE_RE, type EgSlot } from "./state";
import { myDeepRanks } from "./raceRank";
import { finishCoral } from "./coral";
import { finishTrench, trenchStart, trenchTimeLimitSec, type TrenchStartInfo } from "./trench";
import type { TrenchResult } from "./trenchRules";
import { grantDeepCos } from "./cosDrop";
import { deepCosDrop, type DeepCosGrant } from "./cosRules";
import { DIVE_RUN_SEC, finishDive, type DiveResult } from "./dive";
import type { RunFood } from "../rpg/foodRun";
import type { CharacterState, Drop } from "../rpg/types";
import { AQ_MOB_IDS } from "./aquaCatalog";
import { egPearls } from "./engrave";
import { egLifeOf } from "./engraveLife";
import { deepKit } from "./devKit";
import { deepCheckDm, deepPower, isDeepMm, type DeepPower } from "./power";
import {
  checkShipFinish,
  DEEP_FINISH_SLACK_MS,
  DEEP_TICKET_MS,
  DEEP_ZONE_IDS,
  DEEP_ZONES,
  deepGain,
  deepLockText,
  deepMet,
  deepRunDone,
  deepStar,
  SHIP_EQ_FLOOR,
  SHIP_FLOORS,
  SHIP_RUN_SEC,
  shipPearls,
  shipVaults,
  SHIP_MAT_MUL,
  SHIP_VAULT_PEARLS,
  SHIP_VAULT_POINTS,
  shipPoints,
  shipTExp,
  type DeepZoneDef,
  type DeepZoneId,
  type ShipResult,
} from "./rules";
import { blessTExp } from "../statue/service";
import { recordDeepRun } from "./huntKills";

// 12/5 달물결 심해 서비스 (API: app/api/deep/*). 판마다 저장소 왕복은 사냥 판과 같다:
//  시작 = 캐릭터 읽기 1 + 진행 중 판 표시(startRun) + 보상 판 세기(캐릭터 저장 1)
//  끝   = 한 번만 쓰기(claimRun) + 캐릭터 저장 1(물약·초월 경험치·진주·드롭·잡은 몬스터 dp.mb) + 포인트 적립 (사냥 판 끝과 같은 길 — 몬스터 도감 기록은 2단계 「달물결 심해」 묶음과 같이)
// 진주·인장·판 수는 캐릭터 저장 칸(dp)에 같이 싣는다 — 따로 읽고 쓰는 키가 없다.

export type DeepZoneView = Pick<DeepZoneDef, "id" | "name" | "star" | "len" | "race" | "rewards" | "edge" | "points" | "open"> & {
  /** 초월(★51)이 닿았다 */
  unlocked: boolean;
  /** 이번 주 내 레이스 순위 (심해 잠수 = 심해 깊이 · 결재권자 = 결재권자 피해량, 기록이 없거나 운영자면 null) */
  weekRank: number | null;
};
export type DeepStatusResponse = { star: number; tLevel: number; level: number; pearls: number; seals: number; zones: DeepZoneView[] };
export type DeepStartResponse = { ticket: string; seed: number; zone: DeepZoneId; reward: boolean; timeLimitSec: number; food?: RunFood; /** 12/8 판 시작 때 단 칭호(소각)의 공격력 비율 + (사냥터·야근 빌딩과 같은 값 — 화면이 공격력에 얹는다, dm도 같은 배율). 없으면 빠진다 */ titleAtk?: number; startedAt: number; /** 최대 초당 피해 (층 보스 체력 — lib/deep/rules shipBossHp) */ dm: number; /** 12/5 해구의 결재권자: 보스 체력 · 판 안 주간 순위 칸 */ trench?: TrenchStartInfo; /** 12/6 몬스터 세기 배율 (내 세기에 절반만 맞춤 — lib/deep/power, 티켓 mm과 같은 값) */ mm: number; /** 12/6 내 세기 (기준 ★51 현실 캐릭터 = 1 — 공격 비 d · 버티기 비 e) */ pw: Pick<DeepPower, "p" | "d" | "e"> };
export type DeepReward = {
  floors: number;
  pearls: number;
  points: number;
  pointsRaw: number;
  tExp: number;
  tLevels: number;
  tLevel: number;
  drops: Drop[];
  /** 보상 판이 아닌 판 (12/6 판 수 제한을 빼서 늘 false — 옛 화면 호환) */
  practice: boolean;
  /** 12/7 몬스터 도감 「달물결 심해」에 처음 올린 몬스터 · 그 처음 등록 보상 (lib/deep/huntKills recordDeepRun) */
  newMobs?: string[];
  dexReward?: import("../forage/types").DexGain;
  /** 12/5 「성과급 보관실」에서 받은 진주 (pearls 안에 들어 있다) */
  vaultPearls?: number;
  /** 12/5 동료 물고기 (산호 미로 — 판당 한 마리까지, lib/deep/coral) */
  mate?: import("./mateService").MateGrant;
  /** 12/6 잡화점 코디 (기간제) — 끝난 판 8% (lib/deep/cosRules). 영구로 가져 진주가 됐으면 pearls (위 pearls 안에 들어 있다) · drops에도 한 칸 */
  cos?: DeepCosGrant;
};
export type DeepFinishResponse = { ok: true; reward: DeepReward; pearls: number; seals: number };

// ── 티켓 (`${base64url(JSON)}.${HMAC(SESSION_SECRET, "deep:" + payload)}` — 한 번만 쓰기는 사냥 판과 같은 진행 중 판 표시) ──

type DeepTicket = {
  n: string;
  a: string;
  z: DeepZoneId;
  /** 시작 시각 (서버 시계) */
  t: number;
  s: number;
  /** 시작 때 초월 레벨 (★ = 50 + tl) */
  tl: number;
  /** 최대 초당 피해 (lib/rpg/dealCap — 층 최소 시간 검사) */
  dm: number;
  /** 보상 판 1 · 연습 판 0 */
  rw: 0 | 1;
  /** 시작 때 가진 물약 (쓴 물약 상한) */
  pt: Record<string, number>;
  /** 테스트 서버 슈퍼 계정 (층 최소 시간 검사를 뺀다 — 운영 서버에서는 늘 0) */
  sp?: 1;
  /** 12/5 해구의 결재권자: 보스 체력 (5,000만 고정 — lib/deep/trench) */
  hp?: number;
  /** 12/6 몬스터 세기 배율 0.6~3 (내 세기에 절반만 맞춤 — lib/deep/power. 없으면 1 — 옛 티켓) */
  mm?: number;
};
const DOMAIN = "deep:";
const enc = new TextEncoder();
const dec = new TextDecoder();

async function signDeep(c: DeepTicket): Promise<string> {
  const payload = b64urlEncode(enc.encode(JSON.stringify(c)));
  return `${payload}.${await hmacSign(env.sessionSecret(), DOMAIN + payload)}`;
}
export async function verifyDeep(token: string): Promise<DeepTicket | null> {
  const dot = token.indexOf(".");
  if (dot <= 0 || token.length > 2000) return null;
  const payload = token.slice(0, dot);
  if (!(await hmacVerify(env.sessionSecret(), DOMAIN + payload, token.slice(dot + 1)))) return null;
  const bytes = b64urlDecode(payload);
  if (!bytes) return null;
  try {
    const c = JSON.parse(dec.decode(bytes)) as DeepTicket;
    return typeof c.n === "string" && typeof c.a === "string" && DEEP_ZONE_IDS.includes(c.z) && Number.isFinite(c.t) && Number.isInteger(c.s) && Number.isFinite(c.dm) && c.dm >= 1 && c.dm <= DEAL_MAX && (c.rw === 0 || c.rw === 1) && !!c.pt && typeof c.pt === "object" && (c.mm === undefined || isDeepMm(c.mm))
      ? c
      : null;
  } catch {
    return null;
  }
}

const http = async <T>(p: Promise<T>): Promise<T> => {
  try {
    return await p;
  } catch (e) {
    if (e instanceof RpgError) throw new HttpError(e.status, e.code, e.message);
    throw e;
  }
};

function newSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] & 0x7fffffff;
}

/** 판 수 누적 칸 +1 (관리자 유저 상세 — 사냥 판과 같은 CharacterState.hz) */
function bumpRuns(hz: CharacterState["hz"], key: string, clear: number): NonNullable<CharacterState["hz"]> {
  const [n, c] = hz?.[key] ?? [0, 0];
  return { ...hz, [key]: [n + 1, c + clear] };
}

/** 쓴 물약은 시작 때 가진 수까지만 */
function capPotions(used: Record<string, number> | undefined, held: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(used ?? {})) {
    const k = Math.min(Math.max(0, Math.floor(n)), held[id] ?? 0);
    if (k > 0) out[id] = k;
  }
  return out;
}

/** 입장 자격: 12/6 초월(레벨 50 · 초월 1 이상 = ★51)이면 네 곳 모두 (테스트 서버 슈퍼 계정은 검사 없이) */
const canEnter = (c: CharacterState, sup: boolean) => sup || (c.level >= MAX_LEVEL && c.tLevel > 0);

async function deepLog(why: string, d: Record<string, unknown> & { acct: string }, now: number): Promise<void> {
  await recordError({ kind: "deep", source: "server", message: `달물결 심해 판 거절: ${why}`.slice(0, 500), stack: `${d.acct} @${now}\n${JSON.stringify(d)}`.slice(0, 4000), url: "/api/deep/finish" }, now).catch(() => undefined);
}

// ── 상태 (행선지 창) ──

export async function deepStatus(acct: string, now = Date.now()): Promise<DeepStatusResponse> {
  // 12/12 선물로 받은 진주가 받기 때 못 옮겨졌으면(드문 충돌) 여기서 캐릭터로 옮긴다 (lib/rpg/store takeGiftPearls)
  await getRpgStore().takeGiftPearls(acct).catch(() => 0);
  // 12/5 이번 주 내 레이스 순위 (심해 잠수 = 「심해 깊이」, 결재권자 = 「결재권자 피해량」 — lib/deep/raceRank, 순위판 30초 캐시)
  const [c, sup, ranks] = await Promise.all([getRpgStore().get(acct), isSuperHunter(acct), myDeepRanks(acct, now).catch(() => null)]);
  return {
    star: deepStar(c.tLevel),
    tLevel: c.tLevel,
    level: c.level,
    pearls: c.dp?.pr ?? 0,
    seals: c.dp?.sl ?? 0,
    zones: DEEP_ZONE_IDS.map((id) => {
      const z = DEEP_ZONES[id];
      return { id, name: z.name, star: z.star, len: z.len, race: z.race, rewards: z.rewards, edge: z.edge, points: z.points, open: z.open, unlocked: canEnter(c, sup), weekRank: (id === "dive" ? ranks?.dive : id === "boss" ? ranks?.trench : null)?.rank ?? null };
    }),
  };
}

// ── 시작 · 끝 ──

export async function startDeep(acct: string, zone: DeepZoneId, now = Date.now()): Promise<DeepStartResponse> {
  const z = DEEP_ZONES[zone];
  if (!z.open) throw new HttpError(400, "NOT_OPEN", `${z.name}은 아직 준비 중이에요.`);
  const store = getRpgStore();
  // 12/8 소각 칭호 「공격력 +%」: 판 시작 때 단 칭호 값 (사냥터·야근 빌딩과 같게 — lib/rpg/service startRun. 판 도중 칭호를 바꿔도 그 판은 그대로)
  const [c, sup, foodBuffs, titleAtk] = await Promise.all([store.get(acct), isSuperHunter(acct), activeFoodBuffs(acct, now).catch(() => null), wornPerk(acct, now).then((p) => p.huntAtk).catch(() => 0)]);
  if (!canEnter(c, sup)) throw new HttpError(403, "NOT_ELIGIBLE", deepLockText());
  const lv = sup ? MAX_LEVEL : c.level;
  const food = foodBuffs ? runFoodOf(foodBuffs.fn, false) : null;
  const dm0 = maxDealPerSec(lv, c.stats, c.equip, c.skills, c.tSkills, c.dp?.eg);
  // 최대 피해 검사(유람선·산호 층 최소 시간 · 잠수 통로 · 결재권자 피해 상한)도 요리 버프 × 칭호 공격력만큼 넉넉하게
  const dm = Math.min(DEAL_MAX, Math.max(1, Math.ceil(dm0 * foodDealMul(food) * (1 + titleAtk))));
  // 12/6 몬스터 세기 배율: 저장된 캐릭터 세기(음식 버프 빼고 · 12/8 칭호 공격력은 넣고)에 절반만 맞춘다 (lib/deep/power). 개발 서버 도우미 mmOff 계정은 1 (전/후 비교)
  const pw = deepPower(c, lv, titleAtk);
  const mm = devMmOff().has(acct) && process.env.NODE_ENV === "development" ? 1 : pw.mm;
  const nonce = nanoid(16);
  if (!(await store.startRun(acct, nonce, Math.ceil(DEEP_TICKET_MS / 1000), now))) throw new HttpError(429, "RATE_LIMITED", "최근 한 시간 동안 판을 너무 많이 했어요. 잠시 쉬었다 와요.");
  // 12/6 하루·주 보상 판 수 제한을 뺐다 — 판마다 늘 보상 판
  const seed = newSeed();
  const pt: Record<string, number> = {};
  for (const [id, n] of Object.entries(c.potions)) if (n > 0) pt[id] = n;
  // 12/5 해구의 결재권자: 보스 체력(5,000만 고정)을 티켓에 싣고, 판 안 순위 칸을 같이 준다 (lib/deep/trench)
  const tr = zone === "boss" ? await trenchStart(acct, c, dm, sup, now) : null;
  const ticket = await signDeep({ n: nonce, a: acct, z: zone, t: now, s: seed, tl: c.tLevel, dm, rw: 1, pt, ...(sup ? { sp: 1 as const } : {}), ...(tr ? { hp: tr.hp } : {}), mm });
  return { ticket, seed, zone, reward: true, timeLimitSec: tr ? trenchTimeLimitSec : zone === "dive" ? DIVE_RUN_SEC : SHIP_RUN_SEC, ...(food ? { food } : {}), ...(titleAtk > 0 ? { titleAtk } : {}), startedAt: now, dm, ...(tr ? { trench: tr } : {}), mm, pw: { p: pw.p, d: pw.d, e: pw.e } };
}

/** 판 끝 (유람선): 검증 → 캐릭터 저장 한 번(물약·초월 경험치·진주·드롭·잡은 몬스터·판 수) → 포인트 → 몬스터 도감 */
export async function finishDeep(acct: string, token: string, result: ShipResult, ipHash: string, now = Date.now()): Promise<{ res: DeepFinishResponse; state: CharacterState }> {
  const t = await verifyDeep(token);
  if (!t) throw new HttpError(400, "BAD_TICKET", "판 기록이 올바르지 않아요. 다시 시작해 주세요.");
  if (t.a !== acct) throw new HttpError(403, "BAD_TICKET", "다른 계정으로 시작한 판이에요.");
  const store = getRpgStore();
  const ageMs = now - t.t;
  const claim = await store.claimRun(acct, t.n);
  if (claim === "reused") throw new HttpError(409, "TICKET_USED", "이미 결과를 받은 판이에요.");
  if (ageMs > DEEP_TICKET_MS + DEEP_FINISH_SLACK_MS || ageMs < -DEEP_FINISH_SLACK_MS) throw new HttpError(410, "TICKET_EXPIRED", "너무 오래된 판이라 결과를 받을 수 없어요.");
  if (claim === "stale") throw new HttpError(409, "TICKET_STALE", "그 뒤에 새 판을 시작해서 이 판은 끝났어요.");
  // 12/5 산호 미로는 lib/deep/coral (거점 60초·대왕문어 검증과 보상)
  if (t.z === "maze") return finishCoral(acct, t, result, ipHash, now, ageMs);
  // 12/5 해구의 결재권자는 lib/deep/trench (피해 상한·피해 구간 상자·주간 레이스 「결재권자 피해량」)
  if (t.z === "boss") return finishTrench(acct, t, result as unknown as TrenchResult, ageMs, now, ipHash);
  // 12/5 심해 잠수는 lib/deep/dive (통로 통과 시각·깊이 검증, 잠수 가방, 주간 레이스 「심해 깊이」)
  if (t.z === "dive") return finishDive(acct, t, result as unknown as DiveResult, ageMs, now, ipHash);
  // 테스트 서버 슈퍼 계정(운영 서버에서는 없음)은 층 최소 시간 검사를 뺀다 (테스트용 무적·공격력)
  // 12/6 몬스터 체력이 세기 배율로 줄었으면(mm < 1) 층 최소 시간도 그만큼 (lib/deep/power deepCheckDm)
  const v = checkShipFinish(result, { ageMs, dm: t.sp ? DEAL_MAX : deepCheckDm(t.dm, t.mm ?? 1) });
  if (!v.ok) {
    console.warn("[deep] 결과 거절", JSON.stringify({ why: v.why, acct: acct.slice(0, 6), floors: result.floors, durationMs: result.durationMs, ageMs }));
    await deepLog(v.why, { acct: acct.slice(0, 6), zone: t.z, floors: result.floors, floorMs: result.floorMs, durationMs: result.durationMs, ageMs, dm: t.dm, mm: t.mm }, now);
    throw new HttpError(422, "INVALID_RUN", "이번 판 기록은 인정할 수 없어요.");
  }
  const reward = t.rw === 1;
  const floors = result.floors;
  // 12/5 「성과급 보관실」 상자 진주 +2 (12/6 강점 정리 3 → 2 · 층마다 하나 — 같은 진주 규칙: 보상 판이 아니면 0)
  const vaultPearls = reward ? shipVaults(result) * SHIP_VAULT_PEARLS : 0;
  const pearls0 = reward ? shipPearls(t.s, floors) + vaultPearls : 0;
  // 12/6 슬롯 각인 「심해 진주 획득」 (lib/deep/engrave egPearls — 다른 행선지도 같은 함수)
  const pearls = egPearls(pearls0, (await egLifeOf(acct, now)).pearl);
  // 12/6 층마다 30P + 「성과급 보관실」 상자마다 5P (보관실 수는 진주와 같은 검사 — shipVaults)
  const pointsRaw = reward ? shipPoints(floors) + shipVaults(result) * SHIP_VAULT_POINTS : 0;
  // 12/7 동상 1위 「별빛 축복」: 초월 경험치 +10% (판 시작~끝 사이에 걸려 있었으면 — lib/statue)
  const tExp = await blessTExp(acct, shipTExp(floors, reward), t.t, now);
  // 드롭: 깬 층마다 그 층 세기(야근 빌딩 80·90·100층) 상자의 물약·강화 재료 (세트 장비·꾸미기는 빼고).
  // 12/6 강점 정리 「유람선 = 포인트·재료」: 강화 재료는 SHIP_MAT_MUL(2)배
  const dropSeed = reward ? await dropSeedOf(t.n) : 0;
  const drops: Drop[] = [];
  for (let i = 0; i < (reward ? floors : 0); i++)
    for (const d of towerChestDrops(dropSeed ^ (i * 0x2f), SHIP_EQ_FLOOR[i], SHIP_EQ_FLOOR[i])) {
      if (d.kind === "potion") drops.push(d);
      else if (d.kind === "mat") drops.push({ ...d, qty: d.qty * SHIP_MAT_MUL });
    }
  // 12/6 잠수 장비 「심해 출장 패키지」: 1·2층 보스 2% · 3층 회식 부장 5% (판당 최대 2개 — lib/deep/diveGear)
  const gearSpecs = reward ? rollDeepGearMany(seeded((dropSeed ^ 0x67656172) >>> 0), shipGearChances(floors)) : [];
  // 12/6 잡화점 코디 (기간제) 8% — 판이 끝나면 (쓰러져도, 시작 직후 그만두기만 빼고 — lib/deep/cosRules deepRunDone · 영구로 가졌으면 진주 10)
  const cos = reward && deepRunDone(result.durationMs, floors >= SHIP_FLOORS) ? await grantDeepCos(acct, dropSeed, now) : null;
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
      return { state: { ...gear.state, dp, hz: bumpRuns(gear.state.hz, `deep:${t.z}`, floors) }, result: { levels: g.levelsGained } };
    }),
  );
  const earned = pointsRaw > 0 ? (await earnPointsOnly(acct, "hunt", pointsRaw, ipHash)).earned : 0;
  if (earned > 0 || floors > 0) await store.addDaily(acct, day, { points: earned, runs: 1 });
  // 12/7 잡은 몬스터는 「사냥 처치」(주간 레이스·랭킹·칭호)에도 — 야근 빌딩과 같은 길 (lib/deep/huntKills)
  const dexOut = await recordDeepRun(acct, result.kills, now, ipHash);
  const st = done.state;
  const res: DeepFinishResponse = {
    ok: true,
    reward: {
      floors,
      pearls: pearls + cosPearls,
      points: earned,
      pointsRaw,
      tExp,
      tLevels: done.result.levels,
      tLevel: st.tLevel,
      drops: cos ? [...drops, deepCosDrop(cos)] : drops,
      practice: !reward,
      ...(vaultPearls > 0 ? { vaultPearls } : {}),
      ...(cos ? { cos } : {}),
      ...dexOut,
    },
    pearls: st.dp?.pr ?? 0,
    seals: st.dp?.sl ?? 0,
  };
  return { res, state: st };
}

// ── 로컬 테스트 도우미 (app/api/dev/deep — 개발 서버 + 관리자 키만) ──

export async function devDeep(acct: string, a: { star?: number; pearls?: number; seals?: number; reset?: boolean; /** 12/6 ★·초월 EXP를 옛 곡선(1만 × 1.12^t) 값으로 적는다 — 다음 읽기에서 새 곡선으로 옮겨지는 것 시험 (lib/rpg/character migrateTCurve) */ tc1?: boolean; tExp?: number; kit?: boolean; /** 12/6 kit 회의 세트 직급·강화 (약한·센 시험 캐릭터 — lib/deep/power) */ kitG?: 0 | 1 | 2 | 3; kitE?: number; /** 12/6 낀 장비 벗기 (세트 장비는 가방에 남는다) */ strip?: boolean; /** 12/6 이 계정 판은 몬스터 세기 배율 1 (전/후 비교 — 개발 서버 메모리) */ mmOff?: boolean; gear?: boolean; eg?: Partial<Record<EgSlot, string>>; mobs?: true | string[]; /** 12/6 kit 장비를 임원급 +15 대신 과장급 +10 (현실적인 캐릭터 — 결재권자 체력 기준) */ real?: boolean }): Promise<DeepStatusResponse> {
  await http(
    getRpgStore().update(acct, (s) => {
      let next: CharacterState = { ...s };
      if (a.star !== undefined) {
        const tl = Math.max(0, Math.min(50, Math.floor(a.star) - 50));
        next = { ...next, level: MAX_LEVEL, exp: 0, tLevel: tl, tExp: a.tExp ?? 0 };
        // 옛 곡선 값: 판 번호를 지우고 능력치 포인트를 그 레벨의 몫(받은 − 쓴)으로 — 실제 옛 캐릭터와 같은 모양
        if (a.tc1) next = { ...next, tc: undefined, tcNotice: undefined, statPoints: Math.max(0, statPointsEarned(MAX_LEVEL, tl) - spentStats(next)) };
      }
      // 시험용 전투 준비 (새 계정으로 바로 판을 돌려 보게): 레벨 50 · 능력치 배분(지능 위주) · 불씨 갈래 스킬·단축키 · 회의 세트 +15 · 물약
      // kitG를 주면 세트 장비를 새로 (이미 낀 것은 버린다 — 시험 계정)
      if (a.kit && a.kitG !== undefined) next = { ...next, sg: [], equip: NO_EQUIP };
      if (a.kit) next = deepKit(next, !!a.real, a.kitG !== undefined ? { g: a.kitG, e: Math.max(0, Math.min(15, Math.floor(a.kitE ?? 0))) } : undefined);
      if (a.strip) next = { ...next, equip: NO_EQUIP };
      if (a.pearls !== undefined || a.seals !== undefined) next = { ...next, dp: deepGain(next.dp, a.pearls ?? 0, a.seals ?? 0) };
      // 12/5 잠수 장비 「심해 출장 패키지」 다섯 부위 대리급 하나씩 가방에 (lib/deep/diveGear)
      if (a.gear) next = addDeepGear(next, devDeepGearSpecs()).state;
      // 12/5 심해 각인 바로 넣기 (칸마다 "atk2" 모양 — 빈 문자열이면 지운다)
      if (a.eg) {
        const eg = { ...next.dp?.eg };
        for (const [k, v] of Object.entries(a.eg) as [EgSlot, string][]) if (v && EG_CODE_RE.test(v)) eg[k] = v; else delete eg[k];
        next = { ...next, dp: { ...(next.dp ?? { pr: 0, sl: 0 }), eg, ep: undefined } };
      }
      // 12/5 잡은 심해 몬스터 기록 (수족관 미니어처 고르기 시험)
      if (a.mobs) next = { ...next, dp: deepMet(next.dp, a.mobs === true ? AQ_MOB_IDS : a.mobs) };
      // 12/6 판 수 제한이 없어져 되돌릴 것이 없다 (옛 도우미 호환으로 받기만)
      return { state: next, result: null };
    }),
  );
  if (a.mmOff !== undefined) {
    if (a.mmOff) devMmOff().add(acct);
    else devMmOff().delete(acct);
  }
  return deepStatus(acct);
}

const NO_EQUIP: CharacterState["equip"] = { weapon: null, armor: null, head: null, acc1: null, acc2: null };

/** 12/6 개발 서버 도우미: 몬스터 세기 배율을 1로 둘 계정 (전/후 비교 — 메모리에만, 운영에서는 startDeep이 보지 않는다) */
function devMmOff(): Set<string> {
  const g = globalThis as { __deepMmOff?: Set<string> };
  return (g.__deepMmOff ??= new Set());
}
