import type { FurnitureDef } from "./catalog";

// 12/12 운영자 「부동산 가구 꾸미기에서 벽지랑 바닥을 진짜 아파트마냥 이것저것 많이」 → 「요즘 아파트 인테리어」 바닥 15 · 벽지 15.
//  - 가구점 [바닥]·[벽지] 탭에서 「새로 나온 바닥」·「새로 나온 벽지」 묶음으로 따로 보여 준다 (line "apt"). 고급(premium)은 작은 「고급」 표시
//  - 값은 표 그대로 (12/12 값 올리기 PRICE_UP_1212_IDS에 넣지 않는다). 일반 1,500~2,800P · 고급 3,400~4,000P
//  - 점수 = 값 ÷ 80 반올림 (+19~+50)
//  - 그림 game/housing/aptSkinArt.ts (벽지마다 걸레받이·천장 테 색, 무드 간접등 벽은 밤에 벽 위 홈을 따라 빛)

type Row = [id: string, name: string, desc: string, price: number, premium?: boolean];

export const APT_SKIN_SCORE_DIV = 80;
export const aptSkinScore = (price: number) => Math.round(price / APT_SKIN_SCORE_DIV);

const rows = (skin: "floor" | "wall", list: Row[]): FurnitureDef[] =>
  list.map(([id, name, desc, price, premium]) => ({
    id,
    name,
    desc,
    category: "skin",
    price,
    score: aptSkinScore(price),
    w: 1,
    h: 1,
    skin,
    line: "apt",
    ...(premium ? { premium: true as const } : {}),
  }));

export const APT_FLOOR_SKINS: readonly FurnitureDef[] = rows("floor", [
  ["floor_apt_herring_oak", "헤링본 오크 마루", "꿀빛 오크 널을 ㅅ자로 엇물려 깐 마루. 거실이 넓어 보여요.", 2_600],
  ["floor_apt_whitewash", "화이트워시 원목 마루", "하얗게 워싱한 원목 널. 북유럽 집처럼 환해요.", 1_800],
  ["floor_apt_walnut", "광폭 월넛 마루", "폭이 넓은 짙은 월넛 널. 묵직하고 차분한 거실.", 2_400],
  ["floor_apt_terrazzo", "테라조", "하얀 바탕에 색 돌 조각을 박아 간 바닥.", 2_200],
  ["floor_apt_concrete", "폴리싱 콘크리트", "매끈하게 갈아 낸 회색 콘크리트. 카페 같은 바닥.", 1_600],
  ["floor_apt_porcelain", "그레이 포세린 대형 타일", "큼직한 회색 포세린 타일. 줄눈이 가늘어 깔끔해요.", 2_000],
  ["floor_apt_calacatta", "칼라카타 대리석", "하얀 대리석에 회색·금빛 결이 굵게 흘러요. 호텔 로비 바닥.", 3_800, true],
  ["floor_apt_hex", "육각 타일", "작은 하얀 육각 타일을 촘촘히. 욕실·현관에 딱이에요.", 1_700],
  ["floor_apt_herring_marble", "헤링본 대리석", "하얀·연회색 대리석 조각을 헤링본으로. 가장 고급스러운 바닥.", 4_000, true],
  ["floor_apt_vinyl", "웜그레이 데코타일", "따뜻한 회색 데코타일. 요즘 신축 아파트 기본 바닥이에요.", 1_500],
  ["floor_apt_slate", "블랙 슬레이트", "결이 살아 있는 검은 돌판을 엇갈려 깔았어요.", 2_400],
  ["floor_apt_carpet", "라이트 그레이 카펫", "발이 폭 감기는 연회색 카펫. 침실에 깔기 좋아요.", 1_600],
  ["floor_apt_chevron", "화이트 오크 쉐브론", "비스듬히 자른 연한 오크 널이 V자로 맞물려요.", 2_800],
  ["floor_apt_checker", "체커보드 대리석", "검은·하얀 대리석을 바둑판으로. 클래식 호텔 바닥.", 3_400, true],
  ["floor_apt_cork", "코르크 타일", "폭신하고 따뜻한 코르크 타일. 아이 방에 좋아요.", 1_500],
]);

export const APT_WALL_SKINS: readonly FurnitureDef[] = rows("wall", [
  ["wall_apt_white", "퓨어 화이트 도장", "아무것도 안 넣은 깨끗한 흰 벽. 어떤 가구든 잘 어울려요.", 1_500],
  ["wall_apt_greige", "웜그레이 도장", "따뜻한 회색으로 칠한 벽. 은은하고 차분해요.", 1_500],
  ["wall_apt_sage", "세이지 그린 도장", "회색 섞인 풀빛 페인트. 식물이랑 잘 어울려요.", 1_700],
  ["wall_apt_terracotta", "테라코타 미장", "흙빛 석회를 흙손으로 펴 바른 벽. 얼룩까지 멋이에요.", 2_200],
  ["wall_apt_slat", "우드 슬랫 월", "가는 오크 각재를 촘촘히 세운 벽. 틈새로 그림자가 져요.", 2_600],
  ["wall_apt_tambour", "템바보드", "둥근 홈이 세로로 줄지어 난 하얀 판. 빛 따라 결이 살아나요.", 2_400],
  ["wall_apt_marble", "대리석 아트월", "TV 뒤에 세우는 하얀 대리석 판. 회색 결이 비스듬히 흘러요.", 3_800, true],
  ["wall_apt_concrete", "노출 콘크리트", "거푸집 자국과 동그란 구멍이 그대로 남은 회색 벽.", 2_000],
  ["wall_apt_subway", "서브웨이 타일", "반짝이는 하얀 직사각 타일을 엇갈려 붙였어요. 주방 벽 느낌.", 1_800],
  ["wall_apt_navy", "네이비 웨인스코팅", "짙은 남색 벽에 같은 색 몰딩 판을 아래에 둘렀어요.", 2_800],
  ["wall_apt_pinkbeige", "핑크 베이지 미장", "분홍빛 도는 베이지 석회 미장. 포근한 침실 벽.", 2_200],
  ["wall_apt_black", "블랙 아트월", "윤이 도는 검은 돌판 벽. 흰 결이 가늘게 지나가요.", 3_400, true],
  ["wall_apt_linen", "리넨 패브릭 벽", "베이지 리넨 천을 씌운 벽. 결이 촘촘하고 소리를 먹어요.", 2_000],
  ["wall_apt_greentile", "그린 타일 하프월", "아래 절반은 윤나는 초록 타일, 위는 흰 도장. 카페 벽 그대로.", 2_600],
  ["wall_apt_cove", "무드 간접등 벽", "천장 아래 홈에 숨긴 간접등이 벽을 타고 은은히 번져요. 밤에 더 예뻐요.", 4_000, true],
]);

export const APT_SKINS: readonly FurnitureDef[] = [...APT_FLOOR_SKINS, ...APT_WALL_SKINS];

/**
 * 12/12 가구점 목록 묶음: 새로 나온 것(line "apt")이 있으면 그 묶음 먼저, 나머지는 「기존」. 없으면 묶음 하나(제목 없음).
 * 같은 날 운영자 「바닥이랑 벽지 탭을 분리」: 탭이 [바닥]·[벽지]로 나뉘어 제목은 「새로 나온 바닥」/「기존 바닥」, 「새로 나온 벽지」/「기존 벽지」
 */
export type ShopGroup = { key: string; title: string; items: FurnitureDef[] };
export function shopGroups(items: readonly FurnitureDef[]): ShopGroup[] {
  const apt = items.filter((f) => f.line === "apt");
  if (!apt.length) return [{ key: "all", title: "", items: [...items] }];
  const noun = apt.every((f) => f.skin === "floor") ? "바닥" : apt.every((f) => f.skin === "wall") ? "벽지" : "바닥·벽지";
  return [
    { key: "apt", title: `새로 나온 ${noun}`, items: apt },
    { key: "old", title: `기존 ${noun}`, items: items.filter((f) => f.line !== "apt") },
  ];
}
