import * as Phaser from "phaser";
import { DIR, isCookKitchenItem, STATE, type DirId, type Sid } from "@tomb/protocol";
import { bgm } from "@/components/bgm/engine";
import { CAMP_FLOOR, CAMP_WALL, campOnlyBlock, DEFAULT_FLOOR, DEFAULT_WALL, DEFAULT_WINDOW, FURNITURE, furnitureById, houseShape, isFixtureId, type HouseShape } from "@/lib/housing/catalog";
import { CX_ACT, cxLit, cxToggleVariant } from "@/lib/housing/campExclusive";
import { cxAnimIndex, cxDetour, cxEnterAt, cxEnterBlocked, cxEnterDepth, cxEnterSeg, cxWalkRoute, type CxEnterStep, type CxSeat } from "@/lib/housing/campExclusive/types";
import { CX_HELD, CX_HELD_POSE, CX_WINDOW_OVER } from "./campExclusive";
import { cxCoverName } from "./campExclusive/types";
import type { LieCover } from "../sprites/indoorPose";
import { handAnchor } from "../sprites/avatar";
import { housingApi } from "@/lib/housing/client";
import { buildOccupancy, findFreeSpot, footprint, gateTiles, liftWindowSkins, newUid, nextRotation, SPIN_R0, spinDir, windowOf } from "@/lib/housing/layout";
import { GROW_MS, plantStage, type PlantState } from "@/lib/housing/plants";
import { roomPlan, type RoomPlan } from "@/lib/housing/rooms";
import { placedSig } from "@/lib/housing/states";
import type { HouseLayout, Placed, PublicHouse } from "@/lib/housing/types";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { bridge } from "../bridge";
import { DEPTH } from "../config";
import { Player, type SeatRequester } from "../entities/Player";
import { INDOOR_FRONT } from "../entities/RemoteAvatar";
import { SAY_MS } from "../entities/SpeechBubble";
import type { InputHub } from "../input/InputHub";
import { interactLabel, isTouchUi, keyJosa, keyName } from "../input/keyHint";
import type { KeyAction } from "../input/Keyboard";
import { SPOT_TAKEN_HINT, SPOT_TAKEN_TOAST } from "../logic/spots";
import { besideFriend, findFollowed, FRIEND_ARRIVED, followDeadline } from "../logic/friendSpot";
import { standUpSpot } from "../logic/standUp";
import { emoSlotOfKey } from "../logic/emoBoard";
import { atExitDoor, type DoorGap } from "../logic/doorExit";
import { setDoorHint } from "../logic/doorHint";
import { DEADZONE_ENTER, type MoveInput } from "../logic/movement";
import { CookWalker } from "../world/CookWalker";
import { COOK_NO_KITCHEN_MSG, COOK_NOT_MY_HOUSE_MSG, COOK_RURAL_MSG, type CookGoSpot } from "../world/cookGo";
import { RoomPresence } from "../net/RoomPresence";
import type { NetPose } from "../net/sendThrottle";
import type { EmoteIcon } from "../sprites/emotes";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { Atmosphere } from "../world/Atmosphere";
import { Lighting, playerLightRadius } from "../world/Lighting";
import type { LightSpot } from "../world/WorldMap";
import { lightOffset } from "./art";
import { APT_WALL_GLOW } from "./aptSkinArt";
import { animFrames, artUp, DOG_BREATH_FRAMES, drawsTurned, floorGrid, furnitureGrid, hasNightArt, itemVariant, noFootShadow, sconceGrid, usesNightVariant, wallCapColor, wallFaceColor, WALL_H, wallGrid, windowGrid, WINDOW_H, WINDOW_W, yardGrid, zzzGrid } from "./art";
import { FIXTURE_LOCKED, type HouseEditState, type HouseTool } from "./events";
import { wornRingGrid } from "./seaFurnitureArt";
import { HouseSfx, hearGain, type HouseSound } from "./houseSfx";
import { HouseZoom } from "./houseZoom";
import {
  BOOK_LINES,
  BUSH_FINDS,
  clockText,
  DRINKS,
  FRAME_LINES,
  PRAY_LINES,
  RING_WEAR_MS,
  SHELL_LINE,
  SURF_LINES,
  WHEEL_LINES,
  houseSpots,
  houseTargets,
  itemDepthY,
  NEAR as USE_NEAR,
  pickTarget,
  PIANO_NOTES,
  rectDist,
  pickPondSeat,
  pondSeats,
  rugSeat,
  type PondSeat,
  RADIO_CHANNELS,
  SNACK_NAMES,
  SNACKS,
  TWINKLE,
  USE_LABEL,
  type HouseSpot,
  type HouseTarget,
  type PondSide,
  type StandSpot,
  type UseKind,
} from "./interact";
import { SEASON_FX, SEASON_LIGHTS, seasonLightLabel, type SeasonFx } from "./seasonUse";
import { BREED_PET_P1_MS, BREED_PET_P2_MS, isBreedFurniture, isCatFurniture } from "./breedFurnitureArt";
import { CAMP_GLINT, CAMP_WINDOW_STYLE } from "./campFurnitureArt";
import { AQ_FRAME_MS, AQ_FRAMES } from "./aquariumArt";
import { isAqId } from "@/lib/deep/aquaCatalog";
import { installPetSolid } from "../world/petSolid";

// 개인 집(하우징) 씬 — 3번 집 안 개편. 방문자끼리 같은 방(room "house:{id}")으로 서로 보이고 들린다.
//  - 집 안: 안쪽 벽(벽지·몰딩·걸레받이·창문·벽등) + 옆벽 + 앞벽(현관문) + 바닥 스킨. 넓은 터·대저택은 칸막이 벽으로 방이 나뉜다(lib/housing/rooms.ts).
//  - 낮에는 창으로 햇빛이 들고, 밤에는 창밖이 어두워지고 벽등·방 조명이 켜진다 (Atmosphere glow 기준).
//  - 가구 쓰기(game/housing/interact.ts): 앉기·눕기·읽기·욕조는 1인 자리(방 서버 좌석, 한 자리 한 명),
//    피아노 음·라디오·벽난로·스탠드·냉장고·고양이·커피·자판기·풍경·시계·화분·창문은 use 이벤트로 방 사람들에게 알린다.
//  - 아래 문 밖에서 시작하고, 문 밖으로 걸어 내려가면 월드(분양 사무소 앞)로 돌아간다.
//  - 주인은 편집 모드에서 물건을 끌어 옮기고(마우스·터치), 방향키로 한 칸씩 옮기고, R 돌리기(4방향·turn 가구)·뒤집기(나머지), Delete 치우기.
//    편집 결과는 house:state로 UI에 알리고, 저장은 UI가 API로 한다 (저장되면 house:data로 다시 받는다).

/** 따라 들어온 뒤 친구가 방에 보이기를 기다리는 시간 (방 접속·친구 목록 받기 포함) */
const FOLLOW_WAIT_MS = 12_000;

export type HouseSceneData = {
  house: PublicHouse;
  mine: boolean;
  atlas: GlyphAtlas;
  input: InputHub;
  color: string;
  name: string;
  look: readonly string[];
  /** 내 몸 모양 (AVATAR_BODIES id). 없으면 hood */
  body?: string;
  reduced: boolean;
  /** 편집 모드로 시작 (저장 뒤 다시 그릴 때 유지) */
  editing?: boolean;
  onExit(): void;
};

const T = 16;
/** 바깥 여백(칸): 좌우 2칸(옆벽 포함), 위쪽은 안쪽 벽(WALL_H) + 이름표 자리, 아래는 앞벽 + 문 밖 길 3칸 */
const SIDE = 2;
const TOP_PX = WALL_H + 26;
const BELOW = 3;
/** 옆벽·앞벽 두께 (px) */
const WALL_T = 8;
/** 칸막이 벽: 두께·높이 (px) */
const PART_W = 6;
const PART_H = 26;
/** 앞벽 높이 (윗면 + 바깥 면) */
const FRONT_H = 14;
const NO_SEATS: SeatRequester = { sit: () => undefined, stand: () => undefined };
/** 11/27 켜기·끄기 상태 저장: 마지막으로 바꾸고 이만큼(ms) 조용하면 보낸다 */
const STATE_SAVE_IDLE = 400;
/** 11/19 시즌 가구를 쓸 때 이모티콘을 띄워 두는 시간 (그다음 한마디 말풍선) */
const SEASON_EMOTE_MS = 800;
/** 11/16 집 안 해먹에 누운 사람 depth: 해먹 가구 그림(아래 끝 = 칸 아래 끝)보다 앞 (interact seaHammockSpot 앵커 기준) */
const hammockDepth = (s: HouseSpot) => s.y + (s.tilt ? 32 : 7);
const ZOOM_MIN = 1.5;
const NEAR_SIGN = 22;
/** 밤 판정 (Atmosphere glow: 낮 0.1 … 밤 1) */
const NIGHT_GLOW = 0.55;

/** 받침에 맞춰 을/를 (사과를·삼각김밥을) */
const objectWord = (w: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return w + (c >= 0 && c < 11172 && c % 28 !== 0 ? "을" : "를");
};

/** 피아노 앞에 앉아 있을 때 안내 (터치는 숫자 키가 없어 [상호작용]으로 한 음씩) */
const pianoPrompt = (touch: boolean) => (touch ? "연주하기 · 움직이면 일어나기" : "1~8 건반 · E 연주 · 움직이면 일어나기");

/** 화면에 뜰 수 있는 안내 문구 전부 (비트맵 글꼴에 미리 글자를 올린다). 데스크톱·터치 문구 둘 다 */
const allPrompts = () =>
  [...Object.values(USE_LABEL), ...Object.values(SPOT_TAKEN_HINT), "벽난로 불 끄기", "스탠드 끄기", "창문 닫기", pianoPrompt(false), pianoPrompt(true), "E · 일어나기", "E · 나가기", "TV 켜기", "TV 끄기", ...FURNITURE.filter((f) => f.fixture).map((f) => f.use ?? "")].join("");

type ItemView = { p: Placed; img: Phaser.GameObjects.Image; variant: string };
type Using = { spot: HouseSpot; pre: { x: number; y: number }; at: number; next: number; note: number };
type Glow = { img: Phaser.GameObjects.Image; x: number; y: number; r: number; color: number; on: () => boolean; flicker?: boolean; /** 12/12 벽에 붙은 빛(r 0)의 반지름 px (없으면 벽등 크기) — 무드 간접등 벽 */ size?: number; /** 12/12 가로로 늘인 배율 (간접등 띠) */ wide?: number };

export class HouseScene extends Phaser.Scene {
  private data0!: HouseSceneData;
  /** 방 크기·가구 수 (마을·포구 = 터 크기, 11/26 캠핑장 = 종류·넓히기·앞마당 단계 — catalog houseShape) */
  private tier!: HouseShape;
  private plan!: RoomPlan;
  private ox = 0;
  private oy = 0;
  private W = 0;
  private H = 0;
  private player!: Player;
  private atmos!: Atmosphere;
  private lighting!: Lighting;
  private playerGlow!: Phaser.GameObjects.Image;
  private ground: Phaser.GameObjects.Image | null = null;
  private walls: Phaser.GameObjects.GameObject[] = [];
  private wallBodies!: Phaser.Physics.Arcade.StaticGroup;
  private itemBodies!: Phaser.Physics.Arcade.StaticGroup;
  private views = new Map<string, ItemView>();
  private glowSpots: { x: number; y: number; r: number; color: number }[] = [];
  private grid!: Phaser.GameObjects.Graphics;
  private sel!: Phaser.GameObjects.Graphics;
  private shadows!: Phaser.GameObjects.Graphics;
  private rugShadows!: Phaser.GameObjects.Graphics;
  private sunPools!: Phaser.GameObjects.Graphics;
  private prompt!: Phaser.GameObjects.BitmapText;
  private usePrompt!: Phaser.GameObjects.BitmapText;
  /** 11/19 가구를 쓴 직후 그 가구의 E 안내를 잠깐 숨긴다 (머리 위 한마디 말풍선과 겹쳐 읽히지 않게) */
  private promptQuiet: { u: string; until: number } | null = null;
  /** 현관 문 칸 (앞벽의 빈 두 칸, 문턱 = 앞벽 아래) — 문 앞에서 E로 나간다 (logic/doorExit) */
  private exitGap: DoorGap = { x0: 0, x1: 0, y: 0 };
  private titleLabel!: Phaser.GameObjects.BitmapText;
  private sign = { x: 0, y: 0 };
  private readonly move: MoveInput = { ax: 0, ay: 0, run: false };
  /** 같은 방(이 집) 사람들 */
  private presence: RoomPresence | null = null;
  private readonly pose: NetPose = { x: 0, y: 0, state: 0, dir: 0 };
  private presenceAt = 0;
  private presenceKey = "";
  /** 친구한테 가기로 따라 들어왔다: 이 이름의 친구가 방에 보이면 그 옆으로 옮긴다 (until = 기다리는 끝 시각) */
  private follow: { name: string; until: number } | null = null;
  private readonly view = new Phaser.Geom.Rectangle();
  private exiting = false;
  /** 12/11 요리 바로 가기: 미리 고르기 창 [만들기] → 내 집 부엌 가구 앞까지 걷기 (game/world/CookWalker) */
  private cookWalk: CookWalker | null = null;

  // ── 3번 가구 쓰기 ──
  private sfx!: HouseSfx;
  private spots: HouseSpot[] = [];
  private targets: HouseTarget[] = [];
  /** 배치 id(또는 "w0"…) → 쓰는 방식 (다른 사람의 use 이벤트를 풀 때) */
  private useByU = new Map<string, UseKind>();
  private target: HouseTarget | null = null;
  private using: Using | null = null;
  /** 켜고 끄는 가구·창문 상태 (u → 값). 방 사람들과 use 이벤트로 맞춘다 */
  private toggles = new Map<string, number>();
  /** 방 입장 뒤 내가 바꿨거나 중계로 받은 u (늦게 온 저장값이 덮어쓰지 않게) */
  private stateTouched = new Set<string>();
  /** 저장 대기 중인 상태 (u → 값). 연타는 모아서 한 번에 보낸다 */
  private statePending = new Map<string, number>();
  private stateTimer: ReturnType<typeof setTimeout> | null = null;
  /** 냉장고 문이 열려 있는 동안 (u → 닫힐 시각) */
  private openUntil = new Map<string, number>();
  private plants: Record<string, PlantState> = {};
  private plantClock = 0;
  private windows: { img: Phaser.GameObjects.Image; key: string }[] = [];
  private sconces: { img: Phaser.GameObjects.Image; on: boolean }[] = [];
  private glows: Glow[] = [];
  private night = false;
  private nextAmbient = 0;
  private flameAt = 0;
  private flameFrame = 0;
  /** 연못 잔물결 장면 (동작 줄이기면 0에 멈춘다) */
  private pondAt = 0;
  private pondFrame = 0;
  /** 12/5 심해 수족관 헤엄 장면 (AQ_FRAMES장을 AQ_FRAME_MS마다) */
  private aqAt = 0;
  private aqFrame = 0;
  /** 잠자는 강아지 숨 장면·가끔 떠오르는 z (동작 줄이기면 멈춘다) */
  private dogAt = 0;
  private dogFrame = 0;
  private dogZAt = 0;
  /** 11/19 품종 펫 가구가 가끔 하품하는 다음 시각 */
  private napYawnAt = 0;
  /** 밤에 달빛이 비치는 연못 자리 */
  private pondSpots: { x: number; y: number; r: number }[] = [];
  /** 잠깐 바뀌는 그림 (끄적인 화이트보드·눌린 오리·흔들리는 덤불…): u → 변형·끝나는 시각 */
  private flash = new Map<string, { v: string; until: number }>();
  /** 연못가 자리 (연못 u별 네 물가) — 배치가 바뀔 때 다시 계산 */
  private pondSeatList: (PondSeat & { u: string })[] = [];
  /** 내가 앉은 연못가 (앉아 있는 동안 연못 몸통과 부딪히지 않는다) */
  private pondSit: (PondSeat & { u: string }) | null = null;
  /** 연못가에 앉은 사람(나 "me"·다른 사람 sid) → 물에 잠긴 발끝을 덮는 물빛 조각 */
  private pondFeet = new Map<string, Phaser.GameObjects.Graphics>();
  /** 디딤돌 칸 (밟으면 발소리) */
  private stoneTiles = new Set<number>();
  private stepAt = 0;
  /** 다른 사람 자판·거품 소리 타이머 (sid → 다음 시각) */
  private remoteTick = new Map<Sid, number>();
  private varTick = 0;

  // ── 편집 ──
  private editing = false;
  private work: HouseLayout = { items: [], floor: "", wall: "" };
  private baseline = "";
  private selected: string | null = null;
  /** 상점에서 "놓아 보기"로 얹은 물건의 배치 id (가방에 없는 물건: 반투명, 저장·점수에서 빠진다) */
  private trialU: string | null = null;
  private drag: { u: string; offX: number; offY: number; from: { x: number; y: number }; to: { x: number; y: number } } | null = null;
  private pan: { sx: number; sy: number; cx: number; cy: number } | null = null;
  /** 마우스 휠·두 손가락 확대·축소 (마을과 같은 규칙·한계) */
  private zoomer: HouseZoom | null = null;
  private unsubs: (() => void)[] = [];

  constructor() {
    super("house");
  }

  init(data: HouseSceneData): void {
    this.data0 = data;
    this.tier = houseShape(data.house);
    this.plan = roomPlan(this.tier);
    this.exiting = false;
    this.editing = false;
    this.selected = null;
    this.trialU = null;
    this.drag = null;
    this.pan = null;
    this.views = new Map();
    this.pondSpots = [];
    this.flash = new Map();
    this.stoneTiles = new Set();
    this.pondSeatList = [];
    this.pondSit = null;
    this.pondFeet = new Map();
    this.walls = [];
    this.ground = null;
    this.glowSpots = [];
    this.unsubs = [];
    this.using = null;
    this.target = null;
    this.toggles = new Map();
    this.stateTouched = new Set();
    this.statePending = new Map();
    this.stateTimer = null;
    this.openUntil = new Map();
    this.plants = {};
    this.windows = [];
    this.sconces = [];
    this.glows = [];
    this.remoteTick = new Map();
    this.follow = null;
    this.promptQuiet = null;
    this.work = sceneLayout(data.house.layout);
    this.baseline = JSON.stringify(this.work);
  }

  create(): void {
    const { atlas, house } = this.data0;
    const t = this.tier;
    this.cameras.main.setBackgroundColor("#10120e");
    this.ox = SIDE * T;
    this.oy = TOP_PX;
    this.W = (t.w + SIDE * 2) * T;
    this.H = this.oy + t.h * T + FRONT_H + BELOW * T;

    this.wallBodies = this.physics.add.staticGroup();
    this.itemBodies = this.physics.add.staticGroup();
    this.rugShadows = this.add.graphics().setDepth(DEPTH.decal - 1);
    this.shadows = this.add.graphics().setDepth(DEPTH.decal + 20_000);
    this.sunPools = this.add.graphics().setDepth(DEPTH.decal + 20_001).setBlendMode(Phaser.BlendModes.ADD);
    this.sfx = new HouseSfx();
    this.computeTargets();
    this.drawGround();
    this.drawWalls();
    this.drawItems();

    // 이름표 (안쪽 벽 위) + 방명록 팻말 (문 밖 왼쪽)
    const title = `${house.name}`;
    const guestbook = interactLabel("방명록 보기");
    atlas.ensure(title + guestbook + house.ownerName + "의 집" + allPrompts());
    this.titleLabel = this.add
      .bitmapText(this.W / 2, this.oy - WALL_H - 4, FONT_KEY, title, FONT_PX)
      .setOrigin(0.5, 1)
      .setTint(0xf2ead3)
      .setDepth(DEPTH.labels);
    const [g0, g1] = gateTiles(t);
    const outY = this.oy + t.h * T + FRONT_H;
    // 문턱 = 앞벽 윗줄 → 판정은 현관 앞 칸(방 안 마지막 줄)부터 현관·마당까지 (DOOR_PAD 한 칸 둘레)
    this.exitGap = { x0: this.ox + g0.x * T, x1: this.ox + (g1.x + 1) * T, y: this.oy + t.h * T };
    this.sign = { x: this.ox + g0.x * T - 14, y: outY + 18 };
    this.add.rectangle(this.sign.x, this.sign.y - 6, 2, 12, 0x553722).setDepth(this.sign.y);
    this.add.rectangle(this.sign.x, this.sign.y - 13, 14, 9, 0x9c6d45).setDepth(this.sign.y + 0.1).setStrokeStyle(1, 0x1a1612);
    this.add.rectangle(this.sign.x, this.sign.y - 14, 8, 1, 0x3a2c22).setDepth(this.sign.y + 0.2);
    this.add.rectangle(this.sign.x, this.sign.y - 11, 6, 1, 0x3a2c22).setDepth(this.sign.y + 0.2);
    this.prompt = this.add
      .bitmapText(this.sign.x, this.sign.y - 20, FONT_KEY, guestbook, FONT_PX)
      .setOrigin(0.5, 1)
      .setTint(0xffe39a)
      .setDepth(DEPTH.labels)
      .setVisible(false);
    this.usePrompt = this.add.bitmapText(0, 0, FONT_KEY, "", FONT_PX).setOrigin(0.5, 1).setTint(0xffe39a).setDepth(DEPTH.labels).setVisible(false);

    // 문 밖에서 시작
    const sx = this.ox + (t.w / 2) * T;
    const sy = outY + 22;
    this.player = new Player(this, atlas, sx, sy, this.data0.color, this.data0.name, this.data0.body);
    this.player.view.setLook(this.data0.look);
    this.presenceKey = "";
    this.presence = new RoomPresence(this, {
      atlas: this.data0.atlas,
      room: `house:${this.data0.house.id}`,
      me: this.player.view,
      expressions: true,
      getPose: () => this.player.netPose(this.pose),
      onSeatDenied: (id) => this.onSeatDenied(id),
      onUse: (sid, u, a) => this.onRemoteUse(sid, u, a),
    });
    this.player.dir = DIR.up;
    // 친구 창의 [친구한테 가기]로 이 집에 따라 들어왔으면 친구를 찾아 옆으로 (30초 넘게 지난 부탁은 버린다)
    const f = bridge.last("house:follow");
    // 기다림의 기준은 게임 루프 시각: 씬 시계(this.time.now)는 create 때 아직 옛 값이다 (followDeadline 설명)
    this.follow = f && f.houseId === this.data0.house.id && Date.now() - f.at < 30_000 ? { name: f.name, until: followDeadline(this.game.loop.time, FOLLOW_WAIT_MS) } : null;
    if (f) bridge.emit("house:follow", null);
    this.physics.add.collider(this.player.sprite, this.wallBodies);
    // 연못가에 걸터앉은 동안은 연못 몸통과 부딪히지 않는다 (발이 물 안까지 들어간다)
    this.physics.add.collider(this.player.sprite, this.itemBodies, undefined, () => !this.pondSit, this);
    // 12/11 펫도 같은 충돌 (벽은 나는 펫도 막힘, 가구는 나는 펫만 넘어 남)
    installPetSolid(this, () => ({ solid: [this.wallBodies], low: [this.itemBodies] }));
    this.physics.world.setBounds(T, this.oy - 12, this.W - 2 * T, this.H - (this.oy - 12));
    this.cookWalk?.destroy();
    this.cookWalk = new CookWalker({
      scene: this,
      spots: () => this.kitchenSpots(),
      noSpotMsg: () => {
        if (!this.data0.mine) return COOK_NOT_MY_HOUSE_MSG;
        const h = this.data0.house;
        return h.zone === "camp" && houseShape(h).camp === "rural" ? COOK_RURAL_MSG : COOK_NO_KITCHEN_MSG;
      },
      player: () => this.player,
      groups: () => [this.wallBodies, this.itemBodies],
      active: () => !this.exiting && !this.editing && this.sys.isActive(),
      beforeWalk: () => {
        if (this.using) this.exitSpot();
        else if (this.player.sitting) this.player.stand(this.time.now, NO_SEATS);
      },
    });

    // 집 안: 비·눈·낙엽은 그리지 않고 빗소리·천둥은 벽 너머로 먹먹하게
    this.atmos = new Atmosphere(this, this.data0.reduced, window.location.search, { indoor: true });
    this.lighting = new Lighting(this);
    this.playerGlow = this.add.image(sx, sy, "fx-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe2a8).setDepth(DEPTH.lights);
    this.applyLights();

    this.grid = this.add.graphics().setDepth(DEPTH.labels - 2).setVisible(false);
    this.sel = this.add.graphics().setDepth(DEPTH.labels - 1);

    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    this.fitCamera();
    cam.startFollow(this.player.sprite, true, 0.15, 0.15, 0, 10);

    this.data0.input.setHandler((a) => this.onAction(a));
    const canvas = this.game.canvas;
    canvas.addEventListener("pointerdown", this.onDown);
    // 휠·핀치 줌: 창이 떠 있어 게임 키가 막혀 있으면 받지 않는다. 두 손가락이 닿으면 편집 끌기는 그만둔다
    this.zoomer = new HouseZoom(canvas, cam.zoom, () => !this.data0.input.isBlocked, () => this.cancelDrag());
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("keydown", this.onKey, true);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.unsubs.push(
      bridge.on("house:edit", ({ on, revert }) => this.setEditing(on, !!revert)),
      bridge.on("house:tool", (t2) => this.tool(t2)),
      // 12/5 들여다보기 창에서 미니어처를 바꿨다 → 내 화면을 바로 바꾸고 같은 방 사람에게 알린다 (그 사람들은 상태를 다시 읽는다)
      bridge.on("deep:aqua:filled", ({ u, value }) => {
        if (!this.views.has(u)) return;
        this.toggles.set(u, value);
        this.refreshVariant(u);
        this.emitUse(u, 1);
      }),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cookWalk?.destroy();
      this.cookWalk = null;
      // 방을 나가도 마지막으로 바꾼 상태는 저장한다
      this.flushStates();
      canvas.removeEventListener("pointerdown", this.onDown);
      window.removeEventListener("pointermove", this.onMove);
      window.removeEventListener("pointerup", this.onUp);
      window.removeEventListener("keydown", this.onKey, true);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.zoomer?.destroy();
      this.zoomer = null;
      for (const u of this.unsubs.splice(0)) u();
      this.atmos.destroy();
      this.lighting.destroy();
      this.presence?.destroy();
      this.presence = null;
      this.sfx.destroy();
      this.player.destroy();
    });

    this.loadPlants();
    this.loadStates();
    if (this.data0.editing && this.data0.mine) this.setEditing(true, false);
    else this.emitState();
  }

  // ── 좌표 ──

  private tileX = (x: number) => this.ox + x * T;
  private tileY = (y: number) => this.oy + y * T;

  private worldPoint(e: PointerEvent): { x: number; y: number } {
    const r = this.game.canvas.getBoundingClientRect();
    const p = this.cameras.main.getWorldPoint(
      ((e.clientX - r.left) * this.game.canvas.width) / Math.max(1, r.width),
      ((e.clientY - r.top) * this.game.canvas.height) / Math.max(1, r.height),
    );
    return { x: p.x, y: p.y };
  }

  private toTile(wx: number, wy: number) {
    return { x: Math.floor((wx - this.ox) / T), y: Math.floor((wy - this.oy) / T) };
  }

  private get frame() {
    return { ox: this.ox, oy: this.oy };
  }

  // ── 그리기 ──

  private canvasTex(key: string, make: () => HTMLCanvasElement): string {
    if (!this.textures.exists(key)) this.textures.addCanvas(key, make());
    return key;
  }

  /** 바닥: 집 밖 마당 + 집 안 바닥 스킨 + 벽 밑 그늘 + 현관 매트 + 문 밖 길 */
  private drawGround(): void {
    this.ground?.destroy();
    const t = this.tier;
    const floorId = this.floorId();
    const key = `house-ground-${floorId}-${t.id}-${t.w}x${t.h}`;
    this.canvasTex(key, () => {
      const c = document.createElement("canvas");
      c.width = this.W;
      c.height = this.H;
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      const outside = [0, 1, 2, 3].map((v) => yardGrid(v).toCanvas());
      const inside = [0, 1, 2, 3].map((v) => floorGrid(floorId, v).toCanvas());
      for (let y = 0; y * T < this.H; y++) for (let x = 0; x * T < this.W; x++) ctx.drawImage(outside[(x * 7 + y * 3) % 4], x * T, y * T);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, 0, this.W, this.H);
      for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) ctx.drawImage(inside[(x * 5 + y * 3) % 4], this.tileX(x), this.tileY(y));
      const L = this.tileX(0);
      const R = this.tileX(t.w);
      const top = this.tileY(0);
      const bottom = this.tileY(t.h);
      // 벽 밑 그늘 (안쪽 벽 아래로 진하게, 옆벽 옆으로 옅게)
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = `rgba(20,12,6,${0.32 * (1 - i / 8)})`;
        ctx.fillRect(L, top + i, R - L, 1);
        ctx.fillStyle = `rgba(20,12,6,${0.18 * (1 - i / 8)})`;
        ctx.fillRect(L + i, top, 1, bottom - top);
        ctx.fillRect(R - 1 - i, top, 1, bottom - top);
      }
      // 칸막이 벽 밑 그늘
      for (const p of this.plan.partitions) {
        const px = this.tileX(p.x);
        ctx.fillStyle = "rgba(20,12,6,0.22)";
        ctx.fillRect(px + PART_W / 2, top, 3, bottom - top);
      }
      // 현관 매트 (문 안쪽)
      const gate = gateTiles(t);
      const gx = this.tileX(gate[0].x);
      ctx.fillStyle = "#5a3a2a";
      ctx.fillRect(gx + 4, bottom - 11, 2 * T - 8, 9);
      ctx.fillStyle = "#8a5a3a";
      ctx.fillRect(gx + 5, bottom - 10, 2 * T - 10, 7);
      ctx.fillStyle = "#a8744a";
      for (let x = gx + 7; x < gx + 2 * T - 6; x += 4) ctx.fillRect(x, bottom - 8, 2, 3);
      // 문 밖 길
      ctx.fillStyle = "#4a443a";
      ctx.fillRect(gx + 4, bottom + FRONT_H - 4, 2 * T - 8, this.H - bottom);
      ctx.fillStyle = "#5a5446";
      for (let y = bottom + FRONT_H; y < this.H; y += 10) ctx.fillRect(gx + 8 + ((y / 10) % 2) * 6, y, 10, 5);
      return c;
    });
    this.ground = this.add.image(0, 0, key).setOrigin(0, 0).setDepth(DEPTH.ground);
  }

  /** 벽: 안쪽 벽(벽지·창문·벽등) + 옆벽 + 앞벽(현관) + 칸막이 벽, 그리고 충돌 */
  private drawWalls(): void {
    for (const w of this.walls) w.destroy();
    this.walls = [];
    this.windows = [];
    this.sconces = [];
    this.glows = this.glows.filter((g) => {
      if (g.flicker !== undefined || g.r !== 0) return true;
      g.img.destroy();
      return false;
    });
    this.wallBodies.clear(true, true);
    const t = this.tier;
    const wallId = this.wallId();
    const L = this.tileX(0);
    const R = this.tileX(t.w);
    const top = this.tileY(0);
    const bottom = this.tileY(t.h);
    // 안쪽 벽 (한 장)
    const backKey = this.canvasTex(`house-back-${wallId}-${t.id}-${t.w}`, () => {
      const c = document.createElement("canvas");
      c.width = t.w * T;
      c.height = WALL_H;
      const ctx = c.getContext("2d")!;
      for (let x = 0; x < t.w; x++) ctx.drawImage(wallGrid(wallId, (x * 3) & 3).toCanvas(), x * T, 0);
      return c;
    });
    this.walls.push(this.add.image(L, top, backKey).setOrigin(0, 1).setDepth(top - 2));
    // 창문 (낮·밤, 열림·닫힘은 updateWindows가 바꾼다). 11/24 창문 모양(눈꽃 창가)은 창턱 아래로 양말이 늘어져 그림이 조금 길다: 창턱을 같은 높이에 맞춘다
    this.plan.windows.forEach((w, i) => {
      const img = this.add.image(0, top - 9, this.windowKey(this.night, this.isOpen(`w${i}`))).setDepth(top - 1);
      // 11/26 펜션 통창처럼 기본보다 넓은 창문도 창문 자리 가운데에 (기본 창문은 WINDOW_W)
      img.setX(L + w.x * T + (w.w * T - (img.width || WINDOW_W)) / 2);
      img.setOrigin(0, WINDOW_H / img.height);
      this.walls.push(img);
      this.windows.push({ img, key: "" });
    });
    // 벽등: 방마다 창문 사이 또는 창문 양옆
    for (const room of this.plan.rooms) {
      const wins = this.plan.windows.filter((w) => w.x >= room.x0 && w.x < room.x1);
      const xs: number[] = [];
      if (wins.length >= 2) xs.push(((wins[0].x + wins[0].w + wins[1].x) / 2) * T);
      else if (wins.length === 1) xs.push(wins[0].x * T - 7, (wins[0].x + wins[0].w) * T + 7);
      for (const sx of xs) {
        if (sx < room.x0 * T + 6 || sx > room.x1 * T - 6) continue;
        const img = this.add.image(L + sx, top - 16, this.sconceKey(this.night)).setOrigin(0.5, 1).setDepth(top - 1);
        this.walls.push(img);
        this.sconces.push({ img, on: this.night });
        const glow = this.add.image(L + sx, top - 20, "fx-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd890).setDepth(DEPTH.lights).setAlpha(0);
        this.glows.push({ img: glow, x: L + sx, y: top - 20, r: 0, color: 0xffd890, on: () => this.night });
      }
    }
    // 12/12 무드 간접등 벽: 밤에 천장 아래 홈을 따라 따뜻한 빛 띠 (가로로 늘인 빛을 칸 3개마다 — 벽등과 같이 r 0, 벽을 다시 그리면 지운다)
    const cove = APT_WALL_GLOW[wallId];
    if (cove)
      for (let sx = 24; sx < t.w * T; sx += 48) {
        const glow = this.add.image(L + sx, top - 30, "fx-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(cove.color).setDepth(DEPTH.lights).setAlpha(0);
        this.glows.push({ img: glow, x: L + sx, y: top - 30, r: 0, size: 26, wide: 2.6, color: cove.color, on: () => this.night });
      }
    // 옆벽 (위에서 본 윗면) + 바깥 모서리
    const cap = wallCapColor(wallId);
    for (const x of [L - WALL_T, R]) {
      this.walls.push(this.add.rectangle(x, top - WALL_H, WALL_T, bottom - top + WALL_H + FRONT_H - 4, cap).setOrigin(0, 0).setDepth(bottom + FRONT_H));
      this.walls.push(this.add.rectangle(x + (x < L ? WALL_T - 1 : 0), top - WALL_H, 1, bottom - top + WALL_H, 0x000000, 0.35).setOrigin(0, 0).setDepth(bottom + FRONT_H));
    }
    this.walls.push(this.add.rectangle(L - WALL_T, top - WALL_H - 3, R - L + 2 * WALL_T, 3, cap).setOrigin(0, 0).setDepth(top - 1));
    // 앞벽 (윗면 + 바깥 판자 면), 가운데 현관 2칸은 비운다
    const gate = gateTiles(t);
    const gL = this.tileX(gate[0].x);
    const gR = this.tileX(gate[1].x + 1);
    const face = 0x6a4a30;
    for (const [x0, x1] of [
      [L - WALL_T, gL],
      [gR, R + WALL_T],
    ]) {
      this.walls.push(this.add.rectangle(x0, bottom, x1 - x0, 5, cap).setOrigin(0, 0).setDepth(bottom + FRONT_H));
      const fr = this.add.rectangle(x0, bottom + 5, x1 - x0, FRONT_H - 5, face).setOrigin(0, 0).setDepth(bottom + FRONT_H);
      this.walls.push(fr);
      for (let yy = bottom + 8; yy < bottom + FRONT_H; yy += 3)
        this.walls.push(this.add.rectangle(x0, yy, x1 - x0, 1, 0x4a3020).setOrigin(0, 0).setDepth(bottom + FRONT_H + 0.1));
    }
    // 현관 문틀 (기둥 + 열린 문짝)
    for (const gx of [gL - 2, gR - 1]) this.walls.push(this.add.rectangle(gx, bottom - 18, 3, 18 + FRONT_H, 0x3a2416).setOrigin(0, 0).setDepth(bottom + FRONT_H + 0.2));
    this.walls.push(this.add.rectangle(gR + 2, bottom - 14, 5, 18, 0x8a5a36).setOrigin(0, 0).setDepth(bottom + FRONT_H + 0.2).setStrokeStyle(1, 0x2a1a10));
    // 칸막이 벽 (경계선 위의 얇은 벽, 문 줄은 비운다)
    const faceC = wallFaceColor(wallId);
    for (const p of this.plan.partitions) {
      const px = this.tileX(p.x);
      const segs: [number, number][] = [
        [top, this.tileY(p.door[0])],
        [this.tileY(p.door[1] + 1), bottom],
      ];
      for (const [y0, y1] of segs) {
        if (y1 - y0 < 2) continue;
        // 윗면(높이만큼 위로 올려 그린다) + 앞에서 보이는 끝면 + 걸레받이
        this.walls.push(this.add.rectangle(px - PART_W / 2, y0 - PART_H, PART_W, y1 - y0, cap).setOrigin(0, 0).setDepth(y1));
        this.walls.push(this.add.rectangle(px - PART_W / 2, y1 - PART_H, PART_W, PART_H, faceC).setOrigin(0, 0).setDepth(y1).setStrokeStyle(1, 0x1a1210, 0.6));
        this.walls.push(this.add.rectangle(px - PART_W / 2, y1 - 4, PART_W, 4, 0x5a3a22).setOrigin(0, 0).setDepth(y1 + 0.1));
        this.zone(px - PART_W / 2, y0, PART_W, y1 - y0 - 2);
      }
    }
    // 충돌: 안쪽 벽·옆벽·앞벽(현관 2칸 제외)
    this.zone(L - WALL_T, top - 14, R - L + 2 * WALL_T, 14);
    this.zone(L - WALL_T, top, WALL_T - 3, bottom - top + FRONT_H);
    this.zone(R + 3, top, WALL_T - 3, bottom - top + FRONT_H);
    this.zone(L - WALL_T, bottom + 4, gL - (L - WALL_T), FRONT_H - 6);
    this.zone(gR, bottom + 4, R + WALL_T - gR, FRONT_H - 6);
    this.updateWindows(true);
  }

  private zone(x: number, y: number, w: number, h: number): void {
    const z = this.add.zone(x + w / 2, y + h / 2, w, h);
    z.removeFromDisplayList();
    this.wallBodies.add(z);
  }

  /** 11/26 캠핑장 집: 바닥·벽·창문이 기본이면 종류별 전용 그림 (주인이 산 바닥·벽지·창문을 입히면 그것) */
  private campKind(): "caravan" | "pension" | "rural" | null {
    return this.data0.house.zone === "camp" ? (this.tier.camp ?? this.data0.house.camp?.kind ?? null) : null;
  }

  private floorId(): string {
    const k = this.campKind();
    const f = this.work.floor;
    return k && (!f || f === DEFAULT_FLOOR) ? CAMP_FLOOR[k] : f;
  }

  private wallId(): string {
    const k = this.campKind();
    const w = this.work.wall;
    return k && (!w || w === DEFAULT_WALL) ? CAMP_WALL[k] : w;
  }

  private windowStyle(): string {
    const k = this.campKind();
    const style = windowOf(this.work);
    return k && style === DEFAULT_WINDOW ? CAMP_WINDOW_STYLE[k] : style;
  }

  /** 가구 수 상한에 드는 물건 수 (11/26 캠핑장 집 기본 가구는 세지 않는다) */
  private countedItems(items: readonly Placed[]): number {
    return items.filter((p) => !isFixtureId(p.i)).length;
  }

  private windowKey(night: boolean, open: boolean): string {
    const style = this.windowStyle();
    // 11/27 벽지마다 창문 덧칠(캠핑장 전용 벽지 windowOver)이 있으면 벽지 id도 키에 (벽지를 바꾸면 다시 그린다)
    const wall = CX_WINDOW_OVER[this.work.wall] ? this.work.wall : "";
    return this.canvasTex(`house-window-${style}-${night ? "n" : "d"}-${open ? "o" : "c"}${wall ? `-${wall}` : ""}`, () => windowGrid(night, open, style, wall || undefined).toCanvas());
  }

  private sconceKey(on: boolean): string {
    return this.canvasTex(`house-sconce-${on ? 1 : 0}`, () => sconceGrid(on).toCanvas());
  }

  /** 낮밤·열림이 바뀌면 창문·벽등 그림을 바꾸고 햇빛 자국을 다시 그린다 */
  private updateWindows(force = false): void {
    this.windows.forEach((w, i) => {
      const key = this.windowKey(this.night, this.isOpen(`w${i}`));
      if (force || key !== w.key) {
        w.key = key;
        w.img.setTexture(key);
      }
    });
    for (const s of this.sconces) if (force || s.on !== this.night) s.img.setTexture(this.sconceKey((s.on = this.night)));
    const g = this.sunPools.clear();
    if (this.night) return;
    const top = this.tileY(0);
    this.plan.windows.forEach((w) => {
      const x0 = this.tileX(w.x) + 2;
      const x1 = this.tileX(w.x + w.w) - 2;
      // 비스듬히 들어오는 햇빛 (오후 해: 오른쪽 아래로)
      g.fillStyle(0xfff0c8, 0.16);
      g.fillPoints(
        [
          { x: x0, y: top },
          { x: x1, y: top },
          { x: x1 + 14, y: top + 30 },
          { x: x0 + 14, y: top + 30 },
        ],
        true,
      );
      g.fillStyle(0xfff6dc, 0.1);
      g.fillRect(x0 + 8, top + 10, x1 - x0 - 4, 2);
    });
  }

  /** 물건 그림 텍스처 (변형별) */
  private itemTex(id: string, variant = ""): string | null {
    const key = `house-item-${id}${variant ? `-${variant}` : ""}`;
    if (this.textures.exists(key)) return key;
    const g = furnitureGrid(id, variant);
    if (!g) return null;
    this.textures.addCanvas(key, g.toCanvas());
    return key;
  }

  /** 지금 상태에 맞는 그림 변형 (불 켜짐·문 열림·화분 단계 + 4방향 가구의 방향) */
  private variantOf(p: Placed): string {
    const base = this.baseVariantOf(p);
    return furnitureById(p.i)?.spin ? itemVariant(p.i, base, { r: p.r }) : base;
  }

  private baseVariantOf(p: Placed): string {
    switch (p.i) {
      case "pot":
        return `s${plantStage(this.plants[p.u], Date.now())}`;
      case "fireplace":
        return this.toggles.get(p.u) ? (this.flameFrame ? "on2" : "on") : "";
      case "floor_lamp":
      case "fx_pn_tv":
        return this.toggles.get(p.u) ? "on" : "";
      case "radio":
        return this.toggles.get(p.u) ? "on" : "";
      case "fridge":
        return (this.openUntil.get(p.u) ?? 0) > this.time.now ? "open" : "";
      case "pond":
        // 돌린 방향(세로 그림)·밤(달)·잔물결 장면
        return itemVariant(p.i, "", { r: p.r, night: this.night, frame: this.data0.reduced ? 0 : this.pondFrame });
      case "sea_hammock":
        return this.hammockBusy().has(p.u) ? "lie" : "";
      case "leaf_shade": {
        // 11/20 이파리 햇빛가리개: 낮에만 바닥에 잎 그림자 (밤 조각 n이면 안 그린다) + 써 보면 잎이 살랑 (sway)
        const f = this.flash.get(p.u);
        return [f && f.until > this.time.now ? f.v : "", this.night ? "n" : ""].filter(Boolean).join("-");
      }
      case "sleepy_dog": {
        // 쓰다듬으면 잠깐 꼬리 끝이 들리고(wag), 평소엔 숨 장면 (동작 줄이기면 0에 멈춘다)
        const f = this.flash.get(p.u);
        if (f && f.until > this.time.now) return f.v;
        return this.dogFrame ? `b${this.dogFrame}` : "";
      }
      case "stone_lantern":
      case "candles":
      case "sea_lantern":
      case "ghost_lamp":
        // 값 1 = 꺼짐 (처음부터 켜져 있던 가구)
        return this.toggles.get(p.u) ? "off" : "";
      default: {
        // 11/19 시즌 불빛 가구도 같은 규칙 (값 1 = 꺼짐)
        if (SEASON_LIGHTS.has(p.i)) return this.toggles.get(p.u) ? "off" : "";
        const f = this.flash.get(p.u);
        // 11/27 캠핑장 전용 가구 켜기·끄기: 켜짐 "on" · 값 "s{a}" (+ 켤 때 잠깐 바뀌는 그림)
        if (furnitureById(p.i)?.campOnly) return this.cxVariant(p);
        if (f && f.until > this.time.now) return f.v;
        // 12/5 심해 수족관: 안에 든 미니어처(상태 비트) + 헤엄 장면 (동작 줄이기면 멈춘 한 장면)
        if (isAqId(p.i)) return [`m${(this.toggles.get(p.u) ?? 0).toString(36)}`, this.data0.reduced ? "" : `f${this.aqFrame}`].filter(Boolean).join("-");
        // 11/26 자개장: 연못 잔물결과 같은 박자로 자개가 반짝인다 (동작 줄이기면 멈춤)
        if (CAMP_GLINT.has(p.i)) return this.data0.reduced ? "" : `g${this.pondFrame}`;
        // 11/19 품종 펫 가구: 잠자는 강아지와 같은 박자로 숨 장면(눈 깜빡 + 꼬리 끝 살랑)
        return isBreedFurniture(p.i) && this.dogFrame ? "b1" : "";
      }
    }
  }

  /** 잠깐 다른 그림으로 바꿨다가 되돌린다 (ms 뒤) */
  private flashVariant(u: string, v: string, ms: number): void {
    this.flash.set(u, { v, until: this.time.now + ms });
    this.refreshVariant(u);
    this.time.delayedCall(ms + 30, () => {
      const f = this.flash.get(u);
      if (f && f.until <= this.time.now) {
        this.flash.delete(u);
        this.refreshVariant(u);
      }
    });
  }

  /** 꺼 둔 석등·촛대 */
  private isDark(p: Placed): boolean {
    // 11/27 캠핑장 전용 가구 켜기·끄기: 꺼져 있으면 밤 빛도 없다
    if (CX_ACT[p.i]?.toggle) return !cxLit(p.i, this.toggles.get(p.u) ?? 0);
    return (p.i === "stone_lantern" || p.i === "candles" || p.i === "sea_lantern" || p.i === "ghost_lamp" || SEASON_LIGHTS.has(p.i)) && !!this.toggles.get(p.u);
  }

  /** 물건 그림의 불투명도: 놓아 보는 물건은 반투명, 끌어서 못 놓는 자리면 더 흐리게 */
  private alphaOf(u: string, ok = true): number {
    const a = u === this.trialU ? 0.62 : 1;
    return ok ? a : a * 0.55;
  }

  /** 물건 하나 놓기 (r: turn 물건은 90°씩 돌리고, 아니면 홀수일 때 좌우 뒤집기) */
  private placeView(p: Placed, v?: ItemView): ItemView | null {
    const def = furnitureById(p.i);
    const variant = def ? this.variantOf(p) : "";
    const key = def && this.itemTex(p.i, variant);
    if (!def || !key) return null;
    const fp = footprint(def, p.r);
    const img = v?.img ?? this.add.image(0, 0, key).setAlpha(this.alphaOf(p.u));
    // 그림이 바뀌면 보기 기록(variant)도 같이 고친다: tryMove·끌기처럼 돌려받은 보기를 다시 넣지 않는 길에서도
    // 다음 비교가 맞아야 한 바퀴 돌린 뒤 처음 그림(앞모습)으로 돌아온다
    if (v && v.variant !== variant) {
      img.setTexture(key);
      v.variant = variant;
    }
    const left = this.tileX(p.x);
    const bottom = this.tileY(p.y + fp.h);
    if (def.turn && drawsTurned(p.i)) {
      // 돌린 모습을 따로 그린 물건(연못): 그림은 돌리지 않고 r≥2면 좌우만 뒤집는다 (빛이 늘 왼쪽 위에서)
      img.setOrigin(0.5, 0.5).setPosition(left + (fp.w * T) / 2, bottom - (fp.h * T) / 2).setAngle(0).setFlipX(p.r % 4 >= 2);
    } else if (def.turn) {
      img.setOrigin(0.5, 0.5).setPosition(left + (fp.w * T) / 2, bottom - (fp.h * T) / 2).setAngle((p.r % 4) * 90).setFlipX(false);
    } else {
      // 4방향 가구는 오른쪽을 볼 때 옆모습을 뒤집고, 예전 값(0~3)·다른 물건은 홀수면 좌우 뒤집기
      const flip = def.spin && p.r >= SPIN_R0 ? spinDir(p.r) === 3 : p.r % 2 === 1;
      img.setOrigin(0, 1).setPosition(left, bottom).setAngle(0).setFlipX(flip);
    }
    img.setDepth(def.floor ? DEPTH.decal + bottom : itemDepthY(p, def, this.spots, this.frame));
    return { p, img, variant };
  }

  /** 상태가 바뀐 물건만 그림을 바꾼다 */
  private refreshVariant(u: string): void {
    const v = this.views.get(u);
    if (!v) return;
    const nv = this.placeView(v.p, v);
    if (nv) this.views.set(u, nv);
  }

  private drawItems(): void {
    for (const v of this.views.values()) v.img.destroy();
    this.views.clear();
    for (const p of this.work.items) {
      const v = this.placeView(p);
      if (v) this.views.set(p.u, v);
    }
    this.rebuildBodies();
  }

  private rebuildBodies(): void {
    // 배치가 바뀌었다: 1인 자리·쓸 대상을 다시 계산하고, 자리에 맞춰 가구 depth도 다시
    this.computeTargets();
    for (const v of this.views.values()) {
      const def = furnitureById(v.p.i);
      if (def && !def.floor) v.img.setDepth(itemDepthY(v.p, def, this.spots, this.frame));
    }
    this.itemBodies.clear(true, true);
    const g = this.shadows.clear();
    const rg = this.rugShadows.clear();
    for (const p of this.work.items) {
      const def = furnitureById(p.i);
      if (!def) continue;
      const fp = footprint(def, p.r);
      const x = this.tileX(p.x);
      const y = this.tileY(p.y);
      if (def.floor) {
        // 러그·돌길: 아래로 살짝 그림자
        rg.fillStyle(0x000000, 0.28);
        rg.fillRect(x + 1, y + 2, fp.w * T - 1, fp.h * T - 1);
        continue;
      }
      // 서 있는 물건: 발밑 그림자 (오른쪽 아래로 조금). 바닥에 낮게 깔린 연못은 빼고
      if (!noFootShadow(p.i)) {
        g.fillStyle(0x140c06, 0.28);
        g.fillRoundedRect(x + 2, y + fp.h * T - 6, fp.w * T - 2, 6, 3);
      }
      // 발밑 기준이라 위쪽 절반은 뒤로 지나갈 수 있게 조금 줄인다
      const bx = x + 2;
      const by = y + 6;
      const z = this.add.zone(bx + (fp.w * T - 4) / 2, by + (fp.h * T - 8) / 2, fp.w * T - 4, fp.h * T - 8);
      z.removeFromDisplayList();
      this.itemBodies.add(z);
    }
  }

  private applyLights(): void {
    this.glowSpots = [];
    this.pondSpots = [];
    const spots: LightSpot[] = [];
    for (const g of this.glows.filter((x) => x.r !== 0)) g.img.destroy();
    this.glows = this.glows.filter((x) => x.r === 0);
    for (const p of this.work.items) {
      const def = furnitureById(p.i);
      if (!def) continue;
      const fp = footprint(def, p.r);
      const x = this.tileX(p.x) + (fp.w * T) / 2;
      const yb = this.tileY(p.y + fp.h);
      if (hasNightArt(p.i)) this.pondSpots.push({ x, y: yb - (fp.h * T) / 2, r: Math.max(fp.w, fp.h) * T * 0.9 });
      if (def.light && !this.isDark(p)) {
        // 빛 자리: 11/27 light.dx·dy가 있으면 그 자리 (랜턴·전구 높이), 없으면 그림 높이로 어림 (art lightOffset)
        const [ldx, ldy] = lightOffset(p.i, p.r);
        const lx = x + ldx;
        const y = yb + ldy;
        this.glowSpots.push({ x: lx, y, r: def.light.r, color: def.light.color });
        spots.push({ x: lx, y, scale: def.light.r / 40, tint: def.light.color, base: 0.5 });
      }
      // 켜고 끄는 빛 (벽난로·스탠드)
      if (p.i === "fireplace" || p.i === "floor_lamp") {
        const fire = p.i === "fireplace";
        const gy = fire ? yb - 8 : yb - 26;
        const color = fire ? 0xff9a50 : 0xffe0a0;
        const img = this.add.image(x, gy, "fx-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(color).setDepth(DEPTH.lights).setAlpha(0);
        this.glows.push({ img, x, y: gy, r: fire ? 56 : 44, color, on: () => !!this.toggles.get(p.u), flicker: fire });
      }
    }
    this.atmos.setStaticLights(spots);
  }

  private fitCamera(): void {
    const cam = this.cameras.main;
    const fit = Math.min(cam.width / this.W, cam.height / this.H);
    cam.setZoom(Math.max(ZOOM_MIN, Math.min(4, Math.floor(fit * 2) / 2)));
    this.zoomer?.reset(cam.zoom);
    this.applyBounds();
  }

  /** 지금 줌에 맞춘 카메라 경계 (화면이 집보다 넓으면 집이 가운데 오게) */
  private applyBounds(): void {
    const cam = this.cameras.main;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    cam.setBounds(vw > this.W ? (this.W - vw) / 2 : 0, vh > this.H ? (this.H - vh) / 2 : 0, Math.max(this.W, vw), Math.max(this.H, vh));
  }

  private onResize(): void {
    this.fitCamera();
    if (this.editing) this.cameras.main.removeBounds();
    this.atmos.resize();
    this.lighting.resize();
  }

  // ── 가구 쓰기 (3번) ──

  /** 배치가 바뀌면 자리·대상을 다시 계산한다 */
  private computeTargets(): void {
    this.spots = houseSpots(this.work.items, this.tier, this.frame);
    this.targets = houseTargets(this.work.items, this.tier, this.plan, this.frame);
    this.useByU = new Map();
    for (const t of this.targets) if (!this.useByU.has(t.u) || t.spot) this.useByU.set(t.u, t.use);
    this.stoneTiles = new Set(this.work.items.filter((p) => p.i === "stone_path").map((p) => p.y * 1000 + p.x));
    this.pondSeatList = this.work.items.filter((p) => p.i === "pond").flatMap((p) => pondSeats(p, this.work.items, this.tier, this.frame).map((s) => ({ ...s, u: p.u })));
  }

  private isOpen(u: string): boolean {
    return !!this.toggles.get(u);
  }

  private takenByOther(id: string): boolean {
    const p = this.presence;
    if (!p) return false;
    const sid = p.seats.get(id);
    return sid !== undefined && sid !== p.client.mySid;
  }

  private readonly seatReq: SeatRequester = {
    sit: (id) => {
      if (this.presence?.spots) this.presence.sit(id);
    },
    stand: () => {
      if (this.presence?.spots) this.presence.stand();
    },
  };

  /** 대상의 지금 안내 문구 (켜짐·열림이면 끄기·닫기) */
  private labelOf(t: HouseTarget): string {
    // 11/27 고르는 자리: 둘 이상 비었으면 「눕기 (위칸·아래칸)」, 하나만 비었으면 그 자리 이름
    const group = this.cxPickGroup(t);
    if (group) {
      const free = group.filter((x) => !this.takenByOther(x.spot!.id));
      const label = free.length >= 2 ? CX_ACT[t.item]?.pickLabel : free.length === 1 ? this.cxSeatOf(free[0].spot!)?.pick : undefined;
      if (label) {
        this.data0.atlas.ensure(label);
        return label;
      }
    }
    if (t.spot && this.takenByOther(t.spot.id)) return SPOT_TAKEN_HINT[t.spot.kind];
    const on = !!this.toggles.get(t.u);
    switch (t.use) {
      case "fire":
        return on ? "벽난로 불 끄기" : USE_LABEL.fire;
      case "lamp":
        if (t.item === "fx_pn_tv") return on ? "TV 끄기" : "TV 켜기";
        return on ? "스탠드 끄기" : USE_LABEL.lamp;
      case "window":
        return on ? "창문 닫기" : USE_LABEL.window;
      case "light":
        return seasonLightLabel(t.item, on) ?? (on ? "불 켜기" : USE_LABEL.light);
      case "cxToggle": {
        const tg = CX_ACT[t.item]?.toggle;
        const a = this.toggles.get(t.u) ?? 0;
        if (!tg) return USE_LABEL.cxToggle;
        if (tg.useWhileOn && cxLit(t.item, a)) return tg.useWhileOn.label;
        return tg.labels?.[a] ?? tg.label[cxLit(t.item, a) ? 0 : 1];
      }
      case "season":
        return furnitureById(t.item)?.use ?? USE_LABEL.season;
      case "breed":
        return furnitureById(t.item)?.use ?? USE_LABEL.breed;
      default:
        return USE_LABEL[t.use];
    }
  }

  private emitUse(u: string, a: number): void {
    this.presence?.use(u, a);
  }

  private emote(kind: EmoteIcon): void {
    this.player.view.emote(kind, performance.now());
  }

  private notice(message: string): void {
    bridge.emit("house:notice", { message });
  }

  private use(t: HouseTarget): void {
    const now = this.time.now;
    if (t.spot) {
      // 11/27 고르는 자리 (벙커 침대 위칸·아래칸)
      const group = this.cxPickGroup(t);
      if (group) return this.cxPickStart(t, group);
      if (this.takenByOther(t.spot.id)) return this.notice(SPOT_TAKEN_TOAST[t.spot.kind]);
      return this.enterSpot(t.spot);
    }
    // 쓴 가구의 E 안내는 말풍선이 떠 있는 동안 숨긴다
    this.promptQuiet = { u: t.u, until: now + SAY_MS };
    // 11/19 시즌 가구: 돌린 앞쪽 빈 칸에 서서 가구를 바라본다 (설 자리가 없으면 선 자리에서 바라보기만)
    if (t.stand) this.standAt(t.stand);
    else this.player.faceTo((t.rect.x0 + t.rect.x1) / 2, (t.rect.y0 + t.rect.y1) / 2, now);
    switch (t.use) {
      case "aquarium":
        // 12/5 심해 수족관 들여다보기 창 (components/deep/AquaLayer — 집주인이면 미니어처 고르기)
        bridge.emit("deep:aqua:tank", { house: this.data0.house.id, u: t.u, item: t.item, mine: this.data0.mine });
        this.sfx.play("surf", 0.4);
        return;
      case "radio": {
        const ch = ((this.toggles.get(t.u) ?? 0) + 1) % (RADIO_CHANNELS + 1);
        this.toggles.set(t.u, ch);
        this.refreshVariant(t.u);
        this.sfx.play("static");
        if (ch > 0) this.sfx.play("tune");
        this.emitUse(t.u, ch);
        this.saveState(t.u, ch);
        // 내 BGM 채널을 바꾼다 (다른 사람에게는 지직 소리만)
        const st = bgm.getSnapshot();
        if (ch > 0 && st.playlists.length) {
          const pl = st.playlists[(ch - 1) % st.playlists.length];
          bgm.setPlaylist(pl.id);
          if (!st.playing) bgm.play();
          this.notice(`라디오 ${ch}번 채널: ${pl.title}`);
        } else this.notice(ch > 0 ? `라디오 ${ch}번 채널: 지지직…` : "라디오를 껐어요.");
        return;
      }
      case "fire":
      case "lamp":
      case "window":
      case "light": {
        const on = this.toggles.get(t.u) ? 0 : 1;
        this.applyToggle(t.u, t.use, on, 1);
        this.emitUse(t.u, on);
        this.saveState(t.u, on);
        return;
      }
      case "cxToggle": {
        // 11/27 캠핑장 전용 가구: 다음 값 (마지막 다음은 0). 켜질 때 fx가 있으면 그 연출도 (a = 한마디 번호는 보내지 않아 다른 사람은 그림·소리만)
        const tg = CX_ACT[t.item]?.toggle;
        const cur = this.toggles.get(t.u) ?? 0;
        // 켜 둔 채로 쓰기 (노래방 「노래하기」): 값은 그대로, 연출·손에 들기만 (끄기는 X — onAction)
        if (tg?.useWhileOn && cxLit(t.item, cur)) {
          const fx = SEASON_FX[t.item];
          const i = fx?.lines?.length ? Math.floor(Math.random() * fx.lines.length) : 0;
          if (fx) this.playSeason(t.u, t.item, i, 1, this.player.view);
          this.fxHold(t.item, this.myHand, true);
          this.emitUse(t.u, cur);
          return;
        }
        const next = (cur + 1) % (tg?.steps ?? 2);
        this.applyToggle(t.u, t.use, next, 1);
        this.emitUse(t.u, next);
        this.saveState(t.u, next);
        const fx = SEASON_FX[t.item];
        if (fx && cxLit(t.item, next)) this.playSeason(t.u, t.item, Math.floor(Math.random() * Math.max(1, fx.lines?.length ?? 1)), 1, this.player.view);
        if (cxLit(t.item, next)) this.fxHold(t.item, this.myHand, true);
        return;
      }
      case "fridge": {
        const i = Math.floor(Math.random() * SNACKS.length);
        this.openFridge(t.u, 1);
        this.emote(SNACKS[i]);
        this.notice(`냉장고에서 ${objectWord(SNACK_NAMES[SNACKS[i]])} 꺼냈어요.`);
        this.emitUse(t.u, i);
        return;
      }
      case "pet":
        this.sfx.play("meow");
        this.emote("heart");
        this.emitUse(t.u, 0);
        return;
      case "dog":
        this.petDog(t.u, 1);
        this.emote("heart");
        this.emitUse(t.u, 0);
        return;
      case "coffee":
        this.sfx.play("coffee");
        this.time.delayedCall(1100, () => this.emote("coffee"));
        this.emitUse(t.u, 0);
        return;
      case "vend": {
        const i = Math.floor(Math.random() * DRINKS.length);
        this.sfx.play("vend");
        this.time.delayedCall(500, () => this.emote(DRINKS[i]));
        this.emitUse(t.u, i);
        return;
      }
      case "chime":
        this.sfx.play("chime");
        this.emote("note");
        this.emitUse(t.u, 0);
        return;
      case "clock":
        this.sfx.play("bong");
        this.player.view.say(clockText(Date.now()), performance.now());
        this.emitUse(t.u, 0);
        return;
      case "water":
        return this.water(t.u);
      default:
        return this.useMore(t);
    }
  }

  // ── 모든 가구 상호작용 (연출만: 포인트·아이템은 주지 않는다. 같은 방 사람에게는 use 이벤트로 같은 연출) ──

  /** 11/19 가구 앞 설 자리로 옮겨 가구를 바라본다 (앉아 있었으면 일어난다). 다른 사람 화면에도 그 자리로 보인다 */
  private standAt(s: StandSpot): void {
    const now = this.time.now;
    if (this.using) this.exitSpot();
    this.player.warp(s.x, s.y, now, NO_SEATS);
    this.presence?.client.warp(s.x, s.y);
    const [dx, dy] = s.facing === DIR.up ? [0, -8] : s.facing === DIR.down ? [0, 8] : s.facing === DIR.left ? [-8, 0] : [8, 0];
    this.player.faceTo(s.x + dx, s.y + dy, now);
  }

  /** 11/19 시즌 가구 써 보기 연출 (내가 쓴 것·다른 사람이 쓴 것 공용). a = 한마디 번호 */
  private playSeason(u: string, item: string, a: number, gain: number, view: { emote(k: EmoteIcon, now: number, ms?: number): void; say(t: string, now: number): void } | undefined): void {
    const fx = SEASON_FX[item];
    if (fx) this.playFx(u, fx, a, gain, view);
  }

  /** 연출 하나 (시즌 가구 연출 표 · 11/27 캠핑장 전용 가구 seatFx): 잠깐 바뀌는 그림·소리·이모티콘·한마디 a번째 */
  private playFx(u: string, fx: SeasonFx, a: number, gain: number, view: { emote(k: EmoteIcon, now: number, ms?: number): void; say(t: string, now: number): void } | undefined): void {
    if (fx.v) this.flashVariant(u, fx.v, fx.ms ?? 1200);
    if (fx.sfx) this.sfx.play(fx.sfx, gain);
    // 말풍선은 한 자리 하나라 이모티콘을 먼저 짧게 띄우고 한마디로 바꾼다 (한마디가 없으면 이모티콘만)
    const line = fx.lines?.length ? fx.lines[a % fx.lines.length] : null;
    if (fx.emote) view?.emote(fx.emote, performance.now(), line ? SEASON_EMOTE_MS : undefined);
    if (line) {
      if (fx.emote) this.time.delayedCall(SEASON_EMOTE_MS, () => view?.say(line, performance.now()));
      else view?.say(line, performance.now());
    }
  }

  /** 바닥에 앉는다 (러그·꽃밭·연못가·나무 밑). 자리 없이 여럿이 앉을 수 있고, 움직이면 일어난다 */
  private sitGroundAt(x: number, y: number, dir: DirId): void {
    const now = this.time.now;
    if (this.using) this.exitSpot();
    this.player.warp(x, y, now, NO_SEATS);
    this.presence?.client.warp(x, y);
    this.player.dir = dir;
    this.player.sit(null, now, null);
  }

  private useMore(t: HouseTarget): void {
    const r = t.rect;
    const cx = (r.x0 + r.x1) / 2;
    const p = this.player;
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    switch (t.use) {
      case "dip": {
        // 연못 둘레 네 물가 중 내가 선 쪽에서 가장 가까운 빈 물가에 연못을 보고 앉아 발을 담근다: 첨벙 + 잔물결
        const pond = this.work.items.find((x) => x.u === t.u);
        const others = this.presence ? [...this.presence.remotes.values()] : [];
        const seat = pond && pickPondSeat(pond, this.work.items, this.tier, this.frame, p.x, p.y, (x, y) => others.some((o) => Math.hypot(o.x - x, o.y - y) < 7));
        if (!seat) return this.notice("연못 둘레에 앉을 물가가 없어요. 둘레의 가구를 조금 옮겨 주세요.");
        this.pondSit = { ...seat, u: t.u };
        this.sitGroundAt(seat.x, seat.y, seat.facing);
        this.fxDip(t.u, 1, seat.side);
        this.emote("drop");
        this.emitUse(t.u, seat.side);
        return;
      }
      case "lean":
        this.sitGroundAt(cx, r.y1 + 1, DIR.down);
        this.sfx.play("rustle", 0.4);
        this.time.delayedCall(1200, () => this.emote("zzz"));
        this.emitUse(t.u, 0);
        return;
      case "breed":
        // 11/19 품종 펫 가구: 앞에 서서(seasonStandSpot) 쓰다듬으면 하트 + 품종 동작 (p1 → p2)
        this.petBreed(t.u, t.item, 1);
        this.emote("heart");
        this.emitUse(t.u, 0);
        return;
      case "season": {
        // 12/1 내 집 부엌 가구(카라반 간이 부엌·펜션 주방) → 요리 창 (서버가 내 집 안·부엌 가구를 다시 본다). 남의 집은 예전처럼 연출만
        if (this.data0.mine && isCookKitchenItem(t.item)) {
          bridge.emit("cook:open", { where: "kitchen", name: furnitureById(t.item)?.name });
          return;
        }
        const fx = SEASON_FX[t.item];
        const i = fx?.lines?.length ? Math.floor(Math.random() * fx.lines.length) : 0;
        if (fx?.jump) p.jump(this.time.now, null);
        this.playSeason(t.u, t.item, i, 1, p.view);
        this.fxHold(t.item, this.myHand, true);
        this.emitUse(t.u, i);
        return;
      }
      case "rug":
        // 11/19 니트 러그: 가구가 없는 러그 칸 중 가까운 곳에 앉고, 옆 칸에 가구(코코아 탁자…)가 있으면 그쪽을 본다
        // 11/27 캠핑장 전용 러그(종류 파일 act.rug)도 같은 규칙
        if (t.item === "knit_rug" || CX_ACT[t.item]?.rug) {
          const rug = this.work.items.find((x) => x.u === t.u);
          const seat = rug && rugSeat(rug, this.work.items, this.tier, this.frame, p.x, p.y);
          if (!seat) return this.notice("러그 위가 가구로 꽉 찼어요.");
          this.sitGroundAt(seat.x, seat.y, seat.facing);
          this.sfx.play("sheet", 0.6);
          this.emitUse(t.u, 0);
          return;
        }
      // falls through
      case "smell":
        // 지금 선 자리에서 가장 가까운 러그·꽃밭 위
        this.sitGroundAt(clamp(p.x, r.x0 + 4, r.x1 - 4), clamp(p.y, r.y0 + 8, r.y1 - 2), DIR.down);
        this.sfx.play("sheet", 0.6);
        if (t.use === "smell") {
          this.emote("flower");
          this.fxPuffs(cx, r.y0 + 6, [0xf0a0c0, 0xf0e080, 0xf6f2e8], 5, false);
        }
        this.emitUse(t.u, 0);
        return;
      case "tea":
        this.sfx.play("pour");
        this.fxPuffs(cx, r.y0 - 2, [0xf4f4f4], 4, false);
        this.time.delayedCall(900, () => this.emote("coffee"));
        this.notice("따뜻한 차 한 잔. 김이 모락모락.");
        this.emitUse(t.u, 0);
        return;
      case "scribble":
        this.sfx.play("marker");
        this.flashVariant(t.u, "draw", 6000);
        this.emote("idea");
        this.emitUse(t.u, 0);
        return;
      case "memo":
        this.sfx.play("page");
        this.flashVariant(t.u, "memo", 6000);
        this.emote("idea");
        this.emitUse(t.u, 0);
        return;
      case "squeak":
        this.sfx.play("squeak");
        this.flashVariant(t.u, "squish", 350);
        this.emote("laugh");
        this.emitUse(t.u, 0);
        return;
      case "straighten": {
        const i = Math.floor(Math.random() * FRAME_LINES.length);
        this.sfx.play("creak", 0.6);
        this.flashVariant(t.u, "tilt", 700);
        p.view.say(FRAME_LINES[i], performance.now());
        this.emitUse(t.u, i);
        return;
      }
      case "rummage": {
        const i = Math.floor(Math.random() * BUSH_FINDS.length);
        this.fxRummage(t.u, 1);
        this.time.delayedCall(700, () => {
          this.emote(BUSH_FINDS[i].emote);
          p.view.say(BUSH_FINDS[i].line, performance.now());
        });
        this.emitUse(t.u, i);
        return;
      }
      case "spore":
        this.sfx.play("sparkle");
        this.fxPuffs(cx, r.y1 - 6, [0x9fe8d0, 0xc8fff0, 0xe8fff8], 9, true);
        this.emitUse(t.u, 0);
        return;
      case "firefly":
        this.fxFireflies(t.u, cx, r.y1 - 8, 1);
        this.time.delayedCall(600, () => this.emote("wow"));
        this.emitUse(t.u, 0);
        return;
      case "pray": {
        const i = Math.floor(Math.random() * PRAY_LINES.length);
        this.flashVariant(t.u, "flower", 20_000);
        this.emote("flower");
        p.view.say(PRAY_LINES[i], performance.now());
        this.sfx.play("chime", 0.4);
        this.emitUse(t.u, i);
        return;
      }
      // ── 11/16 바닷가 세트 ──
      case "surf": {
        // 보드 앞에서 폴짝: 파도 소리 + 물보라 + 한마디
        const i = Math.floor(Math.random() * SURF_LINES.length);
        p.jump(this.time.now, null);
        this.sfx.play("surf");
        this.fxPuffs(p.x, p.y - 2, [0xcdf0ec, 0x8dd9de, 0xffffff], 6, false);
        p.view.say(SURF_LINES[i], performance.now());
        this.emitUse(t.u, i);
        return;
      }
      case "shell":
        this.sfx.play("surf");
        this.emote("tune");
        p.view.say(SHELL_LINE, performance.now());
        this.notice(`소라에 귀를 대 보니 ${SHELL_LINE}.`);
        this.emitUse(t.u, 0);
        return;
      case "ring":
        this.sfx.play("sheet", 0.7);
        this.flashVariant(t.u, "empty", RING_WEAR_MS);
        this.fxWornRing(() => ({ x: this.player.x, y: this.player.y, dir: this.player.dir }));
        this.time.delayedCall(300, () => this.emote("laugh"));
        this.notice("구명 튜브를 끼었어요. 둥둥!");
        this.emitUse(t.u, 0);
        return;
      case "wheel": {
        const i = Math.floor(Math.random() * WHEEL_LINES.length);
        this.fxWheel(t.u, 1);
        p.view.say(WHEEL_LINES[i], performance.now());
        this.emitUse(t.u, i);
        return;
      }
    }
  }

  /** 11/16 조타륜 돌리기: 살이 두 번 돌아가고 도르륵 */
  private fxWheel(u: string, gain: number): void {
    this.sfx.play("wheel", gain);
    this.flashVariant(u, "turn", 260);
    if (!this.data0.reduced) this.time.delayedCall(420, () => this.flashVariant(u, "turn", 260));
  }

  /**
   * 11/16 구명 튜브 끼기: 허리에 빨강·하양 고리를 RING_WEAR_MS 동안 두른다 (at = 그 사람 발 위치·방향, 없어지면 끝).
   * 고리 윗 반은 사람 뒤, 아랫 반은 사람 앞에 그려 몸에 낀 것처럼. 옆을 보면 고리가 좁아진다
   */
  // ── 11/27 캠핑장 전용 가구: 앉은 자리·장면·가까이 가기 (종류 파일 act — lib/housing/campExclusive) ──

  /** 누가 앉거나 누운 전용 가구 (배치 id → 누운 자리가 있는지) — updateCx가 매 프레임 센다 */
  private cxOcc = new Map<string, { lie: boolean }>();
  /** 가까이 다가가 있는 전용 가구 (near — 다가갈 때 한 번만 연출) */
  private cxNear = new Set<string>();
  /** 흔들고 있는 앉은 사람 그림: 기준 자리(bx, by)와 이번에 쓴 자리(wx, wy) — 흔들기가 쌓이지 않게 */
  private cxSway = new Map<{ x: number; y: number }, { bx: number; by: number; wx: number; wy: number }>();

  /** 장면 번호 (움직임 줄이기면 0) */
  private cxFrame(frames: readonly string[], ms: number | readonly number[]): string {
    return this.data0.reduced || !frames.length ? (frames[0] ?? "") : frames[cxAnimIndex(ms, frames.length, this.time.now)];
  }

  /**
   * 전용 가구 그림 변형: 켜기·끄기(on·s{a}) + 켜진 동안 장면(toggle.anim) + 누운 사람이 있으면 "lie"(그림이 정의했으면 — 해먹처럼)
   * + 앉아 있는 동안 장면(seatAnim) + 잠깐 바뀌는 그림(fx v)
   */
  private cxVariant(p: Placed): string {
    const act = CX_ACT[p.i];
    const a = this.toggles.get(p.u) ?? 0;
    const occ = this.cxOcc.get(p.u);
    const f = this.flash.get(p.u);
    const parts = [
      act?.toggle ? cxToggleVariant(p.i, a) : "",
      act?.toggle?.anim && cxLit(p.i, a) ? this.cxFrame(act.toggle.anim.frames, act.toggle.anim.ms) : "",
      occ?.lie ? "lie" : "",
      occ && act?.seatAnim ? this.cxFrame(act.seatAnim.frames, act.seatAnim.ms) : "",
      f && f.until > this.time.now ? f.v : "",
    ];
    return parts.filter(Boolean).join("-");
  }

  /** 매 프레임: 앉은 자리 세기·자리 깊이(depthY)·앉은 사람 흔들기(sway)·장면 바꾸기·가까이 가기(near) */
  private updateCx(time: number): void {
    const occ = new Map<string, { lie: boolean }>();
    const sway: { sprite: { x: number; y: number; angle: number }; u: string }[] = [];
    const mark = (st: HouseSpot | undefined, sprite: { x: number; y: number; angle: number }, view: { depthOverride: number | null; sprite: { setDepth(d: number): unknown } }) => {
      if (!st || !furnitureById(this.views.get(st.u)?.p.i ?? "")?.campOnly) return;
      occ.set(st.u, { lie: (occ.get(st.u)?.lie ?? false) || st.kind === "bed" });
      if (st.depth !== undefined) {
        view.depthOverride = st.depth;
        view.sprite.setDepth(st.depth);
      }
      sway.push({ sprite, u: st.u });
    };
    if (this.using) mark(this.using.spot, this.player.sprite, this.player.view);
    if (this.presence)
      for (const r of this.presence.remotes.values())
        if (r.seatId && (r.stateId === STATE.sitChair || r.stateId === STATE.lie)) mark(this.spots.find((x) => x.id === r.seatId), r.view.sprite, r.view);
    this.cxOcc = occ;
    // 앉은 사람 흔들기 (흔들의자 — 장면마다 [dx, dy]): 늘 앉은 자리(기준 자리)에서 옮긴 값으로 — 쌓이지 않게.
    // 아바타가 이번 프레임에 자리를 다시 잡지 않았으면(지난번에 쓴 자리 그대로) 기준 자리는 지난번 기준 그대로 둔다
    const swayed = new Set<object>();
    if (!this.data0.reduced)
      for (const { sprite, u } of sway) {
        const pl = this.views.get(u)?.p;
        const sa = CX_ACT[pl?.i ?? ""]?.seatAnim;
        if (!pl || !sa || (!sa.sway?.length && !sa.sitPose)) continue;
        // 가구 그림과 같은 장면 시계 (장면마다 길이가 달라도) — 앉은 사람이 의자와 같은 장면에 움직인다
        const fi = cxAnimIndex(sa.ms, sa.frames.length, time);
        // sitPose: 놓인 방향마다 [dx, dy, 기울기°] (옆을 본 흔들의자는 몸이 의자와 같이 젖혀진다), 없으면 sway [dx, dy]
        const d = (furnitureById(pl.i)?.spin && pl.r >= SPIN_R0 ? spinDir(pl.r) : 0) as 0 | 1 | 2 | 3;
        const [dx, dy, ang] = sa.sitPose ? sa.sitPose(d, fi) : [...(sa.sway![fi % sa.sway!.length] ?? [0, 0]), 0];
        // 아바타 갱신이 매 프레임 각도를 되돌리므로 (AvatarView sync) 그 뒤인 여기서 다시 기울인다
        if (ang) sprite.angle = ang;
        const st = this.cxSway.get(sprite);
        const kept = st && sprite.x === st.wx && sprite.y === st.wy;
        const bx = kept ? st.bx : sprite.x;
        const by = kept ? st.by : sprite.y;
        sprite.x = bx + dx;
        sprite.y = by + dy;
        this.cxSway.set(sprite, { bx, by, wx: sprite.x, wy: sprite.y });
        swayed.add(sprite);
      }
    // 일어났거나 흔들기가 끝난 사람은 기준 자리로 되돌린다 (그사이 아바타가 자리를 다시 잡았으면 그대로)
    for (const [sprite, st] of this.cxSway)
      if (!swayed.has(sprite)) {
        if (sprite.x === st.wx && sprite.y === st.wy) {
          sprite.x = st.bx;
          sprite.y = st.by;
        }
        this.cxSway.delete(sprite);
      }
    // 그림이 바뀐 전용 가구만 다시 그린다 (누가 앉음·장면·켜짐)
    for (const v of this.views.values()) if (furnitureById(v.p.i)?.campOnly && this.variantOf(v.p) !== v.variant) this.refreshVariant(v.p.u);
    // 가까이 다가가면 한 번 (난로에 손 녹이기)
    if (this.editing) return;
    for (const v of this.views.values()) {
      const act = CX_ACT[v.p.i];
      const nr = act?.near;
      if (!nr) continue;
      // 켜기·끄기 가구는 켜져 있을 때만 (불 꺼진 난로에 손 녹이지 않게). 꺼져 있으면 다가간 것으로 치지 않아 켜면 그때 한 번
      if (act.toggle && !cxLit(v.p.i, this.toggles.get(v.p.u) ?? 0)) {
        this.cxNear.delete(v.p.u);
        continue;
      }
      const at = this.whereU(v.p.u);
      if (!at) continue;
      const d = Math.hypot(at.x - this.player.x, at.y - this.player.y);
      if (d <= nr.r && !this.cxNear.has(v.p.u)) {
        this.cxNear.add(v.p.u);
        const now = performance.now();
        const line = nr.lines?.length ? nr.lines[Math.floor(Math.random() * nr.lines.length)] : null;
        if (nr.emote) this.player.view.emote(nr.emote, now, line ? SEASON_EMOTE_MS : undefined);
        if (line) this.time.delayedCall(nr.emote ? SEASON_EMOTE_MS : 0, () => this.player.view.say(line, performance.now()));
      } else if (d > nr.r + 12) this.cxNear.delete(v.p.u);
    }
  }

  /** 내 캐릭터 손 자리 재료 (fxHold) */
  private myHand = () => ({ x: this.player.x, y: this.player.y, dir: this.player.dir, body: this.player.view.bodyId });
  /** 같은 방 사람 손 자리 재료 (나가면 null) */
  private remoteHand(sid: Sid, r: { x: number; y: number; netDir: DirId; view: { bodyId: string } }) {
    return () => (this.presence?.remotes.get(sid) === r ? { x: r.x, y: r.y, dir: r.netDir, body: r.view.bodyId } : null);
  }

  /**
   * 11/27 캠핑장 전용 가구 손에 들기 (종류 파일 act.hold — 그림 파일 heldArt[item]): 손 자리(handAnchor)에 작은 그림.
   * 왼쪽을 보면 좌우로 뒤집고, 뒤를 보면 몸 뒤에. ms(기본 4000) 동안 또는 움직이면(3px 넘게) 사라진다. 그림이 없으면 아무것도 안 한다
   */
  private fxHold(item: string, at: () => { x: number; y: number; dir: DirId; body: string } | null, mine = false): void {
    const hold = CX_ACT[item]?.hold;
    const art = hold ? CX_HELD[hold.item] : undefined;
    // 내 캐릭터는 들고 나서 앞(화면 쪽)을 본다: 손에 든 물건이 몸 앞에 보이게 (다른 사람 화면엔 방향이 중계로 간다)
    if (hold && art && mine) this.player.faceTo(this.player.x, this.player.y + 8, this.time.now);
    const first = at();
    if (!hold || !art || !first) return;
    // 그림 함수가 방향을 받으면(art.length ≥ 1) 방향마다 그림·자리를 그림 파일이 정한다 (스키를 등에 비스듬히), 아니면 한 장을 뒤집어 쓴다
    const perDir = art.length >= 1;
    const poseOf = CX_HELD_POSE[hold.item];
    const tex = (dn: number) => this.canvasTex(`house-held-${hold.item}${perDir ? `-${dn}` : ""}`, () => art(dn).toCanvas());
    const img = this.add.image(first.x, first.y, tex(0)).setOrigin(0.5, 0.5);
    let lastDn = 0;
    const start = this.time.now;
    const until = start + (hold.ms ?? 4000);
    // 앞에 설 자리로 옮겨 가는 동안(다른 사람 화면은 몸이 미끄러져 온다)은 움직임으로 치지 않는다: 처음 0.4초 동안은 기준 자리를 따라간다
    let base = first;
    const place = (pos: { x: number; y: number; dir: DirId; body: string }) => {
      const d = pos.dir === DIR.left ? "left" : pos.dir === DIR.right ? "right" : pos.dir === DIR.up ? "up" : "down";
      const dn = d === "down" ? 0 : d === "left" ? 1 : d === "up" ? 2 : 3;
      const h = handAnchor(pos.body, d);
      const ps = poseOf?.(dn);
      const behind = ps?.behind ?? d === "up";
      if (dn !== lastDn) {
        lastDn = dn;
        img.setTexture(tex(dn));
      }
      img
        .setPosition(Math.round(pos.x + h.dx + (ps?.dx ?? 0)), Math.round(pos.y - h.up + (ps?.dy ?? 0)))
        .setFlipX(!perDir && d === "left")
        .setDepth(behind ? pos.y - 0.5 : pos.y + INDOOR_FRONT + 1);
    };
    place(first);
    const ev = this.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        const pos = at();
        if (pos && this.time.now < start + 400) base = pos;
        if (!pos || this.time.now >= until || !img.active || Math.hypot(pos.x - base.x, pos.y - base.y) > 3) {
          ev.remove();
          img.destroy();
          return;
        }
        place(pos);
      },
    });
  }

  private fxWornRing(at: () => { x: number; y: number; dir: DirId } | null): void {
    const tex = (part: "back" | "front", side: boolean) => this.canvasTex(`house-worn-ring-${part}-${side ? "s" : "f"}`, () => wornRingGrid(part, side).toCanvas());
    const first = at();
    if (!first) return;
    const back = this.add.image(first.x, first.y, tex("back", false)).setOrigin(0.5, 0.5);
    const front = this.add.image(first.x, first.y, tex("front", false)).setOrigin(0.5, 0.5);
    const until = this.time.now + RING_WEAR_MS;
    const place = (pos: { x: number; y: number; dir: DirId }) => {
      const side = pos.dir === DIR.left || pos.dir === DIR.right;
      const x = Math.round(pos.x);
      const y = Math.round(pos.y - 7);
      back.setTexture(tex("back", side)).setPosition(x, y).setDepth(pos.y - 0.5);
      front.setTexture(tex("front", side)).setPosition(x, y).setDepth(pos.y + INDOOR_FRONT + 1);
    };
    place(first);
    const ev = this.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        const pos = at();
        if (!pos || this.time.now >= until || !front.active) {
          ev.remove();
          back.destroy();
          front.destroy();
          return;
        }
        place(pos);
      },
    });
  }

  /** 연못 첨벙: 물가 앞쪽에서 잔물결 고리가 번진다 */
  private fxDip(u: string, gain: number, side: PondSide): void {
    this.sfx.play("splash", gain);
    const pond = this.work.items.find((x) => x.u === u);
    const seat = pond && pondSeats(pond, this.work.items, this.tier, this.frame)[side];
    if (!seat) return;
    // 앉은 쪽 발 앞에서 잔물결이 번진다
    const { x, y } = seat.foot;
    // 발끝에서 번진다: 연못 그림과 그 앞에 앉은 사람보다 위
    const depth = (this.views.get(u)?.img.depth ?? y) + 3;
    const n = this.data0.reduced ? 1 : 3;
    for (let i = 0; i < n; i++)
      this.time.delayedCall(i * 380, () => {
        const ring = this.add.ellipse(x + (i - 1) * 3, y, 6, 3).setStrokeStyle(1, 0xd6eeea, 0.9).setDepth(depth);
        ring.isFilled = false;
        this.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 900, ease: "Sine.easeOut", onComplete: () => ring.destroy() });
        if (i > 0) this.sfx.play("bubble", gain * 0.6);
      });
  }

  /** 잠자는 강아지를 쓰다듬었다: 콧바람 + 꼬리 끝 톡 (깨지는 않는다) */
  /** 11/19 품종 펫 가구 쓰다듬기: 야옹(고양이)·한숨(강아지) + 품종 동작 두 장면 (움직임 줄이기면 소리만) */
  private petBreed(u: string, item: string, gain: number): void {
    this.sfx.play(isCatFurniture(item) ? "meow" : "dogSigh", gain);
    if (this.data0.reduced) return;
    this.flashVariant(u, "p1", BREED_PET_P1_MS);
    this.time.delayedCall(BREED_PET_P1_MS, () => this.flashVariant(u, "p2", BREED_PET_P2_MS));
  }

  private petDog(u: string, gain: number): void {
    this.sfx.play("dogSigh", gain);
    if (!this.data0.reduced) this.flashVariant(u, "wag", 520);
  }

  /** 잠자는 강아지 머리 위로 작은 z가 하나 떠올라 사라진다 */
  private floatZ(u: string): void {
    const v = this.views.get(u);
    if (!v) return;
    const flip = v.img.flipX;
    // 그림 원점 = 왼쪽 아래. 얼굴은 왼쪽(뒤집으면 오른쪽) 6px 언저리, 정수리는 바닥에서 9px 위
    const x = Math.round(v.img.x + (flip ? 10 : 6));
    const y = Math.round(v.img.y - 12);
    const key = this.canvasTex("house-zzz", () => zzzGrid().toCanvas());
    const z = this.add.image(x, y, key).setDepth(v.img.depth + 1).setAlpha(0.95);
    this.tweens.add({ targets: z, x: x + (flip ? -5 : 5), y: y - 12, alpha: 0, duration: 1900, ease: "Sine.easeOut", onComplete: () => z.destroy() });
  }

  /** 덤불 흔들기 (두 번) + 부스럭 */
  private fxRummage(u: string, gain: number): void {
    this.sfx.play("rustle", gain);
    this.flashVariant(u, "shake", 220);
    if (!this.data0.reduced) this.time.delayedCall(330, () => this.flashVariant(u, "shake", 220));
  }

  /** 작은 점들이 피어오른다 (김·꽃가루·포자). glow면 밤에도 빛난다 */
  private fxPuffs(x: number, y: number, colors: number[], n: number, glow: boolean): void {
    if (this.data0.reduced) n = Math.min(n, 2);
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length];
      const dot = this.add
        .rectangle(x + (Math.random() - 0.5) * 12, y + (Math.random() - 0.5) * 4, 1.5, 1.5, c)
        .setDepth(glow ? DEPTH.lights + 1 : y + 30)
        .setAlpha(0.95);
      if (glow) dot.setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: dot,
        y: dot.y - 10 - Math.random() * 10,
        x: dot.x + (Math.random() - 0.5) * 8,
        alpha: 0,
        delay: i * 90,
        duration: this.data0.reduced ? 500 : 1300 + Math.random() * 600,
        ease: "Sine.easeOut",
        onComplete: () => dot.destroy(),
      });
    }
  }

  /** 반딧불 병을 열면 반딧불이 잠깐 날아다니다 사라진다 */
  private fxFireflies(u: string, x: number, y: number, gain: number): void {
    this.sfx.play("sparkle", gain);
    this.flashVariant(u, "open", 4200);
    const n = this.data0.reduced ? 2 : 6;
    for (let i = 0; i < n; i++) {
      const f = this.add.circle(x, y, 1.2, 0xe8ff9a).setDepth(DEPTH.lights + 1).setBlendMode(Phaser.BlendModes.ADD);
      const hops = this.data0.reduced ? 1 : 4;
      const path: Phaser.Types.Tweens.TweenBuilderConfig[] = [];
      for (let k = 0; k < hops; k++) path.push({ targets: f, x: x + (Math.random() - 0.5) * 60, y: y - 6 - Math.random() * 30, duration: 700 + Math.random() * 300, ease: "Sine.easeInOut" });
      this.tweens.chain({ targets: f, tweens: [...path, { targets: f, x, y, alpha: 0, duration: 600 }], onComplete: () => f.destroy() });
    }
  }

  /** 켜고 끄는 것 반영 (내가 했으면 gain 1, 다른 사람이면 거리 감쇠) */
  private applyToggle(u: string, use: UseKind, on: number, gain: number): void {
    this.toggles.set(u, on);
    if (use === "window") {
      this.updateWindows();
      this.sfx.play("creak", gain);
      if (on) this.nextAmbient = this.time.now + 400;
      return;
    }
    this.refreshVariant(u);
    if (use === "cxToggle") {
      // 11/27 캠핑장 전용 가구: 밤 빛을 다시 계산하고 그 가구 소리 (기본 딸깍)
      this.applyLights();
      this.sfx.play(CX_ACT[this.views.get(u)?.p.i ?? ""]?.toggle?.sfx ?? "click", gain);
      return;
    }
    if (use === "light") {
      // 석등·촛대: 값 1 = 꺼짐. 밤 조명(빛 번짐)도 다시 계산
      this.applyLights();
      this.sfx.play(on ? "page" : "fireOn", gain * 0.6);
      return;
    }
    if (use === "fire") this.sfx.play(on ? "fireOn" : "pop", gain);
    else this.sfx.play("click", gain);
  }

  private openFridge(u: string, gain: number): void {
    this.openUntil.set(u, this.time.now + 1600);
    this.refreshVariant(u);
    this.sfx.play("fridge", gain);
    this.time.delayedCall(1650, () => this.refreshVariant(u));
  }

  private water(u: string): void {
    const id = this.data0.house.id;
    housingApi
      .water(id, u)
      .then((r) => {
        if (!this.scene.isActive()) return;
        this.setPlants(r.plants, r.now);
        this.sfx.play("pour");
        this.emote("drop");
        this.notice(`화분에 물을 줬어요. ${Math.round(GROW_MS / 60_000)}분쯤 지나면 쑥 자라요.`);
        this.emitUse(u, 1);
      })
      .catch((e) => this.notice(errorMessage(e)));
  }

  /** 방 입장: 저장된 불·스탠드·라디오·창문 상태를 받아 조용히 맞춘다 */
  private loadStates(): void {
    housingApi
      .states(this.data0.house.id)
      .then((r) => {
        if (!this.scene.isActive()) return;
        let win = false;
        let lit = false;
        for (const [u, a] of Object.entries(r.states)) {
          const use = this.useByU.get(u);
          // 12/5 수족관 미니어처(aquarium)도 — 들여다보기 창에서 바꾼 뒤 다시 읽을 때는 stateTouched를 보지 않는다
          if (use === "aquarium") {
            this.toggles.set(u, a);
            this.refreshVariant(u);
            continue;
          }
          if (this.stateTouched.has(u) || (use !== "radio" && use !== "fire" && use !== "lamp" && use !== "window" && use !== "light" && use !== "cxToggle")) continue;
          this.toggles.set(u, a);
          if (use === "window") win = true;
          else this.refreshVariant(u);
          if (use === "light" || use === "cxToggle") lit = true;
        }
        if (win) this.updateWindows();
        if (lit) this.applyLights();
      })
      .catch(() => undefined);
  }

  /**
   * 바꾼 상태를 서버에 남긴다 (나갔다 와도·나중에 온 사람도 그대로). 11/27 연타는 마지막 값만: 마지막으로 누르고 STATE_SAVE_IDLE ms 동안
   * 조용하면 보낸다 (예전엔 첫 누름 600ms 뒤 한 번 — 연달아 켜고 끄면 마지막 저장이 빠지곤 했다)
   */
  private saveState(u: string, a: number): void {
    this.stateTouched.add(u);
    this.statePending.set(u, a);
    if (this.stateTimer !== null) clearTimeout(this.stateTimer);
    this.stateTimer = setTimeout(() => this.flushStates(), STATE_SAVE_IDLE);
  }

  /** 모아 둔 상태를 보낸다: 가구마다 마지막 값 하나씩, 한 번에 몰리지 않게 차례로 */
  private flushStates(): void {
    if (this.stateTimer !== null) clearTimeout(this.stateTimer);
    this.stateTimer = null;
    const id = this.data0.house.id;
    const batch = [...this.statePending];
    this.statePending.clear();
    void (async () => {
      for (const [u, a] of batch) await this.sendState(id, u, a);
    })();
  }

  /**
   * 상태 하나 저장. 요청이 많다(429)·서버 오류(5xx)·연결 끊김이면 한 번만 다시 보낸다 (429면 서버가 준 Retry-After만큼 기다려서).
   * 그사이 같은 가구를 또 바꿨으면 새 값이 곧 가므로 그만둔다. 다시 보내도 실패하면 알림
   */
  private async sendState(id: string, u: string, a: number, retried = false): Promise<void> {
    try {
      await housingApi.setState(id, u, a);
    } catch (e) {
      if (this.statePending.has(u)) return;
      const status = e instanceof ApiRequestError ? e.status : 0;
      if (!retried && (status === 429 || status === 0 || status >= 500)) {
        const wait = e instanceof ApiRequestError && e.retryAfter ? e.retryAfter * 1000 : 1200;
        await new Promise((r) => setTimeout(r, Math.min(5000, wait)));
        if (this.statePending.has(u)) return;
        return this.sendState(id, u, a, true);
      }
      if (this.scene.isActive()) this.notice("가구 상태를 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    }
  }

  private loadPlants(): void {
    housingApi
      .plants(this.data0.house.id)
      .then((r) => this.scene.isActive() && this.setPlants(r.plants, r.now))
      .catch(() => undefined);
  }

  private setPlants(plants: Record<string, PlantState>, serverNow: number): void {
    // 서버 시각과 내 시계 차이만큼 기록을 옮겨 둔다 (단계 계산은 내 시계로)
    const skew = Date.now() - serverNow;
    this.plants = Object.fromEntries(Object.entries(plants).map(([u, s]) => [u, { n: s.n, at: s.at + skew }]));
    for (const p of this.work.items) if (p.i === "pot") this.refreshVariant(p.u);
  }

  /**
   * 돌린 침대에 누운 사람: 누운 자세 그림을 침대 방향대로 눕힌다 (머리가 베개 쪽). 아바타 그림은 매 프레임 각도를 0으로 되돌리므로
   * 아바타 갱신 뒤 여기서 다시 기울인다 (나와 같은 방 사람 모두)
   */
  private tiltLying(): void {
    const tiltOf = (id: string | null | undefined) => (id ? (this.spots.find((s) => s.id === id)?.tilt ?? 0) : 0);
    const mine = this.using && this.player.anchored ? this.using.spot.tilt ?? 0 : 0;
    if (mine) this.player.sprite.setAngle(mine);
    if (this.presence) for (const r of this.presence.remotes.values()) {
      const t = r.stateId === STATE.lie || r.stateId === STATE.hammock ? tiltOf(r.seatId) : 0;
      // 11/26 캠핑장 침대에 누운 사람은 그 침대 이불 덮개로 (마을 침대는 보라 이불)
      if (r.stateId === STATE.lie) r.view.setLieCover((r.seatId ? this.spots.find((x) => x.id === r.seatId)?.cover : undefined) ?? "quilt");
      if (t) r.view.sprite.setAngle(t);
      // 11/16 집 안 해먹에 누운 사람: 해먹 가구 그림(기둥) 앞에
      if (r.stateId === STATE.hammock) {
        const s = r.seatId ? this.spots.find((x) => x.id === r.seatId) : undefined;
        r.view.setHammockSkin(s?.kind === "hammockIn" ? "sea" : "village");
        if (s?.kind === "hammockIn") {
          r.view.depthOverride = hammockDepth(s);
          r.view.sprite.setDepth(r.view.depthOverride);
        }
      }
    }
    this.refreshHammocks();
  }

  /** 11/16 누가 누운 해먹 (나·같은 방 사람)의 배치 id */
  private hammockBusy(): Set<string> {
    const busy = new Set<string>();
    if (this.using?.spot.kind === "hammockIn" && this.player.state === "hammock") busy.add(this.using.spot.u);
    if (this.presence)
      for (const r of this.presence.remotes.values()) {
        if (r.stateId !== STATE.hammock || !r.seatId) continue;
        const s = this.spots.find((x) => x.id === r.seatId);
        if (s?.kind === "hammockIn") busy.add(s.u);
      }
    return busy;
  }

  /** 해먹 가구 그림: 누가 누우면 기둥만 (줄·천·몸은 누운 사람 그림이 그린다 — 마을 해먹과 같다) */
  private refreshHammocks(): void {
    for (const v of this.views.values()) if (v.p.i === "sea_hammock") this.refreshVariant(v.p.u);
  }

  /**
   * 연못가에 걸터앉은 사람(나·같은 방 사람): 연못 그림보다 앞에 그리고, 물에 잠긴 발끝은 물빛 조각으로 덮는다.
   * 아바타 갱신 뒤에 부른다: 다른 사람 그림은 갱신 때마다 깊이를 되돌리므로 그림 깊이를 바로 맞추고, 내 캐릭터는 일어나면 되돌린다
   */
  private updatePondSitters(): void {
    const seen = new Set<string>();
    const place = (key: string, view: { depthOverride: number | null; sprite: Phaser.GameObjects.Sprite }, seat: PondSeat & { u: string }) => {
      const depth = (this.views.get(seat.u)?.img.depth ?? seat.y) + 1;
      view.depthOverride = depth;
      view.sprite.setDepth(depth);
      seen.add(key);
      if (!seat.cover) return;
      let g = this.pondFeet.get(key);
      if (!g) {
        g = this.add.graphics();
        this.pondFeet.set(key, g);
      }
      // 발끝을 덮는 물 (가로로 납작한 조각 + 밝은 물결 한 줄)
      const water = this.night ? 0x2b465e : 0x47727a;
      const wide = seat.side === 1;
      g.clear();
      g.fillStyle(water, 0.92);
      g.fillEllipse(seat.foot.x, seat.foot.y + 1, wide ? 12 : 7, 4);
      g.fillStyle(this.night ? 0xa8b8d0 : 0xd6eeea, 0.7);
      g.fillRect(seat.foot.x - (wide ? 4 : 2), seat.foot.y - 1, wide ? 8 : 4, 1);
      g.setDepth(depth + 1);
    };
    const near = (x: number, y: number) => this.pondSeatList.find((s) => Math.abs(s.x - x) <= 2 && Math.abs(s.y - y) <= 2);
    // 나: 일어나면 끝
    const me = this.pondSit;
    if (me) {
      if (this.player.state === "sitGround" && Math.abs(this.player.x - me.x) <= 2 && Math.abs(this.player.y - me.y) <= 2) place("me", this.player.view, me);
      else {
        this.pondSit = null;
        this.player.view.depthOverride = null;
      }
    }
    if (this.presence)
      for (const [sid, r] of this.presence.remotes) {
        const seat = r.stateId === STATE.sitGround ? near(r.x, r.y) : undefined;
        if (seat) place(String(sid), r.view, seat);
      }
    for (const [key, g] of this.pondFeet)
      if (!seen.has(key)) {
        g.destroy();
        this.pondFeet.delete(key);
      }
  }

  /** 1인 자리에 앉기·눕기·읽기·욕조 (서버 점유 요청과 동시에 자리로) */
  // ── 11/27 캠핑장 전용 자리 드나들기 (CxSeat enter — 벙커 침대 위층은 사다리로 오르내리고, 아래층은 열린 쪽에서 들어간다) ──
  // 길을 지나는 동안은 몸 충돌을 끄고 길을 따라 옮긴다. 걷기 자세·방향·위치는 평소 MOVE 그대로 나가 다른 사람 화면도 같은 길로 보이고,
  // 깊이는 길 구간마다 가구 그림 앞(앞쪽 사다리)·뒤(먼 쪽 사다리) — 다른 사람도 길 위에 있으면 같은 깊이 (cxEnterDepths)
  private cxTransit: { spot: HouseSpot; pts: CxEnterStep[]; t0: number; out: boolean; pre: { x: number; y: number } } | null = null;
  private cxPaths: { spots: readonly HouseSpot[]; map: Map<string, { path: CxEnterStep[]; blocked: boolean; ladder: boolean }> } | null = null;
  private cxOpen: { targets: readonly HouseTarget[]; list: HouseTarget[] } | null = null;
  /** 덮개 없이 누운 모습 (자리로 미끄러지는 동안 — 그림 파일 coverArt.cx_bare는 빈 그림) */
  private static readonly CX_BARE = cxCoverName("cx_bare", 0);

  /**
   * 그 자리의 드나드는 길 (월드 좌표, 걸어 들어가는 차례)과 막혔는지 (걸어 지나는 바닥 점이 벽·다른 가구에 막힘 — footBlocked).
   * 배치가 바뀌면 다시 (몸 상자를 다시 만든 뒤 처음 물을 때 계산). 길이 없으면 null
   */
  private cxEnterInfo(s: HouseSpot): { path: CxEnterStep[]; blocked: boolean; ladder: boolean } | null {
    if (this.cxPaths?.spots !== this.spots) this.cxPaths = { spots: this.spots, map: new Map() };
    const hit = this.cxPaths.map.get(s.id);
    if (hit) return hit.path.length ? hit : null;
    const p = this.views.get(s.u)?.p;
    const def = p ? furnitureById(p.i) : undefined;
    const seats = p ? CX_ACT[p.i]?.seats : undefined;
    let info = { path: [] as CxEnterStep[], blocked: false, ladder: false };
    if (p && def && seats) {
      const fp = footprint(def, p.r);
      const d = (def.spin && p.r >= SPIN_R0 ? spinDir(p.r) : 0) as 0 | 1 | 2 | 3;
      const L = this.tileX(p.x);
      const Tp = this.tileY(p.y);
      const seat = seats(d, fp.w * T, fp.h * T).find((q) => L + q.x === s.x && Tp + q.y === s.y);
      const path = (seat?.enter ?? []).map((q) => ({ ...q, x: L + q.x, y: Tp + q.y }));
      if (path.length) info = { path, blocked: cxEnterBlocked(path, this.footBlocked(), { x0: L, y0: Tp, x1: L + fp.w * T, y1: Tp + fp.h * T }), ladder: path.some((q) => q.climb) };
    }
    this.cxPaths.map.set(s.id, info);
    return info.path.length ? info : null;
  }

  /** 지나갈 수 있는 드나드는 길 (막혔으면 null — 사다리 없는 자리는 예전처럼 바로 자리로) */
  private cxEnterPath(s: HouseSpot): CxEnterStep[] | null {
    const info = this.cxEnterInfo(s);
    return info && !info.blocked ? info.path : null;
  }

  /** E 대상: 사다리 길이 막힌 자리(벽에 붙은 벙커 위층 등)는 내놓지 않는다 */
  private cxOpenTargets(): readonly HouseTarget[] {
    if (this.cxOpen?.targets !== this.targets)
      this.cxOpen = {
        targets: this.targets,
        list: this.targets.filter((t) => {
          const info = t.spot ? this.cxEnterInfo(t.spot) : null;
          return !(info?.blocked && info.ladder);
        }),
      };
    return this.cxOpen.list;
  }

  /** 드나드는 길이 있는 자리면 길 첫 점까지 걸어가 길을 지난 뒤 자리에 든다 (도착하면 enterSpotNow) */
  private cxEnterStart(s: HouseSpot): boolean {
    const path = this.cxEnterPath(s);
    if (!path) return false;
    const now = this.time.now;
    if (this.player.sitting) this.player.stand(now, NO_SEATS);
    // 길 첫 점까지는 가구를 가로지르지 않게 둘레(차지 칸 바깥 6px)로 돌아간다
    const p = this.views.get(s.u)?.p;
    const def = p ? furnitureById(p.i) : undefined;
    const fp = p && def ? footprint(def, p.r) : null;
    const me = { x: this.player.x, y: this.player.y };
    const box = p && fp ? { x0: this.tileX(p.x) - 6, y0: this.tileY(p.y) - 6, x1: this.tileX(p.x + fp.w) + 6, y1: this.tileY(p.y + fp.h) + 6 } : null;
    // 집 안 발 자리 격자로 다른 가구·벽을 피해 걷는 길 (못 찾으면 그 가구 둘레로)
    const wb = this.physics.world.bounds;
    const fb = this.footBlocked();
    // 가구 옆을 스치지 않게 좌우 2px 여유
    const route = cxWalkRoute(me, path[0], (x, y) => fb(x, y) || fb(x - 2, y) || fb(x + 2, y), { x0: wb.x, y0: wb.y, x1: wb.right, y1: wb.bottom });
    const around = route ? route.slice(0, -1) : box ? cxDetour(me, path[0], box) : [];
    this.cxTransit = { spot: s, pts: [me, ...around, ...path], t0: now, out: false, pre: { x: path[0].x, y: path[0].y } };
    return true;
  }

  /** 드나드는 길이 있는 자리에서 일어나면 길을 거꾸로 지나 첫 점에 내려선다 (앉은·누운 자세는 이미 푼 뒤) */
  private cxExitStart(u: Using): boolean {
    const path = this.cxEnterPath(u.spot);
    if (!path) return false;
    // 앞으로 갈 때 구간 i(점 i−1 → i)의 사다리·뒤 표시를 거꾸로 갈 때도 같은 구간에 (자리 → 마지막 점은 가구 그림 앞(먼 쪽이면 뒤)으로 걷기)
    const back: CxEnterStep[] = [{ x: u.spot.x, y: u.spot.y }];
    for (let i = path.length - 1; i >= 0; i--) {
      const seg = path[i + 1] ?? (path[i].behind ? { behind: true } : { front: true });
      back.push({ x: path[i].x, y: path[i].y, ...(seg.climb ? { climb: true } : {}), ...(seg.behind ? { behind: true } : {}), ...(seg.front ? { front: true } : {}) });
    }
    this.cxTransit = { spot: u.spot, pts: back, t0: this.time.now, out: true, pre: u.pre };
    return true;
  }

  /** 매 프레임 (플레이어 이동 대신): 길을 지나는 중이면 위치·자세·깊이를 옮기고 true */
  private stepCxTransit(time: number): boolean {
    const tr = this.cxTransit;
    if (!tr) return false;
    const pl = this.player;
    const at = cxEnterAt(tr.pts, time - tr.t0);
    pl.body.enable = false;
    pl.sprite.setPosition(at.x, at.y);
    pl.state = at.done ? "idle" : "walk";
    // 사다리는 사다리를 보고(뒷모습) 오르내린다
    if (!at.done) pl.dir = at.climb ? DIR.up : Math.abs(at.dx) > Math.abs(at.dy) ? (at.dx < 0 ? DIR.left : DIR.right) : at.dy < 0 ? DIR.up : DIR.down;
    pl.view.apply(pl.state, pl.dir, time);
    pl.view.depthOverride = cxEnterDepth(at, at.y, this.views.get(tr.spot.u)?.img.depth ?? at.y, this.oy - 1);
    if (at.done) {
      this.cxTransit = null;
      if (tr.out) {
        pl.view.depthOverride = null;
        pl.warp(at.x, at.y, time, NO_SEATS);
      } else this.enterSpotNow(tr.spot, tr.pre);
    }
    return true;
  }

  /** 아바타 갱신 뒤: 드나드는 길 위에 선 다른 사람도 그 구간 깊이 (사다리 앞·뒤) · 자리로 미끄러지는 동안은 덮개 없이 */
  private cxEnterDepths(): void {
    // 사다리 꼭대기에서 자리로 미끄러지는 0.14초 동안 덮개가 몸을 따라 떠다니지 않게: 자리에 닿으면 덮개
    const settle = (s: HouseSpot | undefined, sprite: { x: number; y: number }, view: { setLieCover(c: LieCover): void }) => {
      if (!s?.cover || !this.cxEnterPath(s)) return;
      view.setLieCover(Math.hypot(sprite.x - s.x, sprite.y - s.y) < 0.75 ? s.cover : HouseScene.CX_BARE);
    };
    if (this.using?.spot.kind === "bed" && this.player.anchored) settle(this.using.spot, this.player.sprite, this.player.view);
    if (!this.presence) return;
    for (const r of this.presence.remotes.values()) if (r.stateId === STATE.lie && r.seatId) settle(this.spots.find((x) => x.id === r.seatId), r.view.sprite, r.view);
    for (const r of this.presence.remotes.values()) {
      if (r.stateId !== STATE.walk && r.stateId !== STATE.idle) continue;
      for (const s of this.spots) {
        const path = this.cxEnterPath(s);
        // 길 + 마지막 점 → 자리 구간 (일어나 사다리 꼭대기로 걷는 길)
        const last = path?.[path.length - 1];
        const seg = path && last && cxEnterSeg([...path, { x: s.x, y: s.y, ...(last.behind ? { behind: true } : { front: true }) }], r.x, r.y);
        const depth = seg ? cxEnterDepth(seg, r.y, this.views.get(s.u)?.img.depth ?? r.y, this.oy - 1) : null;
        if (depth === null) continue;
        r.view.depthOverride = depth;
        r.view.sprite.setDepth(depth);
        break;
      }
    }
  }

  // ── 11/27 고르는 자리 (CxSeat pick — 벙커 침대 위칸·아래칸): 둘 이상 비었으면 E에 작은 말풍선으로 고른다 ──
  // PC = ↑·↓ 또는 1·2 로 고르고 E, 또는 누르기. 폰 = 누르기. Esc·옆으로 움직이기·멀어지기·점프·X = 그만. 고른 뒤는 평소 자리 들기(enterSpot)
  private cxSeats: { spots: readonly HouseSpot[]; map: Map<string, CxSeat | null> } | null = null;
  private cxChoice: {
    spots: HouseSpot[];
    sel: number;
    at: { x: number; y: number };
    anchor: { x: number; y: number };
    box: Phaser.GameObjects.Container;
    mark: Phaser.GameObjects.Graphics;
    texts: Phaser.GameObjects.BitmapText[];
    w: number;
    h: number;
    rowY: number[];
    rowH: number;
  } | null = null;

  /** 그 자리의 종류 파일 자리 선언 (pick 이름 등) */
  private cxSeatOf(s: HouseSpot): CxSeat | null {
    if (this.cxSeats?.spots !== this.spots) this.cxSeats = { spots: this.spots, map: new Map() };
    if (this.cxSeats.map.has(s.id)) return this.cxSeats.map.get(s.id) ?? null;
    const p = this.views.get(s.u)?.p;
    const def = p ? furnitureById(p.i) : undefined;
    const seats = p ? CX_ACT[p.i]?.seats : undefined;
    let seat: CxSeat | null = null;
    if (p && def && seats) {
      const fp = footprint(def, p.r);
      const d = (def.spin && p.r >= SPIN_R0 ? spinDir(p.r) : 0) as 0 | 1 | 2 | 3;
      const L = this.tileX(p.x);
      const Tp = this.tileY(p.y);
      seat = seats(d, fp.w * T, fp.h * T).find((q) => L + q.x === s.x && Tp + q.y === s.y) ?? null;
    }
    this.cxSeats.map.set(s.id, seat);
    return seat;
  }

  /** 그 대상 가구의 고르는 자리들 (안내하는 자리 중 pick 이름이 있는 것 — 둘 이상일 때만) */
  private cxPickGroup(t: HouseTarget): HouseTarget[] | null {
    if (!t.spot || !this.cxSeatOf(t.spot)?.pick) return null;
    const g = this.cxOpenTargets().filter((x) => x.u === t.u && x.spot && this.cxSeatOf(x.spot)?.pick);
    return g.length >= 2 ? g : null;
  }

  /** E: 빈 자리가 둘 이상이면 고르는 말풍선, 하나면 그 자리로, 없으면 「누가 쓰고 있어요」 */
  private cxPickStart(t: HouseTarget, group: HouseTarget[]): void {
    const free = group.filter((x) => !this.takenByOther(x.spot!.id));
    if (!free.length) return this.notice(SPOT_TAKEN_TOAST[t.spot!.kind]);
    if (free.length === 1) return this.enterSpot(free[0].spot!);
    const spots = free.map((x) => x.spot!);
    const touch = isTouchUi();
    const labels = spots.map((sp, i) => `${touch ? "" : `${i + 1} `}${this.cxSeatOf(sp)?.pick ?? ""}`);
    const hint = touch ? "" : `${keyName("E")} 고르기 · Esc 그만`;
    this.data0.atlas.ensure(labels.join("") + hint);
    const PAD = 4;
    const MARK = 7;
    const rowH = FONT_PX + 3;
    const texts = labels.map((l) => this.add.bitmapText(0, 0, FONT_KEY, l, FONT_PX).setOrigin(0, 0));
    const hintText = hint ? this.add.bitmapText(0, 0, FONT_KEY, hint, FONT_PX).setOrigin(0, 0).setTint(0xa8a49a) : null;
    const w = Math.ceil(Math.max(...texts.map((x) => x.width + MARK), hintText ? hintText.width : 0)) + PAD * 2;
    const rowY = texts.map((_, i) => PAD + i * rowH);
    const h = PAD * 2 + texts.length * rowH + (hintText ? rowH : 0);
    texts.forEach((x, i) => x.setPosition(PAD + MARK, rowY[i] + 1));
    hintText?.setPosition(PAD, PAD + texts.length * rowH + 1);
    const bg = this.add.graphics();
    bg.fillStyle(0x1c1814, 0.94).fillRoundedRect(0, 0, w, h, 3);
    bg.lineStyle(1, 0xe8d8b0, 0.9).strokeRoundedRect(0.5, 0.5, w - 1, h - 1, 3);
    // 말풍선 꼬리 (가구 쪽)
    bg.fillStyle(0x1c1814, 0.94).fillTriangle(w / 2 - 3, h - 0.5, w / 2 + 3, h - 0.5, w / 2, h + 3);
    const mark = this.add.graphics();
    const box = this.add.container(0, 0, [bg, ...texts, ...(hintText ? [hintText] : []), mark]).setDepth(DEPTH.labels + 1);
    const r = t.rect;
    this.cxChoice = { spots, sel: 0, at: { x: this.player.x, y: this.player.y }, anchor: { x: (r.x0 + r.x1) / 2, y: r.y0 - Math.min(16, artUp(t.item) + 2) - 4 }, box, mark, texts, w, h, rowY, rowH };
    this.cxPickMark();
    this.game.canvas.addEventListener("pointerdown", this.onPickDown);
    // 잡기 단계에서 먼저 받는다: Esc가 설정 창(GameShell)까지 가지 않게
    window.addEventListener("keydown", this.onPickKey, true);
    this.player.faceTo((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, this.time.now);
    this.sfx.play("click", 0.5);
  }

  /** 고른 줄 표시 (작은 삼각형 + 글자 밝게) */
  private cxPickMark(): void {
    const c = this.cxChoice;
    if (!c) return;
    c.mark.clear().fillStyle(0xffe39a, 1);
    const y = c.rowY[c.sel] + Math.floor(c.rowH / 2);
    c.mark.fillTriangle(5, y - 3, 5, y + 3, 9, y);
    c.texts.forEach((o, i) => o.setTint(i === c.sel ? 0xffe39a : 0xd8d0c0));
  }

  private cxPickClose(): void {
    const c = this.cxChoice;
    if (!c) return;
    this.cxChoice = null;
    c.box.destroy(true);
    this.game.canvas.removeEventListener("pointerdown", this.onPickDown);
    window.removeEventListener("keydown", this.onPickKey, true);
  }

  private cxPickConfirm(): void {
    const c = this.cxChoice;
    if (!c) return;
    const s = c.spots[c.sel];
    this.cxPickClose();
    if (this.takenByOther(s.id)) return this.notice(SPOT_TAKEN_TOAST[s.kind]);
    this.enterSpot(s);
  }

  /** 매 프레임 (이동 전): 고르는 중이면 이동은 막는다 (↑·↓는 onPickKey가 고른다). 옆으로 움직이거나(폰은 조이스틱 아무 쪽) 멀어지면 그만 */
  private cxPickMove(): void {
    const c = this.cxChoice;
    if (!c) return;
    if (this.editing || this.using || this.cxTransit || this.data0.input.isBlocked) return this.cxPickClose();
    const m = this.move;
    const touch = isTouchUi();
    if (Math.abs(m.ax) > 0.5 || (touch && Math.hypot(m.ax, m.ay) > 0.3) || Math.hypot(this.player.x - c.at.x, this.player.y - c.at.y) > 20) return this.cxPickClose();
    m.ax = m.ay = 0;
  }

  /** 말풍선 자리·크기 (화면 확대와 상관없이 같은 크기 — 안내 글자와 같은 배율 s) */
  private cxPickDraw(s: number): void {
    const c = this.cxChoice;
    if (!c) return;
    c.box.setScale(s).setPosition(Math.round(c.anchor.x - (c.w * s) / 2), c.anchor.y - (c.h + 3) * s);
  }

  /** 고르는 중 키: E = 고르기, 1·2 = 그 줄, 점프·X = 그만 */
  private cxPickKey(a: KeyAction): void {
    const c = this.cxChoice;
    if (!c) return;
    if (a === "interact") return this.cxPickConfirm();
    if (a === "wave" || a === "cheer") {
      c.sel = Math.min(c.spots.length - 1, a === "wave" ? 0 : 1);
      this.cxPickMark();
      return;
    }
    if (a === "jump" || a === "sit") this.cxPickClose();
  }

  /** Esc = 그만, ↑·↓(W·S) = 위·아래 줄 (누를 때마다 한 줄 — 매 프레임 이동 값으로 보면 짧게 누른 키를 놓친다) */
  private onPickKey = (e: KeyboardEvent) => {
    const c = this.cxChoice;
    if (!c || e.repeat) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      return this.cxPickClose();
    }
    const dir = e.code === "ArrowUp" || e.code === "KeyW" ? -1 : e.code === "ArrowDown" || e.code === "KeyS" ? 1 : 0;
    if (!dir) return;
    c.sel = Math.max(0, Math.min(c.spots.length - 1, c.sel + dir));
    this.cxPickMark();
  };

  /** 말풍선 줄을 누르면 그 자리로, 밖을 누르면 그만 */
  private onPickDown = (e: PointerEvent) => {
    const c = this.cxChoice;
    if (!c || e.button > 0) return;
    const w = this.worldPoint(e);
    const k = c.box.scaleX;
    const lx = (w.x - c.box.x) / k;
    const ly = (w.y - c.box.y) / k;
    const i = lx >= 0 && lx <= c.w ? c.rowY.findIndex((y) => ly >= y && ly < y + c.rowH) : -1;
    if (i < 0) return this.cxPickClose();
    c.sel = i;
    this.cxPickConfirm();
  };

  private enterSpot(s: HouseSpot): void {
    if (this.cxEnterStart(s)) return;
    this.enterSpotNow(s);
  }

  private enterSpotNow(s: HouseSpot, at?: { x: number; y: number }): void {
    const now = this.time.now;
    const pre = at ?? { x: this.player.x, y: this.player.y };
    if (s.kind === "chair") {
      this.player.sit({ id: s.id, furnitureId: s.u, x: s.x, y: s.y, facing: s.facing }, now, this.seatReq);
      // 11/27 깊이를 따로 정한 자리 (캠핑장 전용 가구 depthY)
      if (s.depth !== undefined) this.player.view.depthOverride = s.depth;
    } else if (s.kind === "hammockIn") {
      // 11/16 바닷가 세트 해먹: 마을 해먹과 같은 누운 그림 (줄·천·몸이 함께 흔들린다). 가구 그림은 기둥만 남긴다 (baseVariantOf)
      // 이 해먹 무늬(산호·조개·물빛 띠)로 눕는다 — 다른 사람 화면도 같은 무늬 (tiltLying)
      this.player.view.setHammockSkin("sea");
      this.player.attach("hammock", s.x, s.y, hammockDepth(s), now, this.seatReq, s.id);
      this.seatReq.sit(s.id);
      this.refreshHammocks();
    } else {
      const kind = s.kind === "bed" ? "lie" : s.kind === "book" ? "read" : "bath";
      // 11/26 캠핑장 침대는 그 침대 이불 덮개 (interact houseSpots cover), 마을 침대는 보라 이불
      if (kind === "lie") this.player.view.setLieCover(s.cover ?? "quilt");
      this.player.attach(kind, s.x, s.y, s.depth ?? s.y + INDOOR_FRONT, now, this.seatReq, s.id);
      this.seatReq.sit(s.id);
    }
    this.using = { spot: s, pre, at: now, next: now + 300, note: 0 };
    if (s.use === "lie") this.sfx.play("sheet");
    else if (s.use === "bath") this.sfx.play("splash");
    else if (s.use === "read") {
      const i = Math.floor(Math.random() * BOOK_LINES.length);
      this.sfx.play("page");
      this.player.view.say(BOOK_LINES[i], performance.now());
      this.emitUse(s.u, i);
    } else if (s.use === "piano") this.notice(isTouchUi() ? `${keyJosa("E", "를")} 누를 때마다 한 음씩 연주해요. 움직이면 일어나요.` : "숫자 1~8로 건반을 누르거나 E로 한 음씩 연주해요. 움직이면 일어나요.");
  }

  /**
   * 따라 들어온 친구 옆으로: 방에 친구(이름)가 보이면 둘레의 걸을 수 있는 칸(방 안, 벽·가구에 안 닿는 곳, 다른 사람과 안 겹치는 곳)으로
   * 순간이동하고 서버에도 알린다(warp). FOLLOW_WAIT_MS 안에 못 찾으면 안내만
   */
  private tryFollow(time: number): void {
    const f = this.follow;
    const pres = this.presence;
    if (!f || !pres) return;
    if (time > f.until) {
      this.follow = null;
      bridge.emit("friend:notice", { message: `집 안에서 ${f.name}님을 찾지 못했어요. 방금 나갔을 수 있어요.` });
      return;
    }
    if (!pres.client.online) return;
    const friend = findFollowed(pres.remotes.values(), f.name);
    if (!friend) return;
    this.follow = null;
    if (this.using) this.exitSpot();
    const others = [...pres.remotes.values()].map((r) => ({ x: r.x, y: r.y }));
    const spot = besideFriend({ x: friend.x, y: friend.y }, others, this.footBlocked());
    this.player.warp(spot.x, spot.y, time, NO_SEATS);
    this.player.faceTo(friend.x, friend.y, time);
    pres.client.warp(spot.x, spot.y);
    bridge.emit("friend:notice", { message: FRIEND_ARRIVED });
  }

  /** 발 상자(8×5)가 방 밖이거나 벽·가구에 닿으면 막힌 칸 (친구 옆 서기·일어나 설 자리) */
  private footBlocked(): (x: number, y: number) => boolean {
    const boxes: { x: number; y: number; w: number; h: number }[] = [];
    for (const g of [this.wallBodies, this.itemBodies])
      for (const z of g.getChildren()) {
        const b = (z as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody | null;
        if (b) boxes.push({ x: b.x, y: b.y, w: b.width, h: b.height });
      }
    const bounds = this.physics.world.bounds;
    return (x, y) =>
      x - 4 < bounds.x || x + 4 > bounds.right || y - 5 < bounds.y || y > bounds.bottom || boxes.some((b) => x - 4 < b.x + b.w && x + 4 > b.x && y - 5 < b.y + b.h && y > b.y);
  }

  /**
   * 일어나 설 자리 (game/logic/standUp): 앉기 전 자리가 비어 있으면 그대로, 다른 사람이 서 있거나 가구·벽에 막혔으면
   * 그 둘레·가구 앞쪽의 빈 칸 (11/19 "앉기 전 자리에 누가 있으면 안 내려가져요")
   */
  private standSpot(u: Using): { x: number; y: number } {
    const others = this.presence ? [...this.presence.remotes.values()].map((r) => ({ x: r.x, y: r.y })) : [];
    return standUpSpot(u.pre, { x: u.spot.x, y: u.spot.y }, others, this.footBlocked());
  }

  /** 자리에서 일어나 원래 서 있던 곳(막혔으면 그 둘레 빈 칸)으로 */
  /** 12/11 요리 바로 가기: 내 집 부엌 가구 (서서 E로 쓰는 자리 — 가구 앞 설 자리까지 걷고, 가구에 닿으면 요리 창). 남의 집은 없음 */
  private kitchenSpots(): CookGoSpot[] {
    if (!this.data0.mine) return [];
    return this.cxOpenTargets()
      .filter((t) => isCookKitchenItem(t.item))
      .map((t) => {
        const cx = (t.rect.x0 + t.rect.x1) / 2;
        const cy = (t.rect.y0 + t.rect.y1) / 2;
        const at = t.stand ?? { x: cx, y: t.rect.y1 + USE_NEAR / 2 };
        return {
          id: t.key,
          where: "kitchen" as const,
          x: at.x,
          y: at.y,
          face: { x: cx, y: cy },
          label: "부엌",
          name: furnitureById(t.item)?.name,
          near: (x: number, y: number) => rectDist(t.rect, x, y) <= USE_NEAR,
        };
      });
  }

  private exitSpot(): void {
    const u = this.using;
    if (!u) return;
    this.using = null;
    const now = this.time.now;
    if (this.player.sitting) this.player.stand(now, this.seatReq);
    else if (this.player.anchored) {
      this.player.leaveAnchor(now, true);
      this.seatReq.stand();
    }
    if (this.cxExitStart(u)) return;
    const to = this.standSpot(u);
    this.player.warp(to.x, to.y, now, NO_SEATS);
  }

  private onSeatDenied(id: string): void {
    if (this.using?.spot.id !== id) return;
    const kind = this.using.spot.kind;
    this.exitSpot();
    this.notice(SPOT_TAKEN_TOAST[kind]);
  }

  /** 피아노 한 음 (내가 침) */
  private playNote(i: number): void {
    const u = this.using;
    if (!u || u.spot.use !== "piano") return;
    const n = Math.max(0, Math.min(PIANO_NOTES - 1, i));
    this.sfx.note(n);
    this.emitUse(u.spot.u, n);
    if (Math.random() < 0.3) this.emote("note");
  }

  /** 다른 사람이 가구를 썼다 */
  private onRemoteUse(sid: Sid, u: string, a: number): void {
    const r = this.presence?.remotes.get(sid);
    const use = this.useByU.get(u);
    if (!use) return;
    const at = this.whereU(u) ?? (r ? { x: r.x, y: r.y } : null);
    const gain = at ? hearGain(Math.hypot(at.x - this.player.x, at.y - this.player.y)) : 0.5;
    const now = performance.now();
    // 11/27 캠핑장 전용 가구에 앉은 사람이 E (보드게임 주사위 — seatFx)
    if (use === "sit" || use === "lie") {
      const sf = CX_ACT[this.views.get(u)?.p.i ?? ""]?.seatFx;
      if (sf) return this.playFx(u, sf, a, gain, r?.view);
    }
    switch (use) {
      case "aquarium":
        // 12/5 집주인이 수조 미니어처를 바꿨다 → 저장된 상태를 다시 읽는다
        this.loadStates();
        return;
      case "piano":
        this.sfx.note(a, gain);
        return;
      case "read":
        if (r) r.view.say(BOOK_LINES[a % BOOK_LINES.length], now);
        this.sfx.play("page", gain);
        return;
      case "radio":
        this.stateTouched.add(u);
        this.toggles.set(u, a);
        this.refreshVariant(u);
        this.sfx.play("static", gain);
        if (a > 0) this.sfx.play("tune", gain);
        return;
      case "fire":
      case "lamp":
      case "window":
      case "light":
        this.stateTouched.add(u);
        this.applyToggle(u, use, a ? 1 : 0, gain);
        return;
      // 11/27 캠핑장 전용 가구: 값 그대로 (채널 돌리는 TV처럼 2 이상도)
      case "cxToggle": {
        this.stateTouched.add(u);
        // 같은 값이면 켜 둔 채로 쓰기 (노래하기) — 딸깍 소리 없이 연출만
        if ((this.toggles.get(u) ?? 0) !== a) this.applyToggle(u, use, a, gain);
        // 켰으면 그 사람 머리 위 연출·손에 든 물건도 (내 화면과 같은 길)
        const item = this.work.items.find((x) => x.u === u)?.i;
        if (item && cxLit(item, a)) {
          if (SEASON_FX[item]) this.playSeason(u, item, 0, gain, r?.view);
          if (r) this.fxHold(item, this.remoteHand(sid, r));
        }
        return;
      }
      case "fridge":
        this.openFridge(u, gain);
        r?.view.emote(SNACKS[a % SNACKS.length], now);
        return;
      case "pet":
        this.sfx.play("meow", gain);
        r?.view.emote("heart", now);
        return;
      case "dog":
        this.petDog(u, gain);
        r?.view.emote("heart", now);
        return;
      case "coffee":
        this.sfx.play("coffee", gain);
        r?.view.emote("coffee", now);
        return;
      case "vend":
        this.sfx.play("vend", gain);
        r?.view.emote(DRINKS[a % DRINKS.length], now);
        return;
      case "chime":
        this.sfx.play("chime", gain);
        r?.view.emote("note", now);
        return;
      case "clock":
        this.sfx.play("bong", gain);
        r?.view.emote("clock", now);
        return;
      case "water":
        this.sfx.play("pour", gain);
        r?.view.emote("drop", now);
        this.loadPlants();
        return;
      case "dip":
        this.fxDip(u, gain, (a % 4) as PondSide);
        r?.view.emote("drop", now);
        return;
      case "lean":
        this.sfx.play("rustle", gain * 0.4);
        return;
      case "rug":
        this.sfx.play("sheet", gain * 0.6);
        return;
      case "smell":
        this.sfx.play("sheet", gain * 0.6);
        r?.view.emote("flower", now);
        if (at) this.fxPuffs(at.x, at.y - 4, [0xf0a0c0, 0xf0e080, 0xf6f2e8], 5, false);
        return;
      case "tea":
        this.sfx.play("pour", gain);
        if (at) this.fxPuffs(at.x, at.y - 10, [0xf4f4f4], 4, false);
        r?.view.emote("coffee", now);
        return;
      case "scribble":
        this.sfx.play("marker", gain);
        this.flashVariant(u, "draw", 6000);
        r?.view.emote("idea", now);
        return;
      case "memo":
        this.sfx.play("page", gain);
        this.flashVariant(u, "memo", 6000);
        r?.view.emote("idea", now);
        return;
      case "squeak":
        this.sfx.play("squeak", gain);
        this.flashVariant(u, "squish", 350);
        r?.view.emote("laugh", now);
        return;
      case "straighten":
        this.sfx.play("creak", gain * 0.6);
        this.flashVariant(u, "tilt", 700);
        r?.view.say(FRAME_LINES[a % FRAME_LINES.length], now);
        return;
      case "rummage": {
        const find = BUSH_FINDS[a % BUSH_FINDS.length];
        this.fxRummage(u, gain);
        this.time.delayedCall(700, () => {
          r?.view.emote(find.emote, performance.now());
          r?.view.say(find.line, performance.now());
        });
        return;
      }
      case "spore":
        this.sfx.play("sparkle", gain);
        if (at) this.fxPuffs(at.x, at.y + 2, [0x9fe8d0, 0xc8fff0, 0xe8fff8], 9, true);
        return;
      case "firefly":
        if (at) this.fxFireflies(u, at.x, at.y, gain);
        r?.view.emote("wow", now);
        return;
      case "pray":
        this.flashVariant(u, "flower", 20_000);
        this.sfx.play("chime", gain * 0.4);
        r?.view.emote("flower", now);
        r?.view.say(PRAY_LINES[a % PRAY_LINES.length], now);
        return;
      // ── 11/16 바닷가 세트 ──
      case "surf":
        this.sfx.play("surf", gain);
        if (r) this.fxPuffs(r.x, r.y - 2, [0xcdf0ec, 0x8dd9de, 0xffffff], 6, false);
        r?.view.say(SURF_LINES[a % SURF_LINES.length], now);
        return;
      case "shell":
        this.sfx.play("surf", gain);
        r?.view.emote("tune", now);
        r?.view.say(SHELL_LINE, now);
        return;
      case "ring":
        this.sfx.play("sheet", gain * 0.7);
        this.flashVariant(u, "empty", RING_WEAR_MS);
        if (r) this.fxWornRing(() => (this.presence?.remotes.get(sid) === r ? { x: r.x, y: r.y, dir: r.netDir } : null));
        r?.view.emote("laugh", now);
        return;
      case "wheel":
        this.fxWheel(u, gain);
        r?.view.say(WHEEL_LINES[a % WHEEL_LINES.length], now);
        return;
      case "season": {
        const item = this.work.items.find((x) => x.u === u)?.i;
        if (item) this.playSeason(u, item, a, gain, r?.view);
        // 11/27 캠핑장 전용 가구 손에 들기도 같은 use 이벤트로 (같은 방 사람에게 보인다)
        if (item && r) this.fxHold(item, this.remoteHand(sid, r));
        return;
      }
      case "breed": {
        const item = this.work.items.find((x) => x.u === u)?.i;
        if (item) this.petBreed(u, item, gain);
        r?.view.emote("heart", now);
        return;
      }
    }
  }

  /** 배치 id의 가운데 (창문은 창 아래) */
  private whereU(u: string): { x: number; y: number } | null {
    const t = this.targets.find((x) => x.u === u);
    return t ? { x: (t.rect.x0 + t.rect.x1) / 2, y: (t.rect.y0 + t.rect.y1) / 2 } : null;
  }

  /** 매 프레임 가구 소리·불꽃·빛 */
  private tickUse(time: number): void {
    const p = this.player;
    // 내 자리 소리 (자판·거품·숨소리)
    const u = this.using;
    if (u && time >= u.next) {
      if (u.spot.use === "type") {
        this.sfx.play("key", 0.8);
        u.next = time + (Math.random() < 0.12 ? 500 + Math.random() * 700 : 70 + Math.random() * 110);
      } else if (u.spot.use === "bath") {
        this.sfx.play("bubble", 0.7);
        u.next = time + 500 + Math.random() * 900;
      } else if (u.spot.use === "lie") {
        if (time - u.at > 5000) this.sfx.play("snore", 0.6);
        u.next = time + 3500;
      } else if (u.spot.use === "massage") {
        // 11/20 안마의자: 앉아 있는 동안 덜덜덜 (등판이 엇갈린 그림을 짧게 번갈아)
        this.flashVariant(u.spot.u, "buzz", 260);
        u.next = time + 520;
      } else if (u.spot.use === "approve") {
        // 11/20 부장님 책상: 가끔 서류 넘기는 소리
        this.sfx.play("page", 0.5);
        u.next = time + 1800 + Math.random() * 1600;
      } else u.next = time + 1000;
    }
    // 다른 사람의 자리 소리 (자판·거품): 앉아 있는 자리로 안다
    if (this.presence) {
      for (const r of this.presence.remotes.values()) {
        const st = r.seatId ? this.spots.find((s) => s.id === r.seatId) : undefined;
        const use = st?.use;
        if (use !== "type" && use !== "bath" && use !== "massage") continue;
        const due = this.remoteTick.get(r.sid) ?? 0;
        if (time < due) continue;
        // 11/20 다른 사람이 앉은 안마의자도 덜덜덜 (소리 없이 그림만)
        if (use === "massage" && st) {
          this.flashVariant(st.u, "buzz", 260);
          this.remoteTick.set(r.sid, time + 520);
          continue;
        }
        const gain = hearGain(Math.hypot(r.x - p.x, r.y - p.y));
        if (use === "type") {
          this.sfx.play("key", 0.8 * gain);
          this.remoteTick.set(r.sid, time + (Math.random() < 0.12 ? 500 + Math.random() * 700 : 70 + Math.random() * 110));
        } else {
          this.sfx.play("bubble", 0.7 * gain);
          this.remoteTick.set(r.sid, time + 600 + Math.random() * 900);
        }
      }
    }
    // 벽난로: 불꽃 두 장 번갈아 + 타닥 소리
    if (time >= this.flameAt) {
      this.flameAt = time + 220;
      this.flameFrame ^= 1;
      for (const it of this.work.items) {
        if (it.i !== "fireplace" || !this.toggles.get(it.u)) continue;
        this.refreshVariant(it.u);
        const at = this.whereU(it.u);
        if (at && Math.random() < 0.45) this.sfx.play("pop", 0.7 * hearGain(Math.hypot(at.x - p.x, at.y - p.y)));
      }
    }
    // 디딤돌: 걸어서 밟으면 또각 발소리
    if (this.stoneTiles.size && time >= this.stepAt && (p.state === "walk" || p.state === "run")) {
      const tile = this.toTile(p.x, p.y - 2);
      if (this.stoneTiles.has(tile.y * 1000 + tile.x)) {
        this.stepAt = time + (p.state === "run" ? 200 : 300);
        this.sfx.play("step", 0.8);
      }
    }
    // 연못: 잔물결·반짝임 장면을 천천히 넘긴다 (동작 줄이기면 멈춤). 끌고 있는 연못은 건너뛴다 (제자리로 튀지 않게)
    if (!this.data0.reduced && time >= this.pondAt) {
      this.pondAt = time + 420;
      this.pondFrame = (this.pondFrame + 1) % animFrames("pond");
      for (const it of this.work.items) if ((it.i === "pond" || CAMP_GLINT.has(it.i)) && this.drag?.u !== it.u) this.refreshVariant(it.u);
    }
    // 12/5 심해 수족관: 미니어처가 헤엄친다 (동작 줄이기면 멈춤). 끌고 있는 수조는 건너뛴다
    if (!this.data0.reduced && time >= this.aqAt) {
      this.aqAt = time + AQ_FRAME_MS;
      this.aqFrame = (this.aqFrame + 1) % AQ_FRAMES;
      for (const it of this.work.items) if (isAqId(it.i) && this.drag?.u !== it.u) this.refreshVariant(it.u);
    }
    // 잠자는 강아지: 들숨(짧게)·날숨(길게)으로 등이 1px 오르내리고, 날숨 때 가끔 z 하나 (동작 줄이기면 멈춤)
    if (!this.data0.reduced && time >= this.dogAt) {
      this.dogFrame = (this.dogFrame + 1) % DOG_BREATH_FRAMES;
      this.dogAt = time + (this.dogFrame ? 1100 : 1500);
      let picked: string | null = null;
      let n = 0;
      for (const v of this.views.values()) {
        if (this.drag?.u === v.p.u) continue;
        // 11/19 품종 펫 가구도 같은 박자로 숨 쉰다 (z는 잠자는 강아지만)
        if (isBreedFurniture(v.p.i)) {
          this.refreshVariant(v.p.u);
          continue;
        }
        if (v.p.i !== "sleepy_dog") continue;
        this.refreshVariant(v.p.u);
        if (Math.random() * ++n < 1) picked = v.p.u; // 강아지가 여럿이면 하나를 고르게 뽑는다
      }
      // 11/19 품종 펫 가구 하나가 가끔 하품 (뒷모습은 귀 쫑긋)
      if (!this.dogFrame && time >= this.napYawnAt) {
        this.napYawnAt = time + 7000 + Math.random() * 6000;
        const naps = [...this.views.values()].filter((v) => isBreedFurniture(v.p.i) && this.drag?.u !== v.p.u && !this.flash.has(v.p.u));
        if (naps.length) this.flashVariant(naps[Math.floor(Math.random() * naps.length)].p.u, "y1", 1100);
      }
      if (picked && !this.dogFrame && time >= this.dogZAt) {
        this.dogZAt = time + 2600 + Math.random() * 2400;
        this.floatZ(picked);
      }
    }
    // 열린 창: 바깥 소리 (낮 새소리·밤 귀뚜라미·가끔 바람)
    if (time >= this.nextAmbient) {
      this.nextAmbient = time + 1200 + Math.random() * 2500;
      this.plan.windows.forEach((w, i) => {
        if (!this.isOpen(`w${i}`)) return;
        const x = this.tileX(w.x + w.w / 2);
        const gain = 0.8 * hearGain(Math.hypot(x - p.x, this.oy - p.y));
        const pick: HouseSound = Math.random() < 0.15 ? "wind" : this.night ? "cricket" : "bird";
        this.sfx.play(pick, gain);
      });
    }
    // 화분은 시간이 지나면 자란다 (30초마다 단계 다시 보기)
    if (time >= this.plantClock) {
      this.plantClock = time + 30_000;
      for (const it of this.work.items) if (it.i === "pot") this.refreshVariant(it.u);
    }
  }

  // ── 플레이 ──

  private nearSign(): boolean {
    return Math.hypot(this.player.x - this.sign.x, this.player.y - this.sign.y) < NEAR_SIGN;
  }

  private onAction(a: KeyAction): void {
    if (this.exiting || this.editing || this.cxTransit) return;
    if (this.cxChoice) return this.cxPickKey(a);
    const now = this.time.now;
    if (this.using) {
      // 피아노 앞: E = 가락 한 음, 1·2(손 흔들기·환호 키)는 건반 → onKey가 친다
      if (this.using.spot.use === "piano" && a === "interact") {
        const u = this.using;
        this.playNote(TWINKLE[u.note % TWINKLE.length]);
        u.note++;
        return;
      }
      if (this.using.spot.use === "piano" && (a === "wave" || a === "cheer")) return;
      // 11/27 캠핑장 전용 가구 seatFx: 앉은 채로 E = 연출 (일어나기는 X·점프·움직이기)
      const sf = a === "interact" ? CX_ACT[this.views.get(this.using.spot.u)?.p.i ?? ""]?.seatFx : undefined;
      if (sf) {
        const i = sf.lines?.length ? Math.floor(Math.random() * sf.lines.length) : 0;
        this.playFx(this.using.spot.u, sf, i, 1, this.player.view);
        this.emitUse(this.using.spot.u, i);
        return;
      }
      if (a === "interact" || a === "jump" || a === "sit") this.exitSpot();
      return;
    }
    // 11/27 켜 둔 채로 쓰는 가구(노래방) 앞에서 X = 끄기
    if (a === "sit" && this.target?.use === "cxToggle") {
      const t = this.target;
      const tg = CX_ACT[t.item]?.toggle;
      if (tg?.useWhileOn && cxLit(t.item, this.toggles.get(t.u) ?? 0)) {
        const off = tg.startOn ? 1 : 0;
        this.applyToggle(t.u, t.use, off, 1);
        this.emitUse(t.u, off);
        this.saveState(t.u, off);
        return;
      }
    }
    if (a === "interact" && this.nearSign()) {
      this.player.faceTo(this.sign.x, this.sign.y, now);
      bridge.emit("house:guestbook");
      return;
    }
    if (a === "interact" && this.atExit()) {
      this.leave();
      return;
    }
    if (a === "interact" && this.target) {
      this.use(this.target);
      return;
    }
    if (a === "wave" || a === "cheer") {
      this.presence?.act(a);
      return;
    }
    // 3~9 이모티콘 판 (월드와 같은 키)
    if (a.startsWith("emo")) {
      const slot = emoSlotOfKey(Number(a.slice(3)));
      if (slot?.kind === "emo") this.presence?.emo(slot.id);
      return;
    }
    if (a === "jump") this.player.jump(now, NO_SEATS);
    else if (a === "sit") {
      if (this.player.sitting) this.player.stand(now, NO_SEATS);
      else this.player.sit(null, now, NO_SEATS);
    }
  }

  update(time: number, delta: number): void {
    if (this.exiting) return;
    const input = this.data0.input;
    input.read(this.move);
    if (input.isBlocked || this.editing) this.move.ax = this.move.ay = 0;
    this.cookWalk?.steer(this.move, Math.hypot(this.move.ax, this.move.ay) >= DEADZONE_ENTER, time);
    if (!this.stepCxTransit(time)) {
      this.cxPickMove();
      this.player.update(this.move, time, this.using ? this.seatReq : NO_SEATS);
    }
    // 움직여서 자리에서 일어났다 → 원래 서 있던 곳으로 (가구 안에 끼지 않게)
    if (this.using && !this.player.sitting && !this.player.anchored) {
      const u = this.using;
      this.using = null;
      if (u.spot.kind !== "chair") this.seatReq.stand();
      // 11/27 드나드는 길이 있는 자리(벙커 침대)는 길을 거꾸로 지나 내려선다
      if (!this.cxExitStart(u)) {
        const to = this.standSpot(u);
        this.player.warp(to.x, to.y, time, NO_SEATS);
      }
    }
    const cam = this.cameras.main;
    // 휠·핀치 줌 (편집 중에는 경계 없이 그 자리에서)
    const z = this.zoomer;
    if (z && (z.step(delta) || cam.zoom !== z.zoom)) {
      cam.setZoom(z.zoom);
      if (!this.editing) this.applyBounds();
    }
    const s = 1 / cam.zoom;
    this.player.view.sync(time, s);
    if (this.follow) this.tryFollow(time);
    if (this.presence) {
      const now = performance.now();
      this.presence.update(now, cam.worldView, s);
      // 함께 있는 사람 수·집주인 여부를 UI에 (바뀔 때만, 1초마다 확인)
      if (now >= this.presenceAt) {
        this.presenceAt = now + 1000;
        const st = this.presence.status;
        const ownerHere = !!this.data0.mine || [...this.presence.remotes.values()].some((r) => r.name === this.data0.house.ownerName);
        const key = `${st.count}|${this.presence.client.online}|${ownerHere}`;
        if (key !== this.presenceKey) {
          this.presenceKey = key;
          bridge.emit("house:presence", { where: "house", count: st.count, online: this.presence.client.online, ownerHere });
        }
      }
    }
    this.tiltLying();
    this.updateCx(time);
    this.cxEnterDepths();
    this.updatePondSitters();
    // 가구 안내 (가장 가까운 것 하나)
    this.target = this.editing || this.using || this.cxTransit ? null : pickTarget(this.cxOpenTargets(), this.player.x, this.player.y, (id) => this.takenByOther(id));
    const nearSign = !this.editing && this.nearSign();
    this.prompt.setScale(s).setVisible(nearSign);
    this.titleLabel.setScale(s);
    this.updateUsePrompt(s, nearSign);
    this.tickUse(time);

    const view = cam.worldView;
    this.view.setTo(view.x, view.y, view.width, view.height);
    this.atmos.update(time, Math.min(delta, 100), this.view);
    const L = this.atmos.levels;
    const night = L.glow > NIGHT_GLOW;
    if (night !== this.night) {
      this.night = night;
      this.updateWindows();
      // 밤 그림이 따로 있는 물건 (연못에 달이 비친다)
      // 11/20 이파리 햇빛가리개도 (낮에만 잎 그림자 — usesNightVariant)
      for (const it of this.work.items) if (usesNightVariant(it.i)) this.refreshVariant(it.u);
    }
    const lantern = this.player.view.lantern;
    const r = playerLightRadius(L.glow, lantern);
    this.playerGlow
      .setPosition(this.player.x, this.player.y - 9)
      .setScale((r * 1.6) / 64)
      .setAlpha((0.05 + 0.13 * L.glow) * Math.min(1, L.darkness * 3));
    // 켜진 빛 (벽등·벽난로·스탠드): 밤일수록 또렷
    const glowK = 0.25 + 0.75 * L.glow;
    for (const g of this.glows) {
      const on = g.on();
      const fl = g.flicker ? 0.85 + 0.15 * Math.sin(time / 90 + g.x) * Math.sin(time / 37) : 1;
      const rr = g.size ?? (g.r || 34);
      g.img.setScale(((rr * 2) / 64) * (g.wide ?? 1), (rr * 2) / 64).setAlpha(on ? 0.5 * glowK * fl : 0);
    }
    this.lighting.begin(this.view, L.darkness);
    if (L.darkness > 0.004) {
      this.lighting.add(this.player.x, this.player.y - 8, this.editing ? Math.max(r, 160) : r, 0.92);
      for (const l of this.glowSpots) this.lighting.add(l.x, l.y, l.r * 2.2, 0.75 + 0.05 * Math.sin(time / 300 + l.x));
      for (const g of this.glows) if (g.on()) this.lighting.add(g.x, g.y, g.size ? g.size * (g.wide ?? 1) * 2.4 : (g.r || 40) * 2.4, 0.85);
      // 밤에는 방마다 천장 조명이 켜진다
      if (night)
        for (const room of this.plan.rooms) {
          const cx = this.tileX((room.x0 + room.x1) / 2);
          const cy = this.tileY(this.tier.h / 2);
          this.lighting.add(cx, cy, Math.max(room.x1 - room.x0, this.tier.h) * T * 0.75, 0.7);
        }
      this.lighting.add(this.sign.x, this.sign.y - 10, 26, 0.5);
      // 연못에 비친 달빛 (은은하게)
      if (night) for (const ps of this.pondSpots) this.lighting.add(ps.x, ps.y, ps.r, 0.4);
    }
    this.lighting.end();

    if (this.editing) return;
  }

  /** 현관 문 앞에 서 있다 (E 나가기). 11/19 걸어서 저절로 나가기는 없앴다 */
  private atExit(): boolean {
    return !this.editing && !this.using && atExitDoor(this.player.x, this.player.y, this.exitGap);
  }

  private updateUsePrompt(s: number, nearSign: boolean): void {
    const p = this.usePrompt;
    // 11/27 고르는 말풍선이 떠 있는 동안은 안내 대신 말풍선
    if (this.cxChoice) {
      p.setVisible(false);
      this.cxPickDraw(s);
      return;
    }
    let text = "";
    let x = 0;
    let y = 0;
    let grey = false;
    let door = false;
    if (this.using && !this.editing) {
      const u = this.using;
      // 11/27 앉은 채 E로 쓰는 전용 가구(seatFx — 보드게임 주사위): 「E · 주사위 굴리기 · X 일어나기」
      const sf = CX_ACT[this.views.get(u.spot.u)?.p.i ?? ""]?.seatFx;
      text =
        u.spot.use === "piano"
          ? pianoPrompt(isTouchUi())
          : sf
            ? `${interactLabel(sf.label ?? "써 보기")} · ${keyName("X")} 일어나기`
            : interactLabel("일어나기");
      x = this.player.x;
      // 11/26 가구 안 자리(침대·소파·욕조)는 가구 아래 끝 밑으로 (뒤를 보게 돌린 침대는 머리가 위 끝이라 발밑이 이불 한가운데였다)
      const box = u.spot.inside ? this.targets.find((t) => t.spot?.id === u.spot.id)?.rect : undefined;
      y = Math.max(this.player.y + 14, box ? box.y1 + 2 : 0);
      p.setOrigin(0.5, 0);
    } else if (!nearSign && this.atExit()) {
      door = true;
      // 11/19 캐릭터 오른쪽 옆 (머리 위는 이름표·칭호와 겹치고, 현관·마당은 화면 아래 끝이라 발밑은 잘린다)
      text = interactLabel("나가기");
      x = this.player.x + 12;
      y = this.player.y - 10;
      p.setOrigin(0, 0.5);
    } else if (this.target && !nearSign && !(this.promptQuiet && this.promptQuiet.u === this.target.u && this.time.now < this.promptQuiet.until)) {
      const t = this.target;
      grey = !!t.spot && (this.cxPickGroup(t)?.every((x) => this.takenByOther(x.spot!.id)) ?? this.takenByOther(t.spot.id));
      text = grey ? this.labelOf(t) : interactLabel(this.labelOf(t));
      // 11/27 켜 둔 채로 쓰는 가구: 「E · 노래하기 · X 끄기」
      const wo = t.use === "cxToggle" ? CX_ACT[t.item]?.toggle?.useWhileOn : undefined;
      if (wo && !grey && cxLit(t.item, this.toggles.get(t.u) ?? 0)) text += ` · ${keyName("X")} ${wo.offLabel}`;
      x = (t.rect.x0 + t.rect.x1) / 2;
      y = t.use === "window" ? this.oy + 2 : t.rect.y0 - Math.min(16, artUp(t.item) + 2);
      if (t.use === "window") p.setOrigin(0.5, 0);
      else p.setOrigin(0.5, 1);
    }
    setDoorHint(door ? "나가기" : null);
    if (!text) {
      p.setVisible(false);
      return;
    }
    if (p.text !== text) p.setText(text);
    p.setPosition(x, y).setScale(s).setTint(grey ? 0xa8a49a : 0xffe39a).setVisible(true);
  }

  leave(): void {
    if (this.exiting) return;
    this.cxPickClose();
    if (this.using) this.exitSpot();
    this.exiting = true;
    this.data0.input.setHandler(null);
    this.data0.onExit();
  }

  // ── 편집 모드 ──

  /** 저장·점수에 들어가는 배치 (놓아 보는 물건은 뺀다) */
  private savedWork(): HouseLayout {
    return this.trialU ? { ...this.work, items: this.work.items.filter((i) => i.u !== this.trialU) } : this.work;
  }

  private emitState(): void {
    const w = this.savedWork();
    const trial = this.trialU ? this.work.items.find((i) => i.u === this.trialU) : undefined;
    const st: HouseEditState = {
      editing: this.editing,
      items: structuredClone(w.items),
      floor: w.floor,
      wall: w.wall,
      window: windowOf(w),
      selected: this.selected,
      dirty: JSON.stringify(w) !== this.baseline,
      trial: trial ? { u: trial.u, itemId: trial.i } : null,
    };
    bridge.emit("house:state", st);
  }

  private setEditing(on: boolean, revert: boolean): void {
    if (!this.data0.mine || this.exiting) return;
    if (on && this.using) this.exitSpot();
    // 편집을 마치거나 되돌리면 놓아 보던 물건은 치운다
    if (!on || revert) this.dropTrial();
    if (revert) {
      this.work = JSON.parse(this.baseline) as HouseLayout;
      this.refreshAll();
    }
    this.editing = on;
    if (on) this.cookWalk?.cancel();
    this.selected = null;
    this.drag = null;
    this.grid.setVisible(on);
    if (on) {
      this.drawGrid();
      if (this.player.sitting) this.player.stand(this.time.now, NO_SEATS);
      this.cameras.main.stopFollow();
      // 위 정보 막대(약 90px)와 아래 편집 도구(화면 높이의 약 40%) 사이에 집이 들어오게 줌·위치를 맞춘다
      const cam = this.cameras.main;
      cam.removeBounds();
      const top = 90;
      const bottom = cam.height * 0.6;
      const plotH = (this.tier.h + 2) * T;
      const fit = Math.min(cam.width / this.W, Math.max(1, bottom - top) / plotH);
      cam.setZoom(Math.max(ZOOM_MIN, Math.min(cam.zoom, Math.floor(fit * 2) / 2)));
      this.zoomer?.reset(cam.zoom);
      const mid = (top + bottom) / 2;
      cam.pan(this.W / 2, this.oy + (this.tier.h * T) / 2 + (cam.height / 2 - mid) / cam.zoom, 300, "Sine.easeInOut");
    } else {
      this.fitCamera();
      this.cameras.main.startFollow(this.player.sprite, true, 0.15, 0.15, 0, 10);
      // 편집으로 물건이 내 자리에 놓였으면 문 밖으로 비켜 준다
      if (this.overlapsSolid(this.player.x, this.player.y)) {
        this.player.warp(this.ox + (this.tier.w / 2) * T, this.oy + (this.tier.h + 1) * T + 22, this.time.now, NO_SEATS);
      }
    }
    this.drawSelection();
    this.emitState();
  }

  private overlapsSolid(x: number, y: number): boolean {
    const tile = this.toTile(x, y - 2);
    const occ = buildOccupancy(this.work.items, this.tier);
    const u = occ.stand.get(tile.y * 1000 + tile.x);
    return u !== undefined;
  }

  private refreshAll(): void {
    this.drawGround();
    this.drawWalls();
    this.drawItems();
    this.applyLights();
  }

  private drawGrid(): void {
    const g = this.grid;
    const t = this.tier;
    g.clear();
    g.lineStyle(1, 0xd9d4c3, 0.18);
    for (let x = 0; x <= t.w; x++) g.lineBetween(this.tileX(x), this.tileY(0), this.tileX(x), this.tileY(t.h));
    for (let y = 0; y <= t.h; y++) g.lineBetween(this.tileX(0), this.tileY(y), this.tileX(t.w), this.tileY(y));
    g.fillStyle(0xd08a76, 0.28);
    for (const gt of gateTiles(t)) g.fillRect(this.tileX(gt.x), this.tileY(gt.y), T, T);
  }

  private drawSelection(valid = true): void {
    const g = this.sel;
    g.clear();
    if (!this.editing || !this.selected) return;
    const p = this.work.items.find((i) => i.u === this.selected);
    const def = p && furnitureById(p.i);
    if (!p || !def) return;
    const pos = this.drag?.u === p.u ? this.drag.to : p;
    const fp = footprint(def, p.r);
    // 놓아 보는 물건은 촛불색 테두리
    const ok = p.u === this.trialU ? 0xe8c070 : 0x9fc5a8;
    g.lineStyle(1, valid ? ok : 0xd08a76, 1);
    g.fillStyle(valid ? ok : 0xd08a76, 0.18);
    g.fillRect(this.tileX(pos.x), this.tileY(pos.y), fp.w * T, fp.h * T);
    g.strokeRect(this.tileX(pos.x) + 0.5, this.tileY(pos.y) + 0.5, fp.w * T - 1, fp.h * T - 1);
  }

  /** p를 (x,y,r)로 옮길 수 있으면 옮기고 true */
  private tryMove(u: string, x: number, y: number, r?: number): boolean {
    const p = this.work.items.find((i) => i.u === u);
    const def = p && furnitureById(p.i);
    if (!p || !def) return false;
    const nr = r ?? p.r;
    const occ = buildOccupancy(this.work.items, this.tier, u);
    if (occ.check(def, x, y, nr) !== null) return false;
    p.x = x;
    p.y = y;
    p.r = nr;
    const v = this.views.get(u);
    if (v) this.placeView(p, v);
    this.rebuildBodies();
    this.applyLights();
    return true;
  }

  private changed(): void {
    this.drawSelection();
    this.emitState();
  }

  /** 놓아 보던 물건을 치운다 (없으면 그대로) */
  private dropTrial(): void {
    const u = this.trialU;
    if (!u) return;
    this.trialU = null;
    this.work.items = this.work.items.filter((i) => i.u !== u);
    this.views.get(u)?.img.destroy();
    this.views.delete(u);
    if (this.selected === u) this.selected = null;
    if (this.drag?.u === u) this.drag = null;
    this.rebuildBodies();
    this.applyLights();
  }

  private tool(t: HouseTool): void {
    if (!this.editing) return;
    // 놓아 보는 중에 고른 게 없으면 돌리기는 놓아 보는 물건에
    const pick = this.selected ?? (t.action === "rotate" ? this.trialU : null);
    const p = pick ? this.work.items.find((i) => i.u === pick) : undefined;
    switch (t.action) {
      case "try": {
        // 상점 "놓아 보기": 사지 않고 반투명으로 얹어 본다 (저장·점수에서 빠진다)
        const def = furnitureById(t.itemId);
        if (!def || def.skin || def.ext) return;
        this.dropTrial();
        const c = this.toTile(this.cameras.main.midPoint.x, this.cameras.main.midPoint.y);
        const spot = findFreeSpot(this.work.items, this.tier, def, 0, c.x, c.y);
        if (!spot) {
          this.changed();
          return this.notice("놓아 볼 빈자리가 없어요. 다른 물건을 옮기거나 치워 주세요.");
        }
        const np: Placed = { u: newUid(this.work.items), i: def.id, x: spot.x, y: spot.y, r: 0 };
        this.trialU = np.u;
        this.work.items.push(np);
        const v = this.placeView(np);
        if (v) this.views.set(np.u, v);
        this.rebuildBodies();
        this.applyLights();
        this.selected = np.u;
        return this.changed();
      }
      case "tryEnd": {
        const u = this.trialU;
        if (!u) return;
        if (!t.keep) {
          this.dropTrial();
          return this.changed();
        }
        // 샀거나 가방에 남은 게 있다: 진짜 물건으로 (그 자리 그대로)
        if (this.countedItems(this.work.items) - 1 >= this.tier.maxItems) return this.notice(`${this.tier.name}에는 ${this.tier.maxItems}개까지 놓을 수 있어요.`);
        this.trialU = null;
        this.views.get(u)?.img.setAlpha(1);
        this.selected = u;
        return this.changed();
      }
      case "place": {
        const def = furnitureById(t.itemId);
        if (!def || def.skin) return;
        // 11/27 캠핑장 전용 가구는 그 종류 집에만 (서버 validateLayout도 같은 말로 거절)
        const only = campOnlyBlock(def, this.tier.camp);
        if (only) return this.notice(only);
        if (this.countedItems(this.savedWork().items) >= this.tier.maxItems) return this.notice(`${this.tier.name}에는 ${this.tier.maxItems}개까지 놓을 수 있어요.`);
        const c = this.toTile(this.cameras.main.midPoint.x, this.cameras.main.midPoint.y);
        const spot = findFreeSpot(this.work.items, this.tier, def, 0, c.x, c.y);
        if (!spot) return this.notice("빈자리가 없어요. 다른 물건을 옮기거나 치워 주세요.");
        const np: Placed = { u: newUid(this.work.items), i: def.id, x: spot.x, y: spot.y, r: 0 };
        this.work.items.push(np);
        const v = this.placeView(np);
        if (v) this.views.set(np.u, v);
        this.rebuildBodies();
        this.applyLights();
        this.selected = np.u;
        return this.changed();
      }
      case "rotate": {
        if (!p) return;
        const r = nextRotation(furnitureById(p.i)!, p.r);
        if (!this.tryMove(p.u, p.x, p.y, r)) {
          const def = furnitureById(p.i)!;
          const spot = findFreeSpot(
            this.work.items.filter((i) => i.u !== p.u),
            this.tier,
            def,
            r,
            p.x,
            p.y,
          );
          if (!spot || !this.tryMove(p.u, spot.x, spot.y, r)) return this.notice("돌릴 자리가 없어요.");
        }
        return this.changed();
      }
      case "remove": {
        if (!p) return;
        if (p.u === this.trialU) {
          this.dropTrial();
          return this.changed();
        }
        // 11/26 캠핑장 집 기본 가구: 옮기고 돌리기만 (팔기·가방에 넣기 없음)
        if (isFixtureId(p.i)) return this.notice(FIXTURE_LOCKED);
        this.work.items = this.work.items.filter((i) => i.u !== p.u);
        this.views.get(p.u)?.img.destroy();
        this.views.delete(p.u);
        this.rebuildBodies();
        this.applyLights();
        this.selected = null;
        return this.changed();
      }
      case "deselect":
        this.selected = null;
        return this.changed();
      case "nudge":
        if (p && !this.tryMove(p.u, p.x + t.dx, p.y + t.dy)) {
          // 막힌 방향: 선택 표시를 잠깐 흐리게
          this.sel.setAlpha(0.4);
          this.time.delayedCall(120, () => this.sel.setAlpha(1));
        }
        return this.changed();
      case "skin": {
        // 11/27 캠핑장 전용 바닥·벽지는 그 종류 집에만
        const only = campOnlyBlock(furnitureById(t.floor ?? t.wall ?? ""), this.tier.camp);
        if (only) return this.notice(only);
        if (t.floor) this.work.floor = t.floor;
        if (t.wall) this.work.wall = t.wall;
        if (t.window) this.work.window = t.window;
        if (t.floor) this.drawGround();
        if (t.wall || t.window) this.drawWalls();
        return this.changed();
      }
    }
  }

  private onDown = (e: PointerEvent) => {
    if (!this.editing || this.data0.input.isBlocked || e.button > 0) return;
    const w = this.worldPoint(e);
    const tile = this.toTile(w.x, w.y);
    const occ = buildOccupancy(this.work.items, this.tier);
    // 위로 솟은 그림(책장 윗부분 등)을 눌러도 잡히게 한 칸 아래도 본다
    const u = occ.at(tile.x, tile.y) ?? occ.stand.get((tile.y + 1) * 1000 + tile.x);
    if (u) {
      const p = this.work.items.find((i) => i.u === u)!;
      this.selected = u;
      this.drag = { u, offX: tile.x - p.x, offY: tile.y - p.y, from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y } };
      this.changed();
    } else {
      if (this.selected) {
        this.selected = null;
        this.changed();
      }
      const cam = this.cameras.main;
      this.pan = { sx: e.clientX, sy: e.clientY, cx: cam.scrollX, cy: cam.scrollY };
    }
  };

  private onMove = (e: PointerEvent) => {
    if (!this.editing || this.zoomer?.pinching) return;
    if (this.drag) {
      const w = this.worldPoint(e);
      const tile = this.toTile(w.x, w.y);
      const to = { x: tile.x - this.drag.offX, y: tile.y - this.drag.offY };
      if (to.x === this.drag.to.x && to.y === this.drag.to.y) return;
      this.drag.to = to;
      const p = this.work.items.find((i) => i.u === this.drag!.u)!;
      const def = furnitureById(p.i)!;
      const ok = buildOccupancy(this.work.items, this.tier, p.u).check(def, to.x, to.y, p.r) === null;
      // 끄는 동안 그림을 따라 움직이고, 놓을 수 없는 자리면 빨갛게 보인다
      const v = this.views.get(p.u);
      if (v) this.placeView({ ...p, x: to.x, y: to.y }, v);
      v?.img.setAlpha(this.alphaOf(p.u, ok));
      this.drawSelection(ok);
    } else if (this.pan) {
      const cam = this.cameras.main;
      cam.setScroll(this.pan.cx - (e.clientX - this.pan.sx) / cam.zoom, this.pan.cy - (e.clientY - this.pan.sy) / cam.zoom);
    }
  };

  /** 두 손가락 줌이 시작됐다: 끌던 물건은 제자리로, 화면 끌기도 그만 */
  private cancelDrag(): void {
    this.pan = null;
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    const p = this.work.items.find((i) => i.u === d.u);
    const v = p ? this.views.get(p.u) : undefined;
    if (p && v) this.placeView(p, v);
    if (p) v?.img.setAlpha(this.alphaOf(p.u));
    this.changed();
  }

  private onUp = () => {
    this.pan = null;
    const d = this.drag;
    if (!d || !this.editing) return;
    this.drag = null;
    const p = this.work.items.find((i) => i.u === d.u);
    if (!p) return;
    const moved = (d.to.x !== p.x || d.to.y !== p.y) && this.tryMove(p.u, d.to.x, d.to.y);
    const v = this.views.get(p.u);
    if (!moved && v) this.placeView(p, v);
    v?.img.setAlpha(this.alphaOf(p.u));
    this.changed();
  };

  private onKey = (e: KeyboardEvent) => {
    // 3번 피아노 앞: 숫자 1~8 = 건반 (도레미파솔라시도)
    if (!this.editing && this.using?.spot.use === "piano" && !this.data0.input.isBlocked && !e.repeat) {
      const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
      if (m) {
        this.playNote(Number(m[1]) - 1);
        e.preventDefault();
        return;
      }
    }
    if (!this.editing || this.data0.input.isBlocked) return;
    const k = e.code;
    const dir: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      KeyW: [0, -1],
      ArrowDown: [0, 1],
      KeyS: [0, 1],
      ArrowLeft: [-1, 0],
      KeyA: [-1, 0],
      ArrowRight: [1, 0],
      KeyD: [1, 0],
    };
    let used = true;
    if (dir[k]) {
      if (this.selected) this.tool({ action: "nudge", dx: dir[k][0], dy: dir[k][1] });
      else {
        const cam = this.cameras.main;
        cam.setScroll(cam.scrollX + dir[k][0] * T, cam.scrollY + dir[k][1] * T);
      }
    } else if (k === "KeyR") this.tool({ action: "rotate" });
    else if (k === "Delete" || k === "Backspace" || k === "KeyX") this.tool({ action: "remove" });
    else if (k === "Escape" && this.selected) this.tool({ action: "deselect" });
    else if (k === "BracketRight" || k === "BracketLeft" || k === "KeyQ" || k === "KeyE") {
      // 물건 차례로 고르기
      const items = this.work.items;
      if (!items.length) return;
      const i = items.findIndex((p) => p.u === this.selected);
      const step = k === "BracketLeft" || k === "KeyQ" ? -1 : 1;
      this.selected = items[(i + step + items.length) % items.length].u;
      this.changed();
    } else used = false;
    if (used) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  /** 저장 뒤: 새 기준으로 */
  markSaved(house: PublicHouse): void {
    // 치우거나 옮긴 가구의 켜짐 상태는 서버처럼 지운다 (창문 "w0"…은 배치가 아니라 그대로)
    const before = new Map((JSON.parse(this.baseline) as HouseLayout).items.map((p) => [p.u, placedSig(p)]));
    const after = new Map(house.layout.items.map((p) => [p.u, placedSig(p)]));
    for (const u of [...this.toggles.keys()]) if ((before.has(u) || after.has(u)) && before.get(u) !== after.get(u)) this.toggles.delete(u);
    this.trialU = null;
    this.work = sceneLayout(house.layout);
    this.baseline = JSON.stringify(this.work);
    this.refreshAll();
    this.changed();
  }

  /** 테스트·디버그용 */
  get debugState() {
    return {
      editing: this.editing,
      items: this.work.items.length,
      selected: this.selected,
      trial: this.trialU,
      player: { x: this.player.x, y: this.player.y, state: this.player.state },
      H: this.H,
      // 3번 QA: 쓸 대상·자리·켜짐 상태
      using: this.using ? { id: this.using.spot.id, use: this.using.spot.use } : null,
      target: this.target ? { key: this.target.key, use: this.target.use } : null,
      targets: this.targets.map((t) => ({ key: t.key, use: t.use, u: t.u, item: t.item, rect: t.rect, spot: t.spot ? { id: t.spot.id, x: t.spot.x, y: t.spot.y } : null })),
      toggles: Object.fromEntries(this.toggles),
      seats: Object.fromEntries(this.presence?.seats ?? []),
      night: this.night,
      plants: this.plants,
    };
  }
}

/** 11/24 장면이 쓰는 배치: 예전에 바닥에 놓은 눈꽃 창가는 창문 모양으로, 창문 칸은 늘 채운다 (저장 화면과 되돌리기 비교가 같게) */
function sceneLayout(l: HouseLayout): HouseLayout {
  const out = liftWindowSkins(structuredClone(l));
  return { ...out, window: windowOf(out) };
}
