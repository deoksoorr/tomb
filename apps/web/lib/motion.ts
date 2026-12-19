import { useSyncExternalStore } from "react";
import { DEVICE_SETTINGS_KEY, OS_REDUCE_QUERY, deviceSettings, reducedMotion } from "./deviceSettings";

// 12/17 움직임 줄이기 한곳 판정 (설정 창 「움직임 줄이기」 — lib/deviceSettings motion).
//  - 게임: game/config prefersReducedMotion() → reducedMotion()
//  - 화면(React): useReducedMotion()
//  - CSS: @media (prefers-reduced-motion) 대신 html[data-reduce-motion] (installMotionAttr가 맞춰 둔다, 첫 그림은 MOTION_BOOT_SCRIPT)

export { reducedMotion };

/** html에 붙이는 속성 이름 (CSS 모듈은 :global(html[data-reduce-motion])) */
export const MOTION_ATTR = "data-reduce-motion";

/** 설정·기기 설정 어느 쪽이 바뀌어도 알린다 */
export function subscribeMotion(fn: () => void): () => void {
  const off = deviceSettings.subscribe(fn);
  const mq = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(OS_REDUCE_QUERY) : null;
  mq?.addEventListener?.("change", fn);
  return () => {
    off();
    mq?.removeEventListener?.("change", fn);
  };
}

/** 서버 렌더와 하이드레이션 중에는 false (예전 useMediaQuery와 같다) */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, reducedMotion, () => false);
}

/** html[data-reduce-motion]을 지금 판정에 맞춘다 */
export function applyMotionAttr(root: HTMLElement = document.documentElement): void {
  if (reducedMotion()) root.setAttribute(MOTION_ATTR, "");
  else root.removeAttribute(MOTION_ATTR);
}

/** 앱 전체에 한 번 (components/MotionSync) */
export function installMotionAttr(): () => void {
  applyMotionAttr();
  return subscribeMotion(() => applyMotionAttr());
}

// 첫 그림 스크립트는 서버 컴포넌트(app/layout)도 읽으므로 react를 쓰지 않는 lib/motionBoot에 둔다
export { MOTION_BOOT_SCRIPT } from "./motionBoot";
