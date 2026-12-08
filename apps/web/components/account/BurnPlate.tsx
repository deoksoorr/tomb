"use client";

import {
  burnMotion,
  burnTints,
  drawBurnPlate,
  type BurnTier,
} from "@/lib/burnTitle";
import { GLYPH_H, textLayer, useFontReady } from "./TitlePlate";
import styles from "./BurnPlate.module.css";

// 12/7 소각 칭호 시안: 칭호 창 카드·알림용 불타는 판 (머리 위 TitleView와 같은 그림 — lib/burnTitle).
// 차례 장을 가로 한 줄 그림(data URL)으로 한 번 굽고 CSS steps()로 칸만 넘긴다 (핸드폰 가볍게). 움직임 줄이기면 첫 장에 멈춘다.

type Strip = { url: string; w: number; h: number; n: number; ms: number };
const strips = new Map<string, Strip>();

function strip(tier: BurnTier, name: string, maxH: number): Strip | null {
  const key = `${tier}|${name}|${maxH}`;
  const hit = strips.get(key);
  if (hit) return hit;
  if (typeof document === "undefined") return null;
  const { phases, ms } = burnMotion(tier);
  const n = [...name].length;
  let w = 0;
  let h = 0;
  const frames: Uint8ClampedArray[] = [];
  for (let p = 0; p < phases; p++) {
    const u = p / phases;
    const tl = textLayer(name, burnTints(tier, n, u, false));
    const d = drawBurnPlate({ tier, ink: tl.ink, u, maxH });
    const cv = d.canvas;
    const bx = -Math.floor(tl.W / 2);
    const by = -Math.floor((tl.i0 + tl.i1) / 2);
    for (let y = 0; y < GLYPH_H; y++)
      for (let x = 0; x < tl.W; x++) {
        const o = (y * tl.W + x) * 4;
        const al = tl.a[o + 3];
        if (al > 0)
          cv.put(
            bx + x,
            by + y,
            (Math.round(tl.a[o]) << 16) |
              (Math.round(tl.a[o + 1]) << 8) |
              Math.round(tl.a[o + 2]),
            al,
          );
      }
    w = cv.w;
    h = cv.h;
    frames.push(cv.bytes());
  }
  const c = document.createElement("canvas");
  c.width = w * phases;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  frames.forEach((b, i) => {
    const img = ctx.createImageData(w, h);
    img.data.set(b);
    ctx.putImageData(img, i * w, 0);
  });
  const out = { url: c.toDataURL("image/png"), w, h, n: phases, ms };
  strips.set(key, out);
  return out;
}

/** 불타는 판 하나 (scale = 정수 배율, maxH = 높이 상한 — 칭호 카드 36px) */
export default function BurnPlate({
  tier,
  name,
  scale = 1,
  maxH = 0,
  className,
}: {
  tier: BurnTier;
  name: string;
  scale?: number;
  maxH?: number;
  className?: string;
}) {
  const ready = useFontReady();
  const s = ready ? strip(tier, name, maxH) : null;
  if (!s) return <span className={className}>{name}</span>;
  const W = s.w * scale;
  return (
    <span
      role="img"
      aria-label={name}
      className={`${styles.plate} ${className ?? ""}`}
      style={
        {
          width: W,
          height: s.h * scale,
          backgroundImage: `url(${s.url})`,
          backgroundSize: `${W * s.n}px ${s.h * scale}px`,
          animationDuration: `${s.ms}ms`,
          animationTimingFunction: `steps(${s.n})`,
          "--end": `${-W * s.n}px`,
        } as React.CSSProperties
      }
    />
  );
}
