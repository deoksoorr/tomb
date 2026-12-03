"use client";

import { useEffect, useState } from "react";
import type { CookShareOffer } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import { foodName } from "@/lib/cooking/catalog";
import { cookApi } from "@/lib/cooking/client";
import { josa } from "@/lib/cooking/view";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { showToast } from "@/lib/hooks/useToasts";
import ui from "../ui/ui.module.css";
import { cx } from "../ui/cx";
import { cookStore } from "./cookStore";
import FoodIcon from "./FoodIcon";
import styles from "./CookShareChip.module.css";

// 12/4 모닥불 나눠먹기 (protocol cookShare.ts): 같은 모닥불 옆 이웃이 먹으면 아래 가운데 알림 자리에 작은 칩 하나
// 「○○님이 ○○를 나눠 줬어요 [먹기]」. 한 번에 하나 (새 나눔이 오면 바꾼다), 시간이 지나거나 받으면 사라진다.
// 월드 HUD 안(GameShell bottomCenter)이라 집·사냥터·미니게임·버스 안에서는 HUD와 같이 숨는다. 불멍 중 HUD가 흐려져도 이 칩은 또렷하게 (data-undim).
// 내가 나눈 쪽은 「모닥불 옆 이웃 n명에게 나눠 줬어요」 알림만 (실시간 서버가 알린 사람이 있을 때만).

/** 끝나기 전 이만큼 남으면 미리 닫는다 (누르는 사이 끝나 「시간이 지났어요」가 뜨지 않게) */
const CLOSE_EARLY_MS = 1_500;

export default function CookShareChip() {
  /** ms = 받았을 때 남은 시간 (아래 줄 길이) */
  const [offer, setOffer] = useState<(CookShareOffer & { ms: number }) | null>(null);
  const [busy, setBusy] = useState(false);

  useBridgeEvent("cook:shareOffer", (o) => {
    const ms = o.until - Date.now();
    if (ms <= CLOSE_EARLY_MS) return;
    setOffer({ ...o, ms });
    setBusy(false);
  });
  useBridgeEvent("cook:shared", ({ n }) => showToast(`모닥불 옆 이웃 ${n}명에게 나눠 줬어요`));

  useEffect(() => {
    if (!offer) return;
    const t = setTimeout(() => setOffer((o) => (o?.id === offer.id ? null : o)), Math.max(0, offer.ms - CLOSE_EARLY_MS));
    return () => clearTimeout(t);
  }, [offer]);

  if (!offer) return null;
  const name = foodName(offer.food);
  const take = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await cookApi.takeShare(offer.id);
      cookStore.set(r.state);
      showToast(`${r.from}님이 나눠 준 ${foodName(r.food)}${josa(foodName(r.food), "을", "를")} 먹었어요`);
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setOffer((o) => (o?.id === offer.id ? null : o));
      setBusy(false);
    }
  };

  return (
    <div key={offer.id} className={styles.chip} role="status" aria-live="polite" data-undim="">
      <FoodIcon foodId={offer.food} size={24} />
      <span className={styles.text}>
        <b className={styles.who}>{offer.name}</b>님이 {name}
        {josa(name, "을", "를")} 나눠 줬어요
      </span>
      <button type="button" className={cx(ui.button, ui.primary, styles.eat)} onClick={take} disabled={busy}>
        먹기
      </button>
      <button type="button" className={styles.close} onClick={() => setOffer(null)} aria-label="닫기">
        ×
      </button>
      <span className={styles.timer} style={{ animationDuration: `${offer.ms}ms` }} aria-hidden="true" />
    </div>
  );
}
