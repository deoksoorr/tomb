import { Grid, type Color } from "./pixel";

// 11/29 비밀 수레 「밤의 셀렉트숍」 타는 펫 「금빛 갈기 백마」(ns_horse) 그림 — 시안(~/Desktop/목요일작업/셀렉트숍시안 15 · 검사스크립트/pets/art.ts) 그대로.
// mountArt 타는 펫 규칙: 프레임 28×22 (기본 24보다 4칸 넓다 — 썰매처럼 VIEWS w로 폭만 넓힌다. 높이·발바닥 줄·탄 사람 높이는 그대로), 발바닥 맨 아랫줄(21), 테 225.
//  0·1 옆 걷기 · 2·3 앞 · 4·5 뒤 · 6·7 앞 덧그림(머리·목) · 8·9 뒤 덧그림(엉덩이·꼬리·뒷다리) · 10~13 옆 멈춤(서기·깜빡·끄덕 둘)
// 시안 검사: 칸 끝 1px 14장 통과 · 16몸 × 4방향 × 걸음 2 × 출렁 2 = 256조합 탄 사람 뜸·가림 0 (selectPets.test)

export const HORSE_W = 28;
export const HORSE_H = 22;
export const HORSE_FRAMES = 14;
/** 탄 사람 발바닥 줄 (사슴·북극곰과 같은 9) */
export const HORSE_SEAT = 9;
/** 옆모습에서 말을 앞으로 미는 칸 (MOUNT_SIDE_SHIFT): 탄 사람이 안장 위(말 가운데보다 뒤)에 앉고 목·머리가 앞으로 보이게 */
export const HORSE_SIDE_SHIFT = 3;
export const HORSE = {
  coat: 0xf8f4ee,
  hi: 0xffffff,
  lo: 0xdcd4cc,
  deep: 0xbcb2aa,
  mane: 0xf0be48,
  maneHi: 0xffe38c,
  maneLo: 0xc48a26,
  muzzle: 0xd8c4c4,
  nostril: 0x7a5a5e,
  hoof: 0x4a4250,
  eye: 0x1a1418,
  saddle: 0x5a1c34,
  saddleLo: 0x3e1024,
  gold: 0xf2c454,
  goldLo: 0xb88a2a,
  line: 0x463c48,
};

/** [y, x0, x1] 줄 목록 칠하기 */
function spans(g: Grid, rows: readonly (readonly [number, number, number])[], c: Color, dx = 0, dy = 0): void {
  for (const [y, x0, x1] of rows) for (let x = x0; x <= x1; x++) g.set(x + dx, y + dy, c);
}

type HPose = "walk" | "stand" | "blink" | "nodA" | "nodB";
function horseSide(g: Grid, f: number, pose: HPose = "walk"): void {
  const c = HORSE;
  const walk = pose === "walk";
  // 가는 다리: 허벅지 2칸(13~15줄) → 정강이 1칸 → 금 발찌(20) → 짙은 발굽(21, 2칸)
  const slim = (x: number, col: Color, back: boolean) => {
    g.rect(x, 13, 2, 3, col);
    const sx = back ? x : x + 1;
    for (let y = 16; y <= 19; y++) g.set(sx, y, col);
    g.set(sx, 20, col === c.coat ? c.gold : c.goldLo);
    g.set(x, 21, c.hoof);
    g.set(x + 1, 21, c.hoof);
  };
  // 걷기: 뒷다리·앞다리가 엇갈린다 (먼 쪽 어둡게)
  const far = walk ? (f ? [8, 15] : [5, 18]) : [6, 17];
  const near = walk ? (f ? [10, 14] : [4, 19]) : [5, 18];
  slim(far[0], c.lo, true);
  slim(far[1], c.lo, false);
  // 꼬리: 엉덩이에서 길게 흘러내린다 (걸으면 끝이 살랑)
  const sw = walk ? f : pose === "nodB" ? 1 : 0;
  for (const [x, y, col] of [
    [4, 8, c.maneHi],
    [3, 8, c.mane],
    [3, 9, c.mane],
    [2, 9, c.maneLo],
    [3, 10, c.maneHi],
    [2, 10, c.mane],
    [2, 11, c.mane],
    [3, 11, c.maneLo],
    [2, 12, c.maneHi],
    [3, 12, c.mane],
    [2 + sw, 13, c.mane],
    [3 + sw, 13, c.maneLo],
    [2 + sw, 14, c.maneHi],
    [3 + sw, 14, c.mane],
    [2 + sw, 15, c.maneLo],
    [3 + sw, 16, c.maneLo],
  ] as [number, number, Color][])
    g.set(x, y, col);
  // 몸통 (길게) + 가슴
  g.ellipse(12, 10.5, 8, 3.5, c.coat);
  g.ellipse(18.5, 10.8, 2.6, 3, c.coat);
  g.recolor((x, y) => y >= 13 && g.filled(x, y) && x > 3, c.lo);
  g.recolor((x, y) => y === 7 && g.filled(x, y) && x > 4 && x < 19, c.hi);
  // 아치 목: 기갑(16,7)에서 앞·위로 굽어 뒷머리(20,3)까지. 목 앞(멱)은 가슴에서 턱 밑으로
  const n = pose === "nodA" ? 1 : 0; // 끄덕: 머리·목 윗부분이 한 줄 내려간다
  const neck: [number, number, number][] = [
    [3, 20, 21],
    [4, 19, 22],
    [5, 18, 22],
    [6, 17, 22],
    [7, 16, 21],
    [8, 16, 21],
    [9, 17, 21],
    [10, 18, 21],
  ];
  for (const [y, x0, x1] of neck) for (let x = x0; x <= x1; x++) g.set(x, y + (y <= 6 ? n : 0), c.coat);
  // 긴 얼굴: 이마 → 콧등이 앞·아래로 → 주둥이
  const head: [number, number, number][] = [
    [3, 21, 23],
    [4, 21, 24],
    [5, 22, 24],
    [6, 22, 25],
    [7, 23, 25],
    [8, 23, 25],
  ];
  spans(g, head, c.coat, 0, n);
  g.set(24, 3 + n, c.hi); // 콧등 윤기
  g.set(23, 4 + n, c.hi);
  for (const [x, y] of [
    [24, 7],
    [25, 7],
    [24, 8],
    [25, 8],
  ])
    g.set(x, y + n, c.muzzle);
  g.set(23, 8 + n, c.lo); // 턱
  g.set(25, 7 + n, c.nostril);
  g.set(22, 4 + n, pose === "blink" ? c.deep : c.eye);
  // 작은 귀 둘 (뒤 귀는 그늘)
  g.set(21, 2 + n, c.coat);
  g.set(20, 2 + n, c.lo);
  // 금빛 갈기: 목덜미 곡선을 따라 2칸 폭으로 흘러내린다 + 앞머리
  const crest: [number, number][] = [
    [19, 3],
    [18, 4],
    [17, 5],
    [16, 6],
    [15, 7],
    [15, 8],
    [16, 9],
  ];
  crest.forEach(([x, y], i) => {
    const yy = y + (y <= 6 ? n : 0);
    g.set(x, yy, (i + f) % 3 === 0 ? c.maneHi : c.mane);
    g.set(x + 1, yy + (i < 4 ? 1 : 0), i % 2 ? c.maneLo : c.mane);
  });
  g.set(20, 3 + n, c.maneLo);
  g.set(22, 2 + n, c.maneHi); // 앞머리
  g.set(22, 3 + n, c.mane);
  // 굴레: 자줏빛 볼끈 + 코끈 + 금 장식
  g.set(22, 6 + n, c.saddle);
  g.set(23, 6 + n, c.saddle);
  g.set(24, 6 + n, c.saddle);
  g.set(23, 5 + n, c.saddle);
  g.set(22, 5 + n, c.gold);
  // 안장: 자줏빛 깔개 + 금 테 + 금 술 (말 가운데보다 조금 뒤 — 탄 사람 자리)
  for (let x = 8; x <= 14; x++) {
    g.set(x, 7, x === 8 || x === 14 ? c.goldLo : c.saddle);
    g.set(x, 8, c.saddle);
    g.set(x, 9, c.saddleLo);
    g.set(x, 10, x % 2 ? c.gold : c.goldLo);
  }
  g.set(8, 6, c.saddleLo);
  g.set(14, 6, c.saddle);
  g.set(11, 11, c.gold);
  // 가까운 쪽 다리
  slim(near[0], c.coat, true);
  slim(near[1], c.coat, false);
}

const HC = 14; // 앞·뒤 모습 가운데 (28칸)
function horseHeadFront(g: Grid, f: number): void {
  const c = HORSE;
  // 양옆 금 갈기 (목 옆으로 흘러내림)
  for (let y = 8; y <= 13; y++) {
    g.set(HC - 4, y, y % 2 ? c.mane : c.maneLo);
    g.set(HC + 3, y, y % 2 ? c.maneLo : c.mane);
  }
  g.rect(HC - 3, 8, 6, 3, c.coat); // 목 윗부분 (얼굴 뒤)
  // 작은 귀
  g.set(HC - 3, 3, c.lo);
  g.set(HC - 2, 4, c.coat);
  g.set(HC + 2, 3, c.lo);
  g.set(HC + 1, 4, c.coat);
  // 긴 얼굴: 넓은 이마(5칸) → 좁은 콧등(3칸) → 주둥이(4칸)
  spans(
    g,
    [
      [5, HC - 3, HC + 2],
      [6, HC - 3, HC + 2],
      [7, HC - 3, HC + 2],
      [8, HC - 2, HC + 1],
      [9, HC - 2, HC + 1],
      [10, HC - 2, HC + 1],
      [11, HC - 2, HC + 1],
    ],
    c.coat,
  );
  spans(
    g,
    [
      [12, HC - 2, HC + 1],
      [13, HC - 2, HC + 1],
    ],
    c.muzzle,
  );
  g.set(HC - 2, 13, c.nostril);
  g.set(HC + 1, 13, c.nostril);
  g.set(HC - 3, 7, c.eye);
  g.set(HC + 2, 7, c.eye);
  g.vline(HC - 1, 8, 10, c.hi); // 콧등 윤기
  // 앞머리 (금빛, 걸으면 살랑)
  g.set(HC - 1, 4, c.maneHi);
  g.set(HC, 4, c.mane);
  g.set(HC - 1 + (f ? 1 : 0), 5, c.mane);
  g.set(HC - 1 - (f ? 0 : 1), 6, c.maneLo);
  // 굴레: 금 이마띠 + 자줏빛 코끈 가운데 금 장식
  g.hline(HC - 2, HC + 1, 11, c.saddle);
  g.set(HC - 1, 11, c.gold);
  g.set(HC, 11, c.gold);
  g.set(HC - 3, 6, c.goldLo);
  g.set(HC + 2, 6, c.goldLo);
}
function horseFront(g: Grid, f: number): void {
  const c = HORSE;
  g.ellipse(HC, 13, 5.6, 3.8, c.coat);
  g.recolor((x, y) => y >= 15 && g.filled(x, y), c.lo);
  for (const x of [HC - 6, HC + 5]) {
    g.vline(x, 11, 14, c.saddle);
    g.set(x, 15, c.gold);
  }
  // 가는 앞다리 (허벅지 2칸 → 1칸)
  for (const [x, lift] of [
    [HC - 3, f ? 1 : 0],
    [HC + 1, f ? 0 : 1],
  ] as const) {
    g.rect(x, 16, 2, 2, c.coat);
    for (let y = 18; y <= 19 - lift; y++) g.set(x + (x < HC ? 1 : 0), y, c.coat);
    g.set(x + (x < HC ? 1 : 0), 20 - lift, c.gold);
    g.set(x, 21 - lift, c.hoof);
    g.set(x + 1, 21 - lift, c.hoof);
  }
  horseHeadFront(g, f);
}
function horseBackBody(g: Grid, f: number): void {
  const c = HORSE;
  g.ellipse(HC, 12.5, 5.6, 4, c.coat);
  g.recolor((x, y) => y >= 15 && g.filled(x, y), c.lo);
  for (const x of [HC - 6, HC + 5]) {
    g.vline(x, 10, 13, c.saddle);
    g.set(x, 14, c.gold);
  }
  for (const [x, lift] of [
    [HC - 3, f ? 1 : 0],
    [HC + 1, f ? 0 : 1],
  ] as const) {
    g.rect(x, 16, 2, 2, c.coat);
    for (let y = 18; y <= 19 - lift; y++) g.set(x + (x < HC ? 1 : 0), y, c.coat);
    g.set(x + (x < HC ? 1 : 0), 20 - lift, c.gold);
    g.set(x, 21 - lift, c.hoof);
    g.set(x + 1, 21 - lift, c.hoof);
  }
  // 길게 늘어진 금 꼬리 (엉덩이 가운데에서 다리 사이로)
  const s = f ? 1 : 0;
  g.set(HC - 1, 9, c.maneHi);
  g.set(HC, 9, c.mane);
  for (let y = 10; y <= 19; y++) {
    const x = HC - 1 + (y > 15 ? s : 0);
    g.set(x, y, y % 2 ? c.mane : c.maneHi);
    g.set(x + 1, y, c.maneLo);
  }
}
function horseBack(g: Grid, f: number): void {
  const c = HORSE;
  // 뒤통수 · 작은 귀 · 목 가운데 금 갈기 (탄 사람 뒤)
  g.set(HC - 3, 3, c.lo);
  g.set(HC + 2, 3, c.lo);
  spans(
    g,
    [
      [4, HC - 2, HC + 1],
      [5, HC - 3, HC + 2],
      [6, HC - 3, HC + 2],
      [7, HC - 3, HC + 2],
      [8, HC - 3, HC + 2],
      [9, HC - 3, HC + 2],
    ],
    c.coat,
  );
  for (let y = 4; y <= 9; y++) {
    g.set(HC - 1, y, y % 2 ? c.mane : c.maneHi);
    g.set(HC, y, c.maneLo);
  }
  horseBackBody(g, f);
}

/** mountArt VIEWS에 넣는 그리기 (옆 · 앞 · 뒤 · 앞 덧그림 · 뒤 덧그림 · 옆 멈춤 넷) */
export const HORSE_VIEWS = {
  side: (g: Grid, f: number) => horseSide(g, f),
  front: horseFront,
  back: horseBack,
  frontOver: horseHeadFront,
  backOver: horseBackBody,
  line: HORSE.line,
  extra: [(g: Grid) => horseSide(g, 0, "stand"), (g: Grid) => horseSide(g, 0, "blink"), (g: Grid) => horseSide(g, 0, "nodA"), (g: Grid) => horseSide(g, 0, "nodB")],
} as const;
