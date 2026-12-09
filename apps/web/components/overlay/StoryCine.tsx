"use client";

import { useEffect, useRef, useState } from "react";
import { bridge } from "@/game/bridge";
import { useBlockingLayer } from "@/lib/hooks/useKeyBlock";
import { meStore } from "@/lib/hooks/useMe";
import { currentMapConcept } from "@/lib/mapConceptClient";
import { prologueTheme, typed } from "@/lib/prologue";
import { qaSearch } from "@/lib/qaUrl";
import { STORY2_REWARD_NAME, STORY3_TITLE_NAME, STORY4_TITLE_NAME, STORY_TITLE, type StoryBeat, type StoryCh, type StoryRec } from "@/lib/story";
import { SPEAKER_NAME, type StoryPage, type StorySpeaker } from "@/lib/story1";
import { buildCine, cineBlack, cineSkip, cineTap, segAt, stageShot, typedN, type CinePlan } from "@/lib/storyCine";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import styles from "./StoryCine.module.css";
import { StoryTodoLines } from "./StoryTodoLines";

/** 장면을 열어 달라는 것 (StoryTalk): 처음 볼 때는 장면 하나, 도감 다시 읽기는 여럿 */
export type CineReq = {
  ch: StoryCh;
  beats: StoryBeat[];
  live: { rec: StoryRec } | null;
  /** 12/9 마지막 대사 아래 남기는 「할 일: …」 — 있으면 마지막 쪽에서 멈추고 [닫기]로 닫는다 (저절로 넘어가 사라지지 않게) */
  todo?: string[];
};

type Stage = import("@/game/story/cineStage").CineStage;
type Look = import("@/game/story/cineStage").CineLook;

/** 창이 뜬 직후 따라온 click은 버린다 (말 걸기 탭이 그대로 떨어진다 — StoryTalk GHOST_TAP_MS와 같은 까닭) */
const GHOST_TAP_MS = 400;

const SUB: Readonly<Record<StoryCh, string>> = { 2: "달물결 포구 · 조개 할매", 3: "언젠가 캠핑장 · 언젠가 씨", 4: "야근 빌딩 · 회장님" };
const REWARD: Readonly<Record<StoryCh, { kind: string; name: string }>> = {
  2: { kind: "받은 꾸미기 · 목", name: STORY2_REWARD_NAME },
  3: { kind: "받은 칭호", name: STORY3_TITLE_NAME },
  4: { kind: "받은 칭호", name: STORY4_TITLE_NAME },
};
const titleOf = (ch: StoryCh) => STORY_TITLE[ch].replace(/^\d장\s*/, "");

/** 칭호 아이콘 (시안과 같은 메달) */
const MEDAL = { rows: ["..aaaaaa..", ".abbbbbba.", "abccccccba", "abcddddcba", "abcdeedcba", "abcdeedcba", "abcddddcba", "abccccccba", ".abbbbbba.", "..aaaaaa.."], c: { a: "#6a4a2a", b: "#c98b4a", c: "#ffd98a", d: "#fff1c8", e: "#ffffff" } as Record<string, string> };

function iconUrl(rows: readonly string[], cmap: Record<string, string>): string {
  const c = document.createElement("canvas");
  c.width = rows[0].length;
  c.height = rows.length;
  const x = c.getContext("2d");
  if (!x) return "";
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === ".") return;
      x.fillStyle = cmap[ch];
      x.fillRect(i, j, 1, 1);
    }),
  );
  return c.toDataURL();
}

/**
 * 12/4 이야기 2·3·4장 장면(영상). 시계는 여기(rAF), 그림은 game/story/cineStage, 시각표는 lib/storyCine.
 * 대사는 저절로 넘어가고, 누르면 글자 먼저 → 다음 쪽. [건너뛰기]는 끝 카드(없으면 끝)로. 끝 카드는 [닫기]로 닫는다.
 * onDone(true) = 끝까지 봤다(건너뛰기 포함 — 처음 볼 때의 진행·도감 읽고 받기는 StoryTalk가 이어서), onFail = 그림을 못 불러왔다(대화 창으로)
 */
export default function StoryCine({ req, onDone, onFail }: { req: CineReq; onDone: (done: boolean) => void; onFail: () => void }) {
  const [pc] = useState(() => typeof window !== "undefined" && window.innerWidth >= 700);
  const [plan] = useState<CinePlan>(() => buildCine(req.ch, req.beats, req.live));
  /** 12/9 할 일을 보여 주며 멈추는 때 (마지막 대사가 다 찍힌 뒤 — 끝 카드가 있으면 없음) */
  const [holdAt] = useState<number | null>(() => {
    if (!req.todo?.length || plan.card) return null;
    const lastTalk = [...plan.segs].reverse().find((x) => x.page);
    return lastTalk ? lastTalk.t1 - 0.001 : null;
  });
  const [holding, setHolding] = useState(false);
  const [segI, setSegI] = useState(0);
  const [n, setN] = useState(0);
  const [chip, setChip] = useState<number | null>(null);
  const [faces, setFaces] = useState<Partial<Record<StorySpeaker, string | null>>>({});
  const [ready, setReady] = useState(false);
  const [icons, setIcons] = useState<{ neck: string; medal: string } | null>(null);
  const rootRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blackRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const vigRef = useRef<HTMLDivElement>(null);
  const tRef = useRef(0);
  const doneRef = useRef(false);
  const openedAt = useRef(0);
  useBlockingLayer(true);

  function finish(done: boolean) {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(done);
  }

  // 시작: 모달로 열고(다른 창 위) 그림을 불러온 뒤 시계
  useEffect(() => {
    const root = rootRef.current!;
    if (!root.open) root.showModal();
    openedAt.current = performance.now();
    bridge.emit("story:cine", { on: true });
    let raf = 0;
    let stage: Stage | null = null;
    let dead = false;
    const concept = currentMapConcept();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const me = meStore.getSnapshot().me;
    const now = Date.now();
    Promise.all([import("@/game/story/cineStage"), import("@/game/story/storyFaces")])
      .then(([cs, sf]) => {
        if (dead) return;
        stage = new cs.CineStage(
          {
            ch: req.ch,
            pc,
            theme: prologueTheme(concept),
            concept,
            reduced,
            me: { color: me?.color ?? null, body: me?.body ?? null, look: (me?.equipped ?? []).filter((e) => e.until > now).map((e) => e.itemId) },
            docs: req.live ? req.live.rec.s4n : -1,
          },
          canvasRef.current!,
        );
        const who = new Set<StorySpeaker>(plan.segs.flatMap((s) => (s.page ? [s.page.who] : [])));
        for (const p of plan.card?.outro ?? []) who.add(p.who);
        const f: Partial<Record<StorySpeaker, string | null>> = {};
        for (const w of who) f[w] = w === "manager" ? (bridge.last("story:face")?.url ?? sf.storyFaceUrl(w, concept)) : sf.storyFaceUrl(w, concept);
        setFaces(f);
        setIcons({ neck: iconUrl(cs.NECK, Object.fromEntries(Object.entries(cs.NECK_C).map(([k, v]) => [k, `#${v.toString(16).padStart(6, "0")}`]))), medal: iconUrl(MEDAL.rows, MEDAL.c) });
        setReady(true);
        let last = performance.now();
        // ?debug=1 QA: 시각 멈추기·옮기기 (스크린샷 자동화 — 실서버 주소에선 안 먹는다)
        let paused = false;
        if (new URLSearchParams(qaSearch(window.location.search)).has("debug"))
          (window as unknown as { __tombCine?: unknown }).__tombCine = {
            plan,
            seek: (x: number) => {
              tRef.current = x;
            },
            pause: (v: boolean) => {
              paused = v;
            },
            t: () => tRef.current,
          };
        let shownSeg = -1;
        let shownN = -1;
        let shownChip: number | null = null;
        let shownHold = false;
        const loop = (tm: number) => {
          // 끝난 뒤(닫히는 중)·내려간 뒤에는 그리지 않는다
          if (dead || doneRef.current || !blackRef.current) return;
          raf = requestAnimationFrame(loop);
          if (!paused) tRef.current += Math.min(0.1, (tm - last) / 1000);
          if (holdAt !== null && tRef.current >= holdAt) tRef.current = holdAt;
          last = tm;
          const t = tRef.current;
          const s = segAt(plan, t);
          const st = stageShot(plan, t);
          let look: Look | null = null;
          try {
            look = stage!.frame(s.shot === "caption" ? "caption" : (st?.shot ?? null), st ? t - st.s0 : 0, st?.si ?? -1, st ? t - st.seg.t0 : 0);
          } catch (e) {
            console.error(e);
          }
          const inCard = s.shot === "card";
          const ba = Math.max(cineBlack(plan, t), inCard ? 0.62 * Math.min(1, (t - s.t0) / 0.5) : 0);
          blackRef.current.style.opacity = String(ba);
          if (tintRef.current) tintRef.current.style.opacity = String(look?.tint ?? 0);
          if (vigRef.current) vigRef.current.style.opacity = String(look?.vig ?? 0.3);
          const si = plan.segs.indexOf(s);
          if (si !== shownSeg) {
            shownSeg = si;
            setSegI(si);
          }
          const nn = typedN(s, t);
          if (nn !== shownN) {
            shownN = nn;
            setN(nn);
          }
          const c = look?.chip ?? null;
          if (c !== shownChip) {
            shownChip = c;
            setChip(c);
          }
          const h = holdAt !== null && t >= holdAt;
          if (h !== shownHold) {
            shownHold = h;
            setHolding(h);
          }
          if (!plan.card && t >= plan.end) finish(true);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (!dead) onFail();
      });
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      stage?.destroy();
      delete (window as unknown as { __tombCine?: unknown }).__tombCine;
      bridge.emit("story:cine", { on: false });
      if (root.open) root.close();
    };
    // 한 번만 (마운트 동안)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function tap() {
    if (performance.now() - openedAt.current < GHOST_TAP_MS) return;
    if (holdAt !== null && tRef.current >= holdAt) return finish(true);
    const next = cineTap(plan, tRef.current);
    if (next === null) finish(true);
    else tRef.current = next;
  }
  function skip() {
    if (holdAt !== null) {
      // 할 일이 있으면 건너뛰어도 마지막 쪽(할 일)에서 멈춘다 — 거기서 한 번 더 누르면 닫힌다
      if (tRef.current < holdAt) tRef.current = holdAt;
      else finish(true);
      return;
    }
    if (tRef.current < plan.end) tRef.current = cineSkip(plan);
    else if (plan.card) finish(true);
  }

  // 키: Enter·Space = 누르기, Esc = 건너뛰기 (끝 카드에선 닫기)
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

  const s = plan.segs[segI] ?? plan.segs[0];
  const page: StoryPage | undefined = s?.page;
  const len = page ? page.lines.reduce((k, l) => k + [...l].length, 0) : 0;
  const caret = page && n < len ? "▌" : "";
  const card = s?.shot === "card" ? plan.card : null;
  const outro = card?.outro ?? [];
  return (
    <dialog
      ref={rootRef}
      className={styles.root}
      data-prologue-keep=""
      data-story-cine=""
      data-pc={pc ? "" : undefined}
      onClick={tap}
      onCancel={(e) => {
        // Esc: 창을 닫지 않고 건너뛰기 (키 처리기가 먼저 받는다)
        e.preventDefault();
      }}
      aria-label={STORY_TITLE[req.ch]}
    >
      <canvas ref={canvasRef} className={styles.stage} aria-hidden="true" />
      <div ref={tintRef} className={styles.tint} aria-hidden="true" />
      <div ref={vigRef} className={styles.vig} aria-hidden="true" />
      <div ref={blackRef} className={styles.black} aria-hidden="true" style={{ opacity: 1 }} />
      {ready && s?.shot === "caption" && (
        <p className={styles.caption} aria-live="polite">
          {s.caption}
        </p>
      )}
      {ready && chip !== null && (
        <div className={styles.chip}>
          <i aria-hidden="true" />
          퇴근 도장 <b>{chip}/5</b>
        </div>
      )}
      {ready && s?.shot === "title" && (
        <div className={styles.cardWrap}>
          <section className={styles.card} data-title="">
            <div className={styles.kicker}>제{req.ch}장</div>
            <div className={styles.cardTitle}>{titleOf(req.ch)}</div>
            <div className={styles.sub}>{SUB[req.ch]}</div>
          </section>
        </div>
      )}
      {ready && page && (
        <div className={styles.talkWrap}>
          <section className={styles.talk} aria-label={`${SPEAKER_NAME[page.who]}의 말`} aria-live="polite">
            {faces[page.who] ? (
              // 얼굴은 픽셀 그림에서 구운 data URL (next/image 최적화 대상 아님)
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.face} src={faces[page.who]!} alt="" width={20} height={17} />
            ) : (
              <span className={styles.face} />
            )}
            <div className={styles.body}>
              <span className={styles.name}>{SPEAKER_NAME[page.who]}</span>
              <p className={styles.line}>
                {typed(page.lines, n)}
                <span className={styles.caret}>{caret}</span>
              </p>
              {page.reward && n >= len && <span className={styles.reward}>{page.reward}</span>}
              {holding && req.todo && <StoryTodoLines todo={req.todo} />}
              <div className={styles.foot}>
                <span className={styles.page}>{plan.talkTotal > 1 && s.pn ? `${s.pn}/${plan.talkTotal}` : ""}</span>
                <button
                  type="button"
                  className={cx(ui.button, ui.primary, styles.next)}
                  onClick={(e) => {
                    e.stopPropagation();
                    tap();
                  }}
                >
                  {holding ? "닫기" : "다음 ▸"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {ready && card && (
        <div className={styles.cardWrap}>
          <section className={styles.card} aria-label={`제${req.ch}장 완료`}>
            <div className={styles.kicker}>제{req.ch}장 완료</div>
            <div className={styles.cardTitle}>{titleOf(req.ch)}</div>
            <div className={styles.got}>
              <span className={styles.icon}>
                {icons && (
                  // 아이콘은 픽셀 그림 data URL
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={req.ch === 2 ? icons.neck : icons.medal} alt="" width={pc ? (req.ch === 2 ? 52 : 40) : req.ch === 2 ? 39 : 30} height={pc ? (req.ch === 2 ? 36 : 40) : req.ch === 2 ? 27 : 30} />
                )}
              </span>
              <span className={styles.gotText}>
                <div className={styles.gotKind}>{REWARD[req.ch].kind}</div>
                <div className={styles.gotName}>{REWARD[req.ch].name}</div>
              </span>
            </div>
            {outro.length > 0 && (
              <>
                <div className={styles.teaserWho}>다음 이야기 · {SPEAKER_NAME[outro[0].who]}</div>
                <p className={styles.teaser}>「{outro.flatMap((p) => p.lines).join("\n")}」</p>
              </>
            )}
            <div className={styles.cardFoot}>
              <button
                type="button"
                className={cx(ui.button, ui.primary, styles.next)}
                onClick={(e) => {
                  e.stopPropagation();
                  finish(true);
                }}
              >
                닫기
              </button>
            </div>
          </section>
        </div>
      )}
      {(!ready || !card) && (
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
    </dialog>
  );
}
