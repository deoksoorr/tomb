"use client";

import { useEffect } from "react";
import { fnOf } from "@/lib/cooking/rules";
import { cookStore, useCook } from "./cookStore";

/**
 * 12/3 전설 요리 「상점 구매가 −10%」가 걸려 있으면 그 할인율 (없으면 0). 상점·가구점 값 표시가 서버와 같게 pickDiscount에 넣는다
 * (서버 app/api/shop/buy·housing — 칭호·포인트왕·독대 할인과 겹치면 큰 쪽 하나). 요리 상태를 아직 안 받았으면 한 번 받는다
 */
export function useFoodBuyDown(): number {
  const { state } = useCook();
  useEffect(() => {
    if (!cookStore.getSnapshot().state) void cookStore.refresh();
  }, []);
  // 받은 상태의 버프는 서버가 받을 때 끝나지 않은 것만 (끝난 뒤 조금 남아 보여도 서버가 값을 다시 정한다)
  return state ? (fnOf(state.buffs, 0).buyDown ?? 0) : 0;
}
