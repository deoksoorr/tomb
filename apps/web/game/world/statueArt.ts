import { DIR, itemById } from "@tomb/protocol";
import type { StatueSlot } from "@/lib/statue/rules";
import { avatarFrame } from "../assets/manifest";
import { AV_H, AV_W, avatarColorSpec, buildAvatarSheet, faceAnchor } from "../sprites/avatarCore";

// 12/7 기부 동상 그림 (Phaser 없이 — 게임 광장(StatuePlaza)과 「포인트 소각 레이스」 창 미리보기가 같이 쓴다)

/** 동상 한 명 (이름·점수·몸·옷·손에 든 것). color = 아바타 색 표기 (염색 포함 — avatarColorSpec) */
export type StatueEntry = { name: string; score: number; color: string; look: string[]; body: string };

/** 서버 판 한 칸 → 동상 그림 입력 */
export const statueEntryOf = (s: StatueSlot): StatueEntry => ({ name: s.name, score: s.score, color: avatarColorSpec(s.look.color, s.look.dye), look: s.look.look, body: s.look.body });

export type C2 = CanvasRenderingContext2D;

export const METAL: Record<1 | 2 | 3, string[]> = {
  1: ["#2a1804", "#5b390a", "#8f5f12", "#c48a1e", "#e6b43c", "#f8da7c", "#fff6d2"],
  2: ["#1b2029", "#38414d", "#5b6676", "#8590a0", "#b2bdca", "#dbe3ec", "#ffffff"],
  3: ["#221208", "#4a2712", "#743f1e", "#9c5b2b", "#c27c43", "#dea272", "#f4cda6"],
};
/** 받침 테 (그림자·바탕·빛) */
export const TRIM: Record<1 | 2 | 3, [string, string, string]> = {
  1: ["#7a4e0e", "#d9a332", "#fff0a8"],
  2: ["#59616e", "#b4bdc9", "#ffffff"],
  3: ["#5e3216", "#b06c38", "#eab07a"],
};
export const STONE = { dk2: "#323844", dk: "#46505e", mid: "#606b7b", lt: "#7a8596", top: "#8d98a8", hi: "#a9b3c2" };
export const SNOW = { w: "#f4f8ff", s: "#d6e2f0", d: "#b4c4d8", ice: "#cfe8ff" };
export const PLATE = { bg: "#161b26", bg2: "#222a38" };

export function canvas(w: number, h: number): [HTMLCanvasElement, C2] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  return [c, x];
}
export const px = (x: C2, c: string, a: number, b: number, w = 1, h = 1) => {
  x.fillStyle = c;
  x.fillRect(Math.round(a), Math.round(b), w, h);
};
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// ── 동상 (아바타 앞모습 → 1배 도트로 다시 그린 조각상) ──
// 12/7 운영자 「픽셀만 키우면 큰 네모 덩어리」 → 정수 배로 늘리지 않는다. 맵과 같은 1배 도트로 새로 굽는다:
//  1) 앞모습 한 장(20×28)을 Scale2x 세 번(8배)으로 매끈하게 키운 뒤, 목표 키(figH)에 맞춰 1배 도트로 다시 뽑는다 (계단 대신 부드러운 실루엣·옷 경계)
//  2) 실루엣 안쪽 거리로 둥근 높이를 만들고 왼쪽 위 빛으로 명암 (금속은 6~7단계 + 2×2 디더링), 원래 옷·얼굴 밝기를 조금 섞어 코디 모양이 읽히게
//  3) 바깥 1px 윤곽 · 안쪽 옷 경계 선(주름·장식) · 위·왼쪽 가장자리 하이라이트 · 반짝 점 · 머리·어깨 위 눈
//  4) 1위는 1배 도트로 그린 세공 왕관(15×10)
// 코디가 바뀔 때만 다시 굽는다 (텍스처 키 = 코디).

type RGBA = Uint32Array;

/** Scale2x (EPX) 한 번: 같은 색끼리 대각선을 매끈하게 */
function scale2x(src: RGBA, w: number, h: number): RGBA {
  const out = new Uint32Array(w * 2 * h * 2);
  const at = (x: number, y: number) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const P = at(x, y);
      const A = at(x, y - 1);
      const B = at(x + 1, y);
      const C = at(x - 1, y);
      const D = at(x, y + 1);
      let p1 = P;
      let p2 = P;
      let p3 = P;
      let p4 = P;
      if (C === A && C !== D && A !== B) p1 = A;
      if (A === B && A !== C && B !== D) p2 = B;
      if (D === C && D !== B && C !== A) p3 = C;
      if (B === D && B !== A && D !== C) p4 = D;
      const o = y * 2 * w * 2 + x * 2;
      out[o] = p1;
      out[o + 1] = p2;
      out[o + w * 2] = p3;
      out[o + w * 2 + 1] = p4;
    }
  return out;
}

const BAYER = [0, 2, 3, 1];
const lumOf = (c: number) => (0.299 * ((c >>> 24) & 255) + 0.587 * ((c >>> 16) & 255) + 0.114 * ((c >>> 8) & 255)) / 255;
const alphaOf = (c: number) => c & 255;

/** 1위 왕관 15×10 (. 빈칸 · o 테 · 1~5 금 명암 · r 루비 · b 사파이어 · w 빛) */
const CROWN2 = [
  "..o....o....o..",
  ".o5o..o5o..o5o.",
  ".o4o..o4o..o4o.",
  "o545oo545oo545o",
  "o4344434443434o",
  "o3333333333333o",
  "o5w5r55b55r5w5o",
  "o2313r313b3132o",
  "o1111111111111o",
  ".ooooooooooooo.",
];
const CROWN_C: Record<string, string> = { o: "#3a2204", "1": "#6e470c", "2": "#9c6a14", "3": "#c99428", "4": "#e8bd48", "5": "#fbe28a", w: "#fffbe8", r: "#d8283e", b: "#2f6fd8" };

/** 동상에 남기는 코디: 옷(back) · 손(hand) */
export function statueLook(look: readonly string[]): string[] {
  return look.filter((id) => {
    const slot = itemById(id)?.slot;
    return slot === "back" || slot === "hand";
  });
}

export function statueCanvas(e: StatueEntry, rank: 1 | 2 | 3, figH: number): { canvas: HTMLCanvasElement; footY: number; headTop: number } {
  // 12/7 운영자: 동상엔 기본 몸 + 옷(몸통) + 손에 든 소품만 (모자·목·오라·펫·발자국·이름 꾸미기는 빼고, 1위 왕관은 동상 장식)
  const sheet = buildAvatarSheet(e.color, statueLook(e.look), e.body);
  const fr = avatarFrame("idle", DIR.down);
  const [sc0, scx] = canvas(AV_W, AV_H);
  scx.drawImage(sheet, (fr % 28) * AV_W, 0, AV_W, AV_H, 0, 0, AV_W, AV_H);
  const id = scx.getImageData(0, 0, AV_W, AV_H).data;
  void sc0;
  let src: RGBA = new Uint32Array(AV_W * AV_H);
  let top = AV_H;
  for (let i = 0; i < AV_W * AV_H; i++) {
    const a = id[i * 4 + 3] >= 60 ? 255 : 0;
    src[i] = a ? ((id[i * 4] << 24) | (id[i * 4 + 1] << 16) | (id[i * 4 + 2] << 8) | 255) >>> 0 : 0;
    if (a) top = Math.min(top, Math.floor(i / AV_W));
  }
  // 1) 매끈하게 8배 → 목표 키로 다시 뽑기
  let w = AV_W;
  let h = AV_H;
  for (let k = 0; k < 3; k++) {
    src = scale2x(src, w, h);
    w *= 2;
    h *= 2;
  }
  const artH = AV_H - top; // 머리 꼭대기 ~ 발바닥 (원래 칸)
  const f = figH / artH;
  const W = Math.round(AV_W * f) + 2;
  const H = Math.round(artH * f) + 1;
  const crownH = rank === 1 ? 8 : 0;
  const PADT = crownH + 2;
  const N = W * H;
  const col = new Uint32Array(N);
  const op = new Uint8Array(N);
  const ox = (W - AV_W * f) / 2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // 칸 가운데를 8배 그림에서 집는다 + 4점 덮임으로 가장자리 판정
      let cover = 0;
      let pick = 0;
      for (const [dx, dy] of [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.3, 0.7],
        [0.7, 0.7],
      ]) {
        const sx = Math.floor(((x + dx - ox) / f) * 8);
        const sy = Math.floor(((y + dy) / f + top) * 8);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const c = src[sy * w + sx];
        if (alphaOf(c)) {
          cover++;
          pick = c;
        }
      }
      const sx = Math.floor(((x + 0.5 - ox) / f) * 8);
      const sy = Math.floor(((y + 0.5) / f + top) * 8);
      const cc = sx >= 0 && sy >= 0 && sx < w && sy < h ? src[sy * w + sx] : 0;
      if (cover >= 2) {
        op[y * W + x] = 1;
        col[y * W + x] = alphaOf(cc) ? cc : pick;
      }
    }
  // 1.5) 윤곽 정리: 혼자 튀어나온 점·한 칸 패인 홈을 메워 윗선(머리·귀)을 1px 매끈하게
  for (let pass = 0; pass < 2; pass++)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const nb = (xx: number, yy: number) => (xx >= 0 && yy >= 0 && xx < W && yy < H && op[yy * W + xx] ? 1 : 0);
        const n4 = nb(x - 1, y) + nb(x + 1, y) + nb(x, y - 1) + nb(x, y + 1);
        if (op[i] && n4 <= 1) op[i] = 0;
        else if (!op[i] && n4 >= 3) {
          op[i] = 1;
          col[i] = col[y * W + Math.max(0, x - 1)] || col[(y + 1 < H ? y + 1 : y) * W + x] || col[y * W + Math.min(W - 1, x + 1)];
        }
      }
  // 2) 실루엣 안쪽 거리 → 둥근 높이 → 빛
  const INF = 1e9;
  const dist = new Float32Array(N).fill(INF);
  for (let i = 0; i < N; i++) if (!op[i]) dist[i] = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!op[i]) continue;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) dist[i] = 1;
    }
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!op[i]) continue;
        let d = dist[i];
        if (x > 0) d = Math.min(d, dist[i - 1] + 1);
        if (y > 0) d = Math.min(d, dist[i - W] + 1);
        if (x > 0 && y > 0) d = Math.min(d, dist[i - W - 1] + 1.41);
        if (x < W - 1 && y > 0) d = Math.min(d, dist[i - W + 1] + 1.41);
        dist[i] = d;
      }
    for (let y = H - 1; y >= 0; y--)
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x;
        if (!op[i]) continue;
        let d = dist[i];
        if (x < W - 1) d = Math.min(d, dist[i + 1] + 1);
        if (y < H - 1) d = Math.min(d, dist[i + W] + 1);
        if (x < W - 1 && y < H - 1) d = Math.min(d, dist[i + W + 1] + 1.41);
        if (x > 0 && y < H - 1) d = Math.min(d, dist[i + W - 1] + 1.41);
        dist[i] = d;
      }
  }
  const R = Math.max(3, W * 0.2);
  const hgt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    const d = Math.min(dist[y * W + x], R) / R;
    return Math.sqrt(Math.max(0, 1 - (1 - d) * (1 - d)));
  };
  // 원래 옷·얼굴 밝기 (코디 무늬가 읽히게) — 몸 전체 범위로 늘린다
  let lo = 1;
  let hi = 0;
  for (let i = 0; i < N; i++)
    if (op[i]) {
      const L = lumOf(col[i]);
      if (L > 0.12) {
        lo = Math.min(lo, L);
        hi = Math.max(hi, L);
      }
    }
  const pal = METAL[rank];
  const n = pal.length;
  const tone = new Float32Array(N);
  const edgeOut = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || !op[y * W + x];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!op[i]) continue;
      const gx = hgt(x + 1, y) - hgt(x - 1, y);
      const gy = hgt(x, y + 1) - hgt(x, y - 1);
      // 바깥을 보는 면 = -기울기. 빛은 왼쪽 위에서
      const lit = Math.max(0, Math.min(1, 0.5 + 1.1 * (gx * 0.6 + gy * 0.75)));
      const L = lumOf(col[i]);
      let t: number;
      if (L <= 0.16) {
        // 원래 어두운 곳 (얼굴 구멍·눈·안쪽 윤곽): 가장자리는 1px 조각 선, 안쪽은 움푹 들어간 그늘
        const dark = (xx: number, yy: number) => !edgeOut(xx, yy) && lumOf(col[yy * W + xx]) <= 0.16;
        const inner = dark(x - 1, y) && dark(x + 1, y) && dark(x, y - 1) && dark(x, y + 1);
        t = inner ? 0.2 + 0.12 * lit : -1;
      } else {
        const r = hi > lo ? (L - lo) / (hi - lo) : 0.5;
        t = 0.06 + 0.48 * lit + 0.44 * r + (1 - y / H) * 0.06;
        // 옷·장식 경계 = 조각 선 (어두운 쪽에 1px, 아주 진하지 않게)
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ]) {
          const xx = x + dx;
          const yy = y + dy;
          if (edgeOut(xx, yy)) continue;
          const L2 = lumOf(col[yy * W + xx]);
          if (L2 > 0.16 && Math.abs(L2 - L) > 0.12 && L < L2) {
            t -= 0.16;
            break;
          }
        }
      }
      tone[i] = t;
    }
  // 3) 색: 윤곽 · 가장자리 빛 · 디더링 · 반짝
  const [out, oc] = canvas(W, H + PADT);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!op[i]) continue;
      let c: string;
      if (edgeOut(x - 1, y) || edgeOut(x + 1, y) || edgeOut(x, y - 1) || edgeOut(x, y + 1)) c = pal[0];
      else {
        let t = tone[i];
        if (edgeOut(x - 1, y - 1) || (x > 1 && edgeOut(x - 2, y)) || (y > 1 && edgeOut(x, y - 2))) {
          if (edgeOut(x - 2, y) || edgeOut(x, y - 2)) t += 0.22;
        }
        const nearEdge = dist[i] <= 2.5;
        const v = t * (n - 1) + (nearEdge ? 0 : (BAYER[(y % 2) * 2 + (x % 2)] / 4 - 0.375) * 0.18);
        let k = t < 0 ? 0 : Math.max(1, Math.min(n - 1, Math.round(v)));
        if (t > 0.97) k = n - 1;
        c = pal[k];
      }
      px(oc, c, x, y + PADT);
    }
  // 눈: 정수리·어깨처럼 위가 평평한 곳 윗줄에 쌓인다 (가파른 옆면은 빼고)
  const colTop: number[] = [];
  for (let x = 0; x < W; x++) {
    let t = -1;
    for (let y = 0; y < H; y++)
      if (op[y * W + x]) {
        t = y;
        break;
      }
    colTop.push(t);
  }
  for (let x = 1; x < W - 1; x++) {
    const t = colTop[x];
    if (t < 0) continue;
    const l = colTop[x - 1];
    const r = colTop[x + 1];
    if (l < 0 || r < 0 || Math.abs(l - t) > 1 || Math.abs(r - t) > 1) continue;
    px(oc, SNOW.w, x, t + PADT);
    if (op[(t + 1) * W + x] && hash(x * 3.7 + rank) > 0.35) px(oc, SNOW.s, x, t + 1 + PADT);
  }
  // 4) 왕관
  let ht = H;
  for (let x = 0; x < W; x++) if (colTop[x] >= 0) ht = Math.min(ht, colTop[x]);
  if (rank === 1) {
    // 머리 가운데 = 몸 모양의 얼굴 기준점(faceAnchor — 이름표·날개와 같은 값)을 같은 배율로. 그 기둥의 맨 윗줄에 얹는다
    const fa = faceAnchor(e.body, "down");
    const cx = Math.round(ox + (AV_W / 2 + fa.dx) * f);
    let hy = H;
    for (let x = cx - 3; x <= cx + 3; x++) if (x >= 0 && x < W && colTop[x] >= 0) hy = Math.min(hy, colTop[x]);
    const x0 = cx - 7;
    const y0 = hy + PADT - 8;
    CROWN2.forEach((row, ry) =>
      [...row].forEach((ch, rx) => {
        if (ch !== ".") px(oc, CROWN_C[ch], x0 + rx, y0 + ry);
      }),
    );
  }
  return { canvas: out, footY: H - 1 + PADT, headTop: rank === 1 ? ht + PADT - 8 : ht + PADT };
}

const previewCache = new Map<string, { url: string; w: number; h: number }>();
/** 창 미리보기: 동상 그림 dataURL + 크기 (같은 코디·등수·키면 캐시) */
export function statuePreview(e: StatueEntry, rank: 1 | 2 | 3, figH: number): { url: string; w: number; h: number } {
  const k = `${rank}|${figH}|${e.color}|${e.body}|${statueLook(e.look).join(",")}`;
  const hit = previewCache.get(k);
  if (hit) return hit;
  const c = statueCanvas(e, rank, figH).canvas;
  const v = { url: c.toDataURL("image/png"), w: c.width, h: c.height };
  previewCache.set(k, v);
  return v;
}
