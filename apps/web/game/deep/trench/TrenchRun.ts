import * as Phaser from "phaser";
import { bridge } from "../../bridge";
import { bubbleTex, labelTex } from "../../chairman/art";
import { SKT, type SkillFx } from "../../rpg/skillFx";
import type { Layer } from "../../rpg/skillSound";
import type { RpgSound } from "../../rpg/sfx";
import { MONSTERS, type MonsterId } from "@/lib/rpg/catalog";
import { towerMonsterStats } from "@/lib/rpg/tower";
import {
  KYUL_DEPTS,
  KYUL_GHOST_EVERY_MS,
  KYUL_GHOSTS,
  KYUL_GHOST_MAX,
  kyulAnySpot,
  kyulGhostSpot,
  kyulInCell,
  kyulInHole,
  KYUL_LINE_HOLE,
  kyulLineHoles,
  KYUL_MEET_SLOW,
  kyulMixSpot,
  KYUL_PRESS_MOVE,
  KYUL_PRESS_MS,
  KYUL_PRESS_SAFE_R,
  kyulSeenKey,
  kyulSpotNear,
  kyulTransferCells,
  kyulTransferSafe,
  type KyulRect,
  KYUL_OT_DOC_MS,
  KYUL_OT_DOC_HP,
  KYUL_OT_MS,
  kyulDmgMul,
  KYUL_DMG,
  KyulPicker,
  KYUL_GAP_MS,
  KYUL_PATS,
  KYUL_TRANSFER_MS,
  kyulStats,
  TRENCH_BOXES,
  TRENCH_EQ_FLOOR,
  TRENCH_HOLD_MAX,
  TRENCH_HOLD_SEC,
  TRENCH_PHASE_PAUSE_MS,
  TRENCH_PHASES,
  TRENCH_RUN_SEC,
  trenchMan,
  trenchPhaseAt,
  transferLine,
  type KyulPatId,
} from "@/lib/deep/trenchRules";
import { deepSound, type DeepSoundEv } from "../deepSound";
import type { TrenchArena } from "./TrenchArena";
import { ART_X0, FLOOR_Y0, KYUL_FOOT, KYUL_HEAD, KYUL_LAMP, KYUL_MOUTH, KYUL_X, TRENCH_H, TRENCH_W, TTX } from "./trenchArt";
import type { TrenchHud } from "./types";

// 12/5 해구의 결재권자 판 진행 (HuntScene 안에서 돈다 — 내 캐릭터·스킬·물약·낙법·자동 스킬은 사냥 그대로).
// 혼자 5분, 넣은 피해량이 점수. 보스는 위 가운데 책상에 앉아 움직이지 않고(맞는 자리는 HuntScene 몬스터 하나 — 쓰러지지 않는다),
// 체력은 여기서 센다 (판 시작 때 서버가 준 체력 = 5,000만 고정). 단계는 시간 0:00~1:40 · 1:40~3:20 · 3:20~5:00(분노 — 두 패턴 한꺼번에), 필살기 2:30·4:00.
// 패턴 안내는 판교 회장님 판과 같은 화면: 말풍선 대사 + 패턴 이름표(보스 발밑), 처음 볼 때만 「처음 보는 기술」 상자(trench:ui caption — 계정마다 기억),
// 단계가 바뀌면 한 마디 + 잠깐 멈춤 + 단계 카드. 피해 구간 상자 200만·500만·1,000만·2,000만·3,500만과 2:30·5:00 버팀 인장은 그 순간 알린다 (진주·인장은 판 끝에 서버가 준다).

type Pt = { x: number; y: number };
/** HuntScene Mon 중 여기서 쓰는 것 */
export type TrenchMon = { id: MonsterId; x: number; y: number; hp: number; st: { maxHp: number; atk: number; def: number; speed: number; flee?: number }; alive: boolean; minion?: boolean; noBar?: boolean; chair?: boolean; boss: boolean; pats: unknown[]; kbx: number; kby: number; sprite: Phaser.GameObjects.Sprite };

export type TrenchHost = {
  readonly scene: Phaser.Scene;
  readonly arena: TrenchArena;
  readonly skfx: SkillFx;
  readonly reduced: boolean;
  readonly acct: string;
  /** 최대 초당 피해 (서버 티켓 — 결재서 체력) */
  readonly dm: number;
  /** 보스 체력 (서버 티켓) */
  readonly hp: number;
  /** 「압박 면담」 수압 피해 배율 (잠수 장비 4부위 0.8) */
  readonly pressMul: number;
  /** 게임 시간 ms (멈춤·히트스톱 뺀 판 시간) */
  now(): number;
  /** 판 끝 시각 (게임 ms) */
  limitMs(): number;
  player(): Pt;
  rolling(): boolean;
  /** 패턴 피해 (그대로 넣는 값 — 낙법·무적·받는 피해 감소는 씬이 본다). 맞으면 true */
  hitRaw(dmg: number): boolean;
  /** 내 최대 HP */
  maxHp(): number;
  /** 부하 물기가 내 최대 HP의 KYUL_DMG.ghostBite쯤 되는 공격력 (내 방어를 거꾸로 셈) */
  ghostAtk(): number;
  /** 피할 수 없는 피해 (최대 HP 비율 — 수압·필살기·발령 폭발) */
  drain(pct: number): void;
  dead(): boolean;
  spawn(id: MonsterId, x: number, y: number): TrenchMon | null;
  mons(): readonly TrenchMon[];
  removeMob(m: TrenchMon): void;
  /** 내 캐릭터를 끌어당긴다 (벽 충돌은 씬이) */
  pull(dx: number, dy: number): void;
  float(x: number, y: number, text: string, color: string): void;
  sfx(name: RpgSound, gain?: number): void;
  synth(key: string, layers: Layer[], gapMs: number): void;
  shake(ms: number, k: number): void;
  zoom(): number;
  /** 보스 체력을 다 깎았다 → 판 끝 (처치) */
  victory(): void;
};

type Fx =
  | { k: "stamp"; x: number; y: number; r: number; t0: number; at: number; big: boolean; img: Phaser.GameObjects.Image | null; seal: Phaser.GameObjects.Image; done: boolean }
  | { k: "shot"; img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; born: number; life: number }
  | { k: "press"; t0: number; close: number; hold: number; end: number; cx: number; cy: number; full: number; vx: number; vy: number; turnAt: number; chair: Phaser.GameObjects.Image; tick: number; hitSaid: boolean }
  | { k: "final"; t0: number; at: number; cabs: { x: number; y: number; img: Phaser.GameObjects.Image }[]; stamp: Phaser.GameObjects.Image; done: boolean; count: number }
  | { k: "ot"; t0: number; mon: TrenchMon; label: Phaser.GameObjects.Image; done: boolean }
  | { k: "meet"; t0: number; end: number; x: number; y: number; objs: Phaser.GameObjects.Image[]; tick: number; landed: boolean }
  | { k: "transfer"; t0: number; at: number; safe: number; cells: { x: number; y: number; w: number; h: number }[]; signs: Phaser.GameObjects.Image[]; done: boolean; count: number }
  | { k: "line"; t0: number; warn: number; end: number; a0: number; gap: number; dir: number; labels: Phaser.GameObjects.Image[]; tick: number; holes: number[] };

const SEEN_KEY = (acct: string) => `tomb.deep.seen.${acct}`;
/** 상자 소리 (deepSound kyul:box20~100 — 다섯 구간 차례대로 점점 화려하게) */
const BOX_SOUND = [20, 40, 60, 80, 100] as const;
const NUM = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];
/** 패턴 길이 (다음 패턴 차례 — 3단계는 짝 중 긴 쪽) */
const PAT_MS: Record<KyulPatId, number> = { approve: 2900, reject: 3300, press: KYUL_PRESS_MS.end + 200, final: 4300, overtime: 2200, meeting: 4700, transfer: 3800, line: 5000 };
const LINE_STEPS = ["담당", "팀장", "부장", "결재권자"] as const;
const DEPTH_LOW = -870;
const DEPTH_HIGH = 1e5 - 6;

export class TrenchRun {
  /** 보스에게 넣은 피해 (넘친 피해 포함) */
  damage = 0;
  killed = false;
  private phase = 0;
  /** 개발 서버 화면 확인: 판 시간 앞당김 (__trench.skip) */
  private devSkipMs = 0;
  private boxes = 0;
  /** 12/6 「2분 30초 버틸 때마다 인장 1개」 알림을 띄운 구간 수 (2:30 · 5:00) */
  private holdN = 0;
  /** 쓰러진 순간 (게임 시계 ms — 판 끝 기록 시간. 쓰러진 뒤 결과까지 흐른 시간으로 3:00을 넘기지 않게) */
  deadAt: number | null = null;
  private mon: TrenchMon | null = null;
  private fx: Fx[] = [];
  private gLow: Phaser.GameObjects.Graphics;
  private gHigh: Phaser.GameObjects.Graphics;
  private gPress: Phaser.GameObjects.Graphics;
  private nextAt = 0;
  private pauseUntil = 0;
  private castUntil = 0;
  private openUntil = 0;
  /** 패턴 고르기: 주머니(필살기 뺀 7개를 섞어 하나씩) + 필살기는 2:30·4:00에만 한 번씩 — lib/deep/trenchRules KyulPicker */
  private picker = new KyulPicker();
  /** 이번 판 패턴별 나온 횟수 (화면 확인 — __trench.info) */
  private casts: Partial<Record<KyulPatId, number>> = {};
  private otUntil = 0;
  /** 초당 피해 (회장님 독대 계기판과 같은 셈 — 최근 3초 피해 / 3) */
  private dpsBk = [0, 0, 0];
  private dpsAt = 0;
  private dpsSec = -1;
  private nextGhost = 0;
  private pulled = false;
  private pressOn = false;
  private overSaid = false;
  private bubble: { img: Phaser.GameObjects.Image; t: number; dur: number } | null = null;
  private nameBox: { img: Phaser.GameObjects.Image; t: number } | null = null;
  private seen: Set<string>;
  private started = false;
  /** 개발 서버 화면 확인: 저절로 나오는 패턴·소환을 멈춘다 (__trench.hold) */
  private devHold = false;
  private readonly offs: (() => void)[] = [];

  constructor(private readonly h: TrenchHost) {
    this.gLow = h.scene.add.graphics().setDepth(DEPTH_LOW);
    this.gHigh = h.scene.add.graphics().setDepth(DEPTH_HIGH).setBlendMode(Phaser.BlendModes.ADD);
    // 압박 면담 어둠: 보스·책상 위 · 걷는 곳의 캐릭터·몬스터(깊이 = y ≥ FLOOR_Y0) 아래
    this.gPress = h.scene.add.graphics().setDepth(KYUL_FOOT + 4);
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_KEY(h.acct)) ?? "[]") as string[];
    } catch {
      seen = [];
    }
    this.seen = new Set(Array.isArray(seen) ? seen : []);
    // 개발 서버에서만: 주소창 콘솔로 체력·패턴·시간을 바로 맞춘다 (화면 확인용 — 운영 빌드에는 없다)
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      const w = window as unknown as { __trench?: unknown };
      w.__trench = {
        hp: (left: number) => {
          this.damage = Math.max(this.damage, Math.round(this.h.hp * (1 - Math.max(0, Math.min(1, left)))));
        },
        /** 판 시간 앞당기기 (초 — 단계·필살기 시각 확인용. 남은 시간 표시는 그대로) */
        skip: (sec: number) => {
          this.devSkipMs += Math.max(0, sec) * 1000;
        },
        cast: (id: KyulPatId, id2?: KyulPatId) => this.cast(id2 ? [id, id2] : [id], this.h.now()),
        /** 저절로 나오는 패턴·부하 소환 멈추기 (화면 확인 — 하나씩 불러 보려고) */
        hold: (on: boolean) => {
          this.devHold = on;
        },
        ghosts: () => this.summon(this.h.now()),
        /** 말풍선 화면 사각형 (CSS px — 자동 검사용) */
        bubble: () => {
          const im = this.bubble?.img;
          if (!im) return null;
          const cam = this.h.scene.cameras.main;
          const z = cam.zoom;
          const l = (im.x - im.displayWidth / 2 - cam.worldView.x) * z;
          const t = (im.y - im.displayHeight - cam.worldView.y) * z;
          return { l, t, r: l + im.displayWidth * z, b: t + im.displayHeight * z };
        },
        casts: () => ({ ...this.casts }),
        info: () => ({ damage: this.damage, hp: this.h.hp, phase: this.phase, elapsed: this.elapsed(this.h.now()), finals: this.picker.finals, ot: this.otUntil > this.h.now(), fx: this.fx.map((f) => f.k) }),
      };
      this.offs.push(() => delete w.__trench);
    }
  }

  // ── 바깥에서 묻는 것 ──

  /** 이동 배수 (회의에 끌려가는 동안 −50%) */
  moveMul(): number {
    return this.pulled ? 1 - KYUL_MEET_SLOW : 1;
  }
  /** 판 시작부터 지난 시간 ms (남은 시간 표시와 같은 시계 — 멈춤 동안은 안 흐른다) */
  private elapsed(now: number): number {
    return TRENCH_RUN_SEC * 1000 - Math.max(0, this.h.limitMs() - now) + this.devSkipMs;
  }
  get left(): number {
    return Math.max(0, 1 - this.damage / this.h.hp);
  }
  /** 보스 몬스터 자리에 넣은 피해 (HuntScene.hurtMonster) */
  dealt(m: TrenchMon, dmg: number): void {
    if (m !== this.mon || this.killed) return;
    this.damage += Math.max(0, dmg);
    this.dpsTick(this.h.now());
    this.dpsBk[this.dpsAt] += Math.max(0, dmg);
    this.h.arena.hurt();
  }
  /** 일반 사냥터 우두머리 막대 (RunHud) — 이름 자리에 단계·남은 체력(숫자 + %)·야근 모드 */
  bossBar(): { name: string; ratio: number; top?: boolean } | null {
    if (!this.started && !this.killed) return null;
    const ot = Math.max(0, this.otUntil - this.h.now());
    const hpLeft = `${trenchMan(Math.max(0, this.h.hp - this.damage))} (${(this.left * 100).toFixed(1)}%)`;
    const otS = Math.ceil(ot / 1000);
    // 좁은 화면(세로 폰)은 한 줄에 들어가게 줄여 쓴다 (390px에서 「… · 야근 모드 19초」까지 붙으면 두 줄이 됐다)
    if (this.h.scene.scale.width <= 560) return { name: `결재권자 · ${["1단계", "2단계", "3단계 분노"][this.phase]} · ${hpLeft}${ot > 0 ? ` · 야근 ${otS}초` : ""}`, ratio: this.left };
    const ph = ["1단계", "2단계", "3단계 · 분노"][this.phase];
    // 12/6 마지막 확인: PC는 위 줄 가운데 (일반 사냥터와 같은 막대 — 셋째 줄이면 보스 책상 「결재권자」 명패를 덮었다)
    return { name: `해구의 결재권자 · ${ph} · ${hpLeft}${ot > 0 ? ` · 야근 모드 ${otS}초` : ""}`, ratio: this.left, top: true };
  }
  isBoss(m: TrenchMon): boolean {
    return m === this.mon;
  }

  /** 초당 피해 칸 넘기기 (1초에 한 칸 — 3칸을 돈다) */
  private dpsTick(now: number): void {
    const sec = Math.floor(now / 1000);
    if (this.dpsSec < 0) this.dpsSec = sec;
    for (let i = 0; i < 3 && this.dpsSec < sec; i++) {
      this.dpsSec++;
      this.dpsAt = (this.dpsAt + 1) % 3;
      this.dpsBk[this.dpsAt] = 0;
    }
    this.dpsSec = Math.max(this.dpsSec, sec);
  }

  hud(cam: Phaser.Cameras.Scene2D.Camera): TrenchHud {
    const now = this.h.now();
    this.dpsTick(now);
    const z = cam.zoom;
    const p = this.h.player();
    return {
      leftMs: Math.max(0, this.h.limitMs() - now),
      damage: Math.round(this.damage),
      dps: Math.round(this.dpsBk.reduce((a, b) => a + b, 0) / 3),
      elapsedMs: Math.max(0, Math.round(this.elapsed(now))),
      hp: this.h.hp,
      left: this.left,
      phase: this.phase,
      overtimeMs: Math.max(0, this.otUntil - now),
      // 12/6 마지막 확인: 「처음 보는 기술」 상자가 보스 발밑 패턴 이름 띠(「⑦ 인사 발령 났습니다!」)를 덮었다 → 띠 높이(화면 px)만큼 더 아래부터
      bossBottom: (KYUL_FOOT + 3 - cam.worldView.y) * z + (this.nameBox ? this.nameBox.img.displayHeight * z : (this.h.skfx.mobile ? 28 : 34)) + 2,
      meTop: (p.y - 34 - cam.worldView.y) * z,
      meBottom: (p.y + 6 - cam.worldView.y) * z,
      press: this.pressOn,
      pulled: this.pulled,
    };
  }

  // ── 시작 ──

  start(): void {
    const now = this.h.now();
    // 보스 자리: 맞는 판정·피해 숫자·자동 스킬 조준이 사냥 그대로 돈다 (그림은 TrenchArena — 쓰러지지 않고 체력은 여기서 센다)
    const m = this.h.spawn("ds_kyul", KYUL_X, KYUL_FOOT - 2);
    if (m) {
      m.chair = true;
      m.noBar = true;
      m.boss = true;
      m.pats = [];
      m.st = { ...kyulStats(), maxHp: 1e12, speed: 0 };
      m.hp = m.st.maxHp;
      m.sprite.setVisible(false);
      this.mon = m;
    }
    // 판 시작 띠 (오버레이가 판 HUD를 띄운 뒤에 — 조금 늦게)
    this.h.scene.time.delayedCall(250, () => bridge.emit("trench:ui", { kind: "intro" }));
    // 12/6 들어가기 소리(trench:enter)는 입장 연출(game/deep/intro)이 장면에 맞춰 튼다
    this.h.scene.time.delayedCall(900, () => this.say("kyul:appear"));
    this.h.scene.time.delayedCall(1700, () => {
      bridge.emit("trench:ui", { kind: "phase", n: 1, name: TRENCH_PHASES[0].name, sub: TRENCH_PHASES[0].sub, reduced: this.h.reduced });
      this.talk(TRENCH_PHASES[0].line, 2.4);
    });
    this.nextAt = now + 4200;
    this.nextGhost = now + 9000;
    this.started = true;
  }

  private say(ev: DeepSoundEv): void {
    this.h.synth(`deep:${ev}`, deepSound(ev), 110);
  }

  // ── 매 프레임 ──

  update(dt: number): void {
    const now = this.h.now();
    const m = this.mon;
    if (m) {
      // 보스 자리는 움직이지 않고 쓰러지지 않는다
      m.x = KYUL_X;
      m.y = KYUL_FOOT - 2;
      m.kbx = m.kby = 0;
      m.hp = m.st.maxHp;
    }
    if (!this.started) return;
    if (this.deadAt === null && this.h.dead()) this.deadAt = now;
    // 판 끝 (시간)
    if (!this.overSaid && !this.killed && now >= this.h.limitMs() - 30) {
      this.overSaid = true;
      this.say("trench:timeup");
      bridge.emit("trench:ui", { kind: "over", text: "시간 종료!" });
      this.clearFx();
    }
    this.checkHold(now);
    // 처치
    if (!this.killed && this.damage >= this.h.hp) {
      this.killed = true;
      this.phase = 2;
      this.clearFx();
      this.say("trench:clear");
      this.h.arena.down();
      this.h.shake(500, 0.008);
      this.h.skfx.screenFlash(0xfff0c0, 0.5, 400);
      this.h.skfx.glow(KYUL_HEAD.x, KYUL_HEAD.y, 120, 0xffd060, 900, 0.3, 1);
      bridge.emit("trench:ui", { kind: "over", text: "처치!" });
      this.talk("…결재… 완료입니다.", 2.4);
      this.checkBoxes();
      if (m) m.sprite.setVisible(false);
      this.h.scene.time.delayedCall(600, () => this.h.victory());
    }
    if (this.killed || this.overSaid) {
      this.stepBubble(dt);
      return;
    }
    this.checkBoxes();
    this.checkPhase(now);
    // 야근 모드 끝
    if (this.otUntil && now >= this.otUntil) {
      this.otUntil = 0;
      this.h.arena.setMode(false, this.phase >= 2);
      this.h.float(KYUL_X, FLOOR_Y0 + 6, "야근 모드 끝", "#c8e0ff");
    }
    this.h.arena.setOpen(now < this.openUntil);
    // 부하 소환
    if (!this.devHold && now >= this.nextGhost && now >= this.pauseUntil && !this.h.dead()) {
      this.nextGhost = now + KYUL_GHOST_EVERY_MS;
      this.summon(now);
    }
    // 패턴
    if ((!this.devHold || this.picker.queued) && now >= this.nextAt && now >= this.pauseUntil && now >= this.castUntil && !this.h.dead()) this.pick(now);
    this.stepFx(now, dt);
    this.draw(now);
    this.stepBubble(dt);
  }

  /**
   * 12/6 「2분 30초 버틸 때마다 인장 1개」 알림 (2:30 · 5:00 — 서버 lib/deep/trenchRules trenchHoldSeals와 같은 시계: 게임 시간 = 판 끝 기록 시간,
   * 개발 「시간 앞당김」은 안 친다). 시간 종료 알림(over) 뒤에 띄운다 — over가 알림 줄을 비우므로. 처치는 결과 창에서 (남은 구간까지 2개)
   */
  private checkHold(now: number): void {
    if (this.killed || this.deadAt !== null) return;
    const n = this.overSaid ? TRENCH_HOLD_MAX : Math.min(TRENCH_HOLD_MAX, Math.floor(now / (TRENCH_HOLD_SEC * 1000)));
    while (this.holdN < n) {
      this.holdN++;
      bridge.emit("trench:ui", { kind: "hold", at: this.holdN * TRENCH_HOLD_SEC, seals: 1 });
      this.say("kyul:box60");
    }
  }

  private checkBoxes(): void {
    // 피해량 200만·500만·1,000만·2,000만·3,500만 (처치하면 넣은 피해 = 체력 5,000만이라 다 열린다)
    const dmg = Math.min(this.damage, this.h.hp);
    while (this.boxes < TRENCH_BOXES.length && (this.killed || dmg >= TRENCH_BOXES[this.boxes].dmg)) {
      const i = this.boxes++;
      const b = TRENCH_BOXES[i];
      bridge.emit("trench:ui", { kind: "box", at: b.dmg, pearls: b.pearls, points: b.points });
      this.say(`kyul:box${BOX_SOUND[i]}` as DeepSoundEv);
      const p = this.h.player();
      this.h.skfx.twinkle(p.x, p.y - 20, 8, 18, 0xffe080, 600, 0.6);
    }
  }

  private checkPhase(now: number): void {
    const el = this.elapsed(now);
    const ph = trenchPhaseAt(el);
    if (ph > this.phase) {
      this.phase = ph;
      this.clearFx();
      this.pauseUntil = now + TRENCH_PHASE_PAUSE_MS;
      this.nextAt = this.pauseUntil + 400;
      const info = TRENCH_PHASES[ph];
      this.talk(info.line, 2.4);
      this.openUntil = now + 900;
      bridge.emit("trench:ui", { kind: "phase", n: info.n, name: info.name, sub: info.sub, reduced: this.h.reduced });
      this.say(ph === 1 ? "kyul:phase2" : "kyul:phase3");
      this.h.skfx.screenFlash(ph === 2 ? 0xff3020 : 0xfff0d0, ph === 2 ? 0.35 : 0.22, 300);
      this.h.shake(260, 0.006);
      this.h.skfx.implode(KYUL_HEAD.x, KYUL_HEAD.y + 10, 90, ph === 2 ? 0xff5030 : 0xffd090, 600);
      if (ph === 2) this.h.arena.setMode(this.otUntil > now, true);
    }
    // 필살기 「전결 처리합니다」: 2:30·4:00에만 (지금 패턴이 끝나면 바로 — 한 판 최대 2번)
    this.picker.time(el);
  }

  // ── 패턴 고르기 ──

  private pick(now: number): void {
    // 줄 선 필살기가 먼저 (바로 전 시전이 필살기였으면 한 차례 미룬다), 아니면 필살기 뺀 7개를 섞은 주머니에서 하나씩 (3단계는 짝 하나 더)
    this.cast(this.picker.pick(this.phase), now);
  }

  private cast(ids: KyulPatId[], now: number): void {
    for (const id of ids) this.casts[id] = (this.casts[id] ?? 0) + 1;
    const dur = Math.max(...ids.map((id) => PAT_MS[id]));
    this.castUntil = now + dur;
    this.nextAt = now + dur + KYUL_GAP_MS[this.phase];
    this.openUntil = now + 1100;
    // 말풍선은 첫 패턴 대사 (인사 발령은 안전한 부서에 따라 바뀐다), 이름표는 둘 다
    // 12/6 운영자 2차: 인사 발령 칸은 판 네 구역에 흩어 깔고, 안전 칸은 3초 안에 닿을 수 있는 칸 중에서 고른다
    // 폰은 판 일부만 보인다 → 부서 칸은 화면에 보이는 바닥(아래 단축 칸 몫 20%는 빼고) 안에 깐다 (PC는 판 전체가 보여 그대로)
    const v = this.h.scene.cameras.main.worldView;
    const f0 = this.h.arena.floor;
    // 12/6 왼쪽 위 사냥 HUD 칸(피해 계기판이 붙어 길어졌다)·능력치 칸이 판 왼쪽을 덮는 좁은 PC(1024)는 그 오른쪽부터
    const z = this.h.scene.cameras.main.zoom;
    const floorTop = (f0.y0 - v.y) * z;
    const leftCover = this.hudBoxes().filter((b) => b.l < 40 && b.t < (v.height * z) / 2 && b.b > floorTop && b.r < (v.width * z) / 2);
    const coverX = leftCover.length ? v.x + Math.max(...leftCover.map((b) => b.r)) / z + 4 : -Infinity;
    const view = { x0: Math.max(f0.x0, v.x + 4, coverX), x1: Math.min(f0.x1, v.right - 4), y0: f0.y0, y1: Math.min(f0.y1, v.bottom - v.height * 0.2) };
    const area = view.x1 - view.x0 >= 200 && view.y1 - view.y0 >= 90 ? view : f0;
    const tCells = ids.includes("transfer") ? kyulTransferCells(area, Math.random) : null;
    const seen = (c: KyulRect) => c.x + c.w / 2 >= Math.max(v.x + 12, coverX) && c.x + c.w / 2 <= v.right - 12 && c.y >= v.y && c.y + c.h <= v.bottom - v.height * 0.2;
    const safe = tCells ? kyulTransferSafe(tCells, this.h.player(), Math.random, undefined, seen) : 0;
    const line = (id: KyulPatId) => (id === "transfer" ? transferLine(safe) : KYUL_PATS[id].line);
    this.talk(ids.map(line).join(" "), 2.2);
    this.showName(ids.map((id) => `${NUM[KYUL_PATS[id].n - 1]} ${KYUL_PATS[id].name}`).join(" + "));
    for (const id of ids) this.firstSeen(id);
    // 시전 연출: 이마 초롱이 번쩍 · 입에 빛이 모인다
    this.h.skfx.implode(KYUL_LAMP.x, KYUL_LAMP.y, 40, 0xffe090, 420);
    this.h.skfx.glow(KYUL_MOUTH.x, KYUL_MOUTH.y, 30, ids.includes("final") ? 0xff3020 : 0xffb060, 500, 0.2, 0.8);
    for (const id of ids) {
      this.say(`kyul-${id}:cast` as DeepSoundEv);
      this.start1(id, now, safe, tCells);
    }
  }

  private start1(id: KyulPatId, now: number, safe: number, tCells: KyulRect[] | null): void {
    const p = this.h.player();
    const f = this.h.arena.floor;
    switch (id) {
      case "approve": {
        // 나를 따라 빨간 「결재」 원 3번 → 도장 쾅, 마지막은 큰 도장 (시안: 한 번에 내 자리 + 둘레 여러 개가 같이 깔린다 — 단계가 오를수록 더)
        const extra = 1 + this.phase;
        for (let i = 0; i < 3; i++)
          this.later(i * 620, () => {
            const q = this.h.player();
            const big = i === 2;
            const t0 = this.h.now();
            const spots: { x: number; y: number; r: number; big: boolean }[] = [{ x: q.x, y: q.y - 4, r: big ? 44 : 28, big }];
            // 12/6 운영자 2차 「패턴이 한쪽에 몰린다」: 둘레 도장은 반은 내 둘레, 반은 판 전체 아무 데나 + 판 전체에 하나 더
            for (let k = 0; k < extra; k++) {
              const sp = k % 2 === 0 ? kyulSpotNear(f, { x: q.x, y: q.y - 4 }, Math.random, 70, 130, 6, 4) : kyulAnySpot(f, Math.random, 24, 14);
              spots.push({ x: sp.x, y: sp.y, r: 28, big: false });
            }
            const far = kyulAnySpot(f, Math.random, 24, 14);
            spots.push({ x: far.x, y: far.y, r: 28, big: false });
            for (const sp of spots) {
              const r = sp.r;
              const x = Phaser.Math.Clamp(sp.x, f.x0 + 6, f.x1 - 6);
              const y = Phaser.Math.Clamp(sp.y, f.y0 + 4, f.y1 - 2);
              const seal = this.h.scene.add.image(x, y, TTX.seal).setDepth(DEPTH_LOW + 1).setAlpha(0).setScale((r * 2) / 40, ((r * 2) / 40) * 0.62);
              this.fx.push({ k: "stamp", x, y, r, t0, at: t0 + (sp.big ? 1150 : 900) + Math.random() * 120, big: sp.big, img: null, seal, done: false });
            }
            this.h.sfx("warn", big ? 0.7 : 0.45);
          });
        break;
      }
      case "reject": {
        // 입에서 「반려」 서류가 나선으로 (단계가 높을수록 갈래가 많다)
        const arms = this.phase >= 2 ? 5 : this.phase >= 1 ? 4 : 4;
        const base = Math.random() * Math.PI * 2;
        const spin = (Math.random() < 0.5 ? -1 : 1) * 1.9;
        const n = 30;
        for (let i = 0; i < n; i++)
          this.later(260 + i * 105, () => {
            const t = i * 0.105;
            for (let a = 0; a < arms; a++) {
              const ang = base + spin * t + (a / arms) * Math.PI * 2;
              this.shoot(KYUL_MOUTH.x + Math.cos(ang) * 8, KYUL_MOUTH.y + 4 + Math.sin(ang) * 4, ang, 84);
            }
            if (i % 5 === 0) this.h.skfx.sparks(KYUL_MOUTH.x, KYUL_MOUTH.y + 4, 4, [0xffffff, 0xff6a5a], 90, { life: 300 });
          });
        this.later(260, () => this.say("kyul-reject:hit"));
        break;
      }
      case "press": {
        // 12/6 운영자 2차: 원 자리는 내 둘레·판 전체를 섞는다 (늘 가운데가 아니게). 남는 원은 더 작게, 다 좁혀진 뒤 천천히 움직인다
        const R = KYUL_PRESS_SAFE_R;
        const c0 = kyulMixSpot(f, p, Math.random, 0.5, 110, R + 8, R * 0.62 + 6);
        const cx = c0.x;
        const cy = c0.y;
        // 처음 원은 판 네 귀퉁이를 다 덮는 크기 (가운데가 아니어도 판 전체가 벽 밖에서 시작)
        const full = Math.max(...[f.x0, f.x1].flatMap((x) => [f.y0, f.y1].map((y) => Math.hypot(x - cx, (y - cy) / 0.62)))) * 1.04;
        const chair = this.h.scene.add.image(cx, cy + 6, TTX.chair).setOrigin(0.5, 1).setDepth(cy + 5).setAlpha(0);
        this.h.scene.tweens.add({ targets: chair, alpha: 1, duration: 300 });
        const a = Math.random() * Math.PI * 2;
        this.fx.push({ k: "press", t0: now, close: now + KYUL_PRESS_MS.close, hold: now + KYUL_PRESS_MS.hold, end: now + KYUL_PRESS_MS.end, cx, cy, full, vx: Math.cos(a) * KYUL_PRESS_MOVE, vy: Math.sin(a) * KYUL_PRESS_MOVE * 0.62, turnAt: now + KYUL_PRESS_MS.close + 1000, chair, tick: 0, hitSaid: false });
        this.h.skfx.screenTint(0x000814, 0.25, 600, KYUL_PRESS_MS.hold - 400, 800);
        break;
      }
      case "final": {
        // 거대한 「전결」 도장이 내려오고 바닥 전체가 빨개진다. 초록 서류함 몇 개만 안전 (구르기로 못 피한다)
        const n = this.picker.finals <= 1 ? 3 : 2;
        const cabs: { x: number; y: number; img: Phaser.GameObjects.Image }[] = [];
        for (let i = 0; i < n; i++) {
          let x = 0;
          let y = 0;
          for (let k = 0; k < 20; k++) {
            x = f.x0 + 30 + Math.random() * (f.x1 - f.x0 - 60);
            y = f.y0 + 26 + Math.random() * (f.y1 - f.y0 - 34);
            const far = Math.hypot(x - p.x, y - p.y) > 46;
            const apart = cabs.every((c) => Math.hypot(c.x - x, c.y - y) > 70);
            if (far && apart) break;
          }
          const img = this.h.scene.add.image(x, y + 4, TTX.cab).setOrigin(0.5, 1).setDepth(y + 4).setScale(0.2, 1.4).setAlpha(0);
          this.h.scene.tweens.add({ targets: img, scaleX: 1, scaleY: 1, alpha: 1, duration: 380, ease: "Back.easeOut", delay: i * 120 });
          cabs.push({ x, y, img });
        }
        // 바닥 한가운데 거대한 「전결」 도장 자국이 번져 오르고 (바닥 높이 — 캐릭터는 그 위), 마지막에 큰 도장이 위에서 내려온다
        const cxF = (f.x0 + f.x1) / 2;
        const cyF = (f.y0 + f.y1) / 2;
        const stamp = this.h.scene.add.image(cxF, cyF, TTX.final).setDepth(DEPTH_LOW + 2).setAlpha(0).setScale(0.6, 0.6 * 0.62);
        this.h.scene.tweens.add({ targets: stamp, alpha: 0.75, scaleX: 1.7, scaleY: 1.7 * 0.62, duration: 2400, ease: "Quad.easeOut" });
        this.later(2900, () => {
          const big = this.h.scene.add.image(cxF, cyF - 150, TTX.stampBig).setOrigin(0.5, 1).setScale(2.4).setDepth(DEPTH_HIGH + 4).setAlpha(0.95);
          this.h.scene.tweens.add({ targets: big, y: cyF + 6, duration: 560, ease: "Quad.easeIn", onComplete: () => this.h.scene.tweens.add({ targets: big, y: cyF - 60, alpha: 0, duration: 500, delay: 160, onComplete: () => big.destroy() }) });
        });
        this.fx.push({ k: "final", t0: now, at: now + 3500, cabs, stamp, done: false, count: 4 });
        this.h.skfx.screenTint(0x500008, 0.3, 500, 3000, 500);
        break;
      }
      case "overtime": {
        // 「야근 연장 결재서」 (부수면 끝 · 못 부수면 20초 야근 모드)
        // 12/6 운영자 2차: 결재서는 판 어디에나 (내 자리에서 90~220px — 달려가서 부숴야 한다)
        const spot = kyulSpotNear(f, p, Math.random, 90, 220, 24, 22);
        const x = spot.x;
        const y = spot.y;
        const mon = this.h.spawn("ds_ot_paper", x, y);
        if (!mon) break;
        // 결재서 체력: 기준 캐릭터(★67)가 약 3.5초에 부순다 — 방어·회피도 보스와 같게 (판마다 같은 값)
        const hp = KYUL_OT_DOC_HP;
        const ks = kyulStats();
        mon.st = { ...mon.st, maxHp: hp, atk: 0, speed: 0, def: ks.def, flee: ks.flee };
        mon.hp = hp;
        mon.pats = [];
        mon.minion = true;
        const label = this.h.scene.add.image(x, y - 26, labelTex(this.h.scene, "kyul-ot-label", "야근 연장 결재서", { px: 11, color: "#fff3c4", bg: "rgba(120,16,16,0.92)", border: "#ffd34a" })).setOrigin(0.5, 1).setDepth(DEPTH_HIGH + 1).setScale(this.ls());
        this.fx.push({ k: "ot", t0: now, mon, label, done: false });
        this.h.skfx.glow(x, y - 10, 40, 0xffd060, 500, 0.2, 0.9);
        this.h.skfx.sparks(KYUL_MOUTH.x, KYUL_MOUTH.y, 10, [0xffe8a0, 0xffffff], 140, { ang: Math.atan2(y - KYUL_MOUTH.y, x - KYUL_MOUTH.x), spread: 0.5 });
        break;
      }
      case "meeting": {
        // 둥근 회의 테이블이 내 자리에 깔리고 안쪽으로 끌려간다 (안에서는 계속 피해)
        // 12/6 운영자 2차: 대개 내 자리, 가끔 내 둘레 조금 떨어진 곳 (늘 같은 자리가 아니게)
        const at = Math.random() < 0.7 ? p : kyulSpotNear(f, p, Math.random, 40, 110, 40, 26);
        const x = Phaser.Math.Clamp(at.x, f.x0 + 40, f.x1 - 40);
        const y = Phaser.Math.Clamp(at.y, f.y0 + 26, f.y1 - 20);
        const sc = this.h.scene;
        const objs: Phaser.GameObjects.Image[] = [];
        const table = sc.add.image(x, y + 8, TTX.table).setOrigin(0.5, 0.5).setDepth(DEPTH_LOW + 3).setAlpha(0).setScale(0.3);
        sc.tweens.add({ targets: table, alpha: 1, scale: 1, duration: 420, ease: "Back.easeOut" });
        objs.push(table);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          const cx = x + Math.cos(a) * 44;
          const cy = y + 8 + Math.sin(a) * 26;
          const ch = sc.add.image(cx, cy, TTX.mchair).setDepth(cy).setAlpha(0);
          sc.tweens.add({ targets: ch, alpha: 1, duration: 300, delay: 120 + i * 50 });
          objs.push(ch);
        }
        const sign = sc.add.image(x, y - 34, labelTex(sc, "kyul-meet-sign", "회의 중", { px: 12, color: "#3a2408", bg: "#f2e4b0", border: "#8a5a2e" })).setOrigin(0.5, 1).setDepth(DEPTH_HIGH).setAlpha(0).setScale(this.ls());
        sc.tweens.add({ targets: sign, alpha: 1, y: y - 30, duration: 300, delay: 200 });
        objs.push(sign);
        this.fx.push({ k: "meet", t0: now, end: now + 4500, x, y: y + 8, objs, tick: 0, landed: false });
        break;
      }
      case "transfer": {
        // 부서 칸 4개 (영업·인사·총무·심해 파견) → 발령문 → 3초 뒤 발령난 칸만 안전, 그 밖 판 전체가 폭발
        // 12/6 운영자 2차: 칸은 예전 절반 넓이로 판 네 구역에 흩어 깐다 (lib/deep/trenchRules kyulTransferCells — cast에서 고른 것)
        const cells = tCells ?? kyulTransferCells(f, Math.random);
        const signs = cells.map((c, i) => this.h.scene.add.image(c.x + c.w / 2, c.y + 4, labelTex(this.h.scene, `kyul-dept-${i}`, KYUL_DEPTS[i], { px: 13, color: "#2a2a36", bg: "#d8d4c8", border: "#5a5a68" })).setOrigin(0.5, 0).setDepth(DEPTH_LOW + 4).setAlpha(0).setScale(this.ls(1.25)));
        for (const s of signs) this.h.scene.tweens.add({ targets: s, alpha: 1, duration: 260 });
        this.fx.push({ k: "transfer", t0: now, at: now + KYUL_TRANSFER_MS, safe, cells, signs, done: false, count: 4 });
        bridge.emit("trench:ui", { kind: "order", dept: KYUL_DEPTS[safe] });
        break;
      }
      case "line": {
        // 이마 초롱에서 빛줄 두 가닥 (담당→팀장→부장→결재권자) — 둘 사이 틈을 따라 돈다
        const dir = Math.random() < 0.5 ? 1 : -1;
        const a0 = Math.PI / 2 - dir * 1.15;
        const labels: Phaser.GameObjects.Image[] = [];
        for (let b = 0; b < 2; b++)
          LINE_STEPS.forEach((st, i) => {
            const img = this.h.scene.add.image(0, 0, labelTex(this.h.scene, `kyul-line-${st}`, st, { px: 11, color: i === 3 ? "#ffe8e0" : "#2a1a08", bg: i === 3 ? "#b81e1e" : "#fff0c0", border: i === 3 ? "#ffd34a" : "#c89a3a" })).setDepth(DEPTH_HIGH + 1).setAlpha(0);
            labels.push(img);
            void b;
          });
        // 12/6 운영자 2차 「피할 구멍 몇 개」: 빛줄 두 가닥이 같은 거리에서 끊긴 빈칸 2~3개 (초롱에서 거리 — 바닥 위를 지나는 거리 안에서 무작위)
        // 가장 먼 빈칸 = 바닥 아래 귀퉁이까지 거리 안 (빛줄은 비스듬히 쓸어서 아래 귀퉁이 쪽 바닥도 지난다)
        const holes = kyulLineHoles(Math.random, f.y0 - KYUL_LAMP.y + 14, Math.min(Math.hypot(Math.max(KYUL_LAMP.x - f.x0, f.x1 - KYUL_LAMP.x), f.y1 - KYUL_LAMP.y) - 24, 330));
        this.fx.push({ k: "line", t0: now, warn: now + 900, end: now + 5000, a0, gap: 0.82, dir, labels, tick: 0, holes });
        break;
      }
    }
  }

  private summon(now: number): void {
    // 판에 살아 있는 부하는 최대 KYUL_GHOST_MAX마리 (모자란 만큼만 부른다)
    const alive = this.h.mons().filter((m) => m.alive && m.id === "ds_wait_ghost").length;
    const n = Math.min(KYUL_GHOSTS[this.phase], KYUL_GHOST_MAX - alive);
    if (n <= 0) return;
    this.say("kyul:ghost");
    const st = towerMonsterStats("ds_wait_ghost", TRENCH_EQ_FLOOR);
    // 12/6 운영자 2차: 책상 옆이 아니라 판 가장자리 사방에서 (내 자리에서 90px 넘게)
    for (let i = 0; i < n; i++) {
      this.later(Math.floor(i / 2) * 180, () => {
        const at = kyulGhostSpot(this.h.arena.floor, this.h.player(), Math.random);
        const m = this.h.spawn("ds_wait_ghost", at.x, at.y);
        if (!m) return;
        m.st = { ...m.st, ...st, atk: this.h.ghostAtk() };
        m.hp = m.st.maxHp;
        m.minion = true;
        this.h.skfx.sparks(m.x, m.y - 8, 5, [0xf2ead3, 0xffffff], 70, { life: 300 });
      });
    }
    this.h.float(KYUL_X, FLOOR_Y0 + 2, "결재 대기 서류 유령 소환!", "#ffe8c0");
    void now;
  }

  // ── 미뤄 둔 일 (게임 시간) ──

  private laters: { at: number; fn: () => void }[] = [];
  private later(ms: number, fn: () => void): void {
    this.laters.push({ at: this.h.now() + ms, fn });
  }

  private shoot(x: number, y: number, a: number, speed: number): void {
    const img = this.h.scene.add.image(x, y, TTX.paper).setDepth(DEPTH_HIGH - 2).setRotation(Math.random() * 6);
    this.fx.push({ k: "shot", img, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, born: this.h.now(), life: 4200 });
  }

  // ── 처음 보는 기술 · 말풍선 · 이름표 (판교 회장님 판과 같은 그림) ──

  private firstSeen(id: KyulPatId): void {
    const key = kyulSeenKey(id);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    try {
      localStorage.setItem(SEEN_KEY(this.h.acct), JSON.stringify([...this.seen]));
    } catch {
      // 저장 못 해도 이번 판은 한 번만
    }
    const info = KYUL_PATS[id];
    bridge.emit("trench:ui", { kind: "caption", name: info.name, how: info.how });
  }

  private talk(text: string, dur: number): void {
    this.bubble?.img.destroy();
    const sc = this.h.scene;
    const img = sc.add.image(0, 0, bubbleTex(sc, `kyul-${text}`, text)).setOrigin(0.5, 1).setDepth(1e6 + 50);
    this.bubble = { img, t: 0, dur };
    this.stepBubble(0);
  }
  private boxAt = 0;
  private boxCache: { l: number; t: number; r: number; b: number }[] = [];
  /** 화면의 사냥 HUD 칸 사각형 (CSS px = 게임 화면 px — 말풍선이 피할 자리, 0.4초마다 다시 읽는다) */
  private hudBoxes(): { l: number; t: number; r: number; b: number }[] {
    const now = performance.now();
    if (now - this.boxAt < 400 || typeof document === "undefined") return this.boxCache;
    this.boxAt = now;
    const sel = ['[class*="hudBottom"] > *', '[class*="rpg-module"][class*="__boss"]', '[class*="hudPanel"]', '[class*="statBox"]', '[class*="statOpen"]', '[class*="topButtons"]', '[class*="huntTop"]', '[class*="trench-module"][class*="__side"]', '[class*="trench-module"][class*="__strip"]', "[role=note]"];
    const canvas = this.h.scene.game.canvas.getBoundingClientRect();
    this.boxCache = [...document.querySelectorAll(sel.join(","))]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 2 && r.height > 2)
      .map((r) => ({ l: r.left - canvas.left, t: r.top - canvas.top, r: r.right - canvas.left, b: r.bottom - canvas.top }));
    return this.boxCache;
  }

  private showName(name: string): void {
    this.nameBox?.img.destroy();
    const sc = this.h.scene;
    const img = sc.add.image(KYUL_X, KYUL_FOOT + 3, labelTex(sc, `nm-kyul-${name}`, `${name}!`, { color: "#fff0e0", stroke: "#2a0408", strokeW: 4, bg: "rgba(70,8,14,0.94)", border: "#ff5a3c", px: 18, padX: 8, padY: 4 })).setOrigin(0.5, 0).setDepth(1e6 + 49);
    this.nameBox = { img, t: 0 };
  }
  private stepBubble(dt: number): void {
    const z = this.h.zoom();
    const ts = 1 / Math.max(0.5, z);
    const cam = this.h.scene.cameras.main;
    const v = cam.worldView;
    if (this.bubble) {
      const b = this.bubble;
      b.t += dt || 1 / 60;
      const k = b.t < 0.1 ? 0.6 + (b.t / 0.1) * 0.5 : b.t < 0.22 ? 1.1 - ((b.t - 0.1) / 0.12) * 0.1 : 1;
      b.img.setScale(k * ts * (this.h.skfx.mobile ? 0.82 : 1)).setAlpha(b.t > b.dur - 0.25 ? Math.max(0, (b.dur - b.t) / 0.25) : 1);
      // 보스 머리 오른쪽 위 (화면 밖·오른쪽 위 순위 칸에 잘리지 않게 안쪽으로 — PC는 순위 칸 너비 약 310px를 뺀다)
      // 말풍선 자리: 보스 머리 오른쪽 위 → 왼쪽 옆 → 오른쪽 옆 → 책상 높이 왼쪽·오른쪽 중 사냥 HUD 칸(위 판·우두머리 막대·위 단추·단축 칸)과 안 겹치는 첫 자리
      const bw = b.img.displayWidth;
      const bh = b.img.displayHeight;
      const hw = bw / 2 + 2 * ts;
      const inX = (x: number) => (hw * 2 < v.width ? Math.min(Math.max(x, v.x + hw), v.x + v.width - hw) : x);
      const cands: [number, number][] = [
        [inX(KYUL_X + 46 + hw * 0.4), Math.min(Math.max(KYUL_HEAD.y - 4, v.y + bh + 4 * ts), KYUL_HEAD.y + 20)],
        [inX(KYUL_X - 58 - hw), KYUL_HEAD.y + 26],
        [inX(KYUL_X + 58 + hw), KYUL_HEAD.y + 26],
        [inX(KYUL_X - 58 - hw), KYUL_FOOT + 4],
        [inX(KYUL_X + 58 + hw), KYUL_FOOT + 4],
      ];
      const boxes = this.hudBoxes();
      const scr = ([x, y]: [number, number]) => ({ l: (x - bw / 2 - v.x) * z, t: (y - bh - v.y) * z, r: (x + bw / 2 - v.x) * z, b: (y - v.y) * z });
      const clear = (c: [number, number]) => {
        const q = scr(c);
        return q.t >= 0 && q.l >= 0 && q.r <= cam.width && !boxes.some((h) => q.l < h.r && h.l < q.r && q.t < h.b && h.t < q.b);
      };
      const pick = cands.find(clear) ?? cands[0];
      b.img.setPosition(pick[0], pick[1]);
      if (b.t >= b.dur) {
        b.img.destroy();
        this.bubble = null;
      }
    }
    if (this.nameBox) {
      const n = this.nameBox;
      n.t += dt || 1 / 60;
      const k = n.t < 0.12 ? 0.7 + (n.t / 0.12) * 0.3 : 1;
      n.img.setScale(k * ts * (this.h.skfx.mobile ? 0.82 : 1)).setAlpha(n.t > 1.7 ? Math.max(0, (2 - n.t) / 0.3) : 1);
      const hw = n.img.displayWidth / 2;
      if (hw * 2 < v.width) n.img.setX(Math.min(Math.max(KYUL_X, v.x + hw + 2 * ts), v.x + v.width - hw - 2 * ts));
      if (n.t >= 2) {
        n.img.destroy();
        this.nameBox = null;
      }
    }
  }

  // ── 패턴 판정 · 그림 ──

  /** 판 위 글자판 크기 (화면에서 늘 비슷한 크기 — 글자 11~13px × 이 배) */
  private ls(k = 1.15): number {
    return k / Math.max(1, this.h.zoom());
  }

  private atk(): number {
    return this.mon?.st.atk ?? kyulStats().atk;
  }
  /**
   * 패턴 피해 = 내 최대 HP의 pct (보스 공격력이 아니라 — 12/6 운영자 「★67이 한 방에 죽는다」: 야근 빌딩 130층 공격력은 입장 캐릭터를 한 번에 쓰러뜨렸다).
   * 낙법·무적·받는 피해 감소(패시브·세트·연계 생존)는 사냥 그대로 씬이 본다. 야근 모드 ×1.5
   */
  private hit(pct: number): boolean {
    return this.h.hitRaw(this.h.maxHp() * pct * kyulDmgMul(this.phase, this.otUntil > this.h.now()));
  }

  private stepFx(now: number, dt: number): void {
    if (this.laters.length) {
      const due = this.laters.filter((l) => l.at <= now);
      this.laters = this.laters.filter((l) => l.at > now);
      for (const l of due) l.fn();
    }
    const p = this.h.player();
    const py = p.y - 6;
    const f = this.h.arena.floor;
    this.pulled = false;
    this.pressOn = false;
    for (const e of this.fx) {
      switch (e.k) {
        case "stamp": {
          const k = Math.min(1, (now - e.t0) / (e.at - e.t0));
          e.seal.setAlpha(Math.min(0.9, 0.25 + k * 0.7));
          // 떨어지는 도장 (닿기 0.3초 전부터)
          if (!e.img && now >= e.at - 300) {
            e.img = this.h.scene.add.image(e.x, e.y - 90, e.big ? TTX.stampBig : TTX.stamp).setOrigin(0.5, 1).setDepth(DEPTH_HIGH + 3);
          }
          if (e.img && !e.done) {
            const q = Math.min(1, (now - (e.at - 300)) / 300);
            e.img.setY(e.y - 90 * (1 - q * q));
          }
          if (!e.done && now >= e.at) {
            e.done = true;
            const inside = Math.hypot((p.x - e.x) / e.r, (py - e.y) / (e.r * 0.62)) <= 1;
            if (inside) this.hit(e.big ? KYUL_DMG.approveBig : KYUL_DMG.approve);
            this.say(e.big ? "kyul-approve:big" : "kyul-approve:hit");
            this.h.shake(e.big ? 260 : 140, e.big ? 0.009 : 0.005);
            const fx = this.h.skfx;
            fx.ring(e.x, e.y, e.r * 2.2, 0xff4a3a, 420, 3);
            fx.ring(e.x, e.y, e.r * 1.4, 0xffe0c0, 300, 2, 40);
            fx.sparks(e.x, e.y, e.big ? 22 : 12, [0xff3a2a, 0xffffff, 0xffb0a0], e.big ? 220 : 150, { life: 420, flat: 0.6 });
            fx.light(e.x, e.y, e.r * 2, 0xff3020, 500, 0.7);
            fx.scar(e.x, e.y, e.r * 1.1, 0x8a0a14, 2600, 0.55, 0);
            if (e.big) {
              fx.screenFlash(0xff2a20, 0.22, 160);
              fx.glow(e.x, e.y - 10, 70, 0xffd0a0, 300, 0.2, 0.8);
              this.h.sfx("slam", 0.8);
            }
            // 잉크 자국 (판 위에 잠깐 남는다)
            const ink = this.h.scene.add.image(e.x, e.y, TTX.ink).setDepth(DEPTH_LOW - 2).setScale((e.r * 2.4) / 40, ((e.r * 2.4) / 40) * 0.9).setAlpha(0.85);
            this.h.scene.tweens.add({ targets: ink, alpha: 0, duration: 2400, delay: 600, onComplete: () => ink.destroy() });
            const img = e.img;
            if (img) this.h.scene.tweens.add({ targets: img, y: e.y - 40, alpha: 0, duration: 380, delay: 120, ease: "Quad.easeOut", onComplete: () => img.destroy() });
            e.img = null;
            this.h.scene.tweens.add({ targets: e.seal, alpha: 0, duration: 500, onComplete: () => e.seal.destroy() });
          }
          break;
        }
        case "shot": {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.img.setPosition(e.x, e.y).setRotation(e.img.rotation + dt * 5);
          if (e.y > f.y0 - 12 && Math.hypot(e.x - p.x, e.y - py) < 7) {
            if (this.hit(KYUL_DMG.paper)) e.life = 0;
          }
          if (e.x < f.x0 - 40 || e.x > f.x1 + 40 || e.y < -120 || e.y > f.y1 + 30) e.life = 0;
          break;
        }
        case "press": {
          // 12/6 운영자 2차: 다 좁혀진 뒤(좁힌 채 3초) 원이 천천히 움직인다 — 1~1.6초마다 방향을 바꾸고 판 가장자리에서 튕긴다
          if (now >= e.close && now < e.hold) {
            if (now >= e.turnAt) {
              const a = Math.random() * Math.PI * 2;
              e.vx = Math.cos(a) * KYUL_PRESS_MOVE;
              e.vy = Math.sin(a) * KYUL_PRESS_MOVE * 0.62;
              e.turnAt = now + 1000 + Math.random() * 600;
            }
            const R = KYUL_PRESS_SAFE_R;
            const bx0 = f.x0 + R * 0.8;
            const bx1 = f.x1 - R * 0.8;
            const by0 = f.y0 + R * 0.62 * 0.6;
            const by1 = f.y1 - R * 0.62 * 0.8;
            e.cx += e.vx * dt;
            e.cy += e.vy * dt;
            if (e.cx < bx0 || e.cx > bx1) {
              e.vx = -e.vx;
              e.cx = Phaser.Math.Clamp(e.cx, bx0, Math.max(bx0, bx1));
            }
            if (e.cy < by0 || e.cy > by1) {
              e.vy = -e.vy;
              e.cy = Phaser.Math.Clamp(e.cy, by0, Math.max(by0, by1));
            }
            e.chair.setPosition(e.cx, e.cy + 6).setDepth(e.cy + 5);
          }
          const r = this.pressR(e, now);
          this.pressOn = now < e.end;
          if (now >= e.close && !e.hitSaid) {
            e.hitSaid = true;
            this.say("kyul-press:hit");
            this.h.shake(200, 0.005);
          }
          const out = Math.hypot((p.x - e.cx) / r, (p.y - e.cy) / (r * 0.62)) > 1;
          if (out && now >= e.tick && now > e.t0 + 900) {
            e.tick = now + 500;
            this.h.drain(KYUL_DMG.press * this.h.pressMul * kyulDmgMul(this.phase, this.otUntil > now));
            this.h.float(p.x, p.y - 30, "수압!", "#8ad8ff");
          }
          // 벽 가장자리 거품
          if (!this.h.reduced && Math.random() < 0.5) {
            const a = Math.random() * Math.PI * 2;
            this.h.skfx.emit({ x: e.cx + Math.cos(a) * r, y: e.cy + Math.sin(a) * r * 0.62, tex: SKT.glow, tint: 0x40a0ff, life: 600, s0: 0.12, s1: 0.02, vy: -14, alpha: 0.7, depth: DEPTH_HIGH });
          }
          if (now >= e.end) {
            e.chair.destroy();
            e.end = -1;
          }
          break;
        }
        case "final": {
          const left = e.at - now;
          const c = Math.ceil(left / 1000);
          if (c < e.count && c >= 1) {
            e.count = c;
            this.h.float(p.x, p.y - 44, String(c), "#ff6a5a");
            this.h.sfx("tick", 0.6);
          }
          for (const cb of e.cabs) if (!this.h.reduced && Math.random() < 0.25) this.h.skfx.emit({ x: cb.x + (Math.random() - 0.5) * 14, y: cb.y, tex: SKT.glow, tint: 0x40ff80, life: 700, s0: 0.15, s1: 0.03, vy: -30, alpha: 0.8 });
          if (!e.done && now >= e.at) {
            e.done = true;
            const safe = e.cabs.some((cb) => Math.hypot((p.x - cb.x) / 16, (p.y - cb.y) / 12) <= 1);
            if (!safe) this.h.drain(KYUL_DMG.final * kyulDmgMul(this.phase, this.otUntil > now));
            else this.h.float(p.x, p.y - 30, "안전!", "#8aff9a");
            this.say("kyul-final:hit");
            const fx = this.h.skfx;
            fx.screenFlash(0xffffff, 0.6, 360);
            this.h.shake(520, 0.014);
            const cx = (f.x0 + f.x1) / 2;
            const cy = (f.y0 + f.y1) / 2;
            for (let i = 0; i < 4; i++) fx.ring(cx, cy, 120 + i * 60, i % 2 ? 0xffe0c0 : 0xff3020, 500 + i * 120, 3, i * 70);
            fx.sparks(cx, cy, 40, [0xff2a1a, 0xffffff, 0xffd0a0], 320, { life: 600 });
            for (let i = 0; i < 10; i++) fx.scar(f.x0 + Math.random() * (f.x1 - f.x0), f.y0 + Math.random() * (f.y1 - f.y0), 16 + Math.random() * 18, 0x8a0a14, 3000, 0.5, i * 30);
            e.stamp.setAlpha(1).setTint(0xff5040);
            this.h.scene.tweens.add({ targets: e.stamp, alpha: 0, scaleX: 2.1, scaleY: 2.1 * 0.62, duration: 1400, delay: 300, onComplete: () => e.stamp.destroy() });
            for (const cb of e.cabs) this.h.scene.tweens.add({ targets: cb.img, alpha: 0, duration: 600, delay: 500, onComplete: () => cb.img.destroy() });
          }
          break;
        }
        case "ot": {
          const left = KYUL_OT_DOC_MS - (now - e.t0);
          e.label.setPosition(e.mon.x, e.mon.y - 24 - Math.sin(now / 200) * 1.5);
          e.mon.y = e.mon.y + Math.sin(now / 300) * 0.05;
          if (!e.mon.alive && !e.done) {
            e.done = true;
            e.label.destroy();
            this.say("kyul-overtime:hit");
            this.h.float(e.mon.x, e.mon.y - 30, "결재서 파기!", "#ffe070");
            this.h.skfx.sparks(e.mon.x, e.mon.y - 10, 16, [0xffffff, 0xf2ead3, 0xff5a4a], 160, { life: 500 });
          } else if (!e.done && left <= 0) {
            e.done = true;
            e.label.destroy();
            this.h.removeMob(e.mon);
            this.otUntil = now + KYUL_OT_MS;
            this.h.arena.setMode(true, this.phase >= 2);
            this.say("kyul-overtime:fail");
            this.talk("오늘 집에 갈 생각 없죠?", 2);
            this.h.skfx.screenTint(0x10002a, 0.3, 300, 600, 900);
            bridge.emit("trench:ui", { kind: "ot" });
          }
          break;
        }
        case "meet": {
          const R = 70;
          const k = Math.min(1, (now - e.t0) / 420);
          if (!e.landed && k >= 1) {
            e.landed = true;
            this.say("kyul-meeting:hit");
            this.h.shake(140, 0.004);
          }
          const d = Math.hypot(p.x - e.x, (p.y - e.y) / 0.62);
          if (e.landed && d < R && now < e.end) {
            this.pulled = true;
            const pull = 30 * dt;
            const dx = e.x - p.x;
            const dy = e.y - p.y;
            const L = Math.hypot(dx, dy) || 1;
            this.h.pull((dx / L) * Math.min(pull, L), (dy / L) * Math.min(pull, L));
            if (d < 36 && now >= e.tick) {
              e.tick = now + 500;
              this.hit(KYUL_DMG.meeting);
            }
          }
          // 빨려 드는 서류 (궤도 입자)
          if (!this.h.reduced && e.landed && now < e.end && Math.random() < 0.6) this.h.skfx.emit({ x: e.x, y: e.y, tex: TTX.paperBit, add: false, life: 900, s0: 1, s1: 0.4, orb: { ox: e.x, oy: e.y, r: R, a: Math.random() * 6.28, v: 3.2, dr: -R * 0.9, flat: 0.62 }, depth: DEPTH_HIGH - 3 });
          if (now >= e.end && e.end > 0) {
            e.end = -1;
            for (const o of e.objs) this.h.scene.tweens.add({ targets: o, alpha: 0, duration: 400, onComplete: () => o.destroy() });
          }
          break;
        }
        case "transfer": {
          const c = Math.ceil((e.at - now) / 1000);
          if (c < e.count && c >= 1) {
            e.count = c;
            const sc = e.cells[e.safe];
            this.h.float(sc.x + sc.w / 2, sc.y + sc.h / 2, String(c), "#fff0c0");
            this.h.sfx("tick", 0.5);
          }
          if (!e.done && now >= e.at) {
            e.done = true;
            const sc = e.cells[e.safe];
            const inSafe = kyulInCell(sc, p);
            if (!inSafe) this.h.drain(KYUL_DMG.transfer * kyulDmgMul(this.phase, this.otUntil > now));
            this.say("kyul-transfer:hit");
            this.h.shake(320, 0.01);
            // 12/6 운영자 2차: 발령난 칸 밖 판 전체가 터진다 (칸 밖 아무 데나 폭발 여러 개)
            this.h.skfx.twinkle(sc.x + sc.w / 2, sc.y + sc.h / 2, 10, Math.min(sc.w, sc.h) / 2, 0x8aff9a, 600, 0.6);
            for (let j = 0, n = 0; j < 40 && n < (this.h.reduced ? 6 : 14); j++) {
              const q = kyulAnySpot(f, Math.random, 10, 6);
              if (kyulInCell({ x: sc.x - 12, y: sc.y - 10, w: sc.w + 24, h: sc.h + 20 }, q)) continue;
              this.h.skfx.glow(q.x, q.y, 26 + Math.random() * 20, 0xff4a20, 420, 0.2, 0.9, undefined, n * 30);
              this.h.skfx.sparks(q.x, q.y, 6, [0xffd040, 0xff3a1a, 0xffffff], 160, { life: 380, delay: n * 30 });
              n++;
            }
            this.h.skfx.light((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, (f.x1 - f.x0) / 2, 0xff3010, 500, 0.8);
            bridge.emit("trench:ui", { kind: "order", dept: null });
            for (const s of e.signs) this.h.scene.tweens.add({ targets: s, alpha: 0, duration: 500, delay: 300, onComplete: () => s.destroy() });
            e.at = now + 600;
          }
          break;
        }
        case "line": {
          const on = now >= e.warn && now < e.end;
          if (on && now >= e.tick) {
            const angs = this.lineAngles(e, now);
            for (const a of angs) {
              const ax = Math.cos(a);
              const ay = Math.sin(a);
              const rx = p.x - KYUL_LAMP.x;
              const ry = py - KYUL_LAMP.y;
              const along = rx * ax + ry * ay;
              const perp = Math.abs(rx * ay - ry * ax);
              // 빛줄이 끊긴 빈칸에 서 있으면 안 맞는다
              if (along > 40 && perp < 7 && !kyulInHole(e.holes, along)) {
                e.tick = now + 600;
                if (this.hit(KYUL_DMG.line)) this.say("kyul-line:hit");
                break;
              }
            }
          }
          // 결재 칸 이름표 (빛줄 위를 따라 간다)
          const angs = this.lineAngles(e, now);
          const k = now < e.warn ? 0 : Math.min(1, (now - e.warn) / 200);
          e.labels.forEach((img, i) => {
            const b = Math.floor(i / LINE_STEPS.length);
            const s = i % LINE_STEPS.length;
            const dist = 70 + s * 52;
            img.setPosition(KYUL_LAMP.x + Math.cos(angs[b]) * dist, KYUL_LAMP.y + Math.sin(angs[b]) * dist).setAlpha(now < e.end ? k : Math.max(0, 1 - (now - e.end) / 300)).setScale(this.ls(1.6));
          });
          if (now >= e.end + 320) {
            for (const l of e.labels) l.destroy();
            e.end = -1;
          }
          break;
        }
      }
    }
    // 끝난 것 걷기
    this.fx = this.fx.filter((e) => {
      switch (e.k) {
        case "stamp":
          return !e.done || !!e.img;
        case "shot":
          if (now - e.born >= e.life || e.life === 0) {
            e.img.destroy();
            return false;
          }
          return true;
        case "press":
          return e.end > 0;
        case "final":
          return !e.done;
        case "ot":
          return !e.done;
        case "meet":
          return e.end > 0;
        case "transfer":
          return !e.done || now < e.at;
        case "line":
          return e.end > 0;
      }
      return false;
    });
  }

  private pressR(e: Extract<Fx, { k: "press" }>, now: number): number {
    const full = e.full;
    const safe = KYUL_PRESS_SAFE_R;
    if (now < e.close) return full + (safe - full) * Phaser.Math.Easing.Quadratic.InOut(Math.max(0, (now - e.t0) / (e.close - e.t0)));
    if (now < e.hold) return safe;
    return safe + (full - safe) * Math.min(1, (now - e.hold) / (e.end - e.hold));
  }

  private lineAngles(e: Extract<Fx, { k: "line" }>, now: number): [number, number] {
    const t = Math.max(0, now - e.warn) / 1000;
    const a = e.a0 + e.dir * Math.min(t, 4.1) * 0.56;
    return [a, a + e.dir * e.gap];
  }

  private draw(now: number): void {
    const g = this.gLow.clear();
    const hg = this.gHigh.clear();
    this.gPress.clear();
    const f = this.h.arena.floor;
    for (const e of this.fx) {
      switch (e.k) {
        case "stamp": {
          if (e.done) break;
          const k = Math.min(1, (now - e.t0) / (e.at - e.t0));
          g.fillStyle(0xe8202a, 0.16 + 0.3 * k);
          g.fillEllipse(e.x, e.y, e.r * 2, e.r * 1.24);
          g.lineStyle(2, 0xff4a3a, 0.9);
          g.strokeEllipse(e.x, e.y, e.r * 2, e.r * 1.24);
          // 안쪽으로 좁아드는 고리 (닿는 때)
          g.lineStyle(1, 0xffd0c0, 0.8);
          g.strokeEllipse(e.x, e.y, e.r * 2 * (1 - k) + 2, (e.r * 2 * (1 - k) + 2) * 0.62);
          // 도장 그림자
          g.fillStyle(0x000000, 0.25 + 0.35 * k);
          g.fillEllipse(e.x, e.y, e.r * 0.9 * (0.4 + k * 0.6), e.r * 0.5 * (0.4 + k * 0.6));
          break;
        }
        case "press": {
          const r = this.pressR(e, now);
          // 판 가장자리부터 조여 오는 시커먼 수압 벽 (안쪽 타원만 남는다)
          // 안쪽 타원과 아주 큰 바깥 타원 사이를 조각으로 칠한다 (두꺼운 선 대신 — 어느 렌더러에서도 같은 모양)
          // 시안처럼 보스까지 어둠에 잠긴다 (보스·책상 위 · 캐릭터·몬스터 아래 층)
          const pg = this.gPress;
          const N = 48;
          const L = 700;
          pg.fillStyle(0x020410, 0.86);
          for (let i = 0; i < N; i++) {
            const a0 = (i / N) * Math.PI * 2;
            const a1 = ((i + 1.05) / N) * Math.PI * 2;
            pg.fillPoints(
              [
                new Phaser.Geom.Point(e.cx + Math.cos(a0) * r, e.cy + Math.sin(a0) * r * 0.62),
                new Phaser.Geom.Point(e.cx + Math.cos(a0) * (r + L), e.cy + Math.sin(a0) * (r + L)),
                new Phaser.Geom.Point(e.cx + Math.cos(a1) * (r + L), e.cy + Math.sin(a1) * (r + L)),
                new Phaser.Geom.Point(e.cx + Math.cos(a1) * r, e.cy + Math.sin(a1) * r * 0.62),
              ],
              true,
            );
          }
          pg.lineStyle(10, 0x0a2a5a, 0.55);
          pg.strokeEllipse(e.cx, e.cy, r * 2 + 8, r * 1.24 + 8);
          // 수압 벽 가장자리: 시안처럼 지직거리는 푸른 전기 테두리
          pg.lineStyle(2, 0x6ac8ff, 0.95);
          pg.beginPath();
          for (let i = 0; i <= 72; i++) {
            const a = (i / 72) * Math.PI * 2;
            const j = 1 + (Math.sin(a * 9 + now / 70) * 0.5 + Math.sin(a * 23 - now / 45) * 0.5) * 0.035;
            const x = e.cx + Math.cos(a) * r * j;
            const y = e.cy + Math.sin(a) * r * 0.62 * j;
            if (i === 0) pg.moveTo(x, y);
            else pg.lineTo(x, y);
          }
          pg.strokePath();
          hg.lineStyle(3, 0x3a8aff, 0.3 + 0.2 * Math.sin(now / 90));
          hg.strokeEllipse(e.cx, e.cy, r * 2 + 4, r * 1.24 + 4);
          break;
        }
        case "final": {
          const k = Math.min(1, (now - e.t0) / (e.at - e.t0));
          const pulse = 0.5 + 0.5 * Math.sin(now / (k > 0.7 ? 60 : 120));
          g.fillStyle(0xd81a1a, 0.18 + 0.22 * k + 0.08 * pulse);
          g.fillRect(f.x0 - 40, f.y0 - 6, f.x1 - f.x0 + 80, f.y1 - f.y0 + 40);
          for (const cb of e.cabs) {
            g.fillStyle(0x0a3a14, 0.85);
            g.fillEllipse(cb.x, cb.y, 34, 22);
            g.lineStyle(2, 0x5aff8a, 0.9);
            g.strokeEllipse(cb.x, cb.y, 34 + pulse * 4, 22 + pulse * 3);
            hg.fillStyle(0x30ff70, 0.12 + 0.12 * pulse);
            hg.fillEllipse(cb.x, cb.y - 8, 30, 30);
          }
          break;
        }
        case "ot": {
          const left = Math.max(0, 1 - (now - e.t0) / KYUL_OT_DOC_MS);
          g.lineStyle(3, 0x2a0a0a, 0.7);
          g.strokeCircle(e.mon.x, e.mon.y - 9, 16);
          g.lineStyle(3, left > 0.35 ? 0xffd040 : 0xff3a2a, 1);
          g.beginPath();
          g.arc(e.mon.x, e.mon.y - 9, 16, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2, false);
          g.strokePath();
          break;
        }
        case "meet": {
          const R = 70;
          const k = Math.min(1, (now - e.t0) / 420);
          g.fillStyle(0xc89a3a, 0.08 * k);
          g.fillEllipse(e.x, e.y, R * 2, R * 1.24);
          g.lineStyle(3, 0xf0c050, 0.75 * k);
          g.strokeEllipse(e.x, e.y, R * 2, R * 1.24);
          g.fillStyle(0xff4a2a, 0.12 * k);
          g.fillEllipse(e.x, e.y, 72, 44);
          g.lineStyle(1, 0xffe090, 0.6 * k);
          const rr = (R * (1 - ((now / 900) % 1))) * 2;
          g.strokeEllipse(e.x, e.y, rr, rr * 0.62);
          hg.lineStyle(2, 0xffc040, 0.25 * k);
          hg.strokeEllipse(e.x, e.y, R * 2 + 6, R * 1.24 + 6);
          break;
        }
        case "transfer": {
          // 12/6 운영자 2차: 발령난 칸(초록) 밖 판 전체가 빨간 위험 블록. 다른 부서 칸은 빨간 테두리로 남는다
          const k = Math.min(1, (now - e.t0) / KYUL_TRANSFER_MS);
          const boom = e.done;
          const sc = e.cells[e.safe];
          const shown = boom || k > 0.12;
          // 걷는 곳 밖 바닥 그림(판 양옆·아래)까지 화면 전체 바닥을 덮는다
          const X0 = ART_X0;
          const X1 = TRENCH_W - ART_X0;
          const Y0 = f.y0 - 6;
          const Y1 = TRENCH_H + 160;
          const red = (col: number, al: number) => {
            g.fillStyle(col, al);
            if (!shown) {
              g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
              return;
            }
            g.fillRect(X0, Y0, X1 - X0, sc.y - Y0);
            g.fillRect(X0, sc.y + sc.h, X1 - X0, Y1 - sc.y - sc.h);
            g.fillRect(X0, sc.y, sc.x - X0, sc.h);
            g.fillRect(sc.x + sc.w, sc.y, X1 - sc.x - sc.w, sc.h);
          };
          if (boom) {
            red(0xff3a1a, 0.5 * Math.max(0, (e.at - now) / 600));
            g.fillStyle(0x30d060, 0.35);
            g.fillRect(sc.x, sc.y, sc.w, sc.h);
            break;
          }
          const pulse = 0.5 + 0.5 * Math.sin(now / (k > 0.7 ? 60 : 120));
          red(0xd81a1a, 0.16 + 0.22 * k + 0.06 * pulse);
          e.cells.forEach((c, i) => {
            const safe = i === e.safe && shown;
            if (safe) {
              g.fillStyle(0x2a8a4a, 0.34);
              g.fillRect(c.x, c.y, c.w, c.h);
              g.lineStyle(2, 0x5aff8a, 0.95);
              g.strokeRect(c.x, c.y, c.w, c.h);
              hg.fillStyle(0x30ff70, 0.08 + 0.1 * pulse);
              hg.fillRect(c.x + 2, c.y + 2, c.w - 4, c.h - 4);
              return;
            }
            g.fillStyle(0x5a0a0a, 0.2);
            g.fillRect(c.x, c.y, c.w, c.h);
            g.lineStyle(2, 0xff5a4a, 0.9);
            g.strokeRect(c.x, c.y, c.w, c.h);
          });
          break;
        }
        case "line": {
          const angs = this.lineAngles(e, now);
          const warn = now < e.warn;
          const fade = now > e.end ? Math.max(0, 1 - (now - e.end) / 300) : 1;
          const L0 = KYUL_LAMP;
          // 12/6 운영자 2차: 빈칸 둘레 (초롱에서 같은 거리) — 빛줄이 쓸고 갈 바닥에 초록 점선으로 미리 보인다
          const sweep = [e.a0, e.a0 + e.dir * (4.1 * 0.56 + e.gap)];
          const aLo = Math.min(...sweep);
          const aHi = Math.max(...sweep);
          for (const h of e.holes) {
            const steps = 40;
            for (let i = 0; i < steps; i += 2) {
              const a1 = aLo + ((aHi - aLo) * i) / steps;
              const a2 = aLo + ((aHi - aLo) * (i + 1)) / steps;
              const p1 = { x: L0.x + Math.cos(a1) * h, y: L0.y + Math.sin(a1) * h };
              const p2 = { x: L0.x + Math.cos(a2) * h, y: L0.y + Math.sin(a2) * h };
              if (p1.y < f.y0 - 2 && p2.y < f.y0 - 2) continue;
              g.lineStyle(2, 0x5aff8a, 0.55 * fade);
              g.lineBetween(p1.x, p1.y, p2.x, p2.y);
            }
          }
          const len = 520;
          angs.forEach((a) => {
            const holes = [...e.holes].sort((x, y) => x - y);
            // 빛줄 토막 (빈칸을 뺀 구간들)
            const segs: [number, number][] = [];
            let s0 = 0;
            for (const h of holes) {
              segs.push([s0, Math.max(s0, h - KYUL_LINE_HOLE)]);
              s0 = h + KYUL_LINE_HOLE;
            }
            segs.push([s0, len]);
            const ax = Math.cos(a);
            const ay = Math.sin(a);
            if (warn) {
              g.lineStyle(1, 0xff5a3a, 0.8);
              for (const [u0, u1] of segs) g.lineBetween(L0.x + ax * u0, L0.y + ay * u0, L0.x + ax * u1, L0.y + ay * u1);
            }
            // 빈칸 표시 (빛줄 위 끊긴 자리 양 끝 초록 눈금 + 초록 빛)
            for (const h of holes) {
              const nx0 = -ay;
              const ny0 = ax;
              for (const u of [h - KYUL_LINE_HOLE, h + KYUL_LINE_HOLE]) {
                const cx = L0.x + ax * u;
                const cy = L0.y + ay * u;
                g.lineStyle(2, 0x5aff8a, 0.95 * fade);
                g.lineBetween(cx - nx0 * 12, cy - ny0 * 12, cx + nx0 * 12, cy + ny0 * 12);
              }
              if (!warn) {
                hg.fillStyle(0x30ff70, 0.18 * fade);
                hg.fillCircle(L0.x + ax * h, L0.y + ay * h, KYUL_LINE_HOLE * 0.8);
              }
            }
            if (warn) return;
            const nx = -Math.sin(a);
            const ny = Math.cos(a);
            const band = (w: number, col: number, al: number) => {
              hg.fillStyle(col, al * fade);
              for (const [u0, u1] of segs) {
                if (u1 - u0 < 1) continue;
                const w0 = w * (0.3 + (0.7 * u0) / len);
                const w1 = w * (0.3 + (0.7 * u1) / len);
                hg.fillPoints(
                  [
                    new Phaser.Geom.Point(L0.x + ax * u0 + nx * w0, L0.y + ay * u0 + ny * w0),
                    new Phaser.Geom.Point(L0.x + ax * u1 + nx * w1, L0.y + ay * u1 + ny * w1),
                    new Phaser.Geom.Point(L0.x + ax * u1 - nx * w1, L0.y + ay * u1 - ny * w1),
                    new Phaser.Geom.Point(L0.x + ax * u0 - nx * w0, L0.y + ay * u0 - ny * w0),
                  ],
                  true,
                );
              }
            };
            band(26, 0xffa030, 0.18);
            band(15, 0xffd070, 0.35);
            band(7, 0xfff4d0, 0.85);
            band(1.5, 0xffffff, 1);
            if (!this.h.reduced && Math.random() < 0.5) {
              const d = 40 + Math.random() * 300;
              if (!holes.some((h) => Math.abs(d - h) < KYUL_LINE_HOLE))
                this.h.skfx.emit({ x: KYUL_LAMP.x + Math.cos(a) * d, y: KYUL_LAMP.y + Math.sin(a) * d, tex: SKT.star, tint: 0xfff0b0, life: 400, s0: 0.35, s1: 0.05, vx: nx * 20, vy: ny * 20, depth: DEPTH_HIGH + 1 });
            }
          });
          break;
        }
        default:
          break;
      }
    }
  }

  /** 판이 끝났다 (결과 창 — 말풍선·이름표·패턴을 걷는다) */
  end(): void {
    this.clearFx();
    this.bubble?.img.destroy();
    this.nameBox?.img.destroy();
    this.bubble = this.nameBox = null;
    this.started = false;
  }

  private clearFx(): void {
    for (const e of this.fx) {
      switch (e.k) {
        case "stamp":
          e.seal.destroy();
          e.img?.destroy();
          break;
        case "shot":
          e.img.destroy();
          break;
        case "press":
          e.chair.destroy();
          break;
        case "final":
          e.stamp.destroy();
          for (const c of e.cabs) c.img.destroy();
          break;
        case "ot":
          e.label.destroy();
          if (e.mon.alive) this.h.removeMob(e.mon);
          break;
        case "meet":
          for (const o of e.objs) o.destroy();
          break;
        case "transfer":
          for (const s of e.signs) s.destroy();
          bridge.emit("trench:ui", { kind: "order", dept: null });
          break;
        case "line":
          for (const l of e.labels) l.destroy();
          break;
      }
    }
    this.fx = [];
    this.laters = [];
    this.pulled = false;
    this.pressOn = false;
    this.castUntil = 0;
    this.gLow.clear();
    this.gHigh.clear();
    this.gPress.clear();
  }

  destroy(): void {
    this.clearFx();
    this.bubble?.img.destroy();
    this.nameBox?.img.destroy();
    this.bubble = this.nameBox = null;
    this.gLow.destroy();
    this.gHigh.destroy();
    this.gPress.destroy();
    for (const o of this.offs) o();
  }
}

/** 보스 이름 (HUD) */
export const KYUL_NAME = MONSTERS.ds_kyul.name;
