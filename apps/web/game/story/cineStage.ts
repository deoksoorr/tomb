import { AVATAR_COLORS, CAMP_FIRE, CAMP_GRILL, CAMP_NPCS, DIG_ZONE, SEA_PIER, SEA_PIER_END, TIDE_HIGH_Y, TIDE_LOW_Y } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { isSnowy } from "@/lib/mapConcept";
import type { ProTheme } from "@/lib/prologue";
import type { CineShot } from "@/lib/storyCine";
import { campGroundSteps, CAMP_CHUNK, npcArt } from "../camp/campArt";
import { pangyo, POSES } from "../chairman/chairmanPixels";
import { seaGroundSteps, SEA_CHUNK } from "../sea/seaArt";
import { buildAvatarSheet } from "../sprites/avatarCore";
import { bodyCanvas, glowCanvas, TOWER_H, TOWER_W } from "../tower/towerArt";
import { TOWER } from "../tower/towerLayout";
import { boardCanvas, managerSheetCanvas } from "./managerArt";

// 12/4 이야기 2·3·4장 장면(영상) 그림. 운영자 확인 시안(~/Desktop/목요일작업/이야기/스크립트/story.js)의 구도·동작을 그대로 옮겼다.
//  - 맵 장면(포구·캠핑장·야근 빌딩 앞): 지금 어느 맵에 있든 늘 같은 그림 — 그 자리의 진짜 바닥 그림(바닥 덩어리)을 굽고 소품·물·불을 픽셀로 그린 화면
//    (운영자 12/4: 진짜 맵 위 카메라 연출은 맵마다 달라 보여서 뺐다 — 처음 볼 때·도감 다시 읽기 모두 이 그림)
//  - 화면 장면(별자리 하늘·야근 빌딩 층·회장실): 늘 픽셀 그림 (시안과 같은 그림), 글씨는 화면 해상도로 따로 (뭉개지지 않게 — 운영자 「너무 흐릿해」)
// 시각은 화면(components/overlay/StoryCine)이 갖고, frame()은 그 시각의 모습만 그린다 (눌러서 건너뛰어도 맞다).

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const hsh = (i: number, j: number) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

const OCHRE = AVATAR_COLORS[3];
const MANAGER_COLOR = "#86a07a";
const SOUL_COLOR = "#9aa6c0";
const FW = 20;
const FH = 28;
/** 방향 줄 (아바타 시트) */
const D = { down: 0, left: 1, right: 2, up: 3 } as const;
const idleC = (t: number) => Math.floor(t * 2) % 2;
const walkC = (t: number) => 2 + (Math.floor(t * 8) % 4);
const SIT = 12;

// ── 자리 (진짜 맵 좌표) ──
const SIGN = DIG_ZONE.sign;
const G0 = { x: SIGN.x - 22, y: SIGN.y - 2 };
const BW = { x: SEA_PIER_END.x + SEA_PIER_END.w / 2, y: SEA_PIER_END.y + SEA_PIER_END.h };
const FLAT = { x: 944, y: 548 };
const KEEP = CAMP_NPCS.find((n) => n.id === "keeper") ?? { x: 356, y: 698 };
const FIRE = CAMP_FIRE;
const GRILL = CAMP_GRILL;
const LUNCH = { x: FIRE.x - 40, y: FIRE.y + 44 };
const TW = TOWER;

export type CineMe = { color: string | null; body: string | null; look: readonly string[] };
export type CineEnv = {
  ch: 2 | 3 | 4;
  pc: boolean;
  theme: ProTheme;
  concept: MapConcept;
  reduced: boolean;
  me: CineMe;
  /** 4장 퇴근 도장 (처음 볼 때 = 지금 모은 수, 다시 읽기 = -1 → 0에서 5까지 세며 보여 준다) */
  docs: number;
};
/** 그림이 화면 겹에 바라는 것 (노을 빛·가장자리 어둠·4장 도장 칩) */
export type CineLook = { tint: number; vig: number; chip: number | null };

type Who = "me" | "gran" | "wood" | "soul" | "mgr";
type ImgKey = "keeper" | "suni" | "board" | `boss:${string}`;
type ImgOpt = { a?: number; flip?: boolean; scale?: number; dy?: number };

/** 그림 붓 (맵 장면을 픽셀 캔버스에) */
interface Painter {
  cam(x: number, y: number, z: number): void;
  av(id: string, who: Who, dir: number, col: number, x: number, y: number, a?: number): void;
  img(id: string, key: ImgKey, frame: number, x: number, y: number, o?: ImgOpt): void;
  px(x: number, y: number, w: number, h: number, c: number, a?: number): void;
}

// ── 그림 재료 (캔버스, 한 번만) ──
const sheetCache = new Map<string, HTMLCanvasElement>();
function avatarSheet(color: string, look: readonly string[], body: string): HTMLCanvasElement {
  const k = `${color}|${body}|${look.join(",")}`;
  let c = sheetCache.get(k);
  if (!c) {
    c = buildAvatarSheet(color, look, body);
    sheetCache.set(k, c);
  }
  return c;
}
const WHO_SPEC: Record<Exclude<Who, "me" | "mgr">, [string, readonly string[], string]> = {
  gran: [OCHRE, ["hat_straw"], "bun"],
  wood: [OCHRE, ["hat_beanie"], "hood"],
  soul: [SOUL_COLOR, [], "tall"],
};
let mgrSheet: HTMLCanvasElement | null = null;
function managerSheet(): HTMLCanvasElement {
  return (mgrSheet ??= managerSheetCanvas(avatarSheet(MANAGER_COLOR, [], "tall")));
}
const imgCache = new Map<string, HTMLCanvasElement>();
function imgCanvas(key: ImgKey, concept: MapConcept): { c: HTMLCanvasElement; fw: number; fh: number } {
  const ck = key === "keeper" || key === "suni" ? `${key}|${concept}` : key;
  let c = imgCache.get(ck);
  if (!c) {
    if (key === "keeper" || key === "suni") c = npcArt(key, concept).grid.toCanvas();
    else if (key === "board") c = boardCanvas();
    else {
      const pose = key.slice(5);
      const { g, em } = pangyo(POSES[pose] ?? POSES.idle0, 0);
      c = g.toCanvas();
      c.getContext("2d")?.drawImage(em.toCanvas(), 0, 0);
    }
    imgCache.set(ck, c);
  }
  if (key === "keeper" || key === "suni") return { c, fw: 20, fh: 30 };
  return { c, fw: c.width, fh: c.height };
}

// 바닥 덩어리 (진짜 맵 바닥 그림)
const groundCache = new Map<string, HTMLCanvasElement>();
function groundChunk(map: "sea" | "camp", cx: number, cy: number, winter: boolean): HTMLCanvasElement {
  const k = `${map}|${cx}|${cy}|${winter ? 1 : 0}`;
  let c = groundCache.get(k);
  if (c) return c;
  const size = map === "sea" ? SEA_CHUNK : CAMP_CHUNK;
  const gen = map === "sea" ? seaGroundSteps(cx, cy, size, 64, winter) : campGroundSteps(cx, cy, size, 64, winter);
  let r = gen.next();
  while (!r.done) r = gen.next();
  c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  c.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(r.value), size, size), 0, 0);
  groundCache.set(k, c);
  return c;
}

let towerArt: { body: HTMLCanvasElement; glow: HTMLCanvasElement } | null = null;

/** 장면 그림 (화면 겹의 캔버스 하나) */
export class CineStage {
  private readonly lo: HTMLCanvasElement;
  private readonly lx: CanvasRenderingContext2D;
  private readonly sx: CanvasRenderingContext2D;
  private readonly dpr: number;
  private VW = 0;
  private VH = 0;
  private texts: { s: string; x: number; y: number; px: number; color: string; align: CanvasTextAlign; a: number }[] = [];
  private S = 4;
  private W = 0;
  private H = 0;
  private readonly ambP = Array.from({ length: 70 }, (_, i) => ({ x: hsh(i, 1), y: hsh(i, 2), sp: 0.5 + hsh(i, 3), ph: hsh(i, 4) * 6.28 }));

  constructor(
    private readonly env: CineEnv,
    private readonly screen: HTMLCanvasElement,
  ) {
    this.lo = document.createElement("canvas");
    this.lx = this.lo.getContext("2d")!;
    this.sx = screen.getContext("2d")!;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
  }

  private resize(S: number): void {
    S = Math.max(1, S);
    const VW = window.innerWidth,
      VH = window.innerHeight;
    if (VW !== this.VW || VH !== this.VH) {
      this.VW = VW;
      this.VH = VH;
      this.screen.width = Math.round(VW * this.dpr);
      this.screen.height = Math.round(VH * this.dpr);
      this.screen.style.width = `${VW}px`;
      this.screen.style.height = `${VH}px`;
    }
    this.S = S;
    const W = Math.ceil(VW / S) + 1,
      H = Math.ceil(VH / S) + 1;
    if (W !== this.W || H !== this.H) {
      this.W = W;
      this.H = H;
      this.lo.width = W;
      this.lo.height = H;
    }
  }

  /** 그 시각의 모습. shot = 그릴 장면 (null = 검은 자막 화면), lt = 그 장면 안 시각, si·pt = 그 장면 안 몇 번째 쪽·그 쪽 안 시각 */
  frame(shot: CineShot | null, lt: number, si: number, pt: number): CineLook {
    const look: CineLook = { tint: 0, vig: 0.3, chip: null };
    this.texts = [];
    lt = Math.max(0, lt);
    if (!shot || shot === "title" || shot === "caption" || shot === "card") {
      this.screen.style.display = "none";
      return look;
    }
    const SCREEN = shot === "sky" || shot === "hall" || shot === "hall5" || shot === "chair";
    if (SCREEN) {
      this.resize(this.env.pc ? 5 : 4);
      this.lx.imageSmoothingEnabled = false;
      this.lx.clearRect(0, 0, this.W, this.H);
      if (shot === "sky") this.drawSky(lt);
      else if (shot === "chair") Object.assign(look, this.drawChair(lt, si, pt));
      else Object.assign(look, this.drawHall(lt, shot === "hall5"));
      this.blit();
      return look;
    }
    // 맵 장면: 지금 있는 맵과 상관없이 늘 같은 구도의 픽셀 그림 (진짜 맵 줌 z를 픽셀 배율로 — PC z3 = 4배, 폰 z2.6 = 3배, 다가가면 그만큼 크게)
    const dom = new DomPainter(this.lx, this.env);
    this.world(dom, shot, lt, si, pt, look);
    this.resize(dom.z * (this.env.pc ? 4 / 3 : 3 / 2.6));
    dom.view(this.W, this.H);
    this.lx.imageSmoothingEnabled = false;
    this.lx.clearRect(0, 0, this.W, this.H);
    this.backdrop(shot, dom.vx, dom.vy, lt);
    dom.flush(this.backLit(shot, lt));
    this.amb(lt, dom.vx, dom.vy);
    this.blit();
    return look;
  }

  private blit(): void {
    const sx = this.sx,
      k = this.S * this.dpr;
    this.screen.style.display = "";
    sx.setTransform(1, 0, 0, 1, 0, 0);
    sx.imageSmoothingEnabled = false;
    sx.clearRect(0, 0, this.screen.width, this.screen.height);
    sx.drawImage(this.lo, 0, 0, this.W * k, this.H * k);
    // 장면 속 글씨: 화면 해상도로 (저해상도 그림에 쓰면 뭉개진다)
    for (const tx of this.texts) {
      sx.save();
      sx.globalAlpha = tx.a;
      const px = Math.round(tx.px * this.dpr);
      sx.font = `${px}px Galmuri11, Galmuri9, sans-serif`;
      sx.textAlign = tx.align;
      sx.textBaseline = "middle";
      const X = Math.round(tx.x * k),
        Y = Math.round(tx.y * k),
        d = Math.max(1, Math.round(px / 12));
      sx.fillStyle = "#0a0810";
      for (const [a, b] of [
        [d, 0],
        [-d, 0],
        [0, d],
        [0, -d],
        [d, d],
      ])
        sx.fillText(tx.s, X + a, Y + b);
      sx.fillStyle = tx.color;
      sx.fillText(tx.s, X, Y);
      sx.restore();
    }
  }

  private text(s: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = "center", a = 1): void {
    this.texts.push({ s, x, y, px, color, align, a });
  }

  /** 떠다니는 눈 (테마) */
  private amb(t: number, vx: number, vy: number): void {
    if (this.env.theme !== "snow" || this.env.reduced) return;
    const x = this.lx,
      W = this.W,
      H = this.H;
    void vx;
    void vy;
    const n = this.env.pc ? 60 : 30;
    for (let i = 0; i < n; i++) {
      const p = this.ambP[i];
      const xx = ((((p.x * W + Math.sin(t * 1.1 * p.sp + p.ph) * 3) % W) + W) % W) | 0;
      const yy = ((p.y * H + t * (9 + 9 * p.sp)) % H) | 0;
      x.globalAlpha = 0.55 + (0.3 * p.sp) / 1.5;
      x.fillStyle = i % 2 ? "#c8d2e6" : "#eef3ff";
      x.fillRect(xx, yy, 1, 1);
    }
    x.globalAlpha = 1;
  }

  /** 밤 장면(캠핑장·야근 빌딩 앞): 밤빛 */
  private backLit(shot: CineShot, lt: number): ((x: CanvasRenderingContext2D, vx: number, vy: number) => void) | null {
    const night = this.env.ch === 3 || this.env.ch === 4;
    if (!night) return null;
    return (x, vx, vy) => {
      x.globalCompositeOperation = "multiply";
      x.fillStyle = this.env.ch === 3 ? "#6a6890" : "#5a6088";
      x.fillRect(0, 0, this.W, this.H);
      x.globalCompositeOperation = "lighter";
      const glow = (wx: number, wy: number, r: number, c: string, a: number) => {
        const gx = wx - vx,
          gy = wy - vy;
        const gr = x.createRadialGradient(gx, gy, 2, gx, gy, r);
        gr.addColorStop(0, c.replace("A", String(a)));
        gr.addColorStop(1, c.replace("A", "0"));
        x.fillStyle = gr;
        x.fillRect(gx - r, gy - r, r * 2, r * 2);
      };
      if (shot === "fire" || shot === "lunch") glow(FIRE.x, FIRE.y - 4, 90, "rgba(255,150,70,A)", 0.42 + 0.05 * Math.sin(lt * 9));
      if (shot === "grill") glow(GRILL.x, GRILL.y - 4, 50, "rgba(255,130,60,A)", 0.35);
      if (shot === "office") glow(KEEP.x, KEEP.y - 30, 70, "rgba(255,210,140,A)", 0.3);
      x.globalCompositeOperation = "source-over";
    };
  }

  // ═══════════════ 맵 장면 ═══════════════
  private world(P: Painter, shot: CineShot, lt: number, si: number, pt: number, look: CineLook): void {
    const { pc } = this.env;
    const z2 = pc ? 3 : 2.6;
    const z4 = pc ? 3 : 2.4;
    switch (shot) {
      case "signPan": {
        // 2장 시작: 포구 물가를 따라 발굴 현장 팻말 옆 조개 할매에게 (관리인 목소리)
        const k = ease(seg(lt, 0, 7));
        P.cam(lerp(G0.x - (pc ? 90 : 50), G0.x - (pc ? 4 : 0), k), G0.y - (pc ? 12 : 22), z2);
        P.av("gran", "gran", lt > 5 ? D.left : D.right, idleC(lt), G0.x, G0.y);
        break;
      }
      case "sign": {
        // 2장 첫 만남: 내가 걸어와 할매 옆에 선다
        P.cam(G0.x - (pc ? 4 : 0), G0.y - (pc ? 12 : 22), z2);
        P.av("gran", "gran", lt > 1.6 ? D.left : D.right, idleC(lt), G0.x, G0.y);
        this.walk(P, "me", "me", G0.x - 120, G0.y - 22, G0.x - 26, G0.y - 2, seg(lt, 0.2, 1.9), D.right, D.right, lt);
        break;
      }
      case "fish": {
        // 2장 첫 고기: 선착장 끝에 앉아 낚시 → 찌가 흔들리고 → 고등어
        P.cam(BW.x + (pc ? 10 : 8), BW.y + 8, z2 + 0.3);
        P.av("me", "me", D.down, SIT, BW.x, BW.y);
        const bite = lt > 1.0 && lt < 1.8,
          caught = lt >= 1.8;
        const rx = BW.x + 7,
          ry = BW.y - 12;
        const tipX = rx + (caught ? 6 : 13),
          tipY = ry - (caught ? 16 : 9);
        for (let i = 0; i <= 8; i++) P.px(lerp(rx, tipX, i / 8), lerp(ry, tipY, i / 8), 1, 1, 0x6a4a2a);
        if (!caught) {
          const by = BW.y + 26 + (bite ? (Math.floor(lt * 14) % 2) * 2 : Math.round(Math.sin(lt * 3)));
          for (let i = 0; i <= 14; i++) P.px(lerp(tipX, rx + 18, i / 14), lerp(tipY, by - 2, i / 14) + Math.sin((i / 14) * Math.PI) * 3, 1, 1, 0xe8e4da, 0.75);
          P.px(rx + 17, by - 2, 3, 2, 0xe0483c);
          P.px(rx + 17, by, 3, 1, 0xf4f1e6);
          if (bite) this.ring(P, rx + 18, by + 1, (lt * 4) % 1);
        } else {
          const k3 = seg(lt, 1.8, 2.4);
          const fxX = lerp(rx + 18, tipX + 1, k3),
            fyY = lerp(BW.y + 24, tipY + 6, k3) - Math.sin(k3 * Math.PI) * 10;
          for (let i = 0; i <= 6; i++) P.px(tipX, lerp(tipY, fyY - 3, i / 6), 1, 1, 0xe8e4da, 0.75);
          const fl = Math.floor(lt * 10) % 2;
          P.px(fxX - 4, fyY - 3, 9, 5, 0x1a2a40);
          P.px(fxX - 3, fyY - 2, 7, 3, 0x4a7aa8);
          P.px(fxX - 2, fyY - 3, 5, 1, 0x6a9ac8);
          P.px(fxX - 2, fyY + 1, 5, 1, 0xd8e4ee);
          P.px(fxX + 4, fyY - 3 + fl, 2, 4 - fl, 0x3a5a80);
          P.px(fxX - 2, fyY - 2, 1, 1, 0x101018);
          if (lt < 3) this.sparkle(P, fxX, fyY - 6, seg(lt, 2.2, 2.9));
          if (lt < 2.3) {
            const k2 = seg(lt, 1.8, 2.3);
            for (let i = 0; i < 6; i++) P.px(rx + 18 + Math.cos(i) * k2 * 10, BW.y + 24 - Math.sin(i * 1.3) * k2 * 8, 1, 1, 0xeaf6ff, 0.8 * (1 - k2));
          }
        }
        break;
      }
      case "flat":
      case "neck": {
        // 2장 한 시간 뒤: 물 빠진 갯벌에서 바지락 셋 → 할매가 목걸이를 걸어 준다
        const neck = shot === "neck";
        const k4 = neck ? ease(seg(lt, 0.2, 3.6)) : 0;
        P.cam(FLAT.x - 1, lerp(FLAT.y - 8, FLAT.y - 10, k4), lerp(z2 + 0.1, z2 + 1.5, k4));
        P.av("gran", "gran", neck ? D.left : D.down, neck ? idleC(lt) : SIT, FLAT.x + 12, FLAT.y);
        P.av("me", "me", neck ? D.right : D.down, neck ? idleC(lt) : SIT, FLAT.x - 14, FLAT.y + 2);
        if (!neck) {
          // 바지락: 「숨구멍」 쪽(1번째)에서 하나씩 (그 뒤 쪽은 셋 다)
          const at = [1.0, 2.1, 3.2];
          at.forEach((tt, i) => {
            const pop = si > 1 || (si === 1 && pt >= tt);
            const k = si === 1 ? seg(pt, tt - 0.5, tt + 0.2) : 0;
            if (k > 0 && k < 1) for (let j = 0; j < 5; j++) P.px(FLAT.x - 14 + Math.cos(j * 1.7) * k * 6, FLAT.y + 6 - Math.sin(j * 2.1 + 0.5) * k * 7, 1, 1, 0x5a4a3a, 1 - k);
            if (pop) {
              const cx = FLAT.x - 30 + i * 6,
                cy = FLAT.y + 10;
              P.px(cx, cy, 4, 2, 0xd8c8b0);
              P.px(cx, cy + 2, 4, 1, 0x9a8a78);
              P.px(cx + 1, cy - 1, 2, 1, 0xe8dcc8);
              if (si === 1 && pt < tt + 0.7) this.sparkle(P, FLAT.x - 28 + i * 6, FLAT.y + 4, seg(pt, tt, tt + 0.7));
            }
          });
        } else {
          // 목걸이: 할매 손 → (이건 너 해 — 4번째 쪽) 내 목
          const hand = { x: FLAT.x + 1, y: FLAT.y - 16 };
          const kk = si > 4 || si < 0 ? (si < 0 && lt > 3 ? 1 : si > 4 ? 1 : 0) : si === 4 ? ease(seg(pt, 0.4, 1.8)) : 0;
          const nx = lerp(hand.x, FLAT.x - 14, kk),
            ny = lerp(hand.y, FLAT.y - 13, kk) - Math.sin(kk * Math.PI) * 10;
          this.necklace(P, nx, ny, clamp(lt / 0.5));
          if (Math.floor(lt * 1.3) % 3 === 0 || (kk > 0.95 && si === 4 && pt < 2.5)) this.sparkle(P, nx + 1, ny + 6, (lt * 1.3) % 1);
          look.tint = 0.22 * ease(seg(lt, 0, 2.4));
          look.vig = 0.25 + 0.55 * ease(seg(lt, 0, 1.9));
        }
        break;
      }
      case "office": {
        // 3장 시작: 관리소 앞 언젠가 씨에게 걸어간다
        P.cam(KEEP.x + (pc ? 0 : 6), KEEP.y - 14, z2);
        P.img("keeper", "keeper", idleC(lt), KEEP.x, KEEP.y);
        this.walk(P, "me", "me", KEEP.x + 70, KEEP.y + 30, KEEP.x + 2, KEEP.y + 22, seg(lt, 0.4, 2.0), D.left, D.up, lt);
        look.tint = 0.12;
        break;
      }
      case "fire": {
        // 3장 모닥불: 장작 아재와 머그컵 라면
        P.cam(FIRE.x, FIRE.y + 10, z2 + 0.2);
        P.av("wood", "wood", D.right, SIT, FIRE.x - 30, FIRE.y + 14);
        P.av("me", "me", D.up, SIT, FIRE.x + 4, FIRE.y + 30);
        const mx = FIRE.x + 12,
          my = FIRE.y + 20;
        P.px(mx - 2, my - 4, 5, 5, 0xe8e0d0);
        P.px(mx - 2, my - 4, 5, 1, 0xd88a3a);
        P.px(mx + 3, my - 3, 1, 3, 0xe8e0d0);
        P.px(mx - 1, my - 3, 3, 1, 0xf0c060);
        for (let i = 0; i < 5; i++) {
          const yy = my - 7 - i * 2 - ((lt * 4) % 2);
          P.px(mx + Math.round(Math.sin(lt * 2 + i) * 1.2), yy, 1, 2, 0xf4f4f4, 0.55 * (1 - i / 5));
        }
        if (lt > 0.4 && lt < 1.4) this.sparkle(P, mx, my - 9, seg(lt, 0.4, 1.4));
        look.tint = 0.18;
        break;
      }
      case "grill": {
        // 3장 바베큐 그릴: 고기가 익어 간다
        P.cam(GRILL.x + 6, GRILL.y + 12, z2 + 0.2);
        P.av("me", "me", D.up, idleC(lt), GRILL.x, GRILL.y + 18);
        for (let i = 0; i < 3; i++) {
          const sx = GRILL.x - 6 + i * 6,
            sy = GRILL.y - 6;
          P.px(sx, sy, 4, 2, lt > 0.8 + i * 0.3 ? 0x8a4a2a : 0xd87a6a);
          P.px(sx + 1, sy, 1, 2, 0x5a8a3a);
        }
        for (let i = 0; i < 8; i++) {
          const ph = (lt * 0.8 + i / 8) % 1;
          P.px(GRILL.x - 8 + ((i * 5) % 18) + Math.sin(lt * 2 + i) * 2, GRILL.y - 8 - ph * 22, 2, 2, 0xd8dce6, 0.4 * (1 - ph));
        }
        if (lt > 1.6 && lt < 2.4) this.sparkle(P, GRILL.x + 2, GRILL.y - 12, seg(lt, 1.6, 2.4));
        look.tint = 0.14;
        break;
      }
      case "lunch": {
        // 3장 도시락: 모닥불 가 통나무에 순이 할머니와 (언젠가 씨는 마지막 두 쪽에 걸어온다)
        const k = ease(seg(lt, 0, 5.4));
        P.cam(LUNCH.x + 14, LUNCH.y - 10, lerp(z2 + 0.6, z2 + 1.3, k));
        P.img("suni", "suni", idleC(lt * 0.5), LUNCH.x, LUNCH.y);
        P.av("me", "me", D.left, SIT, LUNCH.x + 28, LUNCH.y + 2);
        if (si >= 4) {
          const kw = si === 4 ? seg(pt, 0, 1.4) : 1;
          const kx = lerp(LUNCH.x + 80, LUNCH.x + 48, ease(kw));
          P.img("keeper", "keeper", kw < 1 ? Math.floor(lt * 6) % 2 : idleC(lt), kx, LUNCH.y - 4, { flip: true });
        }
        const bx = LUNCH.x + 14,
          by = LUNCH.y - 2;
        if (lt > 0.4) {
          P.px(bx - 6, by - 2, 13, 8, 0x2a1810);
          P.px(bx - 5, by - 1, 11, 6, 0xc8423a);
          P.px(bx - 4, by, 4, 4, 0xf4f1e6);
          P.px(bx + 1, by, 4, 1, 0xe8c040);
          P.px(bx + 1, by + 1, 4, 3, 0x5a9a4a);
          P.px(bx - 3, by + 1, 1, 1, 0x101010);
          P.px(bx - 1, by + 2, 1, 1, 0x101010);
          P.px(bx - 8, by + 5, 17, 1, 0x4a6aa8, 0.9);
        }
        for (let i = 0; i < 3; i++) {
          const ph = (lt * 0.6 + i / 3) % 1;
          P.px(bx - 2 + i * 2, by - 4 - ph * 8, 1, 2, 0xf4f4f4, 0.5 * (1 - ph));
        }
        for (let i = 0; i < 10; i++) {
          const p = this.ambP[i];
          P.px(LUNCH.x - 40 + p.x * 110 + Math.sin(lt * 0.8 + p.ph) * 4, LUNCH.y - 60 + p.y * 60 + Math.cos(lt * 0.6 + p.ph) * 3, 1, 1, 0xffd98a, 0.4 + 0.5 * Math.max(0, Math.sin(lt * 2 + p.ph)));
        }
        look.tint = 0.12 + 0.3 * ease(seg(lt, 0, 2.4));
        look.vig = 0.3 + 0.4 * ease(seg(lt, 0, 2.4));
        break;
      }
      case "tower": {
        // 4장 시작: 야근 빌딩 회전문 앞, 관리인과 나
        const k = ease(seg(lt, 0, 3.0));
        P.cam(TW.x, lerp(TW.y - 50, TW.y + (pc ? 14 : 30), k), lerp(z4 - 0.6, z4, k));
        this.mgr(P, TW.x + 16, TW.y + 26, D.left, false, lt);
        this.walk(P, "me", "me", TW.x - 40, TW.y + 50, TW.x - 8, TW.y + 26, seg(lt, 0.6, 2.4), D.right, D.up, lt);
        look.vig = 0.35;
        break;
      }
      case "out": {
        // 4장 끝: 빌딩 불이 꺼지고, 회장님이 나갔다가 텀블러 가지러 다시 들어간다
        P.cam(TW.x, TW.y - 6, z4 - 0.3);
        this.mgr(P, TW.x + 34, TW.y + 30, D.left, false, lt);
        P.av("me", "me", D.right, idleC(lt), TW.x - 30, TW.y + 30);
        const out = ease(seg(lt, 0.4, 1.6)),
          back = ease(seg(lt, 1.9, 2.8));
        const yy = TW.y + 12 + out * 16 - back * 16;
        const walking = (lt > 0.4 && lt < 1.6) || (lt > 1.9 && lt < 2.8);
        if (lt > 0.3 && lt < 2.8) P.img("boss", walking ? (Math.floor(lt * 6) % 2 ? "boss:walk0" : "boss:walk2") : "boss:idle0", 0, TW.x, yy, { scale: 0.62 });
        if (lt > 1.6 && lt < 1.95) {
          P.px(TW.x + 4, yy - 38, 1, 4, 0xffffff);
          P.px(TW.x + 4, yy - 33, 1, 1, 0xffffff);
        }
        for (let i = 0; i < 10; i++) {
          const k3 = (lt * 0.4 + i / 10) % 1;
          P.px(TW.x - 30 + hsh(i, 41) * 60 + Math.sin(lt * 2 + i) * 2, TW.y - 20 - k3 * 120, 1, 1, 0xffe9a8, 0.8 * (1 - k3));
        }
        look.vig = 0.35;
        break;
      }
      default:
        break;
    }
  }

  private walk(P: Painter, id: string, who: Who, x0: number, y0: number, x1: number, y1: number, k: number, dirMove: number, dirStop: number, t: number): void {
    const moving = k > 0 && k < 1;
    P.av(id, who, moving ? dirMove : dirStop, moving ? walkC(t) : idleC(t), lerp(x0, x1, ease(k)), lerp(y0, y1, ease(k)));
  }

  private mgr(P: Painter, x: number, y: number, dir: number, walking: boolean, t: number): void {
    P.av("mgr", "mgr", dir, walking ? walkC(t) : idleC(t), x, y);
    if (dir !== D.up) P.img("board", "board", 0, x + (dir === D.right ? 9 : -9), y - 5 + (walking && Math.floor(t * 8) % 2 ? 1 : 0), { dy: 0 });
  }

  private sparkle(P: Painter, x: number, y: number, k: number, c = 0xfff4c8): void {
    const r = Math.round(1 + 3 * Math.sin(k * Math.PI));
    if (r <= 0 || k <= 0 || k >= 1) return;
    P.px(x - r, y, r * 2 + 1, 1, c, 0.9);
    P.px(x, y - r, 1, r * 2 + 1, c, 0.9);
  }

  private ring(P: Painter, x: number, y: number, k: number): void {
    const rx = 3 + k * 5,
      ry = 1.5 + k * 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      P.px(x + Math.cos(a) * rx, y + Math.sin(a) * ry, 1, 1, 0xeaf6ff, 0.8 * (1 - k));
    }
  }

  private necklace(P: Painter, x: number, y: number, a: number): void {
    NECK.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (ch !== ".") P.px(x + (i - 6), y + j, 1, 1, NECK_C[ch], a);
      }),
    );
  }

  // ── 맵 장면 바탕 (진짜 바닥 그림 + 소품) ──
  private backdrop(shot: CineShot, vx: number, vy: number, lt: number): void {
    const x = this.lx,
      W = this.W,
      H = this.H;
    const snow = isSnowy(this.env.concept);
    const R = (wx: number, wy: number, w: number, h: number, c: string, a = 1) => {
      x.globalAlpha = a;
      x.fillStyle = c;
      x.fillRect(Math.round(wx - vx), Math.round(wy - vy), w, h);
      x.globalAlpha = 1;
    };
    const ground = (map: "sea" | "camp") => {
      const size = map === "sea" ? SEA_CHUNK : CAMP_CHUNK;
      for (let cy = Math.floor(vy / size); cy <= Math.floor((vy + H) / size); cy++)
        for (let cx = Math.floor(vx / size); cx <= Math.floor((vx + W) / size); cx++) {
          if (cx < 0 || cy < 0) continue;
          x.drawImage(groundChunk(map, cx, cy, snow), cx * size - vx, cy * size - vy);
        }
    };
    const sea = shot === "signPan" || shot === "sign" || shot === "fish" || shot === "flat" || shot === "neck";
    const camp = shot === "office" || shot === "fire" || shot === "grill" || shot === "lunch";
    x.fillStyle = sea ? "#4385b5" : camp ? "#2a2a24" : snow ? "#dfe6f0" : "#5a6a4a";
    x.fillRect(0, 0, W, H);
    if (sea) {
      ground("sea");
      // 물: 만조 / 간조 (한 시간 뒤)
      const low = shot === "flat" || shot === "neck";
      const wl = low ? TIDE_LOW_Y : TIDE_HIGH_Y;
      const top = wl - vy;
      if (top < H) {
        x.fillStyle = "#3f83b6";
        x.fillRect(0, Math.max(0, top), W, H);
        x.fillStyle = "#5aa0cc";
        for (let i = 0; i < 40; i++) {
          const yy = Math.round(top + 6 + hsh(i, 5) * (H - top));
          const xx = Math.round(((hsh(i, 6) * W + lt * 6 * (0.5 + hsh(i, 7))) % (W + 20)) - 10);
          x.fillRect(xx, yy, 4 + Math.round(hsh(i, 8) * 5), 1);
        }
        // 물가 거품
        for (let xx = 0; xx < W; xx++) {
          const w = Math.round(Math.sin((xx + vx) * 0.18 + lt * 2) * 1.5);
          x.fillStyle = "#eaf6ff";
          x.globalAlpha = 0.85;
          x.fillRect(xx, Math.round(top + w), 1, 2);
          x.globalAlpha = 0.4;
          x.fillRect(xx, Math.round(top + w + 3), 1, 1);
        }
        x.globalAlpha = 1;
      }
      if (shot === "fish") {
        // 선착장 (끝 데크 + 다리)
        const plank = (rx: number, ry: number, w: number, h: number, horiz: boolean) => {
          R(rx - 1, ry - 1, w + 2, h + 3, "#3a2618");
          R(rx, ry, w, h, "#b88a5a");
          if (horiz) for (let yy = ry + 3; yy < ry + h; yy += 4) R(rx, yy, w, 1, "#8a6038");
          else for (let xx = rx + 4; xx < rx + w; xx += 5) R(xx, ry, 1, h, "#8a6038");
          R(rx, ry + h, w, 2, "#5a3a22");
          if (snow) for (let i = 0; i < w; i += 3) if (hsh(i, ry) > 0.45) R(rx + i, ry + (hsh(i, 3) > 0.5 ? 0 : 1), 2 + Math.round(hsh(i, 9) * 3), 1, "#eef3ff");
        };
        plank(SEA_PIER.x, SEA_PIER.y, SEA_PIER.w, SEA_PIER.h, true);
        plank(SEA_PIER_END.x, SEA_PIER_END.y, SEA_PIER_END.w, SEA_PIER_END.h, true);
        for (const px2 of [SEA_PIER_END.x + 2, SEA_PIER_END.x + SEA_PIER_END.w - 5]) R(px2, SEA_PIER_END.y + SEA_PIER_END.h + 2, 3, 6, "#4a3020");
      }
      if (shot === "signPan" || shot === "sign") {
        // 발굴 현장 팻말 + 줄 울타리
        R(SIGN.x - 1, SIGN.y - 20, 2, 20, "#5a3a22");
        R(SIGN.x - 13, SIGN.y - 30, 26, 12, "#3a2618");
        R(SIGN.x - 12, SIGN.y - 29, 24, 10, "#e8dcc0");
        R(SIGN.x - 9, SIGN.y - 26, 18, 1, "#8a6a4a");
        R(SIGN.x - 9, SIGN.y - 23, 12, 1, "#8a6a4a");
        if (snow) R(SIGN.x - 13, SIGN.y - 31, 26, 2, "#eef3ff");
        const a = DIG_ZONE.area;
        for (let xx = a.x; xx <= a.x + a.w; xx += 30) {
          R(xx - 1, a.y + a.h - 12, 2, 12, "#6a4a2a");
          R(xx - 1, a.y + a.h - 13, 2, 2, "#d84a3a");
        }
        for (let xx = a.x; xx < a.x + a.w; xx += 2) R(xx, a.y + a.h - 10, 2, 1, (xx / 2) % 2 ? "#d84a3a" : "#f4f1e6");
      }
      return;
    }
    if (camp) {
      ground("camp");
      if (shot === "fire" || shot === "lunch") this.campfireArt(R, lt, snow);
      if (shot === "grill") {
        R(GRILL.x - 12, GRILL.y - 6, 24, 8, "#1a1614");
        R(GRILL.x - 11, GRILL.y - 5, 22, 5, "#2a2420");
        for (let i = 0; i < 6; i++) R(GRILL.x - 10 + i * 4, GRILL.y - 4, 2, 2, i % 2 ? "#ff7a3a" : "#c8402a", 0.7 + 0.3 * Math.sin(lt * 6 + i));
        for (let i = 0; i < 6; i++) R(GRILL.x - 11, GRILL.y - 5 + i, 22, 1, "#4a4440", 0.4);
        R(GRILL.x - 10, GRILL.y + 2, 2, 10, "#1a1614");
        R(GRILL.x + 8, GRILL.y + 2, 2, 10, "#1a1614");
        if (snow) R(GRILL.x - 12, GRILL.y - 7, 6, 1, "#eef3ff");
      }
      if (shot === "office") {
        // 관리소 (통나무 오두막) 앞
        const ox = KEEP.x - 38,
          oy = KEEP.y - 58;
        R(ox, oy + 14, 76, 34, "#6a4428");
        for (let yy = oy + 16; yy < oy + 48; yy += 5) R(ox, yy, 76, 1, "#4a2e1a");
        R(ox - 4, oy, 84, 16, "#3a2a20");
        R(ox - 2, oy + 2, 80, 10, "#7a3a2a");
        if (snow) R(ox - 4, oy - 2, 84, 4, "#eef3ff");
        R(ox + 8, oy + 22, 16, 12, "#2a2018");
        R(ox + 9, oy + 23, 14, 10, "#ffd890", 0.9);
        R(ox + 52, oy + 22, 16, 12, "#2a2018");
        R(ox + 53, oy + 23, 14, 10, "#ffd890", 0.9);
        R(ox + 32, oy + 26, 12, 22, "#3a2418");
        R(ox + 26, oy + 6, 24, 8, "#e8dcc0");
        this.text("관리소", (ox + 38 - vx) * 1, oy + 10 - vy, this.env.pc ? 14 : 11, "#3a2418");
      }
      return;
    }
    // 4장 야근 빌딩 앞 (눈 덮인 광장 + 진짜 빌딩 그림)
    R(vx, TW.y + 4, W, 18, snow ? "#b8c0d0" : "#6a6458");
    for (let i = 0; i < W; i += 7) R(vx + i, TW.y + 12, 4, 1, snow ? "#cfd6e3" : "#7a7468");
    for (let i = 0; i < 60; i++) R(vx + hsh(i, 11) * W, vy + hsh(i, 12) * H, 2, 1, snow ? "#c4cee3" : "#4a5a3a", 0.6);
    towerArt ??= { body: bodyCanvas(), glow: glowCanvas() };
    const left = TW.x - TOWER_W / 2,
      top = TW.y - TOWER_H;
    x.drawImage(towerArt.body, Math.round(left - vx), Math.round(top - vy));
    const lit = 1 - ease(seg(lt, 0, 1.4));
    if (shot === "tower" || lit > 0) {
      x.globalCompositeOperation = "lighter";
      x.globalAlpha = shot === "tower" ? 0.75 : 0.75 * lit;
      x.drawImage(towerArt.glow, Math.round(left - vx), Math.round(top - vy));
      x.globalAlpha = 1;
      x.globalCompositeOperation = "source-over";
    }
    if (shot === "out") R(left, top, TOWER_W, TOWER_H - 22, "#05060e", 0.78 * (1 - lit));
  }

  private campfireArt(R: (x: number, y: number, w: number, h: number, c: string, a?: number) => void, lt: number, snow: boolean): void {
    // 통나무 의자 고리 + 장작 + 불꽃
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const lx = FIRE.x + Math.cos(a) * 46,
        ly = FIRE.y + 6 + Math.sin(a) * 30;
      R(lx - 6, ly - 4, 12, 7, "#3a2418");
      R(lx - 5, ly - 3, 10, 4, "#8a5a32");
      R(lx - 4, ly - 3, 8, 1, "#b07a48");
      if (snow) R(lx - 5, ly - 4, 10, 1, "#eef3ff");
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      R(FIRE.x + Math.cos(a) * 12 - 2, FIRE.y + Math.sin(a) * 6 - 1, 4, 3, "#8a8a92");
    }
    R(FIRE.x - 8, FIRE.y - 2, 16, 3, "#4a2a18");
    R(FIRE.x - 6, FIRE.y - 4, 12, 2, "#5a3420");
    const fl = this.env.reduced ? 0 : lt;
    for (let i = 0; i < 7; i++) {
      const h = 8 + Math.round(5 * Math.abs(Math.sin(fl * 7 + i * 1.3)));
      const xx = FIRE.x - 6 + i * 2;
      R(xx, FIRE.y - 3 - h, 2, h, i % 2 ? "#ff9a3a" : "#ffcf5a");
      R(xx, FIRE.y - 3 - Math.round(h * 0.5), 2, Math.round(h * 0.5), "#fff0a0");
    }
    for (let i = 0; i < 6; i++) {
      const k = (fl * 0.7 + i / 6) % 1;
      R(FIRE.x - 4 + hsh(i, 2) * 8 + Math.sin(fl * 3 + i) * 2, FIRE.y - 14 - k * 26, 1, 1, "#ffd98a", 1 - k);
    }
  }

  // ═══════════════ 화면 장면 (늘 픽셀 그림) ═══════════════

  /** 3장 별자리: 밤하늘에 북두칠성을 차례로 잇는다 */
  private drawSky(lt: number): void {
    const ox = this.lx,
      W = this.W,
      H = this.H,
      pc = this.env.pc;
    const R = (x: number, y: number, w: number, h: number, c: string) => {
      ox.fillStyle = c;
      ox.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const gr = ox.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "#070a1c");
    gr.addColorStop(0.7, "#141a3a");
    gr.addColorStop(1, "#232a4e");
    ox.fillStyle = gr;
    ox.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const u = hsh(i, 21),
        w2 = hsh(i, 22);
      ox.globalAlpha = 0.25 + 0.3 * hsh(i, 23);
      R(u * W, H * 0.75 - u * H * 0.6 + (w2 - 0.5) * H * 0.16, 1, 1, "#9aa8e0");
    }
    const tw = this.env.reduced ? 0 : lt;
    for (let i = 0; i < 160; i++) {
      const b = hsh(i, 9);
      ox.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(tw * 1.5 + hsh(i, 10) * 6.28)) * b;
      R(hsh(i, 7) * W, hsh(i, 8) * H * 0.85, 1, 1, b > 0.8 ? "#fff6d8" : "#c8d2f0");
    }
    ox.globalAlpha = 1;
    for (let x = 0; x < W; x++) {
      const h = 10 + Math.round(6 * Math.abs(Math.sin(x * 0.21)) + 5 * Math.abs(Math.sin(x * 0.07 + 1)));
      R(x, H - h, 1, h, "#05060e");
      if (this.env.theme === "snow" && x % 2 === 0) R(x, H - h, 1, 1, "#3a4258");
    }
    const fg = ox.createRadialGradient(W * 0.5, H, 2, W * 0.5, H, H * 0.45);
    fg.addColorStop(0, "rgba(255,150,70,.35)");
    fg.addColorStop(1, "rgba(255,150,70,0)");
    ox.fillStyle = fg;
    ox.fillRect(0, 0, W, H);
    const sx = pc ? 0.08 : 0.0,
      sw = pc ? 0.84 : 1.0,
      sy = pc ? 0.02 : 0.08,
      sh = pc ? 0.84 : 0.55;
    const pts = STARS.map(([a, b]) => [Math.round(W * (sx + a * sw)), Math.round(H * (sy + b * sh))] as const);
    const k = ease(seg(lt, 0.3, 3.0));
    const n = k * (pts.length - 1);
    for (let i = 0; i < pts.length - 1; i++) {
      const f = clamp(n - i);
      if (f <= 0) break;
      const [x0, y0] = pts[i],
        [x1, y1] = pts[i + 1];
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      ox.globalAlpha = 0.85;
      for (let j = 0; j <= steps * f; j++) R(lerp(x0, x1, j / steps), lerp(y0, y1, j / steps), 1, 1, "#ffd98a");
    }
    ox.globalAlpha = 1;
    pts.forEach(([x, y], i) => {
      const lit = n >= i - 0.05;
      R(x - 1, y, 3, 1, lit ? "#fff4c8" : "#8a92b8");
      R(x, y - 1, 1, 3, lit ? "#fff4c8" : "#8a92b8");
      R(x, y, 1, 1, "#ffffff");
      if (lit && n < i + 0.6) {
        const kk = clamp((n - i + 0.05) / 0.6);
        ox.globalAlpha = 1 - kk;
        R(x - 3, y, 7, 1, "#fff4c8");
        R(x, y - 3, 1, 7, "#fff4c8");
        ox.globalAlpha = 1;
      }
    });
    if (k >= 1) this.text("북두칠성", (pts[4][0] + pts[5][0]) / 2, Math.max(pts[4][1], pts[5][1]) + (pc ? 7 : 7), pc ? 24 : 20, "#ffe3a0", "center", clamp((lt - 3.0) / 0.5));
  }

  /** 4장 야근 빌딩 층·회장실 바탕 (밤 도시 창). 바닥 y를 돌려준다 */
  private office(lt: number, mode: "hall" | "chair"): number {
    const ox = this.lx,
      W = this.W,
      H = this.H,
      pc = this.env.pc;
    const R = (x: number, y: number, w: number, h: number, c: string) => {
      ox.fillStyle = c;
      ox.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const floorY = Math.round(H * (pc ? 0.44 : 0.47));
    R(0, 0, W, floorY, P4.wall);
    for (let x = 4; x < W; x += 24) {
      R(x, 0, 1, floorY - 6, P4.wallLn);
      R(x + 1, 0, 11, floorY - 6, P4.wall2);
    }
    R(0, floorY - 5, W, 5, P4.base);
    for (let y = floorY; y < H; y += 4) R(0, y, W, 4, ((y - floorY) / 4) % 2 ? P4.floor : P4.floor2);
    for (let y = floorY, k = 0; y < H; y += 4, k++) for (let x = (k % 2) * 12; x < W; x += 24) R(x, y, 1, 4, "#2a1e1a");
    const cx = W / 2;
    const winN = pc ? 3 : 1,
      ww = pc ? 52 : 60,
      wh = pc ? 34 : 46,
      wy = pc ? 8 : 18;
    const snow = this.env.theme === "snow";
    const tw = this.env.reduced ? 0 : lt;
    for (let i = 0; i < winN; i++) {
      const wx = Math.round(cx - (winN * (ww + 14) - 14) / 2 + i * (ww + 14));
      R(wx - 2, wy - 2, ww + 4, wh + 4, P4.ol);
      R(wx - 1, wy - 1, ww + 2, wh + 2, P4.frame);
      R(wx, wy, ww, wh, P4.glass);
      for (let j = 0; j < 7; j++) {
        const bx = (wx + j * (ww / 7)) | 0,
          bh = 12 + ((j * 7 + i * 5) % 17);
        R(bx, wy + wh - bh, ((ww / 7) | 0) - 1, bh, P4.city);
        for (let q = 0; q < 4; q++) if ((i + j + q) % 3 === 0) R(bx + 2, wy + wh - bh + 3 + q * 4, 1, 1, P4.cityWin);
      }
      if (snow) for (let q = 0; q < 10; q++) R(wx + ((q * 13 + tw * 3) % ww), wy + ((q * 7 + tw * 9) % wh), 1, 1, "#c8d2e6");
      R((wx + ww / 2 - 1) | 0, wy, 2, wh, P4.frame);
      R(wx, wy, ww, 1, P4.frameHi);
    }
    if (mode === "hall") {
      for (let i = 0; i < (pc ? 6 : 3); i++) {
        const dx = Math.round(cx - (pc ? 120 : 52) + i * (pc ? 48 : 36));
        R(dx - 1, floorY - 12, 30, 14, P4.ol);
        R(dx, floorY - 11, 28, 3, P4.desk);
        R(dx, floorY - 8, 28, 9, P4.desk2);
        R(dx + 9, floorY - 22, 11, 9, "#191a22");
        R(dx + 10, floorY - 21, 9, 7, "#9ab0d8");
        R(dx + 2, floorY - 14, 6, 2, P4.paper);
        R(dx + 3, floorY - 16, 6, 2, P4.paper);
      }
      // 벽시계 (칩·[건너뛰기]와 겹치지 않게 — PC는 왼쪽 칩 아래, 폰은 창 아래 오른쪽 벽)
      const cw = pc ? 34 : 30;
      const ckx = pc ? 8 : W - cw - 4,
        cky = pc ? 22 : wy + wh + 3;
      R(ckx - 1, cky - 1, cw + 2, 11, P4.ol);
      R(ckx, cky, cw, 9, "#2a1a10");
      this.text("PM 11:58", ckx + cw / 2, cky + 4.8, pc ? 22 : 17, "#ff7a6a", "center");
    } else {
      const rw = pc ? 150 : 90,
        ry = floorY + 8;
      R(cx - rw / 2, ry, rw, H - ry, P4.rug);
      R(cx - rw / 2 + 3, ry + 3, rw - 6, H - ry, P4.rug2);
      for (let x = cx - rw / 2 + 3; x < cx + rw / 2 - 3; x += 2) R(x, ry + 3, 1, 1, P4.rugG);
      R(cx - rw / 2 + 3, ry + 3, 1, H, P4.rugG);
      R(cx + rw / 2 - 4, ry + 3, 1, H, P4.rugG);
      const bw = pc ? 120 : 84;
      R(cx - bw / 2, floorY - 18, bw, 9, "#7a1e22");
      R(cx - bw / 2, floorY - 18, bw, 1, "#c9a24a");
      this.text("퇴근은 없다 · 회장 말씀", cx, floorY - 13.4, pc ? 22 : 15, "#ffe3a0", "center");
    }
    return floorY;
  }

  private frameTo(c: HTMLCanvasElement, sx: number, sy: number, w: number, h: number, x: number, y: number, a = 1): void {
    const ox = this.lx;
    ox.globalAlpha = a;
    ox.drawImage(c, sx, sy, w, h, Math.round(x - w / 2), Math.round(y - h + 1), w, h);
    ox.globalAlpha = 1;
  }

  private meSheet(): HTMLCanvasElement {
    const m = this.env.me;
    return avatarSheet(m.color ?? AVATAR_COLORS[0], m.look, m.body ?? "hood");
  }

  /** 4장 야근 빌딩 층: 넋들이 퇴근 결재를 내민다 (도장을 받은 넋은 옅어진다) */
  private drawHall(lt: number, all: boolean): Partial<CineLook> {
    const fy = this.office(lt, "hall");
    const pc = this.env.pc;
    const cx = this.W / 2;
    const docs = all ? 5 : this.env.docs >= 0 ? Math.min(5, this.env.docs) : Math.min(5, Math.floor(seg(lt, 0.6, 4.6) * 5 + 0.0001) + (lt > 4.6 ? 1 : 0));
    const soul = avatarSheet(SOUL_COLOR, [], "tall");
    const souls = pc ? [-70, -40, 40, 70, 100] : [-34, -14, 22, 42, 0];
    souls.forEach((dx, i) => {
      const got = i < docs;
      const bob = Math.round(Math.sin(lt * 2 + i) * 1);
      const dir = dx < 0 ? D.right : D.left;
      const col = Math.floor(lt * 2 + i) % 2;
      this.frameTo(soul, col * FW, dir * FH, FW, FH, cx + dx, fy + (pc ? 30 : 28) + (i % 2) * 6 + bob, got ? 0.45 : 0.85);
      if (!got) {
        const ox = this.lx;
        ox.fillStyle = P4.paper;
        ox.fillRect(Math.round(cx + dx + (dx < 0 ? 4 : -9)), fy + (pc ? 18 : 16) + (i % 2) * 6 + bob, 5, 6);
        ox.fillStyle = "#c8443c";
        ox.fillRect(Math.round(cx + dx + (dx < 0 ? 5 : -8)), fy + (pc ? 19 : 17) + (i % 2) * 6 + bob, 3, 1);
      }
    });
    this.frameTo(this.meSheet(), idleC(lt) * FW, D.up * FH, FW, FH, cx + (pc ? 10 : 2), fy + (pc ? 44 : 40));
    return { chip: docs, vig: 0.35 };
  }

  /** 4장 회장실: 쪽마다 회장님 몸짓 (0·1 삿대질, 2·3 땀, 4·5 창밖 — 방이 어두워짐, 6·7 웃음 + 승인 도장) */
  private drawChair(lt: number, si: number, pt: number): Partial<CineLook> {
    const fy = this.office(lt, "chair");
    const pc = this.env.pc;
    const W = this.W,
      H = this.H;
    const cx = W / 2;
    const ox = this.lx;
    const s = si < 0 ? (lt > 1 ? 0 : 0) : si;
    const pose = s <= 1 ? (Math.floor(lt * 2) % 2 ? "point" : "idle0") : s <= 3 ? "sweat" : s <= 5 ? "idle1" : "laugh";
    const bc = imgCanvas(`boss:${pose}`, this.env.concept).c;
    const bx = Math.round(cx - bc.width / 2 + (pc ? 30 : 18)),
      by = fy + (pc ? 38 : 46) - bc.height;
    ox.drawImage(bc, bx, by);
    this.frameTo(this.meSheet(), idleC(lt) * FW, D.right * FH, FW, FH, cx - (pc ? 36 : 24), fy + (pc ? 40 : 46));
    // 퇴근 도장 묶음 (2번째 쪽 「그 도장 뭐야」부터 회장님 책상 앞)
    if (s >= 2) {
      const k2 = s === 2 ? ease(seg(pt, 0, 0.8)) : 1;
      const px0 = lerp(cx - (pc ? 30 : 16), cx + (pc ? 2 : 0), k2),
        py0 = lerp(fy + (pc ? 30 : 36), fy + (pc ? 34 : 40), k2) - Math.sin(k2 * Math.PI) * 8;
      for (let i = 0; i < 5; i++) {
        ox.fillStyle = i % 2 ? "#d8d2c4" : P4.paper;
        ox.fillRect(Math.round(px0 + i), Math.round(py0 - i), 8, 6);
      }
      ox.fillStyle = "#c8443c";
      ox.fillRect(Math.round(px0 + 5), Math.round(py0 - 3), 3, 1);
      // 승인 도장 (「그럼… 나도 오늘은 일찍 갈까」)
      if (s >= 7) {
        ox.globalAlpha = s > 7 ? 1 : seg(pt, 0.6, 0.9);
        ox.fillStyle = "#d6402f";
        ox.fillRect(Math.round(px0 + 6), Math.round(py0 - 4), 4, 4);
        ox.globalAlpha = 1;
      }
    }
    const dim = s >= 4 && s <= 5 ? ease(s === 4 ? seg(pt, 0, 1.2) : 1) : s === 6 ? 1 - ease(seg(pt, 0, 0.8)) : 0;
    if (dim > 0) {
      ox.globalAlpha = 0.5 * dim;
      ox.fillStyle = "#05060e";
      ox.fillRect(0, fy - 8, W, H);
      ox.globalAlpha = 1;
    }
    // 넋 빛이 하나씩 올라간다 (회장실 불 끄는 법 — 5번째 쪽부터)
    if (s >= 5) {
      const t0 = s === 5 ? pt : 3 + lt;
      for (let i = 0; i < 12; i++) {
        const k3 = (t0 * 0.5 + i / 12) % 1;
        ox.globalAlpha = 0.8 * (1 - k3) * clamp(t0 / 0.6);
        ox.fillStyle = "#ffe9a8";
        ox.fillRect(Math.round(W * (0.1 + 0.8 * hsh(i, 31)) + Math.sin(lt * 2 + i) * 3), Math.round(H - k3 * H), 2, 2);
      }
      ox.globalAlpha = 1;
    }
    return { chip: null, vig: 0.35 + 0.3 * dim };
  }

  destroy(): void {
    this.screen.style.display = "none";
  }
}

const P4 = {
  wall: "#1d2138",
  wall2: "#22273f",
  wallLn: "#171a2d",
  base: "#101120",
  floor: "#3a2a24",
  floor2: "#43302a",
  rug: "#6a2a2e",
  rug2: "#8a3a34",
  rugG: "#c9a24a",
  ol: "#0b0b11",
  glass: "#0d1730",
  city: "#0a1124",
  cityWin: "#e8c070",
  frame: "#2d3352",
  frameHi: "#3b4266",
  desk: "#4b3a31",
  desk2: "#2c211d",
  paper: "#ece6d6",
};
const STARS: readonly (readonly [number, number])[] = [
  [0.22, 0.3],
  [0.33, 0.36],
  [0.44, 0.38],
  [0.55, 0.43],
  [0.6, 0.6],
  [0.75, 0.62],
  [0.78, 0.44],
];
/** 조개껍데기 목걸이 (월드 픽셀) */
export const NECK = [".o.........o.", ".a.........a.", "..a.......a..", "...a.....a...", "....aoooa....", "...obbcbbo...", "...obdddbo...", "....obdbo....", ".....ooo....."];
export const NECK_C: Record<string, number> = { a: 0x8a6a42, o: 0x5a2e2e, b: 0xf6dccb, c: 0xffffff, d: 0xe8907e };

/** 픽셀 캔버스에 (y 순서로 배우, 그 위 덧그림) */
class DomPainter implements Painter {
  vx = 0;
  vy = 0;
  z = 3;
  private cx = 0;
  private cy = 0;
  private readonly actors: { y: number; draw: () => void }[] = [];
  private readonly fx: (() => void)[] = [];
  constructor(
    private readonly x: CanvasRenderingContext2D,
    private readonly env: CineEnv,
  ) {}
  cam(x: number, y: number, z: number): void {
    this.cx = x;
    this.cy = y;
    this.z = z;
  }
  /** 픽셀 캔버스 크기가 정해진 뒤 (배율은 z로 정한다) */
  view(W: number, H: number): void {
    this.vx = Math.round(this.cx - W / 2);
    this.vy = Math.round(this.cy - H / 2);
  }
  private sheet(who: Who): HTMLCanvasElement {
    if (who === "me") return avatarSheet(this.env.me.color ?? AVATAR_COLORS[0], this.env.me.look, this.env.me.body ?? "hood");
    if (who === "mgr") return managerSheet();
    const [c, l, b] = WHO_SPEC[who];
    return avatarSheet(c, l, b);
  }
  av(_id: string, who: Who, dir: number, col: number, x: number, y: number, a = 1): void {
    const s = this.sheet(who);
    this.actors.push({
      y,
      draw: () => {
        this.x.globalAlpha = a;
        this.x.drawImage(s, col * FW, dir * FH, FW, FH, Math.round(x - FW / 2 - this.vx), Math.round(y - 27 - this.vy), FW, FH);
        this.x.globalAlpha = 1;
      },
    });
  }
  img(_id: string, key: ImgKey, frame: number, x: number, y: number, o: ImgOpt = {}): void {
    const { c, fw, fh } = imgCanvas(key, this.env.concept);
    const sc = o.scale ?? 1;
    this.actors.push({
      y: y + (key === "board" ? 1 : 0),
      draw: () => {
        const x0 = Math.round(x - (fw * sc) / 2 - this.vx),
          y0 = Math.round(y - fh * sc - this.vy);
        this.x.globalAlpha = o.a ?? 1;
        if (o.flip) {
          this.x.save();
          this.x.translate(x0 + fw * sc, y0);
          this.x.scale(-1, 1);
          this.x.drawImage(c, frame * fw, 0, fw, fh, 0, 0, Math.round(fw * sc), Math.round(fh * sc));
          this.x.restore();
        } else this.x.drawImage(c, frame * fw, 0, fw, fh, x0, y0, Math.round(fw * sc), Math.round(fh * sc));
        this.x.globalAlpha = 1;
      },
    });
  }
  px(x: number, y: number, w: number, h: number, c: number, a = 1): void {
    this.fx.push(() => {
      this.x.globalAlpha = a;
      this.x.fillStyle = hex(c);
      this.x.fillRect(Math.round(x - this.vx), Math.round(y - this.vy), w, h);
      this.x.globalAlpha = 1;
    });
  }
  /** 바탕을 그린 뒤 부른다: 배우(y 순) → 밤빛 → 덧그림 */
  flush(light: ((x: CanvasRenderingContext2D, vx: number, vy: number) => void) | null): void {
    this.actors.sort((a, b) => a.y - b.y);
    for (const a of this.actors) a.draw();
    light?.(this.x, this.vx, this.vy);
    for (const f of this.fx) f();
  }
}
