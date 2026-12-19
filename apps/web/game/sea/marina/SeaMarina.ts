import * as Phaser from "phaser";
import { artTopOf } from "../yacht/artTop";
import { MARINA_ALL_BERTHS, MARINA_BERTHS, DINGHY_BERTH_N0, DINGHY_BEACH_PITCH, DINGHY_MARINA_COUNT, isDinghyBerth, isPatrolBerth, marinaBerth, MARINA_COUNTER, MARINA_COUNTER_R, MARINA_OFFICE, MARINA_PROPS, MARINA_SHOP, MARINA_SHOP_COUNTER, yachtDock, yachtDockPose, yachtWetRect, type MarinaBerth, type Sid, type YachtDock } from "@tomb/protocol";
import { bridge } from "../../bridge";
import type { MapConcept } from "@/lib/mapConcept";
import { DEPTH } from "../../config";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../../text/GlyphAtlas";
import { PLATE_LOT_FREE, PLATE_LOT_HOUSE, type SignPlate } from "../../world/SignPlate";
import { seaConceptNow } from "../SeaConceptDecor";
import type { G } from "../farm/seaFarmArt";
import type { SeaInteractable } from "../seaTypes";
import { isDinghyArt, yachtArt, type YachtArt, type YachtDesign, type YachtTier } from "../yacht/yachtArt";
import { bakeYachtFx, fxSpot, glowSpots, maskPixels, packFrames, yachtFxLook, yachtFxMasks, yachtFxSpan, YACHT_FX_NIGHT, type YachtDyePart, type YachtFxBake, type YachtFxLayer } from "../yacht/yachtDyeFx";
import type { DyeFxPart } from "../../sprites/dyeFxCore";
import { TEX } from "../../assets/manifest";
import type { DyeSpecial } from "@tomb/protocol";
import { dressYacht, dyeColor, yachtWake, type Dressed } from "../yacht/yachtDress";
import { dressKey, FURN_TOGGLE_V, FURN_USE_LINE, furnFrontGrid, furnSpots, placeDress, type FurnSpot } from "../yacht/yachtDressView";
import { YACHT_WAKE_IDS, yachtShopFurniture, type YachtShopFurnId, type YachtWakeId } from "../yacht/yachtShopArt";
import type { DeckPlaced } from "@/lib/yacht/types";
import type { YachtGear } from "@/lib/yacht/gear";
import { YACHT_SEA_DOCK, yachtBob, yachtBobAmp, yachtBobPeriod, yachtBobPhase, yachtLayerDepth, yachtLump, type YachtSea } from "../yacht/yachtDepth";
import { yachtTrapFolded, yachtTrapOpen, type YachtTrapArt } from "../yacht/yachtTrap";
import { YachtTurnView } from "../yacht/yachtTurnView";
import { beachTagPos, beachTagRoom, marinaTagText, type MarinaTagInfo } from "./marinaTag";
import { floorArt, patrolDockArt, lampPostArt, MARINA_X0, MARINA_Y0, OFFICE_PAD, officeArt, postArt, propArt, SHOP_PAD, shopArt } from "./marinaArt";

// 12/9 달물결 마리나 (요트 선착장) — 바닷가 맵 서쪽 아래. 배치는 protocol seaMarina (판·칸·건물·소품 숫자와 충돌).
// 여기서는 그림만: 부잔교 바닥 · 사무소 · 선박용품점 · 가로등·벤치·화분 · 칸 번호 말뚝(정박등) · 정박한 요트 · 밤 불빛 · 칸 이름표.
// 12/10 운영자 「부둣가 빈 자리가 몇 번 자리인지, 있는 배도 몇 번 칸 ○○의 ○○○ 이런 식으로 부동산처럼」 → 칸 이름표를 늘 보이게
// (집 문패·빈 집터 글씨와 같은 글꼴·색 — 칸 아래쪽 물 위 한 줄: 「N번 칸 분양 중」·「N번 칸 · 주인의 배 이름 (내 요트)·(항해 중)」).
// 걷기·난간·막기는 protocol(SEA_DECKS·seaColliders)이 맡는다. 사무소·용품점 창구는 E → bridge "marina:office"·"marina:shop" (창은 components/yacht).
// 정박한 요트 목록은 setBoats로 받는다 (요트 분양 데이터 — 지금은 빈 선착장, 빈 칸 말뚝에 「분양」 팻말).

/** 칸에 정박한 요트 하나 (요트 분양 데이터가 준다) */
export type MarinaBoat = {
  /** 칸 번호 1~12 (protocol marinaBerths) */
  n: number;
  tier: YachtTier;
  design?: YachtDesign;
  /** 선체·포인트 띠 염색 (0xRRGGBB) */
  hull?: number;
  sail?: number;
  /** 12/14 선체·포인트 띠 특수 색 (금빛 광택·반짝이·무지개·야광 — 바탕 색은 hull·sail) */
  hullFx?: DyeSpecial;
  sailFx?: DyeSpecial;
  /** 칸 이름표 「N번 칸 · 주인의 배 이름」 (name이 없으면 defName — 디자인·단계 기본 이름) */
  name?: string;
  defName?: string;
  owner?: string;
  /** 내 요트 (이름표 「(내 요트)」 — 집 문패 「(내 집)」처럼) */
  mine?: boolean;
  /** 12/9 선박용품점: 갑판 가구 배치 · 장착 (깃발·무늬·이름판·조명 — game/sea/yacht/yachtDress) */
  deck?: DeckPlaced[];
  gear?: YachtGear;
};

const GLOW = "marina-glow";
const tex = (c: MapConcept, k: string) => `marina-${c}-${k}`;
const gToCanvas = (g: G): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = g.w;
  c.height = g.h;
  const x = c.getContext("2d")!;
  const id = x.createImageData(g.w, g.h);
  for (let i = 0; i < g.px.length; i++) {
    const v = g.px[i];
    id.data[i * 4] = v >>> 24;
    id.data[i * 4 + 1] = (v >>> 16) & 255;
    id.data[i * 4 + 2] = (v >>> 8) & 255;
    id.data[i * 4 + 3] = v & 255;
  }
  x.putImageData(id, 0, 0);
  return c;
};

type Glow = { img: Phaser.GameObjects.Image; day: number; night: number; kind: "lamp" | "win" | "bulb" | "mast" };
/**
 * 12/14 특수 색 한 부위 (game/sea/yacht/yachtDyeFx): imgs = 층마다 구운 장면 덮개 (objs에도 들어 있어 같이 움직이고 깊이를 받는다 — frame = 장 이름),
 * glint = 반짝 별 (objs 밖 — 매 프레임 자리), anchor·pixels·w = 별 자리를 고를 층 그림(왼쪽 위 = 배 그림 원점)·그 가면 칸·폭, cur = 지금 장
 */
type BoatFxImg = { img: Phaser.GameObjects.Image; frame: (f: number) => string };
type BoatFx = { fx: DyeFxPart; imgs: BoatFxImg[]; glint: Phaser.GameObjects.Image; anchor: Phaser.GameObjects.Image | null; pixels: number[]; w: number; cur: number };
type Light = { x: number; y: number; r: number; a: number };
type Boat = {
  cfg: MarinaBoat;
  objs: Phaser.GameObjects.GameObject[];
  lit: Phaser.GameObjects.Image;
  glows: Glow[];
  lights: Light[];
  spots: FurnSpot[];
  dress: Dressed | null;
  furn: Map<string, Phaser.GameObjects.Image>;
  /** 12/9 앉는 가구 앞 가장자리 덧그림 (yachtDressView furnDepths) */
  front: Map<string, Phaser.GameObjects.Image>;
  on: Set<string>;
  /** 12/10 지금 그린 자리 (칸 자리 home에서 출항하면 옮겨 그린다) · 그림 (물살·키 표시용) */
  place: { ox: number; oy: number; flip: boolean };
  home: { ox: number; oy: number; flip: boolean };
  art: YachtArt;
  key: string;
  /** 「여기서 운전」 키 표시 (주인이 키를 안 잡았을 때 깜빡) · 엔진 물살 (달릴 때) */
  cue: Phaser.GameObjects.Image;
  wake: Phaser.GameObjects.Image | null;
  plate: SignPlate | null;
  /** 12/10 먼바다: 같은 채널 다른 먼바다 요트를 멀리 흐리게 (불투명도 — 없으면 1) */
  far?: number;
  /** 12/10 트랩 (승강 발판 — 칸 자리면 펼침, 나가 있으면 접힘: game/sea/yacht/yachtTrap) */
  trap: { open: Phaser.GameObjects.Image; fold: Phaser.GameObjects.Image };
  /**
   * 12/10 깊이·출렁임 (game/sea/yacht/yachtDepth): water = 물그늘 층 (출렁이지 않는다 — 선체가 물 위로 들썩여 보이게),
   * zs = 층마다 칸 자리 깊이 규칙 (u = 갑판 아래 층 deckDepth 기준 · r = y 정렬 층 그림 위 끝 oy 기준), top = r 가장 작은 값,
   * lump = 움직이는 배 (한 덩어리 깊이), zKey = 지금 깊이를 매긴 자리, drawn = 그림이 놓인 자리 (출렁임 포함),
   * sea = 물 상태, ph·amp·bob = 출렁임 위상·폭·지금 px (음수 = 위로), W = 물높이, lens = 갑판 위 사람 깊이 (lump일 때)
   */
  water: Phaser.GameObjects.Image;
  zs: Map<Phaser.GameObjects.GameObject, { u?: number; r?: number }>;
  top: number;
  lump: boolean;
  zKey: string;
  drawn: { ox: number; oy: number };
  sea: YachtSea;
  ph: number;
  amp: number;
  bob: number;
  W: number;
  lens: (d: number) => number;
  wakeGeo: { x: number; y: number; w: number } | null;
  /**
   * 12/10 위·아래 방향 (game/sea/yacht/yachtTurnView): step = 보이는 장 (SeaYachtSail — 0 옆모습 · ±1~3 돌기 · ±4 앞·뒷모습),
   * turn = 앞·뒤·돌기 그림 (처음 쓸 때 만든다), turnOn = 지금 옆모습 층을 숨기고 그것을 보이는 중
   */
  step: number;
  turn: YachtTurnView | null;
  turnOn: boolean;
  /** 12/12 서쪽 그림 가림 조각의 밤 불빛 (lit와 같이 어둠만큼) */
  occLit: Phaser.GameObjects.Image[];
  /** 12/14 특수 색 부위들 (없으면 빈 목록) */
  fx: BoatFx[];
  /**
   * 12/12 반대편 옆모습 한 벌 (서쪽은 거울이 아니라 실제로 180° 돌린 그림이라 층을 따로 만든다 — 처음 뒤집을 때 만들고, 다음부터는 보이기만 바꾼다)
   */
  alt?: Boat;
};
/** 엔진 물살 깊이: 데크 층에서 이만큼 아래 (부잔교·데크·양식장 바닥 deck−2보다 아래 · 낮밤 색조가 다시 켜지는 deck−10보다 위 — SeaMap) */
const WAKE_UNDER_DECK = 9;
/** 칸 이름표 한 줄 (fit = 지금 줌에 맞춘 글씨 — 칸 폭을 넘으면 이름을 줄인다) */
type Tag = {
  n: number;
  key: string;
  text: Phaser.GameObjects.BitmapText;
  fit: (zoom: number) => string;
  /** 12/10 QA: 이 폭(화면 px)에 맞춘 글씨 (화면 끝에서 줄일 때) */
  fitPx: (px: number) => string;
  /** 12/10 QA: 처음 불투명도 (물길을 지나는 배에 가리면 잠깐 흐리게 했다가 이 값으로) */
  a: number;
  /** placeTags가 고른 자리·글씨 (칸 가운데 근처 — 화면 안으로 밀기 전) */
  home?: { x: number; y: number; text: string; w: number };
};
/** 칸 이름표 글씨 색 (집 문패 첫 줄 · 내 집 · 빈 집터 — worldLots houseLotLabels·SignPlate PLATE_LOT_*) */
const TAG_HOUSE = 0xf2ead3;
const TAG_MINE = 0xffe39a;
/** 칸 이름표: 칸 폭에서 양옆으로 비울 여백 (월드 px, 합) · 물높이(선체 아래 끝)에서 글씨 위 끝까지 (월드 px) */
const TAG_PAD = 14;
/** 12/16 쪽배 칸 이름표: 글씨 폭(월드 px) · 물높이 위로 (배 옆 가운데쯤) */
const DINGHY_TAG_ROOM = 170;
const DINGHY_TAG_UP = 15;
export const MARINA_TAG_DY = 4;
/** 그림을 피해 아래로 더 내려도 되는 만큼 (월드 px — 아래 칸 위 끝 26px 앞까지) */
const TAG_SLIDE_Y = 4;
/** 12/10 QA: 화면 끝에서 이름표를 띄울 여백 (화면 px) · 칸이 화면에 이만큼(화면 px)도 안 보이면 밀지 않는다 */
const TAG_EDGE_PX = 6;
const TAG_MIN_ROOM_PX = 48;
/** 12/10 QA: 물길을 지나는 배 밑에 깔린 칸 이름표 불투명도 */
const TAG_UNDER_BOAT_ALPHA = 0.12;

export type SeaMarinaDeps = {
  scene: Phaser.Scene;
  atlas: GlyphAtlas;
  /** 바닷가 데크 depth (부잔교 바닥은 그 바로 아래, 사람·소품은 y 정렬) */
  deckDepth: number;
  dark: () => number;
  labelScale: () => number;
  /** 내 sid (실시간 요트 표 yacht:roster에서 내 배·항해 중인 배를 본다 — 없으면 MarinaBoat.mine만) */
  mySid?: () => Sid | null;
  /** 창구 상호작용 (SeaMap.setCartItems "marina") */
  setItems: (items: SeaInteractable[]) => void;
  /** 12/10 움직임 줄이기 (배 출렁임 끔) · 비 세기 0~1 (비 오면 조금 더 출렁) */
  reduced?: boolean;
  rain?: () => number;
};

/** 정박 그림: 칸에 요트 하나를 놓을 자리 (고물 끝을 손가락 쪽 sternX에, 선체 아래 끝을 물높이에 — 서쪽 칸은 좌우 뒤집음) */
export function marinaBoatOrigin(b: MarinaBerth, art: Pick<YachtArt, "w" | "hullBox">): { ox: number; oy: number; flip: boolean } {
  const flip = b.side === "W";
  const hb = art.hullBox;
  return { ox: flip ? b.sternX - (art.w - 1 - hb.x) : b.sternX - hb.x, oy: b.waterY - (hb.y + hb.h), flip };
}

export class SeaMarina {
  private concept: MapConcept;
  private readonly s: Phaser.Scene;
  private base: Phaser.GameObjects.GameObject[] = [];
  private baseGlows: Glow[] = [];
  private baseLights: Light[] = [];
  private lit: Phaser.GameObjects.Image[] = [];
  private signs: Phaser.GameObjects.Text[] = [];
  private postObjs: Phaser.GameObjects.GameObject[] = [];
  private postGlows: Glow[] = [];
  private postLights: Light[] = [];
  private boats: Boat[] = [];
  private tags: Tag[] = [];
  private postImg = new Map<number, Phaser.GameObjects.Image>();
  private tagScale = 0;
  private rosterAt = 0;
  private rosterSig = "";
  private homeSig = "";
  /** 12/10 QA: 이름표를 화면 안으로 민 기준 (화면 좌우 끝·글씨 크기 — 바뀌면 다시) */
  private clampSig = "";
  /** 칸마다 이름표 줄 그림 칸 (배·말뚝이 바뀌면 비운다 — 줌만 바뀌면 그대로) */
  private bands = new Map<number, ReturnType<SeaMarina["tagBand"]>>();
  private cfg: MarinaBoat[] = [];
  private dark = 0;
  private lastNow = 0;

  constructor(private readonly d: SeaMarinaDeps) {
    this.s = d.scene;
    this.concept = seaConceptNow();
    this.makeGlowTex();
    this.buildBase();
    this.buildBoats();
  }

  /** 창구 둘 + 12/9 정박한 요트 갑판 가구 자리 (앉기·눕기·켜기 — 배에 탄 사람만 쓴다: SeaScene yachtFurn) */
  private setItems(): void {
    this.d.setItems([
      { id: "marina:office", kind: "marinaOffice", x: MARINA_COUNTER.x, y: MARINA_COUNTER.y, r: MARINA_COUNTER_R, label: "마리나 사무소" },
      { id: "marina:shop", kind: "marinaShop", x: MARINA_SHOP_COUNTER.x, y: MARINA_SHOP_COUNTER.y, r: MARINA_COUNTER_R, label: "선박용품점" },
      ...this.boats.flatMap((b) => b.spots.map((q): SeaInteractable => ({ id: q.id, kind: "yachtFurn", x: q.x, y: q.y, r: q.r, label: q.label }))),
    ]);
  }

  /**
   * 12/10 칸에 서 있는 배의 물에 닿는 선체 상자 (헤엄·튜브·제트스키·카약이 못 들어간다 — 12/11 칸 물 통째는 더 막지 않아 이 선체가 막는다).
   * 나가 있는 배(출항·운전·귀항 — SeaYachtSail hulls가 맡는다)는 뺀다
   */
  dockedWet(): { x: number; y: number; w: number; h: number }[] {
    return this.dockedHulls().map((q) => q.r);
  }
  /** 12/11 칸에 서 있는 배 선체 (칸 번호와 같이 — 연안 운전하는 요트가 다른 칸 배 선체에 부딪힌다: SeaYachtSail) */
  dockedHulls(): { n: number; r: { x: number; y: number; w: number; h: number } }[] {
    const out: { n: number; r: { x: number; y: number; w: number; h: number } }[] = [];
    for (const b of this.boats) {
      if (b.place.ox !== b.home.ox || b.place.oy !== b.home.oy) continue;
      const dk = yachtDock(b.cfg.n, b.cfg.design ?? "modern", b.cfg.tier);
      if (dk) out.push({ n: b.cfg.n, r: yachtWetRect(dk.g, yachtDockPose(dk)) });
    }
    return out;
  }

  /** 12/9 그 칸에 정박한 배 자리표 (배에 탔는지 — protocol onYachtDeck) */
  deckOf(berth: number): YachtDock | null {
    const b = this.boats.find((x) => x.cfg.n === berth);
    return b ? yachtDock(berth, b.cfg.design ?? "modern", b.cfg.tier) : null;
  }

  /** 12/9 갑판 가구 서서 쓰기 (켜기·끄기는 내 화면 그림만 바꾼다). 안내 한마디 */
  furnUse(q: FurnSpot): string | null {
    const b = this.boats.find((x) => x.spots.includes(q) || x.spots.some((y) => y.id === q.id));
    return this.furnUseOn(b, q);
  }

  private furnUseOn(b: Boat | undefined, q: FurnSpot): string | null {
    const f = b?.dress?.furn.find((x) => x.u === q.u);
    const img = b?.furn.get(q.u);
    const v = FURN_TOGGLE_V[q.itemId];
    if (b && f && img && v) {
      const on = !b.on.has(q.u);
      if (on) b.on.add(q.u);
      else b.on.delete(q.u);
      const key = `marina-yf-${this.concept}-${q.itemId}-${f.dir}-${f.c ?? ""}-${on ? v : "off"}`;
      const cloth = f.row.dye ? dyeColor(f.c) : undefined;
      const g = yachtShopFurniture(q.itemId as YachtShopFurnId, f.dir, { concept: this.concept, v: on ? v : "", ...(cloth !== undefined ? { dye: cloth } : {}) }).g;
      if (!this.s.textures.exists(key)) this.s.textures.addCanvas(key, g.toCanvas());
      img.setTexture(key);
      // 앞 가장자리 덧그림(자쿠지 물 테 등)도 같은 그림으로
      const fr = b.front.get(q.u);
      const fg = fr ? furnFrontGrid(g, f) : null;
      if (fr && fg) {
        if (!this.s.textures.exists(`${key}-front`)) this.s.textures.addCanvas(`${key}-front`, fg.toCanvas());
        fr.setTexture(`${key}-front`);
      }
      if (!on) return `${f.row.name}을(를) 껐어요.`;
    }
    return FURN_USE_LINE[q.itemId] ?? null;
  }

  /** 12/10 켜기만 (이미 켜져 있으면 그대로 — 선상 그릴 요리 창을 열 때) */
  furnOn(q: FurnSpot): void {
    const b = this.boats.find((x) => x.spots.some((y) => y.id === q.id));
    if (b && !b.on.has(q.u)) this.furnUse(q);
  }

  /** 12/9 갑판 가구 E 자리 (상호작용 id로) + 그 배 칸 번호 */
  furnSpot(id: string): (FurnSpot & { berth: number }) | null {
    for (const b of this.boats) {
      const q = b.spots.find((x) => x.id === id);
      if (q) return { ...q, berth: b.cfg.n };
    }
    return null;
  }

  /** 정박한 요트 목록 (칸 번호마다 하나 — 없는 칸은 빈 칸) */
  setBoats(boats: readonly MarinaBoat[]): void {
    const seen = new Set<number>();
    this.cfg = boats.filter((b) => marinaBerth(b.n) && !seen.has(b.n) && seen.add(b.n));
    this.buildBoats();
  }

  private makeGlowTex(): void {
    const t = this.s.textures;
    if (t.exists(GLOW)) return;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const x = cv.getContext("2d")!;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,0.9)");
    gr.addColorStop(0.35, "rgba(255,255,255,0.35)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    t.addCanvas(GLOW, cv);
  }

  private addGlow(list: Glow[], x: number, y: number, sc: number, tint: number, day: number, night: number, kind: Glow["kind"]): void {
    list.push({ img: this.s.add.image(x, y, GLOW).setDepth(DEPTH.lights).setBlendMode(Phaser.BlendModes.ADD).setScale(sc).setTint(tint).setAlpha(day), day, night, kind });
  }

  private canvasTex(k: string, g: G): string {
    const key = tex(this.concept, k);
    if (!this.s.textures.exists(key)) this.s.textures.addCanvas(key, gToCanvas(g));
    return key;
  }

  private sign(x: number, y: number, text: string, color: string): Phaser.GameObjects.Text {
    const t = this.s.add.text(x, y, text, { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "13px", color, stroke: "#14101a", strokeThickness: 3, resolution: 3 }).setOrigin(0.5, 1).setDepth(DEPTH.labels - 4);
    this.signs.push(t);
    return t;
  }

  // ── 부잔교 · 광장 · 사무소 · 선박용품점 · 소품 ──
  private buildBase(): void {
    for (const o of this.base) o.destroy();
    for (const g of this.baseGlows) g.img.destroy();
    this.base = [];
    this.baseGlows = [];
    this.baseLights = [];
    this.signs = [];
    this.lit = [];
    const s = this.s;
    const c = this.concept;
    this.base.push(s.add.image(MARINA_X0, MARINA_Y0, this.canvasTex("floor", floorArt(c))).setOrigin(0, 0).setDepth(this.d.deckDepth - 2));
    // 12/13 운영자 어업지도단속선 계류 부잔교 (등대 데크 서쪽 끝)
    const pd = patrolDockArt(c);
    this.base.push(s.add.image(pd.x, pd.y, this.canvasTex("patrolDock", pd.g)).setOrigin(0, 0).setDepth(this.d.deckDepth - 2));
    const house = (art: ReturnType<typeof officeArt>, x0: number, pad: number, base: number, key: string): { x: number; y: number } => {
      const x = x0 - pad;
      const y = base - art.base;
      this.base.push(s.add.image(x, y, this.canvasTex(key, art.g)).setOrigin(0, 0).setDepth(base));
      const lit = s.add.image(x, y, this.canvasTex(`${key}Lit`, art.lit)).setOrigin(0, 0).setDepth(base + 0.1).setAlpha(0);
      this.base.push(lit);
      this.lit.push(lit);
      for (const [wx, wy] of art.windows) {
        this.addGlow(this.baseGlows, x + wx, y + wy, 0.72, 0xffd890, 0, 0.85, "win");
        this.baseLights.push({ x: x + wx, y: y + wy + 6, r: 27, a: 0.6 });
      }
      for (const [bx, by, col] of art.bulbs) this.addGlow(this.baseGlows, x + bx, y + by, 0.1, col, 0.35, 0.95, "bulb");
      return { x, y };
    };
    const off = officeArt(c);
    const o = house(off, MARINA_OFFICE.x0, OFFICE_PAD, MARINA_OFFICE.base, "office");
    this.base.push(this.sign(o.x + OFFICE_PAD + 27, o.y + off.base - 46, "달물결 마리나", "#bfe8ff"));
    const sh = shopArt(c);
    const p = house(sh, MARINA_SHOP.x0, SHOP_PAD, MARINA_SHOP.base, "shop");
    this.base.push(this.sign(MARINA_SHOP.x0 + 30, p.y + sh.base - 53, "선박용품점", "#ffe0b0"));
    const lp = lampPostArt(c);
    const lpKey = this.canvasTex("lampPost", lp.g);
    for (const q of MARINA_PROPS) {
      if (q.kind === "lamp") {
        this.base.push(s.add.image(q.x - 4, q.y - 31, lpKey).setOrigin(0, 0).setDepth(q.y));
        const lx = q.x - 4 + lp.lamp[0];
        const ly = q.y - 31 + lp.lamp[1];
        this.addGlow(this.baseGlows, lx, ly, 0.85, 0xffc878, 0.08, 0.8, "lamp");
        this.addGlow(this.baseGlows, lx, ly, 0.18, 0xfff0c8, 0.15, 0.9, "lamp");
        this.baseLights.push({ x: lx, y: ly + 10, r: 38, a: 0.75 });
        continue;
      }
      const a = propArt(q.kind, c);
      const key = this.canvasTex(`prop-${q.kind}`, a.g);
      this.base.push(s.add.image(q.x - a.ax, q.y - a.ay, key).setOrigin(0, 0).setDepth(q.y));
      for (const [bx, by, col] of a.bulbs) this.addGlow(this.baseGlows, q.x - a.ax + bx + 0.5, q.y - a.ay + by + 0.5, 0.1, col, 0.3, 0.95, "bulb");
      if (a.bulbs.length > 6) this.baseLights.push({ x: q.x, y: q.y - 16, r: 40, a: 0.5 });
    }
  }

  /** 칸 번호 말뚝 + 정박등 (빈 칸은 「분양」 작은 팻말) — 배가 바뀌면 다시 */
  private buildPosts(): void {
    for (const o of this.postObjs) o.destroy();
    for (const g of this.postGlows) g.img.destroy();
    this.postObjs = [];
    this.postImg.clear();
    this.postGlows = [];
    this.postLights = [];
    const taken = new Set(this.cfg.map((b) => b.n));
    for (const b of MARINA_BERTHS) {
      const free = !taken.has(b.n);
      const p = postArt(b.n, this.concept, free);
      const key = this.canvasTex(`post${b.n}-${free ? 1 : 0}`, p.g);
      const x = b.post.x - p.ax;
      const y = b.post.y - p.ay;
      const img = this.s.add.image(x, y, key).setOrigin(0, 0).setDepth(b.post.y);
      this.postObjs.push(img);
      this.postImg.set(b.n, img);
      this.addGlow(this.postGlows, x + p.lamp[0] + 0.5, y + p.lamp[1], 0.45, 0xffd080, 0.05, 0.85, "lamp");
      this.postLights.push({ x: x + p.lamp[0], y: y + p.lamp[1] + 6, r: 24, a: 0.6 });
    }
  }

  // ── 정박한 요트 ──
  private buildBoats(): void {
    for (const b of this.boats) {
      for (const x of b.alt ? [b, b.alt] : [b]) {
        for (const o of x.objs) o.destroy();
        for (const g of x.glows) g.img.destroy();
        for (const f of x.fx) f.glint.destroy();
      }
      b.turn?.destroy();
    }
    this.boats = [];
    this.buildPosts();
    for (const cfg of this.cfg) this.boats.push(this.placeBoat(marinaBerth(cfg.n)!, cfg));
    this.setItems();
    this.rosterSig = "";
    this.syncTags();
  }

  // ── 칸 이름표 (늘 보인다) ──

  /** 실시간 요트 표에서 내 배 칸 · 항해 중인 칸 (출항 5초 안내 동안은 아직 칸에 있다) */
  private live(): { mine: Set<number>; sea: Set<number> } {
    const mine = new Set<number>();
    const sea = new Set<number>();
    const me = this.d.mySid?.() ?? null;
    for (const e of bridge.last("yacht:roster")?.b ?? []) {
      if (me !== null && e.o === me) mine.add(e.b);
      if (e.sea || (e.sl && e.sl.ph !== "warn")) sea.add(e.b);
    }
    return { mine, sea };
  }

  /**
   * 칸마다 이름표 한 줄 (칸 아래쪽 물 위 — 선체 아래 끝과 아래 칸 사이 틈, 칸 가운데). 바뀐 칸만 다시 만든다.
   * 빈 칸 「N번 칸 분양 중」(빈 집터 글씨) · 배 「N번 칸 · 주인의 배 이름」(집 문패 첫 줄 — 내 배는 「(내 요트)」·금빛, 나가 있으면 「(항해 중)」)
   */
  private syncTags(): void {
    const { mine, sea } = this.live();
    this.rosterSig = `${[...mine].join(",")}|${[...sea].join(",")}`;
    const old = new Map(this.tags.map((t) => [t.n, t]));
    const next: Tag[] = [];
    const ls = this.d.labelScale();
    for (const b of MARINA_ALL_BERTHS) {
      const cfg = this.cfg.find((q) => q.n === b.n);
      // 12/13 어업지도단속선 칸(10번)은 배가 있을 때만 · 12/16 쪽배 칸(11~14)은 빈 칸도 「쪽배 N 분양 중」
      if (!cfg && isPatrolBerth(b.n)) continue;
      const dinghy = isDinghyBerth(b.n);
      const my = !!cfg && (cfg.mine === true || mine.has(b.n));
      const away = !!cfg && sea.has(b.n);
      const owner = cfg?.owner ?? "";
      const ship = cfg ? (cfg.name ?? cfg.defName ?? (dinghy ? "쪽배" : "요트")) : "";
      const key = cfg ? `${owner}|${ship}|${my ? 1 : 0}|${away ? 1 : 0}` : "free";
      const prev = old.get(b.n);
      if (prev?.key === key) {
        next.push(prev);
        old.delete(b.n);
        continue;
      }
      // 12/16 쪽배 칸은 칸이 작아 이름표를 배 동쪽 물 위에 (시안 05) — 폭은 넉넉히
      const room = dinghy ? (b.finger === 3 ? beachTagRoom(DINGHY_BEACH_PITCH) : DINGHY_TAG_ROOM) : b.box.x1 - b.box.x0 + 1 - TAG_PAD;
      // 12/13 어업지도단속선: 칸 번호·주인 이름 없이 「어업지도단속선」 (내 요트 표시 없음)
      // 12/17 운영자 「쪽배 칸도 누구 건지」: 해변 계류장도 요트 칸처럼 「쪽배 N · 주인의 배 이름 (내 쪽배)(항해 중)」 (칸 이름만 쓰던 compact 안 씀)
      const dl = dinghy ? { label: `쪽배 ${b.n - DINGHY_BERTH_N0 + 1}`, mineText: "(내 쪽배)" } : {};
      const info: MarinaTagInfo = cfg ? { n: b.n, owner, ship, mine: my && !isPatrolBerth(b.n), away, ...(isPatrolBerth(b.n) ? { noNum: true } : {}), ...dl } : { n: b.n, ...dl };
      // 12/12 고른 글씨는 꼭 아틀라스에 올린다 (없는 글자는 BitmapText가 건너뛴다 — 배 0척 채널에서 빈 칸이 「분양 중」만 보이던 것)
      const ready = (s: string) => {
        this.d.atlas.ensure(s);
        return s;
      };
      const fit = (zoom: number) => ready(marinaTagText(info, Math.floor(room * zoom), (t) => this.d.atlas.measure(t)));
      const fitPx = (px: number) => ready(marinaTagText(info, Math.floor(px), (t) => this.d.atlas.measure(t)));
      const zoom = 1 / ls;
      const text = this.s.add
        .bitmapText((b.box.x0 + b.box.x1) / 2, b.waterY + MARINA_TAG_DY, FONT_KEY, fit(zoom), FONT_PX)
        .setOrigin(0.5, 0)
        .setScale(ls)
        .setTint(!cfg ? PLATE_LOT_FREE.text : my ? TAG_MINE : TAG_HOUSE)
        .setAlpha(!cfg ? (PLATE_LOT_FREE.alpha ?? 0.8) : (PLATE_LOT_HOUSE.alpha ?? 0.9))
        .setDepth(DEPTH.labels - 3);
      prev?.text.destroy();
      old.delete(b.n);
      next.push({ n: b.n, key, text, fit, fitPx, a: text.alpha });
    }
    for (const t of old.values()) t.text.destroy();
    this.tags = next;
    this.bands.clear();
    this.tagScale = ls;
    this.placeTags(ls);
  }

  /**
   * 줌이 바뀌면 글씨 크기(1/zoom)·줄임·자리를 다시. 글씨 위 끝(잉크)은 물높이 + MARINA_TAG_DY, 가로는 칸 가운데 —
   * 이 칸 배 선체 밑동이나 아래 칸 배(키 큰 조타실·돛대)·말뚝 그림이 이름표 줄에 닿으면 그 그림을 피해 가장 가까운 빈 자리로 (옆으로 · 위아래 몇 px)
   */
  private placeTags(ls: number): void {
    const { top: padT, bottom: padB } = this.d.atlas.inkPad;
    for (const t of this.tags) {
      const b = marinaBerth(t.n)!;
      const s = t.fit(1 / ls);
      if (s !== t.text.text) t.text.setText(s);
      t.text.setScale(ls);
      const w = t.text.width;
      const inkH = t.text.height - (padT + padB) * ls;
      if (!this.bands.has(b.n)) this.bands.set(b.n, this.tagBand(b));
      const occ = this.bands.get(b.n) ?? null;
      // 12/16 쪽배 칸: 마리나 칸은 배 동쪽 물 위 (칸 오른쪽 끝에서 왼쪽 맞춤 · 물높이 위로), 해변 계류장은 배 바로 아래 (칸 이름만 — 시안 06)
      if (isDinghyBerth(b.n)) {
        const beach = b.finger === 3;
        // 12/17 해변 계류장은 칸 간격이 좁아 두 줄로 엇갈린다 (marinaTag beachTagPos)
        const bp = beachTagPos(b.n - DINGHY_BERTH_N0 - DINGHY_MARINA_COUNT, (b.box.x0 + b.box.x1) / 2, b.waterY + 3, inkH);
        const x = beach ? bp.x : b.box.x1 + 4 + w / 2;
        const y = beach ? bp.y : b.waterY - DINGHY_TAG_UP;
        t.text.setPosition(x, y - padT * ls);
        t.home = { x, y: y - padT * ls, text: s, w };
        continue;
      }
      const lo = b.box.x0 + TAG_PAD / 2;
      const hi = b.box.x1 - TAG_PAD / 2;
      const mid = Math.round((b.box.x0 + b.box.x1) / 2);
      let best: { x: number; y: number; cost: number } = { x: mid, y: b.waterY + MARINA_TAG_DY, cost: Infinity };
      for (let dy = 1 - MARINA_TAG_DY; dy <= TAG_SLIDE_Y; dy++) {
        const top = b.waterY + MARINA_TAG_DY + dy;
        // 이 높이에서 글씨 줄(위아래 1px 여유)에 그림이 있는 열 → 누적 합 (가로 구간 검사를 한 번에)
        const sum = new Int32Array((occ?.w ?? 0) + 1);
        if (occ) {
          const ya = Math.max(0, Math.floor(top) - 1 - occ.y0);
          const yb = Math.min(occ.h - 1, Math.ceil(top + inkH) + 1 - occ.y0);
          for (let x = 0; x < occ.w; x++) {
            let hit = 0;
            for (let y = ya; y <= yb && !hit; y++) hit = occ.px[y * occ.w + x];
            sum[x + 1] = sum[x] + hit;
          }
        }
        for (let cx = Math.ceil(lo + w / 2); cx <= Math.floor(hi - w / 2); cx++) {
          const cost = Math.abs(cx - mid) + 6 * Math.abs(dy);
          if (cost >= best.cost) continue;
          if (occ) {
            const xa = Math.max(0, Math.floor(cx - w / 2) - 1 - occ.x0);
            const xb = Math.min(occ.w - 1, Math.ceil(cx + w / 2) + 1 - occ.x0);
            if (sum[xb + 1] - sum[xa] > 0) continue;
          }
          best = { x: cx, y: top, cost };
        }
      }
      t.text.setPosition(best.x, best.y - padT * ls);
      t.home = { x: best.x, y: best.y - padT * ls, text: s, w };
    }
    this.clampSig = "";
    this.clampTags();
  }

  /**
   * 12/10 QA: 폰처럼 좁은 화면에서 손가락 부잔교 위에 서면 옆 칸 이름표가 화면 끝에서 잘렸다(「…츠 보트」·「6번…」) →
   * 화면에 걸친 이름표는 칸 안·화면 안(가장자리 여백)으로 밀고, 보이는 칸 폭보다 길면 그 폭에 맞춰 줄인다 (칸 번호·(내 요트)는 남는다).
   * 화면 안에 다 들어오는 이름표는 placeTags 자리 그대로. 카메라 좌우 끝이 1px 넘게 움직였을 때만 다시 잰다
   */
  private clampTags(): void {
    const v = this.s.cameras.main.worldView;
    const ls = this.tagScale || this.d.labelScale();
    const sig = `${Math.round(v.x)}|${Math.round(v.right)}|${Math.round(v.y)}|${Math.round(v.bottom)}|${ls.toFixed(4)}`;
    if (sig === this.clampSig) return;
    this.clampSig = sig;
    const m = TAG_EDGE_PX * ls;
    for (const t of this.tags) {
      const h = t.home;
      if (!h) continue;
      const b = marinaBerth(t.n)!;
      // 12/16 쪽배 칸 이름표는 칸 밖(동쪽 물)이라 칸 안으로 밀지 않는다
      if (isDinghyBerth(b.n)) continue;
      const lo = Math.max(b.box.x0 + TAG_PAD / 2, v.x + m);
      const hi = Math.min(b.box.x1 - TAG_PAD / 2, v.right - m);
      const inY = h.y < v.bottom && h.y + t.text.height > v.y;
      const cut = h.x - h.w / 2 < v.x + m || h.x + h.w / 2 > v.right - m;
      let text = h.text;
      let x = h.x;
      if (inY && cut && hi - lo >= TAG_MIN_ROOM_PX * ls) {
        if (hi - lo < h.w) text = t.fitPx((hi - lo) / ls);
        if (text !== t.text.text) t.text.setText(text);
        const w = t.text.width;
        x = w >= hi - lo ? (lo + hi) / 2 : Math.min(Math.max(h.x, lo + w / 2), hi - w / 2);
      } else if (text !== t.text.text) t.text.setText(text);
      t.text.setPosition(Math.round(x), h.y);
    }
  }

  /**
   * 12/10 QA: 칸을 떠나 물길을 지나는 배(출항·귀항 중)가 칸 이름표 위로 지나가면 그동안 이름표를 흐리게 —
   * 이름표는 사람 이름 줄과 같은 높은 깊이라 지나가는 배 갑판 위에 그대로 찍혀, 선장 이름과 글씨가 겹쳐 읽히지 않았다 (12/10 물길 출항 QA)
   */
  private fadeTagsUnderBoats(dt: number): void {
    const moving = this.boats.filter((b) => b.far === undefined && (b.place.ox !== b.home.ox || b.place.oy !== b.home.oy));
    const k = Math.min(1, dt / 160);
    for (const t of this.tags) {
      const r = t.text.getBounds();
      const under = moving.some((b) => r.x < b.place.ox + b.art.w && r.right > b.place.ox && r.y < b.place.oy + b.art.h && r.bottom > b.place.oy);
      const want = under ? Math.min(t.a, TAG_UNDER_BOAT_ALPHA) : t.a;
      const cur = t.text.alpha;
      if (Math.abs(want - cur) < 0.01) {
        if (cur !== want) t.text.setAlpha(want);
      } else t.text.setAlpha(cur + (want - cur) * k);
    }
  }

  /**
   * 이 칸 이름표 줄(물높이 조금 위 ~ 아래 칸 위 끝 아래)에 들어온 불투명 그림 칸 — 이 칸 배·아래 칸 배(칸에 있을 때)·아래 칸 말뚝. 없으면 null
   */
  private tagBand(b: MarinaBerth): { x0: number; y0: number; w: number; h: number; px: Uint8Array } | null {
    // 12/10 6칸: 같은 손가락·같은 쪽 바로 아래 줄 칸 (없으면 null — 윗줄 1~3번 아래는 빈 물길)
    const lower = MARINA_BERTHS.find((o) => o.finger === b.finger && o.side === b.side && o.row === b.row + 1) ?? null;
    const x0 = b.box.x0;
    const w = b.box.x1 - b.box.x0 + 1;
    const y0 = b.waterY - 2;
    const h = MARINA_TAG_DY + TAG_SLIDE_Y + 26;
    const imgs: Phaser.GameObjects.Image[] = [];
    if (lower) {
      const post = this.postImg.get(lower.n);
      if (post) imgs.push(post);
    }
    for (const n of lower ? [b.n, lower.n] : [b.n]) {
      const boat = this.boats.find((x) => x.cfg.n === n);
      if (boat && boat.place.ox === boat.home.ox && boat.place.oy === boat.home.oy)
        for (const o of boat.objs) if (o instanceof Phaser.GameObjects.Image && o !== boat.lit && o !== boat.cue && o !== boat.wake && !boat.occLit.includes(o) && !o.texture.key.endsWith("-water")) imgs.push(o);
    }
    const px = new Uint8Array(w * h);
    let any = false;
    for (const im of imgs) {
      const src = im.texture.getSourceImage();
      if (!(src instanceof HTMLCanvasElement)) continue;
      const ox = Math.round(im.x - im.displayOriginX);
      const oy = Math.round(im.y - im.displayOriginY);
      const r0 = Math.max(0, y0 - oy);
      const r1 = Math.min(src.height, y0 + h - oy);
      if (r1 <= r0) continue;
      const data = src.getContext("2d")?.getImageData(0, r0, src.width, r1 - r0).data;
      if (!data) continue;
      for (let r = 0; r < r1 - r0; r++)
        for (let x = 0; x < src.width; x++) {
          const gx = ox + x - x0;
          if (gx < 0 || gx >= w) continue;
          const sx = im.flipX ? src.width - 1 - x : x;
          if (data[(r * src.width + sx) * 4 + 3] <= 40) continue;
          px[(oy + r0 + r - y0) * w + gx] = 1;
          any = true;
        }
    }
    return any ? { x0, y0, w, h, px } : null;
  }

  /** 칸 이름표 글씨 (확인용 — 칸 번호 → 지금 글씨) */
  tagTexts(): Record<number, string> {
    return Object.fromEntries(this.tags.map((t) => [t.n, t.text.text]));
  }

  private placeBoat(b: MarinaBerth, cfg: MarinaBoat, at?: { ox: number; oy: number; flip: boolean }): Boat {
    const s = this.s;
    // 12/12 서쪽(뱃머리 왼쪽)은 거울이 아니라 배를 실제로 180° 돌린 그림 (yachtArt west — L틀, 아래에서 좌우 뒤집어 놓는다)
    const west = at ? at.flip : b.side === "W";
    // 12/9 선박용품(가구·깃발·무늬·이름판·조명)이 있으면 입힌 그림 (조명 테마로 바꾼 lit·lights) — game/sea/yacht/yachtDress
    const hex = (c: number | undefined) => (c === undefined ? null : `#${c.toString(16).padStart(6, "0")}`);
    const dress = cfg.deck?.length || (cfg.gear && Object.keys(cfg.gear).length) ? dressYacht({ tier: cfg.tier, design: cfg.design ?? "modern", hull: hex(cfg.hull), accent: hex(cfg.sail), deck: cfg.deck, gear: cfg.gear }, { concept: this.concept, west }) : null;
    const art: YachtArt = dress
      ? { ...dress.art, lit: dress.lit, lights: dress.lights }
      : yachtArt(cfg.tier, { concept: this.concept, sails: "furled", west, ...(cfg.design ? { design: cfg.design } : {}), ...(cfg.hull !== undefined ? { hull: cfg.hull } : {}), ...(cfg.sail !== undefined ? { sail: cfg.sail } : {}) });
    const key = `marina-yacht-${this.concept}-${cfg.design ?? "d"}-${cfg.tier}-${(cfg.hull ?? -1).toString(16)}-${(cfg.sail ?? -1).toString(16)}${dress ? `-g${strHash(dressKey(cfg.deck, cfg.gear))}` : ""}${art.west ? "-w" : ""}`;
    const T = s.textures;
    for (const k of ["water", "hull", "rig", "front", "lit"] as const) if (!T.exists(`${key}-${k}`)) T.addCanvas(`${key}-${k}`, art[k].toCanvas());
    const home = marinaBoatOrigin(b, art);
    const { ox, oy, flip } = at ?? home;
    const fx = (x: number) => (flip ? ox + (art.w - 1 - x) : ox + x);
    const img = (k: string, depth: number) => s.add.image(ox, oy, `${key}-${k}`).setOrigin(0, 0).setFlipX(flip).setDepth(depth);
    const lit = img("lit", this.d.deckDepth - 0.9).setAlpha(0);
    // 12/10 앞 뱃전 층은 물높이(칸 자리면 b.waterY와 같다) — 옮겨 그려도 같은 셈
    const waterY = oy + art.hullBox.y + art.hullBox.h;
    if (!T.exists(`${key}-cue`)) T.addCanvas(`${key}-cue`, art.cue.toCanvas());
    const cue = img("cue", oy + art.rigBase + 0.03).setAlpha(0);
    const water = img("water", this.d.deckDepth - 1.5);
    const layerImg: Partial<Record<YachtFxLayer, Phaser.GameObjects.Image>> = { hull: img("hull", this.d.deckDepth - 1), rig: img("rig", oy + art.rigBase), front: img("front", waterY + 1) };
    const objs: Phaser.GameObjects.GameObject[] = [water, layerImg.hull!, lit, layerImg.rig!, layerImg.front!, cue];
    // 12/12 서쪽 그림 가림 조각: 가까운 뱃전으로 온 높은 구조물(선실·천막·조타실)을 갑판 깊이 띠마다 사람과 y 정렬 (그 뒤에 선 사람은 가려진다).
    // 선체 층에도 같은 칸이 남아 있다 (띠 경계가 정수 아닌 줌에서 비어도 아래가 메운다) — 밤 불빛도 띠마다 (lit와 같이 어둠만큼)
    const occLit: Phaser.GameObjects.Image[] = [];
    const occStrips: { x: number; y: number; dz: number; i: number }[] = [];
    if (art.occl && art.occl.strips.length) {
      const oc = art.occl;
      const ok = `${key}-occ`;
      if (!T.exists(ok)) {
        const t = T.addCanvas(ok, oc.g.toCanvas());
        oc.strips.forEach((st, i) => {
          t?.add(`b${i}`, 0, 0, st.sy, st.w, st.h);
          t?.add(`l${i}`, 0, 0, oc.litY + st.sy, st.w, st.h);
        });
      }
      oc.strips.forEach((st, i) => {
        const x = flip ? ox + (art.w - st.x - st.w) : ox + st.x;
        const dz = oy + st.d + 0.5;
        objs.push(s.add.image(x, oy + st.y, ok, `b${i}`).setOrigin(0, 0).setFlipX(flip).setDepth(dz));
        occStrips.push({ x, y: oy + st.y, dz, i });
        const l = s.add.image(x, oy + st.y, ok, `l${i}`).setOrigin(0, 0).setFlipX(flip).setDepth(dz + 0.001).setAlpha(0);
        objs.push(l);
        occLit.push(l);
      });
    }
    const glows: Glow[] = [];
    const lights: Light[] = [];
    const dyeFx = this.boatFx(cfg, art, key, west, { ox, oy, flip }, layerImg, occStrips, objs, lights);
    for (const l of art.lights) {
      this.addGlow(glows, fx(l.x) + 0.5, oy + l.y + 0.5, Math.max(0.12, l.r / 60), l.c, 0.05, 0.85, "mast");
      lights.push({ x: fx(l.x), y: oy + l.y + 4, r: Math.max(10, l.r), a: 0.55 });
    }
    for (const [bx, by, col] of art.bulbs) this.addGlow(glows, fx(bx) + 0.5, oy + by + 0.5, 0.09, col, 0.3, 0.95, "bulb");
    let spots: FurnSpot[] = [];
    let furn = new Map<string, Phaser.GameObjects.Image>();
    let front = new Map<string, Phaser.GameObjects.Image>();
    if (dress) {
      const place = { ox, oy, flip };
      const pd = placeDress(s, key, dress, place, { hull: this.d.deckDepth - 1, rig: oy + art.rigBase, front: waterY + 1 }, cfg.name ?? "");
      objs.push(...pd.objs);
      furn = pd.furn;
      front = pd.frontOf;
      spots = furnSpots(b.n, dress, place);
    }
    // 12/10 트랩 (승강 발판 — game/sea/yacht/yachtTrap): 고물 끝에서 부잔교로 걸친 발판 (갑판 바로 위 · 사람 아래). 칸 자리면 펼침, 나가 있으면 접힘
    // 깊이는 y 정렬 (고물 선외기·발판 그림보다 앞, 트랩 위에 선 사람보다 뒤)
    const trapImg = (t: YachtTrapArt, k: string, depthY: number) => {
      const tk = `marina-trap-${this.concept}-${k}`;
      if (!T.exists(tk)) T.addCanvas(tk, t.g.toCanvas());
      const x = flip ? ox + (art.w - 1 - t.x) - (t.g.w - 1) : ox + t.x;
      return s.add.image(x, oy + t.y, tk).setOrigin(0, 0).setFlipX(flip).setDepth(oy + depthY);
    };
    const atHome = ox === home.ox && oy === home.oy && flip === home.flip;
    const trap = {
      open: trapImg(yachtTrapOpen(art.hullBox.x, art.board.y, this.concept), "open", art.board.y - 6).setVisible(atHome),
      fold: trapImg(yachtTrapFolded(art.hullBox.x, art.board.y, this.concept), "fold", art.board.y + 2).setVisible(!atHome),
    };
    // 12/16 쪽배는 작아서 트랩 발판이 없다 (칸 앞에서 바로 오르내린다 — 해변 계류장은 판이 배 옆이라 고물 발판이 물로 걸친다)
    if (isDinghyArt(cfg.design)) for (const o of [trap.open, trap.fold]) o.setAlpha(0);
    objs.push(trap.open, trap.fold);
    // 12/10 층마다 칸 자리 깊이 규칙을 적어 둔다 (움직이는 배는 이걸로 한 덩어리 깊이를 다시 매긴다 — yachtDepth)
    const zs = new Map<Phaser.GameObjects.GameObject, { u?: number; r?: number }>();
    let top = art.hullBox.y;
    for (const o of objs) {
      if (o === water) continue;
      const dz = (o as Phaser.GameObjects.Image).depth;
      if (dz < this.d.deckDepth + 100) zs.set(o, { u: dz - this.d.deckDepth });
      else if (dz < DEPTH.lights - 100) {
        zs.set(o, { r: dz - oy });
        top = Math.min(top, dz - oy);
      }
    }
    const boat: Boat = {
      cfg,
      objs,
      lit,
      glows,
      lights,
      spots,
      dress,
      furn,
      front,
      on: new Set(),
      place: { ox, oy, flip },
      home,
      art,
      key,
      cue,
      wake: null,
      plate: null,
      trap,
      water,
      zs,
      top,
      lump: false,
      zKey: `d:${oy}`,
      drawn: { ox, oy },
      sea: YACHT_SEA_DOCK,
      ph: yachtBobPhase(cfg.n),
      amp: this.d.reduced ? 0 : yachtBobAmp(YACHT_SEA_DOCK),
      bob: 0,
      W: waterY,
      lens: (d) => yachtLump(boat.W, d),
      wakeGeo: null,
      step: 0,
      turn: null,
      turnOn: false,
      occLit,
      fx: dyeFx,
    };
    return boat;
  }

  /**
   * 12/14 특수 색 덮개: 층(선체·마스트·앞 난간·서쪽 가림 조각)마다 부위 가면으로 구운 장면(무지개 흐름·광택 띠 — yachtDyeFx bakeYachtFx)을
   * 그 층 바로 위에 겹쳐 둔다 (무늬·가구·불빛 층보다 아래). 매 프레임 syncFx는 장·색·불투명도만 바꾼다 (텍스처는 배를 놓을 때 한 번). 야광은 밤 어둠 구멍(lights)도 몇 곳 연다
   */
  private boatFx(
    cfg: MarinaBoat,
    art: YachtArt,
    key: string,
    west: boolean,
    p: { ox: number; oy: number; flip: boolean },
    layerImg: Partial<Record<YachtFxLayer, Phaser.GameObjects.Image>>,
    occStrips: readonly { x: number; y: number; dz: number; i: number }[],
    objs: Phaser.GameObjects.GameObject[],
    lights: Light[],
  ): BoatFx[] {
    const parts = marinaFxParts(cfg);
    if (!parts.length) return [];
    const s = this.s;
    const T = s.textures;
    const out: BoatFx[] = [];
    // 무늬가 층·조각을 넘어 이어지게 배 그림 크기로 띠 범위를 맞춘다
    const span = yachtFxSpan(art.w, art.h);
    /**
     * 구운 장면들을 한 텍스처로 (장마다 f{i} · 서쪽 가림 조각은 장·조각마다 f{i}b{j}). 같은 배·색·판이면 이미 있는 텍스처를 쓴다 (굽지 않는다).
     * 돌려줌: 가면 상자 (없으면 null — 그 층엔 그 부위가 없다)
     */
    const sheetTex = (tk: string, bake: () => YachtFxBake | null, strips?: NonNullable<YachtArt["occl"]>["strips"]): YachtFxBake["box"] | null => {
      if (T.exists(tk)) return (T.get(tk).customData as { box?: YachtFxBake["box"] }).box ?? null;
      const b = bake();
      if (!b) return null;
      const { sheet, at } = packFrames(b.frames);
      const t = T.addCanvas(tk, sheet.toCanvas());
      if (!t) return null;
      t.customData = { box: b.box };
      at.forEach((a, f) => {
        if (!strips) t.add(`f${f}`, 0, a.x, a.y, b.box.w, b.box.h);
        else strips.forEach((st, j) => t.add(`f${f}b${j}`, 0, a.x, a.y + st.sy, st.w, st.h));
      });
      return b.box;
    };
    for (const fx of parts) {
      const part = fx.part as YachtDyePart;
      const masks = yachtFxMasks({ tier: cfg.tier, design: cfg.design ?? "modern", concept: this.concept, west, ...(cfg.hull !== undefined ? { hull: cfg.hull } : {}), ...(cfg.sail !== undefined ? { accent: cfg.sail } : {}) }, part);
      const imgs: BoatFxImg[] = [];
      let anchor: Phaser.GameObjects.Image | null = null;
      let pixels: number[] = [];
      for (const k of ["hull", "rig", "front"] as const) {
        const m = masks[k];
        const base = layerImg[k];
        if (!m || !base || m.w !== art.w || m.h !== art.h) continue;
        const b = sheetTex(`${key}-fx${part}${fx.kind}-${k}`, () => bakeYachtFx(m, fx, { span }));
        if (!b) continue;
        const tk = `${key}-fx${part}${fx.kind}-${k}`;
        const im = s.add
          .image(base.x + (p.flip ? art.w - b.x - b.w : b.x), base.y + b.y, tk, "f0")
          .setOrigin(0, 0)
          .setFlipX(p.flip)
          .setDepth(base.depth + (k === "hull" ? 0.02 : 0.01))
          .setVisible(false);
        imgs.push({ img: im, frame: (f) => `f${f}` });
        objs.push(im);
        const px = maskPixels(m);
        if (px.length > pixels.length) {
          pixels = px;
          anchor = base;
        }
      }
      // 서쪽 그림 가림 조각 (선체 층에서 오려 낸 높은 구조물 — 같은 띠 그림 위에). 가면은 조각을 쌓은 판 그대로 (조각 칸 → 배 그림 좌표로 무늬를 잇는다)
      const mo = masks.occl;
      const oc = art.occl;
      if (mo && oc && occStrips.length && mo.w === oc.g.w && mo.h === oc.g.h) {
        const coord = (x: number, y: number): [number, number] => {
          const st = oc.strips.find((q) => y >= q.sy && y < q.sy + q.h);
          return st ? [st.x + x, st.y + (y - st.sy)] : [x, y];
        };
        const ok = `${key}-fx${part}${fx.kind}-occ`;
        if (sheetTex(ok, () => bakeYachtFx(mo, fx, { coord, span, whole: true }), oc.strips)) {
          for (const st of occStrips) {
            const im = s.add.image(st.x, st.y, ok, `f0b${st.i}`).setOrigin(0, 0).setFlipX(p.flip).setDepth(st.dz + 0.0005).setVisible(false);
            imgs.push({ img: im, frame: (f) => `f${f}b${st.i}` });
            objs.push(im);
          }
        }
      }
      if (!imgs.length) continue;
      // 야광: 부위를 따라 어둠 구멍 몇 곳 (밤에 진짜로 빛나 보이게 — 배가 움직이면 setSail이 lights를 같이 옮긴다)
      if (fx.kind === "n" && anchor) for (const q of glowSpots(pixels, art.w, 4)) lights.push({ x: p.flip ? p.ox + (art.w - 1 - q.x) : p.ox + q.x, y: p.oy + q.y + 3, r: 16, a: 0.4 });
      const glint = s.add.image(0, 0, TEX.spark).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      out.push({ fx, imgs, glint, anchor, pixels, w: art.w, cur: -1 });
    }
    return out;
  }

  /** 12/14 특수 색 한 프레임 (장면·색·불투명도·반짝 별 — 앞·뒤·돌기 그림을 보이는 동안은 숨긴다) */
  private syncFx(b: Boat, now: number): void {
    const far = b.far ?? 1;
    const night = this.dark > YACHT_FX_NIGHT;
    for (const f of b.fx) {
      const { look, glint } = yachtFxLook(f.fx, now, b.cfg.n, night, this.d.reduced === true);
      const on = !b.turnOn && !!look && look.alpha > 0.01;
      const nf = on && look ? look.frame : f.cur;
      for (const q of f.imgs) {
        if (!on || !look) {
          if (q.img.visible) q.img.setVisible(false);
          continue;
        }
        if (nf !== f.cur) q.img.setFrame(q.frame(nf));
        q.img
          .setTint(look.tint)
          .setBlendMode(look.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
          .setAlpha(look.alpha * far)
          .setVisible(true);
      }
      f.cur = nf;
      const a = f.anchor;
      const q = !b.turnOn && a && glint.k > 0.05 ? fxSpot(f.pixels, f.w, glint.pick) : null;
      if (q && a) {
        f.glint
          .setPosition(a.x + (a.flipX ? f.w - 1 - q.x : q.x) + 0.5, a.y + q.y + 0.5)
          .setScale(0.5 + 0.6 * glint.k)
          .setAlpha(Math.min(1, glint.k) * far)
          .setDepth(a.depth + 0.03)
          .setVisible(true);
      } else if (f.glint.visible) f.glint.setVisible(false);
    }
  }

  /**
   * 12/10 출렁임·깊이 (매 프레임 — 텍스처는 그대로, 자리·깊이만). 물그늘은 출렁이지 않고 칸·항해 자리만 따른다.
   * 움직이는 배(lump)는 물높이 W 기준 한 덩어리 깊이, 정박한 배는 칸 자리 깊이 (자리가 바뀔 때만 다시 매긴다)
   */
  private drawBoat(b: Boat, dt: number, now = 0): void {
    const rough = b.sea.rough === true || (this.d.rain?.() ?? 0) > 0.3;
    const sea: YachtSea = rough ? { ...b.sea, rough } : b.sea;
    const want = this.d.reduced ? 0 : yachtBobAmp(sea);
    b.amp += (want - b.amp) * Math.min(1, dt / 1200);
    if (Math.abs(want - b.amp) < 0.01) b.amp = want;
    b.ph = (b.ph + (dt / yachtBobPeriod(sea)) * Math.PI * 2) % (Math.PI * 2);
    b.bob = yachtBob(b.ph, b.amp);
    const p = b.place;
    if (b.water.x !== p.ox || b.water.y !== p.oy) b.water.setPosition(p.ox, p.oy);
    const dx = p.ox - b.drawn.ox;
    const dy = p.oy + b.bob - b.drawn.oy;
    if (dx || dy) {
      for (const ob of b.objs) {
        if (ob === b.water || ob === b.wake) continue;
        const g = ob as Phaser.GameObjects.Image;
        g.setPosition(g.x + dx, g.y + dy);
      }
      for (const gl of b.glows) gl.img.setPosition(gl.img.x + dx, gl.img.y + dy);
      b.drawn = { ox: p.ox, oy: p.oy + b.bob };
    }
    // 12/10 위·아래 방향: 앞·뒤·돌기 장이면 옆모습 층을 숨기고 그 장 그림을 (그림이 아직이면 옆모습 그대로)
    if (this.turnFrame(b, now)) return;
    // 엔진 물살은 고물 흘수선에 붙어 같이 출렁인다 (시작점이 배와 같이)
    const wg = b.wakeGeo;
    if (b.wake?.visible && wg) b.wake.setPosition(p.flip ? b.drawn.ox + (b.art.w - wg.x - wg.w) : b.drawn.ox + wg.x, b.drawn.oy + wg.y);
    const zKey = `${b.lump ? "l" : "d"}:${p.oy}`;
    if (zKey === b.zKey) return;
    b.zKey = zKey;
    b.W = p.oy + b.art.hullBox.y + b.art.hullBox.h;
    const at = { oy: p.oy, W: b.W, top: b.top, deckDepth: this.d.deckDepth, lump: b.lump };
    for (const [o, z] of b.zs) (o as Phaser.GameObjects.Image).setDepth(yachtLayerDepth(z, at));
  }

  /**
   * 12/10 위·아래 방향 한 프레임: 앞·뒤·돌기 장이면 옆모습 층(선체·가구·깃발·이름판·트랩·물살·불빛)을 숨기고 그 장 그림을 보인다 (true).
   * 옆모습으로 돌아오면 숨긴 층을 되살린다. 그림 자료가 아직 안 왔으면 옆모습 그대로 (false)
   */
  private turnFrame(b: Boat, now: number): boolean {
    const want = b.step !== 0 && !!b.turn?.ready();
    if (want && b.turn) {
      if (!b.turnOn) {
        b.turnOn = true;
        for (const o of b.objs) (o as Phaser.GameObjects.Image).setVisible(false);
        for (const g of b.glows) g.img.setVisible(false);
      } else {
        // 칸 쪽 그림이 다시 켠 것(물살·트랩)도 숨긴 채로
        b.wake?.setVisible(false);
        if (b.trap.fold.visible) b.trap.fold.setVisible(false);
        if (b.trap.open.visible) b.trap.open.setVisible(false);
      }
      b.turn.setAlpha(b.far ?? 1);
      const ok = b.turn.show(b.step, b.place, b.bob, (W, d) => yachtLump(W, d), b.on, now, b.sea.kind === "sail" ? (b.sea.speed ?? 0) : 0);
      if (ok) {
        b.W = b.turn.W;
        b.zKey = "";
        return true;
      }
    }
    if (b.turnOn) {
      b.turnOn = false;
      b.turn?.hide();
      const atHome = b.place.ox === b.home.ox && b.place.oy === b.home.oy && b.place.flip === b.home.flip;
      for (const o of b.objs) (o as Phaser.GameObjects.Image).setVisible(true);
      for (const g of b.glows) g.img.setVisible(true);
      b.trap.open.setVisible(atHome);
      b.trap.fold.setVisible(!atHome);
      b.wake?.setVisible(false);
      b.zKey = "";
    }
    return false;
  }

  /** 12/10 위·아래 방향 그림이 준비됐는지 (그 칸 배 — 처음 물으면 그림을 불러 두기 시작한다) */
  turnReady(berth: number): boolean {
    const b = this.boats.find((x) => x.cfg.n === berth);
    if (!b) return false;
    b.turn ??= this.makeTurn(b);
    return b.turn.ready();
  }

  private makeTurn(b: Boat): YachtTurnView {
    return new YachtTurnView({ scene: this.s, key: b.key, design: b.cfg.design === "white" || b.cfg.design === "pearl" ? "modern" : b.cfg.design === "riviera" ? "runabout" : (b.cfg.design ?? "modern"), tier: b.cfg.tier, ...(b.cfg.hull !== undefined ? { hull: b.cfg.hull } : {}), ...(b.cfg.sail !== undefined ? { accent: b.cfg.sail } : {}), concept: this.concept, ...(b.cfg.gear ? { gear: b.cfg.gear } : {}), dress: b.dress, name: b.cfg.name ?? "", deckDepth: this.d.deckDepth, fx: marinaFxParts(b.cfg), salt: b.cfg.n, reduced: this.d.reduced === true });
  }

  /**
   * 12/10 그 칸 배 갑판 위 사람에게 줄 것: lift = 그림만 들어 올릴 px (배 출렁임과 같이), lens = 깊이 눌러 담기 (움직이는 배일 때만 — 정박은 null).
   * 그 칸에 배가 없으면 null
   */
  deckLook(berth: number): { lift: number; lens: ((d: number) => number) | null } | null {
    const b = this.boats.find((x) => x.cfg.n === berth);
    return b ? { lift: -b.bob, lens: b.lump ? b.lens : null } : null;
  }

  /** 12/10 그 칸 배 지금 출렁임 (px — 음수 = 위로, 없으면 0) */
  /** 3차 QA: 그 칸 배 그림(지금 보이는 모습 — 옆·앞·뒤) 맨 위 불투명 점의 월드 y (먼바다 다른 배 이름표 자리). 없으면 null */
  artTop(berth: number): number | null {
    const b = this.boats.find((x) => x.cfg.n === berth);
    if (!b) return null;
    if (b.turnOn && b.turn) return artTopOf(b.turn.images());
    const imgs: Phaser.GameObjects.Image[] = [];
    for (const o of b.objs) if (o instanceof Phaser.GameObjects.Image && o !== b.lit && o !== b.cue && o !== b.wake && !b.occLit.includes(o) && !o.texture.key.endsWith("-water")) imgs.push(o);
    return artTopOf(imgs);
  }

  /** 12/17 그 칸 배의 선체(갑판 그림) 층 깊이 — 빈 낚시 매트 빛을 갑판 위·사람 아래에 (움직이는 배는 덩어리 깊이가 매 프레임 바뀐다) */
  hullDepthOf(berth: number): number | null {
    const o = this.boats.find((x) => x.cfg.n === berth)?.objs[1] as Phaser.GameObjects.Image | undefined;
    return o ? o.depth : null;
  }

  bobOf(berth: number): number {
    return this.boats.find((x) => x.cfg.n === berth)?.bob ?? 0;
  }

  // ── 12/10 출항한 배 (game/sea/yacht/SeaYachtSail이 매 프레임 자리를 넣는다) ──

  /** 그 칸 배의 정박 자리 (그림 왼쪽 위·뒤집힘) */
  homeOf(berth: number): { ox: number; oy: number; flip: boolean } | null {
    return this.boats.find((x) => x.cfg.n === berth)?.home ?? null;
  }

  /** 그 칸 배의 장착 (뱃고동·물살) */
  gearOf(berth: number): YachtGear | undefined {
    return this.cfg.find((x) => x.n === berth)?.gear;
  }

  /**
   * 그 칸 배를 at 자리(그림 왼쪽 위·뒤집힘)에 그린다 (null = 칸 자리). 뒤집힘이 바뀌면 다시 놓고, 아니면 통째로 옮긴다 (y 정렬 층은 깊이도).
   * speed = 물살 세기(px/s), cue = 「여기서 운전」 키 표시 깜빡임, t = 시계(ms)
   */
  setSail(berth: number, at: { ox: number; oy: number; flip: boolean; ph?: number } | null, o: { speed: number; cue: boolean; t: number; sea?: YachtSea }): void {
    const i = this.boats.findIndex((x) => x.cfg.n === berth);
    if (i < 0) return;
    const b = this.boats[i];
    const to = at ? { ox: at.ox, oy: at.oy, flip: at.flip } : b.home;
    if (to.flip !== b.place.flip) {
      // 12/12 뱃머리를 돌리면 반대편 옆모습 한 벌로 바꾼다 (서쪽은 실제로 180° 돌린 그림 — 처음 한 번만 만들고 다음부터는 보이기만 바꾼다).
      // 출렁임·켠 가구·앞뒤 그림·숨김 상태는 그대로 이어진다
      this.boats[i] = this.swapSide(b, to.flip);
      this.setItems();
      this.setSail(berth, at, o);
      return;
    }
    // 12/10 위·아래 방향: 보이는 장 (각 22.5°마다 한 장 — 0이면 옆모습)
    b.step = Math.round((at?.ph ?? 0) / 22.5);
    if (b.step !== 0) b.turn ??= this.makeTurn(b);
    // 12/10 움직이는 배는 한 덩어리 깊이 · 물 상태(출렁임) — 그림 자리·깊이는 update(drawBoat)가 매 프레임 (game/sea/yacht/yachtDepth)
    b.lump = at !== null;
    b.sea = at ? (o.sea ?? { kind: "sail", speed: o.speed }) : YACHT_SEA_DOCK;
    const dx = to.ox - b.place.ox;
    const dy = to.oy - b.place.oy;
    if (dx || dy) {
      for (const l of b.lights) {
        l.x += dx;
        l.y += dy;
      }
      for (const q of b.spots) {
        q.x += dx;
        q.y += dy;
      }
      b.place = { ...to };
      if (o.t - this.spotsAt > 600) {
        this.spotsAt = o.t;
        this.setItems();
      }
    }
    // 12/10 트랩: 칸 자리에 닿아 있을 때만 펼친다 (출항하면 접고, 귀항해 닿으면 다시 편다)
    const atHome = to.ox === b.home.ox && to.oy === b.home.oy && to.flip === b.home.flip;
    b.trap.open.setVisible(atHome);
    b.trap.fold.setVisible(!atHome);
    b.cue.setAlpha((o.cue ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(o.t / 180)) : 0) * (b.far ?? 1));
    this.wakeOf(b, o.speed, o.t);
  }
  private spotsAt = 0;

  /**
   * 12/10 먼바다: 그 칸 배를 멀리 흐리게 (a = 불투명도 — 30% 바다색이 비치게 0.7, null = 원래대로). 밤 불빛·물살·키 표시도 같이 (update·setSail이 곱한다)
   */
  setFar(berth: number, a: number | null): void {
    const b = this.boats.find((x) => x.cfg.n === berth);
    if (!b || (b.far ?? null) === a) return;
    if (a === null) delete b.far;
    else b.far = a;
    const k = a ?? 1;
    for (const o of b.objs) if (o !== b.lit && o !== b.cue && o !== b.wake && !b.occLit.includes(o as Phaser.GameObjects.Image)) (o as Phaser.GameObjects.Image).setAlpha(k);
    b.turn?.setAlpha(k);
  }

  /** 엔진 물살 (고물 뒤 — 선박용품점 물살 장착을 따른다). 빠를수록 진하게, 두 장을 번갈아 */
  private wakeGeo = new Map<string, { x: number; y: number; w: number }>();

  private wakeOf(b: Boat, speed: number, t: number): void {
    if (speed < 4) {
      b.wake?.setVisible(false);
      return;
    }
    const id = (b.cfg.gear?.wake ?? "yw_basic") as YachtWakeId;
    const a = b.art;
    const frame = Math.floor(t / 160) % 2;
    // 12/10 물살은 고물 흘수선에서 V자로, 수면 아래에만 (배 그림 칸은 지운다 — game/sea/yacht/yachtDress yachtWake). 같은 배·물살·장면은 한 번만 만든다
    const key = `marina-wake2-${b.key}-${id}-${frame}`;
    let geo = this.wakeGeo.get(key);
    if (!geo || !this.s.textures.exists(key)) {
      const w = yachtWake(a, YACHT_WAKE_IDS.includes(id) ? id : "yw_basic", frame);
      if (!this.s.textures.exists(key)) this.s.textures.addCanvas(key, w.g.toCanvas());
      geo = { x: w.x, y: w.y, w: w.g.w };
      this.wakeGeo.set(key, geo);
    }
    // 고물(그림 왼쪽) 뒤 흘수선 — 뒤집힌 배는 오른쪽으로 (12/10 출렁임 포함 그림 자리 drawn 기준 — drawBoat가 같이 옮긴다)
    b.wakeGeo = geo;
    const ay = geo.y;
    const x = b.place.flip ? b.drawn.ox + (a.w - geo.x - geo.w) : b.drawn.ox + geo.x;
    if (!b.wake) {
      // 12/10 물살은 부잔교·선착장·데크·방파제·양식장 바닥(deck−2~) 아래 — 물 위에만 보이게 (밤 색조는 그대로 받는다)
      b.wake = this.s.add.image(x, b.drawn.oy + ay, key).setOrigin(0, 0).setDepth(this.d.deckDepth - WAKE_UNDER_DECK);
      b.objs.push(b.wake);
    }
    b.wake.setTexture(key).setPosition(x, b.drawn.oy + ay).setFlipX(b.place.flip).setVisible(true).setAlpha(Math.min(1, 0.3 + speed / 70) * (b.far ?? 1));
  }

  /**
   * 12/12 반대편 옆모습 한 벌로 (동쪽 ↔ 서쪽 — 서쪽은 배를 실제로 180° 돌린 그림). 처음이면 지금 자리에 만들고, 있으면 지금 자리로 옮겨 보인다.
   * 지금 상태(켠 가구·출렁임·멀리 흐림·앞뒤 그림)는 넘겨준다
   */
  private swapSide(b: Boat, flip: boolean): Boat {
    let nb = b.alt;
    if (!nb) nb = this.placeBoat(marinaBerth(b.cfg.n)!, b.cfg, { ox: b.place.ox, oy: b.place.oy, flip });
    else {
      // 떠나 있던 자리에서 지금 자리로 (불빛·가구 자리는 여기서, 그림은 drawBoat가 drawn 차이만큼)
      const dx = b.place.ox - nb.place.ox;
      const dy = b.place.oy - nb.place.oy;
      for (const l of nb.lights) {
        l.x += dx;
        l.y += dy;
      }
      for (const q of nb.spots) {
        q.x += dx;
        q.y += dy;
      }
      nb.place = { ox: b.place.ox, oy: b.place.oy, flip };
      for (const o of nb.objs) if (o !== nb.wake) (o as Phaser.GameObjects.Image).setVisible(true);
      for (const g of nb.glows) g.img.setVisible(true);
    }
    for (const o of b.objs) (o as Phaser.GameObjects.Image).setVisible(false);
    for (const g of b.glows) g.img.setVisible(false);
    for (const f of b.fx) f.glint.setVisible(false);
    b.wake?.setVisible(false);
    // 상태 넘기기
    nb.lump = b.lump;
    nb.sea = b.sea;
    nb.ph = b.ph;
    nb.amp = b.amp;
    nb.bob = b.bob;
    nb.step = b.step;
    nb.turn = b.turn;
    nb.turnOn = b.turnOn;
    b.turn = null;
    b.turnOn = false;
    nb.zKey = "";
    if (nb.turnOn) for (const o of nb.objs) (o as Phaser.GameObjects.Image).setVisible(false);
    if (nb.turnOn) for (const g of nb.glows) g.img.setVisible(false);
    if (b.far !== undefined) nb.far = b.far;
    else delete nb.far;
    const k = nb.far ?? 1;
    for (const o of nb.objs) if (o !== nb.lit && o !== nb.cue && o !== nb.wake && !nb.occLit.includes(o as Phaser.GameObjects.Image)) (o as Phaser.GameObjects.Image).setAlpha(k);
    // 켠 가구 (그림 변형)
    for (const u of nb.on) if (!b.on.has(u)) this.toggleFurn(nb, u);
    for (const u of b.on) if (!nb.on.has(u)) this.toggleFurn(nb, u);
    nb.alt = b;
    b.alt = undefined;
    return nb;
  }

  /** 켠 가구 그림 바꾸기 (furnUse와 같은 그림 — 한쪽 옆모습 한 벌 안에서) */
  private toggleFurn(b: Boat, u: string): void {
    const q = b.spots.find((x) => x.u === u);
    if (q) {
      this.furnUseOn(b, q);
      return;
    }
    if (b.on.has(u)) b.on.delete(u);
    else b.on.add(u);
  }

  // ── 매 프레임 ──
  update(now: number): void {
    const c = seaConceptNow();
    if (c !== this.concept) {
      this.concept = c;
      this.buildBase();
      this.buildBoats();
    }
    // 12/10 배 출렁임·깊이 (정박·항해 모두 — 자리만 옮긴다)
    const dt = this.lastNow ? Math.min(100, Math.max(0, now - this.lastNow)) : 16;
    this.lastNow = now;
    for (const b of this.boats) this.drawBoat(b, dt, now);
    const dark = this.d.dark();
    this.dark = dark;
    const t = now / 1000;
    const ls = this.d.labelScale();
    for (const x of this.signs) x.setScale(ls);
    if (Math.abs(ls - this.tagScale) > 1e-4) {
      this.tagScale = ls;
      this.placeTags(ls);
    }
    this.clampTags();
    this.fadeTagsUnderBoats(dt);
    // 내 배·항해 중 표시는 실시간 요트 표를 0.5초마다 본다 (바뀐 칸만 다시)
    if (now - this.rosterAt > 500) {
      this.rosterAt = now;
      const { mine, sea } = this.live();
      if (`${[...mine].join(",")}|${[...sea].join(",")}` !== this.rosterSig) this.syncTags();
      // 칸을 비웠던 배가 돌아오면(또는 나가면) 위 칸 이름표가 그 배 그림을 다시 피하게
      const home = this.boats.filter((b) => b.place.ox === b.home.ox && b.place.oy === b.home.oy).map((b) => b.cfg.n).join(",");
      if (home !== this.homeSig) {
        this.homeSig = home;
        this.bands.clear();
        this.placeTags(ls);
      }
    }
    const la = Math.min(1, dark * 1.6);
    for (const l of this.lit) l.setAlpha(la);
    for (const b of this.boats) {
      b.lit.setAlpha(Math.min(1, dark * 1.4) * (b.far ?? 1));
      for (const l of b.occLit) l.setAlpha(Math.min(1, dark * 1.4) * (b.far ?? 1));
      if (b.turnOn) b.turn?.night(dark);
      if (b.fx.length) this.syncFx(b, now);
    }
    let bi = 0;
    const farOf = new Map<Glow, number>();
    for (const b of this.boats) if (b.far !== undefined) for (const gl of b.glows) farOf.set(gl, b.far);
    for (const gl of [...this.baseGlows, ...this.postGlows, ...this.boats.flatMap((b) => b.glows)]) {
      const base = (gl.day + (gl.night - gl.day) * dark) * (farOf.get(gl) ?? 1);
      if (gl.kind === "bulb") gl.img.setAlpha(base * ((Math.floor(t * 2.5) + bi++) % 3 ? 1 : 0.35));
      else if (gl.kind === "lamp") gl.img.setAlpha(base * (0.92 + 0.08 * Math.sin(t * 7 + gl.img.x)));
      else gl.img.setAlpha(base);
    }
  }

  /** 밤 어둠 구멍 */
  addLights(lit: { add(x: number, y: number, r: number, a: number): void }): void {
    if (this.dark <= 0.01) return;
    for (const l of [...this.baseLights, ...this.postLights, ...this.boats.flatMap((b) => (b.turnOn && b.turn ? b.turn.lightsWorld : b.lights))]) lit.add(l.x, l.y, l.r, l.a);
  }

  destroy(): void {
    this.d.setItems([]);
    for (const b of this.boats) {
      for (const x of b.alt ? [b, b.alt] : [b]) {
        for (const o of x.objs) o.destroy();
        for (const g of x.glows) g.img.destroy();
        for (const f of x.fx) f.glint.destroy();
      }
      b.turn?.destroy();
    }
    for (const t of this.tags) t.text.destroy();
    for (const o of [...this.base, ...this.postObjs]) o.destroy();
    for (const g of [...this.baseGlows, ...this.postGlows]) g.img.destroy();
    this.boats = [];
    this.tags = [];
  }
}

/** 12/14 칸 배의 특수 색 부위들 (바탕 색이 있는 부위만 — 특수 색은 늘 색이 있다) */
export function marinaFxParts(cfg: Pick<MarinaBoat, "hull" | "sail" | "hullFx" | "sailFx"> & { design?: string }): DyeFxPart[] {
  const out: DyeFxPart[] = [];
  if (cfg.hullFx && cfg.hull !== undefined) out.push({ part: "hull", kind: cfg.hullFx, color: cfg.hull });
  if (cfg.sailFx && cfg.sail !== undefined && !isDinghyArt(cfg.design)) out.push({ part: "accent", kind: cfg.sailFx, color: cfg.sail });
  return out;
}

/** 짧은 문자열 해시 (텍스처 열쇠) */
function strHash(t: string): string {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
