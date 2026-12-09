import type { FxArtId, FxCmd, FxInput, FxSpec } from "./cosmeticFx";
import { Grid } from "./pixel";

// 12/9 양식장 영구 한 벌 세트 연출 「은빛 물결」 (protocol seaFarm.ts FARM_SET_IDS 넷을 함께 입으면 — 내 화면·남 화면 같은 길, CosmeticFxView).
// 좌대 「금빛 월척」(raftSetFx — 금빛 윤슬 줄 + 발 둘레를 도는 금 잉어 + 어깨까지 오르는 금 알갱이)과 겹치지 않게 은빛·바다 느낌으로:
//  ① 발밑 양옆에 작은 은빛 물마루(~) 넷이 천천히 밀려왔다 밀려간다 (고리 물결 아님 — 밤낚시 오라 q_aura_nightfish와도 다르다)
//  ② 작은 은빛 넙치 한 마리가 발 앞을 납작하게 미끄러져 건너가고 (6초에 한 번 왕복 — 돌지도 뛰지도 않는다), 멈출 때 등에서 은빛이 반짝
//  ③ 물마루 위에서 은 반짝임 둘이 제자리에서 깜빡인다 (위로 오르지 않는다)
//  ④ 밤(해질녘·밤, 미리보기는 늘 밤처럼): 발 양옆에 빨강·흰 부표 등 둘이 까딱이며 노란 불을 켜고, 발밑에 차가운 은빛 물빛이 깔린다
// 움직임 줄이기·멈춘 미리보기: 넙치는 발 왼쪽 앞에 멈춰 있고 물마루 둘만 (반짝임 없음). 그림(FARM_FX_ART)은 cosmeticFx FX_ART에, 움직임(farmSetAura)은 cosmeticFx aura()가
// 그리기 도우미(push·night·depth)를 넘겨 그린다 (이 파일은 cosmeticFx를 타입으로만 읽는다 — raftSetFx와 같은 틀).

const SILVER = 0xeef4f8;
const SILVER_MID = 0xc4d4e2;
const SILVER_LO = 0x8aa0b8;

/** cosmeticFx가 넘겨주는 그리기 도우미 (raftSetFx RaftSetDraw와 같은 모양) */
export type FarmSetDraw = {
  push: (art: FxArtId, frame: number, x: number, y: number, o?: Partial<FxCmd>) => void;
  night: boolean;
  /** 몸 그림 depth */
  depth: number;
};

function frames(w: number, h: number, n: number, draw: (g: Grid, f: number) => void): () => Grid {
  return () => {
    const g = new Grid(w * n, h);
    for (let f = 0; f < n; f++) {
      const one = new Grid(w, h);
      draw(one, f);
      g.draw(one, f * w, 0);
    }
    return g;
  };
}

/** 은빛 넙치 7×3 (왼쪽을 본다 — 두 눈이 비스듬히 한쪽, 둘레 지느러미가 물결친다) 두 장 */
const FLOUNDER_ROWS = [
  [".lsSsl.t", "leSsSSst", ".lSesl.t"],
  ["l.sSs.lt", ".esSSSst", "l.Sesl.t"],
] as const;

export const FARM_FX_ART = {
  /** 은빛 넙치 8×3 + 짙은 테 (10×5, 지느러미 두 장) */
  fmFlounder: {
    w: 10,
    h: 5,
    frames: 2,
    build: frames(10, 5, 2, (g, f) => {
      const one = new Grid(8, 3);
      FLOUNDER_ROWS[f].forEach((s, y) => {
        for (let x = 0; x < 8; x++) {
          const ch = s[x];
          if (ch === ".") continue;
          one.set(x, y, ch === "S" ? 0xffffff : ch === "s" ? SILVER : ch === "e" ? 0x1e2a3a : ch === "t" ? SILVER_LO : SILVER_MID);
        }
      });
      g.draw(one, 1, 1);
      g.outline(0x34465c, false, 190);
    }),
  },
  /** 은빛 물마루 (~ 모양 6×3 · 두 장 — 마루가 한 칸 옆으로). 은실 아래 짙은 물빛 그늘 한 줄 (밝은 잔교·눈밭에서도 보이게) */
  fmWave: {
    w: 6,
    h: 3,
    frames: 2,
    build: frames(6, 3, 2, (g, f) => {
      const top = f ? [2, 3] : [1, 2];
      for (let x = 0; x < 6; x++) {
        const end = x === 0 || x === 5;
        if (top.includes(x)) g.set(x, 0, 0xffffff);
        else g.set(x, 1, end ? SILVER_MID : SILVER, end ? 170 : 255);
      }
      for (let x = 0; x < 6; x++) for (let y = 1; y < 3; y++) if (!(g.get(x, y) & 255) && g.get(x, y - 1) & 255) g.set(x, y, 0x3e6688, x === 0 || x === 5 ? 110 : 190);
    }),
  },
  /** 은 반짝임 (가운데 점 / 십자 3×3) */
  fmGlint: {
    w: 3,
    h: 3,
    frames: 2,
    build: frames(3, 3, 2, (g, f) => {
      g.set(1, 1, 0xffffff);
      if (f) for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) g.set(x, y, SILVER_MID, 190);
    }),
  },
  /** 부표 등 5×7 (노란 등 · 빨강 머리 · 흰 띠 · 빨강 배) — 등 켠 장 / 끈 장 */
  fmLamp: {
    w: 5,
    h: 7,
    frames: 2,
    build: frames(5, 7, 2, (g, f) => {
      g.set(2, 0, f ? 0xfff2a8 : 0xffe066);
      g.set(2, 1, 0x3a3a44);
      for (const [y, l, c, r] of [
        [2, 0xff8466, 0xe8392c, 0xa82a20],
        [3, 0xfbf8f0, 0xfbf8f0, 0xd2ccbe],
        [4, 0xe8392c, 0xc8301e, 0x8e2016],
      ] as const) {
        g.set(1, y, l);
        g.set(2, y, c);
        g.set(3, y, r);
      }
      g.set(2, 5, 0x8e2016);
      g.outline(0x2a1e20, false, 200);
    }),
  },
  /** 부표 등 불빛 (11×9 둥근 빛 — 더하기) */
  fmLampGlow: {
    w: 11,
    h: 9,
    frames: 1,
    build: frames(11, 9, 1, (g) => {
      for (let y = 0; y < 9; y++)
        for (let x = 0; x < 11; x++) {
          const d = ((x + 0.5 - 5.5) / 5.5) ** 2 + ((y + 0.5 - 4.5) / 4.5) ** 2;
          if (d < 1) g.set(x, y, 0xffd88a, Math.round(150 * (1 - d) ** 1.5));
        }
    }),
  },
  /** 발밑 은빛 물빛 (밤, 26×7 타원 — 더하기 · 차가운 은청색) */
  fmSheen: {
    w: 26,
    h: 7,
    frames: 1,
    build: frames(26, 7, 1, (g) => {
      for (let y = 0; y < 7; y++)
        for (let x = 0; x < 26; x++) {
          const d = ((x + 0.5 - 13) / 13) ** 2 + ((y + 0.5 - 3.5) / 3.5) ** 2;
          if (d < 1) g.set(x, y, 0xa8d0f0, Math.round(90 * (1 - d)));
        }
    }),
  },
} as const;

/** 착용 규칙 (cosmeticFx setLook이 영구 한 벌을 다 입었을 때 「@set:farm」으로 붙인다) */
export const FARM_SET_FX: FxSpec = { kind: "aura", motion: "fmSilver", light: true };

/** 넙치 한 번 왕복 주기 (ms): 건너가기 · 쉬기 · 돌아오기 · 쉬기 */
export const FARM_FLOUNDER_CYCLE = 6000;
const GLIDE = 2400;
const REST = 600;
const h01 = (k: number, s: number) => {
  const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * 「은빛 물결」 한 프레임. f.x·f.headY = 발밑 (점프하면 같이 뜬다). 원점은 그림 가운데 아래.
 * 넙치는 발 앞(몸 앞 depth)을 가로로만 오간다 — 몸 뒤로 돌지 않는다
 */
export function farmSetAura(f: Pick<FxInput, "x" | "headY" | "artTop" | "reduced" | "still" | "hidden">, t: number, d: FarmSetDraw): void {
  if (f.hidden) return;
  const calm = f.reduced || !!f.still;
  const night = d.night;
  const fx = f.x;
  const fy = f.headY + 1;
  const front = d.depth + 0.2;
  const at = (art: FxArtId, frame: number, x: number, y: number, p: Partial<FxCmd>) => d.push(art, frame, x, y, { ox: 0.5, oy: 1, ...p });
  // ④ 밤: 발밑 은빛 물빛
  if (night) at("fmSheen", 0, fx, fy + 4, { alpha: 0.75, layer: "light", depth: 0 });
  // ① 물마루 넷 (양옆에서 천천히 밀려왔다 밀려간다)
  const waves: readonly (readonly [number, number])[] = [
    [-11, 0],
    [10, 1],
    [-6, 3],
    [6, 3],
  ];
  waves.forEach(([dx, dy], i) => {
    if (calm && i >= 2) return;
    const ph = calm ? 0 : t / 900 + i * 1.7;
    const sx = calm ? 0 : Math.round(Math.sin(ph) * 1.5);
    const al = calm ? 0.9 : 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(ph * 1.3 + 1));
    at("fmWave", calm ? 0 : Math.floor(t / 450 + i) % 2, fx + dx + sx, fy + dy, { alpha: al, layer: night ? "light" : "ground", depth: 0 });
  });
  // ② 은빛 넙치 (발 앞을 가로로 오간다 — 쉬는 동안 등이 반짝)
  const fl = (x: number, frame: number, flip: boolean, alpha = 1) => {
    at("fmFlounder", frame, x, fy + 4, { alpha, layer: "body", depth: front, flip });
    if (night) at("fmFlounder", frame, x, fy + 4, { alpha: alpha * 0.45, layer: "light", depth: 0, flip });
  };
  if (calm) fl(fx - 9, 0, false);
  else {
    const u = t % FARM_FLOUNDER_CYCLE;
    const half = GLIDE + REST;
    const back = u >= half;
    const k = Math.min(1, (u % half) / GLIDE);
    const ease = k * k * (3 - 2 * k);
    const x0 = back ? 11 : -11;
    const x = Math.round(fx + x0 + (back ? -22 : 22) * ease);
    const moving = k < 1;
    // 왼쪽을 보는 그림 — 오른쪽으로 갈 때 뒤집는다
    fl(x, moving ? Math.floor(t / 180) % 2 : 0, !back);
    if (!moving) {
      const r = ((u % half) - GLIDE) / REST;
      if (r > 0.15 && r < 0.85) at("fmGlint", r > 0.35 && r < 0.65 ? 1 : 0, x + (back ? -2 : 2), fy + 1, { alpha: 1, layer: night ? "light" : "body", depth: front });
    }
  }
  // ③ 은 반짝임 둘 (물마루 위에서 제자리 깜빡임 — 1.8초마다 자리를 바꾼다)
  if (!calm)
    for (let i = 0; i < 2; i++) {
      const p = 1800;
      const tt = t + i * 900;
      const n = Math.floor(tt / p);
      const k = (tt % p) / p;
      if (k > 0.5) continue;
      const w = waves[Math.floor(h01(n, i + 3) * waves.length)];
      const al = Math.sin((k / 0.5) * Math.PI);
      at("fmGlint", k > 0.15 && k < 0.35 ? 1 : 0, fx + w[0] + Math.round((h01(n, i + 7) - 0.5) * 4), fy + w[1] - 1, { alpha: al, layer: night ? "light" : "body", depth: front });
    }
  // ④ 밤: 부표 등 둘 (발 양옆에서 까딱 — 노란 불 + 둥근 불빛)
  if (night)
    for (const [dx, dy, s] of [
      [-14, -1, 0],
      [14, 0, 1.6],
    ] as const) {
      const bob = calm ? 0 : Math.round(Math.sin(t / 520 + s) * 1);
      const lit = calm || Math.sin(t / 700 + s * 2) > -0.6;
      at("fmLamp", lit ? 0 : 1, fx + dx, fy + dy + bob, { alpha: 1, layer: "body", depth: front });
      if (lit) at("fmLampGlow", 0, fx + dx, fy + dy + bob - 3, { alpha: 0.9, layer: "light", depth: 0 });
    }
}
