import { describe, expect, it } from "vitest";
import { AQ_DEFS, AQ_IDS, AQ_MINIS, aqEncode } from "@/lib/deep/aquaCatalog";
import { furnitureById } from "@/lib/housing/catalog";
import { footprint, SPIN_R0 } from "@/lib/housing/layout";
import { Grid } from "../sprites/pixel";
import { artUp, furnitureGrid, itemVariant } from "./art";
import { AQ_DRAW, AQ_FRAMES, AQ_SPIN, AQ_SPR } from "./aquariumArt";

// 12/5 심해 수족관 3종 그림 (시안 v3 aqua.js): 네 방향 크기 · 헤엄 장면 · 고른 미니어처 · 테 자리(잘림 없음)

const px = (g: Grid) => [...g.px].join(",");
const drawRaw = (id: string, dir: number, v: string) => {
  const f = furnitureById(id)!;
  const side = dir % 2 === 1;
  const g = new Grid((side ? f.h : f.w) * 16, (side ? f.w : f.h) * 16 + artUp(id));
  (dir === 0 ? AQ_DRAW[id] : dir === 1 ? AQ_SPIN[id].side : AQ_SPIN[id].back)(g, g.w, g.h, v);
  return g;
};

describe("심해 수족관 그림", () => {
  it("모든 미니어처(유람선 몬스터·동료 물고기)에 그림이 있다", () => {
    for (const m of AQ_MINIS) expect(AQ_SPR[m.id], m.id).toBeDefined();
  });

  it("네 방향 크기: 옆을 보면 가로·세로 칸이 바뀌고, 앞·옆·뒤 그림이 다르다", () => {
    for (const id of AQ_IDS) {
      const f = furnitureById(id)!;
      for (let r = SPIN_R0; r < SPIN_R0 + 4; r++) {
        const g = furnitureGrid(id, itemVariant(id, "m0", { r }))!;
        const fp = footprint(f, r);
        expect([g.w, g.h], `${id} r${r}`).toEqual([fp.w * 16, fp.h * 16 + AQ_DEFS[id].up]);
      }
      expect(px(furnitureGrid(id, "")!)).not.toBe(px(furnitureGrid(id, "d2")!));
      if (id !== "aq_bowl") expect(px(furnitureGrid(id, "")!)).not.toBe(px(furnitureGrid(id, "d1")!));
    }
  });

  it("헤엄 장면이 바뀌고, 고른 미니어처에 따라 그림이 바뀐다 (빈 수조 m0과 다르다)", () => {
    const mobs = AQ_MINIS.map((m) => m.id);
    for (const id of AQ_IDS) {
      const full = `m${aqEncode(mobs.slice(0, AQ_DEFS[id].minis)).toString(36)}`;
      expect(px(furnitureGrid(id, `${full}-f0`)!), id).not.toBe(px(furnitureGrid(id, `${full}-f12`)!));
      expect(px(furnitureGrid(id, `${full}-f5`)!), id).not.toBe(px(furnitureGrid(id, "m0-f5")!));
    }
  });

  it("잘림 없음: 모든 방향·장면·미니어처 조합에서 테 자리(맨 왼쪽·오른쪽 열, 맨 윗줄)를 비워 둔다", () => {
    const ids = AQ_MINIS.map((m) => m.id);
    for (const id of AQ_IDS) {
      const n = AQ_DEFS[id].minis;
      // 미니어처를 돌려 가며 끼워 본다 (전부 한 번씩은 각 칸에)
      for (let start = 0; start < ids.length; start += 1) {
        const pick = Array.from({ length: n }, (_, i) => ids[(start + i) % ids.length]);
        const v = `m${aqEncode(pick).toString(36)}`;
        for (let dir = 0; dir < 3; dir++)
          for (let f = 0; f < AQ_FRAMES; f += 5) {
            const g = drawRaw(id, dir, `${v}-f${f}`);
            for (let y = 0; y < g.h; y++) {
              expect(g.filled(0, y) || g.filled(g.w - 1, y), `${id} d${dir} f${f} y${y} 옆 테`).toBe(false);
            }
            for (let x = 0; x < g.w; x++) expect(g.filled(x, 0), `${id} d${dir} f${f} 윗 테`).toBe(false);
          }
      }
    }
  });
});
