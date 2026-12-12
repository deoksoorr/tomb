import { describe, expect, it } from "vitest";
import { APT_FLOOR_SKINS, APT_WALL_SKINS } from "@/lib/housing/aptSkins";
import { DEFAULT_FLOOR, DEFAULT_WALL } from "@/lib/housing/catalog";
import { floorGrid, wallCapColor, wallFaceColor, wallGrid, WALL_H } from "./art";
import { APT_FLOORS, APT_PAPERS, APT_WALL_CAP, APT_WALL_GLOW, APT_WALL_TRIM } from "./aptSkinArt";

// 12/12 「요즘 아파트 인테리어」 그림: 모두 자기 그림이 있고, 칸을 이어 붙여도 변형 때문에 줄이 생기지 않는다

type G = { w: number; h: number; px: Uint32Array };
const rgb = (q: number) => [q >>> 24, (q >>> 16) & 255, (q >>> 8) & 255];
const diff = (a: number, b: number) => {
  const p = rgb(a);
  const q = rgb(b);
  return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
};
const same = (a: G, b: G) => a.px.every((v, i) => v === b.px[i]);

/** 게임처럼 칸마다 변형을 골라 이어 붙인 판 */
function board(get: (v: number) => G, cw: number, ch: number, nx: number, ny: number, pick: (x: number, y: number) => number): G {
  const w = cw * nx;
  const px = new Uint32Array(w * ch * ny);
  for (let cy = 0; cy < ny; cy++)
    for (let cx = 0; cx < nx; cx++) {
      const g = get(pick(cx, cy));
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) px[(cy * ch + y) * w + cx * cw + x] = g.px[y * cw + x];
    }
  return { w, h: ch * ny, px };
}
/** 칸 경계(열 사이 15|0) 평균 색 차이 */
function colSeam(b: G, y0: number, y1: number): number {
  let s = 0;
  let n = 0;
  for (let y = y0; y < y1; y++)
    for (let x = 16; x < b.w; x += 16) {
      s += diff(b.px[y * b.w + x - 1], b.px[y * b.w + x]);
      n++;
    }
  return s / n;
}
function rowSeam(b: G): number {
  let s = 0;
  let n = 0;
  for (let y = 16; y < b.h; y += 16)
    for (let x = 0; x < b.w; x++) {
      s += diff(b.px[(y - 1) * b.w + x], b.px[y * b.w + x]);
      n++;
    }
  return s / n;
}

describe("아파트 바닥 15", () => {
  it.each(APT_FLOOR_SKINS.map((s) => s.id))("%s: 자기 그림, 빈 픽셀 없음, 변형을 섞어도 이음매 줄 없음", (id) => {
    expect(APT_FLOORS[id]).toBeTypeOf("function");
    const vs = [0, 1, 2, 3].map((v) => floorGrid(id, v));
    expect(same(vs[0], floorGrid(DEFAULT_FLOOR, 0))).toBe(false);
    for (const g of vs) expect(g.px.every((q) => (q & 255) === 255)).toBe(true);
    const mixed = board((v) => vs[v], 16, 16, 12, 12, (x, y) => (x * 5 + y * 3) % 4);
    const selfC = [0, 1, 2, 3].map((v) => colSeam(board(() => vs[v], 16, 16, 4, 1, () => v), 0, 16));
    const selfR = [0, 1, 2, 3].map((v) => rowSeam(board(() => vs[v], 16, 16, 1, 4, () => v)));
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    // 섞어 이어 붙인 경계가 같은 변형끼리 붙인 경계보다 눈에 띄게 진하면 변형 때문에 생긴 줄
    expect(colSeam(mixed, 0, mixed.h)).toBeLessThanOrEqual(avg(selfC) * 1.35 + 4);
    expect(rowSeam(mixed)).toBeLessThanOrEqual(avg(selfR) * 1.35 + 4);
  });
});

describe("아파트 벽지 15", () => {
  it.each(APT_WALL_SKINS.map((s) => s.id))("%s: 자기 벽면·걸레받이·윗면 색, 이음매 줄 없음", (id) => {
    expect(APT_PAPERS[id]).toBeTypeOf("function");
    expect(APT_WALL_TRIM[id]).toBeDefined();
    expect(wallCapColor(id)).toBe(APT_WALL_CAP[id]);
    const vs = [0, 1, 2, 3].map((v) => wallGrid(id, v));
    for (const g of vs) {
      expect([g.w, g.h]).toEqual([16, WALL_H]);
      expect(g.px.every((q) => (q & 255) === 255)).toBe(true);
    }
    // 걸레받이 = 벽지마다 정한 색 (기본 갈색 아님)
    expect(rgb(vs[0].px[(WALL_H - 3) * 16 + 4])).toEqual(rgb((APT_WALL_TRIM[id].base << 8) | 255));
    const mixed = board((v) => vs[v], 16, WALL_H, 12, 1, (x) => (x * 3) & 3);
    const selfC = [0, 1, 2, 3].map((v) => colSeam(board(() => vs[v], 16, WALL_H, 4, 1, () => v), 6, 35));
    expect(colSeam(mixed, 6, 35)).toBeLessThanOrEqual(selfC.reduce((a, b) => a + b, 0) / 4 * 1.35 + 4);
    expect(wallFaceColor(id)).not.toBe(wallFaceColor(DEFAULT_WALL));
  });
  it("기존 벽지는 갈색 걸레받이·어두운 천장 테 그대로", () => {
    for (const id of [DEFAULT_WALL, "wall_paper", "wall_iron"]) {
      const g = wallGrid(id, 0);
      expect(rgb(g.px[(WALL_H - 3) * 16 + 4])).toEqual([0x5a, 0x3a, 0x22]);
      expect(rgb(g.px[2 * 16 + 4])).toEqual([0x2a, 0x20, 0x18]);
    }
  });
  it("밤 빛은 무드 간접등 벽만", () => {
    expect(Object.keys(APT_WALL_GLOW)).toEqual(["wall_apt_cove"]);
  });
});
