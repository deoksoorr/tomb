import { requireAdmin } from "@/lib/admin";
import { handler, json } from "@/lib/http";
import { getTitleMarks } from "@/lib/store/titleMarks";
import { forgetTitleHolders } from "@/lib/titlesServer";

/**
 * 12/5 칭호 가진 사람 수 채우기 (관리자 — 배포 뒤 한 번만). 칭호를 새로 알릴 때마다 저절로 +1 되지만(lib/store/titleMarks),
 * 기능 전에 이미 알린 칭호는 세지 않았다 → 모든 계정 알림 기록(titles:ann:*)을 한 번 훑어 다시 센다.
 * 계정 수만큼 SMEMBERS가 나가므로 자주 돌리지 않는다. 다시 돌려도 알림 기록 기준으로 같은 값이 된다.
 *  - GET: 세기만 (바꾸지 않음)
 *  - POST: 세고 titles:holders에 적는다
 */
export const GET = handler(async (req) => {
  await requireAdmin(req);
  const r = await getTitleMarks().fillHolders(false);
  return json({ write: false, ...r });
});

export const POST = handler(async (req) => {
  await requireAdmin(req);
  const r = await getTitleMarks().fillHolders(true);
  forgetTitleHolders();
  return json({ write: true, ...r });
});
