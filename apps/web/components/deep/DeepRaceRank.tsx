"use client";

import { useEffect, useState } from "react";
import { DIR, itemName } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import { gameWeek } from "@/lib/gameDay";
import type { DeepRaceId } from "@/lib/deep/race";
import type { DeepHallResponse, DeepHallRow, DeepRaceBoard, DeepRaceResponse, DeepRaceTopRow } from "@/lib/deep/raceRank";
import { DEEP_RACE_PRIZES, DEEP_RACE_SETS, deepDepthTitleName, type DeepRewardIds, type DeepRewardKey } from "@/lib/deep/raceRewards";
import { tabHidden } from "@/lib/hooks/visibleAgain";
import AvatarThumb from "../account/AvatarThumb";
import { hallWeekText, LEAD_LABEL, num } from "../chairman/chairText";
import r from "../chairman/ChairRank.module.css";
import RaceCountdown from "../grave/RaceCountdown";
import { RACE_REFRESH_MS } from "../grave/WeeklyRace";
import { OutfitCanvas } from "../shop/OutfitPreview";
import { cx } from "../ui/cx";
import ItemIcon from "../ui/ItemIcon";
import { deepRace, deepRaceHall, nameDepthTitle } from "./deepRaceData";
import d from "./DeepRaceRank.module.css";

// 12/5 레이스 창 [심해 레이스] 탭 — 회장님 독대 탭(chairman/ChairRank)과 같은 모양 (그 CSS를 그대로 쓰고 색만 덧칠한다).
//  맨 위 남은 시간 줄 → 「심해 깊이」(왼쪽·청록)·「결재권자 피해량」(오른쪽·붉은) 두 칸: 칸 머리(1위 머리 아이콘 + 이번 주 현재 1위) → 시상대 1~3위 → 내 기록 줄.
//  상은 1~3위뿐이라 4위부터 목록은 없다. 그 아래 1위 보상 세 장(깊이 1위 · 피해량 1위 · 2관왕) + 레이스마다 순위 보상 + 명예의 전당.
//  폰(좁은 창)은 두 칸·보상 카드를 쌓는다 (ChairRank.module.css @container).

const GHOST = "#e8d9b0";
const RACES = ["dive", "trench"] as const;
const RACE_NAME: Record<DeepRaceId, string> = { dive: "심해 깊이", trench: "결재권자 피해량" };
/** 회장님 독대 CSS의 색 갈래 (결재권자는 헬과 같은 붉은 강조색, 깊이는 이 파일 CSS가 청록으로 덧칠) */
const TONE: Record<DeepRaceId, string> = { dive: "dive", trench: "hell" };
const scoreText = (race: DeepRaceId, v: number) => (race === "dive" ? `깊이 ${num(v)}m` : `피해 ${num(v)}`);
/** 12/6 시상대 칸은 좁아 10억이 넘는 피해량은 「10.3억」처럼 줄인다 (내림 — 전체 숫자는 마우스를 올리면) */
/** 처치 시간 「1:12」 */
const killClock = (ms: number) => {
  const sec = Math.round(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};
/** 12/6 결재권자 처치한 판은 처치 시간 (처치한 사람은 늘 위 · 처치끼리는 짧은 순) */
const recText = (race: DeepRaceId, v: number, killMs?: number) => (race === "trench" && killMs !== undefined ? `처치 ${killClock(killMs)}` : scoreText(race, v));
const podiumNum = (v: number) => (v >= 1e9 ? `${(Math.floor(v / 1e7) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 })}억` : num(v));

export default function DeepRaceRank() {
  const [data, setData] = useState<DeepRaceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      deepRace()
        .then((v) => {
          if (!alive) return;
          nameDepthTitle(v.lastDepth);
          setData(v);
          setError(null);
        })
        .catch((e: unknown) => alive && setError(errorMessage(e)));
    void load();
    const t = setInterval(() => !tabHidden() && void load(), RACE_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const leadDepth = data?.boards.dive.rows[0]?.score ?? null;
  return (
    <section className={r.wrap} aria-label="심해 레이스 이번 주 순위" data-testid="deep-race">
      <RaceCountdown weekOf={gameWeek} />
      <div className={r.cols}>
        {RACES.map((race) => (
          <RaceColumn key={race} race={race} board={data?.boards[race] ?? null} staff={!!data?.staff} loading={!data} error={error} />
        ))}
      </div>
      <RewardRow leadDepth={leadDepth} />
      <HallBox />
    </section>
  );
}

/** 레이스 한 칸: 머리 → 시상대 → 내 기록 */
function RaceColumn({ race, board, staff, loading, error }: { race: DeepRaceId; board: DeepRaceBoard | null; staff: boolean; loading: boolean; error: string | null }) {
  const lead = board?.rows[0];
  const hat = DEEP_RACE_SETS[race].hat;
  return (
    <section className={cx(r.col, race === "dive" && d.dive)} data-mode={TONE[race]} aria-label={`${RACE_NAME[race]} 이번 주 순위`} data-testid={`deep-col-${race}`}>
      <header className={r.colHead}>
        <span className={cx(r.modeArt, d.art)} aria-hidden="true">
          <ItemIcon itemId={hat} size={32} />
        </span>
        <span className={r.modeText}>
          <b>{RACE_NAME[race]}</b>
          {loading ? (
            <span className={r.modeLead}>…</span>
          ) : lead ? (
            <>
              <span className={r.modeLead}>
                <span>{LEAD_LABEL}</span> <span className={r.leadName}>{lead.name}</span>
              </span>
              <span className={r.modeDmg} title={race === "trench" && lead.killMs !== undefined ? `피해 ${num(lead.score)}` : undefined}>
                {recText(race, lead.score, lead.killMs)}
              </span>
            </>
          ) : (
            <span className={r.modeLead}>아직 1위가 없어요</span>
          )}
        </span>
      </header>

      <div className={r.stage} aria-label={`${RACE_NAME[race]} 1·2·3위`}>
        <ol className={r.podium}>
          {[1, 0, 2].map((i) => {
            const row = board?.rows[i];
            return row ? <Step key={i} race={race} row={row} /> : <li key={i} className={r.blank} data-place={i + 1} aria-hidden="true" />;
          })}
        </ol>
        {!board ? <p className={r.none}>{error ?? "불러오는 중…"}</p> : board.rows.length === 0 && <p className={r.none}>아직 기록이 없어요. 지금 1위가 될 기회!</p>}
      </div>

      <div className={r.mine} data-testid={`deep-mine-${race}`}>
        {loading ? (
          <span className={r.mineNote}>…</span>
        ) : staff ? (
          <span className={r.mineNote}>운영자는 순위에 들지 않아요.</span>
        ) : board?.mine ? (
          <>
            <span className={r.place}>{board.mine.rank}위</span>
            <span className={r.who}>내 기록</span>
            <span className={r.mineStat}>
              <b title={race === "trench" && board.mine.killMs !== undefined ? `피해 ${num(board.mine.score)}` : undefined}>{recText(race, board.mine.score, board.mine.killMs)}</b>
            </span>
          </>
        ) : (
          <span className={r.mineNote}>이번 주 내 기록이 아직 없어요.</span>
        )}
      </div>
    </section>
  );
}

/** 시상대 한 칸: 캐릭터 + 받침(등수) + 이름 + 「깊이 N m」·「피해 N」 */
function Step({ race, row }: { race: DeepRaceId; row: DeepRaceTopRow }) {
  const a = row.avatar;
  return (
    <li className={r.step} data-place={row.rank} data-me={row.me || undefined}>
      {a ? <AvatarThumb color={a.color} body={a.body} look={a.look} dye={a.dye} label={`${row.rank}위 ${row.name}`} scale={row.rank === 1 ? 2.4 : 1.9} /> : <span className={r.noAvatar} />}
      <span className={r.block}>{row.rank}</span>
      <span className={r.stepWho}>
        {row.name}
        {row.me && " (나)"}
      </span>
      <span className={cx(r.stepDmg, d.stepDmg)} title={race === "trench" && (row.score >= 1e9 || row.killMs !== undefined) ? `피해 ${num(row.score)}` : undefined}>
        {race === "trench" && row.killMs !== undefined ? (
          // 12/6 처치한 판은 처치 시간 (처치한 사람은 늘 위 · 처치끼리는 짧은 순)
          <>
            <small>처치</small> {killClock(row.killMs)}
          </>
        ) : (
          <>
            <small>{race === "dive" ? "깊이" : "피해"}</small> {race === "dive" ? num(row.score) : podiumNum(row.score)}
            {race === "dive" ? "m" : ""}
          </>
        )}
      </span>
    </li>
  );
}

/** 보상 세 장 (깊이 1위 · 피해량 1위 · 2관왕) + 레이스마다 순위 보상 + 안내 두 줄 */
function RewardRow({ leadDepth }: { leadDepth: number | null }) {
  const first = DEEP_RACE_PRIZES[0];
  const firstLine = `${num(first.points)}P · 진주 ${first.pearls} · 인장 ${first.seals}`;
  return (
    <section className={r.rewards} aria-label="1위 보상">
      <h3 className={r.h}>
        1위 보상<span>보상 포인트는 바로 쓸 수 있지만 포인트 랭킹에는 안 들어가요</span>
      </h3>
      <div className={r.rewardRow}>
        <RewardCard kind="dive" label="심해 깊이 1위 보상" w={DEEP_RACE_SETS.dive} line={firstLine} />
        <RewardCard kind="trench" label="결재권자 피해량 1위 보상" w={DEEP_RACE_SETS.trench} line={firstLine} />
        <RewardCard kind="duo" label="2관왕 보상" w={DEEP_RACE_SETS.duo} testId="deep-duo-reward" />
      </div>
      <div className={r.ptsLine}>
        <span className={r.ptsLabel}>레이스마다 순위 보상</span>
        <ol className={cx(r.pts, d.pts)}>
          {DEEP_RACE_PRIZES.map((p, i) => (
            <li key={i} data-place={i + 1}>
              <span className={d.ptsTop}>
                <span>{i + 1}위</span>
                <b>{num(p.points)}P</b>
              </span>
              <span className={d.ptsSub}>
                진주 {p.pearls} · 인장 {p.seals}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className={r.small}>결재권자 피해량은 보스를 처치한 사람이 처치하지 못한 사람보다 위예요. 처치한 사람끼리는 처치 시간이 짧은 순, 나머지는 피해량 순이에요.</p>
      <p className={r.small}>심해 깊이와 결재권자 피해량을 모두 1위 하면 두 레이스 1위 칭호·머리·오라 대신 2관왕 전용 칭호·머리·오라만 받아요.</p>
      <p className={r.small}>
        꾸미기와 칭호는 다음 1위가 정해질 때까지 한 주 빌려 써요. 칭호 ○○m에는 1위의 최고 깊이가 들어가요
        {leadDepth ? ` (지금 1위라면 「${deepDepthTitleName(leadDepth)}」)` : ""}.
      </p>
    </section>
  );
}

const CARD_TONE: Record<DeepRewardKey, string> = { dive: "dive", trench: "hell", duo: "duo" };

function RewardCard({ kind, label, w, line, testId }: { kind: DeepRewardKey; label: string; w: DeepRewardIds; line?: string; testId?: string }) {
  return (
    <section className={cx(r.rewardCard, kind !== "trench" && d[kind])} data-kind={CARD_TONE[kind]} aria-label={label} data-testid={testId ?? `deep-reward-${kind}`}>
      <span className={r.cardHead}>{label}</span>
      <div className={r.rewardTop}>
        <OutfitCanvas color={GHOST} body="hood" look={[w.hat, w.aura]} dir={DIR.down} walking={false} label={`${itemName(w.hat)}와 ${itemName(w.aura)}를 입은 모습`} className={r.fit} />
        <div className={r.rewardItems}>
          <span className={cx(r.badge, kind === "duo" && d.duoBadge)}>♛ {w.titleName}</span>
          <span className={r.item}>
            <ItemIcon itemId={w.hat} size={24} />
            <span>{itemName(w.hat)}</span>
          </span>
          <span className={r.item}>
            <ItemIcon itemId={w.aura} size={24} />
            <span>{itemName(w.aura)}</span>
          </span>
        </div>
      </div>
      {line ? (
        <span className={r.cardPts}>
          <small>1위</small> {line}
        </span>
      ) : (
        <span className={d.cardNone} aria-hidden="true" />
      )}
    </section>
  );
}

const HALL_EMPTY = "첫 명예의 전당은 심해 레이스 첫 정산(월요일 새벽 5시) 뒤에 채워져요.";
const HALL_BADGE: Record<DeepHallRow["key"], string> = { dive: "깊이", trench: "결재권자", duo: "2관왕" };

/** 명예의 전당: 지난 주들 1위 (두 레이스 함께, 최근 주부터 — 2관왕 주는 한 줄) */
function HallBox() {
  const [hall, setHall] = useState<DeepHallResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    deepRaceHall()
      .then((v) => alive && setHall(v))
      .catch((e: unknown) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, []);
  const latest = hall?.rows[0]?.week;
  return (
    <section className={r.hall} aria-label="심해 레이스 명예의 전당" data-testid="deep-hall">
      <h3 className={r.hallTitle}>
        명예의 전당<span>지난 주 1위를 모아 둬요</span>
      </h3>
      {!hall ? (
        <p className={r.none}>{error ?? "불러오는 중…"}</p>
      ) : hall.rows.length === 0 ? (
        <p className={r.hallEmpty}>{HALL_EMPTY}</p>
      ) : (
        <ol className={r.hallList}>
          {hall.rows.map((h) => (
            <li key={`${h.week}:${h.key}`} className={cx(r.hallRow, d.hallRow)} data-mode={CARD_TONE[h.key]} data-top={h.week === latest || undefined}>
              <span className={r.hallWeek}>{hallWeekText(h.week)}</span>
              <span className={r.modeBadge} data-mode={CARD_TONE[h.key]}>
                {HALL_BADGE[h.key]}
              </span>
              <span className={r.hallName}>
                <span className={r.crown} aria-hidden="true">
                  ♛
                </span>
                {h.name}
              </span>
              {h.key === "duo" ? (
                <span className={r.hallDmg}>
                  <span className={r.duoPart}>{scoreText("dive", h.score)}</span>
                  <span className={r.duoPart}>{scoreText("trench", h.boss ?? 0)}</span>
                </span>
              ) : (
                <span className={r.hallDmg}>{scoreText(h.key, h.score)}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
