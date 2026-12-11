import { describe, expect, it } from "vitest";
import { OPEN_SEA_FISH } from "@/lib/yacht/openSeaFish";
import { forageIconGrid } from "./forageIcons";
import { OPEN_SEA_ICON_IDS, openSeaFishIconGrid } from "./openSeaFishIcons";

// 12/9 먼바다 물고기 아이콘 시안 (게임 미연결): 40종 모두 16×16 제 그림, 서로 다르고 지금 물고기 그림과도 다르다

describe("먼바다 물고기 아이콘 (시안)", () => {
  it("종마다 16×16 그림이 있고 비어 있지 않다", () => {
    expect([...OPEN_SEA_ICON_IDS].sort()).toEqual(OPEN_SEA_FISH.map((f) => f.id).sort());
    for (const f of OPEN_SEA_FISH) {
      const g = openSeaFishIconGrid(f.id)!;
      expect([g.w, g.h], f.id).toEqual([16, 16]);
      let n = 0;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((g.get(x, y) & 255) >= 200) n++;
      expect(n, f.id).toBeGreaterThan(30);
    }
  });
  it("서로 한 칸이라도 다르고, 지금 바닷가·양식장 물고기 그림과도 다르다", () => {
    const seen = new Map<string, string>();
    for (const id of ["f_mackerel", "f_yellowtail", "f_dageumbari", "f_goldflounder", "f_moonhair"]) seen.set(forageIconGrid(id)!.px.join(), id);
    for (const f of OPEN_SEA_FISH) {
      const k = openSeaFishIconGrid(f.id)!.px.join();
      expect(seen.get(k), `${f.id} = ${seen.get(k)}`).toBeUndefined();
      seen.set(k, f.id);
    }
  });
});
