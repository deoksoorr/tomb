import { describe, expect, it } from "vitest";
import { marinaBerth, YACHT_TOGETHER_BITE_CUT, type PeerWhere } from "@tomb/protocol";
import { autoLeftSpot, autoSpotMap } from "./autoSpot";
import { AutoFishSchema, CastSchema } from "./schemas";
import { yachtSpotAboard, yachtTogetherCut } from "./yachtFish";

// 12/9 요트 갑판 낚시: 그 배에 타 있을 때만 · 2명 이상이면 「함께 낚시」 +10% · 내리면 자동 낚시가 끝난다

const front = marinaBerth(4)!.front;
const at = (yacht?: PeerWhere["yacht"], map: "sea" | "camp" = "sea"): PeerWhere => ({ ch: 1, sid: 3, x: front.x, y: front.y, map, ...(yacht ? { yacht } : {}) });

describe("12/9 요트 갑판 낚시", () => {
  it("낚시 API가 갑판 자리 id를 받는다 (손낚시·자동)", () => {
    expect(CastSchema.parse({ spot: "f_y4_0" })).toEqual({ spot: "f_y4_0" });
    expect(AutoFishSchema.parse({ action: "start", spot: "f_y6_6", ch: 1 })).toMatchObject({ spot: "f_y6_6" });
    // 12/16 쪽배 칸 11~18도 갑판 자리 (19번은 없다)
    expect(CastSchema.parse({ spot: "f_y13_0" })).toEqual({ spot: "f_y13_0" });
    expect(() => CastSchema.parse({ spot: "f_y19_0" })).toThrow();
    expect(autoSpotMap("f_y4_1")).toBe("sea");
  });
  it("그 배(그 칸)에 타 있을 때만", () => {
    expect(yachtSpotAboard("f_y4_0", at({ b: 4, nm: "배", n: 1 }))).toBe(true);
    expect(yachtSpotAboard("f_y4_0", at({ b: 5, nm: "배", n: 1 }))).toBe(false);
    expect(yachtSpotAboard("f_y4_0", at())).toBe(false);
    expect(yachtSpotAboard("f_10_20", at())).toBeNull();
  });
  it("함께 낚시: 2명 이상 타 있으면 입질 기다림 −(1 − 1/1.1) = 낚이는 속도 +10%", () => {
    expect(yachtTogetherCut("f_y4_0", at({ b: 4, nm: "배", n: 1 }))).toBe(0);
    expect(yachtTogetherCut("f_y4_0", at({ b: 4, nm: "배", n: 2 }))).toBe(YACHT_TOGETHER_BITE_CUT);
    expect(1 / (1 - YACHT_TOGETHER_BITE_CUT)).toBeCloseTo(1.1, 6);
    expect(yachtTogetherCut("f_y4_0", at({ b: 3, nm: "배", n: 4 }))).toBe(0);
  });
  it("배에서 내리면 자동 낚시가 끝난다 (fishYacht)", () => {
    const s = { spot: "f_y4_2", ch: 1 };
    expect(autoLeftSpot(s, true, at({ b: 4, nm: "배", n: 2 }))).toBeNull();
    expect(autoLeftSpot(s, true, at())).toBe("fishYacht");
    expect(autoLeftSpot(s, true, at({ b: 4, nm: "배", n: 2 }, "camp"))).toBe("fishMap");
  });
});
