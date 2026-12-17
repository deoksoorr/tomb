import {
  ACT_KINDS,
  CLIENT_VERSION,
  isPhraseId,
  isSproutUntil,
  CHAT_MAX,
  isEmoId,
  isSeatMood,
  CLOSE,
  MAX_JOIN_RETRIES,
  MOVE_STEADY_MS,
  QUEUE_POLL_MS,
  STATE,
  PING,
  PONG,
  SPECTATOR_POLL_MS,
  WARP_COOLDOWN_MS,
  decodeSnapshot,
  encodeEvent,
  encodeMove,
  parseS2C,
  parseMegaPinMsg,
  parseHomesMsg,
  parseStatueMsg,
  type MegaPinMsg,
  type HomesMsg,
  type StatueMsg,
  pickChannel,
  type ActKind,
  type AwayPlace,
  type C2S,
  type PhraseId,
  type EmoId,
  type SeatMood,
  type EmoteKind,
  type GraveEventKind,
  type GoblinInfo,
  goblinMapOf,
  goblinRoute,
  type MapId,
  type ChatPlace,
  chatTagOf,
  mapOf,
  type BbqItemId,
  isBbqId,
  isRaftBoard,
  type RaftBoardEntry,
  type RaftOutWhy,
  parseSnowmanInfo,
  parseSnowHold,
  parseSnowStackInfo,
  parseSnowballMsg,
  SNOWBALL_HIT_H_MAX,
  isSnowBall,
  isSnowmanDenyWhy,
  isSnowAct,
  type SnowAct,
  type SnowBall,
  type SnowHold,
  type SnowmanDenyWhy,
  type SnowmanInfo,
  type SnowStackInfo,
  type PeerInfo,
  type PeerState,
  type QueueStatus,
  type Sid,
  type WelcomeMsg,
  type WhisperMsg,
  WHO_ON_MAX,
  readChatNameStyle,
  fireworkShowMs,
} from "@tomb/protocol";
import type { AppearanceChange } from "../sprites/avatar";
import { readChatLog, type IncomingChatLine } from "../logic/chatLog";
import { fetchLobby } from "@/lib/realtime";
import type { ApiError, JoinRequest, JoinResponse } from "@/lib/types";
import { bridge, type NetMode } from "../bridge";
import { backoffDelay, retryDelay, retrySoonOnVisible } from "./backoff";
import { workerInterval, type IntervalHandle } from "./workerTimer";
import { LookPacer } from "./lookPacer";
import { isPermanentJoinError, JoinLimiter, reusableToken, utf8Bytes, type CachedToken } from "./joinPolicy";
import { MoveThrottle, type NetPose } from "./sendThrottle";
import { bodyFromWsUrl, SYNC_EVERY_MS, SyncPolicy } from "./syncPolicy";
import { deviceHeaders } from "@/lib/deviceMark";
import { signalMaintenance } from "@/lib/maintClient";
import { sessionSource } from "@/lib/signupSourceClient";
import { CHANNEL_FULL_MSG, lobbyChannelFull } from "./switchPolicy";
import { tabId } from "@/lib/tabId";
import { COOK_FX_INTERVAL_MS, decodeSchools, isYachtSailDeny, parseCookShareOffer, sanitizeCookFx, staffTpDenyText, type ArenaMode, type ArenaTeam, type CookFx, type StaffTpDenyWhy, type YachtSailMode } from "@tomb/protocol";
import { arenaClient, isArenaMsg } from "../arena/ArenaClient";

/** 12/1 요리 증서를 다시 붙을 때 한 번 더 보내는 시간 (증서는 60초짜리) */
const COOK_GRANT_RESEND_MS = 55_000;

// 실시간 연결 (명세 3-2, 4-1).
//  - (재)연결마다 POST /api/join 으로 새 토큰을 받는다 (토큰 60초 유효). 같은 채널로 돌아가면 서버 유예(20초) 안에서 sid·좌석 유지
//  - wsUrl + &x=..&y=..(현재 위치)&v=CLIENT_VERSION 으로 접속 → welcome → join/leave/seat/emote/graveEvent JSON + 100ms 델타 SNAPSHOT
//  - MOVE: 움직이는 동안 ≤10Hz, 상태가 바뀌면 즉시 1회, 정지·앉기 중엔 0회, 탭이 숨으면 멈추고 돌아오면 1회
//  - 끊기면 0.5→1→2→4→8s(지터) 백오프. 실시간 서버가 없어도 게임은 혼자 그대로 돌아간다 (mode "offline")
//  - 4001 만석: 로비를 보고 다른 채널로 최대 3회 → 그래도 안 되면 관람 모드(30초마다 로비 확인 후 합류).
//    단 일부러 옮기는 채널 이동(switchChannel)은 꽉 찬 채널로 절대 가지 않는다: 떠나기 전에 로비를 보고 만석이면 그대로 있고,
//    들어가는 순간 만석(경합)이면 다른 채널·관람 모드가 아니라 온 채널로 돌아온다 (switchPolicy)
//  - 4002 다른 탭에서 접속: "replaced", 재접속하지 않음 / 4003 토큰 만료: 새 토큰으로 바로 재접속 / 4008 과다 전송
//  - 4004 잘못된 요청: 자동 배정으로 다시 / /api/join 400: 재시도해도 소용없으니 offline + 안내 1회
//  - 4010 옛 버전(큰 패치): 재접속하지 않고 app:outdated → UI가 업데이트 창을 띄워 새로고침한다
//  - 4011 운영자 강퇴: 재접속하지 않고 안내만 / 4012 이용 제한: 재접속하지 않고 app:banned → UI가 새로고침(제한 화면)
//  - 4013 서버 점검(11/26): 재접속하지 않고 점검 화면 (lib/maintClient — 끝나면 화면이 새로고침한다)
//  - 클라이언트가 끊는 경우: 의도적 퇴장(stop)만 1000, 채널 이동·타임아웃 등은 4000
//    (서버는 1000을 "떠남"으로 보고 재연결 유예 없이 자리를 비운다. 채널 이동은 옛 자리를 유예로 남겨 두었다가
//     새 채널에 들어가면 로비가 바로 정리하고(claim → kick), 새 채널이 꽉 차 거절되면 그 자리로 돌아온다)
//  - 대기열(/api/join → queue): 혼자 걸으며 queueUrl을 QUEUE_POLL_MS마다 확인, admitted면 그 채널로 입장
//  - 자가 복구: 탭이 보이는 동안 3분마다(PEER_SYNC_MS×3), 탭이 다시 보일 때, 이상 징후(모르는 sid의 스냅샷·인원 불일치)일 때만
//    sync → peers로 원격 아바타 목록을 서버 기준으로 맞춘다 (가만히 있으면 서버를 깨우지 않는다. 숨은 탭은 핑만)

export type NetCallbacks = {
  getPose(out: NetPose): NetPose;
  getFps(): number;
  onWelcome(msg: WelcomeMsg): void;
  onJoin(p: PeerInfo): void;
  onLeave(sid: Sid): void;
  onSnapshot(entries: readonly PeerState[], t: number): void;
  onSeat(seatId: string, sid: Sid | null): void;
  onSeatDenied(seatId: string): void;
  onEmote(sid: Sid, kind: EmoteKind, graveId: string): void;
  onGraveEvent(sid: Sid, kind: GraveEventKind, graveId: string): void;
  /** 연결이 끊김/채널 이동/관람 모드: 원격 아바타와 좌석 점유표를 비운다 */
  onReset(): void;
  /** sync 응답: 서버가 아는 접속자 전체 (나 제외) */
  onPeers(peers: PeerInfo[], seats: Record<string, Sid>): void;
  /** extra = 46·25번 염색·몸 모양 변경 (새 서버만 보낸다) */
  onLook(sid: Sid, look: string[], extra?: AppearanceChange): void;
  /** wait = 11/20 광역 불꽃쇼가 앞 쇼 뒤로 밀린 ms (없으면 0) */
  onFirework(sid: Sid, item: string, x: number, y: number, wait?: number): void;
  /** 한 번 하는 동작 (종 치기·물 튀기기·손 흔들기·환호). 내 것은 오지 않는다 */
  onAct(sid: Sid, kind: ActKind, x: number, y: number): void;
  /** 11/26 같은 채널 누가 맵 소품을 썼다 (캠핑장 촌캉스 아궁이 불 켜기 등 — 뜻은 장면이 정한다, 저장 없음) */
  onUse?(sid: Sid, u: string, a: number): void;
  /** 정해진 문장 말풍선 (PHRASES id). 내 것은 오지 않는다 */
  onSay(sid: Sid, id: PhraseId): void;
  /** 5번 이모티콘 (EMOS id). 내 것은 오지 않는다 */
  onEmo?(sid: Sid, id: EmoId): void;
  /** 말풍선 자유 채팅 (서버가 가린 글). 내 것은 오지 않는다. id = 서버 줄 id (옛 서버는 없음) */
  /** 11/16 meta = 실시간 서버가 실은 이름·딱지·맵 (다른 맵 사람은 화면에 없어 이름을 여기서 안다) */
  onChat?(sid: Sid, text: string, id?: string, meta?: ChatMeta): void;
  /** 입장·재접속·실내에서 복귀 때 이 채널의 최근 1분 채팅 (이 기기 시계로 옮긴 줄, 내 줄은 mine) */
  onChatLog?(lines: IncomingChatLine[]): void;
  /** 24번 벤치 상태 (SEAT_MOODS id, "" = 풀림). 서버가 받아들인 내 것도 온다 */
  onMood?(sid: Sid, mood: SeatMood | ""): void;
  /** 동물원 타는 펫에 올라탐·내림. 서버가 받아들인 내 것도 온다 (자리에 앉거나 물에 들어가면 서버가 내리기도 한다) */
  onRide?(sid: Sid, on: boolean): void;
  /** 4번 배 위 낚싯대를 드리움·거둠. 서버가 받아들인 내 것도 온다 (배에서 내리면 서버가 거두기도 한다) */
  onRod?(sid: Sid, on: boolean): void;
  /** 다른 사람이 실내(상점·집·사냥터 등)에 들어감·나옴. 내 것은 오지 않는다 (늦게 온 사람 것은 PeerInfo.away) */
  onAway?(sid: Sid, on: boolean): void;
  /** 입장 토큰에 든 내 아바타 몸 모양 (계정에 저장된 값) */
  onSelfBody?(body: string): void;
  // ── 22번 황금 고블린 ──
  // 11/26 나타남·사라짐·잡힘은 더 이상 장면 콜백으로 보내지 않는다 — 채널 전체 소식이라 RealtimeClient가 goblinNow()·goblinEnd로 들고 있고
  // 장면마다 GoblinActor(game/world/life)가 읽어 그린다. 아래 셋은 옛 장면 코드가 남아 있어도 컴파일되게 남겨 둔 자리 (부르지 않는다)
  /** @deprecated 11/26부터 부르지 않는다 (GoblinActor) */
  onGoblin?(g: GoblinInfo): void;
  /** @deprecated 11/26부터 부르지 않는다 (GoblinActor) */
  onGoblinGone?(id: string): void;
  /** @deprecated 11/26부터 부르지 않는다 (GoblinActor) */
  onGoblinCaught?(id: string, sid: Sid, name: string, points: number): void;
  /** 내가 잡았다: 보상 증서 */
  onGoblinGrant?(id: string, grant: string, points: number): void;
  /** 23번 확성기 한마디 (내 것 포함, 서버가 서명된 문장만 보낸다) */
  /** 서버에서 내 계정(포인트·선물함)이 바뀌었다 → UI가 /api/me를 다시 받는다 */
  onMeStale?(): void;
  /** 친구가 들어왔다·나갔다 (실시간 서버가 밀어 준다) */
  onFriend?(m: { key: string; name: string; on: boolean }): void;
  /** 11/16 이스터에그: 채널 누군가 「다람쥐를 뿌려라」 → 다람쥐가 쏟아진다 (맵 상관없이, 내 것 포함) */
  onSquirrels?(m: { by: string; seed: number; at: number }): void;
  /** 11/17 운영자만: 쿨다운 중에 주문을 쳤다 → 남은 시간 (ms) */
  onSquirrelsWait?(left: number): void;
  onMegaphone?(m: { id: string; name: string; text: string; scope: "channel" | "all"; ch: number; at: number; staff?: true; system?: true; replaces?: string; mgr?: true }): void;
  /** 11/17 확성기 창 고정 공지가 바뀌었다 (운영자가 쓰거나 지움) */
  onMegaPin?(m: MegaPinMsg): void;
  /** 11/26 이 채널의 zone 집 목록이 바뀌었다 (누가 분양·외관·디자인·앞마당·넓히기) → 같은 v로 다시 받는다 */
  onHomes?(m: HomesMsg): void;
  /** 12/7 기부 동상 순위·축복 바뀜 (사람이 있는 채널 모두) */
  onStatue?(m: StatueMsg): void;
  /**
   * 11/15 맵을 옮겼다 (switchMap의 답). map = 서버가 정한 지금 맵 (허락이 없으면 옮기기 전 맵 그대로),
   * peers·seats = 그 맵 사람(나 빼고)과 그 사람들이 앉은 자리
   */
  onMapped?(map: MapId, peers: PeerInfo[], seats: Record<string, Sid>): void;
  /** 11/15 캠핑장 바베큐: sid가 먹고 until(epoch ms)까지 커졌다 (서버가 증서를 확인한 것만, 내 것도 온다) */
  /** 11/15 바베큐 한 접시·한 잔 (같은 맵, 내 것 포함). 마실 거리면 lv·at = 취기 */
  onBbq?(sid: Sid, item: BbqItemId, until: number, lv?: number, at?: number): void;
  /** 12/1 요리 꾸미기 버프가 바뀌었다 (같은 맵, 내 것 포함 — 목록 전체) */
  onCook?(sid: Sid, ck: CookFx[]): void;
  /** 11/27 서버가 나를 좌대 마루에서 내려보냈다 → (x,y)로 옮긴다 (캠핑장 장면만) */
  onRaftOut?(n: number, x: number, y: number, why: RaftOutWhy): void;
  /** 11/27 이 채널 좌대 주인 표 (캠핑장에 들어올 때·바뀔 때) */
  onRafts?(board: RaftBoardEntry[]): void;
  /** 12/9 서버가 나를 양식장 좌대 발판에서 내려보냈다 → (x,y) 판 위로 옮긴다 (바닷가 장면만) */
  onFarmOut?(n: number, x: number, y: number, why: RaftOutWhy): void;
  /** 12/9 이 채널 양식장 주인 표 (바닷가에 들어올 때·바뀔 때) */
  onFarms?(board: RaftBoardEntry[]): void;
  // ── 11/17 캠핑장 눈사람 (캠핑장 장면만 받는다) ──
  /** 캠핑장에 들어왔다: 지금 서 있는 눈사람 전부와 11/18 쌓는 중인 덩이 전부 */
  onSnowmen?(list: SnowmanInfo[], stacks: SnowStackInfo[]): void;
  /** 누가 세웠다 (내 것 포함, sid = 세운 사람, st = 눈사람으로 바뀐 덩이) */
  onSnowman?(s: SnowmanInfo, sid: Sid, st?: string): void;
  /** 개수가 넘쳐 서버가 먼저 녹였다. brk = 11/26 세운 사람이 허물었다 (눈가루와 함께 바로 사라진다 — 아니면 녹은 것처럼 웅덩이) */
  onSnowmanGone?(id: string, brk?: boolean): void;
  /** 내 내려놓기·올리기·다시 들기(a)를 서버가 받지 않았다 */
  onSnowmanDenied?(why: SnowmanDenyWhy, a?: SnowAct, id?: string): void;
  /** 11/18 누가 들고 있는 눈덩이가 바뀌었다 (나 빼고) */
  onSnowHold?(sid: Sid, h: SnowHold | null): void;
  /** 11/18 덩이가 놓였다·바뀌었다 (내 것은 확인). h = 주인이 이제 든 크기 (없으면 빈손) */
  onSnowStack?(st: SnowStackInfo, h?: SnowBall): void;
  /** 11/18 덩이가 사라졌다. took = 주인이 마지막 덩이를 다시 들었다, brk = 11/26 주인이 허물었다 */
  onSnowStackGone?(id: string, sid: Sid, took?: SnowBall, brk?: boolean): void;
  // ── 11/18 마을·캠핑장 눈싸움 (같은 맵) ──
  /** sid가 n번 눈을 (x,y)에서 (tx,ty)로 던졌다 (내 것은 오지 않는다) */
  onSnowball?(sid: Sid, n: number, x: number, y: number, tx: number, ty: number): void;
  /** sid가 by의 n번 눈에 맞았다 (내가 맞았거나 맞힌 것도 온다). h = 맞은 높이 (없으면 얼굴) */
  onSnowHit?(sid: Sid, by: Sid, n: number, h?: number): void;
};

/** 11/16 채팅에 실려 오는 보낸 사람 정보 (맵이 달라 화면에 없는 사람도 채팅창에 쓰게) */
export type ChatMeta = { name?: string; staff?: true; mgr?: true; /** 11/17 사냥 중이면 "hunt" */ m?: ChatPlace; /** 11/20 서버가 실은 닉네임 꾸미기 id (다른 맵 사람) */ ns?: string[]; /** 11/22 새싹(새 이웃)이 쓴 줄 */ nb?: true };

/** 맵이 바뀌어도 늘 처음 콜백(월드)이 받는 것: 계정·친구·확성기·내 몸 모양·고블린 보상 */
const GLOBAL_CALLBACKS = ["onMegaphone", "onMegaPin", "onHomes", "onStatue", "onMeStale", "onFriend", "onSelfBody", "onGoblinGrant", "onSquirrels", "onSquirrelsWait"] as const;
/** 맵 옮기기 답을 기다리는 시간 */
const MAP_REPLY_MS = 4000;
/** 맵 옮기기 답이 없을 때 다시 보내는 횟수 (서버는 맵 요청을 1초에 한 번만 받는다 — MAP_REPLY_MS 간격이면 넉넉하다) */
const MAP_RETRIES = 2;
/**
 * 11/26 맵 요청 사이 최소 간격 (서버 MAP_INTERVAL_MS 1초 + 여유). 창밖 연출 없이 캠핑장 → 마을 → 바닷가를 곧바로 옮기면(집에서 나와 그 집 맵으로)
 * 두 번째 요청이 1초 안에 가 서버가 버리고 4초 뒤 다시 보낼 때까지 맵이 어긋났다 → 그만큼 기다렸다 보낸다 (그동안 위치도 보내지 않는다)
 */
const MAP_GAP_MS = 1_100;
/** 12/5 화면 꺼짐·켜짐(dim) 알림 최소 간격 (서버 DIM_INTERVAL_MS 0.5초 + 여유) */
const DIM_GAP_MS = 1_000;
/** 맵을 옮기는 중에 버리는 옛 맵 소식 (사람·자리·몸짓·말풍선). 11/19 goblinCaught, 11/26 goblin·goblinMap·goblinGone은 채널 모두에게 오는 소식이라 버리지 않는다 */
const OLD_MAP_EVENTS = new Set(["join", "leave", "seat", "emote", "graveEvent", "look", "act", "say", "emo", "chat", "mood", "ride", "rod", "away", "firework", "peers", "chatLog", "bbq", "cook", "snowman", "snowmanGone", "snowHold", "snowStack", "snowStackGone", "snowball", "snowHit", "dim", "tpFx", "raftOut", "rafts", "farmOut", "farms"]);

/** 11/26 끝난 황금 고블린: caught = 누가 잡았다 (mine = 나), 아니면 아무도 못 잡고 사라졌다 */
export type GoblinEnd = { id: string; caught: boolean; name?: string; points?: number; mine?: boolean };

export type NetOptions = { name: string; color: string; channel: number | "auto"; debug?: boolean; body?: string };

class JoinError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** 서버 오류 코드 (47번: BANNED = 이용 제한) */
    readonly code?: string,
  ) {
    super(message);
  }
}

// 핑 주기. 수신 메시지 수가 곧 DO 요청 수(20건=1요청)라서, 평소엔 생존 확인용으로 드물게 보내고
// ?debug=1 HUD에서 RTT를 볼 때만 자주 보낸다. 서버는 60초 넘게 조용한 소켓을 유령으로 보고 닫는다.
const PING_MS = 15_000;
const DEBUG_PING_MS = 2_000;
/** 핑 주기 + 이만큼 퐁이 없으면 죽은 연결로 본다 */
const PONG_GRACE_MS = 10_000;
/** 숨은 탭에서 이만큼 퐁이 없으면 죽은 연결로 본다 (Worker가 없어 핑이 1분 단위로 밀려도 오판하지 않게) */
const HIDDEN_PONG_DEAD_MS = 130_000;
/** 소켓을 만든 순간부터 welcome까지 */
const CONNECT_TIMEOUT_MS = 8_000;
/** 클라이언트가 연결을 버릴 때 (타임아웃·교체). 서버가 재연결 유예를 적용한다 */
const CLOSE_CLIENT_DROP = 4000;
const STATS_MS = 1000;
/** 이만큼 재시도해도 안 되면 "reconnecting" 대신 "offline"으로 표시 (유예 20초를 넘김) */
const RECONNECTING_ATTEMPTS = 5;

export class RealtimeClient {
  mode: NetMode = "connecting";
  channel: number | null = null;
  /** 11/15 지금 맵 (서버 기준 — welcome·mapped로 맞춘다). 다시 접속할 때 이 맵으로 들어간다 */
  map: MapId = "village";
  /** 11/15 이 서버는 캠핑장 버스가 다닌다 (입장 응답 campOpen) */
  campOpen = false;
  /** 11/16 이 서버는 바닷가 버스가 다닌다 (입장 응답 seaOpen) */
  seaOpen = false;
  /** 11/15 맵을 옮기는 중 (mapped를 기다린다 — 그 전에 온 옛 맵 소식은 버린다) */
  private mapPending: MapId | null = null;
  private mapTimer: ReturnType<typeof setTimeout> | null = null;
  /** 11/26 마지막 맵 요청(map)을 보낸 시각 · 간격 때문에 아직 보내지 않고 들고 있는 중 (MAP_GAP_MS) */
  private mapSentAt = -Infinity;
  private mapHeld = false;
  /** 11/15 다른 맵 장면(캠핑장)이 받는 콜백. 없으면 처음 콜백(월드) */
  private alt: NetCallbacks | null = null;
  /** 11/15 채널 전체 인원 (마을·캠핑장 합계, 서버 welcome.n·count). 옛 서버면 null → 같은 맵 사람 수 */
  private total: number | null = null;
  cap = 0;
  mySid: Sid | null = null;
  private readonly peers = new Set<Sid>();
  private ws: WebSocket | null = null;
  /** 비동기 흐름(join fetch 등)이 낡았는지 판단하는 세대 번호 */
  private gen = 0;
  private attempt = 0;
  private everOnline = false;
  private stopped = true;
  /** 11/26 이번 접속 유입을 이미 보냈다 (첫 입장 요청에만) */
  private srcSent = false;
  private target: number | "auto";
  private connectingTo: number | null = null;
  private readonly triedFull = new Set<number>();
  private fullRetries = 0;
  private redirected = false;
  /** 일부러 채널을 옮기는 중: 돌아갈 채널 (새 채널이 꽉 차 거절되면 다른 채널로 가지 않고 여기로). welcome까지 */
  private switchBack: number | null = null;
  /** 그때 띄울 안내 (친구한테 가기면 친구 이름이 든 문장) */
  private switchFullMsg = CHANNEL_FULL_MSG;
  /** 채널 이동 전 로비 확인 순번 (늦게 온 확인이 새 요청을 덮지 않게) */
  private switchSeq = 0;
  /** 실내(하위 장면)에 들어가 있다 (setAway) */
  private away = false;
  /** 친구 위치용: 어느 실내인지·집 안이면 그 집 id (setAway) */
  private awayPlace: AwayPlace | undefined;
  private awayHouse: string | undefined;
  private consecutiveInvalid = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  /** 11/17 예약된 재접속 시각 (Date.now 기준, 없으면 null) — 탭이 다시 보이면 긴 대기를 줄인다 */
  private retryDueAt: number | null = null;
  private spectatorTimer: ReturnType<typeof setInterval> | null = null;
  private welcomeTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: IntervalHandle | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private readonly throttle = new MoveThrottle(MOVE_STEADY_MS);
  private hidden = false;
  /** 휴식 중 (다른 창을 보는 중이라 게임 루프를 재움 — game/backgroundLoop). 탭 숨김과 똑같이 다룬다 */
  private resting = false;
  /** 12/5 서버가 아는 내 화면 꺼짐 (null = 모름 — 유예 안에 자리를 되찾았다) · 마지막으로 보낸 시각 · 간격 때문에 미룬 알림 */
  private dimSent: boolean | null = false;
  private dimAt = -Infinity;
  private dimTimer: ReturnType<typeof setTimeout> | null = null;
  /** 12/5 같은 맵에서 화면이 꺼진 사람 (눈싸움 맞음을 내 화면이 대신 판정한다 — PeerInfo.dim·dim 소식) */
  private readonly dimSids = new Set<Sid>();
  /** tp = 11/20 운영자 순간이동 (warp 대신 tp로 보낸다 — 서버가 운영자 연결만 받는다) */
  private pendingWarp: { x: number; y: number; tp?: { sid: number; m: MapId } } | null = null;
  private readonly joinLimiter = new JoinLimiter();
  private token: CachedToken<Extract<JoinResponse, { mode: "channel" }>> | null = null;
  private hiddenIdleTimer: ReturnType<typeof setTimeout> | null = null;
  private queueTimer: ReturnType<typeof setTimeout> | null = null;
  private queueUrl: string | null = null;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private readonly syncPolicy = new SyncPolicy();
  /** 대기열에서 들어온 채널 (welcome 때 안내) */
  private admittedTo: number | null = null;
  /** 마지막 꾸미기 증서. 다시 접속하면 한 번 더 보낸다 (만료됐으면 서버가 무시) */
  private lookGrant: string | null = null;
  /** 서버가 10초 안에 다시 온 look을 버리므로 마지막 착용이 꼭 가도록 간격을 맞춰 보낸다 */
  private readonly lookPacer = new LookPacer((grant) => {
    if (!this.online) return false;
    this.ws!.send(encodeEvent({ t: "look", grant }));
    return true;
  });
  private lastWarpAt = -Infinity;
  private lastToast = "";
  // 통계
  private pingSentAt = 0;
  private lastPongAt = 0;
  private rtt: number | null = null;
  private bytesIn = 0;
  private snapshots = 0;
  private readonly pose: NetPose = { x: 0, y: 0, state: 0, dir: 0 };

  constructor(
    private readonly opts: NetOptions,
    private readonly cb: NetCallbacks,
  ) {
    this.target = opts.channel;
  }

  get online(): boolean {
    return this.mode === "online" && !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  /** 지금 소식을 받는 콜백 (캠핑장 장면이 가져갔으면 그쪽) */
  private get h(): NetCallbacks {
    return this.alt ?? this.cb;
  }

  /** 처음 콜백 (월드 장면) — 캠핑장 장면이 계정·친구 같은 공통 처리를 빌려 쓴다 */
  get base(): NetCallbacks {
    return this.cb;
  }

  /**
   * 11/15 다른 맵 장면이 소식을 받아 간다 (null이면 월드로 돌려준다). 계정·친구·확성기 같은 공통 소식은 늘 월드가 받는다.
   * 내 위치(getPose)도 이 콜백에서 읽는다
   */
  divert(cb: NetCallbacks | null): void {
    if (!cb) {
      this.alt = null;
      return;
    }
    const merged = { ...cb } as NetCallbacks;
    for (const k of GLOBAL_CALLBACKS) (merged as Record<string, unknown>)[k] = this.cb[k];
    this.alt = merged;
  }

  /**
   * 11/15 맵 옮기기 (버스). 접속 중이면 연결 그대로 서버에 알리고 mapped를 기다린다. 아니면 다음 접속을 그 맵으로.
   * 돌려주는 값: 서버에 보냈는지 (false면 접속이 없어 다음 접속 때 반영)
   */
  switchMap(map: MapId, x: number, y: number, tpSid?: number): boolean {
    const from = this.map;
    this.map = map;
    this.pendingWarp = null;
    if (this.mapTimer) clearTimeout(this.mapTimer);
    this.mapTimer = null;
    if (!this.online) return false;
    this.mapPending = map;
    this.peers.clear();
    this.throttle.reset();
    // 11/20 운영자 순간이동이면 그 사람 옆으로 (tp — 서버가 같은 약속으로 mapped를 답한다)
    const msg = tpSid !== undefined ? ({ t: "tp", sid: tpSid, m: map, x: Math.round(x), y: Math.round(y) } as const) : ({ t: "map", m: map, x: Math.round(x), y: Math.round(y) } as const);
    const sendMap = (): void => {
      this.send(msg);
      // 운영자 tp도 맵을 옮기면 서버가 간격 시계를 새로 잡는다
      this.mapSentAt = performance.now();
    };
    // 답이 없으면 MAP_RETRIES번 다시 보낸다 (11/16 운영: 사람이 많은 채널에서 캠핑장에 내리자마자 마을로 돌아온 문의 — 서버는 같은 맵 요청을 자리 옮기기로만 받는다).
    // 그래도 없으면 (맵을 모르는 옛 서버) 옮기지 못한 것으로 — 처음 맵 그대로, 목록은 다시 받는다
    let tries = 0;
    const wait = (): void => {
      this.mapTimer = setTimeout(() => {
        this.mapTimer = null;
        if (this.mapPending !== map) return;
        if (tries++ < MAP_RETRIES && this.online) {
          sendMap();
          return wait();
        }
        this.onMapped(from, [], {});
        this.requestSync();
      }, MAP_REPLY_MS);
    };
    // 11/26 앞 맵 요청이 1초 안이면 서버가 버리니 남은 만큼 기다렸다 보낸다 (운영자 tp는 서버가 간격을 보지 않는다)
    const hold = msg.t === "map" ? this.mapSentAt + MAP_GAP_MS - performance.now() : 0;
    this.mapHeld = hold > 0;
    if (hold > 0) {
      this.mapTimer = setTimeout(() => {
        this.mapTimer = null;
        this.mapHeld = false;
        if (this.mapPending !== map || !this.online) return;
        sendMap();
        wait();
      }, hold);
    } else {
      sendMap();
      wait();
    }
    this.emitStatus();
    return true;
  }

  /** 11/26 맵 옮기기 답을 기다리는 중 (CampTrip이 다음 맵 장면을 깨우기 전에 본다) */
  get mapWaiting(): boolean {
    return this.mapPending !== null;
  }

  get peerCount(): number {
    return this.peers.size;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.hidden = typeof document !== "undefined" && document.hidden;
    document.addEventListener("visibilitychange", this.onVisibility);
    if (typeof window !== "undefined") window.addEventListener("online", this.onOnline);
    this.statsTimer = setInterval(() => this.emitStats(), STATS_MS);
    this.setMode("connecting");
    void this.connect(this.target);
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.gen++;
    this.lookPacer.destroy();
    this.cookPacer.destroy();
    document.removeEventListener("visibilitychange", this.onVisibility);
    if (typeof window !== "undefined") window.removeEventListener("online", this.onOnline);
    this.clearTimers();
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = null;
    this.closeSocket(1000, "bye");
  }

  /**
   * 게임 안 채널 이동 (채널 메뉴·친구한테 가기·내 집 가기·내 묘비 가기). 꽉 찬 채널로는 절대 옮기지 않는다:
   *  1) 떠나기 전에 로비를 다시 받아 만석이면 지금 채널·자리 그대로 두고 안내 (channel:refused, back=false).
   *     로비를 못 받으면 그냥 가 본다 — 서버가 막으면 2)로 돌아온다
   *  2) 통과하면 channel:leave(장면이 지금 자리를 기억하고 처음 자리 SPAWN으로) → 연결을 닫고 새 채널에 입장.
   *     위치는 지금 캐릭터 위치. 들어가는 순간 꽉 찼으면(경합) 온 채널로 돌아간다 (returnBack)
   * fullMsg = 꽉 찼을 때 안내 (기본 CHANNEL_FULL_MSG)
   */
  async switchChannel(channel: number, fullMsg = CHANNEL_FULL_MSG): Promise<void> {
    if (this.stopped) return;
    if (channel === this.channel && this.online) return;
    const seq = ++this.switchSeq;
    const lobby = await fetchLobby();
    if (seq !== this.switchSeq || this.stopped) return;
    if (channel === this.channel && this.online) return;
    if (lobbyChannelFull(lobby, channel, bridge.last("me:staff")?.on === true)) {
      this.refuse(channel, fullMsg, false);
      return;
    }
    // 돌아갈 채널: 지금 채널 (접속이 끊겨 다시 붙는 중이면 붙으려던 채널, 관람·대기열이면 없음 → 예전 규칙)
    const back = this.channel !== null && this.channel !== channel ? this.channel : null;
    bridge.emit("channel:leave", { channel });
    this.pendingWarp = null; // 옛 채널에 보내려던 순간이동은 새 채널에 의미가 없다 (접속 좌표가 곧 위치)
    // 1000이 아니라 4000대: 옛 채널 자리를 유예로 남겨 둔다 (새 채널에 들어가면 로비가 바로 정리, 거절되면 그 자리로 돌아온다)
    // 12/17 4014(CLOSE.SWITCH): 서버도 유예로 남기되 「직접 옮김」으로 알아 요트를 바로 내린다 (선장이면 배를 닫고 손님 모두 부잔교로)
    this.closeSocket(CLOSE.SWITCH, "switch");
    this.h.onReset();
    this.peers.clear();
    this.clearTimers();
    this.triedFull.clear();
    this.fullRetries = 0;
    this.redirected = false;
    this.attempt = 0;
    this.switchBack = back;
    this.switchFullMsg = fullMsg;
    this.target = channel;
    this.channel = channel;
    this.setMode("connecting");
    void this.connect(channel);
  }

  /** 꽉 찬 채널이라 옮기지 않았다: 장면에 알리고(back이면 떠나기 전 자리로) 안내. 같은 안내도 누를 때마다 띄운다 */
  private refuse(channel: number, message: string, back: boolean): void {
    bridge.emit("channel:refused", { channel, message, back });
    bridge.emit("toast", { message });
  }

  /** 일부러 옮기던 채널이 들어가는 순간 꽉 찼다: 다른 채널·관람 모드로 가지 않고 온 채널(유예로 남긴 자리)로 돌아간다 */
  private returnBack(back: number): void {
    const to = this.connectingTo ?? this.channel ?? back;
    this.switchBack = null;
    this.refuse(to, this.switchFullMsg, true);
    this.triedFull.clear();
    this.fullRetries = 0;
    this.redirected = false;
    this.attempt = 0;
    this.target = back;
    this.channel = back;
    this.setMode(this.everOnline ? "reconnecting" : "connecting");
    void this.connect(back);
  }

  /** 11/20 닉네임 변경: 다음 /api/join부터 새 이름 (서버는 계정 이름을 쓰지만 첫 입장 요청과 맞춘다) */
  setName(name: string): void {
    this.opts.name = name;
  }

  /** "여기서 다시 접속": replaced/offline/대기 상태에서 처음부터 다시 */
  reconnect(): void {
    if (this.stopped) return;
    this.closeSocket(4000, "reconnect");
    this.h.onReset();
    this.peers.clear();
    this.clearTimers();
    this.triedFull.clear();
    this.fullRetries = 0;
    this.redirected = false;
    this.switchBack = null;
    this.attempt = 0;
    this.token = null;
    this.setMode("connecting");
    void this.connect(this.channel ?? this.target);
  }

  // ── 송신 ──

  /** 매 프레임 호출. 보낼 때가 아니면 아무것도 하지 않는다 */
  tick(now: number): void {
    if (!this.online) return;
    // 11/26 맵 요청을 간격 때문에 들고 있는 동안은 옛 맵에 위치·순간이동을 보내지 않는다 (MAP_GAP_MS)
    if (this.mapHeld && this.mapPending !== null) return;
    if (this.pendingWarp) {
      // 서버 warp 쿨다운(1초) 안이면 기다린다. 그동안 MOVE도 보내지 않아야 속도 검증에 걸리지 않는다
      const w = this.pendingWarp;
      if ((!w.tp && now - this.lastWarpAt < WARP_COOLDOWN_MS) || this.hidden) return;
      if (w.tp) this.send({ t: "tp", sid: w.tp.sid, m: w.tp.m, x: Math.round(w.x), y: Math.round(w.y) });
      else this.send({ t: "warp", x: Math.round(w.x), y: Math.round(w.y) });
      this.lastWarpAt = now;
      this.pendingWarp = null;
      this.throttle.reset();
    }
    const pose = this.h.getPose(this.pose);
    if (!this.throttle.shouldSend(now, pose, this.hidden)) return;
    const seq = this.throttle.markSent(now, pose);
    this.ws!.send(encodeMove({ x: pose.x, y: pose.y, state: pose.state, dir: pose.dir, seq }));
  }

  /**
   * 11/17 서버가 "마지막으로 보고한 위치"로 판정하는 요청(앉기·고블린 잡기) 직전: 꾸준한 걷기 간격(MOVE_STEADY_MS) 때문에
   * 밀려 있던 지금 위치를 먼저 보낸다 (100ms 간격은 지킨다 → 서버 위치는 예전처럼 최대 100ms 전 것)
   */
  private flushPose(): void {
    if (!this.online || this.pendingWarp) return;
    const now = performance.now();
    const pose = this.h.getPose(this.pose);
    if (!this.throttle.flushDue(now, pose, this.hidden)) return;
    const seq = this.throttle.markSent(now, pose);
    this.ws!.send(encodeMove({ x: pose.x, y: pose.y, state: pose.state, dir: pose.dir, seq }));
  }

  warp(x: number, y: number): void {
    this.pendingWarp = { x, y };
  }

  /** 12/10 다음 tick에 보낼 순간이동이 남아 있다 (요트 yJoin은 그 뒤에 — 순간이동이 늦게 닿아 갑판에서 도로 내려지지 않게) */
  get warpPending(): boolean {
    return this.pendingWarp !== null;
  }

  /** 11/20 운영자 순간이동 (같은 맵): 다음 tick에 tp로 보낸다 (그 사이 MOVE는 보내지 않는다) */
  staffTp(sid: number, x: number, y: number): void {
    this.pendingWarp = { x, y, tp: { sid, m: this.map } };
  }

  sit(seatId: string): void {
    this.flushPose();
    this.send({ t: "sit", seatId });
  }

  stand(): void {
    this.send({ t: "stand" });
  }

  emote(kind: EmoteKind, graveId: string): void {
    this.send({ t: "emote", kind, graveId });
  }

  graveEvent(kind: GraveEventKind, graveId: string): void {
    this.send({ t: "graveEvent", kind, graveId });
  }

  /** 꾸미기 변경 증서 (Vercel 서명). 접속 중이 아니면 다음 welcome 때 보낸다 */
  look(grant: string): void {
    this.lookGrant = grant;
    this.lookPacer.push(grant);
  }

  firework(grant: string): void {
    this.send({ t: "firework", grant });
  }

  /** 23번 확성기 증서 (Vercel 서명). 접속 중이 아니면 버려진다 (증서는 60초짜리라 다시 보내지 않는다) */
  megaphone(grant: string): void {
    this.send({ t: "megaphone", grant });
  }

  /** 한 번 하는 동작 (종 치기 등). 서버가 같은 채널에 중계한다 */
  act(kind: ActKind): void {
    this.send({ t: "act", kind });
  }

  /** 11/26 맵 소품 쓰기 알림 (u = 소품 id 영문 소문자·숫자 8자 · a = 값 0~255). 서버가 같은 채널 다른 사람에게 그대로 중계한다 */
  use(u: string, a: number): void {
    this.send({ t: "use", u, a });
  }

  /** 11/15 캠핑장 바베큐 한 접시 증서 (웹이 서명). 서버가 검증해 같은 맵에 알린다 */
  bbq(grant: string): void {
    this.send({ t: "bbq", grant });
  }

  /** 12/1 요리 꾸미기 버프 증서 (먹을 때 웹이 서명). 다시 붙으면 1분 안 증서는 한 번 더 보낸다 (입장 토큰을 잠깐 다시 쓰면 옛 목록일 수 있다) */
  cook(grant: string): void {
    this.cookGrant = { grant, at: Date.now() };
    this.cookPacer.push(grant);
  }

  private cookGrant: { grant: string; at: number } | null = null;
  /** 12/3 서버는 요리 증서를 연결당 COOK_FX_INTERVAL_MS에 하나만 받고 나머지는 버린다 → 1초 안에 둘 먹으면 두 번째가 남에게 안 보이던 것. 최신 하나를 간격 뒤에 보낸다 */
  private readonly cookPacer = new LookPacer((grant) => {
    this.send({ t: "cook", grant });
    return true;
  }, COOK_FX_INTERVAL_MS + 150);

  /** 12/4 모닥불 나눠먹기 증서 (먹을 때 웹이 서명). 서버가 검증해 그 모닥불 옆 이웃에게만 알린다 (다시 보내지 않는다 — 나눔은 한 번) */
  cookShare(grant: string): void {
    this.send({ t: "cookShare", grant });
  }

  /** 11/27 좌대 입장권 증서 (웹이 사기·연장 때 서명). 서버가 검증해 그 채널 좌대 주인 표에 넣는다 */
  raft(grant: string): void {
    this.send({ t: "raft", grant });
  }

  /** 12/9 양식장 입장권 증서 (웹이 사기·연장 때 서명) */
  farm(grant: string): void {
    this.send({ t: "farm", grant });
  }

  // ── 12/9 달물결 마리나 요트 1차 (답은 bridge yacht:* — game/sea/yacht/SeaYachtDeck·components/yacht/YachtChip) ──

  /** 주인: 내 칸 앞에서 타기 증서 (웹 /api/yacht/board) */
  yBoard(grant: string): void {
    this.send({ t: "yBoard", grant });
  }

  /** 주인(배 위): 친구 키로 초대 */
  yInv(key: string): void {
    this.send({ t: "yInv", k: key });
  }

  /** 12/13 운영자 어업지도단속선 선장: 같은 채널 접속자 목록 (답은 bridge yacht:ppl) */
  yPpl(): void {
    this.send({ t: "yPpl" });
  }

  /** 12/13 운영자 어업지도단속선 선장: 같은 채널 접속자(sid)에게 초대 (답은 yacht:invR) */
  yInvP(sid: Sid): void {
    this.send({ t: "yInvP", s: sid });
  }

  /** 손님: 받은 초대로 탄다 (그 칸 앞 부잔교에서) */
  yJoin(id: string): void {
    this.send({ t: "yJoin", y: id });
  }

  /** 내리기 (sid 없음 = 나) · 주인이 손님을 [내려 주기] */
  yOff(sid?: number): void {
    this.send(sid === undefined ? { t: "yOff" } : { t: "yOff", sid });
  }

  // ── 12/10 요트 2차 운전 (답은 bridge yacht:roster·yacht:pos·yacht:fix — game/sea/yacht/SeaYachtSail) ──

  /** 주인(정박 중): [출항] (short = 그날 두 번째부터 짧은 판) */
  ySail(m: YachtSailMode, short: boolean): void {
    this.send(short ? { t: "ySail", m, s: 1 } : { t: "ySail", m });
  }

  /** 주인(운전 중): 배 자리 */
  yDrv(x: number, y: number, f: 1 | -1, o?: 1 | -1): void {
    this.send({ t: "yDrv", x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, f, ...(o ? { o } : {}) });
  }

  /** 주인: 닻 내리기·올리기 */
  yAnc(on: boolean): void {
    this.send({ t: "yAnc", on });
  }

  /** 주인: [귀항]. 12/10 stop = [귀항 그만두기] (연안 귀항 자동 항해를 멈추고 그 자리에서 운전) */
  yRet(short: boolean, stop = false): void {
    this.send(stop ? { t: "yRet", c: 1 } : short ? { t: "yRet", s: 1 } : { t: "yRet" });
  }

  /** 12/10 주인: 연안 운전 중 내 칸 자리에 멈춤 → 그 자리에서 정박 */
  yDock(): void {
    this.send({ t: "yRet", k: 1 });
  }

  /** 손님(항해 중): [내려 달라고 하기] */
  yAsk(): void {
    this.send({ t: "yAsk" });
  }

  /** 12/10 주인(귀항 5분 전부터): [좀 더 머물기] — 자동 귀항을 4시간 뒤로 */
  yStay(): void {
    this.send({ t: "yStay" });
  }

  /** 12/13 운영자 어업지도단속선 선장(키 앞): 물대포 한 발 · 조명탄 */
  yJet(): void {
    this.send({ t: "yJet" });
  }
  yFlare(): void {
    this.send({ t: "yFlare" });
  }

  // ── 11/18 캠핑장 눈사람 만드는 과정 (접속 중이 아니면 false — 보내지 않는다) ──

  /** 들고 있는 눈덩이가 바뀌었다 (바뀔 때만, CampSnowmen이 SNOW_HOLD_SEND_MS로 모아 보낸다) */
  snowHold(h: SnowHold | null): boolean {
    if (!this.online) return false;
    this.send({ t: "snowHold", h });
    return true;
  }

  /** 들고 있던 덩이를 (x,y)에 새로 내려놓는다 */
  snowPut(x: number, y: number, s: SnowBall): boolean {
    if (!this.online) return false;
    this.send({ t: "snowPut", x: Math.round(x), y: Math.round(y), s });
    return true;
  }

  /** 들고 있던 덩이를 내 덩이 위에 올린다 (세 단째면 서버가 눈사람을 세운다) */
  snowAdd(id: string, s: SnowBall): boolean {
    if (!this.online) return false;
    this.send({ t: "snowAdd", id, s });
    return true;
  }

  /** 내 덩이 맨 위를 다시 든다 */
  snowTake(id: string): boolean {
    if (!this.online) return false;
    this.send({ t: "snowTake", id });
    return true;
  }

  /** 11/26 쌓다 만 내 덩이를 허문다 */
  snowBreak(id: string): boolean {
    if (!this.online) return false;
    this.send({ t: "snowBreak", id });
    return true;
  }

  /** 11/26 다 세운 내 눈사람을 허문다 */
  snowmanBreak(id: string): boolean {
    if (!this.online) return false;
    this.send({ t: "snowmanBreak", id });
    return true;
  }

  // ── 11/18 눈싸움 (접속 중이 아니면 false — 보내지 않는다) ──

  /** 눈을 던진다: (x,y) = 내 발, (tx,ty) = 떨어질 곳. 서버는 위치를 넉넉히 비교하니 위치를 따로 먼저 보내지 않는다 (요청 수를 늘리지 않게) */
  snowball(x: number, y: number, tx: number, ty: number): boolean {
    if (!this.online) return false;
    this.send({ t: "snowball", x: Math.round(x), y: Math.round(y), tx: Math.round(tx), ty: Math.round(ty) });
    return true;
  }

  /** 내 화면에서 by의 n번 눈에 맞았다 (h = 맞은 높이, 발에서 px) */
  snowHit(by: Sid, n: number, h: number): boolean {
    if (!this.online) return false;
    this.send({ t: "snowHit", by, n, h });
    return true;
  }

  /** 12/5 내 공이 화면 꺼진 sid의 몸에 닿았다 (내 화면이 대신 판정 — 서버가 확인해 모두에게 snowHit). 옛 서버는 모르는 t라 버린다 */
  snowHitFor(sid: Sid, h: number): boolean {
    if (!this.online) return false;
    this.send({ t: "snowHitFor", sid, h });
    return true;
  }

  /** 12/5 같은 맵의 sid가 화면을 꺼 두었다 (탭 숨김·폰 화면 끔 — 그 사람 화면은 맞음을 판정하지 못한다) */
  screenOff(sid: Sid): boolean {
    return this.dimSids.size > 0 && this.dimSids.has(sid) && this.peers.has(sid);
  }

  /** 12/5 화면 꺼진 사람이 있나 (눈싸움이 매 프레임 몸 상자를 모을지) */
  get anyScreenOff(): boolean {
    return this.dimSids.size > 0;
  }

  /** 12/5 내 화면이 꺼져 있다 (탭 숨김·휴식 — 게임 루프가 멈춘다) */
  get screenHidden(): boolean {
    return this.hidden;
  }

  /** 접속자 목록에서 화면 꺼진 사람을 다시 맞춘다 */
  private setDims(list: readonly PeerInfo[]): void {
    this.dimSids.clear();
    for (const p of list) if (p.dim === true && p.sid !== this.mySid) this.dimSids.add(p.sid);
  }

  /**
   * 12/5 내 화면 꺼짐·켜짐을 서버에 알린다 (바뀌었을 때만, DIM_GAP_MS에 한 번까지 — 그 안에 또 바뀌면 간격이 지난 뒤 마지막 상태를 보낸다).
   * 꺼진 동안은 던진 사람 화면이 내 맞음을 대신 판정한다
   */
  private syncDim(): void {
    if (!this.online || this.dimTimer) return;
    const want = this.hidden;
    if (this.dimSent === want) return;
    const wait = this.dimAt + DIM_GAP_MS - performance.now();
    if (wait > 0) {
      this.dimTimer = setTimeout(() => {
        this.dimTimer = null;
        this.syncDim();
      }, wait);
      return;
    }
    this.dimAt = performance.now();
    this.dimSent = want;
    this.send({ t: "dim", on: want });
  }

  // ── 12/3 눈싸움 배틀존 (판정은 서버 — 보내는 것은 줄 서기·준비·던진 방향뿐. 접속 중이 아니면 false) ──

  /** 줄 서기 (게시판 둘레에서 — 서버가 내 위치를 보니 위치를 먼저 보낸다). tm = 2대2 고른 팀 (없으면 아무 팀) */
  arJoin(mode: ArenaMode, stake?: number, tm?: ArenaTeam): boolean {
    if (!this.online) return false;
    this.flushPose();
    this.send(stake ? { t: "arJoin", mode, stake } : mode === "2v2" && tm !== undefined ? { t: "arJoin", mode, tm } : { t: "arJoin", mode });
    return true;
  }

  arLeave(): boolean {
    if (!this.online) return false;
    this.send({ t: "arLeave" });
    return true;
  }

  arReady(id: string, ok: boolean): boolean {
    if (!this.online) return false;
    this.send({ t: "arReady", id, ok });
    return true;
  }

  /** 던지기: a = 방향 (도). 출발점은 서버가 아는 내 위치라 위치를 먼저 보낸다 */
  arThrow(a: number): boolean {
    if (!this.online) return false;
    this.flushPose();
    this.send({ t: "arThrow", a: ((Math.round(a) % 360) + 360) % 360 });
    return true;
  }


  /** 22번: 황금 고블린에 닿았다 (판정은 서버) */
  claimGoblin(id: string): void {
    this.flushPose();
    this.send({ t: "goblin", id });
  }

  /**
   * 22번: 서버 시계 (ms). welcome.now로 맞춘 차이를 더한다 — 고양이·유령·고블린을 같은 채널 모두가 같은 시각으로 계산한다.
   * 이전 서버(welcome.now 없음)나 접속 전에는 내 시계
   */
  serverNow(): number {
    return Date.now() + this.clockOffset;
  }
  private clockOffset = 0;

  // ── 11/26 황금 고블린 (채널 전체 — 어느 맵에 나타났든 들고 있다. 그리기·화살표는 장면마다 GoblinActor) ──
  private gob: GoblinInfo | null = null;
  /** 마지막으로 끝난 고블린 (잡힘·사라짐) — GoblinActor가 연출(금화·펑)을 고른다 */
  goblinEnd: GoblinEnd | null = null;

  /** 지금 나와 있는(아직 아무도 못 잡은) 황금 고블린. m 없음 = 마을 */
  goblinNow(): GoblinInfo | null {
    const g = this.gob;
    return g && this.serverNow() < g.until ? g : null;
  }

  /** 나타났다 (알림·welcome). 처음 보는 고블린이면 화면 위 띠 (같은 고블린을 다시 받으면 조용히) */
  private setGoblin(g: GoblinInfo, resumed: boolean): void {
    if (this.gob?.id === g.id || this.goblinEnd?.id === g.id) return;
    const info: GoblinInfo = { id: g.id, seed: Number(g.seed) || 0, at: Number(g.at) || 0, until: Number(g.until) || 0, ...(goblinMapOf(g) !== "village" ? { m: goblinMapOf(g) as "sea" | "camp" } : {}) };
    if (this.serverNow() >= info.until) return;
    this.gob = info;
    const map = goblinMapOf(info);
    bridge.emit("goblin:spawn", { id: info.id, zone: goblinRoute(info.seed, map).zone, until: info.until, resumed, map, here: this.map });
  }

  /** 잡혔다·사라졌다 */
  private endGoblin(e: GoblinEnd): void {
    this.goblinEnd = e;
    if (this.gob?.id === e.id) this.gob = null;
  }

  /** 정해진 문장 말풍선 */
  say(id: PhraseId): void {
    this.send({ t: "say", id });
  }

  /** 5번 이모티콘 (서버가 도배 제한을 지켜 같은 채널에 중계한다) */
  emo(id: EmoId): void {
    this.send({ t: "emo", id });
  }

  /** 말풍선 자유 채팅 (정리된 글. 도배 제한·가리기는 서버가 한 번 더 한다) */
  chat(text: string): void {
    this.send({ t: "chat", text });
  }

  /** 11/17 운영자만: 다람쥐 쿨다운 초기화 (운영자가 아니면 서버가 무시) */
  squirrelsReset(): void {
    if (this.online) this.send({ t: "squirrelsReset" });
  }

  /** 11/16 귓속말 (정리된 글). 서버가 받는 사람을 다시 맞추고 받는 사람과 나에게 whisper로 돌려준다 → 그때 채팅창에 */
  whisper(to: string, text: string): void {
    if (this.online) this.send({ t: "whisper", to, text });
    else bridge.emit("chat:line", { name: "", text: "지금은 귓속말을 보낼 수 없어요.", mine: true, w: "fail" });
  }

  /** 11/16 최근 귓속말 상대가 지금 이 채널에 있는지 묻기 (서버가 whoOn으로 답한다 → whisper:online) */
  whoOn(names: string[]): void {
    const asked = names.slice(0, WHO_ON_MAX);
    if (asked.length) this.send({ t: "whoOn", names: asked });
  }

  /** 24번 벤치 상태 ("" = 풀기). 앉아 있을 때만 서버가 받는다 */
  mood(m: SeatMood | ""): void {
    this.send({ t: "mood", m });
  }

  /** 동물원 타는 펫에 올라타기·내리기 (착용한 펫이 타는 펫이고 서 있을 때만 서버가 받는다) */
  ride(on: boolean): void {
    this.send({ t: "ride", on });
  }

  /** 4번 배 위 낚싯대 드리우기·거두기 (조각배 자리에 앉아 있을 때만 서버가 받는다) */
  rod(on: boolean): void {
    this.send({ t: "rod", on });
  }

  /**
   * 휴식 중(다른 창을 보는 중이라 게임 루프를 재움)을 알린다. 탭 숨김과 똑같이 다룬다:
   * 걷던 중이면 다른 사람 화면에서 멈춰 서게 1회 알리고, 돌아오면 놓친 입장·퇴장을 다시 맞춘다
   */
  setResting(on: boolean): void {
    if (this.resting === on) return;
    this.resting = on;
    this.onVisibility();
  }

  /**
   * 실내(하위 장면)에 들어감·나옴. 연결이 바뀌어도 이어 가도록 기억해 두고 welcome 때 다시 알린다.
   * 옛 서버는 모르는 메시지라 버린다 (그러면 예전처럼 문 앞에 보인다)
   */
  setAway(on: boolean, place?: AwayPlace, house?: string): void {
    const p = on ? place : undefined;
    const h = on && place === "house" ? house : undefined;
    if (this.away === on && this.awayPlace === p && this.awayHouse === h) return;
    this.away = on;
    this.awayPlace = p;
    this.awayHouse = h;
    this.send(this.awayMsg());
  }

  /** 실내 알림 (친구 위치용 장소 p는 실내일 때만. 옛 서버는 p를 버리고 on만 본다) */
  private awayMsg(): C2S {
    return { t: "away", on: this.away, ...(this.away && this.awayPlace ? { p: this.awayPlace } : {}), ...(this.away && this.awayHouse ? { h: this.awayHouse } : {}) };
  }

  /** 접속자 목록 다시 받기 (자가 복구) */
  sync(): void {
    this.syncPolicy.mark(performance.now());
    this.send({ t: "sync" });
  }

  /** 이상 징후(인원 불일치 등): 최소 간격을 지켜 바로 sync */
  requestSync(): void {
    if (this.online && this.syncPolicy.urgent(performance.now(), this.hidden)) this.sync();
  }

  private send(msg: C2S): void {
    if (this.online) this.ws!.send(encodeEvent(msg));
  }

  // ── 연결 ──

  private async connect(channel: number | "auto"): Promise<void> {
    const gen = ++this.gen;
    this.clearRetry();
    let res: JoinResponse | null;
    try {
      res = await this.join(channel, gen);
    } catch (e) {
      if (gen !== this.gen || this.stopped) return;
      this.onJoinFailed(e);
      return;
    }
    if (!res || gen !== this.gen || this.stopped) return;
    if (res.mode === "spectator") {
      this.enterSpectator();
      return;
    }
    if (res.mode === "queue") {
      this.enterQueue(res.queueUrl);
      return;
    }
    this.openSocket(res, gen);
  }

  /** 토큰을 얻는다. 기다리는 사이 흐름이 낡으면 null */
  private async join(channel: number | "auto", gen: number): Promise<JoinResponse | null> {
    const reuse = reusableToken(this.token, channel, Date.now());
    if (reuse) return reuse;
    const wait = this.joinLimiter.delay(Date.now());
    if (wait > 0) {
      await new Promise((r) => setTimeout(r, wait));
      if (gen !== this.gen || this.stopped) return null;
    }
    this.joinLimiter.record(Date.now());
    const body: JoinRequest = { channel, name: this.opts.name, color: this.opts.color };
    if (this.opts.body) body.body = this.opts.body;
    // 11/26 이번 접속 유입: 이 화면의 첫 입장 요청에만 (관리자 「지금 접속자」)
    if (!this.srcSent) {
      this.srcSent = true;
      body.src = sessionSource() ?? {};
    }
    // 같은 사람 판정용 기기 표시·브라우저 환경 머리글 (lib/deviceMark)
    const dev = await deviceHeaders();
    const post = () =>
      fetch("/api/join", {
        method: "POST",
        headers: { "content-type": "application/json", ...dev },
        body: JSON.stringify(body),
        credentials: "same-origin",
        cache: "no-store",
      });
    let r = await post();
    if (r.status === 401) {
      // 방문자 쿠키가 없거나 만료 → 세션을 받고 한 번 더
      await fetch("/api/session", { method: "POST", credentials: "same-origin", headers: dev }).catch(() => null);
      this.joinLimiter.record(Date.now());
      r = await post();
    }
    if (!r.ok) {
      const err = (await r.json().catch(() => null)) as ApiError | null;
      throw new JoinError(r.status, err?.error?.message ?? `join failed (${r.status})`, err?.error?.code);
    }
    const res = (await r.json()) as JoinResponse;
    if (res.mode === "channel") this.token = { channel: res.channel, at: Date.now(), res };
    return res;
  }

  private onJoinFailed(e: unknown): void {
    if (e instanceof JoinError && e.status === 503 && e.code === "MAINTENANCE") {
      // 11/26 서버 점검 (사이트 미들웨어가 막음): 다시 시도하지 않고 점검 화면
      this.clearRetry();
      this.setMode("offline");
      signalMaintenance();
      return;
    }
    if (e instanceof JoinError && isPermanentJoinError(e.status)) {
      // 이름·색 검증 실패 등: 몇 번을 다시 해도 같다 → 혼자 걷기(offline)로 두고 한 번만 알린다
      this.toast(e.message || "실시간 접속 정보를 확인할 수 없어 혼자 걷는 중이에요.");
      this.clearRetry();
      this.setMode("offline");
      // 47번 이용 제한: UI가 새로고침해 제한 화면을 띄운다
      if (e.code === "BANNED") bridge.emit("app:banned");
      return;
    }
    if (e instanceof JoinError && e.status >= 400 && e.status < 500 && e.status !== 408) {
      // 이름 검증 실패·레이트리밋 등: 사용자에게 알리고 천천히 다시 시도
      this.toast(e.message);
      this.scheduleReconnect(e.status === 429 ? 15_000 : undefined);
      return;
    }
    this.scheduleReconnect();
  }

  private openSocket(res: Extract<JoinResponse, { mode: "channel" }>, gen: number): void {
    // 남아 있는 소켓(관람 모드 폴링·재시도가 겹친 경우)을 먼저 정리한다
    if (this.ws) this.closeSocket(CLOSE_CLIENT_DROP, "superseded");
    if (this.welcomeTimer) clearTimeout(this.welcomeTimer);
    this.welcomeTimer = null;
    const mine = bodyFromWsUrl(res.wsUrl);
    if (mine) this.cb.onSelfBody?.(mine);
    const p = this.h.getPose(this.pose);
    const sep = res.wsUrl.includes("?") ? "&" : "?";
    this.campOpen = res.campOpen === true;
    this.seaOpen = res.seaOpen === true;
    // 11/15 캠핑장에 있으면 처음부터 캠핑장으로 (새로고침·채널 이동·재접속). 허락이 없는 토큰이면 서버가 마을로 받는다 (11/16 바닷가도 같다)
    const mapQ = this.map !== "village" ? `&m=${this.map}` : "";
    // 11/27 탭 id (운영 기록에서 다른 탭을 구분 — lib/tabId)
    const url = `${res.wsUrl}${sep}x=${Math.round(p.x)}&y=${Math.round(p.y)}${mapQ}&v=${CLIENT_VERSION}&tab=${tabId()}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    this.connectingTo = res.channel;
    // 소켓을 만든 순간부터: 열리지도, welcome이 오지도 않으면 버린다
    this.welcomeTimer = setTimeout(() => this.drop(ws, CLOSE_CLIENT_DROP), CONNECT_TIMEOUT_MS);
    ws.onmessage = (ev) => {
      if (this.ws === ws && gen === this.gen) this.onMessage(ev.data);
    };
    ws.onclose = (ev) => this.drop(ws, ev.code);
    ws.onerror = () => {
      // close가 뒤따라 온다
    };
  }

  /** 11/16 귓속말 한 줄 → 채팅창 (내가 보낸 것이면 받는 사람 이름, 받은 것이면 보낸 사람 이름) */
  private onWhisper(m: WhisperMsg): void {
    if (typeof m.text !== "string" || typeof m.id !== "string") return;
    const out = m.from === this.mySid;
    if (!out && m.to !== this.mySid) return;
    const name = String((out ? m.toName : m.fromName) ?? "").slice(0, 40);
    const staff = out ? m.toStaff : m.staff;
    const mgr = out ? m.toMgr : m.mgr;
    bridge.emit("chat:line", {
      name,
      text: m.text.slice(0, CHAT_MAX * 2),
      mine: out,
      key: m.id,
      w: out ? "out" : "in",
      ...(staff === true ? { staff: true as const } : {}),
      ...(mgr === true ? { mgr: true as const } : {}),
    });
  }

  private onMessage(data: unknown): void {
    if (typeof data === "string") {
      this.bytesIn += utf8Bytes(data);
      if (data === PONG) {
        const now = performance.now();
        this.lastPongAt = now;
        const sample = now - this.pingSentAt;
        this.rtt = this.rtt === null ? sample : this.rtt * 0.7 + sample * 0.3;
        return;
      }
      const m = parseS2C(data);
      if (!m) return;
      // 11/15 맵을 옮기는 중: 서버가 옮기기 전에 보낸 옛 맵 소식은 버린다 (mapped 다음부터가 새 맵 소식)
      if (this.mapPending !== null && OLD_MAP_EVENTS.has(m.t)) return;
      // 12/3 눈싸움 배틀존: 채널 하나의 소식 보관소로 (장면과 상관없이 — game/arena/ArenaClient)
      if (isArenaMsg(m)) {
        arenaClient.receive(m, this);
        return;
      }
      switch (m.t) {
        case "mapped":
          // 11/26 앞 맵 요청의 늦은 답: 다음 요청을 간격 때문에 아직 들고 있으면 그 요청의 답이 아니다
          // (받아 들이면 다음 맵을 거절당한 것으로 알고 되돌아갔다 — 캠핑장 → 마을 → 바닷가를 곧바로 옮길 때)
          if (this.mapHeld && this.mapPending !== null && mapOf(m.m) !== this.mapPending) break;
          this.onMapped(m.m, m.peers ?? [], m.seats ?? {});
          break;
        case "bbq":
          if (isBbqId(m.i) && typeof m.u === "number" && Number.isFinite(m.u))
            this.h.onBbq?.(m.sid, m.i, m.u, typeof m.lv === "number" ? m.lv : undefined, typeof m.at === "number" ? m.at : undefined);
          break;
        case "cook":
          if (typeof m.sid === "number") this.h.onCook?.(m.sid, sanitizeCookFx(m.ck));
          break;
        case "cookShare": {
          // 12/4 같은 모닥불 옆 이웃의 나눔 (받기는 웹이 자리·인원을 다시 본다)
          const o = parseCookShareOffer(m as unknown as Record<string, unknown>);
          if (o) bridge.emit("cook:shareOffer", o);
          break;
        }
        case "cookShared":
          if (typeof m.n === "number" && m.n > 0) bridge.emit("cook:shared", { n: m.n });
          break;
        case "raftOut":
          if (typeof m.n === "number" && typeof m.x === "number" && typeof m.y === "number") this.h.onRaftOut?.(m.n, m.x, m.y, m.why);
          break;
        case "rafts":
          if (isRaftBoard(m.b)) this.h.onRafts?.(m.b);
          break;
        case "farmOut":
          if (typeof m.n === "number" && typeof m.x === "number" && typeof m.y === "number") this.h.onFarmOut?.(m.n, m.x, m.y, m.why);
          break;
        case "farms":
          if (isRaftBoard(m.b)) this.h.onFarms?.(m.b);
          break;
        // 12/9 요트 (장면·화면이 bridge로 받는다 — 초대 알림은 어느 맵에서든)
        case "yachts":
          if (Array.isArray(m.b)) bridge.emit("yacht:roster", { b: m.b, ch: this.channel ?? 0 });
          break;
        case "yIn":
          if (typeof m.id === "string" && typeof m.x === "number" && typeof m.y === "number") bridge.emit("yacht:in", { id: m.id, x: m.x, y: m.y, own: m.own === true, ...(Array.isArray(m.r) && m.r.length === 2 ? { r: [Number(m.r[0]), Number(m.r[1])] as [number, number] } : {}) });
          break;
        // 12/10 요트 2차 운전
        case "yPos":
          if (Array.isArray(m.p)) bridge.emit("yacht:pos", { p: m.p });
          break;
        case "yBump":
          if (Array.isArray(m.p) && typeof m.ms === "number" && Number.isFinite(m.ms))
            bridge.emit("yacht:bump", { p: m.p.filter((q) => Array.isArray(q) && typeof q[0] === "string" && Number.isFinite(q[1]) && Number.isFinite(q[2])), ms: Math.min(1_500, Math.max(0, m.ms)), k: typeof m.k === "number" ? Math.min(1, Math.max(0, m.k)) : 0.5, x: Number(m.x) || 0, y: Number(m.y) || 0 });
          break;
        // 12/13 운영자 어업지도단속선 물대포·조명탄 (바닷가 모두) · 못 쏜 까닭 (선장에게만)
        case "yJet":
          if (typeof m.id === "string" && [m.x, m.y, m.tx, m.ty].every((v) => typeof v === "number" && Number.isFinite(v)))
            bridge.emit("yacht:jetFx", {
              id: m.id,
              x: m.x,
              y: m.y,
              tx: m.tx,
              ty: m.ty,
              hit: Array.isArray(m.hit) ? m.hit.filter((v): v is Sid => typeof v === "number") : [],
              boats: Array.isArray(m.boats) ? m.boats.filter((q) => Array.isArray(q) && typeof q[0] === "string" && Number.isFinite(q[1]) && Number.isFinite(q[2])) : [],
            });
          break;
        case "yFlare":
          if (typeof m.id === "string" && typeof m.x === "number" && typeof m.y === "number") bridge.emit("yacht:flareFx", { id: m.id, x: m.x, y: m.y });
          break;
        case "yFxNo":
          if (m.k === "jet" || m.k === "flare") bridge.emit("yacht:fxNo", { k: m.k, left: typeof m.left === "number" ? Math.max(0, m.left) : 0 });
          break;
        case "yFix":
          if (typeof m.x === "number" && typeof m.y === "number") bridge.emit("yacht:fix", { x: m.x, y: m.y, f: m.f === -1 ? -1 : 1, ...(m.o === 1 || m.o === -1 ? { o: m.o } : {}) });
          break;
        case "yAsk":
          if (typeof m.sid === "number" && typeof m.name === "string") bridge.emit("yacht:ask", { sid: m.sid, name: m.name });
          break;
        case "yAskR":
          bridge.emit("yacht:askR", { ok: m.ok === true });
          break;
        // 12/11 선장에게만: 출항을 못 받았다 (까닭)
        case "ySailNo":
          if (isYachtSailDeny(m.why)) bridge.emit("yacht:sailNo", { why: m.why });
          break;
        // 12/10 먼바다 어군 (내 배에 탄 사람에게만)
        case "yGr": {
          const g = typeof m.id === "string" ? decodeSchools(m.g) : null;
          if (g) bridge.emit("yacht:schools", { id: m.id, g });
          break;
        }
        case "yOut":
          if (typeof m.id === "string" && typeof m.x === "number" && typeof m.y === "number") bridge.emit("yacht:out", { id: m.id, x: m.x, y: m.y, why: m.why });
          break;
        case "yDeny":
          bridge.emit("yacht:deny", { why: m.why });
          break;
        case "yInvite":
          if (typeof m.y === "string" && typeof m.ch === "number" && typeof m.b === "number" && typeof m.from === "string") bridge.emit("yacht:invite", { y: m.y, ch: m.ch, b: m.b, from: m.from, nm: typeof m.nm === "string" ? m.nm : "", exp: Number(m.exp) || Date.now() + 60_000 });
          break;
        case "yPpl":
          if (Array.isArray(m.l)) bridge.emit("yacht:ppl", { l: m.l.filter((q) => q && typeof q.s === "number" && typeof q.n === "string").map((q) => ({ sid: q.s, name: q.n })) });
          break;
        case "yInvR":
          bridge.emit("yacht:invR", { ok: m.ok === true, ...(m.why ? { why: m.why } : {}), ...(typeof m.name === "string" ? { name: m.name } : {}) });
          break;
        case "snowmen":
          if (Array.isArray(m.list))
            this.h.onSnowmen?.(
              m.list.map(parseSnowmanInfo).filter((s): s is SnowmanInfo => s !== null),
              (Array.isArray(m.stacks) ? m.stacks : []).map(parseSnowStackInfo).filter((s): s is SnowStackInfo => s !== null),
            );
          break;
        case "snowman": {
          const s = parseSnowmanInfo(m.s);
          if (s) this.h.onSnowman?.(s, m.sid, typeof m.st === "string" ? m.st : undefined);
          break;
        }
        case "snowHold":
          if (typeof m.sid === "number") this.h.onSnowHold?.(m.sid, parseSnowHold(m.h));
          break;
        case "snowStack": {
          const st = parseSnowStackInfo(m.st);
          if (st) this.h.onSnowStack?.(st, isSnowBall(m.h) ? m.h : undefined);
          break;
        }
        case "snowStackGone":
          if (typeof m.id === "string" && typeof m.sid === "number") this.h.onSnowStackGone?.(m.id, m.sid, isSnowBall(m.took) ? m.took : undefined, m.brk === true);
          break;
        case "snowmanGone":
          if (typeof m.id === "string") this.h.onSnowmanGone?.(m.id, m.brk === true);
          break;
        case "snowmanDenied":
          this.h.onSnowmanDenied?.(isSnowmanDenyWhy(m.why) ? m.why : "spot", isSnowAct(m.a) ? m.a : undefined, typeof m.id === "string" ? m.id : undefined);
          break;
        case "count":
          if (typeof m.n === "number" && Number.isFinite(m.n)) {
            this.total = m.n;
            this.emitStatus();
          }
          break;
        case "welcome":
          this.onWelcome(m);
          break;
        case "join":
          if (m.sid === this.mySid) break;
          this.peers.add(m.sid);
          if (m.dim === true) this.dimSids.add(m.sid);
          else this.dimSids.delete(m.sid);
          this.h.onJoin(m);
          this.emitStatus();
          break;
        case "leave":
          this.peers.delete(m.sid);
          this.dimSids.delete(m.sid);
          this.h.onLeave(m.sid);
          this.emitStatus();
          break;
        case "seat":
          this.h.onSeat(m.seatId, m.sid);
          break;
        case "seatDenied":
          this.h.onSeatDenied(m.seatId);
          break;
        case "emote":
          if (m.sid !== this.mySid) this.h.onEmote(m.sid, m.kind, m.graveId);
          break;
        case "graveEvent":
          if (m.sid !== this.mySid) this.h.onGraveEvent(m.sid, m.kind, m.graveId);
          break;
        case "look":
          if (m.sid !== this.mySid) this.h.onLook(m.sid, m.look, { dye: m.dye, body: m.body, ...(typeof m.champ === "number" ? { champ: m.champ } : {}), ...(m.mgr === 0 || m.mgr === 1 ? { mgr: m.mgr } : {}) });
          break;
        case "snowball": {
          const b = parseSnowballMsg(m as unknown as Record<string, unknown>);
          if (b && b.sid !== this.mySid) this.h.onSnowball?.(b.sid, b.n, b.x, b.y, b.tx, b.ty);
          break;
        }
        case "snowHit":
          if (typeof m.sid === "number" && typeof m.by === "number" && typeof m.n === "number")
            this.h.onSnowHit?.(m.sid, m.by, m.n, typeof m.h === "number" && Number.isFinite(m.h) ? Math.max(0, Math.min(SNOWBALL_HIT_H_MAX, m.h)) : undefined);
          break;
        case "dim":
          if (typeof m.sid === "number" && m.sid !== this.mySid && typeof m.on === "boolean") {
            if (m.on) this.dimSids.add(m.sid);
            else this.dimSids.delete(m.sid);
          }
          break;
        case "act":
          if (m.sid !== this.mySid && (ACT_KINDS as readonly string[]).includes(m.kind) && Number.isFinite(m.x) && Number.isFinite(m.y))
            this.h.onAct(m.sid, m.kind, m.x, m.y);
          break;
        case "use":
          if (m.sid !== this.mySid && typeof m.u === "string" && typeof m.a === "number") this.h.onUse?.(m.sid, m.u, m.a);
          break;
        case "say":
          if (m.sid !== this.mySid && isPhraseId(m.id)) this.h.onSay(m.sid, m.id);
          break;
        case "emo":
          if (m.sid !== this.mySid && isEmoId(m.id)) this.h.onEmo?.(m.sid, m.id);
          break;
        case "chat":
          if (m.sid !== this.mySid && typeof m.text === "string")
            this.h.onChat?.(m.sid, m.text.slice(0, CHAT_MAX * 2), typeof m.id === "string" ? m.id : undefined, {
              ...(typeof m.name === "string" && m.name ? { name: m.name.slice(0, 40) } : {}),
              ...(m.staff === true ? { staff: true as const } : {}),
              ...(m.mgr === true ? { mgr: true as const } : {}),
              ...chatTagOf(m.m),
              ...(readChatNameStyle(m.ns) ? { ns: readChatNameStyle(m.ns) } : {}),
              ...(m.nb === true ? { nb: true as const } : {}),
            });
          break;
        case "chatLog":
          this.h.onChatLog?.(readChatLog(m.now, m.lines, Date.now()));
          break;
        // ── 11/16 귓속말: 맵 상관없이 채팅창에만 (말풍선 없음, 이 화면 기록에만) ──
        case "whisper":
          this.onWhisper(m);
          break;
        case "whoOn":
          if (Array.isArray(m.on) && Array.isArray(m.off)) bridge.emit("whisper:online", { on: m.on.filter((n) => typeof n === "string"), off: m.off.filter((n) => typeof n === "string") });
          break;
        case "whisperFail":
          bridge.emit("chat:line", {
            name: "",
            text: m.why === "self" ? "나에게는 귓속말을 보낼 수 없어요." : `${String(m.to ?? "").slice(0, 40)}님은 이 채널에 없어요.`,
            mine: true,
            w: "fail",
          });
          break;
        case "mood":
          if (m.m === "" || isSeatMood(m.m)) this.h.onMood?.(m.sid, m.m);
          break;
        case "ride":
          if (typeof m.on === "boolean") this.h.onRide?.(m.sid, m.on);
          break;
        case "rod":
          if (typeof m.on === "boolean") this.h.onRod?.(m.sid, m.on);
          break;
        case "away":
          if (m.sid !== this.mySid && typeof m.on === "boolean") this.h.onAway?.(m.sid, m.on);
          break;
        case "firework":
          // 내 폭죽은 누른 순간 이미 터뜨렸다 → 중복 재생하지 않는다 (광역 불꽃쇼는 서버가 정한 때에 모두 같이 — 내 것도 여기서)
          if (m.sid !== this.mySid || fireworkShowMs(m.item) > 0) this.h.onFirework(m.sid, m.item, m.x, m.y, typeof m.w === "number" && m.w > 0 ? m.w : 0);
          break;
        case "fireworkBusy":
          bridge.emit("firework:busy", { left: Math.max(0, Number(m.left) || 0) });
          bridge.emit("toast", { message: "지금 다른 불꽃쇼가 하고 있어요. 끝나고 다시 쏴 주세요" });
          break;
        // ── 22번 황금 고블린 (판정은 서버, 여기서는 전달만) ──
        // 11/26 맵 무작위: goblin = 마을 고블린(옛 모양), goblinMap = 바닷가·캠핑장 고블린. 어느 맵에 있든 받는다
        case "goblin":
        case "goblinMap":
          if (m.g && typeof m.g.id === "string") this.setGoblin(m.t === "goblin" ? { ...m.g, m: undefined } : m.g, false);
          break;
        case "goblinGone":
          if (typeof m.id === "string") this.endGoblin({ id: m.id, caught: false });
          break;
        case "goblinCaught": {
          const points = Number(m.points) || 0;
          const name = String(m.name ?? "");
          if (typeof m.id === "string") this.endGoblin({ id: m.id, caught: true, name, points, mine: m.sid === this.mySid });
          // 11/19 누가 잡았는지는 어느 장면(마을·캠핑장·바닷가)이든 띠·채팅 소식으로 (GoblinClaim이 고블린 id로 한 번만 보인다)
          if (typeof m.id === "string") bridge.emit("goblin:caught", { id: m.id, name, points, mine: m.sid === this.mySid });
          break;
        }
        case "goblinGrant":
          if (typeof m.grant === "string") this.cb.onGoblinGrant?.(m.id, m.grant, Number(m.points) || 0);
          break;
        // ── 23번 확성기 ──
        case "megaphone":
          if (typeof m.id === "string" && typeof m.text === "string" && typeof m.name === "string")
            this.cb.onMegaphone?.({
              id: m.id,
              name: m.name,
              text: m.text,
              scope: m.scope === "all" ? "all" : "channel",
              ch: Number(m.ch) || 0,
              at: Number(m.at) || Date.now(),
              ...(m.staff === true ? { staff: true as const } : {}),
              // 11/16 매니저 계정이 외친 것
              ...(m.mgr === true ? { mgr: true as const } : {}),
              // 11/15 마을 공지 줄 (실시간 서버가 /internal/say로 띄운 것)
              ...(m.system === true ? { system: true as const } : {}),
              ...(typeof m.replaces === "string" ? { replaces: m.replaces } : {}),
            });
          break;
        // 11/17 확성기 창 고정 공지 (모양이 틀리면 버린다)
        case "megaPin": {
          const pin = parseMegaPinMsg(m as unknown as Record<string, unknown>);
          if (pin) this.cb.onMegaPin?.(pin);
          break;
        }
        case "homes": {
          const h = parseHomesMsg(m as unknown as Record<string, unknown>);
          if (h) this.cb.onHomes?.(h);
          break;
        }
        case "statue": {
          const st = parseStatueMsg(m as unknown as Record<string, unknown>);
          if (st) this.cb.onStatue?.(st);
          break;
        }
        case "me":
          this.cb.onMeStale?.();
          break;
        case "friend":
          if (typeof m.key === "string" && typeof m.name === "string") this.cb.onFriend?.({ key: m.key, name: m.name, on: m.on === true });
          break;
        case "squirrels":
          this.cb.onSquirrels?.({ by: typeof m.by === "string" ? m.by : "", seed: Number(m.seed) >>> 0, at: Number(m.at) || Date.now() });
          break;
        case "tpFx":
          if (typeof m.x === "number" && typeof m.y === "number") bridge.emit("tp:fx", { x: m.x, y: m.y, k: m.k === "out" ? "out" : "in", map: this.map });
          break;
        case "tpNo":
          bridge.emit("friend:notice", { message: staffTpDenyText(m.why as StaffTpDenyWhy) });
          break;
        case "squirrelsWait":
          this.cb.onSquirrelsWait?.(Math.max(0, Number(m.left) || 0));
          break;
        case "peers": {
          this.peers.clear();
          this.syncPolicy.mark(performance.now());
          for (const p of m.peers) if (p.sid !== this.mySid) this.peers.add(p.sid);
          this.setDims(m.peers);
          // 내 항목도 넘긴다 (받는 쪽이 내 벤치 상태를 서버 기억에 맞추고, 원격 목록에서는 건너뛴다)
          this.h.onPeers(
            m.peers,
            m.seats,
          );
          this.emitStatus();
          break;
        }
      }
      return;
    }
    if (data instanceof ArrayBuffer) {
      this.bytesIn += data.byteLength;
      const snap = decodeSnapshot(data);
      if (!snap || this.mapPending !== null) return;
      this.snapshots++;
      // 모르는 사람의 스냅샷 = 입장 소식을 놓쳤다 → 목록을 다시 받는다 (최소 간격 유지)
      for (let i = 0; i < snap.entries.length; i++) {
        const sid = snap.entries[i].sid;
        if (sid !== this.mySid && !this.peers.has(sid)) {
          this.requestSync();
          break;
        }
      }
      this.h.onSnapshot(snap.entries, performance.now());
    }
  }

  /** 11/15 맵 옮기기 답: 그 맵 접속자로 목록을 새로 */
  private onMapped(map: MapId, peers: PeerInfo[], seats: Record<string, Sid>): void {
    this.mapPending = null;
    if (this.mapTimer) clearTimeout(this.mapTimer);
    this.mapTimer = null;
    this.map = mapOf(map);
    this.peers.clear();
    for (const p of peers) if (p.sid !== this.mySid) this.peers.add(p.sid);
    this.setDims(peers);
    this.syncPolicy.mark(performance.now());
    this.h.onMapped?.(this.map, peers.filter((p) => p.sid !== this.mySid), seats);
    this.emitStatus();
  }

  private onWelcome(m: WelcomeMsg): void {
    if (this.welcomeTimer) clearTimeout(this.welcomeTimer);
    this.welcomeTimer = null;
    this.mySid = m.sid;
    this.channel = m.channel;
    // 12/4 지난 연결의 눈싸움 경기·준비 확인은 지운다 (지금 경기는 서버가 마을 입장 때 다시 보낸다)
    arenaClient.reset();
    // 11/15 서버가 아는 내 맵 (없으면 마을 — 허락이 없거나 옛 서버)
    this.map = mapOf(m.m);
    this.mapPending = null;
    this.total = typeof m.n === "number" && Number.isFinite(m.n) ? m.n : null;
    // 22번: 서버 시계 맞추기 (왕복 절반만큼 늦게 도착했다고 본다)
    if (typeof m.now === "number" && Number.isFinite(m.now)) this.clockOffset = m.now + (this.rtt ?? 60) / 2 - Date.now();
    this.target = m.channel;
    this.cap = m.cap;
    this.peers.clear();
    for (const p of m.peers) if (p.sid !== m.sid) this.peers.add(p.sid);
    this.setDims(m.peers);
    // 12/5 새 연결은 서버가 화면 켜짐으로 안다. 유예 안에 자리를 되찾았으면 옛 값을 들고 있을 수 있다 → 지금 상태를 알린다
    this.dimSent = m.resumed ? null : false;
    this.dimAt = -Infinity;
    if (this.admittedTo !== null) this.toast(`자리가 나서 ${m.channel}채널로 들어왔어요`);
    else if (this.redirected) this.toast(`채널이 가득 차서 ${m.channel}채널로 들어왔어요`);
    this.redirected = false;
    this.switchBack = null;
    this.admittedTo = null;
    this.stopQueue();
    this.triedFull.clear();
    this.fullRetries = 0;
    this.attempt = 0;
    this.consecutiveInvalid = 0;
    this.everOnline = true;
    this.stopSpectatorPoll();
    this.throttle.reset();
    this.lastPongAt = performance.now();
    this.startPing();
    this.syncPolicy.mark(performance.now());
    this.startSync();
    this.setMode("online");
    // 11/22 내 새싹 표시 (서버가 입장 토큰으로 정한 끝 시각 — 없으면 새싹 아님)
    bridge.emit("me:sprout", { until: isSproutUntil(m.nb) ? m.nb : 0 });
    // 11/26 지금 나와 있는 고블린 (gob = 어느 맵이든. 없으면 옛 서버 → goblin = 마을 고블린). 없으면 비운다
    const g = m.gob ?? m.goblin;
    if (g && typeof g.id === "string") this.setGoblin(m.gob ? g : { ...g, m: undefined }, true);
    else this.gob = null;
    this.h.onWelcome({ ...m, peers: m.peers.filter((p) => p.sid !== m.sid) });
    // 실내 표시: 들어가 있으면 새 연결에 다시 알린다. 유예 안에 자리를 되찾았으면 서버가 옛 값을 들고 있을 수 있어 나와 있어도 알린다
    if (this.away || m.resumed) this.send(this.awayMsg());
    // 12/5 화면이 꺼진 채 다시 붙었으면(폰 화면을 끈 사이 끊겼다 붙음) 알린다
    this.syncDim();
    // 새 연결: 서버 간격이 처음부터라 지금 착용 증서를 바로 보낸다 (기다리던 것도 함께 정리)
    // 11/22 lk: 1 = 서버가 look을 줄 세운다 → 이후 바꿈도 기다리지 않고 바로 (옛 서버면 10.5초 간격)
    this.lookPacer.reconnected(this.lookGrant, m.lk === 1);
    if (this.cookGrant && Date.now() - this.cookGrant.at < COOK_GRANT_RESEND_MS) this.send({ t: "cook", grant: this.cookGrant.grant });
  }

  // ── 대기열 ──

  private enterQueue(queueUrl: string): void {
    this.channel = null;
    this.h.onReset();
    this.peers.clear();
    this.queueUrl = queueUrl;
    this.setMode("queue");
    this.stopQueue();
    this.queueTimer = setTimeout(() => void this.pollQueue(), 0);
  }

  private stopQueue(): void {
    if (this.queueTimer) clearTimeout(this.queueTimer);
    this.queueTimer = null;
  }

  private async pollQueue(): Promise<void> {
    this.queueTimer = null;
    const url = this.queueUrl;
    if (this.stopped || this.mode !== "queue" || !url) return;
    const gen = this.gen;
    let status: QueueStatus | null = null;
    let expired = false;
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 410) expired = true;
      else if (r.ok) status = (await r.json()) as QueueStatus;
    } catch {
      // 네트워크 오류: 다음 주기에 다시
    }
    if (gen !== this.gen || this.stopped || this.mode !== "queue") return;
    if (status) bridge.emit("queue:status", status);
    if (expired || status?.state === "none") {
      // 대기 증서가 만료됐거나 줄에서 빠졌다 → /api/join부터 다시 (또 대기열일 수 있다)
      void this.connect("auto");
      return;
    }
    if (status?.state === "admitted") {
      this.admittedTo = status.channel;
      this.target = status.channel;
      void this.connect(status.channel);
      return;
    }
    this.queueTimer = setTimeout(() => void this.pollQueue(), QUEUE_POLL_MS);
  }

  // ── 자가 복구 ──

  private startSync(): void {
    if (this.syncTimer) clearInterval(this.syncTimer);
    // 타이머는 클라이언트 안에서만 돈다. 보내는 건 보이는 탭에서 3분이 지났을 때뿐
    this.syncTimer = setInterval(() => {
      if (this.online && this.syncPolicy.periodic(performance.now(), this.hidden)) this.sync();
    }, Math.min(SYNC_EVERY_MS, 30_000));
  }

  private stopSync(): void {
    if (this.syncTimer) clearInterval(this.syncTimer);
    this.syncTimer = null;
  }

  /** 소켓이 닫혔거나 죽은 것으로 판단됨 */
  private drop(ws: WebSocket, code: number): void {
    if (this.ws !== ws) return;
    this.ws = null;
    try {
      ws.onclose = null;
      ws.onmessage = null;
      // 1000으로 닫으면 서버가 의도적 퇴장으로 보고 유예 없이 자리를 비운다 → 4000
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close(CLOSE_CLIENT_DROP);
    } catch {
      // 무시
    }
    this.stopPing();
    this.stopSync();
    if (this.welcomeTimer) clearTimeout(this.welcomeTimer);
    this.welcomeTimer = null;
    if (this.mapTimer) clearTimeout(this.mapTimer);
    this.mapTimer = null;
    this.mapPending = null;
    this.peers.clear();
    this.h.onReset();
    if (this.stopped) return;

    switch (code) {
      case CLOSE.CHANNEL_FULL:
        // 일부러 옮기던 중이면 온 채널로, 처음 입장·재접속이면 다른 채널 → 관람 모드
        if (this.switchBack !== null) this.returnBack(this.switchBack);
        else void this.handleFull();
        return;
      case CLOSE.REPLACED:
        this.channel = null;
        this.setMode("replaced");
        return;
      case CLOSE.OUTDATED:
        // 새로고침해야만 풀린다. 다시 붙어 봐야 또 거절이라 재시도하지 않는다 (혼자 걷기 + 업데이트 창)
        this.clearRetry();
        this.setMode("offline");
        bridge.emit("app:outdated", { source: "channel" });
        return;
      case CLOSE.KICKED:
        // 47번 운영자가 내보냄 (정지 아님): 자동으로 다시 붙지 않는다. "여기서 다시 접속"으로 직접 돌아올 수 있다
        this.clearRetry();
        this.channel = null;
        this.setMode("offline");
        this.toast("운영자가 연결을 끊었어요.");
        return;
      case CLOSE.BANNED:
        // 47번 이용 제한: 다시 붙어도 입장 토큰에서 막힌다 → 재시도하지 않고 제한 화면으로
        this.clearRetry();
        this.channel = null;
        this.setMode("offline");
        bridge.emit("app:banned");
        return;
      case CLOSE.MAINTENANCE:
        // 11/26 서버 점검: 다시 붙지 않는다. 점검 화면이 30초마다 확인하다가 끝나면 새로고침한다
        this.clearRetry();
        this.channel = null;
        this.setMode("offline");
        signalMaintenance();
        return;
      case CLOSE.BAD_REQUEST:
        this.token = null;
        this.setMode(this.everOnline ? "reconnecting" : "connecting");
        void this.connect("auto");
        return;
      case CLOSE.INVALID_TOKEN:
        // 토큰 만료: 새 토큰으로 곧바로 (반복되면 백오프)
        this.token = null;
        this.consecutiveInvalid++;
        if (this.consecutiveInvalid <= 2) {
          this.setMode(this.everOnline ? "reconnecting" : "connecting");
          void this.connect(this.channel ?? this.target);
          return;
        }
        this.scheduleReconnect();
        return;
      case CLOSE.RATE_LIMITED:
        this.toast("신호가 너무 많아서 잠깐 연결이 끊겼어요. 곧 다시 이어져요.");
        this.scheduleReconnect(Math.max(2000, backoffDelay(this.attempt++)));
        return;
      default:
        this.scheduleReconnect();
    }
  }

  private async handleFull(): Promise<void> {
    const gen = this.gen;
    if (this.connectingTo !== null) this.triedFull.add(this.connectingTo);
    this.fullRetries++;
    if (this.fullRetries > MAX_JOIN_RETRIES) {
      this.enterSpectator();
      return;
    }
    const lobby = await fetchLobby();
    if (gen !== this.gen || this.stopped) return;
    if (!lobby) {
      this.scheduleReconnect();
      return;
    }
    if (lobby.total >= lobby.totalCap) {
      this.enterSpectator();
      return;
    }
    const next = pickChannel(lobby, this.triedFull);
    if (next === null) {
      this.enterSpectator();
      return;
    }
    this.redirected = true;
    this.target = next;
    void this.connect(next);
  }

  private enterSpectator(): void {
    this.channel = null;
    this.h.onReset();
    this.peers.clear();
    this.setMode("spectator");
    if (this.spectatorTimer) return;
    this.spectatorTimer = setInterval(() => void this.pollLobby(), SPECTATOR_POLL_MS);
  }

  private async pollLobby(): Promise<void> {
    if (this.stopped || this.mode !== "spectator") return;
    const gen = this.gen;
    const lobby = await fetchLobby();
    if (gen !== this.gen || this.stopped || this.mode !== "spectator") return;
    if (lobby && lobby.total < lobby.totalCap) {
      this.triedFull.clear();
      this.fullRetries = 0;
      this.redirected = false;
      void this.connect("auto");
    }
  }

  private stopSpectatorPoll(): void {
    if (this.spectatorTimer) clearInterval(this.spectatorTimer);
    this.spectatorTimer = null;
  }

  private scheduleReconnect(delay?: number): void {
    if (this.stopped || this.mode === "replaced") return;
    this.clearRetry();
    // 11/17 연달아 오래 실패하면 30초, 숨은 탭이면 60초 간격 (backoff.ts retryDelay)
    const d = delay ?? retryDelay(this.attempt, this.hidden);
    this.attempt++;
    // 한 번도 붙지 못했으면 서버가 없는 것 → offline (혼자 계속 플레이), 붙어 있다 끊긴 거면 잠시 reconnecting
    const mode: NetMode = this.everOnline && this.attempt <= RECONNECTING_ATTEMPTS ? "reconnecting" : "offline";
    if (this.mode !== "spectator") this.setMode(mode);
    const channel = this.channel ?? this.target;
    this.retryDueAt = Date.now() + d;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.retryDueAt = null;
      if (this.mode === "spectator") return;
      void this.connect(channel);
    }, d);
  }

  private clearRetry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.retryDueAt = null;
  }

  private clearTimers(): void {
    this.clearRetry();
    this.stopQueue();
    this.stopSync();
    if (this.hiddenIdleTimer) clearTimeout(this.hiddenIdleTimer);
    this.hiddenIdleTimer = null;
    if (this.dimTimer) clearTimeout(this.dimTimer);
    this.dimTimer = null;
    this.stopSpectatorPoll();
    this.stopPing();
    if (this.welcomeTimer) clearTimeout(this.welcomeTimer);
    this.welcomeTimer = null;
    // 맵 옮기기 답을 기다리던 중이면 그만 (다시 접속하면 this.map으로 들어간다)
    if (this.mapTimer) clearTimeout(this.mapTimer);
    this.mapTimer = null;
    this.mapPending = null;
  }

  private closeSocket(code: number, reason: string): void {
    const ws = this.ws;
    this.ws = null;
    this.stopPing();
    this.stopSync();
    if (!ws) return;
    ws.onclose = null;
    ws.onmessage = null;
    ws.onopen = null;
    try {
      ws.close(code, reason);
    } catch {
      // 무시
    }
  }

  // ── 핑 / 통계 / 상태 ──

  private startPing(): void {
    this.stopPing();
    const every = this.opts.debug ? DEBUG_PING_MS : PING_MS;
    // 12/17 Worker 타이머: 숨은 탭·화면 보호기에서도 15초마다 그대로 보낸다 (서버는 150초 조용하면 끊는다)
    this.pingTimer = workerInterval(() => {
      const ws = this.ws;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      // 숨은 탭도 죽은 연결을 알아챈다 (절전에서 깬 뒤 등). 타이머가 늦어질 수 있어 숨은 동안은 넉넉히 (서버 150초보다 짧게)
      if (now - this.lastPongAt > (this.hidden ? HIDDEN_PONG_DEAD_MS : every + PONG_GRACE_MS)) {
        // 응답이 없다 → 죽은 연결로 보고 재접속
        this.drop(ws, 1006);
        return;
      }
      this.pingSentAt = now;
      ws.send(PING);
    }, every);
  }

  private stopPing(): void {
    this.pingTimer?.clear();
    this.pingTimer = null;
  }

  private emitStats(): void {
    bridge.emit("net:stats", {
      rttMs: this.online && this.rtt !== null ? Math.round(this.rtt) : null,
      snapshotHz: this.snapshots,
      peers: this.peers.size,
      fps: Math.round(this.h.getFps()),
      inKBps: Math.round((this.bytesIn / 1024) * 100) / 100,
    });
    this.snapshots = 0;
    this.bytesIn = 0;
  }

  private setMode(mode: NetMode): void {
    this.mode = mode;
    if (mode !== "online") this.mySid = mode === "reconnecting" ? this.mySid : null;
    this.emitStatus();
  }

  private emitStatus(): void {
    const online = this.mode === "online";
    const pending = this.mode === "reconnecting" || this.mode === "connecting";
    const channel = online || pending ? (this.channel ?? (typeof this.target === "number" ? this.target : null)) : null;
    // 나를 포함한 인원. 혼자 걷는 동안(관람·오프라인)은 나 하나
    // 11/15 HUD는 맵이 달라도 채널 전체 인원 (서버가 알려 준 값, 옛 서버면 같은 맵 사람 수)
    const status = { mode: this.mode, channel, count: online ? (this.total ?? this.peers.size + 1) : 1, cap: this.cap, ...(this.map !== "village" ? { map: this.map } : {}) };
    const prev = bridge.last("net:status");
    // 재시도마다 같은 상태를 다시 보내지 않는다
    if (prev && prev.mode === status.mode && prev.channel === status.channel && prev.count === status.count && prev.cap === status.cap && prev.map === status.map) return;
    bridge.emit("net:status", status);
  }

  private toast(message: string): void {
    // 같은 안내가 재시도마다 반복되지 않게
    if (message === this.lastToast) return;
    this.lastToast = message;
    setTimeout(() => {
      if (this.lastToast === message) this.lastToast = "";
    }, 30_000);
    bridge.emit("toast", { message });
  }

  /** 12/17 절전에서 깨거나 네트워크가 돌아오면 남은 재접속 대기(최대 60초)를 기다리지 않고 바로 */
  private readonly onOnline = (): void => {
    if (this.retryDueAt !== null) this.scheduleReconnect(backoffDelay(0));
  };

  private readonly onVisibility = (): void => {
    const hidden = document.hidden || this.resting;
    if (this.hidden && !hidden) this.throttle.reset(); // 돌아오면 현재 상태 1회
    this.hidden = hidden;
    if (!hidden) {
      this.lastPongAt = performance.now();
      if (this.hiddenIdleTimer) clearTimeout(this.hiddenIdleTimer);
      this.hiddenIdleTimer = null;
      // 11/17 숨어 있는 동안 늘려 둔 재접속 대기(30·60초)가 남았으면 곧바로 다시 시도한다
      if (retrySoonOnVisible(this.retryDueAt, Date.now())) this.scheduleReconnect(backoffDelay(0));
      // 숨어 있는 동안 놓친 입장·퇴장을 서버 기준으로 다시 맞춘다 (1회, 최소 간격 유지)
      this.requestSync();
      this.syncDim();
      return;
    }
    // 12/5 화면 꺼짐: 눈싸움 맞음을 던진 사람 화면이 대신 판정하도록 알린다
    this.syncDim();
    // 걷던 중에 탭이 숨으면 게임 루프가 멈춘다 → 다른 사람 화면에서 계속 걷지 않도록 멈춤(idle)을 1회 알리고 쉰다
    if (this.online && this.throttle.lastWasMoving) {
      const wait = this.throttle.waitMs(performance.now());
      this.hiddenIdleTimer = setTimeout(() => {
        this.hiddenIdleTimer = null;
        if (!this.hidden || !this.online) return;
        const pose = this.h.getPose(this.pose);
        pose.state = STATE.idle;
        const now = performance.now();
        if (this.throttle.waitMs(now) > 0) return;
        const seq = this.throttle.markSent(now, pose);
        this.ws!.send(encodeMove({ x: pose.x, y: pose.y, state: pose.state, dir: pose.dir, seq }));
      }, wait);
    }
  };
}
