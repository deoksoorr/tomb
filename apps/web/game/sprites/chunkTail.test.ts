import { describe, expect, it } from "vitest";
import { fillChunkTail } from "./chunkTail";

const px = (a: Uint8ClampedArray, size: number, x: number, y: number) => Array.from(a.subarray((y * size + x) * 4, (y * size + x) * 4 + 4));

/** 맵 안쪽 w×h만 (x, y)마다 다른 불투명 색으로 칠한 덩어리 */
function chunk(size: number, w: number, h: number): Uint8ClampedArray {
  const a = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = (y * size + x) * 4;
      a[j] = x * 10;
      a[j + 1] = y * 10;
      a[j + 2] = 7;
      a[j + 3] = 255;
    }
  return a;
}

describe("fillChunkTail (맵 끝 바닥 덩어리의 빈 칸)", () => {
  it("투명한 칸이 하나도 남지 않는다", () => {
    for (const [w, h] of [[3, 8], [8, 5], [3, 5], [1, 1], [7, 7]]) {
      const a = chunk(8, w, h);
      fillChunkTail(a, 8, w, h);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) expect(px(a, 8, x, y)[3]).toBe(255);
    }
  });

  it("맨 끝 열·행은 첫 열·행과 같다 (텍스처 반대쪽을 집어도 경계 픽셀과 같은 색)", () => {
    const a = chunk(8, 3, 5);
    fillChunkTail(a, 8, 3, 5);
    for (let y = 0; y < 8; y++) expect(px(a, 8, 7, y)).toEqual(px(a, 8, 0, y));
    for (let x = 0; x < 8; x++) expect(px(a, 8, x, 7)).toEqual(px(a, 8, x, 0));
  });

  it("그 사이 빈 칸은 맵 끝 열·행을 이어 붙인다", () => {
    const a = chunk(8, 3, 5);
    fillChunkTail(a, 8, 3, 5);
    for (let y = 0; y < 5; y++) for (let x = 3; x < 7; x++) expect(px(a, 8, x, y)).toEqual(px(a, 8, 2, y));
    for (let y = 5; y < 7; y++) for (let x = 0; x < 8; x++) expect(px(a, 8, x, y)).toEqual(px(a, 8, x, 4));
  });

  it("맵 안쪽 그림은 바꾸지 않고, 꽉 찬 덩어리는 그대로", () => {
    const a = chunk(8, 3, 5);
    const before = a.slice();
    fillChunkTail(a, 8, 3, 5);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) expect(px(a, 8, x, y)).toEqual(px(before, 8, x, y));
    const full = chunk(8, 8, 8);
    const copy = full.slice();
    fillChunkTail(full, 8, 8, 8);
    expect(full).toEqual(copy);
  });
});
