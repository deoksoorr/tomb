import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearOwnerNames, forgetOwnerName, liveNames, liveOwnerStore, withLiveOwnerNames } from "./ownerNames";

describe("주인 이름은 지금 닉네임으로 (12/19)", () => {
  beforeEach(() => clearOwnerNames());

  it("저장된 옛 이름을 계정 이름으로 덮고, 이름 없는 계정(순찰선 등)은 그대로", async () => {
    const read = vi.fn(async (ids: string[]) => ids.map((id) => (id === "a" ? "새이름" : null)));
    const out = await withLiveOwnerNames([{ owner: "a", ownerName: "옛이름" }, { owner: "p", ownerName: "순찰선" }], read);
    expect(out.map((r) => r.ownerName)).toEqual(["새이름", "순찰선"]);
  });

  it("여러 명을 한 번에 읽고 같은 계정은 한 번만, 잠깐 기억한다", async () => {
    const read = vi.fn(async (ids: string[]) => ids.map((id) => `n_${id}`));
    await liveNames(["a", "b", "a"], 1_000, read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0][0]).toEqual(["a", "b"]);
    await liveNames(["a", "b"], 2_000, read);
    expect(read).toHaveBeenCalledTimes(1);
    forgetOwnerName("a");
    await liveNames(["a", "b"], 3_000, read);
    expect(read.mock.calls[1][0]).toEqual(["a"]);
  });

  it("읽기가 실패하면 저장된 이름 그대로", async () => {
    const out = await withLiveOwnerNames([{ owner: "a", ownerName: "옛이름" }], async () => {
      throw new Error("x");
    });
    expect(out[0].ownerName).toBe("옛이름");
  });

  it("감싼 저장소: 지정한 읽기만 바꾸고 나머지는 그대로", async () => {
    class S {
      rec = { owner: "zz_none", ownerName: "옛이름" };
      async get() {
        return this.rec;
      }
      async other() {
        return this.rec;
      }
    }
    const raw = new S();
    const s = liveOwnerStore(raw, ["get"]);
    expect(s).toBeInstanceOf(S);
    expect(liveOwnerStore(raw, ["get"])).toBe(s);
    expect(await s.other()).toBe(raw.rec);
  });
});
