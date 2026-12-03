import { nanoid } from "nanoid";
import { afterAll, expect, it } from "vitest";
import type { ForageStore } from "../forage/store";
import type { CookOp, CookStore, CourseOp } from "./store";

// 요리 저장소 계약: MemoryCookStore·RedisCookStore가 똑같이 지켜야 하는 동작 (store.test.ts가 두 구현에 돌린다).
// 재료는 같은 연결의 채집 저장소(가방)에 넣어 두고 요리하기가 함께 뺀다.

export const DAY = "20261201";

/** 한 번 만들기 (out = 나온 칸, gain = 나온 수, success = 성공) → 저장소 연산 */
type One = Partial<Omit<CookOp, "addFood" | "addBurnt" | "crafts" | "oks" | "room" | "xpKey">> & { out?: string; gain?: number; success?: boolean };
const op = (x: One = {}): CookOp => {
  const { out = "r_chubfry", gain = 1, success = true, ...rest } = x;
  const base = { day: DAY, recipe: "r_chubfry", take: { f_chub: 1, o_seasalt: 1 }, food: "r_chubfry", burnt: "x_chubfry", xp: 1, xpCap: 5, tries: 1, perKind: 20, total: 100, ...rest };
  const toFood = out === base.food && base.food !== base.burnt;
  return { ...base, xpKey: base.recipe || "mystery", addFood: toFood ? gain : 0, addBurnt: toFood ? 0 : gain, crafts: base.recipe ? 1 : 0, oks: success ? 1 : 0, room: { food: 1, burnt: 1, total: 1 } };
};

/** 12/3 코스 한 번 (r_a·r_b·r_c 하나씩 → c_t, 실패면 x_course) */
const course = (x: Partial<CourseOp> = {}): CourseOp => ({
  day: DAY,
  course: "c_t",
  take: { r_a: 1, r_b: 1, r_c: 1 },
  food: "c_t",
  burnt: "x_course",
  success: true,
  xp: 3,
  xpKey: "c_t",
  xpCap: 5,
  perKind: 20,
  total: 100,
  ...x,
});

export function cookContract(make: () => { cook: CookStore; forage: ForageStore }, cleanup?: (ids: string[]) => Promise<void>) {
  const { cook, forage } = make();
  const used: string[] = [];
  const acct = () => {
    const id = `t-cook-${nanoid(8)}`;
    used.push(id);
    return id;
  };
  afterAll(async () => cleanup?.(used));
  const fill = async (a: string, items: Record<string, number>) => {
    const list = Object.entries(items).flatMap(([id, n]) => Array.from({ length: n }, () => ({ id, size: 0 })));
    await forage.grant(a, DAY, "gather", list, 99);
  };

  it("빈 계정은 빈 요리 칸·0 경험치·버프 없음", async () => {
    const a = acct();
    expect(await cook.snapshot(a)).toEqual({ food: {}, stat: { xp: 0, crafts: {}, made: {}, first: {}, burntEaten: 0 }, buffs: null, today: {}, orders: [] });
    expect((await cook.snapshot(a, DAY)).today).toEqual({});
    expect(await cook.buffs(a)).toBeNull();
  });

  it("요리하기: 가방에서 재료를 빼고 요리 칸에 넣고, 만든 수·경험치·처음 성공한 날을 남긴다", async () => {
    const a = acct();
    await fill(a, { f_chub: 2, o_seasalt: 2 });
    expect(await cook.cook(a, op())).toEqual({ status: "ok", got: 1, gotBurnt: 0, isNew: true, xp: 1, gained: 1, today: 1 });
    expect(await cook.cook(a, op({ out: "r_chubfry", gain: 2, day: "20261202" }))).toEqual({ status: "ok", got: 2, gotBurnt: 0, isNew: false, xp: 2, gained: 1, today: 1 });
    const s = await cook.snapshot(a);
    expect(s.food).toEqual({ r_chubfry: 3 });
    expect(s.stat).toEqual({ xp: 2, crafts: { r_chubfry: 2 }, made: { r_chubfry: 2 }, first: { r_chubfry: DAY }, burntEaten: 0 });
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({});
    expect(await cook.stat(a)).toEqual(s.stat);
  });

  it("실패(탄 요리): 재료는 빠지고 탄 요리가 들어가며, 만든 수·경험치는 오르지만 도감(처음 성공)은 그대로", async () => {
    const a = acct();
    await fill(a, { f_chub: 1, o_seasalt: 1 });
    expect(await cook.cook(a, op({ out: "x_chubfry", success: false }))).toEqual({ status: "ok", got: 0, gotBurnt: 1, isNew: false, xp: 1, gained: 1, today: 1 });
    const s = await cook.snapshot(a);
    expect(s.food).toEqual({ x_chubfry: 1 });
    expect(s.stat).toMatchObject({ crafts: { r_chubfry: 1 }, made: {}, first: {} });
  });

  it("12/1 레시피 없음(정체불명 죽): 재료를 빼고 경험치만 — 만든 수·도감은 그대로", async () => {
    const a = acct();
    await fill(a, { f_chub: 1, h_mugwort: 1 });
    const m = op({ recipe: "", take: { f_chub: 1, h_mugwort: 1 }, food: "x_mystery", burnt: "x_mystery", out: "x_mystery", success: false });
    expect(await cook.cook(a, m)).toEqual({ status: "ok", got: 0, gotBurnt: 1, isNew: false, xp: 1, gained: 1, today: 1 });
    expect((await cook.snapshot(a, DAY)).today).toEqual({ mystery: 1 });
    expect(await cook.snapshot(a)).toMatchObject({ food: { x_mystery: 1 }, stat: { xp: 1, crafts: {}, made: {}, first: {} } });
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({});
  });

  it("재료가 하나라도 모자라면 bag — 가방·요리 칸·기록 모두 그대로", async () => {
    const a = acct();
    await fill(a, { f_chub: 1 });
    expect(await cook.cook(a, op())).toEqual({ status: "bag" });
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({ f_chub: 1 });
    expect(await cook.snapshot(a)).toMatchObject({ food: {}, stat: { xp: 0, crafts: {} } });
  });

  it("11/22 대물·월척 칸 재료도 쓴다 (보통 칸부터)", async () => {
    const a = acct();
    await forage.grant(a, DAY, "fish", [{ id: "f_chub", size: 150, grade: 1 }, { id: "f_chub", size: 60 }], 99);
    await fill(a, { o_seasalt: 2 });
    expect((await cook.cook(a, op())).status).toBe("ok");
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({ "f_chub~1": 1, o_seasalt: 1 });
    expect((await cook.cook(a, op())).status).toBe("ok");
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({});
  });

  it("요리 칸: 종류당 perKind — 요리나 탄 요리 어느 쪽이 차도 full (결과와 상관없이 거절), 대성공은 남은 자리만큼", async () => {
    const a = acct();
    await fill(a, { f_chub: 6, o_seasalt: 6 });
    const small = { perKind: 2, total: 100 };
    expect(await cook.cook(a, op({ ...small, gain: 1 }))).toMatchObject({ status: "ok", got: 1 });
    // 대성공(2)이어도 1자리만 남아 1개
    expect(await cook.cook(a, op({ ...small, gain: 2 }))).toMatchObject({ status: "ok", got: 1 });
    // 요리가 찼으면 탄 요리로 나올 판도 거절 (실패만 골라 피하지 못하게)
    expect(await cook.cook(a, op({ ...small, out: "x_chubfry", success: false }))).toEqual({ status: "full" });
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({ f_chub: 4, o_seasalt: 4 });
  });

  it("요리 칸 전체 total에서도 full", async () => {
    const a = acct();
    await fill(a, { f_chub: 3, o_seasalt: 3 });
    expect((await cook.cook(a, op({ total: 2 }))).status).toBe("ok");
    expect(await cook.cook(a, op({ total: 2, gain: 2 }))).toMatchObject({ status: "ok", got: 1 });
    expect(await cook.cook(a, op({ total: 2 }))).toEqual({ status: "full" });
  });

  it("12/1 여러 번 만들기: 재료를 한 번에 빼고 굴림마다 센 결과를 더한다 (만든 수·성공 수·경험치), 최악을 담을 자리가 없으면 full", async () => {
    const a = acct();
    await fill(a, { f_chub: 15, o_seasalt: 5 });
    const batch: CookOp = { ...op({ take: { f_chub: 15, o_seasalt: 5 }, tries: 5 }), addFood: 4, addBurnt: 2, crafts: 5, oks: 3, room: { food: 10, burnt: 5, total: 10 } };
    expect(await cook.cook(a, batch)).toEqual({ status: "ok", got: 4, gotBurnt: 2, isNew: true, xp: 5, gained: 5, today: 5 });
    const s = await cook.snapshot(a);
    expect(s.food).toEqual({ r_chubfry: 4, x_chubfry: 2 });
    expect(s.stat).toMatchObject({ xp: 5, crafts: { r_chubfry: 5 }, made: { r_chubfry: 3 } });
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({});
    // 이제 요리 4개 — 모두 대성공 10개(2×5)는 perKind 12를 넘으니 거절 (재료도 그대로)
    await fill(a, { f_chub: 15, o_seasalt: 5 });
    expect(await cook.cook(a, { ...batch, perKind: 12 })).toEqual({ status: "full" });
    expect((await forage.snapshot(a, DAY, 1)).bag).toEqual({ f_chub: 15, o_seasalt: 5 });
    // 거절된 것은 오늘 횟수에 안 들어간다
    expect((await cook.snapshot(a, DAY)).today).toEqual({ r_chubfry: 5 });
  });

  it("12/2 하루 경험치 횟수: 같은 날 같은 xpKey는 xpCap번째까지만 xp씩 (여러 번은 남은 만큼), 날짜·열쇠가 다르면 따로", async () => {
    const a = acct();
    await fill(a, { f_chub: 20, o_seasalt: 20 });
    expect(await cook.cook(a, op({ xp: 2, tries: 4 }))).toMatchObject({ status: "ok", gained: 8, today: 4, xp: 8 });
    // 4번 뒤 ×3 → 1번만
    expect(await cook.cook(a, op({ xp: 2, tries: 3 }))).toMatchObject({ status: "ok", gained: 2, today: 7, xp: 10 });
    expect(await cook.cook(a, op({ xp: 2 }))).toMatchObject({ status: "ok", gained: 0, today: 8, xp: 10 });
    // 다른 레시피·다른 날은 따로
    expect(await cook.cook(a, op({ xp: 2, recipe: "r_other" }))).toMatchObject({ gained: 2, today: 1, xp: 12 });
    expect(await cook.cook(a, op({ xp: 2, day: "20261202" }))).toMatchObject({ gained: 2, today: 1, xp: 14 });
    expect((await cook.snapshot(a, DAY)).today).toEqual({ r_chubfry: 8, r_other: 1 });
    expect((await cook.snapshot(a, "20261202")).today).toEqual({ r_chubfry: 1 });
    expect(await cook.stat(a)).toMatchObject({ xp: 14, crafts: { r_chubfry: 4, r_other: 1 } });
  });

  it("12/2 동시에 여러 번 요리해도 하루 경험치는 xpCap번까지만", async () => {
    const a = acct();
    await fill(a, { f_chub: 12, o_seasalt: 12 });
    const rs = await Promise.all(Array.from({ length: 12 }, () => cook.cook(a, op())));
    expect(rs.reduce((n, r) => n + (r.status === "ok" ? r.gained : 0), 0)).toBe(5);
    expect(rs.map((r) => (r.status === "ok" ? r.today : 0)).sort((x, y) => x - y)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect((await cook.stat(a)).xp).toBe(5);
  });

  it("먹기: 비교 후 교체 — 버프가 그사이 바뀌었으면 changed, 요리가 없으면 none, 탄 요리는 먹은 수를 센다", async () => {
    const a = acct();
    await fill(a, { f_chub: 2, o_seasalt: 2 });
    await cook.cook(a, op());
    await cook.cook(a, op({ out: "x_chubfry", success: false }));
    const b1 = JSON.stringify([{ id: "fn.move", at: 1, until: 2 }]);
    expect(await cook.eat(a, "r_chubfry", "[]", b1, 60, false)).toBe("changed");
    expect(await cook.eat(a, "r_chubfry", null, b1, 60, false)).toBe("ok");
    expect(await cook.buffs(a)).toBe(b1);
    expect(await cook.eat(a, "r_chubfry", b1, "[]", 60, false)).toBe("none");
    expect(await cook.eat(a, "x_chubfry", null, "[]", 60, true)).toBe("changed");
    const b2 = JSON.stringify([{ id: "color.soot", at: 3, until: 4 }]);
    expect(await cook.eat(a, "x_chubfry", b1, b2, 60, true)).toBe("ok");
    const s = await cook.snapshot(a);
    expect(s).toMatchObject({ food: {}, buffs: b2, stat: { burntEaten: 1 } });
    // 버프를 지우기 (null)
    await fill(a, { f_chub: 1, o_seasalt: 1 });
    await cook.cook(a, op());
    expect(await cook.eat(a, "r_chubfry", b2, null, 60, false)).toBe("ok");
    expect(await cook.buffs(a)).toBeNull();
  });

  it("팔기용 꺼내기는 전부 있을 때만, 되돌리기는 종류당 perKind까지", async () => {
    const a = acct();
    await fill(a, { f_chub: 3, o_seasalt: 3 });
    await cook.cook(a, op({ gain: 2 }));
    await cook.cook(a, op({ out: "x_chubfry", success: false }));
    expect(await cook.takeFood(a, { r_chubfry: 3 })).toBe(false);
    expect(await cook.takeFood(a, { r_chubfry: 2, x_chubfry: 1 })).toBe(true);
    expect((await cook.snapshot(a)).food).toEqual({});
    await cook.restoreFood(a, { r_chubfry: 5 }, 3);
    expect((await cook.snapshot(a)).food).toEqual({ r_chubfry: 3 });
  });

  it("12/3 코스: 요리 칸에서 요리를 하나씩 빼고 코스를 넣고, 만든 수·경험치·처음 성공한 날을 코스 id로 남긴다", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 1, r_b: 2, r_c: 1 }, 20);
    expect(await cook.course(a, course())).toEqual({ status: "ok", got: 1, gotBurnt: 0, isNew: true, xp: 3, gained: 3, today: 1 });
    const s = await cook.snapshot(a, DAY);
    expect(s.food).toEqual({ r_b: 1, c_t: 1 });
    expect(s.stat).toEqual({ xp: 3, crafts: { c_t: 1 }, made: { c_t: 1 }, first: { c_t: DAY }, burntEaten: 0 });
    expect(s.today).toEqual({ c_t: 1 });
  });

  it("12/3 코스 실패: 요리는 빠지고 탄 코스 하나, 경험치는 오르지만 성공 수·도감은 그대로", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 1, r_b: 1, r_c: 1 }, 20);
    expect(await cook.course(a, course({ success: false }))).toEqual({ status: "ok", got: 0, gotBurnt: 1, isNew: false, xp: 3, gained: 3, today: 1 });
    expect(await cook.snapshot(a)).toMatchObject({ food: { x_course: 1 }, stat: { crafts: { c_t: 1 }, made: {}, first: {} } });
  });

  it("12/3 코스: 요리가 하나라도 모자라면 bag — 요리 칸·기록 그대로", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 1, r_b: 1 }, 20);
    expect(await cook.course(a, course())).toEqual({ status: "bag" });
    expect(await cook.snapshot(a, DAY)).toMatchObject({ food: { r_a: 1, r_b: 1 }, stat: { xp: 0, crafts: {} }, today: {} });
  });

  it("12/3 코스 자리: 코스·탄 코스 칸이 perKind면 full (결과와 상관없이), 전체는 들어간 요리를 빼고 하나 넣을 자리", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 2, r_b: 2, r_c: 2, x_course: 2 }, 20);
    expect(await cook.course(a, course({ perKind: 2 }))).toEqual({ status: "full" });
    expect(await cook.course(a, course({ success: true, perKind: 2, burnt: "x_other" }))).toMatchObject({ status: "ok", got: 1 });
    // 지금 r_a·r_b·r_c 하나씩 + x_course 2 + c_t 1 = 6 → 셋을 빼고 하나 넣으면 4
    expect(await cook.course(a, course({ total: 3 }))).toEqual({ status: "full" });
    expect(await cook.course(a, course({ total: 4 }))).toMatchObject({ status: "ok", got: 1 });
    expect((await cook.snapshot(a)).food).toEqual({ x_course: 2, c_t: 2 });
  });

  it("12/3 코스 하루 경험치: 같은 날 같은 코스는 xpCap번째까지만", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 3, r_b: 3, r_c: 3 }, 20);
    const gains = [];
    for (let i = 0; i < 3; i++) {
      const r = await cook.course(a, course({ xpCap: 2 }));
      gains.push(r.status === "ok" ? r.gained : -1);
    }
    expect(gains).toEqual([3, 3, 0]);
    expect((await cook.stat(a)).xp).toBe(6);
  });

  it("12/3 코스를 동시에 여러 번 눌러도 가진 요리만큼만 만든다", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 2, r_b: 2, r_c: 2 }, 20);
    const rs = await Promise.all(Array.from({ length: 5 }, () => cook.course(a, course())));
    expect(rs.filter((r) => r.status === "ok")).toHaveLength(2);
    expect(rs.filter((r) => r.status === "bag")).toHaveLength(3);
    expect((await cook.snapshot(a)).food).toEqual({ c_t: 2 });
  });

  it("12/3 오늘의 주문: 그 요리 하나를 빼고 낸 것으로 적는다 — 같은 날 같은 주문은 한 번, 요리가 없으면 none, 날마다 따로", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 3 }, 20);
    expect(await cook.deliverOrder(a, DAY, 0, "r_a")).toBe("ok");
    expect(await cook.deliverOrder(a, DAY, 0, "r_a")).toBe("done");
    expect(await cook.deliverOrder(a, DAY, 2, "r_b")).toBe("none");
    expect(await cook.deliverOrder(a, DAY, 2, "r_a")).toBe("ok");
    expect(await cook.snapshot(a, DAY)).toMatchObject({ food: { r_a: 1 }, orders: [0, 2] });
    expect((await cook.snapshot(a)).orders).toEqual([]);
    expect(await cook.deliverOrder(a, "20261202", 0, "r_a")).toBe("ok");
    expect((await cook.snapshot(a, "20261202")).orders).toEqual([0]);
    expect((await cook.snapshot(a)).food).toEqual({});
  });

  it("12/3 오늘의 주문을 동시에 눌러도 한 번만", async () => {
    const a = acct();
    await cook.restoreFood(a, { r_a: 5 }, 20);
    const rs = await Promise.all(Array.from({ length: 5 }, () => cook.deliverOrder(a, DAY, 1, "r_a")));
    expect(rs.filter((r) => r === "ok")).toHaveLength(1);
    expect((await cook.snapshot(a)).food).toEqual({ r_a: 4 });
  });
}
