import { isStaff } from "../staff";

// 테스트 서버 슈퍼 계정 (스킬 트리를 전부 찍어 보는 검수용).
// 테스트 서버(아래 testServerEnv — 로컬 개발·테스트, TEST_SERVER=1을 넣은 Vercel 미리보기·개발)에서, 운영자(staff)로 지정된 계정만:
//  - 스킬 포인트: 모든 스킬을 최대 랭크까지 찍을 만큼 (ALL_SKILLS_POINTS)
//  - 사냥 레벨: 최대 레벨로 취급 (능력치 계산·사냥터 잠금·판 기록) — 저장된 레벨·EXP는 그대로
//  - 스킬·능력치 초기화: 비용은 보통 계정과 같고(지갑이 늘 채워진다), 횟수만 세지 않는다
// 운영 서버(VERCEL_ENV=production)에서는 절대 켜지지 않는다. VERCEL_ENV가 없는데 NODE_ENV=production인 빌드(다른 곳에 올린 운영)도 끈다.
//
// 11/29 Vercel 미리보기(preview)·development 배포는 운영과 같은 Redis·비밀 값·실시간 서버를 쓴다 (테스트 서버 = 운영 데이터).
// 그래서 미리보기라는 것만으로는 켜지 않는다: 그 배포 환경에 TEST_SERVER=1을 따로 넣었을 때만 켠다 (슈퍼 계정·시험 드롭·시험 1위·
// 행운권 시험 추첨·시험 긴급 의뢰, 그리고 이 값으로 여는 캠핑장·바닷가·긴급 의뢰 — 운영 CAMP_ENABLED·SEA_ENABLED·URGENT_ENABLED 스위치는 그대로).
// 로컬(VERCEL_ENV 없음 + NODE_ENV가 production 아님 = next dev·vitest)은 로컬 QA가 편하게 TEST_SERVER 없이도 켜진다 (로컬 저장소는 운영과 따로).

type EnvLike = Partial<Record<"VERCEL_ENV" | "NODE_ENV" | "TEST_SERVER", string | undefined>>;

/** 운영이 아닌 서버인가 (슈퍼 계정·시험 기능을 켜도 되는 곳) */
export function testServerEnv(e: EnvLike = process.env): boolean {
  const v = e.VERCEL_ENV?.trim();
  if (v === "production") return false;
  if (v === "preview" || v === "development") return e.TEST_SERVER?.trim() === "1";
  if (v) return false;
  return e.NODE_ENV !== "production";
}

/** 이 계정이 지금 슈퍼 계정인가 (테스트 서버 + 운영자 계정) */
export async function isSuperHunter(acct: string, e: EnvLike = process.env): Promise<boolean> {
  if (!testServerEnv(e)) return false;
  return isStaff(acct);
}
