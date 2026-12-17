"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OPEN_SEA, OPEN_SEA_ISLANDS, OPEN_SEA_LANDS } from "@tomb/protocol";
import type { GameEvents } from "@/game/bridge";
import { estimateTextWidth, placeLabels, type LabelItem, type Rect } from "@/game/world/minimapLabels";
import { drawIsland, drawLand, drawMyBoat, drawRipples, drawSchool, drawShip, landLabelSpot, lighthouse, OPEN_SEA_BIG_LIGHT, OPEN_SEA_WATER } from "./openSeaMapDraw";
import styles from "../overlay/Minimap.module.css";

// 12/10 운영자 「먼바다에서도 맵 좀 크게 확대해서 볼 수 있는 것도 있어야 할 듯」: 먼바다 큰 지도 (Minimap MapPanel 안 — 마을·바닷가 큰 지도와 같은 창).
// 먼바다 전체 — 큰 땅 4곳(해안선 + 이름표) · 작은 섬 · 등대(등대섬 + 등대곶 큰 등대) · 내 어군(평범 금빛 / 큰 어군 크게 + 테) · 같은 채널 다른 배(산호색 + 이름표) · 내 배(흰 화살).
// 바탕(바다·땅·섬)은 한 번 굽고, 배·어군만 0.25초마다 (openSea:mini) 다시 그린다. 표시 크기는 화면 px 기준 (폰 화면 맞춤 카드에서도 작아지지 않게)

type Mini = NonNullable<GameEvents["openSea:mini"]>;

/** 지도 칸 (월드 12px = 1칸 — 먼바다 6144 × 4608) */
export const OPEN_SEA_BIG_K = 12;
export const OPEN_SEA_BIG_W = OPEN_SEA.w / OPEN_SEA_BIG_K;
export const OPEN_SEA_BIG_H = OPEN_SEA.h / OPEN_SEA_BIG_K;
const W = OPEN_SEA_BIG_W;
const H = OPEN_SEA_BIG_H;
/** 캔버스 해상도 배율 */
const SCALE = 4;

const to = (x: number, y: number) => ({ x: (x - OPEN_SEA.x0) / OPEN_SEA_BIG_K, y: (y - OPEN_SEA.y0) / OPEN_SEA_BIG_K });

/** 표시 크기 배율: 작은 지도에서 보던 크기쯤 (화면 px) — unit = 지도 1칸의 화면 px */
const markScale = (unit: number) => Math.min(1.8, Math.max(0.9, 1.1 / (unit || 1)));

let baseCache: { s: number; c: HTMLCanvasElement } | null = null;
/** 바탕 (바다·잔물결·큰 땅·섬·등대) — 표시 배율이 바뀔 때만 다시 굽는다 */
function base(s: number): HTMLCanvasElement {
  if (baseCache && baseCache.s === s) return baseCache.c;
  const c = document.createElement("canvas");
  c.width = W * SCALE;
  c.height = H * SCALE;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.fillStyle = OPEN_SEA_WATER;
    ctx.fillRect(0, 0, W, H);
    drawRipples(ctx, { x: OPEN_SEA.x0, y: OPEN_SEA.y0, w: OPEN_SEA.w, h: OPEN_SEA.h }, to, 192);
    for (const l of OPEN_SEA_LANDS) drawLand(ctx, l, to, 1.2);
    for (const i of OPEN_SEA_ISLANDS) {
      const p = to(i.x, i.y);
      drawIsland(ctx, p.x, p.y, i.v, s);
    }
    const lp = to(OPEN_SEA_BIG_LIGHT.x, OPEN_SEA_BIG_LIGHT.y);
    lighthouse(ctx, Math.round(lp.x), Math.round(lp.y), s * 1.8, true);
  }
  baseCache = { s, c };
  return c;
}

/** 이름표 글꼴 (작은 지도·큰 지도 이름표와 같은 갈무리11 11px) */
const LABEL_FONT = 11;
const LABEL_H = 15;
const LABEL_PAD_X = 4;
let measureCtx: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string): number {
  if (measureCtx === undefined) measureCtx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!measureCtx) return estimateTextWidth(text, LABEL_FONT);
  measureCtx.font = `${LABEL_FONT}px Galmuri11, "Apple SD Gothic Neo", sans-serif`;
  return Math.ceil(measureCtx.measureText(text).width);
}

/** 큰 땅 이름표 자리 (월드 — 한 번만) */
const LAND_SPOTS = OPEN_SEA_LANDS.map((l) => ({ id: l.id, name: l.name, ...landLabelSpot(l) }));

export default function OpenSeaBig({ data }: { data: Mini }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // 글꼴이 늦게 들어오면 폭을 다시 잰다
  const [fontsTick, setFontsTick] = useState(0);
  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => live && setFontsTick((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);

  const unit = box.w / W;
  const s = Math.round(markScale(unit) * 10) / 10;

  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base(s), 0, 0);
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    for (const g of data.g) {
      const p = to(g.x, g.y);
      drawSchool(ctx, p.x, p.y, g.big, false, s);
    }
    for (const sh of data.ships) {
      const p = to(sh.x, sh.y);
      drawShip(ctx, p.x, p.y, sh.f ?? 1, false, s * 1.2, sh.dg === true);
    }
    const b = to(data.boat.x, data.boat.y);
    drawMyBoat(ctx, b.x, b.y, data.boat.f, s * (data.boat.dg ? 0.9 : 1.2));
  }, [data, s]);

  // 이름표 (큰 땅 이름 · 다른 배 이름) — 화면 px로 자리를 고른다. 내 배·어군·등대·섬은 되도록 안 덮는다
  const shipKey = data.ships.map((sh) => `${sh.nm ?? ""}@${Math.round(sh.x / 24)},${Math.round(sh.y / 24)}`).join("|");
  const me = { x: Math.round(data.boat.x / 24), y: Math.round(data.boat.y / 24) };
  const placed = useMemo(() => {
    if (!box.w || !box.h) return [];
    const px = (x: number, y: number) => {
      const p = to(x, y);
      return { x: p.x * unit, y: p.y * unit };
    };
    const items: (LabelItem & { text: string; kind: "land" | "ship" })[] = [];
    for (const l of LAND_SPOTS) {
      const p = px(l.x, l.y);
      items.push({ id: `land:${l.id}`, x: p.x, y: p.y, w: textWidth(l.name) + LABEL_PAD_X * 2, h: LABEL_H, g: 0, pri: 0, on: true, text: l.name, kind: "land" });
    }
    data.ships.forEach((sh, i) => {
      const p = px(sh.x, sh.y);
      const text = sh.nm || (sh.dg ? "쪽배" : "요트");
      items.push({ id: `ship:${i}`, x: p.x, y: p.y, w: textWidth(text) + LABEL_PAD_X * 2, h: LABEL_H, g: Math.max(5, Math.round(5 * s * unit)), pri: 1 + i, text, kind: "ship" });
    });
    // 내 배는 어떤 이름표도 안 덮는다 (막힌 칸), 어군·섬·등대는 되도록
    const mb = px(data.boat.x, data.boat.y);
    const mr = 6 * s * unit + 2;
    const obstacles: Rect[] = [{ x: mb.x - mr, y: mb.y - mr, w: mr * 2, h: mr * 2 }];
    const soft: Rect[] = [];
    const sq = (x: number, y: number, r: number) => soft.push({ x: x - r, y: y - r, w: r * 2, h: r * 2 });
    for (const g of data.g) {
      const p = px(g.x, g.y);
      sq(p.x, p.y, (g.big ? 4.5 : 3.5) * s * unit);
    }
    for (const i of OPEN_SEA_ISLANDS) {
      const p = px(i.x, i.y);
      soft.push({ x: p.x - 4 * s * unit, y: p.y - 7 * s * unit, w: 8 * s * unit, h: 8 * s * unit });
    }
    const lp = px(OPEN_SEA_BIG_LIGHT.x, OPEN_SEA_BIG_LIGHT.y);
    soft.push({ x: lp.x - 3 * s * unit, y: lp.y - 14 * s * unit, w: 9 * s * unit, h: 14 * s * unit });
    const text = new Map(items.map((it) => [it.id, { text: it.text, kind: it.kind }]));
    return placeLabels(items, box.w, box.h, obstacles, 2, soft).map((p) => ({ ...p, ...text.get(p.id)! }));
    // 배·내 배는 24px 칸이 바뀔 때만 다시 고른다 (이름표가 춤추지 않게) · fontsTick: 글꼴이 들어오면 다시 잰다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.w, box.h, shipKey, me.x, me.y, fontsTick, s]);

  return (
    <div ref={boxRef} className={styles.seaBig}>
      <canvas ref={ref} className={styles.bigMap} width={W * SCALE} height={H * SCALE} role="img" aria-label="먼바다 큰 지도 (흰 화살이 내 배, 산호색 점이 다른 요트, 하늘색 작은 점이 쪽배, 금빛 점이 어군)" />
      <div className={styles.labels} aria-hidden="true">
        {placed.map((p) => (
          <span key={p.id} className={styles.label} data-group={p.kind} style={{ left: p.left, top: p.top }}>
            {p.text}
          </span>
        ))}
      </div>
    </div>
  );
}
