"use client";

import { useEffect, useState } from "react";
import { ARENA_READY_MS } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import type { ArenaCheckView } from "@/game/arena/ArenaClientModel";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import { modeName, pts, stakeWinText, teamName } from "./arenaText";
import s from "./arena.module.css";

// 12/3 준비 확인 (줄에서 뽑힌 선수에게만, 15초). 같은 팀·상대 팀 이름과 준비한 사람 ✓, 남은 초.
// [준비] → 모두 준비하면 경기장 진지로 옮겨지고 3·2·1. [거절] → 줄에서 빠진다 (다른 사람은 줄 그대로).
// ×·Esc로는 닫히지 않는다 (실수로 거절되지 않게) — 시간이 지나면 서버가 취소하고 창이 닫힌다.

export default function ArenaCheckDialog({ check }: { check: ArenaCheckView }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, check.until - now);
  const sec = Math.ceil(left / 1000);
  const answer = (ok: boolean) => bridge.emit("arena:ready", { id: check.id, ok });
  const myTeam = check.who.find((w) => w.sid === check.me)?.tm;
  const teams = [0, 1] as const;
  return (
    <Dialog title="대결 준비" kind="confirm" onClose={() => {}} closable={false} backdropClose={false}>
      <div className={s.check}>
        <p className={s.checkHead}>
          눈싸움 {modeName(check.mode)}
          {check.stake ? ` · ${pts(check.stake)} 걸기 (${stakeWinText(check.stake)})` : ""} 상대가 모였어요!
        </p>
        <div className={s.checkTeams}>
          {teams.map((tm) => (
            <ul key={tm} className={s.checkTeam} data-team={tm} aria-label={`${teamName(tm)} 팀`}>
              <li className={s.teamTag}>
                {teamName(tm)}
                {myTeam === tm ? " (우리 팀)" : ""}
              </li>
              {check.who
                .filter((w) => w.tm === tm)
                .map((w) => (
                  <li key={w.sid} data-me={w.sid === check.me || undefined}>
                    <span className={s.qName}>{w.name}</span>
                    <span className={s.tick} data-ok={check.ok.includes(w.sid) || undefined} aria-label={check.ok.includes(w.sid) ? "준비 완료" : "기다리는 중"}>
                      {check.ok.includes(w.sid) ? "✓" : "…"}
                    </span>
                  </li>
                ))}
            </ul>
          ))}
        </div>
        <div className={s.checkBar} aria-hidden="true">
          <span style={{ width: `${Math.min(100, (left / ARENA_READY_MS) * 100)}%` }} />
        </div>
        <p className={s.muted} aria-live="polite">
          {check.answered ? `다른 사람을 기다리는 중이에요 · ${sec}초` : `${sec}초 안에 [준비]를 눌러 주세요`}
        </p>
        <div className={s.confirmRow}>
          <button type="button" className={ui.button} onClick={() => answer(false)}>
            거절
          </button>
          <button type="button" className={cx(ui.button, ui.primary)} disabled={check.answered} onClick={() => answer(true)}>
            {check.answered ? "준비 완료" : "준비"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
