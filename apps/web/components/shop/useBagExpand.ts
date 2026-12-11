"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { BagShopStatus } from "@/lib/forage/bagShop";
import { meStore } from "@/lib/hooks/useMe";
import type { Me } from "@/lib/types";
import { forageStore } from "../forage/forageStore";

// 12/10 가방 확장 사기 (상점 [생활·편의] 탭 BagExpandPanel · 상인 판매 창 [가방 넓히기] BagWidenDialog가 같이 쓴다).
// 서버 GET·POST /api/shop/bag (lib/forage/bagShop) — 화면이 본 지금 단계를 보내 두 번 눌러도 한 번만

export function useBagExpand(me: Me | null, onNotice: (text: string | null) => void) {
  const [st, setSt] = useState<BagShopStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .bagShop()
      .then((s) => alive && setSt(s))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, []);

  const next = st?.next ?? null;
  const short = !!next && me !== null && me.points < next.price;

  /** 사기 (끝나면 true). 실패하면 알림 + 지금 단계·포인트를 다시 읽는다 (다른 창에서 이미 샀을 때) */
  async function buy(): Promise<boolean> {
    if (!st || !next) return false;
    setBusy(true);
    onNotice(null);
    try {
      const r = await api.buyBag(st.level);
      meStore.set(r.me);
      setSt(r.status);
      onNotice(`가방을 ${r.status.max}칸으로 넓혔어요.`);
      void forageStore.refresh();
      return true;
    } catch (e) {
      onNotice(errorMessage(e));
      api.bagShop().then(setSt, () => undefined);
      void meStore.refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { st, error, busy, next, short, buy };
}
