import { describe, expect, it, vi } from "vitest";
import type { Grid } from "../sprites/pixel";
import { crabArt, gullArt } from "../sea/seaArt";
import { squirrelArt, SQUIRREL_H, SQUIRREL_W } from "./campArt";
import { edgeFmt, edgeRunsOf, installFakeCanvas, pixOfCanvas, pixOfGrid, type Pix } from "./campTestCanvas";

vi.mock("phaser", () => ({ default: {} }));
installFakeCanvas();

/**
 * 11/30 운영자 「캠핑장에 있는 얘 꼬리가 잘려 보인다」(다람쥐): 12×10 칸에 꼬리를 맨 윗줄·왼쪽 끝 열까지 칠해 윤곽 둘 자리가 없었고,
 * 둘째 프레임 꼬리 윤곽이 첫 프레임 오른쪽 끝 열로 넘어가 있었다.
 * 맵을 돌아다니는 작은 동물 그림의 모든 프레임(좌우 뒤집은 것까지)을 칠해 보고
 *  - 왼쪽·오른쪽 끝 열·맨 윗줄에 불투명 픽셀이 하나도 없다 (윤곽 바깥 1칸 이상 빈 칸)
 *  - 맨 아랫줄은 땅에 닿는 줄이라 윤곽만 (윤곽 아닌 칠이 닿으면 잘림)
 *  - 프레임 안 칠(윤곽 아님)은 상하좌우가 모두 프레임 안이다 — 옆 프레임 그림이 넘어오거나 넘어가지 않는다
 */

/** sea = 바닷가 제 색 테두리 · line = 그 그림만 쓰는 윤곽 색 (맨 아랫줄 발밑 윤곽을 윤곽으로 본다) */
type Sheet = { name: string; grid: Grid; frameW: number; sea?: boolean; line?: number };
/** 바닷가 제 색 테두리(불투명도 254 — toneOutline)는 윤곽으로 (seaSpriteEdge.test와 같은 규칙) */
const tone = (p: Pix): Pix => ({ ...p, rgba: (x, y) => { const v = p.rgba(x, y); return v[3] === 254 ? [0x30, 0x20, 0x18, 254] : v; } });
/** 그 그림 윤곽 색을 캠핑장 윤곽 색으로 */
const lineAs = (p: Pix, line: number): Pix => ({ ...p, rgba: (x, y) => { const v = p.rgba(x, y); return ((v[0] << 16) | (v[1] << 8) | v[2]) === line ? [0x2c, 0x20, 0x18, v[3]] : v; } });
const flip = (p: Pix, frameW: number): Pix => ({ w: p.w, h: p.h, rgba: (x, y) => p.rgba(Math.floor(x / frameW) * frameW + frameW - 1 - (x % frameW), y) });

const CRITTERS: Sheet[] = [
  { name: "캠핑장 다람쥐", ...(squirrelArt() as { grid: Grid; frameW: number }) },
  { name: "바닷가 갈매기", ...(gullArt() as { grid: Grid; frameW: number }), line: 0x3a3c40 },
  { name: "바닷가 게", grid: crabArt(), frameW: crabArt().w, sea: true },
];

describe("11/30 맵 작은 동물 그림이 프레임 끝에서 잘리지 않아요", () => {
  it("다람쥐 프레임 크기 = 그림 12×10 + 둘레 빈 칸, 2프레임", () => {
    const a = squirrelArt();
    expect(a.frameW).toBe(SQUIRREL_W);
    expect(a.frameH).toBe(SQUIRREL_H);
    expect(a.grid.w).toBe(SQUIRREL_W * 2);
    expect(a.grid.h).toBe(SQUIRREL_H);
  });

  for (const c of CRITTERS)
    it(`${c.name} — 모든 프레임 · 좌우 뒤집기`, () => {
      expect(c.grid.w % c.frameW, "시트 폭이 프레임 폭의 배수").toBe(0);
      const raw = pixOfGrid(c.grid);
      const toned = c.sea ? tone(raw) : raw;
      const base = c.line === undefined ? toned : lineAs(toned, c.line);
      for (const [tag, p] of [["", base], [" 뒤집기", flip(base, c.frameW)]] as const) {
        const r = edgeRunsOf(p, c.frameW);
        expect(r, `${c.name}${tag} ${edgeFmt(r)}`).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
      }
      // 프레임마다 그림이 제 칸 안에서 닫혀 있다 (칠한 칸 이웃이 프레임 밖이면 잘린 것)
      const n = c.grid.w / c.frameW;
      for (let f = 0; f < n; f++)
        for (let y = 0; y < c.grid.h; y++)
          for (let x = 0; x < c.frameW; x++) {
            const [, , , a] = base.rgba(f * c.frameW + x, y);
            if (a < 128) continue;
            const inside = x > 0 && x < c.frameW - 1 && y > 0;
            if (!inside && y !== c.grid.h - 1) expect.fail(`${c.name} 프레임 ${f} (${x},${y})가 프레임 끝에 닿음`);
          }
    });

  // 마을(·캠핑장·바닷가 주민이 데리고 다니는) 고양이·강아지: 한 장씩 따로 그린 16×12 그림 — 발은 맨 아래 줄이라 아랫줄은 보지 않는다
  it("고양이 5종 × 6장 · 강아지 4종 × 8장 (좌우 뒤집기) — 왼쪽·오른쪽 끝 열·맨 윗줄에 닿지 않는다", async () => {
    const { petCanvas, CAT_FRAMES, CAT_VARIANTS, DOG_FRAMES, DOG_VARIANTS, PET_PAD } = await import("../world/life/sprites");
    const all: [string, unknown][] = [];
    for (let v = 0; v < CAT_VARIANTS; v++) for (const f of CAT_FRAMES) all.push([`고양이${v} ${f}`, petCanvas.cat(v, f)]);
    for (let v = 0; v < DOG_VARIANTS; v++) for (const f of DOG_FRAMES) all.push([`강아지${v} ${f}`, petCanvas.dog(v, f)]);
    const fails: string[] = [];
    for (const [name, cv] of all) {
      const p = pixOfCanvas(cv);
      expect([p.w, p.h], name).toEqual([16 + 2 * PET_PAD.x, 12 + PET_PAD.top]);
      for (const [tag, q] of [["", p], [" 뒤집기", flip(p, p.w)]] as const) {
        const r = edgeRunsOf(q);
        if (r.left || r.right || r.top) fails.push(`${name}${tag} ${edgeFmt(r)}`);
      }
    }
    expect(fails).toEqual([]);
  });

  // 황금 고블린 (마을·캠핑장·바닷가를 뛰어다니는 보너스 요정): 뾰족 귀가 좌우 끝 열에, 크리스마스 고깔 끝이 맨 윗줄에 닿아 있었다
  it("황금 고블린 3장 × 기본·겨울·크리스마스 (좌우 뒤집기) — 왼쪽·오른쪽 끝 열·맨 윗줄에 닿지 않는다", async () => {
    const { goblinCanvas, GOBLIN_PAD } = await import("../world/life/sprites");
    const fails: string[] = [];
    for (const concept of ["default", "winter", "christmas"] as const)
      for (let f = 0; f < 3; f++) {
        const p = pixOfCanvas(goblinCanvas(f, concept));
        // 폭이 홀수 그대로(15 + 2 × 빈 칸) — 원점 바닥 가운데가 같은 칸
        expect([p.w, p.h], `${concept} ${f}`).toEqual([15 + 2 * GOBLIN_PAD.x, (concept === "default" ? 16 : 20) + GOBLIN_PAD.top]);
        for (const [tag, q] of [["", p], [" 뒤집기", flip(p, p.w)]] as const) {
          const r = edgeRunsOf(q);
          if (r.left || r.right || r.top) fails.push(`${concept} ${f}${tag} ${edgeFmt(r)}`);
        }
      }
    expect(fails).toEqual([]);
  });
});
