import * as Phaser from "phaser";
import type { ArenaLike } from "../../chairman/arena";
import { CORAL_DIR_VEC, type CoralDir } from "@/lib/deep/coralRules";
import { CORAL_TEX, ensureCoralTextures } from "./coralArt";
import { CORAL_BOSS_ROOM, CORAL_H, CORAL_PT_RX, CORAL_PT_RY, CORAL_PTS, CORAL_SPAWN_TURN, CORAL_START, CORAL_W, CORAL_LANE_DIST, CORAL_LANES, CORAL_WHIRL_PULL_R, CORAL_WHIRL_R, coralBfs, coralDirAt, coralEntries, CoralFlow, CoralMaze, coralSpawnPick, inRect, NX, NY, TILE, type Rect } from "./coralMap";

// 12/6 산호 미로 바닥 (사냥터 Arena 대신 HuntScene이 쓴다 — 유람선 ShipArena와 같은 자리).
// 판 시드로 판 미로(coralMap CoralMaze) 위를 걷는다: 벽 칸은 못 지나가고, 몬스터는 32px 칸 길찾기로 미로를 돌아온다.
// 운영자 「시야 제한」: 내 둘레만 보이고 나머지는 어둠 (산호가 빛나는 곳·소라 등대 빛은 어둠 위로 은은하게 보인다). 가 본 곳은 작은 지도에 밝혀진다.

type Pt = { x: number; y: number };
const D_FLOOR = -1000;
const D_GROUND = -900;
const D_LIGHT = 1e5;
const D_FOG = 1e5 + 30;
/** 시야: 이만큼은 다 보이고(px) 바깥으로 점점 어두워진다 (시야 끝 반지름에 대한 비율로 — 끝 반지름은 화면에 맞춘다) */
export const CORAL_SIGHT = 52;
const SIGHT_FADE = 96;
/**
 * 시야 끝(완전히 어두워지는 곳) 반지름 = 보이는 판 짧은 변 × 이만큼, 월드 px로 [SIGHT_MIN, SIGHT_MAX] 안 (12/6 3차: 배율이 낮아져도 큰 화면만 더 멀리 보지 않게)
 * 대왕문어가 나와 있고 내가 그 방에 있으면 BOSS_SIGHT_SCALE배로 천천히 넓힌다.
 *  12/6 3차 운영자 「갑자기 시야가 엄청 밝아지는 부분」: 예전엔 대왕문어 방에 들어서기만 하면(거점 가는 길에 지나가도) 2.4배로 0.3초 만에 넓어져 화면이 거의 다 밝아졌다
 */
const SIGHT_OF_VIEW = 0.5;
const SIGHT_MIN = 96;
const SIGHT_MAX = 128;
const BOSS_SIGHT_SCALE = 1.45;
/** 시야가 바뀌는 빠르기 (1초에 남은 차이의 이만큼 — 약 1.5초에 거의 다) */
const SIGHT_EASE = 1.6;
/** 가 본 곳 (작은 지도) — 내 둘레 이 칸 수까지 밝힌다 */
const REVEAL = 3;

export type PointState = "idle" | "next" | "active" | "done";

export class CoralArena implements ArenaLike {
  readonly maze: CoralMaze;
  /** 가 본 칸 (1 = 밝혀짐) — 작은 지도 */
  readonly seen = new Uint8Array(NX * NY);
  /** 막힌 곳이 바뀔 때마다 +1 (길찾기 다시) */
  ver = 0;
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly beams: Phaser.GameObjects.TileSprite[] = [];
  private readonly motes: { img: Phaser.GameObjects.Image; x: number; y: number; ph: number }[] = [];
  private readonly streaks: { x: number; y: number; len: number; sp: number }[] = [];
  /** 물살 줄기를 뿌린 판 크기 (보이는 판 + 여백 — 배율·화면 크기가 바뀌면 다시 뿌린다) */
  private streakFrame = { w: 0, h: 0 };
  private readonly glows: { img: Phaser.GameObjects.Image; ph: number }[] = [];
  private readonly conchs: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; col: Phaser.GameObjects.TileSprite }[] = [];
  private readonly rubble: Phaser.GameObjects.Image;
  /** 시야 어둠 한 장 (가운데만 뚫리고 바깥은 넓게 꽉 찬 판 — 화면 끝까지 덮는다. 예전 둘레 띠(fogRim)는 이음매가 줄로 보였다) */
  private readonly fog: Phaser.GameObjects.Image;
  /** 카메라 배율로 보이는 판 크기 (HuntScene.deepCamera가 알려 준다 — 스킬 순간 확대와 상관없이) */
  private view = { w: 480, h: 232 };
  /** 대왕문어가 나와 있다 (그 방에서 시야를 넓힌다) */
  private bossLight = false;
  /** 몬스터가 나올 방향 (부를 때마다 황금각만큼 돌려 사방에서 고르게) */
  private spawnAng = Math.random() * Math.PI * 2;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly flowG: Phaser.GameObjects.Graphics;
  /** 몬스터 길찾기 (나를 목표로) */
  readonly flow: CoralFlow;
  private collapse: { i: number; warnAt: number; on: boolean } | null = null;
  private pts: PointState[] = ["next", "idle", "idle"];
  private dir: CoralDir = 0;
  /** 소용돌이마다 쉬는 시각 (방금 튕겨 낸 소용돌이) */
  readonly whirlRest: number[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
    seed: number,
  ) {
    this.maze = new CoralMaze(seed);
    this.flow = new CoralFlow(this.maze);
    this.whirlRest = this.maze.whirls.map(() => 0);
    ensureCoralTextures(scene, this.maze);
    const s = scene;
    s.cameras.main.setBackgroundColor(0x0c1a24);
    this.keep(s.add.image(0, 0, CORAL_TEX.floor(seed)).setOrigin(0, 0).setDepth(D_FLOOR));
    this.ground = this.keep(s.add.graphics().setDepth(D_GROUND));
    // 12/6 운영자 「물 방향 표시가 일부 영역에서만」: 물살 줄기는 시야 어둠 위에 (어둠 밑이면 내 둘레 시야 원 안에서만 보였다)
    this.flowG = this.keep(s.add.graphics().setDepth(D_FOG + 1));
    this.rubble = this.keep(s.add.image(0, 0, CORAL_TEX.rubble).setOrigin(0, 1).setVisible(false));
    // 소라 등대 셋 (빛 기둥은 지금 거점만 — 어둠 위로도 보여서 길잡이가 된다)
    for (const p of CORAL_PTS) {
      const col = this.keep(s.add.tileSprite(p.x - 9, p.y - 150, 18, 150, CORAL_TEX.beam).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD).setDepth(D_FOG + 2).setAlpha(0));
      const glow = this.keep(s.add.image(p.x, p.y - 20, CORAL_TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(D_FOG + 2).setAlpha(0.4));
      const img = this.keep(s.add.image(p.x, p.y + 1, CORAL_TEX.conch).setOrigin(0.5, 1).setDepth(p.y));
      this.conchs.push({ img, glow, col });
    }
    // 빛줄기 (넓은 판에 고르게)
    for (let x = 20; x < CORAL_W; x += 200) {
      const b = s.add.tileSprite(x, 0, 80, CORAL_H, CORAL_TEX.beam).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18).setDepth(D_LIGHT);
      b.setRotation(-0.18);
      this.beams.push(this.keep(b));
    }
    for (let i = 0; i < (reduced ? 20 : 70); i++) {
      const x = Math.random() * CORAL_W;
      const y = Math.random() * CORAL_H;
      this.motes.push({ img: this.keep(s.add.image(x, y, CORAL_TEX.mote).setDepth(D_LIGHT + 1).setAlpha(0.45)), x, y, ph: Math.random() * 6 });
    }
    // 시야: 내 둘레만 뚫린 어둠 + 어둠 위로 빛나는 산호
    this.fog = this.keep(s.add.image(CORAL_START.x, CORAL_START.y, fogTex(s)).setDepth(D_FOG).setScale(this.sightScale()));
    for (const g of this.maze.glows) this.glows.push({ img: this.keep(s.add.image(g.x, g.y, CORAL_TEX.glow).setTint(g.c).setBlendMode(Phaser.BlendModes.ADD).setScale(0.32).setDepth(D_FOG + 1).setAlpha(0.5)), ph: Math.random() * 6 });
    this.reveal(CORAL_START.x, CORAL_START.y);
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  // ── ArenaLike ──

  get start(): Pt {
    return { ...CORAL_START };
  }

  collide(p: Pt, r: number): void {
    this.maze.collide(p, r);
    p.x = Phaser.Math.Clamp(p.x, TILE + r, CORAL_W - TILE - r);
    p.y = Phaser.Math.Clamp(p.y, TILE + r, CORAL_H - TILE - r);
  }

  place(x: number, y: number, r: number): Pt {
    const p = this.maze.walkable(x, y, r) ? { x, y } : this.maze.nearestOpen(x, y);
    this.maze.collide(p, r);
    return p;
  }

  /** 길로 6~14칸 떨어진 곳 (판 진행은 spawnAt을 쓴다) */
  edgePoint(px: number, py: number): Pt {
    this.flow.update(px, py, this.ver);
    return this.flow.pick(6, 14, Math.random) ?? this.maze.nearestOpen(px + 100, py);
  }

  /**
   * 길로 dMin~dMax칸 떨어진 걷는 칸 하나 — 12/6 3차 운영자 「몬스터가 좀 더 사방에서」: 예전엔 물살 위쪽만 골라 한쪽에서만 몰려왔다.
   * 부를 때마다 방향을 황금각(약 137.5°)만큼 돌려, 그 방향에 가깝고 화면 밖인 칸을 고른다 (미로 벽 안 칸만 — 길 거리표 dist가 있는 칸)
   */
  spawnAt(px: number, py: number, dMin: number, dMax: number): Pt {
    this.flow.update(px, py, this.ver);
    this.spawnAng = (this.spawnAng + CORAL_SPAWN_TURN) % (Math.PI * 2);
    const v = this.scene.cameras.main.worldView;
    const view = { x0: v.x, y0: v.y, x1: v.right, y1: v.bottom };
    return coralSpawnPick(this.flow, px, py, dMin, dMax, this.spawnAng, view, Math.random) ?? this.flow.pick(2, 30, Math.random) ?? this.maze.nearestOpen(px + 64, py);
  }

  /** 막힌 방향이면 칸 길찾기를 따라 돌아온다 */
  steer(x: number, y: number, mx: number, my: number, tx?: number, ty?: number): Pt {
    if (tx === undefined || ty === undefined) return { x: mx, y: my };
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy) || 1;
    if ((mx * dx + my * dy) / d < 0.3) return { x: mx, y: my };
    if (d < 40 && this.maze.clearLine(x, y, tx, ty)) return { x: mx, y: my };
    const f = this.flow.dirAt(x, y);
    if (!f) return { x: mx, y: my };
    const sp = Math.hypot(mx, my);
    return { x: f.x * sp, y: f.y * sp };
  }

  // ── 12/6 몬스터마다 다른 길 (운영자 「사방에서 나와도 다 모여 1자로 온다 · 평지에서도 일렬」) ──
  //  - 넓은 곳(내 자리까지 막힘 없이 보이면): 씬이 준 방향 그대로 — 몬스터마다 내 둘레 다른 쪽을 향해 부채꼴로 (HuntScene.flankDir)
  //    예전엔 260px 안이어도 40px 밖이면 칸 길찾기(4방향 계단)를 따라 모두 같은 줄로 섰다
  //  - 미로 안: 몬스터마다 내 둘레 입구(8방향) 하나를 맡아 그 입구까지 따로 길을 찾는다 (내 자리 칸은 막고 찾아서 벽을 따라 돌아 옆·뒤로 파고든다).
  //    가까운 입구 셋 중 덜 붐비는 곳, 넷에 하나는 옆·뒤 입구. 입구에 닿거나 내 둘레 3칸 안이면 그때부터 곧장

  private entries: number[] = [];
  private entryKey = "";
  private readonly laneDist = new Map<number, Int16Array>();
  private readonly lanes = new Map<object, { sec: number; done: boolean }>();
  private laneSweep = 0;

  private laneSetup(px: number, py: number): void {
    this.flow.update(px, py, this.ver);
    const pc = Math.floor(py / TILE) * NX + Math.floor(px / TILE);
    const key = `${pc}:${this.ver}`;
    if (key === this.entryKey) return;
    this.entryKey = key;
    this.entries = coralEntries(this.flow.dist, px, py);
    this.laneDist.clear();
  }

  private laneField(sec: number, px: number, py: number): Int16Array | null {
    const at = this.entries[sec];
    if (at === undefined || at < 0) return null;
    let f = this.laneDist.get(sec);
    if (!f) {
      // 내 자리와 바로 옆 칸은 막고 찾는다 (입구가 내 뒤쪽이면 나를 뚫고 오지 않고 돌아서 온다)
      const c = Math.floor(px / TILE);
      const r = Math.floor(py / TILE);
      const block = new Set<number>();
      for (const [dc, dr] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        if (this.flow.dist[(r + dr) * NX + c + dc] >= 0 && (r + dr) * NX + c + dc !== at) block.add((r + dr) * NX + c + dc);
      f = coralBfs(this.maze, at, block, new Int16Array(NX * NY));
      this.laneDist.set(sec, f);
    }
    return f;
  }

  private laneOf(m: object, x: number, y: number, px: number, py: number): { sec: number; done: boolean } {
    let l = this.lanes.get(m);
    if (l) return l;
    // 오래된(죽은) 몬스터 정리
    if (++this.laneSweep % 64 === 0) for (const [k, v] of this.lanes) if (!(k as { alive?: boolean }).alive || v.done) this.lanes.delete(k);
    const sec = (Math.PI * 2) / CORAL_LANES;
    const a = (Math.atan2(y - py, x - px) + Math.PI * 2) % (Math.PI * 2);
    const near = Array.from({ length: CORAL_LANES }, (_, i) => i)
      .filter((i) => this.entries[i] >= 0)
      .map((i) => {
        let d = Math.abs(a - i * sec);
        if (d > Math.PI) d = Math.PI * 2 - d;
        return { i, d };
      })
      .sort((p, q) => p.d - q.d);
    const load = (i: number) => {
      let n = 0;
      for (const v of this.lanes.values()) if (v.sec === i && !v.done) n++;
      return n;
    };
    const flank = Math.random() < 0.25 ? near.filter((n) => n.d >= Math.PI / 2 - 0.01) : [];
    const pool = (flank.length ? flank : near.slice(0, 3)).map((n) => ({ ...n, load: load(n.i) + Math.random() * 0.5 })).sort((p, q) => p.load - q.load);
    l = { sec: pool[0]?.i ?? -1, done: !pool.length };
    this.lanes.set(m, l);
    return l;
  }

  /** 몬스터 한 마리 걸음 방향 (m = 그 몬스터 — 맡은 입구 기억) */
  steerMon(m: object, x: number, y: number, mx: number, my: number, tx: number, ty: number): Pt {
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy) || 1;
    if ((mx * dx + my * dy) / d < 0.3 && d < 40) return { x: mx, y: my };
    // 넓은 곳 — 내 자리까지 막힘 없이 보이면 씬이 준(부채꼴) 방향 그대로
    // (좁은 통로라 옆으로 벌어질 자리가 없으면 곧장 — 벽에 비비며 느려지지 않게)
    if (d < 240 && this.maze.clearLine(x, y, tx, ty)) {
      if (this.maze.walkable(x + mx * 24, y + my * 24, 4)) return { x: mx, y: my };
      const sp = Math.hypot(mx, my);
      return { x: (dx / d) * sp, y: (dy / d) * sp };
    }
    this.laneSetup(tx, ty);
    const l = this.laneOf(m, x, y, tx, ty);
    if (!l.done) {
      const here = this.flow.distAt(x, y);
      const f = here >= 0 && here <= CORAL_LANE_DIST ? null : this.laneField(l.sec, tx, ty);
      const v = f ? coralDirAt(this.maze, f, x, y) : null;
      if (v) {
        const sp = Math.hypot(mx, my) || 1;
        return { x: v.x * sp, y: v.y * sp };
      }
      l.done = true;
    }
    const f = this.flow.dirAt(x, y);
    if (!f) return { x: mx, y: my };
    const sp = Math.hypot(mx, my);
    return { x: f.x * sp, y: f.y * sp };
  }

  speedMul(): number {
    return 1;
  }

  shotWind(): number {
    return 0;
  }

  playerVelocity(wx: number, wy: number): Pt {
    return { x: wx, y: wy };
  }

  // ── 판 진행이 부르는 것 ──

  setCurrent(dir: CoralDir): void {
    this.dir = dir;
  }

  /** 카메라 배율로 보이는 판 크기 (월드 px) — 시야 크기를 여기에 맞춘다 */
  setView(w: number, h: number): void {
    this.view = { w, h };
  }

  /** 대왕문어가 나와 있다 / 쓰러졌다 (그 방 안에서만 시야를 천천히 넓힌다) */
  setBossLight(on: boolean): void {
    this.bossLight = on;
  }

  /** 지금 화면에 맞는 시야 판 배율 (보통) */
  private sightScale(): number {
    const r = Phaser.Math.Clamp(Math.min(this.view.w, this.view.h) * SIGHT_OF_VIEW, SIGHT_MIN, SIGHT_MAX);
    return r / FOG_R;
  }

  setPoint(i: number, st: PointState): void {
    this.pts[i] = st;
  }

  /** 무너질 수 있는 통로 수 */
  get loopCount(): number {
    return this.maze.loops.length;
  }
  loopRect(i: number): Rect {
    return this.maze.loopRect(i);
  }
  /** 통로 i가 곧 무너진다 (금 가고 흔들림) */
  warnCollapse(i: number, now: number): void {
    this.collapse = { i, warnAt: now, on: false };
  }
  /** 통로 i를 막는다 / 다시 연다 */
  setCollapsed(i: number, on: boolean): void {
    const b = this.maze.loopRect(i);
    this.rubble.setVisible(on).setPosition(b.x0, b.y1 + 2).setDepth(b.y1 + 2);
    this.collapse = on ? { i, warnAt: this.collapse?.warnAt ?? 0, on: true } : null;
    this.maze.setShut(on ? i : -1);
    this.ver++;
  }

  /** 내 둘레 칸을 가 본 곳으로 */
  private reveal(x: number, y: number): void {
    const cx = Math.floor(x / TILE);
    const cy = Math.floor(y / TILE);
    for (let dy = -REVEAL; dy <= REVEAL; dy++)
      for (let dx = -REVEAL; dx <= REVEAL; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 0 || ty < 0 || tx >= NX || ty >= NY || dx * dx + dy * dy > REVEAL * REVEAL + 1) continue;
        this.seen[ty * NX + tx] = 1;
      }
  }

  // ── 매 프레임 ──

  update(now: number, dt: number, player: Pt): void {
    this.flow.update(player.x, player.y, this.ver);
    this.reveal(player.x, player.y);
    // 시야는 보이는 판 크기에 맞춘다 (sightScale — 월드 96~128px에서 완전히 어두워짐).
    // 대왕문어가 나와 있고 내가 그 방에 있을 때만 조금 넓게 (보스 패턴을 보고 피할 수 있게 — 먹물이 시야를 다시 좁힌다), 천천히 넓어지고 좁아진다
    const want = this.sightScale() * (this.bossLight && inRect(CORAL_BOSS_ROOM, player.x, player.y, -4) ? BOSS_SIGHT_SCALE : 1);
    const sc = this.fog.scaleX + (want - this.fog.scaleX) * Math.min(1, dt * SIGHT_EASE);
    this.fog.setPosition(player.x, player.y - 6).setScale(sc);
    const t = now / 1000;
    const k = this.reduced ? 0.3 : 1;
    for (const b of this.beams) b.tilePositionY -= dt * 5 * k;
    for (const g of this.glows) g.img.setAlpha(0.35 + (this.reduced ? 0 : 0.2 * Math.sin(t * 1.5 + g.ph)));
    const v = CORAL_DIR_VEC[this.dir];
    const wv = this.scene.cameras.main.worldView;
    // 떠다니는 알갱이도 물살 방향 그대로 (예전엔 늘 위로 4px/s 더 떠서 동·서 물살이면 비스듬히, 남쪽 물살이면 거의 멈춰 보였다)
    for (const m of this.motes) {
      m.x += v.x * 12 * dt * k;
      m.y += v.y * 12 * dt * k;
      if (m.x < 0) m.x += CORAL_W;
      if (m.x > CORAL_W) m.x -= CORAL_W;
      if (m.y < 0) m.y += CORAL_H;
      if (m.y > CORAL_H) m.y -= CORAL_H;
      // 흔들림은 물살에 가로로만 (흐르는 방향을 흐리지 않게)
      const sw = Math.sin(t + m.ph) * 2;
      m.img.setPosition(m.x - v.y * sw, m.y + v.x * sw);
    }
    const g = this.ground.clear();
    CORAL_PTS.forEach((p, i) => {
      const st = this.pts[i];
      const c = this.conchs[i];
      const lit = st === "active" || st === "next";
      c.col.setAlpha(st === "active" ? 0.32 + 0.08 * Math.sin(t * 3) : st === "next" ? 0.22 : 0);
      if (!this.reduced) c.col.tilePositionY -= dt * 30;
      c.glow.setAlpha(st === "done" ? 0.3 : lit ? 0.6 + 0.25 * Math.sin(t * 4 + i) : 0.2);
      c.glow.setTint(st === "done" ? 0x8affc8 : 0xffffff);
      const col = st === "done" ? 0x5ae0a0 : st === "active" ? 0xffd84a : st === "next" ? 0xffe890 : 0xc8d8c0;
      g.fillStyle(col, st === "idle" ? 0.08 : 0.16);
      g.fillEllipse(p.x, p.y, CORAL_PT_RX * 2, CORAL_PT_RY * 2);
      g.lineStyle(2, col, st === "idle" ? 0.35 : 0.75);
      g.strokeEllipse(p.x, p.y, CORAL_PT_RX * 2, CORAL_PT_RY * 2);
      g.lineStyle(1, 0xffffff, st === "idle" ? 0.15 : 0.35);
      g.strokeEllipse(p.x, p.y, CORAL_PT_RX * 2 - 8, CORAL_PT_RY * 2 - 6);
    });
    this.maze.whirls.forEach((w, i) => {
      if (w.x < wv.x - 60 || w.x > wv.right + 60 || w.y < wv.y - 60 || w.y > wv.bottom + 60) return;
      const rest = now < this.whirlRest[i];
      const a0 = t * (rest ? 1.2 : 3.4);
      g.fillStyle(0x0c3a58, rest ? 0.25 : 0.42);
      g.fillEllipse(w.x, w.y, CORAL_WHIRL_PULL_R * 1.6, CORAL_WHIRL_PULL_R);
      for (let arm = 0; arm < 3; arm++) {
        g.lineStyle(1.5, arm === 0 ? 0xb8f8ff : 0x6ad0e8, rest ? 0.3 : 0.75);
        g.beginPath();
        for (let s = 0; s <= 22; s++) {
          const u = s / 22;
          const rr = CORAL_WHIRL_PULL_R * 0.8 * (1 - u) + 2;
          const an = a0 + arm * ((Math.PI * 2) / 3) + u * 5.2;
          const x = w.x + Math.cos(an) * rr;
          const y = w.y + Math.sin(an) * rr * 0.6;
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      }
      g.fillStyle(0x041828, 0.8);
      g.fillEllipse(w.x, w.y, CORAL_WHIRL_R * 1.4, CORAL_WHIRL_R * 0.8);
    });
    const cl = this.collapse;
    if (cl && !cl.on) {
      const b = this.maze.loopRect(cl.i);
      const e = Math.min(1, (now - cl.warnAt) / 2500);
      g.fillStyle(0x2a1a10, 0.25 + 0.3 * e);
      g.fillRect(b.x0, b.y0, TILE, TILE);
      g.lineStyle(1, 0xffe0a0, 0.6 + 0.4 * Math.sin(now / 60));
      g.strokeRect(b.x0, b.y0, TILE, TILE);
      g.lineStyle(1, 0x1a0e08, 0.9);
      for (let j = 0; j < 3 + Math.floor(e * 5); j++) {
        const x = b.x0 + ((j * 11) % TILE);
        const y = b.y0 + ((j * 7) % TILE);
        g.lineBetween(x, y, x + ((j % 3) - 1) * 7, y + 6);
      }
    }
    if (cl?.on) {
      const b = this.maze.loopRect(cl.i);
      this.rubble.setPosition(b.x0 + (now - cl.warnAt < 2900 ? Math.sin(now / 20) * 1.5 : 0), b.y1 + 2);
    }
    // 물살 줄기 — 보이는 물길 전체에서 지금 물살 방향으로 끊임없이 쓸려 간다.
    //  12/6 3차 운영자 「물 흐르는 방향이 개판」: 화면(+여백) 크기 판 안에서 감아 돌려(반대편 끝으로) 화면 밖에서 들어와 반대쪽으로 빠져나간다.
    //  12/6 4차 운영자 「물 방향 표시가 일부 영역에서만」 — 원인 셋을 고쳤다:
    //   ① 줄기를 판이 처음 만들어질 때 카메라 크기(배율 맞추기 전)로 한 번 뿌려, 물살과 수직인 쪽으로는 그 띠 안에만 있었다 → 보이는 판 크기가 바뀌면 그 판 전체에 고르게 다시 뿌린다
    //   ② 줄기가 시야 어둠 밑이라 내 둘레 원 안에서만 보였다 → 어둠 위에 그린다. 시야 원 밖은 벽·길 상관없이 같은 흐린 줄기 (미로 모양이 어둠 너머로 드러나지 않게),
    //      시야 안은 물길은 또렷하게 · 벽(산호) 위는 아주 흐리게
    //   ③ 개수가 판 넓이와 상관없이 160개라 큰 화면에서 성겼다 → 넓이에 맞춰 (월드 1,150px²에 하나, 폰 가벼움 위해 상한 300 · 움직임 줄이기 100)
    //  줄기 머리(물살 쪽)는 밝게, 꼬리는 흐리게 — 멈춘 화면에서도 흐르는 쪽이 보이게
    const fg = this.flowG.clear();
    //  판 크기는 배율로 보이는 판(setView — 스킬 순간 확대에 흔들리지 않는다) + 여백, 가운데는 지금 카메라 가운데
    const M = 40;
    const fw = Math.max(200, this.view.w + M * 2);
    const fh = Math.max(200, this.view.h + M * 2);
    const x0 = wv.centerX - fw / 2;
    const y0 = wv.centerY - fh / 2;
    if (Math.abs(fw - this.streakFrame.w) > 8 || Math.abs(fh - this.streakFrame.h) > 8) this.seedStreaks(x0, y0, fw, fh);
    // 시야: 안쪽 원은 다 보이고, 끝 반지름에서 완전히 어둡다 (fogTex와 같은 비율)
    const rEnd = FOG_R * sc;
    const rIn = (rEnd * CORAL_SIGHT) / (CORAL_SIGHT + SIGHT_FADE);
    const px = player.x;
    const py = player.y - 6;
    const sp = this.reduced ? 0.35 : 1;
    for (const st of this.streaks) {
      st.x += v.x * st.sp * sp * dt;
      st.y += v.y * st.sp * sp * dt;
      st.x = x0 + ((((st.x - x0) % fw) + fw) % fw);
      st.y = y0 + ((((st.y - y0) % fh) + fh) % fh);
      const tx = st.x - v.x * st.len;
      const ty = st.y - v.y * st.len;
      // 어둠 안 정도 0(다 보임)..1(완전히 어두움)
      const d = Math.hypot(st.x - px, st.y - py);
      const dark = d <= rIn ? 0 : d >= rEnd ? 1 : (d - rIn) / (rEnd - rIn);
      const water = this.maze.walkable(st.x, st.y) && this.maze.walkable(tx, ty);
      const a = (water ? 1 : 0.22) * (1 - dark) + 0.4 * dark;
      const mx = st.x - v.x * st.len * 0.45;
      const my = st.y - v.y * st.len * 0.45;
      fg.lineStyle(1, 0xe8ffff, 0.16 * a);
      fg.lineBetween(mx, my, tx, ty);
      fg.lineStyle(1, 0xe8ffff, 0.42 * a);
      fg.lineBetween(st.x, st.y, mx, my);
      fg.fillStyle(0xffffff, 0.6 * a);
      fg.fillRect(st.x - 0.5, st.y - 0.5, 1, 1);
    }
  }

  /** 물살 줄기를 보이는 판(+여백) 전체에 고르게 뿌린다 — 개수는 넓이에 맞춰 (상한 있음) */
  private seedStreaks(x0: number, y0: number, fw: number, fh: number): void {
    this.streakFrame = { w: fw, h: fh };
    const n = Math.min(this.reduced ? 100 : 300, Math.max(60, Math.round((fw * fh) / 1150)));
    this.streaks.length = 0;
    // 지터 격자로 (그냥 무작위면 뭉치고 비는 곳이 생긴다)
    const cols = Math.max(1, Math.round(Math.sqrt((n * fw) / fh)));
    const rows = Math.max(1, Math.ceil(n / cols));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (this.streaks.length >= n) break;
        this.streaks.push({ x: x0 + ((c + Math.random()) / cols) * fw, y: y0 + ((r + Math.random()) / rows) * fh, len: 7 + Math.random() * 10, sp: 60 + Math.random() * 70 });
      }
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }
}

/**
 * 시야 어둠 판: FOG_S 텍셀 한 장, 가운데 반지름 FOG_R 텍셀에서 완전히 어두워지고 바깥은 끝까지 FOG_A로 꽉 찬다.
 * 판 배율 = 시야 끝 반지름(월드 96~128px) ÷ FOG_R → 판 반쪽이 월드 약 1,000px 넘게 덮어 어느 화면에서도 화면 끝까지 어둡다 (둘레 띠 없이 — 이음매 줄이 없다).
 * 크게 늘여 그리므로 이 판만 부드럽게 늘인다(LINEAR)
 */
const FOG_S = 720;
const FOG_R = 36;
const FOG_A = 0.95;

/** 시야 어둠 (가운데만 뚫린 판 — 내 자리를 따라다닌다) */
function fogTex(scene: Phaser.Scene): string {
  const key = `deep-coral-fog2-${FOG_S}`;
  if (scene.textures.exists(key)) return key;
  const S = FOG_S;
  const cv = document.createElement("canvas");
  cv.width = S;
  cv.height = S;
  const c = cv.getContext("2d")!;
  const r0 = (FOG_R * CORAL_SIGHT) / (CORAL_SIGHT + SIGHT_FADE);
  const g = c.createRadialGradient(S / 2, S / 2, r0, S / 2, S / 2, FOG_R);
  g.addColorStop(0, "rgba(4,10,18,0)");
  g.addColorStop(0.45, "rgba(4,10,18,0.72)");
  g.addColorStop(1, `rgba(4,10,18,${FOG_A})`);
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  scene.textures.addCanvas(key, cv)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}
