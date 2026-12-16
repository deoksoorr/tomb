import { randomBytes } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import type { NextRequest } from "next/server";
import { forgetPasskeyCount } from "./adminPasskeyGate";
import { adminActor } from "./ban";
import { env } from "./env";
import { HttpError } from "./http";
import { getAdminAudit, type AdminAuditAction } from "./store/adminAudit";
import { getPasskeyStore, type ChallengeKind, type PasskeyRecord, type PasskeyStore } from "./store/adminPasskeys";

// 12/15 관리자 패스키 등록·확인 (WebAuthn, @simplewebauthn/server).
//  - 챌린지는 서버에 5분만 두고, 응답을 확인할 때 먼저 지운다 → 같은 응답을 두 번 쓸 수 없다 (실패해도 그 챌린지는 끝)
//  - userVerification required: Touch ID·Face ID(또는 기기 암호)를 거친 응답만 받는다
//  - origin·RP ID는 환경변수(ADMIN_PASSKEY_ORIGIN·ADMIN_PASSKEY_RP_ID)와 맞아야 한다
//  - counter: 기기가 0이 아닌 값을 보내면 저장한 값보다 커야 한다 (복제 기기 감지). 애플 패스키는 늘 0이라 이 검사는 건너뛴다

const RP_NAME = "At one time... 관리 도구";
export const PASSKEY_NAME_MAX = 30;

/** 관리자 화면 목록 한 줄 (공개키는 내보내지 않는다) */
export type AdminPasskeyRow = { id: string; name: string; createdAt: number; lastUsedAt: number | null };
export type AdminPasskeysResponse = {
  enabled: boolean;
  ipMode: "require" | "off";
  /** 지금 IP 검사를 건너뛰는 중인가 (IP off + 패스키 1개 이상) */
  ipSkip: boolean;
  passkeys: AdminPasskeyRow[];
};

export const passkeyOff = () => new HttpError(404, "PASSKEY_OFF", "패스키가 꺼져 있어요. ADMIN_PASSKEY=on으로 켜 주세요.");
const failed = (why: string) => new HttpError(401, "PASSKEY_FAILED", why);

export function assertPasskeyOn(): void {
  if (!env.adminPasskey()) throw passkeyOff();
}

/** 처리 기록(admin:audit)에 남긴다. 기록 실패는 로그만 (로그인·등록을 막지 않는다) */
export async function auditPasskey(req: NextRequest, action: Extract<AdminAuditAction, `passkey${string}`>, name: string | null, detail?: string): Promise<void> {
  try {
    await getAdminAudit().push({ at: Date.now(), by: await adminActor(req), action, accountId: "-", name, ...(detail ? { detail } : {}) });
  } catch (e) {
    console.error("[admin] 패스키 처리 기록 실패", e);
  }
}

export const toRow = (r: PasskeyRecord): AdminPasskeyRow => ({ id: r.id, name: r.name, createdAt: r.createdAt, lastUsedAt: r.lastUsedAt });

/** 응답의 clientDataJSON에서 챌린지를 꺼내 서버에 있는지 보고 바로 지운다. 없으면(재사용·5분 지남·위조) 실패 */
async function consumeChallenge(store: PasskeyStore, kind: ChallengeKind, clientDataJSON: unknown): Promise<string> {
  let challenge: unknown;
  try {
    challenge = (JSON.parse(isoBase64URL.toUTF8String(String(clientDataJSON))) as { challenge?: unknown }).challenge;
  } catch {
    throw failed("패스키 응답을 읽지 못했어요. 다시 시도해 주세요.");
  }
  if (typeof challenge !== "string" || !challenge || challenge.length > 200 || !(await store.takeChallenge(kind, challenge))) {
    throw failed("패스키 요청이 만료됐어요. 처음부터 다시 시도해 주세요.");
  }
  return challenge;
}

// ── 등록 ──

export async function registrationOptions(store: PasskeyStore = getPasskeyStore()): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const existing = await store.list();
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: env.adminPasskeyRpId(),
    userName: "admin",
    userDisplayName: "관리자",
    // 패스키마다 다른 사용자 id: 같은 iCloud 키체인에 예비 패스키를 더 만들어도 앞의 것을 덮어쓰지 않는다
    userID: new Uint8Array(randomBytes(16)),
    attestationType: "none",
    // 이미 이 기기(키체인)에 등록한 패스키가 있으면 브라우저가 「이미 등록됨」으로 막는다
    excludeCredentials: existing.map((r) => ({ id: r.id, transports: r.transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    timeout: 120_000,
  });
  await store.saveChallenge("reg", options.challenge);
  return options;
}

export async function verifyRegistration(
  response: RegistrationResponseJSON,
  name: string,
  store: PasskeyStore = getPasskeyStore(),
  now = Date.now(),
): Promise<PasskeyRecord> {
  const challenge = await consumeChallenge(store, "reg", response.response?.clientDataJSON);
  let info;
  try {
    const v = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: env.adminPasskeyOrigins(),
      expectedRPID: env.adminPasskeyRpId(),
      requireUserVerification: true,
    });
    if (!v.verified) throw new Error("not verified");
    info = v.registrationInfo;
  } catch (e) {
    console.warn("[admin] 패스키 등록 확인 실패", e instanceof Error ? e.message : e);
    throw failed("패스키를 확인하지 못했어요. Touch ID·Face ID를 거쳐 다시 시도해 주세요.");
  }
  const id = info.credential.id;
  if (await store.get(id)) throw new HttpError(409, "PASSKEY_EXISTS", "이미 등록된 패스키예요.");
  const rec: PasskeyRecord = {
    id,
    publicKey: isoBase64URL.fromBuffer(info.credential.publicKey),
    counter: info.credential.counter,
    name: name.trim().slice(0, PASSKEY_NAME_MAX) || "패스키",
    createdAt: now,
    lastUsedAt: null,
    ...(info.credential.transports?.length ? { transports: info.credential.transports } : {}),
  };
  await store.put(rec);
  forgetPasskeyCount();
  return rec;
}

export async function removePasskey(id: string, store: PasskeyStore = getPasskeyStore()): Promise<PasskeyRecord | null> {
  const rec = await store.get(id);
  if (!rec || !(await store.remove(id))) return null;
  forgetPasskeyCount();
  return rec;
}

// ── 로그인 ──

export async function authenticationOptions(store: PasskeyStore = getPasskeyStore()): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const list = await store.list();
  const options = await generateAuthenticationOptions({
    rpID: env.adminPasskeyRpId(),
    allowCredentials: list.map((r) => ({ id: r.id, transports: r.transports })),
    userVerification: "required",
    timeout: 120_000,
  });
  await store.saveChallenge("auth", options.challenge);
  return options;
}

/** 패스키 로그인 확인. 통과하면 counter·마지막 사용 시각을 고치고 그 패스키를 돌려준다. 실패는 401 */
export async function verifyAuthentication(
  response: AuthenticationResponseJSON,
  store: PasskeyStore = getPasskeyStore(),
  now = Date.now(),
): Promise<PasskeyRecord> {
  // 챌린지부터 지운다: 등록되지 않은(지운) 패스키로 시도해도 그 챌린지는 다시 못 쓴다
  const challenge = await consumeChallenge(store, "auth", response.response?.clientDataJSON);
  const rec = typeof response.id === "string" ? await store.get(response.id) : null;
  if (!rec) throw failed("등록되지 않은 패스키예요. 관리 화면의 「패스키」 칸에 있는 패스키로 들어와 주세요.");
  let newCounter: number;
  try {
    const v = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: env.adminPasskeyOrigins(),
      expectedRPID: env.adminPasskeyRpId(),
      credential: { id: rec.id, publicKey: isoBase64URL.toBuffer(rec.publicKey), counter: rec.counter, transports: rec.transports },
      requireUserVerification: true,
    });
    if (!v.verified) throw new Error("not verified");
    newCounter = v.authenticationInfo.newCounter;
  } catch (e) {
    console.warn("[admin] 패스키 로그인 확인 실패", e instanceof Error ? e.message : e);
    throw failed("패스키를 확인하지 못했어요. 다시 시도해 주세요.");
  }
  const updated: PasskeyRecord = { ...rec, counter: Math.max(rec.counter, newCounter), lastUsedAt: now };
  // 확인하는 사이 지웠으면 되살리지 않는다
  if (await store.get(rec.id)) await store.put(updated);
  else throw failed("등록되지 않은 패스키예요.");
  return updated;
}
