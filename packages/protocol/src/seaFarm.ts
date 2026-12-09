import { DIR } from "./types";
import type { FishingSpot } from "./world";
import type { RaftOutWhy } from "./raft";

// 12/9 바닷가 「달물결 양식장」 (등대 동쪽 앞바다). 캠핑장 좌대 입장권과 같은 규칙(값·길이·연장·10분 재구매 금지·자동 낚시만 15초·좌대 코디)인데
// 하루 한도는 따로 (양식장 하루 8시간 — 웹 lib/raft store kind "farm", Redis farm:ch·farm:own·farm:cool·farm:day).
// 입장권은 양식장 동쪽 관리 오두막 창구에서 산다 (해안 매표소는 없다). 헤엄쳐 와서 부잔교 북쪽 사다리 둘로 오르고, 판자 위는 걷는다.
// 가두리 여섯 칸(1~3 위 줄 · 4~6 아래 줄)마다 북쪽에 좌대 발판(의자 하나) — 입장권 주인만 발판에 서고 앉는다 (실시간 서버 farmOut이 최종 판정).
// 그림 좌표 (양식장 그림 왼쪽 위 = SEA_FARM_X0·Y0). 그림 web game/sea/farm/seaFarmArt · 충돌·사다리 game/sea/farm/SeaFarm이 같은 숫자를 쓴다.
// 12/9 운영자 「전체적으로 좀 더 키워야」 → 1배 도트 밀도 그대로 다시 그려 면적 약 1.5배 (256×150 → 366×156).
// 남쪽은 배 길(y 844 아래)·동쪽은 맵 끝이라, 등대 끝 데크 밑(서쪽)으로 넓히고 관리 마루는 북동쪽 바위 아래까지 올린다.
// 가두리 56×38 → 78×42, 부잔교 14 → 16, 세로 테 8 → 10, 관리 마루 54 → 76, 좌대 발판 24×14 → 28×16. 사다리 x(월드 1512·1640)는 그대로.

export const SEA_FARM_X0 = 1392;
export const SEA_FARM_Y0 = 690;
export const SEA_FARM_W = 366;
export const SEA_FARM_H = 156;

type Box = { x0: number; x1: number; y0: number; y1: number };
type Rect = { x: number; y: number; w: number; h: number };

/** 판 칸 (그림 좌표, 끝 포함): 북쪽 부잔교 · 가운데 판 · 아래 판 · 세로 테 왼쪽 x · 관리 마루. 가두리 판 서쪽 12px은 물 (부표 자리) */
export const SEA_FARM_WALK = { x0: 12, x1: 285, y0: 32, y1: 47 } as const;
export const SEA_FARM_MID = { y0: 90, y1: 101 } as const;
export const SEA_FARM_BOT = { y0: 144, y1: 151 } as const;
export const SEA_FARM_FRAME_X = [12, 100, 188, 276] as const;
/** 세로 테 폭 */
export const SEA_FARM_FRAME_W = 10;
export const SEA_FARM_PLAT = { x0: 286, x1: 361, y0: 6, y1: 101 } as const;
/** 가두리 칸 안쪽 물 (번호 1~6: 위 줄 1·2·3, 아래 줄 4·5·6) */
export const SEA_FARM_PENS: readonly (Box & { n: number })[] = [
  { n: 1, x0: 22, x1: 99, y0: 48, y1: 89 },
  { n: 2, x0: 110, x1: 187, y0: 48, y1: 89 },
  { n: 3, x0: 198, x1: 275, y0: 48, y1: 89 },
  { n: 4, x0: 22, x1: 99, y0: 102, y1: 143 },
  { n: 5, x0: 110, x1: 187, y0: 102, y1: 143 },
  { n: 6, x0: 198, x1: 275, y0: 102, y1: 143 },
];
/** 좌대 발판 (칸 북쪽 가운데에서 그물 쪽으로 내민 판): 반폭 · 깊이 */
export const SEA_FARM_DECK_HALF = 14;
export const SEA_FARM_DECK_D = 16;
/** 좌대 발판 (그림 좌표, 끝 포함) */
export const seaFarmPenDeck = (p: Box): Box => {
  const cx = (p.x0 + p.x1 + 1) / 2;
  return { x0: cx - SEA_FARM_DECK_HALF, x1: cx + SEA_FARM_DECK_HALF - 1, y0: p.y0, y1: p.y0 + SEA_FARM_DECK_D - 1 };
};
/** 사다리 (부잔교 북쪽 가장자리 — 헤엄쳐 와서 오른다) 가운데 x (그림 좌표) */
export const SEA_FARM_LADDERS_X = [120, 248] as const;
/** 관리 오두막 (그림 좌표 — 벽 x0~x1, 지붕 위 top · 받침 base). 그림 seaFarmArt hut과 같은 숫자 */
export const SEA_FARM_HUT = { x0: SEA_FARM_PLAT.x0 + 8, x1: SEA_FARM_PLAT.x0 + 62, top: 13, base: 66 } as const;
/** 관리선 (마루 남쪽에 매어 둔 작은 배 — 그림 좌표) */
export const SEA_FARM_BOAT = { x0: SEA_FARM_PLAT.x0 + 6, x1: SEA_FARM_PLAT.x1 - 3, y0: SEA_FARM_PLAT.y1 + 9, y1: SEA_FARM_PLAT.y1 + 29 } as const;

const W = (x: number) => SEA_FARM_X0 + x;
const H = (y: number) => SEA_FARM_Y0 + y;
const inBox = (b: Box, lx: number, ly: number) => lx >= b.x0 && lx <= b.x1 && ly >= b.y0 && ly <= b.y1;

/** 걸을 수 있는 판 (그림 좌표 칸 — 부잔교·가운데 판·아래 판·세로 테·관리 마루·좌대 발판) */
export const SEA_FARM_FLOORS: readonly Box[] = [
  { x0: SEA_FARM_WALK.x0, x1: SEA_FARM_WALK.x1, y0: SEA_FARM_WALK.y0, y1: SEA_FARM_WALK.y1 },
  { x0: SEA_FARM_WALK.x0, x1: SEA_FARM_WALK.x1, y0: SEA_FARM_MID.y0, y1: SEA_FARM_MID.y1 },
  { x0: SEA_FARM_WALK.x0, x1: SEA_FARM_WALK.x1, y0: SEA_FARM_BOT.y0, y1: SEA_FARM_BOT.y1 },
  ...SEA_FARM_FRAME_X.map((fx) => ({ x0: fx, x1: fx + SEA_FARM_FRAME_W - 1, y0: SEA_FARM_WALK.y1, y1: SEA_FARM_BOT.y0 })),
  { x0: SEA_FARM_PLAT.x0, x1: SEA_FARM_PLAT.x1, y0: SEA_FARM_PLAT.y0, y1: SEA_FARM_PLAT.y1 },
  ...SEA_FARM_PENS.map(seaFarmPenDeck),
];

/** (x,y) 월드 좌표가 양식장 판 위인지 (물 위지만 걷는다 — 헤엄 자세가 아니다) */
export function onSeaFarmDeck(x: number, y: number): boolean {
  const lx = x - SEA_FARM_X0;
  const ly = y - SEA_FARM_Y0;
  if (lx < -1 || ly < -1 || lx > SEA_FARM_W || ly > SEA_FARM_H) return false;
  // 판 가장자리 1px은 판으로 본다 (발이 테두리에 걸쳐도 헤엄 자세로 깜빡이지 않게)
  for (const b of SEA_FARM_FLOORS) if (lx >= b.x0 - 1 && lx <= b.x1 + 1 && ly >= b.y0 - 1 && ly <= b.y1 + 1) return true;
  return false;
}

/** 좌대 발판 (월드 사각형 — 입장권 주인만 선다). 실시간 서버·화면 막이가 같이 쓴다 */
export function seaFarmDeckRect(n: number): Rect | null {
  const p = SEA_FARM_PENS.find((q) => q.n === n);
  if (!p) return null;
  const d = seaFarmPenDeck(p);
  return { x: W(d.x0), y: H(d.y0), w: d.x1 - d.x0 + 1, h: d.y1 - d.y0 + 1 };
}

/** (x,y) 월드 좌표가 몇 번 좌대 발판 위인지 (아니면 null). 부잔교와 맞닿은 첫 줄(발판 위 끝)은 부잔교로 본다 */
export function seaFarmPenAt(x: number, y: number): number | null {
  const lx = x - SEA_FARM_X0;
  const ly = y - SEA_FARM_Y0;
  if (lx < 0 || ly < 0 || lx > SEA_FARM_W || ly > SEA_FARM_H) return null;
  for (const p of SEA_FARM_PENS) {
    const d = seaFarmPenDeck(p);
    if (inBox({ ...d, y0: d.y0 + 1 }, lx, ly)) return p.n;
  }
  return null;
}

/** 좌대 의자 (낚시 자리) 월드 좌표: 발판 가운데, 위 끝에서 11 아래 */
export function seaFarmSeat(n: number): { x: number; y: number } | null {
  const p = SEA_FARM_PENS.find((q) => q.n === n);
  if (!p) return null;
  const d = seaFarmPenDeck(p);
  return { x: W((d.x0 + d.x1 + 1) / 2), y: H(d.y0 + 11) };
}

/** 양식장 좌대 낚시 자리 (자리마다 하나 — 바다 물, 아래를 본다). id = "f_x_y" (다른 낚시 자리와 겹치지 않는다 — sea.test) */
export const SEA_FARM_SPOTS: readonly FishingSpot[] = SEA_FARM_PENS.map((p) => {
  const s = seaFarmSeat(p.n)!;
  return { id: `f_${s.x}_${s.y}`, water: "sea", x: s.x, y: s.y, facing: DIR.down };
});
const farmSpotN = new Map<string, number>(SEA_FARM_SPOTS.map((s, i) => [s.id, SEA_FARM_PENS[i].n]));
/** 양식장 낚시 자리 id → 좌대 번호 (양식장 자리가 아니면 null) */
export const seaFarmOfSpot = (spotId: string): number | null => farmSpotN.get(spotId) ?? null;
/** 그 좌대의 낚시 자리 id */
export const seaFarmSpot = (n: number): string | null => SEA_FARM_SPOTS[SEA_FARM_PENS.findIndex((p) => p.n === n)]?.id ?? null;

/** 사다리 (월드): foot = 물속 사다리 밑 · top = 올라선 부잔교 자리 · gap = 둘레 막이에서 비워 둔 칸 */
export type SeaFarmLadder = { i: number; x: number; foot: { x: number; y: number }; top: { x: number; y: number }; gap: Rect };
export const SEA_FARM_LADDERS: readonly SeaFarmLadder[] = SEA_FARM_LADDERS_X.map((lx, i) => ({
  i,
  x: W(lx),
  foot: { x: W(lx), y: H(SEA_FARM_WALK.y0 - 9) },
  top: { x: W(lx), y: H(SEA_FARM_WALK.y0 + 7) },
  gap: { x: W(lx - 6), y: H(SEA_FARM_WALK.y0 - 5), w: 12, h: 5 },
}));

/** 관리 오두막 창구 (월드 — 앞에 서서 E로 입장권 창). 창구(매표 창) 앞 마루 — 그림 seaFarmArt FARM_WINDOW 가운데 */
export const SEA_FARM_COUNTER = { x: W(SEA_FARM_HUT.x0 + 26), y: H(SEA_FARM_HUT.base + 7) } as const;
/** 창구 말 걸기 반지름 */
export const SEA_FARM_COUNTER_R = 22;

/**
 * 좌대에서 내려보낼 자리: 발판 바로 북쪽 판 (1~3 = 부잔교, 4~6 = 가운데 판). 헤엄은 없다 (발판은 판으로만 이어져 있다)
 */
export function seaFarmExit(n: number): { x: number; y: number; swim: false } {
  const p = SEA_FARM_PENS.find((q) => q.n === n) ?? SEA_FARM_PENS[0];
  const d = seaFarmPenDeck(p);
  return { x: W((d.x0 + d.x1 + 1) / 2), y: H(p.y0 - 5), swim: false };
}

/** 서버가 양식장 좌대에서 내려보낸 까닭 → 한 줄 안내 */
export function farmOutText(n: number, why: RaftOutWhy): string {
  if (why === "end") return "입장권 시간이 끝나 양식장 좌대에서 내려왔어요.";
  if (why === "sold") return `${n}번 양식장 좌대 입장권을 산 사람이 있어 내려왔어요.`;
  return `입장권이 있어야 ${n}번 양식장 좌대에 올라갈 수 있어요.`;
}

/** 하루(KST) 계정마다 쓸 수 있는 양식장 시간 (분) — 캠핑장 좌대(RAFT_DAILY_MIN)와 따로 센다 */
export const FARM_DAILY_MIN = 480;

// ── 12/9 양식장 전용 코디 (운영자: 캠핑장 좌대 코디 공유 대신 양식장 전용 바다 코디 세트 — 좌대와 같은 구조로 따로) ──
// 확률·기간 단계는 좌대와 같다 (raft.ts RAFT_GEAR_ODDS · raftGearTier — 양식장 자동 낚시에서 걸린 한 마리마다). 양식장 자동 낚시에서만 나오고
// 캠핑장 좌대 코디는 양식장에서 안 나온다 (반대도). 그림 web game/sprites/farmGear.ts · 카탈로그 items.ts (farm: true — 상점에 없다)
// 7일 = 부표 비니 · 30일 = 방수 작업 앞치마·전복 망태 · 영구 = 물결 방수모·진주 부표 목걸이·은물결 작업복·황금 넙치 그물 망토 (넷이 한 벌)
export const FARM_GEAR = [
  { id: "fm_buoycap", name: "부표 비니", slot: "head", tier: "d7" },
  { id: "fm_apron", name: "방수 작업 앞치마", slot: "back", tier: "d30" },
  { id: "fm_creel", name: "전복 망태", slot: "pack", tier: "d30" },
  { id: "fm_sowester", name: "물결 방수모", slot: "head", tier: "perm" },
  { id: "fm_pearl", name: "진주 부표 목걸이", slot: "neck", tier: "perm" },
  { id: "fm_oilskin", name: "은물결 작업복", slot: "back", tier: "perm" },
  { id: "fm_netcape", name: "황금 넙치 그물 망토", slot: "pack", tier: "perm" },
] as const satisfies readonly { id: string; name: string; slot: string; tier: "d7" | "d30" | "perm" }[];
export type FarmGearId = (typeof FARM_GEAR)[number]["id"];
export const FARM_GEAR_IDS: readonly FarmGearId[] = FARM_GEAR.map((g) => g.id);
/** 영구 한 벌 (넷을 함께 입으면 세트 연출 「은빛 물결」 + 칭호 「양식장의 전설」) */
export const FARM_SET_IDS: readonly FarmGearId[] = FARM_GEAR.filter((g) => g.tier === "perm").map((g) => g.id);
export const FARM_SET_NAME = "은빛 물결";
export const farmGearOfTier = (tier: "d7" | "d30" | "perm"): FarmGearId[] => FARM_GEAR.filter((g) => g.tier === tier).map((g) => g.id);
export const isFarmGearId = (id: string): id is FarmGearId => (FARM_GEAR_IDS as readonly string[]).includes(id);
/** 양식장 영구 한 벌 넷을 함께 입었다 (착용 목록만 — 영구로만 나와서 입었으면 영구) */
export function farmSetWorn(look: readonly string[]): boolean {
  return FARM_SET_IDS.every((id) => look.includes(id));
}
