"use client";

import { useEffect, useSyncExternalStore } from "react";
import { bridge } from "@/game/bridge";
import { request } from "../api";
import { setPotItems } from "../hud/potItems";
import { meStore } from "../hooks/useMe";
import { blessById, type BlessId, type StatueBoard, type StatueMe } from "./rules";

// 12/7 브라우저 쪽 기부 동상: 광장 판(/api/statue — CDN, v로 새로) · 내 순위(/api/statue/me) · 기부 · 축복.
//  - 받는 때: 게임 준비(start) · 실시간 statue 알림(bridge statue:changed — v가 오르면) · 5분마다 · 창을 열 때 · 기부·축복 응답
//  - 게임(Phaser 광장 StatuePlaza)에는 bridge statue:board로 판을, 화면 Player에는 me:bless로 내게 걸린 축복(걸음 축복 이동 속도)을 알린다
//  - 내게 걸린 축복은 냄비 칸(요리 버프 줄)에 왕관 줄로 (lib/hud/potItems "king-bless")

export type StatueState = { board: StatueBoard | null; me: StatueMe | null };

const REFRESH_MS = 5 * 60_000;
let state: StatueState = { board: null, me: null };
const listeners = new Set<() => void>();
let boardV = 0;
let started = 0;

function set(next: Partial<StatueState>): void {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
  if (next.board) bridge.emit("statue:board", next.board);
  if (next.me !== undefined) applyMine(next.me);
}

/** 내게 걸린 축복 → 냄비 칸 줄 · 게임(걸음 축복) */
function applyMine(me: StatueMe | null): void {
  const b = me?.bless ?? null;
  const def = b ? blessById(b.buff) : undefined;
  const live = b && def && b.until > Date.now() ? b : null;
  setPotItems("king-bless", live && def ? [{ id: live.buff, name: `${live.by} 님의 축복`, fx: def.short, at: live.at, until: live.until, icon: "crown" }] : []);
  const prev = bridge.last("me:bless");
  if ((prev?.until ?? 0) !== (live?.until ?? 0) || (prev?.buff ?? null) !== (live?.buff ?? null))
    bridge.emit("me:bless", live ? { buff: live.buff, until: live.until, kind: def!.kind, value: def!.value } : null);
}

export const statueApi = {
  board: (v: number) => request<StatueBoard>(`/api/statue${v ? `?v=${v}` : ""}`, { cache: "no-store" }),
  me: () => request<StatueMe>("/api/statue/me", { cache: "no-store" }),
  donate: (amount: number) =>
    request<{ points: number; amount: number; me: StatueMe; v: number | null; crowned: boolean; burnTitles?: string[] }>("/api/statue/donate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount }),
    }),
  bless: (buff: BlessId) =>
    request<{ bless: NonNullable<StatueBoard["bless"]>; given: number; v: number }>("/api/statue/bless", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ buff }),
    }),
};

export const statueStore = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  getSnapshot: (): StatueState => state,

  /** 광장 판 다시 받기 (v = 알림으로 온 판 번호, 없으면 지금 아는 것) */
  async loadBoard(v = boardV): Promise<StatueBoard | null> {
    try {
      const b = await statueApi.board(v);
      boardV = Math.max(boardV, b.v);
      set({ board: b });
      return b;
    } catch {
      return null;
    }
  },
  async loadMe(): Promise<StatueMe | null> {
    try {
      const me = await statueApi.me();
      set({ me });
      return me;
    } catch {
      return null;
    }
  },
  async donate(amount: number) {
    const r = await statueApi.donate(amount);
    const cur = meStore.getSnapshot().me;
    if (cur) meStore.set({ ...cur, points: r.points });
    set({ me: r.me });
    if (r.v) void statueStore.loadBoard(r.v);
    return r;
  },
  async bless(buff: BlessId) {
    const r = await statueApi.bless(buff);
    await Promise.all([statueStore.loadBoard(r.v), statueStore.loadMe()]);
    return r;
  },

  /** 게임이 준비되면 한 번 (여러 번 불러도 하나만 돈다). 끄는 함수를 돌려준다 */
  start(): () => void {
    started++;
    let stop: (() => void) | null = null;
    if (started === 1) {
      void statueStore.loadBoard();
      void statueStore.loadMe();
      const offMsg = bridge.on("statue:changed", (m) => {
        if (m.v <= boardV) return;
        const prevKing = state.board?.top[0]?.name ?? null;
        void statueStore.loadBoard(m.v).then((b) => {
          // 축복이 내려졌거나 1위가 바뀌었으면 내 것도 (축복을 받았는지 · 축복 내리기 버튼)
          if (m.bless || (b && (b.top[0]?.name ?? null) !== prevKing) || state.me?.king) void statueStore.loadMe();
        });
      });
      const t = setInterval(() => {
        void statueStore.loadBoard();
        if (state.me?.bless || state.me?.king) void statueStore.loadMe();
        else applyMine(state.me);
      }, REFRESH_MS);
      // 축복이 끝나는 때에 냄비 칸·걸음에서 뺀다
      const tick = setInterval(() => {
        const b = state.me?.bless;
        if (b && b.until <= Date.now()) applyMine(state.me);
      }, 15_000);
      stop = () => {
        offMsg();
        clearInterval(t);
        clearInterval(tick);
      };
      stopAll = stop;
    }
    return () => {
      started = Math.max(0, started - 1);
      if (started === 0) {
        stopAll?.();
        stopAll = null;
      }
    };
  },
};
let stopAll: (() => void) | null = null;

export function useStatue(): StatueState {
  return useSyncExternalStore(statueStore.subscribe, statueStore.getSnapshot, statueStore.getSnapshot);
}

/** 게임이 준비된 동안 동상 판·내 순위를 받아 둔다 (GameShell) */
export function useStatueFeed(ready: boolean): void {
  useEffect(() => (ready ? statueStore.start() : undefined), [ready]);
}
