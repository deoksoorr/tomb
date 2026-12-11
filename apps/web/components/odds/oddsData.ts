import { YACHT_TOGETHER_SPEED, GOBLIN_MAP_ODDS, MAP_NAME, GOBLIN_GAP_MAX_MS, GOBLIN_GAP_MIN_MS, GOBLIN_JACKPOT_CHANCE, GOBLIN_JACKPOT_POINTS, GOBLIN_LIFE_MS, GOBLIN_POINTS_AVG, GOBLIN_POINTS_MAX, GOBLIN_POINTS_MIN, ITEMS, itemById, itemName, type DyeSpecial, DYE_SPECIAL_NAMES } from "@tomb/protocol";
import { DYE_TIERS, type DyeTier } from "@/lib/dye/palette";
import { RARITY_LABEL, RARITY_WEIGHT, speciesById, type Rarity } from "@/lib/forage/catalog";
import { AUTO_CATCH_CHANCE, AUTO_FISH_EVERY_MS } from "@/lib/forage/auto";
import { OPEN_SEA_AUTO_P } from "@/lib/yacht/openSeaFish";
import { YACHT_CAPTAIN } from "@/lib/yacht/captain";
import { SEA_HIGH_TIDE_BIG } from "@/lib/forage/rules";
import { SUNKEN_CHANCE, SUNKEN_CHANCE_AUTO } from "@/lib/forage/sunken";
import { FEST_RARE_BOOST } from "@/lib/forage/quests/urgent";
import { LOTTERY_SPLIT } from "@/lib/lottery";
import { DIFFICULTIES, DIFFS, POTIONS } from "@/lib/rpg/catalog";
import { ampNeed, ENH_AMP_MUL, ENHANCE_TABLE, enhanceRate, inheritTo, pityOf } from "@/lib/rpg/enhance";
import { HUNT_DROP_ROLLS, KILLS_PER_DROP_ROLL } from "@/lib/rpg/rewards";
import { METEOR_DAY_ROLLS, METEOR_LEGEND_P, METEOR_P, METEOR_PITY } from "@/lib/rpg/meteorDrop";
import { SG_GRADE_NAMES, SG_LEGEND_CHANCE, SG_PIECE_LABEL, SG_PIECES, SG_TOWER_SETS } from "@/lib/rpg/setGear";
import { CHEST_COSMETIC_CHANCE, chestDocs, chestSeals, COS_DAYS, COS_TIER_NAMES, cosTierWeights, SG_CHEST_CHANCE, SG_GRADE_ODDS, SG_PIECE_WEIGHTS, sgGradeBands, type SgGradeWeights } from "@/lib/rpg/setGearRoll";
import { isChestFloor, NO_POTION_FROM, TOWER_BOSS_EVERY, TOWER_CHEST_FROM } from "@/lib/rpg/tower";
import { FEATHER_CHANCE, RED_FEATHER_SHARE } from "@/lib/sea/gull";
import { PERK_VALUES, TITLE_GRADE_NAMES } from "@/lib/titles";
import { WISH_BONUS_JACKPOT, WISH_BONUS_SPARKLE, WISH_LUCK_TABLE } from "@/lib/wish";
import { XMAS_BOX_FALLBACK, XMAS_BOX_TABLE } from "@/lib/xmas/box";

// 11/18 확률 안내 (사용자 「드롭률도 다 보여 주자」). 숫자는 모두 게임 규칙 상수에서 바로 읽는다 → 규칙이 바뀌면 안내도 같이 바뀐다.
// 상수로 빠져 있지 않은 몇 값만 여기 적어 두고, 어디서 왔는지 주석으로 남긴다 (바꿀 때 같이 고친다).

/** 사냥 처치 굴림에서 나온 것이 물약일 몫 (lib/rpg/rewards rollDrops의 0.55) */
export const HUNT_POTION_SHARE = 0.55;
/** 드롭 물약 종류 비율 (lib/rpg/rewards pickDropPotion: 커피 50 · 에너지드링크 35 · 야근 도시락 15) */
export const DROP_POTION_SHARES: readonly [string, number][] = [
  ["p_coffee", 0.5],
  ["p_energy", 0.35],
  ["p_lunchbox", 0.15],
];
/** 야근 빌딩 상자 물약 개수 (lib/rpg/tower towerChestDrops: 반반으로 1개 또는 2개) */
export const CHEST_TWO_POTIONS = 0.5;
/** 채집에서 같은 것이 2개 나올 확률, 갯벌 파기는 빼고 (lib/forage/rules gatherCount의 0.18) */
export const GATHER_DOUBLE = 0.18;
/** 별자리 잇기에서 물약을 굴리는 성적 기준 (lib/rpg/rewards miniReward의 perf ≥ 0.5) */
export const STARS_POTION_PERF = 0.5;

/** 0.1234 → "12.34%", 0.5 → "50%" (소수 둘째 자리까지, 끝 0은 뺀다) */
export function pct(v: number): string {
  const n = Number((v * 100).toFixed(2));
  return `${n.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}%`;
}

export const DIFF_NAMES = DIFFICULTIES.map((d) => DIFFS[d].name);
const potionName = (id: string) => POTIONS.find((p) => p.id === id)?.name ?? id;

// ── 사냥터 ──

/** 다 깬 판(처치 굴림을 다 쓰고 우두머리를 잡은 판)에서 장비를 하나라도 받을 확률 */
export function gearAtLeastOne(d: (typeof DIFFICULTIES)[number]): number {
  const D = DIFFS[d];
  const perRoll = D.dropChance * (1 - HUNT_POTION_SHARE);
  return 1 - (1 - D.bossDropChance) * (1 - perRoll) ** HUNT_DROP_ROLLS;
}

export function huntRows(): string[][] {
  return [
    ["우두머리를 잡으면 장비", ...DIFFICULTIES.map((d) => pct(DIFFS[d].bossDropChance))],
    [`${KILLS_PER_DROP_ROLL}마리마다 장비나 물약`, ...DIFFICULTIES.map((d) => pct(DIFFS[d].dropChance))],
    ["다 깬 판에 장비 1개 이상", ...DIFFICULTIES.map((d) => pct(Math.round(gearAtLeastOne(d) * 1000) / 1000))],
    ["쓰러지지 않고 다 깨면 기간제 꾸미기", ...DIFFICULTIES.map((d) => pct(DIFFS[d].cosmeticChance))],
    ["나오는 장비 레벨", ...DIFFICULTIES.map((d) => `Lv.${Math.max(1, DIFFS[d].dropMaxLevel - 20)}~${DIFFS[d].dropMaxLevel}`)],
  ];
}

export const potionRows = (): string[][] => DROP_POTION_SHARES.map(([id, p]) => [potionName(id), pct(p)]);

/** 별자리 잇기: 성적이 기준을 넘으면 물약 한 번 굴림 (난이도별 처치 굴림 확률 그대로) */
export const starsPotionRow = (): string[] => ["물약 1개", ...DIFFICULTIES.map((d) => pct(DIFFS[d].dropChance))];

/** 11/20 유성우 오라 (lib/rpg/meteorDrop): 기본 · 전설 별자리 완성 판 · 하루 굴림 상한 · 천장 */
export const meteorRows = (): string[][] => [
  ["맑은 밤 판 (별자리 1개 이상 완성)", pct(METEOR_P)],
  ["그 판에 전설 별자리도 완성", pct(METEOR_LEGEND_P)],
  ["하루에 굴리는 판", `앞 ${METEOR_DAY_ROLLS}판까지`],
  ["천장 (굴린 판 수)", `${METEOR_PITY}판째 확정`],
];

// ── 야근 빌딩 우두머리 상자 ──

/** maxFloor층까지 상자가 열리는 층 (55, 60, …) */
export const chestFloorsUpTo = (maxFloor: number): number[] => Array.from({ length: maxFloor }, (_, i) => i + 1).filter(isChestFloor);
/** 직급 확률 표의 마지막 구간이 시작한 다음 상자 층까지 보면 모든 구간이 나온다 */
const GRADE_TABLE_TOP = Math.max(...SG_GRADE_ODDS.map((b) => b.from)) + TOWER_BOSS_EVERY;

/**
 * 11/27 상자 층 구간마다 세트 장비 직급 확률 (「55~100층 사원급」, 「130~150층 대리급 70% · 과장급 30%」 …).
 * 상자가 열리는 우두머리 층만 본다 — from·to는 실제 상자 층, 마지막 구간은 끝이 없다
 */
export function gradeBands(maxFloor = GRADE_TABLE_TOP): { from: number; to: number | null; w: SgGradeWeights }[] {
  return sgGradeBands(chestFloorsUpTo(Math.max(maxFloor, TOWER_CHEST_FROM + TOWER_BOSS_EVERY)));
}

/** 직급 확률 글: 한 직급뿐이면 「사원급」(pure = "100%"면 「사원급 100%」), 섞이면 「대리급 70% · 과장급 30%」 */
export function gradeOddsText(w: SgGradeWeights, pure = ""): string {
  const total = w.reduce((a, x) => a + x, 0);
  const on = w.map((x, g) => [g, x] as const).filter(([, x]) => x > 0);
  if (on.length === 1) return pure ? `${SG_GRADE_NAMES[on[0][0]]} ${pure}` : SG_GRADE_NAMES[on[0][0]];
  return on.map(([g, x]) => `${SG_GRADE_NAMES[g]} ${pct(x / total)}`).join(" · ");
}

/** 상자 층 구간 글: 「55~100층」 · 한 층이면 「155층」 · 끝이 없으면 「205층부터」 */
export const floorText = (b: { from: number; to: number | null }) => (b.to === null ? `${b.from}층부터` : b.to === b.from ? `${b.from}층` : `${b.from}~${b.to}층`);

export function chestRows(): string[][] {
  // 상자 층으로 센다 (11/27 직급 표와 같이 — 101층부터라도 처음 받는 상자는 105층)
  const sealFrom = [1, 2].map((n) => chestFloorsUpTo(GRADE_TABLE_TOP).find((f) => chestSeals(f) >= n) ?? null);
  return [
    ["상자", `${TOWER_CHEST_FROM}층부터 우두머리 층마다 열려요.`],
    // 11/27 「탕비실 폐쇄」 층부터는 가방에 넣지 않고 되팔기 값으로 (lib/rpg/service settleTowerRun)
    ["물약", `1개 ${pct(1 - CHEST_TWO_POTIONS)}, 2개 ${pct(CHEST_TWO_POTIONS)}예요. ${NO_POTION_FROM}층부터 상자에서 나온 물약은 바로 되팔기 값으로 포인트가 돼요.`],
    ["결재 서류", `늘 나와요. ${TOWER_CHEST_FROM}층 상자는 ${chestDocs(TOWER_CHEST_FROM)}장, 10층마다 1장씩 늘어요.`],
    ["인감 도장", sealFrom[0] ? `${sealFrom[0]}층부터 ${chestSeals(sealFrom[0])}개${sealFrom[1] ? `, ${sealFrom[1]}층부터 ${chestSeals(sealFrom[1])}개` : ""}예요.` : "나오지 않아요."],
    ["세트 장비", `${pct(SG_CHEST_CHANCE)}예요. 못 받은 횟수가 쌓여도 확률은 그대로예요.`],
    ["꾸미기", `${pct(CHEST_COSMETIC_CHANCE)}예요.`],
  ];
}

export const gradeRows = (): string[][] => gradeBands().map((b) => [floorText(b), gradeOddsText(b.w, "100%")]);

/** 세트 장비 부위 비율 (장신구 두 칸은 합쳐서) */
export function pieceRows(): string[][] {
  const total = SG_PIECES.reduce((n, p) => n + SG_PIECE_WEIGHTS[p], 0);
  const by = new Map<string, number>();
  for (const p of SG_PIECES) by.set(SG_PIECE_LABEL[p], (by.get(SG_PIECE_LABEL[p]) ?? 0) + SG_PIECE_WEIGHTS[p]);
  return [...by].map(([name, w]) => [name, pct(w / total)]);
}
export const setShare = () => pct(1 / SG_TOWER_SETS.length);
export const legendOption = () => ({ grade: SG_GRADE_NAMES[3], chance: pct(SG_LEGEND_CHANCE) });

/** 꾸미기 등급 비율 (층 구간마다 바뀌는 곳에서 끊는다 — 11/27 직급 표처럼 실제 상자 층으로: 55~100층 …) */
export function cosTierRows(): { head: string[]; rows: string[][] } {
  const bands: { from: number; to: number | null; w: readonly number[] }[] = [];
  for (const f of chestFloorsUpTo(GRADE_TABLE_TOP)) {
    const w = cosTierWeights(f);
    const last = bands[bands.length - 1];
    if (last && last.w.join() === w.join()) last.to = f;
    else bands.push({ from: f, to: f, w });
  }
  if (bands.length) bands[bands.length - 1].to = null;
  const head = ["상자 층", ...COS_TIER_NAMES];
  const rows = bands.map((b) => {
    const total = b.w.reduce((a, x) => a + x, 0);
    return [floorText(b), ...b.w.map((x) => (x > 0 ? pct(x / total) : "없어요"))];
  });
  return { head, rows };
}

export function cosDaysRows(): string[][] {
  const total = COS_DAYS.reduce((a, [, w]) => a + w, 0);
  return COS_DAYS.map(([d, w]) => [`${d}일`, pct(w / total)]);
}

// ── 강화 ──

/** 강화 표 머리 (11/20 하락 없음 → 「실패하면」 칸 대신 증폭권·천장) */
export const ENHANCE_HEAD = ["목표", "성공", "증폭권 쓰면", "천장", "포인트"];
export function enhanceRows(): string[][] {
  const out: string[][] = [];
  // 11/19 강화 개편: 비용(포인트)도 같이 보여 준다. 11/20 증폭권(장수 → 확률)·천장(연속 실패 횟수)
  for (let t = 1; t < ENHANCE_TABLE.length; t++) {
    const n = ampNeed(t);
    const pity = pityOf(t);
    out.push([`+${t}`, pct(ENHANCE_TABLE[t].rate), n ? `${n}장으로 ${pct(enhanceRate(t, true))}` : "—", pity ? `${pity}번` : "—", `${ENHANCE_TABLE[t].cost.toLocaleString("ko-KR")}P`]);
  }
  return out;
}
export const enhanceAmpMul = () => `${ENH_AMP_MUL}배`;

/**
 * 11/19 강화 승계: 재료(직급·강화) → 받는 직급마다 받는 강화. 받은 뒤 기본 능력치가 재료보다 떨어지지 않는 가장 낮은 단계 (갑옷 기준).
 * head = [재료, 대리급, 과장급, 임원급], 더 높은 직급만 받을 수 있어 아래·같은 직급 칸은 「—」
 */
export function inheritRows(): { head: string[]; rows: string[][] } {
  const grades = [0, 1, 2, 3] as const;
  const head = ["재료", ...grades.slice(1).map((g) => SG_GRADE_NAMES[g])];
  const rows: string[][] = [];
  for (const from of [0, 1, 2] as const)
    for (const e of [5, 10, 15]) {
      const cells = grades.slice(1).map((to) => {
        if (to <= from) return "—";
        const m = inheritTo(from, e, to);
        return m > 0 ? `+${m}` : "옮길 게 없어요";
      });
      rows.push([`${SG_GRADE_NAMES[from]} +${e}`, ...cells]);
    }
  return { head, rows };
}

// ── 낚시·채집 ──

const RARITIES: Rarity[] = [1, 2, 3, 4, 5];
export function rarityRows(): string[][] {
  const total = RARITIES.reduce((n, r) => n + RARITY_WEIGHT[r], 0);
  return RARITIES.map((r) => [RARITY_LABEL[r], String(RARITY_WEIGHT[r]), pct(RARITY_WEIGHT[r] / total)]);
}

const PERK_GRADES = ["silver", "gold", "legend", "mythic"] as const;
/** 낚시·채집 갈래 칭호 등급별 확률 */
export const perkRows = (group: "fish" | "forage"): string[][] => PERK_GRADES.map((g) => [TITLE_GRADE_NAMES[g], pct(PERK_VALUES[group][g])]);

/** 아주 작은 확률: 「1/40,000(0.0025%)」 (pct는 소수 둘째 자리까지라 0%로 보인다) */
export function oneIn(v: number): string {
  const p = Number((v * 100).toPrecision(2)).toLocaleString("ko-KR", { maximumFractionDigits: 8 });
  return `1/${Math.round(1 / v).toLocaleString("ko-KR")}(${p}%)`;
}

export const forageFacts = () => ({
  // 11/28 물에 빠진 꾸미기 1/40,000 · 기간제 (기간표는 상자 꾸미기와 같다 — cosDaysRows)
  sunken: oneIn(SUNKEN_CHANCE),
  sunkenAuto: oneIn(SUNKEN_CHANCE_AUTO),
  sunkenDays: COS_DAYS.map(([d, w]) => `${d}일 ${pct(w / COS_DAYS.reduce((a, [, x]) => a + x, 0))}`).join(" · "),
  /** 11/19 자동 낚시: 찌를 올리는 간격과 한 번에 걸릴 확률 (lib/forage/auto) */
  autoEvery: `${Math.round(AUTO_FISH_EVERY_MS / 1000)}초`,
  autoCatch: pct(AUTO_CATCH_CHANCE),
  /** 12/10 요트 갑판 낚시: 함께 낚시 · 선장 보너스 (lib/yacht/captain) */
  together: pct(YACHT_TOGETHER_SPEED),
  captainCoast: `입질 +${pct(YACHT_CAPTAIN.coast.speed)} · 희귀 +${pct(YACHT_CAPTAIN.coast.rare)}`,
  captainOpen: `입질 +${pct(YACHT_CAPTAIN.open.speed)} · 희귀 +${pct(YACHT_CAPTAIN.open.rare)}`,
  /** 12/10 먼바다 자동 낚시 전설 4종·만타가오리 (한 마리마다, 조건이 맞을 때 — lib/yacht/openSeaFish OPEN_SEA_AUTO_P) */
  openSeaAuto: Object.entries(OPEN_SEA_AUTO_P)
    .map(([id, p]) => `${speciesById(id)?.name ?? id} ${oneIn(p)}`)
    .join(" · "),
  highTide: pct(SEA_HIGH_TIDE_BIG),
  gatherDouble: pct(GATHER_DOUBLE),
  festBoost: `${FEST_RARE_BOOST}배`,
});

// ── 바닷가 갈매기 ──

export const gullRows = (): string[][] => [
  ["갈매기 과자", `깃털 ${pct(FEATHER_CHANCE)}`],
  ["매운 새우 과자", `깃털 ${pct(FEATHER_CHANCE * (1 - RED_FEATHER_SHARE))}, 붉은 깃털 ${pct(FEATHER_CHANCE * RED_FEATHER_SHARE)}`],
];

// ── 소원 분수 ──

export const wishRows = (): string[][] => WISH_LUCK_TABLE.map((l) => [l.title, pct(l.chance / 100)]);
export const wishBonus = () => ({ jackpot: pct(WISH_BONUS_JACKPOT), sparkle: pct(WISH_BONUS_SPARKLE), none: pct(1 - WISH_BONUS_JACKPOT - WISH_BONUS_SPARKLE) });

// ── 황금 고블린 ──

export const goblinFacts = () => ({
  gap: `${GOBLIN_GAP_MIN_MS / 3_600_000}~${GOBLIN_GAP_MAX_MS / 3_600_000}시간`,
  life: GOBLIN_LIFE_MS % 60_000 === 0 ? `${GOBLIN_LIFE_MS / 60_000}분` : `${GOBLIN_LIFE_MS / 1000}초`,
  /** 11/26 나타나는 맵 */
  maps: GOBLIN_MAP_ODDS.map((o) => `${MAP_NAME[o.map]} ${pct(o.p)}`).join(", "),
  // 11/19 보통 300~1,000P(10P 단위로 고르게) + 드물게 대박 2,000P
  points: `${GOBLIN_POINTS_MIN.toLocaleString("en-US")}~${GOBLIN_POINTS_MAX.toLocaleString("en-US")}P`,
  normal: pct(1 - GOBLIN_JACKPOT_CHANCE),
  jackpot: `${GOBLIN_JACKPOT_POINTS.toLocaleString("en-US")}P`,
  jackpotChance: pct(GOBLIN_JACKPOT_CHANCE),
  avg: `${Math.round(GOBLIN_POINTS_AVG).toLocaleString("en-US")}P`,
});

// ── 크리스마스 선물상자 ──

export function xmasRows(): string[][] {
  const live = XMAS_BOX_TABLE.filter((r) => r.weight > 0);
  const total = live.reduce((n, r) => n + r.weight, 0);
  return live.map((r) => [itemById(r.id)?.name ?? r.id, pct(r.weight / total)]);
}
export const xmasFallback = () => `${itemName(XMAS_BOX_FALLBACK.itemId)} ${XMAS_BOX_FALLBACK.count}개`;

// ── 행운권 ──

export const lotteryRows = (): string[][] => LOTTERY_SPLIT.map((p, i) => [`${i + 1}등`, `${p}%`]);
/** 산 사람이 n명일 때 한 사람이 어느 등수든 당첨될 확률 */
export const lotteryAny = (n: number) => (n <= 0 ? 0 : Math.min(1, LOTTERY_SPLIT.length / n));

// ── 무작위 염색권 ──

const DYE_ITEMS = ITEMS.filter((i) => i.kind === "dye" && i.dye?.mode === "random");
export function dyeRows(): string[][] {
  return DYE_ITEMS.flatMap((i) => {
    if (i.dye?.mode !== "random") return [];
    const spec = DYE_TIERS[i.dye.tier as DyeTier];
    if (!spec) return [];
    const total = spec.special.kinds.reduce((n, [, w]) => n + w, 0);
    const kinds = [...spec.special.kinds]
      .sort((a, b) => b[1] - a[1])
      .map(([k, w]) => `${DYE_SPECIAL_NAMES[k as DyeSpecial]} ${pct(Math.round((w / total) * 1000) / 1000)}`)
      .join(", ");
    return [[i.name, pct(spec.special.rate / 10_000), kinds]];
  });
}
