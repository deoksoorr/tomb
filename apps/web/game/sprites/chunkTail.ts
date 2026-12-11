// 12/11 운영자 「바닷가 맵이 간헐적으로 갈라져 보임」: 백사장을 세로로 가르는 1px 검은 줄 (x = 1536, 바닷가 바닥 덩어리 2·3 경계).
// 원인: 맵 끝 덩어리(바닷가 x 1536~, 캠핑장 x 1024~·y 512~)는 512×512 텍스처 중 맵 안쪽만 그리고 나머지는 투명으로 비워 둔다.
//  경계 바로 오른쪽(아래) 픽셀은 텍스처 좌표가 0 언저리라, 기기가 가장자리를 붙잡지 않고(REPEAT처럼) 반대쪽 끝 칸을 집으면
//  그 칸이 투명이라 바닥이 비고 게임 배경색(#141519)이 줄로 드러난다 (소수 줌에서 경계가 픽셀 가운데를 지날 때만 → 간헐적).
//  이 맥(Chrome·WebKit Metal)에서는 CLAMP_TO_EDGE가 지켜져 안 보이고, 가장자리를 REPEAT로 바꾸면 운영자 화면과 똑같은 줄이 난다.
// → 맵 밖 빈 칸을 채워 텍스처에 투명한 칸이 없게 한다. 맨 끝 열(행)은 첫 열(행)을 복사해 반대쪽을 집어도 경계 픽셀과 같은 색,
//   그 사이는 맵 끝 열(행)을 이어 붙인다 (맵 밖이라 화면에는 안 나온다 — 바닷가 아래는 먼바다 그림이 덮는다).

/**
 * size×size RGBA 덩어리에서 맵 안쪽(왼쪽 위 w×h)만 그려졌을 때 나머지를 채운다 (제자리).
 * w·h가 size 이상이면 그대로. 0 이하면(맵 밖 덩어리) 그대로.
 */
export function fillChunkTail(out: Uint8ClampedArray, size: number, w: number, h: number): void {
  if (w <= 0 || h <= 0 || (w >= size && h >= size)) return;
  const row = size * 4;
  const rows = Math.min(h, size);
  if (w < size) {
    for (let y = 0; y < rows; y++) {
      const o = y * row;
      const last = o + (w - 1) * 4;
      for (let x = w; x < size - 1; x++) out.copyWithin(o + x * 4, last, last + 4);
      out.copyWithin(o + (size - 1) * 4, o, o + 4);
    }
  }
  if (h < size) {
    for (let y = h; y < size - 1; y++) out.copyWithin(y * row, (h - 1) * row, h * row);
    out.copyWithin((size - 1) * row, 0, row);
  }
}
