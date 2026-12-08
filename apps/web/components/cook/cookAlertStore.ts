"use client";

import { useSyncExternalStore } from "react";
import { bundle, alertRecipes, dailyFilter, newlyChanged, parseDailySeen, statusMap, type CookAlert, type CookAlertItem, type RecipeStatus } from "@/lib/cooking/alert";
import type { Ingredient } from "@/lib/cooking/catalog";
import { deviceSettings } from "@/lib/deviceSettings";
import { gameDay } from "@/lib/gameDay";
import { meStore } from "@/lib/hooks/useMe";
import { readItem, writeItem } from "@/lib/storage";
import { forageStore } from "../forage/forageStore";
import { ownedOf } from "./cookPanelModel";
import { cookStore } from "./cookStore";

// 12/7 요리 재료 알림 (lib/cooking/alert): 채집 가방·레시피 도감 사본을 보고, 가방이 바뀔 때만 아는 레시피 상태를 다시 계산한다.
// 막 다 모였거나 1개만 모자라게 된 레시피를 잠깐(BUNDLE_MS) 모아 한 장으로 → PC 왼쪽 위 카드(CookAlertCard) · 폰 [소식] 칩(MegaphoneFeed NewsChip).
// 같은 요리·같은 종류는 게임 하루 한 번 (기기·계정마다 기억). 설정 「요리 재료 알림」이 꺼져 있으면 상태만 따라가고 띄우지 않는다.

/** 한꺼번에 들어온 변화를 한 장으로 묶는 시간 */
const BUNDLE_MS = 700;
/** 떠 있는 시간 (보이기 시작한 뒤 — 누르거나 펼치면 닫을 때까지) */
export const COOK_ALERT_MS = 5_000;
/** 보일 자리가 없을 때(가방·상점 창이 덮었거나 사냥 중) 기다리는 시간 — 그 안에 화면에 나오면 그때부터 5초, 넘으면 버린다 */
const UNSEEN_MAX_MS = 60_000;

const seenKey = (acct: string) => `tomb.ui.cookAlert:${acct}`;

type Status = { status: RecipeStatus; miss?: Ingredient };

class CookAlertStore {
  private cur: CookAlert | null = null;
  private held = false;
  private listeners = new Set<() => void>();
  private prev = new Map<string, Status>();
  private lastBag: unknown = null;
  private lastFirst: unknown = null;
  private pending: CookAlertItem[] = [];
  private bundleTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  /** 화면에 나온 알림 id (5초는 그때부터) */
  private seenId = 0;
  private nextId = 0;
  private users = 0;
  private off: (() => void) | null = null;
  private askedCook = false;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = () => this.cur;

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  /** 게임 화면이 뜬 동안만 가방을 지켜본다 (여러 곳에서 불러도 한 번) */
  start(): () => void {
    if (this.users++ === 0) {
      const a = forageStore.subscribe(() => this.check());
      const b = cookStore.subscribe(() => this.check());
      this.off = () => {
        a();
        b();
      };
      this.check();
    }
    return () => {
      if (--this.users > 0) return;
      this.off?.();
      this.off = null;
      this.prev.clear();
      this.lastBag = null;
      this.lastFirst = null;
      this.pending = [];
      if (this.bundleTimer) clearTimeout(this.bundleTimer);
      this.bundleTimer = null;
      this.dismiss();
    };
  }

  /** 가방·도감이 바뀌었을 때만 계산 */
  private check(): void {
    const bag = forageStore.getSnapshot().state?.bag;
    if (!bag) return;
    const cook = cookStore.getSnapshot().state;
    // 만들어 본 레시피(고급·희귀)를 알려면 요리 상태가 필요하다 — 처음 가방을 받으면 한 번만 묻는다
    if (!cook && !this.askedCook) {
      this.askedCook = true;
      void cookStore.refresh();
    }
    const first = cook?.first ?? null;
    if (bag === this.lastBag && first === this.lastFirst) return;
    this.lastBag = bag;
    this.lastFirst = first;
    const recipes = alertRecipes(first);
    const next = statusMap(recipes, ownedOf(bag));
    const items = newlyChanged(this.prev, next, recipes);
    this.prev = next;
    if (!items.length || !deviceSettings.getSnapshot().cookAlert) return;
    this.pending.push(...items);
    this.bundleTimer ??= setTimeout(() => this.flush(), BUNDLE_MS);
  }

  private flush(): void {
    this.bundleTimer = null;
    const items = this.pending;
    this.pending = [];
    const acct = meStore.getSnapshot().me?.accountId ?? "anon";
    const [fresh, seen] = dailyFilter(items, parseDailySeen(readItem(seenKey(acct))), gameDay());
    if (!fresh.length) return;
    writeItem(seenKey(acct), JSON.stringify(seen));
    // 아직 떠 있는 알림이 있으면 그 위에 더해 한 장으로
    const merged = bundle([...(this.cur ? [...this.cur.ready, ...this.cur.near] : []), ...fresh]);
    this.cur = { id: ++this.nextId, ...merged };
    this.emit();
    if (!this.held) this.armHide(UNSEEN_MAX_MS);
  }

  private armHide(ms = COOK_ALERT_MS): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null;
      if (!this.held) this.dismiss();
    }, ms);
  }

  /** 카드·칩이 그 알림을 화면에 그렸다 → 그때부터 5초 (같은 알림은 한 번만) */
  seen(id: number): void {
    if (this.cur?.id !== id || this.seenId === id) return;
    this.seenId = id;
    if (!this.held) this.armHide();
  }

  /** 펼치거나 마우스를 올린 동안은 사라지지 않게 (false면 다시 5초) */
  hold(on: boolean): void {
    if (this.held === on) return;
    this.held = on;
    if (on) {
      if (this.hideTimer) clearTimeout(this.hideTimer);
      this.hideTimer = null;
    } else if (this.cur) this.armHide();
  }

  dismiss(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = null;
    this.held = false;
    if (!this.cur) return;
    this.cur = null;
    this.emit();
  }
}

export const cookAlertStore = new CookAlertStore();

export function useCookAlert(): CookAlert | null {
  return useSyncExternalStore(cookAlertStore.subscribe, cookAlertStore.getSnapshot, () => null);
}
