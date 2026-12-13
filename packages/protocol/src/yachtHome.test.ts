import { describe, expect, it } from "vitest";
import { YACHT_DECK_DESIGNS, yachtDock, type YachtDeckTier } from "./yachtDeck";
import { YACHT_NAV_STUCK_MS, YACHT_NAV_TURN_PX, yachtHomeEntry, yachtHomePlan, yachtNavDuration, yachtNavPose, yachtNavStep, type YachtNavLeg, type YachtNavRun } from "./yachtHome";
import { YACHT_SAIL_SPEED, yachtCoastOk, yachtDockPose, yachtHullRect, yachtNoGoAt, type YachtPose } from "./yachtSail";

// 12/10 연안 귀항 자동 항해 (운영자 「귀항하면 부둣가로 천천히, 순간이동하지 말고」): 물 위 길찾기 · 장애물 피하기 · 시간 · 이어짐

/** 같은 씨앗이면 같은 수 */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** 연안에서 그 배가 있을 수 있는 자리 n개 (운전 때 받아 주는 자리) */
function spots(g: Parameters<typeof yachtCoastOk>[0], n: number, seed: number): YachtPose[] {
  const r = rng(seed);
  const out: YachtPose[] = [];
  for (let i = 0; out.length < n && i < 20_000; i++) {
    const p: YachtPose = { x: Math.round(940 + r() * 820), y: Math.round(780 + r() * 660), f: r() < 0.5 ? 1 : -1 };
    if (yachtCoastOk(g, p)) out.push(p);
  }
  return out;
}

/** 구간 위 자리를 4px마다 */
function walk(legs: YachtNavLeg[], each: (p: YachtPose, L: YachtNavLeg) => void): void {
  for (const L of legs) {
    const n = Math.max(1, Math.ceil(L.len / 4));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = L.ax + (L.bx - L.ax) * u;
      const y = L.ay + (L.by - L.ay) * u;
      each(L.o ? { x, y, f: L.f, o: L.o } : { x, y, f: L.f }, L);
    }
  }
}

describe("12/10 귀항 자동 항해 길찾기", () => {
  const cases: { d: (typeof YACHT_DECK_DESIGNS)[number]; tier: YachtDeckTier }[] = [
    { d: "modern", tier: 3 },
    { d: "catamaran", tier: 3 },
    { d: "runabout", tier: 1 },
    { d: "trawler", tier: 2 },
  ];
  it("어느 칸·어느 배든 연안 여러 자리에서 길을 찾고, 마리나에 들어가기 전까지 바위·부표·부두·양식장·수영 구역·큰 배 길·마리나에 닿지 않는다", () => {
    for (const { d, tier } of cases)
      for (let b = 1; b <= 6; b++) {
        const dock = yachtDock(b, d, tier)!;
        const home = yachtDockPose(dock);
        for (const from of spots(dock.g, 8, b * 31 + tier)) {
          const legs = yachtHomePlan(dock.g, from, home, b, tier);
          expect(legs, `${d}${tier} ${b}번 ${from.x},${from.y}`).not.toBeNull();
          walk(
            legs!.filter((L) => !L.dock),
            (p) => expect(yachtNoGoAt(dock.g, p), `${d}${tier} ${b}번 ${from.x},${from.y} → ${p.x.toFixed(0)},${p.y.toFixed(0)} o${p.o ?? 0}`).toBeNull(),
          );
        }
      }
  }, 60_000);

  it("길은 끊기지 않고(구간 끝 = 다음 시작) 지금 자리에서 시작해 마리나 들어가는 자리를 지나 칸 자리에서 끝난다", () => {
    const dock = yachtDock(2, "party", 3)!;
    const home = yachtDockPose(dock);
    for (const from of spots(dock.g, 10, 7)) {
      const legs = yachtHomePlan(dock.g, from, home, 2, 3)!;
      expect({ x: legs[0].ax, y: legs[0].ay }).toEqual({ x: from.x, y: from.y });
      for (let i = 1; i < legs.length; i++) {
        expect(legs[i].ax).toBeCloseTo(legs[i - 1].bx, 6);
        expect(legs[i].ay).toBeCloseTo(legs[i - 1].by, 6);
      }
      const e = yachtHomeEntry(2);
      // 들어가는 자리를 지나거나 (3차 QA) 그보다 서쪽이면 마리나 아래 물길 가까운 자리로 바로 들어간다
      const firstDock = legs.find((L) => L.dock)!;
      expect(legs.some((L) => !L.dock && Math.hypot(L.bx - e.x, L.by - e.y) < 0.5) || (Math.abs(firstDock.ay - e.y) < 0.5 && firstDock.ax < e.x)).toBe(true);
      const end = legs.at(-1)!;
      expect({ x: end.bx, y: end.by, f: end.f }).toEqual({ x: home.x, y: home.y, f: home.f });
      // 칸에 들어가는 마지막 구간은 옆모습 · 칸 자리 뱃머리 그대로 (뒤로 들어간다)
      expect(end.o).toBe(0);
    }
  });

  it("3차 QA: 1~3번 마리나 아래 물길 위·근처에서 귀항하면 물길 동쪽 끝까지 거꾸로 가지 않고 가까운 자리로 들어간다", () => {
    for (const b of [1, 2, 3]) {
      const dock = yachtDock(b, "modern", 2)!;
      const home = yachtDockPose(dock);
      const e = yachtHomeEntry(b);
      // 12/13 맵을 아래로 160px — 마리나 아래 물길도 (1430 → 1590)
      for (const from of [
        { x: 300, y: 1590, f: -1 },
        { x: 500, y: 1560, f: 1 },
        { x: 700, y: 1590, f: -1 },
        { x: 917, y: 1590, f: 1 },
      ] as YachtPose[]) {
        expect(yachtCoastOk(dock.g, from)).toBe(true);
        const legs = yachtHomePlan(dock.g, from, home, b, 2)!;
        expect(legs, `${b}번 ${from.x}`).not.toBeNull();
        expect(Math.max(...legs.map((L) => Math.max(L.ax, L.bx))), `${b}번 ${from.x}`).toBeLessThan(e.x - 50);
        expect({ x: legs[0].ax, y: legs[0].ay }).toEqual({ x: from.x, y: from.y });
        for (let i = 1; i < legs.length; i++) expect(Math.hypot(legs[i].ax - legs[i - 1].bx, legs[i].ay - legs[i - 1].by)).toBeLessThan(1e-6);
        const end = legs.at(-1)!;
        expect({ x: end.bx, y: end.by, f: end.f }).toEqual({ x: home.x, y: home.y, f: home.f });
        walk(
          legs.filter((L) => !L.dock),
          (p) => expect(yachtNoGoAt(dock.g, p)).toBeNull(),
        );
      }
    }
  });

  // 12/12 둥근 양식장이 남쪽으로 커져 남동쪽 물은 양식장 아래 물길(물높이 1424) 동쪽 끝으로
  it("양식장 너머(양식장 아래 물길 동쪽 끝)에서 1번 칸으로 — 양식장을 뚫지 않고 돌아간다", () => {
    const dock = yachtDock(1, "modern", 3)!;
    const from: YachtPose = { x: 1500, y: 1424, f: 1 };
    expect(yachtCoastOk(dock.g, from)).toBe(true);
    const legs = yachtHomePlan(dock.g, from, yachtDockPose(dock), 1, 3)!;
    walk(
      legs.filter((L) => !L.dock),
      (p) => expect(yachtNoGoAt(dock.g, p)).toBeNull(),
    );
  });

  it("위아래로 가는 구간은 앞·뒷모습(아래로 = 앞모습 1 · 위로 = 뒷모습 −1), 옆으로 가는 구간은 가는 쪽 뱃머리", () => {
    const dock = yachtDock(4, "modern", 1)!;
    const home = yachtDockPose(dock);
    let faces = 0;
    for (const from of spots(dock.g, 12, 99)) {
      for (const [i, L] of yachtHomePlan(dock.g, from, home, 4, 1)!.entries()) {
        // 첫 구간이 아주 짧으면 지금 자리 → 가까운 길찾기 칸 (몇 px — 뱃머리 그대로)
        if (i === 0 && L.len < 8) continue;
        const dx = L.bx - L.ax;
        const dy = L.by - L.ay;
        if (L.len <= YACHT_NAV_TURN_PX + 0.01) continue; // 뱃머리 돌리기 (그 자리에서 앞모습으로 돌아 반대쪽)
        if (L.o) {
          faces++;
          expect(Math.sign(dy)).toBe(L.o);
          expect(Math.abs(dx)).toBeLessThanOrEqual(Math.abs(dy) + 0.5);
        } else if (!L.dock && Math.abs(dx) > 0.5) expect(Math.sign(dx)).toBe(L.f);
      }
    }
    expect(faces).toBeGreaterThan(0);
  });

  it("뱃머리를 반대로 돌릴 땐 옆모습 → 앞(뒷)모습 → 반대 옆모습 (거울처럼 휙 뒤집지 않는다)", () => {
    const dock = yachtDock(4, "modern", 1)!;
    // 동쪽을 보고 있는 배가 서쪽 칸으로
    const legs = yachtHomePlan(dock.g, { x: 1300, y: 1018, f: 1 }, yachtDockPose(dock), 4, 1)!;
    for (let i = 1; i < legs.length; i++) {
      const a = legs[i - 1];
      const b = legs[i];
      if (a.o === 0 && b.o === 0) expect(a.f, `${i}`).toBe(b.f);
    }
  });
});

describe("12/10 귀항 자동 항해 따라가기 (빠르기·시간)", () => {
  it("보통 운전 속도를 넘지 않고, 천천히 붙어 칸에서 멈춘다 — 거리만큼 시간이 걸린다", () => {
    const dock = yachtDock(5, "modern", 2)!;
    const home = yachtDockPose(dock);
    const near = yachtHomePlan(dock.g, { x: 1200, y: 1148, f: -1 }, home, 5, 2)!;
    const far = yachtHomePlan(dock.g, { x: 1500, y: 1424, f: -1 }, home, 5, 2)!;
    const tn = yachtNavDuration(near);
    const tf = yachtNavDuration(far);
    expect(tf).toBeGreaterThan(tn + 5);
    const len = (L: YachtNavLeg[]) => L.reduce((t, l) => t + l.len, 0);
    // 평균 빠르기는 보통 운전 속도 아래 (위아래·꺾임·뒤로 들어가기에서 줄인다)
    expect(len(far) / tf).toBeLessThan(YACHT_SAIL_SPEED[2]);
    expect(len(far) / tf).toBeGreaterThan(YACHT_SAIL_SPEED[2] * 0.35);
    const run: YachtNavRun = { legs: far, k: 0, s: 0, v: 0, wait: 0 };
    let prev = yachtNavPose(run);
    let maxStep = 0;
    let first = -1;
    for (let i = 0; i < 100_000; i++) {
      const r = yachtNavStep(run, 50);
      const st = Math.hypot(r.pose.x - prev.x, r.pose.y - prev.y);
      maxStep = Math.max(maxStep, st);
      if (i === 0) first = st;
      prev = r.pose;
      if (r.done) break;
    }
    expect(maxStep).toBeLessThanOrEqual(YACHT_SAIL_SPEED[2] * 0.05 + 1e-6);
    // 첫 걸음은 아주 조금 (가속)
    expect(first).toBeLessThan(0.5);
    expect({ x: prev.x, y: prev.y }).toEqual({ x: home.x, y: home.y });
  });

  it("막힌 동안은 서서 기다리고(wait가 쌓임) 풀리면 이어 간다", () => {
    const dock = yachtDock(4, "modern", 1)!;
    const legs = yachtHomePlan(dock.g, { x: 1250, y: 1018, f: -1 }, yachtDockPose(dock), 4, 1)!;
    const run: YachtNavRun = { legs, k: 0, s: 0, v: 0, wait: 0 };
    for (let i = 0; i < 40; i++) yachtNavStep(run, 50);
    const at = yachtNavPose(run);
    let block = true;
    for (let i = 0; i < 60; i++) {
      const r = yachtNavStep(run, 50, () => block);
      expect(r.pose).toEqual(at);
    }
    expect(run.wait).toBe(3_000);
    expect(run.wait).toBeLessThan(YACHT_NAV_STUCK_MS);
    block = false;
    const r = yachtNavStep(run, 50, () => block);
    expect(run.wait).toBe(0);
    expect(r.pose).not.toEqual(at);
  });

  it("지금 자리가 고정물에 걸쳐 멈춰 있어도(예전 자리) 가까운 빈 칸으로 빠져나가 길을 찾는다", () => {
    const dock = yachtDock(6, "modern", 1)!;
    // 바위 바로 옆에 걸친 자리 (12/12 바위를 양식장 남동쪽 아래 물길 끝으로 옮겨)
    const from: YachtPose = { x: 1560, y: 1424, f: 1 };
    expect(yachtCoastOk(dock.g, from)).toBe(false);
    expect(yachtHullRect(dock.g, from).w).toBeGreaterThan(0);
    expect(yachtHomePlan(dock.g, from, yachtDockPose(dock), 6, 1)).not.toBeNull();
  });
});
