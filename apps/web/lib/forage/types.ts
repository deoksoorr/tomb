import type { TodoTick } from "../retain";
import type { FishWater, WorkZoneId } from "@tomb/protocol";
import type { TimePhase } from "../ambience";
import type { Me } from "../types";
import type { DexCat, DexMap, DexTier, FishGrade, LifeCat, NodeKind, NpcId } from "./catalog";
import type { NodeUrgent } from "./rules";

// 낚시·채집·도감 API 계약 (서버 ↔ UI)

/**
 * 도감 한 칸: 잡은 수, 가장 큰 크기(cm×10, 크기 없는 것은 0), 처음 잡은 날(KST YYYYMMDD).
 * 별자리 칸은 n = 완성한 횟수, pf = 그중 완벽으로만 이은 횟수 (한 번이라도 있을 때만)
 */
export type DexEntry = { n: number; max: number; first: string; pf?: number };

/** 오늘(게임 날짜, 새벽 5시 경계) 잡은·캔 수. auto = 그중 자동 낚시로 낚은 수 (fish에도 들어 있다). 11/19부터 한도 없이 보여 주기만 */
/** 그날 기록. auto = 자동 낚시로 낚은 수, 11/30 autoG = 자동 채집(일터)으로 캔 수 (채집 수 gather·채집 미션에는 넣지 않는다) */
export type LifeDay = { fish: number; gather: number; auto: number; autoG: number };

export type ForageState = {
  /** 가방의 물고기·채집물 (가방 칸 id → 개수). 11/22 직접 낚은 대물·월척은 `${종}~1`·`${종}~2` 칸 (catalog bagIdOf·bagSpecies) */
  bag: Record<string, number>;
  /** 12/10 이 계정의 가방 한도 (상점 가방 확장 — 500·650·800·950). 옛 서버 응답엔 없다 (없으면 catalog BAG_MAX) */
  bagMax?: number;
  dex: Record<string, DexEntry>;
  /** 예전 단계 보상으로 받은 기록 (`${cat}:${tier}` → 받은 날). 11/14부터 새로 생기지 않는다 (옛 화면 호환·정산 근거) */
  claims: Record<string, string>;
  /** 받은 칭호 */
  titles: string[];
  /** 종마다 처음 등록 보상: 칸별 받을 보상(예전 한도·꽉 찬 지갑으로 쌓인 것)과 받은 보상 */
  reward: DexRewardState;
  today: LifeDay;
  /**
   * 지금 나에게 피어 있는 채집 지점 id와 다음에 다시 피는 시각.
   * seed = 11/16 내 채집 지점 씨앗 (lib/forage/rules rollNodeIds — 화면이 다음 창 지점을 서버에 묻지 않고 계산한다). 옛 서버 응답엔 없다.
   * ev = 11/22 서버가 이 목록을 만들 때 본 진행 중인 긴급 의뢰 (그 종류 지점은 5분마다 모두 — rules nodeBloomRule). 없으면 없음
   */
  nodes: { ids: string[]; refreshAt: number; seed?: string; ev?: NodeUrgent };
};

/** 도감 보상 (칸별). got = 이 칸에서 지금까지 받은 포인트 (예전 단계 보상 포함), pending = 아직 못 받은 것 */
export type DexRewardState = { pending: Partial<Record<DexCat, number>>; got: Partial<Record<DexCat, number>> };

/**
 * 이번에 도감에 처음 등록해서 받은 보상 (등록 응답에 실린다). points = 이번 등록 보상 합, earned = 그중 바로 지갑에 들어간 것,
 * pending = 지갑이 꽉 차 받을 도감 보상으로 쌓인 것 (11/19 하루 한도 없음 — 거의 늘 0), titles = 새로 붙은 칭호. me = 지갑이 바뀌었을 때 내 정보
 */
export type DexGain = { points: number; earned: number; pending: number; titles: string[]; me?: Me; badges?: DexMapBadgeGain[] };
/** 11/26 이번에 받은 맵 도감 완성 배지 (points = 지갑에 들어간 완성 보상 — earned에도 들어 있다) */
export type DexMapBadgeGain = { map: DexMap; name: string; points: number };

export type CatchResult = {
  id: string;
  /** cm×10 (크기 없는 것은 0) */
  size: number;
  /** 가방이 가득 차서 못 넣었으면 false (도감에는 등록된다) */
  kept: boolean;
  /** 처음 잡아 도감에 새로 등록 */
  isNew: boolean;
  /** 가장 큰 기록을 새로 세움 */
  record: boolean;
  /** 11/22 크기 등급 (직접 낚은 대물 1·월척 2만 — 보통·자동 낚시·채집은 없다). id는 늘 종 id */
  grade?: FishGrade;
};

/**
 * 물에 빠진 꾸미기 (아주 드물게 물고기 대신). id = 꾸미기 아이템 id. 11/28 기간제: days = 받은 기간(일), ext = 기간제로 가지고 있던 것이라 기간이 더해졌다.
 * kept=false면 이미 모두 영구로 가지고 있어서 instead(물고기 id)를 대신 가방에 넣었다 (그때 id·name은 빈 문자열일 수 있다)
 */
export type SunkenCatch = { id: string; name: string; kept: boolean; instead?: string; days?: number; ext?: true };

/** 자동 낚시 상태 (켜져 있을 때) */
export type AutoFishStatus = {
  spot: string;
  water: FishWater;
  startedAt: number;
  /** 이 시각이 지나면 더 낚지 않는다. 11/22 6시간 제한을 없애 바닷가 물때로 끝나는 세션만 시각, 아니면 null (끝 없음) */
  endsAt: number | null;
  /** 다음 찌 올리기까지 남은 접속 시간 (ms). 세션이 끝났으면 null */
  nextInMs: number | null;
  /** 11/27 다음에 걸리는 찌까지 남은 접속 시간 (ms — 화면이 그때 정산을 불러 바로 반영). 멀거나 끝났으면 null */
  hitInMs?: number | null;
  /** 오늘 자동으로 낚은 수 (11/19 하루 한도 없음) */
  today: number;
  /** 11/27 내 좌대(입장권) 세션이면 좌대 번호 · 찌 올리는 간격 ms */
  raft?: number;
  every?: number;
  /** 12/9 그 좌대 세션이 바닷가 양식장 좌대 (raft = 양식장 칸 번호) */
  farm?: true;
  /** 11/30 자동 채집(일터 자리) 세션이면 그 일터 (today = 오늘 자동 채집으로 캔 수) */
  work?: WorkZoneId;
  /** 12/11 먼바다 어군 위에서 켠 세션 (1 어군 · 2 지금 큰 어군 구간 — lib/forage/openSea). 낚시 창 자리 줄·칩 이름 */
  os?: 1 | 2;
};

/** 11/27 자동 낚시로 건진 좌대 전용 코디 (tier = 7일·30일·영구) */
export type RaftGearCatch = { id: string; name: string; tier: "d7" | "d30" | "perm"; /** 12/9 양식장 전용 코디 */ farm?: true };

/** 자동 낚시 켜기·정산·끄기 응답. items = 이번에 새로 받은 것 (크기는 내 도감 최대 기록에 반영해 record가 설 수 있다. 최대어 순위에는 넣지 않는다) */
export type AutoFishResponse = {
  auto: AutoFishStatus | null;
  items: CatchResult[];
  /** 찌를 올렸지만 놓친 수 (11/19 시도마다 AUTO_CATCH_CHANCE로 걸린다) */
  missed: number;
  /** 이번에 건진 물에 빠진 꾸미기 (items와 따로, 낚은 수에는 같이 센다) */
  gear: SunkenCatch[];
  /** 11/19 가방(물고기·채집물 합 BAG_MAX)이 가득 차서 이번에 쉰 시도가 있었으면 true */
  full?: boolean;
  /** 세션이 끝난 까닭 (끄기·시간 다 됨·11/16 물이 빠짐). 켜져 있으면 없음 */
  /** 11/22 시간 제한이 없어져 "time"(예전 6시간)은 더 나오지 않는다 */
  ended?: "stop" | "tide" | "raft" | "full";
  /** 11/27 이번에 건진 좌대 전용 코디 (내 좌대 자동 낚시만) */
  raftGear?: RaftGearCatch[];
  /** 이번 정산으로 도감에 처음 등록한 보상 */
  dex?: DexGain;
  state: ForageState;
};

export type CastResponse = {
  ticket: string;
  /** 찌를 던지고 입질까지 (ms) */
  biteInMs: number;
  /** 손맛 1~5 (줄다리기 세기) */
  power: number;
  /** 줄다리기 최소 시간 (ms, 클라이언트 감기 속도 기준) */
  reelMs: number;
  hookMs: number;
};

/** gear가 있으면 물고기 대신 꾸미기를 건졌다 (다 가졌으면 result에 대신 받은 물고기) */
export type ReelResponse = { result: CatchResult | null; gear?: SunkenCatch; dex?: DexGain; state: ForageState; todo?: TodoTick };

export type GatherStartResponse =
  | { ticket: string; mode: "gauge"; kind: Exclude<NodeKind, "bug">; durationMs: number }
  | { ticket: string; mode: "bugs"; kind: "bug"; seed: number; timeLimitSec: number; night: boolean; phase?: TimePhase };

/** points = 곤충 채집으로 받은 포인트 (곤충 채집 판만) */
export type GatherFinishResponse = { items: CatchResult[]; state: ForageState; message?: string; dex?: DexGain; points?: number; todo?: TodoTick };

export type SellResponse = {
  /** 실제로 판 것 (id → 개수) */
  sold: Record<string, number>;
  earned: number;
  /** 지갑이 꽉 차 덜 팔았으면 true (11/19 하루 한도 없음). 못 판 것은 가방에 그대로 */
  capped: boolean;
  state: ForageState;
  me: Me;
};

/** 예전 단계 보상 받기 응답 (지금은 409로 거절해 쓰이지 않는다) */
export type DexClaimResponse = { earned: number; title: string | null; state: ForageState; me: Me };

/** [도감 보상 받기]: earned = 이번에 받은 것, left = 지갑이 꽉 차 그 칸에 남은 받을 보상 */
export type DexPayResponse = { earned: number; left: number; state: ForageState; me: Me };

export type PublicDex = {
  accountId: string;
  name: string | null;
  dex: Record<string, DexEntry>;
  titles: string[];
};

export type { DexCat, DexTier, LifeCat, NpcId };
