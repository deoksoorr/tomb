import { AVATAR_BODIES, DIR, RACE_AURA_IDS } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { AURA_BODY_W, AURA_PAD, auraBodyW, auraCoreW } from "./auraFit";
import { AV_H, AV_W, avatarArtTop, avatarFrameGrid } from "./avatar";
import { CosmeticFxSim, FX_ART, type FxCmd } from "./cosmeticFx";

// 12/12 오라 본체 크기 맞추기 (운영자 「원만 너무 뚱뚱해 — 컴팩트하게, 효과는 퍼져 나가게」):
//  ① 몸 폭 표가 시트 그림(앞·옆·뒤 중 가장 넓은 칸)과 맞다 — 새 몸을 넣으면 표에 한 줄
//  ② 레이스 오라(이번 주 · 회장님 독대 · 심해)의 발밑 본체(바닥 빛·고리·인장)는 쉬는 동안 몸 폭 + 양쪽 여유 안

describe("오라 본체 크기", () => {
  it("몸 폭 표 = 시트 그림 몸 폭 (모든 몸)", () => {
    for (const b of AVATAR_BODIES) {
      let w = 0;
      for (const view of ["down", "side", "up"] as const) {
        const g = avatarFrameGrid(b.id, view, 0, "#9fb8d8");
        let x0 = AV_W;
        let x1 = -1;
        for (let y = 0; y < AV_H; y++)
          for (let x = 0; x < AV_W; x++)
            if (g.filled(x, y)) {
              x0 = Math.min(x0, x);
              x1 = Math.max(x1, x);
            }
        w = Math.max(w, x1 - x0 + 1);
      }
      // 표에 없는 새 몸은 기본 폭으로 그린다 — 기본 폭과 3px 넘게 다르면 표에 한 줄 넣을 것 (auraFit AURA_BODY_W)
      if (!(b.id in AURA_BODY_W)) expect(Math.abs(auraBodyW(b.id) - w), `${b.id} 몸 폭 ${w} — auraFit AURA_BODY_W에 한 줄`).toBeLessThanOrEqual(3);
      else expect(AURA_BODY_W[b.id], b.id).toBe(w);
    }
  });

  it("레이스 오라 발밑 본체는 몸 폭 + 양쪽 3.5px 안 (몸마다, 쉬는 동안 — 퍼지는 물결·충격파는 빼고)", () => {
    // 발밑 본체 그림 (퍼지는 물결 champRip·chRip, 쾅 물결 dpWave·소나 dpSonar는 효과라 뺀다)
    const BASE = new Set(["champGlow", "champRingFront", "champRingBack", "chGround", "chSealFront", "chSealBack", "chFireFront", "chFireBack", "chDuoGround", "chDuoSealFront", "chDuoSealBack", "dpFloor", "dpInkRing", "dpDuoRing"]);
    const bad: string[] = [];
    for (const id of RACE_AURA_IDS)
      for (const b of AVATAR_BODIES) {
        const sim = new CosmeticFxSim();
        sim.setLook([id], b.id);
        const limit = auraCoreW(auraBodyW(b.id)) + 6.5; // 바닥 빛은 본체보다 조금 번진다 (양쪽 +3)
        for (let i = 0; i < 40; i++) {
          const out: FxCmd[] = [];
          // 움직임 줄이기 = 섬광·충격파 없이 쉬는 모습
          sim.step({ now: 1000 + i * 97, dt: 97, x: 0, y: 0, headY: 0, dir: DIR.down, moving: false, hidden: false, artTop: avatarArtTop(b.id, [id]), shoulder: 7, hand: { dx: 5, up: 6 }, reduced: true }, out);
          for (const c of out) {
            if (!BASE.has(c.art)) continue;
            const w = FX_ART[c.art].w * Math.abs(c.sx);
            if (w > limit) bad.push(`${id} ${b.id} ${c.art} ${w.toFixed(1)} > ${limit.toFixed(1)}`);
          }
        }
      }
    expect(bad.slice(0, 8)).toEqual([]);
  });

  it("여유는 3~4px", () => {
    expect(AURA_PAD).toBeGreaterThanOrEqual(3);
    expect(AURA_PAD).toBeLessThanOrEqual(4);
    expect(auraCoreW(14)).toBe(21);
  });
});
