import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/server";
import { assertAdminKey, clearAdminCookie, setAdminCookie } from "@/lib/admin";
import { auditPasskey, authenticationOptions, verifyAuthentication } from "@/lib/adminPasskey";
import { adminIpAllowed, passkeyGate } from "@/lib/adminPasskeyGate";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { recordAdminFailure } from "@/lib/ratelimit";
import { AdminLoginSchema, readBody } from "@/lib/validate";

/**
 * POST /api/admin/session 응답.
 *  - ok: true  → 쿠키를 받았다. passkeyHint = 패스키가 켜져 있는데 하나도 등록하지 않았다 (화면에 「패스키를 등록해 주세요」)
 *  - ok: false → 키는 맞았고 패스키가 더 필요하다. passkey(옵션)로 Touch ID·Face ID를 거친 뒤 같은 키 + 응답으로 다시 보낸다
 */
export type AdminLoginResponse = { ok: true; passkeyHint?: boolean } | { ok: false; passkey: PublicKeyCredentialRequestOptionsJSON };

/**
 * 관리자 로그인: `{ key }`가 맞으면 12시간짜리 httpOnly 쿠키(SameSite=Strict)를 준다.
 * 12/15 ADMIN_PASSKEY=on이고 패스키가 1개 이상이면 키 + 패스키 둘 다 통과해야 쿠키를 준다 (lib/adminPasskeyGate 규칙)
 */
export const POST = handler(async (req) => {
  const { key, passkey } = await readBody(req, AdminLoginSchema);
  await assertAdminKey(req, key);
  const gate = await passkeyGate();
  // IP off로 proxy를 지나온 요청인데 지금은 패스키 필수가 아니면(등록 0개 — proxy의 기억이 늦었을 때) IP 검사로 되돌린다
  if (env.adminIpMode() === "off" && !gate.required && !adminIpAllowed(req)) {
    throw new HttpError(401, "UNAUTHORIZED", "등록된 패스키가 없어서 허용한 IP에서만 들어올 수 있어요.");
  }

  if (gate.required) {
    if (!passkey) return json<AdminLoginResponse>({ ok: false, passkey: await authenticationOptions() });
    let name: string;
    try {
      name = (await verifyAuthentication(passkey)).name;
    } catch (e) {
      // 키는 맞았는데 패스키가 틀렸다 = 키가 샜을 수 있다 → 실패로 세고(분당 한도) 기록에 남긴다
      await recordAdminFailure(req);
      await auditPasskey(req, "passkeyLoginFail", null, e instanceof HttpError ? e.message : "확인 실패");
      throw e;
    }
    await auditPasskey(req, "passkeyLogin", name);
    const res = json<AdminLoginResponse>({ ok: true });
    await setAdminCookie(res);
    return res;
  }

  if (gate.enabled) await auditPasskey(req, "passkeyLogin", null, "등록된 패스키 없음 — 관리자 키만으로 들어옴");
  const res = json<AdminLoginResponse>(gate.enabled ? { ok: true, passkeyHint: true } : { ok: true });
  await setAdminCookie(res);
  return res;
});

/** 로그아웃 */
export const DELETE = handler(async () => {
  const res = json({ ok: true });
  clearAdminCookie(res);
  return res;
});
