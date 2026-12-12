// 12/9 바닷가 「달물결 양식장」 그림 (등대 동쪽 앞바다). 자리·막기·입장권은 game/sea/farm/SeaFarm, 숫자(판 칸·가두리·사다리)는 protocol seaFarm.ts.
// 나무 부잔교로 이은 그물 가두리 여섯 칸(3×2) + 동쪽 관리 오두막 마루(입장권 창구·현황판) + 관리선. 칸마다 북쪽에 좌대 발판(의자 하나·낚싯대 받침·번호 말뚝과 작은 현황등).
// 12/9 운영자 「전체적으로 더 키워야」 → 정수 배 확대 없이 1배 도트로 다시 그림 (가두리 78×42 · 발판 28×16 · 오두막 55폭 · 관리선 67폭 — protocol seaFarm.ts).
// 현황등(빈 칸 초록 · 입장 중 빨강)은 그림에 초록 자리만 그려 두고 장면 SeaFarm이 캠핑장 매표소와 같은 lampArt로 실시간 덧그린다.
// 판(concept): default / winter(눈·고드름) / christmas(눈 + 전구 줄·트리·리스·리본).
// 원점 = 그림 왼쪽 위 (월드 FARM_X0, FARM_Y0). 층: floor(물 위 판·그물) / hut / posts(등불 말뚝·사다리 손잡이) / boat / deco(크리스마스 트리·전구 줄)

// 12/12 둥근 양식장으로 바꾸며 예전 사각 판 숫자는 여기에만 남긴다 — 관리 오두막·관리선·등불 말뚝·사다리 그림을 이 판에서 그려 잘라 쓴다 (legacyFarmArt)
type LBox = { x0: number; x1: number; y0: number; y1: number };
const FARM_W = 402;
const FARM_H = 192;
const FRAME_W = 10;
const FRAME_X = [12, 112, 212, 312] as const;
const WALK = { x0: 12, x1: 321, y0: 32, y1: 47 } as const;
const MID = { y0: 108, y1: 119 } as const;
const BOT = { y0: 180, y1: 187 } as const;
const PLAT = { x0: 322, x1: 397, y0: 6, y1: 119 } as const;
const PENS: readonly (LBox & { n: number })[] = [1, 2, 3, 4, 5, 6].map((n) => {
  const x0 = FRAME_X[(n - 1) % 3] + FRAME_W;
  const y0 = n <= 3 ? WALK.y1 + 1 : MID.y1 + 1;
  return { n, x0, x1: x0 + 89, y0, y1: y0 + 59 };
});
const DECK_HALF = 18;
const DECK_D = 16;
const penDeck = (p: LBox): LBox => {
  const cx = (p.x0 + p.x1 + 1) / 2;
  return { x0: cx - DECK_HALF, x1: cx + DECK_HALF - 1, y0: p.y0, y1: p.y0 + DECK_D - 1 };
};
const LADDERS_X = [128, 228] as const;
const HUT = { x0: PLAT.x0 + 8, x1: PLAT.x0 + 62, top: 13, base: 66 } as const;
const BOAT = { x0: PLAT.x0 + 6, x1: PLAT.x1 - 3, y0: PLAT.y1 + 9, y1: PLAT.y1 + 29 } as const;
import {
  SEA_FARM_BOAT as RBOAT,
  SEA_FARM_BRIDGE as RBR,
  SEA_FARM_C as RC,
  SEA_FARM_HUT as RHUT,
  SEA_FARM_LADDERS as RLAD,
  SEA_FARM_LAND as RLAND,
  SEA_FARM_PADS as RPADS,
  SEA_FARM_RI as RRI,
  SEA_FARM_RO as RRO,
  SEA_FARM_RP as RRP,
  inSeaFarmPad,
  seaFarmDeckAt,
  type SeaFarmPad,
} from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { lampColors } from "../../camp/raftBoothArt";


type Rgb = number;
const rgb = (c: Rgb) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const A = rgb(a);
  const B = rgb(b);
  return (Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t);
};
const hash = (x: number, y: number, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** 0xRRGGBBAA 칸 */
export class G {
  readonly px: Uint32Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Uint32Array(w * h);
  }
  set(x: number, y: number, c: Rgb, a = 255): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = ((c << 8) | a) >>> 0;
  }
  /** 반투명 겹치기 (아래 색과 섞는다 — 빈 칸이면 그 알파로) */
  blend(x: number, y: number, c: Rgb, a: number): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const v = this.px[y * this.w + x];
    const va = v & 255;
    if (!va) return this.set(x, y, c, a);
    const na = Math.min(255, Math.round(va + a * (1 - va / 255)));
    this.px[y * this.w + x] = ((mix(v >>> 8, c, a / 255) << 8) | na) >>> 0;
  }
  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.px[y * this.w + x];
  }
  solid(x: number, y: number): boolean {
    return (this.get(x, y) & 255) >= 200;
  }
  rect(x: number, y: number, w: number, h: number, c: Rgb, a = 255): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a);
  }
  hl(x0: number, x1: number, y: number, c: Rgb, a = 255): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, c, a);
  }
  vl(x: number, y0: number, y1: number, c: Rgb, a = 255): void {
    for (let y = y0; y <= y1; y++) this.set(x, y, c, a);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Rgb, a = 255): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) this.set(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), c, a);
  }
  /** 다른 칸 그림의 (sx,sy)~ w×h를 (dx,dy)에 얹는다 (빈 칸은 건너뜀) */
  paste(src: G, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const v = src.get(sx + i, sy + j);
        if (v & 255) this.set(dx + i, dy + j, v >>> 8, v & 255);
      }
  }
  circ(cx: number, cy: number, r: number, c: Rgb): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) this.set(x, y, c);
  }
  /** 바깥 테두리 (빈 칸 중 단단한 칸 옆 — 가장 어두운 이웃 색을 더 어둡게) */
  outline(k = 0.42, only?: (x: number, y: number) => boolean): this {
    const W = this.w;
    const H = this.h;
    const src = this.px.slice();
    const lum = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if ((src[y * W + x] & 255) !== 0) continue;
        if (only && !only(x, y)) continue;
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
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const v = src[ny * W + nx];
          if ((v & 255) < 200) continue;
          const l = lum(v >>> 8);
          if (l < bl) {
            bl = l;
            best = v >>> 8;
          }
        }
        if (best < 0) continue;
        this.px[y * W + x] = ((mix(mix(best, 0, k), 0x16121a, 0.3) << 8) | 254) >>> 0;
      }
    return this;
  }
}

// ── 색 ──
const WOOD = [0xf1d3a6, 0xe5c191, 0xd6ad7c, 0xc39869, 0xae845b];
const LIP = [0x9a7048, 0x7c5636];
const NAIL = 0x8a6a4a;
const SNOW = 0xf6fbff;
const SNOW_S = 0xdbe7f4;
const ROPE = 0xe6d8b4;
const ROPE_D = 0xb8a47c;
const FLOAT_O = 0xf2803e;
const FLOAT_W = 0xf4f0e6;
const DRUM = [0x4a8ad0, 0x3466a8, 0x7cb4ea, 0x2a5490];
const BULBS = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff];
const IRON = [0xb4bcc4, 0x8a929a, 0x5a626a, 0x3a3a44];
const DARK = 0x2a2a34;

/** 관리 오두막 (그림 좌표 — protocol SEA_FARM_HUT과 같은 벽·받침) */
const HX0 = HUT.x0;
const HX1 = HUT.x1;
const HB = HUT.base;
/** 벽 위 · 지붕 위 · 처마 끝 */
const HT = 40;
const RT = 19;
const RB = HT + 1;
/** 매표 창 (창구 — 앞에 서서 E). protocol SEA_FARM_COUNTER x = 이 창 가운데 */
const FARM_WINDOW = { x: HX0 + 18, y: HT + 6, w: 16, h: 11 } as const;
/** 현황판 (2열×3줄 번호 + 등 — 캠핑장 좌대 매표소 현황판과 같은 짜임) */
const BOARD = { x0: HX0 + 37, x1: HX0 + 52, y0: HT + 2, y1: HB - 2 } as const;
/** 관리 마루 남동쪽 모서리 짐 (판마다 — 기본: 생선 상자·드럼통 · 겨울: 눈사람 · 크리스마스: 트리). 막이는 SeaFarm이 이 칸으로 */
const FARM_CORNER = { x0: PLAT.x1 - 17, x1: PLAT.x1 - 1, y0: PLAT.y1 - 13, y1: PLAT.y1 - 2 } as const;

type LegacyArt = {
  floor: G;
  hut: G;
  posts: G;
  boat: G;
  deco: G;
  rods: G;
  /** 밤에 켜지는 오두막 창·관리선 창 (어둠만큼 겹친다) */
  lit: G;
  /** 깊이 기준 (그림 좌표 y — 사람 발 y와 비교) */
  hutBase: number;
  postsBase: number;
  boatBase: number;
  decoBase: number;
  /** posts를 북쪽(부잔교·마루)·가운데(가운데 판)·남쪽(아래 판)으로 나누는 줄 둘 · deco를 나누는 줄 */
  postsSplit: number;
  postsSplit2: number;
  decoSplit: number;
  /** 등불 빛 [x, y] · 창 [x, y] · 부표 신호등 [x, y, 색] · 전구 [x, y, 색] (그림 좌표) */
  lamps: [number, number][];
  windows: [number, number][];
  beacons: [number, number, number][];
  bulbs: [number, number, number][];
  /** 12/10 사다리 손잡이 기둥 꼭대기 주황 등 [x, y] (헤엄쳐 오는 사람이 사다리를 찾게 — 낮에도 살짝, 밤엔 빛) */
  ladderLamps: [number, number][];
  /** 현황판 등 (n번 칸 = i + 1, 2×2 등 왼쪽 위 — 장면이 캠핑장 lampArt로 덧그린다) */
  boardLamps: { x: number; y: number }[];
  /** 칸 번호 말뚝 위 작은 등 (2×2 왼쪽 위) */
  penLamps: { n: number; x: number; y: number }[];
};

const snowy = (c: MapConcept) => c !== "default";

/** 눈 얼룩 (단단한 칸 위만) */
function snowPatches(g: G, n: number, seed: number, area: (x: number, y: number) => boolean, rw = 4, rh = 1): void {
  for (let i = 0; i < n; i++) {
    const sx = Math.floor(hash(i, seed, 1) * g.w);
    const sy = Math.floor(hash(i, seed, 2) * g.h);
    if (!area(sx, sy)) continue;
    const w = rw + Math.floor(hash(i, seed, 3) * rw);
    const h = rh + Math.floor(hash(i, seed, 4) * (rh + 1));
    for (let y = -h; y <= h; y++)
      for (let x = -w; x <= w; x++)
        if ((x / (w + 0.5)) ** 2 + (y / (h + 0.5)) ** 2 <= 1 - hash(sx + x, sy + y, seed) * 0.3 && area(sx + x, sy + y) && g.solid(sx + x, sy + y)) g.set(sx + x, sy + y, y > 0 && y === h ? SNOW_S : SNOW);
  }
}

// ── 판자 ──
/** 가로 부잔교 (판자가 세로로 놓임 — 4px 판, 판마다 조금 다른 색·나뭇결·이음매, 끝에 못) */
function hWalk(g: G, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  const face1 = y1 - 2;
  for (let x = x0; x <= x1; x++) {
    const b = Math.floor((x - x0) / 4);
    const tone = hash(b, seed, 7);
    const base = tone < 0.25 ? WOOD[2] : tone < 0.7 ? WOOD[1] : WOOD[0];
    const seam = (x - x0) % 4 === 3;
    // 판 몇 장은 중간에 이음매 (판 끝이 엇갈려 만난다) · 가운데 줄 나뭇결
    const joint = face1 - y0 >= 10 && hash(b, seed, 14) < 0.32 ? y0 + 3 + Math.floor(hash(b, seed, 13) * (face1 - y0 - 6)) : -1;
    const grain = (x - x0) % 4 === 1 && hash(b, seed, 9) < 0.55;
    for (let y = y0; y <= face1; y++) {
      let c = seam ? WOOD[3] : base;
      if (!seam && y === y0) c = mix(base, 0xffffff, 0.25);
      else if (!seam && y === joint) c = WOOD[3];
      else if (!seam && y === joint + 1) c = mix(base, 0xffffff, 0.18);
      else if (grain && hash(x, y >> 1, seed + 3) < 0.5) c = mix(base, WOOD[3], 0.4);
      else if (!seam && hash(x, y, seed) < 0.02) c = WOOD[3];
      g.set(x, y, c);
    }
    if (!seam && (x - x0) % 8 === 1) {
      g.set(x, y0 + 1, NAIL);
      g.set(x, face1 - 1, NAIL);
    }
    g.set(x, face1 + 1, LIP[0]);
    g.set(x, face1 + 2, LIP[1]);
  }
}
/** 세로 테 (판자가 가로로 — 4줄마다 이음, 왼쪽 밝은 모서리 · 오른쪽 그늘 턱) */
function vFrame(g: G, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  for (let y = y0; y <= y1; y++) {
    const b = Math.floor((y - y0) / 4);
    const tone = hash(b, seed, 3);
    const base = tone < 0.3 ? WOOD[2] : tone < 0.75 ? WOOD[1] : WOOD[0];
    const seam = (y - y0) % 4 === 3;
    const joint = hash(b, seed, 5) < 0.3 ? x0 + 2 + Math.floor(hash(b, seed, 6) * (x1 - x0 - 4)) : -1;
    for (let x = x0; x <= x1; x++) {
      let c = seam ? WOOD[3] : base;
      if (x === x1) c = LIP[0];
      else if (x === x1 - 1 && !seam) c = mix(base, WOOD[3], 0.35);
      else if (x === x0 && !seam) c = mix(base, 0xffffff, 0.2);
      else if (x === joint && !seam) c = WOOD[3];
      else if (!seam && (y - y0) % 4 === 1 && hash(x >> 1, b, seed) < 0.3) c = mix(base, WOOD[3], 0.35);
      g.set(x, y, c);
    }
    if (!seam && (y - y0) % 8 === 1) {
      g.set(x0 + 1, y, NAIL);
      g.set(x1 - 2, y, NAIL);
    }
  }
}

/** 그물 가두리 안쪽 물 (반투명 — 아래 바다 물결이 비친다) */
function pen(g: G, p: (typeof PENS)[number], seed: number): void {
  const { x0, x1, y0, y1 } = p;
  const W = x1 - x0 + 1;
  const H = y1 - y0 + 1;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const dx = Math.min(x - x0, x1 - x) / W;
      const dy = (y - y0) / H;
      // 가장자리(그물 벽)는 짙고 가운데는 초록빛 깊은 물 · 북쪽 판 밑 그늘
      const e = Math.min(1, Math.min(dx * 4, ((y1 - y) / H) * 6));
      let a = 175 - Math.round(35 * e);
      let c = mix(0x0a2e3c, 0x165a62, e * 0.8 + dy * 0.15);
      if (y - y0 < 5) {
        c = mix(0x041820, c, (y - y0) / 5);
        a = 220 - (y - y0) * 10;
      }
      g.set(x, y, c, a);
    }
  // 그물코 (두 방향 사선, 아주 옅게) — 물속으로 비치는 그물
  for (let y = y0 + 3; y <= y1 - 1; y++)
    for (let x = x0 + 1; x <= x1 - 1; x++) {
      const u = (x + y) % 5;
      const v = (x - y + 600) % 5;
      if (u === 0 || v === 0) g.blend(x, y, 0x7ab8bc, u === 0 && v === 0 ? 80 : 44);
    }
  // 가운데 깊은 물 (물고기가 모이는 곳 — 살짝 짙은 타원)
  const cx = (x0 + x1) / 2;
  const cy = y0 + DECK_D + (H - DECK_D) / 2 + 1;
  const rx = W * 0.3;
  const ry = (H - DECK_D) * 0.28;
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const k = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (k <= 1) g.blend(x, y, 0x062430, Math.round(46 * (1 - k)));
    }
  // 그물 테 밧줄 (안쪽 1px 띄워) + 작은 뜸(흰·주황 번갈아)
  const r0x = x0 + 1;
  const r1x = x1 - 1;
  const r0y = y0 + 2;
  const r1y = y1 - 1;
  for (let x = r0x; x <= r1x; x++) {
    g.set(x, r0y, ROPE, 230);
    g.set(x, r1y, ROPE, 230);
    if ((x - r0x) % 6 === 3) g.set(x, r1y, ROPE_D, 230);
  }
  for (let y = r0y; y <= r1y; y++) {
    g.set(r0x, y, ROPE, 230);
    g.set(r1x, y, ROPE, 230);
  }
  let k = 0;
  const flo = (x: number, y: number) => {
    const c = k++ % 2 ? FLOAT_W : FLOAT_O;
    g.rect(x, y, 2, 2, c);
    g.set(x + 1, y + 1, mix(c, 0x000000, 0.25));
    g.blend(x - 1, y + 2, 0xd8f0f4, 70);
    g.blend(x + 2, y + 2, 0xd8f0f4, 70);
  };
  for (let x = r0x + 4; x < r1x - 2; x += 7) flo(x, r1y - 1);
  for (let y = r0y + 18; y < r1y - 3; y += 7) {
    flo(r0x, y);
    flo(r1x - 1, y);
  }
  // 반짝 물비늘 몇 점
  for (let i = 0; i < 8; i++) {
    const x = x0 + 4 + Math.floor(hash(i, seed, 11) * (W - 8));
    const y = y0 + DECK_D + 3 + Math.floor(hash(i, seed, 12) * (H - DECK_D - 6));
    g.blend(x, y, 0xbfe8ea, 110);
    g.blend(x + 1, y, 0xbfe8ea, 60);
  }
}

/** 3×5 숫자 (번호 말뚝·현황판) */
const DIG: Record<number, string[]> = {
  1: [".#.", "##.", ".#.", ".#.", "###"],
  2: ["##.", "..#", ".#.", "#..", "###"],
  3: ["##.", "..#", ".#.", "..#", "##."],
  4: ["#.#", "#.#", "###", "..#", "..#"],
  5: ["###", "#..", "##.", "..#", "##."],
  6: [".##", "#..", "###", "#.#", "###"],
};
function digit(g: G, x: number, y: number, n: number, c: Rgb): void {
  const rows = DIG[n];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rows[j][i] === "#") g.set(x + i, y + j, c);
}

/** 2×2 등 자리 (빈 칸 초록 — 장면이 실시간 주인 표로 초록·빨강 lampArt를 덧그린다) */
function lampSpot(g: G, x: number, y: number): void {
  const k = lampColors(true, false);
  g.set(x, y, k.c);
  g.set(x + 1, y, k.hi);
  g.set(x, y + 1, k.lo);
  g.set(x + 1, y + 1, k.c);
}

/** 좌대 발판 28×16: 판 · 접이 의자 · 낚싯대 받침 · 미끼통·아이스박스·태클 상자·뜰채 · 번호 말뚝(작은 현황등) */
function deck(g: G, p: (typeof PENS)[number], c: MapConcept, penLamps: LegacyArt["penLamps"]): void {
  const d = penDeck(p);
  // 발판 그림자 (그물 물 위) + 물에 박힌 받침 기둥 둘
  for (let x = d.x0 + 1; x <= d.x1 + 1; x++) {
    g.blend(x, d.y1 + 1, 0x041820, 130);
    g.blend(x, d.y1 + 2, 0x041820, 60);
  }
  for (const sx of [d.x0 + 2, d.x1 - 3]) {
    g.rect(sx, d.y1 + 1, 2, 2, 0x5a4030);
    g.blend(sx - 1, d.y1 + 3, 0xd8f0f4, 90);
    g.blend(sx + 2, d.y1 + 3, 0xd8f0f4, 90);
  }
  for (let y = d.y0; y <= d.y1; y++)
    for (let x = d.x0; x <= d.x1; x++) {
      const seam = (x - d.x0) % 4 === 3;
      const b = Math.floor((x - d.x0) / 4);
      let col = seam ? WOOD[3] : (b + p.n) % 3 === 0 ? WOOD[2] : (b + p.n) % 3 === 1 ? WOOD[1] : WOOD[0];
      if (!seam && (x - d.x0) % 4 === 1 && hash(x, y >> 1, p.n) < 0.4) col = mix(col, WOOD[3], 0.35);
      if (y >= d.y1 - 1) col = y === d.y1 ? LIP[1] : LIP[0];
      else if (x === d.x0) col = mix(col, 0xffffff, 0.15);
      else if (x === d.x1) col = mix(col, LIP[0], 0.5);
      g.set(x, y, col);
    }
  // 낚싯대 받침 (앞 끝 가로 쇠막대 + 꽂이 넷 — 낚싯대 그림 rods의 손잡이 자리와 같다)
  const cx = (d.x0 + d.x1 + 1) / 2;
  g.hl(d.x0 + 2, d.x1 - 2, d.y1 - 3, IRON[3]);
  g.hl(d.x0 + 2, d.x1 - 2, d.y1 - 4, IRON[2]);
  for (const ox of [-7, -2, 3, 8]) {
    g.set(cx + ox, d.y1 - 5, IRON[1]);
    g.set(cx + ox, d.y1 - 4, IRON[0]);
  }
  // 접이 의자 (가운데 — 파란 천 등받이·앉는 판, 은색 다리)
  g.rect(cx - 4, d.y0 + 3, 8, 3, 0x3a78b8);
  g.hl(cx - 4, cx + 3, d.y0 + 3, 0x6aaae0);
  g.rect(cx - 4, d.y0 + 6, 8, 4, 0x2a5a90);
  g.hl(cx - 4, cx + 3, d.y0 + 6, 0x4a86c4);
  g.vl(cx - 5, d.y0 + 4, d.y0 + 9, IRON[1]);
  g.vl(cx + 4, d.y0 + 4, d.y0 + 9, IRON[2]);
  g.set(cx - 4, d.y0 + 10, IRON[2]);
  g.set(cx + 3, d.y0 + 10, IRON[2]);
  // 미끼통 (오른쪽 뒤 — 흰 통 + 청록 뚜껑 + 손잡이)
  g.rect(d.x1 - 6, d.y0 + 3, 4, 4, 0xe8e2d0);
  g.hl(d.x1 - 6, d.x1 - 3, d.y0 + 3, 0x6ab0a0);
  g.vl(d.x1 - 3, d.y0 + 4, d.y0 + 6, 0xc8c2b0);
  g.hl(d.x1 - 5, d.x1 - 4, d.y0 + 2, 0x8a929a);
  // 아이스박스 (오른쪽 앞 — 하늘색 몸통 + 흰 뚜껑)
  g.rect(d.x1 - 7, d.y0 + 8, 5, 4, 0x5aa8d8);
  g.hl(d.x1 - 7, d.x1 - 3, d.y0 + 8, 0xf4f8fa);
  g.hl(d.x1 - 7, d.x1 - 3, d.y0 + 11, 0x3a7aa8);
  g.set(d.x1 - 5, d.y0 + 9, 0xf4f8fa);
  // 태클 상자 (왼쪽 앞 — 빨간 상자 + 노란 걸쇠)
  g.rect(d.x0 + 3, d.y0 + 8, 5, 3, 0xd8483c);
  g.hl(d.x0 + 3, d.x0 + 7, d.y0 + 8, 0xf07a6a);
  g.set(d.x0 + 5, d.y0 + 9, 0xffd04a);
  g.hl(d.x0 + 3, d.x0 + 7, d.y0 + 10, 0xa8302a);
  // 뜰채 (왼쪽 뒤, 판 위에 눕혀 둠 — 테 + 그물 + 자루)
  g.rect(d.x0 + 2, d.y0 + 2, 4, 4, 0x9ad0c8);
  g.set(d.x0 + 3, d.y0 + 3, 0x6aa8a0);
  g.set(d.x0 + 4, d.y0 + 4, 0x6aa8a0);
  g.hl(d.x0 + 2, d.x0 + 5, d.y0 + 2, 0x5a6a70);
  g.vl(d.x0 + 2, d.y0 + 2, d.y0 + 5, 0x5a6a70);
  g.hl(d.x0 + 6, d.x0 + 9, d.y0 + 6, 0x8a6a4a);
  // 번호 말뚝 (발판 왼쪽 바깥 — 흰 번호판 + 위에 작은 현황등) · 숫자는 그림 글자
  const px = d.x0 - 8;
  g.vl(px + 2, d.y0 + 3, d.y0 + 10, NAIL);
  g.vl(px + 3, d.y0 + 3, d.y0 + 10, 0x6a4a30);
  g.blend(px + 1, d.y0 + 11, 0xd8f0f4, 100);
  g.blend(px + 4, d.y0 + 11, 0xd8f0f4, 100);
  g.rect(px, d.y0 - 5, 6, 8, 0xf4efe2);
  g.hl(px, px + 5, d.y0 - 5, 0xffffff);
  g.hl(px, px + 5, d.y0 + 2, 0xc8bfa8);
  g.vl(px + 5, d.y0 - 4, d.y0 + 2, 0xd8d0bc);
  digit(g, px + 1, d.y0 - 4, p.n, 0x24406a);
  // 작은 현황등: 검은 갓 · 2×2 등 · 받침 (번호판 위)
  g.hl(px + 1, px + 4, d.y0 - 10, DARK);
  g.vl(px + 1, d.y0 - 9, d.y0 - 8, 0x3a3a44);
  g.vl(px + 4, d.y0 - 9, d.y0 - 8, 0x3a3a44);
  lampSpot(g, px + 2, d.y0 - 9);
  g.hl(px + 1, px + 4, d.y0 - 7, DARK);
  g.hl(px + 2, px + 3, d.y0 - 6, 0x6a4a30);
  penLamps.push({ n: p.n, x: px + 2, y: d.y0 - 9 });
  if (snowy(c)) {
    for (let x = d.x0; x <= d.x1; x++) if (hash(x, p.n, 31) < 0.55) g.set(x, d.y0, SNOW);
    g.hl(cx - 4, cx + 3, d.y0 + 3, SNOW);
    g.hl(d.x1 - 7, d.x1 - 3, d.y0 + 8, SNOW);
    g.hl(px, px + 5, d.y0 - 5, SNOW);
    g.hl(px + 1, px + 4, d.y0 - 11, SNOW);
  }
}

/** 물에 뜬 파란 드럼통 (판 아래 앞 가장자리에서 반쯤 보임) */
function drums(g: G, x0: number, x1: number, y: number, step: number, seed: number): void {
  for (let x = x0; x + 6 <= x1; x += step) {
    const xx = x + Math.floor(hash(x, seed, 2) * 3);
    g.rect(xx, y, 7, 3, DRUM[0]);
    g.hl(xx + 1, xx + 5, y, DRUM[2]);
    g.hl(xx, xx + 6, y + 2, DRUM[1]);
    g.vl(xx + 2, y, y + 2, DRUM[1]);
    g.vl(xx + 4, y, y + 2, DRUM[1]);
    g.set(xx + 6, y + 1, DRUM[3]);
    // 물 닿는 선
    g.hl(xx - 1, xx + 7, y + 3, 0xd8f0f4, 120);
  }
}

/** 판 모서리 쇠 계선주 (밧줄 걸이) */
function cleat(g: G, x: number, y: number): void {
  g.rect(x, y, 4, 3, 0x4a4a54);
  g.hl(x, x + 3, y, 0x7a7a88);
  g.set(x + 1, y + 1, 0x2a2a34);
  g.set(x + 2, y + 1, 0x2a2a34);
}

/** 예전 사각 판 그림 (12/9~12/12) — 둥근 양식장이 오두막·관리선·등불 말뚝·사다리·크리스마스 장식을 여기서 잘라 쓴다 */
function legacyFarmArt(concept: MapConcept): LegacyArt {
  const W = FARM_W;
  const H = FARM_H;
  const xmas = concept === "christmas";
  const snow = snowy(concept);
  const penLamps: LegacyArt["penLamps"] = [];

  // ── floor ──
  const f = new G(W, H);
  for (const p of PENS) pen(f, p, p.n * 13);
  // 판 그림자 (물 위로 떨어지는 짙은 줄 — 판 아래)
  for (let x = WALK.x0 + 1; x <= PLAT.x1 + 1; x++) {
    f.blend(x, BOT.y1 + 1, 0x0a2a38, 90);
    if (x > WALK.x1) f.blend(x, PLAT.y1 + 1, 0x0a2a38, 90);
  }
  for (let y = PLAT.y0 + 2; y <= PLAT.y1; y++) f.blend(PLAT.x1 + 2, y, 0x0a2a38, 70);
  // 부잔교·테·가운데 판·아래 판
  hWalk(f, WALK.x0, WALK.x1, WALK.y0, WALK.y1, 1);
  for (const fx of FRAME_X) vFrame(f, fx, fx + FRAME_W - 1, WALK.y1 + 1, BOT.y0 - 1, fx + 5);
  hWalk(f, WALK.x0, WALK.x1, MID.y0, MID.y1, 2);
  hWalk(f, WALK.x0, WALK.x1, BOT.y0, BOT.y1, 3);
  // 테 위 이음 쇠 (판이 만나는 네 모서리 — 볼트 둘)
  for (const fx of FRAME_X)
    for (const y of [WALK.y1 - 4, MID.y0 + 1, MID.y1 - 4, BOT.y0 + 1]) {
      f.rect(fx + 2, y, 6, 2, IRON[2]);
      f.hl(fx + 2, fx + 7, y, IRON[1]);
      f.set(fx + 3, y, IRON[0]);
      f.set(fx + 6, y, IRON[0]);
    }
  // 관리 마루 (오두막 받침 — 판자 세로) + 동쪽 턱
  hWalk(f, PLAT.x0, PLAT.x1, PLAT.y0, PLAT.y1, 4);
  for (let y = PLAT.y0; y <= PLAT.y1 - 2; y++) {
    f.set(PLAT.x1, y, LIP[0]);
    f.set(PLAT.x1 + 1, y, LIP[1]);
  }
  // 부잔교 → 마루 이음 (판 색 맞춰 이음선만)
  f.vl(PLAT.x0, WALK.y0, WALK.y1 - 2, WOOD[3]);
  f.vl(PLAT.x0, MID.y0, MID.y1 - 2, WOOD[3]);
  // 판자 위 눈 (판자만 깔린 지금 — 발판·소품은 아래에서 따로 눈을 얹는다)
  if (snow) {
    const onDeck = (x: number, y: number) => f.solid(x, y) && !PENS.some((p) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1);
    snowPatches(f, 220, 7, onDeck, 3, 1);
    // 판 북쪽 가장자리를 따라 쌓인 눈 줄
    for (let x = WALK.x0; x <= WALK.x1; x++) {
      if (hash(x, 1, 41) < 0.7 && f.solid(x, WALK.y0)) f.set(x, WALK.y0, SNOW);
      if (hash(x, 7, 41) < 0.35 && f.solid(x, WALK.y0 + 1)) f.set(x, WALK.y0 + 1, SNOW_S);
      if (hash(x, 2, 41) < 0.6 && f.solid(x, MID.y0)) f.set(x, MID.y0, SNOW);
      if (hash(x, 3, 41) < 0.6 && f.solid(x, BOT.y0)) f.set(x, BOT.y0, SNOW);
    }
    // 관리 마루 북쪽 끝 눈 (덩어리로)
    for (let x = PLAT.x0; x <= PLAT.x1; x++) if (hash(x >> 1, 4, 41) < 0.75) f.set(x, PLAT.y0, SNOW);
  }
  // 앞 가장자리 드럼통 (아래 판 남쪽 전부, 마루 남쪽)
  drums(f, WALK.x0 + 2, WALK.x1 - 2, BOT.y1 + 1, 12, 5);
  drums(f, PLAT.x0 + 3, PLAT.x1 - 2, PLAT.y1 + 1, 11, 6);
  // 좌대 발판 여섯
  for (const p of PENS) deck(f, p, concept, penLamps);
  // 사다리 (부잔교 북쪽 가장자리 — 물에서 올라오는 쇠 사다리, 손잡이는 posts 층)
  // 12/10 운영자 「사다리 위치가 잘 안 보인다」 → 물 밖 8칸 + 물속으로 비치는 6칸 (가로대 더) · 둘레 흰 물결 고리 · 손잡이 기둥은 크게 (posts 층)
  for (const lx of LADDERS_X) {
    // 물결 고리 (사다리 밑 둘레 — 흰 점선 타원 둘, 바깥은 옅게)
    const fy = WALK.y0 - 11;
    for (const [rx, ry, al] of [
      [9, 4, 120],
      [13, 6, 60],
    ] as const)
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * Math.PI * 2;
        if (i % 7 === 6) continue;
        const x = Math.round(lx - 0.5 + Math.cos(a) * rx);
        const y = Math.round(fy + Math.sin(a) * ry);
        if (y >= WALK.y0 - 1) continue;
        f.blend(x, y, 0xeefaff, al);
      }
    // 물속 (가로대 셋 — 물빛에 묻혀 옅게)
    for (let y = WALK.y0 - 14; y < WALK.y0 - 8; y++) {
      const k = (WALK.y0 - 8 - y) / 6;
      const al = Math.round(150 - k * 90);
      f.blend(lx - 5, y, 0x9ab4c0, al);
      f.blend(lx + 3, y, 0x9ab4c0, al);
      f.blend(lx - 4, y, 0xc8dae2, al);
      f.blend(lx + 4, y, 0x7a909c, al);
      if ((WALK.y0 - y) % 2 === 1) for (let x = lx - 3; x <= lx + 2; x++) f.blend(x, y, 0xb8ccd6, al);
    }
    // 물 밖 (쇠 기둥 둘 + 가로대 넷)
    for (let y = WALK.y0 - 8; y < WALK.y0; y++) {
      f.set(lx - 5, y, IRON[1]);
      f.set(lx - 4, y, IRON[0]);
      f.set(lx + 3, y, IRON[1]);
      f.set(lx + 4, y, IRON[2]);
    }
    for (let y = WALK.y0 - 7; y < WALK.y0; y += 2) {
      f.hl(lx - 3, lx + 2, y, IRON[0]);
      f.hl(lx - 3, lx + 2, y + 1, 0x16323e, 120);
    }
    // 물 닿는 곳 거품 · 사다리 그림자
    f.hl(lx - 6, lx + 5, WALK.y0 - 9, 0xe0f4f8, 170);
    f.hl(lx - 4, lx + 3, WALK.y0 - 10, 0xe0f4f8, 80);
  }
  // 모서리 계선주
  cleat(f, WALK.x0 + 1, WALK.y0 + 2);
  cleat(f, WALK.x0 + 1, BOT.y1 - 5);
  cleat(f, WALK.x1 - 4, BOT.y1 - 5);
  cleat(f, PLAT.x1 - 21, PLAT.y1 - 4);
  // ── 마루 위 소품 ── 12/9 운영자 「창구 앞 데크는 깔끔하게, 장애물 없이」 → 상자·포대·밧줄 사리는 뺐다. 남동쪽 바깥 모서리 짐 하나만
  // 남동쪽 모서리 짐 (기본 판 — 생선 상자 둘 + 파란 드럼통. 겨울·크리스마스는 deco 층의 눈사람·트리)
  if (!snow) {
    const C = FARM_CORNER;
    const crate = (sx: number, sy: number) => {
      f.rect(sx, sy, 9, 5, 0x5ab0d8);
      f.hl(sx, sx + 8, sy, 0x8ad0f0);
      f.hl(sx, sx + 8, sy + 4, 0x3a80a8);
      f.vl(sx + 8, sy, sy + 4, 0x4a98c0);
      f.hl(sx + 2, sx + 6, sy + 2, 0x2a6a90);
    };
    crate(C.x0, C.y1 - 4);
    crate(C.x0 + 1, C.y1 - 9);
    // 파란 드럼통 (선 채로)
    const dx = C.x1 - 6;
    f.rect(dx, C.y0 + 2, 6, 9, DRUM[0]);
    f.hl(dx, dx + 5, C.y0 + 2, DRUM[2]);
    f.hl(dx, dx + 5, C.y0 + 5, DRUM[1]);
    f.hl(dx, dx + 5, C.y0 + 8, DRUM[1]);
    f.vl(dx + 5, C.y0 + 3, C.y0 + 10, DRUM[3]);
    f.vl(dx, C.y0 + 3, C.y0 + 10, mix(DRUM[0], 0xffffff, 0.2));
    for (let x = C.x0; x <= C.x1; x++) f.blend(x, C.y1 + 1, 0x5a4030, 80);
  }
  // 바닥 눈 · 고드름 (소품 위 눈은 소품마다)
  if (snow) {
    // 판 끝 고드름 (앞 가장자리 아래로 1~3px)
    for (let x = WALK.x0 + 1; x < PLAT.x1; x += 3 + Math.floor(hash(x, 5, 41) * 4)) {
      const yb = x < WALK.x1 ? BOT.y1 + 1 : PLAT.y1 + 1;
      const len = 1 + Math.floor(hash(x, 6, 41) * 3);
      for (let k = 0; k < len; k++) f.set(x, yb + 3 + k, k === len - 1 ? 0xc8e4f4 : 0xe8f6ff, 230);
    }
    // 뜸 위 눈 모자
    for (const p of PENS) for (let x = p.x0 + 5; x < p.x1 - 3; x += 7) f.set(x, p.y1 - 2, SNOW);
  }
  f.outline(0.42, (x, y) => !PENS.some((p) => x > p.x0 && x < p.x1 && y > p.y0 + 1 && y < p.y1));

  // ── hut (관리 오두막 — 하늘색 판자 벽, 붉은 함석 지붕, 문·창구(차양·판매대)·현황판, 간판·굴뚝·깃발) ──
  const hut = new G(W, H);
  const WALL = [0xb8dcea, 0x9ccbe0, 0x7eb0c8, 0x5e8eaa];
  for (let y = HT; y <= HB; y++)
    for (let x = HX0; x <= HX1; x++) {
      const k = (y - HT) % 4;
      let c = k === 3 ? WALL[2] : k === 0 ? WALL[0] : WALL[1];
      if (k === 1 && hash(x >> 2, y >> 2, 81) < 0.2) c = mix(WALL[1], WALL[2], 0.3);
      if (x === HX0) c = 0xf4efe2;
      else if (x === HX0 + 1) c = 0xd8d0bc;
      else if (x === HX1 || x === HX1 - 1) c = WALL[3];
      if (y >= HB - 1) c = y === HB ? 0x48525e : 0x5a6a78;
      hut.set(x, y, c);
    }
  // 처마 밑 그늘 (벽 맨 위 — 지붕이 덮는 두 줄 아래)
  hut.hl(HX0, HX1, HT + 2, 0x4e7a94);
  hut.hl(HX0, HX1, HT + 3, 0x7aa8c0, 140);
  // 문 (왼쪽 — 판자 문 · 둥근 창 · 손잡이 · 문틀 · 문턱 발판)
  const DX = HX0 + 4;
  const DY = HT + 7;
  hut.rect(DX - 1, DY - 1, 13, HB - DY, 0xf4efe2);
  hut.rect(DX, DY, 11, HB - DY - 1, 0x3e5a78);
  hut.rect(DX + 1, DY + 1, 9, HB - DY - 3, 0x4e6e90);
  hut.vl(DX + 3, DY + 1, HB - 3, 0x45648a);
  hut.vl(DX + 7, DY + 1, HB - 3, 0x45648a);
  hut.hl(DX + 1, DX + 9, DY + 9, 0x3e5a78);
  const PH = { x: DX + 5, y: DY + 5 };
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) {
      const r = Math.hypot(x, y);
      if (r <= 2.6) hut.set(PH.x + x, PH.y + y, r > 1.7 ? 0xd8c070 : x < 0 && y < 0 ? 0x9ac8e8 : 0x6aa0c8);
    }
  hut.set(DX + 8, DY + 11, 0xf0c060);
  hut.set(DX + 8, DY + 12, 0xc89a40);
  hut.hl(DX - 1, DX + 11, HB, 0x8a6a4a);
  // 창구 (매표 창 — 차양 · 미닫이 유리 · 말하는 구멍 · 판매대 · 「입장권」 표 그림)
  const Wn = FARM_WINDOW;
  hut.rect(Wn.x, Wn.y, Wn.w, Wn.h, 0xf4efe2);
  hut.rect(Wn.x + 1, Wn.y + 1, Wn.w - 2, Wn.h - 2, 0x2a4a68);
  hut.rect(Wn.x + 2, Wn.y + 2, 4, 3, 0x6aa0c8);
  hut.set(Wn.x + 2, Wn.y + 5, 0x5a90b8);
  hut.vl(Wn.x + Wn.w / 2, Wn.y + 1, Wn.y + Wn.h - 2, 0xd8d0bc);
  hut.rect(Wn.x + Wn.w / 2 + 3, Wn.y + Wn.h - 5, 3, 2, 0x1a3450);
  // 차양 (파랑·흰 줄무늬, 아래 끝 물결)
  for (let x = Wn.x - 2; x <= Wn.x + Wn.w + 1; x++) {
    const blue = Math.floor((x - Wn.x + 2) / 2) % 2 === 0;
    for (let y = Wn.y - 4; y <= Wn.y - 2; y++) hut.set(x, y, y === Wn.y - 4 ? (blue ? 0x6aaae0 : 0xffffff) : blue ? 0x3a78b8 : 0xf0f0ea);
    if ((x - Wn.x) % 2 === 0) hut.set(x, Wn.y - 1, blue ? 0x2a5a90 : 0xd8d8d0);
  }
  // 차양 그늘 (창 위 끝)
  hut.hl(Wn.x + 1, Wn.x + Wn.w - 2, Wn.y + 1, 0x1a3450);
  // 판매대 (창 아래 내민 나무 턱) + 받침 쇠 둘
  hut.hl(Wn.x - 2, Wn.x + Wn.w + 1, Wn.y + Wn.h, WOOD[1]);
  hut.hl(Wn.x - 2, Wn.x + Wn.w + 1, Wn.y + Wn.h + 1, LIP[0]);
  hut.set(Wn.x, Wn.y + Wn.h + 2, IRON[2]);
  hut.set(Wn.x + Wn.w - 1, Wn.y + Wn.h + 2, IRON[2]);
  // 판매대 위 표 두루마리 · 작은 종
  hut.rect(Wn.x + 1, Wn.y + Wn.h - 2, 3, 2, 0xf6eedc);
  hut.set(Wn.x + 2, Wn.y + Wn.h - 2, 0xd8483c);
  hut.set(Wn.x + Wn.w - 3, Wn.y + Wn.h - 1, 0xf0c060);
  hut.set(Wn.x + Wn.w - 2, Wn.y + Wn.h - 1, 0xc89a40);
  // 창 아래 표 그림 판 (크림 판 + 빨간 표)
  {
    const tx = Wn.x + 4;
    const ty = Wn.y + Wn.h + 3;
    hut.rect(tx, ty, 8, 5, 0xf2e6c8);
    hut.hl(tx, tx + 7, ty + 4, 0xd8c8a4);
    hut.rect(tx + 1, ty + 1, 6, 3, 0xd84a3a);
    hut.set(tx + 1, ty + 2, 0xf2e6c8);
    hut.set(tx + 6, ty + 2, 0xf2e6c8);
    hut.set(tx + 4, ty + 1, 0xf08a7a);
    hut.set(tx + 4, ty + 3, 0xf08a7a);
    hut.set(tx + 2, ty + 1, 0xf07a6a);
  }
  // 현황판 (짙은 초록 칠판: 크림 머리판 · 2열×3줄 = 번호 + 등) — 등은 장면이 실시간으로 덧그린다
  const boardLamps: LegacyArt["boardLamps"] = [];
  {
    const { x0: bx0, x1: bx1, y0: by0, y1: by1 } = BOARD;
    hut.rect(bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1, 0x4e3420);
    hut.rect(bx0 + 1, by0 + 1, bx1 - bx0 - 1, by1 - by0 - 1, 0x2a4a3c);
    hut.rect(bx0 + 1, by0 + 1, bx1 - bx0 - 1, 3, 0xf2e6c8);
    hut.hl(bx0 + 1, bx1 - 1, by0 + 3, 0xd8c8a4);
    hut.rect(bx0 + 5, by0 + 2, 6, 1, 0xd84a3a);
    hut.set(bx0 + 7, by0 + 2, 0xf2e6c8);
    for (let i = 0; i < 6; i++) {
      const col = i < 3 ? 0 : 1;
      const r = i % 3;
      const dx = bx0 + 2 + col * 7;
      const dy = by0 + 5 + r * 6;
      digit(hut, dx, dy, i + 1, 0xf2ecd8);
      lampSpot(hut, dx + 4, dy + 1);
      boardLamps.push({ x: dx + 4, y: dy + 1 });
    }
    hut.vl(bx0 + 8, by0 + 5, by1 - 2, 0x3e6050);
    // 걸어 둔 못 둘
    hut.set(bx0 + 3, by0 - 1, IRON[1]);
    hut.set(bx1 - 3, by0 - 1, IRON[1]);
  }
  // 지붕 (붉은 함석 — 골 무늬 · 위 용마루 · 녹 몇 점 · 앞 처마)
  const ROOF = [0xe06a4a, 0xc85038, 0xa43c2c, 0xf08a68];
  for (let y = RT; y <= RB; y++) {
    for (let x = HX0 - 3; x <= HX1 + 3; x++) {
      const m = (x - HX0 + 3) % 4;
      let c = m === 0 ? ROOF[2] : m === 1 ? ROOF[3] : ROOF[0];
      if (y - RT > 11 && m !== 0) c = mix(c, ROOF[1], 0.25);
      if (m !== 0 && hash(x, y, 91) < 0.03) c = 0xb0583a;
      if (y === RB || y === RB - 1) c = ROOF[1];
      if (y === RT) c = 0xf4a080;
      if (y === RT + 1) c = m === 0 ? ROOF[2] : 0xd8604a;
      if (x === HX0 - 3 || x === HX1 + 3) c = ROOF[2];
      hut.set(x, y, c);
    }
  }
  // 굴뚝 연통 (동쪽)
  hut.rect(HX1 - 11, RT - 6, 4, 7, IRON[1]);
  hut.vl(HX1 - 11, RT - 6, RT, IRON[0]);
  hut.hl(HX1 - 12, HX1 - 6, RT - 7, IRON[0]);
  hut.hl(HX1 - 12, HX1 - 6, RT - 6, IRON[2]);
  // 깃발 (지붕 동쪽 끝 — 하늘색 바탕에 흰 물결)
  hut.vl(HX1 + 1, RT - 9, RT, 0x6a5a4a);
  hut.set(HX1 + 1, RT - 10, 0xf0c060);
  hut.rect(HX1 + 2, RT - 9, 6, 4, 0x4a9ad8);
  hut.hl(HX1 + 2, HX1 + 7, RT - 7, 0xffffff);
  hut.set(HX1 + 3, RT - 8, 0xffffff);
  hut.set(HX1 + 6, RT - 6, 0xffffff);
  // 간판 (지붕 앞에 단 흰 판 — 넙치·물결 그림, 글자는 장면 이름표)
  const SX = HX0 + 5;
  const SY = RB - 13;
  hut.rect(SX, SY, 27, 10, 0xf6f0e0);
  hut.hl(SX, SX + 26, SY, 0xffffff);
  hut.hl(SX, SX + 26, SY + 9, 0xc8bca0);
  hut.vl(SX + 26, SY + 1, SY + 8, 0xd8ccb0);
  hut.set(SX + 3, SY - 1, IRON[2]);
  hut.set(SX + 23, SY - 1, IRON[2]);
  // 넙치 (납작한 갈색 마름모 + 꼬리 + 점무늬)
  for (let y = -3; y <= 3; y++) for (let x = -6 + Math.abs(y); x <= 6 - Math.abs(y); x++) hut.set(SX + 10 + x, SY + 5 + y, y < 0 ? 0xb08060 : 0x8a6048);
  hut.rect(SX + 17, SY + 3, 2, 5, 0x8a6048);
  hut.set(SX + 19, SY + 2, 0x8a6048);
  hut.set(SX + 19, SY + 7, 0x8a6048);
  hut.set(SX + 6, SY + 4, 0x1a1a22);
  hut.set(SX + 7, SY + 3, 0x1a1a22);
  hut.set(SX + 11, SY + 5, 0x6a4a38);
  hut.set(SX + 13, SY + 4, 0x6a4a38);
  // 물결 두 줄
  for (const [wy, c] of [
    [SY + 3, 0x3a6ab8],
    [SY + 6, 0x5a9ad8],
  ] as [number, number][])
    for (let x = SX + 21; x <= SX + 24; x++) hut.set(x, wy + ((x & 1) === 0 ? 0 : 1), c);
  // 지붕 앞 물받이 끝 쇠 고리 둘 (전구 줄 거는 자리)
  if (snow) {
    // 지붕 눈 (두껍게, 앞 가장자리 처짐) + 고드름
    for (let y = RT - 1; y <= RB - 3; y++)
      for (let x = HX0 - 4; x <= HX1 + 4; x++) {
        if (!hut.solid(x, y) && y !== RT - 1) continue;
        if (y === RT - 1 && (x < HX0 - 2 || x > HX1 + 2)) continue;
        if (x >= SX && x <= SX + 26 && y >= SY && y <= SY + 9) continue;
        if (y > RB - 7 && hash(x, y, 51) < (y - (RB - 7)) * 0.3) continue;
        // 골 무늬가 눈 밑으로 살짝 비친다 · 아래쪽은 그늘 · 맨 위는 밝게
        const ridge = (x - HX0 + 3) % 4 === 0 && y > RT + 1;
        hut.set(x, y, y >= RB - 6 ? SNOW_S : y <= RT ? 0xffffff : ridge ? 0xe4eef8 : SNOW);
      }
    for (let x = SX - 1; x <= SX + 27; x++) {
      if (hut.solid(x, SY + 10) && (hut.get(x, SY + 10) >>> 8) !== SNOW) hut.set(x, SY + 10, SNOW_S);
      }
    hut.hl(SX, SX + 26, SY, SNOW);
    for (let x = HX0 - 2; x <= HX1 + 2; x += 2 + Math.floor(hash(x, 9, 52) * 3)) {
      const len = 1 + Math.floor(hash(x, 8, 52) * 4);
      for (let k = 0; k < len; k++) hut.set(x, RB + 1 + k, k === len - 1 ? 0xbcdcf0 : 0xe8f6ff);
    }
    hut.rect(HX1 - 12, RT - 8, 7, 2, SNOW);
    // 차양·판매대·현황판 위 눈
    hut.hl(Wn.x - 2, Wn.x + Wn.w + 1, Wn.y - 4, SNOW);
    hut.hl(Wn.x - 1, Wn.x + Wn.w, Wn.y + Wn.h, SNOW);
    hut.hl(BOARD.x0, BOARD.x1, BOARD.y0, SNOW);
  }
  const bulbs: [number, number, number][] = [];
  const hutBulbs = bulbs.length;
  if (xmas) {
    // 문 리스 (초록 고리 + 빨간 리본 + 금빛 열매)
    const cx = DX + 5;
    const cy = DY + 5;
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const r = Math.hypot(x, y);
        if (r <= 4.2 && r >= 2.4) hut.set(cx + x, cy + y, hash(x, y, 61) < 0.3 ? 0x5ac070 : 0x2a8a48);
      }
    hut.set(cx - 1, cy + 4, 0xe83a3a);
    hut.set(cx + 1, cy + 4, 0xe83a3a);
    hut.set(cx, cy + 4, 0xff6a5a);
    hut.set(cx - 2, cy + 5, 0xc82a2a);
    hut.set(cx + 2, cy + 5, 0xc82a2a);
    for (const [bx, by] of [
      [cx - 3, cy - 2],
      [cx + 3, cy + 1],
      [cx + 1, cy - 4],
    ])
      hut.set(bx, by, 0xffd04a);
    // 처마 끝 전구 줄 (벽 위로 작게 처짐)
    for (let x = HX0 - 2; x <= HX1 + 2; x++) {
      const t = ((x - HX0 + 2) % 14) / 14;
      const yy = RB + 1 + Math.round(2 * 4 * t * (1 - t));
      hut.set(x, yy, 0x2a3a2a);
      if ((x - HX0) % 4 === 1) bulbs.push([x, yy + 1, BULBS[((x - HX0) >> 2) % 4]]);
    }
    // 창구 차양에 빨간 리본
    hut.set(Wn.x - 2, Wn.y - 3, 0xe83a3a);
    hut.set(Wn.x + Wn.w + 1, Wn.y - 3, 0xe83a3a);
  }
  hut.outline(0.45);
  for (const [bx, by, c] of bulbs.slice(hutBulbs)) hut.set(bx, by, c);
  const decoBulbs = bulbs.length;
  // 밤 창 불빛 겹 (창구 유리 · 문 둥근 창)
  const lit = new G(W, H);
  for (let y = Wn.y + 1; y < Wn.y + Wn.h - 1; y++)
    for (let x = Wn.x + 1; x < Wn.x + Wn.w - 1; x++) {
      if (x === Wn.x + Wn.w / 2) continue;
      lit.set(x, y, y < Wn.y + 3 ? 0xfff0b0 : 0xffd070);
    }
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) lit.set(PH.x + x, PH.y + y, 0xffe090);

  // ── posts (등불 말뚝 · 사다리 손잡이 · 모서리 큰 부표) ──
  const posts = new G(W, H);
  const lamps: [number, number][] = [];
  const beacons: [number, number, number][] = [];
  const post = (x: number, base: number, hgt: number) => {
    posts.rect(x, base - hgt, 2, hgt, 0x8a6a4a);
    posts.vl(x, base - hgt, base - 1, 0xb08a60);
    posts.set(x + 1, base - hgt + 3, 0x6a4a30);
    // 등불 (검은 쇠 갓 + 노란 유리)
    const ly = base - hgt - 5;
    posts.rect(x - 1, ly, 4, 1, DARK);
    posts.rect(x - 1, ly + 1, 4, 3, 0xf6d88a);
    posts.set(x, ly + 2, 0xfff4c8);
    posts.vl(x - 1, ly + 1, ly + 3, 0x3a3a44);
    posts.vl(x + 2, ly + 1, ly + 3, 0x3a3a44);
    posts.rect(x - 1, ly + 4, 4, 1, DARK);
    posts.set(x, ly - 1, DARK);
    posts.set(x + 1, ly - 1, DARK);
    lamps.push([x + 1, ly + 2]);
    if (snow) {
      posts.hl(x - 1, x + 2, ly - 1, SNOW);
      posts.set(x, ly - 2, SNOW);
      posts.set(x + 1, ly - 2, SNOW);
    }
  };
  // 12/9 운영자: 북서쪽 모서리 말뚝·부표는 등대 끝 데크의 방석을 가려서 뺐다 → 서쪽 등은 가운데 판 서쪽 끝 (아무것도 안 가림)
  post(WALK.x0 + 1, MID.y1 - 1, 11);
  post(WALK.x1 - 3, WALK.y0 + 4, 12);
  post(WALK.x0 + 1, BOT.y0 + 4, 11);
  post(WALK.x1 - 3, BOT.y0 + 4, 11);
  post(PLAT.x1 - 3, HB + 4, 13);
  // 사다리 손잡이 기둥 둘 (12/10 운영자 「사다리가 잘 안 보인다」 → 부잔교 위로 높이 솟은 흰·주황 줄무늬 기둥 + 꼭대기 주황 등(밤엔 빛) + 서쪽 기둥 주황 깃발)
  const ladderLamps: [number, number][] = [];
  const LAD_TOP = WALK.y0 - 15;
  for (const lx of LADDERS_X)
    for (const sx of [lx - 5, lx + 4]) {
      const west = sx < lx;
      for (let y = LAD_TOP + 3; y <= WALK.y0 + 3; y++) {
        const band = Math.floor((y - LAD_TOP - 3) / 3) % 2 === 0;
        posts.set(sx, y, band ? 0xf2803e : 0xf6f2ea);
        posts.set(sx + (west ? -1 : 1), y, band ? 0xc85a28 : 0xc8c4bc);
      }
      // 손잡이 고리 (기둥 안쪽으로 휜 쇠 — 오를 때 잡는 곳)
      posts.set(sx + (west ? 1 : -1), WALK.y0 - 5, IRON[1]);
      posts.set(sx + (west ? 1 : -1), WALK.y0 - 4, IRON[2]);
      // 꼭대기 등 (검은 갓 · 주황 유리 2×2 · 받침)
      const ex = west ? sx - 1 : sx;
      posts.hl(ex - 1, ex + 2, LAD_TOP - 1, DARK);
      posts.rect(ex, LAD_TOP, 2, 2, 0xffa040);
      posts.set(ex, LAD_TOP, 0xffe0a0);
      posts.set(ex - 1, LAD_TOP, 0x3a3a44);
      posts.set(ex + 2, LAD_TOP, 0x3a3a44);
      posts.set(ex - 1, LAD_TOP + 1, 0x3a3a44);
      posts.set(ex + 2, LAD_TOP + 1, 0x3a3a44);
      posts.hl(ex - 1, ex + 2, LAD_TOP + 2, DARK);
      ladderLamps.push([ex + 1, LAD_TOP + 1]);
      if (snow) posts.hl(ex - 1, ex + 2, LAD_TOP - 2, SNOW);
      // 서쪽 기둥: 등 위 작은 주황 깃발 (바깥쪽으로 나부낌 — 해변에서 헤엄쳐 오며 보인다)
      if (west) {
        posts.vl(ex, LAD_TOP - 6, LAD_TOP - 2, 0x6a5a4a);
        for (let j = 0; j < 4; j++) posts.hl(ex - 1 - (3 - j), ex - 1, LAD_TOP - 6 + j, j === 0 ? 0xffb070 : 0xf26a2e);
        posts.set(ex - 4, LAD_TOP - 6, 0xf26a2e);
      }
    }
  // 모서리 큰 부표 (물 위 — 주황 공 + 밤 신호등)
  const buoy = (cx: number, cy: number, lightC: number) => {
    for (let y = -4; y <= 3; y++)
      for (let x = -4; x <= 4; x++) {
        const r = Math.hypot(x, y * 1.15);
        if (r <= 4.2) posts.set(cx + x, cy + y, r < 2 && x < 0 && y < 0 ? 0xffb080 : y >= 2 ? 0xc85a28 : 0xf2803e);
      }
    posts.hl(cx - 4, cx + 4, cy, 0xf4f0e6);
    posts.rect(cx - 1, cy - 8, 2, 4, 0x3a3a44);
    posts.rect(cx - 1, cy - 10, 2, 2, lightC);
    beacons.push([cx, cy - 9, lightC]);
    posts.hl(cx - 6, cx + 6, cy + 4, 0xd8f0f4, 110);
    posts.hl(cx - 4, cx + 4, cy + 5, 0xd8f0f4, 50);
    if (snow) {
      posts.hl(cx - 2, cx + 2, cy - 4, SNOW);
      posts.hl(cx - 3, cx + 3, cy - 3, SNOW);
    }
  };
  buoy(PLAT.x1 - 4, BOT.y0 + 1, 0x4ae06a);
  buoy(LADDERS_X[0] + 76, WALK.y0 - 14, 0xffd04a);
  if (xmas) {
    // 말뚝마다 빨간 리본
    for (const [lx, ly] of lamps) {
      posts.set(lx - 1, ly + 5, 0xe83a3a);
      posts.set(lx, ly + 5, 0xe83a3a);
      posts.set(lx - 2, ly + 6, 0xc82a2a);
      posts.set(lx + 1, ly + 6, 0xc82a2a);
    }
  }
  posts.outline(0.45);

  // ── boat (관리선 — 마루 남쪽에 매어 둠: 흰 배 · 조타실 · 사료 포대 · 선외기) ──
  const boat = new G(W, H);
  const windows: [number, number][] = [
    [Wn.x + Wn.w / 2, Wn.y + Wn.h / 2],
    [PH.x, PH.y],
  ];
  {
    const bx0 = BOAT.x0;
    const bx1 = BOAT.x1;
    const by0 = BOAT.y0;
    const by1 = BOAT.y1;
    const mid = (by0 + by1) / 2;
    const span = bx1 - bx0;
    const halfAt = (x: number) => {
      const t = (x - bx0) / span;
      const h = (by1 - by0) / 2;
      if (t < 0.04) return h * 0.85;
      return h * (t < 0.66 ? 1 : 1 - ((t - 0.66) / 0.34) ** 1.7);
    };
    // 물 그림자 (배 아래)
    for (let x = bx0; x <= bx1; x++) boat.blend(x, Math.round(mid + halfAt(x)) + 1, 0x0a2a38, 90);
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++) {
        const half = halfAt(x);
        const dy = y + 0.5 - mid;
        if (Math.abs(dy) > half) continue;
        const edge = Math.abs(dy) > half - 2;
        let c = edge ? (dy < 0 ? 0xf8f6f0 : 0xdcd8cc) : 0xa8c4d2;
        // 바닥 판 (길게 — 줄마다 조금 다른 색)
        if (!edge && Math.round(dy + 20) % 3 === 0) c = 0x98b4c4;
        if (!edge && x > bx0 + 26 && (x - bx0) % 11 === 0) c = 0xf4efe2; // 가로 앉을판
        boat.set(x, y, c);
      }
    // 옆 파란 띠 (아래 뱃전)
    for (let x = bx0 + 1; x <= bx1 - 8; x++) {
      const yb = Math.round(mid + halfAt(x)) - 1;
      boat.set(x, yb, 0x3a6ab8);
      boat.set(x, yb - 1, 0x5a8ad0);
    }
    // 조타실 (선미 쪽 — 흰 벽 · 파란 지붕 · 창)
    const cx0 = bx0 + 6;
    const cx1 = bx0 + 21;
    const cy0 = Math.round(mid - 7);
    const cy1 = Math.round(mid + 5);
    boat.rect(cx0, cy0 + 4, cx1 - cx0 + 1, cy1 - cy0 - 3, 0xf4f2ea);
    boat.vl(cx1, cy0 + 4, cy1, 0xd0ccc0);
    boat.rect(cx0 - 1, cy0, cx1 - cx0 + 3, 4, 0x3a78b8);
    boat.hl(cx0 - 1, cx1 + 1, cy0, 0x6aaae0);
    boat.hl(cx0 - 1, cx1 + 1, cy0 + 3, 0x2a5a90);
    boat.rect(cx0 + 3, cy0 + 6, 10, 3, 0x2a4a68);
    boat.rect(cx0 + 4, cy0 + 6, 3, 1, 0x8ac0e0);
    boat.vl(cx0 + 8, cy0 + 6, cy0 + 8, 0xf4f2ea);
    windows.push([cx0 + 8, cy0 + 7]);
    // 조타실 옆 구명 튜브
    {
      const rx = cx1 + 3;
      const ry = cy0 + 7;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const r = Math.hypot(x, y);
          if (r <= 3.2 && r >= 1.6) boat.set(rx + x, ry + y, Math.floor(((Math.atan2(y, x) + Math.PI) * 4) / Math.PI) % 2 ? 0xf6f2ea : 0xe8503a);
        }
    }
    // 사료 포대 둘 · 파란 통 (갑판 가운데)
    for (const [sx, sy] of [
      [bx0 + 30, Math.round(mid - 4)],
      [bx0 + 37, Math.round(mid - 2)],
    ] as [number, number][]) {
      boat.rect(sx, sy, 7, 5, 0xd8c08a);
      boat.hl(sx + 1, sx + 5, sy, 0xe8d4a4);
      boat.hl(sx, sx + 6, sy + 4, 0xb09460);
      boat.set(sx + 3, sy + 2, 0x4a8a5a);
    }
    boat.rect(bx0 + 46, Math.round(mid - 3), 5, 6, DRUM[0]);
    boat.hl(bx0 + 46, bx0 + 50, Math.round(mid - 3), DRUM[2]);
    boat.vl(bx0 + 50, Math.round(mid - 2), Math.round(mid + 2), DRUM[1]);
    // 뱃머리 쇠 고리
    boat.set(bx1 - 4, Math.round(mid), IRON[2]);
    // 선외기 (서쪽 끝 — 검은 몸통 · 회색 덮개 · 물보라)
    boat.rect(bx0 - 4, mid - 3, 5, 6, 0x3a3a44);
    boat.hl(bx0 - 4, bx0, mid - 3, 0x6a6a78);
    boat.set(bx0 - 3, mid - 2, 0x8a8a98);
    boat.hl(bx0 - 7, bx0 - 5, mid + 2, 0xe0f4f8, 140);
    boat.hl(bx0 - 6, bx0 - 5, mid + 1, 0xe0f4f8, 90);
    // 밧줄 (마루 계선주 → 뱃머리)
    for (let k = 0; k <= 8; k++) boat.set(bx1 - 14 - Math.round(k * 0.4), by0 - k, ROPE_D);
    // 물결
    boat.hl(bx0 - 2, bx1 + 2, by1 + 2, 0xd8f0f4, 120);
    boat.hl(bx0 + 4, bx1 - 6, by1 + 3, 0xd8f0f4, 50);
    if (snow) {
      for (let x = bx0 + 2; x < bx1 - 4; x++) if (hash(x, 3, 71) < 0.5) boat.set(x, by0 + 1, SNOW);
      boat.hl(cx0 - 1, cx1 + 1, cy0, SNOW);
      boat.hl(cx0, cx1, cy0 + 1, SNOW_S);
      boat.hl(bx0 + 31, bx0 + 35, Math.round(mid - 4), SNOW);
    }
  }
  boat.outline(0.45);

  // ── deco (부잔교 전구 줄 · 남동쪽 모서리: 크리스마스 트리 / 겨울 눈사람) ──
  const deco = new G(W, H);
  const C = FARM_CORNER;
  const cxC = Math.round((C.x0 + C.x1) / 2);
  if (xmas) {
    // 마루 남동쪽 모서리 트리 (층 셋 · 꼭대기 별 · 선물 상자)
    const tx = cxC;
    const tb = C.y1;
    const TH = 24;
    for (let y = 0; y < TH - 3; y++) {
      const tier = y < 7 ? y : y < 14 ? y - 4 : y - 8;
      const half = Math.floor(1 + tier * 0.62);
      for (let x = -half; x <= half; x++) deco.set(tx + x, tb - TH + y, x < -half / 3 ? 0x3a9a5a : x < half / 2 ? 0x2a7a46 : 0x1f6038);
    }
    deco.rect(tx - 1, tb - 3, 3, 3, 0x7a5236);
    // 선물 상자 둘
    deco.rect(tx - 7, tb - 3, 4, 3, 0xc83a3a);
    deco.vl(tx - 6, tb - 3, tb - 1, 0xffd04a);
    deco.rect(tx + 4, tb - 2, 4, 3, 0x3a78c8);
    deco.vl(tx + 5, tb - 2, tb, 0xf6f2ea);
    // 별
    deco.set(tx, tb - TH - 2, 0xfff0a0);
    deco.hl(tx - 1, tx + 1, tb - TH - 1, 0xffe060);
    deco.set(tx, tb - TH, 0xffd040);
    // 트리 전구 · 끝 눈
    for (let y = 2; y < TH - 4; y += 3) {
      const tier = y < 7 ? y : y < 14 ? y - 4 : y - 8;
      const half = Math.floor(1 + tier * 0.62);
      for (let x = -half + 1; x < half; x += 3) bulbs.push([tx + x + ((y >> 1) % 2), tb - TH + y, BULBS[(x + y + 8) % 4]]);
    }
    for (const yy of [0, 7, 14]) for (let x = -1; x <= 1; x++) deco.set(tx + x, tb - TH + yy + 1, SNOW);
    // 부잔교 북쪽 가장자리 전구 줄 (말뚝 사이 처짐 — 세로 테 위 작은 장대 둘)
    const sag = (x0: number, x1: number, y: number, depth: number) => {
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / (x1 - x0);
        const yy = Math.round(y + depth * 4 * t * (1 - t));
        deco.set(x, yy, 0x2a3a2a);
        if ((x - x0) % 5 === 2) bulbs.push([x, yy + 1, BULBS[Math.floor(x / 5) % 4]]);
      }
    };
    // 북쪽은 등대 끝 데크 밑(서쪽 첫 칸)을 비우고 첫 세로 테 장대부터
    // 12/10 사다리가 세로 테 바로 동쪽으로 와서 장대는 테 서쪽으로 (사다리 깃발·기둥과 안 붙게)
    const poleN = [FRAME_X[1] - 4, FRAME_X[2] - 4, WALK.x1 - 2];
    for (let i = 0; i < poleN.length - 1; i++) sag(poleN[i], poleN[i + 1], WALK.y0 - 9, 5);
    for (const px of poleN.slice(0, -1)) deco.vl(px, WALK.y0 - 10, WALK.y0 + 1, 0x8a6a4a);
    // 남쪽 앞 가장자리 (아래 판 앞으로 늘어진 줄 — 물 위에 비친다)
    const poleS = [WALK.x0 + 2, ...poleN];
    for (let i = 0; i < poleS.length - 1; i++) sag(poleS[i], poleS[i + 1], BOT.y1 - 1, 4);
    for (const px of poleS.slice(1, -1)) deco.vl(px, BOT.y1 - 2, BOT.y1 + 3, 0x8a6a4a);
    for (const [bx, by, c] of bulbs.slice(decoBulbs)) deco.set(bx, by, c);
  }
  if (concept === "winter") {
    // 마루 남동쪽 모서리 눈사람 (관리인이 만든 — 털모자·목도리·삽)
    const sx = cxC;
    const sb = C.y1;
    deco.circ(sx, sb - 4, 4.6, SNOW);
    deco.circ(sx, sb - 11, 3.4, SNOW);
    for (let y = sb - 8; y <= sb; y++) deco.set(sx + 4, y, SNOW_S);
    deco.set(sx - 1, sb - 12, 0x1a1a22);
    deco.set(sx + 1, sb - 12, 0x1a1a22);
    deco.set(sx, sb - 11, 0xf08a3a);
    deco.set(sx + 1, sb - 11, 0xf08a3a);
    deco.hl(sx - 3, sx + 3, sb - 8, 0xd8483c);
    deco.set(sx + 3, sb - 7, 0xd8483c);
    deco.set(sx + 3, sb - 6, 0xa8302a);
    deco.hl(sx - 2, sx + 2, sb - 15, 0x3a78b8);
    deco.hl(sx - 3, sx + 3, sb - 14, 0x2a5a90);
    deco.set(sx, sb - 16, 0xf6f2ea);
    deco.set(sx, sb - 5, 0x1a1a22);
    deco.set(sx, sb - 3, 0x1a1a22);
    // 기대 둔 눈삽
    deco.vl(sx - 7, sb - 9, sb - 2, 0x8a6a4a);
    deco.rect(sx - 8, sb - 2, 3, 2, IRON[1]);
  }
  deco.outline(0.45, (x, y) => {
    // 전구 줄 바깥 테는 안 그린다 (가늘게)
    const v = deco.get(x, y + 1) >>> 8;
    const u = deco.get(x, y - 1) >>> 8;
    return v !== 0x2a3a2a && !BULBS.includes(v) && u !== 0x2a3a2a && !BULBS.includes(u);
  });

  // ── rods (앉아 있을 때 낚싯대 넷 — 발판 앞 받침에서 그물 쪽으로 부채꼴, 찌는 장면이) ──
  const rods = new G(64, 40);
  {
    const ox = 32;
    const oy = 2;
    ROD_ENDS.forEach(([ex, ey], i) => {
      const sx = ox - 7 + i * 5;
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        rods.set(Math.round(sx + ex * 0.55 * t), Math.round(oy + 8 * t), k < 3 ? 0x2a2a34 : 0x6a4a2a);
      }
      // 줄 (가늘고 옅게)
      const rx = sx + ex * 0.55;
      const ry = oy + 8;
      const steps = 20;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        rods.set(Math.round(rx + (ox + ex - rx) * t), Math.round(ry + (oy + ey - ry) * t), 0xe8f0f4, 150);
      }
    });
  }

  return {
    floor: f,
    hut,
    posts,
    boat,
    deco,
    rods,
    lit,
    hutBase: HB,
    postsBase: BOT.y0 + 4,
    boatBase: BOAT.y1,
    decoBase: C.y1,
    postsSplit: HB + 6,
    postsSplit2: MID.y1 + 3,
    decoSplit: WALK.y0,
    lamps,
    ladderLamps,
    windows,
    beacons,
    bulbs,
    boardLamps,
    penLamps,
  };
}

/** 낚싯대 넷의 찌 자리 (rods 그림 받침 기준 — 장면 SeaFarm이 찌를 같은 자리에 올린다) */
const ROD_ENDS: readonly [number, number][] = [
  [-22, 17],
  [-8, 22],
  [8, 22],
  [22, 17],
];


// ════════════════════════════════════════════════════════════════════════════════════════════════
// 12/12 둥근 양식장 그림 (시안 4차 확정 — 1배 도트, 나무 데크). 모양 숫자는 protocol seaFarm.ts (SEA_FARM_C·RI·RO·PADS·LAND …).
//  - floor: 가두리 물(그물 없이 — 가장자리 짙고 가운데 초록빛) · 둘레 통로(바큇살 판자) · 안쪽 좌대 판(세로 판자 · 진한 나무 테) · 입구 마루·다리
//           · 판 앞면 턱 · 남쪽 둘레 아래 파란 드럼통 · 안쪽 밧줄 난간(좌대 목은 비움) · 좌대 소품(의자·깔개·받침·아이스박스·태클 상자·미끼통) · 좌대 목 게이트 막대
//  - objs(깊이 = 발밑 y): 파라솔 · 랜턴 · 게이트 기둥(번호판) · 둘레 등불 · 오두막·관리선·사다리 손잡이·마루 등불(12/9 그림 잘라 쓰기 — 판마다 눈 그대로) · 먹이 부표 · 환영 아치 · 크리스마스 트리
//  - spark(낮 햇빛 반짝) · glows(밤 빛) · 낚싯대 부채꼴(좌대마다, 찌는 장면이) · 고기 튀어 오르는 그림 3장

/** 그림 바탕 (월드 왼쪽 위 · 크기) — 원 둘레 + 사다리·찌·드럼통 여유 */
export const FARM_ART_X0 = RC.x - RRO - 12;
export const FARM_ART_Y0 = RLAND.y0 - 34;
export const FARM_ART_W = RRO * 2 + 24;
export const FARM_ART_H = RC.y + RRO + 16 - FARM_ART_Y0;

export type FarmObj = { key: string; g: G; x: number; y: number; depth: number; lit?: true };
export type FarmGlowKind = "lamp" | "win" | "beacon" | "bulb" | "low";
export type FarmGlow = { x: number; y: number; sc: number | readonly [number, number]; tint: number; day: number; night: number; kind: FarmGlowKind };
export type FarmRig = { n: number; g: G; x: number; y: number; depth: number; bobs: { x: number; y: number; c: number }[] };
export type FarmArt = {
  floor: G;
  spark: G;
  objs: FarmObj[];
  glows: FarmGlow[];
  rigs: FarmRig[];
  /** 좌대 목 게이트 가운데 작은 현황등 (2×2 왼쪽 위, 월드) · 오두막 현황판 등 (월드) */
  gateLamps: { n: number; x: number; y: number }[];
  boardLamps: { n: number; x: number; y: number }[];
  /** 밤 어둠 구멍 [x, y, 반지름, 세기] */
  lights: [number, number, number, number][];
};

const legacyCache = new Map<MapConcept, LegacyArt>();
const legacyOf = (c: MapConcept): LegacyArt => {
  let a = legacyCache.get(c);
  if (!a) legacyCache.set(c, (a = legacyFarmArt(c)));
  return a;
};
const cropG = (src: G, x0: number, y0: number, x1: number, y1: number): G => {
  const g = new G(x1 - x0 + 1, y1 - y0 + 1);
  g.paste(src, x0, y0, g.w, g.h, 0, 0);
  return g;
};
const PARASOL = [0xe85a4a, 0x3a8ad8, 0xf2b23a, 0x3ab08a, 0xd85aa0, 0x6a6ad8] as const;
const CLOTH = [0x3a78b8, 0x6aaae0, 0x2a5a90, 0x4a86c4] as const;
const DIG3: Record<number, string[]> = DIG;

export function farmArt(concept: MapConcept): FarmArt {
  const AX0 = FARM_ART_X0;
  const AY0 = FARM_ART_Y0;
  const AW = FARM_ART_W;
  const AH = FARM_ART_H;
  const L = (x: number) => x - AX0;
  const T = (y: number) => y - AY0;
  const Wx = (x: number) => x + AX0;
  const Hy = (y: number) => y + AY0;
  const old = legacyOf(concept);
  const snow = snowy(concept);
  const xmas = concept === "christmas";
  const f = new G(AW, AH);
  const objs: FarmObj[] = [];
  const glows: FarmGlow[] = [];
  const lights: [number, number, number, number][] = [];
  const deck = new Uint8Array(AW * AH);
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) if (seaFarmDeckAt(Wx(x) + 0.5, Hy(y) + 0.5)) deck[y * AW + x] = 1;
  const isDeck = (x: number, y: number) => x >= 0 && y >= 0 && x < AW && y < AH && deck[y * AW + x] === 1;
  const cx = L(RC.x);
  const cy = T(RC.y);
  const inPoolXY = (x: number, y: number) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < RRI;

  // ── 가두리 물 (그물 없이 — 12/9 양식장 물빛: 가장자리 짙고 가운데 초록빛, 북쪽 판 밑 그늘) ──
  for (let y = cy - RRI - 1; y <= cy + RRI + 1; y++)
    for (let x = cx - RRI - 1; x <= cx + RRI + 1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= RRI) continue;
      const e = Math.min(1, (RRI - d) / 34);
      let a = 182 - Math.round(40 * e);
      let c = mix(0x0a2e3c, 0x17606a, e * 0.85);
      const shade = Math.max(0, Math.min(1, -((y + 0.5 - cy) / RRI) * 1.6 + 0.3));
      if (RRI - d < 7 && shade > 0) {
        c = mix(c, mix(0x041820, c, (RRI - d) / 7), shade);
        a = Math.round(a + (220 - a) * shade);
      }
      if ((x * 3 + Math.round(Math.sin(y * 0.7 + x * 0.13) * 2) + y * 7) % 23 === 0 && e > 0.3) c = mix(c, 0x6ab8b8, 0.18);
      f.set(x, y, c, a);
    }
  for (let y = cy - 118; y <= cy + 118; y++)
    for (let x = cx - 118; x <= cx + 118; x++) {
      const k = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / 115;
      if (k <= 1) f.blend(x, y, 0x062430, Math.round(42 * (1 - k)));
    }

  // ── 판 ──
  for (let y = 0; y < AH; y++)
    for (let x = 0; x < AW; x++) {
      if (!isDeck(x, y)) continue;
      const wx = Wx(x) + 0.5;
      const wy = Hy(y) + 0.5;
      const d = Math.hypot(wx - RC.x, wy - RC.y);
      const onRing = d >= RRI && d <= RRO && !(wy <= RBR.y1 && wx >= RLAND.x0 && wx <= RLAND.x1 && wy >= RLAND.y0) && !(wx >= RBR.x0 && wx <= RBR.x1 && wy <= RBR.y1 && wy >= RBR.y0 && d > RRO - 2);
      let c: number;
      if (onRing) {
        // 둘레 통로: 바큇살 판자 (안 → 밖으로 놓인 판, 판마다 색·나뭇결, 가운데 이음)
        const ang = Math.atan2(wy - RC.y, wx - RC.x);
        const u = ((ang + Math.PI) * (RRI + RRO)) / 2 / 5;
        const b = Math.floor(u);
        const fr = u - b;
        const seam = fr > 0.8;
        const tone = hash(b, 3, 7);
        const base = tone < 0.25 ? WOOD[2] : tone < 0.7 ? WOOD[1] : WOOD[0];
        const jr = RRI + 8 + Math.floor(hash(b, 5, 13) * 12);
        c = seam ? WOOD[3] : base;
        if (!seam && Math.abs(d - jr) < 0.6 && hash(b, 9, 14) < 0.35) c = WOOD[3];
        else if (!seam && fr < 0.22) c = mix(base, 0xffffff, 0.14);
        else if (!seam && hash(Math.floor(d / 2), b, 11) < 0.12) c = mix(base, WOOD[3], 0.35);
        if (!seam && fr > 0.35 && fr < 0.55 && (Math.abs(d - RRI - 3) < 0.6 || Math.abs(d - RRO + 3) < 0.6) && b % 2 === 0) c = NAIL;
      } else {
        // 좌대 판·입구 마루·다리: 세로 판자 (12/9 부잔교와 같은 짜임)
        const b = Math.floor((x + 1000) / 4);
        const seam = (x + 1000) % 4 === 3;
        const tone = hash(b, 1, 7);
        const base = tone < 0.25 ? WOOD[2] : tone < 0.7 ? WOOD[1] : WOOD[0];
        const joint = hash(b, Math.floor(y / 26), 14) < 0.3 && y % 26 === 13;
        c = seam || joint ? WOOD[3] : base;
        if (!seam && (x + 1000) % 4 === 1 && hash(x, y >> 1, 3) < 0.28) c = mix(base, WOOD[3], 0.4);
        if (!seam && (x + 1000) % 8 === 1 && y % 13 === 2) c = NAIL;
      }
      f.set(x, y, c);
    }
  // 판 가장자리: 위는 밝은 줄, 아래는 앞면 턱 두 줄 · 물 그림자
  const lips: [number, number][] = [];
  for (let y = 0; y < AH; y++)
    for (let x = 0; x < AW; x++) {
      if (!isDeck(x, y)) continue;
      if (!isDeck(x, y - 1)) f.set(x, y, mix(f.get(x, y) >>> 8, 0xffffff, 0.22));
      if (!isDeck(x, y + 1)) lips.push([x, y]);
    }
  for (const [x, y] of lips) {
    f.set(x, y + 1, LIP[0]);
    f.set(x, y + 2, LIP[1]);
    if (!inPoolXY(x, y + 1)) {
      f.blend(x + 1, y + 3, 0x0a2a38, 90);
      f.blend(x + 1, y + 4, 0x0a2a38, 40);
    } else {
      f.blend(x, y + 3, 0x041820, 120);
      f.blend(x, y + 4, 0x041820, 60);
    }
  }
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) if (isDeck(x, y) && !isDeck(x + 1, y)) f.blend(x + 1, y + 2, 0x0a2a38, 70);
  // 좌대 판 테 (바깥이 물인 곳만 — 진한 나무 테)
  for (const p of RPADS) {
    const px = L(p.pc.x);
    const py = T(p.pc.y);
    for (let y = Math.floor(py - RRP - 2); y <= py + RRP + 2; y++)
      for (let x = Math.floor(px - RRP - 2); x <= px + RRP + 2; x++) {
        const dd = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (!isDeck(x, y) || dd < RRP - 2.2 || dd > RRP) continue;
        if (isDeck(Math.round(px + ((x + 0.5 - px) / dd) * (RRP + 2)), Math.round(py + ((y + 0.5 - py) / dd) * (RRP + 2)))) continue;
        f.set(x, y, mix(WOOD[3], LIP[0], 0.4));
      }
  }
  // 남쪽 둘레 아래 파란 드럼통 (반쯤)
  for (let i = 0; i < 360; i += 6) {
    const a = (i * Math.PI) / 180;
    if (Math.sin(a) < 0.25) continue;
    const x = Math.round(cx + Math.cos(a) * (RRO - 3));
    let by = Math.round(cy + Math.sin(a) * (RRO - 3));
    while (isDeck(x, by) || isDeck(x + 3, by) || isDeck(x - 3, by)) by++;
    by += 2;
    f.rect(x - 3, by, 7, 3, DRUM[0]);
    f.hl(x - 2, x + 2, by, DRUM[2]);
    f.hl(x - 3, x + 3, by + 2, DRUM[1]);
    f.vl(x - 1, by, by + 2, DRUM[1]);
    f.vl(x + 1, by, by + 2, DRUM[1]);
    f.set(x + 3, by + 1, DRUM[3]);
    f.hl(x - 4, x + 4, by + 3, 0xd8f0f4, 110);
    if (snow && i % 12 === 0) f.set(x + 1, by + 3, 0xd8ecf8, 200);
  }
  // 바깥 흰 물결 고리
  for (let i = 0; i < 1000; i++) {
    if (i % 9 > 5) continue;
    const a = (i / 1000) * Math.PI * 2;
    const r = RRO + 4 + Math.sin(i * 0.31) * 1.2;
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r + 2);
    if (isDeck(x, y) || isDeck(x, y - 1) || isDeck(x, y - 2) || isDeck(x, y - 3)) continue;
    f.blend(x, y, 0xe6f6fa, 70);
  }
  // 안쪽 밧줄 난간 (가두리 쪽 — 좌대 목은 비움)
  const nearPad = (wx: number, wy: number) => RPADS.some((p) => inSeaFarmPad(p, wx, wy, 4) || Math.hypot(wx - p.gm.x, wy - p.gm.y) < 30);
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * Math.PI * 2;
    const x = cx + Math.cos(a) * (RRI + 2.5);
    const y = cy + Math.sin(a) * (RRI + 2.5);
    if (nearPad(Wx(x), Hy(y))) continue;
    const sag = Math.abs(Math.sin(((i % 30) / 30) * Math.PI)) * 1.2;
    f.set(Math.round(x), Math.round(y - 3 + sag), ROPE);
    if (i % 30 === 0) {
      const X = Math.round(x);
      const Y = Math.round(y);
      for (let k = 0; k <= 3; k++) f.set(X, Y - k, k === 3 ? WOOD[0] : 0x8a6440);
      f.set(X + 1, Y, 0x6a4a30);
    }
  }
  // 판 위 눈 (겨울·크리스마스) — 소품을 얹기 전에
  if (snow) {
    snowPatches(f, 520, 7, (x, y) => isDeck(x, y), 3, 1);
    for (let x = 0; x < AW; x++) for (let y = 0; y < AH; y++) if (isDeck(x, y) && !isDeck(x, y - 1) && hash(x, y, 41) < 0.55) f.set(x, y, SNOW);
  }

  // ── 좌대 여섯 (안쪽 — 가두리 가운데를 본다) ──
  const gateLamps: FarmArt["gateLamps"] = [];
  const rigs: FarmRig[] = [];
  const postG = crop0(old.posts, 11, 100, 16, 118);
  for (const p of RPADS) padArt(p);
  function padArt(p: SeaFarmPad): void {
    const s = { x: L(p.seat.x), y: T(p.seat.y) };
    const vert = p.face === "down" || p.face === "up";
    const fx = p.face === "left" ? -1 : p.face === "right" ? 1 : 0;
    const fy = p.face === "down" ? 1 : p.face === "up" ? -1 : 0;
    // 받침 쇠막대 (보는 쪽 가장자리)
    const rk = { x: Math.round(L(p.rack.x)), y: Math.round(T(p.rack.y)) };
    if (vert) {
      f.hl(rk.x - 12, rk.x + 12, rk.y, IRON[3]);
      f.hl(rk.x - 12, rk.x + 12, rk.y - fy, IRON[2]);
      for (const o of [-9, -3, 3, 9]) {
        f.set(rk.x + o, rk.y - 2 * fy, IRON[1]);
        f.set(rk.x + o, rk.y - fy, IRON[0]);
      }
    } else {
      f.vl(rk.x, rk.y - 12, rk.y + 10, IRON[3]);
      f.vl(rk.x - fx, rk.y - 12, rk.y + 10, IRON[2]);
      for (const o of [-9, -3, 3, 9]) {
        f.set(rk.x - fx * 2, rk.y + o - 1, IRON[1]);
        f.set(rk.x - fx, rk.y + o - 1, IRON[0]);
      }
    }
    // 깔개 + 의자 (보는 쪽에 맞춰)
    for (let y = -8; y <= 8; y++)
      for (let x = -13; x <= 13; x++) {
        if ((x / 13.5) ** 2 + (y / 8.5) ** 2 > 1) continue;
        const cc = (x + y) & 2 ? 0xd8b878 : 0xc8a460;
        f.set(s.x + x, s.y - 3 + y, Math.abs(x) > 11 || Math.abs(y) > 6 ? mix(cc, 0x5a3a20, 0.3) : cc);
      }
    if (p.face === "down") {
      f.rect(s.x - 4, s.y - 9, 8, 3, CLOTH[0]);
      f.hl(s.x - 4, s.x + 3, s.y - 9, CLOTH[1]);
      f.rect(s.x - 4, s.y - 6, 8, 4, CLOTH[2]);
      f.hl(s.x - 4, s.x + 3, s.y - 6, CLOTH[3]);
      f.vl(s.x - 5, s.y - 8, s.y - 3, IRON[1]);
      f.vl(s.x + 4, s.y - 8, s.y - 3, IRON[2]);
    } else if (p.face === "up") {
      f.rect(s.x - 4, s.y - 6, 8, 4, CLOTH[2]);
      f.hl(s.x - 4, s.x + 3, s.y - 6, CLOTH[3]);
      f.rect(s.x - 4, s.y - 2, 8, 3, CLOTH[0]);
      f.hl(s.x - 4, s.x + 3, s.y - 2, CLOTH[1]);
      f.vl(s.x - 5, s.y - 6, s.y, IRON[1]);
      f.vl(s.x + 4, s.y - 6, s.y, IRON[2]);
    } else {
      const bx = s.x - fx * 5;
      f.rect(Math.min(bx, bx - fx * 2), s.y - 12, 3, 8, CLOTH[0]);
      f.vl(bx, s.y - 12, s.y - 5, CLOTH[1]);
      const a0 = Math.min(s.x - fx * 3, s.x + fx * 3);
      f.rect(a0, s.y - 6, 7, 3, CLOTH[2]);
      f.hl(a0, a0 + 6, s.y - 6, CLOTH[3]);
      f.vl(s.x - 3, s.y - 3, s.y - 1, IRON[2]);
      f.vl(s.x + 3, s.y - 3, s.y - 1, IRON[1]);
    }
    // 소품 (의자 옆): 아이스박스 · 태클 상자 · 미끼통
    const side = vert ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const ib = { x: s.x + side.x * 16 - (vert ? 0 : fx * 4), y: s.y + side.y * 13 - (vert ? 6 : 0) };
    f.rect(ib.x - 3, ib.y - 3, 7, 5, 0x5aa8d8);
    f.hl(ib.x - 3, ib.x + 3, ib.y - 3, 0xf4f8fa);
    f.hl(ib.x - 3, ib.x + 3, ib.y + 1, 0x3a7aa8);
    f.set(ib.x, ib.y - 2, 0xf4f8fa);
    const tb = { x: s.x - side.x * 16 - (vert ? 0 : fx * 4), y: s.y - side.y * 15 - (vert ? 6 : 0) };
    f.rect(tb.x - 3, tb.y - 2, 6, 4, 0xd8483c);
    f.hl(tb.x - 3, tb.x + 2, tb.y - 2, 0xf07a6a);
    f.set(tb.x - 1, tb.y - 1, 0xffd04a);
    f.hl(tb.x - 3, tb.x + 2, tb.y + 1, 0xa8302a);
    const bb = { x: ib.x + side.x * 7 - fx * 2, y: ib.y + side.y * 7 + (vert ? -3 : 0) };
    f.rect(bb.x - 2, bb.y - 2, 4, 4, 0xe8e2d0);
    f.hl(bb.x - 2, bb.x + 1, bb.y - 2, 0x6ab0a0);
    if (snow) {
      f.hl(ib.x - 3, ib.x + 3, ib.y - 3, SNOW);
      f.hl(tb.x - 3, tb.x + 2, tb.y - 2, SNOW);
    }
    // 파라솔 (등 쪽 옆 — 줄무늬 천 · 기둥) · 바닥 그림자
    const col = PARASOL[(p.n - 1) % PARASOL.length];
    const par = new G(28, 30);
    const pcx = 14;
    const pcy = 11;
    for (let y = 0; y < 22; y++)
      for (let x = 0; x < 28; x++) {
        const dx = x + 0.5 - pcx;
        const dy = (y + 0.5 - pcy) / 0.72;
        const r = Math.hypot(dx, dy);
        if (r > 12.5) continue;
        const seg = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 8);
        let c = seg % 2 ? col : 0xf6f0e4;
        if (dy < -3 && r < 9) c = mix(c, 0xffffff, 0.18);
        if (r > 10.5) c = mix(c, 0x000000, 0.22);
        if (snow && dy < -2 && r < 10 && hash(x, y, p.n) < 0.55) c = SNOW;
        par.set(x, y, c);
      }
    par.circ(pcx, pcy - 1, 1.2, 0xf6f0e4);
    par.set(pcx, pcy - 2, 0xffffff);
    par.vl(pcx, pcy + 8, 28, 0xd8d0c4);
    par.vl(pcx + 1, pcy + 8, 28, 0x9a9488);
    par.rect(pcx - 2, 28, 5, 2, IRON[2]);
    par.outline(0.4);
    const pb = vert ? (p.face === "up" ? { x: s.x + 25, y: s.y + 6 } : { x: s.x + 17, y: s.y - 12 }) : { x: s.x - fx * 14, y: s.y - 10 };
    for (let y = -4; y <= 4; y++) for (let x = -11; x <= 11; x++) if ((x / 11.5) ** 2 + (y / 4.5) ** 2 <= 1) f.blend(pb.x + x + 3, pb.y + y + 2, 0x3a2a1a, 38);
    objs.push({ key: `par${p.n}`, g: par, x: Wx(pb.x - pcx), y: Hy(pb.y - 29), depth: Hy(pb.y) });
    // 랜턴 (등 쪽, 파라솔 반대 옆)
    const lp = vert ? { x: s.x - 20, y: s.y - fy * 16 } : { x: s.x - fx * 18, y: s.y + 14 };
    objs.push({ key: `lan${p.n}`, g: postG, x: Wx(lp.x - 3), y: Hy(lp.y - 18), depth: Hy(lp.y) });
    glows.push({ x: Wx(lp.x), y: Hy(lp.y - 14), sc: 0.7, tint: 0xffc878, day: 0.08, night: 0.75, kind: "lamp" }, { x: Wx(lp.x), y: Hy(lp.y - 14), sc: 0.18, tint: 0xfff0c8, day: 0.15, night: 0.9, kind: "lamp" });
    lights.push([Wx(lp.x), Hy(lp.y - 8), 26, 0.7]);
    // 좌대 목 게이트 (기둥 둘 + 빨강·흰 막대 + 가운데 개찰 상자) · 왼쪽 기둥에 번호판
    const g0 = { x: L(p.gate[0].x), y: T(p.gate[0].y) };
    const g1 = { x: L(p.gate[1].x), y: T(p.gate[1].y) };
    const n = Math.max(Math.abs(g1.x - g0.x), Math.abs(g1.y - g0.y));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = Math.round(g0.x + (g1.x - g0.x) * t);
      const y = Math.round(g0.y + (g1.y - g0.y) * t);
      const red = Math.floor(k / 4) % 2 === 0;
      f.set(x, y - 4, red ? 0xe8483c : 0xf6f0e4);
      f.set(x, y - 3, red ? 0xb8302a : 0xd8d0c4);
      f.blend(x + 1, y + 1, 0x3a2a1a, 60);
    }
    const gm = { x: Math.round((g0.x + g1.x) / 2), y: Math.round((g0.y + g1.y) / 2) };
    f.rect(gm.x - 2, gm.y - 7, 5, 5, IRON[2]);
    f.hl(gm.x - 2, gm.x + 2, gm.y - 7, IRON[0]);
    gateLamps.push({ n: p.n, x: Wx(gm.x - 1), y: Hy(gm.y - 6) });
    for (const [k, gp] of [
      [0, g0],
      [1, g1],
    ] as const) {
      const post = new G(8, 22);
      post.rect(2, 6, 4, 16, 0x8a6440);
      post.vl(2, 6, 21, 0xb08458);
      post.vl(5, 6, 21, 0x5a3e26);
      post.rect(1, 2, 6, 4, DARK);
      post.rect(2, 3, 4, 2, 0xffc860);
      if (snow) post.hl(1, 6, 1, SNOW);
      if (k === 0) {
        post.rect(1, 8, 6, 8, 0xf4efe2);
        post.hl(1, 6, 8, 0xffffff);
        post.hl(1, 6, 15, 0xc8bfa8);
        const rows = DIG3[p.n];
        for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rows[j][i] === "#") post.set(2 + i, 10 + j, 0x24406a);
      }
      post.outline(0.4);
      const X = Math.round(gp.x);
      const Y = Math.round(gp.y);
      objs.push({ key: `gp${p.n}${k}`, g: post, x: Wx(X - 4), y: Hy(Y - 21), depth: Hy(Y) + 0.5 });
      glows.push({ x: Wx(X), y: Hy(Y - 17), sc: 0.25, tint: 0xffc860, day: 0.15, night: 0.85, kind: "lamp" });
    }
    // 낚싯대 부채꼴 넷 (받침 → 가두리 가운데 쪽) — 찌는 장면이 (까딱 · 밤 전자찌)
    const R = 48;
    const rg = new G(R * 2, R * 2);
    const ox = rk.x - R;
    const oy = rk.y - R;
    const perp = vert ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const bobs: FarmRig["bobs"] = [];
    (
      [
        [-22, 28],
        [-8, 35],
        [8, 35],
        [22, 28],
      ] as const
    ).forEach(([o, dp], i) => {
      const sx = rk.x + perp.x * (-9 + i * 6);
      const sy = rk.y + perp.y * (-9 + i * 6) - (vert ? 0 : 2);
      const tipx = sx + fx * 13 + perp.x * o * 0.45;
      const tipy = sy + fy * 13 + perp.y * o * 0.45 - (vert ? 0 : 6);
      rg.line(sx - ox, sy - oy, tipx - ox, tipy - oy, 0x6a4a2a);
      rg.line(sx - ox, sy - oy, sx + (tipx - sx) * 0.25 - ox, sy + (tipy - sy) * 0.25 - oy, DARK);
      const ex = Math.round(rk.x + fx * dp + perp.x * o);
      const ey = Math.round(rk.y + fy * dp + perp.y * o);
      for (let k = 1; k <= 24; k++) {
        const t = k / 24;
        rg.set(Math.round(tipx + (ex - tipx) * t) - ox, Math.round(tipy + (ey - tipy) * t + Math.sin(t * Math.PI) * 2.5) - oy, 0xe8f0f4, 150);
      }
      bobs.push({ x: Wx(ex), y: Hy(ey), c: i % 2 ? 0x5aff8a : 0xff5a5a });
    });
    rigs.push({ n: p.n, g: rg, x: Wx(ox), y: Hy(oy), depth: Hy(rk.y) - 1, bobs });
  }

  // ── 둘레 등불 (바깥 가장자리 — 둘레 낚시 자리 사이) ──
  for (const deg of [55, 125, 12.5, 167.5, -45, -135, -12.5, -167.5]) {
    const a = (deg * Math.PI) / 180;
    const x = Math.round(RC.x + Math.cos(a) * (RRO - 3));
    const y = Math.round(RC.y - Math.sin(a) * (RRO - 3));
    objs.push({ key: `rl${deg}`, g: postG, x: x - 3, y: y - 18, depth: y });
    glows.push({ x, y: y - 14, sc: 0.85, tint: 0xffc878, day: 0.1, night: 0.8, kind: "lamp" }, { x, y: y - 14, sc: 0.2, tint: 0xfff0c8, day: 0.2, night: 0.9, kind: "lamp" });
    if (Math.sin(a) < 0) glows.push({ x, y: y + 10, sc: [0.22, 0.6], tint: 0xffb860, day: 0, night: 0.4, kind: "low" });
    lights.push([x, y - 6, 30, 0.75]);
  }

  // ── 입구 마루: 사다리(12/9 그림) · 오두막 · 관리선 · 마루 등불 · 짐 · 환영 아치 ──
  const lad = RLAD[0];
  {
    const lx = L(lad.x);
    const ly = T(RLAND.y0);
    f.paste(old.floor, 112, 10, 33, 22, lx - 16, ly - 22);
    objs.push({ key: "ladL", g: crop0(old.posts, 117, 10, 125, 36), x: Wx(lx - 11), y: Hy(ly - 22), depth: Hy(ly + 4) });
    objs.push({ key: "ladR", g: crop0(old.posts, 130, 15, 135, 36), x: Wx(lx + 2), y: Hy(ly - 17), depth: Hy(ly + 4) });
    glows.push({ x: lad.x - 5, y: RLAND.y0 - 14, sc: 0.22, tint: 0xffa040, day: 0.25, night: 0.95, kind: "lamp" }, { x: lad.x + 5, y: RLAND.y0 - 14, sc: 0.22, tint: 0xffa040, day: 0.25, night: 0.95, kind: "lamp" });
    lights.push([lad.x, RLAND.y0 - 8, 14, 0.5]);
  }
  const hut = cropG(old.hut, 326, 8, 392, 67);
  objs.push({ key: "hut", g: hut, x: RHUT.x, y: RHUT.y, depth: RHUT.base });
  const lit = cropG(old.lit, 326, 8, 392, 67);
  objs.push({ key: "hutLit", g: lit, x: RHUT.x, y: RHUT.y, depth: RHUT.base + 0.1, lit: true });
  glows.push({ x: RHUT.x + 30, y: RHUT.y + 43, sc: 0.7, tint: 0xffd890, day: 0, night: 0.85, kind: "win" }, { x: RHUT.x + 13, y: RHUT.y + 44, sc: 0.5, tint: 0xffd890, day: 0, night: 0.6, kind: "win" });
  lights.push([RHUT.x + 30, RHUT.y + 50, 40, 0.6]);
  const boat = cropG(old.boat, 321, 119, 396, 151);
  objs.push({ key: "boat", g: boat, x: RBOAT.x, y: RBOAT.y, depth: RBOAT.y + 30 });
  glows.push({ x: RBOAT.x + 21, y: RBOAT.y + 19, sc: 0.5, tint: 0xffd890, day: 0, night: 0.7, kind: "win" });
  f.line(L(RLAND.x1) - 1, T(RBOAT.y + 14), L(RBOAT.x) + 6, T(RBOAT.y + 16), ROPE, 220);
  for (const [x, y] of [
    [RLAND.x0 + 6, RLAND.y0 + 20],
    [RLAND.x0 + 6, RLAND.y1 - 4],
    [RLAND.x1 - 4, RLAND.y1 - 4],
  ] as const) {
    objs.push({ key: `ml${x}_${y}`, g: postG, x: x - 3, y: y - 18, depth: y });
    glows.push({ x, y: y - 14, sc: 0.8, tint: 0xffc878, day: 0.1, night: 0.8, kind: "lamp" }, { x, y: y - 14, sc: 0.2, tint: 0xfff0c8, day: 0.2, night: 0.9, kind: "lamp" });
    lights.push([x, y - 6, 30, 0.75]);
  }
  {
    // 환영 아치 (다리 위 끝 — 막대 없이, 누구나 지나간다)
    const g = new G(52, 34);
    const pw = (x: number) => {
      g.rect(x, 8, 4, 26, 0x8a6440);
      g.vl(x, 8, 33, 0xb08458);
      g.vl(x + 3, 8, 33, 0x5a3e26);
      g.rect(x - 1, 31, 6, 3, 0x5a3e26);
      g.rect(x - 1, 4, 6, 4, DARK);
      g.rect(x, 5, 4, 2, 0xffc860);
    };
    pw(2);
    pw(46);
    g.rect(0, 9, 52, 9, 0x2a4a6a);
    g.hl(0, 51, 9, snow ? SNOW : 0x4a7aa0);
    g.hl(0, 51, 17, 0x14202c);
    for (let x = 8; x < 44; x++) g.set(x, 13 + Math.round(Math.sin(x * 0.6) * 1.2), 0xbfe8ff);
    g.rect(22, 11, 7, 3, 0xf2c84a);
    g.set(29, 12, 0xf2c84a);
    g.set(30, 11, 0xf2c84a);
    g.set(30, 13, 0xf2c84a);
    g.set(23, 11, 0x14202c);
    if (xmas) for (let x = 2; x < 50; x += 4) g.set(x, 18, BULBS[(x >> 2) % BULBS.length]);
    g.outline(0.4);
    const ax = RC.x;
    const ay = RLAND.y1 + 2;
    objs.push({ key: "arch", g, x: ax - 26, y: ay - 30, depth: ay + 3 });
    glows.push({ x: ax - 22, y: ay - 24, sc: 0.3, tint: 0xffc860, day: 0.2, night: 0.95, kind: "lamp" }, { x: ax + 22, y: ay - 24, sc: 0.3, tint: 0xffc860, day: 0.2, night: 0.95, kind: "lamp" });
  }
  {
    // 생선 상자 · 밧줄 사리 (입구 마루 서쪽 — 사다리·창구 길 비켜서)
    const bx = L(RLAND.x0) + 12;
    const by = T(RLAND.y1) - 16;
    f.rect(bx, by, 12, 7, 0x3a8ad8);
    f.hl(bx, bx + 11, by, snow ? SNOW : 0x7ab4ea);
    f.hl(bx, bx + 11, by + 6, 0x2a5a90);
    for (let i = 0; i < 4; i++) f.set(bx + 2 + i * 3, by + 2, 0xc8d8e0);
    f.rect(bx + 2, by - 5, 9, 5, 0x3a8ad8);
    f.hl(bx + 2, bx + 10, by - 5, snow ? SNOW : 0x7ab4ea);
    for (let a = 0; a < 40; a++) {
      const t = (a / 40) * Math.PI * 2;
      f.set(Math.round(bx + 24 + Math.cos(t) * 4), Math.round(by + 3 + Math.sin(t) * 2.5), a % 3 ? ROPE : ROPE_D);
    }
  }
  if (xmas) {
    // 크리스마스: 12/9 마루 모서리 트리를 입구 마루 서쪽에 · 둘레 바깥 가장자리 전구 줄
    const tb = boxOf(old.deco, 368, 80, 401, 125);
    if (tb) {
      const tree = cropG(old.deco, tb.x0, tb.y0, tb.x1, tb.y1);
      // 입구 마루 서쪽 (등불 둘 사이 — 사다리 → 창구 길 비켜서)
      const tx = RLAND.x0 + 18 - Math.round(tree.w / 2);
      const ty = RLAND.y0 + 44;
      objs.push({ key: "tree", g: tree, x: tx, y: ty - tree.h, depth: ty });
    }
    for (let i = 0; i < 360; i += 3) {
      const a = (i * Math.PI) / 180;
      const x = RC.x + Math.cos(a) * (RRO - 1);
      const y = RC.y - Math.sin(a) * (RRO - 1);
      if (y < RBR.y1 + 4 && Math.abs(x - RC.x) < 24) continue;
      const c = BULBS[(i / 3) % BULBS.length];
      f.set(Math.round(L(x)), Math.round(T(y)), c);
      if (i % 9 === 0) glows.push({ x, y, sc: 0.1, tint: c, day: 0.35, night: 0.95, kind: "bulb" });
    }
  }

  // ── 햇빛 반짝 (가두리 물 위 — 낮에만, 장면이 어둠만큼 줄인다) ──
  const spark = new G(AW, AH);
  const clear = (x: number, y: number, r: number) => !RPADS.some((p) => Math.hypot(Wx(x) - p.pc.x, Hy(y) - p.pc.y) < RRP + r);
  for (let i = 0; i < 60; i++) {
    const a = hash(i, 4, 5) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 6, 7)) * (RRI - 12);
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r);
    if (!clear(x, y, 2)) continue;
    spark.set(x, y, 0xffffff, 230);
    spark.set(x - 1, y, 0xdff6ff, 150);
    spark.set(x + 1, y, 0xdff6ff, 150);
    if (i % 3 === 0) {
      spark.set(x, y - 1, 0xdff6ff, 120);
      spark.set(x, y + 1, 0xdff6ff, 120);
      spark.set(x - 2, y, 0xbfe8ff, 80);
      spark.set(x + 2, y, 0xbfe8ff, 80);
    }
  }

  const boardLamps = old.boardLamps.map((l, i) => ({ n: i + 1, x: RHUT.x + (l.x - 326), y: RHUT.y + (l.y - 8) }));
  return { floor: f, spark, objs, glows, rigs, gateLamps, boardLamps, lights };
}

/** 칸 그림 안 불투명한 곳 상자 (없으면 null) */
function boxOf(g: G, x0: number, y0: number, x1: number, y1: number): { x0: number; y0: number; x1: number; y1: number } | null {
  let a = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.get(x, y) & 255) a = { x0: Math.min(a.x0, x), y0: Math.min(a.y0, y), x1: Math.max(a.x1, x), y1: Math.max(a.y1, y) };
  return a.x1 < 0 ? null : a;
}
function crop0(src: G, x0: number, y0: number, x1: number, y1: number): G {
  const g = new G(x1 - x0 + 1, y1 - y0 + 1);
  g.paste(src, x0, y0, g.w, g.h, 0, 0);
  return g;
}

/** 뛰어오르는 고기 (옆모습 은빛 — 오르는 중 · 꼭대기 · 내려가는 중, 오른쪽 머리) 15×13 */
export function farmJumpFishArt(): G[] {
  return [0.6, 0, -0.55].map((ang) => {
    const g = new G(15, 13);
    const ox = 7;
    const oy = 6;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const body = new Map<string, number>();
    for (let py = -6; py <= 6; py++)
      for (let px = -7; px <= 7; px++) {
        const u = px * ca + py * sa;
        const v = -px * sa + py * ca;
        let c = 0;
        if ((u / 5.6) ** 2 + (v / 2.2) ** 2 <= 1) c = v < -0.9 ? 0x2f7484 : v > 1.1 ? 0xffffff : 0xdcecf2;
        else if (u < -4.5 && u > -8 && Math.abs(v) <= (-4.5 - u) * 0.9 + 0.4 && Math.abs(v) > (-4.5 - u) * 0.25 - 0.3) c = 0x2f7484;
        if (c) body.set(`${px},${py}`, c);
      }
    for (const [k, c] of body) {
      const [px, py] = k.split(",").map(Number);
      g.set(ox + px, oy + py, c);
    }
    g.outline(0.55);
    g.set(Math.round(ox + 3.6 * ca), Math.round(oy - 3.6 * sa * -1 - 0.6), 0x101820);
    g.set(Math.round(ox + ca), Math.round(oy + sa - 1), 0xffffff);
    return g;
  });
}

/** 가두리 가운데 먹이 부표 (노란 둥근 몸통 · 먹이통 · 작은 태양판 · 꼭대기 빨간 등) 22×26 — 받침 가운데 아래 */
export function farmFeederArt(): G {
  const g = new G(22, 26);
  g.circ(11, 19, 8, 0xf2b23a);
  for (let x = 0; x < 22; x++) for (let y = 21; y < 26; y++) g.set(x, y, 0, 0);
  for (let x = 3; x <= 19; x++) {
    if (!(g.get(x, 19) & 255)) continue;
    g.set(x, 19, 0xc88a20);
    g.set(x, 20, 0x9a6a18);
  }
  g.rect(6, 7, 10, 9, 0xe8e2d0);
  g.hl(6, 15, 7, 0xffffff);
  g.vl(15, 8, 15, 0xb8b2a0);
  g.hl(6, 15, 15, 0xa8a290);
  g.rect(7, 2, 8, 4, 0x2a4a7a);
  g.hl(7, 14, 2, 0x6a9ad8);
  g.vl(10, 2, 5, 0x4a7ab8);
  g.vl(11, 1, 6, IRON[1]);
  g.set(11, 0, 0xff4a3a);
  g.rect(15, 11, 4, 2, IRON[1]);
  g.set(19, 11, IRON[2]);
  g.outline(0.4);
  // 물 닿는 선
  for (let x = 2; x <= 20; x++) g.blend(x, 21, 0xd8f0f4, 120);
  return g;
}
