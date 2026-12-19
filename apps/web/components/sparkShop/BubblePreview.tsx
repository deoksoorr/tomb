"use client";

import { useEffect, useRef } from "react";
import { bubbleThemeOf } from "@tomb/protocol";
import { BUBBLE_THEME_MARGIN, bubbleThemeFrameMs, bubbleThemeFrames, bubbleThemeInk, bubbleThemeLayout, drawBubbleTheme } from "@/game/sprites/bubbleThemeArt";
import { CHAT_FONT } from "@/game/entities/SpeechBubble";
import { prefersReducedMotion } from "@/game/config";
import styles from "./SparkShopDialog.module.css";

// 12/17 반짝 공방 미리 보기: 게임 말풍선과 같은 그림(game/sprites/bubbleThemeArt) + 같은 글꼴(Pretendard 16px)로 한마디를 보여 준다.
// 12/19 실제 크기(1배)가 기본, [크게 보기]면 2배 (zoom — 픽셀 그대로 늘림)
// 움직이는 테마는 게임처럼 프레임을 돌린다 (움직임 줄이기면 첫 장)

const SAY = "같이 가요!";

export default function BubblePreview({ itemId, zoom = 1 }: { itemId: string; zoom?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = bubbleThemeOf(itemId)?.theme;
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext("2d");
    if (!cv || !c || !theme) return;
    const font = `500 16px ${CHAT_FONT}`;
    c.font = font;
    const tw = Math.ceil(c.measureText(SAY).width);
    const L = bubbleThemeLayout(theme, tw, 20);
    cv.width = L.frameW;
    cv.height = L.frameH;
    cv.style.width = `${L.frameW * zoom}px`;
    cv.style.height = `${L.frameH * zoom}px`;
    const off = document.createElement("canvas");
    off.width = L.frameW;
    off.height = L.frameH;
    const o = off.getContext("2d")!;
    const n = bubbleThemeFrames(theme);
    const still = prefersReducedMotion();
    let k = 0;
    cv.dataset.frames = String(n);
    const draw = () => {
      o.clearRect(0, 0, off.width, off.height);
      o.imageSmoothingEnabled = false;
      drawBubbleTheme(o, theme, L, 0, k);
      o.font = font;
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.fillStyle = bubbleThemeInk(theme);
      o.fillText(SAY, L.frameW / 2, BUBBLE_THEME_MARGIN + L.h / 2 + 1 + L.textDy);
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, cv.width, cv.height);
      c.drawImage(off, 0, 0, cv.width, cv.height);
      cv.dataset.frame = String(k);
    };
    draw();
    if (still || n <= 1) return;
    const t = window.setInterval(() => {
      k = (k + 1) % n;
      draw();
    }, bubbleThemeFrameMs(theme));
    return () => window.clearInterval(t);
  }, [theme, zoom]);
  return (
    <div className={styles.preview}>
      <canvas ref={ref} className={styles.canvas} data-bubble-theme={theme} role="img" aria-label={`${bubbleThemeOf(itemId)?.name ?? ""} 미리 보기`} />
    </div>
  );
}
