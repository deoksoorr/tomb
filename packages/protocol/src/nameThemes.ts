// 12/17 「반짝 공방」 이름표 테마 18종 (2차 시안 ~/Desktop/목요일작업/꾸밈샵전광판_1217/시안_이름표2차 — 01 18종 한 판, 04 움직임).
//  - 운영자 확정: 이름 글자(nameColor) 칸에 끼우는 아이템 (namePlate 칸이 아니다). 같은 칸이라 기존 이름 글자 효과와는 하나만 낀다
//  - 머리 위 이름이 판·장식 + 글자 그라데이션·외곽선·광택·빛 번짐·반짝이·입자로 바뀐다 (그림은 web game/sprites/nameThemeArt)
//  - 채팅·랭킹 등 HTML 이름은 같은 색의 작은 판 + 글자 효과로 줄여 보인다 (web components/ui/StyledName)
//  - 착용 목록(look)에 실려 다른 사람 화면에도 보인다 (이름 글자 칸과 같은 길)
//  - 반짝 공방 [이름표] 탭에서 영구로만 판다. 되팔기 불가. 값 = 테마별 (12/18: 고급 40,000~60,000 · 희귀 80,000~110,000 · 전설 150,000~200,000P, 화려할수록 비쌈)

export type NameThemeId =
  | "marble" | "brass" | "hanji" | "catear" | "lantern"
  | "cherry" | "saekdong" | "pearl" | "redcarpet" | "icepalace" | "ember" | "jewel"
  | "neonsign" | "aurora" | "crystal" | "galaxy" | "dragon" | "crown";

export type NameThemeRow = { id: string; theme: NameThemeId; name: string; desc: string; grade: "fine" | "rare" | "legend"; price: number };

/** 등급별 영구 값 범위 (운영자 12/18: 테마마다 값이 다르고 이 범위 안) */
export const NAME_THEME_GRADE_PRICE_RANGE = { fine: [40000, 60000], rare: [80000, 110000], legend: [150000, 200000] } as const;

/** 12/18 꾸미기 점수·랭킹용 등급별 값 (올리기 전 값 — items tierPrice로 실린다. 테마마다 값이 달라도 점수는 등급마다 같다) */
export const NAME_THEME_GRADE_SCORE_PRICE = { fine: 20000, rare: 35000, legend: 60000 } as const;

const row = (theme: NameThemeId, name: string, grade: NameThemeRow["grade"], price: number, desc: string): NameThemeRow => ({ id: `nt_${theme}`, theme, name, desc, grade, price });

/** 시안 01 순서 그대로 */
export const NAME_THEMES: readonly NameThemeRow[] = [
  row("marble", "대리석 명패", "fine", 52000, "월계수 장식을 단 하얀 대리석 명패. 금빛 광택이 지나가요."),
  row("brass", "회장실 명패", "fine", 48000, "짙은 나무 판에 금빛 글자. 회장님 책상 위 그 명패예요."),
  row("hanji", "한지 족자", "fine", 40000, "나무 축 사이 한지에 붉은 낙관을 찍었어요."),
  row("catear", "고양이 귀", "fine", 44000, "판 위로 고양이 귀가 쫑긋, 양옆엔 젤리 발바닥."),
  row("lantern", "유령 등불", "fine", 60000, "양옆 등불이 청록빛으로 일렁여요."),
  row("cherry", "벚꽃 가지", "rare", 85000, "벚꽃 가지 사이로 꽃잎이 흩날려요."),
  row("saekdong", "색동 매듭", "rare", 80000, "색동 줄무늬 판에 노리개를 달고 글자도 색동이에요."),
  row("pearl", "바다 진주", "rare", 92000, "조개와 진주로 꾸민 물빛 판. 방울이 보글보글 올라요."),
  row("redcarpet", "레드카펫", "rare", 88000, "금기둥 사이 레드카펫. 오늘의 주인공이에요."),
  row("icepalace", "얼음 궁전", "rare", 102000, "얼음 첨탑 사이로 눈이 내려요."),
  row("ember", "장작 불씨", "rare", 96000, "양옆 불꽃이 일렁이고 불씨가 튀어 올라요."),
  row("jewel", "보석함", "rare", 110000, "보석이 박힌 보랏빛 함. 반짝임이 끊이지 않아요."),
  row("neonsign", "네온 간판", "legend", 150000, "분홍·하늘 네온 간판. 가끔 깜빡이고 테를 따라 빛이 흘러요."),
  row("aurora", "오로라 장막", "legend", 165000, "판 안에 오로라가 너울지고 글자 색이 흘러가요."),
  row("crystal", "수정 결정", "legend", 170000, "수정 결정 사이로 빛이 번지고 반짝임이 쏟아져요."),
  row("galaxy", "은하수", "legend", 180000, "별이 깜빡이는 밤하늘 판. 별 두 개가 이름 둘레를 돌아요."),
  row("dragon", "청룡 문양", "legend", 185000, "청룡이 여의주를 지키고 물결이 일렁여요."),
  row("crown", "황금 왕관", "legend", 200000, "날개와 왕관을 단 금빛 판에 색종이가 흩날려요."),
];

const byId = new Map(NAME_THEMES.map((r) => [r.id, r]));
/** 아이템 id → 이름표 테마 (아니면 undefined) */
export function nameThemeOf(id: string | null | undefined): NameThemeRow | undefined {
  return id ? byId.get(id) : undefined;
}
