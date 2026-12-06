import { requireAdmin } from "@/lib/admin";
import { handler, json } from "@/lib/http";
import { backfillChampAuras, ensureChampSettled } from "@/lib/weeklyChamp";

/**
 * 12/5 배포 때 한 번 (`POST`, 관리자 키): 지금 지난주 레이스 1위에게 레이스 1위 오라(레이스 오라 칸)를 남은 기간만큼 빌려 준다.
 * 예전 1위 오라는 자격만으로 그려져 아이템이 없었다. 여러 번 불러도 기간만 맞춘다 (lib/weeklyChamp backfillChampAuras)
 */
export const POST = handler(async (req) => {
  await requireAdmin(req);
  await ensureChampSettled();
  return json(await backfillChampAuras());
});
