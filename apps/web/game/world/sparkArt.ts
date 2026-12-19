import { buildAvatarSheetGrid } from "../sprites/avatarCore";
import { Grid, type Color } from "../sprites/pixel";

// 12/17 「반짝 공방」 반짝 씨 그림 (Phaser 없이 — SparkView가 캔버스로 굽고, spark.test가 node에서 같은 그리드를 본다).
//  청록 후드 유령(아바타 시트 앞모습 숨쉬기 2장)에 반짝이 앞치마·오른눈 작업용 루페·후드 끝 별 핀을 칠하고,
//  왼손엔 끝이 빛나는 반짝 붓, 오른쪽엔 말풍선 견본 세 장을 꽂은 작은 진열 이젤. 정면 1장 + 숨쉬기 (4방향 없음).

export const SPARK_FW = 40;
export const SPARK_FH = 30;
/** 발 기준 원점 (그림 아래 가운데) */
export const SPARK_ORIGIN_Y = 29 / 30;
/** 몸 시트 색 — 다른 유령(분홍 기본·관리인 남색 모자)과 한눈에 갈리게 청록 */
export const SPARK_BODY_COLOR = "#5cc8bd";

const OX = 10; // 몸 20×28을 프레임 안에 놓는 자리
const OY = 2;
const OUT: Color = 0x272331; // 소품 테두리

const C = {
  apron: 0xfbe3ef,
  apronShade: 0xe9bcd6,
  strap: 0xf6c9de,
  pocket: 0xd99ac0,
  glit: [0xffd84a, 0x7fe3ff, 0xff7fc0, 0xc9a2ff] as const,
  rim: 0xe8c25a,
  rimDark: 0xa8822f,
  lens: 0xbfefff,
  star: 0xffe27a,
  wood: 0x9a6a3e,
  woodDark: 0x6e4726,
  handle: 0x7a4b2a,
  ferrule: 0xd8dde6,
  tip: 0xff8fd0,
  glow: 0xfff3a8,
  board: 0xf7f1e3,
  bubble: [0xff9ccf, 0x8fe1ff, 0xffd96a] as const,
} as const;

const opaque = (v: number) => (v & 255) > 0;
const rgb = (v: number) => v >>> 8;

/** 반짝 씨 두 장 (숨쉬기). 각 SPARK_FW×SPARK_FH */
export function sparkFrames(): Grid[] {
  const sheet = buildAvatarSheetGrid(SPARK_BODY_COLOR, [], "hood");
  return [0, 1].map((col) => {
    const body = new Grid(20, 28);
    for (let y = 0; y < 28; y++) for (let x = 0; x < 20; x++) body.px[y * 20 + x] = sheet.get(col * 20 + x, y);
    dressBody(body);
    const g = new Grid(SPARK_FW, SPARK_FH);
    drawEasel(g);
    g.draw(body, OX, OY);
    drawBrush(g, col);
    return g;
  });
}

/** 몸 위에 칠하기 (실루엣 안 — 외곽선은 건드리지 않는다) */
function dressBody(b: Grid): void {
  // 몸 외곽선 색 (몸 색마다 다르다): 맨 위 줄 첫 칸
  let edge = -1;
  for (let i = 0; i < b.px.length && edge < 0; i++) if (opaque(b.px[i])) edge = rgb(b.px[i]);
  const inside = (x: number, y: number) => opaque(b.get(x, y)) && rgb(b.get(x, y)) !== edge;
  const lum = (x: number, y: number) => {
    const c = rgb(b.get(x, y));
    return ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
  };
  // 얼굴(가장 어두운 안쪽 칸)과 눈 찾기
  let faceBottom = -1;
  const eyes: { x: number; y: number }[] = [];
  for (let y = 8; y < 22; y++)
    for (let x = 3; x < 17; x++) {
      if (!inside(x, y)) continue;
      if (lum(x, y) < 40) faceBottom = Math.max(faceBottom, y);
      else if (lum(x, y) > 200 && inside(x - 1, y) && inside(x + 1, y) && lum(x - 1, y) < 40 && lum(x + 1, y) < 40) eyes.push({ x, y });
    }
  if (faceBottom < 0) faceBottom = 18;
  const put = (x: number, y: number, c: Color) => {
    if (inside(x, y)) b.set(x, y, c);
  };
  // 작업용 루페: 오른눈(화면 오른쪽)에 금테 동그란 렌즈, 왼눈엔 얇은 금테 윗줄, 사이 다리
  eyes.sort((p, q) => p.x - q.x);
  const L = eyes[0];
  const R = eyes[eyes.length - 1];
  if (L && R && R.x > L.x) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        put(R.x + dx, R.y + dy, Math.abs(dx) + Math.abs(dy) === 2 ? C.rimDark : dy === 1 ? C.rimDark : C.rim);
      }
    put(R.x + 2, R.y, C.rim); // 렌즈 대롱이 앞으로 살짝
    b.set(R.x, R.y, C.lens);
    put(L.x - 1, L.y - 1, C.rim);
    put(L.x, L.y - 1, C.rim);
    put(L.x + 1, L.y - 1, C.rim);
    for (let x = L.x + 1; x < R.x - 1; x++) put(x, L.y - 1, C.rimDark);
  }
  // 후드 끝 별 핀 (맨 위에서 둘째 줄의 가장 오른쪽 안쪽 칸)
  for (let y = 0; y < 28; y++) {
    let hit = false;
    for (let x = 19; x >= 0 && !hit; x--)
      if (inside(x, y)) {
        b.set(x, y, C.star);
        hit = true;
      }
    if (hit) break;
  }
  // 반짝이 앞치마: 목깃 줄에 끈, 그 아래 몸통 전부 (다리 위까지)
  const collar = faceBottom + 2;
  const edges = (y: number) => {
    let l = -1,
      r = -1;
    for (let x = 0; x < 20; x++)
      if (inside(x, y)) {
        if (l < 0) l = x;
        r = x;
      }
    return [l, r] as const;
  };
  {
    const [l, r] = edges(collar);
    put(l + 2, collar, C.strap);
    put(r - 2, collar, C.strap);
  }
  let k = 0;
  for (let y = collar + 1; y < 28; y++) {
    const [l, r] = edges(y);
    if (l < 0 || r - l < 8) break; // 다리부터는 앞치마 아님
    const a = l + 2;
    const z = r - 2;
    for (let x = a; x <= z; x++) put(x, y, x === a || x === z ? C.apronShade : C.apron);
    // 가운데 주머니 (둘째 줄)
    if (y === collar + 2) {
      const m = (a + z) >> 1;
      put(m - 1, y, C.pocket);
      put(m, y, C.pocket);
      put(m + 1, y, C.pocket);
    }
    // 반짝이 점 (줄마다 다른 자리)
    const gx = a + 1 + ((y * 5 + 1) % Math.max(1, z - a - 1));
    if (y !== collar + 2) put(gx, y, C.glit[k++ % C.glit.length]);
  }
}

/** 왼손(화면 왼쪽) 반짝 붓: 나무 손잡이 대각선 + 은빛 쇠테 + 분홍 붓끝, 끝이 노랗게 반짝 (숨쉬기 따라 1px) */
function drawBrush(g: Grid, f: number): void {
  const bx = OX + 3;
  const by = OY + 22 - f;
  g.set(bx, by, C.handle);
  g.set(bx - 1, by - 1, C.handle);
  g.set(bx - 2, by - 2, C.handle);
  g.set(bx - 3, by - 3, C.ferrule);
  g.set(bx - 4, by - 4, C.tip);
  g.set(bx - 5, by - 5, C.tip);
  g.set(bx - 4, by - 5, C.tip);
  // 붓끝 반짝 (작은 십자)
  const sx = bx - 6;
  const sy = by - 8;
  g.set(sx, sy, C.glow);
  g.set(sx - 1, sy, f ? C.glow : C.tip);
  g.set(sx + 1, sy, f ? C.glow : C.tip);
  g.set(sx, sy - 1, f ? C.tip : C.glow);
  g.set(sx, sy + 1, f ? C.tip : C.glow);
}

/** 오른쪽 진열 이젤: 나무 다리 셋 + 하얀 판에 말풍선 견본 세 장 (분홍·하늘·노랑) */
function drawEasel(g: Grid): void {
  const x0 = 30;
  const y0 = 17; // 판 위 끝 (반짝 씨 어깨 높이)
  // 다리
  for (let y = y0 + 7; y < SPARK_FH; y++) {
    const t = y - (y0 + 7);
    g.set(x0 + 1 - (t >> 2), y, C.woodDark);
    g.set(x0 + 7 + (t >> 2), y, C.woodDark);
  }
  g.vline(x0 + 4, y0 + 7, SPARK_FH - 2, C.wood);
  // 판
  g.rect(x0, y0, 9, 8, C.board);
  g.hline(x0, x0 + 8, y0 + 7, C.wood);
  // 말풍선 견본 (3×2 + 꼬리)
  const bub = (x: number, y: number, c: Color, tailRight: boolean) => {
    g.rect(x, y, 4, 2, c);
    g.set(tailRight ? x + 3 : x, y + 2, c);
  };
  bub(x0 + 1, y0 + 1, C.bubble[0], false);
  bub(x0 + 4, y0 + 2, C.bubble[1], true);
  bub(x0 + 2, y0 + 4, C.bubble[2], false);
  // 꼭대기 별 장식
  g.set(x0 + 4, y0 - 1, C.star);
  g.set(x0 + 5, y0 - 1, C.star);
  g.set(x0 + 4, y0 - 2, C.glow);
  // 판·다리 테두리
  const tmp = new Grid(SPARK_FW, SPARK_FH);
  tmp.px.set(g.px);
  tmp.outline(OUT);
  g.px.set(tmp.px);
}

/** 반짝 입자 자리 (발 기준, 몸 둘레·이젤 위) — SparkView가 시간에 따라 깜빡인다 */
export const SPARK_TWINKLES: readonly { dx: number; dy: number; ph: number; c: number }[] = [
  { dx: -12, dy: -21, ph: 0, c: 0xfff3a8 },
  { dx: 9, dy: -23, ph: 1.7, c: 0xff9ccf },
  { dx: 17, dy: -16, ph: 3.1, c: 0x8fe1ff },
  { dx: -14, dy: -9, ph: 4.4, c: 0xffd84a },
];
