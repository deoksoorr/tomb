import { describe, expect, it } from "vitest";
import { YACHT_SPEED_MAX, stepYacht, yachtCoastOk, yachtGeom, type YachtMotion, type YachtPose } from "@tomb/protocol";
import { stepYachtView, yachtFaceWant } from "./yachtDriveFace";

// 12/10 운영자: 「위나 아래로 가다가 ↖를 누르다 ↗를 누르면 가는 방향만 바뀌어야 하는데 좌우(옆모습)가 바뀐다」 · 위로 눌러도 안 도는 자리

const g = yachtGeom("modern", 2)!;
const ok = (p: YachtPose) => yachtCoastOk(g, p, 2);
const S = Math.SQRT1_2;
/** 33ms 걸음으로 ms 동안 그 방향 */
function drive(m: YachtMotion, ax: number, ay: number, ms: number, t0 = 0, log?: { o?: number; f: number }[]): number {
  let t = t0;
  for (; t < t0 + ms; t += 33) {
    stepYachtView(m, { ax, ay, run: false }, 33, 2, g, ok, t);
    log?.push({ o: m.o, f: m.f });
  }
  return t;
}

describe("운전 모습 규칙", () => {
  it("대각선은 지금 모습 유지: 앞·뒷모습이면 그대로(위·아래가 반대면 앞↔뒤), 옆모습이면 옆", () => {
    expect(yachtFaceWant(-1, -S, -S, true, false)).toBe(-1);
    expect(yachtFaceWant(-1, S, -S, true, false)).toBe(-1);
    expect(yachtFaceWant(1, -S, S, true, false)).toBe(1);
    expect(yachtFaceWant(-1, S, S, true, false)).toBe(1);
    expect(yachtFaceWant(undefined, S, -S, true, false)).toBeUndefined();
    // 순수(조이스틱 조금 기울어도)일 때만 바뀐다
    expect(yachtFaceWant(undefined, 0.2, -1, true, false)).toBe(-1);
    expect(yachtFaceWant(-1, -1, 0.2, true, false)).toBeUndefined();
    expect(yachtFaceWant(-1, 0, 0, false, true)).toBeUndefined();
  });

  it("뒷모습으로 가다 ↖ → ↗ : 뒷모습·뱃머리 좌우 그대로 (가는 방향만)", () => {
    const m: YachtMotion = { x: 1110, y: 1300, vx: 0, vy: 0, f: 1 };
    let t = drive(m, 0, -1, 800);
    expect(m.o).toBe(-1);
    const f = m.f;
    const log: { o?: number; f: number }[] = [];
    t = drive(m, -S, -S, 900, t, log);
    drive(m, S, -S, 900, t, log);
    expect(log.every((x) => x.o === -1 && x.f === f)).toBe(true);
    // 앞모습도 같다 (↙ → ↘)
    const n: YachtMotion = { x: 1110, y: 1200, vx: 0, vy: 0, f: -1 };
    let u = drive(n, 0, 1, 800);
    expect(n.o).toBe(1);
    const log2: { o?: number; f: number }[] = [];
    u = drive(n, -S, S, 900, u, log2);
    drive(n, S, S, 900, u, log2);
    expect(log2.every((x) => x.o === 1 && x.f === -1)).toBe(true);
  });

  it("↑ → ↗ → → : 뒷모습 유지하다 순수 오른쪽에서 옆모습(동쪽)으로", () => {
    const m: YachtMotion = { x: 1110, y: 1300, vx: 0, vy: 0, f: -1 };
    let t = drive(m, 0, -1, 800);
    t = drive(m, S, -S, 700, t);
    expect(m.o).toBe(-1);
    expect(m.f).toBe(-1);
    drive(m, 1, 0, 1500, t);
    expect(m.o).toBeUndefined();
    expect(m.f).toBe(1);
  });

  it("옆모습에서 대각선은 옆모습 그대로", () => {
    const m: YachtMotion = { x: 1110, y: 1300, vx: 0, vy: 0, f: 1 };
    const log: { o?: number; f: number }[] = [];
    drive(m, S, -S, 1200, 0, log);
    expect(log.every((x) => x.o === undefined)).toBe(true);
  });

  it("「지나가는 배 길」 가까이에서 위로: 살짝 밀어 바로 돈다 (밀기 없으면 한참) · 한 걸음은 서버 속도 한도 안", () => {
    // 12/13 맵을 아래로 160px — 큰 배 길도 (1425 → 1585)
    const start = (): YachtMotion => ({ x: 1110, y: 1585, vx: 40, vy: 0, f: 1 });
    expect(ok({ x: 1110, y: 1585, f: 1 })).toBe(true);
    expect(ok({ x: 1110, y: 1585, f: 1, o: -1 })).toBe(false);
    const plain = start();
    let tp = 0;
    while (!plain.o && tp < 3000) {
      stepYacht(plain, { ax: 0, ay: -1, run: false }, 33, 2, g, ok);
      tp += 33;
    }
    const m = start();
    let t = 0;
    let maxStep = 0;
    while (!m.o && t < 3000) {
      const x0 = m.x;
      const y0 = m.y;
      stepYachtView(m, { ax: 0, ay: -1, run: false }, 33, 2, g, ok, t);
      maxStep = Math.max(maxStep, Math.hypot(m.x - x0, m.y - y0));
      t += 33;
    }
    expect(m.o).toBe(-1);
    expect(t).toBeLessThan(tp * 0.6);
    expect(maxStep).toBeLessThan((YACHT_SPEED_MAX * 33) / 1000);
    expect(ok({ x: m.x, y: m.y, f: m.f, o: -1 })).toBe(true);
  });
});

describe("앞·뒷모습에서 옆으로 나올 때", () => {
  it("↗(뒷모습) → → : 옆으로 나오는 그 걸음에 뱃머리도 동쪽 (한 걸음 늦게 뒤집혀 덜컥이지 않게)", () => {
    const m: YachtMotion = { x: 1110, y: 1300, vx: 0, vy: 0, f: -1 };
    let t = drive(m, 0, -1, 800);
    t = drive(m, S, -S, 800, t);
    expect(m).toMatchObject({ o: -1, f: -1 });
    const log: { o?: number; f: number }[] = [];
    drive(m, 1, 0, 600, t, log);
    const firstSide = log.findIndex((x) => x.o === undefined);
    expect(firstSide).toBeGreaterThanOrEqual(0);
    expect(log[firstSide].f).toBe(1);
  });
});
