import { ALLEY_BODIES, BOUTIQUE_BODIES, bodyTier, isAvatarBody, PREMIUM_BODIES, QUEST_BODIES, SELECT_BODIES, STAFF_BODIES, STARTER_BODIES, type BodyTier } from "@tomb/protocol";
import { BASE_RESHAPE_PRICE } from "@/lib/dye/rules";

// 11/30 가방 [외형]: 내가 가진 몸 목록 (순수 함수). 바꾸기 값·검증은 서버(lib/dye/service reshape — ownedOnly)가 한다.
// 기간제 외형은 아직 없다 (외형은 모두 영구 소장 — 처음 6종은 누구나, 프리미엄·의뢰·수레 외형은 산/받은 계정, 저승사자는 운영자).

export type BodyGroup = "owned" | "starter" | "staff";
export type BodyEntry = {
  id: string;
  label: string;
  group: BodyGroup;
  /** 그 몸으로 바꾸는 값 (지금 몸·소장 외형·운영자 외형은 0, 기본 6종은 상점과 같은 값) */
  price: number;
  current: boolean;
  tier: BodyTier | null;
};

export const BODY_GROUP_NAMES: Record<BodyGroup, string> = {
  owned: "소장한 외형 · 무료로 바꿔요",
  starter: `기본 외형 · ${BASE_RESHAPE_PRICE}P로 바꿔요`,
  staff: "운영자 전용 외형",
};

/**
 * 가진 몸 전부: 소장한 프리미엄·수집 의뢰·비밀 수레(붕어빵·셀렉트숍) 외형 → 기본 6종 → (운영자면) 운영자 외형.
 * me.bodies = 서버 소장 기록 (수집가 유령은 해금 아이템을 가진 경우도 들어 있다). 지금 입은 몸은 기록에 빠져 있어도 소장한 것으로 (서버 reshape도 바꿀 때 채운다)
 */
export function bodyEntries(me: { body: string | null; bodies?: readonly string[]; staff?: boolean }): BodyEntry[] {
  const cur = isAvatarBody(me.body) ? me.body : "hood";
  const owned = new Set(me.bodies ?? []);
  const has = (id: string) => id === cur || owned.has(id);
  const entry = (b: { id: string; label: string }, group: BodyGroup, price: number): BodyEntry => ({
    id: b.id,
    label: b.label,
    group,
    price: b.id === cur ? 0 : price,
    current: b.id === cur,
    tier: bodyTier(b.id),
  });
  return [
    ...[...PREMIUM_BODIES, ...QUEST_BODIES, ...ALLEY_BODIES, ...SELECT_BODIES, ...BOUTIQUE_BODIES].filter((b) => has(b.id)).map((b) => entry(b, "owned", 0)),
    ...STARTER_BODIES.map((b) => entry(b, "starter", BASE_RESHAPE_PRICE)),
    // 운영자 외형은 운영자 계정에만 (운영자가 아니면 지금 몸이어도 서버가 후드로 돌려 보낸다)
    ...(me.staff ? STAFF_BODIES.map((b) => entry(b, "staff", 0)) : []),
  ];
}
