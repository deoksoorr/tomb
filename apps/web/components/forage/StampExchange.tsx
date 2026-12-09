"use client";

import { useEffect, useRef, useState } from "react";
import { DIR, isNameSlot, isPermanentUntil, itemById } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import { isOneTime, questRewardById, type QuestReward } from "@/lib/forage/quests/catalog";
import { questApi } from "@/lib/forage/quests/client";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { readItem } from "@/lib/storage";
import { LS } from "@/lib/types";
import { currentLook } from "../account/items";
import { resolveAvatar, SLOT_NAMES } from "../account/wardrobe";
import { ItemDyeLine } from "../dye/itemDyeInfo";
import { fittingLook } from "../shop/fitting";
import NameStylePreview from "../shop/NameStylePreview";
import OutfitPreview from "../shop/OutfitPreview";
import shop from "../shop/ShopDialog.module.css";
import { cx } from "../ui/cx";
import ItemIcon from "../ui/ItemIcon";
import LookScoreBadge from "../ui/LookScoreBadge";
import { useMoreBelowRef, watchMoreBelow } from "../ui/moreBelow";
import ui from "../ui/ui.module.css";
import { questStore, useQuests } from "./questStore";
import q from "./quest.module.css";

// 11/15: 도장 교환소 (버스 정류장 마당 의뢰 게시판의 [도장 교환소] 칸). 상점에 없는 의뢰 전용 물건을 의뢰 도장으로만 받는다.
// 이달의 교환소: 이달의 칸은 1일 새벽 5시에 바뀌고(서버가 정한 목록 board.shop), 염색권 2종은 늘. 다음 달 것 셋을 미리 보여 준다.
// 꾸미기·이모티콘·외형은 한 번만(영구, 가지면 "가짐"), 염색권은 몇 장이든.
// 12/9 운영자 「도장 교환소도 미리보기가 필요하다, 상점처럼」: 상점(ShopDialog)과 같은 틀 — 왼쪽(폰은 위) 자세히 보기 + 오른쪽 카드 격자.
//      꾸미기는 내 아바타에 입혀 4방향으로 돌려 보고(OutfitPreview), 이름 꾸미기는 낮·밤 이름표(NameStylePreview), 외형은 그 몸으로 바꿔 본다.
//      의뢰 보상 꾸미기는 염색 불가(protocol isDyeableCosmetic — 보상 표시)라 염색 줄에 그렇게 보인다. 다음 달 것도 골라서 미리 볼 수 있다

const TIER_LABEL = { rare: "희귀", legend: "전설" } as const;
const DAY_MS = 86_400_000;
const monthLabel = (m: string) => `${Number(m.slice(4, 6))}월`;
/** "12일" · 하루 안 남았으면 "5시간" */
const leftText = (ms: number) => (ms >= DAY_MS ? `${Math.ceil(ms / DAY_MS)}일` : `${Math.max(1, Math.ceil(ms / 3_600_000))}시간`);

type Sec = "month" | "always" | "next";

/** viewOnly = 어디서든 보는 의뢰 창(QuestPeek)의 [도장 교환소] 칸: 미리보기·값·가진 것만 보이고 교환 단추는 잠긴다 (교환은 게시판 앞에서) */
export default function StampExchange({ viewOnly = false }: { viewOnly?: boolean } = {}) {
  const { board, error } = useQuests();
  const { me } = useMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // 착용 남은 시간 판단 기준 (렌더 중에 시계를 읽지 않는다)
  const [openedAt] = useState(() => Date.now());
  const [savedColor] = useState(() => readItem(LS.color));
  const listRef = useRef<HTMLUListElement>(null);
  const listMore = useMoreBelowRef(listRef);

  useEffect(() => {
    void questStore.refresh();
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  // 달이 바뀌면 새 목록
  useEffect(() => {
    if (board?.shop && now >= board.shop.endsAt) void questStore.refresh(true);
  }, [board, now]);

  async function take(r: QuestReward) {
    setBusy(r.id);
    setNotice(null);
    try {
      const res = await questApi.exchange(r.id);
      questStore.set(res.board);
      meStore.set(res.me);
      setNotice(
        r.kind === "cosmetic"
          ? `${res.name}을(를) 받았어요. 가방 → 꾸미기에서 입어요.`
          : r.kind === "body"
            ? `${res.name}을(를) 받았어요. 칭호 「수집왕」도 생겼어요.`
            : `${res.name}을(를) 가방에 넣었어요.`,
      );
    } catch (e) {
      setNotice(errorMessage(e));
      void questStore.refresh(true);
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  if (!board?.shop) return <p className={error ? ui.error : ui.hint}>{error ?? "교환소를 여는 중…"}</p>;
  const { shop: month } = board;
  const list = (ids: readonly string[]) => ids.map((id) => questRewardById(id)).filter((r): r is QuestReward => !!r);
  const sections: { sec: Sec; label: string; side?: string; rows: QuestReward[] }[] = [
    { sec: "month" as const, label: `이달의 교환소 · ${monthLabel(month.month)}`, side: `남은 기간 ${leftText(month.endsAt - now)}`, rows: list(month.items) },
    { sec: "always" as const, label: "언제나", rows: list(month.always) },
    ...(month.preview ? [{ sec: "next" as const, label: `다음 달 미리 보기 · ${monthLabel(month.preview.month)}`, rows: list(month.preview.ids) }] : []),
  ].filter((s) => s.rows.length > 0);
  const all = sections.flatMap((s) => s.rows.map((r) => ({ r, sec: s.sec })));
  const keyOf = (sec: Sec, id: string) => `${sec}:${id}`;
  const shownRow = all.find((x) => keyOf(x.sec, x.r.id) === picked) ?? all[0];

  // 교환소 밖에서 받은 영구 꾸미기(운영 지급 등)·이모티콘 묶음도 가진 것으로 본다
  const permOwned = new Set([...(me?.equipped ?? []), ...(me?.stash ?? [])].filter((e) => isPermanentUntil(e.until)).map((e) => e.itemId));
  const has = (r: QuestReward) => isOneTime(r) && (board.owned.includes(r.id) || permOwned.has(r.id) || (r.kind === "flag" && (me?.inventory[r.id] ?? 0) > 0));

  const { color, body } = resolveAvatar(undefined, me, savedColor);
  const look = me ? currentLook(me.equipped, openedAt) : [];

  function detail(r: QuestReward, sec: Sec) {
    const it = itemById(r.id);
    const name = it?.name ?? r.name;
    const slot = it?.kind === "cosmetic" ? it.slot : undefined;
    const isName = !!slot && isNameSlot(slot);
    const fitting = fittingLook(look, it?.kind === "cosmetic" ? r.id : null);
    const fitNote = it?.kind === "cosmetic" ? (fitting.wearing ? "지금 착용 중이에요." : fitting.replaced ? `입으면 지금 입은 ${fitting.replaced.name}은(는) 벗어 둬요.` : null) : null;
    const owned = has(r);
    const got = board!.bought[r.id] ?? 0;
    const inBag = me?.inventory[r.id] ?? 0;
    const short = board!.stamps < r.price;
    // 외형은 그 몸으로 바꿔 입은 모습 (지금 입은 꾸미기 그대로)
    const lookBody = it?.kind === "unlock" && it.body ? it.body : body;
    const stage = isName ? (
      <NameStylePreview className={shop.namePreview} color={color} body={body} look={fitting.look} name={me?.name ?? "내 이름"} label={`내 이름표에 ${name}을(를) 달아 본 모습 (낮·밤)`} />
    ) : it?.kind === "cosmetic" || (it?.kind === "unlock" && it.body) ? (
      <OutfitPreview
        className={shop.fitPreview}
        color={color}
        body={lookBody}
        look={fitting.look}
        label={it.kind === "cosmetic" ? `내 아바타가 ${name}을(를) 입어 본 모습` : `${name}으로 바꿔 본 모습`}
        facing={slot === "pack" ? DIR.up : DIR.down}
      />
    ) : (
      <div className={shop.bigIcon}>
        <ItemIcon itemId={r.id} size={64} />
      </div>
    );
    return (
      <section ref={watchMoreBelow} className={cx(shop.detail, isName && shop.detailName, "more-fade")} aria-label="자세히 보기" aria-live="polite">
        {/* 그림 칸은 고정 크기 (상점과 같다 — 물건을 바꿔도 글·교환 버튼 자리가 그대로) */}
        <div className={shop.stageBox} data-preview-box="">
          {stage}
        </div>
        <div className={shop.info}>
          <p className={shop.name}>
            {slot && <span className={shop.slotTag}>{SLOT_NAMES[slot]}</span>}
            {name}
            {r.tier && (
              <span className={shop.tierTag} data-tier={r.tier}>
                {TIER_LABEL[r.tier]}
              </span>
            )}
          </p>
          <p className={shop.desc}>{it?.desc ?? r.desc}</p>
          {it?.kind === "cosmetic" && <LookScoreBadge itemId={r.id} className={shop.lookScore} />}
          {it?.kind === "unlock" && it.body && <LookScoreBadge body={it.body} className={shop.lookScore} />}
          <p className={shop.meta}>
            {/* 11/15 기간이 있는지 한눈에: 꾸미기·외형·이모티콘은 영구, 염색권은 한 번 쓰면 없어진다 */}
            {isOneTime(r) ? "영구 · 한 번만 교환" : "1회용 · 몇 장이든 교환"}
            {!isOneTime(r) && got > 0 && ` · ${got}장 받음`}
            {!isOneTime(r) && inBag > 0 && ` · 가방에 ${inBag}장`}
          </p>
          {fitNote && <p className={shop.fitNote}>{fitNote}</p>}
          {it?.kind === "cosmetic" && (
            <p className={shop.meta}>
              <ItemDyeLine itemId={r.id} itemDyes={me?.itemDyes} />
            </p>
          )}
          {exchangeButton(r, sec, name, owned, short)}
        </div>
      </section>
    );
  }

  function exchangeButton(r: QuestReward, sec: Sec, name: string, owned: boolean, short: boolean) {
    if (owned) {
      return (
        <button type="button" className={cx(ui.button, shop.buy)} disabled>
          가짐
        </button>
      );
    }
    if (sec === "next" || viewOnly) {
      const why = sec === "next" ? `${monthLabel(board!.shop!.preview!.month)}에 열려요` : "교환은 게시판에서";
      return (
        <button type="button" className={cx(ui.button, shop.buy)} disabled aria-label={`${name}, 도장 ${r.price}개 · ${why}`}>
          <span>
            도장 {r.price} · {why}
          </span>
        </button>
      );
    }
    if (confirm === r.id) {
      return (
        <span className={q.confirmRow}>
          <button type="button" className={cx(ui.button, shop.buy)} disabled={!!busy} onClick={() => setConfirm(null)}>
            취소
          </button>
          <button type="button" className={cx(ui.button, ui.primary, shop.buy)} disabled={!!busy} onClick={() => void take(r)} aria-label={`도장 ${r.price}개로 ${name} 교환`}>
            {busy === r.id ? "교환 중…" : "교환"}
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        className={cx(ui.button, ui.primary, shop.buy)}
        disabled={!!busy || short}
        onClick={() => setConfirm(r.id)}
        aria-label={`${name}, 도장 ${r.price}개로 교환하기${short ? " (도장이 모자라요)" : ""}`}
      >
        <span>
          도장 {r.price} · {short ? "모자라요" : "교환하기"}
        </span>
      </button>
    );
  }

  function pick(key: string, id: string) {
    setPicked(key);
    if (confirm !== id) setConfirm(null);
  }

  return (
    <div className={q.board}>
      <div className={shop.panel}>
        {shownRow && detail(shownRow.r, shownRow.sec)}
        <div className={shop.listCol}>
          <ul ref={listMore} className={cx(shop.grid, "more-fade")} aria-label="도장 교환소 목록">
            {sections.map((s) => [
              <li key={`h-${s.sec}`} className={cx(q.secHead, q.gridHead)}>
                <span>{s.label}</span>
                {s.side && <small>{s.side}</small>}
              </li>,
              ...s.rows.map((r) => {
                const it = itemById(r.id);
                const name = it?.name ?? r.name;
                const owned = has(r);
                return (
                  <li key={`${s.sec}-${r.id}`}>
                    <button
                      type="button"
                      className={shop.tile}
                      data-tier={r.tier}
                      data-next={s.sec === "next" || undefined}
                      aria-pressed={!!shownRow && keyOf(shownRow.sec, shownRow.r.id) === keyOf(s.sec, r.id)}
                      title={`${name} — ${it?.desc ?? r.desc}`}
                      aria-label={`${name}, 도장 ${r.price}개${owned ? ", 가짐" : ""}${it?.kind === "cosmetic" ? ", 눌러서 입어 보기" : ""}`}
                      onClick={() => pick(keyOf(s.sec, r.id), r.id)}
                    >
                      <span className={shop.thumb}>
                        <ItemIcon itemId={r.id} size={48} />
                      </span>
                      <span className={shop.tileName}>{name}</span>
                      {it?.kind === "cosmetic" && <LookScoreBadge itemId={r.id} />}
                      <span className={shop.tilePrice}>
                        도장 {r.price}
                        {owned ? <span className={shop.badge}>가짐</span> : !isOneTime(r) ? <span className={shop.badge}>1회용</span> : null}
                      </span>
                    </button>
                  </li>
                );
              }),
            ])}
          </ul>
        </div>
      </div>
      <p className={cx(ui.hint, q.shopFoot)} role="status">
        {notice ?? (viewOnly ? "교환은 마을 의뢰 게시판의 [도장 교환소]에서 해요. 도장은 사라지지 않아요." : "도장은 사라지지 않아요. 남에게 줄 수 없어요.")}
      </p>
    </div>
  );
}
