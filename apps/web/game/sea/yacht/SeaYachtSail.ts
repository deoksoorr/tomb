import type * as Phaser from "phaser";
import {
  YACHT_ANCHOR_UP_STOP,
  yachtAutoBackText,
  yachtStayDoneText,
  YACHT_BACK_SOON_CAPTAIN,
  YACHT_BACK_SOON_GUEST,
  YACHT_CAPTAIN_GONE,
  YACHT_CAPTAIN_GONE_NAV,
  YACHT_STAY_BTN,
  YACHT_SAIL_DENY_TEXT,
  yachtBackSoon,
  YACHT_NO_GO_TEXT,
  OPEN_SEA_NO_GO_TEXT,
  openSeaNoGoAt,
  openSeaOk,
  yachtCoastOkFor,
  yachtAtBerth,
  yachtLeftBerth,
  YACHT_BERTH_DOCK_MS,
  yachtDepartPose,
  yachtDepartSpeed,
  yachtDock,
  yachtDockAt,
  yachtDockPose,
  yachtHullRect,
  yachtWetRect,
  inOpenSea,
  yachtNoGoAt,
  yachtReturnPose,
  yachtHopPose,
  yachtQuickDepartPose,
  yachtQuickReturnPose,
  yachtTrapArtPoint,
  yachtHelmR,
  yachtHelmStand,
  yachtToWorld,
  yachtTrapR,
  isDinghyGeom,
  YACHT_HELM_SEAT,
  type Sid,
  type YachtGeom,
  type YachtDock,
  type YachtMotion,
  type YachtPose,
  type YachtRosterEntry,
  type YachtSailDeny,
  type YachtSailMode,
  type YachtSailView,
  yachtBumpEase,
  yachtBumpRect,
  yachtBuoyDepth,
  yachtFixedBump,
  yachtFarmBump,
  yachtWetObstacleBox,
  openSeaXmasBuoyHit,
  OPEN_SEA_XMAS_BUOY_BOX,
  YACHT_BUMP_MIN_V,
  YACHT_ASK_GAP_MS,
} from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { OPEN_SEA_SPOT_TEXT, openSeaPassText } from "@/lib/yacht/openSeaGuide";
import { bridge, type YachtAct, type YachtActs, type YachtChipState } from "../../bridge";
import { isTouchUi } from "../../input/keyHint";
import type { MoveVia } from "@/lib/moveLog";
import { reportMove } from "@/lib/moveReport";
import type { MoveInput } from "../../logic/movement";
import { MapCard, mapCardTop } from "../../fx/MapCard";
import type { RealtimeClient } from "../../net/RealtimeClient";
import type { SeaHull } from "../SeaRides";
import { ANCHOR_CUES, ANCHOR_SPLASH_H, ANCHOR_SPLASH_W, CAPTAIN_GONE_CUES, DEPART_CUES, DEPART_SHORT_CUES, HOP_CUES, HOP_SHORT_CUES, RETURN_CUES, RETURN_SHORT_CUES, anchorChainArt, anchorSplashArt } from "./departArt";
import type { OpenSeaHour } from "./openSeaArt";
import { openSeaEnter } from "./sailHooks";
import { resumeAfterAutoBack } from "./yachtBack";
import { SprayWipe } from "./SprayWipe";
import type { YachtSea } from "./yachtDepth";
import { YachtSound } from "./yachtSound";
import { yachtSeenView, yachtTurnTick } from "./yachtTurnStep";
import { stepYachtView } from "./yachtDriveFace";
import { YACHT_STILL_SPEED, yachtPeerGain, yachtTopSpeed } from "./yachtSoundMix";

// 12/10 요트 2차 「운전 핵심」 — 바닷가 장면 안의 출항·연안 운전·닻·귀항 (서버 판정은 실시간 서버 yachts.ts, 길·구역은 protocol yachtSail).
//  - 배 자리: 출항·귀항은 서버 시각(sl.t0) 기준 같은 길을 모두가 셈하고, 운전 중엔 주인 화면이 몰고(yDrv) 다른 화면은 yPos를 조금 늦춰 부드럽게 잇는다.
//  - 주인: 키 앞 E(폰 [키 잡기])로 키를 잡으면 방향키·조이스틱이 배를 몬다 (Shift = 전속). 키를 놓으면 배는 천천히 멈춘다 (닻이 없으면 조금 흘러감).
//  - 연출: 출항(그날 첫 번 6.4초 · 이후 짧은 판 3.4초 · 바다 옮기기 3초·2.3초) · 귀항(5.6초 · 짧은 판 3.4초 — 12/11 누르는 즉시 시작) · 닻 · 선장 끊김 — 물보라 전환(SprayWipe)·맵 이름 카드(game/fx/MapCard)·소리(yachtSound).
//    배 위치는 주인 시간표(sl.s)를 같이 쓰고, 장면 중 고를 수 있는 것(난간 모이기·손 흔들기·뱃고동)만 사람마다 그날 첫 번인지로 (손님도 같은 규칙).
//  - 닻을 올리면 내 낚시를 멈추고(찌를 걷고 앉은 채로), 다시 내리면 그 자리에 앉아 있으면 자동 낚시를 다시 켠다.
//  - [먼바다로]: 물보라가 다 덮인 순간 맵 바꾸기 훅(sailHooks openSeaEnter)만 부른다 — 먼바다 맵이 아직 없으면 연안 항해로 이어진다.
//  - 12/10 연안 [귀항]·4시간 귀항·선장이 나감 = 자동 항해(sl.nv): 서버가 물 위 길찾기로 칸까지 보통 운전 속도로 몰고(protocol yachtHome) 모든 화면이 yPos를 조금 늦춰 잇는다
//    (4방향 돌기·출렁임·물살·엔진 소리는 운전 때와 같다). 선장은 상황 버튼 [귀항 그만두기]·방향키로 그 자리에서 다시 몬다.
//  - 12/10 4시간 귀항: 서버가 정한 시각(sl.dl)에 저절로 귀항. 5분 전(sl.wa)부터 칩이 금색으로 깜빡이며 선장은 [좀 더 머물기](+4시간), 손님은 「5분 뒤 귀항해요」.
//    귀항할 때(저절로 sl.au · 선장 끊김 — 12/10 선장 [귀항]은 정박하면 모두 부잔교로 내려서 빼고) 자동 낚시를 켜 둔 사람(선장·손님 모두 — 정박 중엔 손님도 그대로 갑판 위)은 정박한 뒤 같은 갑판 낚시 자리에서 자동 낚시를 다시 켠다 (일반 속도).

export type SeaYachtSailDeps = {
  scene: Phaser.Scene;
  net: () => RealtimeClient;
  toast: (message: string) => void;
  reduced: boolean;
  /** 내가 탄 배 id · 내가 주인인지 (SeaYachtDeck) */
  aboard: () => { id: string; own: boolean } | null;
  /** 내 캐릭터 배 기준 좌표 (탄 동안) · 키 자리로 옮기기·놓기 */
  myRel: () => { x: number; y: number } | null;
  setMyRel: (x: number, y: number, face: "bow" | null) => void;
  /** 화면 배율 (물보라를 그 크기로 굽는다) · 시간대·판 */
  zoom: () => number;
  hour: () => OpenSeaHour;
  concept: () => MapConcept;
  /** 바닷가 물보라 한 번 (월드) */
  splash: (x: number, y: number) => void;
  /** 그 칸 배 장착 (뱃고동·물살 — 마리나 그림이 안다) */
  hornOf: (berth: number) => string | undefined;
  /** 내 낚시: 지금 갑판 낚시 자리 id (없으면 null) · 멈추기(앉은 채로) · 그 자리에서 다시 켜기 */
  fishing: { spot: () => string | null; pause: () => void; resume: (spot: string) => boolean };
  /** 12/10 내가 탄 배 갑판 자리표 (정박 중에도 — 키·트랩 자리) · 칩 상태 (손님 수) · 낚시 창이 열려 있는지 (상황 버튼을 숨긴다) */
  geom?: () => YachtGeom | null;
  /** 카메라를 내 캐릭터에 바로 맞춘다 (빠른 출항·귀항에 멀리 옮긴 뒤) */
  recenter?: () => void;
  chip?: () => YachtChipState | null;
  fishingOpen?: () => boolean;
  /** 12/12 손님 E가 다른 데 쓰이는지 (앉아 있음·갑판 낚시 자리·갑판 가구 앞) — 그때 손님 [내리기]·[내려 달라고 하기]는 단축키 없이 버튼으로만 */
  eBusy?: () => boolean;
  /** 내 배 낚시 자리에 앉은 사람 수 (닻 올리기 확인) */
  fishers: (berth: number) => number;
  /** 소리 거리 감쇠 기준 (내 자리) */
  me: () => { x: number; y: number };
  /** 출항 때 선착장 사람들에게 손 흔들기 (손님 — 그날 첫 출항 연출) */
  wave: () => void;
  /** 관리자 접속 기록 대상 「3채널 마리나 4번 칸 · 달물결호」 */
  logTarget: () => string;
  /** 12/10 먼바다: 내 배가 어장 위인지 (1 평범 · 2 큰 어군 — 칩 금색 「어장이에요 · 닻 내리기」, game/sea/yacht/OpenSeaView) */
  ground?: () => 1 | 2 | undefined;
  /** 12/10 그 칸 배 지금 출렁임 (px — 음수 = 위로, 마리나 그림이 정한다 · 닻 쇠사슬이 같이) */
  bobOf?: (berth: number) => number;
  /** 12/11 칸에 서 있는 배의 물에 닿는 선체 (칸 번호 — 연안 운전이 그 선체로 막힌다, 마리나 그림이 안다) */
  docked?: () => { n: number; r: { x: number; y: number; w: number; h: number } }[];
  /** 12/10 위·아래 방향 그림이 준비됐는지 (그 칸 배 — 처음 물으면 마리나 그림이 불러 둔다. 아직이면 옆모습으로 그린다) */
  turnReady?: (berth: number) => boolean;
};

type Boat = {
  e: YachtRosterEntry;
  base: YachtDock;
  home: YachtPose;
  /** 지금 그릴 자리 · 지난 프레임 자리 (속도) · 운전 중 받은 자리 (서버 시각 ms) */
  pose: YachtPose;
  /** 물결 흔들림을 뺀 자리 (낚시 자리·몸통·속도) */
  still: YachtPose;
  prev: YachtPose;
  speed: number;
  buf: { t: number; p: YachtPose }[];
  /** 지난 프레임 단계 시각 (초 — 연출 신호를 한 번씩) */
  lastT: number;
  lastPh: string;
  lastAnc: boolean;
  /**
   * 12/10 돌기 (보이는 그림 장): −4 뒷모습 · −3~−1 돌기 · 0 옆모습 · 1~3 돌기 · 4 앞모습 (한 장 YACHT_TURN_STEP_DEG°).
   * 운전 방향(pose.o)을 YACHT_TURN_STEP_MS마다 한 장씩 따라간다 (옆 ↔ 앞·뒤 0.4초). turnAt = 다음 장으로 넘어갈 수 있는 때
   */
  step: number;
  turnAt: number;
  /**
   * 12/10 보이는 뱃머리 방향 (1 동쪽 · −1 서쪽 — 그림·갑판 사람은 이것으로 그린다). 운전 방향(pose.f)이 바뀌면 바로 뒤집지 않고
   * 앞(또는 뒤)모습을 거쳐 반대 옆으로 돈다 (turnStep — 0.45초). flipAt = pose.f가 바뀐 때 (잠깐 눌렀다 뗀 것은 돌지 않게) · fast = 좌우 돌기 중 (한 장 짧게)
   */
  vf: 1 | -1;
  flipAt: number;
  fast: boolean;
  /** 12/10 같은 바다: 다른 배와 부딪혀 미끄러지는 중 (from → to, t0 = 장면 시각 ms) */
  bump?: { from: YachtPose; hit: YachtPose; to: YachtPose; t0: number; ms: number; /** 12/11 내 화면이 정한 튕김 (고정물 — 튕기는 동안 자리를 서버에 보낸다) */ local?: true };
};

/** 12/10 물에 닿는 선체 상자 → 막는 상자 (출렁임은 위로만 최대 4px — yachtDepth YACHT_BOB_AMP · 그림 자리는 정수로 반올림 — 그만큼 넉넉히) */
export function yachtHullBox(r: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return { x: r.x - 1, y: r.y - 4, w: r.w + 2, h: r.h + 5 };
}

/** 12/10 보이는 방향으로 (좌우 돌기 중엔 운전 방향 pose.f 대신 그림 방향 vf — 그림·갑판 사람·낚시 자리가 같은 방향으로) */
// 12/12 뒤집힘(f −1)은 실제로 180° 돌린 배 — 보이는 뱃머리 vf 그대로 (yachtTurnStep yachtSeenView)
const seenPose = (b: Boat, p: YachtPose): YachtPose => {
  const f = yachtSeenView(b).f;
  return p.f === f ? p : { ...p, f };
};

/** 그림·사람이 같은 정수 픽셀에 붙게 (마리나 그림이 반올림한 자리와 같게) */
const roundDock = (d: YachtDock): YachtDock => ({ ...d, ox: Math.round(d.ox), oy: Math.round(d.oy) });

/** 12/10 같은 바다: 서버가 정한 먼바다 시작 자리 (칸 자리와 다를 때만 표에 온다) */
const startOf = (sl: YachtSailView): YachtPose | null => (sl.st ? { x: sl.st[0], y: sl.st[1], f: 1 } : null);

/** 12/11 출항 단계 시간표: 칸에서 나감(첫 번·짧은 판) · 바다에서 바로 다른 바다로(fr — 첫 번·짧은 판) */
const departTable = (sl: Pick<YachtSailView, "s" | "fr">) => (sl.fr ? (sl.s ? HOP_SHORT_CUES : HOP_CUES) : sl.s ? DEPART_SHORT_CUES : DEPART_CUES);

/** 신호 하나 (그 시각을 지날 때 한 번) */
type Cue = { at: number; run: () => void };

const DRIVE_SEND_MS = 125;
/** 12/10 같은 바다: 튕김 시간 중 닿은 자리로 붙는 앞부분 몫 */
const BUMP_HIT = 0.15;
const INTERP_MS = 140;
/** 12/11 내 화면 먼저 시작한 출항·귀항을 서버가 이만큼 안에 받아 주지 않으면 되돌린다 (ms — 보통 왕복 0.1초 안쪽) */
const PRE_WAIT_MS = 2_000;
const DAY_KEY = (kind: string) => `tomb.yacht.${kind}.${new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)}`;

/** 오늘(한국 날짜) 이 연출을 이미 봤는지 — 처음이면 적어 두고 false */
export function seenToday(kind: "depart" | "return", mark = true): boolean {
  try {
    const k = DAY_KEY(kind);
    const was = localStorage.getItem(k) === "1";
    if (!was && mark) localStorage.setItem(k, "1");
    return was;
  } catch {
    return false;
  }
}

/** 12/11 폰 알림 한 줄: 막힌 곳 안내 중 폰에서 두 줄로 꺾이던 것만 짧게 (나머지는 protocol 문구 그대로) */
const NO_GO_TOUCH: Partial<Record<string, string>> = {
  land: "벼랑이라 배를 댈 곳이 없어요.",
  shore: "물이 얕아요. 돌아서 가요.",
  edge: "먼바다 끝이에요. 돌아가요.",
  marina: "마리나 안이에요 · 칩 [귀항]",
  swim: "수영 구역이에요.",
  berth: "다른 배 칸이에요.",
  marinaPier: "부잔교예요.",
};

/** 12/11 출항을 못 한 까닭 알림 (폰은 한 줄) */
const sailDenyText = (why: YachtSailDeny): string => YACHT_SAIL_DENY_TEXT[why][isTouchUi() ? "touch" : "pc"];

/** 12/11 폰은 한 줄로 (「모바일 글씨 짧게」) */
function anchorUpText(): string {
  return isTouchUi() ? "낚시를 잠깐 멈췄어요 · 서면 이어져요" : YACHT_ANCHOR_UP_STOP;
}

export class SeaYachtSail {
  private readonly boats = new Map<string, Boat>();
  private readonly snd = new YachtSound();
  private readonly spray: SprayWipe;
  private readonly card: MapCard;
  /** 주인 운전 (내 배) */
  private motion: YachtMotion | null = null;
  private helm = false;
  /** [출항]을 눌렀다 → 내 배가 항해 표에 들어오면 키를 잡는다 */
  private helmOnSail = false;
  /**
   * 12/10 운영자 「배 끝에 왔는데 왜 내리기가 없음?」: 연안 운전 중 내 칸 정박 자리에 멈추면 그 자리에서 정박 (protocol yachtAtBerth).
   * arm = 이번 항해(배 id:t0)에서 칸을 한 번 벗어났는지 · 정박 자리에 선 때(ms) · 마지막으로 보낸 때. dockReq = 정박을 보낸 배 · reSail = 키를 잡은 채 정박한 배
   * (그 배에선 키를 놓기 전까지 방향키를 누르면 다시 [연안 출항])
   */
  private berth: { key: string; left: boolean; still: number; sent: number } = { key: "", left: false, still: -1, sent: -Infinity };
  private dockReq: { id: string; helm: boolean } | null = null;
  private reSail: string | null = null;
  /** 선장 끊김 연출 중: 물보라가 덮일 때까지 이 배를 그 자리에 그대로 그린다 (표에서 빠져도) */
  private holdId: string | null = null;
  private sendAt = 0;
  private sent = "";
  /** 지금 도는 내 배 연출 신호 */
  private cues: Cue[] = [];
  private cueT = -1;
  private cueOf: string | null = null;
  /** 닻을 올려 멈춘 내 낚시 자리 (다시 내리면 이어서) */
  private pausedSpot: string | null = null;
  private blockedAt = 0;
  private chipSig = "";
  private helmSig = "";
  /** 12/10 4시간 귀항: 안내를 띄운 배·시각 (한 번만) · 내 배의 마지막 자동 귀항 시각 ([좀 더 머물기]가 받아졌는지) · 정박하면 다시 켤 자동 낚시 자리 */
  private soonKey = "";
  private lastDl: { id: string; dl: number } | null = null;
  private backResume: { id: string; spot: string } | null = null;
  /**
   * 12/10 닻 자동: 닻 내리기를 보낸 때 · 멈춘 낚시가 자동 낚시였는지.
   * 운영자 「멈추면 바로 낚시할 수 있게」: 배가 멈추는 그 프레임에 닻을 보내고(yAnc), 서버 표가 돌아오기 전에도 내 화면은 닻 내림으로 본다 (ancPending — 낚시하기·낚시 자리)
   */
  private ancSentAt = -Infinity;
  private ancPending: string | null = null;
  private pausedAuto = false;
  /** 12/10 상황 버튼 (yacht:acts) · 손님과 같이 내리기 한 번 더 묻기 (이때까지) */
  private actsSig = "";
  private acts: YachtAct[] = [];
  private offAsk = 0;
  /** 12/12 손님 [내려 달라고 하기]를 선장에게 전한 때 (그 항해 동안 「요청함」 — 정박하거나 내리면 지운다) */
  private askedAt = -Infinity;
  private autoSpot: string | null = null;
  private helmAutoOff: { spot: string; at: number } | null = null;
  /** 12/10 [귀항 그만두기]를 보낸 배·단계 시각 (한 번만 — 서버 표가 운전으로 바뀔 때까지) */
  private stopSent = "";
  /** 12/10 선장이 나가 돌아가는 배 알림을 띄운 배 */
  private cgSaid = "";
  /**
   * 12/11 운영자 「먼바다로 갈 때나 귀항할 때 딜레이를 없애 줘, 바로바로 애니메이션으로」: 누른 그 프레임에 내 화면 연출을 먼저 시작한다
   * (낙관적 — 서버 확인은 동시에). want = 내가 깐 항해 상태 (서버 표가 오기 전까지 이걸로 그린다) · until = 이때(장면 ms)까지 서버가 같은 단계를
   * 안 보내면 되돌리고 알린다 · srv = 서버가 받아 준 단계 시각 (그 단계 동안 내 화면은 누른 시각·출발 자리를 그대로 — 서버 시각은 편도만큼 늦어 배가 뒤로 튀지 않게)
   */
  private pre: { id: string; want: YachtSailView; until: number; srv: number | null } | null = null;
  private readonly offs: (() => void)[] = [];

  constructor(private readonly d: SeaYachtSailDeps) {
    this.spray = new SprayWipe(d.scene, { reduced: d.reduced });
    // 카드는 위 HUD 줄(상태 칩·폰 왼쪽 위 칩 두 줄) 아래에
    this.card = new MapCard(d.scene, { reduced: d.reduced, top: mapCardTop });
    const r = bridge.last("yacht:roster");
    if (r) this.setRoster(r.b);
    this.offs.push(
      bridge.on("yacht:roster", ({ b }) => this.setRoster(b)),
      bridge.on("yacht:pos", ({ p }) => this.onPos(p)),
      bridge.on("yacht:fix", (f) => this.onFix(f)),
      bridge.on("yacht:bump", (m) => this.onBump(m)),
      bridge.on("yacht:sail", ({ m }) => this.sail(m)),
      bridge.on("yacht:anchor", ({ on, key }) => this.anchor(on, key === true)),
      bridge.on("yacht:return", () => this.goHome()),
      bridge.on("yacht:returnStop", () => this.stopHome(false)),
      bridge.on("yacht:helmToggle", () => this.toggleHelm()),
      bridge.on("yacht:askOff", () => {
        this.d.net().yAsk();
        this.log("yachtAskOff");
      }),
      bridge.on("yacht:askR", ({ ok }) => {
        if (ok) {
          this.askedAt = this.d.scene.time.now;
          this.actsSig = "";
        }
        this.d.toast(ok ? "선장님께 내려 달라고 했어요." : "방금 말했어요. 잠시 뒤 다시 해 주세요.");
      }),
      bridge.on("yacht:sailNo", ({ why }) => this.onSailNo(why)),
      bridge.on("yacht:stay", () => this.stay()),
      bridge.on("yacht:act", ({ id }) => this.act(id)),
      // 12/10 키 자리 자동 낚시를 방향키로 끈 선장 (낚시 창이 방향키를 「일어나기」로 받는다): 곧바로 몰면 「잠깐 멈춤」으로 보고 다시 멈추면 이어서
      bridge.on("forage:auto", ({ spot }) => {
        const was = this.autoSpot;
        this.autoSpot = spot;
        if (!spot && was && this.helm && was.endsWith(`_${YACHT_HELM_SEAT}`)) this.helmAutoOff = { spot: was, at: this.d.scene.time.now };
      }),
    );
  }

  // ── 조회 ──

  /** 항해 중인 배의 지금 그릴 자리표 (정박이면 null — 칸 자리) */
  dockOf(id: string): YachtDock | null {
    const b = this.boats.get(id);
    return b ? roundDock(yachtDockAt(b.base, seenPose(b, b.pose), yachtSeenView(b).ph)) : null;
  }

  /** 그 배 항해 상태 (없으면 정박) */
  viewOf(id: string): YachtSailView | null {
    return this.boats.get(id)?.e.sl ?? null;
  }

  /** 흔들림을 뺀 자리표 (낚시 자리) */
  stillDockOf(id: string): YachtDock | null {
    const b = this.boats.get(id);
    return b ? yachtDockAt(b.base, seenPose(b, b.still), yachtSeenView(b).ph) : null;
  }

  /** 낚시할 수 있는 배인지 (정박 · 닻 내림 — 12/10 내가 모는 배는 멈추는 즉시) */
  fishable(id: string): boolean {
    const v = this.viewOf(id);
    return !v || (v.ph === "sail" && this.ancOf(id));
  }

  /** 12/10 닻을 내렸는지 (서버 표 · 내가 모는 배는 방금 멈춰 닻을 보낸 것까지 — 1.5초 안 표가 오지 않으면 서버 표대로) */
  private ancOf(id: string): boolean {
    const v = this.viewOf(id);
    if (!v || v.ph !== "sail") return false;
    if (v.anc === true) return true;
    return this.ancPending === id && this.d.scene.time.now - this.ancSentAt < 1_500;
  }

  /** 12/10 먼바다에 나간 배들 (먼바다 맵이 그린다 — 내 배 어군·다른 배 멀리 흐리게) */
  openBoats(): { id: string; b: number; d: string; nm: string; on: readonly Sid[]; pose: YachtPose; speed: number; sl: YachtSailView }[] {
    const out: { id: string; b: number; d: string; nm: string; on: readonly Sid[]; pose: YachtPose; speed: number; sl: YachtSailView }[] = [];
    for (const [id, b] of this.boats) if (b.e.sl?.m === "open") out.push({ id, b: b.e.b, d: b.e.d, nm: b.e.nm, on: b.e.on, pose: b.still, speed: b.speed, sl: b.e.sl });
    return out;
  }

  /** 내가 키를 잡았는지 */
  get holding(): boolean {
    return this.helm;
  }

  /**
   * 움직이는 요트 몸통 (헤엄·튜브·제트스키·카약이 못 들어가고 다가오면 밀려난다 — game/sea/yachtShove, 내가 탄 배는 빼고).
   * 12/10 운영자 「놀거리가 요트에 겹치면 안 된다」: 물에 닿는 선체 그림 상자 그대로(yachtWetRect — 예전엔 안쪽으로 3~4px 줄인 선체 상자라 그림에 걸쳤다) +
   * 물결 출렁임(위로 최대 4px)·정수 반올림 여유. 먼바다로 나가는 배도 물보라가 덮여 먼바다로 넘어가기 전(연안에 보이는 동안)엔 같이 막는다
   */
  hulls(withMine = false): SeaHull[] {
    const out: SeaHull[] = [];
    // withMine = 남의 화면 밀어내기 (다른 사람이 내 배 선체에 겹쳐 그려지지 않게 — 내 몸 충돌에는 내가 탄 배를 빼요)
    const mine = withMine ? undefined : this.d.aboard()?.id;
    for (const [id, b] of this.boats) {
      if (id === mine || inOpenSea(b.still.x, b.still.y)) continue;
      const r = yachtWetRect(b.base.g, b.still);
      const vx = (b.still.x - b.prev.x) * 60;
      const vy = (b.still.y - b.prev.y) * 60;
      out.push({ id: `yacht:${id}`, box: yachtHullBox(r), empty: false, vx, vy, ship: { heavy: "yacht" } });
    }
    return out;
  }

  /** 배 기준 좌표 → 월드 (다른 사람 그리기 — 그 사람이 탄 배). 주인이 키 자리에 있으면 2층 조타석 높이 */
  relWorld(sid: Sid, ax: number, ay: number): { x: number; y: number; lift?: number } | null {
    for (const b of this.boats.values()) {
      if (!b.e.on.includes(sid)) continue;
      const dk = roundDock(yachtDockAt(b.base, seenPose(b, b.pose), yachtSeenView(b).ph));
      const w = yachtToWorld(dk, ax, ay);
      const h = dk.g.helm;
      const lift = sid === b.e.o && Math.abs(ax - h.x) <= 1 && Math.abs(ay - h.y) <= 1 ? h.lift : 0;
      return { ...w, ...(lift ? { lift } : {}) };
    }
    return null;
  }

  // ── 서버 소식 ──

  private setRoster(list: YachtRosterEntry[]): void {
    const seen = new Set<string>();
    for (const e0 of list) {
      const e = this.adopt(e0);
      if (!e.sl) continue;
      seen.add(e.id);
      const old = this.boats.get(e.id);
      if (old) {
        old.e = e;
        continue;
      }
      const b = this.makeBoat(e);
      if (b) this.boats.set(e.id, b);
    }
    for (const [id, b] of this.boats) if (!seen.has(id) && id !== this.holdId) this.ended(id, b);
  }

  private makeBoat(e: YachtRosterEntry): Boat | null {
    const base = yachtDock(e.b, e.d, e.tier);
    if (!base) return null;
    const home = yachtDockPose(base);
    return { e, base, home, pose: home, still: home, prev: home, speed: 0, buf: [], lastT: -1, lastPh: "", lastAnc: e.sl?.anc === true, step: 0, turnAt: 0, vf: home.f, flipAt: 0, fast: false };
  }

  /**
   * 12/11 서버 표를 내 화면이 먼저 시작한 연출(this.pre)과 맞춘다: 서버가 아직 안 받았으면(지난 표) 내가 깐 상태로,
   * 받았으면 그 단계 동안 누른 시각·출발 자리를 그대로 (그 밖은 서버 것 — 먼바다 시작 자리 st 등), 다음 단계로 넘어가면 서버 표 그대로
   */
  private adopt(e: YachtRosterEntry): YachtRosterEntry {
    const p = this.pre;
    if (!p || p.id !== e.id) return e;
    const sl = e.sl;
    if (sl && sl.ph === p.want.ph && sl.m === p.want.m && (p.srv === null || p.srv === sl.t0)) {
      p.srv = sl.t0;
      // 바다에서 바로/칸에서 나감(fr)을 서버가 다르게 봤으면 서버 것 그대로 (자리가 다르다)
      if (sl.ph === "sail" || !!sl.fr !== !!p.want.fr) return e;
      return { ...e, sl: { ...sl, t0: p.want.t0, x: p.want.x, y: p.want.y, f: p.want.f } };
    }
    if (p.srv !== null) {
      this.pre = null;
      return e;
    }
    return { ...e, sl: p.want };
  }

  /** 12/11 누른 그 프레임에 내 화면 연출을 시작한다 (서버 표가 오면 adopt가 맞춘다 · PRE_WAIT_MS 안에 안 오면 rollback) */
  private predict(id: string, want: YachtSailView): void {
    // 연결이 끊겨 있으면 보낸 것이 없다 → 먼저 시작하지 않는다 (다시 이어지면 서버 표대로)
    if (!this.d.net().online) return;
    let b = this.boats.get(id);
    if (!b) {
      const e = bridge.last("yacht:roster")?.b.find((x) => x.id === id);
      const nb = e ? this.makeBoat({ ...e, sl: want }) : null;
      if (!nb) return;
      this.boats.set(id, nb);
      b = nb;
    }
    this.pre = { id, want, until: this.d.scene.time.now + PRE_WAIT_MS, srv: null };
    b.e = { ...b.e, sl: want };
  }

  /** 12/11 서버가 출항을 못 받았다 (까닭이 옴 — ySailNo): 먼저 시작한 출항 연출을 2초 기다리지 않고 바로 거두고 그 까닭을 알린다 */
  private onSailNo(why: YachtSailDeny): void {
    const p = this.pre;
    if (p && p.srv === null && p.want.ph !== "return") return this.rollback(why);
    this.d.toast(sailDenyText(why));
  }

  /** 12/11 서버가 안 받아 줬다 (표가 안 옴 · 까닭 why가 옴): 연출을 거두고 서버 표대로 되돌린 뒤 알린다 */
  private rollback(why?: YachtSailDeny): void {
    const p = this.pre;
    this.pre = null;
    if (!p) return;
    this.cues = [];
    this.cueOf = null;
    this.spray.stop();
    this.card.hide();
    this.helmOnSail = false;
    const b = this.boats.get(p.id);
    const e = bridge.last("yacht:roster")?.b.find((x) => x.id === p.id);
    if (b) {
      if (e?.sl) b.e = e;
      else {
        this.dropAnchorFx(p.id);
        this.boats.delete(p.id);
        this.motion = null;
      }
    }
    if (why) return this.d.toast(sailDenyText(why));
    const what = p.want.ph === "return" ? "귀항" : "출항";
    this.d.toast(isTouchUi() ? `${what}하지 못했어요 · 다시 눌러 주세요` : `${what}하지 못했어요. 잠시 뒤 다시 눌러 주세요.`);
  }

  /** 배가 항해를 마쳤다 (정박 — 표에서 sl이 빠짐) */
  private ended(id: string, b: Boat): void {
    this.dropAnchorFx(id);
    this.boats.delete(id);
    // 12/10 [귀항]으로 정박해 이미 내렸다 (yOut home) → 멈춰 둔 낚시는 잊는다 (다시 타서 이어지지 않게)
    if (!this.d.aboard()) {
      this.pausedSpot = null;
      this.pausedAuto = false;
    }
    const docked = this.dockReq?.id === id ? this.dockReq : null;
    if (docked) this.dockReq = null;
    if (this.d.aboard()?.id === id) {
      // 12/10 내 칸 자리에 멈춰 정박: 키를 잡고 있었으면 그대로 (방향키 = 다시 출항 · [키 놓기]로 갑판에)
      this.helm = !!docked?.helm && this.d.aboard()?.own === true;
      this.reSail = this.helm ? id : null;
      this.motion = null;
      // 12/12 손님 [내리기]는 갑판 어디서든 아래 가운데(폰 [상호작용]) — 트랩 안내는 선장만
      const guest = this.d.aboard()?.own === false;
      if (this.holdId !== id && b.e.sl?.ph === "sail") this.d.toast(guest ? "칸에 댔어요 · [내리기]로 내릴 수 있어요" : "칸에 댔어요 · 트랩 앞에서 [내리기]로 내릴 수 있어요");
      if (docked) this.log("yachtDockBerth");
      // 12/10 귀항해 칸에 닿았다: 선장·손님 모두 한 번 (선장이 떠나 돌아온 때는 연출이 따로 알린다)
      // 12/10 선장 [귀항]이면 모두 부잔교로 내린다 (yOut home — 그쪽 알림) → 4시간 자동 귀항만 갑판에 그대로라 이 알림
      if (this.holdId !== id && b.e.sl?.ph === "return" && !b.e.sl.cg && b.e.sl.au) this.d.toast(guest ? "정박했어요 · [내리기]로 내려요" : isTouchUi() ? "정박했어요 · 트랩 앞에서 내려요" : "정박했어요 · 트랩 앞에서 [내리기]로 내려요");
      // 12/10 4시간 자동 귀항: 켜 두었던 자동 낚시를 정박한 갑판 같은 자리에서 다시 (자리 표·서버 위치가 정박으로 바뀐 뒤 — 못 앉았으면 잠시 뒤 몇 번 더)
      const r = this.backResume;
      if (r && r.id === id) {
        this.pausedSpot = null;
        this.resumeDocked(r.spot, 4);
      }
    }
    if (this.backResume?.id === id) this.backResume = null;
    void b;
  }

  /** 정박한 갑판 낚시 자리에서 자동 낚시 다시 켜기 (앉아 있고 그 자리 가까이일 때 — 아니면 left번 더 해 본다) */
  private resumeDocked(spot: string, left: number): void {
    this.later(1.2, () => {
      if (!this.d.aboard()) return;
      if (this.d.fishing.resume(spot) || left <= 0) return;
      this.resumeDocked(spot, left - 1);
    });
  }

  /** 멈춘 자동 낚시를 잠깐 뒤 이어서 (자리가 아직 덜 옮겨졌을 때 — 그사이 다시 몰았거나 이미 이어졌으면 그만, 닻이 다시 내려갈 때 이어진다) */
  private resumeSoon(id: string, spot: string, left: number): void {
    this.later(0.25, () => {
      if (this.pausedSpot !== spot || !this.pausedAuto || this.d.aboard()?.id !== id || !this.ancOf(id)) return;
      if (this.d.fishing.resume(spot) || left <= 0) {
        this.pausedSpot = null;
        this.pausedAuto = false;
        return;
      }
      this.resumeSoon(id, spot, left - 1);
    });
  }

  private onPos(list: ([string, number, number, 1 | -1] | [string, number, number, 1 | -1, 1 | -1])[]): void {
    const now = this.d.net().serverNow();
    const mine = this.drivingId();
    for (const [id, x, y, f, o] of list) {
      const b = this.boats.get(id);
      // 내가 모는 배는 내 화면이 몬다 (12/10 귀항 자동 항해 중엔 서버가 몰아서 받는다)
      if (!b || (id === mine && b.e.sl?.ph === "sail")) continue;
      b.buf.push({ t: now, p: o === 1 || o === -1 ? { x, y, f, o } : { x, y, f } });
      if (b.buf.length > 8) b.buf.shift();
    }
  }

  private onFix(f: { x: number; y: number; f: 1 | -1; o?: 1 | -1 }): void {
    if (!this.motion) return;
    this.motion.x = f.x;
    this.motion.y = f.y;
    this.motion.vx = this.motion.vy = 0;
    this.motion.f = f.f;
    if (f.o) this.motion.o = f.o;
    else delete this.motion.o;
  }

  // ── 칩 → 서버 ──

  private myBoat(): Boat | null {
    const a = this.d.aboard();
    return a ? (this.boats.get(a.id) ?? null) : null;
  }

  private drivingId(): string | null {
    const a = this.d.aboard();
    return a?.own ? a.id : null;
  }

  private sail(m: YachtSailMode): void {
    const a = this.d.aboard();
    if (!a?.own) return;
    // 그날 첫 출항이면 전체 연출 (배 위치 시간표는 주인 것을 같이 쓴다 — 12/10 연안은 연출 없이 바로)
    const short = seenToday("depart", false);
    const mb = this.boats.get(a.id);
    const cur = mb?.e.sl;
    // 12/11 운영자 「바로바로 애니메이션으로」: 서버에 보내는 그 프레임에 내 화면 연출을 시작한다 (서버 확인은 동시에 — 안 받아 주면 rollback)
    const t0 = this.d.net().serverNow();
    const s = short ? { s: true as const } : {};
    if (cur && mb) {
      // 12/10 항해 중 [먼바다로]·[연안으로]: 그 자리에서 바로 그 바다로 (운전 단계에서만)
      // 12/11 출항·귀항 중엔 못 한다 (버튼은 숨지만 칩에서 누를 수 있다 — 말없이 넘기지 않고 까닭을)
      if (cur.ph === "return" || cur.ph === "depart" || cur.ph === "warn") return this.d.toast(sailDenyText(cur.ph === "return" ? "return" : "depart"));
      if (cur.ph !== "sail" || cur.m === m) return;
      this.d.net().ySail(m, short);
      // 서버 startSail과 같이: 칸 자리 그대로(연안 출항 뒤 안 움직임)면 칸 출항, 아니면 지금 자리에서 바로 다른 바다로(fr)
      const parked = this.parked(mb, mb.still);
      const p = parked ? mb.home : mb.still;
      const keep = { ...(cur.dl !== undefined ? { dl: cur.dl } : {}), ...(cur.wa !== undefined ? { wa: cur.wa } : {}) };
      this.predict(a.id, { m, ph: "depart", t0, ...s, x: p.x, y: p.y, f: p.f, ...(parked ? {} : { fr: true as const }), ...keep });
      this.log(m === "open" ? "yachtDepartOpen" : "yachtDepartCoast", m === "open" ? "먼바다로" : "연안으로");
      return;
    }
    this.d.net().ySail(m, short);
    this.helmOnSail = true;
    const e = bridge.last("yacht:roster")?.b.find((x) => x.id === a.id);
    const base = e ? yachtDock(e.b, e.d, e.tier) : null;
    if (base) {
      const h = yachtDockPose(base);
      // 먼바다 = 칸에서 바로 출항 연출 · 연안 = 칸 자리에서 바로 운전 (서버와 같은 단계)
      this.predict(a.id, { m, ph: m === "open" ? "depart" : "sail", t0, ...s, x: h.x, y: h.y, f: h.f });
    }
    this.log(m === "open" ? "yachtDepartOpen" : "yachtDepartCoast");
  }

  private anchor(on: boolean, key = false): void {
    const b = this.myBoat();
    if (!b || this.drivingId() !== b.e.id || b.e.sl?.ph !== "sail") return;
    this.d.net().yAnc(on);
    this.log(key ? "yachtAnchorKey" : on ? "yachtAnchorDown" : "yachtAnchorUp", key ? (on ? "닻 내림" : "닻 올림") : undefined);
  }

  /** 12/10 [좀 더 머물기] (선장 · 귀항 5분 전부터 — 서버가 다시 본다) */
  private stay(): void {
    const b = this.myBoat();
    if (!b || this.drivingId() !== b.e.id || !yachtBackSoon(b.e.sl, this.d.net().serverNow())) return;
    this.d.net().yStay();
  }

  private goHome(): void {
    const b = this.myBoat();
    if (!b || this.drivingId() !== b.e.id) return;
    const short = seenToday("return", false);
    this.d.net().yRet(short);
    // 12/11 먼바다 [귀항]: 누른 그 프레임에 귀항 연출 (연안은 서버가 길을 찾아 모는 자동 항해라 서버 표를 기다린다)
    const sl = b.e.sl;
    if (sl?.ph === "sail" && sl.m === "open")
      this.predict(b.e.id, { m: "open", ph: "return", t0: this.d.net().serverNow(), ...(short ? { s: true as const } : {}), x: b.still.x, y: b.still.y, f: b.still.f });
    this.log(sl?.ph === "warn" ? "yachtSailStop" : "yachtReturnBtn");
  }

  /** 12/10 연안 귀항 자동 항해를 그만두고 그 자리에서 직접 운전 ([귀항 그만두기] · 키를 잡고 방향키) — 키를 안 잡았으면 키를 잡는다 */
  private stopHome(key: boolean): void {
    const b = this.myBoat();
    const sl = b?.e.sl;
    if (!b || this.drivingId() !== b.e.id || sl?.ph !== "return" || !sl.nv || sl.cg) return;
    const sig = `${b.e.id}:${sl.t0}`;
    if (this.stopSent === sig) return;
    this.stopSent = sig;
    this.d.net().yRet(false, true);
    this.log("yachtReturnStop", key ? "방향키" : undefined);
    if (!this.helm) this.grabHelm(true);
  }

  /** 12/10 관리자 접속 기록 (위치가 바뀌는 행동은 버튼까지) */
  private log(via: MoveVia, extra?: string): void {
    reportMove({ m: "yachtAct", via, tgt: [this.d.logTarget(), extra].filter(Boolean).join(" · ").slice(0, 40) });
  }

  // ── 키 ──

  /** 키 앞인지 (주인 · 12/10 정박 중에도 — 키 앞 [연안 출항]·[먼바다 출항]) */
  private nearHelm(): boolean {
    const a = this.d.aboard();
    const r = this.d.myRel();
    const g = this.myBoat()?.base.g ?? this.d.geom?.() ?? null;
    if (!a?.own || !r || !g) return false;
    // 12/10 키 E 자리 (런어바웃 2·3단계는 키가 걷는 줄에서 멀어 걷는 줄 위 가까운 자리 — protocol yachtHelmStand)
    const h = yachtHelmStand(g);
    return Math.hypot(r.x - h.x, r.y - h.y) <= yachtHelmR(g);
  }

  /** 12/17 탄 배가 쪽배인지 (자리표 key) */
  private dinghy(): boolean {
    const g = this.myBoat()?.base.g ?? this.d.geom?.() ?? null;
    return !!g && isDinghyGeom(g);
  }

  /** 12/10 트랩 앞인지 (정박 중 [내리기] 자리 — protocol yachtTrapArtPoint) */
  private nearTrap(): boolean {
    const r = this.d.myRel();
    const g = this.d.geom?.() ?? null;
    if (!r || !g) return false;
    const t = yachtTrapArtPoint(g);
    return Math.hypot(r.x - t.x, r.y - t.y) <= yachtTrapR(g);
  }

  /** E: 지금 상황 버튼의 첫 번째(E) 동작 (처리했으면 true) — 키 앞 출항·키 잡기/놓기·키 자리 낚시·트랩 내리기 */
  interact(): boolean {
    const e = this.acts.find((x) => x.key === "E");
    if (!e) return false;
    this.act(e.id);
    return true;
  }

  /** Space (키를 잡고 있을 때): 키 놓기 */
  space(): boolean {
    if (!this.helm) return false;
    this.releaseHelm();
    return true;
  }

  /**
   * 12/10 운영자 「선장 조작은 바다 벤치 [바다 보기]처럼 쉽게」: 그 자리에 맞는 상황 버튼 (components/sea/SeaViewHud가 아래 가운데에 같은 모양으로).
   *  - 정박: 선장 키 앞 [연안 출항 E]·[먼바다 출항 Q] · 트랩 앞 [내리기 E] (선장이 손님과 함께면 한 번 더 [같이 내리기])
   *  - 항해: 선장 키 앞 [키 잡기 E] · 키를 잡으면 [키 놓기 E](멈춰 닻이 내려가면 [낚시하기 E]·[키 놓기 Space]) · [귀항 Q] · [먼바다로]/[연안으로]
   *  - 먼바다 어장 위면 「큰 어군 위」 표시만
   */
  private computeActs(now: number): { acts: YachtAct[]; note?: string } {
    const a = this.d.aboard();
    const sl0 = a ? (this.boats.get(a.id)?.e.sl ?? null) : null;
    // 「요청함」은 그 항해 동안만 (정박·내림이면 지운다)
    if (!a || a.own || !sl0) this.askedAt = -Infinity;
    if (!a || this.d.fishingOpen?.()) return { acts: [] };
    const sl = sl0;
    // 12/12 운영자 「손님은 배에서 버튼 안내를 기존에 가운데 뜨는 걸로」: 손님은 갑판 어디서든 아래 가운데에 늘 —
    //  정박 [내리기 E](트랩까지 안 걸어가도 바로 부잔교 — 칩 [내리기]와 같은 길) · 항해 [내려 달라고 하기 E](보냈으면 「요청함」).
    //  E가 다른 데 쓰이는 자리(앉음·갑판 낚시 자리·가구 앞 — eBusy)면 E는 그쪽, 이 버튼은 눌러서만 (트랩 앞은 늘 E)
    if (!a.own) {
      const eKey: Pick<YachtAct, "key"> = this.nearTrap() || !this.d.eBusy?.() ? { key: "E" } : {};
      const off: YachtAct = { id: "off", label: "내리기", ...eKey };
      if (!sl) return { acts: [off] };
      // (옛 저장의 출항 안내 warn — 12/10부터는 누르는 즉시 출항이라 거의 없다)
      if (sl.ph === "warn") return { acts: [off], note: "곧 출항해요" };
      const seaNote0 = sl.ph === "sail" && sl.m === "open" ? this.openSeaNote(a.id) : undefined;
      const asked = this.askedAt > -Infinity;
      const ask: YachtAct = { id: "askOff", label: asked ? "요청함" : "내려 달라고 하기", ...eKey, ...(asked ? { dim: true } : {}) };
      return seaNote0 ? { acts: [ask], note: seaNote0 } : { acts: [ask] };
    }
    // 12/17 쪽배도 요트처럼 [연안 출항]·[먼바다 출항]
    const sailActs: YachtAct[] = [{ id: "sailCoast", label: "연안 출항", key: "E" }, { id: "sailOpen", label: "먼바다 출항", key: "Q" }];
    if (!sl) {
      // 12/10 키를 잡은 채 칸에 댔다: [연안 출항]·[먼바다 출항]·[키 놓기] (방향키를 누르면 바로 연안 출항)
      if (a.own && this.helm && this.reSail === a.id)
        return {
          acts: [...sailActs, { id: "release", label: "키 놓기", key: "Space" }],
          note: `칸에 댔어요 · ${isTouchUi() ? "조이스틱으로" : "방향키로"} 다시 몰면 출항해요`,
        };
      // 12/17 쪽배는 가운데 자리 하나가 키·낚시·오르는 곳 — 출항 둘 + [낚시하기]·[내리기] (누르기)
      if (a.own && this.nearHelm())
        return { acts: this.dinghy() ? [...sailActs, { id: "fish", label: "낚시하기" }, { id: "off", label: "내리기" }] : sailActs };
      if (this.nearTrap()) {
        const guests = a.own ? (this.d.chip?.()?.guests.length ?? 0) : 0;
        if (guests > 0 && now < this.offAsk) return { acts: [{ id: "off", label: "같이 내리기", key: "E", warn: true }], note: `손님 ${guests}명도 같이 부잔교로 내려요` };
        return { acts: [{ id: "off", label: "내리기", key: "E" }] };
      }
      return { acts: [] };
    }
    // (옛 저장의 출항 안내 warn — 12/10부터는 누르는 즉시 출항이라 거의 없다) 손님은 트랩 앞에서 [내리기]
    if (sl.ph === "warn" && !a.own) return this.nearTrap() ? { acts: [{ id: "off", label: "내리기", key: "E" }], note: "곧 출항해요" } : { acts: [] };
    // 12/11 먼바다 자리 안내 줄 (PC 아래 가운데 — 손님·키 밖 선장도): 어군 밖 · 어군 위 · 큰 어군 (lib/yacht/openSeaGuide)
    const seaNote = sl.ph === "sail" && sl.m === "open" ? this.openSeaNote(a.id) : undefined;
    if (!a.own) return seaNote ? { acts: [], note: seaNote } : { acts: [] };
    if (sl.ph === "warn") return { acts: [{ id: "cancel", label: "출항 그만두기", key: "Q" }], note: sl.m === "open" ? "곧 먼바다로 출항해요" : "곧 출항해요" };
    // 12/10 연안 귀항 자동 항해: [귀항 그만두기] (키를 잡고 방향키를 눌러도 그 자리에서 직접 운전)
    if (sl.ph === "return" && sl.nv && !sl.cg) {
      const note = `마리나로 가는 중 · ${isTouchUi() ? "조이스틱으로" : "방향키로"} 직접 몰기`;
      return { acts: [{ id: "stopHome", label: "귀항 그만두기", key: "Q" }, ...(this.helm ? [{ id: "release", label: "키 놓기", key: "Space" } as YachtAct] : [])], note };
    }
    if (sl.ph !== "sail") return { acts: [] };
    const other: YachtAct[] = [sl.m === "open" ? { id: "toCoast", label: "연안으로" } : { id: "toOpen", label: "먼바다로" }];
    const home: YachtAct = { id: "home", label: "귀항", key: "Q" };
    const anc = this.ancOf(a.id);
    const mb = this.boats.get(a.id);
    const parked = !!mb && this.parked(mb, mb.still);
    const note = seaNote ?? (anc ? "멈췄어요 · 낚시할 수 있어요" : parked ? `${isTouchUi() ? "조이스틱으로" : "방향키로"} 칸에서 몰고 나가요` : undefined);
    // 12/10 키 자리 E 규칙 하나: 키를 잡고 있으면 E = 낚시 (움직이는 중엔 「멈추면 낚시할 수 있어요」 — 멈추는 즉시 켜진다), 키 놓기는 [키 놓기](Space)로만
    if (this.helm) return { acts: [{ id: "fish", label: "낚시하기", key: "E", ...(anc ? {} : { dim: true }) }, home, ...other, { id: "release", label: "키 놓기", key: "Space" }], ...(note ? { note } : {}) };
    if (this.nearHelm()) return { acts: [{ id: "helm", label: "키 잡기", key: "E" }, home, ...other], ...(note ? { note } : {}) };
    return seaNote ? { acts: [], note: seaNote } : { acts: [] };
  }

  /** 12/11 먼바다 자리 안내 (멈춤: 어군 밖 · 어군 위 · 큰 어군 / 달리는 중 어군 위: 멈추면 낚여요 / 그 밖 없음) */
  private openSeaNote(id: string): string | undefined {
    const g = this.d.ground?.();
    if (this.ancOf(id)) return OPEN_SEA_SPOT_TEXT[g === 2 ? "big" : g === 1 ? "school" : "off"].pc;
    return g ? openSeaPassText(g === 2) : undefined;
  }

  private publishActs(now: number): void {
    const r = this.computeActs(now);
    this.acts = r.acts;
    const sig = JSON.stringify(r);
    if (sig === this.actsSig) return;
    this.actsSig = sig;
    const v: YachtActs | null = r.acts.length || r.note ? r : null;
    bridge.emit("yacht:acts", v);
  }

  /** 상황 버튼 하나 (버튼·E·Q·Space가 같은 길) */
  act(id: YachtAct["id"]): void {
    if (!this.acts.some((x) => x.id === id)) return;
    const now = this.d.scene.time.now;
    switch (id) {
      case "sailCoast":
        return this.sail("coast");
      case "sailOpen":
        return this.sail("open");
      case "toOpen":
        return this.sail("open");
      case "toCoast":
        return this.sail("coast");
      case "home":
      case "cancel":
        return this.goHome();
      case "stopHome":
        return this.stopHome(false);
      case "helm":
        return this.grabHelm(false);
      case "release":
        return this.releaseHelm();
      case "fish": {
        const b = this.myBoat();
        // 12/17 정박한 쪽배는 가운데 자리에서 바로 (배가 멈춰 있다)
        if (!b && this.dinghy()) {
          bridge.emit("yacht:helmFish");
          return;
        }
        if (!b || !this.ancOf(b.e.id)) {
          this.d.toast(isTouchUi() ? "배가 멈추면 낚시할 수 있어요." : "배가 멈추면 닻이 바로 내려가서 낚시할 수 있어요.");
          return;
        }
        bridge.emit("yacht:helmFish");
        return;
      }
      case "askOff": {
        // 「요청함」을 또 누르면: 잠깐 사이면 안내만, 지났으면 한 번 더 (서버가 15초 간격·선장 5분 비움 규칙을 그대로 본다)
        if (now - this.askedAt < YACHT_ASK_GAP_MS) {
          this.d.toast("선장님께 말했어요. 조금만 기다려 주세요.");
          return;
        }
        bridge.emit("yacht:askOff");
        return;
      }
      case "off": {
        const guests = this.d.aboard()?.own ? (this.d.chip?.()?.guests.length ?? 0) : 0;
        if (guests > 0 && now >= this.offAsk) {
          this.offAsk = now + 4_000;
          this.actsSig = "";
          return;
        }
        this.offAsk = 0;
        bridge.emit("yacht:leave");
        return;
      }
    }
  }

  private toggleHelm(): void {
    if (this.helm) this.releaseHelm();
    else if (this.nearHelm()) this.grabHelm(false);
  }

  private grabHelm(quiet: boolean): void {
    const b = this.myBoat();
    if (!b && !this.d.aboard()?.own) return;
    const g = b?.base.g ?? null;
    const h = g?.helm;
    if (h) this.d.setMyRel(h.x, h.y, "bow");
    this.helm = true;
    // 12/11 운영자 「모바일 글씨 짧게」: 폰 알림은 한 줄로
    if (!quiet) this.d.toast(isTouchUi() ? "키를 잡았어요 · 조이스틱으로 몰아요" : "키를 잡았어요. 방향키로 몰아요 · 멈추면 그 자리에서 낚시 · 키 놓기는 Space");
  }

  private releaseHelm(): void {
    if (!this.helm) return;
    this.helm = false;
    this.reSail = null;
    // 12/10 칸에 댄 배(항해 표에 없음)도 갑판 자리표로
    const g = this.myBoat()?.base.g ?? this.d.geom?.() ?? null;
    if (g) {
      // 2층 조타석이면 아래 갑판 가까운 자리로 (SeaYachtDeck이 걷는 줄 안으로 당긴다)
      const h = g.helm;
      // 12/17 쪽배는 가운데 자리 그대로 앉아 있는다
      this.d.setMyRel(h.x, h.y + (isDinghyGeom(g) ? 0 : h.lift ? h.lift : 4), null);
    }
  }

  // ── 매 프레임 ──

  /** 장면 update (Player.update 전에): 배 자리·운전·연출·소리. 주인이 키를 잡고 있으면 이동 입력을 배가 쓴다 (true) */
  update(now: number, dtMs: number, move: MoveInput): boolean {
    const net = this.d.net();
    const st = net.serverNow();
    const mine = this.d.aboard()?.id ?? null;
    const drive = this.drivingId();
    // 12/11 먼저 시작한 출항·귀항을 서버가 받아 주지 않았다 (또는 배에서 내렸다) → 되돌림
    if (this.pre && ((this.pre.srv === null && now > this.pre.until) || this.pre.id !== drive)) {
      if (this.pre.srv === null) this.rollback();
      else this.pre = null;
    }
    for (const [id, b] of this.boats) {
      const sl = b.e.sl!;
      const t = (st - sl.t0) / 1000;
      b.prev = b.still;
      if (sl.ph === "warn") b.still = b.home;
      // 12/10 연안은 연출 없는 빠른 출항·귀항(q) · 바다에서 바로 다른 바다로(fr)는 지금 자리에서
      else if (sl.ph === "depart") b.still = sl.q ? yachtQuickDepartPose(b.home, b.e.b, t) : sl.fr ? yachtHopPose({ x: sl.x, y: sl.y, f: sl.f }, b.e.b, sl.s === true, t, sl.m === "open", startOf(sl), b.base.g) : yachtDepartPose(b.home, b.e.b, sl.s === true, t, sl.m === "open", startOf(sl));
      // 12/10 연안 귀항 자동 항해(nv): 서버가 몬 자리 (yPos — 내 배도 조금 늦춰 잇는다), 부딪혀 밀리면 그 끝자리로
      else if (sl.ph === "return" && sl.nv) {
        if (b.lastPh !== sl.ph) b.buf = [];
        b.still = b.bump ? this.bumpStep(b, false, st) : this.interp(b, st, sl);
      } else if (sl.ph === "return") b.still = sl.q ? yachtQuickReturnPose({ x: sl.x, y: sl.y, f: sl.f }, b.home, b.e.b, t) : yachtReturnPose({ x: sl.x, y: sl.y, f: sl.f }, b.home, b.e.b, sl.s === true, t);
      // 12/10 같은 바다: 부딪혀 튕기는 중이면 서버가 정한 끝자리로 감속하며 미끄러진다 (내가 모는 배도 그동안 키가 안 먹는다)
      else if (b.bump && sl.ph === "sail") b.still = this.bumpStep(b, id === drive, st);
      else if (id === drive) {
        // 12/11 운영자 「먼바다로 가서 바로 움직이니 부둣가가 잠깐 깜빡」: 출항·바다 옮기기가 끝나 운전 단계가 된 첫 프레임에
        // 지난 항해의 운전 자리(옛 바다)로 한 프레임 그려지던 것 — 단계가 바뀌면 이 프레임부터 서버 표 자리로 다시 잡는다
        if (b.lastPh !== "sail") this.motion = null;
        b.still = this.driveStep(b, move, dtMs);
        this.berthCheck(b, b.still, now);
      }
      else {
        // 12/10 같은 바다: 단계가 바뀌면(다른 바다로 넘어감 등) 옛 바다에서 받은 자리는 버린다 (표 자리부터 — 서 있는 배가 옛 자리에 남지 않게)
        if (b.lastPh !== sl.ph) b.buf = [];
        b.still = this.interp(b, st, sl);
      }
      const sp = Math.hypot(b.still.x - b.prev.x, b.still.y - b.prev.y) / Math.max(0.001, dtMs / 1000);
      b.speed = b.speed + (Math.min(200, sp) - b.speed) * 0.15;
      // 12/10 물결 출렁임은 마리나 그림이 자리만 들썩인다 (갑판 위 사람은 그림만 같이 — game/sea/yacht/yachtDepth). 배 자리·사람 발 자리는 흔들리지 않는다
      b.pose = b.still;
      this.turnStep(b, now);
      this.sounds(b, id === mine, t);
      this.anchorFx(id, b, now);
      if (id === mine) this.myCues(b, t);
      b.lastPh = sl.ph;
      b.lastAnc = sl.anc === true;
      b.lastT = t;
    }
    // 12/10 남의 배 소리 마무리 · 탄 배가 정박(항해 표에 없음)·닻·멈춤이면 아주 작게 찰랑
    const mb = mine ? this.boats.get(mine) : undefined;
    this.snd.endFrame(now, mine && (!mb || (mb.e.sl?.ph === "sail" && (this.ancOf(mine) || mb.speed < YACHT_STILL_SPEED))) ? 1 : 0);
    if (this.reSail && (this.reSail !== mine || this.boats.has(mine))) this.reSail = null;
    if (!mine || (!this.boats.has(mine) && this.reSail !== mine)) this.helm = false;
    else if (this.helmOnSail) {
      this.helmOnSail = false;
      this.grabHelm(true);
    }
    // 12/10 귀항 자동 항해 중 키를 잡은 선장이 방향키를 누르면 그 자리에서 직접 운전 (서버 표가 운전으로 바뀌면 이어서 몬다)
    const nav = drive ? this.boats.get(drive)?.e.sl : undefined;
    if (nav?.ph === "return" && nav.nv && this.helm && Math.hypot(move.ax, move.ay) > 0.3) this.stopHome(true);
    this.spray.update(now);
    this.card.update(now);
    this.publishHelm();
    this.publishActs(now);
    const ph = drive ? this.boats.get(drive)?.e.sl : undefined;
    // 12/10 키를 잡은 채 칸에 댔다 → 방향키를 누르면 다시 [연안 출항] (서버 표가 올 때까지 입력은 배가 쓴다)
    if (this.reSail && this.helm && drive === this.reSail && !ph) {
      if (Math.hypot(move.ax, move.ay) > 0.3 && now - this.reSailAt > 1_500) {
        this.reSailAt = now;
        this.sail("coast");
      }
      return true;
    }
    return this.helm && !!drive && (ph?.ph === "sail" || (ph?.ph === "return" && ph.nv === true));
  }

  private reSailAt = -Infinity;
  /** 12/11 키를 잡고 방향키·조이스틱을 누르는 중 (부잔교에 막혀 속도가 0이어도 「멈춤」이 아니다 — 자동 정박 판정) */
  private pushing = false;

  /** 12/10 연안 운전 중 내 칸 정박 자리에 멈춰 있으면 정박을 보낸다 (칸을 한 번 벗어났거나 키를 놓았을 때 · 멈춘 지 YACHT_BERTH_DOCK_MS) */
  private berthCheck(b: Boat, p: YachtPose, now: number): void {
    const sl = b.e.sl;
    if (!sl || sl.m !== "coast" || sl.ph !== "sail" || b.bump) return;
    const key = `${b.e.id}:${sl.t0}`;
    const a = this.berth;
    if (a.key !== key) this.berth = { key, left: false, still: -1, sent: -Infinity };
    const st = this.berth;
    if (yachtLeftBerth(b.home, p)) st.left = true;
    // 12/11 칸 자리에서 부잔교 쪽으로 계속 밀고 있으면(막혀 속도 0) 멈춘 게 아니다 — 정박했다가 누르던 키로 곧장 다시 출항하는 되풀이 막기
    const moving = this.pushing || (!!this.motion && (this.motion.vx !== 0 || this.motion.vy !== 0));
    if (!yachtAtBerth(b.home, p) || moving) {
      st.still = -1;
      return;
    }
    if (st.still < 0) st.still = now;
    if (!(st.left || !this.helm) || now - st.still < YACHT_BERTH_DOCK_MS || now - st.sent < 1_000) return;
    st.sent = now;
    this.dockReq = { id: b.e.id, helm: this.helm };
    this.d.net().yDock();
  }

  /** 마리나 그림에 넣을 자리 (그림 왼쪽 위·뒤집힘 · 물살 세기 · 키 표시) */
  placements(): { berth: number; at: { ox: number; oy: number; flip: boolean; ph?: number }; speed: number; cue: boolean; sea: YachtSea }[] {
    const mine = this.d.aboard();
    return [...this.boats.values()].map((b) => {
      const dk = roundDock(yachtDockAt(b.base, seenPose(b, b.pose)));
      const sl = b.e.sl;
      const cue = !!mine?.own && mine.id === b.e.id && !this.helm && sl?.ph === "sail";
      // 12/10 물 상태 (출렁임 — yachtDepth): 칸에서 기다림 = 정박, 닻 = 잔잔, 그 밖 = 달림. 먼바다 큰 어군 위 내 배는 조금 더
      const rough = mine?.id === b.e.id && this.d.ground?.() === 2;
      const sea: YachtSea = sl?.ph === "warn" ? { kind: "dock" } : sl?.ph === "sail" && this.ancOf(b.e.id) ? { kind: "anchor" } : { kind: "sail", speed: b.speed };
      // 12/10 위·아래 방향: 지금 보이는 장의 각 (돌기 중이면 그 장 — 마리나 그림이 그 각으로 구운 그림을 고른다)
      const ph = yachtSeenView(b).ph;
      return { berth: b.e.b, at: { ox: dk.ox, oy: dk.oy, flip: dk.flip, ...(ph ? { ph } : {}) }, speed: b.speed, cue, sea: rough ? { ...sea, rough } : sea };
    });
  }

  /** 주인 운전 한 걸음 (키를 잡고 있을 때만 입력, 닻이면 멈춤) → 서버에 yDrv */
  private driveStep(b: Boat, move: MoveInput, dtMs: number): YachtPose {
    const sl = b.e.sl!;
    if (!this.motion || this.motion.f === undefined) this.motion = { x: sl.x, y: sl.y, vx: 0, vy: 0, f: sl.f, ...(sl.o ? { o: sl.o } : {}) };
    const m = this.motion;
    const now0 = this.d.scene.time.now;
    const pushing = this.helm && Math.hypot(move.ax, move.ay) > 0.1;
    this.pushing = pushing;
    if (sl.anc && this.ancPending === b.e.id) this.ancPending = null;
    if (pushing) this.ancSentAt = -Infinity;
    // 키 자리 자동 낚시를 방향키로 끄고 바로 몰기 시작 → 잠깐 멈춤 (닻이 다시 내려가면 이어서)
    if (pushing && sl.anc && this.helmAutoOff && now0 - this.helmAutoOff.at < 4_000 && !this.pausedSpot) {
      this.pausedSpot = this.helmAutoOff.spot;
      this.pausedAuto = true;
      this.helmAutoOff = null;
      this.d.toast(anchorUpText());
    }
    // 12/10 닻 자동: 닻을 내린 채(방금 보낸 것 포함) 가만히 있으면 그대로 (몰기 시작하면 서버가 저절로 닻을 올린다)
    if (pushing) this.ancPending = null;
    else if (this.ancOf(b.e.id)) {
      m.vx = m.vy = 0;
      return m.o ? { x: m.x, y: m.y, f: m.f, o: m.o } : { x: m.x, y: m.y, f: m.f };
    }
    const input = this.helm ? { ax: move.ax, ay: move.ay, run: move.run } : { ax: 0, ay: 0, run: false };
    // 12/10 같은 바다 (A안): 같은 바다(연안·먼바다) 운전 중인 다른 배는 막는 것 — 닿으면 그 앞에서 멈추고, 서버가 부딪힘으로 보고 두 배를 튕긴다 (yBump)
    const open = sl.m === "open";
    const others = this.seaMates(b).map((o) => yachtBumpRect(o.base.g, o.still));
    const g = b.base.g;
    const hitBoat = (p: YachtPose) => {
      const r0 = yachtBumpRect(g, p);
      return others.some((o) => r0.x < o.x + o.w && r0.x + r0.w > o.x && r0.y < o.y + o.h && r0.y + r0.h > o.y);
    };
    // 12/10 연안은 내 칸 기준 (칸에서 바로 몰고 나간다 — 마리나 안 물도 다니고 부잔교·말뚝·다른 칸은 막힌다, 서버 yachtAcceptPose와 같은 판정)
    const coastOk = yachtCoastOkFor(b.e.b);
    // 12/11 운영자 「부표를 통과한다 — 다 튕겨 나가야」·「금지 구역이 너무 많다」: 다른 칸에 서 있는 배는 칸 물 통째가 아니라 그 선체로 막는다 (서버는 주인이 오르지 않은 배를 모른다 — 화면만).
    // 먼바다 크리스마스 장식 부표도 보이는 동안 막는다 (판은 관리자가 고른다 — 화면만)
    const docked = open ? [] : (this.d.docked?.() ?? []).filter((q) => q.n !== b.e.b).map((q) => q.r);
    const xmas = open && this.d.concept() === "christmas";
    const fixedAt = (p: YachtPose): { x: number; y: number; w: number; h: number } | null => {
      const w = yachtBumpRect(g, p);
      if (xmas) return openSeaXmasBuoyHit(g, p) ? OPEN_SEA_XMAS_BUOY_BOX : null;
      if (open) return null;
      return docked.find((o) => w.x < o.x + o.w && w.x + w.w > o.x && w.y < o.y + o.h && w.y + w.h > o.y) ?? yachtWetObstacleBox(w);
    };
    const hitExtra = (p: YachtPose) => {
      if (xmas) return openSeaXmasBuoyHit(g, p);
      if (!docked.length) return false;
      const w = yachtBumpRect(g, p);
      return docked.some((o) => w.x < o.x + o.w && w.x + w.w > o.x && w.y < o.y + o.h && w.y + w.h > o.y);
    };
    const free = (p: YachtPose) => (open ? openSeaOk(g, p) : coastOk(g, p)) && !hitBoat(p) && !hitExtra(p);
    // 12/10 모습 규칙(대각선은 지금 모습 유지 · 앞·뒷모습 중엔 좌우 안 뒤집음 · 못 돌면 살짝 밀어 줌 — game/sea/yacht/yachtDriveFace)
    // 12/11 보이는 장이 아직 도는 중이면(옆모습에 멈춰 있지 않으면) 반대쪽 키에 뱃머리를 바로 돌린다 (돌던 쪽으로 한 장 더 갔다 되돌아오지 않게)
    const v0 = { x: m.vx, y: m.vy };
    const p0: YachtPose = m.o ? { x: m.x, y: m.y, f: m.f, o: m.o } : { x: m.x, y: m.y, f: m.f };
    const r = stepYachtView(m, input, dtMs, b.e.tier, g, free, this.d.scene.time.now, b.step === 0 && b.vf === m.f, open ? undefined : (p) => yachtBuoyDepth(g, p));
    // 12/11 고정물(부표·서 있는 배·매어 둔 놀거리·먼바다 장식 부표)에 들이받았으면 배끼리 부딪힘처럼 살짝 튕긴다 (내 화면이 튕기고 그 자리를 보낸다 — 서버는 속도·구역만 본다)
    if (r.blocked && Math.hypot(v0.x, v0.y) >= YACHT_BUMP_MIN_V) {
      const ahead: YachtPose = { ...p0, x: p0.x + v0.x * 0.06, y: p0.y + v0.y * 0.06 };
      const obs = hitBoat(ahead) ? null : fixedAt(ahead);
      // 12/12 둥근 양식장 둘레·입구 마루·관리선도 같은 튕김 (운영자 「부딪히면 다 튕겨 나가야」 — 원은 바깥 방향으로, 판정은 운전 판정과 같은 물 닿는 선체)
      const farm = !obs && !open && !hitBoat(ahead) && yachtNoGoAt(g, ahead, b.e.b) === "farm";
      const hit = obs ? yachtFixedBump(g, p0, v0, yachtBumpRect(g, ahead), obs, (_g, q) => free(q)) : farm ? yachtFarmBump(g, p0, v0, yachtWetRect(g, ahead), (_g, q) => free(q)) : null;
      if (hit) {
        const now = this.d.scene.time.now;
        b.bump = { from: { ...p0 }, hit: { ...p0 }, to: hit.to, t0: now, ms: hit.ms, local: true };
        m.vx = m.vy = 0;
        if (!this.d.reduced) this.d.splash(hit.hit.x, hit.hit.y);
        this.snd.hullBump(0.75 * (0.55 + 0.45 * hit.k), hit.k);
        if (!this.d.reduced) this.d.scene.cameras.main.shake(110 + 90 * hit.k, 0.0012 + 0.0015 * hit.k);
      }
    }
    if (r.blocked && this.helm && Math.hypot(move.ax, move.ay) > 0.3) {
      const now = this.d.scene.time.now;
      if (now - this.blockedAt > 4000) {
        this.blockedAt = now;
        const ahead: YachtPose = { x: m.x + move.ax * 12, y: m.y + move.ay * 12, f: m.f, ...(m.o ? { o: m.o } : {}) };
        const z = open ? openSeaNoGoAt(g, ahead) : yachtNoGoAt(g, ahead, b.e.b);
        if (z && !hitBoat(ahead)) this.d.toast((isTouchUi() ? NO_GO_TOUCH[z] : undefined) ?? (open ? OPEN_SEA_NO_GO_TEXT[z as keyof typeof OPEN_SEA_NO_GO_TEXT] : YACHT_NO_GO_TEXT[z as keyof typeof YACHT_NO_GO_TEXT]));
      }
    }
    const p: YachtPose = m.o ? { x: m.x, y: m.y, f: m.f, o: m.o } : { x: m.x, y: m.y, f: m.f };
    const now = this.d.scene.time.now;
    const sig = `${Math.round(p.x * 10)},${Math.round(p.y * 10)},${p.f},${p.o ?? 0}`;
    // 12/10 운영자 「멈추면 바로 낚시」: 방향키를 놓아 속도가 0이 된 그 프레임에 닻 (먼바다는 그 자리 어군이 머문다).
    // 멈춘 자리를 먼저 보내고(yDrv — 늦게 간 자리가 닻을 다시 올리지 않게) 바로 닻(yAnc) → 서버가 곧바로 닻 내림으로 본다
    const stopped = !pushing && m.vx === 0 && m.vy === 0;
    // 12/10 [연안 출항]만 누르고 칸 자리 그대로면 닻을 내리지 않는다 (운전 대기 — 칩 「연안 · 운전」, 몰고 나가 멈추면 그때 닻)
    if (stopped && !sl.anc && !this.parked(b, m) && now - this.ancSentAt > 1_500) {
      if (sig !== this.sent) {
        this.sent = sig;
        this.d.net().yDrv(p.x, p.y, p.f, p.o);
      }
      this.sendAt = now + DRIVE_SEND_MS;
      this.ancSentAt = now;
      this.ancPending = b.e.id;
      this.d.net().yAnc(true);
      return p;
    }
    if (sig !== this.sent && now >= this.sendAt) {
      this.sent = sig;
      this.sendAt = now + DRIVE_SEND_MS;
      this.d.net().yDrv(p.x, p.y, p.f, p.o);
    }
    return p;
  }

  /** 12/10 연안 운전인데 칸 자리 그대로 ([연안 출항]만 누르고 아직 안 움직임) */
  private parked(b: Boat, p: { x: number; y: number; f: 1 | -1; o?: 1 | -1 }): boolean {
    return b.e.sl?.m === "coast" && !p.o && p.f === b.home.f && Math.abs(p.x - b.home.x) < 0.5 && Math.abs(p.y - b.home.y) < 0.5;
  }

  /** 12/10 같은 바다: 그 배와 같은 바다에서 운전 중인 다른 배들 */
  private seaMates(b: Boat): Boat[] {
    const m = b.e.sl?.m;
    const open = inOpenSea(b.still.x, b.still.y);
    // 12/10 연안 귀항 자동 항해 중인 배도 같은 바다 배
    return [...this.boats.values()].filter((o) => o !== b && (o.e.sl?.ph === "sail" || (o.e.sl?.ph === "return" && o.e.sl.nv === true)) && o.e.sl.m === m && inOpenSea(o.still.x, o.still.y) === open);
  }

  /** 12/10 같은 바다: 배끼리 부딪힘 (서버 yBump — 두 배 끝자리). 물보라·「쿵」은 같은 바다에서 가까울 때, 흔들림은 부딪힌 배 선장 화면만 아주 약하게 */
  private onBump(m: { p: ([string, number, number, 1 | -1] | [string, number, number, 1 | -1, 1 | -1])[]; ms: number; k: number; x: number; y: number }): void {
    const now = this.d.scene.time.now;
    const drive = this.drivingId();
    let mineHit = false;
    for (const [id, x, y, f, o] of m.p) {
      const b = this.boats.get(id);
      if (!b) continue;
      const to: YachtPose = o === 1 || o === -1 ? { x, y, f, o } : { x, y, f };
      // 다른 사람이 모는 배는 조금 늦게(INTERP_MS) 그리고 있어서 닿기 전에 튕겨 보인다 → 마지막으로 받은 자리(닿은 곳에 가장 가까움)까지 먼저 빨리 붙였다가 튕긴다
      const hit = id === drive ? { ...b.still } : { ...(b.buf.at(-1)?.p ?? b.still) };
      b.bump = { from: { ...b.still }, hit, to, t0: now, ms: Math.max(1, m.ms) };
      b.buf = [];
      if (id === drive) {
        mineHit = true;
        if (this.motion) {
          this.motion.vx = this.motion.vy = 0;
        }
      }
      if (this.d.aboard()?.id === id) mineHit = true;
    }
    const me = this.d.me();
    const same = inOpenSea(me.x, me.y) === inOpenSea(m.x, m.y);
    const dist = Math.hypot(m.x - me.x, (m.y - me.y) * 1.4);
    if (!same || dist > 900) return;
    const near = Math.max(0, 1 - dist / 900);
    if (!this.d.reduced) {
      this.d.splash(m.x, m.y);
      if (m.k > 0.45) this.d.splash(m.x + (Math.random() - 0.5) * 16, m.y - 2);
    }
    // 「쿵」 (yachtSound hullBump — 셀수록 낮고 크게)
    this.snd.hullBump((mineHit ? 1 : 0.35 + 0.5 * near) * (0.55 + 0.45 * m.k), m.k);
    // 화면 흔들림: 부딪힌 배의 선장만, 아주 약하게 (움직임 줄이기면 없음)
    if (drive && m.p.some((q) => q[0] === drive) && !this.d.reduced) this.d.scene.cameras.main.shake(140 + 120 * m.k, 0.0015 + 0.002 * m.k);
  }

  /** 튕겨 미끄러지는 한 걸음 (끝나면 끝자리에 멈춘다 — 내가 모는 배는 운전 상태도 끝자리로) */
  private bumpStep(b: Boat, mine: boolean, st: number): YachtPose {
    const k = b.bump!;
    const u = (this.d.scene.time.now - k.t0) / k.ms;
    // 처음 BUMP_HIT 몫은 닿은 자리로 붙고, 나머지는 끝자리로 감속하며 미끄러진다
    const [a, c, e] = u < BUMP_HIT ? [k.from, k.hit, Math.max(0, u) / BUMP_HIT] : [k.hit, k.to, yachtBumpEase((u - BUMP_HIT) / (1 - BUMP_HIT))];
    const p: YachtPose = { x: a.x + (c.x - a.x) * e, y: a.y + (c.y - a.y) * e, f: k.to.f, ...(k.to.o ? { o: k.to.o } : {}) };
    if (mine) {
      if (!this.motion) this.motion = { x: p.x, y: p.y, vx: 0, vy: 0, f: p.f };
      this.motion.x = p.x;
      this.motion.y = p.y;
      this.motion.vx = this.motion.vy = 0;
      this.motion.f = p.f;
      if (p.o) this.motion.o = p.o;
      else delete this.motion.o;
      // 12/11 내 화면이 정한 튕김(고정물)은 튕기는 동안 자리를 보낸다 (다른 화면도 같이 튕겨 보이게 — 서버는 속도·구역만 본다)
      const now = this.d.scene.time.now;
      if (k.local && (u >= 1 || now >= this.sendAt)) {
        const q = u >= 1 ? k.to : p;
        const sig = `${Math.round(q.x * 10)},${Math.round(q.y * 10)},${q.f},${q.o ?? 0}`;
        if (sig !== this.sent) {
          this.sent = sig;
          this.sendAt = now + DRIVE_SEND_MS;
          this.d.net().yDrv(q.x, q.y, q.f, q.o);
        }
      }
    }
    if (u >= 1) {
      delete b.bump;
      if (!mine) b.buf = [{ t: st, p: k.to }];
    }
    return p;
  }

  /**
   * 12/10 돌기: 보이는 장(step)을 운전 방향 쪽으로 한 장씩 (옆 ↔ 앞·뒤 3장 0.4초 — 앞에서 뒤로는 옆을 거쳐 간다).
   * 좌 ↔ 우는 옆 → 앞(또는 뒤)모습 → 반대 옆으로 0.45초 (보이는 뱃머리 vf — 그림·갑판 사람·낚시 자리가 같이 돈다).
   * 출항·귀항·정박 물길은 옆모습(좌우 바로). 그림이 아직 안 왔으면(처음 한 번 불러 오는 중) 옆모습 그대로
   */
  private turnStep(b: Boat, now: number): void {
    const sl = b.e.sl;
    // 12/10 연안 귀항 자동 항해도 운전처럼 가는 쪽으로 돈다
    const free = sl?.ph === "sail" || (sl?.ph === "return" && sl.nv === true);
    const o = free ? b.pose.o : undefined;
    // 12/10 좌우 돌기: 옆 → 앞(뒤)모습 → 반대 옆 0.45초 (game/sea/yacht/yachtTurnStep). 돌 일이 있을 때만 그림을 묻는다 (처음이면 불러 오기 시작)
    const need = !!o || b.step !== 0 || b.pose.f !== b.vf;
    const ready = !need || !this.d.turnReady || this.d.turnReady(b.e.b);
    yachtTurnTick(b, { target: o ? o * 4 : 0, tf: b.pose.f, free, ready, reduced: this.d.reduced, vy: b.still.y - b.prev.y, now });
  }


  /** 다른 사람이 모는 배: 받은 자리를 조금 늦춰 잇는다 (없으면 표의 자리) */
  private interp(b: Boat, st: number, sl: YachtSailView): YachtPose {
    const buf = b.buf;
    if (!buf.length) return { x: sl.x, y: sl.y, f: sl.f, ...(sl.o ? { o: sl.o } : {}) };
    const t = st - INTERP_MS;
    while (buf.length > 2 && buf[1].t <= t) buf.shift();
    const a = buf[0];
    const c = buf[1];
    if (!c || t <= a.t) return a.p;
    const k = Math.min(1, (t - a.t) / Math.max(1, c.t - a.t));
    const q = k < 0.5 ? a.p : c.p;
    return { x: a.p.x + (c.p.x - a.p.x) * k, y: a.p.y + (c.p.y - a.p.y) * k, f: q.f, ...(q.o ? { o: q.o } : {}) };
  }

  // ── 닻 (departArt ANCHOR_CUES — 쇠사슬이 뱃머리에서 물로 풀려 내려가고 풍덩, 닻을 내린 동안 짧은 쇠사슬이 물에 잠겨 있다) ──

  private readonly ancFx = new Map<string, { down: boolean; at: number; chain: Phaser.GameObjects.Image; splash: Phaser.GameObjects.Image; len: number }>();

  private anchorFx(id: string, b: Boat, now: number): void {
    const sl = b.e.sl!;
    const down = sl.ph === "sail" && sl.anc === true;
    let fx = this.ancFx.get(id);
    if (!fx) {
      if (!down) return;
      const s = this.d.scene;
      // 이미 닻을 내린 채로 보이기 시작한 배(늦게 들어옴)는 연출 없이 다 내린 모습
      fx = { down, at: b.lastPh === "sail" && !b.lastAnc ? now : now - 3_000, chain: s.add.image(0, 0, "__DEFAULT").setOrigin(0.5, 0).setVisible(false), splash: s.add.image(0, 0, "__DEFAULT").setOrigin(0, 0).setVisible(false), len: -1 };
      this.ancFx.set(id, fx);
    }
    if (fx.down !== down) {
      fx.down = down;
      fx.at = now;
    }
    const pay = (ANCHOR_CUES.splash - ANCHOR_CUES.chain) * 1000;
    const t = now - fx.at;
    const FULL = 14;
    // 내릴 때는 0 → FULL (쇠사슬 소리 동안), 올릴 때는 FULL → 0 (0.9초)
    const len = down ? Math.round(FULL * Math.min(1, t / pay)) : Math.round(FULL * Math.max(0, 1 - t / 900));
    const r = yachtHullRect(b.base.g, b.pose);
    const bx = Math.round(b.pose.f > 0 ? r.x + r.w - 12 : r.x + 12);
    // 쇠사슬 위 끝은 뱃머리에 붙어 배와 같이 출렁인다 (물속 끝·물보라는 그대로)
    const top = Math.round(b.pose.y - 9) + (this.d.bobOf?.(b.e.b) ?? 0);
    if (len !== fx.len) {
      fx.len = len;
      if (len > 0) {
        const key = `yacht-anchor-chain-${len}`;
        if (!this.d.scene.textures.exists(key)) this.d.scene.textures.addCanvas(key, anchorChainArt(len).toCanvas());
        fx.chain.setTexture(key);
      }
    }
    fx.chain.setVisible(len > 0).setPosition(bx, top).setDepth(b.pose.y + 1.5);
    // 풍덩 물기둥 (쇠사슬이 물에 닿을 때 6장)
    const f = Math.floor((t - pay) / 150);
    if (down && f >= 0 && f < 6) {
      const hour = this.d.hour();
      const key = `yacht-anchor-splash-${hour}`;
      if (!this.d.scene.textures.exists(key)) this.d.scene.textures.addCanvas(key, anchorSplashArt(hour).toCanvas());
      fx.splash
        .setTexture(key)
        .setCrop(f * ANCHOR_SPLASH_W, 0, ANCHOR_SPLASH_W, ANCHOR_SPLASH_H)
        .setPosition(bx - 12 - f * ANCHOR_SPLASH_W, b.pose.y + 3 - (ANCHOR_SPLASH_H - 4))
        .setDepth(b.pose.y + 1.6)
        .setVisible(true);
    } else fx.splash.setVisible(false);
    if (!down && len === 0) this.dropAnchorFx(id);
  }

  private dropAnchorFx(id: string): void {
    const fx = this.ancFx.get(id);
    if (!fx) return;
    this.ancFx.delete(id);
    if (fx.chain.scene) fx.chain.destroy();
    if (fx.splash.scene) fx.splash.destroy();
  }

  // ── 소리 ──

  private sounds(b: Boat, mine: boolean, t: number): void {
    const sl = b.e.sl!;
    const me = this.d.me();
    const r = yachtHullRect(b.base.g, b.pose);
    const dist = Math.hypot(me.x - (r.x + r.w / 2), me.y - (r.y + r.h / 2));
    const gain = mine ? 1 : Math.max(0, 1 - dist / 420) * 0.7;
    const T = departTable(sl);
    // 12/10 연안 귀항 자동 항해(nv)는 칸에 닿을 때까지 엔진이 돈다 (운전과 같은 소리)
    const nav = sl.ph === "return" && sl.nv === true;
    const running = (sl.ph === "depart" && t >= T.engine) || (sl.ph === "sail" && !sl.anc) || nav || (sl.ph === "return" && t < (sl.s ? RETURN_SHORT_CUES : RETURN_CUES).dock + 0.4);
    if (!mine && gain <= 0.01) return;
    const now = this.d.scene.time.now;
    // 12/10 움직이는 소리 (yachtSound own·peer — 남의 배는 화면 기준 거리 감쇠, 가까운 2척만 · 12/10 A안 같은 바다: 먼바다의 남의 배도 내가 같은 바다에 있으면 같은 규칙)
    const top = yachtTopSpeed(b.e.tier);
    if (mine) this.snd.own({ design: b.e.d, speed: b.speed, top, running, wind: (sl.ph === "sail" && !sl.anc) || nav, prev: b.prev, cur: b.still, now });
    else if (inOpenSea(b.still.x, b.still.y) === inOpenSea(me.x, me.y)) {
      const v = this.d.scene.cameras.main.worldView;
      const seen = r.x < v.right && r.x + r.w > v.left && r.y < v.bottom && r.y + r.h > v.top;
      this.snd.peer({ id: b.e.id, design: b.e.d, speed: b.speed, top, running, gain: yachtPeerGain(dist, seen) });
    }
    // 닻 내리기·올리기 (보이는 사람 모두 — 내 배는 크게)
    const anc = sl.anc === true;
    if (sl.ph === "sail" && anc !== b.lastAnc && b.lastPh === "sail") {
      const bow = this.bowWorld(b);
      if (anc) {
        this.snd.chain(gain);
        this.later(ANCHOR_CUES.splash - ANCHOR_CUES.chain, () => {
          this.snd.plop(gain);
          if (!this.d.reduced) this.d.splash(bow.x, bow.y);
        });
        this.later(ANCHOR_CUES.engineOff - ANCHOR_CUES.chain, () => this.snd.engineOff(gain));
      } else {
        this.snd.chain(gain);
        this.later(0.9, () => this.snd.crank(gain));
      }
    }
    // 12/10 구경꾼: [연안 출항] (칸 자리에서 바로 운전) 시동
    if (!mine && sl.ph === "sail" && b.lastPh === "" && sl.m === "coast" && t < 1.5) this.snd.crank(gain);
    // 구경꾼: 출항 밧줄·시동·뱃고동 (뱃고동은 마리나 전체에 들리게)
    if (!mine && sl.ph === "depart") {
      // 12/11 단계가 막 바뀐 프레임은 처음부터 (0초 신호 — 밧줄 핑·시동 — 도 지나가게)
      const lt = b.lastPh === sl.ph ? b.lastT : -1;
      const pass = (at: number) => at >= 0 && lt < at && t >= at;
      if (pass(T.ropeOff)) this.snd.ropePing(gain);
      if (!sl.fr && pass(T.engine)) this.snd.crank(gain);
      if (pass(T.horn >= 0 ? T.horn : 1.5)) this.snd.horn(this.d.hornOf(b.e.b), Math.max(gain, 0.35));
    }
  }

  /** 뱃머리 물높이 (월드 — 닻 물보라) */
  private bowWorld(b: Boat): { x: number; y: number } {
    const r = yachtHullRect(b.base.g, b.pose);
    return { x: b.pose.f > 0 ? r.x + r.w - 10 : r.x + 10, y: b.pose.y - 2 };
  }

  private later(sec: number, run: () => void): void {
    this.d.scene.time.delayedCall(Math.max(0, sec * 1000), run);
  }

  // ── 내 배 연출 ──

  /** 내 배: 단계가 바뀌면 연출 신호를 깔고, 시각을 지날 때 한 번씩 */
  private myCues(b: Boat, t: number): void {
    const sl = b.e.sl!;
    const own = this.drivingId() === b.e.id;
    if (sl.ph !== b.lastPh) {
      // 12/10 운영자 「바로 출발」: 출항 전 안내는 없다 — 손님에겐 출항했다는 알림만 (내리고 싶으면 칩 [내려 달라고 하기])
      // 연안 빠른 출항·귀항(q)은 연출 없이 물길을 1초 안쪽으로 미끄러진다
      if (sl.ph === "depart") {
        if (sl.q) this.quickCues(b, t);
        else this.departCues(b, t);
        if (!own && !sl.fr) this.d.toast("출항했어요");
      }
      if (sl.ph === "return") {
        if (sl.nv) this.navCues(b, t, own);
        else if (sl.q) this.quickCues(b, t);
        else this.returnCues(b, t);
      }
      // 12/10 운영자 「부둣가에서 연안 출항할 때도 그냥 이동 바로 시작」: [연안 출항]은 칸 자리에서 바로 운전 단계 —
      // 손님에겐 「출항했어요」, 선장에겐 칸에서 몰고 나가라는 안내 · 시동 소리. 낚시는 멈췄다가 몰고 나가 멈추면(닻) 이어서
      if (sl.ph === "sail" && b.lastPh === "" && sl.m === "coast" && t < 3) {
        this.snd.crank();
        this.d.toast(own ? (isTouchUi() ? "출항했어요 · 조이스틱으로 몰아요" : "출항했어요 · 방향키로 칸에서 몰고 나가요") : "출항했어요");
        if (this.d.fishing.spot()) this.pauseFishing(false);
      }
      // 12/10 출항이 끝났거나 귀항 자동 항해를 그만뒀다 → 지금 자리부터 몬다
      if (sl.ph === "sail" && b.lastPh !== "sail") this.motion = null;
      // 12/10 4시간이 지나 저절로 귀항: 알린다. 3차 QA(동접 우선): 직접 [귀항]·선장 끊김 귀항도 같은 규칙 —
      // 자동 낚시를 켜 두었으면(배가 움직여 잠깐 멈춘 것 포함) 정박한 뒤 같은 갑판 자리에서 다시 켠다 (선장·손님 모두)
      if (sl.ph === "return") {
        if (sl.au) this.d.toast(yachtAutoBackText(b.e.d));
        // 12/10 선장 [귀항]은 정박하면 모두 내리니(yOut home) 이어 켜지 않는다 — 4시간 자동 귀항(au)·선장 끊김(cg)만 갑판에서 이어서
        const keep = sl.au === true || sl.cg === true;
        const spot = keep ? (resumeAfterAutoBack(true, this.d.fishing.spot(), bridge.last("forage:auto")?.spot) ?? (this.pausedAuto && this.pausedSpot?.startsWith("f_y") ? this.pausedSpot : null)) : null;
        this.backResume = spot ? { id: b.e.id, spot } : null;
      }
      // 출항·귀항 중엔 낚시 못 함
      if (sl.ph !== "sail" && this.d.fishing.spot()) this.pauseFishing(false);
    }
    this.backNotice(b, own);
    // 12/10 항해 중 선장이 나갔다 → 손님에게 「선장님이 떠나서 배가 마리나로 돌아가요」 (한 번)
    if (sl.cg && this.cgSaid !== b.e.id) {
      this.cgSaid = b.e.id;
      this.helm = false;
      this.d.toast(YACHT_CAPTAIN_GONE_NAV);
    }
    // 닻 (12/10 저절로): 몰기 시작해 올라가면 낚시를 잠깐 멈추고, 다시 멈춰 내려가면 자동 낚시였던 사람은 묻지 않고 이어서
    const anc = sl.anc === true;
    // 12/10 3차 QA: [연안으로]·[먼바다로]로 바다를 옮겨 닻을 내린 채 도착하면 닻이 바뀌지 않아 손님 자동 낚시가 멈춘 채로 남던 것 — 도착한 그 순간 이어서
    // (도착한 첫 프레임엔 갑판 사람 자리가 아직 새 바다로 덜 옮겨져 있어 잠깐씩 몇 번 다시 본다)
    if (sl.ph === "sail" && b.lastPh !== "sail" && anc && this.pausedSpot && this.pausedAuto) this.resumeSoon(b.e.id, this.pausedSpot, 8);
    if (sl.ph === "sail" && b.lastPh === "sail" && anc !== b.lastAnc) {
      if (!anc && this.d.fishing.spot()) this.pauseFishing(true);
      if (anc && this.pausedSpot) {
        const spot = this.pausedSpot;
        // 12/10 운영자 「멈추면 바로 이어서」: 닻이 내려가는 그 순간 이어서 (쇠사슬 연출을 기다리지 않는다).
        // 3차 QA: 그 순간 갑판 사람 자리가 아직 덜 옮겨졌으면(바다를 막 옮김 등) 잠깐씩 몇 번 더 본다
        if (this.pausedAuto && !this.d.fishing.resume(spot)) this.resumeSoon(b.e.id, spot, 8);
        else {
          this.pausedSpot = null;
          this.pausedAuto = false;
        }
      }
    }
    if (this.cueOf !== `${b.e.id}:${sl.ph}:${sl.t0}`) return;
    for (const c of this.cues) if (this.cueT < c.at && t >= c.at) c.run();
    this.cueT = t;
  }

  /** 12/10 귀항 5분 전 알림 (한 번 — 칩은 금색으로 깜빡인다) · 선장 [좀 더 머물기]가 받아지면 알림 */
  private backNotice(b: Boat, own: boolean): void {
    const sl = b.e.sl!;
    // 12/10 QA: 출항·귀항 단계에서 지난 항해 기록을 지운다 — 남겨 두면 다음 출항의 새 마감(dl)이 더 늦어서 [좀 더 머물기]를 안 눌렀는데도 「4시간 더 머물러요」가 떴다
    if (sl.ph !== "sail") this.lastDl = null;
    if (sl.ph !== "sail" || sl.dl === undefined) return;
    if (own && this.lastDl?.id === b.e.id && sl.dl > this.lastDl.dl) this.d.toast(yachtStayDoneText(b.e.d));
    this.lastDl = { id: b.e.id, dl: sl.dl };
    const key = `${b.e.id}:${sl.wa}`;
    if (this.soonKey === key || !yachtBackSoon(sl, this.d.net().serverNow())) return;
    this.soonKey = key;
    this.d.toast(own ? (isTouchUi() ? `5분 뒤 귀항 · 칩 [${YACHT_STAY_BTN}]` : `${YACHT_BACK_SOON_CAPTAIN}. 칩이나 아래 [${YACHT_STAY_BTN}]를 누를 수 있어요.`) : `${YACHT_BACK_SOON_GUEST}.`);
  }

  private pauseFishing(toast: boolean): void {
    const spot = this.d.fishing.spot();
    if (!spot) return;
    this.pausedSpot = spot;
    this.pausedAuto = bridge.last("forage:auto")?.spot === spot;
    this.d.fishing.pause();
    if (toast) this.d.toast(this.pausedAuto ? anchorUpText() : "배가 움직여서 낚시를 멈췄어요.");
  }

  /** 12/10 연안 귀항 자동 항해 시작: 엔진 소리 · 알림 (선장 — 직접 몰 수 있다는 것까지, 손님 — 마리나로 돌아간다) */
  private navCues(b: Boat, t: number, own: boolean): void {
    this.startCues(b, t, [{ at: 0, run: () => this.snd.crank() }]);
    if (b.e.sl?.cg || b.e.sl?.au) return;
    this.d.toast(own ? (isTouchUi() ? "귀항 중 · 조이스틱으로 직접 몰기" : "마리나로 돌아가요 · 방향키를 움직이면 직접 몰아요") : "마리나로 돌아가요");
  }

  /** 12/10 빠른 출항·귀항 (연안): 시동 소리만 (배는 마리나 물길을 따라 미끄러진다 — 그동안 조작은 막힌다) */
  private quickCues(b: Boat, t: number): void {
    this.startCues(b, t, [{ at: 0, run: () => this.snd.crank() }]);
  }

  /** 출항 연출 (내 배 — 배 시간표 sl.s, 고를 수 있는 장면은 내가 그날 처음인지로) */
  private departCues(b: Boat, t: number): void {
    const sl = b.e.sl!;
    const firstMe = !seenToday("depart");
    // 12/11 바다에서 바로 다른 바다로(fr)는 따로 된 짧은 표 (이미 달리는 배 — 밧줄·시동 없음)
    const T = departTable(sl);
    const FULL = departTable({ fr: sl.fr });
    const fit = (full: number) => (full < 0 ? -1 : T === FULL ? full : (full * T.end) / FULL.end);
    const opt = (k: "gather" | "waveAt" | "horn") => (T[k] >= 0 ? T[k] : firstMe ? fit(FULL[k]) : -1);
    const horn = this.d.hornOf(b.e.b);
    const cues: Cue[] = [
      { at: T.ropeOff, run: () => this.snd.ropePing() },
      { at: sl.fr ? -1 : T.engine, run: () => this.snd.crank() },
      { at: T.gulls, run: () => this.snd.gull(0.6) },
      { at: T.spray[0], run: () => this.snd.spray() },
      {
        at: T.mapCard,
        run: () => {
          const open = sl.m === "open";
          this.card.show(open ? "먼바다" : "달물결 앞바다", open ? "달물결 앞바다 너머" : "연안 항해", open ? "openSea" : "harbor", { short: !!sl.s, concept: this.d.concept() });
        },
      },
    ];
    const h = opt("horn");
    if (h >= 0) cues.push({ at: h, run: () => this.snd.horn(horn) });
    const w = opt("waveAt");
    if (w >= 0 && this.drivingId() !== b.e.id) cues.push({ at: w, run: () => this.d.wave() });
    this.startCues(b, t, cues);
    // 물보라 전환 (지금 시각부터 — 늦게 들어왔으면 남은 만큼)
    const left = T.spray.map((v) => v - Math.max(0, t)) as unknown as [number, number, number, number];
    if (left[1] > 0.05)
      this.spray.play(left, {
        hour: this.d.hour(),
        concept: this.d.concept(),
        zoom: this.d.zoom(),
        onCovered: () => {
          if (sl.m !== "open") return;
          // 먼바다 맵 바꾸기 훅 (먼바다 맵 작업 — 없으면 연안 항해로 이어진다)
          if (!openSeaEnter({ id: b.e.id, b: b.e.b, own: this.drivingId() === b.e.id, scene: this.d.scene })) this.later(0.6, () => this.d.toast("먼바다는 곧 열려요. 오늘은 앞바다를 달려요."));
        },
      });
  }

  /** 귀항 연출 (물보라 → 칸 앞 → 뒤로 들어와 닿음 → 밧줄) */
  private returnCues(b: Boat, t: number): void {
    const sl = b.e.sl!;
    seenToday("return");
    const T = sl.s ? RETURN_SHORT_CUES : RETURN_CUES;
    this.startCues(b, t, [
      { at: T.spray[0], run: () => this.snd.spray() },
      { at: T.mapCard, run: () => this.card.show("달물결 포구", "마리나", "harbor", { short: !!sl.s, concept: this.d.concept() }) },
      { at: T.dock, run: () => this.snd.bump() },
      { at: T.rope, run: () => this.snd.throwRope() },
      { at: T.tie, run: () => this.snd.ropePing() },
      { at: T.end - 0.3, run: () => this.snd.engineOff() },
    ]);
    const left = T.spray.map((v) => v - Math.max(0, t)) as unknown as [number, number, number, number];
    if (left[1] > 0.05) this.spray.play(left, { hour: this.d.hour(), concept: this.d.concept(), zoom: this.d.zoom() });
    this.helm = false;
  }

  private startCues(b: Boat, t: number, cues: Cue[]): void {
    this.cueOf = `${b.e.id}:${b.e.sl!.ph}:${b.e.sl!.t0}`;
    this.cues = cues.filter((c) => c.at >= 0);
    // 12/11 막 시작한 연출이면(누른 그 프레임 · 손님은 편도만큼 늦게) 0초 신호도 울린다
    this.cueT = (t < 0.3 ? Math.min(t, 0) : t) - 0.001;
  }

  /** 선장이 떠나 배가 돌아왔다 (손님 화면 — yOut captain): 펑 → 알림 → 물보라가 덮이면 부잔교로 → 카드. warp = 덮였을 때 옮기기 */
  captainGone(warp: () => void, id?: string): void {
    // 물보라가 덮일 때까지 배를 그 자리에 (멈춘 채) — 덮이면 손님을 부잔교로 옮기고 배는 칸으로
    const held = id ? this.boats.get(id) : undefined;
    if (held && held.e.sl) {
      this.holdId = id!;
      held.e = { ...held.e, sl: { ...held.e.sl, ph: "sail", anc: true, x: held.still.x, y: held.still.y, f: held.still.f } };
      held.buf = [];
    }
    const done = warp;
    warp = () => {
      done();
      const hid = this.holdId;
      this.holdId = null;
      if (hid && !bridge.last("yacht:roster")?.b.some((e) => e.id === hid && e.sl)) {
        const b = this.boats.get(hid);
        if (b) this.ended(hid, b);
      }
    };
    const C = CAPTAIN_GONE_CUES;
    const s0 = C.spray[0];
    this.snd.poof();
    this.later(0.1, () => this.snd.ding());
    this.d.toast(YACHT_CAPTAIN_GONE);
    this.helm = false;
    this.pausedSpot = null;
    const times = C.spray.map((v) => v - s0) as unknown as [number, number, number, number];
    this.snd.spray();
    this.spray.play(times, { hour: this.d.hour(), concept: this.d.concept(), zoom: this.d.zoom(), onCovered: warp });
    this.later(C.mapCard - s0, () => this.card.show("달물결 포구", "마리나", "harbor", { short: true, concept: this.d.concept() }));
  }

  /** 지금 물보라가 화면을 덮고 있는지 (덮인 동안은 순간이동해도 티가 안 난다) */
  get wiping(): boolean {
    return this.spray.active;
  }

  // ── 칩·폰 단추 ──

  /** 칩에 덧붙일 항해 상태 (SeaYachtDeck publish가 섞는다) */
  chipExtra(id: string, berth: number): Pick<import("../../bridge").YachtChipState, "ph" | "mode" | "anc" | "helm" | "nearHelm" | "fishing" | "ground" | "soon" | "nav" | "cg"> {
    const sl = this.viewOf(id);
    return {
      ...(sl ? { ph: sl.ph, mode: sl.m, anc: this.ancOf(id) } : {}),
      ...(sl?.ph === "return" && sl.nv ? { nav: true } : {}),
      ...(sl?.cg ? { cg: true } : {}),
      ...(yachtBackSoon(sl, this.d.net().serverNow()) ? { soon: true } : {}),
      helm: this.helm,
      nearHelm: this.nearHelm(),
      fishing: this.d.fishers(berth),
      ...(this.d.ground?.() ? { ground: this.d.ground() } : {}),
    };
  }

  private publishHelm(): void {
    const own = this.d.aboard()?.own && this.boats.has(this.d.aboard()!.id);
    // 3차 QA: 출항·귀항(연출·자동 항해) 중 폰 [상호작용]이 「일어나기」로 보이던 것 — 그동안은 지금 하는 일 이름 (키 자리 낚시 중일 때만 「일어나기」)
    const ph = own && this.helm ? this.myBoat()?.e.sl?.ph : undefined;
    const busy = ph === "depart" || ph === "warn" ? "출항 중" : ph === "return" ? "귀항 중" : undefined;
    const st = { near: !!own && !this.helm && this.nearHelm(), on: !!own && this.helm, ...(busy ? { busy } : {}) };
    const sig = `${st.near}${st.on}${busy ?? ""}`;
    if (sig === this.helmSig) return;
    this.helmSig = sig;
    bridge.emit("yacht:helm", st);
  }

  /** 칩 상태가 바뀌었는지 (SeaYachtDeck이 다시 알리게) */
  chipChanged(): boolean {
    const b = this.myBoat();
    const sig = b ? `${b.e.sl?.ph}${b.e.sl?.nv ?? ""}${b.e.sl?.cg ?? ""}${this.ancOf(b.e.id)}${this.helm}${this.nearHelm()}${this.d.fishers(b.e.b)}${this.d.ground?.() ?? ""}${yachtBackSoon(b.e.sl, this.d.net().serverNow())}` : "";
    if (sig === this.chipSig) return false;
    this.chipSig = sig;
    return true;
  }

  /** 출항 속도 (시험용) */
  static departSpeed(short: boolean, t: number): number {
    return yachtDepartSpeed(short, t);
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.snd.destroy();
    this.spray.destroy();
    this.card.destroy();
    for (const id of [...this.ancFx.keys()]) this.dropAnchorFx(id);
    this.boats.clear();
    bridge.emit("yacht:helm", { near: false, on: false });
    bridge.emit("yacht:acts", null);
  }
}
