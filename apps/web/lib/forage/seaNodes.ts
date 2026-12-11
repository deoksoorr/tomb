import type { GatherNode, NodeKind, Where } from "./catalog";

// 11/16 사용자 "곤충 채집·채집이 너무 적어요" → 달물결 포구에도 갯벌 구멍(SEA_GATHER_NODES) 말고 뭍 채집 지점을 더해요.
// 11/26 도감 확장: 아래 기존 21곳은 마을 종 + 바닷가 전용 곳(also — 모래 언덕 dune·백사장 beach·갯바위 searock)을 같이 뽑고,
// 새 16곳은 바닷가 전용 종만 뽑아요 (where가 바닷가 곳, also 없음). id 규칙은 그대로라 캔 기록·티켓이 안 깨져요.
// 예전에 빌린 곳:
//  - 별장 풀밭·정원 = 풀밭(meadow), 동쪽 소나무 풀밭 = 숲(forest), 모래 언덕(갯그령) 곤충 = 풀밭(meadow)
//  - 백사장 모래 파 보기 = 호숫가(lakeside) 발굴품 (병뚜껑·유리구슬·부치지 못한 편지 …) — 늘 마른 모래라 물때와 상관없어요
//  - 갯바위 둘레 조약돌·광석 = 언덕(hill) 광석 — 만조 물가(TIDE_HIGH_Y 538)보다 뭍 쪽이라 물에 잠기지 않아요
//  - 갯벌 구멍(clam)을 넷 더 (그림은 지점 그림만 — 물이 빠졌을 때만 캐요, protocol seaDigOpen)
// 서 있을 수 있고 정류장에서 걸어서 닿는지·자리·별장 터·데크·서로와 떨어졌는지는 lib/forage/gatherBoost.test가 봐요.
// game/sea/* 는 고치지 않아요 (Foraging이 map "sea" 지점을 그대로 그려요).

/** id = s + 종류 첫 글자 + 좌표 (갯벌 구멍 sc… 와 같은 규칙, 마을·캠핑장 id와 겹치지 않아요) */
/** 12/9 자리를 옮긴 지점은 옛 id를 그대로 (at — 캔 기록·티켓이 안 깨진다) */
const seaNode = (kind: NodeKind, where: Where, x: number, y: number, also?: Where, at?: { x: number; y: number }): GatherNode => ({
  id: `s${kind[0]}${at?.x ?? x}_${at?.y ?? y}`,
  kind,
  where,
  x,
  y,
  map: "sea",
  ...(also ? { also } : {}),
});

export const SEA_LAND_NODES: readonly GatherNode[] = [
  // 곤충 수풀 (8): 별장 사이 풀밭 넷 · 동쪽 소나무 풀밭 둘 · 서쪽 풀밭 · 서쪽·동쪽 모래 언덕(야자수 발치)
  seaNode("bug", "meadow", 416, 150, "dune"),
  seaNode("bug", "meadow", 560, 262, "dune"),
  seaNode("bug", "meadow", 1196, 140, "dune"),
  seaNode("bug", "meadow", 60, 204, "dune"), // 11/19 7번 터가 생겨 서쪽 끝으로
  seaNode("bug", "forest", 1300, 230, "dune"),
  seaNode("bug", "forest", 1560, 250, "dune"),
  seaNode("bug", "meadow", 90, 436, "dune"),
  seaNode("bug", "meadow", 1716, 450, "dune"),
  // 약초 (5): 별장 정원(정원 벤치 둘레) · 부동산 옆 · 해먹 야자수 아래 · 동쪽 소나무 풀밭
  seaNode("herb", "meadow", 900, 212, "dune"),
  seaNode("herb", "meadow", 1180, 236, "dune"),
  seaNode("herb", "meadow", 796, 240, "dune"),
  seaNode("herb", "meadow", 380, 352, "dune"),
  seaNode("herb", "forest", 1700, 290, "dune"), // 11/19 11번 터가 생겨 아래로
  // 모래 파 보기 (4): 선베드 줄을 비킨 백사장
  seaNode("dig", "lakeside", 714, 392, "beach"),
  seaNode("dig", "lakeside", 1044, 350, "beach"),
  seaNode("dig", "lakeside", 1350, 470, "beach"),
  seaNode("dig", "lakeside", 324, 482, "beach"),
  // 갯바위 광석 (4): 별장 언덕 아래 바위 · 방파제 쪽 바위 곶 · 동쪽 갯바위 · 서쪽 바위 해안 (모두 바위 위쪽 마른 자리)
  seaNode("ore", "hill", 186, 496, "searock", { x: 250, y: 494 }), // 12/9 달물결 마리나 입구 판에 걸려 서쪽으로 (id는 예전 자리 그대로)
  seaNode("ore", "hill", 1318, 494, "searock"),
  seaNode("ore", "hill", 1560, 496, "searock"),
  seaNode("ore", "hill", 70, 506, "searock"),
  // 갯벌 구멍 (4 더): 물이 빠진 동안 내내 드러나는 줄 (y < 593)
  seaNode("clam", "flat", 746, 548),
  seaNode("clam", "flat", 560, 590),
  seaNode("clam", "flat", 596, 534),
  seaNode("clam", "flat", 1210, 582),
  // 11/26 도감 확장: 바닷가 전용 종만 뽑는 새 지점 (16). 모두 만조 물가(y 538 + 10)보다 뭍 쪽이라 물때와 상관없이 캐요
  // 곤충 (4): 서쪽·동쪽 끝 모래 언덕 · 해변 모닥불 남동쪽 모래 · 방파제 서쪽 바위 웅덩이 뭍 쪽 가
  seaNode("bug", "dune", 170, 380),
  seaNode("bug", "dune", 1690, 372),
  seaNode("bug", "dune", 1470, 470),
  seaNode("bug", "tidepool", 1378, 500), // 11/30 발굴 현장(workZones DIG_ZONE) 밖 방파제 서쪽 바위 곶 웅덩이 위로 (예전 1250,528)
  // 약초 (5): 갯바위 해초 셋 (서쪽 바위 해안 · 왼쪽 갯바위 동쪽 끝 · 방파제 너머 동쪽) · 바위 웅덩이 둘
  seaNode("herb", "searock", 130, 500),
  seaNode("herb", "searock", 480, 500),
  seaNode("herb", "searock", 1532, 500), // 11/30 해안 바위 채석장 판석 턱 밖 서쪽 갯바위로 (예전 1620,500)
  seaNode("herb", "tidepool", 1080, 512),
  seaNode("herb", "tidepool", 306, 512),
  // 광석 (4): 갯바위 둘 · 방파제 쪽 바위 곶 웅덩이 · 서쪽 끝 몽돌 해변
  seaNode("ore", "searock", 380, 500),
  seaNode("ore", "searock", 1500, 500),
  seaNode("ore", "tidepool", 1466, 500), // 11/30 발굴 현장 밖 방파제 동쪽 웅덩이 가로 (예전 1290,522)
  seaNode("ore", "beach", 40, 460),
  // 모래 파기 (3): 서쪽 백사장 · 해변 모닥불 북동쪽 · 피크닉 탁자 동쪽(부동산 아래)
  seaNode("dig", "beach", 250, 420),
  seaNode("dig", "beach", 1460, 372),
  seaNode("dig", "beach", 860, 360),
];
