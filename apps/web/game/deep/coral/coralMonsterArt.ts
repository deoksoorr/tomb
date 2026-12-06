import type { DcMonsterId } from "@/lib/deep/coralMonsters";
import { darken, Grid, lighten, type Color } from "../../sprites/pixel";

// 12/5 산호 미로 몬스터 그림 6종 (game/rpg/monsterArt가 12프레임 시트로 만든다 — 기본 방향 오른쪽).
// 시안 maze.mp4: 분홍 산호 정령 · 초록 가시복어 팀장 · 노란 해마 감사관 · 얼룩 곰치 인사팀 · 회색 백상아리 인턴 · 왕관 쓴 대왕문어

type Pose = { f: number; step: number; atk: number; hurt: boolean };
type Paint = (g: Grid, s: number, m: Color, a: Color, p: Pose) => void;

const EYE = 0x141218;
const WHITE = 0xf6f2e8;
const bob = (p: Pose) => (p.step < 0 ? p.f : p.step % 2);
const sway = (p: Pose) => (p.step < 0 ? (p.f ? 1 : 0) : p.step % 4 < 2 ? 1 : -1);

function shade(g: Grid, c: Color, top: number, bottom: number): void {
  const hi = Grid.rgba(c);
  const lt = lighten(c, 0.24);
  const dk = darken(c, 0.24);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== hi) continue;
      if (y <= top && g.get(x, y - 2) === 0) g.set(x, y, lt);
      else if (y >= bottom && (g.get(x, y + 1) === 0 || g.get(x, y + 2) === 0)) g.set(x, y, dk);
    }
}

function eye(g: Grid, x: number, y: number, p: Pose, angry = false): void {
  if (p.hurt) {
    g.hline(x - 1, x + 1, y, EYE);
    return;
  }
  g.set(x, y, EYE);
  g.set(x, y + 1, EYE);
  if (angry || p.atk) g.set(x - 1, y - 1, EYE);
}

export const DC_PAINT: Record<DcMonsterId, Paint> = {
  // 산호 정령: 분홍 줄기 몸 + 세 갈래 가지(끝에 꽃망울) + 줄기에 작은 얼굴 + 뿌리 발
  ds_coral_sprite(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const b = bob(p);
    const w = sway(p);
    // 줄기 몸
    g.rect(cx - 2, 6 - b, 5, 7, m);
    g.rect(cx - 3, 9 - b, 7, 3, m);
    // 가지 셋 (흔들림)
    g.vline(cx - 4 + w, 2 - b, 7 - b, m);
    g.hline(cx - 4 + w, cx - 2, 7 - b, m);
    g.vline(cx + 4 + w, 1 - b, 7 - b, m);
    g.hline(cx + 2, cx + 4 + w, 7 - b, m);
    g.vline(cx, 1 - b, 6 - b, m);
    shade(g, m, 8 - b, 12 - b);
    // 꽃망울 (밝은 분홍 + 흰 점)
    for (const [x, y] of [
      [cx - 4 + w, 1 - b],
      [cx + 4 + w, 0 - b],
      [cx, 0 - b],
    ] as const) {
      g.rect(x - 1, y, 3, 2, a);
      g.set(x, y, 0xffffff);
    }
    // 얼굴
    eye(g, cx - 1, 8 - b, p);
    eye(g, cx + 2, 8 - b, p);
    if (p.atk) g.hline(cx, cx + 1, 11 - b, EYE);
    // 뿌리 발
    const l = p.step < 0 ? 0 : p.step % 2 ? 1 : -1;
    g.rect(cx - 3 + l, 13, 2, 2, darken(m, 0.35));
    g.rect(cx + 2 - l, 13, 2, 2, darken(m, 0.35));
  },
  // 가시복어 팀장: 초록 둥근 몸 + 가시 + 화난 눈 + 작은 넥타이 (공격하면 부풀어 오른다)
  ds_puffer_lead(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const b = bob(p);
    const r = p.atk ? 6 : 5;
    const cy = 8 - b;
    g.ellipse(cx, cy, r, r - 1, m);
    // 가시 (둘레 8방향)
    for (let k = 0; k < 8; k++) {
      const an = (k / 8) * Math.PI * 2 + (p.atk ? 0.2 : 0);
      g.set(Math.round(cx + Math.cos(an) * (r + 1)), Math.round(cy + Math.sin(an) * r), lighten(m, 0.45));
      g.set(Math.round(cx + Math.cos(an) * (r + 2)), Math.round(cy + Math.sin(an) * (r + 1)), 0xe8f0c0);
    }
    shade(g, m, cy - 3, cy + 3);
    // 배 (밝은 노랑 초록)
    g.rect(cx - 2, cy + 2, 5, 2, 0xd8e890);
    // 화난 눈
    eye(g, cx, cy - 2, p, true);
    eye(g, cx + 3, cy - 2, p, true);
    // 입 + 넥타이
    g.hline(cx + 1, cx + 3, cy + 1, EYE);
    g.set(cx - 2, cy + 1, a);
    g.rect(cx - 3, cy + 2, 2, 2, a);
    // 꼬리 지느러미
    g.rect(cx - r - 2, cy - 1, 2, 3, darken(m, 0.2));
  },
  // 해마 감사관: 노란 해마 (주둥이 오른쪽) + 말린 꼬리 + 돋보기
  ds_seahorse_audit(g, s, m, a, p) {
    const cx = Math.floor(s / 2) - 1;
    const b = bob(p);
    // 머리 + 주둥이
    g.ellipse(cx + 1, 3 - b, 3, 2, m);
    g.rect(cx + 3, 3 - b, 3, 2, m);
    // 몸 (배가 볼록)
    g.ellipse(cx, 8 - b, 3, 4, m);
    g.rect(cx - 1, 8 - b, 2, 4, lighten(m, 0.3));
    // 등지느러미
    g.vline(cx - 4, 6 - b, 9 - b, a);
    // 말린 꼬리
    g.vline(cx - 1, 12 - b, 13 - b, m);
    g.hline(cx - 2, cx, 14 - b, m);
    g.set(cx - 3, 13 - b, m);
    shade(g, m, 4 - b, 10 - b);
    // 볏
    g.set(cx, 0 - b + 1, a);
    g.set(cx - 1, 1 - b + 1, a);
    eye(g, cx + 2, 2 - b, p);
    // 돋보기 (공격하면 앞으로 내민다)
    const gx = cx + (p.atk ? 6 : 4);
    g.ellipse(gx, 8 - b, 2, 2, 0x9ad8f0);
    g.set(gx, 8 - b, 0xe8f8ff);
    g.rect(gx - 1, 10 - b, 1, 2, a);
  },
  // 곰치 인사팀: 꿈틀대는 얼룩 몸 (가로) + 벌린 입 + 노란 점 + 사원 평가표
  ds_moray_hr(g, s, m, a, p) {
    const w = sway(p);
    const base = 11;
    for (let x = 1; x < s - 4; x++) {
      const y = base + Math.round(Math.sin(x * 0.55 + w) * 1.5);
      g.vline(x, y - 2, y + 1, m);
    }
    // 머리
    g.ellipse(s - 5, base - 2, 4, 3, m);
    shade(g, m, base - 3, base + 1);
    // 노란 얼룩
    for (let x = 3; x < s - 6; x += 3) g.set(x, base - 1 + ((x / 3) % 2), a);
    // 등지느러미 줄
    for (let x = 2; x < s - 5; x += 2) g.set(x, base - 3 + Math.round(Math.sin(x * 0.55 + w) * 1.5), darken(m, 0.3));
    eye(g, s - 4, base - 4, p, true);
    // 입 (공격하면 쩍)
    g.hline(s - 4, s - 1, base - 1 + (p.atk ? 1 : 0), EYE);
    if (p.atk) {
      g.set(s - 3, base - 1, WHITE);
      g.set(s - 1, base + 1, WHITE);
    }
    // 입에 문 평가표
    if (!p.atk) g.rect(s - 2, base - 1, 2, 3, WHITE);
  },
  // 백상아리 인턴: 회색 몸 + 흰 배 + 등지느러미 + 꼬리 (공격하면 이빨)
  ds_shark_intern(g, s, m, a, p) {
    const b = bob(p);
    const cy = 10 - b;
    g.ellipse(Math.floor(s / 2) + 1, cy, 7, 3, m);
    g.rect(Math.floor(s / 2) - 4, cy + 1, 11, 2, a);
    // 꼬리
    const tw = sway(p);
    g.rect(1, cy - 3 + tw, 2, 3, m);
    g.rect(1, cy + 1 + tw, 2, 2, m);
    g.rect(3, cy - 1, 2, 3, m);
    // 등지느러미
    g.rect(Math.floor(s / 2), cy - 5, 2, 2, m);
    g.set(Math.floor(s / 2) - 1, cy - 4, m);
    g.set(Math.floor(s / 2) + 1, cy - 6, darken(m, 0.2));
    shade(g, m, cy - 2, cy + 2);
    // 가슴지느러미
    g.set(Math.floor(s / 2), cy + 3, darken(m, 0.25));
    g.set(Math.floor(s / 2) - 1, cy + 4, darken(m, 0.25));
    eye(g, s - 4, cy - 1, p);
    if (p.atk) {
      g.hline(s - 4, s - 1, cy + 1, EYE);
      g.set(s - 3, cy + 1, WHITE);
      g.set(s - 1, cy + 1, WHITE);
    } else g.hline(s - 3, s - 2, cy + 1, darken(m, 0.4));
  },
  // 해류의 주인 대왕문어: 커다란 자홍 머리 + 흰 점 + 금 왕관 + 노란 화난 눈 + 송곳니, 아래로 말린 촉수 여덟
  ds_octo_king(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const b = bob(p);
    const hy = 26 - b;
    // 촉수 (머리 뒤 — 먼저 그린다)
    for (let k = 0; k < 8; k++) {
      const x0 = cx - 18 + k * 5;
      const dir = k < 4 ? -1 : 1;
      for (let t = 0; t < 22; t++) {
        const x = x0 + Math.round(dir * Math.sin((t / 22) * Math.PI) * 4 + Math.sin(t * 0.4 + k + (p.step < 0 ? p.f : p.step)) * 1.2);
        const y = hy + 14 + t;
        if (y >= s - 1) break;
        const wd = t < 12 ? 2 : 1;
        g.rect(x - (wd > 1 ? 1 : 0), y, wd + 1, 1, darken(m, 0.12));
        if (t % 4 === 2) g.set(x, y, 0xffd8ea);
      }
    }
    // 머리
    g.ellipse(cx, hy, 24, 20, m);
    g.ellipse(cx, hy + 14, 18, 6, m);
    shade(g, m, hy - 14, hy + 16);
    // 흰 점
    for (const [dx, dy] of [
      [-16, -8],
      [-10, -14],
      [12, -12],
      [18, -4],
      [-19, 2],
      [16, 6],
      [-4, -17],
      [6, -16],
    ] as const) {
      g.set(cx + dx, hy + dy, 0xffffff);
      g.set(cx + dx + 1, hy + dy, 0xffe8f2);
    }
    // 왕관
    const cy0 = hy - 22;
    g.rect(cx - 9, cy0 + 2, 19, 4, a);
    for (const dx of [-9, -4, 1, 6, 9]) g.vline(cx + dx, cy0 - 1, cy0 + 2, a);
    g.set(cx + 1, cy0 + 3, 0xd83a3a);
    g.set(cx - 5, cy0 + 3, 0x3ab8e8);
    g.set(cx + 6, cy0 + 3, 0x3ad87a);
    g.hline(cx - 9, cx + 9, cy0 + 5, darken(a, 0.35));
    // 눈썹 + 노란 눈
    const ey = hy - 2;
    for (const sx of [-1, 1]) {
      const ex = cx + sx * 9;
      g.ellipse(ex, ey, 5, 3, p.hurt ? 0xffffff : 0xffd84a);
      g.rect(ex - 1, ey - 1, 3, 3, p.hurt ? 0xffffff : 0xe88a1a);
      g.set(ex, ey, EYE);
      for (let k = 0; k < 7; k++) g.rect(ex - sx * 3 + sx * k - 0, ey - 6 + Math.floor(k / 2), 1, 2, darken(m, 0.6));
    }
    // 입 + 송곳니 (공격하면 크게)
    const my = hy + 9;
    const mw = p.atk ? 8 : 6;
    g.rect(cx - mw, my, mw * 2 + 1, p.atk ? 5 : 3, 0x3a0a1a);
    for (let x = cx - mw + 1; x <= cx + mw - 1; x += 3) {
      g.vline(x, my, my + 1, WHITE);
    }
    g.vline(cx - mw + 1, my, my + 2, WHITE);
    g.vline(cx + mw - 1, my, my + 2, WHITE);
  },
};
