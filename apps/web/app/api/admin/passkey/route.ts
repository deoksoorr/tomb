import type { PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/server";
import { requireAdmin } from "@/lib/admin";
import { assertPasskeyOn, auditPasskey, registrationOptions, toRow, verifyRegistration, type AdminPasskeysResponse } from "@/lib/adminPasskey";
import { passkeyGate } from "@/lib/adminPasskeyGate";
import { env } from "@/lib/env";
import { handler, json } from "@/lib/http";
import { getPasskeyStore } from "@/lib/store/adminPasskeys";
import { PasskeyRegisterSchema, readBody } from "@/lib/validate";

/** POST 응답: response 없이 부르면 options(등록 시작), response와 부르면 저장한 목록 */
export type AdminPasskeyRegisterResponse = { options: PublicKeyCredentialCreationOptionsJSON } | AdminPasskeysResponse;

async function view(): Promise<AdminPasskeysResponse> {
  const enabled = env.adminPasskey();
  const [gate, list] = await Promise.all([passkeyGate(), enabled ? getPasskeyStore().list() : Promise.resolve([])]);
  return { enabled, ipMode: env.adminIpMode(), ipSkip: gate.ipSkip, passkeys: list.map(toRow) };
}

/** 12/15 관리자 패스키 목록과 설정 (꺼져 있으면 enabled: false, 빈 목록 — Redis 안 읽음) */
export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json<AdminPasskeysResponse>(await view());
});

/** 이 기기 패스키 등록. 관리자로 로그인한 상태(쿠키)에서만 — 첫 등록은 지금 방식(키 + IP)으로 들어와서 한다 */
export const POST = handler(async (req) => {
  await requireAdmin(req);
  assertPasskeyOn();
  const { name, response } = await readBody(req, PasskeyRegisterSchema);
  if (!response) return json<AdminPasskeyRegisterResponse>({ options: await registrationOptions() });
  const rec = await verifyRegistration(response, name ?? "");
  await auditPasskey(req, "passkeyAdd", rec.name);
  return json<AdminPasskeyRegisterResponse>(await view());
});
