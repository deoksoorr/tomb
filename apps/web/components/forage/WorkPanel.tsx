"use client";

import { useEffect, useRef, useState } from "react";
import { WORK_BAG_FULL_MSG, workSpotById, workZoneOfSpot } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { onBackgroundChange } from "@/lib/background";
import { AUTO_HIT_SLACK_MS, AUTO_SYNC_MS, autoGatherChipText, autoGatherEndText, autoSessionGot } from "@/lib/forage/auto";
import { forageApi } from "@/lib/forage/client";
import type { AutoFishResponse, AutoFishStatus } from "@/lib/forage/types";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { showToast } from "@/lib/hooks/useToasts";
import { tabHidden } from "@/lib/hooks/visibleAgain";
import { TopLeftItem } from "../overlay/TopLeftCluster";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { toastAutoCatch } from "./autoToast";
import { forageStore } from "./forageStore";
import s from "./forage.module.css";

// 11/30 자동 채집 일터 창 (protocol workZones — 일터 자리에 선 동안). 자리는 자동 채집만이라 서자마자 켠다 (운영자 시안 승인 — 창은 상태·끄기만).
// 정산·신호는 자동 낚시와 같은 기계 (lib/forage/auto · service — 30초마다 한 번 AUTO_CATCH_CHANCE(12/1 35%), 접속해 있던 시간만, 한 번에 자동 하나).
// 가방이 가득 차면 서버가 끝낸다(ended "full") → 알림 + 게임이 일터 밖으로 내보낸다 (work:eject).
// 11/30 터치 화면(폰·태블릿)은 자동 낚시와 같은 왼쪽 위 칩 한 줄 [● 자동 채집 중 3개][끄기] — 화면 아래 창이 텃밭 아랫줄을 가렸다 (운영자).
// 11/30 운영자 「설명 다 자동 낚시처럼 없애」: 제목 · 상태 한 줄(「자동 채집 중 N개」) · [자동 채집 끄기] · 끝 알림만. 규칙·조작 안내 줄은 없다.
// 11/30 운영자: N은 이번 자리에서 켠 세션에서 캔 수 (새 자리에서 켜면 0부터 — 하루 합계(today)가 아니다).

/** 자리에 선 뒤 서버 좌석이 잡히고 실시간 위치가 앵커로 붙을 때까지 기다렸다 켠다 */
const START_DELAY_MS = 500;
const START_RETRY_MS = 1_500;

export default function WorkPanel({ spot, onLeave }: { spot: string; onLeave: () => void }) {
  const coarse = useMediaQuery("(pointer: coarse)");
  // 데스크톱은 창이 키를 받는다(방향키·Esc = 물러나기). 터치는 칩 한 줄이라 막지 않는다 — 조이스틱으로 걸으면 자리에서 물러나며 꺼진다 (11/30 터치 확인: 막으면 조이스틱이 안 먹었다)
  useBlockingLayer(!coarse);
  const zone = workZoneOfSpot(spot);
  const ws = workSpotById(spot);
  const [auto, setAuto] = useState<AutoFishStatus | null>(null);
  const autoRef = useRef<AutoFishStatus | null>(null);
  /** 이번 세션에서 캔 수 (켤 때 0 — 켜는 응답에 딸려 온 앞 세션 정산분은 세지 않는다) */
  const got = useRef(0);
  const [count, setCount] = useState(0);
  const ended = useRef(false);

  /** 서버 응답 반영 (켜짐·정산·끝남). start = 켜는 응답 (세션 수를 0부터 — 딸려 온 앞 세션 정산분은 안 센다) */
  function apply(r: AutoFishResponse, start = false) {
    forageStore.set(r.state);
    toastAutoCatch(r);
    got.current = autoSessionGot(got.current, r, start);
    setCount(got.current);
    // 찾았다! — 머리 위로 띄우고(반짝) 두 팔 번쩍 (환호)
    if (!start && r.items.length) {
      bridge.emit("forage:pop", { itemId: r.items[0].id, sparkle: true });
      bridge.emit("input:act", { kind: "cheer" });
    }
    autoRef.current = r.auto;
    setAuto(r.auto);
    if (r.ended === "full") {
      ended.current = true;
      autoRef.current = null;
      showToast(WORK_BAG_FULL_MSG, 5_000);
      bridge.emit("work:eject");
      return;
    }
    // 서버가 끝냈다 (자리 떠남·채널·맵 — lib/forage/autoSpot)
    if (!r.auto && r.ended) {
      ended.current = true;
      showToast(autoGatherEndText(got.current));
      onLeave();
    }
  }

  // 서자마자 켠다 (실시간 위치가 아직 앵커가 아니면 한 번 더)
  useEffect(() => {
    let alive = true;
    const start = (retry: boolean) =>
      forageApi
        .autoStart(spot, bridge.last("net:status")?.channel ?? null)
        .then((r) => {
          if (!alive) return void forageApi.autoStop().catch(() => undefined);
          apply(r, true);
        })
        .catch((e) => {
          if (!alive) return;
          if (retry && e instanceof ApiRequestError && e.code === "NOT_AT_SPOT") {
            setTimeout(() => alive && void start(false), START_RETRY_MS);
            return;
          }
          const text = errorMessage(e);
          showToast(text);
          // 가방이 가득이면 일터 밖으로, 나머지는 자리에서 물러난다
          if (e instanceof ApiRequestError && e.code === "BAG_FULL") bridge.emit("work:eject");
          else onLeave();
        });
    const t = setTimeout(() => void start(true), START_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // 자리마다 한 번 (key = spot)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sync = () =>
    forageApi
      .autoSync()
      .then((r) => apply(r))
      .catch(() => {
        // 다음 주기에 다시
      });

  // 걸리는 순간 바로 정산 (자동 낚시와 같다 — 서버가 알려 준 다음 걸리는 때 바로 뒤)
  useEffect(() => {
    if (!auto || auto.hitInMs == null) return;
    const t = setTimeout(() => {
      if (!tabHidden()) void sync();
    }, Math.max(1_000, auto.hitInMs + AUTO_HIT_SLACK_MS));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  // 앞에 있는 동안 AUTO_SYNC_MS마다, 뒤로 갔다 돌아오면 바로.
  // 12/17 운영자: 자동 낚시와 같은 규칙 — 창 닫기는 「닫힘 후보」로만 (새로고침이면 20초 안에 다시 붙어 이어 감, 안 돌아오면 서버가 마지막 신호까지만 치고 끈다).
  // 최소화·다른 탭·화면 보호기와 연결 끊김은 끄지 않는다 (다시 붙으면 이어 가고 끊긴 동안은 최대 10분만)
  const on = auto !== null;
  useEffect(() => {
    if (!on) return;
    let hiddenSince = tabHidden() ? Date.now() : 0;
    const timer = setInterval(() => {
      if (!tabHidden()) void sync();
    }, AUTO_SYNC_MS);
    const offBg = onBackgroundChange((bg) => {
      if (bg) hiddenSince = Date.now();
      else if (hiddenSince) {
        hiddenSince = 0;
        void sync();
      }
    });
    const onHide = (e: PageTransitionEvent) => {
      if (!e.persisted && autoRef.current) forageApi.autoClosingBeacon();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      clearInterval(timer);
      offBg();
      window.removeEventListener("pagehide", onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  // 창이 닫히면(움직임·끄기·장면 떠남) 끄고 정산 — 이미 서버가 끝냈으면(가방 가득) 묻지 않는다
  useEffect(
    () => () => {
      if (!autoRef.current || ended.current) return;
      autoRef.current = null;
      forageApi
        .autoStop()
        .then((r) => {
          forageStore.set(r.state);
          toastAutoCatch(r);
          showToast(autoGatherEndText(autoSessionGot(got.current, r)));
        })
        .catch(() => {
          // 다음에 들어오면 ForageLayer가 정산한다
        });
    },
    [],
  );

  // 키: Esc·방향키 = 물러나기, Enter = 채팅 (월드 키는 막혀 있다)
  useEffect(() => {
    const typing = () => {
      const el = document.activeElement;
      return el instanceof HTMLElement && el.matches("input, textarea, select, [contenteditable]");
    };
    const down = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || typing()) return;
      if (e.code === "Enter" || e.code === "NumpadEnter") {
        e.preventDefault();
        bridge.emit("chat:prefill", { text: "" });
        return;
      }
      if (["Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) {
        e.preventDefault();
        onLeave();
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  });

  if (!zone || !ws) return null;
  const chip = auto ? autoGatherChipText(count) : null;
  const title = `${zone.title} ${ws.n}번 자리`;
  if (coarse)
    return (
      <TopLeftItem kind="fish">
        <div className={s.autoChip} role="region" aria-label={`자동 채집 · ${title}`}>
          <div className={s.autoChipMain} role="status" aria-live="polite" style={{ cursor: "default" }}>
            <span className={s.autoDot} aria-hidden="true" />
            <b>자동 채집</b>
            <span className={s.autoCount}>{chip ? chip.count : "…"}</span>
          </div>
          <button type="button" className={s.autoChipStop} onClick={onLeave} aria-label="자동 채집 끄기">
            끄기
          </button>
        </div>
      </TopLeftItem>
    );
  return (
    <div className={cx(s.dock, s.dockAuto)} role="region" aria-label="자동 채집" data-forage-dock="">
      <div className={s.dockHead}>
        <strong>{title}</strong>
      </div>
      <p className={s.autoLine} role="status" aria-live="polite">
        {chip ? (
          <>
            <span className={s.autoDot} aria-hidden="true" />
            <b>{chip.head}</b>
            <span className={s.autoCount}>{chip.count}</span>
          </>
        ) : (
          "\u00a0"
        )}
      </p>
      <button type="button" className={cx(ui.button, ui.primary)} onClick={onLeave}>
        자동 채집 끄기
      </button>
    </div>
  );
}
