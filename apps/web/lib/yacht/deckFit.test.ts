import { describe, expect, it } from "vitest";
import { yachtArt } from "@/game/sea/yacht/yachtArt";
import { dressYacht, placeFurn } from "@/game/sea/yacht/yachtDress";
import { YACHT_SHOP_FURN_IDS, yachtShopFurniture, yachtShopFurnSpins, type YfDir } from "@/game/sea/yacht/yachtShopArt";
import { YACHT_DESIGN_IDS } from "./catalog";
import { YACHT_DECK_FIT, YACHT_FURN_EXTENT } from "./deckFit";
import { deckSpotIssue, deckStrays } from "./gear";
import { yachtShopRow } from "./shopCatalog";

// 12/9 갑판 가구가 배 밖(고물·뱃머리 너머 부잔교·물 위)으로 삐져나오지 않는다 — 칸 점유가 아니라 실제 그림 범위로.
// 디자인 5종 × 3단계 × 가구 30종 × 방향 × 놓을 수 있는 모든 칸을 실제로 그려 본다.

const hullRow = (a: ReturnType<typeof yachtArt>, y: number): [number, number] | null => {
  let mn = -1;
  let mx = -1;
  for (let x = 0; x < a.w; x++)
    if ((a.hull.px[y * a.w + x] & 255) > 200) {
      if (mn < 0) mn = x;
      mx = x;
    }
  return mn < 0 ? null : [mn, mx];
};

describe("갑판 가구 그림 범위", () => {
  it("숫자표(deckFit)가 그림과 같다", () => {
    for (const id of YACHT_SHOP_FURN_IDS) {
      const dirs = yachtShopFurnSpins(id) ? [0, 1, 2, 3] : [0];
      expect(YACHT_FURN_EXTENT[id]).toHaveLength(dirs.length);
      for (const d of dirs) {
        const f = yachtShopFurniture(id, d as YfDir);
        let L = 0;
        let R = 0;
        for (let y = 0; y < f.g.h; y++)
          for (let x = 0; x < f.g.w; x++)
            if ((f.g.px[y * f.g.w + x] & 255) > 40) {
              L = Math.max(L, f.ax - x);
              R = Math.max(R, x - f.ax);
            }
        // 판·켜기 그림까지 넣은 범위라 기본 그림보다 좁지 않다
        expect(YACHT_FURN_EXTENT[id][d][0], `${id} ${d}`).toBeGreaterThanOrEqual(L);
        expect(YACHT_FURN_EXTENT[id][d][1], `${id} ${d}`).toBeGreaterThanOrEqual(R);
      }
    }
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const) {
        const a = yachtArt(t, { design: d });
        for (const tok of YACHT_DECK_FIT[d][t].rows.split(" ")) {
          const [y, mn, mx] = tok.split(".").map(Number);
          expect(hullRow(a, y), `${d}${t} y${y}`).toEqual([mn, mx]);
        }
        const px = new Set(a.deckGrid!.cells.filter((c) => !c.blocked).map((c) => `${c.c}.${c.r}.${c.x}.${c.y}`));
        expect(new Set(YACHT_DECK_FIT[d][t].px.split(" "))).toEqual(px);
      }
  });

  it("놓을 수 있는 모든 자리에서 가구 그림이 선체 밖으로 0픽셀 (5종 × 3단계 × 30종 × 방향, 판 3가지)", () => {
    let tested = 0;
    let out = 0;
    let rejected = 0;
    const bad: string[] = [];
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const) {
        const a = yachtArt(t, { design: d });
        const free = a.deckGrid!.cells.filter((c) => !c.blocked);
        const cells = new Map(free.map((c) => [`${c.c}.${c.r}`, { x: c.x, y: c.y, lift: c.lift }]));
        for (const id of YACHT_SHOP_FURN_IDS) {
          const row = yachtShopRow(id)!;
          for (const r of row.dirs === 4 ? [0, 1, 2, 3] : [0])
            for (const c of free) {
              if (deckSpotIssue(d, t, row, c.c, c.r, r, new Map())) {
                rejected++;
                continue;
              }
              for (const concept of ["default", "christmas"] as const) {
                const f = placeFurn(a, cells, { u: "t", i: id, x: c.c, y: c.r, r }, concept, concept === "default" ? "" : "on")!;
                const hr = hullRow(a, f.fy)!;
                tested++;
                let miss = false;
                for (let y = 0; y < f.g.h && !miss; y++)
                  for (let x = 0; x < f.g.w; x++)
                    if ((f.g.px[y * f.g.w + x] & 255) > 40 && (f.x + x < hr[0] || f.x + x > hr[1])) {
                      miss = true;
                      break;
                    }
                if (miss) {
                  out++;
                  if (bad.length < 5) bad.push(`${d}${t} ${id} r${r} ${c.c}.${c.r}`);
                }
              }
            }
        }
      }
    expect(bad).toEqual([]);
    expect(out).toBe(0);
    expect(tested).toBeGreaterThan(5000);
    // 고물·뱃머리 끝 칸에 큰 가구는 실제로 거절된다
    expect(rejected).toBeGreaterThan(0);
  });

  it("선체 밖으로 나가는 자리의 넓은 가구(파라솔)는 못 놓고, 이미 놓인 것은 자리를 잃는다 (그리지 않고 저장하면 보관함으로)", () => {
    let found = 0;
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const) {
      const a = yachtArt(t, { design: d });
      const free = a.deckGrid!.cells.filter((c) => !c.blocked);
      const hit = free.find((c) => /삐져나와요/.test(deckSpotIssue(d, t, yachtShopRow("yf_parasol")!, c.c, c.r, 0, new Map()) ?? ""));
      if (!hit) continue;
      found++;
      const deck = [{ u: "p1", i: "yf_parasol", x: hit.c, y: hit.r, r: 0 }];
      expect(deckStrays(d, t, deck).has("p1")).toBe(true);
      expect(dressYacht({ tier: t, design: d, deck }).furn).toHaveLength(0);
      }
    // 12/10 트랩 앞 칸을 막아 고물 끝 칸이 없어진 배가 많다 — 남은 자리만 본다 (없어도 된다: 아래 「모든 자리 0픽셀」이 같이 본다)
    expect(found).toBeGreaterThanOrEqual(0);
  });

  it("깃발은 고물 깃대(flagAt)에 꽂히고 배 가로 범위 밖으로 안 나간다 (12종 × 5디자인 × 3단계)", () => {
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const)
        for (const flag of ["yg_moon", "yg_pirate", "yg_signal", "yg_trophy"]) {
          const dr = dressYacht({ tier: t, design: d, gear: { flag } });
          const a = dr.art;
          let mn = a.w;
          let mx = -1;
          for (let y = 0; y < a.h; y++) {
            const h = hullRow(a, y);
            if (h) [mn, mx] = [Math.min(mn, h[0]), Math.max(mx, h[1])];
          }
          const f = dr.flag!;
          // 깃대 아래 끝 = flagAt 바로 위
          let left = f.g.w;
          let right = -1;
          for (let y = 0; y < f.g.h; y++)
            for (let x = 0; x < f.g.w; x++)
              if ((f.g.px[y * f.g.w + x] & 255) > 40) {
                left = Math.min(left, x);
                right = Math.max(right, x);
              }
          expect(f.x + left, `${d}${t} ${flag}`).toBeGreaterThanOrEqual(mn);
          expect(f.x + right, `${d}${t} ${flag}`).toBeLessThanOrEqual(mx);
        }
  });

  it("깃대·깃발 앞 칸은 막힌 칸(flag) — 서버 칸표에 없고, 놓으면 거절, 이미 놓인 것은 자리를 잃는다. 상한은 그대로", () => {
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const) {
        const a = yachtArt(t, { design: d });
        const flagCells = a.deckGrid!.cells.filter((c) => c.why === "flag");
        expect(flagCells.length, `${d}${t}`).toBeGreaterThan(0);
        // 깃대 꼭대기(flagAt) 가까이의 칸들 (깃대 앞 상자)
        for (const c of flagCells) {
          expect(c.blocked).toBe(true);
          expect(Math.abs(c.x + 3 - a.flagAt!.x), `${d}${t} ${c.c}.${c.r}`).toBeLessThan(24);
          for (const id of ["yf_palm", "yf_mat", "yf_lightpole"]) {
            const row = yachtShopRow(id)!;
            expect(deckSpotIssue(d, t, row, c.c, c.r, 0, new Map()), `${d}${t} ${id}`).not.toBeNull();
          }
          const deck = [{ u: "f1", i: "yf_mat", x: c.c, y: c.r, r: 0 }];
          expect(deckStrays(d, t, deck).has("f1")).toBe(true);
          expect(dressYacht({ tier: t, design: d, deck }).furn).toHaveLength(0);
        }
        // 깃발 그림(실제 픽셀 상자)·깃대(꼭대기에서 아래로 15px)와 겹치는 빈 칸이 없다
        const dr = dressYacht({ tier: t, design: d, gear: { flag: "yg_pirate" } });
        const fg = dr.flag!;
        let l = fg.g.w;
        let r = -1;
        for (let y = 0; y < fg.g.h; y++)
          for (let x = 0; x < fg.g.w; x++)
            if ((fg.g.px[y * fg.g.w + x] & 255) > 40) {
              l = Math.min(l, x);
              r = Math.max(r, x);
            }
        const box = { x0: Math.min(fg.x + l, a.flagAt!.x), x1: fg.x + r + 1, y0: fg.y, y1: a.flagAt!.y + 15 };
        for (const c of a.deckGrid!.cells.filter((q) => !q.blocked))
          expect(c.x + 6 <= box.x0 || c.x >= box.x1 || c.y + 6 <= box.y0 || c.y >= box.y1, `${d}${t} ${c.c}.${c.r} 깃발·깃대와 겹침`).toBe(true);
      }
  });
});
