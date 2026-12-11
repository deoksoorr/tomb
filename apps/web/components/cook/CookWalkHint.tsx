"use client";

import { bridge } from "@/game/bridge";
import { cookWalkHint } from "@/game/world/cookGo";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { cx } from "../ui/cx";
import hc from "../overlay/HudChips.module.css";
import { TopLeftItem } from "../overlay/TopLeftCluster";

// 12/11 요리 바로 가기: 가까운 모닥불·바베큐 그릴로 걷는 동안 위쪽 칩 하나 「바베큐 그릴로 가는 중 · 움직이면 멈춰요」
// (폰은 칩 줄 TopLeftCluster 안, 데스크톱은 왼쪽 위 칸 흐름 — 맵 위에 따로 뜨는 버튼 없이). 누르면 멈춘다 (방향키·조이스틱과 같다)

export default function CookWalkHint() {
  const walk = useBridgeValue("cook:walk");
  if (walk?.status !== "started") return null;
  const text = cookWalkHint(walk.label);
  return (
    <TopLeftItem kind="cookgo" overlay>
      <button type="button" className={cx(hc.chip, hc.chipCook, hc.chipCookGo)} onClick={() => bridge.emit("cook:walkStop")} aria-live="polite" aria-label={`${text} (누르면 멈춰요)`}>
        <span aria-hidden="true">🍳</span>
        <span className={hc.clip}>{text}</span>
      </button>
    </TopLeftItem>
  );
}
