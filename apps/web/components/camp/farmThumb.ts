import { SEA_FARM_PADS } from "@tomb/protocol";
import { FARM_ART_X0, FARM_ART_Y0, farmArt, type FarmArt, type G } from "@/game/sea/farm/seaFarmArt";
import { makeCanvas } from "@/game/sprites/pixel";
import type { MapConcept } from "@/lib/mapConcept";

// 12/9 양식장 창구 카드 그림: 바닷가 맵이 양식장을 그리는 그림 코드(game/sea/farm/seaFarmArt farmArt)의 판 층에서 그 좌대 둘레만 잘라 1배로 굽는다
// (좌대 카드 ./raftThumb와 같은 크기 규칙 — CSS가 정수 배율로만 키운다). 바탕은 가두리 물빛. 12/12 둥근 양식장 — 좌대 판(지름 66) + 파라솔·게이트 기둥

const WATER = { base: "#2a6a8e", deep: "#235a7a", hi: "#3e82a6" } as const;
/** 카드 크기 (12/9 가두리 칸 카드와 같은 102×72) */
const TW = 102;
const TH = 72;

const arts = new Map<MapConcept, FarmArt>();
const cache = new Map<string, HTMLCanvasElement>();

/** 양식장 n번 칸 그림 (1배, 판마다 따로 — 눈·전구까지 맵과 같다) */
export function farmThumbCanvas(n: number, concept: MapConcept): HTMLCanvasElement | null {
  const key = `${n}:${concept}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = SEA_FARM_PADS.find((q) => q.n === n);
  if (!p || typeof document === "undefined") return null;
  let art = arts.get(concept);
  if (!art) arts.set(concept, (art = farmArt(concept)));
  // 좌대 판 가운데에서 위로 조금 (파라솔이 들어오게)
  const wx0 = Math.round(p.pc.x - TW / 2);
  const wy0 = Math.round(p.pc.y - TH / 2 - 4);
  const w = TW;
  const h = TH;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = WATER.base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const a = ((n * 131 + i * 977) % 1009) / 1009;
    const b = ((n * 71 + i * 613) % 997) / 997;
    ctx.fillStyle = i % 3 ? WATER.deep : WATER.hi;
    ctx.fillRect(Math.floor(a * (w - 4)), Math.floor(b * h), 2 + (i % 3), 1);
  }
  // 판 층 + 그 둘레 물건(파라솔·랜턴·게이트 기둥) 잘라 얹기 — 그림 칸 값 0xRRGGBBAA
  const img = ctx.getImageData(0, 0, w, h);
  const put = (G0: G, gx: number, gy: number) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = G0.get(wx0 + x - gx, wy0 + y - gy);
        const al = (v & 255) / 255;
        if (al <= 0) continue;
        const i = (y * w + x) * 4;
        img.data[i] = Math.round(((v >>> 24) & 255) * al + img.data[i] * (1 - al));
        img.data[i + 1] = Math.round(((v >>> 16) & 255) * al + img.data[i + 1] * (1 - al));
        img.data[i + 2] = Math.round(((v >>> 8) & 255) * al + img.data[i + 2] * (1 - al));
        img.data[i + 3] = 255;
      }
  };
  put(art.floor, FARM_ART_X0, FARM_ART_Y0);
  for (const o of [...art.objs].sort((a, b) => a.depth - b.depth)) {
    if (o.lit || o.x > wx0 + w || o.y > wy0 + h || o.x + o.g.w < wx0 || o.y + o.g.h < wy0) continue;
    put(o.g, o.x, o.y);
  }
  ctx.putImageData(img, 0, 0);
  cache.set(key, canvas);
  return canvas;
}
