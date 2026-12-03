import { ARENA_WALL_HITS, arenaSkin, type ArenaSkin } from "@tomb/protocol";
import { ARENA_ART_SNOW } from "./arenaArtSnow";

// 12/3 눈싸움장 그림 데이터 모양 (판마다 하나 — scripts/arena-art/art_<skin>.py → pack.py가 arenaArt<Skin>.ts를 만든다).
// 그림 파일: public/game/arena/<skin>/atlas.png + atlas.json (작은 그림 전부 한 장) · ground.png (바닥 한 장).
// 좌표는 마을 월드 px. 원점(ox, oy)·깊이(depth)는 시안 그대로 — 판이 바뀌어도 충돌·자리는 protocol arena.ts 한 곳이다.

/** 그림 하나 (f = 아틀라스 프레임 이름) */
export type ArenaSprite = { f: string; x: number; y: number; ox: number; oy: number; depth: number };
export type ArenaArt = {
  skin: ArenaSkin;
  /** 그림 파일 내용 해시 (캐시 깨기) */
  ver: string;
  ground: { x: number; y: number; w: number; h: number };
  fence: ArenaSprite[];
  lamps: ArenaSprite[];
  bunting: ArenaSprite[];
  arch: ArenaSprite;
  board: ArenaSprite;
  /** 진지: 깃발·굽은 둔덕·탄약 상자·현수막 */
  bases: ArenaSprite[];
  /** 눈벽 6개 (protocol ARENA_WALLS 순서). states = [멀쩡, 금 1단계, 금 2단계, 무너짐] */
  walls: (ArenaSprite & { states: string[]; foot: number[] })[];
  /** 눈 더미 5개 (protocol ARENA_PILES 순서) */
  piles: (ArenaSprite & { foot: number[] })[];
  /** 밤 어둠 구멍 [x, y, 반지름, 세기] */
  holes: number[][];
  /** 밤에만 켜는 가산 빛 [x, y, 가로 배율, 세로 배율, 세기] (fx-glow) */
  glows: number[][];
};

const ARTS: Readonly<Record<ArenaSkin, ArenaArt>> = { snow: ARENA_ART_SNOW };

/** 맵 판(concept)에 맞는 경기장 그림 */
export function arenaArtFor(concept: string): ArenaArt {
  return ARTS[arenaSkin(concept)];
}

/** 그림 파일 텍스처 키·주소 (판마다 따로 — 판이 바뀌면 새로 받는다) */
export function arenaTex(art: ArenaArt): { atlas: string; ground: string; atlasPng: string; atlasJson: string; groundPng: string } {
  const base = `/game/arena/${art.skin}`;
  return {
    atlas: `arena-${art.skin}`,
    ground: `arena-${art.skin}-ground`,
    atlasPng: `${base}/atlas.png?v=${art.ver}`,
    atlasJson: `${base}/atlas.json?v=${art.ver}`,
    groundPng: `${base}/ground.png?v=${art.ver}`,
  };
}

/**
 * 눈벽 남은 맞기 횟수(3..0) → 그림 단계 (0 멀쩡 · 1 금 · 2 금 많이 · 3 무너짐).
 * 3번 맞으면 무너진다 (ARENA_WALL_HITS) — 1번 맞으면 금, 2번 맞으면 금이 더 간다
 */
export function wallStage(hits: number): 0 | 1 | 2 | 3 {
  if (!(hits > 0)) return 3;
  const lost = ARENA_WALL_HITS - hits;
  return lost <= 0 ? 0 : lost === 1 ? 1 : 2;
}
