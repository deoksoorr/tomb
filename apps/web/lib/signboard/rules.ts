// 12/17 맵 전광판 규칙 (순수 — 서버·화면·시험이 같이 쓴다). 흐름은 lib/signboard/service, 저장은 lib/signboard/store.
// 운영자 확정 (꾸밈샵전광판_1217 기획서 4장):
//  - 맵마다 하나 (마을·바닷가·캠핑장), 전 채널 공통 — 한 맵 전광판 문구가 모든 채널의 그 맵에 같이 뜬다
//  - 12/18 2시간 칸 (KST 짝수 시 0·2·4…시 시작, 하루 12칸), 지금부터 12칸 안의 빈 칸을 잡는다 · 지금 칸은 30분 넘게 남았을 때만
//  - 값 = 3,000P + 앞에 잡힌 칸 수 × 10% (최대 9,000P — 기본의 3배) · 12/18 1,000P에서 올림
//  - 12/18 한 사람이 같은 맵에서 연속 두 칸은 못 잡는다 (바로 앞·뒤 2시간 칸이 내 예약이면 거절)
//  - 문구 1~30자, 산 사람 이름 늘 표시, 한 사람이 맵마다 동시에 2칸까지
//  - 시작 1시간 전까지 취소하면 낸 값의 90% 돌려줌 · 운영자가 내리면 환불 없음 (관리자 화면 [환불]만)

export const SIGN_MAPS = ["village", "sea", "camp"] as const;
export type SignMap = (typeof SIGN_MAPS)[number];
export const SIGN_MAP_NAME: Readonly<Record<SignMap, string>> = {
  village: "마을",
  sea: "바닷가",
  camp: "캠핑장",
};
export const isSignMap = (v: unknown): v is SignMap => typeof v === "string" && (SIGN_MAPS as readonly string[]).includes(v);

export const SIGN_HOUR_MS = 3_600_000;
/** 12/18 한 칸 길이 (2시간) */
export const SIGN_SLOT_MS = 2 * SIGN_HOUR_MS;
const KST_MS = 9 * SIGN_HOUR_MS;
/** 잡을 수 있는 칸 수 (지금 칸부터) */
export const SIGN_SLOTS = 12;
/** 지금 칸은 이만큼 넘게 남아야 산다 (몇 분만 뜨는 칸을 같은 값에 팔지 않게) */
export const SIGN_LATE_MS = 30 * 60_000;
export const SIGN_TEXT_MAX = 30;
export const SIGN_BASE_PRICE = 3_000;
/** 앞에 잡힌 칸 하나마다 더하는 값 (기본값의 10%) */
export const SIGN_STEP_PRICE = 300;
export const SIGN_MAX_PRICE = 9_000;
/** 한 사람이 맵마다 동시에 잡아 둘 수 있는 칸 (지금 뜨는 칸 포함) */
export const SIGN_PER_USER = 2;
/** 취소는 시작 이만큼 전까지 */
export const SIGN_CANCEL_BEFORE_MS = SIGN_HOUR_MS;
export const SIGN_CANCEL_RATE = 0.9;
/** 빈 시간에 뜨는 기본 문구 · 아래 띠 */
export const SIGN_IDLE_TEXT = "전광판 광고 받아요 · 2시간 3,000P";
export const SIGN_IDLE_BY = "누구나 걸 수 있어요";

/** 공개 칸 (누구에게나 같은 것 — 계정 id는 싣지 않는다) */
export type SignSlot = { start: number; text: string; name: string };
/** 한 맵 전광판 판: 지금 칸부터 24칸 안의 잡힌 칸 (시작 순) */
export type SignBoard = { map: SignMap; now: number; slots: SignSlot[] };
/** 창에서 보는 판 (내 칸 표시 · 취소 가능 여부) */
export type SignMineSlot = SignSlot & {
  mine?: true;
  paid?: number;
  cancelable?: boolean;
};
export type SignBoardMe = {
  map: SignMap;
  now: number;
  slots: SignMineSlot[];
  points: number;
};

/** t가 든 칸의 시작 (KST 짝수 시) — 이름은 예전 1시간 칸 때 그대로 */
export const hourStart = (t: number): number => Math.floor((t + KST_MS) / SIGN_SLOT_MS) * SIGN_SLOT_MS - KST_MS;

/** 지금 잡을 수 있는 칸의 시작 시각들 (지금 칸이 15분 넘게 남았으면 지금 칸부터, 아니면 다음 칸부터 24칸) */
export function slotStarts(now: number): number[] {
  const h = hourStart(now);
  const first = h + SIGN_SLOT_MS - now > SIGN_LATE_MS ? h : h + SIGN_SLOT_MS;
  return Array.from({ length: SIGN_SLOTS }, (_, i) => first + i * SIGN_SLOT_MS);
}

/** 그 시작 시각이 지금 잡을 수 있는 칸인지 */
export const isBookable = (start: number, now: number): boolean => slotStarts(now).includes(start);

/** 값: 3,000P + (그 칸 앞, 지금 칸부터 잡힌 칸 수) × 300P, 최대 9,000P */
export function signPrice(start: number, booked: readonly number[], now: number): number {
  const h = hourStart(now);
  const ahead = booked.filter((s) => s >= h && s < start).length;
  return Math.min(SIGN_MAX_PRICE, SIGN_BASE_PRICE + SIGN_STEP_PRICE * ahead);
}

export const SIGN_ADJACENT_REASON = "같은 사람이 연속으로는 걸 수 없어요.";
/** 12/18 그 칸 바로 앞·뒤 칸이 내 예약인가 (mine = 내 칸 시작 시각들) */
export const adjacentMine = (start: number, mine: readonly number[]): boolean => mine.some((m) => Math.abs(m - start) === SIGN_SLOT_MS);

/** 아직 끝나지 않은 칸 (지금 뜨는 칸 포함) */
export const slotLive = (start: number, now: number): boolean => start + SIGN_SLOT_MS > now;

/** 시작 1시간 전까지만 취소 */
export const canCancel = (start: number, now: number): boolean => now <= start - SIGN_CANCEL_BEFORE_MS;
/** 취소 때 돌려주는 값 (낸 값의 90%, 내림) */
export const cancelRefund = (paid: number): number => Math.floor(paid * SIGN_CANCEL_RATE);

/** 문구 한 줄로 (보이지 않는 글자·줄바꿈은 빈칸) — 글자 수 세기용 (검사는 서버 lib/megaphone checkMegaphoneText) */
const INVISIBLE_RE = new RegExp("[\\u0000-\\u001f\\u007f\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u206f\\ufeff]", "g");
export function signOneLine(raw: unknown): string {
  return typeof raw === "string" ? raw.normalize("NFC").replace(INVISIBLE_RE, " ").replace(/\s+/g, " ").trim() : "";
}
export const signLen = (raw: unknown): number => [...signOneLine(raw)].length;

/** 지금 뜨는 문구 (빈 시간이면 기본 문구) */
export function nowShowing(board: Pick<SignBoard, "slots"> | null, now: number): { text: string; name: string; idle: boolean; until: number } {
  const h = hourStart(now);
  const s = board?.slots.find((x) => x.start === h);
  if (s) return { text: s.text, name: s.name, idle: false, until: h + SIGN_SLOT_MS };
  // 빈 칸이면 다음 잡힌 칸 시작(없으면 다음 정시)까지 기본 문구
  const next = board?.slots.filter((x) => x.start > h).sort((a, b) => a.start - b.start)[0];
  return {
    text: SIGN_IDLE_TEXT,
    name: SIGN_IDLE_BY,
    idle: true,
    until: next ? next.start : h + SIGN_SLOT_MS,
  };
}

/** KST 「오후 3시」 */
export function hourLabel(start: number): string {
  const one = (t: number) => {
    const h = new Date(t + KST_MS).getUTCHours();
    return { ap: h < 12 ? "오전" : "오후", n: h % 12 === 0 ? 12 : h % 12 };
  };
  const a = one(start);
  const b = one(start + SIGN_SLOT_MS);
  // 「오후 2~4시」 · 끝이 12시면 시작 쪽 오전·오후만 (「오후 10~12시」 — 폰 시간표 칸에서 두 줄로 넘치지 않게)
  return `${a.ap} ${a.n}~${b.n}시`;
}
/** KST 날짜가 오늘과 다르면 「내일」 */
export function dayLabel(start: number, now: number): string {
  const d = (t: number) => Math.floor((t + KST_MS) / 86_400_000);
  const k = d(start) - d(now);
  return k === 0 ? "오늘" : k === 1 ? "내일" : "모레";
}
