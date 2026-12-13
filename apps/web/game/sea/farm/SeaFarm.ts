import * as Phaser from "phaser";
import {
  RAFT_RENEW_WINDOW_MS,
  SEA_FARM_BOAT,
  SEA_FARM_C,
  SEA_FARM_COUNTER,
  SEA_FARM_COUNTER_R,
  SEA_FARM_HUT,
  SEA_FARM_LADDERS,
  SEA_FARM_LAND,
  SEA_FARM_PADS,
  SEA_FARM_RI,
  SEA_FARM_RP,
  farmOutText,
  inSeaFarmPool,
  raftEndsIn,
  raftGrantMin,
  raftPriceFor,
  seaFarmDeckAt,
  seaFarmOfSpot,
  seaFarmPenAt,
  seaFarmSpot,
  type RaftBoardEntry,
  type RaftOutWhy,
  type SeaFarmLadder,
  type SeaFarmPad,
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
import { FARM_ART_H, FARM_ART_W, FARM_ART_X0, FARM_ART_Y0, farmArt, farmFeederArt, farmJumpFishArt, G, type FarmArt, type FarmGlowKind } from "./seaFarmArt";

// 12/9 바닷가 「달물결 양식장」 · 12/12 둥근 양식장 (시안 4차 확정). 규칙·숫자는 protocol seaFarm.ts(모양·자리)·raft.ts(입장권 — 캠핑장 좌대와 같은 규칙),
// 판매는 웹 /api/sea/farm, 좌대 판 막기·내려보내기는 실시간 서버(farmOut). 캠핑장 좌대(game/camp/CampRafts)와 같은 틀:
//  - 헤엄쳐 와서 입구 마루 사다리 하나로만 오른다 (둘레 막이에 사다리 칸만 비움 — 물속 사다리 밑에서 위로·E면 짧게 오르는 연출). 판은 걷는다 (헤엄 자세 아님)
//  - 둘레 통로·입구 마루는 누구나 (둘레 일반 낚시 9곳 — protocol SEA_FARM_RIM_SPOTS, 바닷가 낚시 자리). 오두막 창구 E → 양식장 창구 창 (components/camp/RaftBooth kind farm)
//  - 좌대 판(통로 안쪽으로 튀어나온 둥근 판)은 목 게이트 — 내 자리가 아니면 막는다(부드럽게 보이게 화면도 — 서버가 최종 판정). 의자(낚시 자리)는 자동 낚시만
//  - 막이는 그림 모양 그대로: 판 둘레 한 칸(4px) 바깥을 모두 막는다 (바다 쪽·가두리 쪽 모두 — 헤엄·사람·펫이 같이 부딪힌다). 오두막·관리선도
//  - 쓰는 좌대 판 위에 주인 이름표 · 주인이 의자에 앉아 있으면 받침에서 가두리 쪽으로 낚싯대 넷과 찌 넷 (밤엔 전자찌 불빛)
//  - 끝나기 10분 전부터 내 판 위에 있으면 연장 칸 (RaftRenew kind farm) · 남은 시간은 [냄비] 칩 (sea:farm:ticket)
//  - 가두리 물: 물고기 그림자가 돌고 수시로 고기가 튀어 오른다(첨벙·물보라·고리) · 가운데 먹이 부표가 가끔 먹이를 뿌린다 · 낮엔 햇빛 반짝 — 움직임 줄이기면 끈다
//  - 현황등 (캠핑장 좌대 매표소와 같은 lampArt — 빈 칸 초록 · 입장 중 빨강): 오두막 창구 옆 현황판 여섯 + 좌대 목 게이트 개찰 상자 위 작은 등

const GLOW = "seafarm-glow";
const FISH = "seafarm-fish2";
const FISH_S = "seafarm-fish-s";
const BOB = "seafarm-bob";
const JUMP = (i: number) => `seafarm-jump${i}`;
const FEEDER = "seafarm-feeder";
const tex = (c: MapConcept, k: string) => `seafarm2-${c}-${k}`;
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
/** 사다리 밑(물속)에서 이만큼 안이면 오를 수 있다 (12/10 「사다리 찾기 어렵다」 → 26) */
const LADDER_REACH = 26;
/** 막이 칸 크기 (판 둘레 한 칸 바깥을 막는다) */
const CELL = 4;
/** 고기 그림자가 도는 가장 바깥 반지름 (좌대 판 안쪽 끝 · 찌보다 안) */
const FISH_R = SEA_FARM_RI - 26 - SEA_FARM_RP - 8;

type Glow = { img: Phaser.GameObjects.Image; day: number; night: number; kind: FarmGlowKind };
type Fish = { img: Phaser.GameObjects.Image; r: number; ry: number; sp: number; ph: number; dir: 1 | -1 };
type Lamp = { n: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; big: boolean };
type Ring = { x: number; y: number; t: number; big?: boolean };
type Jump = { img: Phaser.GameObjects.Image; x: number; y: number; h: number; dx: number; t0: number; dur: number; out: boolean };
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

const padOf = (n: number): SeaFarmPad | undefined => SEA_FARM_PADS.find((p) => p.n === n);

export class SeaFarm {
  private concept: MapConcept;
  private art!: FarmArt;
  /** 그림 (판마다 다시 만든다) */
  private artImgs: Phaser.GameObjects.Image[] = [];
  private lit: Phaser.GameObjects.Image[] = [];
  private spark: Phaser.GameObjects.Image | null = null;
  private readonly lamps: Lamp[] = [];
  private lampLit = false;
  private readonly sign: Phaser.GameObjects.Text;
  private glows: Glow[] = [];
  private readonly fish: Fish[] = [];
  private readonly rings: Ring[] = [];
  private readonly jumps: Jump[] = [];
  private nextJump = 0;
  private nextFeed = 0;
  private feedUntil = 0;
  private nextFeedRing = 0;
  private nextLadderRing = 0;
  private readonly fx: Phaser.GameObjects.Graphics;
  private dark = 0;
  // ── 입장권 (CampRafts와 같은 판단) ──
  /** 양식장 입장권을 파는 서버인지 (상태·주인 표를 한 번이라도 받았으면) — 아니면 판을 막지 않는다 */
  private enabled = false;
  private mine: RaftMine | null = null;
  private mineKnown = false;
  private dayLeftMin = 0;
  private offset = 0;
  private board: RaftBoardEntry[] = [];
  private readonly zones = new Map<number, Phaser.GameObjects.Zone[]>();
  private readonly walls: Phaser.GameObjects.Zone[] = [];
  /** 12/13 판 둘레 한 칸 막이 (오두막·관리선 빼고) — 판 위를 걷는 사람은 이 막이 대신 protocol seaFarmWalkFix로 붙잡는다 (SeaScene farmGuard) */
  private readonly rimWalls = new Set<unknown>();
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
    this.makeShared();
    this.buildArt(this.concept);
    this.sign = s.add
      .text(SEA_FARM_HUT.x + 33, SEA_FARM_HUT.y - 2, "달물결 양식장", { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "13px", color: "#bfe8ff", stroke: "#14101a", strokeThickness: 3, resolution: 3 })
      .setOrigin(0.5, 1)
      .setDepth(109_500);
    this.fx = s.add.graphics().setDepth(d.deckDepth - 0.4);
    // 가두리 물고기 그림자 (원을 따라 도는 무리 — 좌대 판 안쪽)
    for (let i = 0; i < 22; i++) {
      const small = i % 4 === 3;
      this.fish.push({
        img: s.add.image(SEA_FARM_C.x, SEA_FARM_C.y, small ? FISH_S : FISH).setDepth(d.deckDepth - 1).setAlpha(small ? 0.45 : 0.55),
        r: 26 + ((i * 37) % (FISH_R - 26)),
        ry: 0.9 + (i % 3) * 0.04,
        sp: 0.12 + ((i * 7) % 5) * 0.03,
        ph: i * 1.31,
        dir: i % 2 ? 1 : -1,
      });
    }
    // 먹이 부표 둘레 작은 떼
    for (let i = 0; i < 8; i++)
      this.fish.push({ img: s.add.image(SEA_FARM_C.x, SEA_FARM_C.y, FISH_S).setDepth(d.deckDepth - 1).setAlpha(0.6), r: 12 + (i % 3) * 3, ry: 0.8, sp: 0.6 + i * 0.05, ph: i * 0.8, dir: i % 2 ? 1 : -1 });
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

  private buildArt(c: MapConcept): void {
    const s = this.d.scene;
    const t = s.textures;
    const A = (this.art = farmArt(c));
    const add = (k: string, g: G) => {
      const key = tex(c, k);
      if (!t.exists(key)) t.addCanvas(key, toCanvas(g));
      return key;
    };
    for (const i of this.artImgs) i.destroy();
    this.artImgs = [];
    this.lit = [];
    this.artImgs.push(s.add.image(FARM_ART_X0, FARM_ART_Y0, add("floor", A.floor)).setOrigin(0, 0).setDepth(this.d.deckDepth - 2));
    this.spark = s.add.image(FARM_ART_X0, FARM_ART_Y0, add("spark", A.spark)).setOrigin(0, 0).setDepth(this.d.deckDepth - 1);
    this.artImgs.push(this.spark);
    A.objs.forEach((o, i) => {
      const img = s.add.image(o.x, o.y, add(`o${i}-${o.key}`, o.g)).setOrigin(0, 0).setDepth(o.depth);
      if (o.lit) {
        img.setAlpha(0);
        this.lit.push(img);
      }
      this.artImgs.push(img);
    });
    this.artImgs.push(s.add.image(SEA_FARM_C.x, SEA_FARM_C.y + 4, FEEDER).setOrigin(0.5, 1).setDepth(this.d.deckDepth - 0.5));
    // 현황등: 오두막 현황판 여섯 + 좌대 목 게이트 개찰 상자 위 (캠핑장 매표소와 같은 lampArt, 주인 표로 초록·빨강)
    for (const l of this.lamps) for (const o of [l.img, l.glow]) o.destroy();
    this.lamps.length = 0;
    this.lampLit = this.d.dark() >= LAMP_LIT_AT;
    const addLamp = (n: number, x: number, y: number, depth: number, big: boolean) =>
      this.lamps.push({
        n,
        big,
        img: s.add.image(x, y, LAMP_TEX(true, this.lampLit)).setOrigin(0, 0).setDepth(depth),
        glow: s.add
          .image(x + 1, y + 1, GLOW)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(big ? 0.2 : 0.17)
          .setDepth(100_100)
          .setAlpha(0),
      });
    for (const l of A.boardLamps) addLamp(l.n, l.x, l.y, SEA_FARM_HUT.base + 0.3, true);
    for (const l of A.gateLamps) addLamp(l.n, l.x, l.y, l.y + 30, false);
    this.syncLamps();
    for (const g of this.glows) g.img.destroy();
    this.glows = A.glows.map((g) => {
      const img = s.add
        .image(g.x, g.y, GLOW)
        .setDepth(g.kind === "low" ? this.d.deckDepth - 1 : 100_100)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(g.tint)
        .setAlpha(g.day);
      if (typeof g.sc === "number") img.setScale(g.sc);
      else img.setScale(g.sc[0], g.sc[1]);
      return { img, day: g.day, night: g.night, kind: g.kind };
    });
    for (const r of this.rigs.values()) for (const o of [r.rods, ...r.bobs, ...r.leds]) o.destroy();
    this.rigs.clear();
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
    farmJumpFishArt().forEach((g, i) => {
      if (!t.exists(JUMP(i))) t.addCanvas(JUMP(i), toCanvas(g));
    });
    if (!t.exists(FEEDER)) t.addCanvas(FEEDER, toCanvas(farmFeederArt()));
    for (const free of [false, true]) for (const lit of [false, true]) if (!t.exists(LAMP_TEX(free, lit))) t.addCanvas(LAMP_TEX(free, lit), lampArt(free, lit).toCanvas());
  }

  // ── 막기 ──

  private zone(x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone {
    const z = this.d.scene.add.zone(x + w / 2, y + h / 2, w, h);
    this.d.scene.physics.add.existing(z, true);
    this.d.colliders.add(z);
    return z;
  }

  /**
   * 늘 막는 곳: 판(통로·좌대 판·입구 마루·다리) 둘레 한 칸 바깥 전부 — 바다 쪽(헤엄·펫이 못 들어온다)·가두리 쪽(판에서 못 떨어진다) 같이.
   * 사다리 칸만 비운다 · 오두막 · 관리선
   */
  private buildColliders(): void {
    const X0 = FARM_ART_X0;
    const Y0 = FARM_ART_Y0;
    const GW = Math.ceil(FARM_ART_W / CELL);
    const GH = Math.ceil(FARM_ART_H / CELL);
    const deck = new Uint8Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) deck[j * GW + i] = seaFarmDeckAt(X0 + i * CELL + CELL / 2, Y0 + j * CELL + CELL / 2) ? 1 : 0;
    const isDeck = (i: number, j: number) => i >= 0 && j >= 0 && i < GW && j < GH && deck[j * GW + i] === 1;
    const lad = SEA_FARM_LADDERS;
    const gap = (x: number, y: number) => lad.some((l) => Math.abs(x - l.x) <= 8 && y >= l.gap.y - CELL && y <= l.gap.y + l.gap.h + CELL);
    for (let j = 0; j < GH; j++) {
      let run = -1;
      for (let i = 0; i <= GW; i++) {
        let wall = false;
        if (i < GW && !isDeck(i, j)) {
          const x = X0 + i * CELL + CELL / 2;
          const y = Y0 + j * CELL + CELL / 2;
          for (let dj = -1; dj <= 1 && !wall; dj++) for (let di = -1; di <= 1 && !wall; di++) if (isDeck(i + di, j + dj)) wall = true;
          if (wall && gap(x, y)) wall = false;
        }
        if (wall && run < 0) run = i;
        if (!wall && run >= 0) {
          const z = this.zone(X0 + run * CELL, Y0 + j * CELL, (i - run) * CELL, CELL);
          this.walls.push(z);
          this.rimWalls.add(z);
          run = -1;
        }
      }
    }
    // 관리 오두막 (벽·지붕 뒤와 옆 틈 — 문·창구 앞 마루까지는 걷는다)
    this.walls.push(this.zone(SEA_FARM_HUT.x0, SEA_FARM_LAND.y0, SEA_FARM_HUT.x1 - SEA_FARM_HUT.x0 + 1, SEA_FARM_HUT.base - SEA_FARM_LAND.y0 + 1));
    // 관리선 (물 위 — 헤엄쳐도 못 지나간다. 서쪽 선외기까지)
    this.walls.push(this.zone(SEA_FARM_BOAT.x0 - 3, SEA_FARM_BOAT.y0, SEA_FARM_BOAT.x1 - SEA_FARM_BOAT.x0 + 5, SEA_FARM_BOAT.y1 - SEA_FARM_BOAT.y0 + 1));
  }

  /** 내 자리가 아닌 좌대 목 게이트를 막는다 (게이트 줄 바로 안쪽 — 서버 seaFarmPenAt보다 바깥). 지금 서 있는 판은 내려갈 때까지 둔다 */
  private syncZones(): void {
    const pl = this.d.player();
    const on = seaFarmPenAt(pl.x, pl.y);
    for (const p of SEA_FARM_PADS) {
      const block = this.enabled && !this.canEnter(p.n) && on !== p.n;
      const z = this.zones.get(p.n);
      if (block && !z) {
        const zs: Phaser.GameObjects.Zone[] = [];
        const [a, b] = p.gate;
        const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3);
        for (let k = 0; k <= n; k++) {
          const x = a.x + ((b.x - a.x) * k) / n - p.ux * 1.5;
          const y = a.y + ((b.y - a.y) * k) / n - p.uy * 1.5;
          zs.push(this.zone(Math.round(x - 3), Math.round(y - 3), 6, 6));
        }
        this.zones.set(p.n, zs);
      } else if (!block && z) {
        for (const q of z) this.d.colliders.remove(q, true, true);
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

  /** 서버가 좌대 판에서 내려보냈다 */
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
    for (const p of SEA_FARM_PADS) {
      const e = live.get(p.n);
      let t = this.labels.get(p.n);
      if (!e) {
        t?.destroy();
        this.labels.delete(p.n);
        continue;
      }
      const text = `${p.n}번 · ${e.name}`;
      if (!t) {
        // 좌대 판 가운데 위 (주인이 의자에 앉아 있으면 숨긴다 — 앉은 사람 이름표가 대신 · syncRigs)
        t = s.add
          .text(Math.round(p.pc.x), Math.round(p.pc.y) - 4, text, { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "11px", color: LABEL_TINT, stroke: "#14101a", strokeThickness: 3, resolution: 3 })
          .setOrigin(0.5, 1)
          .setDepth(109_400)
          .setAlpha(0.92);
        this.labels.set(p.n, t);
      } else t.setText(text);
      t.setColor(this.mine?.n === p.n ? MINE_TINT : LABEL_TINT);
      t.setVisible(!this.rigs.has(p.n));
    }
  }

  /** 주인이 자기 좌대 의자에 앉아 있으면 낚싯대 넷 (내 화면·남 화면 같은 점유표) */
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
    const t = s.textures;
    for (const [n, mine] of want) {
      if (this.rigs.has(n)) continue;
      const a = this.art.rigs.find((q) => q.n === n);
      if (!a) continue;
      const key = tex(this.concept, `rig${n}`);
      if (!t.exists(key)) t.addCanvas(key, toCanvas(a.g));
      const rods = s.add.image(a.x, a.y, key).setOrigin(0, 0).setDepth(a.depth);
      const y0: number[] = [];
      const bobs = a.bobs.map((b) => {
        y0.push(b.y);
        return s.add.image(b.x, b.y, BOB).setOrigin(0.5, 1).setDepth(this.d.deckDepth - 0.5);
      });
      const leds = a.bobs.map((b) =>
        s.add
          .image(b.x, b.y - 4, GLOW)
          .setDepth(100_100)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.16)
          .setTint(b.c)
          .setAlpha(0),
      );
      this.rigs.set(n, { n, rods, bobs, leds, y0, mine });
    }
    for (const [n, l] of this.labels) l.setVisible(!this.rigs.has(n));
  }

  private onMyPen(): boolean {
    const m = this.mine;
    if (!m) return false;
    const pl = this.d.player();
    const seat = pl.seat?.id ?? null;
    return seaFarmPenAt(pl.x, pl.y) === m.n || (seat !== null && seaFarmOfSpot(seat) === m.n);
  }

  /** 끝나기 10분 전부터 · 내 판 위 · 연장 남음 · 오늘 양식장 시간 남음 → 연장 칸 (입장권마다 처음 뜰 때 알림음) */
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

  // ── 사다리 (헤엄 ↔ 입구 마루) ──

  /** (x,y) 가까운 사다리 — water = 물속 사다리 밑, 아니면 입구 마루 위 사다리 앞 */
  private ladderAt(x: number, y: number, water: boolean): SeaFarmLadder | null {
    for (const l of SEA_FARM_LADDERS) {
      if (water ? Math.hypot(l.foot.x - x, l.foot.y - y) <= LADDER_REACH : Math.abs(x - l.x) <= 6 && y >= SEA_FARM_LAND.y0 && y <= l.top.y) return l;
    }
    return null;
  }

  private startClimb(lad: SeaFarmLadder, up: boolean, now: number): void {
    this.climb = { lad, up, t0: now };
    this.d.splash(lad.foot.x, lad.foot.y - 2);
  }

  /** 사다리를 오르내리는 중 */
  get climbing(): boolean {
    return this.climb !== null;
  }

  /** 판 둘레 한 칸 막이인지 (12/13 판 위 걷는 사람은 부딪히지 않는다 — SeaScene farmGuard가 판 안에 붙잡는다) */
  isRimWall(o: unknown): boolean {
    return this.rimWalls.has(o);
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

  /** 머리 위 안내: 물속 사다리 밑 「E 사다리 오르기」 · 입구 마루 위 사다리 앞 「위로 가면 사다리로 내려가요」 */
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
   * 사다리는 입구 마루 북쪽 가장자리라 오르기 = 남쪽(판 쪽)으로, 내려가기 = 북쪽(물 쪽)으로.
   * 물속 사다리 밑에서 판 쪽으로 헤엄치거나, 판 위 사다리 앞에서 물 쪽으로 걸어도 시작
   */
  steer(m: MoveInput, now: number, locked: boolean): void {
    const pl = this.d.player();
    if (!this.climb) {
      if (locked || pl.sitting || pl.inBoat || pl.airborne) return;
      if (pl.inWater && m.ay > 0.4) {
        const l = this.ladderAt(pl.x, pl.y, true);
        if (l) this.startClimb(l, true, now);
      } else if (!pl.inWater && m.ay < -0.4 && m.ay < -0.9 * Math.hypot(m.ax, m.ay)) {
        // 12/13 내려가기는 거의 똑바로 위로 갈 때만 (방향키 대각선·비스듬한 조이스틱으로 입구 마루 북쪽 가장자리를 비비며 지나가다 사다리로 내려가 물에 빠지지 않게)
        const l = this.ladderAt(pl.x, pl.y, false);
        if (l) this.startClimb(l, false, now);
      }
      if (!this.climb) return;
    }
    const c = this.climb;
    const done = c.up ? !pl.inWater && pl.y >= c.lad.top.y : pl.inWater && pl.y <= c.lad.foot.y + 2;
    if (done || now - c.t0 > 2600) {
      if (!c.up) this.d.splash(pl.x, pl.y);
      this.climb = null;
      return;
    }
    m.ax = Math.max(-1, Math.min(1, (c.lad.x - pl.x) / 3));
    m.ay = c.up ? 1 : -1;
    m.run = false;
  }

  // ── 가두리 연출 ──

  /** 고기가 튀어 오를 자리 (가두리 물 — 좌대 판·찌 부채꼴에서 떨어진 곳) */
  private jumpSpot(): { x: number; y: number } | null {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 20 + Math.random() * (FISH_R + 10);
      const x = SEA_FARM_C.x + Math.cos(a) * r;
      const y = SEA_FARM_C.y + Math.sin(a) * r;
      if (!inSeaFarmPool(x, y)) continue;
      if (SEA_FARM_PADS.some((p) => Math.hypot(x - p.rack.x, y - p.rack.y) < 52)) continue;
      return { x: Math.round(x), y: Math.round(y) };
    }
    return null;
  }

  private stepPool(now: number, t: number, reduced: boolean): void {
    for (const f of this.fish) {
      const a = f.ph + t * f.sp * f.dir;
      const x = SEA_FARM_C.x + Math.cos(a) * f.r;
      const y = SEA_FARM_C.y + 4 + Math.sin(a) * f.r * f.ry;
      f.img.setPosition(Math.round(x), Math.round(y)).setRotation(a + (f.dir > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI);
    }
    if (reduced) return;
    // 고기 튀어 오르기 (1~3초마다 하나 — 첨벙·물보라·고리)
    if (now > this.nextJump) {
      this.nextJump = now + 900 + Math.random() * 2100;
      const at = this.jumpSpot();
      if (at) {
        const dx = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 8);
        const img = this.d.scene.add.image(at.x, at.y, JUMP(0)).setOrigin(0.5, 1).setDepth(this.d.deckDepth - 0.3).setFlipX(dx < 0);
        this.jumps.push({ img, x: at.x, y: at.y, h: 10 + Math.random() * 8, dx, t0: now, dur: 720 + Math.random() * 260, out: false });
        this.rings.push({ x: at.x, y: at.y, t: now, big: true });
      }
    }
    for (let i = this.jumps.length - 1; i >= 0; i--) {
      const j = this.jumps[i];
      const k = (now - j.t0) / j.dur;
      if (k >= 1) {
        this.rings.push({ x: j.x + j.dx, y: j.y, t: now, big: true });
        j.img.destroy();
        this.jumps.splice(i, 1);
        continue;
      }
      j.img.setTexture(JUMP(k < 0.38 ? 0 : k < 0.62 ? 1 : 2));
      j.img.setPosition(Math.round(j.x + j.dx * k), Math.round(j.y - Math.sin(k * Math.PI) * j.h + 4));
    }
    // 먹이 부표: 가끔 먹이를 뿌린다 (몇 초 동안 알갱이·물 끓는 고리)
    if (now > this.nextFeed) {
      this.nextFeed = now + 9000 + Math.random() * 7000;
      this.feedUntil = now + 2600;
    }
    if (now < this.feedUntil && now > this.nextFeedRing) {
      this.nextFeedRing = now + 180 + Math.random() * 160;
      const a = Math.random() * Math.PI * 2;
      const r = 8 + Math.random() * 22;
      this.rings.push({ x: SEA_FARM_C.x + Math.cos(a) * r, y: SEA_FARM_C.y + 4 + Math.sin(a) * r * 0.6, t: now });
    }
    if (now > this.nextLadderRing) {
      const l = SEA_FARM_LADDERS[0];
      this.rings.push({ x: l.foot.x - 0.5, y: l.foot.y - 2, t: now });
      this.nextLadderRing = now + 1600;
    }
  }

  private drawFx(now: number): void {
    const g = this.fx.clear();
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const k = (now - r.t) / 1100;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const s = r.big ? 1.4 : 1;
      g.lineStyle(1, 0xd8f4f8, 0.75 * (1 - k));
      g.strokeEllipse(r.x, r.y, (4 + k * 12) * s, (2 + k * 5) * s);
      if (k < 0.3) {
        g.fillStyle(0xf0fcff, 0.95 * (1 - k * 3.3));
        const up = r.big ? 12 : 8;
        g.fillRect(Math.round(r.x), Math.round(r.y - 2 - k * up), 1, 1);
        g.fillRect(Math.round(r.x - 3), Math.round(r.y - 1 - k * up * 0.6), 1, 1);
        g.fillRect(Math.round(r.x + 3), Math.round(r.y - 1 - k * up * 0.6), 1, 1);
        if (r.big) {
          g.fillRect(Math.round(r.x - 5), Math.round(r.y - k * up * 0.4), 1, 1);
          g.fillRect(Math.round(r.x + 5), Math.round(r.y - k * up * 0.4), 1, 1);
        }
      }
    }
    // 먹이 알갱이 (부표 오른쪽으로 포물선)
    if (now < this.feedUntil) {
      g.fillStyle(0x8a5a2a, 0.95);
      for (let i = 0; i < 10; i++) {
        const u = (((now / 700 + i / 10) % 1) + 1) % 1;
        const x = SEA_FARM_C.x + 6 + u * 26 + ((i * 37) % 7);
        const y = SEA_FARM_C.y - 10 - Math.sin(u * Math.PI) * 9 + u * 10 + ((i * 13) % 4);
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
  }

  // ── 매 프레임 ──

  update(now: number): void {
    const c = seaConceptNow();
    if (c !== this.concept) {
      this.concept = c;
      this.buildArt(c);
    }
    const t = now / 1000;
    const darkness = this.d.dark();
    this.dark = darkness;
    const reduced = this.d.reduced;
    for (const l of this.lit) l.setAlpha(Math.min(1, darkness * 1.6));
    this.spark?.setAlpha(Math.max(0, 1 - darkness * 1.3) * (reduced ? 0.8 : 0.75 + 0.25 * Math.sin(t * 1.7)));
    const lampLit = darkness >= LAMP_LIT_AT;
    if (lampLit !== this.lampLit) {
      this.lampLit = lampLit;
      this.syncLamps();
    }
    for (const l of this.lamps) l.glow.setAlpha(darkness * (l.big ? 0.8 : 0.7));
    this.stepPool(now, t, reduced);
    this.drawFx(now);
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
    for (const [x, y, r, a] of this.art.lights) lit.add(x, y, r, a);
    lit.add(SEA_FARM_COUNTER.x, SEA_FARM_COUNTER.y + 4, 40, 0.6);
    for (const l of this.lamps) if (l.big) lit.add(l.img.x + 1, l.img.y + 1, 7, 0.35);
    for (const r of this.rigs.values()) {
      const p = padOf(r.n);
      if (p) lit.add(Math.round(p.rack.x), Math.round(p.rack.y), 30, 0.5);
    }
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
    bridge.emit("sea:farm:prompt", null);
    bridge.emit("sea:farm:ticket", null);
    this.d.setItems([]);
    const drop = (z: Phaser.GameObjects.Zone) => {
      try {
        this.d.colliders.remove(z, true, true);
      } catch {
        z.destroy();
      }
    };
    for (const zs of this.zones.values()) for (const z of zs) drop(z);
    this.zones.clear();
    for (const z of this.walls) drop(z);
    this.walls.length = 0;
    this.rimWalls.clear();
    for (const i of this.artImgs) i.destroy();
    this.artImgs = [];
    this.sign.destroy();
    for (const l of this.labels.values()) l.destroy();
    for (const g of this.glows) g.img.destroy();
    for (const l of this.lamps) for (const o of [l.img, l.glow]) o.destroy();
    this.lamps.length = 0;
    for (const f of this.fish) f.img.destroy();
    for (const j of this.jumps) j.img.destroy();
    this.jumps.length = 0;
    for (const r of this.rigs.values()) for (const o of [r.rods, ...r.bobs, ...r.leds]) o.destroy();
    this.rigs.clear();
    this.fx.destroy();
  }
}
