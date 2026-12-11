"use client";

import { useState } from "react";
import { BAG_EXPAND_PRICES, BAG_STEP, bagMaxOf } from "@/lib/forage/catalog";
import type { Me } from "@/lib/types";
import { useBagExpand } from "./useBagExpand";
import { cx } from "../ui/cx";
import PixelIcon from "../ui/PixelIcon";
import { watchMoreBelow } from "../ui/moreBelow";
import ui from "../ui/ui.module.css";
import styles from "./ShopDialog.module.css";

// 12/10 상점 [생활·편의] 탭: 「가방 확장」 한 줄 (영구, 차례대로만 — 500 → 650 → 800 → 950, lib/forage/bagShop).
// 지금 다음 단계만 보이고 다 사면 「가방이 가장 커요 (950)」. 사기 전 확인 한 단계 (요트 분양받기 확인과 같은 모양 — 문장 + [그만두기][사기]).
// 상점 창(ShopDialog)의 왼쪽(폰은 위) 자세히 보기 + 오른쪽 목록 틀을 그대로 쓴다.

const fmt = (n: number) => n.toLocaleString("ko-KR");
const LAST = bagMaxOf(BAG_EXPAND_PRICES.length);

export default function BagExpandPanel({ me, onNotice }: { me: Me | null; onNotice: (text: string | null) => void }) {
  const { st, error, busy, next, short, buy: buyNow } = useBagExpand(me, onNotice);
  const [ask, setAsk] = useState(false);
  const title = !st ? "가방 확장" : next ? `가방 확장 ${next.level}단계 (${next.from} → ${next.to})` : `가방이 가장 커요 (${st.max})`;

  async function buy() {
    await buyNow();
    setAsk(false);
  }

  return (
    <>
      <section ref={watchMoreBelow} className={cx(styles.detail, "more-fade")} aria-label="자세히 보기" aria-live="polite">
        <div className={styles.stageBox}>
          <div className={styles.bigIcon} style={{ color: "var(--bone)" }}>
            <PixelIcon name="bag" size={72} />
          </div>
        </div>
        <div className={styles.info}>
          <p className={styles.name}>{title}</p>
          <p className={styles.desc}>
            물고기·채집물 가방이 영구로 {BAG_STEP}칸 넓어져요. 차례대로 {bagMaxOf(1)}·{bagMaxOf(2)}·{LAST}칸까지 넓힐 수 있어요.
          </p>
          <p className={styles.meta}>{st ? `지금 가방 ${st.max}칸 · ${st.level}/${st.maxLevel}단계` : error ?? "불러오는 중…"}</p>
          {st && next && !ask && (
            <button type="button" className={cx(ui.button, ui.primary, styles.buy)} disabled={!me || short || busy} onClick={() => setAsk(true)} aria-label={`${title}, ${fmt(next.price)}포인트에 사기`}>
              <span>
                ♾ 영구 · {fmt(next.price)}P{short ? " · 모자라요" : " · 사기"}
              </span>
            </button>
          )}
          {st && next && ask && (
            <div role="alertdialog" aria-label="가방 확장 확인" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }} ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
              <span className={styles.meta} style={{ margin: 0 }}>
                {title} · <strong>{fmt(next.price)}P</strong> 살까요?
              </span>
              {/* 폰에서 두 버튼이 따로 떨어지지 않게 한 묶음 (요트 분양받기 확인과 같은 모양) */}
              <span style={{ display: "flex", flexWrap: "nowrap", gap: 8, marginLeft: "auto" }}>
                <button type="button" className={ui.button} onClick={() => setAsk(false)} disabled={busy}>
                  그만두기
                </button>
                <button type="button" className={cx(ui.button, ui.primary)} disabled={busy || short} onClick={() => void buy()}>
                  {busy ? "사는 중…" : "사기"}
                </button>
              </span>
            </div>
          )}
        </div>
      </section>

      <div className={styles.listCol}>
        <ul className={styles.grid} aria-label="생활·편의 목록">
          <li>
            <button type="button" className={styles.tile} aria-pressed={true} title={title} aria-label={title}>
              <span className={styles.thumb} style={{ color: "var(--bone)" }}>
                <PixelIcon name="bag" size={40} />
              </span>
              <span className={styles.tileName}>가방 확장</span>
              <span className={styles.tilePrice}>{st ? next ? `${fmt(next.price)}P` : <span className={styles.badge}>최대</span> : "…"}</span>
            </button>
          </li>
        </ul>
      </div>
    </>
  );
}
