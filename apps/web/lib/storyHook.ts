import type { StoryGuide, StoryNpc } from "./story";

// 12/3 이야기 NPC 말 걸기: 맵 장면(game/world/life/Folk · game/camp/CampScene)이 평소 대사·분양 창을 열기 전에 먼저 묻는다.
// 이야기 대화 창(components/overlay/StoryTalk)이 지금 그 사람 장면을 띄우면 true → 장면은 평소 동작을 건너뛴다.

type Hook = (npc: StoryNpc) => boolean;
let hook: Hook | null = null;

export function setStoryTalkHook(fn: Hook | null): void {
  hook = fn;
}

/** 이야기 장면이 이 말 걸기를 가져갔는지 (가져갔으면 평소 대사·창을 열지 않는다) */
export function storyTakesTalk(npc: string): boolean {
  if (!hook || (npc !== "clamgran" && npc !== "keeper" && npc !== "suni")) return false;
  try {
    return hook(npc);
  } catch {
    return false;
  }
}

// 12/3 새 계정 캠핑장 잠금 안내 (2장 끝나기 전): 정류장·친구한테 가기가 버스를 태우기 전에 묻는다. 진짜 막기는 입장 토큰(캠핑장 허락 — app/api/join)
let campLock: string | null = null;
export function setStoryCampLock(msg: string | null): void {
  campLock = msg;
}
/** 캠핑장이 아직 잠겼으면 안내 글, 아니면 null */
export function storyCampLockMsg(): string | null {
  return campLock;
}

// 12/9 이야기 안내 (맵 위 「!」·방향 화살표·제자리 서기·작은 지도): StoryTalk가 내 진행으로 정하고, 맵 장면(game/story/StoryGuide)·작은 지도가 매 프레임 읽는다
let guide: StoryGuide | null = null;
export function setStoryGuide(g: StoryGuide | null): void {
  guide = g;
}
export function storyGuideNow(): StoryGuide | null {
  return guide;
}
