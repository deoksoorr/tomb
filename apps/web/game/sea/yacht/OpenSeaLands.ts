import * as Phaser from "phaser";
import { OPEN_SEA_LANDS, type OpenSeaLandId } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { DEPTH } from "../../config";
import { addCanvasTexture, TEX } from "../../assets/manifest";
import type { Grid } from "../../sprites/pixel";
import { gullArt, GULL_H, GULL_W } from "../seaArt";
import { clampEdges, SEA_DEPTH } from "../SeaMap";
import type { OpenSeaHour } from "./openSeaArt";
import { beamArt } from "./openSeaDecorArt";
import { FALL_FRAMES, LAND_CHUNK, SPLASH_FRAMES, SPLASH_H, SPLASH_W, fallFlowArt, landChunkArt, landChunkList, landFx, splashArt, type LandFx } from "./openSeaLandArt";

// 12/10 먼바다 큰 땅 (운영자 「먼바다에 섬 크게, 육지 같아 보이는 것도 넣어 줘 … 해안 절벽 같은 것 좀 보이게」 — 시안 ~/Desktop/목요일작업/먼바다큰섬_1210).
// 해안선·막는 판정은 protocol openSeaLand (서버 같이), 그림은 openSeaLandArt (조각 128px).
// 폰 성능: 화면 둘레 조각만 한 프레임에 시간 예산(BAKE_MS)만큼 굽고, 화면에서 멀어진 조각은 텍스처째 지운다 (CAP 넘으면 먼 것부터).
// 움직이는 것: 폭포 물줄기(겨울엔 얼어서 멈춤) · 절벽 발치 부서지는 파도 · 둥지 위 맴도는 갈매기(낮·노을) · 불빛(노을·밤 — 등대 빛줄기 · 성채 횃불 · 봉수대 불 · 창 · 크리스마스 전구).

const D = {
  land: SEA_DEPTH.deck - 51,
  fall: SEA_DEPTH.deck - 50.5,
  splash: SEA_DEPTH.deck - 50.4,
  gull: DEPTH.lights - 300,
  beam: DEPTH.lights - 25,
  glow: DEPTH.lights - 20,
} as const;
/** 한 프레임에 조각 굽는 데 쓰는 시간 (ms) — 넘으면 다음 프레임 */
const BAKE_MS = 5;
/** 화면 둘레로 미리 굽는 너비 (px) */
const AHEAD = 160;
/** 조각을 들고 있는 최대 수 (128² × 4B = 64KB — 120개 ≈ 8MB) */
const CAP = 120;

type Chunk = { id: OpenSeaLandId; cx: number; cy: number; key: string; img: Phaser.GameObjects.Image | null; empty: boolean; used: number };

export class OpenSeaLands {
  private readonly s: Phaser.Scene;
  private snow = "";
  private hour: OpenSeaHour = "day";
  private concept: MapConcept = "default";
  private chunks = new Map<string, Chunk>();
  private fx: { id: OpenSeaLandId; f: LandFx }[] = [];
  private falls: Phaser.GameObjects.Sprite[] = [];
  private splash: Phaser.GameObjects.Sprite[] = [];
  private gulls: Phaser.GameObjects.Sprite[] = [];
  private glows: { img: Phaser.GameObjects.Image; x: number; y: number; k: string; ph: number }[] = [];
  private beams: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  private frame = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {
    this.s = scene;
  }

  private tex(key: string, make: () => Grid, frames?: { w: number; h: number }): string {
    if (!this.s.textures.exists(key)) addCanvasTexture(this.s, key, { canvas: make().toCanvas(), ...(frames ? { frameW: frames.w, frameH: frames.h } : {}) });
    return key;
  }

  /** 때·판 (판이 바뀌면 눈 덮인 그림으로 다시 굽는다) */
  setLook(hour: OpenSeaHour, concept: MapConcept): void {
    const snow = concept === "default" ? "d" : concept;
    if (snow !== this.snow) {
      this.dropChunks();
      this.dropFx();
      this.snow = snow;
      this.concept = concept;
      this.fx = OPEN_SEA_LANDS.map((l) => ({ id: l.id, f: landFx(l.id, concept) }));
      this.hour = hour;
      this.makeLights();
    } else if (hour !== this.hour) {
      this.hour = hour;
      this.dropLights();
      this.makeLights();
    }
  }

  private makeLights(): void {
    if (this.hour === "day") return;
    const s = this.s;
    for (const { f } of this.fx) {
      for (const L of f.lights) {
        const tint = L.k === "bulb" ? L.c : L.k === "window" ? 0xffd890 : L.k === "fire" ? 0xffa040 : 0xffb050;
        const img = s.add.image(L.x, L.y, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow).setTint(tint).setVisible(false);
        this.glows.push({ img, x: L.x, y: L.y, k: L.k, ph: (L.x * 7.3 + L.y) % 6.28 });
      }
      if (f.lamp) {
        const img = s.add
          .image(f.lamp.x, f.lamp.y, this.tex("osl-beam", () => beamArt(320, 30)))
          .setOrigin(0, 0.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(D.beam)
          .setVisible(false);
        const glow = s.add.image(f.lamp.x, f.lamp.y, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow).setTint(0xffe2a0).setVisible(false);
        this.beams.push({ img, glow, x: f.lamp.x, y: f.lamp.y });
      }
    }
  }

  private dropLights(): void {
    for (const g of this.glows) g.img.destroy();
    this.glows = [];
    for (const b of this.beams) {
      b.img.destroy();
      b.glow.destroy();
    }
    this.beams = [];
  }

  private dropFx(): void {
    this.dropLights();
    for (const o of [...this.falls, ...this.splash, ...this.gulls]) o.destroy();
    this.falls = [];
    this.splash = [];
    this.gulls = [];
  }

  private dropChunks(): void {
    for (const c of this.chunks.values()) this.dropChunk(c);
    this.chunks.clear();
  }

  private dropChunk(c: Chunk): void {
    c.img?.destroy();
    c.img = null;
    if (this.s.textures.exists(c.key)) this.s.textures.remove(c.key);
  }

  /** 조각 굽기·켜고 끄기 · 움직이는 것 (매 프레임) */
  update(v: Phaser.Geom.Rectangle, t: number): void {
    this.frame++;
    const C = LAND_CHUNK;
    const want: Chunk[] = [];
    const vx0 = v.x - AHEAD;
    const vx1 = v.right + AHEAD;
    const vy0 = v.y - AHEAD;
    const vy1 = v.bottom + AHEAD;
    for (const l of OPEN_SEA_LANDS) {
      // 땅 상자 밖이면 건너뜀 (조각 목록 훑기도 아낌)
      if (l.box.x - 80 > vx1 || l.box.x + l.box.w + 80 < vx0 || l.box.y - 80 > vy1 || l.box.y + l.box.h + 80 < vy0) continue;
      for (const [cx, cy] of landChunkList(l.id)) {
        if ((cx + 1) * C < vx0 || cx * C > vx1 || (cy + 1) * C < vy0 || cy * C > vy1) continue;
        const k = `${l.id}:${cx}:${cy}`;
        let c = this.chunks.get(k);
        if (!c) {
          c = { id: l.id, cx, cy, key: `osl-${l.id}-${cx}-${cy}-${this.snow}`, img: null, empty: false, used: 0 };
          this.chunks.set(k, c);
        }
        c.used = this.frame;
        want.push(c);
      }
    }
    // 굽기: 화면 가운데에 가까운 것부터, 시간 예산 안에서 (화면 안 조각이 비었으면 적어도 하나)
    const mx = v.centerX;
    const my = v.centerY;
    const todo = want.filter((c) => !c.img && !c.empty).sort((a, b) => Math.hypot((a.cx + 0.5) * C - mx, (a.cy + 0.5) * C - my) - Math.hypot((b.cx + 0.5) * C - mx, (b.cy + 0.5) * C - my));
    const t0 = performance.now();
    for (const c of todo) {
      if (performance.now() - t0 > BAKE_MS) break;
      const g = landChunkArt(c.id, c.cx, c.cy, this.concept);
      if (!g) {
        c.empty = true;
        continue;
      }
      if (!this.s.textures.exists(c.key)) {
        addCanvasTexture(this.s, c.key, { canvas: g.toCanvas() });
        // 12/11 조각은 128px(2의 거듭제곱)이라 Phaser가 REPEAT로 올린다 → 소수 줌에서 경계 픽셀이 반대쪽 끝(물·다른 땅)을 집어
        // 섬 위로 1px 줄이 갈라져 보인다 (바닷가 바닥 덩어리와 같은 일). 바닥처럼 가장자리를 붙잡는다
        clampEdges(this.s, c.key);
      }
      c.img = this.s.add.image(c.cx * C, c.cy * C, c.key).setOrigin(0, 0).setDepth(D.land);
    }
    // 켜고 끄기 (화면 + 32) · 멀어진 조각은 지움
    for (const c of this.chunks.values()) {
      if (!c.img) continue;
      const on = (c.cx + 1) * C > v.x - 32 && c.cx * C < v.right + 32 && (c.cy + 1) * C > v.y - 32 && c.cy * C < v.bottom + 32;
      c.img.setVisible(on);
    }
    if (this.chunks.size > CAP) {
      const old = [...this.chunks.entries()].filter(([, c]) => c.used !== this.frame).sort((a, b) => a[1].used - b[1].used);
      for (const [k, c] of old.slice(0, this.chunks.size - CAP)) {
        this.dropChunk(c);
        this.chunks.delete(k);
      }
    }
    this.drawFalls(v, t);
    this.drawSplash(v, t);
    this.drawGulls(v, t);
    this.drawLights(v, t);
  }

  private drawFalls(v: Phaser.Geom.Rectangle, t: number): void {
    let n = 0;
    if (this.snow === "d")
      for (const { f } of this.fx)
        for (const q of f.falls) {
          if (q.x + 10 < v.x || q.x - 10 > v.right || q.y1 < v.y || q.y0 > v.bottom) continue;
          const h = q.y1 - q.y0;
          const key = this.tex(`osl-fall-${q.w}-${h}`, () => fallFlowArt(q.w, h), { w: q.w, h });
          let o = this.falls[n];
          if (!o) {
            o = this.s.add.sprite(0, 0, key, 0).setOrigin(0, 0).setDepth(D.fall);
            this.falls.push(o);
          }
          const fr = this.reduced ? 0 : Math.floor(t * 8) % FALL_FRAMES;
          o.setTexture(key, fr)
            .setPosition(Math.round(q.x - Math.floor(q.w / 2)), Math.round(q.y0))
            .setVisible(true);
          n++;
        }
    for (let i = n; i < this.falls.length; i++) this.falls[i].setVisible(false);
  }

  /** 절벽 발치 부서지는 파도 (자리마다 2.6초에 한 번쯤 — 서로 어긋나게) */
  private drawSplash(v: Phaser.Geom.Rectangle, t: number): void {
    let n = 0;
    if (!this.reduced) {
      const key = this.tex("osl-splash", () => splashArt(), { w: SPLASH_W, h: SPLASH_H });
      for (const { f } of this.fx)
        for (const [i, q] of f.splash.entries()) {
          if (!q.big || q.x < v.x - 20 || q.x > v.right + 20 || q.y < v.y - 10 || q.y > v.bottom + 20) continue;
          const per = 2.6 + (i % 5) * 0.35;
          const ph = (t + i * 1.37) % per;
          const fr = Math.floor(ph / 0.16);
          if (fr >= SPLASH_FRAMES) continue;
          let o = this.splash[n];
          if (!o) {
            o = this.s.add.sprite(0, 0, key, 0).setOrigin(0.5, 1).setDepth(D.splash);
            this.splash.push(o);
          }
          o.setFrame(fr).setPosition(Math.round(q.x), Math.round(q.y + 2)).setVisible(true);
          n++;
        }
    }
    for (let i = n; i < this.splash.length; i++) this.splash[i].setVisible(false);
  }

  /** 둥지 무리 위를 맴도는 갈매기 셋 (낮·노을) */
  private drawGulls(v: Phaser.Geom.Rectangle, t: number): void {
    let n = 0;
    if (this.hour !== "night" && !this.reduced) {
      const key = this.tex("os-gull", () => gullArt().grid, { w: GULL_W, h: GULL_H });
      for (const { f } of this.fx)
        for (const [gi, q] of f.gulls.entries()) {
          if (q.x < v.x - 80 || q.x > v.right + 80 || q.y < v.y - 60 || q.y > v.bottom + 60) continue;
          for (let i = 0; i < 3; i++) {
            let o = this.gulls[n];
            if (!o) {
              o = this.s.add.sprite(0, 0, key, 0).setOrigin(0.5, 1).setDepth(D.gull);
              this.gulls.push(o);
            }
            const a = t * (0.5 + i * 0.07) + i * 2.1 + gi;
            o.setFrame(Math.floor(t * 6 + i) % 3)
              .setFlipX(Math.sin(a) < 0)
              .setPosition(Math.round(q.x + Math.cos(a) * (40 + i * 8)), Math.round(q.y + Math.sin(a) * (12 + i * 3) - i * 6))
              .setVisible(true);
            n++;
          }
        }
    }
    for (let i = n; i < this.gulls.length; i++) this.gulls[i].setVisible(false);
  }

  private drawLights(v: Phaser.Geom.Rectangle, t: number): void {
    const night = this.hour === "night";
    for (const g of this.glows) {
      const on = g.x > v.x - 60 && g.x < v.right + 60 && g.y > v.y - 60 && g.y < v.bottom + 60;
      g.img.setVisible(on);
      if (!on) continue;
      const flick = this.reduced ? 1 : g.k === "torch" || g.k === "fire" ? 0.82 + 0.18 * Math.sin(t * 9 + g.ph) * Math.sin(t * 5.3 + g.ph * 2) : g.k === "bulb" ? (Math.sin(t * 2.6 + g.ph) > -0.3 ? 1 : 0.4) : 1;
      const base = g.k === "bulb" ? 0.09 : g.k === "window" ? 0.16 : g.k === "fire" ? 0.42 : 0.26;
      g.img.setScale(base * (0.9 + 0.1 * flick)).setAlpha((night ? 0.9 : 0.55) * flick);
    }
    for (const b of this.beams) {
      const on = b.x > v.x - 340 && b.x < v.right + 340 && b.y > v.y - 120 && b.y < v.bottom + 220;
      b.glow.setVisible(on);
      if (!on) {
        b.img.setVisible(false);
        continue;
      }
      // 등대 빛줄기가 돈다 (비스듬히 본 바다라 좌우로 짧아졌다 길어짐) — 앞을 지날 때 번쩍
      const a = this.reduced ? 0.6 : t * 0.8;
      const c = Math.cos(a);
      const flash = Math.max(0, Math.sin(a)) ** 6;
      b.glow.setAlpha((night ? 0.9 : 0.6) + flash * 0.1).setScale(0.62 * (1 + flash * 0.5));
      b.img
        .setVisible(Math.abs(c) > 0.08)
        .setScale(Math.abs(c), 1)
        .setFlipX(c < 0)
        .setOrigin(c < 0 ? 1 : 0, 0.5)
        .setPosition(Math.round(b.x), Math.round(b.y))
        .setAlpha((night ? 0.8 : 0.45) * (0.6 + 0.4 * Math.abs(c)));
    }
  }

  destroy(): void {
    this.dropChunks();
    this.dropFx();
  }
}

/** 출항 중 미리 준비 (해안선 거리·나무 자리·움직이는 것 자리 — 땅 하나씩, 맵이 바뀌는 순간 멈칫하지 않게) */
export const OPEN_SEA_LAND_WARM: readonly (() => void)[] = OPEN_SEA_LANDS.map((l) => () => {
  landChunkList(l.id);
  landFx(l.id, "default");
});
