import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DIR, itemById } from "@tomb/protocol";
import { CosmeticFxSim, COSMETIC_FX, FX_ART, type FxCmd, type FxInput } from "./cosmeticFx";
import { checkAura, checkTrail, FX_BODIES, measureHalfW } from "./highEndFxCheck";
import { HE_AURA_IDS, HE_FEET_IDS, HE_FX_ART, HE_HALF_W, HE_LABEL_UP } from "./highEndFx";

// 12/12 하이엔드 오라 10 · 발자국 4 (highEndFx.ts — 시안 오라·효과 v3): 카탈로그 · 몸 23종 크기 표 · 깊이(뚫고 보임 0) · 그림 수(한 사람 24 이하) · 8방향 발자국 · 달리면 간격

const ALL = [...HE_AURA_IDS, ...HE_FEET_IDS];
const MAX_CMDS = 24;

describe("하이엔드 오라·발자국 — 카탈로그·그림", () => {
  it("14점 모두 부티크 오라·발 칸 (영구 값 오라 30,000~40,000 · 발자국 25,000~28,000) · 연출 규칙 · 그림이 있다", () => {
    for (const id of ALL) {
      const it = itemById(id)!;
      expect(it?.boutique, id).toBe(id.startsWith("hs_") ? "sea" : "camp");
      const perm = it.price * 4;
      if (it.slot === "aura") expect(perm >= 30_000 && perm <= 40_000, id).toBe(true);
      else {
        expect(it.slot, id).toBe("feet");
        expect(perm >= 25_000 && perm <= 28_000, id).toBe(true);
      }
      expect(COSMETIC_FX[id], id).toBeTruthy();
    }
    for (const [k, a] of Object.entries(HE_FX_ART)) {
      expect(FX_ART[k as keyof typeof FX_ART], k).toBe(a);
      const g = a.build();
      expect([g.w, g.h], k).toEqual([a.w * a.frames, a.h]);
    }
  });

  it("몸 반너비 표 = 시트 그림 (몸 23종 · 모든 방향 · 서기·걷기·앉기)", () => {
    expect(FX_BODIES.length).toBe(23);
    for (const b of FX_BODIES) expect(HE_HALF_W[b], b).toBe(measureHalfW(b));
  }, 60_000);
});

describe("하이엔드 오라·발자국 — 깊이 (몸을 뚫고 보이지 않는다)", () => {
  for (const id of HE_AURA_IDS)
    it(`${id}: 몸 23종 × 4방향 × 서기·걷기·앉기 × 낮·밤 × 0~9.6초 — 지나감·뒤인데 앞·고리 높음·후광 덮음 0 · 그림 ${MAX_CMDS}개 이하`, () => {
      const r = checkAura(id);
      expect({ pt: r.passThrough, bo: r.backOver, rh: r.ringHigh, ho: r.haloOver, ex: r.examples }).toEqual({ pt: 0, bo: 0, rh: 0, ho: 0, ex: [] });
      expect(r.maxCmd).toBeLessThanOrEqual(MAX_CMDS);
    }, 120_000);
  for (const id of HE_FEET_IDS)
    it(`${id}: 몸 23종 × 8방향 × 걷기·달리기 × 낮·밤 — 깊이 0 · 그림 ${MAX_CMDS}개 이하`, () => {
      for (const speed of [56, 100]) {
        const r = checkTrail(id, speed);
        expect({ pt: r.passThrough, bo: r.backOver, rh: r.ringHigh, ho: r.haloOver, ex: r.examples }).toEqual({ pt: 0, bo: 0, rh: 0, ho: 0, ex: [] });
        expect(r.maxCmd).toBeLessThanOrEqual(MAX_CMDS);
      }
    }, 120_000);
});

const input = (o: Partial<FxInput>): FxInput => ({ now: 0, dt: 16, x: 100, y: 100, headY: 100, dir: DIR.down, moving: false, hidden: false, artTop: 18, shoulder: 7, hand: { dx: 5, up: 8 }, reduced: false, ...o });

describe("하이엔드 오라·발자국 — 게임 연출 (CosmeticFxSim)", () => {
  it("오라: 모든 몸에서 그려지고 한 사람 24개 이하, 머리 위 오라는 이름표를 올린다", () => {
    for (const id of HE_AURA_IDS)
      for (const body of FX_BODIES) {
        const sim = new CosmeticFxSim();
        sim.setLook([id], body);
        let mx = 0;
        for (let t = 0; t < 6000; t += 50) {
          const out: FxCmd[] = [];
          sim.step(input({ now: t }), out);
          // 프리미엄 외형은 몸에 딸린 등급 연출이 따로 있다 (그건 빼고 센다)
          mx = Math.max(mx, out.filter((c) => c.art.startsWith("he")).length);
          for (const c of out) expect(FX_ART[c.art], c.art).toBeTruthy();
        }
        expect(mx, `${id} ${body}`).toBeGreaterThan(3);
        expect(mx, `${id} ${body}`).toBeLessThanOrEqual(MAX_CMDS);
        expect(sim.labelTop(18, 7), id).toBe(HE_LABEL_UP[id] ? 18 + HE_LABEL_UP[id] : 0);
      }
  }, 60_000);

});

// 발자국은 밤(해질녘·밤)이면 그림이 바뀐다 (러그 솔 lugPrint → lugPrintN · 빛 더함) — cosmeticFx isNight가 실제 시계(KST)를 보므로 낮·밤을 고정해 둘 다 본다
for (const [when, iso] of [["낮", "2026-12-12T03:00:00Z"], ["밤", "2026-12-12T13:00:00Z"]] as const)
describe(`하이엔드 발자국 — 게임 연출 (CosmeticFxSim · ${when})`, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(iso));
  });
  afterEach(() => vi.useRealTimers());

  it("발자국: 실제로 걸은 쪽(8방향)으로 발이 돌고, 달리면 간격이 넓어지고, 한 사람 24개 이하", () => {
    for (const id of HE_FEET_IDS) {
      for (const [dx, dy, d] of [[1, 0, 0], [1, 1, 1], [0, 1, 2], [-1, 1, 3], [-1, 0, 4], [-1, -1, 5], [0, -1, 6], [1, -1, 7]] as const) {
        const sim = new CosmeticFxSim();
        sim.setLook([id], "hood");
        let x = 100;
        let y = 100;
        let mx = 0;
        const frames = new Set<number>();
        for (let t = 0; t < 3000; t += 16) {
          const k = (56 * 16) / 1000 / Math.hypot(dx, dy);
          x += dx * k;
          y += dy * k;
          const out: FxCmd[] = [];
          // 게임(AvatarView)처럼 오라 몸 자리를 늘 함께 넘긴다
          sim.step(input({ now: t, x, y, headY: y, moving: true, aura: { base: y, top: y - 18, dim: 1 } }), out);
          mx = Math.max(mx, out.length);
          // 발 모양 그림(…Print · 밤 …PrintN)은 프레임 = 방향 × 2 + 오른발
          for (const c of out) if (/PrintN?$/.test(c.art)) frames.add(c.frame >> 1);
        }
        expect([...frames], `${id} ${d}`).toEqual([d]);
        expect(mx, `${id} ${d}`).toBeLessThanOrEqual(MAX_CMDS);
      }
      // 걷기·달리기 간격: 같은 거리에서 달리면 자국 수가 적다
      const count = (speed: number) => {
        const sim = new CosmeticFxSim();
        sim.setLook([id], "hood");
        let x = 100;
        const seen = new Set<string>();
        for (let t = 0; t < 1200; t += 16) {
          x += (speed * 16) / 1000;
          const out: FxCmd[] = [];
          sim.step(input({ now: t, x, moving: true, running: speed > 60, aura: { base: 100, top: 82, dim: 1 } }), out);
          for (const c of out) if (/PrintN?$/.test(c.art)) seen.add(`${Math.round(c.x / 4)}`);
        }
        return { n: seen.size, dist: speed * 1.2 };
      };
      const walk = count(56);
      const run = count(100);
      expect(run.dist / Math.max(1, run.n), id).toBeGreaterThan(walk.dist / Math.max(1, walk.n));
    }
  }, 60_000);
});
