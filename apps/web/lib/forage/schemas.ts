import { z } from "zod";
import { BOAT_FISHING_SPOTS, CAMP_FISHING_SPOTS, FISHING_SPOTS, SEA_FARM_LEGACY_SPOTS, SEA_FARM_SPOTS, SEA_FISHING_SPOTS, seaFarmCanonSpot, WORK_SPOTS, YACHT_SEAT_IDS } from "@tomb/protocol";
import { BAG_IDS, DEX_CATS, GATHER_NODES, NPCS, type DexCat, type NpcId } from "./catalog";

// 낚시·채집·판매·도감 API 입력 검증 (zod)

const ticket = z.string().min(10).max(1000);
// 정해진 낚시 자리 + 배 위 가상 자리 (boat:river·boat:lake)
// 11/15 캠핑장 계곡 낚시 자리도 (CAMP_FISHING_SPOTS) · 11/16 바닷가 갯바위 낚시 자리도 (SEA_FISHING_SPOTS) · 12/9 양식장 좌대 자리도 (SEA_FARM_SPOTS — 자동 낚시만)
// 12/9 양식장 이사 전 자리 id(좌표)도 받아 새 id로 (배포 직후 옛 화면이 보낸 요청 — SEA_FARM_LEGACY_SPOTS)
const farmIds = [...SEA_FARM_SPOTS.map((s) => s.id), ...SEA_FARM_LEGACY_SPOTS.keys()];
const spotId = z
  .enum([...FISHING_SPOTS.map((s) => s.id), ...Object.keys(BOAT_FISHING_SPOTS), ...CAMP_FISHING_SPOTS.map((s) => s.id), ...SEA_FISHING_SPOTS.map((s) => s.id), ...farmIds, ...YACHT_SEAT_IDS] as [string, ...string[]], "여기서는 낚시를 할 수 없어요.")
  .transform(seaFarmCanonSpot);
// 11/30 자동 켜기는 낚시 자리 + 자동 채집 일터 자리 (손 낚시·던지기는 낚시 자리만 — CastSchema)
const autoSpotId = z.enum(
  [...FISHING_SPOTS.map((s) => s.id), ...Object.keys(BOAT_FISHING_SPOTS), ...CAMP_FISHING_SPOTS.map((s) => s.id), ...SEA_FISHING_SPOTS.map((s) => s.id), ...farmIds, ...WORK_SPOTS.map((s) => s.id), ...YACHT_SEAT_IDS] as [string, ...string[]],
  "여기서는 자동으로 할 수 없어요.",
).transform(seaFarmCanonSpot);
const nodeId = z.enum(GATHER_NODES.map((n) => n.id) as [string, ...string[]], "여기서는 캘 게 없어요.");
// 11/22 팔 때는 가방 칸 id (대물·월척 `${종}~1`·`~2` 포함 — catalog BAG_IDS)
const bagId = z.enum(BAG_IDS as [string, ...string[]], "모르는 물건이에요.");

export const CastSchema = z.object({ spot: spotId });
export const ReelSchema = z.object({ ticket, ok: z.boolean() });
/** 자동 낚시: 켜기(자리·채널) / 정산 / 끄기 */
export const AutoFishSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), spot: autoSpotId, ch: z.number().int().min(0).max(999).nullish() }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("stop") }),
  // 12/17 창 닫힘 후보 (pagehide — 새로고침일 수도 있어 끄지 않고 표시만)
  z.object({ action: z.literal("closing") }),
]);
export const GatherStartSchema = z.object({ node: nodeId });
const count = z.number().int().min(0).max(10_000);
/** 곤충 수풀 미니게임 결과 (옛 사냥터 "벌레 잡기"와 같은 모양) */
const bugsResult = z.object({
  game: z.literal("bugs"),
  durationMs: z.number().int().min(0).max(10 * 60_000),
  caught: count,
  golden: count,
  wrong: count,
  decoy: count,
  maxCombo: count,
  score: z.number().int().min(0).max(1_000_000),
});
export const GatherFinishSchema = z.object({ ticket, result: bugsResult.optional() });
export const SellSchema = z.object({
  npc: z.enum(NPCS.map((n) => n.id) as [NpcId, ...NpcId[]]),
  // 11/22 등급 칸이 따로라 칸 수가 늘 수 있어 80 → 120
  items: z.partialRecord(bagId, z.number().int().min(1).max(999)).refine((o) => Object.keys(o).length > 0 && Object.keys(o).length <= 120, "팔 것을 골라 주세요."),
});
/** [도감 보상 받기]: 그 칸에 쌓인 받을 보상 */
export const DexPaySchema = z.object({ cat: z.enum(DEX_CATS as [DexCat, ...DexCat[]]) });
