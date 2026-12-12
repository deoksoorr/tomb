import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOOD_IDS } from "./cooking/catalog";
import { GIFT_MAX_TARGETS, GiftSendSchema, sendGift } from "./gifts";
import { getGifts } from "./store";
import { giftItemText } from "./giftKinds";

// 11번 선물 보내기 검증: 아이템별 기간(꾸미기만, 정해진 값만)

const base = { target: "all", note: "선물이에요" };
const parse = (items: unknown[]) =>
  GiftSendSchema.safeParse({ ...base, items });

describe("GiftSendSchema 기간", () => {
  it("꾸미기는 3일·7일·30일·영구를 고를 수 있고, 기간 선물은 개수가 1로 맞춰진다", () => {
    const r = parse([
      { itemId: "hat_straw", count: 5, term: "7d" },
      { itemId: "pet_ghost", count: 1, term: "perm" },
      { itemId: "hand_lantern", count: 1, term: "30d" },
      { itemId: "neck_scarf", count: 1, term: "3d" },
    ]);
    expect(r.success).toBe(true);
    expect(r.data?.items[0]).toEqual({
      itemId: "hat_straw",
      count: 1,
      term: "7d",
    });
    expect(r.data?.items.map((i) => i.term)).toEqual([
      "7d",
      "perm",
      "30d",
      "3d",
    ]);
  });

  it("기간이 없거나 null이면 옛 선물과 같은 모양 (term 없음), 같은 아이템은 개수를 합친다", () => {
    const r = parse([
      { itemId: "fw_small", count: 2 },
      { itemId: "fw_small", count: 3, term: null },
      { itemId: "hat_straw", count: 2 },
      { itemId: "hat_straw", count: 1, term: "3d" },
    ]);
    expect(r.success).toBe(true);
    expect(r.data?.items).toEqual([
      { itemId: "fw_small", count: 5 },
      { itemId: "hat_straw", count: 2 },
      { itemId: "hat_straw", count: 1, term: "3d" },
    ]);
  });

  it("허용되지 않은 기간·꾸미기가 아닌 아이템의 기간은 거절한다", () => {
    // 12/12 1~365일은 아무 날 수나 된다 ("1d"·"14d") — 0일·366일·다른 모양은 거절
    for (const term of ["0d", "366d", "24h", "forever", 7, ""])
      expect(parse([{ itemId: "hat_straw", count: 1, term }]).success).toBe(
        false,
      );
    expect(parse([{ itemId: "fw_small", count: 1, term: "7d" }]).success).toBe(
      false,
    );
    expect(
      parse([{ itemId: "decor_candles", count: 1, term: "perm" }]).success,
    ).toBe(false);
  });
});

// 여러 계정에 한 번에: 같은 id는 한 번만, 한 명이면 target 하나로, 최대 GIFT_MAX_TARGETS명
const aid = (n: number) => `acct${String(n).padStart(17, "0")}`;
const sendTo = (body: object) =>
  GiftSendSchema.safeParse({ note: "선물이에요", points: 10, ...body });
const firstMessage = (r: ReturnType<typeof sendTo>) =>
  r.success ? null : r.error.issues[0]?.message;

describe("GiftSendSchema 여러 계정", () => {
  // 발송은 늘 메모리 저장소로 (Redis 환경변수가 있어도 쓰지 않는다)
  beforeEach(() => {
    for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
  });
  afterEach(() => void vi.unstubAllEnvs());

  it("같은 계정은 한 번만 남기고, 첫 사람이 target·targetName이 된다", () => {
    const r = sendTo({
      targets: [
        { id: aid(1), name: "진순" },
        { id: aid(2), name: "말순" },
        { id: aid(1), name: "진순" },
        { id: aid(3) },
      ],
    });
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      target: aid(1),
      targetName: "진순",
      targets: [
        { id: aid(1), name: "진순" },
        { id: aid(2), name: "말순" },
        { id: aid(3), name: null },
      ],
    });
  });

  it("target과 targets가 함께 오면 target을 맨 앞에 합치고, 한 명뿐이면 target 하나로 맞춘다", () => {
    const both = sendTo({
      target: aid(9),
      targetName: "구순",
      targets: [{ id: aid(1), name: "진순" }],
    });
    expect(both.data?.targets?.map((t) => t.id)).toEqual([aid(9), aid(1)]);
    const one = sendTo({ targets: [{ id: aid(1), name: "진순" }, { id: aid(1), name: "진순" }] });
    expect(one.success).toBe(true);
    expect(one.data).toMatchObject({ target: aid(1), targetName: "진순" });
    expect(one.data?.targets).toBeUndefined();
    // 예전처럼 한 계정 id만 보내도 그대로
    expect(sendTo({ target: aid(2), targetName: "말순" }).data).toMatchObject({ target: aid(2), targetName: "말순" });
  });

  it("대상이 없거나, 전체와 함께 고르거나, 최대 인원을 넘으면 거절한다", () => {
    expect(firstMessage(sendTo({}))).toBe("받는 사람을 골라 주세요.");
    expect(firstMessage(sendTo({ targets: [] }))).toBe("받는 사람을 골라 주세요.");
    expect(sendTo({ target: "all", targets: [{ id: aid(1) }] }).success).toBe(false);
    expect(sendTo({ targets: [{ id: "짧은id" }] }).success).toBe(false);
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: aid(i) }));
    expect(sendTo({ targets: many(GIFT_MAX_TARGETS) }).success).toBe(true);
    expect(firstMessage(sendTo({ targets: many(GIFT_MAX_TARGETS + 1) }))).toBe(
      `한 번에 ${GIFT_MAX_TARGETS}명까지 보낼 수 있어요.`,
    );
    // 중복을 빼면 최대 인원 안이면 받는다
    expect(
      sendTo({ targets: [...many(GIFT_MAX_TARGETS), ...many(10)] }).success,
    ).toBe(true);
  });

  it("sendGift: 여러 계정이면 발송 기록 한 줄에 받는 계정 id를 모두 남기고 각 선물함에 들어간다", async () => {
    const r = sendTo({
      targets: [
        { id: aid(1), name: "진순" },
        { id: aid(2), name: "말순" },
        { id: aid(3), name: "삼순" },
      ],
    });
    const gift = await sendGift(r.data!, 1_800_000_000_000);
    expect(gift).toMatchObject({
      target: aid(1),
      targetName: "진순",
      targets: [aid(1), aid(2), aid(3)],
    });
    const log = await getGifts().log(10);
    expect(log.filter((x) => x.id === gift.id)).toHaveLength(1);
    for (const id of [aid(1), aid(2), aid(3)])
      expect(
        (await getGifts().inbox(id, 0, 1_800_000_000_001)).map((x) => x.id),
      ).toContain(gift.id);
    // 한 명에게 보낸 선물엔 목록이 없다
    const single = await sendGift(sendTo({ target: aid(4) }).data!, 1_800_000_000_000);
    expect(single.targets).toBeUndefined();
  });
});

// 12/2 운영자는 다 보낼 수 있게: 채집 재료("mat:")·요리("food:")·별자리·골목·셀렉트숍 전용
describe("GiftSendSchema 재료·요리·전용 아이템", () => {
  it("재료·요리·전용 아이템을 받고, 같은 것은 합친다", () => {
    const r = parse([
      { itemId: "mat:f_crucian", count: 3 },
      { itemId: "mat:f_crucian", count: 2 },
      { itemId: "food:r_chubfry", count: 4 },
      { itemId: "food:x_mystery", count: 1 },
      // 12/12 한정 꾸미기(별자리 등)는 가방 이용권 대신 기간·영구로만
      { itemId: "st_meteor", count: 1, term: "7d" },
      { itemId: "kc_cap", count: 1, term: "7d" },
      { itemId: "ns_cateye", count: 1, term: "perm" },
    ]);
    expect(r.success).toBe(true);
    expect(r.data?.items).toContainEqual({ itemId: "mat:f_crucian", count: 5 });
    expect(r.data?.items).toContainEqual({ itemId: "food:r_chubfry", count: 4 });
    expect(r.data?.items).toContainEqual({ itemId: "ns_cateye", count: 1, term: "perm" });
  });
  it("모르는 재료·요리, 재료·요리 기간, 한 칸 상한을 넘는 개수는 거절한다", () => {
    expect(parse([{ itemId: "mat:nope", count: 1 }]).success).toBe(false);
    expect(parse([{ itemId: "food:r_nope", count: 1 }]).success).toBe(false);
    expect(parse([{ itemId: "mat:f_crucian", count: 1, term: "7d" }]).success).toBe(false);
    expect(parse([{ itemId: "food:r_chubfry", count: 21 }]).success).toBe(false);
    expect(parse([{ itemId: "mat:f_crucian", count: 100 }]).success).toBe(false);
  });
  it("요리 합이 요리 칸 전체(100)를 넘으면 거절한다", () => {
    const lines = FOOD_IDS.slice(0, 6).map((id) => ({ itemId: `food:${id}`, count: 20 }));
    expect(parse(lines.slice(0, 5)).success).toBe(true);
    expect(parse(lines).success).toBe(false);
  });
});

// 12/12 심해 진주 선물 ("deep:pearl" × 개수 — 한 줄·한 선물 1~1,000개)
describe("GiftSendSchema 심해 진주", () => {
  it("1~1,000개를 받고, 같은 줄은 합친다 (1,000에서 자른다)", () => {
    expect(parse([{ itemId: "deep:pearl", count: 1 }]).success).toBe(true);
    expect(parse([{ itemId: "deep:pearl", count: 1000 }]).data?.items).toEqual([{ itemId: "deep:pearl", count: 1000 }]);
    expect(parse([{ itemId: "deep:pearl", count: 20 }, { itemId: "deep:pearl", count: 2 }]).data?.items).toEqual([{ itemId: "deep:pearl", count: 22 }]);
    expect(parse([{ itemId: "deep:pearl", count: 700 }, { itemId: "deep:pearl", count: 700 }]).data?.items).toEqual([{ itemId: "deep:pearl", count: 1000 }]);
  });
  it("0개·1,001개·기간·다른 앞머리는 거절, 상점 아이템은 여전히 99개까지", () => {
    expect(parse([{ itemId: "deep:pearl", count: 0 }]).success).toBe(false);
    expect(parse([{ itemId: "deep:pearl", count: 1001 }]).success).toBe(false);
    expect(parse([{ itemId: "deep:pearl", count: 5, term: "7d" }]).success).toBe(false);
    expect(parse([{ itemId: "deep:nope", count: 5 }]).success).toBe(false);
    expect(parse([{ itemId: "hat_straw", count: 100 }]).success).toBe(false);
  });
  it("선물함 글은 「심해 진주 22개」", () => {
    expect(giftItemText({ itemId: "deep:pearl", count: 22 })).toBe("심해 진주 22개");
    expect(giftItemText({ itemId: "deep:pearl", count: 1000 })).toBe("심해 진주 1,000개");
    expect(giftItemText({ itemId: "st_meteor", count: 2 })).toMatch(/×2$/);
  });
});

// 12/12 운영자 「모든 아이템은 다 운영자가 보낼 수 있게」: 갈래마다 보낼 수 있는지·개수 상한·받는 방식(기간) 규칙
describe("GiftSendSchema 모든 아이템", () => {
  it("외형·칭호·집·요트·사냥·심해·이용권 갈래를 받는다", () => {
    const r = parse([
      { itemId: "body:otter", count: 1 },
      { itemId: "title:t_fish50", count: 1 },
      { itemId: "house:desk", count: 3 },
      { itemId: "yacht:yf_sunbed", count: 2 },
      { itemId: "rpg:p:p_coffee", count: 10 },
      { itemId: "rpg:sg:032", count: 1 },
      { itemId: "deep:seal", count: 50 },
      { itemId: "quest:stamp", count: 100 },
      { itemId: "forage:bag", count: 1 },
      { itemId: "ticket:raft", count: 2 },
    ]);
    expect(r.error?.issues ?? []).toEqual([]);
    expect(r.success).toBe(true);
  });
  it("못 보내는 것: 처음 외형·운영자 외형·지금 주인 칭호·기본 가구·도장 칸·운영자 꾸미기·심해 세트 다른 직급", () => {
    for (const itemId of ["body:hood", "body:reaper", "title:t_svr", "title:t_mgr", "house:floor_grass", "yacht:yp_ticket", "yacht:yp_special", "rpg:sg:402", "rpg:g:nope", "snack:nope", "ticket:boat"])
      expect(parse([{ itemId, count: 1 }]).success, itemId).toBe(false);
    const staff = "staff_crown";
    expect(parse([{ itemId: staff, count: 1, term: "perm" }]).success).toBe(false);
  });
  it("개수 상한: 외형·칭호 1, 가방 넓히기 3단계, 물약 99, 무료 입장권 20", () => {
    expect(parse([{ itemId: "body:otter", count: 2 }]).success).toBe(false);
    expect(parse([{ itemId: "forage:bag", count: 4 }]).success).toBe(false);
    expect(parse([{ itemId: "rpg:p:p_coffee", count: 100 }]).success).toBe(false);
    expect(parse([{ itemId: "ticket:farm", count: 21 }]).success).toBe(false);
    expect(parse([{ itemId: "quest:stamp", count: 9999 }]).success).toBe(true);
  });
  it("받는 방식: 1위 대여(레이스 오라)는 날 수만, 펫은 영구만, 상점 꾸미기는 이용권·날 수·영구, 외형·가구는 기간 없이", () => {
    expect(parse([{ itemId: "race_points", count: 1, term: "14d" }]).success).toBe(true);
    expect(parse([{ itemId: "race_points", count: 1, term: "perm" }]).success).toBe(false);
    expect(parse([{ itemId: "race_points", count: 1 }]).success).toBe(false);
    expect(parse([{ itemId: "pet_ghost", count: 1, term: "perm" }]).success).toBe(true);
    expect(parse([{ itemId: "pet_ghost", count: 1, term: "7d" }]).success).toBe(false);
    expect(parse([{ itemId: "pet_ghost", count: 1 }]).success).toBe(false);
    expect(parse([{ itemId: "hat_straw", count: 2 }]).success).toBe(true);
    expect(parse([{ itemId: "hat_straw", count: 1, term: "45d" }]).data?.items).toEqual([{ itemId: "hat_straw", count: 1, term: "45d" }]);
    expect(parse([{ itemId: "body:otter", count: 1, term: "perm" }]).success).toBe(false);
    expect(parse([{ itemId: "house:desk", count: 1, term: "7d" }]).success).toBe(false);
  });
  it("선물함 글", () => {
    expect(giftItemText({ itemId: "body:otter", count: 1 })).toBe("외형 「서핑 해달 유령」");
    expect(giftItemText({ itemId: "quest:stamp", count: 1200 })).toBe("의뢰 도장 1,200개");
    expect(giftItemText({ itemId: "forage:bag", count: 1 })).toBe("채집 가방 넓히기 1단계");
    expect(giftItemText({ itemId: "race_points", count: 1, term: "14d" })).toMatch(/\(14일\)$/);
    expect(giftItemText({ itemId: "rpg:sg:032", count: 1 })).toMatch(/과장급/);
  });
});
