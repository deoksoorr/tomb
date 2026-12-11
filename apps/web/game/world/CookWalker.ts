import type * as Phaser from "phaser";
import { bridge } from "../bridge";
import type { Player } from "../entities/Player";
import { AutoWalk } from "../logic/autoWalk";
import type { MoveInput } from "../logic/movement";
import { findPath, remainingLength, type WalkGrid } from "../logic/pathfind";
import { addCookGoHost, COOK_NO_PATH_MSG, COOK_NO_SPOT_MSG, cookGoSpotHere, pickNearest, type CookGoResult, type CookGoSpot, type CookHere, type CookWalkStatus } from "./cookGo";
import { bodyRects } from "./GraveWalker";
import { WalkGridCache, walkGridOf } from "./portalWalk";

// 12/11 요리 바로 가기: 미리 고르기 창 [만들기] → 같은 맵의 가장 가까운 모닥불·바베큐 그릴까지 자동 걷기 (규칙은 game/world/cookGo).
// 묘비 가기·사냥터 가기(GraveWalker)와 같은 AutoWalk·A* 격자(portalWalk walkGridOf — 칸 8px, 발 상자 여유, 물은 되도록 피함)를 쓴다.
// 마을·바닷가·캠핑장 장면(모닥불·그릴 — cookSpotsOf)과 12/11 집 장면(내 집 부엌 가구)이 하나씩 만들고 매 프레임 steer를 부른다.
// 도착하면 그 자리 요리 창(cook:open)을 같은 레시피로 연다.

export type CookWalkDeps = {
  scene: Phaser.Scene;
  /** 걸어갈 수 있는 요리 자리 (부를 때마다 새로 — 집 가구는 옮길 수 있다) */
  spots: () => readonly CookGoSpot[];
  /** 요리 자리가 하나도 없을 때 안내 (기본: 이 맵엔 요리할 곳이 없어요) */
  noSpotMsg?: () => string;
  player: () => Player;
  /** 이동을 막는 정적 충돌체 묶음 */
  groups: () => Phaser.Physics.Arcade.StaticGroup[];
  /** 이 장면이 지금 화면에 있고 걸을 수 있는지 (집·사냥터·버스·상점 안이면 false → 다른 답을 듣는다) */
  active: () => boolean;
  /** 지금은 못 가는 이유 (요트 위 등 — 있으면 안내만) */
  block?: () => string | null;
  /** 걷기 직전: 앉아 있으면 일어나기·쉬기 풀기·카메라 따라가기 */
  beforeWalk: () => void;
};

type Goal = { spot: CookGoSpot; recipe: string; times: number; label: string };

export class CookWalker {
  private readonly walk = new AutoWalk();
  private readonly input: MoveInput = { ax: 0, ay: 0, run: false };
  private readonly cache = new WalkGridCache();
  private goal: Goal | null = null;
  private dry = true;
  private readonly off: (() => void)[] = [];

  constructor(private readonly d: CookWalkDeps) {
    this.off.push(
      addCookGoHost({ here: () => this.here(), go: (recipe, times) => this.go(recipe, times) }),
      // 걷는 중 안내 칩을 누르면 멈춘다 (components/cook/CookWalkHint)
      bridge.on("cook:walkStop", () => this.cancel()),
    );
  }

  get active(): boolean {
    return this.walk.active;
  }

  private grid(avoidWater: boolean, fresh = false): WalkGrid {
    const b = this.d.scene.physics.world.bounds;
    const rects = bodyRects(this.d.groups());
    const water = avoidWater ? (this.d.player().water ?? undefined) : undefined;
    if (fresh) this.cache.clear();
    return this.cache.get(`${avoidWater ? 1 : 0}:${rects.length}:${b.x},${b.y},${b.width},${b.height}`, this.d.scene.time.now, () => walkGridOf(b, rects, water));
  }

  private report(status: CookWalkStatus, label: string): void {
    bridge.emit("cook:walk", { status, label });
  }

  here(): CookHere | null {
    if (!this.d.active()) return null;
    const pl = this.d.player();
    const block = this.d.block?.() ?? undefined;
    const near = block ? null : cookGoSpotHere(this.d.spots(), pl.x, pl.y);
    return { near: near ? { where: near.where, ...(near.name ? { name: near.name } : {}) } : null, ...(block ? { block } : {}) };
  }

  /** 미리 고르기 [만들기] */
  go(recipe: string, times: number): CookGoResult | null {
    if (!this.d.active()) return null;
    const block = this.d.block?.();
    if (block) return { k: "msg", text: block };
    const pl = this.d.player();
    const now = this.d.scene.time.now;
    const spots = this.d.spots();
    const near = cookGoSpotHere(spots, pl.x, pl.y);
    if (near) {
      this.cancel();
      this.open(near, recipe, times, now);
      return { k: "open" };
    }
    if (!spots.length) return { k: "msg", text: this.d.noSpotMsg?.() ?? COOK_NO_SPOT_MSG };
    const from = { x: pl.x, y: pl.y };
    // 걸어서 가는 길이 가장 짧은 자리 (물을 피해서, 없으면 헤엄쳐서라도)
    const choose = (g: WalkGrid) =>
      pickNearest(
        spots.map((spot) => {
          const p = findPath(g, from, spot);
          return { spot, len: p?.length ? remainingLength(from, p, 0) : null };
        }),
      );
    this.dry = true;
    let best = choose(this.grid(true));
    if (!best && pl.water) {
      this.dry = false;
      best = choose(this.grid(false));
    }
    if (!best) return { k: "msg", text: COOK_NO_PATH_MSG };
    const spot = best.spot;
    const label = spot.label;
    this.cancel();
    const r = this.walk.start(spot.id, from, spot, spot, this.grid(this.dry), now);
    if (r === "unreachable") return { k: "msg", text: COOK_NO_PATH_MSG };
    this.goal = { spot, recipe, times, label };
    if (r === "near") {
      this.arrive(now);
      return { k: "open" };
    }
    this.d.beforeWalk();
    this.report("started", label);
    return { k: "walk", label };
  }

  /** 그 자리 요리 창을 고른 레시피로 */
  private open(spot: CookGoSpot, recipe: string, times: number, now: number): void {
    const pl = this.d.player();
    pl.faceTo(spot.face.x, spot.face.y, now);
    bridge.emit("cook:open", { where: spot.where, recipe, times, ...(spot.name ? { name: spot.name } : {}) });
  }

  private arrive(now: number): void {
    const g = this.goal;
    this.walk.cancel();
    this.goal = null;
    if (!g) return;
    this.report("arrived", g.label);
    this.open(g.spot, g.recipe, g.times, now);
  }

  /** 움직임·장면 바뀜·칩 누름으로 그만둔다 */
  cancel(): void {
    const g = this.goal;
    this.walk.cancel();
    this.goal = null;
    if (g) this.report("cancelled", g.label);
  }

  destroy(): void {
    this.cancel();
    this.off.forEach((f) => f());
    this.off.length = 0;
  }

  /** 매 프레임 (이동 입력을 읽은 다음). 사용자가 움직이면 멈추고 사용자 입력 그대로, 걷는 중이면 move를 자동 입력으로 덮어쓴다 */
  steer(move: MoveInput, userMoving: boolean, now: number): void {
    const g = this.goal;
    if (!g || !this.walk.active) return;
    if (userMoving) return this.cancel();
    const pl = this.d.player();
    if (pl.airborne) return;
    // 반경 안에 들어오면 바로 도착 (불 둘레 통나무 앞에서 멈춘다 — 서버도 반경 + 여유로 본다)
    if (g.spot.near(pl.x, pl.y)) {
      move.ax = move.ay = 0;
      move.run = false;
      return this.arrive(now);
    }
    const step = this.walk.steer({ x: pl.x, y: pl.y }, now, this.input);
    if (step === "arrived") {
      move.ax = move.ay = 0;
      move.run = false;
      return this.arrive(now);
    }
    if (step === "stuck") {
      if (!this.walk.repath({ x: pl.x, y: pl.y }, this.grid(this.dry, true), now)) {
        this.walk.cancel();
        this.goal = null;
        move.ax = move.ay = 0;
        this.report("unreachable", g.label);
        bridge.emit("toast", { message: COOK_NO_PATH_MSG });
      }
      return;
    }
    move.ax = this.input.ax;
    move.ay = this.input.ay;
    move.run = move.run || this.input.run;
  }
}
