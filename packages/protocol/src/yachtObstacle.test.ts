import { describe, expect, it } from "vitest";
import { SEA_BUOYS, SEA_ROCKS } from "./sea";
import { MARINA_BERTHS } from "./seaMarina";
import { YACHT_DECK_DESIGNS, yachtGeom } from "./yachtDeck";
import { YACHT_CHANNEL_BUOYS, stepYacht, yachtAcceptPose, yachtCoastOk, yachtCoastStart, yachtHullRect, yachtNoGoAt, yachtObstacleAt, type YachtMotion, type YachtPose } from "./yachtSail";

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
    // 바위 서쪽에서 동쪽으로
    const m: YachtMotion = { x: r.x - r.rx - hb.w / 2 - 30, y: r.y + 12, vx: 0, vy: 0, f: 1 };
    expect(yachtCoastOk(g, m)).toBe(true);
    for (let i = 0; i < 400; i++) stepYacht(m, { ax: 1, ay: 0, run: true }, 33, 3, g);
    expect(yachtObstacleAt(yachtHullRect(g, m))).toBeNull();
    expect(m.x + hb.w / 2).toBeLessThan(r.x - r.rx + 4);
    expect(m.x + hb.w / 2).toBeGreaterThan(r.x - r.rx - 30);
  });

  it("이미 막힌 자리에 있으면(시작 자리가 부표에 걸침 등) 빠져나갈 수 있다 — 화면·서버 모두", () => {
    const g = yachtGeom("modern", 3)!;
    const b = YACHT_CHANNEL_BUOYS[1];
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

describe("12/10 「위로 달릴 때 물살이 안 보인다」 — 물살이 아니라 물길 부표에 막혀 배가 서 있던 것", () => {
  it("물길 초록 부표(1046,1173) 바로 아래에서 왼쪽을 보고 위로 밀면 — 옆모습 상자는 부표에 닿아 멈추고, 12/10부터는 뒷모습으로 돌아 좁은 선체로 부표 옆을 지나간다", () => {
    const g = yachtGeom("modern", 1)!;
    // 옆모습 그대로 미는 경우 (돌 수 없는 자리 — 예전 판정): 선체 위 끝이 부표에 닿아 멈춘다
    const side: YachtMotion = { x: 1075, y: 1266, vx: 0, vy: 0, f: -1 };
    const sideOnly = (p: YachtPose) => !p.o && yachtNoGoAt(g, p) === null;
    for (let i = 0; i < 240; i++) stepYacht(side, { ax: 0, ay: -1, run: false }, 16, 1, g, sideOnly);
    expect(side.vy).toBe(0);
    expect(yachtNoGoAt(g, { x: side.x, y: side.y - 1, f: -1 })).toBe("buoy");
    // 12/10 위·아래 방향: 위로 밀면 뒷모습(세로로 긴 좁은 상자)이 되어 부표(왼쪽 47px)를 비켜 위로 간다
    const m: YachtMotion = { x: 1075, y: 1266, vx: 0, vy: 0, f: -1 };
    for (let i = 0; i < 120; i++) stepYacht(m, { ax: 0, ay: -1, run: false }, 16, 1, g);
    expect(m.o).toBe(-1);
    expect(m.y).toBeLessThan(1266 - 40);
    // 부표가 없는 앞바다에서는 위로도 그대로 달린다 (물살 세기 = 배 속도)
    const open: YachtMotion = { x: 1500, y: 1300, vx: 0, vy: 0, f: -1 };
    for (let i = 0; i < 60; i++) stepYacht(open, { ax: 0, ay: -1, run: false }, 16, 1, g);
    expect(open.vy).toBeLessThan(-20);
  });
});
