"use client";

import { useEffect, useRef } from "react";
import { alertItems, alertShort, alertTitle, itemTitle, itemWhere } from "@/lib/cooking/alert";
import { cx } from "../ui/cx";
import hc from "../overlay/HudChips.module.css";
import { TopLeftItem, TopLeftPop, useTopLeftOn, useTopPop } from "../overlay/TopLeftCluster";
import { openRecipe } from "./CookAlertCard";
import { cookAlertStore, useCookAlert } from "./cookAlertStore";

// 12/7 요리 재료 알림 — 폰(칩 줄이 있는 화면): 맵 위 카드 대신 칩 줄에 5초만 「🍳 고등어 숯불구이 만들 수 있어요」.
// 「만들 수 있어요」 하나면 누르면 요리 창 그 레시피로 (12/11 — 전엔 레시피 도감). 1개 부족(얻는 곳 줄이 있음)이나 여럿이면 칩 줄 아래 펼친 칸에 목록
// (펼친 동안은 그대로, 접으면 본 것으로 사라진다)

export default function CookAlertChip() {
  const on = useTopLeftOn();
  const alert = useCookAlert();
  const [open, setOpen] = useTopPop("cook");
  const held = useRef(false);
  // 칩에 나온 때부터 5초
  const shownId = on && alert ? alert.id : null;
  useEffect(() => {
    if (shownId !== null) cookAlertStore.seen(shownId);
  }, [shownId]);
  // 펼쳤다 접으면(다른 칩이 펼쳐도) 본 것으로
  useEffect(() => {
    if (open || !held.current) return;
    held.current = false;
    cookAlertStore.dismiss();
  }, [open]);
  if (!on || !alert) return null;
  const items = alertItems(alert);
  // 바로 도감으로 가는 경우: 다 모음 하나 (1개 부족은 얻는 곳을 펼쳐 보여 준다)
  const one = items.length === 1 && items[0].kind === "ready" ? items[0] : null;
  const title = alertTitle(alert);
  return (
    <>
      <TopLeftItem kind="cook" overlay>
        <button
          type="button"
          className={cx(hc.chip, hc.chipCook)}
          onClick={() => {
            if (one) return openRecipe(one);
            held.current = !open;
            cookAlertStore.hold(!open);
            setOpen(!open);
          }}
          aria-expanded={one ? undefined : open}
          aria-label={`요리 재료 알림: ${title}`}
        >
          <span aria-hidden="true">🍳</span>
          <span className={hc.clip}>{alertShort(alert)}</span>
        </button>
      </TopLeftItem>
      {open && !one && (
        <TopLeftPop kind="cook">
          <ul className={hc.pop} aria-label="요리 재료 알림">
            {items.map((it) => {
              const w = itemWhere(it);
              return (
                <li key={`${it.kind}:${it.recipe}`} className={hc.row}>
                  <button
                    type="button"
                    className={hc.rowBody}
                    onClick={() => {
                      held.current = false;
                      openRecipe(it);
                      setOpen(false);
                    }}
                  >
                    <span className={cx(hc.tag, hc.tagCook)}>요리</span>
                    <span>
                      {itemTitle(it)}
                      {w && <span className={hc.sub}>{w}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </TopLeftPop>
      )}
    </>
  );
}
