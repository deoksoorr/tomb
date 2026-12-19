import { describe, expect, it } from "vitest";
import { isNameSlot, isShopListed, itemById, ITEMS, PERMANENT_MULTIPLIER, PERMANENT_UNTIL, tierPriceOf } from "@tomb/protocol";
import { hasItemIcon } from "@/game/sprites/itemIcons";
import { nameStyleIcon } from "@/game/sprites/nameStyleIcons";
import { COSMETIC_DROPS } from "./rpg/catalog";
import { itemLookScore, itemLookValue, LOOK_SCORE_DIVISOR, lookScore, wornParts } from "./lookScore";
import {
  contrast,
  cssGradient,
  cyclicAt,
  fillEdgeColors,
  flameColor,
  gradientAt,
  hasNameStyle,
  LEAF_COUNT,
  leafAt,
  luminance,
  mixColor,
  NAME_COLORS,
  NAME_OUTLINE,
  NAME_PLATES,
  nameColorSpec,
  nameColorSwatches,
  nameEdgeColors,
  namePlateSpec,
  nameStyleIds,
  nameStyleRef,
  NY_DUST_COUNT,
  nyDustAt,
  WAVE_FLOW_MS,
  waveFlow,
} from "./nameStyle";
import { boardWithNameStyles, withNameStyles } from "./nameStyleRank";
import { MemoryLookRank } from "./store/lookRank";

// 닉네임 꾸미기: 색 정의·그라데이션 계산(순수)·읽기 쉬움(대비)·꾸미기 점수·랭킹 줄 이름 색

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
// 12/17 반짝 공방 이름표 테마(spark)는 영구 값·그림 표가 따로라 lib/nameTheme.test에서 본다
const nameItems = ITEMS.filter((i) => isNameSlot(i.slot) && !i.spark);

describe("색 정의", () => {
  it("상점의 닉네임 꾸미기마다 색(또는 판)과 아이콘이 있고, 정의는 그 부위 아이템에만 있다", () => {
    for (const it of nameItems) {
      if (it.slot === "nameColor") expect(nameColorSpec(it.id), it.id).not.toBeNull();
      else expect(namePlateSpec(it.id), it.id).not.toBeNull();
      expect(hasItemIcon(it.id), it.id).toBe(true);
    }
    expect(Object.keys(NAME_COLORS).length + Object.keys(NAME_PLATES).length).toBe(nameItems.length);
    // 부위가 다른 id를 거꾸로 넣거나 모르는 id면 없음
    expect(nameColorSpec("np_wood")).toBeNull();
    expect(namePlateSpec("nc_sky")).toBeNull();
    expect(nameColorSpec("hat_cat")).toBeNull();
    expect(nameColorSpec("nc_future")).toBeNull();
    expect(nameColorSpec(null)).toBeNull();
  });

  it("종류: 단색 8 · 그라데이션 7 · 움직이는 8 (빛 테두리·무지개·별가루·불꽃 + 11/15 의뢰 나뭇잎 + 12월 크리스마스 별가루 + 11/20 계절 한정 색동 이름·블루라이트 이름·서리 앉은 이름)", () => {
    const kinds = Object.values(NAME_COLORS).map((s) => (s.kind === "fx" ? s.fx : s.kind));
    expect(kinds.filter((k) => k === "solid").length).toBe(8);
    expect(kinds.filter((k) => k === "gradient").length).toBe(7);
    expect(kinds.filter((k) => k !== "solid" && k !== "gradient").sort()).toEqual(["flame", "frost", "glow", "glow", "leaves", "rainbow", "stars", "stars"]);
    expect(nameColorSpec("of_blueglow")).toMatchObject({ kind: "fx", fx: "glow" });
    expect(nameColorSpec("sm_saekname")?.kind).toBe("gradient");
    expect(namePlateSpec("vc_envelope")?.kind).toBe("envelope");
    expect(nameColorSpec("fr_icename")).toMatchObject({ kind: "fx", fx: "frost", halo: 0x9cd4ff });
    expect(namePlateSpec("rs_planner")?.kind).toBe("planner");
  });

  it("11/15 새해 복 이름표: 다홍 판 + 금가루 (판 양끝에서만 떠오르고 결정적), 상점엔 없다", () => {
    expect(namePlateSpec("q_name_newyear")?.kind).toBe("newyear");
    expect(nameColorSpec("q_name_newyear")).toBeNull();
    expect(itemById("q_name_newyear")?.quest).toBe(true);
    expect(isShopListed(itemById("q_name_newyear")!)).toBe(false);
    expect(hasItemIcon("q_name_newyear")).toBe(true);
    const g = nameStyleIcon("q_name_newyear")!;
    let px = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g.get(x, y) & 255) px++;
    expect(px).toBeGreaterThan(40);
    // 기본 이름 글자(뼛빛)가 판 위에서 또렷하다
    expect(contrast(0xf2ead3, namePlateSpec("q_name_newyear")!.fill)).toBeGreaterThan(4.5);
    for (let i = 0; i < NY_DUST_COUNT; i++)
      for (const t of [0, 777, 5_000, 123_456]) {
        const p = nyDustAt(i, t);
        expect(p).toEqual(nyDustAt(i, t));
        expect(Math.abs(p.x)).toBeGreaterThanOrEqual(0.3);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(0.6);
        expect(p.a).toBeGreaterThanOrEqual(0);
        expect(p.a).toBeLessThanOrEqual(1);
      }
  });

  it("11/15 수집 의뢰 이름 꾸미기: 물결 이름표·나뭇잎 이름 글자 — 정의·아이콘이 있고 상점엔 없다", () => {
    expect(namePlateSpec("q_name_wave")?.kind).toBe("wave");
    expect(nameColorSpec("q_name_leaf")).toMatchObject({ kind: "fx", fx: "leaves" });
    // 부위가 엇갈리면 없음
    expect(nameColorSpec("q_name_wave")).toBeNull();
    expect(namePlateSpec("q_name_leaf")).toBeNull();
    for (const id of ["q_name_wave", "q_name_leaf"]) {
      expect(itemById(id)?.quest, id).toBe(true);
      expect(isShopListed(itemById(id)!), id).toBe(false);
      expect(hasItemIcon(id), id).toBe(true);
      const g = nameStyleIcon(id)!;
      let px = 0;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g.get(x, y) & 255) px++;
      expect(px, id).toBeGreaterThan(40);
    }
    expect(nameStyleRef(["q_name_leaf", "q_name_wave"])).toEqual({ color: "q_name_leaf", plate: "q_name_wave" });
    // 잎 그라데이션: 연두 → 짙은 초록 (첫 색이 더 밝다)
    const e = nameEdgeColors("q_name_leaf", 4)!;
    expect(luminance(e[0])).toBeGreaterThan(luminance(e[4]));
  });

  it("나뭇잎·물결 움직임: 결정적이고 범위 안", () => {
    for (let t = 0; t < 10_000; t += 97)
      for (let i = 0; i < LEAF_COUNT; i++) {
        const p = leafAt(i, t);
        expect(p).toEqual(leafAt(i, t));
        expect(Math.abs(p.x)).toBeLessThanOrEqual(0.6);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(1.4);
        expect(p.a).toBeGreaterThanOrEqual(0);
        expect(p.a).toBeLessThanOrEqual(1);
      }
    expect(waveFlow(0)).toBe(0);
    expect(waveFlow(WAVE_FLOW_MS / 2)).toBeCloseTo(0.5);
    expect(waveFlow(WAVE_FLOW_MS * 3 + 1)).toBeCloseTo(waveFlow(1));
    expect(waveFlow(-1)).toBeGreaterThanOrEqual(0);
  });

  it("읽기 쉬움: 모든 글자 색이 이름표 외곽선(밤 어둠 위)과 7:1 이상 대비, 기본 이름표 색과는 다르다", () => {
    for (const id of Object.keys(NAME_COLORS))
      for (const c of nameColorSwatches(id)) {
        expect(contrast(c, NAME_OUTLINE), `${id} ${c.toString(16)}`).toBeGreaterThanOrEqual(7);
        expect(c).not.toBe(0xd9dccf); // LABEL_OTHER
      }
    // 움직이는 불꽃이 지나가는 색도 (시각 여러 개)
    for (let t = 0; t < 3000; t += 137)
      for (let i = 0; i < 12; i++) {
        expect(contrast(flameColor(i, t, true), NAME_OUTLINE)).toBeGreaterThanOrEqual(7);
        expect(contrast(flameColor(i, t, false), NAME_OUTLINE)).toBeGreaterThanOrEqual(7);
      }
  });
});

describe("그라데이션 계산 (순수)", () => {
  it("두 색 섞기·띠 위의 색", () => {
    expect(mixColor(0x000000, 0xffffff, 0)).toBe(0x000000);
    expect(mixColor(0x000000, 0xffffff, 1)).toBe(0xffffff);
    expect(mixColor(0x000000, 0xff0080, 0.5)).toBe(0x800040);
    expect(mixColor(0x102030, 0x405060, 2)).toBe(0x405060); // 밖은 끝 색
    const stops = [0xff0000, 0x00ff00, 0x0000ff];
    expect(gradientAt(stops, 0)).toBe(0xff0000);
    expect(gradientAt(stops, 0.5)).toBe(0x00ff00);
    expect(gradientAt(stops, 1)).toBe(0x0000ff);
    expect(gradientAt(stops, 0.25)).toBe(0x808000);
    expect(gradientAt(stops, -1)).toBe(0xff0000);
    expect(gradientAt([0x123456], 0.7)).toBe(0x123456);
  });

  it("고리 띠: 한 바퀴(1)마다 같은 색, 끝에서 첫 색으로 이어진다", () => {
    const stops = [0xff0000, 0x00ff00];
    expect(cyclicAt(stops, 0)).toBe(0xff0000);
    expect(cyclicAt(stops, 0.5)).toBe(0x00ff00);
    expect(cyclicAt(stops, 0.75)).toBe(0x808000);
    expect(cyclicAt(stops, 1.25)).toBe(cyclicAt(stops, 0.25));
    expect(cyclicAt(stops, -0.25)).toBe(cyclicAt(stops, 0.75));
  });

  it("글자 경계 색: 글자 n개면 n+1개, 첫·끝은 띠의 양 끝, 배열을 고쳐 쓴다", () => {
    const out: number[] = [];
    const e = fillEdgeColors(out, [0x000000, 0xffffff], 4);
    expect(e).toBe(out);
    expect(e).toEqual([0x000000, 0x404040, 0x808080, 0xbfbfbf, 0xffffff]);
    // 짧아진 이름 → 배열 길이도 줄어든다 (새 배열을 만들지 않는다)
    expect(fillEdgeColors(out, [0x000000, 0xffffff], 2)).toEqual([0x000000, 0x808080, 0xffffff]);
    expect(out.length).toBe(3);
    // 0글자도 깨지지 않는다
    expect(fillEdgeColors([], [0x112233], 0)).toEqual([0x112233, 0x112233]);
    // 흐르는 띠 (phase): 시각이 한 바퀴 지나면 같은 색
    expect(fillEdgeColors([], [0xff0000, 0x00ff00, 0x0000ff], 5, 0.3)).toEqual(fillEdgeColors([], [0xff0000, 0x00ff00, 0x0000ff], 5, 1.3));
  });

  it("아이템별 경계 색: 단색은 모두 같은 색, 그라데이션은 처음·끝이 정의된 양 끝 색, 긴 이름(12자)도", () => {
    expect(nameEdgeColors("nc_sky", 3)).toEqual([0x8fd3ff, 0x8fd3ff, 0x8fd3ff, 0x8fd3ff]);
    const sunset = nameEdgeColors("ng_sunset", 12)!;
    expect(sunset.length).toBe(13);
    expect(sunset[0]).toBe(0xffb35c);
    expect(sunset[12]).toBe(0xc79bff);
    expect(sunset[6]).toBe(0xff7fa6);
    expect(nameEdgeColors("np_wood", 3)).toBeNull();
    expect(nameEdgeColors("nope", 3)).toBeNull();
  });

  it("CSS 그라데이션", () => {
    expect(cssGradient([0xff0000, 0x00ff00])).toBe("linear-gradient(90deg, #ff0000, #00ff00)");
    expect(cssGradient([0x0000ff])).toBe("linear-gradient(90deg, #0000ff, #0000ff)");
    expect(cssGradient([0xff0000, 0x00ff00], true)).toBe("linear-gradient(90deg, #ff0000, #00ff00, #ff0000)");
  });
});

describe("착용 목록 → 닉네임 꾸미기", () => {
  it("이름 글자·이름표만 고르고, 모르는 id는 무시한다", () => {
    expect(nameStyleRef(["hat_cat", "ng_sea", "np_cloud"])).toEqual({ color: "ng_sea", plate: "np_cloud" });
    expect(nameStyleRef(["nc_future", "np_wood"])).toEqual({ color: null, plate: "np_wood" });
    expect(hasNameStyle(nameStyleRef(["hat_cat"]))).toBe(false);
    expect(nameStyleIds(["pet_cat", "np_star", "nf_flame"])).toEqual(["nf_flame", "np_star"]);
    expect(nameStyleIds(["pet_cat"])).toBeUndefined();
    expect(nameStyleIds(null)).toBeUndefined();
  });
});

describe("꾸미기 점수 (기존 공식: 영구 소장 기준 가치 ÷ 5)", () => {
  it("닉네임 꾸미기도 이용권 값 × 영구 배수 ÷ 5", () => {
    for (const it of nameItems) {
      // 12/18 값 올리기 전 값(tierPrice) 기준 — 점수는 그대로
      expect(itemLookValue(it.id)).toBe(tierPriceOf(it) * PERMANENT_MULTIPLIER);
      expect(itemLookScore(it.id)).toBe(Math.round((tierPriceOf(it) * PERMANENT_MULTIPLIER) / LOOK_SCORE_DIVISOR));
    }
    expect(itemLookScore("nc_sky")).toBe(64); // 80P × 4 ÷ 5
    expect(itemLookScore("ng_aurora")).toBe(160); // 200P × 4 ÷ 5
    expect(itemLookScore("nf_rainbow")).toBe(336); // 420P × 4 ÷ 5
    expect(itemLookScore("np_star")).toBe(192); // 240P × 4 ÷ 5
  });

  it("이름 글자·이름표는 몸 꾸미기와 따로 더해지고, 만료되면 빠진다", () => {
    const equipped = [
      { itemId: "hat_cat", until: NOW + HOUR }, // 100P → 80점
      { itemId: "nf_flame", until: PERMANENT_UNTIL }, // 400P → 320점
      { itemId: "np_wood", until: NOW + HOUR }, // 100P → 80점
    ];
    expect(lookScore({ equipped }, NOW)).toBe(80 + 320 + 80);
    expect(lookScore({ equipped }, NOW + 2 * HOUR)).toBe(320);
    // 랭킹 줄 아이콘: 몸 → 펫 → 이름 글자 → 이름표 순
    expect(wornParts({ equipped: [{ itemId: "np_wood", until: NOW + HOUR }, { itemId: "nc_sky", until: NOW + HOUR }, { itemId: "pet_cat", until: NOW + HOUR }, { itemId: "hat_cat", until: NOW + HOUR }] }, NOW)).toEqual([
      "hat_cat",
      "pet_cat",
      "nc_sky",
      "np_wood",
    ]);
  });

  it("사냥 드롭에는 나오지 않는다 (상점에서만)", () => {
    for (const it of nameItems) expect(COSMETIC_DROPS).not.toContain(it.id);
  });
});

describe("랭킹 줄의 이름 색 (lib/nameStyleRank)", () => {
  const equipped: Record<string, { itemId: string; until: number }[]> = {
    a: [
      { itemId: "nc_sky", until: NOW + HOUR },
      { itemId: "hat_cat", until: NOW + HOUR },
      { itemId: "np_star", until: PERMANENT_UNTIL },
    ],
    b: [{ itemId: "ng_sea", until: NOW - 1 }], // 만료
    c: [{ itemId: "hat_cat", until: NOW + HOUR }],
  };
  const store = new MemoryLookRank(() => ({ get: async (id: string) => ({ equipped: equipped[id] ?? [] }) }) as never);

  it("지금 착용한 것만, 이름 글자 → 이름표 순으로 붙이고 없는 줄은 그대로", async () => {
    const rows = [{ accountId: "a", name: "가" }, { accountId: "b", name: "나" }, { accountId: "c", name: "다" }];
    expect(await withNameStyles(rows, NOW, store)).toEqual([{ accountId: "a", name: "가", ns: ["nc_sky", "np_star"] }, { accountId: "b", name: "나" }, { accountId: "c", name: "다" }]);
    const board = await boardWithNameStyles(rows.slice(1), rows[0], NOW, store);
    expect(board.rows.map((r) => r.ns)).toEqual([undefined, undefined]);
    expect(board.mine?.ns).toEqual(["nc_sky", "np_star"]);
    expect(await boardWithNameStyles([], null, NOW, store)).toEqual({ rows: [], mine: null });
  });

  it("읽기에 실패해도 랭킹은 그대로 (그냥 이름)", async () => {
    const broken = new MemoryLookRank(() => ({ get: async () => Promise.reject(new Error("down")) }) as never);
    const rows = [{ accountId: "a", name: "가" }];
    expect(await withNameStyles(rows, NOW, broken)).toEqual(rows);
  });
});
