"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import type { DeepZoneId } from "@/lib/deep/rules";
import { playDeep } from "../deepAudio";
import { INTROS } from "./index";
import type { Scene } from "./kit";
import { introDone, introSeen, markIntroSeen } from "./sync";
import s from "./intro.module.css";

// 12/6 달물결 심해 입장 연출 (행선지마다 다른 3~4초 픽셀 아트 장면 — game/deep/intro).
//  - 판 시작 응답을 기다리는 동안(running=false) 숨겨 둔 채로 장면 그림을 굽고, running이 되면 시계·소리를 같이 시작한다.
//  - 낮은 해상도 캔버스(짧은 변 약 170~340칸)를 정수 배로 키워 화면을 꽉 채운다 (넘치는 가장자리는 잘린다 — 검은 여백 없음).
//  - 두 번째부터는 탭/아무 키로 건너뛴다. 끝나거나 건너뛰면 introDone() → DeepHostScene이 판을 시작한다.

type Built = { W: number; H: number; scene: Scene };

export default function DeepIntro({ zone, title, sub, running, reduced }: { zone: DeepZoneId; title: string; sub: string; running: boolean; reduced: boolean }) {
  const def = INTROS[zone];
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const built = useRef<Built | null>(null);
  const [titleOn, setTitleOn] = useState(false);
  const [canSkip] = useState(() => introSeen(zone));

  // 장면 굽기 (크기가 바뀌면 다시)
  useEffect(() => {
    const el = box.current;
    const c = cv.current;
    if (!el || !c) return;
    let alive = true;
    let ready = false;
    const build = () => {
      if (!alive) return;
      ready = true;
      const r = el.getBoundingClientRect();
      // 12/6 숨긴 탭·창 크기 바뀌는 중 등으로 칸 크기가 0에 가까우면 굽기를 미룬다 (ResizeObserver가 제 크기에서 다시 부른다)
      if (!(r.width >= 32 && r.height >= 32)) return;
      const w = r.width;
      const h = r.height;
      const P = Math.max(1, Math.floor(Math.min(w, h) / 170));
      const W = Math.ceil(w / P);
      const H = Math.ceil(h / P);
      if (built.current && built.current.W === W && built.current.H === H) return;
      let scene: Scene;
      try {
        scene = def.make(W, H);
      } catch {
        return; // 못 구우면 지난 그림(없으면 검은 화면) 그대로 두고 시계만 돈다 (판 시작은 그대로)
      }
      c.width = W;
      c.height = H;
      c.style.width = `${W * P}px`;
      c.style.height = `${H * P}px`;
      c.style.left = `${Math.floor((w - W * P) / 2)}px`;
      c.style.top = `${Math.floor((h - H * P) / 2)}px`;
      built.current = { W, H, scene };
    };
    // 글자(Galmuri)가 들어간 그림이라 글꼴을 받은 뒤에 굽는다 (못 받아도 0.6초 뒤엔 굽는다)
    const fonts = typeof document !== "undefined" && document.fonts ? Promise.all([document.fonts.load("12px Galmuri11"), document.fonts.load("700 12px Galmuri11")]) : Promise.resolve();
    void Promise.race([fonts, new Promise((r) => setTimeout(r, 600))]).then(build, build);
    const ro = new ResizeObserver(() => {
      if (ready) build();
    });
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [def]);

  // 재생 (시계 · 소리 · 건너뛰기)
  useEffect(() => {
    if (!running) return;
    const c = cv.current;
    const x = c?.getContext("2d");
    if (!c || !x) {
      introDone();
      return;
    }
    const t0 = performance.now();
    const end = reduced ? 1.8 : def.dur;
    const timers = def.sounds.map(([at, ev]) => setTimeout(() => playDeep(ev), at * 1000));
    let raf = 0;
    let finished = false;
    let shown = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      markIntroSeen(zone);
      introDone();
    };
    const tick = (now: number) => {
      // 개발 서버에서만: window.__deepIntroHold = 초 → 그 장면에 멈춘다 (영상 한 장씩 찍기)
      const hold = process.env.NODE_ENV !== "production" ? (window as unknown as { __deepIntroHold?: number }).__deepIntroHold : undefined;
      const t = hold ?? (now - t0) / 1000;
      const b = built.current;
      if (b) {
        x.imageSmoothingEnabled = false;
        b.scene.draw(x, reduced ? def.still : Math.min(t, def.dur - 0.001));
      }
      const on = t >= (reduced ? 0.2 : def.titleAt);
      if (on !== shown) {
        shown = on;
        setTitleOn(on);
      }
      if (hold === undefined && t >= end) return finish();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const skip = (e: Event) => {
      if (!canSkip || performance.now() - t0 < 250) return;
      if (e instanceof KeyboardEvent && e.repeat) return;
      e.preventDefault();
      for (const tm of timers) clearTimeout(tm);
      finish();
    };
    window.addEventListener("keydown", skip);
    const el = box.current;
    el?.addEventListener("pointerdown", skip);
    return () => {
      cancelAnimationFrame(raf);
      for (const tm of timers) clearTimeout(tm);
      window.removeEventListener("keydown", skip);
      el?.removeEventListener("pointerdown", skip);
    };
  }, [running, def, reduced, zone, canSkip]);

  return (
    <div ref={box} className={cx(s.box, !running && s.wait)} data-zone={zone} role="status" aria-label={`${title} 들어가는 중`}>
      <canvas ref={cv} className={s.cv} aria-hidden="true" />
      <div className={cx(s.title, titleOn && s.on)}>
        <b>{title}</b>
        {sub && <span>{sub}</span>}
      </div>
      {canSkip && running && <p className={s.skip}>탭하거나 아무 키나 누르면 건너뛰어요</p>}
    </div>
  );
}
