import { fitFirst } from "../../text/fitLabel";

// 12/10 마리나 칸 이름표 글씨 (순수 계산 — SeaMarina가 그린다, marinaTag.test).
// 운영자 「부둣가 빈 자리가 몇 번 자리인지, 있는 배도 몇 번 칸 ○○의 ○○○ 이런 식으로 부동산처럼」 — 집 문패 「9번지 · 달빛 서재 (내 집)」와 같은 말투.

/** 칸 하나 (배가 없으면 owner·ship 없이) */
export type MarinaTagInfo = {
  n: number;
  /** 주인 닉네임 · 배 이름 (이름을 안 지었으면 디자인·단계 기본 이름) */
  owner?: string;
  ship?: string;
  /** 내 요트 · 나가 있음 (출항 ~ 귀항) */
  mine?: boolean;
  away?: boolean;
  /** 12/13 칸 번호 없이 (운영자 어업지도단속선 — 주인 이름 없이 「어업지도단속선」만) */
  noNum?: boolean;
  /** 12/16 칸 이름 (쪽배 칸 「쪽배 1」 — 없으면 「N번 칸」) · 내 배 표시 (쪽배 「(내 쪽배)」) */
  label?: string;
  mineText?: string;
  /** 12/16 칸 이름만 (해변 쪽배 계류장 — 배 사이가 좁아 「쪽배 5」만) */
  compact?: boolean;
};

/**
 * 「N번 칸 분양 중」 · 「N번 칸 · 주인의 배 이름 (내 요트) (항해 중)」.
 * 한 줄이 max(화면 px)를 넘으면 배 이름부터, 그래도 넘으면 주인 이름까지 「…」로 줄인다 (칸 번호·(내 요트)·(항해 중)은 그대로 — 집 문패 fitFirst와 같은 규칙).
 * 빈 칸은 좁으면 「N번 분양 중」까지만 줄인다 — 칸 번호는 어떤 폭에서도 빠지지 않는다.
 * 12/12 빈 칸도 늘 measure로 잰다: measure(GlyphAtlas)가 글자를 아틀라스에 올리는데, 예전엔 빈 칸 글씨를 재지 않아
 * 배가 0척인 채널에서 「칸」·숫자·「번」이 등록되지 않은 채 그려져 「분양 중」만 보였다 (운영자 12/12)
 */
export function marinaTagText(t: MarinaTagInfo, max: number, measure: (s: string) => number): string {
  const head = t.label ?? `${t.n}번 칸`;
  if (t.compact) {
    measure(head);
    return head;
  }
  if (t.owner === undefined) {
    const full = `${head} 분양 중`;
    const short = t.label ? full : `${t.n}번 분양 중`;
    if (measure(full) <= max) return full;
    measure(short);
    return short;
  }
  const ship = t.ship || (t.mineText === "(내 쪽배)" ? "쪽배" : "요트");
  const tail = `${t.mine ? ` ${t.mineText ?? "(내 요트)"}` : ""}${t.away ? " (항해 중)" : ""}`;
  if (t.noNum) return fitFirst([{ head: "", body: ship, tail, minBody: 2 }], max, measure);
  return fitFirst(
    [
      { head: `${head} · ${t.owner}의 `, body: ship, tail, minBody: 2 },
      { head: `${head} · `, body: `${t.owner}의 ${ship}`, tail },
    ],
    max,
    measure,
  );
}

// 12/17 운영자 신고: 해변 계류장 쪽배 4칸(15~18)은 칸 간격 42px·배 사이 4px라 이름표가 한 줄로 이어져 겹쳤다
// (「쪽배 5 분양 중쪽배 6 분양 중…」) → 이름표를 두 줄로 엇갈린다 (첫째·셋째 칸은 배 바로 아래 윗줄, 둘째·넷째 칸은 그 아래 줄).
// 같은 줄 이웃은 두 칸 건너(84px)라 이름표 폭은 칸 폭이 아니라 그 넓은 폭 — 그래도 넘치면 marinaTagText(fitFirst)가 줄인다.
/** 같은 줄 이름표 사이 여백 (월드 px) · 두 줄 사이 여백 */
export const BEACH_TAG_GAP = 6;
export const BEACH_TAG_ROW_GAP = 2;
/** 해변 계류장 이름표 한 개가 쓸 수 있는 폭 (월드 px — 같은 줄 이웃까지 두 칸 간격 − 여백) */
export const beachTagRoom = (pitch: number): number => 2 * pitch - BEACH_TAG_GAP;
/**
 * 해변 계류장 i번째(0~) 칸 이름표 자리 — 가운데 x · 잉크 위 끝 y.
 * mid: 칸 가운데 x · top: 윗줄 잉크 위 끝 · inkH: 글씨 잉크 높이(월드 px)
 */
export function beachTagPos(i: number, mid: number, top: number, inkH: number): { x: number; y: number } {
  return { x: mid, y: i % 2 === 0 ? top : top + inkH + BEACH_TAG_ROW_GAP };
}
