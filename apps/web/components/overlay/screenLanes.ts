"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toUi, uiScale } from "@/lib/uiScale";

/**
 * 12/11 화면 메시지 자리 (운영자 「메시지는 모두 화면 가로 가운데」).
 *
 * 1) 위 가운데 칸: 위쪽 줄(채널·물때·포인트 띠·좁은 PC 알림 — GameShell .topCenter, 폰 위 가장자리 바·왼쪽 위 칩 묶음·[지도])의
 *    맨 아래 + 8px을 :root --top-clear(HUD px)로 알린다. 위 가운데 카드(낚음·곤충 채집 결과·관람차 안내·요트 초대·외치기)는
 *    그보다 위로 올라가지 않아 그 아래로 이어 쌓인다. 화면 가운데 띠(가운데 ±280px)에 걸친 것만 센다 (좁은 PC 왼쪽 위 칸·오른쪽 작은 지도는 빼고).
 *    재는 대상은 data-top-clear를 붙인 칸.
 * 2) 아래 가운데 안내(걸어가기 안내·상태 띠·좌대 연장·새 버전 띠 — data-lane-item)가 떠 있는 동안 몇 개인지 (RetainHud가
 *    좁은 PC에서 펼친 이야기·첫 걸음 목록과 겹치면 요트 버튼 때처럼 목록을 접는다)
 */

/** 위 가운데 카드가 차지하는 띠의 반 폭 (가장 넓은 외치기 560px의 반) */
const CENTER_HALF = 280;

/** GameShell: 위 가운데 칸 맨 아래를 --top-clear로 알린다 (칸이 생기고 없어지는 건 1초마다, 크기는 바로) */
export function useTopClear(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    let last = "";
    const fit = () => {
      const half = CENTER_HALF * uiScale();
      const mid = window.innerWidth / 2;
      let bottom = 0;
      for (const el of document.querySelectorAll("[data-top-clear]")) {
        const r = el.getBoundingClientRect();
        if (!r.height || r.right < mid - half || r.left > mid + half) continue;
        bottom = Math.max(bottom, r.bottom);
      }
      const v = bottom > 0 ? `${Math.ceil(toUi(bottom)) + 8}px` : "";
      if (v === last) return;
      last = v;
      if (v) root.style.setProperty("--top-clear", v);
      else root.style.removeProperty("--top-clear");
    };
    fit();
    const ro = new ResizeObserver(fit);
    const watched = new Set<Element>();
    const rescan = () => {
      for (const el of document.querySelectorAll("[data-top-clear]")) {
        if (watched.has(el)) continue;
        watched.add(el);
        ro.observe(el);
      }
      fit();
    };
    rescan();
    const t = window.setInterval(rescan, 1000);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.clearInterval(t);
      window.removeEventListener("resize", fit);
      root.style.removeProperty("--top-clear");
    };
  }, [on]);
}

let laneItems = 0;
const laneSubs = new Set<() => void>();
const laneEmit = () => laneSubs.forEach((f) => f());

/** 아래 가운데 안내가 떠 있다 (그 요소에는 data-lane-item을 붙인다) */
export function useLaneItem(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    laneItems += 1;
    laneEmit();
    return () => {
      laneItems -= 1;
      laneEmit();
    };
  }, [on]);
}

const laneSub = (f: () => void) => {
  laneSubs.add(f);
  return () => {
    laneSubs.delete(f);
  };
};

/** 아래 가운데 안내가 하나라도 떠 있는지 */
export function useLaneItemsUp(): boolean {
  return useSyncExternalStore(
    laneSub,
    () => laneItems > 0,
    () => false,
  );
}

/** 펼친 목록(이야기·첫 걸음, 오른쪽 아래)이 아래 가운데 안내와 겹치는지 (화면 px) */
export function panelHitsLane(panel: Element | null): boolean {
  const p = panel?.getBoundingClientRect();
  if (!p || !p.width) return false;
  for (const el of document.querySelectorAll("[data-lane-item]")) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top) return true;
  }
  return false;
}

/**
 * 펼친 목록이 화면 가운데 띠에 걸치면 그 윗변을 --retain-clear(화면 아래에서 HUD px)로 알린다 —
 * 화면 가운데에 뜨는 친구 띠(FriendNotice)가 그 위 빈 곳 가운데로 (닫히면 지운다)
 */
export function useRetainClear(id: string, open: boolean): void {
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const el = document.getElementById(id);
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const hits = r.width > 0 && r.left < window.innerWidth / 2 + CENTER_HALF * uiScale();
      if (hits) root.style.setProperty("--retain-clear", `${Math.ceil(toUi(window.innerHeight - r.top)) + 8}px`);
      else root.style.removeProperty("--retain-clear");
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      root.style.removeProperty("--retain-clear");
    };
  }, [id, open]);
}
