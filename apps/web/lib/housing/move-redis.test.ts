import { CAMP_LOTS, caravanDesignOf } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { afterEach, describe, expect, it } from "vitest";
import { env } from "../env";
import { MOVE_COOLDOWN_MS } from "./catalog";
import { getHouseStore } from "./service";
import type { RedisHouseStore } from "./store-redis";
import type { MoveInput } from "./store";

// 12/9 이사 Lua 계약 (실제 Redis — npm run test:redis): 옛 칸 비우기 + 새 칸 넣기 한 번에, 자리 그대로·종류 같음·7일 지남·새 칸 빔일 때만

const conn = env.redis();
const forest = CAMP_LOTS.filter((l) => l.grade === "forest").map((l) => l.lot);
const falls = CAMP_LOTS.find((l) => l.grade === "falls")!.lot;
const pension = CAMP_LOTS.find((l) => l.kind === "pension")!.lot;

describe.skipIf(!conn)("이사 Lua (실제 Redis)", () => {
  const store = getHouseStore() as RedisHouseStore;
  const made: string[] = [];
  afterEach(async () => {
    for (const id of made.splice(0)) await store.remove(id);
  });
  const mk = async (lot: number, ch: number, zone?: "camp") => {
    const id = nanoid(12);
    made.push(id);
    const r = await store.create({
      id,
      owner: `acct-${id}`,
      name: "집",
      intro: "",
      ownerName: "주인",
      tier: "small",
      ch,
      lot,
      now: Date.now(),
      paid: 9_000,
      ...(zone ? { zone, camp: { kind: "caravan" as const, yard: 1 as const } } : {}),
    });
    expect(r).toEqual({ lot });
    return id;
  };
  const mv = (id: string, m: Partial<MoveInput> & Pick<MoveInput, "fromCh" | "fromLot" | "ch" | "lot">) =>
    store.move(id, { now: Date.now(), cooldownMs: MOVE_COOLDOWN_MS, paidAdd: 0, ...m });

  it("마을: 다른 채널 빈 번지로 — 옛 색인 칸은 비고 새 색인에, 배치·이름 그대로. 같은 자리 다시 = changed", async () => {
    const id = await mk(11, 6);
    expect(await mv(id, { fromCh: 6, fromLot: 11, ch: 7, lot: 12 })).toBe("ok");
    expect(await store.village(6)).toEqual([]);
    expect((await store.village(7)).map((h) => [h.id, h.lot, h.name])).toEqual([[id, 12, "집"]]);
    expect(await mv(id, { fromCh: 6, fromLot: 11, ch: 6, lot: 13 })).toBe("changed");
    expect((await store.brief([id]))[0]?.movedAt).toBeGreaterThan(0);
  });

  it("새 칸에 다른 집 = taken (아무것도 안 바뀐다), 7일 안 = cooldown, 종류가 다름 = kind", async () => {
    const a = await mk(forest[0], 8, "camp");
    const b = await mk(forest[1], 8, "camp");
    expect(await mv(a, { fromCh: 8, fromLot: forest[0], ch: 8, lot: forest[1], kind: "caravan" })).toBe("taken");
    expect((await store.get(a))?.lot).toBe(forest[0]);
    expect(await mv(a, { fromCh: 8, fromLot: forest[0], ch: 8, lot: pension, kind: "pension" })).toBe("kind");
    const design = caravanDesignOf(forest[0], undefined);
    expect(await mv(a, { fromCh: 8, fromLot: forest[0], ch: 8, lot: falls, kind: "caravan", paidAdd: 4_500, design })).toBe("ok");
    const h = (await store.get(a))!;
    expect(h).toMatchObject({ lot: falls, paid: 13_500, camp: { kind: "caravan", yard: 1, design } });
    expect(await mv(a, { fromCh: 8, fromLot: falls, ch: 8, lot: forest[2], kind: "caravan" })).toBe("cooldown");
    expect(await mv(a, { fromCh: 8, fromLot: falls, ch: 8, lot: forest[2], kind: "caravan", now: Date.now() + MOVE_COOLDOWN_MS + 1 })).toBe("ok");
    expect((await store.village(8, "camp")).map((x) => [x.id, x.lot])).toEqual(
      [
        [b, forest[1]],
        [a, forest[2]],
      ].sort((p, q) => (p[1] as number) - (q[1] as number)),
    );
  });

  it("동시에 두 집이 같은 빈 칸으로: 한 집만 ok", async () => {
    const a = await mk(14, 9);
    const b = await mk(15, 9);
    const r = await Promise.all([mv(a, { fromCh: 9, fromLot: 14, ch: 9, lot: 16 }), mv(b, { fromCh: 9, fromLot: 15, ch: 9, lot: 16 })]);
    expect(r.filter((x) => x === "ok")).toHaveLength(1);
    expect(r.filter((x) => x === "taken")).toHaveLength(1);
    const raw = await store.village(9);
    expect(raw.map((h) => h.lot).sort((x, y) => x - y)).toEqual(r[0] === "ok" ? [15, 16] : [14, 16]);
  });
});
