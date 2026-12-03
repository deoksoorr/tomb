import { z } from "zod";
import { COOK_WHERES, FOOD_IDS, RECIPES, type CookWhere } from "./catalog";
import { isSpeciesId } from "../forage/catalog";
import { COOK_BATCH_MAX } from "./rules";
import { COURSE_PARTS_MAX, COURSE_PARTS_MIN } from "./courseData";
import { ORDER_COUNT } from "./orders";

// 요리 API 입력 검증 (zod)

const speciesId = z.string().max(40).refine(isSpeciesId, "모르는 재료예요.");
const foodId = z.enum(FOOD_IDS as [string, ...string[]], "모르는 요리예요.");

/** 요리하기: 재료(종 id) 2~3개 + 요리하는 곳, 재료가 같은 레시피가 둘일 때 고른 레시피 */
export const CookSchema = z.object({
  items: z.array(speciesId).min(2, "재료를 2개 이상 넣어 주세요.").max(3, "재료는 3개까지 넣을 수 있어요."),
  where: z.enum(COOK_WHERES as [CookWhere, ...CookWhere[]], "여기서는 요리할 수 없어요."),
  recipe: z.enum(RECIPES.map((r) => r.id) as [string, ...string[]], "모르는 레시피예요.").optional(),
  /** 12/1 같은 요리 여러 번 (1~COOK_BATCH_MAX, 요리 칸 자리에 맞춰 서버가 줄인다) */
  n: z.number().int().min(1).max(COOK_BATCH_MAX, `한 번에 ${COOK_BATCH_MAX}번까지 만들 수 있어요.`).optional(),
});
export const EatSchema = z.object({ food: foodId });
export const FoodSellSchema = z.object({
  items: z.partialRecord(foodId, z.number().int().min(1).max(999)).refine((o) => Object.keys(o).length > 0 && Object.keys(o).length <= 120, "팔 것을 골라 주세요."),
});

/** 12/3 코스 요리: 요리 칸의 요리 2~3개 + 요리하는 곳 */
export const CourseSchema = z.object({
  parts: z.array(foodId).min(COURSE_PARTS_MIN, `요리를 ${COURSE_PARTS_MIN}개 이상 골라 주세요.`).max(COURSE_PARTS_MAX, `요리는 ${COURSE_PARTS_MAX}개까지 넣을 수 있어요.`),
  where: z.enum(COOK_WHERES as [CookWhere, ...CookWhere[]], "여기서는 요리할 수 없어요."),
});
/** 12/3 오늘의 주문 내기: 주문 번호 */
export const OrderSchema = z.object({ idx: z.number().int().min(0).max(ORDER_COUNT - 1, "그런 주문은 없어요.") });
