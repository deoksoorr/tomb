import { DIR, type DirId } from "./types";
import { spotSeatId } from "./world";

// 11/30 자동 채집 일터 (운영자 확정 — 바닷가 발굴 현장·해안 바위 채석장, 캠핑장 약초 텃밭. 마을은 그대로).
// 일터마다 정해진 자리 6개 (한 자리 한 사람, 채널마다 — 실시간 서버 좌석 SPOT_KINDS.work). 그 자리에서는 자동 채집만 (손 채집 없음).
// 자동 채집은 자동 낚시와 같은 세션 기계를 쓴다 (web lib/forage/auto — 30초마다 한 번, 25%). 가방이 가득 차면 끝내고 일터 밖(eject)으로 내보낸다.
// 자리 앵커 = 일하는 사람 발 (오른쪽을 본다 — 일감은 그 오른쪽 WORK_DX). 자리 id = spotSeatId("work", x, y) — 예 "g_1104_500".
// 좌표는 game/world/forage/workArt가 그림을 놓는 기준이기도 해요 (울타리·팻말·등불·일감).

/** 일터 종류 = 채집물 갈래 (발굴품 · 광석 · 약초·버섯). 곤충·갯벌 조개 칸은 없다 */
export type WorkKind = "dig" | "ore" | "herb";
export type WorkZoneId = "dig" | "quarry" | "garden";
export type WorkSpot = { id: string; zone: WorkZoneId; n: number; x: number; y: number; facing: DirId };
type Rect = { x: number; y: number; w: number; h: number };
type Pt = { x: number; y: number };
export type WorkZone = {
  id: WorkZoneId;
  map: "sea" | "camp";
  kind: WorkKind;
  /** 이름표·창 제목 */
  title: string;
  /** 울타리 안 (테스트·나무 막기·화면 판정) */
  area: Rect;
  spots: readonly WorkSpot[];
  /** 가방이 가득 차 끝나면 서는 곳 (일터 바로 밖 — 걸을 수 있는 곳) */
  eject: Pt;
  /** 팻말 발 · 이름표 자리 */
  sign: Pt;
  label: Pt;
  /** 막는 것 (울타리·밧줄·벼랑). 들어오는 쪽(위)은 열려 있다 */
  colliders: readonly Rect[];
};

/** 일하는 사람 발에서 일감(구덩이·광석 바위·이랑) 가운데까지 (오른쪽으로 px) */
export const WORK_DX: Readonly<Record<WorkZoneId, number>> = { dig: 15, quarry: 25, garden: 16 };

const spot = (zone: WorkZoneId, n: number, x: number, y: number): WorkSpot => ({ id: spotSeatId("work", x, y), zone, n, x, y, facing: DIR.right });

/**
 * ① 발굴 현장 (바닷가 · 조개 할매가 물때를 기다리던 마른 모래 띠). 만조 물가(TIDE_HIGH_Y 538)보다 위라 물때와 상관없이 늘 쓸 수 있다.
 * 11/30 운영자 「간격을 넓게」: 두 줄을 반 칸(32px) 엇갈려 64px마다 — 아랫줄 이름표가 윗줄 얼굴에 겹치지 않는다
 */
export const DIG_ZONE: WorkZone = {
  id: "dig",
  map: "sea",
  kind: "dig",
  title: "발굴 현장",
  area: { x: 1090, y: 484, w: 212, h: 57 },
  spots: [spot("dig", 1, 1104, 500), spot("dig", 2, 1168, 500), spot("dig", 3, 1232, 500), spot("dig", 4, 1136, 530), spot("dig", 5, 1200, 530), spot("dig", 6, 1264, 530)],
  eject: { x: 1110, y: 483 },
  sign: { x: 1072, y: 508 }, // 만조 물가(538)에 팻말 다리가 잠기지 않게
  label: { x: 1196, y: 456 },
  colliders: [
    { x: 1088, y: 492, w: 4, h: 50 },
    { x: 1298, y: 492, w: 4, h: 50 },
    { x: 1090, y: 539, w: 210, h: 4 },
  ],
};

/** ② 해안 바위 채석장 (바닷가 동쪽 끝 · 물 위로 올라온 판석 턱 — 방파제처럼 물때와 상관없이 걸을 수 있다) */
export const QUARRY_ZONE: WorkZone = {
  id: "quarry",
  map: "sea",
  kind: "ore",
  title: "해안 바위 채석장",
  area: { x: 1608, y: 488, w: 116, h: 130 },
  spots: [spot("quarry", 1, 1630, 510), spot("quarry", 2, 1680, 510), spot("quarry", 3, 1630, 550), spot("quarry", 4, 1680, 550), spot("quarry", 5, 1630, 590), spot("quarry", 6, 1680, 590)],
  eject: { x: 1610, y: 482 },
  sign: { x: 1706, y: 490 },
  label: { x: 1650, y: 466 },
  colliders: [
    // 오른쪽 해안 벼랑 (맵 끝까지)
    { x: 1726, y: 470, w: 34, h: 190 },
  ],
};

/** ③ 약초 텃밭 (캠핑장 오른쪽 아래 숲 가 — 예전 해먹 쉼터 자리. 작은 모닥불·해먹 둘·작은 나무는 치웠다) */
export const GARDEN_ZONE: WorkZone = {
  id: "garden",
  map: "camp",
  kind: "herb",
  title: "약초 텃밭",
  area: { x: 906, y: 712, w: 126, h: 74 },
  spots: [spot("garden", 1, 918, 734), spot("garden", 2, 958, 734), spot("garden", 3, 998, 734), spot("garden", 4, 918, 770), spot("garden", 5, 958, 770), spot("garden", 6, 998, 770)],
  eject: { x: 918, y: 700 },
  sign: { x: 896, y: 714 },
  label: { x: 968, y: 686 },
  colliders: [
    // 위 울타리 (문 = 왼쪽 906~928은 연다)
    { x: 928, y: 709, w: 104, h: 5 },
    // 왼쪽·오른쪽·아래 울타리
    { x: 904, y: 712, w: 4, h: 78 },
    { x: 1030, y: 712, w: 4, h: 78 },
    { x: 904, y: 786, w: 130, h: 4 },
  ],
};

export const WORK_ZONES: readonly WorkZone[] = [DIG_ZONE, QUARRY_ZONE, GARDEN_ZONE];
export const WORK_SPOTS: readonly WorkSpot[] = WORK_ZONES.flatMap((z) => z.spots);
const SPOT_BY_ID = new Map(WORK_SPOTS.map((s) => [s.id, s]));
const ZONE_BY_ID = new Map(WORK_ZONES.map((z) => [z.id, z]));

export const workSpotById = (id: string): WorkSpot | undefined => SPOT_BY_ID.get(id);
export const workZoneById = (id: string): WorkZone | undefined => ZONE_BY_ID.get(id as WorkZoneId);
/** 그 자리의 일터 (모르는 자리면 undefined) */
export const workZoneOfSpot = (id: string): WorkZone | undefined => {
  const s = SPOT_BY_ID.get(id);
  return s ? ZONE_BY_ID.get(s.zone) : undefined;
};
export const workZonesOn = (map: "village" | "camp" | "sea"): readonly WorkZone[] => WORK_ZONES.filter((z) => z.map === map);
/** 그 맵의 일터 막는 상자 (클라이언트 걷기·서버 위치 판정이 같이 쓴다) */
export const workColliders = (map: "village" | "camp" | "sea"): Rect[] => workZonesOn(map).flatMap((z) => z.colliders.map((r) => ({ ...r })));
/** 일터 안인지 (울타리 안) */
export function inWorkArea(z: WorkZone, x: number, y: number): boolean {
  return x >= z.area.x && x <= z.area.x + z.area.w && y >= z.area.y && y <= z.area.y + z.area.h;
}

/** 서버가 「그 자리에 있다」고 보는 거리 (실시간 서버 위치 — 앉은 사람은 앵커에 고정된다) */
export const WORK_SPOT_NEAR = 12;

/** 일터 안내 문구 (화면·서버 같이) */
export const WORK_FULL_MSG = "빈자리가 없어요. 다른 채널은 비어 있을 수 있어요";
export const WORK_TAKEN_MSG = "누가 먼저 쓰고 있어요. 다른 빈자리를 써 주세요";
export const WORK_BAG_FULL_MSG = "가방이 가득 차서 자동 채집을 멈췄어요. 팔고 다시 오세요. 상점에서 가방을 넓힐 수 있어요";
export const WORK_AUTO_ONLY_MSG = "일터 자리에서는 자동 채집만 할 수 있어요";
