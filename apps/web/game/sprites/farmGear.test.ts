import { describe, expect, it } from "vitest";
import { AVATAR_BODIES, FARM_GEAR, FARM_GEAR_IDS, isDyeableCosmetic, itemById, RAFT_GEAR_IDS } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarColorSpec, avatarFrameGrid, avatarPoseGroup } from "./avatar";
import { GEAR_DYE_REGIONS } from "./gearDye";
import type { Grid } from "./pixel";
import { CLIP, colGroup, FM_DYE, FM_ITEMS, STICKY } from "./farmGear";
import { JW_ITEMS } from "./raftGear";
import { SEASON_SHEET_IDS, seasonGearIcon } from "./seasonSetGear";

// 12/9 양식장 전용 코디 잘림 검사 (raftGear.test와 같은 검사 — 메모리 「아이템 절대 잘리면 안 된다」).
// 모든 몸(AVATAR_BODIES 16) × 앞·왼·오른·뒤 × 시트 28열(서기·걷기·뛰기·앉기·점프·매달리기·수영·잠수·그네·손 흔들기·환호·해먹)을
// 실제 아바타 칸(20×28)에 그려
//  ① 꾸미기가 칸 밖·가장자리라 버려진 칠(붓이 막은 것 = 그림이 잘렸다)이 하나라도 있으면 실패
//  ② 꾸미기 때문에 바뀐 불투명 픽셀이 칸 가장자리 1px(x 0·19, y 0·27)에 닿으면 실패
// 뺀 것 두 가지 (좌대 코디와 같다):
//  - 머리 꾸미기: 모자를 쓰면 몸 그림이 바뀌는 외형(우산·왕관 등)이 있다 → 비니를 쓴 프레임과 같은 가장자리 픽셀은 몸 그림 변화로 본다
//  - 수영·잠수의 수면 띠(수면선 줄과 그 아래 한 줄)

const MARGIN = 1;
const COLOR = "#9fb8d8";
const WATER = 0xcfe8f4;
const VIEWS = [
  ["down", "down", false],
  ["left", "side", true],
  ["right", "side", false],
  ["up", "up", false],
] as const;
// 12/12 하이엔드 외형 6종(BOUTIQUE_BODIES)까지 모든 몸 (운영자 규칙: 코디는 모든 몸 × 방향 × 프레임 잘림 0)
const BODIES = AVATAR_BODIES.map((b) => b.id);

type Hit = { body: string; dir: string; col: number; drops: number; edge: number };

/** item 하나를 입힌 프레임을 비교 기준(with — 같이 입은 다른 양식장 코디)과 견준다 */
function clipHits(item: string, withIds: readonly string[] = []): { hits: Hit[]; frames: number } {
  const hits: Hit[] = [];
  let frames = 0;
  const head = !!FM_ITEMS[item]?.head && FM_ITEMS[item]?.headWorn !== false;
  for (const body of BODIES)
    for (const [dir, view, flip] of VIEWS)
      for (let col = 0; col < AV_COLS; col++) {
        frames++;
        const base = avatarFrameGrid(body, view, col, COLOR, [...withIds]);
        CLIP.drops.length = 0;
        const g0 = avatarFrameGrid(body, view, col, COLOR, [...withIds, item]);
        const drops = CLIP.drops.length;
        const ref0 = head ? avatarFrameGrid(body, view, col, COLOR, ["hat_beanie"]) : null;
        const fl = (g: Grid | null) => (g && flip ? g.mirrored() : g);
        const a = fl(g0)!;
        const b = fl(base)!;
        const r0 = fl(ref0);
        // 수면선 줄 (수영·잠수)
        let wl = -1;
        for (let y = 0; y < AV_H && wl < 0; y++)
          for (let x = 0; x < AV_W; x++)
            if (a.get(x, y) & 255 && a.get(x, y) >>> 8 === WATER) {
              wl = y;
              break;
            }
        let edge = 0;
        for (let y = 0; y < AV_H; y++)
          for (let x = 0; x < AV_W; x++) {
            const v = a.get(x, y);
            if (!(v & 255) || v === b.get(x, y)) continue;
            if (v >>> 8 === WATER || (wl >= 0 && (y === wl || y === wl + 1))) continue;
            const gap = Math.min(x, AV_W - 1 - x, y, AV_H - 1 - y);
            if (gap < MARGIN && r0 && r0.get(x, y) === v) continue;
            if (gap < MARGIN) edge++;
          }
        if (drops || edge) hits.push({ body, dir, col, drops, edge });
      }
  return { hits, frames };
}

const has = (g: Grid, c: number, y0 = 0, y1 = 27) => [...g.px].some((v, i) => v & 255 && v >>> 8 === c && Math.floor(i / g.w) >= y0 && Math.floor(i / g.w) <= y1);

describe("12/9 양식장 전용 코디 그림", () => {
  it("카탈로그 일곱 점이 모두 시트 그림·아이콘·염색 묶음을 가진다 (은 띠·부표·금 넙치는 염색 묶음 밖)", () => {
    expect(Object.keys(FM_ITEMS).sort()).toEqual([...FARM_GEAR_IDS].sort());
    for (const g of FARM_GEAR) {
      expect(SEASON_SHEET_IDS, g.id).toContain(g.id);
      expect(itemById(g.id)?.slot, g.id).toBe(g.slot);
      expect(itemById(g.id)?.farm, g.id).toBe(true);
      expect(itemById(g.id)?.raft, g.id).toBeUndefined();
      expect(isDyeableCosmetic(g.id), g.id).toBe(true);
      const icon = seasonGearIcon(g.id);
      expect(icon, g.id).not.toBeNull();
      expect([...icon!.px].some((v) => v & 255), g.id).toBe(true);
      // 염색 묶음은 FM_DYE와 같다 (gearDye는 avatarCore 첫 묶음에 들어가 farmGear를 부르지 않고 숫자로 둔다)
      expect(GEAR_DYE_REGIONS[g.id], g.id).toEqual(FM_DYE[g.id]);
      for (const c of [0xeef4f8, 0xbfcdda, 0xe8392c, 0xfbf8f0, 0xf6c83c, 0xffd23a, 0xf8f4e8, 0xc8a46a, 0xdfe6ee, 0xeef2f4]) expect(FM_DYE[g.id].colors, g.id).not.toContain(c);
    }
  });

  it("좌대 코디와 id·그림이 겹치지 않는다", () => {
    for (const id of FARM_GEAR_IDS) expect(RAFT_GEAR_IDS as readonly string[], id).not.toContain(id);
    for (const id of FARM_GEAR_IDS) expect(JW_ITEMS[id], id).toBeUndefined();
  });

  it("시트 열 → 동작 묶음 (avatarCore 자세에서 고른 이름이 colGroup과 같다)", () => {
    for (const view of ["down", "side", "up"] as const) for (let col = 0; col < AV_COLS; col++) expect(avatarPoseGroup(view, col), `${view}/${col}`).toBe(colGroup(col));
  });

  it("염색: 바탕 천만 바뀌고 은 물결 띠·부표·금 넙치·흰 띠는 그대로 (빨강으로)", () => {
    const colors = (g: Grid) => new Set([...g.px].filter((v) => v & 255).map((v) => v >>> 8));
    for (const [id, view, keep] of [
      ["fm_sowester", "down", 0xeef4f8],
      ["fm_sowester", "down", 0xe8392c],
      ["fm_pearl", "down", 0xfbf8f0],
      ["fm_buoycap", "down", 0xfaf8f2],
      ["fm_oilskin", "down", 0xeef4f8],
      ["fm_netcape", "up", 0xf6c83c],
      ["fm_apron", "down", 0xffd23a],
      ["fm_creel", "up", 0xc8a46a],
    ] as const) {
      const plain = colors(avatarFrameGrid("hood", view, 0, COLOR, [id]));
      const dyed = colors(avatarFrameGrid("hood", view, 0, avatarColorSpec(COLOR, { items: { [id]: "#d83a3a" } }), [id]));
      expect(plain.has(FM_DYE[id].main), id).toBe(true);
      expect(dyed.has(FM_DYE[id].main), id).toBe(false);
      expect(plain.has(keep) && dyed.has(keep), `${id} ${keep.toString(16)}`).toBe(true);
    }
  });

  it("모자 둘은 고양이·토끼 귀까지 덮는다 (귀가 모자 천 위에 겹치지 않게)", () => {
    expect(FM_ITEMS.fm_buoycap.hidesEars).toBe(true);
    expect(FM_ITEMS.fm_sowester.hidesEars).toBe(true);
  });

  it("은물결 작업복: 서 있으면 흰 장화 · 사람 몸은 보이는 몸통에 은빛 물결 띠 · 이불·동글이는 얼굴에 천·버클을 칠하지 않는다", () => {
    for (const body of ["hood", "cat", "tall", "suit"])
      for (const view of ["down", "side", "up"] as const) {
        const g = avatarFrameGrid(body, view, 0, COLOR, ["fm_oilskin"]);
        expect(has(g, 0xeef2f4) || has(g, 0xffffff), `${body}/${view} 장화`).toBe(true);
        expect(has(g, 0xeef4f8) || has(g, 0xbfcdda), `${body}/${view} 물결 띠`).toBe(true);
      }
    for (const body of ["sheet", "round"])
      for (const view of ["down", "side", "up"] as const)
        for (const col of [0, 2, 3, 4, 5]) {
          const g = avatarFrameGrid(body, view, col, COLOR, ["fm_oilskin"]);
          for (const c of [...FM_DYE.fm_oilskin.colors, 0xdfe6ee]) expect(has(g, c, 0, body === "sheet" ? 16 : 17), `${body}/${view}/${col} ${c.toString(16)}`).toBe(false);
          expect(has(g, 0xeef2f4) || has(g, 0xffffff), `${body}/${view}/${col} 장화`).toBe(true);
        }
  });

  it("그물 망토 뒷모습에 금 넙치 · 전복 망태 뒷모습에 전복 · 진주 목걸이 앞모습에 부표 (사람 몸·큰 몸)", () => {
    for (const body of ["hood", "cat", "tall", "round", "sheet"]) {
      expect(has(avatarFrameGrid(body, "up", 0, COLOR, ["fm_netcape"]), 0xf6c83c), `${body} 넙치`).toBe(true);
      const creel = avatarFrameGrid(body, "up", 0, COLOR, ["fm_creel"]);
      expect(has(creel, 0xd8f0ec) || has(creel, 0xf0d4e6), `${body} 전복`).toBe(true);
      expect(has(avatarFrameGrid(body, "down", 0, COLOR, ["fm_pearl"]), 0xe8392c), `${body} 부표`).toBe(true);
    }
  });

  // 7점 × 16몸 × 4방향 × 28열 (+ 맨몸·비니 비교) — 몇 초 걸린다
  for (const id of FARM_GEAR_IDS)
    it(`잘림 없음: ${id} (16몸 × 4방향 × 28열, 1px 여백)`, () => {
      const { hits, frames } = clipHits(id);
      expect(frames).toBe(BODIES.length * 4 * AV_COLS);
      expect(BODIES.length).toBeGreaterThanOrEqual(16);
      expect(hits.slice(0, 8)).toEqual([]);
    }, 120_000);

  // 함께 입는 양식장 코디 (영구 한 벌 · 7일·30일 섞어 · 좌대 코디와 섞어 · 운영자 겨울 데이트룩)
  for (const [item, withIds] of [
    ["fm_oilskin", ["fm_sowester", "fm_pearl", "fm_netcape"]],
    ["fm_oilskin", ["fm_buoycap", "fm_creel"]],
    ["fm_apron", ["fm_sowester", "fm_pearl", "fm_netcape"]],
    ["fm_apron", ["fm_buoycap", "fm_creel"]],
    ["fm_netcape", ["fm_sowester", "fm_pearl", "fm_apron"]],
    ["fm_creel", ["fm_sowester", "fm_pearl", "fm_oilskin"]],
    ["fm_oilskin", ["kd_beanie", "kd_muffler"]],
    ["fm_apron", ["jw_sedge", "jw_bell"]],
  ] as const)
    it(`잘림 없음: ${item} + ${withIds.join("+")} (16몸 × 4방향 × 28열, 1px 여백)`, () => {
      const { hits, frames } = clipHits(item, withIds);
      expect(frames).toBe(BODIES.length * 4 * AV_COLS);
      expect(hits.slice(0, 8)).toEqual([]);
    }, 120_000);

  it("줄임 단계는 몸·방향·동작 묶음마다 하나 (걷는 프레임끼리 크기가 같다)", () => {
    expect(STICKY.size).toBeGreaterThan(0);
    for (const k of STICKY.keys()) expect(k.split("|")).toHaveLength(5);
  });
});
