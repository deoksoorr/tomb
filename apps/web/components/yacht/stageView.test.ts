import { describe, expect, it } from "vitest";
import { dressWake, dressYacht } from "@/game/sea/yacht/yachtDress";
import type { YachtWakeId } from "@/game/sea/yacht/yachtShopArt";
import type { Grid } from "@/game/sprites/pixel";
import { YACHT_DESIGN_IDS } from "@/lib/yacht/catalog";
import { YACHT_SHOP } from "@/lib/yacht/shopCatalog";
import { opaqueBox, STAGE_H, STAGE_W, stageView, tryFurn, type StageFocus } from "./stageView";
import { drawThumb, THUMB_BOX, thumbScale } from "./yachtShopThumb";

// 12/10 선박용품점 잘림 검사: 왼쪽 미리보기(YachtStage — 같은 stageView)에서 고른 물건이 캔버스 안에 다 들어오는지,
// 목록 칸 그림(yachtShopThumb)이 칸(52px) 안에 들어오고 그림 칸 가장자리에 닿지 않는지. 디자인 5 × 단계 3 × 판 3 × 방향·장면 전부.

const CONCEPTS = ["default", "winter", "christmas"] as const;
const focusOf = (kind: string): StageFocus => (kind === "furniture" ? "furn" : kind === "flag" ? "flag" : kind === "plate" ? "plate" : kind === "wake" ? "stern" : "all");

function inView(v: { s: number; x0: number; y0: number }, g: Grid, ox: number, oy: number): boolean {
  const b = opaqueBox(g, ox, oy);
  if (!b) return true;
  return b.x0 >= v.x0 && b.y0 >= v.y0 && b.x1 <= v.x0 + STAGE_W / v.s && b.y1 <= v.y0 + STAGE_H / v.s;
}

describe("선박용품점 미리보기 잘림", () => {
  it("84종 × 디자인 5 × 단계 3 × 판 3 × 방향(가구 4)·장면(깃발 3·물살 2) — 고른 물건이 캔버스 밖으로 0픽셀", () => {
    let checked = 0;
    const bad: string[] = [];
    for (const design of YACHT_DESIGN_IDS)
      for (const tier of [1, 2, 3] as const)
        for (const concept of CONCEPTS) {
          const base = { tier, design, deck: [], gear: {} };
          const plain = dressYacht(base, { concept });
          // 배 전체 (도장·무늬·조명·뱃고동 = all)
          for (const r of YACHT_SHOP.filter((x) => ["paint", "decal", "navLight", "deckLight", "underLight", "horn"].includes(x.kind))) {
            const d = r.kind === "decal" ? dressYacht({ ...base, gear: { decal: r.id } }, { concept }) : plain;
            const v = stageView(d, "all", null, null);
            checked++;
            const ok = inView(v, d.art.hull, 0, 0) && inView(v, d.art.rig, 0, 0) && inView(v, d.art.front, 0, 0) && (!d.decal || (inView(v, d.decal.hull, 0, 0) && inView(v, d.decal.front, 0, 0)));
            if (!ok) bad.push(`${r.id} ${design}${tier} ${concept}`);
          }
          // 가구 (그 방향으로 첫 빈 칸)
          for (const r of YACHT_SHOP.filter((x) => x.kind === "furniture"))
            for (const dir of r.dirs === 4 ? [0, 1, 2, 3] : [0]) {
              const f = tryFurn(plain, base, r.id, dir, concept);
              if (!f) continue;
              const v = stageView(plain, focusOf("furniture"), f, null);
              checked++;
              if (!inView(v, f.g, f.x, f.y)) bad.push(`${r.id} d${dir} ${design}${tier} ${concept}`);
            }
          // 깃발 · 이름판 (펄럭임·흐름 3장면)
          for (const r of YACHT_SHOP.filter((x) => x.kind === "flag" || x.kind === "plate"))
            for (let frame = 0; frame < 3; frame++) {
              const d = dressYacht({ ...base, gear: { [r.kind]: r.id } }, { concept, frame });
              const v = stageView(d, focusOf(r.kind), null, null);
              checked++;
              const it = r.kind === "flag" ? d.flag! : d.plate!;
              if (!inView(v, it.g, it.x, it.y)) bad.push(`${r.id} f${frame} ${design}${tier} ${concept}`);
            }
          // 물살 (두 장면 — 가장 긴 3단계 포함)
          for (const r of YACHT_SHOP.filter((x) => x.kind === "wake"))
            for (let frame = 0; frame < 2; frame++) {
              const wk = dressWake(plain, r.id as YachtWakeId, frame);
              const v = stageView(plain, "stern", null, wk);
              checked++;
              if (!inView(v, wk.g, wk.x, wk.y)) bad.push(`${r.id} f${frame} ${design}${tier} ${concept}`);
              if (v.s !== 2) bad.push(`${r.id} ${design}${tier} 물살이 1배로 작아짐`);
            }
        }
    expect(bad).toEqual([]);
    expect(checked).toBeGreaterThan(6500);
  }, 120_000);

  it("목록 칸 그림 84종: 칸(52px) 안, 그림 칸 가장자리에 닿지 않는다", () => {
    const bad: string[] = [];
    for (const r of YACHT_SHOP) {
      const g = drawThumb(r.id);
      const k = thumbScale(g.w, g.h);
      if (g.w * k > THUMB_BOX || g.h * k > THUMB_BOX) bad.push(`${r.id} 칸보다 큼 ${g.w * k}×${g.h * k}`);
      for (let x = 0; x < g.w; x++) if ((g.px[x] & 255) || (g.px[(g.h - 1) * g.w + x] & 255)) bad.push(`${r.id} 위아래 끝`);
      for (let y = 0; y < g.h; y++) if ((g.px[y * g.w] & 255) || (g.px[y * g.w + g.w - 1] & 255)) bad.push(`${r.id} 좌우 끝`);
    }
    expect([...new Set(bad)]).toEqual([]);
  });
});
