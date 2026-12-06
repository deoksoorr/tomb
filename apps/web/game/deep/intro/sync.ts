import type { DeepZoneId } from "@/lib/deep/rules";

// 12/6 입장 연출 ↔ DeepHostScene 이음 (같은 번들 안 — bridge 이벤트를 늘리지 않는다).
//  host: prepIntro(zone) → (판 시작 응답) → await waitIntro(ms) · 오버레이 DeepIntro: introZone()으로 장면을 굽고, 끝나거나 건너뛰면 introDone()

let zone: DeepZoneId | null = null;
let done: (() => void) | null = null;

export function prepIntro(z: DeepZoneId): void {
  zone = z;
}
export function introZone(): DeepZoneId | null {
  return zone;
}
/** 연출이 끝날 때까지 (오버레이가 안 떠도 maxMs 뒤엔 넘어간다) */
export function waitIntro(maxMs: number): Promise<void> {
  done?.();
  return new Promise((res) => {
    let t = setTimeout(late, maxMs);
    // 개발 서버에서 장면을 멈춰 찍는 중(window.__deepIntroHold)이면 기다림을 늘린다
    function late() {
      if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && (window as unknown as { __deepIntroHold?: number }).__deepIntroHold !== undefined) t = setTimeout(late, 1000);
      else fin();
    }
    function fin() {
      clearTimeout(t);
      if (done === fin) done = null;
      res();
    }
    done = fin;
  });
}
export function introDone(): void {
  done?.();
}

const SEEN = "tomb.deep.introSeen";
/** 한 번 본 행선지는 두 번째부터 탭/키로 건너뛸 수 있다 */
export function introSeen(z: DeepZoneId): boolean {
  try {
    return (JSON.parse(localStorage.getItem(SEEN) ?? "[]") as string[]).includes(z);
  } catch {
    return false;
  }
}
export function markIntroSeen(z: DeepZoneId): void {
  try {
    const a = JSON.parse(localStorage.getItem(SEEN) ?? "[]") as string[];
    if (!a.includes(z)) localStorage.setItem(SEEN, JSON.stringify([...a, z]));
  } catch {
    /* 저장 못 해도 그만 */
  }
}
