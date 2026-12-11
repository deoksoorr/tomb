import { describe, expect, it } from "vitest";
import { ShoveOffset, YACHT_SHOVE_SNAP, yachtShoveStep, yachtShoveTarget } from "./yachtShove";

// 12/10 요트 선체 밀어내기: 선체 밖 가장 가까운 물로, 가까우면 바로·멀면 미끄러져 (순간이동처럼 튀지 않게)
const hull = { x: 100, y: 100, w: 180, h: 68 };
const swimBox = (x: number, y: number) => ({ x: x - 4, y: y - 5, w: 8, h: 5 });
const water = () => true;
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe("12/10 요트 선체 밀어내기", () => {
  it("선체 밖이면 그대로 (null)", () => {
    expect(yachtShoveTarget(90, 140, swimBox(90, 140), [hull], water)).toBeNull();
    expect(yachtShoveTarget(200, 99, swimBox(200, 99), [hull], water)).toBeNull();
  });
  it("뱃머리 쪽에 2px 걸치면 뱃머리 밖으로 (가장 가까운 쪽)", () => {
    const t = yachtShoveTarget(282, 140, swimBox(282, 140), [hull], water)!;
    expect(t.x).toBeGreaterThan(284);
    expect(t.y).toBe(140);
    expect(overlaps(swimBox(t.x, t.y), hull)).toBe(false);
  });
  it("가까운 쪽이 데크(물 아님)면 다른 쪽 물로", () => {
    const ok = (x: number) => x < 283 && x > 0;
    const t = yachtShoveTarget(282, 104, swimBox(282, 104), [hull], (x, y) => ok(x) && y > 0)!;
    expect(overlaps(swimBox(t.x, t.y), hull)).toBe(false);
    expect(t.y).toBeLessThan(100.5);
  });
  it("두 선체 사이에 끼면 둘 다 밖", () => {
    const h2 = { x: 288, y: 100, w: 100, h: 68 };
    const t = yachtShoveTarget(285, 130, swimBox(285, 130), [hull, h2], water)!;
    expect(overlaps(swimBox(t.x, t.y), hull) || overlaps(swimBox(t.x, t.y), h2)).toBe(false);
  });
  it("사방이 막히면 null (그 자리에 둔다)", () => {
    expect(yachtShoveTarget(150, 140, swimBox(150, 140), [hull], () => false)).toBeNull();
  });
  it("달리는 배가 다가오면 프레임마다 가장자리에 붙어 밀린다 (겹침 0 · 한 번에 SNAP 넘게 튀지 않음)", () => {
    const m = { x: 300, y: 140, vx: 0, vy: 0 };
    let h = { ...hull };
    for (let f = 0; f < 60; f++) {
      h = { ...h, x: h.x + 2.5 };
      const bx = m.x;
      yachtShoveStep(m, swimBox, [h], water, 16.7);
      expect(m.x - bx).toBeLessThanOrEqual(YACHT_SHOVE_SNAP);
      expect(overlaps(swimBox(m.x, m.y), h)).toBe(false);
    }
  });
  it("멀리 나가야 하면 한 프레임에 다 가지 않고 미끄러진다", () => {
    const m = { x: 190, y: 160, vx: 0, vy: 0 };
    const y0 = m.y;
    yachtShoveStep(m, swimBox, [hull], (x, y) => y < 100 || y > 175, 16.7);
    expect(Math.hypot(m.x - 190, m.y - y0)).toBeLessThanOrEqual(YACHT_SHOVE_SNAP + 0.05);
    for (let i = 0; i < 20; i++) yachtShoveStep(m, swimBox, [hull], (x, y) => y < 100 || y > 175, 16.7);
    expect(overlaps(swimBox(m.x, m.y), hull)).toBe(false);
  });
  it("선체 쪽으로 가던 속도는 버린다", () => {
    const m = { x: 282, y: 140, vx: -40, vy: 5 };
    yachtShoveStep(m, swimBox, [hull], water, 16.7);
    expect(m.vx).toBeCloseTo(0);
    expect(m.vy).toBe(5);
  });
  it("남의 화면 자리 밀기: 목표가 조금씩 커지면 그대로 따라가고, 0이 되면 미끄러져 돌아온다", () => {
    const o = new ShoveOffset();
    for (let i = 1; i <= 10; i++) {
      o.step(i * 2, 0, 16.7);
      expect(o.x).toBe(i * 2);
    }
    o.step(0, 0, 16.7);
    expect(o.x).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) o.step(0, 0, 16.7);
    expect(o.x).toBe(0);
  });
});
