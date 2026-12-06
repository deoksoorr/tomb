import type { CoralDir } from "@/lib/deep/coralRules";

/** 물살이 흘러가는 쪽 (CORAL_DIR_VEC 순서 — 0 동 · 1 남 · 2 서 · 3 북). 12/6 3차: 몬스터는 사방에서 나와서 「어디서 몰려와요」 대신 흐르는 쪽을 알린다 */
export const CORAL_TO = ["동쪽", "남쪽", "서쪽", "북쪽"] as const;

// 12/5 산호 미로 판 HUD (game/bridge의 deep:coral — 초당 약 8번, 오버레이 CoralPanel이 글자만 바꾼다)

export type CoralHud = {
  /** 판 남은 시간 ms (15분) */
  leftMs: number;
  /** 지킨 거점 수 0..3 */
  held: number;
  /** 지금 할 일: 거점으로 가기 · 지키기 · 가운데로 · 보스 · 끝 */
  phase: "go" | "hold" | "bossGo" | "boss" | "done";
  /** 지금 거점 0..2 (보스 때 -1) */
  point: number;
  /** 지킨 시간 (초 0..60) */
  prog: number;
  /** 원 밖에 있은 시간 ms (0 = 원 안) */
  outMs: number;
  /** 원 안에 몬스터만 있다 (2배로 줄어드는 중) */
  monOnly: boolean;
  /** 지금 물살 방향 · 다음 바뀜까지 ms · 3초 전 경고 중 · 다음 방향 */
  dir: CoralDir;
  nextMs: number;
  warn: boolean;
  next: CoralDir;
  /** 물살 바뀐 횟수 */
  shifts: number;
  kills: number;
  /** 할 일 한 줄 */
  goal: string;
  /** 작은 지도용 내 자리 (0..1) */
  me: [number, number];
  /** 무너진 통로 (없으면 -1) */
  collapsed: number;
  /** 먹물 남은 ms */
  inkMs: number;
};
