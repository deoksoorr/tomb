import type { FxSpec } from "./cosmeticFx";
import { MOUNT_FRAMES, mountArtDef } from "./mountArt";
import { BREED_DIRS } from "./petBreeds";
import { Grid, type Color } from "./pixel";

// 11/29 비밀 수레 「밤의 셀렉트숍」 펫 둘 (protocol items.ts select — 수레에서만 영구로). 시안(~/Desktop/목요일작업/셀렉트숍시안 14·15 · 검사스크립트/pets/art.ts) 그대로.
//  ns_maltese 「리본 말티즈」 — 멍냥 분양소 품종 펫 규칙(petBreeds): 14×12 글자 지도, 시트 14장(옆 걷기·앉기·동작 + 앞·뒤 걷기·앉기), 테 220.
//    다만 품종 펫 여백 1칸 대신 좌우·위 2칸 (테까지 칸 끝 1px 여유 — 프레임 18×14). 원점은 바닥 가운데라 게임 속 자리는 같다
//  ns_horse 「금빛 갈기 백마」 — 타는 펫 (그림 selectHorse.ts · mountArt horse, 프레임 28×22)
// cosmeticFx가 FX_ART · COSMETIC_FX에 섞는다 (petBreeds와 같은 방식). 잘림 검사: selectPets.test.ts

type Pal = Partial<Record<string, Color>>;
type Art = readonly string[];

function paint(g: Grid, art: Art, pal: Pal, ox = 0, oy = 0): void {
  art.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = pal[row[x]];
      if (row[x] !== "." && c !== undefined) g.set(x + ox, y + oy, c);
    }
  });
}
function edit(art: Art, changes: readonly (readonly [number, number, string])[]): Art {
  const rows = art.map((r) => [...r]);
  for (const [x, y, ch] of changes) rows[y][x] = ch;
  return rows.map((r) => r.join(""));
}

// ════════════ 리본 말티즈 ════════════
// 비숑(구름 솜뭉치·살구빛 늘어진 귀·동그란 머리)과 갈리게: 바닥까지 찰랑이는 긴 생머리 털(은빛 결 l·a) · 정수리 묶음 + 장미빛 리본(R·K) ·
// 진주 목걸이 한 줄(P·Q 번갈아) · 까만 큰 눈과 코 · 등에 얹은 깃털 꼬리. 다리는 긴 털에 덮여 발끝만 콩콩.
export const MAL_W = 14;
export const MAL_H = 12;
const MAL_WALK_A: Art = [
  "..............",
  ".........hhh..",
  "........RKRhh.",
  "..hh...aRffff.",
  ".hffh..affeff.",
  ".hfff.aaffffbn",
  "..hffhaaafffd.",
  ".ffffflaaQPQ..",
  ".fffffflaafl..",
  ".ffflfffaflf..",
  ".lalalalalala.",
  "..p.v....v.p..",
];
const MAL_WALK_B = edit(MAL_WALK_A, [
  [2, 11, "."],
  [4, 11, "."],
  [9, 11, "."],
  [11, 11, "."],
  [3, 11, "p"],
  [5, 11, "v"],
  [8, 11, "v"],
  [10, 11, "p"],
  // 꼬리 깃털이 살랑
  [2, 3, "."],
  [4, 3, "h"],
  [1, 4, "."],
  [4, 4, "h"],
]);
const MAL_SIT: Art = [
  "..............",
  ".........hhh..",
  "........RKRhh.",
  ".......aRffff.",
  ".......affeff.",
  "......aafffbfn",
  ".hh...aaffffd.",
  "hffh.flaaQPQ..",
  "hfffffflaafl..",
  ".ffffffflaflf.",
  ".fffffffaflff.",
  ".lalalalpplpp.",
];
const MAL_SIT_BLINK = edit(MAL_SIT, [
  [10, 4, "q"],
  [11, 4, "q"],
]);
/** 갸웃: 머리를 기울이면 리본이 한쪽으로 쏠린다 (4) → 혀 빼꼼 + 꼬리 살랑 (5) */
const MAL_TILT: Art = [
  "..............",
  "..........hhh.",
  ".........RKRhh",
  "........aRffff",
  ".......affffef",
  "......aaffffbn",
  ".hh...aaffffd.",
  "hffh.flaaQPQ..",
  "hfffffflaafl..",
  ".ffffffflaflf.",
  ".fffffffaflff.",
  ".lalalalpplpp.",
];
const MAL_TILT_TONGUE = edit(MAL_TILT, [
  [12, 6, "k"],
  [12, 4, "q"],
  [11, 4, "q"],
  [0, 7, "."],
  [1, 6, "."],
  [2, 6, "."],
  [0, 8, "h"],
  [1, 7, "h"],
  [0, 9, "."],
]);

const MAL_FW = 12;
const MAL_FH = 11;
// 앞모습 12×11: 리본 · 정수리 묶음 · 얼굴 양옆으로 늘어진 긴 귀털(a) · 진주 목걸이 · 바닥까지 털 자락
const MAL_FRONT_A: Art = [
  ".....hh.....",
  "...hRKKRh...",
  "..hffffffh..",
  ".afeffffefa.",
  ".affbnnbffa.",
  ".aafQPQPfaa.",
  ".laffffffal.",
  ".laffffffal.",
  ".lafffffffl.",
  ".lalalalala.",
  "..p.v..v.p..",
];
const MAL_FRONT_B = edit(MAL_FRONT_A, [
  [2, 10, "."],
  [4, 10, "."],
  [3, 10, "p"],
  [7, 10, "."],
  [9, 10, "."],
  [8, 10, "p"],
  [6, 10, "v"],
  [5, 10, "v"],
]);
const MAL_FRONT_SIT: Art = [
  ".....hh.....",
  "...hRKKRh...",
  "..hffffffh..",
  ".afeffffefa.",
  ".affbnnbffa.",
  ".aafQPQPfaa.",
  ".laffffffal.",
  "laffffffffal",
  "laffffffffal",
  "fffffffffffl",
  "lalalppalala",
];
const MAL_FRONT_SIT_BLINK = edit(MAL_FRONT_SIT, [
  [2, 3, "q"],
  [3, 3, "q"],
  [8, 3, "q"],
  [9, 3, "q"],
]);
const MAL_BACK_A: Art = [
  ".....hh.....",
  "...hRKKRh...",
  "..hffllffh..",
  ".afffllfffa.",
  ".afffllfffa.",
  ".aaffllffaa.",
  ".aaffllffaa.",
  ".aaffllffaa.",
  ".faffllffaf.",
  ".lalalalala.",
  "..p.v..v.p..",
];
const MAL_BACK_B = edit(MAL_BACK_A, [
  [2, 10, "."],
  [3, 10, "p"],
  [9, 10, "."],
  [8, 10, "p"],
  [4, 10, "."],
  [5, 10, "v"],
  [7, 10, "."],
  [6, 10, "v"],
  [1, 8, "l"],
  [10, 8, "l"],
]);
const MAL_BACK_SIT: Art = [
  ".....hh.....",
  "...hRKKRh...",
  "..hffllffh..",
  ".afffllfffa.",
  ".afffllfffa.",
  ".aaffllffaa.",
  ".aaffllffaa.",
  "laffflffffal",
  "lafffllfffal",
  "fffffllffffl",
  "lalalalalala",
];
const MAL_BACK_SIT_TAIL = edit(MAL_BACK_SIT, [
  [0, 10, "a"],
  [11, 9, "a"],
]);

export const MAL_PAL: Pal = {
  f: 0xfdfbf8,
  h: 0xffffff,
  l: 0xd2c6d6, // 은빛 결 (살짝 라일락 그늘 — 비숑 살구빛과 다르게)
  a: 0xe4dae8, // 늘어진 귀털·생머리
  v: 0xd2c8d0,
  e: 0x161216,
  q: 0x161216,
  n: 0x161216,
  p: 0xf2ecee,
  b: 0xf6b2c2,
  d: 0x8a4a54,
  k: 0xf07a8a,
  R: 0xe8587a, // 장미빛 실크 리본
  K: 0xa8304e, // 리본 매듭
  P: 0xfff8ee, // 진주
  Q: 0xd8c4b4, // 진주 그늘
};
export const MAL_LINE = 0x5a4e5c;
/** 품종 펫은 여백 1칸이지만, 테까지 칸 안 1px 여유를 두려고 좌우·위 2칸 (원점은 바닥 가운데라 게임 속 자리는 같다) */
export const MAL_PAD = 2;
export const MAL_FRAME_W = MAL_W + MAL_PAD * 2;
export const MAL_FRAME_H = MAL_H + MAL_PAD;
export const MAL_FRAMES = 14;

function placeFour(a: Art): Art {
  const ox = Math.floor((MAL_W - MAL_FW) / 2);
  const oy = MAL_H - MAL_FH;
  const blank = ".".repeat(MAL_W);
  const rows: string[] = Array(MAL_H).fill(blank);
  a.forEach((r, y) => {
    if (r.length !== MAL_FW) throw new Error(`앞뒤 지도 폭 ${r.length}: ${r}`);
    rows[y + oy] = ".".repeat(ox) + r + ".".repeat(MAL_W - ox - MAL_FW);
  });
  return rows;
}

export function malteseSheet(): Grid {
  const arts: Art[] = [
    MAL_WALK_A,
    MAL_WALK_B,
    MAL_SIT,
    MAL_SIT_BLINK,
    MAL_TILT,
    MAL_TILT_TONGUE,
    ...[MAL_FRONT_A, MAL_FRONT_B, MAL_FRONT_SIT, MAL_FRONT_SIT_BLINK, MAL_BACK_A, MAL_BACK_B, MAL_BACK_SIT, MAL_BACK_SIT_TAIL].map(placeFour),
  ];
  for (const a of arts) if (a.length !== MAL_H || a.some((r) => r.length !== MAL_W)) throw new Error(`말티즈 지도 크기\n${a.join("\n")}`);
  const W = MAL_FRAME_W;
  const H = MAL_FRAME_H;
  const g = new Grid(W * arts.length, H);
  arts.forEach((a, f) => {
    const one = new Grid(W, H);
    paint(one, a, MAL_PAL, MAL_PAD, MAL_PAD);
    one.outline(MAL_LINE, false, 220);
    g.draw(one, f * W, 0);
  });
  return g;
}

// ════════════ 11/29 2차: 진주 목걸이 페르시안 (protocol SELECT_WAVE2_IDS — 수레 판매는 운영자가 열 때까지 닫힘) ════════════
// 시안 ~/Desktop/목요일작업/셀렉트숍시안/2차 03 (검사스크립트/pets/art.ts) 그대로. 말티즈와 같은 규칙 (14×12 지도 · 14장 · 테 220 · 여백 좌우·위 2칸 = 18×14):
//  0·1 옆 걷기 · 2·3 앉기(3 깜빡) · 4·5 동작(도도하게 턱 들기 → 느린 눈 깜빡 + 꼬리 살랑) · 6·7 앞 걷기 · 8·9 앞 앉기(9 깜빡) · 10·11 뒤 걷기 · 12·13 뒤 앉기(13 꼬리)
// 기존 고양이(치즈·고등어·턱시도·삼색·러시안블루·샴)와 갈리게: 샴페인 크림 장모 · 납작한 얼굴(구리빛 큰 눈) · 작고 낮게 벌어진 귀 · 갈기 · 깃털 꼬리 · U자 진주 목걸이 + 금 걸쇠
export const PER_W = 14;
export const PER_H = 12;
// 옆 (오른쪽을 본다): 꼬리 깃털이 등 뒤로 솟고, 둥근 머리 앞이 납작 (코 n이 얼굴 맨 앞) · 호박빛 큰 눈(E 구리빛 + e 눈동자)
const SIDE_A: Art = [
  "..............",
  "..........i.i.",
  "..h......hhhhh",
  ".haa....hffffh",
  ".haah..hffEeff",
  "..aah.hfffffbn",
  "...ahaaffffff.",
  "...afffPQPGfl.",
  "..hffffffffffl",
  ".hffffffffffl.",
  ".lalalalalala.",
  "..p.v....v.p..",
];
const SIDE_B = edit(SIDE_A, [
  [2, 11, "."], [4, 11, "."], [9, 11, "."], [11, 11, "."],
  [3, 11, "p"], [5, 11, "v"], [8, 11, "v"], [10, 11, "p"],
  // 꼬리 깃털 살랑
  [2, 2, "."], [1, 2, "h"], [1, 3, "a"], [3, 3, "h"],
]);
// 앉기: 곧게 앉아 꼬리를 앞발 쪽으로 감는다
const SIT: Art = [
  "..............",
  ".......i.i....",
  "......hhhhh...",
  ".....hffffh...",
  ".....hfEeff...",
  ".....hffffbn..",
  "...aaafffff...",
  "..haPQPQGfl...",
  "..hfffffffl...",
  "..hffffffffl..",
  "..hfffffffffl.",
  "aahalalappall.",
];
const SIT_BLINK = edit(SIT, [[7, 4, "q"], [8, 4, "q"]]);
/** 동작 4: 턱을 도도하게 들어 올린다 (머리 한 줄 위 · 눈 반쯤) · 5: 느린 눈 깜빡 + 꼬리 끝 살랑 */
const ACT_UP: Art = [
  ".......i.i....",
  "......hhhhh...",
  ".....hffffh...",
  ".....hfqqff...",
  ".....hffffbn..",
  ".....afffff...",
  "...aaafffff...",
  "..haPQPQGfl...",
  "..hfffffffl...",
  "..hffffffffl..",
  "..hfffffffffl.",
  "aahalalappall.",
];
const ACT_BLINK = edit(ACT_UP, [[0, 11, "."], [1, 11, "h"], [1, 10, "a"], [0, 10, "h"]]);

const PF_W = 12;
const PF_H = 11;
// 앞 12×11: 둥근 머리 · 양옆 낮게 벌어진 작은 귀 · 납작한 얼굴(구리빛 큰 눈 둘 · 코가 눈 바로 밑) · 볼 털 · U자로 늘어진 진주 목걸이 + 금 걸쇠 + 물방울 진주 둘 · 종 모양 털 자락
const FRONT_A: Art = [
  "..i......i..",
  ".hih.hh.hih.",
  ".hffffffffh.",
  "ahfEeffeEfha",
  "afbffnnffbfa",
  "aaffffffffaa",
  ".aPQffffQPa.",
  "aafQPGGPQfaa",
  "affffPPffffa",
  ".lalalalala.",
  "..p.v..v.p..",
];
const FRONT_B = edit(FRONT_A, [[2, 10, "."], [3, 10, "p"], [9, 10, "."], [8, 10, "p"], [4, 10, "."], [5, 10, "v"], [7, 10, "."], [6, 10, "v"]]);
const FRONT_SIT: Art = [
  "..i......i..",
  ".hih.hh.hih.",
  ".hffffffffh.",
  "ahfEeffeEfha",
  "afbffnnffbfa",
  "aaffffffffaa",
  ".aPQffffQPa.",
  "aafQPGGPQfaa",
  "fffffPPfffff",
  "fffffffffffl",
  "lalalppalala",
];
const FRONT_SIT_BLINK = edit(FRONT_SIT, [[3, 3, "q"], [4, 3, "q"], [7, 3, "q"], [8, 3, "q"]]);
// 뒤: 뒤통수 · 작은 귀 · 목 뒤 진주 줄과 금 걸쇠 · 등에 흐르는 털 결 · 오른쪽으로 솟은 꼬리 깃털
const BACK_A: Art = [
  "..h......h..",
  ".hhh.hh.hhh.",
  ".hffffffffh.",
  "ahffffffffha",
  "affffffffffa",
  ".aQPffffPQa.",
  ".affQGGQffah",
  "aaffflfffhaa",
  "afffflffhaa.",
  ".lalalalaaa.",
  "..p.v..v.p..",
];
const BACK_B = edit(BACK_A, [[2, 10, "."], [3, 10, "p"], [9, 10, "."], [8, 10, "p"], [4, 10, "."], [5, 10, "v"], [7, 10, "."], [6, 10, "v"]]);
const BACK_SIT: Art = [
  "..h......h..",
  ".hhh.hh.hhh.",
  ".hffffffffh.",
  "ahffffffffha",
  "affffffffffa",
  ".aQPffffPQa.",
  ".affQGGQffah",
  "aaffflfffhaa",
  "affffflffhaa",
  "ffffffflfhaa",
  "lalalalalaaa",
];
const BACK_SIT_TAIL = edit(BACK_SIT, [[11, 6, "."], [11, 7, "h"], [10, 6, "a"]]);

export const PER_PAL: Pal = {
  f: 0xf4e6cc, // 샴페인 크림 털
  h: 0xfff8ea, // 털끝 빛
  l: 0xd8bf98, // 그늘 결
  a: 0xe6d0ae, // 갈기·꼬리 깃털 결
  v: 0xd4bc96,
  p: 0xf6ead6,
  i: 0xf0b4a8, // 귀 속
  E: 0xe0902a, // 구리빛 눈
  e: 0x2a1a10, // 눈동자
  q: 0x8a6a4c, // 감은 눈
  n: 0xe88a96, // 코
  b: 0xf4c0b8, // 볼
  P: 0xfffaf4, // 진주
  Q: 0xbcb2d4, // 진주 그늘 (라일락 — 크림 털에서 진주가 갈리게)
  G: 0xf6c83c, // 금 걸쇠
};
export const PER_LINE = 0x6a4e38;
export const PER_PAD = 2;
export const PER_FRAME_W = PER_W + PER_PAD * 2;
export const PER_FRAME_H = PER_H + PER_PAD;
export const PER_FRAMES = 14;
function placeFourPer(a: Art): Art {
  const ox = Math.floor((PER_W - PF_W) / 2);
  const oy = PER_H - PF_H;
  const rows: string[] = Array(PER_H).fill(".".repeat(PER_W));
  a.forEach((r, y) => {
    if (r.length !== PF_W) throw new Error(`앞뒤 지도 폭 ${r.length}: ${r}`);
    rows[y + oy] = ".".repeat(ox) + r + ".".repeat(PER_W - ox - PF_W);
  });
  return rows;
}
export function persianSheet(): Grid {
  const arts: Art[] = [SIDE_A, SIDE_B, SIT, SIT_BLINK, ACT_UP, ACT_BLINK, ...[FRONT_A, FRONT_B, FRONT_SIT, FRONT_SIT_BLINK, BACK_A, BACK_B, BACK_SIT, BACK_SIT_TAIL].map(placeFourPer)];
  for (const a of arts) if (a.length !== PER_H || a.some((r) => r.length !== PER_W)) throw new Error(`페르시안 지도 크기\n${a.join("\n")}`);
  const W = PER_FRAME_W;
  const H = PER_FRAME_H;
  const g = new Grid(W * arts.length, H);
  arts.forEach((a, f) => {
    const one = new Grid(W, H);
    paint(one, a, PER_PAL, PER_PAD, PER_PAD);
    one.outline(PER_LINE, false, 220);
    g.draw(one, f * W, 0);
  });
  return g;
}

// ════════════ 게임 연결 ════════════

export const SELECT_PET_ART = {
  pbSelMaltese: {
    w: MAL_FRAME_W,
    h: MAL_FRAME_H,
    frames: MAL_FRAMES,
    build: malteseSheet,
  },
  // 11/29 2차 진주 목걸이 페르시안
  pbSelPersian: { w: PER_FRAME_W, h: PER_FRAME_H, frames: PER_FRAMES, build: persianSheet },
  // 금빛 갈기 백마 (기본 10장 + 옆 멈춤 4장). 시안 그림이 이미 칸 안 1px 여유라 여백은 더하지 않는다
  mountHorse: mountArtDef("horse", {}),
} as const;

/** 타는 펫의 멈춤·동작 프레임 (기본 10장 뒤: 서기 · 깜빡 · 끄덕 둘) */
const H_IDLE = [MOUNT_FRAMES, MOUNT_FRAMES, MOUNT_FRAMES, MOUNT_FRAMES + 1] as const;
const H_ACT = [MOUNT_FRAMES + 2, MOUNT_FRAMES + 3, MOUNT_FRAMES + 2, MOUNT_FRAMES + 3, MOUNT_FRAMES + 2] as const;

/** 아이템 → 연출 (cosmeticFx COSMETIC_FX에 섞인다). 걸음 빠르기·거리는 퇴근 강아지·달빛 사슴과 같다 */
export const SELECT_PET_FX = {
  ns_maltese: {
    kind: "pet",
    art: "pbSelMaltese",
    hover: 0,
    far: 1.8,
    dirs: BREED_DIRS,
    fps: 8,
    idleFps: 2,
    pose: {
      idle: [2, 2, 3, 2],
      act: [4, 4, 5, 5, 5, 4],
      actMs: 260,
      every: 7000,
    },
  },
  // 11/29 2차: 고양이 걸음(fps 7)·멈춤(1.5) · 주인과 한 발짝(말티즈와 같은 1.8) · 가끔 턱 들기 → 느린 깜빡·꼬리
  ns_persian: {
    kind: "pet",
    art: "pbSelPersian",
    hover: 0,
    far: 1.8,
    dirs: BREED_DIRS,
    fps: 7,
    idleFps: 1.5,
    pose: { idle: [2, 2, 3, 2], act: [4, 4, 4, 5, 5, 4], actMs: 320, every: 8000 },
  },
  ns_horse: {
    kind: "pet",
    art: "mountHorse",
    hover: 0,
    fps: 7,
    idleFps: 1.5,
    mount: "horse",
    far: 1.9,
    pose: { idle: H_IDLE, act: H_ACT, actMs: 260, every: 8000 },
  },
} satisfies Record<string, FxSpec>;

/** 말티즈·페르시안 아이콘 16×16: 앞을 보고 앉은 모습(프레임 8)을 가운데·아래에. 해당 없으면 null (백마는 cosmeticFx가 옆모습을 줄여 담는다) */
export function selectPetIconGrid(id: string): Grid | null {
  if (id !== "ns_maltese" && id !== "ns_persian") return null;
  const per = id === "ns_persian";
  const src = per ? persianSheet() : malteseSheet();
  const frame = BREED_DIRS.down.rest[0];
  const W = per ? PER_FRAME_W : MAL_FRAME_W;
  const H = per ? PER_FRAME_H : MAL_FRAME_H;
  // 위 여백 2줄은 빼고 담는다
  const g = new Grid(16, 16);
  const ox = Math.floor((16 - W) / 2);
  const oy = 16 - H;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const v = src.px[j * src.w + frame * W + i];
      const tx = ox + i;
      const ty = oy + j;
      if ((v & 255) === 0 || tx < 0 || ty < 0 || tx >= 16 || ty >= 16) continue;
      g.px[ty * 16 + tx] = v;
    }
  return g;
}
