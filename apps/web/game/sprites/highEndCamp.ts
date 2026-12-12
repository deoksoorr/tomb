// 12/12 캠핑장 「트레일 부티크」 하이엔드 코디 (hc_*) — 여섯 벌 × 다섯 점(머리·옷·목·손·등) + 낱개 다섯. 그림 도구는 highEndKit.ts.
// 시안 ~/Desktop/목요일작업/하이엔드코디_1212/v2_옷/스크립트/camp.ts 그대로. 천 4톤(CAMP_TONES) = 염색 묶음 (gearDye GEAR_DYE_REGIONS와 같아야 한다 — highEndGear.test).
import { type Color, type FB, type GearM, Grid, type SsItem, type T, type V, artNeck, beanieHat, behindRec, bigBody, boxPack, brush, bucketHat, capHat, edge, gaiterNeck, headCover, longPack, neckY, objectBody, rimGlow, rollPack, sh, sidePack, soft, strapNeck, tone, wear2 } from "./highEndKit";
import { hash2 } from "./pixel";
import { halfAt } from "./seasonSetKit";


const SILVER = 0xeef1f6, SILVER_LO = 0x9aa3b2;
const GOLD = 0xf0c46a, GOLD_LO = 0xb88a3a;
const IVORY = 0xfbf6ea, IVORY_LO = 0xe4dccb;

// ═══════════ ① 알파인 셸 (고프코어 · 블레이즈 오렌지 + 차콜) ═══════════
export const SHL = tone(0xffa266, 0xf2682a, 0xc44e18, 0x8a320c);
const CHAR = tone(0x6a6e76, 0x3a3d44, 0x2a2c32, 0x18191d);
const hc_shell = wear2("hc_shell", {
  T: SHL, up: "hood", hem: 0.8, front: "zip", zip: 0x2a2c32, zipLo: 0x44474e, cord: 0xf4f4f0,
  cell: (x, _y, a, b, k) => (x === a ? SHL.hi : x === b ? SHL.deep : x === b - 1 ? SHL.lo : k === 2 && x > a + 1 ? SHL.lo : SHL.c),
  bottom: { kind: "pants", t: CHAR },
  sleeve: { cuff: 0x2a2c32 },
  shoes: [0x55585e, 0x2a2c32],
  rim: [0xfff4d8, 0xffd27a],
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx - 3, n + 1], [m.cx - 4, n + 2]] : v === "side" ? [[m.cx - 2, n + 1]] : [[m.cx - 3, n + 1]]),
});
export const TBK = tone(0x9aa0aa, 0x6a707a, 0x4e535c, 0x33363d);
const hc_tbucket = bucketHat({ T: TBK, cord: 0xf2682a, band: 0x2a2c32, bandHi: 0xf2682a, cell: (x, y, l, r) => (x === l ? TBK.hi : x === r ? TBK.deep : x === r - 1 ? TBK.lo : (x + y) % 4 === 0 ? TBK.hi : TBK.c) });
export const SAC = tone(0x5a5e66, 0x2c2e34, 0x1e2026, 0x101116);
const hc_sacoche = strapNeck({
  strap: SAC.c, strapLo: SAC.lo,
  bag: (g, x, y, v) => {
    const pts: [number, number, Color][] = v === "side" ? [[x, y, SAC.hi], [x + 1, y, SAC.c], [x, y + 1, SAC.c], [x + 1, y + 1, SAC.deep], [x, y + 2, 0xf2682a]] : [[x - 1, y, SAC.hi], [x, y, SAC.c], [x + 1, y, SAC.c], [x - 1, y + 1, 0xf2682a], [x, y + 1, 0xf2682a], [x + 1, y + 1, SAC.lo], [x - 1, y + 2, SAC.c], [x, y + 2, SAC.lo], [x + 1, y + 2, SAC.deep]];
    for (const [px, py, c] of pts) g.set(px, py, c);
  },
});
const hc_tmug: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const RTP = tone(0x70757e, 0x484c55, 0x34373e, 0x222429);
const hc_rolltop = boxPack({
  w: 7, h: 8, strap: 0x2a2c32, chest: 0xf2682a,
  paint: (g, x0, x1, y0, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y - y0;
      let c: Color = x === x0 ? RTP.hi : x === x1 ? RTP.deep : RTP.c;
      if (k === 0) c = x === x0 ? RTP.c : RTP.hi; // 말아 접은 윗단
      if (k === 1) c = x === x1 ? RTP.deep : RTP.lo;
      if (k === 2 && x > x0 && x < x1) c = (x + 1) % 2 ? 0x2a2c32 : RTP.c; // 버클 띠
      if (y === y1) c = x === x0 ? RTP.lo : RTP.deep;
      g.set(x, y, c);
    }
    const mx = Math.round((x0 + x1) / 2);
    g.set(mx, y0 + 2, 0xf2682a);
    for (let y = y0 + 3; y <= Math.min(y1 - 1, y0 + 4); y++) g.set(mx, y, 0x2a2c32);
    if (y0 + 5 < y1) g.set(x0 + 1, y0 + 5, RTP.hi);
  },
});

// ═══════════ ② 블랙 테크 트레일 (테크웨어 · 글로시 블랙 + 반사 실버 + 일렉트릭 블루) ═══════════
export const PFV = tone(0x6a6e7a, 0x2a2c34, 0x1c1d23, 0x0e0f12);
const EBLUE = 0x3a8cff;
const GREYH = tone(0xc8ccd4, 0x9ca2ac, 0x787e8a, 0x585e68);
const GLOSS = 0x8c92a0;
const hc_puffer = wear2("hc_puffer", {
  T: PFV, up: "funnel", hem: 0.78, pad: 2, front: "zip", zip: SILVER, zipLo: SILVER_LO,
  cell: (x, _y, a, b, k) => {
    // 글로시 누빔 (두 줄마다 박음선) + 왼쪽 광택 띠
    if (k > 0 && k % 2 === 0) return x >= b - 1 ? PFV.deep : PFV.lo;
    if (x === a) return PFV.hi;
    if (x === b) return PFV.deep;
    if (x === b - 1) return PFV.lo;
    if (x === a + 1 || (x === a + 2 && k % 2 === 1)) return GLOSS;
    return PFV.c;
  },
  bottom: { kind: "pants", t: tone(0x6c707a, 0x4a4e58, 0x363a42, 0x22252b) },
  sleeve: { t: GREYH, cuff: GREYH.lo },
  shoes: [0x2a2c32, EBLUE],
  rim: [0x9ccaff, 0x3a8cff],
  upExtra: (g, v, m, _fb, body, n) => {
    // 조끼 깃 뒤로 회색 후디 모자 (뒷모습)
    if (v === "up" && (body === "hood" || body === "cat" || body === "bun")) for (let x = m.cx - 3; x <= m.cx + 2; x++) if (g.filled(x, n - 2)) g.set(x, n - 2, x === m.cx - 3 ? GREYH.hi : x >= m.cx + 1 ? GREYH.lo : GREYH.c);
  },
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx - 4, n + 1], [m.cx + 2, n + 3]] : v === "side" ? [[m.cx - 2, n + 1]] : [[m.cx - 3, n + 1], [m.cx + 2, n + 3]]),
});
export const NCAP = tone(0x5a5e68, 0x24262c, 0x18191e, 0x0c0d10);
const hc_nylcap = { covers: true, hidesEars: true, head: capHat({ T: NCAP, band: SILVER, bandHi: 0xffffff, badge: [[0, -1, EBLUE]], cord: SILVER }) };
export const GAI = tone(0x8c929c, 0x5e646e, 0x444a54, 0x2c3038);
const hc_gaiter = { neck: gaiterNeck({ T: GAI, stripe: SILVER, tall: true }) };
const hc_poles: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const HRN = tone(0x5a5e68, 0x2a2c34, 0x1c1d23, 0x0e0f12);
const hc_harness = boxPack({
  w: 6, h: 6, strap: 0x1a1b20, chest: SILVER,
  paint: (g, x0, x1, y0, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const xx = (x - x0) === (y - y0) || (x1 - x) === (y - y0);
      g.set(x, y, xx ? SILVER : x === x0 ? HRN.hi : x === x1 || y === y1 ? HRN.deep : HRN.c);
    }
    g.set(x0 + 1, y0, EBLUE);
  },
});

// ═══════════ ③ 유틸리티 카고 (올리브 + 탄 + 세이프티 오렌지 탭) ═══════════
export const OLV = tone(0x9aa86a, 0x6c7a44, 0x52602e, 0x36401c);
const TAN = tone(0xd8c49a, 0xb8a072, 0x947c50, 0x6a5634);
const hc_utility = wear2("hc_utility", {
  T: OLV, up: "collar", inner: [0x2a2c32, 0x1c1d22], front: "btn", zip: 0x3a3020, hem: 0.6,
  hemCell: (x, a, b) => (x === a ? OLV.c : x >= b - 1 ? OLV.deep : OLV.lo),
  bottom: { kind: "pants", t: TAN, cell: (x, y, a, b) => (x === a + 1 && y % 3 !== 0 ? TAN.lo : edge(TAN)(x, a, b)) },
  sleeve: { cuff: TAN.hi },
  shoes: [0x8a5a34, 0x4a3020],
  extra: (c) => {
    if (c.v !== "down" || c.big) return;
    // 가슴 덮개 주머니 둘 (밝은 덮개 + 그늘) + 오렌지 당김 탭
    const y = c.n + 1;
    const [l, r] = c.at(y);
    for (const x of [l + 1, l + 2, r - 2, r - 1]) { if (c.g0.filled(x, y)) c.g.set(x, y, OLV.hi); if (c.g0.filled(x, y + 1)) c.g.set(x, y + 1, OLV.lo); }
    c.s.set(r - 1, y + 1, 0xf2682a);
  },
});
export const KHK = tone(0xe2d2a8, 0xc6b080, 0xa08a5c, 0x74623e);
const hc_campcap = { covers: true, hidesEars: true, head: capHat({ T: KHK, flat: true, band: 0x52602e, badge: [[-1, 0, 0xf2682a]], brim: tone(0x9aa86a, 0x6c7a44, 0x52602e, 0x36401c) }) };
export const PCD = tone(0xffa266, 0xf2682a, 0xc44e18, 0x8a320c);
const hc_lanyard = artNeck({
  down: ["p.....p", ".q...q.", "..p.q..", "...S...", "..SkS..", "...Sy.."],
  side: ["pp..", "..q.", "..p.", "..S.", ".SkS"],
  up: [".pqpqp."],
  pal: { p: PCD.c, q: OLV.c, S: SILVER, k: 0x6a7282, y: GOLD },
});
const hc_lantern: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const MOL = tone(0x8a9a5a, 0x5e6c38, 0x46522a, 0x2e361a);
const hc_molle = boxPack({
  w: 7, h: 8, strap: 0x3a4424, chest: 0xf2682a,
  paint: (g, x0, x1, y0, y1, v) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y - y0;
      let c: Color = x === x0 ? MOL.hi : x === x1 ? MOL.deep : MOL.c;
      if (k >= 2 && k % 2 === 0 && x > x0 && x < x1) c = (x - x0) % 2 ? 0x3a4424 : MOL.lo; // 몰리 웨빙 줄
      if (k === 0) c = x === x0 || x === x1 ? MOL.lo : MOL.hi;
      if (y === y1) c = MOL.deep;
      g.set(x, y, c);
    }
    // 옆 물병 (은빛) + 오렌지 당김 탭
    if (v !== "side") { g.set(x1 + 1, y1 - 2, SILVER); g.set(x1 + 1, y1 - 1, SILVER_LO); g.set(x1 + 1, y1 - 3, 0x2a2c32); }
    g.set(Math.round((x0 + x1) / 2), y0, 0xf2682a);
  },
});
const MOLLE_RIM = rimGlow("hc_molle", [0xfff2c0, 0xf2682a]);
const hc_molleP: SsItem = { ...hc_molle, glow: (g0: Grid, _v: V, _m: GearM, _fb: FB, _t: number, body: string) => { if (!objectBody(body)) MOLLE_RIM(g0); } };

// ═══════════ ④ 폴라 플리스 (크림 셰르파 + 초콜릿) ═══════════
export const SHP = tone(0xfff8ea, 0xf2e2c4, 0xd8c29c, 0xa88e66);
const CHOC = tone(0x8a5e44, 0x5e3c28, 0x462c1c, 0x2e1c10);
const boucle = (x: number, y: number, a: number, b: number): Color => {
  if (x === a) return SHP.hi;
  if (x === b) return SHP.deep;
  if (x === b - 1) return SHP.lo;
  const h = hash2(x, y, 733);
  return h < 0.3 ? SHP.hi : h > 0.82 ? SHP.lo : SHP.c;
};
const hc_sherpa = wear2("hc_sherpa", {
  T: SHP, up: "funnel", upT: CHOC, hem: 0.72, pad: 1, front: "half", zip: GOLD, zipLo: GOLD_LO,
  cell: (x, y, a, b, k) => (k === 1 && x > a && x < b - 1 ? (x === b - 2 ? CHOC.lo : CHOC.c) : boucle(x, y, a, b)),
  hemCell: (x, a, b) => (x === a ? CHOC.c : x >= b - 1 ? CHOC.deep : CHOC.lo),
  bottom: { kind: "pants", t: CHOC },
  sleeve: { cuff: CHOC.c },
  shoes: [0xb8946a, 0x6a4a2a],
  extra: (c) => {
    if (c.v !== "down" || c.big) return;
    // 왼가슴 초콜릿 나일론 주머니
    const y = c.n + 2;
    const [, r] = c.at(y);
    for (const [x, yy, col] of [[r - 2, y, CHOC.c], [r - 1, y, CHOC.lo]] as const) if (c.g0.filled(x, yy)) c.g.set(x, yy, col);
  },
  rim: [0xffe6a8, 0xf0c46a],
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx - 3, n + 2], [m.cx + 1, n - 1]] : v === "side" ? [[m.cx - 1, n + 2]] : [[m.cx - 2, n + 2]]),
});
export const EWM = tone(0xfffcf2, 0xf0e8d6, 0xd6cab0, 0xaa9c80);
function earwarmerHead(g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void {
  const top = Math.max(top0, 3);
  const g = soft(g0);
  const { cx } = m;
  const H = Math.max(3, Math.round(m.rx));
  const S = sh();
  // 정수리 위를 넘는 초콜릿 밴드 + 귀 자리 복슬한 셰르파 귀마개 (양옆 2×3)
  const by = top;
  for (let x = cx - H + 2 + S; x <= cx + H - 3 - S; x++) g.set(x, by, x === cx - H + 2 + S ? CHOC.hi : CHOC.c);
  const muff = (x0: number) => {
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 2; dx++) {
      const y = by + 1 + dy;
      g.set(x0 + dx, y, dy === 0 ? EWM.hi : (dx + dy) % 2 ? EWM.c : EWM.lo);
    }
  };
  if (v === "side") { muff(cx - 1); return; }
  muff(cx - H + Math.min(S, 1));
  muff(cx + H - 2 - Math.min(S, 1));
}
const hc_tumbler: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
const CAMR = { k: 0x1e2026, K: 0x3a3e46, s: SILVER, S: SILVER_LO, l: 0x7ab4e8, L: 0x2a4a7a, t: CHOC.c };
const hc_camera = artNeck({
  down: ["t.....t", ".t...t.", "..sSs..", ".kKkKk.", ".kLlLk.", ".kkLkk."],
  side: ["tt..", "..t.", "..sS", "..kK", "..kL"],
  up: [".ttttt."],
  pal: CAMR,
});
export const CHB = tone(0xc8b48a, 0x9a8660, 0x766444, 0x52442c);
const hc_chairbag = longPack({
  len: 9, strap: 0x5e3c28,
  cols: (u, k) => {
    if (u > 0.92 || u < 0.06) return [null, CHB.lo, CHB.deep, null];
    const band = k % 5 === 2;
    return [CHB.hi, band ? 0x5e3c28 : CHB.c, band ? 0x462c1c : CHB.lo, CHB.deep];
  },
});

// ═══════════ ⑤ 오로라 트레커 (라일락 → 민트 홀로그램 + 블랙) ═══════════
export const HOLO = tone(0xe6d4ff, 0xa680ec, 0x7a54c8, 0x4c3290);
const AUR = [0xb8fce4, 0xa8e0ff, 0xffd0f0, 0xd8fff4] as const;
const holoCell = (x: number, y: number, a: number, b: number, k: number): Color => {
  if (k > 0 && k % 2 === 0) return x >= b - 1 ? HOLO.deep : HOLO.lo; // 누빔
  if (x === a) return HOLO.hi;
  if (x === b) return HOLO.deep;
  if (x === b - 1) return HOLO.lo;
  // 무지갯빛 반사 (대각으로 흐르는 오로라 띠)
  const t = (x + y + 40) % 5;
  return t === 0 ? AUR[(y + 40) % 4] : t === 1 ? HOLO.hi : HOLO.c;
};
const hc_holo = wear2("hc_holo", {
  T: HOLO, cell: holoCell, up: "funnel", hem: 0.6, pad: 2, front: "zip", zip: 0x2a2c34, zipLo: 0x44464e,
  hemCell: (x, a, b) => (x === a ? HOLO.c : x >= b - 1 ? HOLO.deep : HOLO.lo),
  bottom: { kind: "pants", t: tone(0x4a4c56, 0x1e1f26, 0x14151a, 0x08080b) },
  sleeve: { cuff: HOLO.deep },
  shoes: [0xf4f2fa, 0xc8c4d4],
  rim: [0xc4f4e4, 0xf4c8ec, 0xb4d8f8],
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx - 4, n + 1], [m.cx + 3, n + 2]] : v === "side" ? [[m.cx - 2, n + 1]] : [[m.cx - 3, n + 2], [m.cx + 2, n + 1]]),
});
export const LBN = tone(0xe8dcff, 0xbca0f0, 0x9478d4, 0x6a50a8);
const lbBase = beanieHat({ T: LBN });
function lampBeanie(g0: Grid, v: V, m: GearM, fb: FB, top: number): void {
  lbBase(g0, v, m, fb, top);
  const g = brush(g0);
  const { cx } = m;
  const y = top + 1;
  const H = Math.max(2, Math.round(halfAt(m, y)) - sh());
  // 검정 헤드램프 밴드 + 가운데 램프 (흰 렌즈 · 민트 빛)
  for (let x = cx - H; x <= cx + H - 1; x++) g.set(x, y, 0x1e1f26);
  if (v === "down") { g.set(cx - 2, y - 1, 0x3a3c44); g.set(cx - 1, y - 1, 0x3a3c44); g.set(cx, y - 1, 0x3a3c44); g.set(cx - 1, y, 0xffffff); g.set(cx - 2, y, 0xd8fff0); g.set(cx, y, 0xd8fff0); }
  else if (v === "side") { const fx = cx + H - 2; g.set(fx, y - 1, 0x3a3c44); g.set(fx + 1, y - 1, 0x3a3c44); g.set(fx + 1, y, 0xffffff); }
  else { g.set(cx - 1, y, 0x6ad8b8); }
}
const hc_lampbeanie = { covers: true, hidesEars: true, head: lampBeanie };
export const RFL = tone(0xffffff, 0xd8dee8, 0xaab2c2, 0x7c8698);
const hc_reflect = { neck: gaiterNeck({ T: RFL, stripe: HOLO.c }) };
const hc_orb: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const SLB = tone(0xe8dcff, 0xbca0f0, 0x9478d4, 0x6a50a8);
const hc_sleeping = rollPack({ T: SLB, band: 0x1e1f26, strap: 0x1e1f26, stripe: 0xc4f4e4 });

// ═══════════ ⑥ 글램핑 라운지 (아이보리 + 세이지 + 소프트 골드) ═══════════
export const SAGE = tone(0xa8c296, 0x6e8a60, 0x50693f, 0x34482a);
const onion = (x: number, _y: number, a: number, b: number, k: number): Color => {
  if (x === a) return SAGE.hi;
  if (x === b) return SAGE.deep;
  if (x === b - 1) return SAGE.lo;
  // 양파 누빔 (엇갈린 둥근 칸: 두 줄마다 박음 점)
  if (k % 2 === 1 && (x + (k >> 1)) % 3 === 0) return SAGE.lo;
  return (x + k) % 3 === 1 ? SAGE.hi : SAGE.c;
};
const hc_liner = wear2("hc_liner", {
  T: SAGE, cell: onion, up: "lapel", inner: [IVORY, IVORY_LO], front: "open", hem: 1, flare: 1,
  bottom: { kind: "none", t: SAGE },
  sleeve: { cuff: SAGE.deep },
  shoes: [0xf0e6d2, 0xc8b89a],
  extra: (c) => {
    if (c.v !== "down" || c.big) return;
    // 금 스냅 단추 (앞섶 옆)
    for (let y = c.n + 2; y < c.hemY; y += 2) c.s.set(c.cx - 2, y, GOLD);
  },
  rim: [0xfff2c8, 0xf0c46a],
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx - 4, n + 2], [m.cx + 2, n + 4]] : v === "side" ? [[m.cx - 1, n + 3]] : [[m.cx - 3, n + 2]]),
});
export const KNB = tone(0xfffaf0, 0xf0e6d2, 0xd6c8ac, 0xa89a7e);
function knitbandHead(g0: Grid, v: V, m: GearM, _fb: FB, top: number): void {
  const g = brush(g0);
  const { cx } = m;
  const S = sh();
  const y = top + 1;
  const H = Math.max(2, Math.round(halfAt(m, y)) - S);
  // 꽈배기 니트 헤어밴드 (두 줄) + 앞 가운데 꼬임 매듭
  for (let x = cx - H; x <= cx + H - 1; x++) {
    g.set(x, y, x === cx - H ? KNB.hi : x >= cx + H - 2 ? KNB.lo : (x + 40) % 3 === 0 ? KNB.lo : KNB.c);
    g.set(x, y - 1, x === cx - H ? KNB.c : x >= cx + H - 2 ? KNB.deep : (x + 41) % 3 === 0 ? KNB.hi : KNB.c);
  }
  if (v === "down") {
    g.set(cx - 2, y - 2, KNB.hi); g.set(cx - 1, y - 2, KNB.c); g.set(cx, y - 2, KNB.lo);
    g.set(cx - 1, y - 1, KNB.lo); g.set(cx - 1, y, KNB.hi);
    g.set(cx + 1, y - 2, GOLD);
  }
}
const hc_knitband = { covers: false, hidesEars: false, head: knitbandHead };
export const STL = tone(0xfffaf0, 0xf0e6d2, 0xd6c8ac, 0xa89a7e);
const hc_stole = artNeck({
  down: ["hcc...ccl", "hcs...scl", "hc.....cl", "ff.....ff"],
  side: ["hccc", "hcsc", ".hcc", "..ff"],
  up: ["hccsccscl", "hcccccccl", "fffffffff"],
  pal: { h: STL.hi, c: STL.c, s: SAGE.c, l: STL.lo, f: STL.deep },
});
const hc_kettle: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const CNV = tone(0xfffaf0, 0xf0e6d2, 0xd6c8ac, 0xa89a7e);
const hc_tote = sidePack({ art: [".w.w.", "w...w", "cCCCc", "cCsCc", "cCCCc", "ddddd"], pal: { w: 0x8a5e3c, c: CNV.c, C: CNV.hi, s: SAGE.c, d: CNV.lo }, strap: 0x8a5e3c });

// ═══════════ 낱개 5 ═══════════
export const DWN = tone(0xf6d488, 0xdca23a, 0xb07a22, 0x7a5212);
function downCape() {
  const paint = (g: Grid, x0: number, x1: number, y0: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y - y0;
      g.set(x, y, k % 3 === 2 ? (x === x1 ? DWN.deep : DWN.lo) : x === x0 ? DWN.hi : x === x1 ? DWN.deep : k % 3 === 0 && x < x0 + 3 ? DWN.hi : DWN.c);
    }
  };
  return {
    headWorn: false,
    back: (g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, sit: number, body: string) => {
      if (body === "king" && layer === "back") return;
      const big = bigBody(fb);
      const S = sh();
      const y0 = big ? Math.round(m.hy) - 2 : m.shY - 1;
      const y1 = Math.min(23, (big ? Math.round(m.hy) + 5 : m.shY + 5) + (sit ? 1 : 0));
      const hw = (big ? 8 : 6) - S;
      if (v === "down" && layer === "back") behindRec(g0, (t) => paint(t, m.cx - hw, m.cx + hw - 1, y0, y1));
      else if (v === "side" && layer === "back") behindRec(g0, (t) => paint(t, Math.max(3, m.cx - 7 + S), m.cx - 1, y0, y1));
      else if (v === "down" && layer === "front" && !objectBody(body)) {
        const g = brush(g0);
        const n = neckY(m, fb);
        // 어깨를 감싼 자락 + 목 앞 스냅 (은)
        for (let y = n + 1; y <= Math.min(y1, n + 4); y++) {
          let l = 99, r = -1;
          for (let x = 1; x <= 18; x++) if (g0.filled(x, y)) { l = Math.min(l, x); r = Math.max(r, x); }
          if (r < 0) continue;
          g.set(l, y, (y - n) % 3 === 0 ? DWN.lo : DWN.hi);
          g.set(r, y, (y - n) % 3 === 0 ? DWN.deep : DWN.lo);
        }
        soft(g0).set(m.cx - 1, n + 1, SILVER);
      }
    },
    head: (g0: Grid, v: V, m: GearM, fb: FB) => {
      if (v !== "up") return;
      const big = bigBody(fb);
      const y0 = big ? Math.round(m.hy) - 1 : m.neck - 1;
      const y1 = Math.min(23, big ? Math.round(m.hy) + 5 : m.shY + 5);
      const hw = (big ? 7 : 6) - sh();
      paint(brush(g0), m.cx - hw, m.cx + hw - 1, y0, y1);
    },
  };
}
const hc_downcape = downCape();
export const PON = tone(0xe2866a, 0xc05a3e, 0x96422a, 0x6a2c1a);
const hc_poncho = wear2("hc_poncho", {
  T: PON, up: "hood", hem: 1, flare: 2, front: "half", zip: 0x2a2c32, cord: 0xe8e0d0, sleeve: false,
  cell: (x, _y, a, b, k) => (k === 4 && x > a && x < b - 1 ? 0xe8e0d0 : edge(PON)(x, a, b)),
  bottom: { kind: "skirt", t: PON, cell: (x, _y, a, b) => edge(PON)(x, a, b) },
  shoes: [0x5a4a34, 0x3a3020],
});
export const TRK = tone(0x5a74b8, 0x2c3e7a, 0x1e2c5a, 0x121c3c);
const hc_track = wear2("hc_track", {
  T: TRK, up: "funnel", hem: 0.6, front: "zip", zip: 0xffffff, zipLo: 0xd8dce4,
  cell: (x, _y, a, b) => (x === a + 1 ? 0xffffff : edge(TRK)(x, a, b)),
  hemCell: (x, a, b) => (x === a ? TRK.c : x >= b - 1 ? TRK.deep : TRK.lo),
  bottom: { kind: "pants", t: TRK, cell: (x, _y, a, b) => (x === a + 1 ? 0xffffff : edge(TRK)(x, a, b)) },
  sleeve: { t: tone(0xffffff, 0xf2f4f8, 0xd8dce4, 0xb8bcc8), cuff: TRK.c },
  shoes: [0xf4f4f0, 0xb8bcc4],
});
export const TRP = tone(0xa4b47a, 0x7a8a4e, 0x5c6a36, 0x3e4824);
function trapperHead(g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void {
  const top = Math.max(top0, 5);
  const T0 = TRP;
  // v2: 정수리를 크게 덮는 올리브 크라운 (두 줄 더 위로) + 앞 이마 크림 털 띠 + 양옆 두 칸 너비 귀덮개
  headCover(g0, m, top + 1, top + 3, 2, (x, y, l, r) => (x === l ? T0.hi : x >= r ? T0.deep : x === r - 1 ? T0.lo : (x + y) % 3 === 0 ? T0.hi : T0.c), 1);
  const g = soft(g0);
  const { cx } = m;
  const H = Math.max(3, Math.round(m.rx)) - Math.max(0, sh() - 1);
  const S = sh();
  const flap = (x: number, w: number) => { for (let dy = 0; dy < 4; dy++) for (let k = 0; k < w; k++) g.set(x + k, top + 3 + dy, dy === 3 ? IVORY_LO : k === 0 ? IVORY : 0xf2e8d4); };
  if (v === "side") flap(cx - 2, 2);
  else { flap(cx - H + Math.min(S, 1), 2); flap(cx + H - 2 - Math.min(S, 1), 2); }
  if (v === "down") for (let x = cx - H + 2; x <= cx + H - 3; x++) g.set(x, top + 3, (x + 40) % 2 ? IVORY : 0xf2e8d4);
}
const hc_trapper = { covers: true, hidesEars: true, head: trapperHead };
const hc_radio: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)

// ── 조립 (이름·값·설명은 protocol items.ts) ──
export const CAMP_RAW: Readonly<Record<string, SsItem>> = {
  hc_shell, hc_tbucket: { covers: true, hidesEars: true, head: hc_tbucket }, hc_sacoche: { neck: hc_sacoche }, hc_tmug, hc_rolltop,
  hc_puffer, hc_nylcap, hc_gaiter, hc_poles, hc_harness,
  hc_utility, hc_campcap, hc_lanyard: { neck: hc_lanyard }, hc_lantern, hc_molle: hc_molleP,
  hc_sherpa, hc_earwarmer: { covers: false, hidesEars: true, head: earwarmerHead }, hc_camera: { neck: hc_camera }, hc_tumbler, hc_chairbag,
  hc_holo, hc_lampbeanie, hc_reflect, hc_orb, hc_sleeping,
  hc_liner, hc_knitband, hc_stole: { neck: hc_stole }, hc_kettle, hc_tote,
  hc_downcape, hc_poncho, hc_track, hc_trapper, hc_radio,
};
export const CAMP_TONES: Readonly<Record<string, T>> = {
  hc_shell: SHL, hc_tbucket: TBK, hc_sacoche: SAC, hc_rolltop: RTP,
  hc_puffer: PFV, hc_nylcap: NCAP, hc_gaiter: GAI, hc_harness: HRN,
  hc_utility: OLV, hc_campcap: KHK, hc_lanyard: PCD, hc_molle: MOL,
  hc_sherpa: SHP, hc_earwarmer: EWM, hc_camera: CHOC, hc_chairbag: CHB,
  hc_holo: HOLO, hc_lampbeanie: LBN, hc_reflect: RFL, hc_sleeping: SLB,
  hc_liner: SAGE, hc_knitband: KNB, hc_stole: STL, hc_tote: CNV,
  hc_downcape: DWN, hc_poncho: PON, hc_track: TRK, hc_trapper: TRP,
};
