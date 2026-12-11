import { cookFxSlot, DIR, liveCookFx, sanitizeCookFx, type CookFx, type DirId } from "@tomb/protocol";
import { CK_ART, type CkArtId } from "./cookFxArt";

// 12/1 요리 꾸미기 버프의 움직임 (둘레 효과·발자국·몸 색 덧그림): 매 프레임 그림 명령 목록을 만든다 (Phaser 없음 — CookFxView가 그린다, 시험이 같은 계산을 본다).
// 층: ground = 바닥(아바타 밑), body = 아바타와 y 정렬(depth), light = 빛(더하기, 밤 어둠 위). 몸 둘레를 도는 것은 뒤쪽 반바퀴를 몸 뒤(depth −)로.
// 밤 규칙(시안 rig.js): 반딧불·도깨비불·금화 빛·불꽃 발자국은 빛 층(밤에 더 밝게), 나머지 입자는 몸과 같은 층이라 밤에는 몸처럼 어두워진다.
// 발자국은 바닥 층·지나온 자리(진행 방향 반대쪽 2px)에 — 빛나는 발자국이 몸과 겹치는 동안은 몸 뒤로 (cosmeticFx 저승길 발자국 규칙).

export type CkLayer = "ground" | "body" | "light";
export type CkCmd = {
  /** 그림 (glow = 둥근 빛 TEX.glow) */
  art: CkArtId | "glow";
  frame: number;
  x: number;
  y: number;
  ox: number;
  oy: number;
  alpha: number;
  sx: number;
  sy: number;
  flip: boolean;
  layer: CkLayer;
  depth: number;
  add?: boolean;
  tint?: number;
};

export type CkInput = {
  now: number;
  /** 몸 가운데 x (그림을 놓은 자리) */
  x: number;
  /** 보이는 발바닥 줄 (점프·매달리기로 띄운 만큼 위) */
  feet: number;
  /** 땅 위 발 자리 (발자국) */
  ground: number;
  /** 보이는 몸 꼭대기 y (머리 꾸미기 포함) */
  top: number;
  /** 몸 그림 depth */
  depth: number;
  dir: DirId;
  moving: boolean;
  /** 잠수·해먹·눕기처럼 몸에 붙은 연출을 숨길 때 */
  hidden: boolean;
  reduced: boolean;
  /** 밤(해질녘·밤) */
  night: boolean;
  /** 그림 배율 (바베큐 커짐) */
  k: number;
  /** 화면 밖 (몸 둘레 그림은 건너뛰고 발자국 계산만) */
  offscreen?: boolean;
  /** 12/3 머리 위 자리를 쓸 수 있다 (이름표를 올려 둔 동안 — 비구름이 여기에). false면 비구름·비를 쉰다 */
  cap?: boolean;
};

/** 몸 반너비 (빛 발자국이 몸과 겹치는지) */
const BODY_HALF_W = 7;
const PRINT_POOL = 14;
const PRINT_STEP = 9;
const PRINT_BEHIND = 2;

type Print = { x: number; y: number; born: number; frame: number; art: CkArtId; life: number; glow: boolean };

const FOOT_ART: Readonly<Record<string, { art: CkArtId; life: number; glow?: boolean; alt?: boolean }>> = {
  ink: { art: "ckInk", life: 2600, alt: true },
  fire: { art: "ckFireStep", life: 1700, glow: true },
  shell: { art: "ckShell", life: 2600 },
  puddle: { art: "ckPuddle", life: 2200 },
  // 12/3 2차 (별·금가루는 밤에 빛 층에서 반짝 — 불꽃처럼 몸과 겹치면 몸 뒤로)
  star: { art: "ckStarStep", life: 2000, glow: true },
  flower: { art: "ckFlowerStep", life: 2800 },
  snow: { art: "ckSnowStep", life: 3000, alt: true },
  gold: { art: "ckGoldDust", life: 1800, glow: true },
  note: { art: "ckNoteStep", life: 1900 },
  // 12/10 먼바다 「쥐치포 구이」 (사전에 있던 버프 — 처음 쓰임)
  cat: { art: "ckPawStep", life: 2400, alt: true },
};
/** 발자국 빛 색 (밤) */
const PRINT_GLOW: Partial<Record<CkArtId, number>> = { ckFireStep: 0xff8a3a, ckStarStep: 0xffe070, ckGoldDust: 0xffd060 };
/** 머리 위 비구름 자리 (이름표를 올리는 양 = 구름 높이 + 1px 틈 — CookFxView.headLift) */
export const CK_RAIN_LIFT = CK_ART.ckCloud.h + 1;

/** 결정적 [0,1) */
const h01 = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class CookFxSim {
  private aura: string | null = null;
  private foot: string | null = null;
  private color: string | null = null;
  private prints: Print[] = [];
  private next = 0;
  private walked = 0;
  private lastX = NaN;
  private lastY = NaN;
  private alt = 0;
  /** 사람마다 다른 위상 (모두 같은 박자로 움직이지 않게) */
  private readonly seed = Math.random() * 1000;

  /** 칸별 버프 이름 ("aura.firefly" → "firefly"). null = 없음 */
  set(aura: string | null, foot: string | null, color: string | null): void {
    this.aura = aura;
    if (foot !== this.foot) {
      this.foot = foot;
      this.walked = 0;
    }
    this.color = color;
  }

  get empty(): boolean {
    return !this.aura && !this.foot && !this.color && !this.prints.some((p) => p.born > -Infinity);
  }

  step(f: CkInput, out: CkCmd[]): void {
    this.stepPrints(f, out);
    if (f.hidden || f.offscreen) return;
    const t = f.now + this.seed;
    if (this.aura) aura(this.aura, f, t, out);
    if (this.color) colorExtra(this.color, f, t, out);
  }

  private stepPrints(f: CkInput, out: CkCmd[]): void {
    const spec = this.foot ? FOOT_ART[this.foot] : undefined;
    if (spec && f.moving && !f.hidden) {
      if (Number.isFinite(this.lastX)) this.walked += Math.hypot(f.x - this.lastX, f.ground - this.lastY);
      if (this.walked >= PRINT_STEP) {
        this.walked = 0;
        this.alt ^= 1;
        const hx = f.dir === DIR.left ? -1 : f.dir === DIR.right ? 1 : 0;
        const hy = f.dir === DIR.up ? -1 : f.dir === DIR.down ? 1 : 0;
        const side = this.alt ? 1 : -1;
        const p: Print = {
          x: Math.round(f.x - hx * PRINT_BEHIND + side * 2 * Math.abs(hy)),
          y: Math.round(f.ground - 1 - hy * PRINT_BEHIND + side * Math.abs(hx)),
          born: f.now,
          frame: spec.alt ? this.alt : Math.floor(h01(f.now, this.seed) * CK_ART[spec.art].frames),
          art: spec.art,
          life: spec.life,
          glow: !!spec.glow,
        };
        if (this.prints.length < PRINT_POOL) this.prints.push(p);
        else this.prints[this.next] = p;
        this.next = (this.next + 1) % PRINT_POOL;
      }
    } else if (!f.moving) this.walked = 0;
    this.lastX = f.x;
    this.lastY = f.ground;
    for (const p of this.prints) {
      const age = f.now - p.born;
      if (age < 0 || age >= p.life) continue;
      const alpha = age > p.life - 800 ? (p.life - age) / 800 : 1;
      const a = CK_ART[p.art];
      // 불꽃은 일렁, 금가루는 반짝 (두 장 번갈아)
      const frame = p.art === "ckFireStep" ? Math.floor((age + p.x * 7) / 160) % 2 : p.art === "ckGoldDust" ? Math.floor((age + p.x * 13) / 240) % 2 : p.frame;
      const c = cmd(p.art, frame, p.x, p.y, { oy: 1, alpha, layer: p.glow && f.night ? "light" : "ground", add: p.glow && f.night });
      // 빛나는 발자국이 몸 그림과 겹치면 몸 뒤로 (몸을 덮지 않게)
      if (c.layer === "light" && overBody(c, a, f)) Object.assign(c, { layer: "body", depth: f.depth - 0.3, add: true });
      out.push(c);
      if (p.glow && f.night && !f.offscreen) out.push(cmd("glow", 0, p.x, p.y - 2, { alpha: 0.35 * alpha, sx: 0.16, sy: 0.12, layer: "light", add: true, tint: PRINT_GLOW[p.art] ?? 0xff8a3a }));
    }
  }
}

function overBody(c: CkCmd, a: { w: number; h: number }, f: CkInput): boolean {
  const hw = (a.w * c.sx) / 2;
  const top = c.y - a.h * c.sy * c.oy;
  const bottom = top + a.h * c.sy;
  return Math.abs(c.x - f.x) < BODY_HALF_W * f.k + hw && top < f.feet - 1 && bottom > f.top;
}

function cmd(art: CkCmd["art"], frame: number, x: number, y: number, o: Partial<CkCmd> = {}): CkCmd {
  return { art, frame, x: Math.round(x), y: Math.round(y), ox: 0.5, oy: 0.5, alpha: 1, sx: 1, sy: 1, flip: false, layer: "body", depth: 0, ...o };
}

/** 몸 둘레 효과 (시안 rig.js 반딧불·김·금화 + 나머지) */
function aura(key: string, f: CkInput, t: number, out: CkCmd[]): void {
  const k = f.k;
  const x0 = f.x;
  const feet = f.feet;
  const top = f.top;
  const mid = (top + feet) / 2;
  const d = f.depth;
  const calm = f.reduced ? 0.35 : 1;
  const tt = f.reduced ? t * 0.4 : t;
  switch (key) {
    case "firefly":
      for (let i = 0; i < 4; i++) {
        const a = tt / 1500 + i * 1.7;
        const z = Math.sin(a);
        const x = x0 + (Math.cos(a) * (10 + (i % 2) * 3) + Math.sin(tt / 700 + i * 2) * 2) * k;
        const y = feet - (6 + i * 4.5) * k - Math.sin(tt / 900 + i) * 3;
        const on = Math.sin(tt / 380 + i * 1.9) > -0.3;
        out.push(cmd("ckFirefly", on ? 0 : 1, x, y, { layer: f.night ? "light" : "body", add: f.night, depth: z > 0 ? d + 0.2 : d - 0.2 }));
        out.push(cmd("glow", 0, x, y, { alpha: (on ? 0.55 : 0.25) * (f.night ? 1 : 0.6), sx: f.night ? 0.3 : 0.24, sy: f.night ? 0.3 : 0.24, layer: "light", add: true, tint: 0xd8ff70 }));
      }
      break;
    case "wisp":
      for (let i = 0; i < 3; i++) {
        const a = tt / 1300 + (i * Math.PI * 2) / 3;
        const z = Math.sin(a);
        const x = x0 + Math.cos(a) * 12 * k;
        const y = mid - 2 * k + z * 3 - Math.sin(tt / 500 + i) * 2;
        const frame = Math.floor(tt / 150 + i) % 3;
        out.push(cmd("ckWisp", frame, x, y, { oy: 0.7, layer: f.night && z > 0 ? "light" : "body", add: f.night, depth: z > 0 ? d + 0.2 : d - 0.2, alpha: z < 0 ? 0.75 : 1 }));
        out.push(cmd("glow", 0, x, y - 1, { alpha: f.night ? 0.5 : 0.22, sx: 0.3, sy: 0.3, layer: "light", add: true, tint: 0x6ab8ff }));
      }
      break;
    case "steam":
      for (let i = 0; i < 5; i++) {
        const ph = (tt / 2000 + i / 5) % 1;
        const side = [-1, 1, 0, -1, 1][i];
        const x = x0 + side * (5 + (i > 2 ? 2 : 0)) * k + Math.sin(tt / 500 + i);
        const y = (side === 0 ? top - 1 : top + 7 * k) - ph * 12;
        out.push(cmd(i % 2 ? "ckPuff" : "ckSteam", Math.floor(tt / 300 + i) % (i % 2 ? 2 : 3), x, y, { oy: 1, alpha: Math.min(1, 1.5 * Math.sin(ph * Math.PI)), depth: d + 0.3 }));
      }
      break;
    case "coin":
      for (let i = 0; i < 4; i++) {
        const P = 1500;
        const ph = ((tt + i * 390) % P) / P;
        const sx0 = ([-7, 6, -1, 9][i] + ((Math.floor((tt + i * 390) / P) % 3) - 1) * 2) * k;
        const y0 = top - 6;
        const y1 = feet + 1;
        let y: number;
        let a = 1;
        let fr = Math.floor(tt / 90 + i) % 4;
        if (ph < 0.55) {
          const q = ph / 0.55;
          y = y0 + (y1 - y0) * q * q;
        } else if (ph < 0.75) y = y1 - Math.sin(((ph - 0.55) / 0.2) * Math.PI) * 4;
        else {
          y = y1;
          a = 1 - (ph - 0.75) / 0.25;
          fr = 0;
        }
        const cx = x0 + sx0 + (ph > 0.55 ? (ph - 0.55) * 6 * Math.sign(sx0 || 1) : 0);
        out.push(cmd("ckCoin", fr, cx, y, { oy: 1, alpha: a, depth: d + 0.25 }));
        if (ph > 0.72 && ph < 0.95) out.push(cmd("ckSpark", ph < 0.88 ? 0 : 1, cx + 3, y1 - 4, { depth: d + 0.26 }));
        if (f.night) out.push(cmd("glow", 0, cx, y - 2, { alpha: 0.45 * a, sx: 0.22, sy: 0.22, layer: "light", add: true, tint: 0xffd860 }));
      }
      break;
    case "petal":
      for (let i = 0; i < 5; i++) {
        const P = 2600 + i * 230;
        const ph = ((tt + i * 610) % P) / P;
        const sx0 = (h01(i, Math.floor((tt + i * 610) / P)) - 0.5) * 26 * k;
        const x = x0 + sx0 + Math.sin(ph * 6 + i) * 3 * calm;
        const y = top - 6 + (feet - top + 6) * ph;
        out.push(cmd("ckPetal", Math.floor(tt / 220 + i) % 3, x, y, { alpha: ph > 0.85 ? (1 - ph) / 0.15 : Math.min(1, ph * 6), depth: i % 2 ? d + 0.2 : d - 0.2, flip: i % 2 === 0 }));
      }
      break;
    case "snow":
      for (let i = 0; i < 6; i++) {
        const P = 3000 + i * 300;
        const ph = ((tt + i * 520) % P) / P;
        const sx0 = (h01(i + 7, Math.floor((tt + i * 520) / P)) - 0.5) * 28 * k;
        const x = x0 + sx0 + Math.sin(ph * 5 + i) * 2 * calm;
        const y = top - 8 + (feet - top + 8) * ph;
        out.push(cmd("ckSnow", i % 3 === 0 ? 0 : 1, x, y, { alpha: ph > 0.85 ? (1 - ph) / 0.15 : Math.min(1, ph * 6), depth: i % 2 ? d + 0.2 : d - 0.2 }));
      }
      break;
    case "butterfly":
      for (let i = 0; i < 2; i++) {
        const a = tt / 1700 + i * Math.PI;
        const z = Math.sin(a);
        const x = x0 + Math.cos(a) * 13 * k;
        const y = top + 2 * k + Math.sin(tt / 260 + i * 2) * 2 + z * 2;
        const flap = Math.floor(tt / 130 + i) % 2;
        out.push(cmd("ckButterfly", i * 2 + flap, x, y, { flip: -Math.sin(a) > 0, depth: z > 0 ? d + 0.2 : d - 0.2, alpha: z < 0 ? 0.85 : 1 }));
      }
      break;
    case "bubble":
      for (let i = 0; i < 4; i++) {
        const P = 1900 + i * 170;
        const ph = ((tt + i * 470) % P) / P;
        const side = i % 2 ? 1 : -1;
        const x = x0 + side * (6 + (i > 1 ? 4 : 0)) * k + Math.sin(ph * 8 + i) * 1.5 * calm;
        const y = mid + 4 * k - ph * (feet - top + 6);
        const pop = ph > 0.9;
        out.push(cmd("ckBubble", pop ? 1 : 0, x, y, { alpha: pop ? (1 - ph) * 10 : Math.min(1, ph * 6), depth: d + 0.2 }));
      }
      break;
    case "fish":
      for (let i = 0; i < 2; i++) {
        const a = tt / 1400 + i * Math.PI;
        const z = Math.sin(a);
        const x = x0 + Math.cos(a) * 14 * k;
        const y = mid + 2 * k + z * 3 + Math.sin(tt / 300 + i) * 1;
        const goingRight = -Math.sin(a) > 0;
        out.push(cmd("ckFish", Math.floor(tt / 180 + i) % 2, x, y, { flip: !goingRight, depth: z > 0 ? d + 0.2 : d - 0.2, alpha: z < 0 ? 0.8 : 1 }));
      }
      break;
    case "gull": {
      // 12/10 갈매기 한 마리가 머리 위를 원을 그리며 맴돈다 (뒤로 돌 땐 몸 뒤 · 조금 흐리게, 날갯짓 위 → 펴기 → 아래 → 펴기)
      const a = tt / 1700;
      const z = Math.sin(a);
      const x = x0 + Math.cos(a) * 12 * k;
      const y = top - 7 * k + z * 2.5 + Math.sin(tt / 420) * 1.2 * calm;
      const flap = [0, 1, 2, 1][Math.floor(tt / 140) % 4];
      out.push(cmd("ckGull", flap, x, y, { flip: !(-Math.sin(a) > 0), depth: z > 0 ? d + 0.3 : d - 0.3, alpha: z < 0 ? 0.85 : 1 }));
      break;
    }
    case "heart":
      for (let i = 0; i < 3; i++) {
        const P = 1800;
        const ph = ((tt + i * 600) % P) / P;
        const side = [-1, 1, 0][i];
        const x = x0 + side * 7 * k + Math.sin(ph * 6 + i) * 1.5 * calm;
        const y = mid - ph * (mid - top + 10);
        out.push(cmd("ckHeart", i === 2 ? 0 : 1, x, y, { alpha: ph > 0.7 ? (1 - ph) / 0.3 : Math.min(1, ph * 5), depth: d + 0.25 }));
      }
      break;
    case "note":
      for (let i = 0; i < 3; i++) {
        const P = 2100;
        const ph = ((tt + i * 700) % P) / P;
        const side = i % 2 ? 1 : -1;
        const x = x0 + side * (7 + ph * 6) * k;
        const y = top + 4 * k - ph * 14 + Math.sin(ph * 9) * 1.5 * calm;
        out.push(cmd("ckNote", i % 2, x, y, { alpha: ph > 0.7 ? (1 - ph) / 0.3 : Math.min(1, ph * 5), depth: d + 0.25, flip: side < 0 && i === 0 }));
      }
      break;
    case "paper":
      for (let i = 0; i < 4; i++) {
        const P = 2400 + i * 200;
        const ph = ((tt + i * 600) % P) / P;
        const a = ph * Math.PI * 2 + i * 1.6;
        const z = Math.sin(a);
        const x = x0 + Math.cos(a) * 13 * k;
        const y = top - 2 + (feet - top) * ph * 0.9;
        out.push(cmd("ckPaper", Math.floor(tt / 200 + i) % 3, x, y, { alpha: ph > 0.85 ? (1 - ph) / 0.15 : Math.min(1, ph * 6), depth: z > 0 ? d + 0.2 : d - 0.2, flip: i % 2 === 1 }));
      }
      break;
    case "ring": {
      const phase = Math.floor(tt / 220) % 3;
      const y = mid + 3 * k;
      const s = Math.max(0.6, Math.min(1.4, k));
      out.push(cmd("ckRing", phase * 2, x0, y, { sx: s, sy: s, depth: d - 0.2 }));
      out.push(cmd("ckRing", phase * 2 + 1, x0, y, { sx: s, sy: s, depth: d + 0.2 }));
      if (f.night) out.push(cmd("glow", 0, x0, y, { alpha: 0.18, sx: 0.8 * s, sy: 0.3 * s, layer: "light", add: true, tint: [0xff8ad8, 0x8ad8ff, 0xfff08a][phase] }));
      break;
    }
    // ── 12/3 2차 ──
    case "foam":
      // 바다 거품: 발치에서 뭉게뭉게 올라와 가슴께에서 톡
      for (let i = 0; i < 5; i++) {
        const P = 1700 + i * 150;
        const ph = ((tt + i * 410) % P) / P;
        const side = i % 2 ? 1 : -1;
        const x = x0 + side * [7, 7, 10, 10, 12][i] * k + Math.sin(ph * 7 + i) * 1.5 * calm;
        const y = feet - 2 - ph * (feet - mid + 6 * k);
        const pop = ph > 0.88;
        out.push(cmd("ckFoam", pop ? 2 : i % 2, x, y, { alpha: pop ? (1 - ph) / 0.12 : Math.min(1, ph * 6), depth: i % 2 ? d + 0.2 : d - 0.2 }));
      }
      break;
    case "rain": {
      // 머리 위 먹구름 (이름표를 그만큼 올려 둔 자리) + 몸 앞으로 떨어지는 빗줄기, 발치에 톡 튄다
      if (f.cap === false) break;
      const cy = top - 2;
      const cx = x0 + (f.reduced ? 0 : Math.round(Math.sin(t / 1300)));
      out.push(cmd("ckCloud", Math.floor(tt / 700) % 2, cx, cy, { oy: 1, depth: d + 0.35 }));
      for (let i = 0; i < 4; i++) {
        const P = f.reduced ? 1100 : 520;
        const ph = ((t + i * P * 0.25 + i * 37) % P) / P;
        const n = Math.floor((t + i * P * 0.25 + i * 37) / P);
        const dx = Math.round((h01(i, n) - 0.5) * 12);
        const y1 = feet - 1;
        const y = cy + 1 + ph * (y1 - cy);
        if (ph < 0.86) out.push(cmd("ckDrop", 0, cx + dx, y, { oy: 1, alpha: 0.85, depth: d + 0.3 }));
        else out.push(cmd("ckDrop", 1, cx + dx, y1 + 1, { oy: 1, alpha: (1 - ph) / 0.14, depth: d + 0.3 }));
      }
      break;
    }
    case "zap":
      // 작은 번개: 몸 둘레 아무 데서나 짧게 번쩍 (두 개까지)
      for (let i = 0; i < 2; i++) {
        const P = f.reduced ? 1400 : 700;
        const tt2 = t + i * 350;
        const n = Math.floor(tt2 / P);
        const ph = (tt2 % P) / P;
        if (ph > 0.3) continue;
        const side = (n + i) % 2 ? 1 : -1;
        const x = x0 + side * (8 + h01(n, i + 3) * 4) * k;
        const y = top + 3 + h01(n, i + 5) * (feet - top - 8);
        const flash = ph < 0.2;
        out.push(cmd("ckZap", (n + i) % 2, x, y, { alpha: flash ? 1 : (0.3 - ph) * 10, flip: side < 0, depth: d + 0.25, layer: f.night ? "light" : "body", add: f.night }));
        if (flash) out.push(cmd("glow", 0, x, y, { alpha: f.night ? 0.5 : 0.25, sx: 0.22, sy: 0.22, layer: "light", add: true, tint: 0xfff080 }));
      }
      break;
    case "star":
      // 별 반짝: 몸 양옆 네 자리(위·아래)에서 번갈아 커졌다 작아졌다 (얼굴은 가리지 않는다)
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1;
        const hi = i < 2;
        const x = x0 + side * (hi ? 9 : 11) * k + Math.sin(tt / 900 + i * 2) * 1.2 * calm;
        const y = (hi ? top + 5 * k : mid + 4 * k) + Math.cos(tt / 1100 + i) * 1.5 * calm;
        const tw = Math.sin(tt / 300 + i * 1.6);
        if (tw < -0.6) continue;
        out.push(cmd("ckStar", tw > 0.25 ? 0 : 1, x, y, { alpha: tw > -0.3 ? 1 : (tw + 0.6) / 0.3, depth: d + 0.2, layer: f.night ? "light" : "body", add: f.night }));
        if (f.night && tw > 0.25) out.push(cmd("glow", 0, x, y, { alpha: 0.35, sx: 0.18, sy: 0.18, layer: "light", add: true, tint: 0xffe070 }));
      }
      break;
  }
}

/** 몸 색 버프 덧그림 (그을음 연기·매운 김과 땀·네온·무지개 밤빛·은빛 반짝) */
function colorExtra(key: string, f: CkInput, t: number, out: CkCmd[]): void {
  const k = f.k;
  const top = f.top;
  const mid = (top + f.feet) / 2;
  const d = f.depth;
  switch (key) {
    case "soot":
      for (let i = 0; i < 3; i++) {
        const ph = (t / 1900 + i / 3) % 1;
        const side = [-1, 1, -1][i];
        out.push(cmd("ckSmoke", Math.floor(t / 400 + i) % 2, f.x + side * (5 + ph * 4) * k, top + 5 * k - ph * 7, { oy: 1, alpha: 0.9 * Math.sin(ph * Math.PI), depth: d + 0.3 }));
      }
      break;
    case "spicy":
      for (let i = 0; i < 2; i++) {
        const ph = (t / 1100 + i / 2) % 1;
        out.push(cmd("ckHeat", Math.floor(t / 200 + i) % 2, f.x + (i ? 8 : -8) * k, top + 9 * k - ph * 6, { oy: 1, alpha: Math.sin(ph * Math.PI), depth: d + 0.3 }));
      }
      {
        const sw = (t / 1600) % 1;
        out.push(cmd("ckSweat", 0, f.x + 6 * k, top + 6 * k + sw * 4, { oy: 1, alpha: sw < 0.8 ? 1 : (1 - sw) * 5, depth: d + 0.3 }));
      }
      break;
    case "neon":
      out.push(cmd("glow", 0, f.x, mid, { alpha: f.night ? 0.32 : 0.1, sx: 0.62 * k, sy: 0.8 * k, layer: "light", add: true, tint: 0xb8ff40 }));
      break;
    case "rainbow":
      out.push(cmd("glow", 0, f.x, mid, { alpha: f.night ? 0.16 : 0.08, sx: 0.62 * k, sy: 0.8 * k, layer: "light", add: true, tint: [0xff8ad8, 0x8ad8ff, 0xfff08a][Math.floor(t / 300) % 3] }));
      break;
    case "silver": {
      // 몸 위 아무 곳에서 가끔 반짝 (1.4초에 한 번)
      const P = 1400;
      const n = Math.floor(t / P);
      const ph = (t % P) / P;
      if (ph < 0.3) {
        const x = f.x + (h01(n, 3) - 0.5) * 10 * k;
        const y = top + 3 + h01(n, 5) * (f.feet - top - 6);
        out.push(cmd("ckSpark", ph < 0.15 ? 0 : 1, x, y, { depth: d + 0.3, layer: f.night ? "light" : "body", add: f.night }));
      }
      break;
    }
    case "sea":
      if (f.night) out.push(cmd("glow", 0, f.x, mid, { alpha: 0.12, sx: 0.6 * k, sy: 0.8 * k, layer: "light", add: true, tint: 0x5ad8ff }));
      break;
    // ── 12/3 2차 ──
    case "cold": {
      // 추위: 입김이 호— (얼굴 앞, 2.2초에 한 번). 뒷모습이면 머리 위로 옅게
      const P = 2200;
      const ph = (t % P) / P;
      if (ph < 0.45) {
        const q = ph / 0.45;
        const hx = f.dir === DIR.left ? -1 : f.dir === DIR.right ? 1 : 0;
        const back = f.dir === DIR.up;
        const x = f.x + hx * (6 + q * 4) * k + (hx ? 0 : 3 * k);
        const y = top + (back ? 2 : 9) * k - q * 3;
        out.push(cmd("ckPuff", q < 0.5 ? 1 : 0, x, y, { alpha: Math.sin(q * Math.PI) * (back ? 0.5 : 0.85), sx: 0.7, sy: 0.7, depth: back ? d - 0.2 : d + 0.3 }));
      }
      break;
    }
    case "glow": {
      // 야광: 해질녘·밤에만 몸이 연두빛으로 은은하게 (천천히 숨 쉬듯) + 빛 알갱이 둘
      if (!f.night) break;
      const br = f.reduced ? 1 : 0.85 + 0.15 * Math.sin(t / 700);
      out.push(cmd("glow", 0, f.x, mid, { alpha: 0.42 * br, sx: 0.58 * k, sy: 0.78 * k, layer: "light", add: true, tint: 0xa8ff7a }));
      for (let i = 0; i < 2; i++) {
        const ph = ((t + i * 1100) % 2200) / 2200;
        const x = f.x + (i ? 6 : -6) * k + Math.sin(ph * 6 + i) * 1.5;
        const y = f.feet - 4 - ph * (f.feet - top);
        out.push(cmd("ckFirefly", 1, x, y, { alpha: Math.sin(ph * Math.PI), layer: "light", add: true, tint: 0xc8ffb0, depth: d + 0.2 }));
      }
      break;
    }
    case "goldEdge": {
      // 금빛 테두리: 테 위로 반짝이 하나가 가끔 (1.6초에 한 번) · 밤엔 금빛이 은은하게
      const P = 1600;
      const n = Math.floor(t / P);
      const ph = (t % P) / P;
      if (ph < 0.28) {
        const side = h01(n, 9) < 0.5 ? -1 : 1;
        const x = f.x + side * (5 + h01(n, 4) * 3) * k;
        const y = top + 2 + h01(n, 6) * (f.feet - top - 4);
        out.push(cmd("ckSpark", ph < 0.14 ? 0 : 1, x, y, { depth: d + 0.3, layer: f.night ? "light" : "body", add: f.night }));
      }
      if (f.night) out.push(cmd("glow", 0, f.x, mid, { alpha: 0.14, sx: 0.6 * k, sy: 0.8 * k, layer: "light", add: true, tint: 0xffd060 }));
      break;
    }
  }
}

/** 내 요리 버프(요리 API 응답 — bridge "me:cookBuffs") → 그릴 꾸미기 버프 (기능 버프는 모양 검사에서 빠진다) */
export const cookFxOfBuffs = (list: readonly { id: string; until: number }[] | null | undefined, now = Date.now()): CookFx[] => sanitizeCookFx((list ?? []).map((b) => ({ i: b.id, u: b.until })), now);

/** 칸별 지금 걸린 버프 이름 (없으면 null) */
export type CookSlots = { color: string | null; size: string | null; aura: string | null; foot: string | null; head: string | null; name: string | null; walk: string | null; fun: string | null };
export const EMPTY_SLOTS: CookSlots = { color: null, size: null, aura: null, foot: null, head: null, name: null, walk: null, fun: null };

export function slotsOf(list: readonly CookFx[], now: number): CookSlots {
  const out: CookSlots = { ...EMPTY_SLOTS };
  for (const b of liveCookFx(list, now)) {
    const slot = cookFxSlot(b.i) as keyof CookSlots;
    if (slot in out) out[slot] = b.i.slice(slot.length + 1);
  }
  return out;
}

