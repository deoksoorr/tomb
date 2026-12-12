import { describe, expect, it } from "vitest";
import { SEA_FARM_W } from "./seaFarm";
import { SEA_BUOY_BOXES, SEA_BUOYS, SEA_CHANNEL_BUOYS, TIDE_LOW_Y, seaBuoySwimBox, seaColliders, seaJetWater, seaKayakWater, seaRideBoxBlocked, seaTubeWater } from "./sea";
import { MARINA_BERTHS } from "./seaMarina";
import { YACHT_DECK_DESIGNS, yachtDock, yachtGeom, type YachtDeckTier } from "./yachtDeck";
import { yachtHomePlan, type YachtNavLeg } from "./yachtHome";
import { yachtFixedBump } from "./yachtMeet";
import { YACHT_NO_GO, YACHT_SHORE_Y, stepYacht, yachtAcceptPose, yachtBuoyDepth, yachtCoastOk, yachtCoastOkFor, yachtDockPose, yachtNoGoAt, yachtWetRect, type YachtMotion, type YachtPose } from "./yachtSail";

// 12/11 운영자 「모터보트(요트) 탈 때 이 바닷가 부표를 통과하는데? 다 튕겨나가야 함 — 수영·튜브·카약 다」 ·
// 「요트 탈 때도 금지 구역이 너무 많은데??」 (실제 물체만 막기) — 부표 충돌·좁힌 금지 구역·자동 귀항 길

type Rect = { x: number; y: number; w: number; h: number };
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const geoms = YACHT_DECK_DESIGNS.flatMap((d) => ([1, 2, 3] as const).map((t) => ({ d, t, g: yachtGeom(d, t)! })));
const buoys = [...SEA_BUOYS, ...SEA_CHANNEL_BUOYS];
const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.7, 0.7],
  [-0.7, 0.7],
  [0.7, -0.7],
  [-0.7, -0.7],
];

describe("12/11 요트 ↔ 부표", () => {
  it("모든 배(5종×3단계)가 모든 부표에 8방향(정면·비스듬히)·보통/전속으로 들이받아도 물에 닿는 선체가 부표 몸에 한 프레임도 겹치지 않고, 반대로 몰면 빠져나온다", () => {
    let runs = 0;
    const bad: string[] = [];
    for (const { d, t, g } of geoms)
      for (const b of buoys)
        for (const [dx, dy] of DIRS)
          for (const run of [false, true]) {
            const ok = (p: YachtPose) => yachtCoastOkFor(4)(g, p);
            // 부표 쪽으로 오는 길 위, 선체가 닿지 않는 자리에서 출발
            let m: YachtMotion | null = null;
            for (let k = 60; k <= 260 && !m; k += 8) {
              const p: YachtPose = { x: b.x - dx * k, y: b.y + 4 - dy * k * 0.6, f: dx < 0 ? -1 : 1 };
              if (ok(p)) m = { ...p, vx: 0, vy: 0 };
            }
            if (!m) continue;
            runs++;
            for (let i = 0; i < 240; i++) {
              stepYacht(m, { ax: dx, ay: dy, run }, 16, t, g, ok, (p) => yachtBuoyDepth(g, p));
              const w = yachtWetRect(g, m);
              if (SEA_BUOY_BOXES.some((q) => overlap(w, q))) {
                bad.push(`${d}${t} ${b.x},${b.y} (${dx},${dy}) ${run ? "전속" : ""} ${i}프레임 겹침`);
                break;
              }
            }
            // 끼임 없음: 멈춘 자리에서 네 방향 중 어디로든 1.5초 몰면 움직인다 (반대쪽이 다른 물체로 막혀 있을 수도 있어 네 방향)
            const stuck = DIRS.slice(0, 4).every(([ex, ey]) => {
              const q: YachtMotion = { ...m!, vx: 0, vy: 0 };
              for (let i = 0; i < 90; i++) stepYacht(q, { ax: ex, ay: ey, run: false }, 16, t, g, ok, (p) => yachtBuoyDepth(g, p));
              return Math.hypot(q.x - m!.x, q.y - m!.y) < 4;
            });
            if (stuck) bad.push(`${d}${t} ${b.x},${b.y} (${dx},${dy}) 끼임`);
          }
    expect(runs).toBeGreaterThan(300);
    expect(bad).toEqual([]);
  });

  it("서버: 부표를 뚫는 자리는 받지 않는다 (한 번에 멀리 뛰어넘기도) · 이미 걸쳐 있으면 덜 걸치는 쪽만", () => {
    const g = yachtGeom("runabout", 1)!;
    // 12/12 물길 부표 한 쌍을 없애 등대 서쪽 빨간 부표(1326,730)로
    const B = SEA_BUOY_BOXES[2];
    const w = yachtWetRect(g, { x: 0, y: 0, f: 1 });
    // 부표 서쪽에서 동쪽으로 (선체 앞 끝이 부표 바로 앞)
    const from: YachtPose = { x: B.x - (w.x + w.w) - 2, y: B.y + B.h + 9, f: 1 };
    expect(yachtNoGoAt(g, from, 5)).toBeNull();
    expect(yachtAcceptPose(g, from, { ...from, x: from.x + 6 }, 100, undefined, 5)).toBeNull();
    expect(yachtAcceptPose(g, from, { ...from, x: from.x + 140 }, 1_500, undefined, 5)).toBeNull();
    // 걸친 자리에서: 더 들어가는 건 안 되고, 빠지는 건 된다
    const inside: YachtPose = { ...from, x: from.x + 6 };
    expect(yachtAcceptPose(g, inside, { ...inside, x: inside.x + 2 }, 100, undefined, 5)).toBeNull();
    expect(yachtAcceptPose(g, inside, { ...inside, x: inside.x - 3 }, 100, undefined, 5)).not.toBeNull();
  });

  it("고정물 튕김: 빠르게 들이받으면 반대쪽으로 짧게 (배끼리 부딪힘 거리의 0.7) · 느리면 막기만", () => {
    const g = yachtGeom("modern", 2)!;
    const b = SEA_BUOY_BOXES[2];
    const at: YachtPose = { x: b.x - 80, y: b.y + 20, f: 1 };
    const boat = { ...yachtWetRect(g, at), x: yachtWetRect(g, at).x + 2 };
    const fast = yachtFixedBump(g, at, { x: 120, y: 0 }, boat, b, (gg, p) => yachtCoastOkFor(5)(gg, p));
    expect(fast).not.toBeNull();
    expect(fast!.to.x).toBeLessThan(at.x - 10);
    expect(fast!.to.x).toBeGreaterThan(at.x - 50);
    expect(yachtFixedBump(g, at, { x: 8, y: 0 }, boat, b, () => true)).toBeNull();
  });
});

describe("12/11 헤엄·튜브·제트스키·카약 ↔ 부표", () => {
  it("부표 몸은 헤엄 충돌 상자에 들어 있고, 튜브·제트스키·카약 물 판정은 부표 둘레에서 막힌다", () => {
    const cols = seaColliders();
    for (const q of SEA_BUOY_BOXES) expect(cols).toContainEqual(seaBuoySwimBox(q));
    for (const b of buoys) {
      const cy = b.y - 6;
      expect(seaTubeWater(b.x, cy, 1)).toBe(false);
      expect(seaKayakWater(b.x, cy, 1)).toBe(false);
      expect(seaJetWater(b.x, cy)).toBe(false);
      // 몸 상자(그림)가 부표에 닿으면 막힌다 (옆으로 긴 카약 뱃머리)
      expect(seaRideBoxBlocked({ x: b.x - 4, y: cy - 3, w: 44, h: 7 })).toBe(true);
      // 부표에서 조금 떨어진 물은 그대로 (너무 일찍 막지 않음)
      expect(seaRideBoxBlocked({ x: b.x + 9, y: cy - 3, w: 44, h: 7 })).toBe(false);
    }
  });
});

describe("12/11 연안 금지 구역 좁히기", () => {
  it("물가 선은 간조 물가 + 10 · 예전 수영 구역(y 780 위)은 막지 않는다", () => {
    expect(YACHT_SHORE_Y).toBe(TIDE_LOW_Y + 10);
    expect(YACHT_NO_GO.some((z) => (z.id as string) === "swim")).toBe(false);
    const g = yachtGeom("party", 3)!;
    // 물가 바로 앞(선체 위 끝이 물가 선 + 1)은 갈 수 있다
    const r0 = yachtWetRect(g, { x: 0, y: 0, f: 1 });
    expect(yachtNoGoAt(g, { x: 1200, y: YACHT_SHORE_Y - r0.y + 1, f: 1 })).toBeNull();
    expect(yachtNoGoAt(g, { x: 1200, y: YACHT_SHORE_Y - r0.y - 2, f: 1 })).toBe("shore");
  });

  it("양식장은 판 둘레 3px만 (예전 24)", () => {
    const farm = YACHT_NO_GO.find((z) => z.id === "farm")!.r;
    // 12/12 둥근 양식장 — 겉 상자 + 3 (판정은 모양 그대로 seaFarmRectHit)
    expect(farm.w).toBe(SEA_FARM_W + 6);
  });
});

describe("12/11 자동 귀항 6칸 — 새로 열린 물(옛 수영 구역 남쪽 띠·부표 둘레)에서도 끼지 않는다", () => {
  const rng = (seed: number) => () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
  const walk = (legs: YachtNavLeg[], each: (p: YachtPose) => void) => {
    for (const L of legs) {
      const n = Math.max(1, Math.ceil(L.len / 4));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = L.ax + (L.bx - L.ax) * u;
        const y = L.ay + (L.by - L.ay) * u;
        each(L.o ? { x, y, f: L.f, o: L.o } : { x, y, f: L.f });
      }
    }
  };
  const cases: { d: (typeof YACHT_DECK_DESIGNS)[number]; tier: YachtDeckTier }[] = [
    { d: "party", tier: 3 },
    { d: "catamaran", tier: 3 },
    { d: "runabout", tier: 1 },
  ];
  it("물가 띠(y 640~800) · 부표 둘레 출발 → 칸까지 길이 있고, 바다 구간은 금지·부표에 닿지 않는다", () => {
    for (const { d, tier } of cases)
      for (const berth of MARINA_BERTHS) {
        const dock = yachtDock(berth.n, d, tier)!;
        const home = yachtDockPose(dock);
        const r = rng(berth.n * 7 + tier);
        const from: YachtPose[] = [];
        for (let i = 0; from.length < 5 && i < 20_000; i++) {
          // 12/12 둥근 양식장 입구 마루 동쪽(등대 데크·입구 마루·양식장 둘레·맵 끝에 둘러싸인 물)은 배가 드나들 길이 없어 뺀다 — x 1380 서쪽만
          const p: YachtPose = { x: Math.round(940 + r() * 440), y: Math.round(640 + r() * 160), f: r() < 0.5 ? 1 : -1 };
          if (yachtCoastOk(dock.g, p)) from.push(p);
        }
        for (const b of buoys)
          for (const k of [70, 110]) {
            const p: YachtPose = { x: b.x + k, y: b.y + 30, f: -1 };
            if (yachtCoastOk(dock.g, p)) from.push(p);
          }
        expect(from.length).toBeGreaterThan(4);
        for (const f of from) {
          const legs = yachtHomePlan(dock.g, f, home, berth.n, tier);
          expect(legs, `${d}${tier} ${berth.n}번 ${f.x},${f.y}`).not.toBeNull();
          walk(
            legs!.filter((L) => !L.dock),
            (p) => expect(yachtNoGoAt(dock.g, p), `${d}${tier} ${berth.n}번 ${f.x},${f.y} → ${p.x.toFixed(0)},${p.y.toFixed(0)}`).toBeNull(),
          );
          const end = legs!.at(-1)!;
          expect({ x: end.bx, y: end.by }).toEqual({ x: home.x, y: home.y });
        }
      }
  }, 120_000);
});

describe("12/11 다른 칸 물(빈 칸)에 들어간 채 [귀항]", () => {
  it("운전으로 옆 칸 물·몸통 위쪽 물에 들어간 배도 자동 항해 길이 있다 (빠른 물길로 미끄러지지 않음)", () => {
    for (const b of MARINA_BERTHS)
      for (const d of ["modern", "party"] as const) {
        const dock = yachtDock(b.n, d, 1)!;
        const home = yachtDockPose(dock);
        const ok = (p: YachtPose) => yachtNoGoAt(dock.g, p, b.n) === null;
        let n = 0;
        for (const o of MARINA_BERTHS) {
          if (o.n === b.n) continue;
          const p: YachtPose = { x: (o.box.x0 + o.box.x1) / 2, y: o.waterY - 12, f: 1 };
          if (!ok(p)) continue;
          n++;
          const legs = yachtHomePlan(dock.g, p, home, b.n, 1);
          expect(legs, `${b.n}번 ${d} ← ${o.n}번 칸 물`).not.toBeNull();
          expect({ x: legs!.at(-1)!.bx, y: legs!.at(-1)!.by }).toEqual({ x: home.x, y: home.y });
        }
        expect(n).toBeGreaterThan(0);
      }
  }, 120_000);
});
