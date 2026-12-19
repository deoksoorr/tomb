// 12/17 「반짝 공방」 말풍선 테마 (꾸미기 칸 bubble — 칸 하나에 하나). 기획 ~/Desktop/목요일작업/꾸밈샵전광판_1217 기획서 1장 · 시안 01.
//  - 채팅 말풍선의 바탕·테·꼬리·작은 장식이 바뀐다 (글자 크기·뜨는 시간·겹침 풀기는 그대로). 그림은 web game/sprites/bubbleThemeArt
//  - 착용 목록(look)에 실려 다른 사람 화면에도 같은 테마로 보인다 (이름 꾸미기와 같은 길 — 입장 증서 → 실시간 서버 → 다른 사람)
//  - 마을 모닥불 광장 「반짝 공방」 반짝 씨에게서 산다 (web lib/sparkShop). 12/17 운영자 결정: 10일 기간제 (다시 사면 10일 연장 — 12/18 7일 → 10일) · 상시 판매 · 되팔기 불가.
//    price = 10일 값 그대로 (배율 없음)
//  - 머리 위 말풍선에만 보인다 (채팅창 목록에는 안 보인다)
//  - 관리자 선물로는 모든 아이템과 같이 줄 수 있다

/** 말풍선 테마 그림 id (web 그림 표와 같다) */
export type BubbleThemeId =
  | "cloud" | "letter" | "sticky" | "messenger" | "wood" | "scroll" | "ice" | "heart" | "candy"
  | "sakura" | "maple" | "wave" | "ghost" | "starry" | "neon" | "rainbow" | "gold" | "retro";

export type BubbleThemeRow = {
  /** 아이템 id (bt_ + 그림 id) */
  id: string;
  theme: BubbleThemeId;
  name: string;
  desc: string;
  grade: "common" | "fine" | "rare" | "legend";
  /** 10일 값 (P) */
  price: number;
};

/** 한 번 사면 늘어나는 기간 (12/18 운영자 결정 — 10일 기간제) */
export const BUBBLE_THEME_TERM_MS = 10 * 24 * 60 * 60_000; // 12/18 운영자 7일 → 10일

/** 등급별 10일 값 (운영자 12/17 확정: 일반 8,000 · 고급 12,000 · 희귀 18,000 · 전설 30,000P) */
export const BUBBLE_GRADE_PRICE = { common: 8000, fine: 12000, rare: 18000, legend: 30000 } as const;

const row = (theme: BubbleThemeId, name: string, grade: BubbleThemeRow["grade"], desc: string): BubbleThemeRow => ({ id: `bt_${theme}`, theme, name, desc, grade, price: BUBBLE_GRADE_PRICE[grade] });

/** 시안 01 순서 그대로 18종 */
export const BUBBLE_THEMES: readonly BubbleThemeRow[] = [
  row("cloud", "뭉게구름 말풍선", "common", "흰 구름 윗선에 동글동글 꼬리가 달린 말풍선이에요."),
  row("letter", "편지지 말풍선", "common", "줄 친 크림 편지지에 우표를 붙인 말풍선이에요."),
  row("sticky", "포스트잇 말풍선", "common", "모니터에 붙여 둔 노란 메모지 말풍선이에요."),
  row("messenger", "사내 메신저 말풍선", "common", "파란 제목 줄이 달린 사내 메신저 창이에요."),
  row("wood", "나무 팻말 말풍선", "fine", "못 박은 나무 판을 막대에 꽂아 들었어요."),
  row("scroll", "두루마리 말풍선", "fine", "한지 양끝에 나무 축을 단 두루마리예요."),
  row("ice", "얼음 결정 말풍선", "fine", "하늘빛 테 아래로 고드름이 맺혀요."),
  row("heart", "두근 하트 말풍선", "fine", "분홍 테에 하트 꼬리. 귀퉁이 하트가 콩닥거려요."),
  row("candy", "사탕 줄무늬 말풍선", "fine", "빨강·하양 줄무늬 사탕 테예요."),
  row("sakura", "벚꽃잎 말풍선", "rare", "꽃잎이 말풍선 옆으로 팔랑 떨어져요."),
  row("maple", "단풍잎 말풍선", "rare", "귀퉁이에 단풍 두 잎이 내려앉았어요."),
  row("wave", "달물결 말풍선", "rare", "깊은 물빛 바탕 아래로 윤슬이 흘러가요."),
  row("ghost", "유령 꼬리 말풍선", "rare", "아랫단이 유령 옷자락처럼 하늘거려요."),
  row("starry", "별밤 말풍선", "rare", "남색 밤하늘에 별이 반짝여요."),
  row("neon", "네온사인 말풍선", "legend", "분홍 네온이 빛나요. 가끔 깜빡여요."),
  row("rainbow", "무지개 테 말풍선", "legend", "테를 따라 무지개 색이 흘러가요."),
  row("gold", "황금 액자 말풍선", "legend", "금테 귀퉁이에 보석을 박고 빛줄기가 지나가요."),
  row("retro", "8비트 대화창 말풍선", "legend", "옛 게임 대화창이에요. ▼가 깜빡여요."),
];

const themeById = new Map(BUBBLE_THEMES.map((r) => [r.id, r]));
/** 아이템 id → 말풍선 테마 (아니면 undefined) */
export function bubbleThemeOf(id: string | null | undefined): BubbleThemeRow | undefined {
  return id ? themeById.get(id) : undefined;
}
/** 착용 목록의 말풍선 테마 아이템 id (없으면 null) */
export function bubbleThemeOfLook(look: readonly string[] | null | undefined): string | null {
  for (const id of look ?? []) if (themeById.has(id)) return id;
  return null;
}
