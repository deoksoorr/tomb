// 12/10 달물결 포구 바베큐 그릴 (운영자 「바닷가 마을에서도 중간중간 요리할 수 있는 바베큐 같은 걸 만들어 줘야 할 듯」).
// 파라솔 달린 바비큐 스탠드 셋 — 사람이 오가는 백사장 길목마다 (그림은 web game/sea/seaGrillArt · SeaGrills).
// 요리 자리는 cookSpots COOK_SPOTS(kind grill — 캠핑장 그릴과 같은 레시피 규칙)에 들어가 화면 E 자리와 서버 확인이 같은 표를 쓴다.
// 순수 숫자 (서버·클라이언트·테스트 공통). x·y = 그릴 받침 바닥 가운데 (그림 원점)

type Rect = { x: number; y: number; w: number; h: number };

export type SeaGrill = { id: string; x: number; y: number; name: string };

export const SEA_GRILLS: readonly SeaGrill[] = [
  // 서쪽 작은 만 백사장 — 마리나 가는 다리 입구 오른쪽 위 (해먹 아래, 선베드 첫 벌 왼쪽)
  { id: "grillW", x: 288, y: 440, name: "서쪽 백사장" },
  // 가운데 백사장 — 선베드 셋째 벌과 피크닉 탁자 사이 (수족관 문어·과자 자판기 옆)
  { id: "grillP", x: 742, y: 446, name: "피크닉 탁자 옆" },
  // 선착장 입구 — 매점·음료 자판기 앞 모래 (선착장 다리 오른쪽)
  { id: "grillK", x: 962, y: 484, name: "매점 앞" },
];

/** E 자리 (드럼 앞 — 받침에서 아래로) · 닿는 반경 */
export const SEA_GRILL_COOK_DX = 0;
export const SEA_GRILL_FRONT_DY = 12;
export const SEA_GRILL_REACH = 22;

/**
 * 그릴이 막는 바닥 (왼쪽 손잡이 ~ 오른쪽 다리 — 옆 선반은 허리 높이라 막지 않는다). 뒤로는 지나가고 앞에 서서 굽는다.
 * 12/10 QA: 받침 깊이 6이던 때 드럼 바로 뒤(1~6px)에 서면 몸이 드럼에 다 가려져 이름표만 남았다 → 드럼 바닥 자리(깊이 12)까지 막아
 * 뒤로 지나갈 때는 다리만 드럼에 가리고 윗몸은 보이게
 */
export const SEA_GRILL_DEPTH = 12;
export function seaGrillCollider(g: Pick<SeaGrill, "x" | "y">): Rect {
  return { x: g.x - 13, y: g.y - SEA_GRILL_DEPTH, w: 26, h: SEA_GRILL_DEPTH };
}
