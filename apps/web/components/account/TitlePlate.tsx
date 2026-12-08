"use client";

import { useEffect, useState } from "react";
import {
  drawPlate,
  toneTints,
  type PlateGrade,
  type PlateTone,
  type TextTone,
  type Tint4,
} from "@/lib/titlePlate";
import type { TitleFrame, TitleRare } from "@/lib/titles";

// 12/5 칭호 개편 v2: 칭호 창 판 그림 (머리 위 칭호와 같은 판 — lib/titlePlate — 에 글자까지 같이 그린 멈춘 그림).
// 글자는 게임 이름표처럼 Galmuri11 12px을 픽셀로 끊고(알파 128 이상) 둘레 8칸에 먹 외곽선, 글자마다 네 귀퉁이 색 (시안 text_layer와 같다).
// 그린 그림은 data URL로 기억해 두고(같은 칭호·등급이면 다시 그리지 않는다) <img>로 1:1 픽셀 그대로 보인다.

const FONT = '12px "Galmuri11", "Galmuri9", monospace';
const OUTLINE: readonly [number, number, number, number] = [10, 11, 16, 235];
export const GLYPH_H = 18;

type Glyph = { on: Uint8Array; ol: Uint8Array; w: number; adv: number };
const glyphs = new Map<string, Glyph>();
let scratch: CanvasRenderingContext2D | null = null;

function glyph(ch: string): Glyph {
  const hit = glyphs.get(ch);
  if (hit) return hit;
  scratch ??= document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  const s = scratch!;
  s.font = FONT;
  const adv = Math.max(1, Math.round(s.measureText(ch).width));
  const w = adv + 6;
  const h = GLYPH_H;
  s.canvas.width = Math.max(s.canvas.width, 64);
  s.canvas.height = Math.max(s.canvas.height, 32);
  s.clearRect(0, 0, s.canvas.width, s.canvas.height);
  s.font = FONT;
  s.textBaseline = "top";
  s.fillStyle = "#fff";
  if (ch !== " ") s.fillText(ch, 3, 2);
  const d = s.getImageData(0, 0, w, h).data;
  const on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) on[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
  const ol = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (on[y * w + x]) continue;
      let n = 0;
      for (let dy = -1; dy <= 1 && !n; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx;
          const Y = y + dy;
          if (
            (dx || dy) &&
            X >= 0 &&
            Y >= 0 &&
            X < w &&
            Y < h &&
            on[Y * w + X]
          ) {
            n = 1;
            break;
          }
        }
      ol[y * w + x] = n;
    }
  const g = { on, ol, w, adv };
  glyphs.set(ch, g);
  return g;
}

const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;

/** 글자 층 (RGBA float, 폭 = 진행 폭 합 + 6, 높이 18) · 잉크 위·아래 줄 */
export function textLayer(
  s: string,
  tints: readonly Tint4[],
): { a: Float32Array; W: number; i0: number; i1: number; ink: number } {
  const gs = [...s].map(glyph);
  const ink = gs.reduce((n, g) => n + g.adv, 0);
  const W = ink + 6;
  const H = GLYPH_H;
  const a = new Float32Array(W * H * 4);
  let x0 = 0;
  gs.forEach((g, i) => {
    const [tl, tr, bl, br] = tints[i] ?? tints[tints.length - 1];
    const TL = rgb(tl);
    const TR = rgb(tr);
    const BL = rgb(bl);
    const BR = rgb(br);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < g.w; x++) {
        const X = x0 + x;
        if (X >= W) continue;
        const o = (y * W + X) * 4;
        const k = y * g.w + x;
        if (g.ol[k] && a[o + 3] < 1) {
          a[o] = OUTLINE[0];
          a[o + 1] = OUTLINE[1];
          a[o + 2] = OUTLINE[2];
          a[o + 3] = OUTLINE[3];
        }
        if (g.on[k]) {
          const u = g.w > 1 ? x / (g.w - 1) : 0;
          const v = H > 1 ? y / (H - 1) : 0;
          for (let c = 0; c < 3; c++) {
            const top = TL[c] * (1 - u) + TR[c] * u;
            const bot = BL[c] * (1 - u) + BR[c] * u;
            a[o + c] = top * (1 - v) + bot * v;
          }
          a[o + 3] = 255;
        }
      }
    x0 += g.adv;
  });
  let i0 = H;
  let i1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (a[(y * W + x) * 4 + 3] > 0) {
        i0 = Math.min(i0, y);
        i1 = Math.max(i1, y);
      }
  return { a, W, i0, i1, ink };
}

/** 12/6 tone·text·crestTint·wings = 칭호 모습 (lib/titleLook — 없으면 등급 색) */
export type PlateSpec = {
  name: string;
  frame: TitleFrame;
  grade: PlateGrade;
  dex?: boolean;
  rare?: TitleRare | null;
  tone?: PlateTone;
  text?: TextTone;
  crestTint?: boolean;
  wings?: boolean;
};
type Drawn = { url: string; w: number; h: number };
const drawn = new Map<string, Drawn>();

/** 판 + 글자 멈춘 그림 (data URL). 글꼴이 아직 없으면 null */
export function plateImage(p: PlateSpec): Drawn | null {
  const key = `${p.name}|${p.frame}|${p.grade}|${p.dex ? 1 : 0}|${p.rare ?? "-"}|${p.tone ?? ""}|${p.text ?? ""}|${p.crestTint ? 1 : 0}|${p.wings ? 1 : 0}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  if (typeof document === "undefined" || !document.fonts?.check(FONT))
    return null;
  const tl = textLayer(
    p.name,
    toneTints(p.text ?? p.grade, [...p.name].length, 0, true),
  );
  const plate = drawPlate({
    frame: p.frame,
    grade: p.tone ?? p.grade,
    crestTint: p.crestTint,
    wings: p.wings,
    ink: tl.ink,
    dex: p.dex,
    rare: p.rare,
    still: true,
    pad: 2,
  });
  const cv = plate.canvas;
  // 글자 블릿 (시안: cx − W//2, cy − (i0 + i1)//2)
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
  // 빈 둘레를 잘라 낸다
  const bytes = cv.bytes();
  let x0 = cv.w;
  let y0 = cv.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < cv.h; y++)
    for (let x = 0; x < cv.w; x++)
      if (bytes[(y * cv.w + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    img.data.set(
      bytes.subarray(
        ((y + y0) * cv.w + x0) * 4,
        ((y + y0) * cv.w + x0 + w) * 4,
      ),
      y * w * 4,
    );
  ctx.putImageData(img, 0, 0);
  const out = { url: c.toDataURL("image/png"), w, h };
  drawn.set(key, out);
  return out;
}

/** 글꼴이 준비됐는지 (Galmuri11 — 준비되면 한 번 다시 그린다) */
export function useFontReady(): boolean {
  const [ready, setReady] = useState(
    () => typeof document !== "undefined" && !!document.fonts?.check(FONT),
  );
  useEffect(() => {
    if (ready || typeof document === "undefined" || !document.fonts) return;
    let alive = true;
    document.fonts
      .load(FONT)
      .then(() => alive && setReady(true))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready;
}

/** 칭호 판 그림 하나 (글꼴이 오기 전에는 이름 글자만) */
export default function TitlePlate({
  spec,
  className,
}: {
  spec: PlateSpec;
  className?: string;
}) {
  const ready = useFontReady();
  const im = ready ? plateImage(spec) : null;
  if (!im)
    return (
      <span className={className} data-plate-fallback>
        {spec.name}
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 그린 data URL 픽셀 그림 (next/image 최적화 대상 아님)
  return (
    <img
      className={className}
      src={im.url}
      width={im.w}
      height={im.h}
      alt={spec.name}
      draggable={false}
      style={{ imageRendering: "pixelated" }}
    />
  );
}
