import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AVATAR_BODIES, isDyeableCosmetic, isShopListed, itemById, SELECT_SETS, SELECT_WAVE2_IDS, selectPrice } from "@tomb/protocol";
import { AV_COLS, AV_H, AV_W, avatarColorSpec, avatarFrameGrid, avatarPoseGroup, setAvatarEdgeGuard } from "./avatar";
import { TITLE_STYLE, titleDef, titlePerk } from "@/lib/titles";
import { GEAR_DYE_REGIONS } from "./gearDye";
import type { Grid } from "./pixel";
import { CLIP, colGroup, SELECT_DYE, SELECT_ITEMS, STICKY } from "./selectGear";
import { SEASON_SHEET_IDS, seasonGearIcon } from "./seasonSetGear";

// 11/28 비밀 수레 「밤의 셀렉트숍」 1차 코디 잘림 검사 (시안 검사스크립트/코디/check.mts를 그대로 옮겼다 — 메모리 「아이템 절대 잘리면 안 된다」).
// 모든 몸(AVATAR_BODIES 16) × 앞·왼·오른·뒤 × 시트 28열을 실제 아바타 칸(20×28)에 그려
//  ① 꾸미기 붓이 칸 밖·가장자리라 버린 칠(그림이 잘렸다)이 하나라도 있으면 실패
//  ② 셀렉트숍 코디 때문에 새로 칠하거나 색이 바뀐 불투명 픽셀이 칸 가장자리 1px(x 0·19, y 0·27)에 닿으면 실패
// 조합은 「그 조합에서 셀렉트숍 코디만 뺀 같은 프레임」과 비교한다. 뺀 것 (시안 때 정한 그대로):
//  - 수영·잠수의 수면 띠 (장면이 실루엣보다 넓게 긋는 물결선)
//  - 손 칸: 손 꾸미기를 들면 몸 그림이 바뀌는 외형(수집가 등)이 있다 → 게임에 있는 손 꾸미기(아이스 아메리카노)를 든 프레임과 같은 픽셀은 몸 변화로 본다
//  - 원래 있던 꾸미기(털 달린 빨간 망토 등)가 이미 칸 끝까지 칠해 둔 칸의 색만 바뀐 것 (이불 유령 손 흔들기·환호 — 캐멀 롱코트·롱패딩도 똑같이 바뀌는 기존 현상)
//  - 반투명(알파 128 미만) 바닥 그림자 칸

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
// 11/29 2차(SELECT_WAVE2_IDS)는 selectGear2.test.ts가 칸 둘레 지킴을 끈 채로 따로 검사한다
const SHEET = Object.keys(SELECT_ITEMS).filter((id) => !SELECT_WAVE2_IDS.includes(id));
const isMine = (id: string) => id in SELECT_ITEMS;

type Hit = { body: string; dir: string; col: number; drops: number; edge: number };

function clipHits(look: readonly string[]): { hits: Hit[]; frames: number } {
  const baseLook = look.filter((id) => !isMine(id));
  const hand = look.some((id) => isMine(id) && itemById(id)?.slot === "hand");
  // 11/29 셀렉트숍 머리 꾸미기는 천으로 머리를 감싸(귀까지) 「머리에 쓴 것」 → 모자를 쓰면 몸 그림이 바뀌는 외형(우산·왕관)은 비니를 쓴 프레임과 같은 칸을 몸 변화로 본다 (raftGear.test와 같다)
  const head = look.some((id) => isMine(id) && itemById(id)?.slot === "head");
  const hits: Hit[] = [];
  let frames = 0;
  const fl = (g: Grid | null, flip: boolean) => (g && flip ? g.mirrored() : g);
  for (const body of BODIES)
    for (const [dir, view, flip] of VIEWS)
      for (let col = 0; col < AV_COLS; col++) {
        frames++;
        const b = fl(avatarFrameGrid(body, view, col, COLOR, baseLook), flip)!;
        CLIP.drops.length = 0;
        const a = fl(avatarFrameGrid(body, view, col, COLOR, look), flip)!;
        const drops = CLIP.drops.length;
        const ref = hand ? fl(avatarFrameGrid(body, view, col, COLOR, [...baseLook, "hand_coffee"]), flip) : null;
        const href = head ? fl(avatarFrameGrid(body, view, col, COLOR, [...baseLook.filter((id) => id !== "hat_santa"), "hat_beanie"]), flip) : null;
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
            if ((v & 255) < 128 || v === b.get(x, y)) continue;
            if (v >>> 8 === WATER || (wl >= 0 && (y === wl || y === wl + 1))) continue;
            if (Math.min(x, AV_W - 1 - x, y, AV_H - 1 - y) >= 1) continue;
            if (ref && ref.get(x, y) === v) continue;
            if (href && href.get(x, y) === v) continue;
            if (baseLook.length && b.get(x, y) & 255) continue;
            edge++;
          }
        if (drops || edge) hits.push({ body, dir, col, drops, edge });
      }
  return { hits, frames };
}

const R1 = ["ns_cateye", "ns_fur", "ns_chain", "ns_quilt"];
const R3 = ["ns_goggle", "ns_ski", "ns_warmer", "ns_pole"];

describe("11/28 셀렉트숍 1차 코디 그림", () => {
  // 11/29 칸 둘레 지킴(avatarCore guardItemEdge)을 끄고 그림 자체가 칸 안에 들어오는지 본다 (지킴이 깎아 줄 일이 없어야 한다)
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));
  it("열두 점 카탈로그: 시트 열 점·발자국 둘, 상점·선물 밖, 영구 값 = 값 × 4, 모두 아이콘", () => {
    const all = SELECT_SETS.flatMap((s) => s.items)
      .filter((id) => !SELECT_WAVE2_IDS.includes(id))
      .concat(["ns_carrier", "ns_velvet"]);
    expect(all).toHaveLength(12);
    for (const id of all) {
      const it = itemById(id)!;
      expect(it.select, id).toBe(true);
      expect(isShopListed(it), id).toBe(false);
      expect(selectPrice(id), id).toBe(it.price * 4);
      const icon = seasonGearIcon(id);
      expect(icon, id).not.toBeNull();
      expect([...icon!.px].some((v) => v & 255), id).toBe(true);
    }
    expect(SHEET.sort()).toEqual(all.filter((id) => itemById(id)!.slot !== "feet").sort());
    for (const id of SHEET) expect(SEASON_SHEET_IDS, id).toContain(id);
    // 영구 값 (운영자 11/28): 머리 15,000 · 옷 32,000 · 목 14,000 · 백 25,000 · 폴 22,000 · 발 14,000 · 캐리어 28,000 · 케이프 26,000
    expect(Object.fromEntries(all.map((id) => [id, selectPrice(id)]))).toEqual({
      ns_cateye: 15000, ns_fur: 32000, ns_chain: 14000, ns_quilt: 25000, ns_heels: 14000,
      ns_goggle: 15000, ns_ski: 32000, ns_warmer: 14000, ns_pole: 22000, ns_powder: 14000,
      ns_carrier: 28000, ns_velvet: 26000,
    });
  });

  it("염색 묶음: 머리·목·옷·등 여덟 점은 천 4톤만 (gearDye와 같다) — 금·흰 반짝은 묶음 밖", () => {
    for (const [id, r] of Object.entries(SELECT_DYE).filter(([id]) => !SELECT_WAVE2_IDS.includes(id))) {
      expect(isDyeableCosmetic(id), id).toBe(true);
      expect(GEAR_DYE_REGIONS[id], id).toEqual(r);
      for (const c of [0xf6c83c, 0xfff2a8, 0xb88418, 0xffffff]) expect(r.colors, id).not.toContain(c);
    }
    expect(isDyeableCosmetic("ns_quilt")).toBe(false);
    expect(isDyeableCosmetic("ns_heels")).toBe(false);
  });

  it("한 벌 칭호: 신화 능력(속도 1.06 · 런웨이 = 상점·염색 12% · 파우더 = 머무르기 +22%)이지만 서버 한 사람(holder)·기간 한정이 아니다 · 머리 위 모양은 셀렉트숍", () => {
    const run = titleDef("t_ssRunway")!;
    const pow = titleDef("t_ssPowder")!;
    for (const t of [run, pow]) {
      expect(t.grade, t.id).toBe("mythic");
      expect(t.holder, t.id).toBeUndefined();
      expect(t.transient, t.id).toBeUndefined();
      expect(titlePerk(t.id).speed, t.id).toBe(1.06);
    }
    expect(titlePerk("t_ssRunway").discount).toBe(0.12);
    expect(titlePerk("t_ssPowder").stayBonus).toBe(0.22);
    expect(TITLE_STYLE.t_ssRunway).toBe("runway");
    expect(TITLE_STYLE.t_ssPowder).toBe("powder");
    expect(SELECT_SETS.map((s) => s.title)).toEqual(["t_ssRunway", "t_ssPowder", "t_ssLounge", "t_ssYacht"]);
  });

  it("11/29 머리 꾸미기는 고양이·토끼 귀를 그리지 않는다 (실크 스카프 · 니트 비니로 감싼다)", () => {
    // 귀 안쪽 분홍 (고양이 0xe6a3b0 · 토끼 0xeaa6b4 — 포인트 색이 없을 때)이 머리 꾸미기를 쓰면 사라진다
    const has = (g: Grid, c: number) => [...g.px].some((v) => v & 255 && v >>> 8 === c);
    for (const [body, pink] of [["cat", 0xe6a3b0], ["bun", 0xeaa6b4]] as const) {
      expect(has(avatarFrameGrid(body, "down", 0, COLOR, []), pink), body).toBe(true);
      for (const id of ["ns_cateye", "ns_goggle"]) expect(has(avatarFrameGrid(body, "down", 0, COLOR, [id]), pink), `${body} ${id}`).toBe(false);
    }
  });

  it("시트 열 → 동작 묶음이 avatarCore 자세와 같다", () => {
    for (const view of ["down", "side", "up"] as const) for (let col = 0; col < AV_COLS; col++) expect(avatarPoseGroup(view, col), `${view}/${col}`).toBe(colGroup(col));
  });

  it("염색: 바탕 천만 바뀌고 금은 그대로 (빨강으로)", () => {
    const colors = (g: Grid) => new Set([...g.px].filter((v) => v & 255).map((v) => v >>> 8));
    for (const [id, keep] of [
      ["ns_fur", 0xf6c83c],
      ["ns_ski", 0x26262e],
      ["ns_velvet", 0xf6c83c],
      ["ns_carrier", 0xf6c83c],
      ["ns_cateye", 0xf0a0c4],
    ] as const) {
      const view = id === "ns_carrier" ? "up" : "down";
      const plain = colors(avatarFrameGrid("hood", view, 0, COLOR, [id]));
      const dyed = colors(avatarFrameGrid("hood", view, 0, avatarColorSpec(COLOR, { items: { [id]: "#d83a3a" } }), [id]));
      expect(plain.has(SELECT_DYE[id].main), id).toBe(true);
      expect(dyed.has(SELECT_DYE[id].main), id).toBe(false);
      expect(plain.has(keep) && dyed.has(keep), id).toBe(true);
    }
  });

  for (const id of SHEET)
    it(`잘림 없음: ${id} (16몸 × 4방향 × 28열, 1px 여백)`, () => {
      const { hits, frames } = clipHits([id]);
      expect(frames).toBe(BODIES.length * 4 * AV_COLS);
      expect(BODIES.length).toBeGreaterThanOrEqual(16);
      expect(hits.slice(0, 8)).toEqual([]);
    }, 120_000);

  for (const [name, look] of [
    ["① 한 벌", R1],
    ["③ 한 벌", R3],
    ["① + 캐리어", [...R1, "ns_carrier"]],
    ["① + 케이프", [...R1, "ns_velvet"]],
    ["③ + 캐리어", [...R3, "ns_carrier"]],
    ["③ + 케이프", [...R3, "ns_velvet"]],
    ["① 머리→산타 모자", ["hat_santa", ...R1.slice(1)]],
    ["① + 털 달린 빨간 망토", [...R1, "xm_cape"]],
    ["③ 머리→산타 모자", ["hat_santa", ...R3.slice(1)]],
    ["③ + 털 달린 빨간 망토", [...R3, "xm_cape"]],
    ["캐리어 + 산타 모자", ["hat_santa", "ns_carrier"]],
    ["케이프 + 산타 모자", ["hat_santa", "ns_velvet"]],
    ["선글라스 + 털 달린 빨간 망토", ["ns_cateye", "xm_cape"]],
    ["고글 + 털 달린 빨간 망토", ["ns_goggle", "xm_cape"]],
  ] as const)
    it(`잘림 없음: ${name} (16몸 × 4방향 × 28열, 1px 여백)`, () => {
      const { hits, frames } = clipHits(look);
      expect(frames).toBe(BODIES.length * 4 * AV_COLS);
      expect(hits.slice(0, 8)).toEqual([]);
    }, 120_000);

  it("줄임 단계는 몸·방향·동작 묶음마다 하나 (걷는 프레임끼리 크기가 같다)", () => {
    expect(STICKY.size).toBeGreaterThan(0);
    for (const k of STICKY.keys()) expect(k.split("|")).toHaveLength(5);
  });
});
