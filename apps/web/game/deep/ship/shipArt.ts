import type * as Phaser from "phaser";
import { paintShipDecals } from "./shipProps";

// 12/5 침몰한 회사 유람선 그림 (코드로 그린 픽셀아트 — 판을 시작할 때 한 번 굽는다).
// 빛줄기와 부유물만 비치는 어둑한 바닷속 배 안: 1층 갑판(나무 데크·난간·구명튜브) · 2층 객실(복도 방문 201~206·둥근 창·보라 카펫) ·
// 3층 기관실(관·계기판·「2026 하반기 전원 워크숍」 현수막·철망 바닥·노랑 검정 띠, 소주병 놓인 회식 테이블).
// 판 크기 SHIP_W × SHIP_H (월드 px). 위 띠(벽)는 SHIP_TOP까지 — 걷는 곳은 그 아래.

// 12/6 운영자 「판이 화면 가운데 작은 상자로만 보인다 — 화면을 가득」: 판을 크게 (일반 사냥터처럼 카메라가 따라간다).
// 어떤 화면에서도 보이는 넓이(사냥 배율 2~4 — 가장 넓게 640×466)보다 커서 판 밖 검은 여백이 없다
export const SHIP_W = 960;
export const SHIP_H = 640;
export const SHIP_TOP = 76;
/** 처음 그린 판(576×352)의 자리를 새 판 크기로 늘린다 (꾸밈·기믹 자리) */
const OW = 576;
const OH = 352;
const sx = (x: number) => Math.round((x * SHIP_W) / OW);
const sy = (y: number) => Math.round(SHIP_TOP + ((y - SHIP_TOP) * (SHIP_H - SHIP_TOP)) / (OH - SHIP_TOP));
/** 다음 층 문 (위 벽 가운데) */
export const SHIP_DOOR = { x: SHIP_W / 2, y: SHIP_TOP, w: 44, h: 50 } as const;
/** 층마다 밸브 자리 (오른쪽 벽 쪽 관 끝) */
export const SHIP_VALVES = [
  { x: SHIP_W - 96, y: sy(236) },
  { x: 96, y: sy(252) },
  { x: SHIP_W - 104, y: sy(300) },
] as const;
/** 3층 회식 테이블 (그림만 — 밟고 지나간다) */
export const SHIP_TABLES = [
  { x: sx(110), y: sy(150) },
  { x: sx(470), y: sy(150) },
  { x: sx(150), y: sy(235) },
  { x: sx(430), y: sy(240) },
  { x: sx(120), y: sy(318) },
  { x: sx(460), y: sy(320) },
  { x: sx(290), y: sy(330) },
] as const;

/**
 * 12/5 2차 층 기믹 (기획서 「사원증 유령에서 열쇠, 잠긴 문, 새는 관·감전된 정수기 바닥 함정, 「성과급 보관실」 보물방」).
 *  - vault: 위 벽의 잠긴 「성과급 보관실」 문 (x — 가운데 다음 층 문과 밸브를 피해서)
 *  - pipes: 위 벽에서 새는 관 (x — 아래로 물줄기)
 *  - coolers: 감전된 정수기 (바닥 자리 — 둘레 물웅덩이가 감전된다)
 */
export const SHIP_GIMMICKS: readonly { vault: number; pipes: readonly number[]; coolers: readonly { x: number; y: number }[] }[] = [
  { vault: sx(196), pipes: [sx(420), sx(110)], coolers: [{ x: sx(170), y: sy(292) }, { x: sx(450), y: sy(200) }] },
  { vault: sx(160), pipes: [sx(240), sx(330), sx(500)], coolers: [{ x: sx(300), y: sy(300) }, { x: sx(90), y: sy(170) }] },
  { vault: sx(150), pipes: [sx(230), sx(392), sx(60)], coolers: [{ x: sx(300), y: sy(262) }, { x: sx(384), y: sy(186) }, { x: sx(520), y: sy(240) }] },
];
/** 보관실 문 크기 · 물줄기 길이·폭 · 감전 웅덩이 반지름 */
export const SHIP_VAULT_W = 40;
export const SHIP_VAULT_H = 46;
export const SHIP_JET_LEN = 140;
export const SHIP_JET_HALF = 9;
export const SHIP_ZAP_R = 26;

export const SHIP_TEX = {
  floor: (f: number) => `deep-ship-floor-${f}`,
  doorShut: "deep-ship-door-shut",
  doorOpen: "deep-ship-door-open",
  valve: "deep-ship-valve",
  table: "deep-ship-table",
  beam: "deep-ship-beam",
  mote: "deep-ship-mote",
  glow: "deep-ship-glow",
  tube: "deep-ship-tube",
  cup: "deep-ship-cup",
  bottle: "deep-ship-bottle",
  note: "deep-ship-note",
  vaultShut: "deep-ship-vault-shut",
  vaultOpen: "deep-ship-vault-open",
  key: "deep-ship-key",
  chest: "deep-ship-chest",
  pipe: "deep-ship-pipe",
  cooler: "deep-ship-cooler",
} as const;

type Ctx = CanvasRenderingContext2D;
const hex = (c: number, a = 1) => (a >= 1 ? `#${c.toString(16).padStart(6, "0")}` : `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`);
const R = (c: Ctx, x: number, y: number, w: number, h: number, col: number, a = 1) => {
  c.fillStyle = hex(col, a);
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
/** 결정적 해시 0..1 */
const H = (x: number, y: number, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  return [cv, c];
}
function ring(c: Ctx, cx: number, cy: number, r0: number, r1: number, col: (a: number) => number) {
  for (let y = -r1; y <= r1; y++)
    for (let x = -r1; x <= r1; x++) {
      const d = Math.hypot(x, y);
      if (d <= r1 && d >= r0) R(c, cx + x, cy + y, 1, 1, col(Math.atan2(y, x)));
    }
}
function disc(c: Ctx, cx: number, cy: number, rx: number, ry: number, col: number, a = 1) {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
    R(c, cx - w, cy + y, w * 2 + 1, 1, col, a);
  }
}

/** 3×5 숫자 (방문 번호) */
const DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"];
function digits(c: Ctx, x: number, y: number, text: string, col: number) {
  [...text].forEach((ch, i) => {
    const d = DIG[Number(ch)] ?? DIG[0];
    for (let k = 0; k < 15; k++) if (d[k] === "1") R(c, x + i * 4 + (k % 3), y + Math.floor(k / 3), 1, 1, col);
  });
}

/** 넓은 얼룩 (타일 반복이 눈에 띄지 않게 — 낮은 주파수 -1..1) */
const blot = (x: number, y: number, k = 0) => (Math.sin(x * 0.031 + y * 0.017 + k) + Math.sin(x * 0.013 - y * 0.029 + 1.7 + k) + Math.sin((x + y) * 0.021 + 0.6 + k * 2)) / 3;
const mixc = (a: number, b: number, t: number) => {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t) << sh;
  return ch(16) | ch(8) | ch(0);
};
/** 얼룩 섞은 색 (어둡게·밝게) */
const shadeAt = (c: number, x: number, y: number, amt = 0.22, k = 0) => {
  const v = blot(x, y, k);
  return v > 0 ? mixc(c, 0xffffff, v * amt * 0.35) : mixc(c, 0x000000, -v * amt);
};

/** 바닥 같은 넓은 칸 채우기 (2px씩 — 캔버스 칸 칠하기 대신 픽셀 버퍼로, 큰 판도 빨리) · fn이 null이면 그 자리는 그대로 */
function fillPx(c: Ctx, w: number, y0: number, y1: number, fn: (x: number, y: number) => number | null) {
  const img = c.getImageData(0, y0, w, y1 - y0);
  const d = new Uint32Array(img.data.buffer);
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < w; x += 2) {
      const col = fn(x, y);
      if (col === null) continue;
      const v = (0xff000000 | ((col & 255) << 16) | (col & 0xff00) | ((col >> 16) & 255)) >>> 0;
      const i = (y - y0) * w + x;
      d[i] = v;
      if (x + 1 < w) d[i + 1] = v;
    }
  c.putImageData(img, 0, y0);
}

/** 물속 (시안 ship: 어둑한 남색 물빛 · 가장자리 어둠 · 바닥에 일렁이는 물빛 무늬) */
function underwater(c: Ctx, w: number, h: number, tint: number, a: number) {
  R(c, 0, 0, w, h, tint, a);
  c.fillStyle = "rgba(170,230,255,0.07)";
  for (let y = SHIP_TOP + 4; y < h; y += 3)
    for (let x = 0; x < w; x += 2) {
      const v = Math.sin(x * 0.21 + Math.sin(y * 0.13) * 2.2) + Math.sin(y * 0.19 + Math.sin(x * 0.11) * 2.0);
      if (v > 1.6) c.fillRect(x, y, 2, 1);
    }
  const g = c.createRadialGradient(w / 2, h * 0.5, h * 0.2, w / 2, h * 0.55, w * 0.6);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(2,6,16,0.62)");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

/** 바닥에 흩어진 것 (해초·따개비·물웅덩이·떨어진 서류) */
function litter(c: Ctx, f: number, w: number, h: number) {
  for (let i = 0; i < 80; i++) {
    const x = Math.floor(H(i, f, 1) * (w - 40)) + 20;
    const y = SHIP_TOP + 16 + Math.floor(H(i, f, 2) * (h - SHIP_TOP - 30));
    const k = H(i, f, 3);
    if (k < 0.3) {
      for (let j = 0; j < 3; j++) for (let t = 0; t < 6 + j * 2; t++) R(c, x + j * 2 + Math.round(Math.sin(t * 0.9 + j) * 1), y - t, 1, 1, t > 4 ? 0x3a8a5a : 0x24603e);
    } else if (k < 0.55) {
      for (let j = 0; j < 4; j++) {
        R(c, x + j * 3, y + (j % 2), 2, 2, 0x8a887e);
        R(c, x + j * 3, y + (j % 2), 1, 1, 0xc8c4b8);
      }
    } else if (k < 0.8) {
      disc(c, x, y, 10, 3, 0x06141c, 0.5);
      R(c, x - 4, y - 1, 3, 1, 0x5a9ab0, 0.6);
    } else {
      R(c, x, y, 6, 4, 0xa8aca0);
      R(c, x + 1, y + 1, 4, 1, 0x4a6a98);
    }
  }
}

/** 위 벽 너머 바닷물 (어둑한 남색 + 비스듬한 빛) */
function seaBack(c: Ctx, w: number, y1: number) {
  const g = c.createLinearGradient(0, 0, 0, y1);
  g.addColorStop(0, "#081428");
  g.addColorStop(1, "#13284a");
  c.fillStyle = g;
  c.fillRect(0, 0, w, y1);
  for (let i = 0; i < 18; i++) R(c, H(i, 7, 1) * w, H(i, 7, 2) * y1, 1, 1, 0x8ac0e0, 0.5);
}

/** 1층 갑판: 기울어진 나무 갑판 · 흰 난간과 구명튜브 · 해초 · 뒤집힌 상자 · 뚫린 구멍 */
function deck(c: Ctx) {
  const w = SHIP_W;
  const h = SHIP_H;
  // 갑판이 살짝 기울었다 (오른쪽이 가라앉음): 판자 줄이 비스듬하다
  const tilt = (x: number) => (x - w / 2) * -0.034;
  seaBack(c, w, SHIP_TOP);
  fillPx(c, w, 0, h, (x, y) => {
    const yy = y - tilt(x);
    if (yy < SHIP_TOP - 6) return null;
    const row = Math.floor((yy - SHIP_TOP) / 9);
    const seam = Math.floor(yy - SHIP_TOP) % 9 === 8;
    const off = Math.floor(H(row, 3, 9) * 70);
    const joint = (x + off) % 70 < 2;
    const n = H(x >> 1, y, 5);
    let col = seam || joint ? 0x221a10 : row % 3 === 1 ? 0x62503a : row % 3 === 2 ? 0x5a4934 : 0x685640;
    if (!seam && !joint && n < 0.08) col = 0x4e3e2a;
    if (!seam && !joint && n > 0.95) col = 0x766246;
    return shadeAt(col, x, y, 0.28, 1);
  });
  // 난간 (기울어진 흰 난간 + 기둥) + 구명튜브 + 늘어진 해초
  for (let x = 0; x < w; x++) {
    const ry = Math.round(SHIP_TOP - 16 + tilt(x));
    R(c, x, ry, 1, 2, 0xb8c4c8);
    R(c, x, ry + 7, 1, 1, 0x8a9aa0);
    if (x % 18 === 4) R(c, x, ry, 2, 15, 0xa8b4b8);
  }
  for (const x of [60, 168, 402, 516, 600, 760, 880].map((v) => (v > 576 ? v : sx(v)))) ring(c, x, Math.round(SHIP_TOP - 9 + tilt(x)), 3, 6, (t) => ((t * 2) / Math.PI + 4) % 2 < 1 ? 0xc83a2a : 0xe0dcd0);
  for (const x of [104, 226, 350, 470, 540].map(sx)) {
    const ry = Math.round(SHIP_TOP - 16 + tilt(x));
    for (let t = 0; t < 26; t++) R(c, x + Math.round(Math.sin(t * 0.5 + x) * 2), ry - 10 + t, 2, 1, t % 5 < 3 ? 0x2a7a4a : 0x3a9a5a);
  }
  // 갑판 가장자리 그림자
  for (let x = 0; x < w; x++) R(c, x, Math.round(SHIP_TOP - 1 + tilt(x)), 1, 8, 0x000000, 0.35);
  litter(c, 1, w, h);
  paintShipDecals(c, 0);
  // 뒤집힌 주황 상자 · 부서진 의자 · 뚫린 구멍(아래 물이 보인다) · 밧줄 더미
  for (const [x, y] of [[30, 140], [380, 260], [520, 330]] as const) {
    R(c, sx(x), sy(y), 30, 18, 0xa8582a);
    R(c, sx(x), sy(y), 30, 3, 0xc87040);
    R(c, sx(x) + 4, sy(y) + 7, 22, 2, 0x6a3418);
  }
  R(c, sx(70), sy(300), 18, 12, 0xa8582a);
  R(c, sx(70), sy(300), 18, 2, 0xc87040);
  for (const [x, y] of [[500, 124], [220, 170]] as const) {
    R(c, sx(x), sy(y), 20, 3, 0x9a9488);
    R(c, sx(x) + 2, sy(y) + 3, 2, 9, 0x7a7468);
    R(c, sx(x) + 15, sy(y) + 3, 2, 9, 0x7a7468);
  }
  for (const [x, y, r] of [[140, 232, 18], [430, 300, 13], [330, 180, 15]] as const) {
    disc(c, sx(x), sy(y), r, Math.round(r * 0.45), 0x020a10);
    disc(c, sx(x), sy(y) - 1, r - 5, Math.round(r * 0.28), 0x0a2836);
  }
  for (let i = 0; i < 18; i++) R(c, sx(250) + Math.round(Math.cos(i * 0.7) * (6 + i * 0.4)), sy(300) + Math.round(Math.sin(i * 0.7) * (3 + i * 0.2)), 2, 1, 0xa8905a);
  underwater(c, w, h, 0x0c1e30, 0.44);
}

/** 2층 객실: 청록 복도 벽 · 방문 201~206과 번호판 · 둥근 창 · 물 먹은 파란 가구 · 젖은 짙은 카펫 */
function cabin(c: Ctx) {
  const w = SHIP_W;
  const h = SHIP_H;
  R(c, 0, 0, w, SHIP_TOP, 0x1e3a44);
  for (let x = 0; x < w; x += 24) R(c, x, 0, 1, SHIP_TOP, 0x16303a);
  for (let x = 0; x < w; x += 2) R(c, x, SHIP_TOP - 12, 2, 12, shadeAt(0x172a32, x, 0, 0.3));
  // 방문은 80px마다 (가운데 다음 층 문 · 보관실 문 자리는 비운다)
  const doors: number[] = [];
  for (let x = 40; x < w - 20; x += 80) if (Math.abs(x - w / 2) > 64 && Math.abs(x - SHIP_GIMMICKS[1].vault) > 40) doors.push(x);
  doors.forEach((x, i) => {
    R(c, x - 15, 20, 30, SHIP_TOP - 20, 0x2a1a18);
    R(c, x - 13, 22, 26, SHIP_TOP - 22, i === 2 ? 0x3a2420 : 0x4a2e26);
    R(c, x - 13, 22, 26, 1, 0x6a4434);
    R(c, x + 8, 48, 2, 3, 0xb89a40);
    R(c, x - 8, 6, 16, 9, 0xb8a078);
    R(c, x - 7, 7, 14, 7, 0xc8b088);
    digits(c, x - 5, 8, String(201 + i), 0x2a1a10);
  });
  for (const x of doors.map((d) => d + 40).filter((x) => x < w - 10 && Math.abs(x - w / 2) > 40 && Math.abs(x - SHIP_GIMMICKS[1].vault) > 30)) {
    ring(c, x, 30, 5, 7, () => 0x8aa0a8);
    disc(c, x, 30, 4, 4, 0x0c2030);
  }
  for (const x of [96, 266, 310, 480].map(sx)) {
    R(c, x - 3, 10, 6, 5, 0x4a3a22);
    R(c, x - 2, 11, 4, 3, 0xb89850);
  }
  // 젖어서 거의 검붉은 카펫 (낮은 대비의 마름모, 넓은 얼룩)
  fillPx(c, w, SHIP_TOP, h, (x, y) => {
    const dx = ((x + 12) % 24) - 12;
    const dy = ((y - SHIP_TOP + 12) % 24) - 12;
    const dia = Math.abs(Math.abs(dx) + Math.abs(dy) - 9) < 1;
    const n = H(x >> 1, y, 9);
    const col = dia ? 0x4a2a3e : n < 0.07 ? 0x2a1424 : 0x3a2032;
    return shadeAt(col, x, y, 0.35, 2);
  });
  R(c, 0, SHIP_TOP, w, 6, 0x000000, 0.45);
  litter(c, 2, w, h);
  paintShipDecals(c, 1);
  for (const [x, y, rx] of [[200, 200, 46], [420, 150, 34], [90, 290, 40], [470, 300, 30], [320, 250, 36]] as const) disc(c, sx(x), sy(y), rx, 10, 0x0a0410, 0.4);
  // 물 먹은 가구 (파랑 소파·의자·트렁크 — 기울어 떠밀려 왔다)
  for (const [x0, y0, fw, fh] of [[60, 200, 26, 12], [520, 210, 22, 10], [330, 320, 18, 9], [150, 120, 14, 8], [440, 108, 20, 9], [250, 270, 24, 11], [400, 260, 16, 8]] as const) {
    const x = sx(x0);
    const y = sy(y0);
    R(c, x, y, fw, fh, 0x24507a);
    R(c, x, y, fw, 2, 0x3a6a9a);
    R(c, x + 2, y + fh, 2, 2, 0x1a2a3a);
    R(c, x + fw - 4, y + fh, 2, 2, 0x1a2a3a);
    R(c, x + 3, y + 4, fw - 6, 1, 0x1a3a5a);
  }
  underwater(c, w, h, 0x0c1a38, 0.44);
}

/** 3층 기관실: 녹슨 기계 함과 계기판 · 김 · 구리 관 · 「2026 하반기 전원 워크숍」 현수막 · 노랑 검정 띠 · 어두운 철판 바닥 */
function engine(c: Ctx) {
  const w = SHIP_W;
  const h = SHIP_H;
  R(c, 0, 0, w, SHIP_TOP, 0x16181e);
  // 커다란 기계 함 (어두운 판 + 밝은 테) · 노란 계기판 · 녹
  for (let i = 0; i < Math.ceil(w / 116); i++) {
    const x = 14 + i * 116;
    R(c, x, 6, 84, SHIP_TOP - 16, 0x2a2e38);
    R(c, x, 6, 84, 2, 0x3a3e4a);
    R(c, x + 4, 10, 76, SHIP_TOP - 24, 0x22262e);
    for (let k = 0; k < 6; k++) R(c, x + 8 + k * 12, 14, 2, SHIP_TOP - 34, 0x1a1c22);
    disc(c, x + 42, 30, 6, 6, 0x1a1c22);
    disc(c, x + 42, 30, 5, 5, 0xc8a040);
    R(c, x + 42, 26, 1, 4, 0x1a1a1a);
    R(c, x + 6, SHIP_TOP - 20, 10, 4, 0x6a3a1a, 0.8);
  }
  R(c, 0, SHIP_TOP - 12, w, 5, 0x7a4a2a);
  R(c, 0, SHIP_TOP - 12, w, 1, 0x9a6a3a);
  // 김 (흐린 회색 동그라미)
  for (const [x, y] of [[70, 20], [78, 12], [440, 24], [452, 14], [300, 40], [520, 22], [528, 13]] as const) disc(c, sx(x), y, 6, 5, 0xb8c0c8, 0.18);
  // 현수막
  const bw = 240;
  const bx = Math.round(w / 2 - bw / 2);
  for (let x = 0; x < bw; x++) {
    const sag = Math.round(Math.sin((x / bw) * Math.PI) * 4);
    R(c, bx + x, 8 + sag, 1, 22, x % 7 === 0 ? 0x8a1a1a : 0xa82424);
  }
  c.font = '11px "Galmuri11", "Galmuri9", monospace';
  c.textBaseline = "top";
  c.fillStyle = "#e8d2b0";
  c.textAlign = "center";
  c.fillText("2026 하반기 전원 워크숍", bx + bw / 2, 14);
  c.textAlign = "left";
  // 노랑·검정 띠
  for (let x = 0; x < w; x += 8) R(c, x, SHIP_TOP - 6, 8, 5, Math.floor(x / 8) % 2 ? 0xc89a28 : 0x141418);
  // 바닥: 어두운 철판 (16px 판 + 넓은 얼룩 + 리벳)
  fillPx(c, w, SHIP_TOP, h, (x, y) => {
    const gx = x % 32 < 2;
    const gy = (y - SHIP_TOP) % 32 < 1;
    const n = H(x >> 1, y, 4);
    const col = gx || gy ? 0x17191e : n < 0.05 ? 0x3a2a20 : 0x262a32;
    return shadeAt(col, x, y, 0.4, 3);
  });
  for (let y = SHIP_TOP + 4; y < h; y += 32) for (let x = 4; x < w; x += 32) R(c, x, y, 1, 1, 0x4a4e58);
  R(c, 0, SHIP_TOP, w, 8, 0x000000, 0.5);
  for (const [x, y, rx] of [[260, 210, 36], [80, 190, 24], [500, 270, 30], [380, 320, 28]] as const) disc(c, sx(x), sy(y), rx, 8, 0x4a2a14, 0.35);
  litter(c, 3, w, h);
  paintShipDecals(c, 2);
  underwater(c, w, h, 0x081428, 0.42);
}

function door(open: boolean): HTMLCanvasElement {
  const { w, h } = SHIP_DOOR;
  const [cv, c] = canvas(w, h);
  // 노랑·검정 테 + 철문 (열리면 안쪽에서 빛)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 4 || x >= w - 4 || y < 4) R(c, x, y, 1, 1, Math.floor((x + y) / 4) % 2 ? 0xe8b830 : 0x1a1a1e);
  if (open) {
    const g = c.createLinearGradient(0, 4, 0, h);
    g.addColorStop(0, "#fff2c0");
    g.addColorStop(1, "#6ab0c8");
    c.fillStyle = g;
    c.fillRect(4, 4, w - 8, h - 4);
    // 내려가는 계단
    for (let i = 0; i < 5; i++) R(c, 8 + i * 2, 12 + i * 7, w - 16 - i * 4, 3, 0x8a6a3a, 0.8);
  } else {
    R(c, 4, 4, w - 8, h - 4, 0x3a4048);
    R(c, w / 2 - 1, 4, 2, h - 4, 0x23262e);
    for (let y = 10; y < h; y += 10) {
      R(c, 7, y, 2, 2, 0x6a6e78);
      R(c, w - 9, y, 2, 2, 0x6a6e78);
    }
    // 잠긴 바퀴 손잡이
    ring(c, w / 2, h / 2 + 4, 4, 6, () => 0x8a8e98);
    R(c, w / 2 - 1, h / 2 - 2, 2, 12, 0x8a8e98);
    R(c, w / 2 - 6, h / 2 + 3, 12, 2, 0x8a8e98);
  }
  return cv;
}

function valve(): HTMLCanvasElement {
  const [cv, c] = canvas(24, 24);
  // 빨간 밸브 바퀴 (살 넷)
  ring(c, 12, 12, 8, 11, (t) => (Math.sin(t * 6) > 0.3 ? 0xe84a3a : 0xc83a2a));
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) for (let r = 2; r < 9; r++) R(c, 12 + Math.round(Math.cos(a) * r) - 1, 12 + Math.round(Math.sin(a) * r) - 1, 2, 2, 0xc83a2a);
  disc(c, 12, 12, 3, 3, 0x8a8e98);
  R(c, 11, 10, 2, 2, 0xd8dce4);
  return cv;
}

function table(): HTMLCanvasElement {
  const [cv, c] = canvas(40, 26);
  // 흰 식탁보 · 접시 · 초록 소주병
  R(c, 2, 12, 36, 7, 0xe8e4d8);
  R(c, 2, 12, 36, 1, 0xffffff);
  R(c, 2, 18, 36, 2, 0xb8b4a8);
  R(c, 5, 20, 3, 5, 0x4a3a2a);
  R(c, 32, 20, 3, 5, 0x4a3a2a);
  disc(c, 20, 15, 5, 2, 0xc83a2a);
  for (const x of [6, 12, 26, 32]) {
    R(c, x, 3, 4, 10, 0x2a8a4a);
    R(c, x + 1, 0, 2, 3, 0x2a8a4a);
    R(c, x + 1, 4, 1, 6, 0x6ad08a);
    R(c, x, 7, 4, 3, 0xe8e4d8);
  }
  return cv;
}

function beam(): HTMLCanvasElement {
  const [cv, c] = canvas(64, SHIP_H);
  const g = c.createLinearGradient(0, 0, 0, SHIP_H);
  g.addColorStop(0, "rgba(190,230,255,0.55)");
  g.addColorStop(1, "rgba(190,230,255,0)");
  c.fillStyle = g;
  // 비스듬한 빛줄기
  c.beginPath();
  c.moveTo(18, 0);
  c.lineTo(34, 0);
  c.lineTo(58, SHIP_H);
  c.lineTo(26, SHIP_H);
  c.closePath();
  c.fill();
  return cv;
}


function glow(): HTMLCanvasElement {
  const [cv, c] = canvas(64, 64);
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,240,200,0.9)");
  g.addColorStop(0.4, "rgba(255,220,150,0.3)");
  g.addColorStop(1, "rgba(255,200,120,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return cv;
}

/** 패턴 탄: 구명튜브 · 술잔 · 소주병 · 음표 */
function tube(): HTMLCanvasElement {
  const [cv, c] = canvas(13, 13);
  ring(c, 6, 6, 3, 6, (t) => ((t * 2) / Math.PI + 4) % 2 < 1 ? 0xd83a3a : 0xf0ece0);
  return cv;
}
function cup(): HTMLCanvasElement {
  const [cv, c] = canvas(7, 9);
  R(c, 0, 0, 7, 7, 0xe8f0f0);
  R(c, 1, 1, 5, 4, 0x9adcb0);
  R(c, 2, 7, 3, 2, 0xc8d0d0);
  return cv;
}
function bottle(): HTMLCanvasElement {
  const [cv, c] = canvas(5, 12);
  R(c, 0, 3, 5, 9, 0x2a8a4a);
  R(c, 1, 0, 3, 3, 0x2a8a4a);
  R(c, 1, 4, 1, 6, 0x7ae09a);
  R(c, 0, 6, 5, 3, 0xe8e4d8);
  return cv;
}
/** 「성과급 보관실」 문 (닫힘: 철문 + 금 자물쇠 + 문패 · 열림: 금빛 안쪽에 쌓인 성과급 봉투) */
function vault(open: boolean): HTMLCanvasElement {
  const w = SHIP_VAULT_W;
  const h = SHIP_VAULT_H;
  const [cv, c] = canvas(w, h);
  R(c, 0, 0, w, h, 0x6a5020);
  R(c, 2, 2, w - 4, h - 2, 0x8a6a2a);
  // 문패
  R(c, 4, 3, w - 8, 9, 0x1a1408);
  R(c, 5, 4, w - 10, 7, 0xe8c050);
  c.font = '7px "Galmuri11", "Galmuri9", monospace';
  c.textAlign = "center";
  c.textBaseline = "top";
  c.fillStyle = "#2a1808";
  c.fillText("성과급 보관실", w / 2, 4);
  if (open) {
    const g = c.createLinearGradient(0, 13, 0, h);
    g.addColorStop(0, "#fff6c8");
    g.addColorStop(1, "#c89a30");
    c.fillStyle = g;
    c.fillRect(5, 13, w - 10, h - 13);
    // 쌓인 성과급 봉투·금화
    for (let i = 0; i < 6; i++) {
      R(c, 7 + (i % 3) * 9, h - 9 - Math.floor(i / 3) * 6, 8, 5, 0xf6efe0);
      R(c, 7 + (i % 3) * 9, h - 9 - Math.floor(i / 3) * 6, 8, 1, 0xd83a3a);
    }
    for (let i = 0; i < 7; i++) disc(c, 8 + i * 4, h - 3, 2, 1, 0xffd84a);
  } else {
    R(c, 5, 13, w - 10, h - 13, 0x4a4e58);
    R(c, w / 2 - 1, 13, 2, h - 13, 0x34363e);
    for (let y = 18; y < h; y += 8) {
      R(c, 7, y, 2, 2, 0x8a8e98);
      R(c, w - 9, y, 2, 2, 0x8a8e98);
    }
    // 금 자물쇠
    R(c, w / 2 - 5, 26, 10, 9, 0xe8c050);
    R(c, w / 2 - 5, 26, 10, 2, 0xfff0a0);
    ring(c, w / 2, 26, 3, 5, () => 0xc8a040);
    R(c, w / 2 - 1, 29, 2, 4, 0x5a3a10);
  }
  return cv;
}
/** 사원증 열쇠 (파란 목줄 + 금 열쇠) */
function key(): HTMLCanvasElement {
  const [cv, c] = canvas(13, 9);
  ring(c, 3, 4, 1, 3, () => 0xe8c050);
  R(c, 6, 3, 6, 2, 0xe8c050);
  R(c, 9, 5, 1, 2, 0xe8c050);
  R(c, 11, 5, 1, 2, 0xe8c050);
  R(c, 5, 3, 1, 1, 0xfff0a0);
  R(c, 0, 0, 3, 1, 0x3a6ab0);
  return cv;
}
/** 성과급 상자 */
function chest(): HTMLCanvasElement {
  const [cv, c] = canvas(20, 16);
  R(c, 1, 5, 18, 10, 0x8a5a26);
  R(c, 1, 2, 18, 5, 0xa8743a);
  R(c, 1, 2, 18, 1, 0xd8a050);
  R(c, 1, 7, 18, 1, 0xe8c050);
  R(c, 8, 6, 4, 4, 0xe8c050);
  R(c, 9, 7, 2, 2, 0x5a3a10);
  R(c, 3, 9, 3, 2, 0xd83a3a);
  return cv;
}
/** 위 벽의 녹슨 관 (금 간 이음매에서 물이 샌다) */
function pipe(): HTMLCanvasElement {
  const [cv, c] = canvas(24, 18);
  R(c, 0, 4, 24, 7, 0x8a5a3a);
  R(c, 0, 4, 24, 2, 0xb87a4a);
  R(c, 0, 10, 24, 1, 0x5a3a24);
  R(c, 9, 2, 6, 11, 0x6a6e78);
  R(c, 9, 2, 6, 1, 0x9aa0a8);
  R(c, 11, 13, 2, 3, 0x6a6e78);
  R(c, 12, 16, 1, 2, 0x8ad0f0);
  R(c, 4, 6, 1, 3, 0x2a1a10);
  R(c, 19, 7, 2, 1, 0x2a1a10);
  return cv;
}
/** 감전된 정수기 (넘어진 물통 · 끊어진 전선) */
function cooler(): HTMLCanvasElement {
  const [cv, c] = canvas(16, 22);
  R(c, 2, 8, 12, 13, 0xc8ccd0);
  R(c, 2, 8, 12, 2, 0xe8ecf0);
  R(c, 4, 12, 2, 2, 0xd83a3a);
  R(c, 10, 12, 2, 2, 0x3a8ad8);
  R(c, 3, 17, 3, 2, 0x9a5a2a);
  // 기울어진 물통
  R(c, 5, 1, 7, 7, 0x3a8ad8);
  R(c, 6, 2, 2, 4, 0x8ad0f0);
  // 끊어진 전선 · 불꽃
  R(c, 13, 18, 3, 1, 0x1a1a1e);
  R(c, 15, 16, 1, 2, 0xffe070);
  return cv;
}

function note(): HTMLCanvasElement {
  const [cv, c] = canvas(8, 10);
  R(c, 5, 0, 2, 8, 0xffe070);
  R(c, 5, 0, 3, 2, 0xffe070);
  disc(c, 3, 8, 3, 2, 0xffe070);
  return cv;
}

/** 판 그림을 한 번만 굽는다 */
export function ensureShipTextures(scene: Phaser.Scene): void {
  const add = (key: string, make: () => HTMLCanvasElement) => {
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make());
  };
  add(SHIP_TEX.floor(0), () => {
    const [cv, c] = canvas(SHIP_W, SHIP_H);
    deck(c);
    return cv;
  });
  add(SHIP_TEX.floor(1), () => {
    const [cv, c] = canvas(SHIP_W, SHIP_H);
    cabin(c);
    return cv;
  });
  add(SHIP_TEX.floor(2), () => {
    const [cv, c] = canvas(SHIP_W, SHIP_H);
    engine(c);
    return cv;
  });
  add(SHIP_TEX.doorShut, () => door(false));
  add(SHIP_TEX.doorOpen, () => door(true));
  add(SHIP_TEX.valve, valve);
  add(SHIP_TEX.table, table);
  add(SHIP_TEX.beam, beam);
  add(SHIP_TEX.mote, () => {
    // 거품 (작은 고리 + 반짝)
    const [cv, c] = canvas(4, 4);
    for (const [x, y] of [[1, 0], [2, 0], [0, 1], [3, 1], [0, 2], [3, 2], [1, 3], [2, 3]]) R(c, x, y, 1, 1, 0xbfe6ff, 0.7);
    R(c, 1, 1, 1, 1, 0xffffff);
    return cv;
  });
  add(SHIP_TEX.glow, glow);
  add(SHIP_TEX.tube, tube);
  add(SHIP_TEX.cup, cup);
  add(SHIP_TEX.bottle, bottle);
  add(SHIP_TEX.note, note);
  add(SHIP_TEX.vaultShut, () => vault(false));
  add(SHIP_TEX.vaultOpen, () => vault(true));
  add(SHIP_TEX.key, key);
  add(SHIP_TEX.chest, chest);
  add(SHIP_TEX.pipe, pipe);
  add(SHIP_TEX.cooler, cooler);
}

// 12/6 판 장식(shipProps)이 같은 붓을 쓴다
export { R as paintRect, H as hash01, canvas as makeCanvas, ring as paintRing, disc as paintDisc, digits as paintDigits, shadeAt as shadeColor };
export type ShipCtx = Ctx;
