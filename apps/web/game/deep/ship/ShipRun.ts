import * as Phaser from "phaser";
import { bridge } from "../../bridge";
import { bubbleTex, labelTex } from "../../chairman/art";
import { MONSTERS, type MonsterId } from "@/lib/rpg/catalog";
import {
  BUJANG_DRINK_AT,
  BUJANG_DRUNK_MS,
  BUJANG_STUN_MS,
  SHIP_BOSS_ESCORT,
  SHIP_BOSSES,
  SHIP_ELITE,
  SHIP_FLOOD_SEC,
  SHIP_FLOOD_SLOW,
  SHIP_FLOOR_NAMES,
  SHIP_FLOORS,
  SHIP_O2_DMG,
  SHIP_PATS,
  SHIP_POOL,
  SHIP_VALVE_MS,
  SHIP_VAULT_PEARLS,
  SHIP_EQ_FLOOR,
  shipBossHp,
  shipWaves,
  type ShipPatId,
} from "@/lib/deep/rules";
import { deepSound, type DeepSoundEv } from "../deepSound";
import { drawPointer } from "../pointer";
import type { Layer } from "../../rpg/skillSound";
import type { RpgSound } from "../../rpg/sfx";
import type { ShipArena } from "./ShipArena";
import { SHIP_DOOR, SHIP_GIMMICKS, SHIP_H, SHIP_JET_HALF, SHIP_JET_LEN, SHIP_TEX, SHIP_TOP, SHIP_W, SHIP_ZAP_R } from "./shipArt";
import { towerMonsterStats } from "@/lib/rpg/tower";
import { deepBossHp } from "@/lib/deep/power";

// 12/5 침몰한 회사 유람선 판 진행 (HuntScene 안에서 돈다 — 내 캐릭터·스킬·물약·낙법·자동 스킬은 사냥 그대로).
// 층마다: 들어서기 → 몬스터 떼 둘(둘째에 금테 정예) → 층 보스(+호위) → 밸브(위에 서 있으면 2초) → 물 빠짐 → 위 벽 문이 열림 → 들어가면 다음 층.
// 층에 들어선 뒤 2분(SHIP_FLOOD_SEC — 12/6 3분 → 2분)이면 물이 가득 찬다: 이동 −50%·산소 피해 (밸브를 돌리면 빠진다). 3층 보스를 쓰러뜨리면 판 끝(다 깸).
// 보스 패턴은 판교 회장님 판처럼: 말풍선에 대사 + 패턴 이름표, 그 패턴을 처음 볼 때만 「이름 + 피하는 법」 상자(deep:ui caption — 계정마다 기억).

type Pt = { x: number; y: number };
/** HuntScene Mon 중 여기서 쓰는 것 */
export type ShipMon = { id: MonsterId; x: number; y: number; hp: number; st: { maxHp: number; atk: number; speed: number }; alive: boolean; minion?: boolean; noBar?: boolean; stunUntil: number; pats: unknown[]; sprite: Phaser.GameObjects.Sprite };

export type ShipHost = {
  readonly scene: Phaser.Scene;
  readonly arena: ShipArena;
  readonly reduced: boolean;
  readonly acct: string;
  readonly seed: number;
  /** 최대 초당 피해 (층 보스 체력 — 서버와 같은 값) */
  readonly dm: number;
  /** 12/6 몬스터 세기 배율 (판 시작 응답 — 떼는 씬 spawn이 이미 곱해 내고, 층 보스 체력·함정은 여기서. lib/deep/power) */
  readonly mm: number;
  /** 게임 시간 ms (멈춤·히트스톱 뺀 판 시간) */
  now(): number;
  player(): Pt;
  rolling(): boolean;
  /** 패턴 피해 (공격력 × 배수 — 방어·낙법·무적은 씬이 본다). 맞으면 true */
  hit(atk: number, mult: number): boolean;
  /** 산소 피해 (최대 HP 비율 — 낙법·무적 없이) */
  drain(pct: number): void;
  dead(): boolean;
  spawn(id: MonsterId, x: number, y: number, elite: boolean): ShipMon | null;
  mons(): readonly ShipMon[];
  float(x: number, y: number, text: string, color: string): void;
  sfx(name: RpgSound, gain?: number): void;
  synth(key: string, layers: Layer[], gapMs: number): void;
  shake(ms: number, k: number): void;
  /** 기절 (이동·공격 막힘) */
  stun(ms: number): void;
  teleport(x: number, y: number): void;
  /** 남은 몬스터를 처치 없이 치운다 (층을 내려갈 때) */
  clearMobs(): void;
  /** 「성과급 보관실」 상자: 체력·SP를 다 채운다 */
  refill(): void;
  zoom(): number;
  /** 3층 보스를 쓰러뜨렸다 → 판 끝 (다 깸) */
  victory(): void;
};

type Phase = "enter" | "w1" | "w2" | "boss" | "valve" | "drain" | "door" | "move" | "done";
type Warn = { kind: "circle"; x: number; y: number; r: number; t: number; warn: number; atk: number; mult: number; done: boolean } | { kind: "cone"; x: number; y: number; a: number; arc: number; range: number; t: number; warn: number; atk: number; mult: number; stun: number; done: boolean } | { kind: "line"; x0: number; y0: number; x1: number; y1: number; w: number; t: number; warn: number; done: boolean };
type Ring = { x: number; y: number; r0: number; r1: number; t: number; dur: number; th: number; atk: number; mult: number; hit: boolean };
type Shot = { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; atk: number; mult: number; spin: number };
type Trap = { x: number; state: "idle" | "warn" | "on"; at: number; next: number; tick: number };
type Puddle = { x: number; y: number; r: number; t: number; life: number; kind: "drunk" | "spill"; warn: number; tickAt: number; atk: number };

const SEEN_KEY = (acct: string) => `tomb.deep.seen.${acct}`;
/** 층 웨이브 둘째는 첫 떼가 이만큼 남으면 (또는 22초 뒤) */
const W2_LEFT = 5;
const W2_MAX_MS = 22_000;
/** 층 들어서고 몬스터가 나오기까지 */
const ENTER_MS = 1800;
/** 물 빠지는 연출 */
const DRAIN_MS = 1500;
/** 밸브 판정 반지름 */
const VALVE_R = 16;
/** 보스 패턴 간격 */
const PAT_GAP_MS = [5200, 4800, 4200] as const;
const BUJANG_PATS: readonly ShipPatId[] = ["bj_toast", "bj_round2", "bj_mic"];
const NUM = ["①", "②", "③", "④"];

export class ShipRun {
  floor = 0;
  /** 깬 층 수 · 층마다 깬 시각 (판 시간 ms) */
  cleared = 0;
  readonly floorMs: number[] = [];
  /** 연 「성과급 보관실」 층 (판 끝 보고 — 서버가 깬 층·사원증 유령 처치로 맞춰 본다) */
  readonly vaultFloors: number[] = [];
  /** 사원증 유령을 쓰러뜨린 층 (판 끝 보고 — 서버가 처치 수와 보관실 층을 맞춰 본다) */
  readonly idFloors: number[] = [];
  private phase: Phase = "enter";
  private phaseAt = 0;
  /** 이 층 물이 차기 시작한 시각 (−1 = 빠짐) */
  private floodAt = 0;
  private floodStep = 0;
  private water = 0;
  private valveT = 0;
  private boss: ShipMon | null = null;
  private bossName = "";
  private nextPat = 0;
  private patI = 0;
  private drinkOn = false;
  private drunkUntil = 0;
  private castUntil = 0;
  private bossSpeed = 0;
  private o2At = 0;
  private warns: Warn[] = [];
  private rings: Ring[] = [];
  private shots: Shot[] = [];
  private puddles: Puddle[] = [];
  private g: Phaser.GameObjects.Graphics;
  /** 12/6 운영자 2차: 갈 곳 화살표 (아직 안 돌린 밸브 → 물 빠지면 내려가는 문 — 산호 미로와 같은 그림) */
  private ag: Phaser.GameObjects.Graphics;
  private bubble: { img: Phaser.GameObjects.Image; tag: Phaser.GameObjects.Image | null; until: number } | null = null;
  private seen: Set<string>;
  private moving = false;
  // ── 층 기믹 (사원증 열쇠 · 잠긴 「성과급 보관실」 문 · 새는 관 · 감전된 정수기 바닥) ──
  private keyMon: ShipMon | null = null;
  private keyTag: Phaser.GameObjects.Image | null = null;
  private keyIcon: Phaser.GameObjects.Image | null = null;
  private keyDrop: { x: number; y: number; img: Phaser.GameObjects.Image } | null = null;
  private hasKey = false;
  private vaultOpen = false;
  private chest: { x: number; y: number; img: Phaser.GameObjects.Image; t: number; done: boolean } | null = null;
  private lockedAt = 0;
  private trapAtk = 1;
  private pipes: Trap[] = [];
  private zaps: (Trap & { y: number; stung: boolean })[] = [];
  private hint: { img: Phaser.GameObjects.Image; key: string } | null = null;

  constructor(private readonly h: ShipHost) {
    this.g = h.scene.add.graphics().setDepth(-870);
    this.ag = h.scene.add.graphics().setDepth(1e5 + 45);
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_KEY(h.acct)) ?? "[]") as string[];
    } catch {
      seen = [];
    }
    this.seen = new Set(Array.isArray(seen) ? seen : []);
  }

  start(): void {
    this.enterFloor(0);
  }

  // ── 바깥에서 묻는 것 ──

  /** 이동 배수 (물이 가득 차면 −50%) */
  moveMul(): number {
    return this.water >= 1 ? 1 - SHIP_FLOOD_SLOW : 1;
  }
  /** 취기: 방향키 반대 */
  drunk(now: number): boolean {
    return now < this.drunkUntil;
  }
  drunkLeft(now: number): number {
    return Math.max(0, this.drunkUntil - now);
  }
  get waterLevel(): number {
    return this.water;
  }
  floodLeftMs(now: number): number {
    if (this.floodAt < 0) return SHIP_FLOOD_SEC * 1000;
    return Math.max(0, this.floodAt + SHIP_FLOOD_SEC * 1000 - now);
  }
  get valveProgress(): number {
    return this.phase === "valve" ? this.valveT : this.phase === "drain" ? 1 : -1;
  }
  get goal(): string {
    switch (this.phase) {
      case "enter":
      case "w1":
      case "w2":
        return "몬스터를 정리하세요";
      case "boss":
        return `층 보스 「${this.bossName}」를 쓰러뜨리세요`;
      case "valve":
        return "밸브 위에 서서 물을 빼요";
      case "drain":
        return "물 빠지는 중!";
      case "door":
        return "열린 문으로 내려가요";
      case "move":
        return "다음 층으로…";
      default:
        return "다 깼어요!";
    }
  }
  /** HUD 보스 막대 */
  bossBar(): { name: string; ratio: number } | null {
    const b = this.boss;
    if (!b || !b.alive) return null;
    return { name: `${this.bossName} · ${this.floor === SHIP_FLOORS - 1 ? "3층 보스" : "중간 보스"}`, ratio: Math.max(0, b.hp / b.st.maxHp) };
  }

  // ── 층 ──

  private enterFloor(f: number): void {
    const now = this.h.now();
    this.floor = f;
    this.h.arena.setFloor(f);
    this.phase = "enter";
    this.phaseAt = now;
    this.floodAt = now + ENTER_MS;
    this.floodStep = 0;
    this.water = 0;
    this.valveT = 0;
    this.boss = null;
    this.bossName = MONSTERS[SHIP_BOSSES[f]].name;
    this.drinkOn = false;
    this.clearFx();
    this.resetGimmicks(f, now);
    const st = this.h.arena.start;
    this.h.teleport(st.x, st.y);
    bridge.emit("deep:ui", { kind: "banner", text: `${f + 1}층 ${SHIP_FLOOR_NAMES[f]}`, sub: f === 0 ? `층마다 ${SHIP_FLOOD_SEC / 60}분 동안 물이 차올라요 · 밸브를 돌려 물을 빼야 다음 층` : "물이 다 차면 이동 −50% · 산소 피해" });
    // 12/6 1층 들어가기 소리(ship:enter)는 입장 연출(game/deep/intro)이 장면에 맞춰 튼다
    if (f > 0) this.say("ship:floor");
  }

  private say(ev: DeepSoundEv): void {
    this.h.synth(`deep:${ev}`, deepSound(ev), 110);
  }

  private spawnWave(i: number): void {
    const w = shipWaves(this.h.seed, this.floor)[i];
    if (!w) return;
    const p = this.h.player();
    // 서너 마리씩 무리 지어 입구 여기저기서 (조금씩 늦게)
    w.ids.forEach((id, k) => {
      const at = this.h.arena.edgePoint(p.x, p.y, MONSTERS[id].size / 2);
      this.h.scene.time.delayedCall(Math.floor(k / 4) * 260, () => {
        if (this.phase === "done") return;
        this.h.spawn(id, at.x + (k % 4) * 6 - 9, at.y + ((k * 7) % 11) - 5, false);
      });
    });
    // 첫 떼에 「사원증 유령」 하나 (쓰러뜨리면 사원증 열쇠 — 「성과급 보관실」 문을 연다)
    if (i === 0) {
      const at = this.h.arena.edgePoint(p.x, p.y, 8);
      const m = this.h.spawn("ds_idcard_ghost", at.x, at.y, false);
      if (m) {
        this.keyMon = m;
        const sc = this.h.scene;
        this.keyTag = sc.add.image(0, 0, labelTex(sc, "deep-idcard", "사원증 유령", { px: 11, color: "#ffe9a8", stroke: "#141218", strokeW: 3 })).setOrigin(0.5, 1).setDepth(1e6 + 40);
        this.keyIcon = sc.add.image(0, 0, SHIP_TEX.key).setDepth(1e6 + 40);
      }
    }
    for (let e = 0; e < w.elites; e++) {
      const at = this.h.arena.edgePoint(p.x, p.y, 12);
      this.h.spawn(SHIP_ELITE, at.x, at.y, true);
    }
    this.h.sfx("tick");
  }

  private spawnBoss(): void {
    const f = this.floor;
    const id = SHIP_BOSSES[f];
    // 12/6 판이 커져서 보스는 내 화면 위쪽 가장자리쯤에 (위 벽에 붙은 내 자리면 아래쪽)
    const me = this.h.player();
    const by = me.y - 150 > SHIP_TOP + 40 ? me.y - 150 : me.y + 150;
    const b = this.h.spawn(id, Phaser.Math.Clamp(me.x, 60, SHIP_W - 60), Phaser.Math.Clamp(by, SHIP_TOP + 40, SHIP_H - 30), false);
    if (!b) return;
    // 보스 체력은 서버 검사와 같은 식 (rules.shipBossHp) × 몬스터 세기 배율 맷집 몫 (씬 spawn이 방어를 mm배로 냈다 — 원래 방어로 되돌려 잰다)
    b.st.maxHp = deepBossHp(shipBossHp(f), ((b.st as { def?: number }).def ?? 0) / this.h.mm, this.h.mm);
    b.hp = b.st.maxHp;
    this.boss = b;
    this.bossSpeed = b.st.speed;
    this.nextPat = this.h.now() + 2600;
    this.patI = 0;
    const n = SHIP_BOSS_ESCORT[f];
    const p = this.h.player();
    for (let i = 0; i < n; i++) {
      const at = this.h.arena.edgePoint(p.x, p.y, 8);
      this.h.spawn(SHIP_POOL[i % (2 + f)], at.x, at.y, false);
    }
    if (f === 2) {
      this.say("bujang:appear");
      this.talk("자, 다들 잔 채워!", null, 2.4);
    } else {
      this.say("ship:midboss");
      this.talk(f === 0 ? "구명조끼 안 입은 사람 누구야!" : "누가 복도에 물 흘렸어!", null, 2.2);
    }
    bridge.emit("deep:ui", { kind: "banner", text: `${this.bossName} 등장`, sub: f === 2 ? "3층 보스" : "중간 보스", hot: true });
    this.h.shake(160, 0.004);
  }

  update(dt: number): void {
    const now = this.h.now();
    const alive = this.h.mons().filter((m) => m.alive).length;
    // 물 차오름 (밸브를 돌린 뒤엔 빠진 채)
    if (this.floodAt >= 0 && this.phase !== "drain" && this.phase !== "door" && this.phase !== "move" && this.phase !== "done") {
      this.water = Math.max(0, Math.min(1, (now - this.floodAt) / (SHIP_FLOOD_SEC * 1000)));
      const step = Math.floor(this.water * 4);
      if (step > this.floodStep) {
        this.floodStep = step;
        this.say("ship:floodStep");
        if (step >= 4) bridge.emit("deep:ui", { kind: "banner", text: "물이 다 찼어요!", sub: "이동 −50% · 산소 피해 — 밸브를 돌려 물을 빼요", hot: true });
      }
      if (this.water >= 1 && !this.h.dead() && now >= this.o2At) {
        this.o2At = now + 500;
        this.h.drain(SHIP_O2_DMG / 2);
      }
    }
    this.h.arena.setWater(this.water);

    switch (this.phase) {
      case "enter":
        if (now - this.phaseAt >= ENTER_MS) this.go("w1", now, () => this.spawnWave(0));
        break;
      case "w1":
        if (now - this.phaseAt > 1500 && (alive <= W2_LEFT || now - this.phaseAt >= W2_MAX_MS)) this.go("w2", now, () => this.spawnWave(1));
        break;
      case "w2":
        if (now - this.phaseAt > 1500 && alive === 0) this.go("boss", now, () => this.spawnBoss());
        break;
      case "boss":
        if (this.boss && !this.boss.alive) this.bossDown(now);
        else this.bossAi(now);
        break;
      case "valve": {
        const v = this.h.arena.valveAt;
        const p = this.h.player();
        const on = Math.hypot(p.x - v.x, p.y - v.y) <= VALVE_R && !this.h.dead();
        if (on) {
          if (this.valveT === 0) this.say("ship:valve");
          this.valveT = Math.min(1, this.valveT + (dt * 1000) / SHIP_VALVE_MS);
        } else this.valveT = Math.max(0, this.valveT - dt * 0.6);
        this.h.arena.spinValve(this.valveT);
        if (this.valveT >= 1) {
          this.floorMs.push(Math.round(now));
          this.cleared++;
          this.h.arena.setValve(false);
          this.say("ship:drain");
          this.go("drain", now);
        }
        break;
      }
      case "drain": {
        const t = Math.min(1, (now - this.phaseAt) / DRAIN_MS);
        this.water = Math.max(0, this.water * (1 - t));
        if (t >= 1) {
          this.water = 0;
          this.floodAt = -1;
          this.h.arena.setDoor(true);
          this.go("door", now);
          bridge.emit("deep:ui", { kind: "banner", text: "물이 빠졌어요", sub: "열린 문으로 다음 층에 내려가요" });
        }
        break;
      }
      case "door": {
        const p = this.h.player();
        if (Math.abs(p.x - SHIP_DOOR.x) < SHIP_DOOR.w / 2 && p.y < SHIP_TOP + 20) this.moveDown(now);
        break;
      }
      default:
        break;
    }
    this.stepGimmicks(now, dt);
    this.stepFx(now, dt);
    this.drawFx(now);
    this.drawGoal(now);
    this.stepBubble(now);
  }

  /** 갈 곳 화살표: 밸브(돌릴 때) · 내려가는 문(물이 빠지는 중·빠진 뒤) — 내 둘레 작은 금빛 + 화면 밖이면 가장자리 */
  private drawGoal(now: number): void {
    const g = this.ag.clear();
    if (this.h.dead()) return;
    const to = this.phase === "valve" ? this.h.arena.valveAt : this.phase === "drain" || this.phase === "door" ? { x: SHIP_DOOR.x, y: SHIP_TOP + 8 } : null;
    if (!to) return;
    drawPointer(g, this.h.scene.cameras.main, now, this.h.player(), to, { edge: true, near: this.phase === "valve" ? 40 : 56 });
  }

  private go(p: Phase, now: number, fn?: () => void): void {
    this.phase = p;
    this.phaseAt = now;
    fn?.();
  }

  private bossDown(now: number): void {
    this.clearFx();
    this.restoreBoss();
    this.bubbleOff();
    if (this.floor >= SHIP_FLOORS - 1) {
      this.floorMs.push(Math.round(now));
      this.cleared++;
      this.phase = "done";
      // 12/6 운영자 2차 「깼을 때 완료 소리 안 나옴」: 보스가 쓰러지는 순간엔 처치·맞는 소리·스킬 소리가 한꺼번에 나서
      // 승리 소리가 보이스 상한에 걸리거나 묻혔다 → 남은 졸개(호위·인턴 해파리)를 처치 없이 치워 싸움 소리를 멈추고,
      // 판 끝 팡파르는 쓰러지는 소리가 지나간 0.45초 뒤에 (보이스 상한·밀어내기에서 빠지는 것은 game/rpg/sfx MUST_PLAY·KEEP_SYNTH)
      this.h.clearMobs();
      this.h.scene.time.delayedCall(450, () => this.say("ship:clear"));
      bridge.emit("deep:ui", { kind: "banner", text: "침몰한 회사 유람선 다 깼어요!", sub: "회식이 드디어 끝났어요" });
      this.h.victory();
      return;
    }
    this.h.arena.setValve(true);
    this.go("valve", now);
    bridge.emit("deep:ui", { kind: "banner", text: "밸브를 돌려 물을 빼요", sub: "빛나는 밸브 위에 2초 서 있으면 돌아가요" });
  }

  private moveDown(now: number): void {
    if (this.moving) return;
    this.moving = true;
    this.go("move", now);
    const cam = this.h.scene.cameras.main;
    cam.fadeOut(260, 4, 12, 24);
    this.h.scene.time.delayedCall(300, () => {
      // 남은 몬스터는 위층에 두고 간다 (처치로 세지 않는다)
      this.h.clearMobs();
      this.enterFloor(this.floor + 1);
      cam.fadeIn(320, 4, 12, 24);
      this.moving = false;
    });
  }

  // ── 보스 패턴 ──

  private freezeBoss(ms: number): void {
    const b = this.boss;
    if (!b) return;
    this.castUntil = this.h.now() + ms;
    b.st.speed = 0;
  }
  private restoreBoss(): void {
    if (this.boss) this.boss.st.speed = this.bossSpeed;
    this.castUntil = 0;
  }

  private bossAi(now: number): void {
    const b = this.boss;
    if (!b || !b.alive || this.h.dead()) return;
    if (this.castUntil && now >= this.castUntil) this.restoreBoss();
    if (now < this.nextPat || now < this.castUntil) return;
    const f = this.floor;
    let id: ShipPatId;
    if (f === 0) id = this.patI % 2 === 0 ? "lg_tube" : "lg_whistle";
    else if (f === 1) id = "jn_mop";
    else {
      // 체력 30%부터 「끝까지 마셔」 (처음 한 번은 바로, 그 뒤엔 차례에 섞어서)
      const low = b.hp / b.st.maxHp <= BUJANG_DRINK_AT;
      if (low && !this.drinkOn) {
        this.drinkOn = true;
        id = "bj_drink";
      } else if (low && this.patI % 3 === 2) id = "bj_drink";
      else id = BUJANG_PATS[this.patI % BUJANG_PATS.length];
    }
    this.patI++;
    this.nextPat = now + PAT_GAP_MS[f];
    this.cast(id, now);
  }

  private cast(id: ShipPatId, now: number): void {
    const b = this.boss!;
    const info = SHIP_PATS[id];
    const n = id.startsWith("bj_") ? (id === "bj_drink" ? 3 : BUJANG_PATS.indexOf(id)) : -1;
    this.talk(info.line, n >= 0 ? `${NUM[n]} ${info.name}!` : info.name, 1.9);
    this.firstSeen(id, info.name, info.how);
    const p = this.h.player();
    const aim = Math.atan2(p.y - (b.y - 10), p.x - b.x);
    const atk = b.st.atk;
    const by = b.y - MONSTERS[b.id].size / 2;
    switch (id) {
      case "lg_tube": {
        this.freezeBoss(900);
        this.h.sfx("warn", 0.6);
        this.h.scene.time.delayedCall(550, () => {
          if (!this.alive()) return;
          for (const da of [-0.32, 0, 0.32]) this.shoot(SHIP_TEX.tube, b.x, by, aim + da, 150, 6, atk, 1.5, 6);
          this.h.sfx("swish", 0.7);
        });
        break;
      }
      case "lg_whistle": {
        this.freezeBoss(1600);
        this.warns.push({ kind: "circle", x: b.x, y: b.y - 6, r: 92, t: now, warn: 1000, atk, mult: 0, done: false });
        this.h.sfx("warn", 0.7);
        this.h.scene.time.delayedCall(1000, () => {
          if (!this.alive()) return;
          this.rings.push({ x: b.x, y: b.y - 6, r0: 14, r1: 120, t: this.h.now(), dur: 700, th: 10, atk, mult: 1.8, hit: false });
          this.h.sfx("slam", 0.7);
        });
        break;
      }
      case "jn_mop": {
        this.freezeBoss(2300);
        this.h.sfx("warn", 0.6);
        this.warns.push({ kind: "cone", x: b.x, y: b.y - 8, a: aim, arc: Math.PI, range: 92, t: now, warn: 800, atk, mult: 1.7, stun: 0, done: false });
        this.h.scene.time.delayedCall(1300, () => {
          if (!this.alive()) return;
          const q = this.h.player();
          const a2 = Math.atan2(q.y - (b.y - 8), q.x - b.x);
          this.warns.push({ kind: "cone", x: b.x, y: b.y - 8, a: a2, arc: Math.PI, range: 92, t: this.h.now(), warn: 700, atk, mult: 1.7, stun: 0, done: false });
          this.h.sfx("warn", 0.5);
        });
        break;
      }
      case "bj_toast": {
        this.freezeBoss(1800);
        this.say("bujang-toast:cast");
        this.h.scene.time.delayedCall(500, () => {
          if (!this.alive()) return;
          for (const da of [-0.6, 0, 0.6]) this.shoot(SHIP_TEX.cup, b.x, by, aim + da, 160, 5, atk, 1.4, 10);
        });
        this.warns.push({ kind: "circle", x: b.x, y: b.y - 6, r: 84, t: now, warn: 1100, atk, mult: 0, done: false });
        this.h.scene.time.delayedCall(1100, () => {
          if (!this.alive()) return;
          this.say("bujang-toast:hit");
          this.rings.push({ x: b.x, y: b.y - 6, r0: 16, r1: 130, t: this.h.now(), dur: 650, th: 11, atk, mult: 1.9, hit: false });
          this.h.shake(120, 0.004);
        });
        break;
      }
      case "bj_round2": {
        this.freezeBoss(1500);
        this.say("bujang-round2:cast");
        const len = 220;
        const x1 = Phaser.Math.Clamp(b.x + Math.cos(aim) * len, 30, SHIP_W - 30);
        const y1 = Phaser.Math.Clamp(b.y + Math.sin(aim) * len, SHIP_TOP + 30, SHIP_H - 12);
        const line: Warn = { kind: "line", x0: b.x, y0: b.y - 8, x1, y1: y1 - 8, w: 30, t: now, warn: 900, done: false };
        this.warns.push(line);
        this.h.scene.time.delayedCall(900, () => {
          if (!this.alive()) return;
          const x0 = b.x;
          const y0 = b.y;
          // 돌진: 줄 위에 있으면 맞는다 → 엎어진 테이블 장판 셋
          const q = this.h.player();
          if (distToSeg(q.x, q.y - 8, x0, y0 - 8, x1, y1 - 8) < 18 && !this.h.rolling()) this.h.hit(atk, 2.2);
          this.h.scene.tweens.add({ targets: b, x: x1, y: y1, duration: 320, ease: "Quad.easeIn" });
          this.say("bujang-round2:hit");
          this.h.shake(160, 0.005);
          for (let k = 1; k <= 3; k++) this.puddles.push({ x: x0 + ((x1 - x0) * k) / 3.5, y: y0 + ((y1 - y0) * k) / 3.5, r: 18, t: this.h.now(), life: 6000, kind: "spill", warn: 0, tickAt: 0, atk });
        });
        break;
      }
      case "bj_mic": {
        this.freezeBoss(1700);
        this.say("bujang-mic:cast");
        this.warns.push({ kind: "cone", x: b.x, y: b.y - 10, a: aim, arc: Math.PI / 3, range: 170, t: now, warn: 950, atk, mult: 1.2, stun: BUJANG_STUN_MS, done: false });
        this.h.scene.time.delayedCall(950, () => {
          if (!this.alive()) return;
          this.say("bujang-mic:hit");
          for (let k = 0; k < 7; k++) this.shoot(SHIP_TEX.note, b.x, by, aim + (k - 3) * 0.14, 190, 0, atk, 0, 0, 900);
        });
        break;
      }
      case "bj_drink": {
        this.freezeBoss(2600);
        this.say("bujang-drink:cast");
        bridge.emit("deep:ui", { kind: "banner", text: "끝까지 마셔!", sub: "소주병 탄막 · 취기 장판(방향키 반대) · 인턴 해파리", hot: true });
        // 소주병 탄막 두 바퀴 (나선)
        for (let wave = 0; wave < 2; wave++)
          this.h.scene.time.delayedCall(500 + wave * 700, () => {
            if (!this.alive()) return;
            for (let k = 0; k < 12; k++) this.shoot(SHIP_TEX.bottle, b.x, by, (k / 12) * Math.PI * 2 + wave * 0.26, 120, 5, atk, 1.3, 12);
            this.say("bujang-drink:hit");
          });
        // 취기 장판 넷 (내 둘레)
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.random();
          const r = 30 + Math.random() * 50;
          this.puddles.push({ x: Phaser.Math.Clamp(p.x + Math.cos(a) * r, 30, SHIP_W - 30), y: Phaser.Math.Clamp(p.y + Math.sin(a) * r * 0.7, SHIP_TOP + 24, SHIP_H - 10), r: 20, t: now, life: 7500, kind: "drunk", warn: 700, tickAt: 0, atk });
        }
        // 인턴 해파리 소환
        this.h.scene.time.delayedCall(900, () => {
          if (!this.alive()) return;
          this.say("bujang:jelly");
          for (let k = 0; k < 3; k++) {
            const m = this.h.spawn("ds_jelly_intern", b.x + (k - 1) * 26, b.y + 16, false);
            if (m) m.minion = true;
          }
        });
        break;
      }
    }
  }

  private alive(): boolean {
    return !!this.boss?.alive && !this.h.dead() && this.phase === "boss";
  }

  private shoot(tex: string, x: number, y: number, a: number, speed: number, r: number, atk: number, mult: number, spin: number, life = 2600): void {
    const img = this.h.scene.add.image(x, y, tex).setDepth(1e5 - 10);
    this.shots.push({ img, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, t: this.h.now(), life, atk, mult, spin });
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

  // ── 말풍선 (회장님 판과 같은 그림) ──

  private talk(line: string, tag: string | null, sec: number): void {
    this.bubbleOff();
    const sc = this.h.scene;
    const img = sc.add.image(0, 0, bubbleTex(sc, `deep-${line}`, line)).setOrigin(0.5, 1).setDepth(1e6 + 50);
    const t = tag ? sc.add.image(0, 0, labelTex(sc, `deep-tag-${tag}`, tag, { px: 12, color: "#fff3c4", bg: "#7a1e1e", border: "#ffd34a" })).setOrigin(0.5, 1).setDepth(1e6 + 51) : null;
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
    const top = b.y - MONSTERS[b.id].size - 4;
    const sc = 1 / z;
    if (bb.tag) {
      bb.tag.setScale(sc).setPosition(b.x, top);
      bb.img.setScale(sc).setPosition(b.x, top - bb.tag.height * sc - 2 * sc);
    } else bb.img.setScale(sc).setPosition(b.x, top);
    const left = bb.until - now;
    const a = Math.min(1, left / 250);
    bb.img.setAlpha(a);
    bb.tag?.setAlpha(a);
  }

  // ── 패턴 판정·그림 ──

  private stepFx(now: number, dt: number): void {
    const p = this.h.player();
    const py = p.y - 8;
    const roll = this.h.rolling();
    for (const w of this.warns) {
      if (w.done || now - w.t < w.warn) continue;
      w.done = true;
      if (w.kind === "circle") continue; // 고리·충격파의 예고만
      if (w.kind === "cone") {
        const d = Math.hypot(p.x - w.x, py - w.y);
        const ang = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(py - w.y, p.x - w.x) - w.a));
        if (d <= w.range && ang <= w.arc / 2 && !roll) {
          const hit = w.mult > 0 ? this.h.hit(w.atk, w.mult) : true;
          if (hit && w.stun > 0) {
            this.h.stun(w.stun);
            this.h.float(p.x, p.y - 30, "기절!", "#ffe070");
          }
        }
        this.h.sfx("slam", 0.5);
      }
    }
    this.warns = this.warns.filter((w) => !w.done || now - w.t < w.warn + 250);
    for (const r of this.rings) {
      const k = (now - r.t) / r.dur;
      if (k > 1 || r.hit) continue;
      const rr = r.r0 + (r.r1 - r.r0) * k;
      const d = Math.hypot(p.x - r.x, py - r.y);
      if (Math.abs(d - rr) < r.th && !roll) {
        r.hit = true;
        this.h.hit(r.atk, r.mult);
      }
    }
    this.rings = this.rings.filter((r) => now - r.t < r.dur);
    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.img.setPosition(s.x, s.y).setRotation(s.img.rotation + s.spin * dt);
      if (s.r > 0 && !roll && Math.hypot(s.x - p.x, s.y - py) < s.r + 5) {
        this.h.hit(s.atk, s.mult);
        s.life = 0;
      }
      if (s.x < -10 || s.x > SHIP_W + 10 || s.y < SHIP_TOP - 20 || s.y > SHIP_H + 10) s.life = 0;
    }
    for (const s of this.shots) if (now - s.t >= s.life) s.img.destroy();
    this.shots = this.shots.filter((s) => now - s.t < s.life);
    for (const u of this.puddles) {
      if (now - u.t < u.warn) continue;
      const inside = Math.hypot((p.x - u.x) / u.r, (p.y - u.y) / (u.r * 0.6)) <= 1;
      if (!inside) continue;
      if (u.kind === "drunk") {
        if (!this.drunk(now)) this.h.float(p.x, p.y - 30, "취기! 방향키 반대", "#c8ff7a");
        this.drunkUntil = Math.max(this.drunkUntil, now + BUJANG_DRUNK_MS);
      } else if (now >= u.tickAt) {
        u.tickAt = now + 600;
        this.h.hit(u.atk, 0.5);
      }
    }
    this.puddles = this.puddles.filter((u) => now - u.t < u.life);
  }

  private drawFx(now: number): void {
    const g = this.g.clear();
    this.drawGimmicks(g, now);
    for (const u of this.puddles) {
      const k = now - u.t;
      const fade = Math.min(1, (u.life - k) / 600);
      if (k < u.warn) {
        g.lineStyle(1, 0xc8ff7a, 0.8);
        g.strokeEllipse(u.x, u.y, u.r * 2, u.r * 1.2);
        continue;
      }
      const col = u.kind === "drunk" ? 0x8a4ad8 : 0xb8742a;
      g.fillStyle(col, 0.38 * fade);
      g.fillEllipse(u.x, u.y, u.r * 2, u.r * 1.2);
      g.lineStyle(1, u.kind === "drunk" ? 0xd8a8ff : 0xe8b060, 0.7 * fade);
      g.strokeEllipse(u.x, u.y, u.r * 2, u.r * 1.2);
    }
    for (const w of this.warns) {
      const k = Math.min(1, (now - w.t) / w.warn);
      const a = w.done ? 0.55 * (1 - (now - w.t - w.warn) / 250) : 0.22 + 0.25 * k;
      if (w.kind === "circle") {
        g.fillStyle(0xe8402a, a * 0.6);
        g.fillCircle(w.x, w.y, w.r);
        g.lineStyle(2, 0xff6a4a, 0.9);
        g.strokeCircle(w.x, w.y, w.r);
      } else if (w.kind === "cone") {
        g.fillStyle(w.stun ? 0xffd040 : 0xe8402a, a);
        g.slice(w.x, w.y, w.range * (w.done ? 1 : 0.35 + 0.65 * k), w.a - w.arc / 2, w.a + w.arc / 2, false);
        g.fillPath();
        g.lineStyle(1, w.stun ? 0xffe070 : 0xff6a4a, 0.9);
        g.slice(w.x, w.y, w.range, w.a - w.arc / 2, w.a + w.arc / 2, false);
        g.strokePath();
      } else {
        const ang = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
        const nx = -Math.sin(ang) * (w.w / 2);
        const ny = Math.cos(ang) * (w.w / 2);
        g.fillStyle(0xe8402a, a);
        g.fillPoints([new Phaser.Geom.Point(w.x0 + nx, w.y0 + ny), new Phaser.Geom.Point(w.x1 + nx, w.y1 + ny), new Phaser.Geom.Point(w.x1 - nx, w.y1 - ny), new Phaser.Geom.Point(w.x0 - nx, w.y0 - ny)], true);
      }
    }
    for (const r of this.rings) {
      const k = (now - r.t) / r.dur;
      const rr = r.r0 + (r.r1 - r.r0) * k;
      g.lineStyle(r.th, 0xff8a5a, 0.6 * (1 - k));
      g.strokeCircle(r.x, r.y, rr);
      g.lineStyle(2, 0xffe0c0, 0.8 * (1 - k));
      g.strokeCircle(r.x, r.y, rr);
    }
  }

  private clearFx(): void {
    for (const s of this.shots) s.img.destroy();
    this.shots = [];
    this.warns = [];
    this.rings = [];
    this.puddles = [];
    this.g.clear();
  }

  // ── 층 기믹 ──

  private dropGimmicks(): void {
    this.keyTag?.destroy();
    this.keyIcon?.destroy();
    this.keyDrop?.img.destroy();
    this.chest?.img.destroy();
    this.hint?.img.destroy();
    this.keyTag = this.keyIcon = null;
    this.keyDrop = null;
    this.chest = null;
    this.hint = null;
    this.keyMon = null;
  }

  private resetGimmicks(f: number, now: number): void {
    this.dropGimmicks();
    this.hasKey = false;
    this.vaultOpen = false;
    const gm = SHIP_GIMMICKS[f];
    // 함정 세기: 그 층 몬스터 공격력 (야근 빌딩으로 치면 80·90·100층)
    this.trapAtk = Math.round(towerMonsterStats("ds_paper_ghost", SHIP_EQ_FLOOR[f]).atk * this.h.mm);
    this.pipes = gm.pipes.map((x, k) => ({ x, state: "idle" as const, at: now, next: now + 4000 + k * 2500, tick: 0 }));
    this.zaps = gm.coolers.map((c, k) => ({ x: c.x, y: c.y + 6, state: "idle" as const, at: now, next: now + 3000 + k * 1700, tick: 0, stung: false }));
  }

  /** 열쇠 줍기 · 보관실 문 · 상자 · 새는 관 · 감전 바닥 */
  private stepGimmicks(now: number, dt: number): void {
    const p = this.h.player();
    const live = this.phase !== "move" && this.phase !== "done" && !this.h.dead();
    // 사원증 유령: 이름표·열쇠가 따라다니고, 쓰러지면 그 자리에 열쇠
    const km = this.keyMon;
    if (km) {
      const top = km.y - MONSTERS[km.id].size - 6;
      const sc = 1 / this.h.zoom();
      this.keyTag?.setPosition(km.x, top - 6).setScale(sc);
      this.keyIcon?.setPosition(km.x, top + Math.sin(now / 200) * 1.5);
      if (!km.alive) {
        this.keyTag?.destroy();
        this.keyIcon?.destroy();
        this.keyTag = this.keyIcon = null;
        this.keyMon = null;
        if (!this.moving && this.phase !== "move") {
          if (!this.idFloors.includes(this.floor)) this.idFloors.push(this.floor);
          const img = this.h.scene.add.image(km.x, km.y - 4, SHIP_TEX.key).setDepth(km.y);
          this.keyDrop = { x: km.x, y: km.y, img };
          this.h.float(km.x, km.y - 18, "사원증 열쇠!", "#ffe070");
        }
      }
    }
    const kd = this.keyDrop;
    if (kd) {
      kd.img.setY(kd.y - 4 + Math.sin(now / 180) * 1.5);
      if (Math.hypot(p.x - kd.x, p.y - kd.y) < 14) {
        kd.img.destroy();
        this.keyDrop = null;
        this.hasKey = true;
        this.say("ship:key");
        bridge.emit("deep:ui", { kind: "banner", text: "사원증 열쇠를 주웠어요", sub: "위 벽 「성과급 보관실」 잠긴 문을 열 수 있어요" });
      }
    }
    // 「성과급 보관실」 잠긴 문 (위 벽)
    const vx = SHIP_GIMMICKS[this.floor].vault;
    if (!this.vaultOpen && live && Math.abs(p.x - vx) < 16 && p.y < SHIP_TOP + 18) {
      if (this.hasKey) {
        this.vaultOpen = true;
        this.hasKey = false;
        this.h.arena.setVault(true);
        this.say("ship:unlock");
        const img = this.h.scene.add.image(vx, SHIP_TOP + 26, SHIP_TEX.chest).setOrigin(0.5, 1).setDepth(SHIP_TOP + 26);
        this.chest = { x: vx, y: SHIP_TOP + 24, img, t: 0, done: false };
        bridge.emit("deep:ui", { kind: "banner", text: "「성과급 보관실」 문이 열렸어요", sub: "성과급 상자 위에 1초 서 있으면 열려요" });
      } else if (now - this.lockedAt > 2500) {
        this.lockedAt = now;
        this.say("ship:locked");
        this.h.float(vx, SHIP_TOP + 4, "잠겨 있어요 · 사원증 열쇠가 필요해요", "#ffd8a0");
      }
    }
    const ch = this.chest;
    if (ch && !ch.done) {
      const on = Math.hypot(p.x - ch.x, p.y - ch.y) < 14 && live;
      ch.t = on ? Math.min(1, ch.t + dt) : Math.max(0, ch.t - dt * 0.6);
      if (ch.t >= 1) {
        ch.done = true;
        ch.img.setAlpha(0.45);
        this.say("ship:vault");
        this.h.refill();
        // 보관실은 물이 안 찼다: 이 층 물 차오름을 처음부터 다시 (밸브를 이미 돌렸으면 그대로)
        if (this.floodAt >= 0) {
          this.floodAt = now;
          this.floodStep = 0;
        }
        if (!this.vaultFloors.includes(this.floor)) this.vaultFloors.push(this.floor);
        this.h.float(ch.x, ch.y - 20, `성과급 지급! 진주 +${SHIP_VAULT_PEARLS}`, "#ffe070");
        bridge.emit("deep:ui", { kind: "banner", text: `성과급 보관실 · 진주 +${SHIP_VAULT_PEARLS}`, sub: "체력·SP를 다 채우고, 이 층 물 차오름이 처음부터 다시 시작해요 (진주는 이 층을 깨면 받아요)" });
      }
    }
    // 새는 관: 쉬익(1초 예고) → 물줄기 1.2초 (아래로 140px · 맞으면 피해)
    for (const t of this.pipes) {
      if (!live) {
        t.state = "idle";
        continue;
      }
      if (t.state === "idle" && now >= t.next) {
        t.state = "warn";
        t.at = now;
        this.h.synth("deep:ship-pipe:cast", deepSound("ship-pipe:cast"), 300);
      } else if (t.state === "warn" && now - t.at >= 1000) {
        t.state = "on";
        t.at = now;
        t.tick = 0;
        this.h.synth("deep:ship-pipe:hit", deepSound("ship-pipe:hit"), 300);
      } else if (t.state === "on") {
        if (now >= t.tick && Math.abs(p.x - t.x) < SHIP_JET_HALF + 4 && p.y > SHIP_TOP && p.y < SHIP_TOP + SHIP_JET_LEN + 8 && !this.h.rolling()) {
          t.tick = now + 400;
          this.h.hit(this.trapAtk, 0.9);
        }
        if (now - t.at >= 1200) {
          t.state = "idle";
          t.next = now + 5000 + Math.random() * 3000;
        }
      }
    }
    // 감전된 정수기 바닥: 웅(0.7초 예고) → 지직 1.4초 (웅덩이 안이면 피해, 첫 번엔 잠깐 기절)
    for (const z of this.zaps) {
      if (!live) {
        z.state = "idle";
        continue;
      }
      if (z.state === "idle" && now >= z.next) {
        z.state = "warn";
        z.at = now;
        this.h.synth("deep:ship-zap:cast", deepSound("ship-zap:cast"), 300);
      } else if (z.state === "warn" && now - z.at >= 700) {
        z.state = "on";
        z.at = now;
        z.tick = 0;
        z.stung = false;
        this.h.synth("deep:ship-zap:hit", deepSound("ship-zap:hit"), 300);
      } else if (z.state === "on") {
        const inside = Math.hypot((p.x - z.x) / SHIP_ZAP_R, (p.y - z.y) / (SHIP_ZAP_R * 0.6)) <= 1;
        if (inside && now >= z.tick && !this.h.rolling()) {
          z.tick = now + 450;
          this.h.hit(this.trapAtk, 0.8);
          if (!z.stung) {
            z.stung = true;
            this.h.stun(300);
            this.h.float(p.x, p.y - 30, "감전!", "#c8f0ff");
          }
        }
        if (now - z.at >= 1400) {
          z.state = "idle";
          z.next = now + 3000 + Math.random() * 1500;
        }
      }
    }
    // 밸브·상자 위 안내 글 (2초 서 있으면 돌아가요 · 1초 서 있으면 열려요)
    const want = this.phase === "valve" ? "2초 서 있으면 돌아가요" : ch && !ch.done && ch.t > 0 ? "1초 서 있으면 열려요" : null;
    const at = this.phase === "valve" ? this.h.arena.valveAt : ch ? { x: ch.x, y: ch.y } : null;
    if (!want || !at) {
      this.hint?.img.destroy();
      this.hint = null;
    } else {
      if (!this.hint || this.hint.key !== want) {
        this.hint?.img.destroy();
        const sc = this.h.scene;
        this.hint = { key: want, img: sc.add.image(0, 0, labelTex(sc, `deep-hint-${want}`, want, { px: 11, color: "#d8f6ff", bg: "rgba(10,30,44,0.88)", border: "#6ad0f0" })).setOrigin(0.5, 1).setDepth(1e6 + 30) };
      }
      this.hint.img.setPosition(at.x, at.y - 20).setScale(1 / this.h.zoom());
    }
  }

  private drawGimmicks(g: Phaser.GameObjects.Graphics, now: number): void {
    // 새는 관 물줄기
    for (const t of this.pipes) {
      if (t.state === "warn") {
        const k = (now - t.at) / 1000;
        g.fillStyle(0x8ad8f0, 0.1 + 0.12 * k);
        g.fillRect(t.x - SHIP_JET_HALF, SHIP_TOP, SHIP_JET_HALF * 2, SHIP_JET_LEN);
        g.fillStyle(0xbff0ff, 0.8);
        for (let i = 0; i < 3; i++) g.fillRect(t.x - 1 + (i - 1) * 3, SHIP_TOP + ((now / 4 + i * 37) % 40), 1, 3);
      } else if (t.state === "on") {
        g.fillStyle(0x6ac8e8, 0.42);
        g.fillRect(t.x - SHIP_JET_HALF, SHIP_TOP, SHIP_JET_HALF * 2, SHIP_JET_LEN);
        g.fillStyle(0xe8fcff, 0.7);
        for (let i = 0; i < 7; i++) g.fillRect(t.x - SHIP_JET_HALF + 1 + ((i * 5 + Math.floor(now / 50)) % (SHIP_JET_HALF * 2 - 2)), SHIP_TOP + ((now / 2 + i * 23) % SHIP_JET_LEN), 1, 6);
        g.fillStyle(0xbff0ff, 0.45);
        g.fillEllipse(t.x, SHIP_TOP + SHIP_JET_LEN, SHIP_JET_HALF * 4, 8);
      }
    }
    // 감전 웅덩이
    for (const z of this.zaps) {
      const rx = SHIP_ZAP_R;
      const ry = SHIP_ZAP_R * 0.6;
      g.fillStyle(0x0a2a3a, 0.35);
      g.fillEllipse(z.x, z.y, rx * 2, ry * 2);
      if (z.state === "warn") {
        g.lineStyle(1, 0xffe070, Math.floor(now / 90) % 2 ? 0.9 : 0.3);
        g.strokeEllipse(z.x, z.y, rx * 2, ry * 2);
      } else if (z.state === "on") {
        g.fillStyle(0x9af0ff, 0.28);
        g.fillEllipse(z.x, z.y, rx * 2, ry * 2);
        g.lineStyle(1, 0xfff6a0, 0.95);
        g.strokeEllipse(z.x, z.y, rx * 2, ry * 2);
        for (let i = 0; i < 4; i++) {
          const a = now / 120 + i * 1.6;
          let x = z.x;
          let y = z.y;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 4; k++) {
            x += Math.cos(a + k) * (rx / 4) + (Math.random() - 0.5) * 4;
            y += Math.sin(a + k) * (ry / 4) + (Math.random() - 0.5) * 3;
            g.lineTo(x, y);
          }
          g.strokePath();
        }
      } else {
        g.lineStyle(1, 0x3a7a9a, 0.5);
        g.strokeEllipse(z.x, z.y, rx * 2, ry * 2);
      }
    }
    // 밸브·상자 원형 게이지
    const gauge = (x: number, y: number, k: number) => {
      g.lineStyle(3, 0x0a1a24, 0.85);
      g.strokeCircle(x, y, 15);
      if (k > 0) {
        g.lineStyle(3, 0x6ad8ff, 1);
        g.beginPath();
        g.arc(x, y, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k, false);
        g.strokePath();
      }
    };
    if (this.phase === "valve") {
      const v = this.h.arena.valveAt;
      gauge(v.x, v.y, this.valveT);
    }
    const ch = this.chest;
    if (ch && !ch.done) gauge(ch.x, ch.y - 6, ch.t);
  }

  destroy(): void {
    this.dropGimmicks();
    this.clearFx();
    this.bubbleOff();
    this.g.destroy();
    this.ag.destroy();
  }
}

function distToSeg(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / L));
  return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
}
