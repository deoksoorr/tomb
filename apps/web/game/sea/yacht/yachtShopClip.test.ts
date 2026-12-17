import { describe, expect, it } from "vitest";
import { yachtArt } from "./yachtArt";
import { dressYacht } from "./yachtDress";
import { YACHT_SHOP } from "@/lib/yacht/shopCatalog";
import { YACHT_DESIGN_IDS } from "@/lib/yacht/catalog";
import type { Grid } from "../../sprites/pixel";
import {
  YACHT_FLAG_IDS,
  YACHT_PLATE_IDS,
  YACHT_SHOP_FURN_IDS,
  YACHT_WAKE_IDS,
  yachtFlagArt,
  yachtPlateArt,
  yachtShopFurniture,
  yachtShopFurnSpins,
  yachtWakeArt,
  type YfDir,
} from "./yachtShopArt";

// 12/10 선박용품 도트 잘림 검사: 그림 칸 맨 바깥 줄·열에 색이 닿으면 그 너머가 잘린 것으로 본다.

function edgeHits(g: Grid): number {
  let n = 0;
  for (let x = 0; x < g.w; x++) {
    if ((g.px[x] & 255) > 0) n++;
    if ((g.px[(g.h - 1) * g.w + x] & 255) > 0) n++;
  }
  for (let y = 0; y < g.h; y++) {
    if ((g.px[y * g.w] & 255) > 0) n++;
    if ((g.px[y * g.w + g.w - 1] & 255) > 0) n++;
  }
  return n;
}

export const CLIP = { checked: 0, failed: [] as string[] };
const check = (name: string, g: Grid) => {
  CLIP.checked++;
  if (edgeHits(g)) CLIP.failed.push(name);
};

describe("선박용품 그림 잘림 (칸 가장자리)", () => {
  it("가구 30종 × 4방향 × 판 3 × 켜기 그림 × 염색", () => {
    for (const id of YACHT_SHOP_FURN_IDS)
      for (const d of yachtShopFurnSpins(id) ? [0, 1, 2, 3] : [0])
        for (const concept of ["default", "winter", "christmas"] as const)
          for (const v of ["", "on", "open", "closed", "ring", "turn", "f1", "off", "on-f1"])
            for (const dye of [undefined, 0xa8282e, 0x1a1a20, 0xffffff]) check(`${id} d${d} ${concept} ${v} ${dye ?? ""}`, yachtShopFurniture(id, d as YfDir, { concept, v, ...(dye !== undefined ? { dye } : {}) }).g);
    expect(CLIP.failed.filter((f) => f.startsWith("yf_"))).toEqual([]);
  });
  it("깃발 12종 × 펄럭임 3장면 · 이름판 6종 × 3장면 × 글자 폭", () => {
    for (const id of YACHT_FLAG_IDS) for (let f = 0; f < 3; f++) check(`${id} f${f}`, yachtFlagArt(id, f).g);
    for (const id of YACHT_PLATE_IDS) for (let f = 0; f < 3; f++) for (const w of [14, 30, 44]) check(`${id} f${f} w${w}`, yachtPlateArt(id, w, f).g);
    expect(CLIP.failed.filter((f) => f.startsWith("yg_") || f.startsWith("yn_"))).toEqual([]);
  });
  it("엔진 물살 4종 × 2장면 × 디자인 5 × 단계 3 (상점 미리보기·게임 길이 모두)", () => {
    for (const id of YACHT_WAKE_IDS)
      for (let f = 0; f < 2; f++)
        for (const d of YACHT_DESIGN_IDS)
          for (const t of [1, 2, 3] as const) {
            const hb = yachtArt(t, { design: d }).hullBox;
            for (const len of [40, 90, 110, 140]) check(`${id} f${f} ${d}${t} len${len}`, yachtWakeArt(id, len, Math.max(10, Math.round(hb.h * 0.45)), f).g);
          }
    expect(CLIP.failed.filter((f) => f.startsWith("yw_"))).toEqual([]);
  });

  it("게임 안 배 그림: 디자인 5 × 단계 3 × 판 3 × 무늬 12 · 조명 16 — 선체·구조물·앞 난간·밤 불빛·무늬 층이 텍스처 끝에 닿지 않는다", () => {
    const lights = YACHT_SHOP.filter((r) => r.kind === "navLight" || r.kind === "deckLight" || r.kind === "underLight");
    const decals = YACHT_SHOP.filter((r) => r.kind === "decal");
    // 12/13 + 운영자 어업지도단속선 (1단계 한 장)
    for (const [d, t] of [...YACHT_DESIGN_IDS.flatMap((d) => ([1, 2, 3] as const).map((t) => [d, t] as const)), ["patrol", 1] as const, ...(["skiff", "lograft", "sloop"] as const).map((d) => [d, 1] as const)])
      for (const concept of ["default", "winter", "christmas"] as const) {
          const a = yachtArt(t, { design: d, concept, sails: "furled" });
          for (const k of ["hull", "rig", "front", "lit"] as const) check(`art ${d}${t} ${concept} ${k}`, a[k]);
          for (const r of [...lights, ...decals]) {
            const dr = dressYacht({ tier: t, design: d, gear: { [r.kind]: r.id } }, { concept, frame: 1 });
            check(`lit ${r.id} ${d}${t} ${concept}`, dr.lit);
            if (dr.decal) {
              check(`decal ${r.id} ${d}${t} ${concept} hull`, dr.decal.hull);
              check(`decal ${r.id} ${d}${t} ${concept} front`, dr.decal.front);
            }
          }
        }
    expect(CLIP.failed.filter((f) => /^(art|lit|decal) /.test(f))).toEqual([]);
  }, 120_000);

  it("합계 (보고용)", () => {
    expect(CLIP.checked).toBeGreaterThan(10_000);
    expect(CLIP.failed).toEqual([]);
  });
});
