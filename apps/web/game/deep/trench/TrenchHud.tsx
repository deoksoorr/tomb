"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import AvatarSprite from "@/components/entry/AvatarSprite";
import { DEEP_ZONES } from "@/lib/deep/rules";
import { MATE_FISH } from "@/lib/deep/mates";
import type { TrenchStartInfo } from "@/lib/deep/trench";
import { TRENCH_BOXES, TRENCH_FINAL_SEC, TRENCH_HOLD_MAX, TRENCH_HOLD_SEC, TRENCH_PHASE_SEC, TRENCH_PHASES, TRENCH_REF_DPS, TRENCH_RUN_SEC, trenchBetterOf, trenchMan, trenchLiveRank, trenchRankCmp, type TrenchRankRec } from "@/lib/deep/trenchRules";
import { bridge } from "../../bridge";
import cs from "../../chairman/chairman.module.css";
import ds from "../deep.module.css";
import coral from "../coral/coral.module.css";
import type { DeepResultEv } from "../types";
import type { TrenchHud } from "./types";
import t from "./trench.module.css";
// 결과 창 틀은 심해 공통 결과 창 (일반 사냥터 결과 창과 같은 배치 — game/deep/DeepResultFrame)
import DeepResultFrame from "../DeepResultFrame";
import rs from "@/components/rpg/rpg.module.css";
import ui from "@/components/ui/ui.module.css";

// 12/5 해구의 결재권자 오버레이 (DeepOverlay가 zone "boss"일 때 띄운다 — 시안 boss.mp4 · boss_phone.mp4 그대로).
//  12/6 운영자 2차 「피해량 칸은 왼쪽 위(산호 미로처럼), 회장님 독대랑 맞추고 레이스 현황도 거기에」:
//  PC: 왼쪽 위 사냥 HUD 칸(이름·처치·HP·SP) 바로 밑 — 심해 잠수 줄과 같은 RunHud panelExtra(DeepOverlay가 끼운다)에 회장님 독대 피해 계기판
//      (game/chairman .meter 그대로 — 이번 판 피해 · 초당 · 이번 주 최고 · 시간 칸) + 피해 구간 상자 띠(작게) + 주간 레이스 현황(위 순위 줄 + 내 줄 · 운영자 제외)
//  폰: 심해 잠수·산호 미로 칩 자리(멈춤 단추 밑 오른쪽)에 회장님 독대 폰 피해 숫자(눌러서 자세히 칸 — 초당·최고·시간·상자·레이스)
//  판교 회장님 판 화면 재사용: 처음 보는 기술 상자(보스 아래·내 캐릭터 위) · 단계 카드(PHASE n). 그 밖: 상자 알림 · 인사 발령문 · 수압 · 판 끝 큰 글자 · 결과 창

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const boxText = (b: (typeof TRENCH_BOXES)[number]) => <>진주 {b.pearls}</>;
/** 주간 레이스 1~3위 보상 (기획서 「주간 레이스 보상」) */
const RACE_PAY = [
  { rank: 1, text: "1,000P + 진주 120 + 인장 2" },
  { rank: 2, text: "600P + 진주 80 + 인장 1" },
  { rank: 3, text: "300P + 진주 50 + 인장 1" },
] as const;

// 판 시작 정보 (rpg:play에 실려 온다 — 패널이 뜨기 전에 오므로 모듈에 잡아 둔다)
let startInfo: (TrenchStartInfo & { me: string }) | null = null;
bridge.on("rpg:play", (p) => {
  if (p.deep?.zone === "boss") startInfo = p.deep.trench ? { ...p.deep.trench, me: p.deep.acct } : null;
});

type Row = { rank: number; name: string; score: number; me: boolean; color?: string; body?: string; out?: boolean; killMs?: number };
/** 판 시작 때 받는 순위 줄 수 (lib/deep/trench TRENCH_TOP_N — 서버 파일이라 여기 따로 적는다) */
const TOP_N = 5;
/** 이번 주 순위 줄 (내 줄은 이번 주 기록과 이번 판 중 순위가 좋은 쪽) — 위 n줄 + 내 줄이 밖이면 맨 아래.
 *  12/6 받은 줄(위 5줄)보다 아래면 몇 위인지 모른다 → 시작 때 내 순위(이번 판이 내 기록을 못 넘었을 때) 아니면 rank null(「5위 밖」) — 예전엔 31위여도 「6위」로 보였다.
 *  12/6 운영자: 처치한 사람은 처치 못 한 사람보다 늘 위 · 처치끼리는 처치 시간 짧은 순 · 처치 못 한 사람끼리는 피해 순 (lib/deep/trenchRules trenchRankCmp — 서버와 같은 비교) */
function liveRows(info: (TrenchStartInfo & { me: string }) | null, live: number, n = 5, liveKill?: number): { rows: Row[]; rank: number | null; outOf: number } {
  const others = (info?.top ?? []).filter((r) => !r.me);
  const old: TrenchRankRec | null = info?.mine && info.mine.score > 0 ? { score: info.mine.score, ...(info.mine.killMs !== undefined ? { killMs: info.mine.killMs } : {}) } : null;
  const cur: TrenchRankRec = { score: live, ...(liveKill !== undefined ? { killMs: liveKill } : {}) };
  // 이번 주 내 줄에 남는 기록 (같으면 먼저 낸 이번 주 기록 — 서버도 더 좋을 때만 바꾼다)
  const best = trenchBetterOf(old, live > 0 || liveKill !== undefined ? cur : null);
  const meName = info?.top.find((r) => r.me)?.name ?? info?.me ?? "나";
  const exact = trenchLiveRank(info?.top ?? [], old, cur);
  const below = (info?.top.length ?? 0) >= TOP_N && !info?.top.some((r) => r.me) && exact > others.length;
  const rank = !below ? exact : info?.mine && best === old ? info.mine.rank : null;
  const me = best ? { ...(info?.meLook ?? {}), ...(best.killMs !== undefined ? { killMs: best.killMs } : {}) } : {};
  const list: Row[] = [...others.map((r) => ({ ...r, me: false })), ...(best ? [{ rank: 0, name: meName, score: best.score, me: true, ...me }] : [])].sort((a, b) => trenchRankCmp(a, b) || (a.me ? 1 : -1));
  const rows = list.slice(0, n).map((r, i) => ({ ...r, rank: i + 1 }));
  if (best && !rows.some((r) => r.me)) rows[rows.length - 1] = { rank: rank ?? others.length + 1, ...(rank === null ? { out: true } : {}), name: meName, score: best.score, me: true, ...me };
  return { rows, rank, outOf: others.length };
}

function Chest({ on }: { on: boolean }) {
  return <i className={cx(t.chest, on && t.chestOn)} aria-hidden="true" />;
}

/** 상자 칸 자리: 다섯 칸의 가운데 (10·30·50·70·90%) — 피해량은 칸 사이를 곧게 이어 채운다 (200만이 띠 4%에 몰리지 않게) */
const boxPos = (i: number) => ((i + 0.5) / TRENCH_BOXES.length) * 100;
function boxFill(damage: number, hp: number): number {
  let lo = 0;
  for (let i = 0; i < TRENCH_BOXES.length; i++) {
    const hi = TRENCH_BOXES[i].dmg;
    const p0 = i ? boxPos(i - 1) : 0;
    if (damage < hi) return p0 + ((boxPos(i) - p0) * Math.max(0, damage - lo)) / (hi - lo);
    lo = hi;
  }
  const last = boxPos(TRENCH_BOXES.length - 1);
  return Math.min(100, last + ((100 - last) * (damage - lo)) / Math.max(1, hp - lo));
}

/** 피해 구간 상자 띠 (넣은 피해량 200만·500만·1,000만·2,000만·3,500만 — 처치하면 다). 폰은 칸 글자 없이 「다음 2,000만」만 */
function Boxes({ damage, hp, killed, phone }: { damage: number; hp: number; killed: boolean; phone: boolean }) {
  const on = (d: number) => killed || damage >= d;
  const opened = TRENCH_BOXES.filter((b) => on(b.dmg)).length;
  const next = TRENCH_BOXES.find((b) => !on(b.dmg));
  return (
    <div className={cx(t.boxes, phone && t.boxesPh)} aria-label={`피해 구간 상자 ${opened}/${TRENCH_BOXES.length} · 넣은 피해 ${fmt(damage)}`}>
      {!phone && <p className={t.bk}>피해 구간 상자 · 넣은 피해량</p>}
      {phone && <span className={t.bkPh}>{next ? `상자 ${opened}/${TRENCH_BOXES.length} · 다음 ${trenchMan(next.dmg)}` : `상자 ${opened}/${TRENCH_BOXES.length}`}</span>}
      <div className={t.track}>
        <span className={t.fill} style={{ width: `${killed ? 100 : boxFill(damage, hp)}%` }} />
        {TRENCH_BOXES.map((b, i) => (
          <span key={b.dmg} className={cx(t.mark, on(b.dmg) && t.markOn)} style={{ left: `${boxPos(i)}%` }}>
            <Chest on={on(b.dmg)} />
            {!phone && <small>{trenchMan(b.dmg)}</small>}
            {!phone && <em>{boxText(b)}</em>}
          </span>
        ))}
      </div>
    </div>
  );
}

/** 시간 칸 (회장님 독대 계기판 시간 칸과 같은 모양): 남은 시간 · 다음 단계까지(3단계면 「분노」) · 다음 필살기 */
function times(hud: TrenchHud): { left: string; phLabel: string; ph: string; rage: boolean; fin: string } {
  const el = hud.elapsedMs;
  const nextPh = TRENCH_PHASE_SEC.find((s) => s * 1000 > el);
  const nextFin = TRENCH_FINAL_SEC.find((s) => s * 1000 > el);
  return {
    left: clock(hud.leftMs),
    phLabel: nextPh !== undefined ? "다음 단계까지" : "지금 단계",
    ph: nextPh !== undefined ? clock(nextPh * 1000 - el) : "분노",
    rage: nextPh === undefined,
    fin: nextFin !== undefined ? clock(nextFin * 1000 - el) : "—",
  };
}
/** 이번 주 내 최고 (판 시작 때 받은 기록 — 연습 판은 기록이 안 남는다) */
const weekBest = () => startInfo?.mine?.score ?? 0;
/** 초당 피해 막대 기준 (회장님 독대: 최고 기록 / 300초 — 결재권자는 기준 캐릭터 ★67 초당의 2배보다 작게는 안 잡는다) */
const heatOf = (dps: number, best: number) => Math.min(1, dps / Math.max(TRENCH_REF_DPS * 2, best / TRENCH_RUN_SEC));

/** 주간 레이스 현황 (위 순위 줄 + 내 줄 — 판 시작 때 받은 순위에 이번 판을 넣어 바로 바꾼다. 운영자 줄은 서버가 뺀다) */
function Race({ hud, n }: { hud: TrenchHud; n: number }) {
  const liveKill = hud.damage >= hud.hp ? Math.max(0, TRENCH_RUN_SEC * 1000 - hud.leftMs) : undefined;
  const live = Math.min(hud.damage, hud.hp);
  const { rows, rank, outOf } = useMemo(() => liveRows(startInfo, live, n, liveKill), [live, n, liveKill]);
  return (
    <div className={t.race}>
      <p className={t.rankHead}>
        <b>주간 레이스</b>
        <span>{live > 0 || startInfo?.mine ? (rank === null ? `${outOf}위 밖` : `지금 ${rank}위`) : "이번 주"}</span>
      </p>
      <ol className={t.rows}>
        {rows.map((r) => (
          <li key={`${r.rank}-${r.name}`} className={cx(r.me && t.meRow, !r.out && r.rank <= 3 && t.top3)}>
            <span className={t.rn}>{r.out ? "–" : r.rank}</span>
            <span className={t.nm}>
              <i className={t.face} aria-hidden="true">
                <AvatarSprite color={r.color ?? "#9fc5a8"} body={r.body} scale={1} />
              </i>
              {r.name}
              {r.me ? " (나)" : ""}
            </span>
            <b title={`피해 ${fmt(r.score)}`}>{r.killMs !== undefined ? `처치 ${clock(r.killMs)}` : shortNum(r.score)}</b>
          </li>
        ))}
        {!rows.length && <li className={t.empty}>이번 주 기록이 아직 없어요</li>}
      </ol>
    </div>
  );
}

/**
 * PC 피해 계기판 — 회장님 독대 계기판(game/chairman ChairmanOverlay Meter · chairman.module.css .meter)과 같은 모양·같은 동작:
 * 숫자는 매 프레임 따라 오르고(DOM 글자만), 초당 피해 막대가 달아오르고, 최고 기록을 넘으면 금빛. 자리는 산호 미로 판 칸 자리
 */
function Meter({ hud }: { hud: TrenchHud }) {
  const cur = useRef(hud);
  useEffect(() => {
    cur.current = hud;
  }, [hud]);
  const root = useRef<HTMLDivElement>(null);
  const totalEl = useRef<HTMLParagraphElement>(null);
  const dpsEl = useRef<HTMLElement>(null);
  const heatEl = useRef<HTMLElement>(null);
  const progEl = useRef<HTMLElement>(null);
  const leftEl = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let shown = 0;
    let shownDps = 0;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const h = cur.current;
      const el = root.current;
      if (!el || !totalEl.current || !dpsEl.current || !heatEl.current || !progEl.current || !leftEl.current) return;
      shown += (h.damage - shown) * Math.min(1, dt * 10);
      if (h.damage < shown) shown = h.damage;
      shownDps += (h.dps - shownDps) * Math.min(1, dt * 4);
      const best = weekBest();
      const rec = best > 0 && h.damage > best;
      const heat = heatOf(shownDps, best);
      totalEl.current.textContent = fmt(shown);
      dpsEl.current.textContent = fmt(shownDps);
      heatEl.current.style.width = `${(heat * 100).toFixed(1)}%`;
      progEl.current.style.width = `${(best > 0 ? Math.min(1, shown / best) * 100 : 0).toFixed(1)}%`;
      leftEl.current.textContent = best <= 0 ? "첫 기록 도전 중" : rec ? "신기록 달성 중!" : `신기록까지 ${fmt(best - shown)}`;
      el.classList.toggle(cs.rec, rec);
      el.classList.toggle(cs.hot, heat > 0.75);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const tm = times(hud);
  return (
    <div className={t.sideMeter} data-trench-meter="">
      <div ref={root} className={cx(cs.meter, t.meterIn)} role="status" aria-label="이번 판 피해">
        <p className={cs.mk}>이번 판 피해</p>
        <p ref={totalEl} className={cs.total}>
          0
        </p>
        <div className={cs.row}>
          <span className={cs.dps}>
            초당 <b ref={dpsEl}>0</b>
          </span>
          <span className={cs.heat}>
            <i ref={heatEl} />
          </span>
        </div>
        <div className={cs.row}>
          <span className={cs.best}>
            이번 주 최고 <b>{fmt(weekBest())}</b>
          </span>
          <span ref={leftEl} className={cs.left} />
        </div>
        <span className={cs.prog}>
          <i ref={progEl} />
        </span>
        <dl className={cs.timers}>
          <div>
            <dt>남은 시간</dt>
            <dd>
              <b>{tm.left}</b>
            </dd>
          </div>
          <div className={cx(tm.rage && t.tRage)}>
            <dt>{tm.phLabel}</dt>
            <dd>
              <b>{tm.ph}</b>
            </dd>
          </div>
          <div>
            <dt>다음 필살기</dt>
            <dd>
              <b>{tm.fin}</b>
            </dd>
          </div>
        </dl>
        <Boxes damage={Math.min(hud.damage, hud.hp)} hp={hud.hp} killed={hud.damage >= hud.hp} phone />
        <Race hud={hud} n={4} />
      </div>
    </div>
  );
}

/** PC: 왼쪽 위 사냥 HUD 칸(RunHud panelExtra) 안 피해 계기판 — DeepOverlay가 결재권자 판일 때 끼운다 */
export function TrenchPanelExtra() {
  const [hud, setHud] = useState<TrenchHud | null>(null);
  useBridgeEvent("trench:hud", setHud);
  return hud ? <Meter hud={hud} /> : null;
}

/**
 * 폰 피해 숫자 — 회장님 독대 폰(game/chairman PhoneHud PhoneTop 「이번 판」 숫자)과 같은 모양: 누르면 자세히 칸.
 * 자리는 심해 잠수·산호 미로 칩 자리 (멈춤 단추 바로 밑 오른쪽 — coral.module.css .phWrap 그대로)
 */
function PhoneMeter({ hud }: { hud: TrenchHud }) {
  const [open, setOpen] = useState(false);
  const tm = times(hud);
  const best = weekBest();
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <div className={cx(ds.phWrap, coral.phWrap, t.sideChip)}>
      <button type="button" className={cx(cs.phDmg, t.chipDmg)} onPointerDown={stop} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`이번 판 피해 ${fmt(hud.damage)}. 누르면 자세히 봐요`}>
        <small>
          이번 판 피해 {open ? "▴" : "▾"}
        </small>
        <b>{fmt(hud.damage)}</b>
      </button>
      {open && (
        <section className={cx(cs.phSheet, t.chipSheet)} aria-label="이번 판 자세히" onPointerDown={stop}>
          <dl className={cs.phRows}>
            <div>
              <dt>초당 피해</dt>
              <dd>{fmt(hud.dps)}</dd>
            </div>
            <div>
              <dt>이번 주 최고</dt>
              <dd>{best > 0 ? fmt(best) : "첫 기록 도전 중"}</dd>
            </div>
            <div>
              <dt>{tm.phLabel}</dt>
              <dd>{tm.ph}</dd>
            </div>
            <div>
              <dt>다음 필살기</dt>
              <dd>{tm.fin}</dd>
            </div>
          </dl>
          <Boxes damage={Math.min(hud.damage, hud.hp)} hp={hud.hp} killed={hud.damage >= hud.hp} phone />
          <Race hud={hud} n={4} />
          <div className={cs.phPills}>
            <button type="button" className={cs.phPill} onClick={() => setOpen(false)}>
              닫기
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

type Box = { l: number; t: number; r: number; b: number };
/** 화면의 사냥 HUD 칸들 (단축 칸·우두머리 막대·위 판·능력치·위 단추·폰 위 판·결재권자 덧붙인 칸) — 「처음 보는 기술」 상자가 피할 자리 */
function hudBoxes(): Box[] {
  if (typeof document === "undefined") return [];
  const sel = ['[class*="hudBottom"] > *', '[class*="rpg-module"][class*="__boss"]', '[class*="hudPanel"]', '[class*="statBox"]', '[class*="statOpen"]', '[class*="topButtons"]', '[class*="huntTop"]', '[class*="trench-module"][class*="__side"]', '[class*="trench-module"][class*="__strip"]'];
  const out: Box[] = [];
  for (const el of document.querySelectorAll(sel.join(","))) {
    const r = el.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  }
  return out;
}
/**
 * 「처음 보는 기술」 상자 자리: 보스를 가리지 않게 보스 아래 · 내 캐릭터 위 (좁으면 캐릭터 아래). 사냥 HUD 칸(단축 칸·체력 막대 …)과 겹치면 그 위로 올리고,
 * 그래도 자리가 없으면(낮은 가로 화면) 작은 한 줄 상자로 왼쪽 가운데 빈 자리
 */
function placeCaption(hud: TrenchHud, phone: boolean): { top: number; side: boolean; left?: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const capH = phone ? 74 : 84;
  const w = Math.min(380, vw - 32);
  const x0 = vw / 2 - w / 2;
  const x1 = vw / 2 + w / 2;
  const gap0 = hud.bossBottom + 4;
  const gap1 = hud.meTop - 6;
  // 12/6 마지막 확인(폰): 바닥 가운데(인사 발령 칸 이름 · 내 캐릭터 둘레)는 판 진행에 쓰는 자리라 비운다 →
  // 위 판·우두머리 막대 바로 아래 (보스 그림 위 — 잠깐 뜨는 상자라 보스 얼굴을 잠시 가리는 쪽이 칸 이름을 가리는 것보다 낫다)
  // 12/6 운영자 2차: 폰 피해 숫자가 왼쪽 위(위 판·우두머리 막대 아래)로 와서 → 그 밑으로
  if (phone) return { top: Math.round(underTop() + 6), side: false };
  // 12/6 마지막 확인: 보스 발밑(패턴 이름 띠 아래)과 내 캐릭터 사이에 안 들어가면 PC는 왼쪽 가운데 빈 자리로 (캐릭터 아래로 내리면 인사 발령 칸 이름을 덮었다)
  if (gap1 - gap0 < capH && !phone) return sideCaption(vh);
  let top = gap1 - gap0 >= capH ? Math.min(gap0 + (gap1 - gap0 - capH) / 2, gap0 + 40) : hud.meBottom + 10;
  top = Math.min(top, vh - capH - 8);
  const boxes = hudBoxes().filter((b) => b.l < x1 && b.r > x0);
  const hit = (tp: number) => boxes.find((b) => b.t < tp + capH && b.b > tp);
  for (let i = 0; i < 6; i++) {
    const h = hit(top);
    if (!h) break;
    top = h.t - capH - 6;
  }
  if (top >= 0 && !hit(top)) return { top, side: false };
  return sideCaption(vh);
}
/**
 * 왼쪽 빈 자리 (한 줄 작은 상자): 왼쪽 위 칸들(사냥 HUD 칸 — 피해 계기판이 붙어 길어졌다 · 능력치 칸) 아래.
 * 12/6 2차: 그 아래가 모자라면(1024×700 — 능력치 칸을 덮었다) 왼쪽 칸들 오른쪽 옆에
 */
function sideCaption(vh: number): { top: number; side: boolean; left?: number } {
  const capH = 58;
  const left = hudBoxes().filter((b) => b.l < 8 + 300 && b.t < vh * 0.8);
  const below = Math.max(8, ...left.map((b) => b.b + 6));
  if (below + capH <= vh - 110) return { top: below, side: true };
  const panel = left.filter((b) => b.t < vh * 0.4);
  return { top: Math.max(8, ...panel.map((b) => b.t)) + 70, side: true, left: Math.max(0, ...left.map((b) => b.r)) + 8 };
}

/** 판 안 HUD 전부 (DeepOverlay가 싸우는 동안 띄운다) */
/** 잠깐 뜨는 알림 (판 시작 · 단계 · 야근 모드 · 상자) — 한 번에 하나씩 줄 세워 보스 체력 막대 바로 아래 한 줄 띠로 */
type Notice = { key: number; text: string; sub?: string; tone: "gold" | "red" | "blue"; ms: number };
/** 보스 체력 막대(일반 사냥터 우두머리 막대) 아래 끝 (없으면 위 판 아래) — 알림 띠 자리 */
function stripTop(): number {
  if (typeof document === "undefined") return 64;
  const bar = document.querySelector('[class*="rpg-module"][class*="__boss"]')?.getBoundingClientRect();
  const top = document.querySelector('[class*="huntTop"]')?.getBoundingClientRect();
  const under = bar && bar.height > 2 ? bar.bottom : top && top.height > 2 ? top.bottom : 60;
  // 12/6 운영자 2차: 폰 세로처럼 좁으면 가운데 띠가 왼쪽 위 피해 숫자와 겹친다 → 그 밑으로 (띠 너비 약 360px로 어림)
  const chip = document.querySelector('[class*="trench-module"][class*="__chipDmg"]')?.getBoundingClientRect();
  const half = Math.min(180, window.innerWidth / 2 - 12);
  if (chip && chip.height > 2 && chip.right > window.innerWidth / 2 - half && chip.top < under + 40) return Math.max(under, chip.bottom) + 4;
  return under + 4;
}
/** 폰: 위 판·우두머리 막대·피해 숫자(펼친 칸 빼고 숫자만) 중 가장 아래 끝 — 「처음 보는 기술」 자리 */
function underTop(): number {
  if (typeof document === "undefined") return 64;
  const bar = document.querySelector('[class*="rpg-module"][class*="__boss"]')?.getBoundingClientRect();
  const top0 = document.querySelector('[class*="huntTop"]')?.getBoundingClientRect();
  const chip = document.querySelector('[class*="trench-module"][class*="__chipDmg"]')?.getBoundingClientRect();
  const under = bar && bar.height > 2 ? bar.bottom : top0 && top0.height > 2 ? top0.bottom : 64;
  // 가로 폰(낮은 화면)은 피해 숫자가 왼쪽 끝이라 가운데 상자와 안 겹친다
  return chip && chip.height > 2 && chip.right > window.innerWidth / 2 - 190 ? Math.max(under, chip.bottom) : under;
}

export function TrenchPanel() {
  // 폰 판 기준은 일반 사냥터 폰 HUD·카메라 여백(TrenchArena trenchCamPad)과 같다
  const phone = useMediaQuery("(max-width: 560px), (max-height: 520px)");
  const [hud, setHud] = useState<TrenchHud | null>(null);
  const [caption, setCaption] = useState<{ name: string; how: string; at: number } | null>(null);
  const [queue, setQueue] = useState<Notice[]>([]);
  const [cur, setCur] = useState<Notice | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [order, setOrder] = useState<string | null>(null);
  const push = (n: Omit<Notice, "key">) => setQueue((q) => [...q, { ...n, key: Date.now() + Math.random() }]);
  useBridgeEvent("trench:hud", setHud);
  useBridgeEvent("trench:ui", (u) => {
    if (u.kind === "caption") {
      setCaption({ name: u.name, how: u.how, at: Date.now() });
      // 처음 보는 기술이 먼저 — 떠 있던 알림은 상자가 걷힌 뒤 다시
      setCur((c) => {
        if (c) setQueue((q) => [c, ...q]);
        return null;
      });
    } else if (u.kind === "phase") push({ text: `PHASE ${u.n} · ${u.name}`, sub: u.sub, tone: u.n >= 3 ? "red" : "gold", ms: 1900 });
    else if (u.kind === "box") push({ text: `피해 ${trenchMan(u.at)} · 상자 진주 ${u.pearls}${u.points ? ` · ${u.points}P` : ""}`, tone: "gold", ms: 1800 });
    else if (u.kind === "hold") push({ text: `${clock(u.at * 1000)} 버팀 · 인장 ${u.seals}`, tone: "gold", ms: 1800 });
    else if (u.kind === "intro") push({ text: DEEP_ZONES.boss.name, sub: "주간 보스 · 혼자 도전 · 패턴 8개", tone: "gold", ms: 1700 });
    else if (u.kind === "ot") push({ text: "야근 모드 · 보스 피해 ×1.5", sub: "야근 연장 결재서를 못 부쉈어요 · 20초", tone: "gold", ms: 2200 });
    else if (u.kind === "over") {
      setQueue([]);
      setCur(null);
      setOver(u.text);
    } else if (u.kind === "order") setOrder(u.dept);
  });
  useEffect(() => {
    if (!caption) return;
    const id = setTimeout(() => setCaption(null), 3000);
    return () => clearTimeout(id);
  }, [caption]);
  // 알림 줄: 처음 보는 기술 상자가 없을 때 하나씩
  useEffect(() => {
    if (cur || caption || !queue.length) return;
    const [n, ...rest] = queue;
    const id = setTimeout(() => {
      setQueue(rest);
      setCur(n);
    }, 0);
    return () => clearTimeout(id);
  }, [cur, caption, queue]);
  useEffect(() => {
    if (!cur) return;
    const id = setTimeout(() => setCur(null), cur.ms);
    return () => clearTimeout(id);
  }, [cur]);
  if (!hud) return null;
  const cap = placeCaption(hud, phone);
  return (
    <>
      {/* 일반 사냥터 HUD(왼쪽 위 판·능력치·우두머리 막대·키 안내·멈춤·단축 칸)는 그대로 두고, 결재권자에만 있는 것(피해 계기판·피해 구간 상자·주간 레이스)만
          산호 미로 판 칸 자리에 회장님 독대 계기판 모양으로. PC는 인사 발령문·수압·회의 끌림을 오른쪽 아래 빈 자리에 (폰은 맵 위 떠 있는 것을 줄이려고 빼고 말풍선·바닥 표시로) */}
      {/* PC 계기판은 왼쪽 위 사냥 HUD 칸 안 (TrenchPanelExtra — DeepOverlay가 RunHud panelExtra로) */}
      {phone && <PhoneMeter hud={hud} />}
      {!phone && (order || hud.press || hud.pulled) && (
        <div className={t.side}>
          {order && (
            <div className={t.order} role="status">
              <p className={t.orderH}>인 사 발 령</p>
              <p>
                <b>{order}팀</b>만 남는다
              </p>
              <i className={t.orderSeal} aria-hidden="true">
                결재
              </i>
            </div>
          )}
          {hud.press && (
            <p className={t.press} role="status">
              <b>수압 ▲▲▲</b>
              <small>벽 안: 산소·HP 감소</small>
            </p>
          )}
          {hud.pulled && <p className={t.pulled}>회의에 끌려가는 중 · 이동 −50%</p>}
        </div>
      )}
      {caption && (
        <div key={`cap${caption.at}`} className={cx(cs.caption, t.caption, cap.side && t.capSide)} style={{ top: cap.top, ...(cap.left !== undefined ? ({ "--cap-left": `${cap.left}px` } as React.CSSProperties) : {}) }} role="note">
          <p className={cs.ck}>처음 보는 기술</p>
          <b>{caption.name}</b>
          <span>{caption.how}</span>
        </div>
      )}
      {cur && (
        <p key={cur.key} className={cx(t.strip, phone && t.stripPh, cur.tone === "red" && t.stripRed)} style={{ top: stripTop() }} role="status" aria-live="polite">
          <b>{cur.text}</b>
          {cur.sub && <small>{cur.sub}</small>}
        </p>
      )}
      {/* 야근 모드 20초: 화면이 형광등 아래 누렇게 (시안) */}
      {hud.overtimeMs > 0 && <div className={t.otTint} aria-hidden="true" />}
      {over && <p className={cx(t.over, phone && t.overPh)}>{over}</p>}
    </>
  );
}

/** 결과 칸에 들어가게 짧게 (908만 · 1.2억 — 정확한 값은 순위 줄에) */
const shortNum = (n: number) => (n >= 1e8 ? `${(n / 1e8).toFixed(n >= 1e9 ? 0 : 1)}억` : n >= 1e5 ? `${Math.round(n / 1e4).toLocaleString("ko-KR")}만` : fmt(n));
const END_HEAD: Record<DeepResultEv["end"], string> = {
  clear: "결재권자를 처치했어요!",
  died: "쓰러졌어요",
  time: "시간 종료",
  quit: "그만두고 올라왔어요",
};
const clock = (ms: number) => {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/**
 * 결과 창: 심해 공통 틀(game/deep/DeepResultFrame — 일반 사냥터 결과 창과 같은 배치)에 칸 내용만 넘긴다.
 * 보상 세 칸 = 초월 EXP · 심해 진주 · 결재권자의 인장, 안내 줄 = 주간 레이스 순위(▲) · 이번 주 순위 · 피해 구간 상자 · 1~3위 보상
 */
export function TrenchResult({ r }: { r: DeepResultEv }) {
  const w = r.reward;
  const tr = r.trench;
  const info = startInfo;
  const damage = tr?.damage ?? 0;
  const before = info?.mine?.rank ?? null;
  const now = tr?.race?.rank ?? null;
  // 12/6 받은 위 5줄 밖이면 내 줄 순위는 서버가 준 순위(now) — 예전엔 맨 아래 칸 번호(6)를 그대로 써서 「10위」 띠 밑에 「6」이 보였다
  const rows = liveRows(info, damage, 5, tr?.killed ? r.durationMs : undefined).rows.map((x) => (x.me && x.out && now !== null ? { ...x, rank: now, out: false } : x));
  const up = before !== null && now !== null && now < before ? before - now : 0;
  const boxes = tr?.boxes ?? [];
  const z = DEEP_ZONES.boss;
  return (
    <DeepResultFrame
      title={`${z.name} 결과`}
      headline={END_HEAD[r.end]}
      meta={`달물결 심해 · 주간 보스 · 혼자 5분 · 보스 체력 ${trenchMan(tr?.hp ?? 0)} 중 ${Math.floor(tr?.pct ?? 0)}% 깎음`}
      tone={r.end === "died" ? "lose" : r.end === "quit" ? "quit" : "win"}
      error={r.error ?? null}
      cells={w ? [{ value: shortNum(damage), label: "피해량" }, { value: `+${fmt(w.pearls)}`, label: "심해 진주" }, { value: `+${fmt(tr?.seals ?? 0)}`, label: "결재권자의 인장" }] : null}
      notes={
        w ? (
          <>
            <p className={ui.hint}>
              피해량 {fmt(damage)} · 초월 EXP +{fmt(w.tExp)}
            </p>
            {/* 12/6 판 포인트: 상자마다 20P + 버틴 2:30마다 40P + 처치 150P (적립은 일반 사냥과 같은 배수) */}
            <p className={ui.hint}>
              포인트 <b>+{fmt(w.points)}P</b>
              {tr?.pts && ` (상자 ${fmt(tr.pts.boxes)}P${tr.pts.survive ? ` · 버팀 ${tr.pts.survive}P` : ""}${tr.pts.kill ? ` · 처치 ${tr.pts.kill}P` : ""})`}
              {w.points < w.pointsRaw && ` · 포인트를 더 받을 수 없어서 ${fmt(w.pointsRaw)}P 중 ${fmt(w.points)}P만 받았어요`}
            </p>
            {now !== null && (
              <p className={t.rBand}>
                주간 레이스 · 결재권자 피해량 <b>{now}위</b>
                {up > 0 && <em> ▲{up}</em>}
                {tr?.race && !tr.race.improved && <small> (이번 주 최고 {tr.race.killMs !== undefined ? `처치 ${clock(tr.race.killMs)}` : fmt(tr.race.best)} 그대로)</small>}
              </p>
            )}
            {rows.length > 0 && (
              <ol className={cx(t.rows, t.rRows)} aria-label="이번 주 순위 (한 판 최고 피해량)">
                {rows.map((x) => (
                  <li key={`${x.rank}-${x.name}`} className={cx(x.me && t.meRow, !x.out && x.rank <= 3 && t.top3)}>
                    <span className={t.rn}>{x.out ? "–" : x.rank}</span>
                    <span className={t.nm}>
                      <i className={t.face} aria-hidden="true">
                        <AvatarSprite color={x.color ?? "#9fc5a8"} body={x.body} scale={1} />
                      </i>
                      {x.name}
                      {x.me ? " (나)" : ""}
                    </span>
                    <b title={`피해 ${fmt(x.score)}`}>{x.killMs !== undefined ? `처치 ${clock(x.killMs)}` : fmt(x.score)}</b>
                  </li>
                ))}
              </ol>
            )}
            {boxes.length > 0 && (
              <p className={ui.hint}>
                피해 구간 상자 {boxes.map((b) => trenchMan(b)).join("·")} 열림
              </p>
            )}
            {/* 12/6 인장은 2분 30초 버틸 때마다 1 (최대 2 · 처치하면 2 — 피해 상자에는 없다) — 판 안 알림과 같은 글 */}
            {tr && tr.seals > 0 && <p className={ui.hint}>{tr.killed ? `처치 · 인장 ${tr.seals}` : `${clock(Math.min(tr.seals, TRENCH_HOLD_MAX) * TRENCH_HOLD_SEC * 1000)} 버팀 · 인장 ${tr.seals}`}</p>}
            {tr?.mate && (
              <p className={ui.hint}>
                동료 물고기 「{MATE_FISH[tr.mate.species].name}」 {tr.mate.kind === "new" ? "을(를) 만났어요!" : `비늘 +1 (${tr.mate.scales})`}
              </p>
            )}
            {w.tLevels > 0 && (
              <p className={rs.levelUp} role="status">
                초월 레벨 업! ★{50 + w.tLevel}
              </p>
            )}
            <p className={ui.hint}>마감(월요일 새벽 5시) 1~3위 자동 지급: {RACE_PAY.map((p) => `${p.rank}위 ${p.text}`).join(" · ")}</p>
          </>
        ) : null
      }
      stats={[
        ["깎은 체력", `${Math.floor(tr?.pct ?? 0)}%${tr?.killed ? " (처치)" : ""}`],
        ["처치", `${fmt(r.kills)}마리`],
        ["걸린 시간", clock(r.durationMs)],
      ]}
      drops={w?.drops ?? []}
      dex={w}
      kills={r.killsBy}
      bossIds={["ds_kyul"]}
    />
  );
}

/** 결과 창 전에 쓰는 단계 이름 (멈춤 창) */
export const TRENCH_PAUSE_NOTE = "그만두면 그때까지 넣은 피해량을 기록해요";
export const TRENCH_PHASE_NAMES = TRENCH_PHASES.map((p) => p.name);
