"use client";

import { useEffect, useRef, useState } from "react";
import { isDyeableCosmetic, itemById, SELECT_SETS, seasonSetDef } from "@tomb/protocol";
import { avatarColorSpec } from "@/game/sprites/avatar";
import type { SetPreviewHandle, SetPreviewState } from "@/game/preview/setPreview";
import { useMe } from "@/lib/hooks/useMe";
import { selectSetText, selectTitleText, selectVipText } from "@/lib/selectShop/setText";
import { VIP_NAMEPLATE_TITLE } from "@/lib/titles";
import { fittingLook } from "../shop/fitting";
import { useOutfitView, ViewControls } from "../shop/OutfitPreview";
import { cx } from "../ui/cx";
import ui from "../ui/ui.module.css";
import s from "./SelectSetPreview.module.css";

// 11/29 셀렉트숍 「한 벌 입어 보기」: 고른 한 벌 다섯 점을 내 아바타에 모두 입히고 그 한 벌 칭호까지 낀 모습을
// 게임 화면 그대로(game/preview/setPreview — AvatarView·한 벌 연출·칭호 판·금 이름표) 보여 준다.
// 「네 벌 모두」 = 셀렉트숍 VIP 칭호 판 + 금 이름표 (입을 한 벌은 넷 중에서 고른다). 염색 미리보기는 다섯 점(염색되는 것만)에 같은 색.

/** 「네 벌 모두」 입어 보기 id (세트 id와 겹치지 않게) */
export const SELECT_VIP_PICK = "@vip";

/** 염색 미리보기 색 (null = 원래 색) — 좌대 매표소 입어 보기와 같은 여섯 색 */
const DYE_SWATCHES: readonly (readonly [string, string | null])[] = [
  ["원래 색", null],
  ["빨강", "#d83a3a"],
  ["파랑", "#3a6ad8"],
  ["검정", "#2a2a30"],
  ["민트", "#5ad8b8"],
  ["분홍", "#f08ab8"],
];

type Ctx = { color: string; body: string; wearing: readonly string[]; name: string };

export default function SelectSetPreview({ pick, ctx }: { pick: string; ctx: Ctx }) {
  const { me } = useMe();
  const vip = pick === SELECT_VIP_PICK;
  const [vipSet, setVipSet] = useState<string>(SELECT_SETS[0].id);
  const [dye, setDye] = useState<string | null>(null);
  const view = useOutfitView(true);
  const set = seasonSetDef(vip ? vipSet : pick);
  const ids = set?.items ?? [];
  const title = vip ? VIP_NAMEPLATE_TITLE : (set?.title ?? null);
  const fit = ids.reduce<readonly string[]>((l, id) => fittingLook(l, id).look, ctx.wearing);
  const look = title ? [...fit, title] : fit;
  const base = ctx.color.split("|")[0];
  const dyed = ids.filter((id) => isDyeableCosmetic(id));
  const color = dye && dyed.length ? avatarColorSpec(base, { ...me?.dye, items: { ...me?.dye?.items, ...Object.fromEntries(dyed.map((id) => [id, dye])) } }) : ctx.color;
  const t = selectTitleText(title);
  const heading = vip ? "네 벌 모두 · 셀렉트숍 VIP" : `「${set?.name ?? ""}」 한 벌`;

  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<SetPreviewHandle | null>(null);
  const state: SetPreviewState = { color, body: ctx.body, name: ctx.name || "나", look, dir: view.dir, walking: view.walking };
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
    handle.current?.set(state);
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let live = true;
    // Phaser는 창을 열 때만 불러온다 (상점 창 첫 화면을 가볍게)
    void import("@/game/preview/setPreview").then(({ createSetPreview }) => {
      if (!live) return;
      handle.current = createSetPreview(el, stateRef.current);
    });
    return () => {
      live = false;
      handle.current?.destroy();
      handle.current = null;
    };
  }, []);

  return (
    <div className={s.wrap}>
      <p className={s.name}>{heading}</p>
      <div ref={box} className={s.stage} role="img" aria-label={`내 아바타가 ${heading}을(를) 입고 칭호 「${t?.name ?? ""}」를 낀 모습 (게임 화면 그대로)`} />
      <ViewControls dir={view.dir} walking={view.walking} onDir={view.setDir} onWalking={view.setWalking} />
      {vip && (
        <div className={s.sets} role="group" aria-label="입어 볼 한 벌">
          {SELECT_SETS.map((x) => (
            <button key={x.id} type="button" className={cx(ui.button, s.setBtn)} aria-pressed={vipSet === x.id} onClick={() => setVipSet(x.id)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <p className={s.perk}>{vip ? selectVipText() : set ? selectSetText(set.id) : ""}</p>
      {!vip && <p className={s.pieces}>{ids.map((id) => itemById(id)?.name ?? id).join(" · ")}</p>}
      <div className={s.dyeRow}>
        <span className={s.dyeHead}>염색 미리보기</span>
        <div className={s.swatches} role="group" aria-label="염색 미리보기">
          {DYE_SWATCHES.map(([label, hex]) => (
            <button key={label} type="button" className={s.swatch} aria-pressed={dye === hex} aria-label={hex ? `염색해 보기: ${label}` : label} title={label} onClick={() => setDye(hex)}>
              <span className={s.chip} style={hex ? { background: hex } : undefined} data-none={hex ? undefined : ""} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
