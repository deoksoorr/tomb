// 12/5 심해 레이스 「이대로면 이번 주 n위」 계산 (저장소 없음 — 화면 번들에 들어간다)

/** 이 값이면 이번 주 몇 위 (top = 높은 값부터 · 내 예전 기록 한 줄은 빼고 센다) — 판 안 「이대로면 n위」 */
export function deepRaceRankFor(top: readonly number[], value: number, mine: number | null): number {
  // 이번 주 내 기록은 더 큰 쪽이 남는다
  const best = Math.max(value, mine ?? 0);
  let n = 0;
  let skipped = false;
  for (const v of top) {
    if (!skipped && mine !== null && v === mine) {
      skipped = true;
      continue;
    }
    if (v >= best) n++;
  }
  return n + 1;
}
