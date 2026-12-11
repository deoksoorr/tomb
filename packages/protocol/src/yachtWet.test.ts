import { describe, expect, it } from "vitest";
import { MARINA_BERTHS, MARINA_FINGERS, MARINA_PLAZA, MARINA_SPINE } from "./seaMarina";
import { SEA_JETSKIS, SEA_KAYAKS, seaMarinaRideBlocked, seaRideBlocked, seaRideBoxBlocked } from "./sea";
import { YACHT_DECK_DESIGNS, YACHT_GEOM_RAW, yachtDock, yachtGeom } from "./yachtDeck";
import { YACHT_WET_SERVER_SLACK, inYachtWet, yachtDockPose, yachtHullRect, yachtWetRect } from "./yachtSail";

// 12/10 운영자 「튜브·제트스키·카약이 새 요트랑 그쪽 선착장(마리나)에도 겹치면 안 된다」

const geoms = YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => ({ d, t, g: yachtGeom(d, t)! })));

describe("12/10 물에 닿는 선체 상자 (yachtWetRect)", () => {
  it("디자인 15가지 모두 선체 상자(hb)를 덮고, 위로 솟은 것(돛대·조타실)은 빼서 갑판 위 끝보다 위로 가지 않는다", () => {
    for (const { g } of geoms) {
      expect(YACHT_GEOM_RAW[g.key].wb).toBeDefined();
      expect(g.wet.y).toBe(g.hb.y);
      expect(g.wet.x).toBeLessThanOrEqual(g.hb.x);
      expect(g.wet.x + g.wet.w).toBeGreaterThanOrEqual(g.hb.x + g.hb.w - 1);
      expect(g.wet.y + g.wet.h).toBeGreaterThanOrEqual(g.hb.y + g.hb.h);
      expect(g.wet.h).toBeLessThan(g.hb.h + 6);
    }
  });
  it("정박 칸에 놓은 배: 그림 좌표 → 월드와 같은 자리 (서쪽 칸은 좌우 뒤집힘)", () => {
    for (const b of MARINA_BERTHS)
      for (const { d, t, g } of geoms) {
        const dk = yachtDock(b.n, d, t)!;
        const r = yachtWetRect(g, yachtDockPose(dk));
        const ax0 = g.wet.x;
        const ax1 = g.wet.x + g.wet.w - 1;
        const wx = dk.flip ? [dk.ox + (g.w - 1 - ax1), dk.ox + (g.w - 1 - ax0)] : [dk.ox + ax0, dk.ox + ax1];
        expect(r.x).toBeCloseTo(wx[0], 5);
        expect(r.x + r.w - 1).toBeCloseTo(wx[1], 5);
        expect(r.y).toBeCloseTo(dk.oy + g.wet.y, 5);
      }
  });
  it("선체 상자(hb)와 거의 같은 자리 — 가운데가 맞는다", () => {
    for (const { g } of geoms)
      for (const f of [1, -1] as const) {
        const p = { x: 1000, y: 1200, f };
        const h = yachtHullRect(g, p);
        const w = yachtWetRect(g, p);
        expect(w.x).toBeLessThanOrEqual(h.x + 2);
        expect(w.x + w.w).toBeGreaterThanOrEqual(h.x + h.w - 1);
        expect(w.y).toBe(h.y);
      }
  });
  it("서버 판정은 가장자리 여유 안쪽만", () => {
    const r = { x: 100, y: 100, w: 180, h: 68 };
    expect(inYachtWet(r, 190, 130)).toBe(true);
    expect(inYachtWet(r, 101, 130, YACHT_WET_SERVER_SLACK)).toBe(false);
    expect(inYachtWet(r, 110, 130, YACHT_WET_SERVER_SLACK)).toBe(true);
    expect(inYachtWet(r, 99, 130)).toBe(false);
  });
});

describe("12/10 마리나 부잔교·말뚝·마루 — 놀거리 몸 상자", () => {
  const kayakSide = (x: number, y: number) => ({ x: x - 17, y: y - 4, w: 34, h: 8 });
  const kayakUp = (x: number, y: number) => ({ x: x - 5, y: y - 16, w: 10, h: 32 });
  it("옆으로 긴 카약 뱃머리가 몸통 동쪽 끝에 닿는 자리는 막힌다 (가운데 한 점 판정만으로는 지나가던 곳)", () => {
    const x = MARINA_SPINE.x1 + 1 + 7 + 3;
    const y = (MARINA_SPINE.y0 + MARINA_SPINE.y1) / 2;
    expect(seaRideBlocked(x + 1, y, 7)).toBe(false);
    expect(seaRideBoxBlocked(kayakSide(x, y))).toBe(true);
    expect(seaRideBoxBlocked(kayakSide(x + 20, y))).toBe(false);
  });
  it("세로 카약이 몸통 북쪽·손가락 쉼터 남쪽에 닿는 자리, 광장 서쪽·다리 말뚝 옆도 막힌다", () => {
    expect(seaRideBoxBlocked(kayakUp(600, MARINA_SPINE.y0 - 10))).toBe(true);
    expect(seaRideBoxBlocked(kayakUp(600, MARINA_SPINE.y0 - 20))).toBe(false);
    expect(seaRideBoxBlocked(kayakSide(MARINA_PLAZA.x0 - 12, 820))).toBe(true);
    const f = MARINA_FINGERS[1];
    expect(seaRideBoxBlocked(kayakSide(f.x0 - 15, 1170))).toBe(true);
  });
  it("12/11 빈 정박 칸 물은 몸 상자가 닿아도 막지 않는다 (서 있는 배 선체는 화면 yachtShove가) — 칸 번호 말뚝은 막는다", () => {
    const b = MARINA_BERTHS[3];
    expect(seaRideBoxBlocked(kayakSide(b.box.x1 + 12, (b.box.y0 + b.box.y1) / 2))).toBe(false);
    expect(seaRideBoxBlocked(kayakSide((b.box.x0 + b.box.x1) / 2, (b.box.y0 + b.box.y1) / 2))).toBe(false);
    expect(seaRideBoxBlocked(kayakSide(b.post.x + 20, b.post.y))).toBe(true);
  });
  it("매어 둔 제트스키·카약 자리는 그대로 탈 수 있다", () => {
    for (const j of SEA_JETSKIS) expect(seaRideBoxBlocked({ x: j.x - 14, y: j.y - 6, w: 28, h: 8 })).toBe(false);
    for (const k of SEA_KAYAKS) {
      expect(seaRideBoxBlocked(kayakSide(k.x, k.y))).toBe(false);
      expect(seaRideBoxBlocked(kayakUp(k.x, k.y))).toBe(false);
    }
  });
  it("서버: 마리나 판 위 놀거리 자리는 받지 않는다 (12/11 빈 칸 물은 받는다)", () => {
    expect(seaMarinaRideBlocked(600, 886)).toBe(true);
    expect(seaMarinaRideBlocked(236, 600)).toBe(true);
    expect(seaMarinaRideBlocked(MARINA_BERTHS[0].box.x0 + 20, MARINA_BERTHS[0].box.y0 + 20)).toBe(false);
    expect(seaMarinaRideBlocked(1100, 1100)).toBe(false);
  });
});
