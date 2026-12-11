import type { MapConcept } from "@/lib/mapConcept";
import { Grid, type Color } from "../../sprites/pixel";

// 12/10 트랩 (승강 발판 — 운영자 「부잔교 쪽으로 가서 내리기」): 고물 갑판 끝에서 부잔교로 걸친 짧은 발판 (1배 도트).
//  - 펼침(정박 중): 위에서 본 나무 발판 + 양옆 쇠 난간 줄 + 갑판 쪽 경첩 · 부잔교 쪽 고무 발. 고물 끝(hullBox.x)에서 부잔교 쪽으로 TRAP_OUT px 나간다.
//  - 접힘(항해 중): 고물 난간 안쪽에 세워 묶은 발판 (작은 세로 판).
//  - 판: default / winter(발판·난간 위 눈) / christmas(눈 + 난간에 빨강·초록 꼬마 전구).
// 그림 좌표 = 배 그림(yachtArt) 좌표 — 뒤집힌 배(서쪽 칸)는 장면이 x를 뒤집어 놓는다 (SeaMarina placeBoat).

const WOOD = [0xe2b37a, 0xcf9c62, 0xb8854e, 0x8e6238] as const;
const STEEL = [0xf4f6f8, 0xc9d1da, 0x9aa4b0, 0x6a7280, 0x4a505c] as const;
const RUBBER = 0x2c3038;
const SNOW = 0xf6fbff;
const SNOW_SH = 0xd6e4f2;
const BULB = [0xff5a4a, 0x5ad86a, 0xffd85a] as const;

/** 펼친 발판 크기 · 고물 끝에서 부잔교 쪽으로 나가는 길이 (칸 고물 틈 MARINA_STERN_GAP 6 + 부잔교에 2px 걸침) */
export const TRAP_W = 13;
export const TRAP_H = 9;
export const TRAP_OUT = 8;
/** 접은 발판 크기 */
export const TRAP_FOLD_W = 5;
export const TRAP_FOLD_H = 11;

export type YachtTrapArt = {
  g: Grid;
  /** 배 그림 좌표에서 이 그림 왼쪽 위 (뒤집기 전) */
  x: number;
  y: number;
};

/** 펼친 트랩 (정박 중). hullX = 선체 상자 왼쪽 끝(고물), boardY = 오르는 곳 y */
export function yachtTrapOpen(hullX: number, boardY: number, concept: MapConcept = "default"): YachtTrapArt {
  const g = new Grid(TRAP_W, TRAP_H);
  const snowy = concept !== "default";
  // 발판 나무 (가로로 놓인 판 — 세로 줄눈 2px마다)
  for (let y = 1; y <= 7; y++)
    for (let x = 1; x <= 11; x++) {
      const edge = y === 1 || y === 7;
      g.set(x, y, edge ? WOOD[2] : x % 2 === 0 ? WOOD[1] : WOOD[0]);
    }
  for (let x = 2; x <= 10; x += 2) g.set(x, 4, WOOD[2]);
  g.hline(1, 11, 7, WOOD[3]);
  // 양옆 쇠 난간 줄 (위는 밝게, 아래는 어둡게) · 기둥 셋
  g.hline(1, 11, 0, STEEL[1]);
  g.hline(1, 11, 8, STEEL[3]);
  for (const x of [1, 6, 11]) {
    g.set(x, 0, STEEL[0]);
    g.set(x, 8, STEEL[2]);
  }
  // 부잔교 쪽 고무 발 (왼쪽 끝) · 갑판 쪽 경첩 (오른쪽 끝)
  g.vline(0, 1, 7, RUBBER);
  g.set(0, 4, STEEL[3]);
  g.vline(12, 2, 6, STEEL[2]);
  g.set(12, 3, STEEL[4]);
  g.set(12, 5, STEEL[4]);
  if (snowy) {
    // 발판 가운데 밟히지 않은 양옆에만 눈 (가운데 길은 나무가 보이게)
    for (let x = 1; x <= 11; x++) {
      if ((x * 7) % 5 !== 1) g.set(x, 1, SNOW);
      if ((x * 3) % 4 !== 0) g.set(x, 6, x % 3 === 0 ? SNOW_SH : SNOW);
    }
    g.hline(2, 10, 0, SNOW);
  }
  if (concept === "christmas") {
    // 위 난간 줄에 꼬마 전구 (빨강·초록·금 번갈아)
    let i = 0;
    for (let x = 2; x <= 10; x += 3) g.set(x, 0, BULB[i++ % 3]);
    for (let x = 3; x <= 11; x += 4) g.set(x, 8, BULB[(i++ + 1) % 3]);
  }
  return { g, x: hullX - TRAP_OUT, y: boardY - 4 };
}

/** 접은 트랩 (항해 중 — 고물 난간 안쪽에 세워 묶음) */
export function yachtTrapFolded(hullX: number, boardY: number, concept: MapConcept = "default"): YachtTrapArt {
  const g = new Grid(TRAP_FOLD_W, TRAP_FOLD_H);
  const snowy = concept !== "default";
  // 세운 판 (아래 끝이 경첩 — 갑판에 붙어 있다)
  for (let y = 0; y <= 8; y++)
    for (let x = 1; x <= 3; x++) g.set(x, y, y % 2 === 0 ? WOOD[1] : WOOD[0]);
  g.vline(1, 0, 8, WOOD[2]);
  g.vline(3, 0, 8, WOOD[3]);
  // 양옆 난간 줄 · 묶은 끈
  g.vline(0, 1, 8, STEEL[2]);
  g.vline(4, 1, 8, STEEL[3]);
  g.hline(0, 4, 4, 0xf0e4c4 as Color);
  // 경첩 받침
  g.hline(0, 4, 9, STEEL[3]);
  g.hline(1, 3, 10, STEEL[4]);
  if (snowy) {
    g.hline(1, 3, 0, SNOW);
    g.set(0, 1, SNOW_SH);
  }
  if (concept === "christmas") {
    g.set(0, 3, BULB[0]);
    g.set(4, 6, BULB[1]);
  }
  return { g, x: hullX + 1, y: boardY - 8 };
}
