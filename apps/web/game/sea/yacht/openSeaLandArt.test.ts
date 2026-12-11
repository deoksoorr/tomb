import { describe, expect, it } from "vitest";
import { OPEN_SEA, OPEN_SEA_LANDS, inLandPoly, landShoreDist, nearOpenSeaLand } from "@tomb/protocol";
import { DEEP_SIZE, REEF_SIZE } from "./openSeaDecorArt";
import { OPEN_SEA_DEEPS, OPEN_SEA_REEFS, OPEN_SEA_XMAS_BUOY, flotsamIn, FLOTSAM_CELL, nearIsland } from "./openSeaDecorPlan";
import { LAND_CHUNK, landChunkArt, landChunkList, landFx } from "./openSeaLandArt";

// 12/10 먼바다 큰 땅 그림: 조각 크기·빈 조각 · 랜드마크 불빛 · 폭포·물보라 자리 · 꾸미기가 땅을 피함

const alphaCount = (px: Uint32Array) => px.reduce((n, v) => n + ((v & 255) > 0 ? 1 : 0), 0);

describe("큰 땅 조각", () => {
  it("땅마다 조각이 있고, 조각은 128×128 · 땅 가운데 조각은 꽉 차 있다", () => {
    for (const l of OPEN_SEA_LANDS) {
      const list = landChunkList(l.id);
      expect(list.length).toBeGreaterThan(30);
      // 땅 안쪽 깊은 점이 들어 있는 조각
      let deep: [number, number] | null = null;
      for (const [cx, cy] of list) {
        const x = (cx + 0.5) * LAND_CHUNK;
        const y = (cy + 0.5) * LAND_CHUNK;
        if (landShoreDist(l, x, y) < -260 && landShoreDist(l, x, y + LAND_CHUNK) < -200) {
          deep = [cx, cy];
          break;
        }
      }
      expect(deep, l.id).not.toBeNull();
      const g = landChunkArt(l.id, deep![0], deep![1])!;
      expect({ w: g.w, h: g.h }).toEqual({ w: LAND_CHUNK, h: LAND_CHUNK });
      expect(alphaCount(g.px)).toBe(LAND_CHUNK * LAND_CHUNK);
    }
  });
  it("먼 바다 조각은 비어 있다 (null)", () => {
    expect(landChunkArt("isle", Math.floor((OPEN_SEA.x0 + 2600) / LAND_CHUNK), Math.floor(2300 / LAND_CHUNK))).toBeNull();
  });
  it("물가 조각에는 땅과 물(투명)이 같이 있다 · 겨울판도 같은 자리", () => {
    const l = OPEN_SEA_LANDS.find((q) => q.id === "isle")!;
    const [x, y] = l.pts[Math.floor(l.pts.length / 2)];
    const cx = Math.floor(x / LAND_CHUNK);
    const cy = Math.floor((y - 20) / LAND_CHUNK);
    for (const c of ["default", "winter", "christmas"] as const) {
      const g = landChunkArt("isle", cx, cy, c)!;
      const n = alphaCount(g.px);
      expect(n).toBeGreaterThan(200);
      expect(n).toBeLessThan(LAND_CHUNK * LAND_CHUNK);
    }
  });
});

describe("큰 땅 움직이는 것 · 불빛", () => {
  it("랜드마크마다 불빛이 있다 (성채 횃불 · 등대 등불 · 봉수대 불) · 크리스마스엔 전구가 더", () => {
    const kinds = new Set(OPEN_SEA_LANDS.flatMap((l) => landFx(l.id).lights.map((q) => q.k)));
    expect(kinds.has("torch")).toBe(true);
    expect(kinds.has("fire")).toBe(true);
    expect(kinds.has("window")).toBe(true);
    expect(landFx("isle").lamp).not.toBeNull();
    const n0 = OPEN_SEA_LANDS.reduce((n, l) => n + landFx(l.id).lights.length, 0);
    const n1 = OPEN_SEA_LANDS.reduce((n, l) => n + landFx(l.id, "christmas").lights.length, 0);
    expect(n1).toBeGreaterThan(n0 + 20);
    // 불빛은 땅 위 (해안선 다각형을 위로 솟은 만큼 쓸어 올린 모양 안)
    for (const l of OPEN_SEA_LANDS) for (const q of landFx(l.id).lights) expect(nearOpenSeaLand(q.x, q.y, 2)).toBe(true);
  });
  it("폭포는 남쪽 물가 절벽에서 떨어지고, 물보라는 남쪽 물가에 · 갈매기는 둥지 위", () => {
    let falls = 0;
    for (const l of OPEN_SEA_LANDS) {
      const f = landFx(l.id);
      for (const q of f.falls) {
        falls++;
        expect(q.y1 - q.y0).toBeGreaterThan(20);
        expect(inLandPoly(l.pts, q.x, q.y1 - 3)).toBe(true);
        expect(inLandPoly(l.pts, q.x, q.y1 + 12)).toBe(false);
      }
      expect(f.splash.length).toBeGreaterThan(5);
      for (const s of f.splash) expect(Math.abs(landShoreDist(l, s.x, s.y))).toBeLessThan(12);
      expect(f.gulls.length).toBeGreaterThan(0);
    }
    expect(falls).toBeGreaterThanOrEqual(3);
  });
});

describe("꾸미기가 큰 땅을 피한다", () => {
  it("산호 여울·깊은 물·크리스마스 부표·떠다니는 것이 땅 위에 없다", () => {
    for (const r of OPEN_SEA_REEFS) expect(nearOpenSeaLand(r.x, r.y, Math.max(REEF_SIZE.w, REEF_SIZE.h) / 2 + 20)).toBe(false);
    for (const d of OPEN_SEA_DEEPS) expect(nearOpenSeaLand(d.x, d.y, DEEP_SIZE.h / 2)).toBe(false);
    expect(nearOpenSeaLand(OPEN_SEA_XMAS_BUOY.x, OPEN_SEA_XMAS_BUOY.y, 300)).toBe(false);
    const C = FLOTSAM_CELL;
    let n = 0;
    for (let cy = 0; cy < OPEN_SEA.h / C; cy++)
      for (let cx = Math.floor(OPEN_SEA.x0 / C); cx < (OPEN_SEA.x0 + OPEN_SEA.w) / C; cx++) {
        const f = flotsamIn(cx, cy, 0);
        if (!f) continue;
        n++;
        expect(nearOpenSeaLand(f.x, f.y, 40)).toBe(false);
      }
    expect(n).toBeGreaterThan(20);
    // nearIsland(꾸미기·생물·플랑크톤이 쓰는 것)도 땅을 본다
    const l = OPEN_SEA_LANDS[1];
    expect(nearIsland(l.box.x + l.box.w / 2, l.box.y + l.box.h / 2, 10)).toBe(true);
  });
});
