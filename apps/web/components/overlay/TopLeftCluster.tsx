"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toUi } from "@/lib/uiScale";
import styles from "./TopLeftCluster.module.css";

/**
 * 11/22 터치 화면(폰·태블릿) 왼쪽 위 칩 묶음. 12/01 운영자 「상단 레이아웃이 깔끔해야 한다」 → 칩 줄 하나로:
 *  - 위 가장자리 바 바로 아래 한 줄(칩 높이 --strip-h). 12/7 넘치면 다음 줄로 내려 다 보인다 (예전 가로 스크롤은 오른쪽 칩이 흐려 잘려 보였다)
 *  - 칩 순서: 12/5 자동 낚시/채집(맨 앞 — [끄기]가 늘 보이게) · 12/3 눈싸움 점수(경기 중) · 소식 · 할 일 · +10P · 2배 · 긴급 · 냄비 · 물때 · 과자
 *  - 칩을 누르면 펼치는 것(소식 목록·긴급 막대·냄비 목록)은 칩 줄 바로 아래 한 칸(pop)에 하나만 (TopLeftPop, useTopPop)
 *  - 칩은 각자 자리에서 그리고(상태·동작 그대로), 이 상자로 포털만 한다. 데스크톱은 상자가 없어 예전 자리 그대로
 *  - 상자 맨 아래 y를 --tl-bottom(문서 루트)으로 알린다 → 그 아래 놓이는 것이 칩을 가리지 않는다
 */

/** 12/7 cook = 요리 재료 알림 (알림이 있는 5초 동안만 — components/cook/CookAlertChip) */
/** 12/9 yacht = 요트 갑판 위 칩 (components/yacht/YachtChip — 탄 동안만) */
/** 12/11 cookgo = 요리 자리로 걷는 중 (components/cook/CookWalkHint — 걷는 동안만) */
export type TopLeftKind = "news" | "retain" | "stay" | "event" | "urgent" | "fish" | "food" | "tide" | "snack" | "arena" | "bless" | "cook" | "cookgo" | "yacht";
type Slots = { strip: HTMLElement | null; pop: HTMLElement | null };

const SlotContext = createContext<Slots | null>(null);

/** GameShell: 터치 화면이면 묶음 상자 자리(on), 아니면 null (칩은 제자리에 그린다) */
export function useTopLeftSlots(on: boolean) {
  const [strip, setStrip] = useState<HTMLElement | null>(null);
  const [pop, setPop] = useState<HTMLElement | null>(null);
  const value = useMemo<Slots | null>(() => (on ? { strip, pop } : null), [on, strip, pop]);
  return { value, setStrip, setPop };
}

export const TopLeftProvider = SlotContext.Provider;

/** 칩 줄이 있는 화면(터치)인지 — 칩 줄로 옮긴 것들이 예전 자리 그림을 그리지 않게 */
export function useTopLeftOn(): boolean {
  return useContext(SlotContext) !== null;
}

/**
 * 칩 하나를 칩 줄로 보낸다 (터치). 상자가 없으면(데스크톱) 그대로 제자리에.
 * overlay: 예전에 월드 HUD(.overlay) 안에 있던 칩 — 집·사냥터·탈것·바라보기 중엔 숨고 불멍 중엔 흐리게 (예전 그대로)
 */
export function TopLeftItem({ kind, overlay, children }: { kind: TopLeftKind; overlay?: boolean; children: ReactNode }) {
  const slots = useContext(SlotContext);
  if (!slots) return <>{children}</>;
  const el = slots.strip;
  // 상자가 막 붙는 첫 그림에서는 그리지 않는다 (예전 고정 자리에 한 번 번쩍이지 않게)
  if (!el) return null;
  return createPortal(
    <div className={styles.item} data-tl={kind} data-overlay={overlay || undefined}>
      {children}
    </div>,
    el,
  );
}

/** 칩을 눌러 펼친 것: 칩 줄 바로 아래 한 칸 (터치). 데스크톱은 제자리 */
export function TopLeftPop({ kind, children }: { kind: TopLeftKind; children: ReactNode }) {
  const slots = useContext(SlotContext);
  if (!slots) return <>{children}</>;
  if (!slots.pop) return null;
  return createPortal(
    <div className={styles.popItem} data-tl-pop={kind}>
      {children}
    </div>,
    slots.pop,
  );
}

// ── 펼친 칸은 한 번에 하나 (다른 칩을 누르면 앞의 것은 접힌다) ──
let popOpen: TopLeftKind | null = null;
const popListeners = new Set<() => void>();
function setPopOpen(k: TopLeftKind | null) {
  if (popOpen === k) return;
  popOpen = k;
  popListeners.forEach((fn) => fn());
}
const subscribePop = (fn: () => void) => {
  popListeners.add(fn);
  return () => popListeners.delete(fn);
};

/** 12/01 위 줄 안에 칩 줄을 둘 때: 단추와의 간격, 칩 줄 높이(칩 34 + 빨간 점 자리 4). 12/7 칩이 다 안 들어가면 둘째 줄 */
const INLINE_GAP = 8;
const INLINE_STRIP_H = 38;
function clearInline(box: HTMLElement) {
  if (!box.hasAttribute("data-inline")) return;
  box.removeAttribute("data-inline");
  box.style.removeProperty("left");
  box.style.removeProperty("width");
  box.style.removeProperty("top");
  box.style.removeProperty("--pop-max");
}

/** 칩 줄 펼친 칸: [이 칩이 펼쳤는지, 펼치기/접기]. 다른 칩이 펼치면 저절로 접힌다 */
export function useTopPop(kind: TopLeftKind): [boolean, (open: boolean) => void] {
  const cur = useSyncExternalStore(subscribePop, () => popOpen, () => null);
  return [cur === kind, (open: boolean) => setPopOpen(open ? kind : popOpen === kind ? null : popOpen)];
}

/** 터치 화면 칩 줄 (위 가장자리 바 바로 아래). hide·dim은 월드 HUD가 숨거나 흐려지는 때 (overlay 칩에만) */
export function TopLeftCluster({ setStrip, setPop, hide, dim }: { setStrip: (el: HTMLElement | null) => void; setPop: (el: HTMLElement | null) => void; hide: boolean; dim: boolean }) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  // 위 줄 안에 둘 때 자리(left·top·width)를 직접 단다 (상태 값 대신 ref로 — React 규칙)
  const boxRef = useRef<HTMLDivElement | null>(null);
  const open = useSyncExternalStore(subscribePop, () => popOpen, () => null);
  useEffect(() => {
    if (!box) return;
    const root = document.documentElement;
    const put = () => {
      const r = box.getBoundingClientRect();
      if (r.height > 0) root.style.setProperty("--tl-bottom", `${Math.ceil(toUi(r.bottom))}px`);
      else root.style.removeProperty("--tl-bottom");
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(box);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--tl-bottom");
    };
  }, [box]);
  // 칩 줄이 넘치면(옆으로 밀어 볼 칩이 더 있으면) 오른쪽 끝을 흐리게 — data-more
  const [strip, setStripEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!strip) return;
    let fish = false;
    const put = () => {
      // 12/5 자동 낚시·채집 칩이 새로 붙으면(맨 앞) 칩 줄을 처음으로 — 옆으로 밀어 둔 채면 [끄기]가 밖에 있다
      const hasFish = !!strip.querySelector('[data-tl="fish"]');
      if (hasFish && !fish && strip.scrollLeft > 0) strip.scrollTo({ left: 0 });
      fish = hasFish;
      const more = strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 2;
      if (more) strip.setAttribute("data-more", "");
      else strip.removeAttribute("data-more");
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(strip);
    const mo = new MutationObserver(put);
    mo.observe(strip, { childList: true, subtree: true, characterData: true });
    strip.addEventListener("scroll", put, { passive: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      strip.removeEventListener("scroll", put);
    };
  }, [strip]);
  // 12/01 운영자 「가운데 위가 너무 휑하다」: 위 줄에 자리가 있으면(가로 폰·태블릿·넓은 세로 폰) 칩 줄을 위 줄 안
  // 왼쪽 단추들([메뉴]·[설정]·[운영자]) 바로 오른쪽 ~ 채널 줄 왼쪽 빈칸에 둔다 (data-inline). 모자라면 예전처럼 위 줄 아래 둘째 줄.
  // 칩 줄은 그 칸 안에서 넘치면 옆으로 밀어 보고, 펼친 칸은 그 아래로 연다. [지도] 단추 자리는 그대로
  useEffect(() => {
    const el = boxRef.current;
    if (!box || !strip || !el) return;
    const root = document.documentElement;
    const place = () => {
      const left = document.querySelector("[data-touch-left]");
      const line = document.querySelector("[data-touch-line]");
      const a = left?.getBoundingClientRect();
      const b = line?.getBoundingClientRect();
      if (!a || !b || a.width <= 0 || b.width <= 0) return clearInline(el);
      const x0 = Math.ceil(toUi(a.right)) + INLINE_GAP;
      const x1 = Math.floor(toUi(b.left)) - INLINE_GAP;
      const slot = x1 - x0;
      // 12/7 칩이 다 들어갈 때만 위 줄에 (넘치면 위 줄 아래 둘째 줄 — 거기선 줄바꿈해 다 보인다). 아래 줄에선 줄바꿈해 있어
      // scrollWidth로는 한 줄 폭을 모른다 → 칩 폭 합 + 사이 간격 + 칩 줄 좌우 여백(빨간 점 자리)으로 잰다
      const cs = getComputedStyle(strip);
      const items = [...strip.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.offsetWidth > 0);
      const need = items.reduce((s, c) => s + c.offsetWidth, 0) + Math.max(0, items.length - 1) * (parseFloat(cs.columnGap) || 0) + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      if (slot < need) return clearInline(el);
      el.setAttribute("data-inline", "");
      el.style.left = `${x0}px`;
      el.style.width = `${slot}px`;
      el.style.top = `${Math.round(toUi(a.top + a.height / 2)) - Math.round(INLINE_STRIP_H / 2)}px`;
      // 펼친 칸 폭: 화면 오른쪽(작은 지도를 펼쳤으면 그 왼쪽)까지
      const mapLeft = document.querySelector("canvas[data-minimap]") ? parseFloat(getComputedStyle(root).getPropertyValue("--minimap-left")) : NaN;
      const right = Number.isFinite(mapLeft) ? mapLeft - INLINE_GAP : toUi(window.innerWidth) - 16;
      el.style.setProperty("--pop-max", `${Math.max(200, Math.floor(right - x0))}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    const left = document.querySelector("[data-touch-left]");
    const line = document.querySelector("[data-touch-line]");
    if (left) ro.observe(left);
    if (line) ro.observe(line);
    const mo = new MutationObserver(place);
    mo.observe(strip, { childList: true, subtree: true, characterData: true });
    // 작은 지도를 펼치고 접을 때(--minimap-left), 채널 줄이 다시 그려질 때
    const mr = new MutationObserver(place);
    mr.observe(root, { attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", place);
    const t = setInterval(place, 2_000);
    return () => {
      ro.disconnect();
      mo.disconnect();
      mr.disconnect();
      window.removeEventListener("resize", place);
      clearInterval(t);
      clearInline(el);
    };
  }, [box, strip]);
  // 펼친 칸 밖(칩 줄·펼친 칸이 아닌 곳)을 누르면 접는다
  useEffect(() => {
    if (!open || !box) return;
    const down = (e: PointerEvent) => {
      if (e.target instanceof Node && box.contains(e.target)) return;
      setPopOpen(null);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open, box]);
  return (
    <div
      ref={(el) => {
        boxRef.current = el;
        setBox(el);
      }}
      className={styles.cluster} data-hide={hide || undefined} data-dim={dim || undefined} data-top-clear="">
      <div
        ref={(el) => {
          setStrip(el);
          setStripEl(el);
        }}
        className={styles.strip}
      />
      <div ref={setPop} className={styles.pop} />
    </div>
  );
}
