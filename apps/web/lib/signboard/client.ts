"use client";

import { bridge } from "@/game/bridge";
import { request } from "../api";
import { meStore } from "../hooks/useMe";
import type { SignBoard, SignBoardMe, SignMap } from "./rules";

// 12/17 브라우저 쪽 맵 전광판: 게임이 묻는 판(bridge signboard:want → /api/signboard, CDN 15초 — 전 채널 공통) · 창(/api/signboard/me) · 예약 · 취소.
// 받은 판·창에서 바뀐 판은 bridge signboard:board로 게임(SignboardView)에 넘긴다 → 예약·취소하면 내 화면 전광판은 바로, 다른 사람은 1분 안에 바뀐다.

export const signApi = {
  board: (map: SignMap) => request<SignBoard>(`/api/signboard?map=${map}`, { cache: "no-store" }),
  me: (map: SignMap) => request<SignBoardMe>(`/api/signboard/me?map=${map}`, { cache: "no-store" }),
  book: (map: SignMap, start: number, text: string) =>
    request<{ points: number; price: number; board: SignBoardMe }>("/api/signboard/book", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ map, start, text }),
    }),
  cancel: (map: SignMap, start: number) =>
    request<{ points: number; refund: number; board: SignBoardMe }>("/api/signboard/cancel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ map, start }),
    }),
};

/** 창에서 받은 판을 게임 전광판에도 (이름·문구만) */
export function pushBoard(b: Pick<SignBoard, "map" | "slots">): void {
  bridge.emit("signboard:board", {
    map: b.map,
    slots: b.slots.map((s) => ({ start: s.start, text: s.text, name: s.name })),
  });
}

/** 포인트를 응답 값으로 맞춘다 */
export function setPoints(points: number): void {
  const cur = meStore.getSnapshot().me;
  if (cur) meStore.set({ ...cur, points });
}

const inflight = new Set<SignMap>();
/** 게임이 판을 달라고 할 때 (같은 맵을 겹쳐 묻지 않는다 · 탭이 숨어 있으면 쉰다) */
export async function feedBoard(map: SignMap): Promise<void> {
  if (inflight.has(map) || (typeof document !== "undefined" && document.hidden)) return;
  inflight.add(map);
  try {
    pushBoard(await signApi.board(map));
  } catch {
    // 못 받으면 받아 둔 판 그대로 (다음 1분에 다시)
  } finally {
    inflight.delete(map);
  }
}
