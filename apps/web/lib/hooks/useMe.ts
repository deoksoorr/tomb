"use client";

import { useSyncExternalStore } from "react";
import { bridge } from "@/game/bridge";
import { WALLET_MAX } from "@/lib/economy";
import { api, errorMessage } from "@/lib/api";
import type { Me, PresenceTickInfo } from "@/lib/types";
import { withWornItemDyes } from "@/lib/dye/itemWorn";
import { mePerkTitle } from "@/lib/titles";
import { mergeStorySeen, readPendingSeen } from "@/lib/storySeenMerge";

// 내 계정(포인트·가방·착용·내 묘비) 클라이언트 사본. 서버 응답의 me로 통째로 바꾸는 것이 기본이고,
// 반응 응답처럼 earned만 오는 경우에는 숫자만 더해 둔다(다음 /api/me 때 서버 값으로 맞춰진다).

export type MeState = { me: Me | null; error: string | null };

const INITIAL: MeState = { me: null, error: null };

class MeStore {
  private state = INITIAL;
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = () => this.state;

  set(raw: Me): void {
    // 11/22 /api/me는 입은 아이템 색(dye.items)을 싣지 않는다 → 색 보관함(itemDyes)에서 채운다 (다른 응답은 실어 오면 그대로)
    // 12/3 이야기 본 장면은 늘기만 한다 — 늦게 온 옛 응답이 지우지 않게 합친다 (장면이 두 번 뜨던 것, lib/storySeenMerge)
    const me = mergeStorySeen(this.state.me, withWornItemDyes(raw), raw.accountId ? readPendingSeen(raw.accountId) : undefined);
    this.update({ me, error: null });
    // 31번 운영자 표시를 게임에도 알린다 (바뀔 때만)
    if (bridge.last("me:staff")?.on !== !!me.staff) bridge.emit("me:staff", { on: !!me.staff });
    // 11/24 회장님 독대 1위 혜택 갈래도 (2관왕 걷기 +2% — game/entities/Player)
    if ((bridge.last("me:chair")?.perk ?? null) !== (me.chair ?? null)) bridge.emit("me:chair", { perk: me.chair ?? null });
    // 12/9 능력 칭호 (마을 이동 속도 — game/entities/Player. 머리 위 칭호와 따로)
    const perkTitle = mePerkTitle(me);
    if (bridge.last("me:perkTitle")?.id !== perkTitle) bridge.emit("me:perkTitle", { id: perkTitle });
  }

  /** 새로 시작·로그아웃: 이전 계정 정보를 버린다 */
  reset(): void {
    this.update(INITIAL);
    if (bridge.last("me:staff")?.on) bridge.emit("me:staff", { on: false });
    if (bridge.last("me:chair")?.perk) bridge.emit("me:chair", { perk: null });
    if (bridge.last("me:perkTitle")?.id) bridge.emit("me:perkTitle", { id: null });
  }

  async refresh(): Promise<Me | null> {
    try {
      this.set(await api.me());
      return this.state.me;
    } catch (e) {
      this.update({ ...this.state, error: errorMessage(e) });
      return null;
    }
  }

  addEarned(earned: number | undefined): void {
    const me = this.state.me;
    if (!me || !earned || earned <= 0) return;
    this.set({ ...me, points: Math.min(WALLET_MAX, me.points + earned), todayEarned: me.todayEarned + earned });
  }

  /** 머무르기 응답의 바뀐 값(잔액·모은 포인트·오늘 쌓은 포인트·오늘 머문 시간)만 바꾼다 */
  applyPresence(tick: PresenceTickInfo): void {
    const me = this.state.me;
    if (!me) return;
    this.set({
      ...me,
      points: tick.points,
      lifetimePoints: tick.lifetimePoints,
      todayEarned: tick.todayEarned,
      attendance: { ...me.attendance, stayMinutes: tick.stayMinutes },
    });
  }

  /** 내 계정이 세운 묘비 목록에 더한다 (세운 직후) */
  addGrave(graveId: string): void {
    const me = this.state.me;
    if (me && !me.graves.includes(graveId)) this.set({ ...me, graves: [...me.graves, graveId] });
  }

  private update(next: MeState): void {
    this.state = next;
    this.listeners.forEach((fn) => fn());
  }
}

export const meStore = new MeStore();

export function useMe(): MeState {
  return useSyncExternalStore(meStore.subscribe, meStore.getSnapshot, () => INITIAL);
}
