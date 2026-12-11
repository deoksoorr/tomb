// 12/10 운영자 「배가 튜브나 다른 도구랑 겹치면 배가 제일 아래에 있는데? … 배 위아래 모션은 왜 없음?」
//
// 1) 깊이 — 움직이는 요트(출항·연안 운전·닻·귀항·먼바다)는 한 덩어리:
//    선체 바닥(물높이 W) 기준으로 배 그림·갑판 가구·깃발·이름판·갑판 위 사람의 원래 y 정렬 깊이 d를 W 바로 위 좁은 띠로 눌러 담는다 (안 순서는 그대로).
//    → 물높이보다 위(뒤)에 있는 튜브·헤엄·카약·부표·다른 배는 배 전체 뒤, 아래(앞)에 있는 것은 배 전체 앞.
//    정박한 배(마리나 칸)는 예전 규칙 그대로 (선체는 부잔교 바닥 바로 위, 돛대·앞 뱃전·가구는 y 정렬 — 부잔교 사람과 맞물린다).
// 2) 출렁임 — 배가 물 위에서 천천히 위아래로 (정수 px, 위로만 — 칸 이름표에 닿지 않게).
//    12/10 운영자 「위아래 모양은 왜 없지?」(1~2px라 안 보였다) → 정박·닻 2px(약 2.5초에 한 번) · 항해 3px(약 2초) · 먼바다 큰 어군·비 4px.
//    그림은 다시 굽지 않고 자리만 (SeaMarina), 갑판 위 사람은 그림만 들어 올린다 (AvatarView deckLift — 발 자리·충돌은 그대로).

/** 덩어리 안 깊이 눌러 담기 비율 (갑판 90px → 3.6 깊이). 사람 그림 곁층(그림자·꾸미기 ±0.45)이 갑판 몇 px 안에서만 어긋나게 */
export const YACHT_LUMP_K = 0.04;

/** 움직이는 요트의 원래 깊이 d (월드 y 정렬값) → 덩어리 깊이 (물높이 W 바로 위) */
export function yachtLump(W: number, d: number): number {
  return W + (d - W) * YACHT_LUMP_K;
}

/**
 * 갑판 아래 층(선체·무늬·밤 불빛)의 덩어리 깊이: 덩어리 맨 뒤(top = 가장 북쪽 원래 깊이)보다 조금 아래 —
 * 갑판 위 사람 곁층(그림자 −0.5 등)보다 늘 아래. u = 칸 자리 때 deckDepth 기준 차 (선체 −1 · 무늬 −0.95 · 불빛 −0.9)
 */
export function yachtLumpUnder(W: number, top: number, u: number): number {
  return yachtLump(W, top) - 0.6 + u * 0.1;
}

/**
 * 배 층 하나의 깊이. z = 칸 자리 규칙 (u = 갑판 아래 층 deckDepth 기준 · r = y 정렬 층 그림 위 끝 oy 기준), top = r 가장 작은 값 (그림 기준).
 * lump(움직이는 배)면 물높이 W 기준 한 덩어리, 아니면 칸 자리 깊이 그대로
 */
export function yachtLayerDepth(z: { u?: number; r?: number }, at: { oy: number; W: number; top: number; deckDepth: number; lump: boolean }): number {
  if (z.u !== undefined) return at.lump ? yachtLumpUnder(at.W, at.oy + at.top, z.u) : at.deckDepth + z.u;
  const d = at.oy + (z.r ?? 0);
  return at.lump ? yachtLump(at.W, d) : d;
}

/** 물 상태 — dock 칸·anchor 닻 내림 = 잔잔, sail 달림(speed px/s), rough = 먼바다 큰 어군·비 */
export type YachtSea = { kind: "dock" | "anchor" | "sail"; speed?: number; rough?: boolean };

export const YACHT_SEA_DOCK: YachtSea = { kind: "dock" };

/** 출렁임 폭 (px — 위아래 전체). 12/10 눈에 보이게: 정박·닻 2 · 항해 3 · 먼바다 큰 어군·비 4 */
export const YACHT_BOB_AMP = { calm: 2, sail: 3, rough: 4 } as const;
export function yachtBobAmp(s: YachtSea): number {
  if (s.rough) return YACHT_BOB_AMP.rough;
  return s.kind === "sail" ? YACHT_BOB_AMP.sail : YACHT_BOB_AMP.calm;
}

/** 한 번 오르내리는 시간 (ms) — 잔잔하면 느리게 (정박·닻 약 2.5초) */
export function yachtBobPeriod(s: YachtSea): number {
  const base = s.kind === "sail" ? 2_000 : 2_500;
  return s.rough ? base * 0.8 : base;
}

/** 배마다 다른 위상 (칸 번호로 — 나란히 정박한 배가 같이 오르내리지 않게) */
export function yachtBobPhase(berth: number): number {
  return (berth * 2.399963) % (Math.PI * 2);
}

/** 지금 출렁임 (정수 px — 0 = 제자리, 음수 = 위로 들림). ph = 쌓인 위상(라디안), amp = 폭 */
export function yachtBob(ph: number, amp: number): number {
  if (!(amp > 0)) return 0;
  const w = 0.5 + 0.5 * Math.sin(ph);
  return -Math.round(w * amp) || 0;
}
