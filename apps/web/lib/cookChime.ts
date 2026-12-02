import { bridge } from "@/game/bridge";
import { audioLife } from "./audioLife";
import type { CookResponse } from "./cooking/types";
import { releaseOnEnd, sharedAudioContext } from "./sharedAudio";
import { busGain, loadSoundMix } from "./soundMix";

// 12/1 요리 소리 (공용 오디오 컨텍스트에서 바로 합성 — lib/titleChime·raftChime과 같은 방식). 효과음 갈래(soundMix "sfx") 볼륨·끄기를 따른다.
//  - 요리 중(냄비 연출 동안 반복): 「뚝딱뚝딱」 도마 칼질 + 밑에 지글지글·보글보글 — 취소·닫기·결과 때 바로 멈춘다
//  - 결과 카드가 뜰 때 한 번:
//    성공: 밝은 두 음 「띵-딩」 / 대성공: 위로 올라가는 네 음 + 높은 반짝임 / 실패(탄 요리): 낮게 「푸슉」 + 내려가는 음 / 레시피 없음: 「뽀로롱」
// 12/1 「요리할 때 소리가 안 나요」: 결과음이 다른 효과음(강화 0.2~0.5)보다 3~4배 작고(0.056) 0.3초뿐이라 BGM·환경음에 묻혔고,
//  컨텍스트가 멈춰 있으면(처음 소리·아이폰 복귀) 깨우지도 않고 그냥 건너뛰었다 → 크게, [요리하기] 클릭 때 깨우고(unlockCookAudio), 멈춰 있으면 깨운 뒤 낸다.

/** 결과음 크기 배수 (다른 게임 효과음과 비슷한 크기로) */
const LOUD = 2.5;

function sfxVol(): number {
  return busGain(bridge.last("audio:mix") ?? loadSoundMix(), "sfx");
}

/** [요리하기]·[다시] 클릭 안에서 부른다: 공용 컨텍스트를 (없으면 사용자 입력 안에서) 만들고, 멈춰 있으면 깨운다 */
export function unlockCookAudio(): void {
  if (sfxVol() <= 0 || audioLife.hidden) return;
  const ac = sharedAudioContext();
  if (ac && ac.state !== "running" && ac.state !== "closed") void ac.resume().catch(() => undefined);
}

/** 컨텍스트가 깨어 있으면 바로, 멈춰 있으면 깨워 보고 wait 안에 깨어나면 그때 낸다 (늦게 깨어나 밀린 소리가 한꺼번에 나는 것은 막는다) */
function whenRunning(fn: (ac: AudioContext) => void, wait = 600): void {
  const ac = sharedAudioContext();
  if (!ac || ac.state === "closed") return;
  if (ac.state === "running") return fn(ac);
  const at = performance.now();
  void ac
    .resume()
    .then(() => {
      if (ac.state === "running" && performance.now() - at <= wait && !audioLife.hidden) fn(ac);
    })
    .catch(() => undefined);
}

export type CookSound = "ok" | "great" | "burnt" | "mystery";

/** 결과 → 효과음. 여러 번 요리는 가장 좋은 결과 하나 (대성공이 하나라도 있으면 대성공, 아니면 성공, 아니면 실패) */
export function cookSoundOf(r: Pick<CookResponse, "outcome" | "batch">): CookSound {
  const b = r.batch;
  if (b) return b.great > 0 ? "great" : b.ok > 0 ? "ok" : "burnt";
  return r.outcome;
}

/** 한 음 (삼각파·사인파): t에 시작, 짧게 올라갔다 dur에 걸쳐 사라진다 */
function tone(ac: AudioContext, t: number, f: number, peak: number, dur: number, type: OscillatorType = "triangle", toF?: number): void {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (toF) o.frequency.exponentialRampToValueAtTime(toF, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
  releaseOnEnd(o, g);
}

let noise: { ac: AudioContext; buf: AudioBuffer } | null = null;
/** 0.5초 흰 잡음 (컨텍스트마다 한 번 만들어 둔다) */
function noiseBuf(ac: AudioContext): AudioBuffer {
  if (noise?.ac === ac) return noise.buf;
  const buf = ac.createBuffer(1, Math.round(ac.sampleRate * 0.5), ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = { ac, buf };
  return buf;
}

/** 「푸슉」: 잡음을 낮은 거름망으로 내리며 사라지게 */
function puff(ac: AudioContext, t: number, peak: number, dur: number): void {
  const src = ac.createBufferSource();
  src.buffer = noiseBuf(ac);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(1600, t);
  lp.frequency.exponentialRampToValueAtTime(180, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(lp).connect(g).connect(ac.destination);
  src.start(t);
  src.stop(t + dur + 0.02);
  releaseOnEnd(src, lp, g);
}

export function playCookSound(kind: CookSound): void {
  const vol = sfxVol() * LOUD;
  if (vol <= 0 || audioLife.hidden) return;
  whenRunning((ac) => {
    try {
      devCount("results");
      const t0 = ac.currentTime + 0.01;
      if (kind === "ok") {
        // 도 → 솔 (높은 음역, 짧게)
        tone(ac, t0, 1046.5, 0.08 * vol, 0.26);
        tone(ac, t0 + 0.1, 1568, 0.08 * vol, 0.34);
      } else if (kind === "great") {
        // 도·미·솔·높은 도 위로 + 끝에 반짝 두 번
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(ac, t0 + i * 0.075, f, 0.075 * vol, i === 3 ? 0.55 : 0.24));
        tone(ac, t0 + 0.3, 1046.5, 0.035 * vol, 0.6, "sine");
        tone(ac, t0 + 0.36, 3136, 0.03 * vol, 0.18, "sine");
        tone(ac, t0 + 0.46, 4186, 0.025 * vol, 0.16, "sine");
        tone(ac, t0 + 0.56, 3520, 0.02 * vol, 0.2, "sine");
      } else if (kind === "burnt") {
        // 낮게 「푸슉」 + 내려가는 음
        puff(ac, t0, 0.09 * vol, 0.45);
        tone(ac, t0 + 0.04, 330, 0.06 * vol, 0.42, "triangle", 110);
      } else {
        // 우스운 「뽀로롱」: 짧게 내려가는 음 세 번
        [520, 440, 330].forEach((f, i) => tone(ac, t0 + i * 0.11, f, 0.065 * vol, 0.14, "sine", f * 0.62));
        puff(ac, t0 + 0.3, 0.04 * vol, 0.25);
      }
    } catch {
      // 오디오를 못 쓰면 조용히
    }
  });
}

// ── 요리 중 「뚝딱뚝딱」 ──

/** 한 마디(초): 뚝-딱 … 뚝-딱 (둘째 쌍은 살짝 다른 높이) */
const BAR = 0.84;
/** [마디 안 시각, 높이(Hz), 크기] — 뚝(낮게)·딱(높게) */
const CHOPS: readonly (readonly [number, number, number])[] = [
  [0, 560, 1],
  [0.15, 820, 0.85],
  [0.42, 600, 0.95],
  [0.57, 880, 0.8],
];
const LOOK = 0.3;
const TICK_MS = 80;

/** 도마 칼질 한 번: 짧게 떨어지는 나무 소리 + 칼날 딸깍(띠 거름 잡음) */
function chop(ac: AudioContext, out: AudioNode, t: number, f: number, k: number): void {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.06);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22 * k, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.09);
  releaseOnEnd(o, g);
  const n = ac.createBufferSource();
  n.buffer = noiseBuf(ac);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400 + f;
  bp.Q.value = 1.2;
  const ng = ac.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(0.3 * k, t + 0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
  n.connect(bp).connect(ng).connect(out);
  n.start(t, Math.random() * 0.4);
  n.stop(t + 0.03);
  releaseOnEnd(n, bp, ng);
}

/** 보글: 아래에서 위로 짧게 오르는 방울 */
function bubble(ac: AudioContext, out: AudioNode, t: number): void {
  const f = 260 + Math.random() * 160;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.06);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.09);
  releaseOnEnd(o, g);
}

/** 개발 서버에서만: 요리 소리가 실제로 시작된 횟수 (브라우저 확인용) */
function devCount(key: "loops" | "chops" | "stops" | "results"): void {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return;
  const w = window as unknown as { __tombCookSfx?: Record<string, number> };
  const c = (w.__tombCookSfx ??= {});
  c[key] = (c[key] ?? 0) + 1;
}

/**
 * 냄비 연출 동안 「뚝딱뚝딱」 + 지글지글을 반복한다. 돌려준 함수로 바로 멈춘다 (여러 번 불러도 된다).
 * 효과음을 껐거나 화면이 숨었으면 아무것도 안 한다. 컨텍스트가 멈춰 있으면 깨어날 때부터 낸다 (밀린 박자는 버린다)
 */
export function startCookingLoop(): () => void {
  const vol = sfxVol();
  if (vol <= 0 || audioLife.hidden) return () => undefined;
  const ac = sharedAudioContext();
  if (!ac || ac.state === "closed") return () => undefined;
  if (ac.state !== "running") void ac.resume().catch(() => undefined);
  let master: GainNode;
  try {
    master = ac.createGain();
    master.gain.value = Math.min(1, vol) * 0.9;
    master.connect(ac.destination);
  } catch {
    return () => undefined;
  }
  devCount("loops");
  let sizzle: AudioBufferSourceNode | null = null;
  let barAt = -1;
  let bubbleAt = -1;
  let stopped = false;

  const startSizzle = () => {
    // 지글지글: 높은 거름 잡음을 작게 깔아 둔다
    const src = ac.createBufferSource();
    src.buffer = noiseBuf(ac);
    src.loop = true;
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3200;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.035, ac.currentTime + 0.25);
    src.connect(hp).connect(g).connect(master);
    src.start();
    releaseOnEnd(src, hp, g);
    sizzle = src;
  };

  const tick = () => {
    if (stopped || ac.state !== "running") {
      // 멈춘 동안은 박자를 쌓지 않는다 (깨어나면 지금부터)
      barAt = -1;
      return;
    }
    try {
      if (!sizzle) startSizzle();
      const now = ac.currentTime;
      if (barAt < 0) barAt = now + 0.03;
      if (bubbleAt < 0) bubbleAt = now + 0.2;
      while (barAt < now + LOOK) {
        for (const [dt, f, k] of CHOPS) {
          chop(ac, master, barAt + dt, f * (0.96 + Math.random() * 0.08), k);
          devCount("chops");
        }
        barAt += BAR;
      }
      while (bubbleAt < now + LOOK) {
        bubble(ac, master, bubbleAt);
        bubbleAt += 0.18 + Math.random() * 0.3;
      }
    } catch {
      // 오디오를 못 쓰면 조용히
    }
  };
  tick();
  const timer = setInterval(tick, TICK_MS);

  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    devCount("stops");
    try {
      // 딸깍 없이 아주 짧게 줄이고 뗀다 (이미 걸어 둔 박자도 함께 사라진다)
      const t = ac.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.03);
      sizzle?.stop(t + 0.05);
    } catch {
      // 이미 멈췄다
    }
    setTimeout(() => {
      try {
        master.disconnect();
      } catch {
        // 이미 뗐다
      }
    }, 120);
  };
}
