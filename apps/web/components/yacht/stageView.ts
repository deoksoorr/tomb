import { placeFurn, type DressFurn, type DressInput, type Dressed } from "@/game/sea/yacht/yachtDress";
import type { MapConcept } from "@/lib/mapConcept";
import type { YachtDesignId } from "@/lib/yacht/catalog";
import { deckSpotIssue, deckTaken } from "@/lib/yacht/gear";
import { yachtShopRow } from "@/lib/yacht/shopCatalog";
import type { Grid } from "@/game/sprites/pixel";

// 12/10 선박용품점 미리보기 화면 자리 (그림 없이 계산만 — YachtStage가 쓰고, 잘림 검사 stageView.test가 같은 함수를 돈다).
// 고른 물건(가구·깃발·이름판·물살, 그 밖엔 배 전체)의 실제 픽셀 상자가 다 들어오는 가장 큰 정수 배(2배 → 안 되면 1배)로, 그 상자 가운데에 맞춘다.

export type StageFocus = "all" | "stern" | "flag" | "plate" | "furn";
export const STAGE_W = 320;
export const STAGE_H = 216;
export type Box = { x0: number; y0: number; x1: number; y1: number };

/** 그림의 불투명 픽셀 상자 (그림 좌표 ox·oy만큼 옮겨서, 없으면 null). x1·y1은 끝 다음 칸 */
export function opaqueBox(g: Grid, ox = 0, oy = 0): Box | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if ((g.px[y * g.w + x] & 255) > 0) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x + 1);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y + 1);
      }
  return x1 < 0 ? null : { x0: x0 + ox, y0: y0 + oy, x1: x1 + ox, y1: y1 + oy };
}
const union = (a: Box | null, b: Box | null): Box | null =>
  !a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
const grow = (b: Box, m: number): Box => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });

/** 배 전체 (선체·구조물·앞 난간) 상자 */
const boatBoxCache = new WeakMap<object, Box>();
export function boatBox(d: Dressed): Box {
  const hit = boatBoxCache.get(d.art);
  if (hit) return hit;
  const a = d.art;
  const b = union(union(opaqueBox(a.hull), opaqueBox(a.rig)), opaqueBox(a.front)) ?? { x0: 0, y0: 0, x1: a.w, y1: a.h };
  boatBoxCache.set(d.art, b);
  return b;
}

/** 꼭 보여야 하는 상자 (고른 물건) */
export function stageNeed(d: Dressed, focus: StageFocus, furn: DressFurn | null, wake: { g: Grid; x: number; y: number } | null): Box {
  if (focus === "furn" && furn) return grow(opaqueBox(furn.g, furn.x, furn.y) ?? { x0: furn.fx - 6, y0: furn.fy - 12, x1: furn.fx + 6, y1: furn.fy + 1 }, 6);
  if (focus === "flag" && d.flag) return grow(union(opaqueBox(d.flag.g, d.flag.x, d.flag.y), d.art.flagAt ? { x0: d.art.flagAt.x, y0: d.art.flagAt.y, x1: d.art.flagAt.x + 1, y1: d.art.flagAt.y + 16 } : null)!, 6);
  if (focus === "plate" && d.plate) return grow(opaqueBox(d.plate.g, d.plate.x, d.plate.y)!, 8);
  // 물살: 물자국 전체 + 고물 쪽 선체 (배 전체를 다 넣으면 1배로 작아져 물살이 잘 안 보인다)
  if (focus === "stern" && wake) {
    const hb = d.art.hullBox;
    return grow(union(opaqueBox(wake.g, wake.x, wake.y), { x0: hb.x, y0: Math.max(hb.y - 4, hb.y + hb.h - 60), x1: hb.x + 36, y1: hb.y + hb.h + 2 })!, 3);
  }
  return grow(boatBox(d), 4);
}

/** 화면 자리: 확대 s · 화면 왼쪽 위 그림 좌표 (x0, y0) · 꼭 보일 상자 */
export function stageView(d: Dressed, focus: StageFocus, furn: DressFurn | null, wake: { g: Grid; x: number; y: number } | null, W = STAGE_W, H = STAGE_H): { s: number; x0: number; y0: number; need: Box } {
  const need = stageNeed(d, focus, furn, wake);
  const bw = need.x1 - need.x0;
  const bh = need.y1 - need.y0;
  const s = bw <= W / 2 && bh <= H / 2 ? 2 : 1;
  const vw = W / s;
  const vh = H / s;
  // 가운데 맞추고, 상자가 화면보다 작으면 배 쪽으로 조금 더 보이게 (배 전체 상자 안쪽으로 당긴다)
  const cx = (need.x0 + need.x1) / 2;
  const cy = (need.y0 + need.y1) / 2;
  let x0 = Math.round(cx - vw / 2);
  let y0 = Math.round(cy - vh / 2);
  x0 = Math.min(need.x0, Math.max(need.x1 - vw, x0));
  y0 = Math.min(need.y0, Math.max(need.y1 - vh, y0));
  return { s, x0, y0, need };
}

/** 가구 입혀 보기: 내 갑판에서 dir로 놓을 수 있는 첫 빈 칸 (고물 쪽부터) */
export function tryFurn(d: Dressed, y: DressInput, id: string, dir: number, concept: MapConcept, dye?: number) {
  const row = yachtShopRow(id);
  const grid = d.art.deckGrid;
  if (!row || !grid) return null;
  const design = y.design as YachtDesignId;
  const taken = deckTaken(design, y.tier, y.deck ?? []);
  const cells = new Map(grid.cells.filter((c) => !c.blocked).map((c) => [`${c.c}.${c.r}`, { x: c.x, y: c.y, lift: c.lift }]));
  const order = [...grid.cells].filter((c) => !c.blocked).sort((a, b) => a.lift - b.lift || a.c - b.c || a.r - b.r);
  for (const c of order) {
    const r = row.dirs === 4 ? dir & 3 : 0;
    if (deckSpotIssue(design, y.tier, row, c.c, c.r, r, taken)) continue;
    return placeFurn(d.art, cells, { u: "try", i: id, x: c.c, y: c.r, r }, concept, "", dye);
  }
  return null;
}
