import { darken, Grid, lighten, mix, type Color } from "./pixel";

// 12/1 요리 아이콘 (요리 창·가방 [요리] 칸·버프 게이지가 같이 쓴다). 채집물 아이콘처럼 16×16 · 테 0x1e1c1a · 명암 3~4단.
// 시안(~/Desktop/목요일작업/요리/시안/스크립트_UI/food_art.mts)의 접시·사발·주먹밥·꼬치… 틀을 그대로 옮기고, 1차 55개 레시피마다 틀 + 색을 정한다.
// 탄 요리(x_…)는 같은 그림을 그을린 색으로 바꾸고 꺼져 가는 불씨·회색 연기, 정체불명 죽은 탁한 초록 죽.
// 요리 중 연출 냄비(32×30, 3장)도 여기 (potGrid).

const OUT = 0x1e1c1a;
const PLATE = 0xf4efe4;
const PLATE_IN = 0xe2dace;
const PLATE_LO = 0xc8bfae;
const BOWL = 0xe8dfcf;
const BOWL_LO = 0xbcae96;
const BOWL_HI = 0xfaf6ee;
const CUP = 0xf0ebe0;
const CUP_LO = 0xd4ccbc;
const STEAM = 0xe8e8f0;
/** 탄 요리로 바꿀 때 그릇 색은 조금만 그을린다 */
const VESSEL = new Set<Color>([PLATE, PLATE_IN, PLATE_LO, BOWL, BOWL_LO, BOWL_HI, CUP, CUP_LO]);

function plate(g: Grid): void {
  g.ellipse(8, 12.5, 7.5, 2.6, PLATE);
  g.recolor((_x, y) => y >= 14, PLATE_LO);
  g.ellipse(8, 12.3, 5.4, 1.5, PLATE_IN);
}
function bowl(g: Grid, soup: Color, rim: Color = BOWL): void {
  for (let y = 9; y <= 14; y++) {
    const half = y <= 10 ? 6.5 : 6.5 - (y - 10) * 0.9;
    for (let x = Math.round(8 - half); x < Math.round(8 + half); x++) g.set(x, y, rim);
  }
  g.recolor((_x, y) => y >= 12, BOWL_LO);
  g.recolor((x, y) => x <= 3 && y >= 10 && y <= 11, BOWL_HI);
  g.ellipse(8, 9.2, 6, 1.7, soup);
  g.ellipse(8.6, 9.6, 4.2, 1, darken(soup, 0.18));
  g.rect(6, 15, 4, 1, BOWL_LO);
}
function steam(g: Grid, xs: readonly number[] = [5, 9]): void {
  for (const x of xs) {
    g.set(x, 5, STEAM, 190);
    g.set(x + 1, 4, STEAM, 200);
    g.set(x + 1, 3, STEAM, 170);
    g.set(x, 2, STEAM, 130);
  }
}
/** 접시 위에 따로 그린 음식을 얹는다 (음식이 접시 색을 덮게) */
function onPlate(g: Grid, fn: (f: Grid) => void): void {
  plate(g);
  const f = new Grid(16, 16);
  fn(f);
  g.draw(f, 0, 0);
}
function fishBody(g: Grid, body: Color, char: boolean, salt = false): void {
  g.ellipse(8.5, 10, 5, 2, body);
  g.recolor((_x, y) => y >= 11, darken(body, 0.25));
  g.recolor((_x, y) => y <= 8, lighten(body, 0.3));
  for (const x of [3, 2]) g.vline(x, 9 - (3 - x), 11 + (3 - x), darken(body, 0.15));
  if (char)
    for (const x of [6, 9, 12]) {
      g.set(x, 9, 0x3a2418);
      g.set(x + 1, 10, 0x3a2418);
    }
  if (salt)
    for (const [x, y] of [
      [5, 9],
      [8, 8],
      [11, 9],
      [7, 10],
    ] as const)
      g.set(x, y, 0xffffff);
  g.set(12, 9, 0x101010);
  g.set(13, 12, 0xf4e050);
  g.set(14, 12, 0xe8c840); // 레몬
}
function riceBall(g: Grid, rice: Color, wrap: Color, dots?: Color): void {
  onPlate(g, (f) => {
    for (let y = 4; y <= 12; y++) {
      const half = (y - 3) * 0.75;
      for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) f.set(x, y, rice);
    }
    f.recolor((x, y) => x >= 9 && y >= 7, darken(rice, 0.1));
    f.recolor((x, y) => x <= 6 && y <= 8, lighten(rice, 0.4));
    f.rect(5, 10, 6, 3, wrap);
    f.hline(5, 10, 10, lighten(wrap, 0.25));
    if (dots)
      for (const [x, y] of [
        [7, 6],
        [9, 8],
        [6, 9],
        [8, 4],
      ] as const)
        f.set(x, y, dots);
  });
}
function skewer(g: Grid, pieces: readonly Color[]): void {
  onPlate(g, (f) => {
    for (let i = 0; i < 12; i++) f.set(2 + i, 12 - Math.floor(i * 0.6), 0xc8a070);
    pieces.forEach((c, i) => {
      const x = 3 + i * 3;
      const y = 9 - Math.floor(i * 1.8);
      f.rect(x, y, 3, 3, c);
      f.set(x, y, lighten(c, 0.35));
      f.set(x + 2, y + 2, darken(c, 0.3));
    });
  });
}
function riceBowl(g: Grid, rice: Color, top: Color, accent?: Color): void {
  bowl(g, rice);
  for (let y = 5; y <= 9; y++) {
    const half = 2 + (y - 5) * 1.1;
    for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) g.set(x, y, rice);
  }
  g.recolor((x, y) => y < 9 && x >= 9, darken(rice, 0.08));
  for (const [x, y] of [
    [6, 6],
    [9, 7],
    [7, 8],
    [10, 8],
    [5, 8],
  ] as const)
    g.set(x, y, top);
  if (accent)
    for (const [x, y] of [
      [8, 5],
      [11, 7],
      [4, 8],
    ] as const)
      g.set(x, y, accent);
}
function cup(g: Grid, tea: Color, hot = true): void {
  g.ellipse(8, 14, 6, 1.4, PLATE_IN);
  g.rect(4, 8, 8, 6, CUP);
  g.recolor((x) => x >= 10, CUP_LO);
  g.rect(12, 9, 2, 1, CUP);
  g.rect(13, 10, 1, 2, CUP_LO);
  g.rect(12, 12, 2, 1, CUP_LO);
  g.hline(4, 11, 8, tea);
  g.hline(5, 10, 9, darken(tea, 0.15));
  if (hot) steam(g, [6, 9]);
}
function pan(g: Grid, food: Color, sauce: Color): void {
  g.rect(1, 11, 4, 1, 0x5a4636); // 손잡이
  g.ellipse(9.5, 11, 6, 2.6, 0x2e2a2a);
  g.recolor((_x, y) => y >= 13, 0x1a1818);
  g.ellipse(9.5, 10.6, 4.8, 1.8, sauce);
  for (const [x, y] of [
    [7, 10],
    [10, 9],
    [12, 10],
    [9, 11],
    [11, 11],
  ] as const) {
    g.set(x, y, food);
    g.set(x + 1, y, darken(food, 0.2));
  }
}
function riceCake(g: Grid, c: Color, dot: Color = 0xf4ecc8): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [3, 9],
      [8, 9],
      [5.5, 6],
    ] as const)
      f.ellipse(x + 2.5, y + 1.5, 2.8, 2, c);
    f.recolor((x, y) => y <= 7 || (y === 9 && x < 8), lighten(c, 0.25));
    f.recolor((_x, y) => y >= 11, darken(c, 0.2));
    for (const [x, y] of [
      [4, 9],
      [9, 10],
      [7, 6],
    ] as const)
      f.set(x, y, dot);
  });
}
function sashimi(g: Grid): void {
  onPlate(g, (f) => {
    for (let i = 0; i < 4; i++) {
      const x = 3 + i * 2.4;
      f.ellipse(x + 1.5, 10 - i * 0.4, 1.8, 2.6, 0xf29a9a);
      f.set(Math.round(x + 1), Math.round(9 - i * 0.4), 0xfff0f0);
      f.set(Math.round(x + 2), Math.round(11 - i * 0.4), 0xd86a70);
    }
    f.ellipse(13, 11, 1.5, 1.2, 0x8ad05a);
    f.set(13, 10, 0xb8f08a);
    f.rect(2, 12, 2, 1, 0x5a9a4a);
  });
}
function fried(g: Grid, c: Color): void {
  onPlate(g, (f) => {
    f.rect(3, 8, 10, 4, 0xf4f0e0); // 종이
    for (const [x, y] of [
      [4, 8],
      [7, 7],
      [10, 8],
      [6, 10],
      [9, 10],
    ] as const) {
      f.ellipse(x + 1, y + 1, 1.9, 1.3, c);
      f.set(x, y, lighten(c, 0.4));
      f.set(x + 2, y + 1, darken(c, 0.25));
    }
  });
}
function mushrooms(g: Grid, cap: Color): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [4, 8],
      [8, 7],
      [11, 9],
    ] as const) {
      f.ellipse(x + 1, y + 1, 2.4, 1.6, cap);
      f.set(x, y, lighten(cap, 0.3));
      f.rect(x + 1, y + 2, 1, 2, 0xf0e4cc);
      f.set(x + 2, y + 1, 0x3a2418);
    }
  });
}
function stoneGrill(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(8, 10, 5.5, 2.6, 0x8a8a8a);
    f.recolor((_x, y) => y <= 9, 0xb8b8b4);
    f.recolor((_x, y) => y >= 12, 0x5a5a5a);
    for (const x of [5, 8, 11]) {
      f.set(x, 9, 0x2a2420);
      f.set(x + 1, 10, 0x2a2420);
    }
    f.set(3, 9, 0xff8a3a);
    f.set(13, 10, 0xffb060);
  });
}
function salad(g: Grid, base: Color, petals: Color, leaf: Color = 0x5aa04a): void {
  bowl(g, base);
  for (const [x, y] of [
    [5, 8],
    [8, 7],
    [11, 8],
    [7, 9],
    [10, 9],
  ] as const)
    g.set(x, y, petals);
  g.set(8, 6, lighten(petals, 0.3));
  g.set(9, 6, leaf);
}
function soup(g: Grid, broth: Color, bits: readonly (readonly [number, number, Color])[], hot = true): void {
  bowl(g, broth);
  for (const [x, y, c] of bits) g.set(x, y, c);
  if (hot) steam(g);
}
function noodles(g: Grid, broth: Color, noodle: Color, bits: readonly (readonly [number, number, Color])[]): void {
  bowl(g, broth);
  for (const y of [8, 9]) for (let x = 4; x <= 12; x += 2) g.set(x + (y & 1), y, noodle);
  g.hline(5, 11, 8, noodle);
  for (const [x, y, c] of bits) g.set(x, y, c);
  steam(g);
}
function fishBraise(g: Grid, body: Color, sauce: Color, extra?: Color): void {
  onPlate(g, (f) => {
    // 졸인 국물 웅덩이 위에 생선 한 마리 (윗면은 윤기, 아래는 국물에 잠긴 색)
    f.ellipse(8, 11.6, 6, 1.9, sauce);
    f.recolor((_x, y) => y >= 13, darken(sauce, 0.2));
    f.ellipse(8.5, 10, 4.6, 1.8, body);
    f.recolor((_x, y) => y <= 8, lighten(body, 0.35));
    f.recolor((_x, y) => y >= 11, mix(body, sauce, 0.55));
    for (const x of [3, 2]) f.vline(x, 9 - (3 - x), 11 + (3 - x), darken(body, 0.2));
    f.set(12, 9, 0x101010);
    f.set(7, 9, lighten(body, 0.6));
    if (extra) for (const [x, y] of [[9, 8], [5, 12], [12, 12]] as const) f.set(x, y, extra);
  });
  steam(g, [6, 10]);
}
function minnows(g: Grid, body: Color, sauce: Color): void {
  onPlate(g, (f) => {
    f.ellipse(8, 11.5, 5, 1.6, sauce);
    for (const [x, y] of [
      [4, 10],
      [7, 11],
      [10, 10],
      [6, 9],
    ] as const) {
      f.hline(x, x + 3, y, body);
      f.set(x + 3, y, 0x101010);
      f.set(x - 1, y - 1, darken(body, 0.2));
      f.set(x - 1, y + 1, darken(body, 0.2));
    }
  });
}
function pancake(g: Grid, c: Color, spots: Color): void {
  onPlate(g, (f) => {
    f.ellipse(8, 10.5, 5.6, 2.4, c);
    f.recolor((_x, y) => y <= 9, lighten(c, 0.2));
    f.recolor((_x, y) => y >= 12, darken(c, 0.2));
    for (const [x, y] of [
      [5, 10],
      [8, 9],
      [10, 11],
      [11, 9],
      [6, 12],
    ] as const)
      f.set(x, y, spots);
  });
}
function crackers(g: Grid, c: Color, dot: Color): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [5, 9.5],
      [10, 10],
      [7.5, 7.5],
    ] as const) {
      f.ellipse(x, y, 2.6, 1.7, c);
      f.set(Math.round(x) - 1, Math.round(y) - 1, lighten(c, 0.35));
      f.set(Math.round(x), Math.round(y), dot);
    }
    f.recolor((_x, y) => y >= 11, darken(c, 0.15));
  });
}
function candies(g: Grid, colors: readonly Color[]): void {
  onPlate(g, (f) => {
    colors.forEach((c, i) => {
      const [x, y] = (
        [
          [5, 10],
          [8, 8.5],
          [11, 10],
          [8, 11.5],
        ] as const
      )[i % 4];
      f.ellipse(x, y, 1.9, 1.5, c);
      f.set(Math.round(x) - 1, Math.round(y) - 1, 0xffffff);
      f.set(Math.round(x) + 1, Math.round(y), darken(c, 0.25));
    });
  });
}
function bun(g: Grid, c: Color, top: Color): void {
  onPlate(g, (f) => {
    f.ellipse(8, 9.5, 5, 3.4, c);
    f.recolor((_x, y) => y <= 8, lighten(c, 0.25));
    f.recolor((_x, y) => y >= 11, darken(c, 0.22));
    for (const [x, y] of [
      [6, 7],
      [9, 7],
      [8, 8],
    ] as const)
      f.set(x, y, top);
  });
}
function potRice(g: Grid, metal: Color, rice: Color, top: Color): void {
  g.ellipse(8, 14, 6.5, 1.4, PLATE_IN);
  g.rect(3, 8, 10, 6, metal);
  g.recolor((x) => x >= 10, darken(metal, 0.25));
  g.recolor((x) => x <= 4, lighten(metal, 0.25));
  g.rect(1, 9, 2, 1, darken(metal, 0.3));
  g.rect(13, 9, 2, 1, darken(metal, 0.3));
  g.ellipse(8, 7.6, 4.6, 1.5, rice);
  for (const [x, y] of [
    [6, 7],
    [9, 8],
    [8, 6],
  ] as const)
    g.set(x, y, top);
  steam(g, [6, 10]);
}
function jelly(g: Grid, colors: readonly Color[]): void {
  onPlate(g, (f) => {
    f.rect(4, 6, 8, 6, colors[0]);
    for (let i = 1; i < colors.length; i++) f.rect(4, 6 + i * 2, 8, 2, colors[i]);
    f.vline(4, 6, 11, 0xffffff);
    f.set(5, 6, 0xffffff);
    f.recolor((x) => x >= 11, darken(colors[colors.length - 1], 0.2));
  });
}
function bingsu(g: Grid, top: Color, syrup: Color): void {
  bowl(g, 0xf4f8ff);
  for (let y = 3; y <= 9; y++) {
    const half = 1 + (y - 3) * 0.9;
    for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) g.set(x, y, 0xf4f8ff);
  }
  g.recolor((x, y) => y < 9 && x >= 9, 0xd8e4f4);
  for (const [x, y] of [
    [7, 5],
    [9, 7],
    [6, 8],
  ] as const)
    g.set(x, y, syrup);
  g.set(8, 3, top);
  g.set(7, 4, top);
}
function porridge(g: Grid, c: Color, bits: readonly (readonly [number, number, Color])[]): void {
  bowl(g, c);
  g.ellipse(8, 8.6, 4, 1.2, lighten(c, 0.15));
  for (const [x, y, k] of bits) g.set(x, y, k);
  steam(g);
}
function mugRamen(g: Grid): void {
  cup(g, 0xe0a050, true);
  for (let x = 5; x <= 10; x += 2) g.set(x, 8, 0xf4e0a0);
  g.set(6, 7, 0x3a2a24);
  g.set(9, 7, 0x6ab04a);
}
function scallops(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(8, 10.5, 5.6, 2.6, 0xd8b890); // 껍데기
    f.recolor((_x, y) => y >= 12, 0xa88a62);
    for (const [x, y] of [
      [6, 9.5],
      [10, 10],
    ] as const) {
      f.ellipse(x, y, 1.8, 1.3, 0xfaf0e0);
      f.set(Math.round(x), Math.round(y), 0xc88a4a);
    }
    f.set(8, 11, 0x5aa04a);
  });
}
function rainbowFish(g: Grid): void {
  onPlate(g, (f) => {
    fishBody(f, 0x8aa8c8, true);
    f.hline(5, 11, 10, 0xe86aa0);
    f.hline(6, 10, 9, 0xf0c050);
  });
}

type Draw = (g: Grid) => void;

/** 레시피 id → 그림 (1차 55개). 없는 id는 기본 사발 */
const DISH: Readonly<Record<string, Draw>> = {
  // ── 기본 40 ──
  r_chubfry: (g) => fried(g, 0xe0a848),
  r_crucianstew: (g) => fishBraise(g, 0xa89a78, 0xb0602e, 0x6ab04a),
  r_minnowbraise: (g) => minnows(g, 0xb8a888, 0x8a4a22),
  r_mackgrill: (g) => {
    onPlate(g, (f) => fishBody(f, 0x4a7ab8, true));
    steam(g, [6, 10]);
  },
  r_horsemacksalt: (g) => onPlate(g, (f) => fishBody(f, 0x8aa0b8, true, true)),
  r_halfbeakparae: (g) => salad(g, 0x4a8a3a, 0xd8e0e8, 0x2a5a22),
  r_mangdungstew: (g) =>
    soup(g, 0xd84a2a, [
      [6, 8, 0xf0e0c0],
      [10, 9, 0x5aa04a],
      [8, 9, 0x8a6a4a],
    ]),
  r_willowsoup: (g) =>
    soup(g, 0xe8e0c0, [
      [6, 8, 0x6ab04a],
      [10, 9, 0xc8b8a0],
      [8, 9, 0x6ab04a],
    ]),
  r_loachsoup: (g) =>
    soup(g, 0xb89a6a, [
      [7, 8, 0x5aa04a],
      [10, 9, 0x8a6a4a],
    ]),
  r_ssukcake: (g) => riceCake(g, 0x7aaa5a),
  r_naengisoup: (g) =>
    soup(g, 0x9ab86a, [
      [6, 8, 0x3a6a2a],
      [10, 9, 0x2a5a22],
      [8, 8, 0xd8e0b0],
    ]),
  r_dandeliontea: (g) => cup(g, 0xe8b840),
  r_plantainsalad: (g) => salad(g, 0x6aa04a, 0xffffff, 0x3a7a2a),
  r_shiitakegrill: (g) => mushrooms(g, 0x8a5a3a),
  r_oysterfire: (g) => pan(g, 0xd8c8a8, 0xc8402a),
  r_woodearsalad: (g) => salad(g, 0x4a3a3a, 0x8a8078, 0x6ab04a),
  r_enokiskewer: (g) => skewer(g, [0xf0e8d0, 0xd8b070, 0xf0e8d0]),
  r_totrice: (g) => riceBowl(g, 0xf8f6ee, 0x2a3a28, 0xe0c0a0),
  r_paraepancake: (g) => pancake(g, 0xd8c070, 0x3a7a3a),
  r_hamchoball: (g) => riceBall(g, 0xf2f6e4, 0x2a3a2a, 0x7ab84a),
  r_clamnoodle: (g) =>
    noodles(g, 0xe8dcc0, 0xfaf2d8, [
      [6, 7, 0xd8a878],
      [10, 7, 0xd8a878],
      [9, 9, 0x6ab04a],
    ]),
  r_whelksalad: (g) => salad(g, 0xd85a3a, 0xe8c890, 0x5aa04a),
  r_crabfry: (g) => fried(g, 0xe06a3a),
  r_hopperfry: (g) => pan(g, 0xa8c050, 0xc0782e),
  r_honeytteok: (g) => riceCake(g, 0xe8b850, 0xfff0a0),
  r_fireflyball: (g) => riceBall(g, 0xf8f6ee, 0x2a3a2a, 0xd8ff6a),
  r_cricketcracker: (g) => crackers(g, 0xc89850, 0x6a8a3a),
  r_cicadabingsu: (g) => bingsu(g, 0x7ac85a, 0xc8e0ff),
  r_mothtea: (g) => cup(g, 0x8aa05a),
  r_pebblecandy: (g) => candies(g, [0xff7ab0, 0x7ad8ff, 0xffe06a, 0x9aff8a]),
  r_skipcookie: (g) => crackers(g, 0xa8b880, 0x5a7a3a),
  r_chadolgrill: (g) => stoneGrill(g),
  r_mongdolbread: (g) => bun(g, 0xd8a868, 0xb8b0a0),
  r_copperrice: (g) => potRice(g, 0xc87a4a, 0xf8f6ee, 0xd8a060),
  r_cointteok: (g) => riceCake(g, 0xe8d8b0, 0xe8b830),
  r_marblejelly: (g) => jelly(g, [0x8ad8ff, 0xff9ad0, 0xb8ff9a]),
  r_clipnoodle: (g) =>
    noodles(g, 0xd8c8a8, 0xf0e8d0, [
      [6, 7, 0x9a8a80],
      [10, 7, 0xb86a3a],
      [8, 9, 0x6ab04a],
    ]),
  r_mugramen: (g) => mugRamen(g),
  r_socksoup: (g) =>
    soup(g, 0x9ab05a, [
      [6, 8, 0x6a8040],
      [10, 9, 0xe8e0d0],
      [8, 8, 0x6a8040],
    ]),
  r_shoestew: (g) => fishBraise(g, 0x5a4a44, 0xb0602e, 0x6ab04a),
  // ── 고급 10 ──
  r_bollakgrill: (g) => onPlate(g, (f) => fishBody(f, 0xa06a4a, true)),
  r_deodeokgrill: (g) => skewer(g, [0xb07a40, 0xd89a50, 0xb07a40]),
  r_omijapunch: (g) => salad(g, 0xf0a0b8, 0xd83a5a, 0xf8f0c0),
  r_pineporridge: (g) =>
    porridge(g, 0xf0e6d0, [
      [6, 8, 0x8a5a3a],
      [9, 7, 0xe8d8a8],
      [10, 9, 0x8a5a3a],
    ]),
  r_kudzujuice: (g) => cup(g, 0x6a4a2a, false),
  r_miyeoksoup: (g) =>
    soup(g, 0x5a7a3a, [
      [6, 8, 0x2a4a22],
      [10, 9, 0xf0e8e0],
      [8, 9, 0x2a4a22],
    ]),
  r_inkrice: (g) => riceBowl(g, 0x2a2630, 0x5a5468, 0xf0e8e0),
  r_flounderbowl: (g) => riceBowl(g, 0xf8f6ee, 0xf29a9a, 0x6ab04a),
  r_smeltfry: (g) => fried(g, 0xf0d8a0),
  r_lunchbibim: (g) => riceBowl(g, 0xf8f6ee, 0xd84a2a, 0x6ab04a),
  // ── 희귀 5 ──
  r_songigrill: (g) => mushrooms(g, 0xb08050),
  r_rainbowgrill: (g) => rainbowFish(g),
  r_redbreamsashimi: (g) => sashimi(g),
  r_penshellgrill: (g) => scallops(g),
  r_wispskewer: (g) => skewer(g, [0x6ac8ff, 0xb8ecff, 0x6ac8ff]),
};

function mysteryPorridge(g: Grid): void {
  bowl(g, 0x7a8a4a);
  for (const [x, y, c] of [
    [6, 8, 0x5a6a32],
    [9, 9, 0xa8b870],
    [10, 8, 0x4a3a2a],
    [7, 9, 0xa8b870],
  ] as const)
    g.set(x, y, c);
  // 뽀글 거품
  g.set(8, 7, 0xb8c880);
  g.set(5, 6, 0x9aa868, 200);
  g.set(11, 5, 0x9aa868, 180);
}

/** 그을린 그림 (탄 요리): 음식은 숯빛, 그릇은 조금만, 김은 지우고 불씨 두 점 + 회색 연기 */
function burnt(src: Grid): Grid {
  const g = new Grid(16, 16);
  for (let i = 0; i < src.px.length; i++) {
    const v = src.px[i];
    if ((v & 255) === 0) continue;
    const c = v >>> 8;
    if (c === STEAM) continue;
    const r = (c >> 16) & 255;
    const gg = (c >> 8) & 255;
    const b = c & 255;
    const lum = (r * 0.3 + gg * 0.59 + b * 0.11) / 255;
    const nc = VESSEL.has(c) ? mix(c, 0x8a8278, 0.35) : lum > 0.55 ? 0x4a3c34 : lum > 0.35 ? 0x2e2622 : 0x1a1614;
    g.px[i] = Grid.rgba(nc, 255);
  }
  for (const [x, y] of [
    [6, 10],
    [10, 9],
  ] as const)
    if (g.filled(x, y)) g.set(x, y, 0xe0602a);
  for (const [x, y, a] of [
    [5, 4, 220],
    [6, 3, 200],
    [5, 2, 160],
    [6, 1, 120],
    [10, 5, 220],
    [11, 4, 190],
    [10, 3, 150],
    [11, 2, 110],
  ] as const)
    g.set(x, y, 0x6a6660, a);
  return g;
}

/** 요리 칸 id(r_… · x_… · x_mystery) → 16×16 그림 (테 포함) */
export function foodIconGrid(foodId: string): Grid {
  const g = new Grid(16, 16);
  if (foodId === "x_mystery") {
    mysteryPorridge(g);
    g.outline(OUT);
    return g;
  }
  const burntOf = foodId.startsWith("x_");
  const recipe = burntOf ? `r${foodId.slice(1)}` : foodId;
  (DISH[recipe] ?? ((x: Grid) => soup(x, 0xc8a878, [])))(g);
  const out = burntOf ? burnt(g) : g;
  out.outline(OUT);
  return out;
}

/** 그림이 정해진 레시피 id (시험: 1차 레시피가 모두 제 그림을 갖는지) */
export const FOOD_ART_IDS: readonly string[] = Object.keys(DISH);

const urlCache = new Map<string, string>();
/** 화면용 dataURL (정수 배율, 한 번 만들면 기억) */
export function foodIconUrl(foodId: string, scale = 2): string {
  const k = Math.max(1, Math.round(scale));
  const key = `${foodId}|${k}`;
  const hit = urlCache.get(key);
  if (hit !== undefined) return hit;
  try {
    const src = foodIconGrid(foodId).toCanvas();
    const out = document.createElement("canvas");
    out.width = 16 * k;
    out.height = 16 * k;
    const ctx = out.getContext("2d");
    if (!ctx) return "";
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, out.width, out.height);
    const url = out.toDataURL("image/png");
    urlCache.set(key, url);
    return url;
  } catch {
    return "";
  }
}

// ── 요리 중 냄비 (32×30, 3장: 뚜껑 들썩·거품·김) ──
export const POT_W = 32;
export const POT_H = 30;
export const POT_FRAMES = 3;
export function potGrid(f: number): Grid {
  const g = new Grid(POT_W, POT_H);
  const IRON = 0x4a4440;
  const IRON_HI = 0x6e6660;
  const IRON_LO = 0x2c2826;
  const flames = [9, 13, 17, 21];
  flames.forEach((x, i) => {
    const h = 3 + ((f + i) % 3);
    for (let y = 0; y < h; y++) {
      g.set(x + 1, 28 - y, y < h - 1 ? 0xff9a3a : 0xffd27a);
      if (y < h - 2) {
        g.set(x, 28 - y, 0xe0502a);
        g.set(x + 2, 28 - y, 0xe0502a);
      }
    }
  });
  g.rect(6, 28, 20, 2, 0x3a2a20);
  g.hline(7, 24, 28, 0x5a4030);
  for (let y = 13; y <= 24; y++) {
    const half = y < 22 ? 10 : 10 - (y - 21);
    for (let x = 16 - half; x < 16 + half; x++) g.set(x, y, IRON);
  }
  g.recolor((x, y) => y >= 13 && x <= 9, IRON_HI);
  g.recolor((x, y) => y >= 21 && x >= 18, IRON_LO);
  g.rect(3, 15, 3, 2, IRON_LO);
  g.rect(26, 15, 3, 2, IRON_LO);
  g.ellipse(16, 13, 10, 2, 0xd8a050);
  const bubbles = [
    [
      [10, 12],
      [19, 13],
    ],
    [
      [13, 13],
      [22, 12],
      [16, 12],
    ],
    [
      [11, 13],
      [18, 12],
      [21, 13],
    ],
  ][f % 3];
  for (const [x, y] of bubbles) {
    g.set(x, y - 1, 0xffe0a0);
    g.set(x, y, 0xfff0d0);
  }
  const lift = [0, 2, 1][f % 3];
  const tilt = [0, 1, -1][f % 3];
  for (let x = 6; x <= 26; x++) {
    const y = 11 - lift + (x < 16 ? 0 : tilt > 0 ? 1 : 0) + (x >= 16 ? 0 : tilt < 0 ? 1 : 0);
    g.set(x, y, 0x5a5450);
    g.set(x, y - 1, x < 14 ? 0x7a726c : 0x5a5450);
  }
  g.rect(15, 8 - lift, 3, 2, 0x2c2826);
  const puffs = [
    [
      [9, 4],
      [22, 2],
    ],
    [
      [11, 2],
      [20, 4],
      [15, 1],
    ],
    [
      [8, 2],
      [17, 3],
      [23, 1],
    ],
  ][f % 3];
  for (const [x, y] of puffs) {
    g.set(x, y, 0xf0f0f4, 220);
    g.set(x + 1, y, 0xf0f0f4, 180);
    g.set(x, y + 1, 0xf0f0f4, 160);
    g.set(x - 1, y + 1, 0xf0f0f4, 120);
  }
  g.outline(OUT);
  return g;
}

/** 냄비 그림 dataURL (정수 배율) */
export function potUrl(f: number, scale = 3): string {
  const key = `pot${f % POT_FRAMES}|${scale}`;
  const hit = urlCache.get(key);
  if (hit !== undefined) return hit;
  try {
    const src = potGrid(f).toCanvas();
    const out = document.createElement("canvas");
    out.width = POT_W * scale;
    out.height = POT_H * scale;
    const ctx = out.getContext("2d");
    if (!ctx) return "";
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, out.width, out.height);
    const url = out.toDataURL("image/png");
    urlCache.set(key, url);
    return url;
  } catch {
    return "";
  }
}

const tintCache = new Map<string, number>();
/** 요리 대표 색 (그릇·테·김을 뺀 가장 많은 색 — 레시피 북 이름 앞 점) */
export function foodTint(foodId: string): number {
  const hit = tintCache.get(foodId);
  if (hit !== undefined) return hit;
  const g = foodIconGrid(foodId);
  const n = new Map<number, number>();
  for (const v of g.px) {
    if ((v & 255) < 200) continue;
    const c = v >>> 8;
    if (c === OUT || c === STEAM || VESSEL.has(c) || c === 0xf4f0e0) continue;
    n.set(c, (n.get(c) ?? 0) + 1);
  }
  let best = 0xc8a878;
  let bn = 0;
  for (const [c, k] of n) if (k > bn) [best, bn] = [c, k];
  tintCache.set(foodId, best);
  return best;
}

/** 모르는 레시피 실루엣 (그림 모양 그대로 어두운 한 색) */
export function foodSilhouetteUrl(foodId: string, scale = 2): string {
  const key = `sil:${foodId}|${scale}`;
  const hit = urlCache.get(key);
  if (hit !== undefined) return hit;
  try {
    const src = foodIconGrid(foodId);
    const g = new Grid(16, 16);
    // 김(과 김 둘레 테)은 빼고 그릇·음식 모양만 — 테 픽셀은 김이 아닌 칠한 칸과 맞닿을 때만 남긴다
    const solid = (x: number, y: number) => {
      const v = src.get(x, y);
      if ((v & 255) === 0) return false;
      const c = v >>> 8;
      return c !== STEAM && c !== OUT;
    };
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const v = src.get(x, y);
        if ((v & 255) === 0 || v >>> 8 === STEAM) continue;
        if (v >>> 8 === OUT && !(solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) continue;
        g.set(x, y, 0x141210);
      }
    const c = g.toCanvas();
    const out = document.createElement("canvas");
    out.width = 16 * scale;
    out.height = 16 * scale;
    const ctx = out.getContext("2d");
    if (!ctx) return "";
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, 0, 0, out.width, out.height);
    const url = out.toDataURL("image/png");
    urlCache.set(key, url);
    return url;
  } catch {
    return "";
  }
}
