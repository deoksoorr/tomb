import { DIR, STATE, type DirId } from "./types";
import type { SeatSlot } from "./world";
import { yachtToArt, type YachtDock } from "./yachtDeck";

// 12/9 요트 갑판 가구 자리 (선박용품점 가구에 앉기·눕기 — 다른 사람에게도 그 자세로 보이게 좌석 체계를 그대로 쓴다).
// 실시간 서버는 갑판 가구 배치를 모른다 (웹 Redis) → 자리 id에 월드 자리·자세·보는 쪽을 넣고, 그 칸에 올라 있는 배 그림 상자 안이면 받는다.
// 한 자리 한 명·거리 판정은 다른 좌석과 같다 (SEAT_SERVER_RADIUS). 화면: game/sea/yacht/yachtFurnUse.
// id = y_f{칸}_{x}_{y}_{자세}{보는 쪽 0..3} — c 의자(sitChair: 소파·벤치·자쿠지) · g 바닥 앉기(sitGround: 빈백·매트) · l 눕기(lie: 선베드) · m 해먹(hammock)
// (바닷가 쉴거리 선베드·해먹 자리와 같은 짜임: kind seat + 자세 state)

const RE = /^y_f(\d{1,2})_(\d{1,4})_(\d{1,4})_([cglm])([0-3])$/;

export type YachtFurnSeatKind = "c" | "g" | "l" | "m";
const STATE_OF = { c: STATE.sitChair, g: STATE.sitGround, l: STATE.lie, m: STATE.hammock } as const;
export const yachtFurnSeatId = (berthN: number, x: number, y: number, k: YachtFurnSeatKind, facing: DirId): string => `y_f${berthN}_${Math.round(x)}_${Math.round(y)}_${k}${facing}`;
export function parseYachtFurnSeatId(id: string): { berth: number; x: number; y: number; k: YachtFurnSeatKind; facing: DirId } | null {
  const m = RE.exec(id);
  if (!m) return null;
  const facing = Number(m[5]) as DirId;
  return { berth: Number(m[1]), x: Number(m[2]), y: Number(m[3]), k: m[4] as YachtFurnSeatKind, facing };
}
export const isYachtFurnSeatId = (id: string) => parseYachtFurnSeatId(id) !== null;

/** 화면용: 자리 id만으로 자리 (배 확인 없이 — 다른 사람 아바타를 그 자리에 고정하고 의자 깊이를 맞출 때). 모르는 id면 null */
export function yachtFurnSeatOfId(id: string): SeatSlot | null {
  const p = parseYachtFurnSeatId(id);
  if (!p) return null;
  return { id, kind: "seat", x: p.x, y: p.y, facing: p.k === "l" || p.k === "m" ? DIR.down : p.facing, state: STATE_OF[p.k], furnitureId: `y_f${p.berth}` };
}

/** 좌석 판정용 (실시간 서버): 그 칸 배 그림 상자 안이면 자리 (아니면 undefined) */
export function yachtFurnSeatSlot(d: YachtDock, id: string): SeatSlot | undefined {
  const p = parseYachtFurnSeatId(id);
  if (!p || p.berth !== d.berth.n) return undefined;
  const a = yachtToArt(d, p.x, p.y);
  if (a.x < 0 || a.y < 0 || a.x >= d.g.w || a.y >= d.g.h) return undefined;
  return { id, kind: "seat", x: p.x, y: p.y, facing: p.k === "l" || p.k === "m" ? DIR.down : p.facing, state: STATE_OF[p.k], furnitureId: `y_f${p.berth}` };
}
