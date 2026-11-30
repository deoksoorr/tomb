import { describe, expect, it } from "vitest";
import { installFakeCanvas } from "../camp/campTestCanvas";
installFakeCanvas();
import { AVATAR_BODIES, WORK_ZONES } from "@tomb/protocol";
import { handAnchor } from "./avatarCore";
import { WORK_FH, WORK_FRAME_MS, WORK_FW, WORK_FX, WORK_FY, WORK_HAND_REF, quarryOre, workToolFrame, workZoneArt } from "./workArt";

// 11/30 자동 채집 일터 그림 잘림 검사 (no-clipped-items 규칙): 도구 동작 6장 × 일터 3 × (채석장은 자리 6 광석 빛깔) — 그림이 칸 끝에 닿지 않는다.
// 몸마다(전 외형) 손 자리 차이만큼 옮겨 얹어도 일감(바위·구덩이·이랑)을 칠 만큼 가깝다 (옮기는 거리 ±6px 안)
const opaque = (g: { w: number; h: number; px: Uint32Array }) => {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if (g.px[y * g.w + x] & 255) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  return { x0, y0, x1, y1 };
};

describe("11/30 자동 채집 일터 그림", () => {
  it("도구 동작은 일터마다 6장 · 칸 끝에서 1px 넘게 떨어진다 (잘림 없음)", () => {
    for (const z of WORK_ZONES) {
      expect(WORK_FRAME_MS[z.id]).toHaveLength(6);
      for (let i = 0; i < 6; i++)
        for (const n of z.id === "quarry" ? [1, 2, 3, 4, 5, 6] : [1]) {
          const g = workToolFrame(z.id, i, z.id === "quarry" ? quarryOre(n) : undefined);
          expect([g.w, g.h]).toEqual([WORK_FW, WORK_FH]);
          const b = opaque(g);
          expect(b.x1, `${z.id} ${i}`).toBeGreaterThan(0);
          expect(b.x0).toBeGreaterThanOrEqual(1);
          expect(b.y0).toBeGreaterThanOrEqual(1);
          expect(b.x1).toBeLessThanOrEqual(WORK_FW - 2);
          expect(b.y1).toBeLessThanOrEqual(WORK_FH - 2);
        }
    }
  });

  it("모든 몸: 손 자리 차이만큼 옮겨 얹어도 ±6px 안 (도구가 일감에서 멀어지지 않는다)", () => {
    for (const b of AVATAR_BODIES) {
      const h = handAnchor(b.id, "right");
      expect(Math.abs(h.dx - WORK_HAND_REF.dx), b.id).toBeLessThanOrEqual(6);
      expect(Math.abs(h.up - WORK_HAND_REF.up), b.id).toBeLessThanOrEqual(6);
    }
    expect(WORK_FX).toBeGreaterThan(10);
    expect(WORK_FY).toBeLessThan(WORK_FH);
  });

  it("일터 그림 조각은 다 그려진다 (빈 그림 없음 · 자리마다 빈자리 도구)", () => {
    for (const z of WORK_ZONES) {
      const a = workZoneArt(z.id);
      expect(a.free).toHaveLength(6);
      for (const p of [...a.pieces, ...a.free]) expect(opaque(p.g).x1, p.key).toBeGreaterThan(0);
      expect(a.lights.length).toBeGreaterThan(1);
    }
  });
});
