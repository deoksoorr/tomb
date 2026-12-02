import type { BbqItem } from "@tomb/protocol";

// 12/1 먹거리 카드 글 (그릴 [사 먹기]·매점·자판기 — components/cook/FoodShopGrid): 효과 칩 + 한 줄 설명. 폰 2열 카드에도 한 줄
const minutes = (ms: number) => Math.round(ms / 60_000);
const bigX = (m: BbqItem) => m.scale >= 2 && Number.isInteger(m.scale);
const pctUp = (x: number) => Math.round((x - 1) * 100);

/** 효과 칩 「몸 커지기 · 3분」·「이동 속도 · 7분」·「취기 +1단계」 (요리 칩처럼 이름 · 시간, 수치는 아래 설명에) */
export function bbqChip(m: BbqItem): string {
  if (m.kind === "grow") return `몸 커지기 · ${minutes(m.ms)}분`;
  if (m.kind === "speed") return `${m.trail ? "이동 속도·잔상" : "이동 속도"} · ${minutes(m.ms)}분`;
  if (m.kind === "sober") return "취기 -1단계";
  return "취기 +1단계";
}

/** 한 줄 설명 「몸이 3배로 커져요」 */
export function bbqDesc(m: BbqItem): string {
  if (m.kind === "grow") return bigX(m) ? `몸이 ${m.scale}배로 커져요` : `몸이 ${pctUp(m.scale)}% 커져요`;
  if (m.kind === "speed") return `걸음이 ${pctUp(m.speed)}% 빨라져요`;
  if (m.kind === "sober") return "취기가 한 단계 내려가요";
  return "한 잔마다 취기가 올라요";
}

/** 카드에 올리면 보이는 긴 글 (메뉴 소개 + 효과 전부) */
export function bbqTitle(m: BbqItem): string {
  if (m.kind === "grow") return `${m.note} ${minutes(m.ms)}분 동안 ${bbqDesc(m)}.`;
  if (m.kind === "speed") return `${m.note} ${minutes(m.ms)}분 동안 마을·캠핑장·바닷가에서 ${pctUp(m.speed)}% 빨리 걸어요.${m.trail ? " 걸으면 잔상이 따라와요." : ""}`;
  if (m.kind === "sober") return `${m.note} 마시면 취기가 한 단계 내려가요.`;
  return `${m.note} 한 잔마다 취기가 하나씩 올라요. 10분에 하나씩 깨요.`;
}
