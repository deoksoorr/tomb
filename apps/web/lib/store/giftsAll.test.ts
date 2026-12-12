import { Redis } from "@upstash/redis";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { env } from "../env";
import { MemoryAccounts } from "./accounts-memory";
import { RedisAccounts } from "./accounts-redis";
import { MemoryGifts, RedisGifts, GIFT_KEEP_MS, ticketFreeKey, type GiftBagDeps, type GiftRecord, type GiftStore } from "./gifts";
import { K } from "./keys";
import { MemoryStore } from "./memory";
import { MemoryStyle, styleKey } from "./style";
import { HOLDERS_KEY, MemoryTitleMarks, titleAnnKey } from "./titleMarks";
import { memQueueAll, queueOf } from "./giftQueue";
import { MemoryForageStore, lk as forageKeys } from "../forage/store";
import { MemoryQuestStore, questKey, type QuestMemDeps } from "../forage/quests/store";
import { MemoryGullStore, snackKey } from "../sea/gullStore";
import { MemoryRaft } from "../raft/store";
import { MemoryYachtBagStore, yachtBagKey } from "../yacht/bag";
import { yachtOwnerKey } from "../yacht/ownerKey";
import { YACHT_SHOP } from "../yacht/shopCatalog";
import { MemoryRpgStore, RedisRpgStore, rk, type RpgStore } from "../rpg/store";
import { GEAR } from "../rpg/catalog";
import { applyRpgGifts } from "../giftDeliver";
import { TITLES } from "../titles";
import { isGiftTitle } from "../giftKinds";
import { FURNITURE } from "../housing/catalog";
import { isGiftHouseItem } from "../giftKinds";

// 12/12 관리자 선물 「모든 아이템」 받기 계약: 외형·칭호·요트·도장·가방 넓히기·과자·무료 입장권은 받기 한 번에 그 칸으로,
// 집 가구·사냥 물건은 대기 칸으로 (사냥 물건은 takeGiftQueue가 캐릭터로 한 번만). 두 번 받기는 막고, 자리가 모자라면 아무것도 바꾸지 않는다.
// RedisGifts는 Redis 환경변수가 있을 때 같은 시나리오 (npm run test:redis — 버리는 컨테이너)

const T0 = 1_800_000_000_000;
const gift = (over: Partial<GiftRecord>): GiftRecord => ({
  id: `g-${nanoid(8)}`,
  from: "마을 관리인",
  note: "선물",
  points: 0,
  items: [],
  createdAt: T0,
  expiresAt: T0 + GIFT_KEEP_MS,
  target: "all",
  targetName: null,
  ...over,
});

const TITLE = TITLES.find((t) => isGiftTitle(t.id))!.id;
const YACHT_FURN = YACHT_SHOP.find((r) => r.kind === "furniture" && r.source === "shop")!.id;
const YACHT_FLAG = YACHT_SHOP.find((r) => r.kind === "flag" && r.source === "shop")!.id;
const HOUSE_ITEM = FURNITURE.find((f) => isGiftHouseItem(f.id) && !f.ext && !f.skin && !f.campOnly)!.id;
const GEAR_ID = GEAR[0].id;

type Probe = {
  bodies(a: string): Promise<string[]>;
  titles(a: string): Promise<string[]>;
  holders(id: string): Promise<number>;
  yacht(a: string, id: string): Promise<number>;
  stamps(a: string): Promise<number>;
  bagLv(a: string): Promise<number>;
  snack(a: string, k: string): Promise<number>;
  free(a: string, k: "raft" | "farm"): Promise<number>;
  houseQ(a: string): Promise<Record<string, number>>;
  rpgQ(a: string): Promise<Record<string, number>>;
  setBagLv(a: string, n: number): Promise<void>;
  setSnack(a: string, k: string, n: number): Promise<void>;
};
type Kit = { gifts: GiftStore; rpg: RpgStore; probe: Probe; cleanup(ids: string[], giftIds: string[]): Promise<void> };

function allContract(make: () => Kit) {
  it("모든 갈래 한 통: 동시에 두 번 눌러도 한 번만, 칸마다 들어가고 사냥 물건은 대기 칸에서 캐릭터로 한 번만", async () => {
    const { gifts, rpg, probe, cleanup } = make();
    const who = `t-${nanoid(10)}`;
    const g = gift({
      target: who,
      items: [
        { itemId: "body:otter", count: 1 },
        { itemId: `title:${TITLE}`, count: 1 },
        { itemId: `yacht:${YACHT_FURN}`, count: 3 },
        { itemId: "quest:stamp", count: 25 },
        { itemId: "forage:bag", count: 1 },
        { itemId: "snack:spicy", count: 4 },
        { itemId: "ticket:raft", count: 2 },
        { itemId: "ticket:farm", count: 1 },
        { itemId: `house:${HOUSE_ITEM}`, count: 2 },
        { itemId: `rpg:g:${GEAR_ID}`, count: 2 },
        { itemId: "rpg:p:p_coffee", count: 5 },
        { itemId: "rpg:m:m_doc", count: 30 },
        { itemId: "rpg:sg:012", count: 1 },
        { itemId: "deep:seal", count: 7 },
        { itemId: "deep:scale", count: 9 },
      ],
    });
    try {
      const holdersBefore = await probe.holders(TITLE);
      const s0 = await rpg.get(who);
      const gearBefore = s0.inv[GEAR_ID] ?? 0;
      await gifts.send(g);
      const results = await Promise.all([gifts.claim(who, g.id, T0 - 1, T0 + 5), gifts.claim(who, g.id, T0 - 1, T0 + 5)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.find((r) => !r.ok)).toEqual({ ok: false, reason: "done" });

      expect(await probe.bodies(who)).toEqual(["otter"]);
      expect(await probe.titles(who)).toContain(TITLE);
      expect(await probe.holders(TITLE)).toBe(holdersBefore + 1);
      expect(await probe.yacht(who, YACHT_FURN)).toBe(3);
      expect(await probe.stamps(who)).toBe(25);
      expect(await probe.bagLv(who)).toBe(1);
      expect(await probe.snack(who, "spicy")).toBe(4);
      expect(await probe.free(who, "raft")).toBe(2);
      expect(await probe.free(who, "farm")).toBe(1);
      expect(await probe.houseQ(who)).toEqual({ [HOUSE_ITEM]: 2 });
      expect(await probe.rpgQ(who)).toEqual({ [`g:${GEAR_ID}`]: 2, "p:p_coffee": 5, "m:m_doc": 30, "sg:012": 1, sl: 7, fs: 9 });

      // 대기 칸 → 캐릭터: 동시에 두 번 옮겨도 한 번만
      const takes = await Promise.all([rpg.takeGiftQueue(who, (s, q) => applyRpgGifts(s, q)), rpg.takeGiftQueue(who, (s, q) => applyRpgGifts(s, q))].map((p) => p.catch((): Record<string, number> => ({}))));
      const moved = takes.reduce((a, t) => a + Object.values(t).reduce((x, n) => x + n, 0), 0);
      expect(moved).toBe(2 + 5 + 30 + 1 + 7 + 9);
      const s = await rpg.get(who);
      expect(s.inv[GEAR_ID]).toBe(gearBefore + 2);
      expect(s.bought[GEAR_ID] ?? 0).toBe(0);
      expect(s.potions.p_coffee).toBe((s0.potions.p_coffee ?? 0) + 5);
      expect(s.mats?.doc).toBe((s0.mats?.doc ?? 0) + 30);
      expect(s.sg?.length).toBe((s0.sg?.length ?? 0) + 1);
      expect(s.sg?.at(-1)).toMatch(/^s012\./);
      expect(s.dp?.sl).toBe((s0.dp?.sl ?? 0) + 7);
      expect(s.dp?.fs).toBe((s0.dp?.fs ?? 0) + 9);
      expect(await probe.rpgQ(who)).toEqual({});
      expect(await rpg.takeGiftQueue(who, (st, q) => applyRpgGifts(st, q))).toEqual({});

      // 다시 받기는 그대로 막힌다 · 외형은 한 번만 적힌다
      expect(await gifts.claim(who, g.id, T0 - 1, T0 + 9)).toEqual({ ok: false, reason: "done" });
      const g2 = gift({ target: who, items: [{ itemId: "body:otter", count: 1 }, { itemId: `title:${TITLE}`, count: 1 }] });
      await gifts.send(g2);
      expect((await gifts.claim(who, g2.id, T0 - 1, T0 + 10)).ok).toBe(true);
      expect(await probe.bodies(who)).toEqual(["otter"]);
      expect(await probe.holders(TITLE)).toBe(holdersBefore + 1);
    } finally {
      await cleanup([who], [g.id]);
    }
  });

  it("자리가 모자라면 (요트 한 종류 상한·가방 최고 단계·과자 상한·입장권 상한) 아무것도 바꾸지 않고 거절, 선물은 그대로", async () => {
    const { gifts, probe, cleanup } = make();
    const who = `t-${nanoid(10)}`;
    const gYacht = gift({ target: who, points: 5, items: [{ itemId: "quest:stamp", count: 3 }, { itemId: `yacht:${YACHT_FLAG}`, count: 1 }] });
    const gFlag2 = gift({ target: who, items: [{ itemId: `yacht:${YACHT_FLAG}`, count: 1 }] });
    const gBag = gift({ target: who, items: [{ itemId: "forage:bag", count: 1 }, { itemId: "snack:plain", count: 1 }] });
    const gSnack = gift({ target: who, items: [{ itemId: "snack:plain", count: 2 }] });
    const gTicket = gift({ target: who, items: [{ itemId: "ticket:farm", count: 15 }] });
    const gTicket2 = gift({ target: who, items: [{ itemId: "ticket:farm", count: 6 }] });
    try {
      for (const x of [gYacht, gFlag2, gBag, gSnack, gTicket, gTicket2]) await gifts.send(x);
      // 깃발은 하나만: 첫 선물은 받고, 둘째는 거절
      expect((await gifts.claim(who, gYacht.id, T0 - 1, T0 + 5)).ok).toBe(true);
      expect(await gifts.claim(who, gFlag2.id, T0 - 1, T0 + 5)).toEqual({ ok: false, reason: "yacht" });
      expect(await probe.yacht(who, YACHT_FLAG)).toBe(1);
      // 가방 최고 단계면 거절 (같이 든 과자도 안 들어간다)
      await probe.setBagLv(who, 3);
      expect(await gifts.claim(who, gBag.id, T0 - 1, T0 + 5)).toEqual({ ok: false, reason: "baglv" });
      expect(await probe.snack(who, "plain")).toBe(0);
      // 과자 29개 들고 있으면 2개는 못 받는다
      await probe.setSnack(who, "plain", 29);
      expect(await gifts.claim(who, gSnack.id, T0 - 1, T0 + 5)).toEqual({ ok: false, reason: "snack" });
      expect(await probe.snack(who, "plain")).toBe(29);
      // 무료 입장권 20장까지: 15 + 6은 거절
      expect((await gifts.claim(who, gTicket.id, T0 - 1, T0 + 5)).ok).toBe(true);
      expect(await gifts.claim(who, gTicket2.id, T0 - 1, T0 + 5)).toEqual({ ok: false, reason: "ticket" });
      expect(await probe.free(who, "farm")).toBe(15);
      // 거절된 선물은 선물함에 그대로
      const inbox = await gifts.inbox(who, T0 - 1, T0 + 6);
      for (const x of [gFlag2, gBag, gSnack, gTicket2]) expect(inbox.find((e) => e.id === x.id)?.claimedAt).toBeNull();
    } finally {
      await cleanup([who], [gYacht.id, gFlag2.id, gBag.id, gSnack.id, gTicket.id, gTicket2.id]);
    }
  });
}

describe("MemoryGifts 모든 아이템", () =>
  allContract(() => {
    const graves = new MemoryStore();
    const accounts = new MemoryAccounts(() => graves);
    const style = new MemoryStyle();
    style.accounts = () => accounts;
    const marks = new MemoryTitleMarks();
    const yacht = new MemoryYachtBagStore();
    const quest = new MemoryQuestStore(() => ({}) as QuestMemDeps);
    const forage = new MemoryForageStore();
    const gull = new MemoryGullStore();
    const rafts = { raft: new MemoryRaft("raft"), farm: new MemoryRaft("farm") };
    const rpg = new MemoryRpgStore();
    const deps: GiftBagDeps = {
      bag: { have: () => 0, total: () => 0, give: () => {} },
      food: { have: () => 0, total: () => 0, give: () => {} },
      extra: {
        body: (a, b) => style.giveBody(a, b),
        title: (a, id) => void marks.add(a, "announced", [id]),
        yacht: { have: (a, id) => yacht.haveNow(yachtOwnerKey(a), id), give: (a, id, n) => yacht.giveNow(yachtOwnerKey(a), id, n) },
        stamp: (a, n, cap) => void quest.addStampsNow(a, n, cap),
        bagLv: { get: (a) => forage.bagLvNow(a), give: (a, n) => forage.giveBagLvNow(a, n) },
        snack: { have: (a, k) => gull.haveNow(a, k as "plain"), give: (a, k, n) => gull.giveNow(a, k as "plain", n) },
        ticket: { have: (a, k) => rafts[k].freeNow(a), give: (a, k, n) => rafts[k].giveFreeNow(a, n) },
      },
    };
    return {
      gifts: new MemoryGifts(() => accounts, () => deps),
      rpg,
      probe: {
        bodies: async (a) => (await style.get(a)).bodies,
        titles: async (a) => (await marks.get(a)).announced,
        holders: async (id) => (await marks.holders())[id] ?? 0,
        yacht: async (a, id) => yacht.haveNow(yachtOwnerKey(a), id),
        stamps: async (a) => quest.addStampsNow(a, 0, 9_999),
        bagLv: async (a) => forage.bagLvNow(a),
        snack: async (a, k) => gull.haveNow(a, k as "plain"),
        free: async (a, k) => rafts[k].freeNow(a),
        houseQ: async (a) => memQueueAll(K.giftHouseQ(a)),
        rpgQ: async (a) => memQueueAll(K.giftRpgQ(a)),
        setBagLv: async (a, n) => forage.giveBagLvNow(a, n - forage.bagLvNow(a)),
        setSnack: async (a, k, n) => gull.giveNow(a, k as "plain", n - gull.haveNow(a, k as "plain")),
      },
      cleanup: async () => {},
    };
  }));

const redisEnv = env.redis();
describe.skipIf(!redisEnv)("RedisGifts 모든 아이템 (실제 Redis, 개발용 DB에서만)", () =>
  allContract(() => {
    const raw = new Redis({ ...redisEnv!, automaticDeserialization: false });
    const num = (v: unknown) => Number(v ?? 0);
    void RedisAccounts;
    return {
      gifts: new RedisGifts(redisEnv!),
      rpg: new RedisRpgStore(redisEnv!),
      probe: {
        bodies: async (a) => String((await raw.hget(styleKey(a), "bodies")) ?? "").split(",").filter(Boolean),
        titles: async (a) => ((await raw.smembers(titleAnnKey(a))) as string[]).map(String),
        holders: async (id) => num(await raw.hget(HOLDERS_KEY, id)),
        yacht: async (a, id) => num(await raw.hget(yachtBagKey(yachtOwnerKey(a)), id)),
        stamps: async (a) => num(await raw.hget(questKey(a), "st")),
        bagLv: async (a) => num(await raw.get(forageKeys.bagLv(a))),
        snack: async (a, k) => num(await raw.hget(snackKey(a), k)),
        free: async (a, k) => num(await raw.get(ticketFreeKey(k, a))),
        houseQ: async (a) => queueOf(await raw.hgetall(K.giftHouseQ(a))),
        rpgQ: async (a) => queueOf(await raw.hgetall(K.giftRpgQ(a))),
        setBagLv: async (a, n) => void (await raw.set(forageKeys.bagLv(a), String(n))),
        setSnack: async (a, k, n) => void (await raw.hset(snackKey(a), { [k]: String(n) })),
      },
      async cleanup(ids, giftIds) {
        const keys = (await Promise.all(ids.map((id) => raw.keys(`acct:${id}*`)))).flat();
        keys.push(
          ...ids.flatMap((id) => [
            K.giftsTo(id),
            K.giftState(id),
            titleAnnKey(id),
            yachtBagKey(yachtOwnerKey(id)),
            questKey(id),
            forageKeys.bagLv(id),
            snackKey(id),
            ticketFreeKey("raft", id),
            ticketFreeKey("farm", id),
            K.giftHouseQ(id),
            K.giftRpgQ(id),
            rk.char(id),
          ]),
        );
        await raw.del(...keys);
        await raw.hdel(K.giftClaims, ...giftIds);
      },
    };
  }));
