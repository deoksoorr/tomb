import * as Phaser from "phaser";
import {
  OPEN_SEA,
  OPEN_SEA_ISLANDS,
  OPEN_SEA_ISLAND_SIZE,
  inOpenSea,
  onSchool,
  schoolAt,
  type OpenSeaSchool,
  type YachtPose,
} from "@tomb/protocol";
import { isSnowy, type MapConcept } from "@/lib/mapConcept";
import { bridge } from "../../bridge";
import { DEPTH } from "../../config";
import { addCanvasTexture } from "../../assets/manifest";
import { Grid } from "../../sprites/pixel";
import { gullArt, GULL_H, GULL_W } from "../seaArt";
import { SEA_DEPTH } from "../SeaMap";
import type { SeaMarina } from "../marina/SeaMarina";
import {
  JUMP_FISH_H,
  JUMP_FISH_W,
  OPEN_SEA_PATCH,
  OPEN_SEA_TILE,
  bigGroundGlintArt,
  birdShadowArt,
  cloudShadowArt,
  flockAt,
  flockMarkerArt,
  goldSparkleArt,
  groundChurnArt,
  groundRingArt,
  iceFloeArt,
  jumpFishArt,
  openSeaPatchArt,
  openSeaWaterArt,
  schoolShadowArt,
  snowFlakeArt,
  sternSprayArt,
  surfaceBoilArt,
  whitecapArt,
  xmasShipArt,
  type OpenSeaHour,
} from "./openSeaArt";
import { OpenSeaDecor, islandInView } from "./OpenSeaDecor";
import { OPEN_SEA_LAND_WARM, OpenSeaLands } from "./OpenSeaLands";
import { openSeaLandArt } from "./openSeaDecorArt";
import { XMAS_SHIP_SIZE, inXmasLane, nearIsland, openSeaBoatStern, openSeaSternSprayOn, xmasShipsAt } from "./openSeaDecorPlan";
import type { SeaYachtSail } from "./SeaYachtSail";
import { YachtSound } from "./yachtSound";
import { openSeaShipDots, openSeaShipName } from "./openSeaShips";
import { isDinghyArt } from "./yachtArt";

// 12/10 요트 2차 「먼바다」 맵 (배마다 따로인 넓은 바다 — 자리·어군·섬은 protocol openSea, 그림은 openSeaArt).
// 바닷가 장면(SeaScene) 안에서 맵을 바꾼다: 배가 먼바다 자리(OPEN_SEA, 월드 x ≥ 4096)로 넘어가면(출항 물보라가 다 덮인 순간 — 내 캐릭터가 그 자리에 있으면)
// 카메라·물리 경계를 먼바다로 옮기고 이 그림을 켠다. 귀항 물보라가 덮여 배가 칸 앞으로 돌아가면(또는 선장이 떠나 부잔교로 옮겨지면) 바닷가로.
//  - 물: 256 타일(네 방향 이음) + 1024 얼룩 겹 (축소 1.5에서 타일 반복이 줄무늬로 안 보이게) · 흰 물마루 · 구름 그림자(낮·노을) · 섬 14 · 해·달 반짝 길(노을·밤)
//  - 겨울·크리스마스: 유빙 · 눈 · (크리스마스) 뱃길을 지나가는 불 켜진 배 (월드 자리)
//  - 어군 3단계: ① 화면 밖 = 가장자리 물새 표시(큰 어군은 금빛 판 + 반짝) · 작은 지도 금빛 점 ② 화면 안 = 물빛·물 끓음·물새 떼·튀는 물고기
//    ③ 어장 위 = 배 밑 물고기 떼 그림자 · 금빛 테두리 · 칩·상황 버튼 「큰 어군 위」 표시 (SeaYachtSail ground — 12/10 닻은 멈추면 저절로)
//  - 12/10 운영자 확정 A안 「같은 바다」: 같은 채널 다른 먼바다 요트도 바닷가처럼 그대로 (4방향·출렁임·물살·갑판 사람·이름표 — 마리나 그림·원격 아바타),
//    배끼리 부딪히면 튕긴다 (서버 yBump — SeaYachtSail). 생물·꾸미기는 채널 시각으로 같이 (worldT · OpenSeaDecor 채널 시드). 어군만 배마다 따로 (내 배 것만 그린다)

export type OpenSeaViewDeps = {
  scene: Phaser.Scene;
  reduced: boolean;
  sail: () => SeaYachtSail | null;
  marina: () => SeaMarina | null;
  /** 내가 탄 배 (없으면 null) */
  aboard: () => { id: string; own: boolean } | null;
  player: () => { x: number; y: number };
  serverNow: () => number;
  hour: () => OpenSeaHour;
  concept: () => MapConcept;
  /** 그 칸 배 뱃고동 장착 (어장 도착 뱃고동) */
  hornOf: (berth: number) => string | undefined;
  /** 먼바다로 들어감·나옴 (장면이 카메라·물리 경계·기록을 맡는다). leave의 why = 귀항 · 선장 끊김(부잔교로) */
  onEnter: (boat: { id: string; b: number; nm: string } | null) => void;
  onLeave: () => void;
  /** 12/10 비 세기 0~1 (먼바다 빗방울 고리 — 없으면 0) */
  rain?: () => number;
  /** 12/10 같은 바다: 채널 번호 (생물 차례를 채널마다 같게) */
  channel?: () => number | null;
};

type SchoolGfx = {
  k: number;
  big: boolean;
  churn: Phaser.GameObjects.Image;
  glint: Phaser.GameObjects.Image | null;
  boil: Phaser.GameObjects.Image;
  birds: Phaser.GameObjects.Sprite[];
  shadows: Phaser.GameObjects.Image[];
  sparks: Phaser.GameObjects.Image[];
  jump: Phaser.GameObjects.Sprite;
  jumpAt: number;
  jumpXY: { x: number; y: number };
  under: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Image;
  mSpark: Phaser.GameObjects.Image[];
};

type Cap = { img: Phaser.GameObjects.Image; cell: string };

const D = {
  water: DEPTH.decal + 3150,
  patch: DEPTH.decal + 3160,
  cloud: DEPTH.decal + 3170,
  cap: DEPTH.decal + 3180,
  glitter: DEPTH.decal + 3190,
  churn: DEPTH.decal + 3200,
  glint: DEPTH.decal + 3210,
  boil: DEPTH.decal + 3220,
  under: DEPTH.decal + 3230,
  ring: DEPTH.decal + 3240,
  birdShadow: DEPTH.decal + 3250,
  floe: SEA_DEPTH.deck - 60,
  xmas: SEA_DEPTH.deck - 58,
  island: SEA_DEPTH.deck - 50,
  jump: SEA_DEPTH.deck - 40,
  bird: DEPTH.lights - 300,
  snow: DEPTH.lights - 250,
  marker: DEPTH.labels - 10,
} as const;
const BIRDS = { normal: 6, big: 10 } as const;
/** 화면 가장자리 어군 표시 수 (큰 어군 먼저, 가까운 순) */
const MARKERS = 4;
const MINI_MS = 250;
/** 작은 지도 칸 (배 둘레 — 월드) */
const MINI_WIN = { w: 2600, h: 1500 } as const;

const hash = (a: number, b: number, s = 0) => {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + s * 7919, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100_000) / 100_000;
};
const wrapC = (v: number, span: number) => ((((v + span / 2) % span) + span) % span) - span / 2;

export class OpenSeaView {
  private readonly s: Phaser.Scene;
  private active = false;
  private hour: OpenSeaHour = "day";
  private concept: MapConcept = "default";
  private schools: { id: string; g: OpenSeaSchool[] } | null = null;
  private readonly gfx = new Map<number, SchoolGfx>();
  private water: Phaser.GameObjects.TileSprite | null = null;
  private patch: Phaser.GameObjects.TileSprite | null = null;
  private islands: Phaser.GameObjects.Image[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];
  private caps: Cap[] = [];
  private floes: Cap[] = [];
  private flakes: { img: Phaser.GameObjects.Image; x: number; y: number; v: number }[] = [];
  /** 12/13 크리스마스 지나가는 배 (뱃길마다 하나 — 월드 자리, openSeaDecorPlan xmasShipsAt) */
  private xmasShips: Phaser.GameObjects.Image[] = [];
  private glitter: Phaser.GameObjects.Image | null = null;
  private stern: Phaser.GameObjects.Image | null = null;
  private names = new Map<string, Phaser.GameObjects.Text>();
  private miniAt = 0;
  private groundK: number | null = null;
  private groundNow: 1 | 2 | undefined = undefined;
  private readonly snd = new YachtSound();
  private gullAt = 0;
  private baked = 0;
  /** 12/11 배에 타 있는 동안 미리 굽는 다음 때 (장면 ms) */
  private idleBakeAt = 0;
  private readonly off: (() => void)[] = [];

  constructor(private readonly d: OpenSeaViewDeps) {
    this.s = d.scene;
    const last = bridge.last("yacht:schools");
    if (last) this.schools = last;
    this.off.push(bridge.on("yacht:schools", (m) => (this.schools = m)));
  }

  /** 지금 먼바다에 있는지 */
  get on(): boolean {
    return this.active;
  }

  /**
   * 물리 경계를 바닷가 + 먼바다로 넓혀 둘 때 (먼바다에 있거나 내 배가 [먼바다로] 항해 중 — 갑판에 붙은 캐릭터가 맵을 건너뛸 때
   * Arcade body.reset이 옛 경계로 잘리지 않게. 정박하거나 내리면 바닷가 경계로)
   */
  get wide(): boolean {
    if (this.active) return true;
    const me = this.d.aboard();
    return !!me && !!this.d.sail()?.openBoats().some((b) => b.id === me.id);
  }

  /** 내 배가 어장 위인지 (1 평범 · 2 큰 어군) — 선장 칩 금색 */
  get ground(): 1 | 2 | undefined {
    return this.active ? this.groundNow : undefined;
  }

  // ── 텍스처 ──

  private tex(key: string, make: () => Grid, frames?: { w: number; h: number }): string {
    if (!this.s.textures.exists(key)) addCanvasTexture(this.s, key, { canvas: make().toCanvas(), ...(frames ? { frameW: frames.w, frameH: frames.h } : {}) });
    return key;
  }
  private waterKey = () => this.tex(`os-water-${this.hour}-${this.concept}`, () => openSeaWaterArt(this.hour, this.concept));
  private patchKey = () => this.tex(`os-patch-${this.hour}`, () => openSeaPatchArt(this.hour));
  private gullKey = () => {
    const k = "os-gull";
    if (!this.s.textures.exists(k)) addCanvasTexture(this.s, k, { canvas: gullArt().grid.toCanvas(), frameW: GULL_W, frameH: GULL_H });
    return k;
  };
  private jumpKey = () => this.tex(`os-jump-${this.hour}`, () => jumpFishArt(this.hour), { w: JUMP_FISH_W, h: JUMP_FISH_H });

  /** 출항 안내·출항 중에 미리 한 장씩 굽는다 (맵이 바뀌는 순간 멈칫하지 않게) */
  private prebake(): void {
    const steps: (() => unknown)[] = [
      () => this.waterKey(),
      () => this.patchKey(),
      () => this.gullKey(),
      () => this.jumpKey(),
      () => [0, 1, 2, 3, 4, 5, 6].forEach((v) => this.tex(`os-isl-${v}-${this.concept}`, () => openSeaLandArt(v, this.concept))),
      () => [false, true].forEach((b) => this.tex(`os-churn-${b ? 1 : 0}-${this.hour}`, () => groundChurnArt(b, this.hour))),
      // 12/10 큰 땅 (해안선 거리·나무 자리 — 땅 하나씩)
      ...OPEN_SEA_LAND_WARM,
    ];
    if (this.baked < steps.length) steps[this.baked++]();
  }

  // ── 들어가기·나오기 ──

  private enter(boat: { id: string; b: number; nm: string } | null): void {
    this.active = true;
    const s = this.s;
    this.water = s.add.tileSprite(0, 0, 64, 64, this.waterKey()).setOrigin(0, 0).setDepth(D.water);
    this.patch = s.add.tileSprite(0, 0, 64, 64, this.patchKey()).setOrigin(0, 0).setDepth(D.patch);
    for (const i of OPEN_SEA_ISLANDS) this.islands.push(s.add.image(i.x, i.y, this.tex(`os-isl-${i.v}-${this.concept}`, () => openSeaLandArt(i.v, this.concept))).setOrigin(0.5, 1).setDepth(D.island));
    for (let v = 0; v < 5; v++) this.clouds.push(s.add.image(0, 0, this.tex(`os-cloud-${v % 2}`, () => cloudShadowArt(v % 2))).setDepth(D.cloud).setVisible(false));
    this.stern = s.add.image(0, 0, this.tex(`os-stern-0-${this.hour}`, () => sternSprayArt(0, this.hour))).setDepth(SEA_DEPTH.deck - 1.1).setVisible(false);
    // 12/10 먼바다 꾸미기 (깊은 물·산호 여울·떠다니는 것·불빛·지나가는 생물 — OpenSeaDecor)
    this.decor = new OpenSeaDecor({ scene: s, reduced: this.d.reduced, schools: () => this.schoolSpots, boat: () => this.boatNow(), serverNow: () => this.d.serverNow(), rain: () => this.d.rain?.() ?? 0, channel: () => this.d.channel?.() ?? null });
    // 12/10 큰 섬·해안 절벽 (조각으로 굽고 화면 밖은 끔 — OpenSeaLands)
    this.lands = new OpenSeaLands(s, this.d.reduced);
    this.d.onEnter(boat);
  }

  private leave(): void {
    this.active = false;
    for (const o of [this.water, this.patch, this.glitter, this.stern]) o?.destroy();
    this.water = this.patch = this.glitter = this.stern = null;
    for (const o of this.xmasShips) o.destroy();
    this.xmasShips = [];
    for (const o of [...this.islands, ...this.clouds]) o.destroy();
    this.decor?.destroy();
    this.decor = null;
    this.lands?.destroy();
    this.lands = null;
    this.islands = [];
    this.clouds = [];
    for (const c of [...this.caps, ...this.floes]) c.img.destroy();
    this.caps = [];
    this.floes = [];
    for (const tw of this.twinkles) tw.destroy();
    this.twinkles = [];
    for (const g of this.glints) g.destroy();
    this.glints = [];
    for (const f of this.flakes) f.img.destroy();
    this.flakes = [];
    for (const g of this.gfx.values()) this.dropGfx(g);
    this.gfx.clear();
    for (const t of this.names.values()) t.destroy();
    this.names.clear();
    this.groundK = null;
    this.groundNow = undefined;
    bridge.emit("openSea:mini", null);
    this.d.onLeave();
  }

  // ── 매 프레임 ──

  update(now: number, cam: Phaser.Cameras.Scene2D.Camera): void {
    const pl = this.d.player();
    const sail = this.d.sail();
    const me = this.d.aboard();
    const boats = sail?.openBoats() ?? [];
    const mine = me ? boats.find((b) => b.id === me.id) : undefined;
    // 출항 안내·출항 중에 미리 굽기 (먼바다로 나갈 때만)
    // 12/11 운영자 「바로바로 애니메이션으로」: 출항이 누르는 즉시 움직여서 그때 구우면 첫 0.3초가 끊긴다 → 배에 타 있는 동안(정박·연안) 0.25초에 한 장씩 미리
    if (!this.active && mine && mine.sl.ph !== "sail") this.prebake();
    else if (!this.active && me && now >= this.idleBakeAt) {
      this.idleBakeAt = now + 250;
      this.prebake();
    }
    const want = inOpenSea(pl.x, pl.y);
    if (want !== this.active) {
      if (want) this.enter(mine ? { id: mine.id, b: mine.b, nm: mine.nm } : null);
      else this.leave();
    }
    if (!this.active) return;
    const hour = this.d.hour();
    const concept = this.d.concept();
    if (hour !== this.hour || concept !== this.concept) {
      this.hour = hour;
      this.concept = concept;
      this.water?.setTexture(this.waterKey());
      this.patch?.setTexture(this.patchKey());
      for (let i = 0; i < this.islands.length; i++) {
        const isl = OPEN_SEA_ISLANDS[i];
        this.islands[i].setTexture(this.tex(`os-isl-${isl.v}-${concept}`, () => openSeaLandArt(isl.v, concept)));
      }
      for (const g of this.gfx.values()) this.dropGfx(g);
      this.gfx.clear();
      for (const c of this.caps) c.img.destroy();
      this.caps = [];
      for (const o of this.xmasShips) o.destroy();
      this.xmasShips = [];
      this.glitter?.destroy();
      this.glitter = null;
    }
    const v = cam.worldView;
    // 12/10 같은 바다: 물마루·구름·떠다니는 것은 서버 시각으로 (같은 바다 사람끼리 같은 때 같은 모양)
    const t = this.worldT();
    const zoom = cam.zoom || 1;
    this.drawWater(v, t);
    for (let i = 0; i < this.islands.length; i++) {
      const isl = OPEN_SEA_ISLANDS[i];
      const sz = OPEN_SEA_ISLAND_SIZE[isl.v];
      this.islands[i].setVisible(islandInView(isl, sz.w, sz.h, v));
    }
    if (this.lands) {
      this.lands.setLook(this.hour, this.concept);
      this.lands.update(v, t);
    }
    if (this.decor) {
      const st0 = this.d.serverNow();
      const me0 = this.d.aboard();
      this.schoolSpots = this.schools && me0 && this.schools.id === me0.id ? this.schools.g.map((q) => schoolAt(q, st0)) : [];
      this.decor.setLook(this.hour, this.concept);
      this.decor.update(v, t, zoom);
    }
    this.drawClouds(v, t);
    this.drawCaps(v, t);
    this.drawWinter(v, t, now);
    this.drawSky(v, t);
    const st = this.d.serverNow();
    const myPose = mine?.pose ?? null;
    this.drawSchools(v, t, st, zoom, myPose, mine?.sl.ph === "sail" ? mine.sl.anc === true : false, mine ? mine.b : null, me?.own === true);
    this.drawStern(mine ? { pose: mine.pose, speed: mine.speed, id: mine.id } : null, now);
    this.drawOthers(boats, me?.id ?? null, zoom);
    if (now >= this.miniAt) {
      this.miniAt = now + MINI_MS;
      this.emitMini(myPose ?? { x: pl.x, y: pl.y, f: 1 }, boats, me?.id ?? null, st);
    }
  }

  /** 같은 바다 사람끼리 같은 시계 (서버 시각 초 — 되돌지 않게 고정 기준에서 뺀 값) */
  private worldT(): number {
    return (this.d.serverNow() - 1_700_000_000_000) / 1000;
  }

  private drawWater(v: Phaser.Geom.Rectangle, t: number): void {
    const pad = 32;
    const x = Math.floor(v.x) - pad;
    const y = Math.floor(v.y) - pad;
    const w = Math.ceil(v.width) + pad * 2;
    const h = Math.ceil(v.height) + pad * 2;
    // 서쪽 바람: 물결 무늬가 아주 천천히 흐른다 (월드에 붙은 무늬 — 배가 움직이면 물이 지나간다)
    const drift = this.d.reduced ? 0 : t * 3;
    for (const [ts, size] of [
      [this.water, OPEN_SEA_TILE],
      [this.patch, OPEN_SEA_PATCH],
    ] as const) {
      if (!ts) continue;
      if (ts.width !== w || ts.height !== h) ts.setSize(w, h);
      ts.setPosition(x, y);
      ts.tilePositionX = (((x - OPEN_SEA.x0 + (ts === this.water ? drift : drift * 0.4)) % size) + size) % size;
      ts.tilePositionY = (((y - OPEN_SEA.y0) % size) + size) % size;
    }
  }

  private drawClouds(v: Phaser.Geom.Rectangle, t: number): void {
    const show = this.hour !== "night";
    const span = 2800;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      if (!show) {
        c.setVisible(false);
        continue;
      }
      const bx = hash(i, 1) * span + t * (6 + i);
      const by = hash(i, 2) * span * 0.6 + t * 1.5;
      c.setPosition(v.centerX + wrapC(bx - v.centerX, span), v.centerY + wrapC(by - v.centerY, span * 0.6)).setVisible(true).setAlpha(this.hour === "dusk" ? 0.6 : 1);
    }
  }

  /** 흰 물마루: 160px 칸마다 하나씩 (자리·숨 쉬는 때는 칸 해시) */
  private drawCaps(v: Phaser.Geom.Rectangle, t: number): void {
    const C = 160;
    const cx0 = Math.floor(v.x / C) - 1;
    const cy0 = Math.floor(v.y / C) - 1;
    const cx1 = Math.ceil(v.right / C);
    const cy1 = Math.ceil(v.bottom / C);
    let n = 0;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        if (hash(cx, cy, 3) > 0.55) continue;
        const ph = hash(cx, cy, 4) * Math.PI * 2;
        const a = Math.sin(t * 0.5 + ph);
        if (a < 0.35) continue;
        let cap = this.caps[n];
        if (!cap) {
          cap = { img: this.s.add.image(0, 0, this.tex(`os-cap-0-${this.hour}`, () => whitecapArt(0, this.hour))).setDepth(D.cap), cell: "" };
          this.caps.push(cap);
        }
        const kind = Math.floor(hash(cx, cy, 5) * 3);
        const key = `os-cap-${kind}-${this.hour}`;
        cap.img.setTexture(this.tex(key, () => whitecapArt(kind, this.hour)));
        cap.img
          .setPosition(Math.round(cx * C + hash(cx, cy, 6) * C), Math.round(cy * C + hash(cx, cy, 7) * C))
          .setAlpha(Math.min(1, (a - 0.35) * 2.2))
          .setVisible(true);
        n++;
      }
    for (let i = n; i < this.caps.length; i++) this.caps[i].img.setVisible(false);
    // 십자 반짝임 (해·달빛이 물결에 튀는 점 — 칸마다 드물게, 짧게 깜빡)
    const G = 220;
    let m = 0;
    if (!this.d.reduced)
      for (let cy = Math.floor(v.y / G); cy <= Math.ceil(v.bottom / G); cy++)
        for (let cx = Math.floor(v.x / G); cx <= Math.ceil(v.right / G); cx++) {
          if (hash(cx, cy, 21) > 0.4) continue;
          const a = Math.sin(t * (1.6 + hash(cx, cy, 22)) + hash(cx, cy, 23) * 9);
          if (a < 0.55) continue;
          let sp = this.twinkles[m];
          if (!sp) {
            sp = this.s.add.image(0, 0, this.tex("os-snow-2", () => snowFlakeArt(2))).setDepth(D.glitter).setBlendMode(Phaser.BlendModes.ADD);
            this.twinkles.push(sp);
          }
          sp.setPosition(Math.round(cx * G + hash(cx, cy, 24) * G), Math.round(cy * G + hash(cx, cy, 25) * G))
            .setAlpha(Math.min(1, (a - 0.55) * 2.5) * (this.hour === "night" ? 0.6 : 0.9))
            .setVisible(true);
          m++;
        }
    for (let i = m; i < this.twinkles.length; i++) this.twinkles[i].setVisible(false);
  }
  private twinkles: Phaser.GameObjects.Image[] = [];
  private decor: OpenSeaDecor | null = null;
  private lands: OpenSeaLands | null = null;
  /** 이번 프레임 어군 자리 (꾸미기가 어군 둘레를 비운다) */
  private schoolSpots: { x: number; y: number }[] = [];

  /** 내 배 (꾸미기 — 야광 플랑크톤 물살·지나가는 생물 자리) */
  private boatNow(): { id: string; x: number; y: number; f: 1 | -1; speed: number; stern: { x: number; y: number }; back: { x: number; y: number } } | null {
    const me = this.d.aboard();
    const b = me ? this.d.sail()?.openBoats().find((q) => q.id === me.id) : undefined;
    if (!b) return null;
    const dk = this.d.sail()?.dockOf(b.id);
    const hb = dk?.g.hb;
    if (!dk || !hb) return { id: b.id, x: b.pose.x, y: b.pose.y, f: b.pose.f, speed: b.speed, stern: { x: b.pose.x - b.pose.f * 60, y: b.pose.y }, back: { x: -b.pose.f, y: 0 } };
    return { id: b.id, x: b.pose.x, y: b.pose.y, f: b.pose.f, speed: b.speed, ...openSeaBoatStern(dk) };
  }

  /** 겨울·크리스마스: 떠다니는 유빙 · 눈 (그리고 크리스마스 밤엔 멀리 지나가는 불 켜진 배) */
  private drawWinter(v: Phaser.Geom.Rectangle, t: number, now: number): void {
    const snowy = isSnowy(this.concept);
    const xmas = this.concept === "christmas";
    // 유빙: 300px 칸마다 35% (천천히 흐른다)
    let n = 0;
    if (snowy) {
      const C = 300;
      const drift = this.d.reduced ? 0 : t * 2;
      for (let cy = Math.floor(v.y / C) - 1; cy <= Math.ceil(v.bottom / C); cy++)
        for (let cx = Math.floor((v.x - drift) / C) - 1; cx <= Math.ceil((v.right - drift) / C); cx++) {
          if (hash(cx, cy, 11) > 0.35) continue;
          const kind = Math.floor(hash(cx, cy, 12) * 4);
          // 12/10 섬(등대·난파선 등) 둘레엔 유빙을 두지 않는다 (섬 그림과 겹치지 않게)
          if (nearIsland(cx * C + hash(cx, cy, 13) * C + drift, cy * C + hash(cx, cy, 14) * C, 50)) continue;
          // 12/13 크리스마스 판: 지나가는 배 뱃길 띠엔 유빙을 두지 않는다 (배가 유빙 위로 겹쳐 지나가지 않게 — 유빙은 가로로만 흘러 y가 그대로)
          if (xmas && inXmasLane(cy * C + hash(cx, cy, 14) * C, 34)) continue;
          let f = this.floes[n];
          if (!f) {
            f = { img: this.s.add.image(0, 0, "__DEFAULT").setOrigin(0.5, 1).setDepth(D.floe), cell: "" };
            this.floes.push(f);
          }
          const key = this.tex(`os-floe-${kind}-${this.hour}`, () => iceFloeArt(kind, this.hour));
          if (f.cell !== key) {
            f.img.setTexture(key);
            f.cell = key;
          }
          const x = cx * C + hash(cx, cy, 13) * C + drift;
          const y = cy * C + hash(cx, cy, 14) * C;
          f.img.setPosition(Math.round(x), Math.round(y + Math.sin(t * 0.8 + cx) * 0.6)).setVisible(true);
          n++;
        }
    }
    for (let i = n; i < this.floes.length; i++) this.floes[i].img.setVisible(false);
    // 눈: 화면 둘레에 60송이 (바람 따라 비스듬히)
    const want = snowy && !this.d.reduced ? 60 : 0;
    while (this.flakes.length < want) {
      const k = this.flakes.length % 3;
      const img = this.s.add.image(0, 0, this.tex(`os-snow-${k}`, () => snowFlakeArt(k))).setDepth(D.snow);
      this.flakes.push({ img, x: v.x + Math.random() * v.width, y: v.y + Math.random() * v.height, v: 14 + Math.random() * 18 });
    }
    while (this.flakes.length > want) this.flakes.pop()!.img.destroy();
    const dt = Math.min(0.1, (now - (this.flakeAt || now)) / 1000);
    this.flakeAt = now;
    for (const f of this.flakes) {
      f.y += f.v * dt;
      f.x -= f.v * 0.45 * dt;
      if (f.y > v.bottom + 4 || f.x < v.x - 8 || f.x > v.right + 8 || f.y < v.y - v.height) {
        f.x = v.x + Math.random() * (v.width + 40);
        f.y = v.y - 4 - Math.random() * 20;
      }
      f.img.setPosition(Math.round(f.x), Math.round(f.y));
    }
    // 크리스마스: 먼바다 뱃길을 천천히 지나가는 불 켜진 배 (월드 자리 — 12/13 예전엔 화면에 붙어 내 배를 따라오고 줌마다 튀었다)
    if (this.concept === "christmas") {
      const lit = this.hour !== "day";
      const key = this.tex(`os-xmas-${lit ? 1 : 0}`, () => xmasShipArt(lit).grid);
      const ships = xmasShipsAt(t);
      const padX = XMAS_SHIP_SIZE.w / 2 + 8;
      ships.forEach((q, i) => {
        let img = this.xmasShips[i];
        if (!img) {
          img = this.s.add.image(0, 0, key).setOrigin(0.5, 1).setDepth(D.xmas).setScale(0.8);
          this.xmasShips.push(img);
        }
        const show = q.a > 0.01 && q.x > v.x - padX && q.x < v.right + padX && q.y > v.y && q.y - XMAS_SHIP_SIZE.h < v.bottom;
        img.setVisible(show).setPosition(Math.round(q.x), Math.round(q.y + Math.sin(t * 0.9 + i * 1.7) * 0.6));
        if (!show) return;
        if (img.texture.key !== key) img.setTexture(key);
        img.setFlipX(q.dir < 0).setAlpha(0.92 * q.a);
      });
    } else if (this.xmasShips.length) {
      for (const o of this.xmasShips) o.destroy();
      this.xmasShips = [];
    }
  }
  private flakeAt = 0;

  /**
   * 해·달빛 물결 반짝임 — 12/10 운영자 「햇빛 비추는 게 인위적, 배를 계속 따라와」: 화면에 붙은 반짝 길 대신
   * 물 위 월드 자리에 고정된 작은 반짝임을 넓게 흩어 저마다 잔잔히 켜졌다 꺼지게 (배가 움직이면 제자리에 남아 지나가요).
   * 해·달 쪽(화면 위쪽)만 조금 더 자주. 낮 흰빛 · 노을 살굿빛 · 밤 달빛(아주 은은하게). 땅 위는 땅 그림이 덮고, 물가 얕은 물엔 비쳐 보여요
   */
  private drawSky(v: Phaser.Geom.Rectangle, t: number): void {
    const G = 56;
    const H = this.hour;
    const dens = H === "night" ? 0.16 : H === "dusk" ? 0.3 : 0.24;
    const tint = H === "night" ? 0xcfe0ff : H === "dusk" ? 0xffd6a8 : 0xffffff;
    const peak = H === "night" ? 0.38 : H === "dusk" ? 0.8 : 0.65;
    let n = 0;
    if (!this.d.reduced && (this.d.rain?.() ?? 0) < 0.6)
      for (let cy = Math.floor(v.y / G); cy <= Math.floor(v.bottom / G) && n < 160; cy++)
        for (let cx = Math.floor(v.x / G); cx <= Math.floor(v.right / G) && n < 160; cx++) {
          const x = Math.round(cx * G + hash(cx, cy, 31) * G);
          const y = Math.round(cy * G + hash(cx, cy, 32) * G);
          const up = Math.max(0, 1 - (y - v.y) / (v.height * 0.45));
          if (hash(cx, cy, 33) > dens + up * 0.08) continue;
          const a = Math.sin(t * (0.7 + hash(cx, cy, 34) * 1.3) + hash(cx, cy, 35) * 6.28);
          if (a < 0.35) continue;
          const k = Math.floor(hash(cx, cy, 36) * 3);
          let g = this.glints[n];
          if (!g) {
            g = this.s.add.image(0, 0, "__DEFAULT").setDepth(D.glitter).setBlendMode(Phaser.BlendModes.ADD);
            this.glints.push(g);
          }
          g.setTexture(this.glintKey(k)).setTint(tint).setPosition(x, y).setAlpha(Math.min(1, (a - 0.35) / 0.65) * peak).setVisible(true);
          n++;
        }
    for (let i = n; i < this.glints.length; i++) this.glints[i].setVisible(false);
  }
  private glints: Phaser.GameObjects.Image[] = [];
  /** 반짝임 작은 그림 (0 점 · 1 짧은 가로 줄 · 2 작은 십자) — 1배 */
  private glintKey(k: number): string {
    return this.tex(`os-glint-${k}`, () => {
      const g = new Grid(k === 0 ? 1 : 3, k === 2 ? 3 : 1);
      if (k === 0) g.set(0, 0, 0xffffff);
      else if (k === 1) {
        g.set(0, 0, 0xffffff, 120);
        g.set(1, 0, 0xffffff);
        g.set(2, 0, 0xffffff, 120);
      } else {
        g.set(1, 1, 0xffffff);
        for (const [dx, dy] of [
          [0, 1],
          [2, 1],
          [1, 0],
          [1, 2],
        ])
          g.set(dx, dy, 0xffffff, 110);
      }
      return g;
    });
  }

  // ── 어군 ──

  private makeGfx(s0: OpenSeaSchool): SchoolGfx {
    const s = this.s;
    const big = s0.big;
    const H = this.hour;
    const churn = s.add.image(0, 0, this.tex(`os-churn-${big ? 1 : 0}-${H}`, () => groundChurnArt(big, H))).setDepth(D.churn);
    const glint = big ? s.add.image(0, 0, this.tex(`os-glint-1-${H}`, () => bigGroundGlintArt(H, 1))).setDepth(D.glint) : null;
    const boil = s.add.image(0, 0, this.tex(`os-boil-1-${H}`, () => surfaceBoilArt(H, 1))).setDepth(D.boil);
    const n = big ? BIRDS.big : BIRDS.normal;
    const gull = this.gullKey();
    const birds: Phaser.GameObjects.Sprite[] = [];
    const shadows: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < n; i++) {
      birds.push(s.add.sprite(0, 0, gull, 0).setOrigin(0.5, 1).setDepth(D.bird));
      shadows.push(s.add.image(0, 0, this.tex("os-birdsh", () => birdShadowArt())).setDepth(D.birdShadow));
    }
    const sparks: Phaser.GameObjects.Image[] = [];
    if (big) for (let i = 0; i < 4; i++) sparks.push(s.add.image(0, 0, this.tex(`os-spark-${i % 3}`, () => goldSparkleArt(i % 3))).setDepth(D.bird + 1).setBlendMode(Phaser.BlendModes.ADD));
    const jump = s.add.sprite(0, 0, this.jumpKey(), 0).setOrigin(0.5, 1).setDepth(D.jump).setVisible(false);
    const under = s.add.image(0, 0, this.tex(`os-under-${H}`, () => schoolShadowArt(0, H))).setDepth(D.under).setVisible(false);
    const r = big ? { rx: 98, ry: 42 } : { rx: 72, ry: 32 };
    const ring = s.add.image(0, 0, this.tex(`os-ring-${big ? 1 : 0}`, () => groundRingArt(r.rx, r.ry, big))).setDepth(D.ring).setVisible(false);
    const marker = s.add.image(0, 0, "__DEFAULT").setDepth(D.marker).setVisible(false);
    const mSpark: Phaser.GameObjects.Image[] = [];
    if (big) for (let i = 0; i < 4; i++) mSpark.push(s.add.image(0, 0, this.tex(`os-spark-${i % 3}`, () => goldSparkleArt(i % 3))).setDepth(D.marker + 1).setVisible(false));
    return { k: s0.k, big, churn, glint, boil, birds, shadows, sparks, jump, jumpAt: 0, jumpXY: { x: 0, y: 0 }, under, ring, marker, mSpark };
  }

  private dropGfx(g: SchoolGfx): void {
    for (const o of [g.churn, g.glint, g.boil, g.jump, g.under, g.ring, g.marker, ...g.birds, ...g.shadows, ...g.sparks, ...g.mSpark]) o?.destroy();
  }

  private drawSchools(v: Phaser.Geom.Rectangle, t: number, st: number, zoom: number, myPose: YachtPose | null, anchored: boolean, berth: number | null, own: boolean): void {
    const me = this.d.aboard();
    const list = this.schools && me && this.schools.id === me.id ? this.schools.g : [];
    const seen = new Set<number>();
    let ground: OpenSeaSchool | null = null;
    for (const s0 of list) {
      seen.add(s0.k);
      let g = this.gfx.get(s0.k);
      if (g && g.big !== s0.big) {
        this.dropGfx(g);
        g = undefined;
      }
      if (!g) this.gfx.set(s0.k, (g = this.makeGfx(s0)));
      const c = schoolAt(s0, st);
      const R = s0.big ? 130 : 100;
      const inView = c.x + R > v.x && c.x - R < v.right && c.y + R > v.y - 60 && c.y - R < v.bottom;
      const over = !!myPose && onSchool(s0, myPose, st);
      if (over && (!ground || s0.held || s0.big)) ground = s0;
      this.drawOne(g, s0, c, inView, over, t, v, zoom, myPose);
    }
    for (const [k, g] of this.gfx)
      if (!seen.has(k)) {
        this.dropGfx(g);
        this.gfx.delete(k);
      }
    this.drawMarkers(v, t, zoom);
    // 어장 위: 칩 금색 · 처음 들어오면 뱃고동 한 번 (닻을 내린 뒤엔 그대로)
    const gnow: 1 | 2 | undefined = ground ? (ground.big ? 2 : 1) : undefined;
    this.groundNow = gnow;
    const gk = ground?.k ?? null;
    if (gk !== null && gk !== this.groundK && !anchored && berth !== null) this.snd.horn(this.d.hornOf(berth), own ? 0.8 : 0.5);
    this.groundK = gk;
    // 갈매기 울음 (어군이 화면 안에 있으면 가끔)
    const nowMs = t * 1000;
    if (nowMs >= this.gullAt && [...this.gfx.values()].some((g) => g.churn.visible)) {
      this.gullAt = nowMs + 5000 + Math.random() * 7000;
      this.snd.gull(0.35);
    }
  }

  private drawOne(g: SchoolGfx, s0: OpenSeaSchool, c: { x: number; y: number }, inView: boolean, over: boolean, t: number, v: Phaser.Geom.Rectangle, zoom: number, myPose: YachtPose | null): void {
    const H = this.hour;
    const x = Math.round(c.x);
    const y = Math.round(c.y);
    // ② 화면 안: 물빛 · 물 끓음 · 물새 떼 · 튀는 물고기
    g.churn.setVisible(inView).setPosition(x, y);
    g.boil.setVisible(inView).setPosition(x, y);
    if (g.glint) g.glint.setVisible(inView).setPosition(x, y);
    for (let i = 0; i < g.birds.length; i++) {
      g.birds[i].setVisible(inView);
      g.shadows[i].setVisible(inView);
    }
    for (const sp of g.sparks) sp.setVisible(inView);
    if (inView) {
      g.churn.setAlpha(0.85 + 0.15 * Math.sin(t * 1.3 + s0.k));
      const bk = Math.floor(t * 3.3 + s0.k) % 3;
      g.boil.setTexture(this.tex(`os-boil-${bk + 1}-${H}`, () => surfaceBoilArt(H, bk + 1))).setAlpha(0.8 + 0.2 * Math.sin(t * 4 + s0.k));
      if (g.glint) {
        const gk = Math.floor(t * 2.5) % 2;
        g.glint.setTexture(this.tex(`os-glint-${gk + 1}-${H}`, () => bigGroundGlintArt(H, gk + 1))).setAlpha(0.75 + 0.25 * Math.sin(t * 3.1));
      }
      for (let i = 0; i < g.birds.length; i++) {
        const f = flockAt(i + s0.k * 13, t);
        const bx = Math.round(x + f.dx);
        const by = Math.round(y + f.dy);
        g.birds[i].setPosition(bx, Math.round(by - f.h)).setFrame(f.frame).setFlipX(f.flip);
        g.shadows[i].setPosition(bx, Math.round(by + f.h * 0.12));
      }
      for (let i = 0; i < g.sparks.length; i++) {
        const f = flockAt(i * 3 + 1 + s0.k * 13, t);
        const fr = Math.floor(t * 6 + i * 2) % 3;
        g.sparks[i]
          .setTexture(this.tex(`os-spark-${fr}`, () => goldSparkleArt(fr)))
          .setPosition(Math.round(x + f.dx * 1.1), Math.round(y + f.dy - f.h * 0.7))
          .setAlpha(0.6 + 0.4 * Math.sin(t * 5 + i));
      }
      // 튀는 물고기: 2.5~5초마다 어장 안 아무 데서 4프레임
      const nowMs = t * 1000;
      if (!this.d.reduced && nowMs >= g.jumpAt) {
        g.jumpAt = nowMs + 2500 + Math.random() * 2500;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.7;
        g.jumpXY = { x: Math.cos(a) * (s0.big ? 80 : 60) * r, y: Math.sin(a) * (s0.big ? 34 : 26) * r };
        g.jump.setFlipX(Math.random() < 0.5);
        g.jump.setData("t0", nowMs);
      }
      const j0 = (g.jump.getData("t0") as number | undefined) ?? -1e9;
      const fr = Math.floor((nowMs - j0) / 150);
      if (fr >= 0 && fr < 4) g.jump.setVisible(true).setFrame(fr).setPosition(Math.round(x + g.jumpXY.x), Math.round(y + g.jumpXY.y));
      else g.jump.setVisible(false);
    } else g.jump.setVisible(false);
    // ③ 어장 위: 배 밑 물고기 떼 그림자 · 금빛 테두리 (숨 쉬듯)
    g.ring.setVisible(over || s0.held);
    g.under.setVisible(over);
    if (over || s0.held) {
      g.ring.setPosition(x, y).setAlpha(0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.2)));
      if (over && myPose) {
        // 물고기 떼가 배 밑으로 모인다 (어장 가운데와 배 사이, 배 쪽으로 — 천천히 좌우로 흔들림)
        g.under.setPosition(Math.round(x + (myPose.x - x) * 0.6 + Math.sin(t * 0.7) * 4), Math.round(y + (myPose.y - 4 - y) * 0.6)).setAlpha(0.85);
      }
    }
    // ① 화면 밖: 가장자리 물새 표시 — 여기서는 숨기기만 하고 drawMarkers가 가까운·큰 어군 몇 개만 다시 켠다
    g.marker.setVisible(false);
    for (const m of g.mSpark) m.setVisible(false);
    if (!inView && myPose) this.offscreen.push({ g, s0, x, y, dist: Math.hypot(x - myPose.x, y - myPose.y) });
  }

  /** 화면 밖 어군 표시 후보 (이번 프레임) */
  private offscreen: { g: SchoolGfx; s0: OpenSeaSchool; x: number; y: number; dist: number }[] = [];

  /**
   * ① 화면 밖 어군: 가장자리 물새 표시 (방향 · 크기 = 거리 · 큰 어군은 금빛 판 + 반짝). 큰 어군 먼저, 가까운 순으로 MARKERS개까지,
   * 같은 가장자리에서 겹치면 가장자리를 따라 비켜 놓는다 (폰처럼 좁은 화면에서 한 줄로 몰리지 않게)
   */
  private drawMarkers(v: Phaser.Geom.Rectangle, t: number, zoom: number): void {
    const list = this.offscreen.sort((a, b) => Number(b.s0.big) - Number(a.s0.big) || a.dist - b.dist).slice(0, MARKERS);
    this.offscreen = [];
    // 화면에서 그림 1칸 = 2px (폰처럼 좁은 화면은 1.5px) — 줌을 바꿔도 같은 크기
    const k = (v.width * zoom < 700 ? 1.5 : 2) / zoom;
    const inset = 26 * k;
    const cx = v.centerX;
    const cy = v.centerY;
    const hw = Math.max(1, v.width / 2 - inset);
    const hh = Math.max(1, v.height / 2 - inset);
    const placed: { x: number; y: number }[] = [];
    const gap = 36 * k;
    for (const m of list) {
      const dx = m.x - cx;
      const dy = m.y - cy;
      const dir = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
      const size: 0 | 1 | 2 = m.dist > 1300 ? 0 : m.dist > 800 ? 1 : 2;
      const sx = Math.abs(dx) > 1e-3 ? hw / Math.abs(dx) : Infinity;
      const sy = Math.abs(dy) > 1e-3 ? hh / Math.abs(dy) : Infinity;
      const q = Math.min(sx, sy, 1);
      let mx = cx + dx * q;
      let my = cy + dy * q;
      // 옆 가장자리면 위아래로, 위·아래 가장자리면 옆으로 비킨다
      const side = sx <= sy;
      for (let tries = 0; tries < 6 && placed.some((p) => Math.hypot(p.x - mx, p.y - my) < gap); tries++) {
        if (side) my = Math.min(cy + hh, Math.max(cy - hh, my + (my >= cy ? -gap : gap)));
        else mx = Math.min(cx + hw, Math.max(cx - hw, mx + (mx >= cx ? -gap : gap)));
      }
      placed.push({ x: mx, y: my });
      mx = Math.round(mx);
      my = Math.round(my);
      m.g.marker
        .setTexture(this.tex(`os-mk-${size}-${m.s0.big ? 1 : 0}-${dir}`, () => flockMarkerArt(size, m.s0.big, dir)))
        .setPosition(mx, my)
        .setScale(k)
        .setAlpha(0.88 + 0.12 * Math.sin(t * 3 + m.s0.k))
        .setVisible(true);
      for (let i = 0; i < m.g.mSpark.length; i++) {
        const fr = Math.floor(t * 5 + i * 2) % 3;
        const a = (i / m.g.mSpark.length) * Math.PI * 2 + t * 0.8;
        m.g.mSpark[i]
          .setTexture(this.tex(`os-spark-${fr}`, () => goldSparkleArt(fr)))
          .setScale(k * 0.8)
          .setPosition(Math.round(mx + Math.cos(a) * 17 * k), Math.round(my + Math.sin(a) * 17 * k))
          .setVisible(true);
      }
    }
  }

  /** 내 배 고물 물보라 (달릴 때 — 엔진 물이 솟는 느낌, 두 장 번갈아) */
  private drawStern(b: { pose: YachtPose; speed: number; id: string } | null, now: number): void {
    const st = this.stern;
    if (!st) return;
    const dk = b ? this.d.sail()?.dockOf(b.id) : null;
    // 12/11 옆모습 그림이라 앞·뒷모습·돌기(ph) 중엔 끈다 — 위아래로 달리면 고물 물살은 돌린 그림(yachtTurnView wakeOf)이 그린다
    if (!b || !dk || !openSeaSternSprayOn(dk, b.speed, this.d.reduced)) {
      st.setVisible(false);
      return;
    }
    const fr = Math.floor(now / 90) % 2;
    const hb = dk.g.hb;
    const sternX = dk.flip ? dk.ox + (dk.g.w - 1 - hb.x) : dk.ox + hb.x;
    st.setTexture(this.tex(`os-stern-${fr}-${this.hour}`, () => sternSprayArt(fr, this.hour)))
      .setOrigin(dk.flip ? 0 : 1, 1)
      .setFlipX(dk.flip)
      .setPosition(Math.round(sternX), Math.round(dk.oy + hb.y + hb.h - 1))
      .setAlpha(Math.min(1, (b.speed - 30) / 50))
      .setVisible(true);
  }

  /**
   * 같은 채널 다른 먼바다 요트 (12/10 A안 같은 바다): 배·탄 사람은 바닷가처럼 그대로 그린다 (마리나 그림·원격 아바타 — 4방향·출렁임·물살·이름표).
   * 여기서는 배 이름만 돛대 위에 작게 (멀리서도 누구 배인지)
   */
  private drawOthers(boats: ReturnType<SeaYachtSail["openBoats"]>, mine: string | null, zoom: number): void {
    const seen = new Set<string>();
    for (const b of boats) {
      if (b.id === mine) continue;
      if (!inOpenSea(b.pose.x, b.pose.y)) continue;
      seen.add(b.id);
      let t = this.names.get(b.id);
      if (!t) {
        t = this.s.add.text(0, 0, openSeaShipName(b.nm, b.d), { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "12px", color: "#dfe9f2", stroke: "#14223a", strokeThickness: 3, resolution: 3 }).setOrigin(0.5, 1).setDepth(DEPTH.labels - 4);
        this.names.set(b.id, t);
      }
      // 3차 QA: 배 그림 맨 위(지금 모습 — 옆·앞·뒤, 출렁임 포함) 바로 위. 그림 상자 위 끝(dk.oy)은 빈 칸이 많아 90px쯤 허공에 떴다
      const dk = this.d.sail()?.dockOf(b.id);
      const art = this.d.marina()?.artTop(b.b) ?? null;
      const top = art !== null ? art - 2 : dk ? dk.oy + 4 : b.pose.y - 60;
      t.setPosition(Math.round(b.pose.x), Math.round(top)).setScale(1 / zoom).setAlpha(0.85);
    }
    for (const [id, t] of this.names)
      if (!seen.has(id)) {
        t.destroy();
        this.names.delete(id);
      }
  }

  /** 작은 지도 (배 둘레 칸 — 어군 금빛 점 · 섬 · 다른 먼바다 요트 — 12/10 같은 바다: 다른 배는 내 배와 다른 색 점, 칸 밖이면 가장자리에). 12/10 nm = 배 이름 (큰 지도 이름표 — components/yacht/OpenSeaBig) */
  private emitMini(p: YachtPose, boats: ReturnType<SeaYachtSail["openBoats"]>, mine: string | null, st: number): void {
    const win = { x: p.x - MINI_WIN.w / 2, y: p.y - MINI_WIN.h / 2, w: MINI_WIN.w, h: MINI_WIN.h };
    const inWin = (x: number, y: number) => x >= win.x && x <= win.x + win.w && y >= win.y && y <= win.y + win.h;
    const me = this.d.aboard();
    const g = (this.schools && me && this.schools.id === me.id ? this.schools.g : []).map((s) => ({ ...schoolAt(s, st), big: s.big }));
    const myD = mine ? boats.find((b) => b.id === mine)?.d : undefined;
    bridge.emit("openSea:mini", {
      boat: { x: Math.round(p.x), y: Math.round(p.y), f: p.f, ...(isDinghyArt(myD) ? { dg: true as const } : {}) },
      g: g.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y), big: q.big })),
      isl: OPEN_SEA_ISLANDS.filter((i) => inWin(i.x, i.y)).map((i) => ({ x: i.x, y: i.y, v: i.v })),
      ships: openSeaShipDots(boats, mine, inOpenSea, inWin),
      win,
    });
  }

  destroy(): void {
    for (const f of this.off) f();
    this.off.length = 0;
    if (this.active) this.leave();
    this.snd.destroy();
  }
}
