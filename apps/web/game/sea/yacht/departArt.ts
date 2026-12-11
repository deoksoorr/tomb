// 12/9 요트 「출항」 연출 그림 (시안 단계 — 장면 코드는 아직 없어요. 콘티: ~/Desktop/목요일작업/요트시안/출항연출).
// 12/9 운영자: 요트는 현대식 모터 요트. 출항 흐름(9초, 끊김·건너뛰기 없음 — 「더 길게」):
//   갑판 사람들이 앞 난간으로 모임 → 밧줄 풀림(핑) → 엔진 시동(부르릉) + 배기 김·고물 물거품 → 칸에서 천천히 빠져 선착장 사람들과 손 흔들기
//   → 방파제·등대를 지나며 갈매기가 따라 날고 뱃고동 → 탁 트인 바다에서 뱃머리가 들리며 가속(카메라 살짝 멀어짐)
//   → 화면 가장자리가 물보라로 덮였다 걷히면 먼바다. 달리는 동안 손님은 갑판을 걸어 다녀요(주인은 키 앞 고정).
//   귀항·닻 내리기(엔진 낮아짐 → 멈춤)·주인 끊김 귀항도 같은 조각을 써요.
// 모든 그림은 1배 도트 (정수 배 확대 없음) · 순수 함수(Grid)라 Phaser 없이 돌아요. 장면은 들어가기 전에 한 번 구워 프레임만 갈아 끼워요.
//  - 물보라 전환: 화면 크기 1배 격자 한 장씩 (출항은 카메라가 멀어진 뒤의 화면 크기로 구워요) (k 0 = 없음 → 1 = 다 덮임). 들어올 때·걷힐 때 씨앗만 다르게 같은 함수.
//  - 뱃머리 들림: 그림을 돌리지 않고 세로줄을 1~2px씩 올려요 (bowLiftRows — 도트가 뭉개지지 않게).
//  - 그 밖: 계류 밧줄·밧줄 뭉치·핑 반짝·배기 김·고물 물살·닻 쇠사슬·닻 풍덩 물기둥·주인 사라짐 연기.
//  - 돛 올리기(sailHoistFrames)·바람 줄(gustArt)은 「클래식 세일」(design "sail") 출항용으로 남겨 둬요 (모터 요트 기본 흐름에선 안 써요).

import type { MapConcept } from "@/lib/mapConcept";
import { Grid, mix, rng, vnoise, type Color } from "../../sprites/pixel";
import type { OpenSeaHour } from "./openSeaArt";
import { yachtArt, type YachtOpts, type YachtTier } from "./yachtArt";

// ── 연출 시간표 (초) — 장면·소리가 같은 표를 봐요 (모터 요트, 12/9 운영자 「더 길게」 → 9초, 카드 포함) ──
// 12/11 운영자 「먼바다로 갈 때나 귀항할 때 딜레이를 없애 줘, 바로바로 애니메이션으로」: 누르는 즉시 밧줄 핑·시동·칸에서 빠져나가기 —
// 예전 앞 2.6초(첫 번)·0.8초(짧은 판) 칸에 서서 소리만 나던 구간을 빼고 뒤 장면은 그대로 당겼어요 (첫 번 9초 → 6.4초, 짧은 판 4.2초 → 3.4초).
export const DEPART_CUES = {
  /** 갑판 사람들이 앞 난간 쪽으로 모임 (0 ~ gather — 빠져나가면서) */
  gather: 0.5,
  /** 밧줄 풀림 (핑) */
  ropeOff: 0,
  /** 엔진 시동 (부르릉 — 배기 김 · 배가 잘게 떨림) · 고물 물거품이 퍼지기 시작 */
  engine: 0.05,
  wash: 0.1,
  /** 칸에서 천천히 빠져나가기 시작 (선착장 사람들을 지나며 손 흔들기 waveAt ~ waveEnd) */
  move: 0,
  waveAt: 0.3,
  waveEnd: 1.8,
  /** 갈매기가 따라 날기 시작 · 방파제 끝(등대)을 지나는 때 · 뱃고동 */
  gulls: 1.4,
  tip: 1.9,
  horn: 2.0,
  /** 탁 트인 바다: 뱃머리 들림·가속 · 카메라가 살짝 멀어짐 (배율 3 → 2.6, PC 기준) */
  bowLift: 2.8,
  zoomOut: [2.8, 3.9] as const,
  /** 물보라 덮기 시작 · 다 덮임 · 걷히기 시작 · 다 걷힘 */
  spray: [4.2, 4.8, 5.0, 5.6] as const,
  /** 걷히기 시작하면 맵 이름 카드 「먼바다」 (mapCardArt — 1.85초) */
  mapCard: 4.95,
  /** 전체 길이 (카드가 사라질 때까지) */
  end: 6.4,
} as const;

/**
 * 짧은 출항 (12/9 운영자 확정): 그날 첫 출항만 DEPART_CUES 전체 연출, 두 번째부터는 이 짧은 판(약 3.4초 — 12/11 앞 대기 뺌).
 * 손님도 같은 규칙 — 각자 그날 처음 타고 나가는지로 고르고, 같은 배에서도 사람마다 다를 수 있어요 (배 위치·도착 시각은 같게: 짧은 판·전체 판 모두 spray[1]에 맵을 바꿈 → 서버는 각자 화면이 걷힐 때 먼바다로 넣어요).
 * 밧줄 핑 → 엔진 시동(김 두 번) → 칸에서 빠져나와 바로 가속(뱃머리 들림·카메라 살짝 멀어짐) → 물보라 → 먼바다 + 이름 카드(짧게).
 * 키 이름은 DEPART_CUES와 같아요 (장면 코드가 표만 바꿔 끼우게) — 쓰지 않는 장면(난간 모이기·손 흔들기·뱃고동)은 음수(-1)로 꺼요.
 */
export const DEPART_SHORT_CUES = {
  gather: -1,
  ropeOff: 0,
  engine: 0.05,
  wash: 0.1,
  move: 0,
  waveAt: -1,
  waveEnd: -1,
  gulls: 0.5,
  tip: 0.7,
  horn: -1,
  bowLift: 0.4,
  zoomOut: [0.5, 1.1] as const,
  spray: [1.5, 1.95, 2.1, 2.6] as const,
  mapCard: 2.05,
  end: 3.4,
} as const;

/**
 * 12/11 바다에서 바로 다른 바다로 ([먼바다로]·[연안으로] — 서버 fr, protocol YACHT_HOP_T): 이미 달리는 배라 밧줄·시동·손 흔들기 없이
 * 누르는 즉시 앞으로 치고 나가며 → 물보라 → 그 바다 + 이름 카드. 첫 번(전체)은 뱃고동 한 번 · 갈매기 뒤 물보라. 키 이름은 DEPART_CUES와 같아요.
 */
export const HOP_CUES = {
  gather: -1,
  ropeOff: -1,
  engine: 0,
  wash: 0,
  move: 0,
  waveAt: -1,
  waveEnd: -1,
  gulls: 0.2,
  tip: -1,
  horn: 0.1,
  bowLift: 0,
  zoomOut: [0, 0.8] as const,
  spray: [0.9, 1.5, 1.7, 2.3] as const,
  mapCard: 1.65,
  end: 3.0,
} as const;
export const HOP_SHORT_CUES = {
  gather: -1,
  ropeOff: -1,
  engine: 0,
  wash: 0,
  move: 0,
  waveAt: -1,
  waveEnd: -1,
  gulls: 0.15,
  tip: -1,
  horn: -1,
  bowLift: 0,
  zoomOut: [0, 0.4] as const,
  spray: [0.4, 0.85, 1.0, 1.5] as const,
  mapCard: 0.95,
  end: 2.3,
} as const;

/** 닻 내리기 (모터 요트): 엔진 낮아짐 → 쇠사슬 · 풍덩 → 엔진 멈춤 → 갑판 낚시 */
export const ANCHOR_CUES = { throttleDown: 0.3, chain: 1.5, splash: 2.1, engineOff: 3.0, stop: 3.4, fish: 4.1, end: 5.5 } as const;
/** 귀항: 먼바다에서 돌아 나감 → 물보라 → 칸 앞에서 뒤로 들어옴 → 닿음 → 밧줄 던져 묶음 (12/11 물보라가 0.3초에 — 예전 1.7초 기다림 뺌, 7초 → 5.6초) */
export const RETURN_CUES = { spray: [0.3, 0.9, 1.1, 1.7] as const, mapCard: 1.15, dock: 4.0, rope: 4.35, tie: 4.8, end: 5.6 } as const;
/** 짧은 귀항 (그날 두 번째부터, 약 3.4초): 돌아 나감 → 물보라(0.2초) → 이름 카드(짧게) → 칸에 뒤로 들어옴 → 닿음 → 밧줄 묶음 */
export const RETURN_SHORT_CUES = { spray: [0.2, 0.6, 0.75, 1.2] as const, mapCard: 0.8, dock: 2.4, rope: 2.55, tie: 2.85, end: 3.4 } as const;
/** 주인 끊김 귀항 (손님 화면): 선장 사라짐 → 알림 → 물보라(출항보다 짧게) → 선착장 부잔교 */
export const CAPTAIN_GONE_CUES = { gone: 1.4, toast: 1.5, spray: [2.2, 2.7, 2.9, 3.5] as const, mapCard: 2.95, end: 5.4 } as const;

/** 물보라 전환 프레임 수 (덮기 6 + 걷기 6, 가운데 1프레임 다 덮임 — 그동안 맵을 바꿔요) */
export const SPRAY_WIPE_FRAMES = 6;

// ── 색 ──
const ROPE_C = [0xf4e8c8, 0xd2bc8e, 0xa88a5a, 0x6e5636] as const;
const CHAIN = [0xe8ecf0, 0xb4bcc6, 0x7c8592, 0x4a515c] as const;

function sprayPal(hour: OpenSeaHour, concept: MapConcept) {
  const winter = concept !== "default";
  if (hour === "night")
    return { crest: 0xd2e0f4, foam: [0xbccee8, 0xa0b6dc, 0x849ecc, 0x6a86b8] as const, deep: 0x4a6aa0, drop: 0xb8cce8, glint: 0xeef4ff };
  if (hour === "dusk") return { crest: 0xfff6ee, foam: [0xfff0e6, 0xf8dcd6, 0xe8c0c8, 0xc8a0b8] as const, deep: 0x9a7aa8, drop: 0xffe8e0, glint: 0xffffff };
  return winter
    ? { crest: 0xffffff, foam: [0xf6fbff, 0xe2f0fa, 0xc8e0f2, 0xa8cce8] as const, deep: 0x7ea8d4, drop: 0xeaf6ff, glint: 0xffffff }
    : { crest: 0xffffff, foam: [0xf4fcff, 0xdcf4fa, 0xbce6f4, 0x96d2ea] as const, deep: 0x5eb0dc, drop: 0xe6f8ff, glint: 0xffffff };
}

const alphaOf = (v: number) => v & 255;
function over(g: Grid, x: number, y: number, c: Color, a: number): void {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const v = g.px[y * g.w + x];
  const va = v & 255;
  if (!va) return g.set(x, y, c, Math.round(a));
  const na = Math.min(255, Math.round(va + a * (1 - va / 255)));
  g.px[y * g.w + x] = ((mix(v >>> 8, c, a / 255) << 8) | na) >>> 0;
}

// ── 1. 돛 올리기 ──

export type SailHoist = {
  /** 0 = 접은 돛 … 마지막 = 올린 돛 (rig 층 그대로 — 다른 층은 yachtArt 것을 써요) */
  hoist: Grid[];
  /** 다 올라갔지만 아직 바람을 못 받아 펄럭이는 돛 2장 (포록 직전에 번갈아) */
  luff: Grid[];
};

/**
 * 돛 올리기 프레임 (rig 층). n = 접은 돛과 올린 돛을 포함한 장수.
 * 큰 돛은 붐에서 위로 「세로로 눌린 채」 자라요 (건너뛴 줄 자리에 주름 그늘). 앞 돛은 앞 줄(오른쪽)에서 왼쪽으로 풀려 나와요.
 * 중간 프레임은 뒤 가장자리가 들쭉날쭉 펄럭여요.
 */
export function sailHoistFrames(tier: YachtTier, opts: Omit<YachtOpts, "sails" | "design"> = {}, n = 7): SailHoist {
  const up = yachtArt(tier, { ...opts, design: "sail", sails: "up" }).rig;
  const fu = yachtArt(tier, { ...opts, design: "sail", sails: "furled" }).rig;
  const W = up.w;
  const H = up.h;
  // 돛대 = 접은 돛 그림에서 가장 길게 칠해진 세로줄
  let mastX = 0;
  let best = -1;
  for (let x = 0; x < W; x++) {
    let c = 0;
    for (let y = 0; y < H; y++) if (alphaOf(fu.px[y * W + x]) >= 200) c++;
    if (c > best) {
      best = c;
      mastX = x;
    }
  }
  const diff = (i: number) => up.px[i] !== fu.px[i];
  // 돛 없는 rig (돛대·붐·줄만) = 올린 돛에서 다른 픽셀을 지운 것
  const bare = new Grid(W, H);
  bare.px.set(up.px);
  let mTop = H;
  let mBot = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!diff(i)) continue;
      bare.px[i] = 0;
      if (x < mastX - 1 && alphaOf(up.px[i])) {
        mTop = Math.min(mTop, y);
        mBot = Math.max(mBot, y);
      }
    }
  // 앞 돛 줄마다 [왼, 오른] (올린 돛 기준)
  const jib = new Map<number, [number, number]>();
  for (let y = 0; y < H; y++)
    for (let x = mastX + 2; x < W; x++) {
      const i = y * W + x;
      if (!diff(i) || !alphaOf(up.px[i])) continue;
      const r = jib.get(y);
      if (!r) jib.set(y, [x, x]);
      else {
        r[0] = Math.min(r[0], x);
        r[1] = Math.max(r[1], x);
      }
    }
  const SHADE = 0x262a4a;
  const frame = (k: number, flutter: number, seed: number): Grid => {
    const g = new Grid(W, H);
    g.px.set(bare.px);
    // 말아 둔 앞 돛 (다 풀리기 전까지 앞 줄에 남아요)
    const kj = Math.max(0, Math.min(1, (k - 0.15) / 0.85));
    if (kj < 1)
      for (let i = 0; i < W * H; i++) {
        const x = i % W;
        if (x > mastX + 1 && diff(i) && alphaOf(fu.px[i]) && !alphaOf(g.px[i])) g.px[i] = fu.px[i];
      }
    // 앞 돛 (앞 줄에서 왼쪽으로 풀림)
    for (const [y, [x0, x1]] of jib) {
      const from = x1 - Math.round((x1 - x0 + 1) * kj);
      for (let x = Math.max(x0, from); x <= x1; x++) {
        const i = y * W + x;
        if (diff(i) && alphaOf(up.px[i])) g.px[i] = up.px[i];
      }
    }
    // 큰 돛 (붐에서 위로 눌린 채 자라요)
    if (k > 0 && mBot >= 0) {
      const span = mBot - mTop;
      const top = mBot - Math.round(span * k);
      let prevSrc = mBot + 1;
      const r = rng(seed);
      for (let y = mBot; y >= top; y--) {
        const src = Math.round(mBot - (mBot - y) / Math.max(0.001, k));
        const crease = prevSrc - src >= 2 && k < 0.999 && (y & 1) === 0;
        prevSrc = src;
        // 이 줄에서 돛 픽셀 (왼쪽 끝 찾기 — 펄럭임용)
        let left = -1;
        for (let x = 0; x < mastX - 1; x++) {
          const si = src * W + x;
          if (!diff(si) || !alphaOf(up.px[si])) continue;
          const ti = y * W + x;
          if (alphaOf(g.px[ti]) && !diff(ti)) continue; // 돛대·줄·붐은 그대로
          let c = up.px[si];
          if (crease && alphaOf(c) >= 200) c = ((mix(c >>> 8, SHADE, 0.13) << 8) | 255) >>> 0;
          g.px[ti] = c;
          if (left < 0) left = x;
        }
        // 펄럭임: 뒤 가장자리 1px 들고 남 (줄마다 물결 모양)
        if (flutter > 0 && left >= 0 && y > top + 1 && y < mBot - 1) {
          const w = Math.sin(y * 0.8 + seed * 1.7) + (r() - 0.5) * 0.6;
          if (w > 0.55 * (1 / flutter)) {
            const li = y * W + left;
            const ni = y * W + left - 1;
            g.px[ni] = g.px[li];
            if (left + 1 < mastX - 1) g.px[li] = ((mix(g.px[li] >>> 8, 0xffffff, 0.35) << 8) | 255) >>> 0;
          } else if (w < -0.55 * (1 / flutter)) {
            const li = y * W + left;
            const ri = y * W + left + 1;
            g.px[ri] = g.px[li];
            g.px[li] = bare.px[li];
          }
        }
        // 돛 머리 (맨 윗줄 — 올리는 줄에 매달린 진한 테)
        if (y === top)
          for (let x = 0; x < mastX - 1; x++) {
            const ti = y * W + x;
            if (alphaOf(g.px[ti]) && diff(ti)) g.px[ti] = ((mix(g.px[ti] >>> 8, SHADE, 0.45) << 8) | 255) >>> 0;
          }
      }
    }
    return g;
  };
  const hoist: Grid[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      const g = new Grid(W, H);
      g.px.set(fu.px);
      hoist.push(g);
    } else if (i === n - 1) {
      const g = new Grid(W, H);
      g.px.set(up.px);
      hoist.push(g);
    } else hoist.push(frame(i / (n - 1), 1, i * 3 + 1));
  }
  const luff = [frame(1, 1.4, 101), frame(1, 1.4, 202)];
  return { hoist, luff };
}

// ── 2. 계류 밧줄 ──

/**
 * 계류 밧줄 (부잔교 계선주 → 배 고물 계선주). dx·dy = 끝점까지 거리, sag = 가운데 처짐(px, 0이면 팽팽).
 * 원점 = 시작점 (ox, oy). 꼬임 무늬(2px마다 밝은 점).
 */
export function mooringLineArt(dx: number, dy: number, sag: number): { g: Grid; ox: number; oy: number } {
  const pad = 2;
  const minX = Math.min(0, dx) - pad;
  const minY = Math.min(0, dy) - pad;
  const W = Math.abs(dx) + pad * 2 + 1;
  const H = Math.abs(dy) + Math.ceil(Math.abs(sag)) + pad * 2 + 2;
  const g = new Grid(W, H);
  const ox = -minX;
  const oy = -minY;
  const n = Math.max(8, Math.abs(dx) + Math.abs(dy));
  let px = -99;
  let py = -99;
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.round(ox + dx * t);
    const y = Math.round(oy + dy * t + sag * 4 * t * (1 - t));
    if (x === px && y === py) continue;
    px = x;
    py = y;
    g.set(x, y, k % 3 === 0 ? ROPE_C[0] : ROPE_C[1]);
    over(g, x, y + 1, ROPE_C[3], 120);
    k++;
  }
  return { g, ox, oy };
}

/** 부잔교 위에 감아 둔 밧줄 뭉치 (풀린 뒤 · 묶기 전). 원점 가운데 */
export function ropeCoilArt(): Grid {
  const g = new Grid(11, 7);
  for (const [rx, ry, c] of [
    [4.6, 2.6, ROPE_C[2]],
    [4.0, 2.2, ROPE_C[1]],
    [2.6, 1.4, ROPE_C[2]],
    [1.6, 0.9, ROPE_C[0]],
  ] as const) {
    for (let a = 0; a < 64; a++) {
      const t = (a / 64) * Math.PI * 2;
      g.set(Math.round(5 + Math.cos(t) * rx), Math.round(3 + Math.sin(t) * ry), c);
    }
  }
  g.set(9, 4, ROPE_C[0]);
  g.set(10, 5, ROPE_C[1]);
  g.outline(ROPE_C[3]);
  return g;
}

/** 밧줄 풀림·묶임 반짝 (핑) 3프레임 가로 시트, 프레임 9×9. 원점 가운데 */
export function ropeSnapArt(): Grid {
  const g = new Grid(27, 9);
  const star = (ox: number, r: number, a: number) => {
    for (let k = -r; k <= r; k++) {
      const f = 1 - Math.abs(k) / (r + 1);
      over(g, ox + 4 + k, 4, 0xffffff, a * f);
      over(g, ox + 4, 4 + k, 0xffffff, a * f);
    }
    over(g, ox + 4, 4, 0xfff6c0, 255);
    if (r >= 3) for (const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]] as const) over(g, ox + x, y, 0xfff0b0, a * 0.5);
  };
  star(0, 2, 230);
  star(9, 4, 255);
  star(18, 3, 140);
  return g;
}

// ── 3. 바람 줄 (돛이 바람을 받을 때 화면을 가로지르는 흰 줄) ──

/** 바람 줄 하나 (len px, 끝이 동그랗게 말려요). 원점 왼쪽 가운데. 장면이 왼→오로 흘리며 옅게 */
export function gustArt(len = 34, seed = 1): Grid {
  const g = new Grid(len + 8, 11);
  const r = rng(900 + seed);
  const ph = r() * 6;
  let lx = -1;
  let ly = -1;
  for (let x = 0; x < len; x++) {
    const t = x / (len - 1);
    const y = Math.round(5 + Math.sin(t * Math.PI * 1.4 + ph) * 1.6);
    const a = Math.sin(t * Math.PI) ** 0.6 * 200 + 20;
    over(g, x, y, 0xffffff, a);
    if (lx >= 0 && Math.abs(y - ly) > 1) over(g, x, (y + ly) >> 1, 0xffffff, a * 0.7);
    lx = x;
    ly = y;
  }
  // 끝 말림
  const ex = len - 1;
  const ey = ly;
  for (let a = 0; a < 20; a++) {
    const t = (a / 20) * Math.PI * 1.5 - Math.PI / 2;
    over(g, ex + 1 + Math.cos(t) * 2.4, ey - 2.4 + Math.sin(t) * 2.4 + 2.4, 0xffffff, 140);
  }
  return g;
}

// ── 4. 물보라 전환 ──

/**
 * 물보라 전환 한 장 (화면 크기 w×h, 1배). k 0 = 맑음 → 1 = 다 덮임.
 * 가장자리(둥근 네모 거리)에서 안으로 거품이 밀려 들어와요: 물마루(흰 테) → 거품 몸통(옥빛 단계·거품 구멍) → 앞쪽 물방울·튀는 줄.
 * 걷힐 때는 같은 함수를 k 1→0으로, 씨앗만 바꿔 돌려요 (가운데부터 맑아져요).
 */
export function sprayWipeArt(w: number, h: number, k: number, opts: { hour?: OpenSeaHour; concept?: MapConcept; seed?: number } = {}): Grid {
  const g = new Grid(w, h);
  if (k <= 0) return g;
  const P = sprayPal(opts.hour ?? "day", opts.concept ?? "default");
  const seed = opts.seed ?? 1;
  const K = k ** 1.35 * 1.3;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const aspect = w / h;
  const edgeAt = (x: number, y: number) => {
    const u = Math.abs(x - cx) / (w / 2);
    const v = Math.abs(y - cy) / (h / 2);
    // 둥근 네모 (p=3) · 짧은 변 쪽이 너무 빨리 덮이지 않게 세로를 조금 늘려요
    const vv = v * (aspect > 1 ? 1 : 1.12);
    const uu = u * (aspect > 1 ? 1.08 : 1);
    return 1 - Math.min(1, (uu ** 3 + vv ** 3) ** (1 / 3));
  };
  const noise = (x: number, y: number) => vnoise(x, y, 22, seed) * 0.6 + vnoise(x, y, 9, seed + 7) * 0.3 + vnoise(x, y, 4, seed + 13) * 0.1;
  const val = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const e = edgeAt(x, y);
      val[y * w + x] = K - (e + (noise(x, y) - 0.5) * 0.42);
    }
  const r = rng(4000 + seed);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = val[y * w + x];
      if (d < 0) continue;
      // 물마루 (앞 테 흰 띠) → 몸통: 흰 거품 칸 사이로 레이스 줄(잡음 등고선)이 얽혀요. 다 덮일수록 하얗게 (맵을 바꾸는 순간이 가장 밝아요)
      let c: Color;
      if (d < 0.03) c = P.crest;
      else if (d < 0.055) c = P.foam[0];
      else {
        const t = vnoise(x, y * 1.5, 26, seed + 31) * 0.8 + vnoise(x, y * 1.5, 9, seed + 37) * 0.2;
        const lace = Math.abs(((t * 3.2) % 1) - 0.5);
        const white = k > 0.9 ? (k - 0.9) * 10 : 0;
        if (lace < 0.06 && white < 0.85) c = P.foam[lace < 0.025 ? 3 : 2];
        else if (lace < 0.12 && white < 0.5) c = P.foam[1];
        else c = t > 0.58 || ((x + y * 2) & 3) === 0 ? P.foam[0] : P.crest;
        if (d < 0.1 && c !== P.crest && ((x ^ y) & 1) === 0) c = P.foam[1];
      }
      g.set(x, y, c, 255);
    }
  // 거품 구멍 (작은 고리) · 반짝
  const holes = Math.round((w * h) / 260);
  for (let i = 0; i < holes; i++) {
    const x = Math.floor(r() * w);
    const y = Math.floor(r() * h);
    if (val[y * w + x] < 0.08) continue;
    const R = r() < 0.7 ? 1 : 2;
    for (let a = 0; a < 12; a++) {
      const t = (a / 12) * Math.PI * 2;
      const px = Math.round(x + Math.cos(t) * R);
      const py = Math.round(y + Math.sin(t) * R * 0.8);
      if (Math.sin(t) < -0.2) over(g, px, py, P.crest, 200);
      else over(g, px, py, P.deep, 120);
    }
  }
  // 물마루 아래 그늘 한 줄 (가장자리 쪽으로 — 거품에 두께감)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const d = val[y * w + x];
      if (d < 0 || d > 0.06) continue;
      // 가장자리 쪽 이웃이 더 깊으면 (안쪽 테가 아니라 바깥 테) 건너뜀
      const inward = edgeAt(x, y) > edgeAt(x + Math.sign(cx - x), y + Math.sign(cy - y)) ? 1 : 0;
      if (inward) over(g, x, y, P.foam[2], 70);
    }
  // 앞쪽 물방울 · 안으로 튀는 짧은 줄
  const drops = Math.round((w + h) * 2.2 * Math.min(1, k * 1.6) * (k > 0.9 ? (1 - k) * 10 : 1));
  for (let i = 0; i < drops; i++) {
    const x = Math.floor(r() * w);
    const y = Math.floor(r() * h);
    const d = val[y * w + x];
    if (d >= 0 || d < -0.12) continue;
    const a = 240 * (1 + d / 0.12);
    if (r() < 0.55) {
      over(g, x, y, P.drop, a);
      if (r() < 0.3) over(g, x + 1, y, P.drop, a * 0.6);
    } else {
      // 가운데 쪽으로 기운 짧은 줄 (2~4px)
      const len = 2 + Math.floor(r() * 3);
      const ang = Math.atan2(cy - y, (cx - x) / aspect);
      for (let s = 0; s < len; s++) over(g, x + Math.cos(ang) * s * 1.3, y + Math.sin(ang) * s * 0.8, s === len - 1 ? P.glint : P.drop, a * (0.5 + (s / len) * 0.5));
    }
  }
  return g;
}

/**
 * 물보라 전환 한 벌 (덮기 SPRAY_WIPE_FRAMES장 + 걷기 SPRAY_WIPE_FRAMES장). 다 덮인 한 장은 덮기 마지막.
 * 폰에서도 가볍게: 들어가기 전(배가 칸을 빠져나가는 2초 동안) 프레임마다 한 장씩 구워 둬요.
 */
export function sprayWipeSet(w: number, h: number, opts: { hour?: OpenSeaHour; concept?: MapConcept } = {}): { cover: Grid[]; clear: Grid[] } {
  const n = SPRAY_WIPE_FRAMES;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const cover = Array.from({ length: n }, (_, i) => sprayWipeArt(w, h, ease((i + 1) / n), { ...opts, seed: 11 }));
  const clear = Array.from({ length: n }, (_, i) => sprayWipeArt(w, h, 1 - ease((i + 1) / n) * 1.0, { ...opts, seed: 23 }));
  return { cover, clear };
}

// ── 5. 닻 ──

/** 닻 쇠사슬 (뱃머리 롤러 → 물, len px). 고리가 가로·세로 번갈아. off = 내려가는 중 위치 (0..2, 프레임마다 바꾸면 사슬이 흘러내려 보여요). 원점 위 가운데 */
export function anchorChainArt(len: number, off = 0): Grid {
  const g = new Grid(5, Math.max(3, len));
  for (let y = 0; y < len; y++) {
    const k = (y + off) % 4;
    if (k === 0 || k === 1) {
      // 세로 고리 (옆에서 본 고리 — 가는 두 줄)
      g.set(1, y, CHAIN[1]);
      g.set(3, y, CHAIN[2]);
      if (k === 0) g.hline(1, 3, y, CHAIN[1]);
      if (k === 0) g.set(2, y, CHAIN[0]);
    } else {
      // 정면 고리 (가운데 한 줄)
      g.set(2, y, k === 2 ? CHAIN[0] : CHAIN[2]);
    }
  }
  g.outline(CHAIN[3]);
  return g;
}

/** 닻 풍덩 물기둥 6프레임 가로 시트 (프레임 24×26). 원점 = 프레임 가운데 아래 (물에 닿는 점) */
export const ANCHOR_SPLASH_W = 24;
export const ANCHOR_SPLASH_H = 26;
export function anchorSplashArt(hour: OpenSeaHour = "day"): Grid {
  const FW = ANCHOR_SPLASH_W;
  const FH = ANCHOR_SPLASH_H;
  const g = new Grid(FW * 6, FH);
  const foam = hour === "dusk" ? 0xfff2ea : hour === "night" ? 0xdce8f8 : 0xffffff;
  const lace = hour === "dusk" ? 0xffd8d0 : hour === "night" ? 0xa8c0e4 : 0xc8eef8;
  const pale = hour === "dusk" ? 0xf6c8cc : hour === "night" ? 0x6c90c4 : 0x8fd6e6;
  const base = FH - 4;
  const ring = (f: number, R: number, a: number, c: Color) => {
    for (let s = 0; s < 40; s++) {
      const t = (s / 40) * Math.PI * 2;
      over(g, f * FW + 12 + Math.cos(t) * R, base + Math.sin(t) * R * 0.38, c, Math.sin(t) > 0.2 ? a * 0.6 : a);
    }
  };
  const column = (f: number, hgt: number, wid: number, a: number) => {
    for (let y = 0; y < hgt; y++) {
      const t = y / Math.max(1, hgt);
      const half = wid * (1 - t * 0.55);
      for (let x = -Math.ceil(half); x <= Math.ceil(half); x++) {
        if (Math.abs(x) > half) continue;
        const edge = Math.abs(x) > half - 1;
        over(g, f * FW + 12 + x, base - y, edge ? lace : foam, a * (1 - t * 0.35));
      }
    }
  };
  // 0: 닿음 — 낮은 왕관
  ring(0, 3, 200, pale);
  for (const [dx, dy] of [[-3, -1], [3, -1], [-2, -2], [2, -2], [0, -2], [-4, 0], [4, 0]] as const) over(g, 12 + dx, base + dy, foam, 240);
  // 1: 왕관이 솟음
  column(1, 7, 3, 235);
  for (const [dx, dy] of [[-5, -4], [5, -4], [-4, -6], [4, -7], [-6, -1], [6, -1]] as const) over(g, FW + 12 + dx, base + dy, foam, 230);
  ring(1, 5, 180, pale);
  // 2: 물기둥 꼭대기
  column(2, 14, 2.6, 240);
  for (const [dx, dy] of [[-4, -12], [4, -13], [-6, -8], [6, -9], [0, -17], [-2, -16], [3, -16], [-7, -3], [7, -3]] as const) over(g, FW * 2 + 12 + dx, base + dy, foam, 225);
  ring(2, 7, 170, pale);
  // 3: 무너지며 물방울
  column(3, 7, 3.4, 200);
  for (const [dx, dy] of [[-6, -10], [6, -9], [-8, -5], [8, -5], [-2, -14], [2, -13], [-9, -1], [9, -2]] as const) over(g, FW * 3 + 12 + dx, base + dy, foam, 200);
  ring(3, 9, 190, foam);
  // 4: 거품 + 넓은 고리
  for (let i = 0; i < 18; i++) {
    const r = rng(i + 50);
    over(g, FW * 4 + 12 + (r() - 0.5) * 12, base + (r() - 0.5) * 3, foam, 190);
  }
  ring(4, 10, 160, lace);
  // 5: 옅어지는 거품
  for (let i = 0; i < 10; i++) {
    const r = rng(i + 90);
    over(g, FW * 5 + 12 + (r() - 0.5) * 16, base + (r() - 0.5) * 4, lace, 130);
  }
  ring(5, 11, 90, lace);
  return g;
}

// ── 6. 뒤로 들어갈 때 고물 물거품 (귀항) ──

/** 고물 물거품 3프레임 가로 시트 (프레임 18×10). 원점 = 오른쪽 가운데 (고물 물 닿는 곳) — 배가 왼쪽(고물 쪽)으로 물러날 때 */
export function sternChurnArt(hour: OpenSeaHour = "day"): Grid {
  const FW = 18;
  const g = new Grid(FW * 3, 10);
  const foam = hour === "night" ? 0xdce8f8 : hour === "dusk" ? 0xfff2ea : 0xffffff;
  const lace = hour === "night" ? 0xa8c0e4 : hour === "dusk" ? 0xffd8d0 : 0xc8eef8;
  for (let f = 0; f < 3; f++) {
    const r = rng(700 + f);
    for (let i = 0; i < 26; i++) {
      const d = r() ** 1.4 * 15;
      const x = f * FW + FW - 1 - d;
      const y = 5 + (r() - 0.5) * (2 + d * 0.45);
      const R = 0.6 + r() * 1.2 * (1 - d / 16);
      for (let yy = Math.floor(y - R); yy <= Math.ceil(y + R); yy++)
        for (let xx = Math.floor(x - R * 1.4); xx <= Math.ceil(x + R * 1.4); xx++) {
          const q = ((xx + 0.5 - x) / (R * 1.4)) ** 2 + ((yy + 0.5 - y) / R) ** 2;
          if (q <= 1 && xx >= f * FW && xx < (f + 1) * FW) over(g, xx, yy, q < 0.5 ? foam : lace, 220 * (1 - d / 17));
        }
    }
  }
  return g;
}

// ── 7. 주인 사라짐 (주인 끊김 귀항 — 손님 화면) ──

/** 물방울 연기 4프레임 가로 시트 (프레임 22×22). 원점 = 프레임 가운데 아래 (아바타 발) */
export function captainPoofArt(hour: OpenSeaHour = "day"): Grid {
  const FW = 22;
  const g = new Grid(FW * 4, 22);
  const c0 = hour === "night" ? 0xdce8f8 : 0xffffff;
  const c1 = hour === "night" ? 0x9ab4dc : 0xbfe6f4;
  const puff = (f: number, n: number, spread: number, R: number, a: number, rise: number) => {
    const r = rng(300 + f);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 + r() * 0.5;
      const x = f * FW + 11 + Math.cos(t) * spread;
      const y = 13 - rise + Math.sin(t) * spread * 0.8;
      const rr = R * (0.7 + r() * 0.5);
      for (let yy = Math.floor(y - rr); yy <= Math.ceil(y + rr); yy++)
        for (let xx = Math.floor(x - rr); xx <= Math.ceil(x + rr); xx++) {
          const q = ((xx + 0.5 - x) / rr) ** 2 + ((yy + 0.5 - y) / rr) ** 2;
          if (q <= 1 && xx >= f * FW && xx < (f + 1) * FW) over(g, xx, yy, q < 0.45 ? c0 : c1, a);
        }
    }
  };
  puff(0, 5, 3, 3.2, 240, 0);
  puff(1, 7, 6, 3.0, 220, 2);
  puff(2, 8, 8, 2.2, 160, 4);
  puff(3, 8, 9.5, 1.3, 100, 6);
  // 반짝 (1·2 프레임)
  for (const [f, x, y] of [[1, 4, 3], [1, 17, 6], [2, 2, 2], [2, 19, 4], [2, 11, 0]] as const) {
    over(g, f * FW + x, y, 0xfff6c0, 230);
    over(g, f * FW + x - 1, y, 0xffffff, 120);
    over(g, f * FW + x + 1, y, 0xffffff, 120);
    over(g, f * FW + x, y - 1, 0xffffff, 120);
    over(g, f * FW + x, y + 1, 0xffffff, 120);
  }
  return g;
}

// ── 8. 모터 요트 조각 ──

/** 배기 김 4프레임 가로 시트 (프레임 14×12) — 고물 배기구에서 뒤로 뿜어 흩어져요. 원점 = 오른쪽 가운데 (배기구), 오른쪽을 보는 배 */
export const EXHAUST_W = 14;
export function exhaustPuffArt(hour: OpenSeaHour = "day"): Grid {
  const FW = EXHAUST_W;
  const g = new Grid(FW * 4, 12);
  const c0 = hour === "night" ? 0xc8d4e8 : 0xffffff;
  const c1 = hour === "night" ? 0x8a98b4 : 0xd4d8dc;
  const blob = (f: number, x: number, y: number, R: number, a: number) => {
    for (let yy = Math.floor(y - R); yy <= Math.ceil(y + R); yy++)
      for (let xx = Math.floor(x - R); xx <= Math.ceil(x + R); xx++) {
        const q = ((xx + 0.5 - x) / R) ** 2 + ((yy + 0.5 - y) / R) ** 2;
        if (q <= 1 && xx >= f * FW && xx < (f + 1) * FW) over(g, xx, yy, q < 0.4 && yy < y ? c0 : c1, a);
      }
  };
  blob(0, FW - 3, 7, 2.2, 245);
  blob(1, FW - 5, 6, 3.0, 235);
  blob(1, FW - 2, 7, 1.8, 225);
  blob(2, 2 * FW + 6, 5, 3.6, 185);
  blob(2, 2 * FW + 10, 6, 2.2, 170);
  blob(3, 3 * FW + 4, 4, 3.8, 110);
  blob(3, 3 * FW + 8, 3, 2.6, 90);
  return g;
}

/**
 * 뱃머리 들림 (가속할 때): 그림을 돌리지 않고 세로줄마다 위로 몇 px 올려요. pivot(고물 쪽 x)부터 뱃머리 끝까지 0 → lift px.
 * 반환값은 x마다 올릴 px (장면이 hull·rig·front 층을 같은 값으로 옮겨요 — water 층은 그대로 둬서 물선이 벌어지면 흰 물살로 채워요).
 */
export function bowLiftRows(w: number, pivot: number, lift: number): Int8Array {
  const out = new Int8Array(w);
  for (let x = 0; x < w; x++) out[x] = x <= pivot ? 0 : -Math.round(((x - pivot) / Math.max(1, w - 1 - pivot)) * lift);
  return out;
}
