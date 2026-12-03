import { RUN_SPEED } from "./constants";
import type { Sid } from "./types";

// 12/3 눈싸움 배틀존 (마을 오리 연못 + 범퍼카장 서쪽 1/3 자리, 울타리 친 경기장 21×11칸).
// 실시간 서버(채널 DO)가 판정의 주인이다: 줄 서기·준비 확인·경기 진행·눈덩이 날기·맞음·HP·눈벽·라운드·끊김을 모두 서버가 정한다.
// 화면은 서버가 알려 준 것(arState·arBall·arHit…)을 그리기만 하고, 보낼 수 있는 것은 「던진 방향」「줄 서기」「준비」뿐이다 (12/4 퍼 담기 없앰 — 눈덩이 무제한).
// 포인트(참가 보상·포인트 걸기·랭킹·칭호)는 웹(Redis)이 한다: 실시간 서버가 경기 시작 직전 arenaStart, 끝나면 arenaResult를
// 서명해서(JOIN_SECRET, internal.ts) 웹 /api/internal/arena로 보낸다 (손님 화면은 결과를 보내지 않는다 — 가짜 결과·두 번 받기를 막는다).
// 경기마다 판 번호(id)와 방식(mode)을 남긴다 (나중에 운영자 상금 토너먼트가 같은 기록을 쓴다).
// 그림은 맵 판(concept)마다 바꿀 수 있게 arenaSkin으로 고른다 (겨울 = 눈싸움장, 겨울 끝나면 같은 자리를 물풍선장으로 — 아직 안 만듦).

// ── 방식·팀 ──
export type ArenaMode = "1v1" | "2v2";
export const ARENA_MODES: readonly ArenaMode[] = ["1v1", "2v2"];
export const isArenaMode = (v: unknown): v is ArenaMode => v === "1v1" || v === "2v2";
/** 팀 한쪽 인원 */
export const ARENA_TEAM_SIZE: Readonly<Record<ArenaMode, number>> = { "1v1": 1, "2v2": 2 };
/** 0 = 빨강(서쪽 진지), 1 = 파랑(동쪽 진지) */
export type ArenaTeam = 0 | 1;
export const ARENA_TEAM_NAMES: Readonly<Record<ArenaTeam, string>> = { 0: "빨강", 1: "파랑" };

// ── 자리 (마을 월드 좌표, px. 시안 스크립트 art.py·check.py와 같은 값) ──
export type ArenaBox = { x: number; y: number; w: number; h: number };
export type ArenaPt = { x: number; y: number };
/** 그림·구역 사각형 (눈 바닥 그림이 덮는 곳 — 예전 오리 연못 + 범퍼카장 서쪽 1/3) */
export const ARENA_YARD: ArenaBox = { x: 336, y: 784, w: 376, h: 224 };
/** 울타리 선 (바깥 둘레). 북쪽 가운데에 입구 틈(ARENA_GATE) */
export const ARENA_FENCE = { x0: 356, y0: 822, x1: 692, y1: 1000 } as const;
/** 북쪽 입구 틈 (울타리가 없는 x 구간) — 아치 「눈싸움장」 아래 */
export const ARENA_GATE = { x0: 510, x1: 538, y: 822 } as const;
/** 아치 받침 가운데 (그림 앵커: 아래 가운데) */
export const ARENA_ARCH: ArenaPt = { x: 524, y: 825 };
/** 줄 서기 게시판 (그림 앵커: 아래 가운데). 손님은 게시판 둘레(ARENA_BOARD_REACH 안)에서 E·눌러서 연다 */
export const ARENA_BOARD: ArenaPt = { x: 470, y: 814 };
/** 줄 서기를 받는 서버 위치 거리 (게시판 앵커에서) */
export const ARENA_BOARD_REACH = 72;
/** 선수가 설 수 있는 곳 (발 위치). 경기 중 서버는 선수 위치를 이 안으로 당긴다 */
export const ARENA_FIELD = { x0: 362, y0: 830, x1: 686, y1: 994 } as const;
/** 경기가 끝난 선수·경기 시작 때 안에 있던 구경꾼을 내보내는 자리 (아치 바깥, 사람 수만큼 옆으로 벌린다) */
export const ARENA_EXIT: ArenaPt = { x: 524, y: 806 };
/** 내보내는 자리 옆 간격 · 한 줄 사람 수 · 줄 사이 (북쪽 오솔길 쪽으로) */
const EXIT_GAP = 14;
const EXIT_ROW = 6;
const EXIT_ROW_GAP = 12;
/** 줄 수 (그 북쪽은 강 건너 오솔길 둑 — 넘으면 앞줄부터 다시 겹쳐 선다) */
const EXIT_ROWS = 4;
/**
 * 내보내는 자리 (n명 중 i번째 — 아치 바깥에 옆으로 벌린다). 12/4 한 줄에 EXIT_ROW명까지, 넘으면 북쪽으로 줄을 더 둔다
 * (13명 넘게 한 줄로 벌리면 양 끝이 구경 벤치·나무 충돌에 박혔다 — web arenaLayout.test가 모든 자리가 설 수 있는지 본다)
 */
export function arenaExitSpot(i: number, n: number): ArenaPt {
  const cap = EXIT_ROW * EXIT_ROWS;
  if (n > cap) {
    // 많으면 앞줄부터 다시 겹쳐 선다 (사람끼리는 겹쳐 서도 된다)
    n = cap;
    i %= cap;
  }
  const row = Math.floor(i / EXIT_ROW);
  const inRow = Math.min(EXIT_ROW, n - row * EXIT_ROW);
  const k = i - row * EXIT_ROW;
  return { x: Math.round(ARENA_EXIT.x + (k - (inRow - 1) / 2) * EXIT_GAP), y: ARENA_EXIT.y - row * EXIT_ROW_GAP };
}
/** 시작 자리 [팀][번호] — 진지(눈 둔덕) 뒤 */
export const ARENA_SPAWNS: readonly (readonly ArenaPt[])[] = [
  [
    { x: 384, y: 900 },
    { x: 384, y: 926 },
  ],
  [
    { x: 664, y: 900 },
    { x: 664, y: 926 },
  ],
];
/** 낮은 눈벽 6개 (발 상자 — 걷기 충돌. 눈덩이는 arenaWallBallBox로 막는다). 3번 맞으면 무너지고 30초 뒤 다시 선다 */
export const ARENA_WALLS: readonly ArenaBox[] = [
  { x: 438, y: 864, w: 28, h: 6 },
  { x: 438, y: 950, w: 28, h: 6 },
  { x: 582, y: 864, w: 28, h: 6 },
  { x: 582, y: 950, w: 28, h: 6 },
  { x: 510, y: 848, w: 28, h: 6 },
  { x: 510, y: 966, w: 28, h: 6 },
];
/** 진지 앞 굽은 눈 둔덕 2개 [빨강, 파랑] (발 상자). 무너지지 않는다 — 눈덩이를 늘 막는다 */
export const ARENA_RAMPARTS: readonly ArenaBox[] = [
  { x: 394, y: 892, w: 8, h: 42 },
  { x: 646, y: 892, w: 8, h: 42 },
];
/** 걷기만 막는 소품 (탄약 상자·깃발 받침) — 눈덩이는 지나간다 */
export const ARENA_PROPS_SOLID: readonly ArenaBox[] = [
  { x: 376, y: 940, w: 16, h: 5 },
  { x: 656, y: 940, w: 16, h: 5 },
  { x: 372, y: 909, w: 6, h: 4 },
  { x: 672, y: 909, w: 6, h: 4 },
];
/** 눈 더미 5개 (장식·걷기 충돌 — 12/4부터 퍼 담기는 없다). 발 상자는 가운데 둘레 18×5 */
export const ARENA_PILES: readonly ArenaPt[] = [
  { x: 414, y: 851 },
  { x: 414, y: 971 },
  { x: 634, y: 851 },
  { x: 634, y: 971 },
  { x: 524, y: 910 },
];
export const ARENA_PILE_FOOT = { w: 18, h: 5 } as const;
/** 눈벽·둔덕이 눈덩이를 막는 상자 (발 상자를 위로 6px·옆으로 1px 넓힌 것 — 그림 높이만큼) */
export function arenaWallBallBox(b: ArenaBox): ArenaBox {
  return { x: b.x - 1, y: b.y - 6, w: b.w + 2, h: b.h + 8 };
}
/** (x,y)가 경기장 울타리 안인가 (발 위치) */
export function inArenaFence(x: number, y: number): boolean {
  return x > ARENA_FENCE.x0 && x < ARENA_FENCE.x1 && y > ARENA_FENCE.y0 && y < ARENA_FENCE.y1;
}
/** 선수 발 위치를 경기장 안으로 */
export function clampToArenaField(x: number, y: number): ArenaPt {
  return { x: Math.max(ARENA_FIELD.x0, Math.min(ARENA_FIELD.x1, x)), y: Math.max(ARENA_FIELD.y0, Math.min(ARENA_FIELD.y1, y)) };
}

/** 눈 더미 발 상자 (가운데 둘레 18×5) */
export function arenaPileFoot(p: ArenaPt): ArenaBox {
  return { x: p.x - ARENA_PILE_FOOT.w / 2, y: p.y - 2, w: ARENA_PILE_FOOT.w, h: ARENA_PILE_FOOT.h };
}
/** 울타리 안 걷기를 막는 상자: 눈벽 6(무너져도 그대로 막는다) · 진지 둔덕 2 · 탄약 상자·깃발 받침 4 · 눈 더미 5 */
export const ARENA_BLOCK_BOXES: readonly ArenaBox[] = [...ARENA_WALLS, ...ARENA_RAMPARTS, ...ARENA_PROPS_SOLID, ...ARENA_PILES.map(arenaPileFoot)];
/** 사람 발 상자 (화면 Player 몸 8×5, 발 위치 = 아래 가운데) */
export const ARENA_FOOT_BOX = { w: 8, h: 5 } as const;
/** 한 번에 미는 가장 큰 걸음 (px) — 상자가 4px 이상이라 2px씩이면 프레임이 길어도(낮은 fps) 건너뛰지 못한다 */
const SWEEP_STEP = 2;

const overlaps = (x: number, y: number, w: number, h: number, b: ArenaBox): boolean => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y;

/**
 * w×h 상자(왼쪽 위 ax,ay)를 (bx,by)까지 옮기되 boxes를 뚫지 않게: x 먼저, 그다음 y를 2px 이하로 끊어 밀고,
 * 부딪히면 그 상자 가장자리에 붙여 멈춘다 (벽을 따라 미끄러진다). 처음부터 겹쳐 있던 상자는 무시한다 (빠져나갈 수 있게).
 */
export function sweepArenaBox(ax: number, ay: number, bx: number, by: number, w: number, h: number, boxes: readonly ArenaBox[], yFirst = false): ArenaPt {
  const live = boxes.filter((b) => !overlaps(ax, ay, w, h, b));
  let x = ax;
  let y = ay;
  const axis = (isX: boolean): void => {
    const from = isX ? x : y;
    const d = (isX ? bx : by) - from;
    if (d === 0) return;
    const n = Math.ceil(Math.abs(d) / SWEEP_STEP);
    for (let i = 1; i <= n; i++) {
      const v = from + (d * i) / n;
      const hit = live.find((b) => (isX ? overlaps(v, y, w, h, b) : overlaps(x, v, w, h, b)));
      if (hit) {
        const prev = from + (d * (i - 1)) / n;
        // 상자 가장자리에 붙인다 (뒤로 물러나지는 않게)
        const flush = isX ? (d > 0 ? hit.x - w : hit.x + hit.w) : d > 0 ? hit.y - h : hit.y + hit.h;
        const v2 = d > 0 ? Math.max(prev, flush) : Math.min(prev, flush);
        if (isX) x = v2;
        else y = v2;
        return;
      }
    }
    if (isX) x = from + d;
    else y = from + d;
  };
  if (yFirst) {
    axis(false);
    axis(true);
  } else {
    axis(true);
    axis(false);
  }
  return { x, y };
}

/** 선수 발 위치를 (ax,ay)→(bx,by)로 걷되 눈벽·진지·소품·더미를 뚫지 않게 (서버 권한 — x 먼저·y 먼저 중 목표에 더 가까운 쪽) */
export function arenaWalk(ax: number, ay: number, bx: number, by: number, boxes: readonly ArenaBox[] = ARENA_BLOCK_BOXES): ArenaPt {
  const { w, h } = ARENA_FOOT_BOX;
  const toFoot = (p: ArenaPt): ArenaPt => ({ x: p.x + w / 2, y: p.y + h });
  const a = toFoot(sweepArenaBox(ax - w / 2, ay - h, bx - w / 2, by - h, w, h, boxes));
  if (a.x === bx && a.y === by) return a;
  const b = toFoot(sweepArenaBox(ax - w / 2, ay - h, bx - w / 2, by - h, w, h, boxes, true));
  return Math.hypot(b.x - bx, b.y - by) < Math.hypot(a.x - bx, a.y - by) ? b : a;
}

// ── 규칙 ──
export const ARENA_HP = 100;
export const ARENA_HIT_DMG = 20;
/** 던지기 간격 (서버 판정. 화면도 같은 값으로 버튼을 막는다) */
export const ARENA_THROW_CD_MS = 800;
/** 서버가 받는 던지기 간격 (지터 여유) */
export const ARENA_THROW_SERVER_CD_MS = 700;
// (12/4 눈덩이는 무제한 — 퍼 담기·든 눈덩이 수는 없앴다. 눈 더미는 장식·충돌만)
/** 눈덩이 속도 (px/s, 땅 위 곧은 선) · 가장 먼 거리 */
export const ARENA_BALL_SPEED = 230;
export const ARENA_BALL_RANGE = 180;
/** 날 수 있는 가장 긴 시간 */
export const ARENA_BALL_MAX_MS = Math.round((ARENA_BALL_RANGE / ARENA_BALL_SPEED) * 1000);
/** 출발점: 던진 사람 발에서 던진 방향으로 이만큼 (자기 몸에 안 맞게) */
export const ARENA_BALL_START = 6;
/** 맞음 판정 반지름 (선수 발 위치에서 — 모두 같은 크기: 바베큐·탈것·꾸미기와 상관없다) */
export const ARENA_HIT_R = 10;
export const ARENA_WALL_HITS = 3;
export const ARENA_WALL_RESPAWN_MS = 30_000;
/** 3판 2선승 */
export const ARENA_ROUNDS_TO_WIN = 2;
/** 비긴 판(서든데스도 안 끝남)이 있으면 더 하는데, 그래도 이만큼 넘으면 무승부로 끝낸다 */
export const ARENA_MAX_ROUNDS = 5;
/** 한 판 (12/4 2분 → 1분) */
export const ARENA_ROUND_MS = 60_000;
/** 시간 끝 + HP 같음 → 한 방 서든데스 (먼저 맞히는 팀이 이긴다). 이 시간 안에 아무도 못 맞히면 그 판은 비김 (12/4 1분 → 30초) */
export const ARENA_SUDDEN_MS = 30_000;
/** 라운드 시작 전 3·2·1 */
export const ARENA_COUNTDOWN_MS = 3_000;
/** 라운드 결과를 보여 주는 쉬는 시간 */
export const ARENA_BREAK_MS = 4_000;
/** 끊김(재접속 유예)·실내·다른 맵으로 이만큼 넘게 없으면 그 판을 진다 */
export const ARENA_DC_LOSE_MS = 20_000;
/** 준비 확인 창 */
export const ARENA_READY_MS = 15_000;
/** 경기 중 선수 가장 빠른 걸음 = 마을 기본 달리기 (걷기·달리기 모두 마을 기본 속도 그대로 — 칭호·탈것·요리·먹거리 배율은 꺼진다) */
export const ARENA_SPEED = RUN_SPEED;
/** 서버 속도 검증 여유 */
export const ARENA_SPEED_TOLERANCE = 1.35;
/** 채널 하나 줄 서기 최대 */
export const ARENA_QUEUE_MAX = 16;

// ── 보상·포인트 걸기 (웹이 판정 — 값은 여기 한 곳) ──
/** 하루(KST) 보상 받는 경기 수 */
export const ARENA_REWARD_DAILY = 5;
export const ARENA_WIN_P = 30;
export const ARENA_LOSE_P = 10;
/** 같은 상대와 하루 보상 받는 경기 수 (2대2는 상대 팀 각 사람과 따로 센다 — 한 명이라도 넘으면 보상 없음) */
export const ARENA_SAME_OPP_DAILY = 5;
/** 포인트 걸기: 1대1만 */
export const ARENA_STAKE_MIN = 100;
export const ARENA_STAKE_MAX = 2_000;
export const ARENA_STAKE_STEP = 100;
/** 하루(KST) 건 포인트 합 상한 (한 사람) */
export const ARENA_STAKE_DAILY_CAP = 10_000;
/** 수수료 (소각) */
export const ARENA_STAKE_FEE = 0.1;
/** 가입한 지 이만큼(일) 넘은 계정만 걸 수 있다 */
export const ARENA_STAKE_MIN_AGE_DAYS = 3;
export const ARENA_STAKE_PRESETS: readonly number[] = [100, 300, 500, 1_000, 2_000];
export function isArenaStake(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= ARENA_STAKE_MIN && v <= ARENA_STAKE_MAX && v % ARENA_STAKE_STEP === 0;
}
/** 이긴 사람이 받는 것 (두 사람이 건 합의 90%) */
export function arenaStakePayout(stake: number): number {
  return Math.floor(stake * 2 * (1 - ARENA_STAKE_FEE));
}
/** 소각되는 것 */
export function arenaStakeBurn(stake: number): number {
  return stake * 2 - arenaStakePayout(stake);
}

// ── 그림 판 ──
/** 경기장 그림 갈래 (맵 판마다). 지금은 눈싸움장만 — 겨울이 끝나면 "balloon"(물풍선장)을 만들어 여기서 고른다 */
export type ArenaSkin = "snow";
export function arenaSkin(_concept: string): ArenaSkin {
  return "snow";
}

// ── 눈덩이 길 (서버·화면 같은 식) ──
/** 각도 a(도, 0 = 오른쪽, 90 = 아래 — 화면 y가 아래로)로 던진 공이 t ms 뒤 있는 땅 위 자리. t는 0..ARENA_BALL_MAX_MS */
export function arenaBallPos(x0: number, y0: number, a: number, t: number): ArenaPt {
  const r = (a * Math.PI) / 180;
  const d = ARENA_BALL_START + (ARENA_BALL_SPEED * Math.max(0, Math.min(ARENA_BALL_MAX_MS, t))) / 1000;
  return { x: x0 + Math.cos(r) * d, y: y0 + Math.sin(r) * d };
}
/** (dx,dy) → 각도 (0..359 정수) */
export function arenaAngle(dx: number, dy: number): number {
  return ((Math.round((Math.atan2(dy, dx) * 180) / Math.PI) % 360) + 360) % 360;
}

// ── 상태 (서버 → 화면) ──
/** count = 라운드 시작 전 3·2·1, live = 경기 중, sudden = 서든데스, break = 라운드 결과 쉬는 시간, end = 끝 (잠깐 보여 주고 사라진다) */
export type ArenaPhase = "count" | "live" | "sudden" | "break" | "end";
/** 한 판이 끝난 까닭: ko = 상대 팀 모두 HP 0, time = 시간 끝 HP 많은 쪽, sudden = 서든데스 한 방, dc = 끊김 20초, draw = 서든데스도 아무도 못 맞힘 */
export type ArenaRoundWhy = "ko" | "time" | "sudden" | "dc" | "draw";
/** 경기가 끝난 까닭: win = 2선승, draw = 최대 판수까지 비김, void = 무효(서버 문제·시작 못 함 — 건 포인트를 돌려준다) */
export type ArenaEndWhy = "win" | "draw" | "void";
export type ArenaFighterView = {
  sid: Sid;
  name: string;
  tm: ArenaTeam;
  hp: number;
  /** 이번 판 HP 0 (나가 있음) */
  out?: 1;
  /** 끊긴(또는 실내·다른 맵에 간) 시각 (서버 ms). 돌아오면 없어진다 */
  dc?: number;
};
export type ArenaStateView = {
  id: string;
  mode: ArenaMode;
  /** 건 포인트 (0 = 안 걸었다) */
  stake: number;
  ph: ArenaPhase;
  /** 지금 판 (1부터) */
  rd: number;
  /** 이긴 판 수 [빨강, 파랑] */
  sc: [number, number];
  /** 이 단계가 끝나는 서버 시각 (ms) */
  end: number;
  p: ArenaFighterView[];
  /** 눈벽 6개 남은 HP (0 = 무너짐 — 다시 서는 시각은 wr) */
  w: number[];
  /** 무너진 눈벽이 다시 서는 서버 시각 (서 있으면 0) */
  wr: number[];
};
/** 줄 선 사람. tm = 2대2에서 고른 팀 (없으면 아무 팀) */
export type ArenaQEntry = { sid: Sid; name: string; mode: ArenaMode; stake: number; tm?: ArenaTeam };
/** team = 2대2 고른 팀 자리(ARENA_TEAM_SIZE)가 이미 찼다 */
export type ArenaDenyWhy = "far" | "busy" | "full" | "stake" | "state" | "map" | "match" | "team";
export type ArenaCancelWhy = "decline" | "timeout" | "left" | "stakeAge" | "stakeCap" | "stakePoints" | "stakeOff" | "web";
/** 웹이 알려 준 내 몫 (경기 뒤 선수마다). p = 참가 보상, s = 포인트 걸기로 받은 것(진 사람·무승부는 0, 무효·무승부 돌려받음은 back), why = 보상이 없던 까닭 */
export type ArenaPay = { p: number; s: number; back?: number; why?: "day" | "opp" | "void"; wins?: number; title?: string };

// ── 웹 ↔ 실시간 서버 (internal.ts가 서명) ──
/** 판 번호 모양 */
export const ARENA_MATCH_ID_RE = /^[A-Za-z0-9-]{6,40}$/;
export type ArenaRoundLog = { w: ArenaTeam | -1; why: ArenaRoundWhy; ms: number; hits: [number, number] };
/** 실시간 → 웹: 경기 시작 직전 (포인트 걸기면 두 사람 포인트를 한 번에 맡긴다). teams = [빨강 visitorId들, 파랑 visitorId들] */
export type ArenaStartBody = { id: string; mode: ArenaMode; ch: number; stake: number; teams: [string[], string[]]; names: [string[], string[]] };
export type ArenaStartResult = { ok: true } | { ok: false; why: Exclude<ArenaCancelWhy, "decline" | "timeout" | "left">; who?: string };
/** 실시간 → 웹: 경기 끝 (같은 id는 웹이 한 번만 처리한다 — 다시 보내도 같은 답) */
export type ArenaResultBody = ArenaStartBody & { win: ArenaTeam | -1; sc: [number, number]; why: ArenaEndWhy; rounds: ArenaRoundLog[]; at: number; end: number };
export type ArenaResultReply = { ok: true; pay: Record<string, ArenaPay> };

const SID_OK = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
/** 내부 요청 본문 검증 (internal.ts verifyInternal이 부른다). 틀리면 null */
export function parseArenaStartBody(r: Record<string, unknown>): ArenaStartBody | null {
  const VIS = /^[A-Za-z0-9_-]{1,64}$/;
  if (typeof r.id !== "string" || !ARENA_MATCH_ID_RE.test(r.id) || !isArenaMode(r.mode)) return null;
  if (typeof r.ch !== "number" || !Number.isInteger(r.ch) || r.ch < 1 || r.ch > 999) return null;
  if (typeof r.stake !== "number" || !(r.stake === 0 || (isArenaStake(r.stake) && r.mode === "1v1"))) return null;
  const n = ARENA_TEAM_SIZE[r.mode];
  const teams = r.teams as unknown;
  const names = r.names as unknown;
  if (!Array.isArray(teams) || teams.length !== 2 || !Array.isArray(names) || names.length !== 2) return null;
  for (let i = 0; i < 2; i++) {
    const t = teams[i] as unknown;
    const nm = names[i] as unknown;
    if (!Array.isArray(t) || t.length !== n || !t.every((v) => typeof v === "string" && VIS.test(v))) return null;
    if (!Array.isArray(nm) || nm.length !== n || !nm.every((v) => typeof v === "string" && v.length <= 40)) return null;
  }
  const all = [...(teams[0] as string[]), ...(teams[1] as string[])];
  if (new Set(all).size !== all.length) return null;
  return { id: r.id, mode: r.mode, ch: r.ch, stake: r.stake, teams: [teams[0] as string[], teams[1] as string[]], names: [names[0] as string[], names[1] as string[]] };
}
export function parseArenaResultBody(r: Record<string, unknown>): ArenaResultBody | null {
  const base = parseArenaStartBody(r);
  if (!base) return null;
  if (!(r.win === 0 || r.win === 1 || r.win === -1)) return null;
  if (r.why !== "win" && r.why !== "draw" && r.why !== "void") return null;
  if ((r.why === "win") !== (r.win !== -1)) return null;
  const sc = r.sc as unknown;
  if (!Array.isArray(sc) || sc.length !== 2 || !sc.every((v) => SID_OK(v) && v <= ARENA_MAX_ROUNDS)) return null;
  if (!Array.isArray(r.rounds) || r.rounds.length > ARENA_MAX_ROUNDS) return null;
  const rounds: ArenaRoundLog[] = [];
  for (const x of r.rounds as unknown[]) {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o !== "object" || !(o.w === 0 || o.w === 1 || o.w === -1)) return null;
    if (!["ko", "time", "sudden", "dc", "draw"].includes(o.why as string)) return null;
    const h = o.hits as unknown;
    if (!SID_OK(o.ms) || !Array.isArray(h) || h.length !== 2 || !h.every((v) => SID_OK(v) && v < 1000)) return null;
    rounds.push({ w: o.w as ArenaTeam | -1, why: o.why as ArenaRoundWhy, ms: o.ms as number, hits: [h[0] as number, h[1] as number] });
  }
  if (typeof r.at !== "number" || typeof r.end !== "number" || !Number.isFinite(r.at) || !Number.isFinite(r.end) || r.end < r.at) return null;
  return { ...base, win: r.win as ArenaTeam | -1, sc: [sc[0] as number, sc[1] as number], why: r.why, rounds, at: r.at, end: r.end };
}
