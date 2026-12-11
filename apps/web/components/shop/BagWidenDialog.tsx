"use client";

import { useState } from "react";
import { BAG_STEP } from "@/lib/forage/catalog";
import { useMe } from "@/lib/hooks/useMe";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import styles from "./SellConfirm.module.css";
import { useBagExpand } from "./useBagExpand";

// 12/10 운영자 「상인한테 [가방 넓히기]를 누르면 나오는 창은 따로」: 상점 창 전체 대신 작은 확인 창 하나.
// 상인 판매 창(어부 영감·수집가 유령·해녀 할망·낚시터 사장님) [가방 넓히기]에서 연다. 같은 서버 API·같은 확인 규칙 (useBagExpand — 상점 [생활·편의] 탭과 같다).
// 창 모양은 되팔기 확인 창(SellConfirm)과 같은 작은 확인 창 (폰은 화면 가운데 카드)

const fmt = (n: number) => n.toLocaleString("ko-KR");

export default function BagWidenDialog({ onClose }: { onClose: () => void }) {
  const { me } = useMe();
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { st, error, busy, next, short, buy } = useBagExpand(me, setNotice);
  // 넓히고 나면 결과만 보여 주고 닫기 하나 (다음 단계는 다시 열어서 — 연달아 잘못 사지 않게)
  const title = !st ? "가방 넓히기" : done ? "가방을 넓혔어요" : next ? "가방을 넓힐까요?" : `가방이 가장 커요 (${st.max})`;

  return (
    <Dialog title={title} onClose={onClose} kind="confirm" closable={!busy}>
      <div className={styles.confirm}>
        {!st ? (
          <p>{error ?? "불러오는 중…"}</p>
        ) : done ? (
          <p>
            물고기·채집물 가방이 <strong>{st.max}칸</strong>이 됐어요.
          </p>
        ) : next ? (
          <>
            <p>
              가방 확장 {next.level}단계 · <strong>{next.from} → {next.to}칸</strong>
              <br />
              <strong>{fmt(next.price)}P</strong> · 물고기·채집물 가방이 영구로 {BAG_STEP}칸 넓어져요.
            </p>
            <p style={{ color: "var(--muted)" }}>
              지금 가방 {st.max}칸 · 내 포인트 {me ? fmt(me.points) : "–"}P{short && me ? ` · ${fmt(next.price - me.points)}P 모자라요` : ""}
            </p>
          </>
        ) : (
          <p>물고기·채집물 가방을 {st.max}칸까지 다 넓혔어요.</p>
        )}
        {notice && !done && (
          <p className={ui.error} role="status">
            {notice}
          </p>
        )}
        <div className={styles.acts}>
          <button type="button" className={ui.button} disabled={busy} onClick={onClose}>
            {next && !done ? "그만두기" : "닫기"}
          </button>
          {next && !done && (
            <button type="button" className={cx(ui.button, ui.primary)} disabled={busy || short || !me} onClick={() => void buy().then(setDone)}>
              {busy ? "넓히는 중…" : `넓히기 · ${fmt(next.price)}P`}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
