import { DEVICE_SETTINGS_KEY, OS_REDUCE_QUERY } from "./deviceSettings";

// 12/18 움직임 줄이기 첫 그림 스크립트 (app/layout 서버 컴포넌트가 읽는다 — react 훅이 있는 lib/motion에서 떼어 냄)

/** 첫 그림부터 맞게: <head>에서 React보다 먼저 도는 짧은 스크립트 (판정은 resolveReducedMotion과 같다 — 저장값이 없으면 기본 full이라 움직인다) */
export const MOTION_BOOT_SCRIPT = `try{var m=(JSON.parse(localStorage.getItem(${JSON.stringify(DEVICE_SETTINGS_KEY)})||"{}")||{}).motion;var r=m==="reduce"||(m==="auto"&&matchMedia(${JSON.stringify(OS_REDUCE_QUERY)}).matches);if(r)document.documentElement.setAttribute("${"data-reduce-motion"}","")}catch(e){}`;
