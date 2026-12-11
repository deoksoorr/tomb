import { COOK_SPOTS } from "@tomb/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { addCookGoHost, COOK_NO_SPOT_MSG, cookGo, cookGoSpotHere, cookGoSpots, cookHere, cookSpotHere, cookSpotLabel, cookSpotsOf, cookWalkHint, pickNearest, type CookGoHost, type CookGoSpot } from "./cookGo";

describe("cookGo 요리 바로 가기 (순수)", () => {
  it("맵마다 걸어갈 요리 자리 — 마을 모닥불, 바닷가 모닥불·그릴, 캠핑장 모닥불·그릴 (아궁이는 뺀다)", () => {
    const v = cookGoSpots("village");
    expect(v.length).toBeGreaterThan(0);
    expect(v.every((s) => s.kind === "bonfire")).toBe(true);
    const sea = cookGoSpots("sea");
    expect(sea.some((s) => s.kind === "grill")).toBe(true);
    expect(sea.some((s) => s.kind === "bonfire")).toBe(true);
    const camp = cookGoSpots("camp");
    expect(camp.some((s) => s.kind === "grill")).toBe(true);
    expect(camp.some((s) => s.lot !== undefined)).toBe(false);
    expect(COOK_SPOTS.some((s) => s.map === "camp" && s.lot !== undefined)).toBe(true);
  });

  it("반경 안이면 그 자리, 밖이면 null", () => {
    const s = cookGoSpots("sea").find((x) => x.kind === "grill")!;
    expect(cookSpotHere("sea", s.x, s.y + s.r - 1)?.id).toBe(s.id);
    expect(cookSpotHere("sea", s.x, s.y + s.r + 30)).toBeNull();
    // 다른 맵 자리는 보지 않는다
    expect(cookSpotHere("camp", s.x, s.y)?.map ?? "camp").toBe("camp");
  });

  it("걸어갈 자리 모양: 모닥불·그릴은 반경 안이면 near, 그릴은 그릴 쪽(위)을 바라본다", () => {
    const sp = cookSpotsOf("sea");
    const g = sp.find((s) => s.where === "grill")!;
    const raw = cookGoSpots("sea").find((s) => s.id === g.id)!;
    expect(g.label).toBe("바베큐 그릴");
    expect(g.face.y).toBeLessThan(g.y);
    expect(g.near(raw.x, raw.y + raw.r - 1)).toBe(true);
    expect(g.near(raw.x, raw.y + raw.r + 5)).toBe(false);
    expect(cookGoSpotHere(sp, raw.x, raw.y)?.id).toBe(g.id);
  });

  it("집 부엌 같은 자리도 같은 모양 (가구에 닿는 곳이면 near, 가까운 것 먼저)", () => {
    const k = (id: string, x: number): CookGoSpot => ({ id, where: "kitchen", x, y: 50, face: { x, y: 40 }, label: "부엌", name: "카라반 간이 부엌", near: (px, py) => Math.abs(px - x) < 10 && Math.abs(py - 50) < 10 });
    const list = [k("a", 100), k("b", 108)];
    expect(cookGoSpotHere(list, 106, 50)?.id).toBe("b");
    expect(cookGoSpotHere(list, 300, 50)).toBeNull();
  });

  it("안내 글: 받침 ㄹ은 「로」", () => {
    expect(cookWalkHint(cookSpotLabel("grill"))).toBe("바베큐 그릴로 가는 중 · 움직이면 멈춰요");
    expect(cookWalkHint(cookSpotLabel("bonfire"))).toBe("모닥불로 가는 중 · 움직이면 멈춰요");
    expect(cookWalkHint("부엌")).toBe("부엌으로 가는 중 · 움직이면 멈춰요");
    expect(cookWalkHint("바베큐 그릴")).toBe("바베큐 그릴로 가는 중 · 움직이면 멈춰요");
  });

  it("가장 짧은 길 고르기 (길 없는 자리는 뺀다)", () => {
    expect(pickNearest([{ spot: "a", len: 300 }, { spot: "b", len: null }, { spot: "c", len: 120 }])).toEqual({ spot: "c", len: 120 });
    expect(pickNearest([{ spot: "a", len: null }])).toBeNull();
  });
});

describe("cookGo 장면 등록", () => {
  const offs: (() => void)[] = [];
  afterEach(() => offs.splice(0).forEach((f) => f()));

  it("답하는 장면이 없으면(사냥터·집) 「이 맵엔 요리할 곳이 없어요」", () => {
    expect(cookHere()).toBeNull();
    expect(cookGo("r_x")).toEqual({ k: "msg", text: COOK_NO_SPOT_MSG });
  });

  it("화면에 있는 장면(null이 아닌 답)만 답한다", () => {
    const hidden: CookGoHost = { here: () => null, go: () => null };
    const shown: CookGoHost = { here: () => ({ near: null }), go: (r, n) => ({ k: "walk", label: `${r}×${n}` }) };
    offs.push(addCookGoHost(hidden), addCookGoHost(shown));
    expect(cookHere()).toEqual({ near: null });
    expect(cookGo("r_a", 3)).toEqual({ k: "walk", label: "r_a×3" });
  });
});
