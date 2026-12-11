import { DIFFS, gearById, GEAR_SLOTS, MONSTERS, STAT_KEYS, type Bonus, type Difficulty, type GearSlot, type MonsterId, type Stats } from "./catalog";
import { weaponArea } from "./weapons";
import { sgStatic } from "./setGear";
import { egSum, type EgMap } from "../deep/engrave";

// 성장·전투 공식 (서버 검증과 게임이 같은 함수를 쓴다). 숫자는 라그나로크 느낌을 살리되 단순하게.

export const MAX_LEVEL = 50;
/** 능력치 한 칸 상한. 11/19 사용자 「제한 풀어버리고」: 99 → 사실상 없음 (서버 검증용 안전값만) */
export const STAT_MAX = 9999;
export const START_STAT_POINTS = 5;
export const START_SKILL_POINTS = 1;

/** 다음 레벨까지 필요한 EXP. 1→2: 50, 10→11: 816, 30→31: 4,133, 49→50: 8,600 (최대 레벨이면 Infinity) */
export function expToNext(level: number): number {
  if (level >= MAX_LEVEL) return Infinity;
  return Math.round(25 * level ** 1.5 + 25);
}

/** 그 레벨에 오를 때 받는 능력치 포인트: 3, 5의 배수 레벨엔 5 */
export const statPointsAt = (newLevel: number) => (newLevel % 5 === 0 ? 5 : 3);
/** 그 레벨에 오를 때 받는 스킬 포인트: 1, 10의 배수 레벨엔 2 */
export const skillPointsAt = (newLevel: number) => (newLevel % 10 === 0 ? 2 : 1);

/** EXP를 더하고 레벨업을 처리한다 (최대 레벨이면 EXP는 0으로 둔다) */
export function applyExp(
  level: number,
  exp: number,
  gained: number,
): { level: number; exp: number; levelsGained: number; statPoints: number; skillPoints: number } {
  let lv = level;
  let e = exp + Math.max(0, Math.floor(gained));
  let statPoints = 0;
  let skillPoints = 0;
  while (lv < MAX_LEVEL && e >= expToNext(lv)) {
    e -= expToNext(lv);
    lv++;
    statPoints += statPointsAt(lv);
    skillPoints += skillPointsAt(lv);
  }
  if (lv >= MAX_LEVEL) e = 0;
  return { level: lv, exp: e, levelsGained: lv - level, statPoints, skillPoints };
}

export const baseStats = (): Stats => ({ str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 });

/** 장착 장비 보너스 합계 */
export function gearBonus(equip: Partial<Record<GearSlot, string | null>>): Required<Bonus> {
  const out: Required<Bonus> = { ...baseStatsZero(), atk: 0, def: 0, hp: 0, sp: 0, aspd: 0, crit: 0, hit: 0, flee: 0, move: 0 };
  for (const slot of GEAR_SLOTS) {
    const id = equip[slot];
    const g = id ? gearById(id) : undefined;
    if (!g) continue;
    for (const [k, v] of Object.entries(g.bonus) as [keyof Bonus, number][]) out[k] += v;
  }
  return out;
}

function baseStatsZero(): Stats {
  return { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
}

export type Derived = {
  /** 장비까지 더한 최종 능력치 */
  stats: Stats;
  maxHp: number;
  maxSp: number;
  atk: number;
  def: number;
  /** 초당 공격 횟수 */
  aspd: number;
  /** % */
  crit: number;
  hit: number;
  flee: number;
  /** px/s */
  move: number;
  /** 스킬 위력 배율 */
  skillPower: number;
  /** 11/21 근력 위력: 삽자루 일꾼 스킬 피해 배율 (STR — 마공 skillPower의 INT 몫과 짝) */
  workPower: number;
};

/** STR 1당 ATK (7번: 예전 2는 피해 흔들림 ±10%에 묻혀 STR을 올려도 티가 안 났다) */
export const ATK_PER_STR = 3;
/**
 * 11/21 근력 위력: STR 1당 삽자루 일꾼 스킬 피해 +0.5% (기본 공격·회오리 베기는 STR이 이미 ATK로 들어가서 뺀다).
 * 실서버 수치 위에 그대로 더 곱한다 (깎은 스킬 없음) — STR을 덜 찍은 하이브리드는 덜 받는다 (scratchpad balance/worker-final.md)
 */
export const STR_WORK_POWER = 0.005;
export const workPowerOf = (str: number) => round2(1 + Math.max(0, str) * STR_WORK_POWER);

export function derive(level: number, stats: Stats, equip: Partial<Record<GearSlot, string | null>>, eg?: EgMap | null): Derived {
  const b = gearBonus(equip);
  const s = Object.fromEntries(STAT_KEYS.map((k) => [k, stats[k] + b[k]])) as Stats;
  // 11/15 세트 장비 옵션·2세트 효과 (비율). 세트 장비가 없으면 모두 0 → 예전 값 그대로
  const g0 = sgStatic(equip);
  // 12/5 슬롯 각인 (칸에 붙는 공격력·최대 HP·최대 SP·사냥 이동 속도 %·명중 — 어디서나). 각인이 없으면 0
  const e = egSum(eg);
  const g = e.atk || e.hp || e.sp || e.move || e.hit ? { ...g0, atkPct: g0.atkPct + e.atk, hpPct: g0.hpPct + e.hp, spPct: g0.spPct + e.sp, movePct: g0.movePct + e.move, hit: g0.hit + e.hit } : g0;
  return {
    stats: s,
    // 11/21 최대 체력을 깎는 장비(사직서 봉투 −120)가 있어도 1 아래로는 안 간다
    maxHp: Math.max(1, Math.round((90 + level * 14 + b.hp) * (1 + s.vit * 0.02) * (1 + g.hpPct))),
    maxSp: Math.round((24 + level * 3 + b.sp) * (1 + s.int * 0.02) * (1 + g.spPct)),
    atk: Math.round((s.str * ATK_PER_STR + Math.floor(s.dex / 4) + Math.floor(s.luk / 5) + level + b.atk) * (1 + g.atkPct)),
    def: b.def + Math.floor(s.vit / 2),
    // 재미 위주: 기본 공격을 초당 3회로(후딜레이 약 0.33초). 어려움은 몬스터 패턴으로 준다
    aspd: round2(clamp((3 + s.agi * 0.03 + s.dex * 0.01 + b.aspd) * (1 + g.aspdPct), 1, 6)),
    crit: round2(clamp(1 + s.luk * 0.3 + b.crit + g.crit, 0, 60)),
    hit: level + s.dex + b.hit + g.hit,
    flee: level + s.agi + Math.floor(s.luk / 5) + b.flee,
    move: Math.round((80 + s.agi * 0.5 + b.move) * (1 + g.movePct)),
    skillPower: round2((1 + s.int * 0.015) * (1 + g.skillPct)),
    workPower: workPowerOf(s.str),
  };
}

// ── 전투 ──

/** 명중률 (라그나로크: 80 + HIT - FLEE %) */
export const hitChance = (hit: number, flee: number) => clamp((80 + hit - flee) / 100, 0.05, 0.98);

/** 방어에 따른 피해 배율 */
export const defFactor = (def: number) => 100 / (100 + Math.max(0, def) * 2);

/**
 * 물리 피해. roll ∈ [0,1) 로 ±10% 흔들림, 치명타는 1.5배에 방어 무시.
 * vuln: 코드 리뷰로 약해진 정도 (0.3 = 30% 더 받음)
 */
export function damage(atk: number, mult: number, def: number, roll: number, crit: boolean, vuln = 0): number {
  const base = atk * mult * (0.9 + 0.2 * roll) * (1 + vuln);
  return Math.max(1, Math.round(crit ? base * 1.5 : base * defFactor(def)));
}

/**
 * 기본 공격 범위: 바라보는 쪽 부채꼴 (반지름 px, 펼친 각도 °). 안에 든 몬스터를 모두 때린다 (42번).
 * 무기마다 다르다 (GearDef.area, 없으면 공격 방식 style의 기본 — 40번 무기 특색). 몸이 겹칠 만큼 가까우면 방향과 상관없이 맞는다.
 */
export type AttackArea = { range: number; arcDeg: number };
export const DEFAULT_ATTACK_AREA: AttackArea = { range: 26, arcDeg: 120 };

export function attackArea(equip: Partial<Record<GearSlot, string | null>>): AttackArea {
  const w = equip.weapon ? gearById(equip.weapon) : undefined;
  return w ? weaponArea(w) : DEFAULT_ATTACK_AREA;
}

/** 부채꼴 판정: (dx,dy)는 나→몬스터, face는 단위 벡터, r은 몬스터 몸 반지름 */
export function inAttackArea(area: AttackArea, face: { x: number; y: number }, dx: number, dy: number, r: number): boolean {
  const d = Math.hypot(dx, dy);
  if (d - r > area.range) return false;
  if (d <= r + 6) return true;
  const cos = (dx * face.x + dy * face.y) / d;
  // 몸 반지름만큼 각도를 넓혀 준다 (가장자리에 걸친 몬스터도 맞게)
  const half = (area.arcDeg / 2) * (Math.PI / 180) + Math.atan2(r, d);
  return cos >= Math.cos(Math.min(Math.PI, half));
}

/**
 * 45번(출몰량 약 1.75배) 때 한 단계 올린 몬스터: 체력 ×1.2, 공격력 ×1.15.
 * 마리당 EXP는 ×0.6 (마리 수가 늘어도 한 판 총 EXP가 크게 늘지 않게).
 */
export const MONSTER_TIER = { hp: 1.2, atk: 1.15, exp: 0.6 } as const;

export type MonsterStats = { maxHp: number; atk: number; def: number; hit: number; flee: number; speed: number; exp: number };

/** 11/15 야근 빌딩 층 몬스터 배율 (lib/rpg/tower towerScale). EXP는 그대로 — 층 EXP는 서버가 층마다 정한다 */
/** flee: 더하는 회피 (11/19 야근 빌딩 높은 층 — 물공은 덱스가 필요해진다) */
export type MonsterScale = { hp: number; atk: number; def: number; speed?: number; flee?: number };

/**
 * 12/11 사냥터 몬스터 너프 (운영자 「더 쉽게 깰 수 있게」): 사냥터마다 체력·공격력 배율. 실서버 사냥 기록(12/1~12/10)에서
 * 쓰러짐이 많던 곳(장바구니 정글·결재 늪·구조조정 발표 날·시험 전날 도서관 80% 안팎)일수록 크게, 안 쓰러지던 곳은 작게.
 * EXP·포인트는 power로 따로 정해져서 그대로다 (MonsterScale은 체력·공격력만 바꾼다). 우두머리는 체력을 HUNT_BOSS_HP배 더
 */
export const HUNT_NERF: Partial<Record<string, { hp: number; atk: number }>> = {
  // 쓰러짐 0% (쉬움 셋 · 지옥 축제장·분기 마감)
  "meeting-room": { hp: 0.85, atk: 0.8 },
  subway: { hp: 0.85, atk: 0.8 },
  gym: { hp: 0.85, atk: 0.8 },
  "new-year-eve": { hp: 0.8, atk: 0.75 },
  "quarter-close": { hp: 0.8, atk: 0.75 },
  // 기록 없음
  "legacy-forest": { hp: 0.8, atk: 0.75 },
  // 쓰러짐 15~29% (방학 숙제 사막 · 회식 3차)
  "homework-desert": { hp: 0.75, atk: 0.7 },
  "burnout-abyss": { hp: 0.75, atk: 0.7 },
  // 쓰러짐 79~81% (시험 전날 도서관 · 장바구니 정글 · 결재 늪 · 구조조정 발표 날)
  library: { hp: 0.65, atk: 0.6 },
  "cart-jungle": { hp: 0.65, atk: 0.6 },
  "deadline-swamp": { hp: 0.65, atk: 0.6 },
  "layoff-day": { hp: 0.65, atk: 0.6 },
};
export const HUNT_BOSS_HP = 0.8;
/** 보통 사냥터 zone의 id 몬스터 배율 (너프 표에 없는 곳은 그대로). 게임 출현과 서버 피해 검사가 같이 쓴다 */
export function huntScale(zone: { id: string; boss: MonsterId }, id: MonsterId): MonsterScale {
  const n = HUNT_NERF[zone.id] ?? { hp: 1, atk: 1 };
  return { hp: n.hp * (id === zone.boss ? HUNT_BOSS_HP : 1), atk: n.atk, def: 1 };
}

/**
 * 난이도를 반영한 몬스터 능력치. power: 사냥터 배율 (40번, 같은 난이도에서 뒤에 열리는 곳일수록 조금 세다 — ZoneDef.power).
 * scale: 야근 빌딩 층 배율 (없으면 그대로)
 */
export function monsterStats(id: MonsterId, d: Difficulty, power = 1, scale?: MonsterScale): MonsterStats {
  const m = MONSTERS[id];
  const D = DIFFS[d];
  const lv = D.monsterLevel;
  const k = scale ?? { hp: 1, atk: 1, def: 1 };
  return {
    maxHp: Math.round(m.hp * D.hpMul * MONSTER_TIER.hp * power * k.hp),
    atk: Math.round(m.atk * D.atkMul * MONSTER_TIER.atk * power * k.atk),
    def: Math.round(m.def * D.defMul * k.def),
    hit: 10 + lv * 2,
    flee: 6 + lv * 2 + Math.round(k.flee ?? 0),
    speed: m.speed * (d === "hell" ? 1.2 : d === "hard" ? 1.1 : 1) * (k.speed ?? 1),
    exp: Math.max(1, Math.round(m.exp * D.expMul * MONSTER_TIER.exp * power)),
  };
}

/**
 * EXP·주간 레이스 기준 레벨: 사냥터면 그 사냥터가 열리는 레벨(ZoneDef.unlockLevel), 미니게임(사냥터 없음)이면 난이도 권장 레벨.
 * 11/15: 지옥에도 40~50대 사냥터가 생겨서 난이도가 아니라 사냥터를 기준으로 본다
 */
export function refLevel(d: Difficulty, zone?: { unlockLevel: number } | null): number {
  return zone ? zone.unlockLevel : DIFFS[d].recLevel;
}

/**
 * 기준 레벨(refLevel)보다 너무 높은 레벨로 쉬운 곳을 돌면 EXP가 준다: +10 넘으면 10%, +20 넘으면 2%.
 * 11/15: 지옥 예외(+10 넘어도 절반)는 없앴다 — 41~50은 새 지옥 사냥터(Lv.42·48)로 간다
 */
export function levelPenalty(level: number, d: Difficulty, zone?: { unlockLevel: number } | null): number {
  const over = level - refLevel(d, zone);
  return over > 20 ? 0.02 : over > 10 ? 0.1 : 1;
}

/** 이 판이 주간 레이스(그 주 처치·최단)에 들어가는지: 기준 레벨(사냥터가 열리는 레벨) +10 이하 */
export function countsForRace(level: number, d: Difficulty, zone?: { unlockLevel: number } | null): boolean {
  return level - refLevel(d, zone) <= 10;
}

/**
 * 11/19 사냥터 포인트를 막는 이유 (사냥이 쉬워져서 — 사용자): 초월 레벨 HUNT_POINT_T_STOP(★64, 12/6 전 ★58)부터는 일반 사냥터 전부 (포인트는 야근 빌딩에서),
 * 그 전에는 적정 레벨(그 사냥터가 열리는 레벨 +10)을 넘은 사냥터. 받을 수 있으면 null
 */
// 12/6 초월 곡선이 바뀌어(옛 ★58 ≈ 새 ★64) ★58 → ★64 (같은 사람이 같은 대접)
export const HUNT_POINT_T_STOP = 14;
export function huntPointBlock(level: number, tLevel: number, d: Difficulty, zone?: { unlockLevel: number } | null): "star" | "level" | null {
  if (tLevel >= HUNT_POINT_T_STOP) return "star";
  return countsForRace(level, d, zone) ? null : "level";
}

// ── 공용 ──

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** 시드 고정 난수 (mulberry32). 서버 검증과 게임이 같은 순서로 뽑는다 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 11/15 사냥 중 초당 SP 회복 (예전 1 + 최대 SP 1%). 스킬 한 줄을 다 돌리려면 초당 SP가 10 넘게 들어 SP에 자주 막혔다 —
 * 조금만 올린다 (몬스터가 몰려 있으면 광역 스킬이 여러 마리를 쳐서, 판 안 측정으로는 예전에도 스킬 몫이 40~65%였다)
 */
export const HUNT_SP_REGEN = { base: 1.5, pct: 0.015 } as const;
export const huntSpRegen = (maxSp: number) => HUNT_SP_REGEN.base + maxSp * HUNT_SP_REGEN.pct;
