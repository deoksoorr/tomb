import { normalize, statPointsEarned } from "../rpg/character";
import { addPresetGear } from "../devGear";
import { MAX_LEVEL } from "../rpg/formulas";
import type { CharacterState } from "../rpg/types";

/**
 * 시험용 전투 준비 (로컬 도우미 /api/dev/deep kit — 새 계정으로 바로 판을 돌려 보게): 레벨 50 · 능력치 배분(지능 60% · 체력 25% · 덱스 나머지) ·
 * 불씨 갈래 스킬·단축키 · 회의 세트(real이면 과장급 +10 옵션 아래쪽, 아니면 임원급 +15 — 이미 세트 장비가 있으면 그대로) · 물약.
 * 12/6 심해 몬스터 세기 기준 캐릭터(lib/deep/power)도 이 모양 (★51 real). over: 회의 세트 직급·강화만 바꿔서 (약한·센 시험 캐릭터)
 */
export function deepKit(s: CharacterState, real: boolean, over?: { g: 0 | 1 | 2 | 3; e: number }): CharacterState {
  const base = normalize(null).stats;
  const pts = statPointsEarned(MAX_LEVEL, s.tLevel);
  const int = Math.floor(pts * 0.6);
  const vit = Math.floor(pts * 0.25);
  let next: CharacterState = {
    ...s,
    level: MAX_LEVEL,
    stats: { ...base, int: base.int + int, vit: base.vit + vit, dex: base.dex + (pts - int - vit) },
    statPoints: 0,
    skills: { em_kindle: 12, em_fan: 8, em_ring: 2, em_hearth: 5, em_meteor: 3, em_bonfire: 1, em_spark: 1 },
    hotbar: ["em_kindle", "em_fan", "em_ring", "em_meteor", null, "em_bonfire"],
    potions: { ...s.potions, p_coffee: 30, p_energy: 20, p_lunchbox: 20 },
  };
  if (!(next.sg ?? []).length) next = addPresetGear(next, real || over ? "manager10" : "finalMagic15", false, over);
  return next;
}
