import { describe, expect, it } from "vitest";
import { CAMP_HEIGHT, CAMP_PIER, CAMP_RAFTS, CAMP_WIDTH, SNOW_RAFT_SAFE, campRaftDeck, campRaftSpots, campWet, snowSafeSpot } from "@tomb/protocol";
import { SnowGrid } from "../world/snowNpc";
import { campStaticColliders, raftSnowOpen } from "./campLayout";

// 11/28 좌대 눈싸움: 공은 좌대 안팎으로 막힘 없이 날고(둘레 막이·오두막·입장권 막이에 박히지 않는다), 좌대 위 사람은 안 맞는다

/** 장면(CampScene campSolid)과 같은 굽기: 맵 충돌 + 입장권 없는 좌대 마루 막이(CampRafts zones), 물 위 칸은 뺀다 */
function grid(): SnowGrid {
  const zones = CAMP_RAFTS.map((r) => campRaftDeck(r));
  return new SnowGrid(CAMP_WIDTH, CAMP_HEIGHT).fill([...campStaticColliders(), ...zones], (x, y) => campWet(x, y));
}

/** (x0,y0) → (x1,y1) 바닥 길에서 처음 막힌 자리 (1px씩) */
function firstBlock(solid: (x: number, y: number) => boolean, x0: number, y0: number, x1: number, y1: number): { x: number; y: number } | null {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    if (solid(x, y)) return { x, y };
  }
  return null;
}

const center = (n: number) => {
  const r = CAMP_RAFTS.find((q) => q.n === n)!;
  return { x: r.x, y: r.y - 20 };
};
// 여덟 방향 (일자·대각선) × 140px
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
].map(([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)]);

describe("raft snowball flight", () => {
  const g = grid();
  const old = (x: number, y: number) => g.blocked(x, y);
  const now = (x: number, y: number) => !raftSnowOpen(x, y) && g.blocked(x, y);
  const inRaft = (p: { x: number; y: number } | null) => !!p && raftSnowOpen(p.x, p.y);

  it("예전 판정은 좌대 둘레에서 일자로 던진 공을 막았다 (재현)", () => {
    let walls = 0;
    for (const r of CAMP_RAFTS) for (const [dx, dy] of DIRS) if (inRaft(firstBlock(old, r.x, r.y - 20, r.x + dx * 140, r.y - 20 + dy * 140))) walls++;
    expect(walls).toBeGreaterThan(0);
  });

  it("좌대 안 → 밖: 여덟 방향 어디로 던져도 좌대 자리에서 막히지 않는다", () => {
    for (const r of CAMP_RAFTS)
      for (const [dx, dy] of DIRS) {
        const c = center(r.n);
        const b = firstBlock(now, c.x, c.y, c.x + dx * 140, c.y + dy * 140);
        expect(inRaft(b), `${r.n}번 (${dx.toFixed(1)},${dy.toFixed(1)}) ${JSON.stringify(b)}`).toBe(false);
      }
  });

  it("밖 → 좌대 안: 잔교·물·옆 좌대에서 일자·대각선으로 던져도 마루까지 들어간다", () => {
    for (const r of CAMP_RAFTS)
      for (const [dx, dy] of DIRS) {
        const c = center(r.n);
        const sx = c.x - dx * 100;
        const sy = c.y - dy * 100;
        const b = firstBlock(now, sx, sy, c.x, c.y);
        // 출발점이 다른 좌대 자리면 그 안의 막이도 비켜야 한다 — 어디서 막히든 좌대 자리면 안 된다
        expect(inRaft(b), `${r.n}번 ← (${dx.toFixed(1)},${dy.toFixed(1)}) ${JSON.stringify(b)}`).toBe(false);
      }
  });

  it("좌대 밖 막이(관리 부스 등)는 그대로 막는다", () => {
    expect(raftSnowOpen(CAMP_PIER.x0 + 4, CAMP_PIER.y)).toBe(false);
    const rects = campStaticColliders().filter((r) => !raftSnowOpen(r.x + r.w / 2, r.y + r.h / 2) && !campWet(r.x + r.w / 2, r.y + r.h / 2));
    expect(rects.length).toBeGreaterThan(50);
    for (const r of rects.slice(0, 50)) expect(now(r.x + r.w / 2, r.y + r.h / 2)).toBe(old(r.x + r.w / 2, r.y + r.h / 2));
  });

  it("좌대 마루·좌대 의자 사람만 안 맞는다 (판자 다리·잔교·물은 맞는다)", () => {
    expect(SNOW_RAFT_SAFE).toBe(true);
    for (const r of CAMP_RAFTS) {
      expect(snowSafeSpot("camp", r.x, r.y - 20)).toBe(true);
      expect(snowSafeSpot("camp", r.x, r.y - 20, null)).toBe(true);
      for (const id of campRaftSpots(r.n)) expect(snowSafeSpot("camp", 0, 0, id)).toBe(true);
      expect(snowSafeSpot("village", r.x, r.y - 20)).toBe(false);
      expect(snowSafeSpot("camp", r.x, r.y + 20)).toBe(false);
    }
    expect(snowSafeSpot("camp", 1150, CAMP_PIER.y)).toBe(false);
    // 1번 좌대 판자 다리 가운데 (잔교와 마루 사이)
    expect(snowSafeSpot("camp", CAMP_RAFTS[0].x - 18, CAMP_PIER.y + CAMP_PIER.w / 2 + 4)).toBe(false);
  });
});
