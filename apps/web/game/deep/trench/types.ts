// 12/5 해구의 결재권자 — 게임(TrenchRun) ↔ 오버레이(TrenchHud) 사이 모양 (game/bridge의 trench:* 이벤트)

/** 판 HUD (초당 약 8번 — 오버레이가 글자·막대만 바꾼다) */
export type TrenchHud = {
  /** 판 남은 시간 ms (5분) */
  leftMs: number;
  /** 이번 판 보스에게 넣은 피해 (넘친 피해 포함 — 점수는 체력에서 자른다) */
  damage: number;
  /** 초당 피해 (최근 3초 — 회장님 독대 계기판과 같은 셈) */
  dps: number;
  /** 판 시작부터 지난 ms (단계·필살기 남은 시간 — 개발 「시간 앞당김」 포함) */
  elapsedMs: number;
  hp: number;
  /** 남은 체력 비율 0..1 */
  left: number;
  /** 단계 0·1·2 (2 = 분노) */
  phase: number;
  /** 야근 모드 남은 ms (0 = 아님) */
  overtimeMs: number;
  /** 보스 화면 아래 끝 y · 내 캐릭터 머리 y (CSS px — 「처음 보는 기술」 상자를 그 사이에) */
  bossBottom: number;
  meTop: number;
  meBottom: number;
  /** 압박 면담 중 (수압 표시) */
  press: boolean;
  /** 잠깐 회의 중 끌려가는 중 (이동 −50%) */
  pulled: boolean;
};

export type TrenchUi =
  /** 처음 보는 기술 (이름 + 피하는 법) */
  | { kind: "caption"; name: string; how: string }
  /** 단계 카드 (판교 회장님 판 모양) */
  | { kind: "phase"; n: number; name: string; sub: string; reduced: boolean }
  /** 피해 구간 상자 열림 (at = 구간 피해량 200만 등 · 상자 진주 5 · 포인트 20 — 연습 판은 0) */
  | { kind: "box"; at: number; pearls: number; points: number }
  /** 12/6 2분 30초 버틸 때마다 인장 (at = 버틴 초 150·300 — 상자 알림과 같은 금빛 띠) */
  | { kind: "hold"; at: number; seals: number }
  /** 판 시작 띠 (주간 보스 · 혼자 도전 · 패턴 8개) */
  | { kind: "intro" }
  /** 야근 연장 결재서를 못 부쉈다 (금빛 띠 — 야근 모드 · 보스 피해 ×1.5) */
  | { kind: "ot" }
  /** 판 끝 큰 글자 (시간 종료! · 처치!) */
  | { kind: "over"; text: string }
  /** 인사 발령 발령문 (안전한 부서 — null이면 걷기) */
  | { kind: "order"; dept: string | null };
