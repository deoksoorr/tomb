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
 * ch = 그리는 모형 쪽 (1 원래 · −1 거울 — 없으면 vf). 옆모습에 있을 때만 vf로 맞추고, 돌기 동안은 그대로 둔다 (yachtSeenView)
 */
export type YachtTurnState = { step: number; vf: 1 | -1; turnAt: number; flipAt: number; fast: boolean; ch?: 1 | -1 };

/**
 * 12/11 운영자 「360도 돌리면 분홍 천막이 왼쪽 오른쪽 왔다갔다」·「좌→위→우 / 좌→아래→우 … 흐름대로 안 가고 좌우 반전」:
 * 서쪽 옆모습은 동쪽 옆모습의 거울(갑판 사람·가구 자리도 거울 — 옛 규칙 그대로)이라, 예전처럼 앞·뒷모습에서 vf를 뒤집으면 그 장에서 그림이 거울로 바뀌어
 * 비대칭 구조물(천막·선실·키·의자)이 화면 좌우로 통째로 튀었다. 이제 돌기 동안은 출발한 옆모습 쪽 모형(ch)을 그대로 실제로 돌린다
 * (원래 모형이 서쪽으로 가면 앞·뒷모습 너머 p·q 장 — 반대 옆 쪽 그림). 거울 ↔ 원래는 반대 옆모습에 닿는 그 장에서만 바뀐다
 * (옆모습끼리는 천막이 갑판 먼 쪽 ↔ 가까운 쪽으로 옮겨 보일 뿐 좌우로 뒤집히지 않는다).
 * 돌려주는 것: f = 그림 뒤집힘(−1 거울 — 갑판 자리·가구도 이것으로) · ph = 돌린 각(도, −180 초과 ~ 180 이하 — protocol yachtDockAt·yachtViewToWorld에 그대로)
 */
export function yachtSeenView(s: Pick<YachtTurnState, "step" | "vf" | "ch">): { f: 1 | -1; ph: number } {
  const ch = s.ch ?? s.vf;
  const a = s.step * YACHT_TURN_STEP_DEG;
  if (ch === s.vf) return { f: ch, ph: a };
  // 거울 쪽이 반대 방향을 보는 중 = 그 모형을 (180 − a)° 돌린 장
  const ph = 180 - a;
  return { f: ch, ph: ph > 180 ? ph - 360 : ph };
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
  const was0 = s.step === 0;
  const ch0 = s.ch ?? s.vf;
  tick(s, a);
  // 옆모습에 있었거나 닿으면(옆모습에서 바로 뒤집은 것 포함) 그리는 모형 쪽을 보이는 뱃머리에 맞추고, 돌기 동안은 그대로
  s.ch = was0 || s.step === 0 ? s.vf : ch0;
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
