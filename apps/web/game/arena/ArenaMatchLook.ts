import type { ArenaTeam } from "@tomb/protocol";
import { avatarColorSpec } from "../sprites/avatar";

// 12/3 눈싸움 배틀존 「같은 조건」 차림: 경기 중 선수는 꾸미기·칭호·오라·펫·탈것·먹거리·요리 연출을 모두 빼고
// 팀 색 조끼만 입는다. 조끼는 새 그림이 아니라 기존 염색 길(몸 = 망토·천, 포인트 = 목도리·귀 안쪽 등)로 칠한다 →
// 모든 몸 × 4방향 × 모든 프레임에서 윤곽이 원래 몸과 같다 (잘림 없음 — ArenaMatchLook.test가 확인).
// 머리 색은 그 사람이 고른 기본색 그대로 (누가 누군지 알아보게). 특수 색(금빛·반짝이…)은 쓰지 않는다.

export const ARENA_VEST: Readonly<Record<ArenaTeam, { body: string; accent: string; label: number; hex: string }>> = {
  0: { body: "#d8473a", accent: "#f6e7d6", label: 0xff9d8f, hex: "#ff9d8f" },
  1: { body: "#3a77d8", accent: "#e3eefa", label: 0x9cc6ff, hex: "#9cc6ff" },
};

/** 지금 색 표기 → 경기복 색 표기 (기본색 하나 + 몸·포인트 팀 색. 머리 염색·아이템 염색·특수 색은 뺀다) */
export function arenaUniformSpec(spec: string, tm: ArenaTeam): string {
  const base = spec.split("|")[0].slice(0, 7);
  const v = ARENA_VEST[tm];
  return avatarColorSpec(/^#[0-9a-fA-F]{6}$/.test(base) ? base : "#9fb8d8", { body: v.body, accent: v.accent });
}
