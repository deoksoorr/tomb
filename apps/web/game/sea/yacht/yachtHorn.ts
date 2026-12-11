import { releaseOnEnd } from "@/lib/sharedAudio";
import { AudioHost } from "../../world/audioHost";

// 12/9 요트 뱃고동 6가지 (파일 없이 WebAudio 합성 — 효과음 갈래 sfx). id는 lib/yacht/shopCatalog horn.
// 선박용품점 [들어 보기] · 갑판 [뱃고동] · 2차 출항·어장 도착이 같은 소리를 쓴다. gain = 거리 감쇠까지 곱한 크기.

export type YachtHornId = "yh_basic" | "yh_ferry" | "yh_steam" | "yh_cat" | "yh_chime" | "yh_whale";
/** 소리 길이 (초 — 상점 설명과 같다) */
export const YACHT_HORN_SEC: Record<YachtHornId, number> = { yh_basic: 1.2, yh_ferry: 1.8, yh_steam: 1.5, yh_cat: 1.4, yh_chime: 1.6, yh_whale: 2.4 };
export const isYachtHornId = (s: unknown): s is YachtHornId => typeof s === "string" && s in YACHT_HORN_SEC;

export class YachtHorn extends AudioHost {
  private noise: AudioBuffer | null = null;
  constructor() {
    super("sfx");
  }

  private noiseBuf(ac: AudioContext): AudioBuffer {
    if (!this.noise) {
      const n = Math.floor(ac.sampleRate * 1.2);
      this.noise = ac.createBuffer(1, n, ac.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  /** 뱃고동 몸통: 톱니 + 사각 두 겹 → 낮은 통과 (둥근 「부우웅」). f = [시작, 끝] Hz, vib = 떨림 */
  private blast(ac: AudioContext, t: number, dur: number, f0: number, f1: number, gain: number, cut = 900, vib = 0): void {
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(cut, t);
    lp.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.09);
    g.gain.setValueAtTime(gain, t + dur * 0.78);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    lp.connect(g).connect(this.output);
    const parts: AudioNode[] = [lp, g];
    let last: OscillatorNode | null = null;
    for (const [type, mul, amp] of [
      ["sawtooth", 1, 0.55],
      ["square", 1.005, 0.3],
      ["sine", 0.5, 0.5],
    ] as const) {
      const o = ac.createOscillator();
      const og = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0 * mul, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * mul), t + dur * 0.9);
      if (vib > 0) {
        const lfo = ac.createOscillator();
        const lg = ac.createGain();
        lfo.frequency.value = 5.5;
        lg.gain.value = vib * mul;
        lfo.connect(lg).connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
        releaseOnEnd(lfo, lg);
      }
      og.gain.value = amp;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
      if (last) parts.push(last);
      parts.push(og);
      last = o;
    }
    if (last) releaseOnEnd(last, ...parts);
  }

  private hiss(ac: AudioContext, t: number, dur: number, f: number, gain: number, q = 0.7): void {
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf(ac);
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp).connect(g).connect(this.output);
    src.start(t);
    src.stop(t + dur + 0.02);
    releaseOnEnd(src, bp, g);
  }

  private bell(ac: AudioContext, t: number, f: number, gain: number, dur = 0.9): void {
    for (const [mul, amp] of [
      [1, 1],
      [2.01, 0.35],
      [3.02, 0.12],
    ] as const) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "sine";
      o.frequency.value = f * mul;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur / mul);
      o.connect(g).connect(this.output);
      o.start(t);
      o.stop(t + dur + 0.02);
      releaseOnEnd(o, g);
    }
  }

  play(id: string, gain = 1): void {
    const ac = this.audio();
    if (!ac || gain <= 0) return;
    const t = ac.currentTime + 0.02;
    const v = Math.min(1, this.volume * gain);
    switch (isYachtHornId(id) ? id : "yh_basic") {
      case "yh_basic": // 낮고 둥근 「부우웅—」
        this.blast(ac, t, 1.2, 98, 96, v * 0.3, 700);
        break;
      case "yh_ferry": // 「뿌— 우웅」 높고 낮은 두 음
        this.blast(ac, t, 0.8, 196, 194, v * 0.26, 1100);
        this.blast(ac, t + 0.85, 0.95, 147, 145, v * 0.28, 900);
        break;
      case "yh_steam": // 「삐이익—」 기적 + 「칙칙」 김
        this.blast(ac, t, 1.0, 740, 760, v * 0.12, 2600, 6);
        this.blast(ac, t, 1.0, 1108, 1130, v * 0.06, 3200, 8);
        this.hiss(ac, t, 1.0, 3200, v * 0.08);
        this.hiss(ac, t + 1.05, 0.18, 2400, v * 0.16, 1.2);
        this.hiss(ac, t + 1.28, 0.18, 2400, v * 0.14, 1.2);
        break;
      case "yh_cat": // 낮게 시작해 「냐아옹—」으로 올라간다
        this.blast(ac, t, 0.6, 110, 112, v * 0.26, 800);
        this.blast(ac, t + 0.55, 0.85, 330, 620, v * 0.16, 2400, 14);
        break;
      case "yh_chime": // 「딩 동 댕 동」 오르골 네 음
        [1046.5, 784, 880, 659.3].forEach((f, i) => this.bell(ac, t + i * 0.32, f, v * 0.22, 0.9));
        break;
      case "yh_whale": // 길고 깊은 혹등고래 노래 「우우-웅~」
        this.blast(ac, t, 1.2, 180, 120, v * 0.18, 600, 3);
        this.blast(ac, t + 1.1, 1.3, 120, 260, v * 0.16, 900, 4);
        this.hiss(ac, t + 0.2, 2.2, 400, v * 0.04, 0.4);
        break;
    }
  }
}

let shared: YachtHorn | null = null;
/** 화면 어디서나 같은 뱃고동 (상점 미리보기 · 갑판) */
export function yachtHorn(): YachtHorn {
  return (shared ??= new YachtHorn());
}
