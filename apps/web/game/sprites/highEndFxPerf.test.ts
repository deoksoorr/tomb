import { afterEach, describe, expect, it, vi } from "vitest";
import { DIR } from "@tomb/protocol";
import { CosmeticFxSim, type FxCmd, type FxInput } from "./cosmeticFx";
import { HE_AURA_IDS, HE_FEET_IDS } from "./highEndFx";

// 12/12 하이엔드 오라·발자국 성능: 한 채널 60명이 모두 하이엔드 오라 + 발자국을 입고 걸어도
//  한 프레임 그림 명령이 사람마다 48개 이하(오라 24 + 발자국 24) · 60명 계산이 한 프레임(16ms)의 작은 몫 안 (시안 「이미지 명령만, 한 사람 24개 이하」)

const BODIES = ["hood", "cat", "otter", "penguin", "octo", "bear", "raccoon", "deer", "king", "tube"];
const input = (o: Partial<FxInput>): FxInput => ({ now: 0, dt: 16, x: 100, y: 100, headY: 100, dir: DIR.down, moving: true, hidden: false, artTop: 18, shoulder: 7, hand: { dx: 5, up: 8 }, reduced: false, ...o });

// cosmeticFx isNight가 실제 시계(KST)를 봐서 밤엔 명령이 늘어난다 (러그 솔·반딧불 자국마다 빛 하나 더) — 낮·밤을 고정해 둘 다 본다.
//  평균 명령 수: 낮 약 38.7 → 40 미만 그대로 · 밤 약 43.6 (밤 빛은 기획대로) → 45 미만. 사람마다 48개 이하 · 4ms 미만은 낮·밤 같다.
const CASES = [
  { when: "낮", iso: "2026-12-12T03:00:00Z", avg: 40 },
  { when: "밤", iso: "2026-12-12T13:00:00Z", avg: 45 },
] as const;

describe("하이엔드 오라·발자국 — 60명 채널", () => {
  afterEach(() => vi.useRealTimers());
  for (const { when, iso, avg } of CASES)
  it(`${when} · 60명 × 오라 + 발자국 · 걷기·달리기 10초: 사람마다 명령 48개 이하, 평균 ${avg}개 미만, 한 프레임 계산 평균 4ms 미만`, () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(iso));
    const sims = Array.from({ length: 60 }, (_, i) => {
      const s = new CosmeticFxSim();
      s.setLook([HE_AURA_IDS[i % HE_AURA_IDS.length], HE_FEET_IDS[i % HE_FEET_IDS.length]], BODIES[i % BODIES.length]);
      return s;
    });
    const out: FxCmd[] = [];
    let maxPer = 0;
    let total = 0;
    let frames = 0;
    const t0 = performance.now();
    for (let t = 0; t < 10_000; t += 16) {
      for (let i = 0; i < sims.length; i++) {
        const run = i % 3 === 0;
        const sp = run ? 100 : 56;
        const ang = (i / 60) * Math.PI * 2;
        const x = 200 + Math.cos(ang) * ((t * sp) / 1000);
        const y = 200 + Math.sin(ang) * ((t * sp) / 1000);
        out.length = 0;
        sims[i].step(input({ now: t, x, y, headY: y, running: run }), out);
        // 프리미엄 외형 등급 연출(몸에 딸린 것)은 빼고 센다
        maxPer = Math.max(maxPer, out.filter((c) => c.art.startsWith("he")).length);
        total += out.length;
      }
      frames++;
    }
    const ms = (performance.now() - t0) / frames;
    expect(maxPer).toBeLessThanOrEqual(48);
    expect(total / frames / 60).toBeLessThan(avg);
    expect(ms).toBeLessThan(4);
  }, 120_000);
});
