"use client";

import { useSyncExternalStore } from "react";
import { errorMessage } from "@/lib/api";
import { cookApi } from "@/lib/cooking/client";
import type { CookWhere } from "@/lib/cooking/catalog";
import type { CookResponse, CookState, EatResponse, FoodSellResponse } from "@/lib/cooking/types";
import { forageStore } from "../forage/forageStore";

// 12/1 내 요리 상태(요리 칸·걸린 버프·도감·만든 수)의 화면 사본. 요리 창·가방 [요리] 칸·사냥 HUD가 같이 본다.
// 서버 응답의 state로 통째로 바꾼다 (요리하면 재료가 빠지니 채집 가방도 다시 받는다).

export type CookSnapshot = { state: CookState | null; error: string | null };

class CookStore {
  private snap: CookSnapshot = { state: null, error: null };
  private listeners = new Set<() => void>();
  private inflight: Promise<CookState | null> | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = () => this.snap;

  set(state: CookState): void {
    this.snap = { state, error: null };
    this.listeners.forEach((fn) => fn());
  }

  /** 서버에서 다시 받는다 (같은 때 여러 번 불러도 한 번) */
  refresh(): Promise<CookState | null> {
    this.inflight ??= cookApi
      .state()
      .then((s) => {
        this.set(s);
        return s;
      })
      .catch((e) => {
        this.snap = { ...this.snap, error: errorMessage(e) };
        this.listeners.forEach((fn) => fn());
        return null;
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  async cook(items: string[], where: CookWhere, recipe?: string, n = 1): Promise<CookResponse> {
    const r = await cookApi.cook(items, where, recipe, n);
    this.set(r.state);
    void forageStore.refresh();
    return r;
  }

  async eat(food: string): Promise<EatResponse> {
    const r = await cookApi.eat(food);
    this.set(r.state);
    return r;
  }

  async sell(items: Record<string, number>): Promise<FoodSellResponse> {
    const r = await cookApi.sell(items);
    this.set(r.state);
    return r;
  }
}

export const cookStore = new CookStore();

export function useCook(): CookSnapshot {
  return useSyncExternalStore(cookStore.subscribe, cookStore.getSnapshot, cookStore.getSnapshot);
}
