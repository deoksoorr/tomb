import { b64urlDecode, b64urlEncode, hmacSign, hmacVerify } from "./token";
import { sanitizeLook, isFireworkId, MEGAPHONE_MAX, type Look, type MegaphoneScope } from "./items";
import { CHAMP_ALL, CHAMP_AURA_OFF, isAvatarBody } from "./constants";
import { packDye, packItemDye, sanitizeItemDye, unpackWireDye, type AvatarDye } from "./dye";
import { bbqItem, DRUNK_MAX, DRUNK_STEP_MS, isBbqId, type BbqItemId } from "./bbq";
import { GOBLIN_POINTS_CAP } from "./npc";
import { isRaftNum, RAFT_RENEW_WINDOW_MS, RAFT_TICKET_MS } from "./raft";
import { COOK_FX_MAX_MS, sanitizeCookFx, type CookFx } from "./cookFx";
import { COOK_FOOD_ID_RE, COOK_SHARE_ID_RE, COOK_SHARE_MS, cookSpotById } from "./cookShare";
import { NAME_MAX } from "./names";
import { MARINA_BERTH_COUNT, PATROL_BERTH_N, isDinghyBerth } from "./seaMarina";
import { DINGHY_TIER, isDinghyDesign } from "./dinghy";
import { isPatrolYachtId, isYachtDeckDesign, isYachtDeckTier, PATROL_TIER, YACHT_ID_RE, YACHT_PATROL_DESIGN, YACHT_SHIP_NAME_MAX, type YachtDeckDesign, type YachtDeckTier } from "./yachtDeck";

// Vercel(포인트·가방의 원천)이 서명하고 실시간 서버가 검증하는 짧은 증서. 비밀키는 JOIN_SECRET.
//  - look: 지금 착용 중인 꾸미기. 실시간 서버는 검증 후 채널에 브로드캐스트한다.
//  - firework: 폭죽 1발 사용권. nonce는 한 번만 쓸 수 있다(서버가 기억해 재사용을 막는다).
//  - goblin(22번): 방향이 반대 — 실시간 서버가 "황금 고블린을 가장 먼저 잡은 사람"에게 서명해 주고 Vercel(/api/goblin)이 검증해
//    포인트를 준다. nonce = 고블린 id (한 마리당 한 번만 지급, 웹이 기억한다).
//  - megaphone(23번): 확성기 1번. Vercel이 금칙어·도배를 거르고 확성기를 소모한 뒤 닉네임·문장을 그대로 서명한다.
//    실시간 서버는 검증 후 그 문장만 방송한다(내용을 바꿀 수 없다). nonce = 확성기 기록 id (한 번만 방송).

export type Grant =
  /** 46·25번: dye·body가 있으면 염색·몸 모양도 같이 바꾼다 (옛 웹이 낸 증서엔 없다 → 실시간 서버는 그대로 둔다) */
  /** 주간 1위: champ = 지금 1위 비트(+ 오라 끔 표시, 0 = 1위 아님)가 있으면 실시간 서버가 다른 사람 화면의 배지·오라도 바꾼다 */
  /** 11/16 mgr = 매니저 표시 (1 = 매니저, 0 = 아님 — 해제되면 실시간 서버가 칭호를 바로 뗀다). 옛 웹이 낸 증서엔 없다 → 그대로 */
  | { kind: "look"; visitorId: string; look: Look; exp: number; dye?: AvatarDye; body?: string; champ?: number; mgr?: 0 | 1 }
  | { kind: "firework"; visitorId: string; item: string; nonce: string; exp: number }
  | { kind: "goblin"; visitorId: string; points: number; nonce: string; exp: number }
  /** ch = 외친 채널 (scope가 channel이면 그 채널 DO만 받아 준다) */
  | { kind: "megaphone"; visitorId: string; nonce: string; name: string; text: string; scope: MegaphoneScope; ch: number; exp: number; /** 운영자 계정 (이름 금색 표시용) */ staff?: true; /** 11/16 매니저 계정 ("매니저" 딱지) */ mgr?: true }
  /**
   * 11/15 캠핑장 바베큐 한 접시·한 잔: until(epoch ms)까지 효과 (bbq.ts). nonce는 한 번만.
   * 마실 거리(취기)면 lv = 마신 뒤 취기 단계, at = 마신 시각 (until = 다 깨는 시각)
   */
  | { kind: "bbq"; visitorId: string; item: BbqItemId; until: number; nonce: string; exp: number; lv?: number; at?: number }
  /**
   * 11/27 좌대 입장권: ch 채널 n번 좌대를 until(epoch ms)까지 (사기·연장·다시 받기 — 같은 증서를 다시 보내도 그대로 덮어쓸 뿐).
   * 11/29 nonce = 증서마다 새 값 → 실시간 서버가 채널을 건너 한 번만 받는다 (옛 웹이 낸 증서엔 없다 — 그때는 예전처럼)
   */
  | { kind: "raft"; visitorId: string; ch: number; n: number; until: number; exp: number; nonce?: string }
  /** 12/9 바닷가 양식장 입장권: ch 채널 n번 양식장 좌대를 until까지 (규칙·검증은 좌대와 같다 — 주인 표는 따로). nonce는 한 번만 */
  | { kind: "farm"; visitorId: string; ch: number; n: number; until: number; exp: number; nonce: string }
  /** 12/1 요리 꾸미기 버프: 먹은 뒤 걸린 꾸미기 버프 목록 전체 (cookFx.ts — 빈 배열이면 다 풀렸다). nonce는 한 번만 */
  | { kind: "cook"; visitorId: string; ck: CookFx[]; nonce: string; exp: number }
  /**
   * 12/4 모닥불 나눠먹기 (cookShare.ts): visitorId = 나눈 사람, id = 나눔 id, spot = 모닥불 요리 자리 id, food = 먹은 요리, name = 나눈 사람 이름,
   * ch = 나눈 채널, until = 나눔이 끝나는 시각 (epoch ms). 실시간 서버는 보낸 사람이 그 모닥불 옆인지 보고 둘레 사람에게만 알린다
   */
  | { kind: "share"; visitorId: string; id: string; spot: string; food: string; name: string; ch: number; until: number; nonce: string; exp: number }
  /**
   * 12/9 요트 주인 타기 (yachtDeck.ts): visitorId = 주인, id = 요트 id, ch·b = 정박 채널·칸, tier·d = 단계·디자인 (갑판 자리표), nm = 배 이름 (이름표와 같은 말).
   * 실시간 서버는 그 채널이고 주인이 칸 앞에 있을 때만 갑판에 올린다. 같은 증서를 다시 보내도 같은 배에 다시 오를 뿐이라 nonce는 없다
   */
  | { kind: "yacht"; visitorId: string; id: string; ch: number; b: number; tier: YachtDeckTier; d: YachtDeckDesign; nm: string; exp: number };

export const GRANT_TTL_SEC = 60;
/** 증서 최대 길이. 확성기 증서는 닉네임·문장(한글 60자)을 품어 다른 증서보다 길다 */
export const MAX_GRANT_LEN = 1200;

const enc = new TextEncoder();
const dec = new TextDecoder();

export async function signGrant(secret: string, g: Grant): Promise<string> {
  // look 증서의 염색은 짧은 형식("aabbcc..f4a7b9", 기본색이면 "")으로 싣는다.
  // 11/22 입은 아이템 색은 idye에 따로 (dye는 옛 형식 그대로 — 옛 실시간 서버는 32자 넘는 dye를 통째로 버린다). 없으면 idye는 뺀다
  const itemDye = g.kind === "look" && g.dye !== undefined ? packItemDye(sanitizeItemDye(g.dye.items, g.look)) : "";
  const wire = g.kind === "look" && g.dye !== undefined ? { ...g, dye: packDye(g.dye), ...(itemDye ? { idye: itemDye } : {}) } : g;
  const body = b64urlEncode(enc.encode(JSON.stringify(wire)));
  return `${body}.${await hmacSign(secret, "grant:" + body)}`;
}

export async function verifyGrant(
  secret: string,
  token: string,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<Grant | null> {
  if (typeof token !== "string" || token.length > MAX_GRANT_LEN) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  if (!(await hmacVerify(secret, "grant:" + body, token.slice(dot + 1)))) return null;
  const raw = b64urlDecode(body);
  if (!raw) return null;
  let g: Record<string, unknown>;
  try {
    g = JSON.parse(dec.decode(raw));
  } catch {
    return null;
  }
  if (typeof g.visitorId !== "string" || typeof g.exp !== "number" || g.exp < nowSec) return null;
  const look = g.kind === "look" ? sanitizeLook(g.look) : [];
  if (g.kind === "look")
    return {
      kind: "look",
      visitorId: g.visitorId,
      look,
      exp: g.exp,
      ...(typeof g.dye === "string" ? { dye: unpackWireDye(g.dye, g.idye, look) } : {}),
      ...(isAvatarBody(g.body) ? { body: g.body } : {}),
      ...(isChampField(g.champ) ? { champ: g.champ } : {}),
      ...(g.mgr === 0 || g.mgr === 1 ? { mgr: g.mgr } : {}),
    };
  // 폭죽 id: 아는 폭죽이거나, 실시간 서버보다 웹이 먼저 배포돼 아직 모르는 새 폭죽(fw_ + 영소문자·숫자). 증서는 Vercel 서명이라 믿고 중계만 한다
  // (받는 옛 클라이언트는 모르는 폭죽을 기본 금빛 폭죽으로 터뜨린다)
  if (g.kind === "firework" && (isFireworkId(g.item) || isNewFireworkId(g.item)) && typeof g.nonce === "string" && g.nonce.length <= 32)
    return { kind: "firework", visitorId: g.visitorId, item: g.item, nonce: g.nonce, exp: g.exp };
  if (g.kind === "goblin" && typeof g.points === "number" && Number.isInteger(g.points) && g.points > 0 && g.points <= GOBLIN_POINTS_CAP && typeof g.nonce === "string" && g.nonce.length <= 32)
    return { kind: "goblin", visitorId: g.visitorId, points: g.points, nonce: g.nonce, exp: g.exp };
  if (
    g.kind === "megaphone" &&
    typeof g.nonce === "string" &&
    g.nonce.length <= 32 &&
    typeof g.name === "string" &&
    [...g.name].length <= 20 &&
    typeof g.text === "string" &&
    [...g.text].length >= 1 &&
    [...g.text].length <= MEGAPHONE_MAX &&
    (g.scope === "channel" || g.scope === "all") &&
    typeof g.ch === "number" &&
    Number.isInteger(g.ch) &&
    g.ch >= 1 &&
    g.ch <= 100
  )
    return { kind: "megaphone", visitorId: g.visitorId, nonce: g.nonce, name: g.name, text: g.text, scope: g.scope, ch: g.ch, exp: g.exp, ...(g.staff === true ? { staff: true as const } : {}), ...(g.mgr === true ? { mgr: true as const } : {}) };
  // 11/15 바베큐: 끝나는 시각은 그 메뉴 길이(+여유) 안이어야 한다 (터무니없이 오래 커지지 않게).
  // 마실 거리(취기)는 단계 1~DRUNK_MAX와 마신 시각이 있어야 하고, 끝나는 시각 = 다 깨는 시각
  if (
    g.kind === "bbq" &&
    isBbqId(g.item) &&
    typeof g.until === "number" &&
    Number.isFinite(g.until) &&
    typeof g.nonce === "string" &&
    g.nonce.length <= 32
  ) {
    const item = bbqItem(g.item)!;
    if (item.kind === "drunk") {
      const lv = g.lv;
      const at = g.at;
      if (typeof lv !== "number" || !Number.isInteger(lv) || lv < 1 || lv > DRUNK_MAX || typeof at !== "number" || !Number.isFinite(at)) return null;
      if (at > nowSec * 1000 + GRANT_TTL_SEC * 1000 || g.until !== at + lv * DRUNK_STEP_MS) return null;
      return { kind: "bbq", visitorId: g.visitorId, item: g.item, until: g.until, nonce: g.nonce, exp: g.exp, lv, at };
    }
    // 컨디숑(술 깨기): 내린 뒤 단계 0~DRUNK_MAX-1 (0 = 다 깼다), 끝나는 시각 = 다 깨는 시각
    if (item.kind === "sober") {
      const lv = g.lv;
      const at = g.at;
      if (typeof lv !== "number" || !Number.isInteger(lv) || lv < 0 || lv >= DRUNK_MAX || typeof at !== "number" || !Number.isFinite(at)) return null;
      if (at > nowSec * 1000 + GRANT_TTL_SEC * 1000 || g.until !== at + lv * DRUNK_STEP_MS) return null;
      return { kind: "bbq", visitorId: g.visitorId, item: g.item, until: g.until, nonce: g.nonce, exp: g.exp, lv, at };
    }
    if (g.until > nowSec * 1000 + (item.ms + GRANT_TTL_SEC * 1000)) return null;
    return { kind: "bbq", visitorId: g.visitorId, item: g.item, until: g.until, nonce: g.nonce, exp: g.exp };
  }
  if (g.kind === "raft") return raftGrantOf(g, nowSec);
  if (
    g.kind === "yacht" &&
    typeof g.id === "string" &&
    YACHT_ID_RE.test(g.id) &&
    typeof g.ch === "number" &&
    Number.isInteger(g.ch) &&
    g.ch >= 1 &&
    g.ch <= 100 &&
    typeof g.b === "number" &&
    Number.isInteger(g.b) &&
    g.b >= 1 &&
    isYachtDeckTier(g.tier) &&
    isYachtDeckDesign(g.d) &&
    // 12/13 어업지도단속선: 10번 칸 ↔ 디자인 patrol 1단계 (둘 다이거나 둘 다 아니거나) · 12/16 쪽배: 11~14번 칸 ↔ 쪽배 디자인 1단계
    (g.b === PATROL_BERTH_N
      ? g.d === YACHT_PATROL_DESIGN && g.tier === PATROL_TIER && isPatrolYachtId(g.id)
      : isDinghyBerth(g.b)
        ? isDinghyDesign(g.d) && g.tier === DINGHY_TIER
        : g.b <= MARINA_BERTH_COUNT && g.d !== YACHT_PATROL_DESIGN && !isDinghyDesign(g.d)) &&
    typeof g.nm === "string" &&
    [...g.nm].length >= 1 &&
    [...g.nm].length <= YACHT_SHIP_NAME_MAX
  )
    return { kind: "yacht", visitorId: g.visitorId, id: g.id, ch: g.ch, b: g.b, tier: g.tier, d: g.d, nm: g.nm, exp: g.exp };
  if (g.kind === "farm") {
    const r = raftGrantOf(g, nowSec);
    return r && r.kind === "raft" && r.nonce ? { ...r, kind: "farm", nonce: r.nonce } : null;
  }
  // 12/1 요리 꾸미기 버프: 모양이 맞고 끝나는 시각이 (지금 + 가장 긴 버프 + 증서 여유) 안인 것만. 끝난 것은 뺀다
  if (g.kind === "cook" && Array.isArray(g.ck) && typeof g.nonce === "string" && g.nonce.length > 0 && g.nonce.length <= 32) {
    const nowMs = nowSec * 1000;
    if (g.ck.some((x) => !x || typeof x !== "object" || typeof (x as { u?: unknown }).u !== "number" || (x as { u: number }).u > nowMs + COOK_FX_MAX_MS + GRANT_TTL_SEC * 1000)) return null;
    return { kind: "cook", visitorId: g.visitorId, ck: sanitizeCookFx(g.ck, nowMs - GRANT_TTL_SEC * 1000), nonce: g.nonce, exp: g.exp };
  }
  if (g.kind === "share") return shareGrantOf(g, nowSec);
  return null;
}

/** 12/4 나눔 증서: 모닥불 자리·요리 id·이름·채널 모양, 끝나는 시각은 지금 + 나눔 시간(+증서 여유) 안 */
function shareGrantOf(g: Record<string, unknown>, nowSec: number): Grant | null {
  const { id, spot, food, name, ch, until, nonce } = g;
  if (typeof id !== "string" || !COOK_SHARE_ID_RE.test(id) || typeof nonce !== "string" || nonce.length < 1 || nonce.length > 32) return null;
  if (cookSpotById(spot)?.kind !== "bonfire" || typeof food !== "string" || !COOK_FOOD_ID_RE.test(food)) return null;
  if (typeof name !== "string" || !name || [...name].length > NAME_MAX * 2) return null;
  if (typeof ch !== "number" || !Number.isInteger(ch) || ch < 1 || ch > 100) return null;
  if (typeof until !== "number" || !Number.isFinite(until) || until > nowSec * 1000 + COOK_SHARE_MS + GRANT_TTL_SEC * 1000) return null;
  return { kind: "share", visitorId: g.visitorId as string, id, spot: spot as string, food, name, ch, until, nonce, exp: g.exp as number };
}

/** 11/27 좌대 증서: 번호 1~6 · 채널 1~100 · 끝나는 시각은 지금 + 한 장 길이 + 연장 창(+여유) 안 (11/29 연장은 끝나기 10분 전부터라 남은 10분 + 2시간까지 온다) */
function raftGrantOf(g: Record<string, unknown>, nowSec: number): Grant | null {
  const { ch, n, until } = g;
  if (!isRaftNum(n) || typeof ch !== "number" || !Number.isInteger(ch) || ch < 1 || ch > 100) return null;
  if (typeof until !== "number" || !Number.isFinite(until) || until > nowSec * 1000 + RAFT_TICKET_MS + RAFT_RENEW_WINDOW_MS + 60_000 + GRANT_TTL_SEC * 1000) return null;
  const nonce = typeof g.nonce === "string" && g.nonce.length > 0 && g.nonce.length <= 32 ? g.nonce : undefined;
  return { kind: "raft", visitorId: g.visitorId as string, ch, n, until, exp: g.exp as number, ...(nonce ? { nonce } : {}) };
}

/** 착용 증서의 주간 1위 값: 0(1위 아님), 1위 비트(+ 오라 끔 표시), 또는 오라 끔 표시만(운영자 오라를 끈 운영자) */
function isChampField(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= (CHAMP_ALL | CHAMP_AURA_OFF);
}

/** 아직 카탈로그에 없는 새 폭죽 id 모양 (fw_ + 영소문자·숫자 1~20자) */
function isNewFireworkId(id: unknown): id is string {
  return typeof id === "string" && /^fw_[a-z0-9]{1,20}$/.test(id);
}
