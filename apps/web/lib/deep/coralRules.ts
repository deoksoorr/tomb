import { seeded } from "../rpg/formulas";
import { floorTExp } from "../rpg/tower";
import type { DcMonsterId } from "./coralMonsters";
import { DEEP_FINISH_SLACK_MS, DEEP_TICKET_MS, type DeepVerdict, type ShipResult } from "./rules";

// 12/5 달물결 심해 「산호 미로」 규칙 (Phaser·서버 없음: 판(game/deep/coral)·서버 검증(lib/deep/coral)·테스트가 같은 표를 쓴다).
// 기준: ~/Desktop/목요일작업/심해구현/기획서.md 「2. 산호 미로」. 숫자는 기획서 처음 값 그대로.
//  - 거점 3곳(A → B → C)을 차례로 점령: 원 안에 있으면 초당 +1초, 30초 채우면 점령 (12/6 60초 → 30초).
//    원 밖 3초까지는 멈춤, 3초가 넘으면 초당 −2초, 원 안에 몬스터만 있으면 2배(−4초). 바로 초기화는 없다.
//  - 20초마다 물살 방향이 바뀐다 (3초 전 경고). 물살을 타면 이동 +15%, 거스르면 −15%(12/6 운영자 「속도가 왔다갔다」 — 예전 ±40%), 탄도 물살에 휜다. 몬스터는 내 둘레 사방에서 나온다 (12/6 3차 운영자 — 예전엔 물살 위쪽에서만).
//  - 거점 C 다음 가운데 광장에서 마지막 보스 「해류의 주인 대왕문어」.
//  - 보상: 진주 판당 12~18 (지킨 거점마다 4~6), 포인트 거점마다 40P + 대왕문어 40P (다 깨면 160P), 초월 경험치는 야근 빌딩 분당 기준.

export const CORAL_RUN_SEC = 15 * 60;
export const CORAL_POINTS = 3;
export const CORAL_POINT_NAMES = ["A", "B", "C"] as const;
/** 점령에 채울 시간 (초) */
export const CORAL_HOLD_SEC = 30; // 12/6 운영자 「60초 너무 길다」 → 30초
/** 원 밖에서 멈춰 있는 시간 (초) — 넘으면 줄기 시작 */
export const CORAL_GRACE_SEC = 3;
/** 원 밖 3초가 넘으면 초당 이만큼 줄어든다 (초) */
export const CORAL_DECAY_PER_SEC = 2;
/** 원 안에 몬스터만 있으면 줄어드는 배수 */
export const CORAL_MON_ONLY_MUL = 2;
/** 물살 방향이 바뀌는 간격 · 미리 알리는 시간 (초) */
export const CORAL_CURRENT_SEC = 20;
export const CORAL_CURRENT_WARN_SEC = 3;
/**
 * 물살을 타면 이동 +15%, 거스르면 −15% (옆으로 가면 0 — 방향에 따라 이어진다).
 * 12/6 운영자 「이동속도가 왔다갔다·갑자기 빨라짐·평균이 너무 느리다」: 예전 ±40%에 걷는 동안에도 밀림(14px/s)이 더해져 ★67(81px/s)이 35~127px/s로 튀었다
 *  → ±15%로 줄이고, 밀림은 가만히 있을 때만 (걸으면 81px/s 기준 69~93px/s)
 */
export const CORAL_RIDE = 0.15;
/** 물살 타기·거스르기 % (안내 글) */
export const CORAL_RIDE_PCT = Math.round(CORAL_RIDE * 100);
/** 가만히 있을 때 물살에 밀리는 힘 (px/s) — 잠수 장비 3부위 「밀리는 힘 −50%」가 곱하는 값 (타기·거스르기 %에도 같이 곱한다) */
export const CORAL_DRIFT = 14;
/** 탄이 물살에 휘는 힘 (px/s) */
export const CORAL_SHOT_BEND = 70;
/**
 * 거점 A·B·C·대왕문어를 야근 빌딩으로 치면. 기획서 처음 값은 100→130층이었지만, 12/6 실제 판(★58 과장급 +10, 무적 없이)에서
 * 120층 거점 C에서 쓰러져 대왕문어까지 못 갔다 (100층 공격력 130 → 120층 1,813 · 130층 6,497로 가파르다) → 100→112층으로 낮췄다
 */
export const CORAL_EQ_FLOOR = [100, 105, 110, 112] as const;

/** 물살 방향 (0 동쪽으로 · 1 남쪽으로 · 2 서쪽으로 · 3 북쪽으로 흐름) */
export type CoralDir = 0 | 1 | 2 | 3;
export const CORAL_DIR_VEC: readonly { x: number; y: number }[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];
/** 물살이 흘러오는 쪽 = 물살 위쪽 (동쪽으로 흐르면 서쪽에서). 12/6 3차부터 몬스터는 사방에서 나와 게임 글에는 흘러가는 쪽(game/deep/coral/types CORAL_TO)을 쓴다 */
export const CORAL_FROM = ["서쪽", "북쪽", "동쪽", "남쪽"] as const;
export const CORAL_ARROW = ["→", "↓", "←", "↑"] as const;
/** n번째 물살 방향 (판 시드로 — 같은 방향이 두 번 잇따르지 않게) */
export function coralCurrent(seed: number, n: number): CoralDir {
  let d = (seed >>> 3) % 4;
  const r = seeded((seed ^ 0x43555252) >>> 0);
  for (let i = 0; i < n; i++) d = (d + 1 + Math.floor(r() * 3)) % 4;
  return d as CoralDir;
}

/**
 * 거점 지키기 한 걸음 (기획서 「거점 지키기」 그대로).
 *  prog: 채운 시간(초 0..60) · outMs: 원 밖에 있은 시간 · inside: 내가 원 안 · monInside: 원 안에 몬스터가 있다
 */
export function coralHoldStep(prog: number, outMs: number, dtMs: number, inside: boolean, monInside: boolean): { prog: number; outMs: number } {
  if (inside) return { prog: Math.min(CORAL_HOLD_SEC, prog + dtMs / 1000), outMs: 0 };
  const out = outMs + dtMs;
  const over = Math.min(dtMs, Math.max(0, out - CORAL_GRACE_SEC * 1000));
  const rate = CORAL_DECAY_PER_SEC * (monInside ? CORAL_MON_ONLY_MUL : 1);
  return { prog: Math.max(0, prog - (over / 1000) * rate), outMs: out };
}

// ── 몬스터 ──

/** 거점마다 섞이는 몬스터 (뒤로 갈수록 늘어난다) */
export const CORAL_POOLS: readonly (readonly DcMonsterId[])[] = [
  ["ds_coral_sprite", "ds_shark_intern", "ds_seahorse_audit", "ds_puffer_lead"],
  ["ds_coral_sprite", "ds_shark_intern", "ds_seahorse_audit", "ds_puffer_lead", "ds_moray_hr"],
  ["ds_coral_sprite", "ds_shark_intern", "ds_seahorse_audit", "ds_puffer_lead", "ds_moray_hr"],
];
export const CORAL_ELITE: DcMonsterId = "ds_puffer_lead";
export const CORAL_BOSS: DcMonsterId = "ds_octo_king";
/** 백상아리 인턴은 늘 떼로 (한 번에 이만큼) */
export const CORAL_SHARK_PACK = 4;
/** 방어 중 파도 간격 (ms) · 파도 수 (60초 방어에 넉넉히 — 밀려나 길어지면 계속 온다) · 길목 경비 */
export const CORAL_WAVE_GAP_MS = 8000;
export const CORAL_WAVES = 7;
export const CORAL_GUARD = 8;
/** 파도마다 마릿수 (거점마다) — 한 화면 15~30마리 */
export const CORAL_WAVE_N = [
  [8, 10],
  [9, 11],
  [10, 12],
] as const;

/** 12/6 운영자 확정(마지막 확인 추천안): 거점 C(마지막) 방어 파도 마릿수 −20% — ★58·★67 현실 캐릭터가 둘 다 C에서 쓰러졌다. 경비·정예·A·B·미로·대왕문어는 그대로 */
export const CORAL_C_WAVE_MUL = 0.8;
/**
 * 12/6 운영자 확정 「산호 미로 몬스터 수 −20%」: 거점 방어 파도 마릿수와 미로 곳곳에서 계속 나오는 무리 마릿수(game/deep/coral/CoralRun stepRoam)에 곱한다.
 * 나오는 간격·자리(내 둘레 사방)·움직임은 그대로. 길목 경비·정예·대왕문어와 그 부하(먹물 백상아리 떼)는 그대로. 거점 C는 위 −20%에 한 번 더 (0.8 × 0.8)
 */
export const CORAL_MOB_MUL = 0.8;
/** 미로 무리 마릿수 (n0 = 줄이기 전 2~4): 기대값이 n0 × 0.8이 되게 r(0~1)로 반올림 — 적어도 1 */
export const coralRoamN = (n0: number, r: number) => Math.max(1, Math.floor(n0 * CORAL_MOB_MUL + r));

export type CoralWave = { ids: DcMonsterId[]; elites: number };
/** 거점 i의 경비 + 파도들 (판 시드로 — 게임이 같은 계획으로 낸다) */
export function coralWaves(seed: number, i: number): { guard: DcMonsterId[]; waves: CoralWave[] } {
  const r = seeded((seed ^ Math.imul(i + 7, 0x9e3779b1)) >>> 0);
  const pool = CORAL_POOLS[i];
  const pick = () => pool[Math.floor(r() * pool.length)];
  const guard = Array.from({ length: CORAL_GUARD }, pick);
  const waves: CoralWave[] = [];
  for (let w = 0; w < CORAL_WAVES; w++) {
    const [lo, hi] = CORAL_WAVE_N[i];
    const n0 = lo + Math.floor(r() * (hi - lo + 1));
    const n = Math.round(n0 * CORAL_MOB_MUL * (i === 2 ? CORAL_C_WAVE_MUL : 1));
    const ids: DcMonsterId[] = [];
    while (ids.length < n) {
      const id = pick();
      if (id === "ds_shark_intern") for (let k = 0; k < CORAL_SHARK_PACK && ids.length < n + 2; k++) ids.push(id);
      else ids.push(id);
    }
    waves.push({ ids, elites: w === 2 || w === 5 ? 1 + (i >= 2 && w === 5 ? 1 : 0) : 0 });
  }
  return { guard, waves };
}

/**
 * 대왕문어 체력 (12/6 운영자: 「이론 최대 피해 × 40초」는 너무 크다 → 실제로 잰 피해 기준의 고정값).
 * 입장 ★58 현실 캐릭터(과장급 세트 +10, 무적 없이)가 실제 판에서 대왕문어에게 넣은 초당 피해 약 9,300(12/6 실측 — 이론 최대 64만의 1.4%)
 * × 약 105초 — 90~120초에 잡게.
 * 12/6 2차 검증: 100만 판 95·136초, 85만 판 76초 — 세 판 평균 초당 피해 약 9,700 기준 95만 ≈ 98초로 맞춘다.
 * 센 사람(★100 운영자)은 그만큼 빨리 잡는다. 서버 최소 시간 검사(체력 ÷ 최대 초당 피해 — coralBossMinMs)와 게임이 같은 값을 쓴다
 */
export const CORAL_BOSS_HP = 950_000;
export const coralBossHp = () => CORAL_BOSS_HP;
/** 분노 (부하 소환 + 내려찍기가 빨라진다) */
export const CORAL_RAGE_AT = 0.3;

// ── 판 끝 검증 ──

/** 대왕문어를 잡는 최소 시간: 체력 ÷ 최대 초당 피해(10% 여유), 최소 15초 */
export const CORAL_MIN_BOSS_MS = 15_000;
export const coralBossMinMs = (dm: number) => Math.max(CORAL_MIN_BOSS_MS, Math.ceil((coralBossHp() / Math.max(1, dm)) * 900));
/**
 * 한 판 처치 수 상한 (경비 + 파도 + 길어진 방어 + 보스 부하를 넉넉히).
 * 12/6 2차 검증: 무적 없이 정직하게 다 깬 판(★58, 7분 10초)이 871마리라 700에 걸려 422(보상 0)였다 —
 * 미로 곳곳 무리(2.6초마다 2~4)와 방어 파도(8초마다 8~14)가 쉬지 않고 나와 초당 약 2마리. 판 시간 비례(초당 5 + 60 — 생성 상한 약 초당 3.6)와 15분 상한으로
 */
export const CORAL_KILL_RATE = 5;
export const CORAL_KILL_CAP = 60 + CORAL_KILL_RATE * CORAL_RUN_SEC;
export const coralKillCap = (durationMs: number) => Math.min(CORAL_KILL_CAP, 60 + Math.ceil((CORAL_KILL_RATE * Math.max(0, durationMs)) / 1000));

/** 산호 미로 판 결과: floors = 지킨 거점 수(0..3), floorMs = 거점마다 점령한 시각. boss = 대왕문어 처치, bossMs = 처치 시각 */
export type CoralResult = ShipResult & { boss?: boolean; bossMs?: number };

/** 산호 미로 결과 검증 (판 시간·거점 30초·보스 최소 시간·처치 수). loose = 테스트 서버 슈퍼 계정 (보스 최소 시간만 뺀다) */
export function checkCoralFinish(r: CoralResult, a: { ageMs: number; dm: number; loose?: boolean }): DeepVerdict {
  if (!Number.isInteger(r.floors) || r.floors < 0 || r.floors > CORAL_POINTS) return { ok: false, why: `거점 수 ${r.floors}` };
  if (!Array.isArray(r.floorMs) || r.floorMs.length !== r.floors) return { ok: false, why: "거점 시각 수가 맞지 않음" };
  if (!Number.isFinite(r.durationMs) || r.durationMs < 0 || r.durationMs > CORAL_RUN_SEC * 1000 + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간 ${r.durationMs}` };
  if (a.ageMs < -DEEP_FINISH_SLACK_MS || a.ageMs > DEEP_TICKET_MS) return { ok: false, why: `티켓 나이 ${a.ageMs}` };
  if (r.durationMs > a.ageMs + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간이 실제보다 김 ${r.durationMs} > ${a.ageMs}` };
  // 거점마다 원 안에서 30초를 채워야 한다 (초당 +1초가 가장 빠르다) — 점령 시각 사이는 CORAL_HOLD_SEC보다 짧을 수 없다
  let prev = 0;
  for (let i = 0; i < r.floors; i++) {
    const t = r.floorMs[i];
    if (!Number.isFinite(t) || t < prev) return { ok: false, why: `거점 시각 순서 ${i}` };
    if (t - prev < CORAL_HOLD_SEC * 1000) return { ok: false, why: `거점 ${CORAL_POINT_NAMES[i]}를 너무 빨리 점령 ${t - prev}ms` };
    if (t > r.durationMs + 500) return { ok: false, why: `거점 시각이 판 시간보다 늦음 ${i}` };
    prev = t;
  }
  if (r.boss) {
    if (r.floors < CORAL_POINTS) return { ok: false, why: "거점을 다 지키기 전에 보스 처치" };
    const t = r.bossMs ?? NaN;
    if (!Number.isFinite(t) || t > r.durationMs + 500) return { ok: false, why: `보스 시각 ${t}` };
    const min = a.loose ? 0 : coralBossMinMs(a.dm);
    if (t - prev < min) return { ok: false, why: `보스를 너무 빨리 잡음 ${t - prev}ms < ${min}ms` };
  }
  let kills = 0;
  for (const [id, n] of Object.entries(r.kills ?? {})) {
    if (!/^ds_/.test(id) || !Number.isInteger(n) || (n ?? 0) < 0) return { ok: false, why: `처치 기록 ${id}` };
    kills += n ?? 0;
  }
  if (kills > coralKillCap(r.durationMs)) return { ok: false, why: `처치 수 ${kills} > ${coralKillCap(r.durationMs)}` };
  return { ok: true };
}

// ── 보상 ──

/** 거점마다 진주 3~4개 (셋 다 지키면 9~12 — 12/6 강점 정리: 진주는 심해 잠수가 가장 많게, 예전 4~6). 쓰러지거나 끝나면 지킨 거점까지 */
export function coralPearls(seed: number, held: number): number {
  const r = seeded((seed ^ 0x434f5241) >>> 0);
  let n = 0;
  for (let i = 0; i < CORAL_POINTS; i++) {
    const k = 3 + Math.floor(r() * 2);
    if (i < held) n += k;
  }
  return n;
}
/**
 * 포인트: 12/6 운영자 확정 「심해 포인트도 야근 빌딩처럼 진행에 따라 (시간당 약 1,200P 수준)」 — 거점 하나 지킬 때마다 40P + 대왕문어 처치 40P (다 깨면 160P).
 * 쓰러지거나 시간이 끝나면 지킨 거점까지. 예전엔 판 전체 50P를 거점 셋으로 나눴다
 */
export const CORAL_POINT_PER = 40;
export const CORAL_BOSS_POINTS = 40;
export const coralPoints = (held: number, boss = false) => {
  const h = Math.max(0, Math.min(CORAL_POINTS, held));
  return h * CORAL_POINT_PER + (boss && h >= CORAL_POINTS ? CORAL_BOSS_POINTS : 0);
};
/**
 * 초월 경험치: 야근 빌딩과 같은 분당 기준 (1분에 한 층 꼴) — 거점 하나(가서 60초 넘게 지키기)는 그 세기 층 3개 몫,
 * 대왕문어도 130층 3개 몫. 보상 판을 다 쓴 판은 절반
 */
export const CORAL_STAGE_MIN = 3;
/**
 * 12/6 운영자 「산호 미로 다 깼을 때 경험치는 나머지 3개 평균의 1.4배로만」 — 유람선 다 깸 2,016 · 잠수 300m 2,424 · 결재권자 5분 2,880의
 * 평균 2,440 × 1.4 ≈ 3,416. 거점·보스 몫(5,298)에 같은 비율을 곱해 다 깨면 약 3,417
 */
export const CORAL_TEXP_MUL = 0.645;
export function coralTExp(held: number, boss: boolean, reward: boolean): number {
  let n = 0;
  for (let i = 0; i < Math.min(CORAL_POINTS, held); i++) n += floorTExp(CORAL_EQ_FLOOR[i]) * CORAL_STAGE_MIN;
  if (boss && held >= CORAL_POINTS) n += floorTExp(CORAL_EQ_FLOOR[3]) * CORAL_STAGE_MIN;
  n *= CORAL_TEXP_MUL;
  return Math.round(reward ? n : n / 2);
}


// ── 보스 패턴 · 기믹 안내 (판교 회장님 판처럼: 말풍선 대사 + 이름, 처음 볼 때 이름 + 피하는 법) ──

export type CoralPatId = "oc_ink" | "oc_sweep" | "oc_slam8" | "oc_rage";
export const CORAL_PATS: Record<CoralPatId, { n: string; name: string; line: string; how: string }> = {
  oc_ink: { n: "①", name: "먹물", line: "내 바다에서 눈 뜨고 다닐 생각 마라!", how: "화면이 가려지고 내 주변만 보여요. 그동안 몬스터가 몰려와요" },
  oc_sweep: { n: "②", name: "촉수 휩쓸기", line: "물살을 거스르는 놈은 쓸어 버린다!", how: "지금 물살 방향으로 쓸어요. 물살 화살표를 보고 빨간 띠 밖으로 비켜요" },
  oc_slam8: { n: "③", name: "촉수 8개 내려찍기", line: "여덟 개 다 받아 봐라!", how: "빨간 원이 차례로 떨어져요. 이미 찍은 자리로 피해요" },
  oc_rage: { n: "!", name: "분노", line: "감히 내 산호를…! 다들 나와라!", how: "부하를 부르고 촉수 내려찍기가 빨라져요" },
};
export type CoralTipId = "hold" | "current" | "whirl" | "collapse" | "poison";
export const CORAL_TIPS: Record<CoralTipId, { name: string; how: string }> = {
  hold: { name: "거점 지키기", how: "원 안에 있으면 초당 +1초, 30초면 점령. 원 밖 3초가 넘으면 줄어들어요" },
  current: { name: "물살 바뀜", how: `20초마다 바뀌어요(3초 전 경고). 물살을 타면 이동 +${CORAL_RIDE_PCT}%, 거스르면 −${CORAL_RIDE_PCT}%. 가만히 있으면 조금씩 밀려요` },
  whirl: { name: "소용돌이", how: "빨려 들어가면 엉뚱한 곳으로 튕겨요. 소용돌이 둘레를 돌아서 가요" },
  collapse: { name: "무너지는 산호 통로", how: "금이 간 통로는 곧 무너져 길이 막혀요. 다른 길로 돌아가요" },
  poison: { name: "독 가시복어 장판", how: "가시복어 팀장을 잡으면 독 장판이 남아요. 밟지 마요" },
};
