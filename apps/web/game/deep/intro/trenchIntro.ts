import { bubbleField, cvs, disc, eIn, eInOut, eOut, fill, glow, hangul, hex, lerp, line, mix, pxText, pxTextW, rect, rng, seg, shake, stamp, vgrad, type C2, type Scene } from "./kit";

// 12/6 해구의 결재권자 입장 연출 (3.7초 — 소리 trench:enter를 0.2초에 튼다: 띵 0.2 · 동 0.45 · 문 스르륵 1.0~1.5 · 내려가는 웅 1.0~1.9 · 쿵 1.85 · 사락 2.55/2.72 · 딸깍 2.92).
//  ① 0~1.0  사무실 엘리베이터 안: 문 너머 밝은 B1 로비 · 층 표시 띵·동
//  ② 1.0~1.85 유리문이 닫히고 층 표시가 B1 → B999로 미친 듯이 내려간다 · 유리 너머로 해구 벽·심해 생물이 위로 휙휙
//  ③ 1.85~3.7 쿵 도착 → 붉은 빛 → 문이 열리면 붉은 결재권자 집무실 · 서류가 사락 날아오고 결재판 딸깍

export const TRENCH_SOUND_AT = 0.2;
const T_CLOSE = 1.0;
const T_ARRIVE = 1.85;
const T_OPEN = 2.15;
const DUR = 3.7;

const STEEL = { hi: hex("#b8c2cc"), mid: hex("#8a96a4"), sh: hex("#5e6a78"), dk: hex("#3a4250") };
const RED = { hi: hex("#e8584a"), mid: hex("#a8282e"), sh: hex("#6a1420"), dk: hex("#3a0a14") };

/** 로비 (문 너머 — 밝은 사무실 B1) */
function lobbyImg(w: number, h: number): HTMLCanvasElement {
  const [cv, x] = cvs(w, h);
  const fy = Math.round(h * 0.7);
  vgrad(x, 0, 0, w, fy, [
    [0, hex("#e8e0c8")],
    [1, hex("#c8bea0")],
  ]);
  // 바닥 (대리석 체크, 원근)
  for (let y = fy; y < h; y++) {
    const k = (y - fy) / (h - fy);
    const sz = 6 + k * 14;
    for (let xx = 0; xx < w; xx++) {
      const u = Math.floor((xx - w / 2) / sz);
      const v = Math.floor((y - fy) / (sz * 0.6));
      rect(x, xx, y, 1, 1, (u + v) % 2 ? hex("#d8d0bc") : hex("#b0a890"));
    }
  }
  rect(x, 0, fy - 2, w, 2, hex("#8a7a5a"));
  // 벽 몰딩 · 게시판 · 화분 · 정수기
  rect(x, 0, Math.round(h * 0.12), w, 2, hex("#a89870"));
  const bw = Math.round(w * 0.36);
  const bx = Math.round(w * 0.5 - bw / 2);
  rect(x, bx, Math.round(h * 0.22), bw, Math.round(h * 0.26), hex("#7a5a3a"));
  rect(x, bx + 2, Math.round(h * 0.22) + 2, bw - 4, Math.round(h * 0.26) - 4, hex("#c8a878"));
  const r = rng(4);
  for (let i = 0; i < 5; i++) {
    const px = bx + 4 + Math.floor(r() * (bw - 16));
    const py = Math.round(h * 0.22) + 4 + Math.floor(r() * (h * 0.26 - 16));
    rect(x, px, py, 9, 11, i % 2 ? hex("#f4f0e4") : hex("#fff4a0"));
    rect(x, px + 1, py + 2, 6, 1, hex("#9a9a8a"));
    rect(x, px + 1, py + 4, 5, 1, hex("#9a9a8a"));
    rect(x, px + 4, py, 1, 1, hex("#c83a3a"));
  }
  // 화분 (왼쪽)
  const px = Math.round(w * 0.14);
  rect(x, px - 5, fy - 12, 10, 12, hex("#8a4a2a"));
  rect(x, px - 5, fy - 12, 10, 2, hex("#b06a3a"));
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.4;
    line(x, px, fy - 12, px + Math.cos(a) * 16, fy - 12 + Math.sin(a) * 18, i % 2 ? hex("#3a8a4a") : hex("#5aaa5a"), 2);
  }
  // 정수기 (오른쪽)
  const wx = Math.round(w * 0.84);
  rect(x, wx - 5, fy - 28, 10, 28, hex("#e8ecf0"));
  rect(x, wx - 4, fy - 40, 8, 12, hex("#7ac0e8"));
  rect(x, wx - 3, fy - 38, 2, 8, hex("#c8ecff"));
  rect(x, wx - 2, fy - 20, 4, 2, hex("#3a6ac8"));
  // 천장 등 빛
  x.globalCompositeOperation = "lighter";
  x.drawImage(glow(w * 0.4, hex("#fff6d8"), 0.25, 4, 0.5), w * 0.1, -w * 0.15);
  x.globalCompositeOperation = "source-over";
  return cv;
}

/** 해구 굴 (위아래로 이어 붙는 타일) */
function shaftImg(w: number, h: number): HTMLCanvasElement {
  const [cv, x] = cvs(w, h);
  vgrad(x, 0, 0, w, h, [
    [0, hex("#061428")],
    [0.5, hex("#08182e")],
    [1, hex("#061428")],
  ]);
  const r = rng(12);
  for (let side = 0; side < 2; side++)
    for (let y = 0; y < h; y++) {
      const ph = (y / h) * Math.PI * 2;
      const ww = Math.round(w * 0.16 + Math.sin(ph * 3 + side) * w * 0.06 + Math.sin(ph * 7 + side * 2) * w * 0.025);
      const x0 = side ? w - ww : 0;
      rect(x, x0, y, ww, 1, hex("#1a1430"));
      rect(x, side ? x0 : ww - 2, y, 2, 1, hex("#3a2a5a"));
      if (y % 9 === 0) rect(x, x0 + 2, y, ww - 4, 1, hex("#241a3e"));
      // 청록 빛 균열
      if (Math.sin(ph * 11 + side * 3) > 0.92) rect(x, side ? x0 + 3 : ww - 6, y, 2, 1, hex("#3ae0d0"));
    }
  for (let i = 0; i < 24; i++) rect(x, Math.floor(r() * w), Math.floor(r() * h), 1, 1, hex("#5a8ab0"));
  return cv;
}

/** 결재권자 집무실 (문 너머 — 붉은 벽판 · 아귀 임원 실루엣 · 결재 책상) */
function officeImg(w: number, h: number): { img: HTMLCanvasElement; lure: { x: number; y: number }; glass: { x: number; y: number } } {
  const [cv, x] = cvs(w, h);
  const fy = Math.round(h * 0.66);
  vgrad(x, 0, 0, w, fy, [
    [0, RED.dk],
    [0.5, hex("#5a1020")],
    [1, hex("#3a0a14")],
  ]);
  // 격자 벽판
  for (let yy = 4; yy < fy; yy += 12) rect(x, 0, yy, w, 1, hex("#7a1e28"));
  for (let xx = (w / 2) % 16; xx < w; xx += 16) rect(x, xx, 0, 1, fy, hex("#7a1e28"));
  // 붉은 카펫 (원근)
  for (let y = fy; y < h; y++) {
    const k = (y - fy) / (h - fy);
    rect(x, 0, y, w, 1, mix(hex("#4a0c16"), hex("#8a1a26"), k));
    const half = Math.round(w * (0.12 + k * 0.3));
    rect(x, w / 2 - half, y, half * 2, 1, mix(hex("#6a1420"), hex("#b8303a"), k));
    rect(x, w / 2 - half, y, 1, 1, hex("#e0b050"));
    rect(x, w / 2 + half - 1, y, 1, 1, hex("#e0b050"));
  }
  // 초록 서류함 (양옆)
  for (const cx of [w * 0.1, w * 0.9]) {
    rect(x, cx - 8, fy - 34, 16, 34, hex("#2a5a3a"));
    for (let k = 0; k < 3; k++) {
      rect(x, cx - 7, fy - 32 + k * 11, 14, 9, hex("#3a7a4a"));
      rect(x, cx - 2, fy - 28 + k * 11, 4, 1, hex("#c8b060"));
    }
  }
  // 아귀 임원 (실루엣 — 보라 머리 · 금테 안경 · 이마 초롱 · 남색 양복 · 빨간 넥타이)
  const bx = w / 2;
  const by = fy - Math.round(h * 0.06);
  const hr = Math.round(Math.min(w, h) * 0.17);
  rect(x, bx - hr * 1.3, by - hr * 0.6, hr * 2.6, hr * 1.2, hex("#141a3a"));
  disc(x, bx, by - hr * 0.9, hr, hex("#3a2458"));
  disc(x, bx - hr * 0.2, by - hr * 1.1, hr * 0.7, hex("#4a2e6e"));
  // 입 (이빨)
  rect(x, bx - hr * 0.7, by - hr * 0.55, hr * 1.4, hr * 0.32, hex("#14060e"));
  for (let k = 0; k < 8; k++) {
    const tx = bx - hr * 0.65 + k * (hr * 1.3) / 7;
    rect(x, tx, by - hr * 0.55, 1, 2, hex("#f0e8d8"));
    rect(x, tx + 1, by - hr * 0.26, 1, -2, hex("#f0e8d8"));
  }
  // 안경
  const gy = Math.round(by - hr * 1.05);
  for (const s of [-1, 1]) {
    disc(x, bx + s * hr * 0.38, gy, hr * 0.26, hex("#d8b048"));
    disc(x, bx + s * hr * 0.38, gy, hr * 0.26 - 1.2, hex("#1a0a18"));
    rect(x, bx + s * hr * 0.38 - 1, gy - 1, 2, 2, hex("#ff4a3a"));
  }
  rect(x, bx - hr * 0.12, gy, hr * 0.24, 1, hex("#d8b048"));
  // 셔츠 · 넥타이
  rect(x, bx - 3, by - hr * 0.2, 6, hr * 0.7, hex("#e8e4dc"));
  rect(x, bx - 1, by - hr * 0.18, 3, hr * 0.65, hex("#d02a2a"));
  // 초롱 줄
  const lure = { x: Math.round(bx + hr * 0.3), y: Math.round(by - hr * 2.35) };
  for (let k = 0; k < 14; k++) {
    const a = k / 13;
    rect(x, lerp(bx, lure.x, a) + Math.sin(a * Math.PI) * hr * 0.5, lerp(by - hr * 1.85, lure.y, a), 1, 1, hex("#5a3a7a"));
  }
  // 책상 (앞)
  const dw = Math.round(w * 0.62);
  const dtop = fy - 4;
  rect(x, bx - dw / 2, dtop, dw, Math.round(h * 0.16), hex("#4a2414"));
  rect(x, bx - dw / 2, dtop, dw, 3, hex("#7a4024"));
  rect(x, bx - dw / 2, dtop + 3, dw, 1, hex("#2a120a"));
  // 명패 「결재권자」
  const np = hangul("결재권자", hex("#2a1a08"), 12, true);
  rect(x, bx - np.width / 2 - 2, dtop + 6, np.width + 4, np.height, hex("#e0b84a"));
  rect(x, bx - np.width / 2 - 2, dtop + 6, np.width + 4, 1, hex("#fff0a0"));
  x.drawImage(np, Math.round(bx - np.width / 2), dtop + 5);
  // 서류 더미 · 도장 · 모니터
  for (let k = 0; k < 7; k++) rect(x, bx - dw * 0.42, dtop - 2 - k * 2, 16, 2, k % 2 ? hex("#f0ece0") : hex("#d8d4c4"));
  for (let k = 0; k < 5; k++) rect(x, bx + dw * 0.3, dtop - 2 - k * 2, 14, 2, k % 2 ? hex("#f0ece0") : hex("#d8d4c4"));
  rect(x, bx + dw * 0.16, dtop - 6, 5, 6, hex("#e0b84a"));
  rect(x, bx + dw * 0.16 - 1, dtop - 2, 7, 2, hex("#c02a2a"));
  return { img: cv, lure, glass: { x: Math.round(bx), y: gy } };
}

export function trenchScene(W: number, H: number): Scene {
  const U = Math.min(W, H);
  const portrait = H > W;
  const floorY = Math.round(H * 0.9);
  const dw = Math.round(portrait ? W * 0.72 : Math.min(W * 0.56, U * 1.05));
  const dh = Math.round(portrait ? Math.min(H * 0.6, dw * 1.75) : H * 0.64);
  const dx0 = Math.round(W / 2 - dw / 2);
  const dy0 = floorY - dh;
  // 엘리베이터 안 (앞 벽 — 문 자리는 비워 둔다)
  const [car, cx2] = cvs(W, H);
  for (let xx = 0; xx < W; xx++) {
    const band = Math.floor(xx / 4) % 5;
    const c = band === 0 ? STEEL.hi : band === 3 ? STEEL.sh : STEEL.mid;
    rect(cx2, xx, 0, 1, H, mix(c, STEEL.dk, 0.25 + Math.abs(xx - W / 2) / W * 0.5));
  }
  // 판 이음매 · 손잡이 봉
  for (const px of [dx0 - Math.round(U * 0.28), dx0 + dw + Math.round(U * 0.28)]) rect(cx2, px, 0, 1, H, STEEL.dk);
  const railY = Math.round(floorY - dh * 0.42);
  rect(cx2, 0, railY, dx0 - 6, 3, hex("#d8dce4"));
  rect(cx2, 0, railY + 2, dx0 - 6, 1, STEEL.dk);
  rect(cx2, dx0 + dw + 6, railY, W, 3, hex("#d8dce4"));
  rect(cx2, dx0 + dw + 6, railY + 2, W, 1, STEEL.dk);
  // 천장 (형광등) · 바닥 (카펫)
  const ceilH = Math.round(H * 0.07);
  rect(cx2, 0, 0, W, ceilH, hex("#2a3038"));
  rect(cx2, W * 0.2, ceilH - 4, W * 0.6, 3, hex("#f4f8ff"));
  rect(cx2, 0, ceilH, W, 1, STEEL.dk);
  vgrad(cx2, 0, floorY, W, H - floorY, [
    [0, hex("#3a3440")],
    [1, hex("#1e1a24")],
  ]);
  rect(cx2, 0, floorY, W, 1, hex("#c8a040"));
  // 문틀
  rect(cx2, dx0 - 5, dy0 - 5, dw + 10, dh + 5, STEEL.dk);
  rect(cx2, dx0 - 4, dy0 - 4, dw + 8, dh + 4, hex("#c8ccd4"));
  cx2.clearRect(dx0, dy0, dw, dh);
  // 층 표시 판
  const indW = Math.round(Math.max(44, U * 0.3));
  const indH = Math.round(Math.max(16, U * 0.1));
  const indX = Math.round(W / 2 - indW / 2);
  const indY = Math.round(dy0 - indH - Math.max(6, U * 0.04));
  rect(cx2, indX - 2, indY - 2, indW + 4, indH + 4, hex("#c8ccd4"));
  rect(cx2, indX, indY, indW, indH, hex("#140a0c"));
  // 버튼 판 (오른쪽)
  const bpX = Math.round(dx0 + dw + Math.max(8, (W - dx0 - dw) * 0.3));
  const bpW = Math.round(Math.min(22, W - bpX - 4));
  const bpY = Math.round(floorY - dh * 0.75);
  const btns: { x: number; y: number }[] = [];
  if (bpW >= 12) {
    rect(cx2, bpX, bpY, bpW, Math.round(dh * 0.4), hex("#2a2e36"));
    rect(cx2, bpX, bpY, bpW, 1, STEEL.hi);
    const rows = Math.max(4, Math.floor((dh * 0.4 - 6) / 7));
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < (bpW >= 18 ? 2 : 1); j++) {
        const bx = bpX + (bpW >= 18 ? 5 + j * 9 : bpW / 2);
        const by = bpY + 5 + i * 7;
        disc(cx2, bx, by, 2, hex("#8a96a4"));
        disc(cx2, bx, by, 1.2, hex("#5e6a78"));
        btns.push({ x: bx, y: by });
      }
  }
  const lobby = lobbyImg(dw, dh);
  const shaft = shaftImg(dw, dh * 2);
  const office = officeImg(dw, dh);
  const lureGlow = glow(U * 0.14, hex("#7affe0"), 0.7, 4);
  const redFlood = glow(Math.max(W, H) * 0.7, hex("#ff3a2a"), 0.4, 6, 0.7);
  const ledGlow = glow(indW * 0.6, hex("#ff3020"), 0.35, 4, 0.5);
  const glassTint = "rgba(120,180,200,0.16)";
  const paper = (() => {
    const [c, x] = cvs(14, 18);
    rect(x, 0, 0, 14, 18, hex("#f4f0e4"));
    rect(x, 0, 0, 14, 1, hex("#ffffff"));
    for (let k = 3; k < 16; k += 3) rect(x, 2, k, 9 - (k % 2) * 3, 1, hex("#8a8a7a"));
    disc(x, 10, 13, 2.6, hex("#d02a2a"));
    disc(x, 10, 13, 1.4, hex("#f4f0e4"));
    return c;
  })();
  // 심해 생물 (굴을 지날 때 위로 휙)
  const angler = (() => {
    const [c, x] = cvs(22, 14);
    disc(x, 10, 8, 5.5, hex("#2a1a3a"));
    rect(x, 15, 6, 6, 5, hex("#2a1a3a"));
    rect(x, 1, 6, 4, 4, hex("#1e1230"));
    rect(x, 6, 9, 8, 2, hex("#0a0408"));
    for (let k = 0; k < 4; k++) rect(x, 7 + k * 2, 9, 1, 1, hex("#e8e0d0"));
    rect(x, 12, 5, 2, 2, hex("#c8f0ff"));
    line(x, 10, 3, 16, 0, hex("#4a3a5a"));
    rect(x, 16, 0, 2, 2, hex("#a0fff0"));
    return c;
  })();
  const jelly = (() => {
    const [c, x] = cvs(12, 18);
    disc(x, 6, 5, 5, hex("#ff7ab0"));
    x.clearRect(0, 6, 12, 12);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 11; k++) rect(x, 2 + i * 3, 6 + k, 1, 1, k % 3 ? hex("#ff9ac8") : hex("#fff0f8"));
    return c;
  })();
  const smallGlow = glow(10, hex("#80fff0"), 0.6, 3);
  const pinkGlow = glow(12, hex("#ff7ab0"), 0.5, 3);

  return {
    dur: DUR,
    draw(x: C2, t: number): void {
      x.imageSmoothingEnabled = false;
      // 흔들림 (내려가는 동안 덜덜 · 도착 쿵)
      const desc = seg(t, T_CLOSE + 0.1, T_ARRIVE);
      const rumble = desc > 0 && desc < 1 ? Math.round(Math.sin(t * 70) * (0.5 + desc * 1.5)) : 0;
      const [kx, ky] = shake(t, T_ARRIVE, 6, 0.45);
      const push = eInOut(seg(t, 2.45, DUR)) * 0.16;
      // 흔들려 비는 가장자리는 엘리베이터 벽으로 (검은 여백 없이)
      x.drawImage(car, 0, 0);
      x.save();
      const ccx = W / 2;
      const ccy = dy0 + dh * 0.45;
      x.translate(ccx + kx, ccy + ky + rumble);
      x.scale(1 + push, 1 + push);
      x.translate(-ccx, -ccy);
      // ── 문 너머 ──
      x.save();
      x.beginPath();
      x.rect(dx0, dy0, dw, dh);
      x.clip();
      if (t < T_ARRIVE) {
        // 로비가 위로 사라지고 → 해구 굴이 위로 미친 듯이 흐른다
        const fall = eIn(desc);
        const off = fall * dh * 18;
        const lobbyY = dy0 - Math.min(off, dh * 1.2);
        for (let k = -1; k < 3; k++) {
          const sy = dy0 + dh - (off - dh * 1.2 > 0 ? (off - dh * 1.2) % (dh * 2) : 0) + k * dh * 2 - dh * 2;
          if (desc > 0) x.drawImage(shaft, dx0, Math.round(sy + dh));
        }
        if (off < dh * 1.3) x.drawImage(lobby, dx0, Math.round(lobbyY));
        // 속도 줄
        if (desc > 0.1) {
          const r = rng(8);
          x.globalCompositeOperation = "lighter";
          for (let i = 0; i < 16; i++) {
            const lx = dx0 + r() * dw;
            const len = 10 + fall * 40;
            const ly = dy0 + ((((r() * dh - t * (400 + fall * 1400)) % (dh + len)) + dh + len) % (dh + len)) - len;
            x.fillStyle = `rgba(140,200,255,${(0.15 + fall * 0.35).toFixed(2)})`;
            x.fillRect(Math.round(lx), Math.round(ly), 1, Math.round(len));
          }
          x.globalCompositeOperation = "source-over";
          // 심해 생물 (아래에서 위로 휙)
          const crit = [
            { at: 1.32, img: angler, g: smallGlow, fx: 0.28, gx: 16, gy: 0 },
            { at: 1.5, img: jelly, g: pinkGlow, fx: 0.7, gx: 6, gy: 5 },
            { at: 1.64, img: angler, g: smallGlow, fx: 0.55, gx: 16, gy: 0 },
            { at: 1.74, img: jelly, g: pinkGlow, fx: 0.18, gx: 6, gy: 5 },
          ];
          for (const c of crit) {
            const k = (t - c.at) / 0.22;
            if (k < 0 || k > 1) continue;
            const cy = lerp(dy0 + dh + 20, dy0 - 30, k);
            const cxp = dx0 + dw * c.fx;
            x.globalCompositeOperation = "lighter";
            stamp(x, c.g, cxp - c.img.width / 2 + c.gx, cy - c.img.height / 2 + c.gy, 0, 1.5, 1.5);
            x.globalCompositeOperation = "source-over";
            stamp(x, c.img, cxp, cy, 0, 1.5, 1.5 + k * 0.6);
          }
          // 거대한 눈 (지나가는 대왕오징어)
          const ek = (t - 1.2) / 0.3;
          if (ek > 0 && ek < 1) {
            const ey = lerp(dy0 + dh + 30, dy0 - 40, ek);
            const ex = dx0 + dw * 0.86;
            disc(x, ex, ey, 14, hex("#5a1a2a"));
            disc(x, ex, ey, 10, hex("#e8d890"));
            disc(x, ex, ey, 6, hex("#0a0408"));
            rect(x, ex - 4, ey - 5, 2, 2, hex("#ffffff"));
          }
        }
      } else {
        // 집무실
        x.drawImage(office.img, dx0, dy0);
        const lit = 0.75 + Math.sin(t * 4) * 0.15 + (t > 2.92 && t < 3.1 ? 0.5 : 0);
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = Math.min(1, lit);
        stamp(x, lureGlow, dx0 + office.lure.x, dy0 + office.lure.y);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        rect(x, dx0 + office.lure.x - 1, dy0 + office.lure.y - 1, 3, 3, hex("#e0fff8"));
        // 딸깍 (2.92) — 안경이 번쩍
        const gl = seg(t, 2.92, 3.15);
        if (gl > 0 && gl < 1) {
          const gx = dx0 + office.glass.x;
          const gy = dy0 + office.glass.y;
          const L = Math.round(4 + Math.sin(gl * Math.PI) * 6);
          for (const s of [-1, 1]) {
            const sx = gx + s * Math.round(U * 0.17 * 0.38);
            rect(x, sx - L, gy, L * 2 + 1, 1, hex("#ffffff"));
            rect(x, sx, gy - L, 1, L * 2 + 1, hex("#ffffff"));
          }
        }
        bubbleField(x, 9, 8, t, { x: dx0, y: dy0, w: dw, h: dh }, { speed: 10, rMax: 1 });
      }
      x.restore();
      // ── 유리문 (닫힘 1.0~1.35 · 열림 2.15~2.55) ──
      const closeK = eInOut(seg(t, T_CLOSE, T_CLOSE + 0.38));
      const openK = eInOut(seg(t, T_OPEN, T_OPEN + 0.42));
      const shut = closeK * (1 - openK);
      if (shut > 0) {
        const pw = dw / 2;
        x.save();
        x.beginPath();
        x.rect(dx0, dy0, dw, dh);
        x.clip();
        for (const s of [-1, 1]) {
          const edge = s < 0 ? dx0 + pw * shut : dx0 + dw - pw * shut;
          const x0 = s < 0 ? edge - pw : edge;
          x.fillStyle = glassTint;
          x.fillRect(Math.round(x0), dy0, Math.round(pw), dh);
          // 반사 줄
          for (let k = 0; k < 3; k++) {
            const rx = x0 + pw * (0.2 + k * 0.25);
            x.fillStyle = "rgba(230,245,255,0.14)";
            for (let y = 0; y < dh; y++) x.fillRect(Math.round(rx + y * 0.25 - dh * 0.1), dy0 + y, k === 1 ? 3 : 1, 1);
          }
          rect(x, s < 0 ? edge - 2 : edge, dy0, 2, dh, STEEL.hi);
          rect(x, x0, dy0, pw, 2, STEEL.mid);
          rect(x, x0, dy0 + dh - 3, pw, 3, STEEL.sh);
        }
        x.restore();
      }
      // ── 엘리베이터 안 ──
      x.drawImage(car, 0, 0);
      // 층 표시 (B1 → B999)
      const n = t < T_CLOSE + 0.1 ? 1 : t >= T_ARRIVE ? 999 : Math.max(1, Math.min(999, Math.round(1 + 998 * eIn(desc) ** 1.6)));
      const label = `B${n}`;
      const sc = indH >= 22 ? 3 : 2;
      const tw = pxTextW(label, sc);
      const arrowOn = (t > 0.2 && t < 0.35) || (t > 0.45 && t < 0.6) || (desc > 0 && desc < 1 && Math.floor(t * 8) % 2 === 0) || (t >= T_ARRIVE && Math.floor(t * 4) % 2 === 0);
      const blinkDone = t >= T_ARRIVE && Math.floor((t - T_ARRIVE) * 5) % 2 === 1 && t < T_ARRIVE + 0.6;
      x.globalCompositeOperation = "lighter";
      x.globalAlpha = blinkDone ? 0.3 : 0.9;
      stamp(x, ledGlow, indX + indW / 2, indY + indH / 2);
      x.globalAlpha = 1;
      x.globalCompositeOperation = "source-over";
      const ax = indX + 4;
      const ay = Math.round(indY + indH / 2 - 2);
      for (let k = 0; k < 4; k++) rect(x, ax + k, ay + k, 7 - k * 2, 1, arrowOn ? hex("#ff5040") : hex("#3a0a0a"));
      if (!blinkDone) pxText(x, label, Math.round(indX + indW / 2 - tw / 2 + 5), Math.round(indY + indH / 2 - 2.5 * sc), sc, hex("#ff4a3a"));
      // 버튼 B999 (불 켜짐)
      if (btns.length) {
        const b = btns[btns.length - 1];
        disc(x, b.x, b.y, 1.4, Math.floor(t * 3) % 2 || t < T_ARRIVE ? hex("#ff6a4a") : hex("#ffd0a0"));
      }
      // 도착 뒤 붉은 빛이 엘리베이터 안을 물들인다
      const red = seg(t, T_ARRIVE, T_OPEN + 0.3);
      if (red > 0) {
        x.globalCompositeOperation = "multiply";
        x.fillStyle = `rgba(255,${Math.round(lerp(255, 150, red))},${Math.round(lerp(255, 140, red))},1)`;
        x.fillRect(0, 0, W, H);
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = openK * 0.35;
        stamp(x, redFlood, W / 2, dy0 + dh * 0.5);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
      }
      // 형광등 깜빡 (쿵 직후)
      if (t > T_ARRIVE && t < T_ARRIVE + 0.25 && Math.floor(t * 30) % 3 === 0) fill(x, W, H, hex("#000000"), 0.45);
      // 서류 사락 (2.55 · 2.72에 날아온다)
      for (const [at, side, seed] of [
        [2.5, -1, 1],
        [2.55, 1, 2],
        [2.68, -1, 3],
        [2.72, 1, 4],
      ] as const) {
        const k = seg(t, at, at + 0.9);
        if (k <= 0 || k >= 1) continue;
        const sxp = W / 2 + side * (U * 0.05 + eOut(k) * U * 0.45) + Math.sin(k * 9 + seed) * 6;
        const syp = dy0 + dh * 0.55 + k * dh * 0.25 - Math.sin(k * Math.PI) * dh * 0.3;
        const sc2 = 0.6 + eIn(k) * 1.6;
        stamp(x, paper, sxp, syp, Math.sin(k * 6 + seed) * 0.8, sc2 * Math.cos(k * 10 + seed), sc2);
      }
      x.restore();
      fill(x, W, H, hex("#000000"), 1 - seg(t, 0, 0.15));
      fill(x, W, H, hex("#000000"), seg(t, DUR - 0.18, DUR));
    },
  };
}
