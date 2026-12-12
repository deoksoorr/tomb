"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import type { CSSProperties } from "react";
import { AVATAR_COLORS } from "@tomb/protocol";
import { giftKindOf, giftSgOf } from "@/lib/giftKinds";
import { GEAR, potionById } from "@/lib/rpg/catalog";
import { isMatId, MAT_INFO, sgArt } from "@/lib/rpg/setGear";
import FoodIcon from "../cook/FoodIcon";
import { FurnitureIcon } from "../housing/parts";
import RpgIcon from "../rpg/RpgIcon";
import ItemIcon from "../ui/ItemIcon";
import PixelIcon from "../ui/PixelIcon";
import { yachtShopThumb } from "../yacht/yachtShopThumb";
import AvatarThumb from "./AvatarThumb";

const box = (size: number): CSSProperties => ({ display: "inline-grid", placeItems: "center", width: size, height: size, flex: "none" });

/** 동그란 구슬 (진주·인장·비늘 — 각인 창 진주와 같은 그림, 색만 다르게) */
function Orb({ size, bg }: { size: number; bg: string }) {
  const d = Math.round(size * 0.62);
  return (
    <span style={box(size)} aria-hidden="true">
      <span style={{ width: d, height: d, borderRadius: "50%", background: bg, boxShadow: "0 0 0 1px #3a2e4a" }} />
    </span>
  );
}

/** 작은 그림 아이콘 (칭호·이용권처럼 그림이 따로 없는 것) */
function Glyph({ size, name, color }: { size: number; name: Parameters<typeof PixelIcon>[0]["name"]; color: string }) {
  return (
    <span style={{ ...box(size), color }} aria-hidden="true">
      <PixelIcon name={name} size={Math.round(size * 0.7)} />
    </span>
  );
}

/** 요트 선박용품 그림 (선박용품점 칸 그림 그대로, 칸 크기에 맞게 정수 배) */
function YachtIcon({ id, size }: { id: string; size: number }) {
  if (typeof window === "undefined") return <span style={box(size)} aria-hidden="true" />;
  const t = yachtShopThumb(id);
  const k = Math.max(1, Math.floor(size / Math.max(t.w, t.h)));
  const fit = Math.min(1, size / Math.max(t.w * k, t.h * k));
  return (
    <span style={box(size)} aria-hidden="true">
      <img src={t.url} width={Math.round(t.w * k * fit)} height={Math.round(t.h * k * fit)} alt="" style={{ imageRendering: "pixelated" }} />
    </span>
  );
}

/** 사냥 물건 아이콘 (장비·물약·강화 재료·세트 장비 — 사냥 가방 그림 그대로) */
function rpgArt(f: string) {
  if (f.startsWith("g:")) return GEAR.find((g) => g.id === f.slice(2))?.art;
  if (f.startsWith("p:")) return potionById(f.slice(2))?.art;
  if (f.startsWith("m:")) return isMatId(f.slice(2)) ? MAT_INFO[f.slice(2) as keyof typeof MAT_INFO].art : undefined;
  const v = giftSgOf(f);
  return v ? sgArt(v.s, v.p, v.g) : undefined;
}

/**
 * 12/2 선물 아이템 아이콘: 재료("mat:")는 채집물 그림(ItemIcon이 f_/b_/h_/o_/d_를 그린다), 요리("food:")는 요리 그림, 나머지는 상점 아이템.
 * 12/12 「모든 아이템」: 외형은 그 몸 그림, 가구·요트·사냥 물건은 그 가게 그림, 재화는 구슬, 칭호·이용권은 작은 그림 아이콘
 */
export default function GiftItemIcon({ itemId, size = 32 }: { itemId: string; size?: number }) {
  const { kind, id } = giftKindOf(itemId);
  switch (kind) {
    case "food":
      return <FoodIcon foodId={id} size={size} />;
    case "pearl":
      return <Orb size={size} bg="radial-gradient(circle at 35% 35%, #fff 10%, #f2ecf8 45%, #c8bce0 80%, #8a7aa8)" />;
    case "body":
      return (
        <span style={{ ...box(size), overflow: "hidden" }}>
          <AvatarThumb color={AVATAR_COLORS[0]} body={id} look={[]} label="" scale={Math.max(0.5, size / 36)} />
        </span>
      );
    case "title":
      return <Glyph size={size} name="crown" color="#e8c060" />;
    case "house":
      return (
        <span style={box(size)}>
          <FurnitureIcon itemId={id} size={size} />
        </span>
      );
    case "yacht":
      return <YachtIcon id={id} size={size} />;
    case "rpg": {
      if (id === "sl") return <Orb size={size} bg="radial-gradient(circle at 35% 35%, #ffe9a8 10%, #e0a83a 55%, #8a5a1a)" />;
      if (id === "fs") return <Orb size={size} bg="radial-gradient(circle at 35% 35%, #e6fbff 10%, #7fd4e6 55%, #2a7a96)" />;
      const art = rpgArt(id);
      return art ? <RpgIcon art={art} size={size} /> : <Glyph size={size} name="sword" color="#c8c0b0" />;
    }
    case "stamp":
      return <Glyph size={size} name="check" color="#d05a4a" />;
    case "baglv":
      return <Glyph size={size} name="bag" color="#c8a070" />;
    case "snack":
      return <Glyph size={size} name="gift" color={id === "spicy" ? "#e0583a" : "#e8c890"} />;
    case "ticket":
      return <Glyph size={size} name="board" color={id === "farm" ? "#5ab0d8" : "#8cc070"} />;
    default:
      return <ItemIcon itemId={id} size={size} />;
  }
}
