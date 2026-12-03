import * as Phaser from "phaser";
import { ARENA_WALL_HITS, ARENA_WALLS, ARENA_YARD } from "@tomb/protocol";
import { TEX } from "../assets/manifest";
import { DEPTH } from "../config";
import type { Lighting } from "../world/Lighting";
import { arenaArtFor, arenaTex, wallStage, type ArenaArt, type ArenaSprite } from "./arenaArt";

// 12/3 눈싸움장 고정 그림 (예전 오리 연못 + 범퍼카장 서쪽 1/3 자리). 시안(목요일작업/배틀존 02~05)과 같은 자리·원점·깊이.
//  - 그림은 판(arenaSkin(concept))마다 아틀라스 한 장 + 바닥 한 장 (public/game/arena/<skin>/, 데이터는 arenaArt<Skin>.ts).
//    마을에 들어올 때 WorldScene.preload가 받아 두고(preloadArenaArt), 판이 바뀌면 여기서 새로 받아 다시 세운다
//  - 바닥은 땅 그림 바로 위(DEPTH.decal + 2), 나머지는 발 y 깊이 (울타리·등 기둥·아치·게시판·눈벽·진지·더미)
//  - 밤: 어둠 구멍(addLights → Lighting)과 밤에만 켜지는 가산 빛(등불·아치 등·진지 등·깃발 줄 전구)
//  - 경기 화면(arena/ArenaMatch)이 setWalls로 눈벽 금·무너짐을 바꾼다 (충돌은 늘 그대로 — arena/arenaLayout)
//  - 가볍게: 화면이 경기장 가까이 올 때만 보이고 빛을 넣는다

/** 이만큼 가까이 와야 그린다 (화면 사각형 바깥 여유) */
const NEAR_PAD = 160;
/** 가산 빛이 켜지기 시작하는 어둠 · 다 켜지는 어둠 */
const GLOW_ON = 0.12;
const GLOW_FULL = 0.45;

export type ArenaViewHost = {
  scene: Phaser.Scene;
  /** 밤 어둠 정도 0..1 */
  darkness(): number;
};

/** 마을 장면 preload: 지금 판의 경기장 그림을 받아 둔다 (이미 있으면 그대로) */
export function preloadArenaArt(scene: Phaser.Scene, concept: string): void {
  const t = arenaTex(arenaArtFor(concept));
  if (!scene.textures.exists(t.atlas)) scene.load.atlas(t.atlas, t.atlasPng, t.atlasJson);
  if (!scene.textures.exists(t.ground)) scene.load.image(t.ground, t.groundPng);
}

export class ArenaView {
  private art: ArenaArt | null = null;
  private objs: Phaser.GameObjects.Image[] = [];
  private walls: Phaser.GameObjects.Image[] = [];
  private piles: Phaser.GameObjects.Image[] = [];
  private glows: { img: Phaser.GameObjects.Image; a: number }[] = [];
  private hits: number[] = ARENA_WALLS.map(() => ARENA_WALL_HITS);
  private near = true;
  private glowK = -1;
  private loading: string | null = null;
  private dead = false;

  constructor(
    private readonly host: ArenaViewHost,
    concept: string,
  ) {
    this.setConcept(concept);
  }

  /** 맵 판이 바뀌었다: 경기장 그림 판이 다르면 새로 받아 다시 세운다 */
  setConcept(concept: string): void {
    const art = arenaArtFor(concept);
    if (this.art === art || this.loading === art.skin) return;
    const scene = this.host.scene;
    const t = arenaTex(art);
    if (scene.textures.exists(t.atlas) && scene.textures.exists(t.ground)) {
      this.build(art);
      return;
    }
    this.loading = art.skin;
    const done = () => {
      if (this.dead || this.loading !== art.skin) return;
      if (!scene.textures.exists(t.atlas) || !scene.textures.exists(t.ground)) return;
      this.loading = null;
      this.build(art);
    };
    if (!scene.textures.exists(t.atlas)) {
      scene.load.atlas(t.atlas, t.atlasPng, t.atlasJson);
      scene.load.once(`filecomplete-atlasjson-${t.atlas}`, done);
    }
    if (!scene.textures.exists(t.ground)) {
      scene.load.image(t.ground, t.groundPng);
      scene.load.once(`filecomplete-image-${t.ground}`, done);
    }
    scene.load.once(Phaser.Loader.Events.COMPLETE, done);
    if (!scene.load.isLoading()) scene.load.start();
  }

  // ── 그림 ──

  private build(art: ArenaArt): void {
    this.clear();
    this.art = art;
    const s = this.host.scene;
    const t = arenaTex(art);
    const add = (d: ArenaSprite) => this.keep(s.add.image(d.x, d.y, t.atlas, d.f).setOrigin(d.ox, d.oy).setDepth(d.depth));
    this.keep(s.add.image(art.ground.x, art.ground.y, t.ground).setOrigin(0, 0).setDepth(DEPTH.decal + 2));
    for (const d of [...art.fence, ...art.lamps, ...art.bunting, art.arch, art.board, ...art.bases]) add(d);
    this.walls = art.walls.map((d) => add({ ...d, f: d.states[0] }));
    this.piles = art.piles.map(add);
    // 밤에만 켜는 가산 빛 (등불·아치 등·진지 등·깃발 줄 전구)
    for (const [x, y, sx, sy, a] of art.glows) {
      const img = s.add.image(x, y, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.lights).setScale(sx, sy).setAlpha(0).setVisible(false);
      this.objs.push(img);
      this.glows.push({ img, a });
    }
    this.glowK = -1;
    this.applyWalls();
    this.setVisible(this.near);
  }

  private keep(o: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
    this.objs.push(o);
    return o;
  }

  private setVisible(on: boolean): void {
    for (const o of this.objs) o.setVisible(on);
    if (on) for (const g of this.glows) g.img.setVisible(this.glowK > 0);
  }

  private clear(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    this.walls = [];
    this.piles = [];
    this.glows = [];
    this.art = null;
  }

  // ── 경기 화면이 부른다 ──

  /** 눈벽 남은 맞기 횟수 (ARENA_WALLS 순서, 3..0 → 멀쩡·금·금 많이·무너짐). 모자란 칸은 멀쩡 */
  setWalls(hits: readonly number[]): void {
    this.hits = ARENA_WALLS.map((_, i) => (typeof hits[i] === "number" ? hits[i] : ARENA_WALL_HITS));
    this.applyWalls();
  }

  private applyWalls(): void {
    const art = this.art;
    if (!art) return;
    this.walls.forEach((img, i) => {
      const f = art.walls[i].states[wallStage(this.hits[i])];
      if (img.frame.name !== f) img.setFrame(f);
    });
  }

  /** 눈벽 i 그림 (그림을 아직 못 받았으면 null) */
  wallSprite(i: number): Phaser.GameObjects.Image | null {
    return this.walls[i] ?? null;
  }

  /** 눈 더미 i 그림 (ARENA_PILES 순서) */
  pileSprite(i: number): Phaser.GameObjects.Image | null {
    return this.piles[i] ?? null;
  }

  // ── 매 프레임 ──

  /** 화면(월드 사각형)에 맞춰 보이기·밤 빛 세기 */
  update(view: Phaser.Geom.Rectangle): void {
    const Y = ARENA_YARD;
    const near = view.right > Y.x - NEAR_PAD && view.x < Y.x + Y.w + NEAR_PAD && view.bottom > Y.y - NEAR_PAD && view.y < Y.y + Y.h + NEAR_PAD;
    const d = this.host.darkness();
    const k = Math.max(0, Math.min(1, (d - GLOW_ON) / (GLOW_FULL - GLOW_ON)));
    const kq = Math.round(k * 50) / 50;
    if (near !== this.near) {
      this.near = near;
      this.setVisible(near);
    }
    if (!near || kq === this.glowK) return;
    this.glowK = kq;
    for (const g of this.glows) g.img.setVisible(kq > 0).setAlpha(g.a * kq);
  }

  /** 밤 어둠 구멍 (등불·얼음판에 번진 등빛·아치 등·진지 등·게시판) */
  addLights(lit: Lighting): void {
    if (!this.near || !this.art) return;
    for (const [x, y, r, a] of this.art.holes) lit.add(x, y, r, a);
  }

  destroy(): void {
    this.dead = true;
    this.clear();
  }
}
