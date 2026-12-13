import * as Phaser from "phaser";
import { OPEN_SEA, OPEN_SEA_ISLANDS, openSeaSeed, type OpenSeaIsland } from "@tomb/protocol";
import { isSnowy, type MapConcept } from "@/lib/mapConcept";
import { DEPTH } from "../../config";
import { addCanvasTexture, TEX } from "../../assets/manifest";
import type { Grid } from "../../sprites/pixel";
import { gullArt, GULL_H, GULL_W } from "../seaArt";
import { SEA_DEPTH } from "../SeaMap";
import { birdShadowArt, OPEN_SEA_ISLAND_BEACON, type OpenSeaHour } from "./openSeaArt";
import {
  DEEP_SIZE,
  DOLPHIN_FRAMES,
  DOLPHIN_H,
  DOLPHIN_W,
  FLYFISH_H,
  FLYFISH_W,
  RAIN_RING_W,
  REEF_SIZE,
  WHALE_FRAMES,
  WHALE_H,
  WHALE_W,
  WHALESHARK_H,
  WHALESHARK_W,
  beamArt,
  deepWaterArt,
  dolphinArt,
  flotsamArt,
  flyingFishArt,
  lighthouseLampAt,
  planktonArt,
  rainRingArt,
  reefArt,
  whaleArt,
  whaleSharkArt,
  xmasBuoyArt,
} from "./openSeaDecorArt";
import { FLOTSAM_CELL, OPEN_SEA_DEEPS, OPEN_SEA_LIFE, OPEN_SEA_REEFS, OPEN_SEA_XMAS_BUOY, flotsamIn, inXmasLane, lifeSlotAt, nearIsland, type OpenSeaLifeKind, type OpenSeaLifeSlot } from "./openSeaDecorPlan";

// 12/10 먼바다 꾸미기 (운영자 「먼바다도 너무 망망대해다, 맵도 좀 꾸며 줘야 함」 — 시안 ~/Desktop/목요일작업/먼바다꾸미기_1210).
// OpenSeaView가 먼바다에 들어갈 때 만들고 나올 때 지운다. 섬(막는 것)은 OpenSeaView가 그리고, 여기는 안 막는 것만:
//  - 깊은 물 · 산호 여울 (자리 고정, 화면 밖이면 끔) · 떠다니는 것 (칸 해시, 천천히 흐름)
//  - 등대 불빛 (노을·밤 — 소나무 섬 작은 등대 · 등대섬 큰 등대는 빛줄기가 돈다) · 크리스마스 장식 부표 (전구는 밤에 빛)
//  - 지나가는 생물: 돌고래 · 날치 · 고래 · 바닷새 떼 · 고래상어 대표님 (openSeaDecorPlan lifeSlotAt)
//    12/10 같은 바다(A안): 시드 = 채널 + 바다 칸(LIFE_CELL) — 같은 채널 같은 칸에 있는 배끼리 같은 때 같은 자리에 (자리는 칸 가운데 기준, 화면 크기와 상관없이)
//  - 밤: 야광 플랑크톤 (배 물살 · 띄엄띄엄 무리 · 고래상어 둘레) · 비: 빗방울 고리
// 어군이 잘 보이게: 떠다니는 것·생물은 어군 둘레(170px)를 비운다. 그림은 열쇠로 한 번만 굽고(텍스처 재사용), 물체는 모아 두고 다시 쓴다.

export type OpenSeaDecorDeps = {
  scene: Phaser.Scene;
  reduced: boolean;
  /** 지금 어군 자리 (월드 — 어군 둘레는 비운다) */
  schools: () => readonly { x: number; y: number }[];
  /** 내 배 (자리 · 보는 쪽 · 빠르기 · 고물 물 닿는 곳) — 없으면 null */
  /** 내 배 — stern 고물 자리 · back 뱃머리→고물 방향 (단위 — 앞·뒷모습이면 위아래) */
  boat: () => { id: string; x: number; y: number; f: 1 | -1; speed: number; stern: { x: number; y: number }; back: { x: number; y: number } } | null;
  serverNow: () => number;
  rain: () => number;
  /** 12/10 같은 바다: 채널 번호 (생물 시드 — 없으면 0) */
  channel?: () => number | null;
};

/** 12/10 같은 바다: 생물 시드를 나누는 바다 칸 (월드 px) · 생물 자리를 정하는 화면 반 크기 (기기마다 같게 고정) */
const LIFE_CELL = { w: 700, h: 460 } as const;
const LIFE_VIEW = { hw: 340, hh: 190 } as const;

const D = {
  deep: DEPTH.decal + 3162,
  reef: DEPTH.decal + 3164,
  shark: DEPTH.decal + 3166,
  rain: DEPTH.decal + 3185,
  flotsam: SEA_DEPTH.deck - 61,
  buoy: SEA_DEPTH.deck - 52,
  life: SEA_DEPTH.deck - 45,
  birdShadow: DEPTH.decal + 3250,
  bird: DEPTH.lights - 300,
  beam: DEPTH.lights - 25,
  glow: DEPTH.lights - 20,
  label: DEPTH.labels - 5,
} as const;

/** 생물이 어군·섬과 떨어져야 하는 거리 */
const SCHOOL_CLEAR = 170;

type Pooled = Phaser.GameObjects.Image;
type Life = { slot: OpenSeaLifeSlot; ax: number; ay: number; objs: Phaser.GameObjects.GameObject[]; label?: Phaser.GameObjects.Text; ok: boolean; seed: number };

export class OpenSeaDecor {
  private readonly s: Phaser.Scene;
  private hour: OpenSeaHour = "day";
  private concept: MapConcept = "default";
  private deeps: Pooled[] = [];
  private reefs: Pooled[] = [];
  private flot: Pooled[] = [];
  private lamps: { img: Pooled; beam: Pooled | null; x: number; y: number; big: boolean }[] = [];
  private buoy: { img: Pooled; bulbs: Pooled[]; pts: { x: number; y: number; c: number }[] } | null = null;
  private rings: { img: Phaser.GameObjects.Sprite; x: number; y: number; t0: number }[] = [];
  private plank: { img: Pooled; x: number; y: number; t0: number; life: number }[] = [];
  private amb: Pooled[] = [];
  private lives = new Map<OpenSeaLifeKind, Life>();
  private plankAt = 0;

  constructor(private readonly d: OpenSeaDecorDeps) {
    this.s = d.scene;
  }

  private tex(key: string, make: () => Grid, frames?: { w: number; h: number }): string {
    if (!this.s.textures.exists(key)) addCanvasTexture(this.s, key, { canvas: make().toCanvas(), ...(frames ? { frameW: frames.w, frameH: frames.h } : {}) });
    return key;
  }

  /** 때·판이 바뀌면 고정 그림을 다시 (OpenSeaView가 부른다) */
  setLook(hour: OpenSeaHour, concept: MapConcept): void {
    if (hour === this.hour && concept === this.concept && this.deeps.length) return;
    this.hour = hour;
    this.concept = concept;
    this.dropStatic();
    const s = this.s;
    for (const p of OPEN_SEA_DEEPS) this.deeps.push(s.add.image(p.x, p.y, this.tex(`osd-deep-${p.v}-${hour}`, () => deepWaterArt(p.v, hour))).setDepth(D.deep).setFlipX(p.flip).setVisible(false));
    for (const p of OPEN_SEA_REEFS) this.reefs.push(s.add.image(p.x, p.y, this.tex(`osd-reef-${p.v}-${hour}-${concept}`, () => reefArt(p.v, hour, concept))).setDepth(D.reef).setVisible(false));
    // 등대 불빛 (노을·밤)
    if (hour !== "day") {
      const lamp = lighthouseLampAt();
      for (const i of OPEN_SEA_ISLANDS) {
        const big = i.v === 5;
        if (i.v !== 0 && !big) continue;
        const x = i.x + (big ? lamp.dx : OPEN_SEA_ISLAND_BEACON.dx);
        const y = i.y - (big ? lamp.up : OPEN_SEA_ISLAND_BEACON.up);
        const img = s.add.image(x, y, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow).setTint(0xffe2a0).setScale(big ? 0.55 : 0.32).setVisible(false);
        const beam = big ? s.add.image(x, y, this.tex("osd-beam", () => beamArt(230, 24))).setOrigin(0, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.beam).setVisible(false) : null;
        this.lamps.push({ img, beam, x, y, big });
      }
    }
    // 크리스마스 장식 부표
    if (concept === "christmas") {
      const art = xmasBuoyArt();
      const key = this.tex("osd-xbuoy", () => art.grid);
      const img = s.add.image(OPEN_SEA_XMAS_BUOY.x, OPEN_SEA_XMAS_BUOY.y, key).setOrigin(0.5, 1).setDepth(D.buoy);
      const ox = OPEN_SEA_XMAS_BUOY.x - art.grid.w / 2;
      const oy = OPEN_SEA_XMAS_BUOY.y - art.grid.h;
      const pts = art.bulbs.map((b) => ({ x: ox + b.x + 0.5, y: oy + b.y + 0.5, c: b.c }));
      const bulbs = hour === "day" ? [] : pts.map((p) => s.add.image(p.x, p.y, TEX.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow).setTint(p.c).setScale(0.09));
      this.buoy = { img, bulbs, pts };
    }
    // 생물은 때에 맞는 그림으로 다시
    for (const l of this.lives.values()) this.dropLife(l);
    this.lives.clear();
  }

  private dropStatic(): void {
    for (const o of [...this.deeps, ...this.reefs]) o.destroy();
    this.deeps = [];
    this.reefs = [];
    for (const l of this.lamps) {
      l.img.destroy();
      l.beam?.destroy();
    }
    this.lamps = [];
    if (this.buoy) {
      this.buoy.img.destroy();
      for (const b of this.buoy.bulbs) b.destroy();
      this.buoy = null;
    }
    for (const f of this.flot) f.destroy();
    this.flot = [];
    for (const r of this.rings) r.img.destroy();
    this.rings = [];
    for (const p of this.plank) p.img.destroy();
    this.plank = [];
    for (const a of this.amb) a.destroy();
    this.amb = [];
  }

  update(v: Phaser.Geom.Rectangle, t: number, zoom: number): void {
    const pad = 80;
    const inV = (x: number, y: number, hw: number, hh: number) => x + hw > v.x - pad && x - hw < v.right + pad && y + hh > v.y - pad && y - hh < v.bottom + pad;
    for (let i = 0; i < this.deeps.length; i++) this.deeps[i].setVisible(inV(OPEN_SEA_DEEPS[i].x, OPEN_SEA_DEEPS[i].y, DEEP_SIZE.w / 2, DEEP_SIZE.h / 2));
    for (let i = 0; i < this.reefs.length; i++) this.reefs[i].setVisible(inV(OPEN_SEA_REEFS[i].x, OPEN_SEA_REEFS[i].y, REEF_SIZE.w / 2, REEF_SIZE.h / 2));
    const schools = this.d.schools();
    const nearSchool = (x: number, y: number, r = SCHOOL_CLEAR) => schools.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.4) < r);
    this.drawFlotsam(v, t, nearSchool);
    this.drawLamps(v, t);
    this.drawBuoy(v, t);
    this.drawRain(v, t);
    this.drawPlankton(v, t);
    this.drawLife(t, zoom);
  }

  // ── 떠다니는 것 ──

  private drawFlotsam(v: Phaser.Geom.Rectangle, t: number, nearSchool: (x: number, y: number) => boolean): void {
    const C = FLOTSAM_CELL;
    let n = 0;
    for (let cy = Math.floor(v.y / C) - 1; cy <= Math.ceil(v.bottom / C); cy++)
      for (let cx = Math.floor(v.x / C) - 1; cx <= Math.ceil(v.right / C); cx++) {
        const f = flotsamIn(cx, cy, this.d.reduced ? 0 : t);
        if (!f || f.x < v.x - 40 || f.x > v.right + 40 || f.y < v.y - 30 || f.y > v.bottom + 30 || nearSchool(f.x, f.y)) continue;
        // 12/13 크리스마스 판: 지나가는 배 뱃길 띠엔 두지 않는다 (흔들림 ±4 포함)
        if (this.concept === "christmas" && inXmasLane(f.y, 22, 18)) continue;
        let img = this.flot[n];
        if (!img) {
          img = this.s.add.image(0, 0, "__DEFAULT").setOrigin(0.5, 1).setDepth(D.flotsam);
          this.flot.push(img);
        }
        const key = this.tex(`osd-fl-${f.kind}-${isSnowy(this.concept) ? 1 : 0}`, () => flotsamArt(f.kind, this.concept));
        if (img.texture.key !== key) img.setTexture(key);
        img.setPosition(Math.round(f.x), Math.round(f.y + (this.d.reduced ? 0 : Math.sin(t * 1.4 + f.bob) * 0.7))).setVisible(true);
        n++;
      }
    for (let i = n; i < this.flot.length; i++) this.flot[i].setVisible(false);
  }

  // ── 불빛 ──

  private drawLamps(v: Phaser.Geom.Rectangle, t: number): void {
    const night = this.hour === "night";
    for (const l of this.lamps) {
      const on = l.x > v.x - 260 && l.x < v.right + 260 && l.y > v.y - 80 && l.y < v.bottom + 200;
      l.img.setVisible(on);
      if (!on) {
        l.beam?.setVisible(false);
        continue;
      }
      // 큰 등대: 빛줄기가 돈다 (위에서 비스듬히 본 바다라 좌우로 짧아졌다 길어지는 것으로) — 앞쪽을 지날 때 불이 번쩍
      const a = this.d.reduced ? 0.6 : t * 0.9;
      const c = Math.cos(a);
      const flash = l.big ? Math.max(0, Math.sin(a)) ** 6 : 0;
      l.img.setAlpha((night ? 0.85 : 0.55) * (0.85 + 0.15 * Math.sin(t * 2.3 + l.x)) + flash * 0.4).setScale((l.big ? 0.5 : 0.3) * (1 + flash * 0.5));
      if (l.beam)
        l.beam
          .setVisible(Math.abs(c) > 0.08)
          .setScale(Math.abs(c), 1)
          .setFlipX(c < 0)
          .setOrigin(c < 0 ? 1 : 0, 0.5)
          .setPosition(Math.round(l.x), Math.round(l.y))
          .setAlpha((night ? 0.75 : 0.4) * (0.6 + 0.4 * Math.abs(c)));
    }
  }

  private drawBuoy(v: Phaser.Geom.Rectangle, t: number): void {
    const b = this.buoy;
    if (!b) return;
    const on = OPEN_SEA_XMAS_BUOY.x > v.x - 60 && OPEN_SEA_XMAS_BUOY.x < v.right + 60 && OPEN_SEA_XMAS_BUOY.y > v.y - 20 && OPEN_SEA_XMAS_BUOY.y < v.bottom + 60;
    const bob = this.d.reduced ? 0 : Math.round(Math.sin(t * 1.6) * 0.8);
    b.img.setVisible(on).setY(OPEN_SEA_XMAS_BUOY.y + bob);
    for (let i = 0; i < b.bulbs.length; i++)
      b.bulbs[i]
        .setVisible(on)
        .setY(b.pts[i].y + bob)
        .setAlpha(0.55 + 0.45 * (Math.sin(t * 3 + i * 1.7) > 0 ? 1 : 0.3));
  }

  // ── 비 · 야광 플랑크톤 ──

  private drawRain(v: Phaser.Geom.Rectangle, t: number): void {
    const rain = this.d.reduced ? 0 : this.d.rain();
    const want = rain > 0.15 ? Math.min(70, Math.round(((v.width * v.height) / 3600) * rain)) : 0;
    const key = this.tex(`osd-rring-${this.hour}`, () => rainRingArt(this.hour), { w: RAIN_RING_W, h: 7 });
    while (this.rings.length < want) this.rings.push({ img: this.s.add.sprite(0, 0, key, 0).setDepth(D.rain), x: 0, y: 0, t0: -1 });
    while (this.rings.length > want) this.rings.pop()!.img.destroy();
    const ms = t * 1000;
    for (const r of this.rings) {
      const age = ms - r.t0;
      if (r.t0 < 0 || age > 420 || r.x < v.x - 10 || r.x > v.right + 10 || r.y < v.y - 10 || r.y > v.bottom + 10) {
        r.x = v.x + Math.random() * v.width;
        r.y = v.y + Math.random() * v.height;
        r.t0 = ms - Math.random() * 200;
      }
      const fr = Math.min(2, Math.floor(Math.max(0, ms - r.t0) / 140));
      r.img.setTexture(key, fr).setPosition(Math.round(r.x), Math.round(r.y));
    }
  }

  private drawPlankton(v: Phaser.Geom.Rectangle, t: number): void {
    const night = this.hour === "night" && !this.d.reduced;
    const ms = t * 1000;
    // 배 물살: 달리면 고물 뒤로 빛 점이 생겨 1.6초 동안 퍼지며 사라진다
    const b = night ? this.d.boat() : null;
    if (b && b.speed > 25 && ms >= this.plankAt) {
      this.plankAt = ms + 45;
      let p = this.plank.find((q) => ms - q.t0 > q.life);
      if (!p && this.plank.length < 48) {
        p = { img: this.s.add.image(0, 0, "__DEFAULT").setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow), x: 0, y: 0, t0: 0, life: 0 };
        this.plank.push(p);
      }
      if (p) {
        const k = Math.floor(Math.random() * 3);
        p.img.setTexture(this.tex(`osd-pk-${k}`, () => planktonArt(k)));
        const r = Math.random() * 10;
        const side = (Math.random() - 0.5) * 10;
        p.x = b.stern.x + b.back.x * r - b.back.y * side;
        p.y = b.stern.y - 4 + b.back.y * r + b.back.x * side;
        p.t0 = ms;
        p.life = 1100 + Math.random() * 700;
      }
    }
    for (const p of this.plank) {
      const age = ms - p.t0;
      if (!night || age > p.life) {
        p.img.setVisible(false);
        continue;
      }
      const u = age / p.life;
      p.img.setVisible(true).setPosition(Math.round(p.x + (Math.random() - 0.5) * 0.6), Math.round(p.y)).setAlpha((1 - u) * (0.6 + 0.4 * Math.sin(age / 90)));
    }
    // 띄엄띄엄 무리 (280px 칸마다 20% — 칸마다 7점이 숨 쉬듯 깜빡)
    let n = 0;
    if (night) {
      const C = 280;
      for (let cy = Math.floor(v.y / C); cy <= Math.ceil(v.bottom / C); cy++)
        for (let cx = Math.floor(v.x / C); cx <= Math.ceil(v.right / C); cx++) {
          if (hashF(cx, cy, 71) > 0.2) continue;
          const bx = cx * C + hashF(cx, cy, 72) * C;
          const by = cy * C + hashF(cx, cy, 73) * C;
          if (nearIsland(bx, by, 30)) continue;
          for (let i = 0; i < 7; i++) {
            const a = Math.sin(t * (0.9 + hashF(cx, i, 74)) + i * 2.1 + cx);
            if (a < 0.1) continue;
            let img = this.amb[n];
            if (!img) {
              img = this.s.add.image(0, 0, this.tex("osd-pk-1", () => planktonArt(1))).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow);
              this.amb.push(img);
            }
            const k = i % 3;
            img.setTexture(this.tex(`osd-pk-${k}`, () => planktonArt(k)))
              .setPosition(Math.round(bx + (hashF(cx * 7 + i, cy, 75) - 0.5) * 60), Math.round(by + (hashF(cx, cy * 7 + i, 76) - 0.5) * 22))
              .setAlpha(Math.min(1, a * 1.2) * 0.85)
              .setVisible(true);
            n++;
          }
        }
    }
    for (let i = n; i < this.amb.length; i++) this.amb[i].setVisible(false);
  }

  // ── 지나가는 생물 ──

  private drawLife(t: number, zoom: number): void {
    const b = this.d.boat();
    const now = this.d.serverNow();
    const night = this.hour === "night";
    // 12/10 같은 바다: 내 배가 있는 바다 칸 (채널 + 칸 → 시드, 칸 가운데 → 생물 자리 기준)
    const cell = b ? this.lifeCell(b) : null;
    for (const kind of Object.keys(OPEN_SEA_LIFE) as OpenSeaLifeKind[]) {
      const cfg = OPEN_SEA_LIFE[kind];
      let l = this.lives.get(kind);
      // 나와 있는 생물은 끝날 때까지 처음 칸 시드로 (배가 칸을 넘어가도 그대로)
      const seed = l?.seed ?? cell?.seed ?? 0;
      const slot = b && (cfg.night || !night) && !(this.d.reduced && kind !== "shark") ? lifeSlotAt(kind, seed, now) : null;
      if (l && (!slot || slot.k !== l.slot.k)) {
        this.dropLife(l);
        this.lives.delete(kind);
        l = undefined;
      }
      if (!slot || !b || !cell) continue;
      if (!l) {
        // 새로 나올 때는 지금 칸 시드로 다시 본다 (끝난 생물 칸 시드가 남지 않게)
        if (seed !== cell.seed) continue;
        l = this.spawn(slot, cell);
        this.lives.set(kind, l);
      }
      const u = (now - slot.start) / slot.dur;
      this.drawOne(l, u, t, now, zoom);
    }
  }

  /** 12/10 같은 바다: 배가 있는 바다 칸 (시드 · 칸 가운데) */
  private lifeCell(b: { x: number; y: number }): { seed: number; x: number; y: number } {
    const cx = Math.floor((b.x - OPEN_SEA.x0) / LIFE_CELL.w);
    const cy = Math.floor((b.y - OPEN_SEA.y0) / LIFE_CELL.h);
    const ch = this.d.channel?.() ?? 0;
    return { seed: openSeaSeed(`life|${ch}|${cx},${cy}`), x: OPEN_SEA.x0 + (cx + 0.5) * LIFE_CELL.w, y: OPEN_SEA.y0 + (cy + 0.5) * LIFE_CELL.h };
  }

  /**
   * 처음 보일 때 자리 정하기 (바다 칸 가운데 기준 — 섬과 떨어진 곳. 못 찾으면 이번 칸은 쉰다).
   * 12/10 같은 바다: 같은 칸 배끼리 같은 자리에 보이게 화면 크기·어군(배마다 다름)은 보지 않는다
   */
  private spawn(slot: OpenSeaLifeSlot, c: { seed: number; x: number; y: number }): Life {
    const b = { x: c.x, y: c.y };
    const hw = LIFE_VIEW.hw;
    const hh = LIFE_VIEW.hh;
    let ax = b.x;
    let ay = b.y;
    let ok = false;
    // 12/13 크리스마스 판: 물 위로 나오는 생물(돌고래·고래·날치)은 지나가는 배 뱃길 띠를 비킨다 (새는 위, 고래상어는 물속이라 그대로)
    const lane = this.concept === "christmas";
    for (let k = 0; k < 6 && !ok; k++) {
      const side = (k % 2 ? -slot.side : slot.side) as 1 | -1;
      const dy = (k < 2 ? slot.dy : -slot.dy) * hh * 0.75;
      if (slot.kind === "dolphin" || slot.kind === "birds" || slot.kind === "shark") {
        // 화면 가로질러 감: 화면 밖 한쪽에서 출발 — 기준 y만 정한다 (배와 위아래로 60px 넘게)
        ax = b.x;
        ay = b.y + (Math.abs(dy) < 60 ? Math.sign(dy || 1) * 60 : dy) + (k > 2 ? side * 40 : 0);
        ok = !nearIsland(ax, ay, 60) && !(lane && slot.kind === "dolphin" && inXmasLane(ay + 13, 46));
      } else {
        // 제자리 (고래·날치): 배 옆 화면 안쪽
        // 화면 가장자리(작은 지도·버튼 자리)는 피해 가운데 쪽으로
        ax = b.x + side * hw * (0.3 + slot.dist * 0.3);
        ay = b.y + dy * 0.6;
        ok = Math.hypot(ax - b.x, (ay - b.y) * 1.6) > 130 && !nearIsland(ax, ay, 70) && !(lane && inXmasLane(ay + 10, 64));
      }
    }
    return { slot, ax, ay, objs: [], ok, seed: c.seed };
  }

  private dropLife(l: Life): void {
    for (const o of l.objs) o.destroy();
    l.objs = [];
    l.label?.destroy();
  }

  private sprite(l: Life, key: string, depth: number, i: number): Phaser.GameObjects.Sprite {
    let o = l.objs[i] as Phaser.GameObjects.Sprite | undefined;
    if (!o) {
      o = this.s.add.sprite(0, 0, key, 0).setDepth(depth);
      l.objs[i] = o;
    }
    return o;
  }

  private drawOne(l: Life, u: number, t: number, now: number, zoom: number): void {
    if (!l.ok) return;
    const H = this.hour;
    const s = l.slot;
    const dir = s.dir;
    const age = now - s.start;
    if (s.kind === "dolphin") {
      // 세 마리가 화면을 가로질러 (75px/s), 저마다 1.7초마다 한 번 뛴다
      const key = this.tex(`osd-dol-${H}`, () => dolphinArt(H), { w: DOLPHIN_W, h: DOLPHIN_H });
      const span = (s.dur / 1000) * 75;
      for (let i = 0; i < 3; i++) {
        const o = this.sprite(l, key, D.life, i).setOrigin(0.5, (DOLPHIN_H - 6) / DOLPHIN_H);
        const x = l.ax - dir * span * 0.5 + dir * span * u - dir * i * 26;
        const y = l.ay + (i === 1 ? -9 : i === 2 ? 7 : 0);
        const ph = (age + i * 520) % 1700;
        const fr = Math.floor(ph / 150);
        o.setVisible(fr < DOLPHIN_FRAMES).setFrame(Math.min(DOLPHIN_FRAMES - 1, fr)).setFlipX(dir < 0).setPosition(Math.round(x), Math.round(y));
      }
    } else if (s.kind === "flyfish") {
      // 다섯 마리가 세 번 물을 차고 미끄러진다 (130px/s)
      const key = this.tex(`osd-ff-${H}`, () => flyingFishArt(H), { w: FLYFISH_W, h: FLYFISH_H });
      for (let i = 0; i < 5; i++) {
        const o = this.sprite(l, key, D.life, i);
        const local = age - i * 140;
        const hop = 1300;
        const k = Math.floor(local / hop);
        const w = (local % hop) / hop;
        if (local < 0 || k > 2) {
          o.setVisible(false);
          continue;
        }
        const x = l.ax + dir * (local / 1000) * 130 + (i % 2 ? 6 : -6);
        const y = l.ay + (i - 2) * 6 - Math.sin(Math.min(1, w / 0.9) * Math.PI) * 9;
        const fr = w > 0.9 ? 2 : Math.floor(local / 90) % 2;
        o.setVisible(true).setFrame(fr).setFlipX(dir < 0).setPosition(Math.round(x), Math.round(y));
      }
    } else if (s.kind === "whale") {
      // 제자리 (천천히 나아감): 떠오름 → 물 뿜기 → 등 굽힘 → 꼬리 → 잠김
      const key = this.tex(`osd-wh-${H}`, () => whaleArt(H), { w: WHALE_W, h: WHALE_H });
      const o = this.sprite(l, key, D.life, 0).setOrigin(0.5, (WHALE_H - 10) / WHALE_H);
      const seq: [number, number][] = [
        [0, 500],
        [1, 500],
        [2, 700],
        [3, 800],
        [1, 600],
        [4, 700],
        [5, 500],
        [6, 900],
        [7, 700],
      ];
      let acc = 0;
      let fr = -1;
      for (const [f, d] of seq) {
        if (age < acc + d) {
          fr = f;
          break;
        }
        acc += d;
      }
      o.setVisible(fr >= 0 && fr < WHALE_FRAMES)
        .setFrame(Math.max(0, fr))
        .setFlipX(dir < 0)
        .setPosition(Math.round(l.ax + dir * (age / 1000) * 10), Math.round(l.ay));
    } else if (s.kind === "birds") {
      // V자 일곱 마리가 높이 지나감 (60px/s) — 그림자는 아래로
      const gull = this.tex("os-gull", () => gullArt().grid, { w: GULL_W, h: GULL_H });
      const shKey = this.tex("os-birdsh", () => birdShadowArt());
      const span = (s.dur / 1000) * 60;
      const cx = l.ax - dir * span * 0.5 + dir * span * u;
      const cy = l.ay - 30 + u * 40 * (s.dy > 0 ? 1 : -1);
      for (let i = 0; i < 7; i++) {
        const row = Math.ceil(i / 2);
        const x = cx - dir * row * 13;
        const y = cy + (i % 2 ? -1 : 1) * row * 8;
        const bird = this.sprite(l, gull, D.bird, i * 2).setOrigin(0.5, 1);
        bird.setFrame(Math.floor(t * 6 + i) % 3).setFlipX(dir < 0).setPosition(Math.round(x), Math.round(y - 46));
        let sh = l.objs[i * 2 + 1] as Phaser.GameObjects.Image | undefined;
        if (!sh) {
          sh = this.s.add.image(0, 0, shKey).setDepth(D.birdShadow);
          l.objs[i * 2 + 1] = sh;
        }
        sh.setPosition(Math.round(x), Math.round(y + 6));
      }
    } else if (s.kind === "shark") {
      // 고래상어 대표님: 물속을 느긋하게 (20px/s) 가로지름 · 이름표 · 밤엔 둘레에 야광 플랑크톤
      const key = this.tex(`osd-ws-${H}-${this.concept}`, () => whaleSharkArt(H, this.concept), { w: WHALESHARK_W, h: WHALESHARK_H });
      const o = this.sprite(l, key, D.shark, 0);
      const span = (s.dur / 1000) * 20;
      const x = l.ax - dir * span * 0.5 + dir * span * u;
      const y = l.ay + Math.sin(age / 2600) * 4;
      // 처음·끝 2초는 물속 깊이에서 떠오르고 가라앉는 것처럼 옅게
      const fade = Math.min(1, age / 2000, (s.dur - age) / 2000);
      o.setFrame(Math.floor(age / 600) % 2).setFlipX(dir < 0).setPosition(Math.round(x), Math.round(y)).setAlpha(Math.max(0, fade));
      if (!l.label) l.label = this.s.add.text(0, 0, "고래상어 대표님", { fontFamily: '"Galmuri11", "Galmuri9", monospace', fontSize: "12px", color: "#dfe9f2", stroke: "#14223a", strokeThickness: 3, resolution: 3 }).setOrigin(0.5, 1).setDepth(D.label);
      l.label.setPosition(Math.round(x), Math.round(y - 14)).setScale(1 / zoom).setAlpha(Math.max(0, fade) * 0.9);
      if (H === "night" && !this.d.reduced)
        for (let i = 0; i < 16; i++) {
          let p = l.objs[1 + i] as Phaser.GameObjects.Image | undefined;
          if (!p) {
            const k = i % 3;
            p = this.s.add.image(0, 0, this.tex(`osd-pk-${k}`, () => planktonArt(k))).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.glow);
            l.objs[1 + i] = p;
          }
          const a = (i / 16) * Math.PI * 2 + age / 3000;
          const r = 0.85 + 0.2 * Math.sin(age / 400 + i);
          p.setPosition(Math.round(x + Math.cos(a) * 58 * r), Math.round(y + Math.sin(a) * 19 * r)).setAlpha(Math.max(0, fade) * (0.45 + 0.4 * Math.sin(age / 250 + i * 1.3)));
        }
    }
  }

  destroy(): void {
    this.dropStatic();
    for (const l of this.lives.values()) this.dropLife(l);
    this.lives.clear();
  }
}

const hashF = (a: number, b: number, s = 0) => {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + s * 7919, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100_000) / 100_000;
};

/** 섬 그림 하나가 화면 둘레에 있는지 (OpenSeaView가 섬을 화면 밖이면 끌 때) */
export function islandInView(i: OpenSeaIsland, w: number, h: number, v: Phaser.Geom.Rectangle): boolean {
  return i.x + w / 2 > v.x - 40 && i.x - w / 2 < v.right + 40 && i.y > v.y - 40 && i.y - h < v.bottom + 40;
}
