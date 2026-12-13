import { describe, expect, it } from "vitest";
import { OPEN_SEA, OPEN_SEA_ISLAND_SIZE, OPEN_SEA_ISLANDS, YACHT_DECK_DESIGNS, openSeaIslandRect, openSeaStart, yachtDock, yachtViewPivot } from "@tomb/protocol";
import { DEEP_SIZE, REEF_SIZE, flotsamArt, openSeaLandArt, reefArt, whaleSharkArt, xmasBuoyArt, dolphinArt, whaleArt, DOLPHIN_W, DOLPHIN_FRAMES, WHALE_W, WHALE_FRAMES } from "./openSeaDecorArt";
import { FLOTSAM_CELL, OPEN_SEA_DEEPS, OPEN_SEA_LIFE, OPEN_SEA_REEFS, OPEN_SEA_XMAS_BUOY, flotsamIn, lifeSlotAt, nearIsland, openSeaBoatStern, openSeaSternSprayOn, XMAS_SHIP_LANES, XMAS_SHIP_SIZE, XMAS_SHIP_SPEED, inXmasLane, xmasShipsAt } from "./openSeaDecorPlan";

// 12/10 먼바다 꾸미기: 그림 크기 = 막는 상자 기준 크기 · 안 막는 꾸미기 자리 (섬·시작 자리와 안 겹침) · 지나가는 생물 차례

const box = (x: number, y: number, w: number, h: number) => ({ x: x - w / 2, y: y - h / 2, w, h });
const gap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));

describe("먼바다 꾸미기 그림", () => {
  it("섬 갈래 3~6 그림 크기가 protocol 크기(막는 상자 기준)와 같다 · 겨울판도", () => {
    for (const v of [3, 4, 5, 6] as const)
      for (const c of ["default", "winter"] as const) {
        const g = openSeaLandArt(v, c);
        expect({ w: g.w, h: g.h }).toEqual(OPEN_SEA_ISLAND_SIZE[v]);
        // 그림이 비어 있지 않고, 가장자리 줄은 비어 있다 (잘린 데 없음)
        let filled = 0;
        let edge = 0;
        for (let y = 0; y < g.h; y++)
          for (let x = 0; x < g.w; x++) {
            if ((g.px[y * g.w + x] & 255) === 0) continue;
            filled++;
            if (x === 0 || x === g.w - 1 || y === 0) edge++;
          }
        expect(filled).toBeGreaterThan(g.w * g.h * 0.12);
        expect(edge).toBe(0);
      }
  });
  it("생물·떠다니는 것 그림이 정해진 칸 크기로 나온다", () => {
    expect(dolphinArt().w).toBe(DOLPHIN_W * DOLPHIN_FRAMES);
    expect(whaleArt("night").w).toBe(WHALE_W * WHALE_FRAMES);
    expect(whaleSharkArt("dusk").h).toBeGreaterThan(20);
    for (let k = 0; k < 5; k++) expect(flotsamArt(k).w).toBeLessThan(40);
    expect(reefArt(0).w).toBe(REEF_SIZE.w);
    expect(xmasBuoyArt().bulbs.length).toBeGreaterThan(4);
  });
});

describe("먼바다 꾸미기 자리", () => {
  const islands = OPEN_SEA_ISLANDS.map(openSeaIslandRect);
  it("산호 여울·깊은 물·크리스마스 부표가 섬 그림과 겹치지 않고 먼바다 안", () => {
    for (const r of OPEN_SEA_REEFS) {
      const b = box(r.x, r.y, REEF_SIZE.w, REEF_SIZE.h);
      for (const i of islands) expect(gap(b, i)).toBeGreaterThan(40);
      expect(b.x).toBeGreaterThan(OPEN_SEA.x0);
      expect(b.x + b.w).toBeLessThan(OPEN_SEA.x0 + OPEN_SEA.w);
    }
    for (const d of OPEN_SEA_DEEPS) {
      // 깊은 물은 가운데 짙은 곳(절반 크기)이 섬과 떨어지게
      const b = box(d.x, d.y, DEEP_SIZE.w / 2, DEEP_SIZE.h / 2);
      for (const i of islands) expect(gap(b, i)).toBeGreaterThan(80);
    }
    expect(nearIsland(OPEN_SEA_XMAS_BUOY.x, OPEN_SEA_XMAS_BUOY.y, 200)).toBe(false);
  });
  it("크리스마스 부표는 시작 자리 배와 겹치지 않는다", () => {
    for (let b = 1; b <= 12; b++) {
      const p = openSeaStart(b);
      expect(Math.hypot(p.x - OPEN_SEA_XMAS_BUOY.x, p.y - OPEN_SEA_XMAS_BUOY.y)).toBeGreaterThan(180);
    }
  });
  it("떠다니는 것은 띄엄띄엄 (칸 22% 안팎) · 섬 둘레엔 없다", () => {
    let n = 0;
    let cells = 0;
    for (let cy = 0; cy < OPEN_SEA.h / FLOTSAM_CELL; cy++)
      for (let cx = Math.ceil(OPEN_SEA.x0 / FLOTSAM_CELL); cx < (OPEN_SEA.x0 + OPEN_SEA.w) / FLOTSAM_CELL; cx++) {
        cells++;
        const f = flotsamIn(cx, cy, 0);
        if (!f) continue;
        n++;
        expect(nearIsland(f.x, f.y, 50)).toBe(false);
      }
    expect(n / cells).toBeGreaterThan(0.12);
    expect(n / cells).toBeLessThan(0.3);
  });
  it("지나가는 생물: 같은 배·같은 시각이면 같은 차례 · 한 시간에 고래상어 몇 번 · 돌고래는 자주", () => {
    const seed = 12345;
    expect(lifeSlotAt("whale", seed, 5_000_000)).toEqual(lifeSlotAt("whale", seed, 5_000_000));
    const count = (kind: keyof typeof OPEN_SEA_LIFE) => {
      let n = 0;
      let last = -1;
      for (let t = 0; t < 3_600_000; t += 1000) {
        const s = lifeSlotAt(kind, seed, t);
        if (s && s.k !== last) {
          n++;
          last = s.k;
        }
      }
      return n;
    };
    expect(count("dolphin")).toBeGreaterThan(60);
    expect(count("shark")).toBeGreaterThan(8);
    expect(count("shark")).toBeLessThan(20);
    expect(count("whale")).toBeGreaterThan(25);
  });
});

describe("12/11 먼바다 고물 물보라 · 플랑크톤 물살 자리 (위아래로 달릴 때 배 옆에 남던 줄)", () => {
  const PH = [0, 22.5, 45, 67.5, 90, -22.5, -45, -67.5, -90];
  it("옆모습 물보라는 옆모습(ph 0)으로 달릴 때만 — 앞·뒷모습·돌기 중엔 꺼진다 (15척 × 동·서 칸)", () => {
    for (const d of YACHT_DECK_DESIGNS)
      for (const t of [1, 2, 3])
        for (const b of [1, 6]) {
          const base = yachtDock(b, d, t)!;
          for (const ph of PH) {
            const dk = { ...base, ph };
            expect(openSeaSternSprayOn(dk, 60, false), `${d}${t} 칸${b} ph${ph}`).toBe(ph === 0);
          }
          expect(openSeaSternSprayOn(base, 20, false)).toBe(false);
          expect(openSeaSternSprayOn(base, 60, true)).toBe(false);
        }
  });
  it("고물 자리·뱃머리→고물 방향이 보는 각을 따른다 (뒷모습: 고물 아래 · 앞모습: 고물 위 · 옆모습: 고물 쪽 옆) — 고물은 돌린 배 폭 안", () => {
    for (const d of YACHT_DECK_DESIGNS)
      for (const t of [1, 2, 3])
        for (const b of [1, 6]) {
          const base = yachtDock(b, d, t)!;
          const side = openSeaBoatStern(base);
          expect(side.back.x, `${d}${t} 칸${b} 옆`).toBeCloseTo(base.flip ? 1 : -1, 5);
          for (const ph of [90, -90]) {
            const dk = { ...base, ph };
            const { stern, back } = openSeaBoatStern(dk);
            // ph 90 앞모습 = 뱃머리 아래 → 고물은 위 (back.y < 0) · ph −90 뒷모습 = 고물 아래
            expect(Math.sign(back.y), `${d}${t} 칸${b} ph${ph}`).toBe(ph > 0 ? -1 : 1);
            expect(Math.abs(back.x), `${d}${t} 칸${b} ph${ph}`).toBeLessThan(0.15);
            const pv = yachtViewPivot(dk);
            expect(Math.abs(stern.x - pv.x), `${d}${t} 칸${b} ph${ph} 고물 x`).toBeLessThan(base.g.hb.h / 2);
          }
        }
  });
});

// 12/13 운영자 「먼바다에서 흐린 배가 갑자기 흘러가는데 확대·축소하면 사라지고, 내 배랑 같이 움직여」 — 화면에 붙어 있던 크리스마스 배를 월드 뱃길로
describe("크리스마스 지나가는 배 (월드 뱃길)", () => {
  const T0 = 65_000_000;
  it("자리는 시각만으로 정해진다 (카메라·줌 인자가 없다) · 1초에 빠르기만큼 뱃길 방향으로", () => {
    const a = xmasShipsAt(T0);
    const b = xmasShipsAt(T0 + 1);
    expect(a).toHaveLength(XMAS_SHIP_LANES.length);
    a.forEach((q, i) => {
      expect(q.y).toBe(XMAS_SHIP_LANES[i].y);
      const dx = b[i].x - q.x;
      if (Math.abs(dx) < 100) expect(dx).toBeCloseTo(XMAS_SHIP_SPEED * q.dir, 5);
    });
  });
  it("섬·땅에 걸리는 동안은 안 보인다 (a = 0) · 먼바다 끝에서도 0이라 반대편으로 넘어가는 게 안 보인다", () => {
    const pad = XMAS_SHIP_SIZE.w / 2;
    let seen = 0;
    for (let t = T0; t < T0 + 600; t += 0.5)
      for (const q of xmasShipsAt(t)) {
        if (q.x < OPEN_SEA.x0 + 1 || q.x > OPEN_SEA.x0 + OPEN_SEA.w - 1) expect(q.a).toBe(0);
        if (q.a > 0) {
          seen++;
          expect(nearIsland(q.x, q.y - 8, pad) || nearIsland(q.x, q.y - XMAS_SHIP_SIZE.h + 8, pad), `${q.x},${q.y}`).toBe(false);
        }
      }
    expect(seen).toBeGreaterThan(1000);
  });
  it("흐려짐은 부드럽다 (0.5초에 a가 0.05 넘게 안 바뀜) · 시작 자리(배 몸 둘레)와 안 겹친다", () => {
    let prev = xmasShipsAt(T0);
    for (let t = T0 + 0.5; t < T0 + 600; t += 0.5) {
      const cur = xmasShipsAt(t);
      cur.forEach((q, i) => {
        if (Math.abs(q.x - prev[i].x) < 100) expect(Math.abs(q.a - prev[i].a)).toBeLessThanOrEqual(0.05);
      });
      prev = cur;
    }
    for (let n = 1; n <= 12; n++) {
      const s = openSeaStart(n);
      for (const l of XMAS_SHIP_LANES) expect(Math.min(Math.abs(s.y - l.y), Math.abs(s.y - (l.y - XMAS_SHIP_SIZE.h)))).toBeGreaterThan(100);
    }
  });
});

describe("크리스마스 뱃길 띠 (유빙·떠다니는 것·생물이 비키는 띠)", () => {
  it("배 그림(바닥 y − 높이 ~ y)과 겹치는 물건은 띠 안 · 여유 밖은 띠 밖", () => {
    for (const l of XMAS_SHIP_LANES) {
      expect(inXmasLane(l.y, 10)).toBe(true);
      expect(inXmasLane(l.y - XMAS_SHIP_SIZE.h + 2, 10)).toBe(true);
      expect(inXmasLane(l.y + 10 + 30, 30)).toBe(true); // 아래 물건 윗머리가 배 바닥 가까이
      expect(inXmasLane(l.y + 30 + 15, 30)).toBe(false);
      expect(inXmasLane(l.y - XMAS_SHIP_SIZE.h - 15, 30)).toBe(false);
    }
  });
});
