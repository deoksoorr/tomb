import { createHmac } from "node:crypto";
import { env } from "../env";

// 12/12 계정 단위 요트 키만 따로 (lib/store/gifts·lib/store/index가 요트 서비스 모듈 전체를 불러오지 않게 — 순환 import 피하기)

/**
 * 계정 단위 키 (선박용품 보관함 yachtbag:{key} · 휴면 정리 돌려줄 기록 — 배가 여러 척이어도 하나).
 * 12/9 한 척 시절의 요트 id와 같은 HMAC이라 그때 만든 로컬 보관함·기록·요트(id 그대로)가 그대로 이어진다
 */
export function yachtOwnerKey(accountId: string): string {
  return createHmac("sha256", env.sessionSecret()).update(`yacht:${accountId}`).digest("base64url").slice(0, 12);
}
