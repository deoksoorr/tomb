import { env } from "../env";
import type { CookOutcome } from "./rules";

// 12/1 요리 결과 QA (개발 전용 — 운영에서는 늘 꺼짐): 켠 계정은 레시피 요리 굴림이 그 결과로 나온다 (성공·대성공·탄 요리 화면 확인용).
// 켜고 끄기는 app/api/dev/cook `{ force }` (운영 404). lib/forage/gearDev와 같은 방식

type Forced = Exclude<CookOutcome, "mystery">;
const g = globalThis as typeof globalThis & { __tombCookForce?: Map<string, Forced> };

/** 이 계정의 요리 굴림을 정한 결과로 (없거나 운영이면 null) */
export function cookForced(acct: string): Forced | null {
  if (env.isProd()) return null;
  return g.__tombCookForce?.get(acct) ?? null;
}

export function setCookForced(acct: string, f: Forced | null): void {
  if (env.isProd()) return;
  g.__tombCookForce ??= new Map();
  if (f) g.__tombCookForce.set(acct, f);
  else g.__tombCookForce.delete(acct);
}
