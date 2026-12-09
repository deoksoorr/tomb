import * as Phaser from "phaser";
import { bridge } from "../bridge";
import { addCanvasTexture, TEX } from "../assets/manifest";
import { makeCanvas } from "../sprites/pixel";

// 12/9 운영자 「1위 버프는 머리 위 금빛 왕관 표시」: 포인트 소각 레이스 지금 1위(명예회장)의 머리 위 맨 꼭대기(칭호 판·1위 배지·하는 일 위, 말풍선 아래)에
// 작은 금 왕관 (능력치 없음 — 모양만). 광장 1위 동상 왕관(world/statueArt CROWN2 15×10)을 줄인 같은 도트·같은 금 명암·루비·사파이어.
//  - 누가 1위인지: 광장 판(lib/statue/client → bridge statue:board, 모든 채널·맵 공통 — 실시간 statue 알림으로 판 번호가 오르면 다시 받는다)의 1위 이름.
//    닉네임은 계정마다 하나라 이름으로 찾는다 (접속자 정보엔 계정 id가 없다). 사람 아바타(Player·RemoteAvatar)만 — NPC는 이름이 같아도 없다
//  - 반짝임: 미리 구운 프레임 (띠를 훑는 빛 한 줄기 + 꼭지 반짝) — 3.2초마다 한 번, 나머지는 가만히. 움직임 줄이기면 멈춘 그림
//  - 사냥 판(HuntScene)은 머리 위 HUD(HP·막대)와 자리를 다투어 붙이지 않는다

const KEY = "king-crown";
/** 13×9 (. 빈칸 · o 테 · 1~5 금 명암 · r 루비 · b 사파이어 · w 빛) */
const ART = [
  ".o....o....o.",
  "o5o..o5o..o5o",
  "o4o..o4o..o4o",
  "o45oo454oo54o",
  "o43444344434o",
  "o33333333333o",
  "o5w5r5b5r5w5o",
  "o21111111112o",
  ".ooooooooooo.",
];
const PAL: Record<string, string> = { o: "#3a2204", "1": "#6e470c", "2": "#9c6a14", "3": "#c99428", "4": "#e8bd48", "5": "#fbe28a", w: "#fffbe8", r: "#d8283e", b: "#2f6fd8" };
export const CROWN_W = ART[0].length;
export const CROWN_H = ART.length;
/** 빛 줄기가 지나가는 프레임 수 (0번 = 가만히) */
const SWEEP = 7;
const CYCLE_MS = 3200;
const FRAME_MS = 70;
/** 이름표 글자 1px당 2배 (1배는 「지난주 ○○왕」 배지 속 왕관과 크기가 같아 묻혔다 — 폰 390에서 26×18px) */
const K = 2;

/** 프레임 0 = 가만히, 1..SWEEP = 비스듬한 빛 줄기가 왼쪽→오른쪽, 마지막 = 가운데 꼭지 반짝 */
function bake(scene: Phaser.Scene): void {
  if (scene.textures.exists(KEY)) return;
  const n = SWEEP + 2;
  const { canvas, ctx } = makeCanvas(CROWN_W * n, CROWN_H);
  for (let f = 0; f < n; f++) {
    const ox = f * CROWN_W;
    // 빛 줄기: x + y/2 ≈ 띠 위치 (금 칸만 밝게, 테·보석은 그대로)
    const band = f >= 1 && f <= SWEEP ? -2 + ((CROWN_W + 4) * (f - 1)) / (SWEEP - 1) : null;
    ART.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === ".") return;
        let c = PAL[ch];
        if (band !== null && /[1-5]/.test(ch)) {
          const d = Math.abs(x - y / 2 - band);
          if (d < 0.8) c = PAL.w;
          else if (d < 1.6) c = PAL["5"];
        }
        ctx.fillStyle = c;
        ctx.fillRect(ox + x, y, 1, 1);
      }),
    );
    // 마지막 프레임: 꼭지 셋 끝이 빛난다
    if (f === n - 1) {
      ctx.fillStyle = PAL.w;
      for (const x of [1, 6, 11]) ctx.fillRect(ox + x, 1, 1, 1);
    }
  }
  addCanvasTexture(scene, KEY, { canvas, frameW: CROWN_W, frameH: CROWN_H });
}

/** 지금 1위(명예회장) 이름 — 광장 판이 아직 없으면 null */
export function kingName(): string | null {
  return bridge.last("statue:board")?.top[0]?.name ?? null;
}

/** 시각 → 프레임 (모든 왕관이 같은 박자) */
function frameAt(now: number): number {
  const t = now % CYCLE_MS;
  const f = Math.floor(t / FRAME_MS);
  if (f < SWEEP) return f + 1;
  if (f < SWEEP + 3) return SWEEP + 1;
  return 0;
}

export class KingCrownView {
  private readonly img: Phaser.GameObjects.Image;
  private readonly halo: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, depth: number) {
    bake(scene);
    this.halo = scene.add.image(0, 0, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd36a).setDepth(depth - 0.02).setVisible(false);
    this.img = scene.add.image(0, 0, KEY, 0).setOrigin(0.5, 1).setDepth(depth).setVisible(false);
  }

  get width(): number {
    return this.img.visible ? this.img.displayWidth : 0;
  }

  /** 아랫변 bottom(월드)에 가운데 cx로 놓는다. 왕관 맨 위 y를 돌려준다 (안 보이면 bottom) */
  sync(cx: number, bottom: number, labelSc: number, depth: number, on: boolean, alpha: number, now: number, reduced: boolean): number {
    const sc = labelSc * K;
    if (!on) {
      this.setVisible(false);
      return bottom;
    }
    if (this.img.scaleX !== sc) this.img.setScale(sc);
    if (this.img.depth !== depth) {
      this.img.setDepth(depth);
      this.halo.setDepth(depth - 0.02);
    }
    const f = reduced ? 0 : frameAt(now);
    if (this.img.frame.name !== String(f)) this.img.setFrame(f);
    const x = Math.round(cx);
    const y = Math.round(bottom);
    this.img.setPosition(x, y).setAlpha(alpha).setVisible(true);
    const breathe = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now / 900);
    this.halo
      .setPosition(x, y - (CROWN_H * sc) / 2)
      .setDisplaySize((CROWN_W + 10) * sc, (CROWN_H + 8) * sc)
      .setAlpha(alpha * (0.1 + 0.12 * breathe))
      .setVisible(true);
    return y - CROWN_H * sc;
  }

  setVisible(v: boolean): void {
    if (v) return; // 다음 sync가 켠다
    this.img.setVisible(false);
    this.halo.setVisible(false);
  }

  destroy(): void {
    this.img.destroy();
    this.halo.destroy();
  }
}
