"use client";

import { useEffect, useState } from "react";
import { ARENA_REWARD_DAILY, ARENA_STAKE_PRESETS, arenaStakePayout, type ArenaMode, type ArenaTeam } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import type { ArenaMeResponse, ArenaRankResponse } from "@/lib/arena/types";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import { FactGrid, InfoCard, TipList } from "../ui/InfoBlocks";
import ui from "../ui/ui.module.css";
import qs from "../forage/quest.module.css";
import { arenaApi } from "./arenaApi";
import { pts, queueLabel, RULES, stakeBlock, stakeWinText, teamName, teamSlots } from "./arenaText";
import s from "./arena.module.css";

// 12/3 눈싸움장 줄 서기 게시판 (게시판 앞 E·누르기 → 게임이 arena:open).
//  [대결 신청] 내 기록·오늘 남은 보상 · 1대1 / 2대2 아무 팀 / 2대2 팀 고르기(빨강·파랑 2자리씩) / 포인트 걸기 1대1 · 지금 줄 · 규칙
//  [주간 랭킹] 이번 주 승 수 순위 · 내 순위 · 지난주 1~3위 · 보상
// 줄을 서면 상대가 모일 때 준비 확인 창(ArenaCheckDialog)이 따로 뜬다 — 이 창은 닫아도 줄은 그대로.

type Tab = "join" | "rank";

export default function ArenaBoardDialog({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("join");
  return (
    <Dialog title="눈싸움장 게시판" onClose={onClose}>
      <div className={s.board}>
        <div className={qs.tabs} role="tablist" aria-label="눈싸움장 게시판">
          <button type="button" role="tab" aria-selected={tab === "join"} className={qs.tab} onClick={() => setTab("join")}>
            대결 신청
          </button>
          <button type="button" role="tab" aria-selected={tab === "rank"} className={qs.tab} onClick={() => setTab("rank")}>
            주간 랭킹
          </button>
        </div>
        {tab === "join" ? <JoinTab /> : <RankTab />}
      </div>
    </Dialog>
  );
}

function JoinTab() {
  const board = useBridgeValue("arena:board");
  const check = useBridgeValue("arena:check");
  const st = useBridgeValue("arena:state");
  const [me, setMe] = useState<ArenaMeResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void arenaApi.me().then((r) => {
      if (!live) return;
      setMe(r.data);
      setErr(r.error);
    });
    return () => {
      live = false;
    };
  }, []);

  const mySid = board?.me ?? st?.me ?? null;
  const q = board?.q ?? [];
  const mine = mySid !== null ? q.find((e) => e.sid === mySid) : undefined;
  const fighting = !!st?.s && st.s.ph !== "end" && st.s.p.some((p) => p.sid === mySid);
  const locked = !!mine || !!check || fighting;

  function join(mode: ArenaMode, stake?: number, tm?: ArenaTeam) {
    bridge.emit("arena:join", stake ? { mode, stake } : tm !== undefined ? { mode, tm } : { mode });
  }
  const slots = teamSlots(q);

  const left = me ? me.today.left : null;
  return (
    <div className={s.tabBody}>
      <InfoCard title="내 기록" icon="trophy" aside={left !== null ? `오늘 보상 ${left}/${ARENA_REWARD_DAILY}판 남음` : undefined}>
        {me ? (
          <FactGrid
            facts={[
              { label: "전적", value: `${me.wins}승 ${me.losses}패${me.draws ? ` ${me.draws}무` : ""}` },
              { label: "이번 주", value: `${me.week.wins}승`, note: me.week.rank ? `${me.week.rank}위` : "순위 없음" },
              { label: "내 포인트", value: pts(me.points) },
              ...(me.nextTitle ? [{ label: "다음 칭호", value: `「${me.nextTitle.name}」`, note: `${me.nextTitle.wins}승` }] : []),
            ]}
          />
        ) : (
          <p className={s.muted}>{err ? `기록을 불러오지 못했어요. ${err}` : "기록을 불러오는 중이에요…"}</p>
        )}
      </InfoCard>

      <InfoCard title="대결 신청" icon="snowball">
        {fighting ? (
          <p className={s.note}>지금 경기 중이에요.</p>
        ) : check ? (
          <p className={s.note}>상대가 모였어요! 준비 확인 창에서 [준비]를 눌러 주세요.</p>
        ) : mine ? (
          <div className={s.queued}>
            <p className={s.note}>
              {queueLabel(mine)}
              {mine.stake ? " 걸기" : ""} 줄에 서 있어요. 사람이 모이면 준비 확인 창이 떠요.
            </p>
            <button type="button" className={ui.button} onClick={() => bridge.emit("arena:leave")}>
              줄 서기 취소
            </button>
          </div>
        ) : (
          board?.busy && <p className={s.muted}>지금 경기 중이에요. 줄을 서 두면 끝나고 바로 이어서 시작해요.</p>
        )}
        <div className={s.modes}>
          <button type="button" className={cx(ui.button, ui.primary, s.modeBtn)} disabled={locked} onClick={() => join("1v1")}>
            1대1
          </button>
          <button type="button" className={cx(ui.button, ui.primary, s.modeBtn)} disabled={locked} onClick={() => join("2v2")}>
            2대2 아무 팀
          </button>
        </div>
        <h4 className={s.sub}>2대2 팀 고르기{slots.any.length ? ` · 아무 팀 ${slots.any.length}명 대기` : ""}</h4>
        <div className={s.checkTeams}>
          {([0, 1] as const).map((tm) => {
            const list = slots.teams[tm];
            const full = list.length >= slots.size;
            return (
              <div key={tm} className={cx(s.checkTeam, s.slotTeam)} data-team={tm}>
                <span className={s.teamTag}>
                  {teamName(tm)} 팀 {Math.min(list.length, slots.size)}/{slots.size}
                </span>
                <ul className={s.slots}>
                  {Array.from({ length: slots.size }, (_, i) => list[i]).map((e, i) => (
                    <li key={e ? e.sid : `empty-${i}`} data-me={(e && e.sid === mySid) || undefined}>
                      {e ? <span className={s.qName}>{e.name}</span> : <span className={s.muted}>빈 자리</span>}
                    </li>
                  ))}
                </ul>
                <button type="button" className={cx(ui.button, s.slotBtn)} disabled={locked || full} aria-label={`${teamName(tm)} 팀으로 2대2 신청`} onClick={() => join("2v2", undefined, tm)}>
                  {full ? "꽉 찼어요" : "참가"}
                </button>
              </div>
            );
          })}
        </div>
        <h4 className={s.sub}>포인트 걸기 1대1</h4>
        <div className={s.stakes}>
          {ARENA_STAKE_PRESETS.map((v) => {
            const why = stakeBlock(me, v);
            return (
              <button key={v} type="button" className={cx(ui.button, s.stakeBtn)} disabled={locked || !!why} title={why ?? stakeWinText(v)} onClick={() => setConfirm(v)}>
                <b>{pts(v)}</b>
                <small>{why ?? stakeWinText(v)}</small>
              </button>
            );
          })}
        </div>
        {me && (
          <p className={s.muted}>
            오늘 건 포인트 {pts(me.stake.usedToday)} / {pts(me.stake.cap)}
          </p>
        )}
      </InfoCard>

      <InfoCard title="지금 줄" icon="list" aside={`${q.length}명`}>
        {q.length ? (
          <ol className={s.queue}>
            {q.map((e) => (
              <li key={e.sid} data-me={e.sid === mySid || undefined}>
                <span className={s.qName}>{e.name}</span>
                <span className={s.muted}>{queueLabel(e)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={s.muted}>아직 줄을 선 사람이 없어요.</p>
        )}
      </InfoCard>

      <InfoCard title="규칙" icon="info">
        <TipList tips={RULES} />
      </InfoCard>

      {confirm !== null && (
        <Dialog title="포인트 걸기" kind="confirm" onClose={() => setConfirm(null)}>
          <div className={s.confirm}>
            <p>
              {pts(confirm)}를 걸고 1대1 줄을 설까요?
              <br />
              이기면 +{pts(arenaStakePayout(confirm))}, 지면 {pts(confirm)}를 잃어요.
            </p>
            <div className={s.confirmRow}>
              <button type="button" className={ui.button} onClick={() => setConfirm(null)}>
                취소
              </button>
              <button
                type="button"
                className={cx(ui.button, ui.primary)}
                onClick={() => {
                  join("1v1", confirm);
                  setConfirm(null);
                }}
              >
                걸고 줄 서기
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function RankTab() {
  const [rank, setRank] = useState<ArenaRankResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void arenaApi.rank().then((r) => {
      if (!live) return;
      setRank(r.data);
      setErr(r.error);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!rank) return <p className={s.muted}>{err ? `랭킹을 불러오지 못했어요. ${err}` : "랭킹을 불러오는 중이에요…"}</p>;
  return (
    <div className={s.tabBody}>
      <InfoCard title="이번 주 승 수" icon="trophy" aside={rank.me?.rank ? `내 순위 ${rank.me.rank}위 · ${rank.me.wins}승` : rank.me ? `${rank.me.wins}승 · 순위 없음` : undefined}>
        {rank.top.length ? (
          <ol className={s.rank}>
            {rank.top.map((r) => (
              <li key={`${r.rank}-${r.name}`}>
                <span className={s.rankNo}>{r.rank}</span>
                <span className={s.qName}>{r.name}</span>
                <span>
                  {r.wins}승 <span className={s.muted}>{r.losses}패</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={s.muted}>아직 이번 주 기록이 없어요. 첫 승리를 노려 보세요!</p>
        )}
      </InfoCard>
      {rank.prizes.length > 0 && (
        <InfoCard title="주간 보상" icon="gift">
          <TipList tips={rank.prizes.map((p) => `${p.rank}위 · 칭호 「${p.title}」${p.points ? ` + ${pts(p.points)}` : ""}`)} />
        </InfoCard>
      )}
      {rank.last.length > 0 && (
        <InfoCard title="지난주 1~3위" icon="spark">
          <ol className={s.rank}>
            {rank.last.map((r) => (
              <li key={`${r.rank}-${r.name}`}>
                <span className={s.rankNo}>{r.rank}</span>
                <span className={s.qName}>{r.name}</span>
                <span>{r.wins}승</span>
              </li>
            ))}
          </ol>
        </InfoCard>
      )}
    </div>
  );
}
