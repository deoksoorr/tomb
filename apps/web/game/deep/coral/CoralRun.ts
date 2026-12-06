import * as Phaser from "phaser";
import { bridge } from "../../bridge";
import { bubbleTex, labelTex } from "../../chairman/art";
import { MONSTERS, type MonsterId } from "@/lib/rpg/catalog";
import { ELITE } from "@/lib/rpg/plan";
import { towerMonsterStats } from "@/lib/rpg/tower";
import { deepBossHp, deepScaleMon } from "@/lib/deep/power";
import {
  CORAL_ARROW,
  CORAL_BOSS,
  CORAL_BOSS_POINTS,
  CORAL_CURRENT_SEC,
  CORAL_CURRENT_WARN_SEC,
  CORAL_DIR_VEC,
  CORAL_DRIFT,
  CORAL_ELITE,
  CORAL_EQ_FLOOR,
  CORAL_GRACE_SEC,
  CORAL_HOLD_SEC,
  CORAL_PATS,
  CORAL_POINT_NAMES,
  CORAL_POINT_PER,
  CORAL_POINTS,
  CORAL_POOLS,
  CORAL_RAGE_AT,
  CORAL_RIDE,
  CORAL_RIDE_PCT,
  CORAL_SHOT_BEND,
  CORAL_TIPS,
  CORAL_WAVE_GAP_MS,
  coralBossHp,
  coralCurrent,
  coralHoldStep,
  coralRoamN,
  coralWaves,
  type CoralDir,
  type CoralPatId,
  type CoralTipId,
} from "@/lib/deep/coralRules";
import type { DcMonsterId } from "@/lib/deep/coralMonsters";
import { deepSound, DEEP_GAP, DEEP_SND_GAP, type DeepOpt, type DeepSoundEv } from "../deepSound";
import type { Layer } from "../../rpg/skillSound";
import type { RpgSound } from "../../rpg/sfx";
import type { ThemeMon, TowerThemeRuntime } from "../../tower/themes/runtime";
import type { CoralArena } from "./CoralArena";
import { CORAL_TEX } from "./coralArt";
import { CORAL_BOSS_AT, CORAL_BOSS_ROOM, CORAL_H, CORAL_PTS, CORAL_W, CORAL_WHIRL_PULL_R, CORAL_WHIRL_R, inPoint, inRect } from "./coralMap";
import { coralMini } from "./miniStore";
import { CORAL_TO, type CoralHud } from "./types";

// 12/5 산호 미로 판 진행 (HuntScene 안에서 돈다 — 내 캐릭터·스킬·물약·낙법·자동 스킬은 사냥 그대로).
// 야근 빌딩 테마 실행부(TowerThemeRuntime) 자리에 끼워서 이동(물살 타기·거스르기·밀림·소용돌이)·탄 휨·몬스터 죽음(독 장판)·대왕문어 고정을 맡는다.
//  거점 A → B → C: 가까이 가면 길목 경비가 나오고, 원에 들어서면 지키기 시작 (초당 +1초 · 원 밖 3초까지 멈춤 · 넘으면 초당 −2초 · 원 안에 몬스터만 있으면 2배).
//  지키는 동안 8초마다 몬스터 파도가 내 둘레 사방(화면 밖)에서 몰려온다 (12/6 3차 — 예전엔 물살 위쪽에서만). 20초마다 물살이 바뀐다(3초 전 경고).
//  셋 다 지키면 가운데 광장에 「해류의 주인 대왕문어」 — 먹물 · 촉수 휩쓸기(물살 방향) · 촉수 8개 내려찍기, 30%부터 분노.
//  보스 패턴과 기믹은 판교 회장님 판처럼: 말풍선 대사 + 패턴 이름표, 처음 볼 때만 「이름 + 피하는 법」 상자(deep:ui caption — 계정마다 기억).

type Pt = { x: number; y: number };
type Stats = ReturnType<typeof towerMonsterStats>;
/** HuntScene Mon 중 여기서 쓰는 것 */
export type CoralMon = { id: MonsterId; x: number; y: number; hp: number; st: Stats; alive: boolean; minion?: boolean; elite?: boolean; stunUntil: number; kbx: number; kby: number; sprite: Phaser.GameObjects.Sprite };

export type CoralHost = {
  readonly scene: Phaser.Scene;
  readonly arena: CoralArena;
  readonly reduced: boolean;
  readonly acct: string;
  readonly seed: number;
  /** 최대 초당 피해 (대왕문어 체력 — 서버와 같은 값) */
  readonly dm: number;
  /** 12/6 몬스터 세기 배율 (판 시작 응답 — lib/deep/power) */
  readonly mm: number;
  /** 물살에 밀리는 힘 배수 (잠수 장비 3부위 −50% → 0.5) */
  readonly pushMul?: number;
  now(): number;
  /** 판 남은 시간 ms */
  leftMs(): number;
  player(): Pt;
  rolling(): boolean;
  /** 패턴 피해 (공격력 × 배수 — 방어·낙법·무적은 씬이 본다). 맞으면 true */
  hit(atk: number, mult: number): boolean;
  dead(): boolean;
  /** 판이 끝났다 (결과 기다림) */
  over(): boolean;
  spawn(id: MonsterId, x: number, y: number, elite: boolean): CoralMon | null;
  mons(): readonly CoralMon[];
  kills(): number;
  float(x: number, y: number, text: string, color: string): void;
  sfx(name: RpgSound, gain?: number): void;
  synth(key: string, layers: Layer[], gapMs: number): void;
  shake(ms: number, k: number): void;
  stun(ms: number): void;
  teleport(x: number, y: number): void;
  zoom(): number;
  /** 대왕문어를 쓰러뜨렸다 → 판 끝 (다 깸) */
  victory(): void;
};

type Phase = CoralHud["phase"];
type Warn =
  | { kind: "band"; x0: number; y0: number; x1: number; y1: number; w: number; t: number; warn: number; atk: number; done: boolean; dir: CoralDir }
  | { kind: "slam"; x: number; y: number; r: number; t: number; warn: number; atk: number; done: boolean };
type Puddle = { x: number; y: number; r: number; t: number; life: number; tickAt: number; atk: number };
type Ring = { x: number; y: number; t: number; dur: number; r: number };

const SEEN_KEY = (acct: string) => `tomb.deep.seen.${acct}`;
/** 거점 가까이 오면 길목 경비 (이만큼 안) */
const GUARD_R = 190;
/** 판 전체 살아 있는 몬스터 상한 (성능 — 미로 곳곳 + 파도) */
const MAX_ALIVE = 40;
/** 미로 어디서나 나오는 무리: 간격 · 마릿수 · 금테 정예 확률 (보스 판은 느리게) */
const ROAM_GAP = 2600;
const ROAM_GAP_BOSS = 5200;
const ROAM_N = [2, 4] as const;
const ROAM_ELITE = 0.15;
/** 대왕문어 패턴 간격 · 분노 */
const PAT_GAP = 4000;
const PAT_GAP_RAGE = 3000;
const PATS: readonly CoralPatId[] = ["oc_ink", "oc_sweep", "oc_slam8"];
/** 먹물 시간 */
const INK_MS = 6000;
/** 무너지는 통로: 판 시작 뒤 첫 번째 · 간격 · 경고 · 막힌 시간 */
const COLLAPSE_FIRST = 30_000;
const COLLAPSE_GAP = 22_000;
const COLLAPSE_WARN = 2500;
const COLLAPSE_HOLD = 20_000;
/** 소용돌이: 빨아들이는 힘 · 빨려 든 뒤 튕기기까지 · 쉬는 시간 */
const WHIRL_PULL = 60;
const WHIRL_SUCK_MS = 380;
const WHIRL_REST = 3200;
/** 독 장판 */
const POISON_MS = 7000;
/** 대왕문어는 그림을 크게 (시안처럼 판을 내려다보는 크기 — 맞는 자리는 몬스터 크기 그대로) */
const OCTO_SCALE = 2;

export class CoralRun implements TowerThemeRuntime {
  phase: Phase = "go";
  /** 지금 거점 · 지킨 거점 수 · 거점마다 점령 시각 (판 시간 ms) */
  point = 0;
  held = 0;
  readonly floorMs: number[] = [];
  boss: CoralMon | null = null;
  bossMs = 0;
  prog = 0;
  outMs = 0;
  monOnly = false;
  private holdAt = 0;
  private waveI = 0;
  private nextWave = 0;
  private guarded = [false, false, false];
  /** 물살 */
  private shiftN = 0;
  private warned = -1;
  dir: CoralDir;
  /** 대왕문어 */
  nextPat = 0;
  private patI = 0;
  private rage = false;
  inkUntil = 0;
  private bossHere = false;
  /** 기믹 */
  private collapseAt = COLLAPSE_FIRST;
  collapse: { i: number; at: number; on: boolean } | null = null;
  private suck: { i: number; ms: number } | null = null;
  private pull: Pt = { x: 0, y: 0 };
  private rideAt = 0;
  private warns: Warn[] = [];
  private rings: Ring[] = [];
  puddles: Puddle[] = [];
  private inkBlobs: { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; s: number }[] = [];
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly tg: Phaser.GameObjects.Graphics;
  private readonly dark: Phaser.GameObjects.Image;
  private readonly chev: Phaser.GameObjects.Image[] = [];
  private readonly rageGlow: Phaser.GameObjects.Image;
  /** 갈 곳 방향 (다음 거점·대왕문어 — 길이 아니라 방향만) · 화면 밖 대왕문어를 가리키는 가장자리 화살표 */
  private readonly ag: Phaser.GameObjects.Graphics;
  /** 미로 어디서나 쉴 새 없이 나오는 몬스터 (다음 무리 시각) */
  private roamAt = 4000;
  private bubble: { img: Phaser.GameObjects.Image; tag: Phaser.GameObjects.Image | null; until: number } | null = null;
  private seen: Set<string>;
  private hudN = 0;

  constructor(private readonly h: CoralHost) {
    const sc = h.scene;
    this.g = sc.add.graphics().setDepth(-860);
    this.tg = sc.add.graphics().setDepth(1e5 - 20);
    coralMini.maze = h.arena.maze;
    coralMini.seen = h.arena.seen;
    this.dark = sc.add.image(0, 0, darkTex(sc)).setDepth(1e5 + 40).setVisible(false);
    for (let i = 0; i < 4; i++) this.chev.push(sc.add.image(0, 0, CORAL_TEX.chevron).setDepth(1e5 + 30).setVisible(false));
    this.ag = sc.add.graphics().setDepth(1e5 + 45);
    this.rageGlow = sc.add.image(0, 0, CORAL_TEX.glow).setTint(0xff3a3a).setBlendMode(Phaser.BlendModes.ADD).setDepth(CORAL_BOSS_AT.y - 1).setVisible(false);
    this.dir = coralCurrent(h.seed, 0);
    h.arena.setCurrent(this.dir);
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_KEY(h.acct)) ?? "[]") as string[];
    } catch {
      seen = [];
    }
    this.seen = new Set(Array.isArray(seen) ? seen : []);
  }

  start(): void {
    // 12/6 들어가기 소리(coral:enter)는 입장 연출(game/deep/intro)이 장면에 맞춰 튼다
    this.h.arena.setPoint(0, "next");
    bridge.emit("deep:ui", { kind: "banner", text: "산호 미로", sub: `거점 3곳 점령 + 방어 · 15분 · ★58+` });
    this.emitHud();
  }

  // ── 바깥에서 묻는 것 ──

  get goal(): string {
    switch (this.phase) {
      case "go":
        return `거점 ${CORAL_POINT_NAMES[this.point]}로 가서 원 안에 들어서요`;
      case "hold":
        return this.outMs > 0 ? "원 밖이에요! 3초가 넘으면 줄어요" : `거점 ${CORAL_POINT_NAMES[this.point]}를 지키세요`;
      case "bossGo":
        return "가운데 광장으로 — 대왕문어가 깨어나요";
      case "boss":
        return "「해류의 주인 대왕문어」를 쓰러뜨리세요";
      default:
        return "산호 미로를 다 깼어요!";
    }
  }

  bossBar(): { name: string; ratio: number } | null {
    const b = this.boss;
    if (!b || !b.alive) return null;
    return { name: `해류의 주인 대왕문어 · 마지막 보스`, ratio: Math.max(0, b.hp / b.st.maxHp) };
  }

  // ── TowerThemeRuntime ──

  /**
   * 물살: 타면 +15% · 거스르면 −15% (방향에 따라 이어진다) · 가만히 있으면 밀림 + 소용돌이가 빨아들임 (소용돌이는 끌리는 둘레가 그려져 있다).
   * 12/6 운영자 「속도가 왔다갔다」: 걷는 동안엔 밀림을 더하지 않는다 (예전엔 ±40%에 밀림 14px/s가 더해져 35~127px/s). 잠수 장비 3부위는 타기·거스르기 %도 절반
   */
  playerVelocity(v: Pt): Pt {
    if (this.h.over()) return v;
    const d = CORAL_DIR_VEC[this.dir];
    const sp = Math.hypot(v.x, v.y);
    const pm = this.h.pushMul ?? 1;
    let x = v.x;
    let y = v.y;
    if (sp > 1) {
      const dot = (v.x * d.x + v.y * d.y) / sp;
      const mul = 1 + CORAL_RIDE * pm * dot;
      x *= mul;
      y *= mul;
      const now = this.h.now();
      if (Math.abs(dot) > 0.85 && now >= this.rideAt) {
        this.rideAt = now + 4200;
        this.say(dot > 0 ? "coral:curRide" : "coral:curAgainst");
      }
    }
    const push = sp > 1 ? 0 : CORAL_DRIFT * pm;
    return { x: x + d.x * push + this.pull.x, y: y + d.y * push + this.pull.y };
  }

  /** 탄(내 탄·몬스터 탄 모두)이 물살 쪽으로 휜다 */
  shotWind(): Pt {
    const d = CORAL_DIR_VEC[this.dir];
    return { x: d.x * CORAL_SHOT_BEND, y: d.y * CORAL_SHOT_BEND };
  }

  /** 대왕문어는 제자리 */
  move(m: ThemeMon): boolean {
    return m.id === CORAL_BOSS;
  }

  /** 가시복어 팀장이 쓰러지면 독 장판 */
  killed(m: ThemeMon): void {
    if (m.id !== "ds_puffer_lead") return;
    const big = !!m.elite;
    this.puddles.push({ x: m.x, y: m.y, r: big ? 26 : 18, t: this.h.now(), life: POISON_MS, tickAt: 0, atk: m.st.atk });
    this.say("coral:poison");
    this.tip("poison");
  }

  // ── 매 프레임 ──

  update(now: number, dt: number): void {
    if (this.h.over()) {
      this.drawFx(now);
      return;
    }
    const p = this.h.player();
    this.stepCurrent(now);
    this.stepRoam(now, p);
    this.stepCollapse(now, p);
    this.stepWhirl(now, dt, p);
    switch (this.phase) {
      case "go": {
        const pt = CORAL_PTS[this.point];
        if (!this.guarded[this.point] && Math.hypot(p.x - pt.x, p.y - pt.y) < GUARD_R) {
          this.guarded[this.point] = true;
          this.spawnGroup(coralWaves(this.h.seed, this.point).guard, 0, pt);
        }
        if (inPoint(this.point, p.x, p.y) && !this.h.dead()) this.startHold(now);
        break;
      }
      case "hold":
        this.stepHold(now, dt, p);
        break;
      case "bossGo":
        if (inRect(CORAL_BOSS_ROOM, p.x, p.y, -8)) this.spawnBoss(now);
        break;
      case "boss":
        this.stepBoss(now);
        break;
      default:
        break;
    }
    this.stepFx(now, p);
    this.drawFx(now);
    this.drawPointer(now, p);
    this.stepBubble(now);
    if (++this.hudN % 8 === 0) this.emitHud();
  }

  // ── 거점 ──

  private startHold(now: number): void {
    this.phase = "hold";
    this.holdAt = now;
    this.prog = 0;
    this.outMs = 0;
    this.waveI = 0;
    this.nextWave = now + 1200;
    this.h.arena.setPoint(this.point, "active");
    this.say("coral:capStart");
    bridge.emit("deep:ui", { kind: "banner", text: `거점 ${CORAL_POINT_NAMES[this.point]} 점령 시작`, sub: `원 안에서 ${CORAL_HOLD_SEC}초 버티면 점령 · 원 밖 3초가 넘으면 줄어요` });
    this.tip("hold");
  }

  private stepHold(now: number, dt: number, p: Pt): void {
    const i = this.point;
    const inside = inPoint(i, p.x, p.y) && !this.h.dead();
    const monIn = this.h.mons().some((m) => m.alive && inPoint(i, m.x, m.y));
    const was = this.outMs;
    const before = this.prog;
    const r = coralHoldStep(this.prog, this.outMs, dt * 1000, inside, monIn);
    this.prog = r.prog;
    this.outMs = r.outMs;
    this.monOnly = !inside && monIn;
    if (was === 0 && this.outMs > 0) this.h.float(p.x, p.y - 30, "원 밖!", "#ffd27a");
    if (was <= CORAL_GRACE_SEC * 1000 && this.outMs > CORAL_GRACE_SEC * 1000) this.h.float(p.x, p.y - 30, this.monOnly ? "줄어드는 중 ×2" : "줄어드는 중", "#ff8a70");
    // 지키는 중 똑딱 (1초마다)
    if (inside && Math.floor(before) !== Math.floor(this.prog)) this.say("coral:capTick");
    // 파도 (사방에서 — 무리마다 다른 방향)
    if (now >= this.nextWave) {
      const alive = this.h.mons().filter((m) => m.alive).length;
      if (alive < MAX_ALIVE) {
        const plan = coralWaves(this.h.seed, i).waves;
        const w = plan[Math.min(this.waveI, plan.length - 1)];
        this.spawnGroup(w.ids, w.elites, null);
        this.waveI++;
        if (this.waveI === 1) bridge.emit("deep:ui", { kind: "banner", text: "몬스터가 사방에서 몰려와요!", sub: "원 안에서 버티세요" });
      }
      this.nextWave = now + CORAL_WAVE_GAP_MS;
    }
    if (this.prog >= CORAL_HOLD_SEC) this.capture(now);
  }

  private capture(now: number): void {
    this.floorMs.push(Math.round(now));
    this.held++;
    this.h.arena.setPoint(this.point, "done");
    this.say("coral:capDone");
    this.h.shake(140, 0.003);
    // 12/6 운영자 확정: 거점 하나마다 40P (판 끝 서버 정산과 같은 값 — lib/deep/coralRules coralPoints)
    const pt = this.h.player();
    this.h.float(pt.x, pt.y - 44, `+${CORAL_POINT_PER}P`, "#ffd84a");
    this.prog = 0;
    this.outMs = 0;
    this.monOnly = false;
    if (this.held >= CORAL_POINTS) {
      // 12/6 운영자: 거점을 다 잡으면 바로 대왕문어가 나오고, 화면 가장자리 화살표·작은 지도 점으로 자리를 알린다
      this.point = -1;
      this.spawnBoss(now);
      return;
    }
    const name = CORAL_POINT_NAMES[this.point];
    this.point++;
    this.phase = "go";
    this.h.arena.setPoint(this.point, "next");
    bridge.emit("deep:ui", { kind: "banner", text: `거점 ${name} 지켜 냄 · +${CORAL_POINT_PER}P`, sub: `남은 거점 ${CORAL_POINTS - this.held}곳 · 다음은 거점 ${CORAL_POINT_NAMES[this.point]}` });
  }

  /** 몬스터 무리 (at 없으면 내 둘레 사방 — 넷씩 다른 방향, 화면 밖). 세기는 그 거점의 야근 빌딩 층 */
  private spawnGroup(ids: readonly DcMonsterId[], elites: number, at: Pt | null): void {
    const p = this.h.player();
    const f = CORAL_EQ_FLOOR[Math.max(0, this.point)];
    let last: Pt | null = null;
    ids.forEach((id, k) => {
      // 무리(넷씩)마다 한 자리: 거점 둘레 또는 길로 7~13칸 떨어진 곳 (부를 때마다 방향이 돈다 — CoralArena.spawnAt)
      const base = at ? { x: at.x + Math.cos(k * 2.4) * 80, y: at.y + Math.sin(k * 2.4) * 60 } : k % 4 === 0 || !last ? (last = this.h.arena.spawnAt(p.x, p.y, 7, 13)) : last;
      this.h.scene.time.delayedCall(Math.floor(k / 4) * 240, () => {
        if (this.h.over() || this.phase === "done") return;
        const q = this.h.arena.place(base.x + (k % 4) * 7 - 10, base.y + ((k * 5) % 9) - 4, MONSTERS[id].size / 2);
        this.mk(id, q.x, q.y, false, f);
      });
    });
    for (let e = 0; e < elites; e++) {
      const q = at ?? this.h.arena.spawnAt(p.x, p.y, 7, 13);
      this.mk(CORAL_ELITE, q.x + e * 14, q.y, true, f);
    }
    this.h.sfx("tick");
  }

  /** 하나 내보내기 (세기를 야근 빌딩 f층으로 바꿔 낀다) */
  private mk(id: MonsterId, x: number, y: number, elite: boolean, f: number): CoralMon | null {
    const m = this.h.spawn(id, x, y, elite);
    if (!m) return null;
    const b = towerMonsterStats(id, f);
    // 12/6 몬스터 세기 배율 (lib/deep/power)
    m.st = deepScaleMon(elite ? { ...b, maxHp: Math.round(b.maxHp * ELITE.hp), atk: Math.round(b.atk * ELITE.atk), def: Math.round(b.def * ELITE.def), exp: Math.round(b.exp * ELITE.exp) } : b, this.h.mm);
    m.hp = m.st.maxHp;
    return m;
  }

  // ── 미로 어디서나 쉴 새 없이 (운영자 「몬스터가 쉴 새 없이」) ──

  private stepRoam(now: number, p: Pt): void {
    if (now < this.roamAt || this.phase === "done" || this.h.dead()) return;
    const boss = this.phase === "boss";
    this.roamAt = now + (boss ? ROAM_GAP_BOSS : ROAM_GAP);
    const alive = this.h.mons().filter((m) => m.alive).length;
    if (alive >= MAX_ALIVE) return;
    const i = Math.max(0, this.point < 0 ? 2 : this.point);
    const pool = CORAL_POOLS[i];
    // 12/6 운영자 「산호 미로 몬스터 수 −20%」: 무리 마릿수 × 0.8 (간격·자리는 그대로 — lib/deep/coralRules coralRoamN)
    const n = Math.min(MAX_ALIVE - alive, coralRoamN(ROAM_N[0] + Math.floor(Math.random() * (ROAM_N[1] - ROAM_N[0] + 1)), Math.random()));
    const at = this.h.arena.spawnAt(p.x, p.y, 6, 14);
    const f = CORAL_EQ_FLOOR[boss ? 3 : i];
    for (let k = 0; k < n; k++) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      const q = this.h.arena.place(at.x + (k % 2) * 8 - 4, at.y + Math.floor(k / 2) * 8 - 4, MONSTERS[id].size / 2);
      this.mk(id, q.x, q.y, k === 0 && Math.random() < ROAM_ELITE, f);
    }
  }

  // ── 물살 ──

  private stepCurrent(now: number): void {
    const per = CORAL_CURRENT_SEC * 1000;
    const n = Math.floor(now / per);
    const into = now - n * per;
    if (n > this.shiftN) {
      this.shiftN = n;
      this.dir = coralCurrent(this.h.seed, n);
      this.h.arena.setCurrent(this.dir);
      this.h.synth("deep:coral:curShift", deepSound("coral:curShift", { dir: CORAL_DIR_VEC[this.dir].x || CORAL_DIR_VEC[this.dir].y }), DEEP_SND_GAP);
      bridge.emit("deep:ui", { kind: "banner", text: `물살 바뀜 ${n}  ${CORAL_ARROW[this.dir]}`, sub: `${CORAL_TO[this.dir]}으로 흘러요 · 같은 쪽으로 가면 이동 +${CORAL_RIDE_PCT}%` });
      this.tip("current");
    }
    if (into >= per - CORAL_CURRENT_WARN_SEC * 1000 && this.warned !== n) {
      this.warned = n;
      this.say("coral:curWarn");
      const nx = coralCurrent(this.h.seed, n + 1);
      bridge.emit("deep:ui", { kind: "banner", text: `3초 뒤 물살이 바뀌어요 ${CORAL_ARROW[nx]}`, sub: `다음엔 ${CORAL_TO[nx]}으로 흘러요` });
    }
  }

  // ── 무너지는 통로 ──

  private stepCollapse(now: number, p: Pt): void {
    const c = this.collapse;
    if (!c) {
      if (now < this.collapseAt || this.phase === "boss") return;
      // 내 가까이(길로 3~16칸)지만 내가 서 있지 않은 돌아가는 길 하나 (막혀도 다른 길이 남는다)
      const ar = this.h.arena;
      const near = Array.from({ length: ar.loopCount }, (_, i) => i).filter((i) => {
        const b = ar.loopRect(i);
        const d = ar.flow.distAt((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
        return d >= 3 && d <= 16 && !inRect(b, p.x, p.y, 24);
      });
      if (!near.length && !ar.loopCount) return;
      const pool = near.length ? near : Array.from({ length: ar.loopCount }, (_, i) => i).filter((i) => !inRect(ar.loopRect(i), p.x, p.y, 24));
      const i = pool[Math.floor(Math.random() * pool.length)] ?? 0;
      this.collapse = { i, at: now, on: false };
      this.h.arena.warnCollapse(i, now);
      this.tip("collapse");
      this.h.sfx("warn", 0.4);
      return;
    }
    if (!c.on && now - c.at >= COLLAPSE_WARN) {
      c.on = true;
      this.h.arena.setCollapsed(c.i, true);
      this.say("coral:collapse");
      this.h.shake(220, 0.005);
      const b = this.h.arena.loopRect(c.i);
      if (inRect(b, p.x, p.y, 4)) {
        // 깔렸다: 밀려나며 피해
        const q = this.h.arena.place(p.x, p.y, 5);
        this.h.teleport(q.x, q.y);
        this.h.hit(this.atkNow(), 1.4);
        this.h.float(q.x, q.y - 30, "산호에 깔림!", "#ffb070");
      }
      for (const m of this.h.mons()) if (m.alive && inRect(b, m.x, m.y, 4)) Object.assign(m, this.h.arena.place(m.x, m.y, MONSTERS[m.id].size / 2));
    } else if (c.on && now - c.at >= COLLAPSE_WARN + COLLAPSE_HOLD) {
      this.h.arena.setCollapsed(c.i, false);
      this.collapse = null;
      this.collapseAt = now + COLLAPSE_GAP;
    }
  }

  // ── 소용돌이 ──

  private stepWhirl(now: number, dt: number, p: Pt): void {
    this.pull = { x: 0, y: 0 };
    if (this.h.dead()) return;
    const rest = this.h.arena.whirlRest;
    const whirls = this.h.arena.maze.whirls;
    for (let i = 0; i < whirls.length; i++) {
      if (now < rest[i]) continue;
      const w = whirls[i];
      const dx = w.x - p.x;
      const dy = (w.y - p.y) / 0.6;
      const d = Math.hypot(dx, dy);
      if (d > CORAL_WHIRL_PULL_R) continue;
      const k = WHIRL_PULL * (1 - d / CORAL_WHIRL_PULL_R) + 14;
      this.pull = { x: (dx / (d || 1)) * k, y: ((dy / (d || 1)) * k) * 0.6 };
      if (d <= CORAL_WHIRL_R && !this.h.rolling()) {
        this.suck = this.suck?.i === i ? { i, ms: this.suck.ms + dt * 1000 } : { i, ms: 0 };
        if (this.suck.ms >= WHIRL_SUCK_MS) this.fling(i, now, p);
      }
      return;
    }
    this.suck = null;
  }

  private fling(i: number, now: number, p: Pt): void {
    this.suck = null;
    this.h.arena.whirlRest[i] = now + WHIRL_REST;
    // 엉뚱한 곳: 지금 자리에서 먼 미로 통로 아무 데나 (막힌 곳 빼고)
    const lands = this.h.arena.maze.lands;
    const far = lands.filter((l) => Math.hypot(l.x - p.x, l.y - p.y) > 260 && this.h.arena.maze.walkable(l.x, l.y, 6));
    const to = far[Math.floor(Math.random() * far.length)] ?? this.h.arena.maze.nearestOpen(p.x, p.y);
    this.say("coral:whirl");
    this.h.stun(350);
    // 12/6 3차: 번쩍임은 은은하게 (예전 화면 전체 하늘색 100% → 30%, 화면이 갑자기 하얗게 밝아졌다)
    if (!this.h.reduced) softFlash(this.h.scene.cameras.main, 260, 120, 220, 255, 0.3);
    this.h.teleport(to.x, to.y);
    this.h.float(to.x, to.y - 30, "휘말림!", "#9af0ff");
    this.rings.push({ x: to.x, y: to.y - 4, t: now, dur: 500, r: 26 });
    this.tip("whirl");
  }

  // ── 대왕문어 ──

  private spawnBoss(now: number): void {
    if (this.bossHere) return;
    this.bossHere = true;
    this.phase = "boss";
    this.h.arena.setBossLight(true);
    // 무너진 통로는 다시 연다 (보스 판은 가운데 광장)
    if (this.collapse) {
      if (this.collapse.on) this.h.arena.setCollapsed(this.collapse.i, false);
      else this.h.arena.setCollapsed(this.collapse.i, false);
      this.collapse = null;
    }
    const b = this.h.spawn(CORAL_BOSS, CORAL_BOSS_AT.x, CORAL_BOSS_AT.y, false);
    if (!b) return;
    const st = towerMonsterStats(CORAL_BOSS, CORAL_EQ_FLOOR[3]);
    b.st = { ...deepScaleMon(st, this.h.mm), maxHp: deepBossHp(coralBossHp(), st.def, this.h.mm), speed: 0 };
    b.hp = b.st.maxHp;
    b.x = CORAL_BOSS_AT.x;
    b.y = CORAL_BOSS_AT.y;
    this.boss = b;
    this.nextPat = now + 2800;
    this.patI = 0;
    this.say("octo:appear");
    this.talk("누가 내 물살을 건드렸지?", null, 2.6);
    bridge.emit("deep:ui", { kind: "banner", text: "대왕문어가 나타났어요", sub: "화살표를 따라 가운데 큰 방으로 — 먹물 · 촉수 휩쓸기 · 촉수 8개 내려찍기", hot: true });
    this.h.shake(320, 0.006);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      this.mk(CORAL_POOLS[2][k % 5], CORAL_BOSS_AT.x + Math.cos(a) * 110, CORAL_BOSS_AT.y + 40 + Math.sin(a) * 60, false, CORAL_EQ_FLOOR[3]);
    }
  }

  private atkNow(): number {
    return this.boss?.st.atk ?? Math.round(towerMonsterStats(CORAL_BOSS, CORAL_EQ_FLOOR[Math.max(0, Math.min(3, this.point < 0 ? 3 : this.point))]).atk * this.h.mm);
  }

  private stepBoss(now: number): void {
    const b = this.boss;
    if (!b) return;
    if (!b.alive) {
      this.bossDown(now);
      return;
    }
    // 제자리 (밀려도 돌아온다)
    b.x = CORAL_BOSS_AT.x;
    b.y = CORAL_BOSS_AT.y;
    b.kbx = 0;
    b.kby = 0;
    b.sprite.setScale(OCTO_SCALE);
    // 분노: 붉게 달아오른다 (시안 「체력 30%」)
    if (this.rage) b.sprite.setTint(0xff6a5a);
    this.rageGlow.setVisible(this.rage).setPosition(b.x, b.y - 30).setScale(2.6 + 0.2 * Math.sin(now / 200)).setAlpha(0.35);
    if (this.h.dead()) return;
    // 내가 대왕문어 방에 들어오기 전에는 패턴을 쓰지 않는다 (먼 데서 내려찍기가 따라오지 않게)
    const me = this.h.player();
    if (!inRect(CORAL_BOSS_ROOM, me.x, me.y, -4)) {
      this.nextPat = Math.max(this.nextPat, now + 1500);
      return;
    }
    if (!this.rage && b.hp / b.st.maxHp <= CORAL_RAGE_AT) {
      this.rage = true;
      this.cast("oc_rage", now);
      this.nextPat = now + 2600;
      return;
    }
    if (now < this.nextPat) return;
    const id = PATS[this.patI % PATS.length];
    this.patI++;
    this.nextPat = now + (this.rage ? PAT_GAP_RAGE : PAT_GAP);
    this.cast(id, now);
  }

  private bossDown(now: number): void {
    if (this.phase === "done") return;
    this.phase = "done";
    this.bossMs = Math.round(now);
    this.h.arena.setBossLight(false);
    this.clearFx();
    this.bubbleOff();
    this.inkUntil = 0;
    this.rageGlow.setVisible(false);
    this.say("coral:clear");
    bridge.emit("deep:ui", { kind: "banner", text: `산호 미로를 다 깼어요! · +${CORAL_BOSS_POINTS}P`, sub: "물살이 잔잔해졌어요" });
    this.emitHud();
    this.h.victory();
  }

  /** 패턴 하나 (보스 판정은 stepFx) */
  cast(id: CoralPatId, now: number): void {
    const b = this.boss;
    if (!b) return;
    const info = CORAL_PATS[id];
    this.talk(info.line, `${info.n} ${info.name}!`, 2.0);
    this.firstSeen(id, info.name, info.how);
    const atk = b.st.atk;
    const p = this.h.player();
    switch (id) {
      case "oc_ink": {
        this.say("octo-ink:cast");
        this.h.scene.time.delayedCall(650, () => {
          if (!this.alive()) return;
          this.say("octo-ink:hit");
          this.inkUntil = this.h.now() + INK_MS;
          this.h.shake(160, 0.004);
          // 먹물 구름 (보스에서 퍼진다)
          for (let k = 0; k < (this.h.reduced ? 5 : 12); k++) {
            const a = (k / 12) * Math.PI * 2 + Math.random() * 0.4;
            const img = this.h.scene.add.image(b.x, b.y - 30, CORAL_TEX.ink).setDepth(1e5 + 35).setAlpha(0.9);
            this.inkBlobs.push({ img, x: b.x, y: b.y - 30, vx: Math.cos(a) * (60 + Math.random() * 60), vy: Math.sin(a) * (40 + Math.random() * 40), s: 0.6 + Math.random() * 0.8 });
          }
          // 그동안 백상아리 인턴 떼가 몰려온다
          const q = this.h.player();
          for (let k = 0; k < 4; k++) {
            const at = this.h.arena.spawnAt(q.x, q.y, 5, 9);
            this.mk("ds_shark_intern", at.x + k * 6, at.y, false, CORAL_EQ_FLOOR[3]);
          }
        });
        break;
      }
      case "oc_sweep": {
        // 물살 방향을 따라 가로지르는 띠 둘 (내 줄 + 옆 줄)
        this.say("octo-sweep:cast");
        const d = this.dir;
        const v = CORAL_DIR_VEC[d];
        const mid = CORAL_BOSS_ROOM;
        const lat = v.x !== 0 ? p.y : p.x;
        const side = Math.random() < 0.5 ? -1 : 1;
        for (const off of [0, side * 62]) {
          const c = lat + off;
          if (v.x !== 0) this.warns.push({ kind: "band", x0: mid.x0 - 40, y0: c, x1: mid.x1 + 40, y1: c, w: 34, t: now, warn: 1200, atk, done: false, dir: d });
          else this.warns.push({ kind: "band", x0: c, y0: mid.y0 - 40, x1: c, y1: mid.y1 + 40, w: 34, t: now, warn: 1200, atk, done: false, dir: d });
        }
        this.h.sfx("warn", 0.6);
        break;
      }
      case "oc_slam8": {
        this.say("octo-slam8:cast");
        const gap = this.rage ? 170 : 280;
        for (let k = 0; k < 8; k++)
          this.h.scene.time.delayedCall(k * gap, () => {
            if (!this.alive()) return;
            const q = this.h.player();
            // 첫 원은 내 자리, 뒤로 갈수록 둘레로 퍼진다 (이미 찍은 자리가 안전한 곳)
            const j = k === 0 ? 0 : 16 + k * 5;
            const x = Phaser.Math.Clamp(q.x + (Math.random() - 0.5) * j * 2, 20, CORAL_W - 20);
            const y = Phaser.Math.Clamp(q.y + (Math.random() - 0.5) * j, 20, CORAL_H - 20);
            this.warns.push({ kind: "slam", x, y, r: 22, t: this.h.now(), warn: 720, atk, done: false });
          });
        break;
      }
      case "oc_rage": {
        this.say("octo:appear");
        bridge.emit("deep:ui", { kind: "banner", text: "분노: 부하 소환 + 내려찍기가 빨라져요", sub: "해류의 주인 대왕문어 체력 30%", hot: true });
        this.h.shake(260, 0.006);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const at = this.h.arena.place(b.x + Math.cos(a) * 90, b.y + 50 + Math.sin(a) * 50, 8);
          const m = this.mk(k % 2 ? "ds_shark_intern" : "ds_coral_sprite", at.x, at.y, false, CORAL_EQ_FLOOR[3]);
          if (m) m.minion = true;
        }
        break;
      }
    }
  }

  private alive(): boolean {
    return !!this.boss?.alive && !this.h.dead() && this.phase === "boss" && !this.h.over();
  }

  private firstSeen(id: string, name: string, how: string): void {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    try {
      localStorage.setItem(SEEN_KEY(this.h.acct), JSON.stringify([...this.seen]));
    } catch {
      // 저장 못 해도 이번 판은 한 번만
    }
    bridge.emit("deep:ui", { kind: "caption", name, how });
  }
  private tip(id: CoralTipId): void {
    const t = CORAL_TIPS[id];
    this.firstSeen(`coral_${id}`, t.name, t.how);
  }

  private say(ev: DeepSoundEv, o: DeepOpt = {}): void {
    this.h.synth(`deep:${ev}`, deepSound(ev, o), DEEP_GAP[ev] ?? DEEP_SND_GAP);
  }

  // ── 말풍선 (회장님 판과 같은 그림) ──

  private talk(line: string, tag: string | null, sec: number): void {
    this.bubbleOff();
    const sc = this.h.scene;
    const img = sc.add.image(0, 0, bubbleTex(sc, `deep-${line}`, line)).setOrigin(0.5, 1).setDepth(1e6 + 50);
    const t = tag ? sc.add.image(0, 0, labelTex(sc, `deep-tag-${tag}`, tag, { px: 12, color: "#fff3c4", bg: "#7a1e3a", border: "#ffd34a" })).setOrigin(0.5, 1).setDepth(1e6 + 51) : null;
    this.bubble = { img, tag: t, until: this.h.now() + sec * 1000 };
    this.stepBubble(this.h.now());
  }
  private bubbleOff(): void {
    this.bubble?.img.destroy();
    this.bubble?.tag?.destroy();
    this.bubble = null;
  }
  private stepBubble(now: number): void {
    const bb = this.bubble;
    if (!bb) return;
    const b = this.boss;
    if (now >= bb.until || !b || !b.alive) return this.bubbleOff();
    const z = this.h.zoom();
    const sc = 1 / z;
    // 대왕문어 머리 위가 화면 밖이면 화면 위 끝에 붙여 보인다 (말풍선이 잘리지 않게)
    const tall = (bb.img.height + (bb.tag ? bb.tag.height + 2 : 0)) * sc;
    // 폰은 위 HUD(판 이름·남은 시간) 밑으로
    const cam = this.h.scene.cameras.main;
    const pad = cam.width <= 560 || cam.height <= 520 ? 64 : 8;
    const top = Math.max(b.y - MONSTERS[b.id].size * (b.id === CORAL_BOSS ? OCTO_SCALE : 1) - 4, cam.worldView.y + tall + pad * sc);
    if (bb.tag) {
      bb.tag.setScale(sc).setPosition(b.x, top);
      bb.img.setScale(sc).setPosition(b.x, top - bb.tag.height * sc - 2 * sc);
    } else bb.img.setScale(sc).setPosition(b.x, top);
    const a = Math.min(1, (bb.until - now) / 250);
    bb.img.setAlpha(a);
    bb.tag?.setAlpha(a);
  }

  // ── 패턴 판정 ──

  private stepFx(now: number, p: Pt): void {
    const roll = this.h.rolling();
    for (const w of this.warns) {
      if (w.done || now - w.t < w.warn) continue;
      w.done = true;
      if (w.kind === "band") {
        const v = CORAL_DIR_VEC[w.dir];
        const off = v.x !== 0 ? Math.abs(p.y - 6 - w.y0) : Math.abs(p.x - w.x0);
        const along = v.x !== 0 ? p.x >= Math.min(w.x0, w.x1) && p.x <= Math.max(w.x0, w.x1) : p.y >= Math.min(w.y0, w.y1) && p.y <= Math.max(w.y0, w.y1);
        if (off <= w.w / 2 && along && !roll && !this.h.dead()) {
          if (this.h.hit(w.atk, 2.0)) {
            // 물살 쪽으로 휩쓸려 간다
            const q = this.h.arena.place(p.x + v.x * 46, p.y + v.y * 46, 5);
            this.h.teleport(q.x, q.y);
          }
        }
        this.say("octo-sweep:hit");
        this.h.shake(140, 0.004);
      } else {
        if (Math.hypot(p.x - w.x, (p.y - 4 - w.y) / 0.7) <= w.r && !roll && !this.h.dead()) this.h.hit(w.atk, 1.6);
        this.rings.push({ x: w.x, y: w.y, t: now, dur: 420, r: w.r + 8 });
        this.say("octo-slam8:hit");
        this.h.shake(70, 0.003);
      }
    }
    this.warns = this.warns.filter((w) => !w.done || now - w.t < w.warn + (w.kind === "band" ? 520 : 300));
    this.rings = this.rings.filter((r) => now - r.t < r.dur);
    for (const u of this.puddles) {
      if (Math.hypot((p.x - u.x) / u.r, (p.y - u.y) / (u.r * 0.6)) > 1 || this.h.dead()) continue;
      if (now >= u.tickAt) {
        u.tickAt = now + 600;
        this.h.hit(u.atk, 0.45);
        this.h.float(p.x, p.y - 28, "독!", "#b8ff6a");
      }
    }
    this.puddles = this.puddles.filter((u) => now - u.t < u.life);
  }

  private drawFx(now: number): void {
    const g = this.g.clear();
    const tg = this.tg.clear();
    const t = now / 1000;
    // 독 장판
    for (const u of this.puddles) {
      const k = now - u.t;
      const fade = Math.min(1, (u.life - k) / 700, k / 200);
      g.fillStyle(0x6ad040, 0.36 * fade);
      g.fillEllipse(u.x, u.y, u.r * 2, u.r * 1.2);
      g.fillStyle(0xb8ff6a, 0.28 * fade);
      for (let j = 0; j < 5; j++) g.fillCircle(u.x + Math.cos(j * 1.3 + t) * u.r * 0.6, u.y + Math.sin(j * 1.7 + t * 1.3) * u.r * 0.35, 2 + (j % 2));
      g.lineStyle(1, 0xd8ff8a, 0.6 * fade);
      g.strokeEllipse(u.x, u.y, u.r * 2, u.r * 1.2);
    }
    // 지금 거점 둘레 게이지 (원 테두리 — 채운 만큼 시계 방향, 줄어드는 중이면 붉게)
    if (this.phase === "hold" || this.phase === "go") {
      const pt = CORAL_PTS[this.point];
      const rx = 46;
      const ry = 30;
      g.lineStyle(5, 0x0a1a24, 0.55);
      g.strokeEllipse(pt.x, pt.y, rx * 2, ry * 2);
      const k = this.prog / CORAL_HOLD_SEC;
      if (k > 0) {
        const decaying = this.outMs > CORAL_GRACE_SEC * 1000;
        g.lineStyle(3, decaying ? 0xff6a4a : this.outMs > 0 ? 0xffd27a : 0x48e0f0, 1);
        g.beginPath();
        const n = Math.max(2, Math.ceil(64 * k));
        for (let s = 0; s <= n; s++) {
          const a = -Math.PI / 2 + (s / n) * k * Math.PI * 2;
          const x = pt.x + Math.cos(a) * rx;
          const y = pt.y + Math.sin(a) * ry;
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
    }
    // 갈 곳 화살표 (내 발밑 둘레 — 미로 길을 따라)
    // 경고 (띠·원)
    for (const w of this.warns) {
      const k = Math.min(1, (now - w.t) / w.warn);
      if (w.kind === "band") {
        const v = CORAL_DIR_VEC[w.dir];
        const hw = w.w / 2;
        if (!w.done) {
          const a = 0.18 + 0.22 * k;
          tg.fillStyle(0xe8402a, a);
          if (v.x !== 0) tg.fillRect(w.x0, w.y0 - hw, w.x1 - w.x0, w.w);
          else tg.fillRect(w.x0 - hw, w.y0, w.w, w.y1 - w.y0);
          tg.lineStyle(1, 0xff8a6a, 0.9);
          if (v.x !== 0) tg.strokeRect(w.x0, w.y0 - hw, w.x1 - w.x0, w.w);
          else tg.strokeRect(w.x0 - hw, w.y0, w.w, w.y1 - w.y0);
          // 물살 화살표 (띠 안)
          tg.fillStyle(0xffe0d0, 0.85);
          const L = v.x !== 0 ? w.x1 - w.x0 : w.y1 - w.y0;
          for (let s = 0; s < L; s += 28) {
            const off = (s + (now / 8) % 28) % L;
            const cx = v.x !== 0 ? (v.x > 0 ? w.x0 + off : w.x1 - off) : w.x0;
            const cy = v.x !== 0 ? w.y0 : v.y > 0 ? w.y0 + off : w.y1 - off;
            tg.fillTriangle(cx + v.x * 5, cy + v.y * 5, cx - v.y * 4 - v.x * 3, cy + v.x * 4 - v.y * 3, cx + v.y * 4 - v.x * 3, cy - v.x * 4 - v.y * 3);
          }
        } else if (this.boss) {
          // 휩쓰는 촉수 (위쪽 끝에서 아래쪽 끝으로)
          const e = Math.min(1, (now - w.t - w.warn) / 380);
          const sx = v.x > 0 ? w.x0 : v.x < 0 ? w.x1 : w.x0;
          const sy = v.y > 0 ? w.y0 : v.y < 0 ? w.y1 : w.y0;
          const ex = v.x !== 0 ? sx + (w.x1 - w.x0) * v.x * e : sx;
          const ey = v.y !== 0 ? sy + (w.y1 - w.y0) * v.y * e : sy;
          this.tentacle(tg, this.boss.x + v.x * 20, this.boss.y - 14, ex, ey, 9, 1 - Math.max(0, (now - w.t - w.warn - 300) / 220));
        }
      } else {
        if (!w.done) {
          tg.fillStyle(0xe8402a, 0.15 + 0.3 * k);
          tg.fillEllipse(w.x, w.y, w.r * 2 * (0.4 + 0.6 * k), w.r * 1.4 * (0.4 + 0.6 * k));
          tg.lineStyle(1.5, 0xff6a4a, 0.95);
          tg.strokeEllipse(w.x, w.y, w.r * 2, w.r * 1.4);
          // 위에서 내려오는 촉수 끝 (그림자처럼)
          if (this.boss && k > 0.55) this.tentacle(tg, this.boss.x, this.boss.y - 18, w.x, w.y - 30 * (1 - k), 7, (k - 0.55) / 0.45);
        } else if (this.boss) {
          const e = 1 - Math.min(1, (now - w.t - w.warn) / 300);
          this.tentacle(tg, this.boss.x, this.boss.y - 18, w.x, w.y, 8, e);
        }
      }
    }
    for (const r of this.rings) {
      const k = (now - r.t) / r.dur;
      tg.lineStyle(4, 0xffd8a0, 0.7 * (1 - k));
      tg.strokeEllipse(r.x, r.y, r.r * 2 * (0.6 + 0.6 * k), r.r * 1.3 * (0.6 + 0.6 * k));
      tg.lineStyle(1.5, 0xffffff, 0.9 * (1 - k));
      tg.strokeEllipse(r.x, r.y, r.r * 2 * (0.5 + 0.6 * k), r.r * 1.3 * (0.5 + 0.6 * k));
    }
    // 대왕문어 촉수 (가만히 일렁이는 여덟 개)
    const b = this.boss;
    if (b && b.alive) {
      for (let k = 0; k < 8; k++) {
        const side = k < 4 ? -1 : 1;
        const j = k % 4;
        const sw = Math.sin(t * 1.6 + k) * 10;
        const ex = b.x + side * (56 + j * 22) + sw;
        const ey = b.y + 10 + j * 12 + Math.cos(t * 1.3 + k) * 7;
        this.tentacle(g, b.x + side * (14 + j * 8), b.y - 16, ex, ey, 10, 1, side * (20 + j * 5));
      }
    }
    // 먹물 (내 주변만 보인다)
    const ink = now < this.inkUntil;
    const cam = this.h.scene.cameras.main;
    const p = this.h.player();
    if (ink) {
      const fadeIn = Math.min(1, (INK_MS - (this.inkUntil - now)) / 300);
      const fadeOut = Math.min(1, (this.inkUntil - now) / 500);
      this.dark.setVisible(true).setPosition(p.x, p.y - 8).setAlpha(0.94 * Math.min(fadeIn, fadeOut));
    } else this.dark.setVisible(false);
    for (const ib of this.inkBlobs) {
      ib.x += ib.vx * 0.016;
      ib.y += ib.vy * 0.016;
      ib.vx *= 0.97;
      ib.vy *= 0.97;
      ib.img.setPosition(ib.x, ib.y).setScale(ib.s).setAlpha(ink ? 0.75 : Math.max(0, ib.img.alpha - 0.03));
    }
    this.inkBlobs = this.inkBlobs.filter((ib) => {
      if (!ink && ib.img.alpha <= 0.02) {
        ib.img.destroy();
        return false;
      }
      return true;
    });
    // 물살 위쪽 화면 가장자리 화살표 (흐르는 쪽을 가리킨다 — 바뀐 뒤 4초·지키는 동안, 바뀌기 3초 전엔 노랗게 깜빡)
    const per = CORAL_CURRENT_SEC * 1000;
    const into = now % per;
    const warn = into >= per - CORAL_CURRENT_WARN_SEC * 1000;
    // 판 위 화살표는 늘 지금 밀리는 쪽 (12/6 3차: 예전엔 경고 3초 동안 다음 방향을 가리켜 물살 줄기·실제 밀림과 거꾸로 보였다 — 다음 방향은 띠·판이 글로 알린다)
    const v = CORAL_DIR_VEC[this.dir];
    const wv = cam.worldView;
    const z = this.h.zoom();
    const showChev = !this.h.over() && (warn ? Math.floor(now / 250) % 2 === 0 : into < 4000 || this.phase === "hold");
    // 화면 위·아래 HUD(PC 오른쪽 위 산호 미로 판·아래 스킬 칸 · 폰 위 칩·아래 스킬 칸)를 비켜서 (화면 px)
    const portrait = cam.width <= 560;
    const low = cam.height <= 520;
    const padT = (portrait ? 110 : low ? 70 : 64) / z;
    const padB = (portrait ? 230 : low ? 120 : 90) / z;
    this.chev.forEach((c, i) => {
      const u = 0.18 + i * 0.16;
      const m = 14 / z + 6;
      const x = v.x > 0 ? wv.x + m : v.x < 0 ? wv.right - m : wv.x + wv.width * u;
      const y = v.y > 0 ? wv.y + padT : v.y < 0 ? wv.bottom - padB : wv.y + padT + (wv.height - padT - padB) * (0.15 + i * 0.233);
      c.setVisible(showChev)
        .setPosition(x + v.x * Math.sin(now / 180) * 2, y + v.y * Math.sin(now / 180) * 2)
        .setRotation(Math.atan2(v.y, v.x))
        .setAlpha(warn ? 0.95 : 0.7)
        .setTint(warn ? 0xffd84a : 0xffffff);
    });
  }

  /**
   * 12/6 운영자: 갈 곳 방향 화살표 (길 찾기는 미로대로 — 곧은 방향만).
   *  - 다음 거점: 내 둘레에 작은 금빛 화살표 (원 안에 있으면 숨김)
   *  - 대왕문어: 내 둘레 분홍 화살표 + 화면 밖이면 화면 가장자리에 큰 화살표 (방에 들어오면 숨김)
   */
  private drawPointer(now: number, p: Pt): void {
    const g = this.ag.clear();
    if (this.h.dead() || this.h.over()) return;
    let to: Pt | null = null;
    let boss = false;
    if ((this.phase === "go" || (this.phase === "hold" && this.outMs > 0)) && this.point >= 0) to = CORAL_PTS[this.point];
    else if ((this.phase === "boss" || this.phase === "bossGo") && this.boss?.alive && !inRect(CORAL_BOSS_ROOM, p.x, p.y, -4)) {
      to = { x: this.boss.x, y: this.boss.y - 30 };
      boss = true;
    }
    if (!to) return;
    const dx = to.x - p.x;
    const dy = to.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 70) return;
    const ux = dx / d;
    const uy = dy / d;
    const col = boss ? 0xff5aa8 : 0xffe070;
    const tri = (cx: number, cy: number, s: number, a: number) => {
      g.fillStyle(col, a);
      g.fillTriangle(cx + ux * s, cy + uy * s, cx - uy * s * 0.7 - ux * s * 0.4, cy + ux * s * 0.7 - uy * s * 0.4, cx + uy * s * 0.7 - ux * s * 0.4, cy - ux * s * 0.7 - uy * s * 0.4);
      g.lineStyle(1, 0x141218, a);
      g.strokeTriangle(cx + ux * s, cy + uy * s, cx - uy * s * 0.7 - ux * s * 0.4, cy + ux * s * 0.7 - uy * s * 0.4, cx + uy * s * 0.7 - ux * s * 0.4, cy - ux * s * 0.7 - uy * s * 0.4);
    };
    const r = 22 + Math.sin(now / 170) * 1.5;
    tri(p.x + ux * r, p.y - 6 + uy * r * 0.85, boss ? 5 : 4, 0.95);
    if (!boss) return;
    // 화면 가장자리 (대왕문어가 화면 밖일 때)
    const v = this.h.scene.cameras.main.worldView;
    const z = this.h.zoom();
    const m = 26 / z;
    if (to.x > v.x + m && to.x < v.right - m && to.y > v.y + m && to.y < v.bottom - m) return;
    const cx = (v.x + v.right) / 2;
    const cy = (v.y + v.bottom) / 2;
    const tx = ux > 0 ? (v.right - m - cx) / ux : ux < 0 ? (v.x + m - cx) / ux : Infinity;
    const ty = uy > 0 ? (v.bottom - m - cy) / uy : uy < 0 ? (v.y + m - cy) / uy : Infinity;
    const t = Math.min(tx, ty);
    const pulse = 0.75 + 0.25 * Math.sin(now / 120);
    tri(cx + ux * t, cy + uy * t, 10 / z * 2.2, pulse);
  }

  /** 촉수 한 가닥 (굵기 w에서 끝으로 가늘게, 흰 빨판 점) */
  private tentacle(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, w: number, a: number, bend = 0): void {
    if (a <= 0) return;
    const n = 14;
    const nx = -(y1 - y0);
    const ny = x1 - x0;
    const L = Math.hypot(nx, ny) || 1;
    const bx = (nx / L) * bend;
    const by = (ny / L) * bend;
    let px = x0;
    let py = y0;
    const col = this.rage ? 0xd83a4a : 0xc8387a;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const s = Math.sin(u * Math.PI);
      const x = x0 + (x1 - x0) * u + bx * s;
      const y = y0 + (y1 - y0) * u + by * s;
      g.lineStyle(Math.max(1.5, w * (1 - u * 0.75)), col, a);
      g.lineBetween(px, py, x, y);
      if (i % 2 === 0 && i < n) {
        g.fillStyle(0xffe0ee, a * 0.95);
        g.fillCircle(x, y, Math.max(0.8, w * 0.22 * (1 - u * 0.6)));
      }
      px = x;
      py = y;
    }
  }

  private clearFx(): void {
    this.warns = [];
    this.rings = [];
    this.puddles = [];
    for (const ib of this.inkBlobs) ib.img.destroy();
    this.inkBlobs = [];
  }

  private emitHud(): void {
    const now = this.h.now();
    const per = CORAL_CURRENT_SEC * 1000;
    const n = Math.floor(now / per);
    const p = this.h.player();
    const hud: CoralHud = {
      leftMs: this.h.leftMs(),
      held: this.held,
      phase: this.phase,
      point: this.point,
      prog: this.prog,
      outMs: this.outMs,
      monOnly: this.monOnly,
      dir: this.dir,
      nextMs: (n + 1) * per - now,
      warn: now - n * per >= per - CORAL_CURRENT_WARN_SEC * 1000,
      next: coralCurrent(this.h.seed, n + 1),
      shifts: this.shiftN,
      kills: this.h.kills(),
      goal: this.goal,
      me: [p.x / CORAL_W, p.y / CORAL_H],
      collapsed: this.collapse?.on ? this.collapse.i : -1,
      inkMs: Math.max(0, this.inkUntil - now),
    };
    bridge.emit("deep:coral", hud);
  }

  destroy(): void {
    this.clearFx();
    this.bubbleOff();
    this.g.destroy();
    this.tg.destroy();
    this.dark.destroy();
    this.rageGlow.destroy();
    this.ag.destroy();
    for (const c of this.chev) c.destroy();
  }
}

/** 먹물 가림막 (가운데만 뚫린 큰 검보라 판 — 내 자리를 따라다닌다) */
function darkTex(scene: Phaser.Scene): string {
  const key = "deep-coral-dark";
  if (scene.textures.exists(key)) return key;
  const S = 1100;
  const cv = document.createElement("canvas");
  cv.width = S;
  cv.height = S;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(S / 2, S / 2, 34, S / 2, S / 2, 92);
  g.addColorStop(0, "rgba(10,4,18,0)");
  g.addColorStop(0.55, "rgba(10,4,18,0.55)");
  g.addColorStop(1, "rgba(10,4,18,1)");
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  scene.textures.addCanvas(key, cv);
  return key;
}

/** 은은한 번쩍임 (카메라 flash를 alpha만 낮춰서 — 끝나면 다른 번쩍임을 위해 1로 되돌린다) */
function softFlash(cam: Phaser.Cameras.Scene2D.Camera, ms: number, r: number, g: number, b: number, a: number): void {
  const fe = cam.flashEffect;
  if (fe.isRunning) return;
  fe.alpha = a;
  cam.flash(ms, r, g, b);
  cam.once(Phaser.Cameras.Scene2D.Events.FLASH_COMPLETE, () => {
    fe.alpha = 1;
  });
}
