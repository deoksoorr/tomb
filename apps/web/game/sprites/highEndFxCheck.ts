import { AVATAR_BODIES } from "@tomb/protocol";
import { avatarFrameGrid } from "./avatar";
import { DIR8, HE_FX_ART, HE_HALF_W, heAuraRaw, heTrailRaw, trailStep, type HeCmd, type HePrint } from "./highEndFx";

// 12/12 하이엔드 오라·발자국 깊이 검사 공용 (highEndFx*.test.ts — 시안 fxrender3 judge와 같은 규칙, 게임 그림·게임 몸 마스크로).
//  게임 그리기 순서: ground(바닥) → body 깊이 <0(몸 뒤) → 아바타 → body 깊이 ≥0(몸 앞) → light(맨 위 빛)
//  passThrough  같은 입자가 몸과 겹친 채로 뒤 ↔ 앞 층이 바뀐 판 (= 몸을 뚫고 지나감)
//  backOver     궤도상 뒤(z<0)인 것이 몸 위(앞 층·빛 층)에 그려져 몸과 겹친 판
//  ringHigh     발밑 고리 앞쪽 반이 발 띠(몸 맨 아래 4줄) 위로 몸을 덮은 판
//  haloOver     밤 후광이 몸을 덮은 판

const FOOT = 74;
const X0 = 75;
export const FX_BODIES = AVATAR_BODIES.map((b) => b.id);
const DIRS = ["down", "left", "right", "up"] as const;
const STAND = [0, 1, 2, 3, 4, 5];
const SIT = [12, 13];

type ArtPx = { w: number; h: number; frames: number; a: Float32Array };
const ART_PX = new Map<string, ArtPx>();
function artPx(name: string): ArtPx {
  let r = ART_PX.get(name);
  if (r) return r;
  const id = `he${name[0].toUpperCase()}${name.slice(1)}` as keyof typeof HE_FX_ART;
  const def = HE_FX_ART[id];
  if (!def) throw new Error(`그림 없음 ${name}`);
  const g = def.build();
  const a = new Float32Array(g.w * g.h);
  for (let i = 0; i < a.length; i++) a[i] = (g.px[i] & 255) / 255;
  r = { w: def.w, h: def.h, frames: def.frames, a };
  ART_PX.set(name, r);
  return r;
}
/** 명령 하나가 덮는 몸 칸 (몸 칸 20×28 안, 알파 thr 넘는 점) */
function cells(c: HeCmd, thr: number): number[] {
  const A = artPx(c.art);
  const sx = Math.abs(c.sx ?? 1);
  const sy = Math.abs(c.sy ?? 1);
  const w = Math.max(1, Math.round(A.w * sx));
  const h = Math.max(1, Math.round(A.h * sy));
  const x0 = Math.round(c.x - (c.ox ?? 0.5) * w);
  const y0 = Math.round(c.y - (c.oy ?? 0.5) * h);
  const al = c.alpha ?? 1;
  const out: number[] = [];
  if (al <= 0.01) return out;
  const bx0 = X0 - 10;
  const by0 = FOOT - 27;
  const fr = Math.max(0, Math.min(A.frames - 1, c.frame | 0));
  const fw = A.w * A.frames;
  for (let yy = Math.max(0, by0 - y0); yy < Math.min(h, by0 + 28 - y0); yy++) {
    const sy0 = Math.min(A.h - 1, Math.floor(yy / sy));
    for (let xx = Math.max(0, bx0 - x0); xx < Math.min(w, bx0 + 20 - x0); xx++) {
      const sx0 = Math.min(A.w - 1, Math.floor(xx / sx));
      if (A.a[sy0 * fw + fr * A.w + sx0] * al >= thr) out.push((y0 + yy - by0) * 20 + (x0 + xx - bx0));
    }
  }
  return out;
}
type Mask = { m: Uint8Array; bot: number; key: string };
const MASKS = new Map<string, Mask>();
function maskOf(body: string, dir: (typeof DIRS)[number], col: number): Mask {
  const key = `${body}/${dir}/${col}`;
  let r = MASKS.get(key);
  if (r) return r;
  const view = dir === "down" ? "down" : dir === "up" ? "up" : "side";
  const g0 = avatarFrameGrid(body, view, col, "#9fb8d8", []);
  const g = dir === "left" ? g0.mirrored() : g0;
  const m = new Uint8Array(20 * 28);
  let bot = 0;
  for (let y = 0; y < 28; y++)
    for (let x = 0; x < 20; x++)
      if ((g.get(x, y) & 255) >= 160) {
        m[y * 20 + x] = 1;
        bot = Math.max(bot, y);
      }
  r = { m, bot, key };
  MASKS.set(key, r);
  return r;
}
/** 몸 반너비를 시트 그림에서 잰다 (모든 방향 · 서기·걷기·앉기 — HE_HALF_W와 같아야 한다) */
export function measureHalfW(body: string): number {
  let h = 0;
  for (const d of DIRS) for (const c of [...STAND, ...SIT]) {
    const mk = maskOf(body, d, c);
    for (let y = 0; y < 28; y++) for (let x = 0; x < 20; x++) if (mk.m[y * 20 + x]) h = Math.max(h, 10 - x, x - 9);
  }
  return h;
}
const artTopOf = (body: string) => 27 - Math.min(...[...maskOf(body, "down", 0).m].map((v, i) => (v ? (i / 20) | 0 : 99)));

export type DepthRes = { passThrough: number; backOver: number; ringHigh: number; haloOver: number; frames: number; maxCmd: number; examples: string[] };
const newRes = (): DepthRes => ({ passThrough: 0, backOver: 0, ringHigh: 0, haloOver: 0, frames: 0, maxCmd: 0, examples: [] });
function judge(cmds: HeCmd[], masks: Mask[], state: Map<string, { under: boolean; ov: boolean }>[], res: DepthRes, t: number): void {
  const pts = cmds.map((c) => cells(c, c.kind === "halo" ? 0.06 : 0.12));
  cmds.forEach((c, ci) => {
    const under = c.layer === "ground" || (c.layer === "body" && (c.depth ?? 0) < 0);
    const pid = c.pid ?? `${c.art}#${ci}`;
    masks.forEach((mk, mi) => {
      let ov = false;
      let high = false;
      for (const p of pts[ci])
        if (mk.m[p]) {
          ov = true;
          if (((p / 20) | 0) < mk.bot - 3) high = true;
        }
      if (ov && !under) {
        if (c.kind === "halo") {
          res.haloOver++;
          if (res.examples.length < 6) res.examples.push(`후광 ${mk.key} t${t}`);
        } else if ((c.z ?? 1) < 0) {
          res.backOver++;
          if (res.examples.length < 6) res.examples.push(`뒤인데 앞 ${c.art} ${mk.key} t${t}`);
        } else if (c.kind === "ringF" && high) {
          res.ringHigh++;
          if (res.examples.length < 6) res.examples.push(`고리 앞쪽 반이 발 위 ${c.art} ${mk.key} t${t}`);
        }
      }
      const prev = state[mi].get(pid);
      if (prev && prev.under !== under && (prev.ov || ov)) {
        res.passThrough++;
        if (res.examples.length < 6) res.examples.push(`지나감 ${pid} ${mk.key} t${t}`);
      }
      state[mi].set(pid, { under, ov });
    });
  });
  const live = new Set(cmds.map((c, ci) => c.pid ?? `${c.art}#${ci}`));
  for (const st of state) for (const k of st.keys()) if (!live.has(k)) st.delete(k);
  res.frames += masks.length;
}

/** 오라: 몸 23종 × 서기(4방향 × 서기·걷기 6열)·앉기(4방향 × 2열) × 낮·밤 × 0~9.6초 (step ms마다) */
export function checkAura(id: string, step = 40, bodies: readonly string[] = FX_BODIES): DepthRes {
  const res = newRes();
  for (const body of bodies) {
    const artTop = artTopOf(body);
    const hw = HE_HALF_W[body] ?? 8;
    for (const seated of [false, true]) {
      const masks: Mask[] = [];
      for (const d of DIRS) for (const c of seated ? SIT : STAND) masks.push(maskOf(body, d, c));
      for (const night of [false, true]) {
        const state = masks.map(() => new Map<string, { under: boolean; ov: boolean }>());
        for (let t = 0; t <= 9600; t += step) {
          const cmds = heAuraRaw(id, { t, x: X0, y: FOOT, headY: FOOT, artTop, halfW: hw, night, moving: false, seated });
          res.maxCmd = Math.max(res.maxCmd, cmds.length);
          judge(cmds, masks, state, res, t);
        }
      }
    }
  }
  return res;
}
const SPRITE_DIR = (d: number): (typeof DIRS)[number] => (d === 2 ? "down" : d === 6 ? "up" : d === 0 || d === 1 || d === 7 ? "right" : "left");
/** 발자국: 몸 23종 × 8방향(그 방향 걷기 4열) × 낮·밤 × 0~6초, speed px/s로 걷는 몸 기준 */
export function checkTrail(id: string, speed = 56, step = 40, bodies: readonly string[] = FX_BODIES): DepthRes {
  const res = newRes();
  for (const body of bodies)
    for (let d = 0; d < 8; d++) {
      const [hx, hy] = DIR8[d];
      const masks = [2, 3, 4, 5].map((c) => maskOf(body, SPRITE_DIR(d), c));
      for (const night of [false, true]) {
        const state = masks.map(() => new Map<string, { under: boolean; ov: boolean }>());
        const prints: { dist: number; t0: number; n: number; d: number }[] = [];
        let last = -999;
        let n = 0;
        for (let t = 0; t <= 6000; t += step) {
          const dist = (t * speed) / 1000;
          if (dist - last >= trailStep(id, speed)) {
            prints.push({ dist, t0: t, n: n++, d });
            last = dist;
          }
          const rel: HePrint[] = prints.map((p) => ({ x: Math.round(X0 - hx * (dist - p.dist)), y: Math.round(FOOT - hy * (dist - p.dist)), t0: p.t0, n: p.n, d: p.d }));
          const cmds = heTrailRaw(id, rel, t, night);
          res.maxCmd = Math.max(res.maxCmd, cmds.length);
          judge(cmds, masks, state, res, t);
        }
      }
    }
  return res;
}
