import * as Phaser from "phaser";
import { DIR } from "@tomb/protocol";
import { bridge } from "../bridge";
import type { StatueBoard } from "@/lib/statue/rules";
import { avatarFrame, ensureAvatarTexture } from "../assets/manifest";
import { DEPTH } from "../config";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { markCharTint } from "./charTint";
import type { Lighting } from "./Lighting";
import { RESIDENT_LABEL } from "./life/Residents";
import { canvas, hash, PLATE, px, SNOW, statueCanvas, statueEntryOf, STONE, TRIM, type C2, type StatueEntry } from "./statueArt";
import { pedestalFoot, roundRy, statueColliders, STATUE_NPC_NAME, statuePlan, type PedestalSpec, type StatuePlazaPlan } from "./statuePlazaLayout";

// 12/7 포인트 소각 상위 3명 동상 광장 (순위·코디는 서버 /api/statue — lib/statue/client가 bridge statue:board로 알려 준다. 바뀌면 동상만 다시 굽는다).
//  - 동상 = 그 사람의 지금 코디·몸(아바타 시트 앞모습 한 장)을 금속 색으로 바꿔 정수 배율로 키운 것 (1위 금 ×4 + 왕관 + 빛무리·반짝이, 2위 은 ×3, 3위 동 ×2)
//  - 머리·어깨 맨 윗줄엔 눈이 쌓인다. 받침대는 겨울 화강암 원통 + 등수 금속 메달·테 + 이름·점수 판 (+ 1위 가랜드)
//  - 동상 관리인 NPC (말 걸면 portal:statue → 「포인트 소각 레이스」 창). 화로 둘·화분·트리
//  - 깊이 = 받침 맨 아래 y: 동상 뒤로 걸어가면 가려진다. 충돌(받침 바닥 띠·화로·화분 굽)은 statuePlazaLayout.statueColliders (layout.staticColliders에도 들어가고, 몸 충돌 상자는 여기서 넣는다)

// ── 받침대 ──

/**
 * 12/7 소수 줌(폰 2.5·휠 줌)에서 반 픽셀 어긋나 도트가 들쭉날쭉해지지 않게: Phaser Image는 줌이 정수일 때만 꼭짓점을 반올림하니
 * 칭호 판(TitleView snapPlate)과 같이 이 그림들만 camera.roundPixels를 따라 왼쪽 위 꼭짓점을 반올림한다. 원점도 정수 픽셀로 둔다
 */
function snap<T extends Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>(img: T, ox = 0.5, oy = 1): T {
  img.setDisplayOrigin(Math.floor(img.width * ox), Math.round(img.height * oy));
  type Cam = { roundPixels: boolean; renderRoundPixels: boolean };
  type Draw = (this: unknown, renderer: unknown, src: unknown, camera: Cam, parent?: unknown) => void;
  const o = img as unknown as { renderWebGL?: Draw };
  const draw = o.renderWebGL;
  if (!draw) return img;
  o.renderWebGL = function (renderer, src, camera, parent) {
    const keep = camera.renderRoundPixels;
    camera.renderRoundPixels = camera.roundPixels;
    try {
      draw.call(this, renderer, src, camera, parent);
    } finally {
      camera.renderRoundPixels = keep;
    }
  };
  return img;
}

type PedArt = { canvas: HTMLCanvasElement; /** 판 가운데 (캔버스 안) */ plateX: number; plateY: number; plateW: number; plateH: number };

// 12/7 2차: 받침 = 아래 굽(3줄) · 몸통(13줄, 가운데 이름판) · 위 돌림띠(3줄) · 눈 쌓인 윗면. 겨울 화강암 6단계 + 반점·이음매, 등수 금속 메달·테
const G = ["#343b48", "#525c6c", "#6b7687", "#8691a2", "#a1abbb", "#c3cbd7"];
const G_TOP = "#b4bdca";

/** 가로 위치(0..1)에 따른 돌 명암 단계 (왼쪽 밝게, 오른쪽 그늘) + 반점 */
function stoneK(t: number, x: number, y: number): number {
  let k = t < 0.1 ? 4 : t < 0.22 ? 3.6 : t > 0.9 ? 1 : t > 0.78 ? 2 : 3;
  const n = hash(x * 13.1 + y * 7.7);
  if (n > 0.9) k -= 1;
  else if (n < 0.06) k += 1;
  return Math.max(0, Math.min(5, Math.round(k)));
}

/** 등수 메달 (돌림띠 가운데 박힌 금속 원판) */
function medal(c: C2, cx: number, cy: number, rank: 1 | 2 | 3): void {
  const t = TRIM[rank];
  px(c, t[0], cx - 3, cy - 1, 7, 3);
  px(c, t[0], cx - 2, cy - 2, 5, 5);
  px(c, t[1], cx - 2, cy - 1, 5, 3);
  px(c, t[1], cx - 1, cy - 2, 3, 5);
  px(c, t[2], cx - 1, cy - 1, 2, 1);
  px(c, t[0], cx, cy, 1, 1);
}

function plate(x: C2, x0: number, y0: number, w: number, h: number, trim: [string, string, string]): void {
  // 움푹 판 자리(돌 그늘) → 금속 테 → 검은 돌 판
  px(x, G[0], x0 - 2, y0 - 2, w + 4, h + 4);
  px(x, trim[0], x0 - 1, y0 - 1, w + 2, h + 2);
  px(x, trim[1], x0 - 1, y0 - 1, w + 2, 1);
  px(x, trim[1], x0 - 1, y0 - 1, 1, h + 2);
  px(x, trim[2], x0, y0 - 1, Math.max(2, Math.round(w * 0.3)), 1);
  px(x, PLATE.bg, x0, y0, w, h);
  px(x, PLATE.bg2, x0, y0, w, 1);
}

function garland(x: C2, bx: number, y: number, bw: number): void {
  const swags = bw > 50 ? 3 : 2;
  const sw = bw / swags;
  for (let s = 0; s < swags; s++)
    for (let k = 0; k <= sw; k++) {
      const gx = Math.round(bx + s * sw + k);
      const gy = y + Math.round(Math.sin((k / sw) * Math.PI) * 2);
      px(x, "#1f5a34", gx, gy, 1, 2);
      if (hash(gx) > 0.5) px(x, "#3e8a4e", gx, gy, 1, 1);
      if (hash(gx * 3) > 0.86) px(x, SNOW.w, gx, gy);
    }
  for (let s = 0; s <= swags; s++) {
    const gx = Math.round(bx + s * sw);
    px(x, "#c8202e", gx - 1, y, 2, 2);
    px(x, "#ff8a8a", gx - 1, y, 1, 1);
  }
}

const BASE = 3;
const CORN = 3;

/** 둥근 받침 (B 반원 광장): 굽·몸통·돌림띠를 원통으로 */
function pedestalRound(p: PedestalSpec): PedArt {
  const W = p.w + 4;
  const ryOf = roundRy;
  const H = p.h + ryOf(W) * 2 + 6;
  const [c, x] = canvas(W, H);
  const cx = W / 2;
  const drum = (w: number, yc: number, band: number, light: number, topFace: boolean) => {
    const a = w / 2;
    const ry = ryOf(w);
    for (let k = 0; k < w; k++) {
      const u = (k + 0.5 - a) / a;
      const e = Math.sqrt(Math.max(0, 1 - u * u)) * ry;
      const xx = Math.round(cx - a + k);
      const t = (u + 1) / 2;
      for (let yy = 0; yy < band; yy++) {
        let kk = stoneK(t, xx, yy) + light;
        if (yy === 0) kk += 1;
        if (yy === band - 1) kk -= 1;
        px(x, G[Math.max(0, Math.min(5, kk))], xx, Math.round(yc + e) + yy);
      }
      px(x, G[0], xx, Math.round(yc + e) + band - 1, 1, 1);
      if (topFace) {
        const top = Math.round(yc - e);
        const hh = Math.max(1, Math.round(2 * e));
        px(x, G_TOP, xx, top, 1, hh);
        px(x, SNOW.w, xx, top - (hash(k * 2.3) > 0.75 ? 1 : 0), 1, hh + (hash(k * 1.9) > 0.5 ? 1 : 0));
        if (hash(k * 6.1) > 0.75) px(x, SNOW.d, xx, Math.round(yc + e * 0.3));
        if (t > 0.7) px(x, SNOW.s, xx, top + hh - 1, 1, 1);
      }
    }
  };
  const yb = H - 1;
  const ryB = ryOf(W - 2);
  drum(W - 2, yb - BASE - ryB + 1, BASE, 0, false);
  const shaft = p.h - BASE - CORN;
  const sw = W - 6;
  const ryS = ryOf(sw);
  const ycS = yb - BASE - shaft - ryS + 1;
  drum(sw, ycS, shaft, 0, false);
  const ryC = ryOf(W);
  const ycC = ycS - CORN + (ryS - ryC);
  drum(W, ycC, CORN, 1, true);
  // 고드름 (돌림띠 아래)
  for (let k = 3; k < W - 3; k += 4 + Math.floor(hash(k) * 3)) {
    const u = (k + 0.5 - W / 2) / (W / 2);
    const e = Math.sqrt(Math.max(0, 1 - u * u)) * ryC;
    px(x, SNOW.ice, k, Math.round(ycC + e) + CORN, 1, 1 + Math.floor(hash(k * 9.1) * 2));
  }
  const pw = sw - 8;
  const ph = shaft - 2;
  const pxx = Math.round(cx - pw / 2);
  const pyy = Math.round(ycS + ryS) + 1;
  plate(x, pxx, pyy, pw, ph, TRIM[p.rank]);
  medal(x, Math.round(cx), Math.round(ycC + ryC) + 1, p.rank);
  if (p.rank === 1) {
    garland(x, 3, Math.round(ycC + ryC * 0.6) + 1, Math.round(cx) - 9);
    garland(x, Math.round(cx) + 6, Math.round(ycC + ryC * 0.6) + 1, Math.round(cx) - 9);
  }
  return { canvas: c, plateX: pxx + pw / 2, plateY: pyy + ph / 2, plateW: pw, plateH: ph };
}

// ── 바닥 ──

function floorArt(plan: StatuePlazaPlan): HTMLCanvasElement {
  // 반원 광장: 밝은 화강암 바퀴살 모자이크 + 얇은 금 고리 + 가장자리에 흩어진 눈 (무거운 검은 테 없이 광장 돌바닥에 스며들게)
  const f = plan.floor;
  const [c, x] = canvas(f.w, f.h);
  const a = f.w / 2;
  const b = f.h / 2;
  for (let yy = 0; yy < f.h; yy++)
    for (let xx = 0; xx < f.w; xx++) {
      const u = (xx + 0.5 - a) / a;
      const v = (yy + 0.5 - b) / b;
      const r = Math.sqrt(u * u + v * v);
      if (r > 1) continue;
      const ang = Math.atan2(v, u);
      const spoke = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 16);
      let cc = spoke % 2 ? "#8b95a5" : "#98a2b1";
      if (r > 0.94) cc = "#7d8797";
      else if (r > 0.84 && r <= 0.88) cc = r > 0.86 ? "#b8862a" : "#e0b850";
      else if (Math.abs(r - 0.5) < 0.03) cc = "#7d8797";
      px(x, cc, xx, yy);
      // 가장자리 눈: 바깥쪽일수록 많이, 덩어리지게
      const n = hash(Math.floor(xx / 2) * 3.1 + Math.floor(yy / 2) * 7.3);
      if (r > 0.9 && n > 0.35 + (1 - r) * 4) px(x, n > 0.7 ? SNOW.w : SNOW.s, xx, yy);
    }
  return c;
}

// ── 화로 · 화분 · 반짝이 ──

function brazierArt(): HTMLCanvasElement {
  const [c, x] = canvas(12, 22);
  // 돌 기둥
  px(x, STONE.mid, 3, 8, 6, 13);
  px(x, STONE.lt, 3, 8, 1, 13);
  px(x, STONE.dk, 8, 8, 1, 13);
  px(x, STONE.dk2, 2, 20, 8, 2);
  px(x, STONE.top, 2, 19, 8, 1);
  // 쇠 그릇
  px(x, "#2a2a30", 0, 4, 12, 4);
  px(x, "#4a4a54", 1, 4, 10, 1);
  px(x, "#d9a332", 0, 7, 12, 1);
  // 숯
  px(x, "#ff8a2a", 2, 3, 8, 1);
  px(x, "#ffd36a", 4, 3, 3, 1);
  // 눈 모자 (기둥 받침)
  px(x, SNOW.w, 2, 18, 8, 1);
  return c;
}

function flameFrames(): HTMLCanvasElement {
  const [c, x] = canvas(30, 12);
  const shapes = [
    [0, 2, 1, 3, 4, 3, 2, 1, 0, 0],
    [0, 1, 2, 4, 3, 4, 2, 1, 1, 0],
    [1, 2, 3, 3, 4, 2, 3, 1, 0, 0],
  ];
  shapes.forEach((s, i) => {
    for (let k = 0; k < 10; k++) {
      const h = s[k] * 2 + 2;
      for (let y = 0; y < h; y++) {
        const t = y / h;
        const cc = t < 0.35 ? "#fff2b0" : t < 0.7 ? "#ffb340" : "#e8542a";
        px(x, cc, i * 10 + k, 11 - y);
      }
    }
  });
  return c;
}

function potTree(): HTMLCanvasElement {
  const [c, x] = canvas(14, 24);
  // 화분
  px(x, "#8e1f2a", 3, 18, 8, 6);
  px(x, "#b52b38", 3, 18, 2, 6);
  px(x, "#d9a332", 2, 18, 10, 1);
  // 나무 (세 층)
  const tiers: [number, number, number][] = [
    [7, 12, 6],
    [7, 7, 5],
    [7, 3, 3],
  ];
  for (const [cx, cy, r] of tiers)
    for (let dy = 0; dy < 6; dy++) {
      const w = Math.round(((dy + 1) / 6) * r);
      px(x, "#1f5a34", cx - w, cy + dy, w * 2 + 1, 1);
      px(x, "#3e8a4e", cx - w, cy + dy, Math.max(1, w), 1);
      px(x, SNOW.w, cx - w, cy + dy, 1, 1);
    }
  for (const [bx, by, col] of [
    [5, 9, "#e2324a"],
    [9, 13, "#e6b43c"],
    [4, 15, "#3a7ee0"],
    [10, 8, "#e2324a"],
    [7, 16, "#e2324a"],
  ] as const)
    px(x, col, bx, by);
  px(x, "#ffe680", 6, 1, 3, 1);
  px(x, "#ffe680", 7, 0, 1, 3);
  return c;
}

function poinsettia(): HTMLCanvasElement {
  const [c, x] = canvas(12, 13);
  px(x, "#6a4a32", 3, 8, 6, 5);
  px(x, "#8a6646", 3, 8, 2, 5);
  px(x, "#d9a332", 2, 8, 8, 1);
  const leaves: [number, number][] = [
    [6, 2],
    [3, 4],
    [9, 4],
    [4, 7],
    [8, 7],
    [6, 5],
  ];
  for (const [lx, ly] of leaves) {
    px(x, "#c8202e", lx - 1, ly - 1, 3, 2);
    px(x, "#ff5a5a", lx - 1, ly - 1, 1, 1);
  }
  px(x, "#2f7a3e", 1, 6, 2, 1);
  px(x, "#2f7a3e", 9, 6, 2, 1);
  px(x, "#ffe680", 6, 5);
  return c;
}

/** 밤 스포트라이트: 아래(받침 윗면)에서 위로 퍼지며 옅어지는 빛 기둥 (흰색 — 등수 색은 tint) */
function coneArt(): HTMLCanvasElement {
  const W = 48;
  const H = 96;
  const [c, x] = canvas(W, H);
  const id = x.createImageData(W, H);
  for (let yy = 0; yy < H; yy++) {
    const up = 1 - yy / (H - 1); // 0 아래 → 1 위
    const half = W * (0.22 + 0.28 * up);
    const fall = Math.pow(1 - up, 0.9) * (0.35 + 0.65 * Math.min(1, (1 - up) * 6));
    for (let xx = 0; xx < W; xx++) {
      const d = Math.abs(xx + 0.5 - W / 2) / half;
      if (d >= 1) continue;
      const a = fall * Math.pow(1 - d * d, 1.4);
      const i = (yy * W + xx) * 4;
      id.data[i] = 255;
      id.data[i + 1] = 255;
      id.data[i + 2] = 255;
      id.data[i + 3] = Math.round(255 * Math.min(1, a));
    }
  }
  x.putImageData(id, 0, 0);
  return c;
}

function sparkleArt(): HTMLCanvasElement {
  const [c, x] = canvas(7, 7);
  px(x, "#fff6d2", 3, 0, 1, 7);
  px(x, "#fff6d2", 0, 3, 7, 1);
  px(x, "#ffffff", 2, 2, 3, 3);
  return c;
}


function broomArt(): HTMLCanvasElement {
  const [c, x] = canvas(7, 24);
  px(x, "#8a5a32", 3, 0, 1, 16);
  px(x, "#b07a46", 3, 0, 1, 6);
  px(x, "#c8202e", 2, 14, 3, 2);
  for (let k = 0; k < 7; k++) px(x, k % 2 ? "#d9b26a" : "#b88f4a", k, 16, 1, 8 - Math.abs(k - 3));
  px(x, SNOW.w, 1, 16, 5, 1);
  return c;
}

function bucketArt(): HTMLCanvasElement {
  const [c, x] = canvas(12, 10);
  px(x, "#3a5f8a", 0, 4, 7, 6);
  px(x, "#5a86b8", 0, 4, 2, 6);
  px(x, "#22384f", 0, 4, 7, 1);
  px(x, "#cfe8ff", 1, 5, 5, 1);
  // 광택제 병
  px(x, "#e6b43c", 8, 2, 3, 8);
  px(x, "#fff0a8", 8, 2, 1, 8);
  px(x, "#c8202e", 8, 0, 3, 2);
  // 걸레
  px(x, "#f4f8ff", 2, 2, 4, 2);
  px(x, "#d6e2f0", 3, 3, 3, 1);
  return c;
}

/** 말풍선 (화면 px — 1/zoom으로 놓는다) */
function bubbleArt(text: string): HTMLCanvasElement {
  const font = '12px "Galmuri11", "Galmuri9", monospace';
  const [m, mc] = canvas(4, 4);
  mc.font = font;
  const tw = Math.ceil(mc.measureText(text).width);
  void m;
  const w = tw + 14;
  const h = 20;
  const [c, x] = canvas(w + 3, h + 8);
  px(x, "rgba(0,0,0,0.35)", 3, 3, w, h);
  px(x, "#120c10", 1, 0, w - 2, h);
  px(x, "#120c10", 0, 1, w, h - 2);
  px(x, "#fffaf0", 2, 1, w - 4, h - 2);
  px(x, "#fffaf0", 1, 2, w - 2, h - 4);
  const mx = Math.round(w / 2);
  px(x, "#120c10", mx - 4, h - 1, 9, 2);
  px(x, "#120c10", mx - 2, h + 1, 5, 2);
  px(x, "#120c10", mx, h + 3, 1, 2);
  px(x, "#fffaf0", mx - 3, h - 2, 7, 2);
  px(x, "#fffaf0", mx - 1, h, 3, 1);
  x.font = font;
  x.fillStyle = "#2a2026";
  x.textBaseline = "middle";
  x.fillText(text, 7, Math.round(h / 2) + 1);
  return c;
}

/** 스포트라이트·빛 웅덩이 색 */
const SPOT_TINT: Record<1 | 2 | 3, number> = { 1: 0xffcc66, 2: 0xd2e2ff, 3: 0xffb27a };

const NPC_LINES = ["오늘도 활활 태워 보시겠어요?", "왕좌는 매일 녹슬어요. 닦아 드릴까요?", "1위 코는 제가 아침마다 광내요.", "비둘기는 2위 동상만 좋아해요.", "태운 만큼 동상이 반짝여요. 진짜로.", "3위 분은 받침대가 좀 낮아서 서운하대요."];
/** 관리인 몸 (유령 망토 + 눈 털모자 + 빨간 목도리) */
const NPC_LOOK = { color: "#cfdbe8", look: ["q_hat_snow", "neck_scarf"], body: "sheet" } as const;

export type StatuePlazaDeps = {
  scene: Phaser.Scene;
  atlas: GlyphAtlas;
  reduced: boolean;
  darkness: () => number;
  player: () => { x: number; y: number } | null;
  /** 받침·동상·화로·화분·관리인 몸 충돌을 넣을 무리 (WorldMap.colliders — 점프로도 못 넘는다) */
  colliders: Phaser.Physics.Arcade.StaticGroup;
};

/** 이름판 글씨 한 쌍 (판 가운데·안쪽 크기 — 월드 px) */
type PlateText = { name: Phaser.GameObjects.BitmapText; score: Phaser.GameObjects.BitmapText; cx: number; cy: number; w: number; h: number };
/** 등수마다 판이 바뀌면 다시 만드는 것 (동상·빛무리·반짝이·글씨) */
type RankDyn = {
  objs: Phaser.GameObjects.GameObject[];
  glows: { img: Phaser.GameObjects.Image; day: number; night: number }[];
  night: { img: Phaser.GameObjects.Image; a: number }[];
  sparks: { img: Phaser.GameObjects.Image; x0: number; y0: number; w: number; h: number; t0: number; per: number }[];
  plate: PlateText | null;
};
type PedSlot = { p: PedestalSpec; art: PedArt; foot: number; plate: { cx: number; cy: number; w: number; h: number } };

/** 판 글씨 색 (1위 금 · 2위 은 · 3위 동, 빈 자리는 흐리게) */
const NAME_TINT: Record<1 | 2 | 3, number> = { 1: 0xffe08a, 2: 0xe6edf5, 3: 0xf0b888 };
const SCORE_TINT = 0xc8d2de;
const EMPTY_TINT = 0x8a94a4;

export class StatuePlaza {
  private readonly plan: StatuePlazaPlan;
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly glows: { img: Phaser.GameObjects.Image; day: number; night: number }[] = [];
  private readonly flames: Phaser.GameObjects.Sprite[] = [];
  private readonly npc: Phaser.GameObjects.Image;
  private readonly npcKey: string;
  private readonly label: Phaser.GameObjects.BitmapText;
  private bubble: Phaser.GameObjects.Image | null = null;
  private bubbleLine = -1;
  private zoom = 2;
  private plateScale = 0;
  /** 밤에만: 어둠 위에 더하는 빛 (받침 아래 빛 웅덩이·화로) */
  private readonly nightGlows: { img: Phaser.GameObjects.Image; a: number }[] = [];
  private readonly peds: PedSlot[] = [];
  private readonly dyn = new Map<1 | 2 | 3, RankDyn>();
  private sig = "";
  private readonly offBoard: () => void;

  constructor(private readonly d: StatuePlazaDeps) {
    this.plan = statuePlan()!;
    const s = d.scene;
    const plan = this.plan;
    // 바닥
    const f = plan.floor;
    this.add(snap(s.add.image(f.x, f.y, this.tex(`stp-floor-${plan.mode}`, floorArt(plan))), 0.5, 0.5).setDepth(DEPTH.decal + 3));
    this.hideProps();
    // 반짝이·빛무리 그림
    this.tex("stp-spark", sparkleArt());
    this.tex("stp-cone", coneArt());
    // 받침 + 이름판 자리 (동상·글씨는 판이 오면 apply가 만든다)
    for (const p of plan.pedestals) {
      const art = pedestalRound(p);
      const pk = this.tex(`stp-ped-${plan.mode}-${p.rank}`, art.canvas);
      this.add(snap(s.add.image(p.x, p.y, pk)).setDepth(p.y));
      const left = p.x - art.canvas.width / 2;
      const ptop = p.y - art.canvas.height;
      this.peds.push({ p, art, foot: pedestalFoot(p), plate: { cx: Math.round(left + art.plateX), cy: ptop + art.plateY, w: art.plateW - 2, h: art.plateH } });
      // 밤: 받침 아래 빛 웅덩이 (어둠 위에 더한다)
      const pool = s.add.image(p.x, p.y - 2, "fx-glow").setScale((p.w / 64) * 1.6, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.lights).setTint(SPOT_TINT[p.rank]).setAlpha(0);
      this.nightGlows.push({ img: pool, a: 0.3 });
      this.add(pool);
    }
    // 화로
    const bk = this.tex("stp-brazier", brazierArt());
    const fk = "stp-flame";
    if (!s.textures.exists(fk)) {
      const t = s.textures.addCanvas(fk, flameFrames())!;
      for (let i = 0; i < 3; i++) t.add(i, 0, i * 10, 0, 10, 12);
    }
    if (!s.anims.exists("stp-flame")) s.anims.create({ key: "stp-flame", frames: [0, 1, 2].map((i) => ({ key: fk, frame: i })), frameRate: d.reduced ? 3 : 8, repeat: -1 });
    for (const b of plan.braziers) {
      this.add(snap(s.add.image(b.x, b.y, bk)).setDepth(b.y));
      const fl = snap(s.add.sprite(b.x, b.y - 18, fk, 0)).setDepth(b.y + 0.1);
      fl.play({ key: "stp-flame", startFrame: Math.floor(hash(b.x) * 3) });
      this.flames.push(fl);
      this.add(fl);
      const g = s.add.image(b.x, b.y - 22, "fx-glow").setScale(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(b.y + 0.2);
      this.glows.push({ img: g, day: 0.15, night: 0.7 });
      this.add(g);
      // 밤: 횃불 빛 번짐 (어둠 위에)
      const ng = s.add.image(b.x, b.y - 20, "fx-glow").setScale(0.9).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb860).setDepth(DEPTH.lights).setAlpha(0);
      this.nightGlows.push({ img: ng, a: 0.55 });
      this.add(ng);
    }
    // 화분·트리
    const tk = this.tex("stp-pot-tree", potTree());
    const pk2 = this.tex("stp-pot-poin", poinsettia());
    for (const p of plan.pots) this.add(snap(s.add.image(p.x, p.y, p.kind === "tree" ? tk : pk2)).setDepth(p.y));
    // 관리인 NPC (+ 빗자루·광택제 양동이)
    const n = plan.npc;
    this.npcKey = ensureAvatarTexture(s, NPC_LOOK.color, [...NPC_LOOK.look], NPC_LOOK.body);
    this.npc = markCharTint(s.add.image(n.x, n.y, this.npcKey, avatarFrame("idle", DIR.down)).setOrigin(0.5, 27 / 28).setDepth(n.y));
    this.add(this.npc);
    this.add(markCharTint(s.add.image(n.x + 8, n.y + 1, this.tex("stp-broom", broomArt())).setOrigin(0.5, 1).setDepth(n.y + 0.5).setAngle(-8)));
    this.add(markCharTint(s.add.image(n.x - 11, n.y + 1, this.tex("stp-bucket", bucketArt())).setOrigin(0.5, 1).setDepth(n.y + 0.1)));
    d.atlas.ensure(STATUE_NPC_NAME);
    this.label = s.add.bitmapText(n.x, n.y - 21, FONT_KEY, STATUE_NPC_NAME, FONT_PX).setOrigin(0.5, 1).setTint(RESIDENT_LABEL).setDepth(DEPTH.labels - 1);
    this.add(this.label);
    // 12/7 충돌 (layout.staticColliders와 같은 상자 — 걷기 격자·주민 길찾기·새로고침 복원도 이것을 본다)
    for (const r of statueColliders()) {
      const z = s.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
      s.physics.add.existing(z, true);
      d.colliders.add(z);
      this.add(z);
    }
    // 동상: 지금 아는 판으로 (아직 없으면 빈 받침 + 「빈 자리」), 바뀌면 다시
    this.apply(bridge.last("statue:board") ?? null);
    this.offBoard = bridge.on("statue:board", (b) => this.apply(b));
  }

  private tex(key: string, c: HTMLCanvasElement): string {
    const t = this.d.scene.textures;
    if (t.exists(key)) t.remove(key);
    t.addCanvas(key, c);
    return key;
  }

  /** 판이 바뀌었다: 바뀐 등수만 동상·빛·글씨를 다시 만든다 */
  apply(board: StatueBoard | null): void {
    const entries: (StatueEntry | null)[] = [1, 2, 3].map((r) => {
      const slot = board?.top.find((t) => t.rank === r);
      return slot ? statueEntryOf(slot) : null;
    });
    const sig = JSON.stringify(entries);
    if (sig === this.sig) return;
    this.sig = sig;
    for (const ped of this.peds) {
      const e = entries[ped.p.rank - 1];
      const key = JSON.stringify(e);
      const cur = this.dyn.get(ped.p.rank) as (RankDyn & { key?: string }) | undefined;
      if (cur?.key === key) continue;
      this.clearRank(ped.p.rank);
      const next: RankDyn & { key?: string } = { ...this.buildRank(ped, e), key };
      this.dyn.set(ped.p.rank, next);
    }
    this.plateScale = 0;
    this.scaleLabels(1 / this.zoom);
  }

  private clearRank(rank: 1 | 2 | 3): void {
    const cur = this.dyn.get(rank);
    if (!cur) return;
    for (const o of cur.objs) o.destroy();
    this.dyn.delete(rank);
  }

  private buildRank(ped: PedSlot, e: StatueEntry | null): RankDyn {
    const s = this.d.scene;
    const { p, foot } = ped;
    const out: RankDyn = { objs: [], glows: [], night: [], sparks: [], plate: null };
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => (out.objs.push(o), o);
    // 이름판 글씨
    const pl = ped.plate;
    const name = e ? e.name : "빈 자리";
    const score = e ? `${e.score.toLocaleString("ko-KR")}P` : "불을 기다려요";
    this.d.atlas.ensure(name);
    this.d.atlas.ensure(score);
    const nameT = keep(s.add.bitmapText(pl.cx, Math.round(pl.cy), FONT_KEY, name, FONT_PX).setOrigin(0.5, 1).setTint(e ? NAME_TINT[p.rank] : EMPTY_TINT).setDepth(p.y + 0.3));
    const scoreT = keep(s.add.bitmapText(pl.cx, Math.round(pl.cy), FONT_KEY, score, FONT_PX).setOrigin(0.5, 0).setTint(e ? SCORE_TINT : EMPTY_TINT).setDepth(p.y + 0.3));
    out.plate = { name: nameT, score: scoreT, ...pl };
    if (!e) return out;
    // 동상 (코디가 바뀔 때만 다시 굽는다 — 텍스처 키는 등수마다 하나)
    const st = statueCanvas(e, p.rank, p.fig);
    const sk = `stp-statue-${p.rank}`;
    if (s.textures.exists(sk)) s.textures.remove(sk);
    s.textures.addCanvas(sk, st.canvas);
    keep(snap(s.add.image(p.x, foot, sk), 0.5, st.footY / st.canvas.height).setDepth(p.y + 0.2));
    const headY = foot - (st.footY - st.headTop);
    // 밤: 동상 둘레 은은한 빛 (어둠 위에 더한다)
    const k = p.rank === 1 ? 1 : p.rank === 2 ? 0.7 : 0.5;
    const ng = keep(s.add.image(p.x, headY + (foot - headY) * 0.5, "fx-glow").setScale(1.4 * k + 0.3, 1.7 * k + 0.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.lights).setAlpha(0));
    out.night.push({ img: ng, a: p.rank === 1 ? 0.12 : 0.07 });
    // 밤 스포트라이트: 받침 윗면에서 위로 (1위 금빛 강하게 · 2위 은빛 · 3위 동빛)
    const cone = keep(
      s.add
        .image(p.x, foot + 2, "stp-cone")
        .setOrigin(0.5, 1)
        .setScale((st.canvas.width * 1.5) / 48, ((foot - headY) * 1.25) / 96)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(SPOT_TINT[p.rank])
        .setDepth(DEPTH.lights)
        .setAlpha(0),
    );
    out.night.push({ img: cone, a: p.rank === 1 ? 0.3 : p.rank === 2 ? 0.2 : 0.22 });
    // 빛무리 (1위 크게, 2위 작게)
    const midY = headY + (foot - headY) * 0.45;
    if (p.rank !== 3) {
      const g = keep(
        s.add
          .image(p.x, midY, "fx-glow")
          .setScale(p.rank === 1 ? 1.5 : 1, p.rank === 1 ? 1.8 : 1.2)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(p.y - 0.3),
      );
      out.glows.push(p.rank === 1 ? { img: g, day: 0.32, night: 0.45 } : { img: g, day: 0.12, night: 0.35 });
    }
    // 반짝이: 1위 7개 · 2위 3개 · 3위 1개
    const n = p.rank === 1 ? 7 : p.rank === 2 ? 3 : 1;
    const w = st.canvas.width * 0.7;
    for (let i = 0; i < n; i++) {
      const sp = keep(s.add.image(p.x, midY, "stp-spark").setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.lights + 1).setAlpha(0));
      out.sparks.push({ img: sp, x0: p.x - w / 2, y0: headY - 6, w, h: foot - headY + 4, t0: hash(i * 13 + p.rank) * 4000, per: 1600 + hash(i * 7 + p.rank) * 1400 });
    }
    return out;
  }

  /** 예전 놀이기구 자리 둘레 가을 소품(호박·낙엽)은 숨긴다 (동상 받침과 겹쳐 보이지 않게). 소품은 화면에 들어올 때 만들어져 가끔 다시 본다 */
  private hideProps(): void {
    const f = this.plan.floor;
    for (const o of this.d.scene.children.list as Phaser.GameObjects.Image[]) {
      const k = o.texture?.key ?? "";
      if (!o.visible || !/prop-(pumpkin|leaves)/.test(k)) continue;
      if (o.x > f.x - f.w / 2 - 10 && o.x < f.x + f.w / 2 + 10 && o.y > 540 && o.y < 660) o.setVisible(false);
    }
  }

  private add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  /**
   * 1/zoom 배율 글씨 (관리인 이름표·말풍선·이름판).
   * 12/7 운영자: 이름판 글씨는 정확히 2배 픽셀 (화면에서 글꼴 1px = 2×2px — 소수 배율이 아니라 도트가 또렷하다).
   * 판이 그 줌에서 2배 글씨(이름·점수 두 줄)를 담지 못하면(기본 줌 3·폰 2.5처럼 판이 작게 보일 때 — 1배로도 판이 꽉 찬다) 1배, 그래도 넓으면 그때만 줄인다.
   * 판 높이 13px 기준 2배는 줌 4부터 (2배 두 줄 잉크 ≈ 50px)
   */
  scaleLabels(sc: number): void {
    this.zoom = 1 / sc;
    if (sc !== this.plateScale) {
      this.plateScale = sc;
      const pad = this.d.atlas.inkPad;
      const plates = [...this.dyn.values()].flatMap((dn) => (dn.plate ? [dn.plate] : []));
      // 세 판이 같은 크기로 보이게 배율은 하나: 모든 판이 2배를 담으면 2배, 아니면 1배, 1배도 넓은 판만 그 판을 줄인다
      const ink = (t: Phaser.GameObjects.BitmapText, k: number) => t.displayHeight - (pad.top + pad.bottom) * k;
      const fits = (pl: PlateText, k: number) => {
        pl.name.setScale(k);
        pl.score.setScale(k);
        return pl.name.displayWidth <= pl.w && pl.score.displayWidth <= pl.w && ink(pl.name, k) + ink(pl.score, k) + k <= pl.h;
      };
      const k = plates.every((pl) => fits(pl, 2 * sc)) ? 2 * sc : sc;
      for (const pl of plates) {
        let kk = k;
        if (!fits(pl, kk)) {
          const wide = Math.max(pl.name.displayWidth, pl.score.displayWidth);
          if (wide > pl.w) kk = (k * pl.w) / wide;
          pl.name.setScale(kk);
          pl.score.setScale(kk);
        }
        // 두 줄 잉크를 판 가운데에 (사이 1 글꼴 px)
        const g = kk / 2;
        pl.name.setPosition(pl.cx, pl.cy - g + pad.bottom * kk);
        pl.score.setPosition(pl.cx, pl.cy + g - pad.top * kk);
      }
    }
    if (this.label.scaleX !== sc) this.label.setScale(sc);
    this.bubble?.setScale(sc);
  }

  private propCheck = 0;

  update(now: number): void {
    if (now >= this.propCheck) {
      this.propCheck = now + 500;
      this.hideProps();
    }
    const dk = this.d.darkness();
    const day = (g: { img: Phaser.GameObjects.Image; day: number; night: number }) => g.img.setAlpha(g.day + (g.night - g.day) * Math.min(1, dk * 1.4));
    const night = (g: { img: Phaser.GameObjects.Image; a: number }) => g.img.setAlpha(g.a * Math.min(1, dk * 1.6));
    this.glows.forEach(day);
    this.nightGlows.forEach(night);
    for (const dn of this.dyn.values()) {
      dn.glows.forEach(day);
      dn.night.forEach(night);
      for (const sp of dn.sparks) {
        const t = ((now + sp.t0) % sp.per) / sp.per;
        if (t < 0.02 || sp.img.alpha === 0) {
          const r1 = hash(Math.floor((now + sp.t0) / sp.per) + sp.x0);
          const r2 = hash(Math.floor((now + sp.t0) / sp.per) * 3.3 + sp.y0);
          sp.img.setPosition(Math.round(sp.x0 + r1 * sp.w), Math.round(sp.y0 + r2 * sp.h * 0.8));
        }
        const a = t < 0.5 ? Math.sin((t / 0.5) * Math.PI) : 0;
        sp.img.setAlpha(a * (0.6 + 0.4 * Math.min(1, dk * 2))).setScale(0.6 + 0.6 * a);
      }
    }
    // 관리인 숨쉬기 + 가까이 오면 말풍선 (6초마다 다음 대사)
    const fr = avatarFrame("idle", DIR.down) + (this.d.reduced ? 0 : Math.floor(now / 650) % 2);
    this.npc.setFrame(fr);
    const pl = this.d.player();
    const n = this.plan.npc;
    const near = !!pl && Math.hypot(pl.x - n.x, pl.y - n.y) < 110;
    const line = near ? Math.floor(now / 6000) % NPC_LINES.length : -1;
    if (line !== this.bubbleLine) {
      this.bubbleLine = line;
      this.bubble?.destroy();
      this.bubble = null;
      if (line >= 0) {
        const key = `stp-bubble-${line}`;
        if (!this.d.scene.textures.exists(key)) this.d.scene.textures.addCanvas(key, bubbleArt(NPC_LINES[line]));
        this.bubble = this.d.scene.add.image(n.x, n.y - 21 - 15 / this.zoom, key).setOrigin(0.5, 1).setDepth(DEPTH.bubble).setScale(1 / this.zoom);
      }
    }
    if (this.bubble) this.bubble.setPosition(n.x, n.y - 21 - 15 / this.zoom).setScale(1 / this.zoom);
  }

  /** 밤: 화로·동상 아래에서 올려 비추는 빛, 관리인 (동상 키는 받침마다 정해진 키 — 판이 바뀌어도 그대로) */
  addLights(lit: Lighting): void {
    for (const b of this.plan.braziers) lit.add(b.x, b.y - 20, 52, 0.92);
    for (const { p, foot, plate } of this.peds) {
      const h = p.fig + (p.rank === 1 ? 8 : 0);
      const r = Math.max(30, h * 0.75);
      lit.add(p.x, foot - h * 0.7, r, 0.82);
      lit.add(p.x, foot - h * 0.2, r, 0.88);
      lit.add(plate.cx, plate.cy, Math.max(30, plate.w * 0.7), 0.95);
    }
    const n = this.plan.npc;
    lit.add(n.x, n.y - 8, 26, 0.5);
  }

  destroy(): void {
    this.offBoard();
    for (const r of [1, 2, 3] as const) this.clearRank(r);
    for (const o of this.objs) o.destroy();
    this.bubble?.destroy();
  }
}
