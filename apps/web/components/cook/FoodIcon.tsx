"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { foodIconUrl } from "@/game/sprites/foodArt";

/** 12/1 요리 픽셀 아이콘 (16×16 정수 배율 — 요리 창·가방 [요리]·버프 게이지 공용). size = 대략의 화면 크기(px) */
export default function FoodIcon({ foodId, size = 32, className }: { foodId: string; size?: number; className?: string }) {
  const scale = Math.max(1, Math.round(size / 16));
  const px = 16 * scale;
  return (
    <img
      src={foodIconUrl(foodId, scale)}
      width={px}
      height={px}
      alt=""
      aria-hidden="true"
      className={className}
      style={{ imageRendering: "pixelated", flex: "none" }}
    />
  );
}
