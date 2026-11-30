import { QUARRY_ZONE, type WorkZoneId } from "@tomb/protocol";
import { fbm } from "../sea/seaArt";
import { Grid, hash2, type Color } from "./pixel";
import { ICE, SNOW } from "./winterArt";
import { workZoneArt } from "./workArt";

// 11/30 자동 채집 일터 겨울·크리스마스판 (lib/mapConcept — 바닷가·캠핑장 판과 같이 바뀐다). 순수 Grid 함수 (Phaser·캔버스 없음 → 테스트가 본다).
//  - 바닥: 발굴 현장 모래·채석장 판석은 바닷가 백사장처럼 군데군데 눈 (구덩이 속·레일은 그대로), 약초 텃밭은 캠핑장 눈밭처럼 거의 다 덮고
//    이랑 두둑만 눈 — 고랑의 검은 흙 줄이 남아 「눈 덮인 밭」으로 읽힌다. 약초·버섯 머리엔 한 줄 눈. 웅덩이는 언 얼음
//  - 소품(울타리·밧줄·팻말·광석 바위·수레·벼랑·등)의 윗면 눈은 화면이 winterArt.snowCap으로 얹는다 (맵 소품과 같은 눈) — WORK_SNOW_CAP
//  - 크리스마스: 팻말 윗테에 솔가지 갈랜드(빨간 열매·리본), 작업등 기둥에 빨강 리본 감기(바닷가 가로등 ribbonLamp와 같은 결),
//    작업등 사이 전구 줄 (캠핑장·바닷가와 같은 winterArt.lightString — 화면이 빛 겹과 같이 세운다, WORK_XMAS_STRINGS)

const PINE: readonly Color[] = [0x23482c, 0x2b5a36, 0x3e7a48];
const RED = 0xd8323a;
const RED_HI = 0xf04a4a;
const RED_LO = 0xb82a30;

const rgbOf = (v: number): Color => v >>> 8;
const alphaOf = (v: number): number => v & 255;
const lum = (c: Color) => 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);

function copy(g: Grid): Grid {
  const o = new Grid(g.w, g.h);
  o.px.set(g.px);
  return o;
}
/** 눈 한 점 (잡음으로 밝기만 섞는다) — 알파는 그대로 */
function snowAt(o: Grid, x: number, y: number, a: number, seed: number): void {
  const h = hash2(x, y, seed);
  o.set(x, y, h < 0.55 ? SNOW.mid : h < 0.85 ? SNOW.hi : SNOW.lo, a);
}
/**
 * 발굴 현장 모래 · 채석장 판석: 부드러운 얼룩으로 군데군데 쌓인 눈 (바닷가 백사장 눈처럼 — 점점이 흩뿌리지 않는다).
 * 얼룩 가장자리는 푸른 그늘 한 줄, 어두운 곳(구덩이 속·레일)은 비운다. t = 이 잡음 값 위가 눈 (낮을수록 많이). lipFrom = 이 줄부터 앞 테(윗줄만 눈)
 */
function dust(g: Grid, t: number, seed: number, lipFrom = Infinity): Grid {
  const o = copy(g);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const v = g.get(x, y);
      const a = alphaOf(v);
      if (a === 0 || y > lipFrom) continue;
      if (y === lipFrom) {
        if (hash2(x, y, seed + 9) < 0.85) snowAt(o, x, y, a, seed);
        continue;
      }
      if (lum(rgbOf(v)) < 150) continue;
      const n = fbm((x + seed * 17) / 7, (y + seed * 5) / 4.5);
      if (n > t + 0.035) o.set(x, y, hash2(x, y, seed + 2) < 0.7 ? SNOW.hi : SNOW.mid, a);
      else if (n > t) o.set(x, y, SNOW.lo, a);
      else if (hash2(x, y, seed + 3) < 0.006) o.set(x, y, SNOW.hi, a);
    }
  return o;
}

const SOIL_RIDGE = 0x9a7650; // 이랑 두둑 (SOILC.hi)
const BED_TOP = 0xd2a66c; // 두둑 나무 테 윗줄 (WOODC.hi)
const LOG_TOP: ReadonlySet<Color> = new Set([0x9a7048, 0x8a6440, 0xe8c890]);
const GROUND: ReadonlySet<Color> = new Set([0x8f8541, 0x9d8158, 0xa08359, 0x8c7049, 0xc1873c, 0xd8a040, 0xb86a30, 0x8a6c48, 0x7e623e, 0x94744c]);
const PLANT: ReadonlySet<Color> = new Set([0x4a8a3a, 0x6aa848, 0x9a7ad8, 0x8a6ac8, 0xc8b0f0, 0x5aa040, 0x3a7a2a, 0xe83a3a, 0xc82a2a, 0xa8d080, 0x7aa858, 0xc8844c, 0xa85e30, 0x8a4a26]);
const STEP: ReadonlySet<Color> = new Set([0xc8a070, 0xe0c090]);

/** 약초 텃밭 바닥: 캠핑장 눈밭처럼 다 덮는다 (부드러운 명암만). 고랑(어두운 흙)·번호 패는 남기고, 이랑 두둑·두둑 테·약초·버섯 머리엔 눈 */
function gardenSnow(g: Grid, seed: number): Grid {
  const o = copy(g);
  const field = (x: number, y: number) => {
    const n = fbm((x + seed) / 9, y / 6);
    return n > 0.62 ? SNOW.hi : n < 0.34 ? SNOW.lo : SNOW.mid;
  };
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const v = g.get(x, y);
      const a = alphaOf(v);
      if (a === 0) continue;
      const c = rgbOf(v);
      const up = rgbOf(g.get(x, y - 1));
      if (GROUND.has(c) || c === SOIL_RIDGE || c === BED_TOP || LOG_TOP.has(c) || STEP.has(c)) o.set(x, y, field(x, y), a);
      else if (PLANT.has(c) && !PLANT.has(up)) o.set(x, y, SNOW.hi, a);
    }
  return o;
}

/** 웅덩이: 언 얼음 (물빛 → 얼음빛, 반짝이는 줄 하나) */
function ice(g: Grid): Grid {
  const o = copy(g);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const v = g.get(x, y);
      if (alphaOf(v) === 0) continue;
      const l = lum(rgbOf(v));
      o.set(x, y, l > 200 ? ICE.hi : l > 150 ? ICE.mid : ICE.lo, alphaOf(v));
    }
  return o;
}

/** 팻말 윗테 솔가지 갈랜드 (빨간 열매 · 가운데 리본) */
function garland(g: Grid, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x++) {
    const sag = Math.round(Math.sin(((x - x0) / Math.max(1, x1 - x0)) * Math.PI * 2) * 0.6 + 0.6);
    g.set(x, y + sag, PINE[Math.floor(hash2(x, y, 3) * 3)]);
    if (hash2(x, y, 5) < 0.6) g.set(x, y + sag - 1, PINE[2]);
    if ((x - x0) % 5 === 2) g.set(x, y + sag + 1, RED);
  }
  const cx = Math.round((x0 + x1) / 2);
  for (const [dx, dy, c] of [[-2, -1, RED], [-1, 0, RED_HI], [0, 0, RED_LO], [1, 0, RED_HI], [2, -1, RED], [-2, 1, RED], [2, 1, RED], [-1, 2, RED_LO], [1, 2, RED_LO]] as const) g.set(cx + dx, y + dy, c);
}
/** 작업등 기둥 빨강 리본 감기 + 등 아래 리본 (바닷가 가로등 ribbonLamp 결) */
function ribbonPost(g: Grid, px: number, y0: number, y1: number, bowY: number): void {
  for (let y = y0; y <= y1; y++) {
    if ((y >> 1) % 2) continue;
    if (!g.filled(px, y)) continue;
    g.set(px, y, RED);
    g.set(px + 1, y, RED_LO);
  }
  for (const [dx, dy, c] of [[-1, 0, RED], [2, 0, RED], [-2, 1, RED_HI], [3, 1, RED_HI], [0, 1, RED_LO], [1, 1, RED_LO]] as const) g.set(px + dx, bowY + dy, c);
}

/** 바닥·웅덩이 (소품 눈은 화면이 snowCap) — 그 판 그림. 바꿀 게 없으면 원래 그림 */
export function workWinterGrid(key: string, g: Grid, xmas: boolean): Grid {
  if (key === "dig-ground") return dust(g, 0.6, 31);
  if (key === "q-ground") return dust(g, 0.54, 37, g.h - 9);
  if (key === "g-ground") return gardenSnow(g, 41);
  if (key.startsWith("dig-puddle")) return ice(g);
  if (!xmas) return g;
  if (key === "dig-sign" || key === "q-sign") {
    const o = copy(g);
    garland(o, 2, 31, 1);
    return o;
  }
  if (key === "g-sign") {
    const o = copy(g);
    garland(o, 2, 29, 2);
    return o;
  }
  if (key === "sea-worklamp") {
    const o = copy(g);
    ribbonPost(o, 4, 12, 24, 13);
    return o;
  }
  if (key === "camp-worklamp") {
    const o = copy(g);
    ribbonPost(o, 6, 14, 26, 15);
    return o;
  }
  return g;
}

/** 크리스마스판에서 그림이 바뀌는 조각 (나머지는 겨울판 그림 그대로) */
export const workXmasKey = (key: string): boolean => /^(dig-sign|q-sign|g-sign|sea-worklamp|camp-worklamp)$/.test(key);

/** 윗면 눈 (winterArt.snowCap 두께 — 0이면 얹지 않는다). 바닥·웅덩이·벼랑 아래는 위 함수가 */
export function workSnowCap(key: string): number {
  if (/^(dig-ground|q-ground|g-ground|dig-puddle\d)$/.test(key)) return 0;
  if (/^(dig-rope[HV]|dig-free|q-free|g-free)$/.test(key)) return 1;
  if (/^(q-cliff|q-rock\d|q-pile|q-cart)$/.test(key)) return 3;
  return 2;
}

/** 크리스마스 전구 줄 (일터마다 작업등 머리 사이 — 화면이 winterArt.lightString으로) */
export function workXmasStrings(id: WorkZoneId): { a: [number, number]; b: [number, number]; sag: number }[] {
  const tops = workZoneArt(id)
    .glows.filter((g) => g.s > 0.3)
    .map((g) => [Math.round(g.x), Math.round(g.y) - 5] as [number, number]);
  if (id === "dig") return [{ a: tops[0], b: tops[1], sag: 14 }];
  if (id === "quarry") {
    const s = QUARRY_ZONE.sign;
    return [
      { a: tops[0], b: tops[1], sag: 8 },
      { a: tops[1], b: [s.x - 15, s.y - 24], sag: 6 },
    ];
  }
  return [{ a: tops[0], b: tops[1], sag: 10 }];
}
