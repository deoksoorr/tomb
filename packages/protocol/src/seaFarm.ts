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

// 12/9 마리나와 함께 맵을 아래로 넓히며 남쪽(먼바다)으로 184 이사 — 물가에서 헤엄 약 10초 (예전 약 5초). 옛 자리 id는 seaFarmCanonSpot이 새 id로
// 12/10 운영자 「좌대 데크 간격도 좀 넓혀 줘, 너무 좁다」 → 1배 도트 그대로 칸을 넓혔다 (366×156 → 402×192). 동쪽 끝(맵 끝)·관리 마루·오두막 자리는 그대로,
//  가두리 78×42 → 90×60 · 좌대 발판 28 → 36 폭. 낚시 자리 사이 가로 88 → 100 · 세로(위 줄 → 아래 줄) 54 → 72
//  — 위 줄 찌(의자에서 아래로 24)와 아래 줄 사람 머리 위 말풍선·이름표가 안 겹친다. 서쪽으로 36 · 남쪽으로 36 넓어졌다
export const SEA_FARM_X0 = 1356;
export const SEA_FARM_Y0 = 874;
/** 이사 전 양식장 위 끝 (옛 낚시 자리 id·옛 자리에 서 있던 사람 옮기기에만 쓴다) */
export const SEA_FARM_OLD_Y0 = 690;
export const SEA_FARM_W = 402;
export const SEA_FARM_H = 192;

type Box = { x0: number; x1: number; y0: number; y1: number };
type Rect = { x: number; y: number; w: number; h: number };

/** 가두리 칸 안쪽 물 크기 (12/10 78×42 → 90×60) · 세로 테 폭 */
const PEN_W = 90;
const PEN_H = 60;
/** 세로 테 폭 */
export const SEA_FARM_FRAME_W = 10;
/** 판 칸 (그림 좌표, 끝 포함): 북쪽 부잔교 · 가운데 판 · 아래 판 · 세로 테 왼쪽 x · 관리 마루. 가두리 판 서쪽 12px은 물 (부표 자리) */
export const SEA_FARM_FRAME_X = [12, 12 + (PEN_W + 10), 12 + (PEN_W + 10) * 2, 12 + (PEN_W + 10) * 3] as const; // 12·112·212·312
export const SEA_FARM_WALK = { x0: 12, x1: SEA_FARM_FRAME_X[3] + SEA_FARM_FRAME_W - 1, y0: 32, y1: 47 } as const; // x1 321
export const SEA_FARM_MID = { y0: 48 + PEN_H, y1: 48 + PEN_H + 11 } as const; // 108~119
export const SEA_FARM_BOT = { y0: SEA_FARM_MID.y1 + 1 + PEN_H, y1: SEA_FARM_MID.y1 + PEN_H + 8 } as const; // 180~187
/** 관리 마루 (76×114 — 폭·오두막은 그대로, 남쪽 끝은 가운데 판 남쪽 끝에 맞춘다) */
export const SEA_FARM_PLAT = { x0: SEA_FARM_WALK.x1 + 1, x1: SEA_FARM_WALK.x1 + 76, y0: 6, y1: SEA_FARM_MID.y1 } as const; // 322~397
/** 가두리 칸 안쪽 물 (번호 1~6: 위 줄 1·2·3, 아래 줄 4·5·6) */
const penBox = (n: number): Box & { n: number } => {
  const col = (n - 1) % 3;
  const y0 = n <= 3 ? SEA_FARM_WALK.y1 + 1 : SEA_FARM_MID.y1 + 1;
  const x0 = SEA_FARM_FRAME_X[col] + SEA_FARM_FRAME_W;
  return { n, x0, x1: x0 + PEN_W - 1, y0, y1: y0 + PEN_H - 1 };
};
export const SEA_FARM_PENS: readonly (Box & { n: number })[] = [1, 2, 3, 4, 5, 6].map(penBox);
/** 좌대 발판 (칸 북쪽 가운데에서 그물 쪽으로 내민 판): 반폭 · 깊이 (12/10 28 → 36 폭) */
export const SEA_FARM_DECK_HALF = 18;
export const SEA_FARM_DECK_D = 16;
/** 좌대 발판 (그림 좌표, 끝 포함) */
export const seaFarmPenDeck = (p: Box): Box => {
  const cx = (p.x0 + p.x1 + 1) / 2;
  return { x0: cx - SEA_FARM_DECK_HALF, x1: cx + SEA_FARM_DECK_HALF - 1, y0: p.y0, y1: p.y0 + SEA_FARM_DECK_D - 1 };
};
/** 사다리 (부잔교 북쪽 가장자리 — 헤엄쳐 와서 오른다) 가운데 x (그림 좌표) */
// 12/10 판을 넓히며 사다리를 칸 사이로 (1·2번 칸 사이 · 2·3번 칸 사이 — 세로 테 바로 동쪽). 사다리 기둥·깃발을 키워서
//  의자 바로 위(예전 1512·1640 = 2·3번 의자 위)면 앉은 사람 이름표·말풍선과 겹친다 → 의자 이름표(8자 약 42px) 사이 빈 곳 (월드 1484·1584)
export const SEA_FARM_LADDERS_X = [SEA_FARM_FRAME_X[1] + 16, SEA_FARM_FRAME_X[2] + 16] as const; // 128 · 228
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

/**
 * 양식장 좌대 낚시 자리 (자리마다 하나 — 바다 물, 아래를 본다).
 * 12/9 이사하며 id를 좌표("f_x_y")에서 칸 번호("f_farm1"~"f_farm6")로 — 다시 옮겨도 id가 그대로다 (다른 낚시 자리와 겹치지 않는다 — sea.test).
 * 서버 좌석 id도 같은 값 ("f_" 접두어 — 화면 Foraging이 낚시 자리로 알아본다)
 */
export const seaFarmSpotId = (n: number): string => `f_farm${n}`;
export const SEA_FARM_SPOTS: readonly FishingSpot[] = SEA_FARM_PENS.map((p) => {
  const s = seaFarmSeat(p.n)!;
  return { id: seaFarmSpotId(p.n), water: "sea", x: s.x, y: s.y, facing: DIR.down };
});
// ── 12/9 이사 전 (위 끝 y 690) 옛 양식장 — 그때 판 그대로 (12/10 넓히기 전 366×156 · 가두리 78×42 · 발판 28). 옛 기록 이어 받기에만 쓴다 ──
const OLD_X0 = 1392;
const OLD_PEN_W = 78;
const OLD_PEN_H = 42;
/** 옛 판 칸 (그림 좌표): 북쪽 부잔교 · 가운데 판 · 아래 판 · 세로 테 넷 · 관리 마루 · 발판 여섯 */
const OLD_FLOORS: readonly Box[] = [
  { x0: 12, x1: 285, y0: 32, y1: 47 },
  { x0: 12, x1: 285, y0: 90, y1: 101 },
  { x0: 12, x1: 285, y0: 144, y1: 151 },
  ...[12, 100, 188, 276].map((fx) => ({ x0: fx, x1: fx + 9, y0: 47, y1: 144 })),
  { x0: 286, x1: 361, y0: 6, y1: 101 },
  ...[61, 149, 237].flatMap((cx) => [48, 102].map((y0) => ({ x0: cx - 14, x1: cx + 13, y0, y1: y0 + 15 }))),
];
/**
 * 12/9 이사 전 자리 id (좌표 "f_x_y" — 실서버에 남은 자동 낚시 세션·접속 기록·옛 화면이 보낸다) → 좌대 번호.
 * 옛 의자 자리 = 옛 발판 가운데, 옛 위 끝(SEA_FARM_OLD_Y0)에서 발판 위 끝 + 11 (12/10 판을 넓혀도 옛 id는 그대로)
 */
export const SEA_FARM_LEGACY_SPOTS: ReadonlyMap<string, number> = new Map(
  [1, 2, 3, 4, 5, 6].map((n): [string, number] => [`f_${OLD_X0 + [61, 149, 237][(n - 1) % 3]}_${SEA_FARM_OLD_Y0 + (n <= 3 ? 48 : 102) + 11}`, n]),
);
const farmSpotN = new Map<string, number>([...SEA_FARM_SPOTS.map((s, i): [string, number] => [s.id, SEA_FARM_PENS[i].n]), ...SEA_FARM_LEGACY_SPOTS]);
/** 양식장 낚시 자리 id(옛 좌표 id 포함) → 좌대 번호 (양식장 자리가 아니면 null) */
export const seaFarmOfSpot = (spotId: string): number | null => farmSpotN.get(spotId) ?? null;
/** 옛 양식장 자리 id면 새 id로, 아니면 그대로 (자동 낚시 세션·API 입력을 새 id로 맞춘다) */
export function seaFarmCanonSpot(spotId: string): string {
  const n = SEA_FARM_LEGACY_SPOTS.get(spotId);
  return n === undefined ? spotId : seaFarmSpotId(n);
}
/** 가두리 줄 안 세로 거리: 발판 깊이까지는 그대로 (의자 자리 = 발판 위 끝 + 11), 그 아래 물만 늘린 만큼 */
const penOff = (d: number) => (d < SEA_FARM_DECK_D ? d : SEA_FARM_DECK_D + ((d - SEA_FARM_DECK_D) * (PEN_H - SEA_FARM_DECK_D)) / (OLD_PEN_H - SEA_FARM_DECK_D));
/** 옛 판 그림 좌표 → 지금 판 그림 좌표 (세로 테·판은 그대로 두고 가두리 칸만 늘린 만큼 — 같은 칸·같은 판 위 같은 자리) */
function oldToNow(lx: number, ly: number): { lx: number; ly: number } {
  let nx = lx;
  if (lx >= 286) nx = lx - 286 + SEA_FARM_PLAT.x0;
  else if (lx >= 12) {
    const k = Math.min(2, Math.floor((lx - 12) / 88));
    const u = lx - 12 - 88 * k;
    nx = SEA_FARM_FRAME_X[k] + (u < 10 ? u : u >= 88 ? u - 88 + 100 : 10 + ((u - 10) * PEN_W) / OLD_PEN_W);
  }
  let ny = ly;
  if (lx >= 286) ny = ly <= 47 ? ly : 48 + ((ly - 48) * (SEA_FARM_PLAT.y1 - 47)) / (101 - 47);
  else if (ly >= 144) ny = ly - 144 + SEA_FARM_BOT.y0;
  else if (ly >= 102) ny = SEA_FARM_MID.y1 + 1 + penOff(ly - 102);
  else if (ly >= 90) ny = ly - 90 + SEA_FARM_MID.y0;
  else if (ly >= 48) ny = 48 + penOff(ly - 48);
  return { lx: Math.round(nx), ly: Math.round(ny) };
}
/**
 * 12/9 이사 전 양식장 판 위에 있던 자리 → 지금 양식장의 같은 자리 (실시간 서버가 되살린 사람·새로고침 기록). 옛 양식장 밖이면 null.
 * 옛 자리는 이제 빈 물이라, 그대로 두면 판 위에 서 있던 사람이 물에 빠진다. 옮긴 자리가 판이 아니면(가장자리 반올림) 첫 사다리 위 부잔교로
 */
export function seaFarmMovedPos(x: number, y: number): { x: number; y: number } | null {
  const lx = x - OLD_X0;
  const ly = y - SEA_FARM_OLD_Y0;
  if (lx < -1 || ly < -1 || lx > 367 || ly > 157) return null;
  if (!OLD_FLOORS.some((b) => lx >= b.x0 - 1 && lx <= b.x1 + 1 && ly >= b.y0 - 1 && ly <= b.y1 + 1)) return null;
  const n = oldToNow(Math.max(0, lx), Math.max(0, ly));
  const to = { x: SEA_FARM_X0 + n.lx, y: SEA_FARM_Y0 + n.ly };
  return onSeaFarmDeck(to.x, to.y) ? to : { ...SEA_FARM_LADDERS[0].top };
}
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
