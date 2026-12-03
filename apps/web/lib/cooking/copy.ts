import { foodName, MYSTERY_FOOD, SOOT_BUFF } from "./catalog";
import { buffDurationMs, buffsOfFood, type CookOutcome } from "./rules";
import type { CookResponse } from "./types";
import { buffDesc } from "./desc";
import { fnName } from "./hudView";
import { buffLine, buffShort, fnKindOf } from "./view";
import { speciesById } from "../forage/catalog";

// 12/1 요리 결과·먹기·팔기 짧은 글 (운영자 「너무 다 길어」 — 폰 360폭에서도 한 줄씩). 따옴표 없이 「이름 ×수 획득」 꼴, 표준 게임 용어.
// 요리 창 결과 카드·가방 [요리] 칸 알림이 같이 쓴다.

/** 칩·알림에 쓰는 버프 이름 (얼굴 그을음은 짧게 「그을음」) */
const chipName = (id: string): string => (id === SOOT_BUFF ? "그을음" : buffShort(id));

/** 설명 문장과 같이 보일 때의 이름: 기능 버프는 수치를 뗀다 (수치는 설명 문장에 — 「사냥 공격력」 + 「사냥 공격력이 10% 올라요」) */
export const buffLabel = (id: string): string => {
  const k = fnKindOf(id);
  return k ? fnName(k) : chipName(id);
};

/** 버프 작은 칩 「김 모락 · 30분」 (그을음·체해서 초록도 같은 꼴). 버프가 여럿이면 이름을 「·」로. 밑에 descOf 한 줄이 붙는다 */
export function buffChip(foodId: string): string {
  const ids = buffsOfFood(foodId);
  if (!ids.length) return "";
  return `${ids.map(buffLabel).join(" · ")} · ${Math.round(buffDurationMs(foodId, { buffTime: 0 }) / 60_000)}분`;
}

/** 레시피 북·가방 [버프] 칸: 꾸미기는 「둘레 효과 「김 모락」」, 기능은 수치 뗀 이름 (아래 [효과] 칸에 설명 문장) */
export const buffNamesText = (foodId: string): string =>
  buffsOfFood(foodId)
    .map((id) => (fnKindOf(id) ? buffLabel(id) : buffLine(id)))
    .join(" · ");

/** 그 요리를 먹으면 걸리는 버프의 한 문장 설명 (여럿이면 첫 버프 — 1차 요리는 모두 버프 하나) */
export const descOf = (foodId: string): string => buffDesc(buffsOfFood(foodId)[0] ?? "");

/** 12/3 버프마다 한 문장 (코스 요리처럼 버프가 여럿일 때 — 설명이 없는 버프는 뺀다) */
export const descsOf = (foodId: string): string[] => buffsOfFood(foodId).map((id) => buffDesc(id)).filter((d) => !!d);

/** 「고등어 숯불구이 ×2 획득」 */
export const gotLine = (foodId: string, n: number): string => `${foodName(foodId)} ×${n} 획득`;

export type ResultCopy = {
  tone: "ok" | "great" | "burnt" | "mystery";
  /** 한 줄 제목 (성공! · 대성공! · 실패… · 레시피 없음 · n번 요리) */
  title: string;
  /** 한 줄씩 (획득·묶음 결과) */
  lines: string[];
  /** 버프 칩 (먹으면) */
  chip: string;
  /** 칩 아래 한 줄: 버프가 하는 일 (「몸에서 김이 모락모락 나요」) */
  desc: string;
  /** 작은 글 한 줄씩 (경험치 · 새 레시피 · 못 담음 · 남은 재료) */
  meta: string[];
  /** 그림 (요리 칸 id)과 그림 위 ×수 */
  food: string;
  count: number;
};

/** course = 12/3 코스 요리 결과 (코스 id) */
type R = Pick<CookResponse, "outcome" | "recipe" | "food" | "got" | "lost" | "kept" | "isNew" | "gainedXp" | "batch"> & Partial<Pick<CookResponse, "xpLeft">> & { course?: string };

/** 12/2 이 요리로 오늘 경험치를 다 받아 이번엔 0 */
const xpCapped = (r: R) => r.gainedXp <= 0 && r.xpLeft === 0;

/** 결과 카드 글 */
export function resultCopy(r: R): ResultCopy {
  const meta: string[] = [];
  const o: CookOutcome = r.outcome;
  // 12/2 숙련도 없앰: 경험치만 한 줄 (하루 다 받았으면 「경험치 오늘 다 받음」)
  meta.push(xpCapped(r) ? "경험치 오늘 다 받음" : `경험치 +${r.gainedXp}`);
  if (r.isNew) meta.push(r.course ? "새 코스 완성!" : "새 레시피 발견!");
  if (r.lost) meta.push(`요리 칸이 모자라 ×${r.lost} 못 담음`);
  const kept = r.batch?.kept ? Object.entries(r.batch.kept) : r.kept ? [[r.kept, 1] as const] : [];
  if (kept.length) meta.push(`${kept.map(([id, n]) => `${speciesById(id)?.name ?? id} ×${n}`).join(" · ")} 남음`);

  if (r.batch && r.recipe) {
    const b = r.batch;
    const burnt = `x${r.recipe.slice(1)}`;
    const lines = [`성공 ${b.ok} · 대성공 ${b.great} · 실패 ${b.burnt}`];
    if (b.got > 0) lines.push(gotLine(r.recipe, b.got));
    if (b.gotBurnt > 0) lines.push(gotLine(burnt, b.gotBurnt));
    return {
      tone: b.great > 0 ? "great" : b.ok > 0 ? "ok" : "burnt",
      title: `${b.n}번 요리`,
      lines,
      chip: buffChip(b.got > 0 ? r.recipe : burnt),
      desc: descOf(b.got > 0 ? r.recipe : burnt),
      meta,
      food: b.got > 0 ? r.recipe : burnt,
      count: b.got > 0 ? b.got : b.gotBurnt,
    };
  }
  const title = o === "great" ? "대성공!" : o === "ok" ? "성공!" : o === "burnt" ? "실패…" : "레시피 없음";
  const food = o === "mystery" ? MYSTERY_FOOD : r.food;
  return { tone: o, title, lines: [gotLine(food, r.got)], chip: buffChip(food), desc: descOf(food), meta, food, count: o === "great" ? Math.max(r.got, 1) : r.got };
}

/** 먹기 알림 「고등어 숯불구이 먹음 · 김 모락 30분」 */
export function eatCopy(foodId: string, addedIds: readonly string[], ms: number): string {
  const names = (addedIds.length ? addedIds : buffsOfFood(foodId)).map(chipName).join(" · ");
  return `${foodName(foodId)} 먹음 · ${names} ${Math.round(ms / 60_000)}분`;
}

/** 팔기 알림 「×3 판매 · +36P」 (지갑이 차서 남긴 것이 있으면 「지갑이 가득 차 일부 남김」) */
export function sellCopy(count: number, earned: number, capped: boolean): string {
  if (count === 0) return "지갑이 가득 차서 팔 수 없어요";
  return `×${count} 판매 · +${earned}P${capped ? " · 지갑이 가득 차 일부 남김" : ""}`;
}
