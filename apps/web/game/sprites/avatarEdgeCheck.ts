import { AVATAR_BODIES, ITEMS, type CosmeticSlot } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarFrameGrid } from "./avatar";
import type { Grid } from "./pixel";

// 11/28 꾸미기 잘림 검사 (메모리 「아이템 절대 잘리면 안 된다」 — 1px 여백):
// 모든 머리·목·옷·등·손 꾸미기(상점·좌대·골목·이벤트·한정 전부) × 모든 몸(16) × 앞·옆·뒤(왼쪽은 옆 거울이라 같다) × 시트 28열
// (서기·걷기·뛰기·앉기·점프·매달리기·수영·잠수·그네·손 흔들기·환호·해먹)을 실제 아바타 칸(20×28)에 그려,
// 꾸미기 때문에 바뀐 불투명 픽셀이 칸 둘레 1px에 닿으면 실패.
//  - x 0·19, y 0: 맨몸이 비어 있던 칸이면 무엇이든(외곽선·등급 테 포함) 실패. 맨몸도 칠한 칸(넓은 외형·등급 테·매달리기 가지·그네 줄)은
//    외곽선·테 색이 바뀐 것까지만 몸 그림의 끝으로 보고, 꾸미기 천이 덮였으면 실패.
//  - y 27(바닥 줄): 발바닥 외곽선·그림자 줄이라 몸도 닿는다 → 꾸미기 천(외곽선·등급 테·그림자가 아닌 칠)만 실패.
//  - 수영·잠수 수면선(물빛)은 장면이라 뺀다.
// 테스트 공용 (avatarEdge*.test.ts — 꾸미기가 많아 부위별 파일로 나눠 함께 돈다). 그림은 avatarCore 칸 둘레 지킴(guardItemEdge)이 프레임마다 맞춘다 — 이 테스트는 그 지킴이 모든 꾸미기·몸·동작에 걸리는지 지킨다.

export const COLOR = "#9fb8d8";
/** 기본색(#9fb8d8)의 몸 외곽선 색 (palette line) */
export const LINE = 0x21242c;
const WATER = 0xcfe8f4;
export const VIEWS = ["down", "side", "up"] as const;
export const BODIES = AVATAR_BODIES.map((b) => b.id);

const thin = (v: number) => ((v & 255) === 255 && v >>> 8 === LINE) || (v & 255) === 215 || (v & 255) === 200 || v >>> 8 === 0;

const bareCache = new Map<string, Grid>();
export function bare(body: string, view: (typeof VIEWS)[number], col: number): Grid {
  const k = `${body}|${view}|${col}`;
  let g = bareCache.get(k);
  if (!g) bareCache.set(k, (g = avatarFrameGrid(body, view, col, COLOR, [])));
  return g;
}

/** 둘레 1px에 닿은 꾸미기 칠 (없으면 빈 배열) */
export function edgeTouches(g: Grid, b: Grid): string[] {
  const out: string[] = [];
  for (let y = 0; y < AV_H; y++)
    for (let x = 0; x < AV_W; x++) {
      if (x > 0 && x < AV_W - 1 && y > 0 && y < AV_H - 1) continue;
      const v = g.get(x, y);
      if (!(v & 255) || v === b.get(x, y) || v >>> 8 === WATER) continue;
      const bottom = y === AV_H - 1 && x > 0 && x < AV_W - 1;
      const bodyThere = (b.get(x, y) & 255) > 0;
      if ((bottom || bodyThere) && thin(v)) continue;
      out.push(`${x},${y}`);
    }
  return out;
}

export function itemHits(id: string): string[] {
  const hits: string[] = [];
  for (const body of BODIES)
    for (const view of VIEWS)
      for (let col = 0; col < AV_COLS; col++) {
        const t = edgeTouches(avatarFrameGrid(body, view, col, COLOR, [id]), bare(body, view, col));
        if (t.length) hits.push(`${id} ${body}/${view}/${col}: ${t.slice(0, 4).join(" ")}`);
      }
  return hits;
}

/** 부위별 시트 꾸미기 id 전부 (상점·좌대·골목·이벤트·한정 모두) */
export function sheetItemIds(slots: readonly CosmeticSlot[]): string[] {
  return ITEMS.filter((i) => i.kind === "cosmetic" && !!i.slot && slots.includes(i.slot)).map((i) => i.id);
}

/** 부위 꾸미기 전부 검사 (제목 · 실행 · 점 수) */
export function slotCase(slots: readonly CosmeticSlot[]): { title: string; run: () => string[]; count: number } {
  const ids = sheetItemIds(slots);
  return { title: `${slots.join("·")} 꾸미기 ${ids.length}점 × ${BODIES.length}몸 × 앞·옆·뒤 × ${AV_COLS}열`, run: () => ids.flatMap(itemHits), count: ids.length };
}
