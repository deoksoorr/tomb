import { describe, expect, it } from "vitest";
import { YACHT_DESIGN_IDS } from "@/lib/yacht/catalog";
import { yachtArt } from "./yachtArt";
import { sternWaterline, WAKE_RISE, yachtWake } from "./yachtDress";
import { YACHT_WAKE_IDS } from "./yachtShopArt";

// 12/10 운영자: 물살 가운데 선은 흘수선 높이에서 수평, 위 갈래는 흘수선 위 몇 px(WAKE_RISE)까지만 — 선체·데크·구조물 위로 한 점도 안 올라온다.
// 디자인 5 × 단계 3 × 판 3 × 물살 4 × 장면 2. 게임(SeaMarina wakeOf)과 상점 미리보기(YachtStage)가 같은 yachtWake를 쓴다.

describe("엔진 물살 자리", () => {
  it("가운데 선은 흘수선에서 수평 · 위로는 몇 px만 · 배 그림 칸과 한 픽셀도 안 겹침 · 고물 바로 뒤에서 시작 · 처음은 좁게(V 꼭짓점)", () => {
    let checked = 0;
    const bad: string[] = [];
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const)
        for (const concept of ["default", "winter", "christmas"] as const) {
          const a = yachtArt(t, { design: d, concept, sails: "furled" });
          const { sx, wy } = sternWaterline(a);
          for (const id of YACHT_WAKE_IDS)
            for (let f = 0; f < 2; f++) {
              checked++;
              const w = yachtWake(a, id, f);
              let right = -1;
              let nearLo = Infinity;
              let nearHi = -Infinity;
              let sumY = 0;
              let sumA = 0;
              for (let y = 0; y < w.g.h; y++)
                for (let x = 0; x < w.g.w; x++) {
                  if ((w.g.px[y * w.g.w + x] & 255) === 0) continue;
                  const ax = w.x + x;
                  const ay = w.y + y;
                  if (ay < wy - WAKE_RISE) bad.push(`${id} ${d}${t} ${concept} 흘수선 위 ${wy - ay}px ${ax},${ay}`);
                  sumY += ay * (w.g.px[y * w.g.w + x] & 255);
                  sumA += w.g.px[y * w.g.w + x] & 255;
                  if (ax >= 0 && ay >= 0 && ax < a.w && ay < a.h && ((a.hull.px[ay * a.w + ax] & 255) || (a.front.px[ay * a.w + ax] & 255) || (a.rig.px[ay * a.w + ax] & 255)))
                    bad.push(`${id} ${d}${t} ${concept} 배 위 ${ax},${ay}`);
                  right = Math.max(right, ax);
                  if (ax >= sx - 3) {
                    nearLo = Math.min(nearLo, y);
                    nearHi = Math.max(nearHi, y);
                  }
                }
              if (right < sx - 3 || right >= sx) bad.push(`${id} ${d}${t} 시작 x ${right} (고물 ${sx})`);
              // 고물 바로 뒤 세 칸은 V 꼭짓점 — 거품 덩어리 없이 좁게
              const nearH = nearHi >= nearLo ? nearHi - nearLo + 1 : 0;
              if (nearH > 8) bad.push(`${id} ${d}${t} 고물 뒤 거품 높이 ${nearH}`);
              // 물살 무게 중심이 흘수선 가까이 (수평으로 이어진다 — 아래로 꺾여 내려가는 쐐기가 아니다)
              if (Math.abs(sumY / sumA - wy) > 4) bad.push(`${id} ${d}${t} 무게 중심 ${(sumY / sumA - wy).toFixed(1)}px`);
            }
        }
    expect(bad.slice(0, 10)).toEqual([]);
    expect(checked).toBe(5 * 3 * 3 * 4 * 2);
  });
});
