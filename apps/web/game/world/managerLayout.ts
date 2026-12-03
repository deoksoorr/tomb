import type { Interactable, Rect } from "./layout";

// 12/3 「마을 관리인」 상주 자리 (순수 — layout.ts가 충돌·상호작용에 더하고, 그림·이름표·몸 충돌은 ManagerView가 놓는다).
//  프롤로그·이야기의 그 관리인 (키다리 유령 #86a07a, 남색 모자+금띠, 목걸이 명찰, 노란 완장, 클립보드 — game/world/PrologueWorld bakeManager).
//  광장 큰 모닥불 (720,456) 동쪽: 오른쪽 그루터기 둘(792,450·474)과 동쪽 해먹(892,456) 사이 돌바닥 한가운데 (836,462).
//  모닥불 둘레 바닥 고리(반지름 ~92) 바로 바깥이라 통나무·그루터기에 앉는 사람·요리 E(불 반경 46)와 떨어져 있고,
//  해먹 기둥(x 870)과도 29px 띄워 그 사이로 걸어 지나갈 수 있다 (광장은 사방이 트인 돌바닥 — 막히는 길목이 아니다, manager.test).
//  말 걸면 이야기 대화 창(components/overlay/StoryTalk, bridge story:manager)에 진행에 맞는 한마디 (lib/storyManager)

export const VILLAGE_MANAGER = { x: 836, y: 462 } as const;

/** E 안내 (바닷가·캠핑장 주민 「E 숨비 할망 말 걸기」와 같은 말투) */
export const MANAGER_LABEL = "마을 관리인 말 걸기";
export const MANAGER_NAME = "마을 관리인";

/** 충돌: 발밑 몸통만 (플레이어 발 상자와 같은 높이 — 키 큰 그림 뒤로는 지나갈 수 있다) */
export function managerColliders(): Rect[] {
  const m = VILLAGE_MANAGER;
  return [{ x: m.x - 5, y: m.y - 5, w: 10, h: 5 }];
}

/** E·[상호작용]: 관리인 둘레 어느 쪽에서든 (앞·옆에서 말 걸면 그쪽으로 돌아본다) */
export function managerInteractables(): Interactable[] {
  const x = VILLAGE_MANAGER.x;
  const y = VILLAGE_MANAGER.y + 4;
  return [{ id: "portal:manager", kind: "portal", portal: "manager", x, y, r: 22, ax: x, ay: y, label: MANAGER_LABEL }];
}

/**
 * 돌아다니는 주민(불씨 등)이 쉬거나 들르는 점으로 고르지 않고 지나가지도 않을 자리: 관리인 그림 둘레 (그림 위에 겹쳐 서 있지 않게).
 * 플레이어 걷기는 막지 않는다 (몸 충돌은 managerColliders)
 */
export function nearManager(x: number, y: number): boolean {
  const m = VILLAGE_MANAGER;
  return x > m.x - 18 && x < m.x + 18 && y > m.y - 30 && y < m.y + 10;
}
