import { COURSE_BURNT, COURSES, FOOD_STACK_MAX, FOOD_TOTAL_MAX, foodName, type Course } from "@/lib/cooking/catalog";
import { buffDurationMs, courseOwned, courseRoom } from "@/lib/cooking/rules";
import { minutesText } from "@/lib/cooking/view";

// 12/3 요리 창 [코스] 칸 계산 (순수 — 시험한다): 코스 목록 차례, 들어갈 요리 가진 수, 자리 안내.

/** 코스에 들어갈 요리 한 칸: have = 요리 칸에 가진 수 (하나씩 들어간다) */
export type CoursePart = { id: string; name: string; have: number; missing: boolean };
export type CourseRow = { course: Course; parts: CoursePart[]; ready: boolean };

/** 코스 줄: 지금 만들 수 있는 것 먼저, 같은 무리 안에서는 목록 차례 */
export function courseRows(food: Readonly<Record<string, number>> | null | undefined, list: readonly Course[] = COURSES): CourseRow[] {
  const f = food ?? {};
  return list
    .map((course) => ({
      course,
      parts: course.parts.map((id) => ({ id, name: foodName(id), have: f[id] ?? 0, missing: (f[id] ?? 0) < 1 })),
      ready: courseOwned(f, course),
    }))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => Number(b.r.ready) - Number(a.r.ready) || a.i - b.i)
    .map((x) => x.r);
}

/** 요리 칸 자리가 없으면 안내 (코스·탄 코스 칸, 전체) */
export function courseRoomMsg(food: Readonly<Record<string, number>>, c: Course): string | null {
  if (courseRoom(food, c, COURSE_BURNT, FOOD_STACK_MAX, FOOD_TOTAL_MAX)) return null;
  if ((food[c.id] ?? 0) >= FOOD_STACK_MAX) return `「${c.name}」 칸이 가득 찼어요. (한 종류 ${FOOD_STACK_MAX}개까지)`;
  if ((food[COURSE_BURNT] ?? 0) >= FOOD_STACK_MAX) return `「탄 코스」 칸이 가득 찼어요. 먹거나 팔고 와요.`;
  return `요리 칸이 가득 찼어요. (모두 ${FOOD_TOTAL_MAX}개까지) 먹거나 팔고 와요.`;
}

/** 모자란 요리 글 (「쑥떡 · 파래전이 없어요」) */
export const missingText = (parts: readonly CoursePart[]): string => parts.filter((p) => p.missing).map((p) => p.name).join(" · ");

/** 코스 버프 지속 시간 글 (칭호 버프 시간 포함) */
export const courseMinutesText = (c: Course, buffTime = 0): string => minutesText(buffDurationMs(c.id, { buffTime }));
