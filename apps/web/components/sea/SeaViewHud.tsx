"use client";

import { useEffect, useRef, useState } from "react";
import { bridge, type YachtAct } from "@/game/bridge";
import { isTouchUi } from "@/game/input/keyHint";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { uiScale } from "@/lib/uiScale";
import { cx } from "../ui/cx";
import hc from "../overlay/HudChips.module.css";
import { YachtInviteList, usePatrolLeft } from "../yacht/YachtChip";
import chip from "../yacht/YachtChip.module.css";
import styles from "./SeaViewHud.module.css";
import { type DockBtn, PC_ROW_MAX, pcYachtDock, yachtInviteLabel } from "./yachtDock";

/** 입력칸에서 친 V·Q는 무시해요 */
function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT";
}

const KEY_LABEL: Record<NonNullable<YachtAct["key"]>, string> = { E: "E", Q: "Q", Space: "Space", F: "F", G: "G" };

/** 12/10 PC는 배에 타 있는 동안 늘 요트 버튼 묶음이 뜬다 (RetainHud가 이야기·첫 걸음 목록을 접을 때 같이 본다) */
export function usePcYachtAboard(): boolean {
  const st = useBridgeValue("yacht:state") ?? null;
  const map = useBridgeValue("map:changed")?.map ?? "village";
  const scene = useBridgeValue("scene:changed")?.scene;
  return !isTouchUi() && !!st && map === "sea" && (scene === undefined || scene === "world");
}

/**
 * 11/16 바닷가 바다 보기 버튼: 바다를 볼 수 있는 자리(백사장 벤치·선베드·돗자리·선착장 끝·방파제 끝)에 앉아 있으면
 * 아래 가운데에 「바다 보기」(장면 중이면 「돌아가기」). 키보드 V (관람차 시점 바꾸기와 같은 키). 일어나거나 움직이면 게임이 장면을 끄고 버튼도 숨겨요
 * 12/10 운영자 「선장 조작은 바다 벤치 [바다 보기]처럼 쉽게」: 요트 상황 버튼도 같은 자리·같은 모양 (game/sea/yacht/SeaYachtSail yacht:acts).
 *  키 앞 [연안 출항]·[먼바다 출항] · 항해 중 [키 잡기/놓기]·[낚시하기]·[귀항]·[먼바다로/연안으로] · 트랩 앞 [내리기]. 데스크톱은 단축키(E·Q·Space)를 같이 보여 준다 —
 *  E·Space는 게임이 받고, Q는 여기서 받는다
 */
export default function SeaViewHud() {
  const hud = useBridgeValue("sea:hud");
  const acts0 = useBridgeValue("yacht:acts") ?? null;
  // 12/10 폰: E 동작은 오른쪽 아래 [상호작용] 자리가 그 이름으로 맡는다 (MobileControls) → 여기엔 나머지만 (같은 버튼이 맵 위에 둘 뜨지 않게)
  const touch = isTouchUi();
  // 12/10 PC: 배에 타 있는 동안 칩 행동도 여기 (YachtChip과 같은 조건 — 바닷가 바깥 장면). 낚시 창이 열려 있으면 게임 버튼처럼 숨긴다
  const chipSt = useBridgeValue("yacht:state") ?? null;
  const map = useBridgeValue("map:changed")?.map ?? "village";
  const scene = useBridgeValue("scene:changed")?.scene;
  const [fishing, setFishing] = useState(false);
  useBridgeEvent("forage:use", (u) => setFishing(u.kind === "fish"));
  useBridgeEvent("forage:left", () => setFishing(false));
  useBridgeEvent("map:changed", () => setFishing(false));
  const aboard = !touch && !fishing && chipSt && map === "sea" && (scene === undefined || scene === "world") ? chipSt : null;
  const [more, setMore] = useState(false);
  // 12/13 운영자 어업지도단속선 물대포·조명탄 쿨타임 (남은 초)
  const patrolLeft = usePatrolLeft(aboard?.patrol);
  // 12/10 PC [친구 초대]: 버튼 줄 바로 위에 접속 중인 친구 목록 (칩 목록과 같은 YachtInviteList)
  const [inviting, setInviting] = useState(false);
  let yacht: { acts: DockBtn[]; note?: string } | null;
  if (touch) {
    // 12/11 운영자 「상호작용은 연안이고 가운데 먼바다는 뭔데」: 폰은 맵 위에 요트 버튼·안내 줄을 띄우지 않는다
    //  ([상호작용] 자리 = 주된 행동 · 키 앞 [출항] 펼침 · [키 놓기]는 오른쪽 아래 버튼 무리(MobileControls), 나머지는 왼쪽 위 요트 칩)
    yacht = null;
  } else {
    const d = pcYachtDock(
      aboard,
      acts0,
      () => {
        setInviting(!inviting);
        setMore(false);
      },
      patrolLeft,
    );
    yacht = d.btns.length || d.note ? { acts: d.btns, note: d.note } : null;
  }
  // 한 줄 버튼 수 (화면이 좁아 오른쪽 아래 접속 보너스 창 등에 걸치면 아래 check가 줄인다)
  const [cap, setCap] = useState(PC_ROW_MAX);
  const capRef = useRef(PC_ROW_MAX);
  const capKeyRef = useRef("");
  const over = !touch && !!yacht && yacht.acts.length > cap;
  const row1 = yacht ? (over ? yacht.acts.slice(0, cap - 1) : yacht.acts) : [];
  const row2 = over && yacht ? yacht.acts.slice(cap - 1) : [];
  const moreKey = row2.map((b) => b.id).join();
  // 더보기에 들어가는 버튼이 바뀌면(정박 ↔ 항해 등) 접는다
  const [moreFor, setMoreFor] = useState(moreKey);
  if (moreFor !== moreKey) {
    setMoreFor(moreKey);
    setMore(false);
  }
  const invOpen = inviting && !!aboard && aboard.own && !aboard.atSea && !aboard.ph && aboard.n < aboard.max;
  // 배가 바뀌거나(내렸다 탐) 초대할 수 없게 되면 목록을 접는다
  const invKey = invOpen ? (aboard?.id ?? "") : "";
  const [invFor, setInvFor] = useState(invKey);
  if (invFor !== invKey) {
    setInvFor(invKey);
    if (!invKey) setInviting(false);
  }
  const shown = !!hud;
  const qAct = acts0?.acts.find((a) => a.key === "Q")?.id ?? null;
  const dockRef = useRef<HTMLDivElement>(null);
  const liftRef = useRef(0);
  const [lift, setLift] = useState(0);
  const yachtUp = !!yacht;

  // 12/10 데스크톱: 요트 버튼이 떠 있는 동안 이야기·첫 걸음 목록은 접히지만(RetainHud useYachtFold), 칩을 눌러 다시 펼치면
  // 좁은 화면(2560×1600 배율 등)에서 버튼과 겹친다 → 그때는 버튼 묶음을 펼친 목록 위로 올린다.
  // 버튼이 네 개면 묶음이 넓어 왼쪽 아래 채팅창(·위 [배경][−][+])에 걸친다 → 12/11 운영자 「한쪽으로 쏠려 있다」: 옆으로 밀지 않고(늘 화면 가운데)
  //  채팅창 위로 올린다 (보통은 CSS --lane-floor가 이미 올려 두고, 묶음이 알림 칸 560px보다 넓을 때만 여기서 더)
  useEffect(() => {
    if (!yachtUp || touch) return;
    const hit = (a: { left: number; right: number; top: number; bottom: number }, b: DOMRect) => b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const check = () => {
      const el = dockRef.current;
      if (!el) return;
      const d = el.getBoundingClientRect();
      // 화면 px (올림 값은 HUD 배율 zoom 안 CSS px로 둔다 — lib/uiScale)
      const z = uiScale();
      // 올리기 전 자리
      const base = { left: d.left, right: d.right, top: d.top + liftRef.current * z, bottom: d.bottom + liftRef.current * z };
      let need = 0;
      for (const id of ["story-steps-panel", "first-steps-panel"]) {
        const b = document.getElementById(id)?.getBoundingClientRect();
        if (b && hit(base, b)) need = Math.max(need, Math.ceil(base.bottom - b.top + 8 * z));
      }
      const chat = document.querySelector('section[aria-label="채팅"]');
      for (const c of chat ? [chat, ...chat.querySelectorAll("button")] : []) {
        const b = c.getBoundingClientRect();
        if (b.width > 0 && base.left < b.right && base.right > b.left && base.bottom - need > b.top) need = Math.max(need, Math.ceil(base.bottom - b.top + 8 * z));
      }
      const lifted = { ...base, top: base.top - need, bottom: base.bottom - need };
      // 12/10 PC 버튼이 늘어 1280×800에선 오른쪽 아래 접속 보너스 창([받기])에 걸쳤다 → 걸치면 한 줄 버튼 수를 하나씩 줄인다 ([더보기 ▾]로)
      //  화면 크기·보너스 창이 바뀌면 다시 다섯 개부터
      const bonus = document.querySelector('aside[aria-label="접속 시간 보너스"]')?.getBoundingClientRect();
      const capKey = `${window.innerWidth}x${window.innerHeight}:${bonus && bonus.width > 0 ? 1 : 0}`;
      if (capKey !== capKeyRef.current) {
        capKeyRef.current = capKey;
        if (capRef.current !== PC_ROW_MAX) {
          capRef.current = PC_ROW_MAX;
          setCap(PC_ROW_MAX);
        }
      } else if ((lifted.right > window.innerWidth - 16 || (bonus && hit(lifted, bonus))) && capRef.current > 2) {
        capRef.current -= 1;
        setCap(capRef.current);
      }
      const up = Math.round(need / z);
      if (up !== liftRef.current) {
        liftRef.current = up;
        setLift(up);
      }
    };
    const raf = requestAnimationFrame(check);
    const t = window.setInterval(check, 300);
    window.addEventListener("resize", check);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(t);
      window.removeEventListener("resize", check);
    };
  }, [yachtUp, touch]);

  // 12/10 알림(Hud .toasts)은 이 묶음 위로 뜬다: 요트 상황 버튼에 안내 줄(「멈췄어요 · 낚시할 수 있어요」)이 붙거나 두 줄로 꺾이거나 위로 올라가면
  // 묶음이 높아져 알림이 안내 줄을 덮었다 → 묶음 높이·올린 만큼을 :root 변수로 알려 Hud.module.css가 그만큼 띄운다
  const tall = !!(hud || yacht);
  useEffect(() => {
    const el = dockRef.current;
    const root = document.documentElement;
    if (!tall || !el) return;
    // HUD 배율 zoom 안 CSS px (Hud .toasts가 같은 zoom 안에서 쓴다)
    const put = () => root.style.setProperty("--sea-dock-h", `${Math.round(el.offsetHeight)}px`);
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--sea-dock-h");
    };
  }, [tall]);
  useEffect(() => {
    const root = document.documentElement;
    if (lift) root.style.setProperty("--sea-dock-lift", `${lift}px`);
    else root.style.removeProperty("--sea-dock-lift");
    return () => {
      root.style.removeProperty("--sea-dock-lift");
    };
  }, [lift]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyV" || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (bridge.last("ui:blockKeys")?.blocked || isEditable(e.target) || isEditable(document.activeElement)) return;
      bridge.emit("sea:view");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown]);

  useEffect(() => {
    if (!qAct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyQ" || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (bridge.last("ui:blockKeys")?.blocked || isEditable(e.target) || isEditable(document.activeElement)) return;
      bridge.emit("yacht:act", { id: qAct });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [qAct]);

  if (!hud && !yacht) return null;
  const label = hud?.on ? "돌아가기" : "바다 보기";
  const btn = (a: DockBtn, main: boolean, after?: () => void) => (
    <button
      key={a.id}
      type="button"
      className={cx(styles.view, main && styles.main, a.warn && styles.warn, a.dim && styles.dim)}
      onClick={() => {
        a.run();
        after?.();
      }}
      aria-label={a.key ? `${a.label} (${KEY_LABEL[a.key]})` : a.label}
      title={a.key ? KEY_LABEL[a.key] : undefined}
    >
      {a.label}
      {a.key && !touch && (
        <span className={styles.key} aria-hidden="true">
          {KEY_LABEL[a.key]}
        </span>
      )}
    </button>
  );
  return (
    <div ref={dockRef} className={styles.dock} data-sea-view="" style={lift && yachtUp && !touch ? { translate: `0 -${lift}px` } : undefined}>
      {hud && (
        <button type="button" className={styles.view} onClick={() => bridge.emit("sea:view")} aria-label={`${label} (V)`} title="V">
          {label}
          <span className={styles.key} aria-hidden="true">
            V
          </span>
        </button>
      )}
      {yacht && (
        <div className={styles.yacht} role="group" aria-label="요트 조작" data-yacht-acts="">
          {yacht.note && <span className={styles.note}>{yacht.note}</span>}
          {/* 12/10 PC [친구 초대]: 정박 중 선장만 (항해 중·꽉 차면 버튼이 흐리고 안내만) — 초대를 보내거나 다시 누르면 접힌다 */}
          {invOpen && aboard && (
            <div className={cx(hc.pop, chip.pop, styles.invite)} role="group" aria-label={aboard.patrol ? "손님 초대" : "친구 초대"}>
              <div className={chip.head}>
                <b>{yachtInviteLabel(aboard)}</b>
                {/* 12/13 운영자 어업지도단속선: 같은 채널 접속자 목록 */}
                <span className={hc.muted}>{aboard.patrol ? "같은 채널 손님" : "접속 중인 친구"}</span>
              </div>
              <YachtInviteList patrol={aboard.patrol !== undefined} onDone={() => setInviting(false)} />
            </div>
          )}
          {/* 12/10 PC [더보기 ▾]: 나머지는 같은 모양 버튼 줄로 위에 펼친다 */}
          {more && row2.length > 0 && (
            <div className={styles.row} id="yacht-dock-more">
              {row2.map((a) => btn(a, false, () => setMore(false)))}
            </div>
          )}
          <div className={styles.row}>
            {row1.map((a, i) => btn(a, i === 0 && !touch))}
            {over && (
              <button
                type="button"
                className={styles.view}
                onClick={() => {
                  setMore(!more);
                  setInviting(false);
                }}
                aria-expanded={more}
                aria-controls="yacht-dock-more"
              >
                {more ? "접기 ▴" : "더보기 ▾"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
