// 12/12 바닷가 「마리나 부티크」 하이엔드 코디 (hs_*) — 여섯 벌 × 다섯 점(머리·옷·목·손·등) + 낱개 다섯. 그림 도구는 highEndKit.ts.
// 시안 ~/Desktop/목요일작업/하이엔드코디_1212/v2_옷/스크립트/sea.ts 그대로 (12/12 샌드 리넨·코스트 러너·딥블루 프리다이브는 모래·물빛과 갈리게 대비 한 단계 올린 색).
// 천 4톤(SEA_TONES) = 염색 묶음 (gearDye GEAR_DYE_REGIONS와 같아야 한다 — highEndGear.test). 금속·렌즈·지퍼·밑창·안의 티셔츠·줄무늬 포인트는 그대로.
import { type Color, type FB, type GearM, Grid, SHINE, type SsItem, type T, type V, artNeck, beanieHat, behindRec, bigBody, boxPack, brush, bucketHat, capHat, edge, longPack, neckY, objectBody, onBody, rimGlow, rollPack, sh, shieldShades, sidePack, soft, tone, visorHat, wear2 } from "./highEndKit";
import { hash2 } from "./pixel";


const GOLD = 0xf2c65a, GOLD_LO = 0xb8862a;
const SILVER = 0xeef1f6, SILVER_LO = 0x9aa3b2, SILVER_D = 0x6a7282;
const WHITE = 0xfbfaf6, WHITE_LO = 0xe2e0d8;

// ═══════════ ① 샌드 리넨 (미니멀 럭셔리 · 오트 샌드) ═══════════
export const LIN = tone(0xe2ac6c, 0xb4783e, 0x8a5628, 0x5e3616); // 12/12 대비 한 단계: 모래(#f1dcbc·#d6ad7c)와 갈리게 토스티드 샌드(명도↓·채도↑)
const linCell = (x: number, y: number, a: number, b: number): Color => {
  if (x === a) return LIN.hi;
  if (x === b) return LIN.deep;
  if (x === b - 1) return LIN.lo;
  // 리넨 슬럽 결: 성긴 밝은 실 + 드문 그늘 주름
  const h = hash2(x, y, 211);
  return h < 0.1 ? LIN.hi : h > 0.93 ? LIN.lo : LIN.c;
};
const TORT = 0x6e4426;
const hs_linen = wear2("hs_linen", {
  T: LIN, cell: linCell, up: "collar", inner: [0xfdfcf8, 0xe6e2d8], front: "btn", zip: TORT, zipLo: TORT, hem: 0.62, pad: 1,
  bottom: { kind: "pants", t: LIN, cell: (x, y, a, b) => (x === a ? LIN.c : x === b ? LIN.deep : x === b - 1 ? LIN.deep : (y + x) % 4 === 0 ? LIN.c : LIN.lo) },
  hemCell: (x, a, b) => (x === a ? LIN.c : x >= b - 1 ? LIN.deep : LIN.lo),
  sleeve: { len: 2, cuff: LIN.lo },
  shoes: [0x8a6040, 0x5a3a22],
  extra: (c) => {
    const { s, v, cx } = c;
    if (v !== "down") return;
    // 허리 끈 매듭 (흰 끈) + 가슴 주머니
    const wy = c.hemY + 1;
    if (c.g0.filled(cx - 2, wy)) s.set(cx - 2, wy, WHITE);
    if (c.g0.filled(cx - 2, wy + 1)) s.set(cx - 2, wy + 1, WHITE_LO);
    if (!c.big) { const [, r] = c.at(c.n + 2); s.set(r - 2, c.n + 2, LIN.lo); s.set(r - 3, c.n + 2, LIN.lo); }
  },
  rim: [0xfff4d8, 0xf2c65a],
  sheen: ({ v, m, n }) => (v === "up" ? [[m.cx - 3, n + 2]] : [[m.cx + (v === "side" ? 0 : -3), n + 2]]),
});
export const RAF = tone(0xffe496, 0xecbe56, 0xc48e2c, 0x8a601a);
const hs_raffia = bucketHat({
  T: RAF, wide: true, band: 0x26221e, bandHi: 0x4c4640,
  cell: (x, y, l, r) => (x === l ? RAF.hi : x === r ? RAF.deep : x === r - 1 ? RAF.lo : (x + y) % 2 ? RAF.c : RAF.hi),
});
export const SHD = tone(0xd0905a, 0x8e5630, 0x60381c, 0x3a2210);
const LENS_D = 0x1a2230, LENS_B = 0x34586a;
const hs_shadecord = artNeck({
  down: ["c.....c", ".c...c.", "hfFgFfl", "fLb.Lbf"],
  side: ["cc..", "..c.", "..hF", "..Lb"],
  up: [".ccccc."],
  pal: { c: SHD.c, h: SHD.hi, f: SHD.lo, F: SHD.c, l: SHD.deep, g: GOLD, L: LENS_D, b: LENS_B },
});
const hs_pvctote: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const PAR = tone(0xf0cc94, 0xd2a060, 0xa8763a, 0x76501e);
const hs_parasol = longPack({
  len: 12, strap: 0x6e4a2c,
  cols: (u, k) => {
    if (u > 0.96) return [null, GOLD, null];
    if (u > 0.3) {
      // 접은 캔버스 — 샌드·흰 줄이 두 줄씩 번갈아 감긴다 (위 끝은 가늘게)
      const st = Math.floor(k / 2) % 2 === 0;
      const a = st ? PAR.c : WHITE;
      const b = st ? PAR.lo : WHITE_LO;
      return u > 0.88 ? [null, a, b, null] : [st ? PAR.hi : WHITE, a, b, PAR.deep];
    }
    // 나무 손잡이 + 끝 마개
    return [null, null, u < 0.05 ? 0x3a2e22 : 0xb08a5a, null];
  },
});

// ═══════════ ② 블랙 서프 테크 (테크웨어 · 블랙 + 애시드 라임) ═══════════
export const BLK = tone(0x6a6e78, 0x33363e, 0x24262c, 0x131418);
const LIME = 0xc8f23c, LIME_LO = 0x8cbc1e;
const hs_rash = wear2("hs_rash", {
  T: BLK, up: "funnel", hem: 0.6, front: "half", zip: LIME, zipLo: LIME_LO,
  cell: (x, y, a, b, k) => (x === a + 1 && k > 0 ? LIME_LO : x === b - 2 && k > 1 && y % 2 ? LIME : edge(BLK)(x, a, b)),
  hemCell: (x, a, b) => (x === a ? LIME : x >= b - 1 ? LIME_LO : LIME),
  bottom: { kind: "shorts", t: tone(0x4a4e56, 0x1e2026, 0x14151a, 0x0a0a0d), cell: (x, _y, a, b) => (x === a || x === a + 1 ? LIME : x === b ? 0x0a0a0d : x === b - 1 ? 0x14151a : 0x1e2026) },
  sleeve: { cuff: LIME },
  shoes: null,
  extra: (c) => {
    if (c.v !== "down" || c.big) return;
    const [, r] = c.at(c.n + 2);
    c.s.set(r - 2, c.n + 1, 0x9aa6b4);
  },
});
const hs_shield = { covers: false, hidesEars: false, head: shieldShades({ T: BLK, mirror: [0xeaff80, 0xb4f040, 0x40d0a0, 0x3a7ad8, 0x7c4ad2] }) };
export const LIMT = tone(0xe8ff90, 0xc8f23c, 0x8cbc1e, 0x5a7a10);
const hs_drybag = artNeck({
  down: ["L.....L", ".l...l.", "..LpL..", "..pKp..", "..pSp..", "..lLl.."],
  side: ["LL..", "..l.", "..Lp", "..pK", "..ll"],
  up: [".LlLlL."],
  pal: { L: LIMT.c, l: LIMT.lo, p: 0xd6eef4, K: 0x202228, S: 0x5a8ad0 },
});
const hs_actioncam: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const CARB = tone(0x50545e, 0x30323a, 0x202228, 0x121316);
const hs_carbon0 = longPack({
  len: 11, strap: LIME,
  cols: (u, k) => {
    const tipT = u > 0.93, tipB = u < 0.05;
    if (tipT) return [null, LIME, CARB.c, null];
    if (tipB) return [null, LIME, LIME_LO, null];
    // 카본 능직 결(한 줄 걸러 엇갈린 밝은 칸) + 가운데 라임 스트링어 + 양쪽 라임 레일, 아래쪽 핀
    const weave = (j: number) => ((k + j) % 2 === 0 ? CARB.hi : CARB.c);
    const fin = u > 0.08 && u < 0.2;
    return [LIME, weave(0), k % 4 === 0 ? LIME : CARB.lo, weave(1), LIME_LO, ...(fin ? [CARB.deep] : [])];
  },
});
const CARBON_RIM = rimGlow("hs_carbon", [0xeaff9a, 0xc8f23c]);
const hs_carbon = { ...hs_carbon0, glow: (g0: Grid, _v: V, _m: GearM, _fb: FB, _t: number, body: string) => { if (!objectBody(body)) CARBON_RIM(g0); } };

// ═══════════ ③ 선셋 비치 클럽 (리조트 · 코랄 테리 + 크림 + 터쿼이즈) ═══════════
export const COR = tone(0xffb096, 0xec7456, 0xc4553e, 0x93392a);
const CREAM = 0xfff3e0, CREAM_LO = 0xe6d2b6;
const terry = (x: number, y: number, a: number, b: number): Color => (x === a ? COR.hi : x === b ? COR.deep : x === b - 1 ? COR.lo : (x + y * 2) % 4 === 0 ? COR.hi : COR.c);
const hs_terry = wear2("hs_terry", {
  T: COR, cell: terry, up: "collar", inner: [CREAM, CREAM_LO], front: "btn", zip: CREAM, hem: 0.62,
  hemCell: (x, a, b) => (x === a || x === b ? COR.lo : CREAM),
  bottom: { kind: "shorts", t: COR, cell: (x, y, a, b) => (y % 2 === 0 && (x === a || x === b) ? CREAM : terry(x, y, a, b)) },
  sleeve: { len: 2, cuff: CREAM },
  shoes: [0xf6f6f2, 0xc8c8c4],
  extra: (c) => {
    if (c.v !== "down" || c.big) return;
    const [, r] = c.at(c.n + 2);
    if (r - 2 > c.cx + 1) { c.s.set(r - 2, c.n + 2, CREAM); c.s.set(r - 3, c.n + 2, CREAM_LO); }
  },
  rim: [0xfff3e0, 0xffc27a],
  sheen: ({ v, m, n }) => (v === "up" ? [[m.cx + 1, n + 2]] : [[m.cx - 3, n + 2], [m.cx + 2, n + 1]]),
});
const hs_visor = { covers: false, hidesEars: false, head: visorHat({ T: COR, band: CREAM, bandHi: 0xffffff, badge: [[-1, 1, CREAM]] }) };
export const TURQ = tone(0x8cf2ea, 0x3ac8c0, 0x1e9a94, 0x106a66);
const hs_beads = artNeck({
  down: ["w.....w", ".wqwqw.", "t.....t", ".tcTct."],
  side: ["w...", "ww..", ".tt.", "..tc"],
  up: [".wqwqw."],
  pal: { w: 0xfff8ee, q: 0xdcd0be, t: TURQ.c, T: TURQ.hi, c: COR.c },
});
const hs_spritz: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const TWL = tone(0xfffbf2, 0xf2e6d2, 0xd8c6aa, 0xae987a);
const hs_towelroll = rollPack({ T: TWL, stripe: COR.c, band: 0x8a5a34, strap: 0x8a5a34 });

// ═══════════ ④ 하버 스트릿 (스트릿 · 코발트 + 화이트 + 세이프티 오렌지) ═══════════
export const COB = tone(0x6c8ef6, 0x305ce2, 0x2246aa, 0x142c76);
const ORG = 0xf47a24;
const anorak = (x: number, y: number, a: number, b: number, k: number): Color => {
  if (k === 2) return x === a ? 0xffffff : x >= b - 1 ? WHITE_LO : WHITE; // 가슴 흰 배색 띠
  return edge(COB)(x, a, b);
};
const hs_anorak = wear2("hs_anorak", {
  T: COB, cell: anorak, up: "hood", hem: 0.82, pad: 1, front: "half", zip: 0x1e2026, zipLo: 0x3a3e46, cord: ORG, hoodEdge: 0xffffff,
  hemCell: (x, a, b) => (x === a ? COB.c : x >= b - 1 ? COB.deep : (x + 40) % 2 ? COB.lo : COB.c),
  bottom: { kind: "shorts", t: tone(0xb4b8c0, 0x8a8e98, 0x6a6e78, 0x4a4e58), cell: (x, _y, a, b) => (x === a ? 0xb4b8c0 : x === b ? 0x4a4e58 : x === b - 1 ? 0x6a6e78 : x === a + 1 ? 0x6a6e78 : 0x8a8e98) },
  sleeve: { cuff: 0xffffff },
  shoes: [0xf6f6f2, 0xc8c8c4],
  extra: (c) => {
    if (c.v === "down") {
      // 캥거루 주머니 (밑단 위 가운데 짙은 줄)
      const y = c.hemY - 1;
      for (let x = c.cx - 2; x <= c.cx + 1; x++) if (c.g0.filled(x, y)) c.g.set(x, y, COB.lo);
    }
  },
  backExtra: (c) => {
    const y = c.big ? c.y0 + 1 : c.n + 1;
    const [l, r] = c.at(y);
    for (let x = l; x <= r; x++) if (c.g0.filled(x, y)) c.g.set(x, y, x === l ? 0xffffff : WHITE_LO);
  },
  rim: [0xffffff, 0xffb070],
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx - 4, n + 2]] : v === "side" ? [[m.cx, n + 3]] : [[m.cx + 2, n + 3]]),
});
export const ORT = tone(0xffac64, 0xf47a24, 0xc85a14, 0x8a3a0a);
const hs_beanie = { covers: true, hidesEars: true, head: beanieHat({ T: ORT, badge: [[1, 2, 0x1e2026]] }) };
const TAG = tone(0x5a6070, 0x2a2e38, 0x1c1f26, 0x0e1014);
const hs_cuban = artNeck({
  down: ["S.....S", "sS...Ss", ".sSsSs.", "...hT..", "...Td.."],
  side: ["S...", "sS..", ".sSs", "...h", "...T"],
  up: ["SsSsSsS"],
  pal: { S: SILVER, s: SILVER_D, h: TAG.hi, T: TAG.c, d: TAG.deep },
});
const hs_cruiser: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const NYL = tone(0x5a5e68, 0x2c2e36, 0x1e2026, 0x101116);
const hs_sling = sidePack({ art: ["kkkkk", "kKSkk", "kkkkd", ".ddd."], pal: { k: NYL.c, K: NYL.hi, S: SILVER, d: NYL.deep }, strap: NYL.lo, strapLo: ORG });

// ═══════════ ⑤ 코스트 러너 (애슬레저 · 민트 + 화이트 + 블랙) ═══════════
export const MNT = tone(0x8cffc8, 0x1cd68c, 0x0e9e64, 0x086a42); // 12/12 대비 한 단계: 물빛(하늘 파랑)과 갈리게 초록 쪽·채도↑
const hs_runset = wear2("hs_runset", {
  T: MNT, up: "funnel", hem: 0.5, front: "zip", zip: 0xffffff, zipLo: 0xd8e4e0,
  cell: (x, _y, a, b, k) => (k === 1 && (x === a || x === b) ? 0xffffff : edge(MNT)(x, a, b)),
  hemCell: (x, a, b) => (x === a ? MNT.c : x >= b - 1 ? MNT.deep : MNT.lo),
  bottom: { kind: "shorts", t: tone(0x4a4c54, 0x1c1d22, 0x121317, 0x08080a) },
  sleeve: { cuff: 0xffffff },
  shoes: [0xf6f8f8, MNT.c],
});
export const RUNC = tone(0xffffff, 0xeef3f2, 0xcbd6d6, 0x98a6a6);
const hs_runcap = { covers: true, hidesEars: true, head: capHat({ T: RUNC, cell: (x, y, l, r) => (x === l ? RUNC.hi : x === r ? RUNC.deep : x === r - 1 ? RUNC.lo : (x + y) % 3 === 0 ? RUNC.lo : RUNC.c), brim: tone(0x8cffc8, 0x1cd68c, 0x0e9e64, 0x086a42), badge: [[0, -1, MNT.c]] }) };
export const BAND = tone(0xffffff, 0xf0f2f2, 0xd2d8d8, 0xa2acac);
function neckbandNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const n = neckY(m, fb);
  const big = bigBody(fb) && !objectBody(body);
  const half = big ? 5 : (fb === "tall" ? 3 : 4) + (objectBody(body) ? 1 : 0);
  const x0 = v === "side" ? m.cx - half + 1 : m.cx - half;
  const x1 = m.cx + half - 1;
  if (v === "up") { for (let x = x0; x <= x1; x++) g.set(x, n, x === x0 ? BAND.hi : x >= x1 - 1 ? BAND.lo : BAND.c); return; }
  if (v === "side") {
    for (let x = x0; x <= x0 + 2; x++) g.set(x, n, BAND.c);
    g.set(x0 + 3, n, BAND.lo);
    g.set(x0 + 3, n + 1, MNT.c);
    return;
  }
  // 앞: 어깨 양쪽 넥밴드 + 늘어진 이어버드 (민트 끝)
  for (const x of [x0, x0 + 1, x1 - 1, x1]) g.set(x, n, x <= x0 ? BAND.hi : x >= x1 ? BAND.deep : BAND.c);
  for (const [x, d] of [[x0 + 1, 1], [x1 - 1, 1]] as const) { g.set(x, n + d, BAND.lo); g.set(x, n + d + 1, MNT.c); }
}
const hs_neckband = { neck: neckbandNeck };
const hs_bottle: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
const FLASK = 0x9ad8f4, FLASK_LO = 0x5aaed8;
function hydroPack() {
  const paint = (g: Grid, x0: number, x1: number, y0: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const zig = (x - x0 + y) % 3 === 0 && y > y0 && y < y1;
      g.set(x, y, zig ? 0x1e2026 : x === x0 ? MNT.hi : x === x1 ? MNT.deep : (x + y) % 2 ? MNT.c : MNT.lo);
    }
  };
  return {
    headWorn: false,
    back: (g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, _s: number, body: string) => {
      if (objectBody(body)) return;
      const g = brush(g0);
      const n = neckY(m, fb);
      const big = bigBody(fb);
      if (v === "down" && layer === "front") {
        // v2: 몸통 양옆을 감싸는 민트 메시 옆판 (실루엣 끝까지 — 멀리서도 조끼 모양) + 앞 어깨끈 + 가슴 양쪽 소프트 플라스크
        for (let y = n + 1; y <= n + 4; y++) {
          let a = 99, z = -1;
          for (let x = 2; x <= 17; x++) if (g0.filled(x, y)) { a = Math.min(a, x); z = Math.max(z, x); }
          if (z < 0) continue;
          // 이미 칠한 칸 색만 바꾼다 (새 칸 아님)
          if (y > 26) continue;
          for (const x of [a, a + 1]) if (g0.filled(x, y)) g0.set(x, y, x === a ? MNT.hi : MNT.c);
          for (const x of [z - 1, z]) if (g0.filled(x, y)) g0.set(x, y, x === z ? MNT.deep : MNT.lo);
        }
        const l = big ? m.cx - 4 : m.shL + 1;
        const r = big ? m.cx + 3 : m.shR - 1;
        for (let y = n + 1; y <= n + 4; y++) for (const x of [l, r]) if (g0.filled(x, y)) g.set(x, y, y === n + 1 ? MNT.hi : MNT.c);
        for (const x of [l, r]) {
          if (g0.filled(x, n + 1)) soft(g0).set(x, n + 1, 0x1e2026);
          for (let y = n + 2; y <= n + 3; y++) if (g0.filled(x, y)) g.set(x, y, y === n + 2 ? FLASK : FLASK_LO);
        }
        if (g0.filled(m.cx - 1, n + 2)) soft(g0).set(m.cx - 1, n + 2, MNT.deep);
        if (g0.filled(m.cx, n + 2)) soft(g0).set(m.cx, n + 2, MNT.deep);
      } else if (v === "side" && layer === "back") {
        const y0 = big ? Math.round(m.hy) - 2 : m.shY;
        behindRec(g0, (t) => paint(t, Math.max(2 + sh(), m.cx - 6 + sh()), m.cx - 4, y0, Math.min(23, y0 + 4)));
      } else if (v === "side" && layer === "front") {
        for (let y = n + 1; y <= n + 3; y++) if (g0.filled(m.cx, y)) g.set(m.cx, y, y === n + 2 ? FLASK : MNT.c);
      }
    },
    head: (g0: Grid, v: V, m: GearM, fb: FB) => {
      if (v !== "up") return;
      const big = bigBody(fb);
      {
        // 뒤: 등 양옆 메시 옆판 (실루엣 끝까지)
        const n = neckY(m, fb);
        for (let y = n + 1; y <= n + 4; y++) {
          let a = 99, z = -1;
          for (let x = 2; x <= 17; x++) if (g0.filled(x, y)) { a = Math.min(a, x); z = Math.max(z, x); }
          if (z < 0) continue;
          if (y > 26 || z - a < 5) continue;
          for (const [x, c] of [[a, MNT.hi], [a + 1, MNT.c], [z - 1, MNT.lo], [z, MNT.deep]] as const) if (g0.filled(x, y)) g0.set(x, y, c);
        }
      }
      const w = (fb === "tall" ? 5 : 6) - Math.min(sh(), 2);
      const x0 = Math.round(m.cx - w / 2);
      const y0 = (big ? Math.round(m.hy) + 1 : m.shY + 1);
      paint(brush(g0), x0, x0 + w - 1, y0, Math.min(23, y0 + 4));
    },
    glow: (g0: Grid, v: V, m: GearM, fb: FB) => {
      if (v !== "down") return;
      const n = neckY(m, fb);
      const l = bigBody(fb) ? m.cx - 4 : m.shL + 1;
      onBody(soft(g0)).set(l, n + 2, SHINE);
    },
  };
}
const hs_hydro0 = hydroPack();
const HYDRO_RIM = rimGlow("hs_hydro", [0xffffff, 0xb8ffe8]);
const hs_hydro = { ...hs_hydro0, glow: (g0: Grid, _v: V, _m: GearM, _fb: FB, _t: number, body: string) => { if (!objectBody(body)) HYDRO_RIM(g0); } };

// ═══════════ ⑥ 딥블루 프리다이브 (네오프렌 쿠튀르 · 딥 틸 + 실버) ═══════════
export const NEO = tone(0x5ae4e8, 0x0a9aa6, 0x066a76, 0x033e48); // 12/12 대비 한 단계: 밤에 묻히지 않게 명도·채도↑ (물빛보다 초록 쪽 페트롤)
const NAVY = tone(0x4a5a8a, 0x1e2a4a, 0x141d36, 0x0a1022);
const hs_neo = wear2("hs_neo", {
  T: NEO, up: "funnel", hem: 0.68, front: "diag", zip: SILVER, zipLo: SILVER_LO,
  cell: (x, y, a, b, k) => {
    // 가슴을 가로지르는 은빛 테이핑 + 옆 짙은 패널
    if (k === 2 && x > a && x < b - 1) return x % 2 ? 0xeefcff : 0xa4e6ec;
    if (x === a + 1 && k > 2) return NEO.lo;
    return edge(NEO)(x, a, b);
  },
  bottom: { kind: "pants", t: NAVY, cell: (x, _y, a, b) => (x === a ? NAVY.hi : x === b ? NAVY.deep : x === b - 1 ? NAVY.lo : x === a + 1 ? NEO.lo : NAVY.c) },
  sleeve: { cuff: SILVER_LO },
  shoes: [0x2a2c32, 0x16181c],
  rim: [0xe8fbff, 0x8ae8f0],
  sheen: ({ v, m, n }) => (v === "down" ? [[m.cx + 2, n + 1], [m.cx - 4, n + 4]] : v === "side" ? [[m.cx + 1, n + 2]] : [[m.cx - 3, n + 2]]),
});
export const MSK = tone(0x5ae4e8, 0x0a9aa6, 0x066a76, 0x033e48);
function maskHead(g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void {
  const g = brush(g0);
  const top = Math.max(top0, 4);
  const { cx } = m;
  const H = Math.max(3, Math.round(m.rx));
  const S = sh();
  const y = top + 1;
  // 머리를 감는 실리콘 끈 (두 겹) + 이마 위로 올린 마스크 (두 알 미러 렌즈 + 실버 테)
  for (let x = cx - H + S; x <= cx + H - 1 - S; x++) g.set(x, y, x === cx - H ? MSK.hi : x >= cx + H - 2 ? MSK.lo : MSK.c);
  if (v === "up") {
    g.set(cx - 1, y, MSK.deep); g.set(cx, y, SILVER); g.set(cx - 1, y - 1, MSK.c); g.set(cx, y - 1, MSK.lo);
    return;
  }
  if (v === "side") {
    const fx = cx + H - 2 - S;
    for (let x = fx - 2; x <= fx; x++) { g.set(x, y - 2, SILVER); g.set(x, y - 1, x === fx ? MSK.deep : 0x9ad8f0); }
    g.set(fx + 1, y - 1, MSK.lo);
    g.set(fx - 2, y - 1, SHINE);
    return;
  }
  const L = cx - 3, R = cx + 2;
  for (let x = L; x <= R; x++) g.set(x, y - 2, x === L ? SILVER : x === R ? SILVER_LO : SILVER);
  for (let x = L; x <= R; x++) g.set(x, y - 1, x === L || x === R ? MSK.c : x === cx - 1 || x === cx ? MSK.deep : x < cx ? 0x9ad8f0 : 0x5aa8d8);
  g.set(L + 1, y - 1, SHINE);
}
const hs_mask = { covers: false, hidesEars: false, head: maskHead };
const CHK = tone(0x3c4a74, 0x1e2a4a, 0x141d36, 0x0a1022);
const hs_pearl = artNeck({
  down: ["hNNNNNn", ".p.p.p.", "...s...", "..PQ...", "..qQ..."],
  side: ["hNNn", "..p.", "...s", "..PQ"],
  up: ["hNNNNNn"],
  pal: { h: CHK.hi, N: CHK.c, n: CHK.lo, p: 0xfffaf2, s: SILVER_LO, P: 0xfffaf2, Q: 0xe8dccc, q: 0xd0c2b0 },
});
const hs_fins: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const MESH = tone(0x5ae4e8, 0x0a9aa6, 0x066a76, 0x033e48);
const hs_meshbag = boxPack({
  w: 7, h: 6, strap: 0xf2c65a, strapLo: 0xc89a2a,
  paint: (g, x0, x1, y0, y1, v) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const edgeC = y === y0 || y === y1 || x === x0 || x === x1;
      g.set(x, y, edgeC ? (y === y0 ? MESH.hi : x === x1 || y === y1 ? MESH.deep : MESH.c) : (x + y) % 2 ? MESH.lo : 0x0a3036);
    }
    // 노란 손잡이 + 안에 든 핀 끝 (검정)
    if (v !== "side") { g.set(x0 + 2, y0 - 1, 0xf2c65a); g.set(x1 - 2, y0 - 1, 0xf2c65a); }
    g.set(x0 + 1, y0, 0x14161a);
  },
});

// ═══════════ 낱개 5 ═══════════
export const SHEER = tone(0xffffff, 0xf4f6f8, 0xd8dee6, 0xaeb8c4);
// 시스루 비치 로브: 발목까지 · 한 칸 걸러 비치는 결 (몸이 비쳐 보인다) · 허리 리본 끈
const hs_robe = wear2("hs_robe", {
  T: SHEER, up: "lapel", inner: [0xe8ecf0, 0xd0d6de], front: "none", hem: 1, flare: 1,
  cell: (x, y, a, b) => (x === a || x === b || x === b - 1 ? edge(SHEER)(x, a, b) : (x + y) % 2 === 0 ? (null as unknown as Color) : (x + y) % 4 === 1 ? SHEER.hi : SHEER.c),
  bottom: { kind: "none", t: SHEER },
  sleeve: { cuff: SHEER.lo },
  shoes: [0xc8a070, 0x8a6a44],
  extra: (c) => {
    if (c.v === "up" || c.big) return;
    const y = c.n + 3;
    if (c.v === "down") { c.s.set(c.cx - 1, y, GOLD); c.s.set(c.cx, y, GOLD_LO); c.s.set(c.cx, y + 1, GOLD_LO); }
  },
});
export const PINB = tone(0xfff0c0, 0xf2c65a, 0xc89a2a, 0x8a6414);
function pinHead(g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void {
  const g = brush(g0);
  const top = Math.max(top0, 3);
  const { cx } = m;
  const H = Math.max(3, Math.round(m.rx));
  if (v === "up") {
    // 뒤: 뒷머리에 비스듬한 진주 핀 둘
    for (const [x, y] of [[cx - 2, top + 1], [cx - 1, top + 2]] as const) g.set(x, y, PINB.c);
    g.set(cx + 1, top + 1, 0xfffaf2); g.set(cx + 2, top + 1, 0xe8dccc);
    return;
  }
  const x0 = (v === "side" ? cx - 1 : cx + H - 4) - sh();
  // 머리 오른쪽 위: 금 막대 핀 둘 (엇갈림) + 진주 셋
  for (let k = 0; k < 3; k++) g.set(x0 + k, top + 1, k === 0 ? PINB.hi : k === 2 ? PINB.lo : PINB.c);
  for (let k = 0; k < 2; k++) g.set(x0 + k + 1, top + 2, k === 0 ? PINB.c : PINB.deep);
  g.set(x0 - 1, top + 1, 0xfffaf2);
  g.set(x0 + 3, top + 2, 0xfffaf2);
  g.set(x0 + 3, top + 1, 0xe8dccc);
}
const hs_pin = { covers: false, hidesEars: false, head: pinHead };
export const PAD = tone(0xff9a7c, 0xf4683e, 0xc84a26, 0x8a3014);
const hs_sup = longPack({
  len: 12, strap: 0x2a2c32,
  cols: (u) => {
    if (u > 0.94) return [0x2a2c32, 0x2a2c32];
    if (u < 0.3) return [PAD.hi, PAD.c, u < 0.06 ? PAD.deep : PAD.lo];
    return [null, u > 0.9 ? 0x2a2c32 : 0x3a3e46];
  },
});
const hs_cooler: SsItem = {}; // 손 그림은 heldGear.ts (HELD_ART — 손 칸 크기 규칙)
export const CRO = tone(0xfffaee, 0xf2e6cc, 0xd6c4a2, 0xa89478);
const hs_crochet = wear2("hs_crochet", {
  T: CRO, up: "crew", hem: 0.66, front: "none",
  cell: (x, y, a, b) => (x === a || x === b || x === b - 1 ? edge(CRO)(x, a, b) : (x % 2 === 1 && y % 2 === 0) ? (null as unknown as Color) : (x + y) % 3 === 0 ? CRO.hi : CRO.c),
  hemCell: (x, a, b) => (x === a ? CRO.c : x >= b - 1 ? CRO.deep : (x % 2 ? CRO.lo : CRO.hi)),
  bottom: { kind: "shorts", t: tone(0x4a5a8a, 0x22305a, 0x182244, 0x0e152c) },
  sleeve: { len: 2, cuff: CRO.lo },
  shoes: [0x8a6040, 0x5a3a22],
});

// ── 조립 (이름·값·설명은 protocol items.ts) ──
export const SEA_RAW: Readonly<Record<string, SsItem>> = {
  hs_linen, hs_raffia: { covers: true, hidesEars: true, head: hs_raffia }, hs_shadecord: { neck: hs_shadecord }, hs_pvctote, hs_parasol,
  hs_rash, hs_shield, hs_drybag: { neck: hs_drybag }, hs_actioncam, hs_carbon,
  hs_terry, hs_visor, hs_beads: { neck: hs_beads }, hs_spritz, hs_towelroll,
  hs_anorak, hs_beanie, hs_cuban: { neck: hs_cuban }, hs_cruiser, hs_sling,
  hs_runset, hs_runcap, hs_neckband, hs_bottle, hs_hydro,
  hs_neo, hs_mask, hs_pearl: { neck: hs_pearl }, hs_fins, hs_meshbag,
  hs_robe, hs_crochet, hs_pin, hs_sup, hs_cooler,
};
export const SEA_TONES: Readonly<Record<string, T>> = {
  hs_linen: LIN, hs_raffia: RAF, hs_shadecord: SHD, hs_parasol: PAR,
  hs_rash: BLK, hs_shield: BLK, hs_drybag: LIMT, hs_carbon: CARB,
  hs_terry: COR, hs_visor: COR, hs_beads: TURQ, hs_towelroll: TWL,
  hs_anorak: COB, hs_beanie: ORT, hs_cuban: TAG, hs_sling: NYL,
  hs_runset: MNT, hs_runcap: RUNC, hs_neckband: BAND, hs_hydro: MNT,
  hs_neo: NEO, hs_mask: MSK, hs_pearl: CHK, hs_meshbag: MESH,
  hs_robe: SHEER, hs_crochet: CRO, hs_pin: PINB, hs_sup: PAD,
};
