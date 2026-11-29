import { describe, expect, it } from "vitest";
import { CAMP_PIER, CAMP_POOL, RUN_MULTIPLIER, WALK_SPEED, campPoolD, campWet } from "@tomb/protocol";
import { WET_DEEP_PX, WET_HOLD_MS, WetGate } from "./wetGate";

// 11/29 운영자 「잔교에서 좌대 4~6 갈 때, 돌아오는 건 괜찮은데 처음 벗어날 때 수영이 바로 적용이 안 돼」
const DT = 1000 / 60;
const SWIM = 0.6; // entities/Player SWIM_SPEED
const EDGE = CAMP_PIER.y - CAMP_PIER.w / 2; // 잔교 북쪽 끝 (발 y가 이보다 작으면 물)

/** 잔교 위 y0에서 vy(px/s)로 곧게 걸어(헤엄쳐) 가며, 보이는 헤엄 여부가 처음 바뀐 발 y */
function switchY(x: number, y0: number, vy: number, swimV: number): number {
  const g = new WetGate();
  let y = y0;
  let now = 1000;
  const start = g.step(campWet, x, y, now);
  for (let i = 0; i < 400; i++) {
    now += DT;
    const wet = g.step(campWet, x, y, now);
    if (wet !== start) return y;
    y += ((wet ? swimV : vy) * DT) / 1000;
  }
  return NaN;
}

describe("물가 헤엄 판정 (logic/wetGate)", () => {
  it("잔교 끝에서 걸어·달려 나가면 발이 잔교를 벗어나자마자(2~3px) 헤엄친다 — 좌대 4~6 사다리 줄 x 어디서나", () => {
    for (const x of [1010, 1022, 1050, 1061, 1100, 1140, 1178])
      for (const v of [WALK_SPEED, WALK_SPEED * RUN_MULTIPLIER]) {
        const y = switchY(x, EDGE + 8, -v, -v * SWIM);
        expect(EDGE - y, `x ${x} 속도 ${v}`).toBeGreaterThan(0);
        expect(EDGE - y, `x ${x} 속도 ${v} — 전에는 걷기 9px·달리기 16px 지나서야`).toBeLessThanOrEqual(WET_DEEP_PX + (v * DT) / 1000 + 0.01);
      }
  });

  it("헤엄쳐 돌아올 때도 같은 거리에서 걷기로 바뀐다 (나갈 때와 대칭)", () => {
    for (const x of [1022, 1100, 1178]) {
      const out = EDGE - switchY(x, EDGE + 8, -WALK_SPEED, -WALK_SPEED * SWIM);
      const back = switchY(x, EDGE - 14, WALK_SPEED * SWIM, WALK_SPEED * SWIM) - EDGE;
      expect(back).toBeGreaterThanOrEqual(0);
      expect(Math.abs(out - back), `x ${x} 나감 ${out.toFixed(1)} · 돌아옴 ${back.toFixed(1)}`).toBeLessThanOrEqual(1.5);
    }
  });

  it("물가를 따라 비스듬히 걸으며 경계를 2px 안에서 들락날락해도 헤엄·걷기가 움찔거리지 않는다 (r18 그대로)", () => {
    // 달그늘 소 물가(campPoolD = 1)를 따라 돌며 물가에 수직으로 ±1.5px 흔들기
    const edgeAt = (a: number): [number, number] => {
      let lo = 0.5;
      let hi = 1.5;
      for (let k = 0; k < 30; k++) {
        const m = (lo + hi) / 2;
        if (campPoolD(CAMP_POOL.x + Math.cos(a) * CAMP_POOL.rx * m, CAMP_POOL.y + Math.sin(a) * CAMP_POOL.ry * m) <= 1) lo = m;
        else hi = m;
      }
      return [CAMP_POOL.x + Math.cos(a) * CAMP_POOL.rx * lo, CAMP_POOL.y + Math.sin(a) * CAMP_POOL.ry * lo];
    };
    for (const a0 of [0.3, 1.2, 2.0, 2.8]) {
      const g = new WetGate();
      let now = 1000;
      let rawFlips = 0;
      let flips = 0;
      let lastRaw: boolean | null = null;
      let last: boolean | null = null;
      for (let i = 0; i < 120; i++) {
        const a = a0 + i * 0.002;
        const [ex, ey] = edgeAt(a);
        const nx = Math.cos(a);
        const ny = Math.sin(a);
        const off = Math.sin(i * 0.9) * 1.5;
        const x = ex + nx * off;
        const y = ey + ny * off;
        const raw = campWet(x, y);
        const wet = g.step(campWet, x, y, now);
        if (lastRaw !== null && raw !== lastRaw) rawFlips++;
        if (last !== null && wet !== last) flips++;
        lastRaw = raw;
        last = wet;
        now += DT;
      }
      expect(rawFlips, `각 ${a0}: 발밑은 자주 바뀐다`).toBeGreaterThan(10);
      expect(flips, `각 ${a0}: 보이는 헤엄은 거의 그대로`).toBeLessThanOrEqual(2);
    }
  });

  it("경계 가까이에서는 새 값이 WET_HOLD_MS 이어져야 바뀐다", () => {
    const g = new WetGate();
    const water = (_x: number, y: number) => y < 0; // y 0 위가 물
    expect(g.step(water, 0, 5, 0)).toBe(false);
    // 물로 1px (둘레 점이 섞인다) → 기다린다
    expect(g.step(water, 0, -1, 10)).toBe(false);
    expect(g.step(water, 0, -1, 10 + WET_HOLD_MS - 1)).toBe(false);
    expect(g.step(water, 0, -1, 10 + WET_HOLD_MS)).toBe(true);
    // 땅으로 WET_DEEP_PX 넘게 → 바로
    expect(g.step(water, 0, WET_DEEP_PX + 0.5, 400)).toBe(false);
  });
});
