"use client";

import { useEffect, useRef } from "react";
import { OPEN_SEA_LANDS } from "@tomb/protocol";
import type { GameEvents } from "@/game/bridge";
import { drawIsland, drawLand, drawMyBoat, drawRipples, drawSchool, drawShip, OPEN_SEA_WATER } from "./openSeaMapDraw";

// 12/10 요트 2차 먼바다 작은 지도 (components/overlay/Minimap이 먼바다에 있는 동안 바닷가 지도 대신 그린다).
// 배 둘레 칸(OpenSeaView MINI_WIN) — 짙은 바다 · 섬(갈래마다 작은 표시) · 어군 금빛 점(큰 어군은 크게 + 테) · 같은 채널 다른 먼바다 요트(산호색 점 — 12/10 같은 바다) · 내 배(흰 화살).
// 12/10 그리기는 큰 지도(OpenSeaBig)와 같이 쓴다 (openSeaMapDraw). 누르면 큰 지도 (onOpen)

type Mini = NonNullable<GameEvents["openSea:mini"]>;

const W = 260;
const H = 150;
const SCALE = 3;

export default function OpenSeaMini({ data, onOpen }: { data: Mini; onOpen?: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    const k = W / data.win.w;
    const ky = H / data.win.h;
    const to = (x: number, y: number) => ({ x: (x - data.win.x) * k, y: (y - data.win.y) * ky });
    ctx.fillStyle = OPEN_SEA_WATER;
    ctx.fillRect(0, 0, W, H);
    drawRipples(ctx, data.win, to);
    const wx1 = data.win.x + data.win.w;
    const wy1 = data.win.y + data.win.h;
    for (const l of OPEN_SEA_LANDS) {
      if (l.box.x > wx1 || l.box.x + l.box.w < data.win.x || l.box.y > wy1 || l.box.y + l.box.h < data.win.y) continue;
      drawLand(ctx, l, to);
    }
    for (const i of data.isl) {
      const p = to(i.x, i.y);
      drawIsland(ctx, p.x, p.y, i.v ?? 0);
    }
    // 다른 배: 칸 밖이면 가장자리에 작게 (방향만)
    for (const s of data.ships) {
      let p = to(s.x, s.y);
      const out = s.out === true || p.x < 3 || p.x > W - 3 || p.y < 3 || p.y > H - 3;
      if (out) p = { x: Math.min(W - 4, Math.max(4, p.x)), y: Math.min(H - 4, Math.max(4, p.y)) };
      drawShip(ctx, p.x, p.y, s.f ?? 1, out, 1, s.dg === true);
    }
    // 어군: 칸 밖이면 가장자리에 (방향만)
    for (const g of data.g) {
      let p = to(g.x, g.y);
      const out = p.x < 3 || p.x > W - 3 || p.y < 3 || p.y > H - 3;
      if (out) p = { x: Math.min(W - 3, Math.max(3, p.x)), y: Math.min(H - 3, Math.max(3, p.y)) };
      drawSchool(ctx, p.x, p.y, g.big, out);
    }
    const b = to(data.boat.x, data.boat.y);
    drawMyBoat(ctx, b.x, b.y, data.boat.f, data.boat.dg ? 0.75 : 1);
  }, [data]);
  return (
    <canvas
      ref={ref}
      width={W * SCALE}
      height={H * SCALE}
      style={{ display: "block", width: "100%", aspectRatio: `${W} / ${H}`, imageRendering: "auto", cursor: onOpen ? "zoom-in" : undefined, pointerEvents: onOpen ? "auto" : undefined }}
      onClick={onOpen}
      role="img"
      aria-label="먼바다 지도 (흰 화살이 내 배, 산호색 점이 다른 요트, 하늘색 작은 점이 쪽배, 금빛 점이 어군)"
    />
  );
}
