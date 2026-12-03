import type * as Phaser from "phaser";
import { addCanvasTexture, registerAvatarAnims } from "../assets/manifest";
import { AV_H, AV_W } from "../sprites/avatar";
import { ckSheetPad, cookColorSheet } from "../sprites/cookFxBody";
import { newSteamPuff, SIT_STEAM_N, sitSteamAt, stripBakedShadow } from "../sprites/cookFun";
import { markCharTint } from "../world/charTint";
import { ensureArt } from "./CookFxView";

// 12/3 요리 2차 「재미」 꾸미기 버프 중 아바타에 붙는 것 (AvatarView가 버프가 걸렸을 때만 만든다 — 내 캐릭터·다른 사람 모두).
//  - 그림자 없애기: 발밑 그림자 줄을 지운 변형 시트 (키 = 원래 시트(+몸 색 변형) + "^ns", 애니메이션도 같은 배치 — 원장은 CookFxView.holdSheet)
//  - 앉으면 김: 앉아 있는 동안 머리 양옆에서 김 SIT_STEAM_N장 (1차 김 그림을 다시 쓴다, 장 수 고정·위치만 바꾼다)

/** 그림자 없앤 변형 시트 키 */
export const noShadowSheetKey = (base: string, color: string | null) => `${base}${color ? `^ck-${color}` : ""}^ns`;

/**
 * 그림자 없앤 변형 시트를 준비한다 (몸 색·대두·요리사 모자 묶음(CookFxView.colorKey)이 같이 걸렸으면 그 시트에서 — 없을 때만 굽는다).
 * 대두·금빛 테두리 묶음은 칸이 넓다 (ckSheetPad — AvatarView가 원점을 같은 여백만큼 옮긴다)
 */
export function ensureNoShadowSheet(scene: Phaser.Scene, base: string, spec: string, look: readonly string[], body: string, color: string | null): string {
  const key = noShadowSheetKey(base, color);
  if (!scene.textures.exists(key)) {
    const pad = ckSheetPad(color);
    const g = cookColorSheet(spec, look, body, color ?? "");
    stripBakedShadow(g, AV_H + pad.top);
    addCanvasTexture(scene, key, { canvas: g.toCanvas(), frameW: AV_W + pad.x * 2, frameH: AV_H + pad.top });
  }
  registerAvatarAnims(scene, key);
  return key;
}

export class SitSteamView {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly puff = newSteamPuff();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {}

  /** x = 머리 가운데, top = 머리 꼭대기, k = 몸 배율, side = 옆모습 보는 쪽, on = 앉아 있고 보일 때 */
  sync(now: number, x: number, top: number, depth: number, k: number, side: number, on: boolean, fade: number): void {
    if (!on) {
      this.hide();
      return;
    }
    for (let i = 0; i < SIT_STEAM_N; i++) {
      const p = sitSteamAt(i, now, side, this.reduced, this.puff);
      let img = this.pool[i];
      if (p.a <= 0) {
        if (img?.visible) img.setVisible(false);
        continue;
      }
      const key = ensureArt(this.scene, p.art);
      if (!img) {
        img = markCharTint(this.scene.add.image(0, 0, key, p.frame).setOrigin(0.5, 1));
        this.pool[i] = img;
      } else if (img.texture.key !== key || img.frame.name !== String(p.frame)) img.setTexture(key, p.frame);
      img
        .setPosition(Math.round(x + p.dx * k), Math.round(top + p.dy * k))
        .setScale(k)
        .setAlpha(p.a * fade)
        .setDepth(depth + 0.3)
        .setVisible(true);
    }
  }

  hide(): void {
    for (const img of this.pool) if (img?.visible) img.setVisible(false);
  }

  destroy(): void {
    for (const img of this.pool) img?.destroy();
    this.pool.length = 0;
  }
}
