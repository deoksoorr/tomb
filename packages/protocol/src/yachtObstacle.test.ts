import { describe, expect, it } from "vitest";
import { SEA_BUOYS, SEA_ROCKS } from "./sea";
import { MARINA_BERTHS } from "./seaMarina";
import { YACHT_DECK_DESIGNS, yachtDock, yachtGeom } from "./yachtDeck";
import { YACHT_BUMP_MIN_V, yachtFarmBump } from "./yachtMeet";
import { SEA_FARM_C, seaFarmRectHit } from "./seaFarm";
import { YACHT_CHANNEL_BUOYS, stepYacht, yachtAcceptPose, yachtCoastOk, yachtCoastStart, yachtHullRect, yachtNoGoAt, yachtObstacleAt, yachtWetRect, type YachtMotion, type YachtPose } from "./yachtSail";

// 12/10 운영자 「배가 바위를 뚫고 지나간다」: 연안 운전 중 바위·부표·부두 판에 선체가 닿으면 못 간다 (서버 yachtAcceptPose도 같은 판정)

const geoms = YACHT_DECK_DESIGNS.flatMap((d) => [1, 2, 3].map((t) => yachtGeom(d, t)!)).filter(Boolean);

describe("요트 고정물 충돌", () => {
  it("먼바다 바위섬·바닷가 부표·물길 부표 위로는 선체를 놓을 수 없다", () => {
    const g = yachtGeom("modern", 2)!;
    const deep = SEA_ROCKS.filter((r) => r.y > 1000);
    expect(deep.length).toBeGreaterThan(0);
    for (const r of deep) expect(yachtObstacleAt({ x: r.x - 20, y: r.y - 10, w: 40, h: 20 })).toBe("rock");
    // 바위섬 서쪽에서 다가가면 바위에 닿는다 (선체 동쪽 끝이 바위 서쪽 끝을 넘는 자리)
    const w = deep.reduce((a, b) => (b.x - b.rx < a.x - a.rx ? b : a));
    const hb = yachtHullRect(g, { x: 0, y: 0, f: 1 });
    expect(yachtNoGoAt(g, { x: w.x - w.rx - hb.w / 2 + 6, y: w.y + 8, f: 1 })).toBe("rock");
    for (const b of [...SEA_BUOYS.filter((b) => b.y > 850), ...YACHT_CHANNEL_BUOYS]) {
      const z = yachtNoGoAt(g, { x: b.x, y: b.y + 4, f: 1 });
      expect(z === "buoy" || z === "marina" || z === "lane" || z === "farm" || z === "edge", `${b.x},${b.y} ${z}`).toBe(true);
    }
  });

  it("운전하다 바위 쪽으로 밀어도 선체가 바위를 넘지 못한다", () => {
    const g = yachtGeom("catamaran", 3)!;
    const deep = SEA_ROCKS.filter((k) => k.y > 1000);
    const r = deep.reduce((a, b) => (b.x - b.rx < a.x - a.rx ? b : a));
    const hb = yachtHullRect(g, { x: 0, y: 0, f: 1 });
    // 바위 서쪽에서 동쪽으로 (12/12 바위가 양식장 남동쪽 큰 배 길 위로 옮겨 — 양식장 아래 물길 물높이 1424)
    const m: YachtMotion = { x: r.x - r.rx - hb.w / 2 - 30, y: Math.max(r.y + 12, 1424), vx: 0, vy: 0, f: 1 };
    expect(yachtCoastOk(g, m)).toBe(true);
    for (let i = 0; i < 400; i++) stepYacht(m, { ax: 1, ay: 0, run: true }, 33, 3, g);
    expect(yachtObstacleAt(yachtHullRect(g, m))).toBeNull();
    expect(m.x + hb.w / 2).toBeLessThan(r.x - r.rx + 4);
    expect(m.x + hb.w / 2).toBeGreaterThan(r.x - r.rx - 30);
  });

  it("이미 막힌 자리에 있으면(시작 자리가 부표에 걸침 등) 빠져나갈 수 있다 — 화면·서버 모두", () => {
    const g = yachtGeom("modern", 3)!;
    // 12/12 물길 부표 한 쌍을 없애 바다 쪽 빨간 부표(1326,730)로
    const b = SEA_BUOYS[2];
    const m: YachtMotion = { x: b.x, y: b.y + 6, vx: 0, vy: 0, f: 1 };
    expect(yachtCoastOk(g, m)).toBe(false);
    const from = { x: m.x, y: m.y, f: m.f };
    for (let i = 0; i < 60; i++) stepYacht(m, { ax: 0, ay: -1, run: false }, 33, 3, g);
    expect(m.y).toBeLessThan(from.y - 5);
    expect(yachtAcceptPose(g, from, { x: from.x, y: from.y - 3, f: 1 }, 100)).not.toBeNull();
  });

  it("칸마다·배마다 연안 시작 자리는 고정물에 걸리지 않는다", () => {
    const bad: string[] = [];
    for (const n of MARINA_BERTHS.map((b) => b.n)) for (const g of geoms) {
      const z = yachtNoGoAt(g, yachtCoastStart(n));
      if (z) bad.push(`${n}번 ${g.w}×${g.h} ${z}`);
    }
    expect(bad).toEqual([]);
  });
});

describe("12/12 물길 부표 한 쌍을 없앴다 (운영자 「요트 선착장과 양식장 사이 부표들 없애 줘」)", () => {
  it("예전 물길 초록 부표(1046,1173) 아래에서 옆모습 그대로 위로 밀어도 막히지 않고 달린다 · 앞바다도 위로 그대로", () => {
    expect(YACHT_CHANNEL_BUOYS).toHaveLength(0);
    const g = yachtGeom("modern", 1)!;
    const side: YachtMotion = { x: 1075, y: 1266, vx: 0, vy: 0, f: -1 };
    const sideOnly = (p: YachtPose) => !p.o && yachtNoGoAt(g, p) === null;
    for (let i = 0; i < 240; i++) stepYacht(side, { ax: 0, ay: -1, run: false }, 16, 1, g, sideOnly);
    expect(side.y).toBeLessThan(1266 - 60);
    const open: YachtMotion = { x: 1200, y: 1300, vx: 0, vy: 0, f: -1 };
    expect(yachtCoastOk(g, open)).toBe(true);
    for (let i = 0; i < 60; i++) stepYacht(open, { ax: 0, ay: -1, run: false }, 16, 1, g);
    expect(open.vy).toBeLessThan(-20);
  });
});

// 12/12 운영자 「부딪히면 다 튕겨 나가야」: 둥근 양식장 둘레에 들이받으면 부표·배끼리처럼 짧게 튕긴다 (원은 바깥 방향 · 튕긴 자리는 운전 판정이 받아 주는 물)
describe("요트 둥근 양식장 튕김 (yachtFarmBump)", () => {
  const cases = [
    { b: 5, d: "party", t: 3 },
    { b: 2, d: "modern", t: 1 },
    { b: 3, d: "catamaran", t: 2 },
  ] as const;
  it("정면·비스듬히 들이받으면 원 바깥으로 튕기고, 끝자리는 양식장에 안 닿고 운전 판정이 받아 준다 · 느리면 막기만", () => {
    let n = 0;
    for (const { b, d, t } of cases) {
      const g = yachtDock(b, d, t)!.g;
      for (const deg of [150, 180, 210, 120, 240]) {
        const a = (deg * Math.PI) / 180;
        // 둘레 밖에서 가운데 쪽으로 다가가다 막히기 직전 자리
        let p: YachtPose | null = null;
        for (let r = 520; r > 150; r -= 2) {
          const q: YachtPose = { x: SEA_FARM_C.x + Math.cos(a) * r, y: SEA_FARM_C.y + Math.sin(a) * r, f: Math.cos(a) < 0 ? 1 : -1 };
          if (yachtNoGoAt(g, q, b) === "farm") break;
          if (yachtCoastOk(g, q, b)) p = q;
        }
        if (!p) continue;
        for (const skew of [0, 0.5]) {
          const vx = -Math.cos(a) - Math.sin(a) * skew;
          const vy = -Math.sin(a) + Math.cos(a) * skew;
          const L = Math.hypot(vx, vy);
          const v = { x: (vx / L) * 60, y: (vy / L) * 60 };
          const ahead: YachtPose = { ...p, x: p.x + v.x * 0.06 + (vx / L) * 4, y: p.y + v.y * 0.06 + (vy / L) * 4 };
          if (yachtNoGoAt(g, ahead, b) !== "farm") continue;
          const hit = yachtFarmBump(g, p, v, yachtWetRect(g, ahead), (gg, q) => yachtCoastOk(gg, q, b));
          expect(hit, `${d}${t} ${deg}° ${skew}`).not.toBeNull();
          // 튕긴 쪽 = 양식장에서 멀어지는 쪽, 끝자리는 들이받은 자리보다 양식장에서 멀다
          expect(Math.hypot(hit!.to.x - SEA_FARM_C.x, hit!.to.y - SEA_FARM_C.y)).toBeGreaterThan(Math.hypot(p.x - SEA_FARM_C.x, p.y - SEA_FARM_C.y));
          expect(yachtCoastOk(g, hit!.to, b)).toBe(true);
          expect(seaFarmRectHit(yachtWetRect(g, hit!.to))).toBe(false);
          // 느리게 대면 튕기지 않는다
          const slow = { x: (vx / L) * (YACHT_BUMP_MIN_V - 4), y: (vy / L) * (YACHT_BUMP_MIN_V - 4) };
          expect(yachtFarmBump(g, p, slow, yachtWetRect(g, ahead), (gg, q) => yachtCoastOk(gg, q, b))).toBeNull();
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(12);
  });
});
