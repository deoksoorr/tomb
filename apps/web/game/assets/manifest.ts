import * as Phaser from "phaser";
import { DIR, STATE_NAMES, type DirId, type StateName } from "@tomb/protocol";
import { AV_ACT_ANIM, AV_ANIM, AV_COLS, AV_H, AV_W, avatarColorKey, bodyOf, buildAvatarSheet, lookKey, type AvatarActAnim } from "../sprites/avatar";
import * as fx from "../sprites/fx";
import { AvatarTexLedger } from "./avatarTexLedger";
import { SHAPE_SIZE, shapeVariants, type GraveShape } from "../graveShape";
import { flowersCanvas, graveCanvas, graveTexKey, mineFlagCanvas, plotCanvas, upMarkerCanvas } from "../sprites/graves";
import * as props from "../sprites/props";
import { WORLD_PROP_ART, WORLD_PROP_SHEETS } from "../sprites/worldProps";
import { GY_ART, GY_SHEETS } from "../sprites/graveyardProps";
import * as art from "../sprites/extras";
import { padTexCanvas, villageTexPad } from "../sprites/villagePad";

// 텍스처 키 → 생성기. 지금은 전부 코드로 그린 플레이스홀더 픽셀아트이고,
// 나중에 CC0 스프라이트시트로 바꾸려면 해당 항목을 { kind: "file", url, frameW?, frameH? } 로 바꾸면 된다
// (BootScene이 file 항목은 preload, procedural 항목은 캔버스로 생성한다. 출처는 CREDITS.md에 기록).

export type Built = { canvas: HTMLCanvasElement; frameW?: number; frameH?: number; linear?: boolean };
export type TextureSource =
  | { kind: "procedural"; build: () => Built }
  | { kind: "file"; url: string; frameW?: number; frameH?: number; linear?: boolean };

export const TEX = {
  pixel: "fx-pixel",
  glow: "fx-glow",
  firefly: "fx-firefly",
  dust: "fx-dust",
  shadow: "fx-shadow",
  petal: "fx-petal",
  dirt: "fx-dirt",
  spark: "fx-spark",
  bubble: "fx-bubble",
  candle: "fx-candle",
  wisp: "fx-wisp",
  flowerIcon: "fx-flower-icon",
  splash: "fx-splash",
  vignette: "fx-vignette",
  /** 안개·구름 그림자 조각 (흰색 128×128 네 프레임, 쓰는 쪽에서 tint) */
  puff: "fx-puff",
  rainNear: "fx-rain-near",
  rainMid: "fx-rain-mid",
  rainFar: "fx-rain-far",
  snowNear: "fx-snow-near",
  snowMid: "fx-snow-mid",
  snowFar: "fx-snow-far",
  shimmer: "fx-shimmer",
  tree0: "prop-tree-0",
  tree1: "prop-tree-1",
  dead0: "prop-dead-0",
  dead1: "prop-dead-1",
  lantern: "prop-lantern",
  bench2: "prop-bench-2",
  bench3: "prop-bench-3",
  bench4: "prop-bench-4",
  bench2Up: "prop-bench-2-up",
  bench3Up: "prop-bench-3-up",
  bench4Up: "prop-bench-4-up",
  chairDown: "prop-chair-down",
  chairLeft: "prop-chair-left",
  chairRight: "prop-chair-right",
  table: "prop-table",
  altar: "prop-altar",
  gate: "prop-gate",
  wallFace: "prop-wall-face",
  plot: "grave-plot",
  upMarker: "grave-up",
  dot: "fx-dot",
  petalPink: "fx-petal-pink",
  wreath: "decor-wreath",
  ribbon: "decor-ribbon",
  miniLantern: "decor-lantern",
  ghostCat: "decor-ghostcat",
  rainbow: "decor-rainbow",
  butterfly: "decor-butterfly",
  snowman: "decor-snowman",
  flowerpot: "decor-flowerpot",
  shopHut: "shop-hut",
  shopFloor: "shop-floor",
  shopWall: "shop-wall",
  shopShelf0: "shop-shelf-0",
  shopShelf1: "shop-shelf-1",
  shopShelf2: "shop-shelf-2",
  shopCounter: "shop-counter",
  shopKeeper: "shop-keeper",
  shopDoor: "shop-door",
  mineFlag: "grave-mine-flag",
  // 아바타 꾸미기 연출 (AvatarView)
  avPetGhost: "av-pet-ghost",
  avFootFlower: "av-foot-flower",
  avRipple: "av-ripple",
  avBubble: "av-bubble",
} as const;

export function flowersKey(n: number): string {
  return `flowers-${Math.max(1, Math.min(8, n))}`;
}

const proc = (build: () => HTMLCanvasElement, opts: Omit<Built, "canvas"> = {}): TextureSource => ({
  kind: "procedural",
  build: () => ({ canvas: build(), ...opts }),
});

function buildManifest(): Record<string, TextureSource> {
  const m: Record<string, TextureSource> = {
    [TEX.pixel]: proc(fx.pixel),
    [TEX.glow]: proc(fx.glow, { linear: true }),
    [TEX.firefly]: proc(fx.firefly),
    [TEX.dust]: proc(fx.dust),
    [TEX.shadow]: proc(fx.groundShadow),
    [TEX.petal]: proc(fx.petal),
    [TEX.dirt]: proc(fx.dirtBit),
    [TEX.spark]: proc(fx.spark),
    [TEX.bubble]: proc(fx.bubble),
    [TEX.candle]: proc(fx.candle, { frameW: 3, frameH: 8 }),
    [TEX.wisp]: proc(fx.wisp, { frameW: 8, frameH: 10 }),
    [TEX.flowerIcon]: proc(fx.flowerIcon),
    [TEX.splash]: proc(fx.splash),
    [TEX.vignette]: proc(fx.vignette, { linear: true }),
    [TEX.puff]: proc(() => fx.puff(128, 4), { linear: true, frameW: 128, frameH: 128 }),
    // 비·눈 타일은 256×256 (예전 64): 한 화면에 같은 무늬가 거의 두 번 안 나오고, 타일 안에서도 몰림이 고르지 않다
    [TEX.rainNear]: proc(() => fx.rain({ size: 256, count: 350, seed: 3, len: [5, 11], alpha: [0.35, 0.85] })),
    [TEX.rainMid]: proc(() => fx.rain({ size: 256, count: 120, seed: 21, len: [4, 9], alpha: [0.35, 0.8] })),
    [TEX.rainFar]: proc(() => fx.rain({ size: 256, count: 210, seed: 9, len: [3, 7], alpha: [0.4, 0.85] })),
    [TEX.snowNear]: proc(() => fx.snow({ size: 256, count: 170, seed: 4, big: 0.35, cross: 0.12 })),
    [TEX.snowMid]: proc(() => fx.snow({ size: 256, count: 230, seed: 17, big: 0.25, cross: 0 })),
    [TEX.snowFar]: proc(() => fx.snow({ size: 256, count: 380, seed: 8, big: 0.1, cross: 0 })),
    [TEX.shimmer]: proc(fx.shimmer),
    [TEX.tree0]: proc(() => props.tree(0)),
    [TEX.tree1]: proc(() => props.tree(1)),
    [TEX.dead0]: proc(() => props.deadTree(0)),
    [TEX.dead1]: proc(() => props.deadTree(1)),
    [TEX.lantern]: proc(props.lantern),
    [TEX.bench2]: proc(() => props.bench(40)),
    [TEX.bench3]: proc(() => props.bench(56)),
    [TEX.bench4]: proc(() => props.bench(72)),
    [TEX.bench2Up]: proc(() => props.benchUp(40)),
    [TEX.bench3Up]: proc(() => props.benchUp(56)),
    [TEX.bench4Up]: proc(() => props.benchUp(72)),
    [TEX.chairDown]: proc(() => props.chair("down")),
    [TEX.chairLeft]: proc(() => props.chair("left")),
    [TEX.chairRight]: proc(() => props.chair("right")),
    [TEX.table]: proc(props.table),
    [TEX.altar]: proc(props.altar),
    [TEX.gate]: proc(props.gate),
    [TEX.wallFace]: proc(props.wallFaceTile),
    [TEX.plot]: proc(plotCanvas),
    [TEX.upMarker]: proc(upMarkerCanvas),
    [TEX.dot]: proc(() => {
      const c = document.createElement("canvas");
      c.width = c.height = 2;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 2, 2);
      return c;
    }),
    [TEX.petalPink]: proc(art.petalPink),
    [TEX.wreath]: proc(art.wreath),
    [TEX.ribbon]: proc(art.ribbon),
    [TEX.miniLantern]: proc(art.miniLantern),
    [TEX.ghostCat]: proc(art.ghostCat, { frameW: 12, frameH: 8 }),
    [TEX.rainbow]: proc(art.rainbow),
    [TEX.butterfly]: proc(art.butterfly, { frameW: 7, frameH: 5 }),
    [TEX.snowman]: proc(art.snowman),
    [TEX.flowerpot]: proc(art.flowerpot),
    [TEX.shopHut]: proc(art.shopHut),
    [TEX.shopFloor]: proc(art.shopFloor),
    [TEX.shopWall]: proc(art.shopWall),
    [TEX.shopShelf0]: proc(() => art.shopShelf(1)),
    [TEX.shopShelf1]: proc(() => art.shopShelf(2)),
    [TEX.shopShelf2]: proc(() => art.shopShelf(3)),
    [TEX.shopCounter]: proc(art.shopCounter),
    [TEX.shopKeeper]: proc(art.shopKeeper, { frameW: 16, frameH: 22 }),
    [TEX.shopDoor]: proc(art.shopDoor),
    [TEX.mineFlag]: proc(mineFlagCanvas),
    [TEX.avPetGhost]: proc(fx.petGhost),
    [TEX.avFootFlower]: proc(fx.footFlower, { frameW: 5, frameH: 5 }),
    [TEX.avRipple]: proc(fx.ripple),
    [TEX.avBubble]: proc(fx.avBubble),
  };
  // v3 월드 소품·특별한 장소 (sprites/worldProps.ts)
  for (const [key, build] of Object.entries(WORLD_PROP_ART)) m[key] = proc(build);
  for (const [key, sh] of Object.entries(WORLD_PROP_SHEETS)) m[key] = proc(sh.build, { frameW: sh.frameW, frameH: sh.frameH });
  // F1 묘지 마을 소품 (sprites/graveyardProps.ts)
  for (const [key, build] of Object.entries(GY_ART)) m[key] = proc(build);
  for (const [key, sh] of Object.entries(GY_SHEETS)) m[key] = proc(sh.build, { frameW: sh.frameW, frameH: sh.frameH });
  for (const shape of Object.keys(SHAPE_SIZE) as GraveShape[])
    for (let v = 0; v < shapeVariants(shape); v++) m[graveTexKey(shape, v)] = proc(() => graveCanvas(shape, v));
  for (let n = 1; n <= 8; n++) m[flowersKey(n)] = proc(() => flowersCanvas(n));
  return m;
}

/** 여백 두르기 전 그림 (시험용 — 맵은 MANIFEST) */
export const MANIFEST_RAW: Readonly<Record<string, TextureSource>> = buildManifest();
/**
 * 11/26 마을 소품 텍스처는 둘레에 빈 칸을 두르고 끝에 닿은 칠은 윤곽으로 닫는다 (sprites/villagePad — 캔버스 끝 잘림).
 * 그림 함수는 그대로라 아이콘·다른 장면은 같은 그림, 맵 자리는 원점 기준으로 픽셀 그대로
 */
export const MANIFEST: Readonly<Record<string, TextureSource>> = Object.fromEntries(
  Object.entries(MANIFEST_RAW).map(([key, src]) => {
    const pad = villageTexPad(key);
    if (!pad || src.kind !== "procedural") return [key, src];
    return [key, { kind: "procedural", build: () => { const b = src.build(); return { ...b, ...padTexCanvas(b.canvas, pad, b.frameW, b.frameH) }; } } satisfies TextureSource];
  }),
);

/** 캔버스를 텍스처로 등록 (프레임 크기가 있으면 0..n 번호 프레임을 만든다) */
export function addCanvasTexture(scene: Phaser.Scene, key: string, b: Built): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.addCanvas(key, b.canvas);
  if (!tex) return;
  if (b.frameW && b.frameH) {
    const cols = Math.floor(b.canvas.width / b.frameW);
    const rows = Math.floor(b.canvas.height / b.frameH);
    for (let i = 0; i < cols * rows; i++) tex.add(i, 0, (i % cols) * b.frameW, Math.floor(i / cols) * b.frameH, b.frameW, b.frameH);
  }
  if (b.linear) tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

/** BootScene.preload: 파일 항목만 로드 */
export function preloadFiles(scene: Phaser.Scene): void {
  for (const [key, src] of Object.entries(MANIFEST)) {
    if (src.kind !== "file") continue;
    if (src.frameW && src.frameH) scene.load.spritesheet(key, src.url, { frameWidth: src.frameW, frameHeight: src.frameH });
    else scene.load.image(key, src.url);
  }
}

/** BootScene.create: 코드 생성 항목을 모두 만든다. 항목별 소요 시간(ms)을 돌려준다 (?debug=1 측정용) */
export function installProcedural(scene: Phaser.Scene): Record<string, number> {
  const timing: Record<string, number> = {};
  for (const [key, src] of Object.entries(MANIFEST)) {
    const t0 = performance.now();
    if (src.kind === "procedural") addCanvasTexture(scene, key, src.build());
    else if (src.linear && scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    timing[key] = performance.now() - t0;
  }
  return timing;
}

// ── 아바타: 색마다 시트를 하나씩 (처음 보는 색일 때 생성) ──

const DIR_IDS: readonly DirId[] = [DIR.down, DIR.left, DIR.right, DIR.up];

/** 색 + (시트에 그려지는) 꾸미기 + 몸 조합마다 시트 하나 */
export function avatarKey(color: string, look: readonly string[] = [], body: string = "hood"): string {
  const b = bodyOf(body);
  // 46번: 색 표기(염색 포함) 전체로 구분한다 — 기본색만 보면 염색한 아바타끼리 낡은 시트를 같이 쓴다
  const base = `avatar-${avatarColorKey(color)}${b === "hood" ? "" : `@${b}`}`;
  const k = lookKey(look);
  return k ? `${base}~${k}` : base;
}

/** 한 번 하는 동작(손 흔들기·환호) 애니메이션 키 */
export function avatarActAnimKey(texKey: string, act: AvatarActAnim, dir: DirId): string {
  return `${texKey}:act-${act}:${dir}`;
}

export function avatarAnimKey(texKey: string, state: StateName, dir: DirId): string {
  return `${texKey}:${state}:${dir}`;
}

// 11/22 아바타 시트 원장 (게임마다 하나 — 장면끼리 텍스처 매니저를 같이 쓴다). 안 쓰는 옛 시트·거기서 만든 그림을 지운다 (avatarTexLedger.ts)
const ledgers = new WeakMap<Phaser.Game, AvatarTexLedger>();

export function avatarTexLedger(game: Phaser.Game): AvatarTexLedger {
  return ledgerOf(ledgers, game);
}

// 11/22 염색한 날개 텍스처 원장 (날개 × 색마다 하나 — cfx-<그림>~<색>). 아바타 시트와 칸 수(IDLE_KEEP)를 나눠 쓰지 않게 따로 둔다
const fxLedgers = new WeakMap<Phaser.Game, AvatarTexLedger>();

export function fxTexLedger(game: Phaser.Game): AvatarTexLedger {
  return ledgerOf(fxLedgers, game);
}

function ledgerOf(map: WeakMap<Phaser.Game, AvatarTexLedger>, game: Phaser.Game): AvatarTexLedger {
  let l = map.get(game);
  if (!l) {
    l = new AvatarTexLedger({
      textures: { exists: (k) => game.textures.exists(k), remove: (k) => game.textures.remove(k), getTextureKeys: () => game.textures.getTextureKeys() },
      anims: { keys: () => (game.anims as unknown as { anims: { keys(): string[] } }).anims.keys(), remove: (k) => game.anims.remove(k) },
      displayLists: () => game.scene.scenes.map((sc) => sc.sys.displayList?.list ?? []),
      alive: () => !(game as unknown as { pendingDestroy?: boolean }).pendingDestroy && !!game.textures,
    });
    map.set(game, l);
  }
  return l;
}

/** 아바타 텍스처와 애니메이션을 준비하고 텍스처 키를 돌려준다 */
export function ensureAvatarTexture(scene: Phaser.Scene, color: string, look: readonly string[] = [], body: string = "hood"): string {
  const key = avatarKey(color, look, body);
  if (!scene.textures.exists(key)) {
    addCanvasTexture(scene, key, { canvas: buildAvatarSheet(color, look, body), frameW: AV_W, frameH: AV_H });
  }
  registerAvatarAnims(scene, key);
  return key;
}

/** 아바타 시트 키 하나의 상태·동작 애니메이션 (없을 때만 만든다 — 12/1 요리 몸 색 변형 시트도 같은 배치라 같이 쓴다) */
export function registerAvatarAnims(scene: Phaser.Scene, key: string): void {
  if (!scene.anims.exists(avatarAnimKey(key, "idle", DIR.down))) {
    for (const dir of DIR_IDS) {
      for (const state of STATE_NAMES) {
        const a = AV_ANIM[state];
        const start = dir * AV_COLS + a.col;
        scene.anims.create({
          key: avatarAnimKey(key, state, dir),
          frames: Array.from({ length: a.frames }, (_, i) => ({ key, frame: start + i })),
          frameRate: a.fps,
          repeat: a.frames > 1 ? -1 : 0,
        });
      }
      for (const act of Object.keys(AV_ACT_ANIM) as AvatarActAnim[]) {
        const a = AV_ACT_ANIM[act];
        const start = dir * AV_COLS + a.col;
        scene.anims.create({
          key: avatarActAnimKey(key, act, dir),
          frames: Array.from({ length: a.frames }, (_, i) => ({ key, frame: start + i })),
          frameRate: a.fps,
          repeat: -1,
        });
      }
    }
  }
}

/** 특정 상태의 첫 프레임 번호 (꽃 놓기 같은 짧은 몸짓에 쓴다) */
export function avatarFrame(state: StateName, dir: DirId, i = 0): number {
  return dir * AV_COLS + AV_ANIM[state].col + i;
}
