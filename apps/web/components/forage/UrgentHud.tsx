"use client";

import { useEffect, useRef, useState } from "react";
import { clockText, FEST_FIREWORK_MS, FEST_MS, URGENT_CLAIM_MS, URGENT_DEF, URGENT_LAST_MS, URGENT_NOBODY_LINE, URGENT_REGROW_LINE, urgentBonusHint, urgentClaimLeft, urgentFilled, urgentRewardLine, urgentStage } from "@/lib/forage/quests/urgent";
import { useBridgeValue } from "@/lib/hooks/useBridge";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { showToast } from "@/lib/hooks/useToasts";
import { toUi } from "@/lib/uiScale";
import { TopLeftItem, TopLeftPop, useTopPop } from "../overlay/TopLeftCluster";
import { urgentStore, useUrgent } from "./urgentStore";
import u from "./urgent.module.css";

/**
 * 11/17 r2 긴급: 위쪽 막대(긴급 의뢰·불꽃축제)가 떠 있는 동안 그 높이를 --urgent-h(문서 루트)로 알린다.
 * 같은 자리 아래에 붙는 것들(터치 확성기 줄·고정 공지, 접속 보너스, 물때·포인트 이벤트 줄)이 그만큼 내려가 막대를 가리지 않게
 */
function useUrgentSpace(): (el: HTMLElement | null) => void {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    if (!el) return;
    // 11/22 큰 화면 HUD 배율(zoom) 안의 CSS px로 (lib/uiScale)
    const put = () => root.style.setProperty("--urgent-h", `${Math.ceil(toUi(el.getBoundingClientRect().height)) + 10}px`);
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--urgent-h");
    };
  }, [el]);
  return setEl;
}

// 11/15: 긴급 의뢰 위쪽 막대 (GameShell이 게임이 뜨면 붙인다 — 마을 어디서든 보인다).
//  - 시작하면 확성기처럼 큰 알림 한 번 (의뢰마다 한 번만 — urgentStore가 정한다)
//  - 진행 중: 남은 시간(마지막 1분은 붉게 깜빡) · 서버 전체 막대(50%·100%·150% 눈금)
//  - 끝나면 막대가 멈추고 결과 · 축제 남은 시간. 닫기(×)로 숨기면 새 의뢰가 뜨기 전까지 다시 안 뜬다 (11/16 — 이 브라우저가 기억)
//    (11/15 아무도 내지 않았으면 막대 없이 한 줄만 몇 초 보여 주고 저절로 내린다. 「게시판에서 보상 받기」는 내가 받을 보상이 있을 때만)
// 사냥·미니게임 중에는 숨긴다 (그 화면 위쪽 막대와 겹치지 않게)
// 11/17 터치 화면: 평소엔 한 줄 칩([긴급] 11:37 40%)으로 접어 두고, 누르면 지금 막대가 펼쳐진다 (다시 누르면 접힌다). 불꽃축제 타이머도 같은 식
// 11/22 데스크톱: 위 줄 바로 아래 가운데에 제 자리(--urgent-w)를 따로 잡은 낮은 한 줄 + 얇은 막대. 안내·결과·보상 줄은 마우스를 올리면. 소식·알림보다 늘 위

/** "00:30" (남은 ms, 분도 두 자리) */
const mmss = (ms: number) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
};

/** 12/01 터치: 펼친 막대가 저절로 접히기까지 */
const URGENT_PEEK_MS = 6_000;
/** 12/01 처음 펼쳐 보여 준 의뢰 (새로고침 전까지) */
const peekedUrgent = new Set<string>();

/** 11/19 안 받은 보상 다시 알리는 간격 */
const REMIND_MS = 10 * 60_000;

/** 아무도 내지 않고 끝났을 때 한 줄을 보여 주는 시간 */
const NOBODY_SHOW_MS = 8_000;

/** 11/16 끝난 의뢰 막대를 닫은 의뢰 id (이 브라우저가 기억 — 새로고침·캠핑장 오가기에도 새 의뢰가 뜨기 전까지 다시 안 뜬다) */
const CLOSED_KEY = "tomb:urgentClosed";
const readClosed = (): string | null => {
  try {
    return localStorage.getItem(CLOSED_KEY);
  } catch {
    return null;
  }
};

/** 막대 폭 (150%가 끝) */
const fill = (n: number, goal: number) => `${Math.min(100, goal > 0 ? (n / (goal * 1.5)) * 100 : 0)}%`;

export default function UrgentHud() {
  const space = useUrgentSpace();
  const { pub, mine } = useUrgent();
  const scene = useBridgeValue("scene:changed")?.scene;
  const [now, setNow] = useState(() => Date.now());
  const [hidden, setHiddenState] = useState<string | null>(readClosed);
  const setHidden = (id: string) => {
    setHiddenState(id);
    try {
      localStorage.setItem(CLOSED_KEY, id);
    } catch {
      /* 저장 못 해도 이번 화면에서는 닫힌다 */
    }
  };
  const toasted = useRef(new Set<string>());
  const coarse = useMediaQuery("(pointer: coarse)");
  // 터치 화면에서 칩을 펼쳤는지 (데스크톱은 늘 펼친 막대). 12/01 펼친 막대는 칩 줄 아래 칸(TopLeftPop)에, 6초 뒤 저절로 접힌다
  const [open, setOpen] = useTopPop("urgent");
  const toggle = () => setOpen(!open);
  const ev = pub?.ev ?? null;
  // 12/01 새 의뢰를 처음 보면 6초 펼쳐 보여 주고 접는다 (그 뒤엔 칩 [긴급 17:30 42%], 누르면 다시 6초)
  const evId = ev?.id ?? null;
  useEffect(() => {
    if (!coarse || !evId || peekedUrgent.has(evId)) return;
    peekedUrgent.add(evId);
    setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 의뢰가 바뀔 때만
  }, [coarse, evId]);
  useEffect(() => {
    if (!coarse || !open) return;
    const t = setTimeout(() => setOpen(false), URGENT_PEEK_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 펼칠 때마다 6초
  }, [coarse, open]);
  // 아무도 내지 않고 끝났으면 한 줄을 몇 초 보여 주고 저절로 닫는다 (닫기 ×도 그대로)
  const nobodyId = ev && now >= ev.end && ev.n <= 0 ? ev.id : null;
  useEffect(() => {
    if (!nobodyId) return;
    const t = setTimeout(() => setHidden(nobodyId), NOBODY_SHOW_MS);
    return () => clearTimeout(t);
  }, [nobodyId]);

  useEffect(() => {
    if (!ev) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [ev]);

  // 11/19 끝났고 안 받은 보상이 있으면 받을 때까지 REMIND_MS마다 다시 알린다 (내 화면에만 — 사용자). 받기 기한도 같이
  const pending = (mine?.rows ?? []).filter((r) => r.done && r.reward && !r.claimed);
  const pendingKey = pending.map((r) => r.id).join(",");
  useEffect(() => {
    if (!pendingKey) return;
    const remind = () => {
      const rows = (urgentStore.getSnapshot().mine?.rows ?? []).filter((r) => r.done && r.reward && !r.claimed);
      if (!rows.length) return;
      const soonest = Math.min(...rows.map((r) => r.end + URGENT_CLAIM_MS)) - Date.now();
      showToast(`받지 않은 긴급 의뢰 보상이 ${rows.length > 1 ? `${rows.length}개 ` : ""}있어요. ${urgentClaimLeft(soonest)} 안에 캠핑장행 정류장 왼쪽 의뢰 게시판에서 받아 가세요.`, 7_000);
    };
    if (!toasted.current.has(pendingKey)) {
      toasted.current.add(pendingKey);
      remind();
    }
    const t = setInterval(remind, REMIND_MS);
    return () => clearInterval(t);
  }, [pendingKey]);

  if (!ev || scene === "hunt" || scene === "minigame") return null;
  const live = now < ev.end;
  const left = ev.end - now;
  const hurry = live && left <= URGENT_LAST_MS;
  const pct = ev.goal > 0 ? Math.floor((ev.n * 100) / ev.goal) : 0;
  const stage = urgentStage(ev.n, ev.goal);
  const fest = ev.festUntil > now;
  const d = URGENT_DEF[ev.kind];
  // 불꽃축제: 축제가 열린 처음 30초 (게임이 폭죽을 쏘는 시간과 같은 기준 festUntil − FEST_MS) — 이 동안은 막대 자리에 타이머
  const fwLeft = fest ? ev.festUntil - FEST_MS + FEST_FIREWORK_MS - now : 0;
  const fireworks = fwLeft > 0 && fwLeft <= FEST_FIREWORK_MS;
  // 끝난 뒤: 아무도 안 냈으면 한 줄만 몇 초. 냈으면 결과 + 보상 한 줄 (내 것을 아직 모르면 보상 줄은 비운다)
  const nobody = !live && ev.n <= 0;
  const myRow = mine?.rows.find((r) => r.id === ev.id) ?? null;
  const iGave = mine ? !!myRow && myRow.mine > 0 : null;
  // 11/22 100%를 넘긴 판의 1·2·3등은 「2등이라 도장 3개를 더 받았어요」까지 (받기 전엔 받을 보상의 순위, 받은 뒤엔 받은 기록의 순위)
  // 12/9 새 규칙(rv 2)은 순위 대신 「전체의 32%를 내서 도장 3개를 더 받아요」
  const myPrize = myRow?.claimed ?? myRow?.reward ?? null;
  const myRank = myPrize?.rank ?? 0;
  const myShare = myPrize && (myPrize.rv ?? 1) >= 2 ? { pct: myPrize.share ?? 0, stamps: myPrize.shareStamps ?? 0, king: !!myPrize.king } : undefined;
  const rewardLine = live || nobody ? "" : urgentRewardLine({ n: ev.n, goal: ev.goal, mine: iGave, claimed: !!myRow?.claimed, rank: myRank, share: myShare });
  const canClaim = !live && !!myRow?.reward && !myRow.claimed;
  // 11/22 약초·광석·발굴품 의뢰 동안 그 지점이 5분마다 모두 다시 핀다 (lib/forage/rules nodeBloomRule)
  const regrow = live ? URGENT_REGROW_LINE[ev.kind] : null;

  return (
    <>
      {/* 11/22 시작 알림은 마을 소식 가운데 표시 하나로 (서버 공지 urg-<id>-a0). 이 막대의 사이렌 창은 같은 말을 한 번 더 띄워 창이 두 개였다 */}
      {/* 11/22 터치: 칩·펼친 막대는 왼쪽 위 칩 묶음 맨 앞으로 (TopLeftCluster). 시작 알림은 제자리 */}
      <TopLeftItem kind="urgent">
        {fireworks && coarse && !open && (
          <div ref={space} className={u.chipRow}>
            <button type="button" className={u.chip} data-fest onClick={toggle} aria-expanded={false} aria-label={`불꽃축제 남은 시간 ${mmss(fwLeft)}, 펼치기`}>
              <span className={u.fwSpark} aria-hidden="true">
                ✦
              </span>
              <span className={u.chipFest}>불꽃축제</span>
              <span className={u.chipClock}>{mmss(fwLeft)}</span>
            </button>
          </div>
        )}
        {fireworks && (!coarse || open) && (
          <TopLeftPop kind="urgent">
          <div ref={space} className={u.fwTimer} data-open={coarse || undefined} onClick={coarse ? toggle : undefined} role="status" aria-label={`불꽃축제 남은 시간 ${mmss(fwLeft)}`}>
            <span className={u.fwSpark} aria-hidden="true">
              ✦
            </span>
            <b>불꽃축제</b>
            <span className={u.fwClock}>{mmss(fwLeft)}</span>
            <small>목표의 150%를 채웠어요! 모닥불이 1시간 동안 금빛으로 타요.</small>
          </div>
          </TopLeftPop>
        )}
        {hidden !== ev.id && !fireworks && nobody && coarse && (
          <div ref={space} className={u.chipRow} role="status" aria-label="긴급 의뢰">
            <span className={u.chip} data-done>
              <span className={u.tag}>긴급 끝</span>
              <span className={u.chipText}>아무도 오지 않았어요</span>
            </span>
            <button type="button" className={u.chipClose} onClick={() => setHidden(ev.id)} aria-label="긴급 의뢰 막대 닫기">
              ×
            </button>
          </div>
        )}
        {hidden !== ev.id && !fireworks && nobody && !coarse && (
          <div ref={space} className={u.hud} data-done role="status" aria-label="긴급 의뢰">
            <div className={u.hudTop}>
              <span className={u.endLine}>{URGENT_NOBODY_LINE}</span>
              <button type="button" className={u.close} onClick={() => setHidden(ev.id)} aria-label="긴급 의뢰 막대 닫기">
                ×
              </button>
            </div>
          </div>
        )}
        {hidden !== ev.id && !fireworks && !nobody && coarse && !open && (
          <div ref={space} className={u.chipRow} role="status" aria-label="긴급 의뢰">
            <button
              type="button"
              className={u.chip}
              data-hurry={hurry || undefined}
              data-done={!live || undefined}
              data-fest={fest || undefined}
              onClick={toggle}
              aria-expanded={false}
            >
              <span className={u.tag}>{live ? "긴급" : "긴급 끝"}</span>
              {live && (
                <span className={u.chipClock} aria-label={`남은 시간 ${clockText(left)}`}>
                  {clockText(left)}
                </span>
              )}
              <span className={u.chipPct}>{pct}%</span>
              {canClaim && <span className={u.chipClaim}>보상</span>}
              <span className="visually-hidden">, 펼치기</span>
            </button>
            {!live && (
              <button type="button" className={u.chipClose} onClick={() => setHidden(ev.id)} aria-label="긴급 의뢰 막대 닫기">
                ×
              </button>
            )}
          </div>
        )}
        {hidden !== ev.id && !fireworks && !nobody && (!coarse || open) && (
          <TopLeftPop kind="urgent">
          <div
            ref={space}
            className={u.hud}
            data-hurry={hurry || undefined}
            data-done={!live || undefined}
            data-fest={fest || undefined}
            data-open={coarse || undefined}
            onClick={coarse ? toggle : undefined}
            role="status"
            aria-label="긴급 의뢰"
          >
            <div className={u.hudTop}>
              {/* 터치 화면은 칩과 같이 짧게 (좁은 막대 첫 줄에 남은 시간·접기까지 들어가게) */}
              <span className={u.tag}>{coarse ? (live ? "긴급" : "긴급 끝") : live ? "긴급 의뢰" : "긴급 의뢰 끝"}</span>
              <span className={u.what}>
                {d.label} {ev.goal}
                {d.unit}
              </span>
              {/* 11/22 데스크톱은 한 줄에 모은 수·%. 받을 보상이 있으면 그 옆에 작게 */}
              {!coarse && (
                <span className={u.nums}>
                  {ev.n}/{ev.goal} · <span className={u.pct}>{pct}%</span>
                </span>
              )}
              {!coarse && canClaim && <span className={u.claimTag}>보상 받기</span>}
              {live ? (
                <span className={u.clock} aria-label={`남은 시간 ${clockText(left)}`}>
                  {clockText(left)}
                </span>
              ) : null}
              {coarse && (
                <button
                  type="button"
                  className={u.fold}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle();
                  }}
                  aria-expanded={true}
                  aria-label="긴급 의뢰 접기"
                >
                  ▴
                </button>
              )}
              {!live && (
                <button
                  type="button"
                  className={u.close}
                  onClick={(e) => {
                    e.stopPropagation();
                    setHidden(ev.id);
                  }}
                  aria-label="긴급 의뢰 막대 닫기"
                >
                  ×
                </button>
              )}
            </div>
            <div className={u.bar} aria-hidden="true">
              <span className={u.fill} style={{ width: fill(ev.n, ev.goal) }} />
              <i className={u.mark} style={{ left: "33.333%" }} data-on={stage >= 50 || undefined} />
              <i className={u.mark} style={{ left: "66.667%" }} data-on={stage >= 100 || undefined} />
            </div>
            {coarse ? (
              <>
                <div className={u.hudBottom}>
                  <span>
                    {ev.n} / {ev.goal}
                    {d.unit}
                  </span>
                  {live ? <span className={u.pct}>{pct}%</span> : <span className={u.result}>{urgentFilled(ev.kind, ev.n, ev.goal, !!ev.early)}</span>}
                  {live && <span className={u.hudHint}>캠핑장행 정류장 왼쪽 게시판</span>}
                </div>
                {regrow && (
                  <div className={u.hudReward}>
                    <span>{regrow}</span>
                  </div>
                )}
                {!live && (rewardLine || canClaim) && (
                  <div className={u.hudReward}>
                    {rewardLine && <span>{rewardLine}</span>}
                    {canClaim && <span className={u.claimHint}>게시판에서 보상 받기</span>}
                  </div>
                )}
              </>
            ) : (
              // 11/22 데스크톱: 막대는 낮은 한 줄로 두고 안내·결과·보상 줄은 마우스를 올리면 막대 아래에 펼친다 (높이가 바뀌지 않게 겹쳐 띄움)
              <div className={u.more}>
                {live ? (
                  <>
                    <span>캠핑장행 정류장 왼쪽 의뢰 게시판에 내면 서버 전체 막대가 차요.</span>
                    <span>눈금 50%·100%를 넘기면 보상이 커지고, 150%(끝)까지 채우면 불꽃축제가 열려요.</span>
                    {/* 11/22 100%를 넘긴 판의 보너스 (12/9 새 규칙은 낸 비율) */}
                    <span>{urgentBonusHint(ev.rv)}</span>
                    {regrow && <span>{regrow}</span>}
                  </>
                ) : (
                  <span className={u.result}>{urgentFilled(ev.kind, ev.n, ev.goal, !!ev.early)}</span>
                )}
                {!live && rewardLine && <span>{rewardLine}</span>}
                {canClaim && <span className={u.claimHint}>캠핑장행 정류장 왼쪽 게시판에서 보상 받기</span>}
              </div>
            )}
          </div>
          </TopLeftPop>
        )}
      </TopLeftItem>
    </>
  );
}
