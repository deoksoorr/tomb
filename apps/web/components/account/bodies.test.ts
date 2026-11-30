import { describe, expect, it } from "vitest";
import { STARTER_BODIES } from "@tomb/protocol";
import { BASE_RESHAPE_PRICE } from "@/lib/dye/rules";
import { bodyEntries } from "./bodies";

// 11/30 가방 [외형]: 가진 몸 목록 (지금 몸 표시·값·운영자 외형)

describe("가방 [외형] 목록", () => {
  it("새 계정: 기본 6종만, 지금 몸은 「지금」·0P, 나머지는 기본 외형 값", () => {
    const list = bodyEntries({ body: "cat" });
    expect(list.map((b) => b.id)).toEqual(STARTER_BODIES.map((b) => b.id));
    expect(list.filter((b) => b.current).map((b) => b.id)).toEqual(["cat"]);
    expect(list.find((b) => b.id === "cat")!.price).toBe(0);
    expect(list.find((b) => b.id === "hood")!.price).toBe(BASE_RESHAPE_PRICE);
    expect(list.every((b) => b.group === "starter")).toBe(true);
  });

  it("소장한 프리미엄·수집 의뢰·붕어빵·셀렉트숍 외형은 맨 앞에 무료로, 소장하지 않은 외형은 없다", () => {
    const list = bodyEntries({ body: "hood", bodies: ["king", "collector", "vendor", "boutique"] });
    const owned = list.filter((b) => b.group === "owned");
    expect(owned.map((b) => b.id)).toEqual(["king", "collector", "vendor", "boutique"]);
    expect(owned.every((b) => b.price === 0 && !b.current && b.tier === "legend")).toBe(true);
    expect(list.some((b) => b.id === "suit" || b.id === "reaper")).toBe(false);
    expect(list[owned.length].id).toBe("hood");
  });

  it("지금 입은 프리미엄 외형은 소장 기록에 빠져 있어도 목록에 「지금」으로", () => {
    const list = bodyEntries({ body: "suit", bodies: [] });
    expect(list[0]).toMatchObject({ id: "suit", group: "owned", current: true, price: 0 });
  });

  it("운영자 외형은 운영자 계정에만", () => {
    expect(bodyEntries({ body: "hood" }).some((b) => b.id === "reaper")).toBe(false);
    expect(bodyEntries({ body: "reaper", staff: true }).find((b) => b.id === "reaper")).toMatchObject({ group: "staff", current: true });
  });

  it("모르는 몸이면 후드 유령이 지금 몸", () => {
    expect(bodyEntries({ body: null }).find((b) => b.current)?.id).toBe("hood");
  });
});
