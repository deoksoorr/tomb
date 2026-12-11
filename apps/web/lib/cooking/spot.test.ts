import { describe, expect, it } from "vitest";
import { CAMP_AGUNGI_SPOTS, CAMP_GRILL, CAMP_GRILLS, CAMPFIRES, COOK_SPOTS, SEA_BONFIRE, SEA_GRILLS, cookSpotNear } from "@tomb/protocol";
import { cookSpotVerdict } from "./spot";

const at = (x: number, y: number, map?: "camp" | "sea") => ({ ch: 1, sid: 1, x, y, ...(map ? { map } : {}) });

describe("요리하는 곳 판정 (12/1)", () => {
  it("모닥불: 마을 광장 모닥불 둘레는 되고, 멀면 안 된다", () => {
    const f = CAMPFIRES[0];
    expect(cookSpotVerdict("bonfire", at(f.x + 30, f.y), [])).toBe("ok");
    expect(cookSpotVerdict("bonfire", at(f.x + 200, f.y), [])).toBe("notHere");
  });
  it("바닷가 모닥불은 바닷가 맵에서만 (같은 좌표라도 마을이면 아니다)", () => {
    expect(cookSpotVerdict("bonfire", at(SEA_BONFIRE.x, SEA_BONFIRE.y + 20, "sea"), [])).toBe("ok");
    expect(cookSpotVerdict("bonfire", at(SEA_BONFIRE.x, SEA_BONFIRE.y + 20), [])).toBe("notHere");
  });
  it("바베큐 그릴은 캠핑장 그릴 앞, 모닥불 자리로는 그릴 요리가 안 된다", () => {
    expect(cookSpotVerdict("grill", at(CAMP_GRILL.x, CAMP_GRILL.y + 16, "camp"), [])).toBe("ok");
    expect(cookSpotVerdict("bonfire", at(CAMP_GRILL.x, CAMP_GRILL.y + 16, "camp"), [])).toBe("notHere");
  });
  it("실내에 들어가 있으면 모닥불·그릴은 안 된다", () => {
    const f = CAMPFIRES[0];
    expect(cookSpotVerdict("bonfire", { ...at(f.x, f.y), away: true, place: "house", house: "h1" }, [])).toBe("notHere");
  });
  it("집 부엌: 내 집 안이면 가구 확인으로 넘기고, 남의 집·밖이면 안 된다", () => {
    expect(cookSpotVerdict("kitchen", { ...at(0, 0), away: true, place: "house", house: "mine" }, ["mine"])).toBe("needHouse");
    expect(cookSpotVerdict("kitchen", { ...at(0, 0), away: true, place: "house", house: "other" }, ["mine"])).toBe("notHere");
    expect(cookSpotVerdict("kitchen", at(0, 0), ["mine"])).toBe("notHere");
  });
  it("접속해 있지 않으면 notInGame", () => {
    expect(cookSpotVerdict("bonfire", undefined, [])).toBe("notInGame");
  });
  it("요리 자리 표: 마을 2 · 바닷가 모닥불 1 + 그릴 3 · 캠핑장 모닥불 4 + 아궁이 2 + 그릴 4, 가장 가까운 자리를 고른다", () => {
    expect(COOK_SPOTS.filter((s) => s.map === "village")).toHaveLength(2);
    expect(COOK_SPOTS.filter((s) => s.map === "sea" && s.kind === "bonfire")).toHaveLength(1);
    expect(COOK_SPOTS.filter((s) => s.map === "sea" && s.kind === "grill")).toHaveLength(3);
    expect(COOK_SPOTS.filter((s) => s.map === "camp" && s.kind === "bonfire" && s.lot === undefined)).toHaveLength(4);
    expect(COOK_SPOTS.filter((s) => s.map === "camp" && s.kind === "bonfire" && s.lot !== undefined)).toHaveLength(2);
    expect(COOK_SPOTS.filter((s) => s.map === "camp" && s.kind === "grill")).toHaveLength(4);
    expect(new Set(COOK_SPOTS.map((s) => s.id)).size).toBe(COOK_SPOTS.length);
    expect(cookSpotNear("camp", "grill", CAMP_GRILL.x, CAMP_GRILL.y + 14)?.id).toBe("cook:camp-grill");
  });
  it("12/1 그릴 넷 모두 그릴 앞에서 그릴 요리가 된다 (모닥불 요리는 아니다)", () => {
    for (const g of CAMP_GRILLS) {
      expect(cookSpotVerdict("grill", at(g.x, g.y + 16, "camp"), []), g.id).toBe("ok");
      expect(cookSpotVerdict("grill", at(g.x, g.y + 16), []), `${g.id} 마을`).toBe("notHere");
      expect(cookSpotVerdict("bonfire", at(g.x, g.y + 16, "camp"), []), g.id).toBe("notHere");
    }
  });
  it("12/10 바닷가 바베큐 그릴 셋: 그릴 앞에서 그릴 요리가 되고, 모닥불 요리·다른 맵·멀리서는 안 된다", () => {
    for (const g of SEA_GRILLS) {
      expect(cookSpotVerdict("grill", at(g.x, g.y + 14, "sea"), []), g.id).toBe("ok");
      expect(cookSpotVerdict("grill", at(g.x + 20, g.y + 24, "sea"), []), `${g.id} 옆`).toBe("ok");
      expect(cookSpotVerdict("bonfire", at(g.x, g.y + 14, "sea"), []), `${g.id} 모닥불`).toBe("notHere");
      expect(cookSpotVerdict("grill", at(g.x, g.y + 14), []), `${g.id} 마을`).toBe("notHere");
      expect(cookSpotVerdict("grill", at(g.x, g.y + 14, "camp"), []), `${g.id} 캠핑장`).toBe("notHere");
      expect(cookSpotVerdict("grill", at(g.x + 120, g.y + 14, "sea"), []), `${g.id} 멀리`).toBe("notHere");
      expect(cookSpotVerdict("grill", { ...at(g.x, g.y + 14, "sea"), away: true, place: "house", house: "h1" }, []), `${g.id} 실내`).toBe("notHere");
      expect(cookSpotNear("sea", "grill", g.x, g.y + 12)?.id).toBe(`cook:sea-${g.id}`);
    }
    // 바닷가 모닥불은 그대로 모닥불 요리 (그릴 자리가 아니다)
    expect(cookSpotVerdict("grill", at(SEA_BONFIRE.x, SEA_BONFIRE.y + 20, "sea"), [])).toBe("notHere");
  });
  it("12/10 선상 그릴 요리(deck)는 바닷가 그릴 앞이라도 안 된다 (요트 갑판 위가 아니다)", () => {
    for (const g of SEA_GRILLS) expect(cookSpotVerdict("deck", at(g.x, g.y + 14, "sea"), []), g.id).toBe("notHere");
  });
  it("12/1 촌캉스 아궁이는 모닥불처럼 요리된다 (캠핑장에서만, 멀면 안 된다)", () => {
    for (const a of CAMP_AGUNGI_SPOTS) {
      expect(cookSpotVerdict("bonfire", at(a.x, a.y, "camp"), []), `${a.lot}`).toBe("ok");
      expect(cookSpotVerdict("bonfire", at(a.x, a.y), []), `${a.lot} 마을`).toBe("notHere");
      expect(cookSpotVerdict("bonfire", at(a.x + 90, a.y + 60, "camp"), []), `${a.lot} 멀리`).toBe("notHere");
    }
  });
});
