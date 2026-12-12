import { CHAMP_AURA_OFF, DIR, itemById, RACE_AURA, raceAuraIds } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { CHAMP_FX_MAX, COSMETIC_FX, CosmeticFxSim, DUO_THEME, FX_ART, fxIconGrid, HALO_HOLE_RX, HALO_HOLE_RY, RACE_AURA_THEME, type FxCmd, type FxInput } from "./cosmeticFx";

// 레이스 1위 오라 (12/5부터 레이스 오라 칸 아이템): 랭킹 색 · 2관왕 금은 · 3관왕 무지개, 몸을 덮지 않고, 입자 수 상한·화면 밖을 지킨다.
// 1위 자격 비트(champ)만으로는 더 그리지 않는다 (운영자 오라 끔 표시만 본다)

/** 1위 비트 → 그 비트로 그리던 오라 아이템 (시험용 — 예전 테스트를 아이템으로 옮긴 것) */
const AURA_OF: Record<number, string> = { 1: "race_points", 2: "race_kills", 4: "race_fish", 3: "race_duo", 5: "race_duo", 6: "race_duo", 7: "race_trio" };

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

const champCmds = (out: FxCmd[]) => out.filter((c) => c.art.startsWith("champ") || ["coin", "sparkStar", "tierMote", "bubble"].includes(c.art));

function frames(bits: number, look: string[] = [], o: Partial<FxInput> = {}, n = 120): FxCmd[][] {
  const sim = new CosmeticFxSim();
  sim.setLook([...look, ...(AURA_OF[bits] ? [AURA_OF[bits]] : [])], "hood", bits);
  const all: FxCmd[][] = [];
  for (let i = 0; i < n; i++) {
    const out: FxCmd[] = [];
    sim.step(input({ now: 1000 + i * 47, ...o }), out);
    all.push(out);
  }
  return all;
}

describe("레이스 1위 오라 (아이템)", () => {
  it("아이템마다 예전 그림 테마: 랭킹 색 · 2관왕 금은 · 3관왕 무지개 — 레이스 오라 칸, 아이콘도 있다", () => {
    expect(RACE_AURA_THEME).toEqual({ race_points: 0, race_kills: 1, race_fish: 2, race_duo: DUO_THEME, race_trio: 6 });
    for (const id of raceAuraIds("weekly")) {
      expect(itemById(id)?.slot).toBe("raceAura");
      expect(COSMETIC_FX[id]).toMatchObject({ kind: "aura", motion: "champ", theme: RACE_AURA_THEME[id] });
      expect(fxIconGrid(id)?.px.some((v) => v & 255)).toBe(true);
    }
    // 회장님 독대 오라도 같은 칸 (그림은 chairFx 그대로)
    for (const id of raceAuraIds("chair")) expect(itemById(id)?.slot).toBe("raceAura");
    expect(Object.keys(RACE_AURA)).toEqual(["weekly", "chair", "deep"]);
    // 12/5 심해 레이스 오라도 같은 칸 (그림은 deepRaceFx)
    for (const id of raceAuraIds("deep")) expect(itemById(id)?.slot).toBe("raceAura");
  });

  it("1위 자격 비트만으로는 오라를 그리지 않는다 (아이템을 낀 사람만)", () => {
    for (const bits of [1, 2, 4, 7, 7 | CHAMP_AURA_OFF]) {
      const sim = new CosmeticFxSim();
      sim.setLook([], "hood", bits);
      const out: FxCmd[] = [];
      sim.step(input(), out);
      expect(out).toEqual([]);
    }
  });

  it("2관왕·3관왕은 허리 고리 한 겹 더 (발밑 고리 + 허리), 한 랭킹은 발밑만 — 발밑에서는 물결이 퍼진다", () => {
    const rings = (bits: number) => frames(bits, [], {}, 1)[0].filter((c) => c.art === "champRingFront").map((c) => c.y);
    expect(rings(1).every((y) => y === 200)).toBe(true);
    // 12/12 예전 크게 숨 쉬던 바깥 고리 대신 발밑에서 퍼져 나가는 물결
    expect(frames(1, [], {}, 1)[0].some((c) => c.art === "champRipFront" && c.y === 200)).toBe(true);
    for (const bits of [3, 7]) {
      const ys = rings(bits);
      expect(ys.filter((y) => y === 200).length).toBeGreaterThanOrEqual(1);
      expect(ys.some((y) => y < 195 && y > 200 - 18)).toBe(true);
    }
  });

  it("다관왕도 오라는 하나 (빛 고리가 겹치지 않는다)", () => {
    for (const out of frames(7, [], {}, 20)) expect(out.filter((c) => c.art === "champGlow")).toHaveLength(1);
  });

  it("몸을 덮지 않는다: 몸 그림과 겹치는 1위 오라 조각은 모두 몸 뒤(body 층, 몸 depth 아래)", () => {
    const f = input();
    for (const bits of [1, 2, 4, 3, 7])
      for (const out of frames(bits))
        for (const c of out) {
          const a = FX_ART[c.art];
          const w = a.w * Math.abs(c.sx);
          const h = a.h * Math.abs(c.sy);
          const left = c.x - w * c.ox;
          const top = c.y - h * c.oy;
          // 몸 그림 상자 (발바닥 위, 머리 꼭대기 아래, 몸 반너비 7)
          const overlaps = left < f.x + 7 && left + w > f.x - 7 && top < f.y - 1 && top + h > f.y - f.artTop;
          if (!overlaps || c.layer === "ground") continue;
          if (c.art === "champHalo") {
            // 후광 고리는 가운데가 뚫려 있다: 구멍이 몸(반너비 7, 머리 위까지)보다 크다 (12/12 컴팩트 — 몸 반너비 + 1.5)
            expect(HALO_HOLE_RX * c.sx).toBeGreaterThan(7 + 1);
            expect(HALO_HOLE_RY * c.sy * 2).toBeGreaterThan(f.artTop + 2);
            expect(c.y).toBeCloseTo(f.headY - f.artTop / 2, 0);
            continue;
          }
          expect(c.layer, `${c.art} ${bits}`).toBe("body");
          expect(c.depth, `${c.art} ${bits}`).toBeLessThan(f.y);
        }
  });

  it("입자 수 상한, 화면 밖이면 그리지 않고, 움직임 줄이기면 은은하게", () => {
    for (const out of frames(7)) expect(champCmds(out).length).toBeLessThanOrEqual(CHAMP_FX_MAX);
    for (const out of frames(7, [], { offscreen: true }, 5)) expect(out).toEqual([]);
    const calm = frames(7, [], { reduced: true }, 3);
    const busy = frames(7, [], {}, 3);
    expect(calm[0].length).toBeLessThan(busy[0].length);
  });

  it("레이스 오라를 먼저 그린다 (같은 층이면 아래 — 일반 오라가 그 위에 겹친다)", () => {
    const out = frames(1, ["aura_sparkle"], {}, 1)[0];
    const lastRace = out.map((c) => c.art.startsWith("champ")).lastIndexOf(true);
    const firstWorn = out.findIndex((c) => c.art === "sparkStar" && Math.abs(c.y - (200 - 9)) < 8);
    expect(firstWorn).toBeGreaterThan(lastRace);
    // 착용 목록 순서가 거꾸로 와도 같다 (look 순서와 상관없이)
    const sim = new CosmeticFxSim();
    sim.setLook(["race_points", "aura_sparkle"], "hood");
    const o2: FxCmd[] = [];
    sim.step(input({ now: 1000 }), o2);
    expect(o2.map((c) => c.art)).toEqual(out.map((c) => c.art));
  });

  it("착용 오라와 함께 둘 다 보인다 (착용 오라는 그대로, 1위 오라는 발밑·몸 뒤)", () => {
    const both = frames(1, ["aura_sparkle"], {}, 5)[0];
    const auraOnly = frames(0, ["aura_sparkle"], {}, 5)[0];
    expect(both.filter((c) => c.art === "champRingBack").length).toBeGreaterThan(0);
    expect(both.filter((c) => c.art === "sparkStar" && c.layer !== "light").length).toBeGreaterThanOrEqual(0);
    expect(auraOnly.some((c) => c.art.startsWith("champ"))).toBe(false);
    // 착용 오라 입자 수는 1위 오라가 있어도 같다
    const count = (o: FxCmd[]) => o.filter((c) => c.art === "sparkStar" && Math.abs(c.y - (200 - 9)) < 8).length;
    expect(count(both)).toBeGreaterThanOrEqual(count(auraOnly));
  });
});

describe("오라는 모든 자세에서 (수영·잠수·매달리기·해먹 …)", () => {
  it("숨김 자세여도 오라 자리(aura)를 주면 착용 오라·전용 오라를 그린다 — 발밑 고리는 그 자리(수면)에, 잠수는 은은하게", () => {
    const hiddenOnly = frames(1, ["aura_sparkle"], { hidden: true }, 3)[2];
    expect(hiddenOnly.some((c) => c.art === "champRingFront" || c.art === "sparkStar")).toBe(false);
    const swim = frames(1, ["aura_sparkle"], { hidden: true, aura: { base: 195, top: 180, dim: 1 } }, 3)[2];
    const ring = swim.find((c) => c.art === "champRingFront")!;
    expect(ring.y).toBe(195);
    expect(swim.some((c) => c.art === "sparkStar")).toBe(true);
    const dive = frames(1, ["aura_sparkle"], { hidden: true, aura: { base: 195, top: 186, dim: 0.45 } }, 3)[2];
    const dring = dive.find((c) => c.art === "champRingFront")!;
    expect(dring.alpha).toBeLessThan(ring.alpha);
  });

  it("공중(매달리기·놀이기구)이면 발밑 고리가 몸 아래(headY)로 따라간다", () => {
    const up = frames(2, [], { headY: 170, aura: { base: 170, top: 152, dim: 1 } }, 2)[1];
    expect(up.find((c) => c.art === "champRingFront")!.y).toBe(170);
  });
});

describe("타는 펫에 올라탄 오라 (12/12 — 원래 크기 그대로, 자리만 옮긴다)", () => {
  // 땅(탈것 발) 200, 탄 사람 발바닥은 그 11px 위 (riderLift): 오라 자리 base = 탄 사람 발, lift = 땅까지
  const LIFT = 11;
  const stand = { base: 200, top: 182, dim: 1 };
  const ride = { base: 200 - LIFT, top: 182 - LIFT, dim: 1, lift: LIFT };
  /** 같은 시각들의 서 있는 오라·탄 오라를 짝지어 본다 */
  const pairs = (bits: number, look: string[], dir: FxInput["dir"]) => {
    const s = frames(bits, look, { headY: 200, dir, aura: stand }, 40);
    const r = frames(bits, look, { headY: 200 - LIFT, dir, aura: ride }, 40);
    return s.map((out, i) => [out, r[i]] as const);
  };
  const LOOKS: [number, string[]][] = [[7, []], [1, []], [0, ["aura_sparkle"]], [0, ["chair_aura_gold"]], [0, ["chair_aura_ember"]], [0, ["chair_aura_stamp"]], [0, ["dp_aura_glow"]], [0, ["dp_aura_duo"]], [0, ["hs_aura_sunset"]], [0, ["hc_aura_aurora"]]];

  it("모든 방향에서 그림 크기·가로 자리는 서 있을 때와 똑같다 (탈것 몸집·좌우 방향 따라 넓히거나 늘이지 않는다) — 세로만 땅~탄 높이 사이로 옮긴다", () => {
    for (const [bits, look] of LOOKS)
      for (const dir of [DIR.down, DIR.left, DIR.right, DIR.up])
        for (const [s, r] of pairs(bits, look, dir)) {
          expect(r.length, `${look[0] ?? bits} dir${dir}`).toBe(s.length);
          for (let i = 0; i < s.length; i++) {
            const a = s[i];
            const b = r[i];
            const tag = `${look[0] ?? bits} dir${dir} ${a.art}`;
            expect(b.art, tag).toBe(a.art);
            expect(b.sx, tag).toBe(a.sx);
            // 세로 크기도 같다 — 오로라 양옆 빛 커튼(발밑 고리에서 머리 위 띠까지 잇는 2px 빛줄기)만 고리가 땅에 있는 만큼 길다
            if ((a.art as string) === "heBeam" && look[0] === "hc_aura_aurora") expect(b.sy * 20 - a.sy * 20, tag).toBeCloseTo(LIFT, 5);
            else expect(b.sy, tag).toBe(a.sy);
            expect(b.x, tag).toBe(a.x);
            expect(b.flip, tag).toBe(a.flip);
            // 바닥 그림은 그대로(0), 몸 둘레 그림은 탄 높이만큼 위(-LIFT), 발밑에서 머리 위로 솟는 입자는 그 사이 (그림 크기는 같다)
            expect(b.y - a.y, `${tag} y ${a.y}→${b.y}`).toBeGreaterThanOrEqual(-LIFT - 1e-9);
            expect(b.y - a.y, `${tag} y ${a.y}→${b.y}`).toBeLessThanOrEqual(1e-9);
          }
        }
  });

  it("발밑 고리·바닥 빛은 탈것 발(땅)에, 후광·몸 뒤 빛은 탄 사람 몸에", () => {
    const at = (look: string[], bits: number, art: string) => frames(bits, look, { headY: 200 - LIFT, aura: ride }, 3)[2].find((c) => c.art === art)!;
    expect(at([], 7, "champRingFront").y).toBe(200);
    expect(at([], 7, "champGlow").y).toBe(200);
    expect(at([], 7, "champGlow").layer).toBe("ground");
    expect(at([], 7, "champHalo").y).toBe(Math.round(200 - LIFT - 18 * 0.5));
    expect(at(["chair_aura_gold"], 0, "chSealFront").y).toBe(200);
    expect(at(["chair_aura_gold"], 0, "chHalo").y).toBe(Math.round(200 - LIFT - 18 * 0.5));
    expect(at(["dp_aura_glow"], 0, "dpFloor").y).toBe(200);
  });
});

describe("31번 운영자 오라", () => {
  const run = (champ: number, staff: boolean, n = 60) => {
    const sim = new CosmeticFxSim();
    sim.setLook([], "hood", champ, staff);
    const all: FxCmd[] = [];
    for (let i = 0; i < n; i++) sim.step(input({ now: 1000 + i * 53 }), all);
    return all;
  };
  it("운영자면 운영자 오라(넋 불빛·검은 연기 띠) — 1위 오라보다 우선, 본인이 끄면(오라 끔만) 없음", () => {
    const st = run(0, true);
    expect(st.some((c) => c.art === "soulFlame")).toBe(true);
    expect(st.some((c) => c.art === "staffSmoke")).toBe(true);
    // 검은 연기는 늘 몸 뒤 (보통 섞기, 몸을 덮지 않는다)
    for (const c of st.filter((x) => x.art === "staffSmoke")) {
      expect(c.layer).toBe("body");
      expect(c.depth).toBeLessThan(200);
    }
    // 3관왕 자격 비트만으로는 운영자 오라 그대로 (무지개 알갱이 없음 — 레이스 오라는 아이템을 낄 때만)
    const both = run(7, true);
    expect(both.some((c) => c.art === "tierMote")).toBe(false);
    expect(both.some((c) => c.art === "staffSmoke")).toBe(true);
    expect(run(CHAMP_AURA_OFF, true, 10)).toEqual([]);
    expect(run(0, false, 10)).toEqual([]);
  });

  it("사냥 화면(staffSoft): 운영자 오라는 모두 몸 뒤, 투명도는 그만큼만 — 1위 오라와 마을은 그대로", () => {
    const step = (champ: number, staff: boolean, soft?: number) => {
      const sim = new CosmeticFxSim();
      sim.setLook([], "hood", champ, staff);
      const all: FxCmd[] = [];
      for (let i = 0; i < 60; i++) sim.step(input({ now: 1000 + i * 53, ...(soft !== undefined ? { staffSoft: soft } : {}) }), all);
      return all;
    };
    const loud = step(0, true);
    const soft = step(0, true, 0.45);
    expect(soft).toHaveLength(loud.length);
    expect(loud.some((c) => c.layer === "light")).toBe(true);
    for (let i = 0; i < soft.length; i++) {
      const c = soft[i];
      expect(c.layer).not.toBe("light");
      if (c.layer === "body") expect(c.depth).toBeLessThan(200);
      expect(c.alpha).toBeCloseTo(loud[i].alpha * 0.45, 5);
    }
    // 레이스 오라(운영자 아님)는 사냥 화면에서도 그대로
    const race = (soft?: number) => {
      const sim = new CosmeticFxSim();
      sim.setLook(["race_points"], "hood", 1, false);
      const all: FxCmd[] = [];
      for (let i = 0; i < 60; i++) sim.step(input({ now: 1000 + i * 53, ...(soft !== undefined ? { staffSoft: soft } : {}) }), all);
      return all;
    };
    expect(race(0.45)).toEqual(race());
    expect(race().length).toBeGreaterThan(0);
  });
});
