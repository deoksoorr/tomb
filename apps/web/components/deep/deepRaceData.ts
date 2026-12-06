import { request } from "@/lib/api";
import type { DeepHallResponse, DeepRaceResponse } from "@/lib/deep/raceRank";
import { DEEP_RACE_SETS, deepDepthTitleName } from "@/lib/deep/raceRewards";
import { setLiveTitleName } from "@/lib/titles";

// 12/5 레이스 창 [심해 레이스] 탭이 읽는 서버 값 (GET만) + 깊이 1위 칭호 이름 「지난주 심해 ○○m」 채우기.
// 칭호 이름의 ○○는 지난주 1위 기록이라 모든 화면이 같다 — 처음 그 칭호를 그릴 때 명예의 전당(CDN 30초)을 한 번 읽어 채운다 (세션에 한 번, 실패하면 다음에 다시).

export const deepRace = () => request<DeepRaceResponse>("/api/deep/race", { cache: "no-store" });
export const deepRaceHall = () => request<DeepHallResponse>("/api/deep/race/hall");

/** 서버가 알려 준 지난주 깊이 1위 기록으로 칭호 이름을 채운다 */
export function nameDepthTitle(lastDepth: number | null | undefined): void {
  setLiveTitleName(DEEP_RACE_SETS.dive.title, lastDepth ? deepDepthTitleName(lastDepth) : null);
  known = true;
}

let known = false;
let wait: Promise<void> | null = null;
/** 깊이 칭호 이름을 아직 모르면 한 번 읽는다 (머리 위 칭호·칭호 창이 그 칭호를 그릴 때) */
export function ensureDepthTitleName(): Promise<void> {
  if (known) return Promise.resolve();
  return (wait ??= deepRaceHall()
    .then((h) => nameDepthTitle(h.lastDepth))
    .catch(() => undefined)
    .finally(() => {
      wait = null;
    }));
}
export const DEPTH_TITLE_ID = DEEP_RACE_SETS.dive.title;
