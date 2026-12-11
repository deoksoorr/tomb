import { Grid, type Color } from "./pixel";

// 12/1 요리 꾸미기 버프 그림 (둘레 효과·발자국·머리 위 아이콘). 아바타와 같은 월드 픽셀 크기, 명암 2~3단 + 어두운 테(밝은 바닥·눈밭에서도 보이게).
// 시안(~/Desktop/목요일작업/요리/시안/스크립트/buff.js)의 김·금화·반딧불·먹물 발자국·「퇴근!」 네온·Zzz를 옮기고 나머지를 같은 결로 더했다.
// 순수 데이터 (Phaser 없음) — CookFxView가 처음 쓸 때 텍스처로 굽고, 잘림 시험이 같은 그림을 본다.

/** 그림 한 벌: 프레임 w×h를 가로로 n장 */
export type CkArt = { w: number; h: number; frames: number; draw: (g: Grid, f: number) => void };

const OUT = 0x1e1c26;

/** 문자 그림 → 그리드 (pal의 글자만 칠한다) */
function art(rows: readonly string[], pal: Record<string, Color | [Color, number]>, g: Grid, ox = 0, oy = 0): void {
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const p = pal[ch];
      if (p === undefined) return;
      if (Array.isArray(p)) g.set(ox + x, oy + y, p[0], p[1]);
      else g.set(ox + x, oy + y, p);
    }),
  );
}
/** 한 프레임 칸 안에서만 테 두르기 (옆 프레임으로 번지지 않게) */
function outlined(w: number, h: number, draw: (g: Grid, f: number) => void, c: Color = OUT, a = 210): ((g: Grid, f: number) => void) & { content: (g: Grid, f: number) => void } {
  const fn = (g: Grid, f: number) => {
    const t = new Grid(w, h);
    draw(t, f);
    t.outline(c, false, a);
    g.draw(t, 0, 0);
  };
  // 시험용: 테 두르기 전 그림 (칸 가장자리에 닿으면 테가 잘린다)
  return Object.assign(fn, { content: draw });
}

// ── 머리 위 글자 (Galmuri9 픽셀 글꼴을 그대로 옮겼다 — 9줄) ──
const GLYPH_BAEBULREO = [
  "#...#.#.#..#.....#..#####..#",
  "#...#.#.#..#######......#..#",
  "#...#.#.#..#.....#......#..#",
  "#####.#.#.#########.#####..#",
  "#...#.###.....#.....#....###",
  "#...#.#.#..#######..#......#",
  "#...#.#.#....#####..#......#",
  "#####.#.#..##.......#####..#",
  "......#.#..#######.........#",
];
const GLYPH_NYAM = ["#......#.", "#......##", "#......#.", "#......##", "######.#.", ".........", ".#######.", ".#.....#.", ".#######."];
// 시안 네온 「퇴근!」 (16×9)
const GLYPH_OFFWORK = [
  "####.#..#####..#",
  "#....#......#..#",
  "###..#......#..#",
  "#....#.........#",
  "####.#..#####..#",
  ".....#.........#",
  ".#...#..#.......",
  "####.#..#......#",
  ".....#..#####...",
];

export const CK_ART = {
  // ── 둘레 효과 ──
  /** 김 줄기 (시안 그대로 3장) */
  ckSteam: {
    w: 5,
    h: 9,
    frames: 3,
    draw: outlined(5, 9, (g, f) => {
      const P = { w: [0xffffff, 245] as [Color, number], g: [0xdfe6f0, 230] as [Color, number] };
      const fr = [
        [".w.", "w..", "wg.", ".w.", "..w", ".gw", ".w."],
        ["..w", ".w.", "w..", "wg.", ".w.", "..w", "..."],
        ["...", ".w.", "..w", ".w.", "w..", ".w.", "..."],
      ][f];
      art(fr, P, g, 1, 1);
    }, 0x7a8aa4, 175),
  },
  /** 뭉게 김 (2장) */
  ckPuff: {
    w: 7,
    h: 7,
    frames: 2,
    draw: outlined(7, 7, (g, f) => {
      if (f === 0) art([".ww..", "wWWw.", "wWWWw", ".wWWw", "..ww."], { w: [0xdfe6f0, 235], W: [0xffffff, 250] }, g, 1, 1);
      else art([".ww.", "wWWw", "wWWw", ".ww."], { w: [0xdfe6f0, 210], W: [0xffffff, 235] }, g, 1, 1);
    }, 0x7a8aa4, 150),
  },
  /** 반딧불 (밝음·흐림) */
  ckFirefly: {
    w: 3,
    h: 3,
    frames: 2,
    draw: (g, f) => (f === 0 ? art([".a.", "aca", ".a."], { a: [0xd8f060, 230], c: 0xfffbc0 }, g) : art(["...", ".a.", "..."], { a: [0xc8e070, 200] }, g)),
  },
  /** 금화 (앞·비스듬·옆·비스듬) */
  ckCoin: {
    w: 5,
    h: 5,
    frames: 4,
    draw: (g, f) => {
      const p = { o: [0x6a4510, 220] as [Color, number], g: 0xf2c43a, h: 0xfff0a0, d: 0xc08a1a };
      art(
        [
          [".ooo.", "oghgo", "ohgdo", "ogddo", ".ooo."],
          [".oo.", "ohgo", "ogdo", "ogdo", ".oo."],
          [".o.", "oho", "ogo", "odo", ".o."],
          [".oo.", "ogho", "ogdo", "oddo", ".oo."],
        ][f],
        p,
        g,
        f === 0 ? 0 : f === 2 ? 1 : 0,
      );
    },
  },
  /** 작은 반짝 (금화가 떨어진 자리·은빛) */
  ckSpark: {
    w: 3,
    h: 3,
    frames: 2,
    draw: (g, f) => (f === 0 ? art([".s.", "shs", ".s."], { s: [0xffe27a, 230], h: 0xffffff }, g) : art(["...", ".s.", "..."], { s: [0xfff3b0, 220] }, g)),
  },
  /** 벚꽃잎 (도는 각도 3장) */
  ckPetal: {
    w: 5,
    h: 5,
    frames: 3,
    draw: outlined(5, 5, (g, f) => {
      const p = { p: 0xffa8c8, l: 0xffe0ec, d: 0xe87aa0 };
      art([["pl.", "ppd", ".d."], [".pl", "ppp", "d.."], ["pp", "ld", "p."]][f], p, g, 1, 1);
    }, 0x8a3a5a, 150),
  },
  /** 나비 (노랑 날개 펴고 접고 · 하늘 날개 펴고 접고) */
  ckButterfly: {
    w: 9,
    h: 7,
    frames: 4,
    draw: outlined(9, 7, (g, f) => {
      const c = f < 2 ? { w: 0xffd84a, l: 0xfff4b0, d: 0xe0902a } : { w: 0x8ad0ff, l: 0xe0f6ff, d: 0x4a8ad8 };
      const p = { ...c, b: 0x3a2a24 };
      if (f % 2 === 0) art(["ww.b.ww", "wlwbwlw", "wdwbwdw", ".d.b.d."], p, g, 1, 1);
      else art([".w.b.w.", ".lwbwl.", ".dwbwd.", "...b..."], p, g, 1, 1);
    }, 0x2a1e2a, 200),
  },
  /** 비눗방울 (방울 · 톡 터짐) */
  ckBubble: {
    w: 7,
    h: 7,
    frames: 2,
    draw: (g, f) => {
      if (f === 0) art([".rrr.", "rh..r", "r...r", "r..cr", ".rrr."], { r: [0x9ad8ff, 235], h: 0xffffff, c: [0xffb8e8, 220] }, g, 1, 1);
      else art(["r...r", ".r.r.", ".....", ".r.r.", "r...r"], { r: [0xc8ecff, 220] }, g, 1, 1);
    },
  },
  /** 작은 물고기 (꼬리 흔듦 2장 — 오른쪽을 본다) */
  ckFish: {
    w: 9,
    h: 6,
    frames: 2,
    draw: outlined(9, 6, (g, f) => {
      const p = { o: 0xff9a3a, l: 0xffd08a, w: 0xfff4e0, e: 0x101010, t: 0xe0602a };
      if (f === 0) art(["t.lll.", "toooe.", "t.ooo.", "...w.."], p, g, 1, 1);
      else art([".tlll.", "ttooe.", ".tooo.", "...w.."], p, g, 1, 1);
    }, 0x5a2a14, 200),
  },
  /** 12/10 갈매기 (오른쪽을 본다 — 날개 위 · 펴기 · 아래 3장, 먼바다 요리 「갈매기 맴돌기」) */
  ckGull: {
    w: 11,
    h: 7,
    frames: 3,
    draw: outlined(11, 7, (g, f) => {
      const p = { w: 0xffffff, l: 0xd8dce6, g: 0xa0aabb, k: 0x3e4250, y: 0xf0b030, e: 0x101010 };
      if (f === 0) art(["kg.....gk", ".gg...gg.", "..gwwwwey", "...lll..."], p, g, 1, 1);
      else if (f === 1) art(["kgggwgggk", "..wwwwwey", "...lll..."], p, g, 1, 2);
      else art(["..wwwwwey", ".gglllgg.", "kg.....gk"], p, g, 1, 2);
    }, 0x2a2e3a, 200),
  },
  /** 하트 (큰·작은) */
  ckHeart: {
    w: 9,
    h: 8,
    frames: 2,
    draw: outlined(9, 8, (g, f) => {
      const p = { r: 0xff5a8a, l: 0xffb8cc, d: 0xd83a6a };
      if (f === 0) art([".rr.rr.", "rlrrrrr", "rrrrrrd", ".rrrrd.", "..rrd..", "...d..."], p, g, 1, 1);
      else art(["r.r", "lrr", ".d."], p, g, 3, 2);
    }, 0x5a1a2a, 200),
  },
  /** 음표 (8분음표 · 잇단음표) */
  ckNote: {
    w: 9,
    h: 9,
    frames: 2,
    draw: outlined(9, 9, (g, f) => {
      const p = { n: f === 0 ? 0xc8b0ff : 0xffe07a, h: 0xffffff };
      if (f === 0) art(["..nn", "..nn", "..n.", "..n.", "nnn.", "nhn.", ".n.."], p, g, 1, 1);
      else art(["..nnnn", "..n..n", "..n..n", "nnn.nnn", "nhn.nhn", ".n...n."], p, g, 1, 1);
    }, 0x2a2040, 210),
  },
  /** 무지개 고리 (허리 둘레 타원 — 뒤 반쪽·앞 반쪽 × 색 흐름 3장 = 6장) */
  ckRing: {
    w: 28,
    h: 10,
    frames: 6,
    draw: (g, f) => {
      const half = f % 2; // 0 = 뒤(위쪽 호), 1 = 앞(아래쪽 호)
      const ph = Math.floor(f / 2) / 3;
      const cx = 13.5;
      const cy = 4.5;
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 28; x++) {
          const e = ((x - cx) / 13) ** 2 + ((y - cy) / 4.2) ** 2;
          const inner = ((x - cx) / 10.6) ** 2 + ((y - cy) / 2.4) ** 2;
          if (e > 1 || inner < 1) continue;
          if ((half === 0) !== (y < cy)) continue;
          const t = (Math.atan2(y - cy, (x - cx) / 3) / (Math.PI * 2) + 1 + ph) % 1;
          g.set(x, y, hueColor(t), e > 0.82 ? 200 : 245);
        }
    },
  },
  /** 서류 (펄럭 3장) */
  ckPaper: {
    w: 7,
    h: 7,
    frames: 3,
    draw: outlined(7, 7, (g, f) => {
      const p = { w: 0xfaf8f0, l: 0x8a9ab8, s: 0xd8d4c8 };
      art([["wwwws", "wllww", "wwwww", "wllls", "wwwws"], [".wwww", "wwllw", "wwwww", "wllws", "wwww."], ["wwww", "wllw", "wwww", "wllw", "wwws"]][f], p, g, 1, 1);
    }, 0x3a4050, 190),
  },
  /** 눈송이 (결정 · 작은 알갱이) */
  ckSnow: {
    w: 7,
    h: 7,
    frames: 2,
    draw: outlined(7, 7, (g, f) => {
      const p = { s: 0xffffff, b: 0xd8ecff };
      if (f === 0) art(["b.s.b", ".sss.", "sssss", ".sss.", "b.s.b"], p, g, 1, 1);
      else art(["bs", "sb"], p, g, 2, 2);
    }, 0x5a7aa8, 170),
  },
  /** 도깨비불 (일렁 3장) */
  ckWisp: {
    w: 7,
    h: 9,
    frames: 3,
    draw: outlined(7, 9, (g, f) => {
      const p = { o: 0x4a9aff, m: 0x8ad8ff, c: 0xe8fcff };
      art(
        [
          ["..o..", ".om..", ".mmo.", "ommmo", "omcmo", ".mcm.", "..o.."],
          ["...o.", "..mo.", ".omm.", "ommmo", "omcmo", ".mcm.", "..o.."],
          [".o...", ".om..", "..mo.", "ommmo", "omcmo", ".mcm.", "..o.."],
        ][f],
        p,
        g,
        1,
        1,
      );
    }, 0x1a2a5a, 190),
  },
  // ── 12/3 2차 둘레 효과 ──
  /** 바다 거품 (방울 셋 뭉치 · 방울 하나 · 톡 터짐) */
  ckFoam: {
    w: 7,
    h: 7,
    frames: 3,
    draw: outlined(7, 7, (g, f) => {
      const p = { w: [0xf4fcff, 240] as [Color, number], b: [0xa8e4f4, 230] as [Color, number], h: 0xffffff };
      if (f === 0) art([".ww..", "whbw.", ".wwbw", "..bww"], p, g, 1, 1);
      else if (f === 1) art([".bb.", "bhwb", "bwwb", ".bb."], p, g, 1, 1);
      else art(["b...b", "..w..", "b...b"], { b: [0xc8f0ff, 210], w: [0xffffff, 220] }, g, 1, 2);
    }, 0x3a7a9a, 160),
  },
  /** 먹구름 (머리 위 — 두 장 뭉게뭉게) */
  ckCloud: {
    w: 17,
    h: 8,
    frames: 2,
    draw: outlined(17, 8, (g, f) => {
      const p = { c: 0x6a6e84, l: 0x8a8ea4, d: 0x4a4c60 };
      art(
        [
          ["....ll..ll.....", "..llccllccll...", ".lcccccccccl...", "lcccccccccccc..", "ddddcccccdddd..", ".dddddddddd...."],
          [".....ll..ll....", "...llccllccll..", "..lccccccccccl.", ".lcccccccccccc.", ".ddddcccccdddd.", "..dddddddddd..."],
        ][f],
        p,
        g,
        1,
        1,
      );
    }, 0x22232e, 215),
  },
  /** 빗방울 (떨어지는 줄기 · 바닥에 튐) */
  ckDrop: {
    w: 5,
    h: 5,
    frames: 2,
    draw: (g, f) => {
      if (f === 0) art(["..h", "..b", "..b", "..d"], { h: [0xe8f8ff, 230], b: [0x7ac8f8, 230], d: [0x4a90d0, 200] }, g, 0, 0);
      else art(["b...b", ".b.b.", "....."], { b: [0x9ad8ff, 220] }, g, 0, 2);
    },
  },
  /** 작은 번개 (지그재그 두 모양) */
  ckZap: {
    w: 7,
    h: 10,
    frames: 2,
    draw: outlined(7, 10, (g, f) => {
      const p = { y: 0xffe84a, w: 0xfffbe0 };
      if (f === 0) art(["..yy.", ".yw..", "yww..", ".yyy.", "..wy.", ".yw..", ".y..."], p, g, 1, 1);
      else art([".yy..", "..wy.", "..wwy", ".yyy.", ".yw..", "..wy.", "...y."], p, g, 1, 1);
    }, 0x3a2a08, 220),
  },
  /** 별 반짝 (큰 별 · 작은 별) */
  ckStar: {
    w: 9,
    h: 9,
    frames: 2,
    draw: outlined(9, 9, (g, f) => {
      const p = { y: 0xffe06a, w: 0xfffbe0, o: 0xf0b030 };
      if (f === 0) art(["...y...", "...y...", "..ywy..", "yywwwyo", "..ywo..", "...o...", "...o..."], p, g, 1, 1);
      else art([".y.", "ywo", ".o."], { ...p, y: 0xfff0a0 }, g, 3, 3);
    }, 0x6a4a14, 170),
  },
  // ── 발자국 ──
  /** 먹물 (왼발·오른발 — 시안 그대로) */
  ckInk: {
    w: 4,
    h: 6,
    frames: 2,
    draw: (g, f) => {
      const p = { k: [0x1a1428, 235] as [Color, number], g: [0x7a68b0, 235] as [Color, number], d: [0x1a1428, 170] as [Color, number] };
      art([[".k.k", "kk..", "kgkk", "kkkk", ".kk.", "d..."], ["k.k.", "..kk", "kkgk", "kkkk", ".kk.", "...d"]][f], p, g);
    },
  },
  /** 불꽃 (2장 일렁) */
  ckFireStep: {
    w: 5,
    h: 7,
    frames: 2,
    draw: outlined(5, 7, (g, f) => {
      const p = { r: 0xff5a2a, o: 0xff9a3a, y: 0xffe07a };
      art([["..r", ".ro", "roo", "oyo", "oyo"], ["r..", "or.", "oor", "oyo", "oyo"]][f], p, g, 1, 1);
    }, 0x5a1a0a, 190),
  },
  /** 조개껍데기 (분홍·크림) */
  ckShell: {
    w: 7,
    h: 6,
    frames: 2,
    draw: outlined(7, 6, (g, f) => {
      const p = f === 0 ? { s: 0xffb0c4, l: 0xffe4ec, d: 0xd87090 } : { s: 0xf0dcb0, l: 0xfff8e4, d: 0xc0a070 };
      art([".sls.", "sdsds", "sdsds", ".sss."], p, g, 1, 1);
    }, 0x5a3a30, 190),
  },
  /** 물웅덩이 (찰방 2장) */
  ckPuddle: {
    w: 9,
    h: 5,
    frames: 2,
    draw: (g, f) => {
      g.ellipse(4.5, 2.5, 4.3, 2.1, 0x5ab0e8, 200);
      g.ellipse(4.5, 2.6, 3, 1.2, 0x8ad8ff, 220);
      g.set(f === 0 ? 3 : 5, 2, 0xffffff, 240);
      g.set(f === 0 ? 6 : 2, 3, 0xd8f4ff, 200);
    },
  },
  // ── 12/3 2차 발자국 ──
  /** 별 발자국 (금별 · 은별) */
  ckStarStep: {
    w: 7,
    h: 7,
    frames: 2,
    draw: outlined(7, 7, (g, f) => {
      const p = f === 0 ? { y: 0xffd84a, w: 0xfff8c0, o: 0xe0a020 } : { y: 0xd8e4ff, w: 0xffffff, o: 0x9aacd8 };
      art(["..y..", ".ywy.", "yywoo", ".yoo.", ".o.o."], p, g, 1, 1);
    }, 0x3a2a10, 190),
  },
  /** 꽃 발자국 (분홍 · 노랑 · 하양 꽃잎) */
  ckFlowerStep: {
    w: 7,
    h: 7,
    frames: 3,
    draw: outlined(7, 7, (g, f) => {
      const petal = [0xff9ac0, 0xffd84a, 0xfaf6ff][f];
      const shade = [0xe06a98, 0xe0a020, 0xc8c4e0][f];
      art([".p.", "pcp", ".s."], { p: petal, s: shade, c: f === 1 ? 0xff8a3a : 0xffd040 }, g, 2, 2);
    }, 0x3a2430, 190),
  },
  /** 눈 발자국 (꾹 눌린 눈 — 왼발·오른발) */
  ckSnowStep: {
    w: 4,
    h: 6,
    frames: 2,
    draw: (g, f) => {
      const p = { s: [0xffffff, 235] as [Color, number], b: [0xb8d0ec, 235] as [Color, number], d: [0x8aa8d0, 200] as [Color, number] };
      art([[".s.s", "sb..", "sbbs", "sbbs", ".bs.", "d..."], ["s.s.", "..bs", "sbbs", "sbbs", ".sb.", "...d"]][f], p, g);
    },
  },
  /** 금가루 (반짝 두 장 — 바닥에 흩뿌린 알갱이) */
  ckGoldDust: {
    w: 7,
    h: 5,
    frames: 2,
    draw: (g, f) => {
      const p = { g: [0xf2c43a, 235] as [Color, number], d: [0xb08018, 220] as [Color, number], h: 0xfffbe0 };
      art([["g.d.g..", ".h...d.", "d.g.g.g", "..d...d", ".g..d.."], ["d.g.d..", ".g...h.", "g.d.g.d", "..g...g", ".d..g.."]][f], p, g);
    },
  },
  /** 음표 발자국 (보라 8분음표 · 노랑 4분음표) */
  ckNoteStep: {
    w: 6,
    h: 8,
    frames: 2,
    draw: outlined(6, 8, (g, f) => {
      const p = { n: f === 0 ? 0xc8b0ff : 0xffe07a, h: 0xffffff };
      art(f === 0 ? ["..nn", "..n.", "..n.", "nnn.", "nhn.", ".n.."] : ["..n.", "..n.", "..n.", "nnn.", "nhn.", ".n.."], p, g, 1, 1);
    }, 0x2a2040, 200),
  },
  // ── 몸 색 덧그림 ──
  /** 그을음 연기 (탄 요리) */
  ckSmoke: {
    w: 7,
    h: 7,
    frames: 2,
    draw: outlined(7, 7, (g, f) => {
      if (f === 0) art([".ss.", "sSSs", "sSSs", ".ss."], { s: [0x3a3440, 230], S: [0x5e5866, 235] }, g, 1, 1);
      else art([".ss..", "sSSs.", "sSSSs", ".sSs.", "..s.."], { s: [0x4a4450, 190], S: [0x6e6876, 200] }, g, 1, 1);
    }, 0x1a1620, 110),
  },
  /** 매운 김 (빨간 기운) */
  ckHeat: {
    w: 5,
    h: 9,
    frames: 2,
    draw: outlined(5, 9, (g, f) => {
      const p = { r: f ? 0xff5a30 : 0xff4a2a, y: f ? 0xffc060 : 0xffb050 };
      art([[".r.", "r..", "ry.", ".r.", "..r", ".yr", ".r."], [".r.", "..r", ".yr", ".r.", "r..", "ry.", ".r."]][f], p, g, 1, 1);
    }, 0x6a1410, 160),
  },
  /** 땀방울 */
  ckSweat: { w: 3, h: 4, frames: 1, draw: (g) => art([".b.", "bwb", "bbb"], { b: [0x6ac8ff, 235], w: 0xe8f8ff }, g, 0, 0) },
  /** 머리 위 아이콘 — 머리와 이름표 사이 (MoodView 자리) */
  ckZzz: {
    w: 14,
    h: 12,
    frames: 3,
    draw: (g, f) => {
      const t = new Grid(14, 12);
      const zs: [string[], number, number][] = [
        [["zzzzz", "...z.", "..z..", ".z...", "zzzzz"], 1, 6],
        [["zzzz", "..z.", ".z..", "zzzz"], 6, 3],
        [["zzz", ".z.", "zzz"], 10, 1],
      ];
      zs.forEach(([rows, ox, oy], i) => {
        if (i <= f) art(rows, { z: 0xe8f0ff }, t, ox, oy);
      });
      t.outline(0x34406e, false, 225);
      g.draw(t, 0, 0);
    },
  },
  ckOffwork: {
    w: 18,
    h: 11,
    frames: 2,
    draw: (g, f) => {
      const t = new Grid(18, 11);
      GLYPH_OFFWORK.forEach((r, y) =>
        [...r].forEach((ch, x) => {
          if (ch !== "#") return;
          const dim = f === 1 && x >= 8 && x <= 12;
          t.set(x + 1, y + 1, dim ? 0x8a3a6a : x === 15 ? 0x7ff0ff : 0xff6ac0);
        }),
      );
      // 네온관 심지 (가로 획 가운데)
      for (let y = 1; y < 10; y++)
        for (let x = 1; x < 17; x++) if (t.get(x, y) >>> 8 === 0xff6ac0 && t.filled(x - 1, y) && t.filled(x + 1, y)) t.set(x, y, 0xffd8f0);
      t.outline(0x2a0f2e, false, 215);
      g.draw(t, 0, 0);
    },
  },
  ckBulb: {
    w: 9,
    h: 12,
    frames: 2,
    draw: outlined(9, 12, (g, f) => {
      const p = { y: f ? 0xfff27a : 0xffe04a, l: 0xfffbe0, o: 0xe8b020, m: 0xa8acb4, d: 0x6a6e78 };
      art(["..yyy..", ".yllyy.", "yllyyyy", "ylyyyyo", "yyyyyyo", ".yyyyo.", "..yoo..", "..mmm..", "..ddd..", "...d..."], p, g, 1, 1);
    }, 0x3a2a10, 220),
  },
  ckFull: {
    w: 32,
    h: 13,
    frames: 1,
    draw: (g) => {
      const t = new Grid(32, 13);
      t.rect(1, 1, 30, 11, 0xfff4d8);
      t.hline(1, 30, 1, 0xffffff);
      t.hline(1, 30, 11, 0xe8d4a8);
      for (const [x, y] of [[1, 1], [30, 1], [1, 11], [30, 11]] as const) t.set(x, y, 0, 0);
      GLYPH_BAEBULREO.forEach((r, y) => [...r].forEach((ch, x) => ch === "#" && t.set(x + 2, y + 2, 0x7a3a1a)));
      t.outline(0x3a2414, false, 225);
      g.draw(t, 0, 0);
    },
  },
  ckYum: {
    w: 13,
    h: 13,
    frames: 2,
    draw: (g, f) => {
      const t = new Grid(13, 13);
      t.rect(1, 1, 11, 11, f ? 0xffd0dc : 0xffc0d0);
      t.hline(1, 11, 1, 0xffe8ee);
      for (const [x, y] of [[1, 1], [11, 1], [1, 11], [11, 11]] as const) t.set(x, y, 0, 0);
      GLYPH_NYAM.forEach((r, y) => [...r].forEach((ch, x) => ch === "#" && t.set(x + 2, y + 2, 0x8a1a3a)));
      t.outline(0x4a1424, false, 225);
      g.draw(t, 0, 0);
    },
  },
  // ── 12/3 2차 머리 위 ──
  /** 땀방울 (만화처럼 큰 한 방울 — 살짝 늘어났다 맺힌다) */
  ckSweatBig: {
    w: 7,
    h: 10,
    frames: 2,
    draw: outlined(7, 10, (g, f) => {
      const p = { b: 0x6ac8ff, l: 0xc8ecff, w: 0xffffff, d: 0x3a90d8 };
      if (f === 0) art(["..b..", "..b..", ".bbb.", ".bwb.", "bwlbb", "blbbd", ".bdd."], p, g, 1, 2);
      else art(["..b..", ".bbb.", ".bwb.", "bwlbb", "blbbd", "bbbdd", ".ddd."], p, g, 1, 2);
    }, 0x1a3a6a, 215),
  },
  /** 12/10 고양이 발바닥 발자국 (분홍 젤리 · 크림 — 두 장 번갈아, 먼바다 「쥐치포 구이」) */
  ckPawStep: {
    w: 7,
    h: 7,
    frames: 2,
    draw: outlined(7, 7, (g, f) => {
      const p = f === 0 ? { b: 0xff9ab8, l: 0xffd0de } : { b: 0xe8c8a0, l: 0xfff0d8 };
      art(["b.b.b", ".....", ".bbb.", "blllb", ".bbb."], p, g, 1, 1);
    }, 0x5a3040, 180),
  },
  /** 12/10 물음표 (갸웃 두 장, 먼바다 「한치 물회」 — 한 치 앞도 모른다) */
  ckQuestion: {
    w: 8,
    h: 11,
    frames: 2,
    draw: outlined(8, 11, (g, f) => {
      const p = { q: 0x6ab0ff, l: 0xd8ecff, d: 0x3a78d8 };
      const ox = f === 0 ? 1 : 2;
      art([".qqq.", "ql.qd", "...qd", "..qd.", "..q..", ".....", "..q..", "..d.."], p, g, ox, 1);
    }, 0x1a2a5a, 220),
  },
  /** 12/10 반짝 하트 눈 (하트 둘 + 반짝 — 깜빡 두 장, 먼바다 「참다랑어 뱃살 초밥」) */
  ckHeartEye: {
    w: 15,
    h: 8,
    frames: 2,
    draw: outlined(15, 8, (g, f) => {
      const p = { r: 0xff4a7a, l: 0xffb8cc, d: 0xd02a5a, w: 0xffffff };
      const heart = [".r.r.", "rlrrr", "rrrrd", ".rrd.", "..d.."];
      art(heart, p, g, 1, 2);
      art(heart, p, g, 8, 2);
      if (f === 0) {
        g.set(6, 1, 0xffffff);
        g.set(13, 1, 0xfff0a0);
      } else {
        g.set(7, 2, 0xfff0a0);
        g.set(1, 1, 0xffffff);
      }
    }, 0x5a1a2a, 215),
  },
  /** 빛나는 작은 왕관 (반짝이는 자리 두 장) */
  ckCrown: {
    w: 13,
    h: 9,
    frames: 2,
    draw: outlined(13, 9, (g, f) => {
      const p = { g: 0xf2c43a, h: 0xfff0a0, d: 0xc08a1a, r: 0xff4a6a, b: 0x5ab0ff, w: 0xffffff };
      art(["g....g....g", "gh..ggg..hg", "ghgghghgghg", "ggrgbgbgrgg", "ddddddddddd"], p, g, 1, 2);
      // 반짝이는 뾰족 끝 (가운데 ↔ 양쪽)
      if (f === 0) g.set(6, 2, 0xffffff);
      else {
        g.set(1, 2, 0xffffff);
        g.set(11, 2, 0xffffff);
      }
    }, 0x4a2a08, 225),
  },
  /** 요리사 모자에서 오르는 김 (모자는 변형 시트에 그린다 — 이건 모자 위 김 세 장) */
  ckChefSteam: {
    w: 11,
    h: 8,
    frames: 3,
    draw: outlined(11, 8, (g, f) => {
      const P = { w: [0xffffff, 240] as [Color, number], g: [0xdfe6f0, 220] as [Color, number] };
      art(
        [
          [".w.....w.", "w.....w..", "wg....wg.", ".w.....w.", "..w.....w", "........."],
          ["..w...w..", ".w...w...", ".wg..wg..", "..w...w..", "...w...w.", "........."],
          ["...w....w", "..w....w.", "..wg...wg", "...w....w", "....w...."].map((r) => r.padEnd(9, ".")),
        ][f],
        P,
        g,
        1,
        1,
      );
    }, 0x7a8aa4, 170),
  },
} as const satisfies Record<string, CkArt>;

export type CkArtId = keyof typeof CK_ART;
export const CK_ART_IDS = Object.keys(CK_ART) as CkArtId[];

/** 그림 한 벌을 가로 띠 그리드로 (프레임 칸 밖으로 그리면 잘린다 — 시험이 칸 안인지 본다) */
export function ckArtGrid(id: CkArtId): Grid {
  const a: CkArt = CK_ART[id];
  const g = new Grid(a.w * a.frames, a.h);
  for (let f = 0; f < a.frames; f++) {
    const t = new Grid(a.w, a.h);
    a.draw(t, f);
    g.draw(t, f * a.w, 0);
  }
  return g;
}

/** 프레임 한 장 (시험용) */
export function ckArtFrame(id: CkArtId, f: number): Grid {
  const a: CkArt = CK_ART[id];
  const t = new Grid(a.w, a.h);
  a.draw(t, f);
  return t;
}

/** 0..1 → 무지개 색 (채도 높게, 밝기 중간) */
export function hueColor(t: number): Color {
  const h = (((t % 1) + 1) % 1) * 6;
  const c = 0.85;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  const m = 0.32;
  return (Math.round((r + m * (1 - r)) * 255) << 16) | (Math.round((g + m * (1 - g)) * 255) << 8) | Math.round((b + m * (1 - b)) * 255);
}

/** 머리 위 아이콘 (버프 id → 그림, 높이). 모르는 것은 없음 */
export const CK_HEAD_ART: Readonly<Record<string, CkArtId>> = {
  "head.zzz": "ckZzz",
  "head.offwork": "ckOffwork",
  "head.bulb": "ckBulb",
  "head.full": "ckFull",
  "head.yum": "ckYum",
  // 12/3 2차 (요리사 모자는 변형 시트에 모자를 씌우고, 아이콘 자리에는 김)
  "head.sweat": "ckSweatBig",
  "head.crown": "ckCrown",
  "head.chef": "ckChefSteam",
  // 12/10 먼바다 요리 (사전에 있던 버프 — 처음 쓰임)
  "head.question": "ckQuestion",
  "head.hearteye": "ckHeartEye",
};
export const headIconOf = (id: string | null | undefined): CkArtId | null => (id && CK_HEAD_ART[id]) || null;
/** 머리 위 아이콘 높이 (이름표를 올리는 양 = 높이 + 1px 틈) */
export const ckHeadH = (id: string): number => {
  const a = headIconOf(id);
  return a ? CK_ART[a].h : 0;
};
