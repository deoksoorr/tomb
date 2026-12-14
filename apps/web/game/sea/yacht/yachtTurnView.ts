import * as Phaser from "phaser";
import { YACHT_VIEW_C, yachtDeckLift, yachtGeom, yachtViewPivot, yachtViewToWorld, type YachtGeom } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { gearOf, type YachtGear } from "@/lib/yacht/gear";
import { DEPTH } from "../../config";
import type { Grid } from "../../sprites/pixel";
import { dyeColor, type Dressed } from "./yachtDress";
import { FURN_TOGGLE_V } from "./yachtDressView";
import { YACHT_WAKE_IDS, yachtShopFurniture, type YachtShopFurnId, type YachtWakeId } from "./yachtShopArt";
import type { DyeFxPart } from "../../sprites/dyeFxCore";
import { TEX } from "../../assets/manifest";
import { fxSpot, glowSpots, maskPixels, turnFxBody, turnFxPalette, yachtFxAt, YACHT_FX_NIGHT, YACHT_FX_SHADE } from "./yachtDyeFx";
import { stepViewName, stripMy, turnFurnDir, turnAtlas, turnData, turnLayers, turnLightColor, turnPalette, turnStrips, turnTheme, turnWake, type TurnData, type TurnLightTheme, type TurnStrip, type TurnView, type TurnViewName } from "./yachtTurnArt";

// 12/10 요트 위·아래 방향 그림 (마리나 그림 game/sea/marina/SeaMarina가 움직이는 배마다 하나 — 옆모습 층들은 숨기고 이것을 보인다).
// 한 장(앞·뒤·돌기)마다 텍스처 두 장(배 · 밤 불빛 — 갑판 길이 방향 조각을 모은 판)을 처음 보일 때 한 번 만들고, 조각 그림은 그림 묶음(pool)으로 돌려 쓴다.
// 깊이: 조각마다 그 조각 갑판 깊이의 월드 y → 배 덩어리 깊이(lens — 갑판 위 사람·가구와 같은 규칙). 사람·가구는 그 사이에 끼어 구조물 뒤로 가려진다.
// 갑판 가구는 같은 자리(그림 좌표)를 돌린 자리에, 방향도 돌려서 (앞모습: 아래를 보던 의자는 왼쪽을 본다). 깃발(고물 깃대)·이름판(뒷모습 고물 판)·물살도 그 장 자리에.
// 12/12 뒤집힌 배(place.flip — 서쪽)는 거울이 아니라 실제로 180° 돌린 배: 보는 각 A = 180 − 돌린 각의 원래 모형 장을 그대로 (그림을 좌우로 뒤집지 않는다).
// 가구·깃발·사람은 protocol yachtViewToWorld(뒤집힘 + 돌린 각)로 — 같은 갑판 자리가 실제로 돈 곳에 (yachtTurnStep yachtSeenView)

const GLOW = "marina-glow";

/** 12/14 특수 색 한 부위의 그 장 가면 (조각 판 — 배 판과 같은 조각 이름 s{k}) · 가면 칸 (반짝 별·야광 빛 자리) */
type FxTex = { tex: string; pixels: number[]; glow: { x: number; y: number }[] };
type ViewTex = { v: TurnView; strips: TurnStrip[]; body: string; lit: string; at: { k: number; sx: number; sy: number }[]; fx: (FxTex | null)[] };
type Lamp = { img: Phaser.GameObjects.Image; c: number; r: number; x: number; y: number };

export type TurnViewOpts = {
  scene: Phaser.Scene;
  /** 텍스처 열쇠 앞 (배·염색·판·장착마다 다르게 — 마리나 그림 열쇠) */
  key: string;
  design: string;
  tier: number;
  hull?: number;
  accent?: number;
  concept: MapConcept;
  gear?: YachtGear;
  dress: Dressed | null;
  name: string;
  deckDepth: number;
  /** 12/14 선체·포인트 특수 색 (game/sea/yacht/yachtDyeFx — 없으면 연출 없음) · 박자 어긋남 · 움직임 줄이기 */
  fx?: readonly DyeFxPart[];
  salt?: number;
  reduced?: boolean;
};

export class YachtTurnView {
  private readonly s: Phaser.Scene;
  private readonly g: YachtGeom | null;
  private data: TurnData | null | undefined;
  private pal: Uint32Array | null = null;
  private theme: TurnLightTheme;
  private readonly views = new Map<TurnViewName, ViewTex>();
  private readonly bodies: Phaser.GameObjects.Image[] = [];
  private readonly lits: Phaser.GameObjects.Image[] = [];
  private lamps: Lamp[] = [];
  private readonly furn = new Map<string, Phaser.GameObjects.Image>();
  private flag: Phaser.GameObjects.Image | null = null;
  private plate: Phaser.GameObjects.Image | null = null;
  private plateText: Phaser.GameObjects.Text | null = null;
  private wake: Phaser.GameObjects.Image | null = null;
  private bowSpray: Phaser.GameObjects.Image | null = null;
  private cur: TurnViewName | null = null;
  private visible = false;
  private alpha = 1;
  /** 12/14 특수 색 덮개 조각 (부위마다 그림 묶음) · 반짝 별 (부위마다 하나) · 지난 어둠 (야광) */
  private readonly fxImgs: Phaser.GameObjects.Image[][] = [];
  private readonly fxGlints: Phaser.GameObjects.Image[] = [];
  private dark = 0;
  /** 지금 장 월드 불빛 (밤 어둠 구멍) · 배 덩어리 물높이 */
  lightsWorld: { x: number; y: number; r: number; a: number }[] = [];
  W = 0;

  constructor(private readonly o: TurnViewOpts) {
    this.s = o.scene;
    this.g = yachtGeom(o.design, o.tier);
    this.theme = turnTheme(gearOf(o.gear ?? {}, "navLight"), gearOf(o.gear ?? {}, "deckLight"), gearOf(o.gear ?? {}, "underLight"));
    this.data = turnData(`${o.design}${o.tier}`);
  }

  /** 3차 QA: 지금 보이는 배 그림 조각 (몸통·깃발·이름판·가구 — 이름표 높이 셈) */
  images(): Phaser.GameObjects.Image[] {
    const out = [...this.bodies, ...this.furn.values()];
    if (this.flag) out.push(this.flag);
    if (this.plate) out.push(this.plate);
    return out.filter((im) => im.visible);
  }

  /** 그림 자료가 왔는지 (아직이면 불러 오는 중 — 옆모습으로 그린다) */
  ready(): boolean {
    if (this.data === undefined) this.data = turnData(`${this.o.design}${this.o.tier}`);
    return !!this.data && !!this.g;
  }

  private viewTex(n: TurnViewName): ViewTex | null {
    const have = this.views.get(n);
    if (have) return have;
    const d = this.data;
    if (!d) return null;
    const v = d.views.find((x) => x.n === n);
    if (!v) return null;
    this.pal ??= turnPalette(d, this.o.hull, this.o.accent, this.theme);
    const { body, lit } = turnLayers(d, v, this.pal, this.o.concept);
    // 12/10 조각 이음매 밑칠 (정수가 아닌 줌에서 조각 경계 1px 구멍 — yachtTurnArt turnUnder). 밤 불빛 층도 같은 상자로 놓는다
    const strips = turnStrips(v, true);
    const ab = turnAtlas(v, body, strips.filter((x) => x.k > 0), false, true);
    const al = turnAtlas(v, lit, strips, true);
    const T = this.s.textures;
    const bk = `${this.o.key}-t${n}`;
    const lk = `${this.o.key}-t${n}L`;
    if (!T.exists(bk)) {
      const t = T.addCanvas(bk, ab.g.toCanvas());
      strips.filter((x) => x.k > 0).forEach((s, i) => t?.add(`s${s.k}`, 0, ab.at[i].sx, ab.at[i].sy, s.w, s.h));
    }
    if (!T.exists(lk)) {
      const t = T.addCanvas(lk, al.g.toCanvas());
      strips.forEach((s, i) => t?.add(`s${s.k}`, 0, al.at[i].sx, al.at[i].sy, s.w, s.h));
    }
    // 12/14 특수 색 부위 가면 (그 부위만 거의 흰색으로 섞은 색표 — 같은 조각 배치)
    const fx = (this.o.fx ?? []).map((f, j): FxTex | null => {
      const part = f.part === "hull" ? "hull" : "accent";
      const shade = turnPalette(d, part === "hull" ? YACHT_FX_SHADE : this.o.hull, part === "accent" ? YACHT_FX_SHADE : this.o.accent, this.theme);
      const mb = turnFxBody(v, turnFxPalette(d, part, shade), this.o.concept);
      const pixels = maskPixels(mb);
      if (!pixels.length) return null;
      const fk = `${this.o.key}-t${n}-fx${j}${part}`;
      if (!T.exists(fk)) {
        const ks = strips.filter((x) => x.k > 0);
        const am = turnAtlas(v, mb, ks, false, false);
        const t = T.addCanvas(fk, am.g.toCanvas());
        ks.forEach((s, i) => t?.add(`s${s.k}`, 0, am.at[i].sx, am.at[i].sy, s.w, s.h));
      }
      return { tex: fk, pixels, glow: f.kind === "n" ? glowSpots(pixels, v.w, 3) : [] };
    });
    const vt: ViewTex = { v, strips, body: bk, lit: lk, at: al.at, fx };
    this.views.set(n, vt);
    return vt;
  }

  private img(list: Phaser.GameObjects.Image[], i: number, add: boolean): Phaser.GameObjects.Image {
    while (list.length <= i) {
      const im = this.s.add.image(0, 0, "__DEFAULT").setOrigin(0, 0).setVisible(false);
      if (add) im.setBlendMode(Phaser.BlendModes.NORMAL);
      list.push(im);
    }
    return list[i];
  }

  private setDepth(o: Phaser.GameObjects.Image | Phaser.GameObjects.Text, d: number): void {
    if (o.depth !== d) o.setDepth(d);
  }

  /**
   * 그 장으로 보인다. step = 돌린 각 ÷ 22.5 (−4 뒷모습 … 4 앞모습 · 12/11 ±5~±7 앞·뒷모습 너머) · place = 그림 왼쪽 위 월드 자리(옆모습 기준 — 배 가운데를 셈) · bob = 출렁임(px) · lens = 배 덩어리 깊이 · on = 켠 가구 · wake = 물살 세기(px/s)
   */
  show(step: number, place: { ox: number; oy: number; flip: boolean }, bob: number, lens: (W: number, d: number) => number, on: ReadonlySet<string>, t: number, speed: number): boolean {
    // 실제로 보는 각의 장 (서쪽 배는 180 − 돌린 각)
    const n = stepViewName(place.flip ? 8 - step : step);
    const g = this.g;
    const d = this.data;
    if (!n || !g || !d) return false;
    const vt = this.viewTex(n);
    if (!vt) return false;
    const v = vt.v;
    const C = YACHT_VIEW_C;
    const flip = false;
    const dock = { g, flip: place.flip, ox: place.ox, oy: place.oy };
    const piv = yachtViewPivot(dock);
    const left = Math.round(piv.x - v.ax);
    const top = Math.round(piv.y - v.ay + bob);
    const sn = Math.sin((v.phi * Math.PI) / 180);
    const L = g.hb.w;
    const liftAt = (my: number) => yachtDeckLift(g, Math.abs(sn) > 0.3 ? L / 2 + my / sn : L / 2);
    const yOf = (my: number) => piv.y + C * my - d.S - liftAt(my);
    const maxK = vt.strips.reduce((m, s) => Math.max(m, s.k), 1);
    const W = piv.y + C * stripMy(v, maxK + 1);
    this.W = W;
    const depthOf = (my: number) => lens(W, yOf(my));
    const a = this.alpha;
    let bi = 0;
    let li = 0;
    let topDz = -Infinity;
    const fxOn = this.fxFrame(t);
    const fi = vt.fx.map(() => 0);
    for (const s of vt.strips) {
      const x = flip ? left + (v.w - s.x - s.w) : left + s.x;
      const y = top + s.y;
      const dz = s.k > 0 ? depthOf(stripMy(v, s.k)) : depthOf(v.my0) - 0.02;
      if (s.k > 0) {
        const im = this.img(this.bodies, bi++, false);
        if (im.texture.key !== vt.body || im.frame.name !== `s${s.k}`) im.setTexture(vt.body, `s${s.k}`);
        if (im.x !== x || im.y !== y) im.setPosition(x, y);
        if (im.flipX !== flip) im.setFlipX(flip);
        this.setDepth(im, dz);
        if (!im.visible) im.setVisible(true);
        if (im.alpha !== a) im.setAlpha(a);
        topDz = Math.max(topDz, dz);
        // 12/14 특수 색 덮개 (그 조각 바로 위)
        vt.fx.forEach((f, j) => {
          const L = fxOn[j];
          if (!f || !L) return;
          const fm = this.fxImg(j, fi[j]++);
          if (fm.texture.key !== f.tex || fm.frame.name !== `s${s.k}`) fm.setTexture(f.tex, `s${s.k}`);
          if (fm.x !== x || fm.y !== y) fm.setPosition(x, y);
          this.setDepth(fm, dz + 0.0005);
          fm.setTint(L.tint)
            .setBlendMode(L.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
            .setAlpha(L.alpha * a)
            .setVisible(true);
        });
      }
      const lm = this.img(this.lits, li++, false);
      if (lm.texture.key !== vt.lit || lm.frame.name !== `s${s.k}`) lm.setTexture(vt.lit, `s${s.k}`);
      if (lm.x !== x || lm.y !== y) lm.setPosition(x, y);
      if (lm.flipX !== flip) lm.setFlipX(flip);
      this.setDepth(lm, dz + 0.001);
      if (!lm.visible) lm.setVisible(true);
    }
    for (let i = bi; i < this.bodies.length; i++) if (this.bodies[i].visible) this.bodies[i].setVisible(false);
    this.fxImgs.forEach((list, j) => {
      for (let i = fi[j] ?? 0; i < list.length; i++) if (list[i].visible) list[i].setVisible(false);
    });
    for (let i = li; i < this.lits.length; i++) if (this.lits[i].visible) this.lits[i].setVisible(false);
    const wx = (px: number) => left + px;
    // 점광원 (밤 번짐 · 어둠 구멍) — 장이 바뀔 때만 다시
    if (this.cur !== n || !this.visible) {
      for (const l of this.lamps) l.img.destroy();
      this.lamps = v.lights
        .filter((l) => l[4] === 1)
        .map((l) => ({ img: this.s.add.image(0, 0, GLOW).setDepth(DEPTH.lights).setBlendMode(Phaser.BlendModes.ADD).setScale(Math.max(0.12, l[3] / 60)).setTint(turnLightColor(l[2], this.theme)).setAlpha(0), c: l[2], r: l[3], x: l[0], y: l[1] }));
    }
    this.lightsWorld = [];
    for (const l of this.lamps) {
      const x = wx(l.x) + 0.5;
      const y = top + l.y + 0.5;
      l.img.setPosition(x, y);
      this.lightsWorld.push({ x, y: y + 4, r: Math.max(10, l.r), a: 0.55 });
    }
    // 창·네온 불빛 자리 (밤 어둠 구멍 — 옆모습 창 불빛처럼) · 크리스마스 전구 번짐
    for (const [px, py] of this.winPts(n, vt)) this.lightsWorld.push({ x: wx(px) + 0.5, y: top + py + 4, r: 9, a: 0.5 });
    // 12/14 특수 색 반짝 별 · 야광 빛 자리
    this.fxGlint(vt, wx, top, topDz, t);
    this.bulbGlows(vt, wx, top);
    // 깃발 (고물 깃대 끝 — 옆모습 깃발 그림 그대로, 깊이는 고물 쪽 갑판)
    const sternMy = sn * (-L / 2);
    const dr = this.o.dress;
    if (dr?.flag && v.flag && dr.art.flagAt) {
      const fg = dr.flag.g;
      const k = `${this.o.key}-flag`;
      if (!this.s.textures.exists(k)) this.s.textures.addCanvas(k, fg.toCanvas());
      // 옆모습에서 깃대 끝에 붙인 자리 그대로 (flag.x·y는 flagAt 기준)
      const fx = v.flag[0] + (dr.flag.x - dr.art.flagAt.x);
      const fy = v.flag[1] + (dr.flag.y - dr.art.flagAt.y);
      // 뱃머리가 화면 왼쪽을 보는 장(앞·뒷모습 너머 — cos < 0)은 깃발도 뱃머리 쪽(왼쪽)으로
      const ff = Math.cos((v.phi * Math.PI) / 180) < -0.01;
      const gx = ff ? left + v.flag[0] - (dr.flag.x - dr.art.flagAt.x) - (fg.w - 1) : wx(fx);
      this.flag ??= this.s.add.image(0, 0, k).setOrigin(0, 0);
      this.flag.setTexture(k).setFlipX(ff).setPosition(gx, top + Math.round(fy)).setVisible(true).setAlpha(a);
      this.setDepth(this.flag, depthOf(sternMy) + 0.002);
    } else this.flag?.setVisible(false);
    // 이름판 (뒷모습 — 고물 판 가운데)
    if (dr?.plate && (n === "b" || n === "u3" || n === "q3")) {
      const pl = dr.plate;
      const k = `${this.o.key}-plate`;
      if (!this.s.textures.exists(k)) this.s.textures.addCanvas(k, pl.g.toCanvas());
      const px = Math.round(wx(v.plate[0]) - pl.g.w / 2);
      const py = Math.round(top + v.plate[1] - pl.g.h / 2);
      this.plate ??= this.s.add.image(0, 0, k).setOrigin(0, 0);
      this.plate.setTexture(k).setPosition(px, py).setVisible(true).setAlpha(a);
      const pd = depthOf(sternMy) + 0.003;
      this.setDepth(this.plate, pd);
      if (this.o.name) {
        if (!this.plateText) {
          const col = `#${pl.color.toString(16).padStart(6, "0")}`;
          this.plateText = this.s.add.text(0, 0, this.o.name.slice(0, 6), { fontFamily: '"Galmuri9", "Galmuri11", monospace', fontSize: "24px", color: col, resolution: 2 }).setOrigin(0.5, 0.5).setScale(0.25);
          if (this.plateText.displayWidth > pl.text.w) this.plateText.setScale((0.25 * pl.text.w) / this.plateText.displayWidth);
        }
        this.plateText.setPosition(px + pl.text.x + pl.text.w / 2, py + pl.text.y + pl.text.h / 2 + 0.5).setVisible(true).setAlpha(a);
        this.setDepth(this.plateText, pd + 0.001);
      }
    } else {
      this.plate?.setVisible(false);
      this.plateText?.setVisible(false);
    }
    // 갑판 가구 (같은 칸 자리를 돌린 자리에 · 방향도 돌려서)
    const seen = new Set<string>();
    for (const f of dr?.furn ?? []) {
      seen.add(f.u);
      // 동쪽 그림 자리·방향 (서쪽 옆모습용으로 돌린 가구도 동쪽 값을 같이 들고 있다 — yachtDress placeFurn e)
      const fe = f.e ?? f;
      const dir = f.row.dirs === 4 ? turnFurnDir(fe.dir, n) : fe.dir;
      const tv = on.has(f.u) ? (FURN_TOGGLE_V[f.row.id] ?? "") : "";
      const k = `${this.o.key}-tf-${f.row.id}-${dir}${f.c ? `-${f.c.slice(1)}` : ""}${tv ? `-${tv}` : ""}`;
      let art: { g: Grid; ax: number; ay: number } | null = null;
      if (!this.s.textures.exists(k)) {
        const cloth = f.row.dye ? dyeColor(f.c) : undefined;
        art = yachtShopFurniture(f.row.id as YachtShopFurnId, dir, { concept: this.o.concept, v: tv, ...(cloth !== undefined ? { dye: cloth } : {}) });
        const tx = this.s.textures.addCanvas(k, art.g.toCanvas());
        if (tx) tx.customData = { ax: art.ax, ay: art.ay };
      }
      const cd = this.s.textures.get(k).customData as { ax?: number; ay?: number };
      const ax = cd.ax ?? 0;
      const ay = cd.ay ?? 0;
      const w = yachtViewToWorld(dock, step * 22.5, fe.fx, fe.fy);
      let im = this.furn.get(f.u);
      if (!im) {
        im = this.s.add.image(0, 0, k).setOrigin(0, 0);
        this.furn.set(f.u, im);
      }
      if (im.texture.key !== k) im.setTexture(k);
      const x = Math.round(w.x - ax);
      const y = Math.round(w.y - f.lift - ay + bob);
      im.setPosition(x, y).setFlipX(flip).setVisible(true).setAlpha(a);
      this.setDepth(im, lens(W, w.y) + 0.0004);
    }
    for (const [u, im] of this.furn)
      if (!seen.has(u)) {
        im.destroy();
        this.furn.delete(u);
      }
    // 물살 (앞·뒷모습만 — 달릴 때)
    this.wakeOf(n, v, wx, top, speed, t);
    this.cur = n;
    this.visible = true;
    return true;
  }

  private readonly winMemo = new Map<TurnViewName, [number, number][]>();
  /** 밤 불빛 층에서 진한 불빛 칸 (10px 칸마다 하나 — 창·계기판·네온) */
  private winPts(n: TurnViewName, vt: ViewTex): [number, number][] {
    const have = this.winMemo.get(n);
    if (have) return have;
    const v = vt.v;
    const L = this.o.concept === "default" ? v.l0 : v.l1;
    const pal = this.pal;
    const out: [number, number][] = [];
    const G = 10;
    if (pal)
      for (let cy = 0; cy < v.h; cy += G)
        for (let cx = 0; cx < v.w; cx += G) {
          let hit: [number, number] | null = null;
          for (let y = cy; y < Math.min(v.h, cy + G) && !hit; y++)
            for (let x = cx; x < Math.min(v.w, cx + G) && !hit; x++) {
              const i = y * v.w + x;
              if (L[i] && v.sl[i] && (pal[L[i]] & 255) >= 200) hit = [x, y];
            }
          if (hit) out.push(hit);
        }
    this.winMemo.set(n, out);
    return out;
  }

  private bulbs: Phaser.GameObjects.Image[] = [];
  private bulbView: TurnViewName | null = null;
  /** 크리스마스 전구 번짐 (옆모습 bulbs처럼 작은 빛 — 장이 바뀔 때만 다시) */
  private bulbGlows(vt: ViewTex, wx: (px: number) => number, top: number): void {
    if (this.o.concept !== "christmas") return;
    const v = vt.v;
    if (this.bulbView !== v.n) {
      for (const b of this.bulbs) b.destroy();
      const cols = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff];
      this.bulbs = v.bulbs.filter(([x, y]) => x >= 0 && y >= 0 && x < v.w && y < v.h && v.sl[y * v.w + x]).map(([, , k]) => this.s.add.image(0, 0, GLOW).setDepth(DEPTH.lights).setBlendMode(Phaser.BlendModes.ADD).setScale(0.09).setTint(cols[k & 3]).setAlpha(0));
      this.bulbView = v.n;
    }
    let i = 0;
    for (const [x, y] of v.bulbs) {
      if (x < 0 || y < 0 || x >= v.w || y >= v.h || !v.sl[y * v.w + x]) continue;
      this.bulbs[i++]?.setPosition(wx(x) + 0.5, top + y + 0.5);
    }
  }

  private wakeOf(n: TurnViewName, v: TurnView, wx: (px: number) => number, top: number, speed: number, t: number): void {
    const run = speed >= 4 && (n === "f" || n === "b");
    if (!run) {
      this.wake?.setVisible(false);
      this.bowSpray?.setVisible(false);
      return;
    }
    const id = (this.o.gear?.wake ?? "yw_basic") as YachtWakeId;
    const wid = YACHT_WAKE_IDS.includes(id) ? id : "yw_basic";
    const frame = Math.floor(t / 160) % 2;
    // 고물 반폭 (지도 px — 배 폭 D/C의 반)
    const hw = (this.data?.D ?? 30) / YACHT_VIEW_C / 2;
    const k = `yacht-twake-${wid}-${n}-${Math.round(hw)}-${this.o.tier}-${frame}`;
    if (!this.s.textures.exists(k)) {
      const w = turnWake(wid, n === "b" ? "b" : "f", hw, this.o.tier, frame);
      const tx = this.s.textures.addCanvas(k, w.g.toCanvas());
      if (tx) tx.customData = { ax: w.ax, ay: w.ay };
      if (w.bow) {
        const tb = this.s.textures.addCanvas(`${k}-bow`, w.bow.g.toCanvas());
        if (tb) tb.customData = { ax: w.bow.ax, ay: w.bow.ay };
      }
    }
    const cd = this.s.textures.get(k).customData as { ax: number; ay: number };
    const al = Math.min(1, 0.3 + speed / 70) * this.alpha;
    this.wake ??= this.s.add.image(0, 0, k).setOrigin(0, 0).setDepth(this.o.deckDepth - 9);
    this.wake.setTexture(k).setPosition(Math.round(wx(v.stern[0]) - cd.ax), Math.round(top + v.stern[1] - cd.ay)).setVisible(true).setAlpha(al);
    if (n === "f" && this.s.textures.exists(`${k}-bow`)) {
      const cb = this.s.textures.get(`${k}-bow`).customData as { ax: number; ay: number };
      this.bowSpray ??= this.s.add.image(0, 0, `${k}-bow`).setOrigin(0, 0).setDepth(this.o.deckDepth - 9);
      this.bowSpray.setTexture(`${k}-bow`).setPosition(Math.round(wx(v.bow[0]) - cb.ax), Math.round(top + v.bow[1] - cb.ay)).setVisible(true).setAlpha(al);
    } else this.bowSpray?.setVisible(false);
  }

  /** 12/14 이 프레임 특수 색 덮개 모습 (부위마다 — 없거나 안 보이면 null) */
  private fxFrame(t: number): ({ tint: number; alpha: number; add: boolean } | null)[] {
    return (this.o.fx ?? []).map((f) => {
      const { layer } = yachtFxAt(f, t, this.o.salt ?? 0, this.dark > YACHT_FX_NIGHT, this.o.reduced === true);
      return layer && layer.alpha > 0.01 ? layer : null;
    });
  }

  private fxImg(j: number, i: number): Phaser.GameObjects.Image {
    while (this.fxImgs.length <= j) this.fxImgs.push([]);
    const list = this.fxImgs[j];
    while (list.length <= i) list.push(this.s.add.image(0, 0, "__DEFAULT").setOrigin(0, 0).setVisible(false));
    return list[i];
  }

  private fxGlint(vt: ViewTex, wx: (px: number) => number, top: number, dz: number, t: number): void {
    const night = this.dark > YACHT_FX_NIGHT;
    (this.o.fx ?? []).forEach((f, j) => {
      const ft = vt.fx[j];
      while (this.fxGlints.length <= j) this.fxGlints.push(this.s.add.image(0, 0, TEX.spark).setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
      const gi = this.fxGlints[j];
      if (!ft) {
        if (gi.visible) gi.setVisible(false);
        return;
      }
      if (night) for (const q of ft.glow) this.lightsWorld.push({ x: wx(q.x) + 0.5, y: top + q.y + 3, r: 16, a: 0.4 });
      const { glint } = yachtFxAt(f, t, this.o.salt ?? 0, night, this.o.reduced === true);
      const q = glint.k > 0.05 ? fxSpot(ft.pixels, vt.v.w, glint.pick) : null;
      if (!q) {
        if (gi.visible) gi.setVisible(false);
        return;
      }
      gi.setPosition(wx(q.x) + 0.5, top + q.y + 0.5)
        .setScale(0.5 + 0.6 * glint.k)
        .setAlpha(Math.min(1, glint.k) * this.alpha)
        .setDepth((Number.isFinite(dz) ? dz : this.o.deckDepth) + 0.006)
        .setVisible(true);
    });
  }

  /** 밤: 불빛 층 · 번짐 (어둠 0~1) */
  night(dark: number): void {
    this.dark = dark;
    const la = Math.min(1, dark * 1.4) * this.alpha;
    for (const im of this.lits) if (im.visible && im.alpha !== la) im.setAlpha(la);
    for (const l of this.lamps) l.img.setAlpha(this.visible ? (0.05 + 0.8 * dark) * this.alpha : 0);
    const t = Date.now() / 1000;
    this.bulbs.forEach((b, i) => b.setAlpha(this.visible ? (0.3 + 0.65 * dark) * this.alpha * ((Math.floor(t * 2.5) + i) % 3 ? 1 : 0.35) : 0));
  }

  /** 먼바다 멀리 흐리게 (불투명도) */
  setAlpha(a: number): void {
    this.alpha = a;
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    for (const im of [...this.bodies, ...this.lits, ...this.fxImgs.flat(), ...this.fxGlints]) im.setVisible(false);
    for (const l of this.lamps) l.img.setAlpha(0);
    for (const b of this.bulbs) b.setAlpha(0);
    for (const im of this.furn.values()) im.setVisible(false);
    this.flag?.setVisible(false);
    this.plate?.setVisible(false);
    this.plateText?.setVisible(false);
    this.wake?.setVisible(false);
    this.bowSpray?.setVisible(false);
    this.lightsWorld = [];
  }

  get shown(): boolean {
    return this.visible;
  }

  destroy(): void {
    for (const im of [...this.bodies, ...this.lits, ...this.fxImgs.flat(), ...this.fxGlints]) im.destroy();
    this.fxImgs.length = 0;
    this.fxGlints.length = 0;
    for (const l of this.lamps) l.img.destroy();
    for (const b of this.bulbs) b.destroy();
    this.bulbs = [];
    for (const im of this.furn.values()) im.destroy();
    this.flag?.destroy();
    this.plate?.destroy();
    this.plateText?.destroy();
    this.wake?.destroy();
    this.bowSpray?.destroy();
    this.bodies.length = 0;
    this.lits.length = 0;
    this.lamps = [];
    this.furn.clear();
  }
}
