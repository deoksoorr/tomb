import { nanoid } from "nanoid";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { isForageIcon } from "@/game/sprites/forageIcons";
import { TITLES, titleFrame, titleSub } from "../titles";
import { openSeaEvMixed, openSeaTable } from "../yacht/openSeaFish";
import { newAutoSession, parseAutoSession } from "./auto";
import { settleAuto } from "./autoSettle";
import {
  BAG_IDS,
  bagIdOf,
  DEX_CAT_LABEL,
  DEX_CATS,
  DEX_MAPS,
  DEX_TITLES,
  dexCatOf,
  dexIdsOf,
  dexMapIds,
  dexTitleNeed,
  gradedPrice,
  isAwaySpecies,
  isOpenSeaSpecies,
  npcBuys,
  NPCS,
  speciesById,
  speciesOf,
  WATER_WHERES,
} from "./catalog";
import { kstWeek } from "../store/accounts";
import { MemoryFishRank } from "./fishRank";
import { FISH_RANK_OPEN_AT, FISH_RANK_OPEN_WEEK, fishRankAll } from "./fishRankRule";
import {
  isOpenSeaFishId,
  OPEN_SEA_AUTO_EVERY_MS,
  openSeaAutoSession,
  openSeaBigAt,
  openSeaDirect,
  openSeaMarkBig,
  openSeaPick,
  openSeaRoll,
  rollOpenSeaCatch,
} from "./openSea";
import { OPEN_SEA_FISH } from "./openSeaData";
import { conditionsAt, gradeMin10, type Cond } from "./rules";
import { getForageStore } from "./store";

// 12/10 요트 2차 먼바다 물고기 40종 게임 연결: 카탈로그·도감(「먼바다」 칸)·판매·가방·최대어 + 낚기(직접·자동 정산 훅)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "SESSION_SECRET", "JOIN_SECRET", "ADMIN_ALLOWED_IPS"]) vi.stubEnv(k, "");
  vi.stubEnv("MOCK_GRAVES", "0");
});

const OPEN = OPEN_SEA_FISH.map((f) => speciesById(f.id)!);
/** 난수 열 (정해진 값을 차례로 — 다 쓰면 처음부터) */
const seq = (xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};
/** 고르게 흩은 난수 (몬테카를로 대신 u를 촘촘히 훑는다) */
const sweep = (n: number) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);

describe("카탈로그·도감 연결", () => {
  it("40종이 물고기로 들어가고 이름·설명·크기·값은 표 그대로 (where 먼바다, 큰 어군 전용 표시)", () => {
    expect(OPEN).toHaveLength(40);
    for (const f of OPEN_SEA_FISH) {
      const s = speciesById(f.id)!;
      expect(s, f.id).toBeTruthy();
      expect([s.cat, s.name, s.rarity, s.price, s.desc, s.size], f.id).toEqual(["fish", f.name, f.rarity, f.price, f.desc, f.size]);
      expect(s.where).toEqual(["opensea"]);
      expect(!!s.bigOnly, f.id).toBe(!!f.bigOnly);
      expect(isOpenSeaSpecies(s) && isAwaySpecies(s) && isOpenSeaFishId(f.id)).toBe(true);
      // 낚시 물(호수·강·바다 …) 후보에는 없다 — 먼바다 표에서만
      expect(Object.values(WATER_WHERES).some((ws) => ws.some((w) => s.where.includes(w)))).toBe(false);
      expect(isForageIcon(f.id), f.id).toBe(true);
    }
  });

  it("도감: 「먼바다」 칸(물고기 바로 뒤)에 40종, 물고기 칸·맵 도감(마을·바닷가·캠핑장 배지)에는 넣지 않는다", () => {
    expect(DEX_CATS.slice(0, 2)).toEqual(["fish", "open"]);
    expect(DEX_CAT_LABEL.open).toBe("먼바다");
    expect(dexIdsOf("open")).toEqual(OPEN_SEA_FISH.map((f) => f.id));
    expect(dexIdsOf("fish").some((id) => isOpenSeaFishId(id))).toBe(false);
    expect(speciesOf("fish").filter(isOpenSeaSpecies)).toHaveLength(40);
    for (const f of OPEN_SEA_FISH) expect(dexCatOf(f.id)).toBe("open");
    for (const m of DEX_MAPS) expect(dexMapIds(m).some((id) => isOpenSeaFishId(id)), m).toBe(false);
  });

  it("칭호: 「먼바다 전부」(40종) 새 칭호 — 물고기 전부(83종) 기준은 그대로", () => {
    expect(DEX_TITLES.open).toEqual({ 100: "먼바다의 전설" });
    expect(dexTitleNeed("open", 100)).toBe(40);
    expect(dexTitleNeed("fish", 100)).toBe(83);
    const t = TITLES.find((x) => x.id === "t_open100")!;
    expect(t).toMatchObject({ name: "먼바다의 전설", group: "dex", grade: "legend", metric: "dex_open", need: 40 });
    expect(t.how).toBe("먼바다 도감을 전부(40종) 등록하면");
    expect(titleFrame(t)).toBe("fish");
    expect(titleSub(t)).toBe("open");
  });

  it("판매·가방: 파는 값 = 값 × 1.5 (대물 ×1.5 · 월척 ×2.5), 등급 칸, 물고기를 사는 상인은 다 산다", () => {
    for (const s of OPEN) {
      expect(gradedPrice(s, 0)).toBe(Math.round(s.price * 1.5));
      expect(gradedPrice(s, 2)).toBe(Math.round(s.price * 1.5 * 2.5));
      for (const g of [0, 1, 2] as const) expect(BAG_IDS).toContain(bagIdOf(s.id, g));
    }
    const buyers = NPCS.filter((n) => npcBuys(n, OPEN[0])).map((n) => n.id);
    expect(buyers).toEqual(expect.arrayContaining(["fishmonger", "haenyeo", "trader"]));
    expect(buyers).not.toContain("collector");
  });

  it("최대어: 물고기별 판에만 오르고 「모든 물고기」 판(주간 낚시왕)에는 안 들어간다", async () => {
    const r = new MemoryFishRank();
    await r.record("a", "os_whaleshark", 11_000, "2026W50", false);
    await r.record("b", "f_sturgeon", 2_000, "2026W50");
    expect((await r.board("os_whaleshark", null, 10, null)).rows.map((x) => x.accountId)).toEqual(["a"]);
    expect((await r.board(null, "2026W50", 10, null)).rows.map((x) => x.accountId)).toEqual(["b"]);
    expect((await r.board(null, null, 10, null)).rows.map((x) => x.accountId)).toEqual(["b"]);
  });

  it("12/10 운영자 「먼바다도 가능하게」: 12/14 주(월요일 새벽 5시)부터는 먼바다 물고기도 모든 물고기 판에 (그 전 주는 그대로)", () => {
    const whale = speciesById("os_whaleshark")!;
    const carp = speciesById("f_carp")!;
    expect(FISH_RANK_OPEN_WEEK).toBe("20261214");
    expect(kstWeek(FISH_RANK_OPEN_AT)).toBe("20261214");
    expect(kstWeek(FISH_RANK_OPEN_AT - 1)).toBe("20261207");
    expect(new Date(FISH_RANK_OPEN_AT).toISOString()).toBe("2026-12-13T20:00:00.000Z"); // 한국 12/14(월) 05:00
    expect(fishRankAll(whale, FISH_RANK_OPEN_AT - 1)).toBe(false);
    expect(fishRankAll(whale, FISH_RANK_OPEN_AT)).toBe(true);
    expect(fishRankAll(carp, FISH_RANK_OPEN_AT - 1)).toBe(true);
    expect(fishRankAll(carp, FISH_RANK_OPEN_AT)).toBe(true);
  });
});

describe("openSeaRoll (한 마리 고르기)", () => {
  const C = (phase: Cond["phase"], weather: Cond["weather"], season: Cond["season"]): Cond => ({ phase, weather, season });

  it("조건·어장이 맞는 종만 나온다 (큰 어군 전용은 큰 어군에서만, 전설은 그 조건에서만)", () => {
    for (const c of [C("day", "clear", "summer"), C("night", "rain", "winter"), C("dawn", "snow", "winter"), C("dusk", "clear", "autumn")])
      for (const big of [false, true]) {
        const got = new Set(sweep(4000).map((u) => openSeaPick(c, big, u).id));
        for (const id of got) {
          const s = speciesById(id)!;
          if (s.bigOnly) expect(big, id).toBe(true);
          if (s.time) expect(s.time, id).toContain(c.phase);
          if (s.weather) expect(s.weather, id).toContain(c.weather);
          if (s.season) expect(s.season, id).toContain(c.season);
        }
      }
    // 비 오는 밤엔 대왕오징어가 표에 있고, 맑은 낮엔 없다
    expect(openSeaTable(C("night", "rain", "winter"), "normal").some((x) => x.id === "os_giantsquid")).toBe(true);
    expect(openSeaTable(C("day", "clear", "summer"), "normal").some((x) => x.id === "os_giantsquid")).toBe(false);
    // 여름 한낮 큰 어군에만 고래상어
    expect(openSeaTable(C("day", "clear", "summer"), "big").some((x) => x.id === "os_whaleshark")).toBe(true);
    expect(openSeaTable(C("day", "clear", "summer"), "normal").some((x) => x.id === "os_whaleshark")).toBe(false);
  });

  it("u를 촘촘히 훑으면 표 확률대로 나온다 (등급 몫: 평범한 어장 흔함 76% · 큰 어군 희귀 이상 12%+)", () => {
    const c = C("day", "cloudy", "spring");
    for (const big of [false, true]) {
      const n = 20_000;
      const count = new Map<string, number>();
      for (const u of sweep(n)) {
        const id = openSeaPick(c, big, u).id;
        count.set(id, (count.get(id) ?? 0) + 1);
      }
      for (const x of openSeaTable(c, big ? "big" : "normal")) expect((count.get(x.id) ?? 0) / n, x.id).toBeCloseTo(x.p, 3);
      const share = (r: number) => [...count].filter(([id]) => speciesById(id)!.rarity === r).reduce((m, [, k]) => m + k, 0) / n;
      if (!big) expect(share(1)).toBeCloseTo(0.76, 2);
      else expect(share(3) + share(4)).toBeGreaterThan(0.11);
    }
  });

  it("요리 버프 「희귀 획득 +10%」는 희귀 이상 몫을 늘린다, ctx 모양(bigSchool·time·season·weather·rng)으로 부른다", () => {
    const c = C("day", "clear", "autumn");
    const rare = (up: number) => sweep(20_000).filter((u) => openSeaPick(c, true, u, up).rarity >= 3).length;
    expect(rare(0.1)).toBeGreaterThan(rare(0));
    const s = openSeaRoll({ bigSchool: false, time: "night", season: "winter", weather: "rain", rng: seq([0.999999]) });
    expect(isOpenSeaSpecies(s)).toBe(true);
  });

  it("한 해 평균 한 마리 파는 값 ≈ 9.1P (큰 어군 15%)", () => {
    expect(openSeaEvMixed()).toBeGreaterThan(9.0);
    expect(openSeaEvMixed()).toBeLessThan(9.25);
  });
});

describe("직접 낚시 (대물·월척)", () => {
  it("크기로 등급이 붙고 가방 칸은 등급마다, 대물 확률을 올리면 큰 쪽이 더 나온다", () => {
    const ctx = { bigSchool: true, time: "day", season: "summer", weather: "clear" } as const;
    // 종 고르기 u = 0 (첫 종), 크기 u = 0.99 → 월척
    const top = openSeaDirect({ ...ctx, rng: seq([0, 0.99]) });
    const s = speciesById(top.id)!;
    expect(top.grade).toBe(2);
    expect(top.size).toBeGreaterThanOrEqual(gradeMin10(s, 2));
    expect(top.bagId).toBe(bagIdOf(top.id, 2));
    const low = openSeaDirect({ ...ctx, rng: seq([0, 0.1]) });
    expect(low.grade).toBe(0);
    expect(low.bagId).toBe(low.id);
    // 대물 확률을 넘으면(셋째 난수 0) 크기를 한 번 더 굴려(넷째 0.95) 큰 쪽 — 0이면 한 번만
    const big = (bigUp: number) => sweep(2000).filter((u) => openSeaDirect({ ...ctx, bigUp, rng: seq([0, u, 0, 0.95]) }).grade > 0).length;
    expect(big(0.3)).toBeGreaterThan(big(0));
  });
});

describe("자동 낚시 정산 훅 (세션 os)", () => {
  it("좌대급 간격(15초) + 먼바다 표시, 큰 어군 구간을 열고 닫는다", () => {
    expect(OPEN_SEA_AUTO_EVERY_MS).toBe(15_000);
    const s0 = openSeaAutoSession(newAutoSession(7, "f_y4_0", "sea", 1, 1_000));
    expect(s0.every).toBe(15_000);
    expect(s0.os).toEqual({});
    const s1 = openSeaMarkBig(s0, true, 2_000);
    const s2 = openSeaMarkBig(s1, true, 2_500);
    expect(s2).toBe(s1);
    const s3 = openSeaMarkBig(s2, false, 3_000);
    expect(s3.os!.big).toEqual([[2_000, 3_000]]);
    expect([openSeaBigAt(s3.os, 1_999), openSeaBigAt(s3.os, 2_000), openSeaBigAt(s3.os, 2_999), openSeaBigAt(s3.os, 3_000)]).toEqual([false, true, true, false]);
    // 먼바다가 아닌 세션은 그대로
    const plain = newAutoSession(7, "f_y4_0", "sea", 1, 1_000);
    expect(openSeaMarkBig(plain, true, 2_000)).toBe(plain);
    // 저장·읽기에서 남는다
    expect(parseAutoSession(JSON.stringify(s3))?.os).toEqual(s3.os);
  });

  it("같은 시드·번호면 같은 결과, 그 시각이 큰 어군 구간이면 큰 어군 표", () => {
    const t = Date.UTC(2026, 6, 10, 3); // 여름 한낮
    const c = conditionsAt(t);
    expect(rollOpenSeaCatch(9, 3, t, c, true)).toEqual(rollOpenSeaCatch(9, 3, t, c, true));
    let bigOnly = 0;
    for (let k = 1; k <= 3000; k++) if (speciesById(rollOpenSeaCatch(9, k, t, c, true).id)!.bigOnly) bigOnly++;
    expect(bigOnly).toBeGreaterThan(0);
    for (let k = 1; k <= 3000; k++) expect(speciesById(rollOpenSeaCatch(9, k, t, c, false).id)!.bigOnly, `${k}`).toBeFalsy();
  });

  it("정산(settleAuto)이 os 세션이면 먼바다 물고기만 넣는다 (15초마다 시도)", async () => {
    const acct = `t-os-${nanoid(8)}`;
    const store = getForageStore();
    const T0 = Date.UTC(2026, 6, 10, 3);
    const s = openSeaAutoSession(newAutoSession(42, "f_y4_0", "sea", 1, T0), T0);
    expect(await store.autoSwap(acct, null, JSON.stringify(s))).toBe(true);
    const r = await settleAuto(store, acct, T0 + 30 * 60_000, true);
    expect(r.items.length).toBeGreaterThan(30);
    expect(r.items.length + r.missed + r.gear.length).toBe(120);
    for (const it of r.items) expect(isOpenSeaFishId(it.id), it.id).toBe(true);
    expect(r.items.some((it) => speciesById(it.id)!.bigOnly)).toBe(true);
  });
});
