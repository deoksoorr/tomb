"use client";

import type { ReactNode } from "react";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import fc from "./FoodCard.module.css";

// 12/1 먹거리 사는 창 공용 카드 판 (운영자 「그릴 사 먹기·자판기 사 먹기 다 요리 창 개편한 걸로 맞춰야」).
// 그릴 [사 먹기] · 캠핑장 매점 · 음료 자판기 · 포구 매점·자판기 · 과자 자판기가 같은 카드를 쓴다 — 요리 창 레시피 북 카드와 같은 꼴 (FoodCard.module.css).
// 사는 흐름(서버 호출·닫기)은 각 창이 그대로 갖고, 여기서는 그리기만 한다.

const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

export type ShopCard = {
  id: string;
  /** 그림 (className은 이 판이 준다) */
  icon: (className: string) => ReactNode;
  name: string;
  tint?: number;
  /** 효과 칩 「몸 3배 · 3분」 */
  chip: string;
  /** 한 줄 설명 「몸이 3배로 커져요」 */
  desc: string;
  /** 카드에 올리면 보이는 긴 설명 (메뉴 소개 등) */
  title?: string;
  /** [값] 단추 글 (「30P」·「굽는 중…」) */
  price: string;
  disabled?: boolean;
  onBuy: () => void;
  /** 값 단추 왼쪽 작은 단추 (과자 [손에 들기]) */
  side?: { label: string; pressed: boolean; onClick: () => void };
};

export default function FoodShopGrid({ items, label }: { items: readonly ShopCard[]; label?: string }) {
  return (
    <ul className={fc.grid} aria-label={label}>
      {items.map((m) => (
        <li key={m.id}>
          <div className={fc.card} title={m.title}>
            {m.icon(fc.icon)}
            <b className={fc.name}>
              {m.tint !== undefined && <span className={fc.dot} style={{ background: css(m.tint) }} aria-hidden="true" />}
              {m.name}
            </b>
            <span className={fc.chip}>{m.chip}</span>
            <p className={fc.desc}>{m.desc}</p>
            <span className={fc.foot}>
              {m.side && (
                <button type="button" className={cx(ui.button, fc.side)} aria-pressed={m.side.pressed} onClick={m.side.onClick}>
                  {m.side.label}
                </button>
              )}
              <button type="button" className={cx(ui.button, ui.primary, fc.buy)} disabled={m.disabled} onClick={m.onBuy}>
                {m.price}
              </button>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
