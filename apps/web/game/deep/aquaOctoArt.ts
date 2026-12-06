import { Grid, mix, type Color } from "../sprites/pixel";
import { AQ_DRAW, AQ_FRAMES } from "../housing/aquariumArt";

// 12/5 해변 가운데 「수족관 문어」 그림 (game/deep/AquaOcto가 바닷가에 세운다 · 집 없는 손님 거절 창 얼굴도 같은 그림).
// 시안 ~/Desktop/목요일작업/심해시안/v4/work_octo/octo_art.js A.octo(f, shop = true)와 octo_page.js seller()를 그대로 옮겼다:
//  보라 4톤 문어 + 주홍 점무늬·빨판 · 초록 회계 차양 · 금테 외알 안경 · 파랑 목줄 사원증. 옆에 작은 어항(수족관 가구 그림 그대로)
//  테두리는 시안 lib.js outline(제 색을 어둡게 — 검은 선 아님)과 같다.

/** 시안 lib.js G의 필요한 만큼 (원·타원·선·제 색 테두리) */
class LG extends Grid {
  hl(x0: number, x1: number, y: number, c: Color): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  vl(x: number, y0: number, y1: number, c: Color): void {
    for (let y = y0; y <= y1; y++) this.set(x, y, c);
  }
  circ(cx: number, cy: number, r: number, c: Color, ramp?: readonly Color[]): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > r) continue;
        if (ramp) {
          const l = ((x - cx) * -0.6 + (y - cy) * -0.8) / r;
          const k = l > 0.45 ? 0 : l > -0.1 ? 1 : l > -0.6 ? 2 : 3;
          this.set(x, y, ramp[Math.min(ramp.length - 1, k)]);
        } else this.set(x, y, c);
      }
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: Color): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.set(x, y, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Color): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0 || 1;
    for (let i = 0; i <= n; i++) this.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
  }
  /** 제 색 테두리 (빈 칸 중 칠한 칸과 맞닿은 곳에 가장 어두운 이웃 색을 더 어둡게) */
  selfOutline(k = 0.42): this {
    const W = this.w;
    const Hh = this.h;
    const src = this.px.slice();
    const lum = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;
    for (let y = 0; y < Hh; y++)
      for (let x = 0; x < W; x++) {
        if ((src[y * W + x] & 255) !== 0) continue;
        let best = -1;
        let bl = 1e9;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= Hh) continue;
          const v = src[ny * W + nx];
          if ((v & 255) < 200) continue;
          const c = v >>> 8;
          const l = lum(c);
          if (l < bl) {
            bl = l;
            best = c;
          }
        }
        if (best < 0) continue;
        this.px[y * W + x] = ((mix(mix(best, 0, k), 0x16121a, 0.3) << 8) | 254) >>> 0;
      }
    return this;
  }
}

const dk = (c: Color, t: number) => mix(c, 0, t);
const P = [0xd6aaf0, 0xa676d6, 0x7c50b2, 0x58348a] as const; // 보라 4톤
const CO = [0xffbe9c, 0xf47c54, 0xc8543c] as const; // 주홍 빨판·점
export const OCTO_W = 40;
export const OCTO_H = 36;

function tentacle(g: LG, bx: number, by: number, ey: number, dir: number, f: number, ph: number, o: { back?: boolean; spread?: number } = {}): void {
  const n = ey - by;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const x = bx + dir * k * k * (o.spread ?? 5) + Math.sin(ph + k * 3.2 + f * 1.05) * 1.1 * k;
    pts.push([x, by + i]);
  }
  // 끝 말림
  const [lx, ly] = pts[pts.length - 1];
  pts.push([lx + dir * 1, ly], [lx + dir * 2, ly - 1], [lx + dir * 2, ly - 2]);
  pts.forEach(([x, y], i) => {
    const k = i / pts.length;
    const w = k < 0.3 ? 4 : k < 0.62 ? 3 : k < 0.86 ? 2 : 1;
    const x0 = Math.round(x - (w - 1) / 2);
    for (let j = 0; j < w; j++) {
      const c = w === 1 ? P[2] : j === 0 ? P[o.back ? 2 : 1] : j === w - 1 ? P[3] : P[o.back ? 2 : 1];
      g.set(x0 + j, y, o.back ? dk(c, 0.12) : c);
    }
    if (!o.back && w >= 2 && i % 3 === 1 && i > 1) g.set(x0 + (dir > 0 ? 0 : w - 1), y, i % 6 === 1 ? CO[0] : CO[1]);
  });
}

/** 문어 (f 0~5: 0 쉼 · 1 흔들 · 2 톡 · 3 쉼 · 4 깜빡 · 5 톡) — 판매용 (끌·각인대 없이 다리를 어항 쪽으로) */
export function octoGrid(f = 0): Grid {
  const g = new LG(OCTO_W, OCTO_H);
  const tap = f === 2 || f === 5;
  const blink = f === 4;
  const cx = 17;
  // 뒤 다리
  tentacle(g, 12, 19, 30, -1, f, 0.5, { back: true, spread: 6 });
  tentacle(g, 21, 19, 30, 1, f, 2.1, { back: true, spread: 3 });
  // 몸통(머리)
  g.circ(cx, 10, 8.6, 0, P);
  g.ell(cx, 16.5, 7.6, 4, P[1]);
  for (let y = 14; y <= 20; y++)
    for (let x = 9; x <= 26; x++) {
      const v = g.get(x, y);
      if (v & 255 && (x > cx + 4 || y > 18)) g.set(x, y, P[2]);
    }
  for (let y = 17; y <= 20; y++) for (let x = cx + 5; x <= 26; x++) if (g.get(x, y) & 255) g.set(x, y, P[3]);
  // 점무늬 (주홍)
  for (const [x, y, s] of [
    [13, 4, 2],
    [21, 3, 1],
    [24, 7, 1],
    [10, 8, 1],
    [19, 6, 1],
  ]) {
    g.rect(x, y, s, s, CO[1]);
    g.set(x, y, CO[0]);
  }
  // 머리 윗빛
  g.set(12, 3, 0xf4e4ff);
  g.set(13, 2, 0xf4e4ff);
  g.set(11, 4, 0xe8d0fa);
  // 회계 차양 (초록 챙 + 띠)
  for (let x = 8; x <= 26; x++) if (g.get(x, 9) & 255) g.set(x, 9, x === 8 || x === 26 ? 0x2a6a40 : 0x3c9a5c);
  for (let x = 9; x <= 27; x++) {
    g.set(x, 10, x < 13 ? 0x8ae0a4 : 0x5cc47e);
    g.set(x, 11, 0x2e7a48);
  }
  g.set(27, 10, 0x2e7a48);
  // 다리 (앞)
  tentacle(g, 10, 19, 31, -1, f, 1.3, { spread: 5 });
  tentacle(g, 14, 20, 32, -1, f, 3.0, { spread: 2 });
  tentacle(g, 19, 20, 32, 1, f, 4.2, { spread: 1.5 });
  // 어항 쪽으로 뻗은 오른다리
  const arm: [number, number][] = [
    [24, 18],
    [25, 18],
    [26, 18],
    [27, 18],
    [28, 17 + (tap ? 1 : 0)],
    [29, 17 + (tap ? 1 : 0)],
  ];
  arm.forEach(([x, y], i) => {
    g.set(x, y, P[1]);
    g.set(x, y + 1, i < 4 ? P[2] : P[3]);
    if (i % 2) g.set(x, y + 1, CO[1]);
  });
  // 얼굴
  if (!blink) {
    g.rect(11, 12, 3, 3, 0xf8f4ec);
    g.rect(12, 13, 2, 2, 0x1a1420);
    g.set(12, 13, 0xffffff);
    g.rect(20, 12, 3, 3, 0xf8f4ec);
    g.rect(21, 13, 2, 2, 0x1a1420);
    g.set(21, 13, 0xffffff);
  } else {
    g.hl(11, 13, 14, 0x2a1a34);
    g.hl(20, 22, 14, 0x2a1a34);
  }
  g.set(10, 16, 0xf0a0b8);
  g.set(24, 16, 0xf0a0b8);
  g.hl(16, 18, 17, 0x3a2050);
  g.set(15, 16, 0x3a2050);
  g.set(19, 16, 0x3a2050);
  // 사원증 (파랑 목줄 + 흰 카드)
  g.line(14, 18, 16, 21, 0x3a6ad8);
  g.line(20, 18, 18, 21, 0x3a6ad8);
  g.rect(15, 21, 5, 5, 0xf4f4f0);
  g.hl(15, 19, 21, 0x3a6ad8);
  g.set(16, 23, 0x7c50b2);
  g.hl(16, 18, 24, 0x9a9aa8);
  g.set(18, 23, 0x9a9aa8);
  g.selfOutline(0.45);
  // 외알 안경 (테두리 뒤에 얹음 — 금테)
  for (let a = 0; a < 20; a++) {
    const x = 21.5 + Math.cos((a / 20) * 6.283) * 2.7;
    const y = 13.5 + Math.sin((a / 20) * 6.283) * 2.7;
    g.set(x, y, a < 10 ? 0xb8861c : 0xf2c64a);
  }
  if (!blink) g.set(20, 12, 0xd8f0ff);
  g.set(24, 16, 0xf2c64a);
  g.set(25, 17, 0xd8a83a);
  g.set(25, 18, 0xf2c64a);
  g.set(24, 19, 0xd8a83a);
  return g;
}

/** 판매대 한 장 (48×36 — 발 y 34, 가운데 x 24): 오른쪽에 어항(헤엄 장면 bowlFrame), 왼쪽에 문어 */
export const SELLER_W = 48;
export const SELLER_H = 36;
export const SELLER_FOOT = 34;
export function aquaSellerGrid(f: number, bowlFrame: number): Grid {
  const g = new Grid(SELLER_W, SELLER_H);
  const bowl = new Grid(16, 16 + 10);
  AQ_DRAW.aq_bowl(bowl, 16, 26, `f${((bowlFrame % AQ_FRAMES) + AQ_FRAMES) % AQ_FRAMES}`);
  bowl.outline(0x1a1612, false, 170);
  g.draw(bowl, 30, SELLER_FOOT - bowl.h);
  g.draw(octoGrid(f), 0, 0);
  return g;
}
