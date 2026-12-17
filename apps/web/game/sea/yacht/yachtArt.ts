// 12/9 달물결 마리나 「내 요트」 정박 그림 (시안 단계 — 장면·자리 판정은 아직 없다).
// 기본은 현대식 모터 요트 3단계: 1 데이 크루저(76×30) · 2 플라이브리지 크루저(100×38, 2층 조타석) · 3 슈퍼요트(124×46, 다층 갑판·선데크·자쿠지·텐더).
// 디자인(design) 줄기 3종은 단계를 올려도 이어진다: white 화이트 클래식 · pearl 블랙 펄 · riviera 리비에라 우드. (옛 범선 그림은 design "sail" 「클래식 세일」로 남김)
// 크기·낚시 자리·가구 칸·키 자리·걷는 줄(deckSpan)은 단계마다 디자인과 상관없이 같다 (모터 요트 3종 기준 — 「클래식 세일」만 옛 범선 자리).
// 크기 = 길이 × (갑판 깊이 + 옆구리), 맵 1배 도트 (정수 배 확대 없음). 위로 rig만큼 그림 칸이 있다 (상부 구조물·레이더 마스트).
// 그림 방향은 하나: 고물(선미) 왼쪽 · 뱃머리 오른쪽. 서쪽 칸·서쪽으로 모는 배는 opts.west(배를 실제로 180° 돌린 모습 — 구조물이 가까운 뱃전 ↔ 먼 뱃전으로)를 좌우 뒤집어 쓴다 (12/12 — 예전엔 동쪽 그림의 거울).
// 염색: 선체(hull) · 포인트 띠(accent — 옛 이름 sail도 받음) 각각 바탕 색 하나 → 명암 4단계(cloth). 장식(크롬·금 테·창·나무)은 고정.
// 판(concept): default / winter(지붕·갑판 눈 · 고드름 · 자쿠지 김) / christmas(눈 + 만선 장식 전구줄 · 지붕 테 전구 · 난간 꽃줄 · 리스).
// 밤: lit(선실 창·계기판·수중등 물빛 — 어둠만큼 겹친다) + lights(항해등·갑판 등·창·수중등 점광원) + bulbs(크리스마스 전구).
// 키: helm(주인이 서는 곳, lift만큼 들어 올려 그린다) · cue(주인이 키를 안 잡았을 때 장면이 은은히 깜빡여 겹치는 휠 테·반짝임 층).
// 층 (모두 같은 크기, 원점 = 그림 왼쪽 위): water → hull(선체·갑판·상부 구조물) → [사람] → rig(레이더 마스트·전구줄 — 발 y < rigBase인 사람보다 앞) → front(앞 뱃전 난간·조타석 앞 턱 — 사람 앞)

import { YACHT_FISH_R, YACHT_FURN_R, YACHT_HELM_LIFT_R, YACHT_HELM_R, YACHT_TRAP_R } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { Grid, mix, type Color } from "../../sprites/pixel";

export type YachtTier = 1 | 2 | 3;
export type Facing = "down" | "right" | "up" | "left";

/** 모터 요트 단계 (마리나 v2 칸 144×70 안: 길이 ≤ 136 · 갑판+옆구리 ≤ 60). rig = 갑판 위로 그림 칸 (구조물·레이더·전구) */
export const YACHT_TIERS = {
  1: { name: "1단계", len: 112, deck: 30, side: 14, rig: 30, riders: 3, seats: 3, slots: 4 },
  2: { name: "2단계", len: 150, deck: 38, side: 18, rig: 46, riders: 5, seats: 5, slots: 8 },
  3: { name: "3단계", len: 180, deck: 46, side: 22, rig: 58, riders: 7, seats: 7, slots: 12 },
} as const;
/** 옛 범선(sail) 크기 — 그 그림의 자리 좌표는 이 크기 기준 */
const SAIL_TIERS = {
  1: { len: 76, deck: 22, side: 8, rig: 46 },
  2: { len: 100, deck: 28, side: 10, rig: 58 },
  3: { len: 124, deck: 34, side: 12, rig: 70 },
} as const;

/** 옛 이름 white · pearl · riviera는 deprecated 별칭 (white·pearl → modern, riviera → runabout) */
/** 12/13 patrol = 운영자 어업지도단속선 (1단계 한 장 — 분양·용품점 목록엔 없다) · 12/16 skiff·lograft·sloop = 1인 쪽배 3안 (1단계 한 장 — protocol DINGHY_DESIGNS) */
export type YachtDesign = "modern" | "runabout" | "catamaran" | "trawler" | "party" | "patrol" | "skiff" | "lograft" | "sloop" | "sail" | "white" | "pearl" | "riviera";
type MainDesign = Exclude<YachtDesign, "white" | "pearl" | "riviera">;
type MotorDesign = Exclude<MainDesign, "sail">;
const LEGACY_DESIGN: Record<"white" | "pearl" | "riviera", MainDesign> = { white: "modern", pearl: "modern", riviera: "runabout" };
export const YACHT_DESIGNS: Record<YachtDesign, { name: string; desc: string; tierNames: [string, string, string] }> = {
  modern: { name: "모던 슈퍼요트", desc: "각진 흰 선체 · 짙은 남색 통유리 띠 · 흰·회색 갑판 · 날카로운 뱃머리", tierNames: ["스포츠 보트", "플라이브리지 요트", "모던 슈퍼요트"] },
  runabout: { name: "클래식 런어바웃", desc: "반짝이는 마호가니 니스 선체 · 크롬 · 둥근 앞 유리 · 가죽 좌석 · 낮고 길쭉", tierNames: ["2인 런어바웃", "그란 투리스모", "리바 크루저"] },
  catamaran: { name: "카타마란", desc: "선체 둘 + 가운데 그물 트램펄린 · 넓적한 실루엣", tierNames: ["작은 쌍동선", "크루징 카타마란", "파워 카타마란"] },
  trawler: { name: "익스페디션 트롤러", desc: "무광 회색 · 주황 포인트 · 높은 뱃머리 · 우뚝한 조타실 · 크레인 · 구명보트", tierNames: ["포켓 트롤러", "익스페디션 트롤러", "탐사 요트"] },
  party: { name: "네온 파티 보트", desc: "폰툰 선체 · 캐노피 · 2층 파티 데크 · DJ 부스 · 밤엔 네온", tierNames: ["폰툰 보트", "더블데커", "네온 파티 요트"] },
  patrol: { name: "어업지도단속선", desc: "운영자 전용 단속정 · 흰 선체 남색·주황 사선 · 경광등 · 물대포", tierNames: ["어업지도단속선", "어업지도단속선", "어업지도단속선"] },
  skiff: { name: "나무 쪽배", desc: "니스 바른 판자 배 · 옥색 띠 · 노 둘 · 고물 등불", tierNames: ["나무 쪽배", "나무 쪽배", "나무 쪽배"] },
  lograft: { name: "통나무 뗏목", desc: "통나무 다섯 · 밧줄 · 짚 방석 · 뱃머리 주황 깃발 · 양동이 · 등불", tierNames: ["통나무 뗏목", "통나무 뗏목", "통나무 뗏목"] },
  sloop: { name: "돛단 쪽배", desc: "흰 선체 · 빨간 줄 · 세모 돛 · 등불", tierNames: ["돛단 쪽배", "돛단 쪽배", "돛단 쪽배"] },
  sail: { name: "클래식 세일", desc: "옛 범선 그림 (돛단배 · 세일 크루저 · 달물결 요트)", tierNames: ["작은 돛단배", "세일 크루저", "달물결 요트"] },
  white: { name: "모던 슈퍼요트", desc: "(옛 이름 white → modern)", tierNames: ["스포츠 보트", "플라이브리지 요트", "모던 슈퍼요트"] },
  pearl: { name: "모던 슈퍼요트 (검정)", desc: "(옛 이름 pearl → modern 검은 선체)", tierNames: ["스포츠 보트", "플라이브리지 요트", "모던 슈퍼요트"] },
  riviera: { name: "클래식 런어바웃", desc: "(옛 이름 riviera → runabout)", tierNames: ["2인 런어바웃", "그란 투리스모", "리바 크루저"] },
};
/** 고를 수 있는 순서 (sail은 옛 그림 — 판매 목록엔 안 넣는 것을 추천) */
export const YACHT_DESIGN_LIST: readonly MainDesign[] = ["modern", "runabout", "catamaran", "trawler", "party", "sail"];
export const YACHT_DEFAULT_DESIGN: MainDesign = "modern";
/** 디자인별 기본 색 — hull 선체 · accent 포인트 (모던 아랫 띠 · 런어바웃 가죽 · 카타마란 물결 띠 · 트롤러 주황 · 파티 네온) */
export const YACHT_DESIGN_DYE: Record<MotorDesign, { hull: Color; accent: Color }> = {
  modern: { hull: 0xf6f7f8, accent: 0x2c3442 },
  runabout: { hull: 0x8e3e1e, accent: 0xf4eee2 },
  catamaran: { hull: 0xf4f6f8, accent: 0x1fa8b8 },
  trawler: { hull: 0x4e5862, accent: 0xf07a28 },
  party: { hull: 0xf6f7f9, accent: 0xff3ad8 },
  patrol: { hull: 0xf4f6f8, accent: 0x22397a },
  // 12/16 쪽배 (기획서 염색 칸: 나무 쪽배 선체 = 판자 · 포인트 = 옥색 띠 / 뗏목 선체 = 통나무 · 포인트 = 깃발·밧줄 / 돛단 쪽배 선체 = 흰 몸 · 포인트 = 빨간 줄)
  skiff: { hull: 0xc99a62, accent: 0x3aa8a8 },
  lograft: { hull: 0xb88a58, accent: 0xf07a28 },
  sloop: { hull: 0xf4ead8, accent: 0xe0503a },
};
/** 12/16 쪽배 디자인 (1인 작은 배 — 그림은 drawDinghy) */
export const DINGHY_ART_DESIGNS = ["skiff", "lograft", "sloop"] as const;
export const isDinghyArt = (d: string | undefined): boolean => d === "skiff" || d === "lograft" || d === "sloop";
/** 선체 명암이 나무 결(woodTone)인 디자인 (런어바웃 마호가니 · 나무 쪽배 · 통나무 뗏목) — 나머지는 도장(cloth) */
export const yachtWoodHull = (d: string | undefined): boolean => d === "runabout" || d === "skiff" || d === "lograft";
/** 옛 범선(sail) 기본 색 */
const SAIL_DYE: Record<YachtTier, { hull: Color; sail: Color }> = {
  1: { hull: 0x4f9ed6, sail: 0xf3ead6 },
  2: { hull: 0xf1efe8, sail: 0xf6f4ee },
  3: { hull: 0x283f6c, sail: 0xf2e8cf },
};
/** 단계별 기본 색 (기본 디자인 = 모던) — hull 선체 · sail 포인트 (옛 이름 그대로) */
export const YACHT_DEFAULT_DYE: Record<YachtTier, { hull: Color; sail: Color }> = {
  1: { hull: YACHT_DESIGN_DYE.modern.hull, sail: YACHT_DESIGN_DYE.modern.accent },
  2: { hull: YACHT_DESIGN_DYE.modern.hull, sail: YACHT_DESIGN_DYE.modern.accent },
  3: { hull: YACHT_DESIGN_DYE.modern.hull, sail: YACHT_DESIGN_DYE.modern.accent },
};
/** 단계별 놓을 수 있는 가구 수 상한 (제안) */
export const YACHT_FURNITURE_CAP: Record<YachtTier, number> = { 1: 8, 2: 16, 3: 28 };

/** 그림 바깥 여백 (테두리·물결) */
const PAD = 3;
/** 12/10 모터 요트 그림 둘레 잘림 막이 여백 (px) */
const EDGE = 11;

export type YachtSeat = { x: number; y: number; facing: Facing };
export type YachtSlot = { x: number; y: number; w: number; h: number };
export type YachtLight = { x: number; y: number; c: Color; r: number };
/** 배치 격자 한 칸 (8px) — blocked면 가구를 못 놓는다 (why: fish 낚시 자리 · helm 키 · walk 통로 · board 타는 곳 · stair 계단 · flag 깃대·깃발 그림 앞 · trap 트랩 앞) */
export type YachtCell = { x: number; y: number; c: number; r: number; blocked: boolean; why: "fish" | "helm" | "walk" | "board" | "stair" | "flag" | "trap" | null; lift: number };

export type YachtArt = {
  tier: YachtTier;
  w: number;
  h: number;
  /** 선체 상자 (길이 × 갑판+옆구리) — 칸 맞춤용 */
  hullBox: { x: number; y: number; w: number; h: number };
  water: Grid;
  hull: Grid;
  rig: Grid;
  front: Grid;
  lit: Grid;
  /** rig 층 평면 — 이보다 북쪽(작은 y)에 선 사람은 rig 뒤 (모터 요트는 갑판 북쪽 끝: 모두 rig 앞) */
  rigBase: number;
  /** 앞 뱃전 줄 y (front 층 깊이) */
  frontBase: number;
  /** 갑판 낚시 자리 (발 자리 · 보는 쪽) */
  seats: YachtSeat[];
  /** 갑판 가구 칸 (발 자리 기준 상자) */
  slots: YachtSlot[];
  /** 키 (주인이 서는 곳 — 2·3단계는 2층 조타석 위, lift만큼 들어 올려 그린다) */
  helm: { x: number; y: number; lift: number };
  /** 「여기서 운전」 표시 층 — 주인이 키를 안 잡았을 때 장면이 은은히 깜빡여(알파 0↔1) 겹친다 (휠 테 빛 + 작은 반짝임) */
  cue: Grid;
  /** 오르내리는 곳 (부잔교 쪽 — 고물 왼쪽 끝) */
  board: { x: number; y: number };
  lights: YachtLight[];
  bulbs: [number, number, Color][];
  /** 갑판 위 걸을 수 있는 줄 (x → [북쪽 y, 남쪽 y], 없으면 null) */
  deckSpan: (x: number) => [number, number] | null;
  /** 12/11 걷는 칸 (x 줄마다 [북, 남] 토막 — 높은 선실·유리만 막고 키·낮은 붙이는 지나간다. 갑판 자리표 protocol yachtDeckGeom이 이것으로) */
  walkSpans: (x: number) => [number, number][];
  /** 가구 자유 배치 격자 (모터 요트) — cells 중 blocked 아닌 칸에 놓는다 · cap = 놓을 수 있는 가구 수 상한 */
  deckGrid?: { size: number; cells: YachtCell[]; cap: number };
  /** 깃발 다는 곳 (고물 깃대 꼭대기) */
  flagAt?: { x: number; y: number };
  /** 갑판 발밑등 반경 (opts.footLightR로 바꿈) · 발밑등 자리 */
  footLightR?: number;
  footLights?: [number, number][];
  /** 사람 앞(front 층)에 있는 전구 점만 — 이 점에는 번짐을 그리지 말 것. lit·lights 번짐은 사람 아래(갑판·선체 위)에서 더하기 섞기 */
  frontBulbs?: [number, number, Color][];
  design?: YachtDesign;
  /**
   * 12/12 서쪽 옆모습 그림 (opts.west — 배를 실제로 180° 돌린 모습을 L틀로 그린 것, 장면이 좌우 뒤집어 놓는다).
   * seats·helm·board·flagAt·lights·bulbs·footLights는 이 그림(L틀) 자리, deckGrid·walkSpans·deckSpan·slots는 동쪽 그림 자리 그대로 (서버 자리표 protocol yachtDeckGeom과 같은 좌표 — 놓는 쪽이 ry로 옮긴다)
   */
  west?: boolean;
  /** 동쪽 그림 갑판 y → L틀 갑판 y (배 가운데 줄 기준 뒤집기 — 서쪽 그림만, 동쪽은 그대로). protocol yachtFlipY와 같은 식 */
  ry?: (x: number, y: number) => number;
  /**
   * 12/12 서쪽 그림의 가림 조각 (높은 구조물 — 선실·천막·조타실): 가까운 뱃전으로 온 구조물 뒤(화면 위쪽)에 선 사람은 가려져야 해서 (12/13 어업지도단속선은 동쪽 그림에도 — 조타실 뒤 통로)
   * 선체 층(hull — 늘 사람 아래)에서 빼 갑판 깊이 띠마다 따로 둔다. g = 띠를 세로로 쌓은 판, 띠 = 그림 자리(x·y·w·h) · 판 자리(sy) · 깊이 d (L틀 갑판 y — 발 y가 이보다 작은 사람은 뒤)
   */
  occl?: { g: Grid; strips: { d: number; x: number; y: number; w: number; h: number; sy: number }[]; litY: number };
  /**
   * 12/12 표식 (돌린 그림 검증·시험용): 비대칭 붙이의 갑판 자리 (이 그림 틀 — 서쪽은 L틀) + 갑판 위 높이 z.
   * f{i} 낚시 깃발 기둥 꼭대기 (동쪽 낚시 자리 i) · staff 고물 깃대 꼭대기 · helm 선장 의자 등받이 꼭대기 · s{k} 높은 구조물 지붕 가운데 · trap 오르는 곳
   */
  marks?: { id: string; x: number; y: number; z: number }[];
};

// ── 색 도구 ──
const W_HI = 0xfff8ea;
const SHADE = 0x262a4a;
/** 천·도장 명암 4단계 [밝음, 바탕, 그늘, 깊은 그늘] — 밝은 쪽은 따뜻하게, 그늘은 차가운 남보라로 */
export function cloth(c: Color): [Color, Color, Color, Color] {
  const l = lum(c);
  const hiT = l > 0.85 ? 0.6 : 0.36;
  return [mix(c, W_HI, hiT), c, mix(c, SHADE, l > 0.85 ? 0.13 : 0.24), mix(c, SHADE, l > 0.85 ? 0.3 : 0.46)];
}
/** 두 색이 비슷한가 (장식이 돛·선체에 묻히지 않게 다른 계열로 바꿀 때) */
function near(a: Color, b: Color): boolean {
  const d = (s: number) => ((a >> s) & 255) - ((b >> s) & 255);
  return Math.hypot(d(16) * 0.9, d(8) * 1.1, d(0) * 0.7) < 72;
}
function lum(c: Color): number {
  return (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15) / 255;
}
const hash = (x: number, y: number, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function blend(g: Grid, x: number, y: number, c: Color, a: number): void {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const v = g.px[y * g.w + x];
  const va = v & 255;
  if (!va) return g.set(x, y, c, a);
  const na = Math.min(255, Math.round(va + a * (1 - va / 255)));
  g.px[y * g.w + x] = ((mix(v >>> 8, c, a / 255) << 8) | na) >>> 0;
}
const solid = (g: Grid, x: number, y: number) => (g.get(x, y) & 255) >= 200;
/** 바깥 테두리 — 가장 어두운 이웃 색을 더 어둡게 (양식장·바닷가 소품과 같은 테) */
function toneOutline(g: Grid, k = 0.45): void {
  const src = g.px.slice();
  const W = g.w;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < W; x++) {
      if ((src[y * W + x] & 255) !== 0) continue;
      let best = -1;
      let bl = 9;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= g.h) continue;
        const v = src[ny * W + nx];
        if ((v & 255) < 200) continue;
        const l = lum(v >>> 8);
        if (l < bl) {
          bl = l;
          best = v >>> 8;
        }
      }
      if (best >= 0) g.px[y * W + x] = ((mix(mix(best, 0, k), 0x16121a, 0.3) << 8) | 254) >>> 0;
    }
}
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color, a = 255): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  let lx = -999;
  let ly = -999;
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    if (x === lx && y === ly) continue;
    lx = x;
    ly = y;
    if (a >= 255) g.set(x, y, c);
    else blend(g, x, y, c, a);
  }
}

// ── 고정 색 ──
const TEAK = [0xe8bf88, 0xdaad74, 0xca9962, 0xb3824e, 0x8e6238] as const;
const GELCOAT = [0xfbf8f0, 0xece6d8, 0xd2cab8] as const;
const STEEL = [0xf4f6f8, 0xc9d1da, 0x9aa4b0, 0x6a7280] as const;
const VARNISH = [0xd89a58, 0xb87840, 0x8e5a2e] as const;
const GOLD = [0xffe9a0, 0xf2c45a, 0xc8913a, 0x8e6428] as const;
const ROPE = [0xf0e4c4, 0xc8b48a] as const;
const NAVY_TRIM = [0x5a78b0, 0x2c3e6a] as const;
const SNOW = 0xf6fbff;
const SNOW_S = 0xd6e4f2;
const ICE = [0xffffff, 0xd8eefa, 0xa8d4ee] as const;
const BULB = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff] as const;
const LAMP_WARM = 0xffd890;

/** 갑판 테 (1 니스 칠 나무 · 2 흰 겔코트 + 은색 · 3 흰 겔코트 + 금) */
function trimOf(tier: YachtTier) {
  if (tier === 1) return { rail: VARNISH, cover: GELCOAT[0] };
  if (tier === 2) return { rail: [STEEL[0], STEEL[1], STEEL[2]] as const, cover: GELCOAT[0] };
  return { rail: [GOLD[0], GOLD[1], GOLD[2]] as const, cover: GELCOAT[0] };
}

/** design: 기본 white · hull 선체 색 · accent 포인트 띠 색 (sail = accent의 옛 이름, sail 디자인에선 돛 색)
 *  sails: sail 디자인에서만 — up = 돛 올림 · furled = 접은 돛 (모터 요트는 무시) */
export type YachtOpts = {
  concept?: MapConcept;
  hull?: Color;
  sail?: Color;
  accent?: Color;
  sails?: "up" | "furled";
  design?: YachtDesign;
  footLightR?: number;
  /**
   * 12/12 서쪽 옆모습 (운영자 「요트 모양 바뀐 거 하나도 없잖아」 — 예전 서쪽은 동쪽 그림을 거울로 뒤집기만 해 천막·선실이 늘 화면 뒤(먼 뱃전)에 있었다).
   * 배를 실제로 180° 돌린 모습: 구조물·가구·키 자리를 배 가로(갑판 깊이) 방향으로 뒤집어(가까운 뱃전 ↔ 먼 뱃전) 다시 그린다 — 장면이 이것을 좌우 뒤집어 놓으면 진짜 반대편.
   * 그림은 「가로 뒤집은 틀」(L틀: 고물 왼쪽·뱃머리 오른쪽 그대로, 갑판 y만 배 가운데 줄 기준으로 뒤집힘 — ry). 모터 요트만 (sail 옛 그림은 거울 그대로)
   */
  west?: boolean;
};

export function yachtArt(tier: YachtTier, opts: YachtOpts = {}): YachtArt {
  const d0 = opts.design ?? YACHT_DEFAULT_DESIGN;
  const design: MainDesign = d0 === "white" || d0 === "pearl" || d0 === "riviera" ? LEGACY_DESIGN[d0] : d0;
  // 12/17 운영자 「쪽배 염색은 선체만」: 쪽배는 저장된 띠(accent) 색을 무시하고 늘 디자인 기본 띠 색 (정박·항해·먼바다·미리보기 모두 여기를 지난다)
  if (isDinghyArt(d0) && opts.accent !== undefined) {
    const { accent: _drop, ...rest } = opts;
    void _drop;
    opts = rest;
  }
  if (d0 === "pearl" && opts.hull === undefined) opts = { ...opts, hull: 0x1d1f27, accent: opts.accent ?? opts.sail ?? 0xd8b25a };
  if (design === "sail") return sailYachtArt(tier, opts);
  if (design === "runabout") return drawRunabout(tier, opts);
  if (design === "catamaran") return drawCatamaran(tier, opts);
  if (design === "trawler") return drawTrawler(tier, opts);
  if (design === "party") return drawParty(tier, opts);
  if (design === "patrol") return drawPatrol(opts);
  if (design === "skiff" || design === "lograft" || design === "sloop") return drawDinghy(design, opts);
  return drawModern(tier, opts);
}

/** 「여기서 운전」 반짝임 (5px 십자 + 대각 끝 — cue 층) */
function sparkle(g: Grid, x: number, y: number): void {
  g.set(x, y, 0xffffff);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    g.set(x + dx, y + dy, 0xfff2b8, 230);
  for (const [dx, dy] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ])
    g.set(x + dx, y + dy, 0xffe890, 120);
}

/** 옛 범선 그림 (design "sail" 「클래식 세일」) */
function sailYachtArt(tier: YachtTier, opts: YachtOpts = {}): YachtArt {
  const T = SAIL_TIERS[tier];
  const concept = opts.concept ?? "default";
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const sailsUp = (opts.sails ?? "up") === "up";
  const HC = cloth(opts.hull ?? SAIL_DYE[tier].hull);
  const SC = cloth(opts.sail ?? opts.accent ?? SAIL_DYE[tier].sail);
  const hullLight = lum(HC[1]) > 0.62;
  /** 물선 띠 — 선체가 밝으면 남색, 어두우면 금·크림 (늘 다른 색 계열) */
  const STRIPE = tier === 3 ? (hullLight ? NAVY_TRIM : [GOLD[1], GOLD[2]]) : hullLight ? NAVY_TRIM : [0xf6f0e0, 0xd8cfb8];
  const TR = trimOf(tier);
  /** 선체 옆 달 장식 — 밝은 선체엔 남색, 어두운 선체엔 금 */
  const HULL_DECO: readonly Color[] = hullLight ? [NAVY_TRIM[0], NAVY_TRIM[1]] : [GOLD[0], GOLD[1]];
  /** 돛 장식 색 — 돛 색과 비슷하면 다른 계열로 (금 ↔ 남색 ↔ 크림) */
  const sailGold: readonly Color[] = near(SC[1], GOLD[1]) ? [0xf6f0e0, NAVY_TRIM[0], NAVY_TRIM[1]] : [GOLD[0], GOLD[1], GOLD[2]];
  const sailNavy: readonly Color[] = near(SC[1], NAVY_TRIM[0]) || near(SC[1], NAVY_TRIM[1]) ? [GOLD[1], GOLD[2]] : [NAVY_TRIM[0], NAVY_TRIM[1]];
  const sailRed: Color = near(SC[1], 0xd8483c) ? 0xf6f0e0 : 0xd8483c;

  const L = T.len;
  const D = T.deck;
  const S = T.side;
  const W = L + PAD * 2;
  const H = T.rig + D + S + PAD * 2 + 2;
  const OX = PAD;
  const OY = T.rig + PAD;
  const CY = OY + (D - 1) / 2;
  const sheer = tier + 1;

  const tOf = (x: number) => (x - OX) / (L - 1);
  /** 갑판 반폭 (위에서 본 깊이 반) */
  const half = (x: number) => {
    const lx = x - OX;
    if (lx < 0 || lx > L - 1) return -1;
    const t = lx / (L - 1);
    let h = D / 2;
    if (t > 0.5) h *= 1 - ((t - 0.5) / 0.5) ** 2.1;
    if (lx < 2) h -= (2 - lx) * 0.7;
    return h;
  };
  const lift = (x: number) => {
    const t = tOf(x);
    return t > 0.62 ? Math.round(sheer * ((t - 0.62) / 0.38) ** 2) : t < 0.04 ? 1 : 0;
  };
  const deckTop = (x: number) => Math.round(CY - half(x)) - lift(x);
  const deckBot = (x: number) => Math.round(CY + half(x) - 0.01) - lift(x);
  /** 물선 (옆구리 아래 끝) — 뱃머리는 비스듬히 올라간다 */
  const rake = S * 1.7;
  const waterAt = (x: number) => {
    const lx = x - OX;
    const k = Math.min(1, Math.max(0, (L - 1 - lx) / rake)) ** 0.75;
    return Math.round(CY + half(x) + S * k);
  };

  const water = new Grid(W, H);
  const hull = new Grid(W, H);
  const rig = new Grid(W, H);
  const front = new Grid(W, H);
  const lit = new Grid(W, H);
  const lights: YachtLight[] = [];
  const bulbs: [number, number, Color][] = [];
  const seats: YachtSeat[] = [];
  const slots: YachtSlot[] = [];

  // ── 옆구리 (남쪽 뱃전 아래로 보이는 선체) ──
  for (let x = OX; x < OX + L; x++) {
    if (half(x) < 0.5) continue;
    const y0 = deckBot(x) + 1;
    const y1 = waterAt(x);
    const t = tOf(x);
    for (let y = y0; y <= y1; y++) {
      const r = y - y0;
      const fromBot = y1 - y;
      let c: Color;
      if (r === 0) c = TR.rail[1];
      else if (fromBot === 0) c = HC[3];
      else if (fromBot === 2 && y1 - y0 >= 5) c = STRIPE[0];
      else if (fromBot === 1) c = HC[2];
      else if (r === 1) c = HC[0];
      else if (r === 3 && tier >= 2 && t > 0.02 && t < 0.93) c = STRIPE[0]; // 뱃전 아래 가는 장식 줄 (2 남색 · 3 금)
      else c = HC[1];
      // 고물 쪽은 빛을 받아 밝게 · 뱃머리 쪽은 돌아 나가 그늘
      if (c === HC[1] && t > 0.86) c = mix(HC[1], HC[2], Math.min(1, (t - 0.86) / 0.1));
      if (c === HC[1] && t < 0.05) c = mix(HC[1], HC[0], 0.5);
      // 물 반사 일렁임 (아래쪽 몇 줄)
      if (c === HC[1] && fromBot <= 4 && fromBot >= 3 && hash(x >> 1, y, 11) < 0.16) c = mix(HC[1], 0xbfe8ff, 0.35);
      hull.set(x, y, c);
    }
    // 난간 띠 윗면 밝은 점
    if ((x - OX) % 9 === 4) hull.set(x, y0, TR.rail[0]);
  }

  // ── 갑판 (티크 판자 — 길이 방향, 3줄마다 이음, 엇갈린 이음매) ──
  for (let x = OX; x < OX + L; x++) {
    if (half(x) < 0.5) continue;
    const top = deckTop(x);
    const bot = deckBot(x);
    for (let y = top; y <= bot; y++) {
      const edge = y === top || y === bot || x === OX || half(x + 1) < 0.5 || y < deckTop(x + 1) || y < deckTop(x - 1) || y > deckBot(x + 1) || y > deckBot(x - 1);
      let c: Color;
      if (edge) c = y === top ? mix(TR.cover, SHADE, 0.12) : TR.cover;
      else {
        const row = Math.floor((y - Math.round(CY - D / 2)) / 3);
        const inRow = (y - Math.round(CY - D / 2)) % 3;
        const seg = Math.floor((x - OX + row * 7) / 17);
        const tone = hash(seg, row, 3);
        const base = tone < 0.28 ? TEAK[2] : tone < 0.72 ? TEAK[1] : TEAK[0];
        c = inRow === 2 ? TEAK[3] : base;
        if (inRow !== 2 && (x - OX + row * 7) % 17 === 0) c = TEAK[3];
        else if (inRow === 0 && c === base) c = mix(base, 0xffffff, 0.12);
        else if (inRow !== 2 && hash(x >> 2, y, 5) < 0.08) c = mix(base, TEAK[3], 0.4);
        // 북쪽 난간 그늘
        if (y === top + 1) c = mix(c, TEAK[4], 0.45);
      }
      hull.set(x, y, c);
    }
  }

  // 갑판 바닥만 기억 (눈은 붙이 위가 아니라 바닥에만 — 붙이 윗면은 따로 눈 띠)
  const deckPx = hull.px.slice();
  const bareDeck = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && hull.px[y * W + x] === deckPx[y * W + x] && (deckPx[y * W + x] & 255) > 0;
  // ── 단계별 붙이 ──
  const cyI = Math.round(CY);
  const dTop = (x: number) => deckTop(x);
  const dBot = (x: number) => deckBot(x);
  /** 쇠 계선주 (밧줄 걸이) */
  const cleat = (x: number, y: number) => {
    hull.hline(x, x + 2, y, STEEL[2]);
    hull.set(x + 1, y, STEEL[0]);
  };
  /** 해치 (앞 갑판 네모 뚜껑) */
  const hatch = (x: number, y: number, w: number, h: number) => {
    hull.rect(x, y, w, h, GELCOAT[1]);
    hull.hline(x, x + w - 1, y, GELCOAT[0]);
    hull.rect(x + 1, y + 1, w - 2, h - 2, tier === 3 ? 0x3a4a64 : 0x5a7088);
    hull.rect(x + 1, y + 1, Math.max(1, Math.floor((w - 2) / 2)), 1, 0x9ab8d0);
    hull.vline(x + w - 1, y + 1, y + h - 1, GELCOAT[2]);
    hull.hline(x, x + w - 1, y + h - 1, GELCOAT[2]);
  };
  /** 앉는 쿠션 (조종석 긴 의자) */
  const cushion = (x: number, y: number, w: number, h: number, c: readonly Color[]) => {
    hull.rect(x, y, w, h, c[1]);
    hull.hline(x, x + w - 1, y, c[0]);
    hull.hline(x, x + w - 1, y + h - 1, c[2]);
    for (let i = x + 4; i < x + w - 1; i += 5) hull.vline(i, y + 1, y + h - 2, c[2]);
  };
  const CUSH = tier === 1 ? [0xf6eed8, 0xe8dcbc, 0xc8b894] : tier === 2 ? [0xf4f0e6, 0xe2dccc, 0x3e5a90] : [0xf6eed8, 0xe6d8b8, 0xc4b08a];

  // 닻 (뱃머리 위 — 닻걸이 롤러 + 쇠사슬)
  const anchorAt = (bx: number) => {
    const y = cyI - lift(bx);
    hull.rect(bx - 1, y - 1, 3, 3, STEEL[2]);
    hull.set(bx, y - 1, STEEL[0]);
    hull.set(bx + 1, y, STEEL[3]);
    for (let k = 2; k < 10; k += 2) {
      hull.set(bx - k, y, STEEL[1]);
      hull.set(bx - k - 1, y, STEEL[3]);
    }
    // 뱃머리 아래 매달린 닻 (옆구리 위)
    const ax = bx + 1;
    const ay = dBot(ax) + 2;
    hull.vline(ax, ay, ay + 3, STEEL[3]);
    hull.set(ax - 1, ay + 3, STEEL[2]);
    hull.set(ax + 1, ay + 3, STEEL[2]);
    hull.set(ax, ay, STEEL[1]);
  };

  let mastX = 0;
  let mastTop = 0;
  let boomEnd = 0;
  let boomY = 0;
  let helm = { x: 0, y: 0, lift: 0 };
  let frontRail = false;

  if (tier === 1) {
    // 조종석 (고물 쪽 — 니스 칠 테두리 안쪽 낮은 바닥 · 양옆 긴 의자 · 키 손잡이)
    const c0 = OX + 4;
    const c1 = OX + 24;
    const cy0 = cyI - 6;
    const cy1 = cyI + 6;
    hull.rect(c0, cy0, c1 - c0 + 1, cy1 - cy0 + 1, TEAK[2]);
    for (let y = cy0 + 1; y <= cy1; y += 2) hull.hline(c0 + 1, c1 - 1, y, TEAK[3]);
    cushion(c0 + 1, cy0, c1 - c0 - 1, 3, CUSH);
    cushion(c0 + 1, cy1 - 2, c1 - c0 - 1, 3, CUSH);
    // 니스 칠 테 (코밍)
    hull.hline(c0 - 1, c1 + 1, cy0 - 1, VARNISH[0]);
    hull.hline(c0 - 1, c1 + 1, cy1 + 1, VARNISH[1]);
    hull.vline(c1 + 1, cy0 - 1, cy1 + 1, VARNISH[1]);
    hull.vline(c0 - 1, cy0 - 1, cy1 + 1, VARNISH[0]);
    hull.set(c1 + 1, cy1 + 1, VARNISH[2]);
    // 키 손잡이 (고물 → 앞으로 뻗은 나무 막대, 끝에 감은 줄)
    hull.hline(OX + 1, OX + 15, cyI, VARNISH[0]);
    hull.hline(OX + 1, OX + 15, cyI + 1, VARNISH[2]);
    hull.hline(OX + 13, OX + 15, cyI, ROPE[0]);
    hull.hline(OX + 13, OX + 15, cyI + 1, ROPE[1]);
    hull.rect(OX, cyI - 1, 2, 4, STEEL[2]);
    helm = { x: OX + 18, y: cyI + 2, lift: 0 };
    // 앞 갑판 해치 · 계선주
    hatch(OX + 56, cyI - 3, 7, 5);
    cleat(OX + 2, dTop(OX + 2) + 1);
    cleat(OX + 2, dBot(OX + 2) - 1);
    cleat(OX + 62, cyI - 1 - lift(OX + 62));
    anchorAt(OX + L - 6);
    mastX = OX + 36;
    mastTop = OY - T.rig + 2;
    boomEnd = OX + 10;
    boomY = cyI - 9;
    seats.push({ x: OX + 30, y: 0, facing: "down" }, { x: OX + 46, y: 0, facing: "down" }, { x: OX + 61, y: 0, facing: "down" });
    for (const [sx, sy] of [
      [OX + 26, cyI - 7],
      [OX + 40, cyI - 7],
      [OX + 26, cyI + 1],
      [OX + 42, cyI + 1],
    ] as const)
      slots.push({ x: sx, y: sy, w: 12, h: 6 });
  } else if (tier === 2) {
    // 수영 발판 (고물 끝 — 티크 판 + 은색 사다리)
    // 조종석 (고물 — 깊게 파인 바닥 · ㄷ자 긴 의자 · 은색 타륜)
    const c0 = OX + 6;
    const c1 = OX + 30;
    const cy0 = cyI - 8;
    const cy1 = cyI + 8;
    hull.rect(c0, cy0, c1 - c0 + 1, cy1 - cy0 + 1, TEAK[2]);
    for (let y = cy0 + 1; y <= cy1; y += 2) hull.hline(c0, c1, y, TEAK[3]);
    hull.hline(c0, c1, cy0, mix(TEAK[3], SHADE, 0.3));
    cushion(c0 + 1, cy0 + 1, c1 - c0 - 1, 3, CUSH);
    cushion(c0 + 1, cy1 - 3, c1 - c0 - 1, 4, CUSH);
    cushion(c1 - 3, cy0 + 4, 3, cy1 - cy0 - 7, CUSH);
    // 조종석 테 (흰 겔코트)
    hull.hline(c0 - 1, c1 + 1, cy0 - 1, GELCOAT[0]);
    hull.hline(c0 - 1, c1 + 1, cy1 + 1, GELCOAT[1]);
    hull.vline(c1 + 1, cy0 - 1, cy1 + 1, GELCOAT[1]);
    hull.vline(c0 - 1, cy0 - 1, cy1 + 1, GELCOAT[0]);
    // 타륜 받침 · 타륜 (둥근 은색 바퀴 — 위에서 비스듬히 보여 납작한 타원)
    const wx = OX + 11;
    hull.rect(wx - 1, cyI - 1, 3, 3, STEEL[2]);
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      hull.set(Math.round(wx + Math.cos(ang) * 1.6), Math.round(cyI - 3 + Math.sin(ang) * 5), Math.sin(ang) < 0 ? STEEL[0] : STEEL[2]);
    }
    hull.vline(wx, cyI - 7, cyI + 1, STEEL[1]);
    helm = { x: OX + 15, y: cyI + 1, lift: 0 };
    // 앞 갑판 해치 둘 · 계선주
    hatch(OX + 60, cyI - 4, 10, 7);
    hatch(OX + 44, cyI - 3, 7, 5);
    cleat(OX + 2, dTop(OX + 2) + 1);
    cleat(OX + 2, dBot(OX + 2) - 1);
    cleat(OX + 84, cyI - 1 - lift(OX + 84));
    anchorAt(OX + L - 7);
    mastX = OX + 48;
    mastTop = OY - T.rig + 2;
    boomEnd = OX + 12;
    boomY = cyI - 11;
    frontRail = true;
    seats.push({ x: OX + 34, y: 0, facing: "down" }, { x: OX + 49, y: 0, facing: "down" }, { x: OX + 64, y: 0, facing: "down" }, { x: OX + 78, y: 0, facing: "down" }, { x: OX + 90, y: cyI + 1, facing: "right" });
    for (const [sx, sy] of [
      [OX + 36, cyI - 10],
      [OX + 52, cyI - 10],
      [OX + 66, cyI - 10],
      [OX + 34, cyI + 2],
      [OX + 50, cyI + 2],
      [OX + 64, cyI + 2],
      [OX + 8, cyI - 4],
      [OX + 76, cyI - 4],
    ] as const)
      slots.push({ x: sx, y: sy, w: 12, h: 6 });
  } else {
    // 2층 조타석 (고물 — 흰 받침 상자 위에 금 난간 · 타륜 · 선장 의자 · 앞면 사다리 · 둥근 창)
    const f0 = OX + 10;
    const f1 = OX + 38;
    const fy0 = cyI - 8;
    const fy1 = cyI + 7;
    const UP = 13; // 2층 높이
    // 받침 상자 앞면 (남쪽 벽 — 선체 색 · 둥근 창 둘)
    hull.rect(f0, fy1 - UP + 1, f1 - f0 + 1, UP, GELCOAT[1]);
    hull.hline(f0, f1, fy1, GELCOAT[2]);
    hull.vline(f1, fy1 - UP + 1, fy1, GELCOAT[2]);
    for (let x = f0; x <= f1; x++) {
      hull.set(x, fy1 - UP + 1, GELCOAT[0]);
      hull.set(x, fy1 - 3, HC[0]);
      hull.set(x, fy1 - 2, HC[1]);
      hull.set(x, fy1 - 1, HC[2]);
    }
    const ports: number[] = [f0 + 4, f0 + 11];
    for (const px of ports) {
      const py = fy1 - 7;
      hull.rect(px - 1, py - 1, 4, 4, GOLD[2]);
      hull.rect(px, py, 2, 2, 0x2a3a58);
      hull.set(px, py, 0x8ab4d8);
      lit.rect(px, py, 2, 2, LAMP_WARM);
      lights.push({ x: px + 1, y: py + 1, c: LAMP_WARM, r: 6 });
    }
    // 사다리 (앞면 오른쪽 — 금 손잡이 · 계단)
    const lx = f1 - 7;
    hull.vline(lx, fy1 - UP, fy1, GOLD[2]);
    hull.vline(lx + 4, fy1 - UP, fy1, GOLD[2]);
    for (let y = fy1 - UP + 2; y <= fy1 - 1; y += 3) hull.hline(lx + 1, lx + 3, y, TEAK[1]);
    // 2층 바닥 (티크 · 흰 테)
    const top0 = fy0 - UP;
    const top1 = fy1 - UP;
    for (let y = top0; y <= top1; y++)
      for (let x = f0; x <= f1; x++) {
        const edge = y === top0 || y === top1 || x === f0 || x === f1;
        hull.set(x, y, edge ? (y === top1 ? GELCOAT[1] : GELCOAT[0]) : (y - top0) % 3 === 2 ? TEAK[2] : (x + y * 5) % 19 === 0 ? TEAK[2] : TEAK[0]);
      }
    // 2층 둘레 선 (뒤 갑판과 나뉘게) · 앞면 위 금 띠 · 갑판에 떨어지는 그늘 (빛은 왼쪽 위)
    const edgeC = mix(GELCOAT[2], SHADE, 0.55);
    hull.hline(f0 - 1, f1 + 1, top0 - 1, edgeC);
    hull.vline(f0 - 1, top0 - 1, fy1, edgeC);
    hull.vline(f1 + 1, top0 - 1, fy1, edgeC);
    hull.hline(f0, f1, top1 + 1, GOLD[1]);
    for (let x = f0; x <= f1 + 3; x++) blend(hull, x, fy1 + 1, 0x3a2a1a, 80);
    for (let y = top0 + 2; y <= fy1; y++) blend(hull, f1 + 2, y, 0x3a2a1a, 70);
    // 선장 의자 (2층 가운데 뒤 — 크림 가죽) · 타륜 (금)
    hull.rect(f0 + 10, top0 + 2, 7, 4, 0xf6eed8);
    hull.hline(f0 + 10, f0 + 16, top0 + 2, 0xffffff);
    hull.hline(f0 + 10, f0 + 16, top0 + 5, 0xc4b08a);
    hull.rect(f0 + 20, top0 + 4, 6, 5, 0x24304a); // 계기판
    hull.hline(f0 + 20, f0 + 25, top0 + 4, 0x4a5a7a);
    lit.set(f0 + 21, top0 + 5, 0x7af0ff);
    lit.set(f0 + 23, top0 + 5, 0x9aff9a);
    lit.set(f0 + 22, top0 + 6, 0xffd060);
    hull.set(f0 + 21, top0 + 5, 0x3a8a9a);
    hull.set(f0 + 23, top0 + 5, 0x4a8a4a);
    const wx = f0 + 27;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      hull.set(Math.round(wx + Math.cos(ang) * 1.6), Math.round(top0 + 5 + Math.sin(ang) * 4), Math.sin(ang) < 0 ? GOLD[0] : GOLD[2]);
    }
    hull.set(wx, top0 + 5, GOLD[1]);
    helm = { x: f0 + 22, y: top1 - 2, lift: UP };
    // 2층 금 난간 (뒤쪽 — 사람 뒤) · 앞쪽 난간은 front 층
    for (let x = f0; x <= f1; x += 4) hull.vline(x, top0 - 4, top0, GOLD[2]);
    // 고물 수영 발판 (조타석 뒤)
    hull.rect(OX, cyI - 6, 3, 13, TEAK[1]);
    for (let y = cyI - 6; y <= cyI + 6; y += 3) hull.hline(OX, OX + 2, y, TEAK[3]);
    // 앞 갑판: 해치 둘 · 선베드 자리(쿠션 깔린 앞 갑판) · 계선주
    hatch(OX + 99, cyI - 3, 8, 6);
    cleat(OX + 2, dTop(OX + 2) + 1);
    cleat(OX + 2, dBot(OX + 2) - 1);
    cleat(OX + 104, cyI - 1 - lift(OX + 104));
    anchorAt(OX + L - 8);
    // 뱃머리 금 달 장식 (옆구리 — 초승달 + 물결 한 줄)
    {
      const bx = OX + L - 22;
      const by = dBot(bx) + Math.floor((waterAt(bx) - dBot(bx)) / 2) - 1;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const r0 = Math.hypot(x, y);
          const r1 = Math.hypot(x - 1.6, y - 0.8);
          if (r0 <= 3.2 && r1 > 2.6) hull.set(bx + x, by + y, x < 0 ? HULL_DECO[0] : HULL_DECO[1]);
        }
      for (let x = -12; x <= -5; x++) hull.set(bx + x, by + 2 + (Math.floor((x + 12) / 2) % 2 ? 0 : 1), HULL_DECO[1]);
    }
    mastX = OX + 66;
    mastTop = OY - T.rig + 2;
    boomEnd = OX + 42;
    boomY = cyI - 12;
    frontRail = true;
    seats.push(
      { x: OX + 46, y: 0, facing: "down" },
      { x: OX + 60, y: 0, facing: "down" },
      { x: OX + 74, y: 0, facing: "down" },
      { x: OX + 88, y: 0, facing: "down" },
      { x: OX + 101, y: 0, facing: "down" },
      { x: OX + 14, y: 0, facing: "down" },
      { x: OX + 112, y: cyI + 1, facing: "right" },
    );
    for (const [sx, sy] of [
      [OX + 42, cyI - 13],
      [OX + 56, cyI - 13],
      [OX + 70, cyI - 13],
      [OX + 84, cyI - 13],
      [OX + 42, cyI - 5],
      [OX + 72, cyI - 5],
      [OX + 86, cyI - 5],
      [OX + 42, cyI + 3],
      [OX + 56, cyI + 3],
      [OX + 70, cyI + 3],
      [OX + 84, cyI + 3],
      [OX + 22, cyI + 9],
    ] as const)
      slots.push({ x: sx, y: sy, w: 12, h: 6 });
  }
  // 낚시 자리 y = 앞 뱃전 바로 안 (발) · 뱃전에 낚싯대 꽂이
  for (const s of seats) {
    if (s.facing !== "down") continue;
    s.y = dBot(s.x) - 1;
    hull.set(s.x + 5, dBot(s.x + 5), STEEL[3]);
    hull.set(s.x + 5, dBot(s.x + 5) - 1, STEEL[1]);
  }

  // 고물 이름판 자리 (작은 금·은 판 — 글자는 장면이 따로)
  // 정박 밧줄 (고물 계선주 → 부잔교 쪽 왼쪽 밖)
  for (const yy of [dTop(OX + 2) + 1, dBot(OX + 2) - 1]) {
    hull.set(OX - 1, yy + (yy > cyI ? 1 : -1), ROPE[1]);
    hull.set(OX - 2, yy + (yy > cyI ? 2 : -2), ROPE[1]);
  }

  // ── 눈 (갑판에 덮인 눈 — 덩어리 잡음으로 군데군데 판자가 드러나게 · 북쪽 난간 밑 눈 둑 · 뱃전 윗면) ──
  if (snowy) {
    const vn = (x: number, y: number, sc: number, salt: number) => {
      const gx = x / sc;
      const gy = y / sc;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = hash(x0, y0, salt);
      const b = hash(x0 + 1, y0, salt);
      const c = hash(x0, y0 + 1, salt);
      const d = hash(x0 + 1, y0 + 1, salt);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    const isSnow = (x: number, y: number) => {
      if (half(x) < 1 || y < dTop(x) || y > dBot(x)) return false;
      const n = vn(x, y * 1.6, 7, 41) * 0.75 + vn(x, y, 3, 42) * 0.25;
      const north = (y - dTop(x)) / Math.max(1, dBot(x) - dTop(x)); // 0 북쪽 → 1 남쪽
      return n > 0.46 + north * 0.2 || y <= dTop(x) + 1 + Math.floor(hash(x >> 2, 1, 43) * 2.4);
    };
    for (let x = OX; x < OX + L; x++)
      for (let y = dTop(x); y <= dBot(x); y++) {
        if (!isSnow(x, y) || !bareDeck(x, y)) continue;
        // 눈 덩이 아래쪽 가장자리는 그늘 · 위쪽 가장자리는 밝게
        hull.set(x, y, !isSnow(x, y + 1) ? SNOW_S : !isSnow(x, y - 1) ? 0xffffff : SNOW);
      }
    // 남쪽 뱃전 윗면 눈 띠
    for (let x = OX; x < OX + L; x++) if (half(x) >= 1 && hash(x, 2, 44) < 0.75) hull.set(x, dBot(x), SNOW);
    // 붙이 윗면 눈 (해치·조종석 테·2층 바닥 앞 가장자리)
    for (let y = OY - 16; y < OY + D; y++)
      for (let x = OX; x < OX + L; x++) {
        if (bareDeck(x, y) || !solid(hull, x, y) || bareDeck(x, y - 1) === false && solid(hull, x, y - 1)) continue;
        if (y > dBot(x) || y < OY - 16) continue;
        // 위가 비었거나 갑판 바닥인 붙이 윗줄 → 눈
        if (hash(x, y, 45) < 0.8 && !bareDeck(x, y)) hull.set(x, y, SNOW);
      }
    // 3단계 2층 바닥 눈 (같은 잡음)
    if (tier === 3)
      for (let y = cyI - 21 + 1; y <= cyI - 6 - 1; y++)
        for (let x = OX + 11; x <= OX + 37; x++) {
          const c = hull.get(x, y) >>> 8;
          if (c !== TEAK[0] && c !== TEAK[2]) continue;
          const n = vn(x, y * 1.6, 6, 46) * 0.8 + vn(x, y, 3, 47) * 0.2;
          if (n > 0.42) hull.set(x, y, n < 0.47 ? SNOW_S : SNOW);
        }
    // 고드름 (뱃전 난간 띠 아래 옆구리로)
    for (let x = OX + 3; x < OX + L - 6; x++) {
      if (hash(x, 9, 51) > 0.2) continue;
      const y0 = dBot(x) + 1;
      const len = 2 + Math.floor(hash(x, 9, 52) * 3);
      hull.set(x, y0, ICE[0]);
      for (let k = 1; k <= len && y0 + k < waterAt(x) - 1; k++) hull.set(x, y0 + k, k === len ? ICE[2] : ICE[1]);
    }
  }

  // 북쪽 난간 (사람 뒤 — 2·3단계는 기둥 + 줄, 1단계는 낮은 나무 난간 없음)
  if (frontRail) {
    const railC = tier === 3 ? GOLD : STEEL;
    for (let x = OX + 4; x < OX + L - 4; x++) {
      const y = dTop(x) - 4;
      if ((x - OX) % 8 === 4) hull.vline(x, y, dTop(x) - 1, railC[2]);
    }
  }
  toneOutline(hull);
  // 줄은 테 뒤에 (가는 줄에 테가 붙으면 굵어진다)
  if (frontRail) {
    const railC = tier === 3 ? GOLD : STEEL;
    for (let x = OX + 4; x < OX + L - 4; x++) {
      const y = dTop(x) - 4;
      blend(hull, x, y, railC[1], 220);
    }
  }

  // ── 물 (배 밑 그늘 · 물선 거품 · 고물·뱃머리 잔물결) ──
  for (let x = OX - 2; x < OX + L + 2; x++) {
    const xx = Math.max(OX, Math.min(OX + L - 1, x));
    if (half(xx) < 0.3) continue;
    const wy = waterAt(xx);
    blend(water, x, wy + 1, 0x0a2a48, 110);
    blend(water, x, wy + 2, 0x0a2a48, 60);
    blend(water, x, wy + 3, 0x0a2a48, 25);
    if (hash(x, 1, 61) < 0.55) blend(water, x, wy + 2, 0xe8fbff, 150);
  }
  for (let k = 0; k < 4; k++) {
    blend(water, OX + L + k, CY + 2 + k, 0xe8fbff, 140 - k * 25);
    blend(water, OX - 2 - k, CY + S - 1 + (k >> 1), 0xe8fbff, 120 - k * 20);
  }

  // ── 돛대·돛 (rig) ──
  const bowX = OX + L - 2;
  const bowY = cyI - lift(bowX) - 2;
  // 큰 돛 (돛대 ← 붐 끝 · 뒤 가장자리는 바깥으로 살짝 부푼 곡선)
  const luffTop = mastTop + 3;
  const footY = boomY - 1;
  const leechX = (y: number) => {
    const k = (y - luffTop) / (footY - luffTop); // 0 위 → 1 아래
    const straight = mastX + (boomEnd + 1 - mastX) * k;
    return straight - Math.sin(k * Math.PI) * (mastX - boomEnd) * 0.1;
  };
  if (sailsUp) {
    for (let y = luffTop; y <= footY; y++) {
      const lx = Math.round(leechX(y));
      for (let x = lx; x <= mastX - 1; x++) {
        const u = (mastX - x) / Math.max(1, mastX - lx); // 0 돛대 → 1 뒤 가장자리
        let c = SC[1];
        if (u > 0.82 || x === lx) c = SC[0];
        else if (u < 0.12) c = SC[2];
        else if (u < 0.3 && hash(x, y >> 2, 71) < 0.5) c = mix(SC[1], SC[2], 0.5);
        if (y >= footY - 1) c = SC[2];
        // 천 이음 (뒤 가장자리에 직각으로 기운 줄 — 6px마다)
        if ((y - luffTop + Math.round((mastX - x) * 0.25)) % 7 === 6 && x > lx) c = mix(c, SC[3], 0.45);
        rig.set(x, y, c);
      }
      // 돛 살 (뒤 가장자리에서 안으로 짧게)
      if ((y - luffTop) % Math.max(8, Math.round((footY - luffTop) / 4)) === 5 && y < footY - 3) for (let k = 1; k <= 5 && lx + k < mastX; k++) rig.set(lx + k, y, SC[2]);
    }
    // 앞 돛 (돛대 위쪽 → 뱃머리 앞 줄을 따라 · 아래 끝은 갑판에서 높이 띄워 앞 갑판이 보이게)
    const jibHead = mastTop + Math.round((footY - mastTop) * 0.14);
    const tackX = bowX - 3;
    const tackY = bowY - 3;
    const clewX = mastX + Math.round((bowX - mastX) * 0.3);
    const clewY = cyI - (tier === 1 ? 12 : tier === 2 ? 15 : 18);
    const luffAt = (y: number) => mastX + 2 + (tackX - mastX - 2) * ((y - jibHead) / (tackY - jibHead));
    const leechAt = (y: number) => {
      const k = (y - jibHead) / (clewY - jibHead);
      return mastX + 2 + (clewX - mastX - 2) * k + Math.sin(k * Math.PI) * 2;
    };
    const footAt = (y: number) => clewX + (tackX - clewX) * ((y - clewY) / (tackY - clewY));
    for (let y = jibHead; y <= tackY; y++) {
      const xa = luffAt(y);
      const xb = y <= clewY ? leechAt(y) : footAt(y);
      const x0 = Math.round(Math.min(xa, xb));
      const x1 = Math.round(Math.max(xa, xb)) - 1;
      for (let x = x0; x <= x1; x++) {
        const u = (x - x0) / Math.max(1, x1 - x0);
        let c = u < 0.2 ? SC[0] : u > 0.86 ? SC[2] : SC[1];
        if (y > clewY - 2 && x <= Math.round(xb) + 1) c = SC[2];
        if ((x - mastX + Math.round((y - jibHead) * 0.6)) % 9 === 8) c = mix(c, SC[3], 0.35);
        rig.set(x, y, c);
      }
      // 2·3단계 앞 돛 뒤 가장자리 자외선 띠 (남색·금 — 다른 색 계열)
      if (tier >= 2 && y <= clewY) {
        const band = tier === 3 ? [sailGold[1], sailGold[2]] : [sailNavy[0], sailNavy[1]];
        const bx = Math.round(xb);
        rig.set(bx, y, band[0]);
        rig.set(bx + 1, y, band[1]);
      }
    }
    // 돛 무늬 (2 = 남색 띠 둘 · 3 = 금 초승달과 물결) — 장식이라 돛 색과 다른 계열로 고정
    if (tier === 2) {
      for (const yy of [footY - 8, footY - 5]) {
        const lx = Math.round(leechX(yy));
        for (let x = lx + 1; x < mastX; x++) rig.set(x, yy, yy === footY - 8 ? sailNavy[0] : sailRed);
      }
    } else if (tier === 3) {
      const my = Math.round(luffTop + (footY - luffTop) * 0.5);
      const mx = Math.round((leechX(my) + mastX) / 2) + 1;
      for (let y = -5; y <= 5; y++)
        for (let x = -5; x <= 5; x++) {
          const r0 = Math.hypot(x, y);
          const r1 = Math.hypot(x - 2.6, y - 1.4);
          if (r0 <= 5.2 && r1 > 4.2) rig.set(mx + x, my + y, x < -1 ? sailGold[0] : r0 > 4.4 ? sailGold[2] : sailGold[1]);
        }
      for (let x = -9; x <= 8; x++) {
        const wy = my + 9 + (Math.floor((x + 9) / 3) % 2 ? 0 : 1);
        if (Math.round(leechX(wy)) < mx + x && mx + x < mastX) rig.set(mx + x, wy, sailNavy[0]);
      }
    } else {
      // 1단계: 돛 끝 작은 별 패치 (빨강)
      const py = luffTop + 8;
      rig.set(mastX - 3, py, sailRed);
      rig.hline(mastX - 4, mastX - 2, py + 1, sailRed);
      rig.set(mastX - 3, py + 2, mix(sailRed, SHADE, 0.25));
    }
  } else {
    // 접은 돛 (정박 기본): 큰 돛은 붐 위에 접어 돛 덮개(돛 색)를 씌우고, 앞 돛은 앞 줄에 말아 둔다 — 위·아래 칸 배를 가리지 않게
    const cx0 = boomEnd + 1;
    for (let x = cx0; x <= mastX - 1; x++) {
      const k = (x - cx0) / Math.max(1, mastX - 1 - cx0); // 0 끝 → 1 돛대
      const th = 2 + Math.round(k * (tier === 1 ? 1.6 : 2.6));
      for (let j = 0; j < th; j++) {
        const y = boomY - 1 - j;
        let c = j === th - 1 ? SC[0] : j === 0 ? SC[2] : SC[1];
        if ((x - cx0) % 6 === 5 && j < th - 1) c = SC[2]; // 덮개 묶음 끈
        rig.set(x, y, c);
      }
      rig.set(x, boomY - 1, SC[3]);
    }
    rig.set(cx0, boomY - 2, SC[2]);
    // 돛대 쪽 덮개 목 (돛대에 감싼 부분)
    rig.vline(mastX - 1, boomY - 6, boomY - 1, SC[1]);
    rig.set(mastX - 1, boomY - 6, SC[0]);
  }
  // 붐 (돛 아래 가로 막대 — 끝에 묶은 줄)
  rig.hline(boomEnd, mastX, boomY, tier === 1 ? VARNISH[0] : STEEL[1]);
  rig.hline(boomEnd, mastX, boomY + 1, tier === 1 ? VARNISH[2] : STEEL[3]);
  rig.set(boomEnd, boomY + 2, ROPE[1]);
  // 돛대 (2px — 빛 받는 왼쪽 밝게)
  for (let y = mastTop; y <= cyI; y++) {
    rig.set(mastX, y, tier === 1 ? VARNISH[0] : STEEL[0]);
    rig.set(mastX + 1, y, tier === 1 ? VARNISH[2] : STEEL[2]);
  }
  // 돛대 받침 · 가로대 (스프레더)
  rig.rect(mastX - 1, cyI - 1, 4, 2, tier === 1 ? VARNISH[1] : STEEL[2]);
  const spreaders = tier === 3 ? [0.35, 0.62] : [0.45];
  for (const f of spreaders) {
    const sy = Math.round(mastTop + (cyI - mastTop) * f);
    rig.hline(mastX - 2, mastX + 3, sy, STEEL[2]);
  }
  // 돛대 꼭대기 (풍향계 · 정박등)
  rig.set(mastX, mastTop - 1, STEEL[2]);
  rig.hline(mastX - 2, mastX + 1, mastTop - 2, tier === 3 ? GOLD[1] : 0xe0504a);
  // 3단계 돛대 꼭대기 깃발 (작은 금 달 페넌트)
  if (tier === 3) {
    rig.hline(mastX + 2, mastX + 6, mastTop, NAVY_TRIM[1]);
    rig.hline(mastX + 2, mastX + 4, mastTop + 1, NAVY_TRIM[1]);
    rig.set(mastX + 3, mastTop, GOLD[1]);
  } else {
    rig.hline(mastX + 2, mastX + 5, mastTop, 0xe0504a);
    rig.hline(mastX + 2, mastX + 3, mastTop + 1, 0xc0383a);
  }
  if (snowy) {
    // 붐 위 눈 · 돛 아래 주름에 쌓인 눈 · 가로대 눈
    for (let x = boomEnd; x <= mastX; x++) if (hash(x, 3, 81) < 0.8) rig.set(x, boomY - 1, SNOW);
    if (sailsUp) for (let x = Math.round(leechX(footY)) + 1; x < mastX; x++) if (hash(x, 4, 82) < 0.45) rig.set(x, footY - 2, SNOW);
    else for (let x = boomEnd + 2; x < mastX - 1; x++) if (hash(x, 4, 83) < 0.8) rig.set(x, boomY - 2 - (2 + Math.round(((x - boomEnd - 1) / Math.max(1, mastX - boomEnd - 2)) * (tier === 1 ? 1.6 : 2.6))) + 1, SNOW);
    for (const f of spreaders) {
      const sy = Math.round(mastTop + (cyI - mastTop) * f);
      rig.hline(mastX - 2, mastX + 3, sy - 1, SNOW);
    }
    rig.hline(mastX - 2, mastX + 1, mastTop - 3, SNOW);
  }
  toneOutline(rig, 0.4);
  if (!sailsUp) {
    // 말아 둔 앞 돛 (테 뒤에 가늘게 — 앞 줄을 따라, 아래가 굵고 위로 가늘게, 바깥은 자외선 띠 색)
    const band = tier === 1 ? [SC[1], SC[2]] : tier === 3 ? [sailGold[1], sailGold[2]] : [sailNavy[0], sailNavy[1]];
    const fx0 = mastX + 1;
    const fy0 = mastTop + 2;
    const fx1 = bowX - 2;
    const fy1 = bowY - 1;
    const n = Math.max(Math.abs(fx1 - fx0), Math.abs(fy1 - fy0));
    for (let i = Math.round(n * 0.1); i <= n; i++) {
      const x = Math.round(fx0 + ((fx1 - fx0) * i) / n);
      const y = Math.round(fy0 + ((fy1 - fy0) * i) / n);
      const k = i / n;
      rig.set(x, y, band[0]);
      if (k > 0.45) rig.set(x - 1, y, SC[1]);
      if (k > 0.8) rig.set(x, y + 1, band[1]);
    }
  }
  // 줄 (테 뒤 — 앞 줄 · 뒤 줄 · 옆 줄)
  const wire = 0x8a929c;
  line(rig, mastX + 1, mastTop, bowX, bowY, wire, 200);
  line(rig, mastX, mastTop, OX + 1, cyI - 3, wire, 150);
  line(rig, mastX - 1, mastTop + 2, mastX - 3, dTop(mastX), wire, 120);
  line(rig, mastX + 2, mastTop + 2, mastX + 4, dBot(mastX) - 1, wire, 120);
  // 큰 돛 아래 끝 당김줄 (붐 → 고물)
  line(rig, boomEnd + 2, boomY + 1, boomEnd + 3, cyI + 2, ROPE[1], 170);

  // 크리스마스: 앞 줄·뒤 줄을 따라 전구 (돛대 꼭대기에서 뱃머리·고물로 — 「만선 장식」)
  if (xmas) {
    const string = (x0: number, y0: number, x1: number, y1: number, step: number, seed: number) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 2, k = 0; i < n - 1; i += step, k++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n);
        const y = Math.round(y0 + ((y1 - y0) * i) / n);
        const c = BULB[(k + seed) % 4];
        rig.set(x, y, c);
        bulbs.push([x, y, c]);
      }
    };
    string(mastX + 1, mastTop, bowX, bowY, 5, 0);
    string(mastX, mastTop, OX + 1, cyI - 3, 5, 2);
    // 돛대 꼭대기 별
    rig.set(mastX, mastTop - 5, 0xfff0a0);
    rig.hline(mastX - 1, mastX + 1, mastTop - 4, 0xffe060);
    rig.set(mastX, mastTop - 3, 0xffd040);
    bulbs.push([mastX, mastTop - 4, 0xffe060]);
  }

  // ── 앞 뱃전 (front — 사람 앞) ──
  const seatGap = (x: number) => seats.some((s) => s.facing === "down" && Math.abs(x - (s.x + 1)) <= 5);
  if (frontRail) {
    const railC = tier === 3 ? GOLD : STEEL;
    // 기둥 (뱃전 위 4px) · 줄 · 낚시 자리마다 줄을 터 둔다 (드나드는 문)
    for (let x = OX + 4; x < OX + L - 4; x++) {
      const yb = dBot(x);
      if ((x - OX) % 8 === 4 || (!seatGap(x) && seatGap(x - 1)) || (!seatGap(x) && seatGap(x + 1))) {
        front.vline(x, yb - 4, yb - 1, railC[2]);
        front.set(x, yb - 4, railC[0]);
      }
      if (!seatGap(x)) blend(front, x, yb - 4, railC[1], 230);
    }
    // 뱃머리 난간 (뾰족한 고리)
    for (let x = OX + L - 14; x < OX + L - 1; x++) {
      const yb = dBot(x);
      blend(front, x, yb - 4, railC[1], 230);
    }
  }
  if (xmas) {
    // 앞 뱃전 꽃줄 (초록 가지 + 전구 — 낚시 자리는 비운다)
    for (let x = OX + 4; x < OX + L - 6; x++) {
      if (seatGap(x)) continue;
      const yb = dBot(x) + 1 + (Math.floor((x - OX) / 6) % 2 ? 0 : 1);
      front.set(x, yb, (x & 1) === 0 ? 0x2a7a46 : 0x3a9a5a);
      if ((x - OX) % 6 === 3) {
        const c = BULB[((x - OX) / 6) & 3];
        front.set(x, yb + 1, c);
        bulbs.push([x, yb + 1, c]);
      }
    }
    // 리스 (1·2단계는 고물 옆구리, 3단계는 2층 조타석 앞면) — 초록 고리 + 빨간 리본
    const wreath = (cx: number, cy: number) => {
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const r = Math.hypot(x, y);
          if (r <= 3.3 && r >= 1.5) front.set(cx + x, cy + y, hash(x, y, 91) < 0.5 ? 0x2a7a46 : 0x3a9a5a);
        }
      front.set(cx - 2, cy - 2, 0xff5a4a);
      front.set(cx + 2, cy + 1, 0xffd04a);
      front.set(cx - 1, cy + 2, 0xff5a4a);
      front.set(cx, cy + 3, 0xd83a3a);
      front.set(cx - 1, cy + 4, 0xd83a3a);
      front.set(cx + 1, cy + 4, 0xd83a3a);
    };
    if (tier === 3) wreath(OX + 27, cyI);
    else wreath(OX + 7, dBot(OX + 7) + Math.round(S / 2));
    // 리본 (고물 계선주)
    front.set(OX + 3, dTop(OX + 3), 0xd83a3a);
    front.set(OX + 4, dTop(OX + 3) - 1, 0xff5a4a);
    front.set(OX + 2, dTop(OX + 3) - 1, 0xff5a4a);
  }
  if (tier === 3) {
    // 2층 조타석 앞 난간 (사다리 자리 비움)
    const f0 = OX + 10;
    const f1 = OX + 38;
    const top1 = cyI + 7 - 13;
    for (let x = f0; x <= f1; x++) {
      if (x >= f1 - 7 && x <= f1 - 3) continue;
      blend(front, x, top1 - 4, GOLD[1], 230);
      if ((x - f0) % 4 === 0) front.vline(x, top1 - 4, top1, GOLD[2]);
    }
    for (let x = f0; x <= f1; x++) blend(front, x, cyI - 8 - 13 - 4, GOLD[1], 200);
    if (snowy) for (let x = f0; x <= f1; x++) if (hash(x, 5, 93) < 0.6) front.set(x, top1 - 5, SNOW);
  }

  // ── 밤 불빛 ──
  // 돛대 꼭대기 정박등 (흰빛) · 뱃머리 등 (오른쪽 초록·왼쪽 빨강 — 한 점) · 고물 등 · 갑판 등
  lit.set(mastX, mastTop - 1, 0xffffff);
  lights.push({ x: mastX, y: mastTop - 1, c: 0xfff6e0, r: 7 });
  lit.set(bowX - 1, bowY + 1, 0x7aff9a);
  lit.set(bowX - 2, bowY + 1, 0xff6a5a);
  lights.push({ x: bowX - 1, y: bowY + 1, c: 0x9affb0, r: 5 });
  lit.set(OX + 1, cyI, 0xfff2d0);
  lights.push({ x: OX + 1, y: cyI, c: LAMP_WARM, r: 5 });
  // 돛대 중간 갑판 비춤등 (돛이 아래에서 은은히 밝게)
  {
    const sy = Math.round(mastTop + (cyI - mastTop) * (tier === 3 ? 0.62 : 0.45)) + 1;
    lit.set(mastX - 1, sy, LAMP_WARM);
    // 갑판을 비추는 빛 (돛대 발 둘레가 따뜻하게 밝다)
    lights.push({ x: mastX, y: cyI - 2, c: LAMP_WARM, r: tier === 1 ? 12 : tier === 2 ? 15 : 18 });
  }
  // 2·3단계 뱃전 발밑등 (작은 따뜻한 점)
  if (tier >= 2)
    for (let x = OX + 12; x < OX + L - 16; x += 16) {
      lit.set(x, dBot(x) + 1, LAMP_WARM);
      lights.push({ x, y: dBot(x) + 1, c: LAMP_WARM, r: 3 });
    }

  const deckSpan = (x: number): [number, number] | null => (half(x) >= 2 ? [deckTop(x) + 1, deckBot(x) - 1] : null);
  const walkSpans = (x: number): [number, number][] => {
    const s = deckSpan(x);
    return s ? [s] : [];
  };
  const cue = new Grid(W, H);
  sparkle(cue, helm.x + 4, helm.y - helm.lift - 24);
  return {
    tier,
    w: W,
    h: H,
    hullBox: { x: OX, y: OY, w: L, h: D + S },
    water,
    hull,
    rig,
    front,
    lit,
    rigBase: cyI,
    frontBase: Math.round(CY + D / 2),
    seats,
    slots,
    helm,
    cue,
    board: { x: OX + 2, y: cyI },
    lights,
    bulbs,
    deckSpan,
    walkSpans,
  };
}

// ══════════════════════ 모터 요트 v2 — 디자인마다 배 종류·실루엣·갑판이 다르다 ══════════════════════
const GLASS = [0x161d2a, 0x26324a, 0x4a6484, 0x9cc2de] as const; // 깊음 · 바탕 · 반사 · 번쩍
const NAVY_GLASS = [0x0d1830, 0x1a2c52, 0x38568a, 0x9cc4ec] as const;
const WIN_LIT = [0xffe8b0, 0xffd07a, 0xe8a858] as const;
const UNDERWATER = 0x5ae6ff;
const DASH = [0x3a404c, 0x262a34, 0x1a1d24] as const;
const SCREEN = [0x7af0ff, 0x4ab8d8, 0x9aff9a, 0xffd060] as const;
const MAHOG = [0xe0a066, 0xc47e48, 0xa8663a, 0x7a4426] as const;
const FISH_PAD = [0xeefaff, 0x9ed8ff, 0xffffff, 0x6abcf0] as const; // 밝음 · 바탕 · 물고기 · 줄무늬
const FISH_RIM = 0x163a6a;
/** 낚시 표지 깃발 (난간에 꽂힌 주황 깃발 + 흰 물고기) */
const FISH_FLAG = [0xffb35a, 0xff7a1e, 0xc8520e] as const;
const BAIT = [0xff9a4a, 0xd8662a] as const;
const ROD = [0x3a2a22, 0xe8483a, 0xf4f4ee] as const;
const NET = [0xe4ecf0, 0xffffff] as const;
const ORANGE = [0xffb070, 0xf07a28, 0xc05a18, 0x8a3c10] as const;
const RUBBER = [0x4a4e56, 0x2c2f35] as const;
const NEON2 = 0x3af0ff;
/** 밤 눈빛 (달빛 받은 눈 — 밤 어둠 위에 살짝 더해 갑판보다 밝게) */
const SNOW_NIGHT = 0xa8c4ec;
/** 배치 격자 한 칸 (px) — 옛 가구 칸 12×6 = 2×1칸 */
export const YACHT_GRID = 6;
/** 갑판 발밑등 기본 반경 (조명 테마가 opts.footLightR로 바꾼다) */
export const YACHT_FOOT_LIGHT_R = 3;

type Geo = {
  L: number;
  D: number;
  S: number;
  rig: number;
  padL?: number;
  padR?: number;
  bowStart: number;
  bowExp: number;
  bowTip?: number;
  sternR?: number;
  sheer: number;
  sheerStart?: number;
  rake: number;
  rakeExp?: number;
  sternRake?: number;
  /** 쌍동선: hb 선체 하나 폭 · bridgeEnd 가운데 갑판 끝 · netEnd 그물 끝 (lx) */
  cat?: { hb: number; bridgeEnd: number; netEnd: number };
};
type Style = {
  metal: readonly [Color, Color, Color, Color];
  wall: readonly [Color, Color, Color, Color];
  roof: readonly [Color, Color, Color];
  cush: readonly [Color, Color, Color];
  captain: readonly [Color, Color, Color];
};
type Struct = { x0: number; x1: number; yN: (x: number) => number; yS: (x: number) => number; h: (x: number) => number; base?: (x: number) => number };
type Fin = {
  rail: "rail" | "bulwark" | "panel" | "low";
  /** 난간 범위 (lx) — 없으면 고물 뒤 몇 칸 빼고 전체 */
  railFrom?: number;
  roofRails?: { x0: number; x1: number; n: (x: number) => number; s: (x: number) => number; lf: (x: number) => number }[];
  /** 지붕 처마 (고드름 · 크리스마스 전구) — 화면 y */
  lips?: { x0: number; x1: number; y: (x: number) => number }[];
  /** 전구줄 · 꼭대기 등 · 별 */
  mast: { x: number; y: number };
  wreath?: [number, number];
  uw: number[];
  rigDraw?: () => void;
  rigThin?: () => void;
  neon?: boolean;
  /** 깃대 (고물) 꼭대기 — flagAt */
  flag: { x: number; y0: number; y1: number };
  /** 윗층 갑판 (가구를 놓을 수 있는 지붕 바닥 — 평면 좌표 + 높이) */
  upper?: { x0: number; x1: number; n: (x: number) => number; s: (x: number) => number; lf: (x: number) => number }[];
  /** 12/13 낚시 자리를 정해 둔다 (동쪽 그림 자리 — 없으면 pickSeats). 어업지도단속선: 조타실 뒤(동쪽 그림) 통로라 빈 갑판으로 고르지 못한다 */
  seats?: YachtSeat[];
  /**
   * 12/16 1인 쪽배: 요트 붙이(낚시 매트·미끼 통·꽂힌 낚싯대·낚시 깃발·난간·고물 깃대·항해등·발밑등·키 불빛·크리스마스 전구줄·가구 칸)를 안 그린다.
   * 고물 깃대 자리(flag·표식 staff)는 등불 기둥이 대신한다 (drawDinghy가 그린다)
   */
  dinghy?: boolean;
  /** 12/16 오르는 곳 lx (없으면 고물 끝 2 — 쪽배는 가운데: 키 고물 끝 · 낚시 좌판 뱃머리 쪽과 E 반지름이 안 겹치게) */
  boardLx?: number;
};

export function woodTone(c: Color): [Color, Color, Color, Color] {
  return [mix(c, 0xffd8a0, 0.42), c, mix(c, 0x2a0e06, 0.28), mix(c, 0x1a0804, 0.5)];
}

function makeKit(tier: YachtTier, design: MotorDesign, g: Geo, st: Style, opts: YachtOpts) {
  const concept = opts.concept ?? "default";
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const dye = YACHT_DESIGN_DYE[design];
  const HC = yachtWoodHull(design) ? woodTone(opts.hull ?? dye.hull) : cloth(opts.hull ?? dye.hull);
  const AC = cloth(opts.accent ?? opts.sail ?? dye.accent);
  const MET = st.metal;
  const { L, D, S } = g;
  const padL = g.padL ?? PAD;
  const padR = g.padR ?? PAD;
  // 12/10 둘레 여백 EDGE (고물 발판·수중등 물빛·뱃머리 낚싯대 끝이 그림 칸 끝에 닿아 잘렸다 — yachtShopClip.test). 좌표는 모두 OX·OY 기준이라 월드 자리는 그대로
  const W = L + padL + padR + EDGE * 2;
  const H = g.rig + D + S + PAD * 2 + 2 + EDGE * 2;
  const OX = padL + EDGE;
  const OY = g.rig + PAD + EDGE;
  const CY = OY + (D - 1) / 2;
  const cyI = Math.round(CY);
  const X = (lx: number) => OX + lx;
  const tOf = (x: number) => (x - OX) / (L - 1);
  const taper = (t: number) => (t <= g.bowStart ? 1 : 1 - (1 - (g.bowTip ?? 0)) * ((t - g.bowStart) / (1 - g.bowStart)) ** g.bowExp);
  const sternCut = (lx: number) => {
    const r = g.sternR ?? 0;
    if (r > 0 && lx < r) return r - Math.sqrt(Math.max(0, r * r - (r - lx) ** 2));
    return lx < 2 ? (2 - lx) * 0.7 : 0;
  };
  const cat = g.cat;
  const half = (x: number) => {
    const lx = x - OX;
    if (lx < 0 || lx > L - 1) return -1;
    const tp = taper(lx / (L - 1));
    if (cat) return D / 2 - cat.hb / 2 + (cat.hb / 2) * tp - sternCut(lx);
    return (D / 2) * tp - sternCut(lx);
  };
  const s0 = g.sheerStart ?? 0.62;
  const lift = (x: number) => {
    const t = tOf(x);
    return t > s0 ? Math.round(g.sheer * ((t - s0) / (1 - s0)) ** 2) : t < 0.04 ? 1 : 0;
  };
  const dTop = (x: number) => Math.round(CY - half(x)) - lift(x);
  const dBot = (x: number) => Math.round(CY + half(x) - 0.01) - lift(x);
  const hbh = (x: number) => (cat ? (cat.hb / 2) * taper(tOf(x)) : 0);
  const nIn = (x: number) => (cat ? Math.round(CY - D / 2 + cat.hb / 2 + hbh(x)) - lift(x) : 0);
  const sIn = (x: number) => (cat ? Math.round(CY + D / 2 - cat.hb / 2 - hbh(x) - 0.01) - lift(x) : 0);
  /** 0 없음 · 1 갑판 · 2 그물 */
  const deckKind = (x: number, y: number): 0 | 1 | 2 => {
    if (half(x) < 0.5 || y < dTop(x) || y > dBot(x)) return 0;
    if (!cat) return 1;
    const lx = x - OX;
    if (y <= nIn(x) || y >= sIn(x) || lx < cat.bridgeEnd) return 1;
    return lx <= cat.netEnd ? 2 : 0;
  };
  const rake = g.rake;
  const rakeExp = g.rakeExp ?? 0.75;
  const sternRake = g.sternRake ?? 0;
  const kBow = (x: number) => Math.min(1, Math.max(0, (L - 1 - (x - OX)) / rake)) ** rakeExp;
  const waterAt = (x: number) => {
    const lx = x - OX;
    const ks = sternRake > 0 ? Math.min(1, (lx + 1) / sternRake) ** 0.7 : 1;
    return Math.round(CY + half(x) + S * Math.min(kBow(x), ks));
  };
  // 12/12 서쪽 옆모습 (opts.west): 갑판 y를 배 가운데 줄(갑판 휨 포함) 기준으로 뒤집는다 — 2·CY는 정수라 칸이 딱 맞는다 (dTop ↔ dBot, nIn ↔ sIn)
  const west = opts.west === true;
  /** 동쪽 갑판 y → 이 그림 갑판 y */
  const R = (x: number, y: number) => (west ? 2 * CY - 2 * lift(x) - y : y);
  /** 갑판 y·높이 → 이 그림 화면 y */
  const P = (x: number, deckY: number, h: number) => R(x, deckY) - h;
  /** 동쪽 발자국 [북, 남] → 이 그림 [북, 남] */
  const sp = (x: number, n: number, so: number): [number, number] => (west ? [R(x, so), R(x, n)] : [n, so]);
  /** 동쪽 발자국 함수 → 이 그림 (구조물·층) */
  const ws = <T extends { yN: (x: number) => number; yS: (x: number) => number }>(d: T): T => (west ? { ...d, yN: (x: number) => R(x, d.yS(x)), yS: (x: number) => R(x, d.yN(x)) } : d);

  const water = new Grid(W, H);
  const hull = new Grid(W, H);
  const rig = new Grid(W, H);
  const front = new Grid(W, H);
  const lit = new Grid(W, H);
  const cue = new Grid(W, H);
  const lights: YachtLight[] = [];
  const bulbs: [number, number, Color][] = [];
  const topMask = new Uint8Array(W * H);
  // 12/12 서쪽 그림 가림 깊이: 높은 구조물(struct — 높이 LOW_H 넘고 걸어서 지나가지 않는 것)이 칠한 칸 = 그 칸 갑판 y (지붕은 그 자리 y, 벽은 남쪽 면 y).
  // 그 위에 덧칠한 장식(창·그늘)은 깊이를 물려받고, 빈 칸에 새로 칠한 것은 −1 (사람 아래 선체 층)
  // 12/13 어업지도단속선은 동쪽 그림도 가림 조각을 만든다 (조타실이 남쪽 뱃전에 붙고 걷는 통로가 북쪽 — 동쪽으로 항해할 때 조타실 뒤 통로에 선 사람이 지붕 위에 그려지지 않게)
  const occlOn = west || design === "patrol";
  const dep = occlOn ? new Int16Array(W * H).fill(-1) : null;
  let depCtx = -1;
  /** rig 층 깊이 (낚시 깃발·고물 깃대처럼 갑판 자리가 분명한 것만 — 나머지는 −1: 예전처럼 사람 뒤) */
  const depR = occlOn ? new Int16Array(W * H).fill(-1) : null;
  let depCtxR = -1;
  if (dep && depR) {
    const set0 = hull.set.bind(hull);
    hull.set = (x: number, y: number, c: Color, a = 255) => {
      set0(x, y, c, a);
      x |= 0;
      y |= 0;
      if (depCtx >= 0 && x >= 0 && y >= 0 && x < W && y < H) dep[y * W + x] = depCtx;
    };
    const setR = rig.set.bind(rig);
    rig.set = (x: number, y: number, c: Color, a = 255) => {
      setR(x, y, c, a);
      x |= 0;
      y |= 0;
      if (depCtxR >= 0 && x >= 0 && y >= 0 && x < W && y < H) depR[y * W + x] = depCtxR;
    };
  }
  const marks: { id: string; x: number; y: number; z: number }[] = [];
  let structN = 0;
  /** 가림 깊이 정하기 (서쪽 그림만 — 다음 칠부터 · −1 = 끔) */
  const setDep = (d: number) => {
    depCtx = occlOn ? Math.round(d) : -1;
  };
  const setDepR = (d: number) => {
    depCtxR = occlOn ? Math.round(d) : -1;
  };
  /** 갑판 위 막힌 곳 (구조물 · 붙박이) — 자리·격자 계산용 */
  const occ = new Uint8Array(W * H);
  /** 눈 쌓일 윗면 — 칠한 색을 기억해 두고, 나중에 다른 붙이가 덮으면(색이 바뀌면) 눈을 안 얹는다 */
  const topColor = new Uint32Array(W * H);
  const markTop = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < W && y < H) {
      topMask[y * W + x] = 1;
      topColor[y * W + x] = hull.px[y * W + x];
    }
  };
  /**
   * 12/11 걷기 막힘 (occ와 따로 — 가구 격자·낚시 자리는 occ 그대로): 0 지나감 · 1 낮은 붙이(쿠션·벤치·조종석 바닥 — 걷기는 지나감) · 2 북쪽까지 (높은 선실·유리 — 뒤에 서면 가려져서).
   * 운영자 「키는 통과할 수 있게」: 키(선장 의자·조타대·레버·런어바웃 조종석)는 walkPass 동안 그려서 0.
   * 운영자 「낚시 자리에서 일어나 왼쪽으로 못 가고 낀다」(폰툰 보트 뱃머리 — 낮은 소파 등받이가 막았다): 낮은 붙이도 걷기는 막지 않는다
   */
  const walkBlock = new Uint8Array(W * H);
  let walkPass = false;
  const occupy = (x0: number, x1: number, y0: number, y1: number, kind: 1 | 2 = 2) => {
    const wk = walkPass ? 0 : kind;
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
        occ[y * W + x] = 1;
        if (wk > walkBlock[y * W + x]) walkBlock[y * W + x] = wk;
      }
  };
  /** 키 둘레처럼 걸어서 지나가는 붙이를 그린다 (occ는 그대로 — 가구·낚시 자리는 비켜 둔다) */
  const passable = <T,>(draw: () => T): T => {
    const was = walkPass;
    walkPass = true;
    try {
      return draw();
    } finally {
      walkPass = was;
    }
  };
  /** 낮은 붙이 높이 (이 이하면 그 칸만 막는다 — 쿠션·등받이) */
  const LOW_H = 5;
  /** 윗층 바닥 위 붙이 (평면 좌표 · 층 높이별) */
  const occTop = new Map<number, Uint8Array>();
  const occupyTop = (lf: number, x0: number, x1: number, y0: number, y1: number) => {
    const key = Math.round(lf);
    let m = occTop.get(key);
    if (!m) occTop.set(key, (m = new Uint8Array(W * H)));
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) m[y * W + x] = 1;
  };

  // ── 옆구리 ──
  const side = (paint: (x: number, y: number, r: number, fb: number, t: number, sideH: number) => Color) => {
    for (let x = OX; x < OX + L; x++) {
      if (half(x) < 0.5) continue;
      const y0 = dBot(x) + 1;
      const y1 = waterAt(x);
      const t = tOf(x);
      for (let y = y0; y <= y1; y++) hull.set(x, y, paint(x, y, y - y0, y1 - y, t, y1 - y0));
    }
    if (cat)
      for (let x = X(cat.bridgeEnd); x < OX + L; x++) {
        const y0 = nIn(x) + 1;
        const y1 = Math.min(nIn(x) + Math.round(S * kBow(x)), sIn(x) - 1);
        const mid = y0 + Math.round((y1 - y0) * 0.5 + Math.sin((x - OX) / 7) * 1.3);
        for (let y = y0; y <= y1; y++)
          hull.set(x, y, y === y0 ? mix(HC[1], 0x2a3a4a, 0.25) : y === y1 ? mix(HC[3], 0x0a1a2a, 0.5) : y === mid || y === mid + 1 ? mix(AC[1], 0x1a2836, 0.35) : mix(HC[1], 0x2a3a4a, 0.4));
      }
  };
  // ── 갑판 ──
  const deck = (paint: (x: number, y: number, edge: boolean, top: number, bot: number) => Color) => {
    for (let x = OX; x < OX + L; x++) {
      if (half(x) < 0.5) continue;
      const top = dTop(x);
      const bot = dBot(x);
      for (let y = top; y <= bot; y++) {
        const k = deckKind(x, y);
        if (k === 0) continue;
        if (k === 2) {
          const a = (x + y) % 4 === 0;
          const b = (x - y + 1000) % 4 === 0;
          if (a || b) hull.set(x, y, a && b ? NET[1] : NET[0], a && b ? 240 : 150);
          continue;
        }
        const edge = y === top || y === bot || x === OX || deckKind(x + 1, y) !== 1 || deckKind(x - 1, y) !== 1 || deckKind(x, y - 1) !== 1 || deckKind(x, y + 1) !== 1;
        hull.set(x, y, paint(x, y, edge, top, bot));
      }
    }
    if (cat) {
      // 앞 빔 (그물 앞 끝 — 두 선체를 잇는 쇠 빔)
      for (const x of [X(cat.netEnd), X(cat.netEnd) + 1])
        for (let y = nIn(x) + 1; y < sIn(x); y++) hull.set(x, y, x === X(cat.netEnd) ? MET[1] : MET[2]);
    }
  };
  let deckPx = hull.px.slice();
  const snap = () => {
    deckPx = hull.px.slice();
  };
  const bareDeck = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && hull.px[y * W + x] === deckPx[y * W + x] && (deckPx[y * W + x] & 255) > 0 && deckKind(x, y) === 1;

  // ── 도구 ──
  const struct = (s: Struct, roofC: (x: number, yd: number, n: number, so: number) => Color | null, wallC: (x: number, k: number, hh: number) => Color | null, snowTop = true, occ_ = true) => {
    structN++;
    for (let x = s.x0; x <= s.x1; x++) {
      const n = s.yN(x);
      const so = s.yS(x);
      const hh = s.h(x);
      const b = s.base ? s.base(x) : 0;
      if (so < n || hh <= 0) continue;
      if (occ_ && b === 0) occupy(x, x, n, so, hh <= LOW_H ? 1 : 2);
      if (occ_ && b > 0) occupyTop(b, x, x, n, so);
      const tall = dep !== null && hh > LOW_H && !walkPass;
      for (let yd = n; yd <= so; yd++) {
        const c = roofC(x, yd, n, so);
        if (c === null) continue;
        if (tall) depCtx = yd;
        hull.set(x, yd - hh - b, c);
        if (snowTop) markTop(x, yd - hh - b);
      }
      if (tall) depCtx = so;
      if (x === Math.round((s.x0 + s.x1) / 2) && hh > LOW_H && !walkPass && s.x1 - s.x0 >= 8) marks.push({ id: `s${structN}`, x, y: (n + so) / 2, z: hh + b });
      for (let k = 0; k < hh; k++) {
        const c = wallC(x, k, hh);
        if (c !== null) hull.set(x, so - hh + 1 + k - b, c);
      }
      depCtx = -1;
    }
  };
  const flat = (v: number) => () => v;
  const cushionBlock = (x0: number, x1: number, n: number, so: number, h: number, base = 0, tuft = 4, c: readonly Color[] = st.cush) =>
    struct(
      ws({ x0, x1, yN: flat(n), yS: flat(so), h: flat(h), base: flat(base) }),
      (x, yd, nn, ss) => (yd === nn ? c[1] : yd === ss ? c[0] : (x - x0) % tuft === tuft - 1 || (yd - nn) % 4 === 3 ? mix(c[1], c[2], 0.4) : c[1]),
      (x, k, hh) => (k === hh - 1 ? c[2] : mix(c[1], c[2], 0.25)),
    );
  const cleat = (x: number, y0: number) => {
    const y = R(x, y0);
    hull.hline(x, x + 2, y, MET[2]);
    hull.set(x + 1, y, MET[0]);
  };
  const hatch = (x: number, y0: number, w: number, h: number, frame: readonly Color[] = [st.wall[0], st.wall[1], st.wall[2]]) => {
    const y = sp(x, y0, y0 + h - 1)[0];
    hull.rect(x, y, w, h, frame[1]);
    hull.hline(x, x + w - 1, y, frame[0]);
    hull.rect(x + 1, y + 1, w - 2, h - 2, GLASS[1]);
    hull.hline(x + 1, x + Math.max(1, Math.floor((w - 2) / 2)), y + 1, GLASS[2]);
    hull.vline(x + w - 1, y + 1, y + h - 1, frame[2]);
    hull.hline(x, x + w - 1, y + h - 1, frame[2]);
  };
  /** 키 바퀴 — 갑판 y deckY(선장이 선 줄)에서 높이 ht */
  const wheel = (cx: number, deckY: number, ht: number, rim: readonly Color[] = MET) => {
    const cy = P(cx, deckY, ht);
    const rx = 3;
    const ry = 4;
    const ring = (rxx: number, ryy: number, f: (ang: number, x: number, y: number) => void) => {
      for (let a = 0; a < 64; a++) {
        const ang = (a / 64) * Math.PI * 2;
        f(ang, Math.round(cx + Math.cos(ang) * rxx), Math.round(cy + Math.sin(ang) * ryy));
      }
    };
    ring(rx + 1, ry + 1, (ang, x, y) => hull.set(x, y, mix(MET[3], 0x1a1c22, 0.35)));
    ring(rx, ry, (ang, x, y) => {
      hull.set(x, y, Math.sin(ang) < -0.3 ? rim[0] : Math.sin(ang) > 0.5 ? rim[2] : rim[1]);
      cue.set(x, y, 0xfff6c8, 235);
    });
    hull.vline(cx, cy - ry + 1, cy, MET[1]);
    hull.set(cx - 1, cy + 1, MET[2]);
    hull.set(cx - 2, cy + 2, MET[2]);
    hull.set(cx + 1, cy + 1, MET[2]);
    hull.set(cx + 2, cy + 2, MET[2]);
    hull.set(cx, cy, st.captain[0]);
    hull.set(cx, cy - ry - 1, rim[0]);
    hull.set(cx, cy - ry - 2, mix(MET[3], 0x1a1c22, 0.35));
    hull.set(cx - rx - 1, cy, rim[1]);
    hull.set(cx + rx + 1, cy, rim[1]);
    cue.set(cx, cy - ry - 1, 0xffffff);
    cue.set(cx - rx - 1, cy, 0xfff6c8, 200);
    cue.set(cx + rx + 1, cy, 0xfff6c8, 200);
  };
  const captainChair = (x0: number, yd: number, base: number) => passable(() => {
    struct(
      ws({ x0, x1: x0 + 4, yN: flat(yd - 3), yS: flat(yd), h: flat(3), base: flat(base) }),
      (x, y, n, so) => (y === so ? st.captain[0] : y === n ? st.captain[2] : st.captain[1]),
      (x, k) => (k === 0 ? st.captain[1] : k === 1 ? st.captain[2] : MET[2]),
    );
    struct(
      ws({ x0, x1: x0 + 1, yN: flat(yd - 3), yS: flat(yd - 1), h: flat(9), base: flat(base) }),
      (x, y, n) => (y === n ? st.captain[2] : st.captain[0]),
      (x, k) => (x === x0 ? (k < 2 ? st.captain[0] : st.captain[1]) : k < 2 ? st.captain[1] : st.captain[2]),
    );
    hull.vline(x0 + 2, P(x0 + 2, yd - 3, base + 9), P(x0 + 2, yd - 3, base + 4), mix(st.captain[1], st.captain[0], 0.5));
    marks.push({ id: "helm", x: x0 + 0.5, y: R(x0, yd - 2), z: base + 9 });
  });
  const console_ = (x0: number, x1: number, so: number, h: number, base: number, body: readonly Color[] = st.wall) => passable(() => {
    const n = so - 3;
    struct(
      ws({ x0, x1, yN: flat(n), yS: flat(so), h: flat(h), base: flat(base) }),
      (x, yd, nn, ss) => (yd === ss ? DASH[0] : yd === nn ? DASH[2] : DASH[1]),
      (x, k, hh) => (k === 0 ? body[0] : k === hh - 1 ? body[3] : x === x1 ? body[2] : k === 2 ? AC[1] : body[1]),
      false,
    );
    // 계기판 화면 (남쪽 둘째·셋째 줄 — 돌린 배에선 그 줄을 뒤집은 자리)
    const sy = P(x0, so - 1, h + base);
    const sy2 = P(x0, so - 2, h + base);
    for (let x = x0 + 1; x <= x1 - 1; x++) {
      const scr = x - x0 <= 2 ? SCREEN[0] : x - x0 >= 4 ? SCREEN[1] : -1;
      if (scr < 0) continue;
      hull.set(x, sy, mix(scr, DASH[1], 0.35));
      hull.set(x, sy2, mix(scr, DASH[1], 0.55));
      lit.set(x, sy, scr);
      lit.set(x, sy2, mix(scr, 0x000000, 0.2));
    }
    const sy0 = P(x0, so, h + base);
    hull.set(x1 - 1, sy0, SCREEN[3]);
    lit.set(x1 - 1, sy0, SCREEN[3]);
    lights.push({ x: Math.round((x0 + x1) / 2), y: sy, c: SCREEN[0], r: 6 });
  });
  /** 레이더 마스트 (뒤로 기운 기둥 · 레이더 막대 · 돔) — rig 층 */
  const radar = (mx: number, baseY: number, hgt: number, body: readonly Color[] = st.wall, band: Color = AC[1]) => {
    for (let j = 0; j <= hgt; j++) {
      const off = -Math.round(j * 0.35);
      const w = j < hgt * 0.5 ? 3 : 2;
      for (let i = 0; i < w; i++) rig.set(mx + off + i, baseY - j, i === 0 ? body[0] : i === w - 1 ? body[2] : body[1]);
    }
    const tx = mx - Math.round(hgt * 0.35);
    const ty = baseY - hgt;
    rig.hline(tx - 5, tx + 5, ty - 1, body[0]);
    rig.hline(tx - 5, tx + 5, ty, body[2]);
    rig.rect(tx - 1, ty - 4, 3, 2, body[0]);
    rig.hline(tx - 1, tx + 1, ty - 4, 0xffffff);
    rig.set(tx, ty - 2, body[2]);
    rig.set(mx - Math.round(hgt * 0.2), baseY - Math.round(hgt * 0.55), band);
    rig.set(mx - Math.round(hgt * 0.2) + 1, baseY - Math.round(hgt * 0.55), band);
    return { x: tx, y: ty - 4 };
  };
  /** 작은 고무보트 (텐더) — 위에서 비스듬히. deckY = 북쪽 끝 갑판 y (동쪽 그림 기준 · 7줄) · lf = 놓인 높이 */
  const tender = (tx: number, deckY: number, lf: number, w = 12, tube: readonly Color[] = [0x9aa2ae, 0x6e7682], stripe: Color = ORANGE[1]) => {
    const ty = sp(tx, deckY, deckY + 6)[0] - lf;
    const tip = w - 4;
    for (let x = 0; x < w; x++)
      for (let y = 0; y < 7; y++) {
        const nose = x > tip ? x - tip : 0;
        if (y < nose / 1.4 || y > 6 - nose / 1.4) continue;
        const edge = y === 0 || y === 6 || x === 0 || (x > tip && (y <= nose / 1.4 + 1 || y >= 5 - nose / 1.4));
        hull.set(tx + x, ty + y, edge ? (y < 3 ? tube[0] : tube[1]) : 0xe8eaee);
        markTop(tx + x, ty + y);
      }
    hull.hline(tx + 1, tx + tip, ty, mix(tube[0], 0xffffff, 0.4));
    hull.rect(tx + 4, ty + 2, 2, 3, 0xf6f6f6);
    hull.set(tx + 4, ty + 1, GLASS[2]);
    hull.rect(tx - 2, ty + 1, 2, 5, 0x2a2c32);
    hull.set(tx - 2, ty + 1, 0x5a5e68);
    hull.hline(tx + 1, tx + tip, ty + 6, stripe);
  };

  return {
    tier, design, g, st, HC, AC, MET, L, D, S, W, H, OX, OY, CY, cyI, X, tOf, half, lift, dTop, dBot, nIn, sIn, deckKind, waterAt, kBow, cat,
    water, hull, rig, front, lit, cue, lights, bulbs, topMask, topColor, occ, walkBlock, passable, occTop, markTop, occupy, occupyTop, snowy, xmas,
    west, R, P, sp, ws, dep, depR, setDep, setDepR, marks,
    side, deck, snap, bareDeck, struct, flat, cushionBlock, cleat, hatch, wheel, captainChair, console_, radar, tender,
  };
}
type Kit = ReturnType<typeof makeKit>;

/** 가구 칸이 낚시 자리 바로 곁인지 (칸 가운데 cx·cy — 낚시 매트·앉은 사람 자리) */
function seatNearCell(cx: number, cy: number, s: YachtSeat): boolean {
  if (s.facing === "right") return Math.abs(cx - s.x) < 12 && Math.abs(cy - s.y) < 10;
  if (s.facing === "down") return cx > s.x - 11 && cx < s.x + 9 && cy > s.y - 11 && cy <= s.y + 2;
  return cx > s.x - 11 && cx < s.x + 9 && cy >= s.y - 2 && cy < s.y + 10;
}
/** 칸(왼쪽 위 cx·cy, 한 변 g)에서 점까지 가장 가까운 거리 */
const cellDist = (cx: number, cy: number, g: number, p: { x: number; y: number }) => Math.hypot(Math.max(cx - p.x, 0, p.x - (cx + g)), Math.max(cy - p.y, 0, p.y - (cy + g)));
/** 가구 E 자리(발 줄 ±3)가 칸 밖으로 나갈 수 있는 만큼 */
const FURN_SPOT_SLACK = 3;
/**
 * 12/10 갑판 가구 상한 (분양 창·값표 「갑판 가구 n개」) — 트랩 앞·키 둘레를 막기 전 그대로 둔다 (깃대 앞을 막을 때와 같은 약속).
 * 놓을 수 있는 칸이 이보다 적으면 칸 수까지만
 */
const YACHT_DECK_CAP: Record<string, readonly [number, number, number]> = { modern: [5, 11, 12], runabout: [2, 6, 7], catamaran: [6, 16, 28], trawler: [4, 10, 15], party: [8, 13, 20], patrol: [2, 2, 2], skiff: [0, 0, 0], lograft: [0, 0, 0], sloop: [0, 0, 0] };

/** 낚시 자리끼리 가장 가까이 (사람 그림 폭 16 + 여유 — 키·트랩을 비키느라 모자라면 여기까지 붙인다) */
const SEAT_GAP_MIN = 16;
/**
 * 낚시 자리 자동 배치: 뱃머리 하나 + 양 뱃전에서 서로 가장 먼 자리부터 (자리끼리 ≥ 24.5px).
 * 12/10 운영자 「내리기 자리에 낚시하는 곳이 있으면 버튼이 겹치잖아」 → 키·트랩(오르는 곳)의 E 반지름과 안 겹치게 (낚시 16 + 키 14(2층 +6) · 트랩 12 — protocol yachtDeck)
 */
function pickSeats(k: Kit, want: number, helm: { x: number; y: number; lift: number }, bowLx: number | null, furn: readonly { x: number; y: number }[] = []): YachtSeat[] {
  const { X, L, dTop, dBot, cyI, lift, half, bareDeck, deckKind } = k;
  const trap = { x: k.OX + 2, y: cyI };
  const helmR = YACHT_FISH_R + YACHT_HELM_R + (helm.lift ? YACHT_HELM_LIFT_R : 0);
  const clear = (c: { x: number; y: number }) => Math.hypot(c.x - helm.x, c.y - helm.y) >= helmR && Math.hypot(c.x - trap.x, c.y - trap.y) >= YACHT_FISH_R + YACHT_TRAP_R;
  const padOk = (x0: number, x1: number, y0: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!bareDeck(x, y) || deckKind(x, y) !== 1) return false;
    return true;
  };
  const cands: YachtSeat[] = [];
  const bowOf = (ok: (c: { x: number; y: number }) => boolean): YachtSeat | null => {
    if (bowLx !== null) {
      const b: YachtSeat = { x: X(bowLx), y: cyI + 1 - lift(X(bowLx)), facing: "right" };
      return ok(b) ? b : null;
    }
    for (let lx = L - 3; lx > L * 0.7; lx--) {
      const x = X(lx);
      if (half(x) < 3.2) continue;
      const y = cyI + 1 - lift(x);
      if (padOk(x - 2, x + 2, y - 2, y + 1) && ok({ x, y })) return { x, y, facing: "right" };
    }
    return null;
  };
  for (let lx = 5; lx < L - 10; lx++) {
    const x = X(lx);
    if (half(x) < 6) continue;
    const yS = dBot(x) - 1;
    if (padOk(x - 6, x + 6, yS - 2, yS)) cands.push({ x, y: yS, facing: "down" });
    const yN = dTop(x) + 2;
    if (padOk(x - 6, x + 6, yN - 1, yN + 1)) cands.push({ x, y: yN, facing: "up" });
  }
  // 배 둘레 순서 (남쪽 고물→뱃머리, 북쪽 뱃머리→고물) 로 훑으며 d 이상 떨어진 것만 — 개수가 되는 가장 큰 d
  const order = [...cands.filter((c) => c.facing === "down").sort((p, q) => p.x - q.x), ...cands.filter((c) => c.facing === "up").sort((p, q) => q.x - p.x)];
  const sweep = (bow: YachtSeat | null, ring: YachtSeat[], d: number) => {
    const out: YachtSeat[] = bow ? [bow] : [];
    for (const c of ring) if (out.every((s) => Math.hypot(c.x - s.x, c.y - s.y) >= d)) out.push(c);
    return out;
  };
  const trim = (bow: YachtSeat | null, chosen: YachtSeat[]): YachtSeat[] => {
    if (chosen.length <= want) return chosen;
    const head = bow ? [chosen[0]] : [];
    const rest = bow ? chosen.slice(1) : chosen;
    const need = want - head.length;
    const pick: YachtSeat[] = [];
    for (let i = 0; i < need; i++) pick.push(rest[Math.round((i * (rest.length - 1)) / Math.max(1, need - 1))]);
    return [...head, ...pick];
  };
  // 예전 자리 (12/9 — 키와 20px)가 키·트랩과 안 겹치면 그대로 (가구 칸·상한이 안 바뀌게)
  const oldBow = bowOf(() => true);
  const oldRing = order.filter((c) => Math.hypot(c.x - helm.x, c.y - (helm.y - helm.lift)) >= 20);
  let legacy = sweep(oldBow, oldRing, 24.5);
  for (let d = 70; d >= 24.5; d -= 0.5) {
    const r = sweep(oldBow, oldRing, d);
    if (r.length >= want) {
      legacy = r;
      break;
    }
  }
  legacy = trim(oldBow, legacy);
  if (legacy.length >= want && legacy.every(clear)) return legacy;
  // 옮긴다: 키·트랩을 비킨 자리 중 개수가 되는 것 — 가구 칸을 가장 적게 막는 것 (같으면 더 넓게 띄운 것)
  const bow = bowOf(clear);
  const ring = order.filter(clear);
  let best: YachtSeat[] | null = null;
  let bestCost = Infinity;
  const north = ring.filter((c) => c.facing === "up");
  const south = ring.filter((c) => c.facing !== "up");
  const firstN = (r: YachtSeat[]) => r.slice(0, want);
  for (let d = 70; d >= SEAT_GAP_MIN; d -= 0.5) {
    // 고르게 띄운 것 · 남쪽 뱃전부터 채운 것 · 북쪽부터 채운 것
    for (const r of [trim(bow, sweep(bow, ring, d)), firstN(sweep(bow, ring, d)), firstN(sweep(bow, [...north, ...south], d))]) {
      if (r.length < want) continue;
      const cost = furn.filter((c) => r.some((q) => seatNearCell(c.x, c.y, q))).length;
      if (cost < bestCost) {
        best = r;
        bestCost = cost;
      }
    }
  }
  return best ?? trim(bow, sweep(bow, ring, SEAT_GAP_MIN));
}

/** 테두리처럼 새로 칠한 칸(pre 투명 → 지금 칠함)은 4방향 이웃 가림 깊이 중 가장 앞(큰) 값을 물려받는다 */
function inheritDep(dp: Int16Array, pre: Uint32Array, g: Grid, W: number, H: number): void {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (pre[i] || !(g.px[i] & 255) || dp[i] >= 0) continue;
      let best = -1;
      if (x > 0) best = Math.max(best, dp[i - 1]);
      if (x < W - 1) best = Math.max(best, dp[i + 1]);
      if (y > 0) best = Math.max(best, dp[i - W]);
      if (y < H - 1) best = Math.max(best, dp[i + W]);
      if (best >= 0) dp[i] = best;
    }
}

/** 가림 띠 두께 (갑판 y px) */
export const YACHT_OCCL_BAND = 2;
/**
 * 12/12 서쪽 그림 가림 조각: 깊이가 있는 선체·rig 칸을 띠(YACHT_OCCL_BAND)마다 모아 세로로 쌓은 판 한 장 (+ 같은 자리 밤 불빛 판).
 * 선체 층에서 빼지 않고 사본으로 둔다 — 조각 경계가 정수 아닌 줌에서 1px 비어도 아래 선체 층이 같은 색으로 메운다
 */
function occlStrips(W: number, H: number, hull: Grid, rig: Grid, lit: Grid, dep: Int16Array, depR: Int16Array): NonNullable<YachtArt["occl"]> {
  const B = YACHT_OCCL_BAND;
  const box = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
  const bandOf = (i: number): number => {
    const d = Math.max(dep[i], (rig.px[i] & 255) > 0 ? depR[i] : -1);
    return d >= 0 && ((hull.px[i] & 255) > 0 || (rig.px[i] & 255) > 0) ? Math.floor(d / B) : -1;
  };
  const bands = new Int16Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const b = bandOf(i);
      bands[i] = b;
      if (b < 0) continue;
      const q = box.get(b);
      if (!q) box.set(b, { x0: x, y0: y, x1: x, y1: y });
      else {
        if (x < q.x0) q.x0 = x;
        if (x > q.x1) q.x1 = x;
        if (y < q.y0) q.y0 = y;
        if (y > q.y1) q.y1 = y;
      }
    }
  const keys = [...box.keys()].sort((a, b) => a - b);
  let sy = 0;
  let gw = 1;
  const strips: NonNullable<YachtArt["occl"]>["strips"] = [];
  for (const b of keys) {
    const q = box.get(b)!;
    const w = q.x1 - q.x0 + 1;
    const h = q.y1 - q.y0 + 1;
    strips.push({ d: b * B + B - 1, x: q.x0, y: q.y0, w, h, sy });
    sy += h + 1;
    gw = Math.max(gw, w);
  }
  const g = new Grid(gw, Math.max(1, sy) * 2);
  const half = Math.max(1, sy);
  strips.forEach((s, k) => {
    const b = keys[k];
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const i = (s.y + y) * W + (s.x + x);
        if (bands[i] !== b) continue;
        // 선체 위에 rig (장면 순서 그대로) — 다만 깊이를 아는 rig가 이 띠 구조물보다 뒤면 구조물 색
        const r = rig.px[i];
        const hv = hull.px[i];
        const rigBehind = depR[i] >= 0 && dep[i] >= 0 && Math.floor(depR[i] / B) < Math.floor(dep[i] / B);
        g.px[(s.sy + y) * gw + x] = (r & 255) >= 200 && !rigBehind ? r : (hv & 255) ? hv : r;
        // 밤 불빛 (아래 반쪽 판)
        const lv = lit.px[i];
        if (lv & 255) g.px[(half + s.sy + y) * gw + x] = lv;
      }
  });
  return { g, strips, litY: half };
}

function finishKit(k: Kit, f: Fin, helm: { x: number; y: number; lift: number }, opts: YachtOpts, bowLx: number | null = null): YachtArt {
  const { hull, rig, front, lit, water, cue, lights, bulbs, MET, X, OX, L, S, W, H, cyI, CY, D, dTop, dBot, lift, half, waterAt, snowy, xmas, HC, AC, st, topMask, cat, nIn, kBow, bareDeck, deckKind, R } = k;
  const want = YACHT_TIERS[k.tier].seats;
  const dn = f.dinghy === true;
  // 12/12 서쪽 그림: 자리(낚시·키·칸·걷는 칸)는 동쪽 그림 것을 그대로 돌린다 (서버 자리표가 하나 — 같은 갑판 자리가 반대편에서 보이는 곳)
  const E = k.west ? yachtArt(k.tier, { ...opts, design: k.design, west: false }) : null;
  /** 이 그림에서 그릴 키 자리 (서쪽이면 돌린 자리) */
  const helmD = { x: helm.x, y: R(helm.x, helm.y), lift: helm.lift };
  /** 앞 층(사람 앞)에 있는 전구 점 — 밤에 점만 찍고 번짐은 사람 아래 층에서만 */
  const frontBulbs: [number, number, Color][] = [];
  // 12/10 트랩(오르는 곳 안쪽 — protocol yachtTrapArtPoint) E 반지름 둘레 칸은 가구를 못 놓는다 (가구 E 자리와 안 겹치게 — 깃대 앞 막기와 같은 방식)
  const trapAt = { x: OX + 2, y: cyI };
  const trapReach = YACHT_TRAP_R + YACHT_FURN_R + FURN_SPOT_SLACK - 2;
  /** 낚시 자리와 상관없이 막히는 까닭 (아래 갑판 칸 — 없으면 null) */
  const gridG = YACHT_GRID;
  const gridY0 = cyI - gridG / 2 - gridG * Math.ceil(D / 2 / gridG + 1);
  const flagBox0 = { x0: f.flag.x - 4, x1: f.flag.x + 19, y0: f.flag.y0 - 21, y1: f.flag.y1 + 6 };
  const baseWhy = (cx: number, cy: number): YachtCell["why"] => {
    const mx = cx + gridG / 2;
    const my = cy + gridG / 2;
    if (Math.abs(mx - helm.x) < 12 && helm.lift === 0 && Math.abs(my - helm.y) < 10) return "helm";
    if (cy + gridG > dBot(mx) - 6) return "walk";
    if (cx < X(6) && Math.abs(my - cyI) < 10) return "board";
    if (cx < flagBox0.x1 && cx + gridG > flagBox0.x0 && cy < flagBox0.y1 && cy + gridG > flagBox0.y0) return "flag";
    if (cellDist(cx, cy, gridG, trapAt) < trapReach) return "trap";
    return null;
  };
  /** 가구를 놓을 수 있는 아래 갑판 칸 가운데 (낚시 자리를 옮길 때 덜 막는 쪽을 고른다) */
  const furnBase: { x: number; y: number }[] = [];
  if (!E && !dn)
    for (let cy = gridY0; cy < k.OY + D + 4; cy += gridG)
      for (let cx = OX; cx + gridG <= OX + L; cx += gridG) {
        let ok = true;
        for (let y = cy; y < cy + gridG && ok; y++) for (let x = cx; x < cx + gridG && ok; x++) if (deckKind(x, y) !== 1 || k.occ[y * W + x] || y < dTop(x) + 2 || y > dBot(x) - 2) ok = false;
        if (ok && baseWhy(cx, cy) === null) furnBase.push({ x: cx + gridG / 2, y: cy + gridG / 2 });
      }
  /** 동쪽 그림 낚시 자리 (그림 놓기는 이것으로 — 서쪽은 돌린 자리에) */
  const seatsE = E ? E.seats : f.seats ?? pickSeats(k, want, helm, bowLx, furnBase);
  /** 이 그림 낚시 자리 (서쪽: 돌린 자리 · 위 ↔ 아래) */
  const seats: YachtSeat[] = E ? seatsE.map((s) => ({ x: s.x, y: R(s.x, s.y), facing: s.facing === "down" ? "up" : s.facing === "up" ? "down" : s.facing })) : seatsE;

  // ── 낚시 자리 그림 (매트 · 의자 · 미끼 통) — 갑판 바닥 위에만 ──
  const put = (x: number, y: number, c: Color) => {
    if (bareDeck(x, y) || deckKind(x, y) === 2) hull.set(x, y, c);
  };
  for (const s of dn ? [] : seatsE) {
    const { x: sx, y: sy, facing } = s;
    // 매트 (크고 밝은 하늘색 + 진한 남색 테 + 가운데 흰 물고기) — 흰·나무·쇠 갑판 어디서나 눈에 띄게. 서쪽은 같은 매트를 돌린 자리에
    const w = facing === "right" ? 4 : 7;
    const [y0, y1] = k.sp(sx, facing === "down" ? sy - 4 : facing === "up" ? sy - 2 : sy - 3, facing === "down" ? sy : facing === "up" ? sy + 2 : sy + 2);
    for (let x = sx - w; x <= sx + w; x++)
      for (let y = y0; y <= y1; y++) {
        const ex = x === sx - w || x === sx + w;
        const ey = y === y0 || y === y1;
        if (ex && ey) continue;
        put(x, y, ex || ey ? FISH_RIM : y === y0 + 1 ? FISH_PAD[0] : (x - sx + 99) % 4 === 0 ? FISH_PAD[3] : FISH_PAD[1]);
      }
    // 물고기 (몸 3×2 + 꼬리 + 눈)
    const fy = Math.round((y0 + y1) / 2) - (facing === "down" ? 0 : 0);
    const fx = facing === "right" ? sx : sx;
    hull.hline(fx - 1, fx + 1, fy, FISH_PAD[2]);
    hull.hline(fx - 1, fx + 1, fy + 1, FISH_PAD[2]);
    hull.set(fx + 2, fy, FISH_PAD[2]);
    hull.set(fx + 2, fy + 1, FISH_PAD[2]);
    hull.set(fx - 2, fy - 1, FISH_PAD[2]);
    hull.set(fx - 2, fy + 2, FISH_PAD[2]);
    hull.set(fx + 1, fy, FISH_RIM);
    if (facing === "right") continue;
    // 미끼 통 (매트 옆)
    const bx = sx - w - 3;
    const by = k.sp(bx, (facing === "down" ? sy - 1 : sy) - 2, facing === "down" ? sy - 1 : sy)[1];
    hull.hline(bx, bx + 2, by - 2, 0xffffff);
    hull.hline(bx, bx + 2, by - 1, BAIT[0]);
    hull.hline(bx, bx + 2, by, BAIT[1]);
    hull.set(bx + 1, by - 2, 0x4a7a9a);
  }

  // ── 눈 ──
  if (snowy) {
    const vn = (x: number, y: number, sc: number, salt: number) => {
      const gx = x / sc;
      const gy = y / sc;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = hash(x0, y0, salt);
      const b = hash(x0 + 1, y0, salt);
      const c = hash(x0, y0 + 1, salt);
      const d = hash(x0 + 1, y0 + 1, salt);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    const isSnow = (x: number, y: number) => {
      if (deckKind(x, y) !== 1) return false;
      const n = vn(x, y * 1.6, 7, 41) * 0.75 + vn(x, y, 3, 42) * 0.25;
      const north = (y - dTop(x)) / Math.max(1, dBot(x) - dTop(x));
      return n > 0.46 + north * 0.2 || y <= dTop(x) + 1 + Math.floor(hash(x >> 2, 1, 43) * 2.4);
    };
    for (let x = OX; x < OX + L; x++)
      for (let y = dTop(x); y <= dBot(x); y++) {
        if (!bareDeck(x, y) || !isSnow(x, y)) continue;
        const edgeS = !isSnow(x, y + 1);
        hull.set(x, y, edgeS ? SNOW_S : !isSnow(x, y - 1) ? 0xffffff : SNOW);
        lit.set(x, y, SNOW_NIGHT, edgeS ? 40 : 105);
      }
    for (let x = OX; x < OX + L; x++) if (half(x) >= 1 && hash(x, 2, 44) < 0.75 && deckKind(x, dBot(x)) === 1) hull.set(x, dBot(x), SNOW);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!topMask[y * W + x] || hull.px[y * W + x] !== k.topColor[y * W + x]) continue;
        const n = vn(x, y * 1.4, 6, 46) * 0.8 + vn(x, y, 3, 47) * 0.2;
        if (n < 0.3) continue;
        const below = y + 1 < H && topMask[(y + 1) * W + x];
        hull.set(x, y, !below ? 0xffffff : n < 0.36 ? SNOW_S : SNOW);
        lit.set(x, y, SNOW_NIGHT, n < 0.36 ? 40 : 105);
      }
    const icicle = (x: number, y0: number, maxLen: number, salt: number) => {
      if (hash(x, 9, salt) > 0.22) return;
      const len = 1 + Math.floor(hash(x, 9, salt + 1) * maxLen);
      for (let i = 0; i < len; i++) hull.set(x, y0 + i, i === len - 1 ? ICE[2] : i === 0 ? ICE[0] : ICE[1]);
    };
    for (let x = OX + 3; x < OX + L - 6; x++) if (waterAt(x) - dBot(x) > 5) icicle(x, dBot(x) + 1, 3, 51);
    for (const lp of f.lips ?? []) for (let x = lp.x0 + 1; x < lp.x1 - 1; x++) icicle(x, lp.y(x) + 1, 3, 53);
  }

  // 12/12 서쪽 가림: 테두리(toneOutline)가 새로 칠한 칸은 붙은 구조물 칸의 깊이를 물려받는다 (구조물 앞에서 테두리만 사람 뒤로 빠지지 않게)
  const preA = k.dep ? hull.px.map((v) => v & 255) : null;
  toneOutline(hull);
  if (k.dep && preA) inheritDep(k.dep, preA, hull, W, H);
  const bare = (x: number, y: number) => (hull.get(x, y) & 255) < 200;
  const railFrom = X(f.railFrom ?? 6);
  const upGap = (x: number) => seats.some((s) => s.facing === "up" && Math.abs(x - (s.x - 1)) <= 7);
  const downGap = (x: number) => seats.some((s) => s.facing === "down" && Math.abs(x - (s.x - 1)) <= 7);
  // 북쪽 난간 (사람 뒤 — 테 뒤 가는 줄 · 지붕에 가린 곳은 건너뜀)
  if (!dn && (f.rail === "rail" || f.rail === "low" || f.rail === "panel"))
    for (let x = railFrom; x < OX + L - 4; x++) {
      if (upGap(x)) continue;
      const hgt = f.rail === "low" ? 3 : f.rail === "panel" ? 5 : 4;
      const y = dTop(x) - hgt;
      const post = (x - OX) % 8 === 4 || upGap(x - 1) || upGap(x + 1);
      if (f.rail === "panel") {
        for (let yy = y + 1; yy < dTop(x); yy++) if (bare(x, yy)) blend(hull, x, yy, st.wall[1], 150);
        if (bare(x, y)) hull.set(x, y, st.wall[0]);
        if (post) for (let yy = y; yy < dTop(x); yy++) if (bare(x, yy) || (hull.get(x, yy) & 255) < 255) hull.set(x, yy, MET[2]);
      } else {
        if (post) for (let yy = y + 1; yy < dTop(x); yy++) if (bare(x, yy)) hull.set(x, yy, MET[2]);
        if (bare(x, y)) blend(hull, x, y, MET[1], 220);
      }
    }
  // 꽂힌 낚싯대 (낚시 자리마다 — 높이 솟게: 쇠 통 + 대 + 빨간 끝 + 흰 마디 + 늘어진 줄)
  const rod = (hx: number, hy: number, dx: number) => {
    hull.vline(hx, hy - 1, hy + 1, MET[3]);
    hull.set(hx, hy - 2, MET[1]);
    const tx = hx + dx;
    const ty = hy - 20;
    line(hull, hx, hy - 2, tx, ty, ROD[0], 245);
    hull.set(tx, ty, ROD[1]);
    hull.set(tx, ty + 1, ROD[1]);
    hull.set(hx + Math.round(dx * 0.5), hy - 11, ROD[2]);
    hull.set(hx + Math.round(dx * 0.2), hy - 5, MET[0]);
    hull.set(hx + Math.round(dx * 0.2) + 1, hy - 5, MET[2]);
    for (let i = 1; i <= 4; i++) blend(hull, tx + Math.sign(dx) * i, ty + i * 2, 0xe8f0f8, 150);
  };
  // 낚싯대 (서쪽은 같은 대를 돌린 자리에 — 기울기는 그대로 뱃머리 쪽)
  for (const s of dn ? [] : seatsE) {
    if (s.facing === "down") rod(s.x + 8, R(s.x + 8, dBot(s.x + 8) - 1), 5);
    else if (s.facing === "up") rod(s.x + 8, R(s.x + 8, dTop(s.x + 8) + 1), -5);
    else rod(s.x + 4, R(s.x + 4, s.y - 1), 6);
  }
  // 2층 난간 (지붕 가장자리 — 키 앞은 비움). 서쪽은 지붕 발자국을 돌려서 (보이는 북·남 테에)
  for (const rr0 of f.roofRails ?? []) {
    const rr = k.west ? { ...rr0, n: (x: number) => R(x, rr0.s(x)), s: (x: number) => R(x, rr0.n(x)) } : rr0;
    for (let x = rr.x0 + 1; x <= rr.x1 - 1; x++) {
      const yn = rr.n(x) - rr.lf(x);
      const ys = rr.s(x) - rr.lf(x);
      k.setDep(rr.n(x));
      if ((x - rr.x0) % 5 === 1) for (let yy = yn - 3; yy < yn; yy++) if (bare(x, yy)) hull.set(x, yy, MET[2]);
      if (bare(x, yn - 3)) blend(hull, x, yn - 3, MET[1], 230);
      k.setDep(rr.s(x));
      if (Math.abs(x - (helmD.x + 1)) <= 5 && Math.abs(rr.lf(x) - helmD.lift) < 2 && Math.abs(rr.s(x) - helmD.y) <= 4) {
        k.setDep(-1);
        continue;
      }
      if ((x - rr.x0) % 5 === 1) hull.vline(x, ys - 3, ys - 1, MET[2]);
      blend(hull, x, ys - 3, MET[1], 230);
      if (snowy && hash(x, 6, 95) < 0.6) hull.set(x, ys - 4, SNOW);
      k.setDep(-1);
    }
  }

  // ── 물 ──
  for (let x = OX - 2; x < OX + L + 2; x++) {
    const xx = Math.max(OX, Math.min(OX + L - 1, x));
    if (half(xx) < 0.3) continue;
    const wy = waterAt(xx);
    blend(water, x, wy + 1, 0x0a2a48, 110);
    blend(water, x, wy + 2, 0x0a2a48, 60);
    blend(water, x, wy + 3, 0x0a2a48, 25);
    if (hash(x, 1, 61) < 0.55) blend(water, x, wy + 2, 0xe8fbff, 150);
  }
  if (cat)
    for (let x = X(cat.bridgeEnd); x < OX + L; x++) {
      const wy = Math.min(nIn(x) + Math.round(S * kBow(x)), k.sIn(x) - 1);
      blend(water, x, wy + 1, 0x0a2a48, 90);
      if (hash(x, 3, 62) < 0.5) blend(water, x, wy + 2, 0xe8fbff, 110);
    }
  for (let i = 0; i < 4; i++) {
    blend(water, OX + L + i, CY + 2 + i, 0xe8fbff, 140 - i * 25);
    blend(water, OX - 2 - i, CY + S - 1 + (i >> 1), 0xe8fbff, 120 - i * 20);
  }
  for (const lx of f.uw) {
    const x = X(lx);
    const wy = waterAt(x) + 3;
    for (let dy = -2; dy <= 5; dy++)
      for (let dx = -10; dx <= 10; dx++) {
        const r = Math.hypot(dx / 10, dy / 5);
        if (r > 1) continue;
        blend(lit, x + dx, wy + dy, UNDERWATER, Math.round((1 - r) ** 1.5 * 150));
      }
    lights.push({ x, y: wy, c: UNDERWATER, r: 12 });
  }

  // ── rig (마스트·깃대) ──
  f.rigDraw?.();
  // 낚시 표지 깃발 (자리마다 난간에 꽂힌 주황 깃발 + 흰 물고기 — 멀리서도 세어지게)
  for (const s of dn ? [] : seatsE) {
    const px = s.facing === "right" ? s.x - 5 : s.x - 9;
    const py = R(px, s.facing === "down" ? dBot(px) - 1 : s.facing === "up" ? dTop(px) : s.y - 1);
    const top = py - 16;
    k.setDepR(py);
    k.marks.push({ id: `f${seatsE.indexOf(s)}`, x: px, y: py, z: 17 });
    rig.vline(px, top, py, MET[2]);
    rig.set(px, top - 1, MET[0]);
    for (let y = 0; y < 6; y++)
      for (let x = 1; x <= 8; x++) {
        if (x === 8 && (y === 0 || y === 5)) continue;
        rig.set(px + x, top + y, y === 0 ? FISH_FLAG[0] : y === 5 ? FISH_FLAG[2] : FISH_FLAG[1]);
      }
    // 흰 물고기
    rig.hline(px + 3, px + 5, top + 2, 0xffffff);
    rig.hline(px + 3, px + 5, top + 3, 0xffffff);
    rig.set(px + 6, top + 2, 0xffffff);
    rig.set(px + 6, top + 3, 0xffffff);
    rig.set(px + 2, top + 1, 0xffffff);
    rig.set(px + 2, top + 4, 0xffffff);
    rig.set(px + 5, top + 2, FISH_FLAG[2]);
    lit.set(px + 4, top + 2, 0xffe0a0, 120);
  }
  // 깃대 (고물 — 가는 쇠 막대, 꼭대기 공)
  if (!dn) {
    k.setDepR(R(f.flag.x, cyI));
    k.marks.push({ id: "staff", x: f.flag.x, y: R(f.flag.x, cyI), z: R(f.flag.x, cyI) - (f.flag.y0 - 1) });
  }
  k.marks.push({ id: "trap", x: OX + 2, y: R(OX + 2, cyI), z: 0 });
  if (!dn) {
    rig.vline(f.flag.x, f.flag.y0, f.flag.y1, MET[2]);
    rig.set(f.flag.x, f.flag.y0 - 1, MET[0]);
  }
  k.setDepR(-1);
  const preR = k.depR ? rig.px.map((v) => v & 255) : null;
  toneOutline(rig, 0.4);
  if (k.depR && preR) inheritDep(k.depR, preR, rig, W, H);
  f.rigThin?.();

  // ── 앞 뱃전 (front) ──
  const fr0 = railFrom;
  for (let x = fr0; !dn && x < OX + L - 3; x++) {
    const yb = dBot(x);
    if (deckKind(x, yb) !== 1) continue;
    const gap = downGap(x);
    if (f.rail === "bulwark") {
      if (gap) continue;
      for (let yy = yb - 3; yy <= yb; yy++) front.set(x, yy, yy === yb - 3 ? AC[1] : (x - OX) % 12 === 6 && yy === yb ? RUBBER[1] : yy === yb - 2 ? HC[0] : HC[1]);
      front.set(x, yb - 4, AC[0]);
      if (downGap(x - 1) || downGap(x + 1)) for (let yy = yb - 4; yy <= yb; yy++) front.set(x, yy, AC[2]);
      if (snowy && hash(x, 7, 96) < 0.7) front.set(x, yb - 5, SNOW);
      continue;
    }
    if (f.rail === "panel") {
      if (gap) continue;
      for (let yy = yb - 5; yy <= yb - 1; yy++) blend(front, x, yy, yy === yb - 5 ? st.wall[0] : st.wall[1], yy === yb - 5 ? 255 : 170);
      front.set(x, yb - 2, AC[1]);
      if ((x - OX) % 3 === 0) {
        bulbs.push([x, yb - 2, AC[0]]);
        frontBulbs.push([x, yb - 2, AC[0]]);
      }
      if ((x - OX) % 10 === 5 || downGap(x - 1) || downGap(x + 1)) front.vline(x, yb - 5, yb - 1, MET[2]);
      if (snowy && hash(x, 7, 96) < 0.7) front.set(x, yb - 6, SNOW);
      continue;
    }
    const hgt = f.rail === "low" ? 3 : 4;
    if ((x - OX) % 8 === 4 || (!gap && (downGap(x - 1) || downGap(x + 1)))) {
      if (!gap) {
        front.vline(x, yb - hgt, yb - 1, MET[2]);
        front.set(x, yb - hgt, MET[0]);
      }
    }
    if (!gap) blend(front, x, yb - hgt, MET[1], 230);
  }
  // 북쪽 방벽 (탐사선 — 사람 뒤)
  if (!dn && f.rail === "bulwark")
    for (let x = railFrom; x < OX + L - 3; x++) {
      if (upGap(x)) continue;
      const yt = dTop(x);
      for (let yy = yt - 3; yy < yt; yy++) if (bare(x, yy)) hull.set(x, yy, yy === yt - 3 ? AC[1] : mix(HC[0], 0xffffff, 0.2));
      if (bare(x, yt - 4)) hull.set(x, yt - 4, AC[0]);
    }

  const bowX = OX + L - 2;
  const bowY = Math.round(CY) - lift(bowX) - 2;
  if (xmas && !dn) {
    const string = (x0: number, y0: number, x1: number, y1: number, step: number, seed: number) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 2, j = 0; i < n - 1; i += step, j++) {
        const sag = Math.sin((i / n) * Math.PI) * 3;
        const x = Math.round(x0 + ((x1 - x0) * i) / n);
        const y = Math.round(y0 + ((y1 - y0) * i) / n + sag);
        const c = BULB[(j + seed) % 4];
        rig.set(x, y, c);
        bulbs.push([x, y, c]);
      }
    };
    string(f.mast.x, f.mast.y + 1, bowX, bowY, 5, 0);
    string(f.mast.x, f.mast.y + 1, f.flag.x, f.flag.y0, 5, 2);
    for (const lp of f.lips ?? [])
      for (let x = lp.x0 + 2, j = 0; x < lp.x1 - 1; x += 4, j++) {
        const y = lp.y(x) + 1;
        front.set(x, y, BULB[j % 4]);
        bulbs.push([x, y, BULB[j % 4]]);
        frontBulbs.push([x, y, BULB[j % 4]]);
      }
    for (let x = fr0; x < OX + L - 6; x++) {
      if (downGap(x) || deckKind(x, dBot(x)) !== 1) continue;
      const yb = dBot(x) - (f.rail === "bulwark" ? 5 : f.rail === "panel" ? 6 : 3) + (Math.floor((x - OX) / 6) % 2 ? 0 : 1);
      front.set(x, yb, (x & 1) === 0 ? 0x2a7a46 : 0x3a9a5a);
      if ((x - OX) % 6 === 3) {
        const c = BULB[((x - OX) / 6) & 3];
        front.set(x, yb + 1, c);
        bulbs.push([x, yb + 1, c]);
        frontBulbs.push([x, yb + 1, c]);
      }
    }
    if (f.wreath) {
      const [cx, cy] = f.wreath;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const r = Math.hypot(x, y);
          if (r <= 3.3 && r >= 1.5) front.set(cx + x, cy + y, hash(x, y, 91) < 0.5 ? 0x2a7a46 : 0x3a9a5a);
        }
      front.set(cx - 2, cy - 2, 0xff5a4a);
      front.set(cx + 2, cy + 1, 0xffd04a);
      front.set(cx - 1, cy + 2, 0xff5a4a);
      front.set(cx, cy + 3, 0xd83a3a);
      front.set(cx - 1, cy + 4, 0xd83a3a);
      front.set(cx + 1, cy + 4, 0xd83a3a);
    }
    rig.set(f.mast.x, f.mast.y - 5, 0xfff0a0);
    rig.hline(f.mast.x - 1, f.mast.x + 1, f.mast.y - 4, 0xffe060);
    rig.set(f.mast.x, f.mast.y - 3, 0xffd040);
    bulbs.push([f.mast.x, f.mast.y - 4, 0xffe060]);
  }

  // ── 밤 불빛 (12/16 쪽배는 등불만 — drawDinghy가 그린다) ──
  if (!dn) {
    lit.set(f.mast.x, f.mast.y, 0xffffff);
    lights.push({ x: f.mast.x, y: f.mast.y, c: 0xfff6e0, r: 7 });
  }
  if (dn) {
    // 항해등 없음
  } else if (cat) {
    for (const yy of [Math.round(CY - D / 2 + cat.hb / 2), Math.round(CY + D / 2 - cat.hb / 2)]) {
      // 좌현(북 — 빨강)·우현(남 — 초록): 돌린 배에선 같은 등이 반대 뱃전에
      const by = R(bowX, yy - lift(bowX)) - 1;
      lit.set(bowX - 1, by, yy < CY ? 0xff6a5a : 0x7aff9a);
      lights.push({ x: bowX - 1, y: by, c: yy < CY ? 0xff8a7a : 0x9affb0, r: 5 });
    }
  } else {
    lit.set(bowX - 1, bowY + 1, 0x7aff9a);
    lit.set(bowX - 2, bowY + 1, 0xff6a5a);
    lights.push({ x: bowX - 1, y: bowY + 1, c: 0x9affb0, r: 5 });
  }
  if (!dn) {
    lit.set(OX + 1, R(OX + 1, cyI), 0xfff2d0);
    lights.push({ x: OX + 1, y: R(OX + 1, cyI), c: LAMP_WARM, r: 5 });
  }
  const footLightR = opts.footLightR ?? YACHT_FOOT_LIGHT_R;
  const footLights: [number, number][] = [];
  for (let x = OX + 10; !dn && x < OX + L - 14; x += 14) {
    lit.set(x, dBot(x) + 1, LAMP_WARM);
    lights.push({ x, y: dBot(x) + 1, c: LAMP_WARM, r: footLightR });
    footLights.push([x, dBot(x) + 1]);
  }
  if (!dn) lights.push({ x: helmD.x + 3, y: helmD.y - helmD.lift - 6, c: 0x9ae8ff, r: 8 });
  sparkle(cue, helmD.x + 3, helmD.y - helmD.lift - 15);

  // ── 걷는 줄 (구조물 아래는 남쪽 통로만) ──
  const occN = (x: number): number | null => {
    let last: number | null = null;
    for (let y = dTop(x); y <= dBot(x); y++) if (k.occ[y * W + x]) last = y;
    return last;
  };
  const deckSpan = (x: number): [number, number] | null => {
    if (half(x) < 2) return null;
    const o = occN(x);
    if (o !== null && o >= dBot(x) - 3) return null;
    return [o !== null ? o + 1 : dTop(x) + 1, dBot(x) - 1];
  };
  /**
   * 12/11 걷는 칸 (x 줄마다 [북, 남] 토막): 높은 구조물(선실·유리)만 북쪽까지 막고, 낮은 붙이(쿠션·벤치)·키(선장 의자·조타대·레버·조종석)는 지나간다.
   * 운영자 「배 위에서 위치가 계속 튕겨져 나간다」: 한 줄에 한 토막만 두면 작은 의자·쿠션도 북쪽 갑판을 통째로 막아, 옆으로 걸으면 남쪽으로 순간 이동했다
   */
  const walkSpans = (x: number): [number, number][] => {
    if (half(x) < 2) return [];
    const top = dTop(x) + 1;
    const bot = dBot(x) - 1;
    let tall = -1;
    let tallN = -1;
    for (let y = dTop(x); y <= dBot(x); y++)
      if (k.walkBlock[y * W + x] === 2) {
        tall = y;
        if (tallN < 0) tallN = y;
      }
    // 12/13 어업지도단속선: 조타실이 남쪽 뱃전에 붙고 걷는 통로가 북쪽 (정박 칸이 늘 서쪽 — 배를 돌린 모습이라 통로가 앞쪽 뱃전에 보인다).
    // 다른 배와 뒤집힌 규칙: 높은 구조물의 북쪽만 걷는다 (남쪽 틈 — 조타실 앞 끝 둥근 곳과 남쪽 뱃전 사이 — 은 서쪽 화면에서 조타실 뒤라 버린다)
    const northOnly = k.design === "patrol";
    if (northOnly ? tallN >= 0 && tallN <= dTop(x) + 3 : tall >= dBot(x) - 3) return [];
    const y0 = northOnly ? top : Math.max(top, tall + 1);
    const y1 = northOnly && tallN >= 0 ? Math.min(bot, tallN - 1) : bot;
    const out: [number, number][] = [];
    let a = -1;
    for (let y = y0; y <= y1 + 1; y++) {
      const free = y <= y1 && k.walkBlock[y * W + x] !== 2;
      if (free && a < 0) a = y;
      else if (!free && a >= 0) {
        out.push([a, y - 1]);
        a = -1;
      }
    }
    return out;
  };

  // ── 배치 격자 (8px 칸) ──
  const G = YACHT_GRID;
  const cells: YachtCell[] = [];
  const near = seatNearCell;
  const gx0 = OX;
  const gy0 = cyI - G / 2 - G * Math.ceil(D / 2 / G + 1);
  // 12/9 깃대·깃발 그림 범위 (선박용품점 깃발은 깃대 꼭대기에서 뱃머리 쪽으로 약 16px · 위로 약 20px) — 이 상자와 겹치는 칸엔 가구를 못 놓는다
  const flagBox = { x0: f.flag.x - 4, x1: f.flag.x + 19, y0: f.flag.y0 - 21, y1: f.flag.y1 + 6 };
  const inFlag = (cx: number, cy: number) => cx < flagBox.x1 && cx + G > flagBox.x0 && cy < flagBox.y1 && cy + G > flagBox.y0;
  // 12/16 쪽배는 가구 칸이 없다 (꾸미기 없음)
  for (let cy = gy0; !dn && cy < k.OY + D + 4; cy += G)
    for (let cx = gx0; cx + G <= OX + L; cx += G) {
      let ok = true;
      for (let y = cy; y < cy + G && ok; y++)
        for (let x = cx; x < cx + G && ok; x++) {
          if (deckKind(x, y) !== 1 || k.occ[y * W + x] || y < dTop(x) + 2 || y > dBot(x) - 2) ok = false;
        }
      if (!ok) continue;
      const mx = cx + G / 2;
      const my = cy + G / 2;
      let why: YachtCell["why"] = null;
      if (seats.some((s) => near(mx, my, s))) why = "fish";
      else why = baseWhy(cx, cy);
      cells.push({ x: cx, y: cy, c: Math.round((cx - gx0) / G), r: Math.round((cy - gy0) / G), blocked: why !== null, why, lift: 0 });
    }
  // 윗층 갑판 칸 (y = 그려지는 화면 자리 = 평면 y − lift)
  for (const up of f.upper ?? []) {
    for (let cx = gx0 + Math.ceil((up.x0 + 2 - gx0) / G) * G; cx + G <= up.x1 - 2; cx += G) {
      const lf = up.lf(cx);
      if (up.lf(cx + G - 1) !== lf) continue;
      const m = k.occTop.get(Math.round(lf));
      for (let cy = gy0; cy < k.OY + D + 4; cy += G) {
        let ok = true;
        for (let y = cy; y < cy + G && ok; y++)
          for (let x = cx; x < cx + G && ok; x++) if (y < up.n(x) + 2 || y > up.s(x) - 2 || (m && m[y * W + x])) ok = false;
        if (!ok) continue;
        const mx = cx + G / 2;
        const my = cy + G / 2;
        let why: YachtCell["why"] = null;
        if (Math.abs(lf - helm.lift) < 2 && Math.abs(mx - helm.x) < 12 && Math.abs(my - helm.y) < 10) why = "helm";
        else if (cx < up.x0 + 6) why = "stair";
        else if (inFlag(cx, cy - lf)) why = "flag";
        cells.push({ x: cx, y: cy - lf, c: Math.round((cx - gx0) / G), r: Math.round((cy - gy0) / G), blocked: why !== null, why, lift: lf });
      }
    }
  }
  // 옛 고정 칸 (deprecated) — 격자에서 2칸 짝, 서로 10px 이상 띄워
  const slots: YachtSlot[] = [];
  const free = cells.filter((c) => !c.blocked && c.lift === 0);
  const has = (x: number, y: number) => free.some((c) => c.x === x && c.y === y);
  for (const c of free) {
    if (slots.length >= YACHT_TIERS[k.tier].slots) break;
    if (!has(c.x + G, c.y)) continue;
    const b = { x: c.x + 2, y: c.y + 1, w: 12, h: 6 };
    if (slots.some((s) => b.x < s.x + s.w + 10 && s.x < b.x + b.w + 10 && b.y < s.y + s.h + 10 && s.y < b.y + b.h + 10)) continue;
    slots.push(b);
  }

  if (E)
    return {
      ...E,
      water,
      hull,
      rig,
      front,
      lit,
      cue,
      seats,
      helm: helmD,
      board: { x: OX + (f.boardLx ?? 2), y: R(OX + (f.boardLx ?? 2), cyI) },
      lights,
      bulbs,
      flagAt: { x: f.flag.x, y: f.flag.y0 },
      footLightR,
      footLights,
      frontBulbs,
      west: true,
      ry: R,
      marks: k.marks,
      occl: occlStrips(W, H, hull, rig, lit, k.dep!, k.depR!),
    };

  return {
    tier: k.tier,
    w: W,
    h: H,
    hullBox: { x: OX, y: k.OY, w: L, h: D + S },
    water,
    hull,
    rig,
    front,
    lit,
    rigBase: k.OY - 40,
    frontBase: Math.round(CY + D / 2),
    seats,
    slots,
    helm,
    cue,
    board: { x: OX + (f.boardLx ?? 2), y: cyI },
    lights,
    bulbs,
    deckSpan,
    walkSpans,
    // 상한은 깃대 앞 칸(flag)을 막기 전과 같게 (분양 창·값표의 「가구 n개」가 바뀌지 않게)
    deckGrid: { size: G, cells, cap: Math.min(YACHT_DECK_CAP[k.design]?.[k.tier - 1] ?? YACHT_FURNITURE_CAP[k.tier], cells.filter((c) => !c.blocked).length) },
    flagAt: { x: f.flag.x, y: f.flag.y0 },
    footLightR,
    footLights,
    frontBulbs,
    design: k.design,
    marks: k.marks,
    // 12/13 어업지도단속선 동쪽 그림 가림 조각 (조타실 뒤 통로 — makeKit occlOn)
    ...(k.dep && k.depR ? { occl: occlStrips(W, H, hull, rig, lit, k.dep, k.depR) } : {}),
  };
}

// ── 디자인 공통: 상부 구조물 한 층 (평면 yN~yS, 높이 h, 앞 기울기) ──
type Deck1 = { x0: number; x1: number; yN: (x: number) => number; yS: (x: number) => number; h: (x: number) => number; base: (x: number) => number };
function layer(k: Kit, lx0: number, lx1: number, o: { inset?: number; yS: number; h: number; rakeFrom?: number; rakeTo?: number; curve?: number; nose?: number; base?: (x: number) => number; under?: Deck1 }): Deck1 {
  const x0 = k.X(lx0);
  const x1 = k.X(lx1);
  const nose = o.nose ?? 7;
  const rnd = (x: number) => Math.round(Math.max(0, (x - (x1 - nose)) / nose) ** 2 * 3);
  const inset = o.inset ?? 0;
  const yN = (x: number) => (o.under ? o.under.yN(x) : k.dTop(x) + 2) + inset + rnd(x);
  const yS = (x: number) => (o.under ? o.under.yS(x) : o.yS) - inset - rnd(x);
  const rf = o.rakeFrom === undefined ? 1e9 : k.X(o.rakeFrom);
  const rt = o.rakeTo ?? o.h;
  const h = (x: number) => {
    if (x <= rf) return o.h;
    const t = Math.min(1, (x - rf) / Math.max(1, x1 - rf));
    return Math.round(o.h - (o.h - rt) * (o.curve ? t ** o.curve : t));
  };
  return { x0, x1, yN, yS, h, base: o.base ?? (o.under ? o.under.h : () => 0) };
}
/** 창 띠 불빛 (밤) — 유리 픽셀만 */
function litWindows(k: Kit, d: Deck1, k0: number, k1: number, glass: readonly Color[], salt: number) {
  for (let x = d.x0 + 1; x <= d.x1 - 1; x++)
    for (let kk = k0; kk <= k1; kk++) {
      const y = d.yS(x) - d.h(x) - d.base(x) + 1 + kk;
      const c = k.hull.get(x, y) >>> 8;
      if ((c === glass[1] || c === glass[2] || c === glass[3] || c === glass[0]) && hash(Math.floor((x - d.x0) / 7), 3, salt) < 0.75) k.lit.set(x, y, kk <= k0 ? WIN_LIT[0] : WIN_LIT[1]);
    }
  for (let x = d.x0 + 6; x < d.x1 - 4; x += 12) k.lights.push({ x, y: d.yS(x) - d.h(x) - d.base(x) + Math.round((k0 + k1) / 2), c: WIN_LIT[1], r: 9 });
}
/** 자쿠지 (둥근 물 — 밤엔 물빛, 겨울엔 김) */
function jacuzzi(k: Kit, jx: number, jy0: number, lf: number, rx = 7, ry = 5) {
  k.occupyTop(lf, jx - rx - 1, jx + rx + 1, jy0 - ry - 1, jy0 + ry + 1);
  const jy = k.R(jx, jy0);
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) {
      const r = Math.hypot(x / rx, y / ry);
      if (r > 1.02) continue;
      const sx = jx + x;
      const sy = jy + y - lf;
      if (r > 0.76) k.hull.set(sx, sy, y < 0 ? k.st.roof[2] : k.st.roof[0]);
      else {
        const wc = k.snowy ? 0x8ad8e8 : 0x5ac8e0;
        k.hull.set(sx, sy, y < -1 ? mix(wc, 0x2a7a9a, 0.4) : (x + y * 3) % 7 === 0 ? 0xc8f4ff : wc);
        k.lit.set(sx, sy, 0x7af0ff, 200);
      }
    }
  k.lights.push({ x: jx, y: jy - lf, c: UNDERWATER, r: 10 });
  if (k.snowy)
    for (const [dx, dy, a] of [
      [-2, -7, 110],
      [-1, -8, 90],
      [1, -9, 70],
      [2, -11, 45],
      [0, -12, 30],
    ] as const)
      blend(k.rig, jx + dx, jy + dy - lf, 0xffffff, a);
}
/** 앞 유리 (앞면 얇은 짙은 띠 + 남쪽으로 감은 옆 유리판 · 위 테) */
function windshield(k: Kit, lx: number, hgt: number, wrap: number, glass: readonly Color[], frame: readonly Color[], curve = 3) {
  const { X, dTop, dBot, half, cyI, hull } = k;
  const wx = X(lx);
  for (let y = dTop(wx) + 2; y <= dBot(wx) - 2; y++) {
    const u = (y - cyI) / (half(wx) - 1);
    const xb = wx - Math.round(u * u * curve);
    for (let kk = 1; kk <= hgt; kk++) hull.set(xb - Math.round(kk * 0.5), y - kk, kk === hgt ? frame[0] : (y + kk) % 7 === 0 ? glass[3] : kk <= 2 ? glass[0] : glass[1]);
    hull.set(xb + 1, y - 1, frame[2]);
  }
  for (let x = wx - wrap; x <= wx - 1; x++) {
    const y = dBot(x) - 2;
    for (let kk = 1; kk <= hgt; kk++) hull.set(x, y - kk, kk === hgt ? frame[0] : x === wx - wrap ? frame[2] : (x - (wx - wrap) + kk) % 6 === 0 ? glass[3] : kk === hgt - 1 ? glass[2] : glass[1]);
    hull.set(x, y, frame[2]);
  }
  k.occupy(wx - wrap - 1, wx + 1, dTop(wx), dBot(wx));
}

// ══ 1 모던 슈퍼요트 ══
const MODERN_STYLE: Style = {
  metal: STEEL,
  wall: [0xffffff, 0xf1f2f4, 0xd6dae0, 0xaeb4bc],
  roof: [0xffffff, 0xeceff2, 0xcdd2d9],
  cush: [0xf7f8f9, 0xe3e6ea, 0x9aa3b0],
  captain: [0x6a7080, 0x3a3e48, 0x22252c],
};
const MODERN_GEO: Record<YachtTier, Geo> = {
  1: { L: 112, D: 30, S: 14, rig: 30, padL: 10, bowStart: 0.5, bowExp: 1, sheer: 3, sheerStart: 0.55, rake: 15, rakeExp: 1 },
  2: { L: 150, D: 38, S: 18, rig: 46, bowStart: 0.55, bowExp: 1, sheer: 4, sheerStart: 0.55, rake: 20, rakeExp: 1 },
  3: { L: 180, D: 46, S: 22, rig: 58, bowStart: 0.58, bowExp: 1, sheer: 5, sheerStart: 0.55, rake: 24, rakeExp: 1 },
};
function drawModern(tier: YachtTier, opts: YachtOpts): YachtArt {
  const k = makeKit(tier, "modern", MODERN_GEO[tier], MODERN_STYLE, opts);
  const { X, S, HC, AC, hull, cyI, dTop, dBot, st, OX } = k;
  const band = Math.round(S * 0.34);
  k.side((x, y, r, fb, t) => {
    if (r === 0) return (x - OX) % 11 === 5 ? STEEL[0] : STEEL[1];
    if (fb === 0) return AC[3];
    if (fb <= band) return fb === band ? AC[0] : fb === band - 1 ? mix(AC[1], AC[0], 0.3) : AC[1];
    if (r === 1) return HC[0];
    let c = HC[1];
    if (t > 0.86) c = mix(HC[1], HC[2], Math.min(1, (t - 0.86) / 0.1));
    if (r === 3 && hash(x >> 3, 1, 12) < 0.4 && t > 0.1 && t < 0.8) c = mix(c, HC[0], 0.4);
    return c;
  });
  // 선체 창 (짙은 남색 유리 — 길고 날카로운 평행사변형)
  if (tier >= 2) {
    const spans: [number, number][] = tier === 2 ? [[58, 102]] : [[66, 110], [116, 146]];
    const rows = tier === 2 ? 3 : 4;
    for (const [a, b] of spans)
      for (let x = X(a); x <= X(b); x++)
        for (let kk = 0; kk < rows; kk++) {
          if (x - X(a) < (rows - 1 - kk) * 2 || X(b) - x < kk * 2) continue;
          const y = dBot(x) + 3 + kk;
          hull.set(x, y, kk === 0 ? NAVY_GLASS[2] : (x + kk * 2) % 15 === 0 ? NAVY_GLASS[3] : NAVY_GLASS[1]);
          if (hash(x >> 2, kk, 31) < 0.7) k.lit.set(x, y, kk === 0 ? WIN_LIT[0] : WIN_LIT[1]);
        }
  }
  const swim = tier === 1 ? 3 : tier === 2 ? 7 : 9;
  k.deck((x, y, edge, top) => {
    const lx = x - OX;
    if (edge) return y === top ? 0xd0d5db : 0xffffff;
    if (lx < swim) return y % 2 ? 0xb4bac2 : 0xc6ccd3;
    if (lx === swim) return 0x9aa2ac;
    if ((lx - swim) % 18 === 0) return 0xc6ccd3;
    if (y === top + 1) return 0xd4d9de;
    return (x * 3 + y * 5) % 7 === 0 ? 0xdadfe4 : 0xe7eaed;
  });
  k.snap();
  const fin: Fin = { rail: "rail", mast: { x: 0, y: 0 }, uw: [], flag: { x: X(1), y0: k.P(X(1), cyI, 18), y1: k.P(X(1), cyI, 2) }, lips: [], roofRails: [] };
  let helm = { x: 0, y: 0, lift: 0 };
  if (tier === 1) {
    // 선외기 둘 (고물 밖 — 검은 덮개 · 포인트 띠)
    for (const ey of [cyI - 6, cyI + 4]) {
      k.struct(
        k.ws({ x0: OX - 8, x1: OX - 2, yN: k.flat(ey - 2), yS: k.flat(ey + 1), h: k.flat(9) }),
        (x, yd, n, so) => (yd === so ? 0x5a606a : yd === n ? 0x1e2026 : 0x34383f),
        (x, kk) => (kk === 0 ? 0x4a4f58 : kk === 3 ? AC[1] : kk === 5 && x === OX - 4 ? 0xffffff : x === OX - 2 ? 0x1a1c20 : 0x2a2d33),
        true,
        false,
      );
      // 다리 (덮개 남쪽 면 아래로 물까지)
      const es = k.sp(OX - 5, ey - 2, ey + 1)[1];
      hull.vline(OX - 5, es + 1, es + 6, 0x2a2d33);
      hull.vline(OX - 4, es + 1, es + 6, 0x40444c);
    }
    helm = { x: X(72), y: cyI - 3, lift: 0 };
    k.captainChair(X(64), helm.y - 1, 0);
    k.console_(X(76), X(84), helm.y - 2, 7, 0);
    k.wheel(X(75), helm.y, 9);
    windshield(k, 89, 6, 10, NAVY_GLASS, [STEEL[0], STEEL[1], STEEL[2]]);
    k.struct(
      k.ws({ x0: X(93), x1: X(101), yN: (x: number) => Math.max(cyI - 6, dTop(x) + 3), yS: (x: number) => Math.min(cyI + 5, dBot(x) - 3), h: k.flat(2) }),
      (x, yd, n, so) => (yd === so ? st.cush[0] : (x - X(93)) % 4 === 3 ? mix(st.cush[1], st.cush[2], 0.4) : st.cush[1]),
      (x, kk) => (kk === 1 ? st.cush[2] : mix(st.cush[1], st.cush[2], 0.25)),
    );
    fin.railFrom = 86;
    fin.mast = { x: X(88), y: k.P(X(88), dTop(X(88)), 4) };
    fin.uw = [4, 44, 84];
  } else {
    const t2 = tier === 2;
    const d1 = layer(k, t2 ? 52 : 64, t2 ? 130 : 162, { yS: cyI + (t2 ? 9 : 11), h: 15, rakeFrom: t2 ? 100 : 136, rakeTo: 6 });
    const wall1 = (x: number, kk: number, hh: number): Color => {
      if (kk === 0) return st.wall[2];
      if (kk === hh - 1) return st.wall[3];
      if (x >= d1.x1 - 1) return st.wall[2];
      if (kk === 1) return st.wall[0];
      if (kk >= 2 && kk <= hh - 4) return kk === 2 ? NAVY_GLASS[2] : (x - d1.x0 + kk * 2) % 16 === 0 ? NAVY_GLASS[3] : NAVY_GLASS[1];
      if (kk === hh - 3) return AC[1];
      return st.wall[1];
    };
    const roof1 = (x: number, yd: number, n: number, so: number): Color =>
      yd === so ? st.roof[0] : yd === n || x === d1.x1 ? st.roof[2] : yd === n + 1 ? mix(st.roof[1], st.roof[2], 0.5) : (x - d1.x0) % 18 === 9 ? 0xc6ccd3 : (x * 3 + yd * 5) % 7 === 0 ? 0xdadfe4 : 0xe7eaed;
    // 뒤로 뻗은 지붕 (기둥 둘)
    const ov0 = d1.x0 - 8;
    const w1 = k.ws(d1);
    k.struct(
      k.ws({ x0: ov0, x1: d1.x0 - 1, yN: d1.yN, yS: d1.yS, h: k.flat(15) }),
      roof1,
      (x, kk, hh) => ((x === ov0 + 1 || x === d1.x0 - 2) && kk > 0 ? (kk === hh - 1 ? STEEL[3] : STEEL[1]) : null),
      true,
      false,
    );
    k.struct(w1, roof1, wall1);
    for (let x = d1.x0; x <= d1.x1 + 2; x++) blend(hull, x, w1.yS(Math.min(x, d1.x1)) + 1, 0x2a2a3a, 70);
    litWindows(k, w1, 2, 11, NAVY_GLASS, 77);
    fin.lips!.push({ x0: ov0, x1: d1.x1 - 4, y: (x) => w1.yS(Math.min(x, d1.x1)) - d1.h(Math.min(x, d1.x1)) });
    if (t2) {
      k.cushionBlock(X(54), X(68), dTop(X(60)) + 3, dTop(X(60)) + 6, 2, 15, 5);
      k.cushionBlock(X(54), X(56), dTop(X(60)) + 7, d1.yS(X(56)) - 3, 2, 15, 3);
      helm = { x: X(90), y: cyI + 6, lift: 15 };
      k.captainChair(X(81), helm.y - 1, 15);
      k.console_(X(94), X(100), helm.y - 2, 5, 15);
      k.wheel(X(93), helm.y, 15 + 8);
      fin.roofRails!.push({ x0: d1.x0, x1: X(100), n: d1.yN, s: d1.yS, lf: d1.h });
      fin.upper = [{ x0: d1.x0, x1: X(100), n: d1.yN, s: d1.yS, lf: d1.h }];
      k.occupyTop(15, X(70), X(78), dTop(X(74)) + 2, dTop(X(74)) + 8);
      const rd = { x: 0, y: 0 };
      fin.rigDraw = () => Object.assign(rd, k.radar(X(74), k.P(X(74), dTop(X(74)) + 4, 15), 14));
      fin.mast = { x: X(70), y: k.P(X(74), dTop(X(74)), 29) };
      k.hatch(X(136), cyI - 4, 8, 6);
      fin.uw = [4, 50, 96, 120];
      // 화환 (2층 지붕 앞 테 — 보이는 남쪽 벽 위)
      fin.wreath = [X(60), cyI + 3 - d1.yS(X(60)) + w1.yS(X(60))];
    } else {
      const d2 = layer(k, 80, 150, { under: d1, inset: 4, yS: 0, h: 13, rakeFrom: 132, rakeTo: 4 });
      const w2 = k.ws(d2);
      k.tender(X(66), d1.yN(X(66)) + 3, 15);
      k.occupyTop(15, X(63), X(79), d1.yN(X(66)) + 2, d1.yN(X(66)) + 10);
      k.struct(
        w2,
        (x, yd, n, so) => (yd === so ? st.roof[0] : yd === n || x === d2.x1 ? st.roof[2] : yd === n + 1 ? mix(st.roof[1], st.roof[2], 0.5) : (x - d2.x0) % 18 === 9 ? 0xc6ccd3 : (x * 3 + yd * 5) % 7 === 0 ? 0xdadfe4 : 0xe7eaed),
        (x, kk, hh) => (kk === 0 ? st.wall[2] : kk === hh - 1 ? st.wall[3] : x >= d2.x1 - 1 ? st.wall[2] : kk >= 1 && kk <= hh - 3 ? (kk === 1 ? NAVY_GLASS[2] : (x - d2.x0 + kk * 2) % 14 === 0 ? NAVY_GLASS[3] : NAVY_GLASS[1]) : st.wall[1]),
      );
      for (let x = d2.x0; x <= d2.x1 + 2; x++) {
        const xx = Math.min(x, d2.x1);
        blend(hull, x, w2.yS(xx) - d1.h(xx) + 1, 0x1a1a2a, 70);
      }
      litWindows(k, w2, 1, 9, NAVY_GLASS, 91);
      const top = (x: number) => d1.h(x) + d2.h(x);
      fin.lips!.push({ x0: d2.x0, x1: d2.x1 - 4, y: (x) => w2.yS(x) - top(x) });
      jacuzzi(k, X(90), cyI - 4, 28);
      k.cushionBlock(X(100), X(106), cyI - 12, cyI - 5, 2, 28, 3);
      k.cushionBlock(X(100), X(106), cyI - 2, cyI + 5, 2, 28, 3);
      helm = { x: X(122), y: cyI + 5, lift: 28 };
      k.captainChair(X(113), helm.y - 1, 28);
      k.console_(X(126), X(131), helm.y - 2, 5, 28);
      k.wheel(X(125), helm.y, 28 + 8);
      fin.roofRails!.push({ x0: d1.x0, x1: d2.x0, n: d1.yN, s: d1.yS, lf: d1.h }, { x0: d2.x0, x1: X(132), n: d2.yN, s: d2.yS, lf: top });
      fin.upper = [
        { x0: d1.x0, x1: d2.x0 - 1, n: d1.yN, s: d1.yS, lf: d1.h },
        { x0: d2.x0, x1: X(132), n: d2.yN, s: d2.yS, lf: top },
      ];
      k.occupyTop(28, X(108), X(116), cyI - 16, cyI - 8);
      fin.rigDraw = () => k.radar(X(112), k.P(X(112), cyI - 12, 28), 16);
      fin.mast = { x: X(106), y: k.P(X(112), cyI - 12, 48) };
      k.hatch(X(166), cyI - 4, 7, 5);
      fin.uw = [4, 56, 108, 150];
      fin.wreath = [X(72), cyI + 4 - d1.yS(X(72)) + w1.yS(X(72))];
    }
  }
  k.cleat(X(2), dTop(X(2)) + 1);
  k.cleat(X(2), dBot(X(2)) - 1);
  return finishKit(k, fin, helm, opts);
}


// ══ 2 클래식 런어바웃 (리바 같은 마호가니) ══
const RUNABOUT_STYLE: Style = {
  metal: STEEL,
  wall: [0xe8b07a, 0xc8844c, 0xa06434, 0x6e3e20],
  roof: [0xe8a86a, 0xc47e48, 0x9a5a32],
  cush: [0xfbf6ec, 0xeee4d2, 0xc8b89c],
  captain: [0x7a9ad8, 0x4a6ab0, 0x2a4070],
};
const RUNABOUT_GEO: Record<YachtTier, Geo> = {
  1: { L: 112, D: 24, S: 10, rig: 24, sternR: 9, bowStart: 0.5, bowExp: 1.7, sheer: 4, sheerStart: 0.5, rake: 24, rakeExp: 0.55, sternRake: 9 },
  2: { L: 150, D: 30, S: 12, rig: 28, sternR: 11, bowStart: 0.5, bowExp: 1.7, sheer: 5, sheerStart: 0.5, rake: 30, rakeExp: 0.55, sternRake: 11 },
  3: { L: 180, D: 36, S: 14, rig: 36, sternR: 12, bowStart: 0.55, bowExp: 1.7, sheer: 6, sheerStart: 0.5, rake: 34, rakeExp: 0.55, sternRake: 12 },
};
function drawRunabout(tier: YachtTier, opts: YachtOpts): YachtArt {
  const k = makeKit(tier, "runabout", RUNABOUT_GEO[tier], RUNABOUT_STYLE, opts);
  const { X, HC, AC, hull, cyI, dTop, dBot, OX, D } = k;
  const LEATHER: readonly Color[] = [AC[0], AC[1], AC[2]];
  const SEAM = 0xf2e2bc;
  k.side((x, y, r, fb, t) => {
    if (r === 0) return (x - OX) % 9 === 4 ? 0xffffff : STEEL[0];
    if (r === 1) return STEEL[2];
    if (fb === 0) return HC[3];
    if (fb === 1) return 0xf4efe6;
    if (fb === 2) return HC[2];
    const rr = r - 2;
    if (rr % 3 === 2) return mix(HC[1], HC[3], 0.45);
    const tone = hash(Math.floor((x + rr * 13) / 29), Math.floor(rr / 3), 7);
    let c = tone < 0.3 ? mix(HC[1], HC[2], 0.18) : tone > 0.75 ? mix(HC[1], HC[0], 0.2) : HC[1];
    if (rr === 0 && hash(x >> 3, 2, 9) < 0.6) c = mix(c, 0xfff0d8, 0.35);
    if (t > 0.9) c = mix(c, HC[2], 0.3);
    return c;
  });
  k.deck((x, y, edge, top, bot) => {
    if (edge) return y === top ? mix(HC[2], HC[3], 0.4) : HC[3];
    if (y === top + 1 || y === bot - 1) return mix(HC[2], HC[1], 0.4);
    const d = y - cyI;
    if (d === 0 || d === -1) return mix(HC[1], HC[0], 0.32);
    const ad = d < 0 ? -d - 1 : d;
    if (ad % 3 === 1) return SEAM;
    const tone = hash(Math.floor((x + ad * 17) / 23), ad, 4);
    return tone < 0.3 ? mix(HC[1], HC[2], 0.15) : tone > 0.7 ? mix(HC[1], HC[0], 0.25) : HC[1];
  });
  k.snap();
  /** 움푹한 조종석 (짙은 바닥 · 크롬 테 · 가죽 벤치). 12/11 바닥은 낮아서 그 칸만 막고, 키가 있는 조종석(pass — 벤치까지)은 걸어서 지나간다 */
  const cockpit = (lx0: number, lx1: number, bench: readonly Color[], pass = false): void => {
    if (pass) return k.passable(() => cockpit(lx0, lx1, bench));
    const x0 = X(lx0);
    const x1 = X(lx1);
    const cw = Math.round(D / 2) - 7;
    for (let x = x0; x <= x1; x++) {
      const [n, s] = k.sp(x, cyI - cw, cyI + cw - 1);
      for (let y = n; y <= s; y++) hull.set(x, y, y === n ? mix(HC[3], 0x000000, 0.3) : y === n + 1 ? HC[3] : (y - n) % 3 === 0 ? mix(HC[2], HC[3], 0.5) : HC[2]);
      hull.set(x, n - 1, STEEL[0]);
      hull.set(x, s + 1, STEEL[2]);
    }
    for (const xe of [x0 - 1, x1 + 1]) {
      const [n, s] = k.sp(xe, cyI - cw, cyI + cw - 1);
      for (let y = n; y <= s; y++) hull.set(xe, y, xe < x0 ? STEEL[1] : STEEL[2]);
    }
    k.occupy(x0 - 1, x1 + 1, cyI - cw - 1, cyI + cw, 1);
    // 벤치 (뒤쪽 — 앉는 면 + 등받이)
    k.cushionBlock(x0 + 2, x0 + 6, cyI - cw + 1, cyI + cw - 2, 2, 0, 3, bench);
    k.struct(
      k.ws({ x0, x1: x0 + 1, yN: k.flat(cyI - cw + 1), yS: k.flat(cyI + cw - 2), h: k.flat(5) }),
      (x, yd, n, so) => (yd === so ? bench[0] : bench[1]),
      (x, kk) => (kk === 4 ? bench[2] : mix(bench[1], bench[2], 0.3)),
    );
  };
  const vents = (lx0: number, lx1: number) => {
    for (let lx = lx0; lx <= lx1; lx += 3)
      for (const dy of [-4, 3]) {
        const vy = k.sp(X(lx), cyI + dy, cyI + dy + 1)[0];
        hull.hline(X(lx), X(lx) + 1, vy, STEEL[0]);
        hull.hline(X(lx), X(lx) + 1, vy + 1, STEEL[3]);
      }
  };
  const sunpad = (lx0: number, lx1: number) => {
    const cw = Math.round(D / 2) - 7;
    k.cushionBlock(X(lx0), X(lx1), cyI - cw, cyI + cw - 1, 2, 0, 6, LEATHER);
    for (let x = X(lx0) + 3; x < X(lx1); x += 6) for (let y = cyI - cw + 2; y < cyI + cw - 2; y += 4) hull.set(x, k.P(x, y, 2), LEATHER[2]);
  };
  const IVORY: readonly Color[] = [0xfbf6ec, 0xe8dcc4, 0xb8a888];
  const fin: Fin = { rail: "low", mast: { x: 0, y: 0 }, uw: [], flag: { x: X(1), y0: k.P(X(1), cyI, 16), y1: k.P(X(1), cyI, 1) }, lips: [] };
  let helm = { x: 0, y: 0, lift: 0 };
  const ws = (lx: number) => windshield(k, lx, 5, 7, GLASS, [STEEL[0], STEEL[1], STEEL[2]], 5);
  if (tier === 1) {
    vents(4, 12);
    cockpit(40, 54, LEATHER);
    cockpit(58, 74, k.st.captain, true);
    helm = { x: X(66), y: cyI - 2, lift: 0 };
    k.wheel(X(71), helm.y, 8, IVORY);
    ws(78);
    fin.railFrom = 82;
    fin.mast = { x: X(77), y: k.P(X(77), dTop(X(77)), 3) };
    fin.uw = [4, 50, 90];
  } else if (tier === 2) {
    vents(4, 16);
    cockpit(54, 70, LEATHER);
    cockpit(74, 92, k.st.captain, true);
    helm = { x: X(84), y: cyI - 2, lift: 0 };
    k.wheel(X(89), helm.y, 8, IVORY);
    ws(96);
    k.hatch(X(118), cyI - 3, 7, 5, [MAHOG[0], MAHOG[1], MAHOG[3]]);
    fin.railFrom = 100;
    fin.mast = { x: X(95), y: k.P(X(95), dTop(X(95)), 3) };
    fin.uw = [4, 60, 110];
  } else {
    vents(4, 20);
    cockpit(62, 84, LEATHER, true);
    helm = { x: X(76), y: cyI - 2, lift: 0 };
    k.wheel(X(81), helm.y, 8, IVORY);
    // 낮고 둥근 마호가니 선실 (크롬 타원 창)
    const cab = layer(k, 90, 140, { yS: cyI + Math.round(D / 2) - 6, h: 9, rakeFrom: 128, rakeTo: 5, curve: 2, nose: 10 });
    const yN0 = (x: number) => Math.max(cab.yN(x), dTop(x) + 5);
    const back = (x: number) => Math.round(Math.max(0, (X(96) - x) / 6) ** 2 * 3);
    const cabE: Deck1 = { ...cab, yN: (x) => yN0(x) + back(x), yS: (x) => cab.yS(x) - back(x) };
    const cabR = k.ws(cabE);
    k.struct(
      cabR,
      (x, yd, n, so) => (yd === so ? 0xfffaf0 : yd === n || x === cab.x1 ? 0xc8bca4 : yd === n + 1 ? 0xe0d6c2 : (yd === n + 3 || yd === so - 2) && (x - cab.x0) % 2 === 0 ? STEEL[1] : (x - cab.x0) % 12 === 6 ? 0xe4dac6 : 0xf4efe4),
      (x, kk, hh) => {
        if (kk === 0) return STEEL[1];
        if (kk === hh - 1) return HC[3];
        const px = (x - cab.x0) % 9;
        if (kk >= 2 && kk <= 4 && px >= 2 && px <= 5 && x < cab.x1 - 6) return kk === 3 && px >= 3 && px <= 4 ? GLASS[1] : (px === 2 || px === 5) && kk === 3 ? STEEL[1] : kk === 3 ? GLASS[2] : STEEL[px <= 3 ? 0 : 2];
        return (kk + Math.floor(x / 11)) % 3 === 0 ? mix(HC[1], HC[3], 0.3) : HC[1];
      },
    );
    litWindows(k, cabR, 3, 3, GLASS, 55);
    fin.lips!.push({ x0: cab.x0, x1: cab.x1 - 4, y: (x) => cabR.yS(x) - cabR.h(x) });
    ws(88);
    sunpad(146, 160);
    fin.railFrom = 142;
    fin.mast = { x: X(87), y: k.P(X(87), dTop(X(87)), 3) };
    fin.uw = [4, 64, 120];
    fin.wreath = [X(100), cyI + 2 - cabE.yS(X(100)) + cabR.yS(X(100))];
  }
  fin.rigDraw = () => {
    // 깃대 끝 빨강·흰 작은 깃발 대신 크롬 뱃머리 등
    const bx = X(k.L - 4);
    k.rig.vline(bx, k.P(bx, dTop(bx), 3), k.P(bx, dTop(bx), -1), STEEL[1]);
    k.rig.set(bx, k.P(bx, dTop(bx), 4), 0xffffff);
  };
  k.cleat(X(4), dTop(X(4)) + 2);
  k.cleat(X(4), dBot(X(4)) - 2);
  return finishKit(k, fin, helm, opts);
}

// ══ 3 카타마란 ══
const CAT_STYLE: Style = {
  metal: STEEL,
  wall: [0xffffff, 0xf0f3f5, 0xd2d9de, 0xa8b2ba],
  roof: [0xffffff, 0xeaeef1, 0xcad2d8],
  cush: [0xf2fafb, 0xdcecef, 0x7ab8c4],
  captain: [0xff9a7a, 0xe8664a, 0xb04030],
};
const CAT_GEO: Record<YachtTier, Geo> = {
  1: { L: 104, D: 46, S: 12, rig: 32, bowStart: 0.62, bowExp: 1.4, sheer: 3, rake: 6, cat: { hb: 12, bridgeEnd: 54, netEnd: 78 } },
  2: { L: 144, D: 58, S: 14, rig: 44, bowStart: 0.66, bowExp: 1.4, sheer: 4, rake: 7, cat: { hb: 14, bridgeEnd: 94, netEnd: 112 } },
  3: { L: 176, D: 64, S: 16, rig: 48, bowStart: 0.68, bowExp: 1.4, sheer: 4, rake: 8, cat: { hb: 15, bridgeEnd: 116, netEnd: 138 } },
};
function drawCatamaran(tier: YachtTier, opts: YachtOpts): YachtArt {
  const g = CAT_GEO[tier];
  const k = makeKit(tier, "catamaran", g, CAT_STYLE, opts);
  const { X, HC, AC, hull, cyI, dTop, OX, D, nIn, sIn, st } = k;
  const cat = g.cat!;
  const cushA: readonly Color[] = [mix(AC[0], 0xffffff, 0.45), mix(AC[1], 0xffffff, 0.35), AC[2]];
  k.side((x, y, r, fb, t, sideH) => {
    if (r === 0) return (x - OX) % 11 === 5 ? STEEL[0] : STEEL[1];
    if (fb === 0) return HC[3];
    if (fb === 1) return HC[2];
    if (r === 1) return HC[0];
    const c0 = Math.round(sideH * 0.5 + Math.sin((x - OX) / 7) * 1.3);
    if (r === c0 || r === c0 + 1) return r === c0 ? AC[0] : AC[1];
    if (r === c0 + 3 && t < 0.85) return mix(AC[1], HC[1], 0.55);
    return t > 0.88 ? mix(HC[1], HC[2], 0.4) : HC[1];
  });
  const teakEnd = tier === 1 ? cat.bridgeEnd : tier === 2 ? 40 : 50;
  k.deck((x, y, edge, top) => {
    const lx = x - OX;
    if (edge) return y === top ? 0xd2d9de : 0xffffff;
    if (lx < teakEnd && y > nIn(x) && y < sIn(x)) {
      const row = Math.floor((y - cyI + 99) / 3);
      const inRow = (y - cyI + 99) % 3;
      const base = hash(Math.floor((lx + row * 7) / 17), row, 3) < 0.4 ? TEAK[2] : TEAK[1];
      return inRow === 2 ? TEAK[3] : (lx + row * 7) % 17 === 0 ? TEAK[3] : base;
    }
    if (y === top + 1) return 0xd8dfe4;
    return (x * 3 + y * 5) % 7 === 0 ? 0xe2e8ec : 0xeef2f4;
  });
  k.snap();
  const fin: Fin = { rail: "rail", mast: { x: 0, y: 0 }, uw: [], flag: { x: X(1), y0: k.P(X(1), cyI, 18), y1: k.P(X(1), cyI, 1) }, lips: [], roofRails: [] };
  let helm = { x: 0, y: 0, lift: 0 };
  if (tier === 1) {
    helm = { x: X(36), y: cyI + 3, lift: 0 };
    k.captainChair(X(28), helm.y - 1, 0);
    k.console_(X(40), X(47), helm.y - 1, 8, 0);
    k.wheel(X(39), helm.y, 9);
    // 콘솔 위 짧은 앞 유리
    for (let y = helm.y - 5; y <= helm.y - 1; y++) for (let kk = 9; kk <= 12; kk++) hull.set(X(47) - Math.round((kk - 9) * 0.5), k.P(X(47), y, kk), kk === 12 ? STEEL[0] : GLASS[1]);
    fin.mast = { x: X(44), y: k.P(X(44), helm.y, 22) };
    fin.rigDraw = () => {
      k.rig.vline(X(44), k.P(X(44), helm.y, 21), k.P(X(44), helm.y, 13), STEEL[1]);
    };
    fin.uw = [4, 30, 50];
    k.cushionBlock(X(6), X(20), cyI - 6, cyI + 5, 2, 0, 5, cushA);
  } else {
    const t2 = tier === 2;
    const d1 = layer(k, t2 ? 40 : 50, t2 ? 94 : 114, { yS: Math.round(k.CY + D / 2 - cat.hb) + 1, h: t2 ? 14 : 15, rakeFrom: t2 ? 82 : 102, rakeTo: t2 ? 8 : 9 });
    const w1 = k.ws(d1);
    k.struct(
      w1,
      (x, yd, n, so) => (yd === so ? st.roof[0] : yd === n || x === d1.x1 ? st.roof[2] : yd === n + 1 ? mix(st.roof[1], st.roof[2], 0.5) : st.roof[1]),
      (x, kk, hh) => {
        if (kk === 0) return st.wall[2];
        if (kk === hh - 1) return st.wall[3];
        if (x >= d1.x1 - 1) return st.wall[2];
        if (kk >= 2 && kk <= hh - 4) return (x - d1.x0) % 11 === 0 ? st.wall[1] : kk === 2 ? GLASS[2] : (x - d1.x0 + kk) % 13 === 0 ? GLASS[3] : GLASS[1];
        if (kk === hh - 3) return AC[1];
        return st.wall[1];
      },
    );
    for (let x = d1.x0; x <= d1.x1 + 2; x++) blend(hull, x, w1.yS(Math.min(x, d1.x1)) + 1, 0x2a2a3a, 70);
    litWindows(k, w1, 2, d1.h(d1.x0) - 4, GLASS, 63);
    fin.lips!.push({ x0: d1.x0, x1: d1.x1 - 4, y: (x) => w1.yS(x) - d1.h(x) });
    const fl = d1.h(d1.x0);
    fin.roofRails!.push({ x0: d1.x0, x1: X(t2 ? 82 : 102), n: d1.yN, s: d1.yS, lf: d1.h });
    fin.upper = [{ x0: d1.x0, x1: X(t2 ? 82 : 102), n: d1.yN, s: d1.yS, lf: d1.h }];
    k.occupyTop(fl, X(t2 ? 55 : 62), X(t2 ? 62 : 70), dTop(X(60)) + 2, dTop(X(60)) + 10);
    if (t2) {
      k.cushionBlock(X(42), X(54), dTop(X(48)) + 3, dTop(X(48)) + 6, 2, fl, 5, cushA);
      helm = { x: X(72), y: d1.yS(X(72)) - 2, lift: fl };
      k.captainChair(X(64), helm.y - 1, fl);
      k.console_(X(75), X(80), helm.y - 2, 5, fl);
      k.wheel(X(74), helm.y, fl + 8);
      fin.rigDraw = () => k.radar(X(58), k.P(X(58), dTop(X(58)) + 5, fl), 14);
      fin.mast = { x: X(53), y: k.P(X(58), dTop(X(58)) + 5, fl + 18) };
      fin.uw = [4, 30, 60, 90];
      fin.wreath = [X(46), w1.yS(X(46)) - 6];
    } else {
      // 뒤쪽 하드톱 (기둥 넷 위 지붕) + 아래 소파
      k.cushionBlock(X(54), X(72), dTop(X(60)) + 3, dTop(X(60)) + 6, 2, fl, 5, cushA);
      k.cushionBlock(X(54), X(56), dTop(X(60)) + 7, d1.yS(X(56)) - 4, 2, fl, 3, cushA);
      helm = { x: X(92), y: d1.yS(X(92)) - 2, lift: fl };
      k.captainChair(X(84), helm.y - 1, fl);
      k.console_(X(95), X(100), helm.y - 2, 5, fl);
      k.wheel(X(94), helm.y, fl + 8);
      const ht0 = X(52);
      const ht1 = X(76);
      k.occupyTop(fl, ht0, ht0 + 2, d1.yN(ht0), d1.yS(ht0));
      k.occupyTop(fl, ht1 - 2, ht1, d1.yN(ht1), d1.yS(ht1));
      k.struct(
        k.ws({ x0: ht0, x1: ht1, yN: (x: number) => d1.yN(x) + 2, yS: (x: number) => d1.yS(x) - 4, h: k.flat(14), base: d1.h }),
        (x, yd, n, so) => (yd === so ? st.roof[0] : yd === n ? st.roof[2] : st.roof[1]),
        (x, kk, hh) => ((x === ht0 + 1 || x === ht1 - 1) && kk > 0 ? STEEL[kk === hh - 1 ? 3 : 1] : kk === 0 ? st.wall[2] : null),
        true,
        false,
      );
      fin.rigDraw = () => k.radar(X(66), k.P(X(66), dTop(X(66)) + 6, fl + 14), 10);
      fin.mast = { x: X(62), y: k.P(X(66), dTop(X(66)) + 6, fl + 28) };
      fin.uw = [4, 36, 76, 110];
      fin.wreath = [X(56), w1.yS(X(56)) - 6];
    }
  }
  return finishKit(k, fin, helm, opts, cat.netEnd - 2);
}

// ══ 4 익스페디션 트롤러 ══
const TRAWLER_STYLE: Style = {
  metal: STEEL,
  wall: [0xf6f6f2, 0xe6e6e0, 0xcacbc6, 0xa6a8a6],
  roof: [0xeeeeea, 0xd6d7d4, 0xb2b4b2],
  cush: [0xe0d8bc, 0xc4bb9a, 0x8e8668],
  captain: [0x6a8ac0, 0x3a5a98, 0x243c6a],
};
const TRAWLER_GEO: Record<YachtTier, Geo> = {
  1: { L: 108, D: 32, S: 17, rig: 40, sternR: 3, bowStart: 0.6, bowExp: 1.6, sheer: 8, sheerStart: 0.35, rake: 3, rakeExp: 0.75 },
  2: { L: 148, D: 40, S: 21, rig: 52, sternR: 3, bowStart: 0.6, bowExp: 1.6, sheer: 10, sheerStart: 0.35, rake: 3, rakeExp: 0.75 },
  3: { L: 178, D: 46, S: 22, rig: 56, sternR: 3, bowStart: 0.6, bowExp: 1.6, sheer: 12, sheerStart: 0.35, rake: 3, rakeExp: 0.75 },
};
function drawTrawler(tier: YachtTier, opts: YachtOpts): YachtArt {
  const k = makeKit(tier, "trawler", TRAWLER_GEO[tier], TRAWLER_STYLE, opts);
  const { X, HC, AC, hull, cyI, dTop, dBot, OX, st, L } = k;
  const matte = mix(HC[1], HC[0], 0.45);
  const portR = 5;
  k.side((x, y, r, fb, t) => {
    if (r <= 1) return r === 0 ? RUBBER[0] : RUBBER[1];
    if (fb === 0) return AC[3];
    if (fb <= 2) return fb === 2 ? AC[0] : AC[1];
    if (fb === 3) return HC[2];
    if (r === 2) return matte;
    let c = HC[1];
    // 녹물 줄 (둥근 창 아래로 희미하게)
    if (r > portR + 1 && (x - OX - 6) % 12 === 0 && hash(x, 4, 17) < 0.7 && r < portR + 6) c = mix(HC[1], HC[3], 0.25);
    if (t > 0.9) c = mix(c, HC[2], 0.35);
    return c;
  });
  // 둥근 창 (선체 옆 — 쇠 테)
  for (let lx = 12; lx < L - 18; lx += 12) {
    const x = X(lx);
    const y = dBot(x) + portR;
    hull.rect(x - 1, y - 1, 3, 3, STEEL[1]);
    hull.set(x - 1, y - 1, STEEL[0]);
    hull.set(x + 1, y + 1, STEEL[3]);
    hull.set(x, y, GLASS[1]);
    k.lit.set(x, y, WIN_LIT[0]);
    k.lights.push({ x, y, c: WIN_LIT[1], r: 4 });
  }
  k.deck((x, y, edge, top) => {
    const lx = x - OX;
    if (edge) return y === top ? 0x6a737c : 0x8a939c;
    if (lx <= 1) return (y >> 1) % 2 ? 0xf2c230 : 0x2a2c30;
    if (lx % 24 === 0) return 0x737c86;
    if (y === top + 1) return 0x7e8790;
    const d = (x % 4 === 0 && y % 2 === 0) || (x % 4 === 2 && y % 2 === 1);
    const ds = (x % 4 === 1 && y % 2 === 0) || (x % 4 === 3 && y % 2 === 1);
    return d ? 0xb4bcc4 : ds ? 0x868f98 : 0x9aa3ab;
  });
  k.snap();
  /** 조타실 (앞 창이 앞으로 기운 — 뒤집힌 기울기) */
  const house = (dE: Deck1, rr: number, winK0: number, winK1: number, ports: boolean) => {
    const d = k.ws(dE);
    k.struct(
      d,
      (x, yd, n, so) => (yd === so ? st.roof[0] : yd === n || x === d.x1 ? st.roof[2] : yd === n + 1 ? mix(st.roof[1], st.roof[2], 0.5) : st.roof[1]),
      (x, kk, hh) => {
        const cut = x > d.x1 - rr ? Math.round(((x - (d.x1 - rr)) / rr) * (hh - 2)) : 0;
        if (kk > hh - 1 - cut) return null;
        if (kk === 0) return st.wall[2];
        if (kk === hh - 1) return st.wall[3];
        if (kk === 1) return AC[1];
        if (kk >= winK0 && kk <= winK1) return (x - d.x0) % 6 === 0 ? st.wall[2] : kk === winK0 ? GLASS[2] : (x + kk) % 9 === 0 ? GLASS[3] : GLASS[0];
        if (ports && kk === winK1 + 3 && (x - d.x0) % 8 === 4) return GLASS[1];
        if (ports && kk === winK1 + 3 && (x - d.x0) % 8 >= 3 && (x - d.x0) % 8 <= 5) return STEEL[1];
        return x >= d.x1 - rr - 1 ? st.wall[2] : st.wall[1];
      },
    );
    for (let x = d.x0; x <= d.x1 + 2; x++) {
      const xx = Math.min(x, d.x1);
      blend(hull, x, d.yS(xx) - d.base(xx) + 1, 0x1a1a1a, 80);
    }
    litWindows(k, d, winK0, winK1, GLASS, 33 + d.x0);
  };
  /** 크레인 (주황 받침 + 팔 + 쇠줄 고리) — rig */
  const crane = (lx: number, yd: number, len: number) => {
    const x = X(lx);
    k.struct(k.ws({ x0: x, x1: x + 3, yN: k.flat(yd - 2), yS: k.flat(yd + 1), h: k.flat(7) }), (xx, y, n, so) => (y === so ? AC[0] : AC[1]), (xx, kk) => (kk === 6 ? AC[3] : xx === x + 3 ? AC[2] : AC[1]));
    const ys = k.sp(x, yd - 2, yd + 1)[1];
    return () => {
      const bx = x + 1;
      const by = ys - 7 - 3;
      line(k.rig, bx, by, bx + len, by - Math.round(len * 0.6), AC[1]);
      line(k.rig, bx, by + 1, bx + len, by - Math.round(len * 0.6) + 1, AC[2]);
      k.rig.rect(bx - 1, by - 1, 3, 3, AC[2]);
    };
  };
  const helipad = (cx: number, cy0: number, lf: number, rx: number, ry: number) => {
    const cy = k.R(cx, cy0);
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        const r = Math.hypot(x / rx, y / ry);
        if (r > 1) continue;
        const sx = cx + x;
        const sy = cy + y - lf;
        hull.set(sx, sy, r > 0.86 ? 0xf2c230 : r > 0.8 ? 0x3a3e44 : 0x4a4f56);
      }
    // H (좌우 대칭)
    const hx = cx;
    const hy = cy - lf;
    for (let y = -3; y <= 3; y++) {
      hull.set(hx - 3, hy + y, 0xffffff);
      hull.set(hx + 3, hy + y, 0xffffff);
    }
    hull.hline(hx - 2, hx + 2, hy, 0xffffff);
  };
  const mast = (mx: number, baseY: number, hgt: number) => {
    k.rig.vline(mx, baseY - hgt, baseY, st.wall[1]);
    k.rig.vline(mx + 1, baseY - hgt, baseY, st.wall[2]);
    const cy = baseY - Math.round(hgt * 0.6);
    k.rig.hline(mx - 7, mx + 8, cy, st.wall[0]);
    k.rig.hline(mx - 7, mx + 8, cy + 1, 0x3a3e44);
    k.rig.hline(mx - 3, mx + 4, baseY - hgt + 3, st.wall[1]);
    k.rig.rect(mx - 1, baseY - hgt - 3, 4, 3, st.wall[0]);
    k.rig.hline(mx - 1, mx + 2, baseY - hgt - 3, 0xffffff);
    k.rig.set(mx, baseY - Math.round(hgt * 0.3), AC[1]);
    k.rig.set(mx + 1, baseY - Math.round(hgt * 0.3), AC[1]);
    return { x: mx, y: baseY - hgt - 4 };
  };
  const ORANGE_TUBE: readonly Color[] = [ORANGE[0], ORANGE[2]];
  const fin: Fin = { rail: "bulwark", railFrom: 2, mast: { x: 0, y: 0 }, uw: [], flag: { x: X(2), y0: k.P(X(2), cyI, 20), y1: k.P(X(2), cyI, 4) }, lips: [] };
  let helm = { x: 0, y: 0, lift: 0 };
  const rigs: (() => void)[] = [];
  if (tier === 1) {
    const wh = layer(k, 58, 86, { yS: cyI + 7, h: 18 });
    house(wh, 6, 3, 8, false);
    const whw = k.ws(wh);
    k.tender(X(60), wh.yN(X(60)) + 3, 18, 13, ORANGE_TUBE, 0x2a2c30);
    helm = { x: X(50), y: cyI + 3, lift: 0 };
    k.captainChair(X(42), helm.y - 1, 0);
    k.console_(X(53), X(57), helm.y - 1, 7, 0, st.wall);
    k.wheel(X(52), helm.y, 9);
    rigs.push(crane(4, dTop(X(4)) + 4, 14));
    const mb = { x: 0, y: 0 };
    rigs.push(() => Object.assign(mb, mast(X(80), k.P(X(80), wh.yN(X(80)) + 4, 18), 16)));
    fin.mast = { x: X(80), y: k.P(X(80), wh.yN(X(80)) + 4, 38) };
    fin.lips!.push({ x0: wh.x0, x1: wh.x1 - 6, y: (x) => whw.yS(x) - wh.h(x) });
    fin.wreath = [X(64), cyI + 2 - wh.yS(X(64)) + whw.yS(X(64))];
    fin.uw = [6, 40, 80];
  } else {
    const t2 = tier === 2;
    const dh = layer(k, t2 ? 50 : 62, t2 ? 122 : 150, { yS: cyI + (t2 ? 10 : 11), h: 15 });
    house(dh, 4, 3, 6, true);
    const wh = layer(k, t2 ? 86 : 100, t2 ? 122 : 150, { under: dh, inset: 3, yS: 0, h: 14 });
    house(wh, t2 ? 6 : 7, 3, 8, false);
    const lf = 15;
    const dhw = k.ws(dh);
    const whw = k.ws(wh);
    k.tender(dh.x0 + 3, dh.yN(dh.x0 + 3) + 3, lf, 14, ORANGE_TUBE, 0x2a2c30);
    k.occupyTop(lf, dh.x0, dh.x0 + 18, dh.yN(dh.x0 + 3) + 2, dh.yN(dh.x0 + 3) + 10);
    fin.upper = [{ x0: dh.x0, x1: wh.x0 - 1, n: dh.yN, s: dh.yS, lf: dh.h }];
    const hx = t2 ? 76 : 90;
    helm = { x: X(hx), y: dh.yS(X(hx)) - 2, lift: lf };
    k.captainChair(X(hx - 8), helm.y - 1, lf);
    k.console_(X(hx + 3), X(hx + 8), helm.y - 2, 5, lf, st.wall);
    k.wheel(X(hx + 2), helm.y, lf + 8);
    const top = lf + 14;
    if (!t2) helipad(X(124), Math.round((wh.yN(X(124)) + wh.yS(X(124))) / 2), top, 13, 9);
    else k.tender(X(92), wh.yN(X(92)) + 3, top, 12, ORANGE_TUBE, 0x2a2c30);
    rigs.push(crane(4, dTop(X(4)) + 4, t2 ? 18 : 22));
    const mx = X(t2 ? 114 : 144);
    const mby = k.P(mx, wh.yN(mx) + 4, top);
    rigs.push(() => mast(mx, mby, t2 ? 18 : 20));
    fin.mast = { x: mx, y: mby - (t2 ? 22 : 24) };
    fin.roofRails = [{ x0: dh.x0, x1: wh.x0, n: dh.yN, s: dh.yS, lf: dh.h }];
    fin.lips!.push({ x0: dh.x0, x1: dh.x1 - 5, y: (x) => dhw.yS(x) - dh.h(x) }, { x0: wh.x0, x1: wh.x1 - 7, y: (x) => whw.yS(x) - wh.h(x) - wh.base(x) });
    fin.wreath = [dh.x0 + 10, dhw.yS(dh.x0) - 6];
    fin.uw = t2 ? [6, 44, 88, 120] : [6, 50, 100, 146];
  }
  fin.rigDraw = () => rigs.forEach((f) => f());
  return finishKit(k, fin, helm, opts);
}

// ══ 5 네온 파티 보트 (폰툰) ══
const PARTY_STYLE: Style = {
  metal: STEEL,
  wall: [0xffffff, 0xf2f4f6, 0xd8dde2, 0xb2b8c0],
  roof: [0xdaf4f4, 0xc4e8ea, 0x9ccfd4],
  cush: [0xffffff, 0xeef0f4, 0xb8c0cc],
  captain: [0x5a5e6a, 0x33363e, 0x1d1f24],
};
const PARTY_GEO: Record<YachtTier, Geo> = {
  1: { L: 108, D: 34, S: 15, rig: 40, sternR: 4, bowStart: 0.86, bowExp: 2, bowTip: 0.55, sheer: 1, rake: 16, rakeExp: 0.5 },
  2: { L: 148, D: 42, S: 18, rig: 54, sternR: 4, bowStart: 0.88, bowExp: 2, bowTip: 0.55, sheer: 1, rake: 18, rakeExp: 0.5 },
  3: { L: 178, D: 48, S: 19, rig: 60, sternR: 5, bowStart: 0.88, bowExp: 2, bowTip: 0.55, sheer: 1, rake: 19, rakeExp: 0.5 },
};
function drawParty(tier: YachtTier, opts: YachtOpts): YachtArt {
  const k = makeKit(tier, "party", PARTY_GEO[tier], PARTY_STYLE, opts);
  const { X, HC, AC, hull, cyI, dTop, st, D } = k;
  const N2: Color = near(AC[1], NEON2) ? 0xffe04a : NEON2;
  const cushN: readonly Color[] = [mix(AC[0], 0xffffff, 0.6), mix(AC[1], 0xffffff, 0.45), AC[2]];
  k.side((x, y, r, fb, t, sideH) => {
    if (r === 0) return HC[0];
    if (r <= 2) return HC[1];
    if (r === 3) {
      k.lit.set(x, y, AC[0], 230);
      return AC[1];
    }
    if (r === 4) return 0x2a3440;
    if (fb === 0) return 0x6a7480;
    const u = (r - 5) / Math.max(1, sideH - 5);
    return u < 0.2 ? 0xf4f6f8 : u < 0.45 ? 0xdde2e7 : u < 0.7 ? 0xc0c8d0 : 0x97a1ab;
  });
  k.deck((x, y, edge, top, bot) => {
    if (edge) return y === top ? 0xc8dcdc : 0xffffff;
    if (y === top + 1) return 0xc6dede;
    if (y === top + 3 || y === bot - 3) {
      k.lit.set(x, y, AC[0], 200);
      return AC[1];
    }
    if ((y === top + 5 || y === bot - 5) && x % 3 !== 0) {
      k.lit.set(x, y, N2, 150);
      return mix(N2, 0xffffff, 0.35);
    }
    if ((y - cyI + 99) % 4 === 0) return 0xcfe8e6;
    return (x + y) % 9 === 0 ? 0xd6eeec : 0xe2f4f2;
  });
  k.snap();
  /** 줄무늬 캐노피 (기둥 넷 위 천 지붕 — 가장자리 술 · 밤엔 네온 테) */
  const canopy = (x0: number, x1: number, nE: (x: number) => number, sE: (x: number) => number, h: number, base: (x: number) => number) => {
    const { yS: s } = k.ws({ yN: nE, yS: sE });
    k.struct(
      k.ws({ x0, x1, yN: nE, yS: sE, h: k.flat(h), base }),
      (x, yd, nn, so) => (yd === so ? AC[2] : yd === nn ? mix(AC[1], 0x000000, 0.2) : ((yd - nn) >> 2) % 2 ? mix(AC[0], 0xffffff, 0.35) : 0xffffff),
      (x, kk, hh) => {
        if (kk === 0) return (x - x0) % 2 ? AC[1] : null;
        if ((x === x0 + 1 || x === x1 - 1) && kk > 0) return kk === hh - 1 ? STEEL[3] : STEEL[1];
        return null;
      },
      true,
      false,
    );
    for (let x = x0; x <= x1; x++) {
      const y = s(x) - h - base(x);
      k.lit.set(x, y + 1, (x - x0) % 2 ? AC[0] : N2, 200);
    }
  };
  /** DJ 부스 (짙은 상자 · 턴테이블 둘 · 네온 줄) */
  const dj = (x0: number, soE: number, base: number) => {
    k.occupyTop(base, x0 - 4, x0 + 13, soE - 5, soE + 1);
    const so = k.sp(x0, soE - 4, soE)[1];
    k.struct(
      { x0, x1: x0 + 9, yN: k.flat(so - 4), yS: k.flat(so), h: k.flat(6), base: k.flat(base) },
      (x, yd, n, s) => (yd === s ? 0x4a4e5a : 0x2a2d34),
      (x, kk, hh) => (kk === 2 ? (x % 2 ? AC[1] : N2) : kk === hh - 1 ? 0x15161a : 0x24272d),
      false,
    );
    for (const cx of [x0 + 2, x0 + 7]) {
      const cy = so - 2 - 6 - base;
      hull.rect(cx - 1, cy - 1, 3, 2, 0x8a909c);
      hull.set(cx, cy - 1, 0xd8dde4);
    }
    for (let x = x0; x <= x0 + 9; x++) k.lit.set(x, so - 6 + 2 + 1 - base + 1, x % 2 ? AC[0] : N2, 220);
    // 스피커 둘 (양 끝 높은 검은 상자)
    for (const sx of [x0 - 3, x0 + 11])
      k.struct({ x0: sx, x1: sx + 1, yN: k.flat(so - 3), yS: k.flat(so - 1), h: k.flat(10), base: k.flat(base) }, () => 0x3a3e46, (x, kk) => (kk === 3 || kk === 7 ? 0x5a606a : 0x1e2026), false);
  };
  /** 춤판 (색 타일 — 밤에 빛남) */
  const dance = (x0: number, x1: number, nE: number, sE: number, lf: number) => {
    k.occupyTop(lf, x0, x1, nE, sE);
    const [n, s] = k.sp(x0, nE, sE);
    const cols = [AC[1], N2, 0xffe04a, 0xffffff];
    for (let x = x0; x <= x1; x++)
      for (let yd = n; yd <= s; yd++) {
        const c = cols[(Math.floor((x - x0) / 4) + Math.floor((yd - n) / 3)) % 4];
        const edge = (x - x0) % 4 === 3 || (yd - n) % 3 === 2;
        hull.set(x, yd - lf, edge ? mix(c, 0x000000, 0.25) : mix(c, 0xffffff, 0.15));
        if (!edge) k.lit.set(x, yd - lf, c, 150);
      }
  };
  /** 춤판 네 귀 전구 기둥 + 걸친 전구줄 (점 — 사람 가리지 않게) */
  const lightPoles = (x0: number, x1: number, nE: number, soE: number, lf: number) => {
    const [n, so] = k.sp(x0, nE, soE);
    const ph = 16;
    const corners: [number, number][] = [
      [x0, n],
      [x1, n],
      [x0, so],
      [x1, so],
    ];
    for (const [px, pyd] of corners) k.hull.vline(px, pyd - lf - ph, pyd - lf - 1, STEEL[2]);
    const cols = [AC[1], N2, 0xffe04a, 0xffffff];
    const str = (ax: number, ay: number, bx: number, by: number, seed: number) => {
      const nn = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (let i = 0; i <= nn; i++) {
        const x = Math.round(ax + ((bx - ax) * i) / nn);
        const y = Math.round(ay + ((by - ay) * i) / nn + Math.sin((i / nn) * Math.PI) * 3);
        if (i % 4 === 2) {
          const c = cols[(i / 4 + seed) & 3];
          k.hull.set(x, y, c);
          k.lit.set(x, y, c);
          k.bulbs.push([x, y, c]);
        } else blend(k.hull, x, y, 0x3a3e46, 150);
      }
    };
    str(x0, n - lf - ph, x1, n - lf - ph, 0);
    str(x0, so - lf - ph, x1, so - lf - ph, 1);
    // 대각 줄 (동쪽 그림: 고물 북 → 뱃머리 남 — 돌린 배에선 고물 남 → 뱃머리 북)
    str(x0, (k.west ? so : n) - lf - ph, x1, (k.west ? n : so) - lf - ph, 2);
    k.occupyTop(lf, x0 - 1, x0 + 1, nE - 1, soE + 1);
    k.occupyTop(lf, x1 - 1, x1 + 1, nE - 1, soE + 1);
  };
  const fin: Fin = { rail: "panel", railFrom: 2, mast: { x: 0, y: 0 }, uw: [], flag: { x: X(2), y0: k.P(X(2), cyI, 22), y1: k.P(X(2), cyI, 4) }, lips: [], neon: true };
  let helm = { x: 0, y: 0, lift: 0 };
  const cw = Math.round(D / 2) - 4;
  if (tier === 1) {
    canopy(X(28), X(62), (x) => dTop(x) + 3, () => cyI + 2, 24, () => 0);
    k.cushionBlock(X(28), X(60), dTop(X(30)) + 2, dTop(X(30)) + 5, 2, 0, 5, cushN);
    helm = { x: X(74), y: cyI + 4, lift: 0 };
    k.captainChair(X(66), helm.y - 1, 0);
    k.console_(X(78), X(84), helm.y - 2, 7, 0);
    k.wheel(X(77), helm.y, 9);
    // 앞 U자 소파
    k.cushionBlock(X(90), X(100), cyI - cw + 1, cyI - cw + 4, 2, 0, 4, cushN);
    k.cushionBlock(X(90), X(100), cyI + cw - 5, cyI + cw - 2, 2, 0, 4, cushN);
    k.cushionBlock(X(99), X(101), cyI - cw + 5, cyI + cw - 6, 2, 0, 3, cushN);
    fin.mast = { x: X(45), y: k.P(X(45), dTop(X(45)) + 3, 28) };
    fin.uw = [4, 50, 96];
    fin.wreath = [X(80), k.P(X(80), helm.y, 4)];
  } else {
    const t2 = tier === 2;
    const d1 = layer(k, t2 ? 44 : 50, t2 ? 116 : 142, { yS: cyI + (t2 ? 10 : 11), h: t2 ? 15 : 16, rakeFrom: t2 ? 112 : 138, rakeTo: 12 });
    const w1 = k.ws(d1);
    const lf = d1.h(d1.x0);
    k.struct(
      w1,
      (x, yd, n, so) => (yd === so ? 0xffffff : yd === n || x === d1.x1 ? st.roof[2] : yd === n + 1 ? mix(st.roof[1], st.roof[2], 0.5) : st.roof[1]),
      (x, kk, hh) => {
        if (kk === 0) return st.wall[2];
        if (kk === 1) return AC[1];
        if (kk === hh - 1) return st.wall[3];
        if (kk === hh - 2) return N2;
        if (x >= d1.x1 - 1) return st.wall[2];
        if (kk >= 3 && kk <= hh - 4) return (x - d1.x0) % 9 === 0 ? st.wall[1] : kk === 3 ? GLASS[2] : (x + kk) % 11 === 0 ? GLASS[3] : GLASS[1];
        return st.wall[1];
      },
    );
    for (let x = d1.x0; x <= d1.x1; x++) {
      k.lit.set(x, w1.yS(x) - d1.h(x) + 2, AC[0], 230);
      k.lit.set(x, w1.yS(x) - 1, N2, 200);
    }
    litWindows(k, w1, 3, d1.h(d1.x0) - 4, GLASS, 21);
    fin.lips!.push({ x0: d1.x0, x1: d1.x1 - 4, y: (x) => w1.yS(x) - d1.h(x) });
    fin.roofRails = [{ x0: d1.x0, x1: d1.x1 - 2, n: d1.yN, s: d1.yS, lf: d1.h }];
    fin.upper = [{ x0: d1.x0, x1: X(t2 ? 112 : 138), n: d1.yN, s: d1.yS, lf: d1.h }];
    const dn0 = d1.yN(d1.x0) + 3;
    const ds0 = d1.yS(d1.x0) - 3;
    if (t2) {
      dance(X(50), X(78), dn0, ds0, lf);
      lightPoles(X(48), X(80), dn0, ds0, lf);
      dj(X(86), cyI + 2, lf);
      helm = { x: X(102), y: d1.yS(X(102)) - 2, lift: lf };
      k.captainChair(X(95), helm.y - 1, lf);
      k.console_(X(106), X(111), helm.y - 2, 5, lf);
      k.wheel(X(105), helm.y, lf + 8);
      fin.mast = { x: X(64), y: k.P(X(64), d1.yN(X(64)) + 2, lf + 24) };
      fin.uw = [4, 40, 80, 120];
    } else {
      jacuzzi(k, X(60), cyI - 3, lf, 8, 6);
      dance(X(72), X(104), dn0, ds0, lf);
      lightPoles(X(70), X(106), dn0, ds0, lf);
      dj(X(110), cyI + 2, lf);
      helm = { x: X(130), y: d1.yS(X(130)) - 2, lift: lf };
      k.captainChair(X(123), helm.y - 1, lf);
      k.console_(X(133), X(137), helm.y - 2, 5, lf);
      k.wheel(X(132), helm.y, lf + 8);
      fin.mast = { x: X(88), y: k.P(X(88), d1.yN(X(88)) + 2, lf + 26) };
      fin.uw = [4, 44, 90, 136, 170];
    }
    fin.wreath = [d1.x0 + 8, w1.yS(d1.x0) - 7];
  }
  return finishKit(k, fin, helm, opts);
}

// ══ 12/13 운영자 어업지도단속선 (단속정 — 1단계 한 장) ══
// 운영자 확정 시안 (~/Desktop/목요일작업/운영자항공모함_1213 · 3D 도트 모형 patrol.py와 같은 자리): 흰 선체 · 남색 고무 띠·흘수 띠 · 뱃머리 쪽 남색·주황 사선 띠 ·
// 고물 쪽 옆구리 「단속」 글씨 · 조타실(남색 창 띠 · 주황·남색 띠) · 지붕 경광등(빨강·파랑)·서치라이트·확성기·레이더 마스트 · 앞 갑판 물대포 · 고물 조명탄 통.
// 실제 기관 표지·로고는 넣지 않는다 (글씨는 「단속」만). 돌기 그림은 scripts/yacht-turn models2 build_patrol (같은 자리·색).
const PATROL_STYLE: Style = {
  metal: STEEL,
  wall: [0xffffff, 0xf4f6f8, 0xdde2e8, 0xb4bcc6],
  roof: [0xffffff, 0xeef1f4, 0xcfd5dc],
  cush: [0xf4f6f8, 0xdde2e8, 0x9aa4b0],
  captain: [0x3a5aa8, 0x22397a, 0x182a5c],
};
/** 3D 모형(scripts/yacht-turn boats.py GEO patrol)과 같은 숫자 */
export const PATROL_GEO: Geo = { L: 112, D: 30, S: 16, rig: 46, bowStart: 0.58, bowExp: 1.5, sheer: 6, sheerStart: 0.5, rake: 20, rakeExp: 0.7 };
/** 단속정 자리 (길이 lx — 3D 모형과 같다): 조타실 · 키 · 물대포 끝 · 조명탄 통 */
export const PATROL_PARTS = { cab0: 34, cab1: 77, cabH: 15, helm: 26, gunLx: 64, nozzleLx: 76, nozzleH: 19, flareLx: 10 } as const;
const P_NAVY = [0x3a5aa8, 0x22397a, 0x182a5c, 0x0f1c40] as const;
const P_ORNG = [0xffb070, 0xf47a22, 0xc85a14, 0x8a3c10] as const;
/** 「단속」 (Galmuri9 · 19×9) */
const PATROL_TXT = [
  "#####..#......#....",
  "#......#.....#.#...",
  "#......##..##...##.",
  "#......#......#....",
  "#####..#..#########",
  ".......#...........",
  ".#.........#######.",
  ".#...............#.",
  ".#######.........#.",
];
function drawPatrol(opts: YachtOpts): YachtArt {
  const k = makeKit(1, "patrol", PATROL_GEO, PATROL_STYLE, opts);
  const { X, HC, hull, rig, cyI, st, OX, lit, lights } = k;
  const T0 = 9;
  const TW = PATROL_TXT[0].length;
  k.side((x, y, r, fb, t) => {
    const lx = x - OX;
    if (r === 0) return P_NAVY[1];
    if (r === 1) return P_NAVY[2];
    if (fb === 0) return P_NAVY[3];
    if (fb === 1) return P_NAVY[2];
    // 「단속」 (서쪽 그림은 장면이 좌우를 뒤집으니 거꾸로 써 둔다 — 뒤집혀 바로 읽힌다)
    if (r >= 2 && r < 2 + PATROL_TXT.length) {
      const tx = k.west ? T0 + TW - 1 - lx : lx - T0;
      if (tx >= 0 && tx < TW && PATROL_TXT[r - 2][tx] === "#") return P_NAVY[1];
    }
    // 사선 띠 「/」 (뱃머리 쪽 — 위가 앞): 남색 넓게 · 주황 좁게
    const sv = lx - 0.8 * fb;
    if (sv >= 60 && sv < 71) return sv < 61 ? P_NAVY[0] : P_NAVY[1];
    if (sv >= 73 && sv < 77) return P_ORNG[1];
    let c = HC[1];
    if (r === 2) c = HC[0];
    if (t > 0.9) c = mix(HC[1], HC[2], 0.35);
    return c;
  });
  k.deck((x, y, edge, top) => {
    const lx = x - OX;
    if (edge) return y === top ? 0x8e98a4 : 0xffffff;
    if (lx <= 1) return 0x6a7480;
    if (y === top + 1) return 0xa8b2bc;
    const d = (x % 4 === 0 && y % 2 === 0) || (x % 4 === 2 && y % 2 === 1);
    return d ? 0xc4ccd4 : lx % 16 === 0 ? 0xaab4be : 0xb8c2cc;
  });
  k.snap();
  // ── 조타실 (앞이 비스듬히 낮아진다 · 남색 창 띠 · 주황·남색 띠) ──
  const P = PATROL_PARTS;
  /** 동쪽 갑판 y를 배 가운데 줄(갑판 휨 포함) 기준으로 뒤집은 y (북 ↔ 남 — protocol yachtFlipY와 같은 식) */
  const mir = (x: number, y: number) => 2 * k.CY - 2 * k.lift(x) - y;
  // 12/13 갑판 점검 (운영자 「배 안에서 수영 모드가 켜진다 · 조타실에 낀다」): 조타실을 남쪽 뱃전에 붙이고 걷는 통로·낚시 자리는 북쪽에 둔다.
  //  정박 칸(10번)은 늘 뱃머리 서쪽(배를 180° 돌린 모습)이라, 예전처럼 조타실이 북쪽 뱃전에 붙어 있으면 통로·낚시 자리 둘이 조타실 뒤(지붕 밑)로 가
  //  사람이 지붕 속에 낀 것처럼 보였다. 지붕 위 붙이(경광등·서치라이트·레이더·확성기)도 같이 뒤집는다 (물대포는 가운데 줄 그대로)
  const cabN = layer(k, P.cab0, P.cab1, { yS: cyI + 7, h: P.cabH, rakeFrom: 70, rakeTo: 9 });
  const cab: Deck1 = { ...cabN, yN: (x) => mir(x, cabN.yS(x)), yS: (x) => mir(x, cabN.yN(x)) };
  const cw = k.ws(cab);
  k.struct(
    cw,
    (x, yd, n, so) => {
      if (yd === so) return st.roof[0];
      if (yd === n || x === cab.x1) return st.roof[2];
      // 지붕 노란 원 · H (헬기 착륙 표시처럼 — 시안 그대로)
      const cx = X(52);
      const cy = (n + so) / 2;
      const rr = Math.hypot((x - cx) / 8, (yd - cy) / 6);
      if (rr >= 0.82 && rr < 1) return 0xffd23a;
      if ((Math.abs(x - cx) === 2 && Math.abs(yd - cy) <= 3) || (Math.abs(x - cx) < 2 && Math.abs(yd - cy) < 0.6)) return 0xffd23a;
      return st.roof[1];
    },
    (x, kk, hh) => {
      if (kk === 0) return st.wall[2];
      if (kk === hh - 1) return st.wall[3];
      if (kk >= 2 && kk <= 5) return (x - cab.x0) % 8 === 0 ? st.wall[1] : (x + kk) % 9 === 0 ? NAVY_GLASS[3] : kk === 2 ? NAVY_GLASS[2] : NAVY_GLASS[1];
      if (kk === 7) return P_ORNG[1];
      if (kk === 8) return P_NAVY[1];
      return x >= cab.x1 - 4 ? st.wall[2] : st.wall[1];
    },
  );
  for (let x = cab.x0; x <= cab.x1 + 2; x++) {
    const xx = Math.min(x, cab.x1);
    blend(hull, x, cw.yS(xx) - cab.h(xx) + 1, 0x1a1a1a, 70);
  }
  // 12/13 갑판 점검: 조타실 앞·뒤 끝 벽 곁 4px는 통로 줄(북쪽)만 걷는다 — 고물 갑판·앞 갑판에서 벽으로 걸어도 몸이 조타실 모서리에 묻히지 않게
  for (const [a0, a1, edge] of [
    [cab.x0 - 4, cab.x0 - 1, cab.x0],
    [cab.x1 + 1, cab.x1 + 4, cab.x1],
  ] as const)
    for (let x = a0; x <= a1; x++) {
      // 걷기만 막는다 (가구 칸·낚시 자리 occ는 그대로 — 벽 곁에 가구는 놓을 수 있다)
      const [n, so] = k.sp(x, cab.yN(edge), k.dBot(x));
      for (let y = n; y <= so; y++) k.walkBlock[y * k.W + x] = 2;
    }
  litWindows(k, cw, 2, 5, NAVY_GLASS, 41);
  // 구명환 (조타실 남쪽 벽 — 주황·흰)
  const ringAt = (lx: number) => {
    const cx = X(lx);
    const cy = cw.yS(cx) - 7;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      hull.set(Math.round(cx + Math.cos(ang) * 2.6), Math.round(cy + Math.sin(ang) * 2.6), a % 6 < 3 ? P_ORNG[1] : 0xffffff);
    }
  };
  ringAt(40);
  // 경광등 바 (빨강·파랑 — 지붕 앞쪽) · 밤엔 빛
  const bar = (lx0: number, lx1: number, c: readonly Color[], glow: Color) => {
    const base = (x: number) => cab.h(x);
    k.struct(
      k.ws({ x0: X(lx0), x1: X(lx1), yN: (x) => mir(x, cyI - 1), yS: (x) => mir(x, cyI - 4), h: k.flat(3), base }),
      (x, yd, n, so) => (yd === so ? c[0] : c[1]),
      (x, kk) => (kk === 2 ? c[3] : c[2]),
      false,
      false,
    );
    const lx = Math.round((lx0 + lx1) / 2);
    const y = k.P(X(lx), mir(X(lx), cyI - 2), cab.h(X(lx)) + 3);
    lit.rect(X(lx0), y, lx1 - lx0 + 1, 2, glow);
    lights.push({ x: X(lx), y, c: glow, r: 16 });
  };
  bar(46, 49, [0x8ab8ff, 0x2a6ae8, 0x1a4ab0, 0x0a2a70], 0x6aa8ff);
  bar(56, 59, [0xff8a8a, 0xe82a2a, 0xb01a1a, 0x700a0a], 0xff6a6a);
  // 서치라이트 (지붕 앞 끝 남쪽 — 둥근 통 + 노란 렌즈)
  {
    const sx = X(70);
    const sy = k.P(sx, mir(sx, cyI + 3), cab.h(sx) + 4);
    hull.rect(sx, sy, 4, 3, 0xb8c2cc);
    hull.hline(sx, sx + 3, sy, 0xd6dce2);
    hull.vline(sx + 4, sy, sy + 2, 0xfff4b0);
    hull.vline(sx + 1, sy + 3, sy + 4, 0x6a7480);
    lit.vline(sx + 4, sy, sy + 2, 0xfff0a0);
    lights.push({ x: sx + 4, y: sy + 1, c: 0xfff0a0, r: 8 });
  }
  // 레이더 마스트 (rig) · 확성기 · 마스트 꼭대기 노란 등
  const rigs: (() => void)[] = [];
  const mx = X(37);
  const mBase = k.P(mx, mir(mx, cyI - 2), cab.h(mx));
  rigs.push(() => {
    const top = k.radar(mx, mBase, 17, [0xffffff, 0xe6eaee, 0xb8c2cc, 0x8e98a4]);
    rig.set(top.x, top.y - 1, 0xffd23a);
    lit.set(top.x, top.y - 1, 0xffe070);
    // 안테나 둘
    rig.vline(X(36) - 6, mBase - 22, mBase, 0x3a3e48);
    rig.vline(X(39) + 4, mBase - 12, mBase, 0x3a3e48);
    // 확성기 (지붕 북쪽 기둥 위 — 앞을 보는 흰 나팔)
    const hx = X(62);
    const hy = k.P(hx, mir(hx, cyI - 8), cab.h(hx)) - 9;
    rig.vline(hx, hy + 2, k.P(hx, mir(hx, cyI - 8), cab.h(hx)), STEEL[2]);
    for (let i = 0; i < 7; i++) {
      const r0 = Math.round(0.6 + i * 0.45);
      for (let d = -r0; d <= r0; d++) rig.set(hx + i, hy + d, i === 6 ? P_ORNG[1] : d === -r0 ? 0xffffff : d === r0 ? 0xc8d0d8 : 0xeef1f4);
    }
    rig.vline(hx + 6, hy - 2, hy + 2, P_NAVY[1]);
  });
  // 물대포 (조타실 지붕 앞 — 회색 받침 + 빨간 노즐, 뱃머리를 본다 · 소방정처럼 높이 둬 앞 갑판은 비운다)
  {
    const bx = X(P.gunLx);
    k.struct(
      k.ws({ x0: bx, x1: bx + 3, yN: k.flat(cyI - 1), yS: k.flat(cyI + 2), h: k.flat(3), base: k.flat(cab.h(bx)) }),
      (x, yd, n, so) => (yd === so ? 0xd6dce2 : 0xb8c2cc),
      (x, kk) => (kk === 2 ? 0x6a7480 : 0x96a2ae),
      false,
      false,
    );
    const ny = k.P(bx, cyI + 1, cab.h(bx) + 4);
    const n = P.nozzleLx - P.gunLx - 1;
    for (let i = 0; i < n; i++) {
      const y = ny - Math.floor(i / 4);
      const tip = i === n - 1;
      rig.set(bx + 2 + i, y, tip ? 0x701810 : 0xe83a22);
      rig.set(bx + 2 + i, y + 1, tip ? 0x701810 : 0xb02a18);
      if (!tip) rig.set(bx + 2 + i, y - 1, 0xff8a6a);
    }
  }
  // 조명탄 통 둘 (고물 북쪽 — 주황 통)
  for (const dy of [-11, -8]) {
    const fx = X(P.flareLx);
    k.struct(
      k.ws({ x0: fx, x1: fx + 2, yN: k.flat(cyI + dy - 1), yS: k.flat(cyI + dy), h: k.flat(5) }),
      (x, yd, n, so) => (yd === so ? 0xffa040 : P_ORNG[2]),
      (x, kk) => (kk === 0 ? P_ORNG[0] : kk === 4 ? P_ORNG[3] : x === fx + 2 ? P_ORNG[2] : P_ORNG[1]),
    );
  }
  // 키 (조타실 바로 뒤 — 트롤러 1단계처럼 열린 갑판)
  const helm = { x: X(P.helm), y: cyI + 3, lift: 0 };
  k.captainChair(X(P.helm - 8), helm.y - 1, 0);
  k.console_(X(P.helm + 3), X(P.helm + 7), helm.y - 1, 7, 0, st.wall);
  k.wheel(X(P.helm + 2), helm.y, 9);
  // 낚시 자리: 뱃머리 + 북쪽 통로 둘 (예전 남쪽 통로 자리 lx 46·74를 뒤집은 곳 — 정박(서쪽) 화면에선 앞쪽 뱃전)
  const seatAt = (lx: number): YachtSeat => ({ x: X(lx), y: k.dTop(X(lx)) + 2, facing: "up" });
  const fin: Fin = {
    seats: [{ x: X(104), y: cyI + 1 - k.lift(X(104)), facing: "right" }, seatAt(46), seatAt(74)],
    rail: "rail",
    railFrom: 3,
    mast: { x: mx - 6, y: mBase - 22 },
    uw: [],
    flag: { x: X(2), y0: k.P(X(2), cyI, 24), y1: k.P(X(2), cyI, 4) },
    lips: [{ x0: cab.x0, x1: cab.x1 - 6, y: (x) => cw.yS(x) - cab.h(x) }],
    wreath: [X(60), cw.yS(X(60)) - 8],
    rigDraw: () => rigs.forEach((f) => f()),
  };
  return finishKit(k, fin, helm, opts);
}

// ══ 12/16 1인 쪽배 3안 (나무 쪽배 · 통나무 뗏목 · 돛단 쪽배 — 1단계 한 장씩, protocol DINGHY_DESIGNS) ══
// 운영자 확정 시안 (~/Desktop/목요일작업/조각배_1216 · 3D 도트 모형 skiff.py와 같은 모양·색). 돌기 그림은 scripts/yacht-turn models2 build_skiff·build_lograft·build_sloop (같은 자리·색).
// 갑판 평면(dTop~dBot) = 배 안 바닥 (뗏목은 통나무 윗면). 나무·돛단 쪽배는 뱃전이 바닥보다 DINGHY_RIM 높다:
//  먼 뱃전 안쪽 벽은 선체 층, 가까운 뱃전은 선체 층 + front 층(사람 앞 — 앉은 사람 다리를 가린다). 고물 등불·뗏목 깃발·양동이·노도 사람보다 가까운 쪽이면 front.
// 자리: 낚시 1 (가운데 좌판 · 아래를 봄) · 키 1 (노 젓는 고물 좌판 — 낚시 자리와 10px) · 오르는 곳 고물 끝 · 가구 0.
// 돛은 rig 층 (가운데 줄 — 앉은 사람 뒤: 시안처럼 사람이 돛 앞에 보인다).
/** 3D 모형(scripts/yacht-turn boats.py GEO skiff·lograft·sloop)과 같은 숫자. S = 바닥(뗏목은 통나무 윗면)에서 물까지 */
export const DINGHY_GEO: Record<"skiff" | "lograft" | "sloop", Geo> = {
  skiff: { L: 38, D: 10, S: 3, rig: 22, bowStart: 0.62, bowExp: 1.7, sheer: 3, sheerStart: 0.6, rake: 5, rakeExp: 0.75 },
  lograft: { L: 34, D: 14, S: 3, rig: 22, bowStart: 0.97, bowExp: 1, bowTip: 0.9, sheer: 0, rake: 2, rakeExp: 1 },
  sloop: { L: 38, D: 10, S: 3, rig: 46, bowStart: 0.55, bowExp: 1.6, sheer: 3, sheerStart: 0.55, rake: 5, rakeExp: 0.75 },
};
/** 뱃전 높이 (바닥 위 px — 3D 모형 RIM과 같다) */
export const DINGHY_RIM = 4;
/**
 * 12/17 운영자 「쪽배는 가운데에 앉아서 키 잡는 거고, 낚시도 가운데에서」: 자리는 배 가운데 하나 — 오르는 곳(board) = 키(helm) = 낚시 (키 자리 낚시 YACHT_HELM_SEAT).
 * 쪽배 자리 (길이 lx — 3D 모형과 같다): seat = helm = board 가운데 좌판 · thw 좌판 [앞, 끝] · lamp 등불 [lx, 동쪽 갑판 y 오프셋(cyI 기준), 기둥 높이] ·
 * inside 배 안(바닥) lx 범위 (그 밖은 고물 판·앞 갑판 — 뱃전 높이) · oar 노걸이 lx (나무 쪽배) · mast 돛대 lx (돛단 쪽배 — 가운데 앉은 사람 앞, 돛·붐은 머리 위로)
 * mat 뗏목 짚 방석·판자 깔개 [방석 앞, 방석 끝, 깔개 앞, 깔개 끝]
 */
export const DINGHY_PARTS = {
  skiff: { seat: 17, helm: 17, board: 17, thw: [[16, 18]], lamp: [2, -3, 11], inside: [2, 31], oar: 19 },
  lograft: { seat: 17, helm: 17, board: 17, thw: [], lamp: [3, -4, 10], inside: [0, 33], flag: [31, 5, 16], bucket: [26, -5], mat: [16, 19, 13, 21] },
  sloop: { seat: 17, helm: 17, board: 17, thw: [[16, 18]], lamp: [2, -3, 9], inside: [2, 31], mast: 26 },
} as const;
const DH_STYLE: Style = {
  metal: STEEL,
  wall: [0xe8c08a, 0xc99a62, 0xa8784a, 0x7c5434],
  roof: [0xe8c08a, 0xc99a62, 0xa8784a],
  cush: [0xe8c86a, 0xc8a048, 0xa07830],
  captain: [0xb0845a, 0x8a6240, 0x6a462c],
};
const DH_WOOD = [0xe8c08a, 0xc99a62, 0xa8784a, 0x7c5434] as const; // 니스 판자 (고정 — 돛단 쪽배 바닥·노 자루)
const DH_POST = [0xb0845a, 0x8a6240, 0x6a462c, 0x4a301e] as const; // 기둥·돛대
const DH_IRON = 0x3a3e48;
const DH_GLASS = [0xfff0b8, 0xffd27a] as const;
const DH_LAMP_LIT = 0xffe8a0;
const DH_WATERLINE = 0x2a2c3a;
const DH_CANVAS = [0xfffdf6, 0xf4eedf, 0xdcd2bc, 0xb8ac94] as const;
const DH_STRAW = [0xf4d880, 0xe8c86a, 0xc8a048, 0xa07830] as const;
const DH_PAIL = [0xd0e6f2, 0xb0d0e4, 0x7a9cb4, 0x5a7890] as const;
const DH_ROPE = 0xf0e0b0;
/** 12/17 돛 아래 끝 높이 (가운데 앉은 사람 머리 위 — 붐은 그 한 칸 아래) */
const DH_SAIL_LO = 15;

function drawDinghy(design: "skiff" | "lograft" | "sloop", opts: YachtOpts): YachtArt {
  const G = DINGHY_GEO[design];
  const PT = DINGHY_PARTS[design];
  const k = makeKit(1, design, G, DH_STYLE, opts);
  const { X, HC, AC, hull, lit, lights, OX, L, W, H, cyI, CY, dTop, dBot, half, R, waterAt } = k;
  const raft = design === "lograft";
  const sloop = design === "sloop";
  const RIM = raft ? 0 : DINGHY_RIM;
  /** front 층으로 옮길 칸 — 선체 층에 그린 뒤 finishKit 다음에 그대로 옮긴다 (테두리·눈까지 같게) */
  const toFront = new Set<number>();
  const keep = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < W && y < H) toFront.add(y * W + x);
  };
  const put = (x: number, y: number, c: Color, front: boolean) => {
    hull.set(x, y, c);
    if (front) keep(x, y);
  };
  const helm = { x: X(PT.helm), y: cyI + 1, lift: 0 };
  /** 동쪽 갑판 (x, yE)에 선 것이 이 그림에서 사람 줄(키·낚시 자리)보다 가까운가 → front 층 */
  const nearOf = (x: number, yE: number) => R(x, yE) > R(helm.x, helm.y);
  const [in0, in1] = PT.inside;
  const inside = (lx: number) => lx >= in0 && lx <= in1;

  // ── 바닥 (갑판 평면) ──
  if (!raft) {
    k.deck((x) => (sloop ? (x % 3 ? DH_WOOD[1] : DH_WOOD[2]) : x % 3 ? HC[2] : HC[3]));
  } else {
    // 통나무 다섯 (동쪽 북 → 남 0~4 · 고물·뱃머리 끝이 엇갈림) · 밧줄 두 묶음 · 가운데 판자 깔개
    const OFF = [1, 0, 0, 2, 1];
    const END = [2, 0, 1, 0, 3];
    for (let x = OX; x < OX + L; x++) {
      if (half(x) < 0.5) continue;
      const lx = x - OX;
      const t = dTop(x);
      const b = dBot(x);
      const n = b - t + 1;
      for (let y = t; y <= b; y++) {
        const yE = R(x, y);
        const iE = Math.min(4, Math.floor(((yE - t) * 5) / n));
        if (lx < OFF[iE] || lx > L - 1 - END[iE]) continue;
        // 통 안 자리 (이 그림 위 → 아래: 테 · 밝음 · 바탕 · 그늘)
        const a0 = t + Math.ceil((iE * n) / 5);
        const a1 = t + Math.ceil(((iE + 1) * n) / 5) - 1;
        const [top, bot] = k.west ? [R(x, a1), R(x, a0)] : [a0, a1];
        const q = y - top;
        let c: Color = q === 0 ? HC[3] : q === 1 ? HC[0] : y === bot ? HC[2] : HC[1];
        if (q > 0 && hash(Math.floor(lx / 6) + iE * 7, iE, 71) < 0.3 && y !== bot) c = mix(c, HC[2], 0.35);
        if (lx === OFF[iE] || lx === L - 1 - END[iE]) c = q === 0 ? HC[2] : mix(c, 0xf0d8a8, 0.45);
        if (lx === 5 || lx === 6 || lx === 30 || lx === 31) c = q === 0 ? mix(AC[2], DH_ROPE, 0.4) : mix(AC[1], DH_ROPE, lx % 2 ? 0.55 : 0.7);
        hull.set(x, y, c);
      }
    }
  }
  k.snap();

  // ── 고물 판·앞 갑판 (뱃전 높이 윗면 — 걷지 않는다) · 먼 뱃전 안쪽 벽 ──
  /** 나무 쪽배: 테 · 판자 · 판자 · 옥색 띠 (3D 모형 hull_f r 0~3) · 돛단 쪽배: 빨강 · 흰 · 빨강 · 흰 */
  const wallC = (r: number, x: number): Color => {
    if (sloop) return r === 0 || r === 2 ? AC[1] : r === 3 ? HC[2] : HC[1];
    if (r === 0) return HC[3];
    if (r === 3) return AC[1];
    return r === 1 ? HC[2] : x % 9 === 4 ? HC[2] : HC[1];
  };
  if (!raft)
    for (let x = OX; x < OX + L; x++) {
      if (half(x) < 0.5) continue;
      const lx = x - OX;
      const t = dTop(x);
      const b = dBot(x);
      if (!inside(lx)) {
        for (let y = t - RIM; y <= b - RIM; y++) {
          hull.set(x, y, y === t - RIM ? HC[0] : (y - t) % 2 ? HC[0] : HC[1]);
          k.markTop(x, y);
        }
        k.occupy(x, x, t, b, 2);
        continue;
      }
      hull.set(x, t - RIM, HC[0]);
      k.markTop(x, t - RIM);
      for (let r = 0; r < RIM; r++) hull.set(x, t - RIM + 1 + r, wallC(r, x));
    }
  else for (let x = OX; x < OX + L; x++) if (x - OX < 2 || x - OX > L - 4) k.occupy(x, x, dTop(x), dBot(x), 2);

  // ── 좌판 (바닥 위 2px — 걸어서 지나간다) ──
  const TW = sloop ? DH_WOOD : HC;
  for (const [a, b0] of PT.thw as readonly (readonly [number, number])[])
    for (let x = X(a); x <= X(b0); x++)
      for (let y = dTop(x) - 1; y <= dBot(x) - 3; y++) hull.set(x, y, x === X(b0) || y === dTop(x) - 1 ? TW[1] : TW[0]);

  // ── 뗏목: 판자 깔개 · 짚 방석 (앉는 자리) ──
  if (raft) {
    const y0 = Math.round(CY - 3.5);
    const y1 = Math.round(CY + 3.5);
    const [ma, mb, pa, pb] = "mat" in PT ? PT.mat : [16, 19, 13, 21];
    for (let x = X(pa); x <= X(pb); x++)
      for (let y = y0; y <= y1; y++) hull.set(x, y, (x - OX) % 4 === 0 ? DH_WOOD[2] : y === y0 ? DH_WOOD[0] : DH_WOOD[1]);
    const m0 = Math.round(CY - 1.5);
    const m1 = Math.round(CY + 1.5);
    for (let x = X(ma); x <= X(mb); x++) {
      for (let y = m0 - 1; y <= m1 - 1; y++) hull.set(x, y, y === m0 - 1 ? DH_STRAW[0] : (x + y) % 3 === 0 ? DH_STRAW[2] : DH_STRAW[1]);
      hull.set(x, m1, DH_STRAW[3]);
    }
  }

  // ── 등불 (기둥 + 쇠 틀 + 유리 — 밤에 켜짐). 표식 staff = 등불 꼭대기 (3D 모형 등불 자리 · 깃발 다는 곳) ──
  const [llx, lyo, lh] = PT.lamp;
  const lx0 = X(llx);
  const lyE = cyI + lyo;
  const ly = R(lx0, lyE);
  const lnear = nearOf(lx0, lyE);
  for (let j = 1; j <= lh - 1; j++) put(lx0, ly - j, j === 1 ? DH_POST[2] : DH_POST[1], lnear);
  for (const x of [lx0, lx0 + 1]) {
    put(x, ly - lh, DH_IRON, lnear);
    for (let j = lh + 1; j <= lh + 3; j++) {
      put(x, ly - j, x === lx0 ? DH_GLASS[0] : DH_GLASS[1], lnear);
      lit.set(x, ly - j, DH_LAMP_LIT);
    }
    put(x, ly - lh - 4, DH_IRON, lnear);
  }
  put(lx0, ly - lh - 5, DH_IRON, lnear);
  lights.push({ x: lx0 + 1, y: ly - lh - 2, c: LAMP_WARM, r: 10 });
  k.marks.push({ id: "staff", x: lx0, y: ly, z: lh + 4 });
  k.marks.push({ id: "helm", x: helm.x, y: R(helm.x, helm.y), z: 2 });

  // ── 뗏목: 양동이 · 뱃머리 모서리 깃대 + 삼각 깃발 (포인트 색) ──
  if (raft && "bucket" in PT) {
    const [bl, bo] = PT.bucket;
    const bx = X(bl);
    const byE = cyI + bo;
    const by = R(bx, byE);
    const bn = nearOf(bx, byE);
    for (let x = bx; x <= bx + 2; x++) {
      for (let j = 0; j <= 2; j++) put(x, by - j, x === bx ? DH_PAIL[1] : x === bx + 2 ? DH_PAIL[3] : DH_PAIL[2], bn);
      put(x, by - 3, x === bx + 1 ? 0x3a6a8a : DH_PAIL[0], bn);
    }
    put(bx + 1, by - 1, 0x8a9aa8, bn);
  }
  if (raft && "flag" in PT) {
    const [fl, fo, fh] = PT.flag;
    const fx = X(fl);
    const fyE = cyI + fo;
    const fy = R(fx, fyE);
    const fn = nearOf(fx, fyE);
    for (let j = 1; j <= fh; j++) put(fx, fy - j, j === fh ? DH_POST[0] : DH_POST[1], fn);
    // 삼각 깃발 (위가 넓다 — 뱃머리 쪽으로)
    for (let j = 0; j < 6; j++) {
      const w = Math.round((5 - j) * 0.9);
      for (let i = 1; i <= w + 1; i++) put(fx + i, fy - fh + 1 + j, j === 0 ? AC[0] : i === w + 1 ? AC[2] : AC[1], fn);
    }
  }

  // ── 가까운 뱃전 (선체 층 + front 층 — 앉은 사람 앞) ──
  if (!raft)
    for (let x = OX; x < OX + L; x++) {
      if (half(x) < 0.5) continue;
      const b = dBot(x);
      if (inside(x - OX)) {
        hull.set(x, b - RIM, HC[0]);
        k.markTop(x, b - RIM);
      }
      for (let r = 0; r < RIM; r++) hull.set(x, b - RIM + 1 + r, wallC(r, x));
      for (let y = b - RIM; y <= b; y++) keep(x, y);
    }

  // ── 옆구리 (가까운 뱃전 아래 — 흘수 띠 짙은 남색) ──
  if (!raft)
    k.side((x, y, r, fb) => {
      if (fb <= 1) return fb === 0 ? mix(DH_WATERLINE, 0x000000, 0.2) : DH_WATERLINE;
      if (sloop) return r === 0 ? HC[1] : HC[2];
      return r % 2 ? HC[2] : HC[1];
    });
  else {
    // 가까운 통나무 둥근 옆 (밧줄 묶음은 옆으로도 감긴다)
    const nearLog = k.west ? 0 : 4;
    const off = [1, 0, 0, 2, 1][nearLog];
    const end = [2, 0, 1, 0, 3][nearLog];
    for (let x = OX + off; x <= OX + L - 1 - end; x++) {
      const lx = x - OX;
      const y0 = dBot(x) + 1;
      const y1 = waterAt(x);
      for (let y = y0; y <= y1; y++) {
        const r = y - y0;
        let c: Color = y === y1 ? mix(HC[3], DH_WATERLINE, 0.45) : r === 0 ? HC[1] : r === 1 ? HC[2] : HC[3];
        if (lx === 5 || lx === 6 || lx === 30 || lx === 31) c = mix(r < 2 ? AC[1] : AC[2], DH_ROPE, 0.55);
        if (lx === off || lx === L - 1 - end) c = mix(c, 0xf0d8a8, 0.4);
        hull.set(x, y, c);
      }
    }
  }

  // ── 노 둘 (나무 쪽배 — 노걸이에서 고물 쪽 물로. 가까운 노는 front 층, 먼 노는 손잡이만 보인다) ──
  if (design === "skiff" && "oar" in PT) {
    const ox = X(PT.oar);
    const tb = dTop(ox);
    hull.set(ox, tb - RIM - 1, DH_IRON);
    hull.set(ox + 1, tb - RIM - 2, DH_WOOD[0]);
    const b = dBot(ox);
    const ex = X(PT.oar - 6);
    const ey = dBot(ex) + 6;
    line(hull, ox + 1, b - RIM - 2, ex, ey, DH_WOOD[0]);
    line(hull, ox + 2, b - RIM - 2, ex + 1, ey, DH_WOOD[2]);
    for (let x = ex - 3; x <= ex; x++) {
      hull.set(x, ey, AC[0]);
      hull.set(x, ey + 1, AC[2]);
    }
    hull.set(ox, b - RIM - 1, DH_IRON);
    // front 칸 (자루 · 노깃 · 노걸이)
    const n = Math.max(Math.abs(ex - ox), Math.abs(ey - b)) + 6;
    for (let i = 0; i <= n; i++) {
      const tt = i / n;
      const x = Math.round(ox + 1 + (ex - ox - 1) * tt);
      const y = Math.round(b - RIM - 2 + (ey - b + RIM + 2) * tt);
      keep(x, y);
      keep(x + 1, y);
    }
    for (let x = ex - 3; x <= ex; x++) {
      keep(x, ey);
      keep(x, ey + 1);
    }
    keep(ox, b - RIM - 1);
  }

  // ── 돛단 쪽배: 돛대 · 세모 돛 (포인트 색 띠) · 붐 — rig 층 ──
  const rigDraw = () => {
    if (!sloop || !("mast" in PT)) return;
    const mx = X(PT.mast);
    const yc = R(mx, cyI);
    for (let j = 1; j <= 41; j++) k.rig.set(mx, yc - j, j > 39 ? DH_POST[0] : DH_POST[1]);
    for (let hz = DH_SAIL_LO; hz <= 39; hz++) {
      const w = Math.round(((40 - hz) / 33) * 15);
      const y = yc - hz;
      for (let x = mx - 1 - w; x <= mx - 1; x++) {
        const edge = x === mx - 1 - w;
        let c: Color = edge ? DH_CANVAS[2] : x === mx - 1 ? DH_CANVAS[0] : DH_CANVAS[1];
        if (hz >= 27 && hz <= 30) c = edge ? AC[2] : AC[1];
        else if (hz % 6 === 0 && !edge) c = mix(DH_CANVAS[1], DH_CANVAS[2], 0.5);
        k.rig.set(x, y, c);
      }
    }
    for (let x = mx - 13; x <= mx; x++) k.rig.set(x, yc - DH_SAIL_LO + 1, x === mx - 13 ? DH_POST[2] : DH_POST[1]);
  };

  const fin: Fin = {
    rail: "low",
    mast: { x: lx0, y: ly - lh - 2 },
    uw: [],
    flag: { x: lx0, y0: ly - lh - 4, y1: ly },
    // 12/17 갑판 낚시 자리는 없다 — 가운데 키 자리에서 낚시 (YACHT_HELM_SEAT)
    seats: [],
    dinghy: true,
    boardLx: PT.board,
    rigDraw,
  };
  const art = finishKit(k, fin, helm, opts);
  // front 층 옮기기 (+ 그 칸 곁 바깥 테두리 — toneOutline 알파 254)
  for (const i of toFront) {
    const v = art.hull.px[i];
    if (v & 255) art.front.px[i] = v;
  }
  for (const i of toFront)
    for (const j of [i - 1, i + 1, i - W, i + W])
      if (j >= 0 && j < W * H && !toFront.has(j) && (art.hull.px[j] & 255) === 254) art.front.px[j] = art.hull.px[j];
  return art;
}

// ── 갑판 가구 (요트 전용 — 예시 몇 개. 원점 = 발 자리 가운데 아래 ax, ay) ──
export type YachtFurnitureId = "grill" | "hammock" | "lifeRing" | "rodRack" | "deckChair" | "cooler" | "lantern" | "plant";
export type FurnitureArt = { g: Grid; ax: number; ay: number; lights: YachtLight[] };

export function yachtFurnitureArt(id: YachtFurnitureId, concept: MapConcept = "default"): FurnitureArt {
  const snowy = concept !== "default";
  const lights: YachtLight[] = [];
  let g: Grid;
  let ax = 0;
  let ay = 0;
  if (id === "grill") {
    // 선상 그릴: 은색 통 그릴 (뚜껑 반쯤 열림) · 숯불 · 꼬치 둘 · 다리 셋
    g = new Grid(16, 16);
    g.rect(3, 6, 10, 5, STEEL[1]);
    g.hline(3, 12, 6, STEEL[0]);
    g.hline(3, 12, 10, STEEL[3]);
    g.rect(4, 7, 8, 2, 0x3a3034);
    for (let x = 4; x < 12; x++) g.set(x, 8, hash(x, 1, 3) < 0.5 ? 0xff7a3a : 0xffb04a);
    g.hline(4, 11, 7, STEEL[2]);
    // 꼬치
    g.hline(4, 9, 7, 0xb87840);
    g.set(5, 7, 0xd85a3a);
    g.set(7, 7, 0x7ab84a);
    g.set(8, 7, 0xd85a3a);
    // 뚜껑 (뒤로 열림)
    g.rect(3, 2, 10, 4, STEEL[2]);
    g.hline(3, 12, 2, STEEL[0]);
    g.hline(6, 9, 1, STEEL[3]);
    // 다리
    g.vline(4, 11, 14, STEEL[3]);
    g.vline(11, 11, 14, STEEL[3]);
    g.vline(8, 11, 13, STEEL[2]);
    if (snowy) g.hline(3, 12, 2, SNOW);
    toneOutline(g);
    // 연기
    blend(g, 7, 0, 0xe8e8ee, 120);
    blend(g, 8, 0, 0xe8e8ee, 80);
    ax = 8;
    ay = 15;
    lights.push({ x: 8, y: 8, c: 0xff9a4a, r: 6 });
  } else if (id === "hammock") {
    // 해먹: 나무 활 받침 + 줄무늬 천 (빨강·크림) · 쿠션
    g = new Grid(26, 14);
    for (let x = 1; x <= 24; x++) {
      const k = (x - 1) / 23;
      const y = Math.round(3 + Math.sin(k * Math.PI) * -1 + 0);
      g.set(x, y + 8, VARNISH[1]);
    }
    g.vline(1, 3, 11, VARNISH[0]);
    g.vline(24, 3, 11, VARNISH[1]);
    g.hline(0, 3, 12, VARNISH[2]);
    g.hline(22, 25, 12, VARNISH[2]);
    for (let x = 3; x <= 22; x++) {
      const k = (x - 3) / 19;
      const sag = Math.round(Math.sin(k * Math.PI) * 3);
      for (let j = 0; j < 4; j++) g.set(x, 4 + sag + j, (Math.floor(x / 2) % 2 ? [0xe85a4a, 0xd8483c, 0xb8382e, 0xa02a24] : [0xfaf2e0, 0xf0e4c8, 0xd8c8a8, 0xc0b08c])[j]);
    }
    g.rect(5, 4, 4, 2, 0x6ab0d8);
    g.hline(5, 8, 4, 0x9ad0f0);
    line(g, 1, 3, 3, 4, ROPE[1]);
    line(g, 24, 3, 22, 4, ROPE[1]);
    if (snowy) for (let x = 4; x <= 21; x++) if (hash(x, 1, 7) < 0.6) g.set(x, 4 + Math.round(Math.sin(((x - 3) / 19) * Math.PI) * 3), SNOW);
    toneOutline(g);
    ax = 13;
    ay = 13;
  } else if (id === "lifeRing") {
    // 구명환 장식: 작은 나무 받침대에 건 빨강·흰 구명환 + 밧줄
    g = new Grid(14, 16);
    g.vline(6, 3, 14, VARNISH[0]);
    g.vline(7, 3, 14, VARNISH[2]);
    g.hline(4, 9, 14, VARNISH[1]);
    for (let y = -5; y <= 5; y++)
      for (let x = -5; x <= 5; x++) {
        const r = Math.hypot(x + 0.5, y + 0.5);
        if (r <= 5.3 && r >= 2.6) {
          const seg = Math.floor(((Math.atan2(y + 0.5, x + 0.5) + Math.PI) * 4) / Math.PI) % 2;
          const shade = y < -2 ? 0 : y > 2 ? 2 : 1;
          g.set(7 + x, 7 + y, seg ? [0xffffff, 0xf4efe4, 0xd8d0c0][shade] : [0xff7a6a, 0xe8503a, 0xb8362a][shade]);
        }
      }
    // 밧줄 (고리 바깥 넷)
    for (const [x, y] of [
      [2, 7],
      [12, 7],
      [7, 2],
      [7, 12],
    ])
      g.set(x, y, ROPE[0]);
    if (snowy) g.hline(4, 9, 1, SNOW);
    toneOutline(g);
    ax = 7;
    ay = 15;
  } else if (id === "rodRack") {
    // 낚싯대 거치대: 나무 받침 + 낚싯대 셋 (릴 · 빨강·파랑·노랑 손잡이)
    g = new Grid(14, 24);
    g.rect(2, 17, 10, 5, VARNISH[1]);
    g.hline(2, 11, 17, VARNISH[0]);
    g.hline(2, 11, 21, VARNISH[2]);
    const cols = [0xe05a4a, 0x3a78c8, 0xf2c45a];
    for (let i = 0; i < 3; i++) {
      const x = 4 + i * 3;
      g.vline(x, 12, 18, cols[i]);
      g.set(x, 12, mix(cols[i], 0xffffff, 0.4));
      g.set(x + 1, 15, STEEL[1]);
      g.set(x + 1, 16, STEEL[3]);
    }
    if (snowy) g.hline(2, 11, 16, SNOW);
    toneOutline(g);
    // 낚싯대 (테 뒤 — 가는 대 · 끝은 밝게)
    for (let i = 0; i < 3; i++) {
      const x = 4 + i * 3;
      line(g, x, 11, x - 2 + i, 1 + i * 2, 0x7a5a3a);
      g.set(x - 2 + i, 1 + i * 2, 0xd8e0e8);
    }
    ax = 7;
    ay = 22;
  } else if (id === "deckChair") {
    // 선베드: 흰 나무 틀 + 남색·흰 줄무늬 쿠션 (등받이 세움)
    g = new Grid(18, 12);
    g.rect(2, 6, 14, 4, 0xf4efe4);
    for (let x = 2; x < 16; x++) for (let y = 6; y < 9; y++) g.set(x, y, Math.floor(x / 2) % 2 ? 0x3a5a98 : 0xf6f2ea);
    g.hline(2, 15, 9, 0xc8bfa8);
    g.rect(2, 2, 4, 5, 0x3a5a98);
    g.vline(2, 2, 6, 0x6a8ac8);
    g.vline(3, 2, 6, 0xf6f2ea);
    g.vline(2, 10, 11, 0xc8bfa8);
    g.vline(15, 10, 11, 0xc8bfa8);
    if (snowy) g.hline(2, 15, 6, SNOW);
    toneOutline(g);
    ax = 9;
    ay = 11;
  } else if (id === "cooler") {
    g = new Grid(12, 10);
    g.rect(1, 2, 10, 6, 0x5aa8d8);
    g.hline(1, 10, 2, 0xf4f8fa);
    g.hline(1, 10, 3, 0xe0eaf0);
    g.hline(1, 10, 7, 0x3a7aa8);
    g.hline(4, 7, 1, 0xe0eaf0);
    g.set(5, 5, 0xf4f8fa);
    g.set(6, 5, 0xf4f8fa);
    if (snowy) g.hline(1, 10, 2, SNOW);
    toneOutline(g);
    ax = 6;
    ay = 8;
  } else if (id === "lantern") {
    // 갑판 등: 금 틀 유리 등 (밤에 켜짐)
    g = new Grid(8, 14);
    g.hline(2, 5, 1, GOLD[2]);
    g.set(3, 0, GOLD[1]);
    g.rect(1, 2, 6, 2, GOLD[1]);
    g.rect(2, 4, 4, 6, 0xfff0c0);
    g.vline(2, 4, 9, GOLD[2]);
    g.vline(5, 4, 9, GOLD[2]);
    g.set(3, 6, 0xffb040);
    g.set(4, 7, 0xffd060);
    g.rect(1, 10, 6, 2, GOLD[2]);
    g.hline(1, 6, 10, GOLD[1]);
    if (snowy) g.hline(1, 6, 1, SNOW);
    toneOutline(g);
    ax = 4;
    ay = 12;
    lights.push({ x: 4, y: 7, c: LAMP_WARM, r: 10 });
  } else {
    // 화분 (야자 작은 것)
    g = new Grid(14, 16);
    g.rect(4, 11, 6, 4, 0xd8784a);
    g.hline(3, 10, 11, 0xe8946a);
    g.hline(4, 9, 14, 0xa8542e);
    for (const [dx, dy] of [
      [-5, -2],
      [5, -2],
      [-3, -5],
      [3, -5],
      [0, -6],
    ])
      line(g, 7, 10, 7 + dx, 10 + dy, dx < 0 ? 0x4a9a4a : 0x2a7a3a);
    if (snowy) g.hline(4, 9, 11, SNOW);
    toneOutline(g);
    ax = 7;
    ay = 15;
  }
  return { g, ax, ay, lights };
}
