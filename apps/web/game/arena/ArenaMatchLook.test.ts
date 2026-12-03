import { AVATAR_BODIES } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { AV_H, AV_W, avatarColorSpec, buildAvatarSheetGrid, specDye } from "../sprites/avatar";
import { ARENA_VEST, arenaUniformSpec } from "./ArenaMatchLook";

// 12/3 눈싸움 배틀존 경기복: 꾸미기를 다 빼고 몸·포인트만 팀 색으로 (기존 염색 길 — 새 덧그림 없음).
// 「입히는 것은 모든 몸 × 4방향 × 모든 프레임 잘림 검사를 통과해야」 → 경기복 시트의 윤곽(불투명 칸)이 원래 몸과 한 칸도 다르지 않은지,
// 그리고 4방향 모든 줄에서 팀 색이 실제로 보이는지 본다.

const BASE = "#9fc5a8";
const alpha = (v: number) => v & 255;

describe("경기복 색 표기", () => {
  it("기본색만 남기고 몸·포인트를 팀 색으로 (머리 염색·아이템 염색·특수 색은 뺀다)", () => {
    const worn = avatarColorSpec(BASE, { head: "#e8b84a~g", body: "#111111~s", items: { hat_tophat: "#123456" } });
    const red = arenaUniformSpec(worn, 0);
    expect(specDye(red)).toEqual({ body: ARENA_VEST[0].body, accent: ARENA_VEST[0].accent });
    expect(red.split("|")[0]).toBe(BASE);
    expect(specDye(arenaUniformSpec(worn, 1)).body).toBe(ARENA_VEST[1].body);
  });
  it("이상한 표기여도 깨지지 않는다", () => {
    expect(arenaUniformSpec("", 0).startsWith("#")).toBe(true);
  });
});

describe("경기복은 모든 몸 × 4방향 × 모든 프레임에서 윤곽이 그대로 (잘림 없음)", () => {
  for (const b of AVATAR_BODIES) {
    it(b.id, () => {
      const plain = buildAvatarSheetGrid(BASE, [], b.id);
      for (const tm of [0, 1] as const) {
        const vest = buildAvatarSheetGrid(arenaUniformSpec(BASE, tm), [], b.id);
        expect(vest.w).toBe(plain.w);
        expect(vest.h).toBe(plain.h);
        let shapeDiff = 0;
        for (let i = 0; i < plain.px.length; i++) if ((alpha(plain.px[i]) > 0) !== (alpha(vest.px[i]) > 0)) shapeDiff++;
        expect(shapeDiff, `${b.id} 팀 ${tm} 윤곽`).toBe(0);
        // 4방향 줄마다 팀 색이 보인다 (몸 염색이 먹는다)
        for (let row = 0; row < 4; row++) {
          let changed = 0;
          for (let y = row * AV_H; y < (row + 1) * AV_H; y++) for (let x = 0; x < AV_W; x++) if (plain.get(x, y) !== vest.get(x, y)) changed++;
          expect(changed, `${b.id} 팀 ${tm} ${row}번 줄`).toBeGreaterThan(0);
        }
      }
    });
  }
});
