import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ITEMS, isShopListed, itemById, LOOK_MAX_PARTS, MATE_FISH_ROWS, permanentPrice, sanitizeLook } from "@tomb/protocol";
import { seeded } from "../rpg/formulas";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { loadMe } from "../store/accounts";
import { grantMateFish, mateDex, recolorMate } from "./mateService";
import { MATE_FISH, MATE_FX_NONE, MATE_ITEM_IDS, MATE_ODDS, MATE_SCALE_COLOR_COST, MATE_SPECIES, mateDeepGuard, mateDiveO2, mateFxOf, mateItemId, mateOfItem, mateRecolorCheck, rollMateFish } from "./mates";
import { normDeep } from "./state";

// 12/5 달물결 심해 동료 물고기: 확률 표 · 깊이 조건 · 한 판 한 마리 · 같은 종 → 비늘 · 색 바꾸기 비용 · 효과 · 착용 목록

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombStyle"]) delete g[k];
});

async function player(name: string): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  return id;
}

describe("표 (기획서 그대로)", () => {
  it("나오는 곳·판당 확률", () => {
    expect(MATE_ODDS).toEqual({ sardine: 0.03, jelly: 0.02, angler: 0.02, seahorse: 0.01, turtle: 0.005 });
    expect(MATE_FISH.sardine.zone).toBe("maze");
    expect(MATE_FISH.jelly.zone).toBe("maze");
    expect(MATE_FISH.angler.zone).toBe("dive");
    expect(MATE_FISH.seahorse.zone).toBe("dive");
    expect(MATE_FISH.turtle.zone).toBe("boss");
    expect(MATE_SCALE_COLOR_COST).toBe(10);
  });

  it("꾸미기 아이템: 5종 × 색 4, 칸 mate, 상점·영구 구매 없음, 이름은 protocol 표와 같다", () => {
    expect(MATE_ITEM_IDS).toHaveLength(20);
    for (const id of MATE_ITEM_IDS) {
      const it = itemById(id)!;
      expect(it, id).toBeTruthy();
      expect(it.slot).toBe("mate");
      expect(isShopListed(it)).toBe(false);
      expect(permanentPrice(id)).toBeNull();
    }
    expect(ITEMS.filter((i) => i.slot === "mate")).toHaveLength(20);
    for (const [sp, name, , colors] of MATE_FISH_ROWS) {
      const d = MATE_FISH[sp as keyof typeof MATE_FISH];
      expect(d.name).toBe(name);
      expect([...d.colors]).toEqual([...colors]);
    }
    expect(mateOfItem("mf_turtle_c2")).toEqual({ species: "turtle", color: 2 });
    expect(mateOfItem("pet_cat")).toBeNull();
  });
});

describe("굴림", () => {
  it("심해 잠수는 깊이와 상관없이 (12/6 허들 없애기): 후보 둘 (해마 1% · 초롱아귀 2%) — 숫자 하나로 나눈다", () => {
    const zero = () => 0;
    expect(rollMateFish("dive", zero)).toBe("seahorse");
    expect(rollMateFish("dive", () => 0.005)).toBe("seahorse");
    expect(rollMateFish("dive", () => 0.02)).toBe("angler");
    expect(rollMateFish("dive", () => 0.031)).toBeNull();
    expect(rollMateFish("boss", zero)).toBe("turtle");
    expect(rollMateFish("boss", () => 0.005)).toBeNull();
  });

  it("한 판에 최대 한 마리 · 종마다 표의 확률 (20만 판)", () => {
    const r = seeded(20261205);
    const N = 200_000;
    const n: Record<string, number> = {};
    let calls = 0;
    const rr = () => {
      calls++;
      return r();
    };
    for (let i = 0; i < N; i++) {
      const s = rollMateFish("maze", rr);
      if (s) n[s] = (n[s] ?? 0) + 1;
    }
    expect(calls).toBe(N); // 판마다 숫자 하나
    expect(n.sardine / N).toBeCloseTo(0.03, 2);
    expect(n.jelly / N).toBeCloseTo(0.02, 2);
    const d: Record<string, number> = {};
    for (let i = 0; i < N; i++) {
      const s = rollMateFish("dive", r);
      if (s) d[s] = (d[s] ?? 0) + 1;
    }
    expect(d.angler / N).toBeCloseTo(0.02, 2);
    expect(d.seahorse / N).toBeCloseTo(0.01, 2);
  });
});

describe("효과 (끼운 한 마리만)", () => {
  it("종마다 하나씩, 없으면 그대로", () => {
    expect(mateFxOf([])).toEqual(MATE_FX_NONE);
    expect(mateFxOf(["pet_cat", "mf_sardine_c1"]).pickupMul).toBe(1.2);
    expect(mateFxOf(["mf_jelly"]).nightGlow).toBe(true);
    expect(mateDiveO2(["mf_angler"])).toBe(5);
    expect(mateFxOf(["mf_seahorse_c3"]).villageMove).toBe(1.03);
    expect(mateDeepGuard(["mf_turtle"])).toBe(0.02);
    expect(mateDeepGuard(["mf_sardine"])).toBe(0);
    expect(mateDiveO2(["hat_straw"])).toBe(0);
  });

  it("착용 목록: 펫과 물고기 둘 다 남고, 물고기는 하나만", () => {
    expect(LOOK_MAX_PARTS).toBe(12);
    expect(sanitizeLook(["pet_cat", "mf_jelly", "mf_turtle", "hat_straw"])).toEqual(["pet_cat", "mf_jelly", "hat_straw"]);
  });
});

describe("지급 · 비늘 · 색 바꾸기 (메모리 저장소)", () => {
  it("처음 만난 종은 기본색 영구 꾸미기, 같은 종이 또 나오면 비늘 +1", async () => {
    const id = await player("물고기1");
    expect(await grantMateFish(id, "sardine")).toEqual({ kind: "new", species: "sardine", scales: 0 });
    const me = await loadMe(getAccounts(), id);
    expect(me.stash.map((e) => e.itemId)).toContain("mf_sardine");
    expect(await grantMateFish(id, "sardine")).toMatchObject({ kind: "scale", scales: 1 });
    expect(await grantMateFish(id, "sardine")).toMatchObject({ kind: "scale", scales: 2 });
    expect((await getRpgStore().get(id)).dp?.fs).toBe(2);
    expect(await grantMateFish(id, "jelly")).toMatchObject({ kind: "new" });
    const dex = await mateDex(id);
    expect(dex.scales).toBe(2);
    expect(dex.fish.find((f) => f.species === "sardine")!.colors).toEqual([0]);
  });

  it("색 바꾸기: 비늘 10개, 모자라면 거절, 못 만난 종·이미 가진 색도 거절", async () => {
    expect(mateRecolorCheck("sardine", 1, [0], 9)).toMatchObject({ ok: false, code: "NO_SCALES" });
    expect(mateRecolorCheck("sardine", 1, [], 99)).toMatchObject({ ok: false, code: "NOT_OWNED" });
    expect(mateRecolorCheck("sardine", 1, [0, 1], 99)).toMatchObject({ ok: false, code: "HAVE_COLOR" });
    expect(mateRecolorCheck("sardine", 4, [0], 99)).toMatchObject({ ok: false, code: "BAD_COLOR" });
    expect(mateRecolorCheck("sardine", 2, [0], 10)).toEqual({ ok: true, cost: 10 });

    const id = await player("물고기2");
    await grantMateFish(id, "turtle");
    await expect(recolorMate(id, "turtle", 1)).rejects.toMatchObject({ code: "NO_SCALES" });
    await getRpgStore().update(id, (s) => ({ state: { ...s, dp: { ...(s.dp ?? { pr: 0, sl: 0 }), fs: 12 } }, result: null }));
    await expect(recolorMate(id, "sardine", 1)).rejects.toMatchObject({ code: "NOT_OWNED" });
    const r = await recolorMate(id, "turtle", 1);
    expect(r.scales).toBe(2);
    expect(r.itemId).toBe(mateItemId("turtle", 1));
    // 연 색은 바로 끼운다
    expect(r.me.equipped.map((e) => e.itemId)).toContain("mf_turtle_c1");
    await expect(recolorMate(id, "turtle", 1)).rejects.toMatchObject({ code: "HAVE_COLOR" });
    expect((await getRpgStore().get(id)).dp?.fs).toBe(2);
  });

  it("비늘은 캐릭터 저장 칸에 남는다 (normDeep)", () => {
    expect(normDeep({ pr: 0, sl: 0, fs: 7.9 })!.fs).toBe(7);
    expect(normDeep({ pr: 0, sl: 0, fs: -1 })!.fs).toBeUndefined();
    expect(MATE_SPECIES).toHaveLength(5);
  });
});
