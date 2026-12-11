import { stepYacht, type YachtDeckTier, type YachtDriveInput, type YachtFace, type YachtGeom, type YachtMotion, type YachtPose } from "@tomb/protocol";

// 12/10 운영자 운전 모습 규칙 (내가 모는 배 — 서버·남의 화면은 내가 보낸 자리·방향을 그대로 받는다):
//  - 「위나 아래로 가다가 ↖에서 ↗로 바꾸면 가는 방향만 바뀌어야 하는데 좌우가 바뀐다」: 앞·뒷모습인 동안(위·아래 성분이 있는 동안, 대각선 포함)은
//    그 모습 그대로 진행 방향만 바뀐다 — 뱃머리 좌우(f)도 뒤집지 않는다. 대각선에서 위·아래가 반대가 되면 앞 ↔ 뒤만 바뀐다.
//  - 옆모습 ↔ 앞·뒷모습 전환은 거의 순수한 좌·우(옆) 또는 위·아래(앞·뒤)를 누를 때만. 대각선은 「지금 모습 유지」 (옆모습이면 옆모습 그대로).
//  - 돌린 선체 상자가 금지 구역·고정물에 걸려 못 돌면, 누르는 쪽(거스르지 않는 쪽)으로 가까운 돌 수 있는 자리까지 살짝 밀어 준다
//    (가장 큰 배 뒷모습이 물높이 아래로 43px 내려와, 마리나 아래 바다 남쪽 「지나가는 배 길」 가까이에선 위로 눌러도 한참 안 돌았다).
//    순간이동이 아니라 운전 속도에 조금 얹어 미끄러지듯 (서버 속도 한도 안 — 운전 자리 보내기도 그대로)

/** 순수 위·아래 / 좌·우로 보는 기울기 (짧은 쪽 ≤ 긴 쪽 × K — 약 23°, 폰 조이스틱 흔들림 여유) */
export const YACHT_FACE_PURE_K = 0.42;
/** 돌 수 있는 자리 찾는 거리 (월드 px) · 밀어 주는 속도 (px/s — 서버 속도 한도 YACHT_SPEED_MAX 안) */
export const YACHT_TURN_NUDGE_R = 48;
export const YACHT_TURN_NUDGE_SPEED = 80;

/** 방향키로 원하는 모습 (cur = 지금 · stopped = 배가 섰다). 없음 = 옆모습 */
export function yachtFaceWant(cur: YachtFace | undefined, ax: number, ay: number, pushing: boolean, stopped: boolean): YachtFace | undefined {
  if (!pushing) return stopped ? undefined : cur;
  const h = Math.abs(ax);
  const v = Math.abs(ay);
  if (h <= v * YACHT_FACE_PURE_K) return ay > 0 ? 1 : -1;
  if (v <= h * YACHT_FACE_PURE_K) return undefined;
  // 대각선: 앞·뒷모습이면 그대로(위·아래가 반대면 앞 ↔ 뒤), 옆모습이면 옆모습
  return cur ? (ay > 0 ? 1 : -1) : undefined;
}

type Nudge = { want: YachtFace | undefined; x: number; y: number; at: number };
const nudges = new WeakMap<YachtMotion, Nudge>();
/** 가까운 순 후보 (16방향 × 2px) */
const RAYS: readonly [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let d = 2; d <= YACHT_TURN_NUDGE_R; d += 2)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      out.push([Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)]);
    }
  return out;
})();

/**
 * 운전 한 걸음 (protocol stepYacht + 위 규칙). now = 장면 시각 ms (밀어 줄 자리 다시 찾기)
 * settled = 보이는 장이 지금 뱃머리 옆모습에 멈춰 있다 (yachtTurnStep step 0 · vf = f). 아니면(돌고 있는 중) 옆모습에서 반대쪽을 누를 때
 * 「그쪽으로 움직이기 시작하면」을 기다리지 않고 바로 뱃머리를 돌린다 (12/11 — 기다리는 동안 돌던 쪽으로 한두 장 더 갔다가 되돌아왔다)
 */
export function stepYachtView(m: YachtMotion, input: YachtDriveInput, dtMs: number, tier: YachtDeckTier, g: YachtGeom, ok: (p: YachtPose) => boolean, now = 0, settled = true, depth?: (p: YachtPose) => number): { blocked: boolean } {
  const f0 = m.f;
  const o0 = m.o;
  const r = stepYacht(m, input, dtMs, tier, g, ok, depth);
  // stepYacht가 정한 모습·좌우는 버리고 이 규칙으로
  if (o0) m.o = o0;
  else delete m.o;
  if (o0) m.f = f0;
  else if (!settled) {
    const n = Math.max(1, Math.hypot(input.ax, input.ay));
    if (Math.abs(input.ax / n) > 0.3 && Math.sign(input.ax) !== m.f) m.f = m.f > 0 ? -1 : 1;
  }
  const len = Math.hypot(input.ax, input.ay);
  const pushing = len > 0.1;
  const want = yachtFaceWant(o0, input.ax, input.ay, pushing, m.vx === 0 && m.vy === 0);
  const P = (x: number, y: number, o: YachtFace | undefined): YachtPose => (o ? { x, y, f: m.f, o } : { x, y, f: m.f });
  if (want === o0) {
    nudges.delete(m);
    return r;
  }
  if (ok(P(m.x, m.y, want)) || !ok(P(m.x, m.y, o0))) {
    setFace(m, want, input);
    nudges.delete(m);
    return r;
  }
  // 못 돈다: 누르는 쪽을 거스르지 않는 가까운 돌 수 있는 자리로 살짝 (가는 길도 지금 모습으로 막힘 없이)
  if (!pushing) return r;
  let n = nudges.get(m);
  if (!n || n.want !== want || now - n.at > 250) {
    n = { want, x: NaN, y: NaN, at: now };
    for (const [dx, dy] of RAYS) {
      if (Math.abs(input.ax) >= 0.3 && dx * input.ax < 0) continue;
      if (Math.abs(input.ay) >= 0.3 && dy * input.ay < 0) continue;
      const tx = m.x + dx;
      const ty = m.y + dy;
      if (!ok(P(tx, ty, want))) continue;
      const L = Math.hypot(dx, dy);
      let clear = true;
      for (let s = 4; s < L && clear; s += 4) clear = ok(P(m.x + (dx * s) / L, m.y + (dy * s) / L, o0));
      if (clear && ok(P(tx, ty, o0))) {
        n.x = tx;
        n.y = ty;
        break;
      }
    }
    nudges.set(m, n);
  }
  if (!Number.isFinite(n.x)) return r;
  const dx = n.x - m.x;
  const dy = n.y - m.y;
  const L = Math.hypot(dx, dy);
  const step = Math.min(L, (YACHT_TURN_NUDGE_SPEED * Math.min(100, Math.max(0, dtMs))) / 1000);
  if (L > 0.01) {
    const nx = m.x + (dx / L) * step;
    const ny = m.y + (dy / L) * step;
    if (!ok(P(nx, ny, o0))) {
      nudges.delete(m);
      return r;
    }
    m.x = nx;
    m.y = ny;
  }
  if (ok(P(m.x, m.y, want))) {
    setFace(m, want, input);
    nudges.delete(m);
  }
  return r;
}

/**
 * 모습을 바꾼다. 앞·뒷모습에서 옆으로 나오는 그 프레임에 뱃머리 좌우도 같이 정한다 (stepYacht와 같은 규칙 — 앞·뒷모습 동안 미뤄 둔 것).
 * 한 프레임 늦게 뒤집으면 보이는 장이 옆 쪽으로 한 장 갔다가 다시 앞·뒷모습으로 돌아와 뒤집혀 덜컥였다
 * 12/11 운영자 「← 가다 ↓만 누른 뒤 → 누르면 살짝 왼쪽으로 돌았다 오른쪽으로」: 위·아래로만 가던 배는 옆 속도가 0이라
 * 「그쪽으로 움직이기 시작하면」 조건을 기다리느라 옛 좌우로 한 장 돌고 나서 뒤집혔다 — 앞·뒷모습에서 나올 땐 누른 쪽을 바로 본다
 */
function setFace(m: YachtMotion, want: YachtFace | undefined, input: YachtDriveInput): void {
  if (want) {
    m.o = want;
    return;
  }
  const was = m.o;
  delete m.o;
  const len = Math.hypot(input.ax, input.ay);
  const ax = len > 1 ? input.ax / len : input.ax;
  if (was && Math.abs(ax) > 0.3 && Math.sign(ax) !== m.f) m.f = m.f > 0 ? -1 : 1;
}
