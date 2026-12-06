import { bubble, bubbleField, cone, cvs, darkMask, disc, eIn, eInOut, eOut, fill, fishImg, glow, hangul, hex, lerp, line, mix, pxText, rect, rng, seg, shake, snow, stamp, vgrad, type C2, type RGB, type Scene } from "./kit";

// 12/6 침몰한 회사 유람선 입장 연출 (3.9초 — 소리 ship:enter를 1.45초에 튼다: 삐걱 1.45~2.35 · 쿵 2.40 · 새는 물 2.55~ · 똑 2.95/3.45/3.90).
//  ① 0~1.45  잠수종이 어두운 바닷속으로 내려가고, 아래에서 기울어진 「단합호」가 떠오른다 (난간에 「2026 하반기 전원 워크숍」 현수막). 잠수종 탐조등이 녹슨 철문을 비춘다.
//  ② 1.45~2.42 철문 앞: 손잡이 바퀴가 돌고 잠금쇠 넷이 풀리며 문이 삐걱 열린다 → 녹 가루·갇혀 있던 공기 거품 → 어둠 속으로 훅 (쿵)
//  ③ 2.42~3.9 배 안 복도: 손전등 빛 안에 기울어진 객실 복도 · 천장에서 새는 물줄기 · 바닥에 출렁이는 물 · 떠다니는 고깔모자·소주병

export const SHIP_SOUND_AT = 1.45;
const T1 = 1.45;
const T2 = 2.42;
const DUR = 3.9;
const TILT = -0.14;

const WATER: RGB[] = [hex("#2f7898"), hex("#195272"), hex("#0c2f4c"), hex("#061a30"), hex("#030c1a")];
const HULL = { hi: hex("#b4d0d4"), mid: hex("#86a6ae"), sh: hex("#5b7a86"), dk: hex("#36525e"), line: hex("#2a3e4a") };
const RED = { mid: hex("#743030"), sh: hex("#4c1e22"), dk: hex("#2e1216") };
const RUST = { a: hex("#9c5628"), b: hex("#c27c3c"), c: hex("#6a3618") };
const IRON = { hi: hex("#7c7068"), mid: hex("#564c48"), sh: hex("#3a3232"), dk: hex("#221c1e") };
const BRASS = { hi: hex("#f2d488"), mid: hex("#c4962e"), sh: hex("#7e561c") };
const WEED = [hex("#2e5a3a"), hex("#3f7444"), hex("#56884a")];
const CLOTH = { hi: hex("#e8e2cc"), mid: hex("#c9c6b2"), sh: hex("#9c9c8c") };

/** 현수막 그림 (난간 아래로 늘어진 천) */
function banner(): HTMLCanvasElement {
  const txt = hangul("2026 하반기 전원 워크숍", hex("#a8262c"), 12, true);
  const w = txt.width + 18;
  const h = txt.height + 8;
  const [cv, x] = cvs(w, h + 6);
  for (let i = 0; i < w; i++) {
    const sag = Math.round(Math.sin((i / (w - 1)) * Math.PI) * 3);
    rect(x, i, sag, 1, h, CLOTH.mid);
    rect(x, i, sag, 1, 2, hex("#b8343a"));
    rect(x, i, sag + h - 2, 1, 2, hex("#b8343a"));
    if (i % 9 === 4) rect(x, i, sag + 2, 1, h - 4, CLOTH.sh);
  }
  // 찢어진 오른쪽 아래 귀퉁이 · 얼룩
  x.clearRect(w - 7, h - 3, 7, 6);
  x.clearRect(w - 4, h - 7, 4, 4);
  x.drawImage(txt, 9, 4 + 1);
  rect(x, 14, h - 3, 6, 1, hex("#8a8a70"));
  rect(x, w - 30, 6, 4, 2, hex("#7c8a70"));
  // 묶은 끈
  rect(x, 0, 0, 2, 2, hex("#5a4a30"));
  rect(x, w - 2, 0, 2, 2, hex("#5a4a30"));
  return cv;
}

/** 잠수종 (32×38 — 둥근 놋쇠 지붕 · 가운데 둥근 창 · 아래 테) */
function bellImg(): HTMLCanvasElement {
  const [cv, x] = cvs(34, 40);
  const cx = 17;
  rect(x, cx - 2, 0, 4, 4, BRASS.sh);
  rect(x, cx - 1, 0, 2, 1, BRASS.hi);
  disc(x, cx, 15, 13, hex("#3a2208"));
  rect(x, cx - 13, 15, 27, 17, hex("#3a2208"));
  disc(x, cx, 15, 12, BRASS.mid);
  rect(x, cx - 12, 15, 25, 16, BRASS.mid);
  // 오른쪽 그늘 · 왼쪽 빛
  for (let y = 4; y < 31; y++) {
    rect(x, cx + 6 + Math.max(0, Math.round((15 - y) * 0.2)), y, 5, 1, BRASS.sh);
    if (y > 6) rect(x, cx - 9, y, 2, 1, BRASS.hi);
  }
  // 띠 · 리벳
  rect(x, cx - 12, 11, 25, 1, BRASS.sh);
  for (let k = -10; k <= 10; k += 4) rect(x, cx + k, 9, 1, 1, BRASS.hi);
  // 둥근 창 (따뜻한 불빛)
  disc(x, cx, 20, 6.5, hex("#3a2208"));
  disc(x, cx, 20, 5.5, BRASS.sh);
  disc(x, cx, 20, 4.4, hex("#ffcf70"));
  disc(x, cx + 1, 21, 2.6, hex("#ffe8a8"));
  rect(x, cx - 2, 17, 2, 1, hex("#fffbe8"));
  rect(x, cx - 4, 20, 9, 1, hex("#a06a20"));
  rect(x, cx, 16, 1, 9, hex("#a06a20"));
  // 아래 테 + 다리
  rect(x, cx - 15, 31, 31, 4, hex("#3a2208"));
  rect(x, cx - 14, 31, 29, 2, BRASS.mid);
  rect(x, cx - 14, 31, 29, 1, BRASS.hi);
  rect(x, cx - 12, 35, 3, 3, BRASS.sh);
  rect(x, cx + 10, 35, 3, 3, BRASS.sh);
  // 탐조등 (오른쪽 아래)
  rect(x, cx + 9, 26, 6, 5, hex("#2a2a30"));
  rect(x, cx + 14, 27, 2, 3, hex("#fff2c8"));
  return cv;
}

/** 기울기 전 배 (340×156). 철문 자리를 돌려준다 */
function hullImg(): { img: HTMLCanvasElement; door: { x: number; y: number } } {
  const SW = 340;
  const SH = 156;
  const [cv, x] = cvs(SW, SH);
  const r = rng(51);
  const deckY = 62;
  const keelY = (xx: number) => 128 + Math.round(Math.sin((xx / SW) * Math.PI) * 14);
  const bowX = (y: number) => 336 - Math.round((y - 50) * 0.95);
  // 뒤 굴뚝 · 돛대
  rect(x, 214, 6, 2, 30, IRON.sh);
  line(x, 215, 6, 262, 44, IRON.dk);
  line(x, 215, 6, 170, 26, IRON.dk);
  rect(x, 148, 4, 24, 24, hex("#2c3e60"));
  rect(x, 148, 4, 3, 24, hex("#1c2a44"));
  rect(x, 148, 12, 24, 5, hex("#c9a640"));
  disc(x, 160, 14.5, 3.4, hex("#e8d088"));
  disc(x, 160, 14.5, 2, hex("#2c3e60"));
  rect(x, 146, 2, 28, 2, IRON.dk);
  // 윗층 선실
  rect(x, 62, 26, 196, 36, HULL.mid);
  rect(x, 62, 26, 196, 2, HULL.hi);
  rect(x, 62, 26, 3, 36, HULL.sh);
  rect(x, 255, 26, 3, 36, HULL.sh);
  rect(x, 58, 24, 204, 2, HULL.line);
  for (let i = 0; i < 13; i++) {
    const wx = 70 + i * 14;
    rect(x, wx, 32, 9, 7, hex("#102030"));
    rect(x, wx, 32, 9, 1, HULL.dk);
    if (i % 3 === 1) rect(x, wx + 1, 33, 2, 2, hex("#3d6a80"));
    rect(x, wx, 44, 9, 7, hex("#0c1826"));
    if (i % 4 === 2) rect(x, wx + 6, 45, 2, 1, hex("#4a7a90"));
  }
  // 선실 위 난간
  for (let xx = 60; xx < 260; xx += 6) rect(x, xx, 18, 1, 6, HULL.sh);
  rect(x, 58, 18, 204, 1, HULL.mid);
  // 선체 (흰 윗부분)
  for (let y = 50; y < SH; y++) {
    const x0 = 12 + Math.round((y - 50) * 0.18);
    const x1 = bowX(y);
    for (let xx = x0; xx <= x1; xx++) {
      if (y < deckY && xx < 290) continue;
      if (y > keelY(xx)) continue;
      const red = y >= 104 + Math.round((xx / SW) * -6);
      const band = !red && y >= 100 + Math.round((xx / SW) * -6);
      let c: RGB = red ? RED.mid : band ? hex("#1e3a5c") : HULL.mid;
      if (!red && !band && y < deckY + 3) c = HULL.hi;
      if (xx - x0 < 3 || x1 - xx < 2) c = red ? RED.dk : HULL.sh;
      if (red && y > keelY(xx) - 4) c = RED.sh;
      x.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      x.fillRect(xx, y, 1, 1);
    }
  }
  // 이음매 · 리벳
  for (let xx = 30; xx < 320; xx += 24) {
    for (let y = deckY + 2; y < keelY(xx) - 2; y++) if (xx < bowX(y) - 3) rect(x, xx, y, 1, 1, y > 104 ? RED.sh : HULL.sh);
    for (let y = deckY + 4; y < keelY(xx) - 4; y += 4) if (xx + 2 < bowX(y) - 3) rect(x, xx + 2, y, 1, 1, y > 104 ? RUST.a : HULL.hi);
  }
  // 둥근 창 + 녹 줄
  for (let i = 0; i < 20; i++) {
    const px = 28 + i * 14;
    const py = 84;
    if (px > bowX(py) - 8) break;
    if (Math.abs(px - 196) < 14) continue;
    disc(x, px, py, 3, BRASS.sh);
    disc(x, px, py, 2, hex("#0c1a28"));
    rect(x, px - 1, py - 1, 1, 1, hex("#5c8aa0"));
    if (r() < 0.6) {
      const len = 6 + Math.floor(r() * 12);
      for (let k = 0; k < len; k++) rect(x, px + (k > len / 2 ? 1 : 0), py + 4 + k, 1, 1, k < len * 0.4 ? RUST.b : RUST.a);
    }
  }
  // 갑판 난간 + 구명 튜브
  for (let xx = 14; xx < 300; xx += 5) rect(x, xx, deckY - 8, 1, 8, HULL.sh);
  rect(x, 12, deckY - 9, 290, 1, HULL.hi);
  rect(x, 12, deckY - 5, 290, 1, HULL.dk);
  for (const lx of [42, 280]) {
    disc(x, lx, deckY - 3, 5, hex("#e0662a"));
    disc(x, lx, deckY - 3, 2.4, HULL.dk);
    rect(x, lx - 5, deckY - 4, 2, 2, hex("#ece6d8"));
    rect(x, lx + 4, deckY - 4, 2, 2, hex("#ece6d8"));
    rect(x, lx - 1, deckY - 8, 2, 2, hex("#ece6d8"));
  }
  // 배 이름
  const nm = hangul("단합호", hex("#22385a"), 12, true);
  x.drawImage(nm, 262, 70);
  // 철문 (작게 — 다음 장면에서 크게 본다)
  const door = { x: 196, y: 86 };
  rect(x, door.x - 8, door.y - 14, 16, 26, IRON.dk);
  rect(x, door.x - 6, door.y - 12, 12, 22, IRON.mid);
  rect(x, door.x - 6, door.y - 12, 12, 2, IRON.hi);
  disc(x, door.x, door.y - 1, 2.5, RUST.a);
  rect(x, door.x - 6, door.y + 4, 12, 6, RUST.c);
  // 녹 · 따개비 · 해초
  for (let i = 0; i < 70; i++) {
    const bx = 20 + Math.floor(r() * 300);
    const by = 106 + Math.floor(r() * 30);
    if (by >= keelY(bx) - 1 || bx > bowX(by) - 2) continue;
    rect(x, bx, by, 1 + Math.floor(r() * 2), 1, r() < 0.5 ? hex("#b8a890") : RUST.a);
  }
  for (let i = 0; i < 18; i++) {
    const bx = 16 + Math.floor(r() * 280);
    const len = 5 + Math.floor(r() * 14);
    const c = WEED[Math.floor(r() * 3)];
    for (let k = 0; k < len; k++) rect(x, bx + Math.round(Math.sin(k * 0.6 + i) * 1.4), deckY - 4 + k, 1, 1, c);
  }
  // 옆구리 찢어진 구멍 (선미 쪽)
  for (let y = 0; y < 16; y++) {
    const half = Math.round(Math.sin((y / 15) * Math.PI) * 9 + r() * 2);
    rect(x, 74 - half, 98 + y, half * 2, 1, hex("#060c14"));
    rect(x, 74 - half - 1, 98 + y, 1, 1, RUST.b);
  }
  return { img: cv, door };
}

/** 철문 클로즈업 벽 (D×D, 가운데에 문틀·구멍) */
function wallImg(D: number, dw: number, dh: number, U: number): HTMLCanvasElement {
  const [cv, x] = cvs(D, D);
  const r = rng(77);
  const cx = D / 2;
  const cy = D / 2;
  const redY = Math.round(cy + dh * 0.5 + U * 0.16);
  vgrad(x, 0, 0, D, redY, [
    [0, hex("#5c7d88")],
    [0.5, HULL.mid],
    [1, hex("#6e8e98")],
  ]);
  vgrad(x, 0, redY, D, D - redY, [
    [0, RED.mid],
    [1, RED.dk],
  ]);
  rect(x, 0, redY - 4, D, 4, hex("#1e3a5c"));
  // 철판 이음매 · 리벳
  const plate = 28;
  for (let y = Math.round(cy - dh * 0.5 - U * 0.3); y < D; y += 22) {
    rect(x, 0, y, D, 1, y > redY ? RED.dk : HULL.dk);
    for (let xx = 2; xx < D; xx += 4) rect(x, xx, y + 2, 1, 1, y > redY ? RUST.a : HULL.hi);
  }
  for (let xx = (cx % plate) - plate; xx < D; xx += plate) {
    rect(x, xx, 0, 1, D, mix(HULL.dk, HULL.mid, 0.3));
    for (let y = 2; y < D; y += 4) rect(x, xx + 2, y, 1, 1, y > redY ? RUST.a : HULL.hi);
  }
  // 둥근 창 줄 (문 위)
  const py = Math.round(cy - dh * 0.5 - U * 0.2);
  for (let px = (cx % 46) - 46; px < D + 46; px += 46) {
    if (Math.abs(px - cx) < dw) continue;
    disc(x, px, py, 9, BRASS.sh);
    disc(x, px, py, 8, BRASS.mid);
    disc(x, px, py, 6, hex("#0a1622"));
    rect(x, px - 3, py - 3, 2, 2, hex("#5c8aa0"));
    rect(x, px + 2, py - 7, 1, 1, BRASS.hi);
    for (let k = 0; k < 18; k++) rect(x, px - 1 + (k > 9 ? 1 : 0), py + 9 + k, 2, 1, k < 7 ? RUST.b : RUST.a);
  }
  // 녹 줄기 · 얼룩
  for (let i = 0; i < 40; i++) {
    const sx = Math.floor(r() * D);
    const sy = Math.floor(r() * D);
    const len = 4 + Math.floor(r() * 26);
    for (let k = 0; k < len; k++) rect(x, sx, sy + k, 1, 1, k < len / 3 ? RUST.b : RUST.a);
  }
  for (let i = 0; i < 120; i++) rect(x, Math.floor(r() * D), redY + Math.floor(r() * (D - redY)), 2, 1, r() < 0.5 ? hex("#c4b498") : hex("#8a7a62"));
  // 해초 (문 아래·옆)
  for (let i = 0; i < 14; i++) {
    const bx = Math.floor(r() * D);
    const by = redY + 6 + Math.floor(r() * 40);
    const len = 10 + Math.floor(r() * 22);
    for (let k = 0; k < len; k++) rect(x, bx + Math.round(Math.sin(k * 0.35 + i) * 2), by - k, 2, 1, WEED[(i + (k > len * 0.6 ? 1 : 0)) % 3]);
  }
  // 문틀 (두꺼운 쇠 테 + 리벳) · 문 구멍(어둠)
  const fx = cx - dw / 2;
  const fy = cy - dh / 2;
  const rr = Math.round(dw * 0.28);
  const round = (ox: number, oy: number, w: number, h: number, rad: number, c: RGB) => {
    for (let y = 0; y < h; y++) {
      let ins = 0;
      if (y < rad) ins = rad - Math.round(Math.sqrt(rad * rad - (rad - y - 0.5) ** 2));
      else if (y > h - rad) ins = rad - Math.round(Math.sqrt(rad * rad - (y - (h - rad) + 0.5) ** 2));
      rect(x, ox + ins, oy + y, w - ins * 2, 1, c);
    }
  };
  round(fx - 6, fy - 6, dw + 12, dh + 12, rr + 5, IRON.dk);
  round(fx - 5, fy - 5, dw + 10, dh + 10, rr + 4, IRON.mid);
  round(fx - 4, fy - 5, dw + 8, 3, 0, IRON.hi);
  round(fx, fy, dw, dh, rr, hex("#03070c"));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    rect(x, cx + Math.cos(a) * (dw / 2 + 3), cy + Math.sin(a) * (dh / 2 + 3), 1, 1, IRON.hi);
  }
  // 「회식장 →」 표지
  const sign = hangul("회식장 →", hex("#f0e2b0"), 12, true);
  const sx = Math.round(cx + dw / 2 + 12);
  const sy = Math.round(cy - dh * 0.2);
  rect(x, sx - 3, sy - 2, sign.width + 4, sign.height + 2, hex("#1e4a3a"));
  rect(x, sx - 3, sy - 2, sign.width + 4, 1, hex("#3e7a5c"));
  x.drawImage(sign, sx - 1, sy - 1);
  rect(x, sx + 6, sy + sign.height - 1, sign.width - 10, 3, RUST.a);
  // 노랑 검정 띠 (문 아래 문턱)
  for (let i = 0; i < dw + 12; i++) rect(x, fx - 6 + i, cy + dh / 2 + 6, 1, 3, Math.floor((i + 0) / 4) % 2 ? hex("#c9a640") : hex("#1c1a1e"));
  return cv;
}

/** 철문 판 (dw×dh) */
function doorImg(dw: number, dh: number): HTMLCanvasElement {
  const [cv, x] = cvs(dw, dh);
  const r = rng(9);
  const rr = Math.round(dw * 0.28);
  for (let y = 0; y < dh; y++) {
    let ins = 0;
    if (y < rr) ins = rr - Math.round(Math.sqrt(rr * rr - (rr - y - 0.5) ** 2));
    else if (y > dh - rr) ins = rr - Math.round(Math.sqrt(rr * rr - (y - (dh - rr) + 0.5) ** 2));
    for (let xx = ins; xx < dw - ins; xx++) {
      const edge = xx - ins < 2 || dw - ins - xx <= 2 || y < 2 || y >= dh - 2;
      const k = (xx / dw) * 0.5 + (y / dh) * 0.3 + r() * 0.15;
      let c: RGB = edge ? IRON.hi : k > 0.62 ? IRON.sh : IRON.mid;
      if (y > dh * 0.7 && Math.sin(xx * 0.9 + y * 0.13) + Math.sin(xx * 0.31 - y * 0.4) > 1.1 - (y / dh - 0.7) * 3) c = (xx + y) % 3 ? RUST.a : RUST.c;
      x.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      x.fillRect(xx, y, 1, 1);
    }
  }
  // 덧댄 판 · 리벳
  rect(x, 4, Math.round(dh * 0.3), dw - 8, 1, IRON.dk);
  rect(x, 4, Math.round(dh * 0.7), dw - 8, 1, IRON.dk);
  for (let xx = 6; xx < dw - 5; xx += 5) {
    rect(x, xx, Math.round(dh * 0.3) + 2, 1, 1, IRON.hi);
    rect(x, xx, Math.round(dh * 0.7) + 2, 1, 1, IRON.hi);
  }
  for (let i = 0; i < 26; i++) {
    const sx = 3 + Math.floor(r() * (dw - 6));
    const sy = 4 + Math.floor(r() * dh * 0.5);
    const len = 3 + Math.floor(r() * 10);
    for (let k = 0; k < len; k++) rect(x, sx, sy + k, 1, 1, RUST.a);
  }
  // 바퀴 축
  disc(x, dw / 2, dh * 0.45, 3, IRON.dk);
  return cv;
}

/** 손잡이 바퀴 */
function wheelImg(R: number): HTMLCanvasElement {
  const s = R * 2 + 3;
  const [cv, x] = cvs(s, s);
  const c = s / 2;
  for (let y = 0; y < s; y++)
    for (let xx = 0; xx < s; xx++) {
      const d = Math.hypot(xx + 0.5 - c, y + 0.5 - c);
      if (d <= R + 0.5 && d > R - 2) rect(x, xx, y, 1, 1, y < c - 1 ? RUST.b : RUST.a);
      if (d <= R - 2 + 0.5 && d > R - 2.5) rect(x, xx, y, 1, 1, RUST.c);
    }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    line(x, c - Math.cos(a) * (R - 1), c - Math.sin(a) * (R - 1), c + Math.cos(a) * (R - 1), c + Math.sin(a) * (R - 1), RUST.a);
  }
  disc(x, c, c, 2.2, BRASS.mid);
  rect(x, c - 1, c - 1, 1, 1, BRASS.hi);
  // 손잡이 혹
  disc(x, c + R - 1, c, 1.6, RUST.b);
  return cv;
}

/** 배 안 복도 (D×D, 소실점이 가운데 조금 오른쪽) */
function corridorImg(D: number, U: number): { img: HTMLCanvasElement; vp: { x: number; y: number } } {
  const [cv, x] = cvs(D, D);
  const r = rng(23);
  const vp = { x: Math.round(D / 2 + U * 0.04), y: Math.round(D / 2 - U * 0.06) };
  const fw = Math.round(U * 0.16);
  const fh = Math.round(U * 0.13);
  const far = { l: vp.x - fw, r: vp.x + fw, t: vp.y - fh, b: vp.y + fh };
  // 깊이 z(0 앞 ~ 1 끝)에서 단면
  const at = (z: number) => {
    const k = 1 / (1 + z * 6);
    const kk = (k - 1 / 7) / (1 - 1 / 7);
    return { l: lerp(far.l, -D * 0.1, kk), r: lerp(far.r, D * 1.1, kk), t: lerp(far.t, -D * 0.1, kk), b: lerp(far.b, D * 1.15, kk) };
  };
  // 면 칠하기 (줄마다)
  const WALL: RGB = hex("#4c6a6a");
  const WALL2: RGB = hex("#3a5458");
  const CEIL: RGB = hex("#22303a");
  const CARPET: RGB = hex("#4a2c5a");
  const CARPET2: RGB = hex("#5e3a6e");
  const W0 = hex("#101c22");
  const F0 = hex("#2a2420");
  const F1 = hex("#0c0a0c");
  const C0 = hex("#0a1016");
  const K0 = hex("#0c0810");
  const img = x.createImageData(D, D);
  const px = img.data;
  for (let y = 0; y < D; y++)
    for (let xx = 0; xx < D; xx++) {
      const dx = xx + 0.5 - vp.x;
      const dy = y + 0.5 - vp.y;
      if (Math.abs(dx) <= fw && Math.abs(dy) <= fh) continue;
      const side = Math.abs(dx) / fw > Math.abs(dy) / fh;
      let c: RGB;
      if (side) {
        const z = fw / Math.abs(dx);
        const stripe = Math.floor(dy / Math.max(1, Math.abs(dx)) * 18) % 2;
        c = mix(stripe ? WALL : WALL2, W0, z * 0.8);
        if (dy / Math.abs(dx) > 0.58 * (fh / fw) * 1.0) c = mix(F0, F1, z);
      } else if (dy < 0) {
        const z = fh / Math.abs(dy);
        c = mix(CEIL, C0, z * 0.7);
      } else {
        const z = fh / Math.abs(dy);
        const u = dx / Math.abs(dy);
        const pat = (Math.floor(u * 6) + Math.floor(1 / z * 1.2)) % 2;
        c = mix(pat ? CARPET : CARPET2, K0, z * 0.75);
      }
      const o = (y * D + xx) * 4;
      px[o] = c[0];
      px[o + 1] = c[1];
      px[o + 2] = c[2];
      px[o + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  // 끝 벽 (막힌 철문 + 비상등 자리)
  rect(x, far.l, far.t, fw * 2, fh * 2, hex("#0c1418"));
  rect(x, vp.x - 5, vp.y - fh + 4, 10, fh * 2 - 4, hex("#1a1e22"));
  rect(x, vp.x - 4, vp.y - fh + 5, 8, 1, hex("#2c3236"));
  // 늑골 (단면 테)
  for (const z of [0.12, 0.3, 0.55, 0.9]) {
    const s = at(z);
    const c = mix(hex("#7a8e8a"), hex("#1a2428"), Math.min(1, z * 1.1));
    rect(x, s.l, s.t, s.r - s.l, 2, c);
    rect(x, s.l, s.t, 2, s.b - s.t, c);
    rect(x, s.r - 2, s.t, 2, s.b - s.t, c);
  }
  // 객실 문 (양쪽 벽, 번호판)
  const doors = [
    { z: 0.2, side: -1, n: "201" },
    { z: 0.2, side: 1, n: "202" },
    { z: 0.45, side: -1, n: "203" },
    { z: 0.45, side: 1, n: "204" },
    { z: 0.8, side: -1, n: "205" },
    { z: 0.8, side: 1, n: "206" },
  ];
  for (const d of doors) {
    const a = at(d.z);
    const b = at(d.z + 0.12);
    const xa = d.side < 0 ? a.l : a.r;
    const xb = d.side < 0 ? b.l : b.r;
    const ha = (a.b - a.t) * 0.62;
    const hb = (b.b - b.t) * 0.62;
    const c = mix(hex("#6a4a32"), hex("#140e0c"), Math.min(1, d.z * 1.1));
    const n = Math.max(1, Math.abs(Math.round(xb - xa)));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const xx = lerp(xa, xb, k);
      const top = lerp(a.b - ha, b.b - hb, k);
      const bot = lerp(a.b, b.b, k) - lerp((a.b - a.t) * 0.06, (b.b - b.t) * 0.06, k);
      rect(x, xx, top, 1, bot - top, i === 0 || i === n ? mix(c, hex("#000000"), 0.4) : c);
    }
    if (d.z < 0.5) {
      const sc = d.z < 0.3 ? 2 : 1;
      const mx = lerp(xa, xb, 0.5) - (d.side < 0 ? 0 : 0);
      const my = lerp(a.b - ha, b.b - hb, 0.5) + 6 * sc;
      rect(x, mx - 7 * sc, my - 1, 14 * sc, 7 * sc, hex("#c6a456"));
      pxText(x, d.n, mx - 6 * sc + 1, my, sc, hex("#2a1c10"));
    }
  }
  // 천장 관 · 늘어진 전선
  for (let i = 0; i < 3; i++) {
    const off = (i - 1) * 0.35;
    for (let z = 0; z < 1; z += 0.004) {
      const s = at(z);
      const px = lerp(s.l, s.r, 0.5 + off * 0.5);
      const py = s.t + (s.b - s.t) * 0.03 + i * 2 * (1 - z);
      const c = mix(i === 1 ? hex("#8a6a3a") : hex("#5e6a6e"), hex("#10161a"), Math.min(1, z * 1.2));
      rect(x, px, py, Math.max(1, 3 * (1 - z)), Math.max(1, 3 * (1 - z)), c);
    }
  }
  // 회식 가랜드 (삼각 깃발 줄)
  const flags = [hex("#c8484a"), hex("#e0b24a"), hex("#4aa07a"), hex("#4a7ac8"), hex("#c86ab0")];
  for (const z of [0.08, 0.38]) {
    const s = at(z);
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const fx2 = lerp(s.l + 6, s.r - 6, k);
      const fy2 = s.t + (s.b - s.t) * (0.1 + Math.sin(k * Math.PI) * 0.06);
      const sz = Math.max(2, Math.round(8 * (1 - z)));
      const c = mix(flags[i % 5], hex("#141018"), Math.min(0.85, z * 1.4 + 0.15));
      for (let k2 = 0; k2 < sz; k2++) rect(x, fx2 - (sz - k2) / 2, fy2 + k2, Math.max(1, sz - k2), 1, c);
      if (i < n) line(x, fx2, fy2, lerp(s.l + 6, s.r - 6, (i + 1) / n), s.t + (s.b - s.t) * (0.1 + Math.sin(((i + 1) / n) * Math.PI) * 0.06), mix(hex("#a09070"), hex("#141018"), z));
    }
  }
  // 벽 얼룩
  for (let i = 0; i < 60; i++) {
    const sx = Math.floor(r() * D);
    const sy = Math.floor(r() * D * 0.6);
    const len = 3 + Math.floor(r() * 14);
    for (let k = 0; k < len; k++) rect(x, sx, sy + k, 1, 1, "rgba(120,70,30,0.35)");
  }
  return { img: cv, vp };
}

export function shipScene(W: number, H: number): Scene {
  const U = Math.min(W, H);
  const D = Math.ceil(Math.hypot(W, H)) + 8;
  // ① 바닷속 · 배
  const [bg] = cvs(W, H * 2.4);
  vgrad(bg.getContext("2d")!, 0, 0, W, Math.ceil(H * 2.4), [
    [0, WATER[0]],
    [0.3, WATER[1]],
    [0.58, WATER[2]],
    [0.8, WATER[3]],
    [1, WATER[4]],
  ]);
  const rays = (() => {
    const [c, x] = cvs(W + 80, H * 1.6);
    const rr = rng(3);
    for (let i = 0; i < 7; i++) {
      const bx = rr() * (W + 80);
      const bw = 6 + rr() * 16;
      for (let y = 0; y < H * 1.6; y++) {
        const a = 0.16 * (1 - y / (H * 1.6)) * (0.5 + rr() * 0.02);
        const xx = bx + y * 0.35;
        x.fillStyle = `rgba(180,230,250,${a.toFixed(3)})`;
        if ((y + i) % 2 === 0 || a > 0.08) x.fillRect(Math.round(xx), y, Math.round(bw * (1 + y / (H * 3))), 1);
      }
    }
    return c;
  })();
  const hull = hullImg();
  const [ship, sx] = cvs(380, 260);
  sx.translate(190, 130);
  sx.rotate(TILT);
  sx.drawImage(hull.img, -170, -78);
  const doorLocal = (() => {
    const dx = hull.door.x - 170;
    const dy = hull.door.y - 78;
    return { x: 190 + dx * Math.cos(TILT) - dy * Math.sin(TILT), y: 130 + dx * Math.sin(TILT) + dy * Math.cos(TILT) };
  })();
  const ban = banner();
  // 현수막을 기운 배 위에 (난간 아래)
  sx.drawImage(ban, 160 - Math.round(ban.width / 2) - 170, 37 - 78);
  sx.setTransform(1, 0, 0, 1, 0, 0);
  // 앞 바닥 (모래·바위 실루엣)
  const [bed, bx] = cvs(W + 40, 70);
  {
    const r = rng(41);
    for (let xx = 0; xx < W + 40; xx++) {
      const h = 22 + Math.round(Math.sin(xx * 0.05) * 6 + Math.sin(xx * 0.13) * 3 + r() * 2);
      rect(bx, xx, 70 - h, 1, h, xx % 7 === 0 ? hex("#0e2030") : hex("#0b1a28"));
      rect(bx, xx, 70 - h, 1, 1, hex("#1c3448"));
    }
    for (let i = 0; i < 10; i++) {
      const kx = Math.floor(r() * (W + 40));
      const len = 18 + Math.floor(r() * 30);
      for (let k = 0; k < len; k++) rect(bx, kx + Math.round(Math.sin(k * 0.3 + i) * 2), 56 - k, 2, 1, hex("#123224"));
    }
  }
  const bell = bellImg();
  const beam = cone(260, 0.2, hex("#ffe6a8"), 0.42, 4);
  const bellGlow = glow(18, hex("#ffd890"), 0.5, 4);
  const fish = fishImg(hex("#2c5a74"), hex("#5a8aa0"), hex("#1e4258"), 7);
  // ② 철문 앞
  const dh = Math.round(Math.min(U * 0.6, H * 0.52));
  const dw = Math.round(dh * 0.6);
  const wall = wallImg(D, dw, dh, U);
  const door = doorImg(dw, dh);
  const wheel = wheelImg(Math.round(dw * 0.24));
  const doorLight = glow(U * 0.62, hex("#ffe2a0"), 0.28, 5, 1);
  const doorVig = darkMask(Math.ceil(W * 1.3), Math.ceil(H * 1.3), Math.max(W, H) * 0.62, hex("#031424"), 6, Math.min(1, H / W) * 0.9 + 0.1);
  // ③ 복도
  const cor = corridorImg(D, U);
  const mask = darkMask(Math.ceil(W * 1.25), Math.ceil(H * 1.25), Math.max(W * 0.5, U * 0.62), hex("#01040a"), 6, Math.max(H * 0.5, U * 0.55) / Math.max(W * 0.5, U * 0.62));
  const redLamp = glow(U * 0.3, hex("#ff4a3a"), 0.45, 4);
  const hat = (() => {
    const [c, x] = cvs(9, 11);
    for (let k = 0; k < 9; k++) rect(x, 4 - Math.floor(k / 2), k + 1, Math.floor(k / 2) * 2 + 1, 1, k % 3 === 0 ? hex("#e0b24a") : hex("#c84a6a"));
    rect(x, 4, 0, 1, 1, hex("#f0e0a0"));
    return c;
  })();
  const bottle = (() => {
    const [c, x] = cvs(5, 12);
    rect(x, 1, 3, 3, 9, hex("#2e8a52"));
    rect(x, 2, 0, 1, 3, hex("#2e8a52"));
    rect(x, 1, 6, 3, 3, hex("#e8f0e0"));
    rect(x, 2, 4, 1, 6, hex("#7ad0a0"));
    return c;
  })();
  const paperImg = (() => {
    const [c, x] = cvs(10, 7);
    rect(x, 0, 0, 10, 7, hex("#d8d4c0"));
    for (let k = 1; k < 6; k += 2) rect(x, 1, k, 7, 1, hex("#8a8a7a"));
    return c;
  })();

  return {
    dur: DUR,
    draw(x: C2, t: number): void {
      x.imageSmoothingEnabled = false;
      if (t < T1) {
        // ① 내려가기
        const s = eInOut(seg(t, 0, T1));
        const off = s * H * 1.15;
        x.drawImage(bg, 0, -Math.round(off * 0.9));
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = 1 - s * 0.85;
        x.drawImage(rays, Math.round(-40 + Math.sin(t * 0.7) * 6), Math.round(-off * 0.6));
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        snow(x, 7, Math.round(W * H * 0.0012), t, W, H, off * 0.8, hex("#9ac8d8"), 0.55);
        // 멀리 지나가는 물고기 떼
        for (let i = 0; i < 9; i++) {
          const fx = ((t * 34 + i * 23) % (W + 60)) - 30;
          const fy = H * 0.35 + Math.sin(i * 1.7) * 14 - off * 0.3 + (i % 3) * 5;
          x.globalAlpha = 0.55;
          stamp(x, fish, fx, fy);
          x.globalAlpha = 1;
        }
        // 배 (아래에서 떠오른다)
        // 좁은 화면(폰 세로)은 현수막이 다 보이게 배를 조금 오른쪽으로
        const ex = W < 300 ? Math.round(W / 2 + 36) : Math.round(W * 0.56);
        const eyEnd = Math.round(H * 0.6);
        const shipX = ex - doorLocal.x;
        const shipY = eyEnd - doorLocal.y + Math.round((1 - s) * H * 1.15);
        x.drawImage(ship, Math.round(shipX), shipY);
        x.drawImage(bed, -20, Math.round(shipY + doorLocal.y + 60));
        rect(x, 0, Math.round(shipY + doorLocal.y + 130), W, H, hex("#0b1a28"));
        // 잠수종 + 줄 + 탐조등
        const bxp = Math.round(Math.max(W * 0.24, W * 0.5 - U * 0.5));
        const byp = Math.round(H * 0.2 + s * H * 0.06 + Math.sin(t * 2.4) * 1.5);
        rect(x, bxp, 0, 1, byp - 18, hex("#7a8a96"));
        rect(x, bxp + 1, 0, 1, byp - 18, hex("#3a4652"));
        const tx = shipX + doorLocal.x;
        const ty = shipY + doorLocal.y;
        const ang = Math.atan2(ty - (byp + 10), tx - bxp);
        x.globalCompositeOperation = "lighter";
        const dist = Math.hypot(ty - byp, tx - bxp);
        const flick = 0.85 + Math.sin(t * 23) * 0.05;
        x.globalAlpha = flick * seg(t, 0.2, 0.55);
        stamp(x, beam, bxp, byp + 10, ang, Math.min(1.6, (dist + 40) / 260), 1, 0, 0.5);
        x.globalAlpha = 1;
        stamp(x, bellGlow, bxp, byp + 2);
        x.globalCompositeOperation = "source-over";
        stamp(x, bell, bxp, byp, Math.sin(t * 1.7) * 0.05);
        bubbleField(x, 11, 12, t, { x: bxp - 10, y: 0, w: 20, h: byp - 12 }, { speed: 40, rMax: 2 });
        // 배 위로 떠오르는 거품
        bubbleField(x, 12, 16, t, { x: 0, y: 0, w: W, h: H }, { speed: 22, rMax: 1 });
        // 장면 끝: 문 쪽으로 빨려 들어가듯 어두워짐
        fill(x, W, H, hex("#020810"), seg(t, T1 - 0.12, T1) * 0.9);
        fill(x, W, H, hex("#020810"), 1 - seg(t, 0, 0.25));
      } else if (t < T2) {
        // ② 철문
        const tt = t - T1;
        const [kx, ky] = shake(t, T1 + 0.95, 5);
        const push = eIn(seg(t, T2 - 0.16, T2));
        const z = 1 + push * 2.4;
        const ccx = W / 2;
        const ccy = H / 2;
        x.save();
        x.translate(ccx + kx, ccy + ky);
        x.rotate(TILT * 0.6);
        x.scale(z, z);
        x.drawImage(wall, -D / 2, -D / 2);
        // 열린 틈 안쪽 어둠은 벽 그림에 이미 있다 — 문 판
        const open = eInOut(seg(tt, 0.32, 0.9));
        const th = open * 1.5;
        const hx = -dw / 2;
        const top = -dh / 2;
        const cw = Math.cos(th);
        const pw = Math.max(1, Math.round(dw * cw));
        const grow = Math.sin(th) * 0.18;
        // 문짝 (경첩 왼쪽, 바깥으로 열리며 오른쪽 끝이 다가온다)
        for (let i = 0; i < pw; i++) {
          const k = i / Math.max(1, pw - 1);
          const sy2 = 1 + grow * k;
          const srcX = Math.min(dw - 1, Math.floor((i / pw) * dw));
          const hh = dh * sy2;
          x.drawImage(door, srcX, 0, 1, dh, hx + i, top - (hh - dh) / 2, 1, hh);
        }
        if (open > 0.02) {
          x.fillStyle = "rgba(0,0,0,0.35)";
          x.fillRect(hx, top, pw, dh);
        }
        // 바퀴 (돌고 나서 문과 같이 열린다)
        const spin = eInOut(seg(tt, 0, 0.36)) * Math.PI * 1.5;
        if (open < 0.35) stamp(x, wheel, hx + pw * 0.5, top + dh * 0.45 * (1 + grow * 0.5), spin, cw, 1 + grow * 0.5);
        // 잠금쇠 넷 (차례로 젖혀짐)
        const dogs = [
          [0.5, -0.04],
          [0.5, 1.04],
          [1.06, 0.3],
          [1.06, 0.7],
        ];
        for (let i = 0; i < 4; i++) {
          const k = seg(tt, 0.05 + i * 0.07, 0.12 + i * 0.07);
          const [u, v] = dogs[i];
          const px = hx + u * dw * (u > 1 ? 1 : cw) + (u > 1 ? 0 : 0);
          const py = top + v * dh;
          const len = 7;
          const a = (i < 2 ? 0 : Math.PI / 2) + k * (Math.PI / 2);
          if (u > 1 && open > 0.1) continue;
          line(x, px, py, px + Math.cos(a) * len, py + Math.sin(a) * len, RUST.c, 2);
          rect(x, px - 1, py - 1, 3, 3, IRON.hi);
        }
        x.restore();
        // 탐조등 빛
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = 0.9 + Math.sin(t * 19) * 0.06;
        stamp(x, doorLight, W / 2 + kx - 10, H / 2 + ky - 6);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        x.globalAlpha = 0.8;
        stamp(x, doorVig, W / 2 + kx, H / 2 + ky);
        x.globalAlpha = 1;
        // 녹 가루 (경첩에서) · 갇혀 있던 공기 거품 (열린 틈에서)
        const r = rng(5);
        for (let i = 0; i < 26; i++) {
          const born = 0.3 + r() * 0.5;
          const k = tt - born;
          if (k < 0) {
            r();
            r();
            continue;
          }
          const px = W / 2 - dw / 2 + (r() - 0.3) * 6 + Math.sin(k * 6 + i) * 2;
          const py = H / 2 - dh / 2 + r() * dh + k * 46;
          rect(x, px + kx, py + ky, 1, 1, i % 3 ? RUST.b : RUST.a);
        }
        if (open > 0.05) {
          const n = Math.round(open * 34);
          const r2 = rng(8);
          for (let i = 0; i < n; i++) {
            const k = (tt - 0.35 - r2() * 0.4) * (60 + r2() * 70);
            const bx2 = W / 2 - dw / 2 + r2() * dw * Math.max(0.2, 1 - Math.cos(th));
            if (k < 0) continue;
            bubble(x, bx2 + Math.sin(k * 0.2 + i) * 3 + kx, H / 2 - dh * 0.2 - k + ky, 1 + (i % 4));
          }
        }
        fill(x, W, H, hex("#020810"), 1 - seg(t, T1, T1 + 0.14));
        fill(x, W, H, hex("#000000"), push * 0.9);
      } else {
        // ③ 배 안 복도
        const tt = t - T2;
        const roll = Math.sin(tt * 1.6) * 0.022 + TILT * 0.45;
        const [kx, ky] = shake(t, T2, 3, 0.3);
        x.fillStyle = "#01040a";
        x.fillRect(0, 0, W, H);
        const drift = eOut(seg(tt, 0, DUR - T2)) * U * 0.06;
        x.save();
        x.translate(W / 2 + kx, H / 2 + ky + drift * 0.3);
        x.rotate(roll);
        const zz = 1 + drift / U;
        x.scale(zz, zz);
        x.drawImage(cor.img, -D / 2, -D / 2);
        const vx = cor.vp.x - D / 2;
        const vy = cor.vp.y - D / 2;
        // 끝 벽 비상등 (깜빡)
        const blink = (Math.sin(tt * 7) + 1) / 2;
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = 0.35 + blink * 0.65;
        stamp(x, redLamp, vx, vy - U * 0.1);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        rect(x, vx - 2, vy - U * 0.1 - 1, 4, 3, blink > 0.5 ? hex("#ff6a50") : hex("#7a2a24"));
        // 천장에서 새는 물줄기 (2.55초부터 굵어진다)
        const jetK = eOut(seg(t, 2.55, 2.95));
        const jets = [
          { x: -U * 0.36, y: -H * 0.62, a: 0.32, w: 3 },
          { x: U * 0.3, y: -H * 0.6, a: -0.18, w: 2 },
          { x: U * 0.02, y: -U * 0.24, a: 0.12, w: 1 },
        ];
        for (let j = 0; j < jets.length; j++) {
          const J = jets[j];
          const len = (U * 0.95 + j * 8) * jetK;
          // 금 간 자리 (물이 뿜어 나오는 곳)
          rect(x, J.x - 3, J.y - 1, 7, 2, hex("#0a0e12"));
          for (let k = 0; k < len; k += 1) {
            const fall = k / len;
            const px = J.x + Math.sin(J.a) * k + Math.sin(k * 0.07 - t * 8 + j * 2) * fall * 2.2;
            const py = J.y + k;
            const wdt = J.w + Math.floor(fall * 2.5);
            const streak = (((k - t * 140 + j * 13) % 11) + 11) % 11 < 5;
            x.fillStyle = "rgba(110,175,205,0.38)";
            x.fillRect(Math.round(px - wdt / 2 - 1), Math.round(py), wdt + 2, 1);
            x.fillStyle = streak ? "rgba(225,248,255,0.95)" : "rgba(150,210,235,0.8)";
            x.fillRect(Math.round(px - Math.floor(J.w / 2)), Math.round(py), Math.max(1, J.w - (streak ? 0 : 1)), 1);
          }
          // 튀는 물방울
          if (jetK > 0.9) {
            const r = rng(30 + j);
            for (let i = 0; i < 10; i++) {
              const ph = (t * 3 + r()) % 1;
              const ang = -Math.PI / 2 + (r() - 0.5) * 2.2;
              const sp = 10 + r() * 14;
              const bxp = J.x + Math.sin(J.a) * len + Math.cos(ang) * sp * ph;
              const byp = J.y + len + 6 + Math.sin(ang) * sp * ph + ph * ph * 22;
              rect(x, bxp, byp, 1, 1, "rgba(200,240,255,0.85)");
            }
          }
        }
        x.restore();
        // 바닥에 출렁이는 물 (기운 수면)
        const lvl = H * 0.8 - eOut(seg(t, 2.55, DUR)) * H * 0.05;
        for (let xx = 0; xx < W; xx += 1) {
          const y0 = Math.round(lvl + (xx - W / 2) * Math.tan(-roll) + Math.sin(xx * 0.06 + t * 3.2) * 2.2 + Math.sin(xx * 0.15 - t * 4.4) * 1);
          x.fillStyle = "rgba(24,80,110,0.5)";
          x.fillRect(xx, y0, 1, H);
          x.fillStyle = "rgba(60,140,170,0.35)";
          x.fillRect(xx, y0 + 1, 1, 3);
          if (Math.sin(xx * 0.4 + t * 6) > 0.2) rect(x, xx, y0, 1, 1, "rgba(180,230,250,0.7)");
        }
        // 떠다니는 것들 (고깔모자 · 소주병 · 일정표)
        const fl = (img: HTMLCanvasElement, fx: number, ph: number) => {
          const y0 = lvl + (fx - W / 2) * Math.tan(-roll) + Math.sin(fx * 0.06 + t * 3.2) * 2.2;
          stamp(x, img, fx + Math.sin(t * 0.9 + ph) * 3, y0 - 2, Math.sin(t * 2 + ph) * 0.3);
        };
        fl(hat, W * 0.3, 0);
        fl(bottle, W * 0.62, 2);
        fl(paperImg, W * 0.78, 4);
        // 똑 (물방울 셋 — 소리 2.95/3.45/3.90에 맞춰 떨어져 물에 동그라미)
        for (const [at, fx] of [
          [2.95, 0.44],
          [3.45, 0.7],
          [3.9, 0.22],
        ] as const) {
          const k = seg(t, at - 0.3, at);
          const px = W * fx;
          const y0 = lvl + (px - W / 2) * Math.tan(-roll);
          if (t < at) {
            if (k > 0) rect(x, px, lerp(H * 0.12, y0, eIn(k)), 1, 2, hex("#c8f0ff"));
          } else {
            const rk = seg(t, at, at + 0.5);
            const rw = Math.round(2 + rk * 10);
            x.globalAlpha = 1 - rk;
            rect(x, px - rw, y0, rw * 2 + 1, 1, hex("#d8f6ff"));
            rect(x, px - rw - 1, y0 + 1, 2, 1, hex("#8ac8e0"));
            rect(x, px + rw, y0 + 1, 2, 1, hex("#8ac8e0"));
            x.globalAlpha = 1;
          }
        }
        bubbleField(x, 19, 14, t, { x: 0, y: 0, w: W, h: H }, { speed: 14, rMax: 1 });
        // 손전등 빛 밖은 어둠
        const mx = Math.sin(tt * 1.3) * U * 0.04;
        const my = Math.cos(tt * 1.1) * U * 0.03;
        x.drawImage(mask, Math.round(W / 2 - mask.width / 2 + mx), Math.round(H / 2 - mask.height / 2 + my - U * 0.04));
        fill(x, W, H, hex("#000000"), 1 - eOut(seg(t, T2, T2 + 0.45)));
        fill(x, W, H, hex("#000000"), seg(t, DUR - 0.18, DUR));
      }
    },
  };
}
