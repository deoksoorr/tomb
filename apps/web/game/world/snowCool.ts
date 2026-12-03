// 12/4 운영자 「게이지는 왜 있어 · 쿨타임이면 쿨타임이라고 해야지」: 눈 던지기 쿨타임 문구 한 곳 (마을 눈싸움·배틀존·폰 단추·PC HUD)

/** 남은 초 (0.1초 단위, 올림): 1234ms → "1.3" */
export function coolSec(leftMs: number): string {
  return (Math.ceil(Math.max(0, leftMs) / 100) / 10).toFixed(1);
}

/** 쿨타임 중에 눌렀을 때 안내: 「쿨타임이에요 (1.3초)」 */
export function coolText(leftMs: number): string {
  return `쿨타임이에요 (${coolSec(leftMs)}초)`;
}

/** 단추·HUD 라벨: 「쿨타임 1.3초」 */
export function coolLabel(leftMs: number): string {
  return `쿨타임 ${coolSec(leftMs)}초`;
}
