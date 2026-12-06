import type { DtMonsterId } from "@/lib/deep/trenchMonsters";
import { darken, Grid, lighten, type Color } from "../../sprites/pixel";

// 12/5 해구의 결재권자 몬스터 그림 (game/rpg/monsterArt가 12프레임 시트로 만든다 — 기본 방향 오른쪽).
//  - 결재 대기 서류 유령: 흰 서류 유령 + 노란 「대기」 딱지 + 빨간 반려 도장 자국
//  - 야근 연장 결재서: 둥둥 뜬 결재 서류철 (빨간 「야근」 띠 · 결재 칸)
//  - 결재권자 자리: 보이지 않는다 (몸은 TrenchArena가 크게 그린다) — 시트만 있으면 된다

type Pose = { f: number; step: number; atk: number; hurt: boolean };
type Paint = (g: Grid, s: number, m: Color, a: Color, p: Pose) => void;

const EYE = 0x141218;
const bob = (p: Pose) => (p.step < 0 ? p.f : p.step % 2);

export const DT_PAINT: Record<DtMonsterId, Paint> = {
  ds_kyul(g, s, m) {
    // 보이지 않는 자리 (그림이 필요할 때를 위해 작은 점 하나)
    g.set(Math.floor(s / 2), s - 2, m, 0);
  },
  ds_wait_ghost(g, s, m, a, p) {
    const b = bob(p);
    const cx = Math.floor(s / 2);
    // 서류 몸 (위가 둥근 종이) + 흔들리는 꼬리
    g.ellipse(cx, 4 - b, 5, 3, m);
    g.rect(cx - 5, 4 - b, 11, 7, m);
    for (let x = cx - 5; x <= cx + 5; x++) {
      const k = ((x - cx + 5 + (p.step < 0 ? p.f : p.step)) % 4) < 2 ? 1 : 0;
      g.vline(x, 11 - b, 11 - b + k, m);
    }
    // 접힌 모서리 · 그림자
    g.set(cx + 5, 4 - b, darken(m, 0.25));
    g.set(cx + 4, 4 - b, darken(m, 0.15));
    g.vline(cx - 5, 5 - b, 11 - b, darken(m, 0.12));
    // 글줄
    for (let y = 7; y <= 9; y += 2) g.hline(cx - 3, cx + 2, y - b, lighten(0x8a8a9a, 0));
    // 노란 「대기」 딱지
    g.rect(cx - 5, 1 - b, 4, 3, 0xf0c838);
    g.set(cx - 4, 2 - b, 0xb08a18);
    // 빨간 반려 도장 자국
    g.set(cx + 2, 9 - b, a);
    g.set(cx + 3, 9 - b, a);
    g.set(cx + 2, 10 - b, a);
    g.set(cx + 3, 10 - b, lighten(a, 0.2));
    // 눈 (화나면 찡그림)
    for (const ex of [cx - 2, cx + 1]) {
      if (p.hurt) g.hline(ex - 1, ex, 5 - b, EYE);
      else {
        g.set(ex, 5 - b, EYE);
        g.set(ex, 6 - b, EYE);
      }
    }
    if (p.atk) g.hline(cx - 1, cx + 1, 8 - b, EYE);
    g.outline(darken(m, 0.55));
  },
  ds_ot_paper(g, s, m, a, p) {
    const b = p.f % 2;
    const cx = Math.floor(s / 2);
    // 서류철 (두꺼운 판) + 종이
    g.rect(cx - 7, 2 - b, 15, 16, 0x3a5a9a);
    g.rect(cx - 6, 3 - b, 13, 14, m);
    // 빨간 「야근」 띠
    g.rect(cx - 6, 4 - b, 13, 3, a);
    g.hline(cx - 4, cx + 4, 5 - b, lighten(a, 0.45));
    // 결재 칸 셋 (담당 · 팀장 · 결재)
    for (let i = 0; i < 3; i++) {
      g.rect(cx - 6 + i * 4 + 1, 9 - b, 3, 3, 0xd0c8b0);
      g.set(cx - 6 + i * 4 + 2, 10 - b, i === 2 ? a : 0x8a8a9a);
    }
    for (let y = 13; y <= 15; y += 2) g.hline(cx - 4, cx + 4, y - b, 0x8a8a9a);
    // 집게
    g.rect(cx - 2, 1 - b, 5, 2, 0xc8c8d0);
    if (p.hurt) g.recolor((x, y) => (x + y) % 3 === 0 && g.get(x, y) !== 0, 0xffffff);
    g.outline(0x141218);
  },
};
