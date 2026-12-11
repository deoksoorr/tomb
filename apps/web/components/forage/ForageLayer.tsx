"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cookApi } from "@/lib/cooking/client";
import type { FishWater } from "@tomb/protocol";
import { bridge, type ForageUse } from "@/game/bridge";
import { meadowTone } from "@/game/rpg/meadowLayout";
import type { TimePhase } from "@/lib/ambience";
import { errorMessage } from "@/lib/api";
import { BAG_WIDEN_HINT, gatherNodeById, GRADE_LABEL, gradedPrice, isOpenSeaSpecies, NODE_LABEL, RARITY_LABEL, speciesById, type NpcId } from "@/lib/forage/catalog";
import { openSeaFishById } from "@/lib/yacht/openSeaFish";
import { openSeaSpotOf } from "@/lib/yacht/openSeaGuide";
import { forageApi, type DexPeer } from "@/lib/forage/client";
import { BUG_DIFFICULTY } from "@/lib/forage/rules";
import type { CatchResult, SunkenCatch } from "@/lib/forage/types";
import { meStore } from "@/lib/hooks/useMe";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { showToast } from "@/lib/hooks/useToasts";
import { rideGateAlert } from "@/lib/rideStop";
import { derive } from "@/lib/rpg/formulas";
import type { BugsResult, RpgPlay, RunResult } from "@/lib/rpg/types";
import RunHud from "../rpg/RunHud";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ItemIcon from "../ui/ItemIcon";
import ui from "../ui/ui.module.css";
import DexDialog from "./DexDialog";
import { noteDexGain, toastAutoCatch } from "./autoToast";
import FishingPanel from "./FishingPanel";
import WorkPanel from "./WorkPanel";
import { forageStore } from "./forageStore";
import NpcShop from "./NpcShop";
import WharfBoard from "./WharfBoard";
import s from "./forage.module.css";

// 4·32·51번 낚시·채집·판매·도감 UI의 뿌리 (GameShell이 게임이 뜨면 붙인다).
// 게임(game/world/forage)이 forage:use로 "낚시 자리에 앉음 / NPC 앞 / 채집 지점"을 알려 주면 해당 창을 연다.
//  - 낚시: FishingPanel (서버 티켓으로 던지고 감는다)
//  - 채집: 게이지 (머리 위 막대는 게임이 그린다) → 서버가 시간을 확인하고 가방·도감에 넣는다
//  - 곤충 수풀: 옛 사냥터 "벌레 잡기"를 마을 들판 그림으로 (rpg:play theme meadow, 한국 시각 낮·노을·밤) → 결과를 서버가 시드로 검사,
//    끝나면 결과 카드(잡은 수·황금·최고 콤보·점수 + 챙긴 곤충)
//  - NPC: 판매 창 / 도감: forage:dex (HUD 버튼·메뉴·가방)

type Gather = { ticket: string; node: string; kind: string; endsAt: number; ms: number };
type Insect = { ticket: string; node: string; seed: number; timeLimitSec: number };
/** 곤충 채집 결과 카드. items가 null이면 아직 서버 답을 기다리는 중 */
type InsectDone = { result: BugsResult; aborted: boolean; items: CatchResult[] | null; message?: string; points?: number };
/** 잡은 것 카드. cosmetic이면 물에 빠진 꾸미기 (11/28 기간제 — days) */
/** big = 12/11 큰 어군 위에서 낚음 (낚은 그때 요트 자리 — 낚음 카드 「큰 어군」 표시) */
type Card = { item: CatchResult; more: number; cosmetic?: SunkenCatch; big?: boolean };

/** 12/5 들어온 뒤 이만큼 낚시 자리로 되살아나지 않으면 남은 자동 세션을 끈다 (폰: 마을 화면 → 서버 맵 따라가기 → 장면 만들기까지) */
const LEFTOVER_STOP_MS = 25_000;

const NEUTRAL = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
const NO_EQUIP = { weapon: null, armor: null, head: null, acc1: null, acc2: null };

/** 곤충 미니게임 판 (능력치 영향 없음 — 서버 BUG_STATS와 같다). phase: 서버가 잰 한국 시각 시간대 (옛 서버면 없음) */
function insectPlay(seed: number, timeLimitSec: number, night: boolean, phase?: TimePhase): RpgPlay {
  return {
    game: "bugs",
    difficulty: BUG_DIFFICULTY,
    seed,
    timeLimitSec,
    level: 1,
    derived: derive(1, NEUTRAL, NO_EQUIP),
    skills: {},
    hotbar: [],
    potions: {},
    equip: NO_EQUIP,
    theme: "meadow",
    night,
    tone: meadowTone(phase, night),
  };
}

export default function ForageLayer() {
  const [fishing, setFishing] = useState<{ spot: string; water: FishWater } | null>(null);
  /** 11/30 자동 채집 일터 자리 (protocol workZones) */
  const [work, setWork] = useState<string | null>(null);
  const [npc, setNpc] = useState<NpcId | null>(null);
  /** 11/15 버스 정류장 마당 의뢰 게시판 (수집 의뢰판만 — NPC 창의 [의뢰] 칸과 같은 QuestBoard) */
  const [board, setBoard] = useState(false);
  const [dex, setDex] = useState<{ accountId?: string; peer?: DexPeer; name?: string | null; cook?: string } | null>(null);
  const [gather, setGather] = useState<Gather | null>(null);
  const [insect, setInsect] = useState<Insect | null>(null);
  const [paused, setPaused] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [insectDone, setInsectDone] = useState<InsectDone | null>(null);
  const closeInsectDone = useCallback(() => setInsectDone(null), []);
  const cardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  /** 12/5 들어온 직전 남은 자동 세션 끄기 (낚시·일터 자리에 앉으면 그 창이 대신 맡는다) */
  const leftover = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 남은 세션을 낚시 창이 이어받을지 (들어오고 처음 앉은 낚시 자리만) */
  const [adopt, setAdopt] = useState(false);
  const takeLeftover = () => {
    if (!leftover.current) return false;
    clearTimeout(leftover.current);
    leftover.current = null;
    return true;
  };

  // 처음: 내 가방·도감·피어 있는 지점
  useEffect(() => {
    void forageStore.refresh();
    // 12/1 걸린 요리 버프 (이동 속도 버프 등 — 게임에 sticky로 알린다, lib/cooking/client)
    void cookApi.state().catch(() => {});
    // 지난번에 자동 낚시를 켠 채 떠났으면 접속해 있던 동안 낚은 것을 정산하고 끈다.
    // 12/5 바로 끄지 않고 잠깐 기다린다: 새로고침·앱 전환 뒤 그 낚시 자리(좌대)로 되살아나면 낚시 창이 이어받는다 (FishingPanel adopt).
    // 예전엔 여기서 바로 꺼서 폰에서 앱을 다녀올 때마다 좌대 자동 낚시가 꺼졌다 (접속 기록 「직접 끔」). 서버는 접속해 있던 시간만 센다
    leftover.current = setTimeout(() => {
      leftover.current = null;
      forageApi
        .autoStop()
        .then((r) => {
          if (!r.items.length && !r.gear.length && !r.raftGear?.length) return;
          forageStore.set(r.state);
          // 꾸미기를 받았으면 내 정보도 새로 (toastAutoCatch → refreshCosmetics)
          toastAutoCatch(r);
        })
        .catch(() => {
          // 다음 입장 때 다시
        });
    }, LEFTOVER_STOP_MS);
    return () => {
      if (leftover.current) clearTimeout(leftover.current);
      leftover.current = null;
      forageStore.stop();
    };
  }, []);

  function showCard(items: CatchResult[]) {
    if (!items.length) return;
    // 새로 등록·기록 경신을 앞에
    const sorted = [...items].sort((a, b) => Number(b.isNew) - Number(a.isNew) || Number(b.record) - Number(a.record));
    if (cardTimer.current) clearTimeout(cardTimer.current);
    setCard({ item: sorted[0], more: items.length - 1, ...(openSeaSpotOf(bridge.last("yacht:state")) === "big" ? { big: true } : {}) });
    cardTimer.current = setTimeout(() => setCard(null), 3_200);
  }

  async function startGather(node: string) {
    if (busy.current || gather || insect) return;
    // 11/16 곤충 채집은 따로 장면(미니게임)으로 간다 → 탈것에 탄 채로는 못 한다 (lib/rideGate)
    // 11/22 아래 토스트 대신 가운데 알림 (펫이면 [내리고 채집하기] — 내린 뒤 그 자리에서 다시 채집)
    if (gatherNodeById(node)?.kind === "bug" && rideGateAlert("곤충 채집을 할", { label: "내리고 채집하기", run: () => void startGather(node) })) return;
    busy.current = true;
    try {
      const r = await forageApi.gatherStart(node);
      if (r.mode === "gauge") {
        setGather({ ticket: r.ticket, node, kind: r.kind, ms: r.durationMs, endsAt: performance.now() + r.durationMs + 80 });
        bridge.emit("forage:gauge", { phase: "start", ms: r.durationMs, kind: r.kind, node });
      } else {
        setInsect({ ticket: r.ticket, node, seed: r.seed, timeLimitSec: r.timeLimitSec });
        setInsectDone(null);
        setPaused(false);
        bridge.emit("rpg:play", insectPlay(r.seed, r.timeLimitSec, r.night, r.phase));
      }
    } catch (e) {
      showToast(errorMessage(e));
      // 이미 캤거나 비어 있으면 지점 목록을 새로
      void forageStore.refresh();
    } finally {
      busy.current = false;
    }
  }

  useBridgeEvent("forage:use", (u: ForageUse) => {
    if (u.kind === "fish") {
      setNpc(null);
      setWork(null);
      setAdopt(takeLeftover());
      setFishing({ spot: u.spot, water: u.water });
    } else if (u.kind === "work") {
      setNpc(null);
      setFishing(null);
      // 일터 창은 서자마자 켠다 (켤 때 남은 세션을 서버가 정산한다)
      takeLeftover();
      setWork(u.spot);
    } else if (u.kind === "npc") setNpc(u.npc);
    else if (u.kind === "board") {
      setNpc(null);
      setBoard(true);
    } else void startGather(u.node);
  });
  useBridgeEvent("forage:left", () => setFishing(null));
  useBridgeEvent("work:left", () => setWork(null));
  // 11/27 낚시 자리를 떠나는 길(집·사냥터·분양 마을 들어감, 맵·채널 옮기기, 버스)에서는 바로 일어나 끈다 — 창이 닫히며 자동 낚시도 정산하고 끝난다.
  // 서버도 그 길마다 따로 끈다 (lib/forage/autoSpot). 망원경(stay)처럼 자리에 남는 장면은 그대로
  const leaveFishing = () => {
    bridge.emit("forage:leave");
    setFishing(null);
    // 11/30 일터 자리도 같은 길에서 물러난다 (창이 닫히며 자동 채집도 정산하고 끝난다 — 서버도 따로 끈다)
    bridge.emit("work:leave");
    setWork(null);
  };
  useBridgeEvent("scene:changed", ({ scene, stay }) => {
    if (scene !== "world" && !stay) leaveFishing();
  });
  useBridgeEvent("map:changed", leaveFishing);
  useBridgeEvent("channel:leave", leaveFishing);
  useBridgeEvent("bus:state", ({ riding }) => {
    if (riding) leaveFishing();
  });
  useBridgeEvent("forage:dex", (d) => setDex(d));

  // 게이지가 다 차면 서버에 낸다
  useEffect(() => {
    if (!gather) return;
    const t = setTimeout(() => {
      forageApi
        .gatherFinish(gather.ticket)
        .then((r) => {
          forageStore.set(r.state);
          noteDexGain(r.dex);
          bridge.emit("forage:gauge", { phase: "end", ok: true, node: gather.node });
          for (const it of r.items.slice(0, 3)) bridge.emit("forage:pop", { itemId: it.id });
          showCard(r.items);
        })
        .catch((e) => {
          bridge.emit("forage:gauge", { phase: "end", ok: false, node: gather.node });
          showToast(errorMessage(e));
        })
        .finally(() => setGather(null));
    }, Math.max(0, gather.endsAt - performance.now()));
    return () => clearTimeout(t);
  }, [gather]);

  function cancelGather() {
    if (!gather) return;
    bridge.emit("forage:gauge", { phase: "end", ok: false, node: gather.node });
    setGather(null);
  }

  // 곤충 미니게임이 끝나면 결과를 낸다
  useBridgeEvent("rpg:ended", ({ result, aborted }: { result: RunResult; aborted: boolean }) => {
    const run = insect;
    if (!run || result.game !== "bugs") return;
    setInsect(null);
    setPaused(false);
    setInsectDone({ result, aborted, items: null });
    forageApi
      .gatherFinish(run.ticket, result)
      .then((r) => {
        forageStore.set(r.state);
        noteDexGain(r.dex);
        for (const it of r.items.slice(0, 3)) bridge.emit("forage:pop", { itemId: it.id });
        setInsectDone((d) => (d ? { ...d, items: r.items, points: r.points, message: r.items.length ? undefined : (r.message ?? "곤충이 모두 날아갔어요.") } : d));
        if (r.points) void meStore.refresh();
      })
      .catch((e) => {
        setInsectDone(null);
        showToast(errorMessage(e));
        void forageStore.refresh();
      });
  });

  return (
    <>
      {fishing && (
        <FishingPanel
          key={fishing.spot}
          spot={fishing.spot}
          water={fishing.water}
          adopt={adopt}
          onCatch={(r) => showCard([r])}
          onSunken={(c) => {
            // 꾸미기가 늘었다 → 내 정보는 낚시 창이 새로 받는다 (autoToast refreshCosmetics — 직접·자동 모두)
            if (cardTimer.current) clearTimeout(cardTimer.current);
            setCard({ item: { id: c.id, size: 0, kept: true, isNew: false, record: false }, more: 0, cosmetic: c });
            cardTimer.current = setTimeout(() => setCard(null), 5_000);
          }}
          onLeave={() => bridge.emit("forage:leave")}
        />
      )}
      {work && <WorkPanel key={work} spot={work} onLeave={() => bridge.emit("work:leave")} />}
      {gather && <GatherDock gather={gather} onCancel={cancelGather} />}
      {insect && (
        <>
          <RunHud
            game="bugs"
            hotbar={[]}
            title="곤충 채집"
            look="meadow"
            totalMs={insect.timeLimitSec * 1000}
            onPause={() => {
              bridge.emit("rpg:pause", { paused: true });
              setPaused(true);
            }}
          />
          {paused && (
            <Dialog kind="confirm"
              title="잠깐 멈춤"
              onClose={() => {
                bridge.emit("rpg:pause", { paused: false });
                setPaused(false);
              }}
            >
              <p className={ui.hint}>다섯 마리를 잡을 때마다 한 마리씩 가방에 챙겨요. 3마리까지 챙길 수 있어요. 금빛 곤충은 희귀종이에요. 벌과 낙엽은 건드리지 마세요.</p>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className={cx(ui.button, ui.primary)}
                  onClick={() => {
                    bridge.emit("rpg:pause", { paused: false });
                    setPaused(false);
                  }}
                >
                  계속하기
                </button>
                <button
                  type="button"
                  className={cx(ui.button, ui.danger)}
                  onClick={() => {
                    bridge.emit("rpg:pause", { paused: false });
                    setPaused(false);
                    bridge.emit("rpg:quit");
                  }}
                >
                  그만하기
                </button>
              </div>
            </Dialog>
          )}
        </>
      )}
      {card && <CatchCard card={card} />}
      {insectDone && <InsectResultCard done={insectDone} onClose={closeInsectDone} />}
      {npc && <NpcShop npcId={npc} onClose={() => setNpc(null)} />}
      {board && <WharfBoard onClose={() => setBoard(false)} />}
      {dex && <DexDialog key={dex.cook ?? ""} accountId={dex.accountId} peer={dex.peer} name={dex.name} cook={dex.cook} onClose={() => setDex(null)} />}
    </>
  );
}

function GatherDock({ gather, onCancel }: { gather: Gather; onCancel: () => void }) {
  useBlockingLayer(true);
  const [k, setK] = useState(0);
  // 터치 기기는 Esc가 없어 버튼 글자에서 키를 뺀다
  const coarse = useMediaQuery("(pointer: coarse)");
  useEffect(() => {
    let raf = 0;
    const start = gather.endsAt - gather.ms - 80;
    const tick = () => {
      setK(Math.min(1, (performance.now() - start) / gather.ms));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [gather, onCancel]);
  const n = gatherNodeById(gather.node);
  const verb = n?.kind === "ore" ? "광석 캐는 중…" : n?.kind === "dig" ? "땅 파는 중…" : n?.kind === "clam" ? "갯벌 캐는 중…" : "약초 캐는 중…";
  return (
    // data-forage-dock: 폰 바닷가 과자 칸(GullSnacks)이 채집 창이 떠 있는 동안 비켜난다
    <div className={s.dock} role="region" aria-label={n ? NODE_LABEL[n.kind] : "채집"} data-forage-dock="">
      <p className={s.status} role="status">
        {verb}
      </p>
      <div className={s.track} data-kind="gauge" role="meter" aria-label="채집 진행" aria-valuenow={Math.round(k * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${k * 100}%` }} />
      </div>
      <div className={s.actions}>
        <button type="button" className={cx(ui.button, ui.quiet)} style={{ flex: 1 }} onClick={onCancel}>
          {coarse ? "그만두기" : "그만두기 (Esc)"}
        </button>
      </div>
    </div>
  );
}

/** 곤충 채집 결과 카드: 잡은 수·황금·최고 콤보·점수, 서버가 답하면 챙긴 곤충. 다 받으면 잠시 뒤 저절로 닫힌다 */
function InsectResultCard({ done, onClose }: { done: InsectDone; onClose: () => void }) {
  const { result, aborted, items, message, points } = done;
  useEffect(() => {
    if (!items) return;
    const t = setTimeout(onClose, 7_000);
    return () => clearTimeout(t);
  }, [items, onClose]);
  const stats: [string, number][] = [
    ["잡은 수", result.caught + result.golden],
    ["황금", result.golden],
    ["최고 콤보", result.maxCombo],
  ];
  return (
    <div className={s.insectResult} role="status" aria-live="polite">
      <p className={s.insectResultHead}>{aborted ? "채집을 멈췄어요" : "채집 끝!"}</p>
      <div className={s.insectScore}>
        {result.score}
        <small>점</small>
      </div>
      <dl className={s.insectStats}>
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {items === null ? (
        <p className={s.insectNote}>가방에 챙기는 중…</p>
      ) : items.length ? (
        <ul className={s.insectItems} aria-label="챙긴 곤충">
          {items.map((it, i) => {
            const sp = speciesById(it.id);
            return (
              <li key={`${it.id}-${i}`}>
                <ItemIcon itemId={it.id} size={32} />
                <span>
                  {sp?.name ?? it.id}
                  {it.isNew && <em className={s.badgeNew}> NEW</em>}
                  {!it.kept && <em> (가방이 가득 차 놓아줌)</em>}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={s.insectNote}>{message}</p>
      )}
      {items !== null && points !== undefined && (
        <p className={s.insectNote}>{points > 0 ? `포인트 +${points}P` : result.caught + result.golden > 0 ? "오늘 곤충 채집 포인트는 다 받았어요. 곤충은 그대로 챙겨요." : null}</p>
      )}
      <button type="button" className={cx(ui.button, ui.primary)} onClick={onClose}>
        확인
      </button>
    </div>
  );
}

function CatchCard({ card }: { card: Card }) {
  const { item, more, cosmetic, big } = card;
  if (cosmetic)
    return (
      <div className={s.catchCard} role="status" aria-live="polite">
        <ItemIcon itemId={cosmetic.id} size={48} />
        <div className={s.catchMeta}>
          <strong>{cosmetic.name}</strong>
          <span className={s.badgeNew}>{cosmetic.days ? `반짝! 꾸미기 ${cosmetic.days}일 획득${cosmetic.ext ? " (기간 더함)" : ""}` : "반짝! 꾸미기를 건졌어요"}</span>
          <span>가방 [꾸미기]에서 입을 수 있어요</span>
        </div>
      </div>
    );
  const sp = speciesById(item.id);
  if (!sp) return null;
  // 11/22 직접 낚은 대물·월척 (값은 등급 배수)
  const grade = item.grade ?? 0;
  // 12/11 먼바다 물고기면 「먼바다」, 큰 어군 위에서 낚았거나 큰 어군 전용 물고기면 「큰 어군」 (운영자 「어군에서 낚시를 해야 할 의미를」)
  const sea = isOpenSeaSpecies(sp);
  const bigTag = sea && (big || !!openSeaFishById(sp.id)?.bigOnly);
  return (
    <div className={s.catchCard} role="status" aria-live="polite">
      <ItemIcon itemId={sp.id} size={48} />
      <div className={s.catchMeta}>
        {(grade > 0 || sea) && (
          <span className={s.catchTags}>
            {grade > 0 && (
              <span className={s.catchGrade} data-grade={grade}>
                {GRADE_LABEL[grade]}!
              </span>
            )}
            {sea && <span className={s.catchSea}>먼바다</span>}
            {bigTag && (
              <span className={s.catchSea} data-big="">
                큰 어군
              </span>
            )}
          </span>
        )}
        <strong>
          {sp.name}
          {item.size > 0 && ` ${(item.size / 10).toFixed(1)}cm`}
        </strong>
        <span className={s.stars}>
          {"★".repeat(sp.rarity)}
          {/* 11/22 대물·월척이면 희귀도 글자(「보통」 등)는 빼고 별만 — 「월척! … 보통」처럼 등급과 헷갈린다 */}
          {"☆".repeat(5 - sp.rarity)} {grade > 0 ? "" : `${RARITY_LABEL[sp.rarity]} `}· {gradedPrice(sp, grade)}P
        </span>
        {item.isNew && <span className={s.badgeNew}>도감에 새로 등록!</span>}
        {item.record && <span className={s.badgeNew}>가장 큰 기록을 새로 세웠어요!</span>}
        {!item.kept && <span>가방이 가득 차서 놓아줬어요 (도감에는 남아요). {BAG_WIDEN_HINT}</span>}
        {more > 0 && <span>외 {more}개</span>}
      </div>
    </div>
  );
}
