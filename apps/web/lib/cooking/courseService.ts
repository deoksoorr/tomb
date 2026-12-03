import { HttpError } from "../http";
import { kstDay } from "../store/accounts";
import { wornPerk } from "../titlesServer";
import { COOK_XP_DAILY_PER_RECIPE, COURSE_BURNT, FOOD_STACK_MAX, FOOD_TOTAL_MAX, type CookWhere } from "./catalog";
import { cookForced } from "./devForce";
import { courseChance, courseRoom, courseTake, courseXp, matchCourse } from "./rules";
import { cookState, cookStore, dice } from "./service";
import { assertAtCookSpot } from "./spot";
import type { CookStore } from "./store";
import type { CourseResponse } from "./types";

// 12/3 요리 2차 코스 요리 (서버): 요리 칸의 만든 요리 2~3개 → 한 상. 요리하는 곳에서만 (요리하기와 같은 위치 확인).
// 성공 70% (용궁 잔치는 50%) + 칭호 성공 확률 (대성공 없음), 실패하면 「탄 코스」. 들어간 요리는 성공·실패 모두 빠진다.
// 경험치 3 (용궁 잔치는 8, 같은 코스는 게임 하루 COOK_XP_DAILY_PER_RECIPE번까지 — 레시피와 같은 방식, 실패도 한 번).
// 코스 목록은 요리 창에 다 보이니 맞지 않는 조합은 아무것도 쓰지 않고 400 (정체불명 죽처럼 찔러 보기를 막을 까닭이 없다).

const FULL_MSG = `요리 칸이 가득 찼어요. (한 종류 ${FOOD_STACK_MAX}개, 모두 ${FOOD_TOTAL_MAX}개까지)`;

export async function makeCourse(acct: string, parts: readonly string[], where: CookWhere, now = Date.now(), store: CookStore = cookStore()): Promise<CourseResponse> {
  const course = matchCourse(parts);
  if (!course) throw new HttpError(400, "NO_COURSE", "그 요리들로 만드는 코스는 없어요. 코스 목록에서 골라 주세요.");
  await assertAtCookSpot(acct, where, now);
  const [snap, perk] = await Promise.all([store.snapshot(acct), wornPerk(acct, now).then((p) => p.cook)]);
  // 굴리기 전에 자리부터 (결과에 따라 거절하면 실패를 피해 다시 굴릴 수 있으니까)
  if (!courseRoom(snap.food, course, COURSE_BURNT, FOOD_STACK_MAX, FOOD_TOTAL_MAX)) throw new HttpError(409, "FOOD_FULL", FULL_MSG);
  const chance = courseChance(perk, course);
  // 개발 전용 결과 정하기 (운영에서는 늘 null — 대성공도 코스에서는 성공)
  const forced = cookForced(acct);
  const success = forced ? forced !== "burnt" : dice.roll() < chance;
  const day = kstDay(now);
  const r = await store.course(acct, {
    day,
    course: course.id,
    take: courseTake(course),
    food: course.id,
    burnt: COURSE_BURNT,
    success,
    xp: courseXp(course),
    xpKey: course.id,
    xpCap: COOK_XP_DAILY_PER_RECIPE,
    perKind: FOOD_STACK_MAX,
    total: FOOD_TOTAL_MAX,
  });
  if (r.status === "full") throw new HttpError(409, "FOOD_FULL", FULL_MSG);
  if (r.status === "bag") throw new HttpError(409, "NOT_ENOUGH_FOOD", "요리 칸에 들어갈 요리가 모자라요.");
  return {
    outcome: success ? "ok" : "burnt",
    recipe: null,
    course: course.id,
    food: success ? course.id : COURSE_BURNT,
    got: 1,
    isNew: r.isNew,
    xp: r.xp,
    gainedXp: r.gained,
    xpLeft: Math.max(0, COOK_XP_DAILY_PER_RECIPE - r.today),
    chance,
    state: await cookState(acct, now, store),
  };
}
