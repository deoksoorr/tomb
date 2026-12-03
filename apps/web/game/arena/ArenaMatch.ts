import * as Phaser from "phaser";
import {
  ARENA_AMMO_MAX,
  ARENA_BALL_MAX_MS,
  ARENA_BOARD,
  ARENA_BOARD_REACH,
  ARENA_HIT_DMG,
  ARENA_HP,
  ARENA_PILES,
  ARENA_SCOOP_MS,
  ARENA_SPEED,
  ARENA_THROW_CD_MS,
  arenaAngle,
  arenaBallPos,
  inArenaFence,
  type ArenaFighterView,
  type ArenaStateView,
  type ArenaTeam,
  type Sid,
} from "@tomb/protocol";
import { bridge } from "../bridge";
import { DEPTH } from "../config";
import type { AvatarView } from "../entities/AvatarView";
import type { Player } from "../entities/Player";
import type { RemoteAvatar } from "../entities/RemoteAvatar";
import type { InputHub } from "../input/InputHub";
import { isTouchUi } from "../input/keyHint";
import type { KeyAction } from "../input/Keyboard";
import type { MoveInput } from "../logic/movement";
import type { RealtimeClient } from "../net/RealtimeClient";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { markCharTint } from "../world/charTint";
import type { Sfx } from "../world/Sfx";
import { ensureSnowFightTextures, PUFF_FRAMES, SNOWFIGHT_TEX } from "../world/snowFightArt";
import { arenaClient, type ArenaS2C } from "./ArenaClient";
import { aliveEnemies, arenaActive, arenaThrowing, canThrow, clampFighter, fighterOf, keepOut, keepOutHint, mayEnterArena, nearArena, pileNear } from "./ArenaClientModel";
import { ARENA_VEST } from "./ArenaMatchLook";
import { aimEnd, autoAim, dirOfAngle } from "./arenaAim";

// 12/3 눈싸움 배틀존 — 마을 장면 쪽 (그리기 + 내 입력). 판정은 실시간 서버, 소식은 ArenaClient가 들고 있다.
//  - 모두(구경꾼 포함): 선수 머리 위 HP 막대(팀 색) · 날아가는 눈덩이(서버 시각으로 arenaBallPos — 그림자·살짝 포물선) ·
//    맞음(퍽 + 휘청 + 「-20」) · 벽 맞음(퍽 + 눈벽 남은 HP → arenaView.setWalls) · 퍼 담는 선수 위 진행 고리
//  - 선수는 경기복(AvatarView.setUniform — 꾸미기·칭호·오라·펫·탈것·먹거리 크기를 모두 빼고 팀 색 조끼)과 고정 걸음(Player.arenaSpeed)
//  - 내가 선수면: 경기장 안으로만 걷고(ARENA_FIELD), 점프·앉기·타기·상호작용·평소 눈 던지기 대신
//    PC = 마우스 쪽 점선 · 왼클릭/Space/F 던지기 · E 꾹 퍼 담기, 폰 = [던지기](누르면 자동 겨누기, 끌면 그쪽) · [퍼 담기] 꾹
//  - 지금 경기 선수가 아니면(경기가 없어도) 울타리 안으로 못 들어간다 (서버도 arPos로 내보낸다)
//  - 서버가 나를 옮기면(arPos) 그 자리로 순간이동하고 카메라를 다시 붙인다
//  - 폰 선수는 경기 동안 카메라를 조금 멀리 (두 진지가 한 화면에 — arenaCamera). 경기가 끝나거나·나가거나·끊기면 원래 줌으로

export type ArenaMatchDeps = {
  scene: Phaser.Scene;
  atlas: GlyphAtlas;
  sfx: Sfx;
  reduced: boolean;
  canvas: HTMLCanvasElement;
  player: () => Player;
  remotes: () => ReadonlyMap<Sid, RemoteAvatar>;
  net: () => RealtimeClient;
  hub: () => InputHub;
  /** 지금 마을을 걷고 있다 (상점·집·사냥터·버스·다른 맵이면 false) */
  here: () => boolean;
  toast: (message: string) => void;
  /** 카메라를 내 캐릭터로 다시 붙인다 */
  recenter: () => void;
  /** 폰 선수: 경기장이 한 화면에 들어오게 멀리 보기(true)·원래 줌으로(false) — CameraRig.frame */
  frame: (on: boolean) => void;
  /** 눈벽 남은 HP (맵 그림 쪽 — 없으면 아무 일 없음) */
  walls: (hits: number[]) => void;
  /** 탄 것(범퍼카·배)에서 내린다 (서버가 옮기기 직전) */
  leaveRides: () => void;
  labelScale: () => number;
  /** 화면(client) → 월드 */
  toWorld: (clientX: number, clientY: number) => { x: number; y: number };
};

type Ball = { n: number; sid: Sid; x: number; y: number; a: number; at: number; img: Phaser.GameObjects.Sprite | null; shadow: Phaser.GameObjects.Image | null; z: number };
type Floater = { text: Phaser.GameObjects.BitmapText; born: number; x: number; y: number };

/** 공이 손을 떠나는 높이 (발에서 px)와 가운데에서 더 올라가는 높이 — 그림만 (판정은 땅 위 길) */
const BALL_Z0 = 9;
const BALL_ARC = 5;
/** 끝 자리에서 arHit를 기다리는 시간 (못 받으면 그 자리에서 떨어진 것으로) */
const BALL_GRACE_MS = 700;
const PUFF_STEP_MS = 75;
const FLOAT_MS = 800;
/** 게시판 E·누르기 거리 (서버가 받는 거리보다 좁게 — 둘레 다른 것의 E를 빼앗지 않게) */
const BOARD_USE = 34;
/** 경기 중 같은 안내를 다시 띄우기까지 */
const TOAST_GAP_MS = 2500;
/** 서버가 시작 자리(울타리 안)에 놓은 뒤 arState를 기다리는 시간 — 그동안 밀어내지 않는다 */
const PLACED_IN_GRACE_MS = 3000;
/** 마우스가 이만큼 안 움직이면 PC 점선을 숨긴다 */
const MOUSE_IDLE_MS = 6000;
/** 퍼 담는 동안 쪼그려 앉은 몸짓을 다시 거는 간격 */
const CROUCH_MS = 260;

export class ArenaMatch {
  private readonly balls = new Map<number, Ball>();
  private readonly floaters: Floater[] = [];
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly aimGfx: Phaser.GameObjects.Graphics;
  private readonly off: (() => void)[] = [];
  /** 지금 경기복을 입힌 원격 선수 (경기가 끝나면 벗긴다) */
  private readonly dressed = new Set<Sid>();
  /** 퍼 담기 시작을 본 시각 (sid → 화면 시각) — 진행 고리 */
  private readonly scoopAt = new Map<Sid, number>();
  private lastThrowAt = -Infinity;
  private scoopSent = false;
  private touchScoop = false;
  /** 폰 [던지기]를 끄는 중 방향 (null = 아님) */
  private touchAim: number | null = null;
  private mouse: { cx: number; cy: number; at: number } | null = null;
  private prevX = NaN;
  private prevY = NaN;
  /** 서버가 나를 울타리 안(시작 자리)에 놓은 화면 시각 — arPos가 arState보다 먼저 와도 잠깐은 밀어내지 않는다 */
  private placedInAt = -Infinity;
  private toastAt = -Infinity;
  private toastMsg = "";
  private crouchAt = 0;
  private hud = { near: false, fighter: false, pile: false, scoop: false, cd: 0 };
  private wallsKey = "";
  private destroyed = false;
  /** 폰 경기 구도를 켰다 */
  private framed = false;

  constructor(private readonly d: ArenaMatchDeps) {
    ensureSnowFightTextures(d.scene);
    this.gfx = d.scene.add.graphics().setDepth(DEPTH.labels + 2);
    this.aimGfx = d.scene.add.graphics().setDepth(DEPTH.bubble - 1);
    this.off.push(arenaClient.on((m) => this.onMsg(m)));
    this.off.push(bridge.on("arena:join", ({ mode, stake, tm }) => this.join(mode, stake, tm)));
    this.off.push(bridge.on("arena:leave", () => this.d.net().arLeave()));
    this.off.push(
      bridge.on("arena:ready", ({ id, ok }) => {
        if (this.d.net().arReady(id, ok)) arenaClient.answered(id, ok);
        else this.d.toast("연결이 끊겨 답하지 못했어요. 잠시 후 다시 눌러 주세요.");
      }),
    );
    this.off.push(bridge.on("input:arThrow", ({ a }) => this.touchThrow(a)));
    this.off.push(bridge.on("input:arAim", ({ a }) => (this.touchAim = a)));
    this.off.push(
      bridge.on("input:arScoop", ({ on }) => {
        this.touchScoop = on;
        this.d.hub().setScoopHold(on);
      }),
    );
    // PC 마우스: 점선 방향 · 왼클릭 던지기 (카메라의 탭 처리는 장면이 capturesTap으로 막는다)
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") this.mouse = { cx: e.clientX, cy: e.clientY, at: performance.now() };
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      this.mouse = { cx: e.clientX, cy: e.clientY, at: performance.now() };
      if (this.fighting && this.d.here() && !this.d.hub().isBlocked) this.throwAt(this.mouseAngle() ?? this.autoAngle());
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") this.mouse = null;
    };
    d.canvas.addEventListener("pointermove", move);
    d.canvas.addEventListener("pointerdown", down);
    d.canvas.addEventListener("pointerleave", leave);
    this.off.push(() => {
      d.canvas.removeEventListener("pointermove", move);
      d.canvas.removeEventListener("pointerdown", down);
      d.canvas.removeEventListener("pointerleave", leave);
    });
    // 이미 경기 중인 채널에 들어왔으면 바로 맞춘다
    const s = arenaClient.state;
    if (s) this.d.walls(s.w);
  }

  // ── 상태 읽기 ──

  private get state(): ArenaStateView | null {
    return arenaClient.state;
  }

  private get mySid(): Sid | null {
    const net = this.d.net();
    return net?.online ? net.mySid : null;
  }

  /** 지금 경기 선수인 내 자리 (경기가 열려 있을 때만) */
  private get me(): ArenaFighterView | null {
    const s = this.state;
    return arenaActive(s) ? fighterOf(s, this.mySid) : null;
  }

  /** 내가 지금 경기 선수다 (점프·앉기·탭 메뉴 등을 막는다) */
  get fighting(): boolean {
    return this.me !== null;
  }

  /** 카메라 탭(사람 메뉴·묘비·소품)을 이번엔 받지 않는다 — 선수의 왼클릭은 던지기 */
  capturesTap(): boolean {
    return this.fighting && this.d.here();
  }

  // ── 게시판 ──

  /** 게시판 바로 앞인가 (E·[상호작용]으로 연다) */
  nearBoard(x: number, y: number): boolean {
    return Math.hypot(x - ARENA_BOARD.x, y - (ARENA_BOARD.y + 4)) <= BOARD_USE;
  }

  /** 게시판 앞 안내 (아니면 null) */
  boardHint(pre: string, x: number, y: number): string | null {
    if (this.fighting || !this.nearBoard(x, y)) return null;
    return `${pre}눈싸움 신청`;
  }

  /** E: 게시판 앞이면 창을 연다 */
  openBoard(x: number, y: number): boolean {
    if (this.fighting || !this.nearBoard(x, y)) return false;
    bridge.emit("arena:open");
    return true;
  }

  /** 게시판 그림을 눌렀다 (서버가 받는 거리 안이면 연다) */
  tapBoard(wx: number, wy: number, px: number, py: number): boolean {
    if (this.fighting) return false;
    if (Math.abs(wx - ARENA_BOARD.x) > 14 || wy > ARENA_BOARD.y + 2 || wy < ARENA_BOARD.y - 30) return false;
    if (Math.hypot(px - ARENA_BOARD.x, py - ARENA_BOARD.y) > ARENA_BOARD_REACH) {
      this.say("게시판 가까이 가서 눌러 주세요.");
      return true;
    }
    bridge.emit("arena:open");
    return true;
  }

  private join(mode: "1v1" | "2v2", stake?: number, tm?: ArenaTeam): void {
    const pl = this.d.player();
    if (!this.d.here()) return this.d.toast("마을의 눈싸움장 게시판 앞에서 신청할 수 있어요.");
    if (Math.hypot(pl.x - ARENA_BOARD.x, pl.y - ARENA_BOARD.y) > ARENA_BOARD_REACH) return this.d.toast("게시판 가까이에서 신청할 수 있어요.");
    if (!this.d.net().arJoin(mode, stake, tm)) this.d.toast("연결이 끊겨 신청하지 못했어요. 잠시 후 다시 해 주세요.");
  }

  // ── 입력 ──

  /** 장면의 키 (선수일 때만 가로챈다). 가로챘으면 true */
  onAction(a: KeyAction): boolean {
    if (!this.fighting) return false;
    if (a === "jump") {
      this.throwAt(this.mouseAngle() ?? this.autoAngle());
      return true;
    }
    // 앉기·타기·상호작용(E는 누르고 있는 동안 퍼 담기 — update가 본다)은 경기 중엔 없다. 손 흔들기·환호·이모티콘은 그대로
    return a === "sit" || a === "ride" || a === "interact";
  }

  /** F·[눈 던지기]: 선수면 배틀존 던지기로 (평소 눈싸움 대신). 가로챘으면 true */
  throwKey(): boolean {
    if (!this.fighting) return false;
    this.throwAt(this.mouseAngle() ?? this.autoAngle());
    return true;
  }

  private touchThrow(a: number | undefined): void {
    this.touchAim = null;
    if (!this.fighting || !this.d.here()) return;
    this.throwAt(a ?? this.autoAngle());
  }

  /** 마우스 쪽 각도 (마우스가 캔버스 밖이면 null) */
  private mouseAngle(): number | null {
    const m = this.mouse;
    if (!m) return null;
    const pl = this.d.player();
    const w = this.d.toWorld(m.cx, m.cy);
    const dx = w.x - pl.x;
    const dy = w.y - (pl.y - 6);
    if (Math.hypot(dx, dy) < 2) return null;
    return arenaAngle(dx, dy);
  }

  /** 자동 겨누기: 보는 쪽 부채꼴 안 가장 가까운 상대 (없으면 보는 쪽) */
  private autoAngle(): number {
    const pl = this.d.player();
    const me = this.me;
    if (!me) return 90;
    const targets = aliveEnemies(this.state, me.tm).map((p) => {
      const pos = this.posOf(p.sid);
      return { sid: p.sid, x: pos?.x ?? NaN, y: pos?.y ?? NaN };
    });
    return autoAim(pl.x, pl.y, pl.dir, targets.filter((t) => Number.isFinite(t.x))).a;
  }

  private throwAt(a: number): void {
    const s = this.state;
    const me = this.me;
    const now = performance.now();
    const ok = canThrow(s, me, this.lastThrowAt, now);
    if (ok === "cool") return;
    if (ok === "empty") return this.say("눈덩이가 없어요. 눈 더미 앞에서 퍼 담아 주세요.");
    if (ok === "wait") {
      if (s?.ph === "count") this.say("곧 시작해요!");
      return;
    }
    if (!this.d.net().arThrow(a)) return this.say("연결이 끊겨 던지지 못했어요.");
    this.lastThrowAt = now;
    const pl = this.d.player();
    pl.dir = dirOfAngle(a);
    pl.view.apply(pl.state, pl.dir, this.d.scene.time.now);
    this.d.sfx.snow("toss", 0.7);
  }

  private say(message: string): void {
    const now = performance.now();
    if (message === this.toastMsg && now - this.toastAt < TOAST_GAP_MS) return;
    this.toastMsg = message;
    this.toastAt = now;
    this.d.toast(message);
  }

  // ── 매 프레임 (장면 update 안에서) ──

  /** 이동 입력을 받은 뒤·내 캐릭터를 움직이기 전: 선수면 고정 걸음, 3·2·1과 퍼 담는 동안은 멈춤 */
  preMove(move: MoveInput): void {
    const pl = this.d.player();
    const me = this.me;
    if (!me || !this.d.here()) {
      if (pl.arenaSpeed !== null) pl.arenaSpeed = null;
      return;
    }
    pl.arenaSpeed = ARENA_SPEED;
    // 달리기 그림으로 (속도는 arenaSpeed가 정한다 — 달리기 키와 상관없이 모두 같다)
    move.run = true;
    if (this.state?.ph === "count" || this.scoopSent) move.ax = move.ay = 0;
  }

  /** 내 캐릭터를 움직인 뒤: 선수는 경기장 안으로, 구경꾼은 경기 중 울타리 밖으로 */
  postMove(): void {
    const pl = this.d.player();
    if (!this.d.here()) return;
    const s = this.state;
    if (this.me) {
      const b = pl.body;
      const c = clampFighter(pl.x, pl.y);
      if (c) {
        b.reset(c.x, c.y);
      }
      // 가장자리에서 바깥쪽 속도는 지운다 (다음 걸음이 다시 넘지 않게)
      const nx = pl.x + (b.velocity.x * 1) / 60;
      const ny = pl.y + (b.velocity.y * 1) / 60;
      const n = clampFighter(nx, ny);
      if (n) b.setVelocity(n.x !== nx ? 0 : b.velocity.x, n.y !== ny ? 0 : b.velocity.y);
    } else if (!mayEnterArena(s, this.mySid) && Number.isFinite(this.prevX) && performance.now() - this.placedInAt > PLACED_IN_GRACE_MS) {
      // 12/3 울타리 안은 늘 지금 경기 선수만 (경기가 없어도 — 서버도 같은 규칙으로 막는다)
      const k = keepOut(pl.x, pl.y, this.prevX, this.prevY);
      if (k) {
        pl.body.reset(k.x, k.y);
        this.say(keepOutHint(s));
      }
    }
    this.prevX = pl.x;
    this.prevY = pl.y;
  }

  /** 그리기 (원격 아바타 갱신 뒤) */
  update(labelScale: number): void {
    if (this.destroyed) return;
    const s = this.state;
    const active = arenaActive(s);
    const mySid = this.mySid;
    const pl = this.d.player();
    const me = active ? fighterOf(s, mySid) : null;
    const now = performance.now();

    // 폰 선수: 경기 동안 경기장 전체가 보이게 (PC는 그대로)
    const frame = !!me && this.d.here() && isTouchUi();
    if (frame !== this.framed) {
      this.framed = frame;
      this.d.frame(frame);
    }

    // 경기복: 경기가 열려 있는 동안 선수만
    pl.view.setUniform(me ? me.tm : null);
    if (!me && pl.arenaSpeed !== null) pl.arenaSpeed = null;
    const remotes = this.d.remotes();
    for (const sid of this.dressed) {
      const r = remotes.get(sid);
      const f = active ? fighterOf(s, sid) : null;
      if (!f || !r) {
        r?.view.setUniform(null);
        this.dressed.delete(sid);
      }
    }
    if (active)
      for (const p of s.p) {
        if (p.sid === mySid) continue;
        const r = remotes.get(p.sid);
        if (!r) continue;
        if (r.view.uniformTeam !== p.tm) r.view.setUniform(p.tm);
        this.dressed.add(p.sid);
      }

    // 눈벽 (바뀔 때만)
    if (s) {
      const key = s.w.join(",");
      if (key !== this.wallsKey) {
        this.wallsKey = key;
        this.d.walls(s.w);
      }
    } else if (this.wallsKey) {
      this.wallsKey = "";
      this.d.walls([3, 3, 3, 3, 3, 3]);
    }

    this.updateScoop(me, now);
    this.drawBars(s, active, labelScale, now);
    this.updateBalls();
    this.updateFloaters(now, labelScale);
    this.drawAim(me, pl);
    this.publishHud(me, pl, now);
  }

  /** 퍼 담기: 누르고 있고·더미 앞이고·덜 찼으면 서버에 시작, 아니면 멈춤 */
  private updateScoop(me: ArenaFighterView | null, now: number): void {
    const pl = this.d.player();
    const want = !!me && this.d.here() && arenaThrowing(this.state) && !me.out && me.am < ARENA_AMMO_MAX && this.d.hub().scoopHeld && pileNear(pl.x, pl.y) >= 0;
    if (want !== this.scoopSent) {
      if (want) {
        if (this.d.net().arScoop(true)) this.scoopSent = true;
      } else {
        this.d.net().arScoop(false);
        this.scoopSent = false;
      }
    }
    // 쪼그려 퍼 담는 몸짓 (나: 장면 시계)
    if (this.scoopSent && now - this.crouchAt > CROUCH_MS) {
      this.crouchAt = now;
      const p = ARENA_PILES[pileNear(pl.x, pl.y)];
      if (p) pl.dir = dirOfAngle(arenaAngle(p.x - pl.x, p.y - pl.y));
      pl.view.gesture(pl.dir, CROUCH_MS + 60, this.d.scene.time.now);
    }
  }

  /** 선수 자리 (나·원격). 화면에 없으면 null */
  private posOf(sid: Sid): { x: number; y: number; view: AvatarView } | null {
    if (sid === this.mySid) {
      const pl = this.d.player();
      return { x: pl.x, y: pl.y, view: pl.view };
    }
    const r = this.d.remotes().get(sid);
    return r && r.visible ? { x: r.x, y: r.y, view: r.view } : null;
  }

  /** 머리 위 HP 막대 (+ 퍼 담는 중 고리) */
  private drawBars(s: ArenaStateView | null, active: boolean, ls: number, now: number): void {
    const g = this.gfx;
    g.clear();
    if (!s || !active) {
      this.scoopAt.clear();
      return;
    }
    const w = 26 * ls;
    const h = 4 * ls;
    for (const p of s.p) {
      if (p.sc && !this.scoopAt.has(p.sid)) this.scoopAt.set(p.sid, now);
      else if (!p.sc) this.scoopAt.delete(p.sid);
      const pos = this.posOf(p.sid);
      if (!pos) continue;
      const l = pos.view.label;
      const top = (l.visible ? l.y - l.displayHeight : pos.y - 30) - 2 * ls - h;
      const x = pos.x - w / 2;
      const frac = Math.max(0, Math.min(1, p.hp / ARENA_HP));
      const dim = p.out || p.dc ? 0.45 : 1;
      g.fillStyle(0x0c0f14, 0.85 * dim).fillRect(x - ls, top - ls, w + 2 * ls, h + 2 * ls);
      g.fillStyle(0x3a2a2a, dim).fillRect(x, top, w, h);
      g.fillStyle(Phaser.Display.Color.HexStringToColor(ARENA_VEST[p.tm as ArenaTeam].body).color, dim).fillRect(x, top, w * frac, h);
      // 20씩 눈금
      g.fillStyle(0x0c0f14, 0.6 * dim);
      for (let k = 1; k < ARENA_HP / ARENA_HIT_DMG; k++) g.fillRect(x + (w * k * ARENA_HIT_DMG) / ARENA_HP - ls * 0.25, top, ls * 0.5, h);
      const sc = this.scoopAt.get(p.sid);
      if (sc !== undefined && !p.out) {
        const t = ((now - sc) % ARENA_SCOOP_MS) / ARENA_SCOOP_MS;
        const cx = pos.x + w / 2 + 5 * ls;
        const cy = top + h / 2;
        const r = 3.2 * ls;
        g.lineStyle(1.6 * ls, 0x0c0f14, 0.7).strokeCircle(cx, cy, r);
        g.lineStyle(1.6 * ls, 0xe8f4ff, 1).beginPath().arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2, false).strokePath();
      }
    }
  }

  /** 내 발밑: 든 눈덩이 수(5칸)와 쿨타임 막대 · 겨누기 점선 */
  private drawAim(me: ArenaFighterView | null, pl: Player): void {
    const g = this.aimGfx;
    g.clear();
    if (!me || !this.d.here()) return;
    const now = performance.now();
    // 든 눈덩이
    const y = pl.y + 4;
    for (let i = 0; i < ARENA_AMMO_MAX; i++) {
      const x = pl.x - 8 + i * 4;
      if (i < me.am) g.fillStyle(0xf4f8ff, 0.95).fillCircle(x, y, 1.4);
      else g.fillStyle(0x0c0f14, 0.45).fillCircle(x, y, 1.2);
    }
    // 쿨타임
    const cd = Math.max(0, ARENA_THROW_CD_MS - (now - this.lastThrowAt));
    if (cd > 0) {
      g.fillStyle(0x0c0f14, 0.55).fillRect(pl.x - 9, y + 3, 18, 1.5);
      g.fillStyle(0xbfe0ff, 0.9).fillRect(pl.x - 9, y + 3, 18 * (1 - cd / ARENA_THROW_CD_MS), 1.5);
    }
    if (!arenaThrowing(this.state) || me.out) return;
    // 겨누기: 폰은 끄는 동안, PC는 마우스가 캔버스 위에 있을 때
    const m = this.mouse;
    const a = this.touchAim ?? (m && now - m.at < MOUSE_IDLE_MS ? this.mouseAngle() : null);
    if (a === null) return;
    const sx = pl.x;
    const sy = pl.y - 6;
    const end = aimEnd(sx, sy, a);
    const len = Math.hypot(end.x - sx, end.y - sy);
    // 눈이 없으면 주황, 쿨타임 중이면 흐리게 — 얼음판(밝은 바닥)에서도 보이게 어두운 테를 두른다
    const col = me.am <= 0 ? 0xffa060 : 0xffffff;
    const al = me.am > 0 && cd <= 0 ? 0.95 : 0.55;
    for (let d = 6; d <= len; d += 7) {
      const k = d / len;
      const x = sx + ((end.x - sx) * d) / len;
      const y2 = sy + ((end.y - sy) * d) / len;
      g.fillStyle(0x1a2430, 0.5 * al * (1 - k * 0.5)).fillCircle(x, y2, 1.7);
      g.fillStyle(col, al * (1 - k * 0.5)).fillCircle(x, y2, 1);
    }
    // 가장 멀리 가는 곳
    g.lineStyle(1.4, 0x1a2430, 0.45 * al).strokeCircle(end.x, end.y, 3.2);
    g.lineStyle(0.8, col, 0.8 * al).strokeCircle(end.x, end.y, 3.2);
  }

  private publishHud(me: ArenaFighterView | null, pl: Player, now: number): void {
    const here = this.d.here();
    const near = here && nearArena(pl.x, pl.y);
    const fighter = here && !!me;
    const pile = !!me && fighter && !me.out && pileNear(pl.x, pl.y) >= 0;
    const cd = this.lastThrowAt + ARENA_THROW_CD_MS > now ? Date.now() + (this.lastThrowAt + ARENA_THROW_CD_MS - now) : 0;
    const h = this.hud;
    if (h.near === near && h.fighter === fighter && h.pile === pile && h.scoop === this.scoopSent && Math.abs(h.cd - cd) < 50) return;
    this.hud = { near, fighter, pile, scoop: this.scoopSent, cd };
    bridge.emit("arena:hud", this.hud);
  }

  // ── 소식 ──

  private onMsg(m: ArenaS2C): void {
    if (this.destroyed) return;
    switch (m.t) {
      case "arBall":
        this.addBall(m.n, m.sid, m.x, m.y, m.a, m.at);
        break;
      case "arHit":
        this.hit(m);
        break;
      case "arPos":
        this.warpTo(m.x, m.y);
        break;
      case "arState":
        if (!m.s) this.clearBalls();
        break;
      default:
        break;
    }
  }

  private addBall(n: number, sid: Sid, x: number, y: number, a: number, at: number): void {
    if (this.balls.has(n) || ![n, x, y, a, at].every(Number.isFinite)) return;
    this.balls.set(n, { n, sid, x, y, a, at, img: null, shadow: null, z: BALL_Z0 });
    // 내 던지기 소리는 누른 순간 이미 냈다
    if (sid !== this.mySid && this.onScreen(x, y)) this.d.sfx.snow("toss", 0.4);
  }

  private updateBalls(): void {
    if (!this.balls.size) return;
    const s = this.d.scene;
    const now = this.d.net().serverNow();
    for (const b of this.balls.values()) {
      const t = now - b.at;
      if (t > ARENA_BALL_MAX_MS + BALL_GRACE_MS) {
        const p = arenaBallPos(b.x, b.y, b.a, ARENA_BALL_MAX_MS);
        this.puff(p.x, p.y - 1, p.y, false);
        this.dropBall(b);
        continue;
      }
      const tt = Math.max(0, Math.min(ARENA_BALL_MAX_MS, t));
      const p = arenaBallPos(b.x, b.y, b.a, tt);
      const u = tt / ARENA_BALL_MAX_MS;
      b.z = BALL_Z0 + BALL_ARC * Math.sin(Math.PI * u) - 4 * u;
      if (!b.img) {
        b.shadow = markCharTint(s.add.image(p.x, p.y, SNOWFIGHT_TEX.shadow).setDepth(DEPTH.decal + p.y));
        b.img = markCharTint(s.add.sprite(p.x, p.y, SNOWFIGHT_TEX.ball, 0).setOrigin(0.5, 0.5));
      }
      b.img.setPosition(Math.round(p.x), Math.round(p.y - b.z)).setDepth(p.y + 0.5).setFrame(this.d.reduced ? 0 : Math.floor(tt / 70) % 2);
      b.shadow!.setPosition(Math.round(p.x), Math.round(p.y)).setDepth(DEPTH.decal + p.y).setAlpha(0.5);
    }
  }

  private hit(m: Extract<ArenaS2C, { t: "arHit" }>): void {
    const b = this.balls.get(m.n);
    const z = b?.z ?? BALL_Z0;
    const a = b?.a ?? 0;
    if (b) this.dropBall(b);
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    if (m.k === "p" && m.sid !== undefined) {
      const pos = this.posOf(m.sid);
      const side = Math.cos((a * Math.PI) / 180) >= 0 ? 1 : -1;
      if (pos) {
        const mine = m.sid === this.mySid;
        pos.view.snowHit(mine ? this.d.scene.time.now : performance.now(), side, z);
        this.puff(pos.x, pos.y - z, pos.y + 1, true);
        this.floatText(`-${ARENA_HIT_DMG}`, pos.x, pos.y, mine ? 0xff7a6a : 0xffc8a8);
        if (mine && !this.d.reduced) this.d.scene.cameras.main.shake(120, 0.004);
      } else this.puff(m.x, m.y - z, m.y + 1, true);
      return;
    }
    if (m.k === "w" || m.k === "r") {
      this.puff(m.x, m.y - 5, m.y + 1, true);
      return;
    }
    // 아무것도 못 맞히고 떨어졌다
    this.puff(m.x, m.y - 1, m.y, false);
    if (this.onScreen(m.x, m.y)) this.d.sfx.snow("land", 0.45);
  }

  private dropBall(b: Ball): void {
    b.img?.destroy();
    b.shadow?.destroy();
    this.balls.delete(b.n);
  }

  private clearBalls(): void {
    for (const b of [...this.balls.values()]) this.dropBall(b);
  }

  /** 서버가 나를 옮겼다 (경기 시작 자리·끝나고 아치 밖·경기 중 울타리 안 구경꾼) */
  private warpTo(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !this.d.here()) return;
    const pl = this.d.player();
    this.d.leaveRides();
    pl.warp(x, y, this.d.scene.time.now, null);
    if (inArenaFence(x, y)) this.placedInAt = performance.now();
    this.prevX = x;
    this.prevY = y;
    this.d.recenter();
  }

  // ── 연출 ──

  private onScreen(x: number, y: number): boolean {
    const v = this.d.scene.cameras.main.worldView;
    return x > v.x - 40 && x < v.right + 40 && y > v.y - 40 && y < v.bottom + 40;
  }

  /** 퍽 (big = 사람·벽에 맞음) */
  private puff(x: number, y: number, depthY: number, big: boolean): void {
    if (!this.onScreen(x, y)) return;
    const s = this.d.scene;
    const img = markCharTint(s.add.sprite(Math.round(x), Math.round(y), SNOWFIGHT_TEX.puff, 0).setDepth(depthY + 0.6));
    img.setScale(big ? 0.85 : 0.55);
    let f = 0;
    const step = () => {
      f++;
      if (f >= PUFF_FRAMES || !img.scene) {
        img.destroy();
        return;
      }
      img.setFrame(f);
      s.time.delayedCall(PUFF_STEP_MS, step);
    };
    s.time.delayedCall(PUFF_STEP_MS, step);
    if (big) this.d.sfx.snow("hit", 0.8);
  }

  /** 머리 위로 떠오르는 「-20」 */
  private floatText(text: string, x: number, y: number, tint: number): void {
    if (!this.onScreen(x, y)) return;
    this.d.atlas.ensure(text);
    const t = this.d.scene.add.bitmapText(x, y - 26, FONT_KEY, text, FONT_PX).setOrigin(0.5, 1).setDepth(DEPTH.labels + 3).setTint(tint);
    this.floaters.push({ text: t, born: performance.now(), x, y: y - 26 });
    if (this.floaters.length > 12) this.floaters.shift()?.text.destroy();
  }

  private updateFloaters(now: number, ls: number): void {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      const k = (now - f.born) / FLOAT_MS;
      if (k >= 1 || !f.text.scene) {
        f.text.destroy();
        this.floaters.splice(i, 1);
        continue;
      }
      f.text
        .setScale(ls)
        .setPosition(f.x, f.y - 10 * ls * k)
        .setAlpha(k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.scoopSent) this.d.net()?.arScoop(false);
    if (this.framed) {
      this.framed = false;
      this.d.frame(false);
    }
    for (const u of this.off) u();
    this.off.length = 0;
    this.clearBalls();
    for (const f of this.floaters) f.text.destroy();
    this.floaters.length = 0;
    this.gfx.destroy();
    this.aimGfx.destroy();
    // 장면이 내려가는 중이라 그림(경기복)은 건드리지 않는다 — 장면을 다시 만들면 새 아바타가 경기 상태대로 다시 입는다
    this.dressed.clear();
    const pl = this.d.player();
    if (pl) pl.arenaSpeed = null;
  }
}
