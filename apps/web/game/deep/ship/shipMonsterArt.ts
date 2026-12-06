import type { DsMonsterId } from "@/lib/deep/shipMonsters";
import { darken, Grid, lighten, type Color } from "../../sprites/pixel";

// 12/5 침몰한 회사 유람선 몬스터 그림 8종 (game/rpg/monsterArt가 12프레임 시트로 만든다 — 기본 방향 오른쪽).
// 물에 잠긴 회사 워크숍: 젖은 서류 · 사원증 해파리 · 녹슨 정수기 · 바람 빠진 구명조끼 · 따개비 영업팀장 · 안전요원 · 청소 반장 · 회식 부장

type Pose = { f: number; step: number; atk: number; hurt: boolean };
type Paint = (g: Grid, s: number, m: Color, a: Color, p: Pose) => void;

const EYE = 0x141218;
const WHITE = 0xf2ead3;
const leg = (p: Pose) => (p.step < 0 ? 0 : p.step % 2 === 0 ? 1 : -1);
const bob = (p: Pose) => (p.step < 0 ? p.f : p.step % 2);

function eyes(g: Grid, x: number, y: number, gap: number, p: Pose, c: Color = EYE): void {
  for (const ex of [x, x + gap]) {
    if (p.hurt) g.hline(ex - 1, ex + 1, y, c);
    else {
      g.set(ex, y, c);
      g.set(ex, y + 1, c);
      if (p.atk) g.set(ex + (ex === x ? 1 : -1), y - 1, c);
    }
  }
}

function shade(g: Grid, c: Color, top: number, bottom: number): void {
  const hi = Grid.rgba(c);
  const lt = lighten(c, 0.22);
  const dk = darken(c, 0.22);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== hi) continue;
      if (y <= top && g.get(x, y - 2) === 0) g.set(x, y, lt);
      else if (y >= bottom && (g.get(x, y + 1) === 0 || g.get(x, y + 2) === 0)) g.set(x, y, dk);
    }
}

/** 유령 꼬리 (아래가 물결처럼 흔들린다) */
function wisp(g: Grid, x0: number, x1: number, y: number, c: Color, p: Pose): void {
  for (let x = x0; x <= x1; x++) {
    const k = ((x - x0 + (p.step < 0 ? p.f : p.step)) % 4) < 2 ? 1 : 0;
    g.vline(x, y, y + 1 + k, c);
  }
}

export const DS_PAINT: Record<DsMonsterId, Paint> = {
  // 물 먹은 서류 유령: 겹친 서류 몸, 번진 잉크 줄, 물방울
  ds_paper_ghost(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    g.ellipse(cx, 5 - b, 5, 4, m);
    g.rect(cx - 5, 5 - b, 11, 6, m);
    wisp(g, cx - 5, cx + 5, 11 - b, m, p);
    // 뒤에 겹친 서류 한 장 (조금 어둡게)
    g.rect(cx - 6, 3 - b, 2, 6, darken(m, 0.18));
    shade(g, m, 4 - b, 10 - b);
    // 번진 잉크 줄
    for (let y = 6; y < 11; y += 2) g.hline(cx - 3, cx + (y % 4 ? 3 : 1), y - b, lighten(a, 0.2));
    g.set(cx + 2, 11 - b, a);
    g.set(cx + 2, 12 - b, lighten(a, 0.3));
    eyes(g, cx - 2, 4 - b, 4, p);
    if (p.atk) g.rect(cx - 1, 7 - b, 3, 1, EYE);
    // 떨어지는 물방울
    if (!p.hurt) g.set(cx - 4, 13 - ((p.f + Math.max(0, p.step)) % 2), 0x8ac8f0);
  },
  // 사원증 유령: 서류 유령 그대로 + 목에 건 파란 줄 사원증 + 금 열쇠
  ds_idcard_ghost(g, s, m, a, p) {
    DS_PAINT.ds_paper_ghost(g, s, m, a, p);
    const b = bob(p);
    const cx = Math.floor(s / 2);
    g.set(cx - 2, 7 - b, 0x2a5ab0);
    g.set(cx + 2, 7 - b, 0x2a5ab0);
    g.rect(cx - 2, 8 - b, 4, 3, WHITE);
    g.set(cx - 1, 9 - b, 0x2a5ab0);
    g.set(cx + 4, 9 - b, 0xe8c050);
    g.set(cx + 5, 9 - b, 0xe8c050);
    g.set(cx + 5, 10 - b, 0xe8c050);
  },
  // 해파리 인턴: 분홍 갓 + 흔들리는 촉수 + 목에 건 사원증
  ds_jelly_intern(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    g.ellipse(cx, 4 - b, 5, 4, m);
    g.rect(cx - 5, 4 - b, 11, 2, m);
    shade(g, m, 2 - b, 5 - b);
    for (let i = 0; i < 4; i++) {
      const x = cx - 4 + i * 3;
      const sway = ((i + (p.step < 0 ? p.f : p.step)) % 2) * (i % 2 ? 1 : -1);
      g.vline(x + sway, 6 - b, 10 - b + (i % 2), lighten(m, 0.25));
      g.set(x, 11 - b + (i % 2), a);
    }
    // 반짝이는 점
    g.set(cx - 2, 2 - b, 0xffffff);
    eyes(g, cx - 2, 4 - b, 3, p);
    // 사원증 (파란 줄 + 흰 카드)
    g.set(cx - 1, 6 - b, 0x3a6ab0);
    g.set(cx + 1, 6 - b, 0x3a6ab0);
    g.rect(cx - 1, 7 - b, 3, 3, WHITE);
    g.set(cx, 8 - b, 0x3a6ab0);
  },
  // 녹슨 정수기 골렘: 위에 파란 물통, 흰 몸통 녹, 빨강·파랑 꼭지, 짧은 다리
  ds_cooler_golem(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const tilt = p.atk === 2 ? 1 : 0;
    // 물통
    g.ellipse(cx + tilt, 3, 3, 2, lighten(a, 0.2));
    g.rect(cx - 3 + tilt, 3, 7, 4, a);
    g.set(cx - 1 + tilt, 4, lighten(a, 0.5));
    g.set(cx - 1 + tilt, 5, lighten(a, 0.4));
    g.rect(cx - 1, 7, 3, 1, darken(a, 0.3));
    // 몸통
    g.rect(cx - 5, 8, 11, 7, m);
    shade(g, m, 9, 14);
    // 녹 얼룩
    for (const [x, y] of [[-4, 9], [3, 12], [-2, 13], [4, 9]] as const) g.set(cx + x, y, 0x9a5a2a);
    g.set(cx - 3, 10, 0xb86a30);
    // 꼭지 (빨강·파랑)
    g.rect(cx - 2, 10, 1, 2, 0xd83a3a);
    g.rect(cx + 2, 10, 1, 2, 0x3a8ad8);
    // 화난 눈 (몸통 위쪽 띠)
    eyes(g, cx - 3, 8, 6, p);
    // 다리
    const l = leg(p);
    g.rect(cx - 4 + l, 15, 3, 2, darken(m, 0.35));
    g.rect(cx + 2 - l, 15, 3, 2, darken(m, 0.35));
    if (p.atk) g.set(cx + 6, 11, 0x8ac8f0);
  },
  // 구멍 난 구명조끼 유령: 주황 조끼 + 흰 줄 + 구멍 + 호루라기, 아래는 유령 꼬리
  ds_vest_ghost(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    // 머리 (창백한 유령)
    g.ellipse(cx, 3 - b, 3, 3, 0xdfe8ee);
    eyes(g, cx - 1, 3 - b, 3, p);
    // 조끼
    g.rect(cx - 5, 6 - b, 11, 6, m);
    g.rect(cx - 1, 6 - b, 2, 6, darken(m, 0.3));
    shade(g, m, 7 - b, 11 - b);
    g.hline(cx - 5, cx + 5, 8 - b, a);
    g.hline(cx - 5, cx + 5, 10 - b, a);
    // 바람 빠진 구멍
    g.set(cx + 3, 7 - b, EYE);
    g.set(cx - 3, 11 - b, EYE);
    wisp(g, cx - 4, cx + 4, 12 - b, 0xdfe8ee, p);
    // 호루라기 (공격하면 입에)
    if (p.atk) g.rect(cx + 2, 4 - b, 2, 1, 0xe8c050);
    else g.set(cx + 4, 6 - b, 0xe8c050);
  },
  // 따개비 영업팀장: 회색 양복에 따개비, 파란 넥타이, 실적 그래프 판
  ds_barnacle_lead(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const f = p.f;
    // 머리 (창백한 피부, 따개비 머리)
    g.ellipse(cx, 4 - f, 4, 4, 0xc8c0b0);
    for (const [x, y] of [[-3, 1], [0, 0], [2, 1], [-1, 2]] as const) g.set(cx + x, y - f, WHITE);
    eyes(g, cx - 2, 4 - f, 3, p);
    // 양복 몸통
    g.rect(cx - 5, 8 - f, 10, 6, m);
    shade(g, m, 9 - f, 13 - f);
    g.rect(cx - 1, 8 - f, 2, 4, WHITE);
    g.vline(cx, 9 - f, 12 - f, a);
    // 따개비 (흰 원뿔 점)
    for (const [x, y] of [[-4, 9], [3, 10], [-3, 12], [4, 12], [2, 13]] as const) {
      g.set(cx + x, y - f, WHITE);
      g.set(cx + x, y + 1 - f, darken(WHITE, 0.3));
    }
    // 실적표 (오른손 — 공격하면 내민다)
    const px = p.atk === 2 ? cx + 6 : cx + 5;
    g.rect(px, 8 - f, 4, 5, WHITE);
    g.set(px + 1, 11 - f, 0xd83a3a);
    g.set(px + 2, 10 - f, 0xd83a3a);
    g.set(px + 3, 9 - f, 0xd83a3a);
    const l = leg(p);
    g.rect(cx - 4 + l, 14, 3, 2, darken(m, 0.4));
    g.rect(cx + 1 - l, 14, 3, 2, darken(m, 0.4));
  },
  // 안전요원 유령 (1층 보스): 빨간 십자 흰 안전모, 주황 조끼, 팔에 구명튜브, 호루라기
  ds_lifeguard(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    // 유령 몸
    g.ellipse(cx, 11 - b, 9, 9, m);
    g.rect(cx - 9, 11 - b, 19, 10, m);
    wisp(g, cx - 9, cx + 9, 21 - b, m, p);
    shade(g, m, 6 - b, 19 - b);
    // 안전모 (흰 반원 + 빨간 십자 + 챙)
    g.ellipse(cx, 4 - b, 7, 4, WHITE);
    g.rect(cx - 7, 4 - b, 15, 2, WHITE);
    g.hline(cx - 9, cx + 9, 6 - b, darken(WHITE, 0.2));
    g.rect(cx - 1, 1 - b, 3, 5, a);
    g.rect(cx - 3, 2 - b, 7, 2, a);
    // 얼굴
    eyes(g, cx - 3, 10 - b, 6, p);
    if (p.atk) {
      // 호루라기 부는 입
      g.rect(cx, 13 - b, 4, 2, 0xe8c050);
      g.set(cx + 4, 13 - b, 0xffffff);
    } else g.hline(cx - 1, cx + 1, 14 - b, darken(m, 0.5));
    // 주황 조끼
    g.rect(cx - 8, 16 - b, 17, 6, 0xf07a3a);
    g.hline(cx - 8, cx + 8, 18 - b, WHITE);
    g.vline(cx, 16 - b, 21 - b, darken(0xf07a3a, 0.3));
    // 팔에 구명튜브 (왼쪽, 빨강·흰 줄무늬)
    const tx = cx - 11;
    const ty = 16 - b + (p.atk === 2 ? -4 : 0);
    for (let yy = -4; yy <= 4; yy++)
      for (let xx = -4; xx <= 4; xx++) {
        const d = Math.hypot(xx, yy);
        if (d <= 4.3 && d >= 2.2) g.set(tx + xx, ty + yy, (Math.atan2(yy, xx) * 2 / Math.PI + 4) % 2 < 1 ? a : WHITE);
      }
  },
  // 청소 반장 (2층 보스): 초록 두건, 파란 작업복, 큰 밀걸레, 양동이
  ds_janitor(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const f = p.f;
    // 양동이 (발치 왼쪽)
    g.rect(cx - 13, s - 8, 7, 6, 0x8a9098);
    g.hline(cx - 13, cx - 7, s - 8, lighten(0x8a9098, 0.3));
    g.rect(cx - 12, s - 7, 5, 1, 0x4a8ac8);
    // 몸 (작업복)
    g.rect(cx - 7, 12 - f, 14, 12, m);
    shade(g, m, 13 - f, 22 - f);
    g.rect(cx - 3, 14 - f, 6, 4, lighten(m, 0.15));
    g.set(cx - 2, 15 - f, WHITE);
    // 머리 + 초록 두건 (뒤로 묶은 끝)
    g.ellipse(cx, 7 - f, 6, 6, 0xe8c8a0);
    g.ellipse(cx, 4 - f, 6, 3, a);
    g.rect(cx - 6, 4 - f, 12, 2, a);
    g.rect(cx - 9, 5 - f, 3, 2, darken(a, 0.2));
    eyes(g, cx - 3, 7 - f, 5, p);
    // 화난 눈썹
    g.hline(cx - 4, cx - 2, 5 - f, EYE);
    g.hline(cx + 1, cx + 3, 5 - f, EYE);
    g.hline(cx - 1, cx + 1, 11 - f, darken(0xe8c8a0, 0.4));
    // 다리
    const l = leg(p);
    g.rect(cx - 6 + l, 24, 4, s - 26, darken(m, 0.3));
    g.rect(cx + 2 - l, 24, 4, s - 26, darken(m, 0.3));
    // 밀걸레: 손잡이 + 걸레 (공격하면 위로 치켜든다)
    const up = p.atk === 1 ? -6 : p.atk === 2 ? 4 : 0;
    for (let i = 0; i < 16; i++) g.set(cx + 8 + Math.floor(i / 4), 4 + i + up, 0xa8844a);
    const my = 20 + up;
    g.rect(cx + 10, my, 7, 5, 0xc8ccd0);
    for (let x = cx + 10; x < cx + 17; x += 2) g.vline(x, my + 5, my + 7, 0xa8acb0);
    g.set(cx + 12, my + 8, 0x8ac8f0);
  },
  // 선상 회식 부장 (3층 보스): 빨개진 얼굴, 넥타이 머리띠, 남색 양복, 빨간 넥타이, 소주잔 든 손
  ds_bujang(g, s, m, a, p) {
    const cx = Math.floor(s / 2);
    const f = p.f;
    const skin = 0xd8503a;
    // 몸통 (양복)
    g.rect(cx - 10, 17 - f, 20, 14, m);
    shade(g, m, 18 - f, 29 - f);
    // 셔츠 + 빨간 넥타이
    g.rect(cx - 3, 17 - f, 6, 9, WHITE);
    g.rect(cx - 1, 18 - f, 2, 8, a);
    g.set(cx, 26 - f, a);
    // 금 벨트
    g.hline(cx - 10, cx + 9, 29 - f, 0xe8c050);
    // 머리 (빨간 얼굴)
    g.ellipse(cx, 10 - f, 8, 8, skin);
    shade(g, skin, 5 - f, 16 - f);
    // 넥타이 머리띠 (빨강 + 흰 매듭이 휘날림)
    g.rect(cx - 8, 5 - f, 16, 2, a);
    g.rect(cx + 7, 4 - f, 3, 2, WHITE);
    g.set(cx + 10, 3 - f + (p.step < 0 ? 0 : p.step % 2), WHITE);
    g.set(cx + 11, 2 - f, WHITE);
    // 화난 눈썹 + 눈 + 벌린 입
    g.hline(cx - 6, cx - 2, 8 - f, EYE);
    g.hline(cx + 2, cx + 6, 8 - f, EYE);
    if (p.hurt) {
      g.hline(cx - 5, cx - 3, 10 - f, EYE);
      g.hline(cx + 3, cx + 5, 10 - f, EYE);
    } else {
      g.rect(cx - 5, 9 - f, 3, 2, 0xffe070);
      g.rect(cx + 3, 9 - f, 3, 2, 0xffe070);
      g.set(cx - 4, 10 - f, EYE);
      g.set(cx + 4, 10 - f, EYE);
    }
    g.rect(cx - 3, 13 - f, 6, p.atk ? 4 : 2, 0x5a1a1a);
    g.hline(cx - 3, cx + 2, 13 - f, WHITE);
    // 빨간 볼
    g.set(cx - 6, 12 - f, 0xff8a8a);
    g.set(cx + 6, 12 - f, 0xff8a8a);
    // 오른팔: 소주잔 (공격하면 치켜든다)
    const ay = p.atk === 2 ? 4 : p.atk === 1 ? 10 : 18;
    g.rect(cx + 10, ay - f, 4, 10, m);
    g.rect(cx + 10, ay - 2 - f, 4, 3, skin);
    g.rect(cx + 10, ay - 6 - f, 4, 4, 0xe8f0f0);
    g.rect(cx + 11, ay - 5 - f, 2, 2, 0x9adcb0);
    // 왼팔
    g.rect(cx - 14, 18 - f, 4, 9, m);
    g.rect(cx - 14, 27 - f, 4, 2, skin);
    // 다리
    const l = leg(p);
    g.rect(cx - 7 + l, 31, 5, s - 32, darken(m, 0.3));
    g.rect(cx + 2 - l, 31, 5, s - 32, darken(m, 0.3));
  },
};
