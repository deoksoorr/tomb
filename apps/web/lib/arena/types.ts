// 12/3 눈싸움 배틀존 — 웹 API 응답 모양 (화면·서버 공용). 규칙 값은 @tomb/protocol arena.ts
// 경기 판정은 실시간 서버, 포인트·기록·랭킹·칭호는 웹 (lib/arena/service.ts · store.ts)

/** GET /api/arena/me — 내 눈싸움 기록·오늘 남은 보상·포인트 걸기 가능 여부 */
export type ArenaMeResponse = {
  /** 누적 승·패·무 (모든 방식) */
  wins: number;
  losses: number;
  draws: number;
  today: {
    /** 오늘(KST) 끝낸 경기 수 */
    played: number;
    /** 오늘 보상 받은 경기 수 · 남은 수 (ARENA_REWARD_DAILY) */
    rewarded: number;
    left: number;
  };
  stake: {
    /** 지금 포인트 걸기를 할 수 있는 계정인가 (가입 3일+) */
    ok: boolean;
    why?: "age";
    /** 가입 3일이 차는 시각 (ms, ok가 false일 때) */
    okAt?: number;
    /** 오늘 건 합 · 하루 상한 */
    usedToday: number;
    cap: number;
  };
  /** 지금 내 포인트 (걸기 금액 고를 때) */
  points: number;
  week: {
    /** 이번 주 승 수 · 순위 (없으면 null) */
    wins: number;
    rank: number | null;
  };
  /** 다음 승수 칭호 (다 땄으면 null) */
  nextTitle: { wins: number; id: string; name: string } | null;
  /** 12/3 web 추가: 칭호에 세는 승 (같은 상대와 하루 5판 안의 승만 — nextTitle.wins와 비교) */
  titleWins?: number;
};

export type ArenaRankRow = { rank: number; name: string; wins: number; losses: number };
/** GET /api/arena/rank — 이번 주 승 수 랭킹 (KST 월요일 0시 ~) + 지난주 1~3위 */
export type ArenaRankResponse = {
  /** 주 id (예 "2026-W49") */
  week: string;
  top: ArenaRankRow[];
  me: { rank: number | null; wins: number } | null;
  last: ArenaRankRow[];
  /** 주간 1~3위 보상 (칭호 이름·포인트) */
  prizes: { rank: number; title: string; points: number }[];
};

/** 관리자: 같은 두 사람이 자주 포인트 걸기를 한 기록 (GET /api/admin/arena) */
export type ArenaAdminPair = {
  a: { id: string; name: string };
  b: { id: string; name: string };
  /** 최근 7일 포인트 걸기 경기 수 · 건 합 · a가 이긴 수 */
  matches: number;
  staked: number;
  aWins: number;
  last: number;
};
export type ArenaAdminResponse = {
  pairs: ArenaAdminPair[];
  recent: { id: string; mode: string; stake: number; at: number; red: string[]; blue: string[]; win: number; why: string }[];
};
