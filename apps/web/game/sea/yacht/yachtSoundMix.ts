import { YACHT_FULL_MUL, YACHT_SAIL_SPEED, type YachtDeckDesign, type YachtDeckTier } from "@tomb/protocol";

// 12/10 요트 움직이는 소리 셈 (그리는 쪽 없음 — 테스트 yachtSoundMix.test). 소리 내기는 yachtSound, 연결은 SeaYachtSail.
// 운영자 「배가 이동할 때도 소리가 좀 나야 하는데」: 엔진 웅웅(속도에 따라 높낮이·크기) · 뱃머리 물 가르는 쏴아 · 돌 때 물 튀김 · 멈추면 찰랑.
// 크기는 모두 효과음 갈래(sfx) 볼륨에 곱하는 0..1 — 실제 출력 상한은 yachtSound 쪽 (바닷가 배경음·다른 효과음보다 작게).

/** 이보다 느리면 멈춘 것으로 본다 (px/s — 물결 보간 흔들림) */
export const YACHT_STILL_SPEED = 4;
/** 엔진 공회전 크기 (멈춰 있어도 닻을 안 내렸으면 이만큼 — 0..1) */
export const YACHT_ENGINE_IDLE = 0.28;
/** 남의 배 소리: 이 거리(px) 안이면 그대로(상한 YACHT_PEER_GAIN), YACHT_PEER_FAR에서 0 · 화면 밖이면 YACHT_PEER_OFF 안에서만 */
export const YACHT_PEER_NEAR = 70;
export const YACHT_PEER_FAR = 460;
export const YACHT_PEER_OFF = 160;
export const YACHT_PEER_GAIN = 0.55;
/** 동시에 소리 내는 남의 배 (가까운 순) */
export const YACHT_PEER_MAX = 2;

/** 그 단계 전속 (px/s — 엔진 회전 1) */
export function yachtTopSpeed(tier: YachtDeckTier | number): number {
  const t = (tier === 2 || tier === 3 ? tier : 1) as YachtDeckTier;
  return YACHT_SAIL_SPEED[t] * YACHT_FULL_MUL;
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/**
 * 엔진: 회전 rpm 0..1 (높낮이) · 크기 level 0..1.
 * 멈춤 = 공회전(YACHT_ENGINE_IDLE), 보통 속도(전속의 65%)면 ~0.8, 전속 1. 엔진이 꺼져 있으면(정박·닻) 0.
 */
export function yachtEngineMix(speed: number, top: number, running: boolean): { level: number; rpm: number } {
  if (!running) return { level: 0, rpm: 0 };
  const rpm = clamp01(speed / Math.max(1, top));
  const moving = speed > YACHT_STILL_SPEED ? rpm : 0;
  return { level: YACHT_ENGINE_IDLE + (1 - YACHT_ENGINE_IDLE) * Math.pow(moving, 0.7), rpm };
}

/** 뱃머리 물 가르는 소리 0..1 (천천히 움직이면 거의 없고 빠를수록 커짐) */
export function yachtBowLevel(speed: number, top: number): number {
  if (!(speed > YACHT_STILL_SPEED)) return 0;
  return Math.pow(clamp01((speed - YACHT_STILL_SPEED) / Math.max(1, top - YACHT_STILL_SPEED)), 1.3);
}

/** 고물 물살 0..1 (속도에 비례 — 보통 속도에서 이미 들림) */
export function yachtWakeLevel(speed: number, top: number): number {
  if (!(speed > YACHT_STILL_SPEED)) return 0;
  return clamp01((speed / Math.max(1, top)) * 1.25);
}

/** 남의 배가 내 화면에서 들리는 크기 0..YACHT_PEER_GAIN (d: 나와 배 가운데 거리 px · onScreen: 카메라에 보이는지) */
export function yachtPeerGain(d: number, onScreen: boolean): number {
  if (!Number.isFinite(d) || d >= YACHT_PEER_FAR) return 0;
  if (!onScreen && d > YACHT_PEER_OFF) return 0;
  const k = d <= YACHT_PEER_NEAR ? 1 : 1 - (d - YACHT_PEER_NEAR) / (YACHT_PEER_FAR - YACHT_PEER_NEAR);
  return YACHT_PEER_GAIN * k * k;
}

/** 가까운(크게 들리는) 남의 배 max척만 — 0에 가까운 것은 뺀다 */
export function yachtPickPeers<T extends { gain: number }>(list: readonly T[], max = YACHT_PEER_MAX): T[] {
  return list
    .filter((p) => p.gain > 0.01)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, max);
}

/**
 * 디자인별 엔진 목소리: pitch 높낮이 배율 · bright 낮은 통과 필터 배율 · chug 「퉁퉁」 떨림 깊이 · chugRate 떨림 빠르기 배율 ·
 * sub 아래 옥타브 · twin 쌍발(살짝 어긋난 두 번째 엔진 — 0이면 없음) · gain 크기 배율.
 * 런어바웃은 가볍고 높게, 트롤러는 낮고 둔하게(느린 퉁퉁), 쌍동선은 쌍발, 파티보트는 모던과 같은 엔진.
 */
export type YachtEngineVoice = { pitch: number; bright: number; chug: number; chugRate: number; sub: number; twin: number; gain: number };
const MODERN: YachtEngineVoice = { pitch: 1, bright: 1, chug: 0.16, chugRate: 1, sub: 0.45, twin: 0, gain: 1 };
export const YACHT_ENGINE_VOICE: Record<YachtDeckDesign, YachtEngineVoice> = {
  modern: MODERN,
  runabout: { pitch: 1.42, bright: 1.45, chug: 0.1, chugRate: 1.6, sub: 0.15, twin: 0, gain: 0.85 },
  catamaran: { pitch: 1.08, bright: 1.1, chug: 0.14, chugRate: 1.1, sub: 0.35, twin: 1.013, gain: 0.95 },
  trawler: { pitch: 0.7, bright: 0.72, chug: 0.34, chugRate: 0.55, sub: 0.7, twin: 0, gain: 1.1 },
  party: MODERN,
  // 12/13 어업지도단속선: 트롤러보다 조금 높고 단단한 쌍발 (단속정)
  patrol: { pitch: 0.86, bright: 0.95, chug: 0.24, chugRate: 0.85, sub: 0.55, twin: 1.012, gain: 1.05 },
  // 12/16 쪽배 3안: 노 젓는 배라 엔진 소리 없음 (gain 0 — 물살·노 소리는 따로 없다)
  skiff: { ...MODERN, gain: 0 },
  lograft: { ...MODERN, gain: 0 },
  sloop: { ...MODERN, gain: 0 },
};

export function yachtEngineVoice(design: string | undefined): YachtEngineVoice {
  return (design && (YACHT_ENGINE_VOICE as Record<string, YachtEngineVoice>)[design]) || MODERN;
}

/** 엔진 기본음 (Hz): 공회전 46 → 전속 92, 디자인 배율 */
export function yachtEngineHz(voice: YachtEngineVoice, rpm: number): number {
  return (46 + 46 * clamp01(rpm)) * voice.pitch;
}

/** 돌 때 물 튀김을 낼지 (방향이 바뀌었고 움직이는 중 · 마지막 튀김에서 gapMs 지남) */
export function yachtTurnSplash(prev: { f: number; o?: number }, cur: { f: number; o?: number }, speed: number, sinceMs: number, gapMs = 650): boolean {
  if (!(speed > 12) || sinceMs < gapMs) return false;
  return prev.f !== cur.f || (prev.o ?? 0) !== (cur.o ?? 0);
}
