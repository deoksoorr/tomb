import type { Box } from "../logic/bounce";

// 12/10 운영자 「튜브·제트스키·카약이 요트랑 겹치면 안 된다」 — 요트 선체(물에 닿는 선체 그림 상자)에서 사람·놀거리를 밀어내기 (순수 — 시험은 yachtShove.test).
//  - 요트는 막지 않는다 (일부러 길을 막는 장난 방지): 선체가 다가오면 그 사람이 선체 밖 가장 가까운 물로 밀려난다.
//  - 배가 한 프레임 다가온 만큼(몇 px)은 바로 붙여 밀고, 더 멀면(가까운 쪽이 데크·바위라 다른 쪽으로 나가야 할 때) 빠르게 미끄러져 나간다 — 순간이동처럼 튀지 않게.
//  - 세게 튕기기(옛 「요트 무적 튕김」)는 없다. 헤엄·튜브·제트스키 모두 (12/16 카약은 뺐다), 내 화면(SeaRides·SeaScene shipPush)과 남의 화면(RemoteAvatar shove) 같은 규칙.

/** 헤엄치는 사람 그림 상자 (발 자리 기준 — 물 위로 나온 머리·어깨 폭 12px, 물에 잠긴 몸 6px) */
export const swimArtBox = (x: number, y: number): Box => ({ x: Math.round(x - 6), y: Math.round(y - 6), w: 12, h: 6 });

/** 이만큼 안은 한 프레임에 바로 (달리는 배가 한 프레임에 다가오는 거리 + 여유) */
export const YACHT_SHOVE_SNAP = 6;
/** 더 멀면 이 빠르기로 미끄러져 나간다 (px/s) */
export const YACHT_SHOVE_SPEED = 360;
/** 밖으로 나갈 자리를 찾는 간격 · 가장 멀리 (선체 가장자리 밖으로 — 데크·바위를 지나 물까지) */
const SEEK_STEP = 4;
const SEEK_REACH = 140;
/** 선체 가장자리에서 떼어 놓는 틈 */
const GAP = 1;

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * 발 자리 (x,y)의 몸 상자 me가 선체 상자(hulls)에 닿으면: 모든 선체 밖이고 ok(물)인 가장 가까운 발 자리 (d = 거리).
 * 안 닿으면 null. 갈 곳이 없으면(사방이 막힘) null — 그 자리에 둔다
 */
export function yachtShoveTarget(x: number, y: number, me: Box, hulls: readonly Box[], ok: (x: number, y: number) => boolean): { x: number; y: number; d: number } | null {
  const touching = hulls.filter((h) => overlaps(me, h));
  if (!touching.length) return null;
  const at = (px: number, py: number): Box => ({ x: me.x + (px - x), y: me.y + (py - y), w: me.w, h: me.h });
  let best: { x: number; y: number; d: number } | null = null;
  const free = (px: number, py: number) => !hulls.some((h) => overlaps(at(px, py), h)) && ok(px, py);
  for (const h of touching) {
    const exits: [number, number][] = [
      [h.x - GAP - (me.x + me.w), 0],
      [h.x + h.w + GAP - me.x, 0],
      [0, h.y - GAP - (me.y + me.h)],
      [0, h.y + h.h + GAP - me.y],
    ];
    for (const [dx, dy] of exits) {
      const ux = Math.sign(dx);
      const uy = Math.sign(dy);
      for (let k = 0; k <= SEEK_REACH; k += SEEK_STEP) {
        const px = x + dx + ux * k;
        const py = y + dy + uy * k;
        const d = Math.hypot(px - x, py - y);
        if (best && d >= best.d) break;
        if (free(px, py)) {
          best = { x: px, y: py, d };
          break;
        }
      }
    }
  }
  return best;
}

/** 한 프레임 밀어내기: m을 선체 밖으로 (가까우면 바로, 멀면 YACHT_SHOVE_SPEED로). 선체 쪽으로 가던 속도는 버린다. 밀었으면 true */
export function yachtShoveStep(
  m: { x: number; y: number; vx: number; vy: number },
  box: (x: number, y: number) => Box,
  hulls: readonly Box[],
  ok: (x: number, y: number) => boolean,
  dtMs: number,
): boolean {
  if (!hulls.length) return false;
  const t = yachtShoveTarget(m.x, m.y, box(m.x, m.y), hulls, ok);
  if (!t || t.d <= 0) return false;
  const nx = (t.x - m.x) / t.d;
  const ny = (t.y - m.y) / t.d;
  const max = Math.max(YACHT_SHOVE_SNAP, (YACHT_SHOVE_SPEED * Math.max(0, dtMs)) / 1000);
  const k = t.d <= max ? 1 : max / t.d;
  m.x += (t.x - m.x) * k;
  m.y += (t.y - m.y) * k;
  const vn = m.vx * nx + m.vy * ny;
  if (vn < 0) {
    m.vx -= vn * nx;
    m.vy -= vn * ny;
  }
  return true;
}

/**
 * 남의 화면에 그리는 자리 밀어내기 (다른 사람 헤엄·놀거리 — 그 사람 화면은 늦게 배를 봐서 받은 자리가 선체 안일 수 있다).
 * 받은 자리에서 떨어진 만큼(off)을 목표(선체 밖 자리 − 받은 자리, 안 닿으면 0)로 부드럽게 옮긴다
 */
export class ShoveOffset {
  x = 0;
  y = 0;
  /** target = 선체 밖 자리 − 받은 자리 (안 닿으면 0,0) */
  step(tx: number, ty: number, dtMs: number): void {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.01) {
      this.x = tx;
      this.y = ty;
      return;
    }
    const max = Math.max(YACHT_SHOVE_SNAP, (YACHT_SHOVE_SPEED * Math.max(0, Math.min(100, dtMs))) / 1000);
    const k = d <= max ? 1 : max / d;
    this.x += dx * k;
    this.y += dy * k;
  }
}

/**
 * 12/11 운영자 「배랑 박으면 튕겨 나가야지」: 밀어내기 한 프레임 + 내가 선체 쪽으로 들이받았는지 (밀린 쪽 축 nx·ny, 밀기 전 속도 vx·vy).
 * 배가 다가와 밀린 것(내 속도는 선체 쪽이 아님)도 밀린 쪽은 돌려주지만, 튕길지는 받는 쪽(Bounce.hit — 들이받던 속도)이 정한다. 안 밀렸으면 null
 */
export function yachtShoveHit(
  m: { x: number; y: number; vx: number; vy: number },
  box: (x: number, y: number) => Box,
  hulls: readonly Box[],
  ok: (x: number, y: number) => boolean,
  dtMs: number,
): { nx: number; ny: number; vx: number; vy: number } | null {
  const x0 = m.x;
  const y0 = m.y;
  const vx = m.vx;
  const vy = m.vy;
  if (!yachtShoveStep(m, box, hulls, ok, dtMs)) return null;
  const dx = m.x - x0;
  const dy = m.y - y0;
  return Math.abs(dx) >= Math.abs(dy) ? { nx: Math.sign(dx) || 0, ny: 0, vx, vy } : { nx: 0, ny: Math.sign(dy), vx, vy };
}
