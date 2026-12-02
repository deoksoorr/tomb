"use client";

import { giftKindOf } from "@/lib/giftKinds";
import FoodIcon from "../cook/FoodIcon";
import ItemIcon from "../ui/ItemIcon";

/** 12/2 선물 아이템 아이콘: 재료("mat:")는 채집물 그림(ItemIcon이 f_/b_/h_/o_/d_를 그린다), 요리("food:")는 요리 그림, 나머지는 상점 아이템 */
export default function GiftItemIcon({ itemId, size = 32 }: { itemId: string; size?: number }) {
  const { kind, id } = giftKindOf(itemId);
  if (kind === "food") return <FoodIcon foodId={id} size={size} />;
  return <ItemIcon itemId={id} size={size} />;
}
