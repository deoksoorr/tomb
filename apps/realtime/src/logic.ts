import {
  MAX_VALID_SPEED,
  MEGAPHONE_TTL_MS,
  MIN_CLIENT_VERSION,
  RATE_LIMIT_KICK_SEC,
  RATE_LIMIT_PER_SEC,
  encodeEvent,
  inMapBounds,
  mapOf,
  parseClientVersion,
  publicMaint,
  verifyMaintRead,
  type InternalHomes,
  type InternalStatue,
  type InternalPin,
  type InternalSay,
  type MaintState,
  type MapId,
} from "@tomb/protocol";

// Workers 런타임 API에 의존하지 않는 작은 순수 로직. vitest로 단위 테스트한다(logic.test.ts).

export type Point = { x: number; y: number };

// ── 레이트리밋 ──
// 연결당 1초 창(window)마다 메시지를 센다. 상한을 넘은 메시지는 그 초가 끝날 때까지 버리고,
// 상한을 넘긴 초가 RATE_LIMIT_KICK_SEC번 연속되면 끊는다(4008).

export type RateVerdict = "ok" | "drop" | "kick";

export class RateLimiter {
  private win = Number.NaN;
  private count = 0;
  private streak = 0;
  private lastOverWin = Number.NaN;

  constructor(
    private readonly limit = RATE_LIMIT_PER_SEC,
    private readonly kickAfter = RATE_LIMIT_KICK_SEC,
  ) {}

  hit(nowMs: number): RateVerdict {
    const w = Math.floor(nowMs / 1000);
    if (w !== this.win) {
      this.win = w;
      this.count = 0;
    }
    this.count++;
    if (this.count <= this.limit) return "ok";
    if (this.count === this.limit + 1) {
      // 이 초가 처음으로 상한을 넘은 순간. 바로 앞 초도 넘었으면 연속 기록을 잇는다.
      this.streak = this.lastOverWin === w - 1 ? this.streak + 1 : 1;
      this.lastOverWin = w;
      if (this.streak >= this.kickAfter) return "kick";
    }
    return "drop";
  }
}

// ── 이동 속도 검증 ──
// "달리기 최대 속도 × 1.5(MAX_VALID_SPEED)를 넘는 이동은 무시한다"를 거리 예산(토큰 버킷)으로 구현한다.
// - 예산은 초당 MAX_VALID_SPEED px씩 차고, 최대 MOVE_BURST_SEC초 분량까지 모인다.
//   네트워크가 잠깐 막혔다가 MOVE 여러 개가 한꺼번에 도착해도(번칭) 정상 플레이어는 거절되지 않는다.
// - 예산을 넘는 거리는 무시한다. 다만 보고된 위치를 버리지 않고 "목표"로 남겨 두고,
//   다음 틱부터 차오르는 예산만큼 목표 쪽으로 전진한다(ChannelCore.chase).
//   예산 충전 속도(151px/s)가 정상 플레이어의 최대 속도(약 101px/s)보다 빠르므로
//   한 번 거절됐다고 서버 위치가 영원히 멈춰 있는 일은 없다.
// - 조작된 클라이언트가 보낸 순간이동은 "최대 속도로의 이동"으로 바뀔 뿐이다.
//   의도된 순간이동은 warp(범위만 검증 + 쿨다운)로 따로 처리한다.

export const MOVE_BURST_SEC = 1;

export class MoveBudget {
  private tokens: number;
  private at: number;

  constructor(
    now: number,
    private readonly rate = MAX_VALID_SPEED,
    private readonly cap = MAX_VALID_SPEED * MOVE_BURST_SEC,
  ) {
    this.tokens = cap;
    this.at = now;
  }

  /** 최대 want px을 꺼내고, 실제로 꺼낸 거리를 돌려준다 */
  take(want: number, now: number): number {
    if (now > this.at) {
      this.tokens = Math.min(this.cap, this.tokens + ((now - this.at) / 1000) * this.rate);
      this.at = now;
    }
    const got = Math.min(want, this.tokens);
    this.tokens -= got;
    return got;
  }
}

/** from에서 to 방향으로 최대 maxDist만큼 전진한 정수 좌표 */
export function stepToward(from: Point, to: Point, maxDist: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d <= maxDist) return { x: to.x, y: to.y };
  const k = maxDist / d;
  return { x: Math.round(from.x + dx * k), y: Math.round(from.y + dy * k) };
}

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 비어 있는 가장 작은 sid (1부터, u16). 0은 "없음"으로 남겨 둔다. */
export function allocSid(used: { has(sid: number): boolean }): number | null {
  for (let sid = 1; sid <= 0xffff; sid++) if (!used.has(sid)) return sid;
  return null;
}

// ── URL 파라미터 ──

/** /ch/:n 의 n. 1..maxChannels 정수가 아니면 null */
export function parseChannel(raw: string, maxChannels: number): number | null {
  if (!/^[1-9]\d{0,2}$/.test(raw)) return null;
  const n = Number(raw);
  return n <= maxChannels ? n : null;
}

/** ?x=&y= 스폰 위치. 둘 다 정수이고 그 맵 범위 안일 때만 쓴다 (방은 크기를 모르므로 u16 범위만) */
export function parseSpawn(xs: string | null, ys: string | null, room = false, map: MapId = "village"): Point | undefined {
  if (xs === null || ys === null || !/^\d{1,5}$/.test(xs) || !/^\d{1,5}$/.test(ys)) return undefined;
  const x = Number(xs);
  const y = Number(ys);
  return (room ? x <= 0xffff && y <= 0xffff : inMapBounds(map, x, y)) ? { x, y } : undefined;
}

/** ?m= 맵 (11/15). "camp"는 캠핑장, 11/16 "sea"는 바닷가, 나머지는 마을 */
export function parseMap(raw: string | null): MapId {
  return mapOf(raw);
}

/**
 * 접속 URL의 v(클라이언트 버전)가 이 서버가 받는 최소 버전보다 낮은지. 낮으면 Worker가 CLOSE.OUTDATED(4010)로 거절한다.
 * v가 없는 옛 클라이언트는 LEGACY_CLIENT_VERSION(1)으로 본다 → CLIENT_VERSION을 2로 올리기 전까지는 그대로 받는다.
 */
export function isOutdatedClient(rawVersion: string | null, min: number = MIN_CLIENT_VERSION): boolean {
  return parseClientVersion(rawVersion) < min;
}

// ── 11/15 마을 공지 (/internal/say) ──

/**
 * 마을 공지 한 줄을 채널에 보낼 확성기 방송으로. nonce는 사람 확성기(증서 nonce)와 겹치지 않게 "s:" 앞붙임, until = 중복 막기 기억 시간.
 * staff는 옛 클라이언트가 금색·신고 버튼 없이 그리게, system·replaces는 새 클라이언트가 공지 줄로 그리고 앞 공지를 바꿔 끼우게
 */
export function sayRelay(r: Pick<InternalSay, "id" | "name" | "text" | "at" | "replaces">): { nonce: string; until: number; data: string } {
  const data = encodeEvent({ t: "megaphone", id: r.id, name: r.name, text: r.text, scope: "all", ch: 0, at: r.at, staff: true, system: true, ...(r.replaces ? { replaces: r.replaces } : {}) });
  return { nonce: `s:${r.id}`, until: r.at + MEGAPHONE_TTL_MS, data };
}

// ── 11/17 확성기 창 고정 공지 (/internal/pin) ──

/** 웹이 알린 고정 공지 바뀜을 채널에 보낼 megaPin 이벤트로 (모든 채널 공지는 ch 0) */
export function pinEvent(r: Pick<InternalPin, "scope" | "ch" | "pin">): string {
  const ch = r.scope === "all" ? 0 : r.ch;
  return encodeEvent({ t: "megaPin", scope: r.scope, ch, pin: r.pin ? { scope: r.scope, ch, text: r.pin.text, name: r.pin.name, at: r.pin.at } : null });
}

// ── 12/7 기부 동상 바뀜 (/internal/statue) ──

/** 웹이 알린 동상 순위·축복 바뀜을 채널에 보낼 statue 이벤트로 (화면이 같은 v로 /api/statue를 다시 받는다) */
export function statueEvent(r: Pick<InternalStatue, "v" | "bless">): string {
  return encodeEvent({ t: "statue", v: r.v, ...(r.bless ? { bless: true } : {}) });
}

// ── 11/26 집 목록 바뀜 (/internal/homes) ──

/** 웹이 알린 집 바뀜을 그 채널에 보낼 homes 이벤트로 (분양·외관·디자인·앞마당·넓히기 — 화면이 같은 v로 다시 받는다) */
export function homesEvent(r: Pick<InternalHomes, "zone" | "v">): string {
  return encodeEvent({ t: "homes", zone: r.zone, v: r.v });
}

// ── 11/26 GET /maintenance 응답 ──

/**
 * 점검 상태 응답 본문: 통과 목록 해시(skip)는 Origin이 없고(서버끼리) 웹이 서명한 머리글(MAINT_READ_HEADER)이 맞을 때만.
 * 그 밖(브라우저·curl·틀린 서명)은 공개 모양
 */
export async function maintBodyFor(state: MaintState, req: { origin: string | null; auth: string | null }, secret: string, nowSec = Math.floor(Date.now() / 1000)): Promise<MaintState> {
  const signed = !req.origin && (await verifyMaintRead(secret, req.auth, nowSec));
  return signed ? state : publicMaint(state);
}

// ── 11/17 아이솔레이트 메모 (GET /lobby·/hunt-rooms) ──
// 값을 ttlMs 동안 다시 쓴다. 실패는 기억하지 않는다(다음 요청이 다시 묻는다).
// 진행 중인 호출(Promise)을 다른 요청과 나눠 기다리지는 않는다 — Workers는 다른 요청 맥락에서 만든 Promise를 기다리면
// 경고를 내고, 처음 요청이 끊기면 함께 실패하거나 멈출 수 있다.

export class IsolateMemo<T> {
  private value: { v: T; at: number } | null = null;

  constructor(private readonly ttlMs: number) {}

  /** ttl 안의 값, 아니면 load()의 결과를 기억해 돌려준다 (at = 그 값을 만든 시각, 기본 now) */
  async get(now: number, load: () => Promise<{ v: T; at?: number }>): Promise<T> {
    if (this.value && now - this.value.at < this.ttlMs) return this.value.v;
    const { v, at } = await load();
    this.value = { v, at: at ?? now };
    return v;
  }
}
