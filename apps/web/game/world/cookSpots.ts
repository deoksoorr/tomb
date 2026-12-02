import { COOK_SPOTS, type MapId } from "@tomb/protocol";
import type { Interactable } from "./layout";

// 12/1 요리하는 곳 E 자리 (모닥불 — protocol COOK_SPOTS, 서버 확인과 같은 표). 바베큐 그릴은 그릴 창 [요리하기] 칸이라 여기 없다.

export const COOK_LABEL = "요리하기";

/** 그 맵 모닥불 요리 자리 (마을 Interactable 모양 — 캠핑장·바닷가는 각 장면이 자기 모양으로 옮긴다) */
export function cookInteractables(map: MapId): Interactable[] {
  return COOK_SPOTS.filter((s) => s.map === map && s.kind === "bonfire").map((s) => ({ id: s.id, kind: "cook", x: s.x, y: s.y, r: s.r, ax: s.x, ay: s.y, label: COOK_LABEL }));
}
