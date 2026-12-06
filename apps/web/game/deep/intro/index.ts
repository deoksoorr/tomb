import type { DeepZoneId } from "@/lib/deep/rules";
import type { DeepSoundEv } from "../deepSound";
import { CORAL_SOUND_AT, coralScene } from "./coralIntro";
import { DIVE_SOUND_AT, diveScene } from "./diveIntro";
import type { Scene } from "./kit";
import { SHIP_SOUND_AT, shipScene } from "./shipIntro";
import { TRENCH_SOUND_AT, trenchScene } from "./trenchIntro";

// 12/6 달물결 심해 입장 연출 — 행선지마다 다른 장면·소리 (운영자 「사냥터별 입장씬은 왜 다 통일돼 있냐」).
//  유람선: 잠수종 → 기운 「단합호」 → 녹슨 철문 삐걱 → 물 새는 복도 · 산호 미로: 빙글 도는 산호 터널 → 미로 입구에 툭 ·
//  심해 잠수: 달밤 정류장에서 첨벙 → 산소 줄 달고 어두운 물속으로 · 결재권자: 엘리베이터 띵 → B1→B999 → 붉은 집무실
//  소리는 deepSound의 「들어가기」(ship:enter …)를 장면 박자에 맞춰 연출이 튼다 (판 시작 때 다시 틀지 않는다).

export type IntroDef = {
  make: (W: number, H: number) => Scene;
  /** 장면 길이 (초) */
  dur: number;
  /** [몇 초에, 무슨 소리] */
  sounds: readonly (readonly [number, DeepSoundEv])[];
  /** 사냥터 이름·조건 글자가 떠오르는 때 (초) */
  titleAt: number;
  /** 움직임 줄이기 설정일 때 보여 줄 한 장면 (초) */
  still: number;
};

export const INTROS: Record<DeepZoneId, IntroDef> = {
  ship: { make: shipScene, dur: 3.9, sounds: [[0, "st:open"], [SHIP_SOUND_AT, "ship:enter"]], titleAt: 2.75, still: 1.2 },
  maze: { make: coralScene, dur: 3.3, sounds: [[CORAL_SOUND_AT, "coral:enter"]], titleAt: 1.95, still: 2.6 },
  dive: { make: diveScene, dur: 3.6, sounds: [[DIVE_SOUND_AT, "dive:enter"]], titleAt: 1.7, still: 3.0 },
  boss: { make: trenchScene, dur: 3.7, sounds: [[TRENCH_SOUND_AT, "trench:enter"]], titleAt: 2.6, still: 3.0 },
};
