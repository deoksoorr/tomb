import * as Phaser from "phaser";
import type { ArenaLike } from "../../chairman/arena";
import { CHUNK_H, depthY, DIVE_W, DV_TEX, ensureDiveTextures, ensureWallChunk, LIGHT_SCALE, LIGHT_TEX, rockDark, SURF_Y, wallEdge, wallTexX, waterColor, yDepth } from "./diveArt";

// 12/5 심해 잠수 바닷속 굴 (사냥터 Arena 대신 HuntScene이 쓴다 — 유람선 ShipArena와 같은 자리).
// 세계는 위아래로 길다(수면 → 3000m). 카메라 둘레만 그린다: 양옆 바위 벽 조각(보일 때 굽고, 멀어지면 지운다) · 물빛(깊이마다 카메라 배경색) ·
// 빛줄기·고래·물고기 떼(얕은 바다) · 떠다니는 방울/불티/플랑크톤 · 해류 화살표 · 열수 지대 아지랑이(화면 변위) · 심연 칠흑(손전등 원뿔만 뚫림).
// 판 진행(통로·공기 주머니·거품 기둥·수문장·그림자)은 DiveRun이 맡고, 여기엔 헤엄칠 수 있는 띠(band)·갈림길 칸막이·해류만 알려 준다.

type Pt = { x: number; y: number };
const DEPTH_FILL = -1010;
const DEPTH_WALL = -1000;
const DEPTH_BACK = -990;
const DEPTH_LIGHT = 9e4;
const DEPTH_DARK = 5e4;
const DEPTH_MOTE = 9.1e4;
/** 해류 세기 (px/s) — 12/6 운영자 「속도가 왔다갔다」: 46 → 12 (★67 81px/s 기준 옆으로 ±57% → ±15%, 산호 미로 물살과 같은 정도) */
export const CURRENT_PUSH = 12;
/** 갈림길 칸막이 반폭 */
export const DIVIDER_HALF = 16;

type Chunk = { img: Phaser.GameObjects.Image; fill: Phaser.GameObjects.Rectangle; key: string };
type Mote = { img: Phaser.GameObjects.Image; x: number; y: number; vy: number; ph: number };

export class DiveArena implements ArenaLike {
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly chunks = new Map<string, Chunk>();
  private readonly beams: Phaser.GameObjects.Image[] = [];
  private readonly motes: Mote[] = [];
  private readonly fish: { img: Phaser.GameObjects.Image; vx: number }[] = [];
  private readonly whale: Phaser.GameObjects.Image;
  private readonly dark: Phaser.GameObjects.Image;
  private readonly darkRects: Phaser.GameObjects.Rectangle[] = [];
  private readonly beamGlow: Phaser.GameObjects.Image;
  private readonly arrows: Phaser.GameObjects.TileSprite[] = [];
  private haze: Phaser.FX.Displacement | null = null;
  private darkAlpha = 0;
  private darkMode: "cone" | "dim" | "halo" = "cone";
  private flicker = false;
  private lastColor = -1;
  /** 헤엄칠 수 있는 띠 (DiveRun이 매 프레임 — 위 끝 · 아래 끝(닫힌 통로)) */
  band = { top: SURF_Y + 6, bottom: depthY(20) };
  /** 갈림길 칸막이 (세계 y 사이 — 가운데 선체) */
  divider: { y0: number; y1: number } | null = null;
  /** 해류 띠 (세계 y 사이 · 방향) */
  currents: { y0: number; y1: number; dir: 1 | -1 }[] = [];
  /** 올라가는 중 (빛줄기·고래 그림자 끔 — DiveRun.ascend) */
  ascending = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reduced: boolean,
  ) {
    ensureDiveTextures(scene);
    const s = scene;
    // 수면 위 하늘 · 정류장 발판
    this.keep(s.add.image(-200, 0, DV_TEX.sky).setOrigin(0, 0).setDepth(DEPTH_BACK - 5));
    this.keep(s.add.image(DIVE_W / 2 - 140, SURF_Y + 8, DV_TEX.dock).setOrigin(0, 1).setDepth(DEPTH_BACK + 2));
    // 12/6 2차 검증: 고래·물고기는 벽 밖 바위 채움(DEPTH_FILL)보다 뒤 — 넓은 화면(2560)에서 벽 바깥 바위 위로 헤엄쳐 보였다
    this.whale = this.keep(s.add.image(-260, depthY(14), DV_TEX.whale).setDepth(DEPTH_FILL - 2).setAlpha(0.55));
    for (let i = 0; i < 2; i++) this.fish.push({ img: this.keep(s.add.image(-80 - i * 200, depthY(8 + i * 22), DV_TEX.fish).setDepth(DEPTH_FILL - 1)), vx: 14 + i * 6 });
    // 위에서 비스듬히 내려오는 빛줄기 (얕은 바다에서만 — 깊어질수록 흐려진다)
    for (let i = 0; i < 4; i++) this.beams.push(this.keep(s.add.image(0, 0, DV_TEX.beam).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_LIGHT).setAlpha(0)));
    // 떠다니는 것 (카메라 둘레를 맴돈다)
    for (let i = 0; i < (reduced ? 14 : 34); i++) {
      const img = this.keep(s.add.image(0, 0, DV_TEX.mote).setDepth(DEPTH_MOTE).setAlpha(0.6));
      this.motes.push({ img, x: Math.random(), y: Math.random(), vy: 0.02 + Math.random() * 0.05, ph: Math.random() * 6 });
    }
    // 해류 화살표 (해류 띠마다 하나씩 — DiveRun이 띠를 알려 주면 그 자리에)
    for (let i = 0; i < 3; i++) this.arrows.push(this.keep(s.add.tileSprite(0, 0, DIVE_W, 7, DV_TEX.arrow).setOrigin(0, 0.5).setDepth(DEPTH_BACK + 3).setVisible(false)));
    // 심연: 손전등만 뚫린 검은 판 + 판 밖을 덮는 네 장
    this.dark = this.keep(s.add.image(0, 0, DV_TEX.cone).setScale(LIGHT_SCALE).setDepth(DEPTH_DARK).setVisible(false));
    this.beamGlow = this.keep(s.add.image(0, 0, DV_TEX.beamCone).setOrigin(0.5, 0).setScale(3).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_DARK + 1).setVisible(false));
    for (let i = 0; i < 4; i++) this.darkRects.push(this.keep(s.add.rectangle(0, 0, 10, 10, 0x020206).setOrigin(0, 0).setDepth(DEPTH_DARK).setVisible(false)));
    s.cameras.main.setBackgroundColor(waterColor(0));
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  /** 그 높이 벽 안쪽 x (왼쪽 · 오른쪽) */
  wallX(y: number): { l: number; r: number } {
    return { l: wallEdge("L", y), r: DIVE_W - wallEdge("R", y) };
  }

  get start(): Pt {
    return { x: DIVE_W / 2 + 10, y: SURF_Y + 14 };
  }

  collide(p: Pt, r: number): void {
    p.y = Phaser.Math.Clamp(p.y, this.band.top, Math.max(this.band.top, this.band.bottom - r));
    const w = this.wallX(p.y);
    p.x = Phaser.Math.Clamp(p.x, w.l + r + 2, w.r - r - 2);
    const d = this.divider;
    if (d && p.y > d.y0 && p.y < d.y1) {
      const cx = DIVE_W / 2;
      const half = DIVIDER_HALF + r;
      if (Math.abs(p.x - cx) < half) p.x = p.x < cx ? cx - half : cx + half;
    }
  }

  place(x: number, y: number, r: number): Pt {
    const p = { x, y };
    this.collide(p, r);
    return p;
  }

  /** 몬스터가 나오는 곳: 띠 아래쪽(통로 위) 벽 가까이 — 나에게서 먼 쪽 */
  edgePoint(px: number, py: number, r = 10): Pt {
    const y = Phaser.Math.Clamp(this.band.bottom - 20 - Math.random() * 70, this.band.top + 10, this.band.bottom - r);
    const w = this.wallX(y);
    const left = { x: w.l + r + 6, y };
    const right = { x: w.r - r - 6, y };
    const far = Math.abs(left.x - px) > Math.abs(right.x - px) ? left : right;
    void py;
    return Math.random() < 0.7 ? far : Math.random() < 0.5 ? left : right;
  }

  steer(_x: number, _y: number, mx: number, my: number): Pt {
    return { x: mx, y: my };
  }

  speedMul(): number {
    return 1;
  }

  shotWind(): number {
    return 0;
  }

  /** 해류 띠 안이면 옆으로 밀린다 */
  playerVelocity(wx: number, wy: number, _x?: number, y?: number): Pt {
    if (y === undefined) return { x: wx, y: wy };
    for (const c of this.currents) if (y >= c.y0 && y <= c.y1) return { x: wx + c.dir * CURRENT_PUSH, y: wy };
    return { x: wx, y: wy };
  }

  /** 심연 칠흑: alpha 0..1 · 손전등 모양 · 배터리가 거의 없으면 깜빡 */
  setDark(alpha: number, mode: "cone" | "dim" | "halo", flicker: boolean): void {
    this.darkAlpha = alpha;
    this.flicker = flicker;
    if (mode !== this.darkMode) {
      this.darkMode = mode;
      this.dark.setTexture(mode === "cone" ? DV_TEX.cone : mode === "dim" ? DV_TEX.coneDim : DV_TEX.halo);
    }
  }

  /** 열수 지대 아지랑이 (화면이 일렁인다 — WebGL만, 움직임 줄이기면 끈다) */
  setHaze(on: boolean): void {
    const cam = this.scene.cameras?.main;
    if (!cam) {
      this.haze = null;
      return;
    }
    const fx = (cam as unknown as { postFX?: Phaser.GameObjects.Components.FX }).postFX;
    if (on && !this.haze && !this.reduced && fx && this.scene.game.renderer.type === Phaser.WEBGL) {
      try {
        this.haze = fx.addDisplacement(DV_TEX.noise, 0.002, 0.002);
      } catch {
        this.haze = null;
      }
    } else if (!on && this.haze) {
      fx?.remove(this.haze);
      this.haze = null;
    }
  }

  private syncChunks(top: number, bottom: number): void {
    const i0 = Math.max(0, Math.floor((top - 40) / CHUNK_H));
    const i1 = Math.floor((bottom + 40) / CHUNK_H);
    const want = new Set<string>();
    for (let i = i0; i <= i1; i++)
      for (const side of ["L", "R"] as const) {
        const id = `${side}${i}`;
        want.add(id);
        if (this.chunks.has(id)) continue;
        const key = ensureWallChunk(this.scene, side, i);
        const y = i * CHUNK_H;
        const img = this.scene.add.image(wallTexX(side), y, key).setOrigin(0, 0).setDepth(DEPTH_WALL);
        const fx = side === "L" ? wallTexX("L") - 900 : wallTexX("R") + img.width - 1;
        const fill = this.scene.add.rectangle(fx, y, 901, CHUNK_H, rockDark(yDepth(y + CHUNK_H / 2))).setOrigin(0, 0).setDepth(DEPTH_FILL);
        this.chunks.set(id, { img, fill, key });
      }
    for (const [id, c] of this.chunks) {
      if (want.has(id)) continue;
      c.img.destroy();
      c.fill.destroy();
      if (this.scene.textures.exists(c.key)) this.scene.textures.remove(c.key);
      this.chunks.delete(id);
    }
  }

  update(now: number, dt: number, player: Pt): void {
    const cam = this.scene.cameras.main;
    const v = cam.worldView;
    const t = now / 1000;
    const m = Math.max(0, yDepth(v.centerY));
    const col = waterColor(m);
    if (col !== this.lastColor) {
      this.lastColor = col;
      cam.setBackgroundColor(col);
    }
    this.syncChunks(v.y, v.bottom);
    // 빛줄기: 40m까지 또렷하게 → 160m에서 사라진다
    const ba = Phaser.Math.Clamp(1 - (m - 40) / 120, 0, 1);
    this.beams.forEach((b, i) => {
      // 12/6 운영자 「올라가기를 누르면 색이 다른 박스가 위에 있다」: 올라가는 동안은 빛줄기(계단 모양 테두리)를 끈다 — 화면 전체가 고르게
      const vis = ba > 0.01 && !this.ascending;
      b.setVisible(vis);
      if (!vis) return;
      b.setPosition(v.x + ((i * 0.27 + 0.05) % 1) * v.width - 20 + (this.reduced ? 0 : Math.sin(t * 0.3 + i) * 8), Math.max(SURF_Y, v.y - 10));
      b.setScale(1, (v.height + 20) / 320);
      b.setAlpha((0.1 + 0.06 * Math.sin(t * 0.5 + i * 2)) * ba);
    });
    // 고래 그림자 · 물고기 떼 (얕은 바다)
    const shallow = m < 140 && !this.ascending;
    this.whale.setVisible(shallow);
    if (shallow) {
      this.whale.x += dt * 8;
      if (this.whale.x > DIVE_W + 300) this.whale.setPosition(-300, depthY(10 + Math.random() * 60));
    }
    for (const f of this.fish) {
      f.img.setVisible(m < 200);
      f.img.x += f.vx * dt;
      f.img.y += Math.sin(t * 1.4 + f.vx) * 0.15;
      if (f.img.x > DIVE_W + 80) {
        f.img.x = -80;
        f.img.y = Phaser.Math.Clamp(v.y + 30 + Math.random() * (v.height - 60), SURF_Y + 20, depthY(190));
      }
    }
    // 떠다니는 것: 구간마다 모양 (방울 → 불티 → 플랑크톤)
    const tex = m >= 700 ? DV_TEX.plankton : m >= 450 ? DV_TEX.ember : DV_TEX.mote;
    for (const mo of this.motes) {
      mo.y -= mo.vy * dt * (this.reduced ? 0.3 : 1) * (m >= 450 && m < 700 ? 1.8 : 1);
      if (mo.y < 0) {
        mo.y += 1;
        mo.x = Math.random();
      }
      const x = v.x + mo.x * v.width + Math.sin(t + mo.ph) * 3;
      const y = v.y + mo.y * v.height;
      if (mo.img.texture.key !== tex) mo.img.setTexture(tex);
      mo.img.setPosition(x, y).setVisible(y > SURF_Y + 4);
      mo.img.setAlpha(m >= 700 ? 0.35 + 0.4 * Math.abs(Math.sin(t * 1.5 + mo.ph)) : 0.55);
    }
    // 해류 화살표
    this.arrows.forEach((a, i) => {
      const c = this.currents[i];
      a.setVisible(!!c);
      if (!c) return;
      const w = this.wallX((c.y0 + c.y1) / 2);
      a.setPosition(w.l + 4, (c.y0 + c.y1) / 2).setSize(w.r - w.l - 8, 7);
      a.setFlipX(c.dir < 0);
      a.tilePositionX -= dt * 40 * c.dir;
      a.setAlpha(0.55 + 0.25 * Math.sin(t * 3));
    });
    // 아지랑이 일렁임
    if (this.haze) {
      this.haze.x = 0.0018 + 0.0014 * Math.sin(t * 1.7);
      this.haze.y = 0.0022 + 0.0016 * Math.cos(t * 1.1);
    }
    // 칠흑
    const on = this.darkAlpha > 0.01;
    const a = on ? this.darkAlpha * (this.flicker && Math.sin(t * 23) * Math.sin(t * 7.3) > 0.55 ? 1 : this.flicker ? 0.94 : 1) : 0;
    this.dark.setVisible(on).setAlpha(a);
    for (const r of this.darkRects) r.setVisible(on).setAlpha(a);
    // 손전등 빛줄기 (원뿔 — 배터리가 약하면 짧고 흐리게, 다 닳으면 없다)
    const beamOn = on && this.darkMode !== "halo";
    this.beamGlow.setVisible(beamOn);
    if (beamOn) this.beamGlow.setPosition(player.x, player.y - 2).setScale(this.darkMode === "dim" ? 2.2 : 3, this.darkMode === "dim" ? 1.7 : 3).setAlpha(a * (this.darkMode === "dim" ? 0.55 : 0.85));
    if (on) {
      const half = (LIGHT_TEX * LIGHT_SCALE) / 2;
      const x0 = player.x - half;
      const y0 = player.y - 6 - half;
      this.dark.setPosition(player.x, player.y - 6);
      const big = 4000;
      this.darkRects[0].setPosition(x0 - big, y0 - big).setSize(big * 2 + half * 2, big);
      this.darkRects[1].setPosition(x0 - big, y0 + half * 2).setSize(big * 2 + half * 2, big);
      this.darkRects[2].setPosition(x0 - big, y0).setSize(big, half * 2);
      this.darkRects[3].setPosition(x0 + half * 2, y0).setSize(big, half * 2);
    }
  }

  destroy(): void {
    this.setHaze(false);
    for (const c of this.chunks.values()) {
      c.img.destroy();
      c.fill.destroy();
      if (this.scene.textures.exists(c.key)) this.scene.textures.remove(c.key);
    }
    this.chunks.clear();
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }
}
