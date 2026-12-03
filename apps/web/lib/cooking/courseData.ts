// 12/3 요리 2차 코스 요리 10개 (기획안 「12/1 운영자 수정」 — 만든 요리 2~3개를 합쳐 한 상).
// 들어가는 요리는 이름으로 적고 카탈로그(catalog COURSES)가 레시피 id로 바꾼다 — 이름이 틀리면 불러올 때 바로 깨진다 (courseData.test).
// 이 파일은 카탈로그를 가져오지 않는다 (catalog가 이 파일을 가져가니 순환을 피한다).

/** 코스 성공 확률 기본값 (칭호 성공 확률은 더한다, 대성공 없음). 코스마다 chance로 따로 정할 수 있다 */
export const COURSE_CHANCE = 0.7;
/** 버프 시간 = 들어간 요리 중 가장 긴 등급 시간 × 1.5 */
export const COURSE_TIME_MUL = 1.5;
/** 판매가 = 들어간 요리 판매가(칭호·버프 전) 합 × 1.1 */
export const COURSE_MARKUP = 1.1;
/** 실패하면 나오는 「탄 코스」 (코스마다 따로 두지 않고 하나 — 1P, 먹으면 얼굴 그을음) */
export const COURSE_BURNT = "x_course";
export const COURSE_BURNT_NAME = "탄 코스";
/** 코스 하나에 넣는 요리 수 */
export const COURSE_PARTS_MIN = 2;
export const COURSE_PARTS_MAX = 3;

/** chance·xp를 적지 않으면 COURSE_CHANCE · COOK_XP_COURSE (catalog) */
export type CourseRow = { id: string; name: string; parts: readonly string[]; legend?: true; chance?: number; xp?: number };

export const COURSE_ROWS: readonly CourseRow[] = [
  { id: "c_country", name: "시골 밥상", parts: ["쑥떡", "냉이 파래국", "고등어 숯불구이"] },
  { id: "c_office", name: "회사원 야식 세트", parts: ["머그컵 라면", "칼퇴 송사리 조림", "야근 메기찜"] },
  { id: "c_seafood", name: "바닷가 해물 한상", parts: ["톳 바지락밥", "파래전", "맛조개 구이"] },
  { id: "c_campfire", name: "캠핑 숯불 세트", parts: ["표고 숯불구이", "차돌 숯불구이", "매미 소리 빙수"] },
  { id: "c_hunter", name: "사냥꾼 도시락", parts: ["몽돌 빵", "더덕 꿀구이", "칡즙"] },
  { id: "c_angler", name: "낚시꾼 도시락", parts: ["함초 주먹밥", "전갱이 소금구이", "광어 회덮밥"] },
  { id: "c_sparkle", name: "반짝이 디저트", parts: ["조약돌 사탕", "유리구슬 젤리", "자수정 젤리"] },
  { id: "c_blossom", name: "꽃놀이 다과", parts: ["민들레 꿀차", "오미자 화채", "호랑나비 화전"] },
  { id: "c_winter", name: "겨울 별미", parts: ["빙어 튀김", "수정 얼음과자", "꺽지 매운탕"] },
  // 전설 코스: 성공 50%·경험치 8 (12/3 운영자 결정), 전설 요리가 들어가 버프 시간이 90분
  { id: "c_dragon", name: "용궁 잔치", parts: ["용궁 미역 잔치국수", "인어의 눈물 젤리", "해삼 냉채"], legend: true, chance: 0.5, xp: 8 },
];

/** 코스 한 상: parts = 들어가는 요리(레시피 id, 차례 = 버프 합치는 차례) */
export type Course = { id: string; name: string; parts: readonly string[]; legend?: true; chance?: number; xp?: number };

/** 이름 → 레시피 id로 바꾼 코스 목록 (모르는 이름이 있으면 던진다) */
export function buildCourses(recipes: readonly { id: string; name: string }[]): Course[] {
  const byName = new Map(recipes.map((r) => [r.name, r.id]));
  return COURSE_ROWS.map((c) => ({
    id: c.id,
    name: c.name,
    parts: c.parts.map((n) => {
      const id = byName.get(n);
      if (!id) throw new Error(`[cook] 코스 「${c.name}」의 요리 「${n}」를 레시피에서 못 찾았어요.`);
      return id;
    }),
    ...(c.legend ? { legend: true as const } : {}),
    ...(c.chance !== undefined ? { chance: c.chance } : {}),
    ...(c.xp !== undefined ? { xp: c.xp } : {}),
  }));
}
