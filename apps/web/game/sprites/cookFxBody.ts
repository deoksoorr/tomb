import { itemById } from "@tomb/protocol";
import { AV_ANIM, AV_COLS, AV_H, AV_W, BODY_BASE, BODY_METRICS, bodyOf, buildAvatarSheetGrid, faceAnchor, withDyePart } from "./avatar";
import { Grid } from "./pixel";

// 12/1 요리 「몸 색」 버프: 아바타 시트에서 염색되는 천 픽셀(머리·몸 부위)만 다시 칠한 변형 시트 (시안 buff.js의 rainbow·spicy·soot 방식).
// 천 = 머리·몸 부위를 아주 밝게/아주 어둡게 칠한 두 시트를 비교해 달라지는 픽셀 (외곽선·눈·발·모자 같은 꾸미기는 그대로).
// 프레임마다 천의 밝기 범위를 0..1로 펴서 칠한다 → 검정·흰색으로 염색한 몸도 명암 단계(3~4단)가 그대로 남는다.
// 흑백 사진·세피아는 사진처럼 그림 전체(테·꾸미기 포함)를 바꾼다. 그을음(탄 요리)은 얼굴 둘레 천만 군데군데 검게.
// 픽셀을 옮기지 않으므로 프레임 칸(20×28)·모양(알파)은 원본과 같다 — 잘림 시험이 확인한다.

/** 다시 칠하는 몸 색 버프 (칸 color) — 모르는 것은 원래 시트 */
export const CK_COLOR_KEYS = ["rainbow", "silver", "spicy", "mono", "neon", "sepia", "sick", "cherry", "sea", "soot", "cold", "ghost", "sunset", "goldEdge", "glow"] as const;
export type CkColorKey = (typeof CK_COLOR_KEYS)[number];
/** 천을 다시 칠하는 것 (12/3 2차: 추위·야광 더함. 노을은 아직 — 원래 시트 그대로) */
const PAINTED = new Set<string>(["rainbow", "silver", "spicy", "mono", "neon", "sepia", "sick", "cherry", "sea", "soot", "cold", "glow", "sunset"]);
export const ckColorPainted = (key: string): boolean => PAINTED.has(key);
/** 12/3 다시 칠하지 않고 그림으로 하는 몸 색: 금빛 테두리 = 시트 바깥 테(넓힌 칸), 유령 = 몸 그림 투명도 (AvatarView) */
export const ckColorDrawn = (key: string): boolean => key === "goldEdge" || key === "ghost";

const PROBE_HI = "#fcfcfc";
const PROBE_LO = "#040404";

const maskCache = new Map<string, Uint8Array>();
/** 천 가면 (시트와 같은 배치, 1 = 천). 꾸미기·몸마다 기억 (최근 16개) */
export function clothMask(spec: string, look: readonly string[], body: string): Uint8Array {
  const key = `${look.join(",")}|${bodyOf(body)}|${spec.split("|")[3] ?? ""}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const probe = (c: string) => withDyePart(withDyePart(spec, "head", c), "body", c);
  const a = buildAvatarSheetGrid(probe(PROBE_HI), look, body).px;
  const b = buildAvatarSheetGrid(probe(PROBE_LO), look, body).px;
  const m = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) if ((a[i] & 255) > 0 && a[i] !== b[i]) m[i] = 1;
  if (maskCache.size >= 16) maskCache.delete(maskCache.keys().next().value!);
  maskCache.set(key, m);
  return m;
}

// ── 색 도구 ──
function hsl(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 1) + 1) % 1;
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    t = ((t % 1) + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
const lumOf = (v: number) => (0.299 * (v >>> 24) + 0.587 * ((v >>> 16) & 255) + 0.114 * ((v >>> 8) & 255)) / 255;
const pack = (r: number, g: number, b: number, a: number) => ((Math.round(clamp(r)) << 24) | (Math.round(clamp(g)) << 16) | (Math.round(clamp(b)) << 8) | a) >>> 0;
const clamp = (x: number) => Math.max(0, Math.min(255, x));
const mixTo = (v: number, c: [number, number, number], t: number) => pack((v >>> 24) * (1 - t) + c[0] * t, ((v >>> 16) & 255) * (1 - t) + c[1] * t, ((v >>> 8) & 255) * (1 - t) + c[2] * t, v & 255);

/** 시트 행(방향) → 얼굴 보기 */
const ROW_DIR = ["down", "left", "right", "up"] as const;

/** 몸마다 목 줄 (서 있는 프레임 원본 y — 이 위가 머리). 시안 tr.mjs NECK 그대로 */
function neckOf(body: string): number {
  const b = bodyOf(body);
  const base = BODY_BASE[b];
  if (base === "round") return b === "cup" || b === "tube" ? 23 : 24;
  if (base === "tall") return 16;
  return 27 - BODY_METRICS[b].shoulder - 1;
}

type Frame = { ox: number; oy: number; lo: number; hi: number; neck: number; fx: number; fy: number; view: "down" | "side" | "up" };

/** 프레임 칸의 맨 윗줄 (불투명 픽셀) */
function topOf(px: Uint32Array, w: number, ox: number, oy: number): number {
  for (let y = 0; y < AV_H; y++) for (let x = 0; x < AV_W; x++) if ((px[(oy + y) * w + ox + x] & 255) >= 40) return y;
  return AV_H - 1;
}

/**
 * 변형 시트 (그리드). key = 몸 색 버프 이름 (CK_COLOR_KEYS), 12/3부터는 「+」로 이은 묶음도 된다 (예: "rainbow+bighead+chef" — ckSheetKey).
 * 대두·금빛 테두리가 있으면 칸을 넓힌다 (ckSheetPad — 원래 그림은 칸 아래 가운데, 발바닥 줄은 칸 맨 아래 그대로)
 */
export function cookColorSheet(spec: string, look: readonly string[], body: string, key: string): Grid {
  const parts = key.split("+");
  const color = parts.find((p) => PAINTED.has(p)) ?? null;
  const lk = parts.includes("chef") ? withChefHat(look) : look;
  const g = buildAvatarSheetGrid(spec, lk, body);
  if (color) recolorSheet(g, clothMask(spec, lk, body), body, color);
  const pad = ckSheetPad(key);
  if (!pad.x && !pad.top) return g;
  const neck = parts.includes("bighead") ? headNecks(spec, lk, body) : null;
  const out = padSheet(g, pad);
  if (neck) bigHeadSheet(out, pad, neck, bigHeadScale(out, pad, neck));
  if (parts.includes("goldEdge")) goldRimSheet(out, pad);
  return out;
}

// ── 12/3 변형 시트 묶음 (몸 색 · 대두 · 요리사 모자) ──

/** 대두·금빛 테두리 변형 시트의 칸 여백 (양옆 x · 위 top). 32×40 칸 = 시안 좌표와 같다 */
export const CK_PAD = { x: 6, top: 12 } as const;
const NO_PAD = { x: 0, top: 0 } as const;
export const ckSheetPad = (key: string | null | undefined): { x: number; top: number } => (key && /(^|\+)(bighead|goldEdge)(\+|$)/.test(key) ? CK_PAD : NO_PAD);

/** 칸별 버프 → 변형 시트 묶음 이름 (없으면 null). 몸 색(칠하기·금빛 테두리) · 대두 · 요리사 모자 순 */
export function ckSheetKey(color: string | null, size: string | null, head: string | null): string | null {
  const parts: string[] = [];
  if (color && (PAINTED.has(color) || color === "goldEdge")) parts.push(color);
  if (size === "bighead") parts.push("bighead");
  if (head === "chef") parts.push("chef");
  return parts.length ? parts.join("+") : null;
}

/** 요리사 모자 버프: 머리 칸 꾸미기를 요리사 모자로 바꿔 쓴다 (다른 칸 꾸미기는 그대로) */
export function withChefHat(look: readonly string[]): string[] {
  return [...look.filter((id) => itemById(id)?.slot !== "head"), "hat_chef"];
}

/** 변형 시트에 쓰는 꾸미기 목록 (요리사 모자면 바꿔 쓴 것) */
export const ckSheetLook = (look: readonly string[], key: string | null | undefined): readonly string[] => (key && key.split("+").includes("chef") ? withChefHat(look) : look);

const artTopCache = new Map<string, number>();
/**
 * 변형 시트의 그림 맨 위 (발바닥에서 위로 px — avatarArtTop과 같은 셈: 서 있는 두 장 × 앞·옆·뒤 중 가장 높은 곳).
 * 대두·요리사 모자는 머리가 높아진다 → 이름표·머리 위 아이콘을 이만큼 올린다
 */
export function ckSheetArtTop(spec: string, look: readonly string[], body: string, key: string, base: number): number {
  const ck = `${key}|${bodyOf(body)}|${look.join(",")}|${spec.split("|")[3] ?? ""}`;
  const hit = artTopCache.get(ck);
  if (hit !== undefined) return hit;
  const g = cookColorSheet(spec, look, body, key);
  const pad = ckSheetPad(key);
  const cw = AV_W + pad.x * 2;
  const ch = AV_H + pad.top;
  let top = base;
  for (const row of [0, 2, 3])
    for (let col = AV_ANIM.idle.col; col < AV_ANIM.idle.col + AV_ANIM.idle.frames; col++) {
      const t = cellTop(g.px, g.w, col * cw, row * ch, cw, ch, 128);
      if (t < ch) top = Math.max(top, ch - 1 - t);
    }
  if (artTopCache.size >= 64) artTopCache.delete(artTopCache.keys().next().value!);
  artTopCache.set(ck, top);
  return top;
}

function cellTop(px: Uint32Array, w: number, ox: number, oy: number, cw: number, ch: number, min = 40): number {
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if ((px[(oy + y) * w + ox + x] & 255) >= min) return y;
  return ch;
}

/** 칸마다 여백을 둔 시트로 옮긴다 (원래 그림 = 칸 아래 가운데) */
function padSheet(g: Grid, pad: { x: number; top: number }): Grid {
  const cw = AV_W + pad.x * 2;
  const ch = AV_H + pad.top;
  const out = new Grid(cw * AV_COLS, ch * 4);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < AV_COLS; col++)
      for (let y = 0; y < AV_H; y++) {
        const s = (row * AV_H + y) * g.w + col * AV_W;
        out.px.set(g.px.subarray(s, s + AV_W), (row * ch + pad.top + y) * out.w + col * cw + pad.x);
      }
  return out;
}

/** 대두 배율 (몸마다 하나 — 모든 프레임이 칸 둘레 2px 안에 들어오는 만큼, 최대 1.5배) */
const BIGHEAD_MAX = 1.5;

/** 몸마다 서 있는 프레임의 목 줄 (이 줄 위 = 머리. 머리 부위 천 맨 아래 + 1, 몸통이 그보다 높으면 몸통 위) */
const BIGHEAD_NECK: Partial<Record<string, number>> = { round: 20, cup: 19, tube: 20, boutique: 20, sheet: 17, box: 18, otter: 20 }; // 12/12 서핑 해달 유령은 동글이 뼈대 (몸 전체가 머리 색)

const neckCache = new Map<string, Int8Array>();
/**
 * 프레임마다 목 줄 (원래 칸 y, 이 줄 위가 머리). 머리 부위(염색 머리 칸)를 아주 밝게/어둡게 칠해 보고 달라지는 픽셀의 맨 위가
 * 서 있는 프레임보다 얼마나 내려갔는지로 옮긴다 (두 팔을 머리 위로 올린 프레임도 머리 자리로 — 그림 맨 위로 재면 팔에 속는다)
 */
function headNecks(spec: string, look: readonly string[], body: string): Int8Array {
  const b = bodyOf(body);
  const key = `${b}|${look.join(",")}`;
  const hit = neckCache.get(key);
  if (hit) return hit;
  const probe = (c: string) => buildAvatarSheetGrid(withDyePart(spec, "head", c), look, b).px;
  const hi = probe(PROBE_HI);
  const lo = probe(PROBE_LO);
  const w = AV_W * AV_COLS;
  const headTop = (row: number, col: number): number => {
    for (let y = 0; y < AV_H; y++) for (let x = 0; x < AV_W; x++) {
      const i = (row * AV_H + y) * w + col * AV_W + x;
      if ((hi[i] & 255) > 0 && hi[i] !== lo[i]) return y;
    }
    return -1;
  };
  const headBottom = (row: number, col: number): number => {
    for (let y = AV_H - 1; y >= 0; y--) for (let x = 0; x < AV_W; x++) {
      const i = (row * AV_H + y) * w + col * AV_W + x;
      if ((hi[i] & 255) > 0 && hi[i] !== lo[i]) return y;
    }
    return -1;
  };
  const out = new Int8Array(4 * AV_COLS);
  for (let row = 0; row < 4; row++) {
    const stand = headTop(row, 0);
    const neck0 = BIGHEAD_NECK[b] ?? Math.min(neckOf(b) + 1, headBottom(row, 0) + 1);
    for (let col = 0; col < AV_COLS; col++) {
      const t = headTop(row, col);
      let n = t < 0 || stand < 0 ? neck0 : neck0 + t - stand;
      // 수영·잠수는 물 줄(22) 아래를 키우지 않는다
      if (col >= AV_ANIM.swim.col && col < AV_ANIM.dive.col + AV_ANIM.dive.frames) n = Math.min(n, 22);
      out[row * AV_COLS + col] = Math.max(1, Math.min(AV_H - 2, n));
    }
  }
  if (neckCache.size >= 16) neckCache.delete(neckCache.keys().next().value!);
  neckCache.set(key, out);
  return out;
}

/** 머리(목 줄 위) 가로 범위 → 키울 기준점 x (칸 좌표, 연속값) */
function headSpan(px: Uint32Array, w: number, ox: number, oy: number, neck: number, cw: number): { l: number; r: number; t: number } | null {
  let l = cw;
  let r = -1;
  let t = -1;
  for (let y = 0; y < neck; y++)
    for (let x = 0; x < cw; x++)
      if ((px[(oy + y) * w + ox + x] & 255) > 0) {
        if (t < 0) t = y;
        if (x < l) l = x;
        if (x > r) r = x;
      }
  return r < 0 ? null : { l, r, t };
}

/** 몸 하나에 쓸 대두 배율: 모든 프레임에서 키운 머리가 칸 둘레 1px 안에 들어오는 가장 큰 값 (최대 BIGHEAD_MAX) */
function bigHeadScale(g: Grid, pad: { x: number; top: number }, neck: Int8Array): number {
  const cw = AV_W + pad.x * 2;
  const ch = AV_H + pad.top;
  let s = BIGHEAD_MAX;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < AV_COLS; col++) {
      const n = pad.top + neck[row * AV_COLS + col];
      const sp = headSpan(g.px, g.w, col * cw, row * ch, n, cw);
      if (!sp) continue;
      const cx = (sp.l + sp.r + 1) / 2;
      // 위: n − (n − t)·s ≥ 2 · 옆: cx ± (반너비)·s 가 [2, cw − 2] 안 (금빛 테두리를 같이 둘러도 칸 둘레 1px이 빈다)
      if (n - sp.t > 0) s = Math.min(s, (n - 2) / (n - sp.t));
      s = Math.min(s, (cx - 2) / (cx - sp.l), (cw - 2 - cx) / (sp.r + 1 - cx));
    }
  return Math.max(1, s);
}

/** 대두: 목 줄 위(머리·모자)를 목 가운데 기준으로 키워 다시 그린다 (가장 가까운 픽셀 — 목 줄 아래 몸은 그대로) */
function bigHeadSheet(g: Grid, pad: { x: number; top: number }, neck: Int8Array, s: number): void {
  const cw = AV_W + pad.x * 2;
  const ch = AV_H + pad.top;
  const src = new Uint32Array(cw * ch);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < AV_COLS; col++) {
      const ox = col * cw;
      const oy = row * ch;
      const n = pad.top + neck[row * AV_COLS + col];
      const sp = headSpan(g.px, g.w, ox, oy, n, cw);
      if (!sp) continue;
      for (let y = 0; y < ch; y++) src.set(g.px.subarray((oy + y) * g.w + ox, (oy + y) * g.w + ox + cw), y * cw);
      const cx = (sp.l + sp.r + 1) / 2;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < cw; x++) {
          const sx = Math.floor(cx + (x + 0.5 - cx) / s);
          const sy = Math.floor(n + (y + 0.5 - n) / s);
          const v = sx >= 0 && sx < cw && sy >= 0 && sy < n ? src[sy * cw + sx] : 0;
          g.px[(oy + y) * g.w + ox + x] = v;
        }
    }
}

/** 금빛 테두리: 그림 바깥에 금 테 한 줄 (왼쪽 위 = 밝은 금, 오른쪽 아래 = 짙은 금 — 빛 방향). 발밑 그림자에는 두르지 않는다 */
function goldRimSheet(g: Grid, pad: { x: number; top: number }): void {
  const cw = AV_W + pad.x * 2;
  const ch = AV_H + pad.top;
  // 물결 줄(수영·잠수)은 그림이 아니다
  const solid = (x: number, y: number, ox: number, oy: number) => {
    if (x < 0 || y < 0 || x >= cw || y >= ch) return false;
    const v = g.px[(oy + y) * g.w + ox + x];
    return (v & 255) >= 120 && v >>> 8 !== 0xcfe8f4;
  };
  const add: number[] = [];
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < AV_COLS; col++) {
      const ox = col * cw;
      const oy = row * ch;
      for (let y = 1; y < ch; y++)
        for (let x = 1; x < cw - 1; x++) {
          if ((g.px[(oy + y) * g.w + ox + x] & 255) > 0) continue;
          const below = solid(x, y + 1, ox, oy);
          const right = solid(x + 1, y, ox, oy);
          const above = solid(x, y - 1, ox, oy);
          const left = solid(x - 1, y, ox, oy);
          // 좁은 틈(후광 고리 속·팔과 몸 사이 1px)은 메우지 않는다
          if ((!below && !right && !above && !left) || (above && below) || (left && right)) continue;
          // 그림의 위·왼쪽 면에 붙은 테 = 빛 받는 쪽
          const c = below || right ? ((x + y) % 5 === 0 ? 0xfff6c8 : 0xffd84a) : (x + y) % 2 ? 0xc8861a : 0xd89a26;
          add.push(ox + x, oy + y, c);
        }
    }
  for (let i = 0; i < add.length; i += 3) g.set(add[i], add[i + 1], add[i + 2], 235);
}

/** 시트 그리드를 그 자리에서 다시 칠한다 (시험이 같은 함수를 쓴다) */
export function recolorSheet(g: Grid, mask: Uint8Array, body: string, key: string): void {
  const w = g.w;
  const px = g.px;
  const neck0 = neckOf(body);
  for (let row = 0; row < 4; row++) {
    const stand = topOf(px, w, 0, row * AV_H);
    const dirName = ROW_DIR[row];
    const face = faceAnchor(body, dirName);
    for (let col = 0; col < AV_COLS; col++) {
      const ox = col * AV_W;
      const oy = row * AV_H;
      const dy = topOf(px, w, ox, oy) - stand;
      let lo = 1;
      let hi = 0;
      for (let y = 0; y < AV_H; y++)
        for (let x = 0; x < AV_W; x++) {
          const i = (oy + y) * w + ox + x;
          if (!mask[i] || (px[i] & 255) < 100) continue;
          const l = lumOf(px[i]);
          if (l < lo) lo = l;
          if (l > hi) hi = l;
        }
      if (hi < lo) {
        lo = 0;
        hi = 1;
      }
      hi = Math.max(hi, lo + 0.05);
      const fr: Frame = { ox, oy, lo, hi, neck: neck0 + dy, fx: Math.round(10 + face.dx), fy: AV_H - 1 - face.up + dy, view: row === 0 ? "down" : row === 3 ? "up" : "side" };
      paintFrame(px, w, mask, fr, key);
    }
  }
}

function paintFrame(px: Uint32Array, w: number, mask: Uint8Array, f: Frame, key: string): void {
  const whole = key === "mono" || key === "sepia";
  // 그을음 진한 점 (시안 buff.js B.soot — 얼굴 가운데 기준)
  const fx = f.fx + (f.view === "side" ? -1 : 0);
  const fy = f.fy - 1;
  const solid =
    key === "soot"
      ? new Set(
          (f.view === "up" ? [[-3, -3], [2, -2], [-1, 1]] : f.view === "side" ? [[-3, -4], [1, 1], [-4, 1]] : [[-6, 0], [4, 1], [-1, -5]]).flatMap(([a, b]) => [0, 1, AV_W, AV_W + 1].map((o) => (fy + b) * AV_W + fx + a + o)),
        )
      : null;
  for (let y = 0; y < AV_H; y++)
    for (let x = 0; x < AV_W; x++) {
      const i = (f.oy + y) * w + f.ox + x;
      const v = px[i];
      const a = v & 255;
      if (!a) continue;
      const cloth = mask[i] === 1;
      if (!cloth && !whole) continue;
      const k = cloth ? Math.max(0, Math.min(1, (lumOf(v) - f.lo) / (f.hi - f.lo))) : lumOf(v);
      // 시안 좌표(32×40 칸, 원본 + (6, 12))에 맞춘 띠 위치
      const X = x + 6;
      const Y = y + 12;
      let c: [number, number, number] | null = null;
      switch (key) {
        case "rainbow":
          c = hsl((X * 0.5 + Y) / 22 + 0.15, 0.8, 0.44 + k * 0.38);
          break;
        case "spicy":
          if (y < f.neck) c = hsl(0.985 + k * 0.03, 0.9, 0.4 + k * 0.32);
          else px[i] = mixTo(v, hsl(0, 0.7, 0.34 + k * 0.3), 0.55);
          break;
        case "sick":
          if (y < f.neck) c = hsl(0.27 + k * 0.03, 0.5, 0.36 + k * 0.32);
          else px[i] = mixTo(v, hsl(0.28, 0.42, 0.34 + k * 0.3), 0.5);
          break;
        case "silver":
          c = hsl(0.6, 0.12, 0.5 + k * 0.4);
          // 위쪽 가장자리 한 줄은 더 밝게 (금속 광택)
          if (y > 0 && !mask[i - w]) c = hsl(0.6, 0.1, 0.94);
          break;
        case "neon":
          c = hsl(0.24, 1, 0.42 + k * 0.36);
          break;
        case "cherry":
          c = hsl(0.94, 0.72, 0.6 + k * 0.3);
          break;
        case "sunset": {
          // 12/10 노을빛: 위는 분홍 보라 → 아래는 주황 (퇴근길 하늘처럼 세로로 번진다)
          const v2 = Math.max(0, Math.min(1, (Y - 14) / 32));
          c = hsl(0.84 + v2 * 0.3, 0.75, 0.5 + k * 0.32);
          break;
        }
        case "cold":
          // 추워서 새파래짐: 얼굴 쪽이 더 질린 파랑, 몸은 서늘한 하늘빛
          c = y < f.neck ? hsl(0.6, 0.62, 0.36 + k * 0.38) : hsl(0.56, 0.5, 0.42 + k * 0.36);
          break;
        case "glow":
          // 야광 도료: 낮엔 옅은 연두 미색 (밤에는 CookFxSim이 빛을 얹는다)
          c = hsl(0.27, 0.5, 0.58 + k * 0.32);
          break;
        case "sea": {
          const wave = Math.sin((X * 0.8 - Y) / 2.4) > 0.55 ? 0.08 : 0;
          c = hsl(0.52 + 0.03 * Math.sin((X + Y * 0.6) / 3), 0.65, Math.min(0.9, 0.36 + k * 0.36 + wave));
          break;
        }
        case "mono": {
          const l = cloth ? 0.22 + k * 0.7 : k;
          c = [l * 255, l * 255, l * 255];
          break;
        }
        case "sepia": {
          const l = cloth ? 0.24 + k * 0.62 : k;
          c = hsl(0.09, cloth ? 0.42 : 0.3, l);
          break;
        }
        case "soot": {
          // 그을음 얼룩 (뺨·이마에 2×2 덩이) + 얼굴 둘레 듬성듬성 옅은 그을음. 아주 어두운 천에는 잿빛으로 (검은 몸에서도 보이게)
          const e = ((x - fx) / 6) ** 2 + ((y - fy) / 4.6) ** 2;
          const s = solid!.has(y * AV_W + x) ? 0.26 : e < 1.1 && (x * 3 + y * 5) % 7 === 0 ? 0.62 : 1;
          if (s >= 1) break;
          const ash = lumOf(v) < 0.3;
          const to = ash ? [150, 144, 140] : [20, 16, 18];
          const t = ash ? (1 - s) * 0.85 : 1 - s;
          px[i] = pack((v >>> 24) * (1 - t) + to[0] * t, ((v >>> 16) & 255) * (1 - t) + to[1] * t, ((v >>> 8) & 255) * (1 - t) + to[2] * t, a);
          break;
        }
      }
      if (c) px[i] = pack(c[0], c[1], c[2], a);
    }
}

// ── 몸 크기 (그림 배율 — 바베큐 커짐처럼 발바닥 원점 기준, 발은 그대로 땅에) ──
export const CK_SIZE: Readonly<Record<string, { sx: number; sy: number }>> = {
  chubby: { sx: 1.06, sy: 0.76 },
  flat: { sx: 1.18, sy: 0.62 },
  tall: { sx: 0.86, sy: 1.22 },
  tiny: { sx: 0.7, sy: 0.7 },
};
export const ckSizeOf = (key: string | null | undefined): { sx: number; sy: number } => (key && CK_SIZE[key]) || { sx: 1, sy: 1 };
/**
 * 12/3 「커짐」: 바베큐 커짐(삼겹살 1.5배)과 같은 배율 — AvatarView가 바베큐 배율과 큰 쪽을 쓴다 (이름표·꾸미기 연출·뒤에 선 사람 비침도 같이).
 * 대두는 배율이 아니라 변형 시트 (ckSheetKey)
 */
export const CK_GROW: Readonly<Record<string, number>> = { big: 1.5 };
export const ckGrowOf = (key: string | null | undefined): number => (key && CK_GROW[key]) || 1;

// ── 걸음걸이 (그림만 — 발 위치·이동은 그대로) ──
export type WalkPose = { dx: number; dy: number; angle: number; sx: number; sy: number };
const STILL: WalkPose = { dx: 0, dy: 0, angle: 0, sx: 1, sy: 1 };
/**
 * 걸음걸이 버프의 그림 자세. moving = 걷거나 달리는 중, side = 옆을 본다 (sign = 오른쪽 1).
 * 둥실은 서 있을 때도 떠 있다. 움직임 줄이기면 아주 작게
 */
export function walkPose(key: string | null | undefined, t: number, moving: boolean, run: boolean, side: number, reduced: boolean, out: WalkPose = { ...STILL }): WalkPose {
  out.dx = 0;
  out.dy = 0;
  out.angle = 0;
  out.sx = 1;
  out.sy = 1;
  if (!key) return out;
  const r = reduced ? 0.3 : 1;
  const step = run ? 90 : 140;
  switch (key) {
    case "bouncy":
      if (moving) {
        const ph = (t / (step * 2)) % 1;
        out.dy = Math.round(Math.abs(Math.sin(ph * Math.PI)) * 3 * r);
        out.sy = out.dy === 0 ? 1 - 0.08 * r : 1;
        out.sx = out.dy === 0 ? 1 + 0.06 * r : 1;
      }
      break;
    case "skate":
      // 한쪽으로 몸을 기울이고 미끄러지듯 (발걸음 들썩임 없이 천천히 좌우로)
      if (moving) {
        out.angle = (side ? side * 7 : Math.sin(t / 420) * 6) * r;
        out.dx = Math.round(Math.sin(t / 420) * 1.5 * r);
      }
      break;
    case "sneak":
      // 살금살금: 몸을 낮추고 천천히 좌우로
      if (moving) {
        out.sy = 1 - 0.1 * r;
        out.angle = Math.sin(t / 380) * 4 * r;
      }
      break;
    case "waddle":
      // 뒤뚱: 발걸음마다 좌우로 크게 기운다
      if (moving) out.angle = (Math.floor(t / step) % 2 ? 9 : -9) * r;
      break;
    case "float":
      // 둥실: 늘 떠 있고 천천히 오르내린다
      out.dy = Math.round((3 + Math.sin(t / 420) * 1.5) * (reduced ? 0.7 : 1));
      break;
    case "crab":
      // 12/10 게걸음: 몸을 낮고 넓게 하고 종종걸음으로 좌우로 빠르게 흔든다 (먼바다 요리 「대게 찜」)
      if (moving) {
        out.dx = Math.round(Math.sin(t / 45) * 2 * r);
        out.angle = (Math.floor(t / (step / 2)) % 2 ? 3 : -3) * r;
        out.sx = 1 + 0.08 * r;
        out.sy = 1 - 0.07 * r;
      }
      break;
    case "hop":
      if (moving) out.dy = Math.round(Math.max(0, Math.sin(((t / (step * 3)) % 1) * Math.PI)) * 5 * r);
      break;
  }
  return out;
}
