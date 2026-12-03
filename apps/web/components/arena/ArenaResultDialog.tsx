"use client";

import { useEffect, useState } from "react";
import type { ArenaResultView } from "@/game/arena/ArenaClientModel";
import { meStore } from "@/lib/hooks/useMe";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import { modeName, OUTCOME_TEXT, outcome, payLines } from "./arenaText";
import s from "./arena.module.css";

// 12/3 경기 결과 (선수에게만, arEnd 뒤). 보상은 웹 정산(arPaid)이 오면 채워지고 내 포인트를 다시 받는다.
// 정산이 늦으면 「정산하는 중」 → 10초 넘으면 나중에 확인하라는 안내.

const PAY_LATE_MS = 10_000;

export default function ArenaResultDialog({ result, onClose }: { result: ArenaResultView; onClose: () => void }) {
  const res = outcome(result.win, result.why, result.tm);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (result.pay) return;
    const t = setTimeout(() => setLate(true), PAY_LATE_MS);
    return () => clearTimeout(t);
  }, [result.pay]);
  // 정산이 오면 내 포인트를 다시 받는다 (실시간 서버도 me를 보낸다 — 화면은 먼저)
  useEffect(() => {
    if (result.pay) void meStore.refresh();
  }, [result.pay]);
  const lines = payLines(result.pay, result.stake, res);
  return (
    <Dialog title={`눈싸움 ${modeName(result.mode)} 결과`} kind="confirm" onClose={onClose}>
      <div className={s.result} data-res={res}>
        <p className={s.resultBig}>{OUTCOME_TEXT[res]}</p>
        <p className={s.resultScore}>
          <span data-team="0">빨강 {result.sc[0]}</span> : <span data-team="1">{result.sc[1]} 파랑</span>
        </p>
        <ul className={s.payList} aria-live="polite">
          {(late && !result.pay ? ["보상 정산이 늦어지고 있어요. 잠시 후 내 정보에서 포인트를 확인해 주세요."] : lines).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <div className={s.confirmRow}>
          <button type="button" className={cx(ui.button, ui.primary)} onClick={onClose}>
            확인
          </button>
        </div>
      </div>
    </Dialog>
  );
}
