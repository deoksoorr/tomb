import { describe, expect, it } from "vitest";
import { parseC2S } from "./events";

// 12/3 눈싸움 배틀존 줄 서기 메시지 (arJoin) — 2대2 팀 고르기 tm

const p = (m: unknown) => parseC2S(JSON.stringify(m));

describe("arJoin parse", () => {
  it("old clients (no tm) = any team, 1v1·2v2·stake unchanged", () => {
    expect(p({ t: "arJoin", mode: "1v1" })).toEqual({ t: "arJoin", mode: "1v1" });
    expect(p({ t: "arJoin", mode: "2v2" })).toEqual({ t: "arJoin", mode: "2v2" });
    expect(p({ t: "arJoin", mode: "1v1", stake: 300 })).toEqual({ t: "arJoin", mode: "1v1", stake: 300 });
    expect(p({ t: "arJoin", mode: "2v2", stake: 300 })).toBeNull();
    expect(p({ t: "arJoin", mode: "3v3" })).toBeNull();
  });

  it("2v2 keeps tm 0 (red) / 1 (blue); null = any", () => {
    expect(p({ t: "arJoin", mode: "2v2", tm: 0 })).toEqual({ t: "arJoin", mode: "2v2", tm: 0 });
    expect(p({ t: "arJoin", mode: "2v2", tm: 1 })).toEqual({ t: "arJoin", mode: "2v2", tm: 1 });
    expect(p({ t: "arJoin", mode: "2v2", tm: null })).toEqual({ t: "arJoin", mode: "2v2" });
  });

  it("tm is dropped on 1v1 (also with a stake)", () => {
    expect(p({ t: "arJoin", mode: "1v1", tm: 1 })).toEqual({ t: "arJoin", mode: "1v1" });
    expect(p({ t: "arJoin", mode: "1v1", stake: 500, tm: 0 })).toEqual({ t: "arJoin", mode: "1v1", stake: 500 });
  });

  it("invalid tm rejects the message", () => {
    for (const tm of [2, -1, 0.5, "0", "red", true, [0], {}]) expect(p({ t: "arJoin", mode: "2v2", tm })).toBeNull();
  });
});
