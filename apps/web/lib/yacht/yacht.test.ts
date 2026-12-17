import { nanoid } from "nanoid";
import { HOMES_ZONES, parseHomesMsg } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { YACHT_DESIGN_LIST, YACHT_DESIGNS, YACHT_DESIGN_DYE, YACHT_TIERS as ART_TIERS, yachtArt } from "@/game/sea/yacht/yachtArt";
import { applyPickDye, applySpecialDye } from "../dye/service";
import { DyePickSchema } from "../dye/schemas";
import { env } from "../env";
import { getAccounts, getGifts } from "../store";
import { kstDay } from "../store/accounts";
import {
  MARINA_BERTH_COUNT,
  YACHT_DESIGN_COLORS,
  YACHT_DESIGN_IDS,
  YACHT_DESIGN_INFO,
  YACHT_FURNITURE_CAP,
  YACHT_MOVE_COOLDOWN_MS,
  YACHT_TIERS,
  yachtBuyPrice,
  yachtDesignFee,
  yachtDyeTarget,
  yachtMoveBase,
  yachtMoveFee,
  yachtValue,
} from "./catalog";
import { deliverYachtReclaim, sweepYachtReclaim } from "./reclaim";
import { YachtBuySchema, YachtMoveSchema, YachtNameSchema, YachtUpgradeSchema } from "./schemas";
import {
  buyYacht,
  changeYachtDesign,
  getYachtStore,
  marina,
  moveYacht,
  myYacht,
  renameYacht,
  resetYachtDye,
  saveYachtDeck,
  upgradeYacht,
  yachtIdFor,
  yachtOwnerKey,
} from "./service";
import { MemoryYachtStore } from "./store";

// 12/9 요트 1차 (정박): 값표·그림 맞춤 · 분양(12/10 채널마다 한 척·두 번째 배 10배·같은 칸 경쟁) · 단계 · 디자인 · 이름 · 칸 옮기기(50%·7일) · 스스로 철거 없음(12/10) · 휴면(100%) · 염색권

describe("요트 값표 (기획서 확정값)", () => {
  it("단계 값 50,000 → +100,000 → +200,000, 탑승·낚시 자리 3/5/7, 칸 8", () => {
    expect([1, 2, 3].map((t) => YACHT_TIERS[t as 1].price)).toEqual([50_000, 100_000, 200_000]);
    expect([1, 2, 3].map((t) => yachtValue(t as 1))).toEqual([50_000, 150_000, 350_000]);
    expect([1, 2, 3].map((t) => [YACHT_TIERS[t as 1].riders, YACHT_TIERS[t as 1].seats])).toEqual([
      [3, 3],
      [5, 5],
      [7, 7],
    ]);
    // 12/13 마리나 7·8번 — 채널당 8칸 (9번은 자리만)
    expect(MARINA_BERTH_COUNT).toBe(8);
    expect(yachtMoveFee(350_000)).toBe(175_000);
    expect(yachtMoveFee(50_000)).toBe(25_000);
    expect([1, 2, 3].map((t) => yachtDesignFee(t as 1))).toEqual([5_000, 15_000, 35_000]);
    // 12/10 두 번째 배부터 분양가 10배 · 이전비는 보통 규칙 (10배 몫은 빼고)
    expect([0, 1, 2].map(yachtBuyPrice)).toEqual([50_000, 500_000, 500_000]);
    expect(yachtMoveFee(yachtMoveBase(500_000, 1))).toBe(25_000);
    expect(yachtMoveFee(yachtMoveBase(800_000, 3))).toBe(175_000);
    expect(yachtMoveFee(yachtMoveBase(150_000, 2))).toBe(75_000);
  });

  it("디자인 5종 이름·단계 이름·기본색·가구 상한·낚시 자리 수가 그림(yachtArt)과 같다", () => {
    expect([...YACHT_DESIGN_IDS]).toEqual(YACHT_DESIGN_LIST.filter((d) => d !== "sail"));
    for (const d of YACHT_DESIGN_IDS) {
      expect(YACHT_DESIGN_INFO[d].name).toBe(YACHT_DESIGNS[d].name);
      expect([...YACHT_DESIGN_INFO[d].tierNames]).toEqual(YACHT_DESIGNS[d].tierNames);
      const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
      expect(YACHT_DESIGN_COLORS[d]).toEqual({ hull: hex(YACHT_DESIGN_DYE[d].hull), accent: hex(YACHT_DESIGN_DYE[d].accent) });
      for (const t of [1, 2, 3] as const) {
        const a = yachtArt(t, { design: d });
        expect(a.deckGrid?.cap, `${d} ${t}단계 가구`).toBe(YACHT_FURNITURE_CAP[d][t]);
        expect(a.seats.length, `${d} ${t}단계 낚시 자리`).toBe(YACHT_TIERS[t].seats);
        expect(ART_TIERS[t].riders).toBe(YACHT_TIERS[t].riders);
      }
    }
    // 기획서 예: 3단계 런어바웃 7개 · 카타마란 28개
    expect(YACHT_FURNITURE_CAP.runabout[3]).toBe(7);
    expect(YACHT_FURNITURE_CAP.catamaran[3]).toBe(28);
  });

  it("마리나 바뀜 알림은 집 바뀜(homes) 경로 그대로 — zone marina", () => {
    expect(parseHomesMsg({ zone: "marina", v: 5 })).toEqual({ t: "homes", zone: "marina", v: 5 });
    expect(HOMES_ZONES).toContain("marina");
  });

  it("요청 검증: 칸 1~8 (12/13), 디자인 5종, 배 이름 10자·금칙어", () => {
    expect(YachtBuySchema.safeParse({ ch: 1, berth: 6, design: "party" }).success).toBe(true);
    expect(YachtBuySchema.safeParse({ ch: 1, berth: 8, design: "party" }).success).toBe(true);
    // 12/16 9번 요트 칸은 없다 (옛 자리는 쪽배 칸 11~14) — 쪽배 칸 번호는 요청 모양으로는 받고 서비스가 요트·쪽배를 가른다
    expect(YachtBuySchema.safeParse({ ch: 1, berth: 9, design: "party" }).success).toBe(false);
    // 12/10 지금 채널이 꼭 있어야 (칸 옮기기는 옮길 배 채널 from까지)
    expect(YachtUpgradeSchema.safeParse({ to: 2 }).success).toBe(false);
    expect(YachtUpgradeSchema.safeParse({ ch: 3, to: 2 }).success).toBe(true);
    expect(YachtMoveSchema.safeParse({ ch: 2, berth: 1 }).success).toBe(false);
    expect(YachtMoveSchema.safeParse({ from: 1, ch: 2, berth: 1 }).success).toBe(true);
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: yachtDyeTarget("hull", 4), color: "#112233" }).success).toBe(true);
    expect(YachtBuySchema.safeParse({ ch: 1, berth: 1, design: "sail" }).success).toBe(false);
    expect(YachtNameSchema.parse({ ch: 1, name: "  달빛   호 " }).name).toBe("달빛 호");
    expect(YachtNameSchema.safeParse({ ch: 1, name: "열한글자배이름입니다요" }).success).toBe(false);
    expect(YachtNameSchema.safeParse({ ch: 1, name: "운영자호" }).success).toBe(false);
    expect(YachtNameSchema.safeParse({ ch: 1, name: "시발호" }).success).toBe(false);
    expect(YachtNameSchema.parse({ ch: 1, name: "" }).name).toBe("");
    // 기존 염색권 요청이 요트 대상을 받는다
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "yacht:hull", color: "#112233" }).success).toBe(true);
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "yacht:deck", color: "#112233" }).success).toBe(false);
  });
});

describe.skipIf(!!env.redis())("요트 서버 흐름 (메모리)", () => {
  const accounts = getAccounts();
  const T = Date.now();
  async function account(pts: number, items: Record<string, number> = {}): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: `선장${id.slice(0, 4)}`, color: "#9fc5a8", body: "hood" }, T - 60_000);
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
  let chSeq = 0;
  const nextCh = () => (chSeq++ % 10) + 1;

  it("분양: 50,000P · 한 계정 한 척 · 같은 칸 동시 분양은 하나만 (진 쪽은 그대로 돌려받는다)", async () => {
    const store = new MemoryYachtStore();
    const ch = nextCh();
    const a = await account(60_000);
    const b = await account(60_000);
    const r = await Promise.allSettled([buyYacht(store, a, { ch, berth: 4, design: "catamaran" }), buyYacht(store, b, { ch, berth: 4, design: "party" })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const lost = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ code: "BERTH_TAKEN" });
    expect([await points(a), await points(b)].sort()).toEqual([10_000, 60_000]);
    const winner = r[0].status === "fulfilled" ? a : b;
    await expect(buyYacht(store, winner, { ch, berth: 5, design: "modern" })).rejects.toMatchObject({ code: "ALREADY_OWNED" });
    const m = await marina(store, ch);
    // 12/13 10번 = 운영자 어업지도단속선 (늘 있다)
    expect(m.yachts.map((y) => [y.berth, y.tier])).toEqual([[4, 1], [10, 1]]);
    expect(JSON.stringify(m)).not.toContain(winner);
    const mine = await myYacht(store, winner, ch);
    expect(mine.yacht).toMatchObject({ ch, berth: 4, tier: 1, hull: null });
    expect(mine.prices).toMatchObject({ buy: 50_000, buyExtra: false, upgrade: { to: 2, price: 100_000 }, design: 5_000, move: { fee: 25_000, readyAt: 0 } });
    expect(mine.prices).not.toHaveProperty("demolish");
    // 포인트가 모자라면 요트도 칸도 그대로
    const poor = await account(49_999);
    await expect(buyYacht(store, poor, { ch, berth: 6, design: "modern" })).rejects.toMatchObject({ code: "NOT_ENOUGH_POINTS" });
    expect((await store.marina(ch)).length).toBe(1);
  });

  it("단계·디자인·이름: 바로 다음 단계만, 디자인 바꾸기는 10% (가구가 상한을 넘으면 먼저 치우기), 이름 금칙어", async () => {
    const store = new MemoryYachtStore();
    const ch = nextCh();
    const a = await account(400_000);
    await buyYacht(store, a, { ch, berth: 1, design: "catamaran", name: "갈매기호" });
    await expect(upgradeYacht(store, a, null, 3)).rejects.toMatchObject({ code: "BAD_TIER" });
    await upgradeYacht(store, a, null, 2);
    const r = await upgradeYacht(store, a, null, 3);
    expect(r.yacht?.tier).toBe(3);
    expect(r.paid).toBe(350_000);
    expect(r.points).toBe(50_000);
    await expect(upgradeYacht(store, a, null, 3)).rejects.toMatchObject({ code: "MAX_TIER" });
    // 카타마란 3단계 가구 28 → 런어바웃 3단계는 7까지
    const deck = Array.from({ length: 9 }, (_, i) => ({ u: `u${i}`, i: "yf_palm", x: i, y: 0, r: 0 }));
    await saveYachtDeck(store, a, null, deck);
    await expect(changeYachtDesign(store, a, null, "runabout")).rejects.toMatchObject({ code: "DECK_FULL" });
    expect(await points(a)).toBe(50_000);
    await saveYachtDeck(store, a, null, deck.slice(0, 3));
    const d = await changeYachtDesign(store, a, null, "runabout");
    expect(d.yacht).toMatchObject({ design: "runabout", tier: 3, name: "갈매기호", deck: [] });
    expect(d.points).toBe(50_000 - 35_000);
    await expect(changeYachtDesign(store, a, null, "runabout")).rejects.toMatchObject({ code: "NO_CHANGE" });
    await expect(saveYachtDeck(store, a, null, deck)).rejects.toMatchObject({ code: "DECK_FULL" });
    const n = await renameYacht(store, a, null, "새벽호");
    expect(n.renamed).toBe(true);
    expect(n.res.yacht?.name).toBe("새벽호");
    expect((await renameYacht(store, a, null, "새벽호")).renamed).toBe(false);
  });

  it("칸 옮기기: 같은 채널 안 빈 칸만, 이전비 = 낸 값의 50%, 7일에 한 번, 요트 그대로 (이전비는 낸 값에 안 더함)", async () => {
    const store = new MemoryYachtStore();
    const ch = nextCh();
    const ch2 = nextCh();
    const a = await account(400_000);
    const b = await account(60_000);
    await buyYacht(store, a, { ch, berth: 2, design: "trawler", name: "탐사호" });
    await upgradeYacht(store, a, null, 2);
    await buyYacht(store, b, { ch, berth: 3, design: "modern" });
    await expect(moveYacht(store, a, null, ch, 3)).rejects.toMatchObject({ code: "BERTH_TAKEN" });
    await expect(moveYacht(store, a, null, ch, 2)).rejects.toMatchObject({ code: "SAME_BERTH" });
    const p0 = await points(a);
    // 12/10 다른 채널로는 거절 (포인트 그대로)
    await expect(moveYacht(store, a, null, ch2, 1)).rejects.toMatchObject({ code: "OTHER_CHANNEL" });
    expect(await points(a)).toBe(p0);
    const now = Date.now();
    const r = await moveYacht(store, a, null, ch, 5, now);
    expect(r.paid).toBe(75_000);
    expect(await points(a)).toBe(p0 - 75_000);
    expect(r.from).toEqual({ ch, berth: 2 });
    expect(r.res.yacht).toMatchObject({ ch, berth: 5, tier: 2, design: "trawler", name: "탐사호" });
    expect(r.res.paid).toBe(150_000);
    expect(r.res.prices.move?.readyAt).toBe(now + YACHT_MOVE_COOLDOWN_MS);
    expect((await store.marina(ch)).map((y) => y.berth)).toEqual([3, 5]);
    // 7일 안에는 다시 못 옮기고 포인트도 그대로
    const p1 = await points(a);
    await expect(moveYacht(store, a, null, ch, 1, now + 3 * 86_400_000)).rejects.toMatchObject({ code: "MOVE_COOLDOWN" });
    expect(await points(a)).toBe(p1);
    // 7일 뒤 같은 채널 다른 빈 칸으로 · 다른 채널은 7일 뒤에도 거절
    await expect(moveYacht(store, a, null, ch2, 1, now + YACHT_MOVE_COOLDOWN_MS)).rejects.toMatchObject({ code: "OTHER_CHANNEL" });
    const r2 = await moveYacht(store, a, null, ch, 1, now + YACHT_MOVE_COOLDOWN_MS);
    expect(r2.res.yacht).toMatchObject({ ch, berth: 1 });
    expect((await store.marina(ch)).map((y) => y.berth)).toEqual([1, 3]);
    expect((await store.marina(ch2)).length).toBe(0);
    expect(await points(a)).toBe(p1 - 75_000);
  });
  it("12/10 칸 옮기기: 배가 여러 척이어도 그 배의 채널 안에서만 (다른 채널은 내 배가 있든 없든 거절, 포인트 그대로). 두 번째 배 이전비는 보통 규칙", async () => {
    const store = new MemoryYachtStore();
    const ch1 = nextCh();
    const ch2 = nextCh();
    const ch3 = nextCh();
    const a = await account(700_000);
    const b = await account(60_000);
    await buyYacht(store, a, { ch: ch1, berth: 1, design: "modern" });
    await buyYacht(store, a, { ch: ch2, berth: 1, design: "trawler" });
    await buyYacht(store, b, { ch: ch1, berth: 2, design: "modern" });
    const p0 = await points(a);
    await expect(moveYacht(store, a, ch2, ch1, 3)).rejects.toMatchObject({ code: "OTHER_CHANNEL" });
    await expect(moveYacht(store, a, ch2, ch3, 2)).rejects.toMatchObject({ code: "OTHER_CHANNEL" });
    expect(await points(a)).toBe(p0);
    // 남의 배 칸은 BERTH_TAKEN, 같은 채널 안 빈 칸은 됨 — 이전비 25,000 (낸 값 500,000의 50%가 아니라 보통 1단계 값 기준)
    await expect(moveYacht(store, a, ch1, ch1, 2)).rejects.toMatchObject({ code: "BERTH_TAKEN" });
    const now = Date.now();
    const m1 = await moveYacht(store, a, ch2, ch2, 5, now);
    expect(m1.paid).toBe(25_000);
    expect(m1.res.yacht).toMatchObject({ ch: ch2, berth: 5, design: "trawler" });
    expect(m1.res.paid).toBe(500_000);
    expect((await store.mine(a)).map((y) => y.ch).sort()).toEqual([ch1, ch2].sort());
    expect((await store.marina(ch3)).length).toBe(0);
  });

  it("12/10 휴면: 주인 접속 기준이라 여러 척이 같이 빠지고, 배마다 낸 값 100% (두 번째 배는 500,000P 그대로)", async () => {
    const store = new MemoryYachtStore();
    const ch1 = nextCh();
    const ch2 = nextCh();
    const a = await account(800_000);
    const b = await account(60_000);
    await buyYacht(store, a, { ch: ch1, berth: 3, design: "modern" });
    await buyYacht(store, a, { ch: ch2, berth: 3, design: "party" });
    await upgradeYacht(store, a, ch2, 2);
    await buyYacht(store, b, { ch: ch1, berth: 4, design: "modern" });
    const now = Date.now() + 8 * 86_400_000;
    await accounts.visit(b, now - 3600_000, true);
    const rep = await sweepYachtReclaim(store, now, { force: true, since: 0 });
    expect(rep.reclaimed.map((x) => x.points).sort((x, y) => x - y)).toEqual([50_000, 600_000]);
    expect(await store.mine(a)).toEqual([]);
    expect((await store.marina(ch1)).map((y) => y.berth)).toEqual([4]);
    const notice = await deliverYachtReclaim(store, a, now);
    expect(notice).toContain("2척");
    expect(notice).toContain("650,000P");
    const gifts = (await getGifts().inbox(a, 0, now)).filter((g) => g.from === "마리나 사무소");
    expect(gifts.map((g) => g.points).sort((x, y) => x - y)).toEqual([50_000, 600_000]);
    expect(await store.pendingReclaims(yachtOwnerKey(a))).toEqual([]);
    // 돌아와서 다시 사면 첫 배 값
    expect((await myYacht(store, a, ch2)).prices.buy).toBe(50_000);
  });

  it("12/10 염색권: 대상에 채널이 붙으면 그 채널의 내 배만 칠한다", async () => {
    const store = getYachtStore();
    const ch1 = 9;
    const ch2 = 10;
    for (const c of [ch1, ch2]) for (const y of await store.marina(c)) if (y.berth === 6) await store.remove(y.id);
    const a = await account(600_000, { q_dye_pick: 2 });
    await buyYacht(store, a, { ch: ch1, berth: 6, design: "modern" });
    await buyYacht(store, a, { ch: ch2, berth: 6, design: "modern" });
    await applyPickDye(a, "q_dye_pick", yachtDyeTarget("hull", ch2), "#336699");
    expect((await myYacht(store, a, ch2)).yacht?.hull).toBe("#336699");
    expect((await myYacht(store, a, ch1)).yacht?.hull).toBeNull();
    // 배가 없는 채널 대상이면 염색권을 쓰지 않고 거절
    await expect(applyPickDye(a, "q_dye_pick", yachtDyeTarget("hull", 3), "#112233")).rejects.toMatchObject({ code: "NOT_DYEABLE" });
    expect((await getAccounts().get(a, kstDay(), Date.now())).inventory.q_dye_pick).toBe(1);
    for (const y of await store.mine(a)) await store.remove(y.id);
  });
});
