import {
  AVATAR_COLORS,
  COSMETIC_DURATION_MS,
  isAvatarBody,
  isAvatarColor,
  isPermanentUntil,
  isShopListed,
  itemById,
  ITEMS,
  type AvatarDye,
  type CosmeticSlot,
  type ItemDef,
} from "@tomb/protocol";
import { avatarColorSpec } from "@/game/sprites/avatar";
import { remainingLabel } from "./items";

// 캐릭터 꾸미기 "착용 부위" 순수 함수 (상점 부위 필터, 가방 장비창)

/** 몸 위에서 아래로 (가방 목록·상점 필터 순서). 닉네임 꾸미기(이름 글자·이름표)는 몸 다음 */
/** 11/22 옷(back) 다음에 등(pack) — 몸에 입는 옷과 등에 메는 것을 나눴다 */
/** 12/5 레이스 오라(raceAura)는 오라 다음 — 일반 오라와 따로 끼어 겹쳐 보인다 (레이스 1위 보상 대여만 들어온다) */
export const SLOT_ORDER: readonly CosmeticSlot[] = ["head", "neck", "back", "pack", "hand", "aura", "raceAura", "feet", "pet", "nameColor", "namePlate", "bubble"];

export const SLOT_NAMES: Record<CosmeticSlot, string> = {
  head: "머리",
  neck: "목",
  hand: "손",
  back: "옷",
  pack: "등",
  aura: "오라",
  raceAura: "레이스 오라",
  feet: "발",
  pet: "펫",
  nameColor: "이름 글자",
  namePlate: "이름표",
  // 12/5 동료 물고기는 칩·인형 칸이 없다 (SLOT_ORDER에 없음 — [펫] 칩 안 아래 줄)
  mate: "동료 물고기",
  // 12/17 반짝 공방 말풍선 테마
  bubble: "말풍선",
};

/** 빈 칸에 흐리게 깔아 두는 그림 (그 부위 대표 아이템) */
export const SLOT_SILHOUETTE: Record<CosmeticSlot, string> = {
  head: "hat_straw",
  neck: "neck_scarf",
  hand: "hand_lantern",
  back: "kd_coat",
  pack: "back_wings",
  aura: "aura_firefly",
  raceAura: "race_points",
  feet: "feet_flowers",
  pet: "pet_ghost",
  nameColor: "nc_sky",
  namePlate: "np_wood",
  mate: "mf_sardine",
  bubble: "bt_cloud",
};

export type SlotFilter = CosmeticSlot | "all";

type Timed = { itemId: string; until: number };
type Wardrobe = { inventory: Readonly<Record<string, number>>; equipped: readonly Timed[]; stash?: readonly Timed[] };

/** worn: 착용 중 · stash: 벗어 둠(시간은 흐른다) · new: 가방의 새것(입는 순간 24시간 시작) */
export type WearState = "worn" | "stash" | "new";
/** extend = 11/22 새것(이용권)인데 같은 꾸미기를 기간제로 이미 가졌다 → 입으면 남은 기간에 이용 기간이 더해진다 */
export type WardrobeEntry = { item: ItemDef; slot: CosmeticSlot; state: WearState; until: number | null; extend?: boolean };

const STATE_ORDER: Record<WearState, number> = { worn: 0, stash: 1, new: 2 };

function cosmetic(id: string): (ItemDef & { slot: CosmeticSlot }) | null {
  const item = itemById(id);
  return item?.kind === "cosmetic" && item.slot ? (item as ItemDef & { slot: CosmeticSlot }) : null;
}

/** 가진 꾸미기 전부: 착용 중 → 벗어 둔 것 → 새것, 부위 순서대로. 만료된 것은 뺀다 */
export function wardrobeEntries(w: Wardrobe, now: number): WardrobeEntry[] {
  const out: WardrobeEntry[] = [];
  const seenWorn = new Set<CosmeticSlot>();
  for (const e of w.equipped) {
    const item = cosmetic(e.itemId);
    if (!item || e.until <= now || seenWorn.has(item.slot)) continue;
    seenWorn.add(item.slot);
    out.push({ item, slot: item.slot, state: "worn", until: e.until });
  }
  for (const e of w.stash ?? []) {
    const item = cosmetic(e.itemId);
    if (item && e.until > now) out.push({ item, slot: item.slot, state: "stash", until: e.until });
  }
  // 11/22 이미 영구로 가진 꾸미기의 이용권은 카드로 안 보인다 (입어도 영구 그대로 입혀지고 이용권은 안 쓴다 — 서버 equip)
  const forever = new Set(out.filter((e) => e.until !== null && isPermanentUntil(e.until)).map((e) => e.item.id));
  for (const [id, n] of Object.entries(w.inventory)) {
    const item = cosmetic(id);
    if (item && n > 0 && !forever.has(id)) out.push({ item, slot: item.slot, state: "new", until: null, ...(out.some((e) => e.item.id === id) ? { extend: true } : {}) });
  }
  return out.sort(
    (a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot) || STATE_ORDER[a.state] - STATE_ORDER[b.state],
  );
}

/** 부위마다 지금 입은 것 */
export function wornBySlot(entries: readonly WardrobeEntry[]): Partial<Record<CosmeticSlot, WardrobeEntry>> {
  const out: Partial<Record<CosmeticSlot, WardrobeEntry>> = {};
  for (const e of entries) if (e.state === "worn") out[e.slot] = e;
  return out;
}

/** 부위별 개수 (+ 전체) */
export function slotCounts(items: readonly { slot?: CosmeticSlot }[]): Record<SlotFilter, number> {
  const out = Object.fromEntries([["all", 0], ...SLOT_ORDER.map((s) => [s, 0])]) as Record<SlotFilter, number>;
  for (const i of items) {
    // 12/5 동료 물고기는 칩이 없어 세지 않는다 ([펫] 칩 안 아래 줄)
    if (!i.slot || i.slot === "mate") continue;
    out.all += 1;
    out[i.slot] += 1;
  }
  return out;
}

export const matchesSlot = (slot: CosmeticSlot | undefined, filter: SlotFilter) => filter === "all" || slot === filter;

/** 상점 캐릭터 꾸미기 목록 (부위 필터). 펫은 상점에서 팔지 않는다 (동물원 사육사에게서 영구로만) */
export const SHOP_COSMETICS = ITEMS.filter((i) => i.kind === "cosmetic" && i.slot && isShopListed(i));
export function shopCosmetics(filter: SlotFilter): ItemDef[] {
  return SHOP_COSMETICS.filter((i) => matchesSlot(i.slot, filter));
}

/** 이 칸에서 누르면 하는 일: 새것은 spendItem(24시간 시작), 벗어 둔 것은 wear, 입은 것은 unequip */
export type WearAction = { kind: "spend" | "wear" | "unequip"; label: string };
export function wearAction(e: Pick<WardrobeEntry, "state"> & { slot?: CosmeticSlot }): WearAction {
  // 펫은 한 마리만 데리고 다닌다: 벗기 = 집에 두기, 입기 = 데리고 다니기
  const pet = e.slot === "pet";
  // 12/5 동료 물고기: 끼우기·빼기
  if (e.slot === "mate") return e.state === "worn" ? { kind: "unequip", label: "빼기" } : { kind: e.state === "new" ? "spend" : "wear", label: "끼우기" };
  if (e.state === "worn") return { kind: "unequip", label: pet ? "집에 두기" : "벗기" };
  return { kind: e.state === "new" ? "spend" : "wear", label: pet ? "데리고 다니기" : "입기" };
}

/** 목록 한 줄 상태: "착용 중 · 18시간 남음" · "벗어 둠 · 5시간 남음" · "새것 · 입으면 24시간" */
export function entryStatus(e: Pick<WardrobeEntry, "state" | "until" | "extend"> & { slot?: CosmeticSlot }, now: number): string {
  if (e.state === "new" && e.extend) return `새것 · 입으면 남은 기간에 ${Math.round(COSMETIC_DURATION_MS / 3_600_000)}시간 더해져요`;
  if (e.state === "new") return `새것 · 입으면 ${Math.round(COSMETIC_DURATION_MS / 3_600_000)}시간`;
  const left = remainingLabel(e.until ?? now, now);
  if (e.slot === "mate") return e.state === "worn" ? "끼운 중" : "쉬는 중";
  if (e.slot === "pet") return `${e.state === "worn" ? "데리고 다니는 중" : "집에서 쉬는 중"} · ${left}`;
  return `${e.state === "worn" ? "착용 중" : "벗어 둠"} · ${left}`;
}

/** 남은 시간 막대 (0~1) */
export function timeLeftRatio(until: number, now: number, total = COSMETIC_DURATION_MS): number {
  return Math.min(1, Math.max(0, (until - now) / total));
}

/** 끌어다 놓기: 그 부위 아이템만 받는다 */
export function canDropOn(itemId: string, slot: CosmeticSlot): boolean {
  return cosmetic(itemId)?.slot === slot;
}

/** 이 아이템을 입으면 그 부위에서 벗겨지는 것 (없으면 null) */
export function displaced(entries: readonly WardrobeEntry[], e: WardrobeEntry): ItemDef | null {
  if (e.state === "worn") return null;
  const w = wornBySlot(entries)[e.slot]?.item ?? null;
  // 11/22 같은 꾸미기를 이용권으로 더 입는 것(기간 더하기)은 바꿔 끼우는 게 아니다
  return w && w.id !== e.item.id ? w : null;
}

/**
 * 내 아바타 색·몸: 게임 속 값 → 계정 → 이 기기에 남은 색 → 기본값.
 * color는 46번 염색까지 담은 색 표기(avatarColorSpec)다. 몸은 25번 외형 바꾸기가 계정에 남으므로 계정 값이 먼저
 */
export function resolveAvatar(
  avatar: { color?: string | null; body?: string | null } | undefined,
  me: { color: string | null; body: string | null; dye?: AvatarDye } | null,
  savedColor: string | null,
): { color: string; body: string } {
  const base = [avatar?.color, me?.color, savedColor].find((c): c is string => isAvatarColor(c)) ?? AVATAR_COLORS[0];
  const body = [me?.body, avatar?.body].find((b): b is string => isAvatarBody(b)) ?? "hood";
  return { color: avatarColorSpec(base, me?.dye), body };
}
