"use client";

import { useState } from "react";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import HuntLobby from "../rpg/HuntLobby";

// 12/5 달물결 심해 UI의 뿌리 (GameShell이 게임이 뜨면 붙인다): 바닷가 잠수 정류장 발판 위 E(deep:open) → 심해 행선지 창.
// 12/6 운영자: 행선지 창도 사냥터처럼 장비·능력치·스킬을 맞추게 — 사냥터 창(HuntLobby)을 심해 모드로 띄운다 ([출발] 자리에 행선지 카드)
// 판 안 오버레이·결과 창은 game/deep/DeepHostScene이 document.body에 따로 띄운다
export default function DeepLayer() {
  const [open, setOpen] = useState(false);
  useBridgeEvent("deep:open", () => setOpen(true));
  return open ? <HuntLobby mode="deep" onClose={() => setOpen(false)} /> : null;
}
