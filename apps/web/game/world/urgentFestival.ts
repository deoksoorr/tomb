import type * as Phaser from "phaser";
import { FEST_FIREWORK_MS, FEST_MS } from "@/lib/forage/quests/urgent";
import { bridge } from "../bridge";
import { LETTERBOX } from "./campfireMath";
import { festFires } from "./festivalFire";
import type { Fireworks } from "./Fireworks";

// 11/15 긴급 의뢰 축하 (11/29 마을 WorldScene에서 떼어 냄 — 운영자 「긴급 의뢰하면 전 마을에 폭죽, 모닥불도 전 마을이 황금색으로」).
//  - 100% 달성(urgent:goal): 가운데 한 발 + 양옆 한 발씩
//  - 150% 축제(urgent:fest — 축제 끝 시각): 축제 내내 금빛 모닥불(festFires), 처음 30초는 1.6~4.2초마다 폭죽 (위쪽 「불꽃축제」 타이머와 같은 기준 festUntil − FEST_MS)
//  - 맵 장면(마을·바닷가·캠핑장·분양 마을)마다 하나씩 — 축제 중에 들어와도 처음부터 금빛, 폭죽은 처음 30초 안이면

/** 축제 자동 폭죽 (고르는 것) */
export const FEST_FIREWORKS = ["fw_small", "fw_ring", "fw_heart", "fw_star", "fw_spiral", "fw_willow", "fw_crossette", "fw_triple"] as const;

/** 축제 상태 (기기 시각): on = 축제 중(금빛 모닥불), fireworks = 축제가 열린 처음 30초(자동 폭죽) */
export function festPhase(now: number, festUntil: number): { on: boolean; fireworks: boolean } {
  const on = now < festUntil;
  return { on, fireworks: on && now < festUntil - FEST_MS + FEST_FIREWORK_MS };
}

/** 다음 자동 폭죽까지 (u: 0..1 난수) — 덜 움직이기 설정이면 7초 */
export const festGap = (reduced: boolean, u: number): number => (reduced ? 7_000 : 1_600 + u * 2_600);

/** 축제가 켜진 뒤 첫 폭죽까지 */
export const FEST_FIRST_MS = 800;

/** 100% 축하 폭죽 (x 비율 · 늦춤 ms) — 게시판 창이 가운데를 가려도 옆에서 보이게 */
export const GOAL_SHOTS: readonly { item: string; fx: number; delay: number }[] = [
  { item: "fw_triple", fx: 0.5, delay: 0 },
  { item: "fw_star", fx: 0.13, delay: 350 },
  { item: "fw_star", fx: 0.87, delay: 700 },
];

/** 보이는 영역 안 폭죽 쏘는 자리 (u: 0..1 난수 둘) */
export function festShotAt(v: { x: number; y: number; width: number; height: number }, u: number, w: number): { x: number; y: number } {
  return { x: v.x + v.width * (0.12 + u * 0.76), y: v.y + v.height * (0.82 + w * 0.15) };
}

/** 불멍 중이면 위아래 레터박스를 뺀다 (8번: 불멍 중 폭죽이 잘림) — v를 고쳐 돌려준다 */
export function insetLetterbox<T extends { x: number; y: number; width: number; height: number; setTo(x: number, y: number, w: number, h: number): unknown }>(v: T, letterbox: boolean): T {
  if (!letterbox) return v;
  const inset = v.height * LETTERBOX;
  v.setTo(v.x, v.y + inset, v.width, v.height - 2 * inset);
  return v;
}

export type FestivalShowOpts = {
  scene: Phaser.Scene;
  reduced: boolean;
  fireworks: () => Fireworks;
  /** 폭죽을 맞출 보이는 영역 (이번 프레임) */
  view: () => Phaser.Geom.Rectangle;
  /** 지금 이 맵을 보고 있지 않다 (가게·집 안·버스·미리 만드는 중) — 폭죽을 쏘지 않는다 */
  hidden: () => boolean;
  /** 금빛 모닥불 켜고 끌 때 더 할 일 (바닷가: 낮에도 모닥불을 피운다) */
  onFestival?: (on: boolean) => void;
  /** 폭죽이 터질 때 하늘 번쩍 (마을 하늘) */
  flash?: () => void;
};

export class FestivalShow {
  private until: number;
  private on = false;
  private next = 0;
  private dead = false;
  private readonly offs: (() => void)[];

  constructor(private readonly o: FestivalShowOpts) {
    this.until = bridge.last("urgent:fest")?.until ?? 0;
    this.offs = [bridge.on("urgent:fest", ({ until }) => (this.until = until)), bridge.on("urgent:goal", () => this.goal())];
  }

  get festUntil(): number {
    return this.until;
  }

  /** 매 프레임 (now = 장면 시각) */
  update(now: number): void {
    if (this.dead) return;
    const p = festPhase(Date.now(), this.until);
    const fires = festFires(this.o.scene, this.o.reduced);
    if (p.on !== this.on) {
      this.on = p.on;
      fires.set(p.on);
      this.o.onFestival?.(p.on);
      this.next = now + FEST_FIRST_MS;
    }
    if (p.on) fires.sync();
    // 11/15 폭죽은 축제가 열린 처음 30초만 — 그 뒤엔 금빛 모닥불·희귀 보너스만 남는다 (1시간 내내 터지면 시끄럽고 산 폭죽이 묻힌다)
    if (!p.fireworks || this.o.hidden() || now < this.next) return;
    this.next = now + festGap(this.o.reduced, Math.random());
    const v = this.o.view();
    const at = festShotAt(v, Math.random(), Math.random());
    this.o.fireworks().launch(FEST_FIREWORKS[Math.floor(Math.random() * FEST_FIREWORKS.length)], at.x, at.y, v, false);
    this.o.flash?.();
  }

  /** 100% 달성 축하 (지금 이 맵을 보고 있을 때만) */
  private goal(): void {
    if (this.dead || this.o.hidden()) return;
    for (const s of GOAL_SHOTS) {
      const shoot = () => {
        if (this.dead || this.o.hidden()) return;
        const v = this.o.view();
        this.o.fireworks().launch(s.item, v.x + v.width * s.fx, v.y + v.height * 0.9, v, false);
      };
      if (s.delay > 0) this.o.scene.time.delayedCall(s.delay, shoot);
      else shoot();
    }
    this.o.flash?.();
  }

  destroy(): void {
    this.dead = true;
    for (const f of this.offs) f();
    this.offs.length = 0;
  }
}
