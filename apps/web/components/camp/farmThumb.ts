import { SEA_FARM_PENS } from "@tomb/protocol";
import { farmArt, type FarmArt } from "@/game/sea/farm/seaFarmArt";
import { makeCanvas } from "@/game/sprites/pixel";
import type { MapConcept } from "@/lib/mapConcept";

// 12/9 양식장 창구 카드 그림: 바닷가 맵이 양식장을 그리는 그림 코드(game/sea/farm/seaFarmArt farmArt)의 판 층에서 그 가두리 칸만 잘라 1배로 굽는다
// (좌대 카드 ./raftThumb와 같은 크기 규칙 — CSS가 정수 배율로만 키운다). 바탕은 앞바다 물빛.

const WATER = { base: "#2a6a8e", deep: "#235a7a", hi: "#3e82a6" } as const;
/** 칸 둘레로 더 보여 줄 판 (부잔교·세로 테 조금) */
const PAD_X = 6;
const PAD_TOP = 8;
const PAD_BOT = 4;

const arts = new Map<MapConcept, FarmArt>();
const cache = new Map<string, HTMLCanvasElement>();

/** 양식장 n번 칸 그림 (1배, 판마다 따로 — 눈·전구까지 맵과 같다) */
export function farmThumbCanvas(n: number, concept: MapConcept): HTMLCanvasElement | null {
  const key = `${n}:${concept}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = SEA_FARM_PENS.find((q) => q.n === n);
  if (!p || typeof document === "undefined") return null;
  let art = arts.get(concept);
  if (!art) arts.set(concept, (art = farmArt(concept)));
  const x0 = p.x0 - PAD_X;
  const y0 = p.y0 - PAD_TOP;
  const w = p.x1 - p.x0 + 1 + PAD_X * 2;
  const h = p.y1 - p.y0 + 1 + PAD_TOP + PAD_BOT;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = WATER.base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const a = ((n * 131 + i * 977) % 1009) / 1009;
    const b = ((n * 71 + i * 613) % 997) / 997;
    ctx.fillStyle = i % 3 ? WATER.deep : WATER.hi;
    ctx.fillRect(Math.floor(a * (w - 4)), Math.floor(b * h), 2 + (i % 3), 1);
  }
  // 판 층 (판·그물·발판) 잘라 얹기 — 그림 칸 값 0xRRGGBBAA
  const img = ctx.getImageData(0, 0, w, h);
  const F = art.floor;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = F.get(x0 + x, y0 + y);
      const a = (v & 255) / 255;
      if (a <= 0) continue;
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(((v >>> 24) & 255) * a + img.data[i] * (1 - a));
      img.data[i + 1] = Math.round(((v >>> 16) & 255) * a + img.data[i + 1] * (1 - a));
      img.data[i + 2] = Math.round(((v >>> 8) & 255) * a + img.data[i + 2] * (1 - a));
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  cache.set(key, canvas);
  return canvas;
}
