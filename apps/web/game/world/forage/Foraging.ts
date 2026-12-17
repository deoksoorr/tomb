import * as Phaser from "phaser";
import { boatFishingSpotId, CAMP_FISHING_SPOTS, CAMP_TRADER, CAMP_TRADER_STALL, campFishingSpotById, DIR, FISHING_SPOTS, fishingSpotById, SEA_FARM_SPOTS, SEA_FISHING_SPOTS, seaFishingSpotById, STATE, type DirId, type FishingSpot, type PeerInfo, type Sid, type WelcomeMsg } from "@tomb/protocol";
import { ambienceAt, parseAmbienceOverride, type AmbienceOverride } from "@/lib/ambience";
import { currentMapConcept } from "@/lib/mapConceptClient";
import type { MapConcept } from "@/lib/mapConcept";
import { gatherNodeById, NODE_LABEL, nodeOnMap, npcsOn, NPCS, type GatherNode, type Npc } from "@/lib/forage/catalog";
import { bridge, type ForageRodPhase } from "../../bridge";
import { DEPTH } from "../../config";
import type { Player } from "../../entities/Player";
import type { RemoteAvatar } from "../../entities/RemoteAvatar";
import type { RealtimeClient } from "../../net/RealtimeClient";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../../text/GlyphAtlas";
import type { Interactable } from "../layout";
import type { Lighting } from "../Lighting";
import { ensureForageTextures, ensureIconTexture, FTEX, nodeArtOf } from "./art";
import { nodeBloomRule, type NodeUrgent } from "@/lib/forage/rules";
import { FishZoneView } from "./FishZoneView";
import { WHARF_BOARD, WHARF_PLACARD } from "../fishZone";
import { SEA_BUYER, SEA_BUYER_STALL } from "../../sea/seaLayout";
import { destroyAura, ensureNodeFxTextures, gatheredFx, makeAura, spawnFx, updateAura, vanishFx, type NodeAura } from "./nodeFx";
import { ForageSfx } from "./sounds";
import { itemById, isYachtSeatId, yachtSeatR } from "@tomb/protocol";
import { itemIconCanvas } from "../../sprites/itemIcons";
import { CAST_DIST, castHome, followLiveSpot } from "./castSpot";

// 4·32번 낚시·채집 (월드 쪽). WorldScene은 이 클래스 하나만 들고 몇 군데(접속·좌석·E·매 프레임)에서 부른다.
//
// - 낚시 자리(protocol FISHING_SPOTS): 1인 자리(서버 좌석, sitGround로 앉는다). 앉으면 UI(components/forage)가 낚시 창을 열고,
//   던지기·입질·줄다리기 단계를 forage:rod로 알려 주면 여기서 낚싯대·줄·찌를 그린다. 다른 사람의 낚싯대는 좌석 점유표로 그린다.
// - NPC 둘(어부 영감·수집가 유령): E → 판매 창. 발밑 충돌이 있다. 11/20 바닷가엔 해녀 할망 좌판 (맵마다 그 맵 NPC만 — catalog Npc.map).
// - 채집 지점: 서버가 알려 준 "지금 나에게 피어 있는" 것만 그린다 (forage:nodes). E → UI가 게이지/곤충 미니게임을 돌린다.
//   게이지는 머리 위 막대로 그린다 (forage:gauge).
// - 배 위 낚시: 조각배에 탄 채 물 한가운데서 E → 배가 떠 있는 물(강·호수)의 가상 자리(boat:river·boat:lake)로 같은 낚시 창을 연다.
//   낚싯대는 배를 따라 움직이고, 다른 사람에게는 실시간 서버의 rod 표시(조각배 자리에 앉아 있을 때만)로 보인다.

export type ForageDeps = {
  scene: Phaser.Scene;
  atlas: GlyphAtlas;
  reduced: boolean;
  colliders: Phaser.Physics.Arcade.StaticGroup;
  player: () => Player;
  net: () => RealtimeClient;
  seats: () => ReadonlyMap<string, Sid>;
  /** 다른 사람 아바타 (배 위 낚싯대를 그 사람 배에 붙여 그린다) */
  remotes: () => ReadonlyMap<Sid, RemoteAvatar>;
  /** 상호작용 대상 덧붙이기 (WorldMap.setExtraItems) */
  setItems: (items: Interactable[]) => void;
  toast: (message: string) => void;
  /**
   * 11/15 캠핑장: 계곡 낚시 자리(CAMP_FISHING_SPOTS)·캠핑장 채집 지점만. NPC·의뢰 게시판·정류장 마당 장식은 마을에만 (팔기·의뢰는 마을에서).
   * 없으면 마을 (예전과 같다)
   */
  map?: "camp" | "sea";
  /** 낚시 자리 표시 (의자·꽂아 둔 낚싯대·찌). 없으면 마을 FishZoneView */
  zone?: ForageZone;
  /** 11/16 지금 이 자리에서 낚을 수 없는 까닭 (바닷가: 물이 빠져 찌 자리가 마름). null이면 낚을 수 있어요 */
  blocked?: (spot: FishingSpot) => string | null;
  /** 11/16 이 채집 지점을 지금 못 쓰는 까닭 (바닷가 갯벌 구멍: 물이 덮음). 있으면 그림·빛을 숨기고 E엔 안내만 */
  nodeBlocked?: (n: GatherNode) => string | null;
  /** 11/27 이 낚시 자리의 손 낚싯대·찌를 숨긴다 (캠핑장 좌대 주인이 앉으면 받침틀 낚싯대 넷이 대신 — game/camp/CampRafts) */
  hideRod?: (spotId: string) => boolean;
  /**
   * 12/9 바뀌는 낚시 자리 (바닷가 요트 갑판 — game/sea/yacht/SeaYachtDeck). all = 낚싯대를 그릴 자리 전부(다른 사람 배 포함),
   * mine = E로 앉을 수 있는 자리 (내가 탄 배). 바뀌면 refreshSpots()
   */
  extraSpots?: () => { all: readonly FishingSpot[]; mine: readonly FishingSpot[] };
  /**
   * 12/10 이 낚시 자리 낚싯대를 배와 같이: dy = 출렁임 px (낚싯대·줄만 — 찌는 물 위 그대로), depth = 움직이는 배 덩어리 깊이 (game/sea/yacht/yachtDepth).
   * null이면 원래대로
   */
  rodLook?: (spotId: string) => { dy: number; depth: ((d: number) => number) | null } | null;
};

/** 낚시 자리 표시 (마을 FishZoneView · 캠핑장 game/camp/campForage) */
export type ForageZone = {
  update(now: number, view: Phaser.Geom.Rectangle, labelScale: number, seats: ReadonlyMap<string, Sid>, mySid: Sid | null, fishingId: string | null, player: Player): void;
};

/** 바라보는 방향 → 단위 벡터 */
const STEP: Record<number, [number, number]> = { [DIR.down]: [0, 1], [DIR.up]: [0, -1], [DIR.left]: [-1, 0], [DIR.right]: [1, 0] };
const NO_SEATS: ReadonlyMap<string, Sid> = new Map();

/** follow = 배 위 낚싯대: 매 프레임 낚는 사람의 위치·방향으로 자리를 옮긴다 (null이면 숨긴다) */
type Rod = { g: Phaser.GameObjects.Graphics; bob: Phaser.GameObjects.Image; spot: FishingSpot; mine: boolean; follow?: () => { x: number; y: number; facing: DirId } | null };
/** 배 위 낚싯대 드리우기를 서버가 확인하지 않았으면 이만큼마다 다시 보낸다 (배 자리를 다시 잡는 중일 수 있다) */
const ROD_RETRY_MS = 1500;
/** 배에서는 좌우로만 앉는다 → 낚싯대도 좌우로 */
const sideOf = (dir: number): DirId => (dir === DIR.left ? DIR.left : DIR.right);
type NodeView = { node: GatherNode; img: Phaser.GameObjects.Image; aura: NodeAura };
/** 창(11/16 10분)이 끝나기 이만큼 전부터 지점이 깜빡인다 */
const NODE_BLINK_MS = 10_000;
/** "뿅" 소리가 들리는 거리 (새로 핀 지점이 이 안에 있을 때만) */
const NODE_HEAR = 260;
// 이 맵에 서 있는 NPC: lib/forage/catalog npcsOn (마을 = 어부 영감·수집가 유령, 11/20 바닷가 = 해녀 할망, 11/26 캠핑장 = 낚시터 사장님)
/** 11/26 캠핑장 부스 간판 글자 (부스 그림 위 — 한글은 비트맵 글꼴로) */
// 11/27 미끼·대여 부스 → 좌대 매표소 (창구 안 매표소 직원 — game/camp/CampRafts)
const BOOTH_SIGN = "좌대 매표소";
/**
 * 노점 자리 (NPC 발에서 — 그리는 순서 기준). 마을 어부 노점은 호수 낚시 잔교 서쪽 끝, 11/20 해녀 할망 좌판은 할망 왼쪽 (game/sea/seaLayout SEA_BUYER_STALL).
 * oy = 그림 바닥을 이만큼 더 내려요 (좌판 그림은 아래 두 줄이 그림자)
 */
const STALL_AT: Record<Npc["id"], { dx: number; dy: number; oy?: number }> = {
  fishmonger: { dx: -22, dy: 2 },
  collector: { dx: -20, dy: 2 }, // 12/3 강가 둑 (좌판이 오솔길에 걸치지 않게 2px만 앞으로)
  haenyeo: { dx: SEA_BUYER_STALL.x - SEA_BUYER.x, dy: SEA_BUYER_STALL.y - SEA_BUYER.y, oy: 2 },
  // 11/26 캠핑장 낚시터 사장님: 미끼·대여 부스 옆 (11/28 부스 오른쪽 앞 둑길 가장자리 — 부스는 왼쪽 위 protocol CAMP_TRADER_STALL, 그림 아래 두 줄이 그림자)
  trader: { dx: CAMP_TRADER_STALL.x - CAMP_TRADER.x, dy: CAMP_TRADER_STALL.y - CAMP_TRADER.y, oy: 2 },
};

export class Foraging {
  private readonly scene: Phaser.Scene;
  private readonly sfx = new ForageSfx();
  private readonly override: AmbienceOverride;
  private night = false;
  private serverKnows = false;
  /** 12/5 이 장면의 첫 입장 정보를 아직 받지 않았다 (새로고침·앱 전환 뒤 낚시 자리 위로 되살아났는지 그때 한 번 본다 — resumeOnSpot) */
  private firstWelcome = true;
  private readonly npcImgs: { npc: Npc; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.BitmapText; title: Phaser.GameObjects.BitmapText; stall: Phaser.GameObjects.Image; sign?: Phaser.GameObjects.BitmapText }[] = [];
  /** 이 맵에 서 있는 NPC */
  private readonly npcs: readonly Npc[];
  private readonly nodes = new Map<string, NodeView>();
  private nodeIds: string[] = [];
  /** 지금 지점 목록을 받은 시각·그때 긴급 의뢰 (지점 규칙 창이 바뀌었는데 아직 새 목록이 안 왔으면 깜빡임을 이어 간다 — 11/22 종류마다 창이 달라서) */
  private nodesAt = 0;
  private nodesEv: NodeUrgent | null = null;
  /** 처음 목록을 받았는지 (첫 목록은 소리 없이 피어난다) */
  private nodesLoaded = false;
  /** 방금 캐러 간 지점 (목록에서 빠지면 "캐서 없어짐" 연출) */
  private usedNode: { id: string; at: number } | null = null;
  private readonly rods = new Map<string, Rod>();
  /** 내가 앉은 낚시 자리 */
  private fishing: FishingSpot | null = null;
  /** 지금 낚시가 배 위 낚시인지 (fishing은 매 프레임 배를 따라 옮기는 가상 자리) */
  private boatFish = false;
  /** 서버가 내 배 위 낚싯대(rod)를 받아들였는지, 다시 보낼 시각 */
  private rodConfirmed = false;
  private rodRetryAt = 0;
  /** 배 위에서 낚싯대를 드리운 다른 사람들 */
  private readonly boatRods = new Set<Sid>();
  private rodPhase: ForageRodPhase = "idle";
  private tension = 0;
  private phaseAt = 0;
  private reelTickAt = 0;
  private bang: Phaser.GameObjects.Image | null = null;
  private gauge: { g: Phaser.GameObjects.Graphics; start: number; ms: number; kind: string; node: string; tickAt: number } | null = null;
  private labelScale = 1;
  private frameAt = 0;
  private frame = 0;
  private checkAt = 0;
  private readonly offs: (() => void)[] = [];
  private destroyed = false;
  /** 낚시터 장식·낚시 자리 표시 (의자·꽂아 둔 낚싯대·찌·물결·말풍선) */
  private readonly zone: ForageZone;
  /** 이 맵의 낚시 자리 (마을 FISHING_SPOTS · 캠핑장 CAMP_FISHING_SPOTS) */
  private readonly spots: readonly FishingSpot[];
  private readonly mapId: "village" | "camp" | "sea";

  constructor(private readonly d: ForageDeps) {
    const scene = (this.scene = d.scene);
    this.override = typeof window !== "undefined" ? parseAmbienceOverride(window.location.search) : {};
    this.night = this.isNight();
    ensureForageTextures(scene, this.night);
    ensureNodeFxTextures(scene);
    d.atlas.ensure(NPCS.map((n) => n.name + n.title).join("") + "낚시하기" + Object.values(NODE_LABEL).join("") + "에게 팔기" + BOOTH_SIGN);
    this.mapId = d.map ?? "village";
    // 11/16 바닷가 갯바위 낚시 자리 (SEA_FISHING_SPOTS)
    // 12/9 + 양식장 좌대 자리 (SEA_FARM_SPOTS — 입장권 주인만, 자동 낚시만)
    this.spots = this.mapId === "camp" ? CAMP_FISHING_SPOTS : this.mapId === "sea" ? [...SEA_FISHING_SPOTS, ...SEA_FARM_SPOTS] : FISHING_SPOTS;
    this.zone = d.zone ?? new FishZoneView({ scene, atlas: d.atlas, reduced: d.reduced, addCollider: (x, y, w, h) => this.addCollider(x, y, w, h) });
    // 어부 영감·수집가 유령은 마을에 (캠핑장에서 잡은 것도 마을에서 판다), 11/20 해녀 할망은 바닷가에
    this.npcs = npcsOn(this.mapId);
    const concept = currentMapConcept();
    for (const npc of this.npcs) {
      const img = scene.add.image(npc.x, npc.y + 1, FTEX.npc(npc.id, 0, concept)).setOrigin(0.5, 1).setDepth(npc.y);
      const at = STALL_AT[npc.id];
      const stall = scene.add.image(npc.x + at.dx, npc.y + at.dy + (at.oy ?? 0), this.stallKey(npc, concept)).setOrigin(0.5, 1).setDepth(npc.y + at.dy);
      const label = scene.add.bitmapText(npc.x, npc.y - 27, FONT_KEY, npc.name, FONT_PX).setOrigin(0.5, 1).setTint(0xffe8b0).setDepth(DEPTH.labels - 1);
      const title = scene.add.bitmapText(npc.x, npc.y - 35, FONT_KEY, npc.title, FONT_PX).setOrigin(0.5, 1).setTint(0xc8d8b0).setAlpha(0.85).setDepth(DEPTH.labels - 1);
      // 11/26 캠핑장 부스 간판 「미끼·대여」 (부스 지붕 위)
      const sign =
        npc.id === "trader"
          ? scene.add
              .bitmapText(npc.x + at.dx - 3, npc.y + at.dy - 44, FONT_KEY, BOOTH_SIGN, FONT_PX)
              .setOrigin(0.5, 1)
              .setTint(0xffe6a0)
              .setAlpha(0.92)
              .setDepth(DEPTH.labels - 2)
          : undefined;
      this.npcImgs.push({ npc, img, label, title, stall, ...(sign ? { sign } : {}) });
      // 발밑 충돌 (노점까지). 바닷가 좌판·할망 발밑은 seaLayout seaStaticColliders가 막아요 (걷기 격자·설 자리 판정도 같이 봐요)
      if (this.mapId === "sea") continue;
      this.addCollider(npc.x - 6, npc.y - 5, 12, 5);
      // 11/26 캠핑장 부스는 통나무 벽·걸이·앞 소품까지 (그림 52×48 — 아래 두 줄 그림자 위 9줄)
      if (npc.id === "trader") this.addCollider(npc.x + at.dx - 22, npc.y + at.dy - 11, 44, 9);
      else this.addCollider(npc.x + at.dx - 12, npc.y + at.dy - 6, 24, 6);
    }
    this.offs.push(
      bridge.on("forage:nodes", ({ ids, ev }) => this.setNodes(ids, ev)),
      // 11/15 캠핑장에 가 있는 동안 마을 장면은 잔다 → 낚싯대·게이지·소리는 지금 깨어 있는 맵(캠핑장)의 것만 (두 번 울리지 않게)
      bridge.on("forage:rod", ({ phase, tension }) => this.live() && this.setRod(phase, tension ?? 0)),
      bridge.on("forage:gauge", (e) => this.live() && (e.phase === "start" ? this.startGauge(e.ms, e.kind, e.node) : this.endGauge(e.ok, e.node))),
      bridge.on("forage:pop", ({ itemId, sparkle }) => this.live() && this.pop(itemId, sparkle)),
      bridge.on("forage:leave", () => this.live() && this.leave()),
      bridge.on("forage:coin", () => this.live() && this.sfx.play("coin", 0.8)),
    );
    const nodes = bridge.last("forage:nodes");
    if (nodes) this.setNodes(nodes.ids, nodes.ev);
    else this.rebuildItems();
  }

  /** 11/27 캠핑장 좌대 매표소가 밤 그림인지 (CampRafts가 창 안 직원·현황판 등을 같은 때 바꾼다) */
  get boothLit(): boolean {
    return this.night;
  }

  /** 노점 그림 (11/20 해녀 할망 좌판은 판마다·밤엔 파라솔 등을 켠 그림) */
  private stallKey(npc: Npc, concept: MapConcept): string {
    if (npc.id === "haenyeo") return FTEX.seaStall(concept, this.night);
    // 11/26 캠핑장 부스: 판마다·밤엔 창 불빛
    if (npc.id === "trader") return FTEX.campStall(concept, this.night);
    return FTEX.stall(npc.id);
  }

  private addCollider(x: number, y: number, w: number, h: number): void {
    const z = this.scene.add.zone(x + w / 2, y + h / 2, w, h);
    this.scene.physics.add.existing(z, true);
    this.d.colliders.add(z);
  }

  /** 이 장면이 깨어 있는지 (캠핑장에 가 있으면 마을 장면은 잔다) */
  private live(): boolean {
    return !this.destroyed && this.scene.sys.isActive();
  }

  /** 이 맵의 낚시 자리 (12/9 + 요트 갑판 자리) */
  private spotById(id: string): FishingSpot | undefined {
    return (this.mapId === "camp" ? campFishingSpotById(id) : this.mapId === "sea" ? seaFishingSpotById(id) : fishingSpotById(id)) ?? this.d.extraSpots?.().all.find((s) => s.id === id);
  }

  /** 12/9 바뀌는 낚시 자리(요트 갑판)가 바뀌었다 → E 안내·낚싯대를 다시 */
  refreshSpots(): void {
    if (this.destroyed) return;
    this.rebuildItems();
    this.syncRods();
  }

  private isNight(): boolean {
    const p = ambienceAt(Date.now(), this.override).phase;
    return p === "night" || p === "dusk";
  }

  // ── 상호작용 대상 ──

  private rebuildItems(): void {
    const items: Interactable[] = [];
    for (const s of [...this.spots, ...(this.d.extraSpots?.().mine ?? [])]) {
      // 앉아 있는 동안은 낚시 창이 조작을 맡는다 (E 안내를 띄우지 않는다). 누가 앉은 자리의 회색 안내는 WorldScene이 (spots.ts spotOf)
      if (this.fishing?.id === s.id) continue;
      // 12/10 요트 갑판 낚시 자리는 반지름 12 (트랩·키 E 반지름과 안 겹치게 — protocol YACHT_FISH_R · 12/16 쪽배 DINGHY_E_R — yachtSeatR)
      items.push({ id: `forage:fish:${s.id}`, kind: "forage", forage: `fish:${s.id}`, x: s.x, y: s.y, r: isYachtSeatId(s.id) ? yachtSeatR(s.id) : 16, ax: s.x, ay: s.y, label: "낚시하기" });
    }
    for (const n of this.npcs)
      items.push({ id: `forage:npc:${n.id}`, kind: "forage", forage: `npc:${n.id}`, x: n.x, y: n.y + 10, r: 20, ax: n.x, ay: n.y + 10, label: `${n.name}에게 팔기` });
    // 11/15 버스 정류장 마당 의뢰 게시판 (앞에서 E → 수집 의뢰판)
    if (this.mapId === "village") {
      items.push({ id: "forage:board", kind: "forage", forage: "board:quest", x: WHARF_BOARD.x, y: WHARF_BOARD.y + 12, r: 22, ax: WHARF_BOARD.x, ay: WHARF_BOARD.y + 12, label: "의뢰 게시판 보기" });
      // 11/21 옆 「긴급 의뢰」 현판 앞에서도 같은 의뢰판이 열린다
      items.push({ id: "forage:board2", kind: "forage", forage: "board:urgent", x: WHARF_PLACARD.x, y: WHARF_PLACARD.y + 12, r: 16, ax: WHARF_PLACARD.x, ay: WHARF_PLACARD.y + 12, label: "의뢰 게시판 보기" });
    }
    for (const id of this.nodeIds) {
      const n = gatherNodeById(id);
      // 캐는 중인 지점은 안내를 띄우지 않는다
      if (n && nodeOnMap(n, this.mapId) && this.gauge?.node !== id) items.push({ id: `forage:node:${id}`, kind: "forage", forage: `node:${id}`, x: n.x, y: n.y + 6, r: 14, ax: n.x, ay: n.y, label: NODE_LABEL[n.kind] });
    }
    this.d.setItems(items);
  }

  private setNodes(ids: string[], ev?: NodeUrgent | null): void {
    // 서버는 두 맵의 지점을 함께 알려 준다 → 이 맵 것만 (11/15 캠핑장)
    this.nodeIds = ids.filter((id) => {
      const n = gatherNodeById(id);
      return !!n && nodeOnMap(n, this.mapId);
    });
    this.nodesAt = Date.now();
    this.nodesEv = ev ?? null;
    const keep = new Set(this.nodeIds);
    const pl = this.d.player();
    const now = this.scene.time.now;
    let vanished = false;
    for (const [id, v] of this.nodes) {
      if (keep.has(id)) continue;
      destroyAura(v.aura);
      this.nodes.delete(id);
      const used = this.usedNode && this.usedNode.id === id && now - this.usedNode.at < 60_000;
      if (used) {
        // 캐서(곤충을 잡아서) 없어짐: 반짝이가 터지고 오그라든다
        gatheredFx(this.scene, v.node.x, v.node.y, v.node.kind, this.d.reduced);
        this.shrink(v.img);
      } else {
        // 창이 바뀌어 없어짐: 연기처럼 흩어진다
        vanishFx(this.scene, v.img, this.d.reduced);
        if (Math.hypot(v.node.x - pl.x, v.node.y - pl.y) < NODE_HEAR) vanished = true;
      }
    }
    let heard = false;
    for (const id of this.nodeIds) {
      if (this.nodes.has(id)) continue;
      const node = gatherNodeById(id)!;
      const img = this.scene.add.image(node.x, node.y + 2, FTEX.node(nodeArtOf(node), 0, this.night)).setOrigin(0.5, 1).setDepth(node.y);
      if (!this.d.reduced) {
        img.setScale(0.2);
        this.scene.tweens.add({ targets: img, scale: 1, duration: 260, delay: this.nodesLoaded ? 120 : 0, ease: "Back.easeOut" });
      }
      // 새로 필 때: 빛 기둥·반짝이·먼지 (첫 목록도 빛 기둥은 보여 준다 — "저기 뭔가 있다"). 11/16 물에 잠긴 갯벌 구멍은 조용히
      const hidden = !!this.d.nodeBlocked?.(node);
      if (!hidden) spawnFx(this.scene, node.x, node.y, node.kind, this.d.reduced);
      if (!hidden && Math.hypot(node.x - pl.x, node.y - pl.y) < NODE_HEAR) heard = true;
      this.nodes.set(id, { node, img, aura: makeAura(this.scene, node.x, node.y, node.kind) });
    }
    if (this.nodesLoaded && heard) this.sfx.play("spawn", 0.7);
    if (vanished) this.sfx.play("vanish", 0.6);
    this.nodesLoaded = true;
    this.rebuildItems();
  }

  private shrink(img: Phaser.GameObjects.Image): void {
    if (this.d.reduced) img.destroy();
    else this.scene.tweens.add({ targets: img, alpha: 0, scaleY: 0.2, duration: 220, onComplete: () => img.destroy() });
  }

  /** E/탭: 낚시 자리·NPC·채집 지점 */
  use(o: Interactable): void {
    const key = o.forage ?? "";
    const i = key.indexOf(":");
    const kind = key.slice(0, i);
    const id = key.slice(i + 1);
    const pl = this.d.player();
    const now = this.scene.time.now;
    if (kind === "fish") return this.sitAt(id);
    if (kind === "npc") {
      const npc = NPCS.find((n) => n.id === id);
      if (!npc) return;
      if (pl.sitting) pl.stand(now, null);
      pl.faceTo(npc.x, npc.y - 8, now);
      bridge.emit("forage:use", { kind: "npc", npc: npc.id });
      return;
    }
    if (kind === "board") {
      if (pl.sitting) pl.stand(now, null);
      const at = id === "urgent" ? WHARF_PLACARD : WHARF_BOARD;
      pl.faceTo(at.x, at.y - 20, now);
      bridge.emit("forage:use", { kind: "board" });
      return;
    }
    if (kind === "node") {
      const n = gatherNodeById(id);
      if (!n || this.gauge) return;
      const why = this.d.nodeBlocked?.(n);
      if (why) {
        this.d.toast(why);
        return;
      }
      this.usedNode = { id: n.id, at: now };
      if (pl.sitting) pl.stand(now, null);
      pl.faceTo(n.x, n.y - 4, now);
      bridge.emit("forage:use", { kind: "node", node: n.id });
    }
  }

  /** restore: 새로고침·다시 접속으로 그 자리에 되살아났다 (좌대 입장권은 아직 못 받았을 수 있어 막지 않는다 — 서버가 켜기를 판정) */
  private sitAt(id: string, restore = false): void {
    const spot = this.spotById(id);
    if (!spot) return;
    const why = restore ? null : this.d.blocked?.(spot);
    if (why) {
      this.d.toast(why);
      return;
    }
    const net = this.d.net();
    const judged = net.online && this.serverKnows;
    const owner = this.d.seats().get(spot.id);
    if (judged && owner !== undefined && owner !== net.mySid) {
      this.d.toast("누가 먼저 낚시하고 있어요");
      return;
    }
    const pl = this.d.player();
    const now = this.scene.time.now;
    pl.warp(spot.x, spot.y, now, null);
    pl.dir = spot.facing as DirId;
    pl.sit(null, now, null);
    this.fishing = spot;
    this.rodPhase = "idle";
    this.phaseAt = now;
    if (judged) net.sit(spot.id);
    this.rebuildItems();
    this.syncRods();
    bridge.emit("forage:use", { kind: "fish", spot: spot.id, water: spot.water });
  }

  /** 낚시 그만: 일어난다 (서버 좌석은 다음 MOVE가 놓는다) */
  private leave(): void {
    if (!this.fishing) return;
    const pl = this.d.player();
    if (!this.boatFish && pl.sitting) pl.stand(this.scene.time.now, null);
    this.dropFishing();
  }

  /**
   * 배 위 낚시 시작 (WorldScene: 조각배에서 물가가 아닌 곳에서 E). at = BoatRide.fishingSpot().
   * 이미 낚시 중이면 아무것도 안 한다
   */
  fishFromBoat(at: { x: number; y: number; water: "river" | "lake" | "rowboat" }): void {
    if (this.fishing) return;
    const pl = this.d.player();
    const now = this.scene.time.now;
    const id = boatFishingSpotId(at.water);
    this.fishing = { id, water: at.water, x: at.x, y: at.y, facing: sideOf(pl.dir) };
    this.boatFish = true;
    this.rodConfirmed = false;
    this.rodRetryAt = 0;
    this.rodPhase = "idle";
    this.phaseAt = now;
    this.syncRods();
    bridge.emit("forage:use", { kind: "fish", spot: id, water: at.water });
  }

  /** 12/10 지금 낚시 중인 자리 id (없으면 null — 요트 닻을 올릴 때 멈출 자리) */
  get fishingSpotId(): string | null {
    return this.fishing && !this.boatFish ? this.fishing.id : null;
  }

  /** 11/29 물가 낚시 자리에 앉아 낚시 중 (자동 낚시·좌대 포함, 배 위 낚시 제외) — 벤치 상태(Expressions)가 본다 */
  get atSpot(): boolean {
    return !!this.fishing && !this.boatFish;
  }

  /** 배 위에서 낚시 중인지 (노를 저으면 WorldScene이 낚시를 그만두게 한다) */
  get fishingFromBoat(): boolean {
    return this.boatFish;
  }

  /** 배 위 낚시 그만 (노 젓기·배에서 내리기) */
  stopBoatFishing(): void {
    if (this.boatFish) this.dropFishing();
  }

  private dropFishing(): void {
    if (!this.fishing) return;
    if (this.boatFish) {
      this.boatFish = false;
      this.rodConfirmed = false;
      if (this.d.net().online) this.d.net().rod(false);
    }
    this.fishing = null;
    this.rodPhase = "idle";
    this.bang?.destroy();
    this.bang = null;
    this.rebuildItems();
    this.syncRods();
    bridge.emit("forage:left");
  }

  // ── 서버 좌석 ──

  onWelcome(m: WelcomeMsg): void {
    this.serverKnows = m.spots === true;
    // 배 위 낚싯대: 다시 붙었으면 다시 알리고(배 자리를 다시 잡은 뒤 서버가 받는다), 다른 사람 것은 입장 정보로 맞춘다
    this.rodConfirmed = false;
    this.rodRetryAt = 0;
    this.boatRods.clear();
    for (const p of m.peers) if (p.rod === true && p.sid !== m.sid) this.boatRods.add(p.sid);
    // 낚시 중에 다시 붙었다 (재연결·재배포): 자리가 비었으면 다시 잡고, 남이 앉았으면 일어난다
    const f = this.fishing;
    if (f && this.serverKnows) {
      const owner = m.seats[f.id];
      if (owner === undefined) this.d.net().sit(f.id);
      else if (owner !== m.sid) this.lost();
    }
    const first = this.firstWelcome;
    this.firstWelcome = false;
    if (first && !f && this.serverKnows) this.resumeOnSpot(m);
    this.syncRods();
    this.rebuildItems();
  }

  /**
   * 12/5 새로고침·앱 전환 뒤 다시 붙었는데(되살린 자리·서버가 아는 자리를 따라감) 낚시 자리(좌대 포함) 바로 위다 → 방금 앉은 것처럼 낚시 창을 다시 연다.
   * 앉은 채 되살아나도 창이 없으면 누를 게 없었다 (폰 좌대: 자동 낚시 켜기·일어나기가 안 보임). 켜 둔 자동 낚시는 창이 이어받는다 (FishingPanel adopt)
   */
  private resumeOnSpot(m: WelcomeMsg): void {
    const pl = this.d.player();
    if (pl.inBoat || pl.anchored) return;
    const spot = [...this.spots, ...(this.d.extraSpots?.().mine ?? [])].find((s) => Math.abs(s.x - pl.x) <= 1.5 && Math.abs(s.y - pl.y) <= 1.5);
    if (!spot) return;
    const owner = m.seats[spot.id];
    if (owner !== undefined && owner !== m.sid) return;
    this.sitAt(spot.id, true);
  }

  seatChanged(seatId: string, sid: Sid | null): void {
    if (!seatId.startsWith("f_")) return;
    if (sid !== null && this.fishing?.id === seatId && sid !== this.d.net().mySid) this.lost();
    // 점유표(WorldScene.seats)는 이 호출 뒤에 바뀐다 → 다음 프레임에 다시 그린다
    this.checkAt = 0;
  }

  /** 서버 알림: 배 위 낚싯대를 드리움·거둠 (보낸 사람 포함 모두) */
  onRod(sid: Sid, on: boolean): void {
    const net = this.d.net();
    if (sid === net.mySid) {
      if (on && !this.boatFish) net.rod(false); // 이미 그만뒀다 (늦게 온 확인)
      // 서버가 거뒀다 (배 자리를 놓쳤다 등) → 확인을 기다리며 다시 보낸다. 진짜로 배에서 내렸으면 update가 낚시를 그만둔다
      this.rodConfirmed = on && this.boatFish;
      return;
    }
    if (on) this.boatRods.add(sid);
    else this.boatRods.delete(sid);
    this.checkAt = 0;
  }

  /** 늦게 들어왔거나 다시 맞출 때: 입장 정보의 rod */
  applyPeer(p: Pick<PeerInfo, "sid" | "rod">): void {
    if (p.rod === true) this.boatRods.add(p.sid);
    else this.boatRods.delete(p.sid);
    this.checkAt = 0;
  }

  /** 내 낚시 자리 요청이 거절됐으면 true (처리함) */
  seatDenied(seatId: string): boolean {
    if (this.fishing?.id !== seatId) return false;
    this.lost();
    return true;
  }

  private lost(): void {
    const pl = this.d.player();
    if (pl.sitting) pl.stand(this.scene.time.now, null);
    this.d.toast("누가 먼저 낚시하고 있어요");
    this.dropFishing();
  }

  // ── 낚싯대 ──

  private setRod(phase: ForageRodPhase, tension: number): void {
    const now = this.scene.time.now;
    if (phase !== this.rodPhase) {
      this.rodPhase = phase;
      this.phaseAt = now;
      const pl = this.d.player();
      switch (phase) {
        case "cast":
          this.sfx.play("cast", 0.8);
          this.scene.time.delayedCall(380, () => {
            if (this.rodPhase === "cast" || this.rodPhase === "wait") {
              this.sfx.play("plop", 0.7);
              this.splashAt(this.bobberHome());
            }
          });
          break;
        case "bite":
          this.sfx.play("bite", 0.9);
          this.bang?.destroy();
          this.bang = this.scene.add.image(pl.x, pl.y - 28, FTEX.bang).setOrigin(0.5, 1).setDepth(DEPTH.bubble);
          if (!this.d.reduced) this.scene.tweens.add({ targets: this.bang, y: pl.y - 31, duration: 120, yoyo: true, repeat: 2 });
          this.splashAt(this.bobberHome());
          break;
        case "reel":
          this.bang?.destroy();
          this.bang = null;
          break;
        case "catch":
          this.sfx.play("catch", 0.8);
          this.splashAt(this.bobberHome(0.3));
          break;
        case "snap":
          this.sfx.play("snap", 0.7);
          break;
        case "escape":
          this.sfx.play("miss", 0.7);
          this.splashAt(this.bobberHome());
          break;
        default:
          this.bang?.destroy();
          this.bang = null;
      }
    }
    this.tension = Math.max(0, Math.min(1, tension));
  }

  private bobberHome(pull = 0): { x: number; y: number } {
    const f = this.fishing;
    if (!f) return { x: 0, y: 0 };
    if (this.boatFish) {
      const pl = this.d.player();
      f.x = pl.x;
      f.y = pl.y;
    }
    return castHome(f, pull);
  }

  /** 물에 빠진 꾸미기 아이콘 (가방·상점과 같은 그림) */
  private cosmeticIconTexture(id: string): string | null {
    if (itemById(id)?.kind !== "cosmetic") return null;
    const key = `forage-cos-${id}`;
    if (!this.scene.textures.exists(key)) this.scene.textures.addCanvas(key, itemIconCanvas(id));
    return key;
  }

  /** 반짝 (물에 빠진 꾸미기를 건졌을 때) */
  private sparkleAt(x: number, y: number): void {
    this.sfx.play("catch", 0.9);
    if (this.d.reduced) return;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const dot = this.scene.add.rectangle(x, y, 2, 2, i % 2 ? 0xffe39a : 0xffffff).setDepth(DEPTH.bubble + 1);
      this.scene.tweens.add({ targets: dot, x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 10, alpha: 0, duration: 700, ease: "Quad.easeOut", onComplete: () => dot.destroy() });
    }
  }

  private splashAt(p: { x: number; y: number }): void {
    if (this.d.reduced) return;
    for (let i = 0; i < 5; i++) {
      const dot = this.scene.add.rectangle(p.x, p.y, 1, 1, 0xd8f0ff).setDepth(p.y + 2);
      const a = (Math.PI * (i + 0.5)) / 5;
      this.scene.tweens.add({ targets: dot, x: p.x + Math.cos(a) * 6, y: p.y - Math.sin(a) * 5, alpha: 0, duration: 380, ease: "Quad.easeOut", onComplete: () => dot.destroy() });
    }
  }

  /** 점유표 → 낚싯대 목록 (내 것 + 다른 사람 것) */
  private syncRods(): void {
    const want = new Map<string, boolean>();
    if (this.fishing) want.set(this.fishing.id, true);
    if (this.d.net().online) {
      const me = this.d.net().mySid;
      for (const [id, sid] of this.d.seats()) if (id.startsWith("f_") && sid !== me && this.spotById(id)) want.set(id, false);
      // 배 위에서 낚는 다른 사람 (지금 배에 타 있고 보이는 사람만)
      const remotes = this.d.remotes();
      for (const sid of [...this.boatRods]) {
        const r = remotes.get(sid);
        if (!r) this.boatRods.delete(sid);
        else if (sid !== me && r.stateId === STATE.boat && !r.away) want.set(`boat@${sid}`, false);
      }
    }
    for (const [id, r] of this.rods) {
      if (want.get(id) === r.mine) continue;
      r.g.destroy();
      r.bob.destroy();
      this.rods.delete(id);
    }
    for (const [id, mine] of want) {
      if (this.rods.has(id)) continue;
      const bob = this.scene.add.image(0, 0, FTEX.bobber).setOrigin(0.5, 1).setVisible(false);
      if (mine && this.boatFish && this.fishing) {
        // 내 배 위 낚싯대: 낚시 자리(가상)를 매 프레임 내 위치로 옮긴다
        const g = this.scene.add.graphics();
        this.rods.set(id, { g, bob, spot: this.fishing, mine, follow: () => this.myBoatPose() });
        continue;
      }
      if (id.startsWith("boat@")) {
        const sid = Number(id.slice(5));
        const g = this.scene.add.graphics();
        const spot: FishingSpot = { id, water: "lake", x: 0, y: 0, facing: DIR.right };
        this.rods.set(id, { g, bob, spot, mine, follow: () => this.remoteBoatPose(sid) });
        continue;
      }
      const spot = this.spotById(id)!;
      const g = this.scene.add.graphics().setDepth(spot.y + (spot.facing === DIR.up ? -1 : 1));
      this.rods.set(id, { g, bob, spot, mine });
    }
  }

  /**
   * 12/14 요트 갑판 자리 낚싯대·찌·내 낚시 자리를 배의 지금 자리로 (배 기준 — 보는 쪽·던진 거리 그대로).
   * 닻 내린 배가 박혀 밀리거나 돌아도 찌가 옛 물 위 자리에 남지 않게 (내 화면·다른 사람 낚싯대 모두). 낚시는 끊지 않는다
   */
  private followYachtSpots(): void {
    const f = this.fishing;
    let any = !!f && isYachtSeatId(f.id);
    if (!any) for (const r of this.rods.values()) if (!r.follow && isYachtSeatId(r.spot.id)) any = true;
    if (!any) return;
    const live = this.d.extraSpots?.().all;
    if (!live) return;
    if (f) followLiveSpot(f, live);
    for (const r of this.rods.values()) if (!r.follow) followLiveSpot(r.spot, live);
  }

  private myBoatPose(): { x: number; y: number; facing: DirId } | null {
    const pl = this.d.player();
    return pl.inBoat ? { x: pl.x, y: pl.y, facing: sideOf(pl.dir) } : null;
  }

  private remoteBoatPose(sid: Sid): { x: number; y: number; facing: DirId } | null {
    const r = this.d.remotes().get(sid);
    if (!r || r.stateId !== STATE.boat || r.away) return null;
    const at = r.posOverride ?? r;
    return { x: at.x, y: at.y, facing: sideOf(r.view.dir) };
  }

  /** 11/16 낚는 사람이 바베큐로 커진 배율 (배 위 낚시는 커진 채로 못 타니 1) */
  private rodScale(r: Rod): number {
    if (r.follow) return 1;
    if (r.mine) return this.d.player().view.scaleNow;
    const sid = this.d.seats().get(r.spot.id);
    return (sid !== undefined && this.d.remotes().get(sid)?.view.scaleNow) || 1;
  }

  private drawRod(r: Rod, now: number): void {
    const { spot, g, bob } = r;
    if (!r.follow && this.d.hideRod?.(spot.id)) {
      g.clear();
      bob.setVisible(false);
      return;
    }
    if (r.follow) {
      const at = r.follow();
      if (!at) {
        g.clear();
        bob.setVisible(false);
        return;
      }
      spot.x = Math.round(at.x);
      spot.y = Math.round(at.y);
      spot.facing = at.facing;
      g.setDepth(spot.y + 2); // 배 앞 그림(y + 1.5) 위
    }
    // 12/10 요트 갑판 낚싯대는 배와 같이 출렁이고, 움직이는 배면 배 덩어리 깊이 안에
    const look = r.follow ? null : (this.d.rodLook?.(spot.id) ?? null);
    if (look || g.y !== 0) {
      g.setY(look?.dy ?? 0);
      const base = spot.y + (spot.facing === DIR.up ? -1 : 1);
      const dep = look?.depth ? look.depth(base) : base;
      if (g.depth !== dep) g.setDepth(dep);
    }
    const [dx, dy] = STEP[spot.facing];
    // 손 → 낚싯대 끝 (11/16 바베큐로 커진 사람이면 손 자리·낚싯대도 그만큼 — 줄·찌는 물 위 그대로)
    const sc = this.rodScale(r);
    const hx = spot.x + (dx * 3 + (dy !== 0 ? 4 : 0)) * sc;
    const hy = spot.y - 7 * sc;
    const tipX = hx + (dx * 9 + (dy !== 0 ? 2 : 0)) * sc;
    const tipY = hy + (-9 + dy * 4) * sc;
    const phase = r.mine ? this.rodPhase : "wait";
    const t = (now - (r.mine ? this.phaseAt : 0)) / 1000;
    const lw = Math.max(1, Math.round(sc));
    g.clear();
    g.lineStyle(lw, 0x6a4a2a, 1);
    g.lineBetween(hx, hy, tipX, tipY);
    g.lineStyle(lw, 0x3a2a1a, 1);
    g.lineBetween(hx, hy, hx + dx * 2 * sc, hy - 2 * sc);
    if (phase === "idle" || phase === "snap") {
      bob.setVisible(false);
      if (phase === "idle") {
        g.lineStyle(1, 0xd8e0e8, 0.7);
        g.lineBetween(tipX, tipY, tipX + dx, tipY + 6);
      }
      return;
    }
    // 12/9 요트 갑판 자리는 선체 밖 물까지 (spot.cast)
    const cast = spot.cast ?? CAST_DIST;
    const home = castHome(spot);
    let bx = home.x;
    let by = home.y;
    let sink = 0;
    if (phase === "cast") {
      const k = Math.min(1, t / 0.38);
      bx = tipX + (home.x - tipX) * k;
      by = tipY + (home.y - tipY) * k - Math.sin(k * Math.PI) * 14;
    } else if (phase === "wait") {
      by += Math.sin(now / 420 + spot.x) * 0.6;
    } else if (phase === "nibble") {
      sink = Math.sin(t * 18) > 0.6 ? 1 : 0;
    } else if (phase === "bite") {
      sink = 2;
      bx += Math.sin(t * 40) * 1.2;
    } else if (phase === "reel") {
      const pull = Math.min(0.85, this.tension * 0.3 + Math.min(1, t / 12) * 0.5);
      bx = home.x - dx * cast * pull + Math.sin(t * 30) * this.tension * 1.5;
      by = home.y - dy * cast * pull;
      sink = 1;
    } else if (phase === "catch" || phase === "escape") {
      const k = Math.min(1, t / 0.4);
      bx = home.x + (tipX - home.x) * k;
      by = home.y + (tipY - home.y) * k - Math.sin(k * Math.PI) * 10;
      if (k >= 1) bob.setVisible(false);
    }
    // 줄: 기다릴 땐 살짝 늘어지고, 감을 땐 팽팽
    const taut = phase === "reel" || phase === "bite";
    g.lineStyle(1, taut && this.tension > 0.75 ? 0xffb0a0 : 0xd8e0e8, 0.85);
    if (taut) g.lineBetween(tipX, tipY, bx, by - 3 + sink);
    else {
      const midX = (tipX + bx) / 2;
      const midY = Math.max(tipY, by) + 3;
      const c = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(tipX, tipY), new Phaser.Math.Vector2(midX, midY), new Phaser.Math.Vector2(bx, by - 3));
      c.draw(g, 8);
    }
    if (phase !== "catch" && phase !== "escape") bob.setVisible(true);
    bob.setPosition(Math.round(bx), Math.round(by) + sink).setDepth(by + 1).setCrop(0, 0, 5, 6 - sink * 2);
  }

  // ── 채집 게이지 ──

  private startGauge(ms: number, kind: string, node: string): void {
    this.gauge?.g.destroy();
    const g = this.scene.add.graphics().setDepth(DEPTH.bubble);
    this.gauge = { g, start: this.scene.time.now, ms, kind, node, tickAt: 0 };
    this.rebuildItems();
  }

  private endGauge(ok: boolean, node: string): void {
    const ga = this.gauge;
    if (ga) {
      ga.g.destroy();
      this.gauge = null;
    }
    if (!ok) return this.rebuildItems();
    const v = this.nodes.get(node);
    if (!v) return;
    this.nodes.delete(node);
    this.nodeIds = this.nodeIds.filter((x) => x !== node);
    this.rebuildItems();
    // 캐서 없어짐: 반짝이가 터지고 오그라든다
    destroyAura(v.aura);
    gatheredFx(this.scene, v.node.x, v.node.y, v.node.kind, this.d.reduced);
    this.sfx.play("gathered", 0.6);
    this.shrink(v.img);
  }

  private drawGauge(now: number): void {
    const ga = this.gauge;
    if (!ga) return;
    const pl = this.d.player();
    const k = Math.min(1, (now - ga.start) / ga.ms);
    const w = 22;
    const x = Math.round(pl.x - w / 2);
    const y = Math.round(pl.y - 30);
    ga.g.clear();
    ga.g.fillStyle(0x16121a, 0.85).fillRect(x - 1, y - 1, w + 2, 5);
    ga.g.fillStyle(0x3a3a46, 1).fillRect(x, y, w, 3);
    const c = ga.kind === "ore" ? 0x9ad0ff : ga.kind === "dig" ? 0xe8b06a : 0x8ae070;
    ga.g.fillStyle(c, 1).fillRect(x, y, Math.round(w * k), 3);
    // 일하는 소리와 흙·풀 조각
    if (now >= ga.tickAt && k < 1) {
      ga.tickAt = now + (ga.kind === "ore" ? 620 : ga.kind === "dig" ? 700 : 480);
      this.sfx.play(ga.kind === "ore" ? "ore" : ga.kind === "dig" ? "dig" : "herb", 0.55);
      const n = this.nodes.get(ga.node);
      if (n && !this.d.reduced) {
        const col = ga.kind === "ore" ? 0xb0b4bc : ga.kind === "dig" ? 0x8a5a32 : 0x6ab040;
        for (let i = 0; i < 3; i++) {
          const dot = this.scene.add.rectangle(n.node.x, n.node.y - 3, 1, 1, col).setDepth(n.node.y + 1);
          this.scene.tweens.add({ targets: dot, x: n.node.x + (i - 1) * 5, y: n.node.y - 8 - i * 2, alpha: 0, duration: 340, ease: "Quad.easeOut", onComplete: () => dot.destroy() });
        }
        if (!this.d.reduced) this.scene.tweens.add({ targets: n.img, scaleX: 1.12, duration: 70, yoyo: true });
      }
    }
  }

  /** 잡은 것을 머리 위로 띄운다 */
  private pop(itemId: string, sparkle = false): void {
    const key = ensureIconTexture(this.scene, itemId) ?? this.cosmeticIconTexture(itemId);
    if (!key) return;
    const pl = this.d.player();
    if (sparkle) this.sparkleAt(pl.x, pl.y - 26);
    const img = this.scene.add.image(pl.x, pl.y - 18, key).setOrigin(0.5, 1).setDepth(DEPTH.bubble);
    if (this.d.reduced) {
      this.scene.time.delayedCall(1200, () => img.destroy());
      return;
    }
    img.setScale(0.4);
    this.scene.tweens.add({ targets: img, y: pl.y - 30, scale: 1, duration: 260, ease: "Back.easeOut" });
    this.scene.tweens.add({ targets: img, alpha: 0, y: pl.y - 38, delay: 1300, duration: 500, onComplete: () => img.destroy() });
  }

  // ── 매 프레임 ──

  update(_dt: number, view: Phaser.Geom.Rectangle, labelScale: number): void {
    if (this.destroyed) return;
    const now = this.scene.time.now;
    if (labelScale !== this.labelScale) {
      this.labelScale = labelScale;
      for (const n of this.npcImgs) {
        n.label.setScale(labelScale);
        n.title.setScale(labelScale);
        n.sign?.setScale(labelScale);
      }
    }
    // 2프레임 흔들림 (덤불·NPC 자락)
    if (now >= this.frameAt) {
      this.frameAt = now + 520;
      this.frame ^= 1;
      // 11/17 맵 컨셉 옷 (판이 바뀌면 다음 박자에 갈아입는다 — 움직임 줄이기면 첫 프레임 그대로)
      const concept = currentMapConcept();
      for (const n of this.npcImgs) {
        n.img.setTexture(FTEX.npc(n.npc.id, this.d.reduced ? 0 : this.frame, concept));
        n.stall.setTexture(this.stallKey(n.npc, concept));
      }
      if (!this.d.reduced) {
        for (const v of this.nodes.values()) v.img.setTexture(FTEX.node(nodeArtOf(v.node), this.frame, this.night));
      }
    }
    // 가끔: 밤낮이 바뀌면 곤충 수풀 그림, 점유표가 바뀌면 낚싯대·안내
    if (now >= this.checkAt) {
      this.checkAt = now + 600;
      const night = this.isNight();
      if (night !== this.night) {
        this.night = night;
        ensureForageTextures(this.scene, night);
        for (const v of this.nodes.values()) v.img.setTexture(FTEX.node(nodeArtOf(v.node), this.frame, this.night));
      }
      this.syncRods();
      this.rebuildItems();
    }
    // 낚시 자리에서 벗어났다 (순간이동·채널 이동·다른 자리) → 낚시 창을 닫는다
    const f = this.fishing;
    if (f) {
      const pl = this.d.player();
      if (this.boatFish) {
        // 배 위 낚시: 배에서 내렸으면 그만, 아니면 서버가 확인할 때까지 낚싯대 드리우기를 알린다
        if (!pl.inBoat) this.dropFishing();
        else {
          f.x = pl.x;
          f.y = pl.y;
          const net = this.d.net();
          if (!this.rodConfirmed && net.online && now >= this.rodRetryAt) {
            this.rodRetryAt = now + ROD_RETRY_MS;
            net.rod(true);
          }
        }
      } else if (pl.state !== "sitGround" || Math.hypot(pl.x - f.x, pl.y - f.y) > 6) {
        // 12/10 요트 갑판 자리: 앞·뒷모습으로 몰다 멈추면 배가 옆모습으로 돌며 자리가 옮겨진다 (앉은 사람도 같이) —
        // 닻이 내려가 자동 낚시가 다시 켜진 직후 옛 자리와 재서 꺼지던 것 (2026-12-10 3차 QA). 그 자리의 지금 위치로 다시 잰다
        const live = f.id.startsWith("f_y") ? this.d.extraSpots?.().all.find((s) => s.id === f.id) : undefined;
        if (live && pl.state === "sitGround" && Math.hypot(pl.x - live.x, pl.y - live.y) <= 6) {
          f.x = live.x;
          f.y = live.y;
        } else this.dropFishing();
      } else {
        // 11/16 바닷가: 낚는 동안 물이 빠져 찌 자리가 마르면 안내하고 일어나요
        const why = this.d.blocked?.(f);
        if (why) {
          this.d.toast(why);
          this.leave();
        }
      }
    }
    if (this.rodPhase === "reel" && now >= this.reelTickAt) {
      this.reelTickAt = now + 110 - this.tension * 40;
      this.sfx.play("reel", 0.5);
    }
    this.followYachtSpots();
    for (const r of this.rods.values()) this.drawRod(r, now);
    this.updateNodeAuras(now);
    const net = this.d.net();
    this.zone.update(now, view, labelScale, net.online ? this.d.seats() : NO_SEATS, net.online ? net.mySid : null, this.fishing?.id ?? null, this.d.player());
    if (this.bang && this.fishing) this.bang.setPosition(this.d.player().x, this.bang.y);
    this.drawGauge(now);
  }

  /** 피어 있는 지점의 은은한 빛·반짝 별 (가까우면 더 밝게), 창이 끝나 가면 깜빡임 */
  private updateNodeAuras(now: number): void {
    if (this.nodes.size === 0) return;
    const wall = Date.now();
    const ev = this.nodesEv;
    // 11/22 종류마다 규칙 창이 다르다 (긴급 의뢰 종류는 5분 창) → 깜빡임도 종류마다 한 번씩만 계산
    const blinkOf = new Map<string, number>();
    const blinkFor = (kind: GatherNode["kind"]): number => {
      let b = blinkOf.get(kind);
      if (b !== undefined) return b;
      const r = nodeBloomRule(kind, wall, ev);
      // 창이 이미 바뀌었는데 새 목록이 아직이면 계속 깜빡인다 (곧 사라진다).
      // 의뢰 중 5분 창은 다음 창에도 모두 다시 피니 깜빡이지 않는다 (의뢰가 끝나는 창만)
      const remain = r.window !== nodeBloomRule(kind, this.nodesAt, ev).window ? 0 : r.density >= 1 && ev && r.endsAt < ev.end ? Infinity : r.endsAt - wall;
      b = remain < NODE_BLINK_MS ? 1 - remain / NODE_BLINK_MS : 0;
      blinkOf.set(kind, b);
      return b;
    };
    const pl = this.d.player();
    for (const v of this.nodes.values()) {
      if (this.gauge?.node === v.node.id) continue;
      // 11/16 물에 잠긴 갯벌 구멍: 그림·빛을 숨긴다 (물이 빠지면 다시 보인다)
      const hide = !!this.d.nodeBlocked?.(v.node);
      if (v.img.visible === hide) {
        v.img.setVisible(!hide);
        v.aura.glow.setVisible(!hide);
        v.aura.star.setVisible(!hide);
      }
      if (hide) continue;
      const d = Math.hypot(v.node.x - pl.x, v.node.y - pl.y);
      const near = d < 64 ? 1 - d / 64 : 0;
      const a = updateAura(v.aura, now, near, blinkFor(v.node.kind), this.d.reduced);
      if (v.img.alpha !== a && !this.scene.tweens.isTweening(v.img)) v.img.setAlpha(a);
    }
  }

  /** 밤: 피어 있는 지점마다 작은 빛 구멍 (발밑 빛·물건이 어둠에 묻히지 않게) */
  addLights(lit: Lighting): void {
    for (const v of this.nodes.values()) if (v.img.visible) lit.add(v.node.x, v.node.y - 4, 22, 0.55 * v.img.alpha);
    // 11/26 캠핑장 부스 판매 창 불빛 (밤 그림과 같이)
    if (this.night) for (const n of this.npcImgs) if (n.npc.id === "trader") lit.add(n.stall.x - 4, n.stall.y - 20, 34, 0.6);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const off of this.offs.splice(0)) off();
    if (this.fishing) bridge.emit("forage:left");
    this.sfx.destroy();
  }
}
