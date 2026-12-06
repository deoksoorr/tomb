import { nameKey } from "@tomb/protocol";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { devDeep, type DeepStatusResponse } from "@/lib/deep/service";
import { devGrantMates, devScales } from "@/lib/deep/mateService";
import { devForceDeepCos } from "@/lib/deep/cosDrop";
import { MATE_SPECIES } from "@/lib/deep/mates";
import { handler, HttpError, json } from "@/lib/http";
import { getAccounts } from "@/lib/store";
import { readBody } from "@/lib/validate";

const Body = z.object({
  /** 이 계정 (관리자 키로) — id 또는 닉네임(name) 중 하나 */
  acct: z.string().min(1).max(40).optional(),
  name: z.string().min(1).max(24).optional(),
  /** 내 ★ 맞추기 (51~100 — 레벨 50 + 초월 레벨 = ★ − 50) */
  star: z.number().int().min(50).max(100).optional(),
  /** 12/6 star와 함께: 옛 초월 곡선(1만 × 1.12^t) 값으로 적기 (다음 읽기에서 새 곡선으로 옮겨진다) · 초월 EXP */
  tc1: z.boolean().optional(),
  tExp: z.number().int().min(0).max(3_000_000).optional(),
  /** 진주·인장 넣기 (더한다) */
  pearls: z.number().int().min(0).max(100_000).optional(),
  seals: z.number().int().min(0).max(1_000).optional(),
  /** 오늘·이번 주 판 수 되돌리기 */
  reset: z.boolean().optional(),
  /** 시험용 전투 준비: 레벨 50 · 능력치 · 불씨 스킬·단축키 · 회의 세트 +15 · 물약 (새 계정으로 바로 판을 돌려 보게) */
  kit: z.boolean().optional(),
  /** 12/6 kit 장비를 과장급 +10으로 (현실적인 캐릭터 — 결재권자 체력 기준 재기) */
  real: z.boolean().optional(),
  /** 12/6 kit 회의 세트 직급(0 사원 ~ 3 임원)·강화 — 약한·센 시험 캐릭터 (이미 낀 세트 장비는 버리고 새로) */
  kitG: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  kitE: z.number().int().min(0).max(15).optional(),
  /** 12/6 낀 장비 벗기 (몬스터 세기 배율 「벗으면 손해인가」 시험) */
  strip: z.boolean().optional(),
  /** 12/6 이 계정 판은 몬스터 세기 배율 1 (전/후 비교 — 개발 서버 메모리, false로 끈다) */
  mmOff: z.boolean().optional(),
  /** 12/5 잠수 장비 「심해 출장 패키지」 다섯 부위 (대리급·랜덤 옵션 2줄) 하나씩 가방에 */
  gear: z.boolean().optional(),
  /** 12/5 심해 각인 바로 넣기 { weapon: "atk1", ... } (빈 문자열이면 지움) */
  eg: z.object({ weapon: z.string().max(8).optional(), armor: z.string().max(8).optional(), head: z.string().max(8).optional(), acc1: z.string().max(8).optional(), acc2: z.string().max(8).optional() }).optional(),
  /** 12/5 동료 물고기 지급 (종 id 목록, true = 5종 다) — 판 보상과 같은 길 (처음이면 기본색, 이미 있으면 비늘 +1) */
  fish: z.union([z.literal(true), z.array(z.enum(MATE_SPECIES)).max(20)]).optional(),
  /** 12/5 동료 물고기 비늘 넣기 (더한다) */
  scales: z.number().int().min(0).max(9_999).optional(),
  /** 12/5 잡은 심해 몬스터 기록 채우기 (수족관 미니어처 고르기 — id 목록, true = 지금 있는 심해 몬스터 다) */
  mobs: z.union([z.literal(true), z.array(z.string().regex(/^ds_[a-z_]{2,30}$/)).max(80)]).optional(),
  /** 12/6 다음 끝난 판 하나에 잡화점 코디 (기간제) 드롭 강제 (true = 무작위 코디 3일, { id, days } = 그 코디·기간, false = 취소) — 개발 서버 메모리에만 */
  cos: z.union([z.boolean(), z.object({ id: z.string().max(40).optional(), days: z.number().int().min(1).max(30).optional() })]).optional(),
});

/**
 * 12/5 달물결 심해 로컬 테스트 도우미 — 개발 서버(next dev)에서만, 관리자 키(x-admin-key)로. 실서버·테스트 서버(운영 빌드)는 404.
 * curl -X POST localhost:3123/api/dev/deep -H 'x-admin-key: dev-admin' -H 'content-type: application/json' -d '{"name":"<닉네임>","star":63,"pearls":500,"reset":true,"kit":true}'
 */
export const POST = handler(async (req) => {
  if (process.env.NODE_ENV !== "development") throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  await requireAdmin(req);
  const b = await readBody(req, Body);
  const acct = b.acct ?? (b.name ? await getAccounts().nameOwner(nameKey(b.name), Date.now()) : null);
  if (!acct) throw new HttpError(404, "NO_ACCOUNT", "그 계정을 못 찾았어요 (acct 또는 name).");
  if (b.fish) await devGrantMates(acct, b.fish === true ? MATE_SPECIES : b.fish);
  if (b.scales) await devScales(acct, b.scales);
  if (b.cos !== undefined) devForceDeepCos(acct, b.cos === false ? null : b.cos === true ? {} : b.cos);
  return json<DeepStatusResponse>(await devDeep(acct, b));
});
