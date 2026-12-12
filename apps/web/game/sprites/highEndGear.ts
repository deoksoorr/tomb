import { itemById } from "@tomb/protocol";
import { CTX, wrap, type Color, type SsItem } from "./highEndKit";
import { CAMP_RAW, CAMP_TONES } from "./highEndCamp";
import { HE_ICON_DATA } from "./highEndIcons";
import { SEA_RAW, SEA_TONES } from "./highEndSea";
import { Grid } from "./pixel";

// 12/12 하이엔드 코디 70점 (바닷가 hs_* 35 · 캠핑장 hc_* 35 — protocol items.ts boutique) 시트 그림 등록 (seasonSetGear가 함께 부른다).
//  - 그림: highEndSea.ts · highEndCamp.ts (도구 highEndKit.ts — 붓·줄임·옷 v2 엔진·프리미엄 테두리 빛)
//  - 자리마다 adapt(칸 밖·가장자리면 한 단계씩 줄여 다시)로 감싸고, 머리·목·옷·등은 track(그 꾸미기가 칠한 칸 기억 — 프리미엄 테두리 빛이 찾는다)
//  - 옷(옷 칸)의 목 자리는 머리 아랫부분까지 덮으므로 목 꾸미기보다 먼저 그린다 → HE_BACK_IDS를 시트 id 맨 앞에 (seasonSetGear seasonGearOf)
//  - 아이콘(16×16)은 게임 그림에서 그 꾸미기만 떼어 낸 것 (highEndIcons.ts — 만든 스크립트 ~/Desktop/목요일작업/하이엔드코디_1212/게임구현/icons.mts)

const RAW: Readonly<Record<string, SsItem>> = { ...SEA_RAW, ...CAMP_RAW };
/** 시트에 그리는 하이엔드 코디 (자리마다 adapt·track으로 감쌌다) */
export const HE_ITEMS: Readonly<Record<string, SsItem>> = Object.fromEntries(Object.entries(RAW).map(([id, it]) => [id, wrap(id, it)]));
/** 옷 칸 하이엔드 코디 (목 자리를 목 꾸미기보다 먼저 그린다) */
export const HE_BACK_IDS: ReadonlySet<string> = new Set(Object.keys(RAW).filter((id) => itemById(id)?.slot === "back"));
/** 시트 id 순서: 옷 먼저 */
export const HE_SHEET_IDS: readonly string[] = [...Object.keys(RAW).filter((id) => HE_BACK_IDS.has(id)), ...Object.keys(RAW).filter((id) => !HE_BACK_IDS.has(id))];
/** 염색 묶음 (손 칸은 염색 없음): 천 4톤 [빛, 바탕, 그늘, 가장 짙은 선], 기준 = 바탕 — gearDye GEAR_DYE_REGIONS와 같아야 한다 (highEndGear.test) */
export const HE_DYE: Readonly<Record<string, { colors: readonly [Color, Color, Color, Color]; main: Color }>> = Object.fromEntries(
  Object.entries({ ...SEA_TONES, ...CAMP_TONES })
    .filter(([id]) => itemById(id)?.slot !== "hand")
    .map(([id, t]) => [id, { colors: [t.hi, t.c, t.lo, t.deep] as const, main: t.c }]),
);

// ── 프레임마다: 동작 묶음 + 처음 그 몸으로 그릴 때 줄임 단계 미리 정하기 (officeWearGear와 같다) ──
let warmDraw: ((body: string, id: string) => void) | null = null;
export function setHighEndWarm(fn: ((body: string, id: string) => void) | null): void {
  warmDraw = fn;
}
const warmed = new Set<string>();
let warming = false;
export function highEndBeginFrame(body: string, group: string, ids: readonly string[]): void {
  CTX.group = group;
  if (warming || !warmDraw) return;
  for (const id of ids) {
    if (!(id in RAW)) continue;
    const k = `${id}|${body}`;
    if (warmed.has(k)) continue;
    warmed.add(k);
    warming = true;
    try {
      warmDraw(body, id);
    } finally {
      warming = false;
      CTX.group = group;
    }
  }
}

// ── 상점·가방 아이콘 (16×16): 팔레트 + 칸마다 팔레트 번호 (0 = 빈칸) ──
function decodeIcon(d: { p: readonly number[]; a: readonly number[]; s: string }): Grid {
  const g = new Grid(16, 16);
  for (let i = 0; i < 256; i++) {
    const k = d.s.charCodeAt(i) - 48;
    if (k > 0) g.set(i % 16, (i / 16) | 0, d.p[k - 1], d.a[k - 1]);
  }
  return g;
}
export const HE_ICONS: Readonly<Record<string, () => Grid>> = Object.fromEntries(Object.keys(HE_ICON_DATA).map((id) => [id, () => decodeIcon(HE_ICON_DATA[id])]));
