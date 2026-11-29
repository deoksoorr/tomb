import type { GearM, GearView } from "./avatarGear";
import { darken, Grid, lighten, type Color } from "./pixel";
import { FIT_X0, FIT_X1, FIT_Y1, SAFE_TOP, type SsItem } from "./seasonSetKit";

// 11/29 비밀 수레 「밤의 셀렉트숍」 한정 외형 「셀렉트숍 주인 유령」(boutique) 덧그림 — 시안(~/Desktop/목요일작업/셀렉트숍시안 13·검사스크립트/art_body.ts)을 옮겼다.
// 뼈대 = 고양이 유령(cat — 귀·주둥이). 붕어빵 장수(vendor)와 같은 방식: avatarCore drawFrame이 boutique 몸이면 가짜 id를 붙여 그린다 (착용 목록에는 오지 않는다).
//  bd_boutique_base : 몸통 — 금 단추 재킷 (몸 부위 색 · 공단 깃 · 금 밑단 테). 옷 칸 꾸미기를 입으면 재킷 대신 그 옷
//  bd_boutique      : 등 뒤 고양이 꼬리 + 금 꼬리 반지 (망토류를 걸치면 망토 속 · 물에서는 물속) · 목 아스콧 스카프(포인트 색 — 목 꾸미기를 하면 푼다)
//                     · 캣아이 선글라스(금 브리지 · 은빛 테 · 보랏빛 그라데이션 렌즈 — 눈을 가리는 머리 꾸미기를 쓰면 벗는다) · NPC 전용 렌즈 반짝·흘끗
// 11/29 운영자: 렌즈 둘레에 1px 밝은 테 (어떤 털 색, 검은 털에서도 선글라스가 보이게)
// 시트 칠은 모두 칸 안 (x 1~18, y 26 이하, 맨 위 3줄 비움 — 시안 검사: 몸 112프레임 · 꾸미기 160점 × 112프레임에서 이 덧그림 탓 칸 끝 0)

type V = GearView;

export const BOUTIQUE_JACKET = 0x2b2433;
export const BOUTIQUE_ASCOT = 0xb03a58;
const GOLD = 0xe0b85a;
const GOLD_HI = 0xfff0b4;
const GOLD_LO = 0xa47a2c;
const LENS_T = 0x17131f;
const LENS_B = 0x3e2c52;
const LENS_HI = 0x6a6a92;
/** 렌즈 둘레 밝은 테 (은빛) */
const RIM = 0xd6d2e2;

/** 눈을 가리는 머리 꾸미기 (쓰면 선글라스를 벗는다 — 안경 두 개가 겹치지 않게) */
export const BOUTIQUE_FACE_ITEMS: ReadonlySet<string> = new Set(["hat_glasses", "ns_cateye", "ns_goggle"]);

/** 프레임마다 avatarCore drawFrame이 채운다 (seasonSetGear ssFrameCtx · ssBeginFrame) */
type Ctx = {
  head: Color;
  body: Color | null;
  accent: Color | null;
  outfit: boolean;
  neckBusy: boolean;
  faceBusy: boolean;
  cape: boolean;
  group: string;
  sit: number;
};
const CTX: Ctx = {
  head: 0xefe6d8,
  body: null,
  accent: null,
  outfit: false,
  neckBusy: false,
  faceBusy: false,
  cape: false,
  group: "",
  sit: 0,
};
export function setBoutiqueCtx(c: Partial<Ctx>): void {
  Object.assign(CTX, c);
}
export function boutiqueBeginFrame(group: string): void {
  CTX.group = group;
}
/** 셀렉트숍 주인 NPC 연출 (렌즈 반짝 · 선글라스를 코끝으로 내리고 흘끗) — NPC 그림을 구울 때만 켠다 */
const NPC = { peek: false, glint: false };
export function withBoutiqueNpc<T>(o: { peek?: boolean; glint?: boolean }, fn: () => T): T {
  NPC.peek = !!o.peek;
  NPC.glint = !!o.glint;
  try {
    return fn();
  } finally {
    NPC.peek = false;
    NPC.glint = false;
  }
}

/** 칸 안전 범위 밖 칠은 버린다 */
function brush(g: Grid): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => {
      x |= 0;
      y |= 0;
      if (x >= FIT_X0 && x <= FIT_X1 && y <= FIT_Y1 && y >= SAFE_TOP) set(x, y, c, a);
    },
  });
}

function torsoRows(m: GearM, sit: number): { top: number; bot: number; span: (y: number) => [number, number] } {
  const sitDrop = sit === 1 ? 3 : sit === 2 ? 2 : 0;
  const top = 18 + sitDrop;
  const bot = sit === 1 ? 26 : 24 + (sit === 2 ? 1 : 0);
  const spread = sit === 1 ? 0.75 : 0.5;
  return {
    top,
    bot,
    span: (y) => {
      const hw = 3 + (y - top) * spread;
      return [Math.floor(m.cx - hw), Math.ceil(m.cx + hw)];
    },
  };
}

// ── 재킷 (몸통 덧그림 자리) ──
function jacket(g0: Grid, v: V, m: GearM, layer: "back" | "front", sit: number): void {
  if (layer !== "front" || CTX.outfit) return;
  const g = brush(g0);
  const base = CTX.body ?? BOUTIQUE_JACKET;
  const hi = lighten(base, 0.2);
  const lo = darken(base, 0.3);
  const satin = lighten(base, 0.34);
  const { cx } = m;
  const { top, bot, span } = torsoRows(m, sit);
  for (let y = top; y <= bot; y++) {
    const [l, r] = span(y);
    for (let x = l; x < r; x++) {
      let c = x === l ? hi : x >= r - 2 ? lo : base;
      if (y === bot) c = (x + y) % 3 === 0 ? GOLD_HI : GOLD;
      g.set(x, y, c);
    }
  }
  const n = m.neck;
  if (v === "down") {
    g.set(cx - 3, n + 1, satin);
    g.set(cx - 2, n + 2, satin);
    g.set(cx + 2, n + 1, satin);
    g.set(cx + 1, n + 2, satin);
    for (let y = n + 3; y < bot; y++) g.set(cx - 1, y, lo);
    g.set(cx, n + 3, GOLD);
    if (n + 4 < bot) g.set(cx, n + 4, GOLD_LO);
  } else if (v === "side") {
    const [, r] = span(n + 2);
    g.set(r - 2, n + 1, satin);
    g.set(r - 1, n + 3, GOLD);
  } else {
    for (let y = bot - 2; y < bot; y++) g.set(cx - 1, y, lo);
  }
}

// ── 꼬리 + 금 꼬리 반지 (망토류를 걸치면 망토 속 · 물에서는 물속) ──
const noTail = () => CTX.cape || CTX.group === "water";
const tailC = () => darken(CTX.head, 0.12);
const tipC = () => lighten(CTX.head, 0.28);
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    g.set(x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
function tailBack(g0: Grid, v: V, m: GearM, layer: "back" | "front"): void {
  if (layer !== "back" || v === "up" || noTail()) return;
  const g = brush(g0);
  const { cx } = m;
  const c = tailC();
  if (v === "side") {
    line(g, cx - 4, 23, cx - 7, 21, c);
    line(g, cx - 7, 21, cx - 7, 18, c);
    g.set(cx - 6, 17, tipC());
    g.set(cx - 7, 20, GOLD);
    g.set(cx - 7, 19, GOLD_HI);
  } else {
    line(g, cx + 4, 23, cx + 6, 21, c);
    g.set(cx + 6, 20, c);
    g.set(cx + 5, 19, tipC());
    g.set(cx + 6, 21, GOLD);
    g.set(cx + 6, 20, GOLD_HI);
  }
}
/** 뒷모습 꼬리는 몸 앞에 (머리 자리에서 — 몸통 다음) */
function tailUp(g0: Grid, m: GearM): void {
  if (noTail()) return;
  const g = brush(g0);
  const { cx } = m;
  const c = tailC();
  line(g, cx, 24, cx + 2, 21, c);
  line(g, cx + 2, 21, cx + 2, 18, c);
  g.set(cx + 1, 17, tipC());
  g.set(cx + 2, 20, GOLD);
  g.set(cx + 2, 19, GOLD_HI);
}

// ── 아스콧 스카프 (포인트 색) ──
function ascot(g0: Grid, v: V, m: GearM): void {
  if (CTX.neckBusy) return;
  const g = brush(g0);
  const a = CTX.accent ?? BOUTIQUE_ASCOT;
  const hi = lighten(a, 0.25);
  const lo = darken(a, 0.25);
  const deep = darken(a, 0.45);
  const { cx, neck } = m;
  if (v === "down") {
    for (let x = cx - 3; x <= cx + 2; x++) g.set(x, neck, x === cx - 3 ? hi : x >= cx + 1 ? lo : a);
    g.set(cx - 1, neck + 1, deep);
    g.set(cx, neck + 1, lo);
    g.set(cx - 2, neck + 1, a);
    g.set(cx + 1, neck + 1, lo);
    g.set(cx - 1, neck + 2, hi);
    g.set(cx, neck + 2, a);
    g.set(cx - 1, neck + 3, a);
    g.set(cx, neck + 3, lo);
  } else if (v === "side") {
    for (let x = cx - 2; x <= cx + 3; x++) g.set(x, neck, x >= cx + 2 ? lo : a);
    g.set(cx + 3, neck + 1, a);
    g.set(cx + 4, neck + 1, lo);
    g.set(cx + 3, neck + 2, lo);
  } else {
    for (let x = cx - 3; x <= cx + 2; x++) g.set(x, neck, x === cx - 3 ? a : x >= cx + 1 ? deep : lo);
  }
}

// ── 캣아이 선글라스 (+ 뒷모습 꼬리) ──
function shades(g0: Grid, v: V, m: GearM): void {
  if (v === "up") {
    tailUp(g0, m);
    if (CTX.faceBusy) return;
    const g = brush(g0);
    const y = Math.round(m.hy) - 1;
    g.set(m.cx - 5, y, GOLD_LO);
    g.set(m.cx + 4, y, GOLD_LO);
    return;
  }
  if (CTX.faceBusy) return;
  const g = brush(g0);
  const { cx } = m;
  const hy = Math.round(m.hy);
  const y0 = hy - 1 + (NPC.peek ? 1 : 0);
  if (NPC.peek) {
    // 코끝으로 내린 선글라스 위로 흘끗 (눈 두 점 + 반쯤 감은 눈꺼풀)
    const eye = 0x17161d;
    const lid = darken(CTX.head, 0.25);
    if (v === "down") {
      g.set(cx - 3, hy - 1, eye);
      g.set(cx + 2, hy - 1, eye);
      for (const x of [cx - 4, cx - 3, cx + 2, cx + 3]) g.set(x, hy - 2, lid);
    } else {
      g.set(cx + 2, hy - 1, eye);
      g.set(cx + 2, hy - 2, lid);
      g.set(cx + 3, hy - 2, lid);
    }
  }
  const lens = (x: number, w: number) => {
    for (let i = 0; i < w; i++) {
      g.set(x + i, y0 - 1, RIM);
      g.set(x + i, y0, LENS_T);
      g.set(x + i, y0 + 1, LENS_B);
    }
    g.set(x, y0, LENS_HI);
  };
  if (v === "down") {
    lens(cx - 4, 3);
    lens(cx + 1, 3);
    g.set(cx - 1, y0, GOLD);
    g.set(cx, y0, GOLD);
    for (const x of [cx - 5, cx + 4]) {
      g.set(x, y0, RIM);
      g.set(x, y0 + 1, RIM);
      // 캣아이 끝 (위로 치켜 올라간 금 모서리)
      g.set(x, y0 - 1, GOLD);
    }
  } else {
    lens(cx + 1, 3);
    g.set(cx + 4, y0, RIM);
    g.set(cx + 4, y0 + 1, RIM);
    g.set(cx + 4, y0 - 1, GOLD);
    // 다리 (귀 쪽으로)
    for (let x = cx - 2; x <= cx; x++) g.set(x, y0, x === cx ? RIM : GOLD_LO);
  }
}

/** 외곽선 뒤 렌즈 반짝 (NPC 전용) */
function glint(g: Grid, v: V, m: GearM): void {
  if (v === "up" || CTX.faceBusy || !NPC.glint) return;
  const y = Math.round(m.hy) - 1 + (NPC.peek ? 1 : 0);
  const x = m.cx + 2;
  g.set(x, y, 0xffffff);
  if (y - 1 >= SAFE_TOP) g.set(x + 1, y - 1, 0xffffff, 150);
  g.set(x - 1, y + 1, 0xffffff, 110);
}

/** 그리는 차례 = 키 순서. bd_*는 외형 덧그림 (착용 목록에 오지 않는다 — seasonSetGear SEASON_SHEET_IDS에서 뺀다) */
export const GEAR8: Readonly<Record<string, SsItem>> = {
  bd_boutique_base: {
    headWorn: false,
    back: (g, v, m, _fb, layer, _hem, sit) => jacket(g, v, m, layer, sit),
  },
  bd_boutique: {
    headWorn: false,
    back: (g, v, m, _fb, layer, _hem, sit) => {
      CTX.sit = sit;
      tailBack(g, v, m, layer);
    },
    neck: (g, v, m) => ascot(g, v, m),
    head: (g, v, m) => shades(g, v, m),
    glow: (g, v, m) => glint(g, v, m),
  },
};
