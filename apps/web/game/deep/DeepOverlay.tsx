"use client";

import { useEffect, useState } from "react";
import RunHud from "@/components/rpg/RunHud";
import { holdProcToasts } from "@/components/rpg/ProcToasts";
import { cx } from "@/components/ui/cx";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { usePageZoomLock } from "@/lib/hooks/usePageZoomLock";
import { dropName } from "@/lib/logText";
import { DEEP_ZONES, SHIP_FLOOR_NAMES, SHIP_FLOORS } from "@/lib/deep/rules";
import type { SkillId } from "@/lib/rpg/catalog";
import { bridge } from "../bridge";
import cs from "../chairman/chairman.module.css";
import type { DeepHud, DeepResultEv } from "./types";
import { coralBanner, coralCaption, CoralPanel, CoralResult } from "./coral/CoralPanel";
import { TRENCH_PAUSE_NOTE, TrenchPanel, TrenchPanelExtra, TrenchResult } from "./trench/TrenchHud";
import s from "./deep.module.css";
// 12/6 운영자 「모든 사냥터 UI는 기존이랑 같아야」: 멈춤·결과 정리·유람선 결과 창은 일반 사냥터(HuntLobby)와 같은 틀
import Dialog from "@/components/ui/Dialog";
import rs from "@/components/rpg/rpg.module.css";
import ui from "@/components/ui/ui.module.css";
import ShipResult from "./ship/ShipResult";
import HuntGuide from "@/components/rpg/HuntGuide";
import DeepIntro from "./intro/DeepIntro";
import { introZone } from "./intro/sync";
import { useReducedMotion } from "@/lib/motion";

// 12/5 달물결 심해 오버레이 (DeepHostScene이 document.body에 띄운다 — 회장님 독대 오버레이와 같은 틀):
// 사냥 HUD(체력·스킬 칸·물약·낙법·조이스틱 — RunHud 그대로) + 오른쪽 위 유람선 판(층·남은 시간·할 일·물 차기까지) + 처치 · 수위 막대 +
// 잠수종 타고 내려가기 연출 · 처음 보는 패턴 안내 상자 · 가운데 띠 · 멈춤 창 · 결과 창. 패턴 안내·띠·버튼 모양은 회장님 독대 것을 그대로 쓴다.

type Status = "starting" | "descending" | "fight" | "sending" | "error";

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
/** 판 안내 띠가 떠 있는 시간 (deep.module.css deepFade 2.4s) */
const BANNER_MS = 2400;
const clock = (ms: number) => {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/** PC 오른쪽 위: 유람선 판 (시안 — 층 칩 셋 · 할 일 · 층 제한) + 처치 + 수위 막대 */
function ShipPanel({ hud, phone }: { hud: DeepHud | null; phone: boolean }) {
  const [open, setOpen] = useState(false);
  if (!hud) return null;
  const pct = Math.round(hud.water * 100);
  const full = hud.water >= 1;
  if (phone)
    return (
      // 12/6 운영자 3차 「유람선 폰 UI 위치를 다른 사냥터랑 맞춰」: 산호 미로·잠수 폰 칩과 같은 자리 (멈춤 버튼 바로 밑, 오른쪽 끝 맞춤)
      <div className={cx(s.phWrap, s.phTopRight)}>
        <button type="button" className={cx(s.phChip, full && s.full)} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {hud.floor + 1}층 {SHIP_FLOOR_NAMES[hud.floor]} · 물 {pct}%{hud.drunkMs > 0 ? ` · 취기 ${(hud.drunkMs / 1000).toFixed(1)}초` : ""} {open ? "▴" : "▾"}
        </button>
        {open && (
          <div className={s.phSheet}>
            <p className={s.goal}>{hud.goal}</p>
            <p className={s.sub}>
              층 제한 {clock(hud.floodLeftMs)} · 처치 {fmt(hud.kills)}
            </p>
          </div>
        )}
      </div>
    );
  return (
    <>
      <div className={s.panel} role="status" aria-label="침몰한 회사 유람선">
        <p className={s.head}>
          <b>침몰한 회사 유람선</b>
          <span>
            전체 <b>{clock(hud.leftMs)}</b>
          </span>
        </p>
        <ol className={s.floors}>
          {Array.from({ length: SHIP_FLOORS }, (_, i) => (
            <li key={i} className={cx(i < hud.cleared && s.done, i === hud.floor && i >= hud.cleared && s.cur)}>
              {i < hud.cleared ? "✓" : ""}
              {i + 1}층 {SHIP_FLOOR_NAMES[i]}
            </li>
          ))}
        </ol>
        <p className={s.goal}>{hud.goal}</p>
        <p className={cx(s.limit, full && s.limitFull)}>{full ? "물이 다 찼어요 · 이동 −50% · 산소 피해" : `층 제한 ${clock(hud.floodLeftMs)}`}</p>
      </div>
      {/* 처치 수는 사냥 HUD 왼쪽 위 판(RunHud)에 이미 있다 — 따로 칸을 두지 않는다 */}
      <div className={cx(s.gauge, full && s.full)} data-dive-gauge="" aria-label={`수위 ${pct}%`}>
        <span className={s.gk}>수위</span>
        <span className={s.gbar}>
          <i style={{ height: `${pct}%` }} />
        </span>
        <span className={s.gv}>{pct}%</span>
      </div>
      {hud.drunkMs > 0 && <p className={s.drunk}>취기 {(hud.drunkMs / 1000).toFixed(1)}초 · 방향키 반대</p>}
    </>
  );
}

const END_TITLE: Record<DeepResultEv["end"], string> = {
  clear: "회식이 끝났어요! 유람선을 다 깼어요",
  died: "물에 잠겨 쓰러졌어요… 깬 층까지 받아요",
  time: "시간이 다 됐어요… 깬 층까지 받아요",
  quit: "그만두고 올라왔어요… 깬 층까지 받아요",
};

function ResultCard({ r }: { r: DeepResultEv }) {
  const w = r.reward;
  const z = DEEP_ZONES[r.zone];
  const drops = (w?.drops ?? []).reduce<Record<string, number>>((m, d) => {
    const k = dropName(d.kind, d.id, d.days);
    m[k] = (m[k] ?? 0) + d.qty;
    return m;
  }, {});
  return (
    <div className={cx(cs.result, s.result)} role="dialog" aria-label={`${z.name} 결과`}>
      <p className={cs.bk}>달물결 심해 · {z.name}</p>
      <h3>{END_TITLE[r.end]}</h3>
      <div className={s.rFloors}>
        {Array.from({ length: SHIP_FLOORS }, (_, i) => (
          <span key={i} className={cx(i < r.floors && s.done)}>
            {i < r.floors ? "✓ " : ""}
            {i + 1}층 {SHIP_FLOOR_NAMES[i]}
          </span>
        ))}
      </div>
      <dl className={s.rList}>
        <div>
          <dt>심해 진주</dt>
          <dd>
            <b className={s.pearl}>+{fmt(w?.pearls ?? 0)}</b>
            {r.pearls !== null && <small> (가진 진주 {fmt(r.pearls)})</small>}
          </dd>
        </div>
        {(w?.vaultPearls ?? 0) > 0 && (
          <div>
            <dt>성과급 보관실</dt>
            <dd>진주 +{fmt(w!.vaultPearls!)}</dd>
          </div>
        )}
        <div>
          <dt>판 포인트</dt>
          <dd>
            +{fmt(w?.points ?? 0)}P{w && w.points < w.pointsRaw ? <small> (오늘 사냥 한도)</small> : null}
          </dd>
        </div>
        <div>
          <dt>초월 경험치</dt>
          <dd>
            +{fmt(w?.tExp ?? 0)}
            {w && w.tLevels > 0 && <small> · ★{50 + w.tLevel}!</small>}
          </dd>
        </div>
        <div>
          <dt>걸린 시간 · 처치</dt>
          <dd>
            {clock(r.durationMs)} · {fmt(r.kills)}마리
          </dd>
        </div>
        {Object.keys(drops).length > 0 && (
          <div>
            <dt>드롭</dt>
            <dd className={s.drops}>
              {Object.entries(drops)
                .map(([n, q]) => `${n} ×${q}`)
                .join(" · ")}
            </dd>
          </div>
        )}
      </dl>
      {r.error && <p className={cs.warn}>기록을 보내지 못했어요: {r.error}</p>}
      <div className={cs.btns}>
        <button type="button" className={cs.btn} onClick={() => bridge.emit("deep:retry")}>
          한 판 더
        </button>
        <button type="button" className={cs.btnGhost} onClick={() => bridge.emit("deep:exit")}>
          바닷가로
        </button>
      </div>
    </div>
  );
}

export default function DeepOverlay() {
  useBlockingLayer(true);
  usePageZoomLock();
  const [status, setStatus] = useState<Status>("starting");
  const [message, setMessage] = useState<string | null>(null);
  const [hotbar, setHotbar] = useState<(SkillId | null)[] | null>(null);
  /** 12/5 지금 판 행선지 (산호 미로면 산호 미로 판·결과 창) */
  const [zone, setZone] = useState<DeepResultEv["zone"]>("ship");
  const [hud, setHud] = useState<DeepHud | null>(null);
  const [intro, setIntro] = useState<{ title: string; sub: string } | null>(null);
  const [caption, setCaption] = useState<{ name: string; how: string; at: number } | null>(null);
  const [banner, setBanner] = useState<{ text: string; sub?: string; hot?: boolean; at: number } | null>(null);
  const [result, setResult] = useState<DeepResultEv | null>(null);
  const [paused, setPaused] = useState(false);
  // 12/6 멈춤 창 「사냥 안내서 보기」 (일반 사냥터 멈춤 창과 같다)
  const [guide, setGuide] = useState(false);
  const phone = useMediaQuery("(max-width: 560px), (max-height: 520px)");
  const reduced = useReducedMotion();

  useBridgeEvent("rpg:play", (p) => {
    if (!p.deep) return;
    setHotbar(p.hotbar);
    setZone(p.deep.zone);
    setResult(null);
    setHud(null);
    setStatus("fight");
  });
  useBridgeEvent("deep:hud", setHud);
  useBridgeEvent("deep:ui", (u) => {
    if (u.kind === "status") {
      setStatus(u.state);
      setMessage(u.message ?? null);
      if (u.state === "starting") {
        setResult(null);
        setHotbar(null);
      }
    } else if (u.kind === "intro") setIntro({ title: u.title, sub: u.sub });
    else if (u.kind === "caption") setCaption({ name: u.name, how: u.how, at: Date.now() });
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
  useEffect(() => {
    if (!caption) return;
    const t = setTimeout(() => setCaption(null), 3200);
    return () => clearTimeout(t);
  }, [caption]);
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
      if (e.code !== "Escape" || !fighting) return;
      e.preventDefault();
      if (paused) resume();
      else pause();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <>
      {/* 12/6 결재권자 PC 피해 계기판은 왼쪽 위 사냥 HUD 칸 바로 밑 (심해 잠수 줄과 같은 panelExtra) */}
      {hotbar && !result && <RunHud game="hunt" hotbar={hotbar} onPause={pause} title={DEEP_ZONES[zone].name} place={DEEP_ZONES[zone].name} noHint panelExtra={fighting && zone === "boss" && !phone ? <TrenchPanelExtra /> : null} />}
      <div className={cx(cs.layer, s.layer)}>
        {fighting && (zone === "boss" ? <TrenchPanel /> : zone === "maze" ? <CoralPanel phone={phone} /> : <ShipPanel hud={hud} phone={phone} />)}
        {/* 폰은 맵 위 칸 없이 (밸브 둘레 원 게이지가 판 안에 있다) */}
        {hud && hud.valve > 0 && hud.valve < 1 && fighting && !phone && <p className={s.valve}>밸브 돌리는 중 {Math.round(hud.valve * 100)}%</p>}
        {/* 12/6 입장 연출 (행선지마다 다른 장면 — game/deep/intro). 판 시작 응답을 기다리는 동안 숨겨 두고 미리 굽는다 */}
        {(status === "starting" || status === "descending") && !result && introZone() && <DeepIntro key={introZone()} zone={introZone()!} title={intro?.title ?? ""} sub={intro?.sub ?? ""} running={status === "descending" && !!intro} reduced={reduced} />}
        {status === "starting" && !result && <div className={cs.card}>잠수종을 내리는 중…</div>}
        {caption && fighting && (
          <div key={`cap${caption.at}`} className={cx(cs.caption, s.caption, zone === "maze" && coralCaption)} role="note">
            <p className={cs.ck}>처음 보는 패턴</p>
            <b>{caption.name}</b>
            <span>{caption.how}</span>
          </div>
        )}
        {banner && fighting && (
          <div key={`bn${banner.at}`} className={cx(s.banner, banner.hot && s.bannerHot, zone === "maze" && coralBanner)}>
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
        {paused && !result && guide && <HuntGuide onClose={() => setGuide(false)} />}
        {paused && !result && !guide && (
          <Dialog kind="confirm" title="잠깐 멈춤" onClose={resume}>
            <div className={rs.result}>
              <p>멈춘 동안은 시간이 흐르지 않아요. {zone === "boss" ? TRENCH_PAUSE_NOTE : zone === "maze" ? "지금 나가면 지킨 거점까지 보상을 받아요." : "지금 나가면 깬 층까지 보상을 받아요."}</p>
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
              <button type="button" className={rs.linkBtn} onClick={() => setGuide(true)}>
                사냥 안내서 보기
              </button>
            </div>
          </Dialog>
        )}
        {status === "sending" && !result && (
          <div className={rs.submitting} role="status">
            결과를 정리하는 중…
          </div>
        )}
        {result && (result.zone === "boss" ? <TrenchResult r={result} /> : result.zone === "maze" ? <CoralResult r={result} /> : result.zone === "ship" ? <ShipResult r={result} /> : <ResultCard r={result} />)}
      </div>
    </>
  );
}
