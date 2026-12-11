"use client";

import { useEffect, useState } from "react";
import { bridge } from "@/game/bridge";
import { cookHere } from "@/game/world/cookGo";
import { alertItems, alertTitle, itemTitle, itemWhere, type CookAlertItem } from "@/lib/cooking/alert";
import { cx } from "../ui/cx";
import dn from "../overlay/DevNoteCard.module.css";
import { useTopLeftOn } from "../overlay/TopLeftCluster";
import FoodIcon from "./FoodIcon";
import { cookAlertStore, useCookAlert } from "./cookAlertStore";
import c from "./CookAlertCard.module.css";

// 12/7 요리 재료 알림 — 데스크톱 왼쪽 위 칸 흐름 안 작은 흰 카드 (새 개발자 노트 카드와 같은 모양, 그 아래).
// 5초 뒤 사라지고(마우스를 올리거나 펼친 동안은 그대로), 누르면 레시피 도감 그 요리로. 여러 개면 한 장 + [펼치기] 목록.
// 12/11 「만들 수 있어요」 줄은 도감 대신 요리 창(그 레시피를 고른 채) — 요리하는 곳 근처면 그 자리 창, 아니면 미리 고르기 창 (game/world/cookGo).
//  「1개 부족」 줄은 그대로 도감 (얻는 곳을 본다)
// 폰(칩 줄이 있는 화면)은 [소식] 칩이 대신 보여 준다 (MegaphoneFeed NewsChip)

/** 알림 한 줄을 눌렀을 때: 다 모음이면 요리 창, 1개 부족이면 레시피 도감 [요리] 칸을 그 요리로 */
export function openRecipe(it: Pick<CookAlertItem, "kind" | "recipe">): void {
  cookAlertStore.dismiss();
  if (it.kind !== "ready") return bridge.emit("forage:dex", { cook: it.recipe });
  const here = cookHere();
  bridge.emit("cook:open", here?.near ? { ...here.near, recipe: it.recipe } : { recipe: it.recipe });
}

export default function CookAlertCard() {
  const strip = useTopLeftOn();
  const alert = useCookAlert();
  // 펼친 알림 id (새 알림이면 접힌 채로)
  const [openId, setOpenId] = useState<number | null>(null);
  const open = !!alert && openId === alert.id;
  // 화면에 나온 때부터 5초
  const shownId = !strip && alert ? alert.id : null;
  useEffect(() => {
    if (shownId !== null) cookAlertStore.seen(shownId);
  }, [shownId]);
  if (strip || !alert) return null;
  const items = alertItems(alert);
  const one = items.length === 1 ? items[0] : null;
  const where = one ? itemWhere(one) : null;
  const icon = items[0].recipe;
  return (
    <div
      className={cx(dn.card, c.card)}
      data-flow=""
      role="status"
      onMouseEnter={() => cookAlertStore.hold(true)}
      onMouseLeave={() => !open && cookAlertStore.hold(false)}
    >
      <div className={c.main}>
        <button
          type="button"
          className={cx(dn.open, c.open)}
          onClick={() => {
            if (one) openRecipe(one);
            else {
              setOpenId(open ? null : alert.id);
              cookAlertStore.hold(!open);
            }
          }}
          aria-expanded={one ? undefined : open}
        >
          {/* 아는 레시피라 도감 자세히처럼 그림 그대로 */}
          <FoodIcon foodId={icon} size={32} className={c.icon} />
          <span className={dn.text}>
            <span className={dn.tag}>요리 재료</span>
            <span className={cx(dn.title, c.title)}>{alertTitle(alert)}</span>
            {where && <span className={c.where}>{where}</span>}
            {!one && <span className={c.more}>{open ? "접기 ▴" : `목록 보기 ▾`}</span>}
          </span>
        </button>
        <button type="button" className={dn.close} aria-label="닫기" onClick={() => cookAlertStore.dismiss()}>
          ×
        </button>
      </div>
      {!one && open && (
        <ul className={c.list} aria-label="요리 재료 알림 목록">
          {items.map((it) => {
            const w = itemWhere(it);
            return (
              <li key={`${it.kind}:${it.recipe}`}>
                <button type="button" className={c.row} onClick={() => openRecipe(it)}>
                  <FoodIcon foodId={it.recipe} size={16} />
                  <span className={c.rowText}>
                    <span className={c.rowTitle} data-kind={it.kind}>
                      {itemTitle(it)}
                    </span>
                    {w && <span className={c.where}>{w}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
