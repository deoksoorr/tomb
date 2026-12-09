import type { AvatarDye } from "@tomb/protocol";
import { daysBetween, gameDay } from "../gameDay";

// 12/7 마을 「포인트 소각 레이스」 동상 규칙 (화면·서버 공용 순수 모듈 — 가져오는 것은 gameDay뿐).
//  - 기부: 동상 관리인 광택씨 → 「포인트 소각 레이스」 창. 1P부터 아무 금액이나 (12/7 — 처음 100P 단위), 돌려받을 수 없다 (포인트 소각처)
//  - 점수 = 기부 합계, 매일 새벽 5시(게임 날짜가 바뀔 때) STATUE_DECAY(10%)씩 줄어든다. 모두 같은 비율이라 순위는 기부로만 바뀐다
//    저장은 「기준일(STATUE_EPOCH_DAY) 값」(norm = 기부 × (1/0.9)^지난 날 수)으로 한다 → 매일 모든 점수를 고쳐 쓰지 않아도 되고,
//    지금 점수 = norm × 0.9^지난 날 수. 순서는 norm 순서와 같다
//  - 동점은 먼저 그 점수에 도달한 사람(마지막 기부 시각이 이른 사람)이 위
//  - 1·2·3위 = 광장 동상 (모든 채널 하나). 운영자 계정은 기부할 수 없고 순위에서도 빠진다, 정지 계정은 읽을 때 뺀다
//  - 1위 특권 [축복 내리기]: 5종 중 하나, 지금 접속한 모두에게 BLESS_MS(2시간 — 12/9). 쿨타임은 서버 전체 하나 BLESS_COOL_MS(4시간 — 1위가 바뀌어도 이어진다)

/** 기부 단위 (P) */
export const STATUE_UNIT = 1; // 12/7 운영자 「최소 1P부터」 (처음 100P 단위)
/** 한 번에 기부할 수 있는 가장 큰 값 (P) */
export const STATUE_DONATE_MAX = 10_000_000;
/** 하루마다 남는 비율 (10% 감소) */
export const STATUE_DECAY = 0.9;
/** 점수 기준일 (게임 날짜 YYYYMMDD) — 저장 값은 이 날 기준으로 늘려 둔 값 */
export const STATUE_EPOCH_DAY = "20261207";
/** 동상 수 */
export const STATUE_TOP = 3;

export const BLESS_MS = 2 * 60 * 60_000; // 12/9 운영자 「30분은 거지」 → 2시간 (쿨타임 4시간 그대로 — 하루의 절반)
export const BLESS_COOL_MS = 4 * 3600_000;

/** 축복 효과 종류 (서버가 적용하는 자리) */
export type BlessFx = "move" | "biteWait" | "gatherExtra" | "tExp" | "presence";
export type BlessId = "walk" | "bite" | "harvest" | "star" | "feast";
export type BlessBuff = { id: BlessId; name: string; /** 창 설명 */ fx: string; /** 냄비 칸·확성기용 짧은 효과 */ short: string; kind: BlessFx; value: number };

/** 1위가 고르는 축복 5종 */
export const BLESS_BUFFS: readonly BlessBuff[] = [
  { id: "walk", name: "걸음 축복", fx: "이동 속도 +10%", short: "이동 속도 +10%", kind: "move", value: 0.1 },
  { id: "bite", name: "손맛 축복", fx: "입질 대기 시간 −15% (자동 낚시도)", short: "입질 대기 −15%", kind: "biteWait", value: 0.15 },
  { id: "harvest", name: "풍년 축복", fx: "채집 1개 더 획득 확률 +10%p (자동 채집도)", short: "채집 1개 더 +10%p", kind: "gatherExtra", value: 0.1 },
  { id: "star", name: "별빛 축복", fx: "초월 경험치 +10% (사냥·야근 빌딩·심해)", short: "초월 경험치 +10%", kind: "tExp", value: 0.1 },
  { id: "feast", name: "잔치 축복", fx: "머무르기 포인트 +20%", short: "머무르기 포인트 +20%", kind: "presence", value: 0.2 },
];
export const isBlessId = (v: unknown): v is BlessId => typeof v === "string" && BLESS_BUFFS.some((b) => b.id === v);
export const blessById = (id: string): BlessBuff | undefined => BLESS_BUFFS.find((b) => b.id === id);

/** 1위가 내린 축복 (서버 전체 하나). until = 효과가 끝나는 때, coolUntil = 다음 축복을 내릴 수 있는 때 */
export type BlessRecord = { id: string; buff: BlessId; by: string; byId: string; at: number; until: number; coolUntil: number; /** 접속 명단을 못 받아 그 시간 동안 모두에게 */ all?: true };

/** 기준일부터 지난 날 수 (기준일 전이면 음수 — 개발 시계) */
export const decayDays = (now: number): number => daysBetween(STATUE_EPOCH_DAY, gameDay(now));

/** 지금 기부한 amount를 저장 값(기준일 값)으로 */
export const normOf = (amount: number, now: number): number => amount * Math.pow(1 / STATUE_DECAY, decayDays(now));

/** 저장 값 → 지금 점수 (P, 정수 — 소수 오차는 반올림해 버린다) */
export function scoreOf(norm: number, now: number): number {
  const x = norm * Math.pow(STATUE_DECAY, decayDays(now));
  if (!(x > 0)) return 0;
  const r = Math.round(x);
  return Math.abs(x - r) < 1e-6 * Math.max(1, x) ? r : Math.floor(x);
}

/** 같은 점수로 볼지 (기준일 값의 소수 오차) */
export const sameNorm = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1);

export type StatueRankEntry = { accountId: string; norm: number; /** 그 점수에 도달한 시각 (마지막 기부) */ at: number };

/** 순위 순서: 점수 높은 순, 같으면 먼저 도달한 순, 그래도 같으면 계정 id */
export function compareStatue(a: StatueRankEntry, b: StatueRankEntry): number {
  if (!sameNorm(a.norm, b.norm)) return b.norm - a.norm;
  if (a.at !== b.at) return a.at - b.at;
  return a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0;
}

/** 기부 값 검사: 100P 단위·1회 상한. 틀리면 이유 */
export function donateError(amount: number): string | null {
  if (!Number.isInteger(amount) || amount < STATUE_UNIT) return `${STATUE_UNIT}P부터 태울 수 있어요.`;
  if (amount % STATUE_UNIT) return `${STATUE_UNIT}P 단위로 태울 수 있어요.`;
  if (amount > STATUE_DONATE_MAX) return `한 번에 ${STATUE_DONATE_MAX.toLocaleString("ko-KR")}P까지 태울 수 있어요.`;
  return null;
}

/** 확성기: 1위가 바뀌었다 */
// 12/7 운영자 「수령동지」 → 회사 말투 「명예회장」
export const crownLine = (name: string): string => `${name} 님, 명예회장 취임!`;
/** 확성기: 1위가 축복을 내렸다 */
export function blessLine(name: string, id: BlessId): string {
  const b = blessById(id)!;
  return `${name} 명예회장님 특별 지시: 모두에게 축복! · ${b.name}(${b.short}) 2시간`;
}

/** 그 축복 기록이 지금(또는 [since, now] 사이에) 걸려 있는지 */
export const blessLive = (b: Pick<BlessRecord, "at" | "until"> | null | undefined, now: number, since = now): b is BlessRecord => !!b && b.at <= now && b.until > since;

/** 쿨타임 글자: 「1시간 12분」 / 「12분」 */
export function coolText(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(m / 60);
  return h ? `${h}시간 ${m % 60}분` : `${m}분`;
}

// ── 응답 모양 (화면·서버 공용) ──

/** 동상 한 칸 (화면이 동상으로 굽는다 — 옷·손에 든 것만 싣는다) */
export type StatueLook = { color: string; body: string; look: string[]; dye?: AvatarDye };
export type StatueSlot = { rank: 1 | 2 | 3; name: string; score: number; look: StatueLook };
/** 모두에게 같은 것 (CDN 캐시) */
export type StatueBoard = {
  v: number;
  top: StatueSlot[];
  /** 마지막 축복 (쿨타임이 지나면 null). coolUntil 전까지는 다음 축복을 못 내린다 */
  bless: { buff: BlessId; by: string; at: number; until: number; coolUntil: number } | null;
  now: number;
};
/** 내 것 (캐시 안 함) */
export type StatueMe = {
  /** 내 순위 (기부 기록이 없거나 운영자면 null) */
  rank: number | null;
  score: number;
  /** 지금 1위 (축복 내리기 버튼) */
  king: boolean;
  /** 운영자 계정 (기부·순위 제외) */
  staff?: true;
  /** 내게 걸린 축복 */
  bless: { buff: BlessId; by: string; at: number; until: number } | null;
  /** 다음 축복을 내릴 수 있는 때 (0 = 지금) */
  coolUntil: number;
  /** 12/7 평생 누적 소각량 (P — 줄지 않는다, 평생 소각 칭호 기준. 운영자는 0) */
  burn?: number;
};

