import { describe, expect, it } from "vitest";
import { BIG_FIRE_STUMPS, CAMPFIRES, COOK_SPOTS, FURNITURE, GOBLIN_ROUTES, SEATS } from "@tomb/protocol";
import { findPath } from "../logic/pathfind";
import { allFurnitureColliders, allProps, HAMMOCK_HALF, HAMMOCKS, inWater, interactables, propCollider, staticColliders, standable } from "./layout";
import { ResidentSim, residentSpots, wanderPoints } from "./life/residentSim";
import { RESIDENTS } from "./life/residentData";
import { villageBounds, walkGridOf } from "./portalWalk";
import { sparkColliders as managerColliders, sparkInteractables as managerInteractables, SPARK_LABEL as MANAGER_LABEL, nearSpark as nearManager, SPARK_SHOP as VILLAGE_MANAGER } from "./sparkLayout";

// 12/17 반짝 공방 반짝 씨 자리 (마을 관리인 시험을 그대로 옮김): 모닥불 왼쪽 해먹 위 — 모닥불 둘레(통나무·그루터기·요리 E)·해먹·벤치를 비키고, 길목을 막지 않고,
// 말 걸 자리에 설 수 있고, 주민·황금 고블린이 관리인 그림을 지나거나 그 위에 서지 않는다

type R = { x: number; y: number; w: number; h: number };
const overlap = (a: R, b: R) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const M = VILLAGE_MANAGER;
const fire = CAMPFIRES.find((c) => c.big)!;

describe("반짝 공방 반짝 씨 자리", () => {
  it("광장 큰 모닥불 왼쪽, 왼쪽 해먹 바로 위 (불에서 180px 안), 둘레 고리(통나무·그루터기)보다 바깥", () => {
    const d = Math.hypot(M.x - fire.x, M.y - fire.y);
    expect(d).toBeLessThan(180);
    expect(M.x).toBeLessThan(fire.x);
    const ham = HAMMOCKS[0];
    expect(Math.abs(M.x - ham.x)).toBeLessThanOrEqual(HAMMOCK_HALF);
    expect(M.y).toBeLessThan(ham.y - 20);
    expect(ham.y - M.y).toBeLessThan(60);
    for (const s of BIG_FIRE_STUMPS) expect(Math.hypot(M.x - (fire.x + s.dx), M.y - (fire.y + s.dy))).toBeGreaterThan(36);
    for (const f of FURNITURE.filter((f) => f.campfire === fire.id)) expect(Math.hypot(M.x - f.x, M.y - f.y), f.id).toBeGreaterThan(36);
  });

  it("몸 충돌은 하나, 맵 충돌에 들어 있고 다른 충돌·가구·소품·물과 겹치지 않는다 (둘레 12px도 비어 있다)", () => {
    const mine = managerColliders();
    expect(mine).toHaveLength(1);
    const all = staticColliders();
    const r = mine[0];
    expect(all.some((c) => c.x === r.x && c.y === r.y && c.w === r.w && c.h === r.h)).toBe(true);
    const others = [...all.filter((c) => !(c.x === r.x && c.y === r.y && c.w === r.w && c.h === r.h)), ...allFurnitureColliders()];
    const pad = { x: r.x - 12, y: r.y - 12, w: r.w + 24, h: r.h + 24 };
    expect(others.filter((c) => overlap(c, pad))).toEqual([]);
    for (const p of allProps()) {
      const c = propCollider(p);
      if (c) expect(overlap(c, pad), JSON.stringify(p)).toBe(false);
    }
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) expect(inWater(x, y)).toBe(false);
  });

  it("좌석·다른 E 자리·모닥불 요리 E와 떨어져 있다 (E가 엉뚱한 것을 잡지 않게)", () => {
    for (const s of SEATS) expect(Math.hypot(s.x - M.x, s.y - M.y), s.id).toBeGreaterThan(30);
    const [mine] = managerInteractables();
    for (const o of interactables()) {
      if (o.id === mine.id) continue;
      expect(Math.hypot(o.x - mine.x, o.y - mine.y), o.id).toBeGreaterThan(o.r + mine.r);
    }
    for (const c of COOK_SPOTS.filter((s) => s.map === "village")) expect(Math.hypot(c.x - mine.x, c.y - mine.y)).toBeGreaterThan(c.r + mine.r);
  });

  it("E 자리 하나 (portal:manager 「마을 관리인 말 걸기」) — 앞·옆 어디서든 설 수 있는 자리가 닿는다", () => {
    const list = managerInteractables();
    expect(list.map((i) => [i.id, i.portal, i.label])).toEqual([["portal:spark", "spark", MANAGER_LABEL]]);
    expect(interactables().some((o) => o.id === "portal:spark")).toBe(true);
    const i = list[0];
    for (const [dx, dy] of [[0, 12], [-12, 2], [12, 2]]) {
      const x = M.x + dx;
      const y = M.y + dy;
      expect(standable(x, y), `${x},${y}`).toBe(true);
      expect(Math.hypot(x - i.x, y - i.y)).toBeLessThanOrEqual(i.r);
    }
  });

  it("길목이 아니다: 관리인을 사이에 둔 길(서↔동·북↔남)과 모닥불 ↔ 광장 서쪽·광장 나무 길이 곧은 길보다 거의 돌아가지 않는다", () => {
    const mine = managerColliders();
    // 자동 걷기 격자 (portalWalk — 관리인 몸 충돌이 들어 있는 layout.staticColliders로 만든다)
    const g = walkGridOf(villageBounds(), [...staticColliders(), ...allFurnitureColliders()], inWater);
    const len = (p: { x: number; y: number }[] | null) => (p ? p.reduce((s, q, k) => (k ? s + Math.hypot(q.x - p[k - 1].x, q.y - p[k - 1].y) : 0), 0) : Infinity);
    const pairs: [{ x: number; y: number }, { x: number; y: number }][] = [
      [{ x: M.x - 28, y: M.y }, { x: M.x + 26, y: M.y }],
      [{ x: M.x, y: M.y - 30 }, { x: M.x, y: M.y + 26 }],
      [{ x: fire.x - 72, y: fire.y - 40 }, { x: 500, y: 410 }],
      [{ x: fire.x - 90, y: fire.y + 30 }, { x: 556, y: 400 }],
    ];
    for (const [a, b] of pairs) {
      const p = findPath(g, a, b);
      expect(p, `${a.x},${a.y} → ${b.x},${b.y}`).not.toBeNull();
      expect(len(p)).toBeLessThan(Math.hypot(b.x - a.x, b.y - a.y) + 32);
    }
    expect(mine[0].w).toBeLessThanOrEqual(12);
  });

  it("주민의 쉼 자리·들르는 점이 관리인 둘레에 없고, 걷는 길도 지나지 않는다 (여러 채널 · 한 시간)", { timeout: 60_000 }, () => {
    expect(nearManager(M.x, M.y - 10)).toBe(true);
    for (const def of RESIDENTS) {
      for (const p of residentSpots(def)) expect(nearManager(p.x, p.y), `${def.name} ${p.x},${p.y}`).toBe(false);
      for (const p of wanderPoints(def)) expect(nearManager(p.x, p.y), `${def.name} ${p.x},${p.y}`).toBe(false);
    }
    const T0 = Date.UTC(2026, 11, 3, 3);
    RESIDENTS.forEach((def, i) => {
      for (const seed of [1, 2]) {
        const sim = new ResidentSim(def, i, seed);
        for (let t = T0; t < T0 + 3_600_000; t += 1_000) {
          const p = sim.at(t);
          expect(nearManager(p.x, p.y), `${def.name} ch${seed} ${Math.round(p.x)},${Math.round(p.y)}`).toBe(false);
        }
      }
    });
  });

  it("황금 고블린 광장 길은 관리인 그림(발 ±10px, 키 30px)을 지나지 않는다", () => {
    for (const r of GOBLIN_ROUTES)
      r.pts.forEach(([x0, y0], k) => {
        const [x1, y1] = r.pts[(k + 1) % r.pts.length];
        for (let s = 0; s <= 40; s++) {
          const x = x0 + ((x1 - x0) * s) / 40;
          const y = y0 + ((y1 - y0) * s) / 40;
          expect(Math.abs(x - M.x) < 14 && y > M.y - 32 && y < M.y + 8, `${r.zone} ${Math.round(x)},${Math.round(y)}`).toBe(false);
        }
      });
  });
});
