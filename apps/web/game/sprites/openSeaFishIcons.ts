import { art, fish, type FishSpec } from "./forageIcons";
import { Grid, type Color } from "./pixel";

// 12/9 요트 2차 「먼바다」 물고기 40종 아이콘 (16×16 · 테 0x1e1c1a — 바닷가·양식장 물고기와 같은 틀·밀도). 12/10 게임에 연결: forageIcons draw가 os_ id를 여기서 그린다.
// 종 표는 lib/forage/openSeaData.ts (id가 같다). 물고기 틀(forageIcons fish)이 맞으면 틀로, 아니면 점 그림(art).
// 전설 4종은 황금 넙치·달빛 은갈치처럼 은은한 빛무리 위에.

const OUT = 0x1e1c1a;
const W = 0xffffff;
const K = 0x101014;

/** 빛무리 위에 얹기 (전설) */
function glow(src: Grid, c: Color, r = 7): Grid {
  const g = new Grid(16, 16);
  g.ellipse(8, 8, r, r, c, 60);
  g.ellipse(8, 8, r - 2.5, r - 2.5, c, 90);
  g.draw(src, 0, 0);
  return g;
}
const F = (f: FishSpec) => () => fish(f);

/** 청새치 꼴 (돛새치·황금 청새치와 같은 몸, 색만 다르게) */
function marlinArt(p: { b: Color; w: Color; l: Color; d: Color; s: Color }): Grid {
  return art(
    [
      "......d.......",
      "t....dd.......",
      "tt.bbbbbbbb...",
      ".tbbbbbbbkebss",
      "tt.wlwlwlwww..",
      "t.....d.......",
    ],
    { t: p.d, d: p.d, b: p.b, w: p.w, l: p.l, s: p.s, k: W, e: K },
  );
}

/** 오징어 꼴 (세로 — 지느러미 위, 다리 아래) */
function squidArt(p: { f: Color; m: Color; d: Color; a: Color }, longFin = false): Grid {
  return art(
    [
      "....ff....",
      "...ffff...",
      longFin ? "..ffmmff.." : "...mmmm...",
      longFin ? "..fmmdmf.." : "...mdmm...",
      "...mmmm...",
      "...mmdm...",
      "...mmmm...",
      "..kemmek..",
      "...mmmm...",
      "..a.aa.a..",
      ".a..aa..a.",
      longFin ? "...a..a..." : "a..a..a..a",
    ],
    { f: p.f, m: p.m, d: p.d, a: p.a, k: W, e: K },
  );
}

/** 용궁 산갈치: 물결치는 은빛 리본 + 등 따라 붉은 지느러미 + 머리 볏 */
function oarfish(): Grid {
  const g = new Grid(16, 16);
  const ys: number[] = [];
  for (let x = 1; x <= 13; x++) {
    const y = 8 + Math.round(1.8 * Math.sin(((x - 1) / 12) * Math.PI * 1.6));
    ys[x] = y;
    g.set(x, y, 0xf0f4fa);
    g.set(x, y + 1, 0xb8c4d4);
    g.set(x, y - 1, x % 2 ? 0xe0402a : 0xf06a4a);
  }
  // 머리 볏 (길게 선 붉은 깃) · 눈 · 꼬리 끝
  const hy = ys[13];
  g.set(13, hy - 2, 0xe0402a);
  g.set(12, hy - 3, 0xf06a4a);
  g.set(13, hy - 3, 0xe0402a);
  g.set(14, hy, 0xf0f4fa);
  g.set(13, hy, K);
  g.set(1, ys[1] + 1, 0xe0402a);
  g.outline(OUT, false, 200);
  return g;
}

const ICONS: Record<string, () => Grid> = {
  // ── 일반 16 ──
  os_skipjack: F({
    shape: "torpedo",
    body: 0x34406a,
    belly: 0xd8e0ea,
    fin: 0x2a3250,
    extra: (g) => {
      // 배에 가로 줄무늬
      for (const [x, y] of [[5, 9], [6, 9], [8, 9], [9, 9], [11, 9], [6, 10], [7, 10], [9, 10], [10, 10]] as const) g.set(x, y, 0x4a5a80);
    },
  }),
  os_saury: F({ shape: "long", body: 0x2a4a7a, belly: 0xe8eef4, pattern: "band", mark: 0x6a8ab8, fin: 0xd8b850 }),
  os_anchovy: () =>
    art(
      [
        "..t.bbbbke....",
        "..ttbbwwww....",
        "..t.wwww......",
        "..............",
        "......t.bbbbke",
        "......ttbbwwww",
        "......t.wwww..",
        "..............",
        "t.bbbbke......",
        "ttbbwwww......",
        "t.wwww........",
      ],
      { t: 0x6a8aa0, b: 0x4a6a8a, w: 0xd8e2ea, k: W, e: K },
    ),
  os_flyingfish: () =>
    art(
      [
        "....wwww......",
        "...wWwwww.....",
        "t...wWwwww....",
        "tt.bbbbbbbbkeb",
        "ttbbbbbbbbbbbb",
        "tt.ssssssssss.",
        "t....wwww.....",
        "....www.......",
      ],
      { w: 0xa8d8f0, W: 0x6ab0e0, b: 0x2a5a9a, s: 0xe8f0f6, t: 0x2a4a7a, k: W, e: K },
    ),
  os_spanishmack: F({
    shape: "long",
    body: 0x6a8aa8,
    belly: 0xeef2f6,
    fin: 0x4a6a88,
    extra: (g) => {
      // 옆구리 짙은 점 두 줄
      for (const [x, y] of [[4, 7], [6, 8], [8, 7], [10, 8], [5, 8], [9, 8], [7, 7]] as const) if (g.filled(x, y)) g.set(x, y, 0x2a3a5a);
    },
  }),
  os_filefish: F({
    shape: "deep",
    body: 0x9a9070,
    belly: 0xc8c0a0,
    pattern: "spots",
    mark: 0x5a5038,
    fin: 0x7a7058,
    extra: (g) => {
      // 머리 위 가시 하나 (쥐치 뿔)
      g.set(10, 2, 0x5a5038);
      g.set(10, 1, 0x5a5038);
    },
  }),
  os_albacore: F({
    shape: "torpedo",
    body: 0x2a3a62,
    belly: 0xd0d8e4,
    fin: 0x22305a,
    extra: (g) => {
      // 길게 뻗은 가슴지느러미
      g.hline(6, 11, 8, 0x5a6a9a);
      g.set(5, 8, 0x5a6a9a);
    },
  }),
  os_amberjack: F({ shape: "slim", body: 0x5a7aa0, belly: 0xeef2f6, pattern: "band", mark: 0xe8c840, fin: 0xe8d050 }),
  os_mahi: () =>
    art(
      [
        "...ddddddddd..",
        "t.dgggggggggg.",
        "ttgggsgggsgggg",
        "tggygggygggkeg",
        "ttyyyyyyyyyyyy",
        "t.yyyyyyyyyyy.",
        "...ffff.......",
      ],
      { d: 0x2a7a8a, g: 0x4ab07a, s: 0x3a7ad8, y: 0xe8d050, t: 0xd8b840, f: 0xd8b840, k: W, e: K },
    ),
  os_scorpion: F({
    shape: "round",
    body: 0xb05a3a,
    belly: 0xe0a080,
    pattern: "spots",
    mark: 0x6a2a1a,
    fin: 0x8a3a20,
    extra: (g) => {
      // 가시 돋친 등지느러미
      for (const x of [6, 8, 10]) g.set(x, 3, 0x8a3a20);
    },
  }),
  os_redrock: F({ shape: "deep", body: 0xd8604a, belly: 0xf0b8a8, pattern: "stripes", mark: 0xa83a2a, fin: 0xc04a3a }),
  os_tilefish: F({
    shape: "slim",
    body: 0xe88a8a,
    belly: 0xf8d0c8,
    fin: 0xe8c840,
    extra: (g) => {
      // 네모난 이마 + 눈 아래 흰 세모
      g.set(13, 6, 0xe88a8a);
      g.set(14, 7, 0xe88a8a);
      g.set(13, 9, W);
      g.set(12, 9, 0xf8e8e0);
    },
  }),
  os_yellowfin: F({
    shape: "torpedo",
    body: 0x2a3a6a,
    belly: 0xd8dee8,
    pattern: "band",
    mark: 0xf0c830,
    fin: 0xf0c830,
    extra: (g) => {
      // 낫처럼 긴 노란 등·뒷지느러미
      g.set(9, 4, 0xf0c830);
      g.set(10, 3, 0xf0c830);
      g.set(9, 11, 0xf0c830);
      g.set(10, 12, 0xf0c830);
    },
  }),
  os_grouper: F({ shape: "big", body: 0x6a5a48, belly: 0xa89880, pattern: "stripes", mark: 0x3a3028, fin: 0x4a4034 }),
  os_redgrouper: F({
    shape: "big",
    body: 0xd87a5a,
    belly: 0xf0c8a8,
    pattern: "spots",
    mark: 0xa8342a,
    fin: 0xc05a3a,
    extra: (g) => {
      for (const [x, y] of [[6, 6], [9, 7], [11, 9], [7, 9]] as const) if (g.filled(x, y)) g.set(x, y, 0xa8342a);
    },
  }),
  os_swordfish: () =>
    art(
      [
        "t...dd........",
        "tt.ddd........",
        ".tbbbbbbbb....",
        "..bbbbbbkessss",
        ".twwwwwwwww...",
        "tt....f.......",
        "t.............",
      ],
      { d: 0x3a2a4a, t: 0x3a2a4a, b: 0x4e3e60, w: 0xc0b8c8, s: 0x9a90a8, f: 0x3a2a4a, k: W, e: K },
    ),

  // ── 큰 어군 전용 10 ──
  os_chubmack: F({
    shape: "slim",
    body: 0x3a7a8a,
    belly: 0xe8eef0,
    pattern: "stripes",
    mark: 0x1a4050,
    extra: (g) => {
      // 배에 회색 점 (망치고등어)
      for (const [x, y] of [[6, 9], [8, 10], [10, 9]] as const) g.set(x, y, 0x8a9aa8);
    },
  }),
  os_bullet: F({ shape: "slim", body: 0x34406a, belly: 0xe0e6ee, pattern: "stripes", mark: 0x1a2240, fin: 0x2a3250 }),
  os_runner: F({
    shape: "slim",
    body: 0x2a5a9a,
    belly: 0xe8f0f4,
    fin: 0xf0d040,
    extra: (g) => {
      // 옆구리 하늘·노랑 두 줄
      g.hline(5, 12, 7, 0x6ac8f0);
      g.hline(5, 12, 8, 0xf0d040);
    },
  }),
  os_bigeye: F({
    shape: "torpedo",
    body: 0x26345e,
    belly: 0xd0d8e4,
    fin: 0xe0c040,
    extra: (g) => {
      // 접시만 한 눈
      g.set(12, 6, W);
      g.set(13, 6, W);
      g.set(12, 7, W);
    },
  }),
  os_greateramber: F({
    shape: "big",
    body: 0x8a8068,
    belly: 0xe8e0cc,
    pattern: "band",
    mark: 0xd8a840,
    fin: 0x6a6050,
    extra: (g) => {
      // 눈을 지나는 짙은 사선
      g.set(11, 5, 0x4a4030);
      g.set(12, 6, 0x4a4030);
    },
  }),
  os_wahoo: F({ shape: "long", body: 0x3a6aa0, belly: 0xe0e8f0, pattern: "stripes", mark: 0x24406a, fin: 0x2a4a7a }),
  os_cobia: F({ shape: "long", body: 0x5a4a3a, belly: 0xd8ccb8, pattern: "band", mark: 0xf0e8d8, fin: 0x3a3028 }),
  os_bluefin: () =>
    art(
      [
        ".....dd.......",
        "t...dddd......",
        "tt.bbbbbbbbb..",
        ".ttbbbbbbbbkeb",
        "..tbbbbbbbbbbb",
        ".ttwwwwwwwwww.",
        "tt.ywy.wwww...",
        "......ff......",
      ],
      { d: 0x1a2448, t: 0x1a2448, b: 0x1e2e5a, w: 0xc8d0dc, y: 0xf0c830, f: 0x8a94a8, k: W, e: K },
    ),
  os_sailfish: () =>
    art(
      [
        "...ssssss.....",
        "..sssmsssss...",
        "..smssssmss...",
        "t..sssssss....",
        "tt.bbbbbbbb...",
        ".tbbbbbbkebsss",
        "tt.wwwwwwwww..",
        "t.....f.......",
      ],
      { s: 0x3a6ad8, m: 0x1e3a8a, b: 0x2a4a8a, w: 0xd8e0ea, t: 0x1e3a7a, f: 0x1e3a7a, k: W, e: K },
    ),
  os_marlin: () => marlinArt({ b: 0x2a5aa8, w: 0xdce6f0, l: 0x8ac8f0, d: 0x1e3a7a, s: 0x3a4a6a }),

  // ── 시간·계절·날씨 10 ──
  os_squid: () => squidArt({ f: 0xd8a890, m: 0xe8b8a0, d: 0xc0705a, a: 0xd89a80 }),
  os_sandeel: F({ shape: "long", body: 0x5a9a8a, belly: 0xf0f4f2, pattern: "band", mark: 0x9ac8c0, fin: 0x4a8a7a }),
  os_pollock: F({ shape: "slim", body: 0x8a7a60, belly: 0xe8e0d0, pattern: "band", mark: 0x5a4a38, fin: 0x6a5a48, jaw: true }),
  os_cod: F({ shape: "big", body: 0x9a8a62, belly: 0xe8e0c8, pattern: "spots", mark: 0x5a4a30, fin: 0x7a6a4a, whiskers: true }),
  os_mola: () =>
    art(
      [
        "......dd....",
        ".....ddd....",
        "...bbbbbb...",
        "..bbbbbbbbb.",
        ".cbbbbbbkebb",
        "ccbbbbbbbbbb",
        "ccbwbbbbbbbm",
        "ccwwwwbbbbb.",
        ".cwwwwwwww..",
        "...wwwwww...",
        ".....aaa....",
        "......aa....",
      ],
      { b: 0x8a9aa8, w: 0xd8e0e8, d: 0x6a7a88, a: 0x6a7a88, c: 0xa0aab8, m: 0x5a6470, k: W, e: K },
    ),
  os_monkfish: () =>
    art(
      [
        "..........yy..",
        ".........l....",
        "......bdbl....",
        "t...bbbbbbbb..",
        "ttbbdbbbbkebb.",
        "ttbbbbbdbbbbbb",
        "t.bbbbbbmwmwmw",
        "...ff..bbbbbb.",
      ],
      { b: 0x7a6a50, d: 0x5a4a38, w: 0xf4f0e0, m: 0x3a1a1a, l: 0x8a7a5a, y: 0xfff070, f: 0x6a5a40, t: 0x6a5a40, k: W, e: K },
    ),
  os_snowcrab: () =>
    art(
      [
        "...e......e...",
        "...s......s...",
        ".cc.bbbbbb.cc.",
        "c..bbbbbbbb..c",
        "..lbbdbbdbbl..",
        ".l.bbbbbbbb.l.",
        "l..l.l..l.l..l",
        "..l..l..l..l..",
        ".l..........l.",
      ],
      { b: 0xd8843a, d: 0xb0602a, c: 0xe8a060, l: 0xd07a3a, e: K, s: 0xa0582a },
    ),
  os_hanchi: () => squidArt({ f: 0xf4e4ec, m: 0xf8e8ee, d: 0xe0a8b8, a: 0xf0d0dc }, true),
  os_manta: () =>
    art(
      [
        ".....c..c.....",
        ".....cbbc.....",
        "....bbbbbb....",
        "..hbbbbbbbbh..",
        "hbbbwbbbbwbbbh",
        ".bbbbbbbbbbbb.",
        "...bbbbbbbb...",
        ".....bbbb.....",
        "......bb......",
        "......t.......",
        ".....t........",
      ],
      { b: 0x2a2e3a, h: 0x4a5060, w: 0xe8ecf0, c: 0x3a3e4a, t: 0x2a2e3a },
    ),
  os_hammerhead: () =>
    art(
      [
        ".hhhhhhhhhhhh.",
        "ehHHHHHHHHHHhe",
        "..hhhhggghhh..",
        "......gGg.....",
        ".....ggGgg....",
        "....fggGggf...",
        "...ff.gGg.ff..",
        "..ff..gGg..ff.",
        "......gGg.....",
        ".......gg.....",
        ".......g......",
        "......gg......",
        ".....g..g.....",
      ],
      { h: 0x7a8490, H: 0xa8b2be, g: 0x7a8490, G: 0xa0aab6, f: 0x66707c, e: K },
    ),

  // ── 전설 4 ──
  os_goldmarlin: () => glow(marlinArt({ b: 0xe8b830, w: 0xf8e8a8, l: 0xfff0c0, d: 0xc08a20, s: 0xb07a18 }), 0xffd860),
  os_whaleshark: () =>
    glow(
      art(
        [
          ".......d......",
          "t.....ddd.....",
          "tt.bbbbbbbbb..",
          ".tbbwbbwbbwbbb",
          "..bbbbwbbwbkeb",
          ".tbwbbwbbwbbbb",
          "tt.pppppppmmm.",
          "t....ff.......",
        ],
        { b: 0x3a4a6a, w: 0xe8eef4, p: 0xc8d0d8, m: 0x2a3040, d: 0x2a3a5a, t: 0x2a3a5a, f: 0x2a3a5a, k: W, e: K },
      ),
      0x8ad0ff,
    ),
  os_giantsquid: () =>
    glow(
      art(
        [
          "f.............",
          "ffmmmmm.......",
          ".mmmdmmmhh.a..",
          "fmmmmmmmhkkaaa",
          "fmmdmmmmhkeaaa",
          ".mmmmmdmhh.aa.",
          "ffmmmmm...a..a",
          "f.........a...",
        ],
        { m: 0xc8443a, d: 0x8a2420, f: 0xd85a4a, h: 0xb83a30, k: W, e: K, a: 0xd8604a },
      ),
      0xff9a8a,
    ),
  os_oarfish: () => glow(oarfish(), 0xc8d8ff),
};

/** 먼바다 물고기 아이콘 (모르는 id는 null) */
export function openSeaFishIconGrid(id: string): Grid | null {
  const f = ICONS[id];
  return f ? f() : null;
}
/** 그림이 있는 id */
export const OPEN_SEA_ICON_IDS: readonly string[] = Object.keys(ICONS);
