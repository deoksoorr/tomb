import type * as Phaser from "phaser";

// 12/10 요트 2차: [먼바다로] 출항 물보라가 화면을 다 덮은 순간 부르는 「맵 바꾸기 훅」 (game/sea/yacht/SeaYachtSail).
// 먼바다 맵 작업이 setOpenSeaEnter로 끼운다 — 맵을 바꿨으면 true. 훅이 없거나 false면 연안 항해로 이어진다 (지금은 늘 그렇다).
// 서버 쪽 배 상태(sl.m === "open")·배 기준 좌표·주인 운전(yDrv)은 연안 항해와 같은 틀을 그대로 쓴다 (protocol yachtSail).

export type OpenSeaEnterCtx = { id: string; b: number; own: boolean; scene: Phaser.Scene };
export type OpenSeaEnter = (ctx: OpenSeaEnterCtx) => boolean;

let hook: OpenSeaEnter | null = null;

export function setOpenSeaEnter(fn: OpenSeaEnter | null): void {
  hook = fn;
}

export function openSeaEnter(ctx: OpenSeaEnterCtx): boolean {
  try {
    return hook?.(ctx) ?? false;
  } catch {
    return false;
  }
}
