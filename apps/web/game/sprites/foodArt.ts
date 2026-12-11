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
// 12/3 2차: 뚝배기·양은냄비·금테·쟁반·도시락 (그릇 칸 — 탄 요리도 조금만 그을리고, 대표 색에서 뺀다)
const POT = 0x6a4430;
const POT_HI = 0x8a5e40;
const POT_LO = 0x45291c;
const NAMBI = 0xe0b850;
const NAMBI_HI = 0xf8e090;
const NAMBI_LO = 0xb08a30;
const GOLD = 0xe8b830;
const GOLD_LO = 0xb08420;
const GOLD_HI = 0xfff0a0;
const WOOD: readonly [Color, Color, Color] = [0xb8844c, 0xd8a868, 0x8a5e34];
const TRAYS: readonly Color[] = [
  ...WOOD,
  ...[0x8a8a92, 0xa8a8b0, 0x5a5a62], // 회사 쟁반
  ...[0xf0b8d0, 0xf8d8e8, 0xc888a8], // 디저트 쟁반
  ...[0xa8282a, 0xc84a3a, 0x7a1a1c], // 용궁 옻칠 쟁반
  ...[0x3a3634, 0x6a6460, 0x26222a], // 석쇠
];
const BOXES: readonly Color[] = [0x4a7a4a, 0x3a6ab0].flatMap((c) => [c, lighten(c, 0.3), darken(c, 0.3)]);
/** 탄 요리로 바꿀 때 그릇 색은 조금만 그을린다 */
const VESSEL = new Set<Color>([
  PLATE, PLATE_IN, PLATE_LO, BOWL, BOWL_LO, BOWL_HI, CUP, CUP_LO,
  POT, POT_HI, POT_LO, NAMBI, NAMBI_HI, NAMBI_LO, GOLD, GOLD_LO, ...TRAYS, ...BOXES,
]);
/** 금테를 두를 수 있는 그릇 색 (금색 자신은 빼고) */
const RIMMABLE = new Set<Color>([PLATE, PLATE_IN, PLATE_LO, BOWL, BOWL_LO, BOWL_HI, POT, POT_HI, POT_LO, ...TRAYS]);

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

// ── 12/3 2차 (레시피 45개 · 코스 10개 · 탄 코스) ──

/** 뚝배기 (흙빛 둥근 그릇 — 매운탕·국밥·백숙) */
function ttuk(g: Grid, broth: Color, hot = true): void {
  for (let y = 8; y <= 14; y++) {
    const half = y === 8 ? 6 : y <= 11 ? 6.6 : 6.6 - (y - 11) * 1.1;
    for (let x = Math.round(8 - half); x < Math.round(8 + half); x++) g.set(x, y, POT);
  }
  g.recolor((_x, y) => y >= 12, POT_LO);
  g.recolor((x, y) => x <= 3 && y >= 9 && y <= 11, POT_HI);
  g.ellipse(8, 8.4, 5.4, 1.4, broth);
  g.ellipse(8.6, 8.8, 3.6, 0.8, darken(broth, 0.15));
  if (hot) steam(g);
}
function ttukWith(g: Grid, broth: Color, bits: readonly (readonly [number, number, Color])[]): void {
  ttuk(g, broth);
  for (const [x, y, c] of bits) g.set(x, y, c);
}
/** 양은냄비 (노란 냄비 + 양 손잡이, 찌그러진 자국) */
function nambi(g: Grid, broth: Color): void {
  g.rect(3, 9, 10, 5, NAMBI);
  g.recolor((x) => x >= 10, NAMBI_LO);
  g.recolor((x) => x <= 4, NAMBI_HI);
  g.rect(1, 9, 2, 1, NAMBI_LO);
  g.rect(13, 9, 2, 1, NAMBI_LO);
  g.ellipse(8, 8.8, 5, 1.3, broth);
  g.set(7, 11, NAMBI_LO);
  g.set(8, 12, NAMBI_LO);
  steam(g);
}
/** 그릇 바깥 테를 금빛으로 (전설 요리) */
function goldRim(g: Grid): void {
  const edge: number[] = [];
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      if (!g.filled(x, y) || !RIMMABLE.has(g.get(x, y) >>> 8)) continue;
      if (!g.filled(x - 1, y) || !g.filled(x + 1, y) || !g.filled(x, y + 1) || !g.filled(x, y - 1)) edge.push(x, y);
    }
  for (let i = 0; i < edge.length; i += 2) g.set(edge[i], edge[i + 1], edge[i + 1] >= 13 ? GOLD_LO : GOLD);
}
/** 반짝이 (테 밖, 전설 요리만 — 빈 칸에만 찍는다) */
function sparkle(g: Grid): void {
  for (const [cx, cy] of [
    [2, 3],
    [13, 2],
  ] as const) {
    const pts = [
      [cx, cy, 0xffffff],
      [cx - 1, cy, GOLD_HI],
      [cx + 1, cy, GOLD_HI],
      [cx, cy - 1, GOLD_HI],
      [cx, cy + 1, GOLD_HI],
    ] as const;
    if (pts.every(([x, y]) => !g.filled(x, y))) for (const [x, y, c] of pts) g.set(x, y, c);
  }
  if (!g.filled(14, 7)) g.set(14, 7, GOLD_HI, 220);
}
function cubes(g: Grid, c: Color, bits: readonly (readonly [number, number, Color])[]): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [3, 9],
      [6, 10],
      [9, 9],
      [5, 7],
      [8, 7],
      [11, 10],
    ] as const) {
      f.rect(x, y, 3, 3, c);
      f.hline(x, x + 2, y, lighten(c, 0.45));
      f.vline(x + 2, y + 1, y + 2, darken(c, 0.18));
    }
    for (const [x, y, k] of bits) f.set(x, y, k);
  });
}
function ssam(g: Grid): void {
  onPlate(g, (f) => {
    // 펼친 곰취 잎 + 우럭 한 점
    f.ellipse(5.5, 10, 4, 2.5, 0x4a9a3a);
    f.recolor((x, y) => y >= 11 && x <= 9, 0x2e6e2a);
    f.hline(2, 8, 10, 0x7ac85a);
    f.ellipse(5.5, 8.8, 2, 1.2, 0xf4e8e0);
    f.set(5, 8, 0xffffff);
    f.set(6, 9, 0xe8b8b0);
    // 싸 놓은 쌈 하나
    f.ellipse(11.5, 9.5, 2.8, 2.6, 0x3a8a34);
    f.recolor((x) => x >= 13, 0x2a6a26);
    f.vline(11, 8, 11, 0x2a6a26);
    f.set(10, 8, 0x7ac85a);
    f.set(13, 12, 0xffffff);
    f.set(3, 12, 0xffffff);
  });
}
function eelSlabs(g: Grid, glaze: Color): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [2, 8],
      [6, 7],
      [10, 8],
    ] as const) {
      f.rect(x, y, 4, 4, glaze);
      f.hline(x, x + 3, y, lighten(glaze, 0.3));
      f.vline(x + 3, y + 1, y + 3, darken(glaze, 0.3));
      f.set(x, y + 3, darken(glaze, 0.45));
      f.set(x + 1, y + 2, darken(glaze, 0.45));
      f.set(x + 2, y + 1, darken(glaze, 0.45));
    }
    // 산마늘 잎
    f.hline(3, 7, 12, 0x5ab04a);
    f.hline(9, 12, 12, 0x3a8a34);
  });
}
function octopusSlices(g: Grid): void {
  onPlate(g, (f) => {
    // 동그랗게 썬 다리 3점 (보라 껍질 + 흰 속) + 말린 다리 끝 하나
    for (const [x, y] of [
      [4, 10.5],
      [8, 9.5],
      [12, 10.5],
    ] as const) {
      f.ellipse(x, y, 1.9, 1.6, 0x8a2e50);
      f.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, 0xf4e4e8);
      f.set(Math.round(x), Math.round(y), 0xe0c8d0);
    }
    // 초장 + 파래
    f.ellipse(11.5, 7.4, 1.6, 1.1, 0xd8402a);
    f.set(11, 7, 0xf07a5a);
    f.hline(3, 5, 8, 0x5a9a4a);
  });
}
function razorClams(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [3, 7],
      [2, 10],
    ] as const) {
      f.rect(x, y, 9, 2, 0x9a8a5a);
      f.hline(x, x + 8, y, 0xc8b880);
      f.set(x + 3, y + 1, 0x3a2418);
      f.set(x + 6, y, 0x3a2418);
      f.rect(x + 9, y, 2, 2, 0xf0b890); // 삐져나온 살
      f.set(x + 10, y + 1, 0xd88a5a);
    }
    f.hline(4, 8, 12, 0x6ab04a);
  });
}
function crabJang(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(8, 11, 6, 2.2, 0x4a2a16); // 간장
    f.recolor((_x, y) => y >= 12, 0x341c0e);
    // 다리
    for (const x of [4, 6, 9]) {
      f.set(x, 11, 0xa83a1e);
      f.set(x - 1, 12, 0xa83a1e);
    }
    f.ellipse(7, 9.2, 3, 1.8, 0xd8502a);
    f.recolor((_x, y) => y <= 8, 0xf07a4a);
    f.set(6, 9, 0x101010);
    f.set(8, 9, 0x101010);
    // 농게의 큰 집게 하나
    f.rect(10, 6, 3, 3, 0xf0904a);
    f.set(12, 6, 0xffd0a0);
    f.set(11, 9, 0xd8502a);
    f.set(13, 10, 0xe02a2a);
    f.set(3, 10, 0x5aa04a);
  });
}
function friedFish(g: Grid, c: Color): void {
  onPlate(g, (f) => {
    f.rect(3, 9, 10, 3, 0xf4f0e0); // 종이
    // 통째 튀긴 은어 두 마리 (꼬리 V + 눈)
    for (const [x, y] of [
      [4, 7],
      [5, 10],
    ] as const) {
      f.hline(x + 1, x + 7, y, c);
      f.hline(x + 2, x + 6, y + 1, darken(c, 0.2));
      f.hline(x + 2, x + 5, y - 1, lighten(c, 0.3));
      f.set(x, y - 1, darken(c, 0.3));
      f.set(x, y + 1, darken(c, 0.3));
      f.set(x + 6, y, 0x101010);
    }
    f.set(12, 12, 0x5a9a3a);
    f.set(13, 11, 0x3a7a2a);
  });
}
function gimbap(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [4.5, 10],
      [8.5, 10.5],
      [6.5, 7.6],
    ] as const) {
      f.ellipse(x, y, 2.3, 2, 0x2a3a2e);
      f.ellipse(x, y, 1.6, 1.3, 0xf8f6ee);
      f.set(Math.round(x) - 1, Math.round(y) - 1, 0xf0d040);
      f.set(Math.round(x), Math.round(y) - 1, 0xe87a3a);
      f.set(Math.round(x) - 1, Math.round(y), 0x5aa04a);
    }
    // 명함 한 장
    f.rect(11, 7, 3, 5, 0xffffff);
    f.vline(12, 8, 9, 0x3a5ad8);
    f.set(12, 10, 0xa0a8b8);
  });
}
function tteokbokki(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(7.5, 10.5, 5.5, 2.4, 0xd8341e);
    f.recolor((_x, y) => y >= 12, 0xa8240e);
    for (const [x, y] of [
      [3, 10],
      [6, 9],
      [8, 11],
      [5, 12],
      [9, 9],
    ] as const) {
      f.hline(x, x + 2, y, 0xf4c8b0);
      f.set(x + 2, y, 0xe8907a);
    }
    // USB
    f.rect(11, 6, 2, 4, 0x3a6ad8);
    f.rect(11, 10, 2, 2, 0xc8ccd4);
    f.set(11, 6, 0x7aa0f0);
  });
}
function cassettes(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [2, 9],
      [7, 7],
    ] as const) {
      f.rect(x, y, 7, 4, 0xc8904a);
      f.hline(x, x + 6, y, 0xe0b070);
      f.rect(x + 1, y + 1, 5, 2, 0xf0dcb0);
      f.set(x + 2, y + 2, 0x5a3a1e);
      f.set(x + 4, y + 2, 0x5a3a1e);
      f.hline(x, x + 6, y + 3, 0x9a6a30);
    }
  });
}
function hwajeon(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y, p] of [
      [4.5, 10, 0xf08ab0],
      [11, 10.2, 0xb08ae0],
    ] as const) {
      f.ellipse(x, y, 2.6, 1.7, 0xf6eee0);
      f.set(Math.round(x), Math.round(y) - 1, p);
      f.set(Math.round(x) - 1, Math.round(y), p);
      f.set(Math.round(x) + 1, Math.round(y), p);
      f.set(Math.round(x), Math.round(y), 0xf8d040);
    }
    // 가운데 화전 위 호랑나비 (노란 날개 · 검은 날개 끝 · 파란 점)
    f.ellipse(8, 9, 3.2, 1.8, 0xf6eee0);
    for (const s of [-1, 1]) {
      f.set(8 + s * 1, 6, 0xf8d040);
      f.set(8 + s * 2, 6, 0xf8d040);
      f.set(8 + s * 3, 6, 0x2a2420);
      f.set(8 + s * 1, 7, 0xf8d040);
      f.set(8 + s * 2, 7, 0xf8d040);
      f.set(8 + s * 2, 5, 0x2a2420);
      f.set(8 + s * 1, 8, 0x3a6ad8);
      f.set(8 + s * 2, 8, 0x2a2420);
    }
    f.vline(8, 5, 8, 0x3a2a20);
  });
}
function popsicle(g: Grid, ice: Color): void {
  g.ellipse(8, 14, 4.5, 1.2, PLATE_IN);
  g.rect(7, 11, 2, 4, 0xd8b080);
  g.set(8, 14, 0xb08a58);
  g.rect(5, 2, 6, 10, ice);
  g.recolor((x, y) => x >= 9 && y >= 2, darken(ice, 0.18));
  g.vline(5, 3, 9, 0xffffff);
  g.set(6, 3, 0xffffff);
  for (const [x, y] of [
    [7, 5],
    [8, 6],
    [6, 8],
    [9, 9],
  ] as const)
    g.set(x, y, lighten(ice, 0.6));
  g.hline(6, 8, 7, darken(ice, 0.08));
}
function lollipop(g: Grid): void {
  g.vline(8, 9, 14, 0xf0e8e0);
  g.vline(9, 10, 14, 0xc8bcb0);
  // 다이아 사탕 (위 넓고 아래 뾰족)
  g.hline(6, 10, 2, 0xd8f8ff);
  g.hline(5, 11, 3, 0xb8ecff);
  g.hline(4, 12, 4, 0x9ad8f0);
  for (let y = 5; y <= 9; y++) g.hline(4 + (y - 4), 12 - (y - 4), y, 0x7ac0e0);
  g.recolor((x, y) => y >= 5 && x >= 9, 0x4a98c8);
  g.set(6, 3, 0xffffff);
  g.set(5, 4, 0xffffff);
  // 사직서 봉투
  g.rect(10, 11, 5, 3, 0xffffff);
  g.set(11, 12, 0xc8c0b8);
  g.set(12, 13, 0xc8c0b8);
  g.set(13, 12, 0xc8c0b8);
}
function gemJelly(g: Grid, c: Color): void {
  onPlate(g, (f) => {
    const rows: readonly (readonly [number, number])[] = [
      [6, 9],
      [5, 10],
      [4, 11],
      [4, 11],
      [4, 11],
      [5, 10],
      [6, 9],
    ];
    rows.forEach(([a, b], i) => f.hline(a, b, 5 + i, c));
    f.recolor((_x, y) => y <= 6, lighten(c, 0.35));
    f.recolor((x, y) => x >= 9 && y >= 8, darken(c, 0.25));
    f.vline(5, 7, 9, lighten(c, 0.55));
    f.set(6, 5, 0xffffff);
    f.set(7, 8, lighten(c, 0.2));
  });
}
function cake(g: Grid, top: readonly Color[], berry: Color): void {
  onPlate(g, (f) => {
    f.rect(3, 8, 10, 4, 0xfaf0e4);
    f.recolor((x) => x >= 11, 0xe8d8c4);
    f.hline(3, 12, 10, 0xf0a8c0);
    f.ellipse(8, 7.8, 5, 1.6, top[0]);
    for (const [i, [x, y]] of (
      [
        [5, 7],
        [8, 7],
        [10, 8],
        [7, 8],
        [11, 7],
      ] as const
    ).entries())
      f.set(x, y, top[i % top.length]);
    f.set(6, 6, berry);
    f.set(9, 6, berry);
    f.set(4, 7, 0xffffff);
  });
}
function fossilSoup(g: Grid): void {
  bowl(g, 0x9a6a3a);
  // 국물 밖으로 비죽 나온 뼈
  for (let i = 0; i < 7; i++) g.set(4 + i, 8 - Math.floor(i * 0.6), 0xf0e8d8);
  for (let i = 0; i < 7; i++) g.set(4 + i, 9 - Math.floor(i * 0.6), 0xd8ccb4);
  g.rect(10, 3, 2, 2, 0xf0e8d8);
  g.rect(11, 4, 2, 2, 0xd8ccb4);
  g.set(12, 8, 0x5aa04a);
  g.set(6, 9, 0xc8a060);
}
function eelBox(g: Grid): void {
  // 옻칠 찬합 (윗면 밥 + 장어, 앞면 붉은 칠)
  g.rect(2, 7, 12, 3, 0x2a1414);
  g.rect(3, 7, 10, 2, 0xf8f6ee);
  g.rect(2, 10, 12, 4, 0xa82a2a);
  g.recolor((x, y) => y >= 10 && x >= 11, 0x7a1a1a);
  g.hline(2, 13, 10, 0xc84a3a);
  for (const x of [3, 8]) {
    g.rect(x, 6, 5, 2, 0x9a4a1e);
    g.hline(x, x + 4, 6, 0xc8783a);
    g.set(x + 1, 7, 0x6a2e12);
    g.set(x + 3, 7, 0x6a2e12);
  }
  g.set(12, 8, 0x6ab04a);
  steam(g, [5, 10]);
}
function seacucumber(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(8, 10.5, 5.4, 2.2, 0xd8ecf0); // 얼음 깐 바닥
    for (const [x, y] of [
      [3, 9],
      [8, 10],
    ] as const) {
      f.rect(x, y, 5, 2, 0x4a4a2a);
      f.hline(x, x + 4, y, 0x6a6a3a);
      f.set(x + 1, y, 0x8a8a4a);
      f.set(x + 3, y, 0x8a8a4a);
    }
    f.hline(4, 9, 8, 0xc8e0d0); // 우무 채
    f.hline(7, 12, 12, 0xc8e0d0);
    f.set(6, 12, 0xe0402a);
    f.set(12, 9, 0xe0402a);
    f.set(11, 8, 0x6ab04a);
  });
}
function nakji(g: Grid): void {
  bowl(g, 0xe0e8dc);
  // 그릇 밖으로 늘어진 다리
  for (const [x, y] of [
    [3, 8],
    [2, 9],
    [2, 10],
    [12, 8],
    [13, 9],
    [13, 10],
  ] as const)
    g.set(x, y, 0xb07a88);
  g.ellipse(8, 6.5, 2.2, 1.8, 0xc08a98);
  g.set(7, 5, 0xe0b8c0);
  g.set(7, 7, 0x101010);
  g.set(9, 7, 0x101010);
  g.hline(5, 11, 8, 0xb07a88);
  g.set(5, 9, 0xf8f8f0);
  g.set(11, 9, 0x5aa04a);
}
function risotto(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(8, 10.2, 5, 2.4, 0xf0e2b8);
    f.recolor((_x, y) => y >= 12, 0xd8c494);
    for (const [x, y] of [
      [5, 9],
      [9, 11],
      [11, 9],
    ] as const) {
      f.set(x, y, 0xffffff);
      f.set(x + 1, y, 0xd8d0e8);
    }
    f.set(7, 10, 0x8a5a3a);
    f.set(8, 9, 0x8a5a3a);
    f.set(4, 11, 0x5aa04a);
    // 조개 하나
    f.ellipse(12, 7.6, 1.8, 1.2, 0xb8a8c0);
    f.set(12, 7, 0xe0d8e8);
  });
}
function stew(g: Grid, c: Color, top: Color): void {
  bowl(g, c);
  // 소복한 노루궁뎅이 (복슬복슬 흰 덩이)
  g.ellipse(8, 6.8, 3, 2, top);
  for (const [x, y] of [
    [6, 6],
    [8, 5],
    [10, 7],
    [7, 8],
  ] as const)
    g.set(x, y, darken(top, 0.12));
  g.set(4, 9, 0xe87a3a);
  g.set(12, 9, 0x5aa04a);
}
function teaBowl(g: Grid, tea: Color, ware: Color): void {
  g.ellipse(7, 13.6, 6, 1.4, PLATE_IN);
  for (let y = 8; y <= 13; y++) {
    const half = y <= 9 ? 4.5 : 4.5 - (y - 9) * 0.7;
    for (let x = Math.round(6 - half); x < Math.round(6 + half); x++) g.set(x, y, ware);
  }
  g.recolor((x, y) => x >= 7 && y >= 9, darken(ware, 0.2));
  g.recolor((x, y) => x <= 2 && y >= 9, lighten(ware, 0.3));
  g.ellipse(6, 8.2, 3.8, 1, tea);
  // 받침에 올린 영지 한 조각
  g.ellipse(12, 12, 2.4, 1.6, 0x8a2a1a);
  g.hline(10, 13, 11, 0xc8603a);
  g.set(11, 11, 0xf0a070);
  steam(g, [4, 7]);
}
function spottedFish(g: Grid, broth: Color, skin: Color, spot: Color): void {
  ttuk(g, broth);
  // 가로로 누운 생선 한 토막 (점박이 껍질 + 꼬리)
  g.hline(4, 11, 7, skin);
  g.hline(5, 10, 8, darken(skin, 0.15));
  g.set(3, 6, skin);
  g.set(3, 8, skin);
  g.set(5, 7, spot);
  g.set(7, 8, spot);
  g.set(9, 7, spot);
  g.set(11, 7, 0x101010);
  g.set(4, 8, 0xe03a2a);
  g.set(12, 9, 0x6ab04a);
}
function clearFishSoup(g: Grid, chunk: Color): void {
  soup(g, 0xe4ece4, []);
  g.ellipse(8, 7.8, 2.8, 1.3, chunk);
  g.hline(6, 9, 7, lighten(chunk, 0.5));
  g.set(10, 8, 0xf4f0e8);
  g.set(4, 9, 0x5aa04a);
  g.set(11, 9, 0x2a3a2e);
  g.set(11, 8, 0x5aa04a);
}
function goldSet(g: Grid): void {
  // 12/3 「월급날 풍뎅이 화과자」: 벌레가 아니라 풍뎅이 모양으로 빚은 금빛 화과자 (다리·더듬이 없음) + 고사리 잎 + 나무 꼬치
  onPlate(g, (f) => {
    // 동그란 등껍질 (금빛 앙금, 명암 3단)
    f.ellipse(7.5, 9, 4.6, 3.2, GOLD);
    f.recolor((x, y) => y >= 11 || (x >= 10 && y >= 10), GOLD_LO);
    f.recolor((x, y) => x <= 5 && y <= 8, GOLD_HI);
    // 날개 가운데 금 + 동글동글 무늬 (주걱으로 눌러 낸 자국)
    f.vline(7, 7, 11, 0xc08a24);
    f.set(5, 9, 0xfff8d8);
    f.set(9, 9, 0xf8dc70);
    // 동글한 머리 (팥앙금 빛, 명암 2단) + 콕 찍은 눈
    f.ellipse(7.5, 5, 2.6, 1.5, 0xa0683a);
    f.hline(6, 8, 4, 0xc08850);
    f.hline(5, 9, 6, 0x7a4a24);
    f.set(6, 5, 0x2e1a0c);
    f.set(8, 5, 0x2e1a0c);
    // 고사리 잎 장식 (오른쪽 아래) + 나무 꼬치 (왼쪽 아래)
    f.hline(11, 13, 11, 0x5a8a3a);
    f.set(12, 10, 0x7ab04a);
    f.set(13, 10, 0x7ab04a);
    f.set(2, 11, 0xc8a070);
    f.set(3, 10, 0xc8a070);
  });
}
function elixirPot(g: Grid): void {
  ttuk(g, 0xf0ece0, false);
  // 불로초 (윤 나는 붉은 갓)
  // 불로초 (윤 나는 부채꼴 갓 + 주황 테 + 대)
  g.vline(8, 6, 8, 0x8a6a4a);
  g.ellipse(8, 5, 4.2, 1.6, 0x8a1e16);
  g.hline(5, 11, 5, 0xb83a22);
  g.hline(5, 11, 6, 0xe0782e);
  g.set(6, 4, 0xf09070);
  g.set(4, 8, 0xd8b070);
  g.set(11, 9, 0x6ab04a);
  goldRim(g);
}
function silverFish(g: Grid): void {
  onPlate(g, (f) => {
    // 길쭉한 은갈치 한 줄
    for (let x = 2; x <= 13; x++) {
      const y = 9 + (x < 6 ? 1 : 0);
      f.set(x, y, 0xf0f4ff);
      f.set(x, y + 1, 0xc8d0dc);
      if (x > 4 && x < 12) f.set(x, y + 2, 0x8a94a8);
    }
    f.set(13, 9, 0xc8d0dc);
    f.set(12, 10, 0x101010);
    f.ellipse(5, 7, 1.4, 1.1, 0xd8e8ff); // 월장석
    f.set(5, 6, 0xffffff);
    f.ellipse(10, 6.8, 1.3, 1, 0xc89a6a); // 송이
  });
}
function yeouiju(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [4, 10.5],
      [11.5, 10.5],
    ] as const) {
      f.ellipse(x, y, 1.8, 1.5, 0xf8ecc0);
      f.set(Math.round(x) - 1, Math.round(y) - 1, 0xffffff);
    }
    // 가운데 여의주
    f.ellipse(8, 7.6, 3, 3, 0xffc030);
    f.recolor((x, y) => x >= 9 && y >= 8, 0xe08a20);
    f.set(7, 6, 0xffffff);
    f.set(6, 7, 0xfff0a0);
    f.set(9, 8, 0xff7a2a);
    f.set(8, 9, 0xff7a2a);
  });
}
function tearJelly(g: Grid): void {
  onPlate(g, (f) => {
    f.set(8, 3, 0x9aeaf0);
    f.hline(7, 8, 4, 0x9aeaf0);
    f.hline(7, 9, 5, 0x7ae0e8);
    f.hline(6, 9, 6, 0x7ae0e8);
    f.ellipse(8, 9.2, 3.4, 2.8, 0x7ae0e8);
    f.recolor((x, y) => x >= 9 && y >= 9, 0x3aa8c0);
    f.vline(6, 7, 9, 0xd8fcff);
    f.set(7, 5, 0xffffff);
    f.set(8, 10, 0xf8b8d0); // 속 진주
  });
}
function kingCarp(g: Grid): void {
  onPlate(g, (f) => {
    // 주황 잉어왕 + 작은 왕관 + 금화
    fishBody(f, 0xf08a28, false);
    for (const [x, y] of [
      [6, 9],
      [8, 10],
      [10, 9],
      [7, 11],
    ] as const)
      f.set(x, y, 0xffd050);
    f.hline(9, 12, 7, 0xf8c830);
    f.set(9, 6, 0xf8c830);
    f.set(11, 6, 0xf8c830);
    f.set(12, 6, 0xf8c830);
    f.set(10, 7, 0xe03a3a);
    f.set(13, 12, 0xf8d040);
    f.set(14, 12, 0xd8a820);
  });
}
function charcoalSet(g: Grid): void {
  // 검은 돌판 위 숯불구이 + 빨간 숯
  g.rect(1, 9, 14, 4, 0x3a3a3e);
  g.hline(1, 14, 9, 0x55555a);
  g.rect(1, 13, 14, 1, 0x26262a);
  for (const x of [3, 8]) {
    g.rect(x, 7, 4, 3, 0x6a3a22);
    g.hline(x, x + 3, 7, 0x9a5a34);
    g.set(x, 9, 0x2a1810);
    g.set(x + 1, 8, 0x2a1810);
    g.set(x + 2, 9, 0x2a1810);
    g.set(x + 3, 8, 0x2a1810);
  }
  g.rect(12, 10, 2, 2, 0x2a2220);
  g.set(12, 10, 0xff8a3a);
  g.set(13, 11, 0xffd060);
  g.set(2, 11, 0xff8a3a);
  g.set(7, 12, 0xe0602a);
  steam(g, [5, 9]);
}
function overtime(g: Grid): void {
  // 종이컵 커피 + 비닐 삼각김밥
  g.ellipse(8, 14, 6.5, 1.2, PLATE_IN);
  g.rect(9, 5, 5, 9, 0xf4f0e8);
  g.rect(9, 8, 5, 3, 0x8a5a3a); // 컵 홀더
  g.hline(8, 14, 4, 0xe0dcd4); // 뚜껑
  g.set(12, 3, 0xe0dcd4);
  g.recolor((x, y) => x >= 13 && y >= 5, 0xc8c0b4);
  for (let y = 8; y <= 13; y++) g.hline(Math.round(5 - (y - 8) * 0.6), Math.round(4 + (y - 8) * 0.6), y, 0xf0f0f0);
  g.hline(2, 7, 12, 0x2a3a2a);
  g.hline(2, 7, 13, 0x2a3a2a);
  g.set(4, 10, 0xe04a3a);
  g.set(5, 10, 0xe04a3a);
  g.set(4, 9, 0xffffff);
}
function whaleBowl(g: Grid): void {
  ttuk(g, 0xf0ece0, false);
  // 국밥 위로 내민 고래 꼬리
  g.vline(8, 5, 8, 0x4a7ad8);
  g.hline(5, 11, 4, 0x4a7ad8);
  g.set(5, 3, 0x4a7ad8);
  g.set(11, 3, 0x4a7ad8);
  g.set(6, 4, 0x7aa8f0);
  g.set(7, 5, 0x7aa8f0);
  g.set(4, 9, 0x5aa04a);
  g.set(12, 9, 0x2a5a3a);
  g.set(10, 8, 0xfafafa);
}
function foxTail(g: Grid): void {
  onPlate(g, (f) => {
    // 휘어진 여우 꼬리 떡 (주황 + 흰 끝)
    f.ellipse(6.5, 10, 4, 2.2, 0xf08a30);
    f.ellipse(10.5, 7.6, 2.6, 2.2, 0xf08a30);
    f.ellipse(11.5, 6.2, 1.8, 1.5, 0xfaf4ec);
    f.recolor((x, y) => y >= 11 && x <= 9, 0xc0601c);
    f.set(5, 9, 0xf8b070);
    f.set(8, 8, 0xf8b070);
    f.set(12, 5, 0xffffff);
    // 도깨비불
    f.set(3, 6, 0x6ac8ff);
    f.set(3, 7, 0xb8ecff);
    f.set(4, 7, 0x6ac8ff);
  });
}

// ── 코스 (쟁반·도시락에 그릇 2~3개 — 「차림」으로 읽히게) ──
function tray(g: Grid, wood: readonly [Color, Color, Color] = WOOD): void {
  g.rect(1, 10, 14, 3, wood[0]);
  g.hline(1, 14, 10, wood[1]);
  g.rect(1, 13, 14, 2, wood[2]);
  g.set(1, 14, darken(wood[2], 0.2));
  g.set(14, 14, darken(wood[2], 0.2));
}
/** 작은 사발 (가로 6칸, top = 국물 줄). mound면 밥처럼 소복하게 */
function miniBowl(g: Grid, cx: number, top: number, fill: Color, mound = false): void {
  g.hline(cx - 3, cx + 2, top + 1, BOWL);
  g.hline(cx - 3, cx + 2, top + 2, BOWL);
  g.set(cx - 3, top + 1, BOWL_HI);
  g.hline(cx - 2, cx + 1, top + 3, BOWL_LO);
  g.hline(cx - 3, cx + 2, top, fill);
  g.set(cx + 1, top, darken(fill, 0.12));
  if (mound) {
    g.hline(cx - 2, cx + 1, top - 1, fill);
    g.hline(cx - 1, cx, top - 2, lighten(fill, 0.3));
  }
}
/** 작은 접시 (가로 5칸, y = 음식 줄) */
function miniPlate(g: Grid, cx: number, y: number, food: readonly Color[]): void {
  g.hline(cx - 2, cx + 2, y + 1, PLATE);
  g.hline(cx - 1, cx + 1, y + 2, PLATE_LO);
  food.forEach((c, i) => g.set(cx - 1 + i, y, c));
  if (food.length) g.set(cx, y - 1, lighten(food[0], 0.2));
}
function miniSteam(g: Grid, x: number, y: number): void {
  g.set(x, y, STEAM, 190);
  g.set(x + 1, y - 1, STEAM, 170);
  g.set(x, y - 2, STEAM, 130);
}
function lunchbox(g: Grid, box: Color, side: (g: Grid) => void): void {
  g.rect(2, 6, 12, 8, box);
  g.rect(2, 12, 12, 2, darken(box, 0.3));
  g.hline(2, 13, 6, lighten(box, 0.3));
  g.vline(8, 7, 11, lighten(box, 0.3));
  // 왼쪽 칸 밥 + 매실 + 깨
  g.rect(3, 7, 5, 4, 0xf8f6ee);
  g.set(5, 8, 0xd83a4a);
  g.set(4, 10, 0x2a2420);
  g.set(7, 9, 0x2a2420);
  g.hline(3, 7, 11, 0xd8d4c8);
  side(g);
}

/** 코스 id → 그림 (코스는 요리 칸 id가 c_…, 탄 코스는 x_course 하나) */
const COURSE: Readonly<Record<string, Draw>> = {
  c_country: (g) => {
    // 밥 + 된장국 + 김치·나물 접시
    tray(g);
    miniBowl(g, 4, 8, 0xf8f6ee, true);
    miniBowl(g, 12, 8, 0xb87a3a);
    g.set(11, 8, 0xf4f0e4);
    g.set(13, 8, 0x5aa04a);
    miniPlate(g, 8, 11, [0xd84a2a, 0xe86a3a, 0x5aa04a]);
    miniSteam(g, 11, 6);
  },
  c_office: (g) => {
    tray(g, [0x8a8a92, 0xa8a8b0, 0x5a5a62]);
    // 컵라면 + 치킨 + 캔 음료
    g.rect(2, 5, 5, 7, 0xf4f0e8);
    g.hline(2, 6, 4, 0xe8b860);
    g.hline(2, 6, 7, 0xd83a2a);
    g.hline(2, 6, 8, 0xd83a2a);
    g.vline(6, 5, 11, 0xd4ccbc);
    g.rect(11, 6, 3, 6, 0x5ab06a);
    g.hline(11, 13, 6, 0xc8ccd4);
    g.vline(11, 7, 10, 0x8ad89a);
    for (const [x, y] of [
      [7, 10],
      [9, 10],
      [8, 9],
    ] as const) {
      g.rect(x, y, 2, 2, 0xd88a3a);
      g.set(x + 1, y + 1, 0xa85a1e);
    }
    miniSteam(g, 3, 3);
  },
  c_seafood: (g) => {
    tray(g);
    // 회 접시 + 소라 + 꽃게
    g.hline(1, 6, 11, PLATE);
    g.hline(2, 5, 12, PLATE_LO);
    for (const x of [2, 4]) {
      g.rect(x, 9, 2, 2, 0xf29a9a);
      g.set(x, 9, 0xfff0f0);
    }
    g.set(6, 10, 0x5a9a4a);
    g.ellipse(8.5, 7.5, 2, 2, 0xd8a8a0);
    g.set(8, 7, 0x8a5a50);
    g.set(9, 8, 0x8a5a50);
    g.set(7, 6, 0xf0d0c8);
    g.ellipse(12, 10, 2.4, 1.6, 0xe0502a);
    g.set(11, 9, 0xf08a5a);
    g.rect(10, 7, 1, 2, 0xe0502a);
    g.rect(14, 7, 1, 2, 0xe0502a);
    g.set(11, 10, 0x101010);
    g.set(13, 10, 0x101010);
  },
  c_campfire: (g) => {
    // 석쇠 위 꼬치·소시지·군고구마, 아래 숯불
    g.rect(1, 10, 14, 3, 0x3a3634);
    for (let x = 2; x <= 13; x += 2) g.vline(x, 10, 12, 0x6a6460);
    g.rect(1, 13, 14, 1, 0x26222a);
    g.set(3, 13, 0xff8a3a);
    g.set(8, 13, 0xffd060);
    g.set(12, 13, 0xff8a3a);
    for (let i = 0; i < 8; i++) g.set(1 + i, 11 - Math.floor(i * 0.7), 0xc8a070);
    g.rect(2, 8, 2, 2, 0xd85a3a);
    g.rect(4, 7, 2, 2, 0x6ab04a);
    g.rect(6, 6, 2, 2, 0xd85a3a);
    g.hline(8, 13, 10, 0xc0583a);
    g.hline(8, 13, 11, 0x8a3a1e);
    g.set(8, 10, 0xe08060);
    g.ellipse(11.5, 7.5, 2.4, 1.4, 0x7a3a5a);
    g.set(10, 7, 0xf0c040);
    g.set(11, 7, 0xf8d860);
  },
  c_hunter: (g) =>
    lunchbox(g, 0x4a7a4a, (b) => {
      // 불고기 + 비엔나 문어
      b.rect(9, 7, 4, 2, 0x8a4a2a);
      b.set(10, 7, 0xb06a3a);
      b.set(12, 8, 0x5a2a14);
      b.rect(9, 10, 4, 2, 0xd84a2a);
      b.set(9, 11, 0xa83a1e);
      b.set(11, 11, 0xa83a1e);
      b.set(10, 10, 0xf07a5a);
    }),
  c_angler: (g) =>
    lunchbox(g, 0x3a6ab0, (b) => {
      // 생선 한 토막 + 달걀말이
      b.rect(9, 7, 4, 2, 0x8aa8c8);
      b.hline(9, 12, 7, 0xb8cce0);
      b.set(12, 8, 0x101010);
      b.rect(9, 10, 4, 2, 0xf0d040);
      b.set(10, 10, 0xfff0a0);
      b.vline(11, 10, 11, 0xd8a820);
    }),
  c_sparkle: (g) => {
    tray(g, [0xf0b8d0, 0xf8d8e8, 0xc888a8]);
    // 조각 케이크 + 젤리 + 사탕
    g.rect(2, 6, 4, 5, 0xfaf0e4);
    g.hline(2, 5, 6, 0xff9ad0);
    g.hline(2, 5, 8, 0xf0a8c0);
    g.vline(5, 7, 10, 0xe8d8c4);
    g.set(3, 5, 0xe03a5a);
    g.rect(7, 7, 3, 4, 0x8ad8ff);
    g.hline(7, 9, 7, 0xc8f0ff);
    g.hline(7, 9, 9, 0xff9ad0);
    g.ellipse(12, 9.5, 1.8, 1.5, 0xffe06a);
    g.set(11, 9, 0xffffff);
    g.set(13, 10, 0xe8b830);
    g.set(8, 4, 0xfff0a0);
    g.set(13, 5, 0xfff0a0);
  },
  c_blossom: (g) => {
    tray(g);
    // 삼색 경단 꼬치 + 찻잔 + 꽃잎
    for (let i = 0; i < 7; i++) g.set(2 + i, 11 - i, 0xc8a070);
    for (const [x, y, c] of [
      [2, 9, 0xf8a8c8],
      [4, 7, 0xfaf4ec],
      [6, 5, 0x8ac86a],
    ] as const) {
      g.rect(x, y, 2, 2, c);
      g.set(x, y, lighten(c, 0.4));
      g.set(x + 1, y + 1, darken(c, 0.15));
    }
    g.rect(10, 7, 4, 4, 0x8ac0a8);
    g.hline(10, 13, 7, 0xb08a3a);
    g.vline(13, 8, 10, 0x6a9a88);
    g.set(10, 8, 0xb8e0cc);
    g.set(6, 11, 0xffb8d0);
    g.set(9, 12, 0xffb8d0);
    g.set(13, 4, 0xffb8d0);
    miniSteam(g, 11, 5);
  },
  c_winter: (g) => {
    tray(g);
    // 떡국 + 군고구마 + 호떡
    miniBowl(g, 4, 8, 0xf4f0e4);
    g.set(2, 8, 0x2a3a2e);
    g.set(4, 8, 0xe8e0d0);
    g.set(3, 8, 0xf0c040);
    g.ellipse(10, 8, 2.8, 1.4, 0x7a3a5a);
    g.set(9, 7, 0xf8d860);
    g.set(10, 7, 0xf0c040);
    g.set(11, 8, 0x5a2a44);
    g.ellipse(9.5, 11.4, 2.2, 1, 0xd89a4a);
    g.set(9, 11, 0xf0c070);
    g.set(10, 11, 0x8a5a2a);
    miniSteam(g, 3, 6);
  },
  c_dragon: (g) => {
    tray(g, [0xa8282a, 0xc84a3a, 0x7a1a1c]);
    // 용궁 잔치: 미역 국수 + 통도미 + 진주
    miniBowl(g, 4, 8, 0x2a6a3a);
    g.set(2, 8, 0xfaf2d8);
    g.set(4, 8, 0xfaf2d8);
    g.ellipse(10.5, 8.6, 3.2, 1.4, 0xf08a8a);
    g.hline(8, 12, 8, 0xffb8b0);
    g.set(13, 8, 0x101010);
    g.set(7, 7, 0xd86a6a);
    g.set(7, 9, 0xd86a6a);
    g.ellipse(9, 11.5, 1, 1, 0xffffff);
    g.set(9, 11, 0xd8d0e8);
    goldRim(g);
  },
};

/** 레시피 id → 그림 (1차 55개 + 12/3 2차 45개). 없는 id는 기본 사발 */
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
  // ── 12/3 2차 고급 20 ──
  r_gomchwissam: (g) => ssam(g),
  r_garliceel: (g) => eelSlabs(g, 0x8a3e1a),
  r_fernsoup: (g) =>
    soup(g, 0xc0361a, [
      [5, 8, 0x6a4a2a],
      [6, 8, 0x6a4a2a],
      [9, 9, 0x6a4a2a],
      [10, 9, 0x6a4a2a],
      [8, 8, 0xf0d040],
      [11, 8, 0xf07a3a],
      [4, 9, 0xf07a3a],
    ]),
  r_agarjelly: (g) =>
    cubes(g, 0xb8ccb0, [
      [4, 12, 0x5a9a4a],
      [12, 8, 0x5a9a4a],
      [7, 9, 0xf0e8d0],
    ]),
  r_octopus: (g) => octopusSlices(g),
  r_razorgrill: (g) => razorClams(g),
  r_turbanskewer: (g) => skewer(g, [0xd8a8a0, 0x6ab04a, 0xd8a8a0]),
  r_fiddlerjang: (g) => crabJang(g),
  r_mulletsalt: (g) =>
    onPlate(g, (f) => {
      fishBody(f, 0x6e7e70, true, true);
      // 굵은 소금 한 줌
      f.rect(2, 12, 2, 1, 0xffffff);
      f.set(3, 11, 0xf0f0f0);
    }),
  r_sweetfishfry: (g) => friedFish(g, 0xe8c060),
  r_kkeokjistew: (g) => {
    nambi(g, 0xd8402a);
    g.rect(6, 7, 3, 2, 0x8a8a70);
    g.set(8, 7, 0x101010);
    g.set(10, 8, 0xf8f4ec);
    g.set(5, 9, 0x5aa04a);
    g.set(11, 9, 0x5aa04a);
  },
  r_swirisoup: (g) =>
    soup(g, 0xd8e8dc, [
      [5, 8, 0xc8b8a0],
      [6, 8, 0xe8903a],
      [7, 8, 0x2a2420],
      [10, 9, 0xd8502a],
      [11, 8, 0xd8502a],
      [8, 9, 0x6ab04a],
    ]),
  r_catfishstew: (g) => {
    fishBraise(g, 0x5a5248, 0x9a4a22, 0x9af0d0);
    g.set(13, 8, 0x3a3430);
    g.set(14, 7, 0x3a3430);
    g.set(13, 11, 0x3a3430);
  },
  r_hangover: (g) =>
    ttukWith(g, 0xd8b080, [
      [5, 8, 0xf0e8d8],
      [6, 8, 0xf0e8d8],
      [9, 9, 0xf0e8d8],
      [10, 8, 0x5aa04a],
      [7, 9, 0x8a5a2a],
    ]),
  r_reportporridge: (g) => {
    porridge(g, 0xe4e0d4, [[11, 9, 0x5a9a4a]]);
    g.rect(5, 7, 3, 3, 0xffffff);
    g.hline(5, 7, 8, 0x5a7ad8);
    g.set(5, 9, 0x5a7ad8);
    g.set(7, 9, 0xc8c8d0);
  },
  r_flowerpancake: (g) => hwajeon(g),
  r_flintzap: (g) => {
    skewer(g, [0x8a8a90, 0x5a3a4a, 0x8a8a90]);
    for (const [x, y] of [
      [12, 1],
      [11, 2],
      [10, 3],
      [11, 3],
      [12, 3],
      [11, 4],
      [10, 5],
    ] as const)
      g.set(x, y, 0xfff060);
  },
  r_cardgimbap: (g) => gimbap(g),
  r_usbtteok: (g) => tteokbokki(g),
  r_cassettecookie: (g) => cassettes(g),
  // ── 12/3 2차 희귀 15 ──
  r_neungistew: (g) =>
    ttukWith(g, 0xf0ece0, [
      [5, 8, 0x4a3428],
      [6, 7, 0x4a3428],
      [10, 8, 0x4a3428],
      [8, 8, 0xd8b070],
      [9, 8, 0xd8b070],
      [7, 9, 0xfafafa],
    ]),
  r_lionmanestew: (g) => stew(g, 0xc87a3a, 0xf8f4ea),
  r_reishitea: (g) => teaBowl(g, 0xb04a2a, 0x8ac0a8),
  r_blackbreamsoup: (g) => clearFishSoup(g, 0x3a3a40),
  r_mandarinstew: (g) => spottedFish(g, 0xc8341c, 0xd8b040, 0x3a2a1a),
  r_eelbowl: (g) => eelBox(g),
  r_seacuccold: (g) => seacucumber(g),
  r_nakjisoup: (g) => nakji(g),
  r_pearlrisotto: (g) => risotto(g),
  r_amethystjelly: (g) => gemJelly(g, 0xa060d0),
  r_crystalice: (g) => popsicle(g, 0xb8ecff),
  r_diamondcandy: (g) => lollipop(g),
  r_opalcake: (g) => cake(g, [0xf8d8f0, 0xa8f0f0, 0xd8c0ff, 0xfff0c0], 0x7ac04a),
  r_goldbeetleset: (g) => goldSet(g),
  r_fossilsoup: (g) => fossilSoup(g),
  // ── 12/3 전설 6 (금테 — 반짝이는 테 그린 뒤에) ──
  r_elixirstew: (g) => elixirPot(g),
  r_dragonnoodle: (g) => {
    noodles(g, 0xe8e0c8, 0xfaf2d8, [
      [5, 8, 0x2a6a3a],
      [6, 9, 0x2a6a3a],
      [11, 8, 0x2a6a3a],
      [8, 7, 0xe8b830],
      [9, 7, 0xb08420],
      [10, 9, 0xffffff],
    ]);
    goldRim(g);
  },
  r_moonhairset: (g) => {
    silverFish(g);
    goldRim(g);
  },
  r_yeouijutteok: (g) => {
    yeouiju(g);
    goldRim(g);
  },
  r_mermaidjelly: (g) => {
    tearJelly(g);
    goldRim(g);
  },
  r_kingcourse: (g) => {
    kingCarp(g);
    goldRim(g);
  },
  // ── 12/3 비밀 4 ──
  r_charcoalset: (g) => charcoalSet(g),
  r_overtime: (g) => overtime(g),
  r_whalegukbap: (g) => whaleBowl(g),
  r_foxtteok: (g) => foxTail(g),
  // ── 12/9 달물결 양식장 8 ──
  r_pufferbroth: (g) => pufferBroth(g),
  r_greenlingbraise: (g) => fishBraise(g, 0x9a6a4a, 0xb8442a, 0xe8402a),
  r_farmsashimi: (g) => farmSashimi(g),
  r_abaloneporridge: (g) => abalonePorridge(g),
  r_abalonegrill: (g) => abaloneGrill(g),
  r_dageumbarisashimi: (g) => dageumbariSashimi(g),
  r_yellowtailssam: (g) => yellowtailSsam(g),
  r_goldflounderset: (g) => {
    goldFlounderSet(g);
    goldRim(g);
  },  // ── 12/10 요트 2차 먼바다 20 (선상 요리 7: 오징어 버터구이·가다랑어·만새기·청새치·대게·황새치·황금 청새치) ──
  r_saurysalt: (g) => saurySalt(g),
  r_anchovyball: (g) => anchovyBall(g),
  r_flyingroe: (g) => flyingRoe(g),
  r_squidbutter: (g) => squidButter(g),
  r_filefishjerky: (g) => filefishJerky(g),
  r_skipjacktataki: (g) => skipjackTataki(g),
  r_spanishhoney: (g) => spanishHoney(g),
  r_pollockstew: (g) => pollockStew(g),
  r_codsoup: (g) => codSoup(g),
  r_mahisteak: (g) => mahiSteak(g),
  r_tilefishgrill: (g) => tilefishGrill(g),
  r_hanchimulhoe: (g) => hanchiMulhoe(g),
  r_bluefinsushi: (g) => bluefinSushi(g),
  r_marlinsteak: (g) => marlinSteak(g),
  r_monkstew: (g) => monkStew(g),
  r_snowcrabsteam: (g) => snowCrab(g),
  r_swordskewer: (g) => swordSkewer(g),
  r_goldmarlinset: (g) => {
    goldMarlinSet(g);
    goldRim(g);
  },
  r_giantsquidink: (g) => {
    giantSquidInk(g);
    goldRim(g);
  },
  r_oarfishset: (g) => {
    oarfishSet(g);
    goldRim(g);
  },
};

// ── 12/9 달물결 양식장 요리 8 ──
/** 광어 우럭 모둠회: 나무 도마에 비스듬히 겹쳐 놓은 회 두 줄 (흰 광어 · 회색 껍질 우럭) + 깻잎 · 고추냉이 */
function farmSashimi(g: Grid): void {
  g.ellipse(8, 13.4, 7, 1.4, PLATE_IN);
  g.rect(1, 9, 14, 4, WOOD[0]);
  g.hline(1, 14, 9, WOOD[1]);
  g.hline(1, 14, 12, WOOD[2]);
  g.rect(2, 13, 2, 1, WOOD[2]);
  g.rect(12, 13, 2, 1, WOOD[2]);
  // 깻잎 (뒤에 깔린)
  g.ellipse(3.5, 8.6, 2.4, 1.8, 0x3a7a3a);
  g.set(2, 8, 0x5aa04a);
  g.set(3, 7, 0x5aa04a);
  // 뒷줄 광어 (흰 살, 끝이 살짝 분홍) — 왼쪽에서 오른쪽으로 겹친다
  for (let i = 0; i < 4; i++) {
    const x = 4 + i * 2;
    g.ellipse(x + 1, 8, 1.6, 1.4, 0xf4f0ea);
    g.set(x + 1, 7, 0xffffff);
    g.set(x + 2, 9, 0xe0d4cc);
    // 겹친 자리 그늘 (한 점씩 나뉘어 보이게)
    if (i) g.vline(x, 7, 8, 0xd4c8c0);
  }
  // 앞줄 우럭 (껍질 쪽 회색 테)
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 2;
    g.ellipse(x + 1, 10.6, 1.6, 1.2, 0xf0e4dc);
    g.set(x, 10, 0xfaf4ee);
    g.set(x + 2, 11, 0x7a7068);
    if (i) g.set(x, 11, 0xd0c0b4);
  }
  g.ellipse(13, 10.4, 1.2, 1, 0x8ad05a);
  g.set(13, 10, 0xc0f09a);
}
/** 졸복 지리: 맑은 국물 + 노란 껍질 졸복 토막 · 미나리 · 다진 마늘 */
function pufferBroth(g: Grid): void {
  soup(g, 0xe6ece2, []);
  for (const [x, y] of [
    [5, 8],
    [9, 9],
  ] as const) {
    g.rect(x, y, 2, 1, 0xfaf6ec);
    g.set(x - 1, y, 0xc8a850);
    g.set(x + 1, y - 1, 0xb89a4a);
  }
  g.ellipse(11, 7.6, 1.3, 0.8, 0xfaf6ec);
  g.set(12, 7, 0xc8a850);
  g.set(11, 7, 0x3a2a1a);
  for (const [x, y] of [
    [7, 8],
    [8, 9],
    [4, 9],
  ] as const)
    g.set(x, y, 0x5aa04a);
  g.set(7, 9, 0xf4ecc8);
}
/** 전복죽: 연둣빛 죽 + 썬 전복 세 점 · 잣 · 김가루 */
function abalonePorridge(g: Grid): void {
  porridge(g, 0xd8d8a8, []);
  for (const [x, y] of [
    [5, 8],
    [8, 7],
    [10, 9],
  ] as const) {
    g.hline(x, x + 1, y, 0xc8b490);
    g.set(x, y + 1, 0x8a7458);
  }
  for (const [x, y] of [
    [7, 9],
    [11, 7],
  ] as const)
    g.set(x, y, 0xfaf0d0);
  for (const [x, y] of [
    [6, 7],
    [9, 9],
    [12, 8],
  ] as const)
    g.set(x, y, 0x2a3a2e);
}
/** 전복 숯불구이: 석쇠 위 전복 한 개 (껍데기 숨구멍 줄 · 자개 테 · 칼집 낸 노릇한 살) + 산마늘 · 숯불 */
function abaloneGrill(g: Grid): void {
  // 석쇠
  g.ellipse(8, 12.6, 7.4, 2.2, 0x3a3634);
  g.recolor((_x, y) => y >= 14, 0x26222a);
  for (let x = 2; x <= 14; x += 2) g.vline(x, 11, 13, 0x6a6460);
  // 껍데기
  g.ellipse(7.6, 9.2, 5.8, 3.3, 0x7e8060);
  g.recolor((_x, y) => y <= 6, 0xa09a74);
  g.recolor((_x, y) => y >= 12, 0x5a5c44);
  for (const x of [4, 6, 8, 10]) g.set(x, 6, 0x2a2420);
  // 자개 테 (안쪽)
  g.ellipse(7.8, 9.4, 4.6, 2.4, 0xa8d8d0);
  g.recolor((x, y) => x >= 8 && y >= 8 && g.get(x, y) >>> 8 === 0xa8d8d0, 0xc8b8e0);
  // 살
  g.ellipse(8, 9.4, 3.4, 1.7, 0xe0a860);
  g.recolor((x, y) => y <= 8 && g.get(x, y) >>> 8 === 0xe0a860, 0xf4c880);
  g.recolor((_x, y) => y >= 11 && g.get(_x, y) >>> 8 === 0xe0a860, 0xb87a3a);
  for (const [x, y] of [
    [6, 9],
    [8, 9],
    [10, 9],
    [7, 10],
    [9, 10],
  ] as const)
    g.set(x, y, 0x8a5226);
  // 산마늘 잎 + 숯불
  g.hline(12, 14, 9, 0x5aa04a);
  g.set(13, 8, 0x7ac05a);
  g.set(14, 8, 0x7ac05a);
  g.set(1, 12, 0xff8a3a);
  g.set(14, 13, 0xffb060);
  steam(g, [6, 10]);
}
/** 다금바리 회: 흰 접시에 국화처럼 둥글게 편 얇은 회 (껍질 쪽 자줏빛 한 줄) + 가운데 고추냉이 */
function dageumbariSashimi(g: Grid): void {
  onPlate(g, (f) => {
    const pts: (readonly [number, number])[] = [
      [8, 7],
      [11, 8],
      [12, 10],
      [10, 12],
      [6, 12],
      [4, 10],
      [5, 8],
    ];
    for (const [x, y] of pts) {
      f.ellipse(x, y, 1.6, 1.2, 0xf8ecea);
      f.set(x, y - 1, 0xffffff);
      f.set(x + (x >= 8 ? 1 : -1), y, 0xb87a88);
    }
    f.ellipse(8, 10, 1.5, 1.2, 0x8ad05a);
    f.set(8, 9, 0xc0f09a);
    f.set(2, 12, 0x5aa04a);
    f.set(3, 13, 0x3a7a3a);
  });
}
/** 대방어 김쌈: 기름진 대방어 뱃살 두 토막(흰 마블) + 네모 김 두 장 + 굵은 소금 */
function yellowtailSsam(g: Grid): void {
  onPlate(g, (f) => {
    // 김 (뒤)
    f.rect(2, 8, 4, 4, 0x2a3a2e);
    f.hline(2, 5, 8, 0x3e5242);
    f.rect(10, 9, 4, 3, 0x2a3a2e);
    f.hline(10, 13, 9, 0x3e5242);
    // 뱃살 두 토막
    for (const x of [5, 8]) {
      f.rect(x, 7, 3, 4, 0xe88a84);
      f.hline(x, x + 2, 7, 0xf8b8b0);
      f.set(x, 8, 0xfae8e0);
      f.set(x + 1, 9, 0xfae8e0);
      f.set(x + 2, 10, 0xfae8e0);
      f.hline(x, x + 2, 10, 0xc8645e);
    }
    for (const [x, y] of [
      [3, 12],
      [12, 12],
      [4, 13],
    ] as const)
      f.set(x, y, 0xffffff);
  });
}
/** 황금 넙치 금빛 정식: 납작 엎드린 금빛 넙치(두 눈이 위로) + 전복 한 점 · 다금바리 한 점 */
function goldFlounderSet(g: Grid): void {
  onPlate(g, (f) => {
    // 넙치 몸 (납작한 마름모꼴) + 꼬리
    f.ellipse(8, 9.6, 5.2, 2.6, 0xe8b830);
    f.recolor((_x, y) => y <= 8, 0xf8d870);
    f.recolor((_x, y) => y >= 11, 0xc08a20);
    f.vline(2, 8, 11, 0xc08a20);
    f.vline(1, 7, 12, 0xd8a028);
    // 지느러미 테 (몸 둘레 점선)
    for (let x = 4; x <= 11; x += 2) f.set(x, 7, 0xfff0a0);
    // 무늬 · 위를 보는 두 눈
    for (const [x, y] of [
      [6, 9],
      [9, 10],
      [5, 11],
    ] as const)
      f.set(x, y, 0xb07a18);
    f.set(11, 8, 0x101010);
    f.set(12, 9, 0x101010);
    f.set(10, 8, 0xffffff);
    // 곁들인 전복(자개) · 다금바리 한 점
    f.ellipse(13, 12.2, 1.4, 1, 0xa8d8d0);
    f.set(13, 12, 0xd8a058);
    f.rect(3, 12, 2, 1, 0xf8ecea);
    f.set(5, 12, 0xb87a88);
  });
}

// ── 12/10 요트 2차 먼바다 요리 20 (기본 5 · 고급 7 · 희귀 5 · 전설 3) ──
// 그릇이 겹치지 않게: 대나무 발 · 김 두른 롤 · 무쇠 팬 · 슬레이트 · 무쇠 스테이크 판 · 스테인리스 전골냄비 · 유리 물회 대접 · 나무 게타 · 칼 모양 꼬치 · 옻칠 쟁반
const BAMBOO = 0xc8b878;
const BAMBOO_LO = 0x9a8a50;
const IRON = 0x34302e;
const IRON_HI = 0x5a5450;
const IRON_LO = 0x1e1c1c;
const SLATE = 0x4a5058;
const SLATE_HI = 0x6a727c;
const STEEL = 0xb8c0c8;
const STEEL_HI = 0xe0e6ec;
const STEEL_LO = 0x7a8490;
const GLASS = 0xa8d8f0;
const GLASS_HI = 0xe0f4ff;
const GLASS_LO = 0x6aa8c8;
const GETA = 0xd8b07a;
const GETA_LO = 0x9a7448;
const OS_VESSELS: readonly Color[] = [BAMBOO, BAMBOO_LO, IRON, IRON_HI, IRON_LO, SLATE, SLATE_HI, STEEL, STEEL_HI, STEEL_LO, GLASS, GLASS_HI, GLASS_LO, GETA, GETA_LO];
for (const c of OS_VESSELS) VESSEL.add(c);

/** 꽁치 소금구이: 대나무 발 위 가늘고 긴 꽁치 두 마리 (노란 주둥이 끝 · 굵은 소금) + 무즙 */
function saurySalt(g: Grid): void {
  g.rect(1, 11, 14, 3, BAMBOO);
  for (let x = 2; x <= 14; x += 2) g.vline(x, 11, 13, BAMBOO_LO);
  g.hline(1, 14, 13, BAMBOO_LO);
  for (const [y, dx] of [
    [7, 0],
    [10, 1],
  ] as const) {
    // 가늘고 긴 몸: 짙은 남색 등 · 은빛 배
    g.hline(3 + dx, 12 + dx, y, 0x2e4466);
    g.hline(3 + dx, 12 + dx, y + 1, 0xdce2ea);
    g.hline(4 + dx, 11 + dx, y + 1, 0xb8c4d4);
    g.set(13 + dx, y, 0xf0c838); // 노란 주둥이
    g.set(13 + dx, y + 1, 0xe0b030);
    g.set(12 + dx, y, 0x101010);
    g.set(2 + dx, y - 1, 0x2e4466);
    g.set(2 + dx, y + 2, 0x2e4466);
    for (const x of [5, 8]) g.set(x + dx, y, 0x5a3a24);
    g.set(6 + dx, y, 0xffffff);
    g.set(10 + dx, y, 0xffffff);
  }
  g.ellipse(13, 13.2, 1.4, 0.9, 0xf4f0e6); // 무즙
  g.set(1, 10, 0x5aa04a);
  steam(g, [6, 10]);
}
/** 회식 멸치 주먹밥: 동글동글 주먹밥 두 개에 은빛 잔멸치가 콕콕 + 참붕어 조림 한 점 */
function anchovyBall(g: Grid): void {
  onPlate(g, (f) => {
    for (const cx of [4.5, 11.5]) {
      f.ellipse(cx, 9.6, 2.7, 2.6, 0xf8f6ee);
      f.recolor((x, y) => Math.abs(x + 0.5 - cx) < 3 && y >= 11 && x + 0.5 >= cx, 0xdcd6c6);
      const c = Math.round(cx);
      f.set(c - 2, 8, 0xffffff);
      // 은빛 잔멸치 (짧은 줄 + 까만 눈)
      for (const [dx, dy] of [
        [-1, -1],
        [0, 1],
        [-2, 1],
      ] as const) {
        f.set(c + dx, 9 + dy, 0xa8b4c8);
        f.set(c + dx + 1, 9 + dy, 0x5a6478);
      }
      f.hline(c - 1, c, 12, 0x2a3a2e); // 김 띠
    }
    // 가운데 참붕어 조림 한 점
    f.hline(7, 9, 12, 0x9a5a2a);
    f.set(9, 12, 0x101010);
    f.set(8, 11, 0xc88040);
  });
}
/** 날치알 김밥: 바깥을 주황 날치알로 굴린 누드 김밥 세 조각 (흰 밥 · 김 줄 · 속 재료) */
function flyingRoe(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y] of [
      [4.5, 10.4],
      [11.5, 10.4],
      [8, 7.4],
    ] as const) {
      f.ellipse(x, y, 2.6, 2.2, 0xf08a2a);
      for (const [dx, dy] of [
        [-2, 0],
        [1, -2],
        [2, 1],
        [-1, 2],
      ] as const)
        f.set(Math.round(x) + dx, Math.round(y) + dy, 0xffc070);
      f.ellipse(x, y, 1.7, 1.4, 0xf8f6ee);
      f.set(Math.round(x) - 1, Math.round(y) - 1, 0x2a3a2e);
      f.set(Math.round(x), Math.round(y) - 1, 0x2a3a2e);
      f.set(Math.round(x) - 1, Math.round(y), 0xe84a3a);
      f.set(Math.round(x), Math.round(y), 0x5aa04a);
    }
  });
}
/** 밤샘 오징어 버터구이: 무쇠 팬에 칼집 낸 통오징어 (세모 지느러미 · 다리) + 녹는 버터 한 조각 */
function squidButter(g: Grid): void {
  g.rect(13, 11, 3, 1, 0x5a4636); // 손잡이 (오른쪽)
  g.ellipse(7.5, 11.2, 6.6, 2.8, IRON);
  g.recolor((_x, y) => y >= 13, IRON_LO);
  g.hline(2, 12, 9, IRON_HI);
  // 몸통 (왼쪽 세모 지느러미 → 오른쪽 다리)
  g.rect(4, 9, 6, 3, 0xf0d8c0);
  g.set(3, 9, 0xe8c8a8);
  g.set(2, 10, 0xe8c8a8);
  g.set(3, 11, 0xe8c8a8);
  g.hline(4, 9, 9, 0xfae8d4);
  for (const x of [5, 7]) {
    g.set(x, 10, 0xc87a3a);
    g.set(x + 1, 11, 0xc87a3a);
  }
  for (const y of [9, 10, 11, 12]) g.hline(10, 12, y, y % 2 ? 0xe8a888 : 0xd88a6a);
  g.set(9, 10, 0x101010);
  // 버터
  g.rect(6, 7, 3, 2, 0xfff0a0);
  g.set(8, 8, 0xf0d060);
  g.set(5, 9, 0xfff6c0);
  steam(g, [5, 9]);
}
/** 쥐치포 구이: 노릇하게 구운 납작 쥐포 두 장 (반투명 호박빛 · 그을린 가장자리) + 마요 종지 */
function filefishJerky(g: Grid): void {
  onPlate(g, (f) => {
    for (const [x, y, c] of [
      [2, 7, 0xd89a4a],
      [6, 9, 0xe8b060],
    ] as const) {
      f.rect(x, y, 7, 4, c);
      f.set(x, y, 0);
      f.set(x + 6, y + 3, 0);
      f.hline(x + 1, x + 5, y, lighten(c, 0.3));
      f.vline(x + 6, y, y + 2, 0x8a4a1e);
      f.set(x + 2, y + 2, darken(c, 0.25));
      f.set(x + 4, y + 1, darken(c, 0.25));
      f.set(x + 3, y + 3, 0x6a3414);
    }
    f.ellipse(12.5, 7.6, 1.6, 1.2, 0xfaf4d8); // 마요
    f.set(12, 7, 0xe84a2a);
  });
}
/** 가다랑어 짚불구이: 슬레이트 판에 겉만 그을린 붉은 살 네 점 + 산마늘 · 짚불 불씨 */
function skipjackTataki(g: Grid): void {
  g.rect(1, 10, 14, 4, SLATE);
  g.hline(1, 14, 10, SLATE_HI);
  g.set(1, 13, IRON_LO);
  g.set(14, 13, IRON_LO);
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 3;
    const y = 7 + (i % 2);
    g.rect(x, y, 3, 4, 0xc83a3a);
    g.hline(x, x + 2, y, 0x3a2620); // 그을린 겉
    g.set(x, y + 1, 0x6a2a24);
    g.set(x + 1, y + 2, 0xe86a68);
    g.vline(x + 2, y + 1, y + 3, 0x8a2224);
  }
  for (const [x, y] of [
    [4, 6],
    [7, 7],
    [10, 6],
  ] as const)
    g.set(x, y, 0x7ac05a);
  g.set(13, 7, 0x5aa04a);
  g.set(1, 9, 0xff8a3a);
  g.set(14, 9, 0xffc060);
}
/** 삼치 꿀간장구이: 꿀간장 윤기 도는 두툼한 삼치 토막 (흰 단면 · 푸른 껍질) + 깨 · 꿀 방울 */
function spanishHoney(g: Grid): void {
  onPlate(g, (f) => {
    f.ellipse(8, 11.8, 5.6, 1.4, 0x8a4a1a); // 꿀간장 소스
    f.rect(4, 7, 8, 4, 0xb8682a);
    f.hline(4, 11, 7, 0x4a5a78); // 푸른 껍질
    f.hline(5, 10, 8, 0xe8903a); // 윤기
    f.set(6, 8, 0xfff0a0);
    f.vline(11, 8, 10, 0xf4eadc); // 흰 단면
    f.vline(12, 8, 10, 0xe0d4c0);
    f.hline(4, 11, 10, 0x8a4a1a);
    for (const [x, y] of [
      [7, 9],
      [9, 8],
      [5, 9],
    ] as const)
      f.set(x, y, 0xf8f0d0);
    f.set(3, 9, 0xf0c040);
    f.set(13, 12, 0xf0c040);
  });
}
/** 직급 동태찌개: 스테인리스 전골냄비에 빨간 국물 · 동태 토막 · 두부 · 쑥갓 · 고추 */
function pollockStew(g: Grid): void {
  g.rect(2, 9, 12, 5, STEEL);
  g.recolor((x) => x >= 11, STEEL_LO);
  g.recolor((x) => x <= 3, STEEL_HI);
  g.rect(0, 9, 2, 1, STEEL_LO);
  g.rect(14, 9, 2, 1, STEEL_LO);
  g.hline(3, 12, 13, STEEL_LO);
  g.ellipse(8, 8.8, 5.6, 1.6, 0xd8341e);
  g.ellipse(8.6, 9.2, 3.6, 0.8, 0xb8240e);
  // 동태 토막 (회색 껍질 + 흰 살)
  g.rect(4, 7, 3, 2, 0xf4f0e8);
  g.hline(4, 6, 7, 0x7a7c84);
  g.rect(9, 8, 3, 1, 0xf4f0e8);
  g.hline(9, 11, 7, 0x7a7c84);
  g.set(8, 8, 0xfaf6ec); // 두부
  g.set(7, 9, 0xfaf6ec);
  g.set(12, 8, 0x5aa04a); // 쑥갓
  g.set(3, 9, 0x5aa04a);
  g.set(8, 7, 0x3a8a34);
  g.set(10, 9, 0xff6a3a);
  steam(g);
}
/** 대구 맑은탕: 뚝배기에 맑은 국물 · 큼직한 흰 대구살 · 무 네모 · 미나리 · 홍고추 */
function codSoup(g: Grid): void {
  ttuk(g, 0xeef2e8);
  g.ellipse(7.2, 7.6, 2.4, 1.3, 0xfaf8f2);
  g.hline(6, 8, 7, 0xffffff);
  g.set(9, 8, 0xd8d0c4);
  g.rect(10, 7, 2, 2, 0xf0ecd8); // 무
  g.set(11, 8, 0xd8d4bc);
  g.set(4, 8, 0x5aa04a);
  g.set(5, 9, 0x3a8a34);
  g.set(12, 9, 0x5aa04a);
  g.set(9, 9, 0xe8402a);
}
/** 만새기 스테이크: 나무 받침 무쇠 판 위 금초록 껍질의 두툼한 살 (격자 그릴 자국) + 레몬 · 잣 */
function mahiSteak(g: Grid): void {
  g.rect(1, 12, 14, 2, WOOD[0]);
  g.hline(1, 14, 13, WOOD[2]);
  g.ellipse(8, 11, 6.8, 2.2, IRON);
  g.hline(2, 13, 10, IRON_HI);
  g.recolor((_x, y) => y >= 12 && g.get(_x, y) >>> 8 === IRON, IRON_LO);
  g.rect(3, 7, 8, 4, 0xf0d8b0);
  g.hline(3, 10, 7, 0x8ab04a); // 금초록 껍질
  g.set(3, 7, 0xd8c040);
  g.set(10, 7, 0xd8c040);
  g.vline(10, 8, 10, 0xc8a878);
  g.hline(3, 10, 10, 0xc8a878);
  for (const [x, y] of [
    [4, 8],
    [6, 8],
    [8, 8],
    [5, 9],
    [7, 9],
    [9, 9],
  ] as const)
    g.set(x, y, 0x6a3a1a);
  g.ellipse(12.6, 9, 1.3, 1.1, 0xf4e050); // 레몬
  g.set(12, 8, 0xfff8a0);
  g.set(13, 10, 0xd8b830);
  g.set(2, 10, 0xf0e0b0);
  steam(g, [5, 9]);
}
/** 옥돔 구이: 반으로 갈라 펼친 분홍 옥돔 (네모난 머리 · 흰 살) + 무순 */
function tilefishGrill(g: Grid): void {
  onPlate(g, (f) => {
    // 몸 (분홍 껍질 · 반 갈라 드러난 흰 살)
    f.ellipse(7.4, 9.6, 4.6, 2.4, 0xe88a8a);
    f.recolor((_x, y) => y <= 8, 0xf8b0a8);
    f.recolor((_x, y) => y >= 11, 0xc8605e);
    f.hline(4, 9, 10, 0xfaf0e8);
    f.hline(5, 8, 11, 0xf0dcd0);
    // 네모난 머리 (오른쪽 — 이마가 반듯)
    f.rect(11, 7, 3, 5, 0xe07a7a);
    f.vline(11, 7, 11, 0xf8a8a0);
    f.hline(11, 13, 7, 0xf0a098);
    f.vline(13, 8, 11, 0xb05050);
    f.set(12, 8, 0x101010);
    f.set(12, 10, 0xc8605e);
    // 꼬리 지느러미
    f.vline(2, 7, 12, 0xd87070);
    f.set(3, 9, 0xd87070);
    f.set(3, 10, 0xd87070);
    f.set(1, 7, 0xc8605e);
    f.set(1, 12, 0xc8605e);
    for (const x of [6, 9]) f.set(x, 8, 0x8a3a2a);
    f.set(3, 13, 0x7ac05a);
    f.set(4, 13, 0xd8f0b0);
  });
}
/** 한치 물회: 푸른 유리 대접에 빨간 살얼음 국물 · 흰 한치 채 · 오이 · 얼음 조각 */
function hanchiMulhoe(g: Grid): void {
  for (let y = 9; y <= 14; y++) {
    const half = y <= 10 ? 6.8 : 6.8 - (y - 10) * 1;
    for (let x = Math.round(8 - half); x < Math.round(8 + half); x++) g.set(x, y, GLASS);
  }
  g.recolor((_x, y) => y >= 12, GLASS_LO);
  g.recolor((x, y) => x <= 3 && y <= 11, GLASS_HI);
  g.rect(6, 15, 4, 1, GLASS_LO);
  g.ellipse(8, 9, 6.2, 1.8, 0xe8604a);
  g.ellipse(8.4, 9.4, 4, 0.9, 0xd04a3a);
  for (const [x, y] of [
    [5, 8],
    [6, 7],
    [9, 7],
    [10, 8],
    [7, 9],
  ] as const) {
    g.set(x, y, 0xfaf8f4);
    g.set(x + 1, y, 0xe8e4ec);
  }
  g.set(8, 7, 0x6ac05a); // 오이
  g.set(11, 9, 0x6ac05a);
  g.set(4, 9, 0xd8f4ff); // 얼음
  g.set(12, 8, 0xd8f4ff);
  g.set(9, 6, 0xffffff);
  g.set(3, 7, 0xe0f4ff, 200); // 찬 기운
  g.set(13, 6, 0xe0f4ff, 160);
}
/** 연봉협상 참다랑어 뱃살 초밥: 나무 게타 위 마블 분홍 대뱃살 초밥 두 점 + 고추냉이 · 생강 */
function bluefinSushi(g: Grid): void {
  g.rect(1, 11, 14, 2, GETA);
  g.hline(1, 14, 11, lighten(GETA, 0.25));
  g.rect(2, 13, 2, 2, GETA_LO);
  g.rect(12, 13, 2, 2, GETA_LO);
  for (const x of [1, 6]) {
    g.rect(x, 9, 4, 2, 0xf8f6ee); // 밥
    g.set(x + 3, 10, 0xe0dccc);
    g.rect(x, 7, 4, 2, 0xf0a0a8); // 대뱃살
    g.hline(x, x + 3, 7, 0xffc8cc);
    g.set(x + 1, 8, 0xfff0f0);
    g.set(x + 2, 7, 0xfff0f0);
    g.set(x + 3, 8, 0xd87880);
  }
  g.ellipse(12.4, 9.6, 1.4, 1.1, 0x8ad05a);
  g.set(12, 9, 0xc0f09a);
  g.rect(13, 9, 2, 2, 0xf8c8b8); // 생강
  g.set(14, 9, 0xffe0d4);
}
/** 청새치 스테이크: 두툼한 동그란 스테이크 두 겹 (붉은 살 · 그릴 줄) + 산마늘 · 숯불 */
function marlinSteak(g: Grid): void {
  onPlate(g, (f) => {
    for (const [cx, cy] of [
      [6, 10],
      [10, 8.6],
    ] as const) {
      f.ellipse(cx, cy, 3.4, 2.4, 0xe07a5a);
      f.recolor((x, y) => Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.4) > 2.8 && Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.4) < 3.6, 0xa84a30);
      f.set(Math.round(cx) - 2, Math.round(cy) - 1, 0xf8b090);
      for (const d of [-1, 1]) {
        f.set(Math.round(cx) + d, Math.round(cy) - 1, 0x5a2a1a);
        f.set(Math.round(cx) + d + 1, Math.round(cy), 0x5a2a1a);
      }
    }
    f.hline(12, 14, 12, 0x5aa04a);
    f.set(13, 11, 0x7ac05a);
    f.set(2, 12, 0x5aa04a);
  });
  steam(g, [6, 10]);
}
/** 회식 아귀찜: 큰 접시에 소복한 빨간 아귀찜 (아삭한 콩나물 줄기 · 아귀 토막 · 미나리) */
function monkStew(g: Grid): void {
  onPlate(g, (f) => {
    for (let y = 6; y <= 12; y++) {
      const half = y <= 7 ? 2 + (y - 6) * 2 : 5.6;
      for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) f.set(x, y, 0xc8301c);
    }
    f.recolor((x, y) => y <= 8 && x <= 7, 0xe8503a);
    f.recolor((_x, y) => y >= 12, 0x8a1e10);
    // 콩나물 (노란 머리 + 흰 줄기)
    for (const [x, y] of [
      [4, 9],
      [9, 7],
      [11, 10],
      [6, 11],
    ] as const) {
      f.set(x, y, 0xf8e070);
      f.set(x + 1, y + 1, 0xf8f4e4);
      f.set(x + 2, y + 1, 0xf8f4e4);
    }
    f.rect(7, 9, 2, 2, 0xf4ece0); // 아귀 토막
    f.set(8, 9, 0x6a5a58);
    f.set(10, 8, 0x5aa04a);
    f.set(5, 7, 0x5aa04a);
  });
  steam(g, [5, 10]);
}
/** 대게 찜: 곧은 대나무 마디 같은 붉은 다리를 부챗살로 + 가운데 등딱지 · 흰 속살 */
function snowCrab(g: Grid): void {
  onPlate(g, (f) => {
    // 곧은 다리 넷 (붉은 마디 · 흰 속살 끝) — 등딱지 양옆으로 비스듬히
    for (const [x0, y0, dx] of [
      [5, 8, -1],
      [5, 10, -1],
      [10, 8, 1],
      [10, 10, 1],
    ] as const)
      for (let i = 0; i < 4; i++) {
        const x = x0 + dx * (i + 1);
        const y = y0 - (y0 === 8 ? i : Math.floor(i / 2));
        f.set(x, y, i === 3 ? 0xfaf0e8 : i % 2 ? 0xc8401e : 0xf07a4a);
      }
    // 등딱지
    f.ellipse(7.5, 9.4, 2.8, 2.2, 0xd84a2a);
    f.recolor((_x, y) => y <= 8, 0xf07a4a);
    f.recolor((_x, y) => y >= 11, 0xa83a1e);
    f.set(6, 8, 0xffb08a);
    f.set(6, 10, 0x101010);
    f.set(8, 10, 0x101010);
    // 발라 둔 흰 속살
    f.hline(4, 6, 12, 0xfaf0e8);
    f.hline(9, 11, 12, 0xfaf0e8);
    f.set(11, 12, 0xf09a7a);
  });
  steam(g, [6, 10]);
}
/** 칼퇴 황새치 꼬치: 칼 모양 꼬치 (손잡이 · 코등이) 에 흰 황새치 토막 · 피망 · 그을린 자국 */
function swordSkewer(g: Grid): void {
  onPlate(g, (f) => {
    // 칼날 꼬치 — 왼쪽 아래 손잡이에서 오른쪽 위로
    for (let i = 0; i < 10; i++) f.set(4 + i, 11 - Math.floor(i * 0.75), 0xc8ccd8);
    f.set(14, 3, 0xffffff);
    // 손잡이 · 금빛 코등이
    f.set(1, 13, 0x5a3a1e);
    f.set(2, 12, 0x7a4e28);
    f.set(3, 12, 0x5a3a1e);
    f.vline(3, 10, 11, 0xe8b830);
    f.set(4, 12, 0xe8b830);
    f.set(2, 11, 0xf8d860);
    // 토막: 흰 황새치 · 피망 · 흰 황새치
    for (const [x, y, c] of [
      [5, 9, 0xf0c890],
      [8, 7, 0x5aa04a],
      [11, 5, 0xf0c890],
    ] as const) {
      f.rect(x, y, 3, 3, c);
      f.hline(x, x + 1, y, lighten(c, 0.3));
      f.vline(x + 2, y + 1, y + 2, darken(c, 0.25));
      if (c !== 0x5aa04a) {
        f.set(x + 1, y + 1, 0x6a3a1a);
        f.set(x, y + 2, 0x8a5a3a);
      }
    }
  });
}
/** 황금 청새치 선장 정식: 나무 쟁반에 금빛 청새치 (긴 주둥이 · 돛 지느러미) + 진주 · 밥 */
function goldMarlinSet(g: Grid): void {
  tray(g);
  // 돛 지느러미
  for (let x = 5; x <= 9; x++) g.vline(x, 4 + Math.abs(x - 6), 6, x % 2 ? GOLD_HI : GOLD);
  // 몸
  g.ellipse(7, 8, 4.2, 1.8, GOLD);
  g.recolor((_x, y) => y >= 9 && g.get(_x, y) >>> 8 === GOLD, GOLD_LO);
  g.hline(5, 9, 7, GOLD_HI);
  g.vline(2, 6, 10, GOLD_LO); // 꼬리
  g.set(3, 7, GOLD);
  g.set(3, 9, GOLD);
  g.hline(11, 14, 8, 0xd8c070); // 주둥이
  g.set(10, 7, 0x101010);
  // 진주 · 밥 한 공기
  g.ellipse(13, 11, 1.2, 1, 0xf8f4ff);
  g.set(13, 10, 0xffffff);
  miniBowl(g, 4, 10, 0xf8f6ee, true);
}
/** 대왕오징어 먹물 국수: 새까만 먹물 국수 · 말린 흰 다리 · 톳 · 갑오징어 고리 */
function giantSquidInk(g: Grid): void {
  bowl(g, 0x2a2630);
  for (const y of [7, 8, 9]) for (let x = 4 + (y % 2); x <= 12; x += 2) g.set(x, y, y === 7 ? 0x4a4458 : 0x1a1820);
  g.hline(5, 11, 8, 0x3a3444);
  // 말린 다리 (흰 분홍 소용돌이)
  g.set(9, 5, 0xf8e4e8);
  g.set(10, 5, 0xf8e4e8);
  g.set(11, 6, 0xf0c8d0);
  g.set(10, 7, 0xf0c8d0);
  g.set(9, 6, 0xd8a0b0);
  // 갑오징어 고리
  g.set(5, 6, 0xfaf6f0);
  g.set(6, 6, 0xfaf6f0);
  g.set(5, 7, 0xfaf6f0);
  g.set(6, 7, 0x3a3444);
  // 톳
  g.set(7, 6, 0x5a8a3a);
  g.set(12, 8, 0x5a8a3a);
  steam(g, [4, 12]);
}
/** 용궁 산갈치 정식: 붉은 옻칠 쟁반에 물결처럼 휜 은빛 리본 산갈치 (붉은 볏) + 월장석 · 용궁 미역 */
function oarfishSet(g: Grid): void {
  tray(g, [0xa8282a, 0xc84a3a, 0x7a1a1c]);
  // 은빛 리본 (S자)
  const ys = [9, 9, 8, 7, 7, 7, 8, 9, 9, 9, 8, 7];
  ys.forEach((y, i) => {
    const x = 2 + i;
    g.set(x, y, 0xf0f4ff);
    g.set(x, y + 1, 0xb8c4d4);
    g.set(x, y - 1, 0xe03a3a); // 붉은 볏
  });
  g.set(13, 6, 0xff6a4a);
  g.set(13, 7, 0xff6a4a);
  g.set(13, 8, 0xe8eef8);
  g.set(12, 7, 0x101010);
  g.set(1, 9, 0xb8c4d4);
  // 월장석 · 용궁 미역
  g.ellipse(4, 12, 1.3, 1, 0xd8e8ff);
  g.set(4, 11, 0xffffff);
  g.hline(9, 12, 12, 0x2a6a3a);
  g.set(10, 11, 0x3a8a4a);
  g.set(12, 11, 0x3a8a4a);
}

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

const BURNT_COURSE = "x_course";
/** 전설 요리·용궁 잔치: 테 밖에 반짝이 (탄 요리는 없음) */
const SPARKLE = new Set(["r_elixirstew", "r_dragonnoodle", "r_moonhairset", "r_yeouijutteok", "r_mermaidjelly", "r_kingcourse", "r_goldflounderset", "r_goldmarlinset", "r_giantsquidink", "r_oarfishset", "c_dragon"]);

/** 요리 칸 id(r_… · x_… · x_mystery · 코스 c_… · 탄 코스 x_course) → 16×16 그림 (테 포함) */
export function foodIconGrid(foodId: string): Grid {
  const g = new Grid(16, 16);
  if (foodId === "x_mystery") {
    mysteryPorridge(g);
    g.outline(OUT);
    return g;
  }
  const burntOf = foodId.startsWith("x_");
  // 탄 코스(x_course)는 코스마다 따로 두지 않고 시골 밥상 쟁반을 그을린 그림 하나
  const recipe = foodId === BURNT_COURSE ? "c_country" : burntOf ? `r${foodId.slice(1)}` : foodId;
  (DISH[recipe] ?? COURSE[recipe] ?? ((x: Grid) => soup(x, 0xc8a878, [])))(g);
  const out = burntOf ? burnt(g) : g;
  out.outline(OUT);
  if (!burntOf && SPARKLE.has(recipe)) sparkle(out);
  return out;
}

/** 그림이 정해진 레시피 id (시험: 레시피가 모두 제 그림을 갖는지) */
export const FOOD_ART_IDS: readonly string[] = Object.keys(DISH);
/** 그림이 정해진 코스 id (탄 코스 x_course는 따로) */
export const COURSE_ART_IDS: readonly string[] = Object.keys(COURSE);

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
