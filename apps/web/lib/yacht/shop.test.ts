import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { yachtArt } from "@/game/sea/yacht/yachtArt";
import { env } from "../env";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { MemoryYachtBagStore } from "./bag";
import { YACHT_DESIGN_IDS, YACHT_FURNITURE_CAP } from "./catalog";
import { YACHT_DECK_CELLS } from "./deckCells";
import {
  checkDeck,
  cleanGear,
  deckCap,
  deckCellMap,
  deckFootprint,
  deckStrays,
  gearOf,
  yachtListed,
  yachtOnSale,
  yachtOwned,
  yachtSeasonOn,
  YACHT_FURN_MAX,
} from "./gear";
import { applyPickDye, applySpecialDye } from "../dye/service";
import { DyePickSchema } from "../dye/schemas";
import { getYachtBagStore } from "./bag";
import { yachtDyeChOf, yachtFurnDyeTarget, yachtFurnDyeU } from "./catalog";
import { buyYacht, getYachtStore, upgradeYacht, yachtOwnerKey } from "./service";
import { YACHT_SHOP, yachtShopRow } from "./shopCatalog";
import { YachtDeckSchema, YachtGearSchema } from "./shopSchemas";
import { buyYachtItem, equipYachtGear, resetYachtFurnDye, saveYachtDeckChecked, yachtShopStatus } from "./shopService";
import { MemoryYachtStore } from "./store";
import type { DeckPlaced } from "./types";

// 12/9 선박용품점 · 요트 보관함 · 갑판 자유 배치 (칸·겹침·상한·단계·보관함) · 장착 · 계절 한정

const KST = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 3); // 한국 정오
const DEC = KST(2026, 12, 10);
const JAN = KST(2027, 1, 10);
const JUL = KST(2027, 7, 10);

describe("선박용품점 목록 규칙", () => {
  it("값은 3.5배 기준(2,100P 이상), 가구 30·깃발 12·무늬 12, id는 겹치지 않는다", () => {
    expect(new Set(YACHT_SHOP.map((r) => r.id)).size).toBe(YACHT_SHOP.length);
    for (const r of YACHT_SHOP) if (r.source === "shop" && r.kind !== "paint") expect(r.price, r.id).toBeGreaterThanOrEqual(2100);
    expect(YACHT_SHOP.filter((r) => r.kind === "furniture")).toHaveLength(30);
    expect(YACHT_SHOP.filter((r) => r.kind === "flag")).toHaveLength(12);
    expect(YACHT_SHOP.filter((r) => r.kind === "decal")).toHaveLength(12);
  });

  it("드롭 한정은 안 팔고, 계절 한정은 그 철에만 (크리스마스 12월 · 겨울 12~2월, 한국 시간)", () => {
    const tree = yachtShopRow("yf_xmastree")!;
    const snowman = yachtShopRow("yf_snowman")!;
    const gold = yachtShopRow("yf_trophy_gold")!;
    expect([yachtOnSale(tree, DEC), yachtOnSale(tree, JAN), yachtOnSale(tree, JUL)]).toEqual([true, false, false]);
    expect([yachtOnSale(snowman, DEC), yachtOnSale(snowman, JAN), yachtOnSale(snowman, JUL)]).toEqual([true, true, false]);
    expect(yachtOnSale(gold, DEC)).toBe(false);
    // 12월 1일 0시 5분(한국) = 11월 30일 15시 5분(UTC) — 한국 날짜로 판정
    expect(yachtSeasonOn("christmas", Date.UTC(2026, 10, 30, 15, 5))).toBe(true);
    expect(yachtSeasonOn("christmas", Date.UTC(2026, 10, 30, 14, 55))).toBe(false);
    // 목록: 드롭·철 지난 계절은 가졌을 때만 보인다, 기본은 늘
    expect(yachtListed(gold, DEC, 0)).toBe(false);
    expect(yachtListed(gold, DEC, 1)).toBe(true);
    expect(yachtListed(tree, JUL, 0)).toBe(false);
    expect(yachtListed(tree, JUL, 1)).toBe(true);
    expect(yachtListed(yachtShopRow("yg_moon")!, JUL, 0)).toBe(true);
  });

  it("기본 장착은 free 것, 무늬는 없음 · 모르는 장착 값은 버린다", () => {
    expect(gearOf(undefined, "flag")).toBe("yg_moon");
    expect(gearOf({}, "decal")).toBeNull();
    expect(cleanGear({ flag: "yg_pirate", decal: "yg_pirate", plate: "nope", horn: "yh_basic", x: 1 })).toEqual({ flag: "yg_pirate" });
    expect(yachtOwned({}, "yg_moon")).toBe(1);
    expect(yachtOwned({ yg_pirate: 1 }, "yg_pirate")).toBe(1);
    expect(yachtOwned({}, "nope")).toBe(0);
  });
});

describe("갑판 칸표", () => {
  it("lib 칸표가 그림(yachtArt deckGrid)의 막히지 않은 칸·상한과 같다", () => {
    for (const d of YACHT_DESIGN_IDS)
      for (const t of [1, 2, 3] as const) {
        const g = yachtArt(t, { design: d }).deckGrid!;
        const free = g.cells.filter((c) => !c.blocked);
        const m = deckCellMap(d, t);
        expect(m.size, `${d}${t}`).toBe(free.length);
        for (const c of free) expect(m.get(`${c.c}.${c.r}`), `${d}${t} ${c.c}.${c.r}`).toBe(c.lift);
        // 막힌 칸(낚시 자리·키·통로·타는 곳·계단)은 칸표에 없다
        for (const c of g.cells.filter((x) => x.blocked)) expect(m.has(`${c.c}.${c.r}`), `${d}${t} 막힌 칸 ${c.why}`).toBe(false);
        expect(deckCap(d, t)).toBe(g.cap);
        expect(YACHT_DECK_CELLS[d][t].cap).toBe(YACHT_FURNITURE_CAP[d][t]);
      }
  });

  it("차지 칸: 1칸 가구 2×1, 2칸 가구 앞·뒤 4×1 · 옆 2×2, 1방향은 돌지 않는다", () => {
    expect(deckFootprint(yachtShopRow("yf_parasol")!, 0)).toEqual({ w: 2, h: 1 });
    expect(deckFootprint(yachtShopRow("yf_sofa")!, 0)).toEqual({ w: 4, h: 1 });
    expect(deckFootprint(yachtShopRow("yf_sofa")!, 1)).toEqual({ w: 2, h: 2 });
    expect(deckFootprint(yachtShopRow("yf_sofa")!, 2)).toEqual({ w: 4, h: 1 });
    expect(deckFootprint(yachtShopRow("yf_mat")!, 0)).toEqual({ w: 4, h: 1 });
  });
});

/** 그 요트에서 가구 하나를 놓을 수 있는 첫 자리 */
function firstSpot(design: (typeof YACHT_DESIGN_IDS)[number], tier: 1 | 2 | 3, id: string, r = 0, deck: DeckPlaced[] = [], lift?: number): { x: number; y: number } | null {
  const m = deckCellMap(design, tier);
  for (const [k, l] of m) {
    if (lift !== undefined && l !== lift) continue;
    const [x, y] = k.split(".").map(Number);
    const p = { u: "zz", i: id, x, y, r };
    if (!checkDeck(design, tier, [...deck, p], { [id]: 99, ...Object.fromEntries(deck.map((q) => [q.i, 99])) })) return { x, y };
  }
  return null;
}

describe("갑판 배치 검사 (checkDeck)", () => {
  const bag = { yf_parasol: 3, yf_sofa: 2, yf_jacuzzi: 1, yf_palm: 30 };
  it("빈 칸엔 놓이고, 막힌 칸·배 밖·겹침·층 걸치기는 안 된다", () => {
    const s = firstSpot("modern", 2, "yf_parasol")!;
    expect(s).not.toBeNull();
    const a: DeckPlaced = { u: "a1", i: "yf_parasol", x: s.x, y: s.y, r: 0 };
    expect(checkDeck("modern", 2, [a], bag)).toBeNull();
    // 겹침 (같은 자리 · 반 칸 걸침)
    expect(checkDeck("modern", 2, [a, { ...a, u: "a2" }], bag)?.code).toBe("BAD_SPOT");
    expect(checkDeck("modern", 2, [a, { ...a, u: "a2", x: s.x + 1 }], bag)?.message).toContain("겹쳐요");
    // 배 밖
    expect(checkDeck("modern", 2, [{ ...a, x: 70, y: 30 }], bag)?.code).toBe("BAD_SPOT");
    // 막힌 칸 (낚시 자리·키·통로·타는 곳) — 그림의 막힌 칸마다
    const g = yachtArt(2, { design: "modern" }).deckGrid!;
    for (const c of g.cells.filter((x) => x.blocked)) expect(checkDeck("modern", 2, [{ ...a, x: c.c, y: c.r }], bag), `${c.why}`).not.toBeNull();
    // 윗층(lift 15)과 갑판 사이에 걸치기: 윗층 칸 왼쪽 끝 바로 왼쪽이 갑판 칸이면 안 된다
    const m = deckCellMap("modern", 2);
    for (const [k, l] of m) {
      if (!l) continue;
      const [x, y] = k.split(".").map(Number);
      if (m.get(`${x - 1}.${y}`) === 0) expect(checkDeck("modern", 2, [{ ...a, x: x - 1, y }], bag)?.message).toContain("걸쳐");
    }
  });

  it("윗층 칸(lift)에도 놓을 수 있다", () => {
    const up = firstSpot("modern", 2, "yf_parasol", 0, [], 15);
    expect(up).not.toBeNull();
  });

  it("상한(디자인×단계)·가진 개수·4방향 아닌 가구 돌리기·단계 모자람을 막는다", () => {
    // 상한 (런어바웃 2단계 상한 6)
    const cap = YACHT_FURNITURE_CAP.runabout[2];
    const full: DeckPlaced[] = [];
    for (let i = 0; i < cap; i++) {
      const s = firstSpot("runabout", 2, "yf_palm", 0, full);
      if (s) full.push({ u: `f${i}`, i: "yf_palm", x: s.x, y: s.y, r: 0 });
    }
    expect(checkDeck("runabout", 2, full, bag)).toBeNull();
    expect(checkDeck("runabout", 2, [...full, ...Array.from({ length: cap + 1 - full.length }, (_, i) => ({ u: `p9${i}`, i: "yf_palm", x: 0, y: 0, r: 0 }))], bag)?.code).toBe("DECK_FULL");
    // 가진 개수보다 많이 (런어바웃 2단계 — 상한 6)
    const deck: DeckPlaced[] = [];
    for (let i = 0; i < 2; i++) {
      const s = firstSpot("runabout", 2, "yf_palm", 0, deck);
      if (s) deck.push({ u: `p${i}`, i: "yf_palm", x: s.x, y: s.y, r: 0 });
    }
    expect(deck.length).toBe(2);
    expect(checkDeck("runabout", 2, deck, bag)).toBeNull();
    expect(checkDeck("runabout", 2, deck, { yf_palm: 1 })?.code).toBe("NOT_OWNED");
    // 1방향 가구(야자 화분)는 r 0만
    expect(checkDeck("runabout", 2, [{ ...deck[0], r: 1 }], bag)?.code).toBe("BAD_SPOT");
    // 자쿠지 2단계부터
    const j1 = firstSpot("catamaran", 3, "yf_jacuzzi")!;
    expect(checkDeck("catamaran", 1, [{ u: "j", i: "yf_jacuzzi", x: j1.x, y: j1.y, r: 0 }], bag)?.message).toMatch(/2단계/);
    // 가구가 아닌 것·배치 id 겹침
    expect(checkDeck("modern", 2, [{ u: "f", i: "yg_pirate", x: 1, y: 4, r: 0 }], { yg_pirate: 1 })?.code).toBe("INVALID_INPUT");
    expect(checkDeck("runabout", 2, [deck[0], { ...deck[1], u: deck[0].u }], bag)?.code).toBe("INVALID_INPUT");
  });

  it("옆으로 돌린 2칸 가구는 2×2칸을 차지한다", () => {
    const s = firstSpot("catamaran", 3, "yf_sofa", 1)!;
    expect(s).not.toBeNull();
    const sofa = { u: "s1", i: "yf_sofa", x: s.x, y: s.y, r: 1 };
    expect(checkDeck("catamaran", 3, [sofa], bag)).toBeNull();
    // 아래 칸(y+1)에 파라솔을 겹치면 안 된다
    expect(checkDeck("catamaran", 3, [sofa, { u: "p1", i: "yf_parasol", x: s.x, y: s.y + 1, r: 0 }], bag)?.message).toContain("겹쳐요");
  });

  it("단계·디자인이 바뀌어 자리를 잃은 가구를 찾는다 (deckStrays)", () => {
    const s = firstSpot("catamaran", 3, "yf_parasol")!;
    const deck = [{ u: "q1", i: "yf_parasol", x: s.x, y: s.y, r: 0 }];
    expect(deckStrays("catamaran", 3, deck).size).toBe(0);
    expect(deckStrays("runabout", 1, [{ ...deck[0], x: 60, y: 30 }]).has("q1")).toBe(true);
  });

  it("요청 검증 (zod): 칸 범위·배치 id·끼울 곳", () => {
    expect(YachtDeckSchema.safeParse({ ch: 1, deck: [{ u: "ab12", i: "yf_palm", x: 3, y: 4, r: 0 }], base: 1 }).success).toBe(true);
    expect(YachtDeckSchema.safeParse({ ch: 1, deck: [{ u: "AB!", i: "yf_palm", x: 3, y: 4, r: 0 }] }).success).toBe(false);
    expect(YachtDeckSchema.safeParse({ ch: 1, deck: [{ u: "ab", i: "yf_palm", x: 3, y: 4, r: 4 }] }).success).toBe(false);
    expect(YachtGearSchema.safeParse({ ch: 1, slot: "flag", itemId: null }).success).toBe(true);
    expect(YachtGearSchema.safeParse({ ch: 1, slot: "furniture", itemId: "yf_palm" }).success).toBe(false);
    // 12/10 채널마다 한 척 — 지금 채널(ch)이 꼭 있어야
    expect(YachtGearSchema.safeParse({ slot: "flag", itemId: null }).success).toBe(false);
    expect(YachtDeckSchema.safeParse({ deck: [] }).success).toBe(false);
  });
});

describe.skipIf(!!env.redis())("선박용품점 서버 흐름 (메모리)", () => {
  const accounts = getAccounts();
  const T = Date.now();
  async function account(pts: number): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: `선장${id.slice(0, 4)}`, color: "#9fc5a8", body: "hood" }, T - 60_000);
    const now = (await accounts.get(id, kstDay(), Date.now())).points;
    await accounts.adjustPoints(id, pts - now);
    return id;
  }
  const points = async (id: string) => (await accounts.get(id, kstDay(), Date.now())).points;
  let chSeq = 0;

  it("요트가 없으면 구경만 (사기·끼우기·저장 409 NO_YACHT)", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(100_000);
    const st = await yachtShopStatus(store, bags, a, null, DEC);
    expect(st.yacht).toBeNull();
    expect(st.onSale).toContain("yf_xmastree");
    await expect(buyYachtItem(store, bags, a, null, "yf_parasol", DEC)).rejects.toMatchObject({ code: "NO_YACHT" });
    await expect(equipYachtGear(store, bags, a, null, "flag", null, DEC)).rejects.toMatchObject({ code: "NO_YACHT" });
    expect(await points(a)).toBe(100_000);
  });

  it("사기 → 보관함 +1 · 값만큼 빠짐 · 드롭·기본·철 지난 계절·도장은 거절 · 장식 칸은 한 번만", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(200_000);
    await buyYacht(store, a, { ch: (chSeq++ % 10) + 1, berth: 1, design: "catamaran" });
    const p0 = await points(a);
    const r = await buyYachtItem(store, bags, a, null, "yf_parasol", DEC);
    expect(r.got).toBe("yf_parasol");
    expect(r.bag.yf_parasol).toBe(1);
    expect(r.points).toBe(p0 - 3200);
    expect(await points(a)).toBe(p0 - 3200);
    await buyYachtItem(store, bags, a, null, "yf_parasol", DEC);
    expect((await bags.get(yachtOwnerKey(a))).yf_parasol).toBe(2);
    await expect(buyYachtItem(store, bags, a, null, "yf_trophy_gold", DEC)).rejects.toMatchObject({ code: "NOT_FOR_SALE" });
    await expect(buyYachtItem(store, bags, a, null, "yg_moon", DEC)).rejects.toMatchObject({ code: "ALREADY_OWNED" });
    await expect(buyYachtItem(store, bags, a, null, "yf_xmastree", JUL)).rejects.toMatchObject({ code: "NOT_FOR_SALE" });
    await expect(buyYachtItem(store, bags, a, null, "yp_reset", DEC)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await buyYachtItem(store, bags, a, null, "yf_xmastree", DEC);
    await buyYachtItem(store, bags, a, null, "yg_pirate", DEC);
    const p1 = await points(a);
    await expect(buyYachtItem(store, bags, a, null, "yg_pirate", DEC)).rejects.toMatchObject({ code: "MAX_OWNED" });
    expect(await points(a)).toBe(p1);
  });

  it("가구는 종류마다 10개까지 (넘으면 돈을 쓰지 않는다)", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(200_000);
    await buyYacht(store, a, { ch: (chSeq++ % 10) + 1, berth: 2, design: "modern" });
    for (let i = 0; i < YACHT_FURN_MAX; i++) await buyYachtItem(store, bags, a, null, "yf_palm", DEC);
    const p = await points(a);
    await expect(buyYachtItem(store, bags, a, null, "yf_palm", DEC)).rejects.toMatchObject({ code: "MAX_OWNED" });
    expect(await points(a)).toBe(p);
  });

  it("포인트가 모자라면 보관함이 늘지 않는다", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(51_000);
    await buyYacht(store, a, { ch: (chSeq++ % 10) + 1, berth: 3, design: "modern" });
    await expect(buyYachtItem(store, bags, a, null, "yf_jacuzzi", DEC)).rejects.toBeTruthy();
    expect((await bags.get(yachtOwnerKey(a))).yf_jacuzzi).toBeUndefined();
  });

  it("끼우기: 가진 것만, 기본으로 되돌리기·무늬 벗기, 요트 기록(PublicYacht.gear)에 남는다", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(200_000);
    await buyYacht(store, a, { ch: (chSeq++ % 10) + 1, berth: 4, design: "party" });
    await expect(equipYachtGear(store, bags, a, null, "flag", "yg_pirate", DEC)).rejects.toMatchObject({ code: "NOT_OWNED" });
    await expect(equipYachtGear(store, bags, a, null, "flag", "yd_wave", DEC)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await buyYachtItem(store, bags, a, null, "yg_pirate", DEC);
    await buyYachtItem(store, bags, a, null, "yd_flame", DEC);
    await equipYachtGear(store, bags, a, null, "flag", "yg_pirate", DEC);
    const r = await equipYachtGear(store, bags, a, null, "decal", "yd_flame", DEC);
    expect(r.yacht?.gear).toEqual({ flag: "yg_pirate", decal: "yd_flame" });
    expect((await store.marina(r.yacht!.ch))[0].gear).toEqual({ flag: "yg_pirate", decal: "yd_flame" });
    const back = await equipYachtGear(store, bags, a, null, "flag", null, DEC);
    expect(back.yacht?.gear).toEqual({ decal: "yd_flame" });
    const off = await equipYachtGear(store, bags, a, null, "decal", null, DEC);
    expect(off.yacht?.gear ?? {}).toEqual({});
    // 기본 것은 사지 않아도 끼운다
    expect((await equipYachtGear(store, bags, a, null, "horn", "yh_basic", DEC)).yacht?.gear ?? {}).toEqual({});
  });

  it("갑판 저장: 보관함 개수·칸·상한 검사 뒤 저장, 단계를 올리면 상한이 늘어난다", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(400_000);
    // 모던 1단계 (상한 5)
    const cap1 = YACHT_FURNITURE_CAP.modern[1];
    await buyYacht(store, a, { ch: (chSeq++ % 10) + 1, berth: 5, design: "modern" });
    for (let i = 0; i < cap1 + 2; i++) await buyYachtItem(store, bags, a, null, "yf_palm", DEC);
    const deck: DeckPlaced[] = [];
    for (let i = 0; i < 2; i++) {
      const s = firstSpot("modern", 1, "yf_palm", 0, deck)!;
      deck.push({ u: `k${i}`, i: "yf_palm", x: s.x, y: s.y, r: 0 });
    }
    const ok = await saveYachtDeckChecked(store, bags, a, null, deck, undefined, DEC);
    expect(ok.yacht?.deck).toHaveLength(2);
    // 안 가진 가구
    await expect(saveYachtDeckChecked(store, bags, a, null, [{ ...deck[0], i: "yf_sofa" }], undefined, DEC)).rejects.toMatchObject({ code: "NOT_OWNED" });
    // 막힌 칸
    const blocked = yachtArt(1, { design: "modern" }).deckGrid!.cells.find((c) => c.blocked)!;
    await expect(saveYachtDeckChecked(store, bags, a, null, [{ ...deck[0], x: blocked.c, y: blocked.r }], undefined, DEC)).rejects.toMatchObject({ code: "BAD_SPOT" });
    // 상한을 넘기면 DECK_FULL
    const over = [...deck, ...Array.from({ length: cap1 - 1 }, (_, i) => ({ u: `k9${i}`, i: "yf_palm", x: 0, y: 0, r: 0 }))];
    await expect(saveYachtDeckChecked(store, bags, a, null, over, undefined, DEC)).rejects.toMatchObject({ code: "DECK_FULL" });
    // 동시 저장 (읽은 updatedAt이 낡음) → 409
    await expect(saveYachtDeckChecked(store, bags, a, null, deck, 1, DEC)).rejects.toMatchObject({ code: "CONFLICT" });
    // 2단계로 올리면 상한이 늘어난다 (1단계 상한보다 하나 더 놓인다)
    await upgradeYacht(store, a, null, 2);
    const d2: DeckPlaced[] = [];
    for (let i = 0; i < 3; i++) {
      const s = firstSpot("modern", 2, "yf_palm", 0, d2)!;
      d2.push({ u: `m${i}`, i: "yf_palm", x: s.x, y: s.y, r: 0 });
    }
    expect((await saveYachtDeckChecked(store, bags, a, null, d2, undefined, DEC)).yacht?.deck).toHaveLength(3);
  });

  it("12/10 채널마다 한 척: 보관함은 계정 공용(산 것은 한 번), 끼우기는 배마다, 가구 하나는 한 배에만 (다른 배에 놓인 건 away)", async () => {
    const store = new MemoryYachtStore();
    const bags = new MemoryYachtBagStore();
    const a = await account(1_000_000);
    const ch1 = (chSeq++ % 10) + 1;
    const ch2 = (chSeq++ % 10) + 1;
    await buyYacht(store, a, { ch: ch1, berth: 1, design: "modern" });
    await buyYacht(store, a, { ch: ch2, berth: 1, design: "modern" });
    // 한 번 산 깃발을 두 배에 따로 끼운다 (배마다 장착)
    await buyYachtItem(store, bags, a, ch1, "yg_pirate", DEC);
    expect((await equipYachtGear(store, bags, a, ch1, "flag", "yg_pirate", DEC)).yacht?.gear).toEqual({ flag: "yg_pirate" });
    const two = await yachtShopStatus(store, bags, a, ch2, DEC);
    expect(two.yacht?.ch).toBe(ch2);
    expect(two.yacht?.gear ?? {}).toEqual({});
    expect(two.bag.yg_pirate).toBe(1);
    expect((await equipYachtGear(store, bags, a, ch2, "flag", "yg_pirate", DEC)).yacht?.gear).toEqual({ flag: "yg_pirate" });
    await equipYachtGear(store, bags, a, ch1, "flag", null, DEC);
    expect((await yachtShopStatus(store, bags, a, ch1, DEC)).yacht?.gear ?? {}).toEqual({});
    expect((await yachtShopStatus(store, bags, a, ch2, DEC)).yacht?.gear).toEqual({ flag: "yg_pirate" });
    // 야자 화분 1개: 1번 배에 놓으면 2번 배엔 못 놓는다 (away), 1번 배에서 빼면 놓인다
    await buyYachtItem(store, bags, a, ch2, "yf_palm", DEC);
    const s = firstSpot("modern", 1, "yf_palm")!;
    const palm = [{ u: "p1", i: "yf_palm", x: s.x, y: s.y, r: 0 }];
    await saveYachtDeckChecked(store, bags, a, ch1, palm, undefined, DEC);
    const st2 = await yachtShopStatus(store, bags, a, ch2, DEC);
    expect(st2.away).toEqual({ yf_palm: 1 });
    await expect(saveYachtDeckChecked(store, bags, a, ch2, palm, undefined, DEC)).rejects.toMatchObject({ code: "NOT_OWNED" });
    await saveYachtDeckChecked(store, bags, a, ch1, [], undefined, DEC);
    expect((await saveYachtDeckChecked(store, bags, a, ch2, palm, undefined, DEC)).yacht?.deck).toHaveLength(1);
    // 배가 없는 채널: 사기는 되고(보관함 공용) 끼우기·갑판은 409
    const ch3 = (chSeq++ % 10) + 1;
    const st3 = await yachtShopStatus(store, bags, a, ch3, DEC);
    expect(st3).toMatchObject({ yacht: null, owns: true });
    await buyYachtItem(store, bags, a, ch3, "yf_parasol", DEC);
    await expect(equipYachtGear(store, bags, a, ch3, "flag", "yg_pirate", DEC)).rejects.toMatchObject({ code: "NO_YACHT" });
    await expect(saveYachtDeckChecked(store, bags, a, ch3, [], undefined, DEC)).rejects.toMatchObject({ code: "NO_YACHT" });
  });
});

describe.skipIf(!!env.redis())("갑판 가구 천 염색 (기존 염색권 체계)", () => {
  const accounts = getAccounts();
  async function account(pts: number, items: Record<string, number>): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: `선장${id.slice(0, 4)}`, color: "#9fc5a8", body: "hood" }, Date.now() - 60_000);
    for (const [itemId, n] of Object.entries(items))
      for (let i = 0; i < n; i++) {
        await accounts.adjustPoints(id, 10);
        await accounts.buy(id, itemId, 10);
      }
    const now = (await accounts.get(id, kstDay(), Date.now())).points;
    await accounts.adjustPoints(id, pts - now);
    return id;
  }
  const points = async (id: string) => (await accounts.get(id, kstDay(), Date.now())).points;

  it("대상 이름 yachtf:{u} · 요청 검증", () => {
    expect(yachtFurnDyeTarget("ab12")).toBe("yachtf:ab12");
    expect(yachtFurnDyeU("yachtf:ab12")).toBe("ab12");
    expect(yachtFurnDyeU("yachtf:AB!")).toBeNull();
    // 12/10 채널이 붙은 대상 (그 채널의 내 배 가구)
    expect(yachtFurnDyeTarget("ab12", 3)).toBe("yachtf:ab12:3");
    expect(yachtFurnDyeU("yachtf:ab12:3")).toBe("ab12");
    expect(yachtDyeChOf("yachtf:ab12:3")).toBe(3);
    expect(yachtDyeChOf("yachtf:ab12")).toBeNull();
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "yachtf:ab12:3", color: "#112233" }).success).toBe(true);
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "yachtf:ab12", color: "#112233" }).success).toBe(true);
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "yachtf:", color: "#112233" }).success).toBe(false);
  });

  it("놓인 천 가구만 칠한다 → 그 배치에 색이 남고, 갑판 저장으로는 못 바꾼다, 되돌리기 150P", async () => {
    const store = getYachtStore();
    const bags = getYachtBagStore();
    const a = await account(200_000, { q_dye_pick: 3, q_dye_special: 1 });
    let berth = 0;
    for (let ch = 1; ch <= 10 && !berth; ch++)
      for (let b = 1; b <= 12 && !berth; b++) {
        try {
          await buyYacht(store, a, { ch, berth: b, design: "catamaran" });
          berth = b;
        } catch {
          /* 찬 칸 */
        }
      }
    expect(berth).toBeGreaterThan(0);
    await buyYachtItem(store, bags, a, null, "yf_sofa", DEC);
    await buyYachtItem(store, bags, a, null, "yf_palm", DEC);
    const s1 = firstSpot("catamaran", 1, "yf_sofa")!;
    const s2 = firstSpot("catamaran", 1, "yf_palm", 0, [{ u: "sofa1", i: "yf_sofa", x: s1.x, y: s1.y, r: 0 }])!;
    // 놓기 전엔 염색권을 쓰지 않는다
    await expect(applyPickDye(a, "q_dye_pick", "yachtf:sofa1", "#336699")).rejects.toMatchObject({ code: "NOT_DYEABLE" });
    expect((await accounts.get(a, kstDay(), Date.now())).inventory.q_dye_pick).toBe(3);
    const deck = [
      { u: "sofa1", i: "yf_sofa", x: s1.x, y: s1.y, r: 0 },
      { u: "palm1", i: "yf_palm", x: s2.x, y: s2.y, r: 0 },
    ];
    await saveYachtDeckChecked(store, bags, a, null, deck, undefined, DEC);
    // 천이 없는 가구(야자 화분)는 거절
    await expect(applyPickDye(a, "q_dye_pick", "yachtf:palm1", "#336699")).rejects.toMatchObject({ code: "NOT_DYEABLE" });
    const r = await applyPickDye(a, "q_dye_pick", "yachtf:sofa1", "#336699");
    expect(r).toMatchObject({ color: "#336699", part: "yachtf:sofa1" });
    expect(r.me.dye ?? {}).toEqual({});
    expect((await accounts.get(a, kstDay(), Date.now())).inventory.q_dye_pick).toBe(2);
    let y = (await yachtShopStatus(store, bags, a, null, DEC)).yacht!;
    expect(y.deck.find((p) => p.u === "sofa1")?.c).toBe("#336699");
    // 특수색도 같은 길
    await applySpecialDye(a, "q_dye_special", "yachtf:sofa1", "g");
    y = (await yachtShopStatus(store, bags, a, null, DEC)).yacht!;
    expect(y.deck.find((p) => p.u === "sofa1")?.c).toMatch(/~g$/);
    const painted = y.deck.find((p) => p.u === "sofa1")!.c;
    // 갑판 저장의 c는 무시: 옮겨도 칠한 색은 그대로, 남의 색을 써 넣어도 안 바뀐다
    const moved = await saveYachtDeckChecked(store, bags, a, null, [{ ...deck[0], c: "#ff0000" }, { ...deck[1], c: "#00ff00" }], undefined, DEC);
    expect(moved.yacht!.deck.find((p) => p.u === "sofa1")?.c).toBe(painted);
    expect(moved.yacht!.deck.find((p) => p.u === "palm1")?.c).toBeUndefined();
    // 되돌리기 150P · 이미 기본색이면 거절 (포인트 그대로)
    const p0 = await points(a);
    const back = await resetYachtFurnDye(store, bags, a, null, "sofa1", DEC);
    expect(back.yacht!.deck.find((p) => p.u === "sofa1")?.c).toBeUndefined();
    expect(await points(a)).toBe(p0 - 150);
    await expect(resetYachtFurnDye(store, bags, a, null, "sofa1", DEC)).rejects.toMatchObject({ code: "NO_CHANGE" });
    expect(await points(a)).toBe(p0 - 150);
  });
});
