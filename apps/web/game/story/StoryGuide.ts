import type * as Phaser from "phaser";
import { storyGuideNow } from "@/lib/storyHook";
import type { StoryNpc } from "@/lib/story";
import { addCanvasTexture } from "../assets/manifest";
import { DEPTH } from "../config";
import { Grid } from "../sprites/pixel";
import type { GlyphAtlas } from "../text/GlyphAtlas";
import { GuideArrow } from "../world/GuideArrow";

// 12/9 이야기 안내 (바닷가·캠핑장 맵 위 — 새 계정, 그 장을 하는 동안만): lib/storyHook storyGuideNow를 매 프레임 읽는다.
//  - 말 걸 이야기 NPC 머리 위 「!」 (2장 조개 할매 · 3장 순이 할머니)
//  - 방향 화살표: 말 걸 차례의 NPC, 없으면 지금 할 일 장소 중 가장 가까운 곳 (첫 방문 안내 GuideArrow 재사용 — 화면 밖이면 가장자리에서 그쪽을 가리킨다).
//    가까이 가면 사라진다 (말 걸면·하고 나면 안내가 바뀌어 끝)

const TEX_BANG = "fx-story-bang";
/** 이만큼 안으로 오면 화살표를 숨긴다 (말 걸기 범위보다 조금 넓게) */
const NEAR = 52;
/** 「!」 자리: 발에서 위로 (이름표 위) */
const BANG_UP = 31;
/** 화면 밖일 때 가장자리 화살표 여백 (화면 px — 위 HUD 줄·아래 바로 가기 줄에 가리지 않게).
 *  12/10 QA: 좌우는 좁게 — 84px를 좌우에도 두면 폰(390px)에서 화살표·이름이 화면 가운데 쪽(밤 그릴 선반 위 「조개 할매」)에 떴다 */
const EDGE_MARGIN = { x: 30, y: 84 };

/** 촛불빛 말풍선 「!」 (9×13, 원점 = 꼬리 끝) */
function bangCanvas(): HTMLCanvasElement {
  const g = new Grid(9, 13);
  const bg = 0xffd76a;
  const hi = 0xfff2b8;
  const ink = 0x3a2a10;
  g.rect(1, 1, 7, 9, bg);
  g.hline(2, 6, 1, hi);
  g.rect(4, 2, 1, 5, ink);
  g.rect(4, 8, 1, 1, ink);
  g.set(4, 10, bg);
  g.set(4, 11, bg);
  g.outline(0x2a1c08);
  return g.toCanvas();
}

export class StoryGuideView {
  private readonly arrow: GuideArrow;
  private readonly bangs = new Map<StoryNpc, Phaser.GameObjects.Image>();
  private key = "";
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    atlas: GlyphAtlas,
    private readonly reduced: boolean,
    private readonly map: "sea" | "camp",
    private readonly npcName: (id: StoryNpc) => string,
  ) {
    if (!scene.textures.exists(TEX_BANG)) addCanvasTexture(scene, TEX_BANG, { canvas: bangCanvas() });
    this.arrow = new GuideArrow(scene, atlas, reduced, EDGE_MARGIN);
  }

  /** npcAt = 그 NPC가 지금 그려진 발 자리 (안 보이면 null) */
  update(now: number, view: Phaser.Geom.Rectangle, labelScale: number, pl: { x: number; y: number }, npcAt: (id: StoryNpc) => { x: number; y: number } | null): void {
    if (this.destroyed) return;
    const g = storyGuideNow();
    const on = g && g.map === this.map ? g : null;
    const bob = this.reduced ? 0 : Math.round(Math.abs(Math.sin(now / 320)) * 2);
    // 「!」
    for (const [id, img] of this.bangs) if (!on?.bang.includes(id)) img.setVisible(false);
    for (const id of on?.bang ?? []) {
      const at = npcAt(id);
      let img = this.bangs.get(id);
      if (!at) {
        img?.setVisible(false);
        continue;
      }
      img ??= this.scene.add.image(0, 0, TEX_BANG).setOrigin(0.5, 1);
      this.bangs.set(id, img);
      img.setPosition(Math.round(at.x), Math.round(at.y - BANG_UP - bob)).setDepth(DEPTH.labels + 1).setVisible(true);
    }
    // 화살표: 말 걸 NPC, 없으면 가장 가까운 할 일 장소
    let t: { x: number; y: number; text: string; inText: string } | null = null;
    let foot = { x: 0, y: 0 };
    if (on?.npc) {
      const at = npcAt(on.npc);
      if (at) {
        t = { x: Math.round(at.x), y: Math.round(at.y - BANG_UP - 14), text: this.npcName(on.npc), inText: "" };
        foot = at;
      }
    } else if (on?.places.length) {
      let bd = Infinity;
      for (const p of on.places) {
        const d = Math.hypot(p.x - pl.x, p.y - pl.y);
        if (d < bd) {
          bd = d;
          t = { x: p.x, y: p.y - 18, text: p.label, inText: p.label };
          foot = p;
        }
      }
    }
    const key = t ? `${t.x},${t.y},${t.text}` : "";
    if (key !== this.key) {
      this.key = key;
      this.arrow.set(t);
    }
    if (!t) return;
    if (Math.hypot(foot.x - pl.x, foot.y - pl.y) < NEAR) this.arrow.hide();
    else this.arrow.update(now, view, labelScale);
  }

  /** 12/10 이 맵을 잠시 떠나 있다 (요트 먼바다): 화살·느낌표를 모두 숨긴다 (돌아오면 update가 다시 그린다) */
  hideAll(): void {
    this.key = "";
    this.arrow.set(null);
    this.arrow.hide();
    for (const img of this.bangs.values()) img.setVisible(false);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.arrow.destroy();
    for (const img of this.bangs.values()) img.destroy();
    this.bangs.clear();
  }
}
