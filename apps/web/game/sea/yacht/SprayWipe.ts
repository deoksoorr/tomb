import * as Phaser from "phaser";
import type { MapConcept } from "@/lib/mapConcept";
import { SPRAY_WIPE_FRAMES, sprayWipeArt } from "./departArt";
import type { OpenSeaHour } from "./openSeaArt";

// 12/10 물보라 전환 (장면 쪽). 그림은 departArt sprayWipeArt (sprayWipeSet과 같은 k·씨앗: 덮기 11 · 걷기 23).
// 화면 크기 ÷ 카메라 줌 = 1배 격자로 굽고(넓이 640 넘으면 줄여 구움) 화면 고정 이미지 하나를 화면 가득 늘려 그려요 (도트는 nearest라 또렷).
// 굽기는 play() 뒤 update마다 한 장씩 미리 (폰 끊김 줄이기) — 덮기 시작 때 아직이면 그 장까지 바로 구워요.
// 시간표 times = [덮기 시작, 다 덮임, 걷기 시작, 다 걷힘] (초, play 시각부터 — DEPART_CUES.spray 등). 다 덮임 순간 onCovered 한 번 (그때 맵을 바꿔요).
// 움직임 줄이기면 그림 없이 거품색 판을 옅게 → 진하게 → 옅게.

/** 그리기 순서 (라벨·말풍선 위, 맵 이름 카드 MAP_CARD_DEPTH 바로 아래) */
export const SPRAY_WIPE_DEPTH = 1_200_000;
/** 굽는 격자 긴 변 상한 (넘으면 줄여 굽고 크게 늘려요) */
const MAX_BAKE = 640;
/** 덮기 n장 + 걷기 n-1장 (걷기 마지막은 빈 장이라 안 구워요) */
const N = SPRAY_WIPE_FRAMES;
const BAKES = N * 2 - 1;

/** 움직임 줄이기용 거품색 (sprayPal foam[0]) */
const FOAM: Record<OpenSeaHour, number> = {
  day: 0xf4fcff,
  dusk: 0xfff0e6,
  night: 0xbccee8,
};

const ease = (t: number) => t * t * (3 - 2 * t);

/** 지금 보일 장: 덮기 i · 걷기 i · 없음. covered = 다 덮인 때를 지났는지 · done = 다 걷힘 */
export function sprayWipePhase(
  t: number,
  times: readonly [number, number, number, number],
): { frame: number; covered: boolean; done: boolean } {
  const [a, b, c, d] = times;
  if (t >= d) return { frame: -1, covered: true, done: true };
  if (t < a) return { frame: -1, covered: false, done: false };
  const idx = (t0: number, t1: number) =>
    Math.min(N - 1, Math.floor(((t - t0) / Math.max(1e-3, t1 - t0)) * N));
  if (t < b) return { frame: idx(a, b), covered: false, done: false };
  if (t < c) return { frame: N - 1, covered: true, done: false };
  const k = idx(c, d);
  return { frame: k >= N - 1 ? -1 : N + k, covered: true, done: false };
}

/** 장 번호(0..BAKES-1)의 k·씨앗 — sprayWipeSet과 같아요 */
const frameK = (i: number) =>
  i < N
    ? { k: ease((i + 1) / N), seed: 11 }
    : { k: 1 - ease((i - N + 1) / N), seed: 23 };

let seq = 0;

export class SprayWipe {
  private readonly id = ++seq;
  private readonly reduced: boolean;
  private img: Phaser.GameObjects.Image | null = null;
  private veil: Phaser.GameObjects.Rectangle | null = null;
  private run: {
    at: number;
    times: readonly [number, number, number, number];
    w: number;
    h: number;
    hour: OpenSeaHour;
    concept: MapConcept;
    onCovered?: () => void;
    fired: boolean;
    baked: number;
    keys: string[];
  } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    opts: { reduced?: boolean } = {},
  ) {
    this.reduced = !!opts.reduced;
  }

  /**
   * 전환 시작 (시각 = scene.time.now). zoom = 이 배율 화면 크기로 구워요 (출항처럼 덮기 전에 카메라가 멀어지면 그 배율 — 없으면 지금 줌).
   * 이미 돌던 전환은 버려요 (그쪽 onCovered는 안 불러요).
   */
  play(
    times: readonly [number, number, number, number],
    opts: {
      hour?: OpenSeaHour;
      concept?: MapConcept;
      zoom?: number;
      onCovered?: () => void;
    } = {},
  ): void {
    this.free();
    const cam = this.scene.cameras.main;
    const z = opts.zoom ?? cam.zoom ?? 1;
    const w1 = Math.ceil(cam.width / z) + 2;
    const h1 = Math.ceil(cam.height / z) + 2;
    const f = Math.max(1, Math.max(w1, h1) / MAX_BAKE);
    this.run = {
      at: this.scene.time.now,
      times,
      w: Math.max(8, Math.ceil(w1 / f)),
      h: Math.max(8, Math.ceil(h1 / f)),
      hour: opts.hour ?? "day",
      concept: opts.concept ?? "default",
      onCovered: opts.onCovered,
      fired: false,
      baked: 0,
      keys: [],
    };
  }

  get active(): boolean {
    return this.run !== null;
  }

  /** 12/11 돌던 전환을 그만둬요 (onCovered는 안 불러요 — 서버가 출항·귀항을 안 받아 줘 되돌릴 때) */
  stop(): void {
    this.free();
  }

  private bakeNext(): void {
    const r = this.run;
    if (!r || r.baked >= BAKES) return;
    const { k, seed } = frameK(r.baked);
    const key = `spraywipe~${this.id}~${r.at}~${r.baked}`;
    if (!this.scene.textures.exists(key))
      this.scene.textures.addCanvas(
        key,
        sprayWipeArt(r.w, r.h, k, {
          hour: r.hour,
          concept: r.concept,
          seed,
        }).toCanvas(),
      );
    r.keys.push(key);
    r.baked++;
  }

  update(nowMs: number): void {
    const r = this.run;
    if (!r) return;
    const ph = sprayWipePhase((nowMs - r.at) / 1000, r.times);
    if (ph.covered && !r.fired) {
      r.fired = true;
      r.onCovered?.();
      if (this.run !== r) return; // onCovered 안에서 새 전환을 걸었어요
    }
    if (ph.done) {
      this.free();
      return;
    }
    const cam = this.scene.cameras.main;
    const z = cam.zoom || 1;
    const dw = cam.width / z + 2;
    const dh = cam.height / z + 2;
    if (this.reduced) {
      const [a, b, c, d] = r.times;
      const t = (nowMs - r.at) / 1000;
      const alpha =
        t < a
          ? 0
          : t < b
            ? (t - a) / Math.max(1e-3, b - a)
            : t < c
              ? 1
              : 1 - (t - c) / Math.max(1e-3, d - c);
      const v = (this.veil ??= this.scene.add
        .rectangle(0, 0, 4, 4, FOAM[r.hour])
        .setScrollFactor(0)
        .setDepth(SPRAY_WIPE_DEPTH));
      v.setFillStyle(FOAM[r.hour])
        .setPosition(cam.width / 2, cam.height / 2)
        .setDisplaySize(dw, dh)
        .setAlpha(Math.max(0, Math.min(1, alpha)))
        .setVisible(alpha > 0.001);
      return;
    }
    // 필요한 장까지 바로, 아니면 프레임마다 한 장씩 미리
    if (ph.frame >= r.baked) while (r.baked <= ph.frame) this.bakeNext();
    else this.bakeNext();
    const img = (this.img ??= this.scene.add
      .image(0, 0, "__DEFAULT")
      .setScrollFactor(0)
      .setOrigin(0.5, 0.5)
      .setDepth(SPRAY_WIPE_DEPTH)
      .setVisible(false));
    if (ph.frame < 0) {
      img.setVisible(false);
      return;
    }
    const key = r.keys[ph.frame];
    if (img.texture.key !== key) img.setTexture(key);
    img
      .setPosition(cam.width / 2, cam.height / 2)
      .setDisplaySize(dw, dh)
      .setVisible(true);
  }

  /** 전환을 멈추고 구운 장을 지워요 */
  private free(): void {
    const r = this.run;
    this.run = null;
    // 장면이 먼저 내려갔으면(그림이 이미 지워짐) 손대지 않는다
    if (this.img?.scene) this.img.setVisible(false).setTexture("__DEFAULT");
    if (this.veil?.scene) this.veil.setVisible(false);
    const tex = this.scene.sys?.textures;
    if (r && tex)
      for (const k of r.keys)
        if (tex.exists(k)) tex.remove(k);
  }

  destroy(): void {
    this.free();
    this.img?.destroy();
    this.veil?.destroy();
    this.img = null;
    this.veil = null;
  }
}
