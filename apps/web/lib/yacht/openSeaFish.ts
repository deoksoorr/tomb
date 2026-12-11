import { SELL_MULT } from "../forage/catalog";
import { OPEN_SEA_FISH, type OpenSeaFish, type OpenSeaGroup } from "../forage/openSeaData";
import { conditionsAt, type Cond } from "../forage/rules";

// 12/9 요트 2차 「먼바다」 전용 물고기 40종 — 뽑기 확률·평균 값 (순수 함수). 12/10 게임에 연결:
//  종 표 = lib/forage/openSeaData (카탈로그 Species·도감 「먼바다」 칸), 낚기(직접·자동 정산) = lib/forage/openSea, 레시피 20 = lib/cooking/catalog (OPEN_SEA 줄).
// 표·그림 시안: ~/Desktop/목요일작업/요트시안/먼바다물고기 (표.md · 아이콘 시트 · 레시피 카드). 아이콘 그림은 game/sprites/openSeaFishIcons.ts (id가 같다).
//
// 먼바다 낚시 = 요트를 어장(물새 떼·물 끓음) 위에 세우고 닻을 내린 뒤 갑판에서 낚는다. 「큰 어군」(금빛 물결)은 드물게 뜨고 희귀 쪽이 두껍다.
// 묶음: 일반 16 (어느 어장이나) · 큰 어군 전용 10 · 시간·계절·날씨 10 · 전설 4.
// 값은 바닷가 물고기와 같은 줄 (흔함 3~5 · 보통 8~10 · 희귀 18~22 · 아주 희귀 44~48 · 전설 120~140). 파는 값 = 값 × 1.5 (자동으로 낚은 것, 등급 없음).
// 한 마리 평균 파는 값은 양식장(FARM_FISH_EV ≈ 9.25P)과 비슷하게 (평범한 어장 ≈ 8.5P · 큰 어군 ≈ 12.7P · 큰 어군 몫 15%로 섞으면 ≈ 9.1P — openSeaFish.test).
// 시간당 수입(요트 시안 기준 바닷가 230P · 먼바다 460P)은 한 마리 값이 아니라 낚는 빠르기·자리 수로 맞춘다.

export { OPEN_SEA_FISH, OPEN_SEA_GROUP_LABEL, type OpenSeaFish, type OpenSeaGroup } from "../forage/openSeaData";
const BY_ID = new Map(OPEN_SEA_FISH.map((f) => [f.id, f]));
export const openSeaFishById = (id: string): OpenSeaFish | undefined => BY_ID.get(id);

/** 파는 값 (자동으로 낚은 것, 등급 없음) */
export const openSeaSell = (f: Pick<OpenSeaFish, "price">): number => Math.round(f.price * SELL_MULT);

// ── 확률 (12/10 운영자 확정: 큰 어군 몫 15% · 직접 낚시 대물·월척 됨 · 5m 넘는 종은 FIXED_P) ──
// 한 번 낚을 때: ① 전설·5m 넘는 종 — 조건이 맞으면 LEGEND_P (5m 넘는 종은 FIXED_P) · ② 나머지는 등급 몫(OPEN_SEA_TIER_P)으로 등급을 고르고 ③ 그 등급에서 지금 나올 수 있는 종 중 무게로.
// 무게: 일반 1 · 시간·계절·날씨 1.5 (조건이 맞을 때 눈에 띄게) · 큰 어군 전용 2 (큰 어군에서 주인공). 그 등급에 나올 종이 없으면 아래 등급으로.

export type OpenSeaGround = "normal" | "big";
export const OPEN_SEA_TIER_P: Record<OpenSeaGround, Record<1 | 2 | 3 | 4, number>> = {
  normal: { 1: 0.76, 2: 0.21, 3: 0.026, 4: 0.004 },
  big: { 1: 0.5, 2: 0.38, 3: 0.1, 4: 0.02 },
};
/** 조건이 맞는 전설 하나마다 한 번 낚을 때 확률 (평범한 어장 · 큰 어군) */
export const LEGEND_P: Record<OpenSeaGround, number> = { normal: 0.0006, big: 0.0015 };
/**
 * 12/10 운영자 확정: 5m 넘게 자랄 수 있는 종은 따로 정한 아주 낮은 확률 (어장 상관없이 같음 — 「가장 큰 물고기」 5m·10m 칭호 몫).
 * 고래상어 0.002% · 대왕오징어 0.006% · 만타가오리 0.008% · 산갈치 0.01% (황금 청새치는 최대 5m라 5m는 사실상 안 나온다 — 전설 값 그대로).
 * 만타가오리는 아주 희귀 등급 몫에서 빼 고정 확률로 (그 몫은 같은 등급 다른 종 — 칼퇴 황새치 등 — 이 나눠 가진다), 전설에서 빠진 몫은 나머지 등급이 나눠 가진다
 */
export const FIXED_P: Readonly<Record<string, number>> = { os_whaleshark: 0.00002, os_giantsquid: 0.00006, os_manta: 0.00008, os_oarfish: 0.0001 };
/** 그 종의 고정 확률 (전설은 FIXED_P 아니면 LEGEND_P, 나머지는 FIXED_P에 있을 때만 — 없으면 null: 등급 몫으로) */
export const fixedP = (f: Pick<OpenSeaFish, "id" | "group">, ground: OpenSeaGround): number | null => FIXED_P[f.id] ?? (f.group === "legend" ? LEGEND_P[ground] : null);
/** 전설 한 마리의 한 번 낚을 때 확률 */
export const legendP = (id: string, ground: OpenSeaGround): number => FIXED_P[id] ?? LEGEND_P[ground];
const GROUP_W: Record<OpenSeaGroup, number> = { common: 1, cond: 1.5, big: 2, legend: 1 };
/** 평균을 낼 때 큰 어군에서 낚는 몫 (어군 출현·지속 시안 기준 제안) */
export const OPEN_SEA_BIG_SHARE = 0.15;

/** 지금 조건·어장에서 나올 수 있는가 */
export function openSeaFits(f: OpenSeaFish, c: Cond, ground: OpenSeaGround): boolean {
  if (f.bigOnly && ground !== "big") return false;
  if (f.time && !f.time.includes(c.phase)) return false;
  if (f.weather && !f.weather.includes(c.weather)) return false;
  if (f.season && !f.season.includes(c.season)) return false;
  return true;
}

const tableMemo = new Map<string, readonly { id: string; p: number }[]>();
/** 한 번 낚을 때 종마다 확률 (합 1 — 조건·어장마다 한 번만 계산해 둔다. 받은 배열은 고치지 않는다) */
export function openSeaTable(c: Cond, ground: OpenSeaGround): readonly { id: string; p: number }[] {
  const key = `${c.phase}|${c.weather}|${c.season}|${ground}`;
  const hit = tableMemo.get(key);
  if (hit) return hit;
  const res = openSeaTableRaw(c, ground);
  tableMemo.set(key, res);
  return res;
}
function openSeaTableRaw(c: Cond, ground: OpenSeaGround): { id: string; p: number }[] {
  const out: { id: string; p: number }[] = [];
  // 전설·고정 확률 종 (FIXED_P) 먼저, 나머지를 등급 몫으로
  const fixed = OPEN_SEA_FISH.filter((f) => fixedP(f, ground) !== null && openSeaFits(f, c, ground));
  for (const f of fixed) out.push({ id: f.id, p: fixedP(f, ground)! });
  let rest = 1 - fixed.reduce((n, f) => n + fixedP(f, ground)!, 0);
  // 등급 몫 (나올 종이 없는 등급은 아래 등급으로 넘긴다)
  const tiers = [4, 3, 2, 1] as const;
  let carry = 0;
  for (const t of tiers) {
    const list = OPEN_SEA_FISH.filter((f) => fixedP(f, ground) === null && f.rarity === t && openSeaFits(f, c, ground));
    const share = OPEN_SEA_TIER_P[ground][t] + carry;
    if (!list.length) {
      carry = share;
      continue;
    }
    carry = 0;
    const sum = list.reduce((n, f) => n + GROUP_W[f.group], 0);
    for (const f of list) out.push({ id: f.id, p: (rest * share * GROUP_W[f.group]) / sum });
  }
  const total = out.reduce((n, x) => n + x.p, 0);
  rest = total > 0 ? 1 / total : 1;
  return out.map((x) => ({ id: x.id, p: x.p * rest }));
}

/**
 * 12/10 운영자 확정 (3번 안): 전설 4종·만타가오리는 나오는 조건(시간·날씨·계절·큰 어군 전용) 밖에서도 아주 드물게 (12/14 주부터 — lib/forage/fishRankRule autoFishCapOn).
 *  - 자동 낚시: 조건을 보지 않고 늘 이 확률 (평범한 어장·큰 어군 같게). 다섯 값 합 = 0.02% (1/5,000).
 *    다 자란 최대 크기 순서대로 희박하게 (황금 청새치 5m → 만타가오리 6m → 산갈치 8m → 대왕오징어 10m → 고래상어 12m)
 *  - 직접 낚시: 조건이 맞으면 원래 확률(LEGEND_P·FIXED_P), 아니어도 이 확률의 OPEN_SEA_DIRECT_MUL배. 어느 때든 자동의 2배 아래로는 내려가지 않는다
 *    (만타가오리는 조건이 맞을 때 원래 0.008%가 자동 2배 0.012%보다 낮아 0.012%로)
 * 더하거나 뺀 몫은 나머지 종이 비율대로 나눠 가진다 (나머지 종끼리 비율 그대로 — 한 마리 평균 값이 거의 같다)
 */
export const OPEN_SEA_AUTO_P: Readonly<Record<string, number>> = {
  os_goldmarlin: 0.00008,
  os_manta: 0.00006,
  os_oarfish: 0.000035,
  os_giantsquid: 0.00002,
  os_whaleshark: 0.000005,
};
/** 직접 낚시는 언제나 자동 확률의 이 배 이상 */
export const OPEN_SEA_DIRECT_MUL = 2;

/** 다섯 종을 정한 확률로 두고 나머지 종을 비율대로 다시 나눈 표 (합 1, 표 차례: 직접 낚시 표 차례 + 조건 밖이라 없던 종은 앞에) */
function withRareFixed(base: readonly { id: string; p: number }[], pOf: (id: string, fit: number | null) => number): { id: string; p: number }[] {
  const ids = Object.keys(OPEN_SEA_AUTO_P);
  const fitP = new Map(base.filter((x) => x.id in OPEN_SEA_AUTO_P).map((x) => [x.id, x.p]));
  const fixed = ids.map((id) => ({ id, p: pOf(id, fitP.get(id) ?? null) }));
  const sumFixed = fixed.reduce((n, x) => n + x.p, 0);
  const others = base.filter((x) => !(x.id in OPEN_SEA_AUTO_P));
  const rest = others.reduce((n, x) => n + x.p, 0);
  const k = rest > 0 ? (1 - sumFixed) / rest : 0;
  return [...fixed, ...others.map((x) => ({ id: x.id, p: x.p * k }))];
}

const autoMemo = new Map<string, readonly { id: string; p: number }[]>();
/** 자동 낚시 표 (12/14 주부터): 다섯 종은 조건·어장과 상관없이 OPEN_SEA_AUTO_P */
export function openSeaAutoTable(c: Cond, ground: OpenSeaGround): readonly { id: string; p: number }[] {
  const key = `${c.phase}|${c.weather}|${c.season}|${ground}`;
  const hit = autoMemo.get(key);
  if (hit) return hit;
  const res = withRareFixed(openSeaTable(c, ground), (id) => OPEN_SEA_AUTO_P[id]);
  autoMemo.set(key, res);
  return res;
}

const directMemo = new Map<string, readonly { id: string; p: number }[]>();
/** 직접 낚시 표 (12/14 주부터): 다섯 종은 조건이 맞으면 원래 확률, 아니어도 자동의 2배 (어느 때든 자동의 2배 이상) */
export function openSeaDirectTable(c: Cond, ground: OpenSeaGround): readonly { id: string; p: number }[] {
  const key = `${c.phase}|${c.weather}|${c.season}|${ground}`;
  const hit = directMemo.get(key);
  if (hit) return hit;
  const res = withRareFixed(openSeaTable(c, ground), (id, fit) => Math.max(fit ?? 0, OPEN_SEA_AUTO_P[id] * OPEN_SEA_DIRECT_MUL));
  directMemo.set(key, res);
  return res;
}

/** 그 조건 한 마리 평균 파는 값 */
export const openSeaEvAt = (c: Cond, ground: OpenSeaGround): number => openSeaTable(c, ground).reduce((n, x) => n + x.p * openSeaSell(openSeaFishById(x.id)!), 0);

/** 1년(10분마다 — 계절·날씨·시간대가 고루) 평균 한 마리 파는 값 */
const EV_START = Date.UTC(2025, 11, 31, 15);
export function openSeaEv(ground: OpenSeaGround): number {
  const by = new Map<string, number>();
  let sum = 0;
  let n = 0;
  for (let t = EV_START; t < EV_START + 365 * 86_400_000; t += 10 * 60_000) {
    const c = conditionsAt(t);
    const k = `${c.phase}|${c.weather}|${c.season}`;
    let ev = by.get(k);
    if (ev === undefined) {
      ev = openSeaEvAt(c, ground);
      by.set(k, ev);
    }
    sum += ev;
    n++;
  }
  return sum / n;
}
/** 큰 어군 몫을 섞은 평균 */
export const openSeaEvMixed = (): number => openSeaEv("normal") * (1 - OPEN_SEA_BIG_SHARE) + openSeaEv("big") * OPEN_SEA_BIG_SHARE;
