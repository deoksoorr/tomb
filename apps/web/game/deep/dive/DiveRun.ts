import * as Phaser from "phaser";
import { bridge } from "../../bridge";
import { labelTex } from "../../chairman/art";
import { MONSTERS, type MonsterId } from "@/lib/rpg/catalog";
import type { MonsterStats } from "@/lib/rpg/formulas";
import { ELITE } from "@/lib/rpg/plan";
import { towerMonsterStats } from "@/lib/rpg/tower";
import { deepBossHp, deepScaleMon } from "@/lib/deep/power";
import {
  DIVE_PEARL_CHEST,
  DIVE_ASCEND_SEC,
  DIVE_ASCEND_SPEEDUP,
  DIVE_BRANCHES,
  DIVE_CHEST,
  DIVE_COLUMN_BURST_MS,
  DIVE_COLUMN_EVERY_MS,
  DIVE_COLUMN_RATE,
  DIVE_GATE_M,
  DIVE_MAX_M,
  DIVE_O2_DRAIN,
  DIVE_O2_HIT,
  DIVE_O2_MAX,
  DIVE_WARDEN_O2,
  DIVE_SHADOW_M,
  DIVE_SPAWN_AHEAD_M,
  DIVE_SPEED,
  DIVE_START_M,
  DIVE_WARDEN,
  DIVE_ZONES,
  diveAirPocket,
  diveBag,
  diveCell,
  diveEqFloor,
  diveGate,
  diveO2Drain,
  divePearlsForDepth,
  divePressure,
  diveWardenHp,
  diveWardenO2,
  diveZoneOf,
  type DiveCell,
  type DiveGate,
  type DiveZoneIdx,
} from "@/lib/deep/diveRules";
import { deepSound, type DeepSoundEv } from "../deepSound";
import { drawPointer } from "../pointer";
import type { Layer } from "../../rpg/skillSound";
import type { RpgSound } from "../../rpg/sfx";
import { DEEP_GEAR_ODDS } from "@/lib/deep/diveGear";
import { setDiveAscend } from "./control";
import { DIVIDER_HALF, type DiveArena } from "./DiveArena";
import { depthY, DIVE_W, DV_TEX, PX_M, SURF_Y } from "./diveArt";
import type { DiveHud } from "./types";
import { DiveSuit, suitPose, type Facing, type SuitAvatar } from "./diveSuit";

// 12/5 심해 잠수 판 진행 (HuntScene 안에서 돈다 — 내 캐릭터·스킬·물약·낙법·자동 스킬은 사냥 그대로).
//  - 내려간 끝(frontier)은 내가 그 끝 가까이(4m 안) 있을 때만 초당 3m씩 내려간다 — 내가 아래로 헤엄쳐 끌고 내려간다.
//    12/6 운영자 2차 「지혼자서 빨리 내려가는 구간」: 예전엔 끝이 늘 초당 3m씩 내려가 11m 띠 위 끝이 가만히 있는 나를 밀어 내렸다
//    (떼를 다 잡아 통로가 열리는 순간부터 갑자기 끌려 내려감). 이제 입력 없이는 끌려 내려가지 않는다 (띠 위 끝은 되돌아 올라가는 한도로만)
//  - 20m마다 통로: 8m 앞에서 떼가 나오고, 떼를 다 잡아야 줄이 끊어진다 (끝이 통로에 닿으면 멈춰 기다린다). 100m마다는 심해 수문장
//  - 산소: 초당 1.5(12/6 2차 ×1.5) × 수압(250m ×1.5 · 500m ×2), 맞으면 −5, 공기 주머니 +25, 거품 기둥이 터질 때 그 안에서 초당 +12. 0이면 구조선
//    12/6 수문장 싸움 중(나와서 쓰러질 때까지) 산소 감소 절반 · 수문장 처치 +25 (최대를 넘지 않게)
//  - 구간 기믹: 해초 숲(해류 · 독 해파리 떼) · 난파선 무덤(갈림길 — 위험한 길엔 정예 초롱아귀(소환)·잠긴 상자) · 열수 지대(화상 장판 · 아지랑이) ·
//    심연(칠흑 · 손전등 배터리 · 포식자). 500m부터 「심연의 그림자」가 옆에서 덮친다 (올라가는 동안에도)
//  - [올라가기](G · 단추): 10초 동안 떠오른다 → 수면에 닿으면 판 끝(가방 전부). 구조선 = 가방 절반 (서버가 셈)

type Pt = { x: number; y: number };
/** HuntScene Mon 중 여기서 쓰는 것 */
export type DiveMon = { id: MonsterId; x: number; y: number; hp: number; st: MonsterStats; alive: boolean; stunUntil: number; pats: unknown[]; sprite: Phaser.GameObjects.Sprite; elite?: boolean };

export type DiveHost = {
  readonly scene: Phaser.Scene;
  readonly arena: DiveArena;
  readonly reduced: boolean;
  readonly acct: string;
  readonly seed: number;
  /** 최대 초당 피해 (수문장 체력 — 서버와 같은 값) */
  readonly dm: number;
  /** 12/6 몬스터 세기 배율 (판 시작 응답 — 깊이별 기본 세기 위에만, lib/deep/power) */
  readonly mm: number;
  /** 시작 산소 + (잠수 장비 2부위 +15 · 동료 물고기 초롱아귀 +5 — 최대치도 같이 는다) */
  readonly o2Bonus: number;
  /** 수압 피해 배율 (잠수 장비 4부위 0.8 — 수압으로 더 줄어드는 몫에만) */
  readonly pressureMul: number;
  /** [올라가기] 초 (잠수 장비 5부위 6초, 아니면 10초) */
  readonly ascendSec: number;
  now(): number;
  player(): Pt;
  rolling(): boolean;
  /** 패턴 피해 (공격력 × 배수 — 방어·낙법·무적은 씬이 본다). 맞으면 true (산소 −5는 onHurt로 따로 온다) */
  hit(atk: number, mult: number): boolean;
  dead(): boolean;
  spawn(id: MonsterId, x: number, y: number, elite: boolean): DiveMon | null;
  mons(): readonly DiveMon[];
  /** 이번 판 처치 (몬스터 id → 수) */
  kills(): Partial<Record<string, number>>;
  float(x: number, y: number, text: string, color: string): void;
  sfx(name: RpgSound, gain?: number): void;
  synth(key: string, layers: Layer[], gapMs: number): void;
  shake(ms: number, k: number): void;
  teleport(x: number, y: number): void;
  /** 남은 몬스터를 처치 없이 치운다 (올라갈 때) */
  clearMobs(): void;
  zoom(): number;
  /** 판 끝: 수면 도착(가방 전부) · 구조선(산소 0) */
  end(kind: "surface" | "rescue"): void;
  /** 달리는 중 (거품 꼬리) */
  running(): boolean;
  /** 내 캐릭터 그림 · 몸 · 보는 방향 (잠수 차림 — 유리 헬멧 · 산소 줄). 그림이 없으면 null */
  avatar(): SuitAvatar | null;
  body(): string;
  facing(): Facing;
};

type Phase = "dive" | "ascend" | "done";
type Warn = { kind: "line"; x0: number; y0: number; x1: number; y1: number; w: number; t: number; warn: number; atk: number; mult: number; done: boolean } | { kind: "circle"; x: number; y: number; r: number; t: number; warn: number; done: boolean };
type Ring = { x: number; y: number; r0: number; r1: number; t: number; dur: number; th: number; atk: number; mult: number; hit: boolean };
type CellObj = { k: number; cell: DiveCell; pocket: Phaser.GameObjects.Image | null; pocketTag: Phaser.GameObjects.Image | null; col: { base: Phaser.GameObjects.Image; body: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; bubbles: { img: Phaser.GameObjects.Image; ph: number; dx: number; s: number }[]; burstAt: number } | null; jellies: Phaser.GameObjects.Image[] };
type GateObj = { chain: Phaser.GameObjects.TileSprite; tag: Phaser.GameObjects.Image };
type Burn = { x: number; y: number; t: number; img: Phaser.GameObjects.Image; tag: Phaser.GameObjects.Image | null; hitAt: number };
type Shadow = { y: number; dir: 1 | -1; t: number; warn: number; sweep: number; img: Phaser.GameObjects.Image; hit: boolean };

const SEEN_KEY = (acct: string) => `tomb.deep.seen.${acct}`;
/** 나는 내려간 끝 위 이만큼(px) 띠 안에서 헤엄친다 */
const BAND_UP = 11 * PX_M;
/** 내려간 끝은 내가 이만큼(px) 안에 있을 때만 내려간다 (멀리 위에 있으면 기다린다 — 저절로 끌려 내려가지 않게) */
const LEAD_PX = 4 * PX_M;
/** 수문장 패턴 간격 */
const WARDEN_GAP_MS = 4200;
const SHADOW_GAP_MS = 14_000;
const SHADOW_GAP_ABYSS_MS = 9_000;
const SHADOW_WARN_MS = 1_300;
const SHADOW_SWEEP_MS = 750;
const BURN_GAP_MS = 3_800;
const BURN_WARN_MS = 1_000;
const BURN_LIFE_MS = 4_000;
const BURN_RX = 30;
const BURN_RY = 15;
/** 심연 손전등: 다 닳기까지 (초) · 약해지는 때 · 깜빡이는 때 */
const BATTERY_SEC = 110;
const BATTERY_DIM = 0.35;
const BATTERY_FLICKER = 0.18;
/** 머리 위 산소 막대 높이 · 폰 이름 밑 체력·SP 막대 높이 (HuntScene CHAIR_BAR_H와 같은 값) — 화면 px */
const O2_BAR_PX = 6;
const CHAIR_BAR_PX = 12;
/** 수문장 싸움 중 공기 방울: 처음 · 간격 · 떠 있는 시간 (회복은 공기 방울의 절반 — 25 × 수압) */
const FIGHT_POCKET_FIRST_MS = 12_000;
const FIGHT_POCKET_MS = 18_000;
const FIGHT_POCKET_LIFE_MS = 14_000;
/** 위험한 길 정예 초롱아귀: 소환 간격 · 통로당 최대 */
const SUMMON_GAP_MS = 6_000;
const SUMMON_MAX = 4;
const HUD_MS = 120;

export class DiveRun {
  /** 내려간 끝 (m) · 이번 판 최대 깊이 */
  frontier = DIVE_START_M;
  maxDepth = DIVE_START_M;
  /** 지난 통로 시각 (판 시간 ms) */
  readonly gateMs: number[] = [];
  o2 = DIVE_O2_MAX;
  o2Max = DIVE_O2_MAX;
  battery = 1;
  devSkip = false;
  phase: Phase = "dive";
  private gateK = 1;
  private gate: DiveGate | null = null;
  private gateMobs: DiveMon[] = [];
  private gateOpen = false;
  private gateSummons = 0;
  /** 이 통로에 나올 몬스터 수 (늦게 나오는 무리까지 다 나온 뒤에만 열린다) */
  private gateNeed = 0;
  private summoner: DiveMon | null = null;
  private summonAt = 0;
  private warden: DiveMon | null = null;
  private wardenSpeed = 0;
  private nextPat = 0;
  private patI = 0;
  private castUntil = 0;
  private lane: "short" | "risky" | null = null;
  private branchAt: number | null = null;
  private chest: DiveMon | null = null;
  private zone: DiveZoneIdx = 0;
  private ascT0 = 0;
  private ascFrom = 0;
  private ascMs = DIVE_ASCEND_SEC * 1000;
  /** 수압 배율 (잠수 장비 4부위면 늘어나는 몫 −20%) */
  private press(m: number): number {
    return 1 + (divePressure(m) - 1) * this.h.pressureMul;
  }
  private lastO2Warn = false;
  private torchSaid = 0;
  private refilling = false;
  private nextBurn = 0;
  private burns: Burn[] = [];
  private nextShadow = 0;
  private shadow: Shadow | null = null;
  private warns: Warn[] = [];
  private rings: Ring[] = [];
  private cells = new Map<number, CellObj>();
  private takenPockets = new Set<number>();
  private gates = new Map<number, GateObj>();
  private tracked: { m: DiveMon; pearl: number }[] = [];
  private glows: Phaser.GameObjects.Image[] = [];
  private signs: Phaser.GameObjects.GameObject[] = [];
  private hull: Phaser.GameObjects.Image | null = null;
  private g: Phaser.GameObjects.Graphics;
  private seen: Set<string>;
  private hudAt = 0;
  private pearl10 = 0;
  private shadowWarn = false;

  private suit: DiveSuit;
  private speedG: Phaser.GameObjects.Graphics;
  /** 12/6 운영자 3차: 다음 공기 방울이 화면 밖이면 가장자리 작은 파란 화살표 */
  private ag: Phaser.GameObjects.Graphics;
  /** 12/6 운영자 「산소 게이지를 캐릭터 위에 (모바일은 마나 바 아래)」: 이름표 바로 밑 얇은 막대 */
  private o2G: Phaser.GameObjects.Graphics;
  /**
   * 12/6 운영자 3차: 수문장 싸움 중 공기 방울 (FIGHT_POCKET_MS마다 내 둘레 띠 안에 하나 — FIGHT_POCKET_LIFE_MS 뒤 사라짐).
   * 300m 수문장(★67 현실 캐릭터 약 70초)에 맞는 산소(−5씩)까지 더해 산소 98 → 12로 끝나던 것 — 싸움이 길어도 제때 먹으면 버틴다
   */
  fightPockets: { x: number; y: number; img: Phaser.GameObjects.Image; tag: Phaser.GameObjects.Image; until: number }[] = [];
  private fightPocketAt = 0;

  constructor(private readonly h: DiveHost) {
    this.g = h.scene.add.graphics().setDepth(-870);
    this.suit = new DiveSuit(h.scene, h.reduced);
    this.speedG = h.scene.add.graphics().setDepth(9.2e4);
    this.ag = h.scene.add.graphics().setDepth(1e5 + 45);
    this.o2G = h.scene.add.graphics();
    // 잠수 차림은 씬이 그 프레임 자세(걷기·달리기·구르기·공격)를 다 정한 뒤에 붙인다
    h.scene.events.on("postupdate", this.drawSuit, this);
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_KEY(h.acct)) ?? "[]") as string[];
    } catch {
      seen = [];
    }
    this.seen = new Set(Array.isArray(seen) ? seen : []);
    this.o2Max = this.o2 = DIVE_O2_MAX + Math.max(0, h.o2Bonus);
    this.ascMs = (Math.max(1, h.ascendSec) * 1000) / DIVE_ASCEND_SPEEDUP;
  }

  start(): void {
    const now = this.h.now();
    this.nextShadow = now + SHADOW_GAP_MS;
    setDiveAscend(() => this.ascend());
    // 12/6 들어가기 소리(dive:enter)는 입장 연출(game/deep/intro)이 장면에 맞춰 튼다
    bridge.emit("deep:ui", { kind: "banner", text: "심해 잠수 · 얕은 바다", sub: "아래로 헤엄쳐 계속 내려가요 · 초당 약 3m · 20m마다 몬스터 떼가 막아요" });
    this.h.scene.time.delayedCall(2600, () => this.firstSeen("dv_o2", "산소", `초당 ${DIVE_O2_DRAIN}씩 줄고 맞으면 −${DIVE_O2_HIT}예요. 통로 바로 위 공기 방울을 먹으면 +${diveAirPocket(1)} (깊을수록 더) — 화면 밖이면 가장자리 파란 화살표`));
    // 개발 서버: 깊이 건너뛰기 (로컬 시험 — 서버도 개발 서버에서만 받는다)
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") (window as unknown as { __diveSkip?: (m: number) => void }).__diveSkip = (m: number) => this.skipTo(m);
    // 개발 서버: 잠수 차림 그리기를 시험 스크립트가 몸 17가지 × 4방향으로 따로 불러 본다
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") (window as unknown as { __diveSuit?: unknown }).__diveSuit = { DiveSuit, suitPose, cell: (k: number) => diveCell(this.h.seed, k) };
  }

  // ── 바깥에서 묻는 것 ──

  /** 수문장 싸움 중 (나와서 쓰러질 때까지 — 산소 감소 절반) */
  get wardenFight(): boolean {
    return this.phase === "dive" && !!this.warden?.alive;
  }
  /** 거품 기둥 밖 산소 감소 (초당 — 수압 · 수문장 싸움 절반 포함) */
  private drain(): number {
    return diveO2Drain(this.press(this.frontier), this.wardenFight);
  }
  /** 지금 산소 감소 (초당 — 수압 포함, 거품 기둥 안이면 0) */
  get o2Rate(): number {
    return this.refilling ? 0 : this.drain();
  }
  /** 산소가 다 떨어지기까지 (HUD 「남은 시간」) */
  o2LeftMs(): number {
    return Math.max(0, (this.o2 / this.drain()) * 1000);
  }
  bossBar(): { name: string; ratio: number } | null {
    const b = this.warden;
    if (!b || !b.alive) return null;
    return { name: `심해 수문장 · ${this.gate?.m ?? 0}m`, ratio: Math.max(0, b.hp / b.st.maxHp) };
  }
  /** 맞았다 (HuntScene hurtPlayer — 체력이 실제로 깎였을 때) → 산소 −5 */
  onHurt(): void {
    if (this.phase === "done") return;
    this.o2 = Math.max(0, this.o2 - DIVE_O2_HIT);
    const p = this.h.player();
    this.h.float(p.x + 10, p.y - 34, `산소 −${DIVE_O2_HIT}`, "#7ad8ff");
  }

  // ── 매 프레임 ──

  update(dt: number): void {
    const now = this.h.now();
    if (this.phase === "done") return;
    if (this.phase === "dive") this.stepDive(now, dt);
    else this.stepAscend(now);
    this.clampPlayer();
    this.stepO2(now, dt);
    this.stepCells(now);
    this.stepZone(now, dt);
    this.stepWarden(now);
    this.stepSummoner(now);
    this.stepBurns(now);
    this.stepShadow(now);
    this.stepFx(now);
    this.stepKills();
    this.syncGates();
    this.drawFx(now);
    this.drawPocketArrow(now);
    this.liftName();
    this.stepSpeedFx(now);
    if (now >= this.hudAt) {
      // 올라가는 동안은 깊이 숫자가 빠르게 줄어드는 게 보이게 자주
      this.hudAt = now + (this.phase === "ascend" ? 40 : HUD_MS);
      bridge.emit("deep:dive", this.hud());
    }
  }

  private stepDive(now: number, dt: number): void {
    const gm = this.gateK * DIVE_GATE_M;
    // 떼는 통로 8m 앞에서
    if (!this.gate && this.frontier >= gm - DIVE_SPAWN_AHEAD_M) this.spawnGate(now);
    const g = this.gate;
    if (g && !this.gateOpen && this.gateMobs.length >= this.gateNeed && this.gateMobs.length > 0 && this.gateMobs.every((m) => !m.alive)) this.openGate(now);
    const limit = this.gateOpen ? DIVE_MAX_M : gm;
    const was = this.frontier;
    const near = depthY(this.frontier) - this.h.player().y <= LEAD_PX;
    if (near) this.frontier = Math.min(limit, this.frontier + DIVE_SPEED * dt);
    if (this.gateOpen && this.frontier >= gm) this.passGate(now);
    if (was < gm && this.frontier >= gm && !this.gateOpen) {
      // 통로에 닿았다: 떼를 다 잡아야 열린다
      this.say("dive:gateBlock");
    }
    if (this.frontier > this.maxDepth) {
      const prev = Math.floor(this.maxDepth / 10);
      this.maxDepth = this.frontier;
      const nowTen = Math.floor(this.maxDepth / 10);
      if (nowTen > prev && nowTen > this.pearl10) {
        this.pearl10 = nowTen;
        const n = divePearlsForDepth(nowTen * 10) - divePearlsForDepth((nowTen - 1) * 10);
        const p = this.h.player();
        this.h.float(p.x - 18, p.y - 42, `${nowTen * 10}m · 진주 +${n}`, "#e8f4ff");
      }
    }
    // 갈림길: 갈림길 통로를 지나 3m 내려가면 그때 내 쪽으로 길이 정해진다
    const b = this.branchAt;
    if (b !== null && this.lane === null && this.frontier >= b + 3) {
      const p = this.h.player();
      this.lane = p.x < DIVE_W / 2 ? "short" : "risky";
      this.h.sfx("tick");
      bridge.emit("deep:ui", { kind: "banner", text: this.lane === "short" ? "짧은 길" : "위험한 길", sub: this.lane === "short" ? "몬스터가 적어요" : "정예 초롱아귀가 유령 오징어를 소환해요 · 잠긴 보물 상자", hot: this.lane === "risky" });
      if (this.lane === "risky") this.spawnChest(b);
    }
  }

  private stepAscend(now: number): void {
    const k = Math.min(1, (now - this.ascT0) / this.ascMs);
    this.frontier = Math.max(0, this.ascFrom * (1 - k));
    if (k >= 1) {
      this.phase = "done";
      setDiveAscend(null);
      this.say("dive:gateOpen");
      bridge.emit("deep:ui", { kind: "banner", text: "수면 도착!", sub: "가방의 진주를 전부 가져가요" });
      this.h.end("surface");
    }
  }

  /** 내 캐릭터는 내려간 끝 위 띠 안 (올라갈 땐 끝이 나를 끌어올린다) */
  private clampPlayer(): void {
    const fy = depthY(this.frontier);
    const top = Math.max(SURF_Y + 6, fy - BAND_UP);
    const a = this.h.arena;
    // 몬스터는 띠보다 조금 위까지 (12/6 화면 밖 위에서도 들어온다 — 화면 위 끝 위까지) · 아래는 닫힌 통로까지
    const view = this.h.scene.cameras.main.worldView;
    a.band.top = Math.max(SURF_Y + 6, Math.min(top - 60, view.y - 40));
    a.band.bottom = this.phase === "dive" ? depthY(this.gateK * DIVE_GATE_M) - 4 : fy;
    const p = this.h.player();
    const y = Phaser.Math.Clamp(p.y, top, Math.max(top, fy));
    if (y !== p.y) this.h.teleport(p.x, y);
    // 카메라는 나보다 조금 아래(내려간 끝 쪽)를 본다 — 띠 위에 있어도 막힌 통로·떼가 화면에 들어오게
    const cam = this.h.scene.cameras.main;
    // 12/6 운영자: 심해 4곳 모두 캐릭터를 화면 가운데에 (카메라는 HuntScene deepCamera가 맡는다 — 아래로 미리 보던 몫은 뺐다)
    const want = 0;
    cam.followOffset.y += (want - cam.followOffset.y) * 0.08;
  }

  // ── 통로 ──

  private spawnGate(now: number): void {
    const lane = this.isBranchGate(this.gateK) ? (this.lane ?? "short") : null;
    const g = diveGate(this.h.seed, this.gateK, lane);
    this.gate = g;
    this.gateMobs = [];
    this.gateOpen = false;
    this.gateSummons = 0;
    this.summoner = null;
    this.gateNeed = g.warden ? 1 : g.ids.length + g.elites;
    const gy = depthY(g.m);
    const cx = DIVE_W / 2;
    const xr = (y: number): [number, number] => {
      const w = this.h.arena.wallX(y);
      if (g.lane === "short") return [w.l + 12, cx - DIVIDER_HALF - 10];
      if (g.lane === "risky") return [cx + DIVIDER_HALF + 10, w.r - 12];
      return [w.l + 14, w.r - 14];
    };
    if (g.warden) {
      const m = this.spawnAt(DIVE_WARDEN, cx, gy - 60, false, g.m);
      if (m) {
        m.st.maxHp = deepBossHp(diveWardenHp(g.m), towerMonsterStats(DIVE_WARDEN as MonsterId, diveEqFloor(g.m)).def, this.h.mm);
        m.hp = m.st.maxHp;
        this.warden = m;
        this.wardenSpeed = m.st.speed;
        this.nextPat = now + 2400;
        this.patI = 0;
        this.gateMobs.push(m);
      }
      this.say("dive:warden");
      bridge.emit("deep:ui", { kind: "banner", text: `${g.m}m 심해 수문장`, sub: `수문장을 잡아야 내려갈 수 있어요 · 싸우는 동안 산소 감소 절반 · 처치하면 산소 +${DIVE_WARDEN_O2}`, hot: true });
      this.firstSeen("dv_warden", "심해 수문장", `싸우는 동안은 산소가 절반만 줄어요. 처치하면 산소 +${DIVE_WARDEN_O2}`);
      this.h.shake(180, 0.004);
      return;
    }
    // 12/6 운영자 2차 「몬스터 더 많이 사방에서」: 통로 위에 모여 나오던 떼를 화면 밖 위·아래·왼쪽·오른쪽에서 고르게 (자리는 나올 때의 화면 기준)
    const sides = diveSides(g.ids.length, this.h.seed ^ g.m);
    g.ids.forEach((id, i) => {
      this.h.scene.time.delayedCall(Math.floor(i / 3) * 220, () => {
        if (this.phase !== "dive" || this.gate !== g) return;
        const at = this.offscreen(sides[i], i, MONSTERS[id].size / 2, xr);
        const m = this.spawnAt(id, at.x, at.y, false, g.m);
        if (m) this.gateMobs.push(m);
        else this.gateNeed--;
      });
    });
    for (let e = 0; e < g.elites; e++) {
      const y = gy - 50 - e * 20;
      const [x0, x1] = xr(y);
      const m = this.spawnAt(g.elite ?? "ds_lantern", (x0 + x1) / 2 + (e ? 20 : -20), y, true, g.m);
      if (m) {
        this.gateMobs.push(m);
        if (!this.summoner) {
          this.summoner = m;
          this.summonAt = now + 2500;
        }
      }
    }
    if (g.lane === "risky") this.firstSeen("dv_risky", "위험한 길", "정예 초롱아귀가 유령 오징어를 불러요. 다 잡아야 통로가 열려요");
  }

  /**
   * 화면 밖 한쪽 자리 (0 위 · 1 아래 · 2 왼쪽 · 3 오른쪽). 헤엄칠 수 있는 곳(띠·벽·갈림길 칸) 안으로 당긴다 —
   * PC는 판 폭이 화면에 다 들어와 좌우는 벽 바로 안쪽, 아래는 막힌 통로 바로 위까지라 화면 안일 수 있다
   */
  private offscreen(side: number, i: number, r: number, xr: (y: number) => [number, number]): Pt {
    const v = this.h.scene.cameras.main.worldView;
    const band = this.h.arena.band;
    const u = (((i * 0.618034 + 0.17) % 1) + 1) % 1;
    const y0 = band.top + r + 2;
    const y1 = Math.max(y0, band.bottom - r - 2);
    const clampY = (y: number) => Phaser.Math.Clamp(y, y0, y1);
    if (side === 0 || side === 1) {
      const y = clampY(side === 0 ? v.y - 12 - r - (i % 3) * 8 : v.bottom + 12 + r + (i % 3) * 8);
      const [x0, x1] = xr(y);
      return { x: x0 + r + u * Math.max(0, x1 - x0 - r * 2), y };
    }
    const y = clampY(v.y + v.height * (0.15 + u * 0.7));
    const [x0, x1] = xr(y);
    const x = side === 2 ? Math.max(x0 + r, v.x - 12 - r) : Math.min(x1 - r, v.right + 12 + r);
    return { x, y };
  }

  /** 몬스터 하나 (그 깊이 야근 빌딩 세기로) */
  private spawnAt(id: MonsterId, x: number, y: number, elite: boolean, m: number): DiveMon | null {
    const mon = this.h.spawn(id, x, y, elite);
    if (!mon) return null;
    const base = towerMonsterStats(id, diveEqFloor(m));
    // 12/6 몬스터 세기 배율 (lib/deep/power)
    const st = deepScaleMon(elite ? { ...base, maxHp: Math.round(base.maxHp * ELITE.hp), atk: Math.round(base.atk * ELITE.atk), def: Math.round(base.def * ELITE.def) } : base, this.h.mm);
    Object.assign(mon.st, st);
    mon.hp = mon.st.maxHp;
    this.tracked.push({ m: mon, pearl: id === DIVE_CHEST ? 10 : 1 });
    return mon;
  }

  private openGate(now: number): void {
    const g = this.gate!;
    this.gateOpen = true;
    this.warden = null;
    this.clearPatterns();
    this.say("dive:gateOpen");
    this.say("dive:pearl");
    bridge.emit("deep:ui", { kind: "banner", text: g.warden ? `${g.m}m 심해 수문장 처치 · 진주 +1` : `${g.m}m 몬스터 떼 처치 · 진주 +1`, sub: g.warden ? `산소 +${DIVE_WARDEN_O2} · ${g.m}m 장벽이 열려요` : "아래 통로가 열려요" });
    // 12/6 수문장 처치: 산소 +25 (최대를 넘지 않게)
    if (g.warden && !this.h.dead()) {
      this.o2 = diveWardenO2(this.o2, this.o2Max);
      const p = this.h.player();
      this.h.float(p.x - 6, p.y - 46, `산소 +${DIVE_WARDEN_O2}`, "#9ae8ff");
    }
    // 줄이 끊어지는 연출
    const o = this.gates.get(this.gateK);
    if (o) {
      this.gates.delete(this.gateK);
      const sc = this.h.scene;
      sc.tweens.add({ targets: [o.chain, o.tag], alpha: 0, scaleY: 2, duration: 420, onComplete: () => (o.chain.destroy(), o.tag.destroy()) });
      if (!this.h.reduced) for (let i = 0; i < 10; i++) this.spark(o.chain.x + Math.random() * o.chain.width, o.chain.y, g.warden ? 0xffd860 : 0xff7a8a);
    }
    void now;
  }

  private passGate(now: number): void {
    this.gateMs.push(Math.round(now));
    const passed = this.gateK;
    this.gateK++;
    this.gate = null;
    this.gateMobs = [];
    this.gateOpen = false;
    this.summoner = null;
    // 갈림길 통로를 지났다 → 아래 20m는 두 갈래
    const pm = passed * DIVE_GATE_M;
    if ((DIVE_BRANCHES as readonly number[]).includes(pm)) this.openBranch(pm);
    else if (this.branchAt !== null && pm >= this.branchAt + DIVE_GATE_M) this.closeBranch();
  }

  private isBranchGate(k: number): boolean {
    return (DIVE_BRANCHES as readonly number[]).some((b) => b + DIVE_GATE_M === k * DIVE_GATE_M);
  }

  private openBranch(m: number): void {
    this.branchAt = m;
    this.lane = null;
    const y0 = depthY(m + 3);
    const y1 = depthY(m + DIVE_GATE_M);
    this.h.arena.divider = { y0, y1 };
    const sc = this.h.scene;
    this.hull = sc.add.image(DIVE_W / 2, y0 - 6, DV_TEX.hull).setOrigin(0.5, 0).setDepth(-905);
    this.hull.setScale(1, (y1 - y0 + 6) / 200);
    const w = this.h.arena.wallX(depthY(m + 1));
    const left = sc.add.image(w.l + 34, depthY(m + 1.5), labelTex(sc, "dv-short", "↓ 짧은 길", { px: 11, color: "#e8f4ff", bg: "#1a2a3a", border: "#4a7a9a" })).setDepth(-890).setScale(0.5);
    const right = sc.add.image(w.r - 40, depthY(m + 1.5), labelTex(sc, "dv-risky", "위험한 길 →", { px: 11, color: "#ffe0d0", bg: "#3a1a1a", border: "#c84a3a" })).setDepth(-890).setScale(0.5);
    this.signs.push(left, right);
    this.say("dive:gateBlock");
    bridge.emit("deep:ui", { kind: "banner", text: "갈림길", sub: "왼쪽 짧은 길 · 오른쪽 위험한 길 (엘리트가 많고 잠긴 보물 상자)" });
    this.firstSeen("dv_branch", "갈림길", "왼쪽은 짧은 길, 오른쪽은 위험한 길이에요. 위험한 길에는 잠긴 보물 상자가 있어요");
  }

  private closeBranch(): void {
    this.branchAt = null;
    this.lane = null;
    this.h.arena.divider = null;
    this.hull?.destroy();
    this.hull = null;
    for (const s of this.signs) s.destroy();
    this.signs = [];
  }

  private spawnChest(b: number): void {
    const y = depthY(b + 12);
    const w = this.h.arena.wallX(y);
    const m = this.spawnAt(DIVE_CHEST, (DIVE_W / 2 + DIVIDER_HALF + w.r) / 2, y, false, b);
    if (!m) return;
    m.pats.length = 0;
    m.st.speed = 0;
    this.chest = m;
    this.firstSeen("dv_chest", "잠긴 보물 상자", `자물쇠를 부수면 진주 +${DIVE_PEARL_CHEST} · 잠수 장비 ${Math.round(DEEP_GEAR_ODDS.lockedChest * 100)}%`);
  }

  /** 정예 초롱아귀가 유령 오징어를 부른다 (위험한 길) */
  private stepSummoner(now: number): void {
    const s = this.summoner;
    if (!s || !s.alive || this.gateOpen || now < this.summonAt || this.gateSummons >= SUMMON_MAX) return;
    this.summonAt = now + SUMMON_GAP_MS;
    const alive = this.gateMobs.filter((m) => m.alive && m.id === "ds_ghostsquid").length;
    if (alive >= 3) return;
    this.gateSummons++;
    const m = this.spawnAt("ds_ghostsquid", s.x + (Math.random() < 0.5 ? -18 : 18), s.y - 6, false, this.gate?.m ?? this.frontier);
    if (m) this.gateMobs.push(m);
    this.h.float(s.x, s.y - 26, "소환!", "#d8b8ff");
    this.h.sfx("warn", 0.4);
  }

  /** 잡은 것마다 진주 숫자 (가방에 쌓인다) */
  private stepKills(): void {
    if (!this.tracked.length) return;
    const keep: typeof this.tracked = [];
    for (const t of this.tracked) {
      if (t.m.alive) {
        keep.push(t);
        continue;
      }
      if (t.m.hp > 0) continue; // 처치 없이 치운 것
      // 진주는 떼(통로)를 다 잡을 때 +1 · 잠긴 상자만 부순 자리에 +10
      if (t.m.id !== DIVE_CHEST) continue;
      this.h.float(t.m.x, t.m.y - 20, `진주 +${t.pearl}`, "#ffe8a0");
      this.say("dive:chestOpen");
      if (t.m.id === DIVE_CHEST) this.chest = null;
    }
    this.tracked = keep;
  }

  // ── 산소 ──

  private stepO2(now: number, dt: number): void {
    // 올라가는 동안(5배속 — 2초)은 산소가 멈춘다
    if (this.h.dead() || this.phase === "ascend") return;
    const p = this.h.player();
    this.stepFightPockets(now, p);
    // 거품 기둥 (터지는 중 · 그 안)
    this.refilling = false;
    for (const c of this.cells.values()) {
      const col = c.col;
      if (!col || !c.cell.column) continue;
      const x = c.cell.column.x;
      const by = depthY(c.cell.column.m);
      const wx = this.cellX(x, by);
      if (Math.abs(p.x - wx) < 15 && p.y <= by + 4 && p.y >= by - 150 && this.bursting(c, now)) this.refilling = true;
    }
    if (this.refilling) this.o2 = Math.min(this.o2Max, this.o2 + DIVE_COLUMN_RATE * dt);
    else this.o2 = Math.max(0, this.o2 - this.drain() * dt);
    // 공기 주머니
    for (const c of this.cells.values()) {
      if (!c.pocket || this.takenPockets.has(c.k)) continue;
      if (Math.hypot(p.x - c.pocket.x, p.y - 8 - c.pocket.y) > 16) continue;
      this.takenPockets.add(c.k);
      const gain = diveAirPocket(this.press(c.cell.pocket?.m ?? this.frontier));
      this.o2 = Math.min(this.o2Max, this.o2 + gain);
      this.say("dive:airPocket");
      this.h.float(c.pocket.x, c.pocket.y - 14, `산소 +${gain}`, "#9ae8ff");
      const img = c.pocket;
      const tag = c.pocketTag;
      c.pocket = null;
      c.pocketTag = null;
      this.h.scene.tweens.add({ targets: [img, tag].filter(Boolean), scale: 1.6, alpha: 0, duration: 280, onComplete: () => (img.destroy(), tag?.destroy()) });
    }
    const low = this.o2 <= 25;
    if (low && !this.lastO2Warn) {
      this.say("dive:o2Low");
      bridge.emit("deep:ui", { kind: "banner", text: "산소가 얼마 안 남았어요", sub: "공기 주머니를 찾거나 [올라가기]", hot: true });
    }
    this.lastO2Warn = low;
    if (this.o2 <= 0) this.rescue();
  }

  private rescue(): void {
    if (this.phase === "done") return;
    this.phase = "done";
    setDiveAscend(null);
    this.clearPatterns();
    this.say("dive:rescue");
    bridge.emit("deep:ui", { kind: "banner", text: "산소 0 · 구조선이 끌어올려요", sub: "가방의 진주는 절반만 남아요", hot: true });
    this.h.scene.cameras.main.fadeOut(1400, 4, 8, 16);
    this.h.end("rescue");
  }

  /** [올라가기] (G · 단추) */
  ascend(): void {
    if (this.phase !== "dive" || this.h.dead()) return;
    const now = this.h.now();
    this.phase = "ascend";
    this.h.arena.ascending = true;
    setDiveAscend(null);
    this.ascT0 = now;
    this.ascFrom = this.frontier;
    this.warden = null;
    this.summoner = null;
    this.gate = null;
    this.gateMobs = [];
    this.clearPatterns();
    this.h.clearMobs();
    this.tracked = [];
    this.closeBranch();
    for (const b of this.burns) { b.img.destroy(); b.tag?.destroy(); }
    this.burns = [];
    this.shadow?.img.destroy();
    this.shadow = null;
    this.shadowWarn = false;
    for (const f of this.fightPockets) {
      f.img.destroy();
      f.tag.destroy();
    }
    this.fightPockets = [];
    // 5배속이라 카메라가 천천히 따라오면 내 캐릭터가 화면 위로 빠져나간다 → 올라가는 동안만 바로 따라간다 (줌·가운데 맞춤은 그대로)
    this.h.scene.cameras.main.setLerp(1, 1);
    // 가운데 띠는 내 캐릭터를 가려서 띄우지 않는다 — 위쪽 큰 깊이 숫자(오버레이 ascDepth)가 안내까지 맡는다
    this.say("dive:ascend");
  }

  // ── 20m 칸 기믹 (공기 주머니 · 거품 기둥 · 해류 · 독 해파리 떼) ──

  private cellX(x01: number, y: number): number {
    const w = this.h.arena.wallX(y);
    return w.l + 10 + x01 * (w.r - w.l - 20);
  }

  private bursting(c: CellObj, now: number): boolean {
    const ph = c.cell.column?.ph ?? 0;
    const k = ((now + ph * DIVE_COLUMN_EVERY_MS) % DIVE_COLUMN_EVERY_MS) / DIVE_COLUMN_EVERY_MS;
    return k < DIVE_COLUMN_BURST_MS / DIVE_COLUMN_EVERY_MS;
  }

  private stepCells(now: number): void {
    const v = this.h.scene.cameras.main.worldView;
    const k0 = Math.max(0, Math.floor((v.y - SURF_Y - 120) / (DIVE_GATE_M * PX_M)));
    const k1 = Math.max(0, Math.floor((v.bottom - SURF_Y + 200) / (DIVE_GATE_M * PX_M)));
    for (let k = k0; k <= k1; k++) if (!this.cells.has(k)) this.makeCell(k);
    for (const [k, c] of this.cells) if (k < k0 - 1 || k > k1 + 1) this.dropCell(c);
    const p = this.h.player();
    const t = now / 1000;
    const currents: { y0: number; y1: number; dir: 1 | -1 }[] = [];
    for (const c of this.cells.values()) {
      if (c.pocket) {
        c.pocket.y += Math.sin(t * 2 + c.k) * 0.06;
        c.pocketTag?.setPosition(c.pocket.x, c.pocket.y);
      }
      if (c.col && c.cell.column) {
        const on = this.bursting(c, now);
        c.col.body.setAlpha(on ? 1 : 0.35);
        // 거품: 밑 구멍에서 솟아 기둥 위 145px에서 흐려지며 사라진다 (터지는 동안 빠르고 많이)
        const bx = c.col.base.x;
        const by = c.col.base.y - 4;
        c.col.bubbles.forEach((b, i) => {
          const u = (t * (on ? 0.45 : 0.12) * (0.8 + b.s * 0.4) + b.ph) % 1;
          const fade = Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.3);
          b.img.setPosition(bx + b.dx + Math.sin(t * 2.2 + i) * 2.5, by - u * 145).setScale(b.s * (0.7 + u * 0.5));
          b.img.setAlpha((on ? 0.95 : i % 2 ? 0 : 0.45) * fade);
        });
        c.col.glow.setAlpha(on ? 0.35 + 0.15 * Math.sin(t * 9) : 0.08);
        if (on && now - c.col.burstAt > DIVE_COLUMN_BURST_MS && Math.abs(c.col.base.y - p.y) < 200) {
          c.col.burstAt = now;
          this.say("dive:bubbleColumn");
          this.firstSeen("dv_column", "산소 거품 기둥", "주기적으로 터져요 — 그 안에 있으면 산소가 차요");
        }
      }
      if (c.cell.current) {
        const y = depthY(c.cell.current.m);
        currents.push({ y0: y - 18, y1: y + 18, dir: c.cell.current.dir });
        if (Math.abs(y - p.y) < 120) this.firstSeen("dv_current", "해류", "화살표 띠 안에서는 옆으로 밀려요");
      }
      if (c.jellies.length && c.cell.jelly) {
        const cy = depthY(c.cell.jelly.m);
        const cx = this.cellX(c.cell.jelly.x, cy);
        c.jellies.forEach((j, i) => {
          j.setPosition(cx + Math.sin(t * 0.7 + i * 1.3) * 34 + (i - 2) * 9, cy + Math.cos(t * 1.1 + i) * 10 + (i % 2) * 8);
          if (!this.h.rolling() && Math.hypot(p.x - j.x, p.y - 8 - j.y) < 9 && !this.h.dead() && this.phase === "dive") {
            this.h.hit(towerMonsterStats("ds_toxjelly", diveEqFloor(this.frontier)).atk * this.h.mm, 0.6);
            this.firstSeen("dv_jelly", "독 해파리 떼", "떠다니는 해파리 떼에 닿으면 다치고 산소 −5");
          }
        });
      }
    }
    this.h.arena.currents = currents;
  }

  private makeCell(k: number): void {
    const cell = diveCell(this.h.seed, k);
    const sc = this.h.scene;
    const o: CellObj = { k, cell, pocket: null, pocketTag: null, col: null, jellies: [] };
    if (cell.pocket && !this.takenPockets.has(k)) {
      const y = depthY(cell.pocket.m);
      const x = this.cellX(cell.pocket.x, y);
      o.pocket = sc.add.image(x, y, DV_TEX.pocket).setDepth(-880);
      o.pocketTag = sc.add.image(x, y, labelTex(sc, "dv-air", "공기", { px: 11, color: "#ffffff" })).setDepth(-879).setScale(0.5);
    }
    if (cell.column) {
      const by = depthY(cell.column.m);
      const x = this.cellX(cell.column.x, by);
      o.col = {
        base: sc.add.image(x, by, DV_TEX.colBase).setOrigin(0.5, 0.5).setDepth(-885),
        // 12/6 운영자 「거품 윗부분이 잘린다」: 이어 붙이는 무늬(tileSprite) 대신 위로 흐려지는 빛 + 거품 하나하나가 솟아오르며 사라진다
        body: sc.add.image(x, by - 2, DV_TEX.colShaft).setOrigin(0.5, 1).setDepth(-884).setBlendMode(Phaser.BlendModes.ADD),
        bubbles: Array.from({ length: 12 }, (_, i) => ({ img: sc.add.image(x, by, DV_TEX.bubble).setDepth(-883).setAlpha(0), ph: (i * 0.618) % 1, dx: ((i * 7) % 11) - 5, s: 0.45 + ((i * 5) % 7) / 10 })),
        glow: sc.add.image(x, by - 60, DV_TEX.glow).setScale(0.8, 2.6).setTint(0x9ae8ff).setBlendMode(Phaser.BlendModes.ADD).setDepth(-883).setAlpha(0.1),
        burstAt: -1e9,
      };
    }
    if (cell.jelly) for (let i = 0; i < 5; i++) o.jellies.push(sc.add.image(0, 0, DV_TEX.jelly).setDepth(-860).setAlpha(0.9));
    this.cells.set(k, o);
  }

  private dropCell(c: CellObj): void {
    c.pocket?.destroy();
    c.pocketTag?.destroy();
    if (c.col) { c.col.base.destroy(); c.col.body.destroy(); c.col.glow.destroy(); for (const b of c.col.bubbles) b.img.destroy(); }
    for (const j of c.jellies) j.destroy();
    this.cells.delete(c.k);
  }

  /** 보이는 닫힌 통로마다 줄 (지금 통로부터 아래로) */
  private syncGates(): void {
    const v = this.h.scene.cameras.main.worldView;
    const sc = this.h.scene;
    const want = new Set<number>();
    if (this.phase === "dive") {
      for (let k = this.gateK; k * DIVE_GATE_M * PX_M + SURF_Y < v.bottom + 40; k++) {
        if (k === this.gateK && this.gateOpen) continue;
        want.add(k);
        if (this.gates.has(k)) continue;
        const m = k * DIVE_GATE_M;
        const y = depthY(m);
        const w = this.h.arena.wallX(y);
        const gold = m % 100 === 0;
        const chain = sc.add.tileSprite(w.l - 6, y, w.r - w.l + 12, 10, gold ? DV_TEX.chainGold : DV_TEX.chain).setOrigin(0, 0.5).setDepth(-870);
        const tag = sc.add.image(w.l + 18, y + 11, labelTex(sc, `dv-m${m}`, `${m}m`, { px: 11, color: gold ? "#ffe8a0" : "#ffd0d8", bg: "#140c14", border: gold ? "#c89a2a" : "#a83a4a" })).setDepth(-869).setScale(0.5);
        this.gates.set(k, { chain, tag });
      }
    }
    for (const [k, o] of this.gates) {
      if (want.has(k)) {
        o.chain.tilePositionX += 0.25;
        continue;
      }
      o.chain.destroy();
      o.tag.destroy();
      this.gates.delete(k);
    }
  }

  // ── 구간 (빛·어둠·아지랑이·화상 장판) ──

  private stepZone(now: number, dt: number): void {
    const z = diveZoneOf(this.frontier);
    if (z !== this.zone && this.phase === "dive") {
      const up = z > this.zone;
      this.zone = z;
      if (up) {
        const d = DIVE_ZONES[z];
        bridge.emit("deep:ui", { kind: "banner", text: `${["①", "②", "③", "④", "⑤"][z]} ${d.name}`, sub: `${d.from}~${Number.isFinite(d.to) ? `${d.to}m` : ""} · ${d.tip}`, hot: z >= 3 });
        if (z === 2) this.say("dive:press1");
        if (z === 3) this.firstSeen("dv_burn", "화상 장판", "빨간 원이 뜨면 비켜요 — 불이 붙으면 다치고 산소 −5");
        if (z === 4) this.firstSeen("dv_torch", "손전등 배터리", "심연은 칠흑이에요. 배터리가 닳으면 빛이 줄어요");
      }
    } else if (z !== this.zone) this.zone = z;
    // 500m: 수압 ×2 · 진주 2배 · 그림자
    if (this.phase === "dive" && this.frontier >= 500 && this.maxDepth - DIVE_SPEED * dt < 500) {
      this.say("dive:press2");
      bridge.emit("deep:ui", { kind: "banner", text: "500m · 수압 ×2", sub: "이제 진주가 두 배로 쌓여요 · 심연의 그림자가 쫓아와요", hot: true });
    }
    const a = this.h.arena;
    a.setHaze(z === 3 && this.phase !== "done");
    // 어둠: 640m부터 짙어져 700m에 칠흑
    const m = this.frontier;
    const darkA = m < 640 ? 0 : Math.min(1, (m - 640) / 60) * 0.97;
    if (z === 4 && this.phase === "dive") {
      const before = this.battery;
      this.battery = Math.max(0, this.battery - dt / BATTERY_SEC);
      if ((before > BATTERY_DIM && this.battery <= BATTERY_DIM) || (before > 0 && this.battery <= 0)) this.say("dive:torchLow");
      if (before > BATTERY_FLICKER && this.battery <= BATTERY_FLICKER) bridge.emit("deep:ui", { kind: "banner", text: "손전등 배터리가 거의 없어요", sub: "빛이 꺼지기 전에 올라가요", hot: true });
    }
    const mode = this.battery <= 0 ? "halo" : this.battery <= BATTERY_DIM ? "dim" : "cone";
    a.setDark(darkA, mode, this.battery > 0 && this.battery <= BATTERY_FLICKER);
    // 어둠 속 몬스터 눈빛 (어디 있는지만)
    const mons = darkA > 0.2 ? this.h.mons().filter((x) => x.alive) : [];
    while (this.glows.length < mons.length) this.glows.push(this.h.scene.add.image(0, 0, DV_TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(5.1e4).setScale(0.22));
    this.glows.forEach((g, i) => {
      const mo = mons[i];
      g.setVisible(!!mo);
      if (!mo) return;
      g.setPosition(mo.x + 3, mo.y - MONSTERS[mo.id].size * 0.6).setTint(MONSTERS[mo.id].accent).setAlpha(darkA * (0.5 + 0.2 * Math.sin(now / 200 + i)));
    });
    // 화상 장판 (열수 지대)
    if (z === 3 && this.phase === "dive" && now >= this.nextBurn && !this.h.dead()) {
      this.nextBurn = now + BURN_GAP_MS * (0.75 + Math.random() * 0.5);
      const p = this.h.player();
      const y = Phaser.Math.Clamp(p.y + (Math.random() - 0.3) * 60, a.band.top + 20, depthY(this.frontier) - 4);
      const w = a.wallX(y);
      const x = Phaser.Math.Clamp(p.x + (Math.random() - 0.5) * 70, w.l + BURN_RX, w.r - BURN_RX);
      const img = this.h.scene.add.image(x, y, DV_TEX.burn).setDepth(-875).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      this.burns.push({ x, y, t: now, img, tag: null, hitAt: 0 });
      this.h.sfx("warn", 0.35);
    }
  }

  private stepBurns(now: number): void {
    if (!this.burns.length) return;
    const p = this.h.player();
    const sc = this.h.scene;
    for (const b of this.burns) {
      const k = now - b.t;
      if (k < BURN_WARN_MS) continue;
      if (!b.tag) {
        b.tag = sc.add.image(b.x, b.y - 2, labelTex(sc, "dv-burn", "화상", { px: 11, color: "#ffe0b0" })).setDepth(-874).setScale(0.5);
        this.h.sfx("slam", 0.35);
      }
      const fade = Math.min(1, (BURN_LIFE_MS - k) / 500);
      b.img.setAlpha((0.75 + 0.25 * Math.sin(now / 90)) * fade);
      b.tag.setAlpha(fade);
      if (now >= b.hitAt && !this.h.rolling() && Math.hypot((p.x - b.x) / BURN_RX, (p.y - b.y) / BURN_RY) <= 1) {
        b.hitAt = now + 700;
        this.h.hit(towerMonsterStats("ds_ventcrab", diveEqFloor(this.frontier)).atk * this.h.mm, 0.7);
      }
    }
    for (const b of this.burns) if (now - b.t >= BURN_LIFE_MS) { b.img.destroy(); b.tag?.destroy(); }
    this.burns = this.burns.filter((b) => now - b.t < BURN_LIFE_MS);
  }

  // ── 심연의 그림자 (500m부터 · 올라가는 동안에도) ──

  private stepShadow(now: number): void {
    const s = this.shadow;
    const p = this.h.player();
    if (s) {
      const k = now - s.t;
      if (k >= s.warn) {
        const u = Math.min(1, (k - s.warn) / s.sweep);
        const v = this.h.scene.cameras.main.worldView;
        const x0 = s.dir > 0 ? v.x - 240 : v.right + 240;
        const x1 = s.dir > 0 ? v.right + 240 : v.x - 240;
        const x = x0 + (x1 - x0) * u;
        s.img.setPosition(x, s.y).setAlpha(1);
        if (!s.hit && !this.h.rolling() && Math.abs(p.y - 8 - s.y) < 22 && Math.abs(p.x - (x + s.dir * 70)) < 60) {
          s.hit = true;
          this.h.hit(towerMonsterStats("ds_abysseel", diveEqFloor(this.frontier)).atk * this.h.mm, 1.2);
          this.h.shake(200, 0.006);
        }
        if (u >= 1) {
          s.img.destroy();
          this.shadow = null;
          this.shadowWarn = false;
        }
      }
      return;
    }
    // 올라가는 동안은 덮치지 않는다 (5배속 상승 — 피해 없음)
    const deep = this.phase === "dive" && this.frontier >= DIVE_SHADOW_M;
    if (!deep || now < this.nextShadow || this.h.dead()) return;
    this.nextShadow = now + (this.frontier >= 700 ? SHADOW_GAP_ABYSS_MS : SHADOW_GAP_MS);
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const img = this.h.scene.add.image(-9999, p.y - 8, DV_TEX.shadow).setDepth(5.2e4).setFlipX(dir < 0).setAlpha(0);
    this.shadow = { y: p.y - 8, dir, t: now, warn: SHADOW_WARN_MS, sweep: SHADOW_SWEEP_MS, img, hit: false };
    this.shadowWarn = true;
    this.say("dive:shadow");
    this.firstSeen("dv_shadow", "심연의 그림자", "빨간 띠가 뜨면 위아래로 비키거나 굴러서(Z) 피해요");
  }

  // ── 심해 수문장 패턴 ──

  private stepWarden(now: number): void {
    const b = this.warden;
    if (!b || !b.alive || this.h.dead() || this.phase !== "dive") return;
    if (this.castUntil && now >= this.castUntil) {
      b.st.speed = this.wardenSpeed;
      this.castUntil = 0;
    }
    if (now < this.nextPat || now < this.castUntil) return;
    this.nextPat = now + WARDEN_GAP_MS;
    const p = this.h.player();
    const atk = b.st.atk;
    if (this.patI++ % 2 === 0) {
      // 가시 줄: 나를 향해 돋친 줄 → 그 줄을 따라 돌진
      const ang = Math.atan2(p.y - 8 - (b.y - 10), p.x - b.x);
      const len = 230;
      const x1 = b.x + Math.cos(ang) * len;
      const y1 = b.y - 10 + Math.sin(ang) * len;
      this.warns.push({ kind: "line", x0: b.x, y0: b.y - 10, x1, y1, w: 20, t: now, warn: 900, atk, mult: 1.8, done: false });
      b.st.speed = 0;
      this.castUntil = now + 1400;
      this.h.sfx("warn", 0.6);
      this.firstSeen("dv_spike", "가시 줄", "돋친 줄이 뜨면 줄 밖으로 비키거나 굴러서(Z) 피해요");
      this.h.scene.time.delayedCall(900, () => {
        if (!b.alive || this.phase !== "dive") return;
        const ty = Phaser.Math.Clamp(y1 + 10, this.h.arena.band.top + 10, this.h.arena.band.bottom - 8);
        const w = this.h.arena.wallX(ty);
        this.h.scene.tweens.add({ targets: b, x: Phaser.Math.Clamp(x1, w.l + 20, w.r - 20), y: ty, duration: 320, ease: "Quad.easeIn" });
        this.h.sfx("swish", 0.7);
      });
    } else {
      // 가시 고리: 빨간 원 → 퍼지는 고리
      this.warns.push({ kind: "circle", x: b.x, y: b.y - 10, r: 78, t: now, warn: 1000, done: false });
      b.st.speed = 0;
      this.castUntil = now + 1700;
      this.h.sfx("warn", 0.7);
      this.firstSeen("dv_ring", "가시 고리", "퍼지는 고리가 오기 전에 빨간 원 밖으로 나가요");
      this.h.scene.time.delayedCall(1000, () => {
        if (!b.alive || this.phase !== "dive") return;
        this.rings.push({ x: b.x, y: b.y - 10, r0: 12, r1: 120, t: this.h.now(), dur: 650, th: 10, atk, mult: 1.5, hit: false });
        this.h.sfx("slam", 0.7);
      });
    }
  }

  private stepFx(now: number): void {
    const p = this.h.player();
    const py = p.y - 8;
    const roll = this.h.rolling();
    for (const w of this.warns) {
      if (w.done || now - w.t < w.warn) continue;
      w.done = true;
      if (w.kind !== "line") continue;
      // 줄 위에 있으면 맞는다 (선분까지 거리)
      const dx = w.x1 - w.x0;
      const dy = w.y1 - w.y0;
      const l2 = dx * dx + dy * dy || 1;
      const u = Phaser.Math.Clamp(((p.x - w.x0) * dx + (py - w.y0) * dy) / l2, 0, 1);
      const d = Math.hypot(p.x - (w.x0 + dx * u), py - (w.y0 + dy * u));
      if (d <= w.w / 2 + 4 && !roll) this.h.hit(w.atk, w.mult);
    }
    this.warns = this.warns.filter((w) => !w.done || now - w.t < w.warn + 250);
    for (const r of this.rings) {
      const k = (now - r.t) / r.dur;
      if (k > 1 || r.hit) continue;
      const rr = r.r0 + (r.r1 - r.r0) * k;
      if (Math.abs(Math.hypot(p.x - r.x, py - r.y) - rr) < r.th && !roll) {
        r.hit = true;
        this.h.hit(r.atk, r.mult);
      }
    }
    this.rings = this.rings.filter((r) => now - r.t < r.dur);
  }

  private drawFx(now: number): void {
    const g = this.g.clear();
    for (const b of this.burns) {
      if (now - b.t >= BURN_WARN_MS) continue;
      const k = (now - b.t) / BURN_WARN_MS;
      g.fillStyle(0xe8402a, 0.12 + 0.2 * k);
      g.fillEllipse(b.x, b.y, BURN_RX * 2 * (0.4 + 0.6 * k), BURN_RY * 2 * (0.4 + 0.6 * k));
      g.lineStyle(1, 0xff6a4a, 0.9);
      g.strokeEllipse(b.x, b.y, BURN_RX * 2, BURN_RY * 2);
    }
    for (const w of this.warns) {
      const k = Math.min(1, (now - w.t) / w.warn);
      const a = w.done ? 0.5 * (1 - (now - w.t - w.warn) / 250) : 0.2 + 0.25 * k;
      if (w.kind === "circle") {
        g.fillStyle(0xe8402a, a * 0.6);
        g.fillCircle(w.x, w.y, w.r);
        g.lineStyle(2, 0xff6a4a, 0.9);
        g.strokeCircle(w.x, w.y, w.r);
      } else {
        const ang = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
        const nx = -Math.sin(ang) * (w.w / 2);
        const ny = Math.cos(ang) * (w.w / 2);
        g.fillStyle(0xe8402a, a);
        g.fillPoints([new Phaser.Math.Vector2(w.x0 + nx, w.y0 + ny), new Phaser.Math.Vector2(w.x1 + nx, w.y1 + ny), new Phaser.Math.Vector2(w.x1 - nx, w.y1 - ny), new Phaser.Math.Vector2(w.x0 - nx, w.y0 - ny)], true);
        // 돋친 가시
        g.fillStyle(0xffd0c0, 0.9);
        for (let i = 1; i < 10; i++) {
          const x = w.x0 + (w.x1 - w.x0) * (i / 10);
          const y = w.y0 + (w.y1 - w.y0) * (i / 10);
          g.fillTriangle(x + nx, y + ny, x + nx * 1.6 + Math.cos(ang) * 3, y + ny * 1.6 + Math.sin(ang) * 3, x + Math.cos(ang) * 6, y + Math.sin(ang) * 6);
          g.fillTriangle(x - nx, y - ny, x - nx * 1.6 + Math.cos(ang) * 3, y - ny * 1.6 + Math.sin(ang) * 3, x + Math.cos(ang) * 6, y + Math.sin(ang) * 6);
        }
      }
    }
    for (const r of this.rings) {
      const k = (now - r.t) / r.dur;
      const rr = r.r0 + (r.r1 - r.r0) * k;
      g.lineStyle(r.th, 0xff8a6a, 0.75 * (1 - k));
      g.strokeCircle(r.x, r.y, rr);
    }
    // 그림자 예고: 그 높이 가로 빨간 띠
    const s = this.shadow;
    if (s && now - s.t < s.warn) {
      const k = (now - s.t) / s.warn;
      const v = this.h.scene.cameras.main.worldView;
      g.fillStyle(0xd82a3a, 0.12 + 0.18 * k * (0.6 + 0.4 * Math.sin(now / 60)));
      g.fillRect(v.x, s.y - 22, v.width, 44);
      g.lineStyle(1, 0xff5a6a, 0.8);
      g.lineBetween(v.x, s.y - 22, v.right, s.y - 22);
      g.lineBetween(v.x, s.y + 22, v.right, s.y + 22);
    }
  }

  private clearPatterns(): void {
    this.warns = [];
    this.rings = [];
    this.castUntil = 0;
  }

  // ── HUD · 안내 ──

  private hud(): DiveHud {
    const cam = this.h.scene.cameras.main;
    const z = cam.zoom;
    const p = this.h.player();
    const sx = (p.x - cam.worldView.x) * z;
    const sy = (p.y - cam.worldView.y) * z;
    const now = this.h.now();
    const g = this.gate;
    const total = this.gateMobs.length;
    const left = this.gateMobs.filter((m) => m.alive).length;
    const gm = this.gateK * DIVE_GATE_M;
    return {
      depth: Math.floor(this.frontier),
      maxDepth: Math.floor(this.maxDepth),
      zone: diveZoneOf(this.frontier),
      o2: this.o2,
      o2Max: this.o2Max,
      o2Rate: this.o2Rate,
      pressure: Math.round(this.press(this.frontier) * 100) / 100,
      ...((b) => ({ bag: b.total, bagPoints: b.points }))(diveBag({ depth: Math.floor(this.maxDepth), gates: this.gateMs.length, kills: this.h.kills() })),
      kills: Object.values(this.h.kills()).reduce<number>((a, n) => a + (n ?? 0), 0),
      gate: this.phase === "dive" && g && !this.gateOpen ? { m: g.m, warden: g.warden, left, total: Math.max(total, left), blocked: this.frontier >= gm - 0.01, lane: g.lane } : null,
      branch: this.branchAt !== null && this.lane === null,
      ascendMs: this.phase === "ascend" ? Math.max(0, this.ascT0 + this.ascMs - now) : null,
      battery: this.zone === 4 ? this.battery : null,
      shadow: this.shadowWarn,
      refill: this.refilling,
      wardenFight: this.wardenFight,
      done: this.phase !== "dive",
      me: [sx - 14 * z, sy - 30 * z, sx + 14 * z, sy + 2 * z],
    };
  }

  private say(ev: DeepSoundEv): void {
    this.h.synth(`deep:${ev}`, deepSound(ev), ev === "dive:pearl" ? 60 : 110);
  }

  private firstSeen(id: string, name: string, how: string): void {
    // 올라가는 동안은 안내를 띄우지 않는다 (가운데 큰 깊이 숫자를 덮었다 — 다음 판에 다시)
    if (this.seen.has(id) || this.phase !== "dive") return;
    this.seen.add(id);
    try {
      localStorage.setItem(SEEN_KEY(this.h.acct), JSON.stringify([...this.seen]));
    } catch {
      // 저장 못 해도 이번 판은 한 번만
    }
    bridge.emit("deep:ui", { kind: "caption", name, how });
  }

  private spark(x: number, y: number, tint: number): void {
    const sc = this.h.scene;
    const s = sc.add.image(x, y, DV_TEX.spark).setTint(tint).setDepth(1e4).setBlendMode(Phaser.BlendModes.ADD);
    sc.tweens.add({ targets: s, x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 24, alpha: 0, duration: 500 + Math.random() * 300, onComplete: () => s.destroy() });
  }

  /** 수문장 싸움 중 공기 방울: 나오기 · 먹기 · 사라지기 */
  private stepFightPockets(now: number, p: Pt): void {
    const fight = this.wardenFight;
    if (fight && this.fightPocketAt === 0) this.fightPocketAt = now + FIGHT_POCKET_FIRST_MS;
    if (!fight) this.fightPocketAt = 0;
    if (fight && now >= this.fightPocketAt && this.fightPockets.length < 2) {
      this.fightPocketAt = now + FIGHT_POCKET_MS;
      const a = this.h.arena;
      const top = Math.max(a.band.top + 14, depthY(this.frontier) - BAND_UP + 10);
      const bot = depthY(this.frontier) - 8;
      const y = Phaser.Math.Clamp(p.y + (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 30), top, Math.max(top, bot));
      const w = a.wallX(y);
      const x = Phaser.Math.Clamp(p.x + (Math.random() < 0.5 ? -1 : 1) * (50 + Math.random() * 40), w.l + 24, w.r - 24);
      const sc = this.h.scene;
      const img = sc.add.image(x, y, DV_TEX.pocket).setDepth(-880).setScale(0.2);
      const tag = sc.add.image(x, y, labelTex(sc, "dv-air", "공기", { px: 11, color: "#ffffff" })).setDepth(-879).setScale(0.5);
      sc.tweens.add({ targets: img, scale: 1, duration: 260, ease: "Back.easeOut" });
      this.fightPockets.push({ x, y, img, tag, until: now + FIGHT_POCKET_LIFE_MS });
      this.firstSeen("dv_fightAir", "수문장 싸움 중 공기 방울", "싸우는 동안 가까이에 공기 방울이 나와요 — 산소가 줄면 먹어요");
    }
    const keep: typeof this.fightPockets = [];
    for (const f of this.fightPockets) {
      const left = f.until - now;
      if (Math.hypot(p.x - f.x, p.y - 8 - f.y) <= 16) {
        const gain = Math.round(diveAirPocket(this.press(this.frontier)) / 2);
        this.o2 = Math.min(this.o2Max, this.o2 + gain);
        this.say("dive:airPocket");
        this.h.float(f.x, f.y - 14, `산소 +${gain}`, "#9ae8ff");
        f.img.destroy();
        f.tag.destroy();
        continue;
      }
      if (left <= 0 || !fight) {
        f.img.destroy();
        f.tag.destroy();
        continue;
      }
      // 사라지기 2초 전부터 깜빡
      const blink = left < 2000 && Math.floor(now / 150) % 2 === 0;
      f.img.setAlpha(blink ? 0.35 : 1).setY(f.y + Math.sin(now / 300) * 1.5);
      f.tag.setAlpha(blink ? 0.35 : 1);
      keep.push(f);
    }
    this.fightPockets = keep;
  }

  /** 다음 공기 방울 (안 먹은 것 중 갈 수 있는 띠 위 끝보다 아래로 가장 가까운) — 화면 밖이면 가장자리에 작게 */
  private drawPocketArrow(now: number): void {
    const g = this.ag.clear();
    if (this.phase !== "dive" || this.h.dead()) return;
    const reachTop = depthY(this.frontier) - BAND_UP;
    const k0 = Math.max(0, Math.floor((yDepthOf(reachTop) - 1) / DIVE_GATE_M));
    for (let k = k0; k < k0 + 6; k++) {
      if (this.takenPockets.has(k)) continue;
      const pk = diveCell(this.h.seed, k).pocket;
      if (!pk) continue;
      const y = depthY(pk.m);
      if (y < reachTop) continue;
      const v = this.h.scene.cameras.main.worldView;
      const x = this.cellX(pk.x, y);
      if (x > v.x && x < v.right && y > v.y && y < v.bottom) return;
      drawPointer(g, this.h.scene.cameras.main, now, this.h.player(), { x, y }, { color: 0x8ae8ff, edge: true, edgeOnly: true, edgeSize: 0.6 });
      return;
    }
  }

  /** 개발 서버: 그 깊이 바로 위 통로까지 건너뛴다 (지난 통로는 지금 시각으로 적는다 — 서버는 개발 서버에서만 받는다) */
  private skipTo(m: number): void {
    if (this.phase !== "dive") return;
    const target = Math.max(this.frontier, Math.min(DIVE_MAX_M - 40, Math.floor(m)));
    const now = this.h.now();
    this.devSkip = true;
    this.h.clearMobs();
    this.tracked = [];
    this.warden = null;
    this.summoner = null;
    this.gate = null;
    this.gateMobs = [];
    this.gateOpen = false;
    this.clearPatterns();
    this.closeBranch();
    while (this.gateK * DIVE_GATE_M <= target + 0.001) {
      this.gateMs.push(Math.round(now));
      this.gateK++;
    }
    // 건너뛴 곳이 갈림길 아래면 갈림길을 연다
    const passed = (this.gateK - 1) * DIVE_GATE_M;
    if ((DIVE_BRANCHES as readonly number[]).includes(passed)) this.openBranch(passed);
    this.frontier = Math.max(this.frontier, passed + 0.5);
    this.maxDepth = Math.max(this.maxDepth, this.frontier);
    this.pearl10 = Math.floor(this.maxDepth / 10);
    const p = this.h.player();
    this.h.teleport(p.x, depthY(this.frontier) - 30);
    for (const g of this.gates.values()) { g.chain.destroy(); g.tag.destroy(); }
    this.gates.clear();
  }

  /**
   * 속도 연출: 올라가는 동안 화면을 아래로 빠르게 흐르는 빛줄(속도선) + 발밑에서 끊임없이 터지는 거품 꼬리.
   * 달리는 동안에도 거품 꼬리 (12/6 운영자 「달리기가 잘 안 먹는 느낌」 — 빠르다는 걸 눈으로)
   */
  private trailAt = 0;
  private stepSpeedFx(now: number): void {
    const asc = this.phase === "ascend";
    const g = this.speedG;
    g.clear();
    const p = this.h.player();
    // 12/6 운영자 3차: 잠수 달리기를 없애 거품 꼬리는 올라가는 동안만
    if (asc && now >= this.trailAt && !this.h.reduced) {
      this.trailAt = now + (asc ? 35 : 90);
      const sc = this.h.scene;
      const b = sc.add.image(p.x + (Math.random() - 0.5) * 8, p.y - 4 + Math.random() * 6, DV_TEX.bubble).setDepth(-860).setScale(0.4 + Math.random() * 0.5).setAlpha(0.9);
      sc.tweens.add({ targets: b, y: b.y + (asc ? 0 : -14), x: b.x + (Math.random() - 0.5) * 10, alpha: 0, scale: b.scale * 0.6, duration: asc ? 700 : 600, onComplete: () => b.destroy() });
    }
    if (!asc) return;
    const v = this.h.scene.cameras.main.worldView;
    const t = now / 1000;
    for (let i = 0; i < 22; i++) {
      const x = v.x + ((i * 0.6180339 + 0.13) % 1) * v.width;
      const len = 24 + ((i * 37) % 60);
      const y = v.y + ((t * (1.6 + (i % 5) * 0.35) + i * 0.137) % 1) * (v.height + len) - len;
      g.lineStyle(i % 3 ? 1 : 2, 0xe8fcff, i % 3 ? 0.22 : 0.35).lineBetween(x, y, x, y + len);
    }
    // (12/6 운영자: 화면 위 35%를 밝게 덮던 「머리 위로 쏟아지는 빛」 사각형은 경계가 박스로 보여 뺐다 — 화면 전체가 고르게)
  }

  /** 유리 헬멧 · 산소 줄 (줄은 수면 — 수면이 화면 밖이면 화면 위 밖까지) */
  /** 폰 판 (HuntScene chairSlim과 같은 기준 — 이름 밑 체력·SP 막대가 있는 화면) */
  private slim(): boolean {
    const cam = this.h.scene.cameras.main;
    return cam.width <= 560 || cam.height <= 520;
  }

  /** 이름표를 산소 막대 높이만큼 더 올린다 (씬의 이름 밑 체력·SP 막대 drawChairBars가 같은 프레임 앞에서 정한 값을 덮는다 — 다음 sync에 쓰인다) */
  private liftName(): void {
    const av = this.h.avatar();
    if (!av?.unit) return;
    const z = this.h.scene.cameras.main.zoom;
    av.unit.lift = this.phase === "dive" ? ((this.slim() ? CHAIR_BAR_PX : 0) + O2_BAR_PX) / z : this.slim() ? CHAIR_BAR_PX / z : 0;
  }

  /** 머리 위 산소 막대: PC는 이름표 바로 밑, 폰은 이름 밑 체력·SP 막대 바로 밑 (같은 폭) · 25 이하면 빨갛게 깜빡 */
  private drawO2Bar(av: SuitAvatar): void {
    const g = this.o2G.clear();
    const lb = av.label;
    if (!lb || this.phase !== "dive" || this.h.dead() || !lb.visible) return;
    const z = this.h.scene.cameras.main.zoom;
    const slim = this.slim();
    g.setPosition(lb.x, lb.y + (slim ? CHAIR_BAR_PX : 1) / z).setScale(1 / z).setDepth(slim ? 1e6 + 1001 : lb.depth + 1);
    const w = slim ? 46 : 36;
    const x = -w / 2;
    const k = Math.max(0, Math.min(1, this.o2 / Math.max(1, this.o2Max)));
    const low = this.o2 <= 25;
    const blink = low && Math.floor(this.h.scene.time.now / 200) % 2 === 0;
    g.fillStyle(0x0a0b10, 0.9).fillRect(x - 1, 0, w + 2, 5);
    g.fillStyle(0x0a1e2c, 1).fillRect(x, 1, w, 3);
    g.fillStyle(low ? (blink ? 0xffd0a0 : 0xff6a4a) : this.refilling ? 0x9affd8 : 0x6ad8ff, 1).fillRect(x, 1, Math.round(w * k), 3);
    g.fillStyle(0xffffff, low ? 0.2 : 0.4).fillRect(x, 1, Math.round(w * k), 1);
  }

  private drawSuit(): void {
    const av = this.h.avatar();
    if (av) this.drawO2Bar(av);
    else this.o2G.clear();
    if (!av || !av.sprite.visible) return this.suit.setVisible(false);
    this.suit.setVisible(true);
    const top = Math.max(SURF_Y, this.h.scene.cameras.main.worldView.y - 30);
    this.suit.draw(av, this.h.body(), this.h.facing(), this.h.scene.time.now, top);
  }

  destroy(): void {
    this.h.scene.events.off("postupdate", this.drawSuit, this);
    this.speedG.destroy();
    this.ag.destroy();
    this.o2G.destroy();
    for (const f of this.fightPockets) {
      f.img.destroy();
      f.tag.destroy();
    }
    this.fightPockets = [];
    this.suit.destroy();
    setDiveAscend(null);
    this.h.arena.setHaze(false);
    this.g.destroy();
    for (const c of [...this.cells.values()]) this.dropCell(c);
    for (const o of this.gates.values()) { o.chain.destroy(); o.tag.destroy(); }
    this.gates.clear();
    for (const b of this.burns) { b.img.destroy(); b.tag?.destroy(); }
    this.burns = [];
    this.shadow?.img.destroy();
    this.shadow = null;
    for (const g of this.glows) g.destroy();
    this.glows = [];
    this.closeBranch();
    if (typeof window !== "undefined") delete (window as unknown as { __diveSkip?: unknown }).__diveSkip;
  }
}

/** 떼 마릿수 n을 위·아래·왼쪽·오른쪽에 고르게 (통로마다 섞는 순서는 시드로) */
export function diveSides(n: number, salt: number): number[] {
  const out = Array.from({ length: n }, (_, i) => i % 4);
  let h = (salt >>> 0) || 1;
  for (let i = n - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const yDepthOf = (y: number) => (y - SURF_Y) / PX_M;
