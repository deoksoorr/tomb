import { describe, expect, it } from "vitest";
import { DIR, FARM_SET_IDS, RAFT_SET_IDS } from "@tomb/protocol";
import { CosmeticFxSim, FX_ART, type FxCmd, type FxInput } from "./cosmeticFx";
import { FARM_FLOUNDER_CYCLE } from "./farmSetFx";

// 12/9 양식장 영구 한 벌 세트 연출 「은빛 물결」 (CosmeticFxSim — 내 화면·남 화면·입어 보기 같은 길, raftSetFx.test와 같은 검사)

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
  reduced: false,
  ...o,
});
const fm = (out: FxCmd[]) => out.filter((c) => String(c.art).startsWith("fm"));
const jw = (out: FxCmd[]) => out.filter((c) => String(c.art).startsWith("jw"));
function run(look: readonly string[], o: Partial<FxInput> = {}): FxCmd[] {
  const sim = new CosmeticFxSim();
  sim.setLook(look);
  const out: FxCmd[] = [];
  sim.step(input(o), out);
  return out;
}

describe("12/9 양식장 영구 한 벌 「은빛 물결」", () => {
  it("영구 넷을 다 입었을 때만 (셋이면 없음, 다른 꾸미기를 더 입어도 그대로) · 좌대 연출과 따로", () => {
    expect(fm(run(FARM_SET_IDS)).length).toBeGreaterThan(0);
    expect(jw(run(FARM_SET_IDS))).toEqual([]);
    expect(fm(run(RAFT_SET_IDS))).toEqual([]);
    expect(fm(run([...FARM_SET_IDS, "fm_buoycap", "aura_sparkle"])).length).toBeGreaterThan(0);
    for (let i = 0; i < FARM_SET_IDS.length; i++) expect(fm(run(FARM_SET_IDS.filter((_, k) => k !== i)))).toEqual([]);
    expect(fm(run(["fm_buoycap", "fm_apron", "fm_creel"]))).toEqual([]);
  });

  it("넙치는 발 앞만 가로로 오간다 (몸 뒤로 돌지 않는다 · 왕복하며 양쪽 끝에 닿는다) · 그림 프레임은 그림 안 · 발 둘레 20px 안", () => {
    const xs: number[] = [];
    const sim = new CosmeticFxSim();
    sim.setLook(FARM_SET_IDS);
    for (let t = 0; t < FARM_FLOUNDER_CYCLE; t += 40) {
      const out: FxCmd[] = [];
      sim.step(input({ now: t, depth: 200 }), out);
      for (const c of fm(out)) {
        expect(c.frame).toBeLessThan(FX_ART[c.art].frames);
        expect(Math.abs(c.x - 100)).toBeLessThan(20);
        if (c.art === "fmFlounder" && c.layer === "body") {
          expect(c.depth).toBeGreaterThan(200);
          xs.push(c.x);
        }
      }
    }
    expect(Math.min(...xs)).toBeLessThan(92);
    expect(Math.max(...xs)).toBeGreaterThan(108);
  });

  it("움직임 줄이기: 시각이 달라도 같은 그림 (넙치는 발 왼쪽 앞에 멈춤, 반짝임 없음)", () => {
    const a = fm(run(FARM_SET_IDS, { reduced: true, now: 1234 }));
    const b = fm(run(FARM_SET_IDS, { reduced: true, now: 98765 }));
    expect(a).toEqual(b);
    expect(a.some((c) => c.art === "fmFlounder" && c.x < 100)).toBe(true);
    expect(a.some((c) => c.art === "fmGlint")).toBe(false);
  });

  it("밤(미리보기는 늘 밤처럼): 은빛 물빛 + 부표 등 둘과 불빛을 빛 층에 · 숨은 자세(잠수 등)엔 없음", () => {
    const night = fm(run(FARM_SET_IDS, { still: true }));
    expect(night.some((c) => c.art === "fmSheen" && c.layer === "light")).toBe(true);
    expect(night.filter((c) => c.art === "fmLamp")).toHaveLength(2);
    expect(night.some((c) => c.art === "fmLampGlow" && c.layer === "light")).toBe(true);
    expect(fm(run(FARM_SET_IDS, { hidden: true }))).toEqual([]);
  });
});
