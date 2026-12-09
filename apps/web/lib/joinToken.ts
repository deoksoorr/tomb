import { LEGACY_JOIN_TOKEN_MAX_LEN, LOBBY_CACHE_SEC, pickChannel, signJoinToken, type AvatarDye, type CookFx, type LobbyInfo } from "@tomb/protocol";
import { cookFxClaim } from "./cooking/fx";
import { z } from "zod";
import { env } from "./env";
import { farmClaims, raftClaims } from "./raft/service";
import { HttpError } from "./http";
import type { JoinResponse } from "./types";

const LOBBY_TIMEOUT_MS = 1500;
/** 대기열 토큰: channel 0은 대기열 전용(실시간 서버가 그렇게 검증한다). 10분 동안 자리를 확인할 수 있다 */
const QUEUE_CHANNEL = 0;
const QUEUE_TOKEN_TTL_SEC = 600;

const count = z.number().int().min(0);
const LobbySchema = z.object({
  channels: z
    .array(z.object({ id: z.number().int().min(1).max(100), count, cap: count, open: z.boolean() }))
    .max(100),
  total: count,
  totalCap: count,
  maxChannels: z.number().int().min(1).max(100),
  threshold: z.number().min(0).max(1),
});

/** 11/17 이 인스턴스가 마지막으로 받은 로비 (실시간 서버의 /lobby 캐시와 같은 LOBBY_CACHE_SEC 동안 다시 쓴다) */
let lobbyMemo: { at: number; lobby: LobbyInfo } | null = null;

/** 시험용: 인스턴스 기억 비우기 */
export function resetLobbyMemo(): void {
  lobbyMemo = null;
}

/**
 * 서버에서 로비 조회. 느리거나 실패하거나 형태가 이상하면 null (입장 자체를 막지는 않는다).
 * 11/17 입장·동시 접속 표본·긴급 의뢰가 부를 때마다 로비 DO까지 가지 않게, 받은 값을 maxAgeMs(기본 LOBBY_CACHE_SEC) 동안 다시 쓴다.
 * 채널 상한은 Channel DO가 지키므로 몇 초 늦은 인원으로 골라도 넘치지 않는다 (만석이면 4001 → 클라이언트가 다른 채널로). 관리 화면은 0(늘 새로)
 */
export async function fetchLobbyServer(timeoutMs = LOBBY_TIMEOUT_MS, maxAgeMs = LOBBY_CACHE_SEC * 1000): Promise<LobbyInfo | null> {
  // 주소 설정 누락은 네트워크 실패와 달리 숨기지 않고 던진다
  const url = `${env.realtimeHttpUrl()}/lobby`;
  if (lobbyMemo && Date.now() - lobbyMemo.at < maxAgeMs) return lobbyMemo.lobby;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    if (!res.ok) return null;
    const parsed = LobbySchema.safeParse(await res.json());
    if (!parsed.success) return null;
    lobbyMemo = { at: Date.now(), lobby: parsed.data };
    return parsed.data;
  } catch {
    return null;
  }
}

/**
 * 채널 결정. "auto"면 로비를 보고 pickChannel로 고르고(null = 전체 만석 → 대기열. 11/20 운영자는 정원 밖이라 대기열 없이 1채널),
 * 직접 고른 채널은 로비의 maxChannels 범위인지 확인한다.
 * 로비가 응답하지 않으면 auto는 1채널, 직접 고른 채널은 입력 검증(1~99)만으로 보낸다
 * (만석이면 Channel DO가 4001로 거절하고 클라이언트가 다른 채널로 재시도한다).
 */
async function resolveChannel(requested: number | "auto", staff = false): Promise<number | null> {
  const lobby = await fetchLobbyServer();
  if (requested === "auto") return lobby ? (pickChannel(lobby) ?? (staff ? 1 : null)) : 1;
  if (lobby && requested > lobby.maxChannels)
    throw new HttpError(400, "INVALID_INPUT", `채널은 1~${lobby.maxChannels} 중에서 골라 주세요.`);
  return requested;
}

/** 입장 토큰 내용. body = 아바타 몸 모양, look = 지금 착용 중인 꾸미기 (입장하자마자 다른 사람에게 보이게) */
/** dye = 46번 염색 */
/** staff = 31번 운영자 계정 (라우트가 확인한 뒤에만), dex = 도감 100% 배지 비트 (서버가 도감 기록에서 계산), champ = 지난주 랭킹 1위 비트 */
/** camp = 11/15 캠핑장 허락 (lib/camp campOpen), sea = 11/16 바닷가 허락 (lib/sea seaOpen) */
/** mgr = 11/16 매니저 (lib/managers — 라우트가 확인한 뒤에만) */
/** nb = 11/22 새싹 남은 분 (lib/sprout — 라우트가 계정 기록으로 정한 것만) */
/** rafts·raft = 11/27 좌대 입장권 막기 켬·이 채널 입장권 (issueJoin이 채널을 정한 뒤 lib/raft raftClaims로 넣는다) */
/** farms·farm = 12/9 양식장 입장권 막기 켬·이 채널 양식장 입장권 (바닷가가 열린 서버만 — lib/raft farmClaims) */
type Claims = { visitorId: string; name: string; color: string; body: string; look: string[]; dye?: AvatarDye; staff?: true; dex?: number; champ?: number; camp?: true; sea?: true; mgr?: true; nb?: number; rafts?: true; raft?: { n: number; u: number }; farms?: true; farm?: { n: number; u: number }; ck?: CookFx[] };

/**
 * 입장 토큰 발급. 전체 만석이면 대기열 주소를 준다: 클라이언트가 QUEUE_POLL_MS마다 GET하다가
 * admitted가 오면 그 채널로 /api/join을 다시 부른다.
 */
export async function issueJoin(requested: number | "auto", claimsIn: Claims): Promise<JoinResponse> {
  let claims = claimsIn;
  const wsBase = env.realtimeWsUrl();
  const channel = await resolveChannel(requested, claims.staff === true);
  if (channel === null) {
    const token = await signJoinToken(env.joinSecret(), { ...claims, channel: QUEUE_CHANNEL }, QUEUE_TOKEN_TTL_SEC);
    return { mode: "queue", queueUrl: `${env.realtimePublicUrl()}/queue?t=${encodeURIComponent(token)}` };
  }

  // 11/27 좌대 입장권: 막기 켬 + 이 채널 입장권 (캠핑장이 열린 서버만 — GET 하나)
  // 12/1 걸린 요리 꾸미기 버프 (요리 저장소 명령 1개 — 실패하면 빼고 들어간다)
  // 12/9 양식장 입장권도 (바닷가가 열린 서버만 — GET 하나)
  const [rc, fc, ck] = await Promise.all([claims.camp ? raftClaims(claims.visitorId, channel) : Promise.resolve({}), claims.sea ? farmClaims(claims.visitorId, channel) : Promise.resolve({}), cookFxClaim(claims.visitorId)]);
  claims = { ...claims, ...rc, ...fc, ...ck };
  // 토큰은 배정된 채널 하나에만 유효하다 (토큰 하나로 여러 채널 자리를 차지하지 못하게)
  let token = await signJoinToken(env.joinSecret(), { ...claims, channel });
  // 11/22 입은 아이템 색(idye)까지 실어 옛 실시간 서버 한도(900자)를 넘으면 아이템 색만 빼고 다시 만든다 (색은 바로 뒤 착용 증서로 간다)
  if (token.length > LEGACY_JOIN_TOKEN_MAX_LEN && claims.dye?.items) {
    const charDye = { ...claims.dye };
    delete charDye.items;
    token = await signJoinToken(env.joinSecret(), { ...claims, dye: charDye, channel });
  }
  // 12/1 그래도 넘치면 요리 꾸미기 버프를 뺀다 (옛 실시간 서버 한도 — 다른 사람 화면엔 다음 먹기 때부터 보인다)
  if (token.length > LEGACY_JOIN_TOKEN_MAX_LEN && claims.ck) {
    const rest = { ...claims };
    delete rest.ck;
    if (rest.dye?.items) {
      const charDye = { ...rest.dye };
      delete charDye.items;
      rest.dye = charDye;
    }
    token = await signJoinToken(env.joinSecret(), { ...rest, channel });
  }
  return { mode: "channel", channel, token, wsUrl: `${wsBase}/ch/${channel}?t=${encodeURIComponent(token)}`, ...(claims.camp ? { campOpen: true as const } : {}), ...(claims.sea ? { seaOpen: true as const } : {}) };
}
