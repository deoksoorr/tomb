import type * as Phaser from "phaser";
import { DEPTH } from "../config";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { markCharTint } from "./charTint";
import type { Lighting } from "./Lighting";
import { SPARK_FH, SPARK_FW, SPARK_ORIGIN_Y, SPARK_TWINKLES, sparkFrames } from "./sparkArt";
import { SPARK_NAME, SPARK_SHOP, SPARK_TITLE, sparkColliders } from "./sparkLayout";

// 12/17 모닥불 광장 「반짝 공방」 꾸밈 장인 유령 반짝 씨 (Phaser). 그림은 sparkArt (청록 후드 + 반짝이 앞치마·루페·반짝 붓·견본 이젤),
//  정면 한 장 + 숨쉬기 두 장, 둘레에 반짝 입자 넷이 깜빡인다 (움직임 줄이기면 멈춘 채 은은하게).
//  이름표 = 부티크 상인(BoutiqueView)과 같은 두 줄·같은 간격·같은 색 (위 가게 이름 · 아래 이름). 몸 충돌은 sparkLayout.
//  말 걸기 E는 layout(portal:spark) → WorldScene → bridge spark:open

const TEX = "npc-spark";
const TWINKLE_TEX = "npc-spark-twinkle";
const BREATH_MS = 650;
/** 이름표: 부티크 상인과 같은 자리 (같은 후드 몸 — 머리 위) */
const NAME_GAP = 27;

export type SparkViewDeps = {
  scene: Phaser.Scene;
  atlas: GlyphAtlas;
  reduced: boolean;
  colliders: Phaser.Physics.Arcade.StaticGroup;
};

function bake(s: Phaser.Scene): void {
  if (!s.textures.exists(TEX)) {
    const frames = sparkFrames();
    const c = document.createElement("canvas");
    c.width = SPARK_FW * frames.length;
    c.height = SPARK_FH;
    const x = c.getContext("2d")!;
    frames.forEach((g, i) => g.blit(x, i * SPARK_FW, 0));
    const tex = s.textures.addCanvas(TEX, c)!;
    frames.forEach((_, i) => tex.add(i, 0, i * SPARK_FW, 0, SPARK_FW, SPARK_FH));
  }
  if (!s.textures.exists(TWINKLE_TEX)) {
    const c = document.createElement("canvas");
    c.width = 3;
    c.height = 3;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(1, 0, 1, 3);
    x.fillRect(0, 1, 3, 1);
    s.textures.addCanvas(TWINKLE_TEX, c);
  }
}

export class SparkView {
  private readonly img: Phaser.GameObjects.Image;
  private readonly name: Phaser.GameObjects.BitmapText;
  private readonly title: Phaser.GameObjects.BitmapText;
  private readonly twinkles: Phaser.GameObjects.Image[] = [];
  private readonly zones: Phaser.GameObjects.Zone[] = [];
  private frame = -1;

  constructor(private readonly d: SparkViewDeps) {
    const s = d.scene;
    const M = SPARK_SHOP;
    bake(s);
    this.img = markCharTint(s.add.image(M.x, M.y, TEX, 0).setOrigin(0.5, SPARK_ORIGIN_Y).setDepth(M.y));
    for (const t of SPARK_TWINKLES)
      this.twinkles.push(s.add.image(M.x + t.dx, M.y + t.dy, TWINKLE_TEX).setTint(t.c).setDepth(M.y + 1).setAlpha(d.reduced ? 0.6 : 0));
    for (const r of sparkColliders()) {
      const z = s.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
      s.physics.add.existing(z, true);
      d.colliders.add(z);
      this.zones.push(z);
    }
    d.atlas.ensure(SPARK_NAME + SPARK_TITLE);
    // BoutiqueView와 같은 두 줄 (이름 0xffe8b0 · 가게 이름 0xc8d8b0 85%)
    this.name = s.add.bitmapText(M.x, M.y - NAME_GAP, FONT_KEY, SPARK_NAME, FONT_PX).setOrigin(0.5, 1).setTint(0xffe8b0).setDepth(DEPTH.labels - 1);
    this.title = s.add.bitmapText(M.x, M.y - NAME_GAP, FONT_KEY, SPARK_TITLE, FONT_PX).setOrigin(0.5, 1).setTint(0xc8d8b0).setAlpha(0.85).setDepth(DEPTH.labels - 1);
    this.placeTitle(1);
  }

  /** 가게 이름은 이름표 바로 위 한 줄 (이름표 글씨 높이만큼 — 확대해도 붙어 있게, BoutiqueView와 같은 식) */
  private placeTitle(s: number): void {
    this.title.setY(SPARK_SHOP.y - NAME_GAP - this.name.displayHeight - 2 * s);
  }

  scaleLabels(s: number): void {
    if (this.name.scaleX === s) return;
    this.name.setScale(s);
    this.title.setScale(s);
    this.placeTitle(s);
  }

  update(now: number): void {
    if (!this.d.reduced) {
      for (let i = 0; i < this.twinkles.length; i++) {
        const t = SPARK_TWINKLES[i];
        const w = Math.sin(now / 520 + t.ph);
        this.twinkles[i].setAlpha(w > 0.35 ? (w - 0.35) * 1.4 : 0);
      }
    }
    const f = this.d.reduced ? 0 : Math.floor(now / BREATH_MS) % 2;
    if (f === this.frame) return;
    this.frame = f;
    this.img.setFrame(f);
  }

  addLights(lit: Lighting): void {
    lit.add(SPARK_SHOP.x, SPARK_SHOP.y - 8, 30, 0.55);
  }

  destroy(): void {
    this.img.destroy();
    this.name.destroy();
    this.title.destroy();
    for (const t of this.twinkles) t.destroy();
    for (const z of this.zones) z.destroy();
  }
}
