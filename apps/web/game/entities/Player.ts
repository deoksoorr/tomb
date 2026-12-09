import * as Phaser from "phaser";
import { mateFxOf } from "@/lib/deep/mates";
import { DIR, isAvatarBody, JUMP_MS, STATE, titleOfLook, type DirId, type Seat, type StateName } from "@tomb/protocol";
import { champSpeedAdd } from "@/lib/champPerks";
import { chairSpeedAdd } from "@/lib/chairPerks";
import { titlePerk } from "@/lib/titles";
import { foodMoveMul } from "@/lib/cooking/rules";
import { canJump, jumpHeight, shadowScale } from "../logic/jump";
import { emptyMove, faceToward, resolveMove, type MoveInput } from "../logic/movement";
import { standPoint } from "../logic/sit";
import type { NetPose } from "../net/sendThrottle";
import type { GlyphAtlas } from "../text/GlyphAtlas";
import { AvatarView, SIT_CHAIR_LIFT } from "./AvatarView";
import { cookFxOfBuffs } from "./CookFxView";
import { bridge } from "../bridge";
import { avatarColorSpec } from "../sprites/avatar";
import { prefersReducedMotion } from "../config";
import { MyFoodView } from "../camp/foodFx";
import { Bounce, type BounceKind, type BounceOpts, type Contact } from "../logic/bounce";
import { WetGate } from "../logic/wetGate";

// 내 캐릭터. 입력은 즉시 로컬에서 반영한다 (서버를 기다리지 않음, 서버 보정도 없음).
// 상태 머신: idle | walk | run | sitGround | sitChair | jump | hang | swing | swim | dive
//  - 앉기: 빈 좌석이 24px 안이면 서버에 점유 요청과 "동시에" 좌석으로 부드럽게 스냅 (지연 숨김),
//          거절되면 원래 자리로 돌아가 바닥 앉기. 좌석이 없으면 그 자리에서 바닥 앉기.
//  - 앉은 채 이동 입력 → 일어선 뒤 이동.
//  - 점프(Space): JUMP_MS 동안 그림만 포물선으로 띄우고(발 위치·물리 바디는 그대로) 뛰기 직전 속도로 계속 간다.
//    공중에 있는 동안 묘비·의자 충돌은 씬이 끄고, 착지하면 onLand로 알린다.
//  - 긴 벤치에 앉은 채 ←/→: 옆 좌석으로 옮겨 앉기 (moveSeat, 서버가 같은 가구 안 이동을 원자적으로 처리)
//  - 매달리기(나무)·그네: 그 자리에 붙어 있고(물리 바디 끔) 이동 입력이 들어오면 내려온다
//  - 해먹: 매달리기·그네처럼 그 자리에 붙어 누워 흔들흔들 (1인 자리)
//  - 트램펄린에서 내리기(F14): 바로 내려앉지 않고 내리려는 방향(offWish)만 기억 → 씬(PlazaRides)이 지금 튀는 한 번이
//    매트에 닿는 순간 hopOff로 옆 땅에 폴짝 뛰어내리게 한다 (점프 상태라 다른 사람에게도 같은 포물선으로 보인다)
//  - 물(강·호수) 안: 자동으로 수영, E로 잠수 토글. 물속에서는 느리고 점프·앉기가 안 된다. 강에서는 물살(current)에 살짝 떠내려간다

const BODY_W = 8;
const BODY_H = 5;
const SNAP_MS = 160;
/** 물속 이동 속도 배율 */
export const SWIM_SPEED = 0.6;
/** 11/16 r18 물가 경계에서 헤엄↔걷기가 바뀌기까지 (ms — 11/29 경계 가까이에서만, logic/wetGate) */
export { WET_HOLD_MS } from "../logic/wetGate";
export const DIVE_SPEED = 0.45;
/**
 * 땅 위 걸음 배율 상한 (타는 펫 × 칭호(+ 11/17 다관왕 0.01) × 캠핑장 먹거리). 실시간 서버는 달리기 × 1.5를 넘는 이동을 버린다 → 그 안쪽.
 * 먹거리 없이 가장 빠른 조합 = (1.08 + 0.01) × 1.35 = 1.4715 < 1.48 (lib/champPerks CHAMP_MULTI_SPEED).
 * 11/24 회장님 독대 2관왕 +0.02가 더해지면 (1.08 + 0.01 + 0.02) × 1.35 = 1.4985 → 여기서 1.48로 자른다 (서버 1.5 안 — lib/chairPerks CHAIR_DUO_SPEED)
 */
export const MAX_GROUND_MUL = 1.48;

/** 붙어 있는 자세(앵커): 나무·그네·해먹 + 50번 시소·트램펄린·회전목마 */
export const ATTACH_KINDS = ["hang", "swing", "hammock", "seesaw", "trampoline", "carousel", "lie", "read", "bath", "ferris", "balloon"] as const;
export type AttachKind = (typeof ATTACH_KINDS)[number];
export function isAttachKind(k: string): k is AttachKind {
  return (ATTACH_KINDS as readonly string[]).includes(k);
}

export type SeatRequester = {
  sit(seatId: string): void;
  stand(): void;
};

/** 11/18 눈뭉치에 맞아 밀리는 거리·시간 · 다시 밀리기까지 */
const SNOW_PUSH_PX = 7;
const SNOW_PUSH_MS = 150;
const SNOW_PUSH_GAP_MS = 1_000;

export class Player {
  readonly view: AvatarView;
  readonly body: Phaser.Physics.Arcade.Body;
  state: StateName = "idle";
  dir: DirId = DIR.down;
  /** 앉아 있거나 스냅 중인 좌석 */
  seat: Seat | null = null;
  private preSit: { x: number; y: number } | null = null;
  private snap: Phaser.Tweens.Tween | null = null;
  private readonly move = emptyMove();
  airborne = false;
  private jumpStart = 0;
  private landedAt = -Infinity;
  private jumpVx = 0;
  private jumpVy = 0;
  /** 착지 직후 (묘비에 겹쳐 내렸으면 씬이 밀어낸다) */
  onLand: (() => void) | null = null;
  /** 매달리기·그네·해먹: 붙어 있는 자리 (발 위치) */
  private anchor: { x: number; y: number } | null = null;
  /** 매달리기·그네: 차지한 1인 자리 id (world.ts spotSeatId — 서버가 점유를 판정한다) */
  spotId: string | null = null;
  private diving = false;
  /** 발밑이 물인지 (씬이 넣어 준다) */
  water: ((x: number, y: number) => boolean) | null = null;
  /** 물가 경계 히스테리시스 (r18): 경계 가까이에서는 새 값이 WET_HOLD_MS 이어져야, 경계에서 2px 넘게 들어가면 바로 바뀌어요 (11/29 logic/wetGate) */
  private readonly wetGate = new WetGate();
  /** 11/16 r19 헤엄치다 배·놀거리에 부딪혀 튕겨 나가는 중 (물리 충돌이 데크·난간을 그대로 막아요) · 지난 프레임 속도 · 시각 */
  private readonly bounce = new Bounce();
  private lastVx = 0;
  private lastVy = 0;
  private lastStepAt = 0;
  /** 물살 (px/초, 씬이 넣어 준다). 물속에 있는 동안 이동 속도에 더한다 */
  current: ((x: number, y: number) => { vx: number; vy: number }) | null = null;
  /** 옆자리로 옮겨 앉는 중이면 원래 좌석 (서버가 거절하면 되돌아간다) */
  private moveFrom: Seat | null = null;
  /** 조각배(50번)에 타고 있으면 그 배 자리 id. 위치는 씬의 BoatRide가 물 위로 옮긴다 (물리 바디 끔) */
  boatSeatId: string | null = null;
  /** 11/16 범퍼카에 타고 있으면 그 차 자리 id. 위치는 씬의 BumperRide가 링크 안에서 옮긴다 (물리 바디 끔) */
  carSeatId: string | null = null;
  /** 동물원 타는 펫에 올라타 걸을 때의 속도 배율 (타지 않으면 1 — 씬의 zoo/Riding이 정한다, 물속에서는 쓰지 않는다) */
  rideMul = 1;
  /** 11/15 캠핑장 커피·꿀호떡: 걸음 배율 (1 = 그대로). 장면(마을·캠핑장)이 매 프레임 넣는다 — 사냥터에는 없다 */
  boost = 1;
  /** 11/15 취기: 걸을 때 이동 방향이 좌우로 흔들리는 폭 (라디안, 0 = 똑바로). 조작은 그대로 된다 */
  sway = 0;
  /** 11/15 캠핑장 먹거리·마실 거리 효과 (마을·캠핑장 = titleSpeed인 장면에서만 — 집·상점에는 없다) */
  private food: MyFoodView | null = null;
  /**
   * 단 칭호의 마을 이동 속도 (lib/titles GRADE_SPEED + 11/16 1위·명예 갈래 +2%). 마을(WorldScene)만 켠다 — 상점·집·분양 마을 안은 그대로,
   * 물속·놀이기구·배는 원래 속도 (서버 속도 검증 안: 가장 빠른 1.08 × 타는 펫 1.35 = 1.458 < 1.5, 그리고 MAX_GROUND_MUL로 자른다).
   * 11/17 다관왕(지난주 2·3관왕)은 같은 자리에 +0.01 → (1.08 + 0.01) × 1.35 = 1.4715 < 1.48 (착용 증서로 온 1위 값 — 서버가 정한 값)
   */
  titleSpeed = false;
  private titleLook: readonly string[] | null = null;
  private titleMul = 1;
  /** 12/9 마지막으로 이동 속도를 정한 능력 칭호 */
  private titlePerkId: string | null | undefined = undefined;
  /** 12/5 동료 물고기 「출근길 해마」 마을 이동 속도 배율 (titleSpeed 장면 = 마을만, MAX_GROUND_MUL 안 — lib/deep/mates) */
  private mateMove = 1;
  /** 트램펄린에서 내리려는 방향(입력 벡터)과 누른 시각. 씬이 매트에 닿는 순간 hopOff를 부른다 (F14) */
  offWish: { ax: number; ay: number; at: number } | null = null;
  /** 놀이기구 2: 관람차가 돌거나 열기구가 떠 있는 동안 — 이동·점프로 내려오지 않는다 (내리기는 SkyRides가 정한다) */
  rideLock = false;
  /**
   * 12/3 눈싸움 배틀존 선수: 땅 위 걸음을 마을 기본 걷기·달리기 속도 그대로 (12/4 달리기 허용 — WALK_SPEED·RUN_SPEED, 서버 ARENA_SPEED와 같다).
   * 칭호·타는 펫·먹거리·요리 속도 배율·취기 휘청·눈 맞아 밀림·점프는 끈다. false = 평소 (장면의 arena/ArenaMatch가 경기 동안만 켠다)
   */
  arenaPlain = false;
  /** 뛰어내리기(hopOff) 점프의 시작 높이 — 매트 위 높이에서 땅까지 포물선에 섞어 내린다 */
  private hopBase = 0;

  private readonly offStaff: () => void;
  private readonly offDex: () => void;
  private readonly offSprout: () => void;
  private readonly offCook: () => void;
  private readonly offLook: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    atlas: GlyphAtlas,
    x: number,
    y: number,
    color: string,
    name: string,
    body = "hood",
  ) {
    // 46·25번: 내 염색·몸 모양의 출처는 마지막 착용 증서(look:set) 하나 → 어느 장면(월드·상점·집·마을)에서 만들어도 같은 모습
    const last = bridge.last("look:set");
    this.view = new AvatarView(scene, atlas, x, y, avatarColorSpec(color, last?.dye), name, true, [], isAvatarBody(last?.body) ? last.body : body);
    // 주간 1위 배지·오라도 마지막 착용 증서 값으로 (어느 장면에서 만들어도 같게)
    this.view.setChamp(last?.champ);
    this.view.setKingKey(name); // 12/9 소각 레이스 1위면 머리 위 왕관 (KingCrownView)
    this.view.setMgr(last?.mgr === 1); // 11/16 매니저 칭호
    // 그 장면 안에 있는 동안 염색·외형 바꾸기·꾸미기를 바꿔도 바로 (예전엔 상점 안에서는 나가야 바뀌었다)
    this.offLook = bridge.on("look:set", (e) => {
      // 장면이 정리돼 그림이 사라졌으면 (게임 종료 등) 더 듣지 않는다
      if (!this.view.sprite.scene) return this.offLook();
      this.view.changeLook(Array.isArray(e.look) ? e.look.filter((v): v is string => typeof v === "string") : null, { dye: e.dye, body: e.body, champ: e.champ, mgr: e.mgr });
    });
    // 31번 운영자 계정이면 내 캐릭터도 저승사자 차림·금빛 이름표·「운영자」 칭호 (/api/me가 알려 준 값, 바뀌면 바로). 이름은 닉네임 그대로
    this.view.setStaff(bridge.last("me:staff")?.on === true);
    this.offStaff = bridge.on("me:staff", ({ on }) => this.view.setStaff(on));
    // 도감 100% 배지 (내 도감 상태가 바뀌면 바로)
    this.view.setDexBadge(bridge.last("me:dex")?.bits);
    this.offDex = bridge.on("me:dex", ({ bits }) => this.view.setDexBadge(bits));
    // 11/22 새싹 (총 접속 3시간 미만 새 이웃이면 내 이름표 왼쪽에도 — 실시간 서버 welcome이 알려 준 끝 시각)
    this.view.setSprout(bridge.last("me:sprout")?.until);
    this.offSprout = bridge.on("me:sprout", ({ until }) => this.view.setSprout(until));
    // 12/1 내 요리 꾸미기 버프 (요리 API 응답마다 — 접속이 끊겨도 내 화면엔 바로)
    this.view.setCook(cookFxOfBuffs(bridge.last("me:cookBuffs")?.buffs));
    this.offCook = bridge.on("me:cookBuffs", ({ buffs }) => {
      if (!this.view.sprite.scene) return this.offCook();
      this.view.setCook(cookFxOfBuffs(buffs));
    });
    scene.physics.add.existing(this.view.sprite);
    this.body = this.view.sprite.body as Phaser.Physics.Arcade.Body;
    const s = this.view.sprite;
    this.body.setSize(BODY_W, BODY_H, false);
    // 발밑 박스: 원점(발바닥) 기준으로 가운데 정렬
    this.body.setOffset(s.width * s.originX - BODY_W / 2, s.height * s.originY - BODY_H);
    this.body.setCollideWorldBounds(true);
  }

  get sprite(): Phaser.GameObjects.Sprite {
    return this.view.sprite;
  }
  get x(): number {
    return this.view.sprite.x;
  }
  /** 발밑 y (의자에 올려 그린 만큼은 빼고) */
  get y(): number {
    return this.view.sprite.y + (this.state === "sitChair" ? SIT_CHAIR_LIFT : 0);
  }
  get sitting(): boolean {
    return this.state === "sitGround" || this.state === "sitChair";
  }
  /** 나무에 매달리거나 그네를 타거나 해먹에 누운 중 */
  get anchored(): boolean {
    return this.anchor !== null;
  }
  /** 물속 (수영/잠수) */
  get inWater(): boolean {
    return this.state === "swim" || this.state === "dive";
  }
  /** 조각배에 타고 있다 */
  get inBoat(): boolean {
    return this.boatSeatId !== null;
  }
  /** 범퍼카에 타고 있다 (11/16) */
  get inCar(): boolean {
    return this.carSeatId !== null;
  }

  /** 네트워크로 보낼 논리 상태. 의자에 앉으면 스냅 도중에도 좌석 앵커를 보낸다 */
  netPose(out: NetPose): NetPose {
    if (this.state === "sitChair" && this.seat) {
      out.x = this.seat.x;
      out.y = this.seat.y;
    } else if (this.anchor) {
      out.x = this.anchor.x;
      out.y = this.anchor.y;
    } else {
      out.x = this.x;
      out.y = this.y;
    }
    out.state = STATE[this.state];
    out.dir = this.dir;
    return out;
  }

  /** 점프 시작. 앉아 있으면 점프 대신 일어난다. 뛰었으면 true */
  jump(now: number, seats: SeatRequester | null): boolean {
    if (this.arenaPlain) return false;
    if (this.sitting) {
      this.stand(now, seats);
      return false;
    }
    if (this.anchor) {
      if (!this.rideLock) this.leaveAnchor(now);
      return false;
    }
    if (this.inWater || this.inBoat || this.inCar) return false;
    if (!canJump(now, this.airborne, this.landedAt) || !this.body.enable) return false;
    this.airborne = true;
    this.jumpStart = now;
    // 뛰기 직전의 이동 방향·속도를 그대로 유지한다 (달리기 점프 가능)
    this.jumpVx = this.body.velocity.x;
    this.jumpVy = this.body.velocity.y;
    this.state = "jump";
    this.view.apply(this.state, this.dir, now);
    return true;
  }

  private readonly poseDelta = { x: 0, y: 0 };
  /** 매달리기·그네·수영 연출로 표시 원점이 움직인 만큼 바디 오프셋도 옮겨 발 위치(충돌)는 그대로 둔다 */
  private syncPose(): void {
    const d = this.view.consumeOriginDelta(this.poseDelta);
    if (d.x || d.y) this.body.setOffset(this.body.offset.x + d.x, this.body.offset.y + d.y);
  }

  private setHop(h: number): void {
    const d = this.view.setHop(h, shadowScale(h));
    // 표시 원점이 올라간 만큼 바디 오프셋도 올려 발 위치(충돌)는 그대로 둔다
    if (d) this.body.setOffset(this.body.offset.x, this.body.offset.y + d);
  }

  /** 점프를 바로 끝낸다 (순간이동·일어서기 등) */
  private endJump(now: number): void {
    if (!this.airborne) return;
    this.airborne = false;
    this.landedAt = now;
    this.hopBase = 0;
    this.setHop(0);
  }

  /** 매 프레임. 이번 프레임에 걷기 시작했으면 true (카메라 복귀 신호) */
  update(input: MoveInput, now: number, seats: SeatRequester): boolean {
    if (this.titleSpeed) {
      this.food ??= new MyFoodView(this.scene, prefersReducedMotion());
      [this.boost, this.sway] = this.food.update(this.view, now);
    }
    const moved = this.step(input, now, seats);
    this.syncPose();
    return moved;
  }

  private step(input: MoveInput, now: number, seats: SeatRequester): boolean {
    if (this.airborne) {
      const t = now - this.jumpStart;
      if (t < JUMP_MS) {
        this.setHop(jumpHeight(t) + this.hopBase * (1 - t / JUMP_MS));
        this.body.setVelocity(this.jumpVx, this.jumpVy);
        return false;
      }
      this.endJump(now);
      this.state = "idle";
      this.onLand?.();
    }
    resolveMove(input, this.dir, this.move);
    // 조각배·범퍼카: 이동은 씬(BoatRide·BumperRide)이 노 젓기·운전으로 처리한다
    if (this.boatSeatId || this.carSeatId) return false;
    if (this.anchor) {
      if (!this.move.moving || this.rideLock) {
        this.view.apply(this.state, this.dir, now);
        return false;
      }
      if (this.state === "trampoline") {
        // 트램펄린: 내리려는 방향만 기억하고 그쪽을 본다 (뛰어내리기는 씬이 매트에 닿는 순간에)
        this.offWish = { ax: input.ax, ay: input.ay, at: this.offWish?.at ?? now };
        this.dir = this.move.dir;
        this.view.apply(this.state, this.dir, now);
        return false;
      }
      this.leaveAnchor(now);
    }
    const wasMoving = this.state === "walk" || this.state === "run" || this.state === "swim" || this.state === "dive";
    if (this.sitting) {
      if (!this.move.moving) {
        this.body.setVelocity(0, 0);
        this.view.apply(this.state, this.dir, now);
        return false;
      }
      this.stand(now, seats);
    }
    // 11/16 r18 사용자 "물가를 비스듬히 걸으면 튀어요" → 물가 경계에서 헤엄·걷기가 프레임마다 바뀌지 않게 잠깐 버텨요 (히스테리시스, 마을 강·호수도 같이)
    const wet = this.water ? this.wetGate.step(this.water, this.x, this.y, now) : false;
    if (!wet) this.diving = false;
    // 12/9 이동 속도는 능력 칭호 칸 기준 (내 정보 me.perkTitle — 머리 위에 보이는 칭호와 따로. 아직 모르면 보이는 칭호)
    const perkTitle = bridge.last("me:perkTitle");
    const perkId = perkTitle ? perkTitle.id : titleOfLook(this.view.wearing);
    if (this.titleSpeed && (this.view.wearing !== this.titleLook || perkId !== this.titlePerkId)) {
      this.titleLook = this.view.wearing;
      this.titlePerkId = perkId;
      this.titleMul = titlePerk(perkId).speed;
      this.mateMove = mateFxOf(this.titleLook).villageMove;
    }
    // 땅 위 배율: 타는 펫 × 칭호 × 11/15 캠핑장 먹거리 — 실시간 서버 속도 검증(달리기 × 1.5) 안에서 (MAX_GROUND_MUL)
    // 11/24 회장님 독대 2관왕 +2%도 같은 자리 (레이스 다관왕 +1%와 더한다 — 가장 빠른 칭호·펫과 겹치면 MAX_GROUND_MUL이 자른다, lib/chairPerks)
    const perkAdd = this.titleSpeed ? champSpeedAdd(this.view.champBits) + chairSpeedAdd(bridge.last("me:chair")?.perk) : 0;
    // 12/1 요리 버프 「이동 속도 +10%」 (마을·캠핑장 — 바베큐 걸음과 같은 자리, lib/cooking foodMoveMul). 실시간 서버 속도 검증은 달리기 × 1.5 고정이라 MAX_GROUND_MUL 안이면 된다
    // 12/7 동상 1위 「걸음 축복」 이동 속도 +10% (요리 버프와 더한다 — 같은 자리, MAX_GROUND_MUL이 자른다. lib/statue)
    const bless = this.titleSpeed ? bridge.last("me:bless") : null;
    const blessMove = bless && bless.kind === "move" && bless.until > Date.now() ? bless.value : 0;
    const cookMove = this.titleSpeed ? foodMoveMul(bridge.last("me:cookBuffs")?.buffs, Date.now()) + blessMove : 1;
    const arena = this.arenaPlain && !wet;
    const mul = wet
      ? this.diving
        ? DIVE_SPEED
        : SWIM_SPEED
      : arena
        ? 1
        : Math.min(MAX_GROUND_MUL, this.rideMul * (this.titleSpeed ? (this.titleMul + perkAdd) * this.mateMove : 1) * this.boost * cookMove);
    // 강물에 떠내려가는 만큼 (가만히 있어도 흘러간다)
    const cur = wet && this.current ? this.current(this.x, this.y) : null;
    const cvx = cur ? cur.vx : 0;
    const cvy = cur ? cur.vy : 0;
    // 11/16 r19 부딪혀 튕기는 중: 밀려나는 속도를 더하고, 잠깐 방향키가 덜 먹어요 (물 밖이면 그만)
    const dt = this.lastStepAt ? Math.min(100, now - this.lastStepAt) : 16;
    this.lastStepAt = now;
    if (!wet) this.bounce.reset();
    const kick = this.bounce.take(dt);
    const kvx = dt > 0 ? (kick.dx * 1000) / dt : 0;
    const kvy = dt > 0 ? (kick.dy * 1000) / dt : 0;
    const ctrl = wet ? this.bounce.control(now) : 1;
    // 11/18 눈뭉치에 맞아 살짝 밀리는 중 (물에 들어가면 그만)
    const pushing = !wet && !arena && now - this.pushAt < SNOW_PUSH_MS;
    const pvx = pushing ? this.pushVx : 0;
    const pvy = pushing ? this.pushVy : 0;
    if (this.move.moving) {
      let vx = this.move.vx * ctrl;
      let vy = this.move.vy * ctrl;
      if (this.sway > 0 && !wet && !arena) {
        // 취기: 가는 방향이 천천히 좌우로 기운다 (갈지자). 속도는 그대로
        const a = this.sway * Math.sin(now / 330);
        const c = Math.cos(a);
        const sn = Math.sin(a);
        [vx, vy] = [vx * c - vy * sn, vx * sn + vy * c];
      }
      this.body.setVelocity(vx * mul + cvx + kvx + pvx, vy * mul + cvy + kvy + pvy);
      this.dir = this.move.dir;
      this.state = wet ? (this.diving ? "dive" : "swim") : this.move.running ? "run" : "walk";
    } else {
      this.body.setVelocity(cvx + kvx + pvx, cvy + kvy + pvy);
      this.state = wet ? (this.diving ? "dive" : "swim") : "idle";
    }
    this.lastVx = this.body.velocity.x;
    this.lastVy = this.body.velocity.y;
    this.view.apply(this.state, this.dir, now);
    return this.move.moving && !wasMoving;
  }

  /**
   * 11/16 r19 헤엄치다 배·놀거리에 부딪혔어요 (씬의 충돌 콜백): 닿은 면 바깥으로 살짝 튕겨 나가요 (들이받던 속도에 비례).
   * 데크·난간은 물리 충돌이 그대로 막아요. 튕겼으면 그 세기 (방금 튕겼으면 0)
   */
  knock(c: Pick<Contact, "nx" | "ny">, now: number, kind: BounceKind = "swim", opts: BounceOpts & { rvx?: number; rvy?: number } = {}): number {
    if (this.boatSeatId || this.carSeatId || !this.inWater) return 0;
    // rvx·rvy = 부딪힌 것의 속도 (움직이는 배) — 서로 다가간 만큼 세게
    return this.bounce.hit(now, c, kind, this.lastVx - (opts.rvx ?? 0), this.lastVy - (opts.rvy ?? 0), opts);
  }

  /**
   * 11/18 눈싸움 「맞으면 살짝 밀리는 것만」: 서 있거나 걷는 중이면 (ux,uy) 쪽으로 SNOW_PUSH_PX를 SNOW_PUSH_MS에 걸쳐 밀린다.
   * 경직 없이 방향키는 그대로 먹고, 물리 충돌(벽 등)은 평소처럼 막는다. 밀려날 자리가 물이면 밀지 않는다.
   * 1초 안에 또 맞으면 겹치지 않는다. 앉음·탄 것·자리·놀이기구·물속은 밀지 않는다. 밀린 위치는 평소 이동처럼 서버에 간다
   */
  /** 11/30 자동 채집 일터 자리에 서 있는 동안: 서 있기 상태지만 눈에 맞아도 밀리지 않는다 (밀리면 자리에서 벗어나 자동 채집이 꺼졌다 — 낚시는 앉아 있어 원래 안 밀린다). WorkZones가 켜고 끈다 */
  holdPlace = false;
  snowPush(ux: number, uy: number, now: number): void {
    if (now - this.pushAt < SNOW_PUSH_GAP_MS) return;
    if (this.holdPlace || this.arenaPlain) return;
    if (!(this.state === "idle" || this.state === "walk" || this.state === "run") || this.view.ridingOn || this.anchor || this.boatSeatId || this.carSeatId) return;
    const m = Math.hypot(ux, uy);
    if (!(m > 0)) return;
    if (this.water?.(this.x + (ux / m) * SNOW_PUSH_PX, this.y + (uy / m) * SNOW_PUSH_PX)) return;
    const v = (SNOW_PUSH_PX * 1000) / SNOW_PUSH_MS;
    this.pushAt = now;
    this.pushVx = (ux / m) * v;
    this.pushVy = (uy / m) * v;
  }
  private pushAt = -Infinity;
  private pushVx = 0;
  private pushVy = 0;

  /** 좌석에 앉기 (요청과 동시에 스냅 시작) — seat가 null이면 바닥 앉기 */
  sit(seat: Seat | null, now: number, seats: SeatRequester | null): void {
    this.body.setVelocity(0, 0);
    if (!seat) {
      this.state = "sitGround";
      this.view.apply(this.state, this.dir, now);
      return;
    }
    this.seat = seat;
    this.preSit = { x: this.x, y: this.y };
    seats?.sit(seat.id);
    this.state = "sitChair";
    this.dir = seat.facing;
    this.body.enable = false;
    this.view.depthOverride = seat.y + 1;
    this.view.apply(this.state, this.dir, now);
    this.snap?.stop();
    this.snap = this.scene.tweens.add({
      targets: this.view.sprite,
      x: seat.x,
      y: seat.y - SIT_CHAIR_LIFT,
      duration: SNAP_MS,
      ease: "Sine.easeOut",
    });
  }

  /** 긴 벤치에서 옆 좌석으로 옮겨 앉기 (앉은 상태 그대로 미끄러지듯) */
  moveSeat(seat: Seat, now: number, seats: SeatRequester | null): void {
    if (this.state !== "sitChair" || !this.seat || this.seat.id === seat.id) return;
    this.moveFrom = this.seat;
    this.seat = seat;
    seats?.sit(seat.id);
    this.dir = seat.facing;
    this.view.depthOverride = seat.y + 1;
    this.view.apply(this.state, this.dir, now);
    this.snap?.stop();
    this.snap = this.scene.tweens.add({ targets: this.view.sprite, x: seat.x, y: seat.y - SIT_CHAIR_LIFT, duration: SNAP_MS, ease: "Sine.easeInOut" });
  }

  /** 서버가 내 좌석을 확정함 (옮겨 앉기 끝) */
  seatConfirmed(seatId: string): void {
    if (this.seat?.id === seatId) this.moveFrom = null;
  }

  /**
   * 나무에 매달리기 / 그네 타기: (ax, ay)에 붙는다. depth: 그 오브젝트 앞에 그리도록.
   * spotId: 이 자리의 1인 자리 id (점유 요청은 씬이 보낸다 — 일어서기(stand)가 먼저 나가야 해서)
   */
  attach(kind: AttachKind, ax: number, ay: number, depth: number, now: number, seats: SeatRequester | null, spotId: string | null = null): void {
    if (this.airborne) this.endJump(now);
    if (this.sitting) this.stand(now, seats);
    if (this.anchor) this.leaveAnchor(now);
    this.cancelSnap();
    this.anchor = { x: ax, y: ay };
    this.spotId = spotId;
    this.offWish = null;
    this.state = kind;
    // 17번: 나무에는 가지를 잡고 나무 쪽을 보며 매달린다 (뒷모습). 나머지는 앞을 본다
    this.dir = kind === "hang" ? DIR.up : DIR.down;
    this.body.setVelocity(0, 0);
    this.body.enable = false;
    this.view.depthOverride = depth;
    this.view.apply(this.state, this.dir, now);
    this.snap = this.scene.tweens.add({ targets: this.view.sprite, x: ax, y: ay, duration: 140, ease: "Sine.easeOut" });
  }

  /** 조각배에 탄다 (나루터에 매어 둔 자리 x,y로 미끄러지듯). 점유 요청은 씬이 보낸다 */
  board(seatId: string, x: number, y: number, dir: DirId, now: number, seats: SeatRequester | null, snap = true): void {
    if (this.airborne) this.endJump(now);
    if (this.sitting) this.stand(now, seats);
    if (this.anchor) this.leaveAnchor(now);
    this.cancelSnap();
    this.diving = false;
    this.boatSeatId = seatId;
    this.state = "boat";
    this.dir = dir;
    this.body.setVelocity(0, 0);
    this.body.enable = false;
    this.view.depthOverride = null;
    this.view.apply(this.state, this.dir, now);
    if (snap)
      this.snap = this.scene.tweens.add({
        targets: this.view.sprite,
        x,
        y,
        duration: 180,
        ease: "Sine.easeOut",
        onComplete: () => {
          this.snap = null;
        },
      });
    else this.view.sprite.setPosition(x, y);
  }

  /** 배 위에서의 위치·방향 (BoatRide가 매 프레임). 타는 동작(스냅)이 끝나기 전엔 위치를 건드리지 않는다 */
  boatTo(x: number, y: number, dir: DirId, now: number): void {
    if (!this.boatSeatId) return;
    if (!this.snap) this.view.sprite.setPosition(x, y);
    if (dir !== this.dir) {
      this.dir = dir;
      this.view.apply(this.state, this.dir, now);
    }
  }

  /** 같은 배 안에서 자리를 옮긴다 (2인승 뒷자리 → 노 젓는 앞자리) */
  boardSlide(seatId: string, x: number, y: number): void {
    if (!this.boatSeatId) return;
    this.boatSeatId = seatId;
    this.snap?.stop();
    this.snap = null;
    this.view.sprite.setPosition(x, y);
  }

  /** 범퍼카에 탄다 (세워 둔 차 자리 x,y로 미끄러지듯). 점유 요청은 씬이 보낸다 */
  boardCar(seatId: string, x: number, y: number, dir: DirId, now: number, seats: SeatRequester | null): void {
    if (this.airborne) this.endJump(now);
    if (this.sitting) this.stand(now, seats);
    if (this.anchor) this.leaveAnchor(now);
    this.cancelSnap();
    this.diving = false;
    this.carSeatId = seatId;
    this.state = "bumper";
    this.dir = dir;
    this.body.setVelocity(0, 0);
    this.body.enable = false;
    this.view.depthOverride = null;
    this.view.apply(this.state, this.dir, now);
    this.snap = this.scene.tweens.add({
      targets: this.view.sprite,
      x,
      y,
      duration: 200,
      ease: "Sine.easeOut",
      onComplete: () => {
        this.snap = null;
      },
    });
  }

  /** 범퍼카 위치·방향 (BumperRide가 매 프레임). 타는 동작(스냅)이 끝나기 전엔 위치를 건드리지 않는다 */
  carTo(x: number, y: number, dir: DirId, now: number): void {
    if (!this.carSeatId) return;
    if (!this.snap) this.view.sprite.setPosition(x, y);
    if (dir !== this.dir) {
      this.dir = dir;
      this.view.apply(this.state, this.dir, now);
    }
  }

  /** 타는 동작(스냅)이 끝났는지 — 끝나야 운전이 시작된다 */
  get snapping(): boolean {
    return this.snap !== null;
  }

  /** 범퍼카에서 내린다 (입구 앞 x,y로) */
  leaveCar(x: number, y: number, now: number): void {
    if (!this.carSeatId) return;
    this.carSeatId = null;
    this.snap?.stop();
    this.snap = null;
    this.view.depthOverride = null;
    this.view.ride = null;
    this.state = "idle";
    this.view.apply(this.state, this.dir, now);
    this.syncPose();
    this.body.enable = true;
    this.body.reset(x, y);
  }

  /** 배에서 내린다 (뭍 x,y로) */
  leaveBoat(x: number, y: number, now: number): void {
    if (!this.boatSeatId) return;
    this.boatSeatId = null;
    this.snap?.stop();
    this.snap = null;
    this.view.depthOverride = null;
    this.state = "idle";
    this.view.apply(this.state, this.dir, now);
    this.syncPose();
    this.body.enable = true;
    this.body.reset(x, y);
  }

  /**
   * 나무·그네에서 내려온다. 트램펄린은 hard가 아니면 바로 내리지 않고 내릴 뜻만 남긴다
   * (씬이 튀던 한 번을 마치고 hopOff로 옆에 뛰어내리게 한다 — 이동·E·X·스페이스 모두 같은 길)
   */
  leaveAnchor(now: number, hard = false): void {
    const a = this.anchor;
    if (!a) return;
    if (!hard && this.state === "trampoline") {
      this.offWish ??= { ax: 0, ay: 0, at: now };
      return;
    }
    this.anchor = null;
    this.spotId = null;
    this.offWish = null;
    this.rideLock = false;
    this.snap?.stop();
    this.snap = null;
    this.view.depthOverride = null;
    this.state = "idle";
    this.view.apply(this.state, this.dir, now);
    this.syncPose();
    this.body.enable = true;
    this.body.reset(a.x, a.y);
  }

  /**
   * 트램펄린에서 옆 땅(to)으로 뛰어내린다 (F14): 점프 상태로 JUMP_MS 동안 앵커 → to, 높이는 지금 높이(base)에서
   * 땅까지 포물선. 서버·다른 사람에게는 점프로 보이고(트램펄린 자리는 이 MOVE로 풀린다), 착지하면 onLand
   */
  hopOff(to: { x: number; y: number }, base: number, now: number): void {
    const a = this.anchor;
    if (!a) return;
    this.anchor = null;
    this.spotId = null;
    this.offWish = null;
    this.snap?.stop();
    this.snap = null;
    this.view.depthOverride = null;
    this.view.ride = null;
    this.state = "jump";
    this.view.apply(this.state, this.dir, now);
    this.syncPose();
    this.body.enable = true;
    this.body.reset(a.x, a.y);
    this.airborne = true;
    this.jumpStart = now;
    this.hopBase = Math.max(0, base);
    const sec = JUMP_MS / 1000;
    this.jumpVx = (to.x - a.x) / sec;
    this.jumpVy = (to.y - a.y) / sec;
    this.setHop(this.hopBase);
  }

  /** 물속에서 E: 잠수 ↔ 떠오르기 */
  toggleDive(now: number): void {
    if (!this.inWater) return;
    this.diving = !this.diving;
    this.state = this.diving ? "dive" : "swim";
    this.view.apply(this.state, this.dir, now);
  }

  /** 서버가 좌석을 거절함 → 원래 자리로 돌아가 바닥 앉기 (옆자리로 옮기던 중이면 원래 좌석으로) */
  seatDenied(seatId: string, now: number): void {
    if (this.state !== "sitChair" || this.seat?.id !== seatId) return;
    if (this.moveFrom) {
      const back = this.moveFrom;
      this.moveFrom = null;
      this.seat = back;
      this.view.depthOverride = back.y + 1;
      this.snap?.stop();
      this.snap = this.scene.tweens.add({ targets: this.view.sprite, x: back.x, y: back.y - SIT_CHAIR_LIFT, duration: 120, ease: "Sine.easeOut" });
      return;
    }
    const back = this.preSit ?? standPoint(this.seat);
    this.seat = null;
    this.view.depthOverride = null;
    this.snap?.stop();
    this.state = "sitGround";
    this.view.apply(this.state, this.dir, now);
    this.snap = this.scene.tweens.add({
      targets: this.view.sprite,
      x: back.x,
      y: back.y,
      duration: 120,
      ease: "Sine.easeOut",
      onComplete: () => {
        this.snap = null;
        this.body.enable = true;
        this.body.reset(back.x, back.y);
      },
    });
  }

  /**
   * 진행 중인 스냅 tween(좌석으로/좌석 거절 후 되돌아가기)을 멈추고 충돌을 복구한다.
   * 거절 tween이 끝나기 전에 일어서거나 순간이동하면, 늦게 끝난 tween이 캐릭터를 끌고 가지 않게 한다.
   */
  private cancelSnap(): void {
    if (this.snap) {
      this.snap.stop();
      this.snap = null;
    }
    if (!this.body.enable && this.state !== "sitChair") {
      this.body.enable = true;
      this.body.reset(this.view.sprite.x, this.view.sprite.y);
    }
  }

  stand(now: number, seats: SeatRequester | null): void {
    if (!this.sitting) return;
    if (this.state === "sitChair") {
      const p = this.seat ? standPoint(this.seat) : { x: this.x, y: this.y };
      this.snap?.stop();
      this.snap = null;
      this.seat = null;
      this.moveFrom = null;
      this.preSit = null;
      this.view.depthOverride = null;
      this.body.enable = true;
      this.state = "idle";
      this.body.reset(p.x, p.y);
      seats?.stand();
    } else {
      this.state = "idle";
      this.cancelSnap();
    }
    this.view.apply(this.state, this.dir, now);
  }

  /** 순간이동 (랭킹 클릭 등) */
  warp(x: number, y: number, now: number, seats: SeatRequester | null): void {
    this.endJump(now);
    this.offWish = null;
    if (this.anchor) {
      this.anchor = null;
      this.spotId = null;
      this.view.depthOverride = null;
    }
    if (this.boatSeatId) {
      this.boatSeatId = null;
      this.view.depthOverride = null;
    }
    if (this.carSeatId) {
      this.carSeatId = null;
      this.view.depthOverride = null;
      this.view.ride = null;
    }
    this.diving = false;
    if (this.sitting) this.stand(now, seats);
    this.cancelSnap();
    this.body.enable = true;
    this.body.reset(x, y);
    this.state = "idle";
    this.view.apply(this.state, this.dir, now);
  }

  /** 대상 쪽으로 몸을 돌린다 (꽃 놓기 등) */
  faceTo(x: number, y: number, now: number): void {
    if (this.sitting) return;
    this.dir = faceToward(this.x, this.y, x, y, this.dir);
    this.view.apply(this.state, this.dir, now);
  }

  destroy(): void {
    this.food?.destroy();
    this.food = null;
    this.offStaff();
    this.offDex();
    this.offSprout();
    this.offCook();
    this.offLook();
    this.snap?.stop();
    this.view.destroy();
  }
}
