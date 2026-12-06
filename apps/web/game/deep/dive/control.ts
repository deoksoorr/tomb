// 12/5 심해 잠수 — 오버레이 [올라가기] 단추(G)가 판(DiveRun)을 부르는 줄 (Phaser를 화면 번들에 끌어오지 않게 이 작은 파일만 같이 본다)

let ascendFn: (() => void) | null = null;

/** DiveRun이 판을 시작할 때 걸고, 끝날 때 null로 */
export function setDiveAscend(fn: (() => void) | null): void {
  ascendFn = fn;
}

/** [올라가기] — 판이 없거나 이미 올라가는 중이면 아무것도 안 한다 */
export function diveAscend(): void {
  ascendFn?.();
}
