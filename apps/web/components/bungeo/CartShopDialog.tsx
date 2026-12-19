"use client";

import { resellBuyNote } from "@/lib/resell";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { DIR, bodyLabel, isAvatarBody, isPermanentUntil, isTitleId, itemById, seasonSetDef } from "@tomb/protocol";
import { bridge } from "@/game/bridge";
import { errorMessage } from "@/lib/api";
import type { Me } from "@/lib/types";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { batchim, setBonusText } from "@/lib/seasonShop/rules";
import { readItem } from "@/lib/storage";
import { LS } from "@/lib/types";
import { applyStyle } from "../account/actions";
import { currentLook } from "../account/items";
import { resolveAvatar, SLOT_NAMES } from "../account/wardrobe";
import AvatarSprite from "../entry/AvatarSprite";
import { fittingLook } from "../shop/fitting";
import OutfitPreview from "../shop/OutfitPreview";
import shop from "../shop/ShopDialog.module.css";
import season from "../seasonShop/SeasonShopDialog.module.css";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ItemIcon from "../ui/ItemIcon";
import LookScoreBadge from "../ui/LookScoreBadge";
import { watchMoreBelow } from "../ui/moreBelow";
import ui from "../ui/ui.module.css";

// 11/29 비밀 수레 상점 창 공용 틀 (11/22 「골목 붕어빵 수레」 창을 그대로 떼어 냈다 — 붕어빵 수레 · 밤의 셀렉트숍이 같이 쓴다).
//  - 영구 소장만 · 값 고정. 묶음마다 줄 (세트는 다 입으면 칭호 덤 — setOf)
//  - 입어 보기는 계절 보따리상과 같은 무대 (OutfitPreview). 외형은 그 몸으로 바꿔 본 모습, 펫은 데리고 선 모습
//  - 수레가 떠난 뒤에 열면 「떠났어요」만 (언제 오는지는 말하지 않는다)

export type CartRow = {
  kind: "cosmetic" | "body";
  id: string;
  name: string;
  group: string;
  price: number;
  owned: boolean;
  /** 12/17 기간제 가게(반짝 공방): 지금 만료 시각 (없으면 null) */
  until?: number | null;
};
export type CartStatus = { open: boolean; items: CartRow[]; points: number };
export type CartAt = { map: string; x: number; y: number };
export type CartBuyResult = CartStatus & {
  me: Me;
  lookGrant: string;
  got: string;
};

/** 수레마다 다른 것: 제목 · 인사 · 닫힌 뒤 문구 · 불러오는 중 문구 · API · 외형 설명 · 세트 묶음 이름 → 세트 id · 꾸미기 테마(className) */
export type CartShopConfig = {
  title: string;
  hello: string;
  closed: string;
  loading: string;
  listLabel: string;
  api: {
    status: () => Promise<CartStatus>;
    buy: (id: string, at: CartAt | null) => Promise<CartBuyResult>;
  };
  bodyDesc: (id: string) => string;
  setOf: Readonly<Record<string, string>>;
  className?: string;
  /** 11/29 사기 성공 문구를 수레마다 (없으면 붕어빵 수레 문구 — 소장·영구로 샀어요) */
  bought?: (name: string) => string;
  /** 11/29 한 벌 덤 안내를 수레마다 (없으면 계절 보따리상과 같은 setBonusText — 셀렉트숍은 칭호 능력까지) */
  setText?: (set: string) => string;
  /**
   * 11/29 세트마다 「한 벌 입어 보기」 (셀렉트숍): 누르면 왼쪽 자세히 보기 자리에 render(세트 id)가 그린 무대를 띄운다.
   * all = 목록 맨 위 「네 벌 모두」 같은 덧붙은 입어 보기 [id, 단추 글자, 설명]
   */
  /**
   * 12/17 기간제 가게 (반짝 공방 말풍선 테마 7일): 버튼이 [N일 사기]·[N일 연장], 칸에 남은 기간.
   * owned(영구로 가짐)일 때만 못 산다
   */
  term?: { days: number; note: string };
  /** 12/18 맨 위 안내 한 줄 더 (topHint는 폰에서 숨지만 이것은 폰에서도 한 줄로 보인다) */
  notice?: string;
  /** 12/17 물건 하나 자세히 보기의 그림 (없으면 입어 보기 무대) */
  preview?: (id: string, ctx: { color: string; body: string; wearing: readonly string[]; name: string }) => ReactNode;
  /**
   * 12/17 위 탭 (준비 중인 탭은 눌리지 않는다). 처음엔 첫 탭.
   * group = 이 탭에 보일 묶음 이름 앞머리 (없으면 전부), term = 이 탭만 기간제 여부 (null = 영구 가게, 없으면 config.term)
   */
  tabs?: readonly { label: string; ready: boolean; group?: string; term?: { days: number; note: string } | null }[];
  setPreview?: {
    render: (pick: string, ctx: { color: string; body: string; wearing: readonly string[]; name: string }) => ReactNode;
    all?: { id: string; label: string; text: string };
  };
};

/** at = 수레에 말을 건 맵·자리 (서버가 그 회차 수레 가까이인지 본다 — 멀면 「수레 가까이에서 살 수 있어요」) */
type Props = {
  onClose: () => void;
  at?: CartAt | null;
  avatar?: { color: string; body?: string };
  config: CartShopConfig;
};

export default function CartShopDialog({ onClose, at = null, avatar, config }: Props) {
  const descOf = (r: CartRow): string => (r.kind === "body" ? config.bodyDesc(r.id) : (itemById(r.id)?.desc ?? ""));
  const { me } = useMe();
  const [status, setStatus] = useState<CartStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  /** 11/29 「한 벌 입어 보기」로 고른 세트 (null = 물건 하나 자세히 보기) */
  const [setPick, setSetPick] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [savedColor] = useState(() => readItem(LS.color));

  const load = useCallback(
    (live: () => boolean = () => true) =>
      config.api
        .status()
        .then((s) => {
          if (!live()) return;
          setStatus(s);
          setLoadError(null);
        })
        .catch((e: unknown) => {
          if (live()) setLoadError(errorMessage(e));
        }),
    [config.api],
  );
  useEffect(() => {
    let live = true;
    void load(() => live);
    void meStore.refresh();
    return () => {
      live = false;
    };
  }, [load]);

  // 12/17 탭: 고른 탭의 묶음만 · 탭마다 기간제/영구
  const tabAt = config.tabs?.[tab];
  const term = tabAt && tabAt.term !== undefined ? tabAt.term : config.term;
  // 이름은 이 빌드의 카탈로그에서 (서버 이름은 예비)
  const rows = (status?.items ?? []).filter((r) => !tabAt?.group || r.group.startsWith(tabAt.group)).map((r) => ({
    ...r,
    name: r.kind === "body" ? bodyLabel(r.id) : (itemById(r.id)?.name ?? r.name),
  }));
  const shown = rows.find((r) => r.id === picked) ?? rows[0] ?? null;
  const resolved = resolveAvatar(avatar, me, savedColor);
  // 11/29 지금 게임 속 내 아바타가 하고 있는 몸 (마지막 look:set — 외형을 사거나 바꾸면 바로 바뀐다). 없으면 계정 몸
  const shownBody = bridge.last("look:set")?.body;
  const color = resolved.color;
  const body = isAvatarBody(shownBody) ? shownBody : resolved.body;
  const wearing = me ? currentLook(me.equipped, openedAt) : [];
  const fitting = fittingLook(wearing, shown && shown.kind === "cosmetic" ? shown.id : null);
  const points = me?.points ?? status?.points ?? null;
  const has = (r: CartRow) =>
    r.owned ||
    (term ? false : (r.kind === "body" ? me?.body === r.id || !!me?.bodies?.includes(r.id) : !!me && [...me.equipped, ...(me.stash ?? [])].some((e) => e.itemId === r.id && isPermanentUntil(e.until))));
  const leftDays = (r: CartRow) => (term && r.until && !isPermanentUntil(r.until) ? Math.max(1, Math.ceil((r.until - openedAt) / 86_400_000)) : 0);
  const groups = [...new Set(rows.map((r) => r.group))].map((g) => ({
    name: g,
    items: rows.filter((r) => r.group === g),
  }));

  async function buy(r: CartRow) {
    setPending(r.id);
    setNotice(null);
    try {
      const res = await config.api.buy(r.id, at);
      setStatus(res);
      applyStyle({ me: res.me, lookGrant: res.lookGrant });
      setNotice(
        term
          ? `${res.got}${batchim(res.got) ? "을" : "를"} ${term.days}일 ${leftDays(r) ? "늘렸어요" : "샀어요"}. ${term.note}`
          : config.bought
          ? config.bought(res.got)
          : r.kind === "body"
            ? `${res.got}${batchim(res.got) ? "을" : "를"} 소장했어요. 바로 그 모습으로 바꿨어요. 꾸미기 창 「외형」에서 언제든 돌아올 수 있어요.`
            : itemById(r.id)?.slot === "pet"
              ? `${res.got}${batchim(res.got) ? "을" : "를"} 영구로 데려왔어요. 가방에서 데리고 다닐 수 있어요.`
              : `${res.got}${batchim(res.got) ? "을" : "를"} 영구로 샀어요. 가방에서 입을 수 있어요.`,
      );
    } catch (e) {
      setNotice(errorMessage(e));
      void load();
    } finally {
      setPending(null);
    }
  }

  function detail(r: CartRow) {
    const owned = has(r);
    const short = points !== null && points < r.price;
    const isBody = r.kind === "body";
    const slot = isBody ? null : itemById(r.id)?.slot;
    return (
      <section ref={watchMoreBelow} className={cx(shop.detail, "more-fade")} aria-label="자세히 보기" aria-live="polite">
        {config.preview && !isBody ? (
          config.preview(r.id, { color, body, wearing, name: me?.name ?? "" })
        ) : (
        <OutfitPreview
          className={shop.fitPreview}
          color={color}
          body={isBody ? r.id : body}
          look={isBody ? wearing : fitting.look}
          label={isBody ? `내 아바타가 ${r.name}${batchim(r.name) ? "으로" : "로"} 바뀐 모습` : `내 아바타가 ${r.name}${batchim(r.name) ? "을" : "를"} 입어 본 모습`}
          facing={!isBody && itemById(r.id)?.slot === "pack" ? DIR.up : !isBody && itemById(r.id)?.slot === "pet" ? DIR.right : DIR.down}
        />
        )}
        <div className={shop.info}>
          <p className={shop.name}>
            <span className={shop.slotTag}>{isBody ? "외형" : slot ? SLOT_NAMES[slot] : ""}</span>
            {r.name}
          </p>
          <p className={shop.desc}>{descOf(r)}</p>
          {!isBody && !term && <LookScoreBadge itemId={r.id} className={shop.lookScore} />}
          {leftDays(r) > 0 && <p className={shop.meta}>남은 기간 {leftDays(r)}일</p>}
          {/* 11/22 수레 한정 판매는 되팔 수 없다 (lib/resell) */}
          {!isBody && <p className={shop.meta}>{resellBuyNote(r.id)}</p>}
          {!isBody && fitting.replaced && !fitting.wearing && (
            <p className={shop.fitNote}>
              입으면 지금 입은 {fitting.replaced.name}
              {batchim(fitting.replaced.name) ? "은" : "는"} 벗어 둬요.
            </p>
          )}
          <button type="button" className={cx(ui.button, shop.buy, shop.buyForever)} disabled={!me || owned || pending !== null || short} onClick={() => buy(r)}>
            {pending === r.id ? (
              "사는 중…"
            ) : owned ? (
              "영구 소유 중"
            ) : term ? (
              <span>
                {term.days}일 {leftDays(r) ? "연장" : "사기"} ({r.price.toLocaleString("ko-KR")}P)
                {short ? " 모자라요" : ""}
              </span>
            ) : (
              <span>
                영구로 사기 ({r.price.toLocaleString("ko-KR")}P)
                {short ? " 모자라요" : ""}
              </span>
            )}
          </button>
        </div>
      </section>
    );
  }

  return (
    <Dialog title={config.title} onClose={onClose} className={cx(shop.window, config.className)}>
      <div className={shop.shop}>
        <div className={shop.top}>
          <p className={shop.balance}>
            내 포인트 <strong>{points === null ? "–" : points.toLocaleString("ko-KR")}</strong>
          </p>
          <p className={shop.topHint}>{config.hello}</p>
          {config.notice && <p className={cx(shop.topHint, shop.topNotice)}>{config.notice}</p>}
        </div>
        {loadError && !status && <p className={ui.error}>{loadError}</p>}
        {config.tabs && (
          <div className={season.tabs} role="tablist" aria-label={config.listLabel}>
            {config.tabs.map((t, i) => (
              <button key={t.label} type="button" role="tab" className={cx(ui.button, season.tab)} aria-selected={i === tab} disabled={!t.ready} onClick={() => {
                setTab(i);
                setPicked(null);
              }}>
                {t.label}
                {t.ready ? "" : " (준비 중)"}
              </button>
            ))}
          </div>
        )}
        <div className={shop.panel}>
          {status && !status.open ? (
            <p className={season.empty}>{config.closed}</p>
          ) : (
            <>
              {setPick && config.setPreview ? (
                <section ref={watchMoreBelow} className={cx(shop.detail, "more-fade")} aria-label="한 벌 입어 보기" aria-live="polite">
                  {config.setPreview.render(setPick, { color, body, wearing: wearing.filter((id) => !isTitleId(id)), name: me?.name ?? "" })}
                </section>
              ) : shown ? (
                detail(shown)
              ) : (
                <section className={shop.detail} aria-hidden="true" />
              )}
              <div ref={watchMoreBelow} className={cx(shop.listCol, season.groups, "more-fade")} aria-label={config.listLabel}>
                {config.setPreview?.all && status && (
                  <section className={season.group} aria-label={config.setPreview.all.label}>
                    <header className={season.groupHead}>
                      <h3 className={season.setName}>{config.setPreview.all.label}</h3>
                      <button type="button" className={cx(ui.button, season.setTry)} aria-pressed={setPick === config.setPreview.all.id} onClick={() => setSetPick(config.setPreview!.all!.id)}>
                        입어 보기
                      </button>
                    </header>
                    <p className={season.bonus}>{config.setPreview.all.text}</p>
                  </section>
                )}
                {groups.map((g) => {
                  const set = config.setOf[g.name];
                  const bonus = set && seasonSetDef(set) ? (config.setText ?? setBonusText)(set) : "";
                  return (
                    <section key={g.name} className={season.group} aria-label={g.name}>
                      <header className={season.groupHead}>
                        <h3 className={season.setName}>{g.name}</h3>
                        {set && config.setPreview && (
                          <button type="button" className={cx(ui.button, season.setTry)} aria-pressed={setPick === set} onClick={() => setSetPick(set)}>
                            한 벌 입어 보기
                          </button>
                        )}
                      </header>
                      {bonus && <p className={season.bonus}>{bonus}</p>}
                      <ul className={season.setGrid}>
                        {g.items.map((r) => (
                          <li key={r.id}>
                            <button
                              type="button"
                              className={shop.tile}
                              data-tier={r.kind === "body" ? "legend" : itemById(r.id)?.grade}
                              aria-pressed={!setPick && shown?.id === r.id}
                              title={`${r.name} — ${descOf(r)}`}
                              aria-label={`${r.name}, ${r.price}포인트, 눌러서 입어 보기`}
                              onClick={() => {
                                setPicked(r.id);
                                setSetPick(null);
                              }}
                            >
                              <span className={shop.thumb}>{r.kind === "body" ? <AvatarSprite color={color} body={r.id} scale={2} /> : <ItemIcon itemId={r.id} size={48} />}</span>
                              <span className={shop.tileName}>{r.name}</span>
                              {r.kind === "cosmetic" && !term && <LookScoreBadge itemId={r.id} />}
                              <span className={shop.tilePrice}>
                                {r.price.toLocaleString("ko-KR")}P{has(r) || r.owned ? <span className={shop.badge}>영구</span> : leftDays(r) ? <span className={shop.badge}>{leftDays(r)}일</span> : null}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
                {!status && !loadError && <p className={season.empty}>{config.loading}</p>}
              </div>
            </>
          )}
        </div>
        <p className={shop.notice} role="status">
          {notice}
        </p>
      </div>
    </Dialog>
  );
}
