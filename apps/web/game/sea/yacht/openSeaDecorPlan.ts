import { OPEN_SEA, OPEN_SEA_ISLANDS, OPEN_SEA_XMAS_BUOY as XMAS_BUOY, nearOpenSeaLand, openSeaIslandRects, yachtToArt, yachtToWorld, yachtViewPivot, type YachtDock } from "@tomb/protocol";

// 12/10 먼바다 꾸미기 자리 (순수 — Phaser 없이 테스트). 안 막는 것만: 산호 여울 · 깊은 물 · 떠다니는 것 칸 · 지나가는 생물 차례.
// 12/11 크리스마스 부표는 막는다 (자리는 protocol openSea OPEN_SEA_XMAS_BUOY — 운전 화면이 부딪힌다)
// 막는 섬은 protocol openSea OPEN_SEA_ISLANDS (서버 판정 같이). 여기 것은 배가 지나가도 돼요.

type Pt = { x: number; y: number };
const at = (x: number, y: number) => ({ x: OPEN_SEA.x0 + x, y: OPEN_SEA.y0 + y });

/** 산호 여울 (가운데 자리, 그림 v 0/1) */
export const OPEN_SEA_REEFS: readonly (Pt & { v: 0 | 1 })[] = [
  [0, 1700, 2215],
  [1, 3500, 2545],
  [1, 600, 1500],
  [0, 3350, 820],
  [0, 5100, 2200],
  [1, 4150, 3050],
  [0, 1750, 4400],
  [1, 4150, 4250],
  [0, 450, 3800],
].map(([v, x, y]) => ({ v: v as 0 | 1, ...at(x, y) }));

/** 깊은 물 (짙은 얼룩 가운데 자리, 그림 v 0/1 — 섬에서 멀리) */
export const OPEN_SEA_DEEPS: readonly (Pt & { v: 0 | 1; flip: boolean })[] = [
  [0, 2000, 1000, 0],
  [1, 3550, 1720, 1],
  [1, 2950, 2650, 0],
  [0, 4900, 3000, 1],
  [0, 900, 2000, 1],
  [1, 4450, 3250, 0],
  [0, 1250, 3800, 1],
].map(([v, x, y, f]) => ({ v: v as 0 | 1, flip: f === 1, ...at(x, y) }));

/** 크리스마스 장식 부표 (하나 — 시작 자리 둘째·셋째 칸 사이 · protocol openSea가 같은 자리) */
export const OPEN_SEA_XMAS_BUOY: Pt = XMAS_BUOY;

const hash = (a: number, b: number, s = 0) => {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + s * 7919, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100_000) / 100_000;
};

/** 섬(막는 상자) · 12/10 큰 땅 둘레 pad 안인지 */
export function nearIsland(x: number, y: number, pad: number): boolean {
  for (const i of OPEN_SEA_ISLANDS)
    for (const r of openSeaIslandRects(i)) if (x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad) return true;
  return nearOpenSeaLand(x, y, pad);
}

/** 떠다니는 것 칸 한 변 */
export const FLOTSAM_CELL = 380;
/** 그 칸의 떠다니는 것 (없으면 null) — 칸마다 22%, 섬 둘레는 비움. 자리는 t초에 천천히 흘러간 뒤 */
export function flotsamIn(cx: number, cy: number, t: number): { x: number; y: number; kind: number; bob: number } | null {
  if (hash(cx, cy, 41) > 0.22) return null;
  const C = FLOTSAM_CELL;
  const x0 = cx * C + 40 + hash(cx, cy, 42) * (C - 80);
  const y0 = cy * C + 40 + hash(cx, cy, 43) * (C - 80);
  if (nearIsland(x0, y0, 70)) return null;
  const drift = (hash(cx, cy, 44) - 0.5) * 6;
  return { x: x0 + Math.sin(t * 0.05 + cx) * 8 + drift * Math.sin(t * 0.02), y: y0 + Math.sin(t * 0.04 + cy) * 4, kind: Math.floor(hash(cx, cy, 45) * 5), bob: hash(cx, cy, 46) * 6.28 };
}

// ── 지나가는 생물 (가끔) ──
// 같은 배에 탄 사람끼리 같은 때 같은 자리에 보이게: 서버 시각을 칸(P ms)으로 나눠 칸마다 해시로 「나올지 · 언제 · 배에서 얼마나 떨어져」를 정해요.
// 자리는 그 생물이 처음 보일 때의 배 자리 기준 (배끼리 조금 다를 수 있지만 거의 같아요).

export type OpenSeaLifeKind = "dolphin" | "flyfish" | "whale" | "birds" | "shark";
export const OPEN_SEA_LIFE: Record<OpenSeaLifeKind, { P: number; p: number; dur: number; night: boolean }> = {
  /** 돌고래 무리 (화면을 가로질러 뛰어감) */
  dolphin: { P: 45_000, p: 0.8, dur: 13_000, night: true },
  /** 날치 (물 위를 미끄러져 날아감 — 낮·노을) */
  flyfish: { P: 19_000, p: 0.75, dur: 4_200, night: false },
  /** 고래 (떠올라 물 뿜고 꼬리 들고 잠김) */
  whale: { P: 70_000, p: 0.85, dur: 6_200, night: true },
  /** 바닷새 떼 (V자로 높이 지나감 — 낮·노을) */
  birds: { P: 55_000, p: 0.8, dur: 14_000, night: false },
  /** 고래상어 대표님 (물속을 느긋하게 — 드물게) */
  shark: { P: 210_000, p: 0.9, dur: 40_000, night: true },
};

export type OpenSeaLifeSlot = { kind: OpenSeaLifeKind; k: number; start: number; dur: number; side: 1 | -1; dy: number; dist: number; dir: 1 | -1 };
/** 그 시각에 나와 있는 생물 칸 (없으면 null). seed = 배마다 (배 id 해시) */
export function lifeSlotAt(kind: OpenSeaLifeKind, seed: number, now: number): OpenSeaLifeSlot | null {
  const c = OPEN_SEA_LIFE[kind];
  const k = Math.floor(now / c.P);
  const salt = kind.length * 101 + kind.charCodeAt(0);
  if (hash(seed, k, salt) > c.p) return null;
  const start = k * c.P + hash(seed, k, salt + 1) * (c.P - c.dur - 500);
  if (now < start || now > start + c.dur) return null;
  return {
    kind,
    k,
    start,
    dur: c.dur,
    side: hash(seed, k, salt + 2) < 0.5 ? -1 : 1,
    dy: (hash(seed, k, salt + 3) - 0.5) * 2,
    dist: hash(seed, k, salt + 4),
    dir: hash(seed, k, salt + 5) < 0.5 ? -1 : 1,
  };
}

/**
 * 12/11 내 배 고물 자리(월드)와 뱃머리→고물 방향 (먼바다 고물 물보라·야광 플랑크톤 물살). 앞·뒷모습·돌기(ph)면 돌린 자리.
 * 운영자 「위아래로 가면 옆쪽에 물줄기가 한 줄로」: 옆모습 고물 자리를 그대로 써서 위아래로 달릴 때 배 옆 바다에 물보라가 남았다
 */
export function openSeaBoatStern(dk: YachtDock): { stern: Pt; back: Pt } {
  const hb = dk.g.hb;
  // 12/12 옆모습: 물높이 줄은 갑판 자리가 아니라 그림 자리 그대로 (서쪽은 좌우만 — 갑판 가로 뒤집기를 넣으면 갑판 휨만큼 기운다)
  if (!dk.ph) {
    const wy = dk.oy + hb.y + hb.h - 1;
    const sx = dk.flip ? dk.ox + (dk.g.w - 1 - hb.x) : dk.ox + hb.x;
    return { stern: { x: sx, y: wy }, back: { x: dk.flip ? 1 : -1, y: 0 } };
  }
  // 옆모습은 물높이(선체 아래 끝), 돌린 모습은 배 가운데 줄 (그림 y는 갑판 폭 방향이라 선체 아래 끝을 넣으면 옆으로 비껴 나간다)
  const cy = dk.ph ? yachtToArt(dk, yachtViewPivot(dk).x, yachtViewPivot(dk).y).y : hb.y + hb.h - 1;
  const stern = yachtToWorld(dk, hb.x, cy);
  const bow = yachtToWorld(dk, hb.x + hb.w - 1, cy);
  const n = Math.hypot(stern.x - bow.x, stern.y - bow.y) || 1;
  return { stern, back: { x: (stern.x - bow.x) / n, y: (stern.y - bow.y) / n } };
}

/** 12/11 먼바다 고물 물보라(옆모습 그림)를 그릴 때: 옆모습으로 달릴 때만 (앞·뒷모습·돌기 중엔 돌린 그림 yachtTurnView wakeOf가 고물 물살을 그린다) */
export const openSeaSternSprayOn = (dk: Pick<YachtDock, "ph"> | null | undefined, speed: number, reduced: boolean): boolean => !!dk && !dk.ph && speed >= 30 && !reduced;

// ── 12/13 크리스마스 「지나가는 불 켜진 배」 ──
// 운영자 「먼바다에서 일정 시야에 이게 갑자기 흘러가는데, 확대·축소하면 사라지네? 내 배랑 같이 움직여서 어색해」:
// 예전엔 화면(카메라 시야) 위쪽에 붙여 그려 내 배를 따라다니고, 줌을 바꾸면 자리가 튀거나 화면 밖으로 밀려났다 →
// 바다(월드) 뱃길 위를 천천히 가로지르는 배로. 채널 시각(t초)으로 같은 바다 사람끼리 같은 자리 · 줌과 상관없이 그 자리.
// 뱃길은 섬·땅이 적은 줄 (먼바다 시작 자리 3줄 y 2050~2710과는 떨어지게). 섬·땅·먼바다 끝 가까이에선 흐려졌다가 지나면 다시 나타난다
/** 뱃길 (먼바다 안 y — 배 그림 바닥 줄 · 1 = 서→동) */
export const XMAS_SHIP_LANES: readonly { y: number; dir: 1 | -1; ph: number }[] = [
  { y: OPEN_SEA.y0 + 1460, dir: 1, ph: 0.12 },
  { y: OPEN_SEA.y0 + 1880, dir: -1, ph: 0.55 },
  { y: OPEN_SEA.y0 + 2900, dir: 1, ph: 0.78 },
  { y: OPEN_SEA.y0 + 3480, dir: -1, ph: 0.3 },
  { y: OPEN_SEA.y0 + 4480, dir: 1, ph: 0.9 },
];
/** px/s (예전 화면 배와 같은 빠르기) */
export const XMAS_SHIP_SPEED = 12;
/** 그림 크기 (xmasShipArt 112×82 × 0.8) — 섬 둘레 검사에 쓴다 */
export const XMAS_SHIP_SIZE = { w: 90, h: 66 } as const;
/** 먼바다 끝 밖으로 나가는 길이 (여기서 반대편으로 넘어간다 — 끝에선 흐려져 있어 안 보인다) */
const XMAS_EDGE = 120;
/** 흐려지는 거리 (섬·땅 · 먼바다 끝) */
const XMAS_FADE = 160;
const XMAS_STEP = 16;
let xmasBlocked: Uint8Array[] | null = null;
/** 뱃길마다 x 칸(16px)이 섬·땅에 걸리는지 (그림 몸 둘레) */
function xmasLaneBlocked(): Uint8Array[] {
  if (xmasBlocked) return xmasBlocked;
  const n = Math.ceil(OPEN_SEA.w / XMAS_STEP) + 1;
  const pad = XMAS_SHIP_SIZE.w / 2 + 16;
  xmasBlocked = XMAS_SHIP_LANES.map((l) => {
    const b = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = OPEN_SEA.x0 + i * XMAS_STEP;
      b[i] = nearIsland(x, l.y - 8, pad) || nearIsland(x, l.y - XMAS_SHIP_SIZE.h + 8, pad) ? 1 : 0;
    }
    return b;
  });
  return xmasBlocked;
}
/** 지금(t초) 배들: x·y = 그림 바닥 가운데(월드), a = 보이는 정도 0~1 (섬·땅·끝 가까이 흐려짐) */
export function xmasShipsAt(t: number): { x: number; y: number; dir: 1 | -1; a: number }[] {
  const blocked = xmasLaneBlocked();
  const len = OPEN_SEA.w + XMAS_EDGE * 2;
  const x1 = OPEN_SEA.x0 + OPEN_SEA.w;
  const reach = Math.ceil(XMAS_FADE / XMAS_STEP);
  return XMAS_SHIP_LANES.map((l, k) => {
    const d = (((l.ph * len + t * XMAS_SHIP_SPEED) % len) + len) % len;
    const x = l.dir > 0 ? OPEN_SEA.x0 - XMAS_EDGE + d : x1 + XMAS_EDGE - d;
    let a = Math.max(0, Math.min(1, Math.min(x - OPEN_SEA.x0, x1 - x) / XMAS_FADE));
    if (a > 0) {
      const b = blocked[k];
      const i0 = Math.round((x - OPEN_SEA.x0) / XMAS_STEP);
      // 걸리는 칸까지 거리 (칸 가운데에서 반 칸 앞 — 미끄럽게 흐려지게)
      for (let j = -reach - 1; j <= reach + 1 && a > 0; j++)
        if (b[i0 + j]) a = Math.min(a, Math.max(0, Math.abs(x - (OPEN_SEA.x0 + (i0 + j) * XMAS_STEP)) - XMAS_STEP / 2) / XMAS_FADE);
    }
    return { x, y: l.y, dir: l.dir, a };
  });
}
/**
 * 12/13 운영자 「크리스마스 배가 유빙 위에 겹쳐 지나가 어색해」: 크리스마스 판에선 뱃길 띠에 물 위 물건(유빙·떠다니는 것·물 위로 나오는 생물)을 두지 않는다.
 * 뱃길 y는 고정이라 시각과 상관없이 비켜 간다. y = 물건 바닥 줄(그림 아래 끝), h = 물건 높이, pad = 띠 위아래 여유
 */
export function inXmasLane(y: number, h: number, pad = 14): boolean {
  return XMAS_SHIP_LANES.some((l) => y + pad > l.y - XMAS_SHIP_SIZE.h && y - h - pad < l.y);
}
