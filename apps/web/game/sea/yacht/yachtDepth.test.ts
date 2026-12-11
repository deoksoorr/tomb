import { describe, expect, it } from "vitest";
import { YACHT_GEOM_RAW } from "@tomb/protocol";
import { YACHT_SEA_DOCK, yachtBob, yachtBobAmp, yachtBobPeriod, yachtBobPhase, yachtLayerDepth, yachtLump, yachtLumpUnder } from "./yachtDepth";

// 12/10 운영자 「배가 튜브나 다른 도구랑 겹치면 배가 제일 아래에 있는데?」 — 움직이는 요트는 선체 바닥(물높이 W) 기준 한 덩어리 깊이.
// 바깥 것(튜브·제트스키·카약·헤엄·부표·다른 배)은 자기 발 y 깊이 (곁층 ±3까지 — 튜브 앞 테 y+3, 카약 몸통 y−2).

const DECK = -46_000;
/** 바깥 것 곁층 (SeaRides 몸통 y−1·앞 테 y+3 · SeaKayaks 몸통 y−2·앞 y+3 · 사람 그림자 −0.5·물결 +0.1) */
const SIDE = [-2, -1, -0.5, 0, 0.1, 3];

/** 갑판 위 사람·가구·배 층의 원래 깊이 범위 (그림 위 끝 oy 기준) — 칸 자리 규칙 r */
function parts(g: { h: number; hb: [number, number, number, number] }) {
  const [, hy, , hh] = g.hb;
  const W = hy + hh;
  // 돛대(rigBase ≈ 갑판 북쪽 끝) · 가구 몸통(발 y − 8) · 사람 발 y · 앞 뱃전 W+1 · 깃발·이름판 W+1.1
  const rs = [hy - 2, hy, hy + 4, (hy + W) / 2, W - 2, W + 1, W + 1.06, W + 1.12];
  const top = Math.min(...rs);
  return { W, rs, top, us: [-1, -0.95, -0.9] };
}

describe("움직이는 요트 한 덩어리 깊이", () => {
  const geoms = Object.entries(YACHT_GEOM_RAW);
  it("디자인·단계마다: 물높이보다 7px 넘게 뒤(위)의 바깥 것은 (앞 테 +3 곁층까지) 배 모든 층 뒤, 물높이보다 앞(아래)의 것은 배 모든 층 앞", () => {
    expect(geoms.length).toBeGreaterThan(10);
    for (const [key, g] of geoms) {
      for (const oy of [700, 913, 1500.0]) {
        const p = parts(g);
        const at = { oy, W: oy + p.W, top: p.top, deckDepth: DECK, lump: true };
        const boat = [...p.us.map((u) => yachtLayerDepth({ u }, at)), ...p.rs.map((r) => yachtLayerDepth({ r }, at))];
        // 갑판 위 사람 곁층 (몸 0 · 그림자 −0.5 · 꾸미기 ±0.45 · 김 +0.3) — 사람 깊이는 렌즈 뒤 곁층을 더한다
        const deckY = [oy + g.hb[1] + 2, oy + p.W - 3];
        for (const y of deckY) for (const off of [-0.5, -0.45, -0.3, 0, 0.3, 0.45]) boat.push(yachtLump(oy + p.W, y) + off);
        const lo = Math.min(...boat);
        const hi = Math.max(...boat);
        const W = oy + p.W;
        // 뒤: 배 그림 맨 위(돛대 끝)부터 물높이 7px 앞까지 어디에 있든
        for (let y = oy; y <= W - 7; y += 1) for (const s of SIDE) expect(y + s, `${key} 뒤 y=${y}${s}`).toBeLessThan(lo);
        // 앞: 물높이 + 1px 넘으면 (곁층 −2까지 빼도)
        for (let y = W + 3.5; y <= W + 80; y += 1) for (const s of SIDE) expect(y + s, `${key} 앞 y=${y}${s}`).toBeGreaterThan(hi);
        // 덩어리 두께는 작다 (바깥 것과 섞이는 띠)
        expect(W - lo, key).toBeLessThan(6);
        expect(hi - W, key).toBeLessThan(1.5);
      }
    }
  });

  it("덩어리 안 순서는 칸 자리 규칙 그대로 (선체 < 사람 곁층 < 사람·가구 y 순 < 앞 뱃전 < 깃발·이름판)", () => {
    for (const [, g] of geoms) {
      const p = parts(g);
      const oy = 900;
      const at = { oy, W: oy + p.W, top: p.top, deckDepth: DECK, lump: true };
      const dock = { ...at, lump: false };
      const all = [...p.us.map((u) => ({ u })), ...p.rs.map((r) => ({ r }))];
      const a = all.map((z) => yachtLayerDepth(z, dock));
      const b = all.map((z) => yachtLayerDepth(z, at));
      for (let i = 0; i < all.length; i++) for (let j = 0; j < all.length; j++) if (a[i] < a[j]) expect(b[i]).toBeLessThan(b[j]);
      // 선체는 가장 뒤 사람의 그림자(−0.5)보다도 아래
      const hull = yachtLumpUnder(oy + p.W, oy + p.top, -1);
      expect(hull).toBeLessThan(yachtLump(oy + p.W, oy + p.top) - 0.5);
    }
  });

  it("정박한 배는 칸 자리 깊이 그대로 (부잔교 사람과 맞물림)", () => {
    const at = { oy: 500, W: 560, top: 10, deckDepth: DECK, lump: false };
    expect(yachtLayerDepth({ u: -1 }, at)).toBe(DECK - 1);
    expect(yachtLayerDepth({ r: 40 }, at)).toBe(540);
  });
});

describe("배 출렁임", () => {
  it("정수 px · 위로만 (0 ~ −폭) · 폭 0이면 0", () => {
    for (const amp of [0, 0.3, 1, 1.6, 2, 3, 4]) {
      for (let ph = 0; ph < Math.PI * 4; ph += 0.05) {
        const v = yachtBob(ph, amp);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeLessThanOrEqual(0);
        expect(v).toBeGreaterThanOrEqual(-Math.ceil(amp));
        if (amp === 0) expect(Object.is(v, 0)).toBe(true);
      }
    }
  });

  it("12/10 눈에 보이게: 정박·닻 2px · 항해 3px · 큰 어군·비 4px · 잔잔하면 느리게(약 2.5초)", () => {
    expect(yachtBobAmp(YACHT_SEA_DOCK)).toBe(2);
    expect(yachtBobAmp({ kind: "anchor" })).toBe(2);
    expect(yachtBobAmp({ kind: "sail", speed: 0 })).toBe(3);
    expect(yachtBobAmp({ kind: "sail", speed: 200 })).toBe(3);
    expect(yachtBobAmp({ kind: "sail", speed: 200, rough: true })).toBe(4);
    expect(yachtBobAmp({ kind: "anchor", rough: true })).toBe(4);
    expect(yachtBobPeriod(YACHT_SEA_DOCK)).toBe(2_500);
    expect(yachtBobPeriod(YACHT_SEA_DOCK)).toBeGreaterThan(yachtBobPeriod({ kind: "sail", speed: 100 }));
    expect(yachtBobPeriod({ kind: "sail", rough: true })).toBeLessThan(yachtBobPeriod({ kind: "sail" }));
    // 정박 2px: 한 바퀴에 0 · −1 · −2가 모두
    const vals = new Set<number>();
    for (let ph = 0; ph < Math.PI * 2; ph += 0.01) vals.add(yachtBob(ph, 2));
    expect([...vals].sort()).toEqual([-1, -2, 0]);
  });

  it("칸마다 위상이 다르다 (나란히 정박한 배가 같이 오르내리지 않게)", () => {
    const ph = Array.from({ length: 12 }, (_, i) => yachtBobPhase(i + 1));
    for (let i = 0; i < ph.length; i++) for (let j = i + 1; j < ph.length; j++) expect(Math.abs(ph[i] - ph[j])).toBeGreaterThan(0.05);
  });
});
