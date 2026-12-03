"use client";

import { useEffect, useState } from "react";
import { bridge } from "@/game/bridge";
import { errorMessage } from "@/lib/api";
import { foodName, recipeById, COOK_GRADE_LABEL } from "@/lib/cooking/catalog";
import { ORDER_COUNT, ORDER_MUL } from "@/lib/cooking/orders";
import { meStore } from "@/lib/hooks/useMe";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import q from "../forage/quest.module.css";
import { cookStore, useCook } from "./cookStore";
import FoodIcon from "./FoodIcon";
import s from "./CookOrders.module.css";

// 12/3 요리 2차 「오늘의 주문」 (의뢰 게시판 창 [오늘의 주문] 칸 — 수집 의뢰판 QuestBoard와 같은 줄 모양).
// 하루 3개 (새벽 5시에 바뀜), 주문한 요리 하나를 내면 판매가의 1.5배 포인트. 주문마다 하루 한 번.
// viewOnly = 어디서든 보는 의뢰판 (QuestPeek): 주문·가진 수만 보이고 [납품]은 마을 의뢰 게시판에서

const left = (ms: number) => {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`;
};

export default function CookOrders({ viewOnly = false }: { viewOnly?: boolean }) {
  const { state, error } = useCook();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void cookStore.refresh();
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  // 날짜가 바뀌면 새 주문
  const resetAt = state?.orders?.resetAt ?? 0;
  useEffect(() => {
    if (resetAt && now >= resetAt) void cookStore.refresh();
  }, [resetAt, now]);

  async function deliver(idx: number, recipe: string) {
    setBusy(true);
    setNotice(null);
    try {
      const r = await cookStore.order(idx);
      meStore.set(r.me);
      bridge.emit("forage:coin");
      setNotice(`「${foodName(recipe)}」 납품 완료! +${r.earned}P`);
    } catch (e) {
      setNotice(errorMessage(e));
      void cookStore.refresh();
    } finally {
      setBusy(false);
    }
  }

  const board = state?.orders;
  if (!state || !board) return <p className={error ? ui.error : ui.hint}>{error ?? "주문서를 펼치는 중…"}</p>;
  const doneCount = board.list.filter((o) => o.done).length;

  return (
    <div className={q.board}>
      <div className={q.head}>
        <span>
          오늘 {doneCount}/{ORDER_COUNT} 납품
        </span>
        <span>새 주문까지 {left(board.resetAt - now)}</span>
      </div>
      <ul className={q.list} aria-label="오늘의 주문">
        {board.list.map((o) => {
          const have = state.food[o.recipe] ?? 0;
          const r = recipeById(o.recipe);
          return (
            <li key={o.idx} className={q.item} data-done={o.done || undefined}>
              <div className={q.row}>
                <FoodIcon foodId={o.recipe} size={32} className={s.icon} />
                <span className={q.text}>
                  <b>{foodName(o.recipe)}</b>
                  <small>
                    {r ? `${COOK_GRADE_LABEL[r.grade]} 요리 · ` : ""}보상 {o.reward}P
                  </small>
                </span>
                {o.done ? (
                  <span className={q.doneTag}>완료</span>
                ) : (
                  <span className={q.actions}>
                    <span className={q.prog} data-ready={have > 0 || undefined} aria-label={`요리 칸에 ${have}개`}>
                      {Math.min(have, 1)}/1
                    </span>
                    {!viewOnly && (
                      <button type="button" className={cx(ui.button, have > 0 && ui.primary, q.goBtn)} disabled={busy || have < 1} onClick={() => void deliver(o.idx, o.recipe)}>
                        납품
                      </button>
                    )}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className={ui.hint} role="status">
        {notice ??
          (viewOnly
            ? "주문은 마을 의뢰 게시판에서 납품해요."
            : `주문한 요리를 하나 내면 판매가의 ${ORDER_MUL}배를 포인트로 받아요. 요리는 모닥불·바베큐 그릴·집 부엌에서 만들어요.`)}
      </p>
    </div>
  );
}
