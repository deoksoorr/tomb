"use client";

/* eslint-disable @next/next/no-img-element -- 캔버스로 만든 dataURL 픽셀아트라 next/image 최적화가 필요 없다 */
import { useEffect, useRef, type CSSProperties } from "react";
import { prefersReducedMotion } from "@/game/config";
import { drawYachtFx } from "@/game/sea/yacht/yachtDyeFx";
import type { YachtTier } from "@/game/sea/yacht/yachtArt";
import type { YachtDesignId } from "@/lib/yacht/catalog";
import { yachtPic, yachtPicFx } from "./yachtPic";

// 12/14 요트 그림 한 장 (마리나 사무소 카드·염색 미리보기). 선체·포인트 띠가 특수 색(금빛 광택·반짝이·무지개·야광)이면
// 같은 그림을 캔버스에 그리고 그 위에 연출을 돌린다 (사람 특수 색 미리보기와 같은 색 — game/sea/yacht/yachtDyeFx). 아니면 예전처럼 그림 한 장(img).

type Props = {
  design: YachtDesignId;
  tier: YachtTier;
  hull?: string | null;
  accent?: string | null;
  /** 보이는 크기 배율 (img width·height와 같다 — 없으면 그림 크기 그대로, 캔버스는 CSS가 크기를 정한다) */
  scale?: number;
  style?: CSSProperties;
  className?: string;
};

/** 연출 장면 간격 (ms — 무지개 흐름·반짝 별이 끊기지 않을 만큼만) */
const STEP_MS = 80;

export default function YachtPicView({ design, tier, hull, accent, scale, style, className }: Props) {
  const fx = yachtPicFx(design, tier, hull, accent);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!fx || !cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const still = prefersReducedMotion();
    let raf = 0;
    let last = -Infinity;
    const draw = (now: number) => {
      ctx.clearRect(0, 0, fx.w, fx.h);
      ctx.drawImage(fx.canvas, 0, 0);
      for (const f of fx.fx) drawYachtFx(ctx, f, 0, 0, 1, still ? 0 : Date.now(), still);
      last = now;
    };
    const tick = (now: number) => {
      if (now - last >= STEP_MS) draw(now);
      raf = requestAnimationFrame(tick);
    };
    draw(performance.now());
    if (!still) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fx]);

  if (!fx) {
    const p = yachtPic(design, tier, hull, accent);
    return <img src={p.url} width={p.w * (scale ?? 1)} height={p.h * (scale ?? 1)} alt="" className={className} style={style} />;
  }
  return <canvas ref={ref} width={fx.w} height={fx.h} className={className} style={{ ...(scale ? { width: fx.w * scale } : {}), imageRendering: "pixelated", ...style }} aria-hidden="true" />;
}
