import { ARENA_BALL_RANGE, ARENA_BALL_START, DIR, arenaAngle, type DirId } from "@tomb/protocol";

// 12/3 눈싸움 배틀존 겨누기 (순수 — 화면·서버 없이 테스트한다). 각도는 protocol arenaAngle과 같다: 도, 0 = 오른쪽, 90 = 아래.
//  - PC F · 폰 [던지기]를 짧게 누르면 (12/4 마을 눈싸움과 같게): 걷는 쪽(멈춰 있으면 보는 쪽) ±45°(90° 부채꼴) 안에서 가장 가까운 살아 있는 상대를 겨눈다. 없으면 그 쪽 그대로
//  - 폰 [던지기]에서 끌면: 끈 쪽 (손가락이 데드존 안이면 아직 방향 없음 — 떼도 던지지 않는다)
//  - 마우스 겨누기는 없다 (12/4)

/** 자동 겨누기 부채꼴 (도, 보는 쪽 가운데로 양쪽 반씩) */
export const AIM_CONE_DEG = 90;
/** [던지기]에서 끌기 데드존 (화면 px) — 이보다 짧으면 방향이 없다 */
export const DRAG_DEAD_PX = 14;

export type AimTarget = { sid: number; x: number; y: number };

/** 보는 쪽 → 각도 */
export function facingAngle(dir: DirId): number {
  switch (dir) {
    case DIR.right:
      return 0;
    case DIR.left:
      return 180;
    case DIR.up:
      return 270;
    default:
      return 90;
  }
}

/** 마을 눈싸움(SnowFight.aim)과 같은 문턱: 이동 입력이 이보다 크면 걷는 쪽으로 던진다 */
export const MOVE_AIM_MIN = 0.3;

/** 이동 입력 → 던지는 각도 (멈춰 있으면 null — 보는 쪽을 쓴다). 대각선도 그대로 */
export function moveAngle(m: { ax: number; ay: number }): number | null {
  if (!Number.isFinite(m.ax) || !Number.isFinite(m.ay) || Math.hypot(m.ax, m.ay) <= MOVE_AIM_MIN) return null;
  return arenaAngle(m.ax, m.ay);
}

/** 각도 → 보는 쪽 (던지는 쪽으로 몸을 돌릴 때) */
export function dirOfAngle(a: number): DirId {
  const n = ((a % 360) + 360) % 360;
  if (n >= 315 || n < 45) return DIR.right;
  if (n < 135) return DIR.down;
  if (n < 225) return DIR.left;
  return DIR.up;
}

/** 두 각도 사이 (0..180) */
export function angleGap(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

/**
 * 자동 겨누기: (x,y)에서 dir 쪽 부채꼴(cone) 안의 가장 가까운 상대. 거리가 같으면 보는 쪽에 더 가까운 쪽, 그것도 같으면 sid가 작은 쪽.
 * 바로 위에 겹쳐 선 상대(거리 0)는 방향이 없어 건너뛴다. sid = 겨눈 상대 (없으면 null — 보는 쪽 그대로).
 * faceA = 걷는 쪽 각도 (moveAngle — 있으면 dir 대신 그 쪽이 부채꼴 가운데)
 */
export function autoAim(x: number, y: number, dir: DirId, enemies: readonly AimTarget[], cone = AIM_CONE_DEG, faceA: number | null = null): { a: number; sid: number | null } {
  const face = faceA ?? facingAngle(dir);
  let best: AimTarget | null = null;
  let bd = Infinity;
  let bg = Infinity;
  for (const e of enemies) {
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (!(d > 0.5)) continue;
    const g = angleGap(arenaAngle(dx, dy), face);
    if (g > cone / 2) continue;
    if (d < bd - 1e-6 || (Math.abs(d - bd) <= 1e-6 && (g < bg || (g === bg && best !== null && e.sid < best.sid)))) {
      best = e;
      bd = d;
      bg = g;
    }
  }
  return best ? { a: arenaAngle(best.x - x, best.y - y), sid: best.sid } : { a: face, sid: null };
}

/** [던지기]에서 끈 벡터 (화면 px) → 각도. 데드존 안이면 null */
export function dragAim(dx: number, dy: number, dead = DRAG_DEAD_PX): number | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < dead) return null;
  return arenaAngle(dx, dy);
}

/** 겨누기 점선 끝 (공이 가장 멀리 가는 곳 — 출발점 ARENA_BALL_START 포함) */
export function aimEnd(x: number, y: number, a: number, len = ARENA_BALL_RANGE): { x: number; y: number } {
  const r = (a * Math.PI) / 180;
  const d = ARENA_BALL_START + len;
  return { x: x + Math.cos(r) * d, y: y + Math.sin(r) * d };
}
