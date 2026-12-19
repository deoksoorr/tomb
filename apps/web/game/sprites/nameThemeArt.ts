import type { NameThemeId } from "@tomb/protocol";
import { kstHour, parseAmbienceOverride, timePhase } from "@/lib/ambience";

// 12/17 반짝 공방 이름표 테마 18종 그림 (2차 시안 ~/Desktop/목요일작업/꾸밈샵전광판_1217/시안_이름표2차/스크립트/work/plates2.js drawPlate2를 옮김).
//  - 판 = 1px 도트(이름표 글자 Galmuri11 11px 기준), 장식 = 2px 도트. 화면 px 1:1로 굽고 게임이 이름표 배율만큼 키운다
//  - 움직임은 시각 t 대신 고리 위상 p(0~1)로 그린다 → NAME_THEME_FRAMES장을 한 텍스처에 가로로 구워 프레임만 넘긴다 (끝 프레임 → 첫 프레임이 이어진다)
//  - still = 멈춘 그림 (폰 발열 「낮음」·움직임 줄이기): 입자·흐르는 빛·광택·반짝이를 빼고 p = 0
// 게임(game/entities/NameStyleView)과 HTML(lib/nameStyle → components/ui/StyledName)이 같은 색 표를 쓴다.

/** 움직이는 테마 프레임 수 · 한 바퀴 (ms) */
// 12/17 운영자 「효과가 움직여야 한다」: 8장 → 20장(100ms마다), 모든 등급이 움직인다
export const NAME_THEME_FRAMES = 20;
/** 이름 하나 텍스처 한도 (바이트, RGBA) — 긴 이름은 프레임을 줄여 맞춘다 */
export const NAME_THEME_MAX_BYTES = 1024 * 1024;
export const NAME_THEME_LOOP_MS = 2000;
/** 이름 글자 크기 (px, Galmuri11 원래 크기) */
// 12/17 손질: Galmuri11은 12px에서 한 점 = 한 픽셀로 딱 떨어진다 (11px은 점이 반씩 걸쳐 뭉개졌다). 게임 이름 글자(GlyphAtlas)도 12px
export const NAME_THEME_FONT_PX = 12;
/** 판 높이 (px): 테두리 2 + 여백 1 + 외곽선 1 + 글자 11 + 외곽선 1 + 여백 1 + 테두리 2 */
export const NAME_THEME_PLATE_H = 19;
/** 판 위 끝 → 글자 기준선 (px) */
const TEXT_BASE = 15;
/** 판 밖 여백 (장식·입자·빛 무리 자리): 양옆 · 위 · 아래 */
export const NAME_THEME_MX = 26;
export const NAME_THEME_TOP = 28;
export const NAME_THEME_BOTTOM = 10;

type Pal = Readonly<Record<string, number>>;
export type NameThemeArt = {
  fill: number; light: number; edge: number; edge2: number; pal: Pal;
  side?: keyof typeof M; top?: keyof typeof M; topPal?: Pal;
  /** 글자 색 2~3단 (위→아래 띠, tgH면 왼→오 띠). 단마다 외곽선과 대비 4.5 이상 */
  tg?: readonly string[]; tgH?: readonly string[]; tgMove?: boolean;
  /** 글자 외곽선 1px (8방향 꽉 채움) */
  out: string;
  glow?: number; flow?: number;
  shine?: boolean; spark?: number;
  part?: "petal" | "bubble" | "snow" | "ember" | "spark" | "star" | "orbit" | "confetti";
  flick?: boolean; stripes?: boolean; aurora?: boolean; stars?: boolean; wave?: boolean; neon?: boolean;
};

// 장식 도트 그림 (왼쪽 것, 오른쪽은 뒤집는다). 글자 = 팔레트 칸, . = 비움 — 시안 그대로
const M = {
  laurel: ["...bb..", "..bab..", ".bba.b.", "..a.bab", ".bba.a.", "..a.bab", ".bba.a.", "..bab..", "...bb.."],
  scroll: ["..aaa..", ".abbba.", "ab.oba.", "ab..ba.", ".abba..", "...aaaa", "...abbb", "....aaa"],
  rod: [".cc", "aaa", "aba", "aba", "aba", "aba", "aba", "aaa", ".c.", "ccc", "ccc", ".c."],
  paw: [".b.b.", "b.b.b", ".....", ".aaa.", "aaaaa", "aaaaa", ".aaa."],
  lantern: ["..o..", ".ooo.", "obbbo", "obcbo", "obcbo", "obbbo", ".ooo.", "..o.."],
  branch: [".bb.....", "bwb..bb.", ".bb.bwb.", "..a..bb.", "...a.a..", "bb..aa..", "bwb..aaa", ".bb...aa"],
  norigae: ["..a..", ".aba.", "abcba", ".aba.", "..a..", "..c..", ".ccc.", ".cdc.", ".cdc.", ".c.c."],
  shell: ["...a...", "..aba..", ".abwba.", "abbabba", "ababa.a", ".aaaaa.", "..ccc.."],
  pillar: ["aaaaa", ".bbb.", ".bab.", ".bab.", ".bab.", ".bab.", ".bab.", ".bab.", "aaaaa", "ccccc"],
  spire: ["...w.", "...w.", "..wbw", "..bab", ".wbab", ".babb", "wbabb", "babbb", "aaaaa"],
  flame: ["..b...", "..bb..", ".bcb..", ".bccb.", "bcwcb.", "bcwwcb", ".bccb.", "..bb.."],
  gems: ["..a...", ".aba..", "abwba.", ".aba.a", "..a.aca", "....aca", ".....a."],
  arrow: ["...b..", "..bb..", ".bbbbb", "bbbbbb", ".bbbbb", "..bb..", "...b.."],
  ribbon: ["b.....", "bc....", ".bc...", ".bcb..", "..cbc.", "..bcbc", "...bcb", "....cb"],
  crystal: ["..w....", "..bw...", ".bbw.w.", ".bbwbw.", "bbbwbbw", "bbbwbbw", "abbwbba", ".aaaaa."],
  moon: ["..aaa..", ".aab...", "aab....", "aab..w.", "aab....", ".aab...", "..aaa.."],
  dragon: ["...aa...", ".aabba..", "abwbbba.", "abbbbbaa", ".aacbbba", "c..abbba", ".c..aaa.", "..c....."],
  wing: [".....aa", "....abb", "...abbw", "..abbbb", ".abbbba", "abbbba.", ".abba..", "..aa..."],
  t_gem: ["..a..", ".aba.", "abwba", ".aba."],
  t_bolt: [".aaa.", "abwba", ".aaa."],
  t_ears: ["a....", "aa...", "aba..", "abba.", "abbba"],
  t_pearl: ["..www..", ".wwbbw.", "wwbbbbw", "wbbbbba", ".abbba.", "..aaa.."],
  t_star: ["...w...", "...b...", "..bwb..", "bbwwwbb", "..bwb..", ".b...b."],
  t_flake: ["b.b.b", ".bwb.", "bwwwb", ".bwb.", "b.b.b"],
  t_bigGem: ["..aaa..", ".abwba.", "abbwbba", "acbbbca", ".acbca.", "..aca..", "...a..."],
  t_sign: ["a.....a", "a.....a"],
  t_orb: ["..c.c..", ".c.c.c.", "..www..", ".wbbbw.", ".bbbba.", "..aaa.."],
  t_crown: ["....c....", "....a....", "a..aaa..a", "aa.aba.aa", "abaabaaba", "abbbbbbba", "acbbcbbca", "aaaaaaaaa"],
} as const;

/** 시안 PLATES2 값 그대로 (shine 주기는 한 바퀴에 한 번으로 맞췄다) */
export const NAME_THEME_ART: Readonly<Record<NameThemeId, NameThemeArt>> = {
  marble: { fill: 0xbdb6a8, light: 0xd6d0c4, edge: 0x8a8478, edge2: 0xc9a24a, pal: { a: 0x7a5a1e, b: 0xd8b25a, w: 0xfff2c0, o: 0x3a2a10 }, side: "laurel", top: "t_gem", tg: ["#2a3040", "#06070a"], out: "#ffffff", shine: true },
  brass: { fill: 0x2a1a10, light: 0x4a2e1a, edge: 0xd8a84a, edge2: 0x8a5a22, pal: { a: 0x8a5a22, b: 0xf2c860, w: 0xfff4c8, o: 0x2a1a08 }, side: "scroll", top: "t_bolt", tg: ["#fff6d0", "#ffc840", "#d07a1a"], out: "#1a0c02", shine: true },
  hanji: { fill: 0xc9ad7c, light: 0xdcc49a, edge: 0x5a3a1a, edge2: 0xb08a5a, pal: { a: 0x4a2a10, b: 0x8a5a2a, c: 0xd83a3a, w: 0xffffff }, side: "rod", tg: ["#4a2408", "#120600"], out: "#fffaf0" },
  catear: { fill: 0x3a3040, light: 0x5a4a64, edge: 0x16101c, edge2: 0xff9ab8, pal: { a: 0x2a2030, b: 0xff9ab8, o: 0x16101c }, side: "paw", top: "t_ears", tg: ["#ffffff", "#ffb0cc", "#ff6a9e"], out: "#1a0c1e", spark: 1 },
  lantern: { fill: 0x1a2636, light: 0x2e3e54, edge: 0x0a0e16, edge2: 0x6affd8, pal: { o: 0x2a2a3a, b: 0x3a8a7a, c: 0x9affea }, side: "lantern", tg: ["#ffffff", "#7ff5dc", "#2ed0b0"], out: "#04161a", flick: true },
  cherry: { fill: 0x4a2a36, light: 0x7a4458, edge: 0x24121a, edge2: 0xffb8d0, pal: { a: 0x4a2414, b: 0xff9ac0, w: 0xffffff }, side: "branch", top: "t_star", topPal: { b: 0xff9ac0, w: 0xffffff }, tg: ["#ffffff", "#ffb0cc", "#ff5a96"], out: "#2a0614", shine: true, spark: 2, part: "petal" },
  saekdong: { fill: 0x1e1a2a, light: 0x2c2640, edge: 0x0e0c16, edge2: 0xffd25a, pal: { a: 0xd83a3a, b: 0xffd25a, c: 0x3aa8ff, d: 0x6ad86a }, side: "norigae", top: "t_gem", topPal: { a: 0xd83a3a, b: 0xffd25a, w: 0xffffff }, tgH: ["#ff6a6a", "#ffd040", "#4ab0ff"], out: "#0a0812", spark: 2, stripes: true },
  pearl: { fill: 0x0f3a5a, light: 0x2a6a96, edge: 0xe8f4ff, edge2: 0x6ad0f0, pal: { a: 0x8ac8e0, b: 0xf4fcff, w: 0xffffff, c: 0x2a6a8a }, side: "shell", top: "t_pearl", topPal: { a: 0xb8d8f0, b: 0xf4fcff, w: 0xffffff }, tg: ["#ffffff", "#a8ecff", "#3ab8e8"], out: "#041a2e", shine: true, spark: 2, part: "bubble" },
  redcarpet: { fill: 0x8a1420, light: 0xc02a3a, edge: 0xffd25a, edge2: 0x5a0a12, pal: { a: 0xb07a1e, b: 0xffd25a, c: 0x8a1420 }, side: "pillar", top: "t_star", topPal: { b: 0xffd25a, w: 0xffffff }, tg: ["#fff6d0", "#ffd04a", "#d88a1a"], out: "#2a0206", shine: true, spark: 2 },
  icepalace: { fill: 0x1c4a6e, light: 0x5aa8d8, edge: 0xe4f6ff, edge2: 0x8ad8ff, pal: { a: 0x5aa8d8, b: 0xbfe8ff, w: 0xffffff }, side: "spire", top: "t_flake", topPal: { b: 0xbfe8ff, w: 0xffffff }, tg: ["#ffffff", "#b8e8ff", "#4aa8f0"], out: "#041a30", shine: true, spark: 2, part: "snow" },
  ember: { fill: 0x2a120a, light: 0x5a220e, edge: 0xff8a3a, edge2: 0xffd25a, pal: { b: 0xff5a1a, c: 0xffb02a, w: 0xfff6c0 }, side: "flame", tg: ["#fff2b0", "#ffb030", "#ff5a1a"], out: "#1a0400", spark: 1, part: "ember", flick: true },
  jewel: { fill: 0x3a0e4a, light: 0x6a2486, edge: 0xffd25a, edge2: 0xff6ad8, pal: { a: 0xb07a1e, b: 0xff4a9a, w: 0xffffff, c: 0x4ad8ff }, side: "gems", top: "t_bigGem", topPal: { a: 0xffd25a, b: 0x4ad8ff, w: 0xffffff, c: 0x2a8ab0 }, tg: ["#ffffff", "#ff9ae8", "#e040d0"], out: "#1a0422", shine: true, spark: 3 },
  neonsign: { fill: 0x0e0a1e, light: 0x1a1230, edge: 0x4ff0ff, edge2: 0xff4fd8, pal: { b: 0xff4fd8 }, side: "arrow", top: "t_sign", topPal: { a: 0x6a6a7a }, tg: ["#ffffff", "#ffb8f0", "#ff5ad8"], out: "#12021a", glow: 0x4ff0ff, flow: 0xffffff, spark: 2, part: "spark", neon: true },
  aurora: { fill: 0x0e1a2e, light: 0x163050, edge: 0x8affb0, edge2: 0xb59bff, pal: { b: 0x8affb0, c: 0xb59bff }, side: "ribbon", top: "t_star", topPal: { b: 0x8affb0, w: 0xffffff }, tgH: ["#8affb0", "#6fe6ff", "#c0a8ff"], tgMove: true, out: "#04101e", glow: 0x6fe6c0, flow: 0xe0fff0, spark: 3, part: "star", aurora: true },
  crystal: { fill: 0x2a2050, light: 0x6a5ab0, edge: 0xe8e0ff, edge2: 0xa8f0ff, pal: { a: 0x6a5ab0, b: 0xc8b8ff, w: 0xffffff }, side: "crystal", top: "t_bigGem", topPal: { a: 0x8a7ad8, b: 0xd8ccff, w: 0xffffff, c: 0x6a5ab0 }, tg: ["#ffffff", "#d8ccff", "#9a80ff"], out: "#0c0628", shine: true, glow: 0xb8a8ff, flow: 0xffffff, spark: 4, part: "spark" },
  galaxy: { fill: 0x120c2e, light: 0x2a1a5a, edge: 0xb8a8ff, edge2: 0xffe07a, pal: { a: 0xffe07a, b: 0xfff4c0, w: 0xffffff }, side: "moon", top: "t_star", topPal: { b: 0xffe07a, w: 0xffffff }, tg: ["#ffffff", "#d4c8ff", "#9080ff"], out: "#06021a", glow: 0x8a7aff, flow: 0xffe07a, spark: 4, part: "orbit", stars: true },
  dragon: { fill: 0x0e2a2a, light: 0x1a4a44, edge: 0xffd25a, edge2: 0x3ac8a0, pal: { a: 0x1a6a5a, b: 0x3ac8a0, w: 0xffffff, c: 0xff5a3a }, side: "dragon", top: "t_orb", topPal: { a: 0xb07a1e, b: 0xffd25a, w: 0xfffbe0, c: 0xff7a3a }, tg: ["#fffbe0", "#ffd04a", "#e08a1a"], out: "#021410", shine: true, glow: 0x3ac8a0, flow: 0xffe07a, spark: 3, part: "ember", wave: true },
  crown: { fill: 0x3a2606, light: 0x7a5414, edge: 0xffe07a, edge2: 0xfff4c0, pal: { a: 0xb07a1e, b: 0xffe07a, w: 0xffffff }, side: "wing", top: "t_crown", topPal: { a: 0xb07a1e, b: 0xffe07a, c: 0xff3a6a }, tg: ["#ffffff", "#ffe070", "#e8a010"], out: "#1a0c00", shine: true, glow: 0xffd25a, flow: 0xffffff, spark: 4, part: "confetti" },
};

/** 움직이는 테마인지 (아니면 프레임 한 장) */
// 12/17: 모든 테마가 움직인다 (고급도 빛줄기 훑기 + 테두리 빛 숨쉬기)
export function nameThemeMoves(a: NameThemeArt): boolean {
  void a;
  return true;
}

/** 글자 그라데이션 색 (HTML·멈춘 그림 공용, 왼→오 또는 위→아래) */
export function nameThemeTextStops(a: NameThemeArt): readonly string[] {
  return a.tgH ?? a.tg ?? ["#ffffff", "#ffffff"];
}

/** 판 크기 (px): 글자 폭 tw */
export function nameThemePlateW(tw: number): number {
  return Math.ceil(tw) + 14;
}

/** 12/17 빛: 테마 빛 색 (없으면 안쪽 테두리 색) */
export function nameThemeGlowColor(a: NameThemeArt): number {
  return a.glow ?? a.edge2;
}
/** 글자 빛줄기가 지나갈 때 글자 색을 흰색 쪽으로 섞는 정도 (희귀·전설만. 대비 시험이 이 값으로 「빛 최대 순간」을 본다) */
export const NAME_THEME_SWEEP = 0.35;
/** WCAG 대비 */
function lum(c: readonly number[]): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function contrastRgb(a: readonly number[], b: readonly number[]): number {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** 빛줄기가 지나갈 때의 글자 색: 흰색 쪽으로 NAME_THEME_SWEEP만큼, 외곽선 대비가 4.5 아래로 떨어지면 덜 섞는다 (밝은 외곽선 = 어두운 글자는 거의 그대로) */
export function nameThemeSweepRgb(col: readonly number[], out: readonly number[]): number[] {
  for (let k = NAME_THEME_SWEEP; k > 0.001; k -= 0.05) {
    const m = col.map((v) => Math.round(v + (255 - v) * k));
    if (contrastRgb(m, out) >= 4.5) return m;
  }
  return [...col];
}
/** 빛줄기 위치 (12/17 2차: 한 바퀴(2초)에 두 번 = 1초 주기, 각 주기 앞 80% 동안 왼→오, 0~1 · 아니면 -1) */
export function nameThemeSweepAt(p: number): number {
  const u = (((p * 2) % 1) + 1) % 1;
  return u < 0.8 ? u / 0.8 : -1;
}
/** 빛줄기 굵기 (px, 판 위 진한 띠 폭) */
export const NAME_THEME_SWEEP_W = 8;

/**
 * 12/17 2차 운영자 「너무 티가 안 난다 · 투명도만 말고 움직여야」: 장식·글자 움직임 크기 (등급별, px)
 *  - wave = 글자 한 자씩 위아래 출렁 폭 · sideBob = 옆 장식 둥실 · topBob = 위 장식 떠오름 · topPulse = 위 장식 박동 (1 + 이 값까지 커짐)
 */
export const NAME_THEME_MOTION = {
  // 12/17 3차 운영자 「싼 이름 글자(무지개·불꽃)보다 확실히 더」: 고급도 장식이 2px 둥실·박동
  fine: { wave: 1, sideBob: 2, topBob: 2, topPulse: 0.15 },
  rare: { wave: 2, sideBob: 3, topBob: 3, topPulse: 0.2 },
  legend: { wave: 2, sideBob: 4, topBob: 4, topPulse: 0.25 },
} as const;
/** 장식 움직임 최대치 (칭호 자리 계산에 넣는다) */
const MOVE_MAX = { bob: 4, pulse: 0.25 };
/** 글자 k번째 자의 출렁 (px, 정수, 1초 주기로 차례로 = 물결) */
// 12/18 운영자 「이름 텍스트는 확실히 고정, 배경만 돌아가게」: 글자 물결은 없앴다 (늘 0). wave 값은 쓰지 않는다
export function nameThemeWaveDy(k: number, p: number, o: { legend: boolean; rare: boolean; still: boolean }): number {
  void k;
  void p;
  void o;
  return 0;
}
/** 장식 자리 움직임 (멈춤이면 0·1) */
export function nameThemeDecoMove(th: NameThemeArt, p: number, o: { legend: boolean; rare: boolean; still: boolean }): { sideDy: number; topDy: number; topScale: number } {
  if (o.still) return { sideDy: 0, topDy: 0, topScale: 1 };
  const m = NAME_THEME_MOTION[gradeOf(o)];
  const TAU = Math.PI * 2;
  const s2 = 0.5 + 0.5 * Math.sin(TAU * p * 2);
  void th;
  return {
    sideDy: Math.round(m.sideBob * Math.sin(TAU * p)),
    topDy: -Math.round(m.topBob * s2),
    topScale: 1 + m.topPulse * (0.5 + 0.5 * Math.sin(TAU * p * 2 + 1.2)),
  };
}
/** 밤 빛 배율 */
export const NAME_THEME_NIGHT_BOOST = 1.35;
type Grade = "fine" | "rare" | "legend";
const gradeOf = (o: { legend: boolean; rare: boolean }): Grade => (o.legend ? "legend" : o.rare ? "rare" : "fine");
/** 판 둘레 빛 크기(px)·세기 (등급별) */
// 12/17 2차: 빛 반경 자체가 맥동한다 (r0 ↔ r0 + grow px). 전설 5 ↔ 10
const HALO: Record<Grade, { r: number; grow: number; a: number; breathe: number }> = {
  fine: { r: 2, grow: 2, a: 0.45, breathe: 0.5 },
  rare: { r: 3, grow: 3, a: 0.65, breathe: 0.55 },
  legend: { r: 5, grow: 5, a: 0.85, breathe: 0.6 },
};
/** 숨쉬기 (멈춤이면 1) */
function breath(g: Grade, p: number, still: boolean): number {
  const b = HALO[g].breathe;
  return still || !b ? 1 : 1 - b + b * (0.5 + 0.5 * Math.sin(Math.PI * 2 * p * (g === "legend" ? 2 : 1)));
}

/** 네온 점멸: 켜짐/꺼짐 (한 바퀴에 세 번 깜빡, 멈춤이면 켜짐) */
export function nameThemeNeonOn(p: number, still: boolean): boolean {
  if (still) return true;
  return !((p >= 0.3 && p < 0.35) || (p >= 0.4 && p < 0.45) || (p >= 0.75 && p < 0.9));
}

/**
 * 판 바깥 둘레 빛(헤일로) 사각형 목록: 판 밖 1px 고리를 바깥으로 겹겹이 (모서리는 비스듬히 깎는다). 판보다 먼저(뒤 층에) 그린다.
 * 위쪽 고리는 칭호 자리(위 장식 높이)를 넘지 않는다. (x0, y0, W, H) = 판
 */
export function nameThemeHaloRects(th: NameThemeArt, x0: number, y0: number, W: number, H: number, p: number, o: { legend: boolean; rare: boolean; still: boolean; night?: boolean }): { x: number; y: number; w: number; h: number; col: number; a: number }[] {
  const g = gradeOf(o);
  const { a } = HALO[g];
  const br = breath(g, p, o.still);
  const r = HALO[g].r + Math.round(HALO[g].grow * (o.still ? 1 : (br - (1 - HALO[g].breathe)) / HALO[g].breathe));
  // 네온: 꺼지는 순간엔 둘레 빛도 거의 꺼진다
  const k = br * (o.night ? NAME_THEME_NIGHT_BOOST : 1) * (th.neon && !nameThemeNeonOn(p, o.still) ? 0.2 : 1);
  const col0 = nameThemeGlowColor(th);
  // 오로라·색동: 둘레 빛 색이 흐른다
  const flowCols = th.aurora ? [0x8affb0, 0x6fe6ff, 0xc0a8ff] : th.stripes ? [0xff6a6a, 0xffd25a, 0x6ad86a, 0x5aa8ff, 0xd86aff] : null;
  const colAt = (d: number) => (flowCols && !o.still ? flowCols[Math.floor(p * flowCols.length * 2 + d / 2) % flowCols.length] : col0);
  const topMax = nameThemeExtents(th).top;
  const out: { x: number; y: number; w: number; h: number; col: number; a: number }[] = [];
  for (let d = 1; d <= r; d++) {
    const al = Math.min(0.95, a * k * Math.pow(1 - (d - 1) / r, 1.6));
    const col = colAt(d);
    const cut = Math.max(0, d - 1);
    if (d <= topMax) out.push({ x: x0 + 1 - cut, y: y0 - d, w: W - 2 + 2 * cut, h: 1, col, a: al });
    out.push({ x: x0 + 1 - cut, y: y0 + H - 1 + d, w: W - 2 + 2 * cut, h: 1, col, a: al });
    out.push({ x: x0 - d, y: y0 + 1, w: 1, h: H - 2, col, a: al });
    out.push({ x: x0 + W - 1 + d, y: y0 + 1, w: 1, h: H - 2, col, a: al });
  }
  // 전설: 둘레 빛 위를 흐르는 밝은 빛 (판 테두리 흐름보다 한 겹 바깥)
  if (g === "legend" && !o.still) {
    const fc = th.flow ?? 0xffffff;
    const per = 2 * (W + H);
    // 12/17: 한 바퀴(2초)에 테두리를 두 번 돈다 · 꼬리 30px, 머리 16px은 두 겹 (두 갈래가 마주 돈다)
    const TL = 30;
    for (let t = 0; t < 2 * TL; t++) {
      const lap = t < TL ? 0 : per / 2;
      const tt = t % TL;
      const pp = ((p * 2 * per + lap - tt) % per + per) % per;
      const fa = Math.min(1, 1 - tt / TL);
      let x: number;
      let y: number;
      if (pp < W) [x, y] = [x0 + pp, y0 - 1];
      else if (pp < W + H) [x, y] = [x0 + W, y0 + pp - W];
      else if (pp < 2 * W + H) [x, y] = [x0 + W - 1 - (pp - W - H), y0 + H];
      else [x, y] = [x0 - 1, y0 + H - 1 - (pp - 2 * W - H)];
      if (y < y0 - topMax) continue;
      out.push({ x: Math.floor(x), y: Math.floor(y), w: 1, h: 1, col: fc, a: fa });
      // 머리 쪽은 한 겹 더 바깥에도 (굵게)
      if (tt < 16) {
        const ox = x < x0 ? -1 : x >= x0 + W ? 1 : 0;
        const oy = y < y0 ? -1 : y >= y0 + H ? 1 : 0;
        if (y + oy >= y0 - topMax) out.push({ x: Math.floor(x) + ox, y: Math.floor(y) + oy, w: 1, h: 1, col: fc, a: fa * 0.85 });
      }
    }
  }
  return out;
}

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
type Ctx = CanvasRenderingContext2D;

/** 색 섞기 (k: 0 = 그대로, 1 = to) */
function mixCol(a: number, to: number, k: number): number {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) + (((to >> sh) & 255) - ((a >> sh) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/**
 * 장식 도트 그리기. 12/17 2차 운영자 「비싼 만큼 퀄리티」: 도트마다 명암 4단을 자동으로 넣는다
 *  - 위가 비면 윗줄 하이라이트(밝게 45%) · 왼쪽이 비면 왼줄 반사광(밝게 22%) · 아래가 비면 아랫줄 그늘(어둡게 35%) · 가운데 = 바탕색
 *  - 흰 점(w)은 반짝 하이라이트라 그대로
 */
function drawMap(c: Ctx, map: readonly string[], X: number, Y: number, D: number, pal: Pal, flip: boolean): void {
  const w = map[0].length;
  const filled = (i: number, j: number) => j >= 0 && j < map.length && i >= 0 && i < w && map[j][i] !== ".";
  const e = Math.max(1, Math.round(D / 2));
  for (let j = 0; j < map.length; j++)
    for (let i = 0; i < w; i++) {
      const ch = map[j][i];
      if (ch === ".") continue;
      const col = pal[ch] ?? (ch === "w" ? 0xffffff : ch === "o" ? 0x111111 : 0x888888);
      const px = X + (flip ? w - 1 - i : i) * D;
      const py = Y + j * D;
      c.fillStyle = hex(col);
      c.fillRect(px, py, D, D);
      if (ch === "w" || D < 1.5) continue;
      // 화면 기준 왼쪽 = 뒤집으면 오른쪽 칸
      const leftEmpty = !filled(flip ? i + 1 : i - 1, j);
      if (!filled(i, j + 1)) {
        c.fillStyle = hex(mixCol(col, 0x000000, 0.35));
        c.fillRect(px, py + D - e, D, e);
      }
      if (leftEmpty) {
        c.fillStyle = hex(mixCol(col, 0xffffff, 0.22));
        c.fillRect(px, py, e, D);
      }
      if (!filled(i, j - 1)) {
        c.fillStyle = hex(mixCol(col, 0xffffff, 0.45));
        c.fillRect(px, py, D, e);
      }
    }
}
function star4(c: Ctx, x: number, y: number, r: number, col: string, a: number): void {
  c.globalAlpha = a;
  c.fillStyle = col;
  c.fillRect(x - r, y - r / 4, 2 * r, r / 2);
  c.fillRect(x - r / 4, y - r, r / 2, 2 * r);
  c.fillRect(x - r / 2.5, y - r / 2.5, r / 1.25, r / 1.25);
  c.globalAlpha = 1;
}

export type NameThemeDrawOpt = { font: string; legend: boolean; rare: boolean; still: boolean; /** 밤 (판 둘레 빛·글자 빛을 조금 더 밝게) */ night?: boolean; /** 글자 굽기용 작은 캔버스 만들기 (시험은 가짜) */ scratch: () => HTMLCanvasElement };

/** "#rrggbb" → [r, g, b] */
function rgbOf(s: string): [number, number, number] {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * 이름 글자를 점 그대로 굽는다: 12px 글자를 반투명 없이 점으로 끊고(알파 128 기준), 8방향 1px 외곽선을 꽉 채운 뒤
 * 2~3단 띠 색을 칠한다 (부드러운 그라데이션·빛 번짐은 작은 글자를 뭉갠다). (lx, by) = 글자 왼쪽 · 기준선
 * 픽셀을 못 읽는 캔버스(시험 가짜)면 false
 */
function drawPixelText(c: Ctx, name: string, tw: number, lx: number, by: number, th: NameThemeArt, p: number, o: NameThemeDrawOpt): boolean {
  const sc = o.scratch();
  const w = tw + 4;
  // 12/17 2차: 글자 물결(위아래 최대 2px) 자리만큼 위아래 2줄씩 더
  const h = 22;
  const B = 15;
  sc.width = w;
  sc.height = h;
  const x = sc.getContext("2d", { willReadFrequently: true }) as Ctx | null;
  if (!x) return false;
  x.clearRect(0, 0, w, h);
  x.font = o.font;
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  x.fillStyle = "#ffffff";
  x.fillText(name, 2, B);
  const img = x.getImageData?.(0, 0, w, h);
  const d = img?.data;
  if (!img || !d) return false;
  const mask = new Uint8Array(w * h);
  let top = h;
  let bot = -1;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (d[(j * w + i) * 4 + 3] >= 128) {
        mask[j * w + i] = 1;
        if (j < top) top = j;
        if (j > bot) bot = j;
      }
  const stops = (th.tgH ?? th.tg ?? ["#ffffff"]).map(rgbOf);
  const outC = rgbOf(th.out);
  const n = stops.length;
  // 세로 띠는 큰 글자(받침 없는 글자 윗선 ~ 기준선) 높이로 나눈다 (아래로 내려간 꼬리는 마지막 단)
  const capTop = Math.max(0, B - 11);
  // 12/17 2차: 전설은 글자 색 띠가 왼→오로 계속 흐른다 (세로 단 색을 가로 띠로 돌린다)
  // 12/18: 글자는 모든 프레임에서 같은 그림 (색 흐름·물결·빛줄기·밝기 숨쉬기 없음 — 움직임은 판·테두리·장식·입자만)
  const flowH = !!th.tgH;
  const shift = 0;
  // 글자 한 자씩 물결: 열마다 몇 번째 글자인지 (앞 글자들 폭으로 가른다)
  const chars = Array.from(name);
  const bounds: number[] = [];
  for (let k = 1; k < chars.length; k++) bounds.push(2 + x.measureText(chars.slice(0, k).join("")).width);
  const colDy = new Int8Array(w);
  for (let i = 0; i < w; i++) {
    let ci = 0;
    while (ci < bounds.length && i >= bounds[ci] - 0.5) ci++;
    colDy[i] = nameThemeWaveDy(ci, 0, o);
  }
  // 12/17 글자 빛: 외곽선 바로 밖 1px에 테마색 빛 (글자·외곽선은 덮지 않는다). 희귀·전설은 숨쉬고, 빛줄기가 글자를 훑는다(흰색 쪽 NAME_THEME_SWEEP만큼)
  const g = gradeOf(o);
  const glowC = rgbOf(hex(nameThemeGlowColor(th)));
  const glowA = Math.round(255 * Math.min(0.9, { fine: 0.38, rare: 0.55, legend: 0.7 }[g] * (o.night ? NAME_THEME_NIGHT_BOOST : 1)));
  const near = (i: number, j: number, m: Uint8Array) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const ii = i + dx;
        const jj = j + dy;
        if (ii >= 0 && jj >= 0 && ii < w && jj < h && m[jj * w + ii]) return true;
      }
    return false;
  };
  const outl = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!mask[j * w + i] && near(i, j, mask)) outl[j * w + i] = 1;
  const both = new Uint8Array(w * h);
  for (let q = 0; q < w * h; q++) both[q] = mask[q] | outl[q];
  // 결과는 새 칸에 열마다 물결만큼 위아래로 옮겨 적는다
  const res = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const jj = j + colDy[i];
      if (jj < 0 || jj >= h) continue;
      const k = (jj * w + i) * 4;
      let col: readonly number[] | null = null;
      if (mask[j * w + i]) {
        const t = flowH ? (((i - 2 + shift) % tw) + tw) % tw / tw : (j - capTop) / 11;
        col = stops[Math.min(n - 1, Math.max(0, Math.floor(t * n)))];
      } else if (outl[j * w + i]) col = outC;
      else if (glowA > 0 && near(i, j, both)) {
        res[k] = glowC[0];
        res[k + 1] = glowC[1];
        res[k + 2] = glowC[2];
        res[k + 3] = glowA;
        continue;
      }
      if (col) {
        res[k] = col[0];
        res[k + 1] = col[1];
        res[k + 2] = col[2];
        res[k + 3] = 255;
      }
    }
  d.set(res);
  x.putImageData(img, 0, 0);
  c.drawImage(sc, Math.round(lx) - 2, Math.round(by) - B);
  return top <= bot;
}

/**
 * 판 하나를 그린다: (cx, by) = 판 아래 가운데 (px), p = 고리 위상 0~1.
 * 시안 drawPlate2를 배율 1로 옮기고 시각 t 대신 p로 돌린다 (모든 움직임이 한 바퀴에 딱 맞아 이어진다)
 * 12/17 손질: 글자는 점 그대로(외곽선 1px 꽉 채움 + 2~3단 띠), 빛 번짐·광택은 판·테두리에만, 반짝이·입자는 글자 칸을 피해 판 모서리·옆 장식 자리에만
 */
export function drawNameTheme(c: Ctx, cx: number, by: number, name: string, th: NameThemeArt, p: number, o: NameThemeDrawOpt): void {
  const TAU = Math.PI * 2;
  if (o.still) p = 0;
  c.save();
  c.imageSmoothingEnabled = false;
  const D = 2;
  c.font = o.font;
  const tw = Math.ceil(c.measureText(name).width);
  const W = nameThemePlateW(tw);
  const H = NAME_THEME_PLATE_H;
  const x0 = Math.round(cx - W / 2);
  const y0 = Math.round(by - H);
  const ex = nameThemeExtents(th);
  const q = (x: number, y: number, ww: number, hh: number, col: number, a = 1) => {
    c.globalAlpha = a;
    c.fillStyle = hex(col);
    c.fillRect(x0 + x, y0 + y, ww, hh);
    c.globalAlpha = 1;
  };
  const leg = o.legend;
  // 12/17 판 바깥 둘레 빛 (판 뒤 층 = 판보다 먼저. 글자 칸은 판이 덮으므로 빛이 닿지 않는다)
  for (const r of nameThemeHaloRects(th, x0, y0, W, H, p, o)) {
    c.globalAlpha = r.a;
    c.fillStyle = hex(r.col);
    c.fillRect(r.x, r.y, r.w, r.h);
  }
  c.globalAlpha = 1;
  if (th.glow) {
    c.save();
    c.shadowColor = hex(th.glow);
    c.shadowBlur = (leg ? 5 : 4) * (0.8 + 0.25 * Math.sin(TAU * p * 2));
    q(1, 1, W - 2, H - 2, th.edge);
    c.restore();
  }
  q(2, 0, W - 4, H, th.edge);
  q(1, 1, W - 2, H - 2, th.edge);
  q(0, 2, W, H - 4, th.edge);
  q(1, 2, W - 2, H - 4, th.edge2);
  q(2, 1, W - 4, H - 2, th.edge2);
  const g = c.createLinearGradient(0, y0 + 2, 0, y0 + H - 2);
  g.addColorStop(0, hex(th.light));
  g.addColorStop(0.55, hex(th.fill));
  g.addColorStop(1, hex(th.fill));
  c.fillStyle = g;
  c.fillRect(x0 + 2, y0 + 2, W - 4, H - 4);
  // 판 안쪽 위 밝은 줄·아래 어두운 줄 (글자 외곽선 줄 3 ~ H-4와 겹치지 않는 2 · H-3 줄)
  q(3, 2, W - 6, 1, 0xffffff, 0.28);
  q(3, H - 3, W - 6, 1, 0x000000, 0.25);
  if (th.stripes) {
    const cols = [0xff6a6a, 0xffd25a, 0x6ad86a, 0x5aa8ff, 0xd86aff];
    for (let i = 3; i < W - 3; i++) {
      q(i, 2, 1, 1, cols[Math.floor(i / 2) % 5], 0.9);
      q(i, H - 3, 1, 1, cols[Math.floor(i / 2 + 2) % 5], 0.9);
    }
  }
  if (th.aurora && !o.still) {
    // 12/17 2차: 오로라 색이 판 전체를 크게 흐른다 (세로 기둥 색이 왼→오로 이동, 글자는 외곽선이 감싸 읽힌다)
    const cols = [0x8affb0, 0x6fe6ff, 0xc0a8ff, 0x6fe6ff];
    for (let i = 2; i < W - 2; i++) {
      const u = (i / (W - 4) - p * 2 + 4) % 1;
      const a = 0.18 + 0.14 * Math.sin(TAU * (u * 2));
      q(i, 2, 1, H - 4, cols[Math.floor(u * 4) % 4], a);
    }
  }
  if (th.aurora) {
    // 오로라 장막: 판 위쪽 테두리 안 줄만 출렁 (글자 뒤를 덮지 않게)
    const cols = [0x8affb0, 0x6fe6e6, 0xb59bff];
    for (let i = 3; i < W - 3; i++) {
      const ph = Math.sin(i / 4 + TAU * p);
      q(i, ph > 0 ? 1 : 2, 1, ph > 0 ? 2 : 1, cols[Math.floor((i + p * 18) / 6) % 3], 0.6);
    }
  }
  if (th.stars)
    for (let i = 0; i < 14; i++) {
      const sx = ((i * 37 + 5) % (W - 6)) + 3;
      const sy = i % 2 ? 2 : H - 3;
      q(sx, sy, 1, 1, i % 3 ? 0xffffff : 0xffe07a, 0.5 + 0.5 * Math.sin(TAU * p * 2 + i * 1.7));
    }
  if (th.wave)
    for (let i = 3; i < W - 3; i++) {
      const up = Math.sin(i / 2.5 + TAU * p) > 0;
      q(i, up ? 1 : 2, 1, 1, 0x3ac8a0, 0.8);
      q(i, up ? H - 3 : H - 2, 1, 1, 0x3ac8a0, 0.55);
    }
  // 12/17 빛줄기: 모든 등급, 한 바퀴의 앞 60% 동안 판 위를 사선으로 크게 훑는다 (글자는 그 위에 그리고 글자 점도 같은 자리에서 밝아진다)
  if (!o.still) {
    const sp = nameThemeSweepAt(p);
    if (sp >= 0) {
      // 글자 빛줄기(drawPixelText)와 같은 선: 글자 굽기 칸은 (lx − 2, 기준선 − 13)에서 시작하고 폭 tw + 4
      // 12/17 2차: 굵은 흰 빛줄기 (진한 심 8px + 옅은 날개 양쪽 3px), 판과 테두리를 확실히 밝힌다
      const SW = NAME_THEME_SWEEP_W;
      const sx0 = x0 + Math.floor((W - tw) / 2) - 2 - SW + sp * (tw + 4 + 2 * SW);
      const jOff = y0 + TEXT_BASE - 15;
      const k = th.shine ? 1 : 0.85;
      c.save();
      c.beginPath();
      c.rect(x0, y0, W, H);
      c.clip();
      for (let j = 0; j < H; j++) {
        const xx = Math.round(sx0 - (y0 + j - jOff - 11) * 0.5);
        c.fillStyle = "#ffffff";
        c.globalAlpha = 0.3 * k;
        c.fillRect(xx - SW / 2 - 3, y0 + j, SW + 6, 1);
        c.globalAlpha = 0.6 * k;
        c.fillRect(xx - SW / 2, y0 + j, SW, 1);
      }
      c.restore();
    }
  }
  if (th.neon) {
    // 한 바퀴에 한 번 잠깐 깜빡 (멈춘 그림은 켜진 채). 네온관 = 판 테두리 안 1px 줄 (글자 외곽선 바깥)
    // 12/17 2차: 네온 점멸 — 한 바퀴에 세 번 확 꺼졌다 켜진다 (둘레 빛·옆 화살표도 같이)
    const on = nameThemeNeonOn(p, o.still);
    c.save();
    c.shadowColor = hex(th.edge);
    c.shadowBlur = on ? 5 : 0;
    c.strokeStyle = hex(on ? 0xb8ffff : 0x1a3a44);
    c.lineWidth = 1;
    c.strokeRect(x0 + 2.5, y0 + 1.5, W - 5, H - 3);
    c.restore();
  }
  if (o.rare)
    for (const [gx, gy] of [[0, 0], [W - 2, 0], [0, H - 2], [W - 2, H - 2]]) {
      q(gx, gy, 2, 2, th.edge2);
      q(gx, gy, 1, 1, 0xffffff, 0.9);
    }
  if (th.flow && !o.still) {
    const per = 2 * (W + H);
    const p0 = p * per;
    for (let k = 0; k < 8; k++) {
      const pp = (p0 - k + per) % per;
      let x: number;
      let y: number;
      if (pp < W) [x, y] = [pp, 0];
      else if (pp < W + H) [x, y] = [W - 1, pp - W];
      else if (pp < 2 * W + H) [x, y] = [W - 1 - (pp - W - H), H - 1];
      else [x, y] = [0, H - 1 - (pp - 2 * W - H)];
      c.save();
      c.shadowColor = hex(th.flow);
      c.shadowBlur = 3;
      q(Math.floor(x), Math.floor(y), 1, 1, th.flow, 1 - k / 8);
      c.restore();
    }
  }
  const fl = th.flick && !o.still ? 0.75 + 0.25 * Math.sin(TAU * p * 3) : 1;
  const mv = nameThemeDecoMove(th, p, o);
  let sideY = y0 + H / 2;
  if (th.side) {
    const mp = M[th.side];
    const mw = mp[0].length * D;
    const mh = mp.length * D;
    // 12/17 2차: 옆 장식이 둥실 오르내린다 (왼쪽·오른쪽 반대 박자) · 용은 몸을 꿈틀 · 네온 화살표는 꺼질 때 어둡게
    const sy = Math.round(y0 + H / 2 - mh / 2);
    sideY = sy + mh / 2 + mv.sideDy;
    const dim = th.neon && !nameThemeNeonOn(p, o.still);
    if (dim) c.globalAlpha = 0.35;
    if (th.side === "dragon" && !o.still) {
      // 줄마다 옆으로 출렁 (꿈틀)
      for (let j = 0; j < mp.length; j++) {
        const dx = Math.round(1.5 * Math.sin(TAU * p * 2 - j * 0.9)) * (o.legend ? 2 : 1);
        drawMap(c, [mp[j]], x0 - mw + D + dx, sy + mv.sideDy + j * D, D, th.pal, false);
        drawMap(c, [mp[j]], x0 + W - D - dx, sy - mv.sideDy + j * D, D, th.pal, true);
      }
    } else {
      drawMap(c, mp, x0 - mw + D, sy + mv.sideDy, D, th.pal, false);
      drawMap(c, mp, x0 + W - D, sy - mv.sideDy, D, th.pal, true);
    }
    c.globalAlpha = 1;
    if (th.flick)
      for (const lx of [x0 - mw / 2 + D, x0 + W + mw / 2 - D]) {
        c.save();
        c.globalCompositeOperation = "lighter";
        const r = Math.min(9 * D, mw / 2 + 3);
        const gg = c.createRadialGradient(lx, sy + mh / 2, 0, lx, sy + mh / 2, r);
        gg.addColorStop(0, `rgba(${th.side === "flame" ? "255,140,40" : "110,255,216"},${0.35 * fl})`);
        gg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = gg;
        c.fillRect(lx - r, Math.max(y0 - ex.top, sy + mh / 2 - r), 2 * r, 2 * r);
        c.restore();
      }
  }
  if (th.top) {
    const mp = M[th.top];
    const pal = th.topPal ?? th.pal;
    // 12/17 2차: 위 장식은 떠오르며(topDy) 박동한다(크기 topScale, 아래 가운데 기준)
    const Ds = D * mv.topScale;
    const mw = mp[0].length * Ds;
    const topH = mp.length * Ds - Ds;
    const ty0 = y0 - topH + mv.topDy;
    if (th.top === "t_ears") {
      // 귀는 판에 붙어 있으니 크기 대신 쫑긋 (위아래)
      drawMap(c, mp, x0 + 2 * D, y0 - (mp.length - 1) * D + mv.topDy, D, pal, false);
      drawMap(c, mp, x0 + W - 2 * D - mp[0].length * D, y0 - (mp.length - 1) * D + Math.round(-mv.topDy / 2), D, pal, true);
    } else if (th.top === "t_sign") {
      c.fillStyle = "#6a6a7a";
      for (const ex2 of [x0 + 4, x0 + W - 5]) c.fillRect(ex2, y0 - 4, 1, 4);
    } else {
      drawMap(c, mp, cx - mw / 2, ty0, Ds, pal, false);
      // 12/17 2차: 위 장식(보석·왕관·여의주·별)이 커질 때 윗면에 반사 광택이 번쩍 (희귀·전설)
      if (o.rare && !o.still) {
        const gl = Math.max(0, Math.sin(Math.PI * 2 * p * 2 + 1.2));
        const gx = cx - mw / 2 + mw * 0.3;
        const gy = ty0 + Ds * 1.5;
        const rr = Math.min((leg ? 3.5 : 2.5) * gl, gy - (y0 - ex.top));
        if (rr > 0.6) star4(c, gx, gy, rr, "#ffffff", 0.5 + 0.5 * gl);
      }
    }
  }
  if (!o.still) {
    // 반짝이: 판 네 모서리·옆 장식 가운데·위 장식 둘레에만 (글자 칸 = 판 안쪽은 피한다)
    const spots: [number, number][] = [
      [x0, y0 + 3],
      [x0 + W, y0 + 3],
      [x0, y0 + H],
      [x0 + W, y0 + H],
    ];
    if (th.side) spots.push([x0 - ex.side / 2, sideY], [x0 + W + ex.side / 2, sideY]);
    if (ex.top > 4) spots.push([cx - 8, y0 - ex.top / 2], [cx + 8, y0 - ex.top / 2]);
    // 12/17: 희귀 3개 이상·전설 4개 이상, 십자 빛이 크게(반지름 최대 3.5) 번갈아 반짝 — 칭호 자리는 넘지 않게 줄인다
    const n = o.rare ? Math.max(th.spark ?? 0, leg ? 4 : 3) : (th.spark ?? 0);
    const limY = y0 - ex.top;
    for (let i = 0; i < n; i++) {
      const u = p * 2 + i / n;
      const ph = u % 1;
      const cyc = Math.floor(u);
      const [sx, sy] = spots[(cyc * 5 + i * 3) % spots.length];
      const a = Math.sin(ph * Math.PI);
      // 12/17 2차: 십자 반짝 크게 (전설 반지름 최대 7, 희귀 5, 고급 3.5)
      const r = Math.min(1 + (leg ? 6 : o.rare ? 4 : 2.5) * a, Math.max(0.5, sy - limY));
      c.save();
      c.shadowColor = "#fff";
      c.shadowBlur = 3;
      star4(c, sx, sy, r, "#ffffff", Math.min(1, 0.3 + a));
      c.restore();
    }
    // 입자: 판 양옆(옆 장식 자리) 띠에서만 오르내린다 — 위로는 판 윗변(위 장식이 있으면 그 꼭대기)을 넘지 않는다
    // 희귀 이상은 입자가 없으면 반짝 가루 (판 둘레에서 떠오른다)
    // 12/17 3차: 고급도 반짝 가루가 판 옆에서 떠오른다
    const P = th.part ?? "spark";
    // 12/17 2차: 입자 수·크기 키움 (전설 12개·2~4px, 희귀 8개)
    const cnt = leg ? 12 : o.rare ? 8 : 6;
    const zone = Math.max(5, ex.side);
    const zx = (e: number, f: number) => (e % 2 ? x0 + W - 3 + f * zone : x0 + 3 - f * zone);
    if (P)
      for (let e = 0; e < cnt; e++) {
        const ph = (p + e / cnt) % 1;
        const f = ((e * 0.37 + 0.2) % 1) * 0.8 + 0.2;
        let x = zx(e, f);
        let y = 0;
        let col = "#ffffff";
        let sz = leg ? 2 + (e % 3) : o.rare ? 2 + (e % 2) : D;
        if (P === "petal") {
          x += Math.sin(ph * 6) * 1.5;
          x += Math.sin(ph * 9) * 2;
          y = Math.max(limY, y0 - 6) + ph * (H + 12);
          col = e % 2 ? "#ffb8d0" : "#ff8ab4";
        } else if (P === "snow") {
          x += Math.sin(ph * 7 + e) * 2;
          y = Math.max(limY, y0 - 6) + ph * (H + 12);
        } else if (P === "bubble" || P === "ember" || P === "spark" || P === "star") {
          x += Math.sin(ph * 5 + e) * 2.5;
          y = y0 + H + 6 - ph * (H + 6 - Math.max(limY + 3 - y0, -6));
          col = P === "bubble" ? "#c8f4ff" : P === "ember" ? (ph < 0.5 ? "#ffd25a" : "#ff6a3a") : P === "star" ? ["#8affb0", "#b59bff", "#ffffff"][e % 3] : "#ffffff";
          sz = P === "bubble" ? sz + 1 : sz;
        } else if (P === "confetti") {
          y = y0 - Math.min(ex.top, 4) + ph * (H + 8);
          col = ["#ffe07a", "#ffffff", "#ff6a8a", "#fff4c0"][e % 4];
          sz = e % 2 ? sz : Math.max(1, sz - 1);
        } else if (P === "orbit") {
          if (e > 3) continue;
          const an = ph * TAU;
          x = cx + Math.cos(an) * (W / 2 + 5);
          y = Math.max(limY + 1, y0 + H / 2 + Math.sin(an) * (H / 2 + 4));
          col = e % 2 ? "#ffe07a" : "#ffffff";
          sz = leg ? 3 : 2;
        }
        // 옆 띠 입자는 글자 칸 쪽으로 넘어가지 않게
        // 십자 빛(star4)은 가운데 기준이라 반지름만큼 더 비킨다
        const cen = P === "star" || P === "spark" ? sz : 0;
        if (P !== "orbit") x = e % 2 ? Math.max(x, x0 + W - 4 + cen) : Math.min(x, x0 + 4 - sz - cen);
        const a = P === "orbit" ? 1 : Math.sin(ph * Math.PI);
        c.save();
        if (leg) {
          c.shadowColor = col;
          c.shadowBlur = 2;
        }
        if (P === "bubble") {
          c.globalAlpha = a;
          c.strokeStyle = col;
          c.lineWidth = 0.8;
          c.strokeRect(Math.round(x), Math.round(y), sz, sz);
        } else if (P === "star" || P === "spark") star4(c, x, y, Math.min(sz, Math.max(0.5, y - limY)), col, a);
        else {
          c.globalAlpha = a;
          c.fillStyle = col;
          c.fillRect(Math.round(x), Math.round(y), sz, sz);
        }
        c.restore();
      }
    // 12/17 전설: 별 셋이 판 둘레를 궤도로 돈다 (위로는 칭호 자리까지만)
    if (leg)
      for (let e = 0; e < 3; e++) {
        const an = (p + e / 3) * TAU;
        // 아래 반 바퀴는 판 밖으로 넉넉히, 위 반 바퀴는 칭호 자리까지만 (큰 별이 글자 칸 모서리에 닿지 않게)
        const ry = Math.sin(an) > 0 ? H / 2 + 6 : Math.min(H / 2 + 6, H / 2 + ex.top - 2);
        const x = cx + Math.cos(an) * (W / 2 + 7);
        const y = y0 + H / 2 + Math.sin(an) * ry;
        const col = ["#ffffff", hex(th.flow ?? th.edge2), hex(nameThemeGlowColor(th))][e];
        c.save();
        c.shadowColor = col;
        c.shadowBlur = 3;
        star4(c, x, y, Math.min(3, Math.max(0.5, y - limY)), col, 0.7 + 0.3 * Math.sin(an * 2) ** 2);
        c.restore();
      }
  }
  // 12/18 이름 글자는 맨 마지막(맨 위 층)에 그린다: 반짝이·입자·빛줄기가 글자·외곽선 점을 덮지 못한다 (모든 프레임 같은 글자). 판 가운데, 점 그대로 (픽셀을 못 읽는 캔버스면 그냥 채움)
  c.font = o.font;
  const lx = x0 + Math.floor((W - tw) / 2);
  const ty = y0 + TEXT_BASE;
  if (!drawPixelText(c, name, tw, lx, ty, th, p, o)) {
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    c.fillStyle = (th.tgH ?? th.tg ?? ["#ffffff"])[0];
    c.fillText(name, lx, ty);
  }
  c.restore();
}

/** 구운 판 한 프레임 크기 (px): 글자 폭 tw */
export function nameThemeFrameSize(tw: number): { w: number; h: number } {
  return { w: nameThemePlateW(tw) + 2 * NAME_THEME_MX, h: NAME_THEME_PLATE_H + NAME_THEME_TOP + NAME_THEME_BOTTOM };
}

/** 지금 보여 줄 프레임 (멈춘 그림·한 장짜리는 0) */
export function nameThemeFrameAt(now: number, frames: number): number {
  if (frames <= 1) return 0;
  return Math.floor(((now % NAME_THEME_LOOP_MS) + NAME_THEME_LOOP_MS) % NAME_THEME_LOOP_MS / (NAME_THEME_LOOP_MS / frames)) % frames;
}

/**
 * 이름 하나의 판을 프레임 여러 장(가로)으로 굽는다. 돌려주는 canvas의 프레임 크기 = nameThemeFrameSize(tw).
 * 판 아래 가운데 = 프레임 (w/2, NAME_THEME_TOP + NAME_THEME_PLATE_H)
 */
export function bakeNameTheme(name: string, th: NameThemeArt, opt: Omit<NameThemeDrawOpt, "scratch"> & { make: () => HTMLCanvasElement }): { canvas: HTMLCanvasElement; frameW: number; frameH: number; frames: number; tw: number } {
  const canvas = opt.make();
  const m = canvas.getContext("2d");
  if (!m) throw new Error("canvas 2d unavailable");
  m.font = opt.font;
  const tw = Math.ceil(m.measureText(name).width);
  const { w, h } = nameThemeFrameSize(tw);
  const frames = !opt.still && nameThemeMoves(th) ? Math.max(1, Math.min(NAME_THEME_FRAMES, Math.floor(NAME_THEME_MAX_BYTES / (w * h * 4)))) : 1;
  canvas.width = w * frames;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  let scratch: HTMLCanvasElement | null = null;
  const o: NameThemeDrawOpt = { ...opt, scratch: () => (scratch ??= opt.make()) };
  for (let f = 0; f < frames; f++) {
    c.save();
    c.beginPath();
    c.rect(f * w, 0, w, h);
    c.clip();
    drawNameTheme(c, f * w + w / 2, NAME_THEME_TOP + NAME_THEME_PLATE_H, name, th, f / frames, o);
    c.restore();
  }
  return { canvas, frameW: w, frameH: h, frames, tw };
}

/** 판 밖으로 나오는 장식 크기 (px): side = 판 옆으로 나온 폭, top = 판 위로 솟은 높이 (옆 표시·위 배지를 비켜 놓는다) */
export function nameThemeExtents(th: NameThemeArt): { side: number; top: number } {
  const D = 2;
  const side = th.side ? M[th.side][0].length * D - D : 0;
  // 12/17 2차: 위 장식은 박동(최대 ×1.25)·떠오름(최대 3px)까지 친다 (고양이 귀는 크기는 그대로·떠오름만)
  const deco =
    th.top === "t_sign" ? 4 : th.top === "t_ears" ? M[th.top].length * D - D + MOVE_MAX.bob : th.top ? Math.ceil((M[th.top].length * D - D) * (1 + MOVE_MAX.pulse)) + MOVE_MAX.bob : 0;
  // 판 밖을 도는 입자(은하 궤도)도 판 위로 4px 솟는다
  // 판보다 키 큰 옆 장식(한지 족자 족자대)이 위로 넘친 만큼 + 둥실 오르는 만큼도 친다
  const sideOver = th.side ? Math.max(0, Math.ceil((M[th.side].length * D - NAME_THEME_PLATE_H) / 2) + MOVE_MAX.bob) : 0;
  const top = Math.max(deco, sideOver, th.part === "orbit" ? 4 : 0);
  return { side, top };
}

/**
 * 이름표 위에 얹는 것(칭호 판·1위 배지·말풍선)을 올릴 높이 (월드 단위): 이름 글자 칸 윗변 → 판 윗변(위 장식이 있으면 장식 꼭대기).
 * 판은 글자 칸 가운데에 맞춰 뜨므로 = (판 반 높이 + 위 장식) × 배율 − 글자 칸 반 높이. 장식이 없으면 판 높이만큼만 올라간다.
 * 0 이하면 AvatarView가 「바탕판 없음」으로 보므로 최소 배율 1px
 */
export function nameThemeTopLift(th: NameThemeArt, labelH: number, sc: number): number {
  return Math.max(sc, (NAME_THEME_PLATE_H / 2 + nameThemeExtents(th).top) * sc - labelH / 2);
}

/** 12/17 판 둘레 빛을 밤 그림으로 굽는지 (마을 시간대 — ?time= 덮어쓰기 포함). 게임 머리 위·상점·가방 미리보기가 같이 쓴다. 1초마다만 다시 본다 */
let nightAt = -Infinity;
let nightNow = false;
export function nameThemeNight(now: number): boolean {
  if (Math.abs(now - nightAt) < 1000) return nightNow;
  nightAt = now;
  const hour = typeof location !== "undefined" ? parseAmbienceOverride(location.search).hour : undefined;
  const p = timePhase(hour ?? kstHour(Date.now()));
  nightNow = p === "night" || p === "dusk";
  return nightNow;
}
