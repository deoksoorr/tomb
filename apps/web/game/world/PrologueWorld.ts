import * as Phaser from "phaser";
import { ambientCount, PRO_T, PRO_THEME_COLORS, type ProTheme } from "@/lib/prologue";
import type { Player } from "../entities/Player";
import type { CameraRig } from "./CameraRig";
import type { Sfx } from "./Sfx";

// 12/2 프롤로그 월드 쪽 (운영자 확인 시안 ~/Desktop/목요일작업/프롤로그/스크립트/page.js 를 옮김).
// 시계는 화면(components/overlay/Prologue)이 갖고 bridge "prologue:frame"으로 시각 t(초)를 보낸다 → frame(t)가 그 시각의 모습을 그린다
// (거의 t만의 함수라 눌러서 앞으로 건너뛰어도 맞는다). 끝나면 destroy()가 만든 것을 모두 치우고 카메라·이름표·내 캐릭터를 되돌린다.
//  ② 묘역 언덕: 눈(테마) 속에서 떠오르고 관리인이 오른쪽에서 걸어온다
//  ③ 카메라가 잡화점 앞 → 모닥불 광장으로 내려가며 창·등불이 하나씩 켜진다
//  ④ 진짜 게임 화면: 내 캐릭터 옆에 관리인 (대화 창은 화면 쪽)

export type ProWorldHost = {
  scene: Phaser.Scene;
  rig: CameraRig;
  player: Player;
  sfx: Sfx;
  reduced: boolean;
  phone: boolean;
  theme: ProTheme;
};

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hsh = (i: number, j: number) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const vn = (x: number, y: number, sc: number) => {
  const fx = x / sc,
    fy = y / sc,
    i = Math.floor(fx),
    j = Math.floor(fy),
    u = fx - i,
    v = fy - j;
  const a = hsh(i, j),
    b = hsh(i + 1, j),
    c = hsh(i, j + 1),
    e = hsh(i + 1, j + 1);
  const su = u * u * (3 - 2 * u),
    sv = v * v * (3 - 2 * v);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + e) * su * sv;
};
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hexRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const;

/** 관리인 몸 색 (키다리 유령) */
export const MANAGER_COLOR = "#86a07a";
const FW = 20;
const FH = 28;
const COLS = 28;
const HILL = { x: 128, y: 136 };

type AnyObj = Phaser.GameObjects.GameObject & {
  type: string;
  texture?: Phaser.Textures.Texture;
  frame?: Phaser.Textures.Frame;
  depth: number;
  x: number;
  y: number;
  alpha: number;
  cameraFilter: number;
  fontData?: unknown;
  list?: AnyObj[];
  setAlpha?: (a: number) => unknown;
};
type Light = { img: Phaser.GameObjects.Image; x: number; y: number; gl: { o: Phaser.GameObjects.Image; a: number }[]; seen: number; ci: number; j: number };

/** 관리인: 키다리 몸에 남색 모자+금띠·목걸이 명찰·노란 완장 (실루엣 안에서만 칠한다 → 잘림 없음). 12/3 광장 상주 관리인(world/ManagerView)도 같은 그림 */
export function bakeManager(scene: Phaser.Scene, baseKey: string): string {
  const key = "pro-mgr";
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(baseKey).getSourceImage() as HTMLCanvasElement | HTMLImageElement;
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const x = c.getContext("2d")!;
  x.drawImage(src, 0, 0);
  const id = x.getImageData(0, 0, c.width, c.height),
    d = id.data,
    CW = c.width;
  const A = (px: number, py: number) => d[(py * CW + px) * 4 + 3];
  const lum = (px: number, py: number) => {
    const i = (py * CW + px) * 4;
    return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  };
  const tan = (px: number, py: number) => {
    const i = (py * CW + px) * 4;
    return d[i + 3] > 0 && d[i] > 150 && d[i + 1] > 125 && d[i + 2] < 160 && d[i] - d[i + 2] > 30;
  };
  const set = (px: number, py: number, h: string) => {
    const i = (py * CW + px) * 4;
    const [r, g, b] = hexRgb(h);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = 255;
  };
  const cols = Math.floor(src.width / FW);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < cols; col++) {
      const X = col * FW,
        Y = row * FH;
      const op = (xx: number, yy: number) => xx >= 0 && xx < FW && yy >= 0 && yy < FH && A(X + xx, Y + yy) > 0;
      let top = -1;
      for (let yy = 0; yy < FH && top < 0; yy++)
        for (let xx = 0; xx < FW; xx++)
          if (op(xx, yy)) {
            top = yy;
            break;
          }
      if (top < 0) continue;
      const edges = (yy: number) => {
        let l = -1,
          r = -1;
        for (let xx = 0; xx < FW; xx++)
          if (op(xx, yy)) {
            if (l < 0) l = xx;
            r = xx;
          }
        return [l, r] as const;
      };
      // 모자: 고깔 윗부분을 남색, 아래 한 줄은 금띠
      const capB = top + 6;
      for (let yy = top; yy <= capB; yy++)
        for (let xx = 0; xx < FW; xx++) {
          if (!op(xx, yy)) continue;
          const L = lum(X + xx, Y + yy);
          if (L < 60) continue;
          if (yy === capB) set(X + xx, Y + yy, L > 120 ? "#e2bb57" : "#a8822f");
          else set(X + xx, Y + yy, L > 150 ? "#52669a" : L > 105 ? "#3a4a78" : "#2a3558");
        }
      {
        const [l, r] = edges(top + 4);
        const ex = row === 1 ? l + 2 : row === 2 ? r - 2 : (l + r) >> 1;
        if (row !== 3 && op(ex, top + 4) && lum(X + ex, Y + top + 4) >= 40) set(X + ex, Y + top + 4, "#ffd76a");
      }
      // 목걸이 명찰 (뒷모습은 끈만)
      let cb = -1;
      for (let yy = 12; yy < 20 && cb < 0; yy++) {
        let n = 0;
        for (let xx = 0; xx < FW; xx++) if (tan(X + xx, Y + yy)) n++;
        if (n >= 3) cb = yy;
      }
      if (cb < 0) cb = 15;
      const [l1, r1] = edges(cb + 2);
      const bx = row === 0 ? (l1 + r1) >> 1 : row === 1 ? l1 + 3 : r1 - 3;
      const put = (xx: number, yy: number, h: string) => {
        if (op(xx, yy)) set(X + xx, Y + yy, h);
      };
      if (row === 0) {
        put(bx - 2, cb + 1, "#c8443c");
        put(bx + 2, cb + 1, "#c8443c");
        put(bx - 1, cb + 2, "#c8443c");
        put(bx + 1, cb + 2, "#c8443c");
      } else if (row !== 3) {
        const sg = row === 1 ? 1 : -1;
        put(bx + sg, cb + 1, "#c8443c");
        put(bx + sg, cb + 2, "#c8443c");
      }
      if (row !== 3) {
        for (let xx = -1; xx <= 1; xx++) {
          put(bx + xx, cb + 3, "#4f86d8");
          put(bx + xx, cb + 4, "#f4f1e6");
          put(bx + xx, cb + 5, "#f4f1e6");
        }
        put(bx, cb + 4, "#6d7890");
        for (let xx = -1; xx <= 1; xx++) put(bx + xx, cb + 6, "#3a3f52");
      } else {
        for (let xx = 0; xx < FW; xx++) if (tan(X + xx, Y + cb)) set(X + xx, Y + cb, "#c8443c");
      }
      // 완장 (노랑 + 빨간 줄)
      const ay = cb + 3;
      const [la, ra] = edges(ay);
      const ax = row === 2 || row === 3 ? la + 1 : ra - 3;
      for (let xx = 0; xx < 3; xx++) {
        put(ax + xx, ay, "#f0c93e");
        put(ax + xx, ay + 1, "#c9a12a");
      }
      put(ax + 1, ay, "#d6402f");
    }
  x.putImageData(id, 0, 0);
  const tex = scene.textures.addCanvas(key, c)!;
  for (let row = 0; row < 4; row++) for (let col = 0; col < cols; col++) tex.add(row * COLS + col, 0, col * FW, row * FH, FW, FH);
  return key;
}

/** 클립보드 (7×9) — 12/3 광장 상주 관리인(world/ManagerView)도 들고 있다 */
export function bakeBoard(scene: Phaser.Scene): string {
  const key = "pro-board";
  if (scene.textures.exists(key)) return key;
  const c = document.createElement("canvas");
  c.width = 7;
  c.height = 9;
  const x = c.getContext("2d")!;
  const r = (a: number, b: number, w: number, h: number, col: string) => {
    x.fillStyle = col;
    x.fillRect(a, b, w, h);
  };
  r(0, 1, 7, 8, "#2a1a10");
  r(1, 2, 5, 6, "#9a6a3a");
  r(1, 3, 5, 5, "#ece6d6");
  r(2, 4, 3, 1, "#8a8a9a");
  r(2, 6, 2, 1, "#8a8a9a");
  r(2, 0, 3, 2, "#2a1a10");
  r(3, 1, 1, 1, "#c8ccd8");
  scene.textures.addCanvas(key, c);
  return key;
}

/** 12/2 이야기 대화 창 얼굴 (관리인 앞모습 머리 20×17, data URL) — 프롤로그 밖에서도 (components/overlay/StoryTalk) */
export function managerFaceUrl(scene: Phaser.Scene, managerBase: string): string | null {
  const key = bakeManager(scene, managerBase);
  const fr = scene.textures.getFrame(key, 0);
  if (!fr) return null;
  const c = document.createElement("canvas");
  c.width = 20;
  c.height = 17;
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  x.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY + 2, 20, 17, 0, 0, 20, 17);
  return c.toDataURL();
}

export class PrologueWorld {
  /** 밤 어둠 배율 (언덕이 보이게 조금 덜어 낸다 — WorldScene.updateLighting이 곱한다) */
  darkK = 1;
  private readonly s: Phaser.Scene;
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private ready = false;
  private ended = false;
  private prevT = -1;
  private me?: Phaser.GameObjects.Sprite;
  private mgr?: Phaser.GameObjects.Sprite;
  private board?: Phaser.GameObjects.Image;
  private puff?: Phaser.GameObjects.Graphics;
  private amb?: Phaser.GameObjects.Graphics;
  private meKey = "";
  private mgrKey = "";
  /** 프롤로그 동안 만든 것 (끝나면 치운다) */
  private readonly made: Phaser.GameObjects.GameObject[] = [];
  private readonly madeTex: string[] = [];
  /** 이 카메라에서 숨긴 것 (이름표·말풍선·안내 화살표) */
  private readonly hidden = new Set<AnyObj>();
  private readonly lights: Light[] = [];
  private scanAt = 0;
  private readonly ambP = Array.from({ length: 70 }, (_, i) => ({ x: hsh(i, 1), y: hsh(i, 2), sp: 0.5 + hsh(i, 3), ph: hsh(i, 4) * 6.28 }));

  constructor(private readonly h: ProWorldHost) {
    this.s = h.scene;
    this.cam = h.scene.cameras.main;
  }

  /** 대화 창 얼굴 (관리인 앞모습 머리 20×17, data URL) */
  face(): string | null {
    if (!this.mgrKey) return null;
    const fr = this.s.textures.getFrame(this.mgrKey, 0);
    const c = document.createElement("canvas");
    c.width = 20;
    c.height = 17;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    x.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY + 2, 20, 17, 0, 0, 20, 17);
    return c.toDataURL();
  }

  /** 첫 프레임 전에 불러 관리인 텍스처를 굽는다 (얼굴을 미리 내보내려고) */
  prepare(managerBase: string): void {
    this.mgrKey = bakeManager(this.s, managerBase);
  }

  private hideObj(o: AnyObj): void {
    if (this.hidden.has(o)) return;
    this.hidden.add(o);
    o.cameraFilter |= this.cam.id;
  }

  /** 이름표·말풍선·안내 화살표·반짝이를 이 카메라에서 뺀다 (게임이 다시 보이게 해도 안 그려진다). 몇 프레임에 한 번 */
  private hideLabels(force = false): void {
    const now = performance.now();
    if (!force && now - this.scanAt < 250) return;
    this.scanAt = now;
    const walk = (list: AnyObj[]) => {
      for (const o of list) {
        if (o.list) walk(o.list);
        const k = o.texture?.key ?? "";
        if (
          /Text/.test(o.type) ||
          o.fontData ||
          (k && (/guide-arrow|marker|hint|plus/i.test(k) || (o.type === "Image" && (k === "fx-spark" || k === "forage-fx-star" || (o.depth >= 100200 && o.depth < 100300 && /^[0-9a-f]{8}-/.test(k))))))
        )
          this.hideObj(o);
      }
    };
    walk(this.s.children.list as AnyObj[]);
  }

  private add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.made.push(o);
    return o;
  }

  private setup(): void {
    this.ready = true;
    const { player: pl, theme } = this.h;
    this.darkK = 0.72;
    this.meKey = pl.sprite.texture.key;
    if (!this.mgrKey) return;
    const board = bakeBoard(this.s);
    pl.view.setVisible(false);
    this.me = this.add(this.s.add.sprite(HILL.x, HILL.y, this.meKey, 0).setOrigin(0.5, 27 / 28).setDepth(HILL.y).setVisible(false));
    this.mgr = this.add(this.s.add.sprite(-100, HILL.y, this.mgrKey, 28).setOrigin(0.5, 27 / 28).setDepth(HILL.y));
    this.board = this.add(this.s.add.image(-100, HILL.y, board).setOrigin(0.5, 1).setDepth(HILL.y + 1));
    this.puff = this.add(this.s.add.graphics().setDepth(HILL.y + 2));
    if (theme === "snow") {
      this.makeSnow();
      this.makeCaps();
    }
    this.makeLights();
    this.amb = this.add(this.s.add.graphics().setDepth(1e6));
    this.hideLabels(true);
  }

  /** 묘역 눈: 땅 위 눈 덮개 (점묘 디더) + 관리인이 온 발자국 */
  private makeSnow(): void {
    const GW = 340,
      GH = 300;
    const g0 = this.s.children.list.find((o) => (o as AnyObj).texture?.key === "ground2-0-0") as Phaser.GameObjects.Image | undefined;
    const gc = document.createElement("canvas");
    gc.width = GW;
    gc.height = GH;
    const gx = gc.getContext("2d", { willReadFrequently: true })!;
    let gd: Uint8ClampedArray | null = null,
      mean = 0;
    if (g0) {
      const src = g0.texture.getSourceImage() as CanvasImageSource & { width: number; height: number };
      gx.imageSmoothingEnabled = false;
      gx.drawImage(src, g0.x - g0.displayOriginX * g0.scaleX, g0.y - g0.displayOriginY * g0.scaleY, src.width * g0.scaleX, src.height * g0.scaleY);
      gd = gx.getImageData(0, 0, GW, GH).data;
    }
    const L = new Float32Array(GW * GH);
    if (gd) {
      for (let i = 0; i < GW * GH; i++) {
        L[i] = gd[i * 4] * 0.3 + gd[i * 4 + 1] * 0.59 + gd[i * 4 + 2] * 0.11;
        mean += L[i];
      }
      mean /= GW * GH;
    }
    const D = new Float32Array(GW * GH),
      M = new Uint8Array(GW * GH);
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        const i = y * GW + x;
        let dd = (0.65 * vn(x, y, 22) + 0.35 * vn(x + 91, y + 37, 7) - 0.3) * 2.6;
        if (gd && L[i] > mean + 5) dd = dd * 0.6 - 0.12; // 길은 얇게
        dd *= Math.min(clamp((GW - x) / 70), clamp((GH - y) / 60));
        D[i] = dd;
        M[i] = dd > 0.5 + (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.35 ? 1 : 0;
      }
    const prints: [number, number][] = [];
    for (let x = 152, k = 0; x < 320; x += 4, k++) prints.push([x, 134 + (k % 2) * 2]);
    for (let y = 152, k = 0; y < 280; y += 4, k++) prints.push([141 + (k % 2) * 2, y]);
    for (const [px, py] of prints)
      for (let yy = -2; yy <= 2; yy++)
        for (let xx = -2; xx <= 3; xx++) {
          const xi = px + xx,
            yi = py + yy;
          if (xi >= 0 && xi < GW && yi >= 0 && yi < GH) {
            M[yi * GW + xi] = 1;
            D[yi * GW + xi] = Math.max(D[yi * GW + xi], 0.62);
          }
        }
    const oc = document.createElement("canvas");
    oc.width = GW;
    oc.height = GH;
    const o2 = oc.getContext("2d")!;
    const od = o2.createImageData(GW, GH),
      q = od.data;
    const put = (i: number, h: string) => {
      const [r, g, b] = hexRgb(h);
      q[i * 4] = r;
      q[i * 4 + 1] = g;
      q[i * 4 + 2] = b;
      q[i * 4 + 3] = 255;
    };
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        const i = y * GW + x;
        if (!M[i]) continue;
        const below = y + 1 < GH ? M[i + GW] : 1;
        if (!below) put(i, "#a7b1c6");
        else if (D[i] > 0.85 + (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.3) put(i, "#e9eef6");
        else put(i, "#cfd6e3");
      }
    for (const [px, py] of prints) {
      if (px + 1 >= GW || py + 1 >= GH) continue;
      put(py * GW + px, "#8994ae");
      put((py + 1) * GW + px, "#a0aac0");
    }
    o2.putImageData(od, 0, 0);
    const key = "pro-snow";
    if (!this.s.textures.exists(key)) {
      this.s.textures.addCanvas(key, oc);
      this.madeTex.push(key);
    }
    this.add(this.s.add.image(0, 0, key).setOrigin(0, 0).setDepth(-60000));
  }

  /** 묘비·촛대·울타리 윗면에 눈 (불꽃 제외) */
  private makeCaps(): void {
    const RE = /^(grave-|gy-candle|gy-fence|gy-old|gy-hunt-sign|prop-bench|life-telescope|prop-dead|prop-cairn|sky-sign)/;
    for (const raw of [...this.s.children.list]) {
      const o = raw as unknown as Phaser.GameObjects.Image;
      if (!o.texture || !RE.test(o.texture.key) || o.x > 360 || o.y > 320 || o.depth > 9e4) continue;
      const fr = o.frame;
      const ck = `pro-cap-${o.texture.key}-${fr.name}`;
      if (!this.s.textures.exists(ck)) {
        const w = fr.cutWidth,
          h = fr.cutHeight;
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const x = c.getContext("2d", { willReadFrequently: true })!;
        x.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, w, h, 0, 0, w, h);
        const sd = x.getImageData(0, 0, w, h).data;
        const od = x.createImageData(w, h),
          q = od.data;
        const a = (xx: number, yy: number) => xx >= 0 && xx < w && yy >= 0 && yy < h && sd[(yy * w + xx) * 4 + 3] > 0;
        const warm = (xx: number, yy: number) => {
          const i = (yy * w + xx) * 4;
          return sd[i] > 180 && sd[i + 1] > 110 && sd[i + 2] < 150;
        };
        const topE = (xx: number, yy: number) => a(xx, yy) && !a(xx, yy - 1) && !warm(xx, yy);
        const put = (xx: number, yy: number, hx: string) => {
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) return;
          const i = (yy * w + xx) * 4;
          const [r, g, b] = hexRgb(hx);
          q[i] = r;
          q[i + 1] = g;
          q[i + 2] = b;
          q[i + 3] = 255;
        };
        for (let yy = 0; yy < h; yy++)
          for (let xx = 0; xx < w; xx++) {
            if (!topE(xx, yy) || !(topE(xx - 1, yy) || topE(xx + 1, yy))) continue;
            if (yy > 0) put(xx, yy - 1, "#1f2538");
            put(xx, yy, "#eef3ff");
            if (a(xx, yy + 1) && !warm(xx, yy + 1) && (xx * 7 + yy) % 3) put(xx, yy + 1, "#c4cee3");
          }
        x.clearRect(0, 0, w, h);
        x.putImageData(od, 0, 0);
        this.s.textures.addCanvas(ck, c);
        this.madeTex.push(ck);
      }
      this.add(this.s.add.image(o.x, o.y, ck).setOrigin(o.originX, o.originY).setScale(o.scaleX, o.scaleY).setFlip(o.flipX, o.flipY).setDepth(o.depth + 0.01));
    }
  }

  /** 창·등불이 하나씩 켜진다: 따뜻한 밝은 칸을 찾아 꺼진 유리로 덮었다가 걷는다 */
  private makeLights(): void {
    const KEYS = /^(shop-hut|world-lottery-kiosk|place-office|prop-street-lamp|prop-lantern|office-stall-default|season-stall-default|mungnyang-stall-default)$/;
    const glows = this.s.children.list.filter((o) => (o as AnyObj).texture?.key === "fx-glow") as Phaser.GameObjects.Image[];
    const taken = new Set<Phaser.GameObjects.Image>();
    for (const raw of [...this.s.children.list]) {
      const o = raw as unknown as Phaser.GameObjects.Image;
      if (!o.texture || !KEYS.test(o.texture.key) || o.x < 380 || o.x > 1010 || o.y < 40 || o.y > 640 || o.depth > 9e4) continue;
      const fr = o.frame,
        w = fr.cutWidth,
        h = fr.cutHeight;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(fr.source.image as CanvasImageSource, fr.cutX, fr.cutY, w, h, 0, 0, w, h);
      const sd = x.getImageData(0, 0, w, h).data;
      const hot = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const r = sd[i * 4],
          g = sd[i * 4 + 1],
          b = sd[i * 4 + 2];
        if (sd[i * 4 + 3] > 0 && r >= 190 && g >= 130 && b <= 175 && r - b >= 55) hot[i] = 1;
      }
      const lab = new Int32Array(w * h).fill(-1);
      const comps: number[][] = [];
      for (let i = 0; i < w * h; i++) {
        if (!hot[i] || lab[i] >= 0) continue;
        const st = [i];
        lab[i] = comps.length;
        const px: number[] = [];
        while (st.length) {
          const j = st.pop()!;
          px.push(j);
          const jx = j % w,
            jy = (j / w) | 0;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const nx = jx + dx,
                ny = jy + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              const k = ny * w + nx;
              if (hot[k] && lab[k] < 0) {
                lab[k] = comps.length;
                st.push(k);
              }
            }
        }
        if (px.length >= 2) comps.push(px);
      }
      comps.sort((p, q) => (p[0] % w) - (q[0] % w));
      comps.forEach((px, ci) => {
        let x0 = 1e9,
          y0 = 1e9,
          x1 = -1,
          y1 = -1;
        for (const j of px) {
          const jx = j % w,
            jy = (j / w) | 0;
          x0 = Math.min(x0, jx);
          y0 = Math.min(y0, jy);
          x1 = Math.max(x1, jx);
          y1 = Math.max(y1, jy);
        }
        const cw = x1 - x0 + 1,
          chh = y1 - y0 + 1;
        const cc = document.createElement("canvas");
        cc.width = cw;
        cc.height = chh;
        const cx2 = cc.getContext("2d")!;
        for (const j of px) {
          const jx = j % w,
            jy = (j / w) | 0;
          cx2.fillStyle = sd[j * 4] + sd[j * 4 + 1] > 440 ? "#2c2a3e" : "#211f30";
          cx2.fillRect(jx - x0, jy - y0, 1, 1);
        }
        const key = `pro-unlit-${o.texture.key}-${fr.name}-${ci}-${Math.round(o.x)}-${Math.round(o.y)}`;
        if (!this.s.textures.exists(key)) {
          this.s.textures.addCanvas(key, cc);
          this.madeTex.push(key);
        }
        const left = o.x - o.originX * w * o.scaleX,
          topY = o.y - o.originY * h * o.scaleY;
        const wx = left + (o.flipX ? w - x1 - 1 : x0) * o.scaleX,
          wy = topY + y0 * o.scaleY;
        const img = this.add(this.s.add.image(wx, wy, key).setOrigin(0, 0).setScale(o.scaleX, o.scaleY).setFlipX(!!o.flipX).setDepth(o.depth + 0.002));
        const cxw = wx + (cw * o.scaleX) / 2,
          cyw = wy + (chh * o.scaleY) / 2;
        const gl = glows.filter((g2) => Math.hypot(g2.x - cxw, g2.y - cyw) < 14 && !taken.has(g2));
        for (const g2 of gl) taken.add(g2);
        this.lights.push({ img, x: cxw, y: cyw, gl: gl.map((g2) => ({ o: g2, a: g2.alpha })), seen: -1, ci, j: hsh(Math.round(cxw), Math.round(cyw)) });
      });
    }
  }

  private updateLights(t: number, all = false): void {
    const v = this.cam.worldView,
      mx = v.width * 0.12,
      my = v.height * 0.12;
    for (const L of this.lights) {
      if (L.seen < 0 && (all || (t >= PRO_T.descend && L.x > v.x + mx && L.x < v.right - mx && L.y > v.y + my && L.y < v.bottom - my))) L.seen = all ? t - 5 : t;
      const on = L.seen < 0 ? 0 : t - (L.seen + 0.35 + L.ci * 0.3 + L.j * 0.45);
      const cover = on < 0 ? 1 : on < 0.08 ? 0 : on < 0.16 ? 0.75 : 0;
      L.img.setAlpha(cover).setVisible(cover > 0.01);
      const ga = on < 0 ? 0 : on < 0.08 ? 1 : on < 0.16 ? 0.25 : 1 + 0.5 * clamp(1 - (on - 0.16) / 0.6);
      for (const g of L.gl) g.o.setAlpha(g.a * ga);
    }
  }

  /** 맵 위 떠다니는 것 (눈송이·먼지) — 폰은 줄이고, 움직임 줄이기면 없다 */
  private drawAmb(t: number): void {
    const amb = this.amb;
    if (!amb) return;
    amb.clear();
    const { theme, phone, reduced } = this.h;
    const n = ambientCount(theme, phone, reduced);
    const col = PRO_THEME_COLORS[theme].amb;
    const v = this.cam.worldView;
    for (let i = 0; i < n; i++) {
      const p = this.ambP[i];
      let x: number, y: number, a: number;
      if (theme === "snow") {
        x = v.x + ((((p.x * v.width + Math.sin(t * 1.1 * p.sp + p.ph) * 3) % v.width) + v.width) % v.width);
        y = v.y + ((p.y * v.height + t * (9 + 9 * p.sp)) % v.height);
        a = 0.55 + (0.45 * p.sp) / 1.5;
      } else {
        x = v.x + ((p.x * v.width + t * 2 * p.sp) % v.width);
        y = v.y + p.y * v.height + Math.sin(t * 0.6 + p.ph) * 3;
        a = 0.35;
      }
      amb.fillStyle(col[i % 2], a);
      amb.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  private frameOf(sprite: Phaser.GameObjects.Sprite, dir: number, col: number, n: number, fps: number, t: number): void {
    sprite.setFrame(dir * COLS + col + (Math.floor(t * fps) % n));
  }

  private look(x: number, y: number, zoom: number): void {
    this.h.rig.cinematic({ x, y, zoom }, true);
  }

  /** 소리 (지나간 시각만 한 번) */
  private sounds(t: number): void {
    const p = this.prevT;
    this.prevT = t;
    if (p < 0 || t < p) return;
    const hit = (x: number) => p < x && t >= x;
    const sfx = this.h.sfx;
    if (hit(5.2)) sfx.play("clack", 0.3); // 03:00 → 03:01
    if (hit(10.3)) sfx.bell(0.3); // 흰 빛
    if (hit(PRO_T.rise)) {
      if (this.h.theme === "snow") sfx.snow("land", 0.5);
      else sfx.play("bubble", 0.35);
    }
    if (hit(19.6)) sfx.play("say", 0.35);
    if (hit(PRO_T.end)) sfx.bell(0.2);
  }

  frame(t: number): void {
    this.sounds(t);
    if (t < PRO_T.worldIn) return;
    if (!this.ready) this.setup();
    if (!this.me || !this.mgr || !this.board || !this.puff) return;
    this.hideLabels();
    if (t >= PRO_T.end) return this.endView(t);
    const { phone, reduced, theme } = this.h;
    const me = this.me,
      mgr = this.mgr,
      board = this.board,
      puff = this.puff;
    const Z3 = phone ? 4 : 5;
    const C3 = phone ? { x: 138, y: 132 } : { x: 146, y: 128 };
    const C4 = phone ? { x: 712, y: 470, z: 2 } : { x: 720, y: 455, z: 2.5 };
    if (t < PRO_T.descend) {
      // 장면 2·3: 언덕에서 떠오르기 → 관리인이 걸어온다
      this.look(C3.x, C3.y, Z3);
      const rise = ease((t - PRO_T.rise) / 2.0);
      const sink = Math.round((1 - rise) * 26);
      const fl = rise >= 1 && !reduced ? Math.round(Math.sin((t - 17.6) * 2.4) * 1) - 1 : 0;
      me.setPosition(HILL.x, HILL.y + Math.round(sink * 0.45) + fl)
        .setAlpha(clamp(rise * 1.3))
        .setVisible(t > PRO_T.rise);
      let dir = 0;
      if (t > 18.0 && t < 18.7) dir = 1;
      else if (t > 18.7 && t < 19.4) dir = 2;
      else if (t > 21.4) dir = 2;
      this.frameOf(me, dir, 0, 2, 2, t);
      puff.clear();
      if (t > PRO_T.rise && t < 18.2 && !reduced) {
        const k = (t - PRO_T.rise) / 2.6;
        const pc = PRO_THEME_COLORS[theme].puff;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + i;
          const d = 4 + k * (6 + (i % 4) * 2);
          puff.fillStyle(pc[0], 1 - k);
          puff.fillRect(Math.round(HILL.x + Math.cos(a) * d), Math.round(HILL.y - 1 + Math.sin(a) * d * 0.4 - Math.sin(k * Math.PI) * (2 + (i % 3))), 1, 1);
        }
        puff.fillStyle(pc[1], 0.6 * (1 - k));
        puff.fillEllipse(HILL.x, HILL.y, 16, 4);
      }
      const X0 = phone ? 200 : 290,
        X1 = HILL.x + 20;
      const w = clamp((t - 18.4) / 2.6);
      const mx = Math.round(lerp(X0, X1, w));
      mgr.setPosition(mx, HILL.y);
      if (w > 0 && w < 1) this.frameOf(mgr, 1, 2, 4, 8, t);
      else this.frameOf(mgr, 1, 0, 2, 2, t);
      board.setPosition(mx - 9, HILL.y - 5 + (w > 0 && w < 1 && Math.floor(t * 8) % 2 ? 1 : 0));
    } else {
      // 장면 4: 언덕 → 잡화점 앞 → 모닥불 광장 (움직임 줄이기면 미끄러지지 않고 끊어서)
      const MID = phone ? { x: 548, y: 170, z: 2.6 } : { x: 520, y: 150, z: 3 };
      const step = (k: number) => (reduced ? (k < 0.5 ? 0 : 1) : k);
      const k1 = step(ease((t - PRO_T.descend) / 2.4)),
        k2 = step(ease((t - 25.4) / 2.6));
      if (t < 25.4) this.look(lerp(C3.x, MID.x, k1), lerp(C3.y, MID.y, k1), lerp(Z3, MID.z, k1));
      else this.look(lerp(MID.x, C4.x, k2), lerp(MID.y, C4.y, k2), lerp(MID.z, C4.z, k2));
      puff.clear();
      this.frameOf(me, 0, 0, 2, 2, t);
      this.frameOf(mgr, 1, 0, 2, 2, t);
    }
    this.updateLights(t);
    this.drawAmb(t);
  }

  /** 진짜 게임 화면: 내 캐릭터(제자리) + 오른쪽 옆에 관리인, 기본 줌으로 */
  private endView(t: number): void {
    const pl = this.h.player;
    const mgr = this.mgr!,
      board = this.board!;
    if (!this.ended) {
      this.ended = true;
      this.me?.setVisible(false);
      this.puff?.clear();
      pl.view.setVisible(true);
      this.h.rig.cinematic(null, true);
      this.darkK = 1;
    }
    const ex = pl.x,
      ey = pl.y;
    mgr.setPosition(ex + 22, ey).setDepth(ey);
    this.frameOf(mgr, 1, 0, 2, 2, t);
    board.setPosition(ex + 13, ey - 5).setDepth(ey + 1);
    this.updateLights(t, true);
    this.drawAmb(t);
  }

  /** 끝: 만든 것을 치우고 숨긴 것·카메라·어둠을 되돌린다 */
  destroy(): void {
    for (const o of this.made) o.destroy();
    this.made.length = 0;
    for (const L of this.lights) for (const g of L.gl) if (g.o.active) g.o.setAlpha(g.a);
    this.lights.length = 0;
    for (const o of this.hidden) if (o.active) o.cameraFilter &= ~this.cam.id;
    this.hidden.clear();
    for (const k of this.madeTex) if (this.s.textures.exists(k)) this.s.textures.remove(k);
    this.madeTex.length = 0;
    this.h.player.view.setVisible(true);
    if (this.h.rig.inCinematic) this.h.rig.cinematic(null, true);
    this.darkK = 1;
  }
}
