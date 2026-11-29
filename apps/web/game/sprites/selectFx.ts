import { DIR } from "@tomb/protocol";
import type { FxArtId, FxCmd, FxInput, FxSpec } from "./cosmeticFx";
import { Grid, type Color } from "./pixel";
import { ICONS7 } from "./selectGear";

// 11/28 비밀 수레 「밤의 셀렉트숍」 발 칸 두 점 + 한 벌 세트 연출 두 가지 (시안 ~/Desktop/목요일작업/셀렉트숍시안 04·05, 검사스크립트/코디/art/fx.ts를 옮겼다).
//  ns_heels  또각또각 하이힐: 뾰족 앞코 + 빈 아치 + 가는 굽 점이 눈에 푸르게 눌린 자국 (2.6초) + 찍히는 순간 굽 자리에 금빛 「또각」 반짝 (0.3초)
//  ns_powder 파우더 스노우 자국: 둥글게 푹 꺼진 자국 (2.8초) + 걸음마다 발끝에서 가루눈 한 줌이 튀어 흩어진다 (0.6초)
//  세트 ① 「겨울 런웨이」(winter-runway): 걸으면 22px마다 짧은 레드카펫이 걷는 쪽으로 촤르륵 펼쳐졌다 1.5초 뒤 사라지고, 2.5초마다 몸 둘레에서 카메라 플래시.
//     멈춤·벤치·자동 낚시(앉기): 발치에 작은 타원 레드카펫(금 테·금 술) + 4초마다 플래시 (운영자 11/28: 너무 잦지 않게)
//  세트 ③ 「스키 리조트」(ski-resort): 걸음마다 스키 자국 두 줄(3초), 점프 때 가루눈 — 뛰어오를 때 작게, 내려앉을 때 크게.
//     멈춤·벤치·자동 낚시: 발 둘레 눈 결정 넷이 번갈아 반짝(밤엔 은은히 빛남) + 4초마다 발끝 가루눈
// 그림(SELECT_FX_ART)은 cosmeticFx FX_ART에, 발자국은 cosmeticFx trail(tap·puff), 세트 연출은 CosmeticFxSim이 하나씩 가진 SelectSetSim이 그린다
// (카펫·스키 자국은 지나온 자리를 기억해야 해서 상태가 있다). 움직임 줄이기·멈춘 미리보기: 카펫·눈 결정만 멈춘 그림으로.

const GOLD = 0xf6c83c;
const GOLD_HI = 0xfff2a8;
const GOLD_LO = 0xb88418;
const RED = 0xc8202e;
const RED_HI = 0xe8404a;
const RED_LO = 0x8a1420;
const RED_DEEP = 0x5e0c16;
const DENT = 0x8aa0c4;
const DENT_LO = 0x62789e;
const SNOW_HI = 0xffffff;
const SNOW_C = 0xeef4fb;
const SNOW_BLUE = 0xcfe0f4;
const ICE = 0x6fb4ec;
const ICE_HI = 0xa8d6fa;

function frames(w: number, h: number, n: number, draw: (g: Grid, f: number) => void): () => Grid {
  return () => {
    const g = new Grid(w * n, h);
    for (let f = 0; f < n; f++) {
      const one = new Grid(w, h);
      draw(one, f);
      g.draw(one, f * w, 0);
    }
    return g;
  };
}
function ellipse(g: Grid, w: number, h: number, c: (d: number, x: number, y: number) => readonly [Color, number] | null): void {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = ((x + 0.5 - w / 2) / (w / 2)) ** 2 + ((y + 0.5 - h / 2) / (h / 2)) ** 2;
      if (d > 1) continue;
      const r = c(d, x, y);
      if (r) g.set(x, y, r[0], r[1]);
    }
}


// ── 11/29 2차 오라 둘 + 한 벌 둘 (시안 ~/Desktop/목요일작업/셀렉트숍시안/2차 04·05 · 검사스크립트/art/fx2.ts) ──
const CRYS = 0xdff4ff;
const CRYS_LO = 0x9ccce8;
const CRYS_DEEP = 0x5a8ab0;
const FLAME = 0xffd86a;
const FLAME_HI = 0xfffbe0;
const FOAM = 0xf6fbff;
const FOAM_LO = 0xc8e2f2;
const AQUA = 0x7ad0f0;
const AQUA_LO = 0x3a90c0;
const SEA = 0x2a6a9a;
const WHITE = SNOW_HI;
const RAINBOW = [0xff6a6a, 0xffb84a, 0xfff06a, 0x7ae07a, 0x6ab8ff, 0xb07aff] as const;
/** 작은 금 샹들리에 15×12 (촛불 다섯 · 크리스탈 술) — 6장: 촛불 깜빡 + 크리스탈 흰 반짝이 한 칸씩 돌아 천천히 도는 것처럼 */
const CHAND = [
  ".......o.......",
  ".......o.......",
  ".F.....G.....F.",
  ".w..F.oGo.F..w.",
  ".w..w..G..w..w.",
  "gG..G.gHg.G..Gg",
  ".GGGGGGHGGGGGG.",
  "..1.2.oGo.3.4..",
  "..5...oGo...6..",
  ".......7.......",
  "......8W8......",
  ".......9.......",
];
function chandelier(g: Grid, f: number): void {
  // 크리스탈 반짝이 차례 (1→2→…): 지금 칸은 흰색, 바로 앞 칸은 밝은 크리스탈
  const order = ["1", "2", "7", "3", "4", "6", "8", "5", "9"];
  const lit = order[(f * 3) % order.length];
  const lit2 = order[(f * 3 + 1) % order.length];
  CHAND.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      let c: Color | null = null;
      if (ch === "o") c = GOLD_LO;
      else if (ch === "G") c = GOLD;
      else if (ch === "g" || ch === "H") c = GOLD_HI;
      else if (ch === "w") c = 0xfff8ee;
      else if (ch === "F") c = (x + f) % 2 ? FLAME_HI : FLAME;
      else if (ch === "W") c = WHITE;
      else if ("123456789".includes(ch)) c = ch === lit ? WHITE : ch === lit2 ? CRYS : "569".includes(ch) ? CRYS_DEEP : CRYS_LO;
      if (c !== null) g.set(x, y, c);
    }),
  );
}

export const SELECT_FX_ART = {
  /** 하이힐 자국 3×7 (0 왼발 · 1 오른발): 뾰족 앞코 + 발볼 + 빈 아치 + 굽 점 */
  nsHeel: {
    w: 3,
    h: 7,
    frames: 2,
    build: frames(3, 7, 2, (g, f) => {
      const rows = [".a.", "aba", "abb", "ab.", "...", "...", ".b."];
      rows.forEach((r, y) =>
        [...r].forEach((ch, x) => {
          if (ch !== ".") g.set(f ? 2 - x : x, y, ch === "a" ? DENT : DENT_LO, ch === "a" ? 200 : 230);
        }),
      );
    }),
  },
  /** 「또각」 금빛 반짝 5×5 (0 크게 · 1 작게) */
  nsTap: {
    w: 5,
    h: 5,
    frames: 2,
    build: frames(5, 5, 2, (g, f) => {
      g.set(2, 2, SNOW_HI);
      for (const [x, y] of [[2, 1], [2, 3], [1, 2], [3, 2]] as const) g.set(x, y, GOLD_HI);
      if (!f) for (const [x, y] of [[2, 0], [2, 4], [0, 2], [4, 2]] as const) g.set(x, y, GOLD, 200);
    }),
  },
  /** 파우더 눌린 자국 6×5 (푹 꺼진 푸른 그늘 + 위쪽 흰 눈 둑) */
  nsPowderDent: {
    w: 6,
    h: 5,
    frames: 1,
    build: frames(6, 5, 1, (g) => ellipse(g, 6, 5, (d, _x, y) => (d < 0.4 ? [y < 2 ? DENT_LO : DENT, 200] : y < 2 ? [SNOW_HI, 230] : [SNOW_BLUE, 210]))),
  },
  /** 가루눈 한 줌 7×5 (튀어 오름 → 퍼짐 → 흩어짐) — 흰 눈이 눈밭에 묻히지 않게 아래쪽은 푸른 그늘 */
  nsPuff: {
    w: 7,
    h: 5,
    frames: 3,
    build: frames(7, 5, 3, (g, f) => {
      const pts: readonly (readonly [number, number, number])[] =
        f === 0
          ? [[3, 1, 255], [2, 2, 255], [3, 2, 255], [4, 2, 255], [2, 3, 255], [3, 3, 255], [4, 3, 255], [1, 3, 200], [5, 3, 200]]
          : f === 1
            ? [[1, 1, 240], [3, 0, 250], [5, 1, 240], [2, 1, 220], [4, 1, 220], [2, 2, 230], [4, 2, 230], [0, 3, 180], [6, 3, 180], [3, 2, 200]]
            : [[0, 1, 170], [3, 0, 180], [6, 1, 170], [1, 2, 150], [5, 2, 150], [3, 2, 120]];
      for (const [x, y, a] of pts) {
        g.set(x, y, (x + y) % 2 ? SNOW_C : SNOW_HI, a);
        if (y + 1 < 5 && !pts.some(([px, py]) => px === x && py === y + 1)) g.set(x, y + 1, 0xa8bcd8, Math.round(a * 0.8));
      }
    }),
  },
  /** 가루눈 알갱이 3×3 */
  nsGrain: {
    w: 3,
    h: 3,
    frames: 1,
    build: frames(3, 3, 1, (g) => {
      g.set(1, 0, SNOW_HI);
      g.set(0, 1, SNOW_C);
      g.set(1, 1, SNOW_HI);
      g.set(2, 1, SNOW_C, 230);
      g.set(1, 2, 0x9cb2d2, 220);
      g.set(0, 2, 0xb8c8e0, 140);
      g.set(2, 2, 0xb8c8e0, 140);
    }),
  },
  /** 레드카펫 한 장 26×7 (금 테 위·아래 + 붉은 벨벳 결) — 펼치는 동안은 sx로 줄여 그린다 */
  nsCarpet: {
    w: 26,
    h: 7,
    frames: 1,
    build: frames(26, 7, 1, (g) => {
      for (let x = 0; x < 26; x++) {
        g.set(x, 0, x % 3 === 0 ? GOLD_HI : GOLD);
        g.set(x, 6, x % 3 === 1 ? GOLD : GOLD_LO);
        for (let y = 1; y <= 5; y++) g.set(x, y, y === 1 ? RED_HI : y === 5 ? RED_LO : (x + y * 3) % 7 === 0 ? RED_HI : RED);
      }
    }),
  },
  /** 카펫 말린 끝 (굴러가는 두루마리) 3×9 */
  nsCarpetRoll: {
    w: 3,
    h: 9,
    frames: 1,
    build: frames(3, 9, 1, (g) => {
      for (let y = 0; y < 9; y++) {
        const edge = y === 0 || y === 8;
        g.set(0, y, edge ? GOLD_LO : RED_LO);
        g.set(1, y, edge ? GOLD : y === 4 ? RED_DEEP : RED_HI);
        g.set(2, y, edge ? GOLD_LO : RED);
      }
      g.set(1, 0, GOLD_HI);
    }),
  },
  /** 멈춤·앉기용 작은 타원 레드카펫 24×8 (금 테 + 양끝 금 술) */
  nsRug: {
    w: 24,
    h: 8,
    frames: 1,
    build: frames(24, 8, 1, (g) => {
      const t = new Grid(22, 8);
      ellipse(t, 22, 8, (d, x, y) => [d > 0.72 ? (y < 4 ? GOLD : GOLD_LO) : d > 0.6 ? RED_LO : (x + y * 2) % 6 === 0 ? RED_HI : y < 3 ? RED_HI : y > 5 ? RED_LO : RED, 255]);
      g.draw(t, 1, 0);
      for (const y of [1, 3, 5]) {
        g.set(0, y, GOLD_LO);
        g.set(23, y, GOLD_LO);
      }
    }),
  },
  /** 카메라 플래시 9×9 (0 번쩍 · 1 사그라듦) */
  nsFlash: {
    w: 9,
    h: 9,
    frames: 2,
    build: frames(9, 9, 2, (g, f) => {
      const c = 4;
      if (f === 0) {
        ellipse(g, 9, 9, (d) => (d < 0.25 ? [SNOW_HI, 255] : d < 0.55 ? [0xfffbe8, 150] : [0xfff2c0, 60]));
        for (let k = 0; k < 9; k++) {
          g.set(c, k, SNOW_HI, k === 0 || k === 8 ? 170 : 255);
          g.set(k, c, SNOW_HI, k === 0 || k === 8 ? 170 : 255);
        }
        for (const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]] as const) g.set(x, y, GOLD_HI, 200);
      } else {
        for (let k = 2; k <= 6; k++) {
          g.set(c, k, SNOW_HI, k === 2 || k === 6 ? 140 : 230);
          g.set(k, c, SNOW_HI, k === 2 || k === 6 ? 140 : 230);
        }
        g.set(c, c, SNOW_HI);
      }
    }),
  },
  /** 플래시 밤 빛 15×15 */
  nsFlashGlow: {
    w: 15,
    h: 15,
    frames: 1,
    build: frames(15, 15, 1, (g) => ellipse(g, 15, 15, (d) => [0xfff4d0, Math.round(120 * (1 - d) ** 2)])),
  },
  /** 스키 자국 8×8 (0 가로 두 줄 · 1 세로 두 줄 — 홈 + 홈 바깥 흰 둑) */
  nsTrack: {
    w: 8,
    h: 8,
    frames: 2,
    build: frames(8, 8, 2, (g, f) => {
      for (let k = 0; k < 8; k++)
        for (const [o, c, a] of [[1, SNOW_HI, 200], [2, DENT, 210], [5, DENT, 210], [6, SNOW_HI, 200]] as const) {
          if (f === 0) g.set(k, o, c, a);
          else g.set(o, k, c, a);
        }
    }),
  },
  /** 눈 결정 7×7 (0 큰 결정 · 1 작은 별) — 흰 가운데 + 얼음빛 가지 (낮 눈밭에서도 보이게) */
  nsCrystal: {
    w: 7,
    h: 7,
    frames: 2,
    build: frames(7, 7, 2, (g, f) => {
      g.set(3, 3, SNOW_HI);
      if (!f) {
        for (const [x, y] of [[3, 1], [3, 2], [3, 4], [3, 5], [1, 3], [2, 3], [4, 3], [5, 3]] as const) g.set(x, y, Math.abs(x - 3) + Math.abs(y - 3) === 1 ? SNOW_HI : ICE);
        for (const [x, y] of [[3, 0], [3, 6], [0, 3], [6, 3]] as const) g.set(x, y, ICE_HI, 220);
        for (const [x, y] of [[2, 2], [4, 4], [2, 4], [4, 2]] as const) g.set(x, y, ICE, 200);
      } else for (const [x, y] of [[3, 2], [3, 4], [2, 3], [4, 3]] as const) g.set(x, y, ICE);
    }),
  },
  /** 눈 결정 밤 빛 9×9 */
  nsCrystalGlow: {
    w: 9,
    h: 9,
    frames: 1,
    build: frames(9, 9, 1, (g) => ellipse(g, 9, 9, (d) => [0xcfe8ff, Math.round(120 * (1 - d) ** 1.4)])),
  },
  // ── 11/29 2차 ──
  /** 샹들리에 (세트 ②) — 6장 회전 */
  nsChand: { w: 17, h: 14, frames: 6, build: frames(17, 14, 6, (g, f) => {
    const one = new Grid(15, 12);
    chandelier(one, f);
    g.draw(one, 1, 1);
    g.outline(0x2a1a10, false, 140);
  }) },
  /** 샹들리에 빛 (밤 · 더하기) 31×27 */
  nsChandGlow: { w: 31, h: 27, frames: 1, build: frames(31, 27, 1, (g) => ellipse(g, 31, 27, (d) => [0xffe2a0, Math.round(150 * (1 - d) ** 1.6)])) },
  /** 발밑 따뜻한 빛 웅덩이 34×9 */
  nsPool: { w: 34, h: 9, frames: 1, build: frames(34, 9, 1, (g) => ellipse(g, 34, 9, (d) => [0xffd27a, Math.round(120 * (1 - d) ** 1.3)])) },
  /** 금빛 반짝이 5×5 (0 큰 십자 · 1 작은 점) */
  nsMote: {
    w: 5,
    h: 5,
    frames: 2,
    build: frames(5, 5, 2, (g, f) => {
      g.set(2, 2, WHITE);
      if (f === 0) {
        for (const [x, y] of [[2, 1], [2, 3], [1, 2], [3, 2]] as const) g.set(x, y, GOLD_HI);
        for (const [x, y] of [[2, 0], [2, 4], [0, 2], [4, 2]] as const) g.set(x, y, GOLD, 190);
      } else for (const [x, y] of [[2, 1], [1, 2], [3, 2], [2, 3]] as const) g.set(x, y, GOLD, 200);
    }),
  },
  /** 크리스탈 물방울 3×6 (0 기본 · 1 무지개 빛) — 샹들리에 오라 */
  nsPrism: {
    w: 3,
    h: 6,
    frames: 2,
    build: frames(3, 6, 2, (g, f) => {
      g.set(1, 0, GOLD);
      g.set(1, 1, WHITE);
      g.set(0, 2, CRYS);
      g.set(1, 2, f ? RAINBOW[4] : WHITE);
      g.set(2, 2, CRYS_LO);
      g.set(0, 3, CRYS_LO);
      g.set(1, 3, f ? RAINBOW[0] : CRYS);
      g.set(2, 3, CRYS_DEEP);
      g.set(1, 4, f ? RAINBOW[2] : CRYS_LO);
      g.set(1, 5, CRYS_DEEP);
      g.outline(0x24344a, false, 150);
    }),
  },
  /** 무지개 빛 한 줄기 7×3 */
  nsRainbow: {
    w: 7,
    h: 3,
    frames: 1,
    build: frames(7, 3, 1, (g) => {
      RAINBOW.forEach((c, i) => g.set(i, 1 + (i === 0 || i === 5 ? 0 : 0), c, 220));
      g.set(6, 1, WHITE, 200);
      g.set(3, 0, WHITE, 140);
      g.set(3, 2, WHITE, 140);
    }),
  },
  /** 몸 뒤 금빛 (샹들리에 오라 밤) 21×25 */
  nsWarm: { w: 21, h: 25, frames: 1, build: frames(21, 25, 1, (g) => ellipse(g, 21, 25, (d) => [0xffd890, Math.round(110 * (1 - d) ** 1.5)])) },

  /** 흰 거품 띠 22×6 (2장 찰랑) — 물보라 오라 발밑 */
  nsFoam: {
    w: 22,
    h: 6,
    frames: 2,
    build: frames(22, 6, 2, (g, f) => {
      ellipse(g, 22, 6, (d, x, y) => {
        if (d < 0.45) return [AQUA_LO, 170];
        if (d < 0.7) return (x + y + f) % 3 === 0 ? [FOAM_LO, 240] : [AQUA, 220];
        return (x * 3 + f * 2 + y) % 4 === 0 ? [AQUA, 230] : [WHITE, 255];
      });
    }),
  },
  /** 물보라 왕관 9×7 (3장: 튀어 오름 → 활짝 → 흩어짐) */
  nsSplash: {
    w: 9,
    h: 7,
    frames: 3,
    build: frames(9, 7, 3, (g, f) => {
      const pts: readonly (readonly [number, number, Color])[] =
        f === 0
          ? [[4, 2, WHITE], [3, 3, FOAM], [5, 3, FOAM], [4, 3, AQUA], [2, 5, FOAM_LO], [6, 5, FOAM_LO], [3, 4, AQUA], [5, 4, AQUA], [4, 5, AQUA_LO]]
          : f === 1
            ? [[1, 1, WHITE], [4, 0, WHITE], [7, 1, WHITE], [2, 2, FOAM], [6, 2, FOAM], [4, 1, AQUA], [3, 3, AQUA], [5, 3, AQUA], [1, 4, FOAM_LO], [7, 4, FOAM_LO], [2, 5, FOAM], [6, 5, FOAM], [4, 5, AQUA_LO]]
            : [[0, 2, FOAM], [8, 2, FOAM], [2, 4, FOAM_LO], [6, 4, FOAM_LO], [1, 6, FOAM], [4, 6, FOAM_LO], [7, 6, FOAM]];
      for (const [x, y, c] of pts) g.set(x, y, c, f === 2 ? 190 : 255);
    }),
  },
  /** 물방울 3×3 */
  nsDrop: {
    w: 3,
    h: 3,
    frames: 1,
    build: frames(3, 3, 1, (g) => {
      g.set(1, 0, WHITE);
      g.set(0, 1, AQUA);
      g.set(1, 1, FOAM);
      g.set(2, 1, AQUA_LO);
      g.set(1, 2, AQUA_LO);
    }),
  },

  /** 물마루 한 토막 7×4 (0 가로 · 1 세로) — 흰 거품 꼭대기 + 바닷물빛 그늘 */
  nsCrest: {
    w: 7,
    h: 7,
    frames: 2,
    build: frames(7, 7, 2, (g, f) => {
      const pts: [number, number, Color, number][] = [
        [1, 3, FOAM, 230], [2, 3, WHITE, 255], [3, 3, WHITE, 255], [4, 3, FOAM, 240], [5, 3, FOAM_LO, 200],
        [0, 4, AQUA, 150], [1, 4, AQUA, 220], [2, 4, AQUA_LO, 240], [3, 4, AQUA_LO, 240], [4, 4, AQUA, 220], [5, 4, AQUA, 170], [6, 4, AQUA, 110],
        [2, 2, WHITE, 160],
      ];
      for (const [x, y, c, al] of pts) {
        if (f === 0) g.set(x, y, c, al);
        else g.set(y, x, c, al);
      }
    }),
  },
  /** 지나온 자리 물길 9×5 (0 가로 · 1 세로) — 옅은 바닷물빛 */
  nsTrail: {
    w: 9,
    h: 9,
    frames: 2,
    build: frames(9, 9, 2, (g, f) => {
      for (let k = 0; k < 9; k++)
        for (const [o, c, al] of [[3, AQUA, 90], [4, AQUA_LO, 130], [5, AQUA, 90]] as const) {
          if (f === 0) g.set(k, o, c, al);
          else g.set(o, k, c, al);
        }
    }),
  },
  /** 발밑 바다 한 조각 32×10 (3장: 물결 줄이 흘러간다) — 짙은 바닷물 + 밝은 물결 줄 + 둘레 흰 물마루 (군데군데 끊김) */
  nsSea: {
    w: 32,
    h: 10,
    frames: 3,
    build: frames(32, 10, 3, (g, f) => {
      ellipse(g, 32, 10, (d, x, y) => {
        if (d > 0.78) return (x * 5 + y * 3 + f * 7) % 9 < 6 ? [y < 5 ? FOAM : WHITE, 245] : [AQUA, 220];
        if (d > 0.62) return [AQUA, 235];
        const line = (x + y * 3 + f * 4) % 11;
        if (line === 0 || line === 1) return [AQUA, 235];
        return [y < 4 ? AQUA_LO : SEA, 240];
      });
    }),
  },
  /** 찰랑이는 작은 물결 7×3 (2장) */
  nsWave: {
    w: 7,
    h: 3,
    frames: 2,
    build: frames(7, 3, 2, (g, f) => {
      const top = f ? [1, 2, 3, 4, 5] : [2, 3, 4];
      for (let x = 0; x < 7; x++) g.set(x, 2, x % 2 ? AQUA : AQUA_LO, 170);
      for (const x of top) g.set(x, 1, FOAM, 240);
      g.set(f ? 3 : 3, 0, WHITE, 230);
    }),
  },
  /** 윤슬 5×5 (0 금빛 큰 반짝 · 1 흰 작은 반짝) */
  nsGlint: {
    w: 5,
    h: 5,
    frames: 2,
    build: frames(5, 5, 2, (g, f) => {
      g.set(2, 2, WHITE);
      if (!f) {
        for (const [x, y] of [[2, 1], [2, 3], [1, 2], [3, 2]] as const) g.set(x, y, GOLD_HI);
        for (const [x, y] of [[0, 2], [4, 2]] as const) g.set(x, y, GOLD, 210);
        for (const [x, y] of [[2, 0], [2, 4]] as const) g.set(x, y, GOLD_LO, 170);
      } else {
        g.set(1, 2, FOAM, 220);
        g.set(3, 2, FOAM, 220);
      }
    }),
  },
  /** 물살·물결 밤 빛 15×7 */
  nsSeaGlow: { w: 15, h: 7, frames: 1, build: frames(15, 7, 1, (g) => ellipse(g, 15, 7, (d) => [0x9ad8ff, Math.round(110 * (1 - d) ** 1.4)])) },
} as const;

/** 발 칸 두 점 (cosmeticFx COSMETIC_FX에 섞인다 — 움직임 tap·puff는 cosmeticFx trail이 그린다) */
export const SELECT_FX = {
  ns_heels: { kind: "trail", art: "nsHeel", step: 8, life: 2600, motion: "tap" },
  ns_powder: { kind: "trail", art: "nsPowderDent", step: 8, life: 2800, motion: "puff" },
  // 11/29 2차 오라 둘 (지나온 자리를 기억하지 않는다 — selectAuraItem이 그린다)
  ns_chand: { kind: "aura", motion: "nsChand", light: true },
  ns_spray: { kind: "aura", motion: "nsSpray", light: true },
} satisfies Record<string, FxSpec>;
/** 한 벌 세트 연출 (protocol SELECT_SETS id → 오라) */
export const SELECT_SET_FX: Readonly<Record<string, FxSpec>> = {
  "winter-runway": { kind: "aura", motion: "nsRunway", light: true },
  "ski-resort": { kind: "aura", motion: "nsPowder", light: true },
  // 11/29 2차: 「VIP 라운지」 머리 위 샹들리에 · 「요트 클럽 회원」 물길·바다 한 조각
  "hotel-lounge": { kind: "aura", motion: "nsLounge", light: true },
  "yacht-club": { kind: "aura", motion: "nsYacht", light: true },
};
export type SelectMotion = "nsRunway" | "nsPowder" | "nsLounge" | "nsYacht";
/** 11/29 2차 오라 아이템 (상태 없음) */
export type SelectAuraMotion = "nsChand" | "nsSpray";
/** 11/29 「VIP 라운지」 한 벌: 머리 위 샹들리에 자리만큼 이름표·칭호를 올린다 (cosmeticFx labelTop — 운영자 11/29 추천안 15px + 한 칸) */
export const LOUNGE_LABEL_UP = 16;

/** 그리기 도우미 (cosmeticFx가 넘긴다 — raftSetFx RaftSetDraw와 같은 모양) */
export type SelectDraw = { push: (art: FxArtId, frame: number, x: number, y: number, o?: Partial<FxCmd>) => void; night: boolean; depth: number };

const h01 = (k: number, s: number) => {
  const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const CARPET_EVERY = 22;
const CARPET_LIFE = 1500;
const CARPET_OPEN = 350;
const TRACK_EVERY = 8;
const TRACK_LIFE = 3000;
const BURST_MS = 700;
/** 걸을 때 · 멈춤·앉기·낚시 때 카메라 플래시 간격 (운영자 11/28) */
export const FLASH_WALK_MS = 2500;
export const FLASH_IDLE_MS = 4000;
const PUFF_IDLE_MS = 4000;
/** 11/29 요트: 걸음마다 물마루 (8px) · 1.4초 · 라운지: 지나온 자리 금빛 반짝이 (5px) · 0.9초 */
const WAKE_EVERY = 8;
const WAKE_LIFE = 1400;
const MOTE_EVERY = 5;
const MOTE_LIFE = 900;

type Carpet = { x: number; y: number; t: number; hx: number; hy: number };
type Wake = { x: number; y: number; t: number; horiz: boolean };
type Mote = { x: number; y: number; t: number };
type Track = { x: number; y: number; t: number; horiz: boolean };

/** 한 아바타의 셀렉트숍 세트 연출 상태 (지나온 자리 · 점프) */
export class SelectSetSim {
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private walked = 0;
  private carpets: Carpet[] = [];
  private tracks: Track[] = [];
  private wakes: Wake[] = [];
  private motes: Mote[] = [];
  private air = false;
  private takeoffAt = -1e9;
  private landAt = -1e9;

  aura(motion: SelectMotion, f: FxInput, t: number, d: SelectDraw): void {
    if (f.hidden) return;
    const calm = f.reduced || !!f.still;
    const now = f.now;
    const moving = f.moving && !calm;
    const [hx, hy] = f.dir === DIR.left ? [-1, 0] : f.dir === DIR.right ? [1, 0] : f.dir === DIR.up ? [0, -1] : [0, 1];
    // 지나온 자리 기억 (카펫 22px · 스키 자국 8px마다)
    if (moving && !Number.isNaN(this.lastX)) {
      this.walked += Math.hypot(f.x - this.lastX, f.y - this.lastY);
      const every = motion === "nsRunway" ? CARPET_EVERY : motion === "nsLounge" ? MOTE_EVERY : motion === "nsYacht" ? WAKE_EVERY : TRACK_EVERY;
      if (this.walked >= every) {
        this.walked = 0;
        if (motion === "nsRunway") this.carpets.push({ x: Math.round(f.x - hx * 6), y: Math.round(f.y + 1 - hy * 6), t: now, hx, hy });
        else if (motion === "nsLounge") this.motes.push({ x: Math.round(f.x - hx * 6 + (h01(now % 997, 1) * 5 - 2.5)), y: Math.round(f.y - 4 - h01(now % 991, 2) * 9), t: now });
        else if (motion === "nsYacht") {
          if (!this.air) this.wakes.push({ x: Math.round(f.x - hx * 4), y: Math.round(f.y - hy * 4), t: now, horiz: hy === 0 });
        } else if (!this.air) this.tracks.push({ x: Math.round(f.x - hx * 6), y: Math.round(f.y - hy * 6), t: now, horiz: hy === 0 });
      }
    } else if (!moving) this.walked = 0;
    this.lastX = f.x;
    this.lastY = f.y;
    // 점프: 들어 올린 높이(hop)로 뛰어오름·내려앉음을 안다
    const up = (f.hop ?? 0) > 0;
    if (up && !this.air) this.takeoffAt = now;
    if (!up && this.air) this.landAt = now;
    this.air = up;
    this.carpets = this.carpets.filter((c) => now - c.t < CARPET_LIFE).slice(-6);
    this.tracks = this.tracks.filter((s) => now - s.t < TRACK_LIFE).slice(-24);
    this.wakes = this.wakes.filter((w) => now - w.t < WAKE_LIFE).slice(-24);
    this.motes = this.motes.filter((p) => now - p.t < MOTE_LIFE).slice(-24);
    if (motion === "nsRunway") this.runway(f, t, now, moving, calm, d);
    else if (motion === "nsLounge") this.lounge(f, t, now, moving, hx, d);
    else if (motion === "nsYacht") this.yacht(f, t, now, moving, hx, hy, d);
    else this.powder(f, t, now, moving, calm, d);
  }

  private runway(f: FxInput, t: number, now: number, moving: boolean, calm: boolean, d: SelectDraw): void {
    const at = (art: FxArtId, frame: number, x: number, y: number, o: Partial<FxCmd>) => d.push(art, frame, x, y, o);
    for (const c of this.carpets) {
      const u = (now - c.t) / CARPET_LIFE;
      const open = Math.min(1, (now - c.t) / CARPET_OPEN);
      const fade = u < 0.7 ? 1 : (1 - u) / 0.3;
      const len = Math.max(1, Math.round(26 * open));
      // 걷는 쪽으로 펼친다 (위아래로 걸으면 세워서)
      const horiz = c.hy === 0;
      const dir = horiz ? c.hx : c.hy;
      const rot = horiz ? 0 : Math.PI / 2;
      const ex = horiz ? c.x + dir * len : c.x;
      const ey = horiz ? c.y : c.y + dir * len;
      at("nsCarpet", 0, c.x, c.y, { ox: dir > 0 ? 0 : 1, oy: 0.5, sx: len / 26, rot, alpha: fade, layer: "ground", depth: 0 });
      if (open < 1) at("nsCarpetRoll", 0, ex, ey, { ox: 0.5, oy: 0.55, rot, layer: "ground", depth: 0 });
    }
    if (!moving) {
      // 멈춤·벤치·자동 낚시: 발치(앉으면 한 칸 앞)에 작은 타원 카펫
      const ry = f.y + (f.seated ? 4 : 0);
      at("nsRug", 0, f.x, ry, { alpha: 1, layer: "ground", depth: 0 });
    }
    // 카메라 플래시 (몸 둘레 한 곳에서 번쩍 — 멈춘 그림은 한 장)
    const cyc = moving ? FLASH_WALK_MS : FLASH_IDLE_MS;
    const n = calm ? 0 : Math.floor(now / cyc);
    const k = calm ? 0.6 : (now % cyc) / 360;
    if (k < 1) {
      const side = h01(n, 3) < 0.5 ? -1 : 1;
      // 11/29 몸·얼굴에 겹치지 않게 몸 옆 바깥으로 (몸 그림 폭 20 → 가운데에서 13칸 넘게)
      const fx = f.x + side * (13 + Math.round(h01(n, 5) * 5));
      const fy = f.headY - 6 - Math.round(h01(n, 7) * Math.max(6, f.artTop * 0.8));
      at("nsFlash", k < 0.45 ? 0 : 1, fx, fy, { alpha: k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55, layer: d.night ? "light" : "body", depth: d.depth + 0.5 });
      if (d.night) at("nsFlashGlow", 0, fx, fy, { alpha: k < 0.45 ? 0.55 : 0.35 * (1 - k), layer: "light", depth: 0 });
    }
    void t;
  }

  /** 11/29 「VIP 라운지」: 머리 위 금 샹들리에가 작은 원을 그리며 빙글 (걸으면 한 박자 늦게) + 발밑 빛 웅덩이 + 금빛 반짝이가 살랑 내려앉는다 */
  private lounge(f: FxInput, t: number, now: number, moving: boolean, hx: number, d: SelectDraw): void {
    const at = (art: FxArtId, frame: number, x: number, y: number, o: Partial<FxCmd>) => d.push(art, frame, x, y, o);
    const top = f.headY - f.artTop;
    const lag = moving ? -hx * 3 : 0;
    const a = t / 1500;
    const cx = f.x + lag + Math.cos(a) * 3;
    const cy = top - 15 + Math.sin(a) + Math.sin(t / 650) * 0.8;
    at("nsChand", Math.floor(t / 140) % 6, Math.round(cx), Math.round(cy), { ox: 0.5, oy: 0, layer: "body", depth: d.depth + 0.6 });
    at("nsChandGlow", 0, Math.round(cx), Math.round(cy + 6), { ox: 0.5, oy: 0.5, alpha: d.night ? 0.95 : 0.35, layer: "light", depth: 0, add: true });
    const py = f.y + (f.seated ? 4 : 0);
    at("nsPool", 0, f.x, py, { ox: 0.5, oy: 0.5, alpha: d.night ? 0.9 : 0.45, layer: d.night ? "light" : "ground", depth: 0, add: d.night });
    for (let i = 0; i < 5; i++) {
      const per = 2600 + i * 170;
      const u = ((t + i * 431) % per) / per;
      const ang = h01(Math.floor((t + i * 431) / per), i + 11) * Math.PI * 2;
      const r = 9 + u * 5;
      const z = Math.sin(ang);
      const y = cy + 10 + u * (f.headY - cy - 10) + z * 2;
      at("nsMote", (Math.floor(t / 180) + i) % 3 === 0 ? 0 : 1, Math.round(cx + Math.cos(ang) * r), Math.round(y), {
        ox: 0.5,
        oy: 0.5,
        alpha: Math.sin(u * Math.PI),
        layer: d.night ? "light" : "body",
        depth: d.depth + (z > 0 ? 0.3 : -0.3),
      });
    }
    for (const p of this.motes) {
      const u = (now - p.t) / MOTE_LIFE;
      if (u < 0 || u >= 1) continue;
      at("nsMote", u < 0.4 ? 0 : 1, p.x, p.y - Math.round(u * 3), { ox: 0.5, oy: 0.5, alpha: 1 - u, layer: d.night ? "light" : "body", depth: d.depth - 0.5 });
    }
  }

  /** 11/29 「요트 클럽 회원」: 걸으면 물길 + 양옆으로 벌어지는 흰 물마루 + 금빛 윤슬 · 멈춤·벤치·자동 낚시면 발밑 바다 한 조각 + 찰랑 물결 + 윤슬 (보는 쪽 앞에도 — 낚시 자리면 물 위) */
  private yacht(f: FxInput, t: number, now: number, moving: boolean, hx: number, hy: number, d: SelectDraw): void {
    const at = (art: FxArtId, frame: number, x: number, y: number, o: Partial<FxCmd>) => d.push(art, frame, x, y, o);
    for (const w of this.wakes) {
      const u = (now - w.t) / WAKE_LIFE;
      if (u < 0 || u >= 1) continue;
      const al = u < 0.45 ? 1 : (1 - u) / 0.55;
      const spread = 2 + u * 9;
      at("nsTrail", w.horiz ? 0 : 1, w.x, w.y, { ox: 0.5, oy: 0.5, alpha: al * 0.9, layer: "ground", depth: 0 });
      for (const s of [-1, 1]) {
        const x = w.horiz ? w.x : w.x + s * spread;
        const y = w.horiz ? w.y + s * spread * 0.75 : w.y;
        at("nsCrest", w.horiz ? 0 : 1, Math.round(x), Math.round(y), { ox: 0.5, oy: 0.5, alpha: al, layer: "ground", depth: 0 });
      }
      if (d.night) at("nsSeaGlow", 0, w.x, w.y, { ox: 0.5, oy: 0.5, alpha: al * 0.5, layer: "light", depth: 0, add: true });
      const gk = Math.floor(w.t / 7) % 3;
      if (u > 0.15 && u < 0.75) at("nsGlint", gk === 0 ? 0 : 1, w.x, w.y + (gk - 1) * 3, { ox: 0.5, oy: 0.5, alpha: Math.sin(((u - 0.15) / 0.6) * Math.PI), layer: d.night ? "light" : "ground", depth: 0 });
    }
    if (moving) {
      at("nsWave", Math.floor(t / 150) % 2, f.x + hx * 5, f.y + hy * 3, { ox: 0.5, oy: 0.6, alpha: 0.9, layer: "ground", depth: 0 });
      return;
    }
    const by = f.y + (f.seated ? 4 : 0);
    at("nsSea", Math.floor(t / 260) % 3, f.x, by, { ox: 0.5, oy: 0.5, alpha: 1, layer: "ground", depth: 0 });
    if (d.night) at("nsSeaGlow", 0, f.x, by, { ox: 0.5, oy: 0.5, sx: 2.2, sy: 1.6, alpha: 0.55, layer: "light", depth: 0, add: true });
    for (const [s, ph] of [
      [-1, 0],
      [1, Math.PI],
    ] as const) {
      const bob = Math.sin(t / 520 + ph);
      at("nsWave", bob > 0 ? 1 : 0, f.x + s * (12 + Math.round(bob)), by + 1, { ox: 0.5, oy: 0.6, alpha: 0.95, layer: "ground", depth: 0 });
    }
    const spots: readonly (readonly [number, number])[] = [
      [-9, -1],
      [8, 2],
      [3, -2],
    ];
    spots.forEach(([dx, dy], i) => {
      const ph = 0.5 + 0.5 * Math.sin(t / 380 + i * 2.2);
      if (ph < 0.25) return;
      at("nsGlint", ph > 0.75 ? 0 : 1, f.x + dx, by + dy, { ox: 0.5, oy: 0.5, alpha: ph, layer: d.night ? "light" : "ground", depth: 0 });
    });
    // 보는 쪽 앞 윤슬 넷 (낚시 자리는 물을 보고 앉으니 물 위에서 반짝인다)
    for (let i = 0; i < 4; i++) {
      const per = 1500 + i * 210;
      const k = Math.floor(t / per);
      const u = (t % per) / per;
      const tw = Math.sin(Math.min(1, u * 1.6) * Math.PI);
      if (tw < 0.05) continue;
      const along = 14 + h01(k * 5 + i, 21) * 16;
      const side = (h01(k * 3 + i, 22) - 0.5) * 28;
      const x = f.x + hx * along + (hy !== 0 ? side : 0);
      const y = by + hy * along + (hx !== 0 ? side * 0.4 : 0) - 2;
      at("nsGlint", i % 2, Math.round(x), Math.round(y), { ox: 0.5, oy: 0.5, alpha: tw * 0.9, layer: d.night ? "light" : "ground", depth: 0 });
    }
  }

  private powder(f: FxInput, t: number, now: number, moving: boolean, calm: boolean, d: SelectDraw): void {
    const at = (art: FxArtId, frame: number, x: number, y: number, o: Partial<FxCmd>) => d.push(art, frame, x, y, o);
    for (const s of this.tracks) {
      const u = (now - s.t) / TRACK_LIFE;
      at("nsTrack", s.horiz ? 0 : 1, s.x, s.y, { alpha: (u < 0.6 ? 1 : (1 - u) / 0.4) * 0.9, layer: "ground", depth: 0 });
    }
    // 점프: 뛰어오를 때 작게, 내려앉을 때 크게 가루눈
    for (const [t0, big] of [
      [this.takeoffAt, false],
      [this.landAt, true],
    ] as const) {
      const k = (now - t0) / BURST_MS;
      if (!(k >= 0 && k < 1) || calm) continue;
      const n = big ? 16 : 7;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.05 + (0.9 * i) / (n - 1));
        const sp = (big ? 16 : 8) * (0.6 + 0.4 * h01(i, t0 % 997));
        const px = f.x + Math.cos(a) * sp * k * (i % 2 ? 1 : 1.15);
        const py = f.y - Math.sin(a) * sp * 0.8 * Math.sin(Math.min(1, k * 1.3) * Math.PI) - 1;
        at("nsGrain", 0, Math.round(px), Math.round(py), { alpha: 1 - k * 0.8, layer: "body", depth: d.depth + (Math.sin(a) > 0.3 && i % 3 === 0 ? -0.2 : 0.2) });
      }
      const fr = Math.min(2, Math.floor(k * 3));
      at("nsPuff", fr, f.x - 5 - Math.round(k * 4), f.y, { oy: 1, alpha: 1 - k * 0.6, layer: "body", depth: d.depth + 0.2 });
      at("nsPuff", fr, f.x + 5 + Math.round(k * 4), f.y, { oy: 1, alpha: 1 - k * 0.6, layer: "body", depth: d.depth + 0.2, flip: true });
      if (big) at("nsPuff", fr, f.x, f.y - 2 - Math.round(k * 3), { oy: 1, alpha: 1 - k * 0.7, layer: "body", depth: d.depth + 0.25 });
    }
    if (moving) return;
    // 멈춤·벤치·자동 낚시: 발 둘레 눈 결정 넷이 번갈아 반짝 + 4초마다 발끝 가루눈
    const by = f.y + (f.seated ? 3 : 0);
    // 11/29 몸 그림 바깥 (몸 위로 올라오지 않게) · 깊이는 그 자리 땅 높이 (위쪽 결정은 몸 뒤)
    const spots: readonly (readonly [number, number])[] = [
      [-12, -2],
      [11, -5],
      [-12, -11],
      [12, -14],
    ];
    spots.forEach(([dx, dy], i) => {
      const ph = calm ? (i % 2 ? 0.9 : 0.5) : 0.5 + 0.5 * Math.sin(t / 420 + i * 1.9);
      if (ph < 0.2) return;
      at("nsCrystal", ph > 0.7 ? 0 : 1, f.x + dx, by + dy, { alpha: ph, layer: "body", add: d.night, depth: d.depth + (dy > -4 ? 0.3 : -0.3) });
      if (d.night) at("nsCrystalGlow", 0, f.x + dx, by + dy, { alpha: 0.7 * ph, layer: "light", depth: 0 });
    });
    const k = calm ? 1 : (now % PUFF_IDLE_MS) / 650;
    if (k < 1) at("nsPuff", Math.min(2, Math.floor(k * 3)), f.x + 4, by - k * 2, { oy: 1, alpha: 1 - k * 0.7, layer: "body", depth: d.depth + 0.2 });
  }
}

/** 11/29 2차 오라 아이템 (상태 없음): 샹들리에 오라 · 물보라 오라 */
export function selectAuraItem(motion: SelectAuraMotion, f: FxInput, t: number, d: SelectDraw): void {
  if (f.hidden) return;
  const at = (art: FxArtId, frame: number, x: number, y: number, o: Partial<FxCmd>) => d.push(art, frame, x, y, o);
  if (motion === "nsChand") {
    // 크리스탈 물방울 다섯이 기울어진 고리를 따라 몸 둘레를 돈다 (앞을 지날 땐 몸 앞) + 3.2초마다 한 알에 무지개 빛 + 밤엔 몸 뒤 금빛
    const midY = f.headY - 11;
    for (let i = 0; i < 5; i++) {
      const a = t / 2100 + (i * Math.PI * 2) / 5;
      const z = Math.sin(a);
      const x = f.x + Math.cos(a) * 11;
      const y = midY + z * 2.5 + Math.sin(t / 520 + i * 1.7) * 1.2 - (i % 2) * 3;
      const cyc = 3200;
      const lit = Math.floor(h01(Math.floor(t / cyc), 3) * 5) === i && t % cyc < 700;
      at("nsPrism", lit ? 1 : 0, Math.round(x), Math.round(y), { ox: 0.5, oy: 0.5, alpha: 0.75 + 0.25 * z, layer: "body", depth: d.depth + (z > 0 ? 0.3 : -0.3) });
      if (lit) at("nsRainbow", 0, Math.round(x + 2), Math.round(y - 1), { ox: 0, oy: 0.5, alpha: Math.sin(((t % cyc) / 700) * Math.PI), layer: "body", depth: d.depth + 0.4 });
    }
    if (d.night) at("nsWarm", 0, f.x, midY - 2, { ox: 0.5, oy: 0.5, alpha: 0.7, layer: "light", depth: 0, add: true });
    return;
  }
  // 물보라: 발밑 흰 거품 띠 + 물방울 여섯이 피어오르고 + 1.3초마다 몸 옆 물보라 왕관과 물방울 포물선 일곱 + 세 번에 한 번 작은 무지개
  const fy = f.y + (f.seated ? 3 : 0);
  at("nsFoam", Math.floor(t / 400) % 2, f.x, fy, { ox: 0.5, oy: 0.5, alpha: 1, layer: "ground", depth: 0 });
  if (d.night) at("nsSeaGlow", 0, f.x, fy, { ox: 0.5, oy: 0.5, sx: 1.6, sy: 1.4, alpha: 0.6, layer: "light", depth: 0, add: true });
  for (let i = 0; i < 6; i++) {
    const per = 1900 + i * 160;
    const u = ((t + i * 377) % per) / per;
    const ang = h01(Math.floor((t + i * 377) / per), i + 31) * Math.PI * 2;
    const z = Math.sin(ang);
    at("nsDrop", 0, Math.round(f.x + Math.cos(ang) * (8 + u * 3)), Math.round(fy - 1 - u * 15 + z * 1.5), { ox: 0.5, oy: 0.5, alpha: Math.sin(u * Math.PI) * 0.95, layer: "body", depth: d.depth + (z > 0 ? 0.3 : -0.3) });
  }
  const cyc = 1300;
  const k = Math.floor(t / cyc);
  const u = (t % cyc) / 800;
  if (u >= 1) return;
  const side = k % 2 ? 1 : -1;
  const sx = f.x + side * (9 + Math.round(h01(k, 5) * 3));
  at("nsSplash", Math.min(2, Math.floor(u * 3)), sx, fy + 1, { ox: 0.5, oy: 1, sx: 1.3, sy: 1.3, alpha: 1 - u * 0.4, layer: "body", depth: d.depth + (h01(k, 6) < 0.5 ? 0.2 : -0.2) });
  for (let i = 0; i < 7; i++) {
    const vx = (i - 3) * 1.8 + side * 1.5;
    at("nsDrop", 0, Math.round(sx + vx * u * 3), Math.round(fy - 5 - Math.sin(u * Math.PI) * (9 + (i % 3) * 3)), { ox: 0.5, oy: 0.5, alpha: 1 - u * 0.5, layer: "body", depth: d.depth + 0.25 });
  }
  if (k % 3 === 0) at("nsRainbow", 0, sx - 3, fy - 15, { alpha: Math.sin(u * Math.PI) * 0.9, layer: "body", depth: d.depth + 0.3 });
}

/** 따로 그리는 연출(발자국) 아이콘 — 그림은 selectGear ICONS7 (해당 없으면 null) */
export function selectFxIconGrid(id: string): Grid | null {
  return id in SELECT_FX ? (ICONS7[id]?.() ?? null) : null;
}
