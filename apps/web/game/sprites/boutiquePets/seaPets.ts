// 바닷가 데리고 다니는 펫 9종 (시안). 규격 = kit.ts petSheet 14장 (옆 6 · 앞 4 · 뒤 4)
import { petSheet, sym, edit, move, swap, EYE, BLUSH, type PetDef, type Art } from "./kit";

/** 줄 끝을 '.'로 채워 폭을 맞춘다 (넘치면 오류) */
function fit(w: number, rows: readonly string[]): Art {
  return rows.map((r, i) => {
    if (r.length > w) throw new Error(`fit: ${i}줄 ${r.length} > ${w}: ${r}`);
    return r + ".".repeat(w - r.length);
  });
}
/** 왼쪽 반쪽 + 대칭 (폭 짝수) — 줄 길이를 반폭에 맞춰 채운다 */
function half(w2: number, rows: readonly string[]): Art {
  return sym(fit(w2, rows));
}
/** 줄 몇 개 바꾼 복사본 */
function rowsSet(a: Art, ch: Record<number, string>): Art {
  const w = a[0].length;
  return a.map((r, y) => {
    const n = ch[y];
    if (n === undefined) return r;
    if (n.length !== w) throw new Error(`rowsSet ${y}줄 ${n.length} ≠ ${w}: ${n}`);
    return n;
  });
}
/** 위에 빈 줄을 덧대 높이를 맞춘다 */
function tall(h: number, a: Art): Art {
  const w = a[0].length;
  return [...Array.from({ length: Math.max(0, h - a.length) }, () => ".".repeat(w)), ...a];
}

const WHITE = 0xffffff;
const PINKY = 0xf6a0b0;

// ════════════ 1. 솜털 아기 물범 ════════════
const SEAL_PAL = { w: 0xfdfdfb, a: 0xe3eaf3, s: 0xc3cede, d: 0x98a6bd, e: 0x16141e, h: WHITE, n: 0xd96a80, b: BLUSH, q: 0x16141e, m: 0xa8b2c2, p: 0x98a6bf, o: 0x77869f };
const SEAL_LINE = 0x4f5a74;
// 둥근 머리(10~15열)와 몸 사이 목 잘록(9열 그늘) · 회색 앞지느러미·뒷지느러미 부채
const SEAL_A = fit(16, [
  "................",
  "...........wwww.",
  "......aww.wwwwww",
  "...awwwwwawwwhew",
  "..awwwwwwwawweew",
  ".aawwwwwwwwwwwbn",
  "oaawwwwwwwwwwmw.",
  "ooaaawwwwwwwaa..",
  ".oo.saaaapoosa..",
  "....dsssspoosd..",
]);
// 걷기 2: 꼬리 내리고 앞지느러미 앞으로
const SEAL_B = fit(16, [
  "................",
  "...........wwww.",
  "......aww.wwwwww",
  "...awwwwwawwwhew",
  "..awwwwwwwawweew",
  ".aawwwwwwwwwwwbn",
  ".aawwwwwwwwwwmw.",
  "oaaaawwwwwwwaa..",
  "ooo.saaaaapoosa.",
  ".....ssssdpoosd.",
]);
const SEAL_SIT = fit(16, [
  "................",
  "...........wwww.",
  "......aww.wwwwww",
  "...awwwwwawwwhew",
  "..awwwwwwwawweew",
  ".aawwwwwwwwwwwbn",
  "oaawwwwwwwwwwmw.",
  "ooaaawwwwwwwaa..",
  ".oo.saaaaapoaa..",
  "....dssssspossd.",
]);
const SEAL_BLINK = edit(SEAL_SIT, [[13, 3, "w"], [14, 3, "w"], [13, 4, "q"], [14, 4, "q"]]);
// 동작: 고개 들고 웃으며 앞지느러미 박수 (4 듦 · 5 짝)
const SEAL_CLAP_A = fit(16, [
  "...........www..",
  "..........wwwww.",
  "......aww.wwqwww",
  "...awwwwwawqwqww",
  "..awwwwwwwawwwbn",
  ".aawwwwwwwwwwmop",
  "oaawwwwwwwwwwop.",
  "ooaaawwwwwwwaa..",
  ".oo.saaaaaaasa..",
  "....dssssssssd..",
]);
const SEAL_CLAP_B = rowsSet(SEAL_CLAP_A, {
  5: ".aawwwwwwwwwwmw.",
  6: "oaawwwwwwwwwoop.",
  7: "ooaaawwwwwwaop..",
});
// 앞모습 12×10
const SEAL_FRONT = fit(12, [
  "............",
  "....wwww....",
  "..wwwwwwww..",
  ".wwwwwwwwww.",
  ".wwhewwheww.",
  ".wweewweeww.",
  ".wbmwnnwmbw.",
  "opawwwwwwapo",
  "opaaaaaaaapo",
  "..dssssssd..",
]);
const SEAL_FRONT_A = edit(SEAL_FRONT, [[11, 7, "a"], [11, 8, "o"], [0, 7, "o"], [0, 8, "."], [1, 8, "o"]]);
const SEAL_FRONT_B = edit(SEAL_FRONT, [[0, 7, "a"], [0, 8, "o"], [11, 7, "o"], [11, 8, "."], [10, 8, "o"]]);
const SEAL_FRONT_BLINK = edit(SEAL_FRONT, [[3, 4, "w"], [4, 4, "w"], [7, 4, "w"], [8, 4, "w"], [3, 5, "q"], [4, 5, "q"], [7, 5, "q"], [8, 5, "q"]]);
// 뒷모습: 등 솜털 결 + 아래 가운데 뒷지느러미 부채
const SEAL_BACKV = fit(12, [
  "............",
  "....wwww....",
  "..wwwwwwww..",
  ".wwwwwwwwww.",
  ".wwwwawwwww.",
  ".wwwwwwawww.",
  ".awwawwwwwa.",
  "opaawwwwaapo",
  "opaaaaaaaapo",
  "..dsoppos...",
]);
const SEAL_BACKV_A = edit(SEAL_BACKV, [[11, 7, "a"], [11, 8, "o"], [0, 8, "."], [1, 8, "o"]]);
const SEAL_BACKV_B = edit(SEAL_BACKV, [[0, 7, "a"], [0, 8, "o"], [11, 8, "."], [10, 8, "o"], [4, 9, "s"], [8, 9, "o"], [9, 9, "d"]]);
const SEAL_BACKV_T = edit(SEAL_BACKV, [[4, 9, "s"], [5, 9, "o"], [7, 9, "p"], [8, 9, "o"]]);

const seal: PetDef = {
  id: "mp_seal",
  map: "sea",
  kind: "pet",
  name: "솜털 아기 물범",
  desc: "하얀 솜털이 보송보송한 아기 물범이에요. 배로 꿈틀꿈틀 따라오다가 가끔 고개를 들고 지느러미로 박수를 쳐요.",
  price: 18000,
  hover: 0,
  fps: 6,
  idleFps: 1.5,
  far: 1.8,
  pose: { idle: [2, 2, 2, 3], act: [4, 5, 4, 5, 4, 5, 4], actMs: 200, every: 8000 },
  look: "흰 솜털 3단 명암 · 까만 큰 눈 하이라이트 · 분홍 코 · 수염점",
  ...petSheet({ side: [SEAL_A, SEAL_B, SEAL_SIT, SEAL_BLINK, SEAL_CLAP_A, SEAL_CLAP_B], front: [SEAL_FRONT_A, SEAL_FRONT_B, SEAL_FRONT, SEAL_FRONT_BLINK], back: [SEAL_BACKV_A, SEAL_BACKV_B, SEAL_BACKV, SEAL_BACKV_T] }, SEAL_PAL, SEAL_LINE),
};

// ════════════ 2. 꼬마 문어 ════════════
const OCTO_PAL = { c: 0xf98a78, l: 0xffaf9b, h: 0xffd9c9, s: 0xde6662, d: 0xad4352, o: 0xfff2ea, e: 0x2a1422, k: WHITE, b: 0xff9fb8, u: 0xffcdb4, q: 0x2a1422, m: 0x8a2a3c, r: 0xff6f9a, R: 0xffb3c9 };
const OCTO_LINE = 0x6e2834;
const OCTO_A = fit(14, [
  "..............",
  "....hhll......",
  "..hhlllllc....",
  ".hlllocllcc...",
  ".llcccccocc...",
  ".lcoccccccccc.",
  "..ccccccccecc.",
  "..scccccccecbc",
  "..ssccccccccc.",
  "..dcs.dcs.cs..",
  ".dc..dc..cs.cs",
  ".uu..uu...uu.u",
]);
const OCTO_B = rowsSet(OCTO_A, {
  10: "..dc.dc..cs.cs",
  11: ".uu.uu...uu..u",
});
const OCTO_SIT = rowsSet(OCTO_A, {
  9: "..dcsdcs.csc..",
  10: ".dc.dc..cs.cs.",
  11: ".uu.uu..uu.uu.",
});
const OCTO_BLINK = edit(OCTO_SIT, [[10, 6, "c"], [10, 7, "q"], [9, 7, "q"]]);
// 동작: 볼 빵빵 → 하트 먹물 퐁 (하트는 테 없이)
const OCTO_INK_A = edit(OCTO_SIT, [[12, 7, "b"], [11, 8, "c"], [12, 8, "c"], [13, 8, "c"]]);
const OCTO_INK_B = rowsSet(edit(OCTO_SIT, [[10, 6, "c"], [10, 7, "q"], [9, 7, "q"]]), {
  0: "..........R.R.",
  1: "....hhll.RrRrR",
  2: "..hhlllllcRrR.",
  3: ".hlllocllcc.R.",
});
// 앞모습 12×12
const OCTO_FRONT = fit(12, [
  "............",
  "....hhll....",
  "...hlllll...",
  "..hlllccoc..",
  "..lcocccccc.",
  ".lccccccocc.",
  ".cckeccckec.",
  ".cbeeccceebc",
  ".scccmmcccs.",
  "scs.sccs.scs",
  "c.cs.cc.sc.c",
  "u..u.uu.u..u",
]);
const OCTO_FRONT2 = rowsSet(OCTO_FRONT, {
  10: ".cs.sc.cs.c.",
  11: ".u..u..u..u.",
});
const OCTO_FRONT_A = OCTO_FRONT;
const OCTO_FRONT_B = OCTO_FRONT2;
const OCTO_FRONT_SIT = rowsSet(OCTO_FRONT, { 9: "scsscssccscs", 10: "cscs.cc.scsc", 11: "uu.u.uu.u.uu" });
const OCTO_FRONT_BLINK = edit(OCTO_FRONT_SIT, [[2, 6, "c"], [3, 6, "c"], [7, 6, "c"], [8, 6, "c"], [2, 7, "b"], [3, 7, "q"], [4, 7, "q"], [7, 7, "q"], [8, 7, "q"], [9, 7, "b"]]);
const OCTO_BACK = fit(12, [
  "............",
  "....hhll....",
  "...hlllll...",
  "..hllocccc..",
  "..lcccccocc.",
  ".lcocccccco.",
  ".cccccoccccc",
  ".ccocccccocc",
  ".sccccccccs.",
  "scs.sccs.scs",
  "c.cs.cc.sc.c",
  "u..u.uu.u..u",
]);
const OCTO_BACK_B = rowsSet(OCTO_BACK, { 10: ".cs.sc.cs.c.", 11: ".u..u..u..u." });
const OCTO_BACK_SIT = rowsSet(OCTO_BACK, { 9: "scsscssccscs", 10: "cscs.cc.scsc", 11: "uu.u.uu.u.uu" });
const OCTO_BACK_SIT2 = rowsSet(OCTO_BACK, { 9: "scsscssccscs", 10: "cscs.cc.scsc", 11: "u.uu.uu.uu.u" });

const octo: PetDef = {
  id: "mp_octo",
  map: "sea",
  kind: "pet",
  name: "꼬마 문어",
  desc: "산호빛 꼬마 문어가 다리를 꼼지락거리며 따라와요. 기분이 좋으면 하트 모양 먹물을 퐁 뿜어요.",
  price: 14000,
  hover: 0,
  fps: 7,
  idleFps: 1.6,
  far: 1.8,
  pose: { idle: [2, 2, 2, 3], act: [4, 4, 5, 5, 5, 4], actMs: 260, every: 7500 },
  look: "산호빛 둥근 머리 · 흰 점 무늬 · 말린 다리 끝 빨판 · 하트 먹물",
  ...petSheet({ side: [OCTO_A, OCTO_B, OCTO_SIT, OCTO_BLINK, OCTO_INK_A, OCTO_INK_B], front: [OCTO_FRONT_A, OCTO_FRONT_B, OCTO_FRONT_SIT, OCTO_FRONT_BLINK], back: [OCTO_BACK, OCTO_BACK_B, OCTO_BACK_SIT, OCTO_BACK_SIT2] }, OCTO_PAL, OCTO_LINE, "rR"),
};

// ════════════ 3. 새끼 바다거북 ════════════
const TUR_PAL = { g: 0x5cba8c, y: 0x98dca4, z: 0xc8f2c4, t: 0x2f8f84, x: 0x246a62, r: 0xf2e2a0, n: 0xcfb874, s: 0xf2f0bc, k: 0xccd08e, j: 0xa2ac6a, e: 0x1e2420, w: WHITE, b: BLUSH, q: 0x1e2420 };
const TUR_LINE = 0x24544a;
const TUR_A = fit(16, [
  "................",
  "....zzyyy.......",
  "..zyyyttyy..sss.",
  ".zytggtggty.ssss",
  ".ytgggtgggtssess",
  ".ytggtgggtgssebs",
  ".nrrrrrrrrrksssk",
  "jss......ssss...",
  ".jk......jkkk...",
]);
const TUR_B = rowsSet(TUR_A, {
  7: ".js.......sssss.",
  8: "..jk.......jkkk.",
});
const TUR_SIT = rowsSet(TUR_A, {
  7: "js.......sss....",
  8: ".jk.....jkkk....",
});
const TUR_BLINK = edit(TUR_SIT, [[13, 4, "s"], [13, 5, "q"], [12, 5, "q"]]);
// 동작: 등껍질에 쏙 (머리·지느러미 숨김) → 빼꼼
const TUR_HIDE = rowsSet(TUR_A, {
  2: "..zyyyttyy......",
  3: ".zytggtggty.....",
  4: ".ytgggtgggt.....",
  5: ".ytggtgggtg.....",
  6: ".nrrrrrrrrrn....",
  7: "................",
  8: "................",
});
const TUR_PEEK = rowsSet(TUR_HIDE, {
  4: ".ytgggtgggtse...",
  5: ".ytggtgggtgss...",
  6: ".nrrrrrrrrrkk...",
});
// 앞모습 12×9: 큰 머리 + 뒤로 보이는 등껍질 + 양옆 앞지느러미
const TUR_FRONT = half(7, [
  ".......",
  "...zzyy",
  "..zytgt",
  ".zytgnn",
  ".ytssss",
  "jjjsess",
  ".jjbess",
  "...skss",
  "....kkq",
]);
const TUR_FRONT_A = edit(TUR_FRONT, [[0, 5, "."], [0, 6, "j"], [1, 7, "j"], [2, 7, "j"]]);
const TUR_FRONT_B = edit(TUR_FRONT, [[13, 5, "."], [13, 6, "j"], [12, 7, "j"], [11, 7, "j"]]);
const TUR_FRONT_BLINK = edit(TUR_FRONT, [[4, 5, "s"], [9, 5, "s"], [4, 6, "q"], [5, 6, "q"], [8, 6, "q"], [9, 6, "q"]]);
// 뒷모습: 등껍질 육각 무늬 전부 + 작은 꼬리 · 뒷지느러미
const TUR_BACK = half(7, [
  ".......",
  "....zyy",
  "...zyyt",
  "..zytgg",
  "..ytggt",
  "jjytgtg",
  ".jtggtg",
  "..nrrrr",
  "...jj.k",
]);
const TUR_BACK_A = edit(TUR_BACK, [[3, 8, "."], [2, 8, "j"], [0, 5, "."], [0, 6, "j"], [1, 7, "j"]]);
const TUR_BACK_B = edit(TUR_BACK, [[10, 8, "."], [11, 8, "j"], [13, 5, "."], [13, 6, "j"], [12, 7, "j"]]);
const TUR_BACK_T = edit(TUR_BACK, [[6, 8, "."], [7, 8, "k"], [8, 8, "k"]]);

const turtle: PetDef = {
  id: "mp_turtle",
  map: "sea",
  kind: "pet",
  name: "새끼 바다거북",
  desc: "연두빛 등껍질에 육각 무늬가 또렷한 새끼 바다거북이에요. 엉금엉금 따라오다가 가끔 등껍질 속에 쏙 숨었다 빼꼼 나와요.",
  price: 15000,
  hover: 0,
  fps: 6,
  idleFps: 1.5,
  far: 1.8,
  pose: { idle: [2, 2, 2, 3], act: [4, 4, 4, 4, 5, 5, 2], actMs: 320, every: 8500 },
  look: "연두·청록 육각 등껍질 · 크림 테두리 · 큰 머리 · 엉금엉금 지느러미",
  ...petSheet({ side: [TUR_A, TUR_B, TUR_SIT, TUR_BLINK, TUR_HIDE, TUR_PEEK], front: [TUR_FRONT_A, TUR_FRONT_B, TUR_FRONT, TUR_FRONT_BLINK], back: [TUR_BACK_A, TUR_BACK_B, TUR_BACK, TUR_BACK_T] }, TUR_PAL, TUR_LINE),
};

// ════════════ 4. 소라게 ════════════
const HER_PAL = { p: 0xf7a9bd, c: 0xfdeadb, d: 0xd8728f, x: 0xae5472, h: 0xfff8f2, r: 0xee5c40, l: 0xff9070, k: 0xb4382c, e: 0x2a1418, w: WHITE, b: BLUSH, q: 0x2a1418, m: 0x7a1e1e };
const HER_LINE = 0x6a2a34;
const HER_A = fit(14, [
  "..............",
  "...ccp........",
  "..cppdc.......",
  ".cpdddpc..e.e.",
  ".pdhcpdpc.r.r.",
  "cpdcccpdprrrr.",
  "cpdcpdpdprrbll",
  "xpdcdpdpxrrlll",
  ".xpdddpxxrklkk",
  "..xxxxx.k.k.k.",
  "........k.k.k.",
]);
const HER_B = rowsSet(HER_A, {
  9: "..xxxxx..k.k.k",
  10: ".......k.k.k..",
});
const HER_SIT = rowsSet(HER_A, { 9: "..xxxxxkkkkkk.", 10: ".............." });
const HER_BLINK = edit(HER_SIT, [[10, 3, "r"], [12, 3, "r"], [10, 2, "."], [12, 2, "."]]);
// 동작: 집게 번쩍 짝 (4) → 껍데기 속에 쏙 (5)
const HER_CLAP = rowsSet(HER_SIT, {
  2: "..cppdc.....ll",
  3: ".cpdddpc..e.kl",
  4: ".pdhcpdpc.r.r.",
  5: "cpdcccpdprrrr.",
  6: "cpdcpdpdprrbr.",
  7: "xpdcdpdpxrrrr.",
});
const HER_HIDE = rowsSet(HER_SIT, {
  3: ".cpdddpc......",
  4: ".pdhcpdpc.....",
  5: "cpdcccpdpm....",
  6: "cpdcpdpdpmm...",
  7: "xpdcdpdpxm....",
  8: ".xpdddpxx.....",
  9: "..xxxxx.......",
});
const HER_FRONT = half(7, [
  ".......",
  "....ccp",
  "...cpdd",
  "..xwexd",
  ".cpxrxp",
  ".pdprpd",
  "..lrrrr",
  "llkrrrr",
  "lkrrbrr",
  ".kkrrrr",
  "..k.rkq",
  "...k.k.",
]);
const HER_FRONT_A = edit(HER_FRONT, [[3, 11, "."], [2, 11, "k"]]);
const HER_FRONT_B = edit(HER_FRONT, [[10, 11, "."], [11, 11, "k"]]);
const HER_FRONT_BLINK = edit(HER_FRONT, [[4, 3, "q"], [3, 3, "x"], [9, 3, "q"], [10, 3, "x"]]);
const HER_BACK = fit(14, [
  "..............",
  "..............",
  ".....ccppp....",
  "...ccpdddpc...",
  "..cpdcccdpdc..",
  "..pdcpdhcdpd..",
  "lxpdcdhccdpdxl",
  "kxpdccddcpdxxk",
  ".kxpdcccpdxx..",
  "..kxxpdddxx...",
  "...k.xxxx.k...",
  "..k.k....k.k..",
]);
const HER_BACK_A = edit(HER_BACK, [[2, 11, "."], [1, 11, "k"]]);
const HER_BACK_B = edit(HER_BACK, [[11, 11, "."], [12, 11, "k"]]);
const HER_BACK_T = edit(HER_BACK, [[0, 6, "."], [0, 7, "l"], [13, 6, "."], [13, 7, "l"]]);

const hermit: PetDef = {
  id: "mp_hermit",
  map: "sea",
  kind: "pet",
  name: "소라게",
  desc: "분홍 줄무늬 소라 껍데기를 메고 다니는 소라게예요. 집게를 짝짝 맞부딪치다가 부끄러우면 껍데기 속에 쏙 숨어요.",
  price: 10000,
  hover: 0,
  fps: 8,
  idleFps: 1.8,
  far: 1.7,
  pose: { idle: [2, 2, 2, 3], act: [4, 2, 4, 2, 5, 5, 5, 2], actMs: 240, every: 7000 },
  look: "분홍·크림 줄무늬 소라 · 빨간 집게 · 눈자루 눈 · 종종 다리",
  ...petSheet({ side: [HER_A, HER_B, HER_SIT, HER_BLINK, HER_CLAP, HER_HIDE], front: [HER_FRONT_A, HER_FRONT_B, HER_FRONT, HER_FRONT_BLINK], back: [HER_BACK_A, HER_BACK_B, HER_BACK, HER_BACK_T] }, HER_PAL, HER_LINE),
};

// ════════════ 5. 꼬마 해마 (둥실) ════════════
const SH_PAL = { y: 0xffd65e, o: 0xffa44a, h: 0xfff2b4, s: 0xeb8c3c, d: 0xc06428, f: 0x9fe6ee, g: 0x6cc6d8, e: 0x2a1a14, w: WHITE, b: BLUSH, q: 0x2a1a14 };
const SH_LINE = 0x8a4420;
const SH_A = fit(11, [
  "....o.o....",
  "...oyyo....",
  "..yhhyyy...",
  "..yhyyeyoo.",
  "..yyyyyyooo",
  "...yyyb....",
  "..fsyyyy...",
  ".gfsyhhyy..",
  ".gfsyhhyy..",
  "..fsyhyy...",
  "...syyy....",
  "....yys....",
  "..s..ys....",
  "..ys.ys....",
  "...yys.....",
]);
const SH_B = rowsSet(SH_A, {
  6: ".gfsyyyy...",
  7: ".gfsyhhyy..",
  8: "..fsyhhyy..",
  9: "..gsyhyy...",
  12: "...s.ys....",
  13: "..ys.ys....",
  14: "..yys......",
});
const SH_SIT = SH_A;
const SH_BLINK = edit(SH_A, [[6, 3, "q"], [5, 3, "q"]]);
// 동작: 빙글 — 몸을 뒤로 젖혔다(4) 앞으로 숙임(5)
const SH_TILT_A = rowsSet(SH_A, {
  0: "...o.o.....",
  1: "..oyyo.....",
  2: ".yhhyyy....",
  3: ".yhyyeyoo..",
  4: ".yyyyyyooo.",
  5: "..yyyb.....",
});
const SH_TILT_B = rowsSet(SH_A, {
  0: ".....o.o...",
  1: "....oyyo...",
  2: "...yhhyyy..",
  3: "...yhyyqyo.",
  4: "...yyyyyyoo",
  5: "...yyyb..oo",
});
const SH_FRONT = fit(9, [
  "..o.o.o..",
  "..yhhyy..",
  ".yeyyyey.",
  ".ybyooyby",
  "..yyooyy.",
  "..fyhyf..",
  ".gfyhyfg.",
  "..fyhyf..",
  "...yhy...",
  "...sys...",
  "....ys...",
  "...sys...",
  "...ss....",
  "........."
]);
const SH_FRONT_B = rowsSet(SH_FRONT, { 5: ".gfyhyfg.", 6: "..fyhyf..", 10: "...sy....", 11: "...sys...", 12: "....ss..." });
const SH_FRONT_BLINK = edit(SH_FRONT, [[2, 2, "q"], [6, 2, "q"]]);
const SH_BACK = fit(9, [
  "..o.o.o..",
  "..yyyyy..",
  ".yyyyyyy.",
  ".yyysyyy.",
  "..yysyy..",
  "..fysyf..",
  ".gfysyfg.",
  "..fysyf..",
  "...ysy...",
  "...sys...",
  "....ys...",
  "...sys...",
  "...ss....",
  ".........",
]);
const SH_BACK_B = rowsSet(SH_BACK, { 5: ".gfysyfg.", 6: "..fysyf..", 10: "...sy....", 11: "...sys...", 12: "....ss..." });

const seahorse: PetDef = {
  id: "mp_seahorse",
  map: "sea",
  kind: "pet",
  name: "꼬마 해마",
  desc: "노란 꼬마 해마가 둥실둥실 떠서 따라와요. 등지느러미를 하늘하늘 흔들다가 가끔 빙글 재주를 부려요.",
  price: 16000,
  hover: 8,
  fps: 6,
  idleFps: 2.5,
  far: 1.7,
  pose: { idle: [2, 2, 2, 3], act: [4, 5, 4, 5, 2], actMs: 260, every: 7000, lift: [1, 2, 1, 2, 0] },
  look: "노랑·주황 해마 · 말린 꼬리 · 하늘빛 등지느러미 · 둥실",
  ...petSheet({ side: [SH_A, SH_B, SH_SIT, SH_BLINK, SH_TILT_A, SH_TILT_B], front: [SH_FRONT, SH_FRONT_B, SH_FRONT, SH_FRONT_BLINK], back: [SH_BACK, SH_BACK_B, SH_BACK, SH_BACK_B] }, SH_PAL, SH_LINE),
};

// ════════════ 6. 복어 (둥실) ════════════
const PF_PAL = { t: 0xf2d48e, h: 0xfff6d8, y: 0xfff1bc, s: 0xd8b26c, p: 0x9a6a3e, f: 0xf6c45a, g: 0xd89a3a, k: 0xc69a5a, e: 0x221a16, w: WHITE, b: BLUSH, m: 0xe0707a, q: 0x221a16 };
const PF_LINE = 0x6a4a26;
const PF_A = fit(14, [
  "..............",
  ".....tttt.....",
  "...hthpttpt...",
  "f.httpttttwe..",
  "fftttttptteet.",
  "fgttptttttttbm",
  "f.ytyyyyyyyty.",
  "...yyyyyyyyy..",
  ".....s..s.....",
]);
const PF_B = rowsSet(PF_A, {
  3: "..httpttttwe..",
  4: "gftttttptteet.",
  5: "ffttptttttttbm",
  6: "g.ytyyyfyyyty.",
  7: "...yyyyfyyyy..",
});
const PF_BLINK = edit(PF_A, [[10, 3, "t"], [11, 3, "t"], [10, 4, "q"], [11, 4, "q"]]);
// 동작: 빵빵 부풀어 가시 공 (4 부풂 · 5 가시 번쩍)
const PF_PUFF_A = fit(14, [
  "......kk......",
  "...k.tttt.k...",
  "...tthpttpt...",
  "..thtpttttwet.",
  "k.httptttteetk",
  "fftttpttttttbm",
  "fgtyyyyyyyyyym",
  "..tyyyyyyyyyy.",
  "k..yyyyyyyyy.k",
  "....yyyyyyy...",
  ".....k..k.....",
]);
const PF_PUFF_B = edit(PF_PUFF_A, [[0, 4, "."], [1, 3, "k"], [13, 4, "."], [12, 2, "k"], [0, 8, "."], [1, 9, "k"], [13, 8, "."], [12, 9, "k"], [6, 0, "."], [7, 0, "."], [5, 0, "k"], [8, 0, "k"]]);
const PF_FRONT = half(6, [
  "......",
  "...ttt",
  "..htpt",
  ".httpt",
  "fwettt",
  "feettp",
  "fbyyym",
  ".yyyyy",
  "..yyyy",
  "....s.",
]);
const PF_FRONT_A = edit(PF_FRONT, [[0, 4, "."], [0, 6, "f"], [11, 4, "f"]]);
const PF_FRONT_B = edit(PF_FRONT, [[11, 4, "."], [11, 6, "f"], [0, 4, "f"]]);
const PF_FRONT_BLINK = edit(PF_FRONT, [[1, 4, "t"], [2, 4, "t"], [9, 4, "t"], [10, 4, "t"], [1, 5, "q"], [2, 5, "q"], [9, 5, "q"], [10, 5, "q"]]);
const PF_BACK = half(6, [
  "......",
  "...ttt",
  "..tptt",
  ".ttttp",
  "ftptpt",
  "fttttt",
  "fttptt",
  ".ytttt",
  "..yyyf",
  "....gf",
]);
const PF_BACK_A = edit(PF_BACK, [[0, 4, "."], [0, 6, "f"], [5, 9, "f"], [6, 9, "g"]]);
const PF_BACK_B = edit(PF_BACK, [[11, 4, "."], [11, 6, "f"]]);

const puffer: PetDef = {
  id: "mp_puffer",
  map: "sea",
  kind: "pet",
  name: "복어",
  desc: "동글동글한 복어가 둥실둥실 떠서 따라와요. 깜짝 놀라면 빵빵하게 부풀어 가시 공이 돼요.",
  price: 13000,
  hover: 8,
  fps: 5,
  idleFps: 2,
  far: 1.7,
  pose: { idle: [2, 2, 2, 3], act: [4, 4, 5, 4, 5, 4, 2], actMs: 260, every: 7000 },
  look: "연노랑 배 · 갈색 점 등 · 큰 눈 · 부풀면 가시 공",
  ...petSheet({ side: [PF_A, PF_B, PF_A, PF_BLINK, PF_PUFF_A, PF_PUFF_B], front: [PF_FRONT_A, PF_FRONT_B, PF_FRONT, PF_FRONT_BLINK], back: [PF_BACK_A, PF_BACK_B, PF_BACK, PF_BACK_A] }, PF_PAL, PF_LINE),
};

// ════════════ 7. 퍼핀 ════════════
const PU_PAL = { k: 0x2c2c38, g: 0x4c4e5e, w: 0xfcfcf8, a: 0xdfe2ea, o: 0xf27a2c, y: 0xf8d24c, r: 0xe0502a, z: 0x9aa2b2, f: 0xf2883a, j: 0xc8602a, e: 0x16161e, d: 0x6c6c7a, b: BLUSH, q: 0x16161e, s: 0x9ad0e8, t: 0x6aa8c8 };
const PU_LINE = 0x1c1c26;
const PU_A = fit(12, [
  "....kkk.....",
  "...kkkkk....",
  "..kwwwwwk...",
  "..kwwedwyo..",
  "..kwwwwzyor.",
  "..kwwbwzoo..",
  "..kkwwwkk...",
  ".gkkwwwwk...",
  ".gkkwwwwk...",
  ".kkkawwwk...",
  "..kkaawak...",
  "...kkaak....",
  "...f..f.....",
  "..ff.ff.....",
]);
const PU_B = rowsSet(PU_A, { 12: "....f.f.....", 13: "....fff.....", 7: ".gkkwwwwk...", 8: "gkkkwwwwk..." });
const PU_SIT = rowsSet(PU_A, { 11: "...kkaak....", 12: "..ff.ff.....", 13: "............" });
const PU_SIT2 = move(PU_SIT, 0, 1);
const PU_BLINK = edit(PU_SIT2, [[5, 4, "q"], [6, 4, "d"], [5, 5, "w"]]);
// 동작: 날개 파닥(4) → 부리에 작은 물고기(5)
const PU_FLAP = rowsSet(PU_SIT2, {
  6: "kk.kwwwwwk..",
  7: ".kgkkwwwk...",
  8: "..gkkwwwwk..",
});
const PU_FISH = rowsSet(PU_SIT2, {
  4: "..kwwedwyott",
  5: "..kwwwwzyost",
  6: "..kwwbwzoo..",
});
const PU_FRONT = half(5, [
  "...kk",
  "..kkk",
  ".kwww",
  ".kwed",
  ".kwwz",
  ".kbwy",
  "..kwo",
  ".kkwr",
  "gkkww",
  "gkkww",
  ".kkaw",
  "..kka",
  "...f.",
  "..ff.",
]);
const PU_FRONT_A = edit(PU_FRONT, [[2, 13, "."], [3, 13, "."], [3, 12, "f"]]);
const PU_FRONT_B = edit(PU_FRONT, [[6, 13, "."], [7, 13, "."], [6, 12, "f"]]);
const PU_FRONT_BLINK = edit(PU_FRONT, [[3, 3, "q"], [4, 3, "w"], [6, 3, "q"], [5, 3, "w"]]);
const PU_BACK = half(5, [
  "...kk",
  "..kgg",
  ".kgkk",
  ".wkkk",
  "wwkkk",
  ".wkkk",
  "..kkk",
  ".gkkk",
  "gzkkk",
  "gzkkk",
  ".gkkk",
  "..kkk",
  "..f.k",
  "..ff.",
]);
const PU_BACK_A = edit(PU_BACK, [[2, 13, "."], [3, 13, "."], [3, 12, "f"]]);
const PU_BACK_B = edit(PU_BACK, [[6, 13, "."], [7, 13, "."], [6, 12, "f"]]);
const PU_BACK_T = edit(PU_BACK, [[4, 12, "."], [4, 11, "k"], [5, 12, "k"], [5, 13, "k"]]);

const puffin: PetDef = {
  id: "mp_puffin",
  map: "sea",
  kind: "pet",
  name: "퍼핀",
  desc: "알록달록한 줄무늬 부리가 매력인 바다오리예요. 뒤뚱뒤뚱 따라오다가 날개를 파닥이고 작은 물고기를 물어 와요.",
  price: 20000,
  hover: 0,
  fps: 7,
  idleFps: 1.6,
  far: 1.8,
  pose: { idle: [2, 2, 2, 3], act: [4, 2, 4, 2, 5, 5, 5, 5], actMs: 200, every: 7500 },
  look: "검은 등·흰 얼굴 · 주황·노랑·회색 줄 부리 · 주황 발 · 뒤뚱",
  ...petSheet({ side: [PU_A, PU_B, PU_SIT2, PU_BLINK, PU_FLAP, PU_FISH], front: [PU_FRONT_A, PU_FRONT_B, PU_FRONT, PU_FRONT_BLINK], back: [PU_BACK_A, PU_BACK_B, PU_BACK, PU_BACK_T] }, PU_PAL, PU_LINE),
};

// ════════════ 8. 흰동가리 (둥실) ════════════
const CL_PAL = { m: 0xb03a2a, o: 0xff8a2c, l: 0xffb264, s: 0xe2621c, w: WHITE, v: 0xe6eef4, k: 0x2a1a1a, e: 0x1e1414, b: BLUSH, q: 0x1e1414, f: 0xff9c44 };
const CL_LINE = 0x5a2410;
const CL_A = fit(14, [
  "..............",
  ".....kk.kk....",
  "..k.kwkolwk...",
  ".kokwolowloo..",
  "kookwolowlowe.",
  "kookwolowloob.",
  ".kskwsssws.s..",
  "..k.kws.kw....",
]);
void CL_A;
const CLOWN_A = fit(14, [
  "..............",
  "......kkk.....",
  "...kk.kwkl....",
  "kk.kwkolwkol..",
  "kokwvkolwklowe",
  "kokwvkolwklobo",
  "kk.kwkssskso..",
  "...kk.sskk....",
]);
const CLOWN_B = rowsSet(CLOWN_A, {
  3: ".k.kwkolwkol..",
  4: "kokwvkolwklowe",
  5: ".kkwvkolwklobo",
  6: "k..kwkssskso..",
});
const CLOWN_BLINK = edit(CLOWN_A, [[13, 4, "q"], [12, 4, "o"]]);
const CLOWN_SPIN_A = rowsSet(CLOWN_A, {
  2: "...kk.kwkl....",
  3: "...kwkolwkol..",
  4: "kkkwvkolwklowe",
  5: "kokwvkolwklobo",
  6: ".kkkwkssskso..",
  7: "...kk.sskk....",
});
const CLOWN_SPIN_B = fit(14, [
  "..............",
  ".....kkk......",
  "....kwkl......",
  "...kwkolwkk...",
  "..kwvkolwkok..",
  "..kwvkolwkokk.",
  "...kwkssskk...",
  "....kk.ss.....",
]);
// 정면: 검은 테 + 흰 띠 고리가 얼굴 둘레를 감싸고, 양옆 가슴지느러미(끝 검정)
const CLOWN_FRONT_FIX = half(6, [
  "......",
  "....kk",
  "...kwl",
  "..kwoo",
  ".kwoeo",
  "kkwobo",
  "kfwoom",
  ".kwooo",
  "..kwoo",
  "...kww",
  "....kk",
]);
const CLOWN_FRONT_A = edit(CLOWN_FRONT_FIX, [[11, 5, "."], [11, 7, "f"], [11, 8, "k"]]);
const CLOWN_FRONT_B = edit(CLOWN_FRONT_FIX, [[0, 5, "."], [0, 7, "f"], [0, 8, "k"]]);
const CLOWN_FRONT_BLINK = edit(CLOWN_FRONT_FIX, [[4, 4, "q"], [5, 4, "q"], [6, 4, "q"], [7, 4, "q"]]);
// 뒤: 같은 흰 띠 고리 + 가운데 꼬리지느러미(검은 테)
const CLOWN_BACK = half(6, [
  "......",
  "....kk",
  "...kwl",
  "..kwoo",
  ".kwook",
  "kkwokf",
  "kfwokf",
  ".kwook",
  "..kwoo",
  "...kww",
  "....kk",
]);
const CLOWN_BACK_B = edit(CLOWN_BACK, [[0, 5, "."], [0, 7, "f"], [0, 8, "k"], [11, 5, "."], [11, 7, "f"], [11, 8, "k"]]);

const clown: PetDef = {
  id: "mp_clown",
  map: "sea",
  kind: "pet",
  name: "흰동가리",
  desc: "주황 몸에 하얀 띠 세 줄을 두른 흰동가리예요. 둥실둥실 따라오다가 꼬리를 흔들며 빙글 돌아요.",
  price: 12000,
  hover: 7,
  fps: 6,
  idleFps: 2.5,
  far: 1.7,
  pose: { idle: [2, 2, 2, 3], act: [4, 5, 4, 5, 2], actMs: 180, every: 6500 },
  look: "주황 몸 · 검은 테 흰 띠 셋 · 지느러미 끝 검정 · 둥실",
  ...petSheet({ side: [CLOWN_A, CLOWN_B, CLOWN_A, CLOWN_BLINK, CLOWN_SPIN_A, CLOWN_SPIN_B], front: [CLOWN_FRONT_A, CLOWN_FRONT_B, CLOWN_FRONT_FIX, CLOWN_FRONT_BLINK], back: [CLOWN_BACK, CLOWN_BACK_B, CLOWN_BACK, CLOWN_BACK_B] }, CL_PAL, CL_LINE),
};

// ════════════ 9. 꼬마 불가사리 ════════════
const ST_PAL = { p: 0xff8f86, l: 0xffb6a8, h: 0xffe2d8, d: 0xfff2e8, s: 0xe46c70, x: 0xb84a5c, e: 0x2a141a, b: 0xff6f8c, m: 0x9a3040, q: 0x2a141a, t: 0xfff3a0, T: WHITE };
const ST_LINE = 0x7a2a3a;
const ST_FRONT = sym(fit(7, [
  "......l",
  ".....ll",
  ".....lh",
  "lllllpp",
  ".lpdppd",
  "..ppepp",
  "..pbpmm",
  "...pdpp",
  "...pppp",
  "..ppps.",
  ".pps...",
  ".ss....",
]), true);
const ST_FRONT_A = rowsSet(move(ST_FRONT, 0, 0), { 9: "..ppps.spp...", 10: ".pps....ss...", 11: ".ss.........." });
const ST_FRONT_B = rowsSet(ST_FRONT, { 9: "...pps.sppp..", 10: "...ss....spp.", 11: "..........ss." });
const ST_FRONT_BLINK = edit(ST_FRONT, [[4, 5, "q"], [8, 5, "q"]]);
// 옆: 얼굴을 오른쪽으로 돌리고 왼팔은 짧게(원근) · 기우뚱
const ST_SIDE = fit(13, [
  ".......l.....",
  "......ll.....",
  "......lh.....",
  "..lllppplllll",
  "...lpdpppdpl.",
  "....ppppepp..",
  "....pdppbmm..",
  "....ppdppp...",
  "....ppppps...",
  "...ppp..pps..",
  "..pps....pps.",
  "..ss......ss.",
]);
const ST_SIDE_B = rowsSet(ST_SIDE, {
  8: "....pppppp...",
  9: "....ppp.pps..",
  10: "....pps.pps..",
  11: ".....ss..ss..",
});
const ST_SIDE_BLINK = edit(ST_SIDE, [[8, 5, "q"]]);
const ST_TWINKLE_A = rowsSet(ST_SIDE, { 0: "...t...l..t..", 1: "..tTt.ll.....", 2: "...t..lh...T." });
const ST_TWINKLE_B = rowsSet(edit(ST_SIDE, [[8, 5, "q"], [7, 5, "q"]]), { 0: ".T.....l..t..", 1: "......ll.tTt.", 2: "..t...lh..t.." });
const ST_BACK = sym(fit(7, [
  "......l",
  ".....ll",
  ".....ls",
  "lllllpp",
  ".lpdppd",
  "..pppdp",
  "..pdppp",
  "...ppdp",
  "...pppp",
  "..ppps.",
  ".pps...",
  ".ss....",
]), true);
const ST_BACK_A = rowsSet(ST_BACK, { 9: "..ppps.spp...", 10: ".pps....ss...", 11: ".ss.........." });
const ST_BACK_B = rowsSet(ST_BACK, { 9: "...pps.sppp..", 10: "...ss....spp.", 11: "..........ss." });

const star: PetDef = {
  id: "mp_star",
  map: "sea",
  kind: "pet",
  name: "꼬마 불가사리",
  desc: "산호빛 꼬마 불가사리가 두 다리로 통통 기우뚱 따라와요. 가끔 별처럼 반짝 빛나요.",
  price: 10000,
  hover: 0,
  fps: 7,
  idleFps: 1.6,
  far: 1.7,
  pose: { idle: [2, 2, 2, 3], act: [4, 5, 4, 5, 2], actMs: 300, every: 7000 },
  look: "산호분홍 별 · 볼록 점 무늬 · 웃는 얼굴 · 반짝 별빛",
  ...petSheet({ side: [ST_SIDE, ST_SIDE_B, ST_SIDE, ST_SIDE_BLINK, ST_TWINKLE_A, ST_TWINKLE_B], front: [ST_FRONT_A, ST_FRONT_B, ST_FRONT, ST_FRONT_BLINK], back: [ST_BACK_A, ST_BACK_B, ST_BACK, ST_BACK] }, ST_PAL, ST_LINE, "tT"),
};

export const DEFS: PetDef[] = [seal, octo, turtle, hermit, seahorse, puffer, puffin, clown, star];
void half;
void tall;
void swap;
void PINKY;
void EYE;
