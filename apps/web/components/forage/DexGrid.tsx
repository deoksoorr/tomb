"use client";

import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import fs from "./forage.module.css";

// 12/9 도감 칸 목록 (물고기·곤충·약초·광석 등 · 몬스터 · 별자리 · 요리가 같이 쓴다):
// 고른 칸의 자세히 상자를 목록 맨 아래가 아니라 「고른 칸이 있는 줄 바로 아래」에 전체 폭으로 끼운다.
// 한 줄 칸 수는 화면 폭에 따라 바뀌니(auto-fill) 그려진 격자의 실제 열 수를 재서 줄 끝을 찾는다 (창 크기가 바뀌면 다시 잰다).
// 다른 칸을 누르면 그 줄 아래로 옮겨 가고, 위쪽 상자가 닫혀 칸이 밀려 올라가면 그만큼 스크롤을 맞춰 누른 칸이 제자리에 있게 한다.
// 상자가 창 아래로 넘치면 누른 칸이 위로 빠지지 않는 만큼만 살짝 내린다.

/** 세로로 스크롤되는 가장 가까운 조상 (없으면 문서) */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

/** 창(스크롤 칸) 안에서 보이는 위·아래 (문서 스크롤이면 화면) */
function viewOf(sc: HTMLElement): { top: number; bottom: number } {
  if (sc === document.scrollingElement) return { top: 0, bottom: window.innerHeight };
  const r = sc.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom };
}

export default function DexGrid({
  sel,
  detail,
  children,
}: {
  /** 이 격자에서 고른 칸의 차례 (없으면 -1) */
  sel: number;
  /** 고른 칸의 자세히 상자 (sel이 -1이면 무시) */
  detail: ReactNode;
  /** 칸 (칸 하나 = DOM 요소 하나) */
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [cols, setCols] = useState(0);
  // 누른 칸과 누르기 전 화면 위치 (위쪽 상자가 닫히며 칸이 밀리면 맞추려고)
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const t = getComputedStyle(el).gridTemplateColumns;
      setCols(t && t !== "none" ? t.split(" ").filter(Boolean).length : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cells = Children.toArray(children);
  const open = sel >= 0 && sel < cells.length && detail != null;
  // 고른 칸이 있는 줄의 마지막 칸 (열 수를 아직 못 쟀으면 맨 끝)
  const rowEnd = !open ? -1 : cols > 0 ? Math.min(cells.length - 1, Math.floor(sel / cols) * cols + cols - 1) : cells.length - 1;

  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a || !open || !a.el.isConnected) return;
    const sc = scrollParent(a.el);
    if (!sc) return;
    // 1) 위쪽 상자가 닫혀 밀린 만큼 그대로 (그리기 전이라 튀지 않는다)
    const shift = a.el.getBoundingClientRect().top - a.top;
    if (Math.abs(shift) >= 1) sc.scrollTop += shift;
    // 2) 상자가 아래로 넘치면 누른 칸이 위로 빠지지 않는 만큼만 내린다
    const box = boxRef.current;
    if (!box) return;
    const v = viewOf(sc);
    // 아래 여백은 창 본문 맨 아래 흐림(Dialog.module.css .body[data-more]::after 36px)에 가리지 않을 만큼
    const padTop = 8;
    const padBottom = 40;
    const c = a.el.getBoundingClientRect();
    const d = box.getBoundingClientRect();
    let dy = 0;
    if (c.top < v.top + padTop) dy = c.top - (v.top + padTop);
    else if (d.bottom > v.bottom - padBottom) dy = Math.min(d.bottom - (v.bottom - padBottom), c.top - (v.top + padTop));
    if (dy !== 0) {
      const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      sc.scrollBy({ top: dy, behavior: still ? "auto" : "smooth" });
    }
  }, [sel, open]);

  const out: ReactNode[] = [];
  cells.forEach((cell, i) => {
    out.push(cell);
    if (i === rowEnd)
      out.push(
        <div key="__dex-detail" ref={boxRef} className={fs.gridDetail}>
          {detail}
        </div>,
      );
  });

  return (
    <div
      ref={ref}
      className={fs.grid}
      onClickCapture={(e) => {
        const b = (e.target as HTMLElement).closest("button");
        if (b && b.parentElement === ref.current) anchor.current = { el: b, top: b.getBoundingClientRect().top };
      }}
    >
      {out}
    </div>
  );
}
