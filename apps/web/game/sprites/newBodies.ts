// 12/12 하이엔드 외형 6종 (바닷가 「마리나 부티크」 해달·펭귄·문어 · 캠핑장 「트레일 부티크」 반달곰·너구리·사슴 — protocol constants BOUTIQUE_BODIES).
// 시안 ~/Desktop/목요일작업/하이엔드코디_1212/외형_v2/스크립트/newBodies.ts를 그대로 옮겼다 (avatarCore가 아래 갈고리를 부른다).
// 운영자 「외형도 종류별로 모양 아예 다르게」: 색만 바꾼 v1(토끼·키다리 뼈대)을 버리고 실루엣부터 다른 동물 유령 6종.
// 뼈대(BODY_BASE)는 처음 6종 중 하나를 그대로 쓴다 → 기준점(머리 윗면·목·어깨·손·눈)·자세·28열·물 깊이·의자·이름표 계산이 그대로 맞는다.
// 실루엣이 바뀌는 자리 (avatarCoreX에 꽂은 갈고리):
//  behind  꾸미기 등 뒷면 다음·발 전 (몸 뒤 꼬리·서핑보드)
//  torso   몸통을 통째로 바꿔 그린다 (펭귄 알 몸 · 문어 다리 · 곰 통짜 몸 · 사슴 짧은 몸통 + 긴 다리)
//  after   기본 몸통 다음 (해달 앞발)
//  head    머리 다음 (곰 넓은 머리 · 해달 작은 귀 · 너구리 볼털)
//  face    얼굴 (기본 얼굴 구멍 대신)
//  late    모자·목·옷까지 다 그린 뒤, 외곽선 전 (곰·너구리 귀, 사슴 뿔·귀, 펭귄 지느러미, 뒷모습 꼬리·보드, 다리 사이 비우기)
//  feet    발 (기본 발 대신 — 서기·앉기 둘 다)
import { darken, Grid, lighten, mix, type Color } from "./pixel";

/** 새 외형이 쓰는 팔레트 (avatarCore Pal의 일부 — 그대로 넘긴다) */
export type NbPal = {
  hoodHi: Color;
  hood: Color;
  hoodLo: Color;
  cloak: Color;
  cloakLo: Color;
  face: Color;
  bodyHi: Color;
  bodyMid: Color;
  bodyLo: Color;
  accent: Color | null;
  accentLo: Color;
  feet: Color;
};
export type NbWorn = { outfit: boolean; head: boolean; neck: boolean; hand: boolean; pack: boolean; packId?: string | null; covers: boolean; earsHidden: boolean };
export type NbC = {
  g: Grid;
  view: "down" | "side" | "up";
  pose: { bob: number; lean: number; f0: [number, number]; f1: [number, number]; sit: 0 | 1 | 2; air?: boolean; arms?: string; sink?: number; hem: number; tilt?: number; lie?: boolean };
  m: { cx: number; hy: number; rx: number; ry: number; top: number; crown: number; neck: number; shY: number; shL: number; shR: number; hx: number; hY: number };
  pal: NbPal;
  fb: string;
  body: string;
  worn: NbWorn;
};
type Hook = (c: NbC) => void;
export type NbDef = {
  base: "hood" | "cat" | "bun" | "sheet" | "tall" | "round";
  name: string;
  map: "sea" | "camp";
  price: number;
  desc: string;
  /** 이름표 기준 (발바닥에서 머리 꼭대기·어깨) */
  top: number;
  shoulder: number;
  /** 후광 자리 (머리 위에 늘 있는 것 위로) */
  crown?: (hy: number) => number;
  behind?: Hook;
  torso?: Hook;
  after?: Hook;
  head?: Hook;
  face?: Hook;
  late?: Hook;
  feet?: (c: NbC, phase: "stand" | "sit") => void;
};

// ── 붓 ──
const P = (g: Grid, pts: readonly (readonly [number, number])[], c: Color) => {
  for (const [x, y] of pts) g.set(x, y, c);
};
/** 빈칸에만 (몸 뒤) */
const back = (g: Grid, x: number, y: number, c: Color) => {
  if (!g.filled(x, y)) g.set(x, y, c);
};
const R = (v: number) => Math.round(v);
const sitDropOf = (sit: number) => (sit === 1 ? 3 : sit === 2 ? 2 : 0);
const busyArms = (c: NbC) => {
  const a = c.pose.arms ?? "none";
  return a !== "none";
};
/** 문자 그림 (가로 뒤집기 지원). '.' = 빈칸 */
function art(g: Grid, rows: readonly string[], ox: number, oy: number, pal: Readonly<Record<string, Color | undefined>>, flip = false, mode: "set" | "back" = "set"): void {
  const w = Math.max(...rows.map((r) => r.length));
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const c = pal[ch];
      if (ch === "." || c === undefined) return;
      const px = ox + (flip ? w - 1 - x : x);
      if (mode === "back") back(g, px, oy + y, c);
      else g.set(px, oy + y, c);
    }),
  );
}
/** 머리 같은 명암 (기본 머리와 같은 규칙: 왼쪽 위 밝게, 오른쪽 어둡게) */
function shadedEllipse(g: Grid, cx: number, cy: number, rx: number, ry: number, hi: Color, mid: Color, lo: Color): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const c = x - cx + (y - cy) < -rx + 1 ? hi : x - cx - (y - cy) > rx / 2 && y > cy - ry ? lo : mid;
      g.set(x, y, c);
    }
}

// ══════════════ 바닷가 ══════════════

// ① 서핑 해달 유령 (뼈대 동글이): 공처럼 둥근 몸 + 등에 멘 서핑보드(머리 위로 솟는다) + 옆에 붙은 작은 귀 + 크림색 주둥이·코 + 배 위에 모은 앞발 + 땅에 끌리는 굵은 꼬리
const BOARD = 0xfffaf0;
const OTTER_MUZ = 0xf4e6cc;
const OTTER_NOSE = 0x3a2626;
/** 비스듬한 서핑보드 (가운데 줄 = 포인트 색 · 둥근 양 끝) — p0 위 끝, p1 아래 끝, w 반폭 */
function board(g: Grid, p0: [number, number], p1: [number, number], w: number, pal: NbPal, mode: "back" | "set", shift: (y: number) => number = () => 0): void {
  const main = pal.accent ?? 0xff7a5c;
  const mainLo = pal.accent === null ? 0xd85a40 : pal.accentLo;
  const mainHi = pal.accent === null ? 0xffb09a : lighten(pal.accent, 0.35);
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  for (let y = Math.floor(Math.min(p0[1], p1[1]) - w - 1); y <= Math.ceil(Math.max(p0[1], p1[1]) + w + 1); y++)
    for (let x = Math.floor(Math.min(p0[0], p1[0]) - w - 1); x <= Math.ceil(Math.max(p0[0], p1[0]) + w + 1); x++) {
      const px = x + 0.5 - p0[0];
      const py = y + 0.5 - p0[1];
      const t = px * ux + py * uy;
      const d = px * -uy + py * ux;
      // 끝은 둥글게 (끝에서 w만큼 안쪽부터 반폭이 줄어든다)
      const end = Math.min(t, L - t);
      if (end < -0.2) continue;
      const hw = end >= w ? w : Math.sqrt(Math.max(0, w * w - (w - end) ** 2));
      if (Math.abs(d) > hw + 0.05) continue;
      const c = Math.abs(d) < 0.55 && end > 1 ? BOARD : d < -w + 0.9 ? mainHi : d > w - 0.9 ? mainLo : main;
      const X = x + shift(y);
      if (mode === "back") back(g, X, y, c);
      else g.set(X, y, c);
    }
}
/** 등에 메면 해달이 들고 있던 보드를 내려놓는 서핑보드 꾸미기 */
export const OTTER_BOARD_PACKS: ReadonlySet<string> = new Set(["back_surf", "hs_carbon"]);
function otterBoard(c: NbC, phase: "after" | "late"): void {
  const { g, view, pose, m, pal } = c;
  // 등 꾸미기 서핑보드(back_surf · 하이엔드 카본 숏보드 hs_carbon)를 메면 들고 있던 보드는 내려놓는다 (보드 두 개가 되지 않게)
  if (phase !== "after" || pose.lie || (pose.sink ?? 0) > 2 || OTTER_BOARD_PACKS.has(c.worn.packId ?? "")) return;
  const hy = m.hy;
  // 서핑보드를 옆에 세워 끼고 다닌다 (사람 키보다 긴 보드 — 앞: 보는 쪽 왼편 · 옆: 등 뒤 · 뒤: 보는 쪽 오른편). 몸 뒤 빈칸에만
  // 손 흔들기·환호(몸 전체를 기울인다)에는 기울어질 만큼 반대로 그려 둔다 (보드 끝이 칸 밖으로 나가지 않게)
  const tilt = pose.tilt ?? 0;
  const unshear = (y: number) => -Math.round((tilt * Math.max(0, 26 - y)) / 8);
  const x = view === "up" ? m.cx + 5.2 : m.cx - 6.2;
  const yB = Math.min(26.2, hy + 7);
  board(g, [x, hy - 13.6], [x, yB], 1.9, pal, "back", unshear);
}
const OTTER: NbDef = {
  base: "round",
  name: "서핑 해달 유령",
  map: "sea",
  price: 50000,
  desc: "키보다 긴 서핑보드를 옆에 끼고 파도만 기다리는 해달 유령. 배 위에 앞발을 모으고 있어요. 포인트 색은 서핑보드예요.",
  top: 18,
  shoulder: 9,
  crown: (hy) => hy - 12,
  behind(c) {
    const { g, view, m, pal } = c;
    const hy = R(m.hy);
    // 옆모습: 땅에 끌리는 굵은 꼬리 (몸 뒤)
    if (view === "side" && !c.pose.lie) {
      art(g, ["..CC", ".CCC", "CCCL", "CCL."], m.cx - 7, hy + 3, { C: pal.cloak, L: pal.cloakLo }, false, "back");
    }
  },
  after(c) {
    // 보드는 공 몸을 다 칠한 뒤 빈칸에만 (몸 뒤)
    otterBoard(c, "after");
    const { g, view, m, pal, pose } = c;
    if (view !== "down" || pose.lie) return;
    const hy = R(m.hy);
    // 배 위에 모은 앞발 두 개 (옷을 입으면 옷이 덮는다)
    const paw = pal.cloakLo;
    P(g, [[m.cx - 3, hy + 3], [m.cx - 2, hy + 3], [m.cx + 1, hy + 3], [m.cx + 2, hy + 3]], paw);
    P(g, [[m.cx - 2, hy + 2], [m.cx + 1, hy + 2]], darken(paw, 0.1));
  },
  head(c) {
    const { g, view, m, pal } = c;
    const hy = R(m.hy);
    // 동그란 작은 귀 (공 어깨에 딱 붙는다 — 모자는 그 위에 쓴다)
    const ear = pal.hoodLo;
    const inner = darken(pal.hoodLo, 0.25);
    if (view === "side") {
      P(g, [[m.cx - 3, hy - 7], [m.cx - 4, hy - 6], [m.cx - 3, hy - 6]], ear);
      g.set(m.cx - 3, hy - 6, inner);
      return;
    }
    P(g, [[m.cx - 4, hy - 7], [m.cx - 5, hy - 6], [m.cx - 4, hy - 6]], ear);
    P(g, [[m.cx + 3, hy - 7], [m.cx + 4, hy - 6], [m.cx + 3, hy - 6]], ear);
    if (view === "down") {
      g.set(m.cx - 4, hy - 6, inner);
      g.set(m.cx + 3, hy - 6, inner);
    }
  },
  face(c) {
    const { g, view, m, pal } = c;
    if (view === "up") return;
    const hy = R(m.hy);
    if (view === "side") {
      g.ellipse(m.cx + 3.6, hy - 0.6, 2.6, 2, OTTER_MUZ);
      g.set(m.cx + 4, hy - 2, pal.face);
      g.set(m.cx + 6, hy - 1, OTTER_NOSE);
      g.set(m.cx + 4, hy, 0xd8c4a4);
      return;
    }
    // 크림색 주둥이 + 동그란 코 + 볼 수염 점
    g.ellipse(m.cx, hy + 0.2, 3.4, 1.9, OTTER_MUZ);
    g.set(m.cx - 2, hy - 2, pal.face);
    g.set(m.cx + 1, hy - 2, pal.face);
    P(g, [[m.cx - 1, hy - 1], [m.cx, hy - 1]], OTTER_NOSE);
    g.set(m.cx - 1, hy, 0xd8c4a4);
    g.set(m.cx, hy, 0xd8c4a4);
    P(g, [[m.cx - 3, hy], [m.cx + 2, hy]], 0xc8b08a);
    P(g, [[m.cx - 4, hy - 1], [m.cx + 3, hy - 1]], 0xf2a6a6);
  },
  late(c) {
    otterBoard(c, "late");
    const { g, view, m, pal, pose } = c;
    if (view !== "up" || pose.lie) return;
    const hy = R(m.hy);
    // 뒷모습: 등 아래로 늘어진 굵은 꼬리
    art(g, ["CCCL", "CCCL", ".CL.", ".CL."], m.cx - 2, hy + 3, { C: pal.cloak, L: pal.cloakLo });
  },
  // 12/12 발: 뼈대(동글이) 발 그대로, 옆모습 앞발만 한 칸 안쪽 (보드를 낀 해달은 등급 테까지 실루엣이 넓어 코디 발목이 칸 끝 여백에 걸린다)
  feet(c, phase) {
    const { g, view, pose, pal, m } = c;
    const side = view === "side";
    if (phase === "sit") {
      // 앉은 발은 뼈대(동글이)와 같다 (avatarCore 앉은 자세의 발)
      if (pose.sit === 1) {
        if (view === "down") {
          g.set(m.cx - 3, 26, pal.feet);
          g.set(m.cx + 2, 26, pal.feet);
        } else if (side) {
          g.rect(m.cx + 3, 25, 2, 1, pal.feet);
          g.set(m.cx + 5, 25, pal.feet);
        }
      } else if (pose.sit === 2) {
        const swing = pose.arms === "rope" ? pose.f1[0] : 0;
        if (view === "down") {
          for (const [x, y] of [[m.cx - 2, 26], [m.cx + 1, 26], [m.cx - 2, 27], [m.cx + 1, 27]] as const) g.set(x, y, pal.feet);
        } else if (side) {
          g.rect(m.cx + 3, 24, 2 + Math.max(0, swing), 1, pal.cloakLo);
          g.set(m.cx + 5 + swing, 25 + pose.f1[1], pal.feet);
          g.set(m.cx + 5 + swing, 26 + pose.f1[1], pal.feet);
        }
      }
      return;
    }
    if (pose.sit !== 0) return;
    const hang = pose.arms === "up";
    const rx = side ? 11 : 12;
    g.rect(6 + pose.f0[0], 25 + (hang ? 0 : pose.f0[1]), 2, 2 + (hang ? pose.f0[1] : 0), side ? darken(pal.feet, 0.2) : pal.feet);
    g.rect(rx + pose.f1[0], 25 + (hang ? 0 : pose.f1[1]), 2, 2 + (hang ? pose.f1[1] : 0), pal.feet);
  },
};

// ② 라이프가드 펭귄 유령 (뼈대 두건): 머리와 몸이 이어진 알 모양 + 흰 배·흰 얼굴 + 주황 부리(옆에서 앞으로 튀어나온다) + 옆으로 뻗은 지느러미 + 넓적한 주황 발 + 빨간 끈 호루라기
const ORANGE = 0xf6a21e;
const ORANGE_LO = 0xd0761a;
const WHITE = 0xf7f8fa;
const WHITE_LO = 0xdbe2ea;
function eggRows(sit: number): { y0: number; ws: number[] } {
  // 머리 가운데(hy)+1 줄부터 바닥까지 반폭
  if (sit === 1) return { y0: 19, ws: [5, 6, 6, 6, 6, 6, 6, 5] };
  if (sit === 2) return { y0: 18, ws: [5, 6, 6, 6, 6, 6, 5, 4] };
  return { y0: 16, ws: [5, 5, 6, 6, 6, 6, 6, 6, 5, 4] };
}
const PENGUIN: NbDef = {
  base: "hood",
  name: "라이프가드 펭귄 유령",
  map: "sea",
  price: 50000,
  desc: "뒤뚱뒤뚱 해변을 지키는 펭귄 유령. 빨간 끈 호루라기 한 번이면 다들 물 밖으로 나와요. 포인트 색은 호루라기 끈이에요.",
  top: 18,
  shoulder: 7,
  torso(c) {
    const { g, view, pose, m, pal } = c;
    const { y0, ws } = eggRows(pose.sit);
    const y00 = y0 + pose.bob;
    const side = view === "side";
    ws.forEach((hw0, i) => {
      const y = y00 + i;
      if (y > 26) return;
      const hw = side ? hw0 - 1 : hw0;
      const last = i === ws.length - 1 || y === 26;
      for (let x = m.cx - hw; x < m.cx + hw; x++) g.set(x, y, x >= m.cx + hw - 2 || last ? pal.cloakLo : x === m.cx - hw ? pal.cloak : pal.cloak);
    });
    if (view === "up") return;
    // 흰 배 (아래로 갈수록 넓은 알)
    const by = y00 + ws.length / 2 + 0.3;
    if (side) g.ellipse(m.cx + 2.4, by, 2.5, ws.length / 2 - 0.2, WHITE);
    else g.ellipse(m.cx, by, 3.6, ws.length / 2 - 0.3, WHITE);
    for (let y = y00; y < y00 + ws.length; y++)
      for (let x = m.cx; x < m.cx + 6; x++) if (g.get(x, y) >>> 8 === WHITE && !(g.get(x + 1, y) >>> 8 === WHITE)) g.set(x, y, WHITE_LO);
  },
  head(c) {
    const { g, m, pal } = c;
    // 두건 머리의 턱 그늘 줄 없이 (알 몸과 한 덩어리로 이어진다)
    shadedEllipse(g, m.cx, m.hy, m.rx, m.ry, pal.hoodHi, pal.hood, pal.hoodLo);
  },
  face(c) {
    const { g, view, m, pal, worn } = c;
    const hy = R(m.hy);
    const cord = pal.accent ?? 0xe8453c;
    if (view === "up") {
      return;
    }
    if (view === "side") {
      g.ellipse(m.cx + 2.6, hy + 1.5, 2.2, 2.4, WHITE);
      g.set(m.cx + 3, hy + 1, pal.face);
      P(g, [[m.cx + 5, hy + 2], [m.cx + 6, hy + 2]], ORANGE);
      g.set(m.cx + 5, hy + 3, ORANGE_LO);
      g.set(m.cx + 2, hy + 3, 0xf4b0b8);
      if (!worn.neck) {
        P(g, [[m.cx + 1, hy + 5], [m.cx + 2, hy + 6]], cord);
        g.set(m.cx + 3, hy + 6, 0xffd23a);
      }
      return;
    }
    // 흰 얼굴 (하트 모양 두 덩이) + 까만 눈 + 주황 부리 + 볼
    g.ellipse(m.cx - 1.4, hy + 1.4, 2.4, 2.5, WHITE);
    g.ellipse(m.cx + 1.4, hy + 1.4, 2.4, 2.5, WHITE);
    g.set(m.cx - 2, hy + 1, pal.face);
    g.set(m.cx + 1, hy + 1, pal.face);
    P(g, [[m.cx - 1, hy + 2], [m.cx, hy + 2]], ORANGE);
    g.set(m.cx - 1, hy + 3, ORANGE_LO);
    g.set(m.cx, hy + 3, ORANGE_LO);
    g.set(m.cx - 3, hy + 3, 0xf4b0b8);
    g.set(m.cx + 2, hy + 3, 0xf4b0b8);
    if (!worn.neck) {
      // 빨간 끈 V + 노란 호루라기 (목 꾸미기·옷 깃을 하면 그 밑으로 가린다 — 그림 순서)
      P(g, [[m.cx - 3, hy + 5], [m.cx - 2, hy + 6], [m.cx + 2, hy + 5], [m.cx + 1, hy + 6]], cord);
      P(g, [[m.cx - 1, hy + 6], [m.cx, hy + 6]], 0xffd23a);
      g.set(m.cx - 1, hy + 7, 0xe0a81a);
    }
  },
  late(c) {
    const { g, view, m, pal, pose } = c;
    if (pose.lie || (pose.arms && pose.arms !== "none" && pose.arms !== "paddle0" && pose.arms !== "paddle1")) return;
    if ((pose.sink ?? 0) > 0) return;
    const { y0 } = eggRows(pose.sit);
    const y = y0 + pose.bob + 3;
    const up = pose.bob === 1;
    const f = pal.cloak;
    const fl = pal.cloakLo;
    if (view === "side") {
      // 옆구리 지느러미 (뒤로 비스듬히 — 등 밖으로 한 칸)
      P(g, [[m.cx - 2, y], [m.cx - 3, y + 1], [m.cx - 4, y + 2], [m.cx - 5, y + 3]], fl);
      P(g, [[m.cx - 2, y + 1], [m.cx - 3, y + 2], [m.cx - 4, y + 3]], f);
      return;
    }
    // 앞·뒤: 몸 양옆으로 뻗은 지느러미 (걸을 때 파닥)
    const L = up ? [[m.cx - 7, y - 1], [m.cx - 8, y], [m.cx - 7, y], [m.cx - 8, y + 1]] : [[m.cx - 7, y], [m.cx - 7, y + 1], [m.cx - 8, y + 2], [m.cx - 8, y + 1]];
    for (const [x, yy] of L as [number, number][]) {
      g.set(x, yy, f);
      g.set(2 * m.cx - 1 - x, yy, fl);
    }
  },
  feet(c, phase) {
    const { g, view, pose, m } = c;
    const side = view === "side";
    if (phase === "stand") {
      if (pose.sit !== 0) return;
      if (side) {
        const fx = m.cx - 2;
        for (const [f, dark] of [[pose.f0, true], [pose.f1, false]] as const) {
          g.hline(fx + f[0], fx + f[0] + 3, 26 + Math.min(0, f[1]), dark ? ORANGE_LO : ORANGE);
          g.hline(fx + f[0], fx + f[0] + 1, 25 + Math.min(0, f[1]), dark ? ORANGE_LO : ORANGE);
        }
        return;
      }
      for (const [x0, f] of [[m.cx - 4, pose.f0], [m.cx + 1, pose.f1]] as const) {
        const y = 25 + f[1];
        g.hline(x0, x0 + 2, y, ORANGE);
        g.hline(x0, x0 + 2, y + 1, ORANGE_LO);
      }
      return;
    }
    if (pose.sit === 0) return;
    if (view === "down") {
      P(g, [[m.cx - 4, 26], [m.cx - 3, 26], [m.cx + 2, 26], [m.cx + 3, 26]], ORANGE);
    } else if (side) {
      g.hline(m.cx + 3, m.cx + 6, 25 + (pose.sit === 2 ? 1 : 0), ORANGE);
    }
  },
};

// ③ 다이버 문어 유령 (뼈대 이불): 크고 둥근 머리 + 밑으로 넓게 퍼지며 끝이 말린 다리 여섯 + 둥근 물안경 + 머리 위로 솟은 스노클
const LENS = 0x9fe4f6;
const LENS_HI = 0xe8fbff;
const FRAME = 0x2a2c34;
// 다리 그림 (바닥 = 26줄에 맞춘다). M 몸 · H 밝은 · L 그늘 · S 빨판. 다리 넷(왼쪽부터 2~5 · 6~9 · 10~13 · 14~17칸)이 걸음마다 끝을 살랑인다
const TENT: Record<string, string[]> = {
  stand: [
    "......MMMMMMLL......",
    "....HMMMMMMMMMLL....",
    "...HM.MMM..MML.ML...",
    "...MM.MM....ML.LL...",
    "...MS..MS..SL..SL...",
    "....MM.MM..LL.LL....",
    ".....M..M..L..L.....",
  ],
  sitGround: [
    "...HMMMMMMMMMMMLL...",
    "...HMMMMMMMMMMMLL...",
    "...MMM.MM..LL.LLL...",
    "...MM...M..L...LL...",
  ],
  sitChair: [
    "......MMMMMMLL......",
    "....HMMMMMMMMMLL....",
    "...MM.MMM..MML.LL...",
    "...MS..MM..LL..SL...",
    "....M...M..L...L....",
  ],
};
function octoTentacles(c: NbC, g: Grid): void {
  const { view, pose, m, pal } = c;
  const hy = R(m.hy);
  const rows = TENT[pose.sit === 1 ? "sitGround" : pose.sit === 2 ? "sitChair" : "stand"];
  const y0 = 27 - rows.length;
  const col: Record<string, Color> = { M: pal.bodyMid, H: pal.bodyHi, L: pal.bodyLo, S: lighten(pal.bodyMid, 0.55) };
  if (view === "up") col.S = pal.bodyMid;
  const p = pose.hem % 3;
  rows.forEach((r, k) => {
    const y = y0 + k;
    if (y < hy + 4) return;
    const tip = k >= rows.length - 2 && pose.sit !== 1;
    [...r].forEach((ch, x) => {
      if (ch === ".") return;
      // 걸음마다 다리 끝 살랑 (다리마다 엇갈려)
      const leg = Math.min(3, Math.max(0, Math.floor((x - 3) / 4)));
      let s = tip && p ? (leg % 2 ? 1 : -1) * (p === 1 ? 1 : -1) : 0;
      if (view === "side" && tip) s -= 1;
      const X = Math.max(3, Math.min(16, x + s));
      g.set(X, y, col[ch] ?? pal.bodyMid);
    });
  });
}
const OCTO: NbDef = {
  base: "sheet",
  name: "다이버 문어 유령",
  map: "sea",
  price: 60000,
  desc: "물안경에 스노클까지 챙겨 쓴 문어 유령. 걸을 때마다 다리 끝이 살랑여요. 포인트 색은 스노클이에요.",
  top: 21,
  shoulder: 9,
  crown: (hy) => hy - 9,
  torso(c) {
    const { g, m, pal } = c;
    const hy = R(m.hy);
    // 크고 둥근 머리 (이불 유령 머리 자리 그대로 — 모자 기준점이 같다)
    octoTentacles(c, g);
    // 둥근 머리 → 잘록한 목 → 넓게 퍼지는 다리 (이불 유령의 곧은 기둥과 다른 모래시계 꼴)
    shadedEllipse(g, m.cx, m.hy - 0.4, 5.8, 6.1, pal.hoodHi, pal.hood, pal.hoodLo);
    // 머리 위 무늬 점
    const spot = lighten(pal.hood, 0.38);
    if (c.view !== "side") P(g, [[m.cx - 3, hy - 4], [m.cx + 1, hy - 5], [m.cx + 3, hy - 3]], spot);
    else P(g, [[m.cx - 2, hy - 4], [m.cx + 1, hy - 5], [m.cx - 4, hy - 2]], spot);
  },
  face(c) {
    const { g, view, m, pal, worn } = c;
    const hy = R(m.hy);
    const sn = pal.accent ?? 0xffcf3a;
    const snLo = pal.accent === null ? 0xe09a1a : pal.accentLo;
    // 스노클은 머리 꾸미기를 쓰거나 몸을 기울이는 동안(손 흔들기·환호) 잠깐 뺀다
    const snork = !worn.head && !c.pose.tilt;
    if (view === "up") {
      // 뒷모습: 물안경 끈 + 스노클 (보는 쪽 왼편)
      for (let x = m.cx - 6; x < m.cx + 6; x++) if (g.filled(x, hy - 1)) g.set(x, hy - 1, FRAME);
      if (snork) {
        for (let y = hy - 8; y <= hy - 1; y++) g.set(m.cx - 7, y, sn);
        P(g, [[m.cx - 7, hy - 9], [m.cx - 7, hy - 8]], snLo);
      }
      return;
    }
    if (view === "side") {
      for (let x = m.cx - 6; x <= m.cx + 1; x++) if (g.filled(x, hy - 1)) g.set(x, hy - 1, FRAME);
      P(g, [[m.cx + 2, hy - 2], [m.cx + 3, hy - 2], [m.cx + 4, hy - 2], [m.cx + 5, hy - 1], [m.cx + 5, hy], [m.cx + 2, hy + 1], [m.cx + 3, hy + 1], [m.cx + 4, hy + 1]], FRAME);
      P(g, [[m.cx + 2, hy - 1], [m.cx + 3, hy - 1], [m.cx + 4, hy - 1], [m.cx + 2, hy], [m.cx + 4, hy]], LENS);
      g.set(m.cx + 2, hy - 1, LENS_HI);
      g.set(m.cx + 3, hy, pal.face);
      g.set(m.cx + 4, hy + 3, 0xe87a8a);
      if (snork) {
        for (let y = hy - 8; y <= hy - 1; y++) g.set(m.cx - 6, y, sn);
        P(g, [[m.cx - 6, hy - 9], [m.cx - 6, hy - 8]], snLo);
      }
      return;
    }
    // 앞: 끈 + 동그란 렌즈 둘 (눈은 렌즈 안) + 작은 입
    for (let x = m.cx - 6; x < m.cx + 6; x++) if (g.filled(x, hy - 1)) g.set(x, hy - 1, FRAME);
    for (const ex of [m.cx - 3, m.cx + 2]) {
      P(g, [[ex - 1, hy - 2], [ex, hy - 2], [ex + 1, hy - 2], [ex - 2, hy - 1], [ex + 2, hy - 1], [ex - 2, hy], [ex + 2, hy], [ex - 1, hy + 1], [ex, hy + 1], [ex + 1, hy + 1]], FRAME);
      P(g, [[ex - 1, hy - 1], [ex, hy - 1], [ex + 1, hy - 1], [ex - 1, hy], [ex + 1, hy]], LENS);
      g.set(ex - 1, hy - 1, LENS_HI);
      g.set(ex, hy, pal.face);
    }
    P(g, [[m.cx - 1, hy + 3], [m.cx, hy + 3]], 0xe87a8a);
    if (snork) {
      // 스노클: 오른쪽 물안경 끈에서 머리 위로
      for (let y = hy - 8; y <= hy - 1; y++) g.set(m.cx + 6, y, sn);
      P(g, [[m.cx + 6, hy - 9], [m.cx + 6, hy - 8]], snLo);
      g.set(m.cx + 7, hy - 7, snLo);
      g.set(m.cx + 5, hy, sn);
      g.set(m.cx + 6, hy, snLo);
    }
  },
  late(c) {
    // 옷·꾸미기가 다리까지 덮었으면 다리 사이 빈칸을 다시 비운다 (다리 모양이 그대로 보이게)
    const { g, pose, m } = c;
    if (pose.lie) return;
    const hy = R(m.hy);
    const top = hy + 5;
    const mask = new Grid(g.w, g.h);
    octoTentacles(c, mask);
    for (let y = top; y <= 26; y++) for (let x = 0; x < g.w; x++) if (!mask.filled(x, y) && g.filled(x, y)) g.set(x, y, 0, 0);
  },
};

// ══════════════ 캠핑장 ══════════════

// ④ 트레커 반달곰 유령 (뼈대 두건): 넓은 머리 + 둥근 귀 + 앞으로 나온 주둥이 + 어깨 넓은 통짜 몸 + 가슴 흰 반달 + 등산 스틱
const MUZ_TAN = 0xe8cfa4;
const MUZ_TAN_LO = 0xc8a878;
const NOSE = 0x2a2024;
const BEAR: NbDef = {
  base: "hood",
  name: "트레커 반달곰 유령",
  map: "camp",
  price: 50000,
  desc: "등산 스틱 하나로 어느 산이든 오르는 반달곰 유령. 가슴엔 흰 반달 무늬가 있어요. 포인트 색은 등산 스틱이에요.",
  top: 19,
  shoulder: 7,
  torso(c) {
    const { g, view, pose, m, pal } = c;
    const sd = sitDropOf(pose.sit);
    const top = 18 + sd + pose.bob;
    const bot = pose.sit === 1 ? 26 : 24 + (pose.sit === 2 ? 1 : 0);
    const side = view === "side";
    for (let y = top; y <= bot; y++) {
      const k = y - top;
      // 목 밑은 좁게 → 배는 둥글게 불룩 (머리와 몸이 눈사람처럼 두 덩이)
      const hw = (side ? -1 : 0) + (k === 0 ? 3 : k === 1 ? 5 : y === bot ? 5 : 6);
      for (let x = m.cx - hw; x < m.cx + hw; x++) g.set(x, y, x >= m.cx + hw - 2 || y === bot ? pal.cloakLo : x === m.cx - hw ? pal.bodyMid : pal.cloak);
    }
    if (view === "down") {
      // 가슴의 흰 반달
      const y = top + 2;
      P(g, [[m.cx - 4, y], [m.cx + 3, y], [m.cx - 3, y + 1], [m.cx - 2, y + 1], [m.cx + 1, y + 1], [m.cx + 2, y + 1], [m.cx - 1, y + 2], [m.cx, y + 2]], 0xf6f1e6);
    } else if (side) {
      P(g, [[m.cx + 3, top + 2], [m.cx + 4, top + 2], [m.cx + 3, top + 3]], 0xf6f1e6);
    }
  },
  head(c) {
    const { g, m, pal } = c;
    // 두건 머리보다 한 칸씩 넓은 머리
    shadedEllipse(g, m.cx, m.hy, 5.6, 5, pal.hoodHi, pal.hood, pal.hoodLo);
  },
  face(c) {
    const { g, view, m, pal } = c;
    if (view === "up") return;
    const hy = R(m.hy);
    if (view === "side") {
      g.ellipse(m.cx + 5, hy + 2.5, 2, 1.5, MUZ_TAN);
      g.set(m.cx + 6, hy + 2, NOSE);
      g.set(m.cx + 5, hy + 3, MUZ_TAN_LO);
      g.set(m.cx + 3, hy + 1, pal.face);
      return;
    }
    g.ellipse(m.cx, hy + 3, 2.6, 1.6, MUZ_TAN);
    P(g, [[m.cx - 1, hy + 2], [m.cx, hy + 2]], NOSE);
    g.set(m.cx - 1, hy + 3, MUZ_TAN_LO);
    g.set(m.cx, hy + 3, MUZ_TAN_LO);
    g.set(m.cx - 2, hy + 1, pal.face);
    g.set(m.cx + 1, hy + 1, pal.face);
  },
  late(c) {
    const { g, view, m, pal, pose, worn } = c;
    const hy = R(m.hy);
    // 둥근 귀 (고양이 귀처럼 모자 위로 — 귀까지 덮는 모자면 숨긴다)
    if (!worn.earsHidden) {
      const inner = view === "up" ? pal.hoodLo : (pal.accent ?? 0xc8946a);
      const ear = (x0: number) => {
        P(g, [[x0, hy - 6], [x0 + 1, hy - 6], [x0 - 1, hy - 5], [x0 + 2, hy - 5], [x0 - 1, hy - 4], [x0 + 2, hy - 4]], pal.hood);
        P(g, [[x0, hy - 5], [x0 + 1, hy - 5], [x0, hy - 4], [x0 + 1, hy - 4]], inner);
      };
      if (view === "side") ear(m.cx - 3);
      else {
        ear(m.cx - 5);
        ear(m.cx + 3);
      }
    }
    // 등산 스틱 (손 꾸미기를 들면 내려놓는다 · 매달리기·그네·해먹·물·손 흔들기 땐 접어 둔다)
    if (worn.hand || pose.lie || pose.sink || busyArms(c)) return;
    const stick = 0xc4cad6;
    const grip = pal.accent ?? 0xe8642c;
    const gripLo = pal.accent === null ? 0xb84a1c : pal.accentLo;
    const sx = view === "up" ? m.cx - 8 : view === "side" ? m.cx + 6 : m.cx + 7;
    const gy = hy + 2 + pose.bob;
    const foot = 26;
    for (let y = gy - 1; y <= foot; y++) {
      if (y >= gy && y <= gy + 1) continue;
      if (view === "up") back(g, sx, y, stick);
      else g.set(sx, y, y === foot || y === gy - 1 ? 0x2a2c32 : stick);
    }
    if (view === "up") {
      back(g, sx, gy, grip);
      back(g, sx, gy + 1, gripLo);
      return;
    }
    g.set(sx, gy, grip);
    g.set(sx, gy + 1, gripLo);
    // 손 (털 색)
    g.set(sx - 1, gy + 1, pal.cloakLo);
    g.set(sx - 1, gy + 2, pal.cloakLo);
  },
  feet(c, phase) {
    // 곰 발: 세 칸 넓적
    const { g, view, pose, m, pal } = c;
    if (phase !== "stand" || pose.sit !== 0) return;
    const side = view === "side";
    // 12/12 옆모습 뒷발은 뼈대(두건)와 같은 자리 (한 칸 바깥이면 장화 같은 코디 발목이 등급 테 여백에 걸린다)
    const lx = side ? 7 : 6;
    const rx = 11;
    const hang = pose.arms === "up";
    g.rect(lx + pose.f0[0], 25 + (hang ? 0 : pose.f0[1]), side ? 2 : 3, 2 + (hang ? pose.f0[1] : 0), side ? darken(pal.feet, 0.2) : pal.feet);
    g.rect(rx + pose.f1[0], 25 + (hang ? 0 : pose.f1[1]), side ? 2 : 3, 2 + (hang ? pose.f1[1] : 0), pal.feet);
    void m;
  },
};

// ⑤ 캠퍼 너구리 유령 (뼈대 고양이): 눈 마스크 + 흰 눈썹·주둥이 + 양 볼에 삐죽한 털 + 흰 테 둥근 귀 + 줄무늬 큰 꼬리(머리 높이까지 솟는다)
const RC_WHITE = 0xf2efe8;
const RC_WHITE_LO = 0xd6d2ca;
function raccoonTail(c: NbC, phase: "behind" | "late"): void {
  const { g, view, m, pal, pose } = c;
  if (pose.lie) return;
  const ring = mix(darken(pal.cloak, 0.55), 0x1e1c22, 0.4);
  const fur = pal.cloak;
  const furHi = pal.bodyHi;
  const sd = sitDropOf(pose.sit);
  if (view === "up") {
    if (phase !== "late") return;
    // 뒷모습: 등 가운데로 크게 (몸 앞)
    const y0 = 16 + sd + pose.bob;
    const rows = [".RR.", "RRRR", "FFFF", "FFFF", "RRRR", "FFFF", "FFFF", "RRRR", ".FF."];
    rows.forEach((r, k) => {
      // 등 꾸미기(배낭 등)를 메면 그 아래로 삐져나온 꼬리 끝만
      if (y0 + k > 25 || (c.worn.pack && y0 + k < 22 + sd)) return;
      [...r].forEach((ch, i) => {
        if (ch === ".") return;
        g.set(m.cx - 2 + i, y0 + k, ch === "R" ? ring : i === 0 ? furHi : i === 3 ? pal.cloakLo : fur);
      });
    });
    return;
  }
  if (phase !== "behind") return;
  // 앞·옆: 몸 뒤로 솟아 머리 옆까지 (보는 쪽 왼편)
  const side = view === "side";
  // 옆: 등 뒤로 / 앞: 보는 쪽 오른편으로 머리 높이까지 솟은 줄무늬 꼬리 (몸 뒤)
  const x0 = side ? m.cx - 8 : m.cx + 3;
  const y0 = (side ? 13 : 17) + sd + pose.bob;
  const rows = side
    ? [".RR...", "RRRR..", "FFFF..", "FFFF..", "RRRR..", ".FFFF.", ".FFFF.", "..RRRR", "...FFF"]
    : ["...RR", "..RRR", "..FFF", ".FFFF", ".RRRR", "FFFF.", "FFF..", "RR..."];
  rows.forEach((r, k) =>
    [...r].forEach((ch, i) => {
      if (ch === "." || y0 + k > 26) return;
      back(g, x0 + i, y0 + k, ch === "R" ? ring : side ? (i === 0 || (k >= 5 && i === 1) ? furHi : fur) : i === 4 ? pal.cloakLo : i === 1 || (k >= 7 && i === 0) ? furHi : fur);
    }),
  );
}
const RACCOON: NbDef = {
  base: "cat",
  name: "캠퍼 너구리 유령",
  map: "camp",
  price: 50000,
  desc: "캠핑장 간식은 다 이 너구리 유령 몫이에요. 눈가 마스크에 줄무늬 꼬리가 자랑이에요. 포인트 색은 귀 안쪽이에요.",
  top: 19,
  shoulder: 7,
  behind(c) {
    raccoonTail(c, "behind");
  },
  head(c) {
    const { g, view, m, pal } = c;
    const hy = R(m.hy);
    // 넓적한 머리 + 양 볼에 두 갈래로 삐죽 뻗은 흰 털 (아래로 넓어지는 너구리 얼굴 — 고양이 머리보다 한눈에 넓다)
    shadedEllipse(g, m.cx, m.hy, 5.6, 5, pal.hoodHi, pal.hood, pal.hoodLo);
    if (view === "side") {
      P(g, [[m.cx - 5, hy + 1], [m.cx - 6, hy + 1], [m.cx - 7, hy + 2], [m.cx - 6, hy + 2], [m.cx - 5, hy + 2], [m.cx - 6, hy + 3], [m.cx - 5, hy + 3]], RC_WHITE_LO);
      return;
    }
    for (const flip of [false, true]) {
      const X = (x: number) => (flip ? 2 * m.cx - 1 - x : x);
      const w = view === "up" ? RC_WHITE_LO : RC_WHITE;
      P(g, [[X(m.cx - 6), hy], [X(m.cx - 7), hy + 1], [X(m.cx - 6), hy + 1], [X(m.cx - 8), hy + 2], [X(m.cx - 7), hy + 2], [X(m.cx - 6), hy + 2], [X(m.cx - 7), hy + 3], [X(m.cx - 6), hy + 3], [X(m.cx - 5), hy + 3], [X(m.cx - 6), hy + 4], [X(m.cx - 5), hy + 4]], w);
      g.set(X(m.cx - 8), hy + 2, RC_WHITE_LO);
    }
  },
  face(c) {
    const { g, view, m, pal } = c;
    if (view === "up") return;
    const hy = R(m.hy);
    const mask = mix(darken(pal.hood, 0.6), 0x1e1c22, 0.5);
    if (view === "side") {
      P(g, [[m.cx + 1, hy - 1], [m.cx + 2, hy - 1], [m.cx + 3, hy - 1]], RC_WHITE);
      P(g, [[m.cx, hy], [m.cx + 1, hy], [m.cx + 3, hy], [m.cx + 1, hy + 1], [m.cx + 2, hy + 1]], mask);
      g.set(m.cx + 2, hy, 0xf6efd4);
      g.ellipse(m.cx + 3.6, hy + 2.4, 1.8, 1.3, RC_WHITE);
      g.set(m.cx + 5, hy + 1, NOSE);
      return;
    }
    // 흰 눈썹 · 검은 눈 마스크(눈은 반짝) · 흰 주둥이 + 까만 코
    P(g, [[m.cx - 4, hy - 2], [m.cx - 3, hy - 2], [m.cx + 2, hy - 2], [m.cx + 3, hy - 2]], RC_WHITE);
    for (const flip of [false, true]) {
      const X = (x: number) => (flip ? 2 * m.cx - 1 - x : x);
      P(g, [[X(m.cx - 5), hy - 1], [X(m.cx - 4), hy - 1], [X(m.cx - 3), hy - 1], [X(m.cx - 2), hy - 1], [X(m.cx - 5), hy], [X(m.cx - 4), hy], [X(m.cx - 2), hy], [X(m.cx - 4), hy + 1], [X(m.cx - 3), hy + 1], [X(m.cx - 2), hy + 1]], mask);
      g.set(X(m.cx - 3), hy, 0xf6efd4);
    }
    g.ellipse(m.cx, hy + 2.3, 2.4, 1.5, RC_WHITE);
    P(g, [[m.cx - 1, hy + 1], [m.cx, hy + 1]], RC_WHITE);
    P(g, [[m.cx - 1, hy + 2], [m.cx, hy + 2]], NOSE);
    g.set(m.cx - 1, hy + 3, RC_WHITE_LO);
  },
  late(c) {
    raccoonTail(c, "late");
    const { g, view, m, pal, worn } = c;
    if (worn.earsHidden) return;
    const hy = R(m.hy);
    // 흰 테 두른 둥근 세모 귀
    const inner = view === "up" ? pal.hoodLo : (pal.accent ?? 0x3a3438);
    const ear = (x0: number, d: 1 | -1) => {
      g.set(x0 + d, hy - 7, RC_WHITE);
      P(g, [[x0, hy - 6], [x0 + 2 * d, hy - 6], [x0, hy - 5], [x0 + 2 * d, hy - 5]], RC_WHITE);
      g.set(x0 + d, hy - 6, inner);
      g.set(x0 + d, hy - 5, inner);
    };
    if (view === "side") ear(m.cx - 2, 1);
    else {
      ear(m.cx - 5, 1);
      ear(m.cx + 4, -1);
    }
  },
};

// ⑥ 레인저 사슴 유령 (뼈대 키다리): 가지 친 뿔 + 옆으로 뻗은 귀 + 짧은 몸통 아래 가는 다리 둘(다리 사이가 비어 보인다) + 등 흰 점 + 레인저 스카프
const ANT = 0xe2cba4;
const ANT_LO = 0xb89a70;
const HOOF = 0x3a2e2a;
function deerLegs(c: NbC, g: Grid, phase: "stand" | "sit"): void {
  const { view, pose, m, pal } = c;
  const side = view === "side";
  if (phase === "stand") {
    // 12/12 해먹·침대에 누우면 긴 다리는 접어 넣는다 (천 위로 몸이 보이게 — hammockArt.test)
    if (pose.sit !== 0 || pose.lie) return;
    const hang = pose.arms === "up";
    const legs: [number, [number, number], Color][] = side
      ? [[m.cx - 3, pose.f0, pal.cloakLo], [m.cx + 1, pose.f1, pal.cloak]]
      : [[m.cx - 3, pose.f0, pal.cloak], [m.cx + 1, pose.f1, pal.cloak]];
    for (const [x0, f, col] of legs) {
      const x = x0 + f[0];
      const yEnd = 26 + (hang ? f[1] : f[1]);
      for (let y = 21; y <= yEnd; y++) {
        const hoof = y >= yEnd - 1;
        g.set(x, y, hoof ? HOOF : col);
        g.set(x + 1, y, hoof ? HOOF : darken(col, 0.12));
      }
    }
    return;
  }
  if (pose.sit === 1) {
    // 바닥에 앉으면 다리를 접어 앞으로
    if (view === "down") {
      g.hline(m.cx - 4, m.cx - 2, 26, pal.cloakLo);
      g.hline(m.cx + 1, m.cx + 3, 26, pal.cloakLo);
      g.set(m.cx - 4, 26, HOOF);
      g.set(m.cx + 3, 26, HOOF);
    } else if (side) {
      g.hline(m.cx + 1, m.cx + 5, 26, pal.cloakLo);
      g.set(m.cx + 5, 26, HOOF);
    }
  } else if (pose.sit === 2) {
    if (view === "down") {
      for (const x of [m.cx - 3, m.cx + 1]) {
        g.vline(x, 25, 27, pal.cloak);
        g.set(x, 27, HOOF);
      }
    } else if (side) {
      g.hline(m.cx + 2, m.cx + 4, 24, pal.cloakLo);
      g.vline(m.cx + 5, 24, 26, pal.cloak);
      g.set(m.cx + 5, 26, HOOF);
    }
  }
}
const DEER: NbDef = {
  base: "tall",
  name: "레인저 사슴 유령",
  map: "camp",
  price: 50000,
  desc: "숲길 순찰은 이 사슴 유령 담당이에요. 가지 친 뿔에 긴 다리, 목엔 레인저 스카프를 맸어요. 포인트 색은 스카프예요.",
  top: 25,
  shoulder: 12,
  crown: (hy) => hy - 9,
  torso(c) {
    const { g, view, pose, m, pal } = c;
    const sd = sitDropOf(pose.sit);
    const top = 13 + sd + pose.bob;
    // 12/12 앉은 자세는 뼈대(키다리)처럼 엉덩이가 넓게 칸 끝 줄까지 (코디 밑단·조끼 옆선이 뼈대 기준이라 한 줄 짧으면 칸 끝 여백에 걸린다)
    const bot = pose.sit === 1 ? 26 : pose.sit === 2 ? 23 : 21;
    const side = view === "side";
    for (let y = top; y <= bot; y++) {
      const k = y - top;
      let hw = 2.5 + k * (pose.sit === 1 ? 0.45 : 0.32);
      if (y === bot) hw -= 1;
      if (side && pose.sit !== 1) hw += 0.5;
      for (let x = Math.floor(m.cx - hw); x < Math.ceil(m.cx + hw); x++) g.set(x, y, x >= m.cx + hw - 2 || y === bot ? pal.cloakLo : pal.cloak);
    }
    // 등 흰 점 (옆·뒤)
    const dot = lighten(pal.cloak, 0.55);
    if (view === "up") P(g, [[m.cx - 2, top + 4], [m.cx + 1, top + 5], [m.cx - 1, top + 7]], dot);
    else if (side) P(g, [[m.cx - 1, top + 4], [m.cx - 3, top + 6]], dot);
    // 흰 꼬리
    if (view === "up") P(g, [[m.cx - 1, bot - 1], [m.cx, bot - 1], [m.cx - 1, bot], [m.cx, bot]], 0xf6f1e6);
    else if (side) P(g, [[m.cx - 4, top + 5], [m.cx - 5, top + 5], [m.cx - 4, top + 6]], 0xf6f1e6);
    // 레인저 스카프 (목 꾸미기·옷 깃이 그 위에)
    const sc = pal.accent ?? 0x2f8a5a;
    const scLo = pal.accent === null ? 0x1e6640 : pal.accentLo;
    const ny = m.neck;
    if (view === "down") {
      g.hline(m.cx - 3, m.cx + 2, ny, sc);
      P(g, [[m.cx - 1, ny + 1], [m.cx, ny + 1], [m.cx - 1, ny + 2]], scLo);
      g.set(m.cx, ny + 1, sc);
    } else if (side) {
      g.hline(m.cx - 2, m.cx + 2, ny, sc);
      g.set(m.cx - 3, ny + 1, scLo);
    } else {
      g.hline(m.cx - 3, m.cx + 2, ny, sc);
      P(g, [[m.cx - 1, ny + 1], [m.cx, ny + 1], [m.cx - 1, ny + 2]], scLo);
    }
  },
  face(c) {
    const { g, view, m, pal } = c;
    if (view === "up") return;
    const hy = R(m.hy);
    const muz = mix(lighten(pal.hood, 0.55), 0xf4e8d4, 0.5);
    if (view === "side") {
      g.ellipse(m.cx + 3, hy + 2.5, 1.8, 1.6, muz);
      g.set(m.cx + 4, hy + 2, NOSE);
      g.set(m.cx + 2, hy, pal.face);
      g.set(m.cx + 2, hy - 1, pal.face);
      return;
    }
    // 큰 눈 (세로 두 칸 + 반짝) · 밝은 주둥이 · 까만 코
    g.ellipse(m.cx, hy + 2.6, 2.2, 1.8, muz);
    for (const ex of [m.cx - 2, m.cx + 1]) {
      g.set(ex, hy, pal.face);
      g.set(ex, hy - 1, pal.face);
    }
    g.set(m.cx - 2, hy - 1, 0xf6efd4);
    g.set(m.cx + 1, hy - 1, 0xf6efd4);
    P(g, [[m.cx - 1, hy + 2], [m.cx, hy + 2]], NOSE);
    g.set(m.cx - 3, hy + 2, 0xf2a6a6);
    g.set(m.cx + 2, hy + 2, 0xf2a6a6);
  },
  late(c) {
    const { g, view, m, pal, pose, worn } = c;
    const hy = R(m.hy);
    // 옆으로 뻗은 귀 (머리 꾸미기를 써도 보인다)
    const inner = view === "up" ? pal.hoodLo : 0xf2b8b8;
    if (view === "side") {
      P(g, [[m.cx - 3, hy - 3], [m.cx - 4, hy - 3], [m.cx - 5, hy - 2], [m.cx - 4, hy - 2]], pal.hood);
      g.set(m.cx - 4, hy - 2, inner);
    } else {
      for (const flip of [false, true]) {
        const X = (x: number) => (flip ? 2 * m.cx - 1 - x : x);
        P(g, [[X(m.cx - 5), hy - 2], [X(m.cx - 6), hy - 2], [X(m.cx - 7), hy - 1], [X(m.cx - 6), hy - 1], [X(m.cx - 5), hy - 1]], pal.hood);
        g.set(X(m.cx - 6), hy - 1, inner);
      }
    }
    // 가지 친 뿔 (귀까지 덮는 모자면 숨긴다)
    {
      // 머리 꾸미기를 쓰면 모자 뒤로 (모자 밖으로 뿔 끝만 삐죽)
      const t = Math.max(6, m.top);
      const put = worn.head ? (pts: [number, number][], col: Color) => pts.forEach(([x, y]) => back(g, x, y, col)) : (pts: [number, number][], col: Color) => P(g, pts, col);
      const antler = (x0: number, d: 1 | -1) => {
        put([[x0, t], [x0, t - 1], [x0 - d, t - 2], [x0 - d, t - 3], [x0 - 2 * d, t - 4]], ANT);
        put([[x0 + d, t - 2], [x0 + d, t - 3], [x0 - 2 * d, t - 2], [x0 - 3 * d, t - 3]], ANT_LO);
      };
      if (view === "side") antler(m.cx - 1, 1);
      else {
        antler(m.cx - 2, 1);
        antler(m.cx + 1, -1);
      }
    }
    // 옷·꾸미기가 다리 사이를 덮었으면 다시 비운다 (긴 다리 실루엣 유지)
    if (pose.sit === 0 && !pose.lie) {
      const mask = new Grid(g.w, g.h);
      deerLegs(c, mask, "stand");
      for (let y = 22; y <= 26; y++) for (let x = 0; x < g.w; x++) if (!mask.filled(x, y) && g.filled(x, y) && Math.abs(x + 0.5 - m.cx) < 6) g.set(x, y, 0, 0);
    }
  },
  feet(c, phase) {
    deerLegs(c, c.g, phase);
  },
};

export const NB: Record<string, NbDef> = {
  otter: OTTER,
  penguin: PENGUIN,
  octo: OCTO,
  bear: BEAR,
  raccoon: RACCOON,
  deer: DEER,
};
export const NB_IDS = Object.keys(NB);
