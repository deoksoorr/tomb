import { describe, expect, it } from "vitest";
import { tideShort } from "./tideShort";

describe("tideShort (폰 칩 줄 물때 칩)", () => {
  it("물때 네 구간을 짧게", () => {
    expect(tideShort("만조")).toBe("만조");
    expect(tideShort("물 빠지는 중 · 갯벌 열림까지 40분")).toBe("썰물 40분");
    expect(tideShort("간조 · 갯벌 닫힘까지 12분")).toBe("간조 12분");
    expect(tideShort("물 들어오는 중")).toBe("밀물");
  });
});
