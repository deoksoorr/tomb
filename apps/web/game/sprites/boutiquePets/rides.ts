import { SEA_SEAHORSE_RIDE } from "@tomb/protocol";
import type { MountDef } from "./kit";
import { DEFS as SEA_RIDES } from "./seaRides";
import { DEFS as SHELLCART } from "./seaShellcart";
import { DEFS as CAMP_RIDES } from "./campRides";

// 12/12 부티크 타는 펫 12종 그림 (시트 = mountArt 타는 펫과 같은 14장 + 옆 덧그림 한 장 — kit.ts mountSheet).
// mountArt가 MountKind로 섞는다 (탄 높이 seat · 옆모습 앞으로 미는 칸 shift · 미끄러지기 glide · 옆 덧그림 sideOver).
// 바닷가 「거대 해마」 자리는 protocol SEA_SEAHORSE_RIDE 한 곳으로 A(다시 그린 해마)·B(해마 조개 마차)를 고른다 (아이템 id는 mr_seahorse 그대로)

export const BOUTIQUE_RIDE_IDS = ["mr_turtle", "mr_dolphin", "mr_manta", "mr_sealion", "mr_seahorse", "mr_orca", "tr_tiger", "tr_bear", "tr_wolf", "tr_elk", "tr_eagle", "tr_bison"] as const;
export type BoutiqueRideId = (typeof BOUTIQUE_RIDE_IDS)[number];

const seahorseOf = (pick: "a" | "b"): MountDef => {
  const d = pick === "b" ? SHELLCART[0] : SEA_RIDES.find((r) => r.id === "mr_seahorse");
  if (!d) throw new Error("거대 해마 그림 없음");
  return { ...d, id: "mr_seahorse" };
};

/** 거대 해마 A·B 둘 다 (시험·시안용) */
export const SEAHORSE_VARIANTS = { a: seahorseOf("a"), b: seahorseOf("b") } as const;

const ALL: readonly MountDef[] = [...SEA_RIDES.filter((r) => r.id !== "mr_seahorse"), SEAHORSE_VARIANTS[SEA_SEAHORSE_RIDE], ...CAMP_RIDES];
export const BOUTIQUE_RIDES = Object.fromEntries(BOUTIQUE_RIDE_IDS.map((id) => {
  const d = ALL.find((r) => r.id === id);
  if (!d) throw new Error(`부티크 탈것 그림 없음: ${id}`);
  return [id, d];
})) as Readonly<Record<BoutiqueRideId, MountDef>>;

export function isBoutiqueRide(kind: string): kind is BoutiqueRideId {
  return (BOUTIQUE_RIDE_IDS as readonly string[]).includes(kind);
}
