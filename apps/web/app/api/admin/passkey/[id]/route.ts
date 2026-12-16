import { requireAdmin } from "@/lib/admin";
import { assertPasskeyOn, auditPasskey, removePasskey, toRow, type AdminPasskeysResponse } from "@/lib/adminPasskey";
import { passkeyGate } from "@/lib/adminPasskeyGate";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { getPasskeyStore } from "@/lib/store/adminPasskeys";

/** 12/15 패스키 삭제 (지운 패스키로는 바로 로그인할 수 없다. 이미 받은 관리자 쿠키는 수명까지 그대로) */
export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);
  assertPasskeyOn();
  const rec = await removePasskey(id);
  if (!rec) throw new HttpError(404, "NOT_FOUND", "패스키를 찾을 수 없어요.");
  await auditPasskey(req, "passkeyRemove", rec.name);
  const [gate, list] = await Promise.all([passkeyGate(), getPasskeyStore().list()]);
  return json<AdminPasskeysResponse>({ enabled: true, ipMode: env.adminIpMode(), ipSkip: gate.ipSkip, passkeys: list.map(toRow) });
});
