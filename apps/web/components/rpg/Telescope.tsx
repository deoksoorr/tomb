"use client";

import { useEffect, useRef, useState } from "react";
import { bridge } from "@/game/bridge";
import { errorMessage } from "@/lib/api";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { meStore } from "@/lib/hooks/useMe";
import { DIFFICULTIES, DIFFS, GAMES, potionById, STARS_POINTS, type Difficulty } from "@/lib/rpg/catalog";
import { rpgApi } from "@/lib/rpg/client";
import { constellationById } from "@/lib/rpg/constellations";
import { STAR_DEX_MAX, STAR_REC_DEX, STARS_NEW_PER_RUN, STARS_PLAN_VER, starWindows } from "@/lib/rpg/plan";
import type { CharacterState, RunReward, RunResult } from "@/lib/rpg/types";
import { METEOR_ITEM_NAME } from "@/lib/rpg/meteorDrop";
import { STARRY_NIGHT_BONUS, starryNight } from "@/lib/stargaze";
import { dexGainText } from "../forage/autoToast";
import ConstellationIcon from "../forage/ConstellationIcon";
import { forageStore, useForage } from "../forage/forageStore";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import LevelUpSound from "./LevelUpSound";
import { OddsLink } from "../odds/OddsLayer";
import RpgIcon from "./RpgIcon";
import StarsHud from "./StarsHud";
import s from "./rpg.module.css";
import { MeteorNote, readStarsRecords, saveStarsRecord, StarsDexCard, StarsInfo, StarsPreview } from "./TelescopeExtras";
import x from "./TelescopeExtras.module.css";
import { useRideStopGate } from "../overlay/RideStopDialog";

// 22번 별 보기 언덕의 망원경 (월드에서 망원경 앞 E → portal:open {kind:"telescope"}). 11/16 마을 곳곳·캠핑장·바닷가 망원경도 같은 창 (game/scopes)
// 사냥터 로비에 있던 "별자리 잇기"를 여기서 한다. 판 시작·결과 검증은 사냥터와 같은 /api/rpg/run (game "stars") —
// 시드로 다시 만든 별 계획으로 결과 상한을 검사하고, 판 시작 시각이 진짜 맑은 밤(KST)이면 포인트 ×1.5 (lib/stargaze).
// 망원경 속은 언제나 밤하늘이라 낮에도 할 수 있다.
// 한 별자리를 하나도 놓치지 않고 이으면 결과의 완성 목록을 서버가 검사해 도감 "별자리" 칸에 등록한다 (희귀 = 어려움 이상, 전설 = 맑은 밤 판).

type Phase = "intro" | "starting" | "playing" | "paused" | "submitting" | "result";
type Run = { ticket: string; difficulty: Difficulty; starry: boolean; totalMs: number };
type Outcome = {
  result: RunResult;
  aborted: boolean;
  reward?: RunReward;
  error?: string;
};

const LS_DIFF = "tomb.stars.diff";

function readDiff(): Difficulty {
  try {
    const v = localStorage.getItem(LS_DIFF);
    if (v && (DIFFICULTIES as readonly string[]).includes(v)) return v as Difficulty;
  } catch {
    /* 저장소를 못 쓰면 기본값 */
  }
  return "easy";
}

export default function Telescope({ onClose }: { onClose: () => void }) {
  // 11/22 탈것에 탄 채 [시작] → 이 창 대신 가운데 알림 (펫이면 [내리고 시작하기])
  const { rideStop, gate } = useRideStopGate(onClose);
  const [diff, setDiff] = useState<Difficulty>(readDiff);
  // 터치 기기는 키 대신 탭 안내
  const coarse = useMediaQuery("(pointer: coarse)");
  const [phase, setPhase] = useState<Phase>("intro");
  const [notice, setNotice] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [starry, setStarry] = useState(() => starryNight(Date.now()));
  const [records, setRecords] = useState(readStarsRecords);
  const run = useRef<Run | null>(null);
  const [hudInfo, setHudInfo] = useState({ starry: false, totalMs: 0 });
  const phaseRef = useRef<Phase>("intro");
  phaseRef.current = phase;
  // 별자리 도감 (이미 있는 별자리는 판 중 "도감 등록!"을 띄우지 않는다)
  const { state: forage } = useForage();
  const dex = forage?.dex;
  // 판정을 넓혀 주는 DEX(장비 포함)와 EXP 감소를 보는 레벨 — 레벨은 판정과 상관없다
  const [stat, setStat] = useState<{ dex: number; level: number } | null>(null);
  // 11/20 유성우 오라 천장 진행 (캐릭터 저장 mt — 서버 응답마다 새로. undefined = 아직 모름)
  const [mt, setMt] = useState<CharacterState["mt"] | null | undefined>(undefined);

  useEffect(() => {
    void forageStore.refresh();
    rpgApi
      .view()
      .then((v) => {
        setStat({ dex: v.derived.stats.dex, level: v.character.level });
        setMt(v.character.mt ?? null);
      })
      .catch(() => {
        /* 못 받으면 내 DEX 줄만 빠진다 */
      });
  }, []);

  useBlockingLayer(phase === "playing" || phase === "submitting");

  // 맑은 밤인지 1분마다 다시 (날씨는 2시간 블록, 밤은 KST 시각)
  useEffect(() => {
    const t = setInterval(() => setStarry(starryNight(Date.now())), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_DIFF, diff);
    } catch {
      /* 무시 */
    }
  }, [diff]);

  // 판 도중 창이 내려가면 판을 포기로 끝낸다
  useEffect(
    () => () => {
      if (phaseRef.current === "playing" || phaseRef.current === "paused") bridge.emit("rpg:quit");
    },
    [],
  );

  useEffect(() => {
    if (phase !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      pause();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function pause() {
    bridge.emit("rpg:pause", { paused: true });
    setPhase("paused");
  }

  function resume() {
    bridge.emit("rpg:pause", { paused: false });
    setPhase("playing");
  }

  async function start() {
    // 11/16 탈것에 탄 채로는 못 한다 (lib/rideGate). 의자·벤치면 일어나서
    if (gate("별자리 잇기를 할", { label: "내리고 시작하기", run: () => void start() })) {
      setNotice(null);
      return;
    }
    setPhase("starting");
    setNotice(null);
    try {
      const res = await rpgApi.start("stars", diff, undefined, STARS_PLAN_VER);
      const c = res.view.character;
      setStat({ dex: res.view.derived.stats.dex, level: c.level });
      setMt(c.mt ?? null);
      // 맑은 밤은 서버가 판 시작 시각으로 정한다 (옛 서버면 없으므로 시계로)
      const runStarry = res.starry ?? starryNight(Date.now());
      run.current = { ticket: res.ticket, difficulty: diff, starry: runStarry, totalMs: res.timeLimitSec * 1000 };
      setHudInfo({ starry: runStarry, totalMs: res.timeLimitSec * 1000 });
      setOutcome(null);
      setStarry(starryNight(Date.now()));
      setPhase("playing");
      bridge.emit("rpg:play", {
        game: "stars",
        difficulty: diff,
        seed: res.seed,
        timeLimitSec: res.timeLimitSec,
        level: c.level,
        derived: res.view.derived,
        skills: c.skills,
        hotbar: c.hotbar,
        potions: c.potions,
        equip: c.equip,
        ...(c.dp?.gd ? { gd: c.dp.gd } : {}),
        starry: runStarry,
        sky: res.sky ?? { starry: runStarry },
        starsKnown: Object.keys(dex ?? {}).filter((id) => id.startsWith("c_")),
      });
    } catch (e) {
      setNotice(errorMessage(e));
      setPhase(outcome ? "result" : "intro");
    }
  }

  useBridgeEvent("rpg:ended", ({ result, aborted }) => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    setPhase("submitting");
    rpgApi
      .finish(r.ticket, result)
      .then((res) => {
        setOutcome({ result, aborted, reward: res.reward });
        setMt(res.view.character.mt ?? null);
        void meStore.refresh();
        if (res.reward.constellations?.length) void forageStore.refresh();
        // 이 기기의 최근 기록 (끝까지 본 판만)
        if (!aborted && result.game === "stars") {
          saveStarsRecord({
            at: Date.now(),
            diff: r.difficulty,
            perfect: result.perfect,
            good: result.good,
            miss: result.miss,
            points: res.reward.points,
            night: !!res.reward.nightBonus,
            cons: res.reward.constellations?.length ?? 0,
          });
          setRecords(readStarsRecords());
        }
      })
      .catch((e) => setOutcome({ result, aborted, error: errorMessage(e) }))
      .finally(() => setPhase("result"));
  });

  if (phase === "playing" || phase === "paused" || phase === "submitting") {
    return (
      <>
        <StarsHud onPause={pause} totalMs={hudInfo.totalMs} starry={hudInfo.starry} />
        {phase === "submitting" && (
          <div className={s.submitting} role="status">
            별자리를 정리하는 중…
          </div>
        )}
        {phase === "paused" && (
          <Dialog kind="confirm" title="잠깐 멈춤" onClose={resume}>
            <div className={s.result}>
              <p>멈춘 동안 별은 움직이지 않아요. 2분 넘게 멈추면 결과를 받을 수 없어요.</p>
              <div className={s.buttons}>
                <button type="button" className={cx(ui.button, ui.primary)} onClick={resume}>
                  계속하기
                </button>
                <button
                  type="button"
                  className={cx(ui.button, ui.danger)}
                  onClick={() => {
                    bridge.emit("rpg:pause", { paused: false });
                    setPhase("playing");
                    bridge.emit("rpg:quit");
                  }}
                >
                  그만 보기
                </button>
              </div>
            </div>
          </Dialog>
        )}
      </>
    );
  }

  if (rideStop) return rideStop;

  if (phase === "result" && outcome) {
    const r = outcome.reward;
    const all = outcome.result.game === "stars" ? outcome.result.perfect + outcome.result.good + outcome.result.miss : 0;
    const clean = outcome.result.game === "stars" && all > 0 && outcome.result.miss === 0;
    return (
      <Dialog title="별자리 잇기 결과" onClose={onClose}>
        {/* 결과 · 기록이 창 높이를 채우고 버튼 줄은 창 아래에 붙는다 */}
        <div className={s.resultFill}>
          <div className={s.result}>
            <p className={s.resultBig}>{outcome.aborted ? "중간에 망원경에서 눈을 뗐어요" : clean ? "모든 별을 이었어요!" : "밤하늘이 흘러갔어요"}</p>
            {outcome.error ? (
              <p className={ui.error}>{outcome.error}</p>
            ) : r ? (
              <>
                <div className={s.rewards}>
                  {r.exp > 0 && (
                    <div>
                      <strong>+{r.exp.toLocaleString("ko-KR")}</strong>EXP
                    </div>
                  )}
                  <div>
                    <strong>+{r.points}</strong>포인트
                  </div>
                  <div>
                    <strong>{r.score.toLocaleString("ko-KR")}</strong>점수
                  </div>
                </div>
                {r.nightBonus && <p className={s.levelUp}>맑은 밤이라 포인트를 {STARRY_NIGHT_BONUS}배 받았어요!</p>}
                {r.meteor && (
                  <p className={x.meteorWin} role="status">
                    별똥별 부스러기가 떨어졌어요! 전설 <b>「{METEOR_ITEM_NAME}」</b>를 영구로 받았어요. 가방 [꾸미기]에서 입을 수 있어요.
                  </p>
                )}
                <ResultConstellations reward={r} />
                <MeteorNote mt={mt} />
                {r.capped && (
                  <p className={ui.hint}>
                    오늘 받을 수 있는 포인트 한도에 닿아서 {r.pointsRaw}P 중 {r.points}P만 받았어요.
                  </p>
                )}
                {r.levelsGained > 0 && (
                  <p className={s.levelUp} role="status">
                    레벨 업! Lv.{r.newLevel}
                    <LevelUpSound level={r.newLevel} />
                  </p>
                )}
                {r.drops.length > 0 && (
                  <div className={s.drops}>
                    {r.drops.map((d, i) => {
                      const def = potionById(d.id);
                      if (!def) return null;
                      return (
                        <span key={i} className={s.drop}>
                          <RpgIcon art={def.art} size={32} />
                          {def.name}
                          {d.qty > 1 && ` ×${d.qty}`}
                        </span>
                      );
                    })}
                  </div>
                )}
              </>
            ) : null}
          </div>
          <div className={s.resultGrow}>
            <StarsInfo records={records} />
          </div>
          {notice && <p className={s.notice}>{notice}</p>}
          <div className={cx(s.buttons, s.resultDock)}>
            <button type="button" className={cx(ui.button, ui.primary, s.start)} onClick={() => void start()}>
              한 번 더 보기
            </button>
            <button type="button" className={cx(ui.button, ui.quiet)} onClick={onClose}>
              망원경에서 물러나기
            </button>
          </div>
        </div>
      </Dialog>
    );
  }

  const G = GAMES.stars;
  const win = starWindows(diff, stat?.dex ?? 0);
  return (
    <Dialog title="망원경" onClose={onClose}>
      <div className={s.lobby}>
        <p>
          <b>{G.name}</b> {G.desc}
        </p>
        <p className={s.meta}>
          망원경 속은 늘 밤하늘이라 낮에도 볼 수 있어요. 북서쪽 언덕 말고도 마을 곳곳과 캠핑장, 바닷가에 망원경이 있어요. 지도에 망원경 그림으로 보여요. 한 대에 한 사람씩 볼 수 있어요. {coarse ? G.howTouch : G.how}
        </p>
        <p className={starry ? s.levelUp : ui.hint} role="status">
          {starry
            ? `지금은 진짜 맑은 밤이에요. 포인트를 ${STARRY_NIGHT_BONUS}배 받아요!`
            : `한국 시간 저녁 7시 반부터 새벽 5시 사이에 하늘이 맑으면 포인트를 ${STARRY_NIGHT_BONUS}배 받아요.`}
        </p>
        <section className={s.section} aria-labelledby="stars-diff">
          <h3 id="stars-diff" className={s.sectionTitle}>
            별이 얼마나 빠를까요
          </h3>
          <div className={s.diffs} role="radiogroup" aria-labelledby="stars-diff">
            {DIFFICULTIES.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={diff === d} className={s.card} onClick={() => setDiff(d)}>
                <span className={s.cardName}>{DIFFS[d].name}</span>
                <span className={s.meta}>
                  {STAR_REC_DEX[d] ? `권장 DEX ${STAR_REC_DEX[d]}+` : "누구나"}
                  <br />
                  최대 {starry ? Math.round(STARS_POINTS[d] * STARRY_NIGHT_BONUS) : STARS_POINTS[d]}P
                </span>
              </button>
            ))}
          </div>
          <p className={s.meta}>
            {stat ? `내 DEX ${stat.dex} 기준으로 ` : ""}고리와 별의 차이가 ±{win[0]}ms 안이면 &apos;완벽&apos;, ±{win[1]}ms 안이면 &apos;좋아&apos;예요. DEX가 높을수록 이 범위가
            넓어져요. DEX {STAR_DEX_MAX}이면 가장 넓어요. 레벨은 판정과 상관없어요. 성적이 좋으면 가끔 물약도 받아요.{" "}
            <OddsLink section="stars" label="물약 확률 보기" />
          </p>
        </section>
        <div className={s.buttons}>
          <button type="button" className={cx(ui.button, ui.primary)} disabled={phase === "starting"} onClick={() => void start()}>
            {phase === "starting" ? "초점 맞추는 중…" : "망원경 들여다보기"}
          </button>
          <button type="button" className={cx(ui.button, ui.quiet)} onClick={onClose}>
            물러나기
          </button>
        </div>
        <p className={s.notice} role="status">
          {notice}
        </p>
        <StarsPreview starry={starry} />
        <MeteorNote mt={mt} />
        <StarsDexCard dex={dex} starry={starry} />
        <StarsInfo records={records} />
      </div>
    </Dialog>
  );
}

/** 결과: 이번 판에 완성한 별자리 (처음이면 "도감 등록!", 완벽으로만 이었으면 표시) */
function ResultConstellations({ reward }: { reward: RunReward }) {
  const list = reward.constellations ?? [];
  if (!list.length) return <p className={ui.hint}>이번 판에는 끝까지 이은 별자리가 없어요. 한 별자리의 별을 하나도 놓치지 않으면 도감에 등록돼요.</p>;
  const fresh = list.filter((c) => c.isNew).length;
  const later = list.filter((c) => c.later).length;
  return (
    <div className={x.cons}>
      <p className={x.consHead}>
        완성한 별자리 <b>{list.length}</b>
        {fresh > 0 && <span className={x.fresh}> · 새로 등록 {fresh}</span>}
      </p>
      {reward.dexReward && (
        <p className={x.fresh} style={{ margin: 0, whiteSpace: "normal" }}>
          {dexGainText(reward.dexReward)}
        </p>
      )}
      {later > 0 && (
        <p className={ui.hint}>
          한 판에 새로 등록되는 별자리는 {STARS_NEW_PER_RUN}개까지예요. 넘친 {later}개는 다음 판에 다시 이으면 등록돼요.
        </p>
      )}
      <ul className={x.consList}>
        {list.map((c, i) => {
          const def = constellationById(c.id);
          if (!def) return null;
          return (
            <li key={`${c.id}${i}`} data-rarity={def.rarity}>
              <ConstellationIcon con={def} known size={36} />
              <span>
                <b>{def.name}</b>
                <small>
                  {def.shape}
                  {c.perfect ? " · 완벽" : ""}
                </small>
              </span>
              {c.isNew && <em className={x.fresh}>도감 등록!</em>}
              {c.later && <em className={x.later}>다음 판에</em>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
