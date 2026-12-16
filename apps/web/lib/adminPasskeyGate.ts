import type { NextRequest } from "next/server";
import { env } from "./env";
import { clientIp } from "./http";
import { isAdminIp } from "./ipAllow";
import { getPasskeyStore, type PasskeyStore } from "./store/adminPasskeys";

// 12/15 관리자 패스키 판정 (WebAuthn 라이브러리 없이 — proxy.ts도 부른다).
//
// 규칙 (환경변수 두 개):
//  - ADMIN_PASSKEY=on 이고 패스키가 1개 이상 → 관리자 쿠키를 받을 때 관리자 키 + 패스키 둘 다 필요
//  - ADMIN_PASSKEY=on 인데 0개 → 예전처럼 키만으로 들어간다 (화면에 「패스키를 등록해 주세요」). 잠기지 않게
//  - ADMIN_IP_MODE=off → 위 「패스키 필수」 상태일 때만 IP 검사를 건너뛴다. 0개거나 패스키가 꺼져 있으면 IP 검사로 되돌린다
//  - 기본값(둘 다 비움)은 예전과 똑같다: IP 필수, 패스키 없음

export type PasskeyGate = {
  /** ADMIN_PASSKEY=on */
  enabled: boolean;
  /** 등록한 패스키 수 (꺼져 있으면 읽지 않고 0) */
  count: number;
  /** 쿠키를 받으려면 패스키도 통과해야 하는가 */
  required: boolean;
  /** IP 검사를 건너뛰는가 (ADMIN_IP_MODE=off + 패스키 필수) */
  ipSkip: boolean;
};

export async function passkeyGate(store: PasskeyStore = getPasskeyStore()): Promise<PasskeyGate> {
  const enabled = env.adminPasskey();
  const count = enabled ? await store.count() : 0;
  const required = enabled && count > 0;
  return { enabled, count, required, ipSkip: required && env.adminIpMode() === "off" };
}

/** 이 요청의 IP가 관리자 허용 목록에 드는가 (예전 proxy 검사와 같은 규칙) */
export function adminIpAllowed(req: NextRequest): boolean {
  return isAdminIp(clientIp(req), env.adminAllowedIps(), env.isProd());
}

// proxy.ts는 관리자 경로 요청마다 돈다 → IP가 목록 밖이고 ADMIN_IP_MODE=off일 때만 패스키 수를 읽고, 인스턴스마다 잠깐 기억한다.
// 기억하는 동안 패스키를 다 지워도 쿠키 발급(세션 라우트)은 매번 새로 세어 IP 검사로 되돌린다 — 잠깐 뚫리는 틈이 없다
const COUNT_CACHE_MS = 30_000;
const g = globalThis as typeof globalThis & { __tombPasskeyCount?: { n: number; at: number } };

/** 등록·삭제 직후 이 인스턴스의 기억을 지운다 */
export function forgetPasskeyCount(): void {
  g.__tombPasskeyCount = undefined;
}

async function cachedCount(store: PasskeyStore): Promise<number> {
  const c = g.__tombPasskeyCount;
  const now = Date.now();
  if (c && now - c.at < COUNT_CACHE_MS) return c.n;
  const n = await store.count();
  g.__tombPasskeyCount = { n, at: now };
  return n;
}

/** proxy.ts: 관리자 화면·API를 열어 줄까. 기본(IP 필수)은 예전과 똑같이 IP만 본다. 읽기 실패는 닫는다 */
export async function adminPathOpen(req: NextRequest, store?: PasskeyStore): Promise<boolean> {
  if (adminIpAllowed(req)) return true;
  if (env.adminIpMode() !== "off" || !env.adminPasskey()) return false;
  try {
    return (await cachedCount(store ?? getPasskeyStore())) > 0;
  } catch (e) {
    console.error("[admin] 패스키 수 읽기 실패 — IP 검사로 막는다", e);
    return false;
  }
}

/**
 * 헤더 키(x-admin-key·Bearer)를 이 요청에서 받아도 되는가.
 * IP 필수(기본)면 proxy가 이미 IP를 걸렀다. IP off면 패스키를 거치지 않는 헤더 키는 허용 IP에서만 받는다
 * (밖에서는 패스키로 받은 쿠키로만 — 안 그러면 키만 알면 어디서든 관리자 API를 부를 수 있다)
 */
export function headerKeyAllowed(req: NextRequest): boolean {
  return env.adminIpMode() !== "off" || adminIpAllowed(req);
}
