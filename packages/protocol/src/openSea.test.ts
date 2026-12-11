import { describe, expect, it } from "vitest";
import {
  OPEN_SEA,
  OPEN_SEA_BIG_P,
  OPEN_SEA_ISLANDS,
  OPEN_SEA_ISLAND_SIZE,
  OPEN_SEA_SCHOOL_N,
  holdSchool,
  initSchools,
  inOpenSea,
  openSeaIslandRect,
  openSeaIslandRects,
  openSeaNoGoAt,
  openSeaOk,
  openSeaStart,
  releaseSchools,
  schoolAt,
  schoolUnder,
  spawnSchool,
  tendSchools,
} from "./openSea";
import { yachtDepartPose, YACHT_DEPART_T, yachtAcceptPose } from "./yachtSail";
import { yachtGeom } from "./yachtDeck";

// 12/10 요트 2차 먼바다 순수 함수: 자리·섬·어군(15%·유지·이동)

const g = yachtGeom("modern", 3)!;

describe("먼바다 자리", () => {
  it("바닷가 맵과 겹치지 않는 먼 자리 · 칸마다 시작 자리가 먼바다 안 · 섬과 안 겹친다", () => {
    expect(OPEN_SEA.x0).toBeGreaterThan(2000);
    const seen = new Set<string>();
    for (let b = 1; b <= 12; b++) {
      const p = openSeaStart(b);
      expect(inOpenSea(p.x, p.y)).toBe(true);
      expect(openSeaOk(g, p)).toBe(true);
      seen.add(`${p.x},${p.y}`);
    }
    expect(seen.size).toBe(12);
  });
  it("[먼바다로] 출항은 물보라가 덮이면 먼바다 시작 자리 (연안은 그대로)", () => {
    const base = { x: 300, y: 1200, f: 1 as const };
    expect(yachtDepartPose(base, 4, true, YACHT_DEPART_T.short.cover + 0.01, true)).toEqual(openSeaStart(4));
    expect(inOpenSea(yachtDepartPose(base, 4, true, YACHT_DEPART_T.short.cover + 0.01).x, 0)).toBe(false);
  });
  it("먼바다 끝·섬은 못 간다", () => {
    expect(openSeaNoGoAt(g, { x: OPEN_SEA.x0 + 10, y: 2000, f: 1 })).toBe("edge");
    const i = OPEN_SEA_ISLANDS[0];
    const r = openSeaIslandRect(i);
    expect(openSeaNoGoAt(g, { x: i.x, y: r.y + r.h / 2 + 10, f: 1 })).toBe("island");
    // 받아 주는 자리도 먼바다 규칙으로
    const p = openSeaStart(1);
    expect(yachtAcceptPose(g, p, { x: p.x + 10, y: p.y, f: 1 }, 200, openSeaOk)).not.toBeNull();
    expect(yachtAcceptPose(g, p, { x: p.x + 10, y: p.y, f: 1 }, 200)).toBeNull();
  });
});

describe("어군", () => {
  it("큰 어군은 15% 안팎 (번호마다 같은 결과)", () => {
    let big = 0;
    const N = 6000;
    const near = openSeaStart(5);
    for (let k = 0; k < N; k++) if (spawnSchool(12345, k, near, 0, []).big) big++;
    expect(big / N).toBeGreaterThan(OPEN_SEA_BIG_P - 0.02);
    expect(big / N).toBeLessThan(OPEN_SEA_BIG_P + 0.02);
    expect(spawnSchool(7, 3, near, 0, [])).toEqual(spawnSchool(7, 3, near, 0, []));
  });
  it("출항 때 배 둘레에 6개 · 서로 떨어져 있고 먼바다 안", () => {
    const p = openSeaStart(1);
    const st = initSchools(99, p, 0);
    expect(st.g).toHaveLength(OPEN_SEA_SCHOOL_N);
    for (const s of st.g) {
      expect(inOpenSea(s.x, s.y)).toBe(true);
      expect(Math.hypot(s.x - p.x, s.y - p.y)).toBeLessThan(1600);
    }
  });
  it("닻을 내린 어장은 머물고, 닻 안 내린 어장만 흘러간다 · 멀어지면 새 어군", () => {
    const p = openSeaStart(2);
    const st = initSchools(5, p, 0);
    const s0 = st.g[0];
    const c = schoolAt(s0, 1000);
    const boat = { x: c.x, y: c.y + 8 };
    expect(schoolUnder(st.g, boat, 1000)?.k).toBe(s0.k);
    expect(holdSchool(st, boat, 1000)?.k).toBe(s0.k);
    expect(schoolAt(s0, 1000 + 5 * 3_600_000)).toEqual({ x: s0.x, y: s0.y });
    // 머무는 어장은 배가 멀리 가도 지우지 않는다
    expect(tendSchools(st, { x: p.x + 3000, y: p.y }, 2000)).toBe(true);
    expect(st.g.some((s) => s.k === s0.k && s.held)).toBe(true);
    expect(st.g).toHaveLength(OPEN_SEA_SCHOOL_N);
    expect(releaseSchools(st, 3000)).toBe(true);
    const moved = schoolAt(s0, 3000 + 60_000);
    expect(Math.hypot(moved.x - s0.x, moved.y - s0.y)).toBeGreaterThan(30);
  });
});

// 12/10 먼바다 꾸미기: 섬 갈래 v 3~6 (야자 무인도·바위섬·등대섬·난파선) — 막는 상자·시작 자리·어군 자리
describe("먼바다 꾸미기 섬", () => {
  const rects = OPEN_SEA_ISLANDS.flatMap((i) => openSeaIslandRects(i).map((r) => ({ i, r })));
  const gap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));
  it("갈래마다 섬이 있고, 막는 상자는 그림 안 · 먼바다 끝에서 떨어져 있다", () => {
    for (const v of [3, 4, 5, 6] as const) expect(OPEN_SEA_ISLANDS.filter((i) => i.v === v).length).toBeGreaterThanOrEqual(2);
    for (const { i, r } of rects) {
      const s = OPEN_SEA_ISLAND_SIZE[i.v];
      expect(r.x).toBeGreaterThanOrEqual(i.x - s.w / 2);
      expect(r.x + r.w).toBeLessThanOrEqual(i.x + s.w / 2);
      expect(r.y).toBeGreaterThanOrEqual(i.y - s.h);
      expect(r.y + r.h).toBeLessThanOrEqual(i.y + 6);
      expect(r.x).toBeGreaterThan(OPEN_SEA.x0 + 100);
      expect(r.x + r.w).toBeLessThan(OPEN_SEA.x0 + OPEN_SEA.w - 100);
      expect(r.y).toBeGreaterThan(OPEN_SEA.y0 + 100);
      expect(r.y + r.h).toBeLessThan(OPEN_SEA.y0 + OPEN_SEA.h - 40);
    }
  });
  it("섬끼리 띄엄띄엄 (그림 둘레 400px 넘게 떨어짐 — 배가 사이로 지나간다)", () => {
    for (let a = 0; a < OPEN_SEA_ISLANDS.length; a++)
      for (let b = a + 1; b < OPEN_SEA_ISLANDS.length; b++) expect(gap(openSeaIslandRect(OPEN_SEA_ISLANDS[a]), openSeaIslandRect(OPEN_SEA_ISLANDS[b]))).toBeGreaterThan(400);
  });
  it("모든 시작 자리 둘레 150px 안에 섬이 없다 (출항하자마자 부딪히지 않게)", () => {
    for (let b = 1; b <= 12; b++) {
      const p = openSeaStart(b);
      const hull = { x: p.x - g.hb.w / 2, y: p.y - g.hb.h, w: g.hb.w, h: g.hb.h };
      for (const { r } of rects) expect(gap(hull, r)).toBeGreaterThan(150);
    }
  });
  it("새 섬에 부딪힌다 (땅 · 솟은 등대/돛대) · 등대 옆 빈 물(하늘 자리)은 지나간다", () => {
    for (const i of OPEN_SEA_ISLANDS.filter((q) => q.v >= 3)) {
      const r = openSeaIslandRects(i)[0];
      expect(openSeaNoGoAt(g, { x: r.x + r.w / 2, y: r.y + r.h / 2 + g.hb.h / 2, f: 1 })).toBe("island");
    }
    const lh = OPEN_SEA_ISLANDS.find((q) => q.v === 5)!;
    // 등대 꼭대기 높이, 등대 왼쪽으로 한참 — 그림 상자 안이지만 물이라 막지 않는다
    expect(openSeaNoGoAt(g, { x: lh.x - 60 - g.hb.w / 2, y: lh.y - 110, f: 1 })).toBeNull();
  });
  it("어군은 새 섬과 겹쳐 생기지 않는다", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const st = initSchools(seed * 7919, openSeaStart((seed % 12) + 1), 0);
      for (let k = 0; k < 6; k++) tendSchools(st, { x: OPEN_SEA.x0 + 400 + ((seed * 977 + k * 1013) % 5300), y: OPEN_SEA.y0 + 400 + ((seed * 613 + k * 701) % 3800) }, k * 1000);
      for (const s of st.g) {
        const box = { x: s.x - 110, y: s.y - 50, w: 220, h: 100 };
        for (const { r } of rects) expect(gap(box, r)).toBeGreaterThan(-1);
      }
    }
  });
});

describe("어군이 흘러가다 섬에 닿으면", () => {
  it("지우고 새로 생긴다 (머무는 어장은 그대로)", () => {
    const isl = OPEN_SEA_ISLANDS.find((i) => i.v === 6)!;
    const r = openSeaIslandRects(isl)[0];
    const p = { x: isl.x, y: isl.y + 400 };
    // 섬 가장자리 바로 아래에서 위로 흘러가는 어군
    const s0 = { k: 0, x: r.x + r.w / 2, y: r.y + r.h + 120, vx: 0, vy: -5, t0: 0, big: false, held: false };
    const st = { seed: 3, n: 1, g: [s0, { ...s0, k: 9, held: true }] };
    expect(tendSchools(st, p, 1_000)).toBe(true); // 모자란 수를 채움
    const before = st.g.find((s) => s.k === 0);
    expect(before).toBeDefined();
    expect(tendSchools(st, p, 30_000)).toBe(true); // 30초 뒤 150px 위 → 섬에 닿음
    expect(st.g.some((s) => s.k === 0)).toBe(false);
    expect(st.g.some((s) => s.k === 9 && s.held)).toBe(true);
  });
});
