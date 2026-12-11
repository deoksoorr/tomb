"use client";

import { composeDressed, dressYacht } from "@/game/sea/yacht/yachtDress";
import {
  DECK_LIGHTS,
  NAV_LIGHTS,
  UNDER_LIGHTS,
  yachtFlagArt,
  yachtPlateArt,
  yachtShopFurniture,
  yachtWakeArt,
  type DeckLightId,
  type NavLightId,
  type UnderLightId,
  type YachtFlagId,
  type YachtPlateId,
  type YachtShopFurnId,
  type YachtWakeId,
} from "@/game/sea/yacht/yachtShopArt";
import { Grid } from "@/game/sprites/pixel";
import { yachtShopRow } from "@/lib/yacht/shopCatalog";

// 12/9 선박용품점 목록 칸 그림 (맵 그림 그대로 1배 → 칸에서 정수 배 확대). 같은 id는 한 번만 그린다.
//  가구 = 앞모습 · 깃발 = 깃발 · 무늬 = 작은 요트 옆구리에 입힌 모습 · 이름판 = 판 · 조명 = 색 점 셋 · 뱃고동 = 나팔 · 물살 = 물자국 · 도장 = 붓

const cache = new Map<string, { url: string; w: number; h: number }>();

function pic(g: Grid): { url: string; w: number; h: number } {
  return { url: g.toCanvas().toDataURL(), w: g.w, h: g.h };
}

function crop(g: Grid, x0: number, y0: number, w: number, h: number): Grid {
  const out = new Grid(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.px[y * w + x] = g.get(x + x0, y + y0);
  return out;
}

/** 빛 점 (가운데 진하고 둘레로 옅게) */
function lamp(g: Grid, cx: number, cy: number, c: number): void {
  for (let y = -3; y <= 3; y++)
    for (let x = -3; x <= 3; x++) {
      const d = Math.hypot(x, y);
      if (d > 3.2) continue;
      g.set(cx + x, cy + y, d < 1.2 ? 0xffffff : c, d < 2.2 ? 255 : 120);
    }
}

/** 칸 그림 (1배 — 잘림 검사가 같은 그림을 본다) */
export function drawThumb(id: string): Grid {
  const row = yachtShopRow(id);
  if (!row) return new Grid(1, 1);
  switch (row.kind) {
    case "furniture":
      return yachtShopFurniture(id as YachtShopFurnId, 0).g;
    case "flag":
      return yachtFlagArt(id as YachtFlagId, 1).g;
    case "plate":
      return yachtPlateArt(id as YachtPlateId, 14).g;
    case "decal": {
      const d = dressYacht({ tier: 1, design: "modern", gear: { decal: id } });
      const img = composeDressed({ ...d, flag: null, plate: null, signal: null });
      const hb = d.art.hullBox;
      // 옆구리 한 조각을 둥근 판으로 (칸 끝에서 그림이 잘려 보이지 않게 둘레 2칸 비우고 테)
      const c = crop(img, hb.x + 4, hb.y + hb.h - 22, 44, 24);
      for (let y = 0; y < c.h; y++)
        for (let x = 0; x < c.w; x++) {
          const edge = x <= 1 || y <= 1 || x >= c.w - 2 || y >= c.h - 2;
          const corner = (x < 4 || x > c.w - 5) && (y < 4 || y > c.h - 5) && Math.hypot(x < 4 ? 4 - x : x - (c.w - 5), y < 4 ? 4 - y : y - (c.h - 5)) > 2.5;
          if (edge || corner) c.px[y * c.w + x] = 0;
        }
      const out = new Grid(c.w, c.h);
      out.draw(c, 0, 0);
      out.outline(0x1a1d2e);
      return out;
    }
    case "navLight": {
      const g = new Grid(30, 14);
      const n = NAV_LIGHTS[id as NavLightId];
      lamp(g, 5, 7, n.port);
      lamp(g, 15, 7, n.mast);
      lamp(g, 25, 7, n.star);
      return g;
    }
    case "deckLight": {
      const g = new Grid(30, 14);
      const c = DECK_LIGHTS[id as DeckLightId];
      for (const x of [5, 15, 25]) lamp(g, x, 7, c);
      return g;
    }
    case "underLight": {
      const g = new Grid(32, 16);
      const c = UNDER_LIGHTS[id as UnderLightId];
      for (let x = 2; x < 30; x++)
        for (let y = 2; y < 14; y++) {
          const d = Math.abs(y - 8) / 6;
          const e = Math.min(1, (x - 1) / 4, (30 - x) / 4);
          if (d < 1) g.set(x, y, c, Math.round(220 * (1 - d) * e * (0.6 + 0.4 * Math.sin(x * 0.5))));
        }
      return g;
    }
    case "wake": {
      const w = yachtWakeArt(id as YachtWakeId, 40, 10, 0);
      return w.g;
    }
    case "horn": {
      // 놋쇠 나팔
      const g = new Grid(24, 20);
      for (let x = 4; x < 20; x++) {
        const r = x < 10 ? 2 : Math.round(2 + (x - 10) * 0.5);
        for (let y = 10 - r; y <= 10 + r; y++) g.set(x, y, y < 10 ? 0xffe9a0 : y === 10 + r ? 0xc8913a : 0xf2c45a);
      }
      g.rect(2, 9, 3, 3, 0x8e6428);
      g.outline(0x5a3e18);
      return g;
    }
    case "paint": {
      const g = new Grid(18, 18);
      for (let i = 0; i < 12; i++) g.set(4 + i, 14 - i, 0x8e6238);
      g.rect(11, 2, 5, 5, id === "yp_special" ? 0xffd65a : id === "yp_reset" ? 0xf4f4f0 : 0xe8503a);
      g.outline(0x2a2030);
      return g;
    }
  }
  return new Grid(1, 1);
}

/** 목록 칸 그림 (dataURL · 1배 크기) */
export function yachtShopThumb(id: string): { url: string; w: number; h: number } {
  let hit = cache.get(id);
  if (!hit) cache.set(id, (hit = pic(drawThumb(id))));
  return hit;
}

/** 목록 칸(52×52) 안 확대 배수 — 가장 큰 쪽이 44px 안 (1배보다 작게는 안 줄인다 → 칸보다 큰 그림이 없어야 한다: 잘림 검사) */
export const THUMB_BOX = 52;
export const thumbScale = (w: number, h: number) => Math.max(1, Math.min(3, Math.floor(44 / Math.max(w, h * 1.2))));
