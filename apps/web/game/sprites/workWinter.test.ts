import { describe, expect, it } from "vitest";
import { installFakeCanvas } from "../camp/campTestCanvas";
installFakeCanvas();
import { seaColliders, SEA_QUARRY_DECK, WORK_ZONES } from "@tomb/protocol";
import { SNOW } from "./winterArt";
import { QUARRY_RAIL, quarryOre, workToolFrame, workZoneArt } from "./workArt";
import { workSnowCap, workWinterGrid, workXmasKey, workXmasStrings } from "./workWinter";

// 11/30 일터 겨울·크리스마스판 + 채석장 왼쪽 난간 (운영자: 보이지 않는 벽)
const piece = (id: "dig" | "quarry" | "garden", key: string) => [...workZoneArt(id).pieces, ...workZoneArt(id).free].find((p) => p.key === key)!;
const snowShare = (g: { w: number; h: number; px: Uint32Array }) => {
  const snow = new Set<number>([SNOW.hi, SNOW.mid, SNOW.lo, SNOW.shade]);
  let n = 0;
  let all = 0;
  for (const v of g.px) {
    if ((v & 255) === 0) continue;
    all++;
    if (snow.has(v >>> 8)) n++;
  }
  return n / all;
};

describe("일터 겨울판 바닥", () => {
  it("텃밭은 캠핑장 눈밭처럼 거의 다 덮이고(고랑은 남음), 발굴 현장·채석장은 군데군데", () => {
    const g = workWinterGrid("g-ground", piece("garden", "g-ground").g, false);
    const d = workWinterGrid("dig-ground", piece("dig", "dig-ground").g, false);
    const q = workWinterGrid("q-ground", piece("quarry", "q-ground").g, false);
    expect(snowShare(g)).toBeGreaterThan(0.75);
    expect(snowShare(g)).toBeLessThan(0.99);
    for (const s of [d, q]) {
      expect(snowShare(s)).toBeGreaterThan(0.08);
      expect(snowShare(s)).toBeLessThan(0.6);
    }
  });

  it("크기·원본은 그대로 (그림을 바꿔 끼워도 자리가 안 어긋난다)", () => {
    for (const z of WORK_ZONES)
      for (const p of [...workZoneArt(z.id).pieces, ...workZoneArt(z.id).free]) {
        const before = p.g.px.slice();
        const w = workWinterGrid(p.key, p.g, true);
        expect([w.w, w.h]).toEqual([p.g.w, p.g.h]);
        expect(p.g.px).toEqual(before);
      }
  });

  it("소품은 윗면 눈(snowCap) — 바닥·웅덩이는 빼고, 크리스마스 장식은 팻말·작업등만", () => {
    expect(workSnowCap("g-ground")).toBe(0);
    expect(workSnowCap("dig-puddle1")).toBe(0);
    expect(workSnowCap("q-rock1")).toBeGreaterThan(0);
    expect(workSnowCap("g-fenceT")).toBeGreaterThan(0);
    expect(["dig-sign", "q-sign", "g-sign", "sea-worklamp", "camp-worklamp"].every(workXmasKey)).toBe(true);
    expect(workXmasKey("g-ground")).toBe(false);
    const sign = piece("dig", "dig-sign").g;
    expect(workWinterGrid("dig-sign", sign, true).px).not.toEqual(sign.px);
  });

  it("크리스마스 전구 줄: 일터마다 작업등 머리 사이 (발굴·텃밭 하나, 채석장 둘)", () => {
    expect(workXmasStrings("dig")).toHaveLength(1);
    expect(workXmasStrings("garden")).toHaveLength(1);
    expect(workXmasStrings("quarry")).toHaveLength(2);
    for (const z of WORK_ZONES) for (const s of workXmasStrings(z.id)) expect(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])).toBeGreaterThan(20);
  });

  it("일하는 동작: 겨울판은 발굴·텃밭에서 눈이 튄다 (크기는 같다)", () => {
    for (const z of ["dig", "garden"] as const) {
      const a = workToolFrame(z, 4, undefined, true);
      const b = workToolFrame(z, 4);
      expect(snowShare(a)).toBeGreaterThan(snowShare(b));
    }
    expect(workToolFrame("quarry", 4, quarryOre(1), true).w).toBe(workToolFrame("quarry", 4, quarryOre(1)).w);
  });
});

describe("채석장 왼쪽 난간 = 막는 자리 (보이지 않는 벽 없음)", () => {
  it("판석 데크 왼쪽 난간 충돌(데크 왼쪽 바깥 띠)이 그린 난간과 같은 자리 · 위(백사장 쪽)는 연다", () => {
    const d = SEA_QUARRY_DECK;
    const rails = seaColliders().filter((r) => r.x + r.w <= d.x && r.x + r.w >= d.x - 1 && r.y < d.y + d.h && r.y + r.h > d.y);
    expect(rails.length).toBeGreaterThan(0);
    const y0 = Math.min(...rails.map((r) => r.y));
    const y1 = Math.max(...rails.map((r) => r.y + r.h));
    const x0 = Math.min(...rails.map((r) => r.x));
    // 난간 그림 가운데가 충돌 띠 안, 위아래 끝이 충돌 띠 위아래 끝과 4px 안
    expect(QUARRY_RAIL.x).toBeGreaterThan(x0);
    expect(QUARRY_RAIL.x).toBeLessThan(d.x);
    expect(Math.abs(QUARRY_RAIL.y0 - y0)).toBeLessThanOrEqual(4);
    expect(Math.abs(QUARRY_RAIL.y1 - y1)).toBeLessThanOrEqual(4);
    expect(piece("quarry", "q-railL")).toBeTruthy();
  });
});
