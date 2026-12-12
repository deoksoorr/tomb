import type { Box } from "../logic/bounce";
import { DIR, SEA_JET_MIN_Y, SEA_JETSKI_SPEED, SEA_KAYAK_SEAT_GAP, SEA_KAYAK_SPEED, SEA_TUBE_SPEED, seaJetWater, seaKayakWater, seaRideBlocked, seaFarmRideBlocked, seaFarmRingNormal, seaRideBoxBlocked, seaTubeWater, tideLineY, type DirId } from "@tomb/protocol";

// 11/16 r13 바다 놀거리 움직임 (순수 — 시험은 seaRideLogic.test).
//  - 튜브: 방향키로 천천히 노 젓기 (헤엄보다 느려요), 물결이 살짝 밀어요. 모래에 닿으면 내려요(land), 선착장·바위·배에는 살짝 멈춰요
//  - 제트스키: 관성 있게 빨라지고 미끄러져요. 깊은 물(SEA_JET_MIN_Y 바깥)만 — 얕은 쪽으로 가면 멈추고 「여기는 너무 얕아요」(shallow)

export type RideMotion = { x: number; y: number; vx: number; vy: number; dir: DirId };
export type RideInput = { ax: number; ay: number };
/** 12/11 hit = 고정물(부잔교·말뚝·바위·부표 등)에 들이받은 면 (막힌 축 하나 — 나를 밀어내는 쪽 nx·ny, 들이받던 속도 vx·vy). 제트스키·카약은 이걸로 살짝 튕긴다 */
export type RideStep = { land: { x: number; y: number } | null; shallow: boolean; bumped: boolean; hit?: { nx: number; ny: number; vx: number; vy: number } };
/** 막힌 축으로 들이받은 면 (둘 다 막히면 더 세게 들이받은 축) */
function blockedFace(vx: number, vy: number, bx: boolean, by: boolean): RideStep["hit"] {
  if (!bx && !by) return undefined;
  const useX = bx && (!by || Math.abs(vx) >= Math.abs(vy));
  return useX ? { nx: -Math.sign(vx), ny: 0, vx, vy } : { nx: 0, ny: -Math.sign(vy), vx, vy };
}

/**
 * 12/12 운영자 「부딪히면 다 튕겨 나가야」: 둥근 양식장 둘레에 막혔으면 원 바깥 방향으로 튕긴다 (축 방향이면 비스듬히 들이받을 때 둘레를 따라 미끄러지듯 튕겼다).
 * 입구 마루·다리·관리선(상자)은 축 방향 그대로
 */
function farmFace(hit: RideStep["hit"], m: { x: number; y: number }, nx: number, ny: number): RideStep["hit"] {
  // 몸 상자(카약 34px 반 폭 17)까지 넉넉히 — 막힌 게 양식장 쪽일 때만
  if (!hit || !seaFarmRideBlocked(nx, ny, 22)) return hit;
  const n = seaFarmRingNormal(m.x, m.y);
  return n ? { ...hit, nx: n.x, ny: n.y } : hit;
}

/** 튜브가 빨라지는·멈추는 시간 (ms) */
const TUBE_TAU = 520;
/** 제트스키 가속 · 손을 떼면 미끄러지다 서는 시간 (ms) */
const JET_TAU = 380;
const JET_COAST_TAU = 1100;
/** 물결이 튜브를 미는 세기 (px/s) */
export const TUBE_CURRENT = 3;

function approach(v: number, goal: number, dt: number, tau: number): number {
  return goal + (v - goal) * Math.exp(-dt / tau);
}

/** 움직이는 방향 → 4방향 (느리면 그대로) */
export function rideFacing(vx: number, vy: number, prev: DirId): DirId {
  const ax = Math.abs(vx);
  const ay = Math.abs(vy);
  if (Math.max(ax, ay) < 4) return prev;
  if (ax >= ay * 1.15) return vx > 0 ? DIR.right : DIR.left;
  if (ay >= ax * 1.15) return vy > 0 ? DIR.down : DIR.up;
  return prev;
}

function clampInput(i: RideInput): RideInput {
  const m = Math.hypot(i.ax, i.ay);
  return m > 1 ? { ax: i.ax / m, ay: i.ay / m } : i;
}

/**
 * 11/16 r14 사용자: 가만히 탄 튜브도 물결 따라 떠다녀요 — 빈 튜브와 같은 결의 흐름 (느린 옆 흐름 + 파도에 물가 쪽으로 살짝 밀렸다 돌아가요).
 * 노를 저으면 그 위에 더해요. 세기는 px/s (서버 속도 검증보다 훨씬 작아요)
 */
export function tubeCurrent(t: number, phase = 0): { x: number; y: number } {
  const TAU = Math.PI * 2;
  return {
    x: Math.sin(t / 7_000 + phase) * TUBE_CURRENT + Math.cos((t / 23_000) * TAU + phase) * 6,
    y: Math.sin((t / 6_000) * TAU + phase * 0.7) * 4 + Math.sin(t / 11_000 + 1 + phase) * TUBE_CURRENT * 0.4,
  };
}

/** 튜브 한 걸음. level = 지금 물 높이, t = 시계 ms (물결), phase = 튜브마다 다른 흐름 */
export function stepTube(m: RideMotion, input: RideInput, dtMs: number, level: number, t: number, phase = 0): RideStep {
  const dt = Math.min(100, Math.max(0, dtMs));
  const i = clampInput(input);
  m.vx = approach(m.vx, i.ax * SEA_TUBE_SPEED, dt, TUBE_TAU);
  m.vy = approach(m.vy, i.ay * SEA_TUBE_SPEED, dt, TUBE_TAU);
  // 물결: 옆으로 천천히 오가며, 파도에 물가 쪽으로 살짝 밀렸다 돌아가요 (가만히 있어도 떠다녀요)
  const c = tubeCurrent(t, phase);
  const cx = c.x;
  const cy = c.y;
  const nx = m.x + ((m.vx + cx) * dt) / 1000;
  const ny = m.y + ((m.vy + cy) * dt) / 1000;
  const out: RideStep = { land: null, shallow: false, bumped: false };
  // 12/10 지금 자리가 그림 상자 판정에 이미 걸려 있으면(데크 옆에서 탐) 예전 한 점 판정으로 — 빠져나올 수 있게
  const water = tubeWaterAt(m.x, m.y, level) ? tubeWaterAt : seaTubeWater;
  if (water(nx, ny, level)) {
    m.x = nx;
    m.y = ny;
  } else if (!seaRideBlocked(nx, ny, 9) && ny < tideLineY(level) + 14 && i.ay < 0) {
    // 물가(모래)에 닿았어요 → 내려서요 (물가 선 바로 위 마른 모래)
    out.land = { x: Math.round(nx), y: Math.round(Math.min(ny, tideLineY(level) + 2) - 6) };
  } else {
    // 선착장·바위·배·맵 끝: 막힌 쪽만 멈추고 옆으로는 미끄러져요
    out.bumped = Math.hypot(m.vx, m.vy) > 8;
    if (water(nx, m.y, level)) m.x = nx;
    else m.vx *= -0.2;
    if (water(m.x, ny, level)) m.y = ny;
    else m.vy *= -0.2;
  }
  m.dir = rideFacing(m.vx, m.vy, m.dir);
  return out;
}

/** 제트스키 한 걸음 */
export function stepJet(m: RideMotion, input: RideInput, dtMs: number): RideStep {
  const dt = Math.min(100, Math.max(0, dtMs));
  const i = clampInput(input);
  const pushing = Math.hypot(i.ax, i.ay) > 0.1;
  m.vx = approach(m.vx, i.ax * SEA_JETSKI_SPEED, dt, pushing ? JET_TAU : JET_COAST_TAU);
  m.vy = approach(m.vy, i.ay * SEA_JETSKI_SPEED, dt, pushing ? JET_TAU : JET_COAST_TAU);
  const nx = m.x + (m.vx * dt) / 1000;
  const ny = m.y + (m.vy * dt) / 1000;
  const out: RideStep = { land: null, shallow: false, bumped: false };
  const strict = jetWaterAt(m.x, m.y, m.dir);
  const water = (x: number, y: number) => (strict ? jetWaterAt(x, y, m.dir) : seaJetWater(x, y));
  if (water(nx, ny)) {
    m.x = nx;
    m.y = ny;
  } else {
    // 얕은 물(물가 쪽)이면 멈추고 알려요, 부딪히는 것이면 쿵
    if (ny < SEA_JET_MIN_Y && i.ay < 0) out.shallow = true;
    else out.bumped = Math.hypot(m.vx, m.vy) > 20;
    const vx0 = m.vx;
    const vy0 = m.vy;
    const bx = !water(nx, m.y);
    if (!bx) m.x = nx;
    else m.vx *= -0.25;
    const by = !water(m.x, ny);
    if (!by) m.y = ny;
    else m.vy = ny < SEA_JET_MIN_Y ? 0 : m.vy * -0.25;
    // 12/11 얕은 물은 튕기지 않고 서요 (물가 쪽 축은 빼요)
    if (!out.shallow || bx) out.hit = farmFace(blockedFace(vx0, vy0, bx, by && ny >= SEA_JET_MIN_Y), m, nx, ny);
  }
  m.dir = turnClear(m, rideFacing(m.vx, m.vy, m.dir), (d) => jetWaterAt(m.x, m.y, d));
  return out;
}

/** 탄 사람이 내린 튜브가 떠다니는 길로 돌아가는 비율 (0 = 내린 자리, 1 = 길 위). 거리 20px/s, 4~20초 */
export function tubeReturnK(dist: number, sinceMs: number): number {
  const dur = Math.min(20_000, Math.max(4_000, (dist / 20) * 1000));
  const k = Math.min(1, Math.max(0, sinceMs / dur));
  return k * k * (3 - 2 * k);
}

/**
 * 11/16 r18 카약 한 걸음 (노 젓는 사람 쪽에서). 얕은 물도 다녀요 (마른 갯벌·모래·데크·바위·매어 둔 제트스키는 안 돼요).
 * 아무도 노를 안 저어도 튜브와 같은 물결 흐름으로 떠다녀요 (노를 저으면 그 위에 더해요). 모래 쪽으로 저어 마른 곳에 닿으면 land (둘 다 내려요)
 */
export function stepKayak(m: RideMotion, input: RideInput, dtMs: number, level: number, t: number, phase = 0): RideStep {
  const dt = Math.min(100, Math.max(0, dtMs));
  const i = clampInput(input);
  m.vx = approach(m.vx, i.ax * SEA_KAYAK_SPEED, dt, 450);
  m.vy = approach(m.vy, i.ay * SEA_KAYAK_SPEED, dt, 450);
  const c = tubeCurrent(t, phase);
  const nx = m.x + ((m.vx + c.x) * dt) / 1000;
  const ny = m.y + ((m.vy + c.y) * dt) / 1000;
  const out: RideStep = { land: null, shallow: false, bumped: false };
  const strict = kayakWaterAt(m.x, m.y, level, m.dir);
  const water = (x: number, y: number) => (strict ? kayakWaterAt(x, y, level, m.dir) : seaKayakWater(x, y, level));
  if (water(nx, ny)) {
    m.x = nx;
    m.y = ny;
  } else if (!seaRideBlocked(nx, ny, 7) && ny < tideLineY(level) + 10 && i.ay < 0) {
    out.land = { x: Math.round(nx), y: Math.round(Math.min(ny, tideLineY(level) + 2) - 6) };
  } else {
    out.bumped = Math.hypot(m.vx, m.vy) > 10;
    const vx0 = m.vx;
    const vy0 = m.vy;
    const bx = !water(nx, m.y);
    if (!bx) m.x = nx;
    else m.vx *= -0.2;
    const by = !water(m.x, ny);
    if (!by) m.y = ny;
    else m.vy *= -0.2;
    out.hit = farmFace(blockedFace(vx0, vy0, bx, by), m, nx, ny);
  }
  m.dir = turnClear(m, rideFacing(m.vx, m.vy, m.dir), (d) => kayakWaterAt(m.x, m.y, level, d));
  return out;
}
/** 카약 두 자리 (0 = 앞 · 먼저 탄 사람이 노 저어 조종, 1 = 뒤 · 같이 탄 사람)가 카약 가운데에서 떨어진 만큼 (가는 쪽이 앞) */
export function kayakSeatOffset(dir: DirId, k: 0 | 1): { dx: number; dy: number } {
  const g = SEA_KAYAK_SEAT_GAP * (k === 0 ? 1 : -1);
  if (dir === DIR.right) return { dx: g, dy: 0 };
  if (dir === DIR.left) return { dx: -g, dy: 0 };
  if (dir === DIR.up) return { dx: 0, dy: -g };
  return { dx: 0, dy: g };
}

// ── 11/16 r19 몸 상자 (헤엄치는 사람을 막는 상자 = 놀거리끼리 부딪혀 튕기는 상자 — logic/bounce) ──
const TUBE_BOX = { w: 14, h: 6 };
const JET_BOX_SIDE = { w: 28, h: 8 };
const JET_BOX_FB = { w: 12, h: 12 };
/** 튜브·제트스키 (x,y = 놀거리 자리 — 제트스키는 몸통 가운데가 2px 위) */
export function rideBox(kind: "tube" | "jetski", dir: DirId, x: number, y: number): Box {
  const side = kind === "jetski" && (dir === DIR.left || dir === DIR.right);
  const sz = kind === "tube" ? TUBE_BOX : side ? JET_BOX_SIDE : JET_BOX_FB;
  const cy = kind === "tube" ? y : y - 2;
  return { x: Math.round(x - sz.w / 2), y: Math.round(cy - sz.h / 2), w: sz.w, h: sz.h };
}
/** 카약: 옆모습은 가로로 길고 세로 모습은 세로로 길어요 (매어 둔 셋이 35px 간격이라 34px — 타자마자 옆 카약에 닿지 않게) */
export function kayakBox(dir: DirId, x: number, y: number): Box {
  const side = dir === DIR.left || dir === DIR.right;
  const w = side ? 34 : 10;
  const h = side ? 8 : 32;
  return { x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h };
}

/**
 * 12/10 그림 상자 (물에 뜬 몸 — 제트스키 안장·손잡이처럼 위로 솟은 것과 노는 빼고): 데크·요트 선체에 겹쳐 보이지 않게 막는 상자.
 * 튜브 고리 32×18 (seaArt tubeArt — 가운데 원점) · 제트스키 옆 34×8 (몸통 줄 — 원점은 아래 +5) / 앞뒤 16×13 · 카약 옆 44×7 / 세로 14×44 (가운데 원점)
 */
export function rideArtBox(kind: "tube" | "jetski" | "kayak", dir: DirId, x: number, y: number): Box {
  const side = dir === DIR.left || dir === DIR.right;
  if (kind === "tube") return { x: Math.round(x - 16), y: Math.round(y - 9), w: 32, h: 18 };
  if (kind === "jetski") return side ? { x: Math.round(x - 17), y: Math.round(y - 4), w: 34, h: 8 } : { x: Math.round(x - 8), y: Math.round(y - 9), w: 16, h: 13 };
  return side ? { x: Math.round(x - 22), y: Math.round(y - 4), w: 44, h: 7 } : { x: Math.round(x - 7), y: Math.round(y - 22), w: 14, h: 44 };
}
/**
 * 12/10 운영자 「튜브·제트스키·카약이 마리나 부잔교에 겹친다」: 가운데 한 점 판정(seaTubeWater 등)에 더해 놀거리 그림 상자가
 * 데크·정박 칸 물·양식장 둘레에 닿지 않는지 (옆으로 긴 카약 44px·제트스키 34px 뱃머리가 데크 위로 올라타던 것)
 */
export const tubeWaterAt = (x: number, y: number, level: number): boolean => seaTubeWater(x, y, level) && !seaRideBoxBlocked(rideArtBox("tube", DIR.down, x, y));
export const jetWaterAt = (x: number, y: number, dir: DirId): boolean => seaJetWater(x, y) && !seaRideBoxBlocked(rideArtBox("jetski", dir, x, y));
export const kayakWaterAt = (x: number, y: number, level: number, dir: DirId): boolean => seaKayakWater(x, y, level) && !seaRideBoxBlocked(rideArtBox("kayak", dir, x, y));
/** 방향을 틀면 몸 상자가 데크에 닿을 때는 틀지 않는다 (데크 옆에서 세로 → 가로로 돌며 뱃머리가 데크 위로 올라타지 않게). 지금 자리가 이미 막혀 있으면 그대로 튼다 */
function turnClear(m: RideMotion, next: DirId, clear: (d: DirId) => boolean): DirId {
  if (next === m.dir || clear(next) || !clear(m.dir)) return next;
  return m.dir;
}

/**
 * 12/10 E·폰 [상호작용]에서 튜브·제트스키·카약 차례 (SeaScene onAction): near = 「E 튜브 타기」 같은 안내가 떠 있다.
 * 요트 갑판 위면 막고(안내 토스트), 아니면 움직이는 중에도 탄다 — 떠다니는 튜브를 방향키·조이스틱으로 쫓아가며 누르면 안내는 「튜브 타기」인데 잠수해 버리던 것.
 * 쉴거리처럼 멈춰야 하는 것(망원경 등)은 SeaScene이 따로 !moving으로 본다
 */
export function seaRideKey(o: { near: boolean; onYacht: boolean; onFarm?: boolean }): "noRide" | "ride" | "next" {
  if (!o.near) return "next";
  // 12/10 양식장 판 위에서도 못 탄다 (lib/ridePolicy FARM_NO_RIDE)
  return o.onYacht || o.onFarm ? "noRide" : "ride";
}
