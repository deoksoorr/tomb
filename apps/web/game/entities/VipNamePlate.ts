import * as Phaser from "phaser";
import { TEX } from "../assets/manifest";
import { BakedShape, type BakeBounds } from "../sprites/bakedShape";

// 11/29 「셀렉트숍 VIP」(셀렉트숍 네 벌 칭호를 모두 얻은 사람 — lib/titles VIP_NAMEPLATE_TITLE)를 단 사람의 금 도금 이름표.
// 이름 글자 뒤에 금 막대판 (위 밝은 금 → 아래 짙은 금) + 검정 테 + 양끝 리벳, 2.6초마다 흰 빛줄기가 판 윗변을 지나간다 (시안 셀렉트숍시안/2차/06).
// 이름 글자는 그대로 (흰 글자 + 외곽선). 닉네임 바탕판 꾸미기를 쓰고 있으면 그 판을 쓰고 금 도금 판은 쉰다 (판 두 장이 겹치지 않게 — AvatarView).
// 판은 글자 칸 크기마다 한 번 굽고(BakedShape), 빛줄기는 반짝이 그림 하나를 옮기기만 한다. 움직임 줄이기면 빛줄기 없이.

const SWEEP_MS = 2600;
/** 판이 글자 칸 위로 나오는 높이 (화면 px) — 칭호·배지 간격에 더한다 */
export const VIP_PLATE_TOP = 1;

function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
function bounds(w: number, h: number): BakeBounds {
  const X = Math.ceil(w / 2) + 6;
  return { x: -X, y: -h - 4, w: 2 * X, h: h + 7 };
}
/** 원점 = 글자 칸 아래 가운데 (화면 px) */
function drawGoldPlate(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  const hw = Math.ceil(w / 2) + 3;
  const y0 = -h - VIP_PLATE_TOP;
  const y1 = 0;
  g.fillStyle(0x0a0b10, 0.95).fillRect(-hw - 1, y0 - 1, 2 * hw + 2, y1 - y0 + 2);
  for (let y = y0; y < y1; y++) g.fillStyle(mix(0xf8d870, 0x9a6a14, (y - y0) / Math.max(1, y1 - y0 - 1)), 1).fillRect(-hw, y, 2 * hw, 1);
  g.fillStyle(0xfff6c8, 1).fillRect(-hw, y0, 2 * hw, 1);
  for (const x of [-hw + 1, hw - 2]) {
    const cy = Math.round((y0 + y1) / 2);
    g.fillStyle(0xfff6c8, 1).fillRect(x, cy - 1, 1, 1);
    g.fillStyle(0x7a5410, 1).fillRect(x, cy, 1, 1);
  }
}

export class VipNamePlate {
  private readonly plate: BakedShape;
  private readonly glint: Phaser.GameObjects.Image;
  private pw = -1;
  private ph = -1;

  constructor(
    scene: Phaser.Scene,
    private readonly label: Phaser.GameObjects.BitmapText,
    private readonly reduced: boolean,
  ) {
    this.plate = new BakedShape(scene, label.depth - 0.01);
    this.glint = scene.add.image(0, 0, TEX.spark).setBlendMode(Phaser.BlendModes.ADD).setDepth(label.depth + 0.01).setVisible(false);
  }

  /** 이름표 위에 얹는 것(칭호·배지)을 올릴 높이 (월드 단위) */
  topLift(sc: number): number {
    return (VIP_PLATE_TOP + 1) * sc;
  }

  setDepth(d: number): void {
    this.plate.img.setDepth(d - 0.01);
    this.glint.setDepth(d + 0.01);
  }

  /** 이름표에 맞춘다 (보이는 아바타만 매 프레임) */
  sync(now: number, sc: number, vis: boolean, alpha: number): void {
    const l = this.label;
    const on = vis && l.visible && l.text !== "";
    if (on) {
      const wp = Math.round(l.width / sc);
      const hp = Math.round(l.height / sc);
      if (wp !== this.pw || hp !== this.ph) {
        this.pw = wp;
        this.ph = hp;
        this.plate.show(`vipPlate|${wp}|${hp}`, bounds(wp, hp), (g) => drawGoldPlate(g, wp, hp));
      }
      this.plate.place(l.x, l.y, sc, alpha);
      const u = (now % SWEEP_MS) / SWEEP_MS;
      const show = !this.reduced && u < 0.5;
      if (show) {
        const k = u / 0.5;
        const hw = (Math.ceil(wp / 2) + 3) * sc;
        this.glint
          .setPosition(Math.round(l.x - hw + k * 2 * hw), Math.round(l.y - (hp + VIP_PLATE_TOP) * sc))
          .setScale(sc * 0.7)
          .setAlpha(alpha * Math.sin(k * Math.PI) * 0.9);
      }
      this.glint.setVisible(show);
    } else this.glint.setVisible(false);
    this.plate.setVisible(on);
  }

  destroy(): void {
    this.plate.destroy();
    this.glint.destroy();
  }
}
