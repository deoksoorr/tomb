"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { useState } from "react";
import { cardIconUrl } from "@/game/rpg/cards/cardArt";
import { FAV_CARD_IDS, FAV_CARD_MAX } from "@/lib/rpg/cardAuto";
import { CARD_SHORT } from "@/lib/rpg/cardShort";
import { CARD_BRANCH, CARD_TYPE_NAME, CARDS, RARITIES, RARITY_COLOR, RARITY_NAME, type CardId, type MainBranch } from "@/lib/rpg/cards";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import ui from "../ui/ui.module.css";
import c from "./cards.module.css";

// 12/2 야근 빌딩 즐겨찾기 카드: 입구 창의 [즐겨찾기 카드] → 갈래별 작은 그림 칸을 눌러 별을 켜고 끈다.
// 자동으로 고를 때(CardPick) 세 장 중 즐겨찾기가 있으면 그것부터 (lib/rpg/cardAuto). 계정에 저장 (캐릭터 favCards — 폰·PC 같이)

const GROUPS: { key: MainBranch | "etc"; name: string }[] = [
  { key: "ember", name: "모닥불" },
  { key: "frost", name: "서리" },
  { key: "soul", name: "넋" },
  { key: "worker", name: "일꾼" },
  { key: "etc", name: "그 밖의 카드" },
];
const byRarity = (a: CardId, b: CardId) => RARITIES.indexOf(CARDS[a].rarity) - RARITIES.indexOf(CARDS[b].rarity);
const GROUP_CARDS = GROUPS.map((g) => ({ ...g, ids: FAV_CARD_IDS.filter((id) => (CARD_BRANCH[id] ?? "etc") === g.key).sort(byRarity) }));
const rarityHex = (r: keyof typeof RARITY_COLOR) => `#${RARITY_COLOR[r].toString(16).padStart(6, "0")}`;

/** 입구 창의 버튼 (몇 장 골랐는지) + 누르면 고르는 창 */
export default function FavCardsButton({ favs, onSave }: { favs: readonly CardId[]; onSave: (ids: CardId[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={c.favRow}>
      <button type="button" className={cx(ui.button, c.favOpen)} onClick={() => setOpen(true)}>
        <span aria-hidden="true">★</span> 즐겨찾기 카드{favs.length > 0 ? ` ${favs.length}장` : ""}
      </button>
      {open && (
        <FavCardsDialog
          favs={favs}
          onClose={(next) => {
            setOpen(false);
            if (next.length !== favs.length || next.some((id) => !favs.includes(id))) onSave(next);
          }}
        />
      )}
    </div>
  );
}

function FavCardsDialog({ favs, onClose }: { favs: readonly CardId[]; onClose: (ids: CardId[]) => void }) {
  const [sel, setSel] = useState<CardId[]>(() => [...favs]);
  const full = sel.length >= FAV_CARD_MAX;
  const toggle = (id: CardId) => setSel((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= FAV_CARD_MAX ? l : [...l, id]));
  const done = () => onClose(sel);
  return (
    <Dialog title="즐겨찾기 카드" fitHeight phoneCard coverBelow onClose={done}>
      <div className={c.favBox}>
        <p className={c.favHint}>
          즐겨찾기 카드는 자동으로 고를 때 등급보다 먼저 골라요. <b>{sel.length}</b>/{FAV_CARD_MAX}
        </p>
        {GROUP_CARDS.map((g) => (
          <section key={g.key} className={c.favGroup} aria-label={g.name}>
            <h4>{g.name}</h4>
            <div className={c.favGrid}>
              {g.ids.map((id) => {
                const def = CARDS[id];
                const on = sel.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={c.favTile}
                    data-rarity={def.rarity}
                    aria-pressed={on}
                    disabled={!on && full}
                    title={`${def.name} (${RARITY_NAME[def.rarity]}, ${CARD_TYPE_NAME[def.type]}) ${def.desc}`}
                    style={{ "--r": rarityHex(def.rarity) } as React.CSSProperties}
                    onClick={() => toggle(id)}
                  >
                    <img src={cardIconUrl(id, 2)} alt="" width={32} height={32} />
                    <span>{def.name}</span>
                    {CARD_SHORT[id] && <span className={c.favEff}>{CARD_SHORT[id]}</span>}
                    {on && (
                      <i className={c.favStar} aria-hidden="true">
                        ★
                      </i>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <div className={c.favActions}>
          <button type="button" className={ui.button} onClick={() => setSel([])} disabled={sel.length === 0}>
            모두 끄기
          </button>
          <button type="button" className={cx(ui.button, ui.primary)} onClick={done}>
            완료
          </button>
        </div>
      </div>
    </Dialog>
  );
}
