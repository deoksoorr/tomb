"use client";

import { useEffect, useRef, useState } from "react";
import { bridge } from "@/game/bridge";
import { api } from "@/lib/api";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { meStore } from "@/lib/hooks/useMe";
import { showToast } from "@/lib/hooks/useToasts";
import { normalizeConcept } from "@/lib/mapConcept";
import { PRO_CPS, PRO_MANAGER, PRO_T, PRO_TALK, prologueTheme, skipTo, subAt, tapAdvance, typed } from "@/lib/prologue";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import { drawOffice, officeSize } from "./prologueOffice";
import styles from "./Prologue.module.css";

/**
 * 12/2 프롤로그 화면 겹 (사무실 캔버스 · 흰 빛 · 검정 · 자막 · [건너뛰기] · 끝 대화 창).
 * 시계는 여기서 갖고(rAF, 탭이 숨으면 멈춘다) 월드(game/world/PrologueWorld)에 bridge "prologue:frame"으로 시각을 보낸다.
 * 화면을 누르면 글자를 먼저 다 채우고, 다음에 누르면 다음 장면으로. 끝 대화 창 [다음] → 첫 걸음 안내(Tutorial)로 넘긴다.
 * replay = 도감 [이야기]에서 다시 보기 (계정 표시는 안 하고, 대화 창은 인사만)
 */
export default function Prologue({ replay, onDone }: { replay: boolean; onDone: () => void }) {
  const [pc] = useState(() => typeof window !== "undefined" && window.innerWidth >= 700);
  const [reduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [theme] = useState(() => prologueTheme(normalizeConcept(bridge.last("map:concept")?.concept)));
  const [face, setFace] = useState<string | null>(null);
  const [talk, setTalk] = useState(false);
  const [talkN, setTalkN] = useState(0);
  const rootRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const whiteRef = useRef<HTMLDivElement>(null);
  const blackRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  const tRef = useRef(0);
  const readyRef = useRef(false);
  const doneRef = useRef(false);
  const line = replay ? PRO_TALK.replay : PRO_TALK.first;
  const lineLen = [...line].length;

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    bridge.emit("prologue:stop");
    if (!replay) {
      api.finishPrologue().catch(() => {
        // 다음 입장 때 다시 뜰 뿐이다
      });
      const me = meStore.getSnapshot().me;
      if (me) meStore.set({ ...me, prologueSeen: true });
    }
    onDone();
  }

  useBridgeEvent("prologue:ready", ({ ok, face: url }) => {
    if (!ok) {
      if (replay) showToast("프롤로그는 마을에서 다시 볼 수 있어요.");
      doneRef.current = true;
      onDone();
      return;
    }
    readyRef.current = true;
    setFace(url);
  });

  // 시작 · 시계. 모달 dialog(top layer)로 열어 다른 창(새 이웃 꾸러미 등)이 떠 있어도 맨 위에서 누를 수 있게
  useEffect(() => {
    const root = rootRef.current!;
    if (!root.open) root.showModal();
    bridge.emit("prologue:start", { replay, phone: !pc });
    const cv = canvasRef.current!;
    const ctx = cv.getContext("2d")!;
    const { S, W, H } = officeSize(window.innerWidth, window.innerHeight, pc);
    cv.width = W;
    cv.height = H;
    cv.style.width = `${W * S}px`;
    cv.style.height = `${H * S}px`;
    let raf = 0;
    let last = performance.now();
    let shownTalk = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!readyRef.current) {
        last = now;
        return;
      }
      tRef.current += Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = tRef.current;
      if (t < PRO_T.officeOut) {
        cv.style.display = "";
        drawOffice(ctx, W, H, t, pc, theme, reduced);
      } else cv.style.display = "none";
      // 흰 빛: 9.6~13.4 차오름 → 14~15.6 걷힘. 검정: 29.6~30.3 → 31 밝아짐
      const ez = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
      const wa = t > 9.6 && t < PRO_T.officeOut ? ez((t - 9.6) / 3.4) : t >= PRO_T.officeOut ? 1 - ez((t - PRO_T.officeOut) / 1.6) : 0;
      whiteRef.current!.style.opacity = String(wa);
      const ba = t > 29.6 && t < PRO_T.end ? ez((t - 29.6) / 0.7) : t >= PRO_T.end ? 1 - ez((t - PRO_T.end) / 0.7) : 0;
      blackRef.current!.style.opacity = String(ba);
      drawSub(t);
      bridge.emit("prologue:frame", { t });
      if (t >= PRO_T.talk) {
        if (!shownTalk) {
          shownTalk = true;
          setTalk(true);
        }
        setTalkN(Math.min(lineLen, Math.floor((t - PRO_T.talk - 0.2) * PRO_CPS)));
      }
    };
    const drawSub = (t: number) => {
      const el = subRef.current!;
      const s = subAt(t);
      if (!s) {
        el.style.opacity = "0";
        return;
      }
      el.style.opacity = String(Math.max(0, Math.min(1, (s.t1 - t) / 0.4)));
      const lines = pc ? s.pc : s.ph;
      const n = Math.floor((t - s.t0) * PRO_CPS);
      const total = lines.reduce((k, l) => k + [...l].length, 0);
      const caret = n < total && Math.floor(t * 6) % 2 === 0 ? "▌" : "";
      const sig = `${s.t0}|${n}|${caret}`;
      if (el.dataset.sig === sig) return;
      el.dataset.sig = sig;
      el.replaceChildren();
      if (s.who) {
        const who = document.createElement("span");
        who.className = styles.who;
        who.textContent = s.who;
        el.append(who, document.createElement("br"));
      }
      el.append(typed(lines, n));
      if (caret) {
        const c = document.createElement("span");
        c.className = styles.caret;
        c.textContent = caret;
        el.append(c);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      if (root.open) root.close();
      cancelAnimationFrame(raf);
      if (!doneRef.current) bridge.emit("prologue:stop");
    };
    // 한 번만 (마운트 동안)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 누르기: 글자 채우기 → 다음 장면 (대화 창에선 글자 채우기 → [다음]) */
  function tap() {
    const t = tRef.current;
    if (t >= PRO_T.talk) {
      const doneAt = PRO_T.talk + 0.2 + lineLen / PRO_CPS;
      if (t < doneAt) tRef.current = doneAt;
      else finish();
      return;
    }
    // 12/3 끝 화면이 밝아지는 동안(건너뛰기 직후 포함) 누르면 바로 대화 창 — 그 0.7초 동안의 탭이 그냥 사라졌다
    if (t >= PRO_T.end) {
      tRef.current = PRO_T.talk;
      return;
    }
    tRef.current = tapAdvance(t, !pc);
  }
  function skip() {
    if (tRef.current < PRO_T.end) tRef.current = skipTo();
  }

  // 키: Enter·Space = 누르기, Esc = 건너뛰기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        tap();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        skip();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  });

  return (
    <dialog
      ref={rootRef}
      className={styles.root}
      data-prologue-keep=""
      data-pc={pc ? "" : undefined}
      onClick={tap}
      onCancel={(e) => {
        // Esc: 창을 닫지 않고 건너뛰기 (키 처리기가 먼저 받는다)
        e.preventDefault();
      }}
      aria-label="프롤로그"
    >
      <canvas ref={canvasRef} className={styles.office} aria-hidden="true" />
      <div ref={whiteRef} className={styles.white} aria-hidden="true" />
      <div ref={blackRef} className={styles.black} aria-hidden="true" />
      <div ref={subRef} className={styles.sub} aria-live="polite" />
      {!talk && (
        <button
          type="button"
          className={styles.skip}
          onClick={(e) => {
            e.stopPropagation();
            skip();
          }}
        >
          건너뛰기 ▸▸
        </button>
      )}
      {talk && (
        <div className={styles.talkWrap}>
          <section className={styles.talk} aria-label={`${PRO_MANAGER}의 말`}>
            {face ? (
              // 관리인 얼굴은 월드가 구운 data URL (next/image 최적화 대상 아님)
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.face} src={face} alt="" width={20} height={17} />
            ) : (
              <span className={styles.face} />
            )}
            <div className={styles.talkBody}>
              <span className={styles.name}>{PRO_MANAGER}</span>
              <p className={styles.line}>{typed([line], Math.max(0, talkN))}</p>
              <div className={styles.talkFoot}>
                <button
                  type="button"
                  className={cx(ui.button, ui.primary, styles.next)}
                  onClick={(e) => {
                    e.stopPropagation();
                    finish();
                  }}
                >
                  다음 ▸
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </dialog>
  );
}
