import type { DvMonsterId } from "@/lib/deep/diveMonsters";
import { darken, Grid, lighten, type Color } from "../../sprites/pixel";

// 12/5 심해 잠수 몬스터 그림 8종 (game/rpg/monsterArt가 12프레임 시트로 만든다 — 기본 방향 오른쪽).
// 시안 dive.mp4: 이빨 드러낸 초롱아귀 · 보라 독 해파리 · 주황 줄 철갑 심해어 · 하얀 유령 오징어 · 빨갛게 단 열수 게 · 푸른 점 심연 뱀장어 · 철갑 톱상어 수문장 · 자물쇠 상자

type Pose = { f: number; step: number; atk: number; hurt: boolean };
type Paint = (g: Grid, s: number, m: Color, a: Color, p: Pose) => void;

const EYE = 0x141218;
const WHITE = 0xf6f2e6;
const TOOTH = 0xf2ecd8;
const bob = (p: Pose) => (p.step < 0 ? p.f : p.step % 2);
const sw = (p: Pose) => (p.step < 0 ? p.f : p.step);

/** 위는 밝게 · 아래는 어둡게 (그 색으로 칠한 칸만) */
function shade(g: Grid, c: Color, top: number, bottom: number): void {
  const hi = Grid.rgba(c);
  const lt = lighten(c, 0.2);
  const dk = darken(c, 0.25);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== hi) continue;
      if (y <= top && g.get(x, y - 2) === 0) g.set(x, y, lt);
      else if (y >= bottom && (g.get(x, y + 1) === 0 || g.get(x, y + 2) === 0)) g.set(x, y, dk);
    }
}
function eye(g: Grid, x: number, y: number, p: Pose, big = false): void {
  if (p.hurt) {
    g.hline(x - 1, x + 1, y, EYE);
    return;
  }
  if (big) {
    g.rect(x - 1, y - 1, 3, 3, WHITE);
    g.set(x + (p.atk ? 1 : 0), y, EYE);
    g.set(x + (p.atk ? 1 : 0), y + 1, EYE);
  } else {
    g.set(x, y, WHITE);
    g.set(x + 1, y, EYE);
  }
}
/** 꼬리 (왼쪽 끝 — 걸음마다 위아래로 흔든다) */
function tail(g: Grid, x: number, cy: number, h: number, c: Color, p: Pose): void {
  const k = sw(p) % 2 ? 1 : 0;
  for (let i = 0; i < 3; i++) g.vline(x + i, cy - h + i + k, cy + h - i + k, c);
}

export const DV_PAINT: Record<DvMonsterId, Paint> = {
  // 초롱아귀: 둥근 검푸른 몸 · 크게 벌린 입에 흰 이빨 · 이마에서 앞으로 늘어진 초롱 (노란 빛)
  ds_lantern(g, s, m, a, p) {
    const b = bob(p);
    const cy = Math.floor(s / 2) + 1 - b;
    g.ellipse(8, cy, 6, 5, m);
    g.rect(12, cy - 3, 3, 7, m);
    tail(g, 1, cy, 3, darken(m, 0.15), p);
    shade(g, m, cy - 3, cy + 3);
    // 배 쪽 밝은 띠
    g.hline(6, 12, cy + 3, lighten(m, 0.25));
    // 입 (공격하면 더 크게)
    const open = p.atk ? 3 : 2;
    g.rect(13, cy, 4, open, 0x5a1a2a);
    for (let x = 13; x <= 16; x += 2) {
      g.set(x, cy, TOOTH);
      g.set(x, cy + open - 1, TOOTH);
    }
    // 혀
    if (p.atk) g.set(14, cy + 1, 0xd83a5a);
    eye(g, 12, cy - 3, p, true);
    // 초롱 줄기 (이마에서 앞으로 휘어 내려온다) + 빛 (노란 3칸 + 흰 속 + 둘레 옅은 빛)
    const stalk = lighten(m, 0.18);
    for (const [x, y] of [[10, -6], [10, -7], [11, -8], [12, -9], [13, -9], [14, -9], [15, -8]] as const) g.set(x, cy + y, stalk);
    const glow = p.hurt ? 0xffffff : a;
    const by = cy - 7 + ((sw(p) + 1) % 2);
    g.rect(15, by, 3, 3, glow);
    g.set(16, by + 1, 0xffffff);
    g.set(14, by + 1, lighten(a, 0.5));
    g.set(16, by - 1, lighten(a, 0.5));
    // 지느러미
    g.set(6, cy + 5, darken(m, 0.2));
    g.set(7, cy + 6, darken(m, 0.2));
  },
  // 독 해파리: 보라 갓 (반투명 무늬) · 초록 독 촉수가 물결친다
  ds_toxjelly(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    g.ellipse(cx, 4 - b, 6, 4, m);
    g.rect(cx - 6, 4 - b, 13, 2, m);
    shade(g, m, 2 - b, 5 - b);
    // 갓 무늬 (밝은 점)
    for (const [x, y] of [[-3, 2], [0, 1], [3, 2], [-1, 4], [2, 4]] as const) g.set(cx + x, y - b, lighten(m, 0.45));
    g.set(cx - 2, 1 - b, 0xffffff);
    // 촉수 다섯 (초록 — 끝은 밝은 독방울)
    for (let i = 0; i < 5; i++) {
      const x = cx - 4 + i * 2;
      const len = 6 + (i % 2);
      for (let y = 0; y < len; y++) {
        const off = ((y + i + sw(p)) % 4 < 2 ? 0 : 1) * (i % 2 ? 1 : -1);
        g.set(x + off, 6 - b + y, y < 2 ? lighten(m, 0.2) : a);
      }
      g.set(x, 6 - b + len, lighten(a, 0.45));
    }
    if (!p.hurt) {
      g.set(cx - 2, 4 - b, EYE);
      g.set(cx + 2, 4 - b, EYE);
    } else g.hline(cx - 3, cx + 3, 4 - b, EYE);
  },
  // 철갑 심해어: 청록 몸에 주황 갑옷 줄 · 뾰족 등지느러미 · 화난 눈
  ds_ironfish(g, s, m, a, p) {
    const b = bob(p);
    const cy = Math.floor(s / 2) - b;
    g.ellipse(9, cy, 7, 5, m);
    tail(g, 1, cy, 4, a, p);
    shade(g, m, cy - 3, cy + 3);
    // 갑옷 줄 (주황) 셋
    for (const x of [6, 9, 12]) g.vline(x, cy - 4, cy + 4, a);
    for (const x of [6, 9, 12]) g.set(x, cy - 4, lighten(a, 0.3));
    // 등지느러미 가시
    for (const x of [7, 10, 13]) {
      g.set(x, cy - 6, darken(a, 0.1));
      g.set(x - 1, cy - 5, darken(a, 0.1));
    }
    // 머리 (단단한 뼈판)
    g.rect(14, cy - 2, 2, 4, lighten(m, 0.15));
    eye(g, 14, cy - 2, p);
    if (p.atk) g.hline(15, 16, cy + 1, EYE);
    g.set(16, cy, darken(m, 0.3));
  },
  // 유령 오징어: 하얀 몸 · 보라 빛 고리 · 아래로 흐느적이는 다리, 쏠 때 먹물 주머니가 빛난다
  ds_ghostsquid(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    // 머리 (위로 뾰족)
    g.ellipse(cx, 5 - b, 4, 5, m);
    g.set(cx, 0 - b + 1, m);
    g.rect(cx - 5, 3 - b, 2, 2, m);
    g.rect(cx + 4, 3 - b, 2, 2, m);
    shade(g, m, 2 - b, 8 - b);
    // 보라 빛 점 줄
    for (const y of [3, 5, 7]) g.set(cx + (y === 5 ? -2 : 2), y - b, a);
    // 다리
    for (let i = 0; i < 4; i++) {
      const x = cx - 3 + i * 2;
      for (let y = 0; y < 5; y++) g.set(x + (((y + i + sw(p)) % 3) - 1), 10 - b + y, y > 2 ? lighten(a, 0.3) : m);
    }
    // 눈 (크고 검다)
    if (p.hurt) g.hline(cx - 2, cx + 2, 6 - b, EYE);
    else {
      g.rect(cx - 2, 6 - b, 2, 2, EYE);
      g.rect(cx + 1, 6 - b, 2, 2, EYE);
      g.set(cx - 2, 6 - b, WHITE);
      g.set(cx + 1, 6 - b, WHITE);
    }
    if (p.atk) g.rect(cx - 1, 9 - b, 3, 1, 0x2a1a4a);
  },
  // 열수 게: 빨갛게 달아오른 등딱지 · 노란 열 무늬 · 큰 집게 (공격하면 든다)
  ds_ventcrab(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const lift = p.atk ? 2 : 0;
    g.ellipse(cx, 9, 6, 4, m);
    shade(g, m, 7, 11);
    // 열 무늬 (깜빡)
    const hot = sw(p) % 2 ? a : lighten(a, 0.3);
    g.set(cx - 2, 8, hot);
    g.set(cx + 2, 8, hot);
    g.hline(cx - 1, cx + 1, 10, hot);
    // 눈 (막대 위)
    g.vline(cx - 2, 4, 6, darken(m, 0.2));
    g.vline(cx + 2, 4, 6, darken(m, 0.2));
    if (p.hurt) {
      g.set(cx - 2, 3, EYE);
      g.set(cx + 2, 3, EYE);
    } else {
      g.rect(cx - 3, 2, 2, 2, WHITE);
      g.rect(cx + 2, 2, 2, 2, WHITE);
      g.set(cx - 2, 3, EYE);
      g.set(cx + 3, 3, EYE);
    }
    // 집게 둘
    for (const sx of [-1, 1]) {
      const x = cx + sx * 7;
      g.rect(x - 1, 6 - lift, 3, 3, lighten(m, 0.1));
      g.set(x + sx, 5 - lift, lighten(m, 0.1));
      g.set(x, 5 - lift, 0);
    }
    // 다리
    const l = p.step < 0 ? 0 : p.step % 2;
    for (const x of [-4, -2, 2, 4]) g.vline(cx + x + (x < 0 ? -l : l), 12, 14, darken(m, 0.3));
  },
  // 심연 뱀장어: 길고 검푸른 몸이 S자로 · 푸른 발광 점 · 뾰족한 이빨
  ds_abysseel(g, s, m, a, p) {
    const ph = sw(p);
    const cy = Math.floor(s / 2);
    for (let x = 1; x < s - 4; x++) {
      const y = cy + Math.round(Math.sin(x / 3 + ph * 1.4) * 2.5);
      const th = x > s - 9 ? 3 : x < 4 ? 1 : 2;
      g.vline(x, y - th + 1, y + th - 1, m);
      if (x % 3 === 0) g.set(x, y, a);
    }
    // 머리
    const hy = cy + Math.round(Math.sin((s - 5) / 3 + ph * 1.4) * 2.5);
    g.rect(s - 5, hy - 2, 4, 4, m);
    g.set(s - 2, hy - 1, a);
    if (!p.hurt) g.set(s - 3, hy - 1, WHITE);
    g.hline(s - 4, s - 1, hy + 1, p.atk ? 0x5a1a2a : darken(m, 0.3));
    g.set(s - 3, hy + 1, TOOTH);
    g.set(s - 1, hy + 1, TOOTH);
    // 등 위 발광 줄
    for (let x = 4; x < s - 6; x += 4) g.set(x, cy - 3 + Math.round(Math.sin(x / 3 + ph * 1.4) * 2.5), lighten(a, 0.4));
  },
  // 심해 수문장: 철갑 톱상어 — 회색 판갑 몸 · 빨간 눈 · 앞으로 뻗은 톱날 주둥이 · 등 위 가시줄
  ds_warden(g, s, m, a, p) {
    const b = bob(p);
    const cy = Math.floor(s / 2) + 1 - b;
    g.ellipse(14, cy, 11, 7, m);
    // 꼬리 (크다)
    const k = sw(p) % 2;
    for (let i = 0; i < 5; i++) g.vline(1 + i, cy - 7 + i + k, cy + 7 - i + k, darken(m, 0.15));
    shade(g, m, cy - 5, cy + 5);
    // 판갑 줄
    for (const x of [8, 12, 16, 20]) {
      g.vline(x, cy - 6, cy + 6, darken(m, 0.3));
      g.set(x + 1, cy - 5, lighten(m, 0.3));
    }
    // 배 쪽 밝은 판
    g.hline(8, 22, cy + 5, lighten(m, 0.18));
    // 등 가시
    for (let x = 7; x <= 21; x += 3) {
      g.set(x, cy - 8, a);
      g.set(x + 1, cy - 9, lighten(a, 0.2));
    }
    // 톱날 주둥이 (앞으로)
    g.rect(24, cy - 1, s - 24, 3, lighten(m, 0.25));
    for (let x = 25; x < s; x += 2) {
      g.set(x, cy - 2, TOOTH);
      g.set(x, cy + 2, TOOTH);
    }
    // 눈 (빨강 — 공격 전엔 더 밝게)
    g.rect(21, cy - 3, 2, 2, p.hurt ? WHITE : p.atk ? 0xff6a5a : a);
    // 입
    g.hline(19, 23, cy + 2, EYE);
    // 지느러미
    g.rect(11, cy + 6, 3, 2, darken(m, 0.2));
    g.rect(16, cy + 6, 3, 2, darken(m, 0.2));
  },
  // 잠긴 보물 상자: 나무 궤짝 · 금테 · 큰 자물쇠 · 따개비 (맞으면 덜컹)
  ds_dv_chest(g, s, m, a, p) {
    const j = p.hurt ? 1 : 0;
    const cx = Math.floor(s / 2);
    g.rect(1 + j, 6, s - 2, 9, m);
    g.ellipse(cx + j, 6, cx - 1, 3, lighten(m, 0.1));
    g.rect(1 + j, 6, s - 2, 1, darken(m, 0.2));
    shade(g, m, 7, 13);
    // 나무 결
    for (const y of [9, 12]) g.hline(2 + j, s - 3 + j, y, darken(m, 0.25));
    // 금테
    g.vline(3 + j, 4, 14, a);
    g.vline(s - 4 + j, 4, 14, a);
    // 자물쇠
    g.rect(cx - 2 + j, 7, 5, 5, a);
    g.rect(cx - 1 + j, 5, 3, 2, darken(a, 0.2));
    g.set(cx + j, 5, 0);
    g.set(cx + j, 9, EYE);
    g.set(cx + j, 10, EYE);
    // 빛나는 틈 (진주)
    if (sw(p) % 2 === 0) g.set(cx + 4 + j, 6, 0xffffff);
    // 따개비
    g.set(2 + j, 13, 0xd8d0c0);
    g.set(s - 3 + j, 8, 0xd8d0c0);
  },
};
