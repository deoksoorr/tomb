import { DIR, itemById, raceAuraIds } from "@tomb/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COSMETIC_FX, CosmeticFxSim, FX_ART, fxArtGrid, fxIconGrid, type FxCmd, type FxInput } from "./cosmeticFx";
import { DEEP_FX_ART } from "./deepRaceFx";

// 12/5 심해 레이스 1위 오라 3종 (레이스 오라 칸): 그림·아이콘이 있고, 낮·밤 그림 수가 회장님 독대 오라 상한(40) 안,
// 화면 밖이면 그리지 않고, 움직임 줄이기면 시각과 무관한 한 장면

const AURAS = ["dp_aura_glow", "dp_aura_ink", "dp_aura_duo"] as const;

const input = (o: Partial<FxInput> = {}): FxInput => ({
  now: 1000,
  dt: 16,
  x: 100,
  y: 200,
  headY: 200,
  dir: DIR.down,
  moving: false,
  hidden: false,
  artTop: 18,
  shoulder: 7,
  hand: { dx: 5.5, up: 6 },
  face: { dx: 0, up: 10, top: 17 },
  reduced: false,
  ...o,
});

function run(look: string[], o: Partial<FxInput> = {}, n = 200) {
  const sim = new CosmeticFxSim();
  sim.setLook(look, "hood");
  let max = 0;
  const all: FxCmd[][] = [];
  for (let i = 0; i < n; i++) {
    const out: FxCmd[] = [];
    sim.step(input({ now: 1000 + i * 41, ...o }), out);
    max = Math.max(max, out.length);
    all.push(out);
  }
  return { max, all };
}

afterEach(() => vi.useRealTimers());

describe("심해 레이스 1위 오라", () => {
  it("레이스 오라 칸 아이템이고, 오라 규칙·아이콘이 있다", () => {
    expect(raceAuraIds("deep").sort()).toEqual([...AURAS].sort());
    for (const id of AURAS) {
      expect(itemById(id)?.slot).toBe("raceAura");
      expect(COSMETIC_FX[id]?.kind).toBe("aura");
      const icon = fxIconGrid(id);
      expect(icon?.w).toBe(16);
      expect(icon?.px.filter((v) => v & 255).length, id).toBeGreaterThan(60);
    }
  });

  it("그림은 모두 FX_ART에 있고 비어 있지 않다", () => {
    for (const id of Object.keys(DEEP_FX_ART) as (keyof typeof DEEP_FX_ART)[]) {
      const a = DEEP_FX_ART[id];
      const g = fxArtGrid(id);
      expect(g.w, id).toBe(a.w * a.frames);
      expect(g.h, id).toBe(a.h);
      expect(g.px.some((v) => v & 255), id).toBe(true);
    }
  });

  it("낮: 오라마다 그림을 내고 상한 40 안, 그림은 모두 FX_ART에 있다", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 5, 3, 0))); // 한국 낮 12시
    for (const id of AURAS) {
      const { max, all } = run([id]);
      expect(max, id).toBeGreaterThan(10);
      expect(max, id).toBeLessThanOrEqual(40);
      for (const out of all) for (const c of out) expect(FX_ART[c.art], c.art).toBeDefined();
      // 발밑·몸 뒤·앞 층이 모두 쓰인다 (12/12 반려 도장의 쾅 물결은 몸을 덮지 않게 몸 뒤로 — 낮엔 빛 층을 안 쓴다, 밤엔 도장 빛)
      const layers = new Set(all.flat().map((c) => c.layer));
      expect([...layers].sort(), id).toEqual(id === "dp_aura_ink" ? ["body", "ground"] : ["body", "ground", "light"]);
    }
  });

  it("밤에도 (빛 층 겹그림까지) 그림 수 상한 40 안 — 몸 크기마다", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 5, 18, 0))); // 한국 새벽 3시
    for (const id of AURAS) for (const artTop of [14, 18, 21, 26]) expect(run([id], { artTop }, 500).max, `${id} ${artTop}`).toBeLessThanOrEqual(40);
  });

  it("화면 밖·숨김이면 그리지 않고, 움직임 줄이기면 시각과 무관하게 같은 모습", () => {
    for (const id of AURAS) {
      expect(run([id], { offscreen: true }, 20).max).toBe(0);
      expect(run([id], { hidden: true }, 20).max).toBe(0);
      const a = run([id], { reduced: true, now: 5 }, 1).all[0];
      const b = run([id], { reduced: true, now: 77777 }, 1).all[0];
      expect(a.length, id).toBeGreaterThan(5);
      expect(a.map((c) => [c.art, c.frame, c.x, c.y])).toEqual(b.map((c) => [c.art, c.frame, c.x, c.y]));
    }
  });

  it("도장은 쾅 주기마다 옆(번갈아 왼쪽·오른쪽)에 찍힌다 — 반려 자국·전결 글자", () => {
    const { all } = run(["dp_aura_ink"], {}, 400);
    const xs = new Set(all.flat().filter((c) => c.art === "dpBanryeo").map((c) => Math.sign(c.x - 100)));
    expect([...xs].sort()).toEqual([-1, 1]);
    expect(run(["dp_aura_duo"], {}, 400).all.flat().some((c) => c.art === "dpJeongyeol")).toBe(true);
  });
});
