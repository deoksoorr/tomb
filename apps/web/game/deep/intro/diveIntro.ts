import { diverImg } from "./diver";
import { bubble, bubbleField, cone, cvs, darkMask, disc, eIn, eInOut, eOut, fill, fishImg, glow, hangul, hex, lerp, mix, pxText, pxTextW, rect, rng, seg, snow, stamp, vgrad, type C2, type RGB, type Scene } from "./kit";

// 12/6 심해 잠수 입장 연출 (3.6초 — 소리 dive:enter를 0.55초에 튼다: 첨벙 0.55 · 먹먹 0.65~1.65 · 헬멧 들숨 1.55~2.55 · 날숨 거품 2.65~3.45 · 가라앉는 저음 1.45~3.55).
//  ① 0~0.62 달밤의 잠수 정류장: 잠수부가 부두 끝에서 웅크렸다가 첨벙 뛰어든다 (산소 줄은 부두의 펌프에 이어져 있다)
//  ② 0.62~3.6 물속: 수면 빛이 위로 멀어지고, 등에서 위로 이어진 산소 줄 · 점점 어두워지는 물 · 헬멧 숨 거품 · 깊이 0m부터

export const DIVE_SOUND_AT = 0.55;
const T1 = 0.62;
const DUR = 3.6;

const SKY: RGB[] = [hex("#0a0e2a"), hex("#1a1a4a"), hex("#3a2a62"), hex("#5a3a6a")];
const SEA: RGB[] = [hex("#1a3a6a"), hex("#0e2448"), hex("#081430")];
const WOOD = { hi: hex("#a87a4a"), mid: hex("#7a5232"), sh: hex("#4e321e"), dk: hex("#2a1a10") };

export function diveScene(W: number, H: number): Scene {
  const U = Math.min(W, H);
  const r0 = rng(17);
  // ① 정류장 (밤바다)
  const seaY = Math.round(H * (H > W ? 0.6 : 0.62));
  const deckY = seaY - Math.round(U * 0.07);
  const pierEnd = Math.round(W * (H > W ? 0.56 : 0.46));
  const [st, sx] = cvs(W, H);
  vgrad(sx, 0, 0, W, seaY, [
    [0, SKY[0]],
    [0.5, SKY[1]],
    [0.85, SKY[2]],
    [1, SKY[3]],
  ]);
  for (let i = 0; i < Math.round(W * seaY * 0.004); i++) {
    const bx = r0() * W;
    const by = r0() * seaY * 0.8;
    rect(sx, bx, by, 1, 1, r0() < 0.2 ? hex("#ffffff") : hex("#9aa0d0"));
  }
  // 달 + 달무리
  const moonX = Math.round(W * 0.78);
  const moonY = Math.round(seaY * 0.3);
  sx.globalCompositeOperation = "lighter";
  sx.drawImage(glow(U * 0.3, hex("#6a6ab0"), 0.5, 5), moonX - U * 0.3, moonY - U * 0.3);
  sx.globalCompositeOperation = "source-over";
  disc(sx, moonX, moonY, U * 0.075, hex("#fff6d8"));
  disc(sx, moonX + U * 0.02, moonY - U * 0.01, U * 0.06, hex("#f2e6b8"));
  rect(sx, moonX - 4, moonY + 2, 3, 2, hex("#e0d0a0"));
  rect(sx, moonX + 3, moonY - 6, 2, 2, hex("#e0d0a0"));
  // 먼 언덕 + 묘비 실루엣 (바닷가 묘역)
  for (let xx = 0; xx < W; xx++) {
    const hh = Math.round(U * 0.16 + Math.sin(xx * 0.02) * U * 0.05 + Math.sin(xx * 0.07) * 3 - (xx / W) * U * 0.1);
    rect(sx, xx, seaY - hh, 1, hh, hex("#141634"));
  }
  for (let i = 0; i < 7; i++) {
    const gx = Math.round(W * 0.06 + i * U * 0.09);
    const hh = Math.round(U * 0.16 + Math.sin(gx * 0.02) * U * 0.05 + Math.sin(gx * 0.07) * 3 - (gx / W) * U * 0.1);
    const gy = seaY - hh;
    rect(sx, gx - 2, gy - 6, 5, 6, hex("#20244a"));
    rect(sx, gx - 1, gy - 7, 3, 1, hex("#20244a"));
  }
  // 바다
  vgrad(sx, 0, seaY, W, H - seaY, [
    [0, SEA[0]],
    [0.4, SEA[1]],
    [1, SEA[2]],
  ]);
  // 부두 (말뚝 · 판자 · 정류장 표지 · 등불 · 펌프)
  for (let px = 6; px < pierEnd; px += Math.max(4, Math.round(U * 0.12))) {
    rect(sx, px, deckY, 4, H - deckY, WOOD.dk);
    rect(sx, px, deckY, 1, H - deckY, WOOD.sh);
  }
  rect(sx, 0, deckY - 4, pierEnd, 5, WOOD.mid);
  rect(sx, 0, deckY - 4, pierEnd, 1, WOOD.hi);
  rect(sx, 0, deckY + 1, pierEnd, 2, WOOD.dk);
  for (let px = 0; px < pierEnd; px += 7) rect(sx, px, deckY - 3, 1, 4, WOOD.sh);
  const postX = Math.round(pierEnd * 0.3);
  rect(sx, postX, deckY - U * 0.3, 3, U * 0.3, WOOD.sh);
  const sign = hangul("잠수 정류장", hex("#fff0c0"), 12, true);
  const sgx = Math.max(4, Math.round(postX - sign.width / 2 + 1));
  const sgy = Math.round(deckY - U * 0.3 - sign.height - 2);
  rect(sx, sgx - 3, sgy - 1, sign.width + 6, sign.height + 3, hex("#1e4a5a"));
  rect(sx, sgx - 3, sgy - 1, sign.width + 6, 1, hex("#4a8a9a"));
  sx.drawImage(sign, sgx, sgy);
  // 등불
  const lampX = postX + 8;
  const lampY = Math.round(deckY - U * 0.2);
  rect(sx, postX + 3, lampY - 3, 6, 1, WOOD.dk);
  sx.globalCompositeOperation = "lighter";
  sx.drawImage(glow(U * 0.2, hex("#ffb860"), 0.45, 4), lampX - U * 0.2, lampY - U * 0.2);
  sx.globalCompositeOperation = "source-over";
  rect(sx, lampX - 2, lampY - 2, 5, 6, hex("#2a1a10"));
  rect(sx, lampX - 1, lampY - 1, 3, 4, hex("#ffd890"));
  // 산소 펌프 (바퀴 달린 상자)
  const pumpX = Math.round(pierEnd * 0.62);
  rect(sx, pumpX - 7, deckY - 14, 14, 10, hex("#7a2a24"));
  rect(sx, pumpX - 7, deckY - 14, 14, 1, hex("#b04a3a"));
  rect(sx, pumpX - 5, deckY - 11, 4, 3, hex("#d6a23c"));
  // 물에 비친 달 (기둥) · 수면 반짝은 매 프레임
  const moonGlow = glow(U * 0.5, hex("#fff2c0"), 0.4, 5);
  const wheel = (() => {
    const [c, x] = cvs(13, 13);
    disc(x, 6.5, 6.5, 6, hex("#8c5c1e"));
    x.globalCompositeOperation = "destination-out";
    disc(x, 6.5, 6.5, 4.5, [0, 0, 0]);
    x.globalCompositeOperation = "source-over";
    rect(x, 6, 1, 1, 11, hex("#c4962e"));
    rect(x, 1, 6, 11, 1, hex("#c4962e"));
    disc(x, 6.5, 6.5, 1.5, hex("#f2d488"));
    return c;
  })();
  // ② 물속
  const depthPx = H * 1.8;
  const [deep, dx2] = cvs(W, H + depthPx);
  vgrad(dx2, 0, 0, W, H + depthPx, [
    [0, hex("#3a8aa8")],
    [0.18, hex("#1e6488")],
    [0.45, hex("#103e66")],
    [0.75, hex("#071e3c")],
    [1, hex("#020a1a")],
  ]);
  const rays = (() => {
    const [c, x] = cvs(W + 60, H * 1.3);
    const rr = rng(21);
    for (let i = 0; i < 8; i++) {
      const bx = rr() * (W + 60);
      const bw = 4 + rr() * 12;
      const sl = (rr() - 0.5) * 0.5;
      for (let y = 0; y < H * 1.3; y++) {
        x.fillStyle = `rgba(200,240,255,${(0.2 * (1 - y / (H * 1.3))).toFixed(3)})`;
        if ((y + i) % 2 === 0) x.fillRect(Math.round(bx + y * sl), y, Math.round(bw * (1 + y / H)), 1);
      }
    }
    return c;
  })();
  const vig = darkMask(Math.ceil(W * 1.2), Math.ceil(H * 1.2), Math.max(W, H) * 0.55, hex("#010612"), 6, Math.min(W, H) / Math.max(W, H) + 0.15);
  const lamp = cone(Math.round(U * 0.9), 0.32, hex("#fff2c0"), 0.5, 4);
  const lampGlow = glow(8, hex("#fff2c0"), 0.8, 3);
  const fish = fishImg(hex("#6aa0c0"), hex("#c0e0f0"), hex("#3a6a8a"), 7);
  const jelly = (() => {
    const [c, x] = cvs(15, 22);
    disc(x, 7.5, 7, 6, hex("#9a6ae0"));
    disc(x, 7.5, 7, 4, hex("#c8a0ff"));
    x.clearRect(0, 7, 15, 15);
    rect(x, 2, 6, 11, 1, hex("#e8d0ff"));
    for (let i = 0; i < 5; i++) for (let k = 0; k < 13; k++) rect(x, 3 + i * 2 + Math.round(Math.sin(k * 0.6 + i) * 0.8), 7 + k, 1, 1, k % 3 ? hex("#b890f0") : hex("#f0e0ff"));
    return c;
  })();
  const jellyGlow = glow(16, hex("#b080ff"), 0.45, 4);

  /** 수면 위 → 뛰어드는 길 (부두 끝에서 포물선) */
  const jump = (k: number) => {
    const x0 = pierEnd - 6;
    const y0 = deckY - 12;
    const x1 = pierEnd + U * 0.22;
    const y1 = seaY + 4;
    return { x: lerp(x0, x1, k), y: lerp(y0, y1, k) - Math.sin(k * Math.PI) * U * 0.2 };
  };

  return {
    dur: DUR,
    draw(x: C2, t: number): void {
      x.imageSmoothingEnabled = false;
      if (t < T1) {
        // ① 정류장에서 첨벙
        x.drawImage(st, 0, 0);
        // 물에 비친 달 · 수면 반짝
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = 0.55;
        stamp(x, moonGlow, moonX, seaY + 2, 0, 0.6, 0.25);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        for (let y = seaY + 2; y < H; y += 3) {
          const k = (y - seaY) / (H - seaY);
          const wdt = Math.round(U * (0.03 + k * 0.08));
          const off = Math.sin(y * 0.9 + t * 5) * (2 + k * 6);
          rect(x, moonX - wdt / 2 + off, y, wdt, 1, mix(hex("#fff2c0"), hex("#4a6aa0"), k));
          for (let i = 0; i < 4; i++) {
            const wx = ((i * 97 + y * 13 + Math.floor(t * 20) * 7) % W) | 0;
            if ((y + i) % 2) rect(x, wx, y, 3 + i, 1, "rgba(120,160,220,0.5)");
          }
        }
        // 펌프 바퀴 (돈다)
        const pumpX = Math.round(pierEnd * 0.62);
        stamp(x, wheel, pumpX + 7, deckY - 10, t * 8);
        // 잠수부 + 산소 줄
        const crouch = t > 0.12 && t < 0.3;
        const jk = seg(t, 0.3, DIVE_SOUND_AT);
        let p = { x: pierEnd - 8, y: deckY - 12 };
        let ang = 0;
        let pose: "stand" | "crouch" | "arms" = crouch ? "crouch" : "stand";
        if (t >= 0.3) {
          p = jump(eInOut(jk) * 0.15 + jk * 0.85);
          ang = jk * 1.9;
          pose = "arms";
        }
        // 줄: 펌프 → 부두 바닥 → 잠수부 등
        x.strokeStyle = "rgb(58,58,68)";
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(pumpX + 7, deckY - 6);
        x.quadraticCurveTo((pumpX + p.x) / 2, deckY + 2 + (t >= 0.3 ? -8 : 0), p.x - 5, p.y - 6);
        x.stroke();
        if (t < DIVE_SOUND_AT) stamp(x, diverImg(pose), p.x, p.y, ang);
        // 첨벙 (0.55초)
        if (t >= DIVE_SOUND_AT - 0.02) {
          const k = seg(t, DIVE_SOUND_AT - 0.02, T1 + 0.05);
          const sxp = jump(1).x;
          const r = rng(6);
          for (let i = 0; i < 26; i++) {
            const a = -Math.PI / 2 + (r() - 0.5) * 1.6;
            const sp = U * (0.1 + r() * 0.2);
            const px = sxp + Math.cos(a) * sp * k;
            const py = seaY + Math.sin(a) * sp * k + k * k * U * 0.3;
            rect(x, px, py, 2, 2, i % 3 ? hex("#e8f6ff") : hex("#9ad0f0"));
          }
          const rw = Math.round(4 + k * U * 0.2);
          rect(x, sxp - rw, seaY, rw * 2, 1, hex("#d8ecff"));
          rect(x, sxp - rw * 0.6, seaY - 2, rw * 1.2, 2, hex("#ffffff"));
        }
        fill(x, W, H, hex("#000000"), 1 - seg(t, 0, 0.12));
        fill(x, W, H, hex("#e8f8ff"), seg(t, T1 - 0.04, T1) * 0.9);
      } else {
        // ② 물속으로
        const tt = t - T1;
        const k = seg(t, T1, DUR);
        const sink = eInOut(k);
        x.drawImage(deep, 0, -Math.round(sink * depthPx));
        // 수면 (아래에서 본 일렁이는 빛) — 위로 멀어진다
        const surfY = Math.round(H * 0.08 - eOut(k) * H * 0.75);
        if (surfY > -30) {
          for (let xx = 0; xx < W; xx++) {
            const wy = surfY + Math.round(Math.sin(xx * 0.08 + t * 3) * 2 + Math.sin(xx * 0.21 - t * 4) * 1);
            rect(x, xx, wy - 40, 1, 40, hex("#7ac8e0"));
            rect(x, xx, wy, 1, 1, hex("#e0fbff"));
            if (Math.sin(xx * 0.3 + t * 7) > 0.3) rect(x, xx, wy + 1, 1, 1, hex("#a8e8f8"));
          }
          // 달빛 얼룩
          x.globalCompositeOperation = "lighter";
          x.globalAlpha = 0.6;
          stamp(x, moonGlow, W * 0.62, surfY, 0, 0.5, 0.2);
          x.globalAlpha = 1;
          x.globalCompositeOperation = "source-over";
        }
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = (1 - eOut(k)) * 0.9;
        x.drawImage(rays, Math.round(-30 + Math.sin(t * 0.8) * 5), surfY);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "source-over";
        snow(x, 31, Math.round(W * H * 0.0014), t, W, H, sink * depthPx * 0.6, hex("#b0d8e8"), 0.5);
        // 지나가는 물고기 떼 (얕은 곳)
        for (let i = 0; i < 12; i++) {
          const fx = W + 20 - ((tt * 40 + i * 19) % (W + 60));
          const fy = H * 0.7 - sink * H * 1.2 + Math.sin(i * 2.3) * 16 + (i % 4) * 4;
          if (fy < -10 || fy > H + 10) continue;
          stamp(x, fish, fx, fy, 0, -1, 1);
        }
        // 깊은 곳 해파리 (빛)
        const jy = H * 1.3 - sink * H * 0.9;
        if (jy < H + 20) {
          const jx = W * 0.22 + Math.sin(t) * 4;
          x.globalCompositeOperation = "lighter";
          stamp(x, jellyGlow, jx, jy + 4);
          x.globalCompositeOperation = "source-over";
          stamp(x, jelly, jx, jy + Math.sin(t * 3) * 2, 0, 1, 1 + Math.sin(t * 6) * 0.08);
        }
        // 잠수부 (가운데에서 천천히 가라앉는다 — 2배 크기)
        const dsc = U > 260 ? 3 : 2;
        const dxp = W * 0.5 + Math.sin(t * 1.3) * 3;
        const dyp = H * 0.4 + eOut(seg(tt, 0, 0.6)) * H * 0.08 - (1 - eOut(seg(tt, 0, 0.45))) * H * 0.3;
        const ang = (1 - eOut(seg(tt, 0, 0.5))) * 2.6 + Math.sin(t * 1.7) * 0.06;
        // 산소 줄 (헬멧 뒤 → 위로, 살짝 출렁)
        const hx = dxp - 5 * dsc;
        const hy = dyp - 7 * dsc;
        x.lineWidth = dsc;
        x.strokeStyle = "rgb(30,30,38)";
        x.beginPath();
        x.moveTo(hx, hy);
        x.bezierCurveTo(hx - U * 0.15, hy - H * 0.15 + Math.sin(t * 2) * 6, hx - U * 0.02 + Math.sin(t * 1.4) * 10, -H * 0.1, hx - U * 0.12, -10);
        x.stroke();
        x.lineWidth = 1;
        x.strokeStyle = "rgba(140,150,170,0.7)";
        x.beginPath();
        x.moveTo(hx + 1, hy);
        x.bezierCurveTo(hx - U * 0.15 + 1, hy - H * 0.15 + Math.sin(t * 2) * 6, hx - U * 0.02 + Math.sin(t * 1.4) * 10 + 1, -H * 0.1, hx - U * 0.12 + 1, -10);
        x.stroke();
                // 헬멧 등 (어두워지면 켜진다)
        const lampOn = seg(t, 2.0, 2.3);
        if (lampOn > 0) {
          x.globalCompositeOperation = "lighter";
          x.globalAlpha = lampOn * (0.9 + Math.sin(t * 17) * 0.05);
          stamp(x, lamp, dxp + 2 * dsc, dyp - 4 * dsc, 0.9 + Math.sin(t * 0.9) * 0.1, 1, 1, 0, 0.5);
          x.globalAlpha = 1;
          x.globalCompositeOperation = "source-over";
        }
        const pose = Math.floor(t * 3) % 2 ? "float0" : "float1";
        stamp(x, diverImg(pose), dxp, dyp, ang, dsc, dsc);
        if (lampOn > 0) {
          x.globalCompositeOperation = "lighter";
          stamp(x, lampGlow, dxp + 2 * dsc, dyp - 4 * dsc);
          x.globalCompositeOperation = "source-over";
        }
        // 헬멧 숨 거품: 늘 조금 + 날숨(2.65~3.45)에 한 무더기
        bubbleField(x, 51, 6, tt, { x: hx - 3, y: 0, w: 6, h: hy }, { speed: 36, rMax: 1, wob: 2 });
        const ex = seg(t, 2.65, 3.45);
        if (ex > 0) {
          const r = rng(52);
          for (let i = 0; i < 22; i++) {
            const born = 2.65 + r() * 0.75;
            const age = t - born;
            const rr = Math.floor(r() * 4);
            const ox = (r() - 0.5) * 8;
            if (age < 0) continue;
            bubble(x, hx + ox + Math.sin(age * 9 + i) * 3, hy - age * (55 + rr * 12), rr);
          }
        }
        // 들숨 (1.55~2.55) — 앞 유리에 김이 살짝
        const inh = Math.sin(seg(t, 1.55, 2.55) * Math.PI);
        if (inh > 0.05) {
          x.globalAlpha = inh * 0.5;
          rect(x, dxp + 1 * dsc, dyp - 9 * dsc, 3 * dsc, 2 * dsc, hex("#d8f0ff"));
          x.globalAlpha = 1;
        }
        // 어두워지는 가장자리
        x.globalAlpha = 0.35 + sink * 0.6;
        x.drawImage(vig, Math.round(W / 2 - vig.width / 2), Math.round(H / 2 - vig.height / 2));
        x.globalAlpha = 1;
        // 깊이 숫자 (0m부터)
        const m = Math.floor(eIn(k) * 3.99);
        const label = `${m}m`;
        const sc = U > 260 ? 4 : 3;
        const lw = pxTextW(label, sc);
        const lx = Math.round(W - lw - U * 0.08);
        const ly = Math.round(H * 0.5 - 2.5 * sc);
        // 눈금자
        for (let i = -6; i <= 6; i++) {
          const yy = Math.round(H * 0.5 + i * 8 + ((sink * depthPx * 0.25) % 8));
          rect(x, lx - 10, yy, i % 2 ? 3 : 6, 1, "rgba(200,235,250,0.55)");
        }
        rect(x, lx - 12, Math.round(H * 0.5), 2, 1, hex("#ffe8a0"));
        pxText(x, label, lx + 1, ly + 1, sc, hex("#04101e"));
        pxText(x, label, lx, ly, sc, hex("#e8f8ff"));
        // 첨벙 직후 흰 물보라에서 시작
        fill(x, W, H, hex("#e8f8ff"), (1 - eOut(seg(tt, 0, 0.35))) * 0.9);
        bubbleField(x, 53, 30, tt, { x: 0, y: 0, w: W, h: H * 1.3 }, { speed: 90, rMax: 3, life: 0.2 });
        fill(x, W, H, hex("#000000"), seg(t, DUR - 0.18, DUR));
      }
    },
  };
}
