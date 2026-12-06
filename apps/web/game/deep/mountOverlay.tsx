import { createRoot } from "react-dom/client";
import type { DeepZoneId } from "@/lib/deep/rules";
import DeepOverlay from "./DeepOverlay";
import DiveOverlay from "./dive/DiveOverlay";

/** 달물결 심해 오버레이를 document.body에 띄운다 (돌려준 함수로 내린다 — 회장님 독대 mountChairOverlay와 같다) */
export function mountDeepOverlay(zone?: DeepZoneId): () => void {
  const el = document.createElement("div");
  el.dataset.deep = "overlay";
  document.body.appendChild(el);
  const root = createRoot(el);
  // 12/5 심해 잠수는 깊이·산소·가방 HUD가 따로 (game/deep/dive/DiveOverlay)
  root.render(zone === "dive" ? <DiveOverlay /> : <DeepOverlay />);
  return () =>
    setTimeout(() => {
      root.unmount();
      el.remove();
    }, 0);
}
