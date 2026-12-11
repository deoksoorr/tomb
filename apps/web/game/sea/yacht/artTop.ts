import * as Phaser from "phaser";

// 2026-12-10 3차 QA: 그림 맨 위 불투명 줄 (먼바다 다른 배 이름표를 배 그림 바로 위에 — 그림 상자 위 끝은 빈 칸이 많아 90px쯤 허공에 떴다).
// 텍스처(그 장면 그림 조각)마다 첫 불투명 줄을 한 번만 세어 둔다 (캔버스 텍스처만 — 아니면 상자 위 끝).

const rows = new Map<string, number>();

/** 그 그림 조각의 첫 불투명 줄 (없으면 -1) */
function firstRow(im: Phaser.GameObjects.Image): number {
  const f = im.frame;
  const key = `${im.texture.key}#${f.name}`;
  let r = rows.get(key);
  if (r !== undefined) return r;
  r = 0;
  const src = f.source.image as unknown;
  if (typeof HTMLCanvasElement !== "undefined" && src instanceof HTMLCanvasElement && f.cutWidth > 0 && f.cutHeight > 0) {
    const d = src.getContext("2d")?.getImageData(f.cutX, f.cutY, f.cutWidth, f.cutHeight).data;
    r = -1;
    if (d)
      for (let y = 0; y < f.cutHeight && r < 0; y++)
        for (let x = 0; x < f.cutWidth; x++)
          if (d[(y * f.cutWidth + x) * 4 + 3] > 40) {
            r = y;
            break;
          }
  }
  rows.set(key, r);
  return r;
}

/** 보이는 그림들 중 가장 위 불투명 점의 월드 y (없으면 null) */
export function artTopOf(imgs: Iterable<Phaser.GameObjects.Image>): number | null {
  let top: number | null = null;
  for (const im of imgs) {
    if (!im.visible || im.alpha < 0.05 || im.texture.key === "__DEFAULT" || im.texture.key === "__MISSING") continue;
    const r = firstRow(im);
    if (r < 0) continue;
    const y = im.y - im.displayOriginY * im.scaleY + r * im.scaleY;
    if (top === null || y < top) top = y;
  }
  return top;
}
