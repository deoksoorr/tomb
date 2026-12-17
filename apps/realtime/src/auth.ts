import {
  AVATAR_COLORS,
  NAME_MAX,
  ROOM_ID_RE,
  isAvatarColor,
  mapAllowed,
  normalizeName,
  verifyJoinToken,
  type JoinClaims,
  type MapId,
} from "@tomb/protocol";
import type { JoinTicket } from "./channel";
import type { Point } from "./logic";

// Origin 허용 목록, CORS, 입장 토큰 검증·거절, Worker → Channel DO 내부 헤더.

/** 브라우저가 보내는 Origin과 비교할 수 있게 정규화 (공백·끝 슬래시 제거, 소문자) */
export function normalizeOrigin(o: string): string {
  return o.trim().replace(/\/+$/, "").toLowerCase();
}

/** ALLOWED_ORIGINS="https://a.com,https://www.a.com" → Set */
export function parseOrigins(raw: string | undefined): ReadonlySet<string> {
  return new Set((raw ?? "").split(",").map(normalizeOrigin).filter(Boolean));
}

export function isAllowedOrigin(origin: string | null, allowed: ReadonlySet<string>): origin is string {
  if (origin === null) return false;
  const o = normalizeOrigin(origin);
  if (allowed.has(o)) return true;
  // 12/17 로컬 전용: "http://*:3123" = 그 포트의 아무 주소 (컴퓨터 IP가 바뀌어도 폰·다른 기기 접속). https 실서버 목록엔 쓰지 않는다
  for (const a of allowed) {
    const m = /^http:\/\/\*:(\d+)$/.exec(a);
    if (m && /^http:\/\/[a-z0-9.-]+:(\d+)$/.exec(o)?.[1] === m[1]) return true;
  }
  return false;
}

/** 허용된 Origin이면 그 Origin만 되돌려 준다(와일드카드 없음). 응답이 Origin마다 다르므로 Vary: Origin. */
export function corsHeaders(origin: string | null, allowed: ReadonlySet<string>): Record<string, string> {
  return isAllowedOrigin(origin, allowed) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : { Vary: "Origin" };
}

const VISITOR_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FALLBACK_NAME = "무명";

/**
 * 입장 토큰을 검증하고 DO에 넘길 입장 정보를 만든다. 서명이 틀렸거나, 만료됐거나, 다른 채널용이면 null.
 * 이름·색은 Vercel이 이미 검증해 서명했지만, 여기서도 길이와 색 프리셋만큼은 한 번 더 맞춘다.
 */
export async function admit(
  secret: string | undefined,
  token: string | null,
  channel: number,
  spawn: Point | undefined,
  map: MapId = "village",
): Promise<JoinTicket | null> {
  if (!secret || !token) return null;
  const claims = await verifyJoinToken(secret, token).catch(() => null);
  // 토큰은 발급받은 채널에서만 쓸 수 있다(토큰 하나로 여러 채널 자리를 차지하지 못하게). 방 토큰은 채널에 못 쓴다
  if (!claims || claims.room !== undefined || claims.channel !== channel || !VISITOR_ID_RE.test(claims.visitorId)) return null;
  // 11/15 ?m=camp: 캠핑장 허락(camp)이 있는 토큰만 캠핑장으로. 없으면 마을 — 캠핑장 좌표는 마을에서 의미가 없으니 처음 자리에서
  // 11/16 ?m=sea: 바닷가도 같은 규칙 (허락 sea)
  if (!mapAllowed(map, claims)) return ticketOf(claims, channel, undefined);
  return { ...ticketOf(claims, channel, spawn), ...(map !== "village" ? { map } : {}) };
}

/** 검증된 클레임 → DO에 넘길 입장 정보. 이름 길이와 색 프리셋은 여기서도 한 번 더 맞춘다 */
function ticketOf(claims: JoinClaims, channel: number, spawn: Point | undefined): JoinTicket {
  // 11/15: 운영자도 닉네임 그대로 (운영자 표시는 staff 클레임 — 화면이 「운영자」 칭호·금빛 이름표로 그린다)
  const name = [...normalizeName(claims.name)].slice(0, NAME_MAX).join("") || FALLBACK_NAME;
  const color = isAvatarColor(claims.color) ? claims.color : AVATAR_COLORS[0];
  return { visitorId: claims.visitorId, name, color, channel, spawn, look: claims.look ?? [], body: claims.body ?? "hood", ...(claims.dye ? { dye: claims.dye } : {}), ...(claims.staff ? { staff: true as const } : {}), ...(claims.dex ? { dex: claims.dex } : {}), ...(claims.champ ? { champ: claims.champ } : {}), ...(claims.camp ? { camp: true as const } : {}), ...(claims.sea ? { sea: true as const } : {}), ...(claims.mgr ? { mgr: true as const } : {}), ...(claims.nb ? { nb: Date.now() + claims.nb * 60_000 } : {}), ...(claims.rafts ? { rafts: true as const } : {}), ...(claims.raft ? { raft: claims.raft } : {}), ...(claims.farms ? { farms: true as const } : {}), ...(claims.farm ? { farm: claims.farm } : {}), ...(claims.ck?.length ? { ck: claims.ck } : {}) };
}

/** 대기열 토큰(channel = 0, Vercel이 TTL 600초로 발급)이면 visitorId. 채널 입장 토큰은 대기열에 쓸 수 없고 그 반대도 마찬가지다 */
export async function queueVisitor(secret: string | undefined, token: string | null): Promise<string | null> {
  if (!secret || !token) return null;
  const claims = await verifyJoinToken(secret, token).catch(() => null);
  return claims && claims.channel === 0 && claims.room === undefined && VISITOR_ID_RE.test(claims.visitorId) ? claims.visitorId : null;
}

/** 방 입장: 토큰의 room 클레임이 이 방 id와 같아야 한다(channel 0). 채널 토큰·대기열 토큰은 거절 */
export async function admitRoom(
  secret: string | undefined,
  token: string | null,
  room: string,
  spawn: Point | undefined,
): Promise<JoinTicket | null> {
  if (!secret || !token || !ROOM_ID_RE.test(room)) return null;
  const claims = await verifyJoinToken(secret, token).catch(() => null);
  if (!claims || claims.room !== room || claims.channel !== 0 || !VISITOR_ID_RE.test(claims.visitorId)) return null;
  return { ...ticketOf(claims, 0, spawn), room };
}

/**
 * 업그레이드를 끝낸 뒤 close code로 거절한다(4001/4003/4004). HTTP 오류로 거절하면 브라우저는 이유를 읽을 수 없다.
 * hibernation 소켓이 아닌 일반 소켓이라 close 프레임이 바로 나가고 핸드셰이크도 바로 끝난다.
 */
export function rejectSocket(code: number, reason: string): Response {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client });
}

// Channel DO는 공개 경로가 없고 이 Worker만 부를 수 있으므로, 검증을 끝낸 입장 정보를 내부 헤더로 넘긴다.
// 헤더 값은 ByteString이어야 해서(한글 이름) URI 인코딩한다. 클라이언트가 같은 헤더를 보내도 Worker가 덮어쓴다.
export const TICKET_HEADER = "X-Tomb-Ticket";

export function encodeTicket(t: JoinTicket): string {
  return encodeURIComponent(JSON.stringify(t));
}

export function decodeTicket(raw: string | null): JoinTicket | null {
  if (!raw) return null;
  try {
    const t = JSON.parse(decodeURIComponent(raw)) as JoinTicket;
    return t && typeof t.visitorId === "string" && Number.isInteger(t.channel) ? t : null;
  } catch {
    return null;
  }
}
