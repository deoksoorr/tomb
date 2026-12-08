// 12/01 폰 칩 줄 [냄비] 칩(components/overlay/PotChip)에 들어가는 「시간이 정해진 효과」 줄.
// 좌대 입장권(camp:raft:ticket)·캠핑장 먹거리(foodState)·요리 버프(bridge me:cookBuffs — lib/cooking/client가 응답마다 알린다)는 칩이 직접 읽는다.
// 그 밖에 새로 생기는 효과는 여기 setPotItems(출처, 줄 목록)로 넣으면 칩 개수·가장 먼저 끝나는 시간·펼친 목록에 같이 나온다 (빈 배열이면 그 출처를 뺀다).

export type PotItem = {
  /** 출처 안에서 겹치지 않는 id */
  id: string;
  /** 목록에 보일 이름 (예: 「참돔 구이」) */
  name: string;
  /** 효과 한 줄 (예: 「대물 확률 +8%」, 없으면 이름만) */
  fx?: string;
  /** 걸린 시각 (ms, 막대 비율용 — 없으면 막대를 가득으로) */
  at?: number;
  /** 끝나는 시각 (ms) */
  until: number;
  /** 12/7 줄 앞 작은 그림 (축복 = 왕관) */
  icon?: "crown";
};

const sources = new Map<string, readonly PotItem[]>();
let snapshot: readonly PotItem[] = [];
const listeners = new Set<() => void>();

/** 출처(예: "cook-extra")의 줄을 통째로 바꾼다 */
export function setPotItems(source: string, items: readonly PotItem[]): void {
  if (items.length) sources.set(source, items);
  else sources.delete(source);
  snapshot = [...sources.values()].flat();
  listeners.forEach((fn) => fn());
}

export const potItems = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getSnapshot: (): readonly PotItem[] => snapshot,
};
