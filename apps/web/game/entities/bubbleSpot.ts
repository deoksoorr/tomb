// 12/6 말풍선 자리 고르기 (사냥 판): 머리 위 자리가 화면 위 HUD(체력 판·시간·버튼 — DOM)에 걸리면 캐릭터 옆(빈 쪽)으로 비킨다.
// 운영자 「모바일에서 사냥 중 내 말풍선이 체력바에 가려져 안 나온다 — 제일 위에, 아니면 캐릭터 옆에」.
// 좌표는 모두 월드 단위. 상자는 꼬리까지 포함, x는 가운데, bottom은 아래 끝.

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SpotIn {
  /** 말하는 사람 머리 위 x */
  anchorX: number;
  /** 이름표·칭호 묶음 윗선 (머리 위 말풍선의 아래 끝) */
  labelTop: number;
  /** 이름표·칭호·머리 위 막대의 반 너비 — 옆 말풍선이 이만큼 비켜 선다 */
  half: number;
  /** 머리 위 말풍선 (x는 화면 안으로 민 가운데) */
  up: { x: number; w: number; h: number };
  /** 옆 말풍선 크기 (줄을 짧게 다시 나눈 글 + 옆 꼬리) */
  side: { w: number; h: number };
  /** 카메라에 보이는 월드 범위 */
  view: Rect;
  /** 가리는 칸 (월드) */
  blocks: readonly Rect[];
  /** 띄울 간격 (월드) */
  gap: number;
}

export interface Spot {
  /** 0 = 머리 위, 1 = 오른쪽, -1 = 왼쪽 */
  side: -1 | 0 | 1;
  x: number;
  bottom: number;
}

/** 상자가 가리는 칸에 덮이는 넓이 + 화면 밖으로 나간 넓이 */
export function coverOf(r: Rect, blocks: readonly Rect[], view: Rect): number {
  let a = 0;
  for (const b of blocks) {
    const w = Math.min(r.x1, b.x1) - Math.max(r.x0, b.x0);
    const h = Math.min(r.y1, b.y1) - Math.max(r.y0, b.y0);
    if (w > 0 && h > 0) a += w * h;
  }
  const area = (r.x1 - r.x0) * (r.y1 - r.y0);
  const iw = Math.max(0, Math.min(r.x1, view.x1) - Math.max(r.x0, view.x0));
  const ih = Math.max(0, Math.min(r.y1, view.y1) - Math.max(r.y0, view.y0));
  return a + area - iw * ih;
}

const box = (x: number, bottom: number, w: number, h: number): Rect => ({ x0: x - w / 2, y0: bottom - h, x1: x + w / 2, y1: bottom });

export function pickBubbleSpot(i: SpotIn): Spot {
  const up: Spot = { side: 0, x: i.up.x, bottom: i.labelTop };
  const upCover = coverOf(box(up.x, up.bottom, i.up.w, i.up.h), i.blocks, i.view);
  if (upCover <= 0) return up;
  // 옆: 화면에서 자리가 더 넓은 쪽 먼저. 이름표 윗선 높이를 가운데로 두고, 위 칸에 걸리면 그 칸 아래로 내린다
  const { w, h } = i.side;
  const roomR = i.view.x1 - i.anchorX;
  const roomL = i.anchorX - i.view.x0;
  const order: (1 | -1)[] = roomR >= roomL ? [1, -1] : [-1, 1];
  let best = up;
  let bestCover = upCover;
  for (const d of order) {
    const x = i.anchorX + d * (i.half + i.gap + w / 2);
    let top = Math.max(i.labelTop - h / 2, i.view.y0 + i.gap);
    for (let k = 0; k < 4; k++) {
      let moved = false;
      for (const b of i.blocks) {
        const hit = b.x1 > x - w / 2 && b.x0 < x + w / 2 && b.y1 > top && b.y0 < top + h;
        // 말풍선 위쪽 절반에 걸린 칸만 아래로 피한다 (아래 칸까지 피하다 끝없이 내려가지 않게)
        if (hit && b.y0 <= top + h / 2) {
          top = b.y1 + i.gap;
          moved = true;
        }
      }
      if (!moved) break;
    }
    const s: Spot = { side: d, x, bottom: top + h };
    const c = coverOf(box(x, s.bottom, w, h), i.blocks, i.view);
    if (c <= 0) return s;
    if (c < bestCover) {
      best = s;
      bestCover = c;
    }
  }
  return best;
}
