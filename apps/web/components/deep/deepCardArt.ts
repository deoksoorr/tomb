import type { DeepZoneId } from "@/lib/deep/rules";

// 12/5 심해 행선지 카드 그림 (시안 select — 코드로 그린 픽셀 장면, 처음 볼 때 한 번 그려 모듈에 담아 둔다).
// 유람선: 기울어진 배와 빛줄기 · 산호 미로: 알록달록 산호 숲과 가운데 빛 · 심해 잠수: 어둠 속 놋쇠 잠수종 · 결재권자: 붉은 해구 (잠기면 자물쇠)

const W = 240;
const H = 110;
const cache = new Map<string, string>();

type C = CanvasRenderingContext2D;
const R = (c: C, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
const hash = (i: number, s: number) => {
  const n = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function grad(c: C, a: string, b: string) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
function rays(c: C, a: number) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const x = 20 + i * 60 + hash(i, 2) * 20;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgba(200,240,255,${a})`);
    g.addColorStop(1, "rgba(200,240,255,0)");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 18, 0);
    c.lineTo(x + 48, H);
    c.lineTo(x + 28, H);
    c.closePath();
    c.fill();
  }
  c.restore();
}

function ship(c: C) {
  grad(c, "#1a4a6a", "#061424");
  rays(c, 0.12);
  // 기울어진 배 (오른쪽이 가라앉음)
  c.save();
  c.translate(120, 66);
  c.rotate(0.12);
  R(c, -96, 0, 192, 18, "#2a3440");
  R(c, -96, 14, 192, 4, "#a8302a");
  R(c, -60, -18, 110, 18, "#34404c");
  R(c, -30, -32, 50, 14, "#3a4652");
  R(c, 18, -46, 10, 16, "#a8302a");
  for (let i = 0; i < 9; i++) R(c, -84 + i * 20, 6, 4, 4, i % 3 ? "#e8c860" : "#5a6a3a");
  for (let i = 0; i < 4; i++) R(c, -50 + i * 26, -12, 6, 5, "#c8b060");
  c.restore();
  R(c, 0, H - 6, W, 6, "#3ab8d8");
  for (let i = 0; i < 12; i++) {
    const x = 6 + i * 20 + hash(i, 1) * 8;
    for (let t = 0; t < 10; t++) R(c, x + Math.round(Math.sin(t * 0.8 + i) * 2), H - 6 - t * 1.6, 2, 2, "#2a8a5a");
  }
  // 붉은 비상등
  c.fillStyle = "rgba(255,80,60,0.45)";
  c.beginPath();
  c.arc(150, 54, 14, 0, Math.PI * 2);
  c.fill();
}

function coral(c: C) {
  // 12/5 산호 미로 (시안 maze.mp4): 청록 물 · 빛줄기 · 연둣빛 모래 · 보랏빛 산호초 둔덕 위 알록달록 산호 · 가운데 소라 등대 빛
  grad(c, "#2a9a98", "#6a9a7a");
  rays(c, 0.22);
  R(c, 0, 66, W, H - 66, "#8eaa8e");
  for (let i = 0; i < 26; i++) {
    const x = hash(i, 11) * W;
    const y = 70 + hash(i, 12) * 36;
    R(c, x, y, 8 + hash(i, 13) * 8, 1, "rgba(200,230,200,0.55)");
  }
  const cols = ["#ff7aa8", "#ffa040", "#ffd84a", "#48d0c0", "#a46ae8", "#5a9af0", "#ff5a6a", "#86e070"];
  const reef = (x0: number, x1: number, top: number) => {
    R(c, x0, top, x1 - x0, H - top, "#2e2148");
    R(c, x0, top + 14, x1 - x0, H - top - 14, "#3c2a60");
    for (let i = 0; i < (x1 - x0) * 0.9; i++) {
      const x = x0 + hash(i + x0, 21) * (x1 - x0);
      const y = top - 2 + hash(i + x0, 22) * 14;
      const r = 1 + Math.floor(hash(i + x0, 23) * 3);
      const col = cols[Math.floor(hash(i + x0, 24) * cols.length)];
      R(c, x - r, y - r, r * 2, r * 2, col);
      R(c, x - r + 1, y - r, 1, 1, "#ffffff");
    }
    // 가지 산호
    for (let i = 0; i < (x1 - x0) / 12; i++) {
      const x = x0 + 4 + hash(i + x0, 25) * (x1 - x0 - 8);
      const col = cols[Math.floor(hash(i + x0, 26) * cols.length)];
      const h = 10 + hash(i + x0, 27) * 14;
      R(c, x, top - h, 2, h, col);
      R(c, x - 4, top - h * 0.7, 4, 1, col);
      R(c, x - 4, top - h * 0.7 - 5, 1, 5, col);
      R(c, x + 2, top - h * 0.5, 4, 1, col);
      R(c, x + 5, top - h * 0.5 - 6, 1, 6, col);
    }
  };
  reef(0, 70, 50);
  reef(176, W, 44);
  reef(96, 140, 92);
  // 소라 등대 + 빛
  const g = c.createRadialGradient(150, 62, 2, 150, 62, 44);
  g.addColorStop(0, "rgba(255,248,200,0.9)");
  g.addColorStop(1, "rgba(255,240,160,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  R(c, 147, 0, 6, 66, "rgba(255,250,210,0.35)");
  c.strokeStyle = "#ffd84a";
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(150, 82, 26, 9, 0, 0, Math.PI * 2);
  c.stroke();
  for (let y = 64; y < 82; y++) {
    const w = Math.round(1 + (y - 64) * 0.36);
    R(c, 150 - w, y, w * 2 + 1, 1, (y >> 1) % 2 ? "#f2d8c0" : "#e8a8a0");
  }
  R(c, 148, 60, 5, 4, "#fff2a0");
  // 작은 물고기 떼
  for (let i = 0; i < 9; i++) R(c, 30 + (i % 3) * 8 + hash(i, 31) * 3, 16 + Math.floor(i / 3) * 5, 4, 1, "#d8e8f0");
  R(c, 0, H - 4, W, 4, "#f06a8a");
}

function dive(c: C) {
  grad(c, "#0e2a52", "#02060e");
  for (let i = 0; i < 40; i++) R(c, hash(i, 7) * W, hash(i, 8) * H, 1, 1, "rgba(200,230,255,0.6)");
  // 사슬 + 잠수종 + 빛
  R(c, 119, 0, 2, 26, "#8a8a98");
  const g = c.createRadialGradient(120, 50, 4, 120, 50, 46);
  g.addColorStop(0, "rgba(255,220,140,0.55)");
  g.addColorStop(1, "rgba(255,220,140,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#e0b058";
  c.beginPath();
  c.moveTo(104, 62);
  c.quadraticCurveTo(104, 26, 120, 26);
  c.quadraticCurveTo(136, 26, 136, 62);
  c.closePath();
  c.fill();
  R(c, 101, 60, 38, 5, "#8a5a26");
  c.fillStyle = "#9adcf0";
  c.beginPath();
  c.arc(120, 46, 6, 0, Math.PI * 2);
  c.fill();
  // 아래 초롱아귀 둘
  for (const [x, y] of [
    [40, 84],
    [196, 90],
  ]) {
    c.fillStyle = "rgba(255,230,140,0.8)";
    c.beginPath();
    c.arc(x, y - 10, 3, 0, Math.PI * 2);
    c.fill();
    R(c, x - 10, y - 4, 20, 9, "#2a3450");
  }
  R(c, 0, H - 4, W, 4, "#6a8af0");
}

function boss(c: C, locked: boolean) {
  grad(c, "#3a0a14", "#0a0206");
  const g = c.createRadialGradient(120, 60, 4, 120, 60, 80);
  g.addColorStop(0, "rgba(255,60,40,0.35)");
  g.addColorStop(1, "rgba(255,60,40,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  if (locked) {
    // 자물쇠
    R(c, 104, 40, 32, 26, "#e8c050");
    R(c, 104, 40, 32, 4, "#f6e0a0");
    c.strokeStyle = "#e8c050";
    c.lineWidth = 4;
    c.beginPath();
    c.arc(120, 40, 10, Math.PI, 0);
    c.stroke();
    R(c, 118, 50, 4, 8, "#5a3a10");
  } else {
    // 거대 아귀 실루엣 + 이마 초롱
    c.fillStyle = "#1a0a10";
    c.beginPath();
    c.ellipse(120, 78, 70, 34, 0, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 9; i++) R(c, 66 + i * 12, 78, 4, 7, "#f0e8d8");
    c.fillStyle = "rgba(255,230,140,0.9)";
    c.beginPath();
    c.arc(120, 26, 5, 0, Math.PI * 2);
    c.fill();
    R(c, 119, 30, 2, 18, "#6a5a4a");
  }
  // 「결재」 도장
  c.fillStyle = "rgba(200,40,40,0.85)";
  c.beginPath();
  c.arc(204, 26, 13, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#ffe8e0";
  c.font = '9px "Galmuri11", "Galmuri9", monospace';
  c.textAlign = "center";
  c.fillText("결재", 204, 30);
  R(c, 0, H - 4, W, 4, "#e84a3a");
}

/** 카드 그림 dataURL (브라우저에서만) */
export function deepCardArt(id: DeepZoneId, locked: boolean): string {
  const k = `${id}-${locked ? 1 : 0}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return "";
  c.imageSmoothingEnabled = false;
  if (id === "ship") ship(c);
  else if (id === "maze") coral(c);
  else if (id === "dive") dive(c);
  else boss(c, locked);
  if (locked && id !== "boss") {
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.fillRect(0, 0, W, H);
  }
  const u = cv.toDataURL();
  cache.set(k, u);
  return u;
}
