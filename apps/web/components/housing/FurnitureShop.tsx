"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { animFrames } from "@/game/housing/art";
import { errorMessage } from "@/lib/api";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { AWAY_MSG, SKIN_AWAY_MSG, CATEGORY_LABELS, FURNITURE, houseUseNote, MAX_OWN_PER_ITEM, sellPrice, type FurnitureCategory, type FurnitureDef } from "@/lib/housing/catalog";
import { shopGroups } from "@/lib/housing/aptSkins";
import { housingApi } from "@/lib/housing/client";
import { rotateMode } from "@/lib/housing/layout";
import type { MyHouseResponse } from "@/lib/housing/types";
import { furnitureDiscount } from "@/lib/champPerks";
import { chairShopDiscount } from "@/lib/chairPerks";
import { discountedPrice, equippedPerk } from "@/lib/titles";
import { useFoodBuyDown } from "../cook/useFoodBuyDown";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import { useMoreBelowRef } from "../ui/moreBelow";
import ui from "../ui/ui.module.css";
import shop from "../shop/ShopDialog.module.css";
import styles from "./housing.module.css";
import { fmt, FurnitureStage, FurnitureThumb } from "./parts";
import { useReducedMotion } from "@/lib/motion";

/** 12/12 운영자 「바닥이랑 벽지 탭을 분리」: 갈래 "skin"(바닥·벽지)은 가구점에서 [바닥]·[벽지] 두 탭으로 보여 준다 */
type ShopTab = Exclude<FurnitureCategory, "skin"> | "floor" | "wall";
const TAB_LABELS: Record<ShopTab, string> = { ...CATEGORY_LABELS, floor: "바닥", wall: "벽지" };
/** 갈래 탭 순서: 가구·사무실·자연·분위기·생활·바닷가 세트·바닥·벽지·외관(담장 등) */
const CATS: ShopTab[] = ["furniture", "dev", "nature", "mood", "living", "sea", "floor", "wall", "exterior"];
/** 11/16 포구 오두막: 외관 탭은 없다 (오두막 겉모습은 포구 부동산에서 고른다). 바닷가 세트부터 보여 준다 */
const SEA_CATS: ShopTab[] = ["sea", "furniture", "dev", "nature", "mood", "living", "floor", "wall"];
/** 11/26 캠핑장 집: 외관 탭 없이 (기본 가구는 가구점에 없다 — 갈래 "fixture"는 목록에 넣지 않는다) */
const CAMP_CATS: ShopTab[] = ["furniture", "dev", "nature", "mood", "living", "sea", "floor", "wall"];
/** 가구점에서 파는 물건인지 (12/5 진주 수족관 · 11/17 유령선 한정 · 11/19 멍냥 분양소 · 11/20 분양사 보리 · 총무팀 문대리 · 11/27 캠핑장 전용은 그 창에서만) */
const inShop = (f: FurnitureDef) => !f.ghost && !f.petShop && !f.boriOnly && !f.officeShop && !f.campOnly && !f.pearl;
const inTab = (f: FurnitureDef, t: ShopTab) => (t === "floor" || t === "wall" ? f.category === "skin" && f.skin === t : f.category === t);
const COUNTS = Object.fromEntries(CATS.map((c) => [c, FURNITURE.filter((f) => inShop(f) && inTab(f, c)).length])) as Record<ShopTab, number>;

type Props = {
  my: MyHouseResponse;
  /** 지금 놓여 있는 개수 (편집 중이면 저장 전 배치 기준) */
  placed: Record<string, number>;
  onMy: (r: MyHouseResponse) => void;
  onClose: () => void;
  /** 주면 "내 집에 놓아 보기" 단추가 생긴다: 사지 않고 내 집 바닥에 반투명으로 얹어 본다 (꾸미기 중일 때) */
  onTry?: (itemId: string) => void;
};

/**
 * 11/24 데스크톱 큰 미리보기 칸 높이: 자세히 보기 칸 높이(= 창 높이)로만 고른다 — 고른 물건마다 바뀌지 않는다.
 * 예전엔 설명·버튼 높이를 빼고 남은 만큼으로 정해서 물건을 바꿀 때마다 그림 칸이 커졌다 작아졌다 했다
 */
const STAGE_TIERS: readonly { minH: number; h: number }[] = [
  { minH: 500, h: 196 },
  { minH: 430, h: 150 },
  { minH: 0, h: 110 },
];

/** 칸에 놓는 물건인지 (바닥·벽지·외관은 돌리거나 놓아 볼 수 없다) */
const placeable = (f: FurnitureDef) => !f.skin && !f.ext;

/** 물건이 하는 일 (자세히 보기의 "할 수 있는 일" 줄). touch = 화면 버튼을 쓰는 기기 */
function abilities(f: FurnitureDef, touch: boolean): string[] {
  const out: string[] = [];
  if (f.ext) out.push("집 외관에 입혀요 (외관 꾸미기)");
  else if (f.skin) out.push(f.skin === "floor" ? "방 바닥 전체를 바꿔요" : "방 벽 전체를 바꿔요");
  // 칸에 놓는 물건의 크기는 점수 줄의 "3×2칸" 표시로 보여 준다
  if (f.use) out.push(touch ? `[상호작용] 버튼으로 ${f.use}` : `E 키로 ${f.use}`);
  if (f.id === "stone_path") out.push("밟으면 또각또각 발소리가 나요");
  if (f.floor) out.push("밟고 지나갈 수 있고 위에 물건을 올려요");
  if (f.light) out.push("밤에 빛나요");
  return out;
}

/**
 * 가구 상점: 갈래 탭 → 썸네일 격자 → 누르면 자세히 보기(설명·꾸밈 점수·할 수 있는 일·사기/되팔기).
 * 상점과 같은 규칙: 마우스를 올려도 선택은 바뀌지 않고, 눌러야 바뀐다. 창은 표준 크기, 목록만 스크롤한다.
 * 산 물건은 하우징 가방에 들어가고, 놓지 않은 것은 절반 값에 되팔 수 있다.
 */
export default function FurnitureShop({ my, placed, onMy, onClose, onTry }: Props) {
  const zone = my.house?.zone ?? "village";
  // 11/26 캠핑장 집도 외관 탭이 없다 (겉모습은 캠핑장 분양 창의 넓히기·앞마당)
  const cats = zone === "sea" ? SEA_CATS : zone === "camp" ? CAMP_CATS : CATS;
  const [cat, setCat] = useState<ShopTab>(cats[0]);
  const [picked, setPicked] = useState<Partial<Record<ShopTab, string>>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // 11/22 목록 격자·자세히 보기 칸이 창의 바깥 스크롤 → 아래에 더 있으면 맨 아래를 흐리게 (more-fade)
  const listMore = useMoreBelowRef(listRef);
  const id = useId();

  // 큰 미리보기: 돌린 방향(고른 물건이 바뀌면 처음 방향)·낮밤·잔물결 장면
  const [turn, setTurn] = useState<{ id: string; r: number }>({ id: "", r: 0 });
  const [night, setNight] = useState(false);
  const [frame, setFrame] = useState(0);
  const phone = useMediaQuery("(max-width: 560px)");
  const coarse = useMediaQuery("(pointer: coarse)");
  const reduced = useReducedMotion();
  // 11/16 집 갈래 칭호의 가구 할인 (서버가 같은 규칙으로 깎는다 — lib/titles discountedPrice).
  // 11/17 포인트왕(지난주 1위) 20%와 겹치면 큰 것 하나만 (lib/champPerks)
  const { me } = useMe();
  // 12/3 전설 요리 「상점 구매가 −10%」도 — 큰 할인 하나만 (서버와 같은 계산)
  const foodOff = useFoodBuyDown();
  const houseDiscount = Math.max(foodOff, furnitureDiscount(equippedPerk(me).houseDiscount, me?.champ, chairShopDiscount(me?.chair, "furniture")));
  const cost = (f: FurnitureDef) => discountedPrice(f.price, houseDiscount);

  const items = FURNITURE.filter((f) => inShop(f) && inTab(f, cat));
  // 12/12 바닥·벽지 탭: 「새로 나온 바닥(벽지)」 묶음(line "apt")을 먼저, 그 뒤 「기존 바닥(벽지)」 묶음
  const groups = shopGroups(items);
  if (groups.length > 1) items.splice(0, items.length, ...groups.flatMap((g) => g.items));
  const shown = items.find((f) => f.id === picked[cat]) ?? items[0];
  const frames = shown ? animFrames(shown.id) : 1;

  // 움직이는 그림(연못 잔물결)만 천천히 장면을 넘긴다. 동작 줄이기면 멈춘 그림
  // 데스크톱: 미리보기 그림 칸 = 자세히 보기 칸 폭 가득 × 칸 높이로 고른 높이 (STAGE_TIERS).
  // 칸 크기(창 크기)만 보고 고른 물건·설명 길이는 보지 않는다 → 물건을 바꿔도 그림 칸이 그대로
  const detailRef = useRef<HTMLElement>(null);
  const detailMore = useMoreBelowRef(detailRef);
  const [stageBox, setStageBox] = useState({ w: 320, h: STAGE_TIERS[0].h });
  const hasShown = !!shown;
  useLayoutEffect(() => {
    const el = detailRef.current;
    if (!el || phone || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const w = Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
      const h = (STAGE_TIERS.find((t) => el.clientHeight >= t.minH) ?? STAGE_TIERS[STAGE_TIERS.length - 1]).h;
      setStageBox((cur) => (cur.w === w && cur.h === h ? cur : { w, h }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [phone, hasShown]);

  useEffect(() => {
    if (frames < 2 || reduced) return;
    const t = setInterval(() => setFrame((n) => (n + 1) % frames), 420);
    return () => clearInterval(t);
  }, [frames, reduced]);

  function switchTab(c: ShopTab) {
    setCat(c);
    listRef.current?.scrollTo({ top: 0 });
  }

  async function act(def: FurnitureDef, sell: boolean) {
    setPending(def.id);
    setMsg(null);
    try {
      if (sell) {
        const r = await housingApi.sellItem(def.id, zone);
        onMy(r);
        setMsg(`${def.name} 하나를 ${r.refunded}P에 팔았어요.`);
      } else {
        onMy(await housingApi.buyItem(def.id, zone));
        setMsg(`가방에 ${def.name} 하나를 넣었어요.`);
      }
      void meStore.refresh();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setPending(null);
    }
  }

  function detail(f: FurnitureDef) {
    // 11/16 가구는 두 집 공용: here = 이 집에서 쓸 수 있는 것, away = 다른 집에 놓인 것, owned = 가진 것 전부
    const here = my.inventory[f.id] ?? 0;
    const away = my.away?.[f.id] ?? 0;
    const owned = here + away;
    const placedHere = placed[f.id] ?? 0;
    const free = here - placedHere;
    const short = my.points < cost(f);
    const full = owned >= MAX_OWN_PER_ITEM;
    // 11/24 바닥·벽지·창문은 두 집 공용(하나로 집 한 채) → 두 집 몫 2개까지, 외관은 산 집에만 1개
    const once = f.ext ? owned > 0 : !!f.skin && owned >= 2;
    const allAway = free < 1 && away > 0 && placedHere === 0;
    const r = turn.id === f.id ? turn.r : 0;
    // 돌리는 물건(turn)·4방향 가구(spin)는 4방향, 아니면 좌우 뒤집기 2방향
    const four = rotateMode(f) === "turn";
    const ways = four ? 4 : 2;
    const sw = phone ? 140 : stageBox.w;
    const sh = phone ? 140 : stageBox.h;
    return (
      <section ref={detailMore} className={cx(styles.fsDetail, "more-fade")} aria-label="자세히 보기">
        <div className={styles.fsStageWrap} data-stage-wrap="">
          <div className={styles.fsStage} data-stage="" data-night={night || undefined}>
            <FurnitureStage itemId={f.id} w={sw} h={sh} r={r} night={night} frame={reduced ? 0 : frame} />
          </div>
          <div className={styles.fsStageBar}>
            {placeable(f) && (
              <button
                type="button"
                className={cx(ui.button, styles.fsStageBtn)}
                onClick={() => setTurn({ id: f.id, r: (r + 1) % ways })}
                aria-label={`${f.name} ${four ? "돌려" : "뒤집어"} 보기 (${r + 1}/${ways})`}
              >
                {four ? "↻ 돌려 보기" : "⇆ 뒤집어 보기"}
              </button>
            )}
            <div className={styles.fsDayNight} role="group" aria-label="미리보기 조명">
              <button type="button" className={cx(ui.button, styles.fsStageBtn)} aria-pressed={!night} onClick={() => setNight(false)}>
                낮
              </button>
              <button type="button" className={cx(ui.button, styles.fsStageBtn)} aria-pressed={night} onClick={() => setNight(true)}>
                밤
              </button>
            </div>
          </div>
        </div>
        <div className={styles.fsInfo} data-info="" aria-live="polite">
          <p className={styles.fsName}>{f.name}</p>
          <p className={styles.fsText} title={f.desc}>
            {f.desc}
          </p>
          {houseUseNote(f) && <p className={styles.small}>{houseUseNote(f)}</p>}
          <p className={styles.fsScore}>
            {placeable(f) && <span className={styles.fsSize}>{f.w}×{f.h}칸</span>}
            꾸밈 점수 <strong>+{f.score}</strong>
            {owned > 0 && (
              <span className={styles.small}>
                {" "}
                · 가진 것 {owned}
                {placedHere ? ` · 여기 놓은 것 ${placedHere}` : ""}
                {away ? ` · 다른 집에 ${away} · 남은 것 ${Math.max(0, free)}` : ""}
              </span>
            )}
          </p>
          {allAway && <p className={styles.small}>{f.skin ? SKIN_AWAY_MSG : AWAY_MSG}</p>}
          {abilities(f, coarse).length > 0 && (
            <ul className={styles.fsAbilities} aria-label="할 수 있는 일">
              {abilities(f, coarse).map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          <div className={styles.fsActions}>
            <button
              type="button"
              className={cx(ui.button, ui.primary)}
              disabled={pending !== null || short || full || once}
              onClick={() => act(f, false)}
              aria-label={`${f.name}, ${cost(f)}포인트에 사기${cost(f) < f.price ? ` (할인, 원래 ${f.price}포인트)` : ""}`}
            >
              {pending === f.id ? (
                "…"
              ) : once ? (
                "가짐"
              ) : full ? (
                "더 못 가져요"
              ) : (
                <span>
                  {/* 할인이 붙으면 원래 값을 그어서 같이 */}
                  {cost(f) < f.price && <s className={styles.fsOldPrice}>{fmt(f.price)}P</s>}
                  {`${fmt(cost(f))}P${short ? ` · ${fmt(cost(f) - my.points)}P 부족해요` : " · 사기"}`}
                </span>
              )}
            </button>
            {owned > 0 && (
              <button
                type="button"
                className={ui.button}
                disabled={pending !== null || free < 1}
                onClick={() => act(f, true)}
                aria-label={`${f.name} 하나를 ${sellPrice(f)}포인트에 되팔기`}
                title={allAway ? (f.skin ? SKIN_AWAY_MSG : AWAY_MSG) : free < 1 ? "놓여 있는 물건은 먼저 치운 뒤 저장해야 팔 수 있어요" : undefined}
              >
                되팔기 {sellPrice(f)}P
              </button>
            )}
            {onTry && placeable(f) && (
              <button
                type="button"
                className={ui.button}
                disabled={pending !== null}
                onClick={() => onTry(f.id)}
                title="사지 않고 내 집 바닥에 반투명으로 얹어 봐요. 저장되지 않아요."
                aria-label={`${f.name}, 사지 않고 내 집에 놓아 보기`}
              >
                놓아 보기
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <Dialog title="가구 상점" onClose={onClose} className={shop.window}>
      <div className={styles.fsShop}>
        <div className={styles.fsTop}>
          <p className={styles.points}>
            내 포인트 <strong>{fmt(my.points)}P</strong>
          </p>
          <p className={cx(styles.small, styles.fsHint)}>되팔면 정가의 절반을 받아요. 놓아 둔 물건은 치우고 저장한 뒤에 팔 수 있어요.</p>
        </div>
        <div className={styles.fsTabs} role="tablist" aria-label="물건 갈래">
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              id={`${id}-${c}`}
              aria-selected={cat === c}
              aria-controls={`${id}-panel`}
              className={styles.tab}
              onClick={() => switchTab(c)}
            >
              {TAB_LABELS[c]}
              <span className={styles.fsTabCount}>{COUNTS[c]}</span>
            </button>
          ))}
        </div>
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${cat}`} className={styles.fsPanel}>
          {shown && detail(shown)}
          <ul ref={listMore} className={cx(styles.fsGrid, "more-fade")} aria-label={`${TAB_LABELS[cat]} 목록`}>
            {groups.map((g) => (
              <Fragment key={g.key}>
                {groups.length > 1 && (
                  <li className={styles.fsGroup}>
                    <span className={styles.fsGroupTitle}>{g.title}</span>
                  </li>
                )}
                {g.items.map((f) => {
                  const owned = (my.inventory[f.id] ?? 0) + (my.away?.[f.id] ?? 0);
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        className={styles.fsTile}
                        aria-pressed={shown?.id === f.id}
                        title={`${f.name} — ${f.desc}`}
                        aria-label={`${f.name}, ${cost(f)}포인트, 꾸밈 +${f.score}${owned > 0 ? `, ${owned}개 가짐` : ""}`}
                        onClick={() => setPicked((p) => ({ ...p, [cat]: f.id }))}
                      >
                        <FurnitureThumb itemId={f.id} ext={!!f.ext} />
                        <span className={styles.fsTileName}>{f.name}</span>
                        <span className={styles.fsTilePrice}>
                          {cost(f) < f.price && <s className={styles.fsOldPrice}>{fmt(f.price)}P</s>}
                          {fmt(cost(f))}P
                          {f.premium && <span className={styles.fsPremium}>고급</span>}
                          {owned > 0 && <span className={styles.fsBadge}>{f.ext ? "가짐" : `×${owned}`}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </Fragment>
            ))}
          </ul>
        </div>
        <p className={styles.notice} role="status">
          {msg}
        </p>
      </div>
    </Dialog>
  );
}
