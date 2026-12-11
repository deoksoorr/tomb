import { describe, expect, it } from "vitest";
import {
  YACHT_ENGINE_IDLE,
  YACHT_ENGINE_VOICE,
  YACHT_PEER_FAR,
  YACHT_PEER_GAIN,
  YACHT_PEER_MAX,
  YACHT_PEER_NEAR,
  YACHT_PEER_OFF,
  yachtBowLevel,
  yachtEngineHz,
  yachtEngineMix,
  yachtEngineVoice,
  yachtPeerGain,
  yachtPickPeers,
  yachtTopSpeed,
  yachtTurnSplash,
  yachtWakeLevel,
} from "./yachtSoundMix";

describe("요트 움직이는 소리 셈", () => {
  const top = yachtTopSpeed(1);

  it("전속은 단계 속도 × 전속 배율", () => {
    expect(yachtTopSpeed(1)).toBeCloseTo(93);
    expect(yachtTopSpeed(3)).toBeGreaterThan(yachtTopSpeed(2));
    expect(yachtTopSpeed(9)).toBe(yachtTopSpeed(1));
  });

  it("엔진: 꺼져 있으면 0, 멈춤은 공회전, 빠를수록 크고 높게 (전속 1)", () => {
    expect(yachtEngineMix(50, top, false)).toEqual({ level: 0, rpm: 0 });
    expect(yachtEngineMix(0, top, true).level).toBe(YACHT_ENGINE_IDLE);
    let last = -1;
    for (const sp of [0, 10, 30, 60, 93]) {
      const m = yachtEngineMix(sp, top, true);
      expect(m.level).toBeGreaterThan(last);
      last = m.level;
    }
    expect(yachtEngineMix(top, top, true).level).toBeCloseTo(1);
    expect(yachtEngineMix(500, top, true)).toEqual({ level: 1, rpm: 1 });
    expect(yachtEngineMix(Number.NaN, top, true).level).toBe(YACHT_ENGINE_IDLE);
  });

  it("엔진 높낮이: 회전에 따라 오르고, 런어바웃 > 모던 > 트롤러, 파티보트는 모던과 같음", () => {
    const m = YACHT_ENGINE_VOICE.modern;
    expect(yachtEngineHz(m, 1)).toBeCloseTo(yachtEngineHz(m, 0) * 2);
    expect(yachtEngineHz(YACHT_ENGINE_VOICE.runabout, 0.5)).toBeGreaterThan(yachtEngineHz(m, 0.5));
    expect(yachtEngineHz(YACHT_ENGINE_VOICE.trawler, 0.5)).toBeLessThan(yachtEngineHz(m, 0.5));
    expect(yachtEngineVoice("party")).toBe(m);
    expect(yachtEngineVoice("없는 디자인")).toBe(m);
  });

  it("물소리: 멈추면 0, 속도에 비례 (뱃머리는 천천히면 작게)", () => {
    expect(yachtWakeLevel(0, top)).toBe(0);
    expect(yachtBowLevel(3, top)).toBe(0);
    expect(yachtWakeLevel(60, top)).toBeGreaterThan(yachtWakeLevel(30, top));
    expect(yachtBowLevel(93, top)).toBeCloseTo(1);
    expect(yachtBowLevel(20, top)).toBeLessThan(yachtWakeLevel(20, top));
  });

  it("남의 배 거리 감쇠: 가까우면 상한, 멀수록 작게, 화면 밖은 가까울 때만", () => {
    expect(yachtPeerGain(0, true)).toBe(YACHT_PEER_GAIN);
    expect(yachtPeerGain(YACHT_PEER_NEAR, true)).toBe(YACHT_PEER_GAIN);
    expect(yachtPeerGain(200, true)).toBeLessThan(YACHT_PEER_GAIN);
    expect(yachtPeerGain(300, true)).toBeLessThan(yachtPeerGain(200, true));
    expect(yachtPeerGain(YACHT_PEER_FAR, true)).toBe(0);
    expect(yachtPeerGain(YACHT_PEER_OFF - 1, false)).toBeGreaterThan(0);
    expect(yachtPeerGain(YACHT_PEER_OFF + 1, false)).toBe(0);
    expect(yachtPeerGain(Number.POSITIVE_INFINITY, true)).toBe(0);
  });

  it("남의 배는 크게 들리는 2척만 (0에 가까운 배는 빼요)", () => {
    const list = [
      { id: "a", gain: 0.1 },
      { id: "b", gain: 0.5 },
      { id: "c", gain: 0.005 },
      { id: "d", gain: 0.3 },
    ];
    expect(YACHT_PEER_MAX).toBe(2);
    expect(yachtPickPeers(list).map((p) => p.id)).toEqual(["b", "d"]);
    expect(yachtPickPeers([{ id: "c", gain: 0.005 }])).toEqual([]);
    expect(list.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("돌 때 물 튀김: 방향이 바뀌고 움직일 때만, 너무 잦으면 쉼", () => {
    expect(yachtTurnSplash({ f: 1 }, { f: -1 }, 40, 5_000)).toBe(true);
    expect(yachtTurnSplash({ f: 1 }, { f: 1, o: 1 }, 40, 5_000)).toBe(true);
    expect(yachtTurnSplash({ f: 1 }, { f: 1 }, 40, 5_000)).toBe(false);
    expect(yachtTurnSplash({ f: 1 }, { f: -1 }, 5, 5_000)).toBe(false);
    expect(yachtTurnSplash({ f: 1 }, { f: -1 }, 40, 100)).toBe(false);
  });
});
