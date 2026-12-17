import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { parseYachtSeatId, type PeerWhere } from "@tomb/protocol";
import { env } from "../env";
import { getAccounts, getGifts } from "../store";
import { kstDay } from "../store/accounts";
import { yachtFishCut } from "../forage/yachtFish";
import { yachtBiteCutOf, yachtFishBonusText } from "./captain";
import { DINGHY_PRICE, dinghyDesignFee, dinghyDyeChOf, dinghyDyePartOf, dinghyDyeTarget, isYachtDyeTarget, yachtDyePartOf, YACHT_FURNITURE_CAP } from "./catalog";
import { DyePickSchema } from "../dye/schemas";
import { dyeTargetName } from "../dye/rules";
import { deliverYachtReclaim, sweepYachtReclaim } from "./reclaim";
import { yachtBoardGrant } from "./board";
import { YachtBuySchema } from "./schemas";
import { buyYacht, changeYachtDesign, dinghyIdFor, marina, moveYacht, myYacht, renameYacht, resetYachtDye, syncDinghyDye, upgradeYacht, yachtIdFor } from "./service";
import { MemoryYachtStore } from "./store";
import { DINGHY_YK, YK } from "./store-redis";

// 12/16 운영자 1인 쪽배: 요트와 저장소·배 id 따로 · 35,000P · 12/17 채널마다 한 척 · 요트 주인은 못 산다 · 쪽배 칸(11~18)끼리만 · 휴면 100% · 선장 보너스 없음

describe("쪽배 값표·저장 키", () => {
  it("35,000P · 디자인 바꾸기 3,500P · 가구 0 · 요트와 다른 Redis 키", () => {
    expect(DINGHY_PRICE).toBe(35_000);
    expect(dinghyDesignFee()).toBe(3_500);
    for (const d of ["skiff", "lograft", "sloop"] as const) expect(YACHT_FURNITURE_CAP[d][1]).toBe(0);
    expect(DINGHY_YK.meta("x")).not.toBe(YK.meta("x"));
    expect(DINGHY_YK.owner("a")).toBe("dinghies:owner:a");
    expect(DINGHY_YK.berths(3)).toBe("dinghies:berths:3");
    expect(YachtBuySchema.safeParse({ ch: 1, berth: 11, design: "skiff", kind: "dinghy" }).success).toBe(true);
    expect(YachtBuySchema.safeParse({ ch: 1, berth: 11, design: "skiff", kind: "yacht" }).success).toBe(false);
  });
});

describe("12/16 쪽배 염색 대상 (요트 대상과 따로)", () => {
  it("dinghy:hull·dinghy:accent — 요트 대상으로 읽히지 않고, 염색 창·염색권 검증은 배 대상으로 받는다", () => {
    expect(dinghyDyeTarget("hull", 3)).toBe("dinghy:hull:3");
    // 12/17 염색은 선체만 — 포인트 띠 대상은 거절
    expect(dinghyDyePartOf("dinghy:accent")).toBeNull();
    expect(dinghyDyePartOf("dinghy:accent:12")).toBeNull();
    expect(isYachtDyeTarget("dinghy:accent:3")).toBe(false);
    expect(dinghyDyeChOf("dinghy:hull:3")).toBe(3);
    expect(dinghyDyeChOf("dinghy:hull")).toBeNull();
    expect(dinghyDyePartOf("dinghy:hull:0")).toBeNull();
    expect(yachtDyePartOf("dinghy:hull:3")).toBeNull();
    expect(dyeTargetName("dinghy:accent:3")).toBe("쪽배 포인트 띠");
    expect(dinghyDyePartOf("yacht:hull:3")).toBeNull();
    expect(yachtDyePartOf("dinghy:hull")).toBeNull();
    expect(isYachtDyeTarget("dinghy:hull")).toBe(true);
    expect(dyeTargetName("dinghy:hull")).toBe("쪽배 선체");
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "dinghy:accent", color: "#112233" }).success).toBe(false);
    expect(DyePickSchema.safeParse({ itemId: "q_dye_pick", part: "dinghy:deck", color: "#112233" }).success).toBe(false);
  });
});

describe("선장 보너스 없음 (쪽배 칸 낚시 자리)", () => {
  it("쪽배 칸 자리 id는 요트 자리 id 규칙 · 혼자라 함께 낚시 없음 · 선장 보너스 0", () => {
    expect(parseYachtSeatId("f_y11_0")).toEqual({ berth: 11, i: 0 });
    expect(parseYachtSeatId("f_y14_7")).toEqual({ berth: 14, i: 7 });
    const w = { map: "sea", ch: 1, yacht: { b: 11, n: 1, sea: true, anc: true, os: 1 } } as unknown as PeerWhere;
    // 선장 판정이 false면 (쪽배 칸은 늘 false — yachtCaptainOf) 입질 줄임 없음
    expect(yachtFishCut("f_y11_7", w, false)).toBe(0);
    expect(yachtBiteCutOf(false, false, true)).toBe(0);
    expect(yachtFishBonusText({ own: false, n: 1, open: true })).toBe("");
  });
});

describe.skipIf(!!env.redis())("쪽배 서버 흐름 (메모리)", () => {
  const accounts = getAccounts();
  const T = Date.now();
  async function account(pts: number): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: `쪽${id.slice(0, 4)}`, color: "#9fc5a8", body: "hood" }, T - 60_000);
    const now = (await accounts.get(id, kstDay(), Date.now())).points;
    await accounts.adjustPoints(id, pts - now);
    return id;
  }
  const points = async (id: string) => (await accounts.get(id, kstDay(), Date.now())).points;

  it("분양 35,000P · 채널마다 한 척 (같은 채널은 거절) · 같은 칸 동시 분양은 하나만 · 쪽배 칸·디자인만", async () => {
    const store = new MemoryYachtStore("dinghy");
    const a = await account(100_000);
    const b = await account(100_000);
    await expect(buyYacht(store, a, { ch: 2, berth: 4, design: "skiff" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(buyYacht(store, a, { ch: 2, berth: 11, design: "modern" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const r = await Promise.allSettled([buyYacht(store, a, { ch: 2, berth: 12, design: "skiff" }), buyYacht(store, b, { ch: 2, berth: 12, design: "sloop" })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const winner = r[0].status === "fulfilled" ? a : b;
    const loser = winner === a ? b : a;
    expect(await points(winner)).toBe(65_000);
    expect(await points(loser)).toBe(100_000);
    // 12/17 채널마다 한 척: 같은 채널 두 번째는 거절 (포인트 그대로)
    await expect(buyYacht(store, winner, { ch: 2, berth: 13, design: "lograft" })).rejects.toMatchObject({ code: "ALREADY_OWNED" });
    expect(await points(winner)).toBe(65_000);
    const my = await myYacht(store, winner, 2);
    expect(my.yacht).toMatchObject({ ch: 2, berth: 12, tier: 1 });
    expect((await myYacht(store, winner, 7)).yacht).toBeNull();
    expect(my.prices).toMatchObject({ buy: 35_000, buyExtra: false, upgrade: null, design: 3_500 });
    await expect(upgradeYacht(store, winner, 2, 2)).rejects.toMatchObject({ code: "MAX_TIER" });
    // 12/16 염색: 쪽배 기록에만 남고, 기본색 되돌리기 150P
    await expect(resetYachtDye(store, winner, 2, "hull")).rejects.toMatchObject({ code: "NO_CHANGE" });
    expect(await syncDinghyDye(winner, "dinghy:hull:2", "#2e4a86", Date.now(), store)).toEqual({ ch: 2 });
    expect(await syncDinghyDye(winner, "dinghy:hull:3", "#2e4a86", Date.now(), store)).toBeNull();
    expect(await syncDinghyDye(winner, "yacht:hull:2", "#ffffff", Date.now(), store)).toBeNull();
    expect((await store.mine(winner))[0].hull).toBe("#2e4a86");
    const r2 = await resetYachtDye(store, winner, 2, "hull");
    expect(r2.yacht!.hull).toBeNull();
    expect(await points(winner)).toBe(65_000 - 150);
  });

  it("12/17 운영자: 같은 채널에 내 요트가 있을 때만 쪽배를 못 산다 (다른 채널 요트는 상관없음)", async () => {
    const yachts = new MemoryYachtStore();
    const dinghies = new MemoryYachtStore("dinghy");
    const a = await account(200_000);
    await buyYacht(yachts, a, { ch: 1, berth: 2, design: "party" });
    const p0 = await points(a);
    await expect(buyYacht(dinghies, a, { ch: 1, berth: 15, design: "skiff" }, Date.now(), yachts)).rejects.toMatchObject({ code: "YACHT_OWNER", message: "이 채널에 요트가 있으면 쪽배는 살 수 없어요." });
    expect(await points(a)).toBe(p0);
    expect(await dinghies.mine(a)).toEqual([]);
    const r = await buyYacht(dinghies, a, { ch: 3, berth: 15, design: "skiff" }, Date.now(), yachts);
    expect(r.yacht).toMatchObject({ ch: 3, berth: 15 });
    expect(await points(a)).toBe(p0 - 35_000);
  });

  it("12/17 운영자: 같은 채널에 내 쪽배가 있으면 요트를 못 산다 (다른 채널은 상관없음)", async () => {
    const yachts = new MemoryYachtStore();
    const dinghies = new MemoryYachtStore("dinghy");
    const a = await account(300_000);
    await buyYacht(dinghies, a, { ch: 2, berth: 11, design: "skiff" }, Date.now(), yachts);
    const p0 = await points(a);
    await expect(buyYacht(yachts, a, { ch: 2, berth: 3, design: "party" }, Date.now(), dinghies)).rejects.toMatchObject({ code: "DINGHY_OWNER", message: "이 채널에 쪽배가 있으면 요트는 살 수 없어요." });
    expect(await points(a)).toBe(p0);
    expect(await yachts.mine(a)).toEqual([]);
    const r = await buyYacht(yachts, a, { ch: 3, berth: 3, design: "party" }, Date.now(), dinghies);
    expect(r.yacht).toMatchObject({ ch: 3, berth: 3 });
  });

  it("12/17 칸 옮기기: 옮겨 갈 채널에 다른 종류의 내 배가 있으면 거절 (포인트 그대로)", async () => {
    const yachts = new MemoryYachtStore();
    const dinghies = new MemoryYachtStore("dinghy");
    const a = await account(300_000);
    // 12/17 전에 생긴 같은 채널 두 척
    await buyYacht(dinghies, a, { ch: 6, berth: 11, design: "skiff" }, Date.now(), new MemoryYachtStore());
    await buyYacht(yachts, a, { ch: 6, berth: 3, design: "party" }, Date.now(), new MemoryYachtStore("dinghy"));
    const p0 = await points(a);
    await expect(moveYacht(dinghies, a, 6, 6, 12, Date.now(), yachts)).rejects.toMatchObject({ code: "YACHT_OWNER" });
    await expect(moveYacht(yachts, a, 6, 6, 4, Date.now(), dinghies)).rejects.toMatchObject({ code: "DINGHY_OWNER" });
    expect(await points(a)).toBe(p0);
    expect((await dinghies.mine(a))[0]).toMatchObject({ berth: 11 });
    expect((await yachts.mine(a))[0]).toMatchObject({ berth: 3 });
  });

  it("저장소·배 id가 따로라 같은 채널 요트와 섞이지 않는다 (쪽배를 먼저 산 뒤 요트를 산 계정)", async () => {
    const yachts = new MemoryYachtStore();
    const dinghies = new MemoryYachtStore("dinghy");
    const a = await account(200_000);
    await buyYacht(dinghies, a, { ch: 4, berth: 11, design: "lograft" }, Date.now(), yachts);
    // 12/17부터 같은 채널 두 척은 못 사지만 그 전에 생긴 계정 (빈 쪽배 저장소로 검사를 지나게)
    await buyYacht(yachts, a, { ch: 4, berth: 6, design: "modern" }, Date.now(), new MemoryYachtStore("dinghy"));
    expect(dinghyIdFor(a, 4)).not.toBe(yachtIdFor(a, 4));
    expect((await yachts.mine(a)).map((y) => y.berth)).toEqual([6]);
    expect((await dinghies.mine(a)).map((y) => y.berth)).toEqual([11]);
    // 요트 창은 요트만, 쪽배 창은 쪽배만
    expect((await myYacht(yachts, a, 4)).yacht).toMatchObject({ berth: 6, design: "modern" });
    expect((await myYacht(dinghies, a, 4)).yacht).toMatchObject({ berth: 11, design: "lograft" });
    // 이름·디자인 바꾸기는 그 저장소의 배만
    await renameYacht(dinghies, a, 4, "작은배");
    await changeYachtDesign(dinghies, a, 4, "sloop");
    await expect(changeYachtDesign(dinghies, a, 4, "party")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await yachts.mine(a))[0]).toMatchObject({ name: "", design: "modern" });
    expect((await dinghies.mine(a))[0]).toMatchObject({ name: "작은배", design: "sloop" });
    // 마리나 응답: 요트 칸 + 쪽배 칸 (쪽배는 칸 11~14로)
    const m = await marina(yachts, 4, Date.now(), dinghies);
    expect(m.yachts.filter((y) => y.berth === 6 || y.berth === 11).map((y) => y.design).sort()).toEqual(["modern", "sloop"]);
    // 12/17 쪽배 칸 이름표용 주인 이름·배 이름도 응답에
    expect(m.yachts.find((y) => y.berth === 11)).toMatchObject({ ownerName: expect.any(String), name: "작은배" });
    expect(m.yachts.find((y) => y.berth === 11)?.ownerName).not.toBe("");
  });

  it("칸 옮기기: 같은 채널 쪽배 칸끼리만 (요트 칸 거절) · 이전비 50% · 7일에 한 번", async () => {
    const store = new MemoryYachtStore("dinghy");
    const a = await account(100_000);
    await buyYacht(store, a, { ch: 5, berth: 11, design: "skiff" });
    await expect(moveYacht(store, a, 5, 5, 4)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(moveYacht(store, a, 5, 5, 19)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(moveYacht(store, a, 5, 6, 12)).rejects.toMatchObject({ code: "OTHER_CHANNEL" });
    const now = Date.now();
    // 마리나 쪽배 칸 → 해변 계류장 칸도 같은 채널 쪽배 칸
    const r = await moveYacht(store, a, 5, 5, 17, now);
    expect(r.paid).toBe(17_500);
    expect(r.res.yacht).toMatchObject({ ch: 5, berth: 17 });
    await expect(moveYacht(store, a, 5, 5, 13, now + 1000)).rejects.toMatchObject({ code: "MOVE_COOLDOWN" });
  });

  it("12/17 채널마다 한 척: 다른 채널은 두 번째 배부터 분양가 10배로 또 사고, 창·칸 옮기기·염색·타기는 그 채널의 내 쪽배", async () => {
    const store = new MemoryYachtStore("dinghy");
    const a = await account(435_000);
    await buyYacht(store, a, { ch: 2, berth: 11, design: "skiff" });
    expect((await myYacht(store, a, 3)).prices).toMatchObject({ buy: 350_000, buyExtra: true });
    const r3 = await buyYacht(store, a, { ch: 3, berth: 12, design: "sloop" });
    expect(await points(a)).toBe(50_000);
    expect(r3.paid).toBe(350_000);
    expect(r3.yacht).toMatchObject({ ch: 3, berth: 12, design: "sloop" });
    expect(r3.fleet).toHaveLength(2);
    expect(r3.prices).toMatchObject({ buy: 350_000, buyExtra: true });
    // 칸 옮기기 이전비는 10배 몫을 빼고 보통 규칙 (35,000P의 50%)
    expect(r3.prices.move?.fee).toBe(17_500);
    expect((await myYacht(store, a, 2)).yacht).toMatchObject({ ch: 2, berth: 11, design: "skiff" });
    // 이름·칸 옮기기는 그 채널 배만
    await renameYacht(store, a, 3, "삼번배");
    const mv = await moveYacht(store, a, 2, 2, 13);
    expect(mv.res.yacht).toMatchObject({ ch: 2, berth: 13 });
    const mine = await store.mine(a);
    expect(mine.find((y) => y.ch === 2)).toMatchObject({ berth: 13, name: "" });
    expect(mine.find((y) => y.ch === 3)).toMatchObject({ berth: 12, name: "삼번배" });
    // 염색은 대상 채널의 배
    expect(await syncDinghyDye(a, "dinghy:hull:3", "#aa3322", Date.now(), store)).toEqual({ ch: 3 });
    expect((await store.mine(a)).find((y) => y.ch === 2)?.hull).toBeNull();
    expect(await syncDinghyDye(a, "dinghy:accent:3", "#aa3322", Date.now(), store)).toBeNull();
    // 타기 증서: 지금 채널의 내 쪽배
    const g = await yachtBoardGrant(a, (await myYacht(store, a, 3)).yacht, 3, Date.now(), true);
    expect(typeof g).toBe("string");
    await expect(yachtBoardGrant(a, (await myYacht(store, a, 5)).yacht, 5, Date.now(), true)).rejects.toMatchObject({ code: "NO_YACHT" });
  });

  it("휴면 7일: 칸에서 빼고 35,000P 100% 선물 (쪽배 쪽지)", async () => {
    const store = new MemoryYachtStore("dinghy");
    const a = await account(40_000);
    await buyYacht(store, a, { ch: 6, berth: 13, design: "skiff" });
    const now = Date.now() + 8 * 86_400_000;
    const rep = await sweepYachtReclaim(store, now, { force: true, since: 0 });
    expect(rep.reclaimed.map((x) => x.points)).toContain(35_000);
    expect(rep.reclaimed.find((x) => x.points === 35_000)?.label).toContain("쪽배 3번 칸");
    expect(await store.mine(a)).toEqual([]);
    const notice = await deliverYachtReclaim(store, a, now);
    expect(notice).toContain("쪽배");
    const gifts = (await getGifts().inbox(a, 0, now)).filter((g) => g.note.includes("쪽배"));
    expect(gifts.map((g) => g.points)).toEqual([35_000]);
  });
});
