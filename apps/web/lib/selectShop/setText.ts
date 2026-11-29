import { seasonSetDef } from "@tomb/protocol";
import { batchim } from "../seasonShop/rules";
import { perkShort, titleDef, TITLE_GRADE_NAMES, VIP_NAMEPLATE_TITLE } from "../titles";

// 11/29 셀렉트숍 창의 한 벌 덤 안내: 칭호 능력까지 보이게 (운영자 위임 — 코디네이터 추천안).
//  「한 벌을 다 입으면 칭호 「런웨이 모델」(신화 · 이동 +6% · 상점 12% 할인)와 꾸미기 점수 +200점을 받고, …」
//  등급·능력 문구는 lib/titles(perkShort · TITLE_GRADE_NAMES)에서 그대로 가져온다 — 칭호 능력을 바꾸면 창 문구도 같이 바뀐다 (2차 세트도 같은 코드)

/** 칭호 이름 + (등급 · 능력) — 칭호가 없으면 null */
export function selectSetTitleText(set: string): { name: string; text: string } | null {
  return selectTitleText(seasonSetDef(set)?.title);
}

/** 칭호 id로 같은 글 (11/29 「네 벌 모두」 입어 보기의 「셀렉트숍 VIP」도) */
export function selectTitleText(id: string | null | undefined): { name: string; text: string } | null {
  const t = titleDef(id);
  if (!t) return null;
  const perk = perkShort(t);
  const grade = TITLE_GRADE_NAMES[t.grade];
  return { name: t.name, text: `칭호 「${t.name}」(${[grade, perk].filter(Boolean).join(" · ")})` };
}

/** 한 벌 덤 안내 (정의가 없으면 빈 문자열) */
export function selectSetText(set: string): string {
  const s = seasonSetDef(set);
  if (!s) return "";
  const t = selectSetTitleText(set);
  const head = t ? `${t.text}${batchim(t.name) ? "과" : "와"} 꾸미기 점수 +${s.look}점` : `꾸미기 점수 +${s.look}점`;
  const fx = s.fx.replace(/^다 입으면\s*/, "");
  return fx !== s.fx ? `한 벌을 다 입으면 ${head}을 받고, ${fx}` : `한 벌을 다 입으면 ${head}을 받아요. ${s.fx}`.trim();
}

/** 11/29 「네 벌 모두」 안내: 네 벌 칭호를 모두 얻으면 받는 칭호 (능력은 lib/titles 그대로) + 금 이름표 */
export function selectVipText(): string {
  const t = selectTitleText(VIP_NAMEPLATE_TITLE);
  return t ? `네 벌 칭호를 모두 얻으면 ${t.text}${batchim(t.name) ? "을" : "를"} 받고, 이름표가 금빛으로 바뀌어요.` : "";
}
