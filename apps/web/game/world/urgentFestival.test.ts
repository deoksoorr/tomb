import { afterEach, describe, expect, it, vi } from "vitest";

// 11/29 긴급 의뢰 축하를 모든 맵이 같이 쓴다 (운영자 「긴급 의뢰하면 전 마을에 폭죽, 모닥불도 전 마을이 황금색으로」)

const h = vi.hoisted(() => ({ sets: [] as boolean[], syncs: 0 }));
vi.mock("phaser", () => ({}));
vi.mock("./festivalFire", () => ({
  festFires: () => ({
    set: (on: boolean) => h.sets.push(on),
    sync: () => void h.syncs++,
  }),
}));

import { FEST_FIREWORK_MS, FEST_MS } from "@/lib/forage/quests/urgent";
import { bridge } from "../bridge";
import { FEST_FIRST_MS, festGap, festPhase, festShotAt, FestivalShow, GOAL_SHOTS, insetLetterbox } from "./urgentFestival";

const rect = (x: number, y: number, width: number, height: number) => ({
  x,
  y,
  width,
  height,
  setTo(nx: number, ny: number, w: number, hh: number) {
    this.x = nx;
    this.y = ny;
    this.width = w;
    this.height = hh;
    return this;
  },
});

describe("festPhase — 축제 내내 금빛, 폭죽은 처음 30초만", () => {
  const until = 10_000_000;
  const start = until - FEST_MS;
  it("열린 순간 ~ 30초 전: 금빛 + 폭죽", () => {
    expect(festPhase(start, until)).toEqual({ on: true, fireworks: true });
    expect(festPhase(start + FEST_FIREWORK_MS - 1, until)).toEqual({ on: true, fireworks: true });
  });
  it("30초 뒤 ~ 끝 전: 금빛만", () => {
    expect(festPhase(start + FEST_FIREWORK_MS, until)).toEqual({ on: true, fireworks: false });
    expect(festPhase(until - 1, until)).toEqual({ on: true, fireworks: false });
  });
  it("끝났거나 축제가 없으면 아무것도", () => {
    expect(festPhase(until, until)).toEqual({ on: false, fireworks: false });
    expect(festPhase(start, 0)).toEqual({ on: false, fireworks: false });
  });
});

describe("폭죽 간격·자리", () => {
  it("1.6~4.2초, 덜 움직이기는 7초", () => {
    expect(festGap(false, 0)).toBe(1_600);
    expect(festGap(false, 1)).toBe(4_200);
    expect(festGap(true, 0.5)).toBe(7_000);
  });
  it("보이는 영역 안 아래쪽에서 쏜다", () => {
    const v = { x: 100, y: 50, width: 400, height: 200 };
    for (const [u, w] of [
      [0, 0],
      [1, 1],
      [0.5, 0.3],
    ]) {
      const p = festShotAt(v, u, w);
      expect(p.x).toBeGreaterThanOrEqual(v.x + v.width * 0.12);
      expect(p.x).toBeLessThanOrEqual(v.x + v.width * 0.88);
      expect(p.y).toBeGreaterThanOrEqual(v.y + v.height * 0.82);
      expect(p.y).toBeLessThanOrEqual(v.y + v.height * 0.97);
    }
  });
  it("불멍 중이면 위아래 레터박스를 뺀다", () => {
    expect(insetLetterbox(rect(0, 0, 100, 200), false)).toMatchObject({ y: 0, height: 200 });
    const v = insetLetterbox(rect(0, 0, 100, 200), true);
    expect(v.y).toBeGreaterThan(0);
    expect(v.y + v.height).toBeLessThan(200);
  });
});

function show(o: { hidden?: () => boolean } = {}) {
  const launches: { item: string; x: number; y: number }[] = [];
  const flashes: number[] = [];
  const festivals: boolean[] = [];
  const s = new FestivalShow({
    scene: { time: { delayedCall: (_ms: number, fn: () => void) => fn() } } as never,
    reduced: false,
    fireworks: () => ({ launch: (item: string, x: number, y: number) => launches.push({ item, x, y }) }) as never,
    view: () => rect(0, 0, 800, 600) as never,
    hidden: o.hidden ?? (() => false),
    onFestival: (on) => festivals.push(on),
    flash: () => flashes.push(1),
  });
  return { s, launches, flashes, festivals };
}

describe("FestivalShow — 마을·바닷가·캠핑장 장면마다", () => {
  afterEach(() => {
    vi.useRealTimers();
    bridge.emit("urgent:fest", { until: 0 });
    h.sets.length = 0;
    h.syncs = 0;
  });

  it("축제 중에 들어오면 처음부터 금빛, 처음 30초 안이면 폭죽도", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    bridge.emit("urgent:fest", { until: Date.now() + FEST_MS - 5_000 }); // 5초 전에 열림
    const { s, launches, festivals } = show();
    s.update(0);
    expect(h.sets).toEqual([true]);
    expect(festivals).toEqual([true]);
    expect(launches).toHaveLength(0); // 첫 폭죽은 조금 뒤
    s.update(FEST_FIRST_MS);
    expect(launches).toHaveLength(1);
    s.destroy();
  });

  it("30초가 지난 뒤 들어오면 금빛만 (폭죽 없음)", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    bridge.emit("urgent:fest", { until: Date.now() + FEST_MS - FEST_FIREWORK_MS - 1 });
    const { s, launches } = show();
    for (let t = 0; t < 10_000; t += 500) s.update(t);
    expect(h.sets).toEqual([true]);
    expect(launches).toHaveLength(0);
    s.destroy();
  });

  it("다른 데를 보는 중(가게·집·버스)엔 폭죽을 쏘지 않지만 금빛은 켠다", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { s, launches } = show({ hidden: () => true });
    bridge.emit("urgent:fest", { until: Date.now() + FEST_MS });
    for (let t = 0; t < 10_000; t += 500) s.update(t);
    expect(h.sets).toEqual([true]);
    expect(launches).toHaveLength(0);
    s.destroy();
  });

  it("축제가 끝나면 금빛을 끈다", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { s, festivals } = show();
    bridge.emit("urgent:fest", { until: Date.now() + 1_000 });
    s.update(0);
    vi.setSystemTime(Date.now() + 1_000);
    s.update(16);
    expect(h.sets).toEqual([true, false]);
    expect(festivals).toEqual([true, false]);
    s.destroy();
  });

  it("100% 달성: 가운데 한 발 + 양옆 한 발씩 (보고 있을 때만)", () => {
    const a = show();
    bridge.emit("urgent:goal");
    expect(a.launches.map((l) => l.item)).toEqual(GOAL_SHOTS.map((g) => g.item));
    expect(a.flashes).toHaveLength(1);
    a.s.destroy();
    const b = show({ hidden: () => true });
    bridge.emit("urgent:goal");
    expect(b.launches).toHaveLength(0);
    b.s.destroy();
  });

  it("장면이 끝나면(destroy) 더 듣지 않는다", () => {
    const a = show();
    a.s.destroy();
    bridge.emit("urgent:goal");
    a.s.update(0);
    expect(a.launches).toHaveLength(0);
  });
});
