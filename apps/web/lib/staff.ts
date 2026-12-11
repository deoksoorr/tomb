import type { NextRequest } from "next/server";
import { itemById, PERMANENT_UNTIL, STAFF_ITEM_IDS, ZOO_PETS } from "@tomb/protocol";
import { WALLET_MAX } from "./economy";
import { env } from "./env";
import { clientIp, HttpError } from "./http";
import { isAdminIp } from "./ipAllow";
import { getVisitorId } from "./session";
import { MemoryStaff, RedisStaff, type StaffGrantItem, type StaffRecord, type StaffStore } from "./store/staff";
import type { AccountStore } from "./store/types";

// 31번 운영자(슈퍼) 계정. 판정은 언제나 서버가 한다:
//  - 입장 토큰의 staff 표시는 이 모듈이 확인한 뒤에만 넣는다 (실시간 서버가 다른 사람 화면에 저승사자 차림·금빛 이름표·「운영자」 칭호로 그린다. 이름은 닉네임 그대로)
//  - 포인트: 내 정보를 불러올 때마다 잔액을 지갑 상한(WALLET_MAX)까지 채운다 (써도 줄지 않는 것처럼 보인다. 랭킹·경제 통계와 무관 —
//    지갑이 가득이라 적립이 0P라서다. 11/19 지갑 상한을 올리면서 채우는 값도 같이 올렸다)
//  - 확성기: 가방에서 꺼내지 않는다
//  - 운영자 전용 꾸미기(staff_*): 지정할 때와 내 정보를 불러올 때(입장) 빠진 것을 영구로 채운다 (상점에는 나오지 않는다 — isShopListed)
//  - 묘비 삭제: 운영자 계정 + 관리자 IP(ADMIN_ALLOWED_IPS) 둘 다 맞아야 한다

const g = globalThis as typeof globalThis & { __tombStaff?: StaffStore; __tombStaffCache?: { id: string | null; at: number } };

/** 같은 서버 인스턴스 안에서 운영자 id를 이만큼 기억한다 (요청마다 Redis를 한 번 더 읽지 않게. 거의 바뀌지 않아 5분, 지정한 인스턴스는 바로 바뀐다) */
const CACHE_MS = 5 * 60_000;

export function getStaffStore(): StaffStore {
  const cur = g.__tombStaff;
  const conn = env.redis();
  if (conn) return cur instanceof RedisStaff ? cur : (g.__tombStaff = new RedisStaff(conn));
  if (cur instanceof MemoryStaff) return cur;
  return (g.__tombStaff = cur ? Object.assign(new MemoryStaff(), cur) : new MemoryStaff());
}

export async function staffAccountId(now = Date.now()): Promise<string | null> {
  const c = g.__tombStaffCache;
  if (c && now - c.at < CACHE_MS) return c.id;
  const id = (await getStaffStore().get())?.accountId ?? null;
  g.__tombStaffCache = { id, at: now };
  return id;
}

/**
 * 기다리지 않고 지금 운영자 id. 메모리 저장소(로컬 개발·테스트)는 한 프로세스라 지정·해제가 바로 보인다.
 * Redis면 이 인스턴스가 마지막으로 확인한 값 (메모리 계정 저장소의 경제 통계 제외용 — Redis 쪽은 staffAccountId를 쓴다)
 */
export function staffAccountIdNow(): string | null {
  const s = getStaffStore();
  return s instanceof MemoryStaff ? (s.peek()?.accountId ?? null) : (g.__tombStaffCache?.id ?? null);
}

export async function isStaff(accountId: string): Promise<boolean> {
  return !!accountId && (await staffAccountId()) === accountId;
}

export async function getStaff(): Promise<StaffRecord | null> {
  return getStaffStore().get();
}

/** 관리자 화면에서 지정·해제 (null). 이 인스턴스의 기억도 바로 바꾼다 */
export async function setStaff(accountId: string | null, now = Date.now(), name: string | null = null): Promise<void> {
  await getStaffStore().set(accountId ? { accountId, setAt: now, name } : null);
  g.__tombStaffCache = { id: accountId, at: now };
}

/**
 * 운영자면 잔액을 지갑 상한까지 채운다. 운영자인지 돌려준다.
 * (계정 저장소는 인자로 받는다 — lib/store를 가져오면 store/accounts.ts와 순환 import가 생긴다)
 */
export async function topUpIfStaff(accounts: AccountStore, accountId: string): Promise<boolean> {
  if (!(await isStaff(accountId))) return false;
  await Promise.all([getStaffStore().fill(accounts, accountId, WALLET_MAX), grantStaffItems(accounts, accountId)]);
  return true;
}

/** 운영자 전용 꾸미기 전부 (id·착용 부위) */
export const STAFF_GRANTS: readonly StaffGrantItem[] = STAFF_ITEM_IDS.flatMap((id) => {
  const slot = itemById(id)?.slot;
  return slot ? [{ itemId: id, slot }] : [];
});

/** 12/10 운영자 「로컬 운영자 계정에는 탈것 무조건 하나」: 타는 펫 중 가장 싼 것 (지금은 듬직한 큰 개 pet_hound) */
export const DEV_STAFF_RIDE_PET: string = [...ZOO_PETS].filter((p) => p.ride).sort((a, b) => a.price - b.price)[0].id;

/**
 * 운영자 계정에 채워 둘 것: 운영자 전용 꾸미기 + 12/10 로컬(개발)에서만 타는 펫 하나 (요트·탈것 시험용).
 * 실서버(NODE_ENV=production)에서는 절대 넣지 않는다 — 운영자도 펫은 사서 쓴다
 */
export function staffGrants(prod = env.isProd()): readonly StaffGrantItem[] {
  if (prod) return STAFF_GRANTS;
  const slot = itemById(DEV_STAFF_RIDE_PET)?.slot;
  return slot ? [...STAFF_GRANTS, { itemId: DEV_STAFF_RIDE_PET, slot }] : STAFF_GRANTS;
}

/**
 * 운영자 전용 꾸미기 중 빠진 것을 영구로 채운다 (서버에서 한 번에 — Redis는 Lua 한 번). 새로 채운 수, 없는 계정이면 -1.
 * 운영자인지는 부르는 쪽이 확인한다 (topUpIfStaff·관리자 지정)
 */
export async function grantStaffItems(accounts: AccountStore, accountId: string): Promise<number> {
  return getStaffStore().grant(accounts, accountId, staffGrants(), PERMANENT_UNTIL);
}

/**
 * 관리자 처리 기록의 처리자 이름에 쓸 운영자 닉네임: 관리자 화면을 연 브라우저의 계정 쿠키가 운영자 계정이면 그 이름, 아니면 null.
 * (lib/ban.ts adminActor가 부른다. 계정 저장소를 읽지 않고 지정할 때 남긴 이름을 쓴다 — 순환 import를 만들지 않게)
 */
export async function staffActorName(req: NextRequest): Promise<string | null> {
  const [vid, rec] = await Promise.all([getVisitorId(req), getStaffStore().get()]);
  return vid && rec && rec.accountId === vid ? (rec.name ?? "운영자") : null;
}

/** 운영자 전용 작업: 운영자 계정이고 관리자 IP에서 온 요청이어야 한다. 아니면 403 */
export async function requireStaffAtAdminIp(req: NextRequest, accountId: string): Promise<void> {
  if (!(await isStaff(accountId))) throw new HttpError(403, "FORBIDDEN", "운영자 계정만 할 수 있어요.");
  if (!isAdminIp(clientIp(req), env.adminAllowedIps(), env.isProd()))
    throw new HttpError(403, "FORBIDDEN", "운영자 작업은 관리자 IP에서만 할 수 있어요.");
}
