import { YACHT_TOGETHER_MIN, YACHT_TOGETHER_SPEED } from "@tomb/protocol";

// 12/10 운영자 「요트 타고 낚시하면 선장은 효과를 더 줬으면」: 그 배 주인이 자기 배 갑판 낚시 자리·키 자리에서 낚을 때만 (서버·화면 공용 순수 함수).
//  - 정박·연안(바닷가 일반 낚시 표): 입질 속도 +10% · 희귀(★3 이상) 확률 상대 +5%
//  - 먼바다(어장 위에 닻 — 먼바다 표): 입질 속도 +15% · 희귀 상대 +10%
// 「함께 낚시」(2명 이상 타 있으면 +10%)와는 따로 곱해서 겹친다. 직접 낚시·자동 낚시 모두.
// 희귀 +는 ★3 이상 확률을 그대로 (1 + 값)배 하고, 늘어난 몫은 ★1~2(흔함·보통)에서 비율대로 뺀다 (lib/forage/rules rareBoostMul)
// → 먼바다 전설 「직접 ≥ 자동 × 2」 비율이 선장에게도 그대로다.
// 판정: 서버 위치(w.yacht — 그 배에 타 있음) + 요트 저장소(이 계정 요트가 그 채널 그 칸) — lib/forage/yachtFish yachtFishGate. 자동 낚시는 켤 때 세션에 적어 둔다 (AutoSession.cap)

export const YACHT_CAPTAIN = {
  coast: { speed: 0.1, rare: 0.05 },
  open: { speed: 0.15, rare: 0.1 },
} as const;

/** 선장 효과 (선장이 아니면 0). open = 먼바다 어장 위 (먼바다 표) */
export const captainBonus = (captain: boolean, open: boolean): { speed: number; rare: number } =>
  captain ? YACHT_CAPTAIN[open ? "open" : "coast"] : { speed: 0, rare: 0 };

/** 요트 갑판 낚시 입질 대기 줄이는 비율: (1 + 함께 낚시) × (1 + 선장) 속도 → 1 − 1/속도. 둘 다 없으면 0 */
export function yachtBiteCutOf(together: boolean, captain: boolean, open: boolean): number {
  const speed = (1 + (together ? YACHT_TOGETHER_SPEED : 0)) * (1 + captainBonus(captain, open).speed);
  return speed > 1 ? 1 - 1 / speed : 0;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * 낚시 창 한 줄 (요트 갑판 자리에서만): 선장 「선장 보너스: 입질 +15% · 희귀 +10%」(+ 「 · 함께 낚시 +10%」),
 * 손님은 2명 이상일 때 「함께 낚시 +10%」만. 없으면 빈 문자열
 */
export function yachtFishBonusText(o: { own: boolean; n: number; open: boolean }): string {
  const together = o.n >= YACHT_TOGETHER_MIN ? `함께 낚시 +${pct(YACHT_TOGETHER_SPEED)}` : "";
  if (!o.own) return together;
  const b = captainBonus(true, o.open);
  return [`선장 보너스: 입질 +${pct(b.speed)} · 희귀 +${pct(b.rare)}`, together].filter(Boolean).join(" · ");
}
