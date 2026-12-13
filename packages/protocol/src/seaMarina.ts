// 12/9 달물결 마리나 (요트 선착장) 배치 — 순수 숫자 (서버·클라이언트·테스트 공통). 그림은 web game/sea/marina (marinaArt · SeaMarina).
// 시안 v3 (운영자 확정): 넓은 부잔교(몸통·손가락 32px), 입구 광장(사무소 · 선박용품점), 손가락 끝 쉼터, 칸 190×130 (칸 깊이 124, 물높이 = 칸 위 + 104).
// 요트 디자인 5종 그림 최대 186×136 (선체 최대 80, 조타실 최대 42) → 위 칸 배 선체와 안 겹치고 선체 사이 물이 50px 넘게 보이게 간격 130.
// 자리: 서쪽 작은 만 백사장 → 갯바위 틈(바위 (190,700)·(280,684) 사이)으로 다리 → 광장(320×102) → 가로 몸통(x 30~917) → 세로 손가락 둘(A는 다리와 한 줄).
// 12/10 운영자 「요트 마리나를 6대까지만, 제일 비싸니까」: 배는 돌지 않고 좌우만 뒤집혀서, 한 줄(손가락 한쪽)에 칸이 여럿이면 위 칸 배가 아래 칸 배를 뚫고 나간다.
//  → 채널당 6칸: 윗줄 넷(손가락 A 서·동, 손가락 B 서 — 아래로 빈 물길) + 손가락 B 동쪽 셋(바로 앞이 앞바다). 손가락 A는 한 칸 길이로 줄였다.
//  칸 번호 1~6: 1 A서 · 2 A동 · 3 B서 · 4~6 B동 (위에서 아래로). 빈 물(손가락 A 아래 · 손가락 B 서쪽 아래)은 1~3번 칸 배가 남쪽 물길로 빠지는 길이라 비워 둔다.
// 12/13 운영자 「안2로 가 보지 뭐」: 맵을 아래로 160px 넓히고(sea SEA_ROWS 106) 손가락 B를 한 줄 더 내려 7·8번(B 서쪽 셋째·넷째 줄) + 9번(B 동쪽 넷째 줄).
//  B 서쪽 둘째 줄(3번 바로 아래)은 3번 배가 빠지는 길로 비운다 — 3번은 한 줄 내려가 서쪽 빈 물(손가락 A 아래)로, 7·8번은 칸에서 곧게 서쪽으로 나가 남쪽.
//  지금은 8칸만 분양(MARINA_BERTH_OPEN) — 9번은 자리·길만 만들어 두고 빈 부잔교(가로등)로 보인다 (상수 하나로 연다).
// 판(MARINA_DECKS)은 sea.ts SEA_DECKS에 들어가 다른 데크와 같이 걷고(물이 차도 마른 자리), 둘레는 난간(railColliders)이 막고, 탈것은 부딪힌다.
// 건물·소품은 marinaColliders가 막는다. 12/11 칸 물은 막지 않는다 (요트 선체·부잔교·말뚝만 — 빈 칸 물은 헤엄·놀거리가 들어가도 된다).

type Rect = { x: number; y: number; w: number; h: number };
type Pt = { x: number; y: number };
/** 끝 포함 상자 (그림 좌표와 같은 월드 픽셀) */
export type MarinaBox = { x0: number; x1: number; y0: number; y1: number };

/** 백사장 쪽 넓힌 입구 판 (모래 위) */
export const MARINA_HEAD: MarinaBox = { x0: 212, x1: 259, y0: 472, y1: 489 };
/** 백사장 → 광장 다리 (갯벌 위를 건너 바위 틈으로, 32px) */
export const MARINA_WALK: MarinaBox = { x0: 220, x1: 251, y0: 486, y1: 771 };
/** 입구 광장 데크 (사무소 · 선박용품점 · 앞 마당) */
export const MARINA_PLAZA: MarinaBox = { x0: 120, x1: 440, y0: 770, y1: 871 };
/** 가로 몸통 (두 손가락을 잇는다, 32px) */
export const MARINA_SPINE: MarinaBox = { x0: 30, x1: 917, y0: 870, y1: 901 };
/** 세로 손가락 둘 (A 서쪽 — 윗줄 한 칸 길이 · B 동쪽 — 네 칸 길이, 32px · 12/13 B를 한 줄(130) 더 아래로 1304 → 1434) */
export const MARINA_FINGERS: readonly MarinaBox[] = [
  { x0: 220, x1: 251, y0: 902, y1: 1044 },
  { x0: 694, x1: 725, y0: 902, y1: 1434 },
];
/** 손가락 끝 쉼터 (넓힌 판 — 벤치·화분·가로등) */
export const MARINA_RESTS: readonly MarinaBox[] = MARINA_FINGERS.map((f) => ({ x0: f.x0 - 18, x1: f.x1 + 18, y0: f.y1 + 1, y1: f.y1 + 26 }));
/** 칸 세로 간격 · 첫 칸 위 끝 · 칸 길이 (3단계 요트 ~180 + 여유) · 칸 깊이 */
export const MARINA_PITCH = 130;
export const MARINA_ROW0 = 914;
export const MARINA_SLOT_LEN = 190;
export const MARINA_SLOT_H = 124;
/** 손가락 가장자리와 배 고물 사이 물 (펜더 자리) */
export const MARINA_STERN_GAP = 6;
/** 칸 줄 (손가락 B는 0~3) */
export type MarinaRow = 0 | 1 | 2 | 3;
/** 칸 자리 (번호 순서 — 손가락 · 쪽 · 줄). 12/13 7·8번 = B 서쪽 셋째·넷째 줄, 9번 = B 동쪽 넷째 줄 */
const BERTH_SPOTS: readonly { finger: 0 | 1; side: "W" | "E"; row: MarinaRow }[] = [
  { finger: 0, side: "W", row: 0 },
  { finger: 0, side: "E", row: 0 },
  { finger: 1, side: "W", row: 0 },
  { finger: 1, side: "E", row: 0 },
  { finger: 1, side: "E", row: 1 },
  { finger: 1, side: "E", row: 2 },
  { finger: 1, side: "W", row: 2 },
  { finger: 1, side: "W", row: 3 },
  { finger: 1, side: "E", row: 3 },
];
/** 채널마다 정박 칸 자리 수 (12/10 12 → 6, 12/13 9 — 자리·길·그림 판정은 9칸 모두) */
export const MARINA_BERTH_COUNT = BERTH_SPOTS.length;
/**
 * 12/13 분양하는 칸 수 (1~이 번호까지 — 분양 창·채널당 몇 척·칸 번호 말뚝·이름표). 9번은 자리만 있고 닫아 둔다 (빈 부잔교 — 손가락 가장자리 가로등).
 * 9로 올리면 9번 칸이 열린다 (말뚝·이름표·분양 칸 카드가 따라온다)
 */
export const MARINA_BERTH_OPEN = 8;
/** n번 칸이 분양하는 칸인지 */
export const marinaBerthOpen = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= Math.min(MARINA_BERTH_OPEN, MARINA_BERTH_COUNT);

export type MarinaBerth = {
  /** 칸 번호 1~9 (윗줄 손가락 A 서 1 · 동 2 · 손가락 B 서 3, 손가락 B 동쪽 4~6 — 위에서 아래로, 12/13 B 서쪽 셋째·넷째 줄 7·8 · B 동쪽 넷째 줄 9) · 12/13 10 = 운영자 어업지도단속선 칸 (등대 데크 서쪽 계류 부잔교) */
  n: number;
  /** 손가락 A 0 · B 1 · 12/13 2 = 어업지도단속선 계류 부잔교 (마리나 밖) */
  finger: 0 | 1 | 2;
  /** 손가락 왼쪽(W — 뱃머리 서쪽) · 오른쪽(E — 뱃머리 동쪽) */
  side: "W" | "E";
  row: MarinaRow;
  /** 칸 물 (배가 서는 자리 — 헤엄·탈것은 못 들어간다) */
  box: MarinaBox;
  /** 배 고물 끝 x (손가락 쪽) · 물높이 y (선체 아래 끝) */
  sternX: number;
  waterY: number;
  /** 번호 말뚝 (손가락 가장자리, 칸 위 끝) — 정박등이 달린다 */
  post: Pt;
  /** 배 묶는 계선주 둘 (손가락 가장자리 — 칸 앞·뒤) */
  cleats: Pt[];
  /** 칸 앞 부잔교 (내 배 칸 앞에 서서 E — 타기·친구 [이동하기]가 데려다 주는 자리) */
  front: Pt;
};

// ── 12/13 운영자 어업지도단속선 (채널마다 운영자 계정에 한 척 — 분양·칸 수 한도·휴면 회수·칸 옮기기 없음) ──
// 운영자 확정 시안 (~/Desktop/목요일작업/운영자항공모함_1213): 등대 데크(방파제 끝 SEA_BREAKWATER_TIP) 서쪽 끝 짧은 다리 + 계류 부잔교(24×80),
// 뱃머리 서쪽 · 고물이 부잔교 쪽. 출항은 서쪽으로 빠져 남쪽 넓은 물, 귀항·먼바다 복귀는 칸 서쪽(PATROL_ENTRY)에서 고물부터.
/** 어업지도단속선 칸 번호 (마리나 1~9번 다음) */
export const PATROL_BERTH_N = 10;
export const isPatrolBerth = (n: number): boolean => n === PATROL_BERTH_N;
/** 계류 부잔교 (끝 포함 — 4px 난간 칸에 맞춤 · 남쪽 끝은 부표(1326, 730) 둘레 물을 비운다) · 등대 데크로 가는 짧은 다리 */
export const PATROL_PONTOON: MarinaBox = { x0: 1336, x1: 1359, y0: 648, y1: 715 };
export const PATROL_BRIDGE: MarinaBox = { x0: 1360, x1: 1375, y0: 668, y1: 687 };
/** 걷는 판 (sea.ts SEA_DECKS에 들어간다 — 둘레 난간·마른 자리·탈것 막기) */
export const PATROL_DECKS: readonly Rect[] = [PATROL_PONTOON, PATROL_BRIDGE].map((b) => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }));
/** 칸 물높이 (선체 아래 끝) · 고물 끝 x (부잔교와 4px 띄움) */
const PATROL_WATER_Y = 706;
const PATROL_STERN_X = PATROL_PONTOON.x0 - 4;
/** 어업지도단속선 칸 (마리나 칸 MARINA_BERTHS 밖 — marinaBerth(10)·MARINA_ALL_BERTHS로 찾는 판정·길·갑판 자리가 같이 쓴다. 분양 칸이 아니다: marinaBerthOpen false) */
export const PATROL_BERTH: MarinaBerth = {
  n: PATROL_BERTH_N,
  finger: 2,
  side: "W",
  row: 0,
  box: { x0: PATROL_STERN_X - 122, x1: PATROL_PONTOON.x0 - 1, y0: PATROL_WATER_Y - 58, y1: PATROL_WATER_Y + 6 },
  sternX: PATROL_STERN_X,
  waterY: PATROL_WATER_Y,
  post: { x: PATROL_PONTOON.x0 + 3, y: PATROL_PONTOON.y0 + 3 },
  cleats: [
    { x: PATROL_PONTOON.x0 + 3, y: PATROL_WATER_Y - 44 },
    { x: PATROL_PONTOON.x0 + 3, y: PATROL_WATER_Y + 4 },
  ],
  front: { x: PATROL_PONTOON.x0 + 8, y: PATROL_WATER_Y - 30 },
};

export const MARINA_BERTHS: readonly MarinaBerth[] = (() => {
  const out: MarinaBerth[] = [];
  let n = 1;
  for (const { finger, side, row } of BERTH_SPOTS) {
    const f = MARINA_FINGERS[finger];
    const y0 = MARINA_ROW0 + row * MARINA_PITCH;
    const box = side === "W" ? { x0: f.x0 - 1 - MARINA_SLOT_LEN, x1: f.x0 - 2, y0, y1: y0 + MARINA_SLOT_H } : { x0: f.x1 + 2, x1: f.x1 + 1 + MARINA_SLOT_LEN, y0, y1: y0 + MARINA_SLOT_H };
    const ex = side === "W" ? f.x0 + 2 : f.x1 - 5;
    out.push({
      n: n++,
      finger,
      side,
      row,
      box,
      sternX: side === "W" ? f.x0 - MARINA_STERN_GAP : f.x1 + MARINA_STERN_GAP,
      waterY: y0 + 104,
      post: { x: side === "W" ? f.x0 + 3 : f.x1 - 3, y: y0 + 3 },
      cleats: [
        { x: ex, y: y0 + 50 },
        { x: ex, y: y0 + 96 },
      ],
      front: { x: side === "W" ? f.x0 + 9 : f.x1 - 8, y: y0 + 74 },
    });
  }
  return out;
})();
/** 12/13 마리나 9칸 + 어업지도단속선 칸 (칸 번호로 찾는 곳 — 갑판 낚시 자리 id·칸 앞 타기·칸 물 안) */
export const MARINA_ALL_BERTHS: readonly MarinaBerth[] = [...MARINA_BERTHS, PATROL_BERTH];

/** 정박 칸 목록 (요트 분양·정박 그림이 같이 본다 — 칸 번호 1~9, 분양은 MARINA_BERTH_OPEN까지) */
export function marinaBerths(): readonly MarinaBerth[] {
  return MARINA_BERTHS;
}
/** n번 칸 (없으면 undefined) */
export function marinaBerth(n: number): MarinaBerth | undefined {
  return MARINA_ALL_BERTHS[n - 1];
}

/** 마리나 사무소 (광장 북서쪽 — 벽 x0~x1, 받침 y) · 창구 (앞에 서서 E — 요트 분양 창) */
export const MARINA_OFFICE = { x0: 156, x1: 211, base: 806 } as const;
export const MARINA_COUNTER = { x: 194, y: 812 } as const;
/** 선박용품점 (광장 다리 동쪽 — 벽 x0~x1, 받침 y) · 창구 (앞에 서서 E — 선박용품점 창) */
export const MARINA_SHOP = { x0: 262, x1: 321, base: 806 } as const;
export const MARINA_SHOP_COUNTER = { x: 292, y: 812 } as const;
/** 창구 말 걸기 반지름 */
export const MARINA_COUNTER_R = 20;

/**
 * 12/10 벤치 (운영자 「바다 끝 쪽 벤치에는 앉을 수 없는 거야?」): 광장 둘 · 손가락 끝 쉼터 둘 모두 둘이 앉는다 (바닷가 좌석 SEA_FURNITURE 「pR」).
 * 반 폭(그림 36px — 둘이 나란히) · 두 자리 간격(가운데에서 ±)
 */
export const MARINA_BENCH_HALF = 18;
export const MARINA_BENCH_SEAT_DX = 9;
/** 쉼터 벤치 받침: 쉼터 아래 끝에서 위로 (난간 바로 앞 — 앞이 바다라 앉고 일어서는 자리는 벤치 뒤 판 위: sea.ts SEA_SEATS standDy) */
const REST_BENCH_UP = 4;
/** 쉼터 벤치에서 일어서는 자리 (받침에서 위로 — 피크닉 탁자 북쪽 벤치처럼 뒤로) */
export const MARINA_REST_STAND_DY = -12;

/** 서 있는 소품 (벤치 · 화분 · 가로등 · 나무 — 월드 받침 자리) */
export type MarinaProp = { kind: "bench" | "planter" | "lamp" | "tree" | "board"; x: number; y: number; facing?: "down" | "up" };
export const MARINA_PROPS: readonly MarinaProp[] = [
  // 다리 가로등 (양옆 번갈아 64px마다)
  { kind: "lamp", x: 218, y: 540 },
  { kind: "lamp", x: 254, y: 604 },
  { kind: "lamp", x: 218, y: 668 },
  { kind: "lamp", x: 254, y: 732 },
  // 광장: 사무소(서)·선박용품점(동) 앞은 비운다 (운영자 「두 건물 앞은 넓은 광장, 장애물 없이」) — 소품은 동쪽 끝·모서리에만
  { kind: "lamp", x: 124, y: 868 },
  { kind: "lamp", x: 436, y: 776 },
  // 12/12 동쪽 끝 화분·야자는 뺐다 — 그 자리에 「마리나 부티크」 부스 (protocol boutiqueBooth)
  { kind: "bench", x: 368, y: 866, facing: "down" },
  { kind: "bench", x: 414, y: 866, facing: "down" },
  { kind: "planter", x: 132, y: 790 },
  // 몸통 가로등 (끝 · 가운데)
  { kind: "lamp", x: 34, y: 874 },
  { kind: "lamp", x: 472, y: 874 },
  { kind: "lamp", x: 913, y: 874 },
  // 12/10 마리나 6칸: 칸이 없는 손가락 가장자리(손가락 B 서쪽 둘째 줄)엔 번호 말뚝 대신 가로등 (말뚝과 같은 줄 — 물은 3번 칸 배가 빠지는 길이라 비운다)
  // 12/13 아직 분양하지 않는 칸(9번)도 빈 부잔교 — 말뚝 대신 가로등
  ...MARINA_FINGERS.flatMap((f, fi): MarinaProp[] =>
    ([0, 1, 2, 3] as const).flatMap((row) =>
      (["W", "E"] as const)
        .filter((side) => MARINA_ROW0 + row * MARINA_PITCH + MARINA_SLOT_H <= f.y1 && !BERTH_SPOTS.some((b, i) => b.finger === fi && b.side === side && b.row === row && marinaBerthOpen(i + 1)))
        .map((side): MarinaProp => ({ kind: "lamp", x: side === "W" ? f.x0 + 4 : f.x1 - 4, y: MARINA_ROW0 + row * MARINA_PITCH + 8 })),
    ),
  ),
  // 12/13 어업지도단속선 계류 부잔교 북쪽 끝 가로등 (뱃머리 쪽 — 고물 계선주는 그림만)
  { kind: "lamp", x: PATROL_PONTOON.x1 - 3, y: PATROL_PONTOON.y0 + 10 },
  // 손가락 끝 쉼터: 벤치 (바다 보는) · 화분 · 가로등
  ...MARINA_RESTS.flatMap((r): MarinaProp[] => [
    { kind: "bench", x: (r.x0 + r.x1) / 2, y: r.y1 - REST_BENCH_UP, facing: "down" },
    { kind: "planter", x: r.x0 + 6, y: r.y1 - 6 },
    { kind: "lamp", x: r.x1 - 4, y: r.y0 + 8 },
  ]),
];

/** 걸을 수 있는 판 (끝 포함 상자 — 그림 floorArt가 같은 상자를 칠한다) */
export const MARINA_FLOORS: readonly MarinaBox[] = [MARINA_HEAD, MARINA_WALK, MARINA_PLAZA, MARINA_SPINE, ...MARINA_FINGERS, ...MARINA_RESTS];
/**
 * 걸을 수 있는 판 (SEA_DECKS 꼴 사각형). 끝 포함 상자를 아래로 1px 더 덮어 이음매(몸통 ↔ 손가락, 손가락 ↔ 쉼터)에 빈 줄이 없게
 * (데크 판정은 경계를 빼고 보는 곳이 있다 — SeaScene deckSide)
 * 12/11 운영자 「다리에서 왔다갔다하는데 바다에서 몸이 끼고 안 움직임」: 난간(sea.ts railColliders)은 4px 칸(SEA_RAIL_CELL)에 맞춰 서는데
 * 몸통 아래 끝(903)이 칸 줄(904)보다 1px 위라, 걷는 사람 발이 그 1px 틈(903~904)에 서면 데크 밖(물 — 헤엄 자세)으로 보였고
 * 앉았다 일어서면 「데크 밖 사람」으로 다시 정해져 데크 몸(deckBlocks)과 난간 사이에 끼었다 → 판 아래 끝을 다음 4px 칸 줄까지 덮는다 (그림은 그대로)
 */
const RAIL_GRID = 4;
export const MARINA_DECKS: readonly Rect[] = MARINA_FLOORS.map((b) => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: Math.ceil((b.y1 + 2) / RAIL_GRID) * RAIL_GRID - b.y0 }));
/** 마리나 전체 (겹침 검사·지나가는 배 숨김) */
/** 12/13 손가락 B를 한 줄 내려 아래 끝 1332 → 1462 (B 쉼터 아래 끝 + 2) */
export const MARINA_AREA: MarinaBox = { x0: 24, x1: 922, y0: 760, y1: 1462 };

/** 소품 하나의 막는 상자 (받침 둘레 — 벤치는 앉기 없이 막기만) */
export function marinaPropCollider(p: MarinaProp): Rect {
  if (p.kind === "lamp") return { x: p.x - 2, y: p.y - 3, w: 4, h: 3 };
  if (p.kind === "bench") return { x: p.x - MARINA_BENCH_HALF + 1, y: p.y - 6, w: MARINA_BENCH_HALF * 2 - 2, h: 6 };
  if (p.kind === "tree") return { x: p.x - 5, y: p.y - 4, w: 10, h: 4 };
  return { x: p.x - 6, y: p.y - 5, w: 12, h: 5 };
}

/** 12/11 칸 번호 말뚝 (손가락 가장자리 — 물로 조금 나온 기둥 둘레). 요트·헤엄·놀거리 모두 부딪힌다. 12/13 분양하는 칸만 (닫힌 9번 자리는 말뚝 대신 가로등 — 판 위) */
export const MARINA_POST_BOXES: readonly Rect[] = MARINA_BERTHS.filter((b) => marinaBerthOpen(b.n)).map((b) => ({ x: b.post.x - 5, y: b.post.y - 4, w: 10, h: 7 }));

/**
 * 마리나가 막는 것: 사무소·선박용품점 몸통(앞벽 밑동까지 — 창구는 앞에서 E), 소품.
 * 판 둘레 난간은 sea.ts railColliders가 SEA_DECKS로 같이 만든다.
 * 12/11 운영자 「배가 있는 영역 근처도 못 가네?」: 칸 물(정박 자리 190×124 통째)은 더 막지 않는다 — 서 있는 요트 선체는 화면 yachtShove가 선체 상자로 막는다
 */
export function marinaColliders(): Rect[] {
  return [
    { x: MARINA_OFFICE.x0 + 2, y: MARINA_OFFICE.base - 28, w: MARINA_OFFICE.x1 - MARINA_OFFICE.x0 - 4, h: 28 },
    { x: MARINA_SHOP.x0 + 2, y: MARINA_SHOP.base - 28, w: MARINA_SHOP.x1 - MARINA_SHOP.x0 - 4, h: 28 },
    ...MARINA_PROPS.map(marinaPropCollider),
  ];
}

/** (x,y)가 정박 칸 물 안인지 (pad = 몸 반 폭) — 탈것 막기 */
export function inMarinaBerth(x: number, y: number, pad = 0): boolean {
  for (const b of MARINA_BERTHS) if (x >= b.box.x0 - pad && x <= b.box.x1 + pad && y >= b.box.y0 - pad && y <= b.box.y1 + pad) return true;
  return false;
}
