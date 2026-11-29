import * as Phaser from "phaser";
import { TEX } from "../assets/manifest";
import { DEPTH } from "../config";

// 11/15 긴급 의뢰 축제 금빛 모닥불 (11/29 마을 WorldMap에서 떼어 냄 — 바닷가·캠핑장·캠핑장 집 마당 불도 같은 그림으로).
//  - 불꽃 그림에 금빛을 얹고, 빛을 금색·1.5배로, 금가루가 피어오른다
//  - 11/16 낮에도 티 나게: 불 위 금빛 후광(숨 쉬듯), 바닥에 번지는 금빛 원, 몇 초마다 금가루가 둥글게 터짐
//  - 장면마다 하나 (festFires(scene)) — 맵·집 그림은 불을 그릴 때 add로 알리고, 축제 쇼(FestivalShow)가 set(on)으로 켜고 끈다.
//    불꽃 그림이 지워지면(판 바뀜·집 다시 그림) 얹은 것도 같이 치운다

/** 마을 축제 불꽃 색 (위 둘·아래 둘) */
export const FEST_FLAME_TINT = { top: 0xfff3b0, bottom: 0xffc83a } as const;
/** 축제 때 모닥불 밤 빛 색 */
export const FEST_LIGHT_TINT = 0xffd860;

/** 밤 빛 자리 (Lighting이 scale을 읽는다 — 축제 때 1.5배) */
export type FestLight = { scale: number; tint: number };

export type FestFire = {
  /** 불꽃 그림 (첫 그림이 지워지면 이 불을 뺀다 · 첫 그림이 숨으면 얹은 것도 숨긴다) */
  flames: Phaser.GameObjects.Sprite[];
  lights?: FestLight[];
  /** 같이 금색으로 물들일 빛 그림 (바닷가 모닥불 빛 무리·집 마당 화로 빛) */
  glows?: Phaser.GameObjects.Image[];
  /** 금가루가 피어오르는 자리 (불꽃 가운데) */
  x: number;
  y: number;
  /** 마을 광장 큰 불 크기 (금가루·후광이 크다) */
  big?: boolean;
  /** 후광·바닥 빛 배율 (기본: 큰 불 1, 작은 불 0.5) */
  k?: number;
  /** 바닥 빛 자리 (기본 y + 큰 불 34 / 작은 불 10) */
  ground?: number;
  /** 불꽃 색만 (아궁이처럼 좁은 데 든 불 — 후광·금가루 없이) */
  tintOnly?: boolean;
};

type Dressed = {
  f: FestFire;
  objs: Phaser.GameObjects.GameObject[];
  emitters: Phaser.GameObjects.Particles.ParticleEmitter[];
  tweens: Phaser.Tweens.Tween[];
  timer: Phaser.Time.TimerEvent | null;
  lights: { l: FestLight; scale: number; tint: number }[];
  glows: { g: Phaser.GameObjects.Image; tint: number }[];
  shown: boolean;
};

export class FestivalFires {
  private readonly fires = new Set<FestFire>();
  private readonly dressed = new Map<FestFire, Dressed>();
  private on = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {}

  get festival(): boolean {
    return this.on;
  }

  /** 불을 알린다 (축제 중이면 바로 금빛). 첫 불꽃 그림이 지워지면 저절로 빠진다 */
  add(f: FestFire): void {
    if (!f.flames.length || this.fires.has(f)) return;
    this.fires.add(f);
    f.flames[0].once(Phaser.GameObjects.Events.DESTROY, () => this.remove(f));
    if (this.on) this.dress(f);
  }

  remove(f: FestFire): void {
    if (!this.fires.delete(f)) return;
    this.undress(f);
  }

  /** 축제 켜고 끄기 (모든 불) */
  set(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    for (const f of this.fires) {
      if (on) this.dress(f);
      else this.undress(f);
    }
  }

  /** 첫 불꽃 그림이 숨었으면(컬링·낮에 꺼진 불) 얹은 것도 숨기고 입자를 멈춘다 — 매 프레임 불러도 싸다 */
  sync(): void {
    for (const d of this.dressed.values()) this.syncOne(d);
  }

  /** 다 치운다 (장면이 끝날 때) */
  clear(): void {
    for (const f of [...this.fires]) this.remove(f);
    this.on = false;
  }

  private dress(f: FestFire): void {
    if (this.dressed.has(f)) return;
    const scene = this.scene;
    for (const s of f.flames) s.setTint(FEST_FLAME_TINT.top, FEST_FLAME_TINT.top, FEST_FLAME_TINT.bottom, FEST_FLAME_TINT.bottom);
    const d: Dressed = {
      f,
      objs: [],
      emitters: [],
      tweens: [],
      timer: null,
      lights: (f.lights ?? []).map((l) => ({ l, scale: l.scale, tint: l.tint })),
      glows: (f.glows ?? []).map((g) => ({ g, tint: g.tintTopLeft })),
      shown: true,
    };
    this.dressed.set(f, d);
    for (const l of f.lights ?? []) l.tint = FEST_LIGHT_TINT;
    for (const g of f.glows ?? []) g.setTint(FEST_LIGHT_TINT);
    if (f.tintOnly) return;
    for (const l of f.lights ?? []) l.scale *= 1.5;
    const big = !!f.big;
    const k = f.k ?? (big ? 1 : 0.5);
    const gold = scene.add
      .particles(f.x, f.y, TEX.spark, {
        lifespan: { min: 1100, max: 2200 },
        speedX: { min: -10, max: 10 },
        speedY: { min: big ? -60 : -40, max: big ? -28 : -18 },
        scale: { start: big ? 1 : 0.6, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xfffbe0, 0xffe070, 0xffcc30],
        blendMode: Phaser.BlendModes.ADD,
        frequency: this.reduced ? 500 : big ? 35 : 90,
        x: { min: big ? -14 : -5, max: big ? 14 : 5 },
      })
      .setDepth(DEPTH.lights + 4);
    const halo = scene.add.image(f.x, f.y, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd23a).setScale(3.2 * k).setAlpha(0.55).setDepth(DEPTH.lights + 2);
    const floor = scene.add
      .image(f.x, f.ground ?? f.y + (big ? 34 : 10), TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffc030)
      .setScale(5 * k, 1.8 * k)
      .setAlpha(0.45)
      .setDepth(DEPTH.lights + 1);
    const burst = scene.add
      .particles(f.x, f.y, TEX.spark, {
        lifespan: { min: 900, max: 1500 },
        speed: { min: big ? 70 : 40, max: big ? 130 : 70 },
        angle: { min: 200, max: 340 },
        gravityY: 60,
        scale: { start: big ? 0.9 : 0.6, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffffff, 0xffe070, 0xffc030],
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      })
      .setDepth(DEPTH.lights + 4);
    d.objs.push(gold, halo, floor, burst);
    d.emitters.push(gold, burst);
    if (!this.reduced) {
      d.tweens.push(
        scene.tweens.add({ targets: halo, alpha: { from: 0.35, to: 0.8 }, scale: { from: 2.8 * k, to: 3.6 * k }, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.easeInOut" }),
        scene.tweens.add({ targets: floor, alpha: { from: 0.3, to: 0.6 }, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" }),
      );
    }
    const n = big ? 26 : 10;
    d.timer = scene.time.addEvent({ delay: this.reduced ? 6000 : 2400, loop: true, callback: () => d.shown && burst.explode(n) });
    burst.explode(n);
    // 처음부터 숨은 불이면(컬링 밖) 얹은 것도 숨긴 채로
    this.syncOne(d);
  }

  private syncOne(d: Dressed): void {
    const vis = d.f.flames[0].visible;
    if (vis === d.shown) return;
    d.shown = vis;
    for (const o of d.objs) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible?.(vis);
    for (const e of d.emitters) e.setActive(vis);
  }

  private undress(f: FestFire): void {
    const d = this.dressed.get(f);
    if (!d) return;
    this.dressed.delete(f);
    for (const s of f.flames) if (s.scene) s.clearTint();
    for (const x of d.lights) {
      x.l.scale = x.scale;
      x.l.tint = x.tint;
    }
    for (const x of d.glows) if (x.g.scene) x.g.setTint(x.tint);
    d.tweens.forEach((t) => t.remove());
    d.timer?.remove();
    d.objs.forEach((o) => o.destroy());
  }
}

const perScene = new WeakMap<Phaser.Scene, FestivalFires>();

/** 이 장면의 축제 모닥불 모음 (장면이 끝나면 비우고 새로 만든다 — 캠핑장·바닷가 장면은 여행마다 다시 쓴다) */
export function festFires(scene: Phaser.Scene, reduced = false): FestivalFires {
  let f = perScene.get(scene);
  if (!f) {
    const made = new FestivalFires(scene, reduced);
    f = made;
    perScene.set(scene, made);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      made.clear();
      if (perScene.get(scene) === made) perScene.delete(scene);
    });
  }
  return f;
}
