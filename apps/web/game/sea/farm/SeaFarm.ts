import * as Phaser from "phaser";
import {
  RAFT_RENEW_WINDOW_MS,
  SEA_FARM_BOAT,
  SEA_FARM_COUNTER,
  SEA_FARM_COUNTER_R,
  SEA_FARM_HUT,
  SEA_FARM_LADDERS,
  SEA_FARM_PENS,
  SEA_FARM_WALK,
  SEA_FARM_X0 as X0,
  SEA_FARM_Y0 as Y0,
  farmOutText,
  raftEndsIn,
  raftGrantMin,
  raftPriceFor,
  seaFarmDeckRect,
  seaFarmOfSpot,
  seaFarmPenAt,
  seaFarmPenDeck,
  seaFarmSpot,
  type RaftBoardEntry,
  type RaftOutWhy,
  type SeaFarmLadder,
  type Sid,
} from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { request } from "@/lib/api";
import { chimeForRaftRenew } from "@/lib/raftChime";
import type { RaftMine, RaftStatusResponse } from "@/lib/raft/types";
import { bridge, type RaftPrompt } from "../../bridge";
import type { Player } from "../../entities/Player";
import type { MoveInput } from "../../logic/movement";
import type { RealtimeClient } from "../../net/RealtimeClient";
import { seaConceptNow } from "../SeaConceptDecor";
import type { SeaInteractable } from "../seaTypes";
import { lampArt } from "../../camp/raftBoothArt";
import { BOT, FARM_CORNER, FARM_H, FARM_POST, FARM_W, farmArt, G, MID, PENS, PLAT, penDeck, ROD_ENDS, WALK, type FarmArt } from "./seaFarmArt";

// 12/9 바닷가 「달물결 양식장」 (등대 동쪽 앞바다). 규칙·숫자는 protocol seaFarm.ts(자리)·raft.ts(입장권 — 캠핑장 좌대와 같은 규칙), 판매는 웹 /api/sea/farm,
// 발판 막기·내려보내기는 실시간 서버(farmOut). 캠핑장 좌대(game/camp/CampRafts)와 같은 틀:
//  - 헤엄쳐 와서 부잔교 북쪽 사다리 둘로만 오른다 (둘레 막이에 사다리 칸만 비움 — 물속 사다리 밑에서 위로·E면 짧게 오르는 연출). 판자 위는 걷는다 (헤엄 자세 아님)
//  - 가두리 물칸·관리 오두막·관리선은 막는다. 오두막 앞 창구에서 E → 양식장 창구 창 (components/camp/RaftBooth kind farm)
//  - 내 칸이 아니면 좌대 발판을 막고(부드럽게 보이게 화면도 — 서버가 최종 판정), 발판 의자(낚시 자리)는 자동 낚시만
//  - 쓰는 칸 번호 말뚝 위에 주인 이름표 · 주인이 의자에 앉아 있으면 받침에서 그물 쪽으로 낚싯대 넷과 찌 넷 (밤엔 전자찌 불빛)
//  - 끝나기 10분 전부터 내 발판 위에 있으면 연장 칸 (RaftRenew kind farm) · 남은 시간은 [냄비] 칩 (sea:farm:ticket)
//  - 가두리 안 물고기 그림자가 돌고 가끔 물 튀김 · 밤엔 등불·창·부표 신호등·전구 (일반·겨울·크리스마스 판)
//  - 현황등 (캠핑장 좌대 매표소와 같은 lampArt — 빈 칸 초록 · 입장 중 빨강, 실시간 주인 표 그대로, 밤엔 빛): 오두막 창구 옆 현황판 여섯 + 칸 번호 말뚝 위 작은 등

const GLOW = "seafarm-glow";
const FISH = "seafarm-fish2";
const FISH_S = "seafarm-fish-s";
const BOB = "seafarm-bob";
const tex = (c: MapConcept, k: string) => `seafarm-${c}-${k}`;
/** 현황등 2×2 (캠핑장 좌대 매표소 lampArt 그대로 — free = 빈 칸, lit = 밤) */
const LAMP_TEX = (free: boolean, lit: boolean) => `seafarm-lamp-${free ? 1 : 0}${lit ? 1 : 0}`;
/** 이만큼 어두우면 현황등을 밤 그림(더 밝은 색)으로 */
const LAMP_LIT_AT = 0.45;
const toCanvas = (g: G): HTMLCanvasElement => {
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
const LABEL_TINT = "#ffe8b0";
const MINE_TINT = "#b8f0c8";
/** 사다리 밑(물속)에서 이만큼 안이면 오를 수 있다 (12/10 「사다리 찾기 어렵다」 → 14 → 26: 근처까지 헤엄쳐 오면 「E 사다리 오르기」가 뜬다) */
const LADDER_REACH = 26;

type Glow = { img: Phaser.GameObjects.Image; day: number; night: number; kind: "lamp" | "win" | "beacon" | "bulb" };
type Fish = { img: Phaser.GameObjects.Image; pen: (typeof PENS)[number]; cx: number; cy: number; rx: number; ry: number; sp: number; ph: number };
/** 현황등 하나 (n번 칸 — 오두막 현황판·칸 번호 말뚝) */
type Lamp = { n: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; big: boolean };
type Ring = { x: number; y: number; t: number };
type Rig = { n: number; rods: Phaser.GameObjects.Image; bobs: Phaser.GameObjects.Image[]; leds: Phaser.GameObjects.Image[]; y0: number[]; mine: boolean };

export type SeaFarmDeps = {
  scene: Phaser.Scene;
  reduced: boolean;
  /** 판 그림 깊이 (바닷가 데크 층 — 물 위, 사람 아래) */
  deckDepth: number;
  colliders: Phaser.Physics.Arcade.StaticGroup;
  player: () => Player;
  net: () => RealtimeClient;
  seats: () => ReadonlyMap<string, Sid>;
  toast: (message: string) => void;
  /** 지금 어둠 세기 0~1 */
  dark: () => number;
  /** 서버가 내려보냈다: 이 자리로 옮긴다 (앉아 있으면 일어나서) */
  warp: (x: number, y: number) => void;
  splash: (x: number, y: number) => void;
  /** 창구 상호작용 (SeaMap.setCartItems "farm") */
  setItems: (items: SeaInteractable[]) => void;
  labelScale: () => number;
};

export class SeaFarm {
  private concept: MapConcept;
  private art!: FarmArt;
  private readonly imgs: Record<"floor" | "hut" | "lit" | "postsN" | "postsM" | "postsS" | "boat" | "decoN" | "decoS", Phaser.GameObjects.Image>;
  private readonly lamps: Lamp[] = [];
  /** 현황등을 밤 그림으로 그리는지 */
  private lampLit = false;
  private readonly sign: Phaser.GameObjects.Text;
  private glows: Glow[] = [];
  private readonly fish: Fish[] = [];
  private readonly rings: Ring[] = [];
  private nextLadderRing = 0;
  private ladderRingI = 0;
  private readonly fx: Phaser.GameObjects.Graphics;
  private nextRing = 0;
  private dark = 0;
  // ── 입장권 (CampRafts와 같은 판단) ──
  /** 양식장 입장권을 파는 서버인지 (상태·주인 표를 한 번이라도 받았으면) — 아니면 발판을 막지 않는다 */
  private enabled = false;
  private mine: RaftMine | null = null;
  private mineKnown = false;
  private dayLeftMin = 0;
  private offset = 0;
  private board: RaftBoardEntry[] = [];
  private readonly zones = new Map<number, Phaser.GameObjects.Zone>();
  private readonly labels = new Map<number, Phaser.GameObjects.Text>();
  private readonly rigs = new Map<number, Rig>();
  private promptKey = "";
  private ticketKey = "";
  private warnedAt = 0;
  private endWarned = 0;
  private checkAt = 0;
  private loading = false;
  private readonly offs: (() => void)[] = [];
  /** 사다리 오르내리는 중 */
  private climb: { lad: SeaFarmLadder; up: boolean; t0: number } | null = null;

  constructor(private readonly d: SeaFarmDeps) {
    const s = d.scene;
    this.concept = seaConceptNow();
    this.bake(this.concept);
    this.makeShared();
    const img = (k: string, depth: number) => s.add.image(X0, Y0, tex(this.concept, k)).setOrigin(0, 0).setDepth(depth);
    const A = this.art;
    this.imgs = {
      floor: img("floor", d.deckDepth - 2),
      hut: img("hut", Y0 + A.hutBase),
      lit: img("lit", Y0 + A.hutBase + 0.1).setAlpha(0),
      // 등불 말뚝: 북쪽(부잔교·관리 마루)과 남쪽(아래 판)을 깊이가 다르게 (사람이 말뚝 앞·뒤로 지나간다)
      postsN: img("posts", Y0 + WALK.y0 + 4).setCrop(0, 0, FARM_W, A.postsSplit),
      postsM: img("posts", Y0 + MID.y1).setCrop(0, A.postsSplit, FARM_W, A.postsSplit2 - A.postsSplit),
      postsS: img("posts", Y0 + BOT.y0 + 4).setCrop(0, A.postsSplit2, FARM_W, FARM_H - A.postsSplit2),
      boat: img("boat", Y0 + A.boatBase),
      // 장식: 부잔교 북쪽 전구 줄은 부잔교 깊이(사람 뒤), 나머지는 마루 남동쪽 모서리 깊이
      decoN: img("deco", Y0 + WALK.y0).setCrop(0, 0, FARM_W, A.decoSplit),
      decoS: img("deco", Y0 + A.decoBase).setCrop(0, A.decoSplit, FARM_W, FARM_H - A.decoSplit),
    };
    this.sign = s.add
      .text(X0 + (PLAT.x0 + PLAT.x1) / 2 - 4, Y0 + PLAT.y0 + 5, "달물결 양식장", { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "13px", color: "#bfe8ff", stroke: "#14101a", strokeThickness: 3, resolution: 3 })
      .setOrigin(0.5, 1)
      .setDepth(109_500);
    this.fx = s.add.graphics().setDepth(d.deckDepth - 1);
    // 가두리마다 물고기 그림자 넷 (큰 셋 + 작은 하나)
    for (const p of PENS) {
      const deck = penDeck(p);
      const top = deck.y1 + 4;
      for (let i = 0; i < 4; i++) {
        const cx = X0 + (p.x0 + p.x1) / 2 + (i - 1.5) * 5;
        const cy = Y0 + (top + p.y1) / 2;
        this.fish.push({
          img: s.add.image(cx, cy, i === 3 ? FISH_S : FISH).setDepth(d.deckDepth - 1).setAlpha(i === 3 ? 0.45 : 0.55),
          pen: p,
          cx,
          cy,
          rx: (p.x1 - p.x0) / 2 - 9 - i * 4,
          ry: Math.max(3, (p.y1 - top) / 2 - 4 - i),
          sp: 0.3 + 0.13 * i + p.n * 0.03,
          ph: i * 1.7 + p.n,
        });
      }
    }
    // 현황등: 오두막 현황판 여섯(창구 옆) + 칸 번호 말뚝 위 작은 등 여섯 — 캠핑장 매표소와 같은 lampArt, 주인 표로 초록·빨강
    this.lampLit = d.dark() >= LAMP_LIT_AT;
    const addLamp = (n: number, x: number, y: number, depth: number, big: boolean) =>
      this.lamps.push({
        n,
        big,
        img: s.add.image(X0 + x, Y0 + y, LAMP_TEX(true, this.lampLit)).setOrigin(0, 0).setDepth(depth),
        glow: s.add
          .image(X0 + x + 1, Y0 + y + 1, GLOW)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(big ? 0.2 : 0.17)
          .setDepth(100_100)
          .setAlpha(0),
      });
    A.boardLamps.forEach((l, i) => addLamp(i + 1, l.x, l.y, Y0 + A.hutBase + 0.3, true));
    for (const l of A.penLamps) addLamp(l.n, l.x, l.y, d.deckDepth - 1.5, false);
    this.syncLamps();
    this.makeGlows();
    this.buildColliders();
    d.setItems([{ id: "farm:counter", kind: "farm", x: SEA_FARM_COUNTER.x, y: SEA_FARM_COUNTER.y, r: SEA_FARM_COUNTER_R, label: "양식장 입장권 창구" }]);
    this.offs.push(
      bridge.on("sea:farm:grant", (e) => {
        // 증서를 먼저 (상태 반영이 실패해도 실시간 서버에는 간다)
        this.d.net().farm(e.grant);
        if (e.status) this.apply(e.status);
      }),
      bridge.on("sea:farm:status", (st) => this.apply(st)),
    );
    void this.refresh();
  }

  // ── 그림 ──

  private bake(c: MapConcept): void {
    const t = this.d.scene.textures;
    this.art = farmArt(c);
    const parts: [string, G][] = [
      ["floor", this.art.floor],
      ["hut", this.art.hut],
      ["posts", this.art.posts],
      ["boat", this.art.boat],
      ["deco", this.art.deco],
      ["rods", this.art.rods],
      ["lit", this.art.lit],
    ];
    for (const [k, g] of parts) if (!t.exists(tex(c, k))) t.addCanvas(tex(c, k), toCanvas(g));
    for (const free of [false, true]) for (const lit of [false, true]) if (!t.exists(LAMP_TEX(free, lit))) t.addCanvas(LAMP_TEX(free, lit), lampArt(free, lit).toCanvas());
  }

  private makeShared(): void {
    const t = this.d.scene.textures;
    if (!t.exists(GLOW)) {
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
    if (!t.exists(FISH)) {
      // 물고기 그림자 (위에서 본 — 몸통 + 가슴지느러미 + 꼬리, 짙은 청록)
      const g = new G(13, 7);
      const C = 0x06222c;
      for (let x = 0; x < 9; x++) {
        const h = x < 1 ? 0.6 : x < 2 ? 1 : x < 6 ? 2 : x < 8 ? 1 : 0.6;
        for (let y = Math.ceil(3 - h); y <= Math.floor(3 + h); y++) g.set(x, y, C, x === 0 || y <= 3 - h + 0.5 || y >= 3 + h - 0.5 ? 170 : 232);
      }
      g.set(3, 0, C, 120);
      g.set(3, 6, C, 120);
      g.set(9, 3, C, 200);
      for (const [x, y] of [
        [10, 2],
        [10, 3],
        [10, 4],
        [11, 1],
        [11, 5],
        [12, 0],
        [12, 6],
      ])
        g.set(x, y, C, 185);
      t.addCanvas(FISH, toCanvas(g));
    }
    if (!t.exists(FISH_S)) {
      const g = new G(8, 3);
      const C = 0x06222c;
      for (let x = 0; x < 5; x++) for (let y = x === 0 || x === 4 ? 1 : 0; y <= (x === 0 || x === 4 ? 1 : 2); y++) g.set(x, y, C, 200);
      g.set(5, 1, C, 180);
      g.set(6, 0, C, 160);
      g.set(6, 2, C, 160);
      g.set(7, 0, C, 120);
      g.set(7, 2, C, 120);
      t.addCanvas(FISH_S, toCanvas(g));
    }
    if (!t.exists(BOB)) {
      const g = new G(3, 5);
      g.set(1, 0, 0xffffff);
      g.rect(0, 1, 3, 2, 0xe83a3a);
      g.rect(0, 3, 3, 1, 0xf6f2ea);
      g.set(1, 4, 0x9ad8e0, 160);
      t.addCanvas(BOB, toCanvas(g));
    }
  }

  private makeGlows(): void {
    for (const g of this.glows) g.img.destroy();
    this.glows = [];
    const s = this.d.scene;
    const A = this.art;
    const add = (x: number, y: number, sc: number, tint: number, day: number, night: number, kind: Glow["kind"]) => {
      const img = s.add.image(x, y, GLOW).setDepth(100_100).setBlendMode(Phaser.BlendModes.ADD).setScale(sc).setTint(tint).setAlpha(day);
      this.glows.push({ img, day, night, kind });
    };
    for (const [lx, ly] of A.lamps) {
      add(X0 + lx, Y0 + ly, 0.85, 0xffc878, 0.1, 0.8, "lamp");
      add(X0 + lx, Y0 + ly, 0.2, 0xfff0c8, 0.2, 0.9, "lamp");
      // 물에 비친 등불 (판 아래로 길게)
      const r = s.add.image(X0 + lx, Y0 + ly + 16, GLOW).setDepth(this.d.deckDepth - 1).setBlendMode(Phaser.BlendModes.ADD).setScale(0.22, 0.6).setTint(0xffb860).setAlpha(0);
      this.glows.push({ img: r, day: 0, night: 0.45, kind: "lamp" });
    }
    for (const [wx, wy] of A.windows) add(X0 + wx, Y0 + wy, 0.7, 0xffd890, 0.0, 0.85, "win");
    for (const [bx, by, c] of A.beacons) add(X0 + bx, Y0 + by, 0.3, c, 0.15, 0.95, "beacon");
    for (const [bx, by, c] of A.bulbs) add(X0 + bx, Y0 + by, 0.1, c, 0.35, 0.95, "bulb");
    // 12/10 사다리 기둥 꼭대기 주황 등 (낮에도 살짝 — 헤엄쳐 오는 사람이 사다리를 찾게)
    for (const [lx, ly] of A.ladderLamps) add(X0 + lx, Y0 + ly, 0.22, 0xffa040, 0.25, 0.95, "lamp");
  }

  private setConcept(c: MapConcept): void {
    this.concept = c;
    this.bake(c);
    this.imgs.floor.setTexture(tex(c, "floor"));
    this.imgs.hut.setTexture(tex(c, "hut"));
    this.imgs.lit.setTexture(tex(c, "lit"));
    const A = this.art;
    this.imgs.postsN.setTexture(tex(c, "posts")).setCrop(0, 0, FARM_W, A.postsSplit);
    this.imgs.postsM.setTexture(tex(c, "posts")).setCrop(0, A.postsSplit, FARM_W, A.postsSplit2 - A.postsSplit);
    this.imgs.postsS.setTexture(tex(c, "posts")).setCrop(0, A.postsSplit2, FARM_W, FARM_H - A.postsSplit2);
    this.imgs.boat.setTexture(tex(c, "boat"));
    this.imgs.decoN.setTexture(tex(c, "deco")).setCrop(0, 0, FARM_W, A.decoSplit);
    this.imgs.decoS.setTexture(tex(c, "deco")).setCrop(0, A.decoSplit, FARM_W, FARM_H - A.decoSplit);
    for (const r of this.rigs.values()) r.rods.setTexture(tex(c, "rods"));
    this.makeGlows();
  }

  // ── 막기 ──

  private zone(x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone {
    const z = this.d.scene.add.zone(x + w / 2, y + h / 2, w, h);
    this.d.scene.physics.add.existing(z, true);
    this.d.colliders.add(z);
    return z;
  }

  /** 늘 막는 곳 (그림 좌표 → 월드): 둘레 물(사다리 칸만 비움) · 가두리 물칸 · 오두막 · 관리선 · 마루 위 짐 */
  private buildColliders(): void {
    const Z = (x0: number, y0: number, x1: number, y1: number) => this.zone(X0 + x0, Y0 + y0, x1 - x0 + 1, y1 - y0 + 1);
    const R = 4;
    // 북쪽 부잔교 둘레 (사다리 칸 둘만 연다)
    let x = WALK.x0 - R;
    for (const l of SEA_FARM_LADDERS) {
      const gx0 = l.gap.x - X0;
      Z(x, WALK.y0 - R, gx0 - 1, WALK.y0 - 1);
      x = gx0 + l.gap.w;
    }
    Z(x, WALK.y0 - R, WALK.x1, WALK.y0 - 1);
    // 관리 마루 북쪽·동쪽·남쪽, 부잔교와 마루 사이 서쪽 모서리
    Z(PLAT.x0 - R, PLAT.y0 - R, PLAT.x1 + R, PLAT.y0 - 1);
    Z(PLAT.x0 - R, PLAT.y0, PLAT.x0 - 1, WALK.y0 - 1);
    Z(PLAT.x1 + 1, PLAT.y0, PLAT.x1 + R, PLAT.y1 + R);
    Z(PLAT.x0, PLAT.y1 + 1, PLAT.x1, PLAT.y1 + R);
    // 아래 판 남쪽·동쪽(마루 남쪽 물), 서쪽
    Z(WALK.x0 - R, BOT.y1 + 1, WALK.x1 + R, BOT.y1 + R);
    Z(WALK.x1 + 1, MID.y1 + 1, WALK.x1 + R, BOT.y1);
    Z(WALK.x0 - R, WALK.y0, WALK.x0 - 1, BOT.y1);
    // 가두리 물칸 (발판 빼고 — 세로 테 쪽은 1px씩 안으로: 몸 폭 8이 테 폭 8 사이를 지나가게)
    for (const p of PENS) {
      const dk = penDeck(p);
      Z(p.x0 + 1, p.y0, dk.x0 - 1, p.y1);
      Z(dk.x1 + 1, p.y0, p.x1 - 1, p.y1);
      Z(dk.x0, dk.y1 + 1, dk.x1, p.y1);
    }
    // 관리 오두막 (마루 북쪽 전부 — 벽·지붕 뒤와 옆 틈. 문·창구 앞 마루까지는 걷는다)
    Z(PLAT.x0, PLAT.y0, PLAT.x1, SEA_FARM_HUT.base);
    // 관리선 (물 위 — 헤엄쳐도 못 지나간다. 서쪽 선외기까지)
    Z(SEA_FARM_BOAT.x0 - 5, SEA_FARM_BOAT.y0, SEA_FARM_BOAT.x1 + 2, SEA_FARM_BOAT.y1);
    // 마루 위: 동쪽 끝 등불 말뚝 · 남동쪽 바깥 모서리 짐(트리·눈사람) 하나 — 창구 앞 마루는 비워 둔다 (seaFarmArt와 같은 칸)
    Z(FARM_POST.x0, FARM_POST.y0, FARM_POST.x1, FARM_POST.y1);
    Z(FARM_CORNER.x0, FARM_CORNER.y0 + 3, FARM_CORNER.x1, FARM_CORNER.y1);
  }

  /** 내 칸이 아닌 좌대 발판을 막는다. 지금 서 있는 발판은 내려갈 때까지 둔다 (서버 판정을 기다린다) */
  private syncZones(): void {
    const pl = this.d.player();
    const on = seaFarmPenAt(pl.x, pl.y);
    for (const p of SEA_FARM_PENS) {
      const block = this.enabled && !this.canEnter(p.n) && on !== p.n;
      const z = this.zones.get(p.n);
      if (block && !z) {
        const r = seaFarmDeckRect(p.n)!;
        // 발판 위 첫 줄은 부잔교와 맞닿은 판 (서버 seaFarmPenAt과 같이 한 줄 아래부터)
        this.zones.set(p.n, this.zone(r.x, r.y + 2, r.w, r.h - 2));
      } else if (!block && z) {
        this.d.colliders.remove(z, true, true);
        this.zones.delete(p.n);
      }
    }
  }

  // ── 입장권 ──

  /** 웹에서 지금 상태를 다시 읽는다 (들어올 때·채널을 옮겼을 때) */
  async refresh(): Promise<void> {
    const ch = this.d.net().channel;
    if (ch === null || this.loading) return;
    this.loading = true;
    try {
      this.apply(await request<RaftStatusResponse>(`/api/sea/farm?ch=${ch}`, { cache: "no-store" }));
    } catch {
      // 양식장 입장권을 안 파는 서버(404)거나 잠깐 끊김 — 막지 않는다
    } finally {
      this.loading = false;
    }
  }

  private now(): number {
    return Date.now() + this.offset;
  }

  private apply(st: RaftStatusResponse): void {
    const ch = this.d.net().channel;
    if (st.kind !== "farm" || (ch !== null && st.ch !== ch)) return;
    this.enabled = true;
    this.mineKnown = true;
    this.offset = st.now - Date.now();
    this.mine = st.mine && st.mine.ch === st.ch ? st.mine : null;
    this.dayLeftMin = st.dayLeftMin;
    this.syncZones();
    this.syncTicket();
    this.syncLabels();
  }

  private syncTicket(): void {
    const m = this.mine && this.now() < this.mine.until ? this.mine : null;
    const key = m ? `${m.n}:${m.until}:${this.offset}` : "";
    if (key === this.ticketKey) return;
    this.ticketKey = key;
    bridge.emit("sea:farm:ticket", m ? { n: m.n, until: m.until - this.offset } : null);
  }

  setBoard(b: RaftBoardEntry[]): void {
    this.board = b;
    this.enabled = true;
    this.syncLabels();
    this.syncLamps();
  }

  /** 현황등: 주인 표에 있는 칸 = 빨강, 없으면 초록 (캠핑장 매표소 syncLamps와 같다) */
  private syncLamps(): void {
    const used = new Set(this.board.map((e) => e.n));
    for (const l of this.lamps) {
      const key = LAMP_TEX(!used.has(l.n), this.lampLit);
      if (l.img.texture.key !== key) l.img.setTexture(key);
      l.glow.setTint(used.has(l.n) ? 0xff6a5a : 0x6aff8a);
    }
  }

  canEnter(n: number): boolean {
    if (!this.enabled) return true;
    const m = this.mine;
    return !!m && m.n === n && this.now() < m.until;
  }

  /** 양식장 낚시 자리를 못 쓰는 까닭 (Foraging blocked) */
  spotBlocked(spotId: string): string | null {
    const n = seaFarmOfSpot(spotId);
    if (n === null || !this.mineKnown) return null;
    return this.canEnter(n) ? null : `입장권이 있어야 ${n}번 양식장 좌대에서 낚시할 수 있어요.`;
  }

  /** 그 낚시 자리에 받침 낚싯대 넷이 보이는지 (보이면 Foraging이 손 낚싯대·찌를 숨긴다) */
  rigOn(spotId: string): boolean {
    const n = seaFarmOfSpot(spotId);
    return n !== null && this.rigs.has(n);
  }

  /** 서버가 발판에서 내려보냈다 */
  onOut(n: number, x: number, y: number, why: RaftOutWhy): void {
    this.d.warp(x, y);
    const t = Date.now();
    if (why !== "ticket" || t - this.warnedAt > 2500) {
      this.warnedAt = t;
      this.d.toast(farmOutText(n, why));
    }
    if (why === "end") {
      this.mine = null;
      bridge.emit("sea:farm:prompt", null);
      this.promptKey = "";
      this.syncZones();
      this.syncTicket();
      void this.refresh();
    }
  }

  private syncLabels(): void {
    const live = new Map(this.board.map((e) => [e.n, e]));
    const s = this.d.scene;
    for (const p of SEA_FARM_PENS) {
      const e = live.get(p.n);
      let t = this.labels.get(p.n);
      if (!e) {
        t?.destroy();
        this.labels.delete(p.n);
        continue;
      }
      const text = `${p.n}번 · ${e.name}`;
      const dk = seaFarmPenDeck(p);
      if (!t) {
        // 그물 칸 가운데 물 위 (판자 길은 지나가는 사람 이름표와 겹친다). 주인이 의자에 앉아 있으면 숨긴다 (앉은 사람 이름표가 대신 — syncRigs)
        t = s.add
          .text(X0 + (dk.x0 + dk.x1 + 1) / 2, Y0 + Math.round((dk.y1 + p.y1) / 2) + 5, text, { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "11px", color: LABEL_TINT, stroke: "#14101a", strokeThickness: 3, resolution: 3 })
          .setOrigin(0.5, 1)
          .setDepth(109_400)
          .setAlpha(0.92);
        this.labels.set(p.n, t);
      } else t.setText(text);
      t.setColor(this.mine?.n === p.n ? MINE_TINT : LABEL_TINT);
      t.setVisible(!this.rigs.has(p.n));
    }
  }

  /** 주인이 자기 칸 의자에 앉아 있으면 낚싯대 넷 (내 화면·남 화면 같은 점유표) */
  private syncRigs(): void {
    const seats = this.d.seats();
    const mySeat = this.d.player().seat?.id ?? null;
    const net = this.d.net();
    const me = net.online ? net.mySid : null;
    const want = new Map<number, boolean>();
    for (const e of this.board) {
      const id = seaFarmSpot(e.n);
      if (!id) continue;
      const who = seats.get(id);
      if (mySeat === id || (me !== null && who === me)) want.set(e.n, true);
      else if (who !== undefined) want.set(e.n, false);
    }
    for (const [n, r] of this.rigs) {
      if (want.get(n) === r.mine) continue;
      for (const o of [r.rods, ...r.bobs, ...r.leds]) o.destroy();
      this.rigs.delete(n);
    }
    const s = this.d.scene;
    for (const [n, mine] of want) {
      if (this.rigs.has(n)) continue;
      const p = PENS.find((q) => q.n === n);
      if (!p) continue;
      const dk = penDeck(p);
      const x = X0 + (dk.x0 + dk.x1 + 1) / 2;
      const top = Y0 + dk.y1 - 4;
      const rods = s.add.image(x - 32, top, tex(this.concept, "rods")).setOrigin(0, 0).setDepth(Y0 + dk.y0 + 12);
      const y0: number[] = [];
      const bobs = ROD_ENDS.map(([ex, ey]) => {
        const by = top + 2 + ey;
        y0.push(by);
        return s.add.image(x + ex, by, BOB).setOrigin(0.5, 1).setDepth(this.d.deckDepth - 0.5);
      });
      const leds = ROD_ENDS.map(([ex, ey], i) =>
        s.add
          .image(x + ex, top + ey, GLOW)
          .setDepth(100_100)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.16)
          .setTint(i % 2 ? 0x5aff8a : 0xff5a5a)
          .setAlpha(0),
      );
      this.rigs.set(n, { n, rods, bobs, leds, y0, mine });
    }
    for (const [n, t] of this.labels) t.setVisible(!this.rigs.has(n));
  }

  private onMyPen(): boolean {
    const m = this.mine;
    if (!m) return false;
    const pl = this.d.player();
    const seat = pl.seat?.id ?? null;
    return seaFarmPenAt(pl.x, pl.y) === m.n || (seat !== null && seaFarmOfSpot(seat) === m.n);
  }

  /** 끝나기 10분 전부터 · 내 발판 위 · 연장 남음 · 오늘 양식장 시간 남음 → 연장 칸 (입장권마다 처음 뜰 때 알림음) */
  private syncPrompt(): void {
    const m = this.mine;
    const left = m ? m.until - this.now() : Infinity;
    const inWindow = !!m && left > 0 && left <= RAFT_RENEW_WINDOW_MS && this.onMyPen();
    const min = raftGrantMin(this.dayLeftMin);
    const can = inWindow && m!.renewLeft > 0 && min > 0;
    if (inWindow && !can && this.endWarned !== m!.until) {
      this.endWarned = m!.until;
      const when = raftEndsIn(left);
      this.d.toast(m!.renewLeft > 0 ? `오늘 양식장 시간을 다 써서 ${when} 좌대에서 내려와요.` : `연장을 다 써서 ${when} 좌대에서 내려와요.`);
    }
    const p: RaftPrompt | null = can ? { n: m!.n, at: m!.until - this.offset, min, price: raftPriceFor(min), dayLeftMin: this.dayLeftMin, renewLeft: m!.renewLeft, kind: "farm" } : null;
    if (can) chimeForRaftRenew(m!.until);
    const key = p ? `${p.n}:${p.at}:${p.min}:${p.renewLeft}` : "";
    if (key === this.promptKey) return;
    this.promptKey = key;
    bridge.emit("sea:farm:prompt", p);
  }

  // ── 사다리 (헤엄 ↔ 부잔교) ──

  /** (x,y) 가까운 사다리 — water = 물속 사다리 밑, 아니면 부잔교 위 사다리 앞 */
  private ladderAt(x: number, y: number, water: boolean): SeaFarmLadder | null {
    for (const l of SEA_FARM_LADDERS) {
      if (water ? Math.hypot(l.foot.x - x, l.foot.y - y) <= LADDER_REACH : Math.abs(x - l.x) <= 6 && y >= Y0 + SEA_FARM_WALK.y0 && y <= l.top.y) return l;
    }
    return null;
  }

  private startClimb(lad: SeaFarmLadder, up: boolean, now: number): void {
    this.climb = { lad, up, t0: now };
    this.d.splash(lad.foot.x, lad.foot.y - 2);
  }

  /** 헤엄치다 사다리 밑에서 E → 오른다 (했으면 true) */
  interact(now: number): boolean {
    const pl = this.d.player();
    if (!pl.inWater || this.climb) return false;
    const l = this.ladderAt(pl.x, pl.y, true);
    if (!l) return false;
    this.startClimb(l, true, now);
    return true;
  }

  /** 머리 위 안내: 물속 사다리 밑 「E 사다리로 올라가기」 · 부잔교 위 사다리 앞 「위로 가면 사다리로 내려가요」 */
  hint(prefix: string): { x: number; y: number; text: string } | null {
    const pl = this.d.player();
    if (pl.sitting) return null;
    if (this.climb) return null;
    if (pl.inWater) {
      const l = this.ladderAt(pl.x, pl.y, true);
      return l ? { x: l.foot.x, y: l.foot.y + 2, text: `${prefix}사다리 오르기` } : null;
    }
    const l = this.ladderAt(pl.x, pl.y, false);
    return l ? { x: l.top.x, y: l.top.y + 4, text: "위로 가면 사다리로 내려가요" } : null;
  }

  /**
   * 매 프레임 (플레이어 이동 전에): 사다리를 타는 동안 입력을 사다리 쪽으로 대신 넣는다.
   * 사다리는 부잔교 북쪽 가장자리라 오르기 = 남쪽(판 쪽)으로, 내려가기 = 북쪽(물 쪽)으로 (캠핑장 좌대 사다리와 방향이 반대).
   * 물속 사다리 밑에서 판 쪽으로 헤엄치거나, 판 위 사다리 앞에서 물 쪽으로 걸어도 시작
   */
  steer(m: MoveInput, now: number, locked: boolean): void {
    const pl = this.d.player();
    if (!this.climb) {
      if (locked || pl.sitting || pl.inBoat || pl.airborne) return;
      if (pl.inWater && m.ay > 0.4) {
        const l = this.ladderAt(pl.x, pl.y, true);
        if (l) this.startClimb(l, true, now);
      } else if (!pl.inWater && m.ay < -0.4) {
        const l = this.ladderAt(pl.x, pl.y, false);
        if (l) this.startClimb(l, false, now);
      }
      if (!this.climb) return;
    }
    const c = this.climb;
    const done = c.up ? !pl.inWater && pl.y >= c.lad.top.y : pl.inWater && pl.y <= c.lad.foot.y + 2;
    // 12/10 사다리 밑 반경을 넓혀(26) 옆에서 시작해도 끝까지 오르게 2.6초
    if (done || now - c.t0 > 2600) {
      if (!c.up) this.d.splash(pl.x, pl.y);
      this.climb = null;
      return;
    }
    m.ax = Math.max(-1, Math.min(1, (c.lad.x - pl.x) / 3));
    m.ay = c.up ? 1 : -1;
    m.run = false;
  }

  // ── 매 프레임 ──

  update(now: number): void {
    const c = seaConceptNow();
    if (c !== this.concept) this.setConcept(c);
    const t = now / 1000;
    const darkness = this.d.dark();
    this.dark = darkness;
    const reduced = this.d.reduced;
    this.imgs.lit.setAlpha(Math.min(1, darkness * 1.6));
    // 현황등: 밤이면 밝은 그림 + 둘레 빛
    const lampLit = darkness >= LAMP_LIT_AT;
    if (lampLit !== this.lampLit) {
      this.lampLit = lampLit;
      this.syncLamps();
    }
    for (const l of this.lamps) l.glow.setAlpha(darkness * (l.big ? 0.8 : 0.7));
    this.imgs.boat.setY(Y0 + (reduced ? 0 : Math.round(Math.sin(t * 1.1) * 0.8)));
    for (const f of this.fish) {
      const a = f.ph + t * f.sp * (f.pen.n % 2 ? 1 : -1);
      const x = f.cx + Math.cos(a) * f.rx;
      const y = f.cy + Math.sin(a * 1.3) * f.ry;
      const dx = -Math.sin(a) * f.rx * (f.pen.n % 2 ? 1 : -1);
      f.img.setPosition(Math.round(x), Math.round(y)).setFlipX(dx > 0);
    }
    if (!reduced && now > this.nextRing) {
      const p = PENS[Math.floor(Math.random() * PENS.length)];
      const dk = penDeck(p);
      this.rings.push({ x: X0 + p.x0 + 8 + Math.random() * (p.x1 - p.x0 - 16), y: Y0 + dk.y1 + 6 + Math.random() * (p.y1 - dk.y1 - 10), t: now });
      this.nextRing = now + 700 + Math.random() * 1400;
    }
    // 12/10 사다리 밑 물결 (헤엄쳐 오는 사람이 사다리 자리를 찾게 — 1.6초마다 두 사다리 번갈아)
    if (!reduced && now > this.nextLadderRing) {
      const l = SEA_FARM_LADDERS[this.ladderRingI++ % SEA_FARM_LADDERS.length];
      this.rings.push({ x: l.foot.x - 0.5, y: l.foot.y - 2, t: now });
      this.nextLadderRing = now + 800;
    }
    const g = this.fx.clear();
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const k = (now - r.t) / 1100;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      g.lineStyle(1, 0xd8f4f8, 0.7 * (1 - k));
      g.strokeEllipse(r.x, r.y, 4 + k * 12, 2 + k * 5);
      if (k < 0.25) {
        g.fillStyle(0xf0fcff, 0.9 * (1 - k * 4));
        g.fillRect(Math.round(r.x), Math.round(r.y - 2 - k * 8), 1, 1);
        g.fillRect(Math.round(r.x - 2), Math.round(r.y - 1 - k * 5), 1, 1);
        g.fillRect(Math.round(r.x + 2), Math.round(r.y - 1 - k * 5), 1, 1);
      }
    }
    // 찌 까딱 · 밤 전자찌
    for (const r of this.rigs.values())
      r.bobs.forEach((b, i) => {
        const bob = reduced ? 0 : Math.sin(t * 2.2 + i * 1.7 + r.n) > 0.85 ? 1 : 0;
        b.setY(r.y0[i] + bob);
        r.leds[i].setAlpha(darkness * 0.9);
      });
    let bi = 0;
    for (const gl of this.glows) {
      const base = gl.day + (gl.night - gl.day) * darkness;
      if (gl.kind === "beacon") gl.img.setAlpha(base * (Math.floor(t * 1.2 + gl.img.x) % 2 ? 1 : 0.2));
      else if (gl.kind === "bulb") gl.img.setAlpha(base * ((Math.floor(t * 2.5) + bi++) % 3 ? 1 : 0.35));
      else if (gl.kind === "lamp" && !reduced) gl.img.setAlpha(base * (0.92 + 0.08 * Math.sin(t * 7 + gl.img.x)));
      else gl.img.setAlpha(base);
    }
    const ls = this.d.labelScale();
    this.sign.setScale(ls);
    for (const l of this.labels.values()) l.setScale(ls);
    if (now < this.checkAt) return;
    this.checkAt = now + 250;
    this.syncRigs();
    if (this.mine && this.now() >= this.mine.until) this.mine = null;
    this.syncZones();
    this.syncPrompt();
    this.syncTicket();
  }

  /** 밤 어둠 구멍 */
  addLights(lit: { add(x: number, y: number, r: number, a: number): void }): void {
    if (this.dark <= 0.01) return;
    const A = this.art;
    for (const [lx, ly] of A.lamps) lit.add(X0 + lx, Y0 + ly + 6, 30, 0.75);
    for (const [wx, wy] of A.windows) lit.add(X0 + wx, Y0 + wy + 6, 22, 0.6);
    for (const [bx, by] of A.beacons) lit.add(X0 + bx, Y0 + by + 4, 14, 0.5);
    for (const [lx, ly] of A.ladderLamps) lit.add(X0 + lx, Y0 + ly + 3, 12, 0.5);
    lit.add(SEA_FARM_COUNTER.x, SEA_FARM_COUNTER.y + 4, 40, 0.6);
    for (const l of this.lamps) if (l.big) lit.add(l.img.x + 1, l.img.y + 1, 7, 0.35);
    for (const r of this.rigs.values()) {
      const p = PENS.find((q) => q.n === r.n)!;
      const dk = penDeck(p);
      lit.add(X0 + (p.x0 + p.x1) / 2, Y0 + dk.y1 + 18, 30, 0.5);
    }
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
    bridge.emit("sea:farm:prompt", null);
    bridge.emit("sea:farm:ticket", null);
    this.d.setItems([]);
    for (const z of this.zones.values()) {
      try {
        this.d.colliders.remove(z, true, true);
      } catch {
        z.destroy();
      }
    }
    this.zones.clear();
    for (const i of Object.values(this.imgs)) i.destroy();
    this.sign.destroy();
    for (const l of this.labels.values()) l.destroy();
    for (const g of this.glows) g.img.destroy();
    for (const l of this.lamps) for (const o of [l.img, l.glow]) o.destroy();
    this.lamps.length = 0;
    for (const f of this.fish) f.img.destroy();
    for (const r of this.rigs.values()) for (const o of [r.rods, ...r.bobs, ...r.leds]) o.destroy();
    this.rigs.clear();
    this.fx.destroy();
  }
}
