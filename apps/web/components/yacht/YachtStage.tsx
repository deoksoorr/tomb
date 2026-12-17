"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { oceanCanvas } from "@/game/sea/marina/oceanTile";
import { prefersReducedMotion } from "@/game/config";
import { composeDressed, dressColors, dressWake, dressYacht, type DressInput, type Dressed } from "@/game/sea/yacht/yachtDress";
import { isDinghyArt } from "@/game/sea/yacht/yachtArt";
import { drawYachtFx, fxCanvas, visibleMask, yachtFxMasks, yachtFxParts, type YachtDyePart } from "@/game/sea/yacht/yachtDyeFx";
import type { YachtWakeId } from "@/game/sea/yacht/yachtShopArt";
import type { Grid } from "@/game/sprites/pixel";
import type { MapConcept } from "@/lib/mapConcept";
import { STAGE_H, STAGE_W, stageView, tryFurn, type StageFocus } from "./stageView";
import { yachtShopRow } from "@/lib/yacht/shopCatalog";

// 12/9 선박용품점 왼쪽 미리보기 = 내 요트 (맵 그림 그대로 — yachtDress). 입혀 보기: 가구는 내 갑판 빈 칸에 돌려 보며 놓아 보고,
// 깃발·무늬·이름판·조명·물살은 그 칸만 바꿔 끼운 모습. 밤(조명 탭)은 어둠 + 불빛 번짐 + lit 층. 깃발 펄럭임·물살은 몇 장면 돌린다.
// 화면 확대는 정수 배(2배 — 폰은 칸 폭에 맞춰), 보고 싶은 곳(focus) 가운데로 잘라 보여 준다.

export type { StageFocus } from "./stageView";

type Props = {
  yacht: DressInput;
  concept?: MapConcept;
  /** 입혀 볼 물건 (가구면 dir 방향으로 빈 칸에 놓아 본다) */
  tryOn?: { id: string; dir?: number; dye?: number } | null;
  night?: boolean;
  wake?: string | null;
  focus?: StageFocus;
  /** 이름판 글자 (배 이름) */
  name?: string;
  label: string;
  className?: string;
};

const W = STAGE_W;
const H = STAGE_H;

let ocean: HTMLCanvasElement | null = null;

function gridCanvas(g: Grid): HTMLCanvasElement {
  return g.toCanvas();
}

/** 가구 입혀 보기: 내 갑판에서 dir로 놓을 수 있는 첫 빈 칸 (고물 쪽부터) */
export default function YachtStage({ yacht, concept = "default", tryOn, night = false, wake, focus = "all", name, label, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => (f + 1) % 6), 360);
    return () => clearInterval(t);
  }, []);
  const deckKey = JSON.stringify(yacht.deck ?? []);
  const gearKey = JSON.stringify(yacht.gear ?? {});
  const tryRow = tryOn ? yachtShopRow(tryOn.id) : undefined;
  const tryKey = tryOn ? `${tryOn.id}|${tryOn.dir ?? 0}|${tryOn.dye ?? ""}` : "";
  // 장면마다 다시 그리는 건 깃발·조명 흐름 3장면만 (요트 그림은 같은 열쇠면 한 번)
  const frames = useMemo(() => {
    const out: { d: Dressed; furn: ReturnType<typeof tryFurn> }[] = [];
    for (let f = 0; f < 3; f++) {
      const d = dressYacht(yacht, { concept, frame: f, tryOn: tryOn && tryRow?.kind !== "furniture" ? { id: tryOn.id } : null });
      out.push({ d, furn: tryOn && tryRow?.kind === "furniture" ? tryFurn(d, yacht, tryOn.id, tryOn.dir ?? 0, concept, tryOn.dye) : null });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yacht.tier, yacht.design, yacht.hull, yacht.accent, deckKey, gearKey, concept, tryKey]);

  const pick = frames[frame % 3];
  // 12/14 선체·포인트 특수 색 (금빛 광택·반짝이·무지개·야광): 겹친 그림에서 보이는 칸만 가면으로 (가구·무늬·앞 난간이 덮은 칸은 빼고), 연출은 80ms마다
  const fxParts = useMemo(() => yachtFxParts(yacht.hull, isDinghyArt(yacht.design) ? null : yacht.accent), [yacht.hull, yacht.accent, yacht.design]);
  const [fxNow, setFxNow] = useState(0);
  useEffect(() => {
    if (!fxParts.length || prefersReducedMotion()) return;
    const t = setInterval(() => setFxNow(Date.now()), 80);
    return () => clearInterval(t);
  }, [fxParts.length]);
  // 겹친 그림·특수 색 장면은 깃발 3장면마다 한 번만 (장면이 돌 때마다 다시 굽지 않게)
  const comps = useMemo(
    () =>
      frames.map(({ d, furn }) => {
        const extra = furn ? [{ g: furn.g, x: furn.x, y: furn.y, depth: furn.fy + furn.lift }] : [];
        const img = composeDressed(d, extra);
        const cols = dressColors(yacht);
        const fx = fxParts.flatMap((f) => {
          const m = yachtFxMasks({ tier: yacht.tier, design: yacht.design, concept, ...cols }, f.part as YachtDyePart);
          const vis = visibleMask(img, (["hull", "rig", "front"] as const).flatMap((k) => (m[k] ? [{ layer: d.art[k], mask: m[k]! }] : [])));
          const c = vis ? fxCanvas(f, vis) : null;
          return c ? [c] : [];
        });
        return { canvas: img.toCanvas(), fx };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frames, fxParts, concept],
  );
  const comp = comps[frame % 3];
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const { d, furn } = pick;
    const a = d.art;
    const wk = wake ? dressWake(d, wake as YachtWakeId, frame % 2) : null;
    // 물살은 배 그림 칸(art) 밖(고물 뒤)으로 길게 나가서 배 그림과 합치면 잘린다 → 캔버스에 따로 먼저 그린다
    // 확대·자르기: 고른 물건이 다 들어오는 가장 큰 정수 배 (2배 → 안 되면 1배), 그 가운데 (stageView — 잘림 검사와 같은 함수)
    const { s, x0, y0 } = stageView(d, focus, furn, wk);
    ctx.imageSmoothingEnabled = false;
    ocean ??= oceanCanvas();
    const pat = ctx.createPattern(ocean, "repeat");
    ctx.save();
    ctx.fillStyle = pat ?? "#3a8cc0";
    const m64 = (v: number) => ((v % 64) + 64) % 64;
    ctx.translate(-m64(x0 * s), -m64(y0 * s));
    ctx.fillRect(0, 0, W + 128, H + 128);
    ctx.restore();
    if (concept !== "default") {
      ctx.fillStyle = "rgba(220,236,250,0.18)";
      ctx.fillRect(0, 0, W, H);
    }
    if (wk) ctx.drawImage(gridCanvas(wk.g), (wk.x - x0) * s, (wk.y - y0) * s, wk.g.w * s, wk.g.h * s);
    ctx.drawImage(comp.canvas, -x0 * s, -y0 * s, a.w * s, a.h * s);
    const still = prefersReducedMotion();
    const fxT = still ? 0 : fxNow || Date.now();
    // 야광은 밤 어둠 위에 (빛나 보이게), 나머지는 어둠 아래
    for (const f of comp.fx) if (f.fx.kind !== "n" || !night) drawYachtFx(ctx, f, -x0 * s, -y0 * s, s, fxT, still);
    const lights = [...d.lights, ...(furn?.lights ?? [])];
    if (night) {
      ctx.fillStyle = "rgba(10,16,44,0.62)";
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const l of lights) {
        const cx = (l.x - x0) * s + s / 2;
        const cy = (l.y - y0) * s + s / 2;
        const r = Math.max(6, l.r * 2.4) * s;
        const c = `${(l.c >> 16) & 255},${(l.c >> 8) & 255},${l.c & 255}`;
        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, `rgba(${c},0.5)`);
        gr.addColorStop(0.4, `rgba(${c},0.18)`);
        gr.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = gr;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      ctx.restore();
      ctx.drawImage(gridCanvas(d.lit), -x0 * s, -y0 * s, a.w * s, a.h * s);
      for (const f of comp.fx) if (f.fx.kind === "n") drawYachtFx(ctx, f, -x0 * s, -y0 * s, s, fxT, still);
      for (const [bx, by, c] of a.bulbs) {
        ctx.fillStyle = `#${c.toString(16).padStart(6, "0")}`;
        ctx.fillRect((bx - x0) * s, (by - y0) * s, s, s);
      }
    }
    // 이름판 글자 (게임 글자 — 뒤집히지 않는다)
    if (d.plate && name) {
      const p = d.plate;
      const tx = (p.x + p.text.x + p.text.w / 2 - x0) * s;
      const ty = (p.y + p.text.y + p.text.h / 2 - y0) * s + 1;
      ctx.font = `${Math.round(p.text.h * s * 0.92)}px "Galmuri9", "Galmuri11", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const col = `#${p.color.toString(16).padStart(6, "0")}`;
      if (night && p.glow !== undefined) {
        ctx.shadowColor = `#${p.glow.toString(16).padStart(6, "0")}`;
        ctx.shadowBlur = 6;
      }
      ctx.fillStyle = col;
      ctx.fillText(name.slice(0, 6), tx, ty, p.text.w * s);
      ctx.shadowBlur = 0;
    }
  }, [pick, comp, fxNow, frame, night, wake, focus, name, concept]);

  return <canvas ref={ref} width={W} height={H} className={className} role="img" aria-label={label} />;
}
