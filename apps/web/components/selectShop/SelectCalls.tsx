"use client";

import { useEffect } from "react";
import { cartWatch } from "@/lib/carts/watch";
import { SELECT_CALLER } from "@/lib/selectShop/cart";
import { chatStore } from "../overlay/chatLines";

/**
 * 11/29 비밀 수레 「밤의 셀렉트숍」이 문을 연 동안, 정해진 때(여는 시각 · 45분 뒤)에 지나가는 손님(SELECT_CALLER)이 채팅하듯 한 줄 외친다.
 * 언제 외칠지는 서버만 안다 — 서버 상태(lib/carts/watch · GET /api/selectshop?view=1)의 calls를 띄운다 (같은 외침은 한 번만 — key).
 * 자리 꼬리표 없이 (chatStore.npc — [마을]·[캠핑장] 안 붙는다), 말에도 자리·시간 실마리를 담지 않는다
 */
export default function SelectCalls() {
  useEffect(() => {
    const seen = new Set<string>();
    return cartWatch.selectshop.subscribe((v) => {
      for (const c of v.calls) {
        if (seen.has(c.key)) continue;
        seen.add(c.key);
        chatStore.npc(SELECT_CALLER, c.text, c.key);
      }
    });
  }, []);
  return null;
}
