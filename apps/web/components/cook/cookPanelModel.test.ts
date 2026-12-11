import { describe, expect, it } from "vitest";
import { recipeById, RECIPES } from "@/lib/cooking/catalog";
import { bagIdOf } from "@/lib/forage/catalog";
import { bookEntries } from "@/lib/cooking/view";
import {
  bookRows,
  COOK_SHOW_MS,
  cookingCaption,
  fillRecipe,
  filterRows,
  ingChips,
  filled,
  foodRoomFor,
  ingParts,
  leftAfter,
  ownedOf,
  shownRecipe,
  slotQty,
  startCookRun,
  timesMax,
  whereTitle,
} from "./cookPanelModel";

const miyeok = recipeById("r_miyeoksoup")!;

describe("요리 창 계산 (12/1)", () => {
  it("가방 수: 보통·대물·월척 칸을 종마다 더한다", () => {
    const owned = ownedOf({ f_rockfish: 1, [bagIdOf("f_rockfish", 1)]: 2, [bagIdOf("f_rockfish", 2)]: 1, h_miyeok: 3, nope: 4 });
    expect(owned.f_rockfish).toBe(4);
    expect(owned.h_miyeok).toBe(3);
    expect(owned.nope).toBeUndefined();
  });

  it("레시피 담기: 가진 재료로 칸을 채우고 모자란 재료 이름을 돌려준다", () => {
    // 12/1 고급 요리는 ×3·×2·×1
    const ok = fillRecipe(miyeok, { h_miyeok: 3, f_rockfish: 2, o_seasalt: 5 });
    expect(ok.missing).toEqual([]);
    expect(ok.slots).toEqual(["h_miyeok", "f_rockfish", "o_seasalt"]);
    const short = fillRecipe(miyeok, { h_miyeok: 3, f_rockfish: 1 });
    expect(short.slots).toEqual(["h_miyeok", null, null]);
    expect(short.missing).toEqual(["우럭 1/2", "천일염 결정 0/1"]);
  });

  it("같은 재료 둘을 쓰는 레시피는 두 개 있어야 다 찬다 (넣은 만큼 빼고 센다)", () => {
    expect(leftAfter({ a: 2 }, ["a", null, "a"]).a).toBe(0);
    expect(filled(["a", null, "b"])).toEqual(["a", "b"]);
  });

  it("보일 레시피: 고른 것이 맞으면 그것, 아니면 아는 첫 레시피, 모르는 조합이면 null", () => {
    const items = ["h_miyeok", "f_rockfish", "o_seasalt"];
    expect(shownRecipe(items, null, () => true)?.id).toBe("r_miyeoksoup");
    expect(shownRecipe(items, null, () => false)).toBeNull();
    expect(shownRecipe(["h_miyeok"], null, () => true)).toBeNull();
  });

  it("레시피 북: 만들 수 있는 것 → 재료 모자란 것 → 모르는 것 차례", () => {
    const entries = bookEntries({ crafts: {}, made: {}, first: { r_miyeoksoup: "20261201" } }, { success: 0 });
    const rows = bookRows(entries, { h_miyeok: 3, f_rockfish: 2, o_seasalt: 1 });
    expect(rows[0].recipe.id).toBe("r_miyeoksoup");
    expect(rows[0].status).toBe("ready");
    const firstUnknown = rows.findIndex((r) => r.status === "unknown");
    expect(rows.slice(firstUnknown).every((r) => r.status === "unknown")).toBe(true);
    expect(rows).toHaveLength(RECIPES.filter((r) => !r.secret).length);
    // 모르는 레시피는 재료 묶음 힌트만
    expect(rows[firstUnknown].hint).toBeTruthy();
  });

  it("재료 줄: 「미역 ×3」, 모자란 재료는 가진 수/필요한 수 「우럭 1/2」", () => {
    expect(ingParts(miyeok, { h_miyeok: 3, f_rockfish: 1, o_seasalt: 1 })).toEqual([
      { text: "미역 ×3", missing: false },
      { text: "우럭 1/2", missing: true },
      { text: "천일염 결정 ×1", missing: false },
    ]);
  });

  it("칸마다 넣는 수 (넣은 차례와 상관없이), 여러 번 만들기 최대 (재료·요리 칸)", () => {
    expect(slotQty(["o_seasalt", "h_miyeok", "f_rockfish"], miyeok)).toEqual([1, 3, 2]);
    expect(slotQty(["h_miyeok", null, "f_rockfish"], miyeok)).toEqual([1, 1, 1]);
    expect(slotQty(["a", "b"], null)).toEqual([1, 1]);
    const items = ["h_miyeok", "f_rockfish", "o_seasalt"];
    expect(timesMax(miyeok, items, { h_miyeok: 30, f_rockfish: 9, o_seasalt: 99 }, {})).toBe(4);
    expect(timesMax(miyeok, items, { h_miyeok: 99, f_rockfish: 99, o_seasalt: 99 }, {})).toBe(10);
    expect(timesMax(miyeok, items, { h_miyeok: 99, f_rockfish: 99, o_seasalt: 99 }, { r_miyeoksoup: 14 })).toBe(3);
    expect(timesMax(null, ["a", "b"], {}, {})).toBe(1);
    expect(leftAfter({ h_miyeok: 5 }, ["h_miyeok"], [3]).h_miyeok).toBe(2);
  });

  it("요리 중 글: 넣음 → 끓음 → 거의 다 (초 글자 없음)", () => {
    expect(cookingCaption(0)).toBe("재료를 냄비에 넣었어요");
    expect(cookingCaption(1500)).toBe("보글보글 끓고 있어요");
    expect(cookingCaption(2900)).toBe("거의 다 됐어요!");
    for (const t of [0, 1500, 2900]) expect(cookingCaption(t)).not.toMatch(/\d/);
  });

  it("요리 칸이 가득 차면 미리 알려 준다", () => {
    expect(foodRoomFor({}, "r_miyeoksoup", 100, 100)).toContain("가득");
    expect(foodRoomFor({ r_miyeoksoup: 20 }, "r_miyeoksoup", 20, 100)).toContain("미역 우럭국");
    expect(foodRoomFor({ x_miyeoksoup: 20 }, "r_miyeoksoup", 20, 100)).toContain("한 종류 20개");
    expect(foodRoomFor({ r_miyeoksoup: 3 }, "r_miyeoksoup", 3, 100)).toBeNull();
  });

  it("창 제목", () => {
    expect(whereTitle("grill")).toBe("요리 · 바베큐 그릴");
    expect(whereTitle("kitchen", "펜션 주방")).toBe("요리 · 펜션 주방");
    expect(whereTitle("bonfire")).toBe("요리 · 모닥불");
  });
});

describe("요리 흐름 (냄비 연출이 끝나야 서버로 보낸다)", () => {
  async function flush() {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }
  function fakeTimers() {
    const q = new Map<number, () => void>();
    let id = 0;
    return {
      setTimer: (fn: () => void) => {
        q.set(++id, fn);
        return id;
      },
      clearTimer: (k: unknown) => void q.delete(k as number),
      fire: () => {
        for (const [k, fn] of [...q]) {
          q.delete(k);
          fn();
        }
      },
      size: () => q.size,
    };
  }

  it("연출 중 취소: 보내지 않고 결과도 없다, 두 번 눌러도 괜찮다", async () => {
    const t = fakeTimers();
    const sent: number[] = [];
    const done: string[] = [];
    const run = startCookRun({ ms: COOK_SHOW_MS, send: async () => (sent.push(1), "ok"), onDone: (r) => done.push(r), onFail: () => done.push("fail"), ...t });
    expect(run.state()).toBe("waiting");
    expect(run.cancel()).toBe(true);
    expect(run.cancel()).toBe(false);
    expect(t.size()).toBe(0);
    t.fire();
    await flush();
    expect(sent).toEqual([]);
    expect(done).toEqual([]);
    expect(run.state()).toBe("cancelled");
  });

  it("연출이 끝나면 한 번만 보내고 결과를 받는다 (보낸 뒤엔 취소 못 한다)", async () => {
    const t = fakeTimers();
    const order: string[] = [];
    const run = startCookRun({ ms: COOK_SHOW_MS, send: async () => (order.push("send"), "res"), onSend: () => order.push("onSend"), onDone: (r) => order.push(`done:${r}`), onFail: () => order.push("fail"), ...t });
    expect(order).toEqual([]);
    t.fire();
    expect(run.state()).toBe("sending");
    expect(run.cancel()).toBe(false);
    await flush();
    expect(order).toEqual(["onSend", "send", "done:res"]);
    expect(run.state()).toBe("done");
  });

  it("창을 닫으면(dispose) 연출 중엔 안 보내고, 보내는 중이면 답을 화면에 넘기지 않는다", async () => {
    const t = fakeTimers();
    let sent = 0;
    const a = startCookRun({ ms: 10, send: async () => ++sent, onDone: () => expect.fail("done after dispose"), onFail: () => expect.fail("fail"), ...t });
    a.dispose();
    t.fire();
    await flush();
    expect(sent).toBe(0);

    const t2 = fakeTimers();
    const b = startCookRun({ ms: 10, send: async () => ++sent, onDone: () => expect.fail("done after dispose"), onFail: () => expect.fail("fail"), ...t2 });
    t2.fire();
    b.dispose();
    await flush();
    expect(sent).toBe(1);
  });

  it("보내기 실패는 onFail로", async () => {
    const t = fakeTimers();
    const errs: unknown[] = [];
    startCookRun({ ms: 10, send: () => Promise.reject(new Error("멀어요")), onDone: () => expect.fail("done"), onFail: (e) => errs.push(e), ...t });
    t.fire();
    await flush();
    expect(errs).toHaveLength(1);
  });
});

describe("레시피 북 카드 (12/1 개편)", () => {
  it("재료 칸: 넣는 수·가진 수, 모자라면 missing", () => {
    expect(ingChips(miyeok, { h_miyeok: 3, f_rockfish: 1, o_seasalt: 1 })).toEqual([
      { icon: "h_miyeok", name: "미역", need: 3, have: 3, missing: false },
      { icon: "f_rockfish", name: "우럭", need: 2, have: 1, missing: true },
      { icon: "o_seasalt", name: "천일염 결정", need: 1, have: 1, missing: false },
    ]);
  });

  it("거르기: 바로 가능·등급별, 기본 47개(12/9 양식장 2개 · 12/10 먼바다 5개 포함)는 처음부터 다 보인다", () => {
    const rows = bookRows(bookEntries({ crafts: {}, made: {}, first: {} }, { success: 0 }), { f_mackerel: 3, o_coal: 1 });
    expect(filterRows(rows, "all")).toHaveLength(RECIPES.filter((r) => !r.secret).length);
    expect(filterRows(rows, "ready").map((r) => r.recipe.id)).toEqual(["r_mackgrill"]);
    const basic = filterRows(rows, "basic");
    expect(basic).toHaveLength(47);
    expect(basic.every((r) => r.status !== "unknown")).toBe(true);
    expect(filterRows(rows, "adv").every((r) => r.status === "unknown")).toBe(true);
    // 12/3 2차: 희귀 20 (비밀은 찾기 전엔 없다) · 전설 6 — 12/9 양식장 희귀 3 · 전설 1 더 · 12/10 먼바다 희귀 5 · 전설 3 더
    expect(filterRows(rows, "rare")).toHaveLength(28);
    expect(filterRows(rows, "legend")).toHaveLength(10);
  });
});
