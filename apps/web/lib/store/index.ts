import { styleItemId } from "@tomb/protocol";
import { nanoid } from "nanoid";
import { deleteImage } from "../blob";
import { earnRule, type EarnSource } from "../economy";
import { env } from "../env";
import { HttpError, notFound } from "../http";
import { PASSED_RECENT_MS, type ActivityItem, type Grave, type GraveListResponse, type Me, type PublicGrave } from "../types";
import { kstDay, loadMe } from "./accounts";
import { isGraveId } from "../validate";
import { paidOf, pointsMult, type EarnBoost } from "../pointEvent";
import { MemoryAccounts } from "./accounts-memory";
import { RedisAccounts } from "./accounts-redis";
import { MemoryStore } from "./memory";
import { mockGraves } from "./mock";
import { MemoryErrors, RedisErrors, type ErrorStore } from "./errors";
import { MemoryGifts, RedisGifts, type GiftBagDeps, type GiftStore } from "./gifts";
import { cookStore, type MemoryCookStore } from "../cooking/store";
import { getForageStore, type MemoryForageStore } from "../forage/store";
import { getRpgStore, type MemoryRpgStore } from "../rpg/store";
import { getRaftStore, type MemoryRaft } from "../raft/store";
import { getGullStore, type MemoryGullStore } from "../sea/gullStore";
import { getYachtBagStore, type MemoryYachtBagStore } from "../yacht/bag";
import { yachtOwnerKey } from "../yacht/ownerKey";
import { MemoryQuestStore } from "../forage/quests/store";
import type { SnackKind } from "../sea/gull";
import { getStyleStore, type MemoryStyle } from "./style";
import { getTitleMarks } from "./titleMarks";
import { MemoryFriends, RedisFriends, type FriendStore } from "./friends";
import { MemoryMegaphone, RedisMegaphone, type MegaphoneStore } from "./megaphone";
import { MemoryNotices, RedisNotices, type NoticeStore } from "./notices";
import { earnBoost } from "./pointEvent";
import { MemoryWishDay, RedisWishDay, type WishDayStore } from "./wishDay";
import { MemoryBbqDay, RedisBbqDay, type BbqDayStore } from "./bbqDay";
import { MemoryLottery, RedisLottery, type LotteryStore } from "./lottery";
import { RedisStore } from "./redis";
import { passAtOf } from "./passing";
import type { AccountStore, GraveRecord, GraveSettings, GraveStore, QuestHook } from "./types";

export type { AccountStore, GraveRecord, GraveStore } from "./types";

// HMR로 모듈이 다시 로드돼도 로컬 데이터가 날아가지 않게 globalThis에 둔다
const g = globalThis as typeof globalThis & {
  __tombStore?: GraveStore;
  __tombAccounts?: AccountStore;
  __tombNotices?: NoticeStore;
  __tombErrors?: ErrorStore;
  __tombGifts?: GiftStore;
  __tombMegaphone?: MegaphoneStore;
  __tombWishDay?: WishDayStore;
  __tombBbqDay?: BbqDayStore;
  __tombLottery?: LotteryStore;
  __tombFriends?: FriendStore;
};

/** Redis 환경변수가 있으면 RedisStore, 없으면 (로컬 한정) 목업을 심은 MemoryStore */
export function getStore(): GraveStore {
  const cur = g.__tombStore;
  const conn = env.redis();
  if (conn) return cur instanceof RedisStore ? cur : (g.__tombStore = new RedisStore(conn));
  if (env.isProd())
    throw new Error(
      "[store] Redis 환경변수가 없습니다. KV_REST_API_URL/KV_REST_API_TOKEN 또는 UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN을 설정하세요.",
    );
  if (cur instanceof MemoryStore) return cur;
  // 처음이면 목업을 심는다. HMR로 MemoryStore 코드가 바뀌면 옛 인스턴스에는 새 메서드가 없으므로
  // 데이터(필드)만 새 클래스 인스턴스로 옮긴다 → 로컬에서 세운 묘비를 잃지 않는다
  g.__tombStore = cur ? Object.assign(new MemoryStore(), cur) : new MemoryStore(mockGraves(env.mockGraves()));
  return g.__tombStore;
}

/** 11/19 로컬 개발: .env.local DEV_STAFF_CODE면 같은 코드·같은 id의 운영자 계정을 늘 맞춘다 (lib/devStaffSeed — 저장소마다 한 번, 운영·테스트에서는 아무것도 안 한다) */
function seedDevStaff(accounts: AccountStore): void {
  if (process.env.DEV_STAFF_CODE && !process.env.VITEST) void import("../devStaffSeed").then((m) => m.ensureDevStaff(accounts)).catch(() => undefined);
}

/** 계정 저장소 (묘비 저장소와 같은 백엔드). 로컬 계정은 꾸미기를 놓을 때 MemoryStore를 같이 바꾼다 */
export function getAccounts(): AccountStore {
  const cur = g.__tombAccounts;
  const conn = env.redis();
  if (conn) {
    const a = cur instanceof RedisAccounts ? cur : (g.__tombAccounts = new RedisAccounts(conn));
    if (env.localRedis()) seedDevStaff(a); // 12/11 로컬 도커 Redis에서도 로컬 운영자를 맞춘다 (저장소마다 한 번)
    return a;
  }
  getStore(); // 운영에서 Redis가 없으면 여기서 실패한다
  if (cur instanceof MemoryAccounts) {
    seedDevStaff(cur);
    return cur;
  }
  const fresh = new MemoryAccounts(() => getStore() as MemoryStore);
  g.__tombAccounts = cur ? Object.assign(fresh, cur, { graves: () => getStore() as MemoryStore }) : fresh;
  seedDevStaff(g.__tombAccounts);
  return g.__tombAccounts;
}

// ── 계정 포인트 공용 함수 (사냥터·하우징 등 다른 기능이 쓴다) ──

/**
 * 포인트 적립. 한 번에 원자적으로 반영된다. 11/19부터 놀아서 버는 항목은 하루 한도가 없고, 횟수 규칙이 남은 항목(헌화 등 — EARN_RULES)과
 * 지갑 상한(WALLET_MAX, 사실상 없음)만 본다. amount를 주지 않으면 항목 기본 점수. 11/18 같은 IP 합계 한도는 없앴다.
 * 모은 포인트(lifetimePoints)·포인트 랭킹도 같이 오른다. earned = 실제로 쌓인 점수 (횟수 규칙에 막히면 0).
 * 포인트 배수 이벤트 중(그 항목을 골랐을 때)이면 earned는 늘어난 점수다. paid = 그게 amount로 얼마어치인지 (이벤트가 아니면 earned와 같다) —
 * 값 단위로 못 받은 만큼을 되돌리는 쪽(낚시·채집 팔기 등)은 paid를 쓴다. 그런 쪽은 미리 읽은 boost를 넘겨 같은 배수로 맞춘다.
 * 11/19 1위 혜택의 포인트 몫(낚시왕 판매 +20% 등)은 없앴다 — 적립마다 1위 기록을 읽지 않는다
 */
export async function earnPoints(
  accountId: string,
  source: EarnSource,
  amount?: number,
  ip?: string,
  boost?: EarnBoost,
  quest?: QuestHook | null,
): Promise<{ earned: number; paid: number; me: Me }> {
  const r = await earnPointsOnly(accountId, source, amount, ip, boost, quest);
  return { ...r, me: await loadMe(getAccounts(), accountId) };
}

/**
 * earnPoints와 같은 적립인데 내 정보(me)를 다시 읽지 않는다 (loadMe = Redis 명령 8개 남짓).
 * 응답에 me를 싣지 않는 쪽(사냥 판 끝·곤충 채집·집 좋아요 보상 등)은 이걸 쓴다
 */
export async function earnPointsOnly(
  accountId: string,
  source: EarnSource,
  amount?: number,
  ip?: string,
  boost?: EarnBoost,
  /** 11/18 오늘의 할 일 진행 (lib/retainQuest — 같은 적립 스크립트에서 +1) */
  quest?: QuestHook | null,
): Promise<{ earned: number; paid: number }> {
  const now = Date.now();
  const b = boost ?? (await earnBoost(now));
  const earned = await getAccounts().earn(accountId, source, kstDay(now), { amount, ipHash: ip, boost: b, quest });
  return { earned, paid: paidOf(earned, amount ?? earnRule(source).points, pointsMult(b, source)) };
}

/**
 * 포인트 쓰기 (원자적: 잔액 확인과 차감이 한 번에, 동시에 불러도 음수가 되지 않는다).
 * 모자라면 409 NOT_ENOUGH_POINTS를 던진다 (라우트 handler가 그대로 응답한다). reason은 계정의 최근 사용 기록에 남는다.
 */
export async function spendPoints(accountId: string, amount: number, reason: string): Promise<Me> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`[points] 잘못된 사용량 ${amount}`);
  const accounts = getAccounts();
  const now = Date.now();
  if ((await accounts.spend(accountId, amount, reason, now)) === null)
    throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
  return loadMe(accounts, accountId, now);
}

/**
 * 포인트 돌려주기 (되팔기·결제 뒤 실패 보상). 적립이 아니라서 횟수 규칙·모은 포인트·랭킹과 무관하고,
 * 지갑 상한(WALLET_MAX)에서 잘린다. reason은 계정의 최근 사용 기록에 남는다.
 */
export async function refundPoints(accountId: string, amount: number, reason: string): Promise<Me> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`[points] 잘못된 환불량 ${amount}`);
  const accounts = getAccounts();
  const now = Date.now();
  await accounts.refund(accountId, amount, reason, now);
  return loadMe(accounts, accountId, now);
}

/** 계정 닉네임 (없으면 "이름 없는 유령") — 소식·랭킹 표시용 */
export const NO_NAME = "이름 없는 유령";
export async function displayName(accountId: string, now = Date.now()): Promise<string> {
  return (await getAccounts().get(accountId, kstDay(now), now)).name ?? NO_NAME;
}

/**
 * 내 소식 남기기 (다른 사람이 내 묘비·집에 한 일). 하우징 등 다른 기능도 쓴다.
 * who는 actorId의 계정 닉네임으로 채운다. 자기 것에 자기가 한 일은 남기지 않는다
 */
export async function pushActivity(
  accountId: string,
  item: { kind: ActivityItem["kind"]; actorId: string; targetId: string; targetName: string },
  now = Date.now(),
): Promise<void> {
  if (item.actorId === accountId) return;
  await getAccounts().pushActivity(accountId, {
    id: nanoid(10),
    kind: item.kind,
    at: now,
    who: await displayName(item.actorId, now),
    targetId: item.targetId,
    targetName: item.targetName,
  });
}

/** 오류 모음 저장소. Redis가 없으면(운영 포함) 메모리에 둔다 — 오류 기록이 다른 오류를 낳지 않게 */
export function getErrors(): ErrorStore {
  const cur = g.__tombErrors;
  const conn = env.redis();
  if (conn) return cur instanceof RedisErrors ? cur : (g.__tombErrors = new RedisErrors(conn));
  if (cur instanceof MemoryErrors) return cur;
  return (g.__tombErrors = cur ? Object.assign(new MemoryErrors(), cur) : new MemoryErrors());
}

/** 12/2 로컬 선물함이 재료·요리를 넣는 곳: 채집·요리 메모리 저장소 (lib/giftKinds) */
function memGiftBags(): GiftBagDeps {
  const forage = getForageStore() as MemoryForageStore;
  const cook = cookStore() as MemoryCookStore;
  return {
    bag: { have: (a, id) => forage.bagNow(a, id), total: (a) => forage.bagTotalNow(a), give: (a, id, n) => forage.giveNow(a, id, n), max: (a) => forage.bagMaxNow(a) },
    food: { have: (a, id) => cook.foodNow(a, id), total: (a) => cook.foodTotalNow(a), give: (a, id, n) => cook.giveFoodNow(a, id, n) },
    pearl: (a, n) => (getRpgStore() as MemoryRpgStore).pendGiftPearlsNow(a, n),
    // 12/12 「모든 아이템」 선물 (Redis는 GIFT_CLAIM_LUA가 같은 키에)
    extra: {
      body: (a, b) => (getStyleStore(getAccounts()) as MemoryStyle).giveBody(a, b),
      title: (a, id) => void getTitleMarks().add(a, "announced", [id]),
      yacht: {
        have: (a, id) => (getYachtBagStore() as MemoryYachtBagStore).haveNow(yachtOwnerKey(a), id),
        give: (a, id, n) => (getYachtBagStore() as MemoryYachtBagStore).giveNow(yachtOwnerKey(a), id, n),
      },
      stamp: (a, n, cap) => {
        // 의뢰 저장소는 의뢰 모듈이 처음 열 때 만든다 (아직 없으면 그 모듈을 불러 만든 뒤 더한다 — 로컬 전용)
        const q = (globalThis as { __tombQuests?: unknown }).__tombQuests;
        if (q instanceof MemoryQuestStore) q.addStampsNow(a, n, cap);
        else void import("../forage/quests/service").then((m) => (m.questStore() as MemoryQuestStore).addStampsNow(a, n, cap));
      },
      bagLv: { get: (a) => forage.bagLvNow(a), give: (a, n) => forage.giveBagLvNow(a, n) },
      snack: {
        have: (a, k) => (getGullStore() as MemoryGullStore).haveNow(a, k as SnackKind),
        give: (a, k, n) => (getGullStore() as MemoryGullStore).giveNow(a, k as SnackKind, n),
      },
      ticket: {
        have: (a, k) => (getRaftStore(k) as MemoryRaft).freeNow(a),
        give: (a, k, n) => (getRaftStore(k) as MemoryRaft).giveFreeNow(a, n),
      },
    },
  };
}

/** 11번 선물함 (계정 저장소와 같은 백엔드). 로컬은 받을 때 MemoryAccounts에 포인트·아이템을 넣는다 */
export function getGifts(): GiftStore {
  const cur = g.__tombGifts;
  const conn = env.redis();
  if (conn) return cur instanceof RedisGifts ? cur : (g.__tombGifts = new RedisGifts(conn));
  getStore(); // 운영에서 Redis가 없으면 여기서 실패한다
  if (cur instanceof MemoryGifts) return cur;
  const fresh = new MemoryGifts(() => getAccounts() as MemoryAccounts, memGiftBags);
  g.__tombGifts = cur ? Object.assign(fresh, cur, { accounts: () => getAccounts() as MemoryAccounts, bags: memGiftBags }) : fresh;
  return g.__tombGifts;
}

/** 친구 (계정 저장소와 같은 백엔드). 로컬은 닉네임을 MemoryAccounts에서 읽는다 */
export function getFriends(): FriendStore {
  const cur = g.__tombFriends;
  const conn = env.redis();
  if (conn) return cur instanceof RedisFriends ? cur : (g.__tombFriends = new RedisFriends(conn));
  getStore(); // 운영에서 Redis가 없으면 여기서 실패한다
  if (cur instanceof MemoryFriends) return cur;
  const fresh = new MemoryFriends(() => getAccounts() as MemoryAccounts);
  g.__tombFriends = cur ? Object.assign(fresh, cur, { accounts: () => getAccounts() as MemoryAccounts }) : fresh;
  return g.__tombFriends;
}

/** 23번 확성기 기록 (계정 저장소와 같은 백엔드) */
export function getMegaphone(): MegaphoneStore {
  const cur = g.__tombMegaphone;
  const conn = env.redis();
  if (conn) return cur instanceof RedisMegaphone ? cur : (g.__tombMegaphone = new RedisMegaphone(conn));
  getStore();
  if (cur instanceof MemoryMegaphone) return cur;
  return (g.__tombMegaphone = cur ? Object.assign(new MemoryMegaphone(), cur) : new MemoryMegaphone());
}

/** 50번 소원 분수 하루 한 번 표 (묘비 저장소와 같은 백엔드) */
export function getWishDay(): WishDayStore {
  const cur = g.__tombWishDay;
  const conn = env.redis();
  if (conn) return cur instanceof RedisWishDay ? cur : (g.__tombWishDay = new RedisWishDay(conn));
  getStore();
  if (cur instanceof MemoryWishDay) return cur;
  return (g.__tombWishDay = cur ? Object.assign(new MemoryWishDay(), cur) : new MemoryWishDay());
}

/** 11/15 캠핑장 바베큐 하루 횟수 표 (묘비 저장소와 같은 백엔드) */
export function getBbqDay(): BbqDayStore {
  const cur = g.__tombBbqDay;
  const conn = env.redis();
  if (conn) return cur instanceof RedisBbqDay ? cur : (g.__tombBbqDay = new RedisBbqDay(conn));
  getStore();
  if (cur instanceof MemoryBbqDay) return cur;
  return (g.__tombBbqDay = cur ? Object.assign(new MemoryBbqDay(), cur) : new MemoryBbqDay());
}

/** 주간 행운권 추첨 (묘비 저장소와 같은 백엔드) */
export function getLottery(): LotteryStore {
  const cur = g.__tombLottery;
  const conn = env.redis();
  if (conn) return cur instanceof RedisLottery ? cur : (g.__tombLottery = new RedisLottery(conn));
  getStore();
  if (cur instanceof MemoryLottery) return cur;
  return (g.__tombLottery = cur ? Object.assign(new MemoryLottery(), cur) : new MemoryLottery());
}

/** 공지사항 저장소 (묘비 저장소와 같은 백엔드) */
export function getNotices(): NoticeStore {
  const cur = g.__tombNotices;
  const conn = env.redis();
  if (conn) return cur instanceof RedisNotices ? cur : (g.__tombNotices = new RedisNotices(conn));
  getStore(); // 운영에서 Redis가 없으면 여기서 실패한다
  if (cur instanceof MemoryNotices) return cur;
  g.__tombNotices = cur ? Object.assign(new MemoryNotices(), cur) : new MemoryNotices();
  return g.__tombNotices;
}

/**
 * 클라이언트로 내보낼 형태. ownerTokenHash·hidden·ownerAccountId는 절대 내보내지 않는다.
 * 채널은 항상 넣고(예전 묘비는 1), 꾸미기는 만료되지 않은 것만 (없으면 필드를 뺀다).
 * 살려주세요 수는 보관만 하고 내보내지 않는다(항상 0). settings를 주면 성불 시각(passAt)을 넣는다
 */
export function toPublicGrave(
  r: Grave & { flowers: number; revives: number },
  now = Date.now(),
  settings?: GraveSettings,
): PublicGrave {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ownerTokenHash, hidden, ownerAccountId, decor, channel, revives, ...rest } = r;
  const pub: PublicGrave = { ...rest, revives: 0, channel: channel ?? 1 };
  if (settings && !r.permanent) pub.passAt = passAtOf(r, settings);
  const live = decor?.filter((d) => d.until > now);
  return live?.length ? { ...pub, decor: live } : pub;
}

/** 등록 순(오래된 것 먼저) = 격자 배치 순서 */
export const byCreated = (a: GraveRecord, b: GraveRecord) => a.createdAt - b.createdAt || a.id.localeCompare(b.id);

/**
 * 한 채널의 묘지: 그 채널 묘비만 (성불 시각 포함). passed = 이 채널에서 최근 성불한 묘비 (클라이언트 빛 연출).
 * reviveTop(다시 피어날 자리)은 49번에서 없어져 항상 비어 있다
 */
export async function listPublic(store: GraveStore, channel: number, now = Date.now()): Promise<GraveListResponse> {
  const [records, settings, recent] = await Promise.all([
    store.list(channel),
    store.settings(now),
    store.passedSince(now - PASSED_RECENT_MS, 50),
  ]);
  const visible = records.filter((r) => !r.hidden).sort(byCreated);
  const passed = recent.filter((p) => p.record.channel === channel && !p.record.hidden).map((p) => p.record.id);
  return {
    channel,
    graves: visible.map((r) => toPublicGrave(r, now, settings)),
    reviveTop: [],
    ...(passed.length ? { passed } : {}),
    generatedAt: now,
  };
}

/**
 * 묘비 저장. 유료 디자인으로 바꾸는 경우(spendStyle)에는 accountId의 가방에서 디자인권 1개를
 * 저장과 같은 원자적 연산으로 쓴다. 가방에 없으면 저장하지 않고 409 NO_ITEM.
 * 11/18 existing(수정): 그새 이장·삭제됐으면 저장하지 않고 404 (수정이 묘비를 되살려 1인 1묘비를 피하지 못하게)
 */
export async function saveGrave(
  store: GraveStore,
  accounts: AccountStore,
  accountId: string,
  grave: Grave,
  spendStyle: boolean,
  existing = false,
): Promise<void> {
  const itemId = spendStyle && grave.style ? styleItemId(grave.style) : null;
  if (!itemId) {
    if (!existing) return store.put(grave);
    if (!(await store.update(grave))) throw notFound();
    return;
  }
  const r = await accounts.putGraveUsing(accountId, itemId, grave, existing);
  if (r === "gone") throw notFound();
  if (!r) throw new HttpError(409, "NO_ITEM", "가방에 그 묘비 디자인권이 없어요. 상점에서 먼저 사 주세요.");
}

/** 공개 조회·반응용. 없거나 숨겨진 묘비는 404 */
export async function findVisible(store: GraveStore, id: string): Promise<GraveRecord> {
  const g = isGraveId(id) ? await store.get(id) : null;
  if (!g || g.hidden) throw notFound();
  return g;
}

/**
 * 묘비에서 떨어진 이미지를 지운다. 다른 묘비가 아직 같은 주소를 쓰고 있으면 남겨 둔다
 * (업로더 폴더 검사에 더한 2차 방어. 목록 조회 1회라 삭제·교체처럼 드문 경로에서만 쓴다).
 */
export async function releaseImage(store: GraveStore, url: string | undefined): Promise<void> {
  if (!url || (await store.listAll()).some((g) => g.imageUrl === url)) return;
  await deleteImage(url);
}

// ── 성황당 (주인의 이장은 30일 보관, 관리자 삭제는 아래 deleteGrave로 완전 삭제) ──

/** 만료된 성황당 묘비를 limit개까지 완전히 지운다 (이미지 포함). 이장·성황당 요청과 관리자 목록에서 조금씩 부른다 */
export async function sweepShrine(store: GraveStore, now = Date.now(), limit = 20): Promise<number> {
  const purged = await store.purgeShrine(now, limit);
  for (const g of purged) await releaseImage(store, g.imageUrl);
  return purged.length;
}

/**
 * 주인의 이장: 목록·채널·랭킹에서 빼고 성황당(이장한 계정 몫)에 SHRINE_KEEP_DAYS 동안 모신다.
 * 세운 계정이 있으면 그 계정, 없으면(계정 개편 전 묘비) 이장한 사람의 성황당. 없으면 false
 */
export async function moveToShrine(
  store: GraveStore,
  accounts: AccountStore,
  grave: Pick<Grave, "id" | "ownerAccountId">,
  requesterId: string,
  now = Date.now(),
): Promise<boolean> {
  const keeper = grave.ownerAccountId ?? requesterId;
  if (!(await store.toShrine(grave.id, keeper, now))) return false;
  if (grave.ownerAccountId) await accounts.removeGrave(grave.ownerAccountId, grave.id);
  await sweepShrine(store, now);
  return true;
}

/** 데이터·이미지(Blob 또는 로컬 업로드)·세운 계정의 묘비 목록을 함께 정리한다 */
export async function deleteGrave(store: GraveStore, id: string, accounts = getAccounts()): Promise<boolean> {
  const removed = await store.remove(id);
  if (!removed) return false;
  await Promise.all([
    releaseImage(store, removed.imageUrl),
    removed.ownerAccountId ? accounts.removeGrave(removed.ownerAccountId, id) : undefined,
  ]);
  return true;
}
