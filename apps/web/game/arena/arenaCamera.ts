import { ARENA_FENCE } from "@tomb/protocol";

// 12/3 폰 눈싸움 경기 카메라 (순수 — arenaCamera.test.ts). 경기 선수가 폰이면 두 진지가 한 화면에 들어오게 조금 멀리 보고
// 카메라를 경기장에 묶는다 (CameraRig.frame). 경기가 끝나거나 나가면 원래 줌으로 돌아간다. PC는 그대로.

export type ArenaViewBox = { x: number; y: number; w: number; h: number };

/** 폰에서 한 화면에 넣을 곳: 울타리 + 옆 8px, 위는 선수 머리 위 이름·HP 막대까지 */
export const ARENA_VIEW_BOX: ArenaViewBox = {
  x: ARENA_FENCE.x0 - 8,
  y: ARENA_FENCE.y0 - 34,
  w: ARENA_FENCE.x1 - ARENA_FENCE.x0 + 16,
  h: ARENA_FENCE.y1 - ARENA_FENCE.y0 + 42,
};
/** 세로로는 화면 위(점수판)·아래(조이스틱·던지기 단추)를 비워 둔다 — 이만큼만 쓴다 */
const USE_H = 0.72;
/** 이보다 더 멀리는 안 본다 (아주 작은 화면은 카메라가 경기장 안에서 나를 따라간다) */
export const ARENA_ZOOM_FLOOR = 1;

/** 경기장이 한 화면에 들어오는 줌. 지금 줌보다 가까워지지는 않는다 (이미 멀리 보고 있으면 그대로) */
export function arenaFrameZoom(viewW: number, viewH: number, current: number, box: ArenaViewBox = ARENA_VIEW_BOX): number {
  if (!(viewW > 0 && viewH > 0) || !Number.isFinite(current)) return current;
  const fit = Math.min(viewW / box.w, (viewH * USE_H) / box.h);
  return Math.min(current, Math.max(ARENA_ZOOM_FLOOR, Math.floor(fit * 100) / 100));
}

/** 상자 아래 끝이 화면 위에서 이만큼(비율)보다 아래로 내려가지 않게 — 그 아래는 폰 단추(조이스틱·던지기) 자리 */
const BOX_BOTTOM_MAX = 0.8;

/**
 * 카메라 경계 (= 화면 하나 크기면 카메라가 그 자리에 선다). 화면이 상자보다 크면 상자를 가로 가운데에 두고,
 * 세로는 맵 밖(빈 곳)이 덜 보이게 맵 안쪽으로 붙이되 상자 아래 끝은 화면 BOX_BOTTOM_MAX 위에 둔다.
 * 화면이 상자보다 작으면 상자 그대로 (경기장 안에서 나를 따라간다)
 */
export function frameBounds(viewW: number, viewH: number, box: ArenaViewBox, mapW = Infinity, mapH = Infinity): ArenaViewBox {
  const w = Math.max(box.w, viewW);
  const h = Math.max(box.h, viewH);
  let x = box.x - (w - box.w) / 2;
  if (w <= mapW) x = Math.max(0, Math.min(mapW - w, x));
  x = Math.min(box.x, Math.max(box.x + box.w - w, x));
  let y = box.y - (h - box.h) / 2;
  if (h <= mapH) y = Math.max(0, Math.min(mapH - h, y));
  if (viewH > box.h) y = Math.max(y, box.y + box.h - viewH * BOX_BOTTOM_MAX);
  y = Math.min(box.y, Math.max(box.y + box.h - h, y));
  return { x, y, w, h };
}
