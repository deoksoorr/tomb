import { DEPTH } from "../config";
import { CHAR_PROP } from "./charTint";

// 12/13 운영자 「오라 입고 건물 뒤로 가니까 오라가 건물 앞으로 나오는데?」
//  오라·후광의 빛 층(가산)은 밤 어둠 위(DEPTH.lights 언저리)에 그려야 밤에도 밝게 보인다 — 그래서 y 정렬을 안 타고 건물·나무 위로 나왔다.
//  고침: 빛 한 장이 「그 사람보다 앞(depth 큼)에 있는 맵 물체(건물·나무·가로등·부스 …)」의 그림 상자와 겹치면 그 장만 몸 바로 앞 깊이로 내린다
//  (물체가 가린다. 안 겹치면 예전처럼 어둠 위라 밤 빛은 그대로).
//  물체 목록은 장면 그림 목록에서 한 번 모아 칸(격자)에 나눠 두고, 그림 수가 바뀌면 2초에 한 번까지만 다시 모은다 — 프레임마다 도는 건 칸 몇 개 조회뿐.

/** 격자 칸 크기 (월드 px) */
const CELL = 64;
/** 다시 모으는 최소 간격 (ms) */
const REBUILD_MS = 2000;
/** 이보다 낮은 물체(풀·돌·바닥 장식)는 빛을 가릴 만큼 크지 않다 */
const MIN_H = 12;
/** 화면을 덮는 판(물·하늘 따위)은 물체로 보지 않는다 */
const MAX_SIDE = 420;

export type OccRect = { x0: number; y0: number; x1: number; y1: number };

/** 가리개 후보: 그림 하나 (모을 때의 자리 — 움직였으면 다시 모을 때까지 안 친다) */
type Obj = {
  depth: number;
  x: number;
  y: number;
  visible: boolean;
  active?: boolean;
  alpha: number;
  blendMode: number | string;
  scrollFactorX: number;
  displayWidth: number;
  displayHeight: number;
  originX: number;
  originY: number;
  frame?: unknown;
  [CHAR_PROP]?: boolean;
};
type Item = OccRect & { o: Obj; d: number; ox: number; oy: number };

/** 맵 물체로 칠 그림인가 (y 정렬 구간·보통 섞기·캐릭터 그림 아님·크기) */
export function isOccluder(o: Partial<Obj>): o is Obj {
  if (typeof o.depth !== "number" || o.depth < 0 || o.depth > DEPTH.worldMax) return false;
  // 텍스처가 지워져 frame이 빈 그림은 displayWidth를 읽으면 Phaser가 던진다 (캠핑장 밤에 있다) — 그림 없는 것(Graphics 등)도 뺀다
  if (!o.frame) return false;
  if (typeof o.displayWidth !== "number" || typeof o.displayHeight !== "number") return false;
  if (o[CHAR_PROP]) return false;
  if (o.blendMode !== 0 && o.blendMode !== "NORMAL") return false;
  if ((o.scrollFactorX ?? 1) !== 1) return false;
  const w = Math.abs(o.displayWidth);
  const h = Math.abs(o.displayHeight);
  return h >= MIN_H && w >= 3 && w <= MAX_SIDE && h <= MAX_SIDE;
}

const key = (cx: number, cy: number) => cy * 8192 + cx;

export class OccluderIndex {
  private grid = new Map<number, Item[]>();
  private builtLen = -1;
  private builtAt = -Infinity;

  /** 그림 목록에서 다시 모은다 (len = 목록 길이, now = 지금 ms). 바뀐 게 없거나 너무 이르면 그대로 */
  refresh(list: readonly unknown[], now: number): void {
    if (list.length === this.builtLen) return;
    if (this.builtLen >= 0 && now - this.builtAt < REBUILD_MS) return;
    this.builtLen = list.length;
    this.builtAt = now;
    this.grid.clear();
    for (const raw of list) {
      const o = raw as Partial<Obj>;
      if (!isOccluder(o)) continue;
      const w = Math.abs(o.displayWidth);
      const h = Math.abs(o.displayHeight);
      const x0 = o.x - o.originX * w;
      const y0 = o.y - o.originY * h;
      const it: Item = { o, d: o.depth, ox: o.x, oy: o.y, x0, y0, x1: x0 + w, y1: y0 + h };
      for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(it.y1 / CELL); cy++)
        for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(it.x1 / CELL); cx++) {
          const k = key(cx, cy);
          let cell = this.grid.get(k);
          if (!cell) this.grid.set(k, (cell = []));
          cell.push(it);
        }
    }
  }

  /** depth보다 앞(위에 그려지는)에 있고 r과 겹치는, 지금 보이는 물체가 있나 */
  covers(depth: number, r: OccRect): boolean {
    for (let cy = Math.floor(r.y0 / CELL); cy <= Math.floor(r.y1 / CELL); cy++)
      for (let cx = Math.floor(r.x0 / CELL); cx <= Math.floor(r.x1 / CELL); cx++) {
        const cell = this.grid.get(key(cx, cy));
        if (!cell) continue;
        for (const it of cell) {
          if (it.d <= depth || it.x1 <= r.x0 || it.x0 >= r.x1 || it.y1 <= r.y0 || it.y0 >= r.y1) continue;
          const o = it.o;
          // 숨은 것·흐린 것·옮겨진 것(배·탈것 — 다시 모을 때 새 자리로)·깊이가 바뀐 것은 안 친다
          if (!o.visible || o.active === false || o.alpha < 0.35 || o.x !== it.ox || o.y !== it.oy || o.depth !== it.d) continue;
          return true;
        }
      }
    return false;
  }
}

type SceneLike = { children: { list: readonly unknown[] }; time?: { now: number } };
const byScene = new WeakMap<object, OccluderIndex>();

/** 장면의 가리개 목록 (처음 쓸 때 만들고, 프레임마다 불러도 싸다) */
export function occluders(scene: SceneLike): OccluderIndex {
  let idx = byScene.get(scene);
  if (!idx) byScene.set(scene, (idx = new OccluderIndex()));
  idx.refresh(scene.children.list, scene.time?.now ?? performance.now());
  return idx;
}

/**
 * 빛 한 장의 깊이: 그 사람(body = 몸 depth) 앞 물체에 겹치면 몸 바로 앞(body + 0.3 — 물체가 가린다), 아니면 overlay(밤 어둠 위).
 * r = 빛 그림 상자 (월드 px)
 */
export function glowDepth(idx: OccluderIndex, body: number, r: OccRect, overlay: number): number {
  const d = body + 0.3;
  return idx.covers(d, r) ? d : overlay;
}

/** 이미지 하나의 상자 (회전은 무시 — 빛은 둥글다) */
export function imgRect(img: { x: number; y: number; displayWidth: number; displayHeight: number; originX: number; originY: number }, out: OccRect): OccRect {
  const w = Math.abs(img.displayWidth);
  const h = Math.abs(img.displayHeight);
  out.x0 = img.x - img.originX * w;
  out.y0 = img.y - img.originY * h;
  out.x1 = out.x0 + w;
  out.y1 = out.y0 + h;
  return out;
}
