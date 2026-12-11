"use client";

import { dyeHex } from "@tomb/protocol";
import type { Grid } from "@/game/sprites/pixel";
import { oceanCanvas } from "@/game/sea/marina/oceanTile";
import { yachtArt, type YachtTier } from "@/game/sea/yacht/yachtArt";
import type { YachtDesignId } from "@/lib/yacht/catalog";

// 12/9 마리나 사무소 창 요트 그림 (맵 그림 yachtArt 그대로 — 정박 모습: 물·선체·구조물·앞 난간 겹쳐 dataURL 한 장, 1배, 12/10 빈 여백은 잘라 낸다).
// 같은 모양은 한 번만 그린다 (디자인·단계·색 열쇠).

const pics = new Map<string, { url: string; w: number; h: number }>();

function draw(parts: { g: Grid; x?: number; y?: number }[], w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  for (const p of parts) {
    const img = ctx.createImageData(p.g.w, p.g.h);
    for (let i = 0; i < p.g.px.length; i++) {
      const v = p.g.px[i];
      img.data[i * 4] = (v >>> 24) & 255;
      img.data[i * 4 + 1] = (v >>> 16) & 255;
      img.data[i * 4 + 2] = (v >>> 8) & 255;
      img.data[i * 4 + 3] = v & 255;
    }
    const t = document.createElement("canvas");
    t.width = p.g.w;
    t.height = p.g.h;
    t.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(t, p.x ?? 0, p.y ?? 0);
  }
  return c;
}

/** 12/10 빈 물 여백을 잘라 낸 그림 (분양 창 카드 칸에 배가 작게 보이지 않게 — 그림 픽셀은 그대로) */
function tight(c: HTMLCanvasElement): { url: string; w: number; h: number } {
  const ctx = c.getContext("2d")!;
  const a = ctx.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width;
  let y0 = c.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (a[(y * c.width + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return { url: c.toDataURL(), w: c.width, h: c.height };
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  out.getContext("2d")!.drawImage(c, -x0, -y0);
  return { url: out.toDataURL(), w, h };
}

/** "#rrggbb"(특수색 "~g" 포함) → 0xRRGGBB, 없거나 틀리면 undefined (디자인 기본색) */
export function dyeNum(c: string | null | undefined): number | undefined {
  if (!c) return undefined;
  const h = dyeHex(c);
  return /^#[0-9a-f]{6}$/i.test(h) ? parseInt(h.slice(1), 16) : undefined;
}

/** 정박한 요트 그림 (hull·accent = 염색 색, 없으면 디자인 기본색) */
export function yachtPic(design: YachtDesignId, tier: YachtTier, hull?: string | null, accent?: string | null): { url: string; w: number; h: number } {
  const key = `${design}|${tier}|${hull ?? ""}|${accent ?? ""}`;
  const hit = pics.get(key);
  if (hit) return hit;
  const h = dyeNum(hull);
  const a = dyeNum(accent);
  const art = yachtArt(tier, { design, ...(h !== undefined ? { hull: h } : {}), ...(a !== undefined ? { accent: a } : {}), sails: "furled" });
  const pic = tight(draw([{ g: art.water }, { g: art.hull }, { g: art.rig }, { g: art.front }], art.w, art.h));
  pics.set(key, pic);
  return pic;
}

let seaUrl: string | null = null;
/** 미리보기 물빛 배경 (먼바다 물 타일) */
export const seaBg = () => (seaUrl ??= oceanCanvas().toDataURL());
