import { FARM_FISH_IDS, gradedPrice, speciesById, type Rarity, type Species } from "./catalog";
import { autoCandidates, autoRareFactor } from "./auto";
import { conditionsAt, hash01, rollSize10, weightOf } from "./rules";

// 12/9 바닷가 달물결 양식장 자동 낚시 표 (순수 함수 — 서버가 쓰고 테스트한다).
// 양식장 자리에서는 시간·날씨·계절로 바뀌는 바다 후보 대신 이 고정 표로 뽑는다.
// 종: 바다 물고기 중 자동 낚시로 나오는 것(잡동사니·직접 낚시 전용·유령 고래 비늘 빼고) + 양식장 전용 3종(전복·다금바리·황금 넙치).
// 조건(참돔 새벽·해질녘, 문어 궂은 날, 대방어 가을·겨울 …)은 보지 않는다 — 양식장은 늘 같다.
//
// 등급 몫 (운영자 12/9): 희귀 4% · 아주 희귀 0.6% · 전설 0.05% (처음 안 52/38/8/1.7/0.3보다 낮게).
// 흔함·보통 몫은 한 마리 평균 파는 값이 바다 자동 낚시 평균(seaAutoEv)보다 약 7.5% 높게 맞췄다 (5~10% 사이 — farmFish.test).
// 자동으로 낚은 건 등급(대물·월척)이 없어 파는 값 = gradedPrice(종, 보통) = round(종 값 × 1.5).

/** 등급별 몫 (합 1) */
export const FARM_TIER_P: Record<Rarity, number> = {
  1: 0.66,
  2: 0.2935,
  3: 0.04,
  4: 0.006,
  5: 0.0005,
};

/** 등급 안 나눔 무게 (광어·우럭은 양식 단골이라 보통 등급 안에서 더 자주) */
const FARM_WEIGHTS: Record<Rarity, readonly [string, number][]> = {
  1: [
    ["f_mackerel", 30],
    ["f_horsemack", 30],
    ["f_mangdung", 20],
    ["f_halfbeak", 20],
  ],
  2: [
    ["f_flounder", 26],
    ["f_rockfish", 24],
    ["f_mullet", 14],
    ["f_greenling", 12],
    ["f_bollak", 12],
    ["f_puffer", 12],
  ],
  3: [
    ["f_abalone", 1.4],
    ["f_redbream", 1],
    ["f_cuttle", 0.8],
    ["f_octopus", 0.8],
  ],
  4: [
    ["f_yellowtail", 1],
    ["f_dageumbari", 1],
  ],
  5: [["f_goldflounder", 1]],
};

/** 양식장 뽑기 표 (종 하나마다 확률 p, 합 1 — 흔함 → 전설 차례) */
export const FARM_FISH_TABLE: readonly { id: string; p: number }[] = ([1, 2, 3, 4, 5] as const).flatMap((r) => {
  const list = FARM_WEIGHTS[r];
  const sum = list.reduce((n, [, w]) => n + w, 0);
  return list.map(([id, w]) => ({ id, p: (FARM_TIER_P[r] * w) / sum }));
});
const FARM_SPECIES: readonly Species[] = FARM_FISH_TABLE.map((x) => {
  const s = speciesById(x.id);
  if (!s) throw new Error(`farmFish: 모르는 종 ${x.id}`);
  return s;
});
/** 양식장 전용 종 (표에 꼭 들어 있다) */
export const FARM_ONLY_IDS: readonly string[] = FARM_FISH_IDS;

/** 양식장 뽑기 (rand: [0,1)) */
export function farmFishPick(rand: number): Species {
  let x = rand;
  for (let i = 0; i < FARM_FISH_TABLE.length; i++) if ((x -= FARM_FISH_TABLE[i].p) < 0) return FARM_SPECIES[i];
  return FARM_SPECIES[FARM_SPECIES.length - 1];
}

/** k번째 시도에 걸린 물고기 (lib/forage/auto rollAutoCatch와 같은 열쇠·크기 규칙 — 같은 입력 → 같은 결과) */
export function rollFarmCatch(seed: number, k: number, at: number): { id: string; size: number; at: number } {
  const s = farmFishPick(hash01(`auto|${seed}|${k}|sp`));
  return { id: s.id, size: rollSize10(s, hash01(`auto|${seed}|${k}|sz`)), at };
}

/** 자동으로 낚은 한 마리 파는 값 (등급 없음) */
export const autoSellValue = (s: Species): number => gradedPrice(s, 0);

/** 양식장 한 마리 평균 값 (기본 파는 값) */
export const farmFishEv = (value: (s: Species) => number = autoSellValue): number => FARM_FISH_TABLE.reduce((n, x, i) => n + x.p * value(FARM_SPECIES[i]), 0);
/** 양식장 한 마리 평균 파는 값 */
export const FARM_FISH_EV = farmFishEv();

/** 바다 자동 낚시 평균을 셀 때 쓰는 해 (2026년 KST 1월 1일부터 1년, 10분마다 — 계절·날씨 30분 칸·시간대가 고루 들어간다) */
const EV_START = Date.UTC(2025, 11, 31, 15);
const EV_STEP_MS = 10 * 60_000;
const EV_SPAN_MS = 365 * 86_400_000;
const seaEvCache = new Map<(s: Species) => number, number>();

/**
 * 바다 자동 낚시 한 마리 평균 값: 1년 동안의 조건(conditionsAt)마다 pickAuto(autoCandidates("sea", 조건))와 같은 무게(희귀 배율 autoRareFactor 포함)로
 * Σ p·값을 계산해 평균. 조건마다 해석적으로 (같은 조건은 한 번만 계산)
 */
export function seaAutoEv(value: (s: Species) => number = autoSellValue): number {
  const hit = seaEvCache.get(value);
  if (hit !== undefined) return hit;
  const byCond = new Map<string, number>();
  let sum = 0;
  let n = 0;
  for (let t = EV_START; t < EV_START + EV_SPAN_MS; t += EV_STEP_MS) {
    const c = conditionsAt(t);
    const key = `${c.phase}|${c.weather}|${c.season}`;
    let ev = byCond.get(key);
    if (ev === undefined) {
      const list = autoCandidates("sea", c);
      const f = autoRareFactor(list);
      const w = (s: Species) => weightOf(s) * (s.rarity >= 3 ? f : 1);
      const total = list.reduce((m, s) => m + w(s), 0);
      ev = total > 0 ? list.reduce((m, s) => m + (w(s) / total) * value(s), 0) : 0;
      byCond.set(key, ev);
    }
    sum += ev;
    n++;
  }
  const out = sum / n;
  seaEvCache.set(value, out);
  return out;
}
/** 바다 자동 낚시 한 마리 평균 파는 값 (시험·보고) */
export const SEA_AUTO_EV = (): number => seaAutoEv();
