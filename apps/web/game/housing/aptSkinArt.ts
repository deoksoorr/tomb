import { darken, Grid, hash2, lighten, mix, type Color } from "../sprites/pixel";

// 12/12 「요즘 아파트 인테리어」 바닥 15 · 벽지 15 그림 (목록 lib/housing/aptSkins). 시안 ~/Desktop/목요일작업/아파트벽지바닥_1212
//  - 바닥 16×16 (칸마다 변형 v 0..3 — HouseScene은 (x*5+y*3)%4) · 벽면은 wallGrid 16×40의 PAPER_Y0..PAPER_Y1 (변형 (x*3)&3)
//  - 이음매: 칸 경계를 넘는 무늬(널·타일·얼룩)는 위치만으로 정해지는 색(주기 16), 변형은 경계에 닿지 않는 안쪽만 바꾼다 (aptSkinArt.test 이음매 검사)
//  - 벽지마다 천장 테·걸레받이 색(APT_WALL_TRIM — wallGrid가 기본 갈색 대신), 옆벽 윗면 색(APT_WALL_CAP), 무드 간접등 벽은 밤 빛(APT_WALL_GLOW — HouseScene)

type Tile = (g: Grid, v: number) => void;

const W_H = 40;
const Y0 = 6; // 벽면 시작
const Y1 = W_H - 6; // 벽면 끝 (걸레받이 위)

const md = (a: number, n: number) => ((a % n) + n) % n;

/** 주기 16짜리 부드러운 노이즈 (0..1). 칸 경계(격자 0번 줄)의 값은 변형과 무관 → 이어 붙여도 끊김 없음 */
function pn(x: number, y: number, v: number, salt: number, cell = 4, vy = true): number {
  const n = 16 / cell;
  const gx = x / cell;
  const gy = y / cell;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number) => {
    const ii = md(i, n);
    const jj = vy ? md(j, n) : j;
    const edge = ii === 0 || (vy && jj === 0);
    return hash2(ii, jj, salt + (edge ? 0 : v * 7919));
  };
  const a = at(x0, y0);
  const b = at(x0 + 1, y0);
  const c = at(x0, y0 + 1);
  const d = at(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** 위치로만 정해지는 무작위 (주기 16) */
const ph = (x: number, y: number, salt: number) => hash2(md(x, 16), md(y, 16), salt);

// ── 널 마루 (가로 널, 줄마다 이음매 엇갈림). 줄의 바탕색은 줄 번호로만 → 칸 경계에서 이어진다 ──
function planks(
  g: Grid,
  v: number,
  o: {
    rows: number[];
    tones: Color[];
    seam: Color;
    grain: Color;
    salt: number;
    joint?: Color;
    gloss?: number;
  },
) {
  let y = 0;
  o.rows.forEach((h, r) => {
    const A = o.tones[r % o.tones.length];
    const B = o.tones[(r + 2) % o.tones.length];
    // 줄마다: 이음매 없음 35% · 하나 40% · 둘(가운데 널은 다른 색, 길이 8~11) 25% → 널 평균 길이 두 칸 남짓
    const rr = hash2(v, r, o.salt + 1);
    const s1 = rr < 0.35 ? -9 : rr < 0.75 ? 3 + Math.floor(hash2(r, v, o.salt) * 10) : 1 + Math.floor(hash2(r, v, o.salt) * 4);
    const two = rr >= 0.75;
    const s2 = two ? s1 + 8 + Math.floor(hash2(r + 9, v, o.salt + 2) * 4) : -1;
    for (let yy = y; yy < y + h; yy++)
      for (let x = 0; x < 16; x++) {
        let c = two && x > s1 && x < s2 ? B : A;
        // 결: 줄 안에서 가늘게 흐르는 무늬 (줄 위치로만 → 경계 이어짐)
        const gr = Math.sin((x + r * 5) * 0.55 + (yy - y) * 1.7 + r) * 0.5 + 0.5;
        if (gr > 0.86 && yy > y && yy < y + h - 1) c = mix(c, o.grain, 0.45);
        g.set(x, yy, c);
      }
    // 윗줄 빛, 아랫줄 이음선
    for (let x = 0; x < 16; x++) {
      g.set(x, y, lighten((g.get(x, y) >>> 8) & 0xffffff, o.gloss ?? 0.08));
      g.set(x, y + h - 1, o.seam);
    }
    const j = o.joint ?? mix(A, o.seam, 0.7);
    for (const s of two ? [s1, s2] : s1 >= 0 ? [s1] : []) g.vline(s, y, y + h - 2, j);
    // 변형: 경계에 안 닿는 옹이·결 점
    if (hash2(v, r, o.salt + 5) < 0.35) {
      const kx = 3 + Math.floor(hash2(r, v, o.salt + 6) * 10);
      if (Math.abs(kx - s1) > 1 && Math.abs(kx - s2) > 1) g.set(kx, y + Math.max(1, (h >> 1) - 1), o.grain);
    }
    y += h;
  });
}

// ── 축 맞춘 헤링본 (널 8×4 · 4×8, 주기 16) ──
type HB = { id: number; horiz: boolean; lx: number; ly: number };
function hbAt(px: number, py: number): HB {
  const X = Math.floor(px / 4);
  const Y = Math.floor(py / 4);
  const d = md(X - Y, 4);
  if (d <= 1) {
    const ox = (X - d) * 4;
    const oy = Y * 4;
    return {
      id: md(ox, 16) * 16 + md(oy, 16),
      horiz: true,
      lx: px - ox,
      ly: py - oy,
    };
  }
  const top = d === 3;
  const ox = X * 4;
  const oy = (top ? Y : Y - 1) * 4;
  return {
    id: 512 + md(ox, 16) * 16 + md(oy, 16),
    horiz: false,
    lx: px - ox,
    ly: py - oy,
  };
}
function herring(g: Grid, v: number, o: { tones: Color[]; seam: Color; salt: number; vein?: Color; grain?: Color }) {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const p = hbAt(x, y);
      const base = o.tones[Math.floor(hash2(p.id, 3, o.salt) * o.tones.length)];
      const w = p.horiz ? 8 : 4;
      const h = p.horiz ? 4 : 8;
      let c = base;
      if (p.lx === w - 1 || p.ly === h - 1) c = o.seam;
      else if (p.lx === 0 || p.ly === 0) c = lighten(base, 0.06);
      else if (o.grain) {
        const along = p.horiz ? p.lx : p.ly;
        const across = p.horiz ? p.ly : p.lx;
        if (Math.sin(along * 0.9 + across * 2.1 + p.id) > 0.82) c = mix(base, o.grain, 0.5);
      } else if (o.vein && hash2(x + v * 17, y, o.salt + 9) < 0.02 && x > 0 && x < 15 && y > 0 && y < 15) c = mix(base, o.vein, 0.5);
      g.set(x, y, c);
    }
}

/** 매끈한 대리석 결: 칸 위에서 아래로 비스듬히 흐르는 한 줄 + 옅은 번짐 (떨림 없이) */
function vein2(
  g: Grid,
  v: number,
  salt: number,
  col: Color,
  soft: Color,
  o: {
    x0?: number;
    x1?: number;
    y0?: number;
    y1?: number;
    slope?: number;
    skip?: number;
    halo?: Color;
  } = {},
) {
  const x0 = o.x0 ?? 1,
    x1 = o.x1 ?? 15,
    y0 = o.y0 ?? 1,
    y1 = o.y1 ?? 15;
  const start = x0 + hash2(v, 1, salt) * (x1 - x0);
  const slope = (o.slope ?? 0.5) * (hash2(v, 2, salt) < 0.5 ? 1 : -1);
  const amp = 0.35 + hash2(v, 3, salt) * 0.55;
  const ph0 = hash2(v, 4, salt) * 6;
  const fq = 0.22 + hash2(v, 6, salt) * 0.12;
  for (let y = y0; y <= y1; y++) {
    const xf = start + slope * (y - y0) + Math.sin(y * fq + ph0) * amp;
    const xi = Math.round(xf);
    if (xi < x0 || xi > x1) continue;
    if (o.skip && hash2(y, v, salt + 5) < o.skip) continue;
    g.set(xi, y, col);
    const side = xf - xi > 0 ? 1 : -1;
    if (xi + side >= x0 && xi + side <= x1) g.set(xi + side, y, soft);
    if (o.halo && xi - side >= x0 && xi - side <= x1) g.set(xi - side, y, o.halo);
  }
}

// ── 육각 타일 (격자 (8,0),(4,8) — 주기 16) ──
function hexAt(px: number, py: number): { d1: number; d2: number; cid: number } {
  // 중심: 가로 8칸마다, 세로 8칸마다 줄을 4칸 엇갈림 → 주기 (16,16)
  let d1 = 1e9,
    d2 = 1e9,
    cid = 0;
  const qx = px + 0.5,
    qy = py + 0.5;
  for (let j = -2; j <= 4; j++)
    for (let i = -2; i <= 4; i++) {
      const cx = i * 8 + (md(j, 2) ? 4 : 0);
      const cy = j * 8 + 4;
      const ax = Math.abs(qx - cx),
        ay = Math.abs(qy - cy);
      const dd = Math.max(ax, 0.5 * ax + 0.75 * ay) + md(cx, 16) * 1e-4 + md(cy, 16) * 1e-6; // 뾰족 위 육각 거리 → 칸이 정확한 육각형 (같으면 위치로 정해 주기 유지)
      if (dd < d1) {
        d2 = d1;
        d1 = dd;
        cid = md(cx, 16) * 16 + md(cy, 16);
      } else if (dd < d2) d2 = dd;
    }
  return { d1, d2, cid };
}

// ── 벽 틀 (천장 테 + 몰딩 + 걸레받이) ──
export type WallTrim = {
  cap: Color;
  crown: Color;
  base: Color;
  baseTop: Color;
  baseLow: Color;
};
const WHITE_TRIM: WallTrim = {
  cap: 0x3e3a36,
  crown: 0xf6f3ec,
  base: 0xebe7df,
  baseTop: 0xfbf9f4,
  baseLow: 0xb3ada2,
};
const DARK_TRIM: WallTrim = {
  cap: 0x1e1e20,
  crown: 0x4a4a4e,
  base: 0x262628,
  baseTop: 0x3c3c40,
  baseLow: 0x121214,
};
/** 벽지마다 정한 천장 테·몰딩 (wallGrid가 기본 대신 그린다) */
export function wallTrimTop(g: Grid, t: WallTrim) {
  g.rect(0, 0, 16, 4, t.cap);
  g.hline(0, 15, 0, lighten(t.cap, 0.12));
  g.hline(0, 15, 4, t.crown);
  g.hline(0, 15, 5, darken(t.crown, 0.1));
}
/** 벽지마다 정한 걸레받이 (wallGrid가 기본 갈색 대신 그린다) */
export function wallTrimBase(g: Grid, t: WallTrim) {
  g.rect(0, W_H - 5, 16, 5, t.base);
  g.hline(0, 15, W_H - 5, t.baseTop);
  g.hline(0, 15, W_H - 2, darken(t.base, 0.06));
  g.hline(0, 15, W_H - 1, t.baseLow);
}
/** 도장 벽: 바탕 + 아주 옅은 롤러 결 + 위가 살짝 밝게 */
function paint(g: Grid, v: number, c: Color, salt: number, amt = 0.012) {
  for (let y = Y0; y <= Y1; y++)
    for (let x = 0; x < 16; x++) {
      const n = pn(x, y, v, salt, 4, false) - 0.5;
      const top = (Y1 - y) / (Y1 - Y0);
      let k = mix(c, n > 0 ? 0xffffff : 0x000000, Math.abs(n) * amt * 2);
      k = mix(k, 0xffffff, top * 0.05);
      g.set(x, y, k);
    }
  // 몰딩 바로 아래 그늘
  g.hline(0, 15, Y0, darken(c, 0.08));
}
/** 미장 벽: 큰 얼룩 + 흙손 자국 */
function plaster(g: Grid, v: number, c: Color, salt: number) {
  for (let y = Y0; y <= Y1; y++)
    for (let x = 0; x < 16; x++) {
      const a = pn(x, y, v, salt, 8, false);
      const b = pn(x, y * 2, v, salt + 5, 4, false);
      const n = a * 0.65 + b * 0.35 - 0.5;
      let k = n > 0 ? mix(c, 0xffffff, n * 0.28) : mix(c, darken(c, 0.4), -n * 0.5);
      if (b > 0.78) k = lighten(k, 0.05);
      g.set(x, y, k);
    }
  g.hline(0, 15, Y0, darken(c, 0.1));
}

const marbleW: Color = 0xf0ede7;

// ─────────────────────────── 바닥 15 ───────────────────────────
export const APT_FLOORS: Record<string, Tile> = {
  // 헤링본 오크 마루
  floor_apt_herring_oak: (g, v) =>
    herring(g, v, {
      tones: [0xc89a62, 0xc0915b, 0xcea068, 0xc59760],
      seam: 0xa77a4b,
      salt: 11,
      grain: 0xb88a56,
    }),
  // 화이트워시 원목 마루
  floor_apt_whitewash: (g, v) =>
    planks(g, v, {
      rows: [5, 5, 6],
      tones: [0xdccfba, 0xd3c5ae, 0xe3d7c4, 0xd8cab4],
      seam: 0xbcae96,
      grain: 0xcabca4,
      salt: 21,
      gloss: 0.1,
    }),
  // 광폭 월넛 마루
  floor_apt_walnut: (g, v) =>
    planks(g, v, {
      rows: [8, 8],
      tones: [0x6b4630, 0x5f3d29, 0x744e36, 0x664330],
      seam: 0x45291a,
      grain: 0x5a3a26,
      salt: 31,
      gloss: 0.1,
    }),
  // 테라조
  floor_apt_terrazzo: (g, v) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, mix(0xe8e3da, 0xd9d3c8, pn(x, y, v, 41, 8)));
    const chips: Color[] = [0xa8a29b, 0xcbae8e, 0x93a598, 0xdcb4aa, 0x77726c, 0xf8f6f1, 0xbfb9b0];
    for (let i = 0; i < 9; i++) {
      const x = 1 + Math.floor(hash2(i, v, 43) * 13);
      const y = 1 + Math.floor(hash2(v, i, 44) * 13);
      const c = chips[Math.floor(hash2(i * 3, v, 45) * chips.length)];
      g.set(x, y, c);
      const s = hash2(i, v * 3, 46);
      if (s < 0.4) g.set(x + 1, y, c);
      else if (s < 0.6) g.set(x, y + 1, darken(c, 0.12));
    }
  },
  // 폴리싱 콘크리트
  floor_apt_concrete: (g, v) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const n = pn(x, y, v, 51, 8) * 0.7 + pn(x, y, v, 52, 4) * 0.3;
        let c = mix(0xa6a49f, 0x8f8d88, n);
        const s = ph(x, y, 53);
        if (s < 0.04) c = lighten(c, 0.12);
        else if (s > 0.97) c = darken(c, 0.12);
        g.set(x, y, c);
      }
  },
  // 그레이 포세린 대형 타일
  floor_apt_porcelain: (g, v) => {
    const c = [0xbdbbb6, 0xc2c0bb, 0xb9b7b2, 0xc0beb8][v];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, mix(c, 0xaeaca7, pn(x, y, v, 61, 8) * 0.35));
    g.hline(0, 15, 0, 0x9d9a94);
    g.vline(0, 0, 15, 0x9d9a94);
    g.hline(1, 15, 1, lighten(c, 0.1));
    g.vline(1, 1, 15, lighten(c, 0.05));
  },
  // 칼라카타 대리석
  floor_apt_calacatta: (g, v) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.set(x, y, mix(marbleW, 0xe2ddd4, pn(x, y, v, 71, 8) * 0.7));
    // 변형마다: 굵은 회색 결 · 결 없음 · 반대 결 · 옅은 금빛 결 (결 없는 판이 섞여야 진짜 판석 같다)
    if (v === 0 || v === 2)
      vein2(g, v, 72, 0xb4aea4, 0xd6d1c8, {
        slope: v ? -0.3 : 0.3,
        x0: 3,
        x1: 13,
        halo: 0xe4e0d8,
      });
    if (v === 3)
      vein2(g, v, 73, 0xd2c09a, 0xe7ddc9, {
        slope: 0.25,
        skip: 0.1,
        x0: 3,
        x1: 13,
      });
    if (v === 1) vein2(g, v, 74, 0xdcd8d0, 0xe8e4dc, { slope: 0.9, skip: 0.4 });
    g.hline(0, 15, 0, 0xd2cdc4);
    g.vline(0, 0, 15, 0xd2cdc4);
  },
  // 육각 타일
  floor_apt_hex: (g) => {
    // 오른쪽·아래 이웃 픽셀이 다른 타일이면 줄눈 (1px, 주기 16)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const h = hexAt(x, y);
        if (hexAt(x + 1, y).cid !== h.cid || hexAt(x, y + 1).cid !== h.cid) {
          g.set(x, y, 0xb3aea5);
          continue;
        }
        const t = hash2(h.cid, 1, 81);
        let c = t < 0.18 ? 0xdcd8cf : t < 0.3 ? 0xe5e1d9 : 0xf0ede7;
        if (hexAt(x - 1, y).cid !== h.cid || hexAt(x, y - 1).cid !== h.cid) c = lighten(c, 0.5);
        g.set(x, y, c);
      }
  },
  // 헤링본 대리석
  floor_apt_herring_marble: (g, v) =>
    herring(g, v, {
      tones: [0xefebe4, 0xe7e2da, 0xdedad1, 0xebe7e0],
      seam: 0xcac4ba,
      salt: 91,
      vein: 0xb0aaa0,
    }),
  // 웜그레이 데코타일
  floor_apt_vinyl: (g, v) =>
    planks(g, v, {
      rows: [4, 4, 4, 4],
      tones: [0xaea69a, 0xa59d91, 0xb4ac9f, 0xa9a195],
      seam: 0x9a9287,
      grain: 0xa39b8f,
      salt: 101,
      joint: 0x9e968b,
      gloss: 0.06,
    }),
  // 블랙 슬레이트
  floor_apt_slate: (g, v) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const row = y >> 3;
        // 윗줄 돌판은 칸 안에 다 들어가 변형마다 색이 달라도 된다 · 아랫줄은 칸 경계를 넘으니 고정 색
        const tone = row ? 0x383b40 : [0x3b3e43, 0x34373b, 0x41444a, 0x393c41][v];
        const n = pn(x, y, v, 112, 4);
        let c = mix(tone, n > 0.5 ? 0x474b51 : 0x2f3135, Math.abs(n - 0.5) * 0.8);
        if (hash2(x + v * 7, y, 113) < 0.025) c = lighten(c, 0.07);
        if (y % 8 === 0) c = 0x24262a;
        else if (y % 8 === 1) c = lighten(c, 0.07);
        if ((row === 0 && x === 0) || (row === 1 && x === 8)) c = 0x24262a;
        else if ((row === 0 && x === 1) || (row === 1 && x === 9)) c = lighten(c, 0.05);
        g.set(x, y, c);
      }
  },
  // 라이트 그레이 카펫
  floor_apt_carpet: (g, v) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const n = pn(x, y, v, 121, 8);
        let c = mix(0xbdbbb7, 0xb0aeaa, n);
        const s = hash2(x + v * 31, y, 122);
        if (s < 0.16) c = lighten(c, 0.07);
        else if (s > 0.86) c = darken(c, 0.06);
        g.set(x, y, c);
      }
  },
  // 화이트 오크 쉐브론
  floor_apt_chevron: (g) => {
    const tones = [0xd6b88e, 0xcdae84, 0xdcc097, 0xd1b389];
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const col = x >> 3;
        const lx = x & 7;
        const u = col === 0 ? y + lx : y - lx + 7;
        const pl = Math.floor(md(u, 16) / 4);
        const c = tones[(pl * 3 + col) % 4];
        const m = md(u, 4);
        let k = m === 3 ? 0xa88a62 : m === 0 ? lighten(c, 0.1) : c;
        if (lx === 0) k = col === 0 ? 0xb39468 : darken(c, 0.12);
        g.set(x, y, k);
      }
  },
  // 체커보드 대리석
  floor_apt_checker: (g, v) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const dark = ((x >> 3) + (y >> 3)) % 2 === 1;
        const n = pn(x, y, v, 131, 8);
        g.set(x, y, dark ? mix(0x2c2c30, 0x38383d, n) : mix(0xeeebe5, 0xe0dbd2, n));
      }
    // 칸마다 결 (8×8 안쪽)
    for (let q = 0; q < 4; q++) {
      const qx = (q & 1) * 8;
      const qy = (q >> 1) * 8;
      const dark = ((q & 1) + (q >> 1)) % 2 === 1;
      void v;
      g.hline(qx, qx + 7, qy, dark ? 0x1f1f22 : 0xcfcac1);
      g.vline(qx, qy, qy + 7, dark ? 0x1f1f22 : 0xcfcac1);
      if (!dark) g.hline(qx + 1, qx + 3, qy + 1, 0xfbfaf7);
    }
  },
  // 코르크 타일
  floor_apt_cork: (g, v) => {
    const pal: Color[] = [0xb5875a, 0xbe9063, 0xae8053, 0xc4986b, 0xa7794d];
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const n = pn(x, y, v, 141, 4);
        const s = hash2(x + v * 13, y, 142);
        g.set(x, y, pal[Math.min(4, Math.floor((n * 0.5 + s * 0.5) * 5))]);
      }
    g.hline(0, 15, 0, 0x9a7048);
    g.vline(0, 0, 15, 0x9a7048);
    g.hline(1, 15, 1, 0xc9a074);
  },
};

// ─────────────────────────── 벽지 15 ───────────────────────────
/** 벽면 무늬 (PAPER_Y0..PAPER_Y1) */
export const APT_PAPERS: Record<string, Tile> = {
  // 퓨어 화이트 도장
  wall_apt_white: (g, v) => paint(g, v, 0xefece5, 201),
  // 웜그레이 도장
  wall_apt_greige: (g, v) => paint(g, v, 0xc9c1b6, 211),
  // 세이지 그린 도장
  wall_apt_sage: (g, v) => paint(g, v, 0x9daa91, 221, 0.016),
  // 테라코타 미장
  wall_apt_terracotta: (g, v) => plaster(g, v, 0xc5835f, 231),
  // 우드 슬랫 월
  wall_apt_slat: (g, v) => {
    for (let y = Y0; y <= Y1; y++)
      for (let x = 0; x < 16; x++) {
        const m = x & 3;
        const sl = x >> 2;
        const t = [0xb4875a, 0xa97d51, 0xbb8f62, 0xae8155][sl];
        let c = m === 3 ? 0x4a3322 : m === 0 ? lighten(t, 0.1) : m === 2 ? darken(t, 0.06) : t;
        if (m !== 3 && Math.sin(y * 0.7 + sl * 2.3) > 0.9) c = darken(c, 0.07);
        g.set(x, y, c);
      }
    void v;
  },
  // 템바보드
  wall_apt_tambour: (g) => {
    for (let y = Y0; y <= Y1; y++)
      for (let x = 0; x < 16; x++) {
        const m = x & 3;
        const c = [0xf5f1e9, 0xe9e3d8, 0xddd5c8, 0xcbc2b3][m];
        g.set(x, y, mix(c, 0xffffff, ((Y1 - y) / (Y1 - Y0)) * 0.06));
      }
  },
  // 대리석 아트월
  wall_apt_marble: (g, v) => {
    for (let y = Y0; y <= Y1; y++) for (let x = 0; x < 16; x++) g.set(x, y, mix(marbleW, 0xe3ded5, pn(x, y, v, 241, 8, false) * 0.8));
    vein2(g, v, 242, 0xbcb6ac, 0xdcd7ce, {
      y0: Y0 + 1,
      y1: Y1 - 1,
      slope: 0.3,
    });
    if (v === 1)
      vein2(g, v + 5, 243, 0xd3bd92, 0xe8dfcc, {
        y0: Y0 + 6,
        y1: Y1 - 4,
        slope: 0.2,
        skip: 0.1,
      });
    g.vline(0, Y0, Y1, 0xdad5cc);
  },
  // 노출 콘크리트
  wall_apt_concrete: (g, v) => {
    for (let y = Y0; y <= Y1; y++)
      for (let x = 0; x < 16; x++) {
        const n = pn(x, y, v, 251, 8, false) * 0.7 + pn(x, y, v, 252, 4, false) * 0.3;
        let c = mix(0xaaa8a3, 0x908e89, n);
        if (hash2(x + v * 5, y, 253) < 0.03) c = darken(c, 0.07);
        g.set(x, y, c);
      }
    // 거푸집 판 이음 (세로는 칸마다, 가로는 가운데)
    g.vline(0, Y0, Y1, 0x8f8d88);
    g.hline(0, 15, Y0 + 14, 0x8f8d88);
    // 폼타이 구멍: 판마다 가운데 하나씩
    for (const hy of [Y0 + 6, Y0 + 21]) {
      g.set(8, hy, 0x5f5d59);
      g.set(9, hy, 0x6c6a66);
      g.set(8, hy + 1, 0x75736f);
      g.set(9, hy + 1, 0xb9b7b2);
    }
  },
  // 서브웨이 타일
  wall_apt_subway: (g) => {
    for (let y = Y0; y <= Y1; y++) {
      const row = Math.floor((y - Y0) / 4);
      const ly = (y - Y0) % 4;
      for (let x = 0; x < 16; x++) {
        const lx = md(x + (row % 2 ? 4 : 0), 8);
        let c = 0xf3f1ec;
        if (ly === 3 || lx === 7) c = 0xc9c4bb;
        else if (ly === 0) c = 0xffffff;
        else if (ly === 2) c = 0xe6e2da;
        if (ly === 0 && lx === 1) c = 0xffffff;
        if (ly === 1 && lx === 1) c = 0xfdfcfa;
        g.set(x, y, c);
      }
    }
  },
  // 네이비 웨인스코팅
  wall_apt_navy: (g, v) => {
    paint(g, v, 0x2f3c58, 261, 0.02);
    // 의자 높이 레일
    const ry = Y0 + 14;
    g.hline(0, 15, ry, 0x55658a);
    g.hline(0, 15, ry + 1, 0x3a4867);
    g.hline(0, 15, ry + 2, 0x1d263a);
    // 아래 판 몰딩 테 (한 칸에 판 하나, 양옆 여백 → 판 사이 4px)
    const t0 = ry + 5;
    const t1 = Y1 - 2;
    for (let x = 2; x <= 13; x++) {
      g.set(x, t0, 0x1c2436);
      g.set(x, t0 + 1, 0x4c5c80);
      g.set(x, t1, 0x4c5c80);
    }
    for (let y = t0; y <= t1; y++) {
      g.set(2, y, 0x1c2436);
      g.set(3, y, y > t0 ? 0x4c5c80 : 0x1c2436);
      g.set(13, y, 0x4c5c80);
    }
  },
  // 핑크 베이지 미장
  wall_apt_pinkbeige: (g, v) => plaster(g, v, 0xdbb8a7, 271),
  // 블랙 아트월
  wall_apt_black: (g, v) => {
    for (let y = Y0; y <= Y1; y++)
      for (let x = 0; x < 16; x++) {
        const n = pn(x, y, v, 281, 8, false);
        let c = mix(0x2b2c30, 0x333439, n);
        c = mix(c, 0x55565c, Math.max(0, 1 - (y - Y0) / 9) * 0.3);
        g.set(x, y, c);
      }
    if (v !== 2)
      vein2(g, v, 282, 0x4c4d54, 0x393a40, {
        y0: Y0 + 1,
        y1: Y1 - 1,
        slope: 0.35,
      });
    g.vline(0, Y0, Y1, 0x27282b);
  },
  // 리넨 패브릭 벽
  wall_apt_linen: (g, v) => {
    for (let y = Y0; y <= Y1; y++)
      for (let x = 0; x < 16; x++) {
        let c = (x + y) % 2 ? 0xd8cdb8 : 0xd2c6b0;
        if (y % 4 === 0) c = darken(c, 0.025);
        const n = pn(x, y, v, 292, 8, false);
        c = mix(c, 0xc9bca4, n * 0.35);
        g.set(x, y, mix(c, 0xffffff, ((Y1 - y) / (Y1 - Y0)) * 0.05));
      }
  },
  // 그린 타일 하프월
  wall_apt_greentile: (g, v) => {
    paint(g, v, 0xefebe3, 301);
    const ty = Y0 + 15;
    // 마감 몰딩 (흰 캡 + 그늘)
    g.hline(0, 15, ty, 0xfbf9f4);
    g.hline(0, 15, ty + 1, 0xe2ddd3);
    const greens = [0x4f7d63, 0x54826a, 0x4a775d, 0x578670];
    // 초록 직사각 타일 (7×3 + 줄눈 1), 줄마다 반 장 엇갈림
    for (let y = ty + 2; y <= Y1; y++) {
      const ly = (y - ty - 2) % 4;
      const row = Math.floor((y - ty - 2) / 4);
      for (let x = 0; x < 16; x++) {
        const xx = md(x + (row % 2 ? 4 : 0), 16);
        const lx = xx & 7;
        const c = greens[Math.floor(ph(xx >> 3, row, 302) * greens.length)];
        let k = c;
        if (lx === 7 || ly === 3) k = 0xcdd2c6;
        else if (ly === 0) k = lighten(c, 0.14);
        else if (ly === 2) k = darken(c, 0.06);
        if (ly === 0 && (lx === 1 || lx === 2)) k = lighten(c, 0.42);
        g.set(x, y, k);
      }
    }
  },
  // 무드 간접등 벽
  wall_apt_cove: (g, v) => {
    paint(g, v, 0xbfb4a6, 311);
    // 홈(그늘) + 숨은 등줄
    g.hline(0, 15, Y0, 0x4a423a);
    g.hline(0, 15, Y0 + 1, 0x6a5e52);
    g.hline(0, 15, Y0 + 2, 0xffe6b8);
    // 아래로 번지는 따뜻한 빛
    for (let y = Y0 + 3; y <= Y0 + 16; y++) {
      const t = 1 - (y - Y0 - 3) / 14;
      for (let x = 0; x < 16; x++) {
        const c = (g.get(x, y) >>> 8) & 0xffffff;
        g.set(x, y, mix(c, 0xf6d9a8, t * t * 0.7));
      }
    }
    // 아래쪽 바닥 간접등 줄 (걸레받이 위)
    for (let y = Y1 - 3; y <= Y1; y++) {
      const t = (y - (Y1 - 3)) / 3;
      for (let x = 0; x < 16; x++) {
        const c = (g.get(x, y) >>> 8) & 0xffffff;
        g.set(x, y, mix(c, 0xf3d4a0, t * t * 0.45));
      }
    }
  },
};

/** 벽지마다 천장 테·몰딩·걸레받이 색 */
export const APT_WALL_TRIM: Record<string, WallTrim> = {
  wall_apt_white: WHITE_TRIM,
  wall_apt_greige: WHITE_TRIM,
  wall_apt_sage: WHITE_TRIM,
  wall_apt_terracotta: {
    ...WHITE_TRIM,
    crown: 0xe9d6c4,
    base: 0xd9c3ae,
    baseTop: 0xe9d6c4,
    baseLow: 0x8f6f56,
  },
  wall_apt_slat: {
    cap: 0x3a2a1e,
    crown: 0x2a1f17,
    base: 0x2e241c,
    baseTop: 0x45372b,
    baseLow: 0x15100c,
  },
  wall_apt_tambour: WHITE_TRIM,
  wall_apt_marble: WHITE_TRIM,
  wall_apt_concrete: {
    cap: 0x3a3936,
    crown: 0x8a8883,
    base: 0x5c5a56,
    baseTop: 0x74726d,
    baseLow: 0x34332f,
  },
  wall_apt_subway: WHITE_TRIM,
  wall_apt_navy: {
    cap: 0x1a2134,
    crown: 0x4a5a7e,
    base: 0x253049,
    baseTop: 0x3c4a6a,
    baseLow: 0x121827,
  },
  wall_apt_pinkbeige: {
    ...WHITE_TRIM,
    crown: 0xf3e6de,
    base: 0xe7d6cc,
    baseTop: 0xf3e6de,
    baseLow: 0x9e8578,
  },
  wall_apt_black: DARK_TRIM,
  wall_apt_linen: WHITE_TRIM,
  wall_apt_greentile: {
    ...WHITE_TRIM,
    base: 0x3e6a52,
    baseTop: 0x4f7d63,
    baseLow: 0x22392c,
  },
  wall_apt_cove: WHITE_TRIM,
};

/** 옆벽·칸막이 윗면 색 */
export const APT_WALL_CAP: Record<string, Color> = {
  wall_apt_white: 0x47433e,
  wall_apt_greige: 0x403b36,
  wall_apt_sage: 0x37402f,
  wall_apt_terracotta: 0x4a2a1c,
  wall_apt_slat: 0x3a2a1e,
  wall_apt_tambour: 0x47433e,
  wall_apt_marble: 0x403c38,
  wall_apt_concrete: 0x3a3936,
  wall_apt_subway: 0x47433e,
  wall_apt_navy: 0x1a2134,
  wall_apt_pinkbeige: 0x4a3530,
  wall_apt_black: 0x18181a,
  wall_apt_linen: 0x433a2f,
  wall_apt_greentile: 0x47433e,
  wall_apt_cove: 0x3a342e,
};

/** 밤에 벽 위 홈을 따라 번지는 빛 (HouseScene — 칸 3개마다 빛 하나) */
export const APT_WALL_GLOW: Record<string, { color: Color }> = {
  wall_apt_cove: { color: 0xffb45c },
};
