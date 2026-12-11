import { Grid, mix, type Color } from "../sprites/pixel";
import { pick, RAMP, toneOutline } from "./seaArt";
import { padded, type SeaPad } from "./seaPad";
import { SEA_TEX_PREFIX } from "./seaTypes";

// 12/10 달물결 포구 바베큐 그릴 그림 (코드로 그리는 1배 도트 — 포구 그림 규칙: 파스텔, 제 색 테두리, 원점 바닥 가운데).
// 캠핑장 그릴(검은 드럼 반쪽 + 석쇠 + 숯)을 바닷가 톤으로: 민트 칠한 드럼 그릴 + 석쇠 위 새우 꼬치·가리비·옥수수 + 빨간 숯,
// 옆 나무 선반(소스병·집게), 모래에 꽂은 민트·흰 줄무늬 파라솔(굽는 사람 쪽 그늘). 밤엔 숯·석쇠가 밝아지는 빛 겹(ADD)을 따로.
// 이름이 "sea-grill"이라 겨울판은 파라솔 갓에만 눈, 크리스마스판은 갓 끝 술에 전구 줄 (SeaConceptDecor skinOf "grill").

const P = SEA_TEX_PREFIX;
export const SEA_GRILL_TEX = {
  grill: `${P}grill`,
  lit: `${P}grillLit`,
  smoke: (v: number) => `${P}grillSmoke${v}`,
} as const;

/** 그린 그림 크기 (여백 빼고) · 둘레 여백 */
export const GRILL_ART_W = 46;
export const GRILL_ART_H = 52;
export const GRILL_PAD: SeaPad = { x: 2, top: 3, bottom: 0 };
/** 받침 바닥 가운데 (그림 원점 — 맵 자리 x·y) */
const CX = GRILL_ART_W / 2;
const BASE = GRILL_ART_H - 2;
/** 파라솔 기둥 x · 갓 가운데 · 갓 반폭 · 갓 아래 끝 줄 */
const POLE_X = 16;
const UMB_R = 13.5;
const UMB_TOP = 2;
const UMB_BOT = 15;
/** 드럼 가운데 x · 석쇠 줄 y · 드럼 반폭 */
const DRUM_X = 23;
const RIM_Y = 31;
const DRUM_R = 11;

/** 맵 자리(받침 바닥 가운데) 기준 숯불 자리 (빛·김이 나오는 곳) */
export const GRILL_COALS = { dx: DRUM_X - CX, dy: RIM_Y - BASE - 1 } as const;
/** 그림 원점(0.5, 1)을 맵 자리에 맞출 때 그림 아래 그림자 줄만큼 내리는 값 (SeaMap prop lift와 같은 뜻) */
export const GRILL_LIFT = 2;
/** 크리스마스 전구 줄: 갓 끝 술 왼쪽 → 오른쪽 (텍스처 좌표 — 여백 포함) */
export const GRILL_FRINGE = {
  a: { x: POLE_X - 12 + GRILL_PAD.x, y: UMB_BOT + 1 + GRILL_PAD.top },
  b: { x: POLE_X + 12 + GRILL_PAD.x, y: UMB_BOT + 1 + GRILL_PAD.top },
} as const;
/** 겨울판 눈은 이 줄 위(파라솔 갓)만 — 석쇠 위 음식·뜨거운 드럼엔 쌓이지 않게 (텍스처 좌표) */
export const GRILL_SNOW_MAX_Y = UMB_BOT + 2 + GRILL_PAD.top;

const TEAL = [0xa8e4e4, 0x7cd0d2, 0x56b6c0, 0x3d97a6, 0x2c7889] as const;
const STEEL = [0xd8dde0, 0xaeb5bb, 0x868e96, 0x5e666e] as const;
const COAL = { bed: 0x5a2418, ember: 0xd8502a, hot: 0xff8a30, glow: 0xffc860 } as const;

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}

/** 바닥 그림자 (반투명 — 테두리를 두르기 전에 그리면 테두리가 생겨서 마지막에) */
function groundShadow(g: Grid, cx: number, cy: number, rx: number, ry: number, a: number): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d <= 1 && !g.filled(x, y)) g.set(x, y, 0x3e4060, Math.round(a * (1 - d * 0.5)));
    }
}

/** 파라솔 (그릴 받침에 꽂은 기둥 + 민트·흰 여섯 쪽 갓 + 물결 술 + 꼭지). 기둥은 드럼 뒤로 내려가 가로대에 물린다 */
function parasol(g: Grid): void {
  for (let y = UMB_BOT; y <= 45; y++) {
    g.set(POLE_X - 1, y, RAMP.wall[1]);
    g.set(POLE_X, y, RAMP.wall[3]);
  }
  // 갓: 위가 둥근 반원, 여섯 쪽 줄무늬 (민트 · 흰색), 빛은 왼쪽 위
  for (let y = UMB_TOP; y <= UMB_BOT; y++)
    for (let x = POLE_X - 14; x <= POLE_X + 14; x++) {
      const dx = (x + 0.5 - POLE_X) / UMB_R;
      const dy = (y - UMB_BOT) / (UMB_BOT - UMB_TOP + 1);
      if (dx * dx + dy * dy > 1) continue;
      const seg = Math.floor(((Math.atan2(dy, dx) + Math.PI) / Math.PI) * 6) % 2;
      const light = 1 - (dx * -0.45 + dy * -0.55 + 0.45);
      g.set(x, y, seg ? pick(RAMP.roofM, 0.1 + light * 0.6, x, y) : pick(RAMP.wall, 0.05 + light * 0.45, x, y));
    }
  // 갓 아래 그늘 줄 (갓 안쪽이 살짝 보여요) + 물결 술 (네 칸마다 둥글게 처진 끝, 쪽 색 번갈아)
  for (let x = POLE_X - 13; x <= POLE_X + 13; x++) if (g.filled(x, UMB_BOT)) g.set(x, UMB_BOT, mix(g.get(x, UMB_BOT) >>> 8, 0x3a5a5a, 0.2));
  for (let x = POLE_X - 12; x <= POLE_X + 12; x++) {
    const k = (x - (POLE_X - 12)) % 4;
    const band = Math.floor((x - (POLE_X - 12)) / 4) % 2;
    if (k === 1 || k === 2) g.set(x, UMB_BOT + 1, band ? RAMP.roofM[3] : RAMP.wall[3]);
  }
  // 꼭지
  g.rect(POLE_X - 1, UMB_TOP - 2, 2, 2, RAMP.wood[2]);
  g.set(POLE_X - 1, UMB_TOP - 2, RAMP.wood[0]);
}

/** 드럼 그릴 (민트 칠 반쪽 드럼 + 앞 물결 띠 + 다리 셋 + 손잡이 + 옆 선반) */
function grill(g: Grid): void {
  const x0 = DRUM_X - DRUM_R;
  const x1 = DRUM_X + DRUM_R;
  // 다리 (앞 둘은 벌어지고 뒤 하나는 가운데) · 가로대
  line(g, DRUM_X, 37, DRUM_X, 46, STEEL[3]);
  line(g, x0 + 2, 37, x0, BASE - 1, STEEL[2]);
  line(g, x1 - 2, 37, x1, BASE - 1, STEEL[3]);
  g.hline(x0 + 1, x1 - 1, 45, STEEL[2]);
  g.set(x0, BASE - 1, STEEL[3]);
  g.set(x1, BASE - 1, STEEL[3]);
  // 몸통: 앞에서 본 반쪽 드럼 (위 입구 타원 + 둥근 밑)
  for (let y = RIM_Y; y <= RIM_Y + 8; y++)
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - DRUM_X) / (DRUM_R + 0.5);
      const bottom = RIM_Y + 5 + Math.sqrt(Math.max(0, 1 - dx * dx)) * 3.2;
      if (y > bottom) continue;
      // 둥근 몸통 빛 (왼쪽 밝고 오른쪽·아래 그늘)
      const v = 0.18 + (dx + 1) * 0.32 + (y - RIM_Y) * 0.045;
      g.set(x, y, pick(TEAL, Math.min(1, v), x, y));
    }
  // 앞 물결 띠 (흰 물결 한 줄 — 포구 매점·자판기와 같은 물결)
  for (let x = x0 + 2; x <= x1 - 2; x++) g.set(x, RIM_Y + 4 + (x % 4 === 0 ? -1 : x % 4 === 2 ? 1 : 0), x % 4 === 0 ? 0xffffff : 0xe8f8f6);
  // 입구 테 (위 타원 — 앞 테 밝게)
  for (let x = x0; x <= x1; x++) {
    const dx = (x + 0.5 - DRUM_X) / (DRUM_R + 0.5);
    const h = Math.sqrt(Math.max(0, 1 - dx * dx)) * 2.6;
    g.set(x, Math.round(RIM_Y - h), TEAL[2]);
    g.set(x, Math.round(RIM_Y + h * 0.5), TEAL[0]);
  }
  // 숯 바닥 (입구 안쪽 타원) + 불씨
  for (let y = RIM_Y - 2; y <= RIM_Y; y++)
    for (let x = x0 + 1; x <= x1 - 1; x++) {
      const dx = (x + 0.5 - DRUM_X) / (DRUM_R - 0.8);
      const dy = (y + 0.5 - (RIM_Y - 0.6)) / 1.9;
      if (dx * dx + dy * dy <= 1) g.set(x, y, COAL.bed);
    }
  for (const [x, y, c] of [
    [x0 + 3, RIM_Y - 1, COAL.ember],
    [x0 + 6, RIM_Y, COAL.hot],
    [x0 + 9, RIM_Y - 1, COAL.ember],
    [x0 + 12, RIM_Y, COAL.hot],
    [x0 + 15, RIM_Y - 1, COAL.glow],
    [x0 + 17, RIM_Y, COAL.ember],
    [x0 + 11, RIM_Y - 2, COAL.ember],
  ] as const)
    g.set(x, y, c);
  // 석쇠 (가로 테 + 세로 살)
  g.hline(x0 + 1, x1 - 1, RIM_Y - 1, STEEL[1]);
  for (let x = x0 + 2; x <= x1 - 2; x += 2) {
    g.set(x, RIM_Y - 2, STEEL[2]);
    g.set(x, RIM_Y, STEEL[3]);
  }
  // 왼쪽 손잡이
  g.rect(x0 - 2, RIM_Y + 1, 2, 2, STEEL[3]);
  g.set(x0 - 2, RIM_Y + 1, STEEL[1]);
  // 옆 선반 (받침대 + 나무 판 + 소스병 + 집게)
  line(g, x1, RIM_Y + 6, x1 + 4, RIM_Y + 3, STEEL[3]);
  g.hline(x1 + 1, GRILL_ART_W - 2, RIM_Y + 2, RAMP.wood[1]);
  g.hline(x1 + 1, GRILL_ART_W - 2, RIM_Y + 3, RAMP.wood[3]);
  g.set(x1 + 1, RIM_Y + 2, RAMP.wood[0]);
  // 소스병 (빨간 병 · 흰 뚜껑 · 노란 띠)
  const bx = GRILL_ART_W - 4;
  g.rect(bx, RIM_Y - 3, 2, 5, 0xe0503e);
  g.set(bx, RIM_Y - 3, 0xff8a70);
  g.set(bx, RIM_Y - 1, 0xffd060);
  g.set(bx + 1, RIM_Y - 1, 0xf0b040);
  g.rect(bx, RIM_Y - 5, 2, 2, 0xfafaf6);
  // 소금 통 (작은 흰 통)
  g.rect(x1 + 2, RIM_Y, 2, 2, 0xf4f4f0);
  g.set(x1 + 2, RIM_Y, 0xffffff);
  // 집게 (선반 앞에 걸려 있다)
  g.vline(x1 + 6, RIM_Y + 4, RIM_Y + 7, STEEL[1]);
  g.vline(x1 + 7, RIM_Y + 4, RIM_Y + 8, STEEL[2]);
}

/** 석쇠 위 음식: 새우 꼬치 · 가리비 · 옥수수 */
function food(g: Grid): void {
  const y = RIM_Y - 3;
  // 새우 꼬치 (나무 꼬치 + 등이 굽은 새우 셋 — 주황 몸 · 밝은 배 · 붉은 꼬리)
  line(g, DRUM_X - 10, y + 1, DRUM_X - 1, y - 1, 0xc8a070);
  for (const x of [DRUM_X - 9, DRUM_X - 6, DRUM_X - 3]) {
    g.set(x, y - 1, 0xf6a07e);
    g.set(x + 1, y - 1, 0xf08262);
    g.set(x + 1, y, 0xe8684a);
    g.set(x, y, 0xffd2b4);
    g.set(x - 1, y, 0xd84e34);
  }
  // 가리비 (크림색 부채 + 결 줄)
  const px = DRUM_X + 1;
  g.hline(px, px + 3, y, 0xf6e2c4);
  g.hline(px + 1, px + 2, y - 1, 0xfff0d8);
  g.set(px, y + 1, 0xe8c8a0);
  g.set(px + 3, y + 1, 0xe8c8a0);
  g.set(px + 1, y + 1, 0xd8a878);
  g.set(px + 2, y + 1, 0xf0d0a8);
  // 옥수수 (노란 알 + 그을린 줄 + 초록 껍질 끝)
  const cx = DRUM_X + 6;
  g.hline(cx, cx + 4, y, 0xf4d050);
  g.hline(cx, cx + 4, y + 1, 0xe0b030);
  g.set(cx + 1, y, 0xb88a28);
  g.set(cx + 3, y + 1, 0x9a6a20);
  g.set(cx + 5, y, 0x8ac060);
  g.set(cx + 5, y + 1, 0x6aa048);
}

/** 바베큐 그릴 + 파라솔 (낮 그림 — 밤 불빛은 grillLitArt를 겹쳐요) */
export function seaGrillArt(): Grid {
  const g = padded(GRILL_ART_W, GRILL_ART_H, GRILL_PAD);
  parasol(g);
  grill(g);
  food(g);
  toneOutline(g);
  groundShadow(g, CX + 1, BASE + 0.5, 18, 1.6, 64);
  return g.done();
}

/** 밤 불빛: 숯·석쇠 사이로 새는 불빛 + 드럼 앞 테·음식에 비친 빛 (ADD로 겹쳐요). seaGrillArt와 같은 크기·여백 */
export function seaGrillLitArt(): Grid {
  const g = padded(GRILL_ART_W, GRILL_ART_H, GRILL_PAD);
  for (let y = RIM_Y - 2; y <= RIM_Y; y++)
    for (let x = DRUM_X - 9; x <= DRUM_X + 9; x++) {
      const dx = (x + 0.5 - DRUM_X) / 9.2;
      const dy = (y + 0.5 - (RIM_Y - 0.6)) / 1.9;
      if (dx * dx + dy * dy <= 1) g.set(x, y, (x + y) % 3 === 0 ? 0xffb050 : 0xc8501c);
    }
  // 음식 아랫면·석쇠에 비친 불빛
  for (let x = DRUM_X - 9; x <= DRUM_X + 10; x++) g.set(x, RIM_Y - 2, 0x6a3010);
  // 드럼 앞 테 (입구 아래 테가 불에 붉게)
  for (let x = DRUM_X - 9; x <= DRUM_X + 9; x++) g.set(x, RIM_Y + 1, 0x3a1808);
  // 파라솔 갓 아래쪽이 살짝 (굽는 쪽 절반)
  for (let x = POLE_X + 2; x <= POLE_X + 11; x++) g.set(x, UMB_BOT, 0x2a1406);
  return g.done();
}

/** 김 한 줌 (회백색 둥근 덩어리 — 캠핑장 그릴 김과 같은 빛, 크림빛 모래 위에서도 보이게 가장자리를 조금 짙게. v 0 작게 · 1 크게) */
export function seaGrillSmokeArt(v: number): Grid {
  const r = v ? 4.2 : 3.2;
  const n = Math.ceil(r * 2) + 2;
  const g = new Grid(n, n);
  const c = n / 2;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / r;
      if (d > 1) continue;
      // 빛은 왼쪽 위 (밝은 속 · 회색 가장자리)
      const lit = Math.hypot(x + 0.5 - (c - r * 0.3), y + 0.5 - (c - r * 0.3)) / r;
      g.set(x, y, lit < 0.45 ? 0xf2f0ec : lit < 0.85 ? 0xd8d6d2 : 0xbcbcbc, Math.round(200 - d * 60));
    }
  return g;
}

/** 맵 텍스처 목록 (SeaMap forEachSeaTexture가 부른다 — seaSpriteEdge.test도 같은 목록) */
export function forEachSeaGrillTexture(tex: (key: string, build: () => Grid) => void): void {
  tex(SEA_GRILL_TEX.grill, seaGrillArt);
  tex(SEA_GRILL_TEX.lit, seaGrillLitArt);
  tex(SEA_GRILL_TEX.smoke(0), () => seaGrillSmokeArt(0));
  tex(SEA_GRILL_TEX.smoke(1), () => seaGrillSmokeArt(1));
}
