"use client";

import { useEffect, useId, useState } from "react";
import { isChampItem, XMAS_BOX_ID, type ItemKind } from "@tomb/protocol";
import { errorMessage } from "@/lib/api";
import type { GraveCache } from "@/lib/hooks/useGraves";
import { useMe } from "@/lib/hooks/useMe";
import { lookScore } from "@/lib/lookScore";
import { readItem } from "@/lib/storage";
import { LS } from "@/lib/types";
import Dialog from "../ui/Dialog";
import ForageBag from "../forage/ForageBag";
import FoodBag from "../cook/FoodBag";
import { cookStore, useCook } from "../cook/cookStore";
import { foodTotal } from "@/lib/cooking/hudView";
import PocketOpen from "../forage/PocketOpen";
import XmasBoxOpen from "../xmas/XmasBoxOpen";
import BagDyeSection, { dyeTicketCount } from "../dye/BagDyeSection";
import ItemIcon from "../ui/ItemIcon";
import { cx } from "../ui/cx";
import { watchMoreBelow } from "../ui/moreBelow";
import ui from "../ui/ui.module.css";
import { decorateGrave, fireFirework } from "./actions";
import ChampRewardsTab from "./ChampRewardsTab";
import { bagEntries, countLabel, fireworkEntries, KIND_LABELS, type MyGraveEntry } from "./items";
import { BodyPane, LookPane, PickPane } from "./WardrobePanes";
import TitlesPane from "./TitlesPane";
import { resolveAvatar, wardrobeEntries, type SlotFilter } from "./wardrobe";
import styles from "./BagDialog.module.css";

// 11/15 box = 긴급 의뢰 「수집가의 뒷주머니」·12월 「크리스마스 선물상자」 (맨 앞, [열기])
const OTHER_KINDS: ItemKind[] = ["box", "firework", "megaphone", "decor", "graveStyle"];
/** look = [지금 모습](장비창), wear = [꾸미기](부위별 카드 목록 — components/account/WardrobePanes) */
/** 11/30 body = [외형] 가진 몸끼리 바꾸기 (상점·수레까지 가지 않고) */
/** 12/1 cook = [요리] 요리 칸 (먹기·팔기 — components/cook/FoodBag) */
export type BagTab = "look" | "wear" | "body" | "title" | "other" | "dye" | "forage" | "cook" | "race";

type Props = {
  cache: GraveCache;
  /** 묘비 꾸미기를 놓을 내 묘비들 */
  myGraves: MyGraveEntry[];
  onClose: () => void;
  /** 게임 속 내 아바타 (입장할 때 정한 색·몸) */
  avatar?: { color: string; body?: string };
  /** [레이스 보상] 칸이 비었을 때 [레이스 보기] (이번 주 레이스 창) */
  onOpenRace?: () => void;
  /** 11/17 [레이스 보상] 칸의 [혜택 보기] (내 정보 [혜택] 탭) */
  onOpenPerks?: () => void;
  /** 12/1 처음 열 칸 (요리 창 [요리 칸 보기] → "cook") */
  initialTab?: BagTab;
};

/** 가방: [지금 모습] 장비창(입은 것), [꾸미기] 부위별 목록·입어 보기, [소모품: 폭죽·확성기·묘비 꾸미기] 쓰기·묘비에 놓기 */
export default function BagDialog({ cache, myGraves, onClose, avatar, onOpenRace, onOpenPerks, initialTab }: Props) {
  const { me, error } = useMe();
  const [tab, setTab] = useState<BagTab>(initialTab ?? "look");
  // 12/1 [요리 N] 칸 수 (가방을 열면 한 번 받는다)
  const cook = useCook();
  useEffect(() => {
    void cookStore.refresh();
  }, []);
  /** [꾸미기] 부위 칩 ([지금 모습]의 부위 칸을 누르면 그 부위로) */
  const [slotFilter, setSlotFilter] = useState<SlotFilter>("all");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** 묘비에 놓으려고 고른 꾸미기 */
  const [placing, setPlacing] = useState<string | null>(null);
  /** 11/15 상자 여는 창 (어느 상자 · 그때 가진 상자 수). 12월 크리스마스 선물상자는 따로 연다 */
  const [opening, setOpening] = useState<{ id: string; count: number } | null>(null);
  const baseId = useId();
  const [savedColor] = useState(() => readItem(LS.color));
  // 남은 시간 기준 시각 (렌더 중에 시계를 읽지 않는다): 30초마다 + 무엇을 한 직후
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  async function act(task: () => Promise<void>, done: string) {
    setPending(true);
    setNotice(null);
    try {
      await task();
      setNotice(done);
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setPending(false);
      setNow(Date.now());
    }
  }

  if (!me) {
    return (
      <Dialog title="가방" onClose={onClose}>
        <p className={styles.state} role="status">
          {error ?? "불러오는 중…"}
        </p>
      </Dialog>
    );
  }

  // 염색권은 따로 "염색권" 칸에 (11/12)
  // 11/15 이모티콘 묶음(unlock)은 쓰는 물건이 아니다 — 말풍선 창 [의뢰] 묶음이 열리는 것으로 보인다
  // 폭죽은 fireworkEntries (운영자 계정은 모든 폭죽이 「∞」 — 쏘아도 줄지 않는다)
  const others = [
    ...bagEntries(me.inventory).filter((e) => e.item.kind !== "cosmetic" && e.item.kind !== "dye" && e.item.kind !== "unlock" && e.item.kind !== "firework"),
    ...fireworkEntries(me),
  ];
  const wardrobe = wardrobeEntries(me, now);

  return (
    <Dialog title="가방" onClose={onClose}>
      <div className={styles.bag}>
        <div className={styles.tabs} role="tablist" aria-label="가방 칸">
          {(
            [
              // 주간 랭킹 1위 전용 모자는 [레이스 보상] 칸에 따로 (일반 꾸미기 수에서 뺀다)
              ["look", "지금 모습"],
              ["wear", `꾸미기 ${wardrobe.filter((e) => !isChampItem(e.item.id)).length}`],
              ["body", "외형"],
              ["title", "칭호"],
              ["other", `소모품 ${countLabel(others.reduce((n, e) => n + e.count, 0))}`],
              ["dye", `염색권 ${dyeTicketCount(me.inventory)}`],
              ["forage", "물고기·채집물"],
              ["cook", `요리 ${foodTotal(cook.state?.food)}`],
              ["race", "레이스 보상"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`${baseId}-${k}`}
              aria-selected={tab === k}
              aria-controls={`${baseId}-panel`}
              className={styles.tab}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-${tab}`} ref={watchMoreBelow} className={cx(styles.panel, "more-fade")}>
          {tab === "look" ? (
            <LookPane
              entries={wardrobe}
              itemDyes={me.itemDyes}
              now={now}
              avatar={resolveAvatar(avatar, me, savedColor)}
              score={lookScore(me, now)}
              name={me.name ?? ""}
              onPickSlot={(slot) => {
                setSlotFilter(slot);
                setTab("wear");
              }}
            />
          ) : tab === "wear" ? (
            <PickPane entries={wardrobe} now={now} pending={pending} act={act} avatar={resolveAvatar(avatar, me, savedColor)} name={me.name ?? ""} filter={slotFilter} onFilter={setSlotFilter} me={me} onNotice={setNotice} />
          ) : tab === "body" ? (
            <BodyPane me={me} entries={wardrobe} pending={pending} act={act} avatar={resolveAvatar(avatar, me, savedColor)} name={me.name ?? ""} />
          ) : tab === "title" ? (
            <TitlesPane me={me} pending={pending} act={act} />
          ) : tab === "dye" ? (
            <BagDyeSection me={me} avatar={resolveAvatar(avatar, me, savedColor)} onNotice={setNotice} />
          ) : tab === "forage" ? (
            <ForageBag />
          ) : tab === "cook" ? (
            <FoodBag />
          ) : tab === "race" ? (
            <ChampRewardsTab me={me} now={now} pending={pending} act={act} onOpenRace={onOpenRace} onOpenPerks={onOpenPerks} />
          ) : (
            <div className={styles.others}>
              {others.length === 0 && <p className={styles.empty}>폭죽, 묘비 꾸미기 같은 소모품이 없어요. 유령 잡화점에서 포인트로 살 수 있어요.</p>}
              {OTHER_KINDS.map((kind) => {
                const items = others.filter((e) => e.item.kind === kind);
                if (items.length === 0) return null;
                return (
                  <section key={kind} className={styles.section}>
                    <h3 className={styles.heading}>{KIND_LABELS[kind]}</h3>
                    <ul className={styles.list}>
                      {items.map(({ item, count }) => (
                        <li key={item.id} className={styles.row}>
                          <ItemIcon itemId={item.id} size={32} />
                          <span className={styles.main}>
                            <span className={styles.name}>
                              {item.name} <span className={styles.count}>×{countLabel(count)}</span>
                            </span>
                            <span className={styles.meta}>{item.desc}</span>
                          </span>
                          {kind === "box" && (
                            <button type="button" className={cx(ui.button, ui.primary)} disabled={pending} onClick={() => setOpening({ id: item.id, count })}>
                              열기
                            </button>
                          )}
                          {kind === "firework" && (
                            <button
                              type="button"
                              className={ui.button}
                              disabled={pending}
                              onClick={() =>
                                act(async () => {
                                  await fireFirework(item.id);
                                  onClose();
                                }, "펑!")
                              }
                            >
                              쏘기
                            </button>
                          )}
                          {kind === "decor" && (
                            <button
                              type="button"
                              className={ui.button}
                              disabled={pending}
                              aria-expanded={placing === item.id}
                              onClick={() => setPlacing(placing === item.id ? null : item.id)}
                            >
                              묘비에 놓기
                            </button>
                          )}
                          {kind === "graveStyle" && <span className={styles.meta}>묘비 세울 때 골라요</span>}
                          {/* 11/21 확성기 [외치기]는 뺐다 (마을 소식으로 바뀜 — 가진 것은 그대로 남는다) */}
                        </li>
                      ))}
                    </ul>
                    {kind === "decor" && placing && (
                      <div className={styles.place}>
                        {myGraves.length === 0 ? (
                          <p>아직 세운 묘비가 없어요.</p>
                        ) : (
                          <>
                            <p className={ui.hint}>어느 묘비에 놓을까요? 놓는 순간 가방에서 사라져요.</p>
                            {myGraves.map(({ grave, plot, here }) => (
                              <button
                                key={grave.id}
                                type="button"
                                className={styles.placeChoice}
                                disabled={pending}
                                onClick={() =>
                                  act(async () => {
                                    await decorateGrave(placing, grave.id, cache);
                                    setPlacing(null);
                                  }, `${grave.name}에 놓았어요.`)
                                }
                              >
                                {grave.name}
                                <span className={styles.meta}>{here ? plot : `${grave.channel}채널`}</span>
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        <p className={styles.notice} role="status">
          {notice}
        </p>
      </div>
      {opening !== null &&
        (opening.id === XMAS_BOX_ID ? (
          <XmasBoxOpen count={opening.count} onClose={() => setOpening(null)} />
        ) : (
          <PocketOpen count={opening.count} onClose={() => setOpening(null)} />
        ))}
    </Dialog>
  );
}
