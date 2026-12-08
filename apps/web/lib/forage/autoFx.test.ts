import { describe, expect, it } from "vitest";
import {
  AUTO_BITE_FLOOR,
  AUTO_FISH_EVERY_MS,
  AUTO_NO_END,
  autoCatchTimes,
  autoFxSchedule,
  autoGatherExtra,
  autoHit,
  autoHitInMs,
  autoNextInMs,
  autoTriesTotal,
  beatAuto,
  newAutoSession,
  withAutoFx,
  type AutoSession,
} from "./auto";

// 12/8 운영자 「자동 속도도 빠르게 해 줘, 그냥 다」: 입질 시간 −% → 자동 낚시 간격(좌대 포함), 채집 추가 획득 +% → 자동 채집 1개 더

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 8, 3, 0);
const RAFT_EVERY = 15_000;

/** from부터 until까지 30초마다 신호 (쭉 접속) */
function alive(s: AutoSession, from: number, until: number): AutoSession {
  for (let t = from + 30_000; t <= until; t += 30_000) s = beatAuto(s, t);
  return beatAuto(s, until);
}
const fish = (r: [number, number][], every?: number): AutoSession => {
  const s = { ...newAutoSession(777, "f_1172_932", "lake", 1, T0), ...(every ? { every } : {}) };
  return r.length ? { ...s, fx: { t: T0, k: 0, r } } : s;
};

describe("효과 일정 (칭호·각인 = 끝 없음, 요리·축복 = 끝 시각)", () => {
  it("끝나는 때마다 합이 줄어든다", () => {
    const r = autoFxSchedule(
      [
        { v: 0.2, until: AUTO_NO_END },
        { v: 0.15, until: T0 + 10 * MIN },
        { v: 0.15, until: T0 + 30 * MIN },
        { v: 0, until: AUTO_NO_END },
        { v: 0.5, until: T0 - 1 },
      ],
      T0,
    );
    expect(r).toEqual([
      [T0 + 10 * MIN, 0.5],
      [T0 + 30 * MIN, 0.35],
      [AUTO_NO_END, 0.2],
    ]);
    expect(autoFxSchedule([], T0)).toEqual([]);
  });

  it("효과가 없으면 세션 모양이 예전 그대로 (fx 칸 없음)", () => {
    const s = fish([]);
    expect(withAutoFx(s, T0, [])).toBe(s);
  });
});

describe("자동 낚시 간격", () => {
  it("태양(입질 −20%): 한 시간 120번 → 150번", () => {
    expect(autoTriesTotal(alive(fish([]), T0, T0 + 60 * MIN))).toBe(120);
    expect(autoTriesTotal(alive(fish([[AUTO_NO_END, 0.2]]), T0, T0 + 60 * MIN))).toBe(150);
  });

  it("다 더해도 원래 간격의 30% 밑으로는 안 줄어든다", () => {
    expect(AUTO_BITE_FLOOR).toBe(0.3);
    const s = alive(fish([[AUTO_NO_END, 0.95]]), T0, T0 + 60 * MIN);
    expect(autoTriesTotal(s)).toBe(Math.floor((60 * MIN) / (AUTO_FISH_EVERY_MS * 0.3)));
  });

  it("좌대(15초)도 같은 비율: 한 시간 240번 → 300번", () => {
    expect(autoTriesTotal(alive(fish([], RAFT_EVERY), T0, T0 + 60 * MIN))).toBe(240);
    expect(autoTriesTotal(alive(fish([[AUTO_NO_END, 0.2]], RAFT_EVERY), T0, T0 + 60 * MIN))).toBe(300);
  });

  it("요리·축복이 끝나면 그 시각부터 원래 간격 (앞 30분 −50% → 120번, 뒤 30분 → 60번)", () => {
    const s = alive(fish([[T0 + 30 * MIN, 0.5]]), T0, T0 + 60 * MIN);
    expect(autoTriesTotal(s)).toBe(180);
    const times = autoCatchTimes(s, 1, 180);
    expect(times).toHaveLength(180);
    expect(times[119]).toBe(T0 + 30 * MIN);
    expect(times[179]).toBe(T0 + 60 * MIN);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
  });

  it("정산 때 일정을 다시 적어도 번호가 이어진다 (칭호를 벗으면 그때부터 원래 간격)", () => {
    let s = alive(fish([[AUTO_NO_END, 0.2]]), T0, T0 + 20 * MIN + 7_000);
    const before = autoTriesTotal(s);
    s = { ...withAutoFx(s, s.beat, []), done: before };
    expect(autoTriesTotal(s)).toBe(before);
    const t1 = s.beat;
    s = alive(s, t1, t1 + 10 * MIN);
    const total = autoTriesTotal(s);
    // 20분 7초까지 −20% (50번 + 남은 진행), 그 뒤 10분은 30초마다
    expect(total).toBe(Math.floor((20 * MIN + 7_000) / 24_000 + (10 * MIN) / AUTO_FISH_EVERY_MS));
    const times = autoCatchTimes(s, before + 1, total);
    expect(times).toHaveLength(total - before);
    for (const t of times) expect(t).toBeGreaterThan(t1);
    expect(times.at(-1)).toBeLessThanOrEqual(t1 + 10 * MIN);
  });

  it("끊긴 동안은 세지 않는다 (접속 구간만)", () => {
    let s = alive(fish([[AUTO_NO_END, 0.2]]), T0, T0 + 10 * MIN);
    s = beatAuto(s, T0 + 60 * MIN); // 50분 끊김 (신호 간격 40분 넘음)
    s = alive(s, T0 + 60 * MIN, T0 + 70 * MIN);
    expect(autoTriesTotal(s)).toBe(Math.floor((20 * MIN) / 24_000));
  });

  it("다음 찌·다음 걸리는 찌까지 남은 시간도 줄어든 간격으로", () => {
    let s = alive(fish([[AUTO_NO_END, 0.2]]), T0, T0 + 7 * MIN + 1_234);
    const total = autoTriesTotal(s);
    expect(autoTriesTotal(beatAuto(s, s.beat + autoNextInMs(s)))).toBe(total + 1);
    expect(autoTriesTotal(beatAuto(s, s.beat + autoNextInMs(s) - 2))).toBe(total);
    const ms = autoHitInMs(s)!;
    s = beatAuto(s, s.beat + ms);
    const k = autoTriesTotal(s);
    expect(autoHit(777, k)).toBe(true);
    for (let j = total + 1; j < k; j++) expect(autoHit(777, j)).toBe(false);
  });
});

describe("자동 채집 1개 더", () => {
  const gather = (r: [number, number][], kind: "herb" | "dig"): AutoSession => ({ ...fish(r), g: kind, ...(r.length ? { fx: { t: T0, k: 0, r } } : {}) });

  it("채집 추가 획득 +20%면 캔 것의 약 20%에 1개 더, 효과가 없으면 0", () => {
    const s = gather([[AUTO_NO_END, 0.2]], "herb");
    const n = Array.from({ length: 5000 }, (_, i) => autoGatherExtra(s, i + 1, "herb", T0 + i * 1000)).filter(Boolean).length;
    expect(n / 5000).toBeGreaterThan(0.17);
    expect(n / 5000).toBeLessThan(0.23);
    const none = gather([], "herb");
    expect(Array.from({ length: 500 }, (_, i) => autoGatherExtra(none, i + 1, "herb", T0)).some(Boolean)).toBe(false);
  });

  it("발굴은 손 채집처럼 1개 더가 없다, 효과가 끝난 뒤 캔 것도 없다", () => {
    const dig = gather([[AUTO_NO_END, 0.9]], "dig");
    expect(Array.from({ length: 500 }, (_, i) => autoGatherExtra(dig, i + 1, "dig", T0)).some(Boolean)).toBe(false);
    const short = gather([[T0 + MIN, 0.9]], "herb");
    expect(Array.from({ length: 500 }, (_, i) => autoGatherExtra(short, i + 1, "herb", T0 + 2 * MIN)).some(Boolean)).toBe(false);
  });

  it("채집 세션은 간격이 그대로 (효과는 1개 더에만)", () => {
    expect(autoTriesTotal(alive(gather([[AUTO_NO_END, 0.5]], "herb"), T0, T0 + 60 * MIN))).toBe(120);
  });
});
