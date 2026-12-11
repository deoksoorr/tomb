import { describe, expect, it } from "vitest";
import { YACHT_TURN_STEP_MS } from "@tomb/protocol";
import { YACHT_FLIP_DELAY_MS, YACHT_FLIP_STEP_MS, yachtTurnTick, type YachtTurnInput, type YachtTurnState } from "./yachtTurnStep";

// 12/10 운영자 「배 타고 오른쪽·왼쪽 돌 때 너무 뚝뚝 끊긴다」: 좌우는 옆모습을 통째로 뒤집지 않고 앞(뒤)모습을 거쳐 반대 옆으로 0.4~0.5초에 돈다

const st = (o: Partial<YachtTurnState> = {}): YachtTurnState => ({ step: 0, vf: 1, turnAt: 0, flipAt: 0, fast: false, ...o });
const base: Omit<YachtTurnInput, "now"> = { target: 0, tf: 1, free: true, ready: true, reduced: false, vy: 0 };

/** 8ms(120fps)마다 돌리며 (장, 뱃머리)가 바뀐 때를 적는다 */
function run(s: YachtTurnState, a: Partial<YachtTurnInput>, ms: number, t0 = 1000): { t: number; step: number; vf: number }[] {
  const out: { t: number; step: number; vf: number }[] = [];
  for (let t = t0; t <= t0 + ms; t += 8) {
    const was = `${s.step},${s.vf}`;
    yachtTurnTick(s, { ...base, ...a, now: t });
    if (`${s.step},${s.vf}` !== was) out.push({ t: t - t0, step: s.step, vf: s.vf });
  }
  return out;
}

describe("요트 보이는 장 돌리기", () => {
  it("동 → 서: 옆 → 앞모습 → 반대 옆 8장, 0.4~0.5초 (뒤집기는 앞모습 장에서)", () => {
    const s = st();
    const seq = run(s, { tf: -1 }, 1000);
    expect(seq.map((x) => [x.step, x.vf])).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [3, -1],
      [2, -1],
      [1, -1],
      [0, -1],
    ]);
    const dur = seq[seq.length - 1].t - seq[0].t;
    expect(dur).toBeGreaterThanOrEqual(7 * YACHT_FLIP_STEP_MS - 8);
    expect(seq[seq.length - 1].t).toBeLessThanOrEqual(500);
    expect(s.fast).toBe(false);
  });

  it("위로 움직이던 배는 뒷모습 쪽으로 돈다 · 위·아래 키를 같이 누르면 그쪽", () => {
    expect(run(st(), { tf: -1, vy: -0.4 }, 1000)[0].step).toBe(-1);
    expect(run(st(), { tf: -1, vy: 0.4 }, 1000)[0].step).toBe(1);
    // 서 → 아래(앞모습)로: 앞모습 쪽으로 돌고 앞모습에서 뒤집혀 멈춘다
    const s = st({ vf: -1 });
    const seq = run(s, { tf: 1, target: 4 }, 1000);
    expect(seq.at(-1)).toMatchObject({ step: 4, vf: 1 });
  });

  it("앞모습으로 달리다 반대 옆: 앞모습 장에서 뒤집고 옆으로 (3장)", () => {
    const s = st({ step: 4, vf: 1 });
    const seq = run(s, { tf: -1, target: 0 }, 1000);
    expect(seq.map((x) => [x.step, x.vf])).toEqual([
      [3, -1],
      [2, -1],
      [1, -1],
      [0, -1],
    ]);
  });

  it("잠깐 눌렀다 떼면(운전 방향이 금방 돌아옴) 돌지 않는다", () => {
    const s = st();
    let t = 1000;
    for (; t < 1000 + YACHT_FLIP_DELAY_MS - 20; t += 8) yachtTurnTick(s, { ...base, tf: -1, now: t });
    for (; t < 1400; t += 8) yachtTurnTick(s, { ...base, tf: 1, now: t });
    expect(s).toMatchObject({ step: 0, vf: 1 });
  });

  it("돌다가 다시 원래 쪽: 그 자리에서 되돌아온다 (뒤집기 전이면 뒤집지 않고)", () => {
    const s = st();
    run(s, { tf: -1 }, YACHT_FLIP_DELAY_MS + 2 * YACHT_FLIP_STEP_MS);
    expect(s.vf).toBe(1);
    expect(s.step).toBeGreaterThan(0);
    const back = run(s, { tf: 1 }, 600, 5000);
    expect(back.at(-1)).toMatchObject({ step: 0, vf: 1 });
  });

  it("출항·귀항 물길(운전 아님) · 그림이 아직 없음 · 움직임 줄이기는 바로 뒤집는다", () => {
    for (const a of [{ free: false }, { ready: false }, { reduced: true }]) {
      const s = st();
      yachtTurnTick(s, { ...base, ...a, tf: -1, now: 1000 });
      expect(s, JSON.stringify(a)).toMatchObject({ step: 0, vf: -1 });
    }
  });

  it("위·아래 ↔ 옆은 예전처럼 한 장 YACHT_TURN_STEP_MS (3장 0.4초)", () => {
    const s = st();
    const seq = run(s, { target: 4 }, 1000);
    expect(seq.map((x) => x.step)).toEqual([1, 2, 3, 4]);
    expect(seq[1].t - seq[0].t).toBe(Math.ceil(YACHT_TURN_STEP_MS / 8) * 8);
  });
});
