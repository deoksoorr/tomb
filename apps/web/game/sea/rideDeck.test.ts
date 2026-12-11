import { describe, expect, it } from "vitest";
import { DIR, MARINA_DECKS, MARINA_FINGERS, MARINA_PLAZA, MARINA_SPINE, SEA_DECKS, SEA_JETSKIS, SEA_KAYAKS, type DirId } from "@tomb/protocol";
import { jetWaterAt, kayakWaterAt, rideArtBox, stepJet, stepKayak, stepTube, tubeWaterAt, type RideMotion } from "./seaRideLogic";

// 12/10 운영자 「튜브·제트스키·카약이 마리나 부잔교·말뚝·마루에 겹치면 안 된다」: 놀거리 그림 상자가 데크에 닿지 않게

/** 만조 (물 높이 1) */
const LEVEL = 1;
const pen = (a: { x: number; y: number; w: number; h: number }, r: { x: number; y: number; w: number; h: number }) => {
  const ox = Math.min(a.x + a.w, r.x + r.w) - Math.max(a.x, r.x);
  const oy = Math.min(a.y + a.h, r.y + r.h) - Math.max(a.y, r.y);
  return ox > 0 && oy > 0 ? Math.min(ox, oy) : 0;
};
const maxPen = (b: { x: number; y: number; w: number; h: number }) => Math.max(0, ...SEA_DECKS.map((d) => pen(b, d)));

/** 데크 쪽으로 계속 몰아 본다 → 그림 상자가 데크에 한 번도 겹치지 않는다 */
function ram(kind: "tube" | "jetski" | "kayak", from: { x: number; y: number }, ax: number, ay: number, dir: DirId): number {
  const m: RideMotion = { x: from.x, y: from.y, vx: 0, vy: 0, dir };
  let worst = 0;
  for (let i = 0; i < 300; i++) {
    if (kind === "tube") stepTube(m, { ax, ay }, 16, LEVEL, i * 16);
    else if (kind === "jetski") stepJet(m, { ax, ay }, 16);
    else stepKayak(m, { ax, ay }, 16, LEVEL, i * 16);
    worst = Math.max(worst, maxPen(rideArtBox(kind, m.dir, m.x, m.y)));
  }
  return worst;
}

describe("12/10 놀거리 그림 상자 × 마리나 데크", () => {
  const spineY = Math.round((MARINA_SPINE.y0 + MARINA_SPINE.y1) / 2);
  const cases: [string, { x: number; y: number }, number, number, DirId][] = [
    ["몸통 동쪽 끝 (서쪽으로)", { x: MARINA_SPINE.x1 + 70, y: spineY }, -1, 0, DIR.left],
    ["광장 서쪽 (동쪽으로)", { x: MARINA_PLAZA.x0 - 60, y: 820 }, 1, 0, DIR.right],
    ["손가락 B 서쪽 빈 물 (동쪽으로)", { x: MARINA_FINGERS[1].x0 - 70, y: 1170 }, 1, 0, DIR.right],
    ["몸통 북쪽 (남쪽으로)", { x: 600, y: MARINA_SPINE.y0 - 50 }, 0, 1, DIR.down],
  ];
  for (const kind of ["tube", "jetski", "kayak"] as const)
    for (const [name, from, ax, ay, dir] of cases)
      it(`${kind} · ${name}: 데크 위로 올라타지 않는다`, () => {
        expect(ram(kind, from, ax, ay, dir)).toBe(0);
      });
  it("카약 옆모습 그림(44px)은 가운데 한 점 판정만으로는 데크에 8px 겹치던 자리에서 막힌다", () => {
    const x = MARINA_SPINE.x1 + 1 + 7 + 4;
    expect(kayakWaterAt(x, spineY, LEVEL, DIR.left)).toBe(false);
    expect(kayakWaterAt(x + 30, spineY, LEVEL, DIR.left)).toBe(true);
    expect(MARINA_DECKS.length).toBeGreaterThan(5);
  });
  it("매어 둔 제트스키·카약 자리는 그대로 탈 수 있다", () => {
    for (const j of SEA_JETSKIS) expect(jetWaterAt(j.x, j.y, DIR.right)).toBe(true);
    for (const k of SEA_KAYAKS) {
      expect(kayakWaterAt(k.x, k.y, LEVEL, DIR.right)).toBe(true);
      expect(kayakWaterAt(k.x, k.y, LEVEL, DIR.down)).toBe(true);
    }
  });
  it("데크에 바짝 붙어 탄 놀거리는 갇히지 않고 빠져나온다 (예전 한 점 판정으로)", () => {
    const m: RideMotion = { x: MARINA_SPINE.x1 + 1 + 10 + 2, y: spineY, vx: 0, vy: 0, dir: DIR.right };
    expect(tubeWaterAt(m.x, m.y, LEVEL)).toBe(false);
    const x0 = m.x;
    for (let i = 0; i < 120; i++) stepTube(m, { ax: 1, ay: 0 }, 16, LEVEL, i * 16);
    expect(m.x).toBeGreaterThan(x0 + 10);
  });
});
