import { rngOf, type FilterKind, type Layer, type Wave } from "../rpg/skillSound";

// 12/5 달물결 심해 합성음 (음원 파일 없이 — 재생은 game/rpg/sfx.ts RpgSfx.synth, 효과음 갈래 음량·끄기를 따른다).
// 옮길 자리: apps/web/game/deep/deepSound.ts (chairman/chairSound.ts와 같은 Layer 데이터).
//  - 물속 원칙: 고음은 로우패스로 깎고, 잔향(verb)·메아리(echo)로 길게 끈다. 거품(짧게 치솟는 사인)·물속 쿵(사인 몸통 + 폰용 세모파 배음)이 재료.
//  - 판교 회장님 소리와 구분: 네모파 뿅뿅·톱니 사이렌·밝은 종 대신 사인·세모파·물 먹은 종(흔들리는 비정수 배음)·고래·소나 핑.
//  - 폰 스피커: 저음 겹에는 늘 2·3배음 세모파를 같이 깔아 작은 스피커에서도 들리게.
//  - 겹마다 0.3 아래, 한꺼번에 울리는 합 0.75 아래, 같은 소리는 DEEP_SND_GAP(소리별 DEEP_GAP) 안에 또 나지 않는다. 보이스 상한은 sfx가 지킨다.
//  - 환경음(deepLoop)은 len초짜리 묶음: 한 번 OfflineAudioContext로 구워(끝을 앞으로 접어 이음새 없이) AmbientLoop처럼 버퍼 루프로 돈다.
// 순수 데이터라 브라우저 없이 테스트한다. 시각은 초, 음량 0..1. 무작위는 소리마다 고정 씨앗(rngOf)이라 늘 같은 소리.

// ── 기본 겹 (chairSound와 같은 꼴) ──
const osc = (wave: Wave, at: number, dur: number, f0: number, f1: number, gain: number, x: Partial<Layer> = {}): Layer => ({ src: "osc", wave, at, dur, f0, f1, gain, atk: 0.004, env: "perc", ...x });
const nz = (at: number, dur: number, gain: number, type: FilterKind, f0: number, f1 = f0, q = type === "bandpass" ? 1.2 : 0, x: Partial<Layer> = {}): Layer => ({
  src: "noise",
  at,
  dur,
  gain,
  atk: 0.004,
  env: "perc",
  flt: { type, f0, f1, q },
  ...x,
});
const crk = (at: number, dur: number, gain: number, f0: number, f1 = f0, x: Partial<Layer> = {}): Layer => ({ src: "crackle", at, dur, gain, atk: 0.002, env: "perc", flt: { type: "highpass", f0, f1, q: 0 }, ...x });
/** osc 겹을 물속처럼 먹먹하게 */
const lp = (hz: number, q = 0.7, hz1 = hz): Partial<Layer> => ({ flt: { type: "lowpass", f0: hz, f1: hz1, q } });

// ── 물속 재료 ──
/** 거품 하나 (뽀글: 짧게 치솟는 사인) */
const bub = (at: number, f: number, g: number, pan = 0): Layer => osc("sine", at, 0.07, f, f * 2.2, g, { atk: 0.003, glide: 0.05, pan });
/** 거품 여럿. trend +1 점점 높게(떠오름) · -1 점점 낮게(가라앉음) */
function bubbles(seed: string, at: number, n: number, span: number, lo: number, hi: number, g: number, o: { spread?: number; trend?: number } = {}): Layer[] {
  const r = rngOf(seed);
  const spread = o.spread ?? 0.6;
  const trend = o.trend ?? 0;
  return Array.from({ length: n }, (_, i) => {
    const u = n > 1 ? i / (n - 1) : 0;
    const base = trend === 0 ? r() : Math.max(0, Math.min(1, (trend > 0 ? u : 1 - u) * 0.75 + r() * 0.25));
    return bub(at + span * (i / n) + r() * (span / n) * 0.8, lo + (hi - lo) * base, g * (0.6 + 0.4 * r()), (r() * 2 - 1) * spread);
  });
}
/** 물속 쿵: 떨어지는 사인 몸통 + 폰용 세모파 배음 + 먹먹한 잡음 */
const uthump = (at: number, hz: number, g: number, dur = 0.5): Layer[] => [
  osc("sine", at, dur, hz * 2.2, hz, g, { glide: dur * 0.3, atk: 0.003 }),
  osc("triangle", at, dur * 0.6, hz * 4, hz * 2, g * 0.35, { glide: dur * 0.3, atk: 0.003, ...lp(900) }),
  nz(at, dur * 0.5, g * 0.5, "lowpass", 700, 90),
];
/** 물 먹은 종 (비정수 배음이 느리게 흔들림 — 회장님 종보다 둔하고 길다) */
const bellU = (at: number, hz: number, dur: number, g: number, x: Partial<Layer> = {}): Layer[] =>
  [
    osc("sine", at, dur, hz, hz, g, { atk: 0.003, lfo: { hz: 5, cents: 12, on: "pitch" }, verb: 0.45, ...x }),
    osc("sine", at, dur * 0.5, hz * 2.4, hz * 2.4, g * 0.32, { atk: 0.003, verb: 0.35, ...x }),
    osc("sine", at, dur * 0.28, hz * 4.1, hz * 4.1, g * 0.1, { atk: 0.003, ...x }),
  ].filter((l) => (l.f0 ?? 0) < 9000);
/** 고래 (먼 울음: 천천히 휘는 사인 + 폰용 배음, 긴 잔향) */
const whale = (at: number, f0: number, f1: number, dur: number, g: number, pan = 0): Layer[] => [
  osc("sine", at, dur, f0, f1, g, { env: "hold", atk: dur * 0.3, lfo: { hz: 4.5, cents: 30, on: "pitch" }, verb: 0.6, pan }),
  osc("triangle", at + 0.05, dur * 0.9, f0 * 2, f1 * 2, g * 0.3, { env: "hold", atk: dur * 0.35, verb: 0.5, pan, ...lp(1100) }),
];
/** 소나 핑 + 물속 메아리 한 번 */
const sonar = (at: number, hz: number, g: number): Layer[] => [osc("sine", at, 0.9, hz, hz * 0.99, g, { atk: 0.002, verb: 0.55 }), osc("sine", at + 0.42, 0.7, hz * 0.99, hz * 0.98, g * 0.3, { atk: 0.002, verb: 0.6 })];
/** 쇠 삐걱 (톱니파를 좁은 대역으로, 떨림) */
const creak = (at: number, dur: number, f: number, g: number, x: Partial<Layer> = {}): Layer =>
  osc("sawtooth", at, dur, f, f * 0.85, g, { env: "hold", atk: dur * 0.2, flt: { type: "bandpass", f0: f * 5, f1: f * 4.2, q: 6 }, lfo: { hz: 9, cents: 300, on: "pitch" }, ...x });
/** 물 출렁 (대역 잡음이 천천히 일렁) */
const slosh = (at: number, dur: number, g: number, f0: number, f1: number, hz = 0.7, x: Partial<Layer> = {}): Layer =>
  nz(at, dur, g, "bandpass", f0, f1, 1.5, { env: "hold", atk: dur * 0.3, lfo: { hz, cents: 600, on: "filter" }, ...x });
/** 똑 (물방울) */
const plip = (at: number, f: number, g: number): Layer => osc("sine", at, 0.1, f * 0.8, f * 1.7, g, { atk: 0.002, glide: 0.05, verb: 0.5 });
/** 종이 사락 (물에 젖어 조금 둔하게) */
const paper = (at: number, g: number, dur = 0.14, pan = 0): Layer => nz(at, dur, g, "bandpass", 2400, 3400, 1.6, { lfo: { hz: 28, cents: 500, on: "filter" }, pan });
/** 도장 쾅: 종이 철썩 + 물속 쿵 + 튀는 거품. size 1 작음 ~ 3 거대 */
const stamp = (seed: string, at: number, g: number, size = 1): Layer[] => [
  nz(at, 0.05, g * 0.6, "bandpass", 1500, 700, 2),
  ...uthump(at, 120 / size, g, 0.35 + size * 0.2),
  ...bubbles(seed, at + 0.08, 3 + size * 2, 0.25 + size * 0.1, 300, 900, g * 0.25),
];
/** 헬멧 숨 (들숨 쉬익 → 날숨 거품). d: 깊을수록 낮게 */
const breath = (seed: string, at: number, g: number, d = 1): Layer[] => [
  nz(at, 1.0, g, "bandpass", 420 * d, 900 * d, 2.2, { env: "swell" }),
  nz(at + 1.1, 0.8, g * 0.75, "bandpass", 700 * d, 380 * d, 1.8, { env: "hold", atk: 0.08 }),
  ...bubbles(seed, at + 1.15, 6, 0.7, 380 * d, 900 * d, g * 0.8, { trend: 1, spread: 0.3 }),
];
/** 물속 메아리: 묶음을 gap마다 k배 작게·더 먹먹하게 되풀이 */
const echo = (ls: Layer[], n: number, gap: number, k: number): Layer[] => [
  ...ls,
  ...Array.from({ length: n }, (_, j) =>
    ls.map(
      (l): Layer => ({
        ...l,
        at: l.at + gap * (j + 1),
        gain: l.gain * k ** (j + 1),
        flt: l.flt ? { ...l.flt, f0: l.flt.f0 * 0.75 ** (j + 1), f1: l.flt.f1 * 0.75 ** (j + 1) } : { type: "lowpass", f0: 1600 * 0.7 ** j, f1: 1600 * 0.7 ** j, q: 0 },
      }),
    ),
  ).flat(),
];
/** 음 여럿을 차례로 (아르페지오) */
const arp = (at: number, notes: number[], gap: number, dur: number, g: number, mk: (at: number, hz: number, dur: number, g: number) => Layer[] = bellU): Layer[] => notes.flatMap((hz, i) => mk(at + i * gap, hz, dur, g));
const tri = (at: number, hz: number, dur: number, g: number): Layer[] => [osc("triangle", at, dur, hz, hz, g, { atk: 0.01, verb: 0.35, ...lp(2200) })];

/** 같은 소리가 또 날 수 있는 최소 간격 (ms) */
export const DEEP_SND_GAP = 110;
/** 소리별 간격 (틱·경고·줍기는 따로) */
export const DEEP_GAP: Partial<Record<DeepSoundEv, number>> = {
  "coral:capTick": 400,
  "dive:o2Low": 700,
  "dive:pearl": 60,
  "kyul:ghost": 300,
  "bujang:jelly": 250,
  "st:pick-ship": 60,
  "st:pick-coral": 60,
  "st:pick-dive": 60,
  "st:pick-trench": 60,
};

export type DeepOpt = { /** 물살 방향 -1 왼쪽으로 · +1 오른쪽으로 */ dir?: number };

const SOUNDS = {
  // ━━ 잠수 정류장 (바닷가 묘역 아래) ━━
  // 행선지 창 열기: 잠수종 해치 철컥 + 물 흐름 + 거품
  "st:open": () => [
    nz(0, 0.06, 0.16, "bandpass", 1800, 900, 3),
    osc("triangle", 0, 0.14, 240, 190, 0.12, lp(1400)),
    ...uthump(0.02, 110, 0.12, 0.3),
    nz(0.08, 0.6, 0.06, "bandpass", 500, 1500, 1.2, { env: "hold", atk: 0.2 }),
    ...bubbles("st-open", 0.12, 7, 0.5, 500, 1100, 0.08, { trend: 1 }),
  ],
  // 고르기: 행선지마다 그 맵의 재료를 한 입 (뱃고동 · 산호 딸랑 · 소나 핑 · 결재 도장 톡)
  "st:pick-ship": () => [osc("triangle", 0, 0.32, 147, 147, 0.14, { env: "hold", atk: 0.03, ...lp(700) }), osc("sine", 0, 0.32, 294, 294, 0.05, { env: "hold", atk: 0.03 }), bub(0.2, 600, 0.06)],
  "st:pick-coral": () => [...bellU(0, 2093, 0.4, 0.08), ...bellU(0.06, 2637, 0.35, 0.06), bub(0.1, 900, 0.05)],
  "st:pick-dive": () => [osc("sine", 0, 0.5, 1046, 1040, 0.1, { atk: 0.002, verb: 0.5 }), bub(0.08, 450, 0.06), bub(0.16, 620, 0.05)],
  "st:pick-trench": () => [nz(0, 0.04, 0.12, "bandpass", 1400, 800, 2), osc("sine", 0, 0.14, 300, 150, 0.12), osc("triangle", 0, 0.1, 600, 300, 0.05, lp(1200)), bub(0.1, 520, 0.05)],

  // ━━ 침몰한 회사 유람선 ━━
  // 들어가기: 기울어진 배 안으로 철문 삐걱 → 쿵 닫힘 + 쇠 울림 → 새는 물 쉬익·출렁·똑똑, 선체 신음
  "ship:enter": () => [
    creak(0, 0.9, 150, 0.12),
    creak(0.15, 0.7, 190, 0.07),
    ...uthump(0.95, 80, 0.2, 0.6),
    nz(0.95, 0.08, 0.14, "bandpass", 1600, 700, 4),
    osc("triangle", 0.95, 0.6, 523, 520, 0.05, { verb: 0.45, ...lp(1500) }),
    nz(0.3, 2.4, 0.06, "highpass", 2500, 1800, 0, { env: "hold", atk: 0.4 }),
    slosh(1.1, 1.7, 0.1, 300, 700),
    plip(1.5, 1300, 0.08),
    plip(2.0, 1100, 0.07),
    plip(2.45, 1450, 0.06),
    osc("sawtooth", 1.2, 1.6, 70, 62, 0.05, { env: "hold", atk: 0.4, flt: { type: "lowpass", f0: 420, f1: 380, q: 4 }, lfo: { hz: 3, cents: 80, on: "pitch" } }),
  ],
  // 나가기: 떠오르는 거품 떼 + 수면 쪽으로 밝아짐 → 철썩 + 뱃고동 부-
  "ship:exit": () => [
    ...bubbles("ship-exit", 0, 14, 1.5, 400, 1600, 0.07, { trend: 1 }),
    nz(0, 1.5, 0.1, "lowpass", 400, 3000, 0, { env: "swell" }),
    nz(1.5, 0.35, 0.14, "highpass", 1500, 800),
    osc("triangle", 1.65, 0.9, 131, 131, 0.16, { env: "hold", atk: 0.05, ...lp(900) }),
    osc("sawtooth", 1.65, 0.9, 196, 196, 0.04, { env: "hold", atk: 0.05, ...lp(700) }),
  ],
  // 판 끝 성공: 회식 끝 — 코르크 뽕 + 세모파 팡파르 + 샴페인 거품
  "ship:clear": () => [
    osc("sine", 0, 0.07, 400, 1400, 0.16, { glide: 0.05 }),
    nz(0, 0.05, 0.12, "bandpass", 2000, 1200, 2),
    ...tri(0.2, 523, 0.25, 0.12),
    ...tri(0.38, 659, 0.25, 0.12),
    ...tri(0.56, 784, 0.25, 0.12),
    ...tri(0.74, 1047, 0.9, 0.13),
    ...bubbles("ship-clear", 0.1, 14, 1.4, 1400, 2600, 0.04),
  ],
  // 판 끝 실패(15분·잠김): 물이 끝까지 꿀렁 차오름 + 물에 잠긴 배 종 땡…땡 (내려감) + 큰 거품
  "ship:fail": () => [
    slosh(0, 2.2, 0.12, 200, 900, 3),
    ...bellU(0.4, 311, 1.6, 0.13),
    ...bellU(1.1, 262, 1.3, 0.11),
    ...bubbles("ship-fail", 0.2, 9, 1.8, 200, 500, 0.08),
    ...uthump(1.9, 60, 0.16, 0.5),
  ],
  // 물 한 단 차오름 (물 차오르는 2분 루프 위에 단계마다 한 번)
  "ship:floodStep": () => [slosh(0, 1.4, 0.14, 250, 600, 2.5), nz(0, 1.2, 0.08, "lowpass", 500, 900, 0, { env: "hold", atk: 0.3 }), ...bubbles("ship-fs", 0.3, 5, 0.9, 220, 480, 0.07), creak(0.5, 0.6, 120, 0.05)],
  // 밸브 돌리기: 핸들 끼익 + 톱니 걸림 넷 → 철컥
  "ship:valve": () => [
    creak(0, 0.55, 240, 0.13),
    ...[0.1, 0.22, 0.34, 0.46].map((t) => nz(t, 0.03, 0.12, "bandpass", 2200, 2200, 4)),
    nz(0.6, 0.07, 0.18, "bandpass", 1500, 800, 3),
    osc("triangle", 0.6, 0.16, 330, 250, 0.12, lp(1500)),
    ...uthump(0.6, 120, 0.12, 0.3),
  ],
  // 물 빠짐 콸콸: 낮아지는 출렁 + 빠른 꿀렁 + 가라앉는 거품 → 마지막 쭈욱 빨려 나감
  "ship:drain": () => [
    slosh(0, 1.8, 0.16, 900, 250, 7),
    nz(0, 1.6, 0.09, "lowpass", 1200, 300, 0, { env: "hold", atk: 0.1, lfo: { hz: 11, cents: 400, on: "filter" } }),
    ...bubbles("ship-drain", 0.1, 11, 1.3, 250, 600, 0.07, { trend: -1 }),
    osc("sine", 1.5, 0.35, 600, 200, 0.08),
  ],
  // 층 이동: 철계단 탕탕탕 + 복도 물 철벅 + 다음 층으로 넘어가는 물결
  "ship:floor": () => [
    ...[0, 0.22, 0.44].flatMap((t, i) => [...uthump(t, 100 - i * 8, 0.13, 0.3), nz(t, 0.05, 0.1, "bandpass", 1800, 1200, 3)]),
    nz(0.7, 0.5, 0.1, "bandpass", 800, 400),
    nz(0.75, 0.6, 0.08, "lowpass", 300, 1500, 0, { env: "swell" }),
  ],
  // 중간 보스 등장: 뒤틀린 뱃고동 두 줄(어긋난 화음) + 쿵 + 거품 폭발
  "ship:midboss": () => [
    osc("triangle", 0, 1.3, 98, 96, 0.16, { env: "hold", atk: 0.08, ...lp(700) }),
    osc("triangle", 0, 1.3, 104, 101, 0.12, { env: "hold", atk: 0.1, ...lp(700) }),
    osc("sawtooth", 0.05, 1.2, 196, 192, 0.04, { env: "hold", atk: 0.1, ...lp(600) }),
    ...uthump(1.2, 65, 0.18, 0.6),
    ...bubbles("ship-mid", 1.25, 8, 0.6, 300, 900, 0.07),
  ],
  // 「선상 회식 부장」 등장: 탬버린 짤랑짤랑 + 「어이~」 금관 한 방 + 쿵
  "bujang:appear": () => [
    crk(0, 0.5, 0.12, 5000, 4000, { lfo: { hz: 9, cents: 800, on: "filter" } }),
    nz(0, 0.5, 0.05, "highpass", 6000, 5000, 0, { lfo: { hz: 9, cents: 300, on: "filter" } }),
    osc("sawtooth", 0.45, 0.6, 233, 220, 0.07, { env: "hold", atk: 0.02, ...lp(1300) }),
    osc("sawtooth", 0.45, 0.6, 294, 277, 0.05, { env: "hold", atk: 0.02, ...lp(1300) }),
    ...uthump(0.45, 90, 0.16, 0.5),
  ],
  // 인턴 해파리 소환: 몽글한 몸통 셋 (낮게 부풀었다 오그라듦)
  "bujang:jelly": () => [0, 0.14, 0.28].flatMap((t, i) => [osc("sine", t, 0.22, 300 + i * 60, 600 + i * 90, 0.08, { env: "swell", lfo: { hz: 12, cents: 150, on: "pitch" } }), bub(t + 0.18, 700 + i * 120, 0.05)]),
  // 건배 제의: 「자~」 오르는 세모파 + 탬버린 · 잔 부딪는 짠(물 먹은 종) + 술 물결 철썩
  "bujang-toast:cast": () => [osc("triangle", 0, 0.6, 330, 494, 0.12, { env: "hold", atk: 0.08, ...lp(1600) }), crk(0, 0.55, 0.1, 5000, 4000, { lfo: { hz: 10, cents: 800, on: "filter" } })],
  "bujang-toast:hit": () => [...bellU(0, 2349, 0.5, 0.12), ...bellU(0.02, 2793, 0.45, 0.09), nz(0.03, 0.5, 0.14, "bandpass", 600, 1800, 1), ...uthump(0.03, 110, 0.14, 0.4)],
  // 2차 가자!: 박수 짝짝짝 + 휘파람 오름 · 몰아붙이는 물살 + 쿵
  "bujang-round2:cast": () => [
    ...[0, 0.2, 0.33].map((t) => nz(t, 0.06, 0.16, "bandpass", 1200, 900, 1.5)),
    osc("sine", 0.35, 0.4, 600, 1400, 0.08, { env: "hold", atk: 0.05, ...lp(2000) }),
  ],
  "bujang-round2:hit": () => [nz(0, 0.45, 0.16, "bandpass", 400, 2000, 1.2, { env: "swell" }), ...uthump(0.3, 90, 0.18, 0.45), ...bubbles("bj-r2", 0.35, 6, 0.4, 400, 1000, 0.06)],
  // 노래방 마이크(기절): 「톡톡 아아」 + 하울링이 차오름 · 쩌렁 뽕짝 화음(비브라토) + 삐- + 빙글빙글
  "bujang-mic:cast": () => [...uthump(0, 200, 0.1, 0.18), ...uthump(0.18, 210, 0.1, 0.18), osc("sine", 0.35, 0.9, 1760, 1865, 0.07, { env: "swell" })],
  "bujang-mic:hit": () => [
    ...[392, 494, 587].map((hz) => osc("sawtooth", 0, 0.65, hz, hz, 0.05, { env: "hold", atk: 0.02, lfo: { hz: 6, cents: 60, on: "pitch" }, ...lp(2500) })),
    osc("sine", 0, 0.25, 2637, 2637, 0.04),
    osc("sine", 0.45, 0.9, 880, 660, 0.07, { lfo: { hz: 8, cents: 200, on: "pitch" } }),
    osc("triangle", 0.5, 0.85, 1320, 990, 0.04, { lfo: { hz: 8, cents: 200, on: "pitch" }, ...lp(2600) }),
  ],
  // 끝까지 마셔(30%): 꿀꺽 넷 + 불길한 저음 · 거꾸로 빨려드는 어지러움(방향키 반대) + 해파리 몽글
  "bujang-drink:cast": () => [
    ...[0, 0.22, 0.44, 0.66].flatMap((t) => [osc("sine", t, 0.12, 180, 320, 0.14), nz(t, 0.08, 0.06, "lowpass", 500, 300)]),
    osc("triangle", 0, 0.9, 110, 104, 0.06, { env: "hold", atk: 0.2, ...lp(500) }),
  ],
  "bujang-drink:hit": () => [
    nz(0, 0.6, 0.14, "bandpass", 2000, 400, 1.4, { env: "swell" }),
    osc("sine", 0.1, 1.0, 330, 330, 0.08, { env: "hold", atk: 0.1, lfo: { hz: 3, cents: 400, on: "pitch" } }),
    osc("triangle", 0.1, 1.0, 660, 660, 0.03, { env: "hold", atk: 0.1, lfo: { hz: 3, cents: -400, on: "pitch" }, ...lp(1500) }),
    ...[0.6, 0.75].flatMap((t, i) => [osc("sine", t, 0.22, 320 + i * 70, 640 + i * 90, 0.07, { env: "swell", lfo: { hz: 12, cents: 150, on: "pitch" } })]),
  ],
  // ── 유람선 기믹 (12/5 2차: 사원증 열쇠·잠긴 문·성과급 보관실·새는 관·감전 바닥) ──
  // 사원증 열쇠 줍기: 젖은 열쇠 짤랑 둘 + 거품 하나
  "ship:key": () => [nz(0, 0.04, 0.08, "bandpass", 4200, 3000, 4), ...bellU(0, 1760, 0.35, 0.08), ...bellU(0.09, 2217, 0.35, 0.07), bub(0.14, 900, 0.05)],
  // 잠긴 문 덜컹 (열쇠 없이 밀었을 때)
  "ship:locked": () => [nz(0, 0.05, 0.12, "bandpass", 1200, 900, 3), nz(0.1, 0.05, 0.1, "bandpass", 1100, 800, 3), osc("triangle", 0, 0.14, 200, 160, 0.08, lp(900))],
  // 문 열기: 열쇠 돌림 딸깍 둘 → 무거운 철문 삐걱 → 쿵
  "ship:unlock": () => [nz(0, 0.03, 0.14, "bandpass", 2400, 2400, 5), nz(0.12, 0.04, 0.12, "bandpass", 1600, 1600, 5), creak(0.25, 0.9, 140, 0.1), ...uthump(1.1, 90, 0.12, 0.4)],
  // 성과급 보관실 상자: 뚜껑 탁 + 물 먹은 동전이 쏟아지는 종소리 오르막 + 거품
  "ship:vault": () => [osc("triangle", 0, 0.1, 420, 320, 0.1, lp(1400)), ...arp(0.12, [1175, 1397, 1760, 2093, 2637], 0.07, 0.4, 0.06), ...bubbles("vault", 0.2, 8, 0.6, 900, 1800, 0.05, { trend: 1 })],
  // 새는 관: 쉬익 차오름(시전) → 물줄기 콸 (터짐)
  "ship-pipe:cast": () => [nz(0, 0.9, 0.1, "highpass", 3000, 5200, 0, { env: "swell" }), creak(0, 0.45, 300, 0.05)],
  "ship-pipe:hit": () => [nz(0, 0.8, 0.15, "bandpass", 600, 2500, 1, { env: "hold", atk: 0.02 }), slosh(0.1, 0.8, 0.1, 400, 800, 4), ...bubbles("pipe", 0.1, 6, 0.6, 500, 1100, 0.05)],
  // 감전된 정수기 바닥: 웅 낮게 차오름(시전) → 지직 (터짐 — 톱니 웅 + 떨리는 대역 잡음, 네모파는 쓰지 않는다)
  "ship-zap:cast": () => [osc("sawtooth", 0, 0.8, 60, 60, 0.04, { env: "swell", ...lp(600) }), osc("triangle", 0, 0.8, 120, 120, 0.03, { env: "swell", ...lp(800) }), crk(0.45, 0.35, 0.05, 4000)],
  "ship-zap:hit": () => [crk(0, 0.35, 0.14, 2500, 5000), nz(0, 0.3, 0.1, "bandpass", 3000, 1500, 3, { lfo: { hz: 40, cents: 1200, on: "filter" } }), osc("sawtooth", 0, 0.3, 120, 90, 0.06, lp(1200))],

  // ━━ 산호 미로 ━━
  // 들어가기: 해류에 휩쓸려 왼→오 쏴아 + 빙글 도는 저음 → 산호 딸랑딸랑
  "coral:enter": () => [
    nz(0, 1.6, 0.15, "bandpass", 300, 2200, 1, { env: "hold", atk: 0.5, pan: -0.7 }),
    nz(0.3, 1.4, 0.13, "bandpass", 400, 1800, 1, { env: "hold", atk: 0.4, pan: 0.7 }),
    osc("sine", 0, 1.5, 140, 90, 0.08, { env: "hold", atk: 0.3, lfo: { hz: 4, cents: 200, on: "pitch" } }),
    osc("triangle", 0, 1.4, 280, 180, 0.03, { env: "hold", atk: 0.3, ...lp(700) }),
    ...arp(1.45, [2637, 3136, 2349, 3520], 0.08, 0.55, 0.05),
    ...bubbles("coral-in", 1.3, 6, 0.8, 600, 1400, 0.05, { spread: 0.8 }),
  ],
  // 나가기: 위로 올려 주는 해류(밝아짐) + 오르는 산호 딸랑
  "coral:exit": () => [
    nz(0, 1.3, 0.13, "bandpass", 600, 3000, 1, { env: "swell", pan: 0.5 }),
    nz(0.1, 1.2, 0.09, "bandpass", 500, 2400, 1, { env: "swell", pan: -0.5 }),
    ...arp(0.9, [1568, 1760, 2093, 2637], 0.11, 0.5, 0.06),
    ...bubbles("coral-out", 0.3, 8, 1.2, 700, 1600, 0.05, { trend: 1 }),
  ],
  // 판 끝 성공: 산호가 줄줄이 우는 오음계 폭포 + 따뜻한 화음 + 반짝 물결
  "coral:clear": () => [
    ...arp(0, [1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637], 0.09, 0.6, 0.05),
    osc("triangle", 0, 1.6, 262, 262, 0.07, { env: "hold", atk: 0.15, verb: 0.4, ...lp(1200) }),
    osc("triangle", 0, 1.6, 392, 392, 0.05, { env: "hold", atk: 0.15, verb: 0.4, ...lp(1200) }),
    nz(0.4, 1.2, 0.03, "highpass", 5000, 6000, 0, { env: "hold", atk: 0.3 }),
  ],
  // 판 끝 시간 종료: 물살이 잦아듦 + 내려가는 단조 산호 + 낮은 쿵
  "coral:fail": () => [
    nz(0, 1.8, 0.12, "bandpass", 1500, 250, 1.2, { env: "hold", atk: 0.05 }),
    ...arp(0.3, [1568, 1319, 1175, 932], 0.32, 0.8, 0.06),
    ...uthump(1.7, 70, 0.14, 0.5),
  ],
  // 거점 점령 시작: 소라 나팔 오름 + 딸랑
  "coral:capStart": () => [osc("triangle", 0, 0.5, 392, 523, 0.12, { env: "hold", atk: 0.05, verb: 0.35, ...lp(1400) }), osc("sine", 0, 0.5, 196, 262, 0.06, { env: "hold", atk: 0.05 }), ...bellU(0.35, 1568, 0.5, 0.08), ...bubbles("cap-s", 0.1, 4, 0.3, 600, 1200, 0.05)],
  // 지키는 중 틱: 부드러운 산호 똑 (0.4초 간격 이상)
  "coral:capTick": () => [osc("sine", 0, 0.14, 1175, 1175, 0.07, { atk: 0.002, verb: 0.3 }), osc("triangle", 0, 0.08, 587, 587, 0.03, lp(1500))],
  // 점령 완료: 짧은 산호 화음 + 휘감는 물살 + 쿵
  "coral:capDone": () => [...bellU(0, 1047, 0.8, 0.08), ...bellU(0.04, 1319, 0.8, 0.07), ...bellU(0.08, 1568, 0.9, 0.07), nz(0, 0.6, 0.08, "bandpass", 600, 1600, 1, { env: "swell" }), ...uthump(0, 110, 0.1, 0.35)],
  // 물살 바뀜 3초 전: 낮은 꿀렁이 커지고 딱총새우 타닥이 잦아짐 + 뚜…뚜…
  "coral:curWarn": () => [
    nz(0, 1.5, 0.12, "lowpass", 200, 900, 0, { env: "swell", lfo: { hz: 2, cents: 500, on: "filter" } }),
    crk(0, 1.5, 0.08, 3000, 3500, { env: "swell" }),
    osc("sine", 0, 0.18, 659, 659, 0.08, { verb: 0.3 }),
    osc("sine", 0.5, 0.18, 659, 659, 0.08, { verb: 0.3 }),
    osc("sine", 1.0, 0.25, 784, 784, 0.09, { verb: 0.3 }),
  ],
  // 물살 바뀜: 한쪽에서 다른 쪽으로 쓸려 가는 쏴아 (dir 방향)
  "coral:curShift": (o: DeepOpt) => {
    const d = (o.dir ?? 1) >= 0 ? 1 : -1;
    return [
      ...[0, 1, 2, 3, 4].map((i) => nz(i * 0.12, 0.6, 0.11, "bandpass", 700 + i * 200, 2400 - i * 200, 1.1, { env: "hold", atk: 0.15, pan: d * (-0.8 + i * 0.4) })),
      osc("sine", 0, 1.0, 120, 90, 0.08, { env: "hold", atk: 0.1 }),
      osc("triangle", 0, 0.9, 240, 180, 0.03, { env: "hold", atk: 0.1, ...lp(600) }),
    ];
  },
  // 물살 탐(+40%): 오르는 쉬익 + 신나는 사인 + 꼬리 거품
  "coral:curRide": () => [nz(0, 0.5, 0.13, "bandpass", 500, 2500, 1.2, { env: "swell" }), osc("sine", 0, 0.45, 330, 660, 0.07, lp(2000)), ...bubbles("ride", 0.25, 6, 0.35, 900, 1600, 0.05, { trend: 1 })],
  // 물살 거스름: 버티는 무거운 물살 + 힘주는 낮은 톱니
  "coral:curAgainst": () => [nz(0, 0.7, 0.13, "bandpass", 1200, 500, 1.4, { env: "hold", atk: 0.05, lfo: { hz: 5, cents: 400, on: "filter" } }), osc("sawtooth", 0, 0.7, 110, 98, 0.05, { env: "hold", atk: 0.05, ...lp(500) })],
  // 소용돌이: 빙글 도는 물살(필터 크게 흔들림) + 내려가는 사인 + 휘말린 거품
  "coral:whirl": () => [
    nz(0, 1.6, 0.14, "bandpass", 400, 500, 2, { env: "hold", atk: 0.3, lfo: { hz: 3, cents: 1200, on: "filter" } }),
    osc("sine", 0, 1.5, 220, 110, 0.08, { env: "hold", atk: 0.2, lfo: { hz: 3, cents: 300, on: "pitch" } }),
    ...bubbles("whirl", 0.2, 10, 1.2, 400, 1100, 0.05, { spread: 0.9 }),
  ],
  // 무너지는 통로: 산호 부스러짐 타닥 + 쿵 쿵 + 깨진 산호 딸랑
  "coral:collapse": () => [
    crk(0, 0.8, 0.12, 2000, 800),
    ...uthump(0, 70, 0.14, 0.7),
    ...uthump(0.25, 60, 0.11, 0.6),
    nz(0, 1.0, 0.05, "lowpass", 800, 150),
    ...arp(0.12, [3520, 2960, 3136, 2489], 0.07, 0.2, 0.025),
  ],
  // 독 장판: 낮게 끓는 거품 + 끈적한 쉬익 + 어긋난 두 음
  "coral:poison": () => [
    ...bubbles("poison", 0, 10, 1.0, 180, 380, 0.08),
    osc("sawtooth", 0, 1.0, 92, 88, 0.05, { env: "hold", atk: 0.1, flt: { type: "bandpass", f0: 600, f1: 600, q: 6 }, lfo: { hz: 7, cents: 800, on: "filter" } }),
    osc("sine", 0.1, 0.6, 466, 466, 0.04, { env: "hold", atk: 0.1 }),
    osc("sine", 0.1, 0.6, 494, 494, 0.04, { env: "hold", atk: 0.1 }),
  ],
  // 「해류의 주인 대왕문어」 등장: 빨아들이는 저음 + 빨판 쩍쩍 + 낮은 신음
  "octo:appear": () => [
    nz(0, 1.0, 0.12, "lowpass", 200, 700, 0, { env: "swell" }),
    osc("sine", 0, 1.6, 73, 65, 0.18, { env: "hold", atk: 0.2 }),
    osc("triangle", 0, 1.5, 146, 130, 0.06, { env: "hold", atk: 0.2, ...lp(600) }),
    nz(1.0, 0.18, 0.1, "bandpass", 900, 600, 3, { lfo: { hz: 18, cents: 600, on: "filter" } }),
    nz(1.25, 0.18, 0.1, "bandpass", 800, 500, 3, { lfo: { hz: 18, cents: 600, on: "filter" } }),
    osc("sawtooth", 0.6, 1.2, 110, 82, 0.04, { env: "hold", atk: 0.3, lfo: { hz: 4, cents: 120, on: "pitch" }, ...lp(500) }),
  ],
  // 먹물: 몸을 쥐어짜는 쭈욱 · 먹물 펑 + 퍼지는 구름
  "octo-ink:cast": () => [nz(0, 0.7, 0.12, "bandpass", 300, 1200, 2, { env: "swell" }), nz(0.55, 0.15, 0.08, "bandpass", 900, 600, 3, { lfo: { hz: 20, cents: 500, on: "filter" } })],
  "octo-ink:hit": () => [...uthump(0, 140, 0.18, 0.4), nz(0, 0.9, 0.14, "lowpass", 1500, 200, 0, { env: "hold", atk: 0.02 }), ...bubbles("ink", 0.05, 7, 0.6, 300, 800, 0.06)],
  // 촉수 휩쓸기: 감아올리는 저음 + 빨판 딱딱 · 왼→오 휘익 + 쿵
  "octo-sweep:cast": () => [osc("sine", 0, 0.6, 90, 140, 0.12, { env: "swell" }), osc("triangle", 0, 0.6, 180, 280, 0.04, { env: "swell", ...lp(700) }), crk(0.1, 0.5, 0.08, 1200, 900)],
  "octo-sweep:hit": () => [nz(0, 0.45, 0.14, "bandpass", 300, 2000, 1.3, { pan: -0.7 }), nz(0.15, 0.45, 0.14, "bandpass", 400, 1800, 1.3, { pan: 0.7 }), ...uthump(0.35, 85, 0.16, 0.4)],
  // 촉수 8개 내려찍기: 촉수 솟는 저음 + 경고 맥박 · 좌우로 8번 쿵쿵
  "octo-slam8:cast": () => [
    osc("sine", 0, 1.0, 60, 120, 0.14, { env: "swell" }),
    osc("triangle", 0, 1.0, 120, 240, 0.05, { env: "swell", ...lp(800) }),
    ...[0.2, 0.45, 0.7].map((t, i) => nz(t, 0.15, 0.08, "bandpass", 900 - i * 100, 600, 3, { lfo: { hz: 18, cents: 600, on: "filter" }, pan: i % 2 ? 0.6 : -0.6 })),
  ],
  "octo-slam8:hit": () =>
    Array.from({ length: 8 }, (_, i) => {
      const t = i * 0.09;
      const p = (i % 2 ? 1 : -1) * (0.3 + (i % 4) * 0.15);
      return [osc("sine", t, 0.3, 160 - i * 6, 70 - i * 2, 0.1, { glide: 0.1, pan: p }), osc("triangle", t, 0.18, 300 - i * 10, 150, 0.04, { pan: p, ...lp(900) }), nz(t, 0.12, 0.05, "lowpass", 700, 120, 0, { pan: p })];
    }).flat(),

  // ━━ 심해 잠수 ━━
  // 들어가기: 첨벙 → 먹먹해짐 → 헬멧 숨 쉬익·날숨 거품 + 가라앉는 저음
  "dive:enter": () => [
    nz(0, 0.3, 0.18, "highpass", 2000, 800),
    nz(0, 0.4, 0.13, "lowpass", 1500, 400),
    nz(0.1, 1.0, 0.09, "lowpass", 2500, 300, 0, { env: "hold", atk: 0.05 }),
    ...bubbles("dive-splash", 0.08, 8, 0.6, 500, 1400, 0.06),
    ...breath("dive-in", 1.0, 0.1),
    osc("sine", 0.9, 2.1, 220, 110, 0.06, { env: "hold", atk: 0.4 }),
    osc("triangle", 0.9, 2.0, 440, 220, 0.02, { env: "hold", atk: 0.4, ...lp(700) }),
  ],
  // [올라가기]: 빠른 숨 + 떠오르는 거품 떼 + 밝아짐 → 푸하
  "dive:ascend": () => [
    nz(0, 0.35, 0.08, "bandpass", 500, 900, 2, { env: "swell" }),
    nz(0.4, 0.35, 0.08, "bandpass", 520, 950, 2, { env: "swell" }),
    ...bubbles("ascend", 0.2, 16, 1.6, 400, 1700, 0.06, { trend: 1 }),
    nz(0.3, 1.5, 0.09, "lowpass", 300, 3000, 0, { env: "swell" }),
    nz(1.8, 0.45, 0.14, "bandpass", 800, 1600, 1.4),
    nz(1.8, 0.3, 0.1, "highpass", 1800, 1000),
  ],
  // 산소 0 → 구조선이 끌어올림: 헬멧 경보 두 번 → 윈치 따르르륵 + 밧줄 삐걱 + 끌려 올라가는 쉬익 + 배 엔진 → 헉 들숨
  "dive:rescue": () => [
    ...[0, 0.3].flatMap((t) => [osc("triangle", t, 0.14, 880, 880, 0.08, lp(1500)), osc("triangle", t + 0.15, 0.14, 660, 660, 0.08, lp(1500))]),
    ...Array.from({ length: 10 }, (_, i) => nz(0.7 + i * 0.075, 0.025, 0.1, "bandpass", 2500, 2500, 4)),
    creak(0.7, 0.8, 200, 0.06),
    nz(0.8, 1.3, 0.11, "lowpass", 200, 2000, 0, { env: "swell" }),
    osc("sawtooth", 0.9, 1.5, 60, 66, 0.05, { env: "hold", atk: 0.3, lfo: { hz: 20, cents: 200, on: "pitch" }, ...lp(350) }),
    ...bubbles("rescue", 0.9, 10, 1.2, 500, 1500, 0.05, { trend: 1 }),
    nz(2.2, 0.35, 0.13, "bandpass", 900, 1800, 1.6, { env: "swell" }),
  ],
  // 20m마다 몬스터 떼가 통로 막음: 쿵 + 와글와글 + 바위 부스러기 + 으르렁
  "dive:gateBlock": () => [...uthump(0, 70, 0.22, 0.7), crk(0, 0.5, 0.1, 2500, 2000), osc("sawtooth", 0.05, 0.7, 98, 92, 0.05, { env: "hold", atk: 0.05, lfo: { hz: 30, cents: 300, on: "pitch" }, ...lp(600) }), nz(0.1, 0.7, 0.08, "lowpass", 900, 200)],
  // 다 잡아 열림: 막힌 게 스르륵 풀림 + 오르는 소나 셋 + 풀려나는 거품
  "dive:gateOpen": () => [nz(0, 0.6, 0.08, "lowpass", 300, 1200, 0, { env: "swell" }), ...[784, 988, 1175].flatMap((hz, i) => [osc("sine", 0.2 + i * 0.12, 0.6, hz, hz, 0.07, { atk: 0.002, verb: 0.5 })]), ...bubbles("gate-open", 0.25, 8, 0.6, 600, 1400, 0.05, { trend: 1 })],
  // 100m 수문장 등장: 깊은 뿔나팔 + 쇠사슬 쩔렁 + 쿵 + 먼 울부짖음
  "dive:warden": () => [
    osc("sawtooth", 0, 1.3, 73, 71, 0.07, { env: "hold", atk: 0.15, ...lp(600) }),
    osc("triangle", 0, 1.3, 110, 108, 0.12, { env: "hold", atk: 0.15, ...lp(700) }),
    ...bellU(0.5, 523, 0.4, 0.06),
    ...bellU(0.6, 740, 0.35, 0.05),
    ...uthump(1.2, 55, 0.2, 0.7),
    osc("sine", 1.3, 1.0, 330, 220, 0.05, { env: "hold", atk: 0.2, lfo: { hz: 6, cents: 80, on: "pitch" }, verb: 0.5 }),
  ],
  // 산소 25% 아래 (0.7초마다): 심장 쿵쿵 + 헬멧 삑
  "dive:o2Low": () => [
    osc("sine", 0, 0.16, 70, 45, 0.18),
    osc("triangle", 0, 0.12, 140, 90, 0.07, lp(500)),
    osc("sine", 0.16, 0.16, 65, 42, 0.14),
    osc("triangle", 0.16, 0.12, 130, 84, 0.05, lp(500)),
    osc("triangle", 0.4, 0.12, 1320, 1320, 0.08, lp(3000)),
  ],
  // 공기 주머니 +25: 크게 들이쉼 + 꿀떡 + 안도의 두 음 + 내쉼
  "dive:airPocket": () => [nz(0, 0.35, 0.12, "bandpass", 400, 1400, 1.5, { env: "swell" }), bub(0.33, 300, 0.12), ...bellU(0.38, 1047, 0.4, 0.07), ...bellU(0.5, 1568, 0.5, 0.07), nz(0.6, 0.5, 0.06, "bandpass", 800, 400, 1.5, { env: "hold", atk: 0.05 })],
  // 산소 거품 기둥: 줄기차게 오르는 거품 + 쉬이 탄산 + 오르는 사인
  "dive:bubbleColumn": () => [...bubbles("column", 0, 22, 1.4, 500, 1300, 0.05, { trend: 1, spread: 0.2 }), nz(0, 1.4, 0.05, "bandpass", 900, 1400, 1, { env: "hold", atk: 0.2 }), osc("sine", 0, 1.3, 523, 1047, 0.04, { env: "hold", atk: 0.2 })],
  // 수압 ×1.5 (250m): 먹먹하게 눌림 + 헬멧 삐걱 + 귀 웅-
  "dive:press1": () => [
    nz(0, 1.2, 0.1, "lowpass", 800, 250, 0, { env: "hold", atk: 0.1 }),
    osc("sine", 0, 1.4, 110, 82, 0.14, { env: "hold", atk: 0.15 }),
    osc("triangle", 0, 1.3, 220, 164, 0.05, { env: "hold", atk: 0.15, ...lp(700) }),
    creak(0.3, 0.5, 320, 0.06),
    osc("sine", 0.1, 1.2, 1200, 900, 0.025, { env: "hold", atk: 0.3, lfo: { hz: 3, cents: 40, on: "pitch" } }),
  ],
  // 수압 ×2 (500m): 더 낮고 길게 눌림 + 삐걱 둘 + 쇠 신음 + 쿵
  "dive:press2": () => [
    nz(0, 1.8, 0.11, "lowpass", 600, 160, 0, { env: "hold", atk: 0.1 }),
    osc("sine", 0, 1.9, 82, 55, 0.16, { env: "hold", atk: 0.2 }),
    osc("triangle", 0, 1.8, 164, 110, 0.06, { env: "hold", atk: 0.2, ...lp(600) }),
    creak(0.3, 0.5, 300, 0.06),
    creak(0.9, 0.6, 260, 0.06),
    osc("sawtooth", 0.5, 1.2, 98, 92, 0.03, { env: "hold", atk: 0.3, ...lp(400) }),
    ...uthump(1.5, 50, 0.14, 0.5),
  ],
  // 진주 줍기: 맑은 물 먹은 종 둘 + 톡
  "dive:pearl": () => [...bellU(0, 1760, 0.35, 0.09), ...bellU(0.05, 2637, 0.3, 0.06), bub(0, 1100, 0.04)],
  // 잠긴 상자 열기: 자물쇠 달칵 + 뚜껑 삐걱 + 반짝 + 빠져나오는 거품
  "dive:chestOpen": () => [nz(0, 0.05, 0.14, "bandpass", 1800, 1200, 3), osc("triangle", 0, 0.1, 500, 400, 0.08, lp(1500)), creak(0.12, 0.5, 170, 0.08), ...arp(0.55, [1319, 1568, 2093], 0.07, 0.5, 0.06), ...bubbles("chest", 0.5, 6, 0.5, 700, 1300, 0.05, { trend: 1 })],
  // 손전등 배터리: 지지직 깜빡 + 내려가는 삑 + 딸깍딸깍
  "dive:torchLow": () => [crk(0, 0.4, 0.12, 3000, 2500), osc("sawtooth", 0, 0.35, 120, 120, 0.025, { flt: { type: "bandpass", f0: 1800, f1: 1800, q: 4 } }), osc("triangle", 0.35, 0.18, 660, 440, 0.07, lp(2000)), nz(0.6, 0.02, 0.1, "bandpass", 2500, 2500, 3), nz(0.75, 0.02, 0.1, "bandpass", 2300, 2300, 3)],
  // 그림자 추격: 다가오는 저음 부풀음 + 어긋난 두 음 → 휙 스쳐 감
  "dive:shadow": () => [
    osc("sine", 0, 1.8, 55, 49, 0.16, { env: "swell" }),
    osc("triangle", 0, 1.8, 110, 98, 0.06, { env: "swell", ...lp(500) }),
    nz(0, 1.8, 0.08, "lowpass", 150, 500, 0, { env: "swell" }),
    osc("sine", 0.3, 1.5, 233, 233, 0.03, { env: "swell" }),
    osc("sine", 0.3, 1.5, 247, 247, 0.03, { env: "swell" }),
    nz(1.8, 0.4, 0.14, "bandpass", 400, 2000, 1.2, { pan: 0.6 }),
  ],

  // ━━ 해구의 결재권자 ━━
  // 들어가기: 엘리베이터 띵·동(물 먹음) → 문 스르륵 + 내려가는 웅- → 해구 문 쿵 → 결재판 사락사락 + 집게 딸깍
  "trench:enter": () => [
    ...bellU(0, 659, 0.6, 0.1),
    ...bellU(0.25, 523, 0.7, 0.1),
    nz(0.8, 0.5, 0.08, "bandpass", 600, 300, 1.2),
    osc("sine", 0.8, 0.9, 220, 110, 0.06, { env: "hold", atk: 0.2 }),
    ...uthump(1.65, 55, 0.22, 0.8),
    nz(1.65, 0.6, 0.08, "lowpass", 400, 100),
    paper(2.35, 0.1),
    paper(2.52, 0.09),
    nz(2.72, 0.03, 0.12, "bandpass", 2200, 2200, 4),
    osc("triangle", 2.72, 0.06, 1200, 900, 0.05, lp(2500)),
  ],
  // 나가기: 엘리베이터 올라가는 웅- + 오르는 띵동 + 문 닫힘
  "trench:exit": () => [osc("sine", 0, 1.3, 110, 330, 0.07, { env: "hold", atk: 0.2 }), osc("triangle", 0, 1.3, 220, 660, 0.025, { env: "hold", atk: 0.2, ...lp(900) }), ...bellU(1.2, 523, 0.5, 0.09), ...bellU(1.42, 784, 0.7, 0.09), nz(1.9, 0.4, 0.07, "bandpass", 400, 250, 1.2)],
  // 판 끝 성공(결재 완료): 큰 승인 도장 + 물 먹은 화음 + 먹먹한 박수
  "trench:clear": () => [
    ...stamp("tr-clear", 0, 0.18, 2),
    ...arp(0.35, [523, 659, 784, 1047], 0.06, 1.4, 0.06),
    ...[0.5, 0.62, 0.71, 0.83, 0.92, 1.05].map((t) => nz(t, 0.05, 0.08, "bandpass", 1100, 800, 1.5)),
  ],
  // 판 끝 시간 종료: 퇴근 안내 띵동댕동(낮게) + 형광등 딸깍 꺼짐·지직 + 문 쿵
  "trench:timeup": () => [
    ...[392, 330, 349, 262].flatMap((hz, i) => tri(i * 0.32, hz, 0.5, 0.11)),
    nz(1.45, 0.02, 0.14, "bandpass", 2200, 2200, 4),
    crk(1.47, 0.4, 0.08, 3000, 2000),
    osc("sawtooth", 1.47, 0.5, 120, 110, 0.02, { flt: { type: "bandpass", f0: 2400, f1: 1200, q: 4 } }),
    ...uthump(2.0, 60, 0.14, 0.5),
  ],
  // 보스 등장: 회전의자 끼익 돌아 앉음 + 「흠흠」 헛기침 + 해구 저음 부풀음 + 인주 톡
  "kyul:appear": () => [
    creak(0, 0.6, 210, 0.08),
    ...[0.75, 0.95].flatMap((t) => [nz(t, 0.12, 0.1, "bandpass", 400, 350, 3), osc("sawtooth", t, 0.12, 140, 120, 0.04, lp(500))]),
    osc("sine", 0, 1.8, 49, 46, 0.16, { env: "swell" }),
    osc("triangle", 0, 1.8, 98, 92, 0.06, { env: "swell", ...lp(500) }),
    nz(1.6, 0.04, 0.1, "bandpass", 1600, 900, 2),
  ],
  // 단계 전환 「야근 각이네요.」: 느린 째깍 + 어두워지는 어긋난 화음 + 형광등 지직 → 딸깍
  "kyul:phase2": () => [
    ...[0, 0.45, 0.9, 1.35].map((t, i) => osc("sine", t, 0.05, i % 2 ? 1100 : 1500, i % 2 ? 1100 : 1500, 0.06, lp(2200))),
    osc("triangle", 0, 1.8, 330, 165, 0.08, { env: "hold", atk: 0.2, verb: 0.4, ...lp(900) }),
    osc("triangle", 0, 1.8, 349, 175, 0.06, { env: "hold", atk: 0.2, verb: 0.4, ...lp(900) }),
    crk(0.8, 0.6, 0.08, 3000, 2000),
    nz(1.6, 0.02, 0.14, "bandpass", 2200, 2200, 4),
  ],
  // 단계 전환 「이제부터 제가 직접 봅니다.」(분노): 안경 찰칵 → 수압 굉음 부풀음 + 셋잇단 불협(트라이톤) + 큰 쿵 + 거품 폭발
  "kyul:phase3": () => [
    nz(0, 0.03, 0.12, "bandpass", 3000, 3000, 4),
    nz(0.1, 1.2, 0.14, "lowpass", 150, 800, 0, { env: "swell" }),
    osc("triangle", 0.2, 1.8, 147, 147, 0.1, { env: "hold", atk: 0.3, ...lp(900) }),
    osc("triangle", 0.2, 1.8, 208, 208, 0.08, { env: "hold", atk: 0.3, ...lp(900) }),
    ...uthump(1.3, 45, 0.24, 0.9),
    ...bubbles("kyul-p3", 1.35, 10, 0.7, 250, 900, 0.06),
  ],
  // 부하 소환 「결재 대기 서류 유령」: 서류 떼 사락사락 + 유령 우우-
  "kyul:ghost": () => [paper(0, 0.08, 0.14, -0.4), paper(0.1, 0.07, 0.14, 0.4), paper(0.2, 0.06, 0.14, 0), osc("sine", 0.1, 0.9, 440, 392, 0.07, { env: "swell", lfo: { hz: 6, cents: 50, on: "pitch" }, verb: 0.6 }), osc("triangle", 0.15, 0.85, 660, 588, 0.025, { env: "swell", verb: 0.5, ...lp(1500) })],
  // 피해 구간 상자 열림 (20·40·60·80·100%) — 구간마다 음이 하나씩 늘고 높아진다, 100%는 쿵 + 반짝 물결까지
  "kyul:box20": () => [nz(0, 0.04, 0.12, "bandpass", 1800, 1200, 3), ...arp(0.06, [784, 988], 0.08, 0.45, 0.07)],
  "kyul:box40": () => [nz(0, 0.04, 0.12, "bandpass", 1800, 1200, 3), ...arp(0.06, [784, 988, 1175], 0.08, 0.45, 0.07)],
  "kyul:box60": () => [nz(0, 0.04, 0.12, "bandpass", 1900, 1300, 3), ...arp(0.06, [880, 1047, 1319, 1568], 0.075, 0.5, 0.065)],
  "kyul:box80": () => [nz(0, 0.04, 0.13, "bandpass", 2000, 1400, 3), ...arp(0.06, [988, 1175, 1480, 1760, 1976], 0.07, 0.5, 0.06)],
  "kyul:box100": () => [
    ...uthump(0, 80, 0.14, 0.4),
    nz(0, 0.05, 0.13, "bandpass", 2000, 1400, 3),
    ...arp(0.08, [1047, 1319, 1568, 2093, 2637, 3136], 0.07, 0.6, 0.055),
    nz(0.3, 1.0, 0.03, "highpass", 5000, 6500, 0, { env: "hold", atk: 0.2 }),
  ],
  // ① 결재 들어갑니다: 도장 그림자가 드리움(내려오는 먹먹한 바람 + 낮은 웅) · 쾅 · 마지막 큰 도장
  "kyul-approve:cast": () => [nz(0, 0.5, 0.1, "lowpass", 900, 200, 0, { env: "swell" }), osc("sine", 0, 0.5, 165, 110, 0.08, { env: "swell" }), osc("triangle", 0, 0.5, 330, 220, 0.03, { env: "swell", ...lp(700) })],
  "kyul-approve:hit": () => stamp("ap-hit", 0, 0.18, 1),
  "kyul-approve:big": () => [...stamp("ap-big", 0, 0.24, 3), nz(0.02, 0.05, 0.12, "bandpass", 1300, 600, 2), ...bellU(0.1, 196, 1.2, 0.06)],
  // ② 전부 반려입니다: 「쯧쯧」 + 반려 도장 톡 · 서류 나선 촤르륵(좌우로 돌며)
  "kyul-reject:cast": () => [nz(0, 0.03, 0.1, "bandpass", 3500, 3500, 3), nz(0.12, 0.03, 0.1, "bandpass", 3500, 3500, 3), ...uthump(0.35, 160, 0.12, 0.25), nz(0.35, 0.04, 0.1, "bandpass", 1500, 900, 2), paper(0.45, 0.07, 0.3)],
  "kyul-reject:hit": () => [
    ...Array.from({ length: 8 }, (_, i) => paper(i * 0.07, 0.07, 0.16, Math.sin(i * 1.4) * 0.8)),
    nz(0, 0.8, 0.08, "bandpass", 600, 1200, 1.4, { env: "hold", atk: 0.1, lfo: { hz: 4, cents: 900, on: "filter" } }),
  ],
  // ③ 압박 면담: 벽이 조여 옴(내려가는 저음 부풀음 + 벽 삐걱) · 꽉 눌리는 쿵 + 귀 삐-
  "kyul-press:cast": () => [
    osc("sine", 0, 1.4, 98, 73, 0.16, { env: "swell" }),
    osc("triangle", 0, 1.4, 196, 146, 0.06, { env: "swell", ...lp(800) }),
    creak(0.2, 1.0, 140, 0.06),
    nz(0, 1.4, 0.08, "lowpass", 300, 500, 0, { env: "swell" }),
  ],
  "kyul-press:hit": () => [...uthump(0, 50, 0.24, 0.8), nz(0, 0.6, 0.1, "lowpass", 400, 80), creak(0.05, 0.3, 260, 0.06), osc("sine", 0.1, 0.8, 2800, 2790, 0.02, { env: "hold", atk: 0.1 })],
  // ④ 필살기 전결 처리합니다: 바닥 전체 물속 경보(두 음 넷) + 차오르는 굉음 + 거대 도장 그림자 · 거대 「전결」 쾅 + 메아리 + 거품 폭발
  "kyul-final:cast": () => [
    ...[0, 0.5, 1.0, 1.5].flatMap((t) => [osc("triangle", t, 0.24, 466, 466, 0.07, { verb: 0.3, ...lp(1600) }), osc("triangle", t + 0.25, 0.24, 349, 349, 0.07, { verb: 0.3, ...lp(1600) })]),
    nz(0, 2.0, 0.12, "lowpass", 150, 600, 0, { env: "swell" }),
    osc("sine", 0.4, 1.6, 220, 55, 0.1, { env: "hold", atk: 0.3 }),
    osc("triangle", 0.4, 1.6, 440, 110, 0.03, { env: "hold", atk: 0.3, ...lp(800) }),
  ],
  "kyul-final:hit": () => [
    ...uthump(0, 45, 0.2, 1.0),
    ...uthump(0.02, 90, 0.1, 0.5),
    nz(0, 0.1, 0.08, "bandpass", 1200, 600, 2),
    nz(0, 0.9, 0.07, "lowpass", 2000, 100),
    ...uthump(0.5, 50, 0.08, 0.6),
    ...bubbles("final", 0.05, 12, 0.8, 250, 900, 0.04),
  ],
  // ⑤ 오늘 야근 연장이요: 결재서 탁 + 나무 시계 똑딱 · 부숨(찌익 + 바삭 + 오르는 사인) · 못 부숨 → 야근 모드(커피 후루룩 + 불 딸깍 + 어두워지는 저음 + 타닥 자판)
  "kyul-overtime:cast": () => [nz(0, 0.05, 0.12, "bandpass", 1600, 900, 2), ...[0.2, 0.45, 0.7, 0.95].map((t, i) => osc("sine", t, 0.05, i % 2 ? 1200 : 1600, i % 2 ? 1200 : 1600, 0.07, lp(2400)))],
  "kyul-overtime:hit": () => [nz(0, 0.3, 0.13, "bandpass", 2000, 5000, 1.6, { lfo: { hz: 30, cents: 600, on: "filter" } }), crk(0, 0.25, 0.1, 2400, 1500), osc("sine", 0.2, 0.4, 523, 1047, 0.08)],
  "kyul-overtime:fail": () => [
    nz(0, 0.45, 0.1, "lowpass", 600, 1200, 0, { lfo: { hz: 6, cents: 500, on: "filter" } }),
    nz(0.55, 0.02, 0.13, "bandpass", 2200, 2200, 4),
    osc("sine", 0.6, 1.8, 196, 98, 0.1, { env: "hold", atk: 0.15 }),
    osc("triangle", 0.6, 1.8, 392, 196, 0.035, { env: "hold", atk: 0.15, ...lp(700) }),
    ...[1.2, 1.32, 1.41, 1.56, 1.66, 1.8].map((t) => nz(t, 0.02, 0.05, "bandpass", 3000, 3000, 3)),
  ],
  // ⑥ 잠깐 회의 좀 할까요?: 의자 끼이익 둘 + 낮은 웅성(목소리 셋) · 테이블 끌려오는 드르륵 + 쿵
  "kyul-meeting:cast": () => [
    osc("sawtooth", 0, 0.6, 320, 260, 0.05, { env: "hold", atk: 0.05, flt: { type: "bandpass", f0: 1400, f1: 1200, q: 8 }, lfo: { hz: 14, cents: 200, on: "pitch" } }),
    osc("sawtooth", 0.4, 0.5, 280, 240, 0.05, { env: "hold", atk: 0.05, flt: { type: "bandpass", f0: 1300, f1: 1100, q: 8 }, lfo: { hz: 12, cents: 200, on: "pitch" } }),
    ...[130, 147, 165].map((hz, i) => osc("sawtooth", 0.2, 1.1, hz, hz * 1.03, 0.03, { env: "hold", atk: 0.2, lfo: { hz: 3 + i, cents: 100, on: "pitch" }, ...lp(600) })),
  ],
  "kyul-meeting:hit": () => [nz(0, 0.6, 0.14, "bandpass", 250, 180, 3, { env: "hold", atk: 0.05, lfo: { hz: 18, cents: 400, on: "filter" } }), nz(0, 0.6, 0.06, "lowpass", 300, 1200, 0, { env: "swell" }), ...uthump(0.6, 85, 0.18, 0.4)],
  // ⑦ 인사 발령 났습니다: 발령문 3·2·1 (세모파 셋, 마지막 높게) · 나머지 칸 물속 폭발
  "kyul-transfer:cast": () => [...[0, 0.5].flatMap((t) => [...tri(t, 784, 0.25, 0.1), paper(t, 0.04, 0.08)]), ...tri(1.0, 1175, 0.35, 0.11), paper(1.0, 0.05, 0.1)],
  "kyul-transfer:hit": () => [...uthump(0, 60, 0.2, 0.8), nz(0, 0.7, 0.12, "lowpass", 1800, 150), ...bubbles("transfer", 0.05, 14, 0.7, 250, 1000, 0.06), crk(0.05, 0.3, 0.08, 1200, 600)],
  // ⑧ 결재 라인 타세요: 담당→팀장→부장→결재권자 네 단 차오름 · 빛줄기 쓸기(좌→우)
  "kyul-line:cast": () => [
    ...[392, 494, 587, 784].flatMap((hz, i) => [osc("sine", i * 0.3, 0.28, hz, hz, 0.08, { env: "hold", atk: 0.02 }), osc("triangle", i * 0.3, 0.28, hz * 2, hz * 2, 0.025, { env: "hold", atk: 0.02, ...lp(2500) })]),
    osc("sawtooth", 0, 1.2, 98, 98, 0.03, { env: "swell", flt: { type: "lowpass", f0: 400, f1: 1600, q: 3 } }),
  ],
  "kyul-line:hit": () => [osc("sine", 0, 0.8, 1568, 784, 0.07, { lfo: { hz: 12, cents: 50, on: "pitch" } }), ...[-0.75, -0.25, 0.25, 0.75].map((p, i) => nz(i * 0.12, 0.4, 0.08, "bandpass", 1800, 800, 2, { pan: p }))],

  // ━━ 보상 ━━
  // 각인 새기기 얕은: 정 두 번 톡톡 + 작은 종
  "rw:engraveShallow": () => [...[0, 0.18].flatMap((t) => [nz(t, 0.03, 0.12, "bandpass", 3200, 3200, 3), osc("triangle", t, 0.06, 1800, 1700, 0.05, lp(3000))]), ...bellU(0.35, 1047, 0.5, 0.08), ...bubbles("eng-s", 0.35, 3, 0.3, 700, 1100, 0.04)],
  // 깊은: 정 세 번(무겁게) + 두 음 종 + 낮은 부풀음 + 반짝
  "rw:engraveDeep": () => [
    ...[0, 0.16, 0.32].flatMap((t) => [nz(t, 0.04, 0.13, "bandpass", 2600, 2600, 3), osc("triangle", t, 0.08, 1400, 1200, 0.06, lp(2500)), osc("sine", t, 0.12, 300, 200, 0.06)]),
    ...bellU(0.5, 523, 1.0, 0.08),
    ...bellU(0.55, 784, 0.9, 0.07),
    osc("sine", 0.3, 1.2, 131, 131, 0.07, { env: "swell" }),
    nz(0.6, 0.8, 0.03, "highpass", 5000, 6000, 0, { env: "hold", atk: 0.2 }),
  ],
  // 심연: 깊은 저음이 차오름 + 먼 고래 → 정 세 번 쿵 → 빛이 터지듯 오음계 종 폭포 + 화음 깔림 + 반짝 + 떠오르는 거품 → 마지막 소나 핑 메아리
  "rw:engraveAbyss": () => [
    osc("sine", 0, 1.4, 55, 65, 0.12, { env: "swell" }),
    osc("triangle", 0, 1.4, 110, 131, 0.05, { env: "swell", ...lp(600) }),
    osc("triangle", 0, 1.4, 165, 196, 0.03, { env: "swell", ...lp(700) }),
    ...whale(0.1, 180, 240, 1.3, 0.05),
    ...[0.9, 1.1, 1.3].flatMap((t, i) => [nz(t, 0.05, 0.12, "bandpass", 2400, 2400, 3), ...uthump(t, 90 - i * 10, 0.08, 0.3)]),
    ...arp(1.5, [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 2093], 0.07, 1.1, 0.035),
    ...[262, 330, 392, 494].map((hz) => osc("triangle", 1.5, 2.4, hz, hz, 0.035, { env: "hold", atk: 0.3, verb: 0.5, lfo: { hz: 0.8, cents: 8, on: "pitch" }, ...lp(2000) })),
    nz(1.5, 2.0, 0.025, "highpass", 6000, 7000, 0, { env: "hold", atk: 0.4 }),
    ...bubbles("abyss", 1.6, 14, 1.8, 600, 1600, 0.03, { trend: 1 }),
    ...sonar(3.1, 2093, 0.05),
  ],
  // 다시 새기기(굴리는 동안): 다이얼 따르륵(빨랐다 느려짐) + 휘익 + 멈추는 띵 (12/6 효과 바꾸기는 없앴다)
  "rw:reroll": () => [...[0, 0.06, 0.12, 0.18, 0.25, 0.34, 0.45, 0.58].map((t) => osc("sine", t, 0.04, 1400, 1300, 0.06, { atk: 0.002 })), nz(0, 0.6, 0.06, "bandpass", 800, 1600, 1.4, { env: "hold", atk: 0.1 }), ...bellU(0.7, 1319, 0.5, 0.08)],
  // 등급 올리기: 아래서 위로 차오름 + 착지 화음 + 쿵
  "rw:upgrade": () => [osc("sine", 0, 0.8, 262, 1047, 0.08, { env: "swell" }), nz(0, 0.8, 0.06, "lowpass", 300, 3000, 0, { env: "swell" }), ...uthump(0.8, 90, 0.12, 0.35), ...bellU(0.8, 784, 0.8, 0.07), ...bellU(0.82, 988, 0.8, 0.06), ...bellU(0.84, 1175, 0.9, 0.06)],
  // 동료 물고기 획득: 뽀글뽀글 통통 + 반가운 짹짹 + 꼬리 찰랑
  "rw:mate": () => [bub(0, 500, 0.09), bub(0.12, 650, 0.09), bub(0.24, 850, 0.09), osc("sine", 0.35, 0.12, 1046, 1568, 0.07, { glide: 0.06 }), osc("sine", 0.5, 0.12, 1175, 1760, 0.07, { glide: 0.06 }), nz(0.65, 0.15, 0.08, "bandpass", 1200, 700, 1.6)],
  // 수족관 가구 구매: 유리 톡 + 물 붓는 쪼르르 + 여과기 뽀글 + 놓는 쿵
  "rw:aquarium": () => [...bellU(0, 2793, 0.25, 0.07), nz(0.1, 0.8, 0.09, "bandpass", 600, 1200, 1.5, { env: "hold", atk: 0.1, lfo: { hz: 9, cents: 300, on: "filter" } }), ...bubbles("aqua", 0.4, 7, 0.7, 700, 1300, 0.04, { trend: 1 }), ...uthump(1.0, 120, 0.1, 0.3)],
  // 12/6 슬롯 각인 해구(최고 등급 1%): 심연보다 더 깊은 저음 → 쿵 네 번 → 금빛 종 폭포 두 겹 + 긴 화음 + 소나 두 번
  "rw:engraveTrench": () => [
    osc("sine", 0, 1.8, 41, 55, 0.13, { env: "swell" }),
    osc("triangle", 0, 1.8, 82, 110, 0.05, { env: "swell", ...lp(500) }),
    ...whale(0.1, 140, 200, 1.6, 0.05),
    ...[1.1, 1.3, 1.5, 1.7].flatMap((t, i) => [nz(t, 0.05, 0.13, "bandpass", 2200, 2200, 3), ...uthump(t, 80 - i * 8, 0.09, 0.32)]),
    ...arp(1.9, [523, 659, 784, 1047, 1319, 1568, 2093, 2637], 0.06, 1.2, 0.035),
    ...arp(2.15, [784, 988, 1175, 1568, 1976, 2349], 0.07, 1.1, 0.03),
    ...[196, 262, 330, 392, 523].map((hz) => osc("triangle", 1.9, 2.8, hz, hz, 0.03, { env: "hold", atk: 0.3, verb: 0.6, lfo: { hz: 0.7, cents: 8, on: "pitch" }, ...lp(2200) })),
    nz(1.9, 2.2, 0.025, "highpass", 6000, 7500, 0, { env: "hold", atk: 0.4 }),
    ...bubbles("trench", 2.0, 18, 2.0, 600, 1700, 0.03, { trend: 1 }),
    ...sonar(3.6, 2093, 0.05),
    ...sonar(4.1, 1568, 0.04),
  ],
  // 12/6 등급 올리기 실패: 차오르다 꺼지는 소리 + 인장이 바스러지는 치익 + 낮은 둥 (인장만 사라지고 등급은 그대로)
  "rw:upFail": () => [osc("sine", 0, 0.45, 262, 523, 0.07, { env: "swell" }), osc("sine", 0.45, 0.5, 523, 147, 0.07), nz(0.5, 0.35, 0.07, "bandpass", 1800, 500, 1.2), ...uthump(0.55, 70, 0.1, 0.3)],
} satisfies Record<string, (o: DeepOpt) => Layer[]>;

export type DeepSoundEv = keyof typeof SOUNDS;
/** 소리 이름 전부 (검사용) */
export const DEEP_SOUND_EVS = Object.keys(SOUNDS) as DeepSoundEv[];

export function deepSound(ev: DeepSoundEv, o: DeepOpt = {}): Layer[] {
  return SOUNDS[ev](o);
}

// ── 환경음 루프 ──
export type DeepLoop = { /** 한 바퀴 (초). 끝을 넘친 겹은 앞으로 접힌다 */ len: number; layers: Layer[] };
/** 내내 깔리는 소리 (반 바퀴 어긋난 둘이 번갈아 차고 빠져 이음새가 없다) */
const pad = (len: number, mk: (at: number, dur: number) => Layer): Layer[] => [0, len / 2].map((at) => ({ ...mk(at, len), env: "hold" as const, atk: len * 0.4 }));
/** 깊이가 내려갈수록 낮아지는 웅웅 (사인 + 폰용 배음 둘) */
const drone = (len: number, hz: number, g: number): Layer[] => [
  ...pad(len, (at, dur) => osc("sine", at, dur, hz, hz, g, { lfo: { hz: 0.2, cents: 10, on: "pitch" } })),
  ...pad(len, (at, dur) => osc("triangle", at, dur, hz * 2, hz * 2, g * 0.4, lp(hz * 5))),
  ...pad(len, (at, dur) => osc("triangle", at, dur, hz * 3, hz * 3, g * 0.15, lp(hz * 6))),
];

const LOOPS = {
  // 유람선: 출렁이는 복도 물 + 선체 신음·삐걱 + 똑똑 + 저 멀리 물에 잠긴 뽕짝(선상 회식의 흔적)
  ship: (): DeepLoop => {
    const len = 10;
    return {
      len,
      layers: [
        ...pad(len, (at, dur) => slosh(at, dur, 0.07, 250, 500, 0.3)),
        ...drone(len, 73, 0.05),
        creak(1.2, 1.1, 130, 0.05),
        creak(5.8, 0.9, 170, 0.04),
        plip(2.6, 1300, 0.04),
        plip(3.4, 1150, 0.035),
        plip(7.1, 1400, 0.04),
        plip(8.8, 1250, 0.03),
        ...[392, 440, 392, 330, 294].map((hz, i) => osc("triangle", 4 + i * 0.28, 0.26, hz, hz, 0.03, { atk: 0.01, ...lp(500) })),
        nz(3.0, 2.5, 0.05, "bandpass", 500, 300, 1.4, { env: "hold", atk: 0.8 }),
        crk(6.5, 0.15, 0.04, 2500),
      ],
    };
  },
  // 유람선 물 차오름 (2분 동안 점점 — 크기 0.2→1, 로우패스 400→1800Hz는 재생 쪽에서)
  shipFlood: (): DeepLoop => {
    const len = 6;
    return {
      len,
      layers: [
        ...pad(len, (at, dur) => nz(at, dur, 0.11, "bandpass", 300, 700, 1.5, { lfo: { hz: 2.3, cents: 700, on: "filter" } })),
        ...pad(len, (at, dur) => nz(at, dur, 0.06, "lowpass", 900, 900)),
        ...bubbles("flood-loop", 0, 18, len, 200, 520, 0.05),
      ],
    };
  },
  // 산호 미로: 좌우로 오가는 물살 + 딱총새우 타닥(진짜 산호초 소리) + 드문 산호 딸랑 + 작은 물고기 + 따뜻한 저음
  coral: (): DeepLoop => {
    const len = 12;
    const r = rngOf("coral-loop");
    return {
      len,
      layers: [
        ...pad(len, (at, dur) => nz(at, dur, 0.07, "bandpass", 500, 900, 1.3, { pan: at ? 0.6 : -0.6, lfo: { hz: 0.25, cents: 700, on: "filter" } })),
        ...pad(len, (at, dur) => crk(at, dur, 0.05, 3500)),
        ...drone(len, 131, 0.035),
        ...[2093, 2637, 3136, 2349, 3520, 2794].flatMap((hz, i) => bellU(0.8 + i * 1.9 + r() * 0.6, hz, 0.6, 0.025, { pan: r() * 1.2 - 0.6 })),
        ...[2.2, 6.7, 9.9].map((t) => osc("sine", t, 0.09, 1200, 1700, 0.025, { glide: 0.05, pan: r() - 0.5 })),
      ],
    };
  },
  // 잠수 1 얕은 바다: 머리 위 파도 일렁 + 햇살 반짝 + 가벼운 거품 + 헬멧 숨 둘 (웅웅 196Hz)
  dive1: (): DeepLoop => {
    const len = 10;
    return {
      len,
      layers: [
        ...pad(len, (at, dur) => nz(at, dur, 0.08, "lowpass", 600, 900, 0, { lfo: { hz: 0.2, cents: 500, on: "filter" } })),
        ...pad(len, (at, dur) => nz(at, dur, 0.015, "highpass", 4000)),
        ...drone(len, 196, 0.03),
        ...bubbles("d1", 0, 10, len, 900, 1600, 0.03),
        ...breath("d1-b1", 0.5, 0.06),
        ...breath("d1-b2", 5.5, 0.06),
      ],
    };
  },
  // 잠수 2 해초 숲: 흔들리는 물살 + 해초 삐걱 타닥 + 작은 물고기 짹 + 숨 (웅웅 147Hz)
  dive2: (): DeepLoop => {
    const len = 10;
    return {
      len,
      layers: [
        ...pad(len, (at, dur) => nz(at, dur, 0.07, "bandpass", 400, 700, 1.3, { lfo: { hz: 0.15, cents: 600, on: "filter" } })),
        ...pad(len, (at, dur) => crk(at, dur, 0.03, 800)),
        ...drone(len, 147, 0.035),
        ...[1.4, 3.9, 6.2, 8.5].map((t, i) => osc("sine", t, 0.08, 1200 + i * 80, 1600 + i * 80, 0.025, { glide: 0.05, pan: i % 2 ? 0.5 : -0.5 })),
        ...breath("d2-b1", 1.0, 0.055, 0.9),
        ...breath("d2-b2", 6.0, 0.055, 0.9),
      ],
    };
  },
  // 잠수 3 난파선 무덤: 쇠 신음 + 먼 쇠 울림(메아리) + 모래 쉬이 + 무거운 숨 (웅웅 110Hz)
  dive3: (): DeepLoop => {
    const len = 10;
    return {
      len,
      layers: [
        ...drone(len, 110, 0.045),
        ...pad(len, (at, dur) => nz(at, dur, 0.03, "lowpass", 400, 400)),
        creak(1.5, 1.4, 95, 0.05),
        creak(6.4, 1.2, 120, 0.04),
        ...echo(bellU(3.2, 311, 0.9, 0.04), 2, 0.5, 0.4),
        ...echo(bellU(7.5, 277, 0.9, 0.035), 1, 0.5, 0.4),
        ...breath("d3-b1", 0.2, 0.05, 0.8),
        ...breath("d3-b2", 5.2, 0.05, 0.8),
      ],
    };
  },
  // 잠수 4 열수 지대: 분출구 우르릉 + 보글보글 끓음 + 쉬익 + 가끔 확 뿜어냄 (웅웅 82Hz)
  dive4: (): DeepLoop => {
    const len = 10;
    return {
      len,
      layers: [
        ...drone(len, 82, 0.05),
        ...pad(len, (at, dur) => nz(at, dur, 0.09, "lowpass", 250, 250, 3, { lfo: { hz: 1.5, cents: 500, on: "filter" } })),
        ...pad(len, (at, dur) => nz(at, dur, 0.02, "highpass", 2500)),
        ...bubbles("d4", 0, 25, len, 250, 700, 0.03),
        nz(6.0, 1.2, 0.08, "bandpass", 400, 1400, 1.2, { env: "swell" }),
        ...breath("d4-b1", 2.0, 0.045, 0.75),
      ],
    };
  },
  // 잠수 5 심연: 아주 낮은 웅웅(폰용 배음) + 먼 고래 울음과 대답 + 드문 핑 + 느린 숨 하나 (웅웅 65Hz)
  dive5: (): DeepLoop => {
    const len = 12;
    return {
      len,
      layers: [
        ...drone(len, 65, 0.06),
        ...whale(2.0, 180, 120, 3.0, 0.05, -0.4),
        ...whale(7.0, 140, 190, 2.6, 0.04, 0.4),
        ...sonar(5.0, 1760, 0.02),
        ...breath("d5-b1", 9.0, 0.04, 0.7),
      ],
    };
  },
  // 해구의 결재권자: 해구 저음(49Hz + 배음) + 형광등 웅- + 가끔 지직 깜빡 + 먼 자판·서류 + 수압 삐걱
  trench: (): DeepLoop => {
    const len = 8;
    return {
      len,
      layers: [
        ...drone(len, 49, 0.08),
        ...pad(len, (at, dur) => osc("sawtooth", at, dur, 120, 120, 0.014, { flt: { type: "bandpass", f0: 2400, f1: 2400, q: 4 } })),
        crk(2.1, 0.25, 0.06, 3000),
        crk(5.6, 0.35, 0.05, 3000),
        ...[6.3, 6.42, 6.5, 6.66, 6.75, 6.9].map((t) => nz(t, 0.02, 0.02, "bandpass", 3000, 3000, 3)),
        paper(3.5, 0.03, 0.2),
        creak(4.4, 1.0, 85, 0.03),
      ],
    };
  },
  // 야근 모드 20초 (해구 루프 위에): 더 낮은 어둠 + 나무 시계 똑딱 + 느린 자판
  trenchOt: (): DeepLoop => {
    const len = 6;
    return {
      len,
      layers: [
        ...drone(len, 41, 0.06),
        ...Array.from({ length: 12 }, (_, i) => osc("sine", i * 0.5, 0.04, i % 2 ? 1100 : 1500, i % 2 ? 1100 : 1500, 0.03, lp(2200))),
        ...[1.1, 1.3, 1.45, 3.7, 3.85, 4.1].map((t) => nz(t, 0.02, 0.03, "bandpass", 2800, 2800, 3)),
      ],
    };
  },
} satisfies Record<string, () => DeepLoop>;

export type DeepLoopId = keyof typeof LOOPS;
export const DEEP_LOOP_IDS = Object.keys(LOOPS) as DeepLoopId[];
/** 잠수 깊이 구간 → 루프 (0~ 얕은 바다 · 해초 숲 · 난파선 무덤 · 열수 지대 · 심연). 구간 경계 m는 기획 확정 뒤 맞춘다 */
export const DIVE_ZONE_LOOPS: DeepLoopId[] = ["dive1", "dive2", "dive3", "dive4", "dive5"];
export function deepLoop(id: DeepLoopId): DeepLoop {
  return LOOPS[id]();
}
/** 유람선 물 차오름: 지난 초 → 루프 크기·로우패스 (SHIP_FLOOD_SEC에 가득 — 12/6 2분) */
export function floodMix(sec: number, full = 120): { gain: number; lpHz: number } {
  const t = Math.max(0, Math.min(1, sec / full));
  return { gain: 0.2 + 0.8 * t, lpHz: 400 * 4.5 ** t };
}
