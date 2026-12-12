"use client";

import { useMemo, useState } from "react";
import { BOUTIQUE_SETS, boutiquePrice, DIR } from "@tomb/protocol";
import { useBridgeEvent } from "@/lib/hooks/useBridge";
import { BOUTIQUE_COPY, boutiqueBodyDesc, boutiqueSetOf, type BoutiqueMap } from "@/lib/boutique/catalog";
import { boutiqueApi } from "@/lib/boutique/client";
import type { BoutiqueAt } from "@/lib/boutique/service";
import CartShopDialog, { type CartShopConfig } from "../bungeo/CartShopDialog";
import { fittingLook } from "../shop/fitting";
import OutfitPreview from "../shop/OutfitPreview";
import shop from "../shop/ShopDialog.module.css";
import styles from "./BoutiqueDialog.module.css";

// 12/12 하이엔드 코디 부티크 창 (바닷가 「마리나 부티크」 디자이너 마레 · 캠핑장 「트레일 부티크」 산들 실장에게 말 걸기 → bridge "boutique:open" — game/world/BoutiqueView).
//  - 새 창을 만들지 않고 수레 상점 창 틀 그대로 (CartShopDialog — 묶음별 줄 · 입어 보기 · 영구로 사기). 서버 /api/boutique (lib/boutique/service)
//  - 묶음 = 외형 · 오라·발자국 · 한 벌씩(머리·옷·목·손·등) · 낱개. 세트 효과는 없다 → 한 벌 입어 보기는 다섯 점을 모두 입힌 모습과 한 벌 값만
//  - 그 맵 상인 가까이에서만 산다 (서버가 at으로 본다)

/** 한 벌 입어 보기: 다섯 점을 지금 입은 것 위에 모두 입힌 모습 (등은 뒤에서 보이니 돌려 보기) */
function SetPreview({ pick, ctx }: { pick: string; ctx: { color: string; body: string; wearing: readonly string[] } }) {
  const set = BOUTIQUE_SETS.find((s) => s.id === pick);
  if (!set) return null;
  const look = set.items.reduce<readonly string[]>((l, id) => fittingLook(l, id).look, ctx.wearing);
  const total = set.items.reduce((n, id) => n + (boutiquePrice(id) ?? 0), 0);
  return (
    <>
      <OutfitPreview className={shop.fitPreview} color={ctx.color} body={ctx.body} look={look} label={`내 아바타가 「${set.name}」 한 벌을 입어 본 모습`} facing={DIR.down} />
      <div className={shop.info}>
        <p className={shop.name}>
          <span className={shop.slotTag}>한 벌</span>「{set.name}」
        </p>
        <p className={shop.desc}>
          {set.genre} · 머리·옷·목·손·등 다섯 점. 한 점씩 따로 사요 (세트 효과는 없어요).
        </p>
        <p className={styles.total}>다섯 점 모두 {total.toLocaleString("ko-KR")}P</p>
      </div>
    </>
  );
}

function configOf(map: BoutiqueMap): CartShopConfig {
  const C = BOUTIQUE_COPY[map];
  return {
    title: C.title,
    hello: C.hello,
    closed: "",
    loading: C.loading,
    listLabel: C.listLabel,
    api: boutiqueApi(map),
    bodyDesc: boutiqueBodyDesc,
    setOf: boutiqueSetOf(map),
    setPreview: { render: (pick, ctx) => <SetPreview pick={pick} ctx={ctx} /> },
  };
}

export default function BoutiqueLayer({ avatar }: { avatar?: { color: string; body?: string } }) {
  const [open, setOpen] = useState<{ map: BoutiqueMap; at: BoutiqueAt | null } | null>(null);
  useBridgeEvent("boutique:open", (e) => setOpen({ map: e.map, at: e.at }));
  const config = useMemo(() => (open ? configOf(open.map) : null), [open]);
  if (!open || !config) return null;
  return <CartShopDialog key={open.map} onClose={() => setOpen(null)} at={open.at} avatar={avatar} config={config} />;
}
