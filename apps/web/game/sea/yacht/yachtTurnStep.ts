import { YACHT_TURN_STEP_DEG, YACHT_TURN_STEP_MS } from "@tomb/protocol";

// 12/10 요트 보이는 장 돌리기 (운영자 「배 타고 오른쪽·왼쪽 돌 때 너무 뚝뚝 끊긴다」):
//  - 위·아래(앞·뒷모습) ↔ 옆: 한 장 YACHT_TURN_STEP_MS (3장 0.4초) — 예전 그대로
//  - 좌 ↔ 우: 옆모습을 통째로 뒤집지 않고 옆 → 앞(또는 뒤)모습 → 반대 옆으로 돌기 그림 8장을 YACHT_FLIP_STEP_MS씩 (0.45초).
//    좌우 뒤집기는 앞·뒷모습 장에서 (배 길이가 화면 안쪽으로 누운 장이라 덜 튄다). 지나갈 쪽은 이미 기운 쪽 → 가려는 위·아래 → 배가 움직이는 위·아래 → 앞모습.
//    운전 방향이 막 바뀐 것은 YACHT_FLIP_DELAY_MS 기다린다 (방향키를 잠깐 눌렀다 떼서 다시 돌아오면 돌지 않는다)
//  - 출항·귀항 물길·정박(운전이 아닐 때) · 그림이 아직 없을 때 · 움직임 줄이기는 바로

export const YACHT_FLIP_STEP_MS = 56;
export const YACHT_FLIP_DELAY_MS = 90;

/**
 * 배마다 보이는 장 상태: step −4 뒷모습 … 0 옆 … 4 앞모습 · vf 보이는 뱃머리(1 동 · −1 서) · turnAt 다음 장 시각 · flipAt 운전 방향이 바뀐 때(0 = 같음) · fast 좌우 돌기 중
 */
export type YachtTurnState = { step: number; vf: 1 | -1; turnAt: number; flipAt: number; fast: boolean };

/**
 * 보이는 장: f = 보이는 뱃머리 쪽(vf — 1 동 · −1 서) · ph = 돌린 각 (step × 22.5°).
 * 12/12 운영자 「요트 모양 바뀐 거 하나도 없잖아」: 서쪽(f −1)은 이제 거울이 아니라 배를 실제로 180° 돌린 자리라 (protocol yachtViewToWorld · 서쪽 옆모습 그림 yachtArt west)
 * (−1, a)는 원래 모형을 (180 − a)°로 본 것과 같다 — 돌기 동안 모형을 바꿀 일이 없어 12/11의 ch(그리는 모형 쪽)는 쓰지 않는다.
 * 실제로 보는 각 A = f 1 ? ph : 180 − ph (0 동쪽 옆 · 90 앞모습 · 180 서쪽 옆 · 270 뒷모습)
 */
export function yachtSeenView(s: Pick<YachtTurnState, "step" | "vf">): { f: 1 | -1; ph: number } {
  return { f: s.vf, ph: s.step * YACHT_TURN_STEP_DEG };
}

/** 실제로 보는 각 (도, 0 이상 360 미만) — f·ph (yachtSeenView)에서 */
export function yachtSeenAngle(f: 1 | -1, ph: number): number {
  const a = f === 1 ? ph : 180 - ph;
  return ((a % 360) + 360) % 360;
}

export type YachtTurnInput = {
  /** 가야 할 장 (운전 방향 pose.o × 4, 옆이면 0) */
  target: number;
  /** 운전 방향 (pose.f) */
  tf: 1 | -1;
  /** 운전 중 (연안·먼바다 항해·귀항 자동 항해) — 아니면 좌우는 바로 */
  free: boolean;
  /** 앞·뒤·돌기 그림이 왔는지 */
  ready: boolean;
  reduced: boolean;
  /** 이번 프레임 배가 움직인 위·아래 (월드 px — 지나갈 쪽 고르기) */
  vy: number;
  now: number;
};

/** 한 프레임 (상태를 바꾼다) */
export function yachtTurnTick(s: YachtTurnState, a: YachtTurnInput): void {
  tick(s, a);
}

function tick(s: YachtTurnState, a: YachtTurnInput): void {
  const target = a.ready ? a.target : 0;
  const tf = a.tf;
  if (tf !== s.vf && s.flipAt === 0) s.flipAt = a.now;
  if (tf === s.vf) s.flipAt = 0;
  if (tf !== s.vf && (!a.free || !a.ready || a.reduced)) {
    s.vf = tf;
    s.flipAt = 0;
  }
  if (s.step === target && s.vf === tf) {
    s.fast = false;
    return;
  }
  if (a.reduced) {
    s.step = target;
    return;
  }
  if (a.now < s.turnAt) return;
  if (s.vf !== tf) {
    if (s.step === 0 && a.now - s.flipAt < YACHT_FLIP_DELAY_MS) return;
    s.fast = true;
    if (Math.abs(s.step) >= 4) {
      s.vf = tf;
      s.flipAt = 0;
      if (s.step !== target) s.step += target > s.step ? 1 : -1;
    } else {
      // 12/11 언제나 짧은 쪽으로: 보이는 각(한 장 22.5°, 16장 한 바퀴)에서 가려는 각까지 가까운 쪽. 딱 반대(180°)일 때만 예전 규칙
      // (기운 쪽 → 가려는 위·아래 → 움직이는 위·아래 → 앞모습). 예전엔 늘 기운 쪽 극으로 가서, 반대쪽 극(앞 ↔ 뒤)으로 갈 때 먼 길(247.5°)로 돌았다
      const cur = s.vf === 1 ? s.step : 8 - s.step;
      const want = tf === 1 ? target : 8 - target;
      const d = ((((want - cur) % 16) + 24) % 16) - 8;
      const via = d !== -8 ? s.vf * Math.sign(d) : s.step !== 0 ? Math.sign(s.step) : target !== 0 ? Math.sign(target) : Math.abs(a.vy) > 0.02 ? Math.sign(a.vy) : 1;
      s.step += via;
    }
  } else s.step += target > s.step ? 1 : -1;
  s.turnAt = a.now + (s.fast ? YACHT_FLIP_STEP_MS : YACHT_TURN_STEP_MS);
}
