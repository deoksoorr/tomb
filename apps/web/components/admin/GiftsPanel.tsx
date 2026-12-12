"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { itemById } from "@tomb/protocol";
import { giftCountMax, giftDefaultTerm, giftItemLabel, giftItemText, giftKindLabel, giftTermRule } from "@/lib/giftKinds";
import type { GiftOnlinePreview } from "@/lib/giftOnline";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { BALANCE_CAP } from "@/lib/economy";
import {
  GIFT_MAX_COUNT,
  GIFT_MAX_ITEMS,
  GIFT_MAX_TARGETS,
  GIFT_TERM_DAYS_MAX,
  giftTermDays,
  type GiftItem,
  type GiftTerm,
} from "@/lib/types";
import type { AdminAccountRow } from "@/app/api/admin/accounts/search/route";
import GiftItemIcon from "../account/GiftItemIcon";
import { GIFT_CATS, GIFT_PICKS } from "./giftPickList";
import { cx } from "../ui/cx";
import ui from "./AdminUi.module.css";
import { adminApi } from "./adminApi";
import styles from "./Admin.module.css";
import g from "./GiftsPanel.module.css";
import social from "./SocialPanels.module.css";
import { socialAdminApi } from "./socialAdminApi";
import { Empty, Loading } from "./PanelState";
import { usePanelData } from "./usePanelData";

type Props = {
  toast: (message: string) => void;
  onAuthLost: () => void;
  /** 다른 탭(추천)에서 고른 계정을 담은 채 연다 (열고 나면 onPresetUsed) */
  preset?: AdminAccountRow[] | null;
  onPresetUsed?: () => void;
};
/** 고른 아이템 한 줄 (아이템마다 한 줄). term 없음 = 기본 (가방 이용권 count개) */
type Line = { itemId: string; count: number; term?: GiftTerm };

const pad = (n: number) => String(n).padStart(2, "0");
const when = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** 한 줄 개수 (재료는 99, 요리는 20까지 — lib/giftKinds giftCountMax) */
const clampCount = (n: number, itemId: string) =>
  Math.max(1, Math.min(giftCountMax(itemId, GIFT_MAX_COUNT), Math.floor(n) || 1));
const lineText = (i: GiftItem) => giftItemText(i);
/** 여러 명이면 「첫 사람 외 n명」 */
const manyText = (first: string, count: number) =>
  count > 1 ? `${first} 외 ${count - 1}명` : first;

/** 12/12 날 수 고르기 기본값·빠른 고르기 */
const DAY_PRESETS = [1, 3, 7, 14, 30] as const;

/** 11번 선물 탭: 대상 → 쪽지 → 포인트 → 아이템 고르기 → 확인하고 보내기, 아래에 발송 기록 */
export default function GiftsPanel({ toast, onAuthLost, preset, onPresetUsed }: Props) {
  const [version, setVersion] = useState(0);
  const log = usePanelData(
    () => socialAdminApi.gifts(),
    [version],
    toast,
    onAuthLost,
  );
  const [mode, setMode] = useState<"all" | "pick" | "online">("pick");
  /** 11/17 지금 접속 중인 사람 수 (「지금 접속 중인 사람 모두」를 고르거나 확인을 누를 때 새로 묻는다) */
  const [online, setOnline] = useState<GiftOnlinePreview | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<AdminAccountRow[] | null>(null);
  /** 고른 계정 (고른 순서, 같은 계정은 한 번만, 최대 GIFT_MAX_TARGETS명) */
  const [picked, setPicked] = useState<AdminAccountRow[]>(() => (preset ?? []).slice(0, GIFT_MAX_TARGETS));
  useEffect(() => {
    if (preset) onPresetUsed?.();
  }, [preset, onPresetUsed]);
  const [from, setFrom] = useState("");
  const [note, setNote] = useState("");
  const [points, setPoints] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [cat, setCat] = useState(GIFT_CATS[0]?.key ?? "");
  const [group, setGroup] = useState(GIFT_CATS[0]?.groups[0]?.key ?? "");
  const catDef = GIFT_CATS.find((c) => c.key === cat) ?? GIFT_CATS[0];
  const pickCat = (key: string) => {
    setCat(key);
    setGroup(GIFT_CATS.find((c) => c.key === key)?.groups[0]?.key ?? "");
  };
  const [itemQuery, setItemQuery] = useState("");
  const [busy, setBusy] = useState(false);
  /** 확인을 누른 때의 보낼 내용 (내용이 바뀌면 확인이 풀린다) */
  const [armedSig, setArmedSig] = useState<string | null>(null);
  /**
   * 11/16 이번 보내기의 요청 번호 (확인을 누를 때 정한다). 서버는 같은 번호를 한 번만 보낸다 — 두 번 눌러도, 응답이 늦어 다시 눌러도 한 번만.
   * 실패해서 같은 내용으로 다시 보내면 같은 번호를 쓴다 (사실은 서버에 들어갔던 거라면 두 번 나가지 않게). 내용을 바꾸면 새 번호
   */
  const [request, setRequest] = useState<{ id: string; sig: string } | null>(null);

  const fail = (e: unknown) => {
    if (e instanceof ApiRequestError && e.status === 401) onAuthLost();
    else toast(errorMessage(e));
  };

  async function loadOnline(): Promise<GiftOnlinePreview | null> {
    setOnlineBusy(true);
    try {
      const r = await socialAdminApi.giftOnlinePreview();
      setOnline(r);
      return r;
    } catch (err) {
      fail(err);
      return null;
    } finally {
      setOnlineBusy(false);
    }
  }
  const pickOnline = () => {
    setMode("online");
    void loadOnline();
  };

  async function search(e: FormEvent) {
    e.preventDefault();
    try {
      setFound((await adminApi.searchAccounts(query)).accounts);
    } catch (err) {
      fail(err);
    }
  }

  // 찾은 계정을 누르면 담고, 이미 담긴 계정을 다시 누르면 뺀다
  const pickedFull = picked.length >= GIFT_MAX_TARGETS;
  const togglePick = (a: AdminAccountRow) =>
    setPicked((prev) =>
      prev.some((p) => p.accountId === a.accountId)
        ? prev.filter((p) => p.accountId !== a.accountId)
        : prev.length >= GIFT_MAX_TARGETS
          ? prev
          : [...prev, a],
    );
  const unpick = (accountId: string) =>
    setPicked((prev) => prev.filter((p) => p.accountId !== accountId));

  // 검색어가 있으면 모든 묶음에서 찾고, 없으면 고른 묶음만
  const shown = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    if (q)
      return GIFT_PICKS.filter((i) =>
        `${i.name} ${i.desc} ${i.sub} ${i.id}`.toLowerCase().includes(q),
      ).slice(0, 120);
    return GIFT_PICKS.filter((i) => i.group === group);
  }, [itemQuery, group]);

  const full = lines.length >= GIFT_MAX_ITEMS;
  const addItem = (itemId: string) =>
    setLines((prev) => {
      const cur = prev.find((l) => l.itemId === itemId);
      if (cur)
        return cur.term
          ? prev
          : prev.map((l) =>
              l.itemId === itemId
                ? { ...l, count: clampCount(l.count + 1, l.itemId) }
                : l,
            );
      // 12/12 이용권으로 못 보내는 물건(대여·펫·한정 꾸미기)은 담을 때 기간부터 (영구가 되면 영구, 아니면 7일)
      const term = giftDefaultTerm(itemId);
      return prev.length >= GIFT_MAX_ITEMS
        ? prev
        : [...prev, term ? { itemId, count: 1, term } : { itemId, count: 1 }];
    });
  const patchLine = (itemId: string, patch: Partial<Line>) =>
    setLines((prev) =>
      prev.map((l) => (l.itemId === itemId ? { ...l, ...patch } : l)),
    );
  const removeLine = (itemId: string) =>
    setLines((prev) => prev.filter((l) => l.itemId !== itemId));

  const items: GiftItem[] = lines.map((l) =>
    l.term
      ? { itemId: l.itemId, count: 1, term: l.term }
      : { itemId: l.itemId, count: l.count },
  );
  // 계정을 고르면 늘 targets로 보낸다 (한 명이면 서버가 target 하나로 맞춘다)
  const payload = {
    ...(mode === "all"
      ? { target: "all" }
      : mode === "online"
        ? { target: "online" }
        : { targets: picked.map((a) => ({ id: a.accountId, name: a.name })) }),
    from: from.trim() || null,
    note: note.trim(),
    points,
    items,
  };
  const sig = JSON.stringify(payload);
  const armed = armedSig === sig;
  const ready =
    payload.note.length > 0 &&
    (points > 0 || items.length > 0) &&
    (mode === "all" || (mode === "online" ? (online?.count ?? 0) > 0 : picked.length > 0));
  const firstName = picked[0]?.name ?? "이름 없음";
  const targetText =
    mode === "all"
      ? "전체 (보낸 시각 이전에 들어온 모든 계정)"
      : mode === "online"
        ? online
          ? `지금 접속 중인 ${online.count.toLocaleString("ko-KR")}명`
          : "접속 중인 사람을 세는 중이에요"
        : picked.length === 0
        ? "아직 안 골랐어요"
        : picked.length === 1
          ? `${firstName} (${picked[0].accountId})`
          : manyText(firstName, picked.length);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    if (!armed) {
      // 지금 접속 중인 사람 모두: 확인을 누를 때 수를 새로 세어 「지금 접속 중인 N명에게 보내요」로 한 번 더 확인받는다
      if (mode === "online" && !((await loadOnline())?.count ?? 0)) return;
      setArmedSig(sig);
      if (request?.sig !== sig) setRequest({ id: crypto.randomUUID().replace(/-/g, ""), sig });
      return;
    }
    setBusy(true);
    setArmedSig(null);
    try {
      const requestId = request?.sig === sig ? request.id : null;
      if (mode === "online") {
        const { from, note: n, points: p, items: list } = payload;
        const r = await socialAdminApi.sendGiftOnline({ from, note: n, points: p, items: list, requestId, expect: online?.count ?? 0 });
        setRequest(null);
        toast(`지금 접속 중인 ${r.sent.toLocaleString("ko-KR")}명에게 선물을 보냈어요.`);
        setNote("");
        setPoints(0);
        setLines([]);
        setVersion((v) => v + 1);
        return;
      }
      await socialAdminApi.sendGift({ ...payload, requestId });
      setRequest(null);
      toast(
        mode === "all"
          ? "전체에게 선물을 보냈어요."
          : `${manyText(picked[0]?.name ?? "그 계정", picked.length)}에게 선물을 보냈어요.`,
      );
      setNote("");
      setPoints(0);
      setLines([]);
      setVersion((v) => v + 1);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const stepTitle = (no: number, text: string) => (
    <h3 className={g.stepTitle}>
      <span className={g.stepNo}>{no}</span>
      {text}
    </h3>
  );

  return (
    <section className={social.panel} aria-label="선물">
      <form
        className={cx(ui.panel, social.form, g.form)}
        onSubmit={(e) => void send(e)}
      >
        <h2 className={styles.subTitle}>선물 보내기</h2>

        <div className={g.step}>
          {stepTitle(1, "받는 사람")}
          <div className={styles.segmented} role="group" aria-label="받는 사람">
            <button
              type="button"
              className={ui.button}
              aria-pressed={mode === "pick"}
              onClick={() => setMode("pick")}
            >
              특정 계정
            </button>
            <button
              type="button"
              className={ui.button}
              aria-pressed={mode === "all"}
              onClick={() => setMode("all")}
            >
              전체
            </button>
            <button
              type="button"
              className={ui.button}
              aria-pressed={mode === "online"}
              onClick={pickOnline}
            >
              지금 접속 중인 사람 모두
            </button>
          </div>
          {mode === "online" ? (
            <div className={social.row}>
              <p className={ui.hint} role="status">
                {onlineBusy && !online
                  ? "접속 중인 사람을 세는 중이에요."
                  : !online
                    ? "아직 세지 못했어요."
                    : !online.reachable
                      ? "실시간 서버에 닿지 못했어요. 잠시 뒤 다시 세어 주세요."
                      : `지금 접속 중인 사람은 ${online.count.toLocaleString("ko-KR")}명이에요 (운영자·정지 계정 제외).`}
              </p>
              <button type="button" className={ui.button} disabled={onlineBusy} onClick={() => void loadOnline()}>
                다시 세기
              </button>
            </div>
          ) : mode === "all" ? (
            <p className={ui.hint}>
              지금까지 들어온 모든 계정이 받아요 (보낸 뒤 처음 온 계정은 제외).
            </p>
          ) : (
            <div className={social.targetBox}>
              <div className={social.row}>
                <input
                  type="search"
                  className={cx(ui.input, styles.search)}
                  placeholder="닉네임 검색"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void search(e);
                  }}
                  aria-label="닉네임 검색"
                />
                <button
                  type="button"
                  className={ui.button}
                  onClick={(e) => void search(e)}
                  disabled={!query.trim()}
                >
                  찾기
                </button>
              </div>
              {found && !found.length && (
                <p className={ui.hint}>
                  그 닉네임의 계정이 없어요 (포인트를 모은 적 있는 계정만
                  찾아요).
                </p>
              )}
              {found && found.length > 0 && (
                <ul className={social.found}>
                  {found.map((a) => (
                    <li key={a.accountId}>
                      <button
                        type="button"
                        className={cx(
                          ui.button,
                          picked.some((p) => p.accountId === a.accountId) &&
                            ui.primary,
                        )}
                        aria-pressed={picked.some(
                          (p) => p.accountId === a.accountId,
                        )}
                        disabled={
                          pickedFull &&
                          !picked.some((p) => p.accountId === a.accountId)
                        }
                        onClick={() => togglePick(a)}
                      >
                        {a.name ?? "이름 없음"}{" "}
                        <span className={styles.meta}>
                          {a.points.toLocaleString("ko-KR")}P ·{" "}
                          {a.accountId.slice(0, 6)}…
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <span className={ui.label}>
                고른 계정{" "}
                <span className={ui.counter}>
                  {picked.length}/{GIFT_MAX_TARGETS}
                </span>
              </span>
              {picked.length === 0 ? (
                <p className={social.picked}>
                  찾은 계정을 누르면 담겨요.
                </p>
              ) : (
                <ul className={g.chips} aria-label="고른 계정">
                  {picked.map((a) => (
                    <li key={a.accountId} className={g.chip}>
                      <span title={a.accountId}>{a.name ?? "이름 없음"}</span>
                      <button
                        type="button"
                        className={g.chipX}
                        aria-label={`${a.name ?? "이름 없음"} 빼기`}
                        onClick={() => unpick(a.accountId)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {pickedFull && (
                <p className={ui.hint}>
                  한 번에 {GIFT_MAX_TARGETS}명까지 보낼 수 있어요.
                </p>
              )}
            </div>
          )}
        </div>

        <div className={g.step}>
          {stepTitle(2, "쪽지")}
          <label className={ui.field}>
            <span className={ui.label}>보내는 이 (비우면 「마을 관리인」)</span>
            <input
              className={ui.input}
              value={from}
              maxLength={20}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className={ui.field}>
            <span className={ui.label}>
              쪽지 <span className={ui.counter}>{note.length}/200</span>
            </span>
            <textarea
              className={cx(ui.input, social.note)}
              value={note}
              maxLength={200}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              required
            />
          </label>
        </div>

        <div className={g.step}>
          {stepTitle(3, "포인트")}
          <label className={ui.field}>
            <span className={ui.label}>보낼 포인트 (0이면 아이템만)</span>
            <input
              className={cx(ui.input, social.count)}
              type="number"
              min={0}
              max={BALANCE_CAP}
              value={points}
              onChange={(e) =>
                setPoints(
                  Math.max(
                    0,
                    Math.min(
                      BALANCE_CAP,
                      Math.floor(Number(e.target.value) || 0),
                    ),
                  ),
                )
              }
            />
          </label>
        </div>

        <div className={g.step}>
          {stepTitle(
            4,
            `아이템 고르기 (${lines.length}/${GIFT_MAX_ITEMS}종류)`,
          )}
          <input
            type="search"
            className={ui.input}
            placeholder="이름으로 모든 갈래에서 찾기 (꾸미기·외형·칭호·가구·요트·사냥…)"
            value={itemQuery}
            onChange={(e) => setItemQuery(e.target.value)}
            aria-label="아이템 검색"
          />
          {!itemQuery.trim() && (
            <>
              <div className={g.tabs} role="group" aria-label="아이템 갈래">
                {GIFT_CATS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={cx(ui.button, g.tab, g.catTab)}
                    aria-pressed={cat === t.key}
                    onClick={() => pickCat(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {catDef && catDef.groups.length > 1 && (
                <div className={g.tabs} role="group" aria-label="묶음">
                  {catDef.groups.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      className={cx(ui.button, g.tab)}
                      aria-pressed={group === t.key}
                      onClick={() => setGroup(t.key)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {shown.length === 0 ? (
            <p className={ui.hint}>맞는 아이템이 없어요.</p>
          ) : (
            <div className={g.grid}>
              {shown.map((i) => {
                const picked = lines.some((l) => l.itemId === i.id);
                return (
                  <button
                    key={i.id}
                    type="button"
                    className={cx(ui.button, g.card)}
                    aria-pressed={picked}
                    disabled={full && !picked}
                    onClick={() => addItem(i.id)}
                    title={i.desc}
                    data-gift-id={i.id}
                  >
                    <span className={g.icon}>
                      <GiftItemIcon itemId={i.id} size={32} />
                    </span>
                    <span className={g.name}>{i.name}</span>
                    <span className={g.sub}>{i.sub}</span>
                    {itemQuery.trim() && <span className={g.where}>{GIFT_CATS.find((c) => c.key === i.cat)?.label}</span>}
                  </button>
                );
              })}
            </div>
          )}

          <span className={ui.label}>고른 아이템</span>
          {lines.length === 0 ? (
            <p className={ui.hint}>
              누를 때마다 하나씩 담겨요.
            </p>
          ) : (
            <ul className={g.cart}>
              {lines.map((l) => {
                const def = itemById(l.itemId);
                const rule = giftTermRule(l.itemId);
                const days = l.term ? giftTermDays(l.term) : null;
                const mode = !l.term ? "ticket" : l.term === "perm" ? "perm" : "days";
                return (
                  <li key={l.itemId} className={g.cartLine}>
                    <GiftItemIcon itemId={l.itemId} size={24} />
                    <span className={g.cartName}>
                      {giftItemLabel(l.itemId)}{" "}
                      <span className={g.sub}>
                        {def ? `${def.price.toLocaleString("ko-KR")}P` : (giftKindLabel(l.itemId) ?? "")}
                      </span>
                    </span>
                    {rule && (
                      <select
                        className={cx(ui.input, g.termSelect)}
                        value={mode}
                        aria-label="받는 방식"
                        onChange={(e) =>
                          patchLine(l.itemId, {
                            term: e.target.value === "perm" ? "perm" : e.target.value === "days" ? "7d" : undefined,
                            count: 1,
                          })
                        }
                      >
                        {rule.ticket && <option value="ticket">기본 24시간 (가방 이용권)</option>}
                        {rule.days && <option value="days">기간 (날 수 · 바로 옷장에)</option>}
                        {rule.perm && <option value="perm">영구 소장</option>}
                      </select>
                    )}
                    {days !== null && (
                      <span className={g.days}>
                        {DAY_PRESETS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={cx(ui.button, g.stepBtn, g.dayBtn)}
                            aria-pressed={days === d}
                            onClick={() => patchLine(l.itemId, { term: `${d}d` })}
                          >
                            {d}일
                          </button>
                        ))}
                        <input
                          className={cx(ui.input, g.countInput)}
                          type="number"
                          min={1}
                          max={GIFT_TERM_DAYS_MAX}
                          value={days}
                          aria-label="날 수"
                          onChange={(e) =>
                            patchLine(l.itemId, {
                              term: `${Math.max(1, Math.min(GIFT_TERM_DAYS_MAX, Math.floor(Number(e.target.value) || 1)))}d`,
                            })
                          }
                        />
                        <span className={g.sub}>일</span>
                      </span>
                    )}
                    {!l.term && giftCountMax(l.itemId, GIFT_MAX_COUNT) > 1 && (
                      <span className={g.stepper}>
                        <button
                          type="button"
                          className={cx(ui.button, g.stepBtn)}
                          aria-label="하나 빼기"
                          onClick={() =>
                            patchLine(l.itemId, {
                              count: clampCount(l.count - 1, l.itemId),
                            })
                          }
                          disabled={l.count <= 1}
                        >
                          −
                        </button>
                        <input
                          className={cx(ui.input, g.countInput)}
                          type="number"
                          min={1}
                          max={giftCountMax(l.itemId, GIFT_MAX_COUNT)}
                          value={l.count}
                          aria-label="개수"
                          onChange={(e) =>
                            patchLine(l.itemId, {
                              count: clampCount(Number(e.target.value), l.itemId),
                            })
                          }
                        />
                        <button
                          type="button"
                          className={cx(ui.button, g.stepBtn)}
                          aria-label="하나 더"
                          onClick={() =>
                            patchLine(l.itemId, {
                              count: clampCount(l.count + 1, l.itemId),
                            })
                          }
                          disabled={l.count >= giftCountMax(l.itemId, GIFT_MAX_COUNT)}
                        >
                          +
                        </button>
                      </span>
                    )}
                    <button
                      type="button"
                      className={cx(ui.button, ui.quiet)}
                      onClick={() => removeLine(l.itemId)}
                    >
                      빼기
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className={g.step}>
          {stepTitle(5, "확인하고 보내기")}
          <dl className={g.summary}>
            <dt>받는 사람</dt>
            <dd>{targetText}</dd>
            <dt>쪽지</dt>
            <dd>
              <b>{payload.from ?? "마을 관리인"}</b>{" "}
              {payload.note || "(아직 안 적었어요)"}
            </dd>
            <dt>내용</dt>
            <dd>
              {[
                ...(points ? [`${points.toLocaleString("ko-KR")}P`] : []),
                ...items.map(lineText),
              ].join(", ") || "(포인트나 아이템을 넣어 주세요)"}
            </dd>
          </dl>
          <button
            type="submit"
            className={cx(ui.button, armed ? ui.danger : ui.primary)}
            disabled={busy || !ready}
          >
            {armed
              ? mode === "online"
                ? `접속 중인 ${(online?.count ?? 0).toLocaleString("ko-KR")}명에게 보낼까요? (한 번 더 누르기)`
                : mode === "all"
                ? "정말 전체에게 보낼까요? (한 번 더 누르기)"
                : picked.length > 1
                  ? `${picked.length}명에게 보낼까요? (한 번 더 누르기)`
                  : "이대로 보낼까요? (한 번 더 누르기)"
              : "확인"}
          </button>
          <p className={ui.hint}>
            받지 않은 선물은 30일 동안 보관돼요.
          </p>
        </div>
      </form>

      <div className={social.logBox}>
        <h2 className={styles.subTitle}>발송 기록</h2>
        {!log && <Loading />}
        {log?.gifts.length === 0 && <Empty>아직 보낸 선물이 없어요.</Empty>}
        {log && log.gifts.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table} aria-label="선물 발송 기록">
              <thead>
                <tr>
                  <th scope="col">보낸 때</th>
                  <th scope="col">대상</th>
                  <th scope="col">쪽지</th>
                  <th scope="col">내용</th>
                  <th scope="col" className={styles.num}>
                    받음
                  </th>
                </tr>
              </thead>
              <tbody>
                {log.gifts.map((r) => (
                  <tr key={r.id}>
                    <td className={styles.nowrap}>{when(r.createdAt)}</td>
                    <td>
                      {r.target === "all"
                        ? "전체"
                        : r.targets && r.targets.length > 1
                          ? (
                            <>
                              <span className={styles.nowrap}>{r.targets.length}명</span>{" "}
                              {r.targets.map((id, i) => r.targetNames?.[i] ?? id.slice(0, 8)).join(", ")}
                            </>
                          )
                          : (r.targetName ?? r.target.slice(0, 8))}
                    </td>
                    <td className={social.noteCell} title={r.note}>
                      <b>{r.from}</b> {r.note}
                    </td>
                    <td>
                      {[
                        ...(r.points ? [`${r.points}P`] : []),
                        ...r.items.map(lineText),
                      ].join(", ")}
                    </td>
                    <td className={styles.num}>{r.claims.toLocaleString("ko-KR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
