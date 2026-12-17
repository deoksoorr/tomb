import {
  CAMP_FIRE_USE_RE,
  campFireUseId,
  type HomesZone,
  STAFF_TP_GAP_MS,
  STAFF_TP_NEAR_PX,
  newLookBucket,
  takeLookToken,
  type GoblinInfo,
  type LookBucket,
  type StaffTpDenyWhy,
  fireworkShowMs,
  CLOSE,
  DIR,
  GOBLIN_GRANT_TTL_SEC,
  MAX_MESSAGE_BYTES,
  SEAT_SERVER_RADIUS,
  SNAPSHOT_MAX_ENTRIES,
  SPAWN,
  STATE,
  decodeMove,
  encodeEvent,
  encodeSnapshot,
  maskChat,
  matchWhisperTarget,
  nameKey,
  WHO_ON_INTERVAL_MS,
  newChatBucket,
  takeChatToken,
  isSquirrelRainChat,
  squirrelRainReady,
  squirrelRainLeftMs,
  type ChatBucket,
  type ChatPlace,
  inMapBounds,
  isAwayMap,
  awayTag,
  mapAllowed,
  mapOf,
  mapHasSpotState,
  mapSpawn,
  parseC2S,
  seatSlotIn,
  spotKindOfState,
  spotSeatId,
  isIndoorSpot,
  isSeatMood,
  ridePetOfLook,
  lookWithPetFallback,
  boatSeatById,
  clampToArea,
  balloonBoarding,
  balloonSeatById,
  BALLOON_BOARD_GRACE_MS,
  USE_INTERVAL_MS,
  HUNT_ACT_INTERVAL_MS,
  hasDye,
  sameDye,
  staffGateBody,
  staffGateLook,
  mgrGateLook,
  isSproutUntil,
  sproutOn,
  isChampValue,
  isDexBadge,
  isAwayPlace,
  isBbqEffect,
  isDrunkState,
  bbqBig,
  drunkNoSea,
  bbqItem,
  isRideSpotKind,
  type DrunkState,
  BBQ_INTERVAL_MS,
  COOK_FX_INTERVAL_MS,
  COOK_SHARE_SEND_INTERVAL_MS,
  sanitizeCookFx,
  sameCookFx,
  type CookFx,
  SNOWMAN_BUILD_INTERVAL_MS,
  SNOW_ACT_INTERVAL_MS,
  SNOW_HOLD_INTERVAL_MS,
  parseSnowHold,
  SNOWBALL_HIT_INTERVAL_MS,
  SNOWBALL_HIT_SLACK,
  SNOWBALL_HIT_WINDOW_MS,
  SNOWBALL_KEEP,
  SNOWBALL_PER_MINUTE,
  SNOWBALL_RANGE_MAX,
  SNOWBALL_SERVER_INTERVAL_MS,
  SNOWBALL_START_SLACK,
  snowFightMap,
  snowFightState,
  snowSegDist,
  type SnowBall,
  type SnowHold,
  type SnowAct,
  type SnowmanDenyWhy,
  type BbqEffect,
  type AvatarDye,
  type AwayPlace,
  type C2S,
  type MapId,
  type AwayMapId,
  type MapCause,
  type DirId,
  type Grant,
  type MoveMsg,
  type PeerInfo,
  type PeerState,
  type SeatSlot,
  type S2C,
  type StateId,
  nameStyleOfLook,
  campRaftAt,
  campRaftExit,
  campRaftOfSpot,
  seaFarmCanonSpot,
  seaFarmExit,
  seaFarmMovedPos,
  seaFarmOfSpot,
  seaFarmPenAt,
  seaFarmSeat,
  onSeaFarmDeck,
  seaFarmRideBlocked,
  seaFarmRideExit,
  seaFarmSwimBlocked,
  seaFarmPushOut,
  seaFarmWalkFix,
  seaMarinaRideBlocked,
  seaBuoyInside,
  inYachtWet,
  yachtWetRect,
  YACHT_WET_SERVER_SLACK,
  PATROL_BERTH_N,
  PATROL_FLARE_COOL_MS,
  PATROL_JET_COOL_MS,
  YACHT_PATROL_DESIGN,
  patrolFlareFrom,
  patrolJetHitsBoat,
  patrolJetHitsPerson,
  patrolJetLand,
  patrolJetShot,
  type PatrolFxKind,
  type Sid,
  seaRideById,
  type RaftOutWhy,
  type ConnActExtra,
  type RideOffWhy,
  arenaWalk,
  clampToArenaField,
  ARENA_FENCE,
  inArenaFence,
  type ArenaResultBody,
  type ArenaResultReply,
  type ArenaStartBody,
  type ArenaStartResult,
  YACHT_BOARD_SERVER_R,
  YACHT_INVITE_MS,
  clampYachtDeck,
  marinaBerthAt,
  onYachtDeck,
  parseYachtSeatId,
  YACHT_HELM_SEAT,
  yachtBoardPoint,
  yachtFront,
  yachtSeatSlot,
  parseYachtFurnSeatId,
  yachtFurnSeatSlot,
  type PeerYacht,
  type YachtInvDeny,
  type YachtJoinDeny,
  type YachtOutWhy,
  YACHT_ASK_GAP_MS,
  YACHT_IDLE_FREE_MS,
  isYachtRel,
  decodeYachtRel,
  encodeYachtRel,
  encodeSchools,
  inOpenSea,
  yachtDockPose,
  yachtSailFishable,
  yachtToArt,
  yachtToWorld,
  type YachtDock,
  type YachtPose,
  type YachtSailDeny,
  type YachtSailMode,
} from "@tomb/protocol";
import { shareOfferOf, shareSpotOf, shareTargets } from "./share";
import { ChatRecent, type RecentChat } from "./chatRecent";
import { MoveBudget, RateLimiter, allocSid, dist, homesEvent, stepToward, type Point } from "./logic";
import { GoblinCore, type GoblinState } from "./goblin";
import { SnowStackYard, SnowmanYard } from "./snowmen";
import { CAMP_FIRE_INTERVAL_MS, CampFires, campFireLotFor } from "./campFire";
import { HomesCoalescer } from "./homesRelay";
import { RaftBoard } from "./rafts";
import { ActLog, rideChange, rideOf } from "./rideLog";
import { ARENA_JOIN_GAP_MS, ArenaHall, type ArenaPeer } from "./arena";
import { YachtDecks, type YachtDeck } from "./yachts";

/** 12/10 같은 바다(A안): 먼바다에 나간 사람이 모두 드는 방 (channel openZones — 배 id 대신 하나) */
const OPEN_ZONE = "open";

// 채널 하나의 상태 머신. ChannelDO는 소켓·스토리지·타이머만 이어 주고 판정은 전부 여기서 동기적으로 한다.
// Workers API를 쓰지 않으므로 Node에서 그대로 단위 테스트하고(channel.test.ts) 부하 테스트의 틱 벤치마크에도 쓴다.
// 접속자 위치·상태·좌석은 메모리에 두고, 영구 저장은 재연결 유예 예약과 "접속자 스냅샷"(liveRecords), 맵별 최근 채팅(chatSnapshot)이다.
// 스냅샷은 실시간 서버 재배포(DO 재시작)로 소켓이 모두 끊겨도 같은 sid·좌석으로 돌아오게 하는 용도라
// 좌석·입퇴장은 곧바로, 위치만 바뀐 것은 드물게 저장한다(저장 시점은 DO가 정한다: liveChanged).

/** 소켓 attachment와 유예 예약에 저장하는 형태 (hibernation 뒤 복원용) */
export type PeerRecord = {
  sid: number;
  visitorId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  state: StateId;
  dir: DirId;
  seatId: string | null;
  /** 착용 중인 꾸미기 (입장 토큰 → look 증서로 바뀜) */
  look: string[];
  /** 아바타 몸 모양 (AVATAR_BODIES id, 입장 토큰 → 25번 외형 바꾸기면 look 증서로 바뀜) */
  body: string;
  /** 46번 염색한 부위 색 (입장 토큰 → look 증서로 바뀜). 없으면 color 하나 */
  dye?: AvatarDye;
  /** 24번 벤치 상태 (SEAT_MOODS id). 의자·벤치에 앉아 있는 동안만 있다 */
  mood?: string;
  /** 동물원 타는 펫에 올라타 있다 (착용 펫이 타는 펫이고 자리에 앉아 있지 않은 동안만) */
  ride?: true;
  /** 4번 배 위 낚시: 낚싯대를 드리우고 있다 (조각배 자리에 앉아 있는 동안만) */
  rod?: true;
  /** 11/15 캠핑장 바베큐를 먹고 커져 있다 (u = 끝나는 시각). 늦게 온 사람도 PeerInfo로 본다. 끝난 기록은 그냥 둔다 (클라이언트가 시각으로 거른다) */
  bbq?: BbqEffect;
  /** 11/15 캠핑 커피·꿀호떡: 빨라진 걸음 (끝나는 시각) */
  spd?: BbqEffect;
  /** 11/15 맥주·소주·막걸리: 취기 (at 무렵 lv단계) */
  drunk?: DrunkState;
  /** 실내(상점·집·사냥터 등 하위 장면)에 들어가 있다 → 다른 사람 화면에서 숨긴다 (월드 채널만). 재접속 유예 동안에도 이어 간다 */
  away?: true;
  /** 12/5 화면이 꺼져 있다 (탭 숨김·폰 화면 끔 — C2S dim). 눈싸움 맞음을 던진 사람 화면이 대신 판정한다 (snowHitFor). 재접속 유예 동안에도 이어 간다 */
  dim?: true;
  /** 친구: 실내에 있으면 어디인지 (집 안·사냥터 …). 다른 사람 화면에는 보내지 않고 친구 위치 조회(roster)에만 쓴다 */
  place?: AwayPlace;
  /** 친구: 집 안이면 그 집 id (친구가 따라 들어간다). 위치 조회에만 쓴다 */
  house?: string;
  /** 31번 운영자 계정 (입장 토큰에 Vercel이 넣은 것만) */
  staff?: true;
  /** 도감 100% 배지 (JoinClaims.dex) */
  dex?: number;
  /** 지난주 랭킹 1위 비트 (JoinClaims.champ, 착용 증서로 바뀔 수 있다) */
  champ?: number;
  /** 11/16 매니저 (JoinClaims.mgr, 착용 증서로 바뀔 수 있다) */
  mgr?: true;
  /** 11/22 새싹 표시가 끝나는 시각 (epoch ms, 입장 때 Worker가 토큰의 남은 분으로 정한다). 지나도 그대로 두고 화면이 시각으로 거른다 */
  nb?: number;
  /** 이 연결로 자리를 잡은 시각. 로비의 채널 간 중복 정리(kick)가 더 새 연결을 내보내지 않게 비교한다 */
  joinedAt: number;
  /**
   * 11/15 지금 있는 맵 (캠핑장이면 "camp", 11/16 바닷가면 "sea", 없으면 마을 — 옛 attachment·예약·스냅샷도 마을).
   * 같은 채널 안에서도 위치·말풍선·몸짓은 같은 맵 사람끼리만 주고받는다
   */
  map?: AwayMapId;
  /** 11/15 입장 토큰에 캠핑장 허락(camp)이 있었다 → map 요청을 받아 준다 (재접속 때 새 토큰 값으로 바뀐다) */
  camp?: true;
  /** 11/16 입장 토큰에 바닷가 허락(sea)이 있었다 */
  sea?: true;
  /** 11/18 캠핑장에서 들고 있는 눈덩이 (늦게 온 사람도 PeerInfo로 본다). 캠핑장을 떠나거나 다시 붙으면 지운다 */
  snow?: SnowHold;
  /** 11/27 입장 토큰에 좌대 막기 켬(rafts)이 있었다 → 입장권 없이 좌대 마루에 못 올라간다 (웹이 먼저 배포돼 켜야 막는다) */
  rf?: true;
  /** 12/9 입장 토큰에 양식장 막기 켬(farms)이 있었다 → 입장권 없이 양식장 좌대 발판에 못 올라간다 */
  ff?: true;
  /** 12/1 요리 꾸미기 버프 (입장 토큰·요리 증서). 끝난 것은 그대로 두고 화면이 시각으로 거른다 */
  ck?: CookFx[];
};

/** 재연결 유예 예약. until(ms)까지 sid·좌석·위치를 지킨다 */
/** code = 11/26 끊길 때 받은 닫힘 코드 (유예 중에 DO가 잠들었다 깨어나도 접속 기록의 「창 닫음」·「연결 끊김」을 잃지 않게) */
export type Reservation = PeerRecord & { until: number; code?: number };

/** Worker가 토큰을 검증한 뒤 DO에 넘기는 입장 정보 */
export type JoinTicket = {
  visitorId: string;
  name: string;
  color: string;
  /** 채널 번호 (방이면 0) */
  channel: number;
  /** 방(room) 입장이면 방 id ("village" | "house:…" | "hunt:…") */
  room?: string;
  /** 클라이언트가 붙인 ?x=&y=. 없으면 새 입장은 SPAWN, 복귀는 기존 위치 */
  spawn?: Point;
  /** 입장 시점의 꾸미기 (JoinClaims.look) */
  look: string[];
  /** 아바타 몸 모양 (JoinClaims.body) */
  body: string;
  /** 46번 염색 (JoinClaims.dye) */
  dye?: AvatarDye;
  /** 31번 운영자 계정 (JoinClaims.staff) */
  staff?: true;
  /** 도감 100% 배지 (JoinClaims.dex) */
  dex?: number;
  /** 지난주 랭킹 1위 비트 (JoinClaims.champ, 착용 증서로 바뀔 수 있다) */
  champ?: number;
  /** 11/16 매니저 (JoinClaims.mgr, 착용 증서로 바뀔 수 있다) */
  mgr?: true;
  /** 11/22 새싹 표시가 끝나는 시각 (epoch ms, Worker가 JoinClaims.nb 남은 분으로 계산) */
  nb?: number;
  /** 12/1 걸린 요리 꾸미기 버프 (JoinClaims.ck) */
  ck?: CookFx[];
  /** 11/15 캠핑장 허락 (JoinClaims.camp) */
  camp?: true;
  /** 11/16 바닷가 허락 (JoinClaims.sea) */
  sea?: true;
  /** 11/15 처음 들어갈 맵 (URL ?m=camp·?m=sea, 허락이 있을 때만 Worker가 넣는다). 없으면 마을 */
  map?: AwayMapId;
  /** 11/27 좌대 막기 켬 (JoinClaims.rafts) */
  rafts?: true;
  /** 11/27 이 채널 좌대 입장권 (JoinClaims.raft) */
  raft?: { n: number; u: number };
  /** 12/9 양식장 막기 켬 (JoinClaims.farms) */
  farms?: true;
  /** 12/9 이 채널 양식장 입장권 (JoinClaims.farm) */
  farm?: { n: number; u: number };
  /** 11/27 서버가 아는 지금 맵 (DO가 다른 채널·방금 나간 기록에서 찾아 넣는다 — 클라이언트·Worker는 넣지 못한다). 있으면 주소의 m보다 이것 */
  known?: MapId;
  /** 11/27 탭 id (주소 &tab=, 기록에만) */
  tab?: string;
};

/** 11/27 자리를 잡을 때 로비에 알리는 것 (다른 탭·다시 접속 기록 — 로비가 이전 탭 id와 견줘 한 줄 남긴다) */
export type JoinInfo = {
  /** 지금 서버 맵 */
  map: MapId;
  /** 화면(주소)이 보낸 맵이 서버 맵과 달랐다 → 화면이 보낸 맵 */
  ask?: MapId;
  tab?: string;
  /** 넘겨받기 전 연결의 탭 id (같은 채널) */
  ptab?: string;
  /** 같은 채널에 이미 자리가 있어 넘겨받았다 (다시 접속) */
  take?: true;
  /** 그때 이전 연결이 살아 있어 끊었다 (다른 탭·기기) */
  live?: true;
};
/** 11/27 나간 사람의 마지막 맵을 기억하는 시간 (새로고침 이어하기 기록과 같다) — 이 안에 다시 들어오면 그 맵으로 */
export const LAST_MAP_MS = 60_000;

/** ChannelCore가 바깥(DO)에 맡기는 부수 효과 */
export interface ChannelHost<C> {
  send(conn: C, data: string | ArrayBuffer): void;
  close(conn: C, code: number, reason: string): void;
  /** 소켓 attachment 갱신. null이면 이 소켓은 더 이상 피어가 아니다(교체·추방) */
  persist(conn: C, rec: PeerRecord | null): void;
  saveReservation(r: Reservation): void;
  dropReservation(sid: number): void;
  /** 바뀐 사람이 생겼다 → 틱 루프를 깨운다 (이미 돌고 있으면 무시) */
  requestTick(): void;
  /** 인원(접속 중 + 유예 예약)이 바뀌었다 → 로비 보고 */
  countChanged(count: number): void;
  /**
   * 접속자 스냅샷(liveRecords)이 바뀌었다. urgent = 입장·퇴장·좌석·꾸미기처럼 재시작 뒤 꼭 맞아야 하는 변화,
   * 아니면 위치·상태만 바뀐 것(드물게 저장해도 된다 — 복귀하는 클라이언트가 자기 좌표를 다시 알려 준다)
   */
  liveChanged?(urgent: boolean): void;
  /** 이 소켓에 런타임이 마지막으로 pong을 자동 응답한 시각(ms, 없으면 0) */
  lastPing(conn: C): number;
  /** 방문자가 이 채널에 자리를 잡았다(신규·복귀·교체) / 최종 퇴장했다 → 로비의 채널 간 중복 방지 레지스트리 */
  visitorJoined(visitorId: string, at: number, info?: JoinInfo): void;
  /** 11/27 서버가 맵을 옮겼다 (기록) */
  mapMoved?(visitorId: string, from: MapId, to: MapId, cause: MapCause): void;
  /** code = 11/26 마지막으로 본 닫힘 코드 (접속 기록의 나감 종류, 없으면 모름) */
  visitorLeft(visitorId: string, code?: number): void;
  /** 친구 들고 남: 연결이 끊겨 재연결 유예에 들어갔다 (없으면 알리지 않는다) */
  visitorDropped?(visitorId: string): void;
  /** Vercel이 서명한 증서(look/firework) 검증. 비동기(HMAC) */
  verifyGrant(token: string): Promise<Grant | null>;
  /** 폭죽 nonce를 until(ms)까지 "사용됨"으로 기록. 이미 쓴 nonce면 false */
  claimNonce(nonce: string, until: number): boolean;
  /** 11/29 증서 nonce를 채널을 건너 한 번만 (로비 DO). 이미 다른 채널에서 썼으면 false, 닿지 못하면 true. 없으면(테스트·옛 구성) 채널 기록만 */
  claimGlobal?(key: string, until: number): Promise<boolean>;
  // ── 22번 황금 고블린 (없으면 고블린 기능이 꺼진다: 방·테스트) ──
  /** 보상 증서 서명 (JOIN_SECRET). 비동기(HMAC) */
  signGrant?(g: Grant): Promise<string | null>;
  /** 고블린 일정·상태가 바뀌었다 → 저장하고 알람을 다시 잡는다 */
  goblinChanged?(s: GoblinState): void;
  // ── 23번 확성기 ──
  /** 이 DO의 채널 번호 (확성기 증서의 ch와 맞춰 본다). 없으면(테스트) 채널 검사를 건너뛴다 */
  channelNo?(): number;
  /** 모든 채널 확성기: 이 채널에 방송한 메시지를 다른 열린 채널들에도 전한다 (nonce로 채널마다 한 번만) */
  relayMegaphone?(nonce: string, until: number, data: string): void;
  /** 난수 (테스트에서 고정) */
  random?(): number;
  // ── 최근 채팅 저장 (월드 채널만 — 방·테스트는 없으면 메모리에만) ──
  /** 저장소에 남긴 그 맵의 최근 채팅 (없으면 null). 그 맵 기록을 처음 쓸 때 한 번 읽는다 */
  loadChats?(map: MapId): unknown;
  /** 그 맵의 최근 채팅이 바뀌었다 → 모아서 chatSnapshot()을 저장한다 */
  chatsChanged?(map: MapId): void;
  /** 11/17 캠핑장 눈사람 목록이 바뀌었다 (세움·넘쳐 녹음) → 저장 (DO가 잠들었다 깨면 restoreSnowmen으로 되살린다) */
  snowmenChanged?(list: unknown): void;
  /** 11/18 쌓는 중인 덩이 목록이 바뀌었다 (내려놓기·올리기·다시 들기·사라짐) → 저장 (깨면 restoreSnowStacks) */
  snowStacksChanged?(list: unknown): void;
  /** 11/26 구역별 마지막 집 바뀜 v가 바뀌었다 → 저장 (깨면 restoreHomes — 늦게 들어온 사람에게 입장 때 보낸다) */
  homesChanged?(snap: unknown): void;
  /** 11/27 좌대 주인 표가 바뀌었다 → 저장하고 알람을 다시 잡는다 (끝나는 시각에 내려보내기) */
  raftsChanged?(snap: unknown): void;
  /** 12/9 양식장 주인 표가 바뀌었다 → 저장하고 알람을 다시 잡는다 */
  farmsChanged?(snap: unknown): void;
  /** 12/9 마리나 갑판 위 배 표가 바뀌었다 → 저장 (DO가 잠들었다 깨면 restoreYachts) */
  yachtsChanged?(snap: unknown): void;
  /** 12/9 요트 초대: 주인(from)의 친구 키(key)가 누구이고 지금 어느 채널에 있는지 (로비 — 친구 들고 남 등록, ch 0 = 모름). 없으면 까닭 */
  yachtFriend?(from: string, key: string): Promise<{ to: string; name: string; ch: number } | { why: "off" | "nf" }>;
  /** 12/9 요트 초대 알림을 ch채널의 to에게 (이 채널이면 바로, 0·없으면 사람이 있는 채널마다). 받는 사람이 접속 중이라 보냈으면 true */
  yachtDeliver?(ch: number, to: string, msg: Extract<S2C, { t: "yInvite" }>): Promise<boolean>;
  /** 11/28 탈것 타고 내림·좌대에서 내려보냄 (접속 기록 "r" 줄 — 로비가 모아 웹으로). 월드 채널만, 한 사람 1분 상한 안에서만 온다 (rideLog.ts) */
  actLogged?(visitorId: string, x: ConnActExtra): void;
  // ── 12/3 눈싸움 배틀존 (arena.ts — 월드 채널만. 없으면 웹 없이: 바로 시작·정산 없음) ──
  /** 경기 시작 직전 웹에 (포인트 걸기 맡기기). 답이 ok가 아니면 준비 확인을 취소한다 */
  arenaStart?(b: ArenaStartBody): Promise<ArenaStartResult>;
  /** 경기 끝 웹에 (경기마다 한 번 — 다시 보내기는 host 안에서). 답이 오면 선수들에게 arPaid */
  arenaResult?(b: ArenaResultBody): Promise<ArenaResultReply | null>;
}

/**
 * room = 방(마을·집·사냥터) 모드. 같은 Channel DO 코드로 돌리되:
 * - 위치·상태·look·body·act·say·sync·warp만 다룬다. 좌석(sit/stand)·graveEvent·emote·firework는 무시
 * - 방 크기를 모르므로 좌표는 u16 범위만 본다(MOVE 형식이 이미 보장)
 * - 로비 보고·대기열·채널 간 중복 정리는 DO(호스트) 쪽에서 하지 않는다
 */
export type ChannelConfig = {
  capacity: number;
  graceMs: number;
  room?: boolean;
  /** 11/13 사냥터 방("hunt:…"): 공격·스킬 동작(hunt)과 자리 비움(away)을 같은 방 사람에게 중계한다. 마을·집 방은 받지 않는다 */
  hunt?: boolean;
  /** 12/10 개발용: 요트 자동 귀항까지 시간·안내 시간 (없으면 4시간·5분 — protocol YACHT_SAIL_LIMIT_MS). ChannelDO가 DEV_HOOKS + YACHT_SAIL_LIMIT_SEC일 때만 준다 */
  yachtLimitMs?: number;
  yachtWarnMs?: number;
};

/** 클라이언트가 채널 이동·나가기로 직접 닫을 때 쓰는 코드. 유예 없이 바로 퇴장시킨다. 그 밖의 코드는 모두 유예. */
export const CLOSE_NORMAL = 1000;
/** 서버가 응답 없는(유령) 연결을 닫을 때. 1000이 아니므로 재연결 유예가 적용된다 */
export const CLOSE_STALE = 4000;
/**
 * 이 시간 넘게 ping도 메시지도 없으면 유령 연결로 본다. 클라이언트는 2초마다 ping하지만, 숨겨진 탭은 브라우저가
 * 타이머를 1분 단위로 묶어(Chrome intensive throttling) 60초 넘게 비기도 한다 → 그 두 배 이상 여유.
 */
export const STALE_AFTER_MS = 150_000;

// 이벤트는 받은 사람 모두가 반응한다(graveEvent는 각자 Vercel 상세 API를 다시 부른다). 레이트리밋(20/s)과 별개로
// 브로드캐스트 증폭(× 인원수)을 막는다.
/** emote: 연결당 최소 간격 */
export const EMOTE_INTERVAL_MS = 250;
/** emote: 채널 안에서 같은 (sid, graveId) 연타는 이 간격에 한 번만 중계 */
export const EMOTE_DEDUPE_MS = 1_000;
/** graveEvent: 연결당 최소 간격이자, 채널 안에서 같은 graveId를 중계하는 최소 간격 */
export const GRAVE_EVENT_INTERVAL_MS = 5_000;
// look 증서: 11/22부터 연결당 토큰 버킷 (protocol lookQueue.ts — LOOK_BURST개, LOOK_REFILL_MS마다 하나). 예전 10초 간격은 없앴다
/** firework 증서 연결당 최소 간격 */
export const FIREWORK_INTERVAL_MS = 3_000;
/**
 * 11/20 광역 불꽃쇼는 맵마다 한 번에 하나. 돌고 있으면 끝난 뒤로 미뤄(w) 보내되, 이만큼 넘게 기다려야 하면(이미 하나가 기다리는 중) 거절한다.
 * 클라이언트가 먼저 막으니(firework:show) 여기 걸리는 건 거의 동시에 쏜 경우뿐
 */
export const FIREWORK_SHOW_QUEUE_MS = 40_000;
/** megaphone 증서 연결당 최소 간격 (주된 도배 제한은 Vercel이 계정 단위로 한다) */
export const MEGAPHONE_INTERVAL_MS = 3_000;
/** sync(접속자 목록 다시 받기) 연결당 최소 간격. 클라이언트는 PEER_SYNC_MS(60초)마다 보낸다 */
export const SYNC_INTERVAL_MS = 20_000;
/** act(종 치기·손 흔들기 등) 연결당 최소 간격 */
export const ACT_INTERVAL_MS = 2_000;
/** say(정해진 문장 말풍선) 연결당 최소 간격 */
export const SAY_INTERVAL_MS = 3_000;
/** 5번 이모티콘(emo) 연결당 최소 간격 — 도배 제한 (클라이언트 쿨다운과 같다) */
export const EMO_INTERVAL_MS = 1_000;
/** 타는 펫 올라타기·내리기(ride) 연결당 최소 간격 */
export const RIDE_INTERVAL_MS = 400;
/** 배 위 낚싯대 드리우기·거두기(rod) 연결당 최소 간격 */
export const ROD_INTERVAL_MS = 300;
/** 실내 들어가기·나오기(away) 연결당 최소 간격 (상점을 바로 나왔다 들어가도 마지막 상태는 다음 welcome·sync로 맞는다) */
export const AWAY_INTERVAL_MS = 150;
/** 12/5 화면 꺼짐·켜짐(dim) 연결당 최소 간격 (웹은 1초에 한 번까지 — 마지막 상태를 모아 보낸다) */
export const DIM_INTERVAL_MS = 500;
/** 24번 벤치 상태(mood) 연결당 최소 간격 */
export const MOOD_INTERVAL_MS = 800;
/** 11/15 맵 옮기기(버스) 연결당 최소 간격 */
export const MAP_INTERVAL_MS = 1_000;
/** 캠핑장·바닷가 좌석의 내부 키 접두어 (좌석표는 채널 하나라 좌표로 만든 소품 자리 id가 여러 맵에서 겹칠 수 있다). 밖으로는 원래 id */
const SEAT_KEY_PREFIX: Record<AwayMapId, string> = { camp: "@c:", sea: "@s:" };
/** 이 사람이 있는 맵 */
const mapOfPeer = (p: { map?: AwayMapId }): MapId => mapOf(p.map);
/** 12/11 요트 항해 명령 간격 (ms — 명령마다 따로 센다. yDock = 내 칸에 멈춘 자동 정박 yRet k:1) */
type YachtCmdKey = "ySail" | "yAnc" | "yRet" | "yDock" | "yStay";
const YACHT_CMD_GAP_MS: Record<YachtCmdKey, number> = { ySail: 250, yAnc: 400, yRet: 400, yDock: 400, yStay: 400 };
/** 11/26 고블린 등장 알림: 마을은 옛 모양(goblin — 옛 클라이언트도 그린다), 바닷가·캠핑장은 goblinMap (옛 클라이언트는 모르는 t라 버린다) */
const goblinSpawnEvent = (g: GoblinInfo): string => encodeEvent(g.m ? { t: "goblinMap", g } : { t: "goblin", g });
/** 11/17 월드 채널에서 사냥터에 들어가 있는 사람(away + 장소 hunt)은 실내여도 채널 채팅을 쓴다 */
const huntChatOk = (room: boolean | undefined, p: { away?: true; place?: AwayPlace }): boolean => !room && p.away === true && p.place === "hunt";
/** 맵 + 와이어 좌석 id → 좌석표 키 */
const seatKey = (map: MapId, id: string): string => (map === "village" ? id : SEAT_KEY_PREFIX[map] + id);
/** 좌석표 키 → 그 맵과 와이어 id */
const seatKeyMap = (key: string): { map: MapId; id: string } => {
  for (const m of ["camp", "sea"] as const) if (key.startsWith(SEAT_KEY_PREFIX[m])) return { map: m, id: key.slice(SEAT_KEY_PREFIX[m].length) };
  return { map: "village", id: key };
};
/** 12/3 울타리 안 깊이 (px, 밖이면 0 이하) — 화면이 막는 몇 px 넘침과 막지 않은 걸음을 가른다 */
const fenceDepth = (x: number, y: number): number => Math.min(x - ARENA_FENCE.x0, ARENA_FENCE.x1 - x, y - ARENA_FENCE.y0, ARENA_FENCE.y1 - y);
/** 이보다 깊이 들어오려 하면 화면에 서버 자리를 다시 알린다 (arPos) */
const ARENA_BOUNCE_DEPTH = 12;
/** 저장·전송용 맵 표시 (마을이면 없음) */
const mapField = (map: MapId): { map?: AwayMapId } => (map === "village" ? {} : { map });

/** 12/9 입장권 판 두 가지 — 캠핑장 좌대(raft) · 바닷가 달물결 양식장(farm). 규칙은 같고 맵·발판·내릴 자리만 다르다 */
type DeckKind = "raft" | "farm";
type DeckSpec = {
  map: AwayMapId;
  /** (x,y)가 몇 번 마루·발판 위인지 */
  at: (x: number, y: number) => number | null;
  /** 낚시 자리 id → 번호 */
  ofSpot: (seatId: string) => number | null;
  /** 내려보낼 자리 (양식장은 헤엄 없이 북쪽 판) */
  exit: (n: number, from: Point) => { x: number; y: number; swim: boolean };
};
const DECKS: Record<DeckKind, DeckSpec> = {
  raft: { map: "camp", at: campRaftAt, ofSpot: campRaftOfSpot, exit: campRaftExit },
  farm: { map: "sea", at: seaFarmPenAt, ofSpot: seaFarmOfSpot, exit: (n) => seaFarmExit(n) },
};
/** 그 맵의 입장권 판 (마을은 없다) */
/** 12/10 바닷가 놀거리 자리 (튜브·제트스키 pU·pJ — 12/16 카약 pK는 뺐다) */
const seaRideSeat = (seatId: string): boolean => !!seaRideById(seatId);
const deckOfMap = (map: MapId): DeckKind | null => (map === "camp" ? "raft" : map === "sea" ? "farm" : null);

/** warp 서버 쿨다운. 클라이언트(WARP_COOLDOWN_MS 1초)보다 짧게 둬서 네트워크 지터로 정상 요청이 버려지지 않게 한다 */
export const SERVER_WARP_COOLDOWN_MS = 800;
/** 재접속 반복 제한: 이 시간 안에 REJOIN_MAX번까지만 다시 붙는다 (새로고침·끊김 재시도는 넉넉히 통과) */
export const REJOIN_WINDOW_MS = 10_000;
export const REJOIN_MAX = 6;
/**
 * 11/18 보안: 정상 종료(1000)로 나갔다 새로 들어와도 채팅 버킷·쿨다운·재접속 기록이 처음으로 돌아가지 않게, 나간 사람의
 * 연결 단위 기록을 이 시간 동안 DO 메모리에 남겨 새 입장에 이어 붙인다 (계정 = visitorId 기준. 저장소에는 쓰지 않는다)
 */
export const DEPART_MEMO_MS = 60_000;
/** 12/10 귀항 자동 항해 배 자리 보내는 간격 (ms — 화면은 조금 늦춰 부드럽게 잇는다) */
const YACHT_NAV_SEND_MS = 100;
/** 12/10 항해 중에 끊긴 손님을 다음 접속 때 부잔교에서 시작하게 기억하는 시간 */
export const YACHT_HOME_MS = 12 * 3_600_000;
/** 11/18 보안: 캠핑장 눈덩이 놓기·올리기·다시 들기를 한 사람이 1분에 이만큼까지 (넘치면 "wait" — 반복 저장·방송 남용 방지) */
export const SNOW_ACTS_PER_MINUTE = 30;
/** 11/18 보안: 앉기 거리를 잴 때 클라이언트가 보고한 목표 지점(tx,ty)을 인정하는 서버 위치와의 거리 (고블린 잡기와 같다) */
export const SEAT_TARGET_SLACK = 64;
/** 11/18 보안: 앉으면서 서버 위치가 이만큼 넘게 옮겨지면 순간이동으로 친다 (고블린 2초 제한) */
export const SEAT_JUMP_PX = 24;
/** 고블린 잡기: 순간이동 뒤 이만큼은 잡지 못한다 */
export const GOBLIN_AFTER_TELEPORT_MS = 2000;
/** 고블린 잡기: 클라이언트 목표 지점(tx,ty)을 인정하는 서버 위치와의 거리 (달리기 0.5초 남짓) */
export const GOBLIN_TARGET_SLACK = 64;
/** 입장·복귀 좌표가 다른 사람이 앉은 좌석 앵커에서 이 거리 안이면 그 좌석 앞(내려설 자리)으로 옮긴다 — 한 자리에 한 명 */
export const SEAT_CLEAR_RADIUS = 6;
/** 좌석 앞 내려설 자리 (클라이언트 standPoint의 STAND_OFFSET_Y와 같다) */
export const SEAT_STAND_DY = 9;

type Peer<C> = PeerRecord & {
  /** null = 연결이 끊겨 재연결 유예 중. 다른 사람에게는 멈춘 아바타로 계속 보인다 */
  conn: C | null;
  /** 11/26 접속 기록: 마지막으로 본 닫힘 코드 (끊김·내보냄). 최종 퇴장 때 나감 종류로 로비에 넘긴다 */
  closeCode?: number;
  until: number;
  /** 클라이언트가 마지막으로 보고한 위치. 서버 위치(x,y)는 속도 예산 안에서 이 지점을 따라간다 */
  tx: number;
  ty: number;
  // 연결 단위 일시 상태 — hibernation 뒤 초기화돼도 무방하다
  rate: RateLimiter;
  budget: MoveBudget;
  lastWarpAt: number;
  /**
   * 11/18 보안: 고블린 잡기만 보는 「순간이동한 시각」 — warp 말고도 입장 스폰·재접속 위치 옮기기·좌석으로 옮겨 앉기를 센다
   * (lastWarpAt은 클라이언트 warp 쿨다운에도 쓰여서, 입장 직후 정상 warp를 막지 않게 따로 둔다)
   */
  lastTeleportAt?: number;
  lastEmoteAt: number;
  lastGraveEventAt: number;
  /** 11/22 look 증서 토큰 버킷 (없으면 가득). 재접속(유예 안)이면 새로, 나갔다 바로 다시 들어오면 이어 붙인다 (DEPART_KEEP) */
  lookBucket?: LookBucket;
  /** 11/22 토큰이 모자라 아직 반영 못 한 마지막 look 증서 (최신 하나만 — 연결 단위, 저장하지 않는다) */
  lookPending?: string;
  lastFireworkAt: number;
  lastSyncAt: number;
  lastActAt: number;
  lastSayAt: number;
  /** 23번 확성기 (없으면 아직 안 씀) */
  lastMegaphoneAt?: number;
  /** 3번 집 안 가구 쓰기 (없으면 아직 안 씀) */
  lastUseAt?: number;
  /** 11/26 촌캉스 아궁이 불 켜기·끄기 (없으면 아직 안 씀 — campFire.ts) */
  lastFireAt?: number;
  /** 5번 이모티콘·24번 벤치 상태 (없으면 아직 안 씀) */
  lastEmoAt?: number;
  lastMoodAt?: number;
  /** 타는 펫 올라타기·내리기 (없으면 아직 안 씀) */
  lastRideAt?: number;
  lastRodAt?: number;
  lastAwayAt?: number;
  /** 11/15 바베큐 증서 (없으면 아직 안 씀) */
  lastBbqAt?: number;
  /** 12/1 요리 꾸미기 버프 증서 (없으면 아직 안 씀) */
  lastCookAt?: number;
  /** 12/4 모닥불 나눠먹기 증서 (없으면 아직 안 씀) */
  lastShareAt?: number;
  /** 11/27 마지막 좌대 증서 */
  lastRaftAt?: number;
  /** 12/9 마지막 양식장 증서 */
  lastFarmAt?: number;
  /** 12/9 마지막 요트 타기 증서·초대·타기 요청 */
  lastYachtAt?: number;
  lastYInvAt?: number;
  lastYJoinAt?: number;
  /** 12/13 어업지도단속선 같은 채널 접속자 목록 요청 */
  lastYPplAt?: number;
  /**
   * 12/10 요트 항해: 마지막 출항·닻·귀항·정박·머물기 요청 (연결 단위). 12/11 명령마다 따로 센다 —
   * 하나로 세면 배가 멈출 때 화면이 저절로 보내는 닻(yAnc)·자동 정박 직후 0.4초 안에 누른 [먼바다로]·[귀항]이 말없이 버려졌다 (「출항하지 못했어요」)
   */
  yGap?: Partial<Record<YachtCmdKey, number>>;
  /**
   * 12/10 항해 중인 배에 탄 사람의 배 기준 좌표 (그림 좌표 — protocol yachtSail). 있으면 스냅샷·입장 정보에 이것을 YACHT_REL_BASE 위로 싣고,
   * 서버 위치(x,y)는 배 자리에서 다시 셈한다 (가까운 사람 판정용). 정박하면 지운다
   */
  yr?: { x: number; y: number };
  /** 11/13 사냥터 공격·스킬 동작 (없으면 아직 안 씀) */
  lastHuntAt?: number;
  /** 11/15 맵 옮기기 (없으면 아직 안 씀) */
  lastMapAt?: number;
  /** 12/3 눈싸움 배틀존 줄 서기·빠지기·준비 (없으면 아직 안 씀) */
  lastArAt?: number;
  /** 11/20 운영자 순간이동 (없으면 아직 안 씀) */
  lastTpAt?: number;
  /** 11/16 귓속말 상대 접속 확인 (없으면 아직 안 씀) */
  lastWhoOnAt?: number;
  /** 11/17 캠핑장 눈사람 세우기 (없으면 아직 안 씀) */
  lastSnowmanAt?: number;
  /** 11/18 눈덩이 내려놓기·올리기·다시 들기 / 들고 있는 상태 알림 (없으면 아직 안 씀) */
  lastSnowActAt?: number;
  lastSnowHoldAt?: number;
  /** 11/18 눈싸움: 마지막 던지기·맞음 신고 (없으면 아직 안 씀), 마지막 던지기 번호, 최근 던지기 (맞음 확인용 — 연결 단위, 저장하지 않는다) */
  lastSnowballAt?: number;
  lastSnowHitAt?: number;
  /** 12/5 화면 꺼짐 알림(dim)·대신 맞음 신고(snowHitFor) 마지막 시각 (없으면 아직 안 씀) */
  lastDimAt?: number;
  lastSnowHitForAt?: number;
  snowN?: number;
  throws?: SnowThrow[];
  /** 최근 1분 동안 받은 던지기 메시지 시각 (버린 것 포함 — SNOWBALL_PER_MINUTE 상한) */
  snowRecv?: number[];
  /** 11/18 최근 1분 동안 받아들인 눈덩이 놓기·올리기·다시 들기 시각 (SNOW_ACTS_PER_MINUTE 상한) */
  snowActs?: number[];
  /** 말풍선 채팅 도배 제한 (토큰 버킷). 재접속해도 피어에 남겨 다시 채워지지 않게 한다 */
  chatBucket?: ChatBucket;
  /** 최근 다시 붙은 시각들 (재접속 반복으로 메시지 한도·쿨다운을 초기화하거나 welcome을 거듭 받는 것을 막는다) */
  rejoins?: number[];
  /** 마지막으로 메시지를 받은 시각 (입장·복원 시각으로 시작). 유령 연결 판정에 ping 시각과 함께 쓴다 */
  lastSeenAt: number;
  /** 11/27 이 연결의 탭 id (주소 &tab=, 기록에만 — 다른 탭이 넘겨받으면 이전 탭으로 알린다) */
  tab?: string;
  /** attachment가 최신인지 */
  saved: boolean;
};

/** 11/18 보안: 나간 사람에게서 다음 입장으로 이어 붙이는 연결 단위 기록 (DEPART_MEMO_MS 동안 메모리에만) */
const DEPART_KEEP = [
  "chatBucket",
  "rejoins",
  "lastEmoteAt",
  "lastGraveEventAt",
  "lookBucket",
  "lastFireworkAt",
  "lastActAt",
  "lastSayAt",
  "lastMegaphoneAt",
  "lastEmoAt",
  "lastMoodAt",
  "lastRideAt",
  "lastRodAt",
  "lastAwayAt",
  "lastBbqAt",
  "lastCookAt",
  "lastShareAt",
  "lastRaftAt",
  "lastFarmAt",
  "lastYachtAt",
  "lastYInvAt",
  "lastYJoinAt",
  "lastWhoOnAt",
  "lastSnowmanAt",
  "lastSnowActAt",
  "snowActs",
  "lastSnowballAt",
  "snowRecv",
] as const;
type Departed = { at: number; rejoins?: number[] } & Record<string, unknown>;

/** 11/18 눈싸움 던지기 하나 (서버가 받은 시각 at, 던진 맵, 이미 누가 맞았는지) */
type SnowThrow = { n: number; at: number; map: MapId; x: number; y: number; tx: number; ty: number; hit: boolean };

export class ChannelCore<C extends object> {
  private readonly peers = new Map<number, Peer<C>>();
  /** 11/20 맵마다 광역 불꽃쇼가 끝나는 시각 (Date.now ms, 메모리에만 — 잠들면 잊어도 그만) */
  private readonly showUntil = new Map<string, number>();
  private readonly bySocket = new Map<C, number>();
  private readonly byVisitor = new Map<string, number>();
  /** 11/18 보안: 방금 나간 방문자의 연결 단위 기록 (visitorId → DEPART_MEMO_MS 동안) */
  private readonly departed = new Map<string, Departed>();
  /** 11/27 방금 나간 방문자의 마지막 맵 (visitorId → LAST_MAP_MS 동안, 메모리에만) */
  private readonly lastMap = new Map<string, { m: MapId; at: number }>();
  /** 좌석표 키(seatKey: 마을은 seatId 그대로, 캠핑장은 접두어) → sid */
  private readonly seats = new Map<string, number>();
  /** 다음 틱 SNAPSHOT에 실을 sid ("바뀐 사람" 집합) */
  private readonly dirty = new Set<number>();
  /** 속도 예산 때문에 아직 보고된 위치에 닿지 못한 sid */
  private readonly chasing = new Set<number>();
  /** 11/22 look 토큰을 기다리는 증서가 있는 sid (tick마다 다시 본다) */
  private readonly lookWaiting = new Set<number>();
  /** 채널 단위 이벤트 중복 제거: 키 → 마지막 중계 시각 */
  private readonly recentEvents = new Map<string, number>();
  private tickNo = 0;
  /** 22번 황금 고블린 (등장·주인 판정) */
  private readonly goblin = new GoblinCore(() => (this.host.random ? this.host.random() : Math.random()));
  /**
   * 최근 채팅. 11/16부터 마을·캠핑장이 한 기록이다 (줄마다 쓴 사람의 맵 m — 다른 맵에서 보면 [캠핑장]·[마을]).
   * 처음 쓸 때 만들고, 그때 저장소의 기록(host.loadChats)을 되살린다 — DO가 잠들었다 깨면 메모리가 비므로 새 줄을 넣기 전에
   * 반드시 먼저 읽어야 저장 기록을 덮어쓰지 않는다. 저장은 "village" 키 하나, 맵별로 따로 남기던 옛 "camp" 키는 합친 뒤 지운다
   */
  private chats: ChatRecent | null = null;
  /** 11/16 귓속말 줄 id 번호 (클라이언트가 중복을 거른다) */
  private whisperSeq = 0;
  /** 11/16 「다람쥐를 뿌려라」가 마지막으로 쏟아진 시각 (채널 쿨다운, 메모리에만) */
  private squirrelAt = -Infinity;
  /** 11/17 캠핑장에 서 있는 눈사람 (메모리에만) */
  private readonly snowmen = new SnowmanYard();
  /** 11/18 캠핑장에 쌓는 중인 덩이 (메모리 + 저장소) */
  private readonly stacks = new SnowStackYard();
  /** 11/26 촌캉스 아궁이 불 (메모리에만 — 캠핑장에 새로 들어온 사람에게 보낸다) */
  private readonly campFires = new CampFires();
  /** 11/26 집 바뀜 알림 묶기 (구역마다 HOMES_GAP_MS에 한 번) */
  private readonly homes = new HomesCoalescer();
  /** 11/27 좌대 입장권 주인 표 (월드 채널만) */
  private readonly rafts = new RaftBoard();
  /** 12/9 바닷가 양식장 입장권 주인 표 (월드 채널만 — 좌대와 따로) */
  private readonly farms = new RaftBoard();
  /** 12/9 마리나 갑판 위 배 (월드 채널 바닷가만 — yachts.ts) */
  private readonly yachts = new YachtDecks();
  /** 12/10 항해 중에 끊긴 손님 → 다음 접속 때 그 칸 앞 부잔교 (방문자 → 칸·시각, 메모리에만) */
  private readonly yachtHome = new Map<string, { b: number; at: number }>();
  /** 12/10 운전 중 배 자리가 바뀌어 다음 틱에 yPos로 보낼 배 · 저장할 것이 남았는지 */
  private readonly yachtPosDirty = new Set<string>();
  private yachtSaveDirty = false;
  /** 12/10 귀항 자동 항해 배 자리를 마지막으로 보낸 때 (배 id → ms — YACHT_NAV_SEND_MS마다) */
  private readonly yachtNavSent = new Map<string, number>();
  /** 11/28 탈것·좌대 기록 줄 (탄 시각·상한 — 메모리만) */
  private readonly acts = new ActLog();
  /** 12/3 눈싸움 배틀존 (월드 채널 마을만, 메모리에만) */
  private readonly arena: ArenaHall | null;
  /** 12/3 마지막으로 받은 시각 (메시지·틱 — 배틀존이 비동기 답을 받을 때 같은 시계를 쓰게) */
  private clock: number | null = null;
  /** 그 방문자가 지금 이 채널 캠핑장에 있나 (유예 중 포함 — 덩이 주인 확인) */
  private readonly inCamp = (visitorId: string): boolean => {
    const sid = this.byVisitor.get(visitorId);
    const q = sid === undefined ? undefined : this.peers.get(sid);
    return !!q && mapOfPeer(q) === "camp";
  };

  private chatLog(now: number): ChatRecent {
    if (!this.chats) {
      const c = (this.chats = new ChatRecent(() => (this.host.random ? this.host.random() : Math.random())));
      const saved = this.host.loadChats?.("village");
      if (saved !== undefined && saved !== null) c.restore(saved, now);
      const camp = this.host.loadChats?.("camp");
      if (camp !== undefined && camp !== null) {
        c.restore(camp, now, "camp");
        this.host.chatsChanged?.("camp");
        this.host.chatsChanged?.("village");
      }
    }
    return this.chats;
  }

  /** 저장할 최근 채팅 (DO가 chatsChanged를 모아 부른다). 11/16 옛 캠핑장 키는 빈 값 → DO가 지운다 */
  chatSnapshot(map: MapId, now: number): RecentChat[] {
    return map !== "village" ? [] : this.chatLog(now).snapshot(now);
  }

  /** 그 방문자의 채팅 기록을 지운다 (강퇴·이용 제한). 지웠으면 저장 예약 */
  purgeChats(visitorId: string, now = Date.now()): boolean {
    if (!this.chatLog(now).purge(visitorId)) return false;
    this.host.chatsChanged?.("village");
    return true;
  }

  /** 그 맵 좌석 (와이어 id → sid) */
  private seatsOf(map: MapId): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [key, sid] of this.seats) {
      const k = seatKeyMap(key);
      if (k.map === map) out[k.id] = sid;
    }
    return out;
  }

  constructor(
    private readonly cfg: ChannelConfig,
    private readonly host: ChannelHost<C>,
  ) {
    this.arena = cfg.room ? null : new ArenaHall(this.arenaHost());
    if (cfg.yachtLimitMs) this.yachts.limitMs = cfg.yachtLimitMs;
    if (cfg.yachtWarnMs) this.yachts.warnMs = cfg.yachtWarnMs;
  }

  /** 12/3 배틀존이 채널에 맡기는 것 (피어 보기·보내기·옮기기) */
  private arenaHost() {
    const view = (p: Peer<C>): ArenaPeer => ({ sid: p.sid, visitorId: p.visitorId, name: p.name, x: p.x, y: p.y, on: p.conn !== null, here: mapOfPeer(p) === "village" && !p.away });
    return {
      now: () => this.clock ?? Date.now(),
      ch: () => this.host.channelNo?.() || 1,
      peerOf: (v: string) => {
        const sid = this.byVisitor.get(v);
        const p = sid === undefined ? undefined : this.peers.get(sid);
        return p ? view(p) : null;
      },
      villagers: () => [...this.peers.values()].filter((p) => mapOfPeer(p) === "village").map(view),
      send: (sid: number, msg: S2C) => {
        const p = this.peers.get(sid);
        if (p) this.sendTo(p, msg);
      },
      broadcast: (msg: S2C) => this.broadcastMap("village", encodeEvent(msg)),
      place: (sid: number, x: number, y: number) => this.arenaPlace(sid, x, y),
      requestTick: () => this.host.requestTick(),
      random: () => (this.host.random ? this.host.random() : Math.random()),
      start: (b: ArenaStartBody) => (this.host.arenaStart ? this.host.arenaStart(b) : Promise.resolve({ ok: true } as ArenaStartResult)),
      result: (b: ArenaResultBody) => (this.host.arenaResult ? this.host.arenaResult(b) : Promise.resolve(null)),
    };
  }

  /** 12/3 배틀존이 사람을 옮긴다 (경기 시작 자리·끝나고 밖으로·울타리 안 구경꾼): 자리·탈것을 놓고 서버 위치를 바로, 본인에게 arPos */
  private arenaPlace(sid: number, x: number, y: number): void {
    const p = this.peers.get(sid);
    if (!p) return;
    const now = this.clock ?? Date.now();
    if (p.seatId) this.releaseSeat(p);
    this.clearRide(p);
    if (p.state !== STATE.idle && p.state !== STATE.walk && p.state !== STATE.run) p.state = STATE.idle;
    p.x = p.tx = x;
    p.y = p.ty = y;
    p.lastTeleportAt = now;
    p.budget = new MoveBudget(now);
    this.chasing.delete(p.sid);
    this.markDirty(p);
    this.sendTo(p, { t: "arPos", x, y });
  }

  /** 12/3 배틀존 테스트·디버그용 */
  get arenaHall(): ArenaHall | null {
    return this.arena;
  }

  /**
   * 접속 중 + 유예 예약. 상한 판정·로비 보고·화면 인원에 쓴다.
   * 11/20 월드 채널은 운영자(staff)를 빼고 센다 (정원 밖 — 꽉 찬 채널에도 들어가고, 일반 유저 자리를 막지 않는다). 방은 그대로
   */
  get count(): number {
    return this.cfg.room ? this.peers.size : this.peers.size - this.staffCount;
  }

  /** 12/1 화면에 보여 주는 채널 인원 (운영자 포함 — HUD 「N/60명」). 정원·입장은 count(운영자 밖)로 본다. 정원을 넘겨 보이지는 않는다 (40명 + 운영자 = 40/40) */
  get shownCount(): number {
    return Math.min(this.cfg.capacity, this.peers.size);
  }

  /** 11/20 운영자 포함 전체 (방 모드로 굳히기 전 빈 DO 확인용) */
  get size(): number {
    return this.peers.size;
  }

  /** 11/20 월드 채널에 있는 운영자 수 (정원·인원 밖. 로비가 「사람이 있는 채널」로 알게 따로 보고) */
  get staffCount(): number {
    if (this.cfg.room) return 0;
    let n = 0;
    for (const p of this.peers.values()) if (p.staff) n++;
    return n;
  }

  /** 소켓이 붙어 있는 인원 (유예 중 제외) */
  get online(): number {
    return this.bySocket.size;
  }

  /** 이 방문자가 이미 자리를 갖고 있는지 (접속 중이거나 유예 중) */
  has(visitorId: string): boolean {
    return this.byVisitor.has(visitorId);
  }

  /** 이 visitorId를 받을 수 있는지: 이미 자리가 있거나(복귀·중복 접속) 상한 미만. 11/20 월드 채널 운영자는 정원 밖이라 늘 */
  admits(visitorId: string, staff = false): boolean {
    return this.byVisitor.has(visitorId) || (staff && !this.cfg.room) || this.count < this.cfg.capacity;
  }

  /** 테스트·디버그용 읽기 전용 사본 */
  peer(sid: number): (PeerRecord & { online: boolean }) | undefined {
    const p = this.peers.get(sid);
    return p && { ...this.record(p), online: p.conn !== null };
  }

  /** 접속 중인 사람 전체의 저장 형태 (DO 재시작 복원용 스냅샷). 유예 중인 사람은 따로 예약으로 저장돼 있어 뺀다 */
  liveRecords(): PeerRecord[] {
    const out: PeerRecord[] = [];
    for (const p of this.peers.values()) if (p.conn) out.push(this.record(p));
    return out;
  }

  /** 가장 이른 유예 만료 시각 (없으면 null) */
  nextExpiry(): number | null {
    let t: number | null = null;
    for (const p of this.peers.values()) if (!p.conn && (t === null || p.until < t)) t = p.until;
    return t;
  }

  /**
   * hibernation에서 깨어났을 때·재시작했을 때: 소켓 attachment → 저장된 유예 예약 → 접속자 스냅샷 순으로 상태를 다시 세운다.
   * 스냅샷에만 있는 사람(= 소켓이 사라졌다: 실시간 서버 재배포로 DO가 재시작했거나, hibernate 중에 끊겼다)은
   * now + liveGraceMs까지의 유예 예약으로 바꾼다 → 다시 붙으면 기존 takeOver 경로로 같은 sid·좌석을 이어받는다.
   * 스냅샷에서 예약으로 옮긴 인원 수를 돌려준다.
   */
  restore(
    active: Iterable<[C, PeerRecord]>,
    reserved: Iterable<Reservation>,
    now: number,
    live: Iterable<PeerRecord> = [],
    liveGraceMs: number = this.cfg.graceMs,
  ): number {
    for (const [conn, rec] of active) {
      if (!this.adopt(rec, conn, 0, now)) {
        this.host.persist(conn, null);
        this.host.close(conn, CLOSE.REPLACED, "replaced");
      }
    }
    for (const r of reserved) {
      if (!this.adopt(r, null, r.until, now)) this.host.dropReservation(r.sid);
      else if (typeof r.code === "number") {
        // 11/26 유예 중에 잠들었다 깨어났다: 끊길 때의 닫힘 코드를 되살린다 (없으면 접속 기록이 모두 「연결 끊김」으로 남았다)
        const p = this.peers.get(r.sid);
        if (p && !p.conn) p.closeCode = r.code;
      }
    }
    let revived = 0;
    if (liveGraceMs > 0) {
      for (const rec of live) {
        if (!rec || typeof rec.sid !== "number" || typeof rec.visitorId !== "string") continue;
        const until = now + liveGraceMs;
        if (!this.adopt(rec, null, until, now)) continue; // 소켓이 살아 있거나(hibernate 복귀) 이미 예약이 있다
        const p = this.peers.get(rec.sid)!;
        if (p.state === STATE.walk || p.state === STATE.run) p.state = STATE.idle;
        this.host.saveReservation({ ...this.record(p), until });
        revived++;
      }
    }
    if (revived > 0) this.host.liveChanged?.(true);
    return revived;
  }

  // ── 입장 ──

  join(conn: C, t: JoinTicket, now: number): void {
    const sid = this.byVisitor.get(t.visitorId);
    const prev = sid === undefined ? undefined : this.peers.get(sid);
    if (prev) return this.takeOver(prev, conn, t, now);

    // 상한은 접속 중 + 유예 예약으로 센다. 이 DO가 채널의 유일한 인스턴스이므로 경쟁 조건이 없다.
    // (DO는 admits()로 먼저 거르지만, 여기서도 한 번 더 지킨다)
    const newSid = this.admits(t.visitorId, !!t.staff) ? allocSid(this.peers) : null;
    if (newSid === null) return this.host.close(conn, CLOSE.CHANNEL_FULL, "channel full");
    // 11/18 보안: 방금 나간 사람이면 재접속 반복 제한을 이어서 센다 (DO가 로비에 묻기 전에 rejoinBlocked로 먼저 거른다)
    if (this.rejoinBlocked(t.visitorId, now)) return this.host.close(conn, CLOSE.RATE_LIMITED, "rejoin too fast");

    const asked: MapId = t.map && mapAllowed(t.map, t) ? t.map : "village";
    // 11/27 서버가 아는 맵이 있으면(다른 채널에 있음·유예 중·1분 안에 나감) 그 맵으로. 허락이 없어졌으면 마을
    const knownRaw = this.cfg.room ? undefined : (t.known ?? this.recentMap(t.visitorId, now));
    const known: MapId | undefined = knownRaw === undefined ? undefined : mapAllowed(knownRaw, t) ? knownRaw : "village";
    const map: MapId = known ?? asked;
    // 방은 크기를 모른다 (Worker가 u16 범위만 본다). 월드 채널은 그 맵 범위 안일 때만.
    // 11/27 주소의 맵이 서버가 아는 맵과 다르면 주소 자리는 받지 않고 그 맵 입구(정류장)에서. 서버가 모르는(새로 들어온) 사람은 마을만 주소 자리, 캠핑장·바닷가는 정류장에서
    const takeSpawn = this.cfg.room || (asked === map && (known !== undefined || map === "village"));
    const spawn = t.spawn && takeSpawn && (this.cfg.room || inMapBounds(map, t.spawn.x, t.spawn.y)) ? t.spawn : mapSpawn(map, SPAWN);
    const pos = this.clearOfSeats(spawn, undefined, map);
    const rec: PeerRecord = {
      sid: newSid,
      visitorId: t.visitorId,
      name: t.name,
      color: t.color,
      x: pos.x,
      y: pos.y,
      state: STATE.idle,
      dir: DIR.down,
      seatId: null,
      look: t.look,
      body: t.body,
      ...(hasDye(t.dye) ? { dye: t.dye } : {}),
      ...(t.staff ? { staff: true as const } : {}),
      ...(t.dex ? { dex: t.dex } : {}),
      ...(t.champ ? { champ: t.champ } : {}),
      ...(t.mgr ? { mgr: true as const } : {}),
      ...(isSproutUntil(t.nb) ? { nb: t.nb } : {}),
      ...(t.ck?.length ? { ck: t.ck } : {}),
      joinedAt: now,
      ...mapField(map),
      ...(t.camp ? { camp: true as const } : {}),
      ...(t.sea ? { sea: true as const } : {}),
      ...(t.rafts ? { rf: true as const } : {}),
      ...(t.farms ? { ff: true as const } : {}),
    };
    const p = this.adoptNew(rec, conn, now);
    if (t.tab) p.tab = t.tab;
    this.carryDeparted(p, now);
    // 입장 스폰도 순간이동으로 친다 (고블린 위치로 바로 들어와 잡기 방지)
    p.lastTeleportAt = now;
    this.save(p);
    this.welcome(p, t.channel, false, now);
    // 11/27 좌대 입장권: 토큰에 실린 이 채널 입장권 → 주인 표, 캠핑장이면 표를 보내고 남의 좌대 위면 내려보낸다
    if (t.raft) this.setDeck("raft", t.visitorId, t.name, t.raft.n, t.raft.u, now);
    if (t.farm) this.setDeck("farm", t.visitorId, t.name, t.farm.n, t.farm.u, now);
    this.deckArrive(p, true, now);
    this.yachtArrive(p, true, now);
    this.broadcastMap(map, encodeEvent({ t: "join", ...this.info(p) }), p.sid);
    this.host.countChanged(this.count);
    this.broadcastCount(p.sid);
    this.host.visitorJoined(p.visitorId, p.joinedAt, { map, ...(asked !== map ? { ask: t.map ?? "village" } : {}), ...(t.tab ? { tab: t.tab } : {}) });
    this.host.liveChanged?.(true);
  }

  /** 11/27 이 채널에서 이 방문자의 맵: 자리가 있으면(접속·유예) 그 맵, LAST_MAP_MS 안에 나갔으면 그때 맵, 아니면 null (다른 채널 DO가 묻는다) */
  visitorMap(visitorId: string, now = Date.now()): MapId | null {
    const sid = this.byVisitor.get(visitorId);
    const p = sid === undefined ? undefined : this.peers.get(sid);
    if (p) return mapOfPeer(p);
    return this.recentMap(visitorId, now) ?? null;
  }

  private recentMap(visitorId: string, now: number): MapId | undefined {
    const m = this.lastMap.get(visitorId);
    if (!m) return undefined;
    if (now - m.at < LAST_MAP_MS) return m.m;
    this.lastMap.delete(visitorId);
    return undefined;
  }

  /**
   * 11/18 보안: 이 방문자가 지금 다시 붙으면 재접속 반복 제한(REJOIN_WINDOW_MS 안 REJOIN_MAX번)에 걸리는지.
   * 접속·유예 중인 사람은 그 기록으로, 방금 정상 종료(1000)로 나간 사람은 남겨 둔 기록으로 센다.
   * DO는 로비(admit)에 묻기 전에 이걸 먼저 봐서, 들락날락 반복이 로비·입장 방송을 부르지 않게 한다
   */
  rejoinBlocked(visitorId: string, now: number): boolean {
    const sid = this.byVisitor.get(visitorId);
    const live = sid === undefined ? undefined : this.peers.get(sid);
    const memo = live ? undefined : this.departed.get(visitorId);
    const list = live ? live.rejoins : memo && now - memo.at < DEPART_MEMO_MS ? memo.rejoins : undefined;
    return (list ?? []).filter((at) => now - at < REJOIN_WINDOW_MS).length >= REJOIN_MAX;
  }

  /** 11/18 보안: 나가는 사람의 연결 단위 기록을 남긴다 (오래된 것은 같이 정리) */
  private keepDeparted(p: Peer<C>, now: number): void {
    for (const [v, d] of this.departed) if (now - d.at >= DEPART_MEMO_MS) this.departed.delete(v);
    const d: Departed = { at: now };
    const src = p as unknown as Record<string, unknown>;
    const dst = d as Record<string, unknown>;
    for (const k of DEPART_KEEP) if (src[k] !== undefined && src[k] !== -Infinity) dst[k] = src[k];
    this.departed.set(p.visitorId, d);
  }

  /** 11/18 보안: 새 입장에 방금 나간 기록을 이어 붙이고, 이번 입장도 재접속으로 센다 */
  private carryDeparted(p: Peer<C>, now: number): void {
    const d = this.departed.get(p.visitorId);
    if (!d) return;
    this.departed.delete(p.visitorId);
    if (now - d.at >= DEPART_MEMO_MS) return;
    const dst = p as unknown as Record<string, unknown>;
    for (const k of DEPART_KEEP) if (d[k] !== undefined) dst[k] = d[k];
    p.rejoins = [...(d.rejoins ?? []).filter((at) => now - at < REJOIN_WINDOW_MS), now];
  }

  /**
   * 같은 visitorId가 이미 있다. 상한 검사 없이 같은 sid·좌석을 넘겨받는다.
   * - 유예 중이면 복귀(재연결)
   * - 접속 중이면 기존 소켓을 4002로 닫는다 (탭 여러 개로 자리 차지 방지. 죽은 연결의 재접속도 여기로 온다)
   */
  private takeOver(p: Peer<C>, conn: C, t: JoinTicket, now: number): void {
    // 같은 토큰(60초)으로 짧은 시간에 거듭 다시 붙으면 새 소켓만 4008로 끊는다 (기존 연결·자리는 그대로)
    const recent = (p.rejoins ?? []).filter((at) => now - at < REJOIN_WINDOW_MS);
    if (recent.length >= REJOIN_MAX) {
      p.rejoins = recent;
      return this.host.close(conn, CLOSE.RATE_LIMITED, "rejoin too fast");
    }
    recent.push(now);
    p.rejoins = recent;
    // 11/27 이전 연결이 살아 있다 = 다른 탭·기기에서 넘겨받는다 (기록 · 자리도 주소대로 옮기지 않는다)
    const live = p.conn !== null;
    const ptab = p.tab;
    p.tab = t.tab;
    if (p.conn) {
      this.bySocket.delete(p.conn);
      this.host.persist(p.conn, null);
      this.host.close(p.conn, CLOSE.REPLACED, "replaced");
      p.conn = null;
    } else {
      this.host.dropReservation(p.sid);
    }
    const staffFlip = !!p.staff !== !!t.staff;
    const renamed =
      p.name !== t.name || p.color !== t.color || p.body !== t.body || p.look.join() !== t.look.join() || !sameDye(p.dye, t.dye) || !!p.staff !== !!t.staff || (p.dex ?? 0) !== (t.dex ?? 0) || (p.champ ?? 0) !== (t.champ ?? 0) || !!p.mgr !== !!t.mgr || sproutMoved(p.nb, t.nb) || !sameCookFx(p.ck, t.ck);
    p.name = t.name;
    p.color = t.color;
    p.look = t.look;
    p.body = t.body;
    p.dye = hasDye(t.dye) ? t.dye : undefined;
    p.staff = t.staff ? true : undefined;
    p.dex = t.dex || undefined;
    p.champ = t.champ || undefined;
    p.mgr = t.mgr ? true : undefined;
    p.nb = isSproutUntil(t.nb) ? t.nb : undefined;
    // 12/1 요리 꾸미기 버프는 새 토큰 값 (웹이 방금 요리 저장소에서 읽었다)
    p.ck = t.ck?.length ? t.ck : undefined;
    p.camp = t.camp ? true : undefined;
    p.sea = t.sea ? true : undefined;
    p.rf = t.rafts ? true : undefined;
    p.ff = t.farms ? true : undefined;
    p.joinedAt = now;
    // 새 소켓을 붙이기 전에 옮긴다: 좌석 해제 알림은 다른 사람에게만 가고, 본인은 결과가 반영된 welcome을 처음으로 받는다
    // 11/15 다른 맵으로 다시 붙었다 (캠핑장에서 새로고침·허락이 없어진 토큰): 맵을 옮긴 뒤 welcome (옛 맵 leave · 새 맵 join)
    // 11/27 보안: 다시 붙어도 맵은 서버가 아는 그대로 (주소의 m은 따르지 않는다 — 탭 두 개 「여기서 다시 접속」·새로고침으로 버스 없이 맵을 오가던 것).
    // 맵을 바꾸는 건 허락(토큰 camp·sea)이 없어졌을 때만 → 마을. 자리는 같은 맵이고 이전 연결이 끊긴 뒤(유예 중 복귀·새로고침)일 때만 주소대로,
    // 다른 탭·기기가 넘겨받으면 서버 자리 그대로. 화면은 welcome의 m·pos로 맞춘다
    const cur = mapOfPeer(p);
    const asked: MapId = t.map && mapAllowed(t.map, t) ? t.map : "village";
    const want: MapId = mapAllowed(cur, t) ? cur : "village";
    if (want !== cur) {
      const to = t.spawn && asked === want && inMapBounds(want, t.spawn.x, t.spawn.y) ? t.spawn : mapSpawn(want, SPAWN);
      this.switchMap(p, want, this.clearOfSeats(to, p.sid, want), now, "permLost");
    // 12/17 주소 자리는 그 맵 안일 때만 (먼바다 좌표 x ≥ 4096 — 끊긴 사이 배가 닫혔으면 배 없이 먼바다 물 위에 남았다. 새로 들어옴과 같은 검사)
    } else if (t.spawn && asked === cur && !live && (this.cfg.room || inMapBounds(cur, t.spawn.x, t.spawn.y))) this.relocate(p, t.spawn);

    // 11/18 다시 붙었다 (새로고침이면 빈손): 들고 있던 눈덩이는 지운다. 들고 있으면 웹이 welcome 뒤에 다시 알린다
    if (p.snow) {
      p.snow = undefined;
      this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "snowHold", sid: p.sid, h: null }), p.sid);
    }

    p.conn = conn;
    p.closeCode = undefined;
    p.until = 0;
    this.bySocket.set(conn, p.sid);
    this.resetConnState(p, now);
    this.save(p);
    this.welcome(p, t.channel, true, now);
    // 11/27 좌대 입장권 (새 토큰 값 — 이름이 바뀌었으면 표의 이름도)
    if (t.raft) this.setDeck("raft", t.visitorId, t.name, t.raft.n, t.raft.u, now);
    else if (this.rafts.rename(t.visitorId, t.name)) this.decksChanged("raft", now);
    if (t.farm) this.setDeck("farm", t.visitorId, t.name, t.farm.n, t.farm.u, now);
    else if (this.farms.rename(t.visitorId, t.name)) this.decksChanged("farm", now);
    this.deckArrive(p, true, now);
    if (this.yachts.rename(t.visitorId, t.name)) this.yachtsChanged(now);
    this.yachtArrive(p, true, now);
    // 이름·색·몸·꾸미기는 입장 때 한 번만 보낸다. 바뀌었을 때만 join을 다시 보낸다(클라이언트는 같은 sid의 join을 덮어쓰기로 처리).
    if (renamed) this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "join", ...this.info(p) }), p.sid);
    // 11/20 운영자 여부가 바뀌었다 → 인원(운영자 빼고 센다)도 바뀐다
    if (staffFlip) {
      this.host.countChanged(this.count);
      this.broadcastCount(p.sid);
    }
    const now2 = mapOfPeer(p);
    this.host.visitorJoined(p.visitorId, p.joinedAt, { map: now2, take: true, ...(live ? { live: true as const } : {}), ...(ptab && ptab !== t.tab ? { ptab } : {}), ...((t.map ?? "village") !== now2 ? { ask: t.map ?? "village" } : {}), ...(t.tab ? { tab: t.tab } : {}) });
    this.host.liveChanged?.(true);
  }

  /** 복귀한 클라이언트가 알려 준 위치로 옮긴다(위치의 원천은 클라이언트). 앉아 있던 좌석 근처면 좌석을 유지한다. */
  private relocate(p: Peer<C>, want: Point): void {
    const seat = p.seatId ? this.slotIn(mapOfPeer(p), p.seatId) : undefined;
    // 움직이는 자리(조각배, 50번): 자리는 그대로 두고 위치만 클라이언트가 알려 준 물 위로 (앵커와 멀어도 된다)
    if (seat?.mobile) return this.moveSeated(p, seat.area ? clampToArea(seat.area, want.x, want.y) : want);
    if (seat && dist(seat, want) <= SEAT_SERVER_RADIUS) return;
    if (p.seatId) this.releaseSeat(p);
    // 그 사이 다른 사람이 앉은 좌석 위로 돌아오지 않는다 (클라이언트는 seatDenied를 받고 가까운 빈자리로 옮긴다)
    const to = this.clearOfSeats(want, p.sid, mapOfPeer(p));
    if (p.x === to.x && p.y === to.y) return;
    p.x = p.tx = to.x;
    p.y = p.ty = to.y;
    p.state = STATE.idle; // 좌석을 놓았거나 자리를 옮겼다. 실제 상태는 클라이언트의 다음 MOVE가 알려 준다.
    this.chasing.delete(p.sid);
    this.markDirty(p);
  }

  /** 움직이는 자리(조각배)에 앉은 채 복귀: 자리는 유지하고 위치만 옮긴다 */
  private moveSeated(p: Peer<C>, to: Point): void {
    if (p.x === to.x && p.y === to.y) return;
    p.x = p.tx = to.x;
    p.y = p.ty = to.y;
    this.chasing.delete(p.sid);
    this.markDirty(p);
  }

  /** 다른 사람이 앉아 있는 좌석 앵커 바로 위면 그 좌석 앞(내려설 자리)으로. 아니면 그대로 */
  private clearOfSeats(pos: Point, self?: number, map: MapId = "village"): Point {
    if (this.cfg.room) return pos;
    for (const [seatId, sid] of Object.entries(this.seatsOf(map))) {
      if (sid === self) continue;
      const s = this.slotIn(map, seatId);
      // 움직이는 자리(조각배)는 앵커에 사람이 있지 않다 (배가 물 위에 나가 있다)
      if (s && !s.mobile && dist(s, pos) < SEAT_CLEAR_RADIUS) return { x: s.x, y: s.y + SEAT_STAND_DY };
    }
    return pos;
  }

  private welcome(p: Peer<C>, channel: number, resumed: boolean, now = Date.now()): void {
    const map = mapOfPeer(p);
    // 22번 고블린: 옛 모양(goblin)은 마을 고블린 + 내가 마을일 때만 (옛 클라이언트는 맵을 모르고 마을 길로 그린다).
    // 11/26 gob = 어느 맵이든 지금 나와 있는 고블린 (새 클라이언트는 다른 맵이면 정류장 쪽 화살표)
    const gob = this.goblinOn ? this.goblin.visible(now) : undefined;
    const goblin = gob && !gob.m && map === "village" ? gob : undefined;
    this.sendTo(p, {
      t: "welcome",
      sid: p.sid,
      channel,
      cap: this.cfg.capacity,
      peers: this.othersOf(p),
      seats: this.seatsOf(map),
      resumed,
      // 나무·그네도 좌석처럼 판정한다 (이 값이 없는 이전 서버에는 클라이언트가 소품 자리를 요청하지 않는다)
      // 방(집)도 3번 집 안 가구 자리를 같은 체계로 판정한다
      spots: true,
      // 22번: 서버 시계(고양이·유령·고블린을 모두가 같은 시각으로) + 지금 나와 있는 고블린
      ...(this.cfg.room ? {} : { now }),
      ...(goblin ? { goblin } : {}),
      ...(gob ? { gob } : {}),
      // 11/15 캠핑장·11/16 바닷가에 있으면 알린다 (마을이면 없다 — 옛 서버와 같은 모양)
      ...awayTag(map),
      // 11/15 채널 전체 인원 (마을·캠핑장 합계 — HUD "N/40명"). 방에는 없다
      // 12/1 운영자: 화면에 보이는 인원은 운영자도 센다 (정원·입장 판정 count는 그대로 운영자 밖)
      ...(this.cfg.room ? {} : { n: this.shownCount }),
      // 11/22 look 증서를 줄 세운다 → 클라이언트는 기다리지 않고 바로 보낸다 (protocol lookQueue.ts)
      lk: 1,
      // 11/22 내 새싹 표시 끝 시각 (내 머리 위·내 채팅 줄에도 새싹)
      ...(p.nb ? { nb: p.nb } : {}),
      // 11/27 서버가 아는 내 자리 (화면이 맞춘다 — 다시 붙어도 서버는 주소대로 옮기지 않는다)
      ...(this.cfg.room ? {} : { pos: { x: Math.round(p.x), y: Math.round(p.y) } }),
    });
    // 11/17 캠핑장이면 지금 서 있는 눈사람
    if (!this.cfg.room && map === "camp") this.sendSnowmen(p, now);
    // 12/3 마을이면 배틀존 게시판·경기
    if (map === "village") {
      this.arena?.greet(p.sid);
      // 12/3 울타리 안에 저장된 자리(경기 중 끊긴 선수·옛 자리)로 들어왔으면 입구 밖으로 (arPos)
      this.arena?.guard(p.visitorId, now);
    }
    // 11/26 이 채널 구역별 마지막 집 바뀜 (늦게 들어온 사람도 CDN 옛 목록을 거르게 — 웹 homesRefresh staleHomesV. 옛 웹은 다시 한 번 받을 뿐)
    if (!this.cfg.room) for (const [zone, v] of this.homes.known()) this.sendTo(p, { t: "homes", zone, v });
    // 고블린을 잡았는데 증서를 받기 전에 끊겼다 → 다시 보낸다 (웹은 같은 고블린을 한 번만 지급한다)
    const owed = this.goblinOn ? this.goblin.grantFor(p.visitorId, now) : null;
    if (owed) this.sendTo(p, { t: "goblinGrant", ...owed });
    this.sendChatLog(p, now);
  }

  /** 이 방(채널)의 최근 채팅(하루 안, 최대 CHAT_RECENT_MAX줄)을 p에게 (없으면 보내지 않는다). 입장·재접속·실내에서 복귀·맵 이동 때 */
  private sendChatLog(p: Peer<C>, now: number): void {
    const lines = this.chatLog(now).recent(now, p.visitorId);
    if (lines.length) this.sendTo(p, { t: "chatLog", now, lines });
  }

  /** 나를 뺀 같은 맵 접속자 전체 (유예 중인 사람 포함 — 다른 사람에게는 멈춘 아바타로 보인다) */
  private othersOf(p: Peer<C>): PeerInfo[] {
    const out: PeerInfo[] = [];
    const map = mapOfPeer(p);
    for (const o of this.peers.values()) if (o !== p && mapOfPeer(o) === map) out.push(this.info(o));
    return out;
  }

  // ── 수신 ──

  message(conn: C, data: string | ArrayBuffer, now: number): void {
    const sid = this.bySocket.get(conn);
    const p = sid === undefined ? undefined : this.peers.get(sid);
    if (!p) return;
    p.lastSeenAt = now;
    this.clock = now;
    this.goblinCheck(now);
    this.raftCheck(now);
    this.farmCheck(now);
    const verdict = p.rate.hit(now);
    if (verdict === "kick") return this.kick(p, CLOSE.RATE_LIMITED, "rate limited");
    if (verdict === "drop") return;

    if (typeof data === "string") {
      const m = parseC2S(data); // 512자 초과·형식 오류는 null
      if (m) this.onEvent(p, m, now);
      return;
    }
    if (data.byteLength > MAX_MESSAGE_BYTES) return;
    const mv = decodeMove(data);
    if (mv) this.onMove(p, mv, now);
  }

  /** 연결 종료. 1000(의도적 퇴장)이 아니면 RECONNECT_GRACE 동안 자리를 지킨다. */
  disconnect(conn: C, code: number, now: number): void {
    const sid = this.bySocket.get(conn);
    if (sid === undefined) return; // 이미 교체(4002)·추방(4008)·거절(4001)된 소켓
    this.bySocket.delete(conn);
    // 닫힌 소켓도 TCP 정리 전까지 getWebSockets()에 잠시 남는다. 그 사이 hibernate됐다 깨어나면
    // 옛 attachment로 유령 피어가 되살아나거나(재사용된 sid와 부딪혀 정상 피어가 밀려남) 하지 않도록 지운다.
    this.host.persist(conn, null);
    const p = this.peers.get(sid);
    if (!p || p.conn !== conn) return;
    p.conn = null;
    p.closeCode = code;
    if (code === CLOSE_NORMAL || this.cfg.graceMs <= 0) {
      this.keepDeparted(p, now);
      return this.remove(p, now);
    }

    p.until = now + this.cfg.graceMs;
    p.tx = p.x;
    p.ty = p.y;
    this.chasing.delete(sid);
    // 12/3 끊기면 배틀존 줄에서 뺀다 (경기 중 선수는 그대로 — 20초 안에 돌아오면 이어 한다)
    this.arena?.drop(p.visitorId, now);
    // 걷던 모습 그대로 제자리걸음을 하지 않도록 서 있는 상태로 멈춘다
    if (p.state === STATE.walk || p.state === STATE.run) {
      p.state = STATE.idle;
      this.markDirty(p);
    }
    // 12/17 채널을 옮기며 닫았다 (CLOSE.SWITCH — 직접 떠남): 요트는 유예를 기다리지 않고 지금 내린다.
    // 선장이면 배를 닫고 손님 모두 부잔교로 (yOut — 손님 화면이 일어나며 자동 낚시도 그 순간 끈다). 나간 때와 같은 길 (remove)
    if (code === CLOSE.SWITCH && !this.cfg.room && !this.yachtCaptainLeft(p, now)) this.yachtLeave(p, "owner", now, false);
    this.host.saveReservation({ ...this.record(p), until: p.until, code });
    this.host.visitorDropped?.(p.visitorId);
  }

  /** 만료된 유예 예약을 정리한다 (알람에서 호출) */
  expire(now: number): void {
    for (const p of [...this.peers.values()]) {
      if (p.conn || p.until > now) continue;
      this.host.dropReservation(p.sid);
      this.remove(p, now);
    }
    for (const [v, d] of this.departed) if (now - d.at >= DEPART_MEMO_MS) this.departed.delete(v);
  }

  /**
   * 다른 채널에 같은 방문자가 들어갔다(로비가 부름): 접속 중이면 4002로 닫고, 유예 예약이면 지운다. 유예 없음.
   * claimedAt(다른 채널에 자리를 잡은 시각)보다 나중에 여기 다시 들어온 연결은 건드리지 않는다
   * (빠르게 채널을 오가면 늦게 도착한 kick이 새 연결을 내보낼 수 있다).
   */
  evict(visitorId: string, claimedAt = Infinity): void {
    const sid = this.byVisitor.get(visitorId);
    const p = sid === undefined ? undefined : this.peers.get(sid);
    if (!p || p.joinedAt > claimedAt) return;
    if (!p.conn) this.host.dropReservation(p.sid);
    this.kick(p, CLOSE.REPLACED, "joined another channel");
  }

  /**
   * 47번 운영자 내보내기·이용 제한: 이 방문자의 접속(또는 재연결 유예 예약)을 code로 정리한다. 유예 없음.
   * 이 채널에 없으면 false
   */
  expel(visitorId: string, code: number, reason: string, now = Date.now()): boolean {
    // 지금 이 채널에 없어도 남은 채팅 기록(저장된 것 포함)에서 그 사람 줄을 뺀다
    this.purgeChats(visitorId, now);
    const sid = this.byVisitor.get(visitorId);
    const p = sid === undefined ? undefined : this.peers.get(sid);
    if (!p) return false;
    if (!p.conn) this.host.dropReservation(p.sid);
    this.kick(p, code, reason);
    return true;
  }

  /**
   * 11/26 점검 시작: 운영자(staff)가 아닌 모든 접속과 재연결 유예 예약을 4013으로 정리한다 (유예 없음). 정리한 수
   */
  expelForMaintenance(): number {
    let n = 0;
    for (const p of [...this.peers.values()]) {
      if (p.staff === true) continue;
      if (!p.conn) this.host.dropReservation(p.sid);
      this.kick(p, CLOSE.MAINTENANCE, "maintenance");
      n++;
    }
    return n;
  }

  /** 관리자 포인트 지급 등: 접속 중인 그 방문자에게만 "내 정보 새로 받기"를 보낸다. 보냈으면 true */
  nudgeMe(visitorId: string): boolean {
    const sid = this.byVisitor.get(visitorId);
    const p = sid === undefined ? undefined : this.peers.get(sid);
    if (!p?.conn) return false;
    this.sendTo(p, { t: "me" });
    return true;
  }

  /**
   * 친구 위치: 이 채널에 자리를 가진 모든 사람(접속 중 + 재연결 유예 중)의 방문자 id·sid·서버 위치·실내 여부.
   * 실시간 서버 안(Worker)에서만 쓰고, 웹 서버는 친구 사이인 계정만 골라 브라우저에 넘긴다
   */
  roster(): { visitorId: string; sid: number; name: string; x: number; y: number; away?: true; place?: AwayPlace; house?: string; map?: AwayMapId; yacht?: PeerYacht }[] {
    return [...this.peers.values()].map((p) => ({
      visitorId: p.visitorId,
      sid: p.sid,
      name: p.name,
      x: Math.round(p.x),
      y: Math.round(p.y),
      ...(p.away ? { away: true as const } : {}),
      ...(p.away && p.place ? { place: p.place } : {}),
      ...(p.away && p.house ? { house: p.house } : {}),
      ...mapField(mapOfPeer(p)),
      // 12/9 요트 갑판 위면 그 칸 앞 부잔교 + 배 (친구 창 [이동하기]는 부잔교까지)
      ...(this.yachtWhere(p) ?? {}),
    }));
  }

  /** 친구 들고 남: 이 채널에 접속 중인 to(친구들)에게만 알린다. 보낸 수 */
  friendNotice(to: readonly string[], key: string, name: string, on: boolean): number {
    let n = 0;
    for (const v of to) {
      const sid = this.byVisitor.get(v);
      const p = sid === undefined ? undefined : this.peers.get(sid);
      if (!p?.conn) continue;
      this.sendTo(p, { t: "friend", key, name, on });
      n++;
    }
    return n;
  }

  /** 47번 유저 신고: 이 채널·방의 sid가 누구인지 (지금 접속 중이거나 유예 중인 사람만) */
  peerAt(sid: number): { visitorId: string; name: string } | null {
    const p = this.peers.get(sid);
    return p ? { visitorId: p.visitorId, name: p.name } : null;
  }

  /**
   * 유령 연결 정리: STALE_AFTER_MS 넘게 ping(런타임 자동 응답 시각)도 메시지도 없는 소켓을 4000으로 닫고 유예로 넘긴다.
   * DO가 이미 깨어 있을 때(틱 루프가 멈출 때, 알람)만 부른다 — 이것 때문에 DO를 깨우지 않는다.
   */
  reap(now: number): void {
    for (const p of [...this.peers.values()]) {
      const conn = p.conn;
      if (!conn || now - Math.max(p.lastSeenAt, this.host.lastPing(conn)) <= STALE_AFTER_MS) continue;
      this.host.persist(conn, null);
      this.host.close(conn, CLOSE_STALE, "stale");
      this.disconnect(conn, CLOSE_STALE, now);
    }
  }

  private onMove(p: Peer<C>, m: MoveMsg, now: number): void {
    const map = mapOfPeer(p);
    // 12/10 항해 중인 배에 탄 사람: 배 기준 좌표로 갑판을 걷는다 (배가 움직여도 갑판에 붙어 있다 — 맵 범위 검사보다 먼저)
    if (this.yachtSailMove(p, m, now)) return;
    if (!this.inBounds(m.x, m.y, map)) return;
    // 12/3 배틀존 선수: 경기장 안으로 당기고 자리·놀이 자세는 받지 않는다 (속도는 chase가 선수 예산으로)
    if (this.arena?.locked(p.visitorId)) return this.onArenaMove(p, m, now);
    // 좌석 판정은 서버가 한다. 자리를 차지한 상태(의자 sitChair, 나무 hang, 그네 swing)가 아닌 MOVE가 오면 자리를 놓는다.
    let held = p.seatId ? this.slotIn(map, p.seatId) : undefined;
    if (p.seatId && (!held || m.state !== held.state)) {
      this.releaseSeat(p);
      held = undefined;
    }
    let state: StateId = m.state;
    if (!held) {
      // 좌석을 얻지 못한 채 보낸 sitChair는 바닥 앉기로 본다.
      // (클라이언트는 요청과 동시에 스냅을 시작하므로 sit보다 MOVE가 먼저 올 수 있다. 승인되면 onSit이 sitChair로 바꾼다)
      if (state === STATE.sitChair) state = STATE.sitGround;
      // 나무·그네 상태인데 자리가 없다: 자리를 요청하지 않는 이전 클라이언트(또는 거절된 뒤 늦게 온 MOVE).
      // 보고된 위치(= 앵커)의 소품 자리가 비어 있으면 대신 잡아 주고, 누가 있으면 그 옆에 서 있는 것으로 본다 → 한 자리에 한 명
      // 3번: 집 안 자세(눕기·읽기·욕조)는 방(집)에서만 같은 규칙으로 잡아 주고, 월드에서는 서 있는 것으로 본다
      else {
        const kind = spotKindOfState(state);
        const indoor = !!kind && isIndoorSpot(kind);
        if (indoor && !this.cfg.room) state = STATE.idle;
        // 11/15 그 맵에 없는 놀이기구·배 자세 (캠핑장엔 배·관람차·열기구가 없다)
        else if (kind && !mapHasSpotState(map, state)) state = STATE.idle;
        else if (kind && indoor === !!this.cfg.room && !this.claimSpot(p, spotSeatId(kind, m.x, m.y), now)) state = STATE.idle;
      }
    }
    // 타는 펫: 물에 들어가거나 자리에 앉으면 내린다 (클라이언트도 스스로 내리고 ride off를 보낸다)
    if (p.ride && (state === STATE.swim || state === STATE.dive || held)) this.clearRide(p);
    // 12/10 양식장 판 위로 올라오면 내린다 (화면도 스스로 내린다 — 다시 접속한 자리·옛 화면)
    else if (p.ride && map === "sea" && onSeaFarmDeck(m.x, m.y)) this.clearRide(p);
    const changed = state !== p.state || m.dir !== p.dir;
    p.state = state;
    // 벤치 상태: 자리도 없고 물속도 아니면 푼다
    if (p.mood && !p.seatId && state !== STATE.swim && state !== STATE.dive) this.clearMood(p);
    p.dir = m.dir;
    // 앉아 있는 동안 위치는 좌석 앵커에 고정한다 (움직이는 자리 — 조각배 — 는 보고된 위치를 따라간다)
    if (!p.seatId || held?.mobile) {
      // 11/26 다닐 수 있는 타원이 있는 자리(캠핑장 트램펄린 매트)는 그 밖으로 나가지 않는다
      let to: { x: number; y: number } = held?.area ? clampToArea(held.area, m.x, m.y) : m;
      // 12/13 양식장 판 위를 걷던 사람은 판 밖(물)으로 걸어 나가지 못한다 — 판 안 가장 가까운 자리로 (화면 farmGuard와 같은 함수 · 사다리 칸·순간이동은 그대로, 헤엄 자세는 받는다)
      if (!p.seatId && map === "sea" && !this.cfg.room && state !== STATE.swim && state !== STATE.dive) to = seaFarmWalkFix({ x: p.tx, y: p.ty }, to, true) ?? to;
      // 12/10 튜브·제트스키는 양식장 둘레(그림 사각형 + 여유) 안으로 못 간다 — 화면은 더 바깥에서 막으니 그 안 자리는 받지 않는다 (그 자리에 둔다)
      // 12/10 헤엄·놀거리는 나가 있는 요트 선체 안으로, 놀거리는 마리나 판·정박 칸 물로 못 들어간다 (seaWaterBlocked — 그 자리에 둔다)
      if (!(held?.mobile && map === "sea" && p.seatId && seaRideSeat(p.seatId) && seaFarmRideBlocked(to.x, to.y, 0)) && !this.seaWaterBlocked(p, to, state, !!held?.mobile, now)) {
        p.tx = to.x;
        p.ty = to.y;
      }
    }
    // 즉시 중계하지 않는다. 서버 위치만 갱신하고 "바뀐 사람"에 넣어 다음 틱에 한 번에 보낸다.
    // 11/27 좌대 입장권: 입장권 없이 좌대 마루로 가려 하면 내려보낸다 (판자 다리·사다리 칸까지는 그대로)
    // 12/9 바닷가 양식장 좌대 발판도 같이 (deckBlocked가 맵으로 고른다)
    if (!p.seatId && this.deckBlocked(p, p.tx, p.ty, now)) return;
    // 12/9 요트: 탄 사람은 갑판 밖으로 못 나가고(되돌림), 안 탄 사람은 배가 있는 칸 안으로 못 들어간다(부잔교로)
    if (this.yachtGuard(p, now)) return;
    if (this.chase(p, now) || changed) this.markDirty(p);
  }

  /**
   * 12/10 운영자 「튜브·제트스키·카약이 요트·마리나에 겹치면 안 된다」: 바닷가에서 헤엄치는 사람(헤엄·잠수)과 놀거리(튜브·제트스키·카약)가
   * 나가 있는 요트(출항·운전·귀항 — 먼바다로 넘어간 배는 빼고, 탄 배도 빼고)의 물에 닿는 선체 상자 안쪽(가장자리 여유 YACHT_WET_SERVER_SLACK)으로,
   * 놀거리가 마리나 판·정박 칸 물로 새로 들어가려는 자리는 받지 않는다. 이미 안이면(배가 다가와 덮음 — 화면이 밖으로 밀어내는 중) 막지 않는다 (갇히지 않게).
   * 요트 자체는 막지 않는다 (길 막기 장난 방지 — 사람이 밀려난다)
   */
  private seaWaterBlocked(p: Peer<C>, to: { x: number; y: number }, state: StateId, mobile: boolean, now: number): boolean {
    if (this.cfg.room || mapOfPeer(p) !== "sea") return false;
    const ride = mobile && !!p.seatId && seaRideSeat(p.seatId);
    if (!ride && state !== STATE.swim && state !== STATE.dive) return false;
    if (ride && seaMarinaRideBlocked(to.x, to.y) && !seaMarinaRideBlocked(p.x, p.y)) return true;
    // 12/11 부표 몸 (헤엄·놀거리 모두 — 이미 안이면 빠져나가게 둔다)
    if (seaBuoyInside(to.x, to.y, 1) && !seaBuoyInside(p.x, p.y, 1)) return true;
    // 12/12 둥근 양식장 몸 (바깥 원·입구 마루·다리·관리선 — 헤엄은 사다리 칸으로만 오른다. 화면은 2px 더 바깥에서 막는다 · 이미 안이면 빠져나가게 둔다)
    if (!ride && seaFarmSwimBlocked(to.x, to.y, 1) && !seaFarmSwimBlocked(p.x, p.y, 1)) return true;
    if (this.yachts.size === 0 || this.yachts.deckOf(p.visitorId)) return false;
    // 12/11 칸 물 통째 대신 서 있는 배(주인이 오른 배 — 정박 자리)의 선체도 같이 본다 (나가 있는 배와 같은 상자)
    for (const deck of this.yachts.all()) {
      const base = YachtDecks.baseDock(deck);
      const pose = YachtDecks.poseAt(deck, now);
      if (!base || !pose || inOpenSea(pose.x, pose.y)) continue;
      const r = yachtWetRect(base.g, pose);
      if (inYachtWet(r, to.x, to.y, YACHT_WET_SERVER_SLACK) && !inYachtWet(r, p.x, p.y, YACHT_WET_SERVER_SLACK)) return true;
    }
    return false;
  }

  /** 12/3 배틀존 선수의 MOVE: 목표를 경기장 안으로, 앉기·놀이기구·물속 자세는 서 있는 것으로 */
  private onArenaMove(p: Peer<C>, m: MoveMsg, now: number): void {
    if (p.seatId) this.releaseSeat(p);
    let state: StateId = m.state;
    if (state !== STATE.idle && state !== STATE.walk && state !== STATE.run && state !== STATE.sitGround) state = STATE.idle;
    if (p.ride) this.clearRide(p);
    const changed = state !== p.state || m.dir !== p.dir;
    p.state = state;
    p.dir = m.dir;
    if (p.mood) this.clearMood(p);
    const to = clampToArenaField(m.x, m.y);
    p.tx = to.x;
    p.ty = to.y;
    if (this.chase(p, now) || changed) this.markDirty(p);
  }

  /** 속도 예산 안에서 서버 위치를 보고된 위치로 전진시킨다(초과분은 무시 → 다음 틱에 이어서). 움직였으면 true */
  private chase(p: Peer<C>, now: number): boolean {
    const target = { x: p.tx, y: p.ty };
    const want = dist(p, target);
    if (want === 0) {
      this.chasing.delete(p.sid);
      return false;
    }
    // 12/3 배틀존 선수는 모두 같은 걸음 (선수 예산)
    const budget = this.arena?.budget(p.visitorId) ?? p.budget;
    let next = stepToward(p, target, budget.take(want, now));
    // 12/3 배틀존 선수는 눈벽(무너져도)·진지 둔덕·소품·더미를 뚫고 가지 못한다 (서버 권한 — 화면과 같은 상자, 벽을 따라 미끄러진다).
    // 한 걸음도 못 가면 목표를 그 자리로 (계속 쫓지 않게)
    if (this.arena?.locked(p.visitorId) && (next.x !== p.x || next.y !== p.y)) {
      next = arenaWalk(p.x, p.y, next.x, next.y);
      if (next.x === p.x && next.y === p.y) {
        p.tx = p.x;
        p.ty = p.y;
      }
    } else if (this.arena && mapOfPeer(p) === "village" && !p.away && inArenaFence(next.x, next.y) && !this.arena.mayEnter(p.visitorId)) {
      // 12/3 눈싸움장 울타리 안은 지금 경기 선수만: 이미 안이면(놓친 순간이동) 입구 밖으로, 밖에서 들어서려 하면 그 자리에 멈춘다.
      // 화면이 막지 않고 깊이 들어온 경우만 자리를 다시 알린다 (화면은 한 프레임 몇 px 넘었다 돌아오니 — 그때마다 arPos면 탈것에서 내린다)
      if (this.arena.guard(p.visitorId, now)) return true;
      const deep = fenceDepth(p.tx, p.ty) > ARENA_BOUNCE_DEPTH;
      next = { x: p.x, y: p.y };
      p.tx = p.x;
      p.ty = p.y;
      if (deep && this.arena.bounce(p.visitorId, now)) this.sendTo(p, { t: "arPos", x: Math.round(p.x), y: Math.round(p.y) });
    }
    const moved = next.x !== p.x || next.y !== p.y;
    p.x = next.x;
    p.y = next.y;
    if (p.x === p.tx && p.y === p.ty) {
      this.chasing.delete(p.sid);
    } else {
      this.chasing.add(p.sid);
      this.host.requestTick();
    }
    return moved;
  }

  private onEvent(p: Peer<C>, m: C2S, now: number): void {
    // 3번: 방(집)도 1인 자리(집 안 가구)는 좌석처럼 판정한다 → sit/stand는 받는다 (월드 자리 id는 onSit이 거절)
    // 11/26 월드 채널은 캠핑장 촌캉스 아궁이 불(ag{터})만 받는다 — 같은 맵 사람에게만 (저장 없음)
    if (!this.cfg.room && m.t === "use" && !CAMP_FIRE_USE_RE.test(m.u)) return;
    if (this.cfg.room && (m.t === "emote" || m.t === "graveEvent" || m.t === "firework" || m.t === "megaphone" || m.t === "bbq")) return;
    switch (m.t) {
      case "sit":
        return this.onSit(p, m.seatId, now);
      case "stand":
        return this.onStand(p);
      case "warp":
        return this.onWarp(p, m, now);
      case "emote":
        if (now - p.lastEmoteAt < EMOTE_INTERVAL_MS) return;
        if (!this.once(`e:${p.sid}:${m.graveId}`, EMOTE_DEDUPE_MS, now)) return;
        p.lastEmoteAt = now;
        return this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "emote", sid: p.sid, kind: m.kind, graveId: m.graveId }), p.sid);
      case "graveEvent":
        if (now - p.lastGraveEventAt < GRAVE_EVENT_INTERVAL_MS) return;
        if (!this.once(`g:${m.graveId}`, GRAVE_EVENT_INTERVAL_MS, now)) return;
        p.lastGraveEventAt = now;
        return this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "graveEvent", sid: p.sid, kind: m.kind, graveId: m.graveId }), p.sid);
      case "look":
        // 11/22 간격 안이면 버리지 않고 최신 하나를 들고 있다 토큰이 차자마자 반영 (tick)
        p.lookPending = m.grant;
        return this.flushLook(p, now);
      case "cook":
        // 12/1 요리 꾸미기 버프: 웹이 서명한 걸린 버프 목록 → 검증 뒤 같은 맵에 (방·집 안에서도). 목록 전체를 바꿀 뿐이라 같은 증서를 다시 보내도 같다
        if (now - (p.lastCookAt ?? -Infinity) < COOK_FX_INTERVAL_MS) return;
        p.lastCookAt = now;
        return this.verifyThenApply(p, "cook", m.grant);
      case "cookShare":
        // 12/4 모닥불 나눠먹기: 월드 채널 밖(실내 아님)에서만, 연결당 간격 뒤 검증 → 그 모닥불 둘레 사람에게만 (applyGrant · share.ts)
        if (this.cfg.room || p.away || now - (p.lastShareAt ?? -Infinity) < COOK_SHARE_SEND_INTERVAL_MS) return;
        p.lastShareAt = now;
        return this.verifyThenApply(p, "share", m.grant);
      case "raft":
        // 11/27 좌대 입장권 증서 (사기·연장·다시 받기) → 검증 뒤 주인 표에 (applyGrant)
        if (this.cfg.room || now - (p.lastRaftAt ?? -Infinity) < 1_000) return;
        p.lastRaftAt = now;
        return this.verifyThenApply(p, "raft", m.grant);
      case "yBoard":
        // 12/9 요트 주인 타기 증서 → 검증 뒤 갑판에 (applyGrant → yachtBoard)
        if (this.cfg.room || now - (p.lastYachtAt ?? -Infinity) < 1_000) return;
        p.lastYachtAt = now;
        return this.verifyThenApply(p, "yacht", m.grant);
      case "yInv":
        if (this.cfg.room || now - (p.lastYInvAt ?? -Infinity) < 1_000) return;
        p.lastYInvAt = now;
        return this.yachtInvite(p, m.k, now);
      case "yPpl":
        // 12/13 어업지도단속선 [초대] 목록 (같은 채널 접속자 — 운영자 계정은 친구 기능이 꺼져 있다)
        if (this.cfg.room || now - (p.lastYPplAt ?? -Infinity) < 1_000) return;
        p.lastYPplAt = now;
        return this.patrolPeople(p);
      case "yInvP":
        // 12/13 어업지도단속선 초대 (yInv와 같은 간격)
        if (this.cfg.room || now - (p.lastYInvAt ?? -Infinity) < 1_000) return;
        p.lastYInvAt = now;
        return this.patrolInvite(p, m.s, now);
      case "yJoin":
        if (this.cfg.room || now - (p.lastYJoinAt ?? -Infinity) < 500) return;
        p.lastYJoinAt = now;
        return this.yachtJoin(p, m.y, now);
      case "yOff":
        if (this.cfg.room) return;
        return this.yachtOff(p, m.sid, now);
      // 12/10 요트 2차 운전 (yachtSail)
      case "ySail":
      case "yAnc":
      case "yRet": {
        if (this.cfg.room) return;
        // 12/11 명령마다 따로 센다 (자동 닻·자동 정박이 사람이 누른 출항·귀항을 막지 않게). 출항을 못 받으면 선장에게 까닭 (화면이 바로 되돌린다)
        const k: YachtCmdKey = m.t === "yRet" && m.k === 1 ? "yDock" : m.t;
        if (!this.yachtGapOk(p, k, now)) {
          if (m.t === "ySail") this.sendTo(p, { t: "ySailNo", why: "wait" });
          return;
        }
        return this.yachtSailCmd(p, m, now);
      }
      case "yDrv":
        if (this.cfg.room) return;
        return this.yachtDrive(p, { x: m.x, y: m.y, f: m.f, ...(m.o ? { o: m.o } : {}) }, now);
      case "yAsk":
        if (this.cfg.room) return;
        return this.yachtAsk(p, now);
      case "yStay":
        // 12/10 선장 [좀 더 머물기] (12/11 출항·닻·귀항과 따로 센다)
        if (this.cfg.room || !this.yachtGapOk(p, "yStay", now)) return;
        return this.yachtStay(p, now);
      case "yJet":
      case "yFlare":
        // 12/13 운영자 어업지도단속선 물대포·조명탄 (운영자 연결·선장만 — patrolFx가 다시 본다)
        if (this.cfg.room) return;
        return this.patrolFx(p, m.t === "yJet" ? "jet" : "flare", now);
      case "farm":
        // 12/9 양식장 입장권 증서 → 검증 뒤 양식장 주인 표에 (좌대와 같은 간격, 따로 센다)
        if (this.cfg.room || now - (p.lastFarmAt ?? -Infinity) < 1_000) return;
        p.lastFarmAt = now;
        return this.verifyThenApply(p, "farm", m.grant);
      case "bbq":
        // 11/15 캠핑장 바베큐: 웹이 서명한 한 접시 증서 → 검증 뒤 같은 맵에 (applyGrant)
        if (now - (p.lastBbqAt ?? -Infinity) < BBQ_INTERVAL_MS) return;
        p.lastBbqAt = now;
        return this.verifyThenApply(p, "bbq", m.grant);
      case "firework":
        if (now - p.lastFireworkAt < FIREWORK_INTERVAL_MS) return;
        p.lastFireworkAt = now;
        return this.verifyThenApply(p, "firework", m.grant);
      case "sync":
        // 자가 복구: 클라이언트가 놓친 join/leave가 있어도 이걸로 맞춘다
        if (now - p.lastSyncAt < SYNC_INTERVAL_MS) return;
        p.lastSyncAt = now;
        return this.sendTo(p, { t: "peers", peers: this.othersOf(p), seats: this.seatsOf(mapOfPeer(p)) });
      case "act":
        if (now - p.lastActAt < ACT_INTERVAL_MS) return;
        p.lastActAt = now;
        return this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "act", sid: p.sid, kind: m.kind, x: p.x, y: p.y }));
      case "use":
        // 11/26 월드 채널은 촌캉스 아궁이 불만 (마당 근처·사람마다 1초에 한 번 — onCampFire)
        if (!this.cfg.room) return this.onCampFire(p, m.u, m.a, now);
        // 3번 집 안 가구 쓰기: 뜻은 클라이언트가 정한다 (피아노 음·불 켜기 …). 보낸 사람은 이미 화면에 반영했다
        if (now - (p.lastUseAt ?? -Infinity) < USE_INTERVAL_MS) return;
        p.lastUseAt = now;
        return this.broadcast(encodeEvent({ t: "use", sid: p.sid, u: m.u, a: m.a }), p.sid);
      case "hunt":
        // 11/13 함께 사냥: 사냥터 방에서만, 보낸 사람 빼고 같은 방에만 (판정·몬스터는 각자 — 서버는 그림용 신호만 넘긴다)
        if (!this.cfg.hunt || this.peers.size < 2) return;
        if (now - (p.lastHuntAt ?? -Infinity) < HUNT_ACT_INTERVAL_MS) return;
        p.lastHuntAt = now;
        return this.broadcast(
          encodeEvent({ t: "hunt", sid: p.sid, k: m.k, a: m.a, ...(m.w ? { w: m.w } : {}), ...(m.s ? { s: m.s } : {}), ...(m.f ? { f: true as const } : {}) }),
          p.sid,
        );
      case "emo":
        // 5번 이모티콘: 보낸 사람은 이미 화면에 띄웠다 → 나머지에게만
        if (now - (p.lastEmoAt ?? -Infinity) < EMO_INTERVAL_MS) return;
        p.lastEmoAt = now;
        return this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "emo", sid: p.sid, id: m.id }), p.sid);
      case "ride":
        if (now - (p.lastRideAt ?? -Infinity) < RIDE_INTERVAL_MS) return;
        p.lastRideAt = now;
        return this.onRide(p, m.on);
      case "rod":
        if (now - (p.lastRodAt ?? -Infinity) < ROD_INTERVAL_MS) return;
        p.lastRodAt = now;
        return this.onRod(p, m.on);
      case "away":
        if (now - (p.lastAwayAt ?? -Infinity) < AWAY_INTERVAL_MS) return;
        p.lastAwayAt = now;
        return this.onAway(p, m.on, now, m.p, m.h);
      case "mood":
        if (now - (p.lastMoodAt ?? -Infinity) < MOOD_INTERVAL_MS) return;
        p.lastMoodAt = now;
        return this.onMood(p, m.m);
      case "say":
        if (now - p.lastSayAt < SAY_INTERVAL_MS) return;
        p.lastSayAt = now;
        return this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "say", sid: p.sid, id: m.id }));
      case "chat": {
        // 말풍선 채팅: 넘치면 조용히 버린다. 가린 글만 같은 채널·방에 중계하고, 늦게 온 사람용으로 기록에 둔다 (월드 채널은 저장소에도 모아 쓴다. 실내에 있으면 안 보이니 버린다)
        // 11/17 사냥터(실내 장소 hunt)는 예외: 사냥 중에도 채널 채팅을 쓴다 (말풍선 없이 채팅창 [사냥터] 줄). 집·상점 등은 그대로 버린다 (집은 집 방 채팅)
        const hunting = huntChatOk(this.cfg.room, p);
        if ((p.away && !hunting) || !takeChatToken((p.chatBucket ??= newChatBucket()), now)) return;
        // 11/16 채팅은 채널 전체(마을·캠핑장)로 — 줄마다 쓴 사람의 맵을 붙이고, 다른 맵 사람도 채팅창에 이름을 쓰게 이름·딱지를 싣는다
        // 12/10 먼바다에 나가 있으면 [먼바다]
        const camp: { m?: ChatPlace } = hunting ? { m: "hunt" } : this.openZones(now)?.has(p.sid) ? { m: "osea" } : awayTag(mapOfPeer(p));
        // 11/20 닉네임 꾸미기도 싣는다: 다른 맵 사람(착용을 모름)과 늦게 들어온 사람의 채팅창에도 꾸민 이름이 보이게
        const ns = chatNameStyle(p.look);
        // 11/22 새싹(새 이웃) 줄: 쓴 순간 아직 새싹이면
        const tags = { ...(p.staff ? { staff: true as const } : {}), ...(p.mgr ? { mgr: true as const } : {}), ...(ns ? { ns } : {}), ...(sproutOn(p.nb, now) ? { nb: true as const } : {}) };
        const c = this.chatLog(now).push({ sid: p.sid, visitorId: p.visitorId, name: p.name, text: maskChat(m.text), ...tags, ...camp }, now);
        this.host.chatsChanged?.("village");
        this.broadcast(encodeEvent({ t: "chat", sid: p.sid, text: c.text, id: c.id, at: c.at, name: p.name, ...tags, ...camp }), p.sid);
        return this.maybeSquirrels(p, c.text, now);
      }
      case "squirrelsReset":
        // 11/17 운영자만: 다람쥐 쿨다운을 바로 풀고, 남은 시간 0으로 알려 준다
        if (!p.staff) return;
        this.squirrelAt = -Infinity;
        return this.sendTo(p, { t: "squirrelsWait", left: 0 });
      case "whisper":
        return this.onWhisper(p, m.to, m.text, now);
      case "whoOn": {
        // 11/16 최근 귓속말 상대가 지금 이 채널에 있는지 (물어본 이름만 답한다)
        if (this.cfg.room || now - (p.lastWhoOnAt ?? -Infinity) < WHO_ON_INTERVAL_MS) return;
        p.lastWhoOnAt = now;
        const here = new Set([...this.peers.values()].filter((q) => q.conn).map((q) => nameKey(q.name)));
        return this.sendTo(p, { t: "whoOn", on: m.names.filter((n) => here.has(nameKey(n))), off: m.names.filter((n) => !here.has(nameKey(n))) });
      }
      case "goblin":
        return this.onGoblinClaim(p, m.id, now);
      case "megaphone":
        if (now - (p.lastMegaphoneAt ?? -Infinity) < MEGAPHONE_INTERVAL_MS) return;
        p.lastMegaphoneAt = now;
        return this.verifyThenApply(p, "megaphone", m.grant);
      case "map":
        if (this.cfg.room) return;
        if (now - (p.lastMapAt ?? -Infinity) < MAP_INTERVAL_MS) return;
        p.lastMapAt = now;
        return this.onMap(p, m.m, { x: m.x, y: m.y }, now);
      case "tp":
        if (this.cfg.room || !p.staff) return; // 운영자 연결만
        return this.onStaffTp(p, m.sid, m.m, { x: m.x, y: m.y }, now);
      case "snowHold":
        return this.onSnowHold(p, m.h, now);
      case "snowPut":
      case "snowAdd":
      case "snowTake":
      case "snowBreak":
      case "snowmanBreak":
        return this.onSnowAct(p, m, now);
      case "snowball":
        return this.onSnowball(p, m, now);
      case "snowHit":
        return this.onSnowHit(p, m.by, m.n, m.h, now);
      case "dim":
        return this.onDim(p, m.on, now);
      case "snowHitFor":
        return this.onSnowHitFor(p, m.sid, m.h, now);
      case "arJoin":
      case "arLeave":
      case "arReady":
      case "arThrow":
        return this.onArena(p, m, now);
    }
  }

  /** 12/3 눈싸움 배틀존 (arena.ts): 월드 채널 마을에서만, 연결당 간격 */
  private onArena(p: Peer<C>, m: Extract<C2S, { t: "arJoin" | "arLeave" | "arReady" | "arThrow" }>, now: number): void {
    const hall = this.arena;
    if (!hall || mapOfPeer(p) !== "village") return;
    switch (m.t) {
      case "arThrow":
        // 던지기 간격은 서버 판정 (선수마다 ARENA_THROW_SERVER_CD_MS). 출발점은 서버 위치 — 쌓인 걸음 예산만큼 먼저 따라잡는다
        if (!hall.locked(p.visitorId)) return;
        this.chase(p, now);
        return hall.throwBall(p.visitorId, m.a, now);
    }
    if (now - (p.lastArAt ?? -Infinity) < ARENA_JOIN_GAP_MS) return;
    p.lastArAt = now;
    switch (m.t) {
      case "arJoin":
        this.chase(p, now);
        return hall.join(p.visitorId, m.mode, m.stake ?? 0, now, m.tm);
      case "arLeave":
        return hall.leave(p.visitorId, now);
      case "arReady":
        return hall.ready(p.visitorId, m.id, m.ok, now);
    }
  }

  /**
   * 11/18 눈싸움 던지기: 마을·캠핑장 바깥에서 서 있거나 걷는 사람만 (자리·탈것·물속·실내는 아니다), 1분 상한·3초 간격·출발점·거리를 보고
   * 번호를 붙여 같은 맵 다른 사람에게 중계한다 (던진 사람은 이미 그렸다). 겨울판인지는 웹이 본다. 맞음 확인용으로 최근 몇 개만 기억한다
   */
  private onSnowball(p: Peer<C>, m: Extract<C2S, { t: "snowball" }>, now: number): void {
    // 11/18 1분 상한: 받은 메시지는 다 센다 (넘으면 아무것도 하지 않는다)
    const recv = (p.snowRecv ??= []);
    while (recv.length && now - recv[0] >= 60_000) recv.shift();
    if (recv.length >= SNOWBALL_PER_MINUTE) return;
    recv.push(now);
    const map = mapOfPeer(p);
    if (this.cfg.room || p.away || !snowFightMap(map)) return;
    if (p.seatId || p.ride || !snowFightState(p.state)) return;
    // 12/3 배틀존 선수는 경기 중 마을 눈싸움을 못 한다 (arThrow만)
    if (this.arena?.locked(p.visitorId)) return;
    if (now - (p.lastSnowballAt ?? -Infinity) < SNOWBALL_SERVER_INTERVAL_MS) return;
    if (Math.hypot(m.x - p.x, m.y - p.y) > SNOWBALL_START_SLACK) return;
    const d = Math.hypot(m.tx - m.x, m.ty - m.y);
    if (d < 1 || d > SNOWBALL_RANGE_MAX) return;
    p.lastSnowballAt = now;
    const n = (p.snowN = (p.snowN ?? 0) + 1);
    const list = (p.throws ??= []);
    list.push({ n, at: now, map, x: m.x, y: m.y, tx: m.tx, ty: m.ty, hit: false });
    if (list.length > SNOWBALL_KEEP) list.shift();
    this.broadcastMap(map, encodeEvent({ t: "snowball", sid: p.sid, n, x: m.x, y: m.y, tx: m.tx, ty: m.ty }), p.sid);
  }

  /**
   * 11/18 눈싸움 맞음 신고 (판정은 맞은 사람 화면 — 사용자 「모든 사람이 다 맞아야 함」: 앉은 사람·탄 사람도, 실내만 아니면 — 11/29 좌대 위·좌대 자동 낚시 중도 맞는다): 던진 사람이 같은 맵에 있고 그 번호가 최근 던지기이며 아직 아무도 안 맞았고,
   * 맞은 사람 서버 위치가 날아간 길 근처면 같은 맵 모두(맞은 사람·던진 사람 포함)에게 알린다. 한 번 던진 눈은 한 사람만 맞는다
   */
  private onSnowHit(p: Peer<C>, by: number, n: number, h: number | undefined, now: number): void {
    const map = mapOfPeer(p);
    if (this.cfg.room || p.away || by === p.sid || !snowFightMap(map)) return;
    if (now - (p.lastSnowHitAt ?? -Infinity) < SNOWBALL_HIT_INTERVAL_MS) return;
    const q = this.peers.get(by);
    if (!q || mapOfPeer(q) !== map) return;
    const th = q.throws?.find((x) => x.n === n);
    if (!th || th.hit || th.map !== map || now - th.at > SNOWBALL_HIT_WINDOW_MS) return;
    if (snowSegDist(p.x, p.y, th.x, th.y, th.tx, th.ty) > SNOWBALL_HIT_SLACK) return;
    p.lastSnowHitAt = now;
    th.hit = true;
    this.broadcastMap(map, encodeEvent({ t: "snowHit", sid: p.sid, by, n, ...(h !== undefined ? { h } : {}) }));
  }

  /**
   * 12/5 화면이 꺼졌다·켜졌다 (탭 숨김·창 내림·폰 화면 끔 — 그 사람 화면은 게임 루프가 멈춰 맞음을 판정하지 못한다. 자동 낚시는 서버에서 계속 돈다).
   * 월드 채널만. 같은 맵 다른 사람에게 dim, 늦게 온 사람은 PeerInfo.dim. 꺼진 동안은 던진 사람 화면이 대신 판정한다 (onSnowHitFor)
   */
  private onDim(p: Peer<C>, on: boolean, now: number): void {
    if (this.cfg.room || !!p.dim === on) return;
    if (now - (p.lastDimAt ?? -Infinity) < DIM_INTERVAL_MS) return;
    p.lastDimAt = now;
    p.dim = on ? true : undefined;
    this.save(p);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "dim", sid: p.sid, on }), p.sid);
  }

  /**
   * 12/5 대신 맞음 신고: 던진 사람(p) 화면에서 p의 공이 화면 꺼진 sid의 몸에 닿았다. onSnowHit과 같은 검증 (같은 맵, 최근 던지기, 아직 안 맞음,
   * 맞은 사람 서버 위치가 날아간 길 근처, 실내 아님, 간격) + 맞은 사람이 정말 화면 꺼짐(dim)일 때만 — 화면 켜진 사람은 지금처럼 본인 화면이 판정한다.
   * 던진 사람은 번호를 모르니 아직 안 맞은 최근 던지기 중 그 사람 근처를 지난 가장 오래된 것으로 친다. 받으면 같은 맵 모두에게 snowHit (본인 신고와 똑같이)
   */
  private onSnowHitFor(p: Peer<C>, sid: number, h: number | undefined, now: number): void {
    const map = mapOfPeer(p);
    if (this.cfg.room || p.away || sid === p.sid || !snowFightMap(map)) return;
    if (now - (p.lastSnowHitForAt ?? -Infinity) < SNOWBALL_HIT_INTERVAL_MS) return;
    const q = this.peers.get(sid);
    if (!q || !q.dim || q.away || mapOfPeer(q) !== map || q.state === STATE.dive) return;
    const th = p.throws?.find((x) => !x.hit && x.map === map && now - x.at <= SNOWBALL_HIT_WINDOW_MS && snowSegDist(q.x, q.y, x.x, x.y, x.tx, x.ty) <= SNOWBALL_HIT_SLACK);
    if (!th) return;
    p.lastSnowHitForAt = now;
    th.hit = true;
    this.broadcastMap(map, encodeEvent({ t: "snowHit", sid: q.sid, by: p.sid, n: th.n, ...(h !== undefined ? { h } : {}) }));
  }

  /** 11/17 캠핑장에 들어왔다: 지금 서 있는 눈사람과 11/18 쌓는 중인 덩이 (+ 11/26 누가 켜고 끈 아궁이 불) */
  private sendSnowmen(p: Peer<C>, now: number): void {
    this.sendTo(p, { t: "snowmen", list: this.snowmen.all(now), stacks: this.stacks.all(now, this.inCamp) });
    this.sendCampFires(p, now);
  }

  /**
   * 11/26 촌캉스 아궁이 불 (월드 채널 use "ag{터}"). 캠핑장에 있고(실내 아님) 그 촌캉스 마당 근처에 서 있는 사람만,
   * 사람마다 CAMP_FIRE_INTERVAL_MS에 한 번. 채널이 터마다 마지막 상태를 기억해 늦게 온 사람에게도 보낸다 (campFire.ts)
   */
  private onCampFire(p: Peer<C>, u: string, a: number, now: number): void {
    if (!this.snowOk(p)) return;
    if (now - (p.lastFireAt ?? -Infinity) < CAMP_FIRE_INTERVAL_MS) return;
    const lot = campFireLotFor(u, p.x, p.y);
    if (lot === null) return;
    p.lastFireAt = now;
    const on = a > 0;
    this.campFires.set(lot, on, now);
    this.broadcastMap("camp", encodeEvent({ t: "use", sid: p.sid, u: campFireUseId(lot), a: on ? 1 : 0 }), p.sid);
  }

  /** 기억하는 아궁이 불을 p에게 (sid 0 = 누가 켰는지 모름 — 화면은 불만 바꾼다) */
  private sendCampFires(p: Peer<C>, now: number): void {
    for (const [lot, on] of this.campFires.fresh(now)) this.sendTo(p, { t: "use", sid: 0, u: campFireUseId(lot), a: on ? 1 : 0 });
  }

  /** 캠핑장에서 눈을 만질 수 있는 사람인지 (월드 채널 캠핑장, 실내 아님) */
  private snowOk(p: Peer<C>): boolean {
    return !this.cfg.room && mapOfPeer(p) === "camp" && !p.away;
  }

  /**
   * 11/18 들고 있는 눈덩이가 바뀌었다 (집기·크기·굴리기·버리기). 같은 캠핑장 다른 사람에게만 알리고, 늦게 온 사람은 PeerInfo.snow로 받는다.
   * 웹은 바뀔 때만 SNOW_HOLD_SEND_MS 넘게 띄워 보낸다 → 이보다 잦으면 버린다 (도배 방지)
   */
  private onSnowHold(p: Peer<C>, h: SnowHold | null, now: number): void {
    if (!this.snowOk(p)) return;
    if (now - (p.lastSnowHoldAt ?? -Infinity) < SNOW_HOLD_INTERVAL_MS) return;
    p.lastSnowHoldAt = now;
    if (sameHold(p.snow, h)) return;
    this.setHold(p, h ?? undefined);
    this.broadcastMap("camp", encodeEvent({ t: "snowHold", sid: p.sid, h }), p.sid);
  }

  /** 들고 있는 눈덩이를 바꿔 적는다 (알림은 부른 쪽이) */
  private setHold(p: Peer<C>, h: SnowHold | undefined): void {
    p.snow = h;
    this.save(p);
  }

  /**
   * 11/18 덩이 내려놓기(snowPut)·올리기(snowAdd)·다시 들기(snowTake)·11/26 허물기(snowBreak·다 세운 눈사람 snowmanBreak). 자리·간격·주인·쌓는 순서를 서버가 보고,
   * 받으면 같은 캠핑장 모두(주인 포함 — 확인)에게 snowStack·snowStackGone, 세 단째를 올리면 그 자리에 눈사람을 세운다 (snowman.st).
   * 거절은 보낸 사람에게만 snowmanDenied (+ 내 덩이면 지금 모양을 다시 — 웹이 미리 바꾼 화면을 맞춘다. 없는 덩이면 snowStackGone,
   * 남의 덩이면 더 보내지 않는다 — 그 모양은 이미 모두가 받았다)
   */
  private onSnowAct(p: Peer<C>, m: Extract<C2S, { t: "snowPut" | "snowAdd" | "snowTake" | "snowBreak" | "snowmanBreak" }>, now: number): void {
    if (!this.snowOk(p)) return;
    const a: SnowAct = m.t === "snowPut" ? "put" : m.t === "snowAdd" ? "add" : m.t === "snowTake" ? "take" : "break";
    const id = m.t === "snowPut" ? undefined : m.id;
    const deny = (why: SnowmanDenyWhy) => {
      this.sendTo(p, { t: "snowmanDenied", why, a, ...(id ? { id } : {}) });
      // 눈사람 허물기는 덩이 모양을 다시 보낼 것이 없다
      if (!id || m.t === "snowmanBreak") return;
      const st = this.stacks.mine(p.visitorId, id);
      if (st) this.sendTo(p, { t: "snowStack", st });
      else if (!this.stacks.has(id)) this.sendTo(p, { t: "snowStackGone", id, sid: p.sid });
    };
    if (now - (p.lastSnowActAt ?? -Infinity) < SNOW_ACT_INTERVAL_MS) return deny("wait");
    // 11/18 보안: 1분에 SNOW_ACTS_PER_MINUTE번까지 (놓고 들기 반복으로 저장·방송을 늘리는 것 방지)
    const acts = (p.snowActs ?? []).filter((at) => now - at < 60_000);
    p.snowActs = acts;
    if (acts.length >= SNOW_ACTS_PER_MINUTE) return deny("wait");
    acts.push(now);
    this.stacks.prune(now, this.inCamp);
    // 11/26 다 세운 내 눈사람 허물기 (웹은 길게 눌러야 보낸다): 세운 사람만, 가까이에서. 저장하고 모두에게 snowmanGone.brk (눈가루)
    if (m.t === "snowmanBreak") {
      const r = this.snowmen.dismantle(p.visitorId, m.id, p.x, p.y, now);
      if (!r.ok) return deny(r.why);
      p.lastSnowActAt = now;
      this.host.snowmenChanged?.(this.snowmen.snapshot());
      return this.broadcastMap("camp", encodeEvent({ t: "snowmanGone", id: m.id, brk: true }));
    }
    // 11/26 허물기: 내 덩이만, 서 있는 자리 가까이에서. 손은 그대로 (들고 있던 것도 그대로) — 모두에게 brk (눈가루)
    if (m.t === "snowBreak") {
      const r = this.stacks.dismantle(p.visitorId, m.id, p.x, p.y);
      if (!r.ok) return deny(r.why);
      p.lastSnowActAt = now;
      this.stacksChanged();
      return this.broadcastMap("camp", encodeEvent({ t: "snowStackGone", id: r.st.id, sid: p.sid, brk: true }));
    }
    if (m.t === "snowTake") {
      const r = this.stacks.take(p.visitorId, m.id, now);
      if (!r.ok) return deny(r.why);
      p.lastSnowActAt = now;
      this.setHold(p, { s: r.s });
      this.stacksChanged();
      if (r.st) return this.broadcastMap("camp", encodeEvent({ t: "snowStack", st: r.st, h: r.s }));
      return this.broadcastMap("camp", encodeEvent({ t: "snowStackGone", id: m.id, sid: p.sid, took: r.s }));
    }
    if (m.t === "snowPut") {
      const r = this.stacks.put(p.visitorId, p.sid, m.x, m.y, m.s, now, this.snowmen.spots(now));
      if (!r.ok) return deny(r.why);
      p.lastSnowActAt = now;
      this.setHold(p, undefined);
      this.stacksChanged();
      for (const g of r.gone) this.broadcastMap("camp", encodeEvent({ t: "snowStackGone", id: g, sid: p.sid }));
      return this.broadcastMap("camp", encodeEvent({ t: "snowStack", st: r.st }));
    }
    const cur = this.stacks.mine(p.visitorId, m.id);
    if (!cur) return deny("lost");
    const sizes: SnowBall[] = [...cur.sizes, m.s];
    // 세 단째: 눈사람을 세울 수 있을 때만 올린다 (못 세우면 두 단 그대로 — 웹은 머리를 다시 든다)
    if (sizes.length === 3) {
      if (now - (p.lastSnowmanAt ?? -Infinity) < SNOWMAN_BUILD_INTERVAL_MS) return deny("wait");
      const st = this.stacks.add(p.visitorId, m.id, m.s, now);
      if (!st.ok) return deny(st.why);
      if (!SnowStackYard.done(st.st)) return; // 크기 순서는 add가 이미 봤다 (세 단이면 언제나 몸통·배·머리)
      const seed = Math.floor((this.host.random ? this.host.random() : Math.random()) * 0x7fffffff);
      // 11/18 사용자 「내 위치에서 멀어도 상관없게」: 서버 위치와의 거리는 보지 않는다 (자리 판정·간격·4초 간격만)
      const r = this.snowmen.build(p.visitorId, p.name, cur.x, cur.y, now, seed);
      if (!r.ok) {
        this.stacks.take(p.visitorId, m.id, now);
        return deny(r.why);
      }
      p.lastSnowActAt = now;
      p.lastSnowmanAt = now;
      this.stacks.remove(m.id);
      this.setHold(p, undefined);
      this.stacksChanged();
      this.host.snowmenChanged?.(this.snowmen.snapshot());
      this.broadcastMap("camp", encodeEvent({ t: "snowman", s: r.s, sid: p.sid, st: m.id }));
      for (const g of r.gone) this.broadcastMap("camp", encodeEvent({ t: "snowmanGone", id: g }));
      return;
    }
    const r = this.stacks.add(p.visitorId, m.id, m.s, now);
    if (!r.ok) return deny(r.why);
    p.lastSnowActAt = now;
    this.setHold(p, undefined);
    this.stacksChanged();
    this.broadcastMap("camp", encodeEvent({ t: "snowStack", st: r.st }));
  }

  private stacksChanged(): void {
    this.host.snowStacksChanged?.(this.stacks.snapshot());
  }

  /** 11/18 캠핑장을 떠났다 (다른 맵·퇴장): 들고 있던 눈덩이를 지우고, 쌓던 덩이를 캠핑장 사람들에게서 지운다 */
  private leaveSnow(p: Peer<C>): void {
    p.snow = undefined;
    const gone = this.stacks.dropOwner(p.visitorId);
    if (!gone.length) return;
    this.stacksChanged();
    for (const st of gone) this.broadcastMap("camp", encodeEvent({ t: "snowStackGone", id: st.id, sid: st.sid }), p.sid);
  }

  /**
   * 11/16 이스터에그 「다람쥐를 뿌려라」: 중계된 (가린) 채팅 줄이 주문이면, 채널 쿨다운이 지났을 때 채널 전체(모든 맵, 실내 포함 — 보낸 사람도)에 squirrels.
   * 쿨다운은 DO 메모리에만 (잠들었다 깨면 처음부터 — 괜찮다). 방(집·사냥터)에서 친 줄은 보지 않는다
   */
  private maybeSquirrels(p: Peer<C>, text: string, now: number): void {
    if (this.cfg.room || !isSquirrelRainChat(text)) return;
    if (!squirrelRainReady(this.squirrelAt, now)) {
      // 11/17 쿨다운 중: 운영자에게만 남은 시간을 알려 준다 (다른 사람에게는 아무 반응 없음)
      if (p.staff) this.sendTo(p, { t: "squirrelsWait", left: squirrelRainLeftMs(this.squirrelAt, now) });
      return;
    }
    this.squirrelAt = now;
    const seed = Math.floor((this.host.random ? this.host.random() : Math.random()) * 0x7fffffff);
    this.broadcast(encodeEvent({ t: "squirrels", by: p.name, seed, at: now }));
  }

  /**
   * 11/16 귓속말: 같은 채널(마을·캠핑장 모두) 접속자 한 사람에게만. 채팅과 같은 토큰 버킷·가리기를 쓰고, 기록(chatLog)·말풍선에는 남기지 않는다.
   * 받는 사람은 "to text"를 접속자 이름으로 다시 맞춰 고른다 (공백 든 이름 — 가장 긴 이름). 실내에 있어도 주고받는다 (말풍선이 아니라 채팅창 줄이라).
   * 재연결 유예 중(소켓 없음)인 사람은 없는 것으로 본다. 보낸 사람에게도 같은 줄을 돌려준다 (가린 글 그대로 채팅창에)
   */
  private onWhisper(p: Peer<C>, to: string, text: string, now: number): void {
    if (this.cfg.room || !takeChatToken((p.chatBucket ??= newChatBucket()), now)) return;
    const online = [...this.peers.values()].filter((q) => q.conn);
    const hit = matchWhisperTarget(`${to} ${text}`, online, (q) => q.name);
    if (!hit) return this.sendTo(p, { t: "whisperFail", to, why: "absent" });
    const q = hit.target;
    if (q.sid === p.sid) return this.sendTo(p, { t: "whisperFail", to, why: "self" });
    const data = encodeEvent({
      t: "whisper",
      id: `w${now.toString(36)}.${(++this.whisperSeq).toString(36)}`,
      at: now,
      from: p.sid,
      fromName: p.name,
      to: q.sid,
      toName: q.name,
      text: maskChat(hit.text),
      ...(p.staff ? { staff: true as const } : {}),
      ...(p.mgr ? { mgr: true as const } : {}),
      ...(q.staff ? { toStaff: true as const } : {}),
      ...(q.mgr ? { toMgr: true as const } : {}),
    });
    if (q.conn) this.host.send(q.conn, data);
    if (p.conn) this.host.send(p.conn, data);
  }

  /**
   * 11/15 맵 옮기기 (버스): 연결은 그대로, 같은 채널 안에서 마을 ↔ 캠핑장.
   * 허락(토큰 camp)이 없거나 그 맵 범위 밖이면 지금 맵 그대로 mapped (클라이언트가 되돌린다).
   * 같은 맵이면 순간이동처럼 자리만 옮기고 mapped. 다른 맵이면 switchMap + mapped + 그 맵 채팅 기록
   */
  private onMap(p: Peer<C>, target: MapId, at: Point, now: number): void {
    const cur = mapOfPeer(p);
    // 12/3 배틀존 선수는 경기 중 같은 맵 안 옮기기(순간이동)를 받지 않는다.
    // 12/4 다른 맵(버스·친구에게 가기)도 받지 않는다 — 준비 확인 「준비」부터 경기 끝 화면까지 (지금 맵 그대로 mapped → 화면이 되돌린다)
    // 12/9 요트 2차: 항해 중인 배의 손님은 맵 옮기기·순간이동을 못 한다 (1차엔 늘 통과)
    const ok = mapAllowed(target, p) && inMapBounds(target, at.x, at.y) && !this.arena?.travelLocked(p.visitorId) && !this.yachtLocked(p);
    if (ok && target === cur) {
      if (p.seatId) this.releaseSeat(p);
      // 12/9 갑판 위에서 같은 맵 다른 곳으로 (친구한테 가기 등) → 배에서 내린 것으로 (탄 배 칸 안이면 갑판 안으로)
      p.x = at.x;
      p.y = at.y;
      this.yachtWarped(p, now);
      at = { x: p.x, y: p.y };
      if (p.state === STATE.sitChair || p.state === STATE.sitGround || spotKindOfState(p.state)) p.state = STATE.idle;
      p.x = p.tx = at.x;
      p.y = p.ty = at.y;
      this.chasing.delete(p.sid);
      p.budget = new MoveBudget(now);
      this.markDirty(p);
    } else if (ok) {
      this.switchMap(p, target, this.clearOfSeats(at, p.sid, target), now, "mapReq");
    }
    const map = mapOfPeer(p);
    this.sendTo(p, { t: "mapped", m: map, peers: this.othersOf(p), seats: this.seatsOf(map) });
    if (ok && target !== cur && map === "camp") this.sendSnowmen(p, now);
    if (ok) this.deckArrive(p, target !== cur, now); // 12/9 캠핑장 좌대·바닷가 양식장 (마을은 없다)
    if (ok) this.yachtArrive(p, target !== cur, now);
    if (ok && target !== cur) this.sendChatLog(p, now);
    if (ok && target !== cur && map === "village") this.arena?.greet(p.sid);
    // 12/3 같은 맵 옮기기·마을 도착 자리가 울타리 안이면 입구 밖으로
    if (ok && map === "village") this.arena?.guard(p.visitorId, now);
  }

  /**
   * 11/20 운영자 순간이동 (staffTp.ts): sid 옆 at으로. 친구 여부·쿨다운 없이 (겹친 요청만 STAFF_TP_GAP_MS로 거른다).
   * 상대가 없거나 실내(away)거나 at이 상대 서버 위치에서 STAFF_TP_NEAR_PX보다 멀면 tpNo. 내가 실내여도 받지 않는다.
   * want = 화면이 생각한 상대 맵: 지금 맵과 다르면(맵 옮기기 중) 결과와 상관없이 mapped로 답한다 (onMap과 같은 약속).
   * 떠난 자리·도착한 자리에 tpFx (각 맵 사람들에게, 나 빼고 — 내 화면은 직접 그린다)
   */
  private onStaffTp(p: Peer<C>, sid: number, want: MapId, at: Point, now: number): void {
    const cur = mapOfPeer(p);
    const crossing = want !== cur;
    const deny = (why: StaffTpDenyWhy) => {
      this.sendTo(p, { t: "tpNo", why });
      if (crossing) this.sendTo(p, { t: "mapped", m: cur, peers: this.othersOf(p), seats: this.seatsOf(cur) });
    };
    if (now - (p.lastTpAt ?? -Infinity) < STAFF_TP_GAP_MS) return crossing ? deny("far") : undefined;
    p.lastTpAt = now;
    const q = this.peers.get(sid);
    if (!q || q === p) return deny("gone");
    if (q.away) return deny("inside");
    // 12/12 요트에 타 있으면(정박 중 갑판 포함) 받지 않는다 — 먼바다면 상대 서버 위치가 바닷가 맵 밖(OPEN_SEA)이다
    if (this.yachts.size && this.yachts.deckOf(q.visitorId)) return deny("yacht");
    const target = mapOfPeer(q);
    // 그사이 상대가 다른 맵으로 갔으면 받지 않는다 (화면이 다시 고른다). 버스 안(away)은 맵 옮기기 중일 때만
    if (target !== want || (p.away && !crossing)) return deny("far");
    if (Math.hypot(at.x - q.x, at.y - q.y) > STAFF_TP_NEAR_PX || !inMapBounds(target, at.x, at.y) || !mapAllowed(target, p)) return deny("far");
    const from = { x: Math.round(p.x), y: Math.round(p.y) };
    p.lastTeleportAt = now;
    if (target === cur) {
      if (p.seatId) this.releaseSeat(p);
      if (p.state === STATE.sitChair || p.state === STATE.sitGround || spotKindOfState(p.state)) p.state = STATE.idle;
      p.x = p.tx = at.x;
      p.y = p.ty = at.y;
      this.chasing.delete(p.sid);
      p.budget = new MoveBudget(now);
      this.markDirty(p);
      this.deckBlocked(p, p.x, p.y, now);
    } else {
      p.lastMapAt = now;
      this.switchMap(p, target, this.clearOfSeats(at, p.sid, target), now, "staffTp");
    }
    // 떠난 자리: 맵을 옮기는 중이면 이미 숨어 있지만(버스 안) 사라진 자리 그대로라 거기에
    this.broadcastMap(cur, encodeEvent({ t: "tpFx", sid: p.sid, x: from.x, y: from.y, k: "out" }), p.sid);
    this.broadcastMap(target, encodeEvent({ t: "tpFx", sid: p.sid, x: Math.round(p.x), y: Math.round(p.y), k: "in" }), p.sid);
    if (crossing) {
      this.sendTo(p, { t: "mapped", m: target, peers: this.othersOf(p), seats: this.seatsOf(target) });
      if (target === "camp") this.sendSnowmen(p, now);
      this.deckArrive(p, true, now);
      this.yachtArrive(p, true, now);
      if (target === "village") this.arena?.greet(p.sid);
      this.sendChatLog(p, now);
    }
    if (target === "village") this.arena?.guard(p.visitorId, now);
  }

  /**
   * 맵을 옮긴다 (본인에게는 보내지 않는다 — 부른 쪽이 mapped·welcome으로 알린다).
   * 좌석(배 낚싯대·벤치 상태 포함)을 놓고 실내 표시를 끄고, 옛 맵 사람들에게 leave, 새 맵 사람들에게 join.
   * 위치는 속도 검증 없이 바로 (순간이동과 같다). 타는 펫은 그대로 탄다
   */
  private switchMap(p: Peer<C>, target: MapId, to: Point, now: number, cause: MapCause): void {
    const from = mapOfPeer(p);
    // 11/27 기록 (월드 채널만 — 방은 맵이 없다)
    if (!this.cfg.room && from !== target) this.host.mapMoved?.(p.visitorId, from, target, cause);
    // 12/9 요트 갑판에서 다른 맵으로 → 배에서 내린 것으로 (주인이면 손님 모두 부잔교로)
    this.yachtLeave(p, "self", now, false);
    if (p.seatId) this.releaseSeat(p, "map");
    if (p.state === STATE.sitChair || p.state === STATE.sitGround || spotKindOfState(p.state)) p.state = STATE.idle;
    if (from === "camp" && !this.cfg.room) this.leaveSnow(p);
    // 12/3 마을을 떠나면 배틀존 줄에서 뺀다
    if (from === "village" && target !== "village") this.arena?.drop(p.visitorId, now);
    p.away = undefined;
    p.place = undefined;
    p.house = undefined;
    p.x = p.tx = to.x;
    p.y = p.ty = to.y;
    this.chasing.delete(p.sid);
    this.dirty.delete(p.sid); // 새 맵 사람들은 join으로 지금 자리를 받는다
    p.budget = new MoveBudget(now);
    this.broadcastMap(from, encodeEvent({ t: "leave", sid: p.sid }), p.sid);
    p.map = target === "village" ? undefined : target;
    this.broadcastMap(target, encodeEvent({ t: "join", ...this.info(p) }), p.sid);
    this.save(p);
    this.host.liveChanged?.(true);
  }

  /** 월드 채널은 그 사람이 있는 맵 범위, 방은 크기를 모르므로 u16 범위만 */
  private inBounds(x: number, y: number, map: MapId): boolean {
    return this.cfg.room ? x >= 0 && x <= 0xffff && y >= 0 && y <= 0xffff : inMapBounds(map, x, y);
  }

  /**
   * 11/22 기다리는 look 증서를 토큰이 있으면 반영하고, 없으면 tick에서 다시 본다 (검증 CPU·브로드캐스트는 토큰만큼만).
   * 연결이 없으면 버린다 (다시 붙으면 클라이언트가 지금 착용 증서를 다시 보낸다)
   */
  private flushLook(p: Peer<C>, now: number): void {
    const grant = p.lookPending;
    if (grant === undefined || !p.conn) {
      p.lookPending = undefined;
      this.lookWaiting.delete(p.sid);
      return;
    }
    if (!takeLookToken((p.lookBucket ??= newLookBucket()), now)) {
      if (!this.lookWaiting.has(p.sid)) {
        this.lookWaiting.add(p.sid);
        this.host.requestTick();
      }
      return;
    }
    p.lookPending = undefined;
    this.lookWaiting.delete(p.sid);
    this.verifyThenApply(p, "look", grant);
  }

  /** 증서 검증(HMAC, 비동기)은 연결당 간격을 통과한 뒤에만 한다 — 검증 CPU를 아끼려고. */
  private verifyThenApply(p: Peer<C>, kind: Grant["kind"], grant: string): void {
    const conn = p.conn;
    if (!conn) return;
    this.host.verifyGrant(grant).then(
      (g) => {
        if (g?.kind === kind) this.applyGrant(conn, g);
      },
      () => {},
    );
  }

  /** 검증된 증서를 반영한다. 다른 사람 앞으로 발급된 증서이거나 그 사이 연결이 바뀌었으면 무시 */
  applyGrant(conn: C, g: Grant): void {
    const sid = this.bySocket.get(conn);
    const p = sid === undefined ? undefined : this.peers.get(sid);
    if (!p || g.visitorId !== p.visitorId) return;
    if (g.kind === "look") {
      // 31번: 운영자 전용 꾸미기·몸은 입장 토큰이 운영자(staff)인 연결만 (아니면 빼고 후드 유령)
      // 11/16 매니저: 새 웹이 낸 증서는 지금 매니저인지(1·0)도 싣는다 (옛 증서엔 없으니 그대로). 매니저 전용 칭호는 매니저일 때만
      if (g.mgr !== undefined) p.mgr = g.mgr ? true : undefined;
      p.look = mgrGateLook(staffGateLook(g.look, !!p.staff), !!p.mgr);
      // 46·25번: 새 웹이 낸 증서는 염색·몸 모양도 싣는다 (옛 증서엔 없으니 그대로 둔다)
      if (g.dye !== undefined) p.dye = hasDye(g.dye) ? g.dye : undefined;
      if (g.body !== undefined) p.body = staffGateBody(g.body, !!p.staff);
      // 주간 1위: 새 웹이 낸 증서는 지금 1위 값(0 = 1위 아님, 오라 끔 표시 포함)도 싣는다 (옛 증서엔 없으니 그대로 둔다)
      if (g.champ !== undefined) p.champ = g.champ || undefined;
      this.save(p);
      this.host.liveChanged?.(true);
      const extra = { ...(g.dye !== undefined ? { dye: p.dye ?? {} } : {}), ...(g.body !== undefined ? { body: p.body } : {}), ...(g.champ !== undefined ? { champ: p.champ ?? 0 } : {}), ...(g.mgr !== undefined ? { mgr: p.mgr ? (1 as const) : (0 as const) } : {}) };
      // 11/17 새 펫은 옛 화면용 비슷한 펫을 덧붙여 보낸다 (protocol PET_FALLBACK — 저장하는 p.look은 그대로)
      this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "look", sid: p.sid, look: lookWithPetFallback(p.look), ...extra }));
      // 타던 펫을 집에 두거나 타지 못하는 펫으로 바꿨으면 내린다
      if (p.ride && !ridePetOfLook(p.look)) this.clearRide(p);
      return;
    }
    if (g.kind === "megaphone") return this.applyMegaphone(g);
    if (g.kind === "cook") {
      // 12/1 요리 꾸미기 버프: 목록 전체를 바꾼다 (같은 칸은 새 것, 끝난 것은 증서가 이미 뺐다)
      const ck = sanitizeCookFx(g.ck);
      p.ck = ck.length ? ck : undefined;
      this.save(p);
      this.host.liveChanged?.(true);
      this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "cook", sid: p.sid, ck }));
      return;
    }
    if (g.kind === "share") {
      // 12/4 모닥불 나눠먹기: 보낸 사람이 지금 그 모닥불 옆일 때만, 한 나눔은 한 번만 (다시 붙어 또 보내도)
      const now = Date.now();
      const spot = shareSpotOf(g, p, this.cfg.room ? undefined : this.host.channelNo?.(), now);
      if (!spot || !this.host.claimNonce(`s:${g.id}`, g.until)) return;
      const msg = encodeEvent({ t: "cookShare", ...shareOfferOf(g, p.sid) });
      const to = shareTargets(this.peers.values(), p, spot).filter((q) => q.conn);
      for (const q of to) this.host.send(q.conn!, msg);
      if (to.length) this.sendTo(p, { t: "cookShared", n: to.length });
      return;
    }
    if (g.kind === "yacht") return this.yachtBoard(p, g, Date.now());
    if (g.kind === "raft" || g.kind === "farm") {
      const ch = this.host.channelNo?.();
      if (this.cfg.room || (ch !== undefined && ch !== g.ch)) return;
      const k = g.kind;
      // 11/29 nonce가 있는 증서(새 웹)는 한 번만 — 옛 웹 증서는 예전처럼 덮어쓴다 (12/9 양식장 증서는 늘 nonce, 한 번만 키는 f:)
      if (!g.nonce) return this.setDeck(k, p.visitorId, p.name, g.n, g.until, Date.now());
      const once = `${k === "raft" ? "r" : "f"}:${g.nonce}`;
      return this.claimOnce(p, [once, g.exp * 1000], [once, g.exp * 1000], () => this.setDeck(k, p.visitorId, p.name, g.n, g.until, Date.now()));
    }
    if (g.kind === "bbq") {
      // 한 접시는 한 번만 (같은 증서를 다시 보내도 늘어나지 않는다). 11/29 다른 채널에서도
      const once = `b:${g.nonce}`;
      return this.claimOnce(p, [once, Math.max(g.until, g.exp * 1000)], [once, g.exp * 1000], () => this.applyBbq(p, g));
    }
    if (g.kind !== "firework") return; // 고블린 증서는 실시간 서버가 내주기만 한다 (받지 않는다)
    const showMs = fireworkShowMs(g.item);
    const wait = showMs > 0 ? Math.max(0, (this.showUntil.get(mapOfPeer(p)) ?? 0) - Date.now()) : 0;
    if (wait > FIREWORK_SHOW_QUEUE_MS) return this.sendTo(p, { t: "fireworkBusy", left: wait }); // nonce는 남겨 둔다
    // 이미 쏜 폭죽이면 아무 일도 없다 (11/29 다른 채널에서 쏜 것도)
    this.claimOnce(p, [g.nonce, g.exp * 1000], [`f:${g.nonce}`, g.exp * 1000], () => {
      const map = mapOfPeer(p);
      const now = Date.now();
      const w = showMs > 0 ? Math.max(0, (this.showUntil.get(map) ?? 0) - now) : 0;
      if (showMs > 0) this.showUntil.set(map, now + w + showMs);
      this.broadcastMap(map, encodeEvent({ t: "firework", sid: p.sid, item: g.item, x: p.x, y: p.y, ...(w > 0 ? { w } : {}) }));
    });
  }

  /**
   * 11/29 증서 한 번만: 이 채널 기록(claimNonce) → 로비 기록(claimGlobal, 채널을 건너) 둘 다 처음일 때만 go.
   * 로비를 기다리는 사이 그 사람이 나갔으면(자리가 바뀜) 하지 않는다. local·global = [키, 기억할 시각 ms]
   */
  private claimOnce(p: Peer<C>, local: [string, number], global: [string, number], go: () => void): void {
    if (!this.host.claimNonce(local[0], local[1])) return;
    const claim = this.host.claimGlobal;
    if (!claim) return go();
    claim(global[0], global[1]).then(
      (ok) => {
        if (ok && this.peers.get(p.sid) === p) go();
      },
      () => {
        if (this.peers.get(p.sid) === p) go();
      },
    );
  }

  /** 바베큐 한 접시·한 잔 효과 (증서 한 번만 확인을 지난 뒤) */
  private applyBbq(p: Peer<C>, g: Extract<Grant, { kind: "bbq" }>): void {
    // 효과는 갈래마다 따로 겹친다 (커지기·빨라지기·취기) — 같은 갈래만 새 것이 덮어쓴다
    const kind = bbqItem(g.item)?.kind;
    const tipsy = kind === "drunk" || kind === "sober";
    if (tipsy && g.lv !== undefined && g.at !== undefined) p.drunk = g.lv > 0 ? { lv: g.lv, at: g.at } : undefined;
    else if (kind === "speed") p.spd = { i: g.item, u: g.until };
    else p.bbq = { i: g.item, u: g.until };
    this.save(p);
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "bbq", sid: p.sid, i: g.item, u: g.until, ...(tipsy && g.lv !== undefined && g.at !== undefined ? { lv: g.lv, at: g.at } : {}) }));
    // 커졌으면 타고 있던 것에서 내린다 (클라이언트는 타는 동안 못 먹게 막지만, 서버도 "커진 채로 타기"가 없게 맞춘다)
    if (kind === "grow" && (bbqItem(g.item)?.scale ?? 1) > 1) {
      this.clearRide(p);
      const seat = p.seatId ? this.slotIn(mapOfPeer(p), p.seatId) : undefined;
      if (seat && isRideSpotKind(seat.kind)) {
        this.releaseSeat(p, "big");
        if (p.state === seat.state) p.state = STATE.idle;
        this.markDirty(p);
      }
    }
  }

  /**
   * 23번 확성기: 서명된 닉네임·문장을 그대로 이 채널 모두(보낸 사람 포함)에게 보낸다. nonce는 채널마다 한 번만.
   * scope=channel이면 증서의 채널이 이 채널이어야 하고, all이면 다른 열린 채널에도 전한다(호스트가 nonce로 중복을 막는다)
   */
  private applyMegaphone(g: Extract<Grant, { kind: "megaphone" }>): void {
    const ch = this.host.channelNo?.();
    if (g.scope === "channel" && ch !== undefined && ch !== g.ch) return;
    if (!this.host.claimNonce(`m:${g.nonce}`, g.exp * 1000)) return; // 이미 외친 확성기
    const data = encodeEvent({ t: "megaphone", id: g.nonce, name: g.name, text: g.text, scope: g.scope, ch: g.ch, at: Date.now(), ...(g.staff ? { staff: true as const } : {}), ...(g.mgr ? { mgr: true as const } : {}) });
    this.broadcast(data);
    if (g.scope === "all") this.host.relayMegaphone?.(g.nonce, g.exp * 1000, data);
  }

  /** 다른 채널에서 전해 온 모든 채널 확성기 (RPC). 같은 nonce는 한 번만 방송한다. 방은 받지 않는다 */
  relayedMegaphone(nonce: string, until: number, data: string): boolean {
    if (this.cfg.room || !this.host.claimNonce(`m:${nonce}`, until)) return false;
    this.broadcast(data);
    return true;
  }

  /**
   * 11/17 확성기 창 고정 공지가 바뀌었다 (Worker의 /internal/pin → RPC). 이 채널 모두에게 그대로 한 번 보낸다.
   * 같은 내용을 두 번 받아도 화면은 같은 칸을 덮어쓸 뿐이라 nonce를 따로 잡지 않는다. 방은 받지 않는다 (월드 채널 소켓이 받는다)
   */
  relayedPin(data: string): boolean {
    if (this.cfg.room) return false;
    this.broadcast(data);
    return true;
  }

  /**
   * 11/26 집 바뀜 알림 (Worker의 /internal/homes → RPC). 구역마다 HOMES_GAP_MS에 한 번만 이 채널 모두에게 homes 한 줄,
   * 그 사이 알림은 가장 새 v로 묶어 둔다 → flushIn ms 뒤 flushHomes를 불러야 한다 (null이면 기다리는 것 없음). 방은 받지 않는다
   */
  relayHomes(zone: HomesZone, v: number, now: number): { ok: boolean; flushIn: number | null } {
    if (this.cfg.room) return { ok: false, flushIn: null };
    const r = this.homes.offer(zone, v, now);
    if (r.send !== null) this.broadcast(homesEvent({ zone, v: r.send }));
    if (this.homes.remember(zone, v)) this.host.homesChanged?.(this.homes.snapshot());
    return { ok: true, flushIn: r.flushIn };
  }

  /** 묶어 둔 집 바뀜 알림 중 간격이 끝난 것을 보낸다. 다음에 부를 때까지 남은 ms (없으면 null) */
  flushHomes(now: number): number | null {
    const r = this.homes.flush(now);
    for (const [zone, v] of r.send) this.broadcast(homesEvent({ zone, v }));
    return r.flushIn;
  }

  /** 채널 단위 중복 제거: 같은 키는 windowMs에 한 번만 true */
  private once(key: string, windowMs: number, now: number): boolean {
    const last = this.recentEvents.get(key);
    if (last !== undefined && now - last < windowMs) return false;
    this.recentEvents.set(key, now);
    // 키는 레이트리밋으로 묶여 있지만, 오래된 것은 가끔 치워 둔다
    if (this.recentEvents.size > 256) {
      for (const [k, t] of this.recentEvents) if (now - t >= GRAVE_EVENT_INTERVAL_MS) this.recentEvents.delete(k);
    }
    return true;
  }

  // ── 좌석 (서버가 판정) ──

  /**
   * 1인 자리 점유 (의자·벤치 좌석과 나무·그네 같은 소품 자리 공통, world.ts seatSlot).
   * 한 자리에는 한 명: 이미 누가 있거나 멀면 seatDenied.
   */
  private onSit(p: Peer<C>, seatId: string, now = Date.now()): void {
    // 12/3 배틀존 선수는 경기 중 앉지 못한다
    if (this.arena?.locked(p.visitorId)) return this.sendTo(p, { t: "seatDenied", seatId });
    const map = mapOfPeer(p);
    const found = this.slotIn(map, seatId);
    // 열기구: 출발장에 있을 때(태우는 동안)만 탄다 — 날아가 있는 기구의 자리는 거절 (운항 시간표 = 서버 시계)
    const air = found?.kind === "balloon" ? balloonSeatById(seatId) : undefined;
    if (air && this.seats.get(seatKey(map, seatId)) !== p.sid && !balloonBoarding(air.balloon, now, BALLOON_BOARD_GRACE_MS)) {
      return this.sendTo(p, { t: "seatDenied", seatId });
    }
    // 3번: 집 안 가구 자리는 방(집)에서만, 월드 자리(의자·나무 …)는 월드 채널에서만
    const seat = found && isIndoorSpot(found.kind) === !!this.cfg.room ? found : undefined;
    const holder = this.seats.get(seatKey(map, seatId));
    if (seat && holder === p.sid) return this.sendTo(p, { t: "seat", seatId, sid: p.sid }); // 재요청: 이미 내 자리
    // 11/15 바베큐로 커진 동안에는 타는 자리(그네·배·놀이기구·범퍼카)에 못 앉는다
    if (seat && this.tooBigToRide(p, seat.kind, now)) return this.sendTo(p, { t: "seatDenied", seatId });
    // 11/17 바닷가 놀거리(튜브·제트스키)는 술이 깰 때까지 못 타요 (클라이언트도 「술 마시고 물에…」로 막아요)
    if (seat && map === "sea" && seat.kind === "boat" && drunkNoSea(p.drunk, now)) return this.sendTo(p, { t: "seatDenied", seatId });
    // 12/10 양식장 판 위에서는 튜브·제트스키를 못 탄다 (화면 FARM_NO_RIDE)
    if (seat && map === "sea" && seaRideSeat(seatId) && onSeaFarmDeck(p.tx, p.ty)) return this.sendTo(p, { t: "seatDenied", seatId });
    // 긴 벤치에서 앉은 채 옆자리로: 같은 가구의 다른 좌석이면 거리와 상관없이 옮겨 앉는다
    const old = p.seatId ? this.slotIn(map, p.seatId) : undefined;
    const slide = !!seat && !!old && old.furnitureId !== null && old.furnitureId === seat.furnitureId;
    // 위치는 클라이언트가 마지막으로 보고한 지점으로 잰다 (서버 위치가 속도 예산 때문에 잠깐 뒤처져 있어도 거절하지 않게).
    // 11/18 보안: 다만 그 지점이 서버 위치에서 SEAT_TARGET_SLACK 안일 때만 — 먼 좌석 좌표를 MOVE로 찍고 앉아 순간이동하는 것을 막는다
    this.chase(p, now);
    const at = Math.hypot(p.tx - p.x, p.ty - p.y) <= SEAT_TARGET_SLACK ? { x: p.tx, y: p.ty } : { x: p.x, y: p.y };
    // 2인승 조각배(F13): 같은 배의 다른 자리에 앉은 사람 곁이면 나루터(앵커)에서 멀어도 같이 탄다 — 배가 물가에 와 있다
    const beside = !!seat && !slide && holder === undefined && this.besideCompanion(seat, at, p.sid, map);
    if (!seat || holder !== undefined || (!slide && !beside && dist(seat, at) > (seat.radius ?? SEAT_SERVER_RADIUS))) {
      return this.sendTo(p, { t: "seatDenied", seatId });
    }
    // 11/27 좌대 낚시 자리는 그 좌대 입장권 주인만 (12/9 양식장 좌대 자리도)
    if (this.deckSeatBlocked(p, seatId, now)) return this.sendTo(p, { t: "seatDenied", seatId });
    this.occupy(p, seat, slide || beside);
  }

  /** 움직이는 자리(조각배)에서: 같은 배(furnitureId)의 다른 자리에 앉은 사람이 at 가까이 있는지 */
  private besideCompanion(seat: SeatSlot, at: Point, self: number, map: MapId): boolean {
    if (!seat.mobile || seat.furnitureId === null) return false;
    const r = seat.radius ?? SEAT_SERVER_RADIUS;
    for (const [id, sid] of Object.entries(this.seatsOf(map))) {
      if (sid === self || id === seat.id) continue;
      if (this.slotIn(map, id)?.furnitureId !== seat.furnitureId) continue;
      const q = this.peers.get(sid);
      if (q && dist(q, at) <= r) return true;
    }
    return false;
  }

  /** MOVE로 들어온 나무·그네 상태의 자리 잡기 (이전 클라이언트용). 잡았으면(이미 내 자리 포함) true. 거절 알림은 보내지 않는다 */
  private claimSpot(p: Peer<C>, seatId: string, now = Date.now()): boolean {
    const map = mapOfPeer(p);
    const seat = this.slotIn(map, seatId);
    if (!seat) return false;
    const holder = this.seats.get(seatKey(map, seatId));
    if (holder === p.sid) return true;
    // 열기구: 날아가 있는 기구의 자리는 MOVE로도 잡지 않는다 (onSit과 같은 운항 시간표)
    const air = seat.kind === "balloon" ? balloonSeatById(seatId) : undefined;
    if (air && !balloonBoarding(air.balloon, now, BALLOON_BOARD_GRACE_MS)) return false;
    if (this.tooBigToRide(p, seat.kind, now)) return false;
    if (this.deckSeatBlocked(p, seatId, now)) return false;
    if (holder !== undefined || dist(seat, { x: p.tx, y: p.ty }) > (seat.radius ?? SEAT_SERVER_RADIUS)) return false;
    this.occupy(p, seat);
    return true;
  }

  /**
   * slide = 같은 배·벤치 안에서 옮겨 앉기, 또는 물가에서 같은 배에 탄 사람 곁으로 타기(F13).
   * 움직이는 자리(조각배)면 위치는 그대로 둔다 (배가 물 위에 있다 — 클라이언트가 다음 MOVE로 알려 준다)
   */
  private occupy(p: Peer<C>, seat: SeatSlot, slide = false): void {
    const seatId = seat.id;
    // 한 사람당 한 자리. DO는 한 번에 한 이벤트만 처리하므로 점유와 해제 사이에 다른 요청이 끼어들 수 없다
    // (같은 빈 자리로 두 명이 동시에 옮기면 먼저 처리된 한 명만 앉고, 다른 한 명은 seatDenied).
    // 새 자리 점유를 먼저 알리고 옛 자리 해제를 바로 이어 보낸다 — 클라이언트에는 같은 틱에 함께 도착한다.
    const map = mapOfPeer(p);
    const prevSeat = p.seatId;
    if (prevSeat) {
      this.seats.delete(seatKey(map, prevSeat));
      p.seatId = null;
    }
    this.seats.set(seatKey(map, seatId), p.sid);
    p.seatId = seatId;
    // 11/28 기록: 탈것에서 내림·탐 (같은 탈것 안에서 자리만 옮기면 없음)
    const rc = rideChange(map, prevSeat, seatId);
    if (rc.off || rc.on) {
      const now = Date.now();
      if (rc.off) this.logAct(p, this.acts.leave(p.visitorId, map, rc.off, now));
      if (rc.on) this.logAct(p, this.acts.board(p.visitorId, map, rc.on, now));
    }
    // 11/16 r13 떠다니는 자리(바닷가 튜브)는 바다 어디서든 올라타요 → 탄 곳 그대로 (앵커로 끌어가지 않아요)
    if (!(seat.mobile && (slide || seat.drift))) {
      // 11/18 보안: 앉으면서 서버 위치가 크게 옮겨지면 순간이동으로 친다 (고블린 2초 제한)
      if (Math.hypot(seat.x - p.x, seat.y - p.y) > SEAT_JUMP_PX) p.lastTeleportAt = Date.now();
      p.x = p.tx = seat.x;
      p.y = p.ty = seat.y;
      // 12/10 항해 중인 배의 낚시·가구 자리: 배 기준 좌표도 그 자리로
      if (p.yr) {
        const deck = this.yachts.deckOf(p.visitorId);
        const d = deck ? this.deckDock(deck) : null;
        if (d) {
          const a = yachtToArt(d, seat.x, seat.y);
          p.yr = { x: Math.round(a.x), y: Math.round(a.y) };
        }
      }
    }
    p.state = seat.state;
    p.dir = seat.facing;
    // 벤치 상태는 상호작용 중이면 유지 (의자·그네·나무·해먹·배·놀이기구·낚시 등 어떤 자리든)
    // 앉기·낚시·놀이기구·배 — 어떤 자리든 차지하면 타던 펫에서 내린다
    this.clearRide(p);
    // 배 위 낚싯대는 조각배 자리 사이를 옮겨 앉을 때만 이어 간다
    if (!boatSeatById(seatId)) this.clearRod(p);
    this.chasing.delete(p.sid);
    this.markDirty(p);
    this.broadcastMap(map, encodeEvent({ t: "seat", seatId, sid: p.sid }));
    if (prevSeat) this.broadcastMap(map, encodeEvent({ t: "seat", seatId: prevSeat, sid: null }));
    this.host.liveChanged?.(true);
  }

  private onStand(p: Peer<C>): void {
    if (!p.seatId) return;
    const held = this.slotIn(mapOfPeer(p), p.seatId);
    this.releaseSeat(p);
    if (p.state === STATE.sitChair || (held && p.state === held.state)) p.state = STATE.idle;
    this.markDirty(p);
  }

  /**
   * 24번 벤치 상태: 상호작용 중(어떤 자리든 차지했거나 수영·잠수)일 때만 받는다. 빈 문자열이면 푼다.
   * 같은 채널 모두(보낸 사람 포함 — 서버가 받아들였다는 확인)에게 알리고, 늦게 온 사람은 PeerInfo.mood로 받는다
   */
  private onMood(p: Peer<C>, m: string): void {
    if (m === "") return this.clearMood(p);
    const seat = p.seatId ? this.slotIn(mapOfPeer(p), p.seatId) : undefined;
    // 상호작용 중이면 받는다: 어떤 자리든 차지했거나 수영·잠수 중
    const engaged = !!seat || p.state === STATE.swim || p.state === STATE.dive;
    if (!isSeatMood(m) || !engaged || p.mood === m) return;
    p.mood = m;
    this.save(p);
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "mood", sid: p.sid, m }));
  }

  /**
   * 타는 펫 올라타기(on)·내리기. 월드 채널에서, 착용한 펫이 타는 펫이고 자리에 앉아 있지 않으며 물 밖일 때만 켠다.
   * 같은 채널 모두(보낸 사람 포함 — 서버가 받아들였다는 확인)에게 알리고, 늦게 온 사람은 PeerInfo.ride로 받는다
   */
  private onRide(p: Peer<C>, on: boolean): void {
    if (!on) return this.clearRide(p);
    if (this.cfg.room || p.seatId || !ridePetOfLook(p.look)) return;
    // 12/10 요트 위(정박·항해)에서는 못 탄다 → 화면을 되돌린다 (남 화면에 펫 타고 갑판에 선 모습이 나오지 않게)
    if (this.yachts.size && this.yachts.deckOf(p.visitorId)) return p.ride ? this.clearRide(p) : this.sendTo(p, { t: "ride", sid: p.sid, on: false });
    // 12/10 양식장 판 위에서도 못 탄다 (화면 FARM_NO_RIDE와 같이)
    if (mapOfPeer(p) === "sea" && onSeaFarmDeck(p.tx, p.ty)) return p.ride ? this.clearRide(p) : this.sendTo(p, { t: "ride", sid: p.sid, on: false });
    // 12/3 배틀존 선수는 경기 중 타지 못한다 → 화면을 되돌린다
    if (this.arena?.locked(p.visitorId)) return this.sendTo(p, { t: "ride", sid: p.sid, on: false });
    // 11/15 바베큐로 커진 동안에는 펫에도 못 탄다 → 보낸 사람에게 "안 탔다"를 알려 화면을 되돌린다
    if (bbqBig(p.bbq, Date.now()) > 1) return this.sendTo(p, { t: "ride", sid: p.sid, on: false });
    if (p.state === STATE.swim || p.state === STATE.dive) return;
    // 이미 타고 있다 (재접속 복원·다시 보낸 요청): 보낸 사람에게만 다시 확인해 준다
    if (p.ride) return this.sendTo(p, { t: "ride", sid: p.sid, on: true });
    p.ride = true;
    this.save(p);
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "ride", sid: p.sid, on: true }));
  }

  /**
   * 4번 배 위 낚싯대 드리우기(on)·거두기. 월드 채널에서 조각배 자리에 앉아 있을 때만 켠다 (자리를 놓으면 releaseSeat이 끈다).
   * 같은 채널 모두(보낸 사람 포함 — 받아들였다는 확인)에게 알리고, 늦게 온 사람은 PeerInfo.rod로 받는다
   */
  private onRod(p: Peer<C>, on: boolean): void {
    if (!on) return this.clearRod(p);
    if (this.cfg.room || !p.seatId || !boatSeatById(p.seatId)) return;
    // 이미 드리우고 있다 (재접속 복원·다시 보낸 요청): 보낸 사람에게만 다시 확인해 준다
    if (p.rod) return this.sendTo(p, { t: "rod", sid: p.sid, on: true });
    p.rod = true;
    this.save(p);
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "rod", sid: p.sid, on: true }));
  }

  /** 배 위 낚싯대를 거두고 모두에게 알린다 (드리우고 있지 않으면 아무것도 안 한다) */
  private clearRod(p: Peer<C>): void {
    if (!p.rod) return;
    p.rod = undefined;
    p.saved = false;
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "rod", sid: p.sid, on: false }));
  }

  /**
   * 실내에 들어감(on)·나옴. 월드 채널만 (방은 그 자체가 실내). 같은 채널의 다른 사람에게 알리고, 늦게 온 사람은 PeerInfo.away로 받는다.
   * 옛 클라이언트는 보내지 않으니 언제나 보인다
   */
  private onAway(p: Peer<C>, on: boolean, now = Date.now(), place?: AwayPlace, house?: string): void {
    if (this.cfg.room) {
      // 11/13 사냥터 방: 탭을 숨겼거나 판을 멈춘 사람 = 자리 비움 (늦게 온 사람은 PeerInfo.away로 받는다). 마을·집 방은 쓰지 않는다
      if (!this.cfg.hunt || !!p.away === on) return;
      p.away = on ? true : undefined;
      this.save(p);
      this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "away", sid: p.sid, on }), p.sid);
      return;
    }
    const where = on ? place : undefined;
    const inHouse = on && place === "house" ? house : undefined;
    if (!!p.away === on) {
      // 실내 안에서 장소만 바뀌었다 (분양 마을 → 집, 집 → 다른 집): 다른 사람 화면은 그대로, 친구 위치용으로만 기억한다
      if (on && (p.place !== where || p.house !== inHouse)) {
        p.place = where;
        p.house = inHouse;
        this.save(p);
      }
      return;
    }
    p.away = on ? true : undefined;
    p.place = where;
    p.house = inHouse;
    // 12/3 실내에 들어가면 배틀존 줄에서 뺀다 (경기 중 선수는 없는 것으로 — 20초 넘으면 그 판을 진다)
    if (on) this.arena?.drop(p.visitorId, now);
    this.save(p);
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "away", sid: p.sid, on }), p.sid);
    // 마을로 돌아왔다 → 실내에 있던 동안의 마을 채팅을 다시 맞춘다 (클라이언트가 id로 중복을 거른다)
    if (!on) this.sendChatLog(p, now);
  }

  /** 11/15 바베큐로 커진 채로 타는 자리(isRideSpotKind)에 앉으려 한다 */
  private tooBigToRide(p: Peer<C>, kind: string, now: number): boolean {
    return isRideSpotKind(kind) && bbqBig(p.bbq, now) > 1;
  }

  /** 타는 펫에서 내리고 모두에게 알린다 (타고 있지 않으면 아무것도 안 한다) */
  private clearRide(p: Peer<C>): void {
    if (!p.ride) return;
    p.ride = undefined;
    p.saved = false;
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "ride", sid: p.sid, on: false }));
  }

  /** 벤치 상태를 풀고 모두에게 알린다 (없으면 아무것도 안 한다) */
  private clearMood(p: Peer<C>): void {
    if (!p.mood) return;
    p.mood = undefined;
    p.saved = false;
    this.host.liveChanged?.(true);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "mood", sid: p.sid, m: "" }));
  }

  /** 좌석을 비우고 모두에게 알린다. 상태(state)는 호출한 쪽이 정한다. 벤치 상태도 함께 풀린다. why = 11/28 탈것이면 기록에 남길 내린 까닭 */
  private releaseSeat(p: Peer<C>, why?: RideOffWhy): void {
    const seatId = p.seatId;
    if (!seatId) return;
    this.seats.delete(seatKey(mapOfPeer(p), seatId));
    p.seatId = null;
    const ride = rideOf(mapOfPeer(p), seatId);
    if (ride) this.logAct(p, this.acts.leave(p.visitorId, mapOfPeer(p), ride, Date.now(), why));
    p.saved = false;
    this.clearMood(p);
    this.clearRod(p);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "seat", seatId, sid: null }));
    this.host.liveChanged?.(true);
  }

  /** 11/28 접속 기록 "r" 줄 (월드 채널만 — 상한에 걸린 줄은 null) */
  private logAct(p: Peer<C>, x: ConnActExtra | null): void {
    if (x && !this.cfg.room) this.host.actLogged?.(p.visitorId, x);
  }

  /** 랭킹 클릭 등 의도된 순간이동: 속도 검증 없이 범위만 본다. 쿨다운 안의 요청은 무시. */
  private onWarp(p: Peer<C>, to: Point, now: number): void {
    if (!this.inBounds(to.x, to.y, mapOfPeer(p)) || now - p.lastWarpAt < SERVER_WARP_COOLDOWN_MS) return;
    // 12/3 배틀존 선수는 경기 중 순간이동하지 못한다
    if (this.arena?.locked(p.visitorId)) return;
    // 12/9 요트 2차: 항해 중인 배의 손님은 순간이동하지 못한다 (1차엔 늘 통과)
    if (this.yachtLocked(p)) return;
    p.lastWarpAt = now;
    if (p.seatId) this.releaseSeat(p);
    if (p.state === STATE.sitChair || p.state === STATE.sitGround || spotKindOfState(p.state)) p.state = STATE.idle;
    p.x = p.tx = to.x;
    p.y = p.ty = to.y;
    this.chasing.delete(p.sid);
    this.markDirty(p); // 96px 넘게 떨어지면 클라이언트가 보간 없이 스냅한다
    this.deckBlocked(p, p.x, p.y, now);
    // 12/9 탄 배 칸 밖으로 순간이동 → 배에서 내린 것으로 (칸 안이면 갑판 안으로 당긴다) · 안 탄 사람이 배 칸 안으로 → 부잔교로
    this.yachtWarped(p, now);
    this.yachtGuard(p, now);
    // 12/3 순간이동으로 눈싸움장 울타리 안에 내리지 않는다
    if (mapOfPeer(p) === "village") this.arena?.guard(p.visitorId, now);
  }

  // ── 22번 황금 고블린(보너스 요정) ── (판정은 goblin.ts GoblinCore, 여기서는 알림·증서만 잇는다)

  /** 고블린 기능: 월드 채널이고 증서를 서명할 수 있을 때만 */
  private get goblinOn(): boolean {
    return !this.cfg.room && !!this.host.signGrant;
  }

  /** 저장해 둔 고블린 상태 (DO 생성자) */
  restoreGoblin(raw: unknown): void {
    if (this.goblinOn) this.goblin.restore(raw);
  }

  /** 11/17 저장해 둔 캠핑장 눈사람 (DO가 잠들었다 깨어날 때) */
  restoreSnowmen(raw: unknown, now = Date.now()): void {
    if (!this.cfg.room) this.snowmen.restore(raw, now);
  }

  /** 11/18 저장해 둔 쌓는 중인 덩이 (DO가 잠들었다 깨어날 때 — 접속자를 되살린 다음에 부른다) */
  restoreSnowStacks(raw: unknown, now = Date.now()): void {
    if (!this.cfg.room) this.stacks.restore(raw, now);
  }

  /** 11/26 저장해 둔 구역별 마지막 집 바뀜 v (DO가 잠들었다 깨어날 때) */
  restoreHomes(raw: unknown): void {
    if (!this.cfg.room) this.homes.restore(raw);
  }

  /** DO가 고블린 때문에 깨어나야 하는 시각 (없으면 null) */
  // ── 11/27 좌대 입장권 (주인 표는 rafts.ts RaftBoard, 규칙은 protocol raft.ts) ──
  // 12/9 바닷가 달물결 양식장 입장권(farm)도 같은 규칙 — 표는 따로 (protocol seaFarm.ts). 판 고르기는 DECKS·deckOfMap

  restoreRafts(raw: unknown): void {
    this.rafts.restore(raw);
  }

  restoreFarms(raw: unknown): void {
    this.farms.restore(raw);
  }

  /** 좌대 입장권이 끝나 내려보낼 다음 시각 (DO 알람). 없으면 null */
  raftDue(): number | null {
    return this.cfg.room ? null : this.rafts.due();
  }

  /** 12/9 양식장 입장권이 끝나 내려보낼 다음 시각. 없으면 null */
  farmDue(): number | null {
    return this.cfg.room ? null : this.farms.due();
  }

  /** 시간이 흘렀다: 끝난 입장권을 지우고, 그 주인이 아직 좌대 위면 내려보낸다. 메시지·알람마다 (비교 몇 번뿐) */
  raftCheck(now: number): void {
    this.deckCheck("raft", now);
  }

  /** 12/9 양식장도 같이 (끝난 입장권 → 발판에서 내려보냄) */
  farmCheck(now: number): void {
    this.deckCheck("farm", now);
  }

  private board(k: DeckKind): RaftBoard {
    return k === "raft" ? this.rafts : this.farms;
  }

  /** 막기가 켜진 연결인지 (좌대 rf · 양식장 ff — 웹이 먼저 배포돼 켜야 막는다) */
  private deckGuarded(k: DeckKind, p: Peer<C>): boolean {
    return k === "raft" ? !!p.rf : !!p.ff;
  }

  private deckCheck(k: DeckKind, now: number): void {
    const board = this.board(k);
    if (this.cfg.room || board.size === 0) return;
    const gone = board.expire(now);
    if (!gone.length) return;
    for (const { n, v } of gone) {
      const sid = this.byVisitor.get(v);
      const p = sid === undefined ? undefined : this.peers.get(sid);
      if (p && this.onDeck(k, p) === n) this.ejectDeck(k, p, n, "end", now);
    }
    this.decksChanged(k, now);
  }

  /** 그 사람이 서 있거나 앉아 있는 좌대(양식장 발판) 번호 (그 판의 맵이 아니면 null) */
  private onDeck(k: DeckKind, p: Peer<C>): number | null {
    const d = DECKS[k];
    if (mapOfPeer(p) !== d.map) return null;
    return (p.seatId ? d.ofSpot(p.seatId) : null) ?? d.at(p.x, p.y) ?? d.at(p.tx, p.ty);
  }

  /** 좌대 막기: 막기가 켜진 연결이 캠핑장 좌대 마루(12/9 바닷가 양식장 발판)로 가려는데 그 주인이 아니면 내려보내고 true */
  private deckBlocked(p: Peer<C>, x: number, y: number, now: number): boolean {
    const k = deckOfMap(mapOfPeer(p));
    if (this.cfg.room || k === null || !this.deckGuarded(k, p)) return false;
    const n = DECKS[k].at(x, y);
    if (n === null || this.board(k).holds(p.visitorId, n, now)) return false;
    this.ejectDeck(k, p, n, "ticket", now);
    return true;
  }

  /** 좌대(양식장) 낚시 자리는 그 주인만 */
  private deckSeatBlocked(p: Peer<C>, seatId: string, now: number): boolean {
    // 12/9 요트 갑판 낚시 자리는 그 배에 탄 사람만 (출항 중엔 2차)
    const ys = parseYachtSeatId(seatId) ?? parseYachtFurnSeatId(seatId);
    if (ys) {
      const deck = this.yachts.deckOf(p.visitorId);
      // 12/10 낚시는 배가 멈춰 있을 때만 (정박 중 · 닻을 내림). 키 자리(YACHT_HELM_SEAT)는 선장만
      if ("i" in ys && ys.i === YACHT_HELM_SEAT && deck?.owner !== p.visitorId) return true;
      return this.cfg.room || !deck || deck.b !== ys.berth || !yachtSailFishable(deck.sail ? this.yachts.view(deck) : null);
    }
    const k = deckOfMap(mapOfPeer(p));
    if (this.cfg.room || k === null || !this.deckGuarded(k, p)) return false;
    const n = DECKS[k].ofSpot(seatId);
    return n !== null && !this.board(k).holds(p.visitorId, n, now);
  }

  /** 내려보낸다: 자리를 놓고 내릴 자리(좌대 1~3 판자 다리, 4~6 사다리 밑 물속 · 양식장은 발판 북쪽 판)로 옮긴 뒤 본인에게 raftOut·farmOut */
  private ejectDeck(k: DeckKind, p: Peer<C>, n: number, why: RaftOutWhy, now: number): void {
    const e = DECKS[k].exit(n, { x: p.x, y: p.y });
    if (p.seatId) this.releaseSeat(p);
    if (p.ride && e.swim) this.clearRide(p);
    p.state = e.swim ? STATE.swim : STATE.idle;
    p.x = p.tx = e.x;
    p.y = p.ty = e.y;
    this.chasing.delete(p.sid);
    p.budget = new MoveBudget(now);
    this.markDirty(p);
    if (k === "raft") {
      this.sendTo(p, { t: "raftOut", n, x: e.x, y: e.y, why });
      this.logAct(p, this.acts.raftOut(p.visitorId, n, why, Date.now())); // 기록 시계는 탈것 줄과 같이 벽시계
    } else {
      // 12/9 접속 기록 "r" 줄은 좌대만 (웹 parseAct가 양식장 줄을 아직 모른다 — 좌대로 적으면 헷갈린다)
      this.sendTo(p, { t: "farmOut", n, x: e.x, y: e.y, why });
    }
    this.host.liveChanged?.(true);
  }

  /** 증서·입장 토큰: n번을 그 사람 것으로. 그 좌대(발판)에 서 있던 다른 사람은 내려보낸다 */
  private setDeck(k: DeckKind, visitorId: string, name: string, n: number, u: number, now: number): void {
    if (this.cfg.room || u + 2_000 <= now) return;
    if (!this.board(k).set(visitorId, name, n, u)) return;
    for (const q of this.peers.values()) if (q.visitorId !== visitorId && this.onDeck(k, q) === n) this.ejectDeck(k, q, n, "sold", now);
    this.decksChanged(k, now);
  }

  /** 주인 표 알림 (그 판의 맵 사람에게만) */
  private boardEvent(k: DeckKind, now: number): S2C {
    const b = this.board(k).list(now);
    return k === "raft" ? { t: "rafts", b } : { t: "farms", b };
  }

  private decksChanged(k: DeckKind, now: number): void {
    this.broadcastMap(DECKS[k].map, encodeEvent(this.boardEvent(k, now)));
    const snap = this.board(k).snapshot();
    if (k === "raft") this.host.raftsChanged?.(snap);
    else this.host.farmsChanged?.(snap);
  }

  /** 캠핑장(바닷가)에 들어왔다(입장·재접속·맵 옮김·순간이동): 그 맵 주인 표를 보내고(fresh), 지금 자리가 남의 좌대(발판)면 내려보낸다 */
  private deckArrive(p: Peer<C>, fresh: boolean, now: number): void {
    const k = deckOfMap(mapOfPeer(p));
    if (this.cfg.room || k === null) return;
    if (fresh) this.sendTo(p, this.boardEvent(k, now));
    this.deckBlocked(p, p.x, p.y, now);
  }

  // ── 12/9 달물결 마리나 요트 1차 (표는 yachts.ts YachtDecks, 규칙·자리표는 protocol yachtDeck.ts) ──
  // 사람은 바닷가 맵 월드 좌표로 다닌다 (정박 중 — 다른 사람 화면에도 배 위에 보인다). 주인만 증서로 오르고, 손님은 주인이 초대해야 탄다.
  // 주인이 내리거나 나가면 배를 닫고 손님은 모두 그 칸 앞 부잔교로. 친구 위치(roster)는 탄 사람을 부잔교로 알린다 (친구 창 [이동하기]는 배에 태우지 않는다)

  restoreYachts(raw: unknown): void {
    if (!this.cfg.room) this.yachts.restore(raw);
  }

  /** 12/9 되살린 표에서 이 채널에 자리가 없는 사람은 내린다 (DO가 잠든 사이 유예가 끝남 — 주인이 없으면 배를 닫는다). 사람을 되살린 뒤 부른다 */
  sweepYachts(now = Date.now()): void {
    if (this.cfg.room || this.yachts.size === 0) return;
    let changed = false;
    for (const deck of [...this.yachts.all()]) {
      for (const v of [...deck.on]) {
        if (this.byVisitor.has(v)) continue;
        const r = this.yachts.leave(v);
        changed = true;
        if (r) for (const g of r.guests) {
          const q = this.peerOfVisitor(g);
          if (q) this.yachtPut(q, r.deck, "owner", now);
        }
      }
    }
    // 12/10 잠들었다 깬 배: 항해 중이면 탄 사람을 배 기준 좌표로 (저장한 월드 자리에서)
    for (const deck of this.yachts.all()) if (deck.sail) for (const v of deck.on) {
      const q = this.peerOfVisitor(v);
      const d = YachtDecks.dockAt(deck, now);
      if (q && d && !q.yr) {
        const at = onYachtDeck(d, q.x, q.y) ? { x: q.x, y: q.y } : clampYachtDeck(d, q.x, q.y, q.x, q.y);
        const a = yachtToArt(d, at.x, at.y);
        q.yr = { x: Math.round(a.x), y: Math.round(a.y) };
      }
    }
    if (changed) this.yachtsChanged(now);
  }

  /** 12/10 테스트·디버그용: 항해 중인 배에 탄 사람의 배 기준 좌표 */
  yachtRelOf(sid: number): { x: number; y: number } | undefined {
    const p = this.peers.get(sid);
    return p?.yr ? { ...p.yr } : undefined;
  }

  /** 12/9 테스트·디버그용 */
  get yachtDecks(): YachtDecks {
    return this.yachts;
  }

  /** 좌석 판정: 요트 갑판 낚시 자리(f_y칸_자리)는 그 칸에 올라 있는 배의 자리표로, 나머지는 맵 좌석 */
  private slotIn(map: MapId, id: string): SeatSlot | undefined {
    const ys = map === "sea" && !this.cfg.room ? parseYachtSeatId(id) : null;
    if (ys) {
      const deck = this.yachts.atBerth(ys.berth);
      const d = deck ? this.deckDock(deck) : null;
      return d ? yachtSeatSlot(d, ys.i) : undefined;
    }
    // 12/9 갑판 가구 자리 (선박용품점 가구에 앉기·눕기 — y_f칸_x_y_자세): 그 칸에 올라 있는 배 그림 상자 안이면
    const fs = map === "sea" && !this.cfg.room ? parseYachtFurnSeatId(id) : null;
    if (fs) {
      const deck = this.yachts.atBerth(fs.berth);
      const d = deck ? this.deckDock(deck) : null;
      return d ? yachtFurnSeatSlot(d, id) : undefined;
    }
    return seatSlotIn(map, id);
  }

  private peerOfVisitor(v: string): Peer<C> | undefined {
    const sid = this.byVisitor.get(v);
    return sid === undefined ? undefined : this.peers.get(sid);
  }

  /** 12/10 항해 중인 배에 탄 사람 (출항 뒤 — 손님은 스스로 내리기·순간이동·맵 옮기기 막기, 주인도 순간이동·맵 옮기기는 귀항한 뒤에) */
  private yachtLocked(p: Peer<C>, guestOnly = false): boolean {
    const deck = this.yachts.size ? this.yachts.deckOf(p.visitorId) : undefined;
    return !!deck && deck.atSea && (!guestOnly || deck.owner !== p.visitorId);
  }

  /**
   * 순간이동 뒤 (서버 위치 p.x·p.y): 탄 배의 칸 안이면 갑판 안으로 당기고(갑판 꾸미기·자리 맞추기 — 화면 위치와 몇 px 어긋나도 내리지 않게),
   * 칸 밖이면 배에서 내린 것으로 (친구한테 가기·버스 등)
   */
  private yachtWarped(p: Peer<C>, now: number): void {
    const deck = this.yachts.size ? this.yachts.deckOf(p.visitorId) : undefined;
    const d = deck ? this.deckDock(deck) : null;
    if (!deck || !d || onYachtDeck(d, p.x, p.y)) return;
    if (marinaBerthAt(p.x, p.y) === deck.b) {
      const c = clampYachtDeck(d, p.x, p.y, p.x, p.y);
      p.x = p.tx = c.x;
      p.y = p.ty = c.y;
      return;
    }
    this.yachtLeave(p, "self", now, false);
  }

  private yachtRoster(): S2C {
    return { t: "yachts", b: this.yachts.roster((v) => this.byVisitor.get(v)) };
  }

  private yachtsChanged(now: number): void {
    this.broadcastMap("sea", encodeEvent(this.yachtRoster()));
    this.host.yachtsChanged?.(this.yachts.snapshot(now));
  }

  /** 서버가 사람을 옮긴다 (자리·놀이 자세를 놓고 서버 위치를 바로) — 부른 쪽이 본인에게 yIn·yOut */
  private yachtPlace(p: Peer<C>, x: number, y: number, now: number): void {
    p.yr = undefined;
    if (p.seatId) this.releaseSeat(p);
    if (p.ride) this.clearRide(p);
    if (p.state !== STATE.idle && p.state !== STATE.walk && p.state !== STATE.run) p.state = STATE.idle;
    p.x = p.tx = x;
    p.y = p.ty = y;
    p.lastTeleportAt = now;
    p.budget = new MoveBudget(now);
    this.chasing.delete(p.sid);
    this.markDirty(p);
  }

  /** 그 칸 앞 부잔교로 내려 준다 (본인에게 yOut) */
  private yachtPut(p: Peer<C>, deck: { id: string; b: number }, why: YachtOutWhy, now: number): void {
    const f = yachtFront(deck.b);
    if (!f || mapOfPeer(p) !== "sea") return;
    // 12/17 연결이 끊긴 유예 중에 내려졌다 → 화면은 yOut을 못 받는다. 다시 붙으면 yachtArrive가 한 번 더 부잔교로 (yOut)
    if (!p.conn && why !== "rejoin") this.yachtHome.set(p.visitorId, { b: deck.b, at: now });
    this.yachtPlace(p, f.x, f.y, now);
    this.sendTo(p, { t: "yOut", id: deck.id, x: f.x, y: f.y, why });
  }

  /** 배에서 내린다 (place면 부잔교로 옮기고 yOut). 주인이면 배를 닫고 손님 모두 부잔교로 (owner). 내렸으면 true */
  private yachtLeave(p: Peer<C>, why: YachtOutWhy, now: number, place = true): boolean {
    if (this.cfg.room || this.yachts.size === 0) return false;
    const sailing = !!this.yachts.deckOf(p.visitorId)?.sail;
    // 12/14 먼바다 방에 있던 사람 (내리기 전) — 부잔교로 옮겨지면 남은 먼바다 사람에게 새 자리를 먼저 알린다 (yachtOpenOut)
    const open = sailing ? this.openZones(now) : null;
    const r = this.yachts.leave(p.visitorId);
    if (!r) return false;
    p.yr = undefined;
    // 12/10 항해 중에 손님이 끊겼다(맵을 옮겼다) → 다음 접속은 그 칸 앞 부잔교에서 (yachtArrive)
    if (sailing && !r.owner && !place) this.yachtHome.set(p.visitorId, { b: r.deck.b, at: now });
    for (const v of r.guests) {
      const q = this.peerOfVisitor(v);
      // 12/10 항해 중 선장이 떠났다 → 배는 칸으로, 손님은 부잔교로 + 손님 화면 「선장님이 떠나서 배가 돌아왔어요」
      if (q) this.yachtPut(q, r.deck, sailing ? "captain" : "owner", now);
      else if (sailing) this.yachtHome.set(v, { b: r.deck.b, at: now });
    }
    if (place) this.yachtPut(p, r.deck, why, now);
    this.yachtOpenOut(open, now);
    this.yachtsChanged(now);
    return true;
  }

  /**
   * 12/14 먼바다 방을 떠난 사람(손님 [내려 달라고 하기] 선장 5분 비움 · [내려 주기] · 선장이 떠남 → 부잔교)의 새 자리를 남은 먼바다 사람에게 바로.
   * 틱 SNAPSHOT은 바닷가 방에만 가서 먼바다 화면엔 옛 갑판 기준 좌표가 남고, 배 표(yachts)에서 빠지면 그 자리(물 위)에 맨몸·탈것으로 그려졌다.
   * 배 표보다 먼저 보내야 화면이 배에서 풀기 전에 부잔교로 순간이동시킨다 (먼바다 화면 밖 — 바로 사라진다)
   */
  private yachtOpenOut(before: Map<number, string> | null, now: number): void {
    if (!before) return;
    const after = this.openZones(now);
    if (!after) return;
    const out: PeerState[] = [];
    for (const sid of before.keys()) {
      const q = after.has(sid) ? undefined : this.peers.get(sid);
      if (q) out.push(this.state(q));
    }
    for (let i = 0; i < out.length; i += SNAPSHOT_MAX_ENTRIES) this.sendZone(after, OPEN_ZONE, encodeSnapshot(this.tickNo, out.slice(i, i + SNAPSHOT_MAX_ENTRIES)));
  }

  /** 바닷가에 들어왔다(입장·재접속·맵 옮김): 배 표를 보내고(fresh), 탄 배 갑판이 아닌데 배 칸 안이면(다시 접속·옛 자리) 부잔교로 */
  private yachtArrive(p: Peer<C>, fresh: boolean, now: number): void {
    if (this.cfg.room || mapOfPeer(p) !== "sea") return;
    if (fresh) this.sendTo(p, this.yachtRoster());
    const deck = this.yachts.deckOf(p.visitorId);
    const d = deck ? this.deckDock(deck) : null;
    if (deck && d) {
      // 12/10 항해 중에 다시 붙은 선장은 키 자리 (2·3단계 2층 조타석 — 화면이 다시 키를 잡는다), 손님은 기억한 배 기준 자리가 갑판이면 거기
      const helm = deck.sail && deck.owner === p.visitorId ? d.g.helm : null;
      const kept = deck.sail && p.yr && !helm ? yachtToWorld(d, p.yr.x, p.yr.y) : null;
      if (helm) {
        const w = yachtToWorld(d, helm.x, helm.y);
        this.yachtPlace(p, w.x, w.y, now);
        p.yr = { x: helm.x, y: helm.y };
      } else if (kept && onYachtDeck(d, kept.x, kept.y)) {
        const yr = p.yr;
        this.yachtPlace(p, kept.x, kept.y, now);
        p.yr = yr;
      } else if (!onYachtDeck(d, p.x, p.y)) {
        const at = clampYachtDeck(d, p.x, p.y, p.x, p.y);
        const yr = deck.sail ? yachtToArt(d, at.x, at.y) : undefined;
        this.yachtPlace(p, at.x, at.y, now);
        if (yr) p.yr = yr;
      } else if (deck.sail && !p.yr) p.yr = yachtToArt(d, p.x, p.y);
      // 12/10 다시 붙었는데 타는 펫에 탄 채로 남아 있었다 → 내린다 (요트 위에서는 못 탄다)
      if (p.ride) this.clearRide(p);
      // 다시 붙은 화면에 갑판 위라는 것을 알린다 (칩·걷기 제한 — 12/10 항해 중이면 배 기준 좌표도)
      const r: [number, number] | undefined = deck.sail && p.yr ? [Math.round(p.yr.x), Math.round(p.yr.y)] : undefined;
      this.sendTo(p, { t: "yIn", id: deck.id, x: Math.round(p.x), y: Math.round(p.y), ...(deck.owner === p.visitorId ? { own: true as const } : {}), ...(r ? { r } : {}) });
      // 12/10 먼바다에 나가 있는 배에 다시 붙었다 → 그 배 어군
      if (deck.sail?.os) this.sendTo(p, { t: "yGr", id: deck.id, g: encodeSchools(deck.sail.os.g) });
      return;
    }
    // 12/10 항해 중에 끊겼던 손님 (또는 선장이 떠나 배가 돌아온 사이에 없던 손님) → 그 칸 앞 부잔교에서
    const home = this.yachtHome.get(p.visitorId);
    if (home) {
      this.yachtHome.delete(p.visitorId);
      if (now - home.at < YACHT_HOME_MS) return this.yachtPut(p, { id: this.yachts.atBerth(home.b)?.id ?? "", b: home.b }, "rejoin", now);
    }
    // 12/17 배 없이 바닷가 맵 밖(먼바다 좌표)에 남았다 (끊긴 사이 배가 닫힘·복구에서 배가 빠짐) → 바닷가 정류장으로
    if (!inMapBounds("sea", p.x, p.y)) {
      const at = this.clearOfSeats(mapSpawn("sea", SPAWN), p.sid, "sea");
      this.yachtPlace(p, at.x, at.y, now);
      return this.sendTo(p, { t: "yOut", id: "", x: at.x, y: at.y, why: "rejoin" });
    }
    const b = marinaBerthAt(p.x, p.y);
    if (b === null) return;
    const there = this.yachts.atBerth(b);
    this.yachtPut(p, { id: there?.id ?? "", b }, "rejoin", now);
  }

  /** MOVE 목표: 탄 사람은 갑판 안으로 되돌리고, 안 탄 사람이 주인이 올라 있는 배 칸 안으로 오면 부잔교로 (그랬으면 true) */
  private yachtGuard(p: Peer<C>, now: number): boolean {
    if (this.cfg.room || this.yachts.size === 0 || mapOfPeer(p) !== "sea" || p.away) return false;
    const deck = this.yachts.deckOf(p.visitorId);
    if (deck) {
      // 12/10 갑판 위에서는 타는 펫에서 내린다 (놓친 내리기·옛 화면)
      if (p.ride) this.clearRide(p);
      const d = this.deckDock(deck);
      if (d && !p.seatId) {
        const c = clampYachtDeck(d, p.tx, p.ty, p.x, p.y);
        p.tx = c.x;
        p.ty = c.y;
      }
      return false;
    }
    // 12/11 헤엄·놀거리는 칸 물에 들어가도 된다 (빈 칸 물 — 서 있는 배 선체는 seaWaterBlocked가 막는다). 걸어서 칸으로 들어오는 것만 부잔교로
    if (p.state === STATE.swim || p.state === STATE.dive || (!!p.seatId && seaRideSeat(p.seatId))) return false;
    const b = marinaBerthAt(p.tx, p.ty);
    const there = b === null ? undefined : this.yachts.atBerth(b);
    if (!there) return false;
    this.yachtPut(p, there, "guard", now);
    return true;
  }

  /** 칸 앞 부잔교 가까이 있는지 (서버 위치나 마지막 보고 위치) */
  private nearFront(p: Peer<C>, b: number): boolean {
    const f = yachtFront(b);
    return !!f && (dist(p, f) <= YACHT_BOARD_SERVER_R || dist({ x: p.tx, y: p.ty }, f) <= YACHT_BOARD_SERVER_R);
  }

  /** 주인이 오른다 (웹이 서명한 요트 증서 — 그 채널·내 칸 앞) */
  private yachtBoard(p: Peer<C>, g: Extract<Grant, { kind: "yacht" }>, now: number): void {
    const deny = (why: YachtJoinDeny) => this.sendTo(p, { t: "yDeny", why });
    const ch = this.host.channelNo?.();
    if (this.cfg.room || mapOfPeer(p) !== "sea" || p.away) return;
    if (ch !== undefined && ch !== g.ch) return deny("none");
    // 12/13 어업지도단속선은 운영자 연결만 (웹이 운영자에게만 증서를 주지만 한 번 더)
    if ((g.b === PATROL_BERTH_N || g.d === YACHT_PATROL_DESIGN) && !p.staff) return deny("none");
    const cur = this.yachts.deckOf(p.visitorId);
    const again = cur?.id === g.id && cur.b === g.b && cur.tier === g.tier && cur.d === g.d;
    if (!again && !this.nearFront(p, g.b)) return deny("far");
    const r = this.yachts.board(p.visitorId, p.name, { id: g.id, b: g.b, tier: g.tier, d: g.d, nm: g.nm });
    for (const e of r.evicted) {
      const q = this.peerOfVisitor(e.v);
      if (q) this.yachtPut(q, e, "gone", now);
    }
    const d = this.deckDock(r.deck)!;
    if (!again || !onYachtDeck(d, p.x, p.y)) {
      const at = yachtBoardPoint(d);
      this.yachtPlace(p, Math.round(at.x), Math.round(at.y), now);
    }
    // 12/10 요트 위에서는 타는 펫을 못 탄다 (이미 갑판 위라 옮기지 않은 경우도)
    if (p.ride) this.clearRide(p);
    this.sendTo(p, { t: "yIn", id: g.id, x: Math.round(p.x), y: Math.round(p.y), own: true });
    this.yachtsChanged(now);
  }

  /** 주인이 친구(친구 키)를 초대한다: 로비가 받는 사람을 찾고 → 초대를 적고 → 그 사람이 있는 채널로 알림 */
  private yachtInvite(p: Peer<C>, key: string, now: number): void {
    const res = (ok: boolean, why?: YachtInvDeny, name?: string) => {
      if (this.peers.get(p.sid) === p) this.sendTo(p, { t: "yInvR", ok, ...(why ? { why } : {}), ...(name ? { name } : {}) });
    };
    const first = this.yachts.canInvite(p.visitorId, null, now);
    if (first) return res(false, first);
    const find = this.host.yachtFriend;
    const deliver = this.host.yachtDeliver;
    if (!find || !deliver) return res(false, "err");
    find(p.visitorId, key).then(
      (f) => {
        if ("why" in f) return res(false, f.why);
        const t = this.clock ?? Date.now();
        const why = this.yachts.canInvite(p.visitorId, f.to, t);
        if (why) return res(false, why);
        const deck = this.yachts.invite(p.visitorId, f.to, t);
        if (!deck) return res(false, "notAboard");
        // 초대도 저장한다 — 주인이 가만히 있으면 DO가 잠들었다 깰 수 있다 (받는 사람이 버스를 타고 오는 동안)
        this.host.yachtsChanged?.(this.yachts.snapshot(t));
        const msg = { t: "yInvite" as const, y: deck.id, ch: this.host.channelNo?.() ?? 0, b: deck.b, from: p.name, nm: deck.nm, exp: t + YACHT_INVITE_MS };
        deliver(f.ch, f.to, msg).then(
          (sent) => res(sent, sent ? undefined : "off", f.name),
          () => res(false, "err"),
        );
      },
      () => res(false, "err"),
    );
  }

  /** 12/13 어업지도단속선 선장인지 (운영자 연결 · 그 배 주인 — 초대 목록·초대를 받아 주는 조건) */
  private patrolCaptain(p: Peer<C>): boolean {
    const deck = this.yachts.deckOf(p.visitorId);
    return !!p.staff && !!deck && deck.owner === p.visitorId && deck.d === YACHT_PATROL_DESIGN;
  }

  /** 12/13 어업지도단속선 [초대] 목록: 지금 이 채널에 접속 중인 사람 (나는 빼고 — 끊겨 유예 중인 사람도 뺀다). 선장이 아니면 빈 목록 */
  private patrolPeople(p: Peer<C>): void {
    const l = this.patrolCaptain(p)
      ? [...this.peers.values()]
          .filter((q) => q.conn && q.sid !== p.sid && q.visitorId !== p.visitorId)
          .map((q) => ({ s: q.sid, n: q.name }))
          .sort((a, b) => a.n.localeCompare(b.n, "ko"))
      : [];
    this.sendTo(p, { t: "yPpl", l });
  }

  /** 12/13 어업지도단속선 선장이 같은 채널 접속자(sid)를 초대한다 — 정원·이미 탐·잦음·만료는 친구 초대(yachtInvite)와 같다 */
  private patrolInvite(p: Peer<C>, sid: Sid, now: number): void {
    const res = (ok: boolean, why?: YachtInvDeny, name?: string) => this.sendTo(p, { t: "yInvR", ok, ...(why ? { why } : {}), ...(name ? { name } : {}) });
    const first = this.yachts.canInvite(p.visitorId, null, now);
    if (first) return res(false, first);
    if (!this.patrolCaptain(p)) return res(false, "nf");
    // 같은 채널에 지금 접속 중인 사람만 (다른 채널·끊긴 사람·나는 안 된다)
    const q = this.peers.get(sid);
    if (!q?.conn || q.visitorId === p.visitorId) return res(false, "off");
    const why = this.yachts.canInvite(p.visitorId, q.visitorId, now);
    if (why) return res(false, why, q.name);
    const deck = this.yachts.invite(p.visitorId, q.visitorId, now);
    if (!deck) return res(false, "notAboard");
    this.host.yachtsChanged?.(this.yachts.snapshot(now));
    this.yachtInviteDeliver(q.visitorId, { t: "yInvite", y: deck.id, ch: this.host.channelNo?.() ?? 0, b: deck.b, from: p.name, nm: deck.nm, exp: now + YACHT_INVITE_MS });
    res(true, undefined, q.name);
  }

  /** 다른 채널(또는 이 채널)에서 온 요트 초대 알림을 받는 사람에게 (접속 중이면 true) */
  yachtInviteDeliver(to: string, msg: Extract<S2C, { t: "yInvite" }>): boolean {
    const p = this.peerOfVisitor(to);
    if (!p?.conn) return false;
    this.sendTo(p, msg);
    return true;
  }

  /** 초대받은 사람이 탄다 (그 칸 앞 부잔교에서 — 화면이 선착장까지 데려온 뒤) */
  private yachtJoin(p: Peer<C>, id: string, now: number): void {
    const deny = (why: YachtJoinDeny) => this.sendTo(p, { t: "yDeny", why });
    if (mapOfPeer(p) !== "sea" || p.away) return deny("far");
    const why = this.yachts.canJoin(p.visitorId, id, now);
    if (why) return deny(why);
    const deck = this.yachts.byYacht(id)!;
    // 주인이 지금 접속해 있어야 (끊겨 유예 중이면 안 받는다)
    if (!this.peerOfVisitor(deck.owner)?.conn) return deny("gone");
    if (!this.yachts.deckOf(p.visitorId) && !this.nearFront(p, deck.b)) return deny("far");
    const r = this.yachts.join(p.visitorId, id);
    if (!r) return deny("gone");
    if (r.left) for (const v of r.left.guests) {
      const q = this.peerOfVisitor(v);
      if (q) this.yachtPut(q, r.left.deck, "owner", now);
    }
    const d = this.deckDock(deck)!;
    if (!onYachtDeck(d, p.x, p.y)) {
      const at = yachtBoardPoint(d);
      this.yachtPlace(p, Math.round(at.x), Math.round(at.y), now);
    }
    if (p.ride) this.clearRide(p);
    this.sendTo(p, { t: "yIn", id, x: Math.round(p.x), y: Math.round(p.y) });
    this.yachtsChanged(now);
  }

  /** 내리기: sid 없음 = 나 (손님은 정박 중에만), sid = 주인이 그 손님을 [내려 주기] */
  private yachtOff(p: Peer<C>, sid: number | undefined, now: number): void {
    const deck = this.yachts.deckOf(p.visitorId);
    if (!deck) return;
    if (sid === undefined || sid === p.sid) {
      // 12/10 항해 중엔 손님은 [내려 달라고 하기]로, 주인은 [귀항]으로 (주인이 내리면 배가 칸으로 돌아가니 막는다)
      if (this.yachtLocked(p) || (deck.sail && deck.owner === p.visitorId)) return;
      this.yachtLeave(p, "self", now);
      return;
    }
    if (deck.owner !== p.visitorId) return;
    this.yachts.touch(p.visitorId, now);
    const q = this.peers.get(sid);
    if (!q || this.yachts.deckOf(q.visitorId)?.id !== deck.id) return;
    this.yachtLeave(q, "kick", now);
  }

  /** 친구 위치용: 탄 사람은 그 칸 앞 부잔교 + 배 (친구 창 [이동하기]가 배에 태우지 않게) */
  private yachtWhere(p: Peer<C>): { x: number; y: number; yacht: PeerYacht } | null {
    const deck: YachtDeck | undefined = this.yachts.size ? this.yachts.deckOf(p.visitorId) : undefined;
    const f = deck ? yachtFront(deck.b) : null;
    if (!deck || !f) return null;
    return { x: f.x, y: f.y, yacht: { b: deck.b, nm: deck.nm, n: deck.on.length, ...(deck.owner === p.visitorId ? { own: true as const } : {}), ...(deck.atSea ? { sea: true as const } : {}), ...(deck.sail?.ph === "sail" && deck.sail.anc ? { anc: true as const } : {}), ...this.yachtOpenWhere(deck) } };
  }

  /** 12/10 먼바다 자리 표시 (친구 창 「먼바다 · ○○호」 · 웹 낚시가 먼바다 표를 고른다 — 0 어장 밖 · 1 어장 위에 닻 · 2 큰 어군 위에 닻) */
  private yachtOpenWhere(deck: YachtDeck): { os?: 0 | 1 | 2 } {
    const g = YachtDecks.openGround(deck, this.clock ?? Date.now());
    return g === undefined ? {} : { os: g };
  }

  // ── 12/10 요트 2차 운전 (상태 기계·배 자리는 yachts.ts, 길·금지 구역·배 기준 좌표는 protocol yachtSail) ──
  // 탄 사람은 출항 5초 전(warn)부터 배 기준 좌표(p.yr)로 다닌다 — 스냅샷에 그대로 싣고, 화면이 자기 화면의 배 자리에 붙여 그린다.
  // 배 자리는 주인만 보낸다(yDrv → 속도·금지 구역 검사 → yPos 중계). 출항·귀항 길은 같은 시계로 모두가 같이 셈한다 (yachts sl.t0).

  /** 지금 배 자리에 놓은 자리표 (정박이면 칸 자리) */
  private deckDock(deck: YachtDeck): YachtDock | null {
    return YachtDecks.dockAt(deck, this.clock ?? Date.now());
  }

  /** 그 배에 탄 사람의 서버 위치(월드)를 지금 배 자리로 다시 셈한다 (가까운 사람 판정용 — 스냅샷은 배 기준 좌표라 보내지 않는다) */
  private yachtSyncWorld(deck: YachtDeck, now: number): void {
    const d = YachtDecks.dockAt(deck, now);
    if (!d) return;
    for (const v of deck.on) {
      const q = this.peerOfVisitor(v);
      if (!q?.yr) continue;
      const w = yachtToWorld(d, q.yr.x, q.yr.y);
      q.x = q.tx = w.x;
      q.y = q.ty = w.y;
      q.saved = false;
    }
  }

  /** 출항 안내(warn)가 시작됐다: 탄 사람 모두 배 기준 좌표로 (지금 서 있는 갑판 자리) */
  private yachtToRel(deck: YachtDeck, now: number): void {
    const d = YachtDecks.dockAt(deck, now);
    if (!d) return;
    for (const v of deck.on) {
      const q = this.peerOfVisitor(v);
      if (!q || mapOfPeer(q) !== "sea") continue;
      const at = onYachtDeck(d, q.x, q.y) || this.helmNear(deck, d, q) ? { x: q.x, y: q.y } : clampYachtDeck(d, q.x, q.y, q.x, q.y);
      const a = yachtToArt(d, at.x, at.y);
      q.yr = { x: Math.round(a.x), y: Math.round(a.y) };
      this.chasing.delete(q.sid);
      this.markDirty(q);
    }
  }

  /** 귀항이 끝나 정박했다(또는 출항을 그만뒀다): 탄 사람을 칸에 놓인 갑판의 월드 좌표로 */
  private yachtDocked(deck: YachtDeck): void {
    const d = YachtDecks.baseDock(deck);
    if (!d) return;
    for (const v of deck.on) {
      const q = this.peerOfVisitor(v);
      if (!q?.yr) continue;
      const w = yachtToWorld(d, q.yr.x, q.yr.y);
      q.yr = undefined;
      q.x = q.tx = Math.round(w.x);
      q.y = q.ty = Math.round(w.y);
      q.budget = new MoveBudget(this.clock ?? Date.now());
      this.markDirty(q);
    }
  }

  /** 주인이 키 앞(그림 helm ±3px)에 있는지 — 2층 조타석은 걷는 줄 밖이라 따로 받아 준다 */
  private helmNear(deck: YachtDeck, d: YachtDock, q: Peer<C>, at?: { x: number; y: number }): boolean {
    if (deck.owner !== q.visitorId) return false;
    const a = yachtToArt(d, at?.x ?? q.x, at?.y ?? q.y);
    return Math.abs(a.x - d.g.helm.x) <= 3 && Math.abs(a.y - d.g.helm.y) <= 3;
  }

  /** 12/10 연안 항해 중 선장이 나갔다 → 손님이 남아 있으면 서버가 자동 항해로 칸까지 (배 표는 주인 sid 0 · sl.cg). 그랬으면 true */
  private yachtCaptainLeft(p: Peer<C>, now: number): boolean {
    if (this.cfg.room || this.yachts.size === 0) return false;
    this.yachtAdvance(now);
    const deck = this.yachts.captainLeft(p.visitorId, (v) => v !== p.visitorId && !!this.peerOfVisitor(v), now);
    if (!deck) return false;
    p.yr = undefined;
    this.yachtSyncWorld(deck, now);
    this.yachtsChanged(now);
    this.host.requestTick();
    return true;
  }

  /**
   * 12/10 운영자 「귀항을 누르면 자동으로 그냥 다 배에서 내리게」: 선장 [귀항]으로 칸에 정박 → 손님부터 선장까지 모두 부잔교(칸 앞)로 내리고 배를 닫는다
   * (까닭 home — 화면은 「배에서 내렸어요」 내리기 길 그대로: 펫 다시 타기·낚시 끝). 4시간 자동 귀항·선장 끊김 귀항은 여기로 오지 않는다 (갑판에 그대로)
   */
  private yachtHomeOff(deck: YachtDeck, now: number): void {
    const order = [...deck.on.filter((v) => v !== deck.owner), ...deck.on.filter((v) => v === deck.owner)];
    for (const v of order) {
      const r = this.yachts.leave(v);
      const q = this.peerOfVisitor(v);
      if (q) {
        q.yr = undefined;
        if (r) this.yachtPut(q, r.deck, "home", now);
      }
    }
    this.yachtsChanged(now);
  }

  /** 12/10 선장이 나간 배가 칸에 닿았다 → 배를 닫고 손님은 부잔교로 (까닭 captain — 화면은 이미 칸에 닿은 배라 물보라 없이 내린다) */
  private yachtGoneDocked(deck: YachtDeck, now: number): void {
    const guests = [...deck.on];
    for (const v of guests) {
      const r = this.yachts.leave(v);
      const q = this.peerOfVisitor(v);
      if (q && r) this.yachtPut(q, r.deck, "captain", now);
      else if (r) this.yachtHome.set(v, { b: deck.b, at: now });
    }
  }

  /** 시간이 된 단계를 넘기고 알린다 (틱·메시지마다) */
  private yachtAdvance(now: number): void {
    if (this.cfg.room || this.yachts.size === 0) return;
    const steps = this.yachts.advance(now);
    // 12/10 귀항 자동 항해로 움직인 배: 탄 사람 서버 위치를 따라 옮기고 다음 틱에 yPos (0.1초마다)
    if (this.yachts.navMoved.size) {
      for (const id of this.yachts.navMoved) {
        const d = this.yachts.byYacht(id);
        if (!d) continue;
        this.yachtSyncWorld(d, now);
        if (now - (this.yachtNavSent.get(id) ?? -Infinity) >= YACHT_NAV_SEND_MS) {
          this.yachtNavSent.set(id, now);
          this.yachtPosDirty.add(id);
        }
      }
      this.yachts.navMoved.clear();
      this.yachtSaveDirty = true;
    }
    if (!steps.length) return;
    for (const st of steps) {
      if (st.to === "docked") {
        this.yachtNavSent.delete(st.deck.id);
        if (st.deck.gone) this.yachtGoneDocked(st.deck, now);
        else if (st.home) this.yachtHomeOff(st.deck, now);
        else this.yachtDocked(st.deck);
      } else this.yachtSyncWorld(st.deck, now);
      // 12/10 4시간이 지나 저절로 귀항 → 관리자 접속 기록 (탄 사람 모두 한 줄씩)
      if (st.auto) for (const v of st.deck.on) {
        const q = this.peerOfVisitor(v);
        if (q) this.logAct(q, this.acts.yacht(v, st.deck.b, "auto", now));
      }
    }
    this.yachtsChanged(now);
  }

  /** 12/10 다음 자동 귀항 시각 (DO 알람 — 4시간 동안 틱이 멈춰 있어도 그때 깨운다). 없으면 null */
  yachtDue(): number | null {
    return this.cfg.room || this.yachts.size === 0 ? null : this.yachts.due();
  }

  /** 12/10 알람: 시간이 된 배를 귀항시키고, 귀항 연출이 남았으면 틱을 돌린다 */
  yachtCheck(now: number): void {
    if (this.cfg.room || this.yachts.size === 0) return;
    this.clock = now;
    this.yachtAdvance(now);
    if (this.yachts.timed) this.host.requestTick();
  }

  /** 12/10 선장 [좀 더 머물기]: 귀항 5분 전부터 — 자동 귀항을 4시간 뒤로 (몇 번이든). 손님 안내는 표(sl.wa)가 바뀌어 사라진다 */
  private yachtStay(p: Peer<C>, now: number): void {
    if (mapOfPeer(p) !== "sea" || p.away) return;
    this.yachtAdvance(now);
    const deck = this.yachts.stay(p.visitorId, now);
    if (!deck) return;
    this.logAct(p, this.acts.yacht(p.visitorId, deck.b, "stay", now));
    this.yachtsChanged(now);
  }

  /** 틱: 단계 넘기기 · 운전 중 배 자리 중계. 시간으로 넘어갈 단계가 남았으면 true (틱을 계속 돌린다) */
  private yachtTick(now: number): boolean {
    if (this.cfg.room || this.yachts.size === 0) return false;
    this.yachtAdvance(now);
    if (this.yachtPosDirty.size) {
      const out: ([string, number, number, 1 | -1] | [string, number, number, 1 | -1, 1 | -1])[] = [];
      for (const id of this.yachtPosDirty) {
        const s = this.yachts.byYacht(id)?.sail;
        // 12/10 위·아래 방향(o)은 5번째 칸 (옆모습이면 없음 — 옛 화면은 그대로 읽는다). 12/10 연안 귀항 자동 항해(nv)도 서버가 몬 자리
        if (s?.ph === "sail" || (s?.ph === "return" && s.nv)) out.push(s.pose.o ? [id, Math.round(s.pose.x * 10) / 10, Math.round(s.pose.y * 10) / 10, s.pose.f, s.pose.o] : [id, Math.round(s.pose.x * 10) / 10, Math.round(s.pose.y * 10) / 10, s.pose.f]);
      }
      this.yachtPosDirty.clear();
      if (out.length) this.broadcastMap("sea", encodeEvent({ t: "yPos", p: out }));
    }
    // 12/10 먼바다 어군이 바뀐 배 → 그 배에 탄 사람에게만 (출항·새 어군·닻)
    for (const deck of this.yachts.all()) {
      const s = deck.sail;
      if (!s?.osDirty) continue;
      s.osDirty = false;
      this.yachtSaveDirty = true;
      if (!s.os) continue;
      const msg = encodeEvent({ t: "yGr", id: deck.id, g: encodeSchools(s.os.g) });
      for (const v of deck.on) {
        const q = this.peerOfVisitor(v);
        if (q?.conn) this.host.send(q.conn, msg);
      }
    }
    return this.yachts.timed;
  }

  /** 항해 중인 배에 탄 사람의 MOVE: 배 기준 좌표(월드 좌표가 와도 지금 배 자리로 바꿔)로 갑판 안에서만. 이 사람 것이면 true */
  private yachtSailMove(p: Peer<C>, m: MoveMsg, now: number): boolean {
    const rel = isYachtRel(m.x, m.y);
    if (this.cfg.room || this.yachts.size === 0) return rel;
    const deck = this.yachts.deckOf(p.visitorId);
    // 배 기준 좌표인데 항해 중이 아니면 버린다 (정박한 뒤 늦게 온 MOVE — 화면이 곧 월드 좌표로 보낸다)
    if (!deck?.sail || mapOfPeer(p) !== "sea" || p.away) return rel;
    if (!p.yr && !rel) return false;
    const d = this.deckDock(deck);
    if (!d) return true;
    // 지난 자리를 지금 배 자리로 (배가 움직였으면 월드 위치가 달라졌다)
    if (p.yr) {
      const w = yachtToWorld(d, p.yr.x, p.yr.y);
      p.x = w.x;
      p.y = w.y;
    }
    const rx = decodeYachtRel(m.x);
    const ry = decodeYachtRel(m.y);
    let at = rx !== null && ry !== null ? yachtToWorld(d, rx, ry) : { x: m.x, y: m.y };
    let held = p.seatId ? this.slotIn("sea", p.seatId) : undefined;
    if (p.seatId && (!held || m.state !== held.state)) {
      this.releaseSeat(p);
      held = undefined;
    }
    let state: StateId = m.state;
    if (held) at = { x: held.x, y: held.y };
    else {
      // 갑판 위에서는 서기·걷기·달리기·점프·바닥 앉기만 (물속·놀이 자세는 서기로)
      if (state === STATE.sitChair) state = STATE.sitGround;
      else if (state !== STATE.idle && state !== STATE.walk && state !== STATE.run && state !== STATE.jump && state !== STATE.sitGround) state = STATE.idle;
      if (!onYachtDeck(d, at.x, at.y) && !this.helmNear(deck, d, p, at)) at = clampYachtDeck(d, at.x, at.y, p.x, p.y);
    }
    if (p.ride) this.clearRide(p);
    if (p.mood && !p.seatId) this.clearMood(p);
    const a = yachtToArt(d, at.x, at.y);
    const yr = { x: Math.round(a.x), y: Math.round(a.y) };
    const moved = !p.yr || p.yr.x !== yr.x || p.yr.y !== yr.y;
    const changed = moved || state !== p.state || m.dir !== p.dir;
    p.yr = yr;
    p.state = state;
    p.dir = m.dir;
    p.x = p.tx = at.x;
    p.y = p.ty = at.y;
    this.chasing.delete(p.sid);
    if (moved && deck.owner === p.visitorId) this.yachts.touch(p.visitorId, now);
    if (changed) this.markDirty(p);
    return true;
  }

  /** 12/11 요트 항해 명령 간격 (명령마다 따로 — 출항은 더 짧게: [연안 출항] 뒤 바로 [먼바다로]도 받게) */
  private yachtGapOk(p: Peer<C>, k: YachtCmdKey, now: number): boolean {
    const g = (p.yGap ??= {});
    if (now - (g[k] ?? -Infinity) < YACHT_CMD_GAP_MS[k]) return false;
    g[k] = now;
    return true;
  }

  /** 주인: 출항·닻·귀항 */
  private yachtSailCmd(p: Peer<C>, m: Extract<C2S, { t: "ySail" | "yAnc" | "yRet" }>, now: number): void {
    // 12/11 출항을 못 받으면 선장에게 까닭 (화면이 먼저 시작한 연출을 2초 기다리지 않고 바로 거둔다)
    const no = (why: YachtSailDeny) => {
      if (m.t === "ySail") this.sendTo(p, { t: "ySailNo", why });
    };
    if (mapOfPeer(p) !== "sea" || p.away) return no("notOwner");
    this.yachtAdvance(now);
    const deck = this.yachts.deckOf(p.visitorId);
    if (!deck || deck.owner !== p.visitorId) return no("notOwner");
    if (m.t === "ySail") {
      // 12/10 항해 중에 다른 바다(연안 ↔ 먼바다)를 고르면 그 자리에서 바로 — 탄 사람은 이미 배 기준 좌표
      const was = !!deck.sail;
      const deny = this.yachts.startSail(p.visitorId, m.m as YachtSailMode, m.s === 1, now);
      if (deny) return no(deny);
      if (!was) this.yachtToRel(deck, now);
    } else if (m.t === "yAnc") {
      if (!this.yachts.anchor(p.visitorId, m.on, now)) return;
    } else if (m.k === 1) {
      // 12/10 내 칸 자리에 멈춤 → 그 자리에서 정박 (손님은 그대로 — 탄 사람 자리는 칸 갑판 월드 좌표로)
      if (!this.yachts.dockHere(p.visitorId, now)) return;
      this.yachtDocked(deck);
    } else if (m.c === 1) {
      // 12/10 [귀항 그만두기]·방향키: 자동 항해를 멈추고 그 자리에서 운전
      if (!this.yachts.stopReturn(p.visitorId, now)) return;
      this.yachtNavSent.delete(deck.id);
      this.yachtSyncWorld(deck, now);
    } else {
      // 12/10 [연안 출항]만 누르고 안 움직였으면 [귀항]은 바로 정박 → 모두 부잔교로 (옛 저장의 출항 안내 중 [출항 그만두기]는 그대로 갑판에)
      const parked = YachtDecks.atHome(deck);
      if (!this.yachts.returnHome(p.visitorId, m.s === 1, now)) return;
      if (!deck.sail) {
        if (parked) this.yachtHomeOff(deck, now);
        else this.yachtDocked(deck);
      }
    }
    this.yachtsChanged(now);
    this.host.requestTick();
  }

  /** 주인이 몬 배 자리 (운전 단계) — 받으면 다음 틱에 yPos, 못 받으면 주인에게 지금 자리(yFix) */
  private yachtDrive(p: Peer<C>, to: YachtPose, now: number): void {
    const deck = this.yachts.deckOf(p.visitorId);
    if (!deck?.sail || deck.owner !== p.visitorId || mapOfPeer(p) !== "sea") return;
    this.yachtAdvance(now);
    const s = deck.sail;
    if (!s || s.ph !== "sail") return;
    const got = this.yachts.drive(p.visitorId, to, now);
    if (!got) {
      // 12/10 같은 바다: 튕겨 미끄러지는 중이면 고치지 않는다 (화면이 yBump 끝자리로 미끄러진다)
      if (!s.anc && !YachtDecks.bumping(deck, now)) this.sendTo(p, { t: "yFix", x: s.pose.x, y: s.pose.y, f: s.pose.f, ...(s.pose.o ? { o: s.pose.o } : {}) });
      return;
    }
    // 12/10 같은 바다: 배끼리 부딪혔다 → 두 배 끝자리를 바닷가 모두에게 (같은 끝자리로 미끄러진다), 두 배 탄 사람 자리도 따라
    if (this.yachts.bumps.length) this.yachtBumps(now);
    // 12/10 닻 자동: 몰기 시작해 닻이 저절로 올라갔다 → 탄 사람 낚시 멈춤 (표를 다시 알린다)
    if (this.yachts.anchorDirty) {
      this.yachts.anchorDirty = false;
      this.yachtsChanged(now);
    }
    this.yachtSyncWorld(deck, now);
    this.yachtPosDirty.add(deck.id);
    this.yachtSaveDirty = true;
    this.host.requestTick();
  }

  /** 12/10 배끼리 부딪힘 알리기 (yBump — 바닷가·먼바다 모두. 다른 채널은 다른 DO라 안 보인다) */
  private yachtBumps(now: number): void {
    for (const b of this.yachts.bumps.splice(0)) {
      const r1 = (v: number) => Math.round(v * 10) / 10;
      const w = (q: { id: string; p: YachtPose }): [string, number, number, 1 | -1] | [string, number, number, 1 | -1, 1 | -1] => (q.p.o ? [q.id, r1(q.p.x), r1(q.p.y), q.p.f, q.p.o] : [q.id, r1(q.p.x), r1(q.p.y), q.p.f]);
      this.broadcastMap("sea", encodeEvent({ t: "yBump", p: [w(b.a), w(b.b)], ms: b.ms, k: b.k, x: b.at.x, y: b.at.y }));
      for (const id of [b.a.id, b.b.id]) {
        const d = this.yachts.byYacht(id);
        if (!d) continue;
        this.yachtSyncWorld(d, now);
        this.yachtPosDirty.add(id);
      }
    }
  }

  /** 12/13 어업지도단속선 쿨타임 (배 id → 마지막 물대포·조명탄 시각) */
  private readonly patrolCool = new Map<string, { jet: number; flare: number }>();

  /**
   * 12/13 운영자 어업지도단속선 물대포·조명탄 (protocol patrol): 운영자 연결 · 그 배 선장 · 바닷가 · 정박 중이거나 운전 중(연안·먼바다, 연안 자동 귀항 포함)일 때만.
   * 물대포: 서버 위치로 맞은 사람(걷기·헤엄·놀거리·낚시 자리 모두 — 이 배에 탄 사람은 빼고)과 배(물에 닿는 선체 — 그 배에 탄 사람도 젖는다)를 정해 바닷가에 방송.
   * 피해·밀림·낚시 끊기 없음 (화면 연출만). 조명탄은 쏘는 자리만 방송
   */
  private patrolFx(p: Peer<C>, k: PatrolFxKind, now: number): void {
    if (!p.staff || mapOfPeer(p) !== "sea" || p.away) return;
    this.yachtAdvance(now);
    const deck = this.yachts.deckOf(p.visitorId);
    if (!deck || deck.owner !== p.visitorId || deck.d !== YACHT_PATROL_DESIGN) return;
    const s = deck.sail;
    if (s && !(s.ph === "sail" || (s.ph === "return" && s.nv))) return this.sendTo(p, { t: "yFxNo", k, left: 0 });
    const cd = this.patrolCool.get(deck.id) ?? { jet: -Infinity, flare: -Infinity };
    // 화면 쿨타임과 시계가 조금 어긋나도 받게 0.25초 여유
    const left = cd[k] + (k === "jet" ? PATROL_JET_COOL_MS : PATROL_FLARE_COOL_MS) - 250 - now;
    if (left > 0) return this.sendTo(p, { t: "yFxNo", k, left: Math.ceil(left + 250) });
    const base = YachtDecks.baseDock(deck);
    const pose = YachtDecks.poseAt(deck, now);
    if (!base || !pose) return;
    cd[k] = now;
    this.patrolCool.set(deck.id, cd);
    const r1 = (v: number) => Math.round(v * 10) / 10;
    if (k === "flare") {
      const f = patrolFlareFrom(pose);
      this.broadcastMap("sea", encodeEvent({ t: "yFlare", id: deck.id, x: r1(f.x), y: r1(f.y) }));
      return;
    }
    const shot = patrolJetShot(base, pose);
    const hit: Sid[] = [];
    const pts: { x: number; y: number }[] = [];
    for (const q of this.peers.values()) {
      if (!q.conn || mapOfPeer(q) !== "sea" || q.away || deck.on.includes(q.visitorId)) continue;
      if (!patrolJetHitsPerson(shot, q)) continue;
      hit.push(q.sid);
      pts.push({ x: q.x, y: q.y - 8 });
    }
    const boats: [string, number, number][] = [];
    for (const o of this.yachts.all()) {
      if (o.id === deck.id) continue;
      const ob = YachtDecks.baseDock(o);
      const op = YachtDecks.poseAt(o, now);
      if (!ob || !op) continue;
      const at = patrolJetHitsBoat(shot, ob, op);
      if (!at) continue;
      boats.push([o.id, r1(at.x), r1(at.y)]);
      pts.push(at);
      for (const v of o.on) {
        const q = this.peerOfVisitor(v);
        if (q && !hit.includes(q.sid)) hit.push(q.sid);
      }
    }
    const land = patrolJetLand(shot, pts);
    this.broadcastMap("sea", encodeEvent({ t: "yJet", id: deck.id, x: r1(shot.from.x), y: r1(shot.from.y), tx: r1(land.x), ty: r1(land.y), hit, boats }));
  }

  /** 손님: [내려 달라고 하기] — 선장이 5분 넘게 조작이 없으면 바로 그 칸 앞 부잔교로 (갇힘 방지), 아니면 선장에게 알린다 */
  private yachtAsk(p: Peer<C>, now: number): void {
    this.yachtAdvance(now);
    const deck = this.yachts.deckOf(p.visitorId);
    const s = deck?.sail;
    if (!deck || !s || deck.owner === p.visitorId) return;
    if (YachtDecks.idle(deck, now, YACHT_IDLE_FREE_MS)) {
      this.yachtLeave(p, "idle", now);
      return;
    }
    if (now - (s.ask.get(p.visitorId) ?? -Infinity) < YACHT_ASK_GAP_MS) return this.sendTo(p, { t: "yAskR", ok: false });
    s.ask.set(p.visitorId, now);
    const o = this.peerOfVisitor(deck.owner);
    if (o?.conn) this.sendTo(o, { t: "yAsk", sid: p.sid, name: p.name });
    this.sendTo(p, { t: "yAskR", ok: !!o?.conn });
  }

  goblinDue(): number | null {
    return this.goblinOn ? this.goblin.due(this.online) : null;
  }

  /** 시간이 흘렀다: 사라짐·등장을 알린다. 메시지·입장·알람마다 부른다 (비교 몇 번뿐) */
  goblinCheck(now: number): void {
    if (!this.goblinOn) return;
    const r = this.goblin.check(now, this.online, (m) => this.mapOpen(m));
    // 11/26 맵 무작위(마을 50·바닷가 25·캠핑장 25) — 나타남·사라짐은 채널 모두에게 (다른 맵 사람은 「○○에 나타났어요」 + 정류장 쪽 화살표)
    if (r.gone) this.broadcast(encodeEvent({ t: "goblinGone", id: r.gone }));
    if (r.spawned) this.broadcast(goblinSpawnEvent(r.spawned));
    if (r.changed) this.host.goblinChanged?.(this.goblin.state);
  }

  /** 11/26 이 맵에 갈 수 있는 사람이 채널에 있다 (입장 토큰 허락 — 바닷가·캠핑장이 닫힌 서버면 그 몫은 마을로) */
  private mapOpen(m: MapId): boolean {
    if (m === "village") return true;
    for (const p of this.peers.values()) if (mapAllowed(m, p)) return true;
    return false;
  }

  /** 개발용 훅: 지금 바로 나오게 한다 (이미 나와 있으면 그대로). 접속자가 없으면 null. map = 11/26 맵을 정해서 (없으면 확률대로) */
  forceGoblin(now: number, map?: MapId): GoblinState["cur"] {
    if (!this.goblinOn || this.online === 0) return null;
    this.goblinCheck(now);
    if (!this.goblin.visible(now)) {
      this.broadcast(goblinSpawnEvent(this.goblin.spawn(now, (m) => this.mapOpen(m), map)));
      this.host.goblinChanged?.(this.goblin.state);
    }
    return this.goblin.state.cur;
  }

  /** 잡기 요청: 가장 먼저 닿은 한 명만. 위치는 서버가 아는 값(마지막 보고·서버 추적 위치 중 가까운 쪽)으로 잰다 */
  private onGoblinClaim(p: Peer<C>, id: string, now: number): void {
    // 11/18 보안: 실내(away — 다른 사람 화면에 안 보이는 상태)에서는 잡지 못한다
    // 11/26 고블린이 나타난 맵에 있어야 한다 (GoblinCore.claim이 맵을 본다)
    if (!this.goblinOn || !p.conn || p.away) return;
    // 순간이동(warp·같은 맵 옮기기, 11/18 입장 스폰·재접속 위치·좌석으로 옮겨 앉기) 바로 뒤에는 잡지 못한다 — 고블린 위로 순간이동해 먼저 잡는 봇을 막는다
    if (now - Math.max(p.lastWarpAt, p.lastMapAt ?? -Infinity, p.lastTeleportAt ?? -Infinity) < GOBLIN_AFTER_TELEPORT_MS) return;
    this.goblinCheck(now);
    this.chase(p, now); // 그동안 쌓인 속도 예산만큼 서버 위치를 먼저 따라잡는다
    // 클라이언트가 보고한 목표 지점은 서버 위치 가까이일 때만 인정한다 (목표만 고블린 위에 찍는 속임 방지)
    const positions = [{ x: p.x, y: p.y }];
    if (Math.hypot(p.tx - p.x, p.ty - p.y) <= GOBLIN_TARGET_SLACK) positions.push({ x: p.tx, y: p.ty });
    const points = this.goblin.claim(id, p.visitorId, positions, now, mapOfPeer(p));
    if (points === null) return;
    this.host.goblinChanged?.(this.goblin.state);
    // 11/19 "누가 잡았다"는 채널 모두에게 (캠핑장·바닷가 사람도 띠·채팅 알림으로 본다). 한 마리당 한 번, 이름은 입장 토큰 이름(p.name)
    // 옛 클라이언트: 마을은 예전처럼 토스트, 캠핑장·바닷가 장면은 이 소식을 받아도 아무것도 하지 않는다
    this.broadcast(encodeEvent({ t: "goblinCaught", id, sid: p.sid, name: p.name, points }));
    const conn = p.conn;
    const exp = Math.floor(now / 1000) + GOBLIN_GRANT_TTL_SEC;
    this.host.signGrant!({ kind: "goblin", visitorId: p.visitorId, points, nonce: id, exp }).then(
      (grant) => {
        if (!grant) return;
        this.goblin.setGrant(id, grant);
        this.host.goblinChanged?.(this.goblin.state);
        // 그 사이 다시 접속했으면 새 소켓으로 (welcome이 grantFor로 한 번 더 보내기도 한다 — 웹이 한 번만 지급)
        const cur = this.peers.get(this.byVisitor.get(p.visitorId) ?? -1);
        const to = cur?.conn ?? conn;
        this.host.send(to, encodeEvent({ t: "goblinGrant", id, grant, points }));
      },
      () => {},
    );
  }

  // ── 틱 ──

  /**
   * 100ms마다 호출된다. 바뀐 사람만 담은 델타 SNAPSHOT 1개를 모두에게 보낸다.
   * 보낼 것이 없으면 false → 호출한 쪽이 루프를 멈춘다(그래야 DO가 hibernate된다).
   */
  tick(now: number): boolean {
    this.clock = now;
    // 11/22 토큰을 기다리던 look 증서 (차면 반영 — 반영 결과는 바로 브로드캐스트)
    for (const sid of this.lookWaiting) {
      const p = this.peers.get(sid);
      if (p) this.flushLook(p, now);
      else this.lookWaiting.delete(sid);
    }
    for (const sid of this.chasing) {
      const p = this.peers.get(sid);
      if (p && this.chase(p, now)) this.markDirty(p);
    }
    // 12/3 눈싸움 배틀존: 준비 확인·경기가 있는 동안 틱을 계속 돌린다 (눈덩이·시간·끊김 판정)
    const arenaBusy = this.arena?.tick(now) ?? false;
    // 12/10 요트 출항·귀항 단계 넘기기 · 운전 중 배 자리 중계
    const yachtBusy = this.yachtTick(now);
    if (this.dirty.size > 0) {
      // 11/15 맵마다 따로 묶어 그 맵 사람에게만 (마을 사람만 있으면 예전과 똑같이 한 번)
      // 11/16 바닷가도 같은 방식으로 따로 묶는다
      const village: PeerState[] = [];
      let camp: PeerState[] | null = null;
      let sea: PeerState[] | null = null;
      // 12/10 먼바다: 채널마다 한 방 (A안 같은 바다 — 먼바다에 나온 배 사람끼리 서로 보인다), 바닷가 움직임은 먼바다에 나간 사람에게 보내지 않는다
      const zones = this.openZones(now);
      let open: Map<string, PeerState[]> | null = null;
      for (const sid of this.dirty) {
        const p = this.peers.get(sid);
        if (!p) continue;
        const z = zones?.get(sid);
        if (z !== undefined) {
          open ??= new Map();
          let list = open.get(z);
          if (!list) open.set(z, (list = []));
          list.push(this.state(p));
        } else if (p.map === "camp") (camp ??= []).push(this.state(p));
        else if (p.map === "sea") (sea ??= []).push(this.state(p));
        else village.push(this.state(p));
      }
      this.dirty.clear();
      // 엔트리 63개(512바이트)를 넘으면 나눠 보낸다. 같은 tick 번호를 쓴다.
      for (const [map, entries] of [["village", village], ["camp", camp ?? []], ["sea", sea ?? []]] as const) {
        for (let i = 0; i < entries.length; i += SNAPSHOT_MAX_ENTRIES) {
          const data = encodeSnapshot(this.tickNo, entries.slice(i, i + SNAPSHOT_MAX_ENTRIES));
          if (map === "sea" && zones) this.sendZone(zones, null, data);
          else this.broadcastMap(map, data);
        }
      }
      if (open && zones) for (const [z, entries] of open) for (let i = 0; i < entries.length; i += SNAPSHOT_MAX_ENTRIES) this.sendZone(zones, z, encodeSnapshot(this.tickNo, entries.slice(i, i + SNAPSHOT_MAX_ENTRIES)));
      this.tickNo = (this.tickNo + 1) & 0xffff;
      return true;
    }
    if (this.chasing.size > 0 || this.lookWaiting.size > 0 || arenaBusy || yachtBusy) return true;
    // 루프가 멈춘다 = 곧 hibernate될 수 있다. MOVE마다 하지 않고 이때 한 번 attachment를 갱신한다.
    for (const p of this.peers.values()) if (!p.saved) this.save(p);
    // 12/10 운전 중 배 자리도 이때 저장 (잠들었다 깨면 그 자리에서)
    if (this.yachtSaveDirty) {
      this.yachtSaveDirty = false;
      this.host.yachtsChanged?.(this.yachts.snapshot(now));
    }
    return false;
  }

  // ── 내부 ──

  private kick(p: Peer<C>, code: number, reason: string): void {
    p.closeCode = code;
    if (p.conn) {
      this.host.persist(p.conn, null);
      this.host.close(p.conn, code, reason);
    }
    this.remove(p);
  }

  /** 퇴장: 좌석 해제 → leave 브로드캐스트 → 인원 보고 */
  private remove(p: Peer<C>, now = Date.now()): void {
    // 11/27 마지막 맵 (LAST_MAP_MS 안에 이 채널·다른 채널로 다시 들어오면 그 맵으로 — 탭을 닫았다 다른 탭으로 맵을 건너뛰지 못하게)
    if (!this.cfg.room) {
      this.lastMap.delete(p.visitorId);
      this.lastMap.set(p.visitorId, { m: mapOfPeer(p), at: now });
      if (this.lastMap.size > 4_000) this.lastMap.delete(this.lastMap.keys().next().value!);
    }
    if (p.conn) {
      this.bySocket.delete(p.conn);
      p.conn = null;
    }
    if (p.seatId) this.releaseSeat(p, "quit");
    if (mapOfPeer(p) === "camp" && !this.cfg.room) this.leaveSnow(p);
    this.arena?.drop(p.visitorId, now);
    // 12/9 요트: 나간 사람은 배에서 내린다 (주인이면 배를 닫고 손님 모두 부잔교로 — 다시 들어오면 부잔교에서)
    // 12/10 연안 항해 중 선장이 나갔고 손님이 남아 있으면 서버가 자동 항해로 칸까지 몰고, 닿으면 손님을 부잔교로 (yachtAdvance)
    if (!this.yachtCaptainLeft(p, now)) this.yachtLeave(p, "owner", now, false);
    this.peers.delete(p.sid);
    this.byVisitor.delete(p.visitorId);
    this.dirty.delete(p.sid);
    this.chasing.delete(p.sid);
    this.lookWaiting.delete(p.sid);
    this.broadcastMap(mapOfPeer(p), encodeEvent({ t: "leave", sid: p.sid }));
    this.host.countChanged(this.count);
    this.broadcastCount();
    this.host.visitorLeft(p.visitorId, p.closeCode);
    this.host.liveChanged?.(true);
  }

  private markDirty(p: Peer<C>): void {
    this.dirty.add(p.sid);
    p.saved = false;
    this.host.requestTick();
    this.host.liveChanged?.(false);
  }

  private save(p: Peer<C>): void {
    if (p.conn) this.host.persist(p.conn, this.record(p));
    p.saved = true;
  }

  private adopt(rec: PeerRecord, conn: C | null, until: number, now: number): boolean {
    if (this.peers.has(rec.sid) || this.byVisitor.has(rec.visitorId)) return false;
    const p = this.adoptNew(rec, conn, now);
    p.until = until;
    if (mapOfPeer(p) === "sea") {
      this.adoptFarmMove(p);
      this.adoptFarmRide(p);
    }
    if (p.seatId) {
      const map = mapOfPeer(p);
      // 12/16 카약(pK 자리)을 뺐다: 배포 전 카약에 타 있던 사람은 그 물에서 헤엄으로 (모르는 자리라 아래에서 놓는다 — 다음 MOVE로 화면이 맞춘다)
      if (map === "sea" && p.state === STATE.boat && !this.slotIn(map, p.seatId)) p.state = STATE.swim;
      if (!this.slotIn(map, p.seatId) || this.seats.has(seatKey(map, p.seatId))) p.seatId = null;
      else this.seats.set(seatKey(map, p.seatId), p.sid);
    }
    if (!p.seatId) {
      p.mood = undefined;
      p.rod = undefined;
    }
    return true;
  }

  /**
   * 12/9 양식장 이사 (배포 전 스냅샷·유예 예약에서 되살린 사람): 옛 좌대 낚시 자리(좌표 id)에 앉아 있었으면 새 자리 id·새 의자 자리로,
   * 옛 양식장 판 위에 서 있었으면 새 양식장의 같은 자리로 (그대로 두면 빈 물에 빠진다 — 입장권·자동 낚시가 이어진다)
   */
  /**
   * 12/10 되살린 사람이 양식장 판 위에서 타는 펫에 타 있었으면 내리고, 튜브·제트스키·카약을 탄 채 양식장 둘레 안이었으면
   * 자리를 놓고 둘레 밖 물로 (가두리 물칸 막이 안에 갇히지 않게 — 판 위면 그 자리에 선다)
   */
  private adoptFarmRide(p: Peer<C>): void {
    if (p.ride && onSeaFarmDeck(p.x, p.y)) p.ride = undefined;
    if (!p.seatId || !seaRideSeat(p.seatId) || !seaFarmRideBlocked(p.x, p.y, 0)) return;
    p.seatId = null;
    p.state = onSeaFarmDeck(p.x, p.y) ? STATE.idle : STATE.swim;
    if (p.state === STATE.idle) return;
    const to = seaFarmRideExit(p.x, p.y);
    p.x = p.tx = to.x;
    p.y = p.ty = to.y;
  }

  private adoptFarmMove(p: Peer<C>): void {
    if (p.seatId) {
      // 12/12 둥근 양식장: 같은 자리 id(f_farmN)여도 의자 자리가 바뀌어 늘 새 의자로 (옛 좌표 id는 새 id로)
      const id = seaFarmCanonSpot(p.seatId);
      const n = seaFarmOfSpot(id);
      const at = n !== null ? seaFarmSeat(n) : null;
      if (at) {
        p.seatId = id;
        p.x = p.tx = at.x;
        p.y = p.ty = at.y;
      }
      return;
    }
    // 배포 뒤 그 물에서 헤엄치던 사람은 그대로 (판 위에 서 있던 사람만 옮긴다). 12/12 새 둥근 양식장 몸(가두리 물·둘레) 안에서 헤엄치던 사람은 둘레 밖 물로
    if (p.state === STATE.swim || p.state === STATE.dive) {
      if (!seaFarmSwimBlocked(p.x, p.y)) return;
      const o = seaFarmPushOut(p.x, p.y, 12);
      p.x = p.tx = o.x;
      p.y = p.ty = o.y;
      return;
    }
    const to = seaFarmMovedPos(p.x, p.y);
    if (!to) return;
    p.x = p.tx = to.x;
    p.y = p.ty = to.y;
  }

  private adoptNew(rec: PeerRecord, conn: C | null, now: number): Peer<C> {
    const p: Peer<C> = {
      ...this.record(rec),
      conn,
      until: 0,
      tx: rec.x,
      ty: rec.y,
      rate: new RateLimiter(),
      budget: new MoveBudget(now),
      lastWarpAt: -Infinity,
      lastEmoteAt: -Infinity,
      lastGraveEventAt: -Infinity,
      lastFireworkAt: -Infinity,
      lastSyncAt: -Infinity,
      lastActAt: -Infinity,
      lastSayAt: -Infinity,
      lastSeenAt: now,
      saved: true,
    };
    this.peers.set(p.sid, p);
    this.byVisitor.set(p.visitorId, p.sid);
    if (conn) this.bySocket.set(conn, p.sid);
    return p;
  }

  private resetConnState(p: Peer<C>, now: number): void {
    p.rate = new RateLimiter();
    p.budget = new MoveBudget(now);
    p.lastWarpAt = -Infinity;
    // 11/18 보안: 다시 붙으면(?x=&y= 위치 옮기기 포함) 순간이동으로 친다 — 고블린 2초 제한
    p.lastTeleportAt = now;
    p.lastEmoteAt = -Infinity;
    p.lastGraveEventAt = -Infinity;
    p.lookBucket = undefined;
    p.lookPending = undefined;
    this.lookWaiting.delete(p.sid);
    p.lastFireworkAt = -Infinity;
    p.lastSyncAt = -Infinity;
    p.lastActAt = -Infinity;
    p.lastSayAt = -Infinity;
    p.lastSeenAt = now;
  }

  private sendTo(p: Peer<C>, msg: S2C): void {
    if (p.conn) this.host.send(p.conn, encodeEvent(msg));
  }

  /** 접속 중인 모두에게 (except 제외). 유예 중인 피어는 소켓이 없으므로 건너뛴다. */
  /**
   * 11/15 채널 전체 인원이 바뀌었다 → 모두에게 (맵 상관없이). 같은 맵 사람만 보이게 된 뒤에도 HUD는 채널 전체 인원을 보여 준다.
   * 옛 클라이언트는 모르는 t라 버린다. 방(집·사냥터)은 보내지 않는다. except = 방금 들어온 사람 (welcome에 이미 n이 있다)
   */
  private broadcastCount(except?: number): void {
    if (this.cfg.room) return;
    this.broadcast(encodeEvent({ t: "count", n: this.shownCount }), except);
  }

  private broadcast(data: string | ArrayBuffer, except?: number): void {
    for (const p of this.peers.values()) if (p.conn && p.sid !== except) this.host.send(p.conn, data);
  }

  /**
   * 12/10 먼바다에 나가 있는 사람 → 방 이름. 먼바다 배가 없으면 null (예전과 똑같이 맵마다 보낸다).
   * 배 자리가 먼바다(protocol openSea)에 있는 동안 — 출항 물보라가 덮인 뒤부터 귀항 물보라가 덮일 때까지.
   * 12/10 운영자 확정 A안 「같은 바다」: 같은 채널 먼바다는 한 방 (OPEN_ZONE — 배끼리 탄 사람·움직임이 서로 보인다. 예전엔 배마다 따로였다)
   */
  private openZones(now: number): Map<number, string> | null {
    if (this.cfg.room || this.yachts.size === 0) return null;
    let out: Map<number, string> | null = null;
    for (const deck of this.yachts.all()) {
      if (deck.sail?.m !== "open") continue;
      const pose = YachtDecks.poseAt(deck, now);
      if (!pose || !inOpenSea(pose.x, pose.y)) continue;
      for (const v of deck.on) {
        const q = this.peerOfVisitor(v);
        if (q && mapOfPeer(q) === "sea") (out ??= new Map()).set(q.sid, OPEN_ZONE);
      }
    }
    return out;
  }

  /** 바닷가 접속자 중 그 방(먼바다 배 id, null = 바닷가)에 있는 사람에게만 */
  private sendZone(zones: Map<number, string>, zone: string | null, data: string | ArrayBuffer): void {
    for (const p of this.peers.values()) if (p.conn && mapOfPeer(p) === "sea" && (zones.get(p.sid) ?? null) === zone) this.host.send(p.conn, data);
  }

  /** 11/15 그 맵에 있는 접속자에게만 (except 제외). 옛 클라이언트는 언제나 마을에 있다 */
  private broadcastMap(map: MapId, data: string | ArrayBuffer, except?: number): void {
    for (const p of this.peers.values()) if (p.conn && p.sid !== except && mapOfPeer(p) === map) this.host.send(p.conn, data);
  }

  private state(p: Peer<C>): PeerState {
    // 12/10 항해 중인 배에 탄 사람은 배 기준 좌표 (화면이 자기 화면의 배 자리에 붙여 그린다 — protocol yachtSail)
    if (p.yr) return { sid: p.sid, x: encodeYachtRel(p.yr.x), y: encodeYachtRel(p.yr.y), state: p.state, dir: p.dir };
    return { sid: p.sid, x: p.x, y: p.y, state: p.state, dir: p.dir };
  }

  private info(p: Peer<C>): PeerInfo {
    return {
      ...this.state(p),
      name: p.name,
      color: p.color,
      look: lookWithPetFallback(p.look),
      body: p.body,
      ...(hasDye(p.dye) ? { dye: p.dye } : {}),
      ...(p.mood ? { mood: p.mood } : {}),
      ...(p.staff ? { staff: true as const } : {}),
      ...(p.dex ? { dex: p.dex } : {}),
      ...(p.champ ? { champ: p.champ } : {}),
      ...(p.mgr ? { mgr: true as const } : {}),
      ...(p.nb ? { nb: p.nb } : {}),
      ...(p.ride ? { ride: true as const } : {}),
      ...(p.rod ? { rod: true as const } : {}),
      ...(p.away ? { away: true as const } : {}),
      ...(p.dim ? { dim: true as const } : {}),
      ...(p.bbq ? { bbq: p.bbq } : {}),
      ...(p.spd ? { spd: p.spd } : {}),
      ...(p.drunk ? { drunk: p.drunk } : {}),
      ...(p.snow && p.map === "camp" ? { snow: p.snow } : {}),
      ...(p.ck?.length ? { ck: p.ck } : {}),
    };
  }

  /** 저장 형태로 복사. 이전 버전 attachment·예약에는 look/body/joinedAt이 없을 수 있어 기본값을 채운다 */
  private record(r: PeerRecord): PeerRecord {
    const { sid, visitorId, name, color, x, y, state, dir, seatId } = r;
    const look = Array.isArray(r.look) ? r.look : [];
    // 24번 벤치 상태는 좌석이 있을 때만 이어 간다
    const mood = seatId && isSeatMood(r.mood) ? { mood: r.mood } : {};
    // 타는 펫은 자리에 앉아 있지 않고 타는 펫을 입고 있을 때만 이어 간다
    const ride = r.ride === true && !seatId && ridePetOfLook(look) ? { ride: true as const } : {};
    // 배 위 낚싯대는 조각배 자리에 앉아 있을 때만 이어 간다
    const rod = r.rod === true && seatId && boatSeatById(seatId) ? { rod: true as const } : {};
    return { sid, visitorId, name, color, x, y, state, dir, seatId, look, body: r.body ?? "hood", ...(hasDye(r.dye) ? { dye: r.dye } : {}), ...mood, ...ride, ...rod, ...(r.away === true ? { away: true as const } : {}), ...(r.away === true && isAwayPlace(r.place) ? { place: r.place } : {}), ...(r.away === true && r.place === "house" && typeof r.house === "string" ? { house: r.house } : {}), ...(r.dim === true ? { dim: true as const } : {}), ...(r.staff === true ? { staff: true as const } : {}), ...(isDexBadge(r.dex) ? { dex: r.dex } : {}), ...(isChampValue(r.champ) ? { champ: r.champ } : {}), ...(r.mgr === true ? { mgr: true as const } : {}), ...(isSproutUntil(r.nb) ? { nb: r.nb } : {}), joinedAt: r.joinedAt ?? 0, ...(isAwayMap(r.map) ? { map: r.map } : {}), ...(r.camp === true ? { camp: true as const } : {}), ...(r.sea === true ? { sea: true as const } : {}), ...(isBbqEffect(r.bbq) ? { bbq: { i: r.bbq.i, u: r.bbq.u } } : {}), ...(isBbqEffect(r.spd) ? { spd: { i: r.spd.i, u: r.spd.u } } : {}), ...(isDrunkState(r.drunk) ? { drunk: { lv: r.drunk.lv, at: r.drunk.at } } : {}), ...snowOfRecord(r), ...(r.rf === true ? { rf: true as const } : {}), ...(r.ff === true ? { ff: true as const } : {}), ...ckOfRecord(r) };
  }
}

/**
 * 11/22 다시 붙을 때 새싹 끝 시각이 눈에 띄게 바뀌었는지 (켜짐·꺼짐, 또는 1분 넘게 차이) → 다른 사람에게 join을 다시 보낸다.
 * 끝 시각은 입장할 때마다 "지금 + 남은 분"으로 새로 정해 몇 초씩 흔들리므로, 그 정도로는 다시 알리지 않는다
 */
function sproutMoved(prev: number | undefined, next: number | undefined): boolean {
  if (!prev || !next) return !!prev !== !!next;
  return Math.abs(prev - next) > 60_000;
}

/** 12/1 저장 형태의 요리 꾸미기 버프 (모양이 맞는 것만 — 끝난 것도 그대로, 화면이 거른다) */
function ckOfRecord(r: PeerRecord): { ck?: CookFx[] } {
  const ck = sanitizeCookFx(r.ck);
  return ck.length ? { ck } : {};
}

/** 11/18 저장 형태의 들고 있는 눈덩이 (캠핑장에 있을 때만, 모양이 맞을 때만) */
function snowOfRecord(r: PeerRecord): { snow?: SnowHold } {
  const h = r.map === "camp" ? parseSnowHold(r.snow) : null;
  return h ? { snow: h } : {};
}

/** 들고 있는 상태가 같은지 */
function sameHold(a: SnowHold | undefined, b: SnowHold | null): boolean {
  if (!a || !b) return !a && !b;
  return a.s === b.s && !!a.r === !!b.r;
}

/** 11/20 채팅 줄에 싣는 닉네임 꾸미기 id (이름 글자·이름표, 없으면 undefined) */
function chatNameStyle(look: readonly string[]): string[] | undefined {
  const { color, plate } = nameStyleOfLook(look);
  const ids = [color, plate].filter((x): x is string => x !== null);
  return ids.length ? ids : undefined;
}
