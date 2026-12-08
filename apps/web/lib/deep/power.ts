import { defFactor, derive, MAX_LEVEL } from "../rpg/formulas";
import { maxDealPerSec } from "../rpg/dealCap";
import type { CharacterState } from "../rpg/types";

// 12/6 운영자 「몬스터의 공격력과 방어력은 해당 맵에 들어간 유저의 스텟에 맞춰서 변동」 → 「절반만」 맞춘다 (달물결 심해 네 곳).
//  - 내 세기 P = 기준 캐릭터 대비 (공격 × 버티기)의 기하 평균 — 공격 = 최대 초당 피해(lib/rpg/dealCap maxDealPerSec, 음식 버프 빼고 · 12/8 단 칭호 공격력은 넣고),
//    버티기 = 실효 HP(최대 HP ÷ 방어 피해 배율 defFactor). 판 시작 때 서버가 저장된 캐릭터로 잰다 (화면 말은 안 믿는다)
//  - 몬스터 배율 = 1 + (P − 1) × 0.5, 0.6~3.0. 서버가 티켓에 싣고(mm) 게임은 그 값으로 몬스터를 만든다
//  - 몬스터 공격력 × 배율, 방어력 × 배율, 체력은 「방어력 × 배율」로 생기는 맷집 차이를 메워 맷집(체력 ÷ 방어 피해 배율)이 정확히 배율만큼 (deepHpK)
//    — 방어는 100/(100+2·방어)라 같은 배율이라도 방어 18짜리(유람선)는 12%, 381짜리(결재권자)는 31%만 달라진다. 체력으로 맞춰 어디서나 같은 「절반」
//  - 레이스 기준은 그대로: 결재권자 보스 체력 5,000만·방어는 고정(피해량 비교가 공평), 결재권자 쪽은 맞는 피해만 절반 맞춤 (deepTrenchHitK)
//  - 기준 캐릭터 = 처음 초월한 ★51 「현실 캐릭터」 (도우미 /api/dev/deep kit+real: 레벨 50 · 초월 1 · 능력치 지능 60%/체력 25%/덱스 15% ·
//    불씨 스킬 · 회의 세트 과장급 +10 옵션 범위 아래쪽) — 유람선 층 보스 체력(lib/deep/rules SHIP_BOSS_HP)을 맞춘 그 캐릭터. power.test가 이 숫자를 다시 잰다

/** 기준 캐릭터 최대 초당 피해 (maxDealPerSec) */
export const DEEP_POW_BASE_DM = 634_884;
/** 기준 캐릭터 실효 HP (최대 HP ÷ defFactor(방어)) */
export const DEEP_POW_BASE_EHP = 28_217;
/** 「절반만」 */
export const DEEP_POW_FOLLOW = 0.5;
export const DEEP_MM_MIN = 0.6;
export const DEEP_MM_MAX = 3;

/** 실효 HP: 방어가 깎아 주는 몫을 체력으로 친 값 */
export const effHp = (maxHp: number, def: number) => maxHp / defFactor(def);

export type DeepPower = { /** 최대 초당 피해 */ dm: number; /** 실효 HP */ ehp: number; /** 공격 비 */ d: number; /** 버티기 비 */ e: number; /** 내 세기 (기준 1) */ p: number; /** 몬스터 배율 */ mm: number };

/** 세기 → 몬스터 배율 (소수 둘째 자리) */
export function deepMonMul(p: number): number {
  if (!Number.isFinite(p) || p <= 0) return DEEP_MM_MIN;
  const v = 1 + (p - 1) * DEEP_POW_FOLLOW;
  return Math.round(Math.min(DEEP_MM_MAX, Math.max(DEEP_MM_MIN, v)) * 100) / 100;
}

/**
 * 저장된 캐릭터의 세기 (판 시작 — lib/deep/service startDeep). lv: 테스트 서버 슈퍼 계정은 레벨 50으로.
 * titleAtk: 12/8 단 칭호(소각)의 공격력 비율 + — 칭호도 캐릭터 세기의 일부라 공격에 넣는다 (음식 버프는 그대로 뺀다)
 */
export function deepPower(c: Pick<CharacterState, "level" | "stats" | "equip" | "skills" | "tSkills" | "dp">, lv = c.level, titleAtk = 0): DeepPower {
  const dm = maxDealPerSec(lv, c.stats, c.equip, c.skills, c.tSkills, c.dp?.eg) * (1 + Math.max(0, titleAtk));
  const dv = derive(Math.min(lv, MAX_LEVEL), c.stats, c.equip, c.dp?.eg);
  const ehp = effHp(dv.maxHp, dv.def);
  const d = dm / DEEP_POW_BASE_DM;
  const e = ehp / DEEP_POW_BASE_EHP;
  const p = Math.sqrt(Math.max(0, d) * Math.max(0, e));
  return { dm, ehp: Math.round(ehp), d: r3(d), e: r3(e), p: r3(p), mm: deepMonMul(p) };
}

/** 티켓 mm 형식 검사 (없으면 1 — 옛 티켓) */
export const isDeepMm = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= DEEP_MM_MIN && v <= DEEP_MM_MAX;
export const mmOf = (v: unknown): number => (isDeepMm(v) ? v : 1);

/**
 * 방어력 × mm일 때 맷집(체력 ÷ defFactor)이 꼭 mm배가 되게 하는 체력 배율 = mm × (100 + 2·방어) / (100 + 2·방어·mm).
 * mm ≥ 1이면 1 ~ mm, mm ≤ 1이면 mm ~ 1 사이 (그래서 서버 최소 시간 검사는 체력 배율 하한 min(1, mm)만 쓴다 — deepCheckDm)
 */
export function deepHpK(def: number, mm: number): number {
  const d = Math.max(0, def);
  return (mm * (100 + 2 * d)) / (100 + 2 * d * mm);
}

/** 몬스터 능력치에 배율 (공격력·방어력 × mm, 체력 × deepHpK). mm = 1이면 그대로 */
export function deepScaleMon<T extends { maxHp: number; atk: number; def: number }>(st: T, mm: number): T {
  if (mm === 1) return st;
  return { ...st, atk: Math.max(1, Math.round(st.atk * mm)), def: Math.round(st.def * mm), maxHp: Math.max(1, Math.round(st.maxHp * deepHpK(st.def, mm))) };
}

/** 체력을 따로 덮는 보스(유람선 층 보스·산호 대왕문어·잠수 수문장)의 체력 — 원래 방어 def0로 */
export const deepBossHp = (hp: number, def0: number, mm: number) => (mm === 1 ? hp : Math.max(1, Math.round(hp * deepHpK(def0, mm))));

/**
 * 판 끝 최소 시간 검사에 쓰는 초당 피해: 몬스터 체력이 min(1, mm)배까지 줄 수 있으니 그만큼 dm을 키운다 (늘 너그러운 쪽 — 검사는 하한).
 * 유람선(층 보스) · 산호 미로(대왕문어) · 심해 잠수(수문장). 결재권자는 보스 체력·방어 고정이라 그대로
 */
export const deepCheckDm = (dm: number, mm: number) => dm / Math.min(1, mmOf(mm));

/**
 * 결재권자 패턴 피해 배율: 지금은 「내 최대 HP의 몇 %」라 버티기가 아무리 늘어도 똑같이 아프다(100% 맞춤) →
 * 기준 캐릭터에 맞는 피해 × mm (절반 맞춤) = 내 최대 HP 비율로 mm ÷ (내 실효 HP ÷ 기준 실효 HP). 0.4~2배로 묶는다 (한 방에 쓰러지거나 간지러워지지 않게)
 */
export const DEEP_TRENCH_HIT_MIN = 0.4;
export const DEEP_TRENCH_HIT_MAX = 2;
export function deepTrenchHitK(mm: number, maxHp: number, def: number): number {
  // 배율 1(기준 세기 · 옛 티켓 · 개발 서버 전/후 비교)은 예전 그대로
  if (mm === 1) return 1;
  const e = effHp(maxHp, def) / DEEP_POW_BASE_EHP;
  if (!(e > 0)) return 1;
  return Math.min(DEEP_TRENCH_HIT_MAX, Math.max(DEEP_TRENCH_HIT_MIN, mm / e));
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
