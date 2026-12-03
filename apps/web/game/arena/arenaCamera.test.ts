import { describe, expect, it } from "vitest";
import { ARENA_SPAWNS } from "@tomb/protocol";
import { ARENA_VIEW_BOX, ARENA_ZOOM_FLOOR, arenaFrameZoom, frameBounds } from "./arenaCamera";

const spawnsIn = (b: { x: number; y: number; w: number; h: number }) =>
  ARENA_SPAWNS.flat().every((p) => p.x - 10 >= b.x && p.x + 10 <= b.x + b.w && p.y - 30 >= b.y && p.y <= b.y + b.h);

describe("폰 눈싸움 카메라 (arenaCamera)", () => {
  it("상자 안에 두 팀 시작 자리가 모두 들어 있다", () => {
    expect(spawnsIn(ARENA_VIEW_BOX)).toBe(true);
  });

  it.each([
    ["세로 폰 390×844", 390, 844],
    ["가로 폰 844×390", 844, 390],
    ["작은 세로 폰 375×667", 375, 667],
  ])("%s: 기본 줌 2.5에서 멀리 보아 경기장이 한 화면에 들어온다", (_n, w, h) => {
    const z = arenaFrameZoom(w, h, 2.5);
    expect(z).toBeLessThan(2.5);
    expect(z).toBeGreaterThanOrEqual(ARENA_ZOOM_FLOOR);
    expect(w / z).toBeGreaterThanOrEqual(ARENA_VIEW_BOX.w);
    expect(h / z).toBeGreaterThanOrEqual(ARENA_VIEW_BOX.h);
    // 카메라 경계가 상자를 화면 가운데에 둔다 → 시작 자리가 모두 보인다
    const b = frameBounds(w / z, h / z, ARENA_VIEW_BOX);
    expect(b.w).toBeCloseTo(w / z);
    expect(spawnsIn(b)).toBe(true);
    expect(b.x + b.w / 2).toBeCloseTo(ARENA_VIEW_BOX.x + ARENA_VIEW_BOX.w / 2);
  });

  it("세로 폰: 맵 아래 빈 곳은 줄이되 경기장 아래 끝은 화면 80% 위 (단추 자리 비우기)", () => {
    const z = arenaFrameZoom(390, 844, 2.5);
    const vw = 390 / z;
    const vh = 844 / z;
    const b = frameBounds(vw, vh, ARENA_VIEW_BOX, 1440, 1024);
    const boxBottom = (ARENA_VIEW_BOX.y + ARENA_VIEW_BOX.h - b.y) / vh;
    expect(boxBottom).toBeLessThanOrEqual(0.8 + 1e-9);
    expect(b.y).toBeLessThanOrEqual(ARENA_VIEW_BOX.y);
    // 가운데에 둘 때보다 맵 밖이 덜 보인다
    const centered = frameBounds(vw, vh, ARENA_VIEW_BOX);
    expect(b.y + b.h - 1024).toBeLessThan(centered.y + centered.h - 1024);
    // 넓은 화면(태블릿)도 가로는 맵 안으로
    const wide = frameBounds(1600 / 1.5, 1000 / 1.5, ARENA_VIEW_BOX, 1440, 1024);
    expect(wide.x).toBeGreaterThanOrEqual(0);
    expect(wide.x + wide.w).toBeLessThanOrEqual(1440);
  });

  it("이미 멀리 보고 있으면 더 가까이 가지 않는다", () => {
    expect(arenaFrameZoom(1600, 1000, 1.5)).toBe(1.5);
  });

  it("아주 좁은 화면은 바닥 줌에서 멈추고, 경계는 상자 그대로 (경기장 안에서 따라간다)", () => {
    const z = arenaFrameZoom(300, 600, 2.5);
    expect(z).toBe(ARENA_ZOOM_FLOOR);
    expect(frameBounds(300 / z, 600 / z, ARENA_VIEW_BOX)).toMatchObject({ x: ARENA_VIEW_BOX.x, w: ARENA_VIEW_BOX.w });
  });

  it("이상한 화면 크기면 지금 줌 그대로", () => {
    expect(arenaFrameZoom(0, 0, 2.5)).toBe(2.5);
  });
});
