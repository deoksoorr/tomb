import { describe, expect, it } from "vitest";
import { recipeById, RECIPES, type Recipe } from "./catalog";
import {
  alertRecipes,
  alertShort,
  alertTitle,
  bundle,
  dailyFilter,
  itemTitle,
  itemWhere,
  newlyChanged,
  parseDailySeen,
  recipeStatus,
  statusMap,
  type CookAlertItem,
} from "./alert";

const mack = recipeById("r_mackgrill")!; // 고등어 ×3 + 석탄 ×1
const mushroomSoup: Recipe = { id: "r_test_mush", name: "버섯 시험국", grade: "basic", ing: [{ tag: "mushroom" }, "o_seasalt"], qty: [3, 1], buffs: [], open: true };

/** 가방이 prev → next로 바뀔 때 알림 */
function step(list: readonly Recipe[], prev: Record<string, number>, next: Record<string, number>): CookAlertItem[] {
  return newlyChanged(statusMap(list, prev), statusMap(list, next), list);
}

describe("요리 재료 알림 (12/7)", () => {
  it("다 모음: 모자란 게 없으면 ready, 막 다 모인 순간에만 알린다", () => {
    expect(recipeStatus(mack, { f_mackerel: 3, o_coal: 1 }).status).toBe("ready");
    expect(step([mack], { f_mackerel: 3 }, { f_mackerel: 3, o_coal: 1 })).toEqual([{ kind: "ready", recipe: "r_mackgrill", name: "고등어 숯불구이" }]);
    // 이미 다 모인 상태에서 또 주워도 안 뜬다
    expect(step([mack], { f_mackerel: 3, o_coal: 1 }, { f_mackerel: 4, o_coal: 1 })).toEqual([]);
    expect(itemTitle({ kind: "ready", recipe: mack.id, name: mack.name })).toBe("고등어 숯불구이 만들 수 있어요");
  });

  it("1개 부족: 모자란 재료 하나와 얻는 곳, 2개 넘게 모자랐다가 1개가 된 순간에만", () => {
    expect(recipeStatus(mack, { f_mackerel: 3 })).toEqual({ status: "near", miss: "o_coal" });
    expect(recipeStatus(mack, { f_mackerel: 2, o_coal: 1 })).toEqual({ status: "near", miss: "f_mackerel" });
    expect(recipeStatus(mack, { f_mackerel: 2 }).status).toBe("none");
    const got = step([mack], { f_mackerel: 2 }, { f_mackerel: 3 });
    expect(got).toEqual([{ kind: "near", recipe: "r_mackgrill", name: "고등어 숯불구이", miss: "o_coal" }]);
    expect(itemTitle(got[0])).toBe("고등어 숯불구이까지 석탄 1개!");
    expect(itemWhere(got[0])).toBe("석탄은 언덕·사냥터 입구에서 캐요");
    // 요리해서 다 모음 → 1개 부족이 된 것은 알리지 않는다
    expect(step([mack], { f_mackerel: 3, o_coal: 1 }, { f_mackerel: 3 })).toEqual([]);
    // 다 모음에는 얻는 곳 줄이 없다
    expect(itemWhere({ kind: "ready", recipe: mack.id, name: mack.name })).toBeNull();
  });

  it("태그 재료: 묶음 안 한 종을 qty개 (섞어서는 안 됨), 모자라면 「버섯 아무거나」", () => {
    expect(recipeStatus(mushroomSoup, { h_shiitake: 3, o_seasalt: 1 }).status).toBe("ready");
    // 표고 2 + 느타리 2는 한 종 3개가 안 돼 1개 부족
    expect(recipeStatus(mushroomSoup, { h_shiitake: 2, h_oyster: 2, o_seasalt: 1 })).toEqual({ status: "near", miss: { tag: "mushroom" } });
    const it = step([mushroomSoup], { h_shiitake: 1, o_seasalt: 1 }, { h_shiitake: 2, o_seasalt: 1 });
    expect(it).toHaveLength(1);
    expect(itemTitle(it[0])).toBe("버섯 시험국까지 버섯 아무거나 1개!");
    expect(itemWhere(it[0])).toMatch(/^버섯 아무거나 · .*캠핑장 숲.*에서 채집해요$/);
  });

  it("하루 한 번: 같은 요리·같은 종류는 그날 다시 안 뜨고, 날이 바뀌면 다시", () => {
    const a: CookAlertItem = { kind: "ready", recipe: "r_mackgrill", name: "고등어 숯불구이" };
    const b: CookAlertItem = { kind: "near", recipe: "r_mackgrill", name: "고등어 숯불구이", miss: "o_coal" };
    const [out1, seen1] = dailyFilter([a], null, "20261207");
    expect(out1).toEqual([a]);
    const [out2, seen2] = dailyFilter([a, b], parseDailySeen(JSON.stringify(seen1)), "20261207");
    expect(out2).toEqual([b]); // 다른 종류는 따로
    expect(dailyFilter([a, b], seen2, "20261207")[0]).toEqual([]);
    expect(dailyFilter([a], seen2, "20261208")[0]).toEqual([a]);
    expect(parseDailySeen("{깨짐")).toBeNull();
  });

  it("묶음: 여러 개면 한 장 (같은 요리는 다 모음이 이긴다) · 제목", () => {
    const list = ["r_mackgrill", "r_shiitakegrill", "r_chadolgrill"].map((id) => recipeById(id)!);
    // 석탄 하나로 숯불구이 셋이 한꺼번에
    const items = step(list, { f_mackerel: 3, h_shiitake: 3, o_chadol: 2 }, { f_mackerel: 3, h_shiitake: 3, o_chadol: 2, o_coal: 1 });
    const b = bundle(items);
    expect(b.ready.map((x) => x.recipe)).toEqual(["r_mackgrill", "r_shiitakegrill"]);
    expect(b.near.map((x) => x.recipe)).toEqual(["r_chadolgrill"]);
    expect(alertTitle(b)).toBe("요리 2가지를 만들 수 있어요 · 1가지는 재료 1개만 더");
    expect(alertShort(b)).toBe("요리 2가지 가능 · 1가지는 1개만 더");
    const near = { kind: "near" as const, recipe: "r_mackgrill", name: "고등어 숯불구이", miss: "o_coal" };
    const ready = { kind: "ready" as const, recipe: "r_mackgrill", name: "고등어 숯불구이" };
    expect(bundle([near, ready])).toEqual({ ready: [ready], near: [] });
    expect(alertTitle({ ready: [ready, { ...ready, recipe: "x" }], near: [] })).toBe("요리 2가지를 만들 수 있어요");
    expect(alertTitle({ ready: [], near: [near, { ...near, recipe: "x" }] })).toBe("요리 2가지가 재료 1개만 더 있으면 돼요");
    expect(alertTitle({ ready: [ready], near: [] })).toBe("고등어 숯불구이 만들 수 있어요");
  });

  it("대상: 공개·만들어 본 레시피만 — 못 찾은 비밀·모르는 레시피는 빼고, 숯 장인 정식은 늘 뺀다", () => {
    const none = alertRecipes({});
    expect(none.every((r) => r.open)).toBe(true);
    expect(none.some((r) => r.secret)).toBe(false);
    expect(none.some((r) => r.grade !== "basic")).toBe(false);
    const adv = RECIPES.find((r) => r.grade === "adv" && !r.secret)!;
    const secret = RECIPES.find((r) => r.secret && !r.needBurnt)!;
    expect(alertRecipes({}).map((r) => r.id)).not.toContain(adv.id);
    expect(alertRecipes({ [adv.id]: "20261201" }).map((r) => r.id)).toContain(adv.id);
    expect(alertRecipes({}).map((r) => r.id)).not.toContain(secret.id);
    expect(alertRecipes({ [secret.id]: "20261201" }).map((r) => r.id)).toContain(secret.id);
    expect(alertRecipes({ r_charcoalset: "20261201" }).map((r) => r.id)).not.toContain("r_charcoalset");
    // 비밀 레시피 재료가 막 다 모여도, 모르는 사이엔 알림 없음
    const sec = recipeById("r_overtime")!;
    const full = Object.fromEntries(sec.ing.map((i, k) => [i as string, sec.qty[k]]));
    const list = alertRecipes({});
    expect(newlyChanged(statusMap(list, {}), statusMap(list, full), list)).toEqual([]);
  });

  it("처음 보는 레시피는 기준만 잡는다 (들어오자마자 쏟아지지 않게)", () => {
    expect(newlyChanged(new Map(), statusMap([mack], { f_mackerel: 3, o_coal: 1 }), [mack])).toEqual([]);
  });
});
