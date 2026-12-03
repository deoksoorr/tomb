"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ARENA_HP, type ArenaStateView } from "@tomb/protocol";
import { arenaActive, clockText, fighterOf, phaseLeft } from "@/game/arena/ArenaClientModel";
import { ARENA_VEST } from "@/game/arena/ArenaMatchLook";
import { isTouchUi } from "@/game/input/keyHint";
import { coolLabel } from "@/game/world/snowCool";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { cx } from "../ui/cx";
import hc from "../overlay/HudChips.module.css";
import { TopLeftItem, TopLeftPop, useTopPop } from "../overlay/TopLeftCluster";
import { endText, roundText } from "./arenaText";
import s from "./arena.module.css";

// 12/3 눈싸움 배틀존 HUD (마을에서만 — 경기가 열려 있고, 내가 선수이거나 경기장 둘레에 있을 때).
//  - PC: 위 가운데 작은 점수판 [빨강 n : n 파랑 · 1판 · 1:23] + 선수면 내 HP·조작 안내 한 줄
//  - 폰: 칩 줄에 칩 하나 [빨강 1:0 파랑 · 1:23] → 누르면 칩 줄 아래에 선수별 HP (맵 위에 떠 있는 판 없음)
//  - 가운데 띠 (잠깐만, 누를 수 없음): 3·2·1 · 시작! · 서든데스 · 판 결과 · 경기 결과

type Banner = { key: number; big: string; small?: string; tone?: "red" | "blue" | "plain" };
const BANNER_MS = 2400;

function useTick(on: boolean, ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [on, ms]);
  return now;
}

export default function ArenaHud({ coarse }: { coarse: boolean }) {
  const st = useBridgeValue("arena:state");
  const hud = useBridgeValue("arena:hud");
  const map = useBridgeValue("map:changed")?.map;
  const scene = useBridgeValue("scene:changed")?.scene;
  const s0 = st?.s ?? null;
  const active = arenaActive(s0);
  const inVillage = (map === undefined || map === "village") && (scene === undefined || scene === "world");
  const now = useTick(active && inVillage);
  const serverNow = now + (st?.skew ?? 0);
  const me = active ? fighterOf(s0, st?.me) : null;
  const show = active && inVillage && (!!me || hud?.near === true);

  return (
    <>
      {/* 띠는 선수와 경기장 둘레 구경꾼에게만 (마을 다른 곳까지 3·2·1이 뜨지 않게) */}
      <Banners state={s0} serverNow={serverNow} on={inVillage && (!!me || hud?.near === true)} />
      {show && s0 && (coarse ? <PhoneChip s={s0} serverNow={serverNow} mySid={st?.me ?? null} /> : <PcBoard s={s0} serverNow={serverNow} mySid={st?.me ?? null} />)}
    </>
  );
}

function phaseLabel(s: ArenaStateView): string {
  if (s.ph === "count") return `${s.rd}판 준비`;
  if (s.ph === "sudden") return "서든데스";
  if (s.ph === "break") return `${s.rd}판 끝`;
  return `${s.rd}판`;
}

function Score({ st }: { st: ArenaStateView }) {
  return (
    <span className={s.score}>
      <span data-team="0">빨강 {st.sc[0]}</span>
      <span className={s.colon}>:</span>
      <span data-team="1">{st.sc[1]} 파랑</span>
    </span>
  );
}

function PcBoard({ s: st, serverNow, mySid }: { s: ArenaStateView; serverNow: number; mySid: number | null }) {
  const me = fighterOf(st, mySid);
  const left = phaseLeft(st, serverNow);
  return (
    <div className={s.pcBoard} role="status" aria-label="눈싸움 점수판">
      <div className={s.pcRow}>
        <Score st={st} />
        <span className={s.muted}>
          {phaseLabel(st)} · {clockText(left)}
        </span>
      </div>
      {me && (
        <div className={s.pcRow}>
          <span className={s.hpTag} style={{ "--team": ARENA_VEST[me.tm].body } as CSSProperties}>
            HP {me.hp}
            <span className={s.hpBar} aria-hidden="true">
              <span style={{ width: `${(me.hp / ARENA_HP) * 100}%` }} />
            </span>
          </span>
          {me.out ? <span className={s.muted}>이번 판은 쉬어요</span> : <ThrowHint />}
        </div>
      )}
    </div>
  );
}

/** 12/4 운영자 「쿨타임이면 쿨타임이라고」: 던진 뒤엔 「쿨타임 0.6초」, 아니면 조작 안내 (게이지 없이 글자로) */
function ThrowHint() {
  const cd = useBridgeValue("arena:hud")?.cd ?? 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (cd <= Date.now()) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= cd) clearInterval(t);
    }, 100);
    return () => clearInterval(t);
  }, [cd]);
  const left = cd - now;
  if (left > 0) return <span className={s.cool}>{coolLabel(left)}</span>;
  return <span className={s.muted}>F 던지기 · Shift 달리기</span>;
}

function PhoneChip({ s: st, serverNow, mySid }: { s: ArenaStateView; serverNow: number; mySid: number | null }) {
  const [open, setOpen] = useTopPop("arena");
  const left = phaseLeft(st, serverNow);
  return (
    <>
      <TopLeftItem kind="arena">
        <button type="button" className={hc.chip} style={{ "--chip-accent": "#bfe0ff" } as CSSProperties} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`눈싸움 빨강 ${st.sc[0]} 대 파랑 ${st.sc[1]}, ${phaseLabel(st)} 남은 시간 ${clockText(left)}`}>
          <span className={s.chipScore}>
            <span data-team="0">{st.sc[0]}</span>:<span data-team="1">{st.sc[1]}</span>
          </span>
          <span className={hc.muted}>{st.ph === "sudden" ? "서든데스" : clockText(left)}</span>
        </button>
      </TopLeftItem>
      {open && (
        <TopLeftPop kind="arena">
          <ul className={hc.pop} aria-label="눈싸움 선수">
            <li className={hc.popTitle}>
              {phaseLabel(st)} · 3판 2선승
            </li>
            {st.p.map((p) => (
              <li key={p.sid} className={hc.row}>
                <span className={cx(hc.name, s.popName)} data-team={p.tm} data-me={p.sid === mySid || undefined}>
                  {p.name}
                </span>
                <span className={hc.bar} aria-hidden="true">
                  <span className={hc.fill} style={{ width: `${(p.hp / ARENA_HP) * 100}%`, background: ARENA_VEST[p.tm].body }} />
                </span>
                <span className={hc.time}>
                  {p.out ? "쉬는 중" : `HP ${p.hp}`}
                </span>
              </li>
            ))}
          </ul>
        </TopLeftPop>
      )}
    </>
  );
}

/** 가운데 띠: 3·2·1 · 시작! · 서든데스 · 판 결과 · 경기 결과 (잠깐, 누를 수 없음) */
function Banners({ state, serverNow, on }: { state: ArenaStateView | null; serverNow: number; on: boolean }) {
  const [banner, setBanner] = useState<Banner | null>(null);
  const seq = useRef(0);
  const prevPh = useRef<string | null>(null);
  const show = (b: Omit<Banner, "key">) => setBanner({ ...b, key: ++seq.current });
  useBridgeEvent("arena:round", ({ win, why }) => {
    const t = roundText(win, why);
    show({ big: t.big, small: t.small, tone: win === 0 ? "red" : win === 1 ? "blue" : "plain" });
  });
  useBridgeEvent("arena:end", ({ win, why, sc, tm }) => {
    // 선수는 결과 창이 따로 뜬다 — 띠는 구경꾼에게
    if (tm !== undefined) return;
    const t = endText(win, why, sc);
    show({ big: t.big, small: t.small, tone: win === 0 ? "red" : win === 1 ? "blue" : "plain" });
  });
  // 단계가 바뀌는 순간: 시작! · 서든데스
  const ph = state?.ph ?? null;
  useEffect(() => {
    const prev = prevPh.current;
    prevPh.current = ph;
    if (prev === ph) return;
    if (prev === "count" && ph === "live") setBanner({ big: "시작!", tone: "plain", key: ++seq.current });
    else if (ph === "sudden") setBanner({ big: "서든데스!", small: "먼저 맞히는 팀이 이겨요", tone: "plain", key: ++seq.current });
  }, [ph]);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner((b) => (b?.key === banner.key ? null : b)), BANNER_MS);
    return () => clearTimeout(t);
  }, [banner]);
  if (!on) return null;
  // 3·2·1 (이 단계 남은 초)
  if (state?.ph === "count") {
    const n = Math.max(1, Math.ceil(phaseLeft(state, serverNow) / 1000));
    return (
      <div className={s.banner} aria-live="assertive" key={`c${n}`}>
        <b className={s.count}>{n}</b>
        <small>{state.rd}판 · {isTouchUi() ? "[던지기]" : "F"}로 던져요</small>
      </div>
    );
  }
  if (!banner) return null;
  return (
    <div className={s.banner} data-tone={banner.tone} aria-live="polite" key={banner.key}>
      <b>{banner.big}</b>
      {banner.small && <small>{banner.small}</small>}
    </div>
  );
}
