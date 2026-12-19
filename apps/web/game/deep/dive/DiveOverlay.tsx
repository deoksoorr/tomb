"use client";

import { useEffect, useRef, useState } from "react";
import RunHud from "@/components/rpg/RunHud";
import { holdProcToasts } from "@/components/rpg/ProcToasts";
import rs from "@/components/rpg/rpg.module.css";
import { cx } from "@/components/ui/cx";
import Dialog from "@/components/ui/Dialog";
import ui from "@/components/ui/ui.module.css";
import { request } from "@/lib/api";
import { DEEP_ZONES } from "@/lib/deep/rules";
import { DIVE_WARDEN_DRAIN, DIVE_ZONES } from "@/lib/deep/diveRules";
import { deepRaceRankFor } from "@/lib/deep/raceRankFor";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { usePageZoomLock } from "@/lib/hooks/usePageZoomLock";
import type { SkillId } from "@/lib/rpg/catalog";
import type { DiveRankResponse } from "@/app/api/deep/dive/route";
import { bridge } from "../../bridge";
import cs from "../../chairman/chairman.module.css";
import ds from "../deep.module.css";
import type { DeepResultEv } from "../types";
import { diveAscend } from "./control";
import DiveResult from "./DiveResult";
import type { DiveHud } from "./types";
import s from "./dive.module.css";
import DeepIntro from "../intro/DeepIntro";
import { useReducedMotion } from "@/lib/motion";

// 12/5 심해 잠수 오버레이 (DeepHostScene이 잠수 판일 때 document.body에 띄운다 — 유람선 DeepOverlay와 같은 틀).
// 12/6 운영자 2차 정리: 산소(HP·SP와 같은 막대)·수압·진주(잠수 가방)·주간 레이스·배터리는 왼쪽 위 사냥 판(RunHud) 안 한 칸으로 ·
// 깊이 눈금은 오른쪽 가장자리에 얇게 · [올라가기]는 스킬 칸 줄 끝(손가락은 오른쪽 세로 줄 [구르기] 위) · 아래 가운데 통로 막힘 카드 · 결과 「잠수 정산」/「구조선이 끌어올렸어요」.
// 폰은 칩 하나(깊이·산소·가방 ▾ — 눌러서 펼치기)만 맵 위에.

type Status = "starting" | "descending" | "fight" | "sending" | "error";
const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
/** 판 안내 띠가 떠 있는 시간 (deep.module.css deepFade 2.4s) */
const BANNER_MS = 2400;
const NUM = ["①", "②", "③", "④", "⑤"];
/** 깊이 계기 눈금 (구간 시작) — 0~1000m를 화면 높이에 (700m 아래는 조금 눌러서) */
const MARKS = [0, 100, 250, 450, 700];
const GAUGE_MAX = 1000;
const gaugeK = (m: number) => Math.min(1, Math.max(0, m) / GAUGE_MAX);

/** 지금 산소 감소 배율 글 (수압 × 수문장 싸움 절반 — 1 · 0.75 · 0.5) */
const drainText = (hud: DiveHud) => String(Math.round(hud.pressure * (hud.wardenFight ? DIVE_WARDEN_DRAIN : 1) * 100) / 100);

/**
 * 12/6 운영자 2차 「잠수 UI가 흩어져 있다」: 산소·수압·진주(잠수 가방)·주간 레이스·배터리·그림자 경고를
 * 일반 사냥터 왼쪽 위 판(RunHud — 산호 미로 「산호 미로 · 처치」 칸과 같은 자리·모양) HP·SP 막대 바로 밑 줄로 묶는다. 산소 막대는 머리 위로 옮겼다
 */
function DiveRows({ hud, rank, up }: { hud: DiveHud; rank: number | null; up: boolean }) {
  return (
    <div className={s.rows} data-dive-rows="">
      {/* 12/6 운영자: 산소 막대는 캐릭터 머리 위로 (game/deep/dive/DiveRun drawO2Bar) — 여기엔 수압·진주·포인트·레이스만 */}
      <p className={cx(s.row, s.pressRow, hud.pressure > 1 && s.pressOn, hud.refill && s.refill)} aria-label="산소 감소">
        {hud.refill ? (
          <b>산소 차는 중 ▲</b>
        ) : hud.wardenFight ? (
          <>
            <span>수문장 싸움 중 · 절반</span>
            <b>산소 감소 ×{drainText(hud)}</b>
          </>
        ) : (
          <>
            <span>수압 {"▲".repeat(hud.pressure >= 2 ? 3 : hud.pressure > 1 ? 2 : 1)}</span>
            <b>산소 감소 ×{hud.pressure}</b>
          </>
        )}
      </p>
      <p className={cx(s.row, s.bagRow)}>
        <span>
          <i className={s.pearlDot} aria-hidden="true" /> 진주 <b>{fmt(hud.bag)}</b> · 포인트 <b>{fmt(hud.bagPoints)}</b>
        </span>
        <small>가방 · 올라가야 정산</small>
      </p>
      <p className={cx(s.row, s.raceRow, rank !== null && rank <= 3 && s.raceTop, up && s.raceUp)}>
        <span>주간 레이스 · 심해 깊이</span>
        <b>
          {rank === null ? "–" : `이대로면 ${rank}위`}
          {up && <i className={s.upArrow} aria-label="순위 오름"> ▲</i>}
        </b>
      </p>
      {hud.battery !== null && (
        <div className={cx(rs.barRow, s.batRow, hud.battery <= 0.18 && s.batteryLow)}>
          <span className={rs.barTag}>전등</span>
          <div className={cx(rs.bar, rs.barSlim, s.batFill)} role="meter" aria-label="손전등 배터리" aria-valuenow={Math.round(hud.battery * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.round(hud.battery * 100)}%` }} />
          </div>
          <span className={rs.barNum}>{Math.round(hud.battery * 100)}%</span>
        </div>
      )}
      {hud.shadow && <p className={cx(s.row, s.shadowRow)}>! 심연의 그림자 — 빨간 띠 밖으로</p>}
    </div>
  );
}

/** PC: 오른쪽 가장자리 얇은 깊이 눈금 · 아래 가운데 통로 카드 · 갈림길 · 구간 안내 */
function DiveSide({ hud }: { hud: DiveHud }) {
  const z = DIVE_ZONES[hud.zone];
  return (
    <>
      <div className={s.gauge} data-dive-gauge="" aria-label={`깊이 ${hud.depth}m · ${z.name}`}>
        <span className={s.gbar}>
          {MARKS.map((m) => (
            <em key={m} style={{ top: `${gaugeK(m) * 100}%` }}>
              {m}
            </em>
          ))}
          <i style={{ top: `${gaugeK(hud.depth) * 100}%` }}>
            <b className={s.gdepth}>{fmt(hud.depth)}m</b>
          </i>
        </span>
      </div>
      {hud.gate?.blocked && (
        <div className={cx(s.gateCard, hud.gate.warden && s.gateWarden)} role="status">
          <p>⊖ {hud.gate.warden ? "수문장을 잡아야 내려갈 수 있어요" : "몬스터를 다 잡아야 내려갈 수 있어요"}</p>
          <small>
            {hud.gate.m}m {hud.gate.warden ? "심해 수문장" : hud.gate.lane === "risky" ? "위험한 길 몬스터 떼" : hud.gate.lane === "short" ? "짧은 길 몬스터 떼" : "몬스터 떼"} · 남은 몬스터 {hud.gate.left}/{hud.gate.total}
          </small>
        </div>
      )}
      {hud.branch && (
        <div className={s.branch} role="status">
          <span>← 짧은 길</span>
          <b>갈림길</b>
          <span className={s.risky}>위험한 길 →</span>
        </div>
      )}
      {/* 구간에 들어선 처음 15m만 안내 한 줄 */}
      {!hud.branch && !hud.gate?.blocked && hud.ascendMs === null && hud.depth - z.from < 15 && (
        <p className={s.tip}>
          {NUM[hud.zone]} {z.name} · {z.tip}
        </p>
      )}
    </>
  );
}

/** 폰: 칩 하나 (깊이 · 산소 · 가방) → 눌러서 펼치기 */
function DiveChip({ hud, rank, up, open, setOpen }: { hud: DiveHud; rank: number | null; up: boolean; open: boolean; setOpen: (f: (o: boolean) => boolean) => void }) {
  const o2 = Math.max(0, Math.round(hud.o2));
  const z = DIVE_ZONES[hud.zone];
  return (
    <div className={cx(ds.phWrap, s.phWrap)}>
      <button type="button" className={cx(ds.phChip, s.chip, hud.o2 <= 25 && ds.full)} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <b>{fmt(hud.depth)}m</b> · 산소 {o2}
        {hud.wardenFight ? ` ×${drainText(hud)}` : hud.pressure > 1 ? ` ×${hud.pressure}` : ""} · 진주 {fmt(hud.bag)}
        {hud.gate?.blocked ? ` · 남은 ${hud.gate.left}` : ""}
        {hud.shadow ? " · ! 그림자" : ""} {open ? "▴" : "▾"}
      </button>
      {open && (
        <div className={ds.phSheet}>
          <p className={s.sheetLine}>
            {NUM[hud.zone]} {z.name} · {z.tip}
          </p>
          <p className={ds.sub}>
            {hud.wardenFight ? `수문장 싸움 중 산소 감소 ×${drainText(hud)} (절반)` : `수압 산소 감소 ×${hud.pressure}`} · 처치 {fmt(hud.kills)}
            {hud.battery !== null ? ` · 배터리 ${Math.round(hud.battery * 100)}%` : ""}
          </p>
          <p className={ds.sub}>
            잠수 가방 진주 {fmt(hud.bag)} · 포인트 {fmt(hud.bagPoints)} (올라가야 정산)
          </p>
          <p className={ds.sub}>
            주간 레이스 심해 깊이 {rank === null ? "–" : `이대로면 ${rank}위${up ? " ▲" : ""}`}
          </p>
          {hud.gate?.blocked && (
            <p className={ds.sub}>
              {hud.gate.m}m {hud.gate.warden ? "수문장" : "몬스터 떼"} · 남은 {hud.gate.left}/{hud.gate.total} — 다 잡아야 내려가요
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * [올라가기]: 12/6 운영자 2차 — 맵 위에 떠 있던 단추를 기존 버튼 자리로.
 *  PC(마우스·키보드) = 스킬 칸 줄 끝 ([자동] 옆, 같은 칸 모양 · G) · 손가락 = 오른쪽 세로 줄 맨 위 ([구르기]와 같은 모양 — 12/6 잠수 달리기는 없앴다)
 */
function AscendButton({ hud, pad }: { hud: DiveHud; pad: boolean }) {
  const going = hud.ascendMs !== null;
  if (hud.done && !going) return null;
  const sec = going ? Math.ceil((hud.ascendMs ?? 0) / 1000) : 0;
  return (
    <button
      type="button"
      className={cx(rs.skillBtn, pad ? cx(rs.runBtn, s.ascPad) : s.ascBar, hud.o2 <= 25 && !going && s.ascUrgent, going && s.ascending)}
      disabled={going}
      onPointerDown={(e) => (e.stopPropagation(), diveAscend())}
      aria-label={going ? `수면까지 ${sec}초` : "올라가기 (G). 수면까지 올라가서 가방 진주를 다 가져가요"}
      title={going ? undefined : "올라가기 (G) · 수면까지 올라가요"}
    >
      {!pad && <span className={rs.skillKey}>G</span>}
      <span className={pad ? rs.runGlyph : s.ascGlyph} aria-hidden="true">
        {going ? `${sec}` : "↑"}
      </span>
      <span className={pad ? rs.dodgeLabel : s.ascLabel}>{going ? "수면까지" : "올라가기"}</span>
    </button>
  );
}

export default function DiveOverlay() {
  useBlockingLayer(true);
  usePageZoomLock();
  const [status, setStatus] = useState<Status>("starting");
  const [message, setMessage] = useState<string | null>(null);
  const [hotbar, setHotbar] = useState<(SkillId | null)[] | null>(null);
  const [hud, setHud] = useState<DiveHud | null>(null);
  const [intro, setIntro] = useState<{ title: string; sub: string } | null>(null);
  const [caption, setCaption] = useState<{ name: string; how: string; at: number } | null>(null);
  const [banner, setBanner] = useState<{ text: string; sub?: string; hot?: boolean; at: number } | null>(null);
  /** 폰 칩 펼침 (처음 보는 것 안내가 뜨면 접는다 — 위쪽에서 겹쳤다) */
  const [chipOpen, setChipOpen] = useState(false);
  const [result, setResult] = useState<DeepResultEv | null>(null);
  const [paused, setPaused] = useState(false);
  const [board, setBoard] = useState<DiveRankResponse | null>(null);
  const phone = useMediaQuery("(max-width: 560px), (max-height: 520px)");
  const reduced = useReducedMotion();
  const runSeq = useRef(0);

  useBridgeEvent("rpg:play", (p) => {
    if (!p.deep) return;
    setHotbar(p.hotbar);
    setResult(null);
    setHud(null);
    setStatus("fight");
    // 「이대로면 이번 주 n위」: 판 시작 때 이번 주 깊이 순위 값만 한 번
    const seq = ++runSeq.current;
    request<DiveRankResponse>("/api/deep/dive", { cache: "no-store" })
      .then((b) => seq === runSeq.current && setBoard(b))
      .catch(() => undefined);
  });
  useBridgeEvent("deep:dive", setHud);
  useBridgeEvent("deep:ui", (u) => {
    if (u.kind === "status") {
      setStatus(u.state);
      setMessage(u.message ?? null);
      if (u.state === "starting") {
        setResult(null);
        setHotbar(null);
      }
    } else if (u.kind === "intro") setIntro({ title: u.title, sub: u.sub });
    else if (u.kind === "caption") {
      setCaption({ name: u.name, how: u.how, at: Date.now() });
      setChipOpen(false);
      // 12/6 2차 검증 390×844: 세트 효과 「발견!」 알림(폰은 위쪽 가운데)이 이 안내와 같은 자리에 겹쳤다 → 안내가 떠 있는 동안 알림은 뒤로
      if (window.matchMedia("(pointer: coarse), (max-width: 560px)").matches) holdProcToasts(3600 + (banner ? BANNER_MS : 0));
    }
    else if (u.kind === "banner") {
      setBanner({ text: u.text, sub: u.sub, hot: u.hot, at: Date.now() });
      // 12/6 폰: 띠가 떠 있는 동안 세트 효과·카드 알림은 띠가 사라진 뒤로 (위쪽 가운데에서 겹쳤다)
      holdProcToasts(BANNER_MS);
    }
  });
  useBridgeEvent("deep:result", (r) => {
    setResult(r);
    setPaused(false);
  });
  // 12/6 폰: 「처음 보는 것」 안내도 판 안내 띠와 같은 자리라 띠가 사라진 뒤에 보여 준다 (보여 주는 시간은 그때부터)
  const capWait = phone && !!banner;
  useEffect(() => {
    if (!caption || capWait) return;
    const t = setTimeout(() => setCaption(null), 3600);
    return () => clearTimeout(t);
  }, [caption, capWait]);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(t);
  }, [banner]);

  const fighting = status === "fight" && !!hotbar && !result;
  const pause = () => {
    if (!fighting) return;
    setPaused(true);
    bridge.emit("rpg:pause", { paused: true });
  };
  const resume = () => {
    setPaused(false);
    bridge.emit("rpg:pause", { paused: false });
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!fighting) return;
      if (e.code === "Escape") {
        e.preventDefault();
        if (paused) resume();
        else pause();
      } else if (e.code === "KeyG" && !paused && !e.repeat) {
        e.preventDefault();
        diveAscend();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const rank = hud && board ? deepRaceRankFor(board.top, hud.maxDepth, board.mine) : null;
  const showRank = rank !== null && hud && hud.maxDepth > 0 ? rank : null;
  // 판을 시작할 때 이번 주 내 순위 (기록이 없으면 순위 밖) → 이 판 깊이로 더 위면 ▲
  const startRank = board ? (board.mine !== null ? deepRaceRankFor(board.top, board.mine, board.mine) : Infinity) : null;
  const up = showRank !== null && startRank !== null && showRank < startRank;

  return (
    <>
      {hotbar && !result && (
        <RunHud
          game="hunt"
          hotbar={hotbar}
          onPause={pause}
          title={DEEP_ZONES.dive.name}
          place={DEEP_ZONES.dive.name}
          noHint
          panelExtra={fighting && hud && !phone ? <DiveRows hud={hud} rank={showRank} up={up} /> : null}
          barEnd={fighting && hud ? <AscendButton hud={hud} pad={false} /> : null}
          padTop={fighting && hud ? <AscendButton hud={hud} pad /> : null}
        />
      )}
      <div className={cx(cs.layer, ds.layer, s.layer)}>
        {fighting && hud && (phone ? <DiveChip hud={hud} rank={showRank} up={up} open={chipOpen} setOpen={setChipOpen} /> : <DiveSide hud={hud} />)}
        {/* 올라가는 동안 가운데 큰 깊이 숫자가 빠르게 줄어든다 */}
        {/* 수면 바로 밑(5m 안)에서는 수면·내 캐릭터 위에 겹쳐서 숨긴다 */}
        {fighting && hud && hud.ascendMs !== null && hud.depth > 5 && (
          <p className={s.ascDepth} aria-live="off">
            <small>▲▲ 수면으로 빠르게 올라가요</small>
            {fmt(hud.depth)}m
            <small>몬스터·피해 없음 · 산소 멈춤</small>
          </p>
        )}
        {fighting && hud && hud.o2 <= 25 && <div className={s.vignette} aria-hidden="true" />}
        {/* 12/6 입장 연출 (정류장에서 첨벙 → 산소 줄 달고 물속으로 — game/deep/intro) */}
        {(status === "starting" || status === "descending") && !result && <DeepIntro key="dive" zone="dive" title={intro?.title ?? ""} sub={intro?.sub ?? ""} running={status === "descending" && !!intro} reduced={reduced} />}
        {status === "starting" && !result && <div className={cs.card}>잠수종을 내리는 중…</div>}
        {caption && fighting && !capWait && hud?.ascendMs == null && (
          <div key={`cap${caption.at}`} className={cx(cs.caption, ds.caption, s.caption, phone && chipOpen && s.captionLow)} role="note">
            <p className={cs.ck}>처음 보는 것</p>
            <b>{caption.name}</b>
            <span>{caption.how}</span>
          </div>
        )}
        {banner && fighting && hud?.ascendMs == null && (
          <div key={`bn${banner.at}`} className={cx(ds.banner, banner.hot && ds.bannerHot, phone && chipOpen && s.bannerLow)}>
            <p>{banner.text}</p>
            {banner.sub && <small>{banner.sub}</small>}
          </div>
        )}
        {status === "error" && (
          <div className={cs.card} role="alert">
            <p>{message ?? "들어갈 수 없어요"}</p>
            <button type="button" className={cs.btn} onClick={() => bridge.emit("deep:exit")}>
              바닷가로
            </button>
          </div>
        )}
        {paused && !result && (
          <Dialog kind="confirm" title="잠깐 멈춤" onClose={resume}>
            <div className={rs.result}>
              <p>멈춘 동안은 산소가 줄지 않아요. 지금 나가면 구조선이 끌어올려요 — 가방 진주는 절반만 받고, 여기까지 내려온 깊이는 레이스에 그대로 올라가요.</p>
              <div className={rs.buttons}>
                <button type="button" className={cx(ui.button, ui.primary)} onClick={resume}>
                  계속하기
                </button>
                <button
                  type="button"
                  className={cx(ui.button, ui.danger)}
                  onClick={() => {
                    resume();
                    bridge.emit("rpg:quit");
                  }}
                >
                  그만하고 나가기
                </button>
              </div>
            </div>
          </Dialog>
        )}
        {status === "sending" && !result && <div className={cs.sending}>물 위로 올라가는 중…</div>}
        {result && result.dive && <DiveResult r={result} />}
      </div>
    </>
  );
}
