import { SIGN_EAVE, SIGN_H, SIGN_LEG, SIGN_ROOF, SIGN_W } from "./signboardSpots";

// 12/17 맵 전광판 그림 (캔버스 — 기획 시안 스크립트 work/themes.js drawBoard를 옮김). 게임(SignboardView)·창 미리보기(components/signboard)가 같이 쓴다.
//  - 판 한 장: 차양(꼬마 전구 줄) · 틀(금빛 테) · 검은 LED 화면(점 무늬) · 아래 띠 · 다리 둘 · 그림자. 글씨 창은 비워 둔다
//  - 글씨 띠: 판보다 짧으면 가운데, 길면 같은 글을 창 폭 간격으로 두 번 이어 붙여 잘라 보며 민다 (좌우 여백 같게 — 판 안쪽 3px씩)
//  - 산 사람 띠: 「— 닉네임」 가운데
//  - 12/18 글씨는 LED 점 글꼴: Galmuri9(10px)를 월드 1px = 점 하나로 찍고(반투명 가장자리는 잘라 또렷하게), 점마다 밝은 노란 알 + 주황 번짐.
//    예전엔 Galmuri11을 캔버스 8px 크기로 줄여 그려 픽셀 맞춤(nearest)에서 획·자모가 빠지고 어둡게 보였다 (「ㅋ   ㅋㅋㅋ:」)
//  - 차양 꼬마 전구·귀퉁이 전구는 판과 따로 (drawSignBulbs 두 장을 번갈아 — 반짝임)
// 해상도: 월드 1px = 캔버스 SIGN_RES px (게임은 1/SIGN_RES 배율로 놓는다 — 확대해도 글씨가 또렷하게)

export const SIGN_RES = 3;
/** 판 그림 크기 (월드 px — 차양·그림자 포함) · 발(다리 아래 가운데)이 그림 왼쪽 위에서 떨어진 곳 */
export const SIGN_ART_W = SIGN_W + SIGN_EAVE * 2;
export const SIGN_ART_H = SIGN_ROOF + SIGN_H + SIGN_LEG + 1;
export const SIGN_ART_FOOT = { x: SIGN_W / 2 + SIGN_EAVE, y: SIGN_ROOF + SIGN_H + SIGN_LEG } as const;
/** LED 화면 (판 왼쪽 위 기준, 월드 px) · 글씨 창 (화면 안 좌우 3px 여백) */
export const SIGN_SCREEN = { x: 3, y: 3, w: SIGN_W - 6, h: SIGN_H - 9 } as const;
export const SIGN_PAD = 3;
export const SIGN_TEXT_WIN = { x: SIGN_SCREEN.x + SIGN_PAD, y: SIGN_SCREEN.y, w: SIGN_SCREEN.w - SIGN_PAD * 2, h: SIGN_SCREEN.h } as const;
/** 아래 띠 (산 사람) */
export const SIGN_BAND = { x: SIGN_SCREEN.x, y: SIGN_H - 6, w: SIGN_SCREEN.w, h: 4 } as const;
/** 끝과 처음 사이 (월드 px) — 12/18 창 폭만큼: 글 끝이 다 빠져나간 뒤에 처음이 들어온다 (16px일 땐 「ㅋ   ㅋㅋㅋ」처럼 끝·처음이 한 창에 같이 보여 글자 사이가 벌어진 것처럼 보였다) */
export const SIGN_GAP = SIGN_TEXT_WIN.w;
/** 흐르는 빠르기 (월드 px/초) */
export const SIGN_SPEED = 14;
export const SIGN_FONT = "Galmuri11";
/** LED 글꼴: Galmuri9 10px = 글자 높이 9점 (월드 1px = 점 하나) */
export const SIGN_LED_FONT = "Galmuri9";
const LED_PX = 10;
/** 글씨 창(17줄) 안 글자 바닥줄 — 9점 높이를 위아래 4줄씩 비워 가운데 */
const LED_BASE = 13;
const BAND_PX = 12;
/** 점 알 · 알 가운데 반짝 · 번짐 */
const INK = "#ffd84a";
const INK_HOT = "#fff6c4";
const INK_GLOW = "rgba(255,150,20,0.32)";

type Ctx = CanvasRenderingContext2D;
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

function canvas(w: number, h: number): { c: HTMLCanvasElement; x: Ctx } {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  return { c, x };
}

/** 판 한 장 (글씨 없이). u = 월드 1px의 캔버스 px */
export function drawSignFrame(u = SIGN_RES): HTMLCanvasElement {
  const { c, x } = canvas(SIGN_ART_W * u, SIGN_ART_H * u);
  const W = SIGN_W;
  const H = SIGN_H;
  const leg = SIGN_LEG;
  const ox = SIGN_EAVE;
  const oy = SIGN_ROOF;
  const q = (px: number, py: number, w: number, h: number, col: number, a = 1) => {
    x.globalAlpha = a;
    x.fillStyle = hex(col);
    x.fillRect((ox + px) * u, (oy + py) * u, w * u, h * u);
    x.globalAlpha = 1;
  };
  // 그림자
  q(4, H + leg - 2, W - 8, 3, 0x000000, 0.25);
  // 다리 둘 + 발판
  for (const lx of [10, W - 13]) {
    q(lx, H - 1, 3, leg + 1, 0x3a3a44);
    q(lx, H - 1, 1, leg + 1, 0x5a5a66);
  }
  q(8, H + leg - 2, 7, 2, 0x2a2a30);
  q(W - 15, H + leg - 2, 7, 2, 0x2a2a30);
  // 지붕 차양
  q(-2, -4, W + 4, 3, 0x7a2a2a);
  q(-2, -4, W + 4, 1, 0xb04a4a);
  for (let i = 0; i < W + 4; i += 6) q(i - 2, -1, 3, 1, 0x7a2a2a);
  // 틀
  q(0, 0, W, H, 0x2c2f3a);
  q(1, 1, W - 2, 1, 0x4a4e5e);
  q(0, 0, W, 1, 0xd8a84a);
  q(0, H - 1, W, 1, 0xd8a84a);
  // LED 화면 + 점 무늬
  const S = SIGN_SCREEN;
  q(S.x, S.y, S.w, S.h, 0x07080c);
  for (let i = 0; i < S.w; i += 2) for (let j = 0; j < S.h; j += 2) q(S.x + i, S.y + j, 1, 1, 0x141824);
  // 아래 띠
  q(SIGN_BAND.x, SIGN_BAND.y, SIGN_BAND.w, SIGN_BAND.h, 0x1a1c26);
  // 전구 소켓 (불은 drawSignBulbs가 위에 얹는다)
  for (let i = 2; i < W - 1; i += 5) q(i, -1, 1, 1, 0x3a1a1a);
  return c;
}

/** 12/18 밤 빛 층(가산)용 판 테두리 빛: 금빛 테 위·아래 줄과 LED 화면 둘레를 번지게 (판 그림과 같은 크기) */
export function drawSignRimGlow(u = SIGN_RES): HTMLCanvasElement {
  const { c, x } = canvas(SIGN_ART_W * u, SIGN_ART_H * u);
  const ox = SIGN_EAVE * u;
  const oy = SIGN_ROOF * u;
  x.filter = `blur(${u * 1.5}px)`;
  x.fillStyle = "#ffc860";
  x.fillRect(ox, oy, SIGN_W * u, u);
  x.fillRect(ox, oy + (SIGN_H - 1) * u, SIGN_W * u, u);
  x.fillRect(ox, oy, u, SIGN_H * u);
  x.fillRect(ox + (SIGN_W - 1) * u, oy, u, SIGN_H * u);
  x.fillStyle = "rgba(255,190,60,0.18)";
  const S = SIGN_SCREEN;
  x.fillRect(ox + S.x * u, oy + S.y * u, S.w * u, S.h * u);
  x.filter = "none";
  return c;
}

const BULB_COLORS = [0xffd25a, 0xff6a6a, 0x6ad8ff, 0x8aff8a];
const CORNERS = [
  [1, 1],
  [SIGN_W - 2, 1],
  [1, SIGN_H - 2],
  [SIGN_W - 2, SIGN_H - 2],
] as const;

/**
 * 12/18 차양 꼬마 전구 + 귀퉁이 전구 (판 그림과 같은 크기 · 같은 자리). phase 0/1을 번갈아 보이면 반짝인다:
 * 켜진 전구는 밝은 알 + 둘레 번짐, 꺼진 쪽은 어둑한 색 알. 귀퉁이 전구는 늘 켜짐 (phase에 따라 밝기만)
 */
export function drawSignBulbs(phase: 0 | 1, u = SIGN_RES): HTMLCanvasElement {
  const { c, x } = canvas(SIGN_ART_W * u, SIGN_ART_H * u);
  const ox = SIGN_EAVE;
  const oy = SIGN_ROOF;
  const dot = (px: number, py: number, col: number, on: boolean) => {
    const X = (ox + px) * u;
    const Y = (oy + py) * u;
    if (on) {
      x.globalAlpha = 0.35;
      x.fillStyle = hex(col);
      x.fillRect(X - u, Y - u, u * 3, u * 3);
      x.globalAlpha = 1;
      x.fillRect(X, Y, u, u);
      x.fillStyle = "#ffffff";
      x.fillRect(X, Y, Math.max(1, u - 2), Math.max(1, u - 2));
    } else {
      x.globalAlpha = 0.55;
      x.fillStyle = hex(col);
      x.fillRect(X, Y, u, u);
      x.globalAlpha = 1;
    }
  };
  for (let i = 2, k = 0; i < SIGN_W - 1; i += 5, k++) dot(i, -1, BULB_COLORS[k % 4], (k + phase) % 2 === 0);
  for (const [bx, by] of CORNERS) dot(bx, by, phase ? 0xfff2b0 : 0xffe080, true);
  return c;
}

function setFont(x: Ctx, px: number, font = SIGN_FONT): void {
  x.font = `${px}px ${font}, sans-serif`;
  x.textBaseline = "middle";
  x.textAlign = "left";
}

/** LED 점 무늬: 글씨 창 높이(17줄) × 글 폭(월드 px). 켜진 점 = 1 */
export function signLedBits(text: string): { w: number; h: number; bits: Uint8Array } {
  const h = SIGN_TEXT_WIN.h;
  const m = canvas(1, 1).x;
  m.font = `${LED_PX}px ${SIGN_LED_FONT}, sans-serif`;
  const w = Math.max(1, Math.ceil(m.measureText(text).width));
  const { x } = canvas(w + 2, h);
  x.font = m.font;
  x.textBaseline = "alphabetic";
  x.textAlign = "left";
  x.fillStyle = "#fff";
  x.fillText(text, 0, LED_BASE);
  const d = x.getImageData(0, 0, w, h).data;
  const bits = new Uint8Array(w * h);
  for (let i = 0; i < bits.length; i++) bits[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
  return { w, h, bits };
}

/** 글씨 폭 (캔버스 px — 월드 폭 × u) */
export function signTextWidth(text: string, u = SIGN_RES): number {
  return signLedBits(text).w * u;
}

/** 점 무늬를 캔버스에 찍는다 (ox = 월드 px). 번짐 먼저 다 깔고 알을 얹는다 */
function stampLed(x: Ctx, led: { w: number; h: number; bits: Uint8Array }, ox: number, u: number): void {
  const core = Math.max(1, u - 1);
  const hot = Math.max(1, core - 1);
  x.fillStyle = INK_GLOW;
  for (let j = 0; j < led.h; j++) for (let i = 0; i < led.w; i++) if (led.bits[j * led.w + i]) x.fillRect((ox + i) * u - 1, j * u - 1, core + 2, core + 2);
  x.fillStyle = INK;
  for (let j = 0; j < led.h; j++) for (let i = 0; i < led.w; i++) if (led.bits[j * led.w + i]) x.fillRect((ox + i) * u, j * u, core, core);
  x.fillStyle = INK_HOT;
  for (let j = 0; j < led.h; j++) for (let i = 0; i < led.w; i++) if (led.bits[j * led.w + i]) x.fillRect((ox + i) * u, j * u, hot, hot);
}

/**
 * 글씨 띠: 창보다 짧으면 창 폭 그대로 가운데 (loop 0), 길면 [글][간격][글] (loop = 글 폭 + 간격 — 잘라 보는 창을 0..loop로 민다).
 * 캔버스 px (월드 1px = u) · loop·win은 u의 배수 (점 단위로 민다)
 */
export function drawSignText(text: string, u = SIGN_RES): { canvas: HTMLCanvasElement; glow: HTMLCanvasElement; loop: number; win: number } {
  const winW = SIGN_TEXT_WIN.w;
  const led = signLedBits(text);
  const short = led.w <= winW;
  const { c, x } = canvas((short ? winW : led.w * 2 + SIGN_GAP) * u, led.h * u);
  if (short) stampLed(x, led, Math.floor((winW - led.w) / 2), u);
  else {
    stampLed(x, led, 0, u);
    stampLed(x, led, led.w + SIGN_GAP, u);
  }
  // 밤 빛 층(가산)용: 같은 글씨를 흐리게 번진 판
  const g = canvas(c.width, c.height);
  g.x.filter = `blur(${u}px)`;
  g.x.drawImage(c, 0, 0);
  g.x.filter = "none";
  g.x.globalAlpha = 0.6;
  g.x.drawImage(c, 0, 0);
  return { canvas: c, glow: g.c, loop: short ? 0 : (led.w + SIGN_GAP) * u, win: winW * u };
}

/** 산 사람 띠 글씨 (띠 폭, 가운데) */
export function drawSignBy(name: string, u = SIGN_RES): HTMLCanvasElement {
  const w = SIGN_BAND.w * u;
  const h = SIGN_BAND.h * u;
  const { c, x } = canvas(w, h);
  setFont(x, Math.round((BAND_PX * u) / SIGN_RES));
  x.textAlign = "center";
  x.fillStyle = "#bfe8ff";
  x.fillText(`— ${name}`, w / 2, h / 2 + u * 0.3, w - 2 * u);
  return c;
}
