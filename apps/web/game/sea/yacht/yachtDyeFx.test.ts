import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { DYE_SPECIALS } from "@tomb/protocol";
import { Grid } from "../../sprites/pixel";
import { isDinghyArt, yachtArt, type YachtDesign, type YachtTier } from "./yachtArt";
import { bakeYachtFx, diffShade, fxSpot, glowSpots, maskPixels, nudgeColor, packFrames, turnFxBody, turnFxPalette, visibleMask, yachtFxAt, yachtFxLook, yachtFxMasks, yachtFxParts, YACHT_FX_FRAMES, YACHT_FX_SHADE } from "./yachtDyeFx";
import { loadTurn, setTurnLoader, turnPalette, type TurnData } from "./yachtTurnArt";

// 12/14 요트 선체·포인트 띠 특수 색 (금빛 광택·반짝이·무지개·야광): 색 해석 · 부위 가면 · 프레임 색 계산

const lum = (v: number) => (((v >>> 24) & 255) + ((v >>> 16) & 255) + ((v >>> 8) & 255)) / 3;

describe("요트 특수 색 해석", () => {
  it("dye.ts 특수 색 종류 전부를 선체·포인트에서 읽는다 (바탕 색은 앞 hex)", () => {
    for (const k of DYE_SPECIALS) {
      expect(yachtFxParts(`#e8b84a~${k}`, null)).toEqual([{ part: "hull", kind: k, color: 0xe8b84a }]);
      expect(yachtFxParts(null, `#2c3442~${k}`)).toEqual([{ part: "accent", kind: k, color: 0x2c3442 }]);
    }
    expect(yachtFxParts("#112233~r", "#445566~s").map((f) => f.part)).toEqual(["hull", "accent"]);
  });

  it("보통 색·빈 값·모르는 종류 글자는 연출 없음", () => {
    expect(yachtFxParts("#e8b84a", "#2c3442")).toEqual([]);
    expect(yachtFxParts(null, undefined)).toEqual([]);
    expect(yachtFxParts("#e8b84a~z", null)).toEqual([]);
  });

  it("살짝 비튼 색은 채널마다 6만큼 가운데 쪽으로 (같은 밝기 무리)", () => {
    expect(nudgeColor(0xffffff)).toBe(0xf9f9f9);
    expect(nudgeColor(0x000000)).toBe(0x060606);
    expect(nudgeColor(0x80207f)).toBe(0x7a2685);
  });
});

describe("부위 가면", () => {
  it("diffShade: 두 그림이 다른 불투명 칸만, 색은 흰 그림 칸 · 불투명도는 진짜 그림 칸", () => {
    const a = new Grid(3, 1);
    const b = new Grid(3, 1);
    const w = new Grid(3, 1);
    a.set(0, 0, 0x102030);
    b.set(0, 0, 0x162636);
    w.set(0, 0, 0xf0f0f0);
    a.set(1, 0, 0x777777);
    b.set(1, 0, 0x777777);
    a.set(2, 0, 0x102030, 40);
    b.set(2, 0, 0x162636, 40);
    const m = diffShade(a, b, w)!;
    expect(m.px[0]).toBe(Grid.rgba(0xf0f0f0, 255));
    expect(m.px[1]).toBe(0);
    expect(m.px[2]).toBe(0);
    expect(diffShade(a, a, w)).toBeNull();
  });

  const SHIPS: [YachtDesign, YachtTier][] = [
    ["modern", 1],
    ["modern", 3],
    ["runabout", 2],
    ["catamaran", 1],
    ["trawler", 3],
    ["party", 2],
    ["pearl", 1],
    ["white", 2],
    ["riviera", 1],
    // 12/16 1인 쪽배 3안
    ["skiff", 1],
    ["lograft", 1],
    ["sloop", 1],
  ];
  it.each(SHIPS)("%s %i단계: 선체·포인트 가면이 있고, 그 층 그림 칸 안에만, 명암은 밝다", (design, tier) => {
    for (const [part, hull, accent] of [
      ["hull", 0x2e4a86, undefined],
      ["accent", undefined, 0xd8504a],
    ] as const) {
      const m = yachtFxMasks({ tier, design, ...(hull !== undefined ? { hull } : {}), ...(accent !== undefined ? { accent } : {}) }, part);
      const art = yachtArt(tier, { design, sails: "furled", ...(hull !== undefined ? { hull } : {}), ...(accent !== undefined ? { accent } : {}) });
      const total = (["hull", "rig", "front"] as const).reduce((n, k) => n + (m[k] ? maskPixels(m[k]!).length : 0), 0);
      // 12/17 쪽배는 띠 염색 없음 — 띠 가면이 비어야 한다 (늘 디자인 기본 띠 색)
      if (part === "accent" && isDinghyArt(design)) {
        expect(total, `${design}${tier} ${part}`).toBe(0);
        continue;
      }
      expect(total, `${design}${tier} ${part}`).toBeGreaterThan(part === "hull" ? 40 : 4);
      for (const k of ["hull", "rig", "front"] as const) {
        const g = m[k];
        if (!g) continue;
        expect(g.w).toBe(art.w);
        expect(g.h).toBe(art.h);
        let sum = 0;
        let n = 0;
        for (let i = 0; i < g.px.length; i++) {
          if (!(g.px[i] & 255)) continue;
          expect(art[k].px[i] & 255, `${design}${tier} ${part} ${k} 칸 ${i}`).toBeGreaterThan(0);
          sum += lum(g.px[i]);
          n++;
        }
        // 무지개가 바탕 색에 묻히지 않게 거의 흰색 명암 (평균이 밝다)
        if (n > 20) expect(sum / n, `${design}${tier} ${part} ${k}`).toBeGreaterThan(120);
      }
    }
  });

  it("서쪽(돌린) 그림도 가면이 있다", () => {
    const m = yachtFxMasks({ tier: 2, design: "modern", west: true, hull: 0xd8504a }, "hull");
    expect(m.hull && maskPixels(m.hull).length).toBeGreaterThan(40);
  });

  it("특수 색 바탕 색이 없으면(기본색) 가면을 만들지 않는다", () => {
    expect(yachtFxMasks({ tier: 1, design: "modern" }, "hull")).toEqual({});
  });

  it("visibleMask: 겹친 그림에서 다른 층이 덮은 칸은 뺀다", () => {
    const layer = new Grid(2, 1);
    layer.set(0, 0, 0x2e4a86);
    layer.set(1, 0, 0x2e4a86);
    const mask = new Grid(2, 1);
    mask.set(0, 0, 0xeeeeee);
    mask.set(1, 0, 0xeeeeee);
    const comp = new Grid(2, 1);
    comp.draw(layer, 0, 0);
    comp.set(1, 0, 0x8a5a2a); // 가구가 덮음
    const v = visibleMask(comp, [{ layer, mask }])!;
    expect(maskPixels(v)).toEqual([0]);
    comp.set(0, 0, 0x8a5a2a);
    expect(visibleMask(comp, [{ layer, mask }])).toBeNull();
  });
});

describe("반짝 별·야광 빛 자리", () => {
  it("fxSpot은 가면 칸 중 하나 (같은 pick이면 같은 자리)", () => {
    const px = [5, 17, 23];
    const a = fxSpot(px, 10, 3)!;
    expect(px).toContain(a.y * 10 + a.x);
    expect(fxSpot(px, 10, 3)).toEqual(a);
    expect(fxSpot([], 10, 3)).toBeNull();
  });

  it("glowSpots는 가로로 고르게 n곳 안 (겹치지 않게)", () => {
    const px = Array.from({ length: 40 }, (_, x) => 3 * 40 + x);
    const s = glowSpots(px, 40, 4);
    expect(s).toHaveLength(4);
    expect(new Set(s.map((q) => q.x)).size).toBe(4);
    for (const q of s) expect(q.y).toBe(3);
    expect(glowSpots([], 40, 4)).toEqual([]);
  });
});

describe("프레임 색 (사람 특수 색과 같은 박자)", () => {
  const fx = (kind: (typeof DYE_SPECIALS)[number]) => ({ part: "hull", kind, color: 0x2e4a86 });

  it("무지개: 덮개 색이 시간에 따라 돈다 (명암은 그대로 — 곱하기)", () => {
    const a = yachtFxAt(fx("r"), 0, 0, false).layer!;
    const b = yachtFxAt(fx("r"), 3000, 0, false).layer!;
    expect(a.add).toBe(false);
    expect(a.alpha).toBeGreaterThan(0.5);
    expect(a.tint).not.toBe(b.tint);
    // 9초에 한 바퀴
    expect(yachtFxAt(fx("r"), 9000, 0, false).layer!.tint).toBe(a.tint);
  });

  it("금빛 광택: 번쩍일 때 더하기 빛이 세지고 별이 뜬다", () => {
    const peak = yachtFxAt(fx("g"), 1400, 0, false);
    const calm = yachtFxAt(fx("g"), 100, 0, false);
    expect(peak.layer!.add).toBe(true);
    expect(peak.layer!.alpha).toBeGreaterThan(calm.layer!.alpha);
    expect(peak.glint.k).toBeGreaterThan(0.5);
  });

  it("반짝이: 자리를 바꿔 가며 별이 반짝인다", () => {
    const picks = new Set<number>();
    let lit = 0;
    for (let t = 0; t < 9000; t += 450) {
      const r = yachtFxAt(fx("s"), t, 0, false);
      if (r.glint.k > 0.05) {
        lit++;
        picks.add(r.glint.pick);
      }
    }
    expect(lit).toBeGreaterThan(3);
    expect(picks.size).toBeGreaterThan(2);
  });

  it("야광: 낮엔 없고 밤엔 바탕 색으로 빛난다", () => {
    expect(yachtFxAt(fx("n"), 1000, 0, false).layer).toBeNull();
    const n = yachtFxAt(fx("n"), 1000, 0, true).layer!;
    expect(n.add).toBe(true);
    expect(n.tint).toBe(0x2e4a86);
  });

  it("움직임 줄이기: 별이 없고 4초 안에서는 같은 색", () => {
    const a = yachtFxAt(fx("r"), 4100, 0, false, true);
    const b = yachtFxAt(fx("r"), 7900, 0, false, true);
    expect(a.layer!.tint).toBe(b.layer!.tint);
    expect(yachtFxAt(fx("g"), 1400, 0, false, true).glint.k).toBe(0);
  });
});

describe("구운 장면 (옆모습·미리보기 — 무지개 흐름·광택 띠)", () => {
  const fx = (kind: (typeof DYE_SPECIALS)[number]) => ({ part: "hull", kind, color: 0x2e4a86 });
  /** 가로로 긴 선체 띠 가면 (40×6, 위 2줄 밝고 아래 어둡게) */
  const band = () => {
    const g = new Grid(50, 10);
    for (let y = 2; y < 8; y++) for (let x = 5; x < 45; x++) g.set(x, y, y < 4 ? 0xf2f2f2 : 0xb0b0b0);
    return g;
  };

  it("가면 상자만큼, 종류마다 정한 장 수로 굽는다 (가면 밖 칸은 비운다)", () => {
    for (const k of DYE_SPECIALS) {
      const b = bakeYachtFx(band(), fx(k))!;
      expect(b.box).toEqual({ x: 5, y: 2, w: 40, h: 6 });
      expect(b.frames).toHaveLength(YACHT_FX_FRAMES[k]);
      for (const f of b.frames) expect(maskPixels(f)).toHaveLength(240);
    }
    expect(bakeYachtFx(new Grid(4, 4), fx("r"))).toBeNull();
    expect(bakeYachtFx(band(), fx("g"), { whole: true })!.box).toEqual({ x: 0, y: 0, w: 50, h: 10 });
  });

  it("무지개: 한 장 안에서 선체를 따라 색이 바뀌고, 다음 장은 띠가 4px 흘러간 모습", () => {
    const b = bakeYachtFx(band(), fx("r"))!;
    const f0 = b.frames[0];
    const f1 = b.frames[1];
    const at = (g: Grid, x: number) => g.px[2 * g.w + x];
    expect(new Set(Array.from({ length: 40 }, (_, x) => at(f0, x))).size).toBeGreaterThan(8);
    for (let x = 0; x < 30; x++) expect(at(f1, x + 4)).toBe(at(f0, x));
    // 명암 그대로 (아래 줄이 더 어둡다)
    expect(lum(f0.px[5 * f0.w + 10])).toBeLessThan(lum(f0.px[2 * f0.w + 10]));
  });

  it("금빛 광택·반짝이: 쉬는 장은 은은하고, 띠 장은 지나가는 자리만 밝다 (띠가 앞으로 옮겨 간다)", () => {
    for (const k of ["g", "s"] as const) {
      const b = bakeYachtFx(band(), fx(k))!;
      const idle = b.frames[0];
      const bright = (g: Grid) => {
        let best = -1;
        let bx = -1;
        for (let x = 0; x < g.w; x++) {
          const v = lum(g.px[3 * g.w + x]);
          if (v > best) {
            best = v;
            bx = x;
          }
        }
        return { best, bx };
      };
      const xs = b.frames.slice(1).map((g) => bright(g));
      expect(Math.max(...xs.map((q) => q.best))).toBeGreaterThan(bright(idle).best + 40);
      const mid = xs.slice(2, 6).map((q) => q.bx);
      for (let i = 1; i < mid.length; i++) expect(mid[i], k).toBeGreaterThanOrEqual(mid[i - 1]);
    }
  });

  it("야광은 가면 한 장 (색은 곱하기 색으로)", () => {
    const m = band();
    const b = bakeYachtFx(m, fx("n"))!;
    expect(b.frames[0].px[0]).toBe(m.px[2 * m.w + 5]);
  });

  it("packFrames: 장을 한 판에 모으고 자리를 돌려준다 (넓이 2048 안)", () => {
    const fr = Array.from({ length: 16 }, () => new Grid(300, 40));
    const { sheet, at } = packFrames(fr);
    expect(at).toHaveLength(16);
    expect(sheet.w).toBeLessThanOrEqual(2048);
    expect(new Set(at.map((a) => `${a.x},${a.y}`)).size).toBe(16);
    for (const a of at) {
      expect(a.x + 300).toBeLessThanOrEqual(sheet.w);
      expect(a.y + 40).toBeLessThanOrEqual(sheet.h);
    }
  });

  it("yachtFxLook: 무지개 장은 160ms마다 · 광택은 띠 때만 띠 장 · 야광은 밤에만 · 움직임 줄이기는 띠·별 없음", () => {
    expect(yachtFxLook(fx("r"), 0, 0, false).look!.frame).toBe(0);
    expect(yachtFxLook(fx("r"), 170, 0, false).look!.frame).toBe(1);
    expect(yachtFxLook(fx("r"), 160 * 16, 0, false).look!.frame).toBe(0);
    expect(yachtFxLook(fx("g"), 100, 0, false).look!.frame).toBe(0);
    const peak = yachtFxLook(fx("g"), 1400, 0, false);
    expect(peak.look!.frame).toBeGreaterThan(0);
    expect(peak.look!.add).toBe(true);
    expect(peak.glint.k).toBeGreaterThan(0.5);
    const frames = new Set<number>();
    for (let t = 0; t < 3600; t += 50) frames.add(yachtFxLook(fx("s"), t, 0, false).look!.frame);
    expect(frames.size).toBe(YACHT_FX_FRAMES.s);
    expect(yachtFxLook(fx("n"), 0, 0, false).look).toBeNull();
    expect(yachtFxLook(fx("n"), 0, 0, true).look!.tint).toBe(0x2e4a86);
    expect(yachtFxLook(fx("g"), 1400, 0, false, true).look!.frame).toBe(0);
    expect(yachtFxLook(fx("g"), 1400, 0, false, true).glint.k).toBe(0);
    expect(yachtFxLook(fx("r"), 4100, 0, false, true).look!.frame).toBe(yachtFxLook(fx("r"), 7900, 0, false, true).look!.frame);
  });
});

describe("돌기 그림 가면 (조리법 색표)", () => {
  it("부위 명암 무게가 절반 이상인 색만 남긴다", () => {
    const d = { design: "modern", tier: 1, L: 0, D: 0, S: 0, C: 0, hw2: 0, views: [], pal: [[255, 0, 0, 0, 1, 1], [255, 0, 0, 0, 5, 1], [255, 10, 10, 10, 2, 0.3], [255, 200, 0, 0]] } as unknown as TurnData;
    const shade = new Uint32Array([0, 11, 22, 33, 44]);
    expect([...turnFxPalette(d, "hull", shade)]).toEqual([0, 11, 0, 0, 0]);
    expect([...turnFxPalette(d, "accent", shade)]).toEqual([0, 0, 22, 0, 0]);
  });

  let d: TurnData | null = null;
  beforeAll(async () => {
    const ROOT = join(__dirname, "..", "..", "..", "public", "yacht-turn");
    setTurnLoader(async (key) => {
      try {
        const b = readFileSync(join(ROOT, `${key}.bin`));
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      } catch {
        return null;
      }
    });
    d = await loadTurn("modern2");
  });

  it("앞모습·돌기 그림에서 선체·포인트 가면이 배 칸 안에 나온다", () => {
    expect(d).toBeTruthy();
    for (const v of d!.views.filter((x) => x.n === "f" || x.n === "d2" || x.n === "b")) {
      for (const part of ["hull", "accent"] as const) {
        const shade = turnPalette(d!, part === "hull" ? YACHT_FX_SHADE : 0x2e4a86, part === "accent" ? YACHT_FX_SHADE : 0x2e4a86);
        const g = turnFxBody(v, turnFxPalette(d!, part, shade), "default");
        const px = maskPixels(g);
        expect(px.length, `${v.n} ${part}`).toBeGreaterThan(part === "hull" ? 30 : 3);
        for (const i of px) expect(v.sl[i]).toBeGreaterThan(0);
      }
    }
  });
});
