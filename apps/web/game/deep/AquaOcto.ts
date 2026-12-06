import * as Phaser from "phaser";
import { DEPTH } from "../config";
import { FONT_KEY, FONT_PX, type GlyphAtlas } from "../text/GlyphAtlas";
import { AQ_FRAME_MS, AQ_FRAMES, AQ_DRAW } from "../housing/aquariumArt";
import { Grid } from "../sprites/pixel";
import { octoGrid, SELLER_FOOT } from "./aquaOctoArt";
import { AQUA_OCTO_SPOT as S } from "./aquaOctoSpot";

// 12/5 해변 가운데 「수족관 문어」 (바닷가 맵 — SeaScene이 만든다). 심해 수족관 가구 3종을 심해 진주로 판다 (E → components/deep/AquaLayer 판매 창).
// 시안 ~/Desktop/목요일작업/심해시안/v4/octopus_beach_day·night (shoot.mjs 배치 그대로): 발 (852, 386), 옆에 작은 어항(그 안에 해파리 인턴이 둥실),
// 이름표 「수족관 문어」 · 위 칭호 줄 「수족관 팝니다」(바닷가 NPC 해녀 할망과 같은 글씨·색), 밤엔 어항·문어 둘레가 푸르게 빛난다.

const GLOW = "aqua-octo-glow";
const OCT = (f: number) => `aqua-octo-${f}`;
const BOWL = (f: number) => `aqua-octo-bowl-${f}`;
/** 문어 장면 차례 (쉼·흔들·깜빡, 가끔 어항을 톡톡) */
const SEQ = [0, 1, 0, 1, 0, 1, 4, 1, 0, 1, 3, 3, 2, 0, 5, 1] as const;
const SEQ_MS = 450;
export const AQUA_OCTO_NAME = "수족관 문어";
export const AQUA_OCTO_TITLE = "수족관 팝니다";

export class AquaOcto {
  private readonly octo: Phaser.GameObjects.Image;
  private readonly bowl: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.BitmapText;
  private readonly title: Phaser.GameObjects.BitmapText;
  private readonly glows: { img: Phaser.GameObjects.Image; a: number }[] = [];
  private dark = 0;
  private seqAt = 0;
  private seqI = 0;
  private bowlAt = 0;
  private bowlF = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    atlas: GlyphAtlas,
    private readonly reduced: boolean,
  ) {
    const s = scene;
    const t = s.textures;
    for (let f = 0; f < 6; f++) if (!t.exists(OCT(f))) t.addCanvas(OCT(f), octoGrid(f).toCanvas());
    this.bakeBowl(0);
    if (!t.exists(GLOW)) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 48;
      const x = cv.getContext("2d")!;
      const g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
      g.addColorStop(0, "rgba(255,255,255,0.8)");
      g.addColorStop(0.4, "rgba(255,255,255,0.3)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 48, 48);
      t.addCanvas(GLOW, cv);
    }
    const left = S.x - 24;
    const top = S.y - SELLER_FOOT;
    this.shadow = s.add.graphics().setDepth(S.y - 1);
    this.shadow.fillStyle(0x1a2030, 0.22);
    this.shadow.fillEllipse(S.x - 6, S.y, 30, 6);
    this.shadow.fillEllipse(S.x + 14, S.y, 16, 4);
    this.bowl = s.add
      .image(left + 30, top + 8, BOWL(0))
      .setOrigin(0, 0)
      .setDepth(S.y);
    this.octo = s.add
      .image(left, top, OCT(0))
      .setOrigin(0, 0)
      .setDepth(S.y + 0.5);
    atlas.ensure(AQUA_OCTO_NAME + AQUA_OCTO_TITLE);
    this.label = s.add
      .bitmapText(S.x, S.y - 37, FONT_KEY, AQUA_OCTO_NAME, FONT_PX)
      .setOrigin(0.5, 1)
      .setTint(0xffe8b0)
      .setDepth(DEPTH.labels - 1);
    this.title = s.add
      .bitmapText(S.x, S.y - 45, FONT_KEY, AQUA_OCTO_TITLE, FONT_PX)
      .setOrigin(0.5, 1)
      .setTint(0xc8d8b0)
      .setAlpha(0.85)
      .setDepth(DEPTH.labels - 1);
    // 밤: 어항 물빛(하늘) · 문어 둘레(연보라)
    const G = (x: number, y: number, sc: number, tint: number, a: number) =>
      this.glows.push({ img: s.add.image(x, y, GLOW).setDepth(100_100).setBlendMode(Phaser.BlendModes.ADD).setScale(sc).setTint(tint).setAlpha(0), a });
    G(S.x + 14, S.y - 12, 0.7, 0x7ad8ff, 0.8);
    G(S.x - 6, S.y - 14, 0.9, 0xc8a0ff, 0.35);
  }

  private bakeBowl(f: number): string {
    const k = BOWL(f);
    if (!this.scene.textures.exists(k)) {
      const g = new Grid(16, 26);
      AQ_DRAW.aq_bowl(g, 16, 26, `f${f}`);
      g.outline(0x1a1612, false, 170);
      this.scene.textures.addCanvas(k, g.toCanvas());
    }
    return k;
  }

  update(now: number, darkness: number, labelScale: number): void {
    this.dark = darkness;
    if (!this.reduced && now >= this.seqAt) {
      this.seqAt = now + SEQ_MS;
      this.seqI = (this.seqI + 1) % SEQ.length;
      this.octo.setTexture(OCT(SEQ[this.seqI]));
    }
    if (!this.reduced && now >= this.bowlAt) {
      this.bowlAt = now + AQ_FRAME_MS;
      this.bowlF = (this.bowlF + 1) % AQ_FRAMES;
      this.bowl.setTexture(this.bakeBowl(this.bowlF));
    }
    for (const g of this.glows) g.img.setAlpha(g.a * Math.max(0, (darkness - 0.15) / 0.85));
    this.label.setScale(labelScale);
    this.title.setScale(labelScale);
  }

  /** 밤 어둠 구멍 (어항 쪽) */
  addLights(lit: { add(x: number, y: number, r: number, a: number): void }): void {
    if (this.dark <= 0.01) return;
    lit.add(S.x + 4, S.y - 12, 34, 0.7);
  }

  destroy(): void {
    this.octo.destroy();
    this.bowl.destroy();
    this.shadow.destroy();
    this.label.destroy();
    this.title.destroy();
    for (const g of this.glows) g.img.destroy();
  }
}
