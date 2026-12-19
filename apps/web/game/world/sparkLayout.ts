import type { Interactable, Rect } from "./layout";

// 12/17 「반짝 공방」 반짝 씨 자리 (순수 — layout.ts가 충돌·상호작용에 더하고, 그림·이름표·몸 충돌은 SparkView가 놓는다).
//  12/17 운영자: 모닥불 왼쪽 해먹(548,456) 위쪽으로 옮김 (해먹과 광장 나무(556,372) 사이 빈 돌바닥). 서 있는 NPC.
//  말 걸면 꾸밈샵 창 (bridge spark:open → components/sparkShop/SparkShopDialog). 자리 검사는 spark.test

export const SPARK_SHOP = { x: 548, y: 412 } as const;

export const SPARK_TITLE = "반짝 공방";
export const SPARK_NAME = "반짝 씨";
export const SPARK_LABEL = "반짝 씨에게 말 걸기";

/** 충돌: 발밑 몸통만 */
export function sparkColliders(): Rect[] {
  const m = SPARK_SHOP;
  return [{ x: m.x - 5, y: m.y - 5, w: 10, h: 5 }];
}

/** E·[상호작용]: 반짝 씨 둘레 어느 쪽에서든 */
export function sparkInteractables(): Interactable[] {
  const x = SPARK_SHOP.x;
  const y = SPARK_SHOP.y + 4;
  return [{ id: "portal:spark", kind: "portal", portal: "spark", x, y, r: 22, ax: x, ay: y, label: SPARK_LABEL }];
}

/** 주민이 쉬거나 지나가지 않을 자리 (그림 위에 겹쳐 서지 않게) */
export function nearSpark(x: number, y: number): boolean {
  const m = SPARK_SHOP;
  return x > m.x - 18 && x < m.x + 18 && y > m.y - 30 && y < m.y + 10;
}
