"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { drawSignBulbs, drawSignBy, drawSignFrame, drawSignText, SIGN_ART_H, SIGN_ART_W, SIGN_BAND, SIGN_RES, SIGN_SPEED, SIGN_TEXT_WIN } from "@/game/world/signboardArt";
import { SIGN_EAVE, SIGN_ROOF } from "@/game/world/signboardSpots";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { useMe } from "@/lib/hooks/useMe";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { showToast } from "@/lib/hooks/useToasts";
import { useReducedMotion } from "@/lib/motion";
import { feedBoard, pushBoard, setPoints, signApi } from "@/lib/signboard/client";
import {
  adjacentMine,
  cancelRefund,
  dayLabel,
  hourLabel,
  hourStart,
  nowShowing,
  SIGN_ADJACENT_REASON,
  SIGN_BASE_PRICE,
  SIGN_MAX_PRICE,
  SIGN_IDLE_TEXT,
  SIGN_MAP_NAME,
  SIGN_PER_USER,
  SIGN_TEXT_MAX,
  signLen,
  signOneLine,
  signPrice,
  slotStarts,
  type SignBoardMe,
  type SignMap,
} from "@/lib/signboard/rules";
import { checkSignText } from "@/lib/signboard/text";
import shop from "../shop/ShopDialog.module.css";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import styles from "./SignboardDialog.module.css";

// 12/17 맵 전광판 창 (전광판 앞에서 E·[상호작용] → bridge signboard:open — 마을 WorldScene · 바닷가 SeaScene · 캠핑장 CampScene).
// 상점 창 틀 그대로 (포인트 줄 · 탭) + 세로 한 줄씩. 서버 판정은 lib/signboard/service, 받은 판은 게임 전광판에도 넘긴다 (lib/signboard/client pushBoard).
//  - [문구 걸기] 문구(30자, 글자 수) → 실제 판 미리보기(흐름 포함) → 시간표(빈 칸 · [다음 빈 칸]) → 값 → [걸기]
//  - [대기 현황] 지금 문구·남은 시간 · 다음 예약(시간·산 사람·문구 요약) · 내 예약 [취소] (시작 1시간 전까지 90%) · 12/18 칸은 2시간
// SignboardLayer: 게임 준비 동안 늘 붙어 있다 — 창 열기 + 게임이 묻는 판 받아 주기 (signboard:want)

export default function SignboardLayer() {
  const [map, setMap] = useState<SignMap | null>(null);
  useBridgeEvent("signboard:open", (e) => setMap(e.map));
  useBridgeEvent("signboard:want", (e) => void feedBoard(e.map));
  if (!map) return null;
  return <SignboardDialog map={map} onClose={() => setMap(null)} />;
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

function useClock(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

function SignboardDialog({ map, onClose }: { map: SignMap; onClose: () => void }) {
  const { me } = useMe();
  const [board, setBoard] = useState<SignBoardMe | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<"write" | "queue">("write");
  const [text, setText] = useState("");
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState<{
    text: string;
    reason: string;
  } | null>(null);
  const now = useClock(15_000);

  const apply = useCallback((b: SignBoardMe) => {
    setBoard(b);
    setPoints(b.points);
    pushBoard(b);
  }, []);
  const load = useCallback(async () => {
    try {
      apply(await signApi.me(map));
      setLoadError(null);
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }, [map, apply]);
  useEffect(() => {
    let alive = true;
    signApi.me(map).then(
      (b) => {
        if (alive) apply(b);
      },
      (e: unknown) => {
        if (alive) setLoadError(errorMessage(e));
      },
    );
    return () => {
      alive = false;
    };
  }, [map, apply]);

  const starts = useMemo(() => slotStarts(now), [now]);
  const taken = useMemo(() => new Map((board?.slots ?? []).map((s) => [s.start, s])), [board]);
  const booked = useMemo(() => (board?.slots ?? []).map((s) => s.start), [board]);
  const mineCount = (board?.slots ?? []).filter((s) => s.mine).length;
  const mineStarts = useMemo(() => (board?.slots ?? []).filter((s) => s.mine).map((s) => s.start), [board]);
  // 12/18 내 칸 바로 앞·뒤는 못 잡는다 (눌러 보면 이유를 입력칸 아래에)
  const free = starts.filter((s) => !taken.has(s) && !adjacentMine(s, mineStarts));
  const [blockedPick, setBlockedPick] = useState<number | null>(null);
  // 고른 칸이 그새 찼거나 지나갔으면 고르기를 푼다
  const chosen = pick !== null && free.includes(pick) ? pick : null;
  const price = chosen !== null ? signPrice(chosen, booked, now) : null;
  const ahead = chosen !== null ? booked.filter((s) => s >= hourStart(now) && s < chosen).length : 0;
  const points = board?.points ?? me?.points ?? 0;
  const len = signLen(text);
  const over = len > SIGN_TEXT_MAX;
  // 12/18 입력하는 동안 미리 검사 (서버와 같은 규칙) · 서버가 거절한 이유는 그 문구를 고칠 때까지 입력칸 아래에
  const check = len > 0 ? checkSignText(text) : null;
  const textErr =
    (check && !check.ok ? check.reason : null) ??
    (serverErr && serverErr.text === text ? serverErr.reason : null) ??
    (blockedPick !== null && adjacentMine(blockedPick, mineStarts) ? SIGN_ADJACENT_REASON : null);
  const full = mineCount >= SIGN_PER_USER;
  const canBook = !busy && !!board && chosen !== null && len > 0 && !over && !textErr && !full && price !== null && price <= points;

  const book = async () => {
    if (!canBook || chosen === null) return;
    setBusy(true);
    try {
      const r = await signApi.book(map, chosen, signOneLine(text));
      apply(r.board);
      setPoints(r.points);
      showToast(`${dayLabel(chosen, Date.now())} ${hourLabel(chosen)} 칸을 잡았어요 (${fmt(r.price)}P)`);
      setText("");
      setPick(null);
      setTab("queue");
    } catch (e) {
      if (e instanceof ApiRequestError && (e.code === "BAD_TEXT" || e.code === "ADJACENT")) setServerErr({ text, reason: e.message });
      else showToast(errorMessage(e));
      void load();
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (start: number, paid: number) => {
    if (busy) return;
    if (!window.confirm(`${hourLabel(start)} 칸을 취소할까요? ${fmt(cancelRefund(paid))}P를 돌려받아요.`)) return;
    setBusy(true);
    try {
      const r = await signApi.cancel(map, start);
      apply(r.board);
      if (r.refund > 0) setPoints(r.points);
      showToast(`취소했어요. ${fmt(r.refund)}P를 돌려받았어요.`);
    } catch (e) {
      showToast(errorMessage(e));
      void load();
    } finally {
      setBusy(false);
    }
  };

  const showing = nowShowing(board, now);
  const queue = (board?.slots ?? []).filter((s) => s.start > hourStart(now));
  const left = Math.max(1, Math.ceil((showing.until - now) / 60_000));

  return (
    <Dialog title={`${SIGN_MAP_NAME[map]} 전광판`} onClose={onClose} fitHeight className={styles.window}>
      <div className={shop.shop}>
        <div className={shop.top}>
          <p className={shop.balance}>
            내 포인트 <strong>{board || me ? fmt(points) : "–"}</strong>
          </p>
          <p className={shop.topHint}>모든 채널의 {SIGN_MAP_NAME[map]}에 같이 떠요</p>
        </div>
        {loadError && !board && <p className={ui.error}>{loadError}</p>}
        <div className={shop.tabs} role="tablist" aria-label="전광판">
          <button type="button" role="tab" className={shop.tab} aria-selected={tab === "write"} onClick={() => setTab("write")}>
            문구 걸기
          </button>
          <button type="button" role="tab" className={shop.tab} aria-selected={tab === "queue"} onClick={() => setTab("queue")}>
            대기 현황 <span className={shop.tabCount}>{queue.length}</span>
          </button>
        </div>
        {tab === "write" ? (
          <div className={styles.body} role="tabpanel" aria-label="문구 걸기">
            <label className={styles.field}>
              <span className={styles.label}>전광판 문구</span>
              <span className={styles.inputRow}>
                <input
                  className={cx(ui.input, styles.input)}
                  type="text"
                  enterKeyHint="done"
                  maxLength={SIGN_TEXT_MAX + 10}
                  aria-invalid={textErr ? true : undefined}
                  aria-describedby={textErr ? "signboard-text-err" : undefined}
                  placeholder="모두에게 보일 한 줄 (링크·욕설 안 돼요)"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <span className={styles.count} data-over={over || undefined} aria-live="polite">
                  {len}/{SIGN_TEXT_MAX}
                </span>
              </span>
              {textErr && (
                <span id="signboard-text-err" className={styles.textErr} role="alert">
                  {textErr}
                </span>
              )}
            </label>
            <SignPreview text={signOneLine(text) || SIGN_IDLE_TEXT} name={me?.name ?? "나"} />
            <div className={styles.field}>
              <div className={styles.label}>
                <span>시간 고르기 (2시간 한 칸)</span>
                <button
                  type="button"
                  className={ui.button}
                  disabled={!free.length}
                  onClick={() => {
                    setBlockedPick(null);
                    setPick(free[0] ?? null);
                  }}
                >
                  다음 빈 칸
                </button>
              </div>
              <HourGrid
                starts={starts}
                now={now}
                taken={taken}
                blocked={(s) => adjacentMine(s, mineStarts)}
                pick={chosen}
                onPick={(s) => {
                  setServerErr(null);
                  if (adjacentMine(s, mineStarts)) {
                    setBlockedPick(s);
                    setPick(null);
                  } else {
                    setBlockedPick(null);
                    setPick(s);
                  }
                }}
              />
            </div>
            <div className={styles.sum}>
              <span className={styles.price}>
                {chosen === null ? (
                  "빈 시간을 골라 주세요"
                ) : (
                  <>
                    {dayLabel(chosen, now)} {hourLabel(chosen)} · <strong>{fmt(price ?? 0)}P</strong> {ahead > 0 && <small>(앞에 {ahead}칸)</small>}
                  </>
                )}
              </span>
              <button type="button" className={cx(ui.button, ui.primary)} disabled={!canBook} onClick={book}>
                {full ? `${SIGN_PER_USER}칸까지 잡을 수 있어요` : price !== null && price > points ? "포인트가 모자라요" : "걸기"}
              </button>
            </div>
            <p className={styles.note}>
              값은 한 칸(2시간) {fmt(SIGN_BASE_PRICE)}P에 앞에 잡힌 칸마다 10%씩 붙어요 (최대 {fmt(SIGN_MAX_PRICE)}P). 한 사람이 {SIGN_PER_USER}
              칸까지 잡을 수 있고 연속으로는 걸 수 없어요. 시작 1시간 전까지 취소하면 90%를 돌려받아요. 규칙에 어긋난 문구는 운영자가 내릴 수 있어요.
            </p>
          </div>
        ) : (
          <div className={styles.body} role="tabpanel" aria-label="대기 현황">
            <section className={styles.now} aria-label="지금 문구">
              <span className={styles.nowMeta}>{showing.idle ? "지금은 비어 있어요" : `지금 · ${left}분 남음`}</span>
              <span className={styles.nowText}>{showing.text}</span>
              {!showing.idle && <span className={styles.nowMeta}>— {showing.name}</span>}
            </section>
            {queue.length ? (
              <ul className={styles.queue} aria-label="다음 예약">
                {queue.map((s) => (
                  <li key={s.start} className={styles.row} data-mine={s.mine || undefined}>
                    <span className={styles.when}>
                      {dayLabel(s.start, now) === "오늘" ? "" : `${dayLabel(s.start, now)} `}
                      {hourLabel(s.start)}
                    </span>
                    <span className={styles.who} title={s.text}>
                      <b>{s.name}</b> <span>{s.text}</span>
                    </span>
                    {s.mine ? (
                      s.cancelable && s.paid ? (
                        <button type="button" className={ui.button} disabled={busy} onClick={() => cancel(s.start, s.paid!)}>
                          취소
                        </button>
                      ) : (
                        <small className={styles.nowMeta}>취소 마감</small>
                      )
                    ) : (
                      <span />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>다음 예약이 없어요. 지금 잡으면 {fmt(SIGN_BASE_PRICE)}P예요.</p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** 시간표: 지금 칸부터 12칸 (2시간씩) (날이 바뀌면 「내일」 줄). 찬 칸·내 칸은 못 누른다 */
function HourGrid({
  starts,
  now,
  taken,
  blocked,
  pick,
  onPick,
}: {
  starts: number[];
  now: number;
  taken: Map<number, { mine?: true }>;
  blocked: (s: number) => boolean;
  pick: number | null;
  onPick: (s: number) => void;
}) {
  return (
    <ul className={styles.grid} aria-label="시간표">
      {starts.map((s, i) => {
        const t = taken.get(s);
        const near = !t && blocked(s);
        const state = t ? (t.mine ? "mine" : "taken") : near ? "taken" : "free";
        const day = dayLabel(s, now);
        const newDay = i > 0 && dayLabel(starts[i - 1], now) !== day;
        return [
          newDay ? (
            <li key={`d${s}`} className={styles.day}>
              {day}
            </li>
          ) : null,
          <li key={s}>
            <button
              type="button"
              className={cx(ui.button, styles.hour)}
              data-state={state}
              aria-pressed={pick === s}
              disabled={!!t}
              onClick={() => onPick(s)}
              aria-disabled={near || undefined}
              aria-label={`${day} ${hourLabel(s)}${t ? (t.mine ? ", 내 칸" : ", 찼음") : near ? ", 연속 불가" : ""}`}
            >
              {hourLabel(s).replace("오전 ", "오전 ").replace("오후 ", "오후 ")}
              <small>{s === hourStart(now) ? "지금" : t ? (t.mine ? "내 칸" : "찼음") : near ? "연속 불가" : "빈 칸"}</small>
            </button>
          </li>,
        ];
      })}
    </ul>
  );
}

/** 미리보기: 게임과 같은 판 그림 + 흐르는 글씨 (움직임 줄이기면 멈춤) */
function SignPreview({ text, name }: { text: string; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    void Promise.all([document.fonts?.load(`12px Galmuri11`), document.fonts?.load(`10px Galmuri9`)])
      .then(() => setFontTick((n) => n + 1))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const c = ref.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    const u = SIGN_RES;
    const frame = drawSignFrame(u);
    const bulbs = [drawSignBulbs(0, u), drawSignBulbs(1, u)];
    const t = drawSignText(text, u);
    const by = drawSignBy(name, u);
    const wx = (SIGN_EAVE + SIGN_TEXT_WIN.x) * u;
    const wy = (SIGN_ROOF + SIGN_TEXT_WIN.y) * u;
    const t0 = performance.now();
    let raf = 0;
    const draw = (ms: number) => {
      x.clearRect(0, 0, c.width, c.height);
      x.drawImage(frame, 0, 0);
      x.drawImage(bulbs[reduced ? 0 : Math.floor(ms / 450) % 2], 0, 0);
      x.drawImage(by, (SIGN_EAVE + SIGN_BAND.x) * u, (SIGN_ROOF + SIGN_BAND.y) * u);
      if (!t.loop) x.drawImage(t.canvas, wx, wy);
      else {
        const off = ((reduced ? 0 : t.loop - t.win) + (reduced ? 0 : Math.floor(((ms - t0) * SIGN_SPEED) / 1000) * u)) % t.loop;
        x.drawImage(t.canvas, off, 0, t.win, t.canvas.height, wx, wy, t.win, t.canvas.height);
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw(t0);
    return () => cancelAnimationFrame(raf);
  }, [text, name, reduced, fontTick]);
  return (
    <div className={styles.preview} aria-label={`미리보기: ${text} — ${name}`} role="img">
      <canvas ref={ref} width={SIGN_ART_W * SIGN_RES} height={SIGN_ART_H * SIGN_RES} />
    </div>
  );
}
