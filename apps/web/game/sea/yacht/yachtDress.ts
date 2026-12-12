import type { MapConcept } from "@/lib/mapConcept";
import { deckFootprint, deckStrays, DECK_CELL_PX, gearOf, type YachtGear } from "@/lib/yacht/gear";
import { yachtShopRow, type YachtShopRow } from "@/lib/yacht/shopCatalog";
import type { DeckPlaced } from "@/lib/yacht/types";
import { Grid, type Color } from "../../sprites/pixel";
import { yachtArt, type Facing, type YachtArt, type YachtDesign, type YachtLight, type YachtTier } from "./yachtArt";
import {
  YACHT_PLATE_TEXT,
  yachtDecal,
  yachtFlagArt,
  yachtHullMask,
  yachtLightTheme,
  yachtPlateArt,
  yachtShopFurniture,
  yachtSignalLine,
  yachtWakeArt,
  type DeckLightId,
  type HullMask,
  type NavLightId,
  type UnderLightId,
  type YachtDecalId,
  type YachtFlagId,
  type YachtPlateId,
  type YachtShopFurnId,
  type YachtWakeId,
  type YfDir,
} from "./yachtShopArt";

// 12/9 요트에 선박용품을 입힌 그림 (Phaser 없이 — 상점 미리보기 캔버스·갑판 꾸미기 창·마리나 장면이 같이 쓴다).
// yachtArt·yachtShopArt는 읽기만 한다. 층 규칙은 yachtArt와 같다:
//  water → hull → [무늬 hull 덮개] → [가구·사람 — 발 y 정렬] → rig → [깃발] → front → [무늬 front 덮개] → [이름판]
//  밤: lit(조명 테마로 바꾼 사본) + lights(점광원 — 가구·깃발·무늬 불빛 포함). 빛 번짐은 사람 아래, 앞 난간(frontBulbs)엔 점만.
// 그림 방향은 하나(고물 왼쪽 · 뱃머리 오른쪽). 서쪽 칸은 장면이 통째로 좌우 뒤집는다 — 가구 방향 1·3도 그때 바뀐다(mirrorDir).

export type DressInput = {
  tier: YachtTier;
  design: YachtDesign;
  /** 염색 "#rrggbb" (특수색이면 "#rrggbb~g" — 바탕 색만 쓴다), null = 기본색 */
  hull?: string | null;
  accent?: string | null;
  deck?: readonly DeckPlaced[];
  gear?: YachtGear | null;
};
export type DressOpts = {
  concept?: MapConcept;
  /** 펄럭임·무지개 흐름 장면 (0~) */
  frame?: number;
  /** 가구 그림 변형 (u → v: "on"·"open" 등 — 켜기·열기 상호작용) */
  furnV?: Readonly<Record<string, string>>;
  /** 미리보기: 이 칸에 이 물건을 입혀 본다 (상점) */
  tryOn?: { id: string; dye?: Color } | null;
  /** 12/12 서쪽 옆모습 (배를 실제로 180° 돌린 그림 — yachtArt west). 장면이 좌우 뒤집어 놓는다 */
  west?: boolean;
};

/** 갑판에 놓인 가구 하나 (그림 좌표 — 요트 그림 왼쪽 위가 원점) */
export type DressFurn = {
  u: string;
  row: YachtShopRow;
  dir: YfDir;
  /** 천 염색 색 (칠했으면) */
  c?: string;
  g: Grid;
  /** 그림 왼쪽 위 */
  x: number;
  y: number;
  /** 발 자리 (차지 칸 가운데 아랫줄 — 화면 y, 윗층이면 들어 올린 자리) */
  fx: number;
  fy: number;
  /** 윗층 높이 (0 = 갑판) — 깊이 정렬은 fy + lift (평면 y) */
  lift: number;
  /** 차지 칸 (그림 좌표 상자) */
  box: { x: number; y: number; w: number; h: number };
  lights: YachtLight[];
  /** 12/12 서쪽 옆모습 그림(실제로 돌린 배 — L틀)에 놓은 가구면 동쪽 그림 자리·방향 (돌기 그림·서버 자리표는 동쪽 좌표) */
  e?: { fx: number; fy: number; dir: YfDir };
};

export type Dressed = {
  art: YachtArt;
  /** 무늬 덮개 (hull 위 · front 위) */
  decal: { hull: Grid; front: Grid } | null;
  /** 깃발 (고물 깃대 flagAt에만 — 뱃머리 쪽으로 날린다, 배 밖으로 안 나가게) + 만선기 줄 (rig 층 크기) */
  flag: { g: Grid; x: number; y: number } | null;
  signal: Grid | null;
  /** 이름판 (고물 쪽 옆구리) — 글자는 화면이 얹는다 (text 상자·색) */
  plate: { g: Grid; x: number; y: number; text: { x: number; y: number; w: number; h: number }; color: Color; glow?: Color } | null;
  /** 밤 불빛 (조명 테마 + 가구·깃발·무늬 불빛) · lit 층 (조명 테마로 바꾼 사본) */
  lights: YachtLight[];
  lit: Grid;
  furn: DressFurn[];
  /** 자리를 잃은 가구 (단계·디자인이 바뀌어 칸이 없어짐 — 그리지 않는다) */
  strays: Set<string>;
};

/** "#rrggbb" · "#rrggbb~g" → 색 (없거나 이상하면 undefined) */
export function dyeColor(s: string | null | undefined): Color | undefined {
  if (!s || !/^#[0-9a-fA-F]{6}/.test(s)) return undefined;
  return parseInt(s.slice(1, 7), 16);
}

const maskCache = new Map<string, HullMask>();
function maskOf(tier: YachtTier, design: YachtDesign): HullMask {
  const k = `${design}${tier}`;
  let m = maskCache.get(k);
  if (!m) maskCache.set(k, (m = yachtHullMask(tier, design)));
  return m;
}

/** 가구 방향 dir(0 앞 · 1 왼쪽 · 2 뒤 · 3 오른쪽)을 좌우 뒤집은 장면에서 */
export const mirrorDir = (d: number): YfDir => (d === 1 ? 3 : d === 3 ? 1 : (d as YfDir));
/** 가구 방향 → 사람이 보는 쪽 */
export const dirFacing = (d: number): Facing => (d === 1 ? "left" : d === 2 ? "up" : d === 3 ? "right" : "down");

/** 염색을 입힌 yachtArt 옵션 (마리나 정박 그림·분양 창 그림과 같은 색 — 띠 자동 대비는 하지 않는다) */
export function dressColors(i: Pick<DressInput, "hull" | "accent">): { hull?: Color; accent?: Color } {
  const h = dyeColor(i.hull);
  const a = dyeColor(i.accent);
  return { ...(h !== undefined ? { hull: h } : {}), ...(a !== undefined ? { accent: a } : {}) };
}

/** 칸 (c.r) → 그림 좌표 칸 (deckGrid) */
function cellIndex(art: YachtArt): Map<string, { x: number; y: number; lift: number }> {
  const m = new Map<string, { x: number; y: number; lift: number }>();
  for (const c of art.deckGrid?.cells ?? []) if (!c.blocked) m.set(`${c.c}.${c.r}`, { x: c.x, y: c.y, lift: c.lift });
  return m;
}

/** 가구 하나를 그 칸에 놓은 그림 (DressFurn). 칸이 없으면 null */
export function placeFurn(
  art: YachtArt,
  cells: Map<string, { x: number; y: number; lift: number }>,
  p: Pick<DeckPlaced, "u" | "i" | "x" | "y" | "r" | "c">,
  concept: MapConcept,
  v = "",
  dye?: Color,
  /** 12/12 서쪽 그림 (동쪽 갑판 y → L틀 갑판 y — yachtArt ry) */
  ry?: (x: number, y: number) => number,
): DressFurn | null {
  const row = yachtShopRow(p.i);
  if (!row || row.kind !== "furniture") return null;
  const c0 = cells.get(`${p.x}.${p.y}`);
  if (!c0) return null;
  const { w, h } = deckFootprint(row, p.r);
  const G = DECK_CELL_PX;
  const dirE = (row.dirs === 4 ? p.r & 3 : 0) as YfDir;
  // 12/12 서쪽: 배를 실제로 돌린 L틀 — 앞(0) ↔ 뒤(2)만 바뀐다 (왼쪽·오른쪽은 장면이 좌우 뒤집으며 바뀜)
  const dir = (ry && row.dirs === 4 && (dirE === 0 || dirE === 2) ? 2 - dirE : dirE) as YfDir;
  // 천 색: 미리보기(dye) > 칠한 색(p.c — 특수색은 바탕 색만) > 기본
  const cloth = row.dye ? (dye ?? dyeColor(p.c)) : undefined;
  const f = yachtShopFurniture(row.id as YachtShopFurnId, dir, { concept, v, ...(cloth !== undefined ? { dye: cloth } : {}) });
  const fx = c0.x + (w * G) / 2;
  const fyE = c0.y + h * G - 1;
  // 서쪽: 차지 칸의 북쪽 끝(평면)이 돌린 뒤 남쪽 끝 = 발 줄
  const fy = ry ? ry(fx, c0.y + c0.lift) - c0.lift : fyE;
  return {
    u: p.u,
    row,
    dir,
    ...(p.c ? { c: p.c } : {}),
    g: f.g,
    x: fx - f.ax,
    y: fy - f.ay,
    fx,
    fy,
    lift: c0.lift,
    box: { x: c0.x, y: fy - h * G + 1, w: w * G, h: h * G },
    lights: f.lights.map((l) => ({ ...l, x: l.x + fx - f.ax, y: l.y + fy - f.ay })),
    ...(ry ? { e: { fx, fy: fyE, dir: dirE } } : {}),
  };
}

/** 요트 + 선박용품 그림 한 벌 */
export function dressYacht(i: DressInput, o: DressOpts = {}): Dressed {
  const concept = o.concept ?? "default";
  const frame = o.frame ?? 0;
  const gear = { ...(i.gear ?? {}) };
  const tryRow = o.tryOn ? yachtShopRow(o.tryOn.id) : undefined;
  if (tryRow && tryRow.kind !== "furniture" && tryRow.kind !== "paint") (gear as Record<string, string>)[tryRow.kind] = tryRow.id;
  const art2 = yachtArt(i.tier, { design: i.design, concept, sails: "furled", ...dressColors(i), ...(o.west ? { west: true } : {}) });
  const hullC = dyeColor(i.hull);

  // 무늬
  const decalId = gearOf(gear, "decal") as YachtDecalId | null;
  let decal: Dressed["decal"] = null;
  const extra: YachtLight[] = [];
  if (decalId) {
    const hc = hullC ?? sampleHull(art2);
    const d = yachtDecal(decalId, maskOf(i.tier, i.design), hc);
    decal = { hull: d.hull, front: d.front };
    extra.push(...d.lights);
  }

  // 깃발 (고물 깃대 꼭대기)
  const flagId = gearOf(gear, "flag") as YachtFlagId;
  let flag: Dressed["flag"] = null;
  let signal: Grid | null = null;
  if (art2.flagAt) {
    // 고물 깃대(flagAt)에 꽂아 뱃머리 쪽으로 펄럭인다 (고물 너머 부잔교 위로 나가지 않게 — 뒤집지 않는다)
    const fa = yachtFlagArt(flagId, frame % 3);
    flag = { g: fa.g, x: art2.flagAt.x - fa.ax, y: art2.flagAt.y - 1 - fa.ay };
    for (const l of fa.lights) extra.push({ ...l, x: flag.x + l.x, y: flag.y + l.y });
    if (flagId === "yg_signal") {
      signal = new Grid(art2.w, art2.h);
      const tip = bowTip(art2);
      yachtSignalLine(signal, art2.flagAt.x, art2.flagAt.y - 6, tip.x, tip.y, frame % 2);
    }
  }

  // 이름판 (고물 쪽 옆구리)
  const plateId = gearOf(gear, "plate") as YachtPlateId;
  const pa = yachtPlateArt(plateId, 30, frame % 3);
  const hb = art2.hullBox;
  const plate: Dressed["plate"] = {
    g: pa.g,
    x: hb.x + 6,
    y: Math.min(art2.h - pa.g.h, art2.frontBase + 3),
    text: pa.text,
    color: YACHT_PLATE_TEXT[plateId].c,
    ...(YACHT_PLATE_TEXT[plateId].glow !== undefined ? { glow: YACHT_PLATE_TEXT[plateId].glow } : {}),
  };
  if (plate.glow !== undefined) extra.push({ x: plate.x + pa.g.w / 2, y: plate.y + 4, c: plate.glow, r: 6 });

  // 조명 테마
  const th = yachtLightTheme(art2, gearOf(gear, "navLight") as NavLightId, gearOf(gear, "deckLight") as DeckLightId, gearOf(gear, "underLight") as UnderLightId, frame);

  // 가구
  const deck = [...(i.deck ?? [])];
  const strays = deckStrays(i.design as Parameters<typeof deckStrays>[0], i.tier, deck);
  const cells = cellIndex(art2);
  const furn: DressFurn[] = [];
  for (const p of deck) {
    if (strays.has(p.u)) continue;
    const f = placeFurn(art2, cells, p, concept, o.furnV?.[p.u] ?? "", undefined, art2.west ? art2.ry : undefined);
    if (f) furn.push(f);
  }
  furn.sort((a, b) => a.fy + a.lift - (b.fy + b.lift));
  for (const f of furn) extra.push(...f.lights);

  return { art: art2, decal, flag, signal, plate, lights: [...th.lights, ...extra], lit: th.lit, furn, strays };
}

/** 뱃머리 끝 (hull 층 가장 오른쪽 픽셀) — 만선기 줄 끝 */
function bowTip(a: YachtArt): { x: number; y: number } {
  for (let x = a.w - 1; x >= 0; x--) for (let y = 0; y < a.h; y++) if ((a.hull.px[y * a.w + x] & 255) > 200) return { x, y };
  return { x: a.w - 1, y: a.frontBase };
}
/** 염색 안 한 선체 색 (무늬 대비용 — 옆구리 가운데 픽셀) */
function sampleHull(a: YachtArt): Color {
  const hb = a.hullBox;
  const x = hb.x + Math.round(hb.w * 0.45);
  for (let y = a.h - 1; y >= 0; y--) {
    const v = a.hull.px[y * a.w + x];
    if ((v & 255) > 200) return v >>> 8;
  }
  return 0xf4f4f0;
}

/** 고물 흘수선: 배 그림(선체·앞 난간)의 가장 왼쪽 열 sx와, 고물 쪽 몇 열에서 가장 아래 선체 픽셀 y (물에 닿는 줄) */
export function sternWaterline(a: Pick<YachtArt, "w" | "h" | "hull" | "front">): { sx: number; wy: number } {
  const solid = (x: number, y: number) => (a.hull.px[y * a.w + x] & 255) > 200 || (a.front.px[y * a.w + x] & 255) > 200;
  let sx = a.w;
  for (let x = 0; x < a.w && sx === a.w; x++) for (let y = 0; y < a.h; y++) if (solid(x, y)) {
    sx = x;
    break;
  }
  let wy = 0;
  for (let x = sx; x < Math.min(a.w, sx + 12); x++) for (let y = a.h - 1; y >= 0; y--) if (solid(x, y)) {
    wy = Math.max(wy, y);
    break;
  }
  // 물살이 붙는 x = 흘수선 근처(아래 4줄) 선체의 가장 왼쪽 (고물이 비스듬하면 위쪽보다 안으로 들어가 있다)
  let wx = sx;
  for (let x = sx; x < a.w; x++) {
    let hit = false;
    for (let y = Math.max(0, wy - 4); y <= wy && !hit; y++) hit = solid(x, y);
    if (hit) {
      wx = x;
      break;
    }
  }
  return { sx: wx, wy };
}

/** 물살 위 갈래가 흘수선 위로 올라가는 최대 높이 (px) */
export const WAKE_RISE = 5;

/**
 * 엔진 물살 (고물 뒤 — 상점 미리보기·연안 운전·먼바다가 같이 쓴다). 그림 좌표 { g, x, y } — 배 그림 칸 왼쪽 밖(음수 x)까지 나간다.
 * 12/10 운영자: 물살 가운데 선은 고물 흘수선 높이에서 배 뒤로 수평으로 곧게, V는 그 선 기준 위아래로 조금씩 벌어지되
 * 위 갈래는 흘수선 위 WAKE_RISE px까지만 (데크 높이로는 절대 안 간다). 시작은 고물 흘수선 바로 뒤에서 좁게.
 *  - yachtWakeArt(위아래 대칭 V)의 가운데 줄을 흘수선에 맞추고 세로를 눌러 벌어짐을 줄인다 (고물 가까울수록 더 좁게·옅게).
 *  - 마지막으로 배 그림(선체·구조물·앞 난간)이 있는 칸의 물살 픽셀은 지운다 (그리는 순서가 바뀌어도 배 위에 안 올라온다).
 */
export function yachtWake(a: Pick<YachtArt, "w" | "h" | "hull" | "front" | "rig" | "hullBox" | "tier">, id: YachtWakeId, frame = 0): { g: Grid; x: number; y: number } {
  const hb = a.hullBox;
  const len = a.tier === 3 ? 110 : 90;
  const wid = Math.max(10, Math.round(hb.h * 0.45));
  const src = yachtWakeArt(id, len, wid, frame % 2);
  const sg = src.g;
  const { sx, wy } = sternWaterline(a);
  // 가운데 선 = 흘수선 wy 수평. 위아래로 K배 눌러 조금씩 벌어지고, 위 갈래는 흘수선 위 WAKE_RISE px까지만
  const K = 0.45;
  const DOWN = 7;
  const OY = WAKE_RISE + 1;
  const out = new Grid(sg.w, OY + DOWN + 2);
  for (let x = 0; x < sg.w; x++) {
    // 고물에서 떨어진 거리 (src 오른쪽 끝이 고물) — 가까울수록 더 좁게 (V 꼭짓점), 고물 바로 뒤는 옅게
    const i = sg.w - 1 - x;
    const k = K * Math.min(1, 0.15 + i / 22);
    const fade = Math.min(1, 0.35 + i / 12);
    for (let y = 0; y < sg.h; y++) {
      const v = sg.px[y * sg.w + x];
      if ((v & 255) === 0) continue;
      const ny = OY + Math.max(-WAKE_RISE, Math.min(DOWN, Math.round((y - src.ay) * k)));
      if (ny < 0 || ny >= out.h) continue;
      const al = Math.round((v & 255) * fade);
      const cur = out.px[ny * out.w + x];
      if ((cur & 255) < al) out.px[ny * out.w + x] = ((v & 0xffffff00) | al) >>> 0;
    }
  }
  // 그림 좌표: 오른쪽 끝이 고물 바로 뒤(sx − 1), 가운데 줄(OY)이 흘수선 wy
  // 물살 그림 오른쪽 2칸은 여백이라 고물에 붙게 2칸 더 (선체와 겹치는 픽셀은 아래에서 지운다)
  const ox = sx - sg.w + 2;
  const oy = wy - OY;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < a.w && y < a.h && ((a.hull.px[y * a.w + x] & 255) > 0 || (a.front.px[y * a.w + x] & 255) > 0 || (a.rig.px[y * a.w + x] & 255) > 0);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) if ((out.px[y * out.w + x] & 255) > 0 && solid(ox + x, oy + y)) out.px[y * out.w + x] = 0;
  return { g: out, x: ox, y: oy };
}

/** 엔진 물살 (옛 이름 — yachtWake) */
export function dressWake(d: Dressed, id: YachtWakeId, frame = 0): { g: Grid; x: number; y: number } {
  return yachtWake(d.art, id, frame);
}

/** 한 장으로 합치기 (낮 그림 — 상점 미리보기·갑판 꾸미기 창). extra = 같은 깊이 정렬에 섞을 그림 (사람·놓을 자리 표시). wake는 배 그림 칸 안 부분만 남는다 — 물살 전체는 따로 그릴 것 */
export function composeDressed(d: Dressed, extra: { g: Grid; x: number; y: number; depth: number }[] = [], wake?: { g: Grid; x: number; y: number } | null): Grid {
  const a = d.art;
  const out = new Grid(a.w, a.h);
  out.draw(a.water, 0, 0);
  if (wake) out.draw(wake.g, wake.x, wake.y);
  out.draw(a.hull, 0, 0);
  if (d.decal) out.draw(d.decal.hull, 0, 0);
  const items = [...d.furn.map((f) => ({ g: f.g, x: f.x, y: f.y, depth: f.fy + f.lift })), ...extra].sort((p, q) => p.depth - q.depth);
  for (const it of items) if (it.depth < a.rigBase) out.draw(it.g, it.x, it.y);
  out.draw(a.rig, 0, 0);
  if (d.signal) out.draw(d.signal, 0, 0);
  for (const it of items) if (it.depth >= a.rigBase) out.draw(it.g, it.x, it.y);
  // 깃발은 높은 깃대 끝 — 갑판 가구에 가리지 않게
  if (d.flag) out.draw(d.flag.g, d.flag.x, d.flag.y);
  out.draw(a.front, 0, 0);
  if (d.decal) out.draw(d.decal.front, 0, 0);
  if (d.plate) out.draw(d.plate.g, d.plate.x, d.plate.y);
  return out;
}
