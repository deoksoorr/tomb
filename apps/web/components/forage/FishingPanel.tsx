"use client";

import { useEffect, useRef, useState } from "react";
import { isYachtSeatId, SEA_TIDE_OUT_MSG, type FishWater } from "@tomb/protocol";
import { bridge, type ForageRodPhase } from "@/game/bridge";
import { errorMessage } from "@/lib/api";
import { onBackgroundChange } from "@/lib/background";
import { yachtFishBonusText } from "@/lib/yacht/captain";
import { OPEN_SEA_SPOT_TEXT, openSeaAutoOnText, openSeaAutoTip, openSeaSpotOf, openSeaSpotOfAuto, type OpenSeaSpot } from "@/lib/yacht/openSeaGuide";
import { AUTO_HIT_SLACK_MS, AUTO_SYNC_MS, autoChipText, autoEndText, autoSessionGot, autoTip, fishPanelOf, RAFT_AUTO_ONLY_MSG, RAFT_SPEED_TEXT } from "@/lib/forage/auto";
import { BAG_MAX, BAG_WIDEN_HINT, bagCount, GRADE_LABEL, speciesById, WATER_LABEL } from "@/lib/forage/catalog";
import { forageApi } from "@/lib/forage/client";
import { sunkenText } from "@/lib/forage/sunken";
import type { AutoFishResponse, AutoFishStatus, CastResponse, CatchResult, SunkenCatch } from "@/lib/forage/types";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { showToast } from "@/lib/hooks/useToasts";
import { tabHidden } from "@/lib/hooks/visibleAgain";
import { toUi } from "@/lib/uiScale";
import { TopLeftItem } from "../overlay/TopLeftCluster";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { noteDexGain, refreshCosmetics, toastAutoCatch } from "./autoToast";
import { forageStore, useForage } from "./forageStore";
import s from "./forage.module.css";

// 낚시 창 (낚시 자리에 앉아 있는 동안 화면 아래). 여는 동안 월드 키 입력을 막고 이 창이 조작을 맡는다.
//  ready → (Space/E/버튼) 던지기 → 기다림(가끔 톡톡 — 속임수) → 입질! → (제때 누르면) 챔질 → 줄다리기 → 잡았다/놓쳤다
// 줄다리기: 누르고 있으면 감기(진행↑, 장력↑), 떼면 장력이 풀린다. 물고기가 당길 때(꾹!) 계속 감으면 장력이 빨리 올라 끊어진다.
// 무엇이 걸렸는지는 서버만 안다 (끝내면 알려 준다). 진행 속도의 상한 = 서버가 준 reelMs (그보다 빨리 끝낼 수 없다).

type Phase = "ready" | "casting" | "wait" | "bite" | "reel" | "sending" | "done";
type Tone = "hot" | "good" | "bad" | undefined;

// 11/19 Enter는 낚시 키에서 뺐다 — 낚시 중에도 늘 채팅 (입질이 오면 채팅창을 닫고 Space·E로)
const KEYS = new Set(["Space", "KeyE", "KeyJ"]);
/** 12/11 조이스틱을 이만큼 넘게 밀면 일어난다 (살짝 닿은 건 무시) */
const JOY_STAND = 0.5;
/** 장력이 이 위로 올라가면 줄이 끊어진다 */
const SNAP_AT = 1;
/** 손을 놓고 이만큼 지나면 물고기가 도망간다 */
/** 12/10 이미 받은 자동 낚시 다시 켜기 (forage:autoOn at — 창이 다시 열려도 두 번 켜지 않게) */
let autoOnTaken = 0;

// 11/15 낚시 난이도 살짝 올림: 느슨한 줄 3.2초 → 2.8초, 챔질 창 0.8 → 0.7, 당김·물고기 힘 조금 세게
const SLACK_MS = 2_800;

export default function FishingPanel({
  spot,
  water,
  onCatch,
  onSunken,
  onLeave,
  adopt = false,
}: {
  spot: string;
  water: FishWater;
  /** 12/5 들어오고 처음 앉은 자리: 지난 화면에서 켜 둔 자동 낚시가 남아 있으면 같은 자리면 이어받고, 다른 자리면 정산하고 끈다 (ForageLayer) */
  adopt?: boolean;
  onCatch: (r: CatchResult) => void;
  /** 물에 빠진 꾸미기를 건졌을 때 (11/28 기간제) */
  onSunken: (c: SunkenCatch) => void;
  onLeave: () => void;
}) {
  useBlockingLayer(true);
  /** 12/10 요트 낚시 자리 (갑판·키 자리 — 배가 움직이면 자동 낚시가 잠깐 멈췄다가 멈추면 이어진다: game/sea/yacht/SeaYachtSail) */
  const onYacht = isYachtSeatId(spot);
  const { state } = useForage();
  // 11/28 좌대 자리는 자동 낚시만 (운영자): 찌 던지기 단추·안내를 빼고, Space·E는 안내 알림만 (서버도 막는다 — lib/forage/service castLine)
  const panel = fishPanelOf(spot);
  // 12/10 요트 갑판 낚시 자리에서 배가 나가 있으면 「낚시 · 먼바다」(연안 항해는 「낚시 · 앞바다」), 정박 중이면 물 이름 그대로
  const yst = useBridgeValue("yacht:state");
  const waterName = spot.startsWith("f_y") && yst?.ph ? (yst.mode === "open" ? "먼바다" : "앞바다") : WATER_LABEL[water];
  // 12/10 요트 갑판 낚시 보너스 한 줄 (선장 「선장 보너스: 입질 +15% · 희귀 +10%」, 손님은 「함께 낚시 +10%」만 — lib/yacht/captain). 먼바다 = 어장 위에 닻
  const yachtBonus = spot.startsWith("f_y") && yst ? yachtFishBonusText({ own: yst.own && !yst.dinghy, n: yst.n, open: yst.mode === "open" && !!yst.anc && !!yst.ground }) : "";
  // 12/11 운영자 「어군에서 낚시를 해야 할 의미를」: 먼바다에 멈춘 자리 (어군 밖 · 어군 위 · 큰 어군) — 낚시 창 맨 위 한 줄 (아래 seaSpot)
  const liveSeaSpot = onYacht ? openSeaSpotOf(yst) : null;
  const raftOnly = !panel.cast;
  const [phase, setPhase] = useState<Phase>("ready");
  const [msg, setMsg] = useState<{ text: string; tone?: Tone }>({ text: raftOnly ? "자동 낚시를 켜 보세요" : "찌를 던져 보세요" });
  const [view, setView] = useState({ progress: 0, tension: 0, surge: false });
  const phaseRef = useRef<Phase>("ready");
  const cast = useRef<(CastResponse & { biteAt: number; hookUntil: number; nibbleAt: number }) | null>(null);
  const holding = useRef(false);
  const reel = useRef({ progress: 0, tension: 0, last: 0, slackSince: 0, surgeUntil: 0, nextSurge: 0, sentAt: 0 });
  const raf = useRef(0);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 자동 낚시: 상태(서버가 준 값)와 다음 찌 올리기 예상 시각(performance.now 기준, 보이는 동안 표시용)
  const [auto, setAuto] = useState<AutoFishStatus | null>(null);
  // 12/5 이어받기(adopt) 확인 중엔 켜기를 잠깐 막는다
  const [autoBusy, setAutoBusy] = useState(adopt);
  const autoRef = useRef<AutoFishStatus | null>(null);
  /** 11/28 이번에 켠 자동 낚시로 낚은 수 (끝날 때 「자동 낚시 끝. N마리 낚았어요.」) — 정산 응답마다 더한다 */
  const autoCaught = useRef(0);
  /** 11/30 칩·작은 창의 「자동 낚시 중 N마리」 = 이번 세션에서 낚은 수 (운영자: 새 자리에서 켜면 0부터 — 하루 합계가 아니다) */
  const [sessionCaught, setSessionCaught] = useState(0);
  const [nextAt, setNextAt] = useState(0);
  const [clock, setClock] = useState(0);
  // 11/22 터치 화면(폰·태블릿): 자동 낚시가 도는 동안 창을 접어 왼쪽 위 칩 한 줄로 (눌러 펼치면 지금 창, [접기]로 다시)
  const [unfold, setUnfold] = useState(false);
  // 자동 낚시 중이면 서버 세션이 정한 자리 (어군 세션 os — 없으면 어군 밖), 아니면 지금 배 자리
  const seaSpot: OpenSeaSpot | null = auto && liveSeaSpot ? (openSeaSpotOfAuto(auto.os) ?? "off") : liveSeaSpot;

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const rod = (phase: ForageRodPhase, tension?: number) => bridge.emit("forage:rod", { phase, tension });

  /** 결과 보내기 (ok=false면 놓침 처리만) */
  function finish(ok: boolean, text: string, tone: Tone, rodPhase: ForageRodPhase) {
    const c = cast.current;
    cast.current = null;
    holding.current = false;
    rod(rodPhase);
    setMsg({ text, tone });
    go("sending");
    const done = () => {
      go("done");
      doneTimer.current = setTimeout(() => {
        if (phaseRef.current !== "done") return;
        go("ready");
        rod("idle");
        setMsg({ text: "한 번 더 던져 볼까요?" });
      }, 1_400);
    };
    if (!c) return done();
    forageApi
      .reel(c.ticket, ok)
      .then((r) => {
        forageStore.set(r.state);
        noteDexGain(r.dex);
        // 11/28 꾸미기를 건졌으면 가방 [꾸미기]가 바로 바뀌게 내 정보를 새로
        refreshCosmetics(r);
        if (r.gear) {
          // 물고기 대신 물에 빠진 꾸미기 (아주 드물게, 11/28 기간제). 다 영구로 가졌으면 대신 받은 희귀 물고기(result)
          const text = sunkenText(r.gear, (id) => speciesById(id)?.name ?? id);
          setMsg({ text, tone: "hot" });
          showToast(text, 6_000);
          if (r.gear.kept) {
            bridge.emit("forage:pop", { itemId: r.gear.id, sparkle: true });
            onSunken(r.gear);
          } else if (r.result) {
            bridge.emit("forage:pop", { itemId: r.result.id, sparkle: true });
            onCatch(r.result);
          }
          return;
        }
        if (r.result) {
          onCatch(r.result);
          bridge.emit("forage:pop", { itemId: r.result.id, ...(r.result.grade ? { sparkle: true } : {}) });
          // 11/22 직접 낚은 대물·월척
          if (r.result.grade) setMsg({ text: `${GRADE_LABEL[r.result.grade]}! ${speciesById(r.result.id)?.name ?? ""}`, tone: "hot" });
        }
      })
      .catch((e) => setMsg({ text: errorMessage(e), tone: "bad" }))
      .finally(done);
  }

  function throwLine() {
    if (phaseRef.current !== "ready" && phaseRef.current !== "done") return;
    if (doneTimer.current) clearTimeout(doneTimer.current);
    go("casting");
    setMsg({ text: "휙—" });
    rod("cast");
    forageApi
      .cast(spot)
      .then((c) => {
        const now = performance.now();
        cast.current = { ...c, biteAt: now + c.biteInMs, hookUntil: now + c.biteInMs + c.hookMs * 0.7, nibbleAt: now + 1_500 + Math.random() * 2_500 };
        go("wait");
        rod("wait");
        setMsg({ text: "기다리는 중… 찌가 쑥 들어가면 당기세요" });
      })
      .catch((e) => {
        go("ready");
        rod("idle");
        setMsg({ text: errorMessage(e), tone: "bad" });
      });
  }

  /** 누름 (키 down / 버튼 down) */
  function press() {
    if (autoRef.current) return;
    if (raftOnly) return void showToast(RAFT_AUTO_ONLY_MSG);
    const p = phaseRef.current;
    if (p === "ready" || p === "done") return throwLine();
    if (p === "wait") return finish(false, "너무 일찍 당겼어요. 물고기가 놀라 도망갔어요", "bad", "escape");
    if (p === "bite") {
      const r = reel.current;
      const now = performance.now();
      r.progress = 0.08;
      r.tension = 0.25;
      r.last = now;
      r.slackSince = 0;
      r.surgeUntil = 0;
      r.nextSurge = now + 900 + Math.random() * 900;
      holding.current = true;
      go("reel");
      rod("reel", r.tension);
      setMsg({ text: "감아요! 물고기가 당기면 잠깐 놓아 주세요", tone: "good" });
      return;
    }
    if (p === "reel") holding.current = true;
  }
  function release() {
    holding.current = false;
  }

  /** 서버 응답 반영 (켜짐·꺼짐·정산). 11/28 알림은 늘 짧은 한 줄 (autoToast) */
  function applyAuto(r: AutoFishResponse) {
    const wasOn = autoRef.current !== null;
    forageStore.set(r.state);
    toastAutoCatch(r);
    autoCaught.current = autoSessionGot(autoCaught.current, r);
    setSessionCaught(autoCaught.current);
    if (wasOn && !r.auto) showToast(autoEndText(autoCaught.current));
    const won = r.gear.find((g) => g.kept);
    if (won) {
      bridge.emit("forage:pop", { itemId: won.id, sparkle: true });
      onSunken(won);
    } else for (const it of r.items.slice(0, 3)) bridge.emit("forage:pop", { itemId: it.id });
    autoRef.current = r.auto;
    // 12/10 자동 낚시 켠 자리 (요트 4시간 자동 귀항 뒤 정박한 갑판에서 이어 켤지 — game/sea/yacht/SeaYachtSail)
    bridge.emit("forage:auto", { spot: r.auto ? r.auto.spot : null });
    setAuto(r.auto);
    if (r.auto?.nextInMs != null) {
      const now = performance.now();
      setClock(now);
      setNextAt(now + r.auto.nextInMs);
    }
    if (!r.auto) {
      rod("idle");
      go("ready");
      // 11/22 6시간 제한을 없애 시간으로 끝나는 일은 없다 (물때·끄기만)
      if (r.ended === "tide") setMsg({ text: SEA_TIDE_OUT_MSG });
      else setMsg({ text: raftOnly ? `자동 낚시를 껐어요. ${RAFT_AUTO_ONLY_MSG}` : "자동 낚시를 껐어요. 찌를 던져 보세요" });
    }
  }

  function toggleAuto() {
    if (autoBusy) return;
    const p = phaseRef.current;
    if (!autoRef.current && p !== "ready" && p !== "done") return;
    setAutoBusy(true);
    if (autoRef.current) {
      forageApi
        .autoStop()
        .then((r) => applyAuto(r))
        .catch((e) => {
          // 접어 둔 칩에서 껐다가 안 됐으면 창을 펼쳐 까닭을 보여 준다
          setUnfold(true);
          setMsg({ text: errorMessage(e), tone: "bad" });
        })
        .finally(() => setAutoBusy(false));
      return;
    }
    if (doneTimer.current) clearTimeout(doneTimer.current);
    rod("cast");
    forageApi
      .autoStart(spot, bridge.last("net:status")?.channel ?? null)
      .then((r) => {
        applyAuto(r);
        autoCaught.current = 0;
        setSessionCaught(0);
        if (!r.auto) return;
        go("ready");
        rod("wait");
        setMsg({ text: onYacht ? "자동 낚시 중… 배가 움직이면 잠깐 멈추고, 멈추면 다시 이어져요" : "자동 낚시 중… 움직이거나 일어나면 꺼져요", tone: "good" });
        // 터치 화면은 칩으로, 데스크톱은 작은 창으로 바로 접히니 같은 안내를 토스트로 한 번 (11/22 데스크톱도)
        setUnfold(false);
        // 12/11 운영자 「먼바다에서 자동 낚시 들어가면 그 효과도 적어 줘야」: 먼바다 갑판이면 켠 자리 효과 (어군 밖 · 먼바다 물고기 · 속도)
        const os = onYacht && openSeaSpotOf(bridge.last("yacht:state")) ? (openSeaSpotOfAuto(r.auto.os) ?? "off") : null;
        showToast(os ? openSeaAutoOnText(os, !!window.matchMedia?.("(pointer: coarse)").matches) : onYacht ? "자동 낚시를 켰어요. 배가 움직이면 잠깐 멈추고, 멈추면 다시 이어져요" : "자동 낚시를 켰어요. 움직이거나 일어나면 꺼져요");
      })
      .catch((e) => {
        rod("idle");
        setMsg({ text: errorMessage(e), tone: "bad" });
      })
      .finally(() => setAutoBusy(false));
  }

  // 12/10 요트 닻을 다시 내렸다: 그 자리에 앉아 있던 사람은 자동 낚시를 저절로 다시 켠다 (game/sea/yacht/SeaYachtSail)
  useBridgeEvent("forage:autoOn", ({ spot: s, at }) => {
    if (at) autoOnTaken = at;
    if (s === spot && !autoRef.current) toggleAuto();
  });
  // 12/10 운영자 「멈추면 바로 이어서」: 창이 열리는 중에 온 다시 켜기(방금 보낸 것)는 열리자마자 받는다 (예전엔 0.7초 기다려 보냈다)
  useEffect(() => {
    const l = bridge.last("forage:autoOn");
    if (!l?.at || l.at === autoOnTaken || l.spot !== spot || performance.now() - l.at > 2_500) return;
    autoOnTaken = l.at;
    if (!autoRef.current) toggleAuto();
    // 처음 열릴 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 12/5 새로고침·앱 전환 뒤 같은 자리로 되살아났다: 켜 둔 자동 낚시를 이어받는다 (예전엔 들어오자마자 꺼서 폰 좌대 낚시가 앱을 다녀올 때마다 꺼졌다)
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!adopt) return;
    forageApi
      .autoSync()
      .then((r) => {
        // 이어받기 전에 창이 닫혔다 (일어남·장면 떠남) → 남은 세션은 끈다 (닫힐 때 끄는 것은 이어받은 뒤에만 — 아래 정리)
        if (!mounted.current) {
          if (r.auto) void forageApi.autoStop().catch(() => undefined);
          return;
        }
        if (r.auto && r.auto.spot === spot) {
          applyAuto(r);
          go("ready");
          rod("wait");
          setUnfold(false);
          setMsg({ text: onYacht ? "자동 낚시 중… 배가 움직이면 잠깐 멈추고, 멈추면 다시 이어져요" : "자동 낚시 중… 움직이거나 일어나면 꺼져요", tone: "good" });
          return;
        }
        forageStore.set(r.state);
        toastAutoCatch(r);
        // 다른 자리에서 켜 둔 것: 정산하고 끈다
        if (r.auto)
          return forageApi
            .autoStop()
            .then((x) => {
              forageStore.set(x.state);
              toastAutoCatch(x);
            })
            .catch(() => undefined);
      })
      .catch(() => {
        // 이어받지 못했다 — [자동 낚시 켜기]로 다시 (켤 때 남은 세션은 서버가 정산한다)
      })
      .finally(() => mounted.current && setAutoBusy(false));
    // 처음 한 번만 (applyAuto는 ref·setter만 쓴다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 정산 한 번 (실패하면 다음 주기에 다시) */
  function syncAuto() {
    return forageApi
      .autoSync()
      .then((r) => applyAuto(r))
      .catch(() => {
        // 다음 주기에 다시
      });
  }

  // 11/27 걸리는 순간 정산 (운영자 「자동 낚시로 잡으면 일어나야 갱신되는 게 아니라 실시간으로」): 서버가 알려 준 다음 걸리는 찌(hitInMs) 바로 뒤에 한 번 →
  // 가방·도감·포인트(도감 보상)·좌대 코디가 앉아 있는 동안 바로 바뀐다. 요청은 걸린 수만큼 (응답마다 다음 때를 새로 받는다). 숨은 탭은 돌아올 때 정산
  useEffect(() => {
    // 11/28 일반 자리도 똑같이: 다음 걸리는 찌가 3분(AUTO_SYNC_MS) 넘게 남아도 그때 맞춰 부른다 (예전엔 3분 주기 정산에 맡겨 최대 3분 늦게 보였다)
    if (!auto || auto.hitInMs == null) return;
    const t = setTimeout(() => {
      if (!tabHidden()) void syncAuto();
    }, Math.max(1_000, auto.hitInMs + AUTO_HIT_SLACK_MS));
    return () => clearTimeout(t);
    // syncAuto는 ref·setter만 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  // 자동 낚시 정산: 앞에 있는 동안 AUTO_SYNC_MS마다(걸리는 찌가 멀 때의 대비), 뒤로 갔다가(숨긴 탭·다른 창을 보는 중) 돌아오면 바로.
  // 뒤로 간 동안은 부르지 않는다 (서버가 접속 시간으로 센다 — 그동안은 머무르기 기록이 접속 신호)
  const autoOn = auto !== null;
  useEffect(() => {
    if (!autoOn) return;
    let hiddenSince = tabHidden() ? Date.now() : 0;
    const sync = () => syncAuto();
    const timer = setInterval(() => {
      if (!tabHidden()) void sync();
    }, AUTO_SYNC_MS);
    const tick = setInterval(() => setClock(performance.now()), 5_000);
    const offBg = onBackgroundChange((bg) => {
      if (bg) hiddenSince = Date.now();
      else if (hiddenSince) {
        hiddenSince = 0;
        void sync();
      }
    });
    // 12/17 운영자: 창 닫기는 「닫힘 후보」로만 표시 (새로고침이면 유예 20초 안에 다시 붙어 이어 간다 — 12/5 이어받기). 안 돌아오면 서버가 마지막 신호까지만 치고 끈다.
    // 최소화·다른 탭·화면 보호기(숨김 — pagehide 아님·bfcache persisted)와 연결 끊김은 끄지 않는다: 다시 붙으면 이어 가고 끊긴 동안은 서버가 최대 10분만 친다
    const onHide = (e: PageTransitionEvent) => {
      if (!e.persisted && autoRef.current) forageApi.autoClosingBeacon();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      clearInterval(timer);
      clearInterval(tick);
      offBg();
      window.removeEventListener("pagehide", onHide);
    };
    // applyAuto는 ref·setter만 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOn]);

  // 창이 닫히면(움직임·일어남·배 젓기·장면 떠남) 자동 낚시를 끄고 그때까지 낚은 것을 정산한다
  useEffect(
    () => () => {
      if (!autoRef.current) return;
      autoRef.current = null;
      bridge.emit("forage:auto", { spot: null });
      forageApi
        .autoStop()
        .then((r) => {
          forageStore.set(r.state);
          toastAutoCatch(r);
          showToast(autoEndText(autoSessionGot(autoCaught.current, r)));
        })
        .catch(() => {
          // 다음에 들어오면 ForageLayer가 정산한다
        });
    },
    [],
  );

  // 키보드 (월드 키는 막혀 있다)
  useEffect(() => {
    // 11/16 채팅 입력칸에 쓰는 중이면 낚시 키로 받지 않는다 (Space·E·WASD가 찌 던지기·일어나기로 새던 것)
    const typing = () => {
      const el = document.activeElement;
      return el instanceof HTMLElement && el.matches("input, textarea, select, [contenteditable]");
    };
    const down = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || typing()) return;
      // 11/19 Enter는 자동이든 손 낚시든, 어느 단계든 늘 채팅 입력칸을 연다 (예전엔 손 낚시에서 Enter가 낚시 키라 채팅을 못 했다)
      if (e.code === "Enter" || e.code === "NumpadEnter") {
        e.preventDefault();
        bridge.emit("chat:prefill", { text: "" });
        return;
      }
      if (e.code === "Escape" || e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyW" || e.code === "KeyA" || e.code === "KeyS" || e.code === "KeyD") {
        // 줄다리기 중에는 실수로 일어나지 않게 Esc만
        if (phaseRef.current === "reel" && e.code !== "Escape") return;
        e.preventDefault();
        onLeave();
        // 11/26 배에 같이 탔으면 방향키 한 번에 낚시를 거두고 바로 내린다 (게임이 듣는다 — 혼자 탄 배·땅에서는 아무 일 없다)
        if (e.code !== "Escape") bridge.emit("boat:moveOff");
        return;
      }
      if (!KEYS.has(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      press();
    };
    const up = (e: KeyboardEvent) => {
      if (KEYS.has(e.code) && !typing()) release();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  });

  // 12/11 운영자: 폰 조이스틱도 방향키와 같은 규칙 — 밀면 「이동하면 일어나요」대로 일어난다 (줄다리기 중엔 그대로 · 한 번 밀 때 한 번)
  const stickLeft = useRef(false);
  useBridgeEvent("input:joystick", ({ x, y }) => {
    const m = Math.hypot(x, y);
    if (m < 0.2) stickLeft.current = false;
    if (stickLeft.current || m < JOY_STAND || phaseRef.current === "reel" || document.querySelector("dialog[open]")) return;
    stickLeft.current = true;
    onLeave();
    bridge.emit("boat:moveOff");
  });

  // 진행 루프: 입질 시각·속임수 톡톡·챔질 창·줄다리기
  useEffect(() => {
    const tick = () => {
      raf.current = requestAnimationFrame(tick);
      const now = performance.now();
      const p = phaseRef.current;
      const c = cast.current;
      if (p === "wait" && c) {
        if (now >= c.biteAt) {
          go("bite");
          rod("bite");
          setMsg({ text: "입질! 지금 당겨요!", tone: "hot" });
        } else if (now >= c.nibbleAt && c.biteAt - now > 900) {
          c.nibbleAt = now + 2_000 + Math.random() * 3_000;
          rod("nibble");
          setTimeout(() => phaseRef.current === "wait" && rod("wait"), 450);
        }
      } else if (p === "bite" && c && now > c.hookUntil) {
        finish(false, "놓쳤어요… 조금 더 빨리 당겨 봐요", "bad", "escape");
      } else if (p === "reel" && c) {
        const r = reel.current;
        const dt = Math.min(0.1, (now - r.last) / 1000);
        r.last = now;
        const power = c.power;
        if (now >= r.nextSurge && now >= r.surgeUntil) {
          r.surgeUntil = now + 500 + power * 120;
          r.nextSurge = r.surgeUntil + 900 + Math.random() * (1_800 - power * 150);
        }
        const surge = now < r.surgeUntil;
        if (holding.current) {
          r.progress += (dt * 1000) / c.reelMs - (surge ? dt * (0.06 + 0.03 * power) : 0);
          r.tension += dt * (0.25 + 0.09 * power) * (surge ? 2.8 : 1);
          r.slackSince = 0;
        } else {
          r.tension -= dt * 0.75;
          r.progress -= dt * 0.015 * power;
          r.slackSince ||= now;
        }
        r.progress = Math.max(0, Math.min(1, r.progress));
        r.tension = Math.max(0, r.tension);
        if (now - r.sentAt > 90) {
          r.sentAt = now;
          rod("reel", Math.min(1, r.tension));
          setView({ progress: r.progress, tension: Math.min(1, r.tension), surge });
        }
        if (r.tension >= SNAP_AT) finish(false, "툭… 줄이 끊어졌어요. 물고기가 당길 땐 놓아 주세요", "bad", "snap");
        else if (r.slackSince && now - r.slackSince > SLACK_MS) finish(false, "줄이 너무 느슨해서 물고기가 빠져나갔어요", "bad", "escape");
        else if (r.progress >= 1) finish(true, "잡았다!", "good", "catch");
      }
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // finish·rod는 ref만 쓰는 함수라 매 렌더 새로 만들어져도 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 11/27 펼친 낚시 창 위 끝을 --fish-dock-clear(화면 아래에서 px, 문서 루트)로 알린다 → 좌대 연장 칸(components/camp/RaftRenew)이
  // 폰·좁은 화면에서 창을 가리지 않고 그 위에 뜬다 (TopLeftCluster --tl-bottom과 같은 방식)
  const [dockEl, setDockEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!dockEl) return;
    const root = document.documentElement;
    const put = () => {
      const r = dockEl.getBoundingClientRect();
      if (r.height > 0) root.style.setProperty("--fish-dock-clear", `${Math.ceil(toUi(window.innerHeight - r.top))}px`);
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(dockEl);
    window.addEventListener("resize", put);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", put);
      root.style.removeProperty("--fish-dock-clear");
    };
  }, [dockEl]);

  // 창이 닫히면 낚싯대를 거둔다
  useEffect(
    () => () => {
      if (doneTimer.current) clearTimeout(doneTimer.current);
      bridge.emit("forage:rod", { phase: "idle" });
    },
    [],
  );

  const busy = phase === "casting" || phase === "sending" || autoBusy || auto !== null;
  const label = auto ? "자동 낚시 중" : phase === "bite" ? "지금 당기기!" : phase === "reel" ? "누르고 있으면 감기" : phase === "wait" ? "기다리는 중…" : busy ? "…" : "찌 던지기";
  const caught = state?.today.fish ?? 0;
  // 11/19 가방(물고기·채집물 합)이 가득 차면 자동 낚시는 쉰다 (서버도 넣지 않는다)
  const bagFull = bagCount(state?.bag) >= (state?.bagMax ?? BAG_MAX);
  // 터치 기기(화면 버튼)는 키 대신 위의 큰 버튼으로 던지고 당긴다
  const coarse = useMediaQuery("(pointer: coarse)");
  // 12/11 먼바다 자리 한 줄 (자동 낚시 중에도 — 접힌 폰 칩에는 넣지 않는다)
  const spotLine = seaSpot && (
    <p className={s.seaSpot} data-spot={seaSpot}>
      {OPEN_SEA_SPOT_TEXT[seaSpot].pc}
    </p>
  );

  // 11/22 터치 화면: 자동 낚시 중엔 창 대신 왼쪽 위 칩 한 줄 [● 자동 낚시 중 3마리][끄기] — 왼쪽 위 칩 묶음(TopLeftCluster)의 긴급 의뢰 옆
  if (coarse && auto && !unfold) {
    const chip = autoChipText(sessionCaught, auto.nextInMs == null ? null : nextAt - clock, bagFull, auto.raft ? auto.every : undefined);
    return (
      <TopLeftItem kind="fish">
        <div className={s.autoChip} role="region" aria-label="자동 낚시">
          <button type="button" className={s.autoChipMain} data-full={bagFull || undefined} onClick={() => setUnfold(true)} aria-expanded={false}>
            <span className={s.autoDot} aria-hidden="true" />
            {/* 12/01 칩 줄 한 칸: 「자동 낚시 12마리」만 (속도·쉬는 중 안내는 펼친 창에) */}
            <b>{auto.raft ? (auto.farm ? "양식장 낚시" : "좌대 낚시") : auto.os ? "먼바다 낚시" : "자동 낚시"}</b>
            <span className={s.autoCount}>{chip.count}</span>
            <span className="visually-hidden">, 낚시 창 펼치기</span>
          </button>
          <button type="button" className={s.autoChipStop} onClick={toggleAuto} disabled={autoBusy} aria-label="자동 낚시 끄기">
            끄기
          </button>
        </div>
      </TopLeftItem>
    );
  }

  // 11/22 데스크톱 자동 낚시 중: 안내·다른 단추 없이 제목 · 상태 한 줄 · [자동 낚시 끄기]만 (사용자). 끄면 원래 창으로.
  // 일어나기는 Esc·방향키로 되니 뺐다. 끄기가 안 됐으면 상태 줄에 까닭을
  if (!coarse && auto) {
    const chip = autoChipText(sessionCaught, auto.nextInMs == null ? null : nextAt - clock, bagFull, auto.raft ? auto.every : undefined);
    return (
      <div className={cx(s.dock, s.dockAuto)} role="region" aria-label="자동 낚시">
        <div className={s.dockHead}>
          <strong>낚시 · {waterName}</strong>
        </div>
        {spotLine}
        <p className={s.autoLine} data-full={bagFull || undefined} data-tone={msg.tone === "bad" ? "bad" : undefined} role="status" aria-live="polite">
          {msg.tone === "bad" ? (
            msg.text
          ) : (
            <>
              <span className={s.autoDot} aria-hidden="true" />
              <b>{auto.os && !bagFull ? `자동 낚시 중 · ${RAFT_SPEED_TEXT}` : chip.head}</b>
              <span className={s.autoCount}>{chip.count}</span>
              {chip.next && <span className={s.autoNext}>{chip.next}</span>}
            </>
          )}
        </p>
        {yachtBonus && <p className={s.keys}>{yachtBonus}</p>}
        <button type="button" className={cx(ui.button, ui.primary)} onClick={toggleAuto} disabled={autoBusy}>
          자동 낚시 끄기
        </button>
      </div>
    );
  }

  return (
    // data-forage-dock: 폰 바닷가 과자 칸(GullSnacks)이 낚시 창이 떠 있는 동안 비켜난다
    <div ref={setDockEl} className={s.dock} role="region" aria-label="낚시" data-forage-dock="">
      <div className={s.dockHead}>
        <strong>낚시 · {waterName}</strong>
        <span>오늘 {caught}마리</span>
        {coarse && auto && (
          <button type="button" className={s.dockFold} onClick={() => setUnfold(false)} aria-expanded={true} aria-label="낚시 창 접기">
            접기 ▴
          </button>
        )}
      </div>
      {spotLine}
      <p className={s.status} data-tone={msg.tone} role="status" aria-live="polite">
        {msg.text}
      </p>
      {yachtBonus && <p className={s.keys}>{yachtBonus}</p>}
      {auto && (
        <p className={s.keys} role="status">
          {bagFull
            ? `자동 낚시 중 · 가방이 가득 차서 쉬는 중이에요. ${BAG_WIDEN_HINT}`
            : auto.raft
              ? `${auto.farm ? "양식장" : "좌대"} 자동 낚시 중 · ${RAFT_SPEED_TEXT} · ${sessionCaught}마리`
              : auto.os
                ? `자동 낚시 중 · ${RAFT_SPEED_TEXT} · ${sessionCaught}마리`
                : `자동 낚시 중 · ${sessionCaught}마리`}
        </p>
      )}
      {phase === "reel" && (
        <>
          <div className={s.meter}>
            <span>끌어오기</span>
            <div className={s.track} role="meter" aria-label="끌어오기" aria-valuenow={Math.round(view.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${view.progress * 100}%` }} />
            </div>
          </div>
          <div className={s.meter}>
            <span style={view.surge ? { color: "#ffb070" } : undefined}>{view.surge ? "꾹!" : "장력"}</span>
            <div className={s.track} data-kind="tension" role="meter" aria-label="줄 장력" aria-valuenow={Math.round(view.tension * 100)} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${Math.min(100, view.tension * 100)}%` }} />
            </div>
          </div>
        </>
      )}
      <div className={s.actions}>
        {!raftOnly && (
          <button
            type="button"
            className={cx(ui.button, ui.primary, s.big)}
            data-hot={phase === "bite"}
            disabled={busy || phase === "wait"}
            onPointerDown={(e) => {
              e.preventDefault();
              press();
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onPointerLeave={release}
            onContextMenu={(e) => e.preventDefault()}
          >
            {label}
          </button>
        )}
        <button
          type="button"
          className={cx(ui.button, auto || raftOnly ? ui.primary : ui.quiet, raftOnly && s.big)}
          onClick={toggleAuto}
          disabled={autoBusy || (!auto && phase !== "ready" && phase !== "done")}
          aria-pressed={auto !== null}
          title={liveSeaSpot ? `${openSeaAutoTip()} ${autoTip(water, raftOnly, undefined, onYacht)}` : autoTip(water, raftOnly, undefined, onYacht)}
        >
          {auto ? "자동 낚시 끄기" : "자동 낚시 켜기"}
        </button>
        <button type="button" className={cx(ui.button, ui.quiet)} onClick={onLeave} disabled={phase === "reel"}>
          일어나기
        </button>
      </div>
      {/* 11/22 안내는 조작만 (사용자 — 자동 낚시 규칙은 [자동 낚시 켜기]에 올리면 보이는 글로). 자동 낚시 중(터치 펼친 창)엔 조작 안내도 뺀다 */}
      {/* 11/28 좌대: 던지는 조작 안내 대신 「자동 낚시만」 한 줄 */}
      {!auto && panel.note && <p className={s.keys}>{panel.note}</p>}
      {!auto && !raftOnly && <p className={s.keys}>{coarse ? "큰 버튼으로 던지고 당겨요. 감을 땐 누르고 있어요. [채팅]으로 이야기해요." : "Space나 E로 던지고 당겨요. 감을 땐 누르고 있어요. Enter로 채팅해요. Esc나 방향키로 일어나요."}</p>}
    </div>
  );
}
