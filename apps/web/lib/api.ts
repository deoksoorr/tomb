import type {
  ChampMeResponse,
  ChampResponse,
  RaceResponse,
  TitlesResponse,
  WearResponse,
  ActivityResponse,
  ApiError,
  AttendResponse,
  BuyResponse,
  CodeLoginResponse,
  GoogleClaimResponse,
  GoogleStatusResponse,
  CodeResponse,
  CreateGraveResponse,
  FlowerResponse,
  GraveDetailResponse,
  GraveInput,
  GraveListResponse,
  InquiryInfoResponse,
  InquiryInput,
  InquiryResponse,
  LookGrantResponse,
  Me,
  NameChangeResponse,
  NameCheckResponse,
  NameClaimResponse,
  MyGraveStatusResponse,
  NoticeListResponse,
  PassedListResponse,
  PointRankResponse,
  RankBoard,
  RankPeriod,
  RankResponse,
  PresenceResponse,
  StayBonusResponse,
  PublicGrave,
  ShrineListResponse,
  QuickGraveInput,
  ReportResponse,
  RetainResponse,
  SessionResponse,
  UpdateGraveResponse,
  UseItemResponse,
  VersionResponse,
} from "./types";
import type { BagShopBuyResponse, BagShopStatus } from "./forage/bagShop";
import type { ReportReason } from "./reports";
import type { PlayEndResponse, PlayKind, PlayStartResponse } from "./retainPlay";
import { netQuiet, netQuietSince, reportClientError } from "./hooks/errorReporting";
import { deviceHeaders } from "./deviceMark";
import { signalMaintenance } from "./maintClient";
import { firstSource } from "./signupSourceClient";

// 브라우저 → Next API 호출. 서버가 준 한국어 메시지를 그대로 사용자에게 보여 준다.

const FALLBACK_MESSAGE = "연결이 불안정해요. 잠시 후 다시 시도해 주세요.";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** 429면 서버가 준 Retry-After (초) — 11/22 색 입기 잠금 남은 시간 */
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

export function isAbortError(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

/** 사용자에게 보여 줄 메시지 */
export function errorMessage(e: unknown): string {
  return e instanceof ApiRequestError ? e.message : FALLBACK_MESSAGE;
}

/** 11/18 성공한 JSON 응답 엿듣기 (오늘의 할 일 진행 `todo`·첫 걸음 판정 — components/overlay/RetainHud). 듣는 쪽이 던져도 응답은 그대로 */
export type ApiJsonListener = (path: string, body: unknown, init?: RequestInit) => void;
const jsonListeners = new Set<ApiJsonListener>();
export function onApiJson(fn: ApiJsonListener): () => void {
  jsonListeners.add(fn);
  return () => {
    jsonListeners.delete(fn);
  };
}

/** JSON 응답을 받고, 실패하면 서버의 `{ error }`를 ApiRequestError로 바꾼다 (관리자 화면도 같이 쓴다) */
/** 12/17 일시적 연결 실패 다시 시도: 읽기(GET·HEAD)만, 이만큼 쉬고 (최대 2번) */
export const NET_RETRY_DELAYS_MS = [400, 1200] as const;

/** 다시 시도해도 되는 요청인지 (순수): 멱등인 읽기만 */
export function isRetryableRequest(init?: RequestInit): boolean {
  const m = (init?.method ?? "GET").toUpperCase();
  return m === "GET" || m === "HEAD";
}

const wait = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });

/** fetch + 일시적 연결 실패면 읽기만 짧게 다시 시도. 끝내 실패하면 마지막 오류를 던진다 */
async function fetchWithRetry(path: string, init?: RequestInit): Promise<Response> {
  const tries = isRetryableRequest(init) ? NET_RETRY_DELAYS_MS.length : 0;
  for (let i = 0; ; i++) {
    try {
      return await fetch(path, init);
    } catch (e) {
      // 끊어 달라고 한 요청·떠나는 중·숨김·오프라인이면 다시 시도하지 않는다 (돌아오면 화면이 알아서 다시 묻는다)
      if (isAbortError(e) || init?.signal?.aborted || i >= tries || netQuiet() || navigator.onLine === false) throw e;
      await wait(NET_RETRY_DELAYS_MS[i], init?.signal);
      if (init?.signal?.aborted) throw e;
    }
  }
}

/** JSON 응답을 받고, 실패하면 서버의 `{ error }`를 ApiRequestError로 바꾼다 (관리자 화면도 같이 쓴다) */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  const startedAt = Date.now();
  try {
    res = await fetchWithRetry(path, init);
  } catch (e) {
    if (isAbortError(e) || init?.signal?.aborted) throw e;
    // 11/26 API 실패(연결 실패)도 남긴다 — 같은 경로는 세션당 한 번·분당 5건 (errorReporting이 묶어 보낸다).
    // 11/27 새로고침·닫는 중, 탭이 뒤에 있거나 막 깬 직후, 오프라인이면 남기지 않는다 (서버 탓이 아닌 끊김이 오류로 쌓였다)
    // 12/17 요청을 보낸 뒤 한 번이라도 탭이 뒤로 갔거나 오프라인이었으면 그것도 (폰 앱 전환 중 끊긴 GET /api/me·/api/forage/urgent)
    if (!netQuietSince(startedAt) && navigator.onLine !== false) reportClientError("api", new Error(`${init?.method ?? "GET"} ${path.split("?")[0]} → 연결 실패`));
    throw new ApiRequestError(0, "NETWORK", FALLBACK_MESSAGE);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body as Partial<ApiError> | null)?.error;
    // 11/26 서버 점검 중 (미들웨어 503): 오류로 세지 않고 점검 화면
    if (res.status === 503 && err?.code === "MAINTENANCE") {
      signalMaintenance();
      throw new ApiRequestError(503, "MAINTENANCE", err.message ?? "서버 점검 중이에요.");
    }
    // 서버가 터진 경우만 운영자에게 알린다 (4xx는 사용자 입력 문제)
    if (res.status >= 500) reportClientError("api", new Error(`${init?.method ?? "GET"} ${path} → ${res.status} ${err?.code ?? ""}`));
    const retry = Number(res.headers?.get?.("retry-after"));
    throw new ApiRequestError(res.status, err?.code ?? "UNKNOWN", err?.message ?? FALLBACK_MESSAGE, retry > 0 ? retry : undefined);
  }
  for (const fn of jsonListeners) {
    try {
      fn(path, body, init);
    } catch {
      // 엿듣는 쪽 실수가 요청을 깨지 않게
    }
  }
  return body as T;
}

const OWNER_HEADER = "x-owner-token";

function jsonInit(method: string, data: unknown, headers?: Record<string, string>): RequestInit {
  return { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) };
}

const gravePath = (id: string, sub = "") => `/api/graves/${encodeURIComponent(id)}${sub}`;

/** 내 계정이 세운 묘비는 토큰 없이도 고칠 수 있다 (토큰은 계정 개편 전 묘비용) */
const ownerHeaders = (ownerToken: string | null): Record<string, string> =>
  ownerToken ? { [OWNER_HEADER]: ownerToken } : {};

export const api = {
  /** fresh: 이 기기의 기존 계정을 버리고 새 계정으로 ("새로 시작") */
  // 같은 사람 판정용 기기 표시·브라우저 환경 머리글을 같이 보낸다 (lib/deviceMark)
  startSession: async (fresh = false) =>
    request<SessionResponse>("/api/session", fresh ? jsonInit("POST", { fresh: true }, await deviceHeaders()) : { method: "POST", headers: await deviceHeaders() }),
  logout: () => request<unknown>("/api/me/logout", { method: "POST" }),
  /** 채널마다 묘지가 따로다 */
  listGraves: (channel: number, signal?: AbortSignal) =>
    request<GraveListResponse>(`/api/graves?channel=${channel}`, { signal }),
  /** 상세는 목록의 CDN 캐시(30초)를 거치지 않는다 */
  graveDetail: (id: string, signal?: AbortSignal) =>
    request<GraveDetailResponse>(gravePath(id), { cache: "no-store", signal }),
  createGrave: (input: QuickGraveInput) => request<CreateGraveResponse>("/api/graves", jsonInit("POST", input)),
  /** PATCH는 전체 교체 (style은 계약의 GraveInput에 아직 없어 덧붙인다) */
  updateGrave: (id: string, ownerToken: string | null, input: GraveInput & { style?: string }) =>
    request<UpdateGraveResponse>(gravePath(id), jsonInit("PATCH", input, ownerHeaders(ownerToken))),
  deleteGrave: (id: string, ownerToken: string | null) =>
    request<unknown>(gravePath(id), { method: "DELETE", headers: ownerHeaders(ownerToken) }),
  /** 31번 운영자 계정 전용 완전 삭제 (서버가 운영자 계정 + 관리자 IP를 확인한다) */
  staffDeleteGrave: (id: string) => request<{ ok: true }>(gravePath(id, "/staff"), { method: "DELETE" }),
  flower: (id: string) => request<FlowerResponse>(gravePath(id, "/flower"), { method: "POST" }),
  report: (id: string, reason: ReportReason) =>
    request<ReportResponse>(gravePath(id, "/report"), jsonInit("POST", { reason })),

  me: () => request<Me>("/api/me", { cache: "no-store" }),
  /** 출석. name은 계정에 이름이 아직 없을 때만 저장된다(코드로 시작한 기기가 이름을 덮어쓰지 않게) */
  /** 출석. 이름·색·몸은 계정에 값이 아직 없을 때만 저장된다(코드로 시작·이어서 들어가기가 덮어쓰지 않게) */
  // 11/26 src = 처음 방문 유입 (이번에 계정이 처음 만들어졌을 때만 서버가 저장한다 — lib/signupSourceClient)
  attend: (name: string, color: string, body?: string) =>
    request<AttendResponse>("/api/me/attend", jsonInit("POST", { name, color, ...(body ? { body } : {}), src: firstSource() ?? {} })),
  issueCode: () => request<CodeResponse>("/api/me/code", { method: "POST" }),
  /** 11/18 다른 기기에서 모두 로그아웃 (지금 기기는 남는다) */
  logoutOthers: () => request<{ ok: true }>("/api/me/sessions", { method: "POST" }),
  loginWithCode: (code: string) => request<CodeLoginResponse>("/api/me/login", jsonInit("POST", { code })),
  /** 구글 연결 상태 (구글 설정이 없으면 404) · 연결 끊기 · 구글로 새로 만든 계정에 연결 */
  googleStatus: () => request<GoogleStatusResponse>("/api/me/google", { cache: "no-store" }),
  googleUnlink: () => request<GoogleStatusResponse>("/api/me/google", { method: "DELETE" }),
  googleClaim: () => request<GoogleClaimResponse>("/api/auth/google/claim", { method: "POST" }),
  myLook: () => request<LookGrantResponse>("/api/me/look", { cache: "no-store" }),
  /** 벗어 둔 꾸미기 다시 입기 / 부위 벗기 */
  wear: (itemId: string) => request<WearResponse>("/api/me/wear", jsonInit("POST", { itemId })),
  unequip: (slot: string) => request<WearResponse>("/api/me/unequip", jsonInit("POST", { slot })),
  /** 칭호: 얻은 것·낀 것 / 하나 끼우기(null = 빼기) */
  titles: () => request<TitlesResponse>("/api/me/titles", { cache: "no-store" }),
  /** 12/9 slot "perk" = 능력 칭호 · "look" = 보이는 칭호 (없으면 두 칸 모두) */
  setTitle: (id: string | null, slot?: "perk" | "look") => request<WearResponse>("/api/me/titles", jsonInit("POST", slot ? { id, slot } : { id })),
  /** 칭호 알림 기록 (알림 창을 띄운 것·가방에서 본 것) */
  titleFav: (id: string, on: boolean) => request<{ favs: string[] }>("/api/me/titles/favs", jsonInit("POST", { id, on })),
  titleMarks: (marks: { announced?: string[]; seen?: string[] }) => request<{ ok: true }>("/api/me/titles/marks", jsonInit("POST", marks)),
  buy: (itemId: string) => request<BuyResponse>("/api/shop/buy", jsonInit("POST", { itemId })),
  /** 12/10 상점 가방 확장: 지금 단계 / 다음 단계 사기 (level = 지금 단계) */
  bagShop: () => request<BagShopStatus>("/api/shop/bag", { cache: "no-store" }),
  buyBag: (level: number) => request<BagShopBuyResponse>("/api/shop/bag", jsonInit("POST", { level })),
  /** 아이템 사용 (이름이 use로 시작하면 훅으로 오해받으므로 spend) */
  spendItem: (itemId: string, graveId?: string) =>
    request<UseItemResponse>("/api/shop/use", jsonInit("POST", graveId ? { itemId, graveId } : { itemId })),
  version: () => request<VersionResponse>("/api/version", { cache: "no-store" }),
  notices: () => request<NoticeListResponse>("/api/notices"),
  inquiryInfo: () => request<InquiryInfoResponse>("/api/inquiry", { cache: "no-store" }),
  inquire: (input: InquiryInput) => request<InquiryResponse>("/api/inquiry", jsonInit("POST", input)),
  // lite=1: 계정 전체 대신 바뀐 값(tick)만 받는다 (서버 Redis 명령 절약). sid = 이 화면 (숨긴 동안 몰아서 정산)
  presence: (sid: string) => request<PresenceResponse>(`/api/me/presence?lite=1&sid=${encodeURIComponent(sid)}`, { method: "POST" }),
  stayBonus: () => request<StayBonusResponse>("/api/me/stay-bonus", { method: "POST" }),
  activity: () => request<ActivityResponse>("/api/me/activity", { cache: "no-store" }),
  activitySeen: (at: number) => request<unknown>("/api/me/activity/seen", jsonInit("POST", { at })),
  changeName: (name: string) => request<NameChangeResponse>("/api/me/name", jsonInit("POST", { name })),
  /** 닉네임 미리 확인 (규칙 + 다른 계정이 쓰는지) */
  checkName: (name: string, init?: RequestInit) =>
    request<NameCheckResponse>(`/api/names?name=${encodeURIComponent(name)}`, { cache: "no-store", ...init }),
  /** 이름 등록: 계정에 이름이 없을 때·휴면에서 돌아와 다시 정할 때 (무료). 다른 계정이 쓰면 409 NAME_TAKEN */
  claimName: (name: string) => request<NameClaimResponse>("/api/names", jsonInit("POST", { name })),
  finishTutorial: () => request<unknown>("/api/me/tutorial", { method: "POST" }),
  /** 12/2 프롤로그를 봤다고 계정에 표시 */
  finishPrologue: () => request<unknown>("/api/me/prologue", { method: "POST" }),
  /** 12/2 이야기 1장 장면 하나를 봤다고 계정에 표시 (lib/story1) */
  seeStory1: (beat: string) => request<unknown>("/api/me/story", jsonInit("POST", { beat })),
  /** 12/3 이야기 2·3·4장 장면을 봤다고 표시 · 진행 다시 읽기 · 3장 도시락 (lib/story) */
  seeStory: (ch: 2 | 3 | 4, beat: string) => request<{ me: Me }>("/api/me/story", jsonInit("POST", { ch, beat })),
  storyMe: () => request<{ me: Me }>("/api/me/story"),
  storyOpen: (ch: 2 | 3) => request<{ me: Me }>("/api/me/story", jsonInit("POST", { open: ch })),
  storyDo: (what: "lunch" | "clams") => request<{ me: Me }>("/api/me/story", jsonInit("POST", { do: what })),
  storyRead: (ch: 1 | 2 | 3 | 4) => request<{ me: Me }>("/api/me/story", jsonInit("POST", { read: ch })),
  storyClaim: (ch: 1 | 2 | 3 | 4) => request<{ me: Me }>("/api/me/story", jsonInit("POST", { claim: ch })),
  /** 11/18 새 이웃 꾸러미·첫 걸음·오늘의 할 일 (lib/retain) */
  retainPath: () => request<RetainResponse>("/api/me/retain", jsonInit("POST", { do: "path" })),
  retainStep: (step: string) => request<RetainResponse>("/api/me/retain", jsonInit("POST", { do: "step", step })),
  retainSeen: () => request<RetainResponse>("/api/me/retain", jsonInit("POST", { do: "seen" })),
  retainFirst: () => request<RetainResponse>("/api/me/retain", jsonInit("POST", { do: "first" })),
  retainTodo: (which: number) => request<RetainResponse>("/api/me/retain", jsonInit("POST", { do: "todo", which })),
  /** 11/19 오늘 미션 놀이 판 기록 (lib/retainPlay) — 끝 응답의 todo는 onApiJson이 받아 미션 진행을 맞춘다 */
  retainPlayStart: (kind: PlayKind) => request<PlayStartResponse>("/api/me/retain", jsonInit("POST", { do: "playStart", kind })),
  retainPlayEnd: (ticket: string, done: boolean, ms?: number) => request<PlayEndResponse>("/api/me/retain", jsonInit("POST", { do: "playEnd", ticket, done, ...(ms !== undefined ? { ms } : {}) })),
  /** me=1: 내 순위까지 (개인화 응답이라 CDN 캐시를 타지 않는다) */
  pointRank: () => request<PointRankResponse>("/api/rank/points?me=1", { cache: "no-store" }),
  /** 49번 랭킹 (포인트·사냥). zone은 huntBest의 사냥터(난이도 id) */
  rank: (board: RankBoard, period: RankPeriod, zone?: string, fish?: string) =>
    request<RankResponse>(`/api/rank?${new URLSearchParams({ board, period, me: "1", ...(zone ? { zone } : {}), ...(fish ? { fish } : {}) })}`, { cache: "no-store" }),
  /** 주간 랭킹 1위: 지난주 1위·명예의 전당 + 내 1위 값·아직 안 본 1위 알림 */
  champ: () => request<ChampResponse>("/api/champ?me=1", { cache: "no-store" }),
  /** 내 1위 상태 (가볍게 — 접속 중 확인용) */
  champMe: () => request<ChampMeResponse>("/api/champ/me", { cache: "no-store" }),
  /** 1위 알림 창을 봤다 */
  champSeen: (week: string) => request<unknown>("/api/champ/seen", jsonInit("POST", { week })),
  /** "전용 오라 보이기"(1위 오라) 켜기·끄기 (지금 1위인 사람만) */
  champAura: (on: boolean) => request<WearResponse>("/api/champ/aura", jsonInit("POST", { on })),
  /** 이번 주 레이스 (랭킹 3개 1~3등·마감·내 순위) */
  race: () => request<RaceResponse>("/api/champ/race", { cache: "no-store" }),
  /** 성불한 이야기들 (최신 성불 순, 검색) */
  passed: (q: string, offset = 0) =>
    request<PassedListResponse>(`/api/graves/passed?${new URLSearchParams({ ...(q ? { q } : {}), ...(offset ? { offset: String(offset) } : {}) })}`),
  /** 1인 1묘비: 지금 내 묘비와 성불 시각 */
  myGrave: () => request<MyGraveStatusResponse>("/api/me/grave", { cache: "no-store" }),
  shrine: () => request<ShrineListResponse>("/api/shrine", { cache: "no-store" }),
  /** 계약에 응답 형태가 없어 복구된 묘비가 오면 쓰고, 없으면 목록 갱신에 맡긴다 */
  restoreFromShrine: (id: string) =>
    request<{ grave?: PublicGrave }>(`/api/shrine/${encodeURIComponent(id)}/restore`, { method: "POST" }),
};
