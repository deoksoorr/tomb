import type { LobbyInfo } from "@tomb/protocol";
import type {
  AdminBulkResponse,
  AdminErrorsResponse,
  AdminGrave,
  AdminGraveSettings,
  AdminPassedResponse,
} from "@/lib/admin";
import type { AdminBalancesResponse, BalanceScope } from "@/lib/adminBalances";
import type { AdminMembersResponse, CodeReissueLogResponse, CodeReissueResponse, MemberSort } from "@/lib/adminMembers";
import { request } from "@/lib/api";
import type { RunReward } from "@/lib/rpg/types";
import type { ReclaimReport } from "@/lib/housing/reclaim";
import type { AdminHouse } from "@/lib/housing/types";
import type { AdminAccountRow } from "@/app/api/admin/accounts/search/route";
import type { AdminReviewModeResult, AdminReviewResponse } from "@/app/api/admin/rpg/review/route";
import type { AdminLoginResponse } from "@/app/api/admin/session/route";
import type { AdminPasskeyRegisterResponse } from "@/app/api/admin/passkey/route";
import type { AdminPasskeysResponse } from "@/lib/adminPasskey";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/browser";
import type { EconomyResponse } from "@/lib/types";
import type { AdminAction } from "@/lib/validate";

// 관리자 화면 → /api/admin/*. 인증은 로그인 때 받은 httpOnly 쿠키가 자동으로 실린다.

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
const post = (body: unknown) => send("POST", body);
/** 하우징 집·방명록 관리 작업 */
export type ModAction = "hide" | "unhide" | "delete";

export const adminApi = {
  /** 12/15 패스키가 필요하면 ok: false + 옵션이 온다 → Touch ID·Face ID 뒤 같은 키 + passkey로 다시 */
  login: (key: string, passkey?: AuthenticationResponseJSON) => request<AdminLoginResponse>("/api/admin/session", post(passkey ? { key, passkey } : { key })),
  /** 12/15 관리자 패스키 목록·설정 */
  passkeys: () => request<AdminPasskeysResponse>("/api/admin/passkey", { cache: "no-store" }),
  /** response 없이 = 등록 옵션 받기, 있으면 확인해 저장 */
  passkeyRegister: (name: string, response?: RegistrationResponseJSON) =>
    request<AdminPasskeyRegisterResponse>("/api/admin/passkey", post(response ? { name, response } : { name })),
  passkeyRemove: (id: string) => request<AdminPasskeysResponse>(`/api/admin/passkey/${encodeURIComponent(id)}`, { method: "DELETE" }),
  logout: () => request<{ ok: true }>("/api/admin/session", { method: "DELETE" }),
  graves: () => request<{ graves: AdminGrave[] }>("/api/admin/graves", { cache: "no-store" }),
  channels: () => request<LobbyInfo>("/api/admin/channels", { cache: "no-store" }),
  houses: () => request<{ houses: AdminHouse[] }>("/api/admin/housing", { cache: "no-store" }),
  houseAction: (id: string, action: ModAction) => request<{ ok: true }>(`/api/admin/housing/${encodeURIComponent(id)}`, post({ action })),
  /** 11/15 같은 채널 안에서 번지 옮기기 (빈 번지만) */
  moveHouse: (id: string, lot: number) => request<{ ok: true }>(`/api/admin/housing/${encodeURIComponent(id)}`, post({ action: "move", lot })),
  /** 오래 비운 집 지금 정리하기 (잠금과 상관없이 바로) */
  reclaimHouses: () => request<ReclaimReport>("/api/admin/housing/reclaim", post({})),
  guestAction: (id: string, entryId: string, action: ModAction) =>
    request<{ ok: true }>(`/api/admin/housing/${encodeURIComponent(id)}/guestbook/${encodeURIComponent(entryId)}`, post({ action })),
  errors: (days: number) => request<AdminErrorsResponse>(`/api/admin/errors?days=${days}`, { cache: "no-store" }),
  /** 11/27 오류 확인: upTo(보이는 묶음의 가장 늦은 시각)까지 확인한 것으로 — 메뉴 배지가 0이 된다 */
  errorsSeen: (upTo: number) => request<{ seenAt: number }>("/api/admin/errors", post({ upTo })),
  economy: (days: number) => request<EconomyResponse>(`/api/admin/economy?days=${days}`, { cache: "no-store" }),
  /** 유저 포인트 잔액 (운영자 제외, 서버가 몇 분 기억한다. fresh면 다시 훑는다) */
  balances: (scope: BalanceScope, q: string, fresh = false) =>
    request<AdminBalancesResponse>(
      `/api/admin/economy/balances?${new URLSearchParams({ scope, ...(q ? { q } : {}), ...(fresh ? { fresh: "1" } : {}) })}`,
      { cache: "no-store" },
    ),
  /** 닉네임으로 계정 찾기 (포인트를 모은 적 있는 계정) */
  /** 11/15 야근 빌딩 대신 정산 (서버가 잘못 거절한 판) */
  towerGrant: (b: { accountId: string; start: number; floors: number; floorMs: number }) =>
    request<{ ok: true; reward: RunReward }>("/api/admin/rpg/tower-grant", post(b)),
  /** 11/18 기록 확인 (의심 판·서버 최초 칭호 대기) */
  reviews: () => request<AdminReviewResponse>("/api/admin/rpg/review", { cache: "no-store" }),
  review: (id: string, action: "approve" | "reject") =>
    request<{ ok: true; result?: { kind: "tower"; reward: RunReward } | { kind: "first"; granted: boolean } | { kind: "top"; took: boolean } | { kind: "chair"; paid: number } }>(
      "/api/admin/rpg/review",
      post({ id, action }),
    ),
  /** 12/14 기록 확인 자동·수동 전환 (자동으로 바꾸면 쌓인 대기도 모두 인정) */
  reviewMode: (mode: "auto" | "manual") => request<AdminReviewModeResult>("/api/admin/rpg/review", post({ mode })),
  searchAccounts: (name: string) =>
    request<{ accounts: AdminAccountRow[] }>(`/api/admin/accounts/search?${new URLSearchParams({ name })}`, { cache: "no-store" }),
  /** 회원 전체 목록 (최근 접속 순 또는 총 접속 시간 순 50명씩, next를 cursor로) */
  members: (q: string, cursor: string | null, fresh = false, sort: MemberSort = "recent") =>
    request<AdminMembersResponse>(
      `/api/admin/accounts/list?${new URLSearchParams({ ...(q ? { q } : {}), ...(cursor ? { cursor } : {}), ...(sort === "stay" ? { sort } : {}), ...(fresh ? { fresh: "1" } : {}) })}`,
      { cache: "no-store" },
    ),
  /** 접속 코드 재발급 (이전 코드는 무효, 새 코드는 이 응답에서 한 번만. 운영자 계정은 막힌다) */
  reissueCode: (accountId: string) => request<CodeReissueResponse>("/api/admin/accounts/code", post({ accountId })),
  /** 최근 코드 재발급 기록 (누가·언제·누구) */
  codeLog: () => request<CodeReissueLogResponse>("/api/admin/accounts/code", { cache: "no-store" }),
  /** 성불한 묘비 (숨김 포함) */
  passed: (q: string, offset = 0) =>
    request<AdminPassedResponse>(`/api/admin/graves/passed?${new URLSearchParams({ q, offset: String(offset) })}`, { cache: "no-store" }),
  deletePassed: (id: string) => request<{ ok: true }>(`/api/admin/graves/passed/${encodeURIComponent(id)}`, { method: "DELETE" }),
  graveSettings: () => request<AdminGraveSettings>("/api/admin/graves/settings", { cache: "no-store" }),
  setGraveSettings: (passDays: number) =>
    request<AdminGraveSettings & { passedNow: number }>("/api/admin/graves/settings", send("PATCH", { passDays })),
  /** 하나든 여러 개든 일괄 처리 경로로 보낸다 */
  apply: (ids: string[], action: AdminAction) => request<AdminBulkResponse>("/api/admin/graves/bulk", post({ ids, action })),
};
