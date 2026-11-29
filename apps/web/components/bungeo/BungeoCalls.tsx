"use client";

import { useEffect } from "react";
import { BUNGEO_CALLER } from "@/lib/bungeo/cart";
import { cartWatch } from "@/lib/carts/watch";
import { chatStore } from "../overlay/chatLines";

/**
 * 11/22 골목 붕어빵 수레가 열린 밤, 정해진 때(22:00 · 00:00)에 지나가는 사람(BUNGEO_CALLER)이 채팅하듯 한 줄 외친다.
 * 11/29 언제 외칠지는 서버만 안다 — 서버 상태(lib/carts/watch · GET /api/bungeo?view=1)의 calls를 띄운다 (같은 외침은 한 번만 — key).
 * 11/23 수레 자리가 마을·바닷가로 바뀌면서 맵을 가리지 않는다 (마을·바닷가·캠핑장 어디서든 들린다 — 실시간 서버 비용 없음). 장소 꼬리표 없이 (chatStore.npc)
 */
export default function BungeoCalls() {
  useEffect(() => {
    const seen = new Set<string>();
    return cartWatch.bungeo.subscribe((v) => {
      for (const c of v.calls) {
        if (seen.has(c.key)) continue;
        seen.add(c.key);
        chatStore.npc(BUNGEO_CALLER, c.text, c.key);
      }
    });
  }, []);
  return null;
}
