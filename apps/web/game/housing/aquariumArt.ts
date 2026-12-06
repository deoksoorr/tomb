import { AQ_DEFS, aqDecode, isAqId, type AqId } from "@/lib/deep/aquaCatalog";
import { Grid, mix, type Color } from "../sprites/pixel";

// 12/5 달물결 심해 수족관 가구 3종 그림 (game/housing/art.ts가 DRAW·SPIN_ART·UP에 끼워 넣는다).
// 시안 ~/Desktop/목요일작업/심해시안/v3/work_aqua/aqua.js (AQ.itemCanvas — 운영자 확인한 그림)를 그대로 옮겼다:
//  어항(1×1, 둥근 유리 + 놋쇠 고리·나무 받침) · 벽 수족관(2×1) · 대형 수조(3×2, 문 세 짝 받침장 + 가라앉은 결재 도장)
//  앞·옆(왼쪽을 봄)·뒤를 따로 그리고 오른쪽은 옆모습을 뒤집는다. 뒤에서 보면 미니어처가 어둡게 비친다.
// 변형 이름 v (art.ts·HouseScene이 붙인다): "m{36진}" = 안에 든 미니어처 (lib/deep/aquaCatalog 비트 — 없으면 판매 창 견본) ·
//  "f{n}" = 헤엄 장면 (AQ_FRAMES장이 한 바퀴 — 시안의 시간 t 대신 장면 번호라 이어 붙여도 튀지 않는다) · "d1"/"d2" = 옆·뒤 (art.ts)
// 테(OUT 0x1a1612·170)는 art.ts 기본 테와 같아서 art.ts가 두른다.

/** 헤엄 장면 수 · 한 장면 길이 (ms) — 한 바퀴 약 7.7초 */
export const AQ_FRAMES = 48;
export const AQ_FRAME_MS = 160;

const H = (a: readonly string[]): Color[] => a.map((s) => parseInt(s.slice(1), 16));
const WOOD = H(["#a8774c", "#8a5e3a", "#6e472a", "#53341e"]);
const BRASS = H(["#f6e2a0", "#e8c878", "#d2aa5a", "#b48c44", "#8a6a30"]);
const WATER = H(["#3f8fae", "#2d7396", "#225c7e", "#1a4866", "#133752", "#0d283e"]);
const SAND = H(["#ead8ac", "#d8c090", "#c0a274", "#9e845c"]);
const CORAL = H(["#fbd0c2", "#f4b1a0", "#e8968a", "#c86e66"]);
const VCORAL = H(["#d8c0f0", "#b89ad8", "#8e70b8", "#6a5090"]);
const KELP = H(["#7ab890", "#4f8a6a", "#356a52"]);

/** 시안 lib.js hash (자리 고정 무늬가 시안과 같게) */
function hash(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const rgb = (v: number): Color => v >>> 8;

// ── 미니어처 (문자 그림, 왼쪽을 본다) ──

type Spr = { a: readonly string[]; p: Record<string, Color>; lure?: true };
/** 미니어처 그림 (lib/deep/aquaCatalog AQ_MINIS id → 문자 그림). 유람선 몬스터·층 보스·동료 물고기 */
export const AQ_SPR: Record<string, Spr> = {
  ds_paper_ghost: { a: [".pppp..", "pPPPPp.", "pPePeP.", "pPPbbPp", ".pPPPPp", "..p.p.p"], p: { p: 0xb8b4a0, P: 0xece8d8, e: 0x2a2a3a, b: 0x3a6ab0 } },
  ds_jelly_intern: {
    a: [".ppp.", "pPPPp", "pePep", "qqcqq", "q.c.q", ".q.q.", "q...q"],
    p: { p: 0xf0a0c8, P: 0xffd8ec, e: 0x2a1a2a, q: 0xd880b0, c: 0xf4f4f0 },
  },
  ds_cooler_golem: {
    a: [".bbbb.", ".bBBb.", "gggggg", "gGeGeg", "gGGrGg", "gGGGGg", ".l..l."],
    p: { b: 0x3a8ad8, B: 0x8ac8f0, g: 0x6a8898, G: 0x8aa8b8, e: 0x202830, r: 0xd83a3a, l: 0x4a5a64 },
  },
  ds_vest_ghost: { a: [".wwww.", "wewwew", "oOwwOo", "oOooOo", ".oooo.", ".w.w.w"], p: { w: 0xe8ecf0, e: 0x2a2a3a, o: 0xf07a3a, O: 0xffb070 } },
  ds_barnacle_lead: {
    a: [".ggggg.", "gGbGGbg", "gGeGeGg", "gGGtGGg", ".gGtGg.", "..g.g.."],
    p: { g: 0x7a746a, G: 0x9a9488, b: 0xe8e0d0, e: 0x161218, t: 0x3a5ab0 },
  },
  ds_lifeguard: {
    a: ["..rrrrr..", ".rRRRRRr.", ".wwwwwww.", "wwewwweww", "wwwwyyyww", "wwwwwwwww", ".wwwwwww.", "w.w.w.w.w"],
    p: { r: 0xd83a3a, R: 0xf05a5a, w: 0xeef2f4, e: 0x2a2a3a, y: 0xf0c040 },
  },
  ds_janitor: {
    a: ["..ccccc...", ".cbbbbbc..", ".bBeBeBb.k", ".bBBBBBbk.", "bbbBBBbbk.", ".bBBBBBk..", "..b..bk...", ".....GGG.."],
    p: { c: 0x2a4a80, b: 0x3a6ab0, B: 0x5a8ad0, e: 0x161218, k: 0xa87a4a, G: 0x4a9a4a },
  },
  ds_bujang: {
    a: ["..nnnnnn..", ".nNNNNNNn.", "nNeNNNNeNn", "nNNNmmNNNn", "nNNNNrNNNn", ".nNNrrNNng", "..nnnnnngg", "...n..n..."],
    p: { n: 0x2a2e48, N: 0x3e4466, e: 0xf0f0e0, m: 0xd8303a, r: 0xd83a3a, g: 0xf4e8b0 },
  },
  ds_idcard_ghost: {
    a: [".pppp..", "pPPPPp.", "pPePeP.", "pPPPPPp", ".pbcbPp", "..p.p.p"],
    p: { p: 0xb8b4a0, P: 0xece8d8, e: 0x2a2a3a, b: 0x3a6ad8, c: 0xf4f4f0 },
  },
  // 산호 미로
  ds_coral_sprite: { a: ["f.f.f", "pPpPp", "PePeP", "PPPPP", "P...P"], p: { f: 0xffe0ea, p: 0xd85080, P: 0xf0709a, e: 0x2a1a2a } },
  ds_puffer_lead: { a: [".k.k..", "kYYYYk", "YeYYYY", "YYwwYk", ".k.k.."], p: { k: 0x3a6a20, Y: 0x9ad048, e: 0x161218, w: 0xf4f8e0 } },
  ds_seahorse_audit: { a: ["ooo.", "geoO", "g.oO", ".oO.", "..oO", ".oo.", "o..."], p: { o: 0xd89a2a, O: 0xf2b43a, e: 0x161218, g: 0xc8e8f8 } },
  ds_moray_hr: { a: ["..gggg.....", ".egGGGg..gG", "pGg...gGGg.", "pp........."], p: { g: 0x4f6a2a, G: 0x6a8a3a, e: 0xf0f040, p: 0xe8d060 } },
  ds_shark_intern: {
    a: ["....f....", ".sssfsss.", "seSSSSSst", "wWWWWWsst", ".WWWWW..."],
    p: { s: 0x7a889a, S: 0x9aa8ba, W: 0xf2f4f8, w: 0xffffff, e: 0x161218, f: 0x7a889a, t: 0x6a7888 },
  },
  ds_octo_king: {
    a: ["..y.y.y..", "..yyyyy..", ".rRRRRRr.", "rReRRReRr", "rRRRRRRRr", ".rRRRRRr.", "r.r.r.r.r", ".r.r.r.r."],
    p: { r: 0xa02a62, R: 0xc8387a, y: 0xffd24a, e: 0xf8f0e0 },
  },
  // 심해 잠수
  ds_lantern: {
    a: ["y.......", ".s......", "..BBBBb.", ".BeBBBbt", ".wwwBBbt", "..Bbr..."],
    p: { y: 0xfff0a0, s: 0x8a8478, B: 0x4e4e70, b: 0x34344e, e: 0xe8f0d0, w: 0xf6f2e0, t: 0x3a3a58, r: 0xd8304a },
    lure: true,
  },
  ds_toxjelly: { a: [".ppp.", "pPPpp", "pPPPp", "qqqqq", "q.q.q", ".q.q.", "q...q"], p: { p: 0x9a6ad8, P: 0xd0b8f8, q: 0x7ae05a } },
  ds_ironfish: {
    a: ["..fff....", ".BBBBBBb.", "eBoBoBBbt", "BBBBBBBbt", ".bbbbbb.."],
    p: { B: 0x3a9a90, b: 0x2a7a70, o: 0xe08a3a, f: 0xe08a3a, e: 0xf0f0f0, t: 0x2a7a70 },
  },
  ds_ghostsquid: { a: ["..ss..", ".sSSs.", ".sSSs.", ".eSSe.", ".SSSS.", "s.ss.s", "s.s..s"], p: { s: 0xa8b8d0, S: 0xdfe8f4, e: 0xa070e0 } },
  ds_ventcrab: { a: ["c.....c", "cRRRRRc", ".RyRyR.", ".l.l.l."], p: { c: 0xf07a3a, R: 0xd8502a, y: 0xffc040, l: 0x8a3418 } },
  ds_abysseel: { a: ["..gcgg....g.", ".ygGGGg..gG.", "gGg...gcGg.."], p: { g: 0x1e2438, G: 0x2e3858, y: 0x40e0f0, c: 0x40e0f0 } },
  ds_warden: {
    a: ["....f......", "ttttsssss..", ".eSSSSSSsst", ".rSSSSSSs.t", "..ssssss..."],
    p: { t: 0xd8d8e0, s: 0x6a7684, S: 0x8a96a4, e: 0xd83a3a, r: 0xd83a3a, f: 0x6a7684 },
  },
  // 해구의 결재권자
  ds_kyul: {
    a: [
      "Y............",
      ".s...........",
      "..s.PPPPPp...",
      "..PPPPPPPPpp.",
      ".PPEEPPPPPpt.",
      "PPPEkPPPPPptt",
      "wwwwwPPPPPpt.",
      "mmmmmPSSrSp..",
      "wwwwPPSrrSp..",
      ".PPPPPPrPp...",
      "..PPPPPPp....",
    ],
    p: { Y: 0xffe070, s: 0xc8a050, P: 0x7c6c92, p: 0x4e4264, t: 0x5c5074, E: 0xf0f0e0, k: 0x101018, w: 0xf8f4e4, m: 0x22060e, S: 0xf4f2ea, r: 0xd8203a },
    lure: true,
  },
  ds_wait_ghost: { a: [".pppp..", "pPPPPp.", "pPePeP.", "pPrrPPp", ".pPPPPp", "..p.p.p"], p: { p: 0xc8bea8, P: 0xf2ead3, e: 0x2a2a3a, r: 0xd83a3a } },
  "mf:sardine": { a: [".bbbbbb..", "beWWrWWbt", "bWWWWWWbt", ".bbbbbb.."], p: { b: 0x5a7ab0, W: 0xd8e4f0, r: 0xd83a3a, e: 0x161218, t: 0x4a6aa0 } },
  "mf:jelly": { a: [".ppp.", "pPPpp", "ppppp", "q.q.q", ".q.q.", "q.q.q"], p: { p: 0xd8f040, P: 0xf4ffa0, q: 0x7ad898 } },
  "mf:angler": {
    a: ["y.....", ".s....", ".PPPPp", "PePPPp", "wwwPPp", ".PPp.."],
    p: { y: 0xffd040, s: 0x8a8478, P: 0x4e4270, p: 0x34304e, e: 0xe8f0d0, w: 0xf6f2e0 },
    lure: true,
  },
  "mf:seahorse": { a: ["ooo.", ".eoO", "..oO", ".oO.", "..oO", ".oo.", "o..."], p: { o: 0xf0a040, O: 0xffc870, e: 0x161218 } },
  "mf:turtle": { a: ["...GgGgG.", "..GgGgGgG", "esGGGGGGG", "ss.s...s."], p: { G: 0x4a8a4a, g: 0x6aaa5a, s: 0xa8c878, e: 0x161218 } },
};
const SW = (k: string) => Math.max(...AQ_SPR[k].a.map((r) => r.length));

type MiniOpt = { dim?: number; dimC?: Color; sil?: Color };
/** 미니어처 찍기: face 1 = 오른쪽을 봄(뒤집기) · ok = 찍어도 되는 칸 */
function mini(g: Grid, k: string, x: number, y: number, face = -1, ok: (x: number, y: number) => boolean = () => true, o: MiniOpt = {}): void {
  const s = AQ_SPR[k];
  if (!s) return;
  const w = SW(k);
  x = Math.round(x);
  y = Math.round(y);
  s.a.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === "." || s.p[ch] === undefined) return;
      const xx = x + (face > 0 ? w - 1 - i : i);
      const yy = y + j;
      if (!ok(xx, yy)) return;
      let c = s.p[ch];
      if (o.dim) c = mix(c, o.dimC ?? 0x0d283e, o.dim);
      if (o.sil !== undefined) c = o.sil;
      g.set(xx, yy, c);
    }),
  );
}

// ── 헤엄 길 (u = 장면 위상 0..1 — 한 바퀴에 정수 번 돌아 이어 붙여도 튀지 않는다) ──
type Path = (u: number) => [number, number, number];
const TAU = Math.PI * 2;
/** 좌우로 오간다 (돌아설 때 뒤집기) */
const swim =
  (x0: number, x1: number, y: number, ph: number, bob = 1): Path =>
  (u) => {
    const w = (u * 2 + ph) % 2;
    const k = w < 1 ? w : 2 - w;
    const e = (1 - Math.cos(k * Math.PI)) / 2;
    return [lerp(x0, x1, e), y + Math.sin(u * TAU * 2 + ph * 5) * bob * 0.04, w < 1 ? 1 : -1];
  };
/** 제자리에서 둥실 */
const bobAt =
  (x: number, y: number, amp = 2, sp = 2, ph = 0): Path =>
  (u) => [x + Math.sin(u * TAU + ph) * 0.05, y + Math.sin(u * TAU * sp + ph) * amp * 0.04, -1];
/** 바닥을 걷는다 (게·거북) */
const walk =
  (x0: number, x1: number, y: number, ph: number): Path =>
  (u) => {
    const w = (u * 2 + ph) % 2;
    return [lerp(x0, x1, w < 1 ? w : 2 - w), y, w < 1 ? 1 : -1];
  };

/** 수조 칸마다 헤엄 길 (시안 FISH 표 그대로 — 고른 미니어처를 차례로 앉힌다) */
const PATHS: Record<AqId, readonly Path[]> = {
  aq_bowl: [bobAt(0.5, 0.42, 1.5, 2)],
  aq_wall: [swim(0.15, 0.8, 0.3, 0.2), bobAt(0.7, 0.12, 2, 2, 1), swim(0.2, 0.75, 0.55, 1.3)],
  aq_big: [
    swim(0.2, 0.7, 0.32, 0.4, 0.8),
    swim(0.1, 0.88, -0.02, 1.1),
    bobAt(0.82, 0.1, 2.5, 2, 2),
    swim(0.1, 0.75, 0.74, 0.7, 0.5),
    walk(0.15, 0.6, 0.84, 0.5),
  ],
};
/** 옆에서 본 어항은 시안처럼 가로로 헤엄친다 */
const BOWL_SIDE: Path = swim(0.3, 0.7, 0.4, 0.3, 0.6);
/** 판매 창·아이콘 견본 (변형에 m이 없을 때) */
const SAMPLE: Record<AqId, readonly string[]> = {
  aq_bowl: ["ds_jelly_intern"],
  aq_wall: ["ds_lantern", "mf:jelly", "ds_puffer_lead"],
  aq_big: ["ds_kyul", "ds_lantern", "ds_toxjelly", "ds_abysseel", "ds_ventcrab"],
};

type Fish = { k: string; path: Path };

// ── 물 속 장면 (사각 유리 안): 물빛 그러데이션 · 모래 · 산호 · 수초 · 가라앉은 결재 도장 · 거품 · 미니어처 ──
function waterRect(
  g: Grid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  f: number,
  seed: number,
  fish: readonly Fish[],
  o: { stamp?: boolean; back?: boolean } = {},
): void {
  const u = f / AQ_FRAMES;
  const P = u * TAU;
  const hgt = y1 - y0 + 1;
  const wid = x1 - x0 + 1;
  const ok = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 + 1 && y <= y1;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const k = (y - y0) / Math.max(1, hgt - 1);
      let c = WATER[Math.min(5, Math.floor(1 + k * 4.6))];
      if (y === y0)
        c = (x + f) % 4 === 0 ? 0xa8e0ec : 0x6ab8d0; // 수면
      else if (y === y0 + 1) c = (x * 3 + Math.floor((f * 5) / 6)) % 5 === 0 ? 0x6ab8d0 : WATER[0];
      g.set(x, y, c);
    }
  // 바닥 빛 일렁임 (물결 빛)
  for (let y = y0 + 3; y <= y1 - 3; y++)
    for (let x = x0; x <= x1; x++) {
      const v = Math.sin(x * 0.7 + P * 2 + Math.sin(y * 0.5 + seed) * 2) + Math.sin(y * 0.6 - P * 2);
      if (v > 1.7) g.set(x, y, mix(rgb(g.get(x, y)), 0x9ad8e8, 0.35));
    }
  // 모래
  const sandTop = (x: number) => y1 - 2 - Math.round((Math.sin(x * 0.35 + seed) + 1) * 0.8);
  for (let x = x0; x <= x1; x++)
    for (let y = sandTop(x); y <= y1; y++) g.set(x, y, y === sandTop(x) ? SAND[0] : hash(x, y, seed) < 0.25 ? SAND[2] : SAND[1 + (y - sandTop(x) > 1 ? 1 : 0)]);
  // 수초·산호 (자리 고정)
  const nDeco = Math.max(1, Math.round(wid / 9));
  for (let i = 0; i < nDeco; i++) {
    const bx = x0 + 2 + Math.floor(hash(i, seed, 41) * (wid - 4));
    const by = sandTop(bx);
    const kind = (i + seed) % 3;
    if (kind === 0) {
      const hh = Math.min(hgt - 6, 5 + Math.floor(hash(i, seed, 2) * 5));
      for (let j = 0; j < hh; j++) {
        const sx = bx + Math.round(Math.sin(j * 0.6 + P * 2 + i) * (j / hh) * 1.4);
        g.set(sx, by - 1 - j, j % 3 === 0 ? KELP[0] : KELP[1]);
      }
    } else if (kind === 1) {
      const R = i % 2 ? CORAL : VCORAL;
      g.set(bx, by - 1, R[2]);
      g.set(bx, by - 2, R[1]);
      g.set(bx - 1, by - 3, R[1]);
      g.set(bx + 1, by - 3, R[0]);
      g.set(bx - 1, by - 4, R[0]);
      g.set(bx + 1, by - 2, R[2]);
      g.set(bx + 2, by - 4, R[1]);
      g.set(bx - 2, by - 2, R[2]);
    } else {
      g.set(bx, by - 1, 0x8a8478);
      g.set(bx + 1, by - 1, 0x6a665e);
      g.set(bx, by - 2, 0xa8a49a);
      g.set(bx - 1, by - 1, 0x7a766e);
    }
  }
  // 가라앉은 결재 도장 (큰 수조 앞모습만)
  if (o.stamp) {
    const sx = x0 + Math.floor(wid * 0.62);
    const sy = sandTop(sx) - 1;
    g.set(sx, sy - 2, 0xc8884a);
    g.set(sx + 1, sy - 2, 0xa86a32);
    g.set(sx, sy - 1, 0x7a4a22);
    g.set(sx + 1, sy - 1, 0x7a4a22);
    g.set(sx - 1, sy, 0xc81a2a);
    g.set(sx, sy, 0xe0303a);
    g.set(sx + 1, sy, 0xe0303a);
    g.set(sx + 2, sy, 0xc81a2a);
  }
  // 기포 돌 + 거품
  const ax = x0 + 1 + Math.floor(hash(seed, 3, 9) * Math.max(1, wid - 2));
  g.set(ax, sandTop(ax) - 1, 0x5a5650);
  for (let i = 0; i < 5; i++) {
    const ph = (u * 4 + i / 5) % 1;
    const by = Math.round(lerp(sandTop(ax) - 2, y0 + 1, ph));
    const bx = ax + Math.round(Math.sin(ph * 9 + i) * 1.2);
    if (ok(bx, by)) g.set(bx, by, ph > 0.85 ? 0xffffff : 0xcff4ff);
  }
  // 미니어처
  for (const fi of fish) {
    const p = fi.path(u);
    mini(g, fi.k, p[0] - SW(fi.k) / 2, p[1], p[2], ok, o.back ? { dim: 0.35 } : {});
  }
  // 유리 반짝 (사선 두 줄)
  for (let j = 0; j < Math.min(6, hgt - 6); j++) {
    const y = y0 + 3 + j;
    const dx = x0 + 1 + (j >> 1);
    if (dx < x1 - 1) {
      g.set(dx, y, mix(rgb(g.get(dx, y)), 0xffffff, 0.4));
      if (j < 3 && dx + 2 < x1) g.set(dx + 2, y, mix(rgb(g.get(dx + 2, y)), 0xffffff, 0.2));
    }
  }
}

/** 사각 수조 (벽 수족관·대형 수조): dir 0 앞 · 1 옆(왼쪽을 봄) · 2 뒤 */
function tank(g: Grid, kind: "aq_wall" | "aq_big", dir: number, f: number, minis: readonly string[]): void {
  const side = dir % 2 === 1;
  const W = g.w;
  const Hh = g.h;
  const big = kind === "aq_big";
  const cab = big ? 12 : 5;
  const glass = big ? 24 : 22;
  const x0 = 1;
  const x1 = W - 2;
  const yb = Hh - 2;
  const cy0 = yb - cab + 1;
  const gy1 = cy0 - 1;
  const gy0 = gy1 - glass + 1;
  const topH = Math.min(Math.max(3, gy0 - 2), side ? (big ? 14 : 9) : big ? 8 : 4);
  const ty0 = gy0 - topH;
  // 윗면 (뚜껑 테 + 수면이 보이는 판)
  for (let y = ty0; y < gy0; y++)
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === ty0 || y === gy0 - 1;
      let c = edge ? (y === ty0 ? BRASS[1] : x === x1 ? BRASS[3] : BRASS[2]) : WATER[1];
      if (!edge && y > ty0 + 2 && x > x0 + 1) c = WATER[2];
      if (!edge && hash(x, y, Math.floor(f / 2 + x * 0.3)) < 0.08) c = 0x7ac8dc;
      if (!edge && hash(x, y, Math.floor(f / 3) + 77) < 0.03) c = 0xbfeaf4;
      g.set(x, y, c);
    }
  // 조명 막대 (뒤쪽 테 바로 안)
  if (topH >= 4) for (let x = x0 + 2; x <= x1 - 2; x++) g.set(x, ty0 + 1, dir === 2 ? 0x3a3a44 : 0xe8f4ff);
  // 유리 (앞 · 옆 · 뒤 모두 사각, 뒤에서는 미니어처가 어둡고 거울로)
  const paths = PATHS[kind];
  const fish: Fish[] = minis.slice(0, paths.length).map((k, i) => ({
    k,
    path: (u) => {
      const p = paths[i](u);
      const wx = dir === 2 ? 1 - p[0] : p[0];
      return [x0 + 2 + wx * (x1 - x0 - 4), gy0 + 2 + p[1] * (glass - 5), dir === 2 ? -p[2] : p[2]];
    },
  }));
  waterRect(g, x0 + 1, gy0, x1 - 1, gy1, f, big ? 7 + dir : 3 + dir, side ? fish.slice(0, 3) : fish, { stamp: big && !side, back: dir === 2 });
  // 놋쇠 기둥·테
  for (let y = gy0 - 1; y <= gy1; y++) {
    g.set(x0, y, BRASS[1]);
    g.set(x1, y, BRASS[3]);
  }
  for (let x = x0; x <= x1; x++) g.set(x, gy1, x === x0 ? BRASS[1] : BRASS[2]);
  if (dir === 2) {
    // 뒤: 여과기 통 + 호스
    const fx = x1 - 5;
    for (let y = gy1 - 7; y < gy1; y++) for (let x = fx; x < fx + 3; x++) g.set(x, y, x === fx ? 0x5a5a66 : 0x3a3a46);
    for (let y = gy0; y < gy1 - 7; y++) g.set(fx + 1, y, 0x2a2a34);
  }
  // 받침장
  for (let y = cy0; y <= yb; y++)
    for (let x = x0; x <= x1; x++) {
      const c = y === cy0 ? WOOD[0] : y === yb ? WOOD[3] : x === x0 ? WOOD[1] : x >= x1 - 1 ? WOOD[3] : WOOD[1 + ((x + (dir === 2 ? 2 : 0)) % 6 === 0 ? 1 : 0)];
      g.set(x, y, c);
    }
  if (dir === 0 && big) {
    // 문 세 짝 + 놋쇠 손잡이 + 이름판
    const n = 3;
    const dw = Math.floor((x1 - x0 - 1) / n);
    for (let i = 1; i < n; i++) for (let y = cy0 + 2; y <= yb - 1; y++) g.set(x0 + i * dw, y, WOOD[3]);
    for (let i = 0; i < n; i++) {
      const hx = x0 + i * dw + (i === 0 ? dw - 2 : i === n - 1 ? 3 : Math.floor(dw / 2));
      g.set(hx, cy0 + 5, BRASS[0]);
      g.set(hx, cy0 + 6, BRASS[3]);
    }
    const px = Math.floor((x0 + x1) / 2);
    for (let x = px - 4; x <= px + 4; x++) {
      g.set(x, cy0 + 2, BRASS[1]);
      g.set(x, cy0 + 3, BRASS[2]);
    }
    g.set(px - 1, cy0 + 2, 0x6a4a20);
    g.set(px + 1, cy0 + 2, 0x6a4a20);
  } else if (dir === 0) {
    // 벽 수족관: 낮은 받침 + 이름판
    const px = Math.floor((x0 + x1) / 2);
    for (let x = px - 3; x <= px + 3; x++) g.set(x, cy0 + 2, BRASS[1]);
    g.set(px, cy0 + 2, 0x6a4a20);
    for (let y = cy0 + 1; y <= yb; y++) {
      g.set(x0 + 2, y, WOOD[2]);
      g.set(x1 - 2, y, WOOD[3]);
    }
  } else if (side) {
    for (let y = cy0 + 2; y <= yb - 1; y++) g.set(Math.floor((x0 + x1) / 2), y, WOOD[2]);
  } else {
    for (let y = cy0 + 2; y <= yb - 1; y += 3) for (let x = x0 + 1; x < x1; x++) g.set(x, y, WOOD[2]);
  }
}

/** 어항 (1×1, 둥근 유리 + 받침) */
function bowl(g: Grid, dir: number, f: number, minis: readonly string[]): void {
  const W = 16;
  const Hh = g.h;
  const u = f / AQ_FRAMES;
  const cx = 7.5;
  const cy = Hh - 12;
  const R = 6.6;
  const inB = (x: number, y: number) => Math.hypot(x + 0.5 - cx - 0.5, (y + 0.5 - cy) * 1.05) <= R;
  const wTop = Math.round(cy - R * 0.45);
  const ok = (x: number, y: number) => inB(x, y) && y > wTop;
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++)
      if (inB(x, y)) {
        if (y < wTop)
          g.set(x, y, 0xdff2f6, 110); // 빈 유리 위쪽 (반투명)
        else {
          const k = (y - wTop) / (R * 1.5);
          g.set(x, y, y === wTop ? ((x + f) % 3 ? 0x6ab8d0 : 0xa8e0ec) : WATER[Math.min(5, 1 + Math.floor(k * 4))]);
        }
      }
  // 바닥 모래 + 산호 한 줄기
  for (let x = 0; x < W; x++) for (let y = cy + 3; y < Hh; y++) if (inB(x, y)) g.set(x, y, y === cy + 3 ? SAND[0] : SAND[1 + (hash(x, y, 5) < 0.3 ? 1 : 0)]);
  const sx = dir === 2 ? 10 : 5;
  g.set(sx, cy + 2, CORAL[2]);
  g.set(sx, cy + 1, CORAL[1]);
  g.set(sx - 1, cy, CORAL[1]);
  g.set(sx + 1, cy + 1, CORAL[0]);
  g.set(sx - 1, cy + 2, CORAL[2]);
  // 미니어처
  const k = minis[0];
  if (k) {
    const p = (dir === 1 ? BOWL_SIDE : PATHS.aq_bowl[0])(u);
    const fx = 2 + (dir === 2 ? 1 - p[0] : p[0]) * 11;
    const fy = wTop + 1 + p[1] * 7;
    mini(g, k, fx - SW(k) / 2, fy, dir === 2 ? -p[2] : p[2], ok, dir === 2 ? { dim: 0.3 } : {});
  }
  // 거품
  for (let i = 0; i < 3; i++) {
    const ph = (u * 5 + i / 3) % 1;
    const by = Math.round(lerp(cy + 2, wTop + 1, ph));
    const bx = 11 + Math.round(Math.sin(ph * 8 + i));
    if (ok(bx, by)) g.set(bx, by, 0xcff4ff);
  }
  // 유리 테 + 반짝
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++)
      if (inB(x, y) && (!inB(x - 1, y) || !inB(x + 1, y) || !inB(x, y - 1) || !inB(x, y + 1)))
        g.set(x, y, y < wTop ? 0xb8dce6 : mix(rgb(g.get(x, y)), 0xd8f4fa, 0.55));
  const top = Math.round(cy - R) + 1;
  for (let x = 4; x <= 11; x++) g.set(x, top, x === 4 || x === 11 ? 0xa8ccd8 : 0xe8f8fc);
  g.set(4, cy - 3, 0xffffff);
  g.set(4, cy - 2, 0xffffff);
  g.set(5, cy - 4, 0xffffff);
  g.set(4, cy, 0xe8f8fc);
  // 받침 (놋쇠 고리 + 나무 발)
  const by0 = Math.round(cy + R) - 1;
  for (let x = 4; x <= 11; x++) {
    g.set(x, by0, BRASS[x === 4 ? 0 : x >= 10 ? 3 : 1]);
    g.set(x, by0 + 1, BRASS[x >= 10 ? 4 : 2]);
  }
  for (let y = by0 + 2; y <= Hh - 2; y++)
    for (let x = 3; x <= 12; x++) g.set(x, y, y === by0 + 2 ? WOOD[0] : x === 3 ? WOOD[1] : x >= 11 ? WOOD[3] : WOOD[2 - ((x + y) % 5 === 0 ? 1 : 0)]);
  if (dir === 0) {
    g.set(7, Hh - 3, BRASS[0]);
    g.set(8, Hh - 3, BRASS[2]);
  }
}

/** 변형 이름에서 안에 든 미니어처 (m 없으면 판매 창 견본) · 장면 번호 */
export function aqVariantParts(id: AqId, v: string): { minis: readonly string[]; f: number } {
  const tok = v.split("-");
  const m = tok.find((t) => /^m[0-9a-z]+$/.test(t));
  const fr = tok.find((t) => /^f\d+$/.test(t));
  const f = fr ? Number(fr.slice(1)) % AQ_FRAMES : 14;
  if (!m) return { minis: SAMPLE[id], f };
  return { minis: aqDecodeMinis(parseInt(m.slice(1), 36)), f };
}
const aqDecodeMinis = (v: number) => aqDecode(v).filter((k) => !!AQ_SPR[k]);

const draw =
  (id: AqId, dir: number) =>
  (g: Grid, _W: number, _H: number, v: string): void => {
    const { minis, f } = aqVariantParts(id, v);
    if (id === "aq_bowl") bowl(g, dir, f, minis);
    else tank(g, id, dir, f, minis);
  };

type Draw = (g: Grid, W: number, H: number, v: string) => void;
export const AQ_DRAW: Record<string, Draw> = { aq_bowl: draw("aq_bowl", 0), aq_wall: draw("aq_wall", 0), aq_big: draw("aq_big", 0) };
export const AQ_SPIN: Record<string, { side: Draw; back: Draw }> = {
  aq_bowl: { side: draw("aq_bowl", 1), back: draw("aq_bowl", 2) },
  aq_wall: { side: draw("aq_wall", 1), back: draw("aq_wall", 2) },
  aq_big: { side: draw("aq_big", 1), back: draw("aq_big", 2) },
};
export const AQ_UP: Record<string, number> = { aq_bowl: AQ_DEFS.aq_bowl.up, aq_wall: AQ_DEFS.aq_wall.up, aq_big: AQ_DEFS.aq_big.up };
export const isAquariumArt = (id: string) => isAqId(id);

/**
 * 들여다보기 창 미니어처 칸 그림 (CSS 픽셀 배율 s, 테 둘림). sil = 못 잡은 몬스터 그림자 색.
 * 그림이 없는 id면 null
 */
export function aqMiniCanvas(id: string, s: number, sil?: Color): HTMLCanvasElement | null {
  if (!AQ_SPR[id]) return null;
  const w = SW(id);
  const h = AQ_SPR[id].a.length;
  const g = new Grid(w + 2, h + 2);
  mini(g, id, 1, 1, -1, () => true, sil !== undefined ? { sil } : {});
  if (sil === undefined) g.outline(0x1a1612, false, 170);
  const c = document.createElement("canvas");
  c.width = (w + 2) * s;
  c.height = (h + 2) * s;
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  x.drawImage(g.toCanvas(), 0, 0, c.width, c.height);
  return c;
}
