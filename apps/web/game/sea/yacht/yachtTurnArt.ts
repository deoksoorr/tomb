// 12/10 요트 위·아래 방향 그림 (운영자 확정 — 움직일 때만 4방향: 위로 가면 뒷모습, 아래로 가면 앞모습, 멈추면 0.4초 돌기 3장으로 옆모습).
// 그림은 3D 도트 모형(apps/web/scripts/yacht-turn — 옆모습 yachtArt 크기·구조물·색표를 그대로 옮김)을 8각도로 미리 구워 public/yacht-turn/{디자인}{단계}.bin 에 둔다:
//  f 앞모습(뱃머리 아래 90°) · b 뒷모습(−90°) · d1~d3 옆→앞 돌기(22.5·45·67.5°) · u1~u3 옆→뒤 돌기(−22.5·−45·−67.5°). 1배 도트 (정수 배 확대 없음).
//  12/11 p1~p3 앞모습 너머(157.5·135·112.5°) · q1~q3 뒷모습 너머(202.5·225·247.5°): 원래 모형을 서쪽 쪽으로 실제로 돌린 장 — 동쪽 옆에서 출발해 서쪽으로 도는 동안
//  (또는 거울로 서쪽 옆에서 출발해 동쪽으로) 거울로 바꾸지 않고 그대로 돌려 천막·선실·키가 좌우로 튀지 않게 (yachtTurnStep yachtSeenView)
// 색은 「조리법」 번호로 구워 염색(선체·포인트 각 명암 4단계)을 그 자리에서 섞는다 — 처음 쓸 때 한 번 만들어 둔다 (배·염색·판마다 텍스처 한 벌).
// 판(concept): default · winter(지붕·갑판 눈 — 구운 눈 판) · christmas(눈 + 지붕 테·뱃전 전구). 밤: lit 층(창·계기판·네온·눈 밤빛·물빛) + 점광원(항해등·갑판 등·수중등 — 조명 테마 색).
// 깊이: 칸마다 「갑판 길이 방향 조각」 번호(sl — 지도 앞뒤 깊이 3칸 단위)가 있어, 조각마다 따로 그려 사람·가구와 y 정렬한다 (구조물 뒤 사람은 가려진다).
// 낚시 자리(매트·꽂힌 낚싯대·주황 낚시 깃발)는 모형에 들어 있어 앞·뒷모습·돌기 어디서나 보인다.
import type { MapConcept } from "@/lib/mapConcept";
import { Grid, mix, type Color } from "../../sprites/pixel";
import { cloth, isDinghyArt, woodTone, YACHT_DESIGN_DYE, yachtWoodHull } from "./yachtArt";
import { DECK_LIGHTS, NAV_LIGHTS, UNDER_LIGHTS, yachtWakeArt, type DeckLightId, type NavLightId, type UnderLightId, type YachtWakeId, type YfDir } from "./yachtShopArt";

export const TURN_VIEWS = ["f", "b", "d1", "d2", "d3", "u1", "u2", "u3", "p1", "p2", "p3", "q1", "q2", "q3"] as const;
export type TurnViewName = (typeof TURN_VIEWS)[number];

export type TurnView = {
  n: TurnViewName;
  phi: number;
  w: number;
  h: number;
  /** 배 가운데(돌리는 축 — protocol yachtViewPivot)가 그림의 어디인지 (px, 실수) */
  ax: number;
  ay: number;
  /** 조각 번호 k(1~) = 지도 깊이 my0 + dmy·(k−1) 부터 dmy 칸 (커질수록 앞) */
  my0: number;
  dmy: number;
  /** 점광원 [x, y, 색(종류), 반경, 보임 1·0] */
  lights: [number, number, number, number, number][];
  /** 크리스마스 전구 [x, y, 색 번호 0~3] */
  bulbs: [number, number, number][];
  flag: [number, number] | null;
  plate: [number, number];
  stern: [number, number];
  bow: [number, number];
  b0: Uint16Array;
  b1: Uint16Array;
  l0: Uint16Array;
  l1: Uint16Array;
  sl: Uint8Array;
};
export type TurnData = { design: string; tier: number; L: number; D: number; S: number; C: number; hw2: number; pal: number[][]; views: TurnView[] };

/** 16각 번호(각 ÷ 22.5 — 0 동쪽 옆 · 4 앞모습 · 8 서쪽 옆 · 12 뒷모습) → 그림 이름 */
const RING: readonly (TurnViewName | null)[] = [null, "d1", "d2", "d3", "f", "p3", "p2", "p1", null, "q1", "q2", "q3", "b", "u3", "u2", "u1"];
/**
 * 보이는 장 → 그림 이름 (null = 옆모습 그림). step = 돌린 각 ÷ 22.5 (SeaYachtSail step: −4 뒷모습 … 0 옆 … 4 앞모습,
 * 12/11 반대쪽 돌기 ±5~±7 = 앞·뒷모습 너머 p·q — 원래 모형을 서쪽 쪽으로 돌린 장)
 */
export function stepViewName(step: number): TurnViewName | null {
  return RING[((Math.round(step) % 16) + 16) % 16];
}

// ── 불러오기 (처음 쓸 때 한 번 — 배 디자인·단계마다) ──

type Loader = (key: string) => Promise<ArrayBuffer | null>;
let loader: Loader = async (key) => {
  try {
    const r = await fetch(`/yacht-turn/${key}.bin`, { cache: "force-cache" });
    return r.ok ? await r.arrayBuffer() : null;
  } catch {
    return null;
  }
};
/** 시험용: 파일에서 읽기 */
export function setTurnLoader(f: Loader): void {
  loader = f;
  memo.clear();
  ready.clear();
}

async function inflate(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const ds = new DecompressionStream("deflate");
  const out = new Blob([buf]).stream().pipeThrough(ds);
  return await new Response(out).arrayBuffer();
}

export function parseTurn(raw: ArrayBuffer): TurnData {
  const dv = new DataView(raw);
  const n = dv.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))) as Omit<TurnData, "views"> & { views: Omit<TurnView, "b0" | "b1" | "l0" | "l1" | "sl">[] };
  let off = 4 + n;
  off += off % 2;
  const views: TurnView[] = head.views.map((v) => {
    const sz = v.w * v.h;
    const take16 = () => {
      const a = new Uint16Array(raw.slice(off, off + sz * 2));
      off += sz * 2;
      off += off % 2;
      return a;
    };
    const b0 = take16();
    const b1 = take16();
    const l0 = take16();
    const l1 = take16();
    const sl = new Uint8Array(raw.slice(off, off + sz));
    off += sz;
    off += off % 2;
    return { ...v, b0, b1, l0, l1, sl } as TurnView;
  });
  return { ...head, views };
}

const memo = new Map<string, Promise<TurnData | null>>();
const ready = new Map<string, TurnData | null>();

/** 그 배 그림 자료 (없으면 불러 오기 시작 — 다 오면 turnData가 돌려준다) */
export function loadTurn(key: string): Promise<TurnData | null> {
  let p = memo.get(key);
  if (!p) {
    p = (async () => {
      const buf = await loader(key);
      if (!buf) return null;
      try {
        return parseTurn(await inflate(buf));
      } catch {
        return null;
      }
    })().then((d) => {
      ready.set(key, d);
      return d;
    });
    memo.set(key, p);
  }
  return p;
}
/** 불러 온 자료 (아직이면 undefined — 불러 오기 시작한다, 없는 그림이면 null) */
export function turnData(key: string): TurnData | null | undefined {
  if (ready.has(key)) return ready.get(key) ?? null;
  void loadTurn(key);
  return undefined;
}

// ── 색 ──

export type TurnLightTheme = { mast: Color; port: Color; star: Color; deck: Color; uw: Color };
export const TURN_THEME_DEFAULT: TurnLightTheme = { mast: 0xfff6e0, port: 0xff6a5a, star: 0x7aff9a, deck: 0xffd890, uw: 0x5ae6ff };
/** 선박용품 조명 테마 → 색 (yachtShopArt yachtLightTheme와 같은 색 — 무지개·오로라는 첫 장 색) */
export function turnTheme(nav?: string | null, deck?: string | null, under?: string | null): TurnLightTheme {
  const N = (nav && NAV_LIGHTS[nav as NavLightId]) || NAV_LIGHTS.yl_nav_classic;
  return {
    mast: N.mast,
    port: N.port,
    star: N.star,
    deck: (deck && DECK_LIGHTS[deck as DeckLightId]) || TURN_THEME_DEFAULT.deck,
    uw: (under && UNDER_LIGHTS[under as UnderLightId]) || TURN_THEME_DEFAULT.uw,
  };
}

/** 조리법 → 색 표 (염색 바탕 색 hull·accent — 없으면 디자인 기본). [0] = 빈 칸 */
export function turnPalette(d: TurnData, hull?: Color, accent?: Color, theme: TurnLightTheme = TURN_THEME_DEFAULT): Uint32Array {
  const dye = YACHT_DESIGN_DYE[d.design as keyof typeof YACHT_DESIGN_DYE] ?? YACHT_DESIGN_DYE.modern;
  const hc = hull ?? dye.hull;
  // 12/17 쪽배는 띠 염색 없음 — 늘 디자인 기본 띠 색
  const ac = isDinghyArt(d.design) ? dye.accent : (accent ?? dye.accent);
  const tones = [...(yachtWoodHull(d.design) ? woodTone(hc) : cloth(hc)), ...cloth(ac)];
  const out = new Uint32Array(d.pal.length + 1);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < d.pal.length; i++) {
    const row = d.pal[i];
    let r = row[1];
    let g = row[2];
    let b = row[3];
    for (let j = 4; j + 1 < row.length; j += 2) {
      const t = tones[row[j]];
      const w = row[j + 1];
      r += w * ((t >> 16) & 255);
      g += w * ((t >> 8) & 255);
      b += w * (t & 255);
    }
    let c = (cl(r) << 16) | (cl(g) << 8) | cl(b);
    // 밤 불빛 테마 (조명 선박용품 — 옆모습 yachtLightTheme와 같은 색 바꾸기: 수중등 · 갑판 등 · 항해등 초록·빨강)
    if (c === 0x5ae6ff) c = theme.uw;
    else if (c === 0xffd890) c = theme.deck;
    else if (c === 0x7aff9a) c = theme.star;
    else if (c === 0xff6a5a) c = theme.port;
    out[i + 1] = Grid.rgba(c, row[0]);
  }
  return out;
}

/** 점광원 색 (구운 종류 색 → 조명 테마) */
export function turnLightColor(kind: number, th: TurnLightTheme): Color {
  if (kind === 0xfff6e0) return th.mast;
  if (kind === 0x9affb0) return th.star;
  if (kind === 0xff8a7a) return mix(th.port, 0xffffff, 0.25);
  if (kind === 0xffd890) return th.deck;
  if (kind === 0x5ae6ff) return th.uw;
  return kind;
}

const BULB = [0xff5a4a, 0x5ad86a, 0xffd04a, 0x5ab4ff] as const;

/** 한 장 그림 두 층 (배 · 밤 불빛) — 판·염색·조명 테마 적용 */
export function turnLayers(_d: TurnData, v: TurnView, pal: Uint32Array, concept: MapConcept): { body: Grid; lit: Grid } {
  const snowy = concept !== "default";
  const B = snowy ? v.b1 : v.b0;
  const Lt = snowy ? v.l1 : v.l0;
  const body = new Grid(v.w, v.h);
  const lit = new Grid(v.w, v.h);
  for (let i = 0; i < B.length; i++) {
    if (B[i]) body.px[i] = pal[B[i]];
    if (Lt[i]) lit.px[i] = pal[Lt[i]];
  }
  if (concept === "christmas")
    for (const [x, y, k] of v.bulbs) {
      if (x < 0 || y < 0 || x >= v.w || y >= v.h || !v.sl[y * v.w + x]) continue;
      body.set(x, y, BULB[k & 3]);
      lit.set(x, y, BULB[k & 3]);
    }
  return { body, lit };
}

// ── 가구 방향 ──

/** 앞모습 쪽 장 (가구를 앞모습 방향으로) · 뒷모습 쪽 장 · 12/11 반대 옆 쪽 장 (원래 모형을 서쪽 가까이 돌린 p1·q1 — 반 바퀴) */
const FRONTISH: readonly TurnViewName[] = ["f", "d2", "d3", "p2", "p3"];
const BACKISH: readonly TurnViewName[] = ["b", "u2", "u3", "q2", "q3"];
const HALFISH: readonly TurnViewName[] = ["p1", "q1"];
/** 가구 방향 (0 앞 · 1 왼쪽 · 2 뒤 · 3 오른쪽)을 배가 돈 만큼: 앞모습(시계 방향 90°) · 뒷모습(반시계 90°) · 반대 옆 가까이(180°) · 옆·첫 돌기는 그대로 */
export const turnFurnDir = (d: number, view: TurnViewName): YfDir =>
  FRONTISH.includes(view) ? ([1, 2, 3, 0] as const)[d & 3] : BACKISH.includes(view) ? ([3, 0, 1, 2] as const)[d & 3] : HALFISH.includes(view) ? ([2, 3, 0, 1] as const)[d & 3] : ((d & 3) as YfDir);

// ── 조각 (갑판 길이 방향 깊이) ──

export type TurnStrip = { k: number; x: number; y: number; w: number; h: number };

/**
 * 12/10 조각 이음매 밑칠: 조각 k 둘레(8방향 1px)에 붙은 「더 앞 조각」 칸 목록 (조각마다 — 그 칸 색을 뒤 조각에도 깔아 둔다).
 * 줌이 정수가 아니면(폰 기본 2.5·휠 1.5/2.5/3.5·핀치·줌 바뀌는 중) 조각 경계 칸 가운데가 화면 픽셀 가운데에 딱 걸려
 * 두 조각이 서로 상대 칸(투명)을 집어 경계에 1px 구멍(바다가 비치는 검은·파란 줄)이 났다. 뒤 조각에 앞 칸을 밑칠해 두면
 * 어느 쪽을 집어도 칠이 있다 (앞 조각이 늘 위에 같은 색을 그리므로 정수 줌에선 보이는 것이 같다 — 뒤 조각과 앞 조각 사이에 선 사람만 그 밑칠보다 앞)
 */
const underMemo = new WeakMap<TurnView, Map<number, number[]>>();
export function turnUnder(v: TurnView): Map<number, number[]> {
  const have = underMemo.get(v);
  if (have) return have;
  const out = new Map<number, number[]>();
  const W = v.w;
  const H = v.h;
  const sl = v.sl;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const K = sl[i];
      if (!K) continue;
      // 이 칸(앞 조각 K)에 닿은 더 뒤 조각들 (같은 조각은 한 번만)
      let seen0 = 0;
      let seen1 = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if ((!dx && !dy) || xx < 0 || xx >= W) continue;
          const k = sl[yy * W + xx];
          if (!k || k >= K || k === seen0 || k === seen1) continue;
          if (!seen0) seen0 = k;
          else if (!seen1) seen1 = k;
          let list = out.get(k);
          if (!list) out.set(k, (list = []));
          if (list[list.length - 1] !== i) list.push(i);
        }
      }
    }
  underMemo.set(v, out);
  return out;
}

/** 조각마다 그림 상자 (k ≥ 1 배 · k 0 = 배 밖 밤 불빛 — 물빛). pad = 이음매 밑칠 칸까지 (배 그림 판) */
export function turnStrips(v: TurnView, pad = false): TurnStrip[] {
  const box = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
  const add = (k: number, x: number, y: number) => {
    const b = box.get(k);
    if (!b) box.set(k, { x0: x, y0: y, x1: x, y1: y });
    else {
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
    }
  };
  for (let y = 0; y < v.h; y++)
    for (let x = 0; x < v.w; x++) {
      const i = y * v.w + x;
      const k = v.sl[i];
      if (!k && !v.l0[i] && !v.l1[i]) continue;
      add(k, x, y);
    }
  if (pad) for (const [k, list] of turnUnder(v)) for (const i of list) add(k, i % v.w, (i / v.w) | 0);
  return [...box.entries()].sort((a, b) => a[0] - b[0]).map(([k, b]) => ({ k, x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }));
}

/**
 * 조각 그림을 한 장(텍스처)에 모은다 — 세로로 쌓다 2048을 넘으면 옆 줄로. 돌려줌: 판 · 조각마다 판 안 자리.
 * pad = 이음매 밑칠 (turnUnder — 불투명 칸만. 밤 불빛 층은 반투명으로 겹쳐 그려 밑칠하지 않는다)
 */
export function turnAtlas(v: TurnView, src: Grid, strips: TurnStrip[], lit: boolean, pad = false): { g: Grid; at: { k: number; sx: number; sy: number }[] } {
  const MAXH = 2048;
  const at: { k: number; sx: number; sy: number }[] = [];
  let sx = 0;
  let sy = 0;
  let colW = 0;
  let W = 0;
  let H = 0;
  for (const s of strips) {
    if (sy > 0 && sy + s.h > MAXH) {
      sx += colW + 1;
      sy = 0;
      colW = 0;
    }
    at.push({ k: s.k, sx, sy });
    colW = Math.max(colW, s.w);
    W = Math.max(W, sx + s.w);
    H = Math.max(H, sy + s.h);
    sy += s.h + 1;
  }
  const g = new Grid(Math.max(1, W), Math.max(1, H));
  strips.forEach((s, i) => {
    const a = at[i];
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const j = (s.y + y) * v.w + (s.x + x);
        if (v.sl[j] !== s.k) continue;
        const p = src.px[j];
        if (!(p & 255)) continue;
        if (!lit && s.k === 0) continue;
        g.px[(a.sy + y) * g.w + (a.sx + x)] = p;
      }
    if (!pad || lit) return;
    for (const j of turnUnder(v).get(s.k) ?? []) {
      const p = src.px[j];
      if ((p & 255) !== 255) continue;
      const x = (j % v.w) - s.x;
      const y = ((j / v.w) | 0) - s.y;
      if (x < 0 || y < 0 || x >= s.w || y >= s.h) continue;
      g.px[(a.sy + y) * g.w + (a.sx + x)] = p;
    }
  });
  return { g, at };
}

/** 조각 k의 지도 깊이 (아래 끝 — 사람·가구 발 깊이와 비교) */
export const stripMy = (v: TurnView, k: number): number => v.my0 + v.dmy * (k - 1);

// ── 물살 (앞·뒷모습) ──

/**
 * 뒷모습(위로 감): 고물(그림 아래 끝) 흘수선에서 아래로 V 물살. 앞모습(아래로 감): 고물(위) 너머로 짧은 물살 + 뱃머리 물보라.
 * 선박용품 물살 그림(yachtWakeArt — 옆으로 긴 V)을 세로로 돌리고 세로를 C(0.75)로 눌러 쓴다 (1배 도트 — 줄 골라 쓰기).
 * 돌려줌: 그림 · 붙는 자리(ax, ay = 고물 흘수선 가운데). 앞모습은 bow(뱃머리 물보라 그림 · 붙는 자리 = 뱃머리 끝)도.
 */
export function turnWake(id: YachtWakeId, kind: "f" | "b", halfBeam: number, tier: number, frame: number): { g: Grid; ax: number; ay: number; bow?: { g: Grid; ax: number; ay: number } } {
  const C = 0.75;
  const len = kind === "b" ? (tier === 3 ? 110 : 90) : 34;
  const wid = Math.max(8, Math.round(halfBeam * 2 * 0.85));
  const src = yachtWakeArt(id, len, wid, frame % 2);
  const sg = src.g;
  const right = sg.w - 2; // 고물 쪽 끝 (yachtWakeArt: 오른쪽이 고물)
  const H = Math.max(2, Math.round((right + 1) * C));
  const out = new Grid(sg.h, H);
  for (let y = 0; y < H; y++) {
    const i = Math.round(y / C); // 고물에서 떨어진 거리 (src 열)
    const x = right - i;
    if (x < 0) continue;
    // 고물 바로 뒤는 옅게 (V 꼭짓점이 배 밑에서 나오게)
    const fade = Math.min(1, 0.4 + i / 10);
    for (let r = 0; r < sg.h; r++) {
      const p = sg.px[r * sg.w + x];
      if (!(p & 255)) continue;
      const a = Math.round((p & 255) * fade);
      const oy = kind === "b" ? y : H - 1 - y;
      out.px[oy * out.w + r] = ((p & 0xffffff00) | a) >>> 0;
    }
  }
  const res: { g: Grid; ax: number; ay: number; bow?: { g: Grid; ax: number; ay: number } } = { g: out, ax: src.ay, ay: kind === "b" ? 0 : H - 1 };
  if (kind === "f") {
    // 뱃머리 물보라 (양쪽으로 갈라져 뒤로 — 흰 물 두 갈래 + 끝 거품)
    const n = 14;
    const bw = Math.ceil(halfBeam * 0.5) + n;
    const g = new Grid(bw * 2 + 3, n + 4);
    const cx = bw + 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = Math.round(230 * (1 - t));
      const y = n + 1 - Math.round(i * 0.9);
      for (const s of [-1, 1]) {
        const x = cx + s * Math.round(2 + i * 0.75 + Math.sin(i * 0.8 + frame * 1.7 + s) * 0.6);
        if (x >= 0 && x < g.w && y >= 0 && y < g.h) {
          g.set(x, y, 0xffffff, a);
          if (y + 1 < g.h) g.set(x, y + 1, 0xd8f0fa, Math.round(a * 0.7));
        }
      }
    }
    for (let dx = -2; dx <= 2; dx++) g.set(cx + dx, n + 2, (dx + frame) % 2 ? 0xffffff : 0xe4f6fc, 200 - Math.abs(dx) * 30);
    res.bow = { g, ax: cx, ay: n + 1 };
  }
  return res;
}
