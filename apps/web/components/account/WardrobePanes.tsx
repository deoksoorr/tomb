"use client";

import { useState } from "react";
import { BODY_TIER_INFO, bodyLabel, DIR, isChampItem, isDeepRaceItem, isDyeableCosmetic, isDyeSlotCosmetic, isRaceAura, itemById, type CosmeticSlot } from "@tomb/protocol";
import { MATE_FISH, MATE_SPECIES, mateOfItem } from "@/lib/deep/mates";
import { dyeApi } from "@/lib/dye/client";
import type { Me } from "@/lib/types";
import AvatarSprite from "../entry/AvatarSprite";
import { itemColorOf } from "../dye/itemDyeInfo";
import ItemWardrobe, { MiniColorSlots } from "../dye/ItemWardrobe";
import { fittingLook } from "../shop/fitting";
import { OutfitCanvas, useOutfitView, ViewControls } from "../shop/OutfitPreview";
import { cx } from "../ui/cx";
import ItemIcon from "../ui/ItemIcon";
import LookScoreBadge from "../ui/LookScoreBadge";
import { DollSlot, PaperDoll } from "../ui/PaperDoll";
import StyledName from "../ui/StyledName";
import NameThemeCanvas from "../ui/NameThemeCanvas";
import { nameColorSpec, nameStyleRef } from "@/lib/nameStyle";
import ui from "../ui/ui.module.css";
import { applyStyle, takeOff, wearCosmetic, wearStashed } from "./actions";
import ChampAuraToggle from "./ChampAuraToggle";
import { BODY_GROUP_NAMES, bodyEntries, type BodyEntry, type BodyGroup } from "./bodies";
import { remainingLabel } from "./items";
import {
  displaced,
  entryStatus,
  matchesSlot,
  SLOT_NAMES,
  SLOT_ORDER,
  SLOT_SILHOUETTE,
  slotCounts,
  timeLeftRatio,
  wearAction,
  wornBySlot,
  type SlotFilter,
  type WardrobeEntry,
} from "./wardrobe";
import styles from "./WardrobePanes.module.css";

// 가방 캐릭터 꾸미기 두 화면:
//  - [지금 모습] LookPane: 아바타 크게 + 부위 칸 9개(입은 것·남은 기간) + 내 이름표 + 방향·자세 + 착용 수·꾸미기 점수.
//    부위 칸을 누르면 [꾸미기]의 그 부위 목록으로 넘어간다
//  - [꾸미기] PickPane: 부위 칩(가진 개수) → 카드 목록(입기·벗기·남은 기간/영구). 카드를 고르면 옆(폰은 위)의
//    작은 입어 보기(지금 모습 + 고른 것, 이름 꾸미기면 이름표까지)에 보이고 거기서도 입는다
//  - 11/30 [외형] BodyPane: 가진 몸(소장 외형·기본 6종·운영자 외형) 카드 → 입어 보기(지금 꾸미기 그대로) + [이 모습으로].
//    상점·수레까지 가지 않고 바꾼다 (서버 /api/dye/body owned — 소장한 외형만, 기본 6종은 상점과 같은 값)
// 12/5 가방 [레이스 보상] 칸을 없앴다: 레이스 1위 전용 모자는 [꾸미기] 머리 목록 맨 위에 「레이스」 표시로, 레이스 오라는 레이스 오라 칩에서,
// 31번 운영자 오라 켜기·끄기는 오라 목록 맨 위 한 줄(운영자에게만)

/**
 * 칸 배치 (낮은 칸 compact): 아바타는 가운데 여섯 줄, 칸 11개 (머리·목 / 옷·등 / 손·오라 / 발·레이스 오라 / 펫 / 이름 글자·이름표).
 * 12/5 레이스 오라는 오라 바로 아래 (둘이 겹쳐 보이는 두 칸). 폰은 아바타를 위에 가득, 아래 2열×6줄 (WardrobePanes.module.css)
 */
const DOLL_AREAS = `"head fig neck" "back fig pack" "hand fig aura" "feet fig raceAura" "pet fig bubble" "nameColor fig ."`;
/** 12/17 운영자: [지금 모습]에 따로 있는 이름표 칸은 빼고 이름 글자 칸 하나로 (namePlate 아이템 칸 자체는 그대로) */
const LOOK_SLOTS = SLOT_ORDER.filter((s) => s !== "namePlate");

/** 이름 미리보기: 이름 글자 테마(nt_*)면 게임 머리 위와 같은 굽기(NameThemeCanvas, 1배), 아니면 StyledName */
function NamePreview({ name, look, noPlate }: { name: string; look: readonly string[]; noPlate?: boolean }) {
  const c = nameColorSpec(nameStyleRef(look).color);
  if (c?.kind === "theme") return <NameThemeCanvas theme={c.theme} name={name} />;
  return <StyledName name={name} look={look as string[]} noPlate={noPlate} />;
}

type Act = (task: () => Promise<void>, done: string) => Promise<void>;
type Avatar = { color: string; body: string };

/** 레이스 1위 전용 모자 (주간 레이스 · 12/5 심해 레이스) — 목록 맨 위 + 「레이스」 표시 */
const raceHat = (id: string) => isChampItem(id) || (isDeepRaceItem(id) && !isRaceAura(id));

/** 지금 입은 것 (부위 순 — 12/5 동료 물고기는 칸이 없어 맨 뒤) */
function wornLook(entries: readonly WardrobeEntry[]): string[] {
  const worn = wornBySlot(entries);
  return [...SLOT_ORDER, "mate" as const].flatMap((s) => (worn[s] ? [worn[s]!.item.id] : []));
}

/** 입기·벗기 (기존 규칙 그대로: 새것은 쓰는 순간 24시간 시작, 벗어 둔 것은 남은 시간 그대로, 같은 부위는 바꿔 끼운다) */
function runWear(entries: readonly WardrobeEntry[], e: WardrobeEntry, act: Act): Promise<void> {
  const a = wearAction(e);
  const name = e.item.name;
  // 12/5 동료 물고기: 끼우기·빼기 (영구라 남은 시간 말이 없다)
  if (e.slot === "mate") {
    if (a.kind === "unequip") return act(() => takeOff("mate"), `${name}을(를) 뺐어요.`);
    const old = displaced(entries, e);
    return act(() => wearStashed(e.item.id), `${name}을(를) 끼웠어요.${old ? ` ${old.name}은(는) 쉬어요.` : ""}`);
  }
  if (a.kind === "unequip") return act(() => takeOff(e.slot), `${name}을(를) 벗어 두었어요. 남은 시간은 계속 흘러요.`);
  const old = displaced(entries, e);
  const swap = old ? ` ${old.name}은(는) 벗어 두었어요.` : "";
  if (a.kind === "spend")
    return act(() => wearCosmetic(e.item.id), `${name}을(를) 입었어요. ${e.extend ? "남은 기간에 24시간이 더해졌어요." : "지금부터 24시간 유지돼요."}${swap}`);
  return act(() => wearStashed(e.item.id), `${name}을(를) 다시 입었어요.${swap}`);
}

/** 칸 말풍선에 붙는 염색 한 줄 */
function dyeTip(itemId: string, itemDyes: Me["itemDyes"]): string {
  if (!isDyeSlotCosmetic(itemId)) return "";
  if (!isDyeableCosmetic(itemId)) return "\n염색: 염색 불가";
  const c = itemColorOf(itemDyes, itemId);
  return `\n염색: ${c ? c.slice(0, 7) : "원래 색"}`;
}

// ── [지금 모습] ──

export function LookPane({
  entries,
  now,
  avatar,
  score,
  name,
  onPickSlot,
  itemDyes,
}: {
  /** 11/22 아이템마다 색 보관함 (칸 아이콘을 칠한 색으로) */
  itemDyes?: Me["itemDyes"];
  entries: WardrobeEntry[];
  now: number;
  avatar: Avatar;
  /** 내 꾸미기 점수 (lib/lookScore) */
  score: number;
  /** 내 이름 (이름표 미리보기) */
  name: string;
  /** 부위 칸을 눌렀다 → [꾸미기]의 그 부위 목록으로 */
  onPickSlot: (slot: CosmeticSlot) => void;
}) {
  const view = useOutfitView(false);
  // 11/22 운영자: 등 칸에 마우스를 올리거나 누르면 바로 뒷모습 (눌러서 [꾸미기] 등 목록으로 가도 그쪽 입어 보기가 뒷모습)
  const [peekBack, setPeekBack] = useState(false);
  const worn = wornBySlot(entries);
  const look = wornLook(entries);
  const wornCount = LOOK_SLOTS.filter((s) => worn[s]).length;
  return (
    <div className={styles.look}>
      <PaperDoll
        className={styles.doll}
        areas={DOLL_AREAS}
        label="착용 부위"
        compact="large"
        quietEmpty
        // 야광은 마을의 내 캐릭터처럼 해질녘·밤에만 (늘 켜 두면 낮에 가방과 마을 색이 달라 보인다)
        figure={<OutfitCanvas color={avatar.color} body={avatar.body} look={look} label="지금 내 모습" dir={peekBack ? DIR.up : view.dir} walking={view.walking} onRotate={view.rotate} liveGlow />}
        caption={
          <span className={styles.namePv}>
            <NamePreview name={name || "내 이름"} look={look} noPlate />
          </span>
        }
      >
        {LOOK_SLOTS.map((slot) => {
          const e = worn[slot];
          const label = SLOT_NAMES[slot];
          return (
            <DollSlot
              key={slot}
              area={slot}
              label={label}
              name={e?.item.name ?? null}
              icon={e ? <ItemIcon itemId={e.item.id} size={48} dye={itemColorOf(itemDyes, e.item.id)} /> : null}
              silhouette={<ItemIcon itemId={SLOT_SILHOUETTE[slot]} size={48} />}
              meter={e?.until ? { ratio: timeLeftRatio(e.until, now), text: remainingLabel(e.until, now) } : null}
              tip={e ? { title: e.item.name, body: `${e.item.desc}${dyeTip(e.item.id, itemDyes)}` } : { title: `${label} · 비어 있어요`, body: "눌러서 이 부위에 입을 것을 골라요." }}
              ariaLabel={`${label} 칸, ${e ? `${e.item.name} 착용 중, ${remainingLabel(e.until!, now)}` : "비어 있음"}. 누르면 [꾸미기]에서 ${label} 목록`}
              onClick={() => onPickSlot(slot)}
              onPeek={slot === "pack" ? setPeekBack : undefined}
            />
          );
        })}
      </PaperDoll>
      <ViewControls dir={view.dir} walking={view.walking} onDir={view.setDir} onWalking={view.setWalking} className={styles.viewControls} />
      <p className={styles.summary}>
        착용 <b>{wornCount}</b>/{LOOK_SLOTS.length} · 내 꾸미기 점수 <b>{score}점</b>
        <span className={styles.summaryRank}> · 랭킹 [꾸미기]에 올라가요</span>
      </p>
      <p className={styles.hint}>칸을 누르면 [꾸미기]에서 그 부위 목록이 열려요. 벗어 둔 꾸미기도 남은 시간은 계속 흘러요.</p>
    </div>
  );
}

// ── [꾸미기] ──

const entryKey = (e: WardrobeEntry) => `${e.item.id}-${e.state}`;

export function PickPane({
  entries,
  now,
  pending,
  act,
  avatar,
  name,
  filter,
  onFilter,
  me,
  onNotice,
}: {
  /** 11/22 아이템 페이지(색 보관함)와 목록의 작은 색 칸 (없으면 그리지 않는다) */
  me?: Me;
  onNotice?: (m: string | null) => void;
  entries: WardrobeEntry[];
  now: number;
  pending: boolean;
  act: Act;
  avatar: Avatar;
  name: string;
  filter: SlotFilter;
  onFilter: (f: SlotFilter) => void;
}) {
  /** 입어 보기에 올린 카드 */
  const [picked, setPicked] = useState<string | null>(null);
  /** 11/22 연 아이템 페이지 (아이템 id — 입기·벗기로 상태가 바뀌어도 그대로 따라간다) */
  const [page, setPage] = useState<string | null>(null);
  // 12/5 레이스 1위 전용 모자도 같은 목록에 (머리 목록 맨 위 — 아래 정렬)
  const listed = entries;
  // 12/6 마지막 확인: 동료 물고기는 [펫](·전체) 칩 안에 보이는데 칩 숫자에는 안 세서 「펫 0」으로 흐리게 떴다 → 같이 센다
  const mateCount = listed.filter((e) => e.slot === "mate").length;
  const counts0 = slotCounts(listed);
  const counts = { ...counts0, all: counts0.all + mateCount, pet: counts0.pet + mateCount };
  /** 31번 운영자 오라 켜기·끄기 줄 (오라 목록 맨 위 — 오라 꾸미기가 없어도 운영자면 칸을 연다) */
  const staffRow = me?.staff === true && (filter === "all" || filter === "aura");
  // 12/5 동료 물고기는 칩이 없다: [펫](·전체) 칩 화면 아래 「동료 물고기」 줄에만 (MateRows)
  const shown = listed.filter((e) => e.slot !== "mate" && matchesSlot(e.slot, filter));
  const mates = filter === "pet" || filter === "all" ? listed.filter((e) => e.slot === "mate") : [];
  const sel = [...shown, ...mates].find((e) => entryKey(e) === picked) ?? null;
  const wornMate = worn0(entries, "mate");
  // 11/22 운영자: 등 칸 꾸미기(날개·배낭·망토)는 뒷모습으로 미리 본다 (고른 게 없어도 등 목록이면 뒷모습)
  const fit = fittingLook(wornLook(entries), sel && sel.state !== "worn" ? sel.item.id : null);
  const worn = wornBySlot(entries);
  const selOld = sel ? displaced(entries, sel) : null;
  const pageEntry = page ? (listed.find((e) => e.item.id === page) ?? null) : null;

  return (
    <div className={styles.pick}>
      <div className={styles.chips} role="group" aria-label="착용 부위로 거르기">
        {(["all", ...SLOT_ORDER] as SlotFilter[]).map((f) => (
          <button key={f} type="button" className={styles.chip} aria-pressed={filter === f} data-empty={counts[f] === 0 || undefined} onClick={() => onFilter(f)}>
            {f === "all" ? "전체" : SLOT_NAMES[f]} <span className={styles.chipCount}>{counts[f]}</span>
          </button>
        ))}
      </div>

      <div className={styles.pickBody}>
        <section className={styles.fitting} aria-label="입어 보기" aria-live="polite">
          <span className={styles.namePv}>
            <NamePreview name={name || "내 이름"} look={fit.look} />
          </span>
          <OutfitCanvas className={styles.fitStage} color={avatar.color} body={avatar.body} look={fit.look} label={sel ? `${sel.item.name}을(를) 입어 본 내 모습` : "지금 내 모습"} dir={(sel ? sel.item.slot : filter) === "pack" ? DIR.up : DIR.down} walking={false} />
          <div className={styles.fitInfo}>
            <p className={styles.fitName}>{sel ? sel.item.name : "지금 내 모습"}</p>
            <p className={styles.fitNote}>
              {sel ? entryStatus(sel, now) : "카드를 누르면 여기서 입어 볼 수 있어요."}
              {selOld && ` · 입으면 ${selOld.name}은(는) 벗어 둬요`}
            </p>
            {/* 12/5 끼운 동료 물고기 (펫과 따로 — 시안 fish_mate_ui) */}
            {(sel?.slot === "mate" ? sel : wornMate) && <p className={styles.mateNote}>동료 물고기 · {mateBaseName((sel?.slot === "mate" ? sel : wornMate)!.item.id)}</p>}
            {sel && (
              <button
                type="button"
                className={cx(ui.button, wearAction(sel).kind !== "unequip" && ui.primary, styles.fitBtn)}
                disabled={pending}
                onClick={() => void runWear(entries, sel, act).then(() => setPicked(null))}
              >
                {wearAction(sel).label}
              </button>
            )}
            {/* 11/22 색 보관함은 아이템 페이지에서 (자세히 보기에는 입기만). 되팔기는 상점에서만 */}
            {sel && me && onNotice && (
              <button type="button" className={cx(ui.button, styles.fitBtn)} onClick={() => setPage(sel.item.id)}>
                {isDyeableCosmetic(sel.item.id) ? "색 보관함" : "자세히 보기"}
              </button>
            )}
          </div>
        </section>

        <div className={styles.listCol}>
          {shown.length === 0 && !staffRow && mates.length > 0 ? null : shown.length === 0 && !staffRow ? (
            <p className={styles.empty}>
              {filter === "all" ? "가진 꾸미기가 없어요." : `${SLOT_NAMES[filter]}에 입을 꾸미기가 없어요.`} 상점 캐릭터 꾸미기에서 살 수 있어요.
            </p>
          ) : (
            SLOT_ORDER.filter((slot) => shown.some((e) => e.slot === slot) || (slot === "aura" && staffRow)).map((slot) => (
              <div key={slot} className={styles.group}>
                <h3 className={styles.heading}>
                  {SLOT_NAMES[slot]}
                  {!worn[slot] && <span className={styles.meta}> · 비어 있어요</span>}
                </h3>
                {slot === "aura" && staffRow && <ChampAuraToggle />}
                <ul className={styles.cards}>
                  {shown
                    .filter((e) => e.slot === slot)
                    // 레이스 1위 전용 모자는 맨 위 (안정 정렬 — 나머지 순서는 그대로)
                    .sort((a, b) => Number(raceHat(b.item.id)) - Number(raceHat(a.item.id)))
                    .map((e) => {
                      const a = wearAction(e);
                      const k = entryKey(e);
                      return (
                        <li key={k} className={styles.card} data-state={e.state} data-picked={picked === k || undefined}>
                          <button type="button" className={styles.cardPick} aria-pressed={picked === k} title={e.item.desc} onClick={() => setPicked(picked === k ? null : k)}>
                            <ItemIcon itemId={e.item.id} size={32} dye={itemColorOf(me?.itemDyes, e.item.id)} />
                            <span className={styles.cardMain}>
                              <span className={styles.cardName}>{e.item.name}</span>
                              <LookScoreBadge itemId={e.item.id} short />
                              <span className={styles.status} data-state={e.state}>
                                {raceHat(e.item.id) && <span className={styles.raceTag}>레이스</span>}
                                {entryStatus(e, now)}
                              </span>
                            </span>
                          </button>
                          {/* 11/22 작은 색 칸: 보기 전용 (갈아입기는 아이템 페이지의 색 보관함에서만) */}
                          {onNotice && <MiniColorSlots className={styles.cardMinis} itemId={e.item.id} itemDyes={me?.itemDyes} />}
                          <button
                            type="button"
                            className={cx(ui.button, a.kind !== "unequip" && ui.primary, styles.wearBtn)}
                            disabled={pending}
                            aria-label={`${e.item.name} ${a.label}`}
                            onClick={() => void runWear(entries, e, act)}
                          >
                            {a.label}
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))
          )}
          {mates.length > 0 && <MateRows entries={mates} picked={picked} pending={pending} onPick={(k) => setPicked(picked === k ? null : k)} onWear={(e) => void runWear(entries, e, act)} />}
        </div>
      </div>
      {pageEntry && me && onNotice && (
        <ItemWardrobe
          me={me}
          entry={pageEntry}
          look={wornLook(entries)}
          avatar={avatar}
          name={name}
          now={now}
          pending={pending}
          onWear={() => runWear(entries, pageEntry, act)}
          onClose={() => setPage(null)}
          onNotice={onNotice}
        />
      )}
    </div>
  );
}

// ── 12/5 동료 물고기 줄 ([펫] 칩 안 아래 — 시안 fish_mate_ui 그대로: 한 번에 한 마리, 끼운 것 「끼운 중」+[빼기], 나머지 「쉬는 중」+[끼우기]) ──

const worn0 = (entries: readonly WardrobeEntry[], slot: CosmeticSlot) => entries.find((e) => e.slot === slot && e.state === "worn") ?? null;
/** 색 이름을 뺀 종 이름 */
const mateBaseName = (id: string) => {
  const m = mateOfItem(id);
  return m ? MATE_FISH[m.species].name : (itemById(id)?.name ?? id);
};

function MateRows({ entries, picked, pending, onPick, onWear }: { entries: WardrobeEntry[]; picked: string | null; pending: boolean; onPick: (key: string) => void; onWear: (e: WardrobeEntry) => void }) {
  // 종마다 한 줄 (색이 여럿이면 끼운 색 — 없으면 기본색 — 을 보여 주고, 옆 작은 칸으로 다른 색을 바로 끼운다)
  const rows = MATE_SPECIES.flatMap((sp) => {
    const mine = entries.filter((e) => mateOfItem(e.item.id)?.species === sp).sort((a, b) => mateOfItem(a.item.id)!.color - mateOfItem(b.item.id)!.color);
    if (!mine.length) return [];
    return [{ sp, main: mine.find((e) => e.state === "worn") ?? mine[0], all: mine }];
  });
  return (
    <div className={styles.group}>
      <h3 className={styles.heading}>
        동료 물고기<span className={styles.meta}> · 한 번에 한 마리 · 펫과 함께 낄 수 있어요</span>
      </h3>
      <ul className={styles.cards}>
        {rows.map(({ sp, main, all }) => {
          const on = main.state === "worn";
          const k = entryKey(main);
          return (
            <li key={sp} className={styles.card} data-state={on ? "worn" : "stash"} data-picked={picked === k || undefined}>
              <button type="button" className={styles.cardPick} aria-pressed={picked === k} title={main.item.desc} onClick={() => onPick(k)}>
                <ItemIcon itemId={main.item.id} size={32} />
                <span className={styles.cardMain}>
                  <span className={styles.cardName}>{MATE_FISH[sp].name}</span>
                  <span className={styles.status} data-state={on ? "worn" : "stash"}>
                    {on ? "끼운 중" : "쉬는 중"}
                  </span>
                  <span className={styles.mateEff}>{MATE_FISH[sp].eff}</span>
                </span>
              </button>
              {all.length > 1 && (
                <span className={styles.mateColors} role="group" aria-label={`${MATE_FISH[sp].name} 색`}>
                  {all.map((e) => {
                    const c = mateOfItem(e.item.id)!.color;
                    const cur = e.state === "worn";
                    return (
                      <button key={e.item.id} type="button" className={styles.mateColor} aria-pressed={cur} disabled={pending || cur} title={MATE_FISH[sp].colors[c]} aria-label={`${MATE_FISH[sp].colors[c]} 끼우기`} onClick={() => onWear(e)}>
                        <ItemIcon itemId={e.item.id} size={32} />
                      </button>
                    );
                  })}
                </span>
              )}
              <button type="button" className={cx(ui.button, !on && ui.primary, styles.wearBtn)} disabled={pending} aria-label={`${MATE_FISH[sp].name} ${on ? "빼기" : "끼우기"}`} onClick={() => onWear(main)}>
                {on ? "빼기" : "끼우기"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── 11/30 [외형] ──

const BODY_GROUP_ORDER: readonly BodyGroup[] = ["owned", "starter", "staff"];

/** 카드 상태 한 줄 */
function bodyStatus(e: BodyEntry): string {
  if (e.current) return "지금 이 모습";
  if (e.group === "staff") return "운영자 전용 · 무료";
  return e.price > 0 ? `${e.price.toLocaleString("ko-KR")}P로 바꿔요` : "소장 중 · 무료";
}

export function BodyPane({ me, entries, pending, act, avatar, name }: { me: Me; entries: WardrobeEntry[]; pending: boolean; act: Act; avatar: Avatar; name: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const bodies = bodyEntries(me);
  const sel = bodies.find((b) => b.id === picked) ?? null;
  /** 미리 보기에 올린 몸 (고른 게 없으면 지금 몸) */
  const shown = sel ?? bodies.find((b) => b.current) ?? null;
  const look = wornLook(entries);
  const short = (e: BodyEntry) => e.price > me.points;
  const label = (e: BodyEntry) => (e.current ? "지금 모습" : short(e) ? "모자라요" : e.price > 0 ? `${e.price.toLocaleString("ko-KR")}P` : "바꾸기");
  const change = (e: BodyEntry) =>
    act(async () => {
      applyStyle(await dyeApi.reshape(e.id, true));
      setPicked(null);
    }, `${bodyLabel(e.id)}(으)로 바꿨어요.${e.price > 0 ? ` ${e.price.toLocaleString("ko-KR")}P를 썼어요.` : ""} 염색한 색은 그대로 따라가요.`);

  return (
    <div className={styles.pick}>
      <div className={styles.pickBody}>
        <section className={styles.fitting} aria-label="외형 미리 보기" aria-live="polite">
          <span className={styles.namePv}>
            <NamePreview name={name || "내 이름"} look={look} />
          </span>
          <OutfitCanvas className={styles.fitStage} color={avatar.color} body={sel?.id ?? avatar.body} look={look} label={sel ? `${sel.label}(으)로 바꾼 내 모습` : "지금 내 모습"} dir={DIR.down} walking={false} />
          <div className={styles.fitInfo}>
            <p className={styles.fitName}>
              {shown?.label ?? bodyLabel(avatar.body)}
              {shown?.tier && <span className={styles.meta}> · {BODY_TIER_INFO[shown.tier].label}</span>}
            </p>
            <p className={styles.fitNote}>{sel ? `${bodyStatus(sel)} · 꾸미기·염색은 그대로예요` : "카드를 누르면 지금 꾸미기를 입은 채로 미리 볼 수 있어요."}</p>
            {sel && (
              <button type="button" className={cx(ui.button, !sel.current && ui.primary, styles.fitBtn)} disabled={pending || sel.current || short(sel)} onClick={() => void change(sel)}>
                {sel.current ? "지금 이 모습이에요" : short(sel) ? `${sel.price.toLocaleString("ko-KR")}P · 모자라요` : sel.price > 0 ? `${sel.price.toLocaleString("ko-KR")}P · 이 모습으로` : "무료 · 이 모습으로"}
              </button>
            )}
          </div>
        </section>

        <div className={styles.listCol}>
          {BODY_GROUP_ORDER.filter((g) => bodies.some((b) => b.group === g)).map((g) => (
            <div key={g} className={styles.group}>
              <h3 className={styles.heading}>{BODY_GROUP_NAMES[g]}</h3>
              <ul className={styles.cards}>
                {bodies
                  .filter((b) => b.group === g)
                  .map((b) => (
                    <li key={b.id} className={styles.card} data-state={b.current ? "worn" : undefined} data-picked={picked === b.id || undefined}>
                      <button type="button" className={styles.cardPick} aria-pressed={picked === b.id} onClick={() => setPicked(picked === b.id ? null : b.id)}>
                        <span className={styles.bodyThumb}>
                          <AvatarSprite color={avatar.color} body={b.id} scale={2} />
                        </span>
                        <span className={styles.cardMain}>
                          <span className={styles.cardName}>{b.label}</span>
                          <LookScoreBadge body={b.id} short />
                          <span className={styles.status} data-state={b.current ? "worn" : undefined}>
                            {bodyStatus(b)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className={cx(ui.button, !b.current && ui.primary, styles.wearBtn)}
                        disabled={pending || b.current || short(b)}
                        aria-label={`${b.label} ${b.current ? "지금 모습" : "으로 바꾸기"}`}
                        onClick={() => void change(b)}
                      >
                        {label(b)}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          <p className={styles.meta}>새 외형은 상점 「염색·외형」이나 수집 의뢰 도장 교환소에서 얻어요.</p>
        </div>
      </div>
    </div>
  );
}
