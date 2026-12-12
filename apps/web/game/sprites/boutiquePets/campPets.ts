// 캠핑장 데리고 다니는 펫 9종 (시안). kit.petSheet 14장: 옆 0·1 걷기 · 2 멈춤 · 3 깜빡 · 4·5 동작 · 앞 6·7 걷기 · 8 멈춤 · 9 깜빡 · 뒤 10·11 걷기 · 12·13 멈춤
import { petSheet, edit, rows, EYE, BLUSH, type PetDef, type Art, type Pal } from "./kit";

/** 줄들을 폭 w로 (오른쪽을 '.'로 채움 — 넘치면 오류) */
function A(w: number, r: readonly string[]): Art {
  return r.map((s, i) => {
    if (s.length > w) throw new Error(`줄 ${i} 길이 ${s.length} > ${w}: ${s}`);
    return s.padEnd(w, ".");
  });
}
const WH = 0xffffff;
const IDLE = [2, 2, 2, 3] as const;

// ════════ 1 도토리 다람쥐 (줄무늬 다람쥐) ════════
const SQ: Pal = { v: 0xf8dcaa, f: 0xc8844a, h: 0xe2a86a, l: 0x9a5c30, k: 0x4a2e1c, c: 0xfaeacc, t: 0xb47040, u: 0xdca066, x: 0x7a4626, e: EYE, w: WH, n: 0x5a2e2e, b: BLUSH, p: 0x8a5230, r: 0xa8683a, i: 0xf4b8a4, a: 0xc07a34, g: 0x6e4a26, q: EYE };
// 옆: 등줄은 몸 곡선을 따라 가늘게(위 밝은 털 → 검은 줄 → 크림 줄), 큰 꼬리는 몸 뒤로 크게 말아 올려 한 칸 띄우고 밝은 테(v)
const SQ_A = A(16, [
  "..vvv...........",
  ".vuuuv..........",
  "vuttuuv....rr...",
  "vutttuv...rihh..",
  "vutxtuv..fhhhhh.",
  ".vtxtuv..fcwecc.",
  "..vxtuv.hfkkbccn",
  "...vtuvhhhfcccc.",
  "....vvkkkkfccc..",
  ".....fcccccfff..",
  ".....lfffffll...",
  ".....pp....pp...",
]);
const SQ_B = rows(SQ_A, { 0: "...vvv..........", 1: "..vuuuv.........", 2: ".vuttuuv...rr...", 3: ".vutttuv..rihh..", 11: "......pp..pp...." });
const SQ_SIT = rows(SQ_A, { 10: ".....lfffffll...", 11: ".....ppp..ppp..." });
const SQ_BLINK = edit(SQ_SIT, [[11, 5, "q"], [12, 5, "q"]]);
// 동작: 앞발로 도토리를 들고 오물오물 (5는 볼이 빵빵하고 도토리가 한 칸 내려감)
const SQ_EAT = rows(SQ_SIT, { 7: "...vtuvhhhfccpgg", 8: "....vvkkkkfccpaa", 9: ".....fcccccff.a." });
const SQ_EAT2 = rows(SQ_SIT, { 5: ".vtxtuv..fcqecc.", 6: "..vxtuv.hfkkbbcn", 7: "...vtuvhhhfcccc.", 8: "....vvkkkkfccpgg", 9: ".....fcccccffpaa" });
const SQ_F = A(12, [
  "..........xt",
  "..rr....rrtu",
  ".rihhkkhhirt",
  ".fcchkkhccf.",
  ".fkweffwekf.",
  "cccbcnncbccc",
  ".cccccccccc.",
  "..fccccccf..",
  "..fkcccckf..",
  "..lfccccfl..",
  "..p.p..p.p..",
]);
const SQ_F_B = rows(SQ_F, { 9: "..lfccccpl..", 10: "..p.p....p.." });
const SQ_F_A = rows(SQ_F, { 9: "..lpccccfl..", 10: "..p....p.p.." });
const SQ_F_BLINK = edit(SQ_F, [[3, 4, "q"], [4, 4, "q"], [7, 4, "q"], [8, 4, "q"]]);
// 뒷모습: 커다란 꼬리가 등 가운데로 솟고, 양옆으로 줄무늬가 보인다
const SQ_BK = A(12, [
  "............",
  "..rr....rr..",
  ".rrhhhhhhrr.",
  ".fhhhvvhhhf.",
  ".fkvuuuuvkf.",
  ".fkvuttuvkf.",
  ".fkvuttuvkf.",
  ".fkcvuuvckf.",
  "..lfvuuvfl..",
  "..llfvvfll..",
  "..p.p..p.p..",
]);
const SQ_BK_A = rows(SQ_BK, { 10: "..p.p....p.." });
const SQ_BK_B = rows(SQ_BK, { 10: "..p....p.p.." });
const SQ_BK_SIT2 = rows(SQ_BK, { 3: ".fhhvvhhhhf.", 4: ".fkvuuuvkcf.", 5: ".fkvutuuvkf." });

// ════════ 2 아기 꽃사슴 ════════
const FA: Pal = { f: 0xbc7440, h: 0xdc9660, l: 0x8c4e26, s: 0xfff6e8, c: 0xf6e2c4, r: 0x9c5a2e, i: 0xf6bcac, e: EYE, w: WH, n: 0x3a2420, t: 0xfffaf2, p: 0x4a3020, b: BLUSH, q: EYE };
const FA_A = A(15, [
  "...............",
  "........rr.....",
  "........rihh...",
  ".........ffhhf.",
  ".........fwefcc",
  ".........fbffcn",
  "..t......ffcc..",
  "..thffhfhfff...",
  "...fsfsffsff...",
  "...lcfsccfcl...",
  "...l.l...l.l...",
  "...l.l...l.l...",
  "...p.p...p.p...",
]);
const FA_B = rows(FA_A, { 10: "...l.l...l.l...", 11: "....ll...ll....", 12: "....pp...pp...." });
const FA_SIT = A(15, [
  "...............",
  "...............",
  "........rr.....",
  "........rihh...",
  ".........ffhhf.",
  ".........fwefcc",
  ".........fbffcn",
  "..t......ffcc..",
  "..thffhfhfff...",
  "...fsfsffsff...",
  "...ffsffsfff...",
  "...lcccccccl...",
  "..ppl.....lpp..",
]);
const FA_BLINK = edit(FA_SIT, [[11, 5, "f"], [10, 5, "q"], [11, 6, "q"]]);
// 동작: 웅크렸다(4) 폴짝(5 — 다리를 모으고 공중)
const FA_CROUCH = rows(FA_SIT, { 12: "...pl.....lp..." });
const FA_JUMP = A(15, [
  "...............",
  "........rr.....",
  "........rihh...",
  ".........ffhhf.",
  ".........fwefcc",
  ".........fbffcn",
  ".t.......ffcc..",
  "..thffhfhfff...",
  "...fsfsffsff...",
  "...lcfsccfcl...",
  "...ll.....ll...",
  "....p.....p....",
  "...............",
]);
const FA_F = A(12, [
  "............",
  "............",
  "rri.hhhh.irr",
  ".rifhhhhfir.",
  "..ffeffeff..",
  "..fbfccfbf..",
  "...fcnncf...",
  "...hfccfh...",
  "..hfsccsfh..",
  "..lfccccfl..",
  "..l.l..l.l..",
  "..l.p..l.l..",
  "..p....p.p..",
]);
const FA_FW = (a: Art) => edit(a, [[4, 4, "w"], [7, 4, "w"]]);
const FA_F_A = FA_FW(FA_F);
const FA_F_B = FA_FW(rows(FA_F, { 11: "..l.l..p.l..", 12: "..p.p....p.." }));
const FA_F_SIT = FA_FW(rows(FA_F, { 10: ".lfffccfffl.", 11: ".lccccccccl.", 12: ".pp......pp." }));
const FA_F_BLINK = rows(FA_F_SIT, { 4: "..fqqffqqf.." });
const FA_BK = A(12, [
  "............",
  "............",
  "rri.hhhh.irr",
  ".rrfhhhhfrr.",
  "..ffhhhhff..",
  "..fffhhfff..",
  "...ffffff...",
  "..hsfhhfsh..",
  "..fsfttfsf..",
  "..lfftttfl..",
  "..l.l..l.l..",
  "..l.l..p.l..",
  "..p.p....p..",
]);
const FA_BK_B = rows(FA_BK, { 11: "..l.p..l.l..", 12: "..p....p.p.." });
const FA_BK_SIT = rows(FA_BK, { 10: ".lffftttffl.", 11: ".lfffffffffl".slice(0, 12), 12: ".pp......pp." });
const FA_BK_SIT2 = edit(FA_BK_SIT, [[6, 8, "t"], [5, 8, "f"], [4, 2, "h"], [2, 2, "."], [1, 2, "r"]]);

// ════════ 3 아기 멧돼지 (꽃돼지 줄무늬) ════════
const BO: Pal = { f: 0xa06c44, h: 0xc08a5c, l: 0x74502e, s: 0xf2dcae, n: 0xf2a6a4, o: 0x9a4a50, r: 0x6a4428, i: 0xe8a090, e: EYE, w: WH, b: BLUSH, p: 0x4a3220, t: 0x6a4a2e, x: 0x4a3220, q: EYE, d: [0x8a6a44, 255], g: [0xb08c5c, 255] };
// 옆: 세모 귀 · 앞으로 튀어나온 주둥이와 분홍 코 · 꼬불 꼬리 · 짧은 다리 넷 · 줄무늬는 등 곡선 따라 (끝이 아래로 휨)
const BO_A = A(16, [
  "................",
  "..........r.....",
  "....hhhhh.rr....",
  "..hhssssshrih...",
  "xhsfffffffsfhh..",
  "x.fffsssssfffwe.",
  ".xfsfffffffsfbnn",
  ".lfssssssfffffno",
  "..lfffffffffl...",
  "...l.l....l.l...",
  "...p.p....p.p...",
]);
const BO_B = rows(BO_A, { 4: ".hsfffffffsfhh..", 5: "xxfffsssssfffwe.", 6: "..fsfffffffsfbnn", 9: "..l...l..l...l..", 10: "..p...p..p...p.." });
const BO_SIT = rows(BO_A, { 9: "...llllllllll...", 10: "..pp......pp...." });
const BO_BLINK = edit(BO_SIT, [[13, 5, "q"], [14, 5, "q"]]);
/** 머리(x0 칸부터, 다리 줄 위만)를 dy줄 아래로 — 코를 땅에 박는 동작 */
function headDown(a: Art, x0: number, dy: number, lastRow: number): Art {
  const g = a.map((r) => [...r]);
  for (let y = lastRow; y >= 0; y--)
    for (let x = x0; x < g[0].length; x++) {
      const ch = a[y][x];
      if (y + dy < g.length) g[y + dy][x] = ch;
      if (y < dy) g[y][x] = ".";
      else if (y - dy >= 0 && y - dy <= lastRow) g[y][x] = a[y - dy][x];
    }
  return g.map((r) => r.join(""));
}
// 동작: 코를 땅에 박고 흙 파기 (흙가루 d·g는 테 없이)
const BO_DIG = edit(headDown(rows(BO_A, { 9: "...l.l..........", 10: "...p.p.........." }), 11, 2, 8), [[15, 10, "d"], [14, 10, "g"]]);
const BO_DIG2 = edit(headDown(rows(BO_A, { 9: "...l.l..........", 10: "...p.p.........." }), 11, 2, 8), [[15, 9, "g"], [13, 10, "d"], [15, 10, "d"]]);
const BO_F0 = A(12, [
  "............",
  ".rr......rr.",
  ".rihhhhhhir.",
  ".fhhhhhhhhf.",
  ".fweffffwef.",
  ".fbfnnnnfbf.",
  ".fffnoonfff.",
  "..ffffffff..",
  ".hsffffffsh.",
  ".lffffffffl.",
  ".p.p....p.p.",
]);
const BO_F_A = rows(BO_F0, { 10: ".p.p.....p.." });
const BO_F_B = rows(BO_F0, { 10: "..p....p.p.p".slice(0, 12) });
const BO_F_SIT = rows(BO_F0, { 9: ".lffffffffl.", 10: ".pp......pp." });
const BO_F_BLINK = rows(BO_F_SIT, { 4: ".fqqffffqqf." });
const BO_BK = A(12, [
  "............",
  ".rr......rr.",
  ".rrhhhhhhrr.",
  ".fhhhhhhhhf.",
  ".fhshhhhshf.",
  ".fsfsffsfsf.",
  ".fsfsffsfsf.",
  ".fsfsffsfsf.",
  "..sfsttsfs..",
  "..lfflxffl..",
  ".p.p....p.p.",
]);
const BO_BK_A = rows(BO_BK, { 10: ".p.p.....p.." });
const BO_BK_B = rows(BO_BK, { 10: "..p....p.p.p".slice(0, 12) });
const BO_BK_SIT = rows(BO_BK, { 10: ".pp......pp." });
const BO_BK_SIT2 = rows(BO_BK_SIT, { 8: "..sfstsfsf..".slice(0, 12), 9: "..lflxfffl.." });

// ════════ 4 꼬마 비버 ════════
const BV: Pal = { i: 0xd8a080, f: 0x9a6438, h: 0xbc8250, l: 0x6e4424, c: 0xe4c49a, n: 0x2a1a14, k: 0xf8c870, t: 0x5e4c48, u: 0x82706a, e: EYE, w: WH, b: BLUSH, p: 0x4a2c18, r: 0x7a4a26, g: 0x9a7040, j: 0xcca472, v: 0x72b04c, d: [0xd8b080, 255], q: EYE };
const BV_A = A(15, [
  "...............",
  "..........rr...",
  "......hhhhrih..",
  ".....hhhhhhhhh.",
  "....hfffffhhweh",
  "....ffffffhcbcc",
  "....fffffffcccn",
  "...lffffffffcck",
  "uttlfffffffff..",
  "tuttllffffll...",
  "...pp.....pp...",
]);
const BV_B = rows(BV_A, { 8: "tutlfffffffff..", 9: "uttullffffll...", 10: "....pp...pp...." });
const BV_SIT = rows(BV_A, { 9: "tuttlllfflll...", 10: "...ppp...ppp..." });
const BV_BLINK = edit(BV_SIT, [[12, 4, "h"], [13, 4, "q"], [12, 4, "q"]]);
// 동작: 앉아서 나뭇가지(잎 하나)를 두 손으로 들고 갉작갉작 (나무 부스러기 d는 테 없이)
const BV_GNAW = A(15, [
  "...............",
  "..........rr...",
  ".......hhhhrh..",
  "......hhhhhhhh.",
  ".....hfffffhwe.",
  ".....ffffffhbcn",
  "....fffffffccck",
  "....fffffffpgjg",
  "uttlffffffpgv..",
  "tuttlfffffll...",
  "...ppp....pp...",
]);
const BV_GNAW2 = rows(BV_GNAW, { 6: "....fffffffccck", 7: "....ffffffpjgjd", 8: "uttlfffffpgjv..", 9: "tuttlfffffll..d" });
const BV_F0 = A(12, [
  "............",
  ".rr......rr.",
  ".rhhhhhhhhr.",
  ".fhhhhhhhhf.",
  ".fweffffwef.",
  ".fbfccccfbf.",
  ".ffccnnccff.",
  "..fcckkccf..",
  ".lfffccfffl.",
  ".lfhffffhfl.",
  ".p.p....p.p.",
]);
const BV_F_A = rows(BV_F0, { 10: ".p.p.....p.." });
const BV_F_B = rows(BV_F0, { 10: "..p....p.p.." });
const BV_F_SIT = rows(BV_F0, { 9: "lffhffffhffl", 10: "pp.p....p.pp" });
const BV_F_BLINK = rows(BV_F_SIT, { 4: ".fqqffffqqf." });
const BV_BK = A(12, [
  "............",
  ".rr......rr.",
  ".rhhhhhhhhr.",
  ".fhhhhhhhhf.",
  ".ffhhhhhhff.",
  ".ffffffffff.",
  ".ffffffffff.",
  ".lffffffffl.",
  "..llttttll..",
  ".p.tuttut.p.",
  "...tutuut...",
]);
const BV_BK_A = rows(BV_BK, { 9: ".p.tuttut...", 10: "...tutuut.p." });
const BV_BK_B = rows(BV_BK, { 9: "...tuttut.p.", 10: ".p.tutuut..." });
const BV_BK_SIT2 = rows(BV_BK, { 8: "..lltttll...", 9: ".p.ttutt..p.".slice(0, 12), 10: "..tutuut...." });

// ════════ 5 토란잎 청개구리 ════════
// 풀밭과 안 섞이게: 잎은 푸른 기 도는 토란잎(청록·밝은 잎맥)에 자줏빛 줄기, 개구리는 노란 기 연두. 잎 가장자리와 머리 사이 한 줄 비움
const FR: Pal = { g: 0x2f8f78, j: 0x5cbc9a, v: 0xa6e6cc, s: 0x9a5c84, f: 0x9ade3e, h: 0xccf27a, l: 0x5aa82a, c: 0xf6f8cc, e: EYE, w: WH, b: BLUSH, p: 0x7cc834, y: 0xfaf0b4, z: 0xfffbe0, q: EYE };
// 옆: 머리는 동그란 돔 (눈이 머리 위 앞쪽에 볼록), 등은 둥글게
const FR_A = A(13, [
  ".....jjjj....",
  "...jjgvggjj..",
  "..jggggvgggj.",
  ".jgvgggggvggj",
  ".g.g.....s.g.",
  ".......hh.s..",
  ".....hhwehs..",
  "....hffeefp..",
  "...hfffffbf..",
  "..lfffffffcc.",
  ".llffffffccc.",
  ".lllfflfccl..",
  "pp.pp...pp...",
]);
// 폴짝: 몸과 잎이 1줄 떠오르고 뒷다리를 뒤로 쭉
const FR_B = A(13, [
  "....jjjj.....",
  "..jjgvggjj...",
  ".jggggvgggj..",
  "jgvgggggvggj.",
  "g.g.....s.g..",
  "......hh.s...",
  "....hhwehs...",
  "...hffeefp...",
  "..hfffffbf...",
  ".lfffffffcc..",
  "llffffffccc..",
  "pp.fflfccl...",
  ".....pp.pp...",
]);
const FR_BLINK = edit(FR_A, [[7, 6, "h"], [8, 6, "h"], [6, 7, "q"], [7, 7, "q"]]);
// 동작: 목 풍선 부풀리기 (4 반쯤 · 5 빵빵)
const FR_PUFF1 = rows(FR_A, { 8: "...hfffffbyy.", 9: "..lfffffffyy." });
const FR_PUFF2 = rows(FR_A, { 7: "....hffeefpz.", 8: "...hfffffbyyz", 9: "..lfffffffyyy", 10: ".llffffffcyy." });
const FR_F0 = A(12, [
  "...jjjjjj...",
  ".jjggvgggjj.",
  "jggggvggggjj",
  "gjvgggggvgsg",
  ".g.g....g.sg",
  "..hhh..hhhs.",
  "..hwe..hwes.",
  ".ffeffffeefp",
  ".fbffffffbfp",
  "..fccccccf..",
  ".lfccccccfl.",
  "llf.fccf.fll",
  "pp........pp",
]);
const FR_F_B = rows(FR_F0, { 11: ".lf.fccf.fl.", 12: ".pp......pp." });
const FR_F_BLINK = rows(FR_F0, { 6: "..hqq..hqqs.", 7: ".ffffffffffp" });
const FR_BK = A(12, [
  "...jjjjjj...",
  ".jjggvgggjj.",
  "jjggggvggggj",
  "gsgvgggggvjg",
  "gs.g....g.g.",
  ".shhh..hhh..",
  ".shhhhhhhh..",
  "pffhhhhhhff.",
  "pfffhhhhfff.",
  "..ffffffff..",
  ".lffffffffl.",
  "llfflfflffll",
  "pp........pp",
]);
const FR_BK_B = rows(FR_BK, { 11: ".lfflfflffl.", 12: ".pp......pp." });
// 뒤 멈춤: 엉덩이를 깔고 앉아 뒷다리를 양옆으로 접는다 (13은 잎이 살랑)
const FR_BK_SIT = rows(FR_BK, { 9: ".lffffffffl.", 10: "llffffffffll", 11: "lllffllfflll", 12: "pp.pp..pp.pp" });
const FR_BK_SIT2 = rows(FR_BK_SIT, { 0: "....jjjjjj..", 1: "..jjggvgggjj", 2: ".jjggggvgggj", 3: ".gsgvgggggvg", 4: ".gs.g....g.g" });

// ════════ 6 노란목도리담비 ════════
const MA: Pal = { k: 0x2e2622, d: 0x5a4a40, f: 0xc68a40, h: 0xe2ac5e, l: 0x94602c, y: 0xfcc832, z: 0xfff08a, w: 0xf6ecda, e: EYE, g: WH, n: 0x140e0c, r: 0x2e2622, i: 0xc8a070, t: 0x2a2220, u: 0x544640, p: 0x241c18, b: BLUSH, q: 0x8a7a70 };
const MA_A = A(16, [
  "................",
  "u...........ri..",
  "ut.........kkkk.",
  "ut........kkdgek",
  ".t....hhhhhkkkkn",
  "..tthffffffyyzw.",
  "...tfffffffyyy..",
  "...lffffffffyl..",
  "...pp......pp...",
  "..p..p....p..p..",
]);
const MA_B = rows(MA_A, { 1: "............ri..", 2: "u..........kkkk.", 3: "ut........kkdgek", 8: "....pp....pp....", 9: "....p.p..p.p...." });
const MA_SIT = rows(MA_A, { 8: "...ppp....ppp...", 9: "................" });
const MA_BLINK = edit(MA_SIT, [[13, 3, "q"], [14, 3, "q"]]);
// 동작: 뒷발로 벌떡 서서 두리번 (4 오른쪽 · 5 뒤돌아 왼쪽)
const MA_UP = A(16, [
  "........ri......",
  ".......kkkk.....",
  "......kkdgekn...",
  ".......kwww.....",
  "......hyzzy.....",
  "......fyyyyp....",
  ".....ffyyyyp....",
  "..t..fffyyf.....",
  ".tt.lffffl......",
  "tt..pp..pp......",
]);
const MA_UP2 = rows(MA_UP, { 0: "......ir........", 1: ".....kkkk.......", 2: "...nkegdkk......", 3: ".....wwwk......." });
const MA_F0 = A(12, [
  "............",
  "..rr....rr..",
  "..rikkkkir..",
  "..kkkkkkkk..",
  "..kgekkgek..",
  "..kkdnndkk..",
  "...wwwwww...",
  "..fyyzzyyf.t",
  "..fyyyyyyftu",
  "..lfyyyyflt.",
  "..p.p..p.p..",
]);
const MA_F_A = rows(MA_F0, { 10: "..p.p....p.." });
const MA_F_B = rows(MA_F0, { 10: "..p....p.p.." });
const MA_F_BLINK = rows(MA_F0, { 4: "..kqqkkqqk.." });
const MA_BK = A(12, [
  "............",
  "..rr....rr..",
  "..rrkkkkrr..",
  "..kkkkkkkk..",
  "..kkkkkkkk..",
  "...kkkkkk...",
  "..fhhhhhhf..",
  "..fffhhfff..",
  "..lfftufll..",
  "..p..tu..p..",
  ".....ut.....",
]);
const MA_BK_A = rows(MA_BK, { 9: "..p..tu.....", 10: ".....ut..p.." });
const MA_BK_B = rows(MA_BK, { 9: ".....tu..p..", 10: "..p..ut....." });
const MA_BK_SIT2 = rows(MA_BK, { 9: "..p..tu..p..", 10: "......ut...." });

// ════════ 7 아기 삵 ════════
// 집고양이와 다르게: 회갈색 바탕 짙은 점박이, 눈 안쪽에서 이마로 오르는 흰 줄, 호박색 눈, 귀 뒤 흰 점, 굵은 고리 꼬리 끝은 검정
const WC: Pal = { f: 0xb49c7a, h: 0xd0bc98, l: 0x86704f, z: 0x5a4432, w: 0xfaf6ea, e: EYE, a: 0xe0a840, n: 0xd08878, r: 0x6e5a44, i: 0xe8c8b0, s: 0xfaf6ea, t: 0xa88e6c, k: 0x3e3024, x: 0x2a2018, p: 0x8a7458, b: BLUSH, q: EYE, c: 0xeee2c8 };
const WC_A = A(15, [
  "...............",
  "........r..r...",
  ".xx.....rihir..",
  ".tt.....fhzhhf.",
  ".kk.....fwaeff.",
  "..tt.hhhffbwcn.",
  "..kkfzfzfzffcc.",
  "...tfzffzffzfc.",
  "....ffzffzfff..",
  "....lllllllll..",
  "....l.f...l.f..",
  "....l.p...l.p..",
]);
const WC_B = rows(WC_A, { 2: "xx......rihir..", 3: ".tt.....fhzhhf.", 10: ".....lf....lf..", 11: ".....pp....pp.." });
const WC_SIT = rows(WC_A, { 9: "....llllllllll.", 10: "....ll.....ll..", 11: "....pp.....pp.." });
const WC_BLINK = edit(WC_SIT, [[10, 4, "q"], [11, 4, "q"]]);
// 동작: 몸을 낮추고 엉덩이 씰룩 (4·5 엉덩이·꼬리 끝이 좌우로)
const WC_HUNT = A(15, [
  "...............",
  "...............",
  ".xx............",
  "..tt...........",
  "...kkhhh.......",
  "....tfzfzhr..r.",
  "....fzffzfrihr.",
  ".....ffzffhzhhf",
  ".....lfzffwaeff",
  ".....l.lllbwcn.",
  ".....l.l.lc....",
  ".....p.ppp.....",
]);
const WC_HUNT2 = rows(WC_HUNT, { 2: "..xx...........", 3: "...tt..........", 4: "...kkhhh.......", 5: "...tfzfzhhr..r." });
const WC_F0 = A(12, [
  "............",
  "..r......r..",
  ".rir....rir.",
  ".fhhzhhzhhf.",
  ".faefwwfeaf.",
  ".fbfwnnwfbf.",
  "..fcwwwwcf..",
  "..hfccccfhkt",
  "..fzcccczft.",
  "..lfzccfzlk.",
  "..l.p..p.lx.",
]);
const WC_F_A = rows(WC_F0, { 10: "..l.p..l..x." });
const WC_F_B = rows(WC_F0, { 10: "..l..p.p..x." });
const WC_F_SIT = rows(WC_F0, { 9: ".lfzcccczflk", 10: ".pp.p..p.ppx" });
const WC_F_BLINK = rows(WC_F_SIT, { 4: ".fqqfwwfqqf." });
const WC_BK = A(12, [
  "............",
  "..r......r..",
  ".rsr....rsr.",
  ".fhzhhhhzhf.",
  ".ffzhhhhzff.",
  "..ffzffzff..",
  "..hzfzzfzh..",
  "..fzftkfzf..",
  "..lffktffl..",
  "..l..tk..l..",
  "..p..xx..p..",
]);
const WC_BK_A = rows(WC_BK, { 10: "..p..xx....." , 9: "..l..tk..p.." });
const WC_BK_B = rows(WC_BK, { 10: ".....xx..p..", 9: "..p..tk..l.." });
const WC_BK_SIT2 = rows(WC_BK, { 9: "..l...tk.l..", 10: "..p...xx.p.." });

// ════════ 8 흰머리 오목눈이 (나는 펫) ════════
const TT: Pal = { w: WH, s: 0xeceef6, g: 0xc8ccdc, k: 0x2c2834, m: 0xe0a0b4, n: 0xb88a96, e: EYE, b: BLUSH, y: 0x4a4048, t: 0x2c2834, u: 0xf2f2f8, q: EYE };
const TT_A = A(14, [
  "..............",
  "........www...",
  ".......swwwww.",
  "......kmwwwew.",
  "......kmmwwbwy",
  "...tttkmmswww.",
  "ttu...skssss..",
  ".......gsss...",
]);
const TT_B = rows(TT_A, { 0: "......kk......", 1: "......kmwww...", 2: ".......mwwwww.", 3: "......swwwwew.", 4: "......smswwbwy", 5: "...ttt.sssww..", 6: "ttu...sssss..." });
const TT_BLINK = edit(TT_A, [[12, 3, "w"], [11, 3, "q"], [12, 3, "q"]]);
// 동작: 날개를 쫙 펴고 콩콩
const TT_SPREAD = rows(TT_A, { 0: ".....k........", 1: "....kmk.www...", 2: "...kmmkswwwww.", 3: "..kmmk.swwwew.", 4: "......kswwbwy." .padEnd(14, "."), 5: "...tttkmswww..", 6: "ttu...sssss..." });
const TT_SPREAD2 = rows(TT_SPREAD, { 3: "..kmmk.swwwqw." });
const TT_F0 = A(11, [
  "...wwwww...",
  "..wwwwwww..",
  ".wwewwweww.",
  "kwbwwywwbwk",
  "kmwwwwwwwmk",
  "kmswwwwwsmk",
  ".ksssssssk.",
  "..gsssssg..",
  ".....t.....",
  ".....t.....",
]);
const TT_F_B = rows(TT_F0, { 1: "k.wwwwwww.k", 2: "kmwewwwewmk", 3: ".wbwwywwbw.", 4: ".swwwwwwws.", 5: ".sswwwwwss." });
const TT_F_BLINK = rows(TT_F0, { 2: ".wqqwwwqqw." });
const TT_BK = A(11, [
  "...wwwww...",
  "..wwwwwww..",
  ".wwwwwwwww.",
  "kwwwwwwwwwk",
  "kmkkkkkkkmk",
  "kmmkkkkkmmk",
  ".kmmkkkmmk.",
  "....ktk....",
  ".....t.....",
  ".....t.....",
]);
const TT_BK_B = rows(TT_BK, { 2: "kwwwwwwwwwk", 3: "kmwwwwwwwmk", 4: ".kkkkkkkkk.", 5: "..mkkkkkm..", 6: "..mmkkkmm.." });

// ════════ 9 꼬마 두더지 ════════
const ML: Pal = { k: 0x403a54, h: 0x625c7c, l: 0x2a2638, n: 0xf490ac, m: 0xd8688a, p: 0xf6b4be, w: 0xe8e4f6, b: BLUSH, d: 0x8a6644, u: 0xb08a5c, v: 0x5e4630, q: 0x9a94b8, j: 0x7cb850 };
// 옆: 뾰족 주둥이 끝에 분홍 별 코, 큰 분홍 앞발을 앞으로 쭉, 짧은 꼬리
const ML_A = A(15, [
  "...............",
  "...............",
  "....hhhhh......",
  "..hhhhhhhhh....",
  ".hkkkkkkkkkh...",
  ".kkkkkkkkkwkkn.",
  "mkkkkkkkkkbkkmn",
  ".lkkkkkkkkkkkn.",
  "..llllllllpppp.",
  "..pp......ppp..",
]);
const ML_B = rows(ML_A, { 8: "..llllllllll...", 9: "...pp...pppp..." });
const ML_SIT = rows(ML_A, { 8: "..lllllllllpp..", 9: "..pp.....ppp..." });
const ML_BLINK = edit(ML_SIT, [[10, 5, "q"], [9, 5, "q"]]);
const ML_HOLE = A(15, [
  "..............",
  "..............",
  "..............",
  "..............",
  "..............",
  "..............",
  "......j.......",
  ".....uuuu.....",
  "...uudvudu....",
  "..vdudvddvd...",
]);
const ML_PEEK = A(15, [
  "..............",
  "..............",
  "..............",
  "......hhh.....",
  ".....hkkkh....",
  ".....kwkwk....",
  ".....kbnbk....",
  ".....pmnmp....",
  "...uudvudu....",
  "..vdudvddvd...",
]);
const ML_F0 = A(12, [
  "............",
  "...hhhhhh...",
  "..hkkkkkkh..",
  ".kkwkkkkwkk.",
  ".kbkknnkkbk.",
  ".kkknmmnkkk.",
  "ppkkknnkkkpp",
  "ppkkkkkkkkpp",
  "..lkkkkkkl..",
  "..pp....pp..",
]);
const ML_F_A = rows(ML_F0, { 9: "..pp.....p.." });
const ML_F_B = rows(ML_F0, { 9: "..p.....pp.." });
const ML_F_BLINK = rows(ML_F0, { 3: ".kkqkkkkqkk." });
const ML_BK = A(12, [
  "............",
  "...hhhhhh...",
  "..hhhhhhhh..",
  ".khhhhhhhhk.",
  ".kkhhhhhhkk.",
  ".kkkkkkkkkk.",
  "ppkkkkkkkkpp",
  "ppkkkkkkkkpp",
  "..lkkmmkkl..",
  "..pp.mm.pp..",
]);
const ML_BK_A = rows(ML_BK, { 9: "..pp.mm..p.." });
const ML_BK_B = rows(ML_BK, { 9: "..p..mm.pp.." });
const ML_BK_SIT2 = rows(ML_BK, { 8: "..lkkkmmkl..", 9: "..pp..mmpp.." });

const SQ_SHEET = petSheet({ side: [SQ_A, SQ_B, SQ_SIT, SQ_BLINK, SQ_EAT, SQ_EAT2], front: [SQ_F_A, SQ_F_B, SQ_F, SQ_F_BLINK], back: [SQ_BK_A, SQ_BK_B, SQ_BK, SQ_BK_SIT2] }, SQ, 0x4a2a14);
const FA_SHEET = petSheet({ side: [FA_A, FA_B, FA_SIT, FA_BLINK, FA_CROUCH, FA_JUMP], front: [FA_F_A, FA_F_B, FA_F_SIT, FA_F_BLINK], back: [FA_BK, FA_BK_B, FA_BK_SIT, FA_BK_SIT2] }, FA, 0x4a2410);
const BO_SHEET = petSheet({ side: [BO_A, BO_B, BO_SIT, BO_BLINK, BO_DIG, BO_DIG2], front: [BO_F_A, BO_F_B, BO_F_SIT, BO_F_BLINK], back: [BO_BK_A, BO_BK_B, BO_BK_SIT, BO_BK_SIT2] }, BO, 0x3e2616, "dg");

const BV_SHEET = petSheet({ side: [BV_A, BV_B, BV_SIT, BV_BLINK, BV_GNAW, BV_GNAW2], front: [BV_F_A, BV_F_B, BV_F_SIT, BV_F_BLINK], back: [BV_BK_A, BV_BK_B, BV_BK, BV_BK_SIT2] }, BV, 0x3a2210, "d");
const FR_SHEET = petSheet({ side: [FR_A, FR_B, FR_A, FR_BLINK, FR_PUFF1, FR_PUFF2], front: [FR_F0, FR_F_B, FR_F0, FR_F_BLINK], back: [FR_BK, FR_BK_B, FR_BK_SIT, FR_BK_SIT2] }, FR, 0x2a5a1e);
const MA_SHEET = petSheet({ side: [MA_A, MA_B, MA_SIT, MA_BLINK, MA_UP, MA_UP2], front: [MA_F_A, MA_F_B, MA_F0, MA_F_BLINK], back: [MA_BK_A, MA_BK_B, MA_BK, MA_BK_SIT2] }, MA, 0x1a1210);
const WC_SHEET = petSheet({ side: [WC_A, WC_B, WC_SIT, WC_BLINK, WC_HUNT, WC_HUNT2], front: [WC_F_A, WC_F_B, WC_F_SIT, WC_F_BLINK], back: [WC_BK_A, WC_BK_B, WC_BK, WC_BK_SIT2] }, WC, 0x3a2a1c);
const TT_SHEET = petSheet({ side: [TT_A, TT_B, TT_A, TT_BLINK, TT_SPREAD, TT_SPREAD2], front: [TT_F0, TT_F_B, TT_F0, TT_F_BLINK], back: [TT_BK, TT_BK_B, TT_BK, TT_BK_B] }, TT, 0x4a4658);
const ML_SHEET = petSheet({ side: [ML_A, ML_B, ML_SIT, ML_BLINK, ML_HOLE, ML_PEEK], front: [ML_F_A, ML_F_B, ML_F0, ML_F_BLINK], back: [ML_BK_A, ML_BK_B, ML_BK, ML_BK_SIT2] }, ML, 0x1c1828);

export const DEFS: PetDef[] = [
  {
    id: "tp_squirrel", map: "camp", kind: "pet", name: "도토리 다람쥐", price: 12000,
    desc: "등에 줄무늬가 선명한 다람쥐가 볼을 빵빵하게 채우고 따라와요. 쉬면 도토리를 꺼내 오물오물 먹어요.",
    look: "등 검정·크림 줄무늬, 빵빵한 볼, 크게 말린 꼬리, 도토리 오물오물",
    hover: 0, fps: 9, idleFps: 2, far: 1.8, pose: { idle: IDLE, act: [4, 5, 4, 5, 4, 5, 4, 5], actMs: 180, every: 7000 },
    ...SQ_SHEET,
  },
  {
    id: "tp_fawn", map: "camp", kind: "pet", name: "아기 꽃사슴", price: 18000,
    desc: "흰 점박이 아기 꽃사슴이 가는 다리로 사뿐사뿐 따라와요. 기분이 좋으면 제자리에서 폴짝 뛰어요.",
    look: "밤색에 흰 점박이, 옆으로 뻗은 큰 귀, 가는 다리, 하얀 꼬리",
    hover: 0, fps: 8, idleFps: 1.5, far: 1.9, pose: { idle: IDLE, act: [4, 5, 5, 4, 2], actMs: 200, every: 7500, lift: [0, 3, 4, 0, 0] },
    ...FA_SHEET,
  },
  {
    id: "tp_boar", map: "camp", kind: "pet", name: "아기 멧돼지", price: 13000,
    desc: "수박 줄무늬 아기 멧돼지가 종종걸음으로 따라와요. 쉴 때는 코로 땅을 파며 킁킁거려요.",
    look: "갈색에 크림 수박 줄무늬, 분홍 코, 코로 흙 파기",
    hover: 0, fps: 9, idleFps: 2, far: 1.8, pose: { idle: IDLE, act: [4, 5, 4, 5, 4, 5], actMs: 160, every: 6500 },
    ...BO_SHEET,
  },
  {
    id: "tp_beaver", map: "camp", kind: "pet", name: "꼬마 비버", price: 14000,
    desc: "넓적한 꼬리를 끌며 꼬마 비버가 뒤뚱뒤뚱 따라와요. 쉴 때는 나뭇가지를 두 손에 들고 갉작갉작 갉아요.",
    look: "통통한 갈색 몸, 주황 앞니, 비늘 무늬 넓적 꼬리, 나뭇가지 갉기",
    hover: 0, fps: 7, idleFps: 1.5, far: 1.8, pose: { idle: IDLE, act: [4, 5, 4, 5, 4, 5, 4, 5], actMs: 150, every: 7000 },
    ...BV_SHEET,
  },
  {
    id: "tp_frog", map: "camp", kind: "pet", name: "토란잎 청개구리", price: 10000,
    desc: "토란잎 우산을 쓴 청개구리가 폴짝폴짝 따라와요. 가끔 목 풍선을 빵빵하게 부풀려요.",
    look: "연두 청개구리, 토란잎 우산, 폴짝 걷기, 목 풍선",
    hover: 0, fps: 6, idleFps: 1.5, far: 1.8, pose: { idle: IDLE, act: [4, 5, 5, 4, 2, 4, 5, 5, 4], actMs: 260, every: 7000 },
    ...FR_SHEET,
  },
  {
    id: "tp_marten", map: "camp", kind: "pet", name: "노란목도리담비", price: 16000,
    desc: "샛노란 목도리를 두른 담비가 날렵하게 따라와요. 가끔 뒷발로 벌떡 서서 두리번거려요.",
    look: "검은 머리·꼬리, 샛노란 목·가슴, 길쭉한 몸, 뒷발로 서서 두리번",
    hover: 0, fps: 9, idleFps: 2, far: 1.9, pose: { idle: IDLE, act: [4, 4, 5, 5, 4, 4, 5, 5], actMs: 380, every: 7500 },
    ...MA_SHEET,
  },
  {
    id: "tp_wildcat", map: "camp", kind: "pet", name: "아기 삵", price: 17000,
    desc: "점박이 무늬에 굵은 줄무늬 꼬리를 가진 아기 삵이 살금살금 따라와요. 가끔 몸을 낮추고 엉덩이를 씰룩거려요.",
    look: "회갈색 점박이, 눈가 흰 줄·호박색 눈, 귀 뒤 흰 점, 굵은 고리 꼬리, 사냥 자세",
    hover: 0, fps: 8, idleFps: 1.5, far: 1.8, pose: { idle: IDLE, act: [4, 5, 4, 5, 4, 5, 4], actMs: 200, every: 7500 },
    ...WC_SHEET,
  },
  {
    id: "tp_tit", map: "camp", kind: "pet", name: "흰머리 오목눈이", price: 20000,
    desc: "눈송이처럼 하얗고 동그란 오목눈이가 어깨 높이로 포르르 날아 따라와요. 가끔 날개를 쫙 펴고 콩콩 뛰어요.",
    look: "동그란 흰 솜털 몸, 검은 콩 눈, 검정·분홍 날개, 길고 가는 꼬리 (나는 펫)",
    hover: 9, fps: 10, idleFps: 4, far: 1.7, pose: { idle: [2, 1, 2, 1, 3, 1], act: [4, 5, 4, 5, 4, 5], actMs: 150, every: 6500, lift: [0, 2, 0, 2, 0, 2] },
    ...TT_SHEET,
  },
  {
    id: "tp_mole", map: "camp", kind: "pet", name: "꼬마 두더지", price: 11000,
    desc: "분홍 별 코를 씰룩이며 꼬마 두더지가 종종 따라와요. 쉬다가 흙을 파고 쏙 들어갔다가 빼꼼 얼굴을 내밀어요.",
    look: "까만 벨벳 털, 분홍 별 코, 큰 분홍 앞발, 흙 파고 빼꼼",
    hover: 0, fps: 8, idleFps: 1.5, far: 1.8, pose: { idle: IDLE, act: [4, 4, 4, 4, 5, 5, 5, 4, 2], actMs: 320, every: 8000 },
    ...ML_SHEET,
  },
];
