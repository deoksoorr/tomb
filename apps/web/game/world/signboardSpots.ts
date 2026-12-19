import type { SignMap } from "@/lib/signboard/rules";

// 12/17 맵 전광판 자리 (순수 숫자 — 마을 layout · 바닷가 seaLayout · 캠핑장 campLayout이 충돌을 더하고, 그림·말 걸기는 SignboardView).
// 운영자: 「진짜 잘 보이는 곳」 — 마을 동상 앞 · 바닷가 매점 앞 선착장 망원경 아래(12/18 옮김) · 캠핑장 폭포 앞. 자리 검사는 signboardSpots.test (겹침·물·통행)
//  - 마을: 기부 동상 광장 앞, 광장으로 들어오는 다리(704~736) 북쪽 끝 왼쪽 물가 (물가 바로 위 — 판 위 끝 = 화로 발밑 줄이라 동상 받침·화로·화분을 가리지 않는다)
//  - 바닷가: 12/18 운영자 「매점 앞 선착장 오른쪽 망원경 아래」 — 선착장 난간 동쪽, 선착장 망원경(900,484) 바로 아래 갯벌 윗자락.
//    다리는 만조선(TIDE_HIGH_Y 538) 위라 늘 마른 땅 · 난간(x 892)과 요리 화로(949~975) 사이 · 판 아래 부잔교 길 충돌(y 552~)보다 위
//  - 캠핑장: 달그늘 소(폭포 웅덩이) 바로 아래, 폭포 다리 동쪽 물가 길 (4번 카라반 터 위 · 가로등 왼쪽)
// 판 모양은 기획 시안 그대로: 폭 60 · 판 높이 26 · 다리 14 · 차양 4 (발 = 다리 아래 가운데). 충돌은 다리 받침 2칸만 — 판은 머리 위라 뒤로 지나가면 가려진다 (깊이 = 발 y)

export const SIGN_W = 60;
export const SIGN_H = 26;
export const SIGN_LEG = 14;
/** 차양이 판 위로 올라온 줄 수 · 좌우로 내민 칸 */
export const SIGN_ROOF = 4;
export const SIGN_EAVE = 2;

export const SIGNBOARD_SPOTS: Readonly<Record<SignMap, { x: number; y: number }>> = {
  village: { x: 664, y: 686 },
  sea: { x: 920, y: 528 },
  camp: { x: 712, y: 370 },
};

/** 말 걸기 반지름 (판 앞 가운데에서) */
export const SIGN_TALK_R = 30;
export const SIGN_TALK_LABEL = "전광판 보기";

/** 다리 받침 두 칸 (발판 7×3) */
export function signboardColliders(map: SignMap): { x: number; y: number; w: number; h: number }[] {
  const s = SIGNBOARD_SPOTS[map];
  const x0 = s.x - SIGN_W / 2;
  return [
    { x: x0 + 8, y: s.y - 3, w: 7, h: 3 },
    { x: x0 + SIGN_W - 15, y: s.y - 3, w: 7, h: 3 },
  ];
}

/** 말 걸기 자리: 판 앞 가운데 (마을 다리 쪽 물가라 앞은 물 — 판 바로 아래·양옆 어디서든 닿게 반지름을 넉넉히) */
export function signboardTalkAt(map: SignMap): { x: number; y: number } {
  const s = SIGNBOARD_SPOTS[map];
  return { x: s.x, y: s.y + (map === "village" ? -2 : 6) };
}

/** 그림 한 장이 덮는 월드 상자 (나무·장식을 비킬 때) */
export function signboardBox(map: SignMap, pad = 0): { x: number; y: number; w: number; h: number } {
  const s = SIGNBOARD_SPOTS[map];
  return { x: s.x - SIGN_W / 2 - SIGN_EAVE - pad, y: s.y - SIGN_H - SIGN_LEG - SIGN_ROOF - pad, w: SIGN_W + SIGN_EAVE * 2 + pad * 2, h: SIGN_H + SIGN_LEG + SIGN_ROOF + pad * 2 };
}
