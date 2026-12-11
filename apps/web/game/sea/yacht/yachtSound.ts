import {
  preloadSound,
  releaseOnEnd,
  soundBuffer,
  soundMissing,
} from "@/lib/sharedAudio";
import { AudioHost } from "../../world/audioHost";
import { isYachtHornId, yachtHorn } from "./yachtHorn";
import {
  YACHT_PEER_MAX,
  yachtBowLevel,
  yachtEngineHz,
  yachtEngineMix,
  yachtEngineVoice,
  yachtPickPeers,
  yachtTurnSplash,
  yachtWakeLevel,
  type YachtEngineVoice,
} from "./yachtSoundMix";

// 12/10 요트 2차 소리 (출항·귀항·닻·먼바다 — 소리목록: ~/Desktop/목요일작업/요트시안/출항연출/소리목록.md). 효과음 갈래 sfx 볼륨·끄기·탭 숨김을 따라요.
// 합성(파일 없음): 모터 요트 엔진 루프·시동·꺼짐, 고물 물살 루프, 바람 루프, 쇠사슬. 나머지는 public/sfx 파일을 공용 버퍼로 (자르기·예약 재생이라 직접 소스를 만들어요).
// 루프 셋(engine·wake·wind)은 매 프레임 불러도 되고, 세기 0이 STOP_AFTER_MS 이어지면 노드를 멈춰요. gain = 구경꾼 거리 감쇠(rides.bystanderGain) 등 0..1.
// 12/10 운영자 「배가 이동할 때도 소리가 좀 나야 하는데」: 엔진을 폰·노트북 스피커가 내는 높이(150Hz 위 배음)로 옮기고 디자인별 목소리(yachtSoundMix),
// 뱃머리 물 가르는 쏴아(bow) · 돌 때 물 튀김(turnSplash) · 멈춤·정박 찰랑(lap) · 남의 배 가까운 2척(엔진+물살 칸 재사용).
// 한 프레임: SeaYachtSail이 own()(내 배) · peer()(남의 배 후보)를 부르고 endFrame()으로 마무리.

const STOP_AFTER_MS = 1500;
/** 루프 크기 상한 (sfx 볼륨 곱하기 전 — 바닷가 배경음·다른 효과음보다 작게. 로컬 녹음으로 맞춤) */
const ENGINE_MAX = 0.15;
const WAKE_MAX = 0.13;
const BOW_MAX = 0.08;
const LAP_MAX = 0.08;
const TURN_MAX = 0.11;
/** 루프 높이·크기를 다시 맞추는 간격 (ms — 매 프레임 자동화 이벤트를 쌓지 않게) */
const PARAM_MS = 40;
const MAX_VOICES = 10;
const F = (n: string) => `/sfx/${n}.mp3`;
const FILES = [
  "twang",
  "foghorn",
  "wave",
  "splash",
  "boat-board",
  "swish",
  "bubble",
  "tick",
  "clack",
  "gull-1",
  "gull-2",
  "gull-3",
].map(F);

type Loop = {
  out: GainNode;
  filt: BiquadFilterNode;
  srcs: AudioScheduledSourceNode[];
  quietSince: number;
  osc?: OscillatorNode[];
  lfo?: OscillatorNode;
  /** 엔진: 발진기별 크기 · 떨림 깊이 · 지금 목소리 */
  amp?: GainNode[];
  depth?: GainNode;
  voice?: YachtEngineVoice;
  /** 마지막으로 높이·크기를 맞춘 때 (ms) */
  setAt?: number;
};

/** 남의 배 소리 칸 (엔진 + 물살 — 가까운 YACHT_PEER_MAX척이 나눠 쓴다) */
type PeerSlot = { id: string; eng: Loop; wk: Loop; quietSince: number };
type PeerCand = { id: string; voice: YachtEngineVoice; gain: number; level: number; rpm: number; wake: number };

export class YachtSound extends AudioHost {
  private noise: AudioBuffer | null = null;
  private eng: Loop | null = null;
  private wk: Loop | null = null;
  private wd: Loop | null = null;
  private bw: Loop | null = null;
  private lp: Loop | null = null;
  private readonly slots: (PeerSlot | null)[] = Array.from({ length: YACHT_PEER_MAX }, () => null);
  private cands: PeerCand[] = [];
  private ownSeen = false;
  private turnAt = -Infinity;
  /** engineOff() 뒤: 다음 crank() 또는 세기 0이 올 때까지 엔진을 다시 켜지 않아요 */
  private killed = false;
  private voices = 0;
  private readonly shots = new Set<AudioScheduledSourceNode>();

  constructor() {
    super("sfx");
    for (const u of FILES) void preloadSound(u);
  }

  protected override onMixChanged(): void {
    if (this.busGain() <= 0) this.stopAll();
  }

  private noiseBuf(ac: AudioContext): AudioBuffer {
    if (!this.noise) {
      const n = Math.floor(ac.sampleRate * 2);
      this.noise = ac.createBuffer(1, n, ac.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  // ── 루프 공통: 세기 0이 이어지면 멈춤 ──
  private quiet(l: Loop | null, nowMs: number): boolean {
    if (!l) return true;
    if (this.due(l, nowMs)) l.out.gain.setTargetAtTime(0, l.out.context.currentTime, 0.08);
    if (!l.quietSince) l.quietSince = nowMs;
    else if (nowMs - l.quietSince > STOP_AFTER_MS) return true;
    return false;
  }

  private kill(l: Loop | null): null {
    if (!l) return null;
    for (const s of [...l.srcs, ...(l.osc ?? []), ...(l.lfo ? [l.lfo] : [])])
      try {
        s.stop();
      } catch {
        // 이미 멈췄어요
      }
    l.out.disconnect();
    return null;
  }

  /** 이번 프레임에 높이·크기를 다시 맞출 때인지 (PARAM_MS마다) */
  private due(l: Loop, nowMs: number): boolean {
    if (l.setAt !== undefined && nowMs - l.setAt < PARAM_MS && nowMs >= l.setAt) return false;
    l.setAt = nowMs;
    return true;
  }

  /** 잡음 루프 (물살·바람): 필터 하나 + 출력 */
  private noiseLoop(
    ac: AudioContext,
    type: BiquadFilterType,
    f: number,
    q: number,
  ): Loop {
    const out = ac.createGain();
    out.gain.value = 0;
    out.connect(this.output);
    const filt = ac.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = f;
    filt.Q.value = q;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf(ac);
    src.loop = true;
    src.connect(filt).connect(out);
    src.start(ac.currentTime, Math.random() * 1.5);
    return { out, filt, srcs: [src], quietSince: 0 };
  }

  /**
   * 모터 요트 엔진 (매 프레임). level 0..1 크기, rpm 0..1 회전, voice = 디자인 목소리 (yachtSoundMix).
   * 12/10 예전엔 기본음 40~80Hz + 22Hz 사인이라 소리의 85%가 150Hz 아래(폰·노트북 스피커가 못 내는 높이)였다 → 아래를 덜고 배음을 살린다
   */
  engine(level: number, rpm: number, nowMs: number, gain = 1, voice: YachtEngineVoice = yachtEngineVoice(undefined)): void {
    if (level <= 0.01) this.killed = false;
    const lv = this.killed ? 0 : level * gain;
    if (lv <= 0.01 || this.busGain() <= 0 || this.hidden) {
      if (this.quiet(this.eng, nowMs)) this.eng = this.kill(this.eng);
      return;
    }
    const ac = this.audio();
    if (!ac) return;
    const n = (this.eng ??= this.engineLoop(ac, voice));
    n.quietSince = 0;
    if (this.due(n, nowMs)) this.setEngine(n, voice, rpm, Math.min(1, this.busGain() * lv) * ENGINE_MAX * voice.gain);
  }

  /** 엔진 루프 높이·크기 (내 배·남의 배 칸 같이) */
  private setEngine(n: Loop, voice: YachtEngineVoice, rpm: number, vol: number): void {
    const t = n.out.context.currentTime;
    if (n.voice !== voice) {
      n.voice = voice;
      const [, twin, , sub] = n.amp!;
      twin.gain.setTargetAtTime(voice.twin ? 0.4 : 0, t, 0.1);
      sub.gain.setTargetAtTime(voice.sub * 0.35, t, 0.1);
      n.depth!.gain.setTargetAtTime(voice.chug, t, 0.1);
    }
    const r = Math.max(0, Math.min(1, rpm));
    const f = yachtEngineHz(voice, r);
    const [saw, twin, sq, sub] = n.osc!;
    saw.frequency.setTargetAtTime(f, t, 0.25);
    twin.frequency.setTargetAtTime(f * (voice.twin || 1), t, 0.25);
    sq.frequency.setTargetAtTime(f * 2, t, 0.25);
    sub.frequency.setTargetAtTime(f / 2, t, 0.25);
    n.lfo!.frequency.setTargetAtTime((5 + 8 * r) * voice.chugRate, t, 0.3);
    n.filt.frequency.setTargetAtTime((420 + 780 * r) * voice.bright, t, 0.25);
    n.out.gain.setTargetAtTime(vol, t, 0.15);
  }

  /** 톱니 + 쌍발 톱니 + 한 옥타브 위 네모 + 아래 옥타브 사인 → 낮은 통과 → 아주 낮은 소리 덜기 → 「퉁퉁」 떨림 */
  private engineLoop(ac: AudioContext, voice: YachtEngineVoice): Loop {
    const out = ac.createGain();
    out.gain.value = 0;
    out.connect(this.output);
    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.Q.value = 1.4;
    filt.frequency.value = 420 * voice.bright;
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 95;
    hp.Q.value = 0.6;
    const am = ac.createGain();
    am.gain.value = 0.82;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 5 * voice.chugRate;
    const depth = ac.createGain();
    depth.gain.value = voice.chug;
    lfo.connect(depth).connect(am.gain);
    const f = yachtEngineHz(voice, 0);
    const amp: GainNode[] = [];
    const osc = (["sawtooth", "sawtooth", "square", "sine"] as const).map((type, i) => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = [f, f * (voice.twin || 1), f * 2, f / 2][i];
      const g = ac.createGain();
      g.gain.value = [0.55, voice.twin ? 0.4 : 0, 0.22, voice.sub * 0.35][i];
      amp.push(g);
      o.connect(g).connect(filt);
      return o;
    });
    filt.connect(hp).connect(am).connect(out);
    const t = ac.currentTime;
    for (const o of [...osc, lfo]) o.start(t);
    return { out, filt, srcs: [], quietSince: 0, osc, lfo, amp, depth, voice };
  }

  /** 시동 「부르릉」: 크랭크가 덜덜 돌다 올라가 공회전으로 가라앉아요 (~1.2초) */
  crank(gain = 1): void {
    this.killed = false;
    const ac = this.audio();
    const v = Math.min(1, this.busGain() * gain) * 0.3;
    if (!ac || v <= 0) return;
    const t = ac.currentTime + 0.01;
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(24, t);
    o.frequency.linearRampToValueAtTime(30, t + 0.45);
    o.frequency.exponentialRampToValueAtTime(78, t + 0.75);
    o.frequency.exponentialRampToValueAtTime(46, t + 1.2);
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(380, t);
    lp.frequency.linearRampToValueAtTime(900, t + 0.75);
    lp.frequency.linearRampToValueAtTime(380, t + 1.2);
    // 크랭크 덜덜: 사각 LFO로 크기를 끊어요 (점점 빨라지다 0.5초쯤 걸림)
    const chop = ac.createGain();
    chop.gain.value = 0.5;
    const lfo = ac.createOscillator();
    lfo.type = "square";
    lfo.frequency.setValueAtTime(7, t);
    lfo.frequency.linearRampToValueAtTime(13, t + 0.5);
    const ld = ac.createGain();
    ld.gain.setValueAtTime(0.5, t);
    ld.gain.setValueAtTime(0.5, t + 0.5);
    ld.gain.linearRampToValueAtTime(0.06, t + 0.65);
    lfo.connect(ld).connect(chop.gain);
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.7, t + 0.05);
    g.gain.linearRampToValueAtTime(v, t + 0.75);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
    o.connect(lp).connect(chop).connect(g).connect(this.output);
    // 12/10 한 옥타브 위 네모파 (폰 스피커에서도 「부르릉」이 들리게)
    const o2 = ac.createOscillator();
    o2.type = "square";
    o2.frequency.setValueAtTime(48, t);
    o2.frequency.linearRampToValueAtTime(60, t + 0.45);
    o2.frequency.exponentialRampToValueAtTime(156, t + 0.75);
    o2.frequency.exponentialRampToValueAtTime(92, t + 1.2);
    const g2 = ac.createGain();
    g2.gain.value = 0.3;
    o2.connect(g2).connect(lp);
    o.start(t);
    o2.start(t);
    lfo.start(t);
    o.stop(t + 1.3);
    o2.stop(t + 1.3);
    lfo.stop(t + 1.3);
    releaseOnEnd(lfo, ld);
    releaseOnEnd(o2, g2);
    releaseOnEnd(o, lp, chop, g);
    this.burst(ac, t + 0.5, 0.25, "lowpass", 500, v * 0.5);
  }

  /** 엔진 꺼짐 「툭」: 돌던 엔진을 빠르게 줄이고 낮은 쿵 하나 */
  engineOff(gain = 1): void {
    this.killed = true;
    const ac = this.context;
    if (this.eng && ac) {
      const t = ac.currentTime;
      this.eng.osc!.forEach((o) => o.frequency.setTargetAtTime(18, t, 0.12));
      this.eng.out.gain.setTargetAtTime(0, t + 0.08, 0.07);
    }
    const live = this.audio();
    const v = Math.min(1, this.busGain() * gain) * 0.35;
    if (!live || v <= 0) return;
    const t = live.currentTime + 0.12;
    const o = live.createOscillator();
    const g = live.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(this.output);
    o.start(t);
    o.stop(t + 0.22);
    releaseOnEnd(o, g);
    this.burst(live, t, 0.08, "lowpass", 700, v * 0.4);
  }

  /** 고물 물살 루프 (매 프레임). level 0..1 = 빠르기 */
  wake(level: number, nowMs: number, gain = 1): void {
    const lv = Math.max(0, Math.min(1, level)) * gain;
    if (lv <= 0.01 || this.busGain() <= 0 || this.hidden) {
      if (this.quiet(this.wk, nowMs)) this.wk = this.kill(this.wk);
      return;
    }
    const ac = this.audio();
    if (!ac) return;
    const n = (this.wk ??= this.noiseLoop(ac, "lowpass", 500, 0.7));
    n.quietSince = 0;
    if (!this.due(n, nowMs)) return;
    const t = ac.currentTime;
    // 물결 출렁임: 0.7초 주기로 조금 오르내려요
    const sway = 0.85 + 0.15 * Math.sin(nowMs / 700);
    n.filt.frequency.setTargetAtTime(380 + lv * 1500, t, 0.2);
    n.out.gain.setTargetAtTime(
      Math.min(1, this.busGain() * lv) * WAKE_MAX * sway,
      t,
      0.15,
    );
  }

  /** 바람 루프 (매 프레임 — 먼바다·연안을 빨리 달릴 때). 느린 돌풍으로 크기·높이가 흔들려요 */
  wind(level: number, nowMs: number, gain = 1): void {
    const lv = Math.max(0, Math.min(1, level)) * gain;
    if (lv <= 0.01 || this.busGain() <= 0 || this.hidden) {
      if (this.quiet(this.wd, nowMs)) this.wd = this.kill(this.wd);
      return;
    }
    const ac = this.audio();
    if (!ac) return;
    const n = (this.wd ??= this.noiseLoop(ac, "bandpass", 650, 0.9));
    n.quietSince = 0;
    if (!this.due(n, nowMs)) return;
    const t = ac.currentTime;
    const s = nowMs / 1000;
    const gust =
      0.6 + 0.4 * (0.5 + 0.5 * Math.sin(s * 0.55) * Math.sin(s * 0.23 + 1));
    n.filt.frequency.setTargetAtTime(480 + gust * 520, t, 0.4);
    n.out.gain.setTargetAtTime(
      Math.min(1, this.busGain() * lv) * 0.1 * gust,
      t,
      0.3,
    );
  }

  /** 12/10 뱃머리 물 가르는 「쏴아」 루프 (매 프레임). level 0..1 = 빠르기 — 높은 띠 잡음이 물결 따라 살짝 오르내려요 */
  bow(level: number, nowMs: number, gain = 1): void {
    const lv = Math.max(0, Math.min(1, level)) * gain;
    if (lv <= 0.01 || this.busGain() <= 0 || this.hidden) {
      if (this.quiet(this.bw, nowMs)) this.bw = this.kill(this.bw);
      return;
    }
    const ac = this.audio();
    if (!ac) return;
    const n = (this.bw ??= this.noiseLoop(ac, "bandpass", 1600, 0.55));
    n.quietSince = 0;
    if (!this.due(n, nowMs)) return;
    const t = ac.currentTime;
    const s = nowMs / 1000;
    const swell = 0.75 + 0.25 * Math.sin(s * 2.1) * Math.sin(s * 0.9 + 2);
    n.filt.frequency.setTargetAtTime(1200 + lv * 1500 + swell * 300, t, 0.2);
    n.out.gain.setTargetAtTime(Math.min(1, this.busGain() * lv) * BOW_MAX * swell, t, 0.18);
  }

  /** 12/10 멈춤·정박 중 아주 작은 「찰랑」 루프 (매 프레임). 2.4초쯤마다 배 옆을 치는 물결이 한 번씩 부풀어요 */
  lap(level: number, nowMs: number): void {
    const lv = Math.max(0, Math.min(1, level));
    if (lv <= 0.01 || this.busGain() <= 0 || this.hidden) {
      if (this.quiet(this.lp, nowMs)) this.lp = this.kill(this.lp);
      return;
    }
    const ac = this.audio();
    if (!ac) return;
    const n = (this.lp ??= this.noiseLoop(ac, "lowpass", 600, 0.5));
    n.quietSince = 0;
    if (!this.due(n, nowMs)) return;
    const t = ac.currentTime;
    const s = nowMs / 1000;
    const slosh = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(s * 2.6 + Math.sin(s * 0.7) * 1.5)), 2);
    n.filt.frequency.setTargetAtTime(420 + 420 * slosh, t, 0.15);
    n.out.gain.setTargetAtTime(Math.min(1, this.busGain() * lv) * LAP_MAX * slosh, t, 0.15);
  }

  /** 12/10 돌 때 작은 물 튀김 「촤」 (0.4초) */
  turnSplash(gain = 1): void {
    const ac = this.audio();
    const v = Math.min(1, this.busGain() * gain) * TURN_MAX;
    if (!ac || v <= 0) return;
    const t = ac.currentTime + 0.01;
    this.burst(ac, t, 0.3, "bandpass", 1500 + Math.random() * 600, v, 0.8);
    this.burst(ac, t + 0.05, 0.42, "lowpass", 800, v * 0.55);
    this.file("splash", gain * 0.22, 1.3 + Math.random() * 0.15, { dur: 0.5 });
  }

  // ── 12/10 한 프레임 묶음 (SeaYachtSail) ──

  /** 내가 탄 배 (매 프레임): 엔진·고물 물살·뱃머리·바람·돌 때 물 튀김 */
  own(o: {
    design: string;
    speed: number;
    /** 그 배 전속 (px/s — yachtTopSpeed) */
    top: number;
    /** 엔진이 도는 단계 (출항 시동 뒤 · 닻 없이 운전 · 귀항 접안 전) */
    running: boolean;
    /** 바람 (운전 중 · 닻 없음) */
    wind: boolean;
    prev: { f: number; o?: number };
    cur: { f: number; o?: number };
    now: number;
  }): void {
    this.ownSeen = true;
    const voice = yachtEngineVoice(o.design);
    const { level, rpm } = yachtEngineMix(o.speed, o.top, o.running);
    this.engine(level, rpm, o.now, 1, voice);
    this.wake(o.running ? yachtWakeLevel(o.speed, o.top) : 0, o.now);
    this.bow(o.running ? yachtBowLevel(o.speed, o.top) : 0, o.now);
    this.wind(o.wind ? Math.min(1, o.speed / 110) * 0.7 : 0, o.now);
    const pn = performance.now();
    if (o.running && yachtTurnSplash(o.prev, o.cur, o.speed, pn - this.turnAt)) {
      this.turnAt = pn;
      this.turnSplash(0.55 + 0.45 * rpm);
    }
  }

  /** 남의 배 하나 (매 프레임 후보 — endFrame에서 가까운 YACHT_PEER_MAX척만 소리). gain = yachtPeerGain */
  peer(o: { id: string; design: string; speed: number; top: number; running: boolean; gain: number }): void {
    if (!o.running || o.gain <= 0.01) return;
    const { level, rpm } = yachtEngineMix(o.speed, o.top, true);
    this.cands.push({ id: o.id, voice: yachtEngineVoice(o.design), gain: o.gain, level, rpm, wake: yachtWakeLevel(o.speed, o.top) });
  }

  /** 프레임 끝: 내 배 루프(이번 프레임에 own이 없었으면 잦아듦) · 남의 배 칸 · 찰랑 (lap 0..1 — 탄 배가 정박·멈춤이면 1) */
  endFrame(nowMs: number, lap: number): void {
    if (!this.ownSeen) {
      this.engine(0, 0, nowMs);
      this.wake(0, nowMs);
      this.bow(0, nowMs);
      this.wind(0, nowMs);
    }
    this.ownSeen = false;
    this.drivePeers(nowMs);
    this.lap(lap, nowMs);
  }

  private drivePeers(nowMs: number): void {
    const picks = this.busGain() > 0 && !this.hidden ? yachtPickPeers(this.cands) : [];
    this.cands = [];
    const want = new Map(picks.map((p) => [p.id, p]));
    const free: number[] = [];
    // 이미 그 배를 맡은 칸은 그대로 (높이가 튀지 않게)
    this.slots.forEach((s, i) => {
      const p = s && want.get(s.id);
      if (s && p) {
        this.setPeer(s, p, nowMs);
        want.delete(s.id);
      } else free.push(i);
    });
    for (const p of want.values()) {
      const ac = this.audio();
      const i = free.shift();
      if (!ac || i === undefined) break;
      // 빈 칸이면 새로, 잦아드는 칸이면 노드를 이어 써요
      const s = (this.slots[i] ??= { id: p.id, eng: this.engineLoop(ac, p.voice), wk: this.noiseLoop(ac, "lowpass", 500, 0.7), quietSince: 0 });
      s.id = p.id;
      this.setPeer(s, p, nowMs);
    }
    for (const i of free) {
      const s = this.slots[i];
      if (!s) continue;
      if (!s.quietSince) s.quietSince = nowMs;
      const t = s.eng.out.context.currentTime;
      if (this.due(s.eng, nowMs)) {
        s.eng.out.gain.setTargetAtTime(0, t, 0.12);
        s.wk.out.gain.setTargetAtTime(0, t, 0.12);
      }
      if (nowMs - s.quietSince > STOP_AFTER_MS) {
        this.kill(s.eng);
        this.kill(s.wk);
        this.slots[i] = null;
      }
    }
  }

  private setPeer(s: PeerSlot, p: PeerCand, nowMs: number): void {
    s.quietSince = 0;
    if (!this.due(s.eng, nowMs)) return;
    const bus = this.busGain();
    this.setEngine(s.eng, p.voice, p.rpm, Math.min(1, bus * p.level * p.gain) * ENGINE_MAX * p.voice.gain);
    const t = s.wk.out.context.currentTime;
    s.wk.filt.frequency.setTargetAtTime(380 + p.wake * 1500, t, 0.2);
    s.wk.out.gain.setTargetAtTime(Math.min(1, bus * p.wake * p.gain) * WAKE_MAX, t, 0.15);
  }

  /** 닻 쇠사슬 「차르르」 ~1.1초: 쇳소리 딸깍이 점점 빨라졌다 끝에 느려져요 + clack 빠르게 몇 번 */
  chain(gain = 1): void {
    const ac = this.audio();
    const v = Math.min(1, this.busGain() * gain) * 0.32;
    if (!ac || v <= 0) return;
    const t0 = ac.currentTime + 0.01;
    let at = 0;
    while (at < 1.1) {
      this.burst(
        ac,
        t0 + at,
        0.025,
        "bandpass",
        2600 + Math.random() * 1400,
        v * (0.6 + Math.random() * 0.4),
        7,
      );
      const k = at / 1.1;
      at +=
        0.075 -
        0.05 * Math.sin(Math.min(1, k * 1.25) * Math.PI) +
        Math.random() * 0.01;
    }
    for (const dt of [0, 0.3, 0.55, 0.8])
      this.file("clack", gain * 0.45, 1.6 + Math.random() * 0.3, { at: dt });
  }

  /** 걸러낸 잡음 한 번 (딸깍·쿵 꼬리) */
  private burst(
    ac: AudioContext,
    t: number,
    dur: number,
    type: BiquadFilterType,
    f: number,
    v: number,
    q = 0.8,
  ): void {
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf(ac);
    const filt = ac.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = f;
    filt.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt).connect(g).connect(this.output);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
    releaseOnEnd(src, filt, g);
  }

  /** 파일 한 번. at = 몇 초 뒤, dur = 그 길이에서 잘라 짧게 사라짐 */
  private file(
    name: string,
    gain: number,
    rate = 1,
    opts: { at?: number; dur?: number } = {},
  ): boolean {
    const url = F(name);
    const vol = Math.min(1, this.busGain() * gain);
    if (
      vol <= 0 ||
      this.hidden ||
      soundMissing(url) ||
      this.voices >= MAX_VOICES
    )
      return false;
    const buf = soundBuffer(url);
    const ac = this.audio();
    if (!buf) void preloadSound(url);
    if (!ac || !buf || ac.state !== "running") return false;
    const t = ac.currentTime + (opts.at ?? 0);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, Math.min(2, rate));
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    if (opts.dur) {
      g.gain.setValueAtTime(vol, t + opts.dur * 0.8);
      g.gain.linearRampToValueAtTime(0, t + opts.dur);
    }
    src.connect(g).connect(this.output);
    src.start(t);
    if (opts.dur) src.stop(t + opts.dur + 0.01);
    this.voices++;
    this.shots.add(src);
    src.onended = () => {
      this.voices = Math.max(0, this.voices - 1);
      this.shots.delete(src);
      src.disconnect();
      g.disconnect();
    };
    return true;
  }

  /** 밧줄 풀림·묶임 「핑」 */
  ropePing(gain = 1): void {
    this.file("twang", gain * 0.8, 1.7);
  }
  /** 뱃고동 — 요트에 단 뱃고동 id(yh_…)가 있으면 그 소리, 없으면 foghorn 1.22배 1.2초 */
  horn(id?: string, gain = 1): void {
    if (id && isYachtHornId(id)) return yachtHorn().play(id, gain);
    if (
      !this.file("foghorn", gain * 0.7, 1.22, { dur: 1.2 }) &&
      soundMissing(F("foghorn"))
    )
      yachtHorn().play("yh_basic", gain);
  }
  /** 물보라 전환 「쏴아」 */
  spray(gain = 1): void {
    this.file("wave", gain * 0.8);
    this.file("splash", gain * 0.6, 0.85);
  }
  /** 닻 「풍덩」 */
  plop(gain = 1): void {
    this.file("splash", gain * 0.8);
  }
  /** 칸에 닿음 「쿵」 */
  bump(gain = 1): void {
    this.file("boat-board", gain * 0.8, 0.9);
  }
  /** 12/10 같은 바다: 배끼리 부딪힘 「쿵」 (k = 세기 0~1 — 셀수록 낮고 크게 · 선체 울림 한 번 더 · 물 튀는 소리 짧게) */
  hullBump(gain = 1, k = 0.5): void {
    const s = Math.max(0, Math.min(1, k));
    this.file("boat-board", gain * (0.7 + 0.3 * s), 0.78 - 0.12 * s);
    this.file("boat-board", gain * 0.35 * (0.4 + s), 0.6, { at: 0.06, dur: 0.25 });
    this.file("splash", gain * (0.25 + 0.3 * s), 1.15, { at: 0.04, dur: 0.45 });
  }
  /** 밧줄 던짐 「휙」 */
  throwRope(gain = 1): void {
    this.file("swish", gain * 0.7, 0.8);
  }
  /** 선장 사라짐 「퐁」 */
  poof(gain = 1): void {
    this.file("bubble", gain * 0.8, 1.4, { dur: 0.35 });
  }
  /** 알림 「띵」 (두 번) */
  ding(gain = 1): void {
    this.file("tick", gain * 0.7);
    this.file("tick", gain * 0.7, 1.12, { at: 0.12 });
  }
  /** 갈매기 (작게) */
  gull(gain = 1): void {
    this.file(
      `gull-${1 + Math.floor(Math.random() * 3)}`,
      gain * 0.3,
      0.9 + Math.random() * 0.2,
    );
  }

  /** 루프·예약된 소리를 모두 멈춰요 */
  stopAll(): void {
    this.eng = this.kill(this.eng);
    this.wk = this.kill(this.wk);
    this.wd = this.kill(this.wd);
    this.bw = this.kill(this.bw);
    this.lp = this.kill(this.lp);
    this.slots.forEach((s, i) => {
      if (!s) return;
      this.kill(s.eng);
      this.kill(s.wk);
      this.slots[i] = null;
    });
    this.cands = [];
    for (const s of this.shots)
      try {
        s.stop();
      } catch {
        // 이미 끝났어요
      }
    this.shots.clear();
  }

  destroy(): void {
    this.stopAll();
    this.closeAudio();
  }
}
