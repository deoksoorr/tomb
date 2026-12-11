import * as Phaser from "phaser";
import { SEA_GRILLS, type SeaGrill } from "@tomb/protocol";
import { DEPTH } from "../config";
import { SEA_TEX } from "./seaArt";
import { GRILL_COALS, GRILL_LIFT, SEA_GRILL_TEX } from "./seaGrillArt";

// 12/10 달물결 포구 바베큐 그릴 (protocol SEA_GRILLS — 요리 자리 COOK_SPOTS kind grill, E → 요리 창은 SeaScene "cook").
// 그릴 그림 · 밤 숯불 빛 겹(ADD) · 숯불 둘레 은은한 빛 · 석쇠 위로 피어오르는 김 (화면 근처 그릴만, 작은 풀 하나).
// 그림 판(겨울 눈·크리스마스 전구)은 텍스처 자리에서 SeaConceptDecor가 바꾼다 (이름 "sea-grill").

type Cull = <T extends Phaser.GameObjects.Image>(x: number, y: number, o: T) => T;
type Puff = { img: Phaser.GameObjects.Image; t0: number; life: number; x: number; y: number; vx: number; vy: number; s0: number };
type Lit = { add(x: number, y: number, r: number, a: number): void };

/** 김을 피우는 간격 (그릴 하나마다, ms) */
const PUFF_EVERY = 380;
const PUFF_EVERY_REDUCED = 900;

export class SeaGrills {
  private readonly lits: Phaser.GameObjects.Image[] = [];
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly puffs: Puff[] = [];
  private readonly nextPuff: number[] = SEA_GRILLS.map((_g, i) => i * 130);
  private on = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
    cull: Cull,
    keep: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
  ) {
    const s = scene;
    for (const g of SEA_GRILLS) {
      cull(g.x, g.y, s.add.image(g.x, g.y + GRILL_LIFT, SEA_GRILL_TEX.grill).setOrigin(0.5, 1).setDepth(g.y));
      this.lits.push(cull(g.x, g.y, s.add.image(g.x, g.y + GRILL_LIFT, SEA_GRILL_TEX.lit).setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD).setDepth(g.y + 0.5).setAlpha(0)));
      const c = coals(g);
      this.glows.push(cull(g.x, g.y, s.add.image(c.x, c.y, SEA_TEX.lampGlow).setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a48).setScale(1.1, 0.8).setDepth(DEPTH.lights + 1).setAlpha(0)));
    }
    for (let i = 0; i < (reduced ? 6 : 16); i++)
      this.puffs.push({ img: keep(s.add.image(0, 0, SEA_GRILL_TEX.smoke(i % 2)).setVisible(false)), t0: -1, life: 1, x: 0, y: 0, vx: 0, vy: 0, s0: 1 });
  }

  /** dark = 가로등이 켜지는 정도 (0 낮 ~ 1 밤 — SeaMap updateLights와 같은 값) */
  update(time: number, view: Phaser.Geom.Rectangle, dark: number): void {
    this.on = dark;
    const flick = this.reduced ? 1 : 0.86 + 0.1 * Math.sin(time / 150) + 0.05 * Math.sin(time / 47);
    for (const l of this.lits) l.setAlpha(Math.min(1, 0.25 + dark) * (dark > 0.02 ? flick : 0.55));
    for (const gl of this.glows) gl.setAlpha(dark * 0.6 * flick);
    // 김: 화면 근처 그릴만 (오른쪽으로 살짝 흘러요 — 파라솔은 왼쪽)
    const every = this.reduced ? PUFF_EVERY_REDUCED : PUFF_EVERY;
    SEA_GRILLS.forEach((g, i) => {
      if (time < this.nextPuff[i]) return;
      this.nextPuff[i] = time + every * (0.75 + Math.random() * 0.5);
      if (g.x < view.x - 40 || g.x > view.right + 40 || g.y < view.y - 20 || g.y - 80 > view.bottom) return;
      const p = this.puffs.find((q) => q.t0 < 0);
      if (!p) return;
      const c = coals(g);
      p.t0 = time;
      p.life = 1500 + Math.random() * 900;
      p.x = c.x + (Math.random() - 0.5) * 12;
      p.y = c.y - 2;
      p.vx = 3 + Math.random() * 4;
      p.vy = -(13 + Math.random() * 7);
      p.s0 = 0.55 + Math.random() * 0.25;
      p.img.setDepth(g.y + 1).setVisible(true);
    });
    for (const p of this.puffs) {
      if (p.t0 < 0) continue;
      const k = (time - p.t0) / p.life;
      if (k >= 1) {
        p.t0 = -1;
        p.img.setVisible(false);
        continue;
      }
      const sec = (time - p.t0) / 1000;
      p.img
        .setPosition(p.x + p.vx * sec + (this.reduced ? 0 : Math.sin(sec * 3 + p.x) * 1.2), p.y + p.vy * sec)
        .setScale(p.s0 + k * 0.9)
        .setAlpha((k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * (0.75 - 0.2 * this.on));
    }
  }

  /** 밤 어둠 구멍 (숯불 둘레) */
  addLights(lit: Lit): void {
    if (this.on <= 0.01) return;
    for (const g of SEA_GRILLS) {
      const c = coals(g);
      lit.add(c.x, c.y + 6, 30, 0.7 * this.on);
    }
  }
}

/** 숯불 자리 (월드) */
function coals(g: SeaGrill): { x: number; y: number } {
  return { x: g.x + GRILL_COALS.dx, y: g.y + GRILL_COALS.dy };
}
