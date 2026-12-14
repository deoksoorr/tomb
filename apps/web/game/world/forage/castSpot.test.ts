import { describe, expect, it } from "vitest";
import { DIR, MARINA_BERTHS, yachtDock, yachtDockAt, yachtHelmSpot, yachtSeatSpots, yachtToArt, type FishingSpot, type YachtPose } from "@tomb/protocol";
import { castHome, followLiveSpot } from "./castSpot";

// 12/14 실서버 v105 신고 「낚시 중에 박으면 보트는 밀리는데 찌는 그대로」: 닻 내린 요트가 밀리거나 돌면
// 찌 자리가 배 기준(발 자리 + 보는 쪽 × 던진 거리) 그대로 따라오는지.

const berth = MARINA_BERTHS[0]!;
const base = yachtDock(berth.n, "modern", 2)!;
const spotsAt = (p: YachtPose) => {
  const d = yachtDockAt(base, p);
  return { d, all: [...yachtSeatSpots(d), yachtHelmSpot(d)] };
};

describe("12/14 요트 갑판 찌는 배를 따라간다", () => {
  const A = spotsAt({ x: 1000, y: 600, f: 1 });

  it("배가 밀리면 찌도 같은 만큼 옮겨진다 (배 기준 자리 그대로)", () => {
    const B = spotsAt({ x: 1023, y: 588, f: 1 });
    for (const s0 of A.all) {
      const spot: FishingSpot = { ...s0 };
      const before = castHome(spot);
      expect(followLiveSpot(spot, B.all)).toBe(true);
      const after = castHome(spot);
      expect(after.x - before.x).toBeCloseTo(23);
      expect(after.y - before.y).toBeCloseTo(-12);
      // 그림(배) 기준 자리는 같다
      expect(yachtToArt(B.d, after.x, after.y)).toEqual(yachtToArt(A.d, before.x, before.y));
    }
  });

  it("배가 돌면(뒤집힘) 던진 쪽도 같이 돌고 거리는 그대로 — 찌가 선체 밖 같은 뱃전 쪽 물에", () => {
    const B = spotsAt({ x: 1000, y: 600, f: -1 });
    for (const s0 of A.all) {
      const spot: FishingSpot = { ...s0 };
      const before = castHome(spot);
      followLiveSpot(spot, B.all);
      const live = B.all.find((s) => s.id === s0.id)!;
      expect(spot).toEqual(live);
      expect(spot.cast).toBe(live.cast);
      const flipped = { [DIR.left]: DIR.right, [DIR.right]: DIR.left, [DIR.up]: DIR.down, [DIR.down]: DIR.up }[s0.facing];
      expect(spot.facing).toBe(flipped);
      const after = castHome(spot);
      // 발 자리에서 보는 쪽으로 그 배 자리의 던진 거리만큼 (옆으로 던지면 2px 위 — 원래 규칙)
      const off = (h: { x: number; y: number }, s: FishingSpot) => Math.abs(h.x - s.x) + Math.abs(h.y - s.y + (s.facing === DIR.left || s.facing === DIR.right ? 2 : 0));
      expect(off(after, spot)).toBe(live.cast);
      expect(off(before, s0)).toBe(s0.cast);
      // 배 기준 앞뒤(그림 x)는 같은 자리 (옆으로 던진 자리는 뱃머리·고물 쪽 그대로)
      expect(yachtToArt(B.d, after.x, after.y).x).toBeCloseTo(yachtToArt(A.d, before.x, before.y).x);
    }
  });

  it("지금 자리 목록에 없으면(닻을 올려 자리가 사라짐) 마지막 자리 그대로, 요트 자리가 아니면 건드리지 않는다", () => {
    const spot: FishingSpot = { ...A.all[0]! };
    expect(followLiveSpot(spot, [])).toBe(false);
    expect(spot).toEqual(A.all[0]);
    const shore: FishingSpot = { id: "f_10_20", water: "sea", x: 10, y: 20, facing: DIR.down };
    expect(followLiveSpot(shore, [{ ...shore, x: 99 }])).toBe(false);
    expect(shore.x).toBe(10);
  });
});
