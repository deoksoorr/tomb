import * as Phaser from "phaser";
import { DIR, yachtFurnSeatId, type DirId, type Seat, type SeaRestSeat, type YachtFurnSeatKind, STATE } from "@tomb/protocol";
import type { YachtGear } from "@/lib/yacht/gear";
import type { DeckPlaced } from "@/lib/yacht/types";
import { Grid } from "../../sprites/pixel";
import { dirFacing, type DressFurn, type Dressed } from "./yachtDress";

// 12/9 마리나 정박 요트에 선박용품을 얹는다 (Phaser — game/sea/marina/SeaMarina placeBoat가 부른다).
// 무늬(hull 위·front 위) · 깃발·만선기 줄(rig 위) · 이름판 + 배 이름(front 위) · 갑판 가구(사람과 같은 발 y 정렬).
// 서쪽 칸(flip)은 배를 실제로 180° 돌린 그림(L틀 — yachtArt west · dressYacht west)을 좌우 뒤집어 놓는다 — 가구·깃발·무늬는 setFlipX, 이름판 글자는 뒤집지 않는다.
// 가구 상호작용 자리(spots): 앉기·눕기는 좌석 체계(protocol yachtFurnSeat — 남에게도 그 자세로 보인다), 켜기·종 치기 같은 건 내 화면 연출.

export type DressPlace = { ox: number; oy: number; flip: boolean };
export type DressDepth = { hull: number; rig: number; front: number };

/** 가구 하나의 E 자리 (월드) */
export type FurnSpot = {
  /** 상호작용 id (yfu:…) */
  id: string;
  u: string;
  itemId: string;
  x: number;
  y: number;
  label: string;
  /** 닿는 거리 (윗층 가구는 그 높이만큼 더 — 사람은 아래 갑판에 서서 닿는다) */
  r: number;
  /** 앉기(의자) */
  seat?: Seat;
  /** 눕기·해먹·바닥 앉기 (바닷가 쉴거리 자리와 같은 길) */
  rest?: SeaRestSeat;
  /** 서서 쓰기 (켜기·종 치기…) */
  use?: string;
};

const FACE_DIR: Record<string, DirId> = { down: DIR.down, left: DIR.left, right: DIR.right, up: DIR.up };

/** 가구별 E: 자세(k)와 자리 수, 또는 서서 쓰기 */
const SEAT_OF: Record<string, { k: YachtFurnSeatKind; n: 1 | 2; label: string }> = {
  yf_sofa: { k: "c", n: 2, label: "앉기" },
  yf_bench: { k: "c", n: 2, label: "앉기" },
  yf_jacuzzi: { k: "c", n: 2, label: "들어가 앉기" },
  yf_beanbag: { k: "g", n: 1, label: "앉기" },
  yf_mat: { k: "g", n: 2, label: "앉기" },
  yf_sunbed: { k: "l", n: 1, label: "눕기" },
  yf_hammock: { k: "m", n: 1, label: "눕기" },
};
const USE_OF: Record<string, string> = {
  yf_bar: "칵테일 들기",
  // 12/10 E → 요리 창 (요리하는 곳 「선상 그릴」)
  yf_grill: "요리하기",
  yf_lightpole: "켜기",
  yf_cooler: "음료 꺼내기",
  yf_telescope: "멀리 보기",
  yf_bell: "종 치기",
  yf_globe: "돌리기",
  yf_tiki: "켜기",
  yf_phono: "음악 켜기",
};
/** 켜고 끄는 가구 → 켠 그림 변형 (yachtShopFurniture v) */
export const FURN_TOGGLE_V: Record<string, string> = { yf_grill: "on", yf_lightpole: "on", yf_tiki: "on", yf_phono: "on", yf_jacuzzi: "open" };
/** 서서 쓰기 한마디 (내 화면 안내) */
export const FURN_USE_LINE: Record<string, string> = {
  yf_bar: "레몬 칵테일을 한 잔 들었어요.",
  yf_grill: "치익— 그릴에서 연기가 올라요.",
  yf_lightpole: "전구 줄을 켰어요.",
  yf_cooler: "시원한 병 음료를 하나 꺼냈어요.",
  yf_telescope: "망원경으로 먼바다를 봐요. 수평선 너머에 물새 떼가 보여요.",
  yf_bell: "땡— 종소리가 배 위에 울려요.",
  yf_globe: "지구본이 빙글 돌아요.",
  yf_tiki: "티키 횃불에 불을 붙였어요.",
  yf_phono: "축음기에서 잔잔한 노래가 흘러요.",
};

const flipFace = (f: string, flip: boolean) => (flip && (f === "left" || f === "right") ? (f === "left" ? "right" : "left") : f);

/** 가구 E 자리들 (그림 좌표 → 월드) */
export function furnSpots(berth: number, d: Dressed, place: DressPlace): FurnSpot[] {
  const out: FurnSpot[] = [];
  const W = (ax: number, ay: number) => ({ x: place.flip ? place.ox + (d.art.w - 1 - ax) : place.ox + ax, y: place.oy + ay });
  for (const f of d.furn) {
    const s = SEAT_OF[f.row.id];
    const face = flipFace(dirFacing(f.dir), place.flip);
    const dir = FACE_DIR[face];
    if (s) {
      // 2인 자리는 긴 쪽으로 ±5 (옆으로 돌린 2칸 가구는 세로로)
      const side = f.box.h > f.box.w;
      const offs = s.n === 2 ? [-5, 5] : [0];
      offs.forEach((o, i) => {
        // 앉은 사람 자리 y (깊이 = y + 1): 앞 보기는 가구 발 줄 앞, 뒤 보기는 등받이 뒤 — furnDepths와 짝
        const dy = s.k === "c" ? (face === "down" ? 1 : face === "up" ? -3 : 0) : s.k === "l" ? -2 : s.k === "m" ? -1 : 1;
        const a = W(side ? f.fx : f.fx + o, (side ? f.fy - 6 + (o > 0 ? 5 : 0) : f.fy) + dy);
        const seatId = yachtFurnSeatId(berth, a.x, a.y, s.k, dir);
        const base = { id: `yfu:${seatId}`, u: f.u, itemId: f.row.id, x: a.x, y: a.y, r: 9 + f.lift, label: `${f.row.name} ${s.label}` };
        if (s.k === "c") out.push({ ...base, seat: { id: seatId, furnitureId: `y_f${berth}_${f.u}`, x: a.x, y: a.y, facing: dir } });
        else
          out.push({
            ...base,
            rest: { id: seatId, group: `y_f${berth}_${f.u}`, kind: s.k === "l" ? "lounger" : s.k === "m" ? "hammock" : "mat", x: a.x, y: a.y, facing: s.k === "g" ? dir : DIR.down, state: s.k === "l" ? STATE.lie : s.k === "m" ? STATE.hammock : STATE.sitGround },
          });
        void i;
      });
      continue;
    }
    const use = USE_OF[f.row.id];
    if (use) {
      const a = W(f.fx, f.fy + 2);
      out.push({ id: `yfu:${berth}:${f.u}`, u: f.u, itemId: f.row.id, x: a.x, y: a.y, r: 9 + f.lift, label: `${f.row.name} ${use}`, use });
    }
  }
  return out;
}

/**
 * 가구 깊이 (그림 좌표 y — 월드는 + oy). 앉는 가구는 집 소파와 같은 규칙: 몸통(등받이)은 앉은 사람 뒤, 앞 가장자리(앞 쿠션·가까운 팔걸이)는 사람 앞.
 *  - 앞 보기: 몸통 = 발 줄 fy (앉은 사람 깊이 fy + 2), 아래 3줄(자쿠지는 물 테 6줄)을 fy + 2.5에 한 번 더 → 다리가 쿠션 뒤로
 *  - 옆 보기 (2×2칸): 몸통 = fy − 8 (두 자리 fy − 5 · fy 모두 앞), 아래 4줄(가까운 팔걸이)을 fy + 2.5에
 *  - 뒤 보기: 몸통 = fy, 앉은 사람(fy − 2)은 등받이 뒤 (머리만 보이는 게 맞다)
 * 앉지 않는 가구는 몸통 = fy, 앞 덧그림 없음
 */
export function furnDepths(f: Pick<DressFurn, "row" | "dir" | "fy">): { body: number; front: { rows: number; depth: number } | null } {
  const s = SEAT_OF[f.row.id];
  if (!s || (s.k !== "c" && s.k !== "g")) return { body: f.fy, front: null };
  const face = dirFacing(f.dir);
  if (face === "up") return { body: f.fy, front: null };
  if (face === "down") return { body: f.fy, front: { rows: f.row.id === "yf_jacuzzi" ? 6 : 3, depth: f.fy + 2.5 } };
  return { body: f.fy - 8, front: { rows: 4, depth: f.fy + 2.5 } };
}

/** 앞 가장자리 덧그림: 가구 그림 g의 발 줄부터 위로 rows줄만 남긴 사본 (없으면 null) */
export function furnFrontGrid(g: Grid, f: Pick<DressFurn, "row" | "dir" | "fy" | "y">): Grid | null {
  const dz = furnDepths(f);
  return dz.front ? bottomRows(g, f.fy - f.y - dz.front.rows + 1) : null;
}

/** 그림 아랫줄만 자른 사본 (fromY 줄부터) */
function bottomRows(g: Grid, fromY: number): Grid {
  const out = new Grid(g.w, g.h);
  for (let y = Math.max(0, fromY); y < g.h; y++) for (let x = 0; x < g.w; x++) out.px[y * g.w + x] = g.px[y * g.w + x];
  return out;
}

const texOf = (s: Phaser.Scene, key: string, g: Grid): string => {
  if (!s.textures.exists(key)) s.textures.addCanvas(key, g.toCanvas());
  return key;
};

/** 같은 장착·배치면 같은 열쇠 (텍스처 재사용) */
export function dressKey(deck: readonly DeckPlaced[] | undefined, gear: YachtGear | undefined): string {
  const g = Object.entries(gear ?? {})
    .sort()
    .map(([k, v]) => `${k}=${v}`)
    .join(",");
  return `${g}|${(deck ?? []).map((p) => `${p.i}.${p.x}.${p.y}.${p.r}${p.c ? `.${p.c}` : ""}`).join(",")}`;
}

/**
 * 무늬·깃발·이름판·가구를 장면에 얹는다. key = 이 배 그림 열쇠 (텍스처 이름 앞부분), furnV = 켠 가구 (u → v).
 * 돌려주는 objs는 배를 다시 그릴 때 부르는 쪽이 지운다.
 */
export function placeDress(
  s: Phaser.Scene,
  key: string,
  d: Dressed,
  p: DressPlace,
  dep: DressDepth,
  name: string,
  furnV: Readonly<Record<string, Grid>> = {},
): { objs: Phaser.GameObjects.GameObject[]; furn: Map<string, Phaser.GameObjects.Image>; frontOf: Map<string, Phaser.GameObjects.Image> } {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const a = d.art;
  const at = (x: number, w: number) => (p.flip ? p.ox + (a.w - x - w) : p.ox + x);
  const img = (k: string, g: Grid, x: number, y: number, depth: number) => {
    const o = s.add.image(at(x, g.w), p.oy + y, texOf(s, k, g)).setOrigin(0, 0).setFlipX(p.flip).setDepth(depth);
    objs.push(o);
    return o;
  };
  if (d.decal) {
    img(`${key}-decalH`, d.decal.hull, 0, 0, dep.hull + 0.05);
    img(`${key}-decalF`, d.decal.front, 0, 0, dep.front + 0.05);
  }
  if (d.signal) img(`${key}-signal`, d.signal, 0, 0, dep.rig + 0.04);
  // 깃발은 높은 깃대 끝이라 갑판 가구에 가리지 않게 가구·사람 위에
  if (d.flag) img(`${key}-flag`, d.flag.g, d.flag.x, d.flag.y, dep.front + 0.06);
  if (d.plate) {
    const pl = d.plate;
    img(`${key}-plate`, pl.g, pl.x, pl.y, dep.front + 0.1);
    if (name) {
      // 판 글자 칸에 맞춘 작은 글자 (뒤집지 않는다). 4배 크기로 만들어 1/4로 줄인다 (흐리지 않게)
      const cx = at(pl.x + pl.text.x, pl.text.w) + pl.text.w / 2;
      const cy = p.oy + pl.y + pl.text.y + pl.text.h / 2;
      const col = `#${pl.color.toString(16).padStart(6, "0")}`;
      const t = s.add
        .text(cx, cy + 0.5, name.slice(0, 6), { fontFamily: '"Galmuri9", "Galmuri11", monospace', fontSize: "24px", color: col, resolution: 2 })
        .setOrigin(0.5, 0.5)
        .setScale(0.25)
        .setDepth(dep.front + 0.12);
      if (t.displayWidth > pl.text.w) t.setScale((0.25 * pl.text.w) / t.displayWidth);
      objs.push(t);
    }
  }
  const furn = new Map<string, Phaser.GameObjects.Image>();
  const frontOf = new Map<string, Phaser.GameObjects.Image>();
  for (const f of d.furn) {
    const g = furnV[f.u] ?? f.g;
    const k = `${key}-f-${f.row.id}-${f.dir}${f.c ? `-${f.c.slice(1)}` : ""}${furnV[f.u] ? "-v" : ""}`;
    // 발 y 정렬 (사람과 같은 깊이 — 사람 자리도 그려지는 y라 윗층 가구도 그려지는 발 y로). 앉는 가구는 furnDepths 규칙
    const dz = furnDepths(f);
    // 12/12 서쪽(돌린 배) 그림은 높은 구조물이 갑판 깊이 띠로 사람·가구와 섞이므로 윗층 가구는 평면 깊이(발 y + 높이)로 — 서 있는 지붕 띠보다 앞
    const up = a.west ? f.lift : 0;
    const o = img(k, g, f.x, f.y, p.oy + dz.body + up);
    furn.set(f.u, o);
    if (dz.front) {
      const fr = img(`${k}-front${dz.front.rows}`, bottomRows(g, f.fy - f.y - dz.front.rows + 1), f.x, f.y, p.oy + dz.front.depth + up);
      frontOf.set(f.u, fr);
    }
  }
  return { objs, furn, frontOf };
}

/** 가구 불빛 (월드 — 밤 어둠 구멍·번짐용) */
export function furnLightsWorld(f: DressFurn, d: Dressed, p: DressPlace): { x: number; y: number; c: number; r: number }[] {
  return f.lights.map((l) => ({ x: p.flip ? p.ox + (d.art.w - 1 - l.x) : p.ox + l.x, y: p.oy + l.y, c: l.c, r: l.r }));
}
