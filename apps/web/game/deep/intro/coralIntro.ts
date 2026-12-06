import { diverImg } from "./diver";
import { bubble, bubbleField, cvs, eIn, eInOut, eOut, fill, fishImg, glow, hangul, hex, lerp, line, mix, rect, rng, seg, shake, snow, stamp, vgrad, type C2, type RGB, type Scene } from "./kit";

// 12/6 산호 미로 입장 연출 (3.3초 — 소리 coral:enter를 0.1초에 튼다: 해류 쏴아 0.1~1.8(왼→오) · 산호 딸랑 1.55/1.63/1.71/1.79 · 거품 1.4~2.2).
//  ① 0~1.5  해류에 휩쓸려 빙글 도는 산호 터널을 빠르게 지나간다 (빛나는 산호가 둘레로 스치고, 물고기 떼가 왼→오로 휙)
//  ② 1.5~3.3 터널 끝에서 툭 뱉어져 미로 입구 앞 모래에 떨어진다 → 입구의 산호 등 넷이 딸랑 소리에 맞춰 차례로 켜진다

export const CORAL_SOUND_AT = 0.1;
const T1 = 1.5;
const DUR = 3.3;

const PAL = {
  pink: [hex("#ff8ab0"), hex("#d84c84"), hex("#8a2456")] as const,
  orange: [hex("#ffc078"), hex("#e07a3a"), hex("#8e3e1e")] as const,
  purple: [hex("#c69cff"), hex("#8a5ad8"), hex("#4a2a86")] as const,
  cyan: [hex("#a8fff0"), hex("#3cc8c0"), hex("#1a6a78")] as const,
  yellow: [hex("#fff0a0"), hex("#e8c040"), hex("#8a6a1e")] as const,
};
type Pal = readonly [RGB, RGB, RGB];

/** 가지 산호 (사슴뿔) — 아래 가운데가 뿌리 */
function branchCoral(seed: number, h: number, p: Pal): HTMLCanvasElement {
  const w = Math.round(h * 1.1);
  const [cv, x] = cvs(w, h);
  const r = rng(seed);
  const grow = (x0: number, y0: number, ang: number, len: number, depth: number) => {
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    line(x, x0, y0, x1, y1, depth < 2 ? p[2] : p[1], depth < 1 ? 2 : 1);
    if (depth >= 3 || len < 3) {
      rect(x, x1, y1, 1, 1, p[0]);
      return;
    }
    const n = 2;
    for (let i = 0; i < n; i++) grow(x1, y1, ang + (i ? 0.45 : -0.45) + (r() - 0.5) * 0.4, len * (0.62 + r() * 0.12), depth + 1);
  };
  grow(w / 2, h - 1, -Math.PI / 2, h * 0.36, 0);
  return cv;
}

/** 부채 산호 (그물 부채) */
function fanCoral(seed: number, h: number, p: Pal): HTMLCanvasElement {
  const w = Math.round(h * 1.2);
  const [cv, x] = cvs(w, h);
  const r = rng(seed);
  const bx = w / 2;
  const by = h - 1;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.17;
    const len = h * (0.75 + r() * 0.2);
    line(x, bx, by, bx + Math.cos(a) * len, by + Math.sin(a) * len, p[1]);
  }
  for (let k = 1; k < 6; k++) {
    const rr = h * 0.16 * k;
    for (let a = -Math.PI / 2 - 0.75; a < -Math.PI / 2 + 0.75; a += 0.06) rect(x, bx + Math.cos(a) * rr, by + Math.sin(a) * rr, 1, 1, k % 2 ? p[1] : p[2]);
  }
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.4;
    const rr = h * (0.3 + r() * 0.6);
    rect(x, bx + Math.cos(a) * rr, by + Math.sin(a) * rr, 1, 1, p[0]);
  }
  line(x, bx, by, bx, by - h * 0.2, p[2], 2);
  return cv;
}

/** 뇌 산호 (둥근 혹 + 꼬불 홈) */
function brainCoral(seed: number, s: number, p: Pal): HTMLCanvasElement {
  const h = Math.round(s * 0.7);
  const [cv, x] = cvs(s, h + 1);
  const r = rng(seed);
  const cx = s / 2;
  for (let y = 0; y <= h; y++)
    for (let xx = 0; xx < s; xx++) {
      const dx = (xx + 0.5 - cx) / (s / 2);
      const dy = (h - y) / h;
      if (dx * dx + dy * dy > 1) continue;
      const groove = Math.sin(xx * 0.9 + Math.sin(y * 0.7 + seed) * 2.5) > 0.55;
      const lit = dx < 0.1 && dy > 0.45;
      rect(x, xx, y, 1, 1, groove ? p[2] : lit ? p[0] : p[1]);
    }
  for (let i = 0; i < 4; i++) rect(x, cx - s * 0.25 + r() * s * 0.2, h * 0.2 + r() * 3, 1, 1, p[0]);
  return cv;
}

/** 관 산호 (끝이 빛나는 대롱 무리) */
function tubeCoral(seed: number, h: number, p: Pal): HTMLCanvasElement {
  const w = Math.round(h * 0.9);
  const [cv, x] = cvs(w, h);
  const r = rng(seed);
  for (let i = 0; i < 6; i++) {
    const tx = 2 + Math.floor(r() * (w - 5));
    const th = Math.round(h * (0.45 + r() * 0.55));
    rect(x, tx, h - th, 3, th, p[1]);
    rect(x, tx, h - th, 1, th, p[2]);
    rect(x, tx, h - th, 3, 1, p[0]);
    rect(x, tx + 1, h - th, 1, 1, hex("#ffffff"));
  }
  return cv;
}

/** 말미잘 (흔들리는 촉수 — 매 프레임 그린다) */
function anemone(x: C2, bx: number, by: number, s: number, p: Pal, t: number, lit: number): void {
  rect(x, bx - s * 0.45, by - s * 0.3, s * 0.9, s * 0.3, p[2]);
  rect(x, bx - s * 0.4, by - s * 0.32, s * 0.8, 1, p[1]);
  const n = Math.round(s * 0.9);
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1) - 0.5;
    const len = s * (0.55 + Math.cos(k * 3) * 0.25);
    for (let j = 0; j < len; j++) {
      const sw = Math.sin(t * 3 + i * 0.7 + j * 0.25) * (j / len) * 2.2;
      const c = j > len - 2 ? (lit > 0.5 ? hex("#ffffff") : p[0]) : j > len * 0.5 ? p[0] : p[1];
      rect(x, bx + k * s * 0.8 + k * j * 0.9 + sw, by - s * 0.3 - j, 1, 1, c);
    }
  }
}

/** 미로 입구 (산호 아치 + 안쪽 길) */
function gateImg(U: number): { img: HTMLCanvasElement; lamps: { x: number; y: number }[]; sign: { x: number; y: number } } {
  const GW = Math.round(U * 1.05);
  const GH = Math.round(U * 0.78);
  const [cv, x] = cvs(GW, GH);
  const r = rng(61);
  const cx = GW / 2;
  const pw = Math.round(GW * 0.2);
  const openW = GW - pw * 2;
  const archTop = Math.round(GH * 0.2);
  // 안쪽 길 (원근 — 산호 벽 사이로 빛나는 길)
  const inX0 = pw;
  const inY0 = archTop + Math.round(openW * 0.22);
  vgrad(x, inX0, inY0, openW, GH - inY0, [
    [0, hex("#0c2a44")],
    [0.6, hex("#123c58")],
    [1, hex("#1e5a6a")],
  ]);
  const vx = cx;
  const vy = inY0 + (GH - inY0) * 0.35;
  for (let y = Math.round(vy); y < GH; y++) {
    const k = (y - vy) / (GH - vy);
    const half = Math.round(4 + k * openW * 0.32);
    rect(x, vx - half, y, half * 2, 1, mix(hex("#2a6a78"), hex("#e8dcb0"), k * 0.8));
    if (y % 4 === 0) rect(x, vx - Math.round(half * 0.2), y, Math.max(1, Math.round(half * 0.4)), 1, hex("#fff2c0"));
  }
  for (let side = -1; side <= 1; side += 2)
    for (let k = 0; k < 4; k++) {
      const z = k / 4;
      const wx = vx + side * (8 + (1 - z) * openW * 0.3);
      const wy = vy + (1 - z) * (GH - vy) * 0.85;
      const wh = 10 + (1 - z) * 30;
      rect(x, wx - (side < 0 ? 6 : 0), wy - wh, 6 + (1 - z) * 6, wh, mix(hex("#7a3a6a"), hex("#16263a"), z));
      rect(x, wx - (side < 0 ? 6 : 0), wy - wh, 6 + (1 - z) * 6, 1, mix(hex("#ff8ab0"), hex("#2a4a5a"), z));
    }
  // 기둥 (바위 + 뇌 산호 쌓기)
  const rock = (x0: number, y0: number, w: number, h: number) => {
    for (let y = 0; y < h; y++) {
      const ins = Math.round(Math.abs(Math.sin(y * 0.18 + x0)) * 2);
      rect(x, x0 + ins, y0 + y, w - ins * 2, 1, y % 7 === 0 ? hex("#3a3a5a") : hex("#4a4a6e"));
      rect(x, x0 + ins, y0 + y, 2, 1, hex("#6a6a90"));
      rect(x, x0 + w - ins - 2, y0 + y, 2, 1, hex("#2a2a44"));
    }
  };
  rock(0, archTop, pw, GH - archTop);
  rock(GW - pw, archTop, pw, GH - archTop);
  // 아치 머리
  for (let y = 0; y < archTop + openW * 0.25; y++)
    for (let xx = 0; xx < GW; xx++) {
      const dx = (xx - cx) / (GW / 2);
      const outer = 1 - dx * dx * 0.55;
      const inner = (xx - cx) / (openW / 2);
      const yTop = archTop * (1 - outer) * 2.2 + 2;
      const yIn = archTop + openW * 0.25 - Math.sqrt(Math.max(0, 1 - inner * inner)) * openW * 0.25;
      if (y < yTop) continue;
      if (Math.abs(inner) < 1 && y > yIn) continue;
      const c = y - yTop < 2 ? hex("#7a7aa8") : (xx + y) % 9 === 0 ? hex("#3a3a5a") : hex("#50507a");
      rect(x, xx, y, 1, 1, c);
    }
  // 산호 붙이기
  const pals = [PAL.pink, PAL.orange, PAL.purple, PAL.cyan, PAL.yellow];
  const put = (img: HTMLCanvasElement, px: number, py: number) => x.drawImage(img, Math.round(px - img.width / 2), Math.round(py - img.height));
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    const ax = lerp(6, GW - 6, k);
    const dx = (ax - cx) / (GW / 2);
    const ay = archTop * dx * dx * 0.55 * 2.2 + 4;
    const kind = i % 4;
    const p = pals[i % 5];
    const sz = 12 + Math.round(r() * 10);
    put(kind === 0 ? branchCoral(i, sz + 6, p) : kind === 1 ? fanCoral(i, sz, p) : kind === 2 ? brainCoral(i, sz + 4, p) : tubeCoral(i, sz, p), ax, ay + 3);
  }
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? GW - pw / 2 : pw / 2;
    const yy = archTop + 20 + Math.floor(i / 2) * ((GH - archTop - 20) / 4);
    put(brainCoral(20 + i, 10 + Math.round(r() * 8), pals[(i + 2) % 5]), side + (r() - 0.5) * pw * 0.6, yy);
  }
  // 표지판 자리 (아치 가운데)
  const sign = { x: Math.round(cx), y: Math.round(archTop * 0.55 + 6) };
  // 산호 등 넷 (기둥에 둘씩)
  const lamps = [
    { x: Math.round(pw * 0.5), y: Math.round(GH * 0.42) },
    { x: Math.round(GW - pw * 0.5), y: Math.round(GH * 0.42) },
    { x: Math.round(pw * 0.55), y: Math.round(GH * 0.72) },
    { x: Math.round(GW - pw * 0.55), y: Math.round(GH * 0.72) },
  ];
  return { img: cv, lamps, sign };
}

export function coralScene(W: number, H: number): Scene {
  const U = Math.min(W, H);
  const cx = W / 2;
  const cy = H / 2;
  const Rmax = Math.hypot(W, H) / 2 + 20;
  // ① 터널
  const [tbg, tx] = cvs(W, H);
  tx.fillStyle = "#1a1230";
  tx.fillRect(0, 0, W, H);
  tx.globalCompositeOperation = "lighter";
  tx.drawImage(glow(Rmax * 0.9, hex("#1a4a7a"), 0.9, 6), cx - Rmax * 0.9, cy - Rmax * 0.9);
  tx.drawImage(glow(U * 0.35, hex("#4adcd8"), 0.55, 5), cx - U * 0.35, cy - U * 0.35);
  tx.drawImage(glow(U * 0.12, hex("#e8fff8"), 0.9, 4), cx - U * 0.12, cy - U * 0.12);
  const pals = [PAL.pink, PAL.orange, PAL.purple, PAL.cyan, PAL.yellow];
  const pieces: HTMLCanvasElement[] = [];
  for (let i = 0; i < 15; i++) {
    const p = pals[i % 5];
    const k = i % 4;
    pieces.push(k === 0 ? branchCoral(i * 7, 22, p) : k === 1 ? fanCoral(i * 7, 20, p) : k === 2 ? brainCoral(i * 7, 22, p) : tubeCoral(i * 7, 18, p));
  }
  const tipGlow = glow(5, hex("#9ffff0"), 0.8, 3);
  const exitGlow = glow(U * 0.9, hex("#d8fff8"), 1, 6);
  // 고리 3가지 × 밝기 3단 (산호가 안쪽으로 자란 바위 고리 — 한 번 구워 돌려·키워 찍는다)
  const R0 = Math.max(8, Math.round(U * 0.42));
  const rings = [0, 1, 2].map((v) => {
    const S = R0 * 6;
    const [c, x] = cvs(S, S);
    const m = S / 2;
    const r = rng(300 + v);
    // 바위 띠 (안쪽 R0 ~ 바깥 3R0)
    const img = x.createImageData(S, S);
    const d = img.data;
    for (let y = 0; y < S; y++)
      for (let xx = 0; xx < S; xx++) {
        const dx = xx + 0.5 - m;
        const dy = y + 0.5 - m;
        const rr = Math.hypot(dx, dy);
        const a = Math.atan2(dy, dx);
        const edge = R0 + Math.sin(a * 9 + v) * 3 + Math.sin(a * 23 + v * 2) * 1.5;
        if (rr < edge || rr > R0 * 3) continue;
        const k = (rr - edge) / (R0 * 2);
        const tex = Math.sin(a * 40 + rr * 0.3 + v) + Math.sin(a * 17 - rr * 0.21);
        let c0: RGB = tex > 0.8 ? hex("#4a3070") : tex < -0.9 ? hex("#24183e") : hex("#36265a");
        if (rr - edge < 2) c0 = hex("#9a6ac0");
        else if (rr - edge < 5) c0 = mix(c0, hex("#6a4a98"), 0.6);
        c0 = mix(c0, hex("#120c22"), Math.min(0.7, k * 0.9));
        const o = (y * S + xx) * 4;
        d[o] = c0[0];
        d[o + 1] = c0[1];
        d[o + 2] = c0[2];
        d[o + 3] = 255;
      }
    x.putImageData(img, 0, 0);
    // 산호 (안쪽 가장자리에서 가운데를 향해 자란다)
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.15;
      const piece = pieces[Math.floor(r() * pieces.length)];
      const sc = 0.9 + r() * 0.7;
      const rr = R0 + 4;
      x.save();
      x.translate(Math.round(m + Math.cos(a) * rr), Math.round(m + Math.sin(a) * rr));
      x.rotate(a + Math.PI / 2);
      x.scale(sc, sc);
      x.drawImage(piece, -piece.width / 2, -piece.height);
      x.restore();
    }
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2;
      const rr = R0 + 6 + r() * R0 * 0.5;
      const b = brainCoral(400 + i, 8 + Math.floor(r() * 8), pals[i % 5]);
      x.save();
      x.translate(Math.round(m + Math.cos(a) * rr), Math.round(m + Math.sin(a) * rr));
      x.rotate(a + Math.PI / 2);
      x.drawImage(b, -b.width / 2, -b.height);
      x.restore();
    }
    // 밝기 3단
    return [1, 0.55, 0.22].map((lv) => {
      if (lv === 1) return c;
      const [c2, x2] = cvs(S, S);
      x2.drawImage(c, 0, 0);
      x2.globalCompositeOperation = "source-atop";
      x2.fillStyle = `rgba(8,24,52,${(1 - lv).toFixed(2)})`;
      x2.fillRect(0, 0, S, S);
      return c2;
    });
  });
  const fishes = [fishImg(hex("#f0d040"), hex("#fff0a0"), hex("#c09020"), 8), fishImg(hex("#4a8ae8"), hex("#a0d0ff"), hex("#2a5ab0"), 7), fishImg(hex("#ff8a5a"), hex("#ffd0b0"), hex("#c05030"), 7)];
  // ② 미로 입구
  const [bg2, bx2] = cvs(W, H);
  vgrad(bx2, 0, 0, W, H, [
    [0, hex("#2a8ab0")],
    [0.45, hex("#1a5a88")],
    [1, hex("#0e3458")],
  ]);
  bx2.globalCompositeOperation = "lighter";
  {
    const rr = rng(5);
    for (let i = 0; i < 6; i++) {
      const bx = rr() * W;
      const bw = 5 + rr() * 12;
      for (let y = 0; y < H; y++) {
        bx2.fillStyle = `rgba(190,240,255,${(0.13 * (1 - y / H)).toFixed(3)})`;
        if ((y + i) % 2 === 0) bx2.fillRect(Math.round(bx + y * 0.3), y, Math.round(bw), 1);
      }
    }
  }
  bx2.globalCompositeOperation = "source-over";
  // 먼 산호 언덕 실루엣
  const groundY = Math.round(H * (H > W ? 0.7 : 0.8));
  {
    const rr = rng(9);
    for (let xx = 0; xx < W; xx++) {
      const hh = 26 + Math.sin(xx * 0.04) * 12 + Math.sin(xx * 0.11 + 1) * 6;
      rect(bx2, xx, groundY - hh, 1, hh, hex("#1a3a66"));
    }
    for (let i = 0; i < 16; i++) {
      const sx = rr() * W;
      const img = branchCoral(100 + i, 16 + Math.floor(rr() * 14), [hex("#3a5a8a"), hex("#2a4a7a"), hex("#22406e")]);
      bx2.drawImage(img, Math.round(sx), Math.round(groundY - 20 - img.height + rr() * 8));
    }
  }
  // 모래
  vgrad(bx2, 0, groundY, W, H - groundY, [
    [0, hex("#d8c890")],
    [0.4, hex("#b8a470")],
    [1, hex("#7a6a4a")],
  ]);
  for (let y = groundY + 3; y < H; y += 5) for (let xx = 0; xx < W; xx++) if (Math.sin(xx * 0.12 + y * 0.7) > 0.6) rect(bx2, xx, y + Math.round(Math.sin(xx * 0.05) * 1.5), 1, 1, hex("#e8dca8"));
  const gate = gateImg(U);
  const gx = Math.round(cx - gate.img.width / 2);
  const gy = groundY - gate.img.height + 4;
  bx2.drawImage(gate.img, gx, gy);
  // 앞쪽 산호 (양쪽 아래 구석, 어둡게)
  {
    const rr = rng(13);
    for (let i = 0; i < 6; i++) {
      const left = i % 2 === 0;
      const img = (i % 3 === 0 ? fanCoral : branchCoral)(200 + i, 30 + Math.floor(rr() * 20), i % 3 === 1 ? PAL.purple : PAL.pink);
      const px = left ? rr() * W * 0.18 - 6 : W - rr() * W * 0.18 - img.width + 6;
      bx2.globalAlpha = 0.95;
      bx2.drawImage(img, Math.round(px), Math.round(H - img.height + 4 - rr() * 6));
    }
    bx2.globalAlpha = 1;
    bx2.fillStyle = "rgba(6,18,40,0.35)";
  }
  const sign = hangul("산호 미로", hex("#fff2c8"), 12, true, hex("#3a1a2a"));
  const lampGlow = glow(U * 0.16, hex("#ffb0e0"), 0.6, 4);
  const lampGlowC = glow(U * 0.16, hex("#a0fff0"), 0.6, 4);
  const pathGlow = glow(U * 0.3, hex("#fff0b0"), 0.35, 5, 0.6);

  return {
    dur: DUR,
    draw(x: C2, t: number): void {
      x.imageSmoothingEnabled = false;
      if (t < T1) {
        // ① 빙글 도는 산호 터널
        const k = seg(t, 0, T1);
        const spin = eInOut(k) * Math.PI * 2.4 + Math.sin(t * 2) * 0.1;
        const travel = t * (2.2 + k * 4.5);
        x.drawImage(tbg, 0, 0);
        // 해류 줄기 (나선)
        x.globalCompositeOperation = "lighter";
        for (let i = 0; i < 26; i++) {
          const a0 = (i / 26) * Math.PI * 2 + spin * 1.3;
          const ph = (travel * 0.35 + i * 0.37) % 1;
          const r0 = lerp(U * 0.08, Rmax, ph * ph);
          const r1 = r0 * 1.22 + 4;
          const a1 = a0 + 0.22;
          x.strokeStyle = `rgba(160,240,255,${(0.16 + ph * 0.2).toFixed(3)})`;
          x.lineWidth = 1;
          x.beginPath();
          x.moveTo(Math.round(cx + Math.cos(a0) * r0), Math.round(cy + Math.sin(a0) * r0));
          x.lineTo(Math.round(cx + Math.cos(a1) * r1), Math.round(cy + Math.sin(a1) * r1));
          x.stroke();
        }
        x.globalCompositeOperation = "source-over";
        // 산호 고리 (먼 것부터 — 가까운 고리가 바깥을 덮는다)
        const N = 9;
        x.fillStyle = "#120c22";
        const order: { z: number; ring: number }[] = [];
        for (let j = 0; j < N; j++) {
          const z = ((((j - travel) % N) + N) % N) / N;
          order.push({ z, ring: Math.round(j - travel + 1000) });
        }
        order.sort((p, q) => q.z - p.z);
        for (const { z, ring } of order) {
          const zz = z * 3.6 + 0.16;
          const sc = 1 / zz;
          // 너무 가까운 고리는 흐려지며 사라진다 (덩어리져 보이지 않게)
          const near = clamp((4.2 - sc) / 1.4);
          if (near <= 0) continue;
          // 가운데쯤 고리가 가장 밝고, 아주 가까운 고리는 출구 빛을 등진 실루엣처럼 어둡게
          const lv = sc > 2.4 || z > 0.6 ? 2 : sc > 1.45 || z > 0.25 ? 1 : 0;
          const img = rings[ring % 3][lv];
          x.globalAlpha = near;
          stamp(x, img, cx, cy, spin * (1 + (ring % 2) * 0.12) + ring * 0.9, sc, sc);
          x.globalAlpha = 1;
          if (z < 0.55) {
            x.globalCompositeOperation = "lighter";
            x.globalAlpha = 0.8 * (1 - z / 0.55);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 + spin + ring * 0.9;
              stamp(x, tipGlow, cx + Math.cos(a) * (R0 + 6) * sc, cy + Math.sin(a) * (R0 + 6) * sc, 0, Math.min(3, sc), Math.min(3, sc));
            }
            x.globalAlpha = 1;
            x.globalCompositeOperation = "source-over";
          }
        }
        // 터널 거품 (가운데에서 바깥으로 스친다)
        const r = rng(4);
        for (let i = 0; i < 40; i++) {
          const a = r() * Math.PI * 2 + spin * 0.7;
          const ph = (travel * 0.22 + r()) % 1;
          const rr = lerp(U * 0.05, Rmax, ph * ph);
          bubble(x, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.floor(ph * 4));
        }
        // 물고기 떼 (0.35~1.1초 왼→오로 휙)
        const fk = seg(t, 0.35, 1.15);
        if (fk > 0 && fk < 1) {
          const rf = rng(77);
          for (let i = 0; i < 26; i++) {
            const lag = rf() * 0.35;
            const kk = clamp((fk - lag) / (1 - 0.35));
            if (kk <= 0 || kk >= 1) {
              rf();
              rf();
              continue;
            }
            const sz = 1 + Math.floor(rf() * 2.2);
            const fy = cy + (rf() - 0.5) * H * 0.8 + Math.sin(kk * 9 + i) * 6;
            const fx = lerp(-30, W + 30, eIn(kk) * 0.4 + kk * 0.6);
            stamp(x, fishes[i % 3], fx, fy, Math.sin(kk * 9 + i) * 0.15, sz, sz);
          }
        }
        // 터널 끝 빛 (빨려 나간다)
        const out = eIn(seg(t, T1 - 0.28, T1));
        if (out > 0) {
          x.globalCompositeOperation = "lighter";
          x.globalAlpha = Math.min(1, out * 1.4);
          stamp(x, exitGlow, cx, cy, 0, 0.2 + out * 2, 0.2 + out * 2);
          x.globalAlpha = 1;
          x.globalCompositeOperation = "source-over";
          fill(x, W, H, hex("#d8fff8"), out * out * 0.85);
        }
        fill(x, W, H, hex("#000000"), 1 - seg(t, 0, 0.18));
      } else {
        // ② 미로 입구에 툭
        const tt = t - T1;
        const LAND = 0.38;
        const [kx, ky] = shake(tt, LAND, 2, 0.25);
        x.save();
        x.translate(kx, ky);
        x.drawImage(bg2, 0, 0);
        // 산호 등 넷 (딸랑 1.55/1.63/1.71/1.79에 맞춰 켜진다)
        const lampOn = [1.55, 1.63, 1.71, 1.79].map((at) => seg(t, at, at + 0.06));
        x.globalCompositeOperation = "lighter";
        gate.lamps.forEach((l, i) => {
          const on = lampOn[i];
          if (on <= 0) return;
          x.globalAlpha = on * (0.85 + Math.sin(t * 5 + i) * 0.15);
          stamp(x, i % 2 ? lampGlowC : lampGlow, gx + l.x, gy + l.y);
        });
        x.globalAlpha = seg(t, 1.79, 2.1) * (0.8 + Math.sin(t * 3) * 0.1);
        stamp(x, pathGlow, cx, gy + gate.img.height * 0.78);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        gate.lamps.forEach((l, i) => {
          anemone(x, gx + l.x, gy + l.y + 6, 12, i % 2 ? PAL.cyan : PAL.pink, t, lampOn[i]);
        });
        // 표지판
        const sw = sign.width + 8;
        const sh = sign.height + 4;
        const sxp = Math.round(cx - sw / 2);
        const syp = Math.round(gy + gate.sign.y - sh / 2 + Math.sin(t * 2) * 1);
        rect(x, sxp, syp, sw, sh, hex("#5a2a4a"));
        rect(x, sxp + 1, syp + 1, sw - 2, sh - 2, hex("#8a3a6a"));
        rect(x, sxp + 1, syp + 1, sw - 2, 1, hex("#c86a9a"));
        x.drawImage(sign, sxp + 4, syp + 2);
        if (lampOn[3] > 0) {
          x.globalCompositeOperation = "lighter";
          x.globalAlpha = 0.25 * lampOn[3];
          rect(x, sxp, syp, sw, sh, hex("#ffd0f0"));
          x.globalAlpha = 1;
          x.globalCompositeOperation = "source-over";
        }
        // 입구를 맴도는 물고기
        for (let i = 0; i < 7; i++) {
          const a = t * (1.2 + (i % 3) * 0.3) + i * 0.9;
          const fx = cx + Math.cos(a) * U * (0.38 + (i % 2) * 0.12);
          const fy = gy + gate.img.height * 0.35 + Math.sin(a) * U * 0.1;
          const img = fishes[i % 3];
          stamp(x, img, fx, fy, 0, Math.sin(a) > 0 ? 1 : -1, 1);
        }
        // 잠수부: 위에서 빙글 떨어져 모래에 툭 → 일어선다
        const dx0 = cx - U * 0.04;
        const footY = groundY + 8;
        if (tt < LAND) {
          const k = tt / LAND;
          const py = lerp(-24, footY - 12, eIn(k));
          const px = lerp(cx - U * 0.4, dx0, eOut(k));
          stamp(x, diverImg("float1"), px, py, k * Math.PI * 2.5, 1, 1);
          bubbleField(x, 41, 8, tt, { x: px - 6, y: py, w: 12, h: 30 }, { speed: 60, rMax: 2 });
        } else {
          const pose = tt < LAND + 0.35 ? "land" : "stand";
          stamp(x, diverImg(pose), dx0, footY - 12);
          // 모래 먼지
          const dk = seg(tt, LAND, LAND + 0.7);
          if (dk < 1) {
            const rd = rng(3);
            for (let i = 0; i < 18; i++) {
              const a = Math.PI + rd() * Math.PI;
              const sp = 10 + rd() * 20;
              const ddx = dx0 + Math.cos(a) * sp * eOut(dk) * 1.4;
              const ddy = footY - 2 + Math.sin(a) * sp * eOut(dk) * 0.5;
              x.globalAlpha = 1 - dk;
              rect(x, ddx, ddy, 2, 1, hex("#efe2b8"));
            }
            x.globalAlpha = 1;
          }
          bubbleField(x, 42, 10, tt - LAND, { x: dx0 - 10, y: footY - 30, w: 20, h: 20 }, { speed: 30, rMax: 2, life: 0.4 });
        }
        snow(x, 8, Math.round(W * H * 0.0008), t, W, H, 0, hex("#c8f0ff"), 0.5);
        x.restore();
        fill(x, W, H, hex("#d8fff8"), (1 - eOut(seg(tt, 0, 0.3))) * 0.85);
        fill(x, W, H, hex("#000000"), seg(t, DUR - 0.18, DUR));
      }
    },
  };
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
