import type * as Phaser from "phaser";
import {
  DIR,
  YACHT_CAPTAIN_GONE,
  YACHT_IDLE_FREED,
  YACHT_RIDERS,
  clampYachtDeck,
  encodeYachtRel,
  yachtToArt,
  yachtToWorld,
  yachtViewPivot,
  marinaBerthFrontNear,
  isPatrolBerth,
  isDinghyBerth,
  isDinghyDesign,
  isDinghyGeom,
  yachtRiders,
  isPatrolYachtId,
  PATROL_BERTH_N,
  onYachtDeck,
  yachtDock,
  yachtFront,
  yachtSeatSpots,
  yachtHelmSpot,
  type DirId,
  type Sid,
  type YachtDock,
  type YachtGeom,
  type YachtJoinDeny,
  type YachtOutWhy,
  type YachtRosterEntry,
  type YachtSeatSpot,
} from "@tomb/protocol";
import { isTouchUi } from "../../input/keyHint";
import { errorMessage, request } from "@/lib/api";
import type { MoveVia } from "@/lib/moveLog";
import { reportMove } from "@/lib/moveReport";
import { yachtApi } from "@/lib/yacht/client";
import { dinghySlotNo } from "@/lib/yacht/catalog";
import type { PublicYacht } from "@/lib/yacht/types";
import { bridge, type YachtChipState } from "../../bridge";
import type { Player } from "../../entities/Player";
import type { RealtimeClient } from "../../net/RealtimeClient";
import { setYachtJoin, yachtJoin } from "./yachtIntent";
import { isHelmSeatId, nearestFreeSeat } from "./yachtFishSeat";
import type { SeaYachtSail } from "./SeaYachtSail";

// 12/9 달물결 마리나 요트 1차 — 바닷가 장면 안의 「배 타기·갑판 걷기·내리기」 (서버 판정은 실시간 서버 yachts, 자리표는 protocol yachtDeck).
//  - 주인: 자기 칸 앞 부잔교에서 E → 웹 타기 증서(/api/yacht/board) → 실시간 서버 yBoard → yIn으로 갑판 오르는 곳에 선다. 남의 배 칸 앞은 「남의 배예요」.
//  - 손님: 초대 알림 [타기](components/yacht/YachtInvite) → 채널·맵을 옮겨 그 칸 앞 부잔교로 → 여기서 닿으면 yJoin → yIn.
//  - 갑판 위: 걷는 줄(deckSpan) 밖으로 못 나간다 (바닷가 난간·칸 물 막기는 끄고 갑판 자리표로만 되돌린다). 칩(YachtChip)이 [초대]·[내리기]·[내려 주기].
//  - 사람은 월드 좌표로 다녀서 다른 사람 화면에도 배 위에 서 있다. 갑판 낚시 자리(seats)는 Foraging이 다른 낚시 자리와 같이 쓴다 (seatSpots).
//  - 위치 바뀌는 행동(탐·내림·초대)은 관리자 접속 기록에 버튼까지 (lib/moveReport — 화면 보고).

export type SeaYachtDeps = {
  scene: Phaser.Scene;
  player: () => Player;
  net: () => RealtimeClient;
  toast: (message: string) => void;
  /** 다른 사람 이름 (칩 탑승자 목록) */
  nameOf: (sid: Sid) => string | null;
  /** 낚시 자리 목록이 바뀌었다 (Foraging 상호작용 다시) */
  spotsChanged: () => void;
  /** 카메라를 다시 가운데로 (순간이동 뒤) */
  recenter: () => void;
  /** 창이 떠 있거나 조작이 막힌 때 */
  locked: () => boolean;
  /** 12/10 출항·운전 (배 자리 — 없으면 늘 칸 자리) */
  sail: () => SeaYachtSail | null;
  /** 12/10 먼바다: 다시 붙어 갑판 자리로 옮기기 직전 (먼바다 자리면 장면이 물리 경계를 먼저 넓힌다) */
  beforeWarp?: (x: number, y: number) => void;
  /** 12/10 배에 올랐다 (E 탑승·초대 수락·다시 접속) — 장면이 타는 펫·튜브·제트스키·카약에서 내린다 */
  boarded?: () => void;
  /** 12/10 돌기: 배 그림 방향이 바뀌어 내 캐릭터가 (dx, dy)만큼 순간 옮겨졌다 — 카메라가 미끄러져 따라붙게 (CameraRig.glide) */
  glide?: (dx: number, dy: number) => void;
  /** 12/13 운영자 어업지도단속선 칩 (물대포·조명탄 — 내가 선장일 때만, game/sea/yacht/SeaPatrol) */
  patrolChip?: () => YachtChipState["patrol"] | undefined;
  /** 12/17 내가 낚시 중인 자리 (없으면 null — 칩 [낚시하기]를 숨긴다) */
  fishingId?: () => string | null;
  /** 12/17 앉은 자리 (빈 낚시 매트 반짝임 — 앉으면 끈다) · 움직임 줄이기 */
  occupied?: () => ReadonlyMap<string, Sid>;
  mySid?: () => Sid | null;
  reduced?: boolean;
  /** 12/17 그 칸 배의 선체 층 깊이 (매트 빛은 그 바로 위 — 갑판 위·사람 아래) */
  hullDepth?: (berth: number) => number | null;
};

/** 12/17 빈 낚시 매트 반짝임 (부드러운 빛 한 장 — 배 위 매트 수만큼만) */
const MAT_GLOW = "yacht-mat-glow";
const MAT_GLOW_TINT = 0xffe2a0;

/** Phaser.BlendModes.ADD (타입만 가져오는 파일이라 숫자로) */
const BLEND_ADD = 1;

/** 12/13 운영자 어업지도단속선 칸 앞 (운영자가 아닐 때) */
const PATROL_ONLY_TEXT = "운영자만 탈 수 있어요.";

/** 내가 타 있는 배 */
type Aboard = { id: string; b: number; own: boolean; dock: YachtDock };

const OUT_TEXT: Record<YachtOutWhy, string> = {
  self: "배에서 내렸어요.",
  kick: "선장님이 부잔교에 내려 줬어요.",
  owner: "선장님이 배에서 내려서 부잔교로 돌아왔어요.",
  guard: "남의 배예요.",
  rejoin: "부잔교에서 다시 시작해요.",
  gone: "배가 칸을 떠나서 부잔교로 돌아왔어요.",
  idle: YACHT_IDLE_FREED,
  captain: YACHT_CAPTAIN_GONE,
  // 12/10 운영자 「귀항을 누르면 자동으로 그냥 다 배에서 내리게」 (선장 [귀항]으로 정박 — 선장·손님 모두)
  home: "귀항해서 배에서 내렸어요.",
};
/** 12/11 폰 알림 한 줄 (두 줄로 꺾이던 것만) */
const OUT_TEXT_TOUCH: Partial<Record<YachtOutWhy, string>> = {
  owner: "선장님이 내려서 부잔교로 왔어요.",
  gone: "배가 떠나서 부잔교로 왔어요.",
  idle: "선장님이 자리를 비워 선착장으로 왔어요.",
};
const OUT_VIA: Record<YachtOutWhy, MoveVia> = { self: "yachtChip", kick: "yachtKick", owner: "yachtOwner", guard: "yachtGuard", rejoin: "yachtRejoin", gone: "yachtGone", idle: "yachtIdle", captain: "yachtCaptain", home: "yachtHomeOff" };
export const YACHT_DENY_TEXT: Record<YachtJoinDeny, string> = {
  noInvite: "초대가 끝났어요. 선장님께 다시 초대해 달라고 해 주세요.",
  full: "배가 꽉 찼어요.",
  gone: "선장님이 지금 배에 없어요.",
  far: "그 칸 앞 부잔교에서 다시 해 주세요.",
  none: "내 요트는 다른 채널 마리나에 있어요.",
  // 12/10 QA: 연안 항해 중에도 같은 거절이라 「먼바다」만 말하지 않는다 (항해 중 받은 초대로 부잔교에 와도 탈 수 없다)
  sea: "배가 지금 항해 중이에요. 마리나로 돌아온 뒤 다시 타 주세요.",
};
/** 12/10 처음 탈 때 한 번 (선장·손님) — 기기에 적어 두고 다시 안 띄운다 */
// 12/11 PC는 배 버튼이 늘 아래 가운데(components/sea/SeaViewHud) · 폰은 키 앞 [상호작용] 「출항」 — 폰 알림은 한 줄로
const FIRST_TIP: Record<"captain" | "guest", string> = {
  captain: "배 버튼은 아래 가운데에 있어요 · 키 앞에서는 E로 출항해요",
  guest: "배 버튼은 아래 가운데에 있어요 · 정박 중엔 [내리기] · 항해 중엔 [내려 달라고 하기]",
};
const FIRST_TIP_TOUCH: Record<"captain" | "guest", string> = {
  captain: "키 앞에서 [출항]을 눌러요 · 메뉴는 요트 칩",
  guest: "[상호작용]으로 내려요 · 항해 중엔 내려 달라고 해요",
};
export function firstTip(who: "captain" | "guest", show: (m: string) => void): void {
  const k = `tomb.yacht.tip.${who}`;
  try {
    if (localStorage.getItem(k) === "1") return;
    localStorage.setItem(k, "1");
  } catch {
    return;
  }
  show((isTouchUi() ? FIRST_TIP_TOUCH : FIRST_TIP)[who]);
}

/** 부잔교에 닿은 뒤 yJoin 다시 보내기 간격 · 횟수 (서버 위치가 순간이동을 늦게 받으면 far) */
/** 12/12 배를 보는 각의 90° 칸 (0 뱃머리 오른쪽 · 1 아래 · 2 왼쪽 · 3 위 — 서쪽 f −1은 180 − 돌린 각) */
export function deckQuarter(dk: Pick<YachtDock, "flip" | "ph">): number {
  const ph = dk.ph ?? 0;
  const a = dk.flip ? 180 - ph : ph;
  return ((Math.round(a / 90) % 4) + 4) % 4;
}
/** 보는 쪽을 시계 방향(화면 — 오른쪽 → 아래 → 왼쪽 → 위)으로 n × 90° */
export function turnDir(d: DirId, n: number): DirId {
  const ring: DirId[] = [DIR.right, DIR.down, DIR.left, DIR.up];
  const i = ring.indexOf(d);
  return i < 0 ? d : ring[(((i + n) % 4) + 4) % 4];
}

const JOIN_RETRY_MS = 1_200;
const JOIN_TRIES = 5;
/** 부잔교에 닿았다고 보는 거리 */
const JOIN_NEAR = 28;

export class SeaYachtDeck {
  private aboard: Aboard | null = null;
  private roster: YachtRosterEntry[] = [];
  private rosterCh = 0;
  private boats: { n: number; owner?: string }[] = [];
  private mine: PublicYacht | null | undefined = undefined;
  /** 12/16 내 쪽배 (계정당 한 척 — 요트와 따로 묻는다, loadMine이 같이) */
  private mineD: PublicYacht | null = null;
  private mineAt = 0;
  /** 12/10 mine을 물은 채널 */
  private mineCh = 0;
  private refetching = false;
  private boarding = false;
  private joinAt = 0;
  private joinTries = 0;
  private last = { x: 0, y: 0 };
  /** 12/10 항해 중인 배에서 내 배 기준 좌표 (정박이면 null — 월드 좌표로 걷는다) · 지난 프레임 자리표 */
  private rel: { x: number; y: number } | null = null;
  private relDock: YachtDock | null = null;
  /** 12/10 선장 끊김 연출 중 (물보라가 덮일 때까지 배 위에 그대로 — 표에서 빠져도 내리지 않는다) */
  private leaving = false;
  private chipSig = "";
  /** 12/13 어업지도단속선 칩 (바뀌면 다시 알린다) */
  private patrolSig = "";
  private spotSig = "";
  /** 12/17 칩 [낚시하기] 보일지 (바뀌면 다시 알린다) */
  private fishOkSig = false;
  private readonly offs: (() => void)[] = [];
  /** 12/17 빈 낚시 매트 반짝임 (자리 목록은 0.2초마다만 다시) */
  private matGlows: Phaser.GameObjects.Image[] = [];
  private matAt = -1e9;

  constructor(private readonly d: SeaYachtDeps) {
    const r = bridge.last("yacht:roster");
    if (r) this.setRoster(r.b, r.ch);
    const boats = bridge.last("marina:boats");
    if (boats) this.boats = boats.boats;
    this.offs.push(
      bridge.on("yacht:roster", ({ b, ch }) => this.setRoster(b, ch)),
      bridge.on("marina:boats", ({ boats: list }) => {
        this.boats = list;
        this.mineAt = 0; // 분양·칸 옮기기가 있었을 수 있다 → 다음 E에 다시 묻는다
      }),
      bridge.on("yacht:in", (e) => this.onIn(e.id, e.x, e.y, e.own, e.r)),
      bridge.on("yacht:out", (e) => this.onOut(e.id, e.x, e.y, e.why)),
      bridge.on("yacht:deny", ({ why }) => this.onDeny(why)),
      bridge.on("yacht:leave", () => this.leave()),
      bridge.on("yacht:kick", ({ sid, name }) => this.kick(sid, name)),
      bridge.on("yacht:inviteKey", ({ key, name }) => this.invite(key, name)),
    );
  }

  /** 12/10 내가 탄 배 갑판 자리표 (정박 중에도 — 키·트랩 자리, 없으면 null) */
  geomNow(): YachtGeom | null {
    return this.aboard?.dock.g ?? null;
  }

  /** 지금 타 있는지 */
  get on(): boolean {
    return this.aboard !== null;
  }

  /** 12/10 내가 탄 배의 지금 자리표 (항해 중이면 움직이는 자리) */
  private dockNow(): YachtDock {
    const a = this.aboard!;
    return this.d.sail()?.dockOf(a.id) ?? a.dock;
  }

  /** 12/10 지금 요트에 탄 사람 전부 (따라다니는 펫을 숨긴다) */
  aboardSids(): ReadonlySet<Sid> {
    const out = new Set<Sid>();
    for (const e of this.roster) for (const s of e.on) out.add(s);
    return out;
  }

  /** 12/10 내가 탄 배 (항해 연출이 묻는다) */
  get aboardBoat(): { id: string; own: boolean; b: number } | null {
    return this.aboard ? { id: this.aboard.id, own: this.aboard.own, b: this.aboard.b } : null;
  }

  /** 12/10 항해 중이면 그 칸 앞 부잔교 (새로고침·다시 접속 자리 — 손님은 부잔교에서 다시 시작) */
  homeIfSailing(): { x: number; y: number } | null {
    const a = this.aboard;
    return a && this.d.sail()?.viewOf(a.id) ? yachtFront(a.b) : null;
  }

  /** 12/10 내 배 기준 좌표 (탄 동안) */
  myRel(): { x: number; y: number } | null {
    if (!this.aboard) return null;
    if (this.rel) return this.rel;
    const pl = this.d.player();
    return yachtToArt(this.dockNow(), pl.x, pl.y);
  }

  /** 12/10 배 기준 좌표 자리로 옮긴다 (키 잡기·놓기). face bow = 뱃머리 쪽을 본다 */
  setMyRel(ax: number, ay: number, face: "bow" | null): void {
    if (!this.aboard) return;
    const pl = this.d.player();
    const dk = this.dockNow();
    const now = this.d.scene.time.now;
    if (pl.sitting) pl.stand(now, null);
    const w = yachtToWorld(dk, ax, ay);
    pl.warp(w.x, w.y, now, null);
    if (face === "bow") pl.dir = dk.flip ? DIR.left : DIR.right;
    // 12/17 쪽배는 가운데 자리에 앉아서 키를 잡는다
    if (isDinghyGeom(dk.g)) pl.sit(null, now, null);
    this.last = { x: w.x, y: w.y };
    if (this.rel) {
      this.rel = { x: ax, y: ay };
      this.relDock = dk;
    }
  }

  /** 12/10 서버로 보낼 내 자리: 항해 중이면 배 기준 좌표 (protocol yachtSail YACHT_REL_BASE) */
  netPose<T extends { x: number; y: number }>(out: T): T {
    if (this.rel) {
      out.x = encodeYachtRel(this.rel.x);
      out.y = encodeYachtRel(this.rel.y);
    }
    return out;
  }

  /** 갑판 낚시 자리: all = 갑판 위 배 전부 (다른 사람 낚싯대 그림), mine = 내가 탄 배 (E 낚시하기) */
  seatSpots(): { all: YachtSeatSpot[]; mine: YachtSeatSpot[] } {
    const all: YachtSeatSpot[] = [];
    let mine: YachtSeatSpot[] = [];
    const sail = this.d.sail();
    for (const e of this.roster) {
      // 12/10 항해 중엔 닻을 내려 멈췄을 때만 낚시 자리 (그 자리에서)
      if (sail && !sail.fishable(e.id)) continue;
      const dock = sail?.stillDockOf(e.id) ?? yachtDock(e.b, e.d, e.tier);
      if (!dock) continue;
      const s = yachtSeatSpots(dock);
      // 12/10 키 자리 낚시 (선장 — 항해 중 닻이 내려가 멈췄을 때만. 내 것은 키를 잡고 있을 때만 E 자리로)
      // 12/17 쪽배는 가운데 자리 하나가 키 = 낚시 자리라 정박 중에도 키 자리 낚시
      const helm = sail?.viewOf(e.id) || isDinghyDesign(e.d) ? yachtHelmSpot(dock) : null;
      all.push(...s, ...(helm ? [helm] : []));
      if (this.aboard?.id === e.id) mine = helm && this.aboard.own && sail?.holding ? [...s, helm] : s;
    }
    return { all, mine };
  }

  /**
   * 12/17 칩·PC 버튼 줄 [낚시하기]: 요트(쪽배 아님)에 타 있고, 낚시 매트가 있고, 지금 낚시할 수 있을 때(정박 · 항해 중엔 닻 내려 멈춤 — 요트 규칙 그대로),
   * 키를 잡지 않았고 낚시 중이 아닐 때
   */
  private fishOk(): boolean {
    const a = this.aboard;
    if (!a || isDinghyGeom(a.dock.g) || a.dock.g.seats.length === 0) return false;
    const sail = this.d.sail();
    if (sail?.holding || (sail && !sail.fishable(a.id))) return false;
    return !this.d.fishingId?.();
  }

  /** 12/17 [낚시하기]: 내가 탄 배의 가장 가까운 빈 낚시 매트 (키 자리 빼고) */
  nearestFreeMat(occupied: ReadonlyMap<string, Sid>, me: Sid | null): YachtSeatSpot | null {
    const pl = this.d.player();
    return nearestFreeSeat(this.seatSpots().mine, occupied, me, pl.x, pl.y);
  }

  /** 12/17 쪽배 정박 중 가운데 자리 낚시 (주인 — 키를 안 잡아도. 항해 중엔 seatSpots mine 키 자리 규칙 그대로) */
  dinghyHelmSpot(): YachtSeatSpot | null {
    const a = this.aboard;
    if (!a?.own) return null;
    const e = this.roster.find((r) => r.id === a.id);
    const design = e?.d ?? (this.mineD?.id === a.id ? this.mineD.design : undefined);
    if (!design || !isDinghyDesign(design) || this.d.sail()?.viewOf(a.id)) return null;
    return yachtHelmSpot(this.dockNow());
  }

  // ── 매 프레임 ──

  /** Player.update 다음: 갑판 밖으로 나가면 되돌리고, 가는 중인 초대가 있으면 부잔교에 닿았을 때 탄다 */
  update(now: number): void {
    const pl = this.d.player();
    const body = pl.sprite.body as Phaser.Physics.Arcade.Body;
    const a = this.aboard;
    if (a) {
      body.checkCollision.none = true;
      const sailing = !!this.d.sail()?.viewOf(a.id);
      if (sailing) this.followDeck(now);
      else {
        this.rel = null;
        this.relDock = null;
        // 12/10 귀항해 정박하면 2층 조타석 들어 올림을 푼다 (남의 화면은 들어 올림 없이 그려 높이가 달랐다)
        if (pl.view.standLift) pl.view.standLift = 0;
        const dk = a.dock;
        if (!pl.sitting && !pl.anchored) {
          if (onYachtDeck(dk, pl.x, pl.y)) this.last = { x: pl.x, y: pl.y };
          else {
            const c = clampYachtDeck(dk, pl.x, pl.y, this.last.x, this.last.y);
            body.reset(c.x, c.y);
            this.last = c;
          }
        }
      }
    } else if (body.checkCollision.none) body.checkCollision.none = false;
    const pc = this.aboard ? JSON.stringify(this.d.patrolChip?.() ?? null) : "";
    const fo = this.fishOk();
    if (this.d.sail()?.chipChanged() || pc !== this.patrolSig || fo !== this.fishOkSig) {
      this.patrolSig = pc;
      this.fishOkSig = fo;
      this.publish();
    }
    this.tryJoin(now);
    this.updateMatGlow(now);
  }

  /**
   * 12/17 운영자 「낚시 포인트를 잘 못 찾는 듯」: 내가 탄 요트의 빈 낚시 매트를 은은하게 반짝인다 (누가 앉으면 꺼진다 · 낚시할 수 없을 때·쪽배는 없음).
   * 더하기 빛 작은 타원 한 장씩 — 밤에도 과하지 않게 낮은 밝기, 움직임 줄이기면 깜빡이지 않는다
   */
  private updateMatGlow(now: number): void {
    const a = this.aboard;
    const want = !!a && !isDinghyGeom(a.dock.g) && !(this.d.sail() && !this.d.sail()!.fishable(a.id));
    if (!want) {
      for (const g of this.matGlows) if (g.visible) g.setVisible(false);
      return;
    }
    if (now - this.matAt >= 200) {
      this.matAt = now;
      const occ = this.d.occupied?.();
      const me = this.d.mySid?.() ?? null;
      const free = this.seatSpots().mine.filter((sp) => !isHelmSeatId(sp.id) && !(occ?.has(sp.id) && occ.get(sp.id) !== me));
      const fishing = this.d.fishingId?.() ?? null;
      const list = free.filter((sp) => sp.id !== fishing);
      this.ensureMatTex();
      while (this.matGlows.length < list.length) this.matGlows.push(this.d.scene.add.image(0, 0, MAT_GLOW).setBlendMode(BLEND_ADD).setTint(MAT_GLOW_TINT).setScale(0.42, 0.2).setVisible(false));
      this.matGlows.forEach((g, i) => {
        const sp = list[i];
        if (sp) g.setPosition(sp.x, sp.y - 1).setVisible(true);
        else if (g.visible) g.setVisible(false);
      });
    }
    const hd = this.d.hullDepth?.(a!.b);
    for (const g of this.matGlows) if (g.visible) g.setDepth(hd != null ? hd + 0.12 : g.y - 1);
    const al = this.d.reduced ? 0.2 : 0.13 + 0.09 * (0.5 + 0.5 * Math.sin(now / 520));
    for (const g of this.matGlows) if (g.visible) g.setAlpha(al);
  }

  private ensureMatTex(): void {
    const t = this.d.scene.textures;
    if (t.exists(MAT_GLOW)) return;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 48;
    const x = cv.getContext("2d")!;
    const gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, "rgba(255,255,255,0.85)");
    gr.addColorStop(0.45, "rgba(255,255,255,0.35)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 48, 48);
    t.addCanvas(MAT_GLOW, cv);
  }

  /**
   * 12/10 항해 중: 내 캐릭터를 배 기준 좌표로 붙여 다닌다. 이번 프레임 걸음(월드)을 지난 프레임 자리표로 그림 좌표로 바꾸고,
   * 갑판 밖이면 되돌린 뒤 지금 자리표로 다시 놓는다 (속도는 그대로 — 갑판 위에서 계속 걷게). 뱃머리를 돌리면 보는 쪽도 뒤집힌다
   */
  private followDeck(now: number): void {
    const pl = this.d.player();
    const body = pl.sprite.body as Phaser.Physics.Arcade.Body;
    const dk = this.dockNow();
    const prev = this.relDock ?? dk;
    // 누운 가구 자세(자리 고정)는 배가 움직이면 일어난다
    if (pl.anchored && !pl.rideLock) pl.leaveAnchor(now, true);
    const sail = this.d.sail();
    const helm = !!sail?.holding;
    let r: { x: number; y: number };
    // 키를 잡은 동안은 늘 키 자리 (2층 조타석은 걷는 줄 밖이라 되돌리지 않는다)
    if (helm) r = { x: dk.g.helm.x, y: dk.g.helm.y };
    else if (!this.rel) {
      const c = onYachtDeck(prev, pl.x, pl.y) ? { x: pl.x, y: pl.y } : clampYachtDeck(prev, pl.x, pl.y, this.last.x, this.last.y);
      r = yachtToArt(prev, c.x, c.y);
    } else {
      const c = onYachtDeck(prev, pl.x, pl.y) || pl.sitting ? { x: pl.x, y: pl.y } : clampYachtDeck(prev, pl.x, pl.y, this.last.x, this.last.y);
      r = yachtToArt(prev, c.x, c.y);
    }
    this.rel = { x: Math.round(r.x * 100) / 100, y: Math.round(r.y * 100) / 100 };
    // 12/12 서쪽은 실제로 180° 돌린 배 — 배가 돈 만큼(90° 단위로 넘을 때) 서 있는 사람이 보는 쪽도 같이 돈다 (오른쪽 → 아래 → 왼쪽 → 위).
    // 앞·뒷모습에서 뒤집힘(f)만 바뀌는 장은 보는 각이 그대로라 돌지 않는다
    const q0 = deckQuarter(prev);
    const q1 = deckQuarter(dk);
    if (q0 !== q1) pl.dir = turnDir(pl.dir, q1 - q0);
    const w = yachtToWorld(dk, this.rel.x, this.rel.y);
    // 12/10 돌기 한 장·좌우 뒤집힘으로 옮겨진 만큼(배가 나아간 것 빼고)은 카메라가 바로 따라 튀지 않고 미끄러져 따라붙는다
    if (prev.flip !== dk.flip || (prev.ph ?? 0) !== (dk.ph ?? 0)) {
      const a = yachtToWorld(prev, this.rel.x, this.rel.y);
      const p0 = yachtViewPivot(prev);
      const p1 = yachtViewPivot(dk);
      this.d.glide?.(w.x - p1.x - (a.x - p0.x), w.y - p1.y - (a.y - p0.y));
    }
    if (Math.abs(w.x - pl.x) > 0.01 || Math.abs(w.y - pl.y) > 0.01) {
      const vx = body.velocity.x;
      const vy = body.velocity.y;
      body.reset(w.x, w.y);
      body.velocity.set(vx, vy);
    }
    this.last = w;
    this.relDock = dk;
    // 2층 조타석: 키를 잡은 동안 그림만 들어 올린다 (발 자리는 키)
    pl.view.standLift = helm ? dk.g.helm.lift : 0;
    // 12/10 위·아래 방향: 키를 잡은 선장은 뱃머리 쪽을 본다 (앞모습 아래 · 뒷모습 위 · 옆모습 옆)
    if (helm) {
      // 12/11 뱃머리 쪽 = 돌린 각·뒤집힘으로 (원래 모형이 서쪽으로 돈 앞·뒷모습 너머 장 ±112.5~157.5°도 — 예전 「45° 넘으면 아래」는 그 장에서 틀렸다)
      const r = ((dk.ph ?? 0) * Math.PI) / 180;
      const want = Math.sin(r) > 0.75 ? DIR.down : Math.sin(r) < -0.75 ? DIR.up : (dk.flip ? -1 : 1) * Math.cos(r) < 0 ? DIR.left : DIR.right;
      if (pl.dir !== want) pl.dir = want;
    }
  }

  /** 가는 중인 초대: 이 채널 바닷가에서 그 칸 앞 부잔교에 닿으면 yJoin (서버가 늦게 받으면 몇 번 더) */
  private tryJoin(now: number): void {
    const want = yachtJoin();
    const net = this.d.net();
    // 12/10 순간이동(초대 [탈게요]가 그 칸 앞으로 옮김)이 아직 안 나갔으면 기다린다: yJoin이 먼저 닿으면 늦게 닿은 순간이동이 갑판에서 도로 내린다
    if (!want || this.aboard || !net.online || net.channel !== want.ch || net.map !== "sea" || now < this.joinAt || net.warpPending) return;
    const f = yachtFront(want.b);
    const pl = this.d.player();
    if (!f || Math.hypot(pl.x - f.x, pl.y - f.y) > JOIN_NEAR) return;
    if (this.joinTries >= JOIN_TRIES) {
      setYachtJoin(null);
      this.joinTries = 0;
      this.d.toast(YACHT_DENY_TEXT.far);
      return;
    }
    this.joinTries++;
    this.joinAt = now + JOIN_RETRY_MS;
    net.yJoin(want.y);
  }

  // ── 상호작용 ──

  /** 부잔교 칸 앞에서 E: 내 배면 타기, 남의 배면 안내. 처리했으면 true */
  interact(): boolean {
    if (this.aboard || this.d.locked()) return false;
    const pl = this.d.player();
    if (pl.inWater || pl.inBoat || pl.airborne) return false;
    const n = marinaBerthFrontNear(pl.x, pl.y);
    if (n === null) return false;
    // 12/13 운영자 어업지도단속선 (10번 칸 — 운영자 계정만 탄다)
    if (isPatrolBerth(n)) {
      if (bridge.last("me:staff")?.on === true) void this.tryBoardPatrol();
      else this.d.toast(PATROL_ONLY_TEXT);
      return true;
    }
    const occupied = this.boats.some((b) => b.n === n) || this.roster.some((e) => e.b === n);
    void this.tryBoard(n, occupied);
    return true;
  }

  /** 12/13 운영자 어업지도단속선 타기 (웹 증서 /api/yacht/board patrol → 실시간 서버 yBoard) */
  private async tryBoardPatrol(): Promise<void> {
    if (this.boarding) return;
    this.boarding = true;
    try {
      const net = this.d.net();
      if (!net.online || net.channel === null) {
        this.d.toast("연결이 돌아오면 다시 해 주세요.");
        return;
      }
      const r = await request<{ grant: string; berth: number }>("/api/yacht/board", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ch: net.channel, patrol: true }) });
      net.yBoard(r.grant);
    } catch (e) {
      this.d.toast(errorMessage(e));
    } finally {
      this.boarding = false;
    }
  }

  /** E 안내 (칸 앞 부잔교 — 내 배면 「E 내 요트 타기」, 남의 배면 「남의 배예요」, 빈 칸은 없음) */
  hint(prefix: string): { x: number; y: number; text: string } | null {
    if (this.aboard) return null;
    const pl = this.d.player();
    if (pl.inWater || pl.inBoat || pl.sitting) return null;
    const n = marinaBerthFrontNear(pl.x, pl.y);
    if (n === null) return null;
    const f = yachtFront(n)!;
    // 12/13 운영자 어업지도단속선
    if (isPatrolBerth(n)) return bridge.last("me:staff")?.on === true ? { x: f.x, y: f.y + 2, text: `${prefix}어업지도단속선 타기` } : { x: f.x, y: f.y + 2, text: "운영자만 탈 수 있어요" };
    if (this.isMine(n)) return { x: f.x, y: f.y + 2, text: `${prefix}${isDinghyBerth(n) ? "내 쪽배 타기" : "내 요트 타기"}` };
    if (this.boats.some((b) => b.n === n) || this.roster.some((e) => e.b === n)) {
      // 12/10 방금 분양받은 칸 앞인데 아직 모르는 경우 (알아 둔 게 5초 넘게 묵었으면 다시 묻는다 — 그동안은 「남의 배예요」)
      if (!this.refetching && Date.now() - this.mineAt > 5_000) {
        this.refetching = true;
        this.mineAt = 0;
        void this.loadMine().finally(() => (this.refetching = false));
      }
      return { x: f.x, y: f.y + 2, text: "남의 배예요" };
    }
    return null;
  }

  private isMine(n: number): boolean {
    const m = isDinghyBerth(n) ? this.mineD : this.mine;
    return !!m && m.berth === n && m.ch === this.d.net().channel;
  }

  /** 내 요트 (분양·칸 옮기기 뒤 마리나 목록이 바뀌면 다시 묻는다). 12/10 채널마다 한 척 — 지금 채널의 내 배 (채널을 옮기면 다시 묻는다) */
  private async loadMine(): Promise<PublicYacht | null> {
    const ch = this.d.net().channel ?? 1;
    if (this.mine !== undefined && this.mineCh === ch && Date.now() - this.mineAt < 60_000) return this.mine;
    try {
      this.mineCh = ch;
      const [y, d] = await Promise.all([yachtApi.mine(ch), yachtApi.myDinghy(ch).catch(() => null)]);
      this.mine = y.yacht;
      this.mineD = d?.yacht ?? null;
      this.mineAt = Date.now();
    } catch {
      this.mine = this.mine ?? null;
      this.mineAt = Date.now();
    }
    return this.mine ?? null;
  }

  /** 미리 내 요트를 알아 둔다 (안내 「E 내 요트 타기」) */
  prefetch(): void {
    void this.loadMine();
  }

  private async tryBoard(n: number, occupied: boolean): Promise<void> {
    if (this.boarding) return;
    this.boarding = true;
    try {
      const net = this.d.net();
      // 12/16 쪽배 칸(11~14)은 내 쪽배 (요트와 따로)
      const dinghy = isDinghyBerth(n);
      const pick = () => (dinghy ? this.mineD : (this.mine ?? null));
      await this.loadMine();
      let mine = pick();
      if (!mine || mine.ch !== net.channel || mine.berth !== n) {
        // 12/11 기억해 둔 값이 낡았을 수 있다 (다른 창·채널에서 분양·칸 옮기기) → 한 번 새로 묻고 판단
        this.mineAt = 0;
        await this.loadMine();
        mine = pick();
      }
      if (!mine || mine.ch !== net.channel || mine.berth !== n) {
        const label = dinghy ? `쪽배 ${dinghySlotNo(n)}번 칸` : `${n}번 칸`;
        this.d.toast(occupied ? "남의 배예요." : isTouchUi() ? `${label}은 분양 중이에요 · 마리나 사무소` : `${label}은 분양 중이에요. 마리나 사무소에서 분양받을 수 있어요.`);
        return;
      }
      if (!net.online || net.channel === null) {
        this.d.toast("연결이 돌아오면 다시 해 주세요.");
        return;
      }
      const r = await request<{ grant: string; berth: number }>("/api/yacht/board", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ch: net.channel, ...(dinghy ? { kind: "dinghy" } : {}) }) });
      net.yBoard(r.grant);
    } catch (e) {
      this.d.toast(errorMessage(e));
    } finally {
      this.boarding = false;
    }
  }

  // ── 서버 알림 ──

  private setRoster(b: YachtRosterEntry[], ch: number): void {
    this.roster = b;
    this.rosterCh = ch;
    const me = this.d.net().mySid;
    // 서버 표에 내가 없는데 탄 줄 알고 있으면 (놓친 yOut) 내린다
    if (this.aboard && !this.leaving && me !== null && !b.some((e) => e.id === this.aboard!.id && e.on.includes(me))) this.drop();
    this.publish();
  }

  private onIn(id: string, x: number, y: number, own: boolean, r?: [number, number]): void {
    const e = this.roster.find((r) => r.id === id);
    // 12/13 표가 아직 안 왔을 때: 내 요트(같은 배 id만 — 운영자는 자기 요트와 어업지도단속선이 다른 배) · 어업지도단속선(id로 안다)
    const mine = own && this.mine?.id === id ? this.mine : own && this.mineD?.id === id ? this.mineD : null;
    const patrol = isPatrolYachtId(id);
    const b = e?.b ?? mine?.berth ?? (patrol ? PATROL_BERTH_N : yachtJoin()?.b);
    const tier = e?.tier ?? mine?.tier ?? (patrol ? 1 : undefined);
    const design = e?.d ?? mine?.design ?? (patrol ? "patrol" : undefined);
    const dock = b !== undefined && tier !== undefined && design !== undefined ? yachtDock(b, design, tier) : null;
    if (!dock) return;
    const was = this.aboard?.id === id;
    // 12/10 탈것에서 먼저 내린다 (내려서는 자리가 갑판 밖이어도 곧 갑판으로 옮긴다)
    if (!this.aboard) this.d.boarded?.();
    this.aboard = { id, b: dock.berth.n, own, dock };
    const pl = this.d.player();
    // 갑판은 칸 물(막는 상자) 안이다 → 이번 프레임 물리 분리보다 먼저 충돌을 끈다 (갑판 자리표로만 되돌린다)
    (pl.sprite.body as Phaser.Physics.Arcade.Body).checkCollision.none = true;
    const now = this.d.scene.time.now;
    // 12/10 항해 중에 다시 붙었다: 서버가 아는 배 기준 좌표로 지금 배 자리 위에
    const cur = this.d.sail()?.dockOf(id) ?? dock;
    if (r) {
      this.rel = { x: r[0], y: r[1] };
      this.relDock = cur;
      const w = yachtToWorld(cur, r[0], r[1]);
      x = w.x;
      y = w.y;
    }
    if (!was || r || !onYachtDeck(cur, pl.x, pl.y)) {
      this.d.beforeWarp?.(x, y);
      pl.warp(x, y, now, null);
      this.d.recenter();
    }
    this.last = { x, y };
    // 12/17 쪽배: 오르면 바로 가운데 자리(키 = 낚시 자리 — 서버 yachtBoardPoint)에 앉는다
    if (!was && !r && isDinghyDesign(design) && !pl.sitting) {
      pl.sit(null, now, null);
      pl.dir = dock.flip ? DIR.left : DIR.right;
    }
    const intent = yachtJoin();
    if (!was) {
      reportMove({ m: "yachtOn", via: own ? "yachtE" : intent?.y === id ? "yachtAccept" : "reload", tgt: this.target(dock.berth.n, e?.nm ?? intent?.nm) });
      if (!own) this.d.toast(`${e?.ow ?? intent?.from ?? "선장"}님 요트에 탔어요.`);
      // 12/10 처음 탈 때 한 번만 짧은 안내 (선장 · 손님 따로 — 다시 안 뜨게 저장)
      if (!r) firstTip(own ? "captain" : "guest", (m) => this.d.scene.time.delayedCall(own ? 400 : 1_600, () => this.d.toast(m)));
    }
    if (intent?.y === id) setYachtJoin(null);
    this.joinTries = 0;
    this.publish();
    // 12/10 항해 중에 다시 붙은 선장: 서버가 키 자리에 세웠다 → 다시 키를 잡는다 (2·3단계 2층 조타석 높이까지)
    const sail = this.d.sail();
    if (own && r && sail && !sail.holding && sail.viewOf(id)?.ph === "sail") this.d.scene.time.delayedCall(0, () => {
      if (this.aboard?.id === id && !this.d.sail()?.holding) bridge.emit("yacht:helmToggle");
    });
  }

  private onOut(id: string, x: number, y: number, why: YachtOutWhy): void {
    const was = this.aboard;
    const pl = this.d.player();
    const put = () => {
      pl.view.standLift = 0;
      pl.warp(x, y, this.d.scene.time.now, null);
      this.d.recenter();
    };
    const sail = this.d.sail();
    // 12/10 [귀항]으로 정박해 내림: 앉아 낚시하던 사람은 일어선다 (스스로 [내리기]와 같은 길 — 낚시·자동 낚시 끝)
    // 12/17 선장이 나가 배가 닫혔다(owner·captain)·내려 줌도 같다: 탔던 사람이 앉아 있으면 바로 일어선다 (낚시 창이 닫히며 자동 낚시를 그 순간 끈다 — 연출을 기다리지 않는다)
    if (was && pl.sitting) pl.stand(this.d.scene.time.now, null);
    // 12/10 항해 중 선장이 떠났다: 펑 → 알림 → 물보라가 덮이면 부잔교로 (연출이 알림을 띄운다 — 덮일 때까지 배 위에 그대로).
    // 12/10 연안이면 서버가 자동 항해로 칸까지 몰고 온 배(sl.cg)라 물보라 없이 바로 부잔교로
    const home = why === "captain" && !!was && !!sail?.viewOf(was.id)?.cg;
    if (why === "captain" && was && sail && !home) {
      this.leaving = true;
      sail.captainGone(() => {
        this.leaving = false;
        put();
        this.drop();
        this.publish();
      }, was.id);
    } else {
      put();
      this.drop();
    }
    // 탄 적 없는 칸 막기·다시 접속은 조용히 (안내만 한 번)
    if ((was && (why !== "captain" || home)) || why === "rejoin" || why === "guard") this.d.toast((isTouchUi() ? OUT_TEXT_TOUCH[why] : undefined) ?? OUT_TEXT[why]);
    if (was) reportMove({ m: "yachtOff", via: OUT_VIA[why], tgt: this.target(was.b, this.roster.find((e) => e.id === (id || was.id))?.nm) });
    this.publish();
  }

  private onDeny(why: YachtJoinDeny): void {
    const want = yachtJoin();
    // 순간이동을 서버가 아직 못 받았을 수 있다 → tryJoin이 몇 번 더
    if (want && why === "far" && this.joinTries < JOIN_TRIES) return;
    if (want) setYachtJoin(null);
    this.joinTries = 0;
    this.d.toast(YACHT_DENY_TEXT[why] ?? "지금은 탈 수 없어요.");
  }

  private drop(): void {
    if (!this.aboard) return;
    this.aboard = null;
    this.rel = null;
    this.relDock = null;
    this.d.player().view.standLift = 0;
    const body = this.d.player().sprite.body as Phaser.Physics.Arcade.Body;
    body.checkCollision.none = false;
  }

  // ── 칩 → 서버 ──

  private leave(): void {
    if (!this.aboard) return;
    const pl = this.d.player();
    if (pl.sitting) pl.stand(this.d.scene.time.now, null);
    this.d.net().yOff();
  }

  private kick(sid: Sid, name: string): void {
    if (!this.aboard?.own) return;
    this.d.net().yOff(sid);
    reportMove({ m: "yachtAct", via: "yachtKickBtn", tgt: `${this.target(this.aboard.b)} → ${name}`.slice(0, 40) });
    this.d.toast(`${name}님을 부잔교에 내려 줬어요.`);
  }

  private invite(key: string, name: string): void {
    if (!this.aboard?.own) return;
    this.d.net().yInv(key);
    reportMove({ m: "yachtInv", via: "yachtInvite", tgt: `${this.target(this.aboard.b)} → ${name}`.slice(0, 40) });
  }

  /** 12/10 기록 대상 (지금 탄 배) */
  logTarget(): string {
    const a = this.aboard;
    return a ? this.target(a.b, this.roster.find((e) => e.id === a.id)?.nm) : "";
  }

  /** 기록 대상 「3채널 마리나 4번 칸 · 달물결호」 */
  private target(b: number, nm?: string): string {
    return `${this.rosterCh || this.d.net().channel || "?"}채널 마리나 ${isDinghyBerth(b) ? `쪽배 ${dinghySlotNo(b)}번` : `${b}번`} 칸${nm ? ` · ${nm}` : ""}`.slice(0, 40);
  }

  /** 칩 상태 (바뀔 때만) · 낚시 자리 (바뀔 때만 Foraging에) */
  private publish(): void {
    const a = this.aboard;
    const e = a ? this.roster.find((r) => r.id === a.id) : undefined;
    const me = this.d.net().mySid;
    const st: YachtChipState | null = a
      ? {
          id: a.id,
          own: a.own,
          b: a.b,
          nm: e?.nm ?? "",
          owner: e?.ow ?? "",
          n: e?.on.length ?? 1,
          max: e ? yachtRiders(e.d, e.tier) : YACHT_RIDERS[1],
          ...(e && isDinghyDesign(e.d) ? { dinghy: true } : {}),
          guests: (e?.on ?? []).filter((s) => s !== e?.o && s !== me).map((sid) => ({ sid, name: this.d.nameOf(sid) ?? "손님" })),
          atSea: e?.sea === true,
          ...(this.d.sail()?.chipExtra(a.id, a.b) ?? {}),
          ...(this.fishOk() ? { fishOk: true as const } : {}),
          ...(a.own && isPatrolBerth(a.b) && this.d.patrolChip?.() ? { patrol: this.d.patrolChip()! } : {}),
        }
      : null;
    const sig = JSON.stringify(st);
    if (sig !== this.chipSig) {
      this.chipSig = sig;
      bridge.emit("yacht:state", st);
    }
    const spots = this.seatSpots();
    const ss = `${spots.all.map((s) => `${s.id}@${Math.round(s.x)},${Math.round(s.y)}`).join()}|${spots.mine.length}`;
    if (ss !== this.spotSig) {
      this.spotSig = ss;
      this.d.spotsChanged();
    }
  }

  /** 다른 사람이 들어오고 나가 이름이 바뀌었을 수 있다 (장면이 가끔 부른다) */
  refreshNames(): void {
    if (this.aboard) this.publish();
  }

  /** 오류 안내 (밖에서) */
  static errorText(e: unknown): string {
    return errorMessage(e);
  }

  destroy(): void {
    for (const g of this.matGlows) g.destroy();
    this.matGlows = [];
    for (const off of this.offs) off();
    this.offs.length = 0;
    if (this.aboard) {
      this.aboard = null;
      bridge.emit("yacht:state", null);
    }
  }
}
