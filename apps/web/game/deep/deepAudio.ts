import { bakeLayers, RpgSfx } from "../rpg/sfx";
import { AmbientLoop } from "../world/ambientLoop";
import { DEEP_GAP, DEEP_SND_GAP, deepLoop, deepSound, type DeepLoopId, type DeepOpt, type DeepSoundEv } from "./deepSound";

// 12/5 달물결 심해 소리 (효과음 갈래 음량·끄기를 따른다).
//  - 효과음: deepSound 합성음 (판 안은 HuntScene의 sfx.synth, 창·연출은 여기 공용 RpgSfx)
//  - 환경음: deepLoop 한 바퀴를 OfflineAudioContext로 한 번 구워(bakeLayers — 꼬리는 앞으로 접어 이음새 없이) AmbientLoop 버퍼 루프로

let shared: RpgSfx | null = null;
/** 창·연출용 공용 소리 (한 번 만들어 계속 쓴다) */
export function deepSfx(): RpgSfx {
  return (shared ??= new RpgSfx());
}

type Synth = { synth(key: string, layers: ReturnType<typeof deepSound>, gapMs?: number): void };
/** 심해 효과음 한 번 (host 없으면 공용) */
export function playDeep(ev: DeepSoundEv, o: DeepOpt = {}, host: Synth = deepSfx()): void {
  host.synth(`deep:${ev}`, deepSound(ev, o), DEEP_GAP[ev] ?? DEEP_SND_GAP);
}

const baked = new Map<DeepLoopId, Promise<AudioBuffer | null>>();
/** 환경음 루프 (set(0..1)로 크기 — 처음 들릴 때 한 번 굽는다) */
export function deepAmbient(id: DeepLoopId, gain = 1): AmbientLoop {
  return new AmbientLoop(deepSfx(), `deep:${id}`, {
    gain,
    make: (ac) => {
      let p = baked.get(id);
      if (!p) {
        const l = deepLoop(id);
        p = bakeLayers(l.layers, l.len, ac.sampleRate).catch(() => null);
        baked.set(id, p);
      }
      return p;
    },
  });
}
