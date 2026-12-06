"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { BRANCH_INFO, BRANCHES, HOTBAR_SIZE, SKILLS, skillById, TIERS, type BranchId, type SkillDef, type SkillId } from "@/lib/rpg/catalog";
import type { CharacterAction } from "@/lib/rpg/client";
import { autoBlock, cleanAuto, fitsSlot, isUltimate, SKILL_SLOTS, ULT_SLOT } from "@/lib/rpg/hotbar";
import { checkLearn, rankCost, spentIn, spentPoints, tierGate, tierOpen } from "@/lib/rpg/skillRules";
import TranscendPanel, { TRANSCEND_TONE, TranscendTop, tPointsLeft, type TResetAsk } from "./TranscendPanel";
import {
  compareStats,
  josa,
  linkLines,
  requirements,
  SKILL_TEXT,
  skillTypes,
  TYPE_TAG_GLYPH,
  TYPE_TAG_LABEL,
  unlocks,
  type SkillTypeTag,
} from "@/lib/rpg/skillText";
import type { RpgView } from "@/lib/rpg/types";
import { toUi } from "@/lib/uiScale";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import RpgIcon from "./RpgIcon";
import { initialPick, keyPress, nextPick, slotLook, slotPress, type SlotAction } from "./skillPick";
import s from "./rpg.module.css";
import t from "./SkillTree.module.css";

// 스킬 트리 창: 위에 남은 포인트·초기화 비용, 갈래 탭(쓴 포인트), 가운데 트리 + 오른쪽 상세(휴대폰은 아래 시트), 맨 아래 단축 슬롯 줄.
// 단축 슬롯 놓기: 배운 액티브 노드를 슬롯으로 끌어다 놓기(마우스·터치) / 노드를 고르고 슬롯 누르기·숫자 키 1~5·F /
// 11/15 칸은 스킬 5칸(1~5) + 궁극기 칸(F). 궁극기는 F 칸에만, 나머지는 1~5에만 (lib/rpg/hotbar).
// 슬롯끼리 끌어서 바꾸기 / 슬롯에서 밖으로 끌어내면 빼기. 사냥 화면 단축 줄과 같은 데이터(character.hotbar)다.
// 선택·단축 칸 테두리 규칙은 skillPick.ts 한곳에 있다 (선택은 트리 스킬 하나뿐, 빈 곳·Esc로 해제).
// 규칙(단·선행·포인트·단축 칸)은 서버가 다시 검사한다 — 화면은 보여 주기만.

type Props = {
  view: RpgView;
  busy: boolean;
  onCharacter: (a: CharacterAction, ok?: string) => void;
};

type NodeState = "locked" | "open" | "learned" | "max";
type Drag = { id: SkillId; from: number | null; x: number; y: number };

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
/** 트리 좌표 (viewBox 300 × TIERS*ROW) */
const ROW = 96;
const cxOf = (sk: SkillDef) => sk.col * 100 + 50;
const cyOf = (sk: SkillDef) => (sk.tier - 1) * ROW + ROW / 2;
const DRAG_START_PX = 6;
/** 칸 이름: 1~5번 / 궁극기 칸(F) */
const slotName = (i: number) => (i === ULT_SLOT ? "궁극기(F) 칸" : `${i + 1}번 칸`);
const slotKey = (i: number) => (i === ULT_SLOT ? "F" : String(i + 1));
/** 범례 뒷부분 (넓은 데스크톱은 트리 아래 대신 설명 칸에) */
const LEGEND_MORE = "둥근 칸은 패시브예요. 선 위 숫자만큼 앞 스킬을 찍어야 열려요(숫자가 없으면 1랭크).";
const ULT_ONLY = "궁극기는 F 칸에만 들어가요.";
const NOT_ULT = "F 칸에는 5단 궁극기만 등록돼요. 다른 스킬은 1~5번 칸에 등록해요.";

/** 유형 태그 도트 아이콘 (7×7) */
function Glyph({ tag }: { tag: SkillTypeTag }) {
  const rows = TYPE_TAG_GLYPH[tag];
  return (
    <svg viewBox="0 0 7 7" width="14" height="14" aria-hidden="true" shapeRendering="crispEdges">
      {rows.flatMap((r, y) => [...r].map((ch, x) => (ch === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" /> : null)))}
    </svg>
  );
}

const names = (ids: SkillId[], max = 3) => {
  const n = ids.map((id) => skillById(id)?.name ?? id);
  return n.length > max ? `${n.slice(0, max).join("·")} 등 ${n.length}개` : n.join("·");
};

export function SkillPanel({ view, busy, onCharacter }: Props) {
  const c = view.character;
  const budget = spentPoints(c.skills) + c.skillPoints;
  const firstBranch = (BRANCHES.find((b) => spentIn(c.skills, b) > 0) ?? "ember") as BranchId;
  // 보는 갈래 + 눌러서 고른 스킬(없을 수 있음). 설명은 고른 스킬만 따라간다 (마우스 올림·포커스로는 안 바뀜)
  const [sel, setSel] = useState(() => initialPick(firstBranch));
  const { branch, picked } = sel;
  const [confirmReset, setConfirmReset] = useState(false);
  // 11/19 다섯째 탭: 초월 수련 (켜면 트리 대신 초월 수련 한 페이지)
  const [trans, setTrans] = useState(false);
  const [tAsk, setTAsk] = useState<TResetAsk>(null);
  const [sheet, setSheet] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<number | null>(null);
  // 서버 응답 전에 바로 보여 줄 단축 줄 (그 사이 view가 바뀌면 버린다)
  const [pending, setPending] = useState<{ base: (SkillId | null)[]; slots: (SkillId | null)[] } | null>(null);
  const hotbar = pending && busy && pending.base === c.hotbar ? pending.slots : c.hotbar;
  const suppressClick = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  // 12/6 「n랭크 필요」 배지가 줄 한가운데(두 칸 중심의 가운데)에 있어 위 칸 이름·아래 칸 그림에 가려졌다 → 그려진 칸을 재서 줄 위 빈자리로 옮긴다
  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;
    let alive = true;
    const run = () => alive && placeNeedBadges(tree, [t.icon, t.rank, t.key, t.nodeName], `.${t.band} span`);
    run();
    const ro = new ResizeObserver(run);
    ro.observe(tree);
    void document.fonts?.ready.then(run);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [branch, trans, hotbar, c.skills]);

  const rank = (id: SkillId) => c.skills[id] ?? 0;
  const stateOf = (sk: SkillDef): NodeState => {
    const r = rank(sk.id);
    if (r >= sk.maxLevel) return "max";
    if (r > 0) return "learned";
    return checkLearn(c.skills, sk.id, Infinity) ? "locked" : "open";
  };
  const canLearn = (sk: SkillDef) => !checkLearn(c.skills, sk.id, budget);
  /** 단축 칸에 놓을 수 없는 이유 (null이면 놓을 수 있음) */
  const slotBlock = (sk: SkillDef): string | null =>
    sk.kind === "passive"
      ? `${josa(sk.name, "은", "는")} 패시브라 배우면 항상 적용돼서 단축 칸에 등록할 필요가 없어요.`
      : rank(sk.id) === 0
        ? `${josa(sk.name, "을", "를")} 먼저 배워야 단축 칸에 등록할 수 있어요.`
        : null;

  const nodes = SKILLS.filter((x) => x.branch === branch);
  const info = BRANCH_INFO[branch];
  const d = picked ? skillById(picked) : undefined;
  const dRank = d ? rank(d.id) : 0;
  const dSlot = d ? hotbar.indexOf(d.id) : -1;
  const why = d ? checkLearn(c.skills, d.id, budget) : null;
  const pickBlock = d ? slotBlock(d) : null;
  /** 고른 스킬을 단축 칸에 넣을 수 있다 (배운 액티브) */
  const placeable = !!d && !pickBlock;
  const text = d ? SKILL_TEXT[d.id] : null;

  function place(id: SkillId, to: number | null) {
    const def = skillById(id)!;
    const block = slotBlock(def) ?? (to !== null && !fitsSlot(id, to) ? (isUltimate(id) ? ULT_ONLY : NOT_ULT) : null);
    if (block && to !== null) {
      setHint(block);
      return;
    }
    const next = [...hotbar];
    const from = next.indexOf(id);
    if (to === null) {
      if (from < 0) return;
      next[from] = null;
    } else {
      if (from === to) return;
      const prev = next[to];
      next[to] = id;
      if (from >= 0) next[from] = prev ?? null;
    }
    setPending({ base: c.hotbar, slots: next });
    setHint(null);
    const swapped = to !== null && from >= 0 && hotbar[to];
    onCharacter(
      { type: "hotbar", slots: next },
      to === null
        ? `${josa(def.name, "을", "를")} 단축 칸에서 해제했어요.`
        : swapped
          ? `${to + 1}번 칸과 ${from + 1}번 칸을 바꿨어요.`
          : `${josa(def.name, "을", "를")} ${slotName(to)}에 등록했어요.`,
    );
  }
  const pick = (b: BranchId) => setSel((p) => nextPick(p, { type: "branch", branch: b }));
  // 클릭·탭·Enter·Space(버튼 기본 동작) 모두 여기로 온다. 끌어다 놓은 뒤 따라온 click은 선택을 바꾸지 않는다
  const select = (id: SkillId) => {
    const afterDrag = suppressClick.current;
    setSel((p) => nextPick(p, { type: "press", id, afterDrag }));
    if (afterDrag) return;
    setSheet(true);
    setHint(null);
  };

  /** 단축 칸 누름·숫자 키의 결과(skillPick.ts가 정함)를 실제로 한다 */
  function runSlot(a: SlotAction, i: number) {
    switch (a.do) {
      case "place":
        return place(a.id, a.to);
      case "select":
        return select(a.id);
      case "hint":
        return setHint(
          a.why === "blocked"
            ? pickBlock
            : a.why === "ultOnly"
              ? ULT_ONLY
              : a.why === "notUlt"
                ? NOT_ULT
                : a.why === "already"
                  ? `${josa(d!.name, "은", "는")} 이미 ${slotName(i)}에 있어요. 빼려면 칸을 줄 밖으로 끌어내세요.`
                  : a.why === "pickFirst"
                    ? "스킬 트리에서 배운 액티브 스킬을 선택하고 숫자 키를 누르면 그 칸에 등록돼요."
                    : "배운 스킬을 선택하고 이 칸을 누르세요. 끌어다 놓아도 돼요.",
        );
    }
  }
  const clearPick = () => {
    setSel((p) => nextPick(p, { type: "clear" }));
    setSheet(false);
    setHint(null);
  };

  // 최신 값을 전역 포인터·키 처리기에서 읽는다
  const live = useRef({ busy, place, runSlot, clearPick, picked, placeable, hotbar });
  useEffect(() => {
    live.current = { busy, place, runSlot, clearPick, picked, placeable, hotbar };
  });

  // 숫자 키 1~5·F(궁극기 칸): 고른 스킬을 그 칸에 놓는다 · Esc: 고른 게 있으면 선택만 해제(창은 안 닫힘), 없으면 창이 닫힌다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const L = live.current;
      if (e.key === "Escape") {
        if (L.picked === null) return;
        e.preventDefault();
        L.clearPick();
        return;
      }
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const n = e.code === "KeyF" ? ULT_SLOT + 1 : Number(e.key);
      if (!Number.isInteger(n) || n < 1 || (n > SKILL_SLOTS && n !== ULT_SLOT + 1)) return;
      e.preventDefault();
      if (L.busy) return;
      L.runSlot(keyPress(L.picked, L.placeable, L.hotbar, n), n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── 끌어다 놓기 (마우스·터치 공통: 포인터 이벤트) ──
  function startPointer(e: ReactPointerEvent, id: SkillId, from: number | null) {
    if (e.button !== 0 || live.current.busy) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const def = skillById(id)!;
    const block = from === null ? slotBlock(def) : null;
    let started = false;
    const slotAt = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
      return el ? Number(el.dataset.slot) : null;
    };
    const move = (ev: PointerEvent) => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_START_PX) return;
        started = true;
        suppressClick.current = true;
        if (block) {
          setHint(block);
          end();
          return;
        }
      }
      ev.preventDefault();
      // 창(dialog)이 transform을 가져 fixed가 화면 기준이 아닐 수 있어서, 이 창 안 좌표로 그린다
      const box = wrapRef.current?.getBoundingClientRect();
      // 11/22 큰 화면 HUD 배율(zoom) 안의 CSS px로 (lib/uiScale)
      setDrag({ id, from, x: toUi(ev.clientX - (box?.left ?? 0)), y: toUi(ev.clientY - (box?.top ?? 0)) });
      setOver(slotAt(ev.clientX, ev.clientY));
    };
    const up = (ev: PointerEvent) => {
      end();
      if (!started || block) return;
      const to = slotAt(ev.clientX, ev.clientY);
      if (to !== null) live.current.place(id, to);
      else if (from !== null) live.current.place(id, null);
    };
    const cancel = () => end();
    function end() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      setDrag(null);
      setOver(null);
      // 끌고 난 뒤 따라오는 click은 무시한다
      setTimeout(() => (suppressClick.current = false), 0);
    }
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  const dockHint = drag
    ? drag.from !== null
      ? "다른 칸에 놓으면 위치가 바뀌고, 단축 칸 밖에 놓으면 해제돼요."
      : `${josa(skillById(drag.id)!.name, "을", "를")} 놓을 칸 위에서 손을 떼세요.`
    : (hint ??
      (!d
        ? `배운 스킬을 선택하고 칸이나 숫자 키(1~${SKILL_SLOTS})를 누르면 등록돼요. 궁극기는 F예요. 끌어다 놓아도 돼요.`
        : pickBlock
          ? pickBlock
          : isUltimate(d.id)
            ? `${josa(d.name, "은", "는")} 궁극기라 F 칸에만 등록돼요.${dSlot >= 0 ? " 지금 F 칸에 있어요." : ""} F 칸이나 F 키를 누르세요.`
            : `${dSlot >= 0 ? `${josa(d.name, "은", "는")} 지금 ${dSlot + 1}번 칸에 있어요. ` : ""}${josa(d.name, "을", "를")} 등록할 칸이나 숫자 키(1~${SKILL_SLOTS})를 누르세요.`));

  // 11/21 무료 초기화가 남았으면 비용 0
  const freeLeft = view.respecCost === 0 ? (c.freeRespec ?? 0) : 0;
  const resetLabel = freeLeft > 0 ? `무료 (${freeLeft}번 남음)` : `${view.respecCost}P`;
  // 창 바탕 톤: 보는 갈래 색 / 초월 수련은 금빛
  const tone = trans ? TRANSCEND_TONE : info;

  return (
    <div
      ref={wrapRef}
      className={cx(s.lobby, t.wrap)}
      data-dragging={drag ? "" : undefined}
      // 빈 곳(버튼·설명 밖)을 누르면 선택 해제. 끌어다 놓은 뒤 따라온 click은 무시
      onClick={(e) => {
        if (suppressClick.current) return;
        if ((e.target as HTMLElement).closest("button, a, input, select, textarea, label, aside")) return;
        clearPick();
      }}
      style={{ "--br": hex(tone.color), "--br-light": hex(tone.light), "--br-dark": hex(tone.dark) } as CSSProperties}
    >
      {c.treeNotice && (
        <div className={t.notice} role="status">
          <p>
            <b>스킬 트리가 개편됐어요.</b> 배운 스킬은 초기화되고 스킬 포인트 <b>{c.skillPoints}</b>개를 모두 돌려드렸어요. 네 갈래 중 원하는 갈래로 다시 찍어 보세요. 공격 스킬은 12랭크(궁극기 5랭크)까지 올릴 수 있어요.
          </p>
          <button type="button" className={cx(ui.button, ui.quiet)} disabled={busy} onClick={() => onCharacter({ type: "ackTree" })}>
            알겠어요
          </button>
        </div>
      )}

      {trans ? (
        <TranscendTop view={view} busy={busy} onCharacter={onCharacter} ask={tAsk} setAsk={setTAsk} />
      ) : (
        <header className={t.top}>
          <div className={t.pointBig} aria-label={`남은 스킬 포인트 ${c.skillPoints}`}>
            <span className={t.pointLabel}>남은 스킬 포인트</span>
            <b data-zero={c.skillPoints === 0 || undefined}>{c.skillPoints}</b>
            <span className={t.pointSub}>
              쓴 포인트 {spentPoints(c.skills)} / 받은 포인트 {budget}
            </span>
          </div>
          {view.superHunter && (
            <span className={t.super} title="테스트 서버의 운영자 계정이에요. 포인트가 넉넉하고 레벨은 최대로 쳐요. 사냥터가 모두 열리고 초기화 횟수도 세지 않아요.">
              테스트 서버 슈퍼 계정
            </span>
          )}
          <div className={t.resetBox}>
            {!confirmReset ? (
              <>
                <span className={t.resetCost}>
                  초기화 비용 <b>{resetLabel}</b>
                  <small>{freeLeft > 0 ? "포인트는 안 빠져요" : `지갑 ${view.points.toLocaleString("ko-KR")}P에서 빠져요`}</small>
                </span>
                <button type="button" className={ui.button} disabled={busy || spentPoints(c.skills) === 0} onClick={() => setConfirmReset(true)}>
                  초기화
                </button>
              </>
            ) : (
              <span className={t.confirm} role="alert">
                {freeLeft > 0 ? "무료 초기화를 한 번 써서" : `${view.respecCost}P를 내고`} 스킬 포인트 {spentPoints(c.skills)}개를 모두 돌려받을까요? 단축 칸도 비워져요.
                <span className={t.confirmBtns}>
                  <button
                    type="button"
                    className={cx(ui.button, ui.primary)}
                    disabled={busy || view.points < view.respecCost}
                    onClick={() => {
                      setConfirmReset(false);
                      onCharacter({ type: "respec", cost: view.respecCost }, `스킬을 초기화하고 포인트 ${spentPoints(c.skills)}개를 돌려받았어요.`);
                    }}
                  >
                    {view.points < view.respecCost ? "포인트가 모자라요" : "초기화"}
                  </button>
                  <button type="button" className={cx(ui.button, ui.quiet)} onClick={() => setConfirmReset(false)}>
                    취소
                  </button>
                </span>
              </span>
            )}
          </div>
        </header>
      )}

      <div className={t.tabs} role="tablist" aria-label="스킬 갈래">
        {BRANCHES.map((b) => {
          const bi = BRANCH_INFO[b];
          const spent = spentIn(c.skills, b);
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={!trans && b === branch}
              className={t.tab}
              style={{ "--tab": hex(bi.color), "--tab-light": hex(bi.light) } as CSSProperties}
              onClick={() => {
                setTrans(false);
                pick(b);
              }}
            >
              <span className={t.tabName}>{bi.name}</span>
              <span className={t.tabRole}>{bi.role}</span>
              <span className={t.tabSpent}>
                <b>{spent}</b>P 씀
              </span>
              <span className={t.tabPips} aria-label={`열린 단 ${Array.from({ length: TIERS }, (_, i) => i + 1).filter((tier) => tierOpen(c.skills, b, tier)).length}/${TIERS}`}>
                {Array.from({ length: TIERS }, (_, i) => (
                  <i key={i} data-on={tierOpen(c.skills, b, i + 1) || undefined} />
                ))}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          role="tab"
          aria-selected={trans}
          className={t.tab}
          style={{ "--tab": hex(0xe0c36a), "--tab-light": hex(0xfff3c8) } as CSSProperties}
          onClick={() => {
            setTrans(true);
            clearPick();
          }}
        >
          <span className={t.tabName}>초월 수련</span>
          <span className={t.tabRole}>물공 · 마공</span>
          <span className={t.tabSpent}>
            <b>{tPointsLeft(view)}</b>P 남음
          </span>
        </button>
      </div>

      {trans ? (
        <TranscendPanel view={view} busy={busy} onCharacter={onCharacter} ask={tAsk} setAsk={setTAsk} />
      ) : (
      <div className={t.body}>
        <section className={t.treeCol} aria-label={`${info.name} 스킬 트리`}>
          <div ref={treeRef} className={t.tree} style={{ "--tree-ratio": `300 / ${TIERS * ROW}` } as CSSProperties}>
            {Array.from({ length: TIERS }, (_, i) => {
              const tier = i + 1;
              const open = tierOpen(c.skills, branch, tier);
              return (
                <div key={tier} className={t.band} data-open={open || undefined} style={{ top: `${(i / TIERS) * 100}%`, height: `${100 / TIERS}%` }}>
                  <span>
                    {tier}단
                    {tier > 1 && (open ? " · 열림" : ` · 잠김 ${spentIn(c.skills, branch, tier)}/${tierGate(tier)}`)}
                  </span>
                </div>
              );
            })}
            <svg className={t.lines} viewBox={`0 0 300 ${TIERS * ROW}`} preserveAspectRatio="none" aria-hidden="true">
              {nodes.flatMap((sk) =>
                (sk.requires ?? []).map((r) => {
                  const from = skillById(r.id)!;
                  const met = rank(r.id) >= r.level;
                  return (
                    <g key={`${r.id}-${sk.id}`} data-met={met || undefined} data-on={(met && rank(sk.id) > 0) || undefined}>
                      <line x1={cxOf(from)} y1={cyOf(from)} x2={cxOf(sk)} y2={cyOf(sk)} vectorEffect="non-scaling-stroke" />
                    </g>
                  );
                }),
              )}
            </svg>
            {nodes.flatMap((sk) =>
              (sk.requires ?? []).filter((r) => r.level > 1).map((r) => {
                const from = skillById(r.id)!;
                const met = rank(r.id) >= r.level;
                return (
                  <span
                    key={`need-${r.id}-${sk.id}`}
                    className={t.need}
                    data-met={met || undefined}
                    data-from={r.id}
                    data-to={sk.id}
                    style={{ left: `${(cxOf(from) + cxOf(sk)) / 6}%`, top: `${((cyOf(from) + cyOf(sk)) / 2 / (TIERS * ROW)) * 100}%` }}
                    title={`${from.name} ${r.level}랭크 필요`}
                  >
                    {r.level}
                  </span>
                );
              }),
            )}
            {nodes.map((sk) => {
              const st = stateOf(sk);
              const r = rank(sk.id);
              const slot = hotbar.indexOf(sk.id);
              const draggable = !slotBlock(sk);
              return (
                <button
                  key={sk.id}
                  type="button"
                  className={t.node}
                  data-skill={sk.id}
                  data-state={st}
                  data-passive={sk.kind === "passive" || undefined}
                  data-ult={(sk.kind === "active" && sk.tier === TIERS) || undefined}
                  data-can={(canLearn(sk) && st !== "max") || undefined}
                  data-drag={draggable || undefined}
                  data-lifted={drag?.id === sk.id || undefined}
                  aria-pressed={picked === sk.id}
                  aria-label={`${sk.name} ${r}/${sk.maxLevel}랭크${sk.kind === "passive" ? " 패시브" : ""}${st === "locked" ? " (잠김)" : ""}${slot >= 0 ? ` 단축 ${slot + 1}번` : ""}`}
                  style={{ left: `${cxOf(sk) / 3}%`, top: `${(cyOf(sk) / (TIERS * ROW)) * 100}%` }}
                  onClick={() => select(sk.id)}
                  onPointerDown={(e) => startPointer(e, sk.id, null)}
                >
                  <span className={t.icon}>
                    <RpgIcon art={sk.art} size={48} />
                    <span className={t.rank} data-full={st === "max" || undefined}>
                      {r}/{sk.maxLevel}
                    </span>
                    {slot >= 0 && (
                      <span className={t.key} aria-hidden="true">
                        {slot + 1}
                      </span>
                    )}
                  </span>
                  <span className={t.nodeName}>{sk.name}</span>
                </button>
              );
            })}
          </div>
          <p className={t.legend}>
            <i data-k="locked" /> 잠김 <i data-k="open" /> 찍을 수 있음 <i data-k="learned" /> 찍음 <i data-k="max" /> 최대.
            <span className={t.legendMore}>{LEGEND_MORE}</span>
          </p>
          <p className={t.branchDesc}>{info.desc}</p>
        </section>

        {!d || !text ? (
          <aside className={t.detail} data-empty aria-label="스킬 설명">
            <p className={t.emptyTitle}>
              {info.name} · {info.role}
            </p>
            <p className={cx(t.emptyText, t.emptyDesc)}>{info.desc}</p>
            <p className={t.emptyText}>스킬을 선택하면 설명과 배우기 버튼이 여기에 표시돼요.</p>
            <p className={t.emptyText}>스킬을 선택한 채 단축 칸이나 숫자 키(1~{SKILL_SLOTS})를 누르면 등록돼요. 궁극기는 F예요. 빈 곳이나 Esc를 누르면 선택이 해제돼요.</p>
            <p className={cx(t.emptyText, t.emptyDesc)}>{LEGEND_MORE}</p>
          </aside>
        ) : (
          <aside className={t.detail} data-sheet={sheet || undefined} aria-live="polite" aria-label={`${d.name} 설명`}>
            <button type="button" className={t.sheetClose} onClick={() => setSheet(false)} aria-label="설명 닫기">
              닫기 ✕
            </button>
            <div className={t.dHead}>
              <span className={t.dIcon} data-state={stateOf(d)} data-passive={d.kind === "passive" || undefined}>
                <RpgIcon art={d.art} size={48} />
              </span>
              <div className={t.dTitle}>
                <p className={t.dName}>{d.name}</p>
                <p className={t.dWhere}>
                  {BRANCH_INFO[d.branch].name} · {d.tier}단
                </p>
                <p className={t.dRank}>
                  <span className={t.pips} aria-hidden="true">
                    {Array.from({ length: d.maxLevel }, (_, i) => (
                      <i key={i} data-on={i < dRank || undefined} />
                    ))}
                  </span>
                  랭크 {dRank}/{d.maxLevel}
                </p>
              </div>
            </div>
            <ul className={t.tags} aria-label="스킬 유형">
              {skillTypes(d).map((tag) => (
                <li key={tag} data-tag={tag}>
                  <Glyph tag={tag} />
                  {TYPE_TAG_LABEL[tag]}
                </li>
              ))}
            </ul>
            {why && dRank < d.maxLevel && why.code === "NO_SKILL_POINTS" && <p className={t.warn}>{why.message} 레벨이 오르면 1포인트씩 받아요.</p>}
            <div className={t.actions}>
              <button
                type="button"
                className={cx(ui.button, !why && ui.primary, t.learnBtn)}
                disabled={busy || !!why}
                onClick={() => onCharacter({ type: "learn", skill: d.id }, `${d.name} ${dRank + 1}랭크를 찍었어요.`)}
              >
                {dRank >= d.maxLevel ? "최대 랭크예요" : why && why.code !== "NO_SKILL_POINTS" ? `잠김 · ${requirements(d, c.skills).find((r) => !r.ok)?.text ?? why.message}` : dRank ? `${dRank + 1}랭크로 올리기 · ${rankCost(dRank + 1)}포인트` : `배우기 · ${rankCost(1)}포인트`}
              </button>
              {d.kind === "active" && dRank > 0 && (
                <div className={t.quickSlots} role="group" aria-label={`${d.name} 단축 칸 고르기`}>
                  <span>단축 칸</span>
                  {Array.from({ length: HOTBAR_SIZE }, (_, i) => i)
                    .filter((i) => fitsSlot(d.id, i))
                    .map((i) => (
                      <button
                        key={i}
                        type="button"
                        className={t.quickSlot}
                        aria-pressed={dSlot === i}
                        disabled={busy}
                        onClick={() => (dSlot === i ? place(d.id, null) : place(d.id, i))}
                        title={dSlot === i ? `${slotName(i)}에서 해제` : `${slotName(i)}에 등록${hotbar[i] ? ` (${skillById(hotbar[i]!)!.name}과 자리 바꿈)` : ""}`}
                      >
                        {slotKey(i)}
                      </button>
                    ))}
                  {dSlot >= 0 && (
                    <button type="button" className={cx(ui.button, t.unslot)} disabled={busy} onClick={() => place(d.id, null)}>
                      빼기
                    </button>
                  )}
                </div>
              )}
              {d.kind === "passive" && <p className={t.note}>패시브는 배우면 항상 적용돼서 단축 칸에 등록할 필요가 없어요.</p>}
            </div>
            <p className={t.summary}>{text.summary}</p>
            {/* 11/19 연계 보너스 (대표 빌드): 핵심 ← 받침 랭크마다 +n%, 지금 오른 만큼 */}
            {linkLines(d.id, c.skills).map((l) => (
              <p key={l.text} className={t.tableNote} data-link={l.kind}>
                <b>{l.text}</b> · 지금 +{l.now}%{l.guard > 0 ? `, 받는 피해 −${l.guard}%` : ""}
              </p>
            ))}

            <table className={t.stats}>
              <thead>
                <tr>
                  <th scope="col">효과</th>
                  {dRank === 0 ? (
                    <>
                      <th scope="col">1랭크</th>
                      {d.maxLevel > 1 && <th scope="col">최대 {d.maxLevel}랭크</th>}
                    </>
                  ) : (
                    <>
                      <th scope="col">지금 {dRank}랭크</th>
                      {dRank < d.maxLevel && <th scope="col">다음 {dRank + 1}랭크</th>}
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {compareStats(d, Math.max(1, dRank), dRank === 0 ? (d.maxLevel > 1 ? d.maxLevel : null) : dRank < d.maxLevel ? dRank + 1 : null).map((row) => (
                  <tr key={row.label} data-changed={row.changed || undefined}>
                    <th scope="row">{row.label}</th>
                    <td>{row.a}</td>
                    {row.b !== null && <td>{row.b}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={t.tableNote}>피해 %는 내 공격력 기준이에요. 모닥불, 서리, 넋 스킬은 INT가, 삽자루 일꾼 스킬은 STR이 높을수록 강해져요. 거리는 화면의 점 개수예요.</p>

            {text.synergy.length > 0 && (
              <div className={t.block}>
                <p className={t.blockTitle}>함께 쓰면</p>
                <ul className={t.synergy}>
                  {text.synergy.map((sy) => (
                    <li key={sy.text}>
                      <span className={t.syIcons} aria-hidden="true">
                        {sy.with.slice(0, 3).map((id) => (
                          <span key={id} data-have={rank(id) > 0 || undefined}>
                            <RpgIcon art={skillById(id)!.art} size={16} />
                          </span>
                        ))}
                      </span>
                      <span>
                        <b>{josa(names(sy.with), "과", "와")} 함께 쓰면</b> {sy.text}.
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(d.tier > 1 || (d.requires ?? []).length > 0 || unlocks(d.id).length > 0) && (
              <div className={t.block}>
                <p className={t.blockTitle}>배우는 조건</p>
                <ul className={t.reqs}>
                  {requirements(d, c.skills).map((r) => (
                    <li key={r.text} data-ok={r.ok || undefined}>
                      {r.text} <span>({Math.min(r.have, r.need)}/{r.need})</span>
                    </li>
                  ))}
                  {d.tier === 1 && (d.requires ?? []).length === 0 && <li data-ok>1단이라 바로 배울 수 있어요</li>}
                </ul>
                {unlocks(d.id).length > 0 && (
                  <p className={t.unlocks}>
                    이 스킬을 찍으면 {unlocks(d.id).map((u) => `${u.def.name}(${u.level}랭크)`).join(", ")}가 열려요.
                  </p>
                )}
              </div>
            )}

            <p className={t.flavor}>“{text.flavor}”</p>

          </aside>
        )}
      </div>
      )}

      <section className={t.dock} aria-labelledby="rpg-hotbar" data-over={over !== null || undefined}>
        <div className={t.dockHead}>
          <h3 id="rpg-hotbar" className={t.dockTitle}>
            단축 스킬
          </h3>
          <span className={t.dockSub}>사냥 화면 아래 1~{SKILL_SLOTS}번 칸, F 칸과 같아요</span>
        </div>
        <p className={t.dockHint} data-warn={(!drag && !!hint) || undefined} role="status">
          {dockHint}
        </p>
        <div className={t.slots}>
          {Array.from({ length: HOTBAR_SIZE }, (_, i) => {
            const sk = skillById(hotbar[i] ?? "");
            const look = slotLook(i, hotbar, picked, placeable, drag, over);
            // 11/21 판마다 자동 되는 칸은 전부 켠 채로 시작 (lib/rpg/hotbar startAuto) — 저장값이 아니라 그 규칙대로 보인다
            const auto = !!sk && i < SKILL_SLOTS && !autoBlock(sk.id);
            return (
              <button
                key={i}
                type="button"
                data-slot={i}
                className={t.slot}
                data-filled={sk ? "" : undefined}
                data-ult={i === ULT_SLOT || undefined}
                data-auto={auto || undefined}
                data-mine={look.mine || undefined}
                data-preview={look.canPreview || undefined}
                data-over={look.previewNow || undefined}
                data-lifted={(drag && drag.from === i) || undefined}
                disabled={busy}
                aria-label={
                  look.mine
                    ? `${slotName(i)} ${sk!.name} (고른 스킬)`
                    : look.canPreview
                      ? `${slotName(i)}에 ${d!.name} 등록${sk ? ` (${josa(sk.name, "과", "와")} ${dSlot >= 0 ? "자리 바꿈" : "바꿔 넣기"})` : ""}`
                      : sk
                        ? `${slotName(i)} ${sk.name}${auto ? " (자동)" : ""}${d ? "" : ". 누르면 이 스킬을 고름, 끌어서 옮기기"}`
                        : `${slotName(i)} 비어 있음`
                }
                onPointerDown={(e) => sk && startPointer(e, sk.id, i)}
                onClick={() => runSlot(slotPress(picked, placeable, hotbar, i, suppressClick.current), i)}
              >
                <span className={t.slotNum}>{slotKey(i)}</span>
                {sk ? <RpgIcon art={sk.art} size={32} /> : <span className={t.slotEmpty} aria-hidden="true" />}
                <span className={t.slotName}>
                  {sk?.name ?? (i === ULT_SLOT ? "궁극기 칸" : "비어 있음")}
                  {auto && <small className={t.slotAuto}> 자동</small>}
                </span>
              </button>
            );
          })}
        </div>
        {/* 11/15 자동 스킬: 칸 자동은 사냥 중에 정하고(Shift+숫자·우클릭·폰은 칸 길게 누르기), 여기서는 궁극기 SP 남겨 두기만 */}
        <div className={t.autoRow}>
          <label className={t.autoKeep}>
            <input
              type="checkbox"
              checked={c.hotAuto?.keepUlt !== false}
              disabled={busy}
              onChange={(e) =>
                onCharacter(
                  { type: "hotbar", auto: { ...cleanAuto(c.hotAuto, c.hotbar), keepUlt: e.target.checked } },
                  e.target.checked ? "자동 스킬이 궁극기 SP를 남겨 둬요." : "자동 스킬이 궁극기 SP까지 써요.",
                )
              }
            />
            궁극기 쓸 SP는 남겨 두기
          </label>
          <span className={t.dockSub}>
            판을 시작하면 자동 사용이 되는 스킬이 모두 켜져요. 사냥 중 스킬 칸을 우클릭하면 그 칸만, X를 누르면 전체를 켜고 꺼요. 모바일은 스킬 칸을 길게 누르세요.
          </span>
        </div>
      </section>

      {drag && (
        <div className={t.ghost} style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <RpgIcon art={skillById(drag.id)!.art} size={48} />
          {over !== null ? <span>{slotName(over)}</span> : drag.from !== null ? <span>빼기</span> : null}
        </div>
      )}
    </div>
  );
}

type Box = { l: number; t: number; r: number; b: number };

/**
 * 12/6 「n랭크 필요」 배지 자리 잡기: 줄(앞 스킬 → 이 스킬) 위에서 칸(그림·랭크·단축 번호·이름)·단 이름과 안 겹치는 가장 가운데 자리.
 * 줄 위에 빈자리가 없으면(칸 사이가 좁은 낮은 창) 줄 옆으로 조금씩 비켜 본다. 위치는 CSS translate로만 옮긴다 (React가 쓰는 left·top은 그대로)
 */
function placeNeedBadges(tree: HTMLElement, partClasses: string[], labelSel: string) {
  const T = tree.getBoundingClientRect();
  if (T.width < 2 || T.height < 2) return;
  const rel = (r: DOMRect): Box => ({ l: r.left - T.left, t: r.top - T.top, r: r.right - T.left, b: r.bottom - T.top });
  // 칸(그림·랭크·단축 번호·이름) + 왼쪽 단 이름(「2단 · 열림」)
  const blocks = [...tree.querySelectorAll<HTMLElement>([...partClasses.map((c) => `button .${c}`), labelSel].join(","))].map((e) => rel(e.getBoundingClientRect()));
  const center = (id: string | undefined) => {
    const icon = id ? tree.querySelector(`button[data-skill="${id}"] .${partClasses[0]}`) : null;
    if (!icon) return null;
    const r = rel(icon.getBoundingClientRect());
    return { x: (r.l + r.r) / 2, y: (r.t + r.b) / 2 };
  };
  const placed: Box[] = [];
  for (const badge of tree.querySelectorAll<HTMLElement>("[data-from][data-to]")) {
    badge.style.translate = "";
    const a = center(badge.dataset.from);
    const z = center(badge.dataset.to);
    if (!a || !z) continue;
    const w = badge.offsetWidth;
    const h = badge.offsetHeight;
    const len = Math.hypot(z.x - a.x, z.y - a.y) || 1;
    // 줄에 수직인 방향 (옆으로 비킬 때)
    const nx = -(z.y - a.y) / len;
    const ny = (z.x - a.x) / len;
    const free = (x: number, y: number) => {
      const b = { l: x - w / 2 - 1, t: y - h / 2 - 1, r: x + w / 2 + 1, b: y + h / 2 + 1 };
      if (b.l < 0 || b.t < 0 || b.r > T.width || b.b > T.height) return false;
      return ![...blocks, ...placed].some((o) => b.l < o.r && b.r > o.l && b.t < o.b && b.b > o.t);
    };
    let best: { x: number; y: number; score: number } | null = null;
    for (let i = 0; i <= 30; i++) {
      const f = 0.2 + (0.6 * i) / 30;
      for (let off = 0; off <= 64; off += 2) {
        for (const sgn of off ? [1, -1] : [1]) {
          const x = a.x + (z.x - a.x) * f + nx * off * sgn;
          const y = a.y + (z.y - a.y) * f + ny * off * sgn;
          // 옆으로 비킬 땐 되도록 오른쪽으로 (배지마다 왼쪽·오른쪽이 섞이지 않게)
          const score = Math.abs(f - 0.5) * len + off * 3 + (nx * sgn * off < 0 ? 40 : 0);
          if ((!best || score < best.score) && free(x, y)) best = { x, y, score };
        }
      }
    }
    if (!best) continue;
    const home = rel(badge.getBoundingClientRect());
    // 원래 자리(퍼센트 left·top = 두 칸 기준점의 가운데)에서 고른 자리까지
    const dx = best.x - (home.l + home.r) / 2;
    const dy = best.y - (home.t + home.b) / 2;
    badge.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
    placed.push({ l: best.x - w / 2, t: best.y - h / 2, r: best.x + w / 2, b: best.y + h / 2 });
  }
}
