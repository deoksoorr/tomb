import { nanoid } from "nanoid";
import { PERMANENT_UNTIL } from "@tomb/protocol";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { getAccounts } from "./index";
import { kstDay } from "./accounts";
import { RedisStaff } from "./staff";
import { Redis } from "@upstash/redis";
import { DYE_SELECT_LEVEL_KEEP_MS, DYE_SELECT_LOCK_MS } from "../dye/rules";
import { K } from "./keys";
import { getStyleStore, RedisStyle, styleKey, type DyeSession } from "./style";

// 46·25·30번 Lua 계약: 실제 Redis(일회용 DB)에서만 (메모리 쪽은 lib/dye/dye.test.ts)
const conn = env.redis();

describe.skipIf(!conn)("꾸미기 저장소 (실제 Redis)", () => {
  const accounts = getAccounts();
  const style = getStyleStore(accounts);

  async function account(points: number, items: Record<string, number> = {}): Promise<string> {
    const id = nanoid();
    await accounts.enter(id, { name: "검수", color: "#9fc5a8", body: "hood" }, Date.now());
    await accounts.adjustPoints(id, points);
    for (const [itemId, n] of Object.entries(items))
      for (let i = 0; i < n; i++) {
        await accounts.adjustPoints(id, 1000);
        await accounts.buy(id, itemId, 1000);
      }
    return id;
  }
  const session = (seed: string): DyeSession => ({ seed, tier: 1, part: "body", itemId: "dye_basic", startedAt: 1, endsAt: 60_001 });

  it("판 열기·이어서·끝내기는 한 번만", async () => {
    expect(style).toBeInstanceOf(RedisStyle);
    const id = await account(0, { dye_basic: 1 });
    expect((await style.begin(id, "dye_basic", session("seedA1")))?.resumed).toBe(false);
    expect((await style.begin(id, "dye_basic", session("seedB2")))?.session.seed).toBe("seedA1");
    expect(await style.finish(id, "seedB2", "#112233")).toBe(false);
    expect(await style.finish(id, "seedA1", "#112233")).toBe(true);
    expect(await style.finish(id, "seedA1", "#445566")).toBe(false);
    expect(await style.get(id)).toEqual({ dye: { body: "#112233" }, items: {}, session: null, bodies: [] });
    expect(await style.begin(id, "dye_basic", session("seedC3"))).toBeNull();
  });

  // 12/14 실서버: 무작위 염색권(형광 등)으로 요트 선체·띠·갑판 가구를 칠하면 「이미 끝난 염색이에요」 — 대상에 ':'가 있어 Lua가 판을 못 읽었다
  it("요트·갑판 가구 대상(':' 포함)도 판을 끝내 그 칸에 칠한다", async () => {
    const raw = new Redis({ url: conn!.url, token: conn!.token });
    for (const part of ["yacht:hull:3", "yacht:accent", "yachtf:ab12:3"]) {
      const id = await account(0, { dye_neon: 1 });
      const s: DyeSession = { seed: "seedY1", tier: 6, part, slot: 0, itemId: "dye_neon", startedAt: 1, endsAt: 60_001 };
      expect((await style.begin(id, "dye_neon", s))?.resumed).toBe(false);
      expect(await style.finish(id, "seedY1", "#39ff14~n"), part).toBe(true);
      expect((await style.get(id)).session).toBeNull();
      // 칠한 색은 그 칸에 남는다 (요트 기록은 lib/dye/service changed → syncYachtDye가 따로 남긴다)
      expect(await raw.hget(styleKey(id), `i:${part}:0`)).toBe("#39ff14~n");
    }
  });

  it("되돌리기·외형 바꾸기는 포인트와 한 번에", async () => {
    const id = await account(60);
    expect(await style.reset(id, "head", 50, "shop:t", Date.now())).toBe("same");
    await style.finish(id, "x", "#000000");
    const now = Date.now();
    const unlock = { price: 40, reason: "shop:외형 선택권(t)" };
    expect(await style.reshape(id, "hood", now)).toBe("same");
    // 처음 6종끼리는 무료
    expect(await style.reshape(id, "cat", now)).toBe("ok");
    expect(await style.reshape(id, "suit", now, { price: 100, reason: "shop:t" })).toBe("insufficient");
    expect(await style.reshape(id, "suit", now, unlock)).toBe("unlocked");
    // 소장한 프리미엄은 기본 외형과 오가도 무료 (다시 선택권 값을 받지 않는다)
    expect(await style.reshape(id, "hood", now)).toBe("ok");
    expect(await style.reshape(id, "suit", now, unlock)).toBe("ok");
    const a = await accounts.get(id, kstDay(), now);
    expect(a.body).toBe("suit");
    expect(a.points).toBe(20);
    expect((await style.get(id)).bodies).toEqual(["suit"]);
  });

  it("영구 꾸미기: 입은 하루권은 그대로 영구로, 이미 영구·가방 이용권은 거절", async () => {
    const id = await account(2000);
    const now = Date.now();
    await accounts.buy(id, "hat_crown", 120);
    await accounts.equip(id, "hat_crown", "head", now + 86_400_000, now);
    expect(await style.buyPermanent(id, "hat_crown", "head", 840, PERMANENT_UNTIL, "shop:t", now)).toBe("ok");
    expect(await style.buyPermanent(id, "hat_crown", "head", 840, PERMANENT_UNTIL, "shop:t", now)).toBe("owned");
    expect((await accounts.get(id, kstDay(), now)).equipped.find((e) => e.itemId === "hat_crown")?.until).toBe(PERMANENT_UNTIL);
    await accounts.buy(id, "hat_halo", 40);
    expect(await style.buyPermanent(id, "hat_halo", "head", 280, PERMANENT_UNTIL, "shop:t", now)).toBe("ticket");
    expect(await style.buyPermanent(id, "pet_ghost", "pet", 99_999, PERMANENT_UNTIL, "shop:t", now)).toBe("insufficient");
  });

  it("운영자 전용 꾸미기 채우기: 빠진 것만 영구로, 입은 것은 그 자리에서 영구로, 없는 계정은 -1", async () => {
    const staff = new RedisStaff(conn!);
    const id = await account(0);
    const now = Date.now();
    await accounts.adjustPoints(id, 1000);
    await accounts.buy(id, "hat_crown", 120);
    await accounts.equip(id, "hat_crown", "head", now + 86_400_000, now);
    const items = [
      { itemId: "hat_crown", slot: "head" },
      { itemId: "staff_robe", slot: "back" },
    ];
    expect(await staff.grant(accounts, id, items, PERMANENT_UNTIL)).toBe(2);
    expect(await staff.grant(accounts, id, items, PERMANENT_UNTIL)).toBe(0);
    const a = await accounts.get(id, kstDay(), now);
    expect(a.equipped.find((e) => e.itemId === "hat_crown")?.until).toBe(PERMANENT_UNTIL);
    expect(a.stash.find((e) => e.itemId === "staff_robe")?.until).toBe(PERMANENT_UNTIL);
    expect(await staff.grant(accounts, nanoid(), items, PERMANENT_UNTIL)).toBe(-1);
  });

  it("11/22 색 칸 고르기 + 연타 잠금이 Lua 한 번에: 5번까지 되고 6번째 10분, 단계 상승·상한, 단계 키가 지워지면 처음으로, 키는 TTL", async () => {
    const raw = new Redis({ url: conn!.url, token: conn!.token });
    const id = await account(0);
    await raw.hset(styleKey(id), { "i:wr_shirt:0": "#112233", "i:wr_shirt:1": "#223344" });
    const MIN = 60_000;
    let t = Date.now();
    const sel = (k: number, at = t) => style.selectItemColor(id, "wr_shirt", k, at);
    expect(await sel(2)).toEqual({ r: "empty" });
    for (const k of [0, 1, -1, 1]) expect(await sel(k)).toEqual({ r: "ok" });
    expect((await style.get(id)).items.wr_shirt.sel).toBe(1);
    expect(await sel(0)).toEqual({ r: "locked", waitMs: 10 * MIN });
    // 잠긴 요청은 칸을 바꾸지 않는다
    expect((await style.get(id)).items.wr_shirt.sel).toBe(1);
    expect(await sel(0, t + 4 * MIN)).toEqual({ r: "locked", waitMs: 6 * MIN });
    // 키는 모두 TTL (잠금 = 단계 길이, 단계 = 길이 + 24시간, 횟수 키는 잠그며 지운다)
    const ttl = async (k: string) => Number(await raw.pttl(k));
    expect(await ttl(K.dyeSelLock(id))).toBeGreaterThan(10 * MIN - 5_000);
    expect(await ttl(K.dyeSelLock(id))).toBeLessThanOrEqual(10 * MIN);
    expect(await ttl(K.dyeSelLv(id))).toBeGreaterThan(10 * MIN + DYE_SELECT_LEVEL_KEEP_MS - 5_000);
    expect(await raw.exists(K.dyeSelN(id))).toBe(0);
    // 풀린 뒤(시계를 민다 — 잠금 키는 남아 있어도 끝 시각이 지났다) 다시 연타 → 30분 → 1시간 → 3시간 → 24시간 → 24시간
    const waits: number[] = [];
    for (let i = 0; i < 5; i++) {
      t += 25 * 3_600_000;
      for (let j = 0; j < 5; j++) expect(await sel(j % 2, t + j)).toEqual({ r: "ok" });
      const r = await sel(0, t + 5);
      waits.push(r.r === "locked" ? r.waitMs : 0);
    }
    expect(waits).toEqual([...DYE_SELECT_LOCK_MS.slice(1), DYE_SELECT_LOCK_MS[4]]);
    // 단계 키가 TTL로 사라지면(마지막 잠금 끝 + 24시간) 처음 단계
    await raw.del(K.dyeSelLv(id));
    t += 25 * 3_600_000;
    for (let j = 0; j < 5; j++) await sel(0, t + j);
    expect(await sel(0, t + 5)).toEqual({ r: "locked", waitMs: 10 * MIN });
    // 다른 계정은 그대로
    const other = await account(0);
    expect(await style.selectItemColor(other, "wr_shirt", -1, t)).toEqual({ r: "ok" });
  });
});
