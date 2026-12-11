import type { Season, TimePhase, Weather } from "../ambience";

// 12/9 요트 2차 「먼바다」 전용 물고기 40종 표 (순수 데이터 — 12/10 게임에 연결: lib/forage/catalog가 이 표로 Species를 만들고(where "opensea"),
// 확률·평균 값은 lib/yacht/openSeaFish, 낚기(직접·자동)는 lib/forage/openSea). 이 파일은 아무것도 가져오지 않는다 (catalog ↔ yacht 순환을 피한다).
// 표·그림 시안: ~/Desktop/목요일작업/요트시안/먼바다물고기 (표.md · 아이콘 시트). 아이콘 그림은 game/sprites/openSeaFishIcons.ts (id가 같다).
// 묶음: 일반 16 (어느 어장이나) · 큰 어군 전용 10 · 시간·계절·날씨 10 · 전설 4. id·값을 바꾸면 이미 잡은 도감·가방·순위가 어긋나니 뒤에만 붙인다.

/** 묶음 */
export type OpenSeaGroup = "common" | "big" | "cond" | "legend";
export const OPEN_SEA_GROUP_LABEL: Record<OpenSeaGroup, string> = { common: "일반", big: "큰 어군 전용", cond: "시간·계절·날씨", legend: "전설" };

export type OpenSeaFish = {
  id: string;
  name: string;
  rarity: 1 | 2 | 3 | 4 | 5;
  /** NPC가 사 주는 값 (1마리, 등급 전) */
  price: number;
  group: OpenSeaGroup;
  /** 큰 어군(금빛 물결) 위에서만 */
  bigOnly?: true;
  time?: readonly TimePhase[];
  weather?: readonly Weather[];
  season?: readonly Season[];
  size: readonly [number, number];
  desc: string;
};

const F = (
  id: string,
  name: string,
  rarity: OpenSeaFish["rarity"],
  price: number,
  group: OpenSeaGroup,
  size: readonly [number, number],
  desc: string,
  extra: Partial<Pick<OpenSeaFish, "bigOnly" | "time" | "weather" | "season">> = {},
): OpenSeaFish => ({ id, name, rarity, price, group, size, desc, ...extra });

export const OPEN_SEA_FISH: readonly OpenSeaFish[] = [
  // ── 일반 16 (어느 어장이나 · 언제나) ──
  F("os_skipjack", "가다랑어", 1, 4, "common", [40, 80], "줄무늬 출근복을 입고 떼로 몰려다닌다. 쉬는 법을 모른다. 멈추면 숨이 막힌다."),
  F("os_saury", "꽁치", 1, 3, "common", [25, 35], "가늘고 길고 늘 바쁘다. 통조림처럼 붙어 앉는 출근 버스의 달인."),
  F("os_anchovy", "단체 회식 멸치", 1, 3, "common", [6, 15], "늘 떼로 다닌다. 혼자 오면 아무도 못 알아본다."),
  F("os_flyingfish", "결재 라인 날치", 1, 4, "common", [20, 40], "가슴지느러미를 펴고 물 위를 난다. 결재 라인 두 칸쯤은 가볍게 건너뛴다."),
  F("os_spanishmack", "삼치", 1, 5, "common", [50, 100], "이빨이 날카롭다. 회의록 오타도 놓치지 않는다."),
  F("os_filefish", "쥐치", 1, 4, "common", [15, 30], "입이 작아 말수가 적다. 회의록엔 늘 「이견 없음」."),
  F("os_albacore", "날개다랑어", 2, 9, "common", [50, 100], "가슴지느러미가 길다. 회의 때 손을 제일 먼저 든다."),
  F("os_amberjack", "부시리", 2, 9, "common", [60, 120], "방어랑 헷갈리면 서운해한다. 사내 동명이인의 설움."),
  F("os_mahi", "만새기", 2, 8, "common", [60, 120], "이마가 툭 튀어나왔다. 기획안을 들이밀 때의 자세. 물 밖에선 금빛이 초록으로 바뀐다."),
  F("os_scorpion", "쏨뱅이", 2, 8, "common", [15, 30], "등지느러미에 가시가 많다. 피드백마다 가시가 박혀 있다."),
  F("os_redrock", "열기", 2, 9, "common", [15, 30], "불그스름한 볼락의 사촌. 명절에만 연락하는 사이."),
  F("os_tilefish", "옥돔", 2, 10, "common", [30, 50], "머리가 네모나다. 네모난 모니터를 너무 오래 봤다. 옛날엔 임금님께 올렸다."),
  F("os_yellowfin", "황다랑어", 3, 20, "common", [80, 180], "지느러미 끝이 샛노랗다. 보고서에 그은 형광펜 밑줄 같다."),
  F("os_grouper", "능성어", 3, 21, "common", [40, 90], "바위 아래 칸막이 자리를 지킨다. 자리 이동 공지에 제일 늦게 움직인다."),
  F("os_redgrouper", "붉바리", 3, 22, "common", [30, 60], "온몸이 붉은 점박이. 빨간 펜 첨삭을 온몸으로 받아 냈다."),
  F("os_swordfish", "칼퇴 황새치", 4, 46, "common", [150, 300], "칼 같은 주둥이로 여섯 시 정각을 가른다. 아무도 붙잡지 못한다."),

  // ── 큰 어군 전용 10 (금빛 물결 위에서만) ──
  F("os_chubmack", "망치고등어", 2, 8, "big", [25, 45], "등에 망치 자국 같은 무늬. 고등어 팀으로 옮겨 온 경력직.", { bigOnly: true }),
  F("os_bullet", "물치다랑어", 2, 9, "big", [30, 50], "작지만 다랑어 집안. 회식 자리에서 제일 먼저 잔을 든다.", { bigOnly: true }),
  F("os_runner", "무지개 동갈방어", 2, 9, "big", [50, 100], "옆구리에 파랑·노랑 두 줄. 사내 운동회 계주 대표.", { bigOnly: true }),
  F("os_bigeye", "눈다랑어", 3, 21, "big", [100, 200], "눈이 접시만 하다. 마감 전날 밤의 눈.", { bigOnly: true }),
  F("os_greateramber", "잿방어", 3, 22, "big", [80, 170], "방어 집안 맏형. 회식 상석 다툼에서 진 적이 없다.", { bigOnly: true }),
  F("os_wahoo", "꼬치삼치", 3, 20, "big", [100, 200], "바다에서 손꼽히게 빠르다. 결재 올리자마자 반려되는 속도.", { bigOnly: true }),
  F("os_cobia", "날쌔기", 3, 21, "big", [80, 160], "상어인 척 큰 물고기 뒤를 따라다닌다. 팀장 뒤의 대리처럼.", { bigOnly: true }),
  F("os_bluefin", "연봉협상 참다랑어", 4, 48, "big", [150, 300], "먼바다의 VIP. 경매장에서 사장님 법인카드가 떨린다.", { bigOnly: true }),
  F("os_sailfish", "돛새치", 4, 46, "big", [150, 300], "등지느러미를 돛처럼 활짝 편다. 발표 자료를 펼칠 때처럼.", { bigOnly: true }),
  F("os_marlin", "청새치", 4, 47, "big", [200, 400], "먼바다 단골의 자랑. 낚으면 갑판에 박제를 걸고 싶어진다.", { bigOnly: true }),

  // ── 시간·계절·날씨 10 ──
  F("os_squid", "밤샘 오징어", 1, 4, "cond", [20, 35], "불빛만 보면 모여든다. 야근 층 형광등 아래 우리처럼.", { time: ["night"] }),
  F("os_sandeel", "까나리", 1, 3, "cond", [10, 20], "봄 바다에 은빛 국수처럼 흩어진다. 액젓 팀 신입.", { season: ["spring"], time: ["dawn", "day"] }),
  F("os_pollock", "직급 명태", 2, 9, "cond", [40, 70], "얼리면 동태, 말리면 황태, 바짝 말리면 북어. 계절마다 직급이 바뀐다.", { season: ["winter"] }),
  F("os_cod", "대구", 2, 10, "cond", [50, 100], "입이 몸의 반이다. 연말 정산 날에만 크게 웃는다.", { season: ["winter", "autumn"], time: ["dawn", "day"] }),
  F("os_mola", "개복치", 2, 9, "cond", [100, 250], "맑은 날 물 위에 옆으로 누워 볕을 쬔다. 단톡방 알림에도 놀라 기절한다.", { season: ["summer"], weather: ["clear"], time: ["day"] }),
  F("os_monkfish", "회식 아귀", 3, 18, "cond", [40, 100], "머리에 달린 등불로 손님을 부른다. 2차 가자는 말을 거절하지 못한다.", { time: ["night"], weather: ["fog", "cloudy"] }),
  F("os_snowcrab", "대게", 3, 22, "cond", [20, 40], "다리가 대나무 마디처럼 곧다. 연말에 제일 바쁘다.", { season: ["winter"] }),
  F("os_hanchi", "한치", 3, 20, "cond", [20, 40], "다리가 한 치밖에 안 된다. 한 치 앞도 모르는 연말 인사처럼.", { season: ["summer"], time: ["night"] }),
  F("os_manta", "만타가오리", 4, 45, "cond", [300, 600], "날개를 펴면 회의실 테이블만 하다. 해 질 녘 퇴근길처럼 우아하게 날아간다.", { season: ["summer", "autumn"], time: ["dusk"] }),
  F("os_hammerhead", "귀상어", 4, 46, "cond", [200, 400], "머리가 망치 모양. 비 오는 날 회의실 화이트보드 지우개처럼 돌아다닌다.", { weather: ["rain"] }),

  // ── 전설 4 ──
  F("os_goldmarlin", "황금 청새치", 5, 140, "legend", [300, 500], "전설. 맑은 날 해 질 녘 큰 어군에서만. 온몸이 금빛이라 박제로도 걸려 있다.", { bigOnly: true, time: ["dusk"], weather: ["clear"] }),
  F("os_whaleshark", "대표님 고래상어", 5, 130, "legend", [800, 1200], "전설. 여름 한낮 큰 어군 아래를 지나간다. 이렇게 큰데 플랑크톤만 먹는 순한 대표님.", { bigOnly: true, season: ["summer"], time: ["day"] }),
  F("os_giantsquid", "대왕오징어", 5, 120, "legend", [500, 1000], "전설. 비 오는 밤에만 떠오른다. 눈이 접시만 하다. 심야 회의에만 들어온다.", { time: ["night"], weather: ["rain"] }),
  F("os_oarfish", "용궁 산갈치", 5, 120, "legend", [300, 800], "전설. 눈 오는 새벽, 붉은 볏을 세운 은빛 리본이 끝없이 이어진다. 줄자가 세 개 필요하다.", { time: ["dawn"], weather: ["snow"] }),
];
/** 먼바다 물고기 id (카탈로그 차례) */
export const OPEN_SEA_FISH_IDS: readonly string[] = OPEN_SEA_FISH.map((f) => f.id);
const GROUP_OF = new Map(OPEN_SEA_FISH.map((f) => [f.id, f.group]));
/** 먼바다 물고기의 묶음 (아니면 null) */
export const openSeaGroupOf = (id: string): OpenSeaGroup | null => GROUP_OF.get(id) ?? null;
