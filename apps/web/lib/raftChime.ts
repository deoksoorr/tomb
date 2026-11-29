import { bridge } from "@/game/bridge";
import { audioLife } from "./audioLife";
import { releaseOnEnd, sharedAudioContext } from "./sharedAudio";
import { busGain, loadSoundMix } from "./soundMix";

// 11/29 좌대 연장 알림음: 연장 칸이 처음 뜰 때(끝나기 10분 전 · 내 좌대 위) 짧은 두 음 「띵동」.
//  - 공용 오디오 컨텍스트에서 바로 합성한다 (lib/chatChime·titleChime과 같은 방식). 효과음 갈래(soundMix "sfx") 볼륨·끄기를 따른다
//  - 입장권 하나(끝나는 시각)에 한 번만 — 마루에서 내려갔다 다시 올라와도 또 울리지 않는다 (창 안에 처음 올라오면 그때 울린다)

/** 입장권(끝나는 시각 = key)마다 한 번만 play를 부른다. key가 null이면(연장 칸 없음) 아무것도 안 한다. 울렸으면 true */
export function createRaftChimer(play: () => void) {
  let last: number | null = null;
  return (key: number | null): boolean => {
    if (key === null || key === last) return false;
    last = key;
    play();
    return true;
  };
}

/** 부드러운 두 음 (솔 → 높은 도, 약 0.45초). 효과음 갈래 볼륨을 따른다 */
export function playRaftChime(): void {
  const vol = busGain(bridge.last("audio:mix") ?? loadSoundMix(), "sfx");
  if (vol <= 0 || audioLife.hidden) return;
  const ac = sharedAudioContext();
  // 멈춘 컨텍스트에 걸어 두면 깨어날 때 밀린 소리가 한꺼번에 난다 → 건너뛴다
  if (!ac || ac.state !== "running") return;
  try {
    const t0 = ac.currentTime;
    [784, 1046.5].forEach((f, i) => {
      const t = t0 + i * 0.13;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.08 * vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.32);
      releaseOnEnd(o, g);
    });
  } catch {
    // 오디오를 못 쓰면 조용히
  }
}

/** 앱에서 쓰는 연장 알림음 판정기 (game/camp/CampRafts가 연장 칸을 띄울 때 끝나는 시각으로 부른다) */
export const chimeForRaftRenew = createRaftChimer(playRaftChime);
