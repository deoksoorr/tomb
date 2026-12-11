"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { bridge } from "@/game/bridge";
import { yachtHorn } from "@/game/sea/yacht/yachtHorn";
import type { DressInput } from "@/game/sea/yacht/yachtDress";
import { errorMessage } from "@/lib/api";
import { josa } from "@/lib/josa";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { meStore } from "@/lib/hooks/useMe";
import { currentMapConcept } from "@/lib/mapConceptClient";
import { yachtDefaultName } from "@/lib/yacht/catalog";
import { deckLeft, gearOf, gearSlotOf, yachtBagFor, yachtListed, yachtOwned, yachtOwnMax, type YachtGearSlot } from "@/lib/yacht/gear";
import { YACHT_PAINT_SWATCHES, YACHT_SHOP, YACHT_SHOP_GRADE_NAMES, YACHT_SHOP_TABS, type YachtShopRow } from "@/lib/yacht/shopCatalog";
import { yachtShopApi } from "@/lib/yacht/shopClient";
import { useYachtChannel } from "./useYachtChannel";
import type { YachtShopStatus } from "@/lib/yacht/shopService";
import shop from "../shop/ShopDialog.module.css";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import DeckEditor from "./DeckEditor";
import styles from "./yachtShop.module.css";
import YachtPaint from "./YachtPaint";
import YachtStage, { type StageFocus } from "./YachtStage";
import { thumbScale, yachtShopThumb } from "./yachtShopThumb";

// 12/9 달물결 마리나 「선박용품점」 (창구 E → bridge "marina:shop"). 상점 창(ShopDialog) 판 그대로: 왼쪽 자세히 보기 + 오른쪽 목록.
// 왼쪽 미리보기 = 내 요트에 입혀 본 모습 (가구는 빈 칸에 4방향 돌려 보기 · 천 가구는 염색 견본, 조명은 밤, 물살은 고물 뒤, 뱃고동은 들어 보기).
// 산 것은 「요트 보관함」(계정에 남는다). 깃발·무늬·이름판·조명·뱃고동·물살은 여기서 바로 끼우고, 가구는 [갑판 꾸미기]로 놓는다.
// 요트가 없으면 구경만 (견본 요트에 입혀 보고, 사기 단추 대신 「요트를 먼저 분양받아요」).
// 드롭 한정(먼바다 2차)은 가졌을 때만, 계절 한정은 그 철에만 목록에 뜬다 (lib/yacht/gear yachtListed — 서버도 같은 규칙).

/** 요트가 없을 때 구경용 견본 (2단계 모던) */
const SAMPLE: DressInput = { tier: 2, design: "modern", deck: [], gear: {} };
/** 천 가구 염색 견본 (미리보기만) */
const FURN_SWATCHES = [0xa8282e, 0x1e6a40, 0xdcc8ff, 0x34343c, 0xffd23a];
const DIR_NAMES = ["앞", "왼쪽", "뒤", "오른쪽"] as const;

export default function YachtShopLayer() {
  const [open, setOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  useBridgeEvent("marina:shop", () => setOpen(true));
  useBridgeEvent("yacht:deck:open", () => setDeckOpen(true));
  return (
    <>
      {open && <YachtShop onClose={() => setOpen(false)} onDeck={() => setDeckOpen(true)} />}
      {deckOpen && <DeckEditor onClose={() => setDeckOpen(false)} />}
    </>
  );
}

function YachtShop({ onClose, onDeck }: { onClose: () => void; onDeck: () => void }) {
  const baseId = useId();
  const [st, setSt] = useState<YachtShopStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState(YACHT_SHOP_TABS[0].key);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [dir, setDir] = useState(0);
  const [dye, setDye] = useState<number | null>(null);
  const [paint, setPaint] = useState<number | null>(null);
  const [nightView, setNightView] = useState<boolean | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useBridgeValue("map:concept");
  const concept = currentMapConcept();
  // 12/10 채널마다 한 척 — 지금 채널의 내 배 (보관함은 계정 공용: 사기는 아무 배나 있으면, 끼우기·갑판은 이 채널 배)
  const ch = useYachtChannel();

  const load = useCallback(
    () =>
      yachtShopApi.status(ch).then(
        (s) => {
          setSt(s);
          setLoadError(null);
        },
        (e: unknown) => setLoadError(errorMessage(e)),
      ),
    [ch],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const now = st?.now ?? 0;
  const bag = useMemo(() => st?.bag ?? {}, [st]);
  const y = st?.yacht ?? null;
  /** 아무 채널에나 내 요트가 있는지 (옛 응답이면 이 채널 배로) */
  const owns = st?.owns ?? !!y;
  const tabDef = YACHT_SHOP_TABS.find((t) => t.key === tab) ?? YACHT_SHOP_TABS[0];
  const rowsOf = (kinds: readonly string[]) => YACHT_SHOP.filter((r) => kinds.includes(r.kind) && (!st || yachtListed(r, now, yachtOwned(bag, r.id))));
  const rows = rowsOf(tabDef.kinds);
  const shown = rows.find((r) => r.id === picked[tab]) ?? rows[0];
  const onSale = new Set(st?.onSale ?? []);

  const input: DressInput = y ? { tier: y.tier, design: y.design, hull: y.hull, accent: y.accent, deck: y.deck, gear: y.gear ?? {} } : SAMPLE;
  const paintInput: DressInput = paint !== null ? { ...input, hull: `#${paint.toString(16).padStart(6, "0")}` } : input;
  const night = nightView ?? tab === "light";
  const focus: StageFocus = !shown ? "all" : shown.kind === "furniture" ? "furn" : shown.kind === "flag" ? "flag" : shown.kind === "plate" ? "plate" : shown.kind === "wake" ? "stern" : "all";
  const shipName = y ? y.name || yachtDefaultName(y.design, y.tier) : "달물결호";

  function pick(id: string) {
    setPicked((p) => ({ ...p, [tab]: id }));
    setDir(0);
    setDye(null);
    const row = YACHT_SHOP.find((r) => r.id === id);
    if (row?.kind === "horn") yachtHorn().play(id);
  }
  function switchTab(k: string) {
    setTab(k);
    setDir(0);
    setDye(null);
    setPaint(null);
    setNightView(null);
    listRef.current?.scrollTo({ top: 0 });
  }

  async function buy(row: YachtShopRow) {
    setPending(row.id);
    setNotice(null);
    try {
      const res = await yachtShopApi.buy(ch, row.id);
      setSt(res);
      void meStore.refresh();
      bridge.emit("forage:coin");
      setNotice(row.kind === "furniture" ? `${josa(row.name, "을", "를")} 요트 보관함에 넣었어요. [갑판 꾸미기]로 놓아요.` : `${josa(row.name, "을", "를")} 요트 보관함에 넣었어요. [끼우기]로 바로 바꿀 수 있어요.`);
    } catch (e) {
      setNotice(errorMessage(e));
      void load();
    } finally {
      setPending(null);
    }
  }

  async function equip(row: YachtShopRow | null, s: YachtGearSlot) {
    setPending(`eq:${s}`);
    setNotice(null);
    try {
      const res = await yachtShopApi.equip(ch, s, row ? row.id : null);
      setSt(res);
      setNotice(row ? `${josa(row.name, "을", "를")} 끼웠어요. 마리나에 바로 보여요.` : s === "decal" ? "선체 무늬를 벗었어요." : "기본으로 되돌렸어요.");
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setPending(null);
    }
  }

  function actions(row: YachtShopRow) {
    const owned = yachtOwned(bag, row.id);
    const s = gearSlotOf(row.kind);
    const worn = s && y ? gearOf(y.gear, s) === row.id : false;
    const out: React.ReactNode[] = [];
    if (row.kind === "paint") return null;
    const canBuy = row.source !== "free" && onSale.has(row.id) && owned < yachtOwnMax(row);
    if (canBuy) {
      const short = (st?.points ?? 0) < row.price;
      out.push(
        <button
          key="buy"
          type="button"
          className={cx(ui.button, ui.primary, shop.buy)}
          disabled={!owns || !st || short || pending !== null}
          onClick={() => buy(row)}
          aria-label={`${row.name}, ${row.price}포인트에 사기`}
        >
          {pending === row.id ? "사는 중…" : !owns ? "요트를 먼저 분양받아요" : `${row.price.toLocaleString("ko-KR")}P ${short ? "· 모자라요" : "사기"}`}
        </button>,
      );
    } else if (row.source === "drop" && owned < 1) {
      out.push(
        <p key="drop" className={shop.meta}>
          상점에서 팔지 않아요 · {row.dropNote}
        </p>,
      );
    } else if (row.source === "season" && owned < 1 && !onSale.has(row.id)) {
      out.push(
        <p key="season" className={shop.meta}>
          {row.season === "christmas" ? "12월" : "겨울(12~2월)"}에만 팔아요
        </p>,
      );
    }
    if (s && y && owned > 0) {
      out.push(
        worn ? (
          <div key="eq" className={styles.equipRow}>
            <span className={styles.wearing}>끼우는 중</span>
            {(row.source !== "free" || s === "decal") && (
              <button type="button" className={ui.button} disabled={pending !== null} onClick={() => equip(null, s)}>
                {s === "decal" ? "벗기" : "기본으로"}
              </button>
            )}
          </div>
        ) : (
          <button key="eq" type="button" className={cx(ui.button, shop.buy)} disabled={pending !== null} onClick={() => equip(row, s)}>
            {pending === `eq:${s}` ? "끼우는 중…" : "끼우기"}
          </button>
        ),
      );
    }
    if (row.kind === "furniture" && y && owned > 0)
      out.push(
        <button key="deck" type="button" className={cx(ui.button, shop.buy)} onClick={onDeck}>
          갑판 꾸미기 · 보관함 {deckLeft(yachtBagFor(bag, st?.away), y.deck, row.id)}개
        </button>,
      );
    return out;
  }

  const metaOf = (row: YachtShopRow) => {
    const bits: string[] = [];
    if (row.kind === "furniture") {
      bits.push(row.dirs === 4 ? "4방향" : "돌리기 없음", row.slots === 2 ? "2칸" : "1칸");
      if (row.act) bits.push(row.act);
      if (row.minTier) bits.push(`${row.minTier}단계부터`);
    }
    if (row.glow) bits.push("밤에 빛나요");
    const owned = yachtOwned(bag, row.id);
    if (row.source === "free") bits.push("처음부터 가짐");
    else if (owned > 0) bits.push(row.kind === "furniture" ? `보관함 ${owned}개${y ? ` · 갑판 ${y.deck.filter((p) => p.i === row.id).length}개` : ""}` : "가지고 있어요");
    return bits.join(" · ");
  };

  const priceLabel = (row: YachtShopRow) =>
    row.source === "free" ? "기본" : row.source === "drop" ? "먼바다 드롭" : row.kind === "paint" && row.price === 0 ? "염색권" : `${row.price.toLocaleString("ko-KR")}P`;

  return (
    <Dialog title="선박용품점" onClose={onClose} className={shop.window}>
      <div className={shop.shop}>
        <div className={shop.top}>
          <p className={shop.balance}>
            내 포인트 <strong>{st ? st.points.toLocaleString("ko-KR") : "–"}</strong>
          </p>
          <p className={shop.topHint}>산 꾸미기는 「요트 보관함」에 들어가요 · 가구는 [갑판 꾸미기]로 놓아요</p>
        </div>
        {loadError && !st && <p className={ui.error}>{loadError}</p>}
        {st && !y && (
          <p className={styles.noYacht} role="status">
            {owns
              ? "이 채널엔 내 요트가 없어요. 산 물건은 요트 보관함에 같이 들어가고, 끼우기·갑판 꾸미기는 내 요트가 있는 채널에서 해요."
              : "요트를 먼저 분양받아요. 마리나 사무소에서 분양받으면 여기서 꾸밀 수 있어요. 지금은 견본 요트로 구경만 해요."}
          </p>
        )}

        <div className={shop.tabs} role="tablist" aria-label="물건 종류">
          {YACHT_SHOP_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`${baseId}-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls={`${baseId}-panel`}
              className={shop.tab}
              onClick={() => switchTab(t.key)}
            >
              {t.label}
              <span className={shop.tabCount}>{rowsOf(t.kinds).length}</span>
            </button>
          ))}
        </div>

        <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-${tab}`} className={cx(shop.panel, styles.panel)}>
          {shown && (
            <section className={cx(shop.detail, styles.detail)} aria-label="자세히 보기" aria-live="polite">
              <div className={styles.stageWrap}>
                <YachtStage
                  className={styles.stage}
                  yacht={tab === "paint" ? paintInput : input}
                  concept={concept}
                  tryOn={shown.kind === "paint" ? null : { id: shown.id, dir, ...(dye !== null ? { dye } : {}) }}
                  night={night}
                  wake={shown.kind === "wake" ? shown.id : null}
                  focus={focus}
                  name={shipName}
                  label={`${y ? "내 요트" : "견본 요트"}에 ${josa(shown.name, "을", "를")} ${shown.kind === "furniture" ? "놓아" : "입혀"} 본 모습`}
                />
              </div>
              <div className={styles.controls}>
                <div className={styles.dirs}>
                  {shown.kind === "furniture" &&
                    shown.dirs === 4 &&
                    DIR_NAMES.map((n, i) => (
                      <button key={n} type="button" className={styles.chip} aria-pressed={dir === i} onClick={() => setDir(i)} aria-label={`${n}에서 보기`}>
                        {n}
                      </button>
                    ))}
                  <button type="button" className={styles.chip} aria-pressed={night} onClick={() => setNightView(!night)} aria-label={night ? "낮으로 보기" : "밤으로 보기"}>
                    {night ? "☾ 밤" : "☀ 낮"}
                  </button>
                  {shown.kind === "horn" && (
                    <button type="button" className={styles.chip} onClick={() => yachtHorn().play(shown.id)}>
                      ♪ 들어 보기
                    </button>
                  )}
                </div>
                {shown.kind === "furniture" && shown.dye && (
                  <div className={styles.swatches} role="group" aria-label="염색 미리보기">
                    <span className={styles.swLabel}>염색 미리보기</span>
                    <button type="button" className={styles.sw} aria-pressed={dye === null} onClick={() => setDye(null)} aria-label="기본 색">
                      기본
                    </button>
                    {FURN_SWATCHES.map((c) => (
                      <button key={c} type="button" className={styles.sw} style={{ background: `#${c.toString(16).padStart(6, "0")}` }} aria-pressed={dye === c} onClick={() => setDye(c)} aria-label="염색 견본" />
                    ))}
                  </div>
                )}
                {tab === "paint" && (
                  <div className={styles.swatches} role="group" aria-label="선체 색 미리보기">
                    <span className={styles.swLabel}>선체 색 견본</span>
                    <button type="button" className={styles.sw} aria-pressed={paint === null} onClick={() => setPaint(null)} aria-label="지금 색">
                      지금
                    </button>
                    {YACHT_PAINT_SWATCHES.map((s) => (
                      <button key={s.c} type="button" className={styles.sw} title={s.name} style={{ background: `#${s.c.toString(16).padStart(6, "0")}` }} aria-pressed={paint === s.c} onClick={() => setPaint(s.c)} aria-label={s.name} />
                    ))}
                  </div>
                )}
              </div>
              <div className={shop.info}>
                <p className={shop.name}>
                  {shown.name}
                  <span className={shop.tierTag} data-tier={shown.grade}>
                    {YACHT_SHOP_GRADE_NAMES[shown.grade]}
                  </span>
                </p>
                <p className={shop.desc}>{shown.desc}</p>
                {metaOf(shown) && <p className={shop.meta}>{metaOf(shown)}</p>}
                {actions(shown)}
              </div>
            </section>
          )}

          <div className={shop.listCol}>
            {tab === "paint" && (
              <div className={styles.paintBox}>
                {y ? (
                  <YachtPaint yacht={y} onPainted={() => void load()} />
                ) : (
                  <p className={shop.meta}>요트를 분양받으면 가방의 염색권으로 선체·포인트 띠를 칠할 수 있어요.</p>
                )}
              </div>
            )}
            <ul ref={listRef} className={cx(shop.grid, "more-fade")} aria-label={`${tabDef.label} 목록`}>
              {rows.map((row) => {
                const t = yachtShopThumb(row.id);
                const k = thumbScale(t.w, t.h);
                const owned = yachtOwned(bag, row.id);
                const s = gearSlotOf(row.kind);
                const worn = s && y ? gearOf(y.gear, s) === row.id : false;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      className={shop.tile}
                      data-tier={row.grade}
                      aria-pressed={shown?.id === row.id}
                      title={`${row.name} — ${row.desc}`}
                      onClick={() => pick(row.id)}
                    >
                      <span className={shop.thumb}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={t.url} width={t.w * k} height={t.h * k} alt="" style={{ imageRendering: "pixelated" }} />
                      </span>
                      <span className={shop.tileName}>{row.name}</span>
                      <span className={shop.tilePrice}>
                        {priceLabel(row)}
                        {worn ? <span className={shop.badge}>끼움</span> : owned > 0 && row.source !== "free" ? <span className={shop.badge}>보유</span> : null}
                        {row.source === "season" && <span className={shop.badge}>{row.season === "christmas" ? "12월" : "겨울"}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <p className={shop.notice} role="status">
          {notice}
        </p>
      </div>
    </Dialog>
  );
}
