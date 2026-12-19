"use client";

import { useEffect, useRef, useState } from "react";
import { NAME_THEMES, type NameThemeId } from "@tomb/protocol";
import { bakeNameTheme, NAME_THEME_ART, NAME_THEME_FONT_PX, nameThemeFrameAt, nameThemeNight } from "@/game/sprites/nameThemeArt";
import { reducedMotion } from "@/lib/motion";

// 12/17 이름 글자 테마(nt_*) 판을 게임 머리 위(game/entities/NameStyleView acquireThemeTex)와 같은 굽기로 그린다:
// 같은 bakeNameTheme·같은 글꼴·같은 등급 빛·밤 판단(nameThemeNight)·같은 프레임 시각(nameThemeFrameAt)·1배 크기.
// 상점 미리보기·가방(지금 모습·입어 보기) 이름표가 이걸 쓴다 (채팅·랭킹 줄은 StyledName 작은 판 그대로)

const GRADE = Object.fromEntries(NAME_THEMES.map((r) => [r.theme, r.grade])) as Record<string, "fine" | "rare" | "legend">;
const FONT = `${NAME_THEME_FONT_PX}px "Galmuri11", "Galmuri9", monospace`;

export default function NameThemeCanvas({ theme, name, className, label, zoom = 1 }: { theme: NameThemeId; name: string; className?: string; label?: string; zoom?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // 글꼴이 늦게 들어오면 다른 글꼴로 구워져 게임과 달라 보인다 → 들어온 뒤 다시 굽는다
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts) return;
    fonts.load(FONT, name).then(() => live && setFontReady(true), () => live && setFontReady(true));
    return () => {
      live = false;
    };
  }, [name]);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext("2d");
    if (!cv || !c) return;
    let key = "";
    let b: ReturnType<typeof bakeNameTheme> | null = null;
    let shown = -1;
    let raf = 0;
    const tick = () => {
      const now = Date.now();
      // 12/19 상점·가방 미리보기는 사는 화면이라 절전 모드여도 움직인다 (게임 머리 위는 절전 모드면 멈춤 — NameStyleView). 움직임 줄이기만 멈춤
      const still = reducedMotion();
      const night = nameThemeNight(now);
      const k = `${still ? 1 : 0}|${night ? 1 : 0}`;
      if (k !== key || !b) {
        key = k;
        b = bakeNameTheme(name, NAME_THEME_ART[theme], { font: FONT, legend: GRADE[theme] === "legend", rare: GRADE[theme] !== "fine", still, night, make: () => document.createElement("canvas") });
        cv.width = b.frameW;
        cv.height = b.frameH;
        cv.style.width = `${b.frameW * zoom}px`;
        cv.style.height = `${b.frameH * zoom}px`;
        cv.dataset.frames = String(b.frames);
        shown = -1;
      }
      const f = still ? 0 : nameThemeFrameAt(now, b.frames);
      if (f !== shown) {
        shown = f;
        cv.dataset.frame = String(f);
        c.imageSmoothingEnabled = false;
        c.clearRect(0, 0, cv.width, cv.height);
        c.drawImage(b.canvas, f * b.frameW, 0, b.frameW, b.frameH, 0, 0, b.frameW, b.frameH);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [theme, name, fontReady, zoom]);
  return <canvas ref={ref} className={className} data-name-theme={theme} role="img" aria-label={label ?? name} style={{ imageRendering: "pixelated", maxWidth: "none" }} />;
}
