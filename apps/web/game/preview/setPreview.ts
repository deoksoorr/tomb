import * as Phaser from "phaser";
import { DIR, type DirId } from "@tomb/protocol";
import { installProcedural, preloadFiles } from "../assets/manifest";
import { DEPTH, prefersReducedMotion } from "../config";
import { AvatarView } from "../entities/AvatarView";
import { installRenderGuard } from "../renderGuard";
import { fontsReady, installSharedAnims } from "../scenes/BootScene";
import { grassTile } from "../sprites/ground";
import { makeCanvas } from "../sprites/pixel";
import { GlyphAtlas } from "../text/GlyphAtlas";

// 11/29 「한 벌 입어 보기」 무대 (셀렉트숍 창): 게임 아바타(AvatarView) 하나를 작은 Phaser 화면에 그대로 세운다.
// 게임과 같은 그림이라 한 벌 연출(레드카펫·스키 자국·샹들리에·물결 — CosmeticFxView/selectFx) · 머리 위 칭호 판(TitleView) ·
// 금 이름표(VipNamePlate) · 이름표 들림까지 마을에서 보이는 그대로 나온다 (따로 흉내 낸 그림이 아니다).
// 걷기 = 무대 안을 좌우(옆)·위아래(앞·뒤)로 오가며 걷는다 (발자국·자국 연출이 실제로 남는다). 서 있기 = 가운데에서 고른 방향.
// 입력·소리·네트워크 없음. 창을 닫으면 destroy.

export type SetPreviewState = {
  color: string;
  body: string;
  name: string;
  /** 입힐 것 (꾸미기 + 칭호 id) */
  look: readonly string[];
  dir: DirId;
  walking: boolean;
};

export type SetPreviewHandle = { set(s: SetPreviewState): void; destroy(): void };

/** 무대 배율 (월드 1px = 화면 ZOOM px). 이름표·칭호는 화면 1:1 (게임과 같다) */
const ZOOM = 3;
/** 걷는 폭 (월드 px, 가운데에서 ±) */
const WALK_X = 22;
const WALK_Y = 6;
/** 발바닥 자리 (무대 높이의 비율, 위에서) */
const FOOT_AT = 0.8;
const WALK_SPEED = 26;

class SetPreviewScene extends Phaser.Scene {
  private get0!: () => SetPreviewState;
  private atlas: GlyphAtlas | null = null;
  private av: AvatarView | null = null;
  private key = "";
  private x = 0;
  private y = 0;
  private vx = 1;
  private lastNow = 0;

  constructor() {
    super("setPreview");
  }

  init(data: { get: () => SetPreviewState }): void {
    this.get0 = data.get;
  }

  preload(): void {
    preloadFiles(this);
  }

  create(): void {
    installProcedural(this);
    installSharedAnims(this);
    this.game.canvas.setAttribute("aria-hidden", "true");
    // 바닥: 상점 입어 보기 무대와 같은 풀밭 타일
    const { canvas, ctx } = makeCanvas(64, 64);
    const tiles = [1, 2, 3, 4, 5, 6].map((i) => grassTile(100 + i));
    for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) ctx.drawImage(tiles[(tx * 7 + ty * 3) % tiles.length], tx * 16, ty * 16);
    this.textures.addCanvas("setpv-ground", canvas);
    // 바닥 층(DEPTH.ground) — 레드카펫·스키 자국·물길 같은 바닥 연출(DEPTH.decal)이 그 위에 깔린다. 창 색에 맞게 조금 어둡게
    this.add.tileSprite(0, 0, 400, 300, "setpv-ground").setDepth(DEPTH.ground).setTint(0x8e889a);
    this.cameras.main.setZoom(ZOOM);
    void fontsReady().then(() => {
      if (!this.sys?.game) return;
      this.atlas = new GlyphAtlas(this);
    });
  }

  update(now: number): void {
    if (!this.atlas) return;
    const s = this.get0();
    const k = `${s.body}|${s.color}|${s.name}`;
    if (!this.av || k !== this.key) {
      this.av?.destroy();
      this.key = k;
      this.av = new AvatarView(this, this.atlas, 0, 0, s.color, s.name, true, s.look, s.body);
      this.lastLook = "";
    }
    const lk = s.look.join(",");
    if (lk !== this.lastLook) {
      this.lastLook = lk;
      this.av.setLook(s.look);
    }
    const dt = this.lastNow ? Math.min(100, now - this.lastNow) / 1000 : 0;
    this.lastNow = now;
    let dir = s.dir;
    if (s.walking && !prefersReducedMotion()) {
      const side = s.dir === DIR.left || s.dir === DIR.right;
      if (side) {
        this.y = 0;
        this.x += this.vx * WALK_SPEED * dt;
        if (this.x > WALK_X) this.vx = -1;
        if (this.x < -WALK_X) this.vx = 1;
        dir = this.vx > 0 ? DIR.right : DIR.left;
      } else {
        this.x = 0;
        this.y += this.vx * WALK_SPEED * 0.6 * dt;
        if (this.y > WALK_Y) this.vx = -1;
        if (this.y < -WALK_Y) this.vx = 1;
        dir = this.vx > 0 ? DIR.down : DIR.up;
      }
    } else {
      this.x = 0;
      this.y = 0;
    }
    this.av.apply(s.walking ? "walk" : "idle", dir, now);
    this.av.place(Math.round(this.x), Math.round(this.y));
    this.av.sync(now, 1 / ZOOM);
    // 발바닥을 무대 아래쪽(FOOT_AT)에 — 위로 칭호 판·들린 이름표·샹들리에까지 들어가게
    const cam = this.cameras.main;
    cam.centerOn(0, -(cam.height * (FOOT_AT - 0.5)) / ZOOM);
  }

  private lastLook = "";
}

/** 무대를 parent 안에 만든다 (parent 크기 그대로 — CSS로 정한다) */
export function createSetPreview(parent: HTMLElement, first: SetPreviewState): SetPreviewHandle {
  let state = first;
  installRenderGuard();
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#1b1c18",
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    banner: false,
    autoFocus: false,
    fps: { target: 30, limit: 30 },
    scale: { mode: Phaser.Scale.NONE, width: w, height: h },
    render: { powerPreference: "low-power", antialiasGL: false },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false, windowEvents: false },
    audio: { noAudio: true },
    scene: [],
  });
  game.scene.add("setPreview", SetPreviewScene, true, { get: () => state });
  let destroyed = false;
  return {
    set(s) {
      state = s;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      game.destroy(true);
    },
  };
}
