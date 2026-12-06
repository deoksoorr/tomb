import type { GearSlot } from "../rpg/catalog";
import { grantSgDrops } from "../rpg/enhance";
import { rollOptions } from "../rpg/setGearRoll";
import { equippedSg, SG_PIECES, SG_SETS, setCounts, sgSpec, type SgGrade } from "../rpg/setGear";
import type { CharacterState, Drop } from "../rpg/types";

// 12/5 달물결 심해 2단계 「심해 출장 패키지」 잠수 장비 (기획서 「잠수 장비 세트」·「장비 · 드롭 · 판 규칙」 처음 값 그대로).
//  - 사냥 장비창 다섯 칸(무기·갑옷·머리·장신구 2)에 그대로 끼는 세트 장비 5번째 세트 (lib/rpg/setGear SG_SETS "deep", 순번 4)
//  - 기본 능력치 = 세트 장비 대리급(×1.5), 랜덤 옵션 2줄(대리급 범위). 강화·승계·옵션 다시 굴리기·분해는 다른 세트와 같다
//  - 세트 효과는 심해 구역 안에서만 (deepSetFx) — 야근 빌딩·일반 사냥터의 세트 효과(activeSets)에는 없다
//
// 각 행선지에서 부르는 법 (판 끝 서버, 같은 판 시드 굴림 r):
//   심해 잠수 「심해 수문장」 처치마다: const spec = rollDeepGear(r, DEEP_GEAR_ODDS.warden)  — 판당 DEEP_GEAR_ODDS.wardenMaxPerRun개까지
//   난파선 무덤 잠긴 상자마다:          rollDeepGear(r, DEEP_GEAR_ODDS.lockedChest)
//   결재권자 끝난 판 · 처치:           trenchLoot(…).gearChances → rollDeepGearMany (DEEP_GEAR_ZONE_ODDS.trenchRun·trenchKill)
//   나온 spec(드롭 id, null이면 없음)들을 모아 store.update 안에서 addDeepGear(state, specs) → { state, drops } (가방이 차면 분해 재료로 바뀐다)
//   잠수 가방 규칙(산소 0이면 장비 절반 확률로 잃음 · 5부위 효과면 keepBag)은 그 판을 맡은 쪽이 specs를 고른 뒤 부른다.

/** 세트 순번 (SG_SETS) */
export const DEEP_SET_INDEX = SG_SETS.indexOf("deep");
/** 심해 출장 패키지는 대리급으로만 나온다 */
export const DEEP_GEAR_GRADE: SgGrade = 1;

/** 드롭 확률 (기획서 표 — 12/6 강점 정리: 잠수 장비는 결재권자가 가장 잘 나오고, 나머지 셋은 ★67 보통 판 한 판 약 9%) */
export const DEEP_GEAR_ODDS = {
  /** 심해 잠수 「심해 수문장」(100m마다) 처치당 (12/6 4% → 3% — 300m 판 약 8.7%) */
  warden: 0.03,
  /** 수문장 드롭은 판당 최대 */
  wardenMaxPerRun: 2,
  /** 난파선 무덤(250~450m) 잠긴 상자당 (12/6 6% → 2%) */
  lockedChest: 0.02,
  /** 결재권자 피해 구간 100(처치) 상자 (옛 값 — 지금 결재권자는 DEEP_GEAR_ZONE_ODDS.trenchRun·trenchKill) */
  bossTop: 0.1,
} as const;

/**
 * 12/6 운영자 「심해 장비는 어디서나 다 나오게」: 행선지마다 드롭 확률 (한 판 최대 DEEP_GEAR_MAX_PER_RUN개).
 * 12/6 강점 정리 「잠수 장비는 다 나오되 결재권자가 확률이 제일 높게」 — 나머지 셋은 ★67 보통 판 한 판 약 9%:
 *  - 유람선: 1·2층 보스 처치 2% · 3층 「선상 회식 부장」 5% (다 깨면 약 8.8%)
 *  - 산호 미로: 지킨 거점 상자마다 2% · 「해류의 주인 대왕문어」 3% (다 깨면 약 8.7%)
 *  - 심해 잠수: 수문장 3% · 잠긴 상자 2% (위 DEEP_GEAR_ODDS — 300m 약 8.7%)
 *  - 해구의 결재권자: 12/6 운영자 「허들 없애기」 — 피해 상자 확률(상자마다 6%) 대신 판이 끝나면 피해·버틴 시간과 상관없이 15% 한 번
 *    (쓰러져도 — 시작 직후 그만두기만 빼고, lib/deep/cosRules deepRunDone) + 처치하면 15% 한 번 더
 */
export const DEEP_GEAR_ZONE_ODDS = { shipBoss: 0.02, shipBujang: 0.05, coralCap: 0.02, coralBoss: 0.03, trenchRun: 0.15, trenchKill: 0.15 } as const;
export const DEEP_GEAR_MAX_PER_RUN = 2;
/** 여러 번 굴려 판당 최대 max개 (chances 순서대로 — 같은 r이면 같은 결과) */
export function rollDeepGearMany(r: () => number, chances: readonly number[], max = DEEP_GEAR_MAX_PER_RUN): string[] {
  const out: string[] = [];
  for (const c of chances) {
    if (out.length >= max) break;
    const spec = rollDeepGear(r, c);
    if (spec) out.push(spec);
  }
  return out;
}
/** 유람선 깬 층 수 → 층 보스 굴림 확률 (1·2층 2%, 3층 회식 부장 5%) */
export const shipGearChances = (floors: number): number[] =>
  [DEEP_GEAR_ZONE_ODDS.shipBoss, DEEP_GEAR_ZONE_ODDS.shipBoss, DEEP_GEAR_ZONE_ODDS.shipBujang].slice(0, Math.max(0, Math.min(3, Math.floor(floors))));
/** 산호 미로 지킨 거점 수·대왕문어 처치 → 굴림 확률 */
export const coralGearChances = (held: number, boss: boolean): number[] => [
  ...Array.from({ length: Math.max(0, Math.min(3, Math.floor(held))) }, () => DEEP_GEAR_ZONE_ODDS.coralCap),
  ...(boss ? [DEEP_GEAR_ZONE_ODDS.coralBoss] : []),
];

/** 부위 무작위 다섯 (장신구 두 종류 따로 — 산소통·수심계) */
export function rollDeepGearSpec(r: () => number): string {
  const p = Math.min(SG_PIECES.length - 1, Math.floor(r() * SG_PIECES.length));
  const { o, L } = rollOptions(r, SG_PIECES[p], DEEP_GEAR_GRADE);
  return sgSpec({ s: DEEP_SET_INDEX, p, g: DEEP_GEAR_GRADE, o, L });
}

/**
 * 잠수 장비 한 번 굴리기: chance 확률로 드롭 id(sgSpec — 세트·부위·대리급·옵션 2줄), 아니면 null.
 * 난수는 확률 1번을 늘 쓰고, 나오면 부위 1번 + 옵션 (같은 시드면 같은 결과 — 화면·서버가 같은 값)
 */
export function rollDeepGear(r: () => number, chance: number): string | null {
  if (r() >= chance) return null;
  return rollDeepGearSpec(r);
}

/** 드롭 id → 세트 장비 드롭 한 줄 (판 결과 drops에 그대로 싣는다) */
export const deepGearDrop = (spec: string): Drop => ({
  kind: "set",
  id: spec,
  qty: 1,
});

/**
 * 받은 잠수 장비를 가방(sg)에 넣는다 (store.update 안에서 쓰는 순수 함수). 가방(SG_INV_MAX)이 차면 다른 세트 장비처럼 분해 재료로 바뀐다.
 * drops = 실제로 들어간 것 (가방이 차서 재료로 바뀐 것 포함 — 결과 창에 그대로 보여 준다)
 */
export function addDeepGear(state: CharacterState, specs: readonly string[]): { state: CharacterState; drops: Drop[] } {
  if (!specs.length) return { state, drops: [] };
  return grantSgDrops(state, specs.map(deepGearDrop));
}

// ── 세트 효과 (심해 구역 안에서만) ──

type Equip = Partial<Record<GearSlot, string | null>>;

/** 낀 심해 출장 패키지 부위 수 (같은 부위 두 개는 하나 — 장신구 두 칸은 산소통·수심계를 따로 껴야 5부위) */
export const deepSetCount = (equip: Equip): number => setCounts(equippedSg(equip)).deep;

export type DeepSetFx = {
  /** 심해 잠수 시작 산소 + (2부위) */
  o2Start: number;
  /** 산호 미로 물살에 밀리는 힘 배율 (3부위 0.5, 아니면 1) */
  currentPush: number;
  /** 수압 피해 배율 — 심해 잠수 수압 산소 감소 배율·결재권자 「압박 면담」 (4부위 0.8, 아니면 1) */
  pressureMul: number;
  /** 심해 잠수 [올라가기] 초 (5부위 6, 아니면 10) */
  ascendSec: number;
  /** 산소 0(쓰러짐)일 때 가방에 남는 진주 비율 (5부위 0.7, 아니면 0.5) */
  keepBag: number;
};
/** 기획서 표 숫자 */
export const DEEP_SET_FX = {
  o2: 15,
  push: 0.5,
  pressure: 0.8,
  ascendSec: 6,
  keepBag: 0.7,
} as const;
export const DEEP_SET_NONE: DeepSetFx = {
  o2Start: 0,
  currentPush: 1,
  pressureMul: 1,
  ascendSec: 10,
  keepBag: 0.5,
};

/** 심해 구역 안 세트 효과 (낀 부위 수로). 야근 빌딩·일반 사냥터에서는 부르지 않는다 */
export function deepSetFx(equip: Equip): DeepSetFx {
  const n = deepSetCount(equip);
  return {
    o2Start: n >= 2 ? DEEP_SET_FX.o2 : DEEP_SET_NONE.o2Start,
    currentPush: n >= 3 ? DEEP_SET_FX.push : DEEP_SET_NONE.currentPush,
    pressureMul: n >= 4 ? DEEP_SET_FX.pressure : DEEP_SET_NONE.pressureMul,
    ascendSec: n >= 5 ? DEEP_SET_FX.ascendSec : DEEP_SET_NONE.ascendSec,
    keepBag: n >= 5 ? DEEP_SET_FX.keepBag : DEEP_SET_NONE.keepBag,
  };
}

/** 로컬 도우미(app/api/dev/deep gear)용: 다섯 부위 하나씩 (옵션은 시각으로 굴린다) */
export function devDeepGearSpecs(seed = Date.now()): string[] {
  let x = seed >>> 0 || 1;
  const r = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
  return SG_PIECES.map((_, p) => {
    const { o, L } = rollOptions(r, SG_PIECES[p], DEEP_GEAR_GRADE);
    return sgSpec({ s: DEEP_SET_INDEX, p, g: DEEP_GEAR_GRADE, o, L });
  });
}
